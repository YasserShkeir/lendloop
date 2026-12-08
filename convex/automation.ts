import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { audit, fail, requireAdmin } from "./lib/auth";
import { daysBetween } from "./lib/constants";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, requireSecret, signRequest } from "./lib/signature";

// ---------------------------------------------------------------------------
// Outbound: loan events -> n8n (transactional outbox with retries)
// ---------------------------------------------------------------------------

export const MAX_DELIVERY_ATTEMPTS = 5;
const RETRY_BASE_MS = 30_000; // 30 s, 1 min, 2 min, 4 min
const DELIVERY_TIMEOUT_MS = 10_000;

type LoanEventType = Doc<"outbox">["type"];

/**
 * Records a loan event in the same transaction as the state change that
 * caused it, then schedules delivery. If the mutation rolls back, no event
 * is sent; if n8n is down, the event waits and retries.
 *
 * The payload carries only what the notification needs: the recipient's
 * first name and address, the tool name and the dates. No other member's
 * name or contact details, no notes.
 */
export async function enqueueLoanEvent(
  ctx: MutationCtx,
  type: LoanEventType,
  loan: Doc<"loans">,
  recipientRole: "lender" | "borrower",
): Promise<void> {
  const tool = await ctx.db.get(loan.toolId);
  const recipient = await ctx.db.get(recipientRole === "lender" ? loan.lenderId : loan.borrowerId);
  const appUrl = process.env.LENDLOOP_APP_URL ?? "http://localhost:3000";
  const eventId = crypto.randomUUID();

  const body = JSON.stringify({
    eventId,
    type,
    occurredAt: new Date().toISOString(),
    loan: { id: loan._id, status: loan.status, startDate: loan.startDate, endDate: loan.endDate },
    tool: { name: tool?.name ?? "a tool" },
    recipient: {
      role: recipientRole,
      firstName: recipient?.firstName ?? "there",
      email: recipient?.email ?? null,
    },
    link: `${appUrl}/${recipientRole === "lender" ? "incoming" : "requests"}`,
  });

  const outboxId = await ctx.db.insert("outbox", {
    eventId,
    type,
    loanId: loan._id,
    body,
    status: "pending",
    attempts: 0,
  });
  await ctx.scheduler.runAfter(0, internal.automation.deliver, { outboxId });
}

export const getOutboxItem = internalQuery({
  args: { outboxId: v.id("outbox") },
  handler: (ctx, { outboxId }) => ctx.db.get(outboxId),
});

export const deliver = internalAction({
  args: { outboxId: v.id("outbox") },
  handler: async (ctx, { outboxId }) => {
    const item = await ctx.runQuery(internal.automation.getOutboxItem, { outboxId });
    if (!item || item.status !== "pending") return;

    let error: string | undefined;
    try {
      const url = process.env.N8N_LOAN_EVENTS_WEBHOOK_URL;
      if (!url) throw new Error("N8N_LOAN_EVENTS_WEBHOOK_URL is not set");
      const secret = requireSecret("CONVEX_TO_N8N_SECRET");
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = await signRequest(secret, {
        timestamp,
        method: "POST",
        path: new URL(url).pathname,
        body: item.body,
      });
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": item.eventId,
          [TIMESTAMP_HEADER]: timestamp,
          [SIGNATURE_HEADER]: signature,
        },
        body: item.body,
        signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`n8n answered HTTP ${response.status}`);
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
    await ctx.runMutation(internal.automation.recordDeliveryAttempt, { outboxId, error });
  },
});

export const recordDeliveryAttempt = internalMutation({
  args: { outboxId: v.id("outbox"), error: v.optional(v.string()) },
  handler: async (ctx, { outboxId, error }) => {
    const item = await ctx.db.get(outboxId);
    if (!item || item.status !== "pending") return;
    const attempts = item.attempts + 1;

    if (error === undefined) {
      await ctx.db.patch(outboxId, { status: "delivered", attempts, deliveredAt: Date.now() });
      return;
    }
    const lastError = error.slice(0, 300);
    if (attempts < MAX_DELIVERY_ATTEMPTS) {
      await ctx.db.patch(outboxId, { attempts, lastError });
      const delay = RETRY_BASE_MS * 2 ** (attempts - 1);
      await ctx.scheduler.runAfter(delay, internal.automation.deliver, { outboxId });
      return;
    }
    await ctx.db.patch(outboxId, { status: "failed", attempts, lastError });
    await ctx.db.insert("automationFailures", {
      idempotencyKey: `outbox:${item.eventId}`,
      source: "convex",
      workflow: "Loan event delivery",
      message: `Gave up on ${item.type} after ${attempts} attempts: ${lastError}`,
      at: Date.now(),
    });
  },
});

// ---------------------------------------------------------------------------
// Inbound: n8n -> Convex (called only from the signed HTTP routes in http.ts)
// ---------------------------------------------------------------------------

const deliveryStatus = v.union(v.literal("sent"), v.literal("failed"));
const shortText = (value: string | undefined) => value?.slice(0, 200);

/** One row per (loan, day): retried runs and retried write-backs never duplicate. */
export function reminderKey(loanId: Id<"loans">, day: string): string {
  return `reminder:${loanId}:${day}`;
}

