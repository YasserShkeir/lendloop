import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { audit } from "./lib/auth";
import type { Category, Condition } from "./lib/constants";
import { todayUtc } from "./lib/constants";

// Demo data: three neighbors, a shelf of tools, and loans in every state,
// including one that is overdue so the reminder workflow has work to do.
// Both functions are internal: only someone with the deploy key can run them.
//
//   npx convex run seed:demo         # once, on an empty deployment
//   npx convex run seed:resetDemo    # put the demo back the way it was

const DAY = 86_400_000;
const shift = (days: number) => todayUtc(Date.now() + days * DAY);

const NEIGHBORS = [
  { firstName: "Maya", lastInitial: "R", trustedLender: true },
  { firstName: "Omar", lastInitial: "H", trustedLender: false },
  { firstName: "Lena", lastInitial: "K", trustedLender: false },
] as const;

type Shelf = { owner: 0 | 1 | 2; name: string; category: Category; condition: Condition; description: string };

const SHELF: Shelf[] = [
  {
    owner: 0,
    name: "Cordless drill",
    category: "power_tools",
    condition: "good",
    description: "18V with two batteries and a charger.",
  },
  {
    owner: 0,
    name: "Extension ladder",
    category: "hand_tools",
    condition: "fair",
    description: "Reaches about 6 m. Heavy, bring a friend.",
  },
  {
    owner: 0,
    name: "Pressure washer",
    category: "cleaning",
    condition: "like_new",
    description: "Patio and car attachments included.",
  },
  {
    owner: 1,
    name: "Four-person tent",
    category: "camping",
    condition: "good",
    description: "Pitched in ten minutes. Comes with stakes.",
  },
  { owner: 1, name: "Hedge trimmer", category: "garden", condition: "worn", description: "Electric, 10 m cable." },
  {
    owner: 2,
    name: "Stand mixer",
    category: "kitchen",
    condition: "like_new",
    description: "Dough hook, whisk and paddle.",
  },
  {
    owner: 2,
    name: "Camping stove",
    category: "camping",
    condition: "good",
    description: "Single burner. Gas not included.",
  },
];

// [tool index, borrower, start offset, end offset, status]
const LOANS: [number, 0 | 1 | 2, number, number, "pending" | "approved" | "returned"][] = [
  [1, 1, -6, -2, "approved"], // ladder, overdue by two days
  [3, 2, 0, 3, "approved"], // tent, out now
  [0, 2, 2, 4, "pending"], // drill, waiting for Maya
  [0, 1, -20, -18, "returned"], // drill, history
];

async function neighbors(ctx: MutationCtx): Promise<Id<"users">[]> {
  const ids: Id<"users">[] = [];
  for (const person of NEIGHBORS) {
    const tokenIdentifier = `demo|${person.firstName.toLowerCase()}`;
    const existing = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", tokenIdentifier))
      .unique();
    ids.push(
      existing?._id ??
        (await ctx.db.insert("users", {
          ...person,
          tokenIdentifier,
          email: `${person.firstName.toLowerCase()}@demo.lendloop.test`,
          role: "user",
        })),
    );
  }
  return ids;
}

async function plantShelf(ctx: MutationCtx) {
  const people = await neighbors(ctx);
  const tools: Id<"tools">[] = [];
  for (const { owner, ...tool } of SHELF) {
    tools.push(await ctx.db.insert("tools", { ...tool, ownerId: people[owner] }));
  }
  for (const [toolIndex, borrower, start, end, status] of LOANS) {
    await ctx.db.insert("loans", {
      toolId: tools[toolIndex],
      lenderId: people[SHELF[toolIndex].owner],
      borrowerId: people[borrower],
      startDate: shift(start),
      endDate: shift(end),
      status,
      decidedAt: status === "pending" ? undefined : Date.now(),
      returnedAt: status === "returned" ? Date.now() : undefined,
    });
  }
  return `Seeded ${NEIGHBORS.length} neighbors, ${SHELF.length} tools and ${LOANS.length} loans.`;
}

export const demo = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (await ctx.db.query("tools").first()) return "Skipped: there are already tools. Use seed:resetDemo.";
    return await plantShelf(ctx);
  },
});

/**
 * Clears listings, loans and automation records, keeps members and the
 * audit log, and plants the demo shelf again. For a public demo that
 * visitors have changed.
 */
export const resetDemo = internalMutation({
  args: {},
  handler: async (ctx) => {
    let removed = 0;
    for (const table of ["loans", "tools", "outbox", "automationEvents", "automationFailures"] as const) {
      for (const row of await ctx.db.query(table).collect()) {
        await ctx.db.delete(row._id);
        removed++;
      }
    }
    await audit(ctx, { actor: "cli", action: "demo.reset", targetId: "all", detail: `${removed} rows removed` });
    return `Removed ${removed} rows. ${await plantShelf(ctx)}`;
  },
});
