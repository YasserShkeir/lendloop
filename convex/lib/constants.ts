// Shared by the Convex functions and the Next.js UI, so labels and
// validation limits live in one place.

export const CATEGORIES = {
  power_tools: "Power tools",
  hand_tools: "Hand tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  cleaning: "Cleaning",
  other: "Other",
} as const;

export type Category = keyof typeof CATEGORIES;
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as Category[];

export const CONDITIONS = {
  like_new: "Like new",
  good: "Good",
  fair: "Fair",
  worn: "Well used",
} as const;

export type Condition = keyof typeof CONDITIONS;
export const CONDITION_KEYS = Object.keys(CONDITIONS) as Condition[];

export const LOAN_STATUSES = {
  pending: "Pending",
  approved: "Approved",
  declined: "Declined",
  cancelled: "Cancelled",
  returned: "Returned",
} as const;

export type LoanStatus = keyof typeof LOAN_STATUSES;

export const LIMITS = {
  toolName: { min: 2, max: 60 },
  description: { max: 280 },
  note: { max: 280 },
  maxLoanDays: 30,
  maxDaysAhead: 180,
} as const;

/** Dates are plain calendar days ("YYYY-MM-DD"), compared in UTC. */
export function todayUtc(now: number = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}
