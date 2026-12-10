# Deploying LendLoop

The hosted demo runs on four services:

| Piece   | Where                                | Why                                                                                                  |
| ------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Web app | Vercel                               | Next.js, built together with the Convex deploy                                                       |
| Backend | Convex production deployment         | Data, rules, HTTP endpoints for n8n                                                                  |
| Auth    | Clerk (development instance is fine) | Works on a `vercel.app` address; production needs your own domain                                    |
| n8n     | Railway, from `n8n/Dockerfile`       | Self-hosted, because the workflows read secrets from the environment, which n8n Cloud does not allow |

Do the steps in order: each one gives the next its URL or key.

## 1. Secrets

Generate three values and keep them in a password manager. Never commit them.

```bash
openssl rand -hex 32   # CONVEX_TO_N8N_SECRET  (= LENDLOOP_CONVEX_TO_N8N_SECRET in n8n)
openssl rand -hex 32   # N8N_TO_CONVEX_SECRET  (= LENDLOOP_N8N_TO_CONVEX_SECRET in n8n)
openssl rand -hex 32   # N8N_ENCRYPTION_KEY
```

## 2. Clerk

1. Create an application named **LendLoop** with **Email** and **Password** sign-in.
2. **Integrations > Convex > Activate.** Copy the **Frontend API URL** (`https://<name>.clerk.accounts.dev`).
3. Under **Sessions > Customize session token**, save the claims below. LendLoop reads these values when a member signs in to display their name, address loan notifications, and find the demo admin by verified email.

   ```json
   {
     "aud": "convex",
     "given_name": "{{user.first_name}}",
     "family_name": "{{user.last_name}}",
     "email": "{{user.primary_email_address}}",
     "email_verified": "{{user.email_verified}}"
   }
   ```

4. **API keys:** copy the publishable key and the secret key.

## 3. Convex

1. Create a project named **lendloop** in the Convex dashboard.
2. In its **Production** deployment, open **Settings > Environment Variables** and add:
   - `CLERK_JWT_ISSUER_DOMAIN` = the Frontend API URL from step 2
   - `CONVEX_TO_N8N_SECRET`, `N8N_TO_CONVEX_SECRET` = from step 1
   - `LENDLOOP_APP_URL` = the Vercel URL (set it after step 5 if you don't know it yet)
   - `N8N_LOAN_EVENTS_WEBHOOK_URL` = set after step 4
3. **Settings > Deploy keys:** generate a **production deploy key**.
4. Note the deployment's **HTTP Actions URL** (`https://<name>.convex.site`).

## 4. n8n on Railway

1. New service **from the GitHub repo**, **Root Directory** `n8n` (Railway finds the Dockerfile).
2. Add a **volume** mounted at `/home/node/.n8n`.
3. **Networking:** generate a domain, target port **5678**.
4. **Variables:**

   ```
   N8N_ENCRYPTION_KEY=<step 1>
   WEBHOOK_URL=https://<railway-domain>/
   N8N_EDITOR_BASE_URL=https://<railway-domain>/
   N8N_PROXY_HOPS=1
   RAILWAY_RUN_UID=0
   N8N_USER_FOLDER=/home/node
   LENDLOOP_CONVEX_SITE_URL=https://<name>.convex.site
   LENDLOOP_CONVEX_TO_N8N_SECRET=<step 1>
   LENDLOOP_N8N_TO_CONVEX_SECRET=<step 1>
   N8N_INSTANCE_OWNER_MANAGED_BY_ENV=true
   N8N_INSTANCE_OWNER_EMAIL=<your email>
   N8N_INSTANCE_OWNER_PASSWORD_HASH=<bcrypt hash of a new password, see n8n/.env.example>
   ```

   The owner variables create the n8n account at first start, so nobody else can claim a fresh public instance. `RAILWAY_RUN_UID=0` lets the container write to the volume. `N8N_USER_FOLDER=/home/node` places the n8n database in the mounted `/home/node/.n8n` directory.

5. Deploy. On every start the image imports and publishes the three workflows.
6. Back in Convex, set `N8N_LOAN_EVENTS_WEBHOOK_URL=https://<railway-domain>/webhook/lendloop-loan-events`.

## 5. Vercel

1. Import the GitHub repo. Framework: Next.js.
2. **Build command:** `npx convex deploy --cmd 'pnpm build'` (pushes the Convex functions, then builds the app against that deployment).
3. **Environment variables (Production):**

   ```
   CONVEX_DEPLOY_KEY=<step 3>
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=<step 2>
   CLERK_SECRET_KEY=<step 2>
   NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
   NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
   NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/tools
   NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/tools
   ```

4. Deploy, then set `LENDLOOP_APP_URL` in Convex to the Vercel URL if you had not.

## 6. Demo data and accounts

```bash
export CONVEX_DEPLOY_KEY=<step 3>
npx convex run seed:demo
```

In Clerk, **Users > Create user** twice, with a password you are happy to publish:

- Sam Lee, `sam+clerk_test@example.com` (lender and admin)
- Rita Gomez, `rita+clerk_test@example.com` (borrower)

Addresses with `+clerk_test` on a development instance accept the code **424242** whenever Clerk asks for one. Sign in once as each, then:

```bash
npx convex run users:setRole '{"email":"sam+clerk_test@example.com","role":"admin"}'
```

If visitors leave the demo in a mess: `npx convex run seed:resetDemo` (keeps members, replants the shelf).

## 7. Smoke test

1. Signed out, the home page lists seven tools.
2. As Sam, list a tool under **My listings**. As Rita, request it from **Browse**. As Sam, approve it under **Incoming**: within seconds the loan says "Borrower notified".
3. In n8n, open **LendLoop · Overdue reminders** and click **Execute workflow**. Under **Admin > Loans** the Extension ladder says "Return reminder sent just now". Run it again: it sends nothing.
4. **Admin > Automation** shows nothing waiting and no failures.
