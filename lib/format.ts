import type { Condition } from "@/convex/lib/constants";

/** The form's short labels ("Good", "Fair") need a noun when they stand next to a tool. */
const CONDITION_PHRASES: Record<Condition, string> = {
  like_new: "Like new",
  good: "Good condition",
  fair: "Fair condition",
  worn: "Well used",
};

export function conditionLabel(condition: Condition): string {
  return CONDITION_PHRASES[condition];
}

/** The calendar day `days` after an ISO date, in UTC like every other date here. */
export function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

const dayFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

export function formatDay(isoDate: string): string {
  return dayFormat.format(new Date(`${isoDate}T00:00:00Z`));
}

export function formatRange(start: string, end: string): string {
  return start === end ? formatDay(start) : `${formatDay(start)} – ${formatDay(end)}`;
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

export function timeAgo(at: number, now: number = Date.now()): string {
  const diff = at - now;
  for (const [unit, ms] of UNITS) {
    if (Math.abs(diff) >= ms) return relative.format(Math.round(diff / ms), unit);
  }
  return "just now";
}
