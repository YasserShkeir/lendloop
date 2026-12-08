import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { MAX_DELIVERY_ATTEMPTS } from "../convex/automation";
import { signRequest, verifyRequest } from "../convex/lib/signature";
import { C2N_SECRET, N2C_SECRET, TODAY, listTool, member, requestLoan, setup, type T } from "./setup";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** Calls a Convex HTTP route the way n8n does. */
async function signedFetch(t: T, method: "GET" | "POST", path: string, body?: unknown, secret = N2C_SECRET) {
  const raw = body === undefined ? "" : JSON.stringify(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = await signRequest(secret, { timestamp, method, path, body: raw });
  return await t.fetch(path, {
    method,
    headers: { "x-lendloop-timestamp": timestamp, "x-lendloop-signature": signature },
    body: method === "POST" ? raw : undefined,
  });
}

async function overdueLoan(t: T): Promise<Id<"loans">> {
  const alice = await member(t, "Alice");
  const bob = await member(t, "Bob");
  const loanId = await requestLoan(bob, await listTool(alice), TODAY, TODAY);
  await alice.as.mutation(api.loans.decide, { loanId, decision: "approve" });
  vi.setSystemTime(new Date("2026-12-11T09:00:00Z"));
  return loanId;
}

describe("loan events to n8n", () => {
  test("carry only what the notification needs, and are signed", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    const toolId = await listTool(alice);
    await bob.as.mutation(api.loans.request, {
      toolId,
      startDate: TODAY,
      endDate: "2026-12-09",
      note: "For a shelf, I can pick it up tonight",
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const fetchMock = vi.mocked(fetch);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = init.body as string;
    const payload = JSON.parse(body);

    expect(url).toBe("https://n8n.test/webhook/lendloop-loan-events");
    expect(payload).toMatchObject({
      type: "loan.requested",
      tool: { name: "Cordless drill" },
      recipient: { role: "lender", firstName: "Alice", email: alice.email },
      link: "https://lendloop.test/incoming",
    });
    // Nothing about the borrower, and not the private note.
    expect(body).not.toContain("Bob");
    expect(body).not.toContain(bob.email);
    expect(body).not.toContain("shelf");

    const headers = init.headers as Record<string, string>;
    const verdict = await verifyRequest(
      C2N_SECRET,
      { timestamp: headers["x-lendloop-timestamp"], method: "POST", path: "/webhook/lendloop-loan-events", body },
      headers["x-lendloop-signature"],
    );
    expect(verdict).toEqual({ ok: true });
    expect(headers["idempotency-key"]).toBe(payload.eventId);
  });

  test("retry with backoff, then give up visibly", async () => {
    const t = setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("down", { status: 503 })),
    );
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    await requestLoan(bob, await listTool(alice));

    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(fetch).toHaveBeenCalledTimes(MAX_DELIVERY_ATTEMPTS);
    const [item] = await t.run((ctx) => ctx.db.query("outbox").collect());
    expect(item).toMatchObject({
      status: "failed",
      attempts: MAX_DELIVERY_ATTEMPTS,
      lastError: "n8n answered HTTP 503",
    });

    const admin = await member(t, "Ada", "admin");
    const health = await admin.as.query(api.automation.health, {});
    expect(health.failedDeliveries).toHaveLength(1);
    expect(health.failures[0].workflow).toBe("Loan event delivery");
    expect(JSON.stringify(health)).not.toContain("@example.com");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("ok")),
    );
    await admin.as.mutation(api.automation.retryDelivery, { outboxId: item._id });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await t.run((ctx) => ctx.db.get(item._id)))?.status).toBe("delivered");
  });
});

