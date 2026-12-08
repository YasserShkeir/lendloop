import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { role } from "./schema";
import { audit, displayName, fail, getViewer, requireAdmin } from "./lib/auth";

/**
 * Creates or refreshes the signed-in member's row from their Clerk token.
 * Only verified token claims are used; the client sends no arguments.
 * New members are always plain users.
 */
export const ensure = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) fail("UNAUTHENTICATED", "Sign in to continue.");

    const firstName = (identity.givenName ?? identity.name ?? "Neighbor").trim().slice(0, 40);
    const lastInitial = identity.familyName?.trim().charAt(0).toUpperCase() || undefined;
    const email = identity.emailVerified === false ? undefined : identity.email;

    const existing = await getViewer(ctx);
    if (existing) {
      if (existing.firstName !== firstName || existing.lastInitial !== lastInitial || existing.email !== email) {
        await ctx.db.patch(existing._id, { firstName, lastInitial, email });
      }
      return existing._id;
    }
    return await ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      firstName,
      lastInitial,
      email,
      role: "user",
      trustedLender: false,
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) return null;
    return {
      _id: viewer._id,
      name: displayName(viewer),
      role: viewer.role,
      trustedLender: viewer.trustedLender,
    };
  },
});

/** Admin: members and their listing counts. No email addresses. */
export const listForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").take(500);
    return await Promise.all(
      users.map(async (user) => {
        const tools = await ctx.db
          .query("tools")
          .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
          .collect();
        return {
          _id: user._id,
          name: displayName(user),
          role: user.role,
          trustedLender: user.trustedLender,
          activeListings: tools.filter((t) => t.removedAt === undefined).length,
        };
      }),
    );
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    const admin = await requireAdmin(ctx);
    const user = await ctx.db.get(userId);
    if (!user) fail("NOT_FOUND", "Member not found.");
    if (user.trustedLender === trusted) return;
    await ctx.db.patch(userId, { trustedLender: trusted });
    await audit(ctx, {
      actor: admin,
      action: trusted ? "lender.trusted" : "lender.untrusted",
      targetId: userId,
    });
  },
});

/**
 * Role changes are operator actions, not app actions:
 *   npx convex run users:setRole '{"email":"you@example.com","role":"admin"}'
 * Internal functions cannot be called from a browser.
 */
export const setRole = internalMutation({
  args: { email: v.string(), role },
  handler: async (ctx, { email, role }) => {
    const matches = (await ctx.db.query("users").collect()).filter(
      (u) => u.email?.toLowerCase() === email.toLowerCase(),
    );
    if (matches.length !== 1) {
      fail("NOT_FOUND", `Expected one member with that email, found ${matches.length}. Sign in once first.`);
    }
    const [user] = matches;
    await ctx.db.patch(user._id, { role });
    await audit(ctx, { actor: "cli", action: `role.${role}`, targetId: user._id });
    return { userId: user._id, role };
  },
});
