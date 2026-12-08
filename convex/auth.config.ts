import type { AuthConfig } from "convex/server";

// Convex accepts only tokens issued by our Clerk instance for the "convex"
// audience. Set CLERK_JWT_ISSUER_DOMAIN in the Convex deployment's
// environment (Clerk dashboard > Convex integration > Frontend API URL).
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
