import { httpRouter } from "convex/server";
import { ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { httpAction, type ActionCtx } from "./_generated/server";
import { todayUtc } from "./lib/constants";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, requireSecret, verifyRequest } from "./lib/signature";

// Endpoints called by n8n. Every request must carry a valid HMAC signature
// made with N8N_TO_CONVEX_SECRET (a different secret from the one Convex
// uses to sign its own webhooks), so leaking one direction's key does not
// open the other.

const MAX_BODY_BYTES = 16 * 1024;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

type Handler = (ctx: ActionCtx, body: Record<string, unknown>) => Promise<Response>;

function signedEndpoint(handler: Handler) {
  return httpAction(async (ctx, request) => {
    let secret: string;
    try {
      secret = requireSecret("N8N_TO_CONVEX_SECRET");
    } catch {
      console.error("N8N_TO_CONVEX_SECRET is not configured; refusing automation request");
      return json(503, { error: "not_configured" });
    }

    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
      return json(413, { error: "too_large" });
    }
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return json(413, { error: "too_large" });

    const path = new URL(request.url).pathname;
    const verdict = await verifyRequest(
      secret,
      { timestamp: request.headers.get(TIMESTAMP_HEADER) ?? "", method: request.method, path, body: raw },
      request.headers.get(SIGNATURE_HEADER),
    );
    if (!verdict.ok) {
      console.warn(`Rejected ${request.method} ${path}: ${verdict.reason}`);
      return json(401, { error: "invalid_signature" });
    }

    let body: Record<string, unknown> = {};
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error();
        body = parsed as Record<string, unknown>;
      } catch {
        return json(400, { error: "invalid_json" });
      }
    }

    try {
      return await handler(ctx, body);
    } catch (err) {
      // Validation errors from the internal mutations (wrong types, unknown
      // ids) are the caller's fault and must not be retried forever.
      if (err instanceof ConvexError) {
        const code = (err.data as { code?: string }).code;
        return json(code === "NOT_FOUND" ? 404 : 400, { error: code ?? "invalid" });
      }
      if (err instanceof Error && /ArgumentValidationError|Validator|Invalid argument/i.test(err.message)) {
        return json(400, { error: "invalid_arguments" });
      }
      console.error(`Automation endpoint ${path} failed`, err);
      return json(500, { error: "internal" });
    }
  });
}

// Handlers pass the parsed body straight to an internal mutation. Its argument
// validator is the schema for the payload: Convex rejects missing, extra or
// mistyped fields before the handler runs, and signedEndpoint turns that into a 400.

const http = httpRouter();

/** Overdue loans that have not had a reminder today. */
http.route({
  path: "/automation/overdue-loans",
  method: "GET",
  handler: signedEndpoint(async (ctx) => {
    const today = todayUtc();
    const loans = await ctx.runQuery(internal.automation.overdueLoans, { today });
    return json(200, { today, loans });
  }),
});

/** Write-back: a reminder was sent (or failed). Idempotent on reminderKey. */
http.route({
  path: "/automation/reminders",
  method: "POST",
  handler: signedEndpoint(async (ctx, body) => {
    const result = await ctx.runMutation(internal.automation.recordReminder, body as never);
    return json(200, { ok: true, ...result });
  }),
});

/** Write-back: a loan notification was sent (or failed). Idempotent on eventId. */
http.route({
  path: "/automation/notifications",
  method: "POST",
  handler: signedEndpoint(async (ctx, body) => {
    const result = await ctx.runMutation(internal.automation.recordNotification, body as never);
    return json(200, { ok: true, ...result });
  }),
});

/** n8n's error workflow reports failed executions here so admins see them. */
http.route({
  path: "/automation/failures",
  method: "POST",
  handler: signedEndpoint(async (ctx, body) => {
    const result = await ctx.runMutation(internal.automation.recordFailure, body as never);
    return json(200, { ok: true, ...result });
  }),
});

export default http;
