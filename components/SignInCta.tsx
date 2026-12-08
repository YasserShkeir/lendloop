"use client";

import { SignInButton, useAuth } from "@clerk/nextjs";
import Link from "next/link";

const base =
  "inline-flex items-center justify-center rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function SignInCta({ compact = false }: { compact?: boolean }) {
  const { isSignedIn } = useAuth();
  const className = compact
    ? `${base} h-9 border border-line bg-surface px-3.5 text-sm hover:border-ink/30`
    : `${base} h-11 bg-accent px-5 text-white hover:bg-accent-strong`;

  if (isSignedIn) {
    return (
      <Link href="/tools" className={className}>
        Open LendLoop
      </Link>
    );
  }
  return (
    <SignInButton mode="modal">
      <button className={className}>{compact ? "Sign in" : "Sign in to lend or borrow"}</button>
    </SignInButton>
  );
}