export const overdueLoans = internalQuery({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) => q.eq("status", "approved").lt("endDate", today))
      .take(500);

    const due = [];
    for (const loan of loans) {
      const key = reminderKey(loan._id, today);
      const existing = await ctx.db
        .query("automationEvents")
        .withIndex("by_key", (q) => q.eq("idempotencyKey", key))
        .unique();
      if (existing?.status === "sent") continue;

      const [tool, borrower] = await Promise.all([ctx.db.get(loan.toolId), ctx.db.get(loan.borrowerId)]);
      due.push({
        loanId: loan._id,
        reminderKey: key,
        endDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, today),
        toolName: tool?.name ?? "a tool",
        borrower: { firstName: borrower?.firstName ?? "there", email: borrower?.email ?? null },
      });
    }
    return due;
  },
});

export const recordNotification = internalMutation({
  args: {
    eventId: v.string(),
    status: deliveryStatus,
    channel: v.string(),
    detail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const event = await ctx.db
      .query("outbox")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .unique();
    if (!event) fail("NOT_FOUND", "Unknown event.");
    const { recipient } = JSON.parse(event.body) as { recipient: { role: "lender" | "borrower" } };
    return await upsertAutomationEvent(ctx, {
      idempotencyKey: `notification:${args.eventId}`,
      loanId: event.loanId,
      kind: "notification",
      recipient: recipient.role,
      status: args.status,
      channel: args.channel.slice(0, 40),
      detail: shortText(args.detail),
    });
  },
});

export const recordReminder = internalMutation({
  args: {
    loanId: v.id("loans"),
    reminderKey: v.string(),
    status: deliveryStatus,
    channel: v.string(),
    detail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const match = /^reminder:([^:]+):(\d{4}-\d{2}-\d{2})$/.exec(args.reminderKey);
    if (!match || match[1] !== args.loanId) fail("INVALID", "reminderKey does not match loanId.");
    if (!(await ctx.db.get(args.loanId))) fail("NOT_FOUND", "Unknown loan.");
    return await upsertAutomationEvent(ctx, {
      idempotencyKey: args.reminderKey,
      loanId: args.loanId,
      kind: "reminder",
      recipient: "borrower",
      status: args.status,
      channel: args.channel.slice(0, 40),
      detail: shortText(args.detail),
    });
  },
});

export const recordFailure = internalMutation({
  args: {
    workflow: v.string(),
    executionId: v.string(),
    node: v.optional(v.string()),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const idempotencyKey = `n8n:${args.workflow}:${args.executionId}`;
    const existing = await ctx.db
      .query("automationFailures")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey))
      .unique();
    if (existing) return { duplicate: true };
    await ctx.db.insert("automationFailures", {
      idempotencyKey,
      source: "n8n",
      workflow: args.workflow.slice(0, 80),
      executionId: args.executionId.slice(0, 40),
      node: shortText(args.node),
      message: args.message.slice(0, 500),
      at: Date.now(),
    });
    return { duplicate: false };
  },
});

async function upsertAutomationEvent(
  ctx: MutationCtx,
  row: Omit<Doc<"automationEvents">, "_id" | "_creationTime" | "at">,
): Promise<{ duplicate: boolean }> {
  const existing = await ctx.db
    .query("automationEvents")
    .withIndex("by_key", (q) => q.eq("idempotencyKey", row.idempotencyKey))
    .unique();
  if (!existing) {
    await ctx.db.insert("automationEvents", { ...row, at: Date.now() });
    return { duplicate: false };
  }
  // A later success may replace an earlier failure; nothing else changes.
  if (existing.status === "failed" && row.status === "sent") {
    await ctx.db.patch(existing._id, { status: "sent", channel: row.channel, detail: row.detail, at: Date.now() });
  }
  return { duplicate: true };
}

// ---------------------------------------------------------------------------
// Read models for the UI
// ---------------------------------------------------------------------------

export async function loanActivity(ctx: QueryCtx, loanId: Id<"loans">) {
  const events = await ctx.db
    .query("automationEvents")
    .withIndex("by_loan", (q) => q.eq("loanId", loanId))
    .order("desc")
    .take(5);
  return events.map(({ kind, recipient, status, channel, at }) => ({ kind, recipient, status, channel, at }));
}

export const health = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const [pending, failed, failures] = await Promise.all([
      ctx.db
        .query("outbox")
        .withIndex("by_status", (q) => q.eq("status", "pending"))
        .take(100),
      ctx.db
        .query("outbox")
        .withIndex("by_status", (q) => q.eq("status", "failed"))
        .order("desc")
        .take(50),
      ctx.db.query("automationFailures").order("desc").take(20),
    ]);
    return {
      pendingCount: pending.length,
      // Never expose the stored body: it contains a member's email address.
      failedDeliveries: failed.map(({ _id, _creationTime, type, loanId, attempts, lastError }) => ({
        _id,
        _creationTime,
        type,
        loanId,
        attempts,
        lastError,
      })),
      failures: failures.map(({ _id, source, workflow, executionId, node, message, at }) => ({
        _id,
        source,
        workflow,
        executionId,
        node,
        message,
        at,
      })),
    };
  },
});

export const retryDelivery = mutation({
  args: { outboxId: v.id("outbox") },
  handler: async (ctx, { outboxId }) => {
    const admin = await requireAdmin(ctx);
    const item = await ctx.db.get(outboxId);
    if (!item) fail("NOT_FOUND", "Delivery not found.");
    if (item.status !== "failed") fail("CONFLICT", "Only failed deliveries can be retried.");
    await ctx.db.patch(outboxId, { status: "pending", attempts: 0, lastError: undefined });
    await ctx.scheduler.runAfter(0, internal.automation.deliver, { outboxId });
    await audit(ctx, { actor: admin, action: "delivery.retry", targetId: outboxId });
  },
});
