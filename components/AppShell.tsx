"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/errors";
import { Logo } from "./Logo";
import { Pill, usePill } from "./Pill";
import { Button, ErrorText, Loading } from "./ui";

const NAV = [
  { href: "/tools", label: "Browse" },
  { href: "/listings", label: "My listings" },
  { href: "/requests", label: "My requests" },
  { href: "/incoming", label: "Incoming" },
];
type NavItem = (typeof NAV)[number];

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
      <Header ready={ready} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pt-8 pb-20 sm:pt-10">
        {ready ? (
          children
        ) : signedOut ? (
          <div className="grid justify-items-start gap-4">
            <p className="text-[17px] text-muted">Your session has ended.</p>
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

function Header({ ready }: { ready: boolean }) {
  const pathname = usePathname();
  const me = useQuery(api.users.me, ready ? {} : "skip");
  const items = me?.role === "admin" ? [...NAV, { href: "/admin", label: "Admin" }] : NAV;
  const current = items.find((item) => pathname.startsWith(item.href))?.href;

  // The menu remembers the page it was opened on, so moving to another page closes it.
  const [menuAt, setMenuAt] = useState<string | null>(null);
  const menuOpen = ready && menuAt === pathname;
  const closeMenu = () => setMenuAt(null);

  // Escape closes the menu, and so does a window that grows wide enough for the full row of links.
  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuAt(null);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    const wide = window.matchMedia("(min-width: 768px)");
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", close);
    };
  }, [menuOpen]);

  return (
    <>
      {/* Named so it holds still while pages change beneath it (see globals.css). */}
      <header className="sticky top-0 z-20 bg-sun" style={{ viewTransitionName: "app-header" }}>
        <div className="mx-auto flex h-[3.75rem] max-w-5xl items-center gap-x-8 px-5">
          <Logo href="/tools" />
          {ready && <DesktopNav items={items} current={current} />}
          <div className="ml-auto flex items-center gap-2">
            <UserButton />
            {ready && (
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-controls="menu"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                onClick={() => setMenuAt(menuOpen ? null : pathname)}
                className="relative -mr-2 grid size-10 place-items-center rounded-full transition-colors hover:bg-ink/10 md:hidden"
              >
                {/* Two bars that cross into an X. */}
                {["-translate-y-[4px]", "translate-y-[4px]"].map((rest, i) => (
                  <span
                    key={rest}
                    className={`absolute h-[2.5px] w-5 rounded-full bg-ink transition-transform duration-300 ease-glide ${
                      menuOpen ? (i ? "-rotate-45" : "rotate-45") : rest
                    }`}
                  />
                ))}
              </button>
            )}
          </div>
        </div>

        {/* Phones: the same links, in a sheet that unrolls from under the bar. */}
        <div
          id="menu"
          inert={!menuOpen}
          data-menu-open={menuOpen ? "" : undefined}
          className={`absolute inset-x-0 top-full grid bg-sun transition-[grid-template-rows] duration-300 ease-glide md:hidden ${
            menuOpen ? "grid-rows-[1fr] shadow-[0_18px_30px_-18px_rgb(14_26_75/0.45)]" : "grid-rows-[0fr]"
          }`}
        >
          <nav className="overflow-hidden" aria-label="Main">
            <ul className="mx-auto grid max-w-5xl gap-1 px-3 pt-1 pb-4">
              {items.map((item, i) => (
                <li
                  key={item.href}
                  className={`transition-[opacity,transform] duration-300 ease-glide ${
                    menuOpen ? "opacity-100" : "-translate-y-2 opacity-0"
                  }`}
                  style={{ transitionDelay: menuOpen ? `${40 + i * 35}ms` : "0ms" } as CSSProperties}
                >
                  <Link
                    href={item.href}
                    onClick={closeMenu}
                    aria-current={item.href === current ? "page" : undefined}
                    className={`flex h-13 items-center rounded-2xl px-4 font-display text-xl font-bold ${
                      item.href === current ? "bg-ink text-sun" : "text-ink active:bg-ink/10"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <div
        aria-hidden="true"
        onClick={closeMenu}
        className={`fixed inset-0 z-10 bg-ink/40 transition-opacity duration-300 md:hidden ${
          menuOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
    </>
  );
}

function DesktopNav({ items, current }: { items: NavItem[]; current: string | undefined }) {
  const nav = useRef<HTMLElement>(null);
  usePill(nav, `${current}:${items.length}`);

  return (
    <nav ref={nav} className="relative hidden gap-1 md:flex" aria-label="Main">
      <Pill />
      {items.map((item) => {
        const active = item.href === current;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            data-current={active ? "" : undefined}
            className={`relative rounded-full px-3.5 py-1.5 font-display text-[15px] font-semibold whitespace-nowrap transition-colors duration-200 ${
              active ? "text-sun" : "text-ink hover:bg-ink/10"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
