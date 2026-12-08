import { describe, expect, test } from "vitest";
import { requireSecret, signRequest, verifyRequest } from "../convex/lib/signature";

const secret = "s".repeat(64);
const now = 1_765_000_000;
const request = { timestamp: String(now), method: "POST", path: "/automation/reminders", body: '{"a":1}' };

describe("request signatures", () => {
  test("verify what was signed", async () => {
    const signature = await signRequest(secret, request);
    expect(signature).toMatch(/^v1=[0-9a-f]{64}$/);
    expect(await verifyRequest(secret, request, signature, now)).toEqual({ ok: true });
  });

  test("reject any change to body, path, method or timestamp", async () => {
    const signature = await signRequest(secret, request);
    for (const changed of [
      { ...request, body: '{"a":2}' },
      { ...request, path: "/automation/failures" },
      { ...request, method: "GET" },
      { ...request, timestamp: String(now + 1) },
    ]) {
      expect(await verifyRequest(secret, changed, signature, now)).toEqual({ ok: false, reason: "mismatch" });
    }
  });

  test("reject old, missing and malformed signatures", async () => {
    const signature = await signRequest(secret, request);
    expect(await verifyRequest(secret, request, signature, now + 301)).toEqual({ ok: false, reason: "stale" });
    expect(await verifyRequest(secret, request, null, now)).toEqual({ ok: false, reason: "missing" });
    expect(await verifyRequest(secret, request, "v1=abc", now)).toEqual({ ok: false, reason: "malformed" });
    expect(await verifyRequest(secret, { ...request, timestamp: "soon" }, signature, now)).toEqual({
      ok: false,
      reason: "malformed",
    });
  });

  test("refuse short secrets", () => {
    process.env.TEST_SHORT_SECRET = "too-short";
    expect(() => requireSecret("TEST_SHORT_SECRET")).toThrow(/shorter than 32/);
    delete process.env.TEST_SHORT_SECRET;
  });
});
