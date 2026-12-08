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

const statusTone = {
  pending: "amber",
  approved: "green",
  declined: "neutral",
  cancelled: "neutral",
  returned: "blue",
} as const;

export function StatusBadge({ status, overdue }: { status: LoanStatus; overdue: boolean }) {
  if (overdue) return <Badge tone="red">Overdue</Badge>;
  return <Badge tone={statusTone[status]}>{LOAN_STATUSES[status]}</Badge>;
}

export function LoanCard({ loan, people, actions }: { loan: LoanCardData; people: ReactNode; actions?: ReactNode }) {
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 font-semibold">
            {loan.tool.name}
            <StatusBadge status={loan.status} overdue={loan.overdue} />
            {loan.tool.removed && <Badge>Listing removed</Badge>}
          </h3>
          <p className="mt-1 text-sm text-muted">
            {formatRange(loan.startDate, loan.endDate)} · {people}
          </p>
          {loan.note && <p className="mt-2 text-sm">&ldquo;{loan.note}&rdquo;</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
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
    <p className={`flex items-center gap-1.5 text-xs ${failed ? "text-danger" : "text-muted"}`}>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${failed ? "bg-danger" : "bg-accent"}`} />
      {describeActivity(latest)} {timeAgo(latest.at)}
    </p>
  );
}
