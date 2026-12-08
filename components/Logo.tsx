import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-semibold tracking-tight">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="9" cy="12" r="6" stroke="currentColor" strokeWidth="2.2" className="text-accent" />
        <circle cx="15" cy="12" r="6" stroke="currentColor" strokeWidth="2.2" className="text-ink" />
      </svg>
      LendLoop
    </Link>
  );
}
