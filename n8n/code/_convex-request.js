// Shared helper, prepended to every Code node that calls Convex
// (see build-workflows.mjs). Signs the request the same way Convex
// verifies it in convex/lib/signature.ts:
//   v1=hex(HMAC-SHA256(secret, "<timestamp>.<METHOD>.<path>.<body>"))
// The secret comes from the n8n container's environment, never from the
// workflow, so exported JSON holds no secrets.
const crypto = require("crypto");

function convexRequest(method, path, payload) {
  const baseUrl = $env.LENDLOOP_CONVEX_SITE_URL;
  const secret = $env.LENDLOOP_N8N_TO_CONVEX_SECRET;
  if (!baseUrl) throw new Error("LENDLOOP_CONVEX_SITE_URL is not set");
  if (!secret || secret.length < 32) throw new Error("LENDLOOP_N8N_TO_CONVEX_SECRET is not set");

  const body = payload === undefined ? "" : JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const mac = crypto.createHmac("sha256", secret).update(`${timestamp}.${method}.${path}.${body}`).digest("hex");
  return {
    method,
    url: baseUrl.replace(/\/+$/, "") + path,
    body,
    headers: {
      "content-type": "application/json",
      "x-lendloop-timestamp": timestamp,
      "x-lendloop-signature": `v1=${mac}`,
    },
  };
}
