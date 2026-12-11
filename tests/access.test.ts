import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { expectCode, listTool, member, requestLoan, setup } from "./setup";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("signed-out visitors", () => {
  test("see only names and categories, and cannot write", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    await listTool(alice);

    const publicList = await t.query(api.tools.listPublic, {});
    expect(publicList).toHaveLength(1);
    expect(Object.keys(publicList[0]).sort()).toEqual(["_id", "category", "name"]);

    await expectCode(
      t.mutation(api.tools.create, { name: "Saw", category: "hand_tools", condition: "good", description: "" }),
      "UNAUTHENTICATED",
    );
    await expectCode(
      t.mutation(api.loans.request, { toolId: publicList[0]._id, startDate: "2026-12-08", endDate: "2026-12-09" }),
      "UNAUTHENTICATED",
    );
    expect(await t.query(api.tools.list, {})).toEqual([]);
  });

  test("see a tool only while it is free", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    const toolId = await listTool(alice);
    const publicNames = async () => (await t.query(api.tools.listPublic, {})).map((tool) => tool.name);

    // A request that nobody has answered changes nothing.
    const loanId = await requestLoan(bob, toolId);
    expect(await publicNames()).toEqual(["Cordless drill"]);

    // Out on loan from today: off the public list, with no trace of who has it.
    await alice.as.mutation(api.loans.decide, { loanId, decision: "approve" });
    expect(await publicNames()).toEqual([]);

    await alice.as.mutation(api.loans.markReturned, { loanId });
    expect(await publicNames()).toEqual(["Cordless drill"]);

    // Booked for later is still free today.
    const later = await requestLoan(bob, toolId, "2026-12-20", "2026-12-21");
    await alice.as.mutation(api.loans.decide, { loanId: later, decision: "approve" });
    expect(await publicNames()).toEqual(["Cordless drill"]);
  });
});

describe("listings", () => {
  test("members change only their own listings", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    const toolId = await listTool(alice);

    await expectCode(
      bob.as.mutation(api.tools.update, {
        toolId,
        name: "Mine now",
        category: "garden",
        condition: "worn",
        description: "",
      }),
      "FORBIDDEN",
    );
    await expectCode(bob.as.mutation(api.tools.remove, { toolId }), "FORBIDDEN");

    await alice.as.mutation(api.tools.update, {
      toolId,
      name: "Cordless drill (18V)",
      category: "power_tools",
      condition: "like_new",
      description: "",
    });
    expect((await alice.as.query(api.tools.mine, {}))[0].name).toBe("Cordless drill (18V)");
  });

  test("admins can remove any listing, and it is audited", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const admin = await member(t, "Ada", "admin");
    const toolId = await listTool(alice);

    await admin.as.mutation(api.tools.remove, { toolId });
    expect(await t.query(api.tools.listPublic, {})).toEqual([]);

    const log = await t.run((ctx) => ctx.db.query("auditLog").collect());
    expect(log.map((entry) => entry.action)).toContain("listing.removed_by_admin");
  });
});

describe("requests", () => {
  test("only the tool's owner can answer a request or mark it returned", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    const carol = await member(t, "Carol");
    const loanId = await requestLoan(bob, await listTool(alice));

    await expectCode(bob.as.mutation(api.loans.decide, { loanId, decision: "approve" }), "FORBIDDEN");
    await expectCode(carol.as.mutation(api.loans.decide, { loanId, decision: "approve" }), "FORBIDDEN");
    await expectCode(carol.as.mutation(api.loans.cancel, { loanId }), "FORBIDDEN");

    await alice.as.mutation(api.loans.decide, { loanId, decision: "approve" });
    await expectCode(bob.as.mutation(api.loans.markReturned, { loanId }), "FORBIDDEN");
    await alice.as.mutation(api.loans.markReturned, { loanId });

    expect((await bob.as.query(api.loans.myRequests, {}))[0].status).toBe("returned");
    expect(await carol.as.query(api.loans.myRequests, {})).toEqual([]);
    expect(await carol.as.query(api.loans.incoming, {})).toEqual([]);
  });

  test("email addresses are shared only between the two people on an approved loan", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    const loanId = await requestLoan(bob, await listTool(alice));

    expect((await alice.as.query(api.loans.incoming, {}))[0].counterpart.email).toBeUndefined();
    expect((await bob.as.query(api.loans.myRequests, {}))[0].counterpart.email).toBeUndefined();

    await alice.as.mutation(api.loans.decide, { loanId, decision: "approve" });
    expect((await alice.as.query(api.loans.incoming, {}))[0].counterpart.email).toBe(bob.email);
    expect((await bob.as.query(api.loans.myRequests, {}))[0].counterpart.email).toBe(alice.email);

    const browse = JSON.stringify(await bob.as.query(api.tools.list, {}));
    expect(browse).not.toContain("@example.com");
  });
});

describe("admin", () => {
  test("admin-only functions refuse plain members", async () => {
    const t = setup();
    const bob = await member(t, "Bob");

    await expectCode(bob.as.query(api.loans.listAll, {}), "FORBIDDEN");
    await expectCode(bob.as.query(api.users.listForAdmin, {}), "FORBIDDEN");
    await expectCode(bob.as.query(api.automation.health, {}), "FORBIDDEN");
    await expectCode(bob.as.mutation(api.users.setTrustedLender, { userId: bob.id, trusted: true }), "FORBIDDEN");
  });

  test("admins mark Trusted Lenders, and members see the badge", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    const admin = await member(t, "Ada", "admin");
    await listTool(alice);

    await admin.as.mutation(api.users.setTrustedLender, { userId: alice.id, trusted: true });
    const [tool] = await bob.as.query(api.tools.list, {});
    expect(tool.owner).toEqual({ name: "Alice T.", trustedLender: true });

    const members = await admin.as.query(api.users.listForAdmin, {});
    expect(JSON.stringify(members)).not.toContain("@example.com");
  });

  test("new members always start as plain users", async () => {
    const t = setup();
    const eve = await member(t, "Eve");
    expect((await eve.as.query(api.users.me, {}))?.role).toBe("user");
  });
});
