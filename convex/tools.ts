import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { enqueueLoanEvent } from "./automation";
import { audit, displayName, fail, getViewer, requireToolOwner, requireViewer } from "./lib/auth";
import { LIMITS, todayUtc } from "./lib/constants";
import { category, condition } from "./schema";

const toolFields = {
  name: v.string(),
  category,
  condition,
  description: v.string(),
};

function cleanToolInput(input: { name: string; description: string }) {
  const name = input.name.trim().replace(/\s+/g, " ");
  const description = input.description.trim();
  if (name.length < LIMITS.toolName.min || name.length > LIMITS.toolName.max) {
    fail("INVALID", `Name must be ${LIMITS.toolName.min}–${LIMITS.toolName.max} characters.`);
  }
  if (description.length > LIMITS.description.max) {
    fail("INVALID", `Description must be at most ${LIMITS.description.max} characters.`);
  }
  return { name, description };
}

type Availability =
  { state: "available"; nextBookedFrom?: string } | { state: "on_loan"; until: string; overdue: boolean };

async function availability(ctx: QueryCtx, tool: Doc<"tools">, today: string): Promise<Availability> {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "approved"))
    .collect();
  const current = approved.find((loan) => loan.startDate <= today);
  if (current) return { state: "on_loan", until: current.endDate, overdue: current.endDate < today };
  const next = approved.map((loan) => loan.startDate).sort()[0];
  return { state: "available", nextBookedFrom: next };
}

/**
 * Public landing page: the name and category of the tools that are free
 * today. A tool that is out on loan is left off the list, and nothing says
 * who has it or until when.
 */
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const today = todayUtc();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_removed", (q) => q.eq("removedAt", undefined))
      .order("desc")
      .take(60);
    const states = await Promise.all(tools.map((tool) => availability(ctx, tool, today)));
    return tools
      .filter((_, i) => states[i].state === "available")
      .map(({ _id, name, category }) => ({ _id, name, category }));
  },
});

/** Signed-in browse view, optionally filtered by category. */
export const list = query({
  args: { category: v.optional(category) },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) return [];
    const today = todayUtc();
    const tools = args.category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", args.category!).eq("removedAt", undefined))
          .order("desc")
          .take(200)
      : await ctx.db
          .query("tools")
          .withIndex("by_removed", (q) => q.eq("removedAt", undefined))
          .order("desc")
          .take(200);

    return await Promise.all(
      tools.map(async (tool) => {
        const owner = await ctx.db.get(tool.ownerId);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          owner: { name: displayName(owner), trustedLender: owner?.trustedLender ?? false },
          isMine: tool.ownerId === viewer._id,
          availability: await availability(ctx, tool, today),
        };
      }),
    );
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) return [];
    const today = todayUtc();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", viewer._id))
      .order("desc")
      .collect();
    return await Promise.all(
      tools
        .filter((tool) => tool.removedAt === undefined)
        .map(async (tool) => {
          const pending = await ctx.db
            .query("loans")
            .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "pending"))
            .collect();
          return {
            _id: tool._id,
            name: tool.name,
            category: tool.category,
            condition: tool.condition,
            description: tool.description,
            pendingRequests: pending.length,
            availability: await availability(ctx, tool, today),
          };
        }),
    );
  },
});

export const create = mutation({
  args: toolFields,
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    const { name, description } = cleanToolInput(args);
    return await ctx.db.insert("tools", {
      ownerId: viewer._id,
      name,
      description,
      category: args.category,
      condition: args.condition,
    });
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...toolFields },
  handler: async (ctx, { toolId, ...args }) => {
    await requireToolOwner(ctx, toolId);
    const { name, description } = cleanToolInput(args);
    await ctx.db.patch(toolId, { name, description, category: args.category, condition: args.condition });
  },
});

/**
 * Owners remove their own listings; admins can remove any listing.
 * Pending requests and approved loans that have not started are cancelled
 * and the borrower is told. A loan already in progress stays open until
 * the lender marks it returned.
 */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const viewer = await requireViewer(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removedAt !== undefined) fail("NOT_FOUND", "That listing no longer exists.");
    const isOwner = tool.ownerId === viewer._id;
    if (!isOwner && viewer.role !== "admin") fail("FORBIDDEN", "You can only remove your own listings.");

    await ctx.db.patch(toolId, { removedAt: Date.now(), removedBy: viewer._id });
    await cancelOpenBookings(ctx, tool);
    await audit(ctx, {
      actor: viewer,
      action: isOwner ? "listing.removed" : "listing.removed_by_admin",
      targetId: toolId,
    });
  },
});

async function cancelOpenBookings(ctx: MutationCtx, tool: Doc<"tools">) {
  const today = todayUtc();
  for (const status of ["pending", "approved"] as const) {
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", status))
      .collect();
    for (const loan of loans) {
      if (status === "approved" && loan.startDate <= today) continue;
      await ctx.db.patch(loan._id, { status: "cancelled", decidedAt: Date.now() });
      await enqueueLoanEvent(ctx, "loan.cancelled", { ...loan, status: "cancelled" }, "borrower");
    }
  }
}