describe("signed endpoints for n8n", () => {
  test("reject missing, forged, cross-endpoint and stale signatures", async () => {
    const t = setup();
    const path = "/automation/overdue-loans";

    expect((await t.fetch(path, { method: "GET" })).status).toBe(401);
    expect((await signedFetch(t, "GET", path, undefined, "x".repeat(64))).status).toBe(401);

    // A valid signature for another endpoint does not work here.
    const timestamp = String(Math.floor(Date.now() / 1000));
    const other = await signRequest(N2C_SECRET, { timestamp, method: "GET", path: "/automation/reminders", body: "" });
    const crossed = await t.fetch(path, {
      method: "GET",
      headers: { "x-lendloop-timestamp": timestamp, "x-lendloop-signature": other },
    });
    expect(crossed.status).toBe(401);

    const old = String(Math.floor(Date.now() / 1000) - 600);
    const stale = await t.fetch(path, {
      method: "GET",
      headers: {
        "x-lendloop-timestamp": old,
        "x-lendloop-signature": await signRequest(N2C_SECRET, { timestamp: old, method: "GET", path, body: "" }),
      },
    });
    expect(stale.status).toBe(401);

    expect((await signedFetch(t, "GET", path)).status).toBe(200);
  });

  test("refuse to work without a configured secret", async () => {
    const t = setup();
    vi.stubEnv("N8N_TO_CONVEX_SECRET", "");
    expect((await signedFetch(t, "GET", "/automation/overdue-loans")).status).toBe(503);
  });

  test("overdue loans come with a reminder key and only the borrower's first name and email", async () => {
    const t = setup();
    const loanId = await overdueLoan(t);

    const response = await signedFetch(t, "GET", "/automation/overdue-loans");
    const { today, loans } = await response.json();
    expect(today).toBe("2026-12-11");
    expect(loans).toEqual([
      {
        loanId,
        reminderKey: `reminder:${loanId}:2026-12-11`,
        endDate: TODAY,
        daysOverdue: 3,
        toolName: "Cordless drill",
        borrower: { firstName: "Bob", email: "bob@example.com" },
      },
    ]);
  });

  test("reminder write-backs are idempotent and hide the loan from today's list", async () => {
    const t = setup();
    const loanId = await overdueLoan(t);
    const reminder = { loanId, reminderKey: `reminder:${loanId}:2026-12-11`, status: "sent", channel: "mock-email" };

    const first = await signedFetch(t, "POST", "/automation/reminders", reminder);
    const second = await signedFetch(t, "POST", "/automation/reminders", reminder);
    expect(await first.json()).toEqual({ ok: true, duplicate: false });
    expect(await second.json()).toEqual({ ok: true, duplicate: true });

    const events = await t.run((ctx) => ctx.db.query("automationEvents").collect());
    expect(events).toHaveLength(1);

    const { loans } = await (await signedFetch(t, "GET", "/automation/overdue-loans")).json();
    expect(loans).toEqual([]);

    // The next day the loan is due for another reminder.
    vi.setSystemTime(new Date("2026-12-12T09:00:00Z"));
    const next = await (await signedFetch(t, "GET", "/automation/overdue-loans")).json();
    expect(next.loans[0].reminderKey).toBe(`reminder:${loanId}:2026-12-12`);
  });

  test("a later success replaces a failed reminder; the borrower sees it on the loan", async () => {
    const t = setup();
    const loanId = await overdueLoan(t);
    const key = `reminder:${loanId}:2026-12-11`;

    await signedFetch(t, "POST", "/automation/reminders", {
      loanId,
      reminderKey: key,
      status: "failed",
      channel: "mock-email",
    });
    await signedFetch(t, "POST", "/automation/reminders", {
      loanId,
      reminderKey: key,
      status: "sent",
      channel: "mock-email",
    });

    const bob = t.withIdentity({ tokenIdentifier: "https://clerk.test|Bob" });
    const [loan] = await bob.query(api.loans.myRequests, {});
    expect(loan.activity).toEqual([expect.objectContaining({ kind: "reminder", status: "sent" })]);
  });

  test("bad write-backs get 4xx, not retried forever", async () => {
    const t = setup();
    const loanId = await overdueLoan(t);

    const wrongKey = await signedFetch(t, "POST", "/automation/reminders", {
      loanId,
      reminderKey: "reminder:someone-else:2026-12-11",
      status: "sent",
      channel: "mock-email",
    });
    expect(wrongKey.status).toBe(400);

    const unknownEvent = await signedFetch(t, "POST", "/automation/notifications", {
      eventId: "not-a-real-event",
      status: "sent",
      channel: "mock-email",
    });
    expect(unknownEvent.status).toBe(404);

    const extraField = await signedFetch(t, "POST", "/automation/failures", {
      workflow: "x",
      executionId: "1",
      message: "boom",
      payload: { email: "leak@example.com" },
    });
    expect(extraField.status).toBe(400);
  });

  test("notification write-backs attach to the loan once", async () => {
    const t = setup();
    const alice = await member(t, "Alice");
    const bob = await member(t, "Bob");
    await requestLoan(bob, await listTool(alice));
    const [event] = await t.run((ctx) => ctx.db.query("outbox").collect());

    const body = { eventId: event.eventId, status: "sent", channel: "mock-email" };
    await signedFetch(t, "POST", "/automation/notifications", body);
    const again = await signedFetch(t, "POST", "/automation/notifications", body);
    expect(await again.json()).toEqual({ ok: true, duplicate: true });

    const [loan] = await alice.as.query(api.loans.incoming, {});
    expect(loan.activity).toHaveLength(1);
  });

  test("failed n8n runs are recorded once per execution", async () => {
    const t = setup();
    const failure = { workflow: "LendLoop · Overdue reminders", executionId: "42", node: "Fetch", message: "timeout" };
    await signedFetch(t, "POST", "/automation/failures", failure);
    await signedFetch(t, "POST", "/automation/failures", failure);

    const rows = await t.run((ctx) => ctx.db.query("automationFailures").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: "n8n", node: "Fetch", message: "timeout" });
  });
});

test("reminder keys are scoped to one loan and one day", async () => {
  const t = setup();
  const loanId = await overdueLoan(t);
  const result = await t.mutation(internal.automation.recordReminder, {
    loanId,
    reminderKey: `reminder:${loanId}:2026-12-11`,
    status: "sent",
    channel: "mock-email",
  });
  expect(result).toEqual({ duplicate: false });
});

test("a loan shows its most recent automation first", async () => {
  const t = setup();
  const alice = await member(t, "Alice");
  const bob = await member(t, "Bob");
  const loanId = await requestLoan(bob, await listTool(alice));
  await alice.as.mutation(api.loans.decide, { loanId, decision: "approve" });
  const events = await t.run((ctx) => ctx.db.query("outbox").collect());
  const requested = events.find((e) => e.type === "loan.requested")!;
  const approved = events.find((e) => e.type === "loan.approved")!;

  // The approval's result arrives first, then a late retry of the request's.
  await signedFetch(t, "POST", "/automation/notifications", {
    eventId: approved.eventId,
    status: "sent",
    channel: "mock-email",
  });
  vi.advanceTimersByTime(60_000);
  await signedFetch(t, "POST", "/automation/notifications", {
    eventId: requested.eventId,
    status: "failed",
    channel: "mock-email",
  });
  vi.advanceTimersByTime(60_000);
  await signedFetch(t, "POST", "/automation/notifications", {
    eventId: requested.eventId,
    status: "sent",
    channel: "mock-email",
  });

  const [loan] = await bob.as.query(api.loans.myRequests, {});
  expect(loan.activity.map((a) => a.recipient)).toEqual(["lender", "borrower"]);
});
