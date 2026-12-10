"use client";

import { SignInButton, useAuth } from "@clerk/nextjs";
import Link from "next/link";

const base =
  "inline-flex items-center justify-center rounded-full font-display font-bold transition-[background-color,box-shadow,transform] duration-150 active:scale-[0.97]";

const styles = {
  /** The main call to action, on the yellow hero. */
  hero: `${base} h-14 bg-ink px-7 text-lg text-white shadow-[0_6px_0_rgb(14_26_75/0.18)] hover:bg-blue active:shadow-none`,
  /** The same call to action on the navy closing band. */
  closing: `${base} h-14 bg-sun px-7 text-lg text-ink hover:bg-white`,
  /** The small button in the top bar. */
  nav: `${base} h-10 px-4 text-[15px] text-ink ring-2 ring-inset ring-ink hover:bg-ink hover:text-sun`,
};

export function SignInCta({ variant = "hero" }: { variant?: keyof typeof styles }) {
  const { isSignedIn } = useAuth();
  const className = styles[variant];

  if (isSignedIn) {
    return (
      <Link href="/tools" className={className}>
        Open LendLoop
      </Link>
    );
  }
  return (
    <SignInButton mode="modal">
      <button className={className}>{variant === "nav" ? "Sign in" : "Sign in to lend or borrow"}</button>
    </SignInButton>
  );
}
