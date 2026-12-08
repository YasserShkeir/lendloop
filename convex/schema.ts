import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const role = v.union(v.literal("admin"), v.literal("user"));

export const category = v.union(
  v.literal("power_tools"),
  v.literal("hand_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("cleaning"),
  v.literal("other"),
);

export const condition = v.union(v.literal("like_new"), v.literal("good"), v.literal("fair"), v.literal("worn"));

export const loanStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);

export const loanEvent = v.union(
  v.literal("loan.requested"),
  v.literal("loan.approved"),
  v.literal("loan.declined"),
  v.literal("loan.cancelled"),
  v.literal("loan.returned"),
);

export default defineSchema({
  users: defineTable({
    // Clerk issuer + subject, as Convex reports it. Never taken from the client.
    tokenIdentifier: v.string(),
    // Shown to other members as "First L." (see displayName in lib/auth.ts).
    firstName: v.string(),
    lastInitial: v.optional(v.string()),
    // Used only to address notifications, and shown to the other party
    // of an approved loan. Never returned in lists.
    email: v.optional(v.string()),
    // Source of truth for authorization. Changed only by an admin or the CLI.
    role,
    trustedLender: v.boolean(),
  }).index("by_token", ["tokenIdentifier"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    // Soft delete keeps loan history and the audit trail intact.
    removedAt: v.optional(v.number()),
    removedBy: v.optional(v.id("users")),
  })
    .index("by_removed", ["removedAt"])
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category", "removedAt"]),

  loans: defineTable({
    toolId: v.id("tools"),
    lenderId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
    status: loanStatus,
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
  })
    .index("by_tool_status", ["toolId", "status"])
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_status_end", ["status", "endDate"]),

  // Transactional outbox: a mutation writes the event in the same
  // transaction as the state change, then an action delivers it to n8n
  // with retries. The body is stored signed-ready so retries resend the
  // exact same bytes and eventId.
  outbox: defineTable({
    eventId: v.string(),
    type: loanEvent,
    loanId: v.id("loans"),
    body: v.string(),
    status: v.union(v.literal("pending"), v.literal("delivered"), v.literal("failed")),
    attempts: v.number(),
    lastError: v.optional(v.string()),
    deliveredAt: v.optional(v.number()),
  })
    .index("by_event", ["eventId"])
    .index("by_status", ["status"]),

  // What the automations did, written back by n8n. One row per
  // idempotency key, so retried write-backs never duplicate.
  automationEvents: defineTable({
    idempotencyKey: v.string(),
    loanId: v.id("loans"),
    kind: v.union(v.literal("notification"), v.literal("reminder")),
    recipient: v.union(v.literal("lender"), v.literal("borrower")),
    status: v.union(v.literal("sent"), v.literal("failed")),
    channel: v.string(),
    detail: v.optional(v.string()),
    at: v.number(),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId", "at"]),

  // Failed automation runs: n8n's error workflow, and outbox deliveries
  // that ran out of retries. Shown to admins.
  automationFailures: defineTable({
    idempotencyKey: v.string(),
    source: v.union(v.literal("n8n"), v.literal("convex")),
    workflow: v.string(),
    executionId: v.optional(v.string()),
    node: v.optional(v.string()),
    message: v.string(),
    at: v.number(),
  }).index("by_key", ["idempotencyKey"]),

  // Who did what, for privileged and destructive actions.
  auditLog: defineTable({
    actorId: v.optional(v.id("users")),
    actor: v.string(),
    action: v.string(),
    targetId: v.string(),
    detail: v.optional(v.string()),
  }),
});
