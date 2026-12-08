"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/errors";
import { Logo } from "./Logo";
import { Button, ErrorText, Loading } from "./ui";

const NAV = [
  { href: "/tools", label: "Browse" },
  { href: "/listings", label: "My listings" },
  { href: "/requests", label: "My requests" },
  { href: "/incoming", label: "Incoming" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const ensure = useMutation(api.users.ensure);
  const [member, setMember] = useState<"pending" | "ready" | { error: string }>("pending");

  // Create the member's Convex record from their Clerk token on first visit.
  useEffect(() => {
    if (!isAuthenticated || member !== "pending") return;
    let cancelled = false;
    ensure().then(
      () => !cancelled && setMember("ready"),
      (error) => !cancelled && setMember({ error: errorMessage(error) }),
    );
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, member, ensure]);

  // Once the member exists the page stays mounted. Convex reports "loading"
  // for a moment whenever Clerk renews the session; unmounting then would
  // flash the skeleton and throw away whatever the person was typing.
  const ready = member === "ready";
  const signedOut = !ready && !isLoading && !isAuthenticated;

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
          <Logo href="/tools" />
          {ready && <Nav />}
          <div className="ml-auto">
            <UserButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8">
        {ready ? (
          children
        ) : signedOut ? (
          <div className="grid justify-items-start gap-3">
            <p className="text-sm text-muted">Your session has ended.</p>
            <SignInButton mode="modal">
              <Button>Sign in again</Button>
            </SignInButton>
          </div>
        ) : typeof member === "object" ? (
          <ErrorText>{member.error}</ErrorText>
        ) : (
          <Loading />
        )}
      </main>
    </div>
  );
}

function Nav() {
  const pathname = usePathname();
  const me = useQuery(api.users.me);
  const items = me?.role === "admin" ? [...NAV, { href: "/admin", label: "Admin" }] : NAV;

  return (
    <nav
      className="order-last -mx-2 flex w-full min-w-0 gap-1 overflow-x-auto text-sm sm:order-none sm:w-auto"
      aria-label="Main"
    >
      {items.map((item) => {
        const active = pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 transition-colors ${
              active ? "bg-ink/5 font-medium text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
