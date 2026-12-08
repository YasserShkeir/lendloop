// Verifies the HMAC signature Convex puts on every loan event, over the raw
// request bytes. Anything unsigned, altered or older than five minutes is
// answered with 401 by the next nodes and never reaches the notification.
const crypto = require("crypto");

// Must match the path of N8N_LOAN_EVENTS_WEBHOOK_URL in Convex.
const SIGNED_PATH = "/webhook/lendloop-loan-events";
const MAX_SKEW_SECONDS = 300;

const secret = $env.LENDLOOP_CONVEX_TO_N8N_SECRET;
if (!secret || secret.length < 32) throw new Error("LENDLOOP_CONVEX_TO_N8N_SECRET is not set");

const item = $input.first();
const headers = item.json.headers || {};
const timestamp = String(headers["x-lendloop-timestamp"] || "");
const signature = String(headers["x-lendloop-signature"] || "");
const raw = item.binary && item.binary.data ? (await this.helpers.getBinaryDataBuffer(0, "data")).toString("utf8") : "";

const reject = (reason) => [{ json: { valid: false, reason } }];

if (!/^\d{1,12}$/.test(timestamp)) return reject("missing timestamp");
if (Math.abs(Date.now() / 1000 - Number(timestamp)) > MAX_SKEW_SECONDS) return reject("stale timestamp");
const match = /^v1=([0-9a-f]{64})$/.exec(signature);
if (!match) return reject("malformed signature");

const expected = crypto.createHmac("sha256", secret).update(`${timestamp}.POST.${SIGNED_PATH}.${raw}`).digest();
if (!crypto.timingSafeEqual(expected, Buffer.from(match[1], "hex"))) return reject("signature mismatch");

return [{ json: { valid: true, event: JSON.parse(raw) } }];
