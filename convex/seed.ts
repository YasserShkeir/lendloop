import { internalMutation } from "./_generated/server";
import { todayUtc } from "./lib/constants";

const DAY = 86_400_000;
const shift = (days: number) => todayUtc(Date.now() + days * DAY);

/**
 * Demo data for local development: three neighbors, a shelf of tools, and
 * loans in every state, including one that is overdue so the reminder
 * workflow has work to do.
 *   npx convex run seed:demo
 * Internal, so it cannot be called from a browser. Does nothing twice.
 */
export const demo = internalMutation({
  args: {},
  handler: async (ctx) => {
    const seeded = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", "demo|maya"))
      .unique();
    if (seeded) return "Skipped: demo data is already there.";

    const person = (firstName: string, lastInitial: string, trustedLender = false) =>
      ctx.db.insert("users", {
        tokenIdentifier: `demo|${firstName.toLowerCase()}`,
        firstName,
        lastInitial,
        email: `${firstName.toLowerCase()}@demo.lendloop.test`,
        role: "user",
        trustedLender,
      });
    const maya = await person("Maya", "R", true);
    const omar = await person("Omar", "H");
    const lena = await person("Lena", "K");

    const tool = (
      ownerId: typeof maya,
      name: string,
      category: "power_tools" | "garden" | "kitchen" | "camping" | "cleaning" | "hand_tools",
      condition: "like_new" | "good" | "fair" | "worn",
      description: string,
    ) => ctx.db.insert("tools", { ownerId, name, category, condition, description });

    const drill = await tool(maya, "Cordless drill", "power_tools", "good", "18V with two batteries and a charger.");
    const ladder = await tool(
      maya,
      "Extension ladder",
      "hand_tools",
      "fair",
      "Reaches about 6 m. Heavy, bring a friend.",
    );
    await tool(maya, "Pressure washer", "cleaning", "like_new", "Patio and car attachments included.");
    const tent = await tool(omar, "Four-person tent", "camping", "good", "Pitched in ten minutes. Comes with stakes.");
    await tool(omar, "Hedge trimmer", "garden", "worn", "Electric, 10 m cable.");
    await tool(lena, "Stand mixer", "kitchen", "like_new", "Dough hook, whisk and paddle.");
    await tool(lena, "Camping stove", "camping", "good", "Single burner. Gas not included.");

    const loan = (
      toolId: typeof drill,
      lenderId: typeof maya,
      borrowerId: typeof maya,
      start: number,
      end: number,
      status: "pending" | "approved" | "returned" | "declined",
    ) =>
      ctx.db.insert("loans", {
        toolId,
        lenderId,
        borrowerId,
        startDate: shift(start),
        endDate: shift(end),
        status,
        decidedAt: status === "pending" ? undefined : Date.now(),
        returnedAt: status === "returned" ? Date.now() : undefined,
      });

    await loan(ladder, maya, omar, -6, -2, "approved"); // overdue: due 2 days ago
    await loan(tent, omar, lena, 0, 3, "approved"); // out now
    await loan(drill, maya, lena, 2, 4, "pending");
    await loan(drill, maya, omar, -20, -18, "returned");
    return "Seeded 3 neighbors, 7 tools and 4 loans.";
  },
});
