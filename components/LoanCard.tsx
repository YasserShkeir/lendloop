"use client";

import type { ReactNode } from "react";
import { LOAN_STATUSES, type LoanStatus } from "@/convex/lib/constants";
import { formatRange, timeAgo } from "@/lib/format";
import { Badge, Card } from "./ui";

type Activity = {
  kind: "notification" | "reminder";
  recipient: "lender" | "borrower";
  status: "sent" | "failed";
  channel: string;
  at: number;
};

export type LoanCardData = {
  status: LoanStatus;
  startDate: string;
  endDate: string;
  note?: string;
  overdue: boolean;
  tool: { name: string; removed: boolean };
  activity: Activity[];
};

/** A loop still open is drawn dashed; one that is running, solid; one that closed, ticked. */
const statusLook = {
  pending: { tone: "sun", glyph: "open" },
  approved: { tone: "green", glyph: "dot" },
  declined: { tone: "neutral", glyph: "cross" },
  cancelled: { tone: "neutral", glyph: "cross" },
  returned: { tone: "neutral", glyph: "check" },
} as const;

export function StatusBadge({ status, overdue }: { status: LoanStatus; overdue: boolean }) {
  if (overdue) {
    return (
      <Badge tone="red" glyph="alert">
        Overdue
      </Badge>
    );
  }
  return <Badge {...statusLook[status]}>{LOAN_STATUSES[status]}</Badge>;
}

export function LoanCard({ loan, people, actions }: { loan: LoanCardData; people: ReactNode; actions?: ReactNode }) {
  return (
    // On phones the actions come last, full width; from `sm` up they sit beside the title.
    <Card className="relative grid gap-3.5 overflow-clip sm:grid-cols-[minmax(0,1fr)_auto]">
      {loan.overdue && <span aria-hidden="true" className="hazard absolute inset-x-0 top-0 h-1.5" />}
      <div className="min-w-0">
        <h3 className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 font-display text-xl font-bold">
          {loan.tool.name}
          <StatusBadge status={loan.status} overdue={loan.overdue} />
          {loan.tool.removed && <Badge>Listing removed</Badge>}
        </h3>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[15px] text-muted">
          <span className="font-semibold text-ink">{formatRange(loan.startDate, loan.endDate)}</span>
          {people}
        </p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-start gap-2 max-sm:order-last max-sm:[&_button]:h-11 max-sm:[&>*]:flex-1">
          {actions}
        </div>
      )}
      {loan.note && (
        <p className="justify-self-start rounded-xl rounded-tl-sm bg-sun-soft px-3.5 py-2.5 text-[15px] sm:col-span-full">
          &ldquo;{loan.note}&rdquo;
        </p>
      )}
      <ActivityLine activity={loan.activity} />
    </Card>
  );
}

export function describeActivity({ kind, recipient, status }: Activity): string {
  const who = recipient === "lender" ? "owner" : "borrower";
  if (kind === "reminder") return status === "sent" ? "Return reminder sent" : "Return reminder failed";
  return status === "sent" ? `${who === "owner" ? "Owner" : "Borrower"} notified` : `Could not notify the ${who}`;
}

/** Latest automation result for the loan, e.g. "Return reminder sent 2 days ago". */
function ActivityLine({ activity }: { activity: Activity[] }) {
  const latest = activity[0];
  if (!latest) return null;
  const failed = latest.status === "failed";
  return (
    <p
      className={`flex items-center gap-2 text-[13px] font-medium sm:col-span-full ${failed ? "text-danger" : "text-muted"}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${failed ? "bg-danger" : "bg-green"}`} />
      {describeActivity(latest)} {timeAgo(latest.at)}
    </p>
  );
}
