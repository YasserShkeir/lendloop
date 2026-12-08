import { convexTest } from "convex-test";
import { vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";

export const modules = import.meta.glob("../convex/**/*.ts");

export const TODAY = "2026-12-08";
export const C2N_SECRET = "c".repeat(64);
export const N2C_SECRET = "n".repeat(64);

export function setup() {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T10:00:00Z`));
  vi.stubEnv("CONVEX_TO_N8N_SECRET", C2N_SECRET);
  vi.stubEnv("N8N_TO_CONVEX_SECRET", N2C_SECRET);
  vi.stubEnv("N8N_LOAN_EVENTS_WEBHOOK_URL", "https://n8n.test/webhook/lendloop-loan-events");
  vi.stubEnv("LENDLOOP_APP_URL", "https://lendloop.test");
  // Deliveries are tested explicitly; by default n8n accepts everything.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("ok")),
  );
  return convexTest(schema, modules);
}

export type T = ReturnType<typeof setup>;

export async function member(t: T, name: string, role: "user" | "admin" = "user") {
  const email = `${name.toLowerCase()}@example.com`;
  const as = t.withIdentity({
    tokenIdentifier: `https://clerk.test|${name}`,
    subject: name,
    issuer: "https://clerk.test",
    givenName: name,
    familyName: "Tester",
    email,
    emailVerified: true,
  });
  const id = await as.mutation(api.users.ensure, {});
  if (role === "admin") await t.mutation(internal.users.setRole, { email, role: "admin" });
  return { as, id, email };
}

export async function listTool(owner: Awaited<ReturnType<typeof member>>, name = "Cordless drill") {
  return await owner.as.mutation(api.tools.create, {
    name,
    category: "power_tools",
    condition: "good",
    description: "18V with two batteries.",
  });
}

export async function requestLoan(
  borrower: Awaited<ReturnType<typeof member>>,
  toolId: Id<"tools">,
  startDate = TODAY,
  endDate = "2026-12-10",
) {
  return await borrower.as.mutation(api.loans.request, { toolId, startDate, endDate });
}

/** Asserts a Convex function call fails with the given error code. */
export async function expectCode(promise: Promise<unknown>, code: string) {
  try {
    await promise;
  } catch (error) {
    const data = (error as { data?: { code?: string } }).data;
    if (data?.code === code) return;
    throw new Error(`Expected ${code}, got ${data?.code ?? String(error)}`);
  }
  throw new Error(`Expected ${code}, but the call succeeded`);
}
