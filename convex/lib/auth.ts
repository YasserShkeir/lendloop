import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

// Every rule about who may do what lives in this file and in the functions
// that call it. The UI hides buttons for convenience only.

export type ErrorCode = "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "INVALID" | "CONFLICT";

export function fail(code: ErrorCode, message: string): never {
  throw new ConvexError({ code, message });
}

type Ctx = QueryCtx | MutationCtx;

export async function getViewer(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
}

export async function requireViewer(ctx: Ctx): Promise<Doc<"users">> {
  const viewer = await getViewer(ctx);
  if (!viewer) fail("UNAUTHENTICATED", "Sign in to continue.");
  return viewer;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const viewer = await requireViewer(ctx);
  if (viewer.role !== "admin") fail("FORBIDDEN", "Admins only.");
  return viewer;
}

export async function requireToolOwner(
  ctx: Ctx,
  toolId: Id<"tools">,
): Promise<{ viewer: Doc<"users">; tool: Doc<"tools"> }> {
  const viewer = await requireViewer(ctx);
  const tool = await ctx.db.get(toolId);
  if (!tool || tool.removedAt !== undefined) fail("NOT_FOUND", "That listing no longer exists.");
  if (tool.ownerId !== viewer._id) fail("FORBIDDEN", "You can only change your own listings.");
  return { viewer, tool };
}

/** "Sam K." — the only form of a member's name other members see. */
export function displayName(user: Pick<Doc<"users">, "firstName" | "lastInitial"> | null): string {
  if (!user) return "Former member";
  return user.lastInitial ? `${user.firstName} ${user.lastInitial}.` : user.firstName;
}

export async function audit(
  ctx: MutationCtx,
  entry: { actor: Doc<"users"> | "cli"; action: string; targetId: string; detail?: string },
): Promise<void> {
  await ctx.db.insert("auditLog", {
    actorId: entry.actor === "cli" ? undefined : entry.actor._id,
    actor: entry.actor === "cli" ? "cli" : displayName(entry.actor),
    action: entry.action,
    targetId: entry.targetId,
    detail: entry.detail,
  });
}
