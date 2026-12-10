import { ViewTransition, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";

/** Yellow belongs to lending, blue to borrowing; navy is for everything else. */
type Variant = "primary" | "lend" | "borrow" | "secondary" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-blue",
  lend: "bg-sun text-ink hover:bg-sun-deep",
  borrow: "bg-blue text-white hover:bg-blue-deep",
  secondary: "bg-surface text-ink ring-1 ring-inset ring-ink/20 hover:ring-ink/50",
  ghost: "text-muted hover:bg-ink/5 hover:text-ink",
  danger: "bg-danger-soft text-danger hover:bg-danger hover:text-white",
};

export function Button({
  variant = "primary",
  busy = false,
  className = "",
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      className={`inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full px-4 font-display text-[15px] font-semibold whitespace-nowrap transition-[background-color,box-shadow,color,transform] duration-150 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50 ${variants[variant]} ${className}`}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

type Tone = "neutral" | "green" | "sun" | "red" | "blue" | "ink";
type Glyph = "dot" | "ring" | "open" | "check" | "cross" | "alert";

const tones: Record<Tone, string> = {
  neutral: "bg-ink/6 text-muted",
  green: "bg-green-soft text-green-deep",
  sun: "bg-sun-soft text-ink",
  red: "bg-danger-soft text-danger",
  blue: "bg-blue-soft text-blue-deep",
  ink: "bg-ink text-white",
};

/** The shape says the same thing as the color, for anyone who cannot tell the colors apart. */
const glyphs: Record<Glyph, ReactNode> = {
  dot: <circle cx="6" cy="6" r="3.5" fill="currentColor" />,
  ring: <circle cx="6" cy="6" r="3.75" stroke="currentColor" strokeWidth="2" />,
  open: <circle cx="6" cy="6" r="3.75" stroke="currentColor" strokeWidth="2" strokeDasharray="2.6 2.1" />,
  check: (
    <path
      d="M2.5 6.4l2.3 2.3 4.7-5"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  cross: <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />,
  alert: <path d="M6 2.2v4.4M6 9.4v.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />,
};

export function Badge({ tone = "neutral", glyph, children }: { tone?: Tone; glyph?: Glyph; children: ReactNode }) {
  return (
    <span
      className={`inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 font-sans text-[13px] font-semibold whitespace-nowrap ${tones[tone]}`}
    >
      {glyph && (
        <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" className="size-3 shrink-0">
          {glyphs[glyph]}
        </svg>
      )}
      {children}
    </span>
  );
}

/** A category, lettered like the edge of a shelf on the public page. */
export function CategoryTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-6 items-center rounded-[5px] bg-ink px-2 text-[13px] font-semibold whitespace-nowrap text-white">
      {children}
    </span>
  );
}

export function TrustedBadge() {
  return (
    <Badge tone="ink" glyph="check">
      Trusted Lender
    </Badge>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-surface p-5 ${className}`}>{children}</div>;
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[2rem] leading-tight font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-1.5 text-[17px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <ViewTransition enter="item-in" exit="item-out" update="auto" default="none">
      <section className="mb-10">
        <h2 className="mb-3.5 flex items-center gap-2.5 font-display text-xl font-bold">
          {title}
          {count !== undefined && (
            <span className="grid h-6 min-w-6 place-items-center rounded-full bg-ink px-1.5 font-sans text-[13px] font-semibold text-white tabular-nums">
              {count}
            </span>
          )}
        </h2>
        {children}
      </section>
    </ViewTransition>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-4 rounded-2xl border-2 border-dashed border-line px-5 py-10 text-center text-[15px] text-muted">
      {/* An empty shelf. */}
      <svg viewBox="0 0 44 30" fill="none" aria-hidden="true" className="h-7 text-ink/20">
        <path d="M3 1v28M41 1v28" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <rect x="3" y="18" width="38" height="5" rx="1.5" fill="currentColor" />
      </svg>
      <p className="max-w-sm">{children}</p>
    </div>
  );
}

export function Loading() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton h-24 rounded-2xl" />
      ))}
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="mb-4 animate-pop rounded-xl bg-danger-soft px-3.5 py-2.5 text-[15px] font-medium text-danger"
    >
      {children}
    </p>
  );
}

export const inputClass =
  "h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-[15px] text-ink placeholder:text-muted/60 transition-[border-color,box-shadow] duration-150 hover:border-ink/30 focus:border-blue focus:outline-none focus:ring-4 focus:ring-blue/15";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-semibold">{label}</span>
      {children}
      {hint && <span className="text-[13px] text-muted">{hint}</span>}
    </label>
  );
}

/** A native select with its own chevron, inset from the right edge like the text padding. */
export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={`${inputClass} cursor-pointer appearance-none pr-10 ${className}`} {...props} />
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted"
      >
        <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/** A member, shown the only way members are ever shown: first name and last initial. */
export function Person({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-2 font-medium text-ink">
      <span
        aria-hidden="true"
        className="grid size-7 place-items-center rounded-full bg-sun font-display text-[13px] font-bold"
      >
        {name.charAt(0).toUpperCase()}
      </span>
      {name}
    </span>
  );
}
