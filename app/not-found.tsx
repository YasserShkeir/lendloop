import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col bg-sun">
      <header className="mx-auto w-full max-w-6xl px-5 py-5">
        <Logo />
      </header>
      <main className="mx-auto grid w-full max-w-6xl flex-1 content-center justify-items-start gap-5 px-5 pb-24">
        {/* An empty shelf: nothing is kept at this address. */}
        <svg viewBox="0 0 132 60" fill="none" aria-hidden="true" className="w-36 text-ink">
          <path d="M6 2v56M126 2v56" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
          <rect x="6" y="38" width="120" height="10" rx="3" fill="currentColor" />
        </svg>
        <h1 className="font-display text-[clamp(2.25rem,9vw,4rem)] leading-[0.95] font-extrabold tracking-[-0.03em]">
          Nothing on this shelf.
        </h1>
        <p className="max-w-md text-lg">This page does not exist, or the listing it pointed to has been removed.</p>
        <Link
          href="/"
          className="inline-flex h-12 items-center rounded-full bg-ink px-6 font-display text-[17px] font-bold text-white transition-transform active:scale-[0.97]"
        >
          Back to the board
        </Link>
      </main>
    </div>
  );
}
