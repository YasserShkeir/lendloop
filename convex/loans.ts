import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { enqueueLoanEvent, loanActivity } from "./automation";
import { displayName, fail, getViewer, requireAdmin, requireViewer } from "./lib/auth";
import { LIMITS, daysBetween, isIsoDate, todayUtc } from "./lib/constants";

const overlaps = (a: Pick<Doc<"loans">, "startDate" | "endDate">, b: typeof a) =>
  a.startDate <= b.endDate && b.startDate <= a.endDate;

function validateRange(startDate: string, endDate: string, today: string) {
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) fail("INVALID", "Pick valid dates.");
  if (startDate < today) fail("INVALID", "The start date is in the past.");
  if (endDate < startDate) fail("INVALID", "The end date is before the start date.");
  if (daysBetween(startDate, endDate) + 1 > LIMITS.maxLoanDays) {
    fail("INVALID", `Loans can last at most ${LIMITS.maxLoanDays} days.`);
  }
  if (daysBetween(today, startDate) > LIMITS.maxDaysAhead) {
    fail("INVALID", `Requests can start at most ${LIMITS.maxDaysAhead} days ahead.`);
  }
}

async function approvedLoans(ctx: QueryCtx, toolId: Id<"tools">) {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .collect();
}

/** Loads a loan and checks the viewer is its lender (the tool's owner). */
async function requireLender(ctx: MutationCtx, loanId: Id<"loans">) {
  const viewer = await requireViewer(ctx);
  const loan = await ctx.db.get(loanId);
  if (!loan) fail("NOT_FOUND", "Request not found.");
  if (loan.lenderId !== viewer._id) fail("FORBIDDEN", "Only the tool's owner can do that.");
  return { viewer, loan };
}

// ---------------------------------------------------------------------------
// Borrower actions
// ---------------------------------------------------------------------------

export const request = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.removedAt !== undefined) fail("NOT_FOUND", "That listing no longer exists.");
    if (tool.ownerId === viewer._id) fail("INVALID", "You can't borrow your own tool.");

    const today = todayUtc();
    validateRange(args.startDate, args.endDate, today);
    const note = args.note?.trim() || undefined;
    if (note && note.length > LIMITS.note.max) {
      fail("INVALID", `Notes must be at most ${LIMITS.note.max} characters.`);
    }

    const range = { startDate: args.startDate, endDate: args.endDate };
    if ((await approvedLoans(ctx, tool._id)).some((loan) => overlaps(loan, range))) {
      fail("CONFLICT", "Those dates overlap an approved loan.");
    }
    const myPending = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "pending"))
      .collect();
    if (myPending.some((loan) => loan.borrowerId === viewer._id && overlaps(loan, range))) {
      fail("CONFLICT", "You already asked for these dates.");
    }

    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      lenderId: tool.ownerId,
      borrowerId: viewer._id,
      ...range,
      note,
      status: "pending",
    });
    await enqueueLoanEvent(ctx, "loan.requested", (await ctx.db.get(loanId))!, "lender");
    return loanId;
  },
});

/** Borrowers can withdraw a pending request, or an approved one before it starts. */
export const cancel = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const viewer = await requireViewer(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) fail("NOT_FOUND", "Request not found.");
    if (loan.borrowerId !== viewer._id) fail("FORBIDDEN", "You can only cancel your own requests.");
    const cancellable = loan.status === "pending" || (loan.status === "approved" && loan.startDate > todayUtc());
    if (!cancellable) fail("CONFLICT", "This request can no longer be cancelled.");

    await ctx.db.patch(loanId, { status: "cancelled", decidedAt: Date.now() });
    await enqueueLoanEvent(ctx, "loan.cancelled", { ...loan, status: "cancelled" }, "lender");
  },
});

// ---------------------------------------------------------------------------
// Lender actions
// ---------------------------------------------------------------------------

