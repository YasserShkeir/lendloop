"use client";

import { useMutation, useQuery } from "convex/react";
import { startTransition, useRef, useState, ViewTransition } from "react";
import { api } from "@/convex/_generated/api";
import { CATEGORIES } from "@/convex/lib/constants";
import { errorMessage } from "@/lib/errors";
import { formatRange, timeAgo } from "@/lib/format";
import { useLive } from "@/lib/useLive";
import { ConfirmButton } from "@/components/ConfirmButton";
import { StatusBadge, describeActivity } from "@/components/LoanCard";
import { Pill, usePill } from "@/components/Pill";
import {
  Badge,
  Button,
  Card,
  CategoryTag,
  EmptyState,
  ErrorText,
  Loading,
  PageHeader,
  Section,
  Select,
  TrustedBadge,
} from "@/components/ui";

const TABS = ["Automation", "Loans", "Lenders", "Listings"] as const;
const panel = "divide-y divide-line overflow-clip rounded-2xl border border-line bg-surface";
const row = "flex flex-wrap items-center justify-between gap-3 px-5 py-3";
type Tab = (typeof TABS)[number];

export default function AdminPage() {
  const me = useQuery(api.users.me);
  const [tab, setTab] = useState<Tab>("Automation");
  const tabs = useRef<HTMLDivElement>(null);
  usePill(tabs, me?.role === "admin" ? tab : undefined);
  const showTab = (next: Tab) => startTransition(() => setTab(next));

  if (me === undefined) return <Loading />;
  if (me?.role !== "admin") return <EmptyState>This page is for admins.</EmptyState>;

  return (
    <>
      <PageHeader
        title="Admin"
        description="Every admin action here is checked on the server and written to the audit log."
      />
      {/* Phones get one dropdown; wider screens get the row of tabs. */}
      <div className="mb-6 sm:hidden">
        <Select aria-label="Section" value={tab} onChange={(e) => showTab(e.target.value as Tab)}>
          {TABS.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Select>
      </div>
      <div ref={tabs} className="relative mb-8 hidden gap-1 rounded-full bg-ink/6 p-1 sm:inline-flex" role="tablist">
        <Pill className="bg-surface shadow-[0_1px_3px_rgb(14_26_75/0.18)]" />
        {TABS.map((name) => (
          <button
            key={name}
            role="tab"
            aria-selected={tab === name}
            data-current={tab === name ? "" : undefined}
            onClick={() => showTab(name)}
            className={`relative h-9 rounded-full px-4 font-display text-[15px] font-semibold transition-colors duration-200 ${
              tab === name ? "text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      {/* Keyed by tab, so switching tabs swaps one panel for the next. */}
      <ViewTransition key={tab} enter="page" exit="page" default="none">
        <div role="tabpanel">
          {tab === "Automation" && <AutomationHealth />}
          {tab === "Loans" && <AllLoans />}
          {tab === "Lenders" && <Lenders />}
          {tab === "Listings" && <AllListings />}
        </div>
      </ViewTransition>
    </>
  );
}

function AutomationHealth() {
  const health = useLive(useQuery(api.automation.health));
  const retry = useMutation(api.automation.retryDelivery);
  const [error, setError] = useState("");
  if (health === undefined) return <Loading />;

  const waiting = health.pendingCount;
  const gaveUp = health.failedDeliveries.length;
  const failed = health.failures.length;
  // Red when something was lost, amber while something is still on its way, green otherwise.
  const dot = gaveUp + failed > 0 ? "bg-danger" : waiting > 0 ? "bg-sun-deep" : "bg-green";
  const summary = [
    gaveUp > 0 && `${gaveUp} ${gaveUp === 1 ? "delivery" : "deliveries"} gave up`,
    failed > 0 && `${failed} failed workflow ${failed === 1 ? "run" : "runs"}`,
    waiting > 0 && `${waiting} ${waiting === 1 ? "delivery" : "deliveries"} waiting or retrying`,
  ].filter(Boolean);

  return (
    <>
      <p className="mb-8 flex items-center gap-2.5 text-[17px] font-medium">
        <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${dot}`} />
        {summary.length > 0 ? `${summary.join(", ")}.` : "No deliveries waiting, nothing failed."}
      </p>
      <ErrorText>{error}</ErrorText>
      <Section title="Deliveries that gave up" count={health.failedDeliveries.length}>
        {health.failedDeliveries.length === 0 ? (
          <EmptyState>None. Every loan event reached n8n.</EmptyState>
        ) : (
          <ul className="grid gap-3">
            {health.failedDeliveries.map((item) => (
              <ViewTransition key={item._id} enter="item-in" exit="item-out" update="auto" default="none">
                <li>
                  <Card className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 text-[15px]">
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
                        {item.type}
                        <span className="font-normal text-muted">
                          {item.attempts} attempts, last {timeAgo(item._creationTime)}
                        </span>
                      </p>
                      <p className="mt-1 text-muted">{item.lastError}</p>
                    </div>
                    <Button
                      variant="secondary"
                      onClick={() => retry({ outboxId: item._id }).catch((err) => setError(errorMessage(err)))}
                    >
                      Retry
                    </Button>
                  </Card>
                </li>
              </ViewTransition>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Failed workflow runs" count={health.failures.length}>
        {health.failures.length === 0 ? (
          <EmptyState>No failed runs reported.</EmptyState>
        ) : (
          <ul className="grid gap-3">
            {health.failures.map((failure) => (
              <ViewTransition key={failure._id} enter="item-in" exit="item-out" update="auto" default="none">
                <li>
                  <Card className="text-[15px]">
                    <p className="flex flex-wrap items-center gap-2.5 font-semibold">
                      {failure.workflow}
                      <Badge tone={failure.source === "n8n" ? "sun" : "red"}>{failure.source}</Badge>
                      <span className="font-normal text-muted">{timeAgo(failure.at)}</span>
                    </p>
                    <p className="mt-1.5 text-muted">
                      {failure.node && `${failure.node}: `}
                      {failure.message}
                      {failure.executionId && ` (execution ${failure.executionId})`}
                    </p>
                  </Card>
                </li>
              </ViewTransition>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function AllLoans() {
  const loans = useQuery(api.loans.listAll);
  if (loans === undefined) return <Loading />;
  if (loans.length === 0) return <EmptyState>No loans yet.</EmptyState>;

  const lastAutomation = (loan: (typeof loans)[number]) => {
    const last = loan.activity[0];
    return last ? `${describeActivity(last)} ${timeAgo(last.at)}` : "None";
  };

  return (
    <>
      {/* Six columns do not fit a phone: there, each loan is a short card. */}
      <ul className="grid gap-3 md:hidden">
        {loans.map((loan) => (
          <li key={loan._id}>
            <Card className="grid gap-2.5 text-[15px]">
              <p className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-lg font-bold">{loan.tool.name}</span>
                <StatusBadge status={loan.status} overdue={loan.overdue} />
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt className="text-muted">Lender</dt>
                <dd>{loan.lender.name}</dd>
                <dt className="text-muted">Borrower</dt>
                <dd>{loan.borrower.name}</dd>
                <dt className="text-muted">Dates</dt>
                <dd>{formatRange(loan.startDate, loan.endDate)}</dd>
                <dt className="text-muted">Automation</dt>
                <dd>{lastAutomation(loan)}</dd>
              </dl>
            </Card>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl border border-line bg-surface md:block">
        <table className="w-full text-left text-[15px]">
          <thead className="border-b border-line text-[13px] text-muted">
            <tr>
              {["Tool", "Lender", "Borrower", "Dates", "Status", "Last automation"].map((h) => (
                <th key={h} className="px-5 py-3 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loans.map((loan) => (
              <tr key={loan._id} className="transition-colors hover:bg-paper">
                <td className="px-5 py-3 font-display font-semibold">{loan.tool.name}</td>
                <td className="px-5 py-3">{loan.lender.name}</td>
                <td className="px-5 py-3">{loan.borrower.name}</td>
                <td className="px-5 py-3 whitespace-nowrap">{formatRange(loan.startDate, loan.endDate)}</td>
                <td className="px-5 py-3">
                  <StatusBadge status={loan.status} overdue={loan.overdue} />
                </td>
                <td className="px-5 py-3 text-muted">{lastAutomation(loan)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Lenders() {
  const users = useQuery(api.users.listForAdmin);
  const setTrusted = useMutation(api.users.setTrustedLender);
  const [error, setError] = useState("");
  if (users === undefined) return <Loading />;
  return (
    <>
      <ErrorText>{error}</ErrorText>
      <ul className={panel}>
        {users.map((user) => (
          <li
            key={user._id}
            className="flex flex-col items-start gap-2 px-5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3"
          >
            <p className="flex flex-wrap items-center gap-2.5 text-[15px]">
              <span className="font-display font-semibold">{user.name}</span>
              {user.role === "admin" && <Badge tone="blue">Admin</Badge>}
              {user.trustedLender && <TrustedBadge />}
              <span className="text-muted">
                {user.activeListings} listing{user.activeListings === 1 ? "" : "s"}
              </span>
            </p>
            <Button
              variant={user.trustedLender ? "ghost" : "secondary"}
              className={user.trustedLender ? "max-sm:-ml-4" : ""}
              onClick={() =>
                setTrusted({ userId: user._id, trusted: !user.trustedLender }).catch((err) =>
                  setError(errorMessage(err)),
                )
              }
            >
              {user.trustedLender ? "Remove Trusted Lender" : "Mark Trusted Lender"}
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}

function AllListings() {
  const tools = useLive(useQuery(api.tools.list, {}));
  const remove = useMutation(api.tools.remove);
  const [error, setError] = useState("");
  if (tools === undefined) return <Loading />;
  if (tools.length === 0) return <EmptyState>No listings.</EmptyState>;
  return (
    <>
      <ErrorText>{error}</ErrorText>
      <ul className={panel}>
        {tools.map((tool) => (
          <ViewTransition key={tool._id} exit="item-out" update="auto" default="none">
            <li className={row}>
              <p className="flex flex-wrap items-center gap-2.5 text-[15px]">
                <span className="font-display font-semibold">{tool.name}</span>
                <CategoryTag>{CATEGORIES[tool.category]}</CategoryTag>
                <span className="text-muted">{tool.isMine ? "yours" : tool.owner.name}</span>
              </p>
              <ConfirmButton
                label="Remove"
                confirmLabel="Remove listing"
                onConfirm={() =>
                  remove({ toolId: tool._id }).then(
                    () => setError(""),
                    (err) => setError(errorMessage(err)),
                  )
                }
              />
            </li>
          </ViewTransition>
        ))}
      </ul>
    </>
  );
}
