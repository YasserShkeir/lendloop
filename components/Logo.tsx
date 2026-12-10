import Link from "next/link";

/** Two linked rings: one neighbor lends, the other borrows. */
export function LoopMark({ size = 28, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="11.5" cy="16" r="8" strokeWidth="3.5" className={inverted ? "stroke-sun" : "stroke-ink"} />
      <circle cx="20.5" cy="16" r="8" strokeWidth="3.5" className={inverted ? "stroke-white" : "stroke-blue"} />
      {/* Redraw one arc of the first ring so the two read as linked, not stacked. */}
      <path
        d="M16 9.39A8 8 0 0 1 19.5 16"
        strokeWidth="3.5"
        strokeLinecap="butt"
        className={inverted ? "stroke-sun" : "stroke-ink"}
      />
    </svg>
  );
}

export function Logo({ href = "/", inverted = false }: { href?: string; inverted?: boolean }) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-2 font-display text-xl font-extrabold tracking-tight ${inverted ? "text-white" : "text-ink"}`}
    >
      <LoopMark inverted={inverted} />
      LendLoop
    </Link>
  );
}
