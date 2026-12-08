"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { CATEGORIES } from "@/convex/lib/constants";
import { errorMessage } from "@/lib/errors";
import { formatRange, timeAgo } from "@/lib/format";
import { ConfirmButton } from "@/components/ConfirmButton";
import { StatusBadge, describeActivity } from "@/components/LoanCard";
import { Badge, Button, Card, EmptyState, ErrorText, Loading, PageHeader, Section } from "@/components/ui";

const TABS = ["Automation", "Loans", "Lenders", "Listings"] as const;
const panel = "divide-y divide-line rounded-xl border border-line bg-surface";
const row = "flex flex-wrap items-center justify-between gap-3 px-4 py-2.5";
type Tab = (typeof TABS)[number];

export default function AdminPage() {
  const me = useQuery(api.users.me);
  const [tab, setTab] = useState<Tab>("Automation");

  if (me === undefined) return <Loading />;
  if (me?.role !== "admin") return <EmptyState>This page is for admins.</EmptyState>;

  return (
    <>
      <PageHeader
        title="Admin"
        description="Every admin action here is checked on the server and written to the audit log."
      />
      <div className="mb-6 flex gap-1 border-b border-line" role="tablist">
        {TABS.map((name) => (
          <button
            key={name}
            role="tab"
            aria-selected={tab === name}
            onClick={() => setTab(name)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm transition-colors ${
              tab === name ? "border-ink font-medium text-ink" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === "Automation" && <AutomationHealth />}
      {tab === "Loans" && <AllLoans />}
      {tab === "Lenders" && <Lenders />}
      {tab === "Listings" && <AllListings />}
    </>
  );
}

function AutomationHealth() {
  const health = useQuery(api.automation.health);
  const retry = useMutation(api.automation.retryDelivery);
  const [error, setError] = useState("");
  if (health === undefined) return <Loading />;

  return (
    <>
      <p className="mb-6 text-sm text-muted">
        {health.pendingCount === 0
          ? "No deliveries waiting."
          : `${health.pendingCount} deliver${health.pendingCount === 1 ? "y" : "ies"} waiting or retrying.`}
      </p>
      <ErrorText>{error}</ErrorText>
      <Section title="Deliveries that gave up" count={health.failedDeliveries.length}>
        {health.failedDeliveries.length === 0 ? (
          <EmptyState>None. Every loan event reached n8n.</EmptyState>
        ) : (
          <ul className="grid gap-2">
            {health.failedDeliveries.map((item) => (
              <li key={item._id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm">
                    <p className="font-medium">
                      {item.type} · {item.attempts} attempts · {timeAgo(item._creationTime)}
                    </p>
                    <p className="text-muted">{item.lastError}</p>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => retry({ outboxId: item._id }).catch((err) => setError(errorMessage(err)))}
                  >
                    Retry
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Failed workflow runs" count={health.failures.length}>
        {health.failures.length === 0 ? (
          <EmptyState>No failed runs reported.</EmptyState>
        ) : (
          <ul className="grid gap-2">
            {health.failures.map((failure) => (
              <li key={failure._id}>
                <Card className="text-sm">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {failure.workflow}
                    <Badge tone={failure.source === "n8n" ? "amber" : "red"}>{failure.source}</Badge>
                    <span className="font-normal text-muted">{timeAgo(failure.at)}</span>
                  </p>
                  <p className="mt-1 text-muted">
                    {failure.node && `${failure.node}: `}
                    {failure.message}
                    {failure.executionId && ` (execution ${failure.executionId})`}
                  </p>
                </Card>
              </li>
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
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-xs text-muted">
          <tr>
            {["Tool", "Lender", "Borrower", "Dates", "Status", "Last automation"].map((h) => (
              <th key={h} className="px-4 py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {loans.map((loan) => {
            const last = loan.activity[0];
            return (
              <tr key={loan._id}>
                <td className="px-4 py-2.5 font-medium">{loan.tool.name}</td>
                <td className="px-4 py-2.5">{loan.lender.name}</td>
                <td className="px-4 py-2.5">{loan.borrower.name}</td>
                <td className="whitespace-nowrap px-4 py-2.5">{formatRange(loan.startDate, loan.endDate)}</td>
                <td className="px-4 py-2.5">
                  <StatusBadge status={loan.status} overdue={loan.overdue} />
                </td>
                <td className="px-4 py-2.5 text-muted">
                  {last ? `${describeActivity(last)} ${timeAgo(last.at)}` : "None"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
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
          <li key={user._id} className={row}>
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">{user.name}</span>
              {user.role === "admin" && <Badge tone="blue">Admin</Badge>}
              {user.trustedLender && <Badge tone="green">Trusted Lender</Badge>}
              <span className="text-muted">
                {user.activeListings} listing{user.activeListings === 1 ? "" : "s"}
              </span>
            </p>
            <Button
              variant={user.trustedLender ? "ghost" : "secondary"}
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
  const tools = useQuery(api.tools.list, {});
  const remove = useMutation(api.tools.remove);
  const [error, setError] = useState("");
  if (tools === undefined) return <Loading />;
  if (tools.length === 0) return <EmptyState>No listings.</EmptyState>;
  return (
    <>
      <ErrorText>{error}</ErrorText>
      <ul className={panel}>
        {tools.map((tool) => (
          <li key={tool._id} className={row}>
            <p className="text-sm">
              <span className="font-medium">{tool.name}</span>
              <span className="text-muted">
                {" "}
                · {CATEGORIES[tool.category]} · {tool.isMine ? "you" : tool.owner.name}
              </span>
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
        ))}
      </ul>
    </>
  );
}
