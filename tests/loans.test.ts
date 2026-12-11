import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { expectCode, listTool, member, requestLoan, setup } from "./setup";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("borrow requests", () => {
  test("refuse your own tool, past dates, long loans and overlaps", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    const toolId = await listTool(alice);

    await expectCode(requestLoan(alice, toolId), "INVALID");
    await expectCode(requestLoan(bob, toolId, "2026-12-01", "2026-12-02"), "INVALID");
    await expectCode(requestLoan(bob, toolId, "2026-12-10", "2026-12-09"), "INVALID");
    await expectCode(requestLoan(bob, toolId, "2026-12-08", "2027-01-20"), "INVALID");

    const loanId = await requestLoan(bob, toolId, "2026-12-08", "2026-12-10");
    await expectCode(requestLoan(bob, toolId, "2026-12-09", "2026-12-12"), "CONFLICT");

    await alice.as.mutation(api.loans.decide, { loanId, decision: "approve" });
    const carol = await member(t, "Carol");
    await expectCode(requestLoan(carol, toolId, "2026-12-10", "2026-12-11"), "CONFLICT");
    await requestLoan(carol, toolId, "2026-12-11", "2026-12-12");
  });

  test("approving one request declines the ones it overlaps", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    const carol = await member(t, "Carol");
    const toolId = await listTool(alice);

    const bobs = await requestLoan(bob, toolId, "2026-12-08", "2026-12-10");
    await requestLoan(carol, toolId, "2026-12-09", "2026-12-09");
    await requestLoan(carol, toolId, "2026-12-20", "2026-12-21");

    await alice.as.mutation(api.loans.decide, { loanId: bobs, decision: "approve" });
    const statuses = (await carol.as.query(api.loans.myRequests, {})).map((l) => [l.startDate, l.status]);
    expect(statuses).toEqual(
      expect.arrayContaining([
        ["2026-12-09", "declined"],
        ["2026-12-20", "pending"],
      ]),
    );
    await expectCode(alice.as.mutation(api.loans.decide, { loanId: bobs, decision: "decline" }), "CONFLICT");
  });

  test("availability follows the loan", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    const toolId = await listTool(alice);
    const loanId = await requestLoan(bob, toolId);

    expect((await bob.as.query(api.tools.list, {}))[0].availability).toEqual({ state: "available" });
    await alice.as.mutation(api.loans.decide, { loanId, decision: "approve" });
    expect((await bob.as.query(api.tools.list, {}))[0].availability).toEqual({
      state: "on_loan",
      until: "2026-12-10",
      overdue: false,
    });

    vi.setSystemTime(new Date("2026-12-12T09:00:00Z"));
    expect((await bob.as.query(api.tools.list, {}))[0].availability).toMatchObject({ overdue: true });
    expect((await bob.as.query(api.loans.myRequests, {}))[0].overdue).toBe(true);

    await alice.as.mutation(api.loans.markReturned, { loanId });
    expect((await bob.as.query(api.tools.list, {}))[0].availability).toEqual({ state: "available" });
  });

  test("removing a listing cancels what has not started and keeps the loan in progress", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    const carol = await member(t, "Carol");
    const toolId = await listTool(alice);

    const current = await requestLoan(bob, toolId, "2026-12-08", "2026-12-09");
    const future = await requestLoan(carol, toolId, "2026-12-15", "2026-12-16");
    const pending = await requestLoan(carol, toolId, "2026-12-20", "2026-12-21");
    await alice.as.mutation(api.loans.decide, { loanId: current, decision: "approve" });
    await alice.as.mutation(api.loans.decide, { loanId: future, decision: "approve" });

    await alice.as.mutation(api.tools.remove, { toolId });
    const byId = new Map((await alice.as.query(api.loans.incoming, {})).map((l) => [l._id, l.status]));
    expect(byId.get(current)).toBe("approved");
    expect(byId.get(future)).toBe("cancelled");
    expect(byId.get(pending)).toBe("cancelled");

    await alice.as.mutation(api.loans.markReturned, { loanId: current });
  });

  test("borrowers cancel only before the loan starts", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    const toolId = await listTool(alice);
    const started = await requestLoan(bob, toolId, "2026-12-08", "2026-12-09");
    await alice.as.mutation(api.loans.decide, { loanId: started, decision: "approve" });

    await expectCode(bob.as.mutation(api.loans.cancel, { loanId: started }), "CONFLICT");
    const later = await requestLoan(bob, toolId, "2026-12-20", "2026-12-21");
    await bob.as.mutation(api.loans.cancel, { loanId: later });
  });
});

describe("demo data", () => {
  test("resetDemo clears what visitors changed and keeps members", async () => {
    const t = setup();
    const sam = await member(t, "Sam");
    expect(await t.mutation(internal.seed.demo, {})).toMatch(/Seeded 3 neighbors, 7 tools and 4 loans/);
    expect(await t.mutation(internal.seed.demo, {})).toMatch(/Skipped/);

    await listTool(sam, "Circular saw");
    const result = await t.mutation(internal.seed.resetDemo, {});
    expect(result).toMatch(/Removed .* rows\. Seeded 3 neighbors, 7 tools and 4 loans/);

    // Seven tools are listed; the ladder (overdue) and the tent (out now) are not free today.
    const names = (await t.query(api.tools.listPublic, {})).map((tool) => tool.name);
    expect(names).toHaveLength(5);
    expect(names).not.toContain("Circular saw");
    expect(names).not.toContain("Extension ladder");
    expect(names).not.toContain("Four-person tent");
    expect(await sam.as.query(api.users.me, {})).not.toBeNull();
    const users = await t.run((ctx) => ctx.db.query("users").collect());
    expect(users).toHaveLength(4);
  });
});
