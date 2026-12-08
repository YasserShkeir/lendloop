"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/errors";
import { LoanCard } from "@/components/LoanCard";
import { Button, EmptyState, ErrorText, Loading, PageHeader, Section } from "@/components/ui";

type Loan = FunctionReturnType<typeof api.loans.incoming>[number];

export default function IncomingPage() {
  const loans = useQuery(api.loans.incoming);
  const decide = useMutation(api.loans.decide);
  const markReturned = useMutation(api.loans.markReturned);
  const [busy, setBusy] = useState<Id<"loans"> | null>(null);
  const [error, setError] = useState("");

  async function run(loanId: Id<"loans">, action: () => Promise<unknown>) {
    setBusy(loanId);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  if (loans === undefined) return <Loading />;

  const waiting = loans.filter((l) => l.status === "pending");
  const out = loans.filter((l) => l.status === "approved");
  const past = loans.filter((l) => l.status !== "pending" && l.status !== "approved");

  const card = (loan: Loan) => (
    <li key={loan._id}>
      <LoanCard
        loan={loan}
        people={
          <>
            for {loan.counterpart.name}
            {loan.counterpart.email && (
              <>
                {" · "}
                <a className="underline" href={`mailto:${loan.counterpart.email}`}>
                  {loan.counterpart.email}
                </a>
              </>
            )}
          </>
        }
        actions={
          loan.status === "pending" ? (
            <>
              <Button
                disabled={busy === loan._id}
                onClick={() => run(loan._id, () => decide({ loanId: loan._id, decision: "approve" }))}
              >
                Approve
              </Button>
              <Button
                variant="secondary"
                disabled={busy === loan._id}
                onClick={() => run(loan._id, () => decide({ loanId: loan._id, decision: "decline" }))}
              >
                Decline
              </Button>
            </>
          ) : loan.status === "approved" ? (
            <Button
              variant="secondary"
              disabled={busy === loan._id}
              onClick={() => run(loan._id, () => markReturned({ loanId: loan._id }))}
            >
              Mark returned
            </Button>
          ) : null
        }
      />
    </li>
  );

  return (
    <>
      <PageHeader title="Incoming requests" description="Requests to borrow your tools." />
      <ErrorText>{error}</ErrorText>
      {loans.length === 0 ? (
        <EmptyState>No one has asked to borrow your tools yet.</EmptyState>
      ) : (
        <>
          <Section title="Waiting for your answer" count={waiting.length}>
            {waiting.length ? (
              <ul className="grid gap-3">{waiting.map(card)}</ul>
            ) : (
              <EmptyState>You are all caught up.</EmptyState>
            )}
          </Section>
          {out.length > 0 && (
            <Section title="Lent out or booked" count={out.length}>
              <ul className="grid gap-3">{out.map(card)}</ul>
            </Section>
          )}
          {past.length > 0 && (
            <Section title="History" count={past.length}>
              <ul className="grid gap-3">{past.map(card)}</ul>
            </Section>
          )}
        </>
      )}
    </>
  );
}