export const decide = mutation({
  args: { loanId: v.id("loans"), decision: v.union(v.literal("approve"), v.literal("decline")) },
  handler: async (ctx, { loanId, decision }) => {
    const { loan } = await requireLender(ctx, loanId);
    if (loan.status !== "pending") fail("CONFLICT", "This request was already answered.");
    const now = Date.now();

    if (decision === "decline") {
      await ctx.db.patch(loanId, { status: "declined", decidedAt: now });
      await enqueueLoanEvent(ctx, "loan.declined", { ...loan, status: "declined" }, "borrower");
      return;
    }

    if (loan.endDate < todayUtc()) fail("CONFLICT", "These dates have already passed.");
    if ((await approvedLoans(ctx, loan.toolId)).some((other) => overlaps(other, loan))) {
      fail("CONFLICT", "You already approved another loan for these dates.");
    }
    await ctx.db.patch(loanId, { status: "approved", decidedAt: now });
    await enqueueLoanEvent(ctx, "loan.approved", { ...loan, status: "approved" }, "borrower");

    // Requests that now clash can never be approved: answer them right away.
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", loan.toolId).eq("status", "pending"))
      .collect();
    for (const other of pending) {
      if (other._id === loanId || !overlaps(other, loan)) continue;
      await ctx.db.patch(other._id, { status: "declined", decidedAt: now });
      await enqueueLoanEvent(ctx, "loan.declined", { ...other, status: "declined" }, "borrower");
    }
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const { loan } = await requireLender(ctx, loanId);
    if (loan.status !== "approved") fail("CONFLICT", "Only an approved loan can be marked returned.");
    await ctx.db.patch(loanId, { status: "returned", returnedAt: Date.now() });
    await enqueueLoanEvent(ctx, "loan.returned", { ...loan, status: "returned" }, "borrower");
  },
});

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

async function loanView(ctx: QueryCtx, loan: Doc<"loans">, today: string) {
  const [tool, lender, borrower, activity] = await Promise.all([
    ctx.db.get(loan.toolId),
    ctx.db.get(loan.lenderId),
    ctx.db.get(loan.borrowerId),
    loanActivity(ctx, loan._id),
  ]);
  return {
    _id: loan._id,
    _creationTime: loan._creationTime,
    status: loan.status,
    startDate: loan.startDate,
    endDate: loan.endDate,
    note: loan.note,
    overdue: loan.status === "approved" && loan.endDate < today,
    started: loan.startDate <= today,
    tool: { name: tool?.name ?? "Removed tool", removed: tool?.removedAt !== undefined },
    lender: { name: displayName(lender), trustedLender: lender?.trustedLender ?? false, email: lender?.email },
    borrower: { name: displayName(borrower), email: borrower?.email },
    activity,
  };
}

/**
 * Contact details are shared only between the two people on an approved
 * loan, and only while it is open.
 */
function withContact(view: Awaited<ReturnType<typeof loanView>>, counterpart: "lender" | "borrower") {
  const { lender, borrower, ...rest } = view;
  const share = view.status === "approved";
  const other = counterpart === "lender" ? lender : borrower;
  return {
    ...rest,
    counterpart: {
      name: other.name,
      trustedLender: counterpart === "lender" ? lender.trustedLender : undefined,
      email: share ? other.email : undefined,
    },
  };
}

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) return [];
    const today = todayUtc();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", viewer._id))
      .order("desc")
      .take(100);
    return await Promise.all(loans.map(async (loan) => withContact(await loanView(ctx, loan, today), "lender")));
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) return [];
    const today = todayUtc();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_lender", (q) => q.eq("lenderId", viewer._id))
      .order("desc")
      .take(100);
    return await Promise.all(loans.map(async (loan) => withContact(await loanView(ctx, loan, today), "borrower")));
  },
});

/** Admin: every loan. Names only; admins do not need members' addresses. */
export const listAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const today = todayUtc();
    const loans = await ctx.db.query("loans").order("desc").take(200);
    return await Promise.all(
      loans.map(async (loan) => {
        const { lender, borrower, ...view } = await loanView(ctx, loan, today);
        return { ...view, lender: { name: lender.name }, borrower: { name: borrower.name } };
      }),
    );
  },
});
