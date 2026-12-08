# Running LendLoop in production

What I would change, roughly in the order I would do it.

## Hosting and accounts

- **Separate production instances** of Convex and Clerk (Clerk on a custom domain), and the Next.js app on Vercel with preview deployments wired to Convex preview deployments.
- **Require MFA for admins** in Clerk, and keep role changes as an operator action with a second person approving.

## n8n

- **Run n8n behind TLS** (a reverse proxy or the host's own TLS), with Postgres instead of SQLite and queue mode with at least one worker, so a slow run does not block webhooks.
- **Upgrade to n8n 3.x** after re-testing the workflows. They were built and tested on 2.50.8, the version pinned in `n8n/Dockerfile`.
- **Move the secrets out of the environment.** Today Code nodes read them with `$env`, which needs `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` and lets any workflow on the instance read any variable. In production I would use n8n's external secrets (Vault, AWS Secrets Manager) or a small signing service, and turn env access back off.
- **Run Code nodes in external task runners** (the `n8nio/runners` image), isolated from the main process.
- **Restrict who can reach the webhook**: an allowlist of Convex's egress, or a WAF rule, on top of the signature.

## Integration

- **Rotate secrets without downtime**: accept two secrets at once (current and previous) and send a key id with the signature.
- **Real email** through Resend, Postmark or SES with an n8n credential, passing `eventId` or `reminderKey` as the provider's idempotency key; add unsubscribe and notification preferences.
- **Reminders in local time**: store a time zone per member and run the reminder job hourly for people whose 09:00 it is.
- **Dead-letter handling**: alert when an outbox event gives up, instead of waiting for an admin to look.

## Observability

- **Errors**: Sentry in Next.js and in Convex actions.
- **Logs and metrics**: Convex log streams to Datadog; dashboards for outbox age, delivery failures and webhook latency.
- **Alerts**: on any `automationFailures` row, on outbox events older than ten minutes, and an uptime check on the n8n webhook.

## Data and privacy

- **Retention**: delete `automationEvents` and `automationFailures` after 90 days and n8n failed executions after seven, and document it.
- **Account deletion**: a Clerk `user.deleted` webhook (verified with Svix) that removes the member's listings and anonymizes their loans.
- **Export**: let members download their own data.
- **Audit log**: append-only storage outside the app database, with the request id and IP.

## App

- **Pagination** with Convex's `paginate` instead of capped lists.
- **Rate limits** on mutations (Convex rate-limiter component), so one account cannot flood owners with requests.
- **Moderation**: a reason when an admin removes a listing, a notification to the owner, and member reports.
- **Content Security Policy** header, tuned for Clerk and Convex.
- **End-to-end tests** in CI (Playwright with Clerk test users) on top of the Convex tests.
