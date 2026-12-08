// Mock email delivery: logs the message with the address masked. To send
// real email, replace this node with an email node (SMTP, Resend, Postmark)
// that uses an n8n credential and passes eventId as the provider's
// idempotency key, so a retried event is not emailed twice.
//
// Set LENDLOOP_MOCK_FAIL_NOTIFICATIONS=true to watch a failure travel
// through the error workflow and Convex's delivery retries.
const { eventId, to, subject } = $input.first().json;

if ($env.LENDLOOP_MOCK_FAIL_NOTIFICATIONS === "true") {
  throw new Error("Mock mail provider is unavailable (LENDLOOP_MOCK_FAIL_NOTIFICATIONS=true)");
}
if (!to) {
  return [{ json: { eventId, status: "failed", channel: "mock-email", detail: "No verified email address" } }];
}

const masked = to.replace(/^(.).*(@.*)$/, "$1***$2");
console.log(`[mock-email] to=${masked} subject="${subject}" idempotency-key=${eventId}`);
return [{ json: { eventId, status: "sent", channel: "mock-email" } }];
