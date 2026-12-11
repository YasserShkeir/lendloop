# LendLoop

[![CI](https://github.com/YasserShkeir/lendloop/actions/workflows/ci.yml/badge.svg)](https://github.com/YasserShkeir/lendloop/actions/workflows/ci.yml)

**Borrow what you need. Lend what you don't.**

## Live demo

[Open LendLoop](https://lendloop-wheat.vercel.app). The shared demo data may be reset.

| Sign in as                | Email                         | Password           |
| ------------------------- | ----------------------------- | ------------------ |
| Sam Lee, lender and admin | `sam+clerk_test@example.com`  | `BorrowTogether7!` |
| Rita Gomez, borrower      | `rita+clerk_test@example.com` | `BorrowTogether7!` |

If Clerk asks for a verification code, enter **424242**.

LendLoop is a tool-lending board for neighbors. People list the tools sitting in their garage, ask to borrow each other's for a date range, and get notified and reminded by n8n workflows.

Built with Next.js 16 (App Router), Clerk, Convex, n8n and TypeScript.

![The public page: the tagline, the sign-in button and the shelf of tools on offer](docs/screenshots/landing.png)

![Browse tools](docs/screenshots/browse.png)

| Incoming requests                                   | Admin: automation health, with n8n stopped       |
| --------------------------------------------------- | ------------------------------------------------ |
| ![Incoming requests](docs/screenshots/incoming.png) | ![Automation health](docs/screenshots/admin.png) |

On a phone the header folds into a menu, the category filter becomes a dropdown, and a request opens as a sheet from the bottom edge.

| Browse                                                  | Menu                                               | Request to borrow                                        |
| ------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------- |
| ![Browse on a phone](docs/screenshots/phone-browse.png) | ![The phone menu](docs/screenshots/phone-menu.png) | ![The request sheet](docs/screenshots/phone-request.png) |

## What it does

- **Public page.** Tagline, a read-only list of the tools that are available today (name and category only, nothing about owners), drawn as a shelf that updates live, and a "Sign in to lend or borrow" button wired to Clerk.
- **Signed-in members** list tools (name, category, condition, short description), browse every tool with its availability and filter by category, request a tool for a date range, approve or decline requests on their own tools, and mark loans returned. Views: Browse, My listings, My requests, Incoming.
- **Admins** remove any listing, see every loan, mark Trusted Lenders, and see the health of the automations (deliveries that gave up, failed n8n runs) with a retry button.
- **Interface.** Works from a phone to a desktop. Page changes, filtering, and a loan moving from one state to the next are animated with React's `<ViewTransition>` and CSS, without an animation library, and all of it is switched off under `prefers-reduced-motion`.
- **Automation** through n8n: a notification for every request and status change, a daily overdue-reminder run, and an error workflow. Each loan shows its latest automation result, for example "Return reminder sent 2 days ago".

## Local setup

Requirements: Node 20.9+, pnpm, Docker, and a free Clerk account. Convex can run on your machine without an account.

```bash
pnpm install

# 1. Convex. Choose a local deployment (no account needed) or a cloud dev one.
#    Leave it running: it pushes functions and writes .env.local.
npx convex dev

# 2. Clerk. Create an application, then in the dashboard open
#    Integrations > Convex > Activate. Copy the Frontend API URL, and the
#    API keys into .env.local (see .env.example).
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev

# 3. Shared secrets for the Convex <-> n8n integration (writes n8n/.env and
#    sets the matching values on Convex; prints no secrets).
./scripts/configure-local.sh

# 4. n8n, built from n8n/Dockerfile. Imports and publishes the three
#    workflows on every start, then serves n8n on :5678.
docker compose up -d --build

# 5. The app on :3000.
pnpm dev
```

Optional:

```bash
npx convex run seed:demo    # three neighbors, seven tools, loans in every state (one overdue)
npx convex run seed:resetDemo   # later: clear listings, loans and automation records, plant the demo again
npx convex run users:setRole '{"email":"you@example.com","role":"admin"}'   # after you sign in once
```

To see the reminder workflow work without waiting for 09:00 UTC, open n8n at http://localhost:5678, open **LendLoop · Overdue reminders** and click **Execute workflow**. Run it twice: the second run sends nothing, because Convex only returns loans that have not had a reminder today.

If your Convex deployment is in the cloud, it cannot reach `localhost:5678`. Expose n8n with a tunnel (for example `cloudflared tunnel --url http://localhost:5678`) and set `N8N_LOAN_EVENTS_WEBHOOK_URL` to the tunnel URL, or use n8n Cloud.

### Checks

```bash
pnpm check     # typecheck, lint, and 31 tests (Convex functions, HTTP endpoints, signatures)
pnpm build
```

GitHub Actions runs the same checks on every push, confirms the exported n8n workflows match `n8n/code/`, and builds the app.

## Deploying

[docs/DEPLOY.md](docs/DEPLOY.md) hosts the whole thing: the app on Vercel, a Convex production deployment, Clerk, and n8n on Railway from the same `n8n/Dockerfile`.

## Environment variables

| Where                  | Name                                                                         | Purpose                                       |
| ---------------------- | ---------------------------------------------------------------------------- | --------------------------------------------- |
| `.env.local` (Next.js) | `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL`, `CONVEX_DEPLOYMENT` | Written by `npx convex dev`                   |
|                        | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`                      | Clerk keys                                    |
|                        | `NEXT_PUBLIC_CLERK_SIGN_IN_URL` and the other `NEXT_PUBLIC_CLERK_*` routes   | Sign-in pages and where to land after sign-in |
| Convex deployment env  | `CLERK_JWT_ISSUER_DOMAIN`                                                    | Which Clerk instance's tokens Convex accepts  |
|                        | `CONVEX_TO_N8N_SECRET`                                                       | Signs loan events sent to n8n                 |
|                        | `N8N_TO_CONVEX_SECRET`                                                       | Verifies requests from n8n                    |
|                        | `N8N_LOAN_EVENTS_WEBHOOK_URL`                                                | n8n webhook for loan events                   |
|                        | `LENDLOOP_APP_URL`                                                           | Base URL for links in notifications           |
| `n8n/.env` (container) | `N8N_ENCRYPTION_KEY`                                                         | Encrypts n8n's stored credentials             |
|                        | `LENDLOOP_CONVEX_SITE_URL`                                                   | Where n8n reaches Convex HTTP actions         |
|                        | `LENDLOOP_CONVEX_TO_N8N_SECRET`, `LENDLOOP_N8N_TO_CONVEX_SECRET`             | The same two secrets, seen from n8n's side    |

Templates: [`.env.example`](.env.example) and [`n8n/.env.example`](n8n/.env.example). Every real `.env` file is git-ignored.

## Architecture

```
 Browser ──(Clerk session)──▶ Next.js ─────────────▶ Clerk
    │                                                  │ JWT (aud "convex")
    └──── queries / mutations over WebSocket ──▶ Convex ◀┘
                                                   │  ▲
                 signed POST (loan events)         │  │  signed GET/POST (overdue list,
                 from the outbox, with retries     ▼  │  write-backs, failure reports)
                                                  n8n ── mock email (log)
```

- **Next.js** renders the pages. Signed-in pages read live data from Convex in the browser; the public page is server-rendered with the same public query. `app/(app)/layout.tsx` sends signed-out visitors to sign in.
- **Clerk** handles sign-in. Convex verifies Clerk's JWT on every call (`convex/auth.config.ts`).
- **Convex** holds the data and all the rules (`convex/`). Tables: `users`, `tools`, `loans`, `outbox`, `automationEvents`, `automationFailures`, `auditLog` (`convex/schema.ts`).
- **n8n** runs three workflows, exported in [`n8n/workflows/`](n8n/workflows). The JavaScript of each Code node lives in [`n8n/code/`](n8n/code) so it can be read and reviewed; `pnpm n8n:build` regenerates the JSON from it.

### Flow 1: request notifications

1. A mutation changes a loan (requested, approved, declined, cancelled, returned) and, in the same transaction, writes an event to the `outbox` table and schedules delivery. If the mutation fails, no event exists; if n8n is down, the event waits.
2. `automation.deliver` signs the stored body and POSTs it to the n8n webhook. On failure it retries with backoff (30 s, 1 min, 2 min, 4 min). After five attempts it marks the event failed and records it for admins, who can retry it.
3. **LendLoop · Loan notifications** verifies the signature over the raw request bytes (401 if it fails), writes the message for the one recipient, sends it (a mock email that logs a masked address), and writes the result back to `POST /automation/notifications`.
4. The app shows the result on the loan ("Owner notified just now").

### Flow 2: overdue reminders

1. **LendLoop · Overdue reminders** runs daily at 09:00 UTC and calls `GET /automation/overdue-loans`.
2. Convex returns approved loans past their end date that have not had a successful reminder today, each with a `reminderKey` of the form `reminder:<loanId>:<day>`.
3. n8n sends one reminder per loan. A failure for one borrower is written back as `failed` for that loan and does not stop the others.
4. n8n writes each result to `POST /automation/reminders`. The key makes the write-back idempotent: retries and re-runs on the same day update one record instead of adding another.

### Flow 3: failures are never silent

- Every HTTP call n8n makes is tried up to three times, five seconds apart.
- Both main workflows name **LendLoop · Error handler** as their error workflow. It reports the workflow name, execution id, failing node and error message to `POST /automation/failures`, never the data the run was processing. Admins see these under Admin > Automation.
- When the notification workflow fails, n8n answers the webhook with HTTP 500, so Convex keeps the event and retries it.
- Set `LENDLOOP_MOCK_FAIL_NOTIFICATIONS=true` in `n8n/.env` to watch all of this happen.

## Security decisions

**Authorization lives in Convex functions, not in the UI.** Every public function starts with one of `requireViewer`, `requireAdmin` or `requireToolOwner` (`convex/lib/auth.ts`). Members can change only their own listings and act only on requests for their own tools (as lender) or their own requests (as borrower); a third member gets `FORBIDDEN`. Tests call each function as the wrong person to prove it (`tests/access.test.ts`).

**Roles are data, set by operators.** The role is stored on the Convex `users` row, not taken from the client or from token claims, so a change applies at once and cannot be forged. Every new member is a `user`. Making someone an admin is an internal function run from the CLI; browsers cannot call internal functions. Admin actions (removing a listing, Trusted Lender changes, delivery retries) and role changes are written to `auditLog`.

**Signed in both directions, with separate keys.** Convex signs what it sends to n8n with `CONVEX_TO_N8N_SECRET`; n8n signs what it sends to Convex with `N8N_TO_CONVEX_SECRET`, so a leak of one key does not open the other direction. The signature is HMAC-SHA256 over `timestamp.METHOD.path.body`: binding the method and path stops a signed body from being replayed against another endpoint, and timestamps older than five minutes are refused. n8n verifies over the raw request bytes and compares in constant time. Both sides refuse to work when their secret is missing or shorter than 32 characters.

**Secrets stay out of code and out of the exported workflows.** Secrets live in `.env.local`, `n8n/.env` (both git-ignored) and the Convex deployment's environment. The workflow JSON reads them at run time with `$env`, so the files in `n8n/workflows/` contain no secret. There is no API key between n8n and Convex at all; the HMAC signature is the credential.

**Inputs are checked on the server.** Argument validators on every function, length limits on names, descriptions and notes, date checks (no past starts, at most 30 days, no overlap with an approved loan), a body-size limit on the HTTP endpoints, and payloads that must match the internal mutation's validator exactly (an unexpected field is a 400).

**A public n8n cannot be claimed by a stranger.** A fresh n8n lets its first visitor create the owner account. The deployment sets the owner from environment variables (`N8N_INSTANCE_OWNER_*`, with a bcrypt hash), so there is nothing to claim.

Also: security headers (`X-Frame-Options`, `nosniff`, a strict referrer policy), no `X-Powered-By`, and locally n8n listens on `127.0.0.1` only.

## Data minimization

- **Public page:** the name and category of the tools that are free today. A tool that is out on loan is left off. No owners, no borrowers, no dates.
- **Names:** members see each other as "Sam L.", never full names or emails in lists.
- **Contact details:** a member's email is shown only to the other person on an approved loan, and only while it is open. Admins do not see email addresses: their tasks do not need them.
- **Notes** a borrower writes to the owner stay in Convex and never go to n8n.
- **Loan events** carry the recipient's first name and email, the tool name, the dates and a link. Nothing about the other person.
- **Overdue list** carries the borrower's first name and email only.
- **Error reports** carry the workflow, node and message, not the data.
- **n8n** does not save successful executions (they would hold addresses); failed ones are pruned after seven days. The mock mailer logs `s***@example.com`.
- **Clerk token:** LendLoop reads only the name and email claims. An email Clerk marks unverified is not stored.
- **Deletion is soft** for listings, so loan history and the audit trail stay intact.

## Project layout

```
app/                  Next.js routes: public page, sign-in, and the signed-in (app) group
components/           UI components
convex/               schema, functions, HTTP endpoints, auth helpers, demo seed
  lib/signature.ts    HMAC signing and verification shared by both directions
n8n/
  code/               the JavaScript inside each n8n Code node
  workflows/          exported workflows, generated by build-workflows.mjs
  Dockerfile          n8n with the workflows baked in (docker-compose and hosting)
  start.sh            imports and publishes the workflows, then starts n8n
scripts/              configure-local.sh
tests/                Vitest + convex-test
.github/workflows/    CI
docs/DEPLOY.md        how the hosted demo is set up
docs/PRODUCTION.md    what I would change to run this in production
```

## Running in production

See [docs/PRODUCTION.md](docs/PRODUCTION.md).

## Trade-offs I made on purpose

- **Dates are calendar days in UTC.** Good enough for a neighborhood demo; production would store each member's time zone and remind at their local 09:00.
- **The mock mailer logs instead of sending.** The brief allows it. The node is where an email node with an n8n credential would go, passing the event id as the provider's idempotency key.
- **The signing helper is repeated in the Code nodes that need it.** `build-workflows.mjs` inserts one source file into each, so there is one place to change it.
- **Lists are capped (60 to 500 rows) instead of paginated.** Fine at this size; Convex pagination would replace the caps.
