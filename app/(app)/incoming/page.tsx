"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState, ViewTransition } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/errors";
import { useLive } from "@/lib/useLive";
import { LoanCard } from "@/components/LoanCard";
import { Button, EmptyState, ErrorText, Loading, PageHeader, Section } from "@/components/ui";

type Loan = FunctionReturnType<typeof api.loans.incoming>[number];
type Action = "approve" | "decline" | "return";

export default function IncomingPage() {
  const loans = useLive(useQuery(api.loans.incoming));
  const decide = useMutation(api.loans.decide);
  const markReturned = useMutation(api.loans.markReturned);
  const [busy, setBusy] = useState<{ loanId: Id<"loans">; action: Action } | null>(null);
  const [error, setError] = useState("");

  async function run(loanId: Id<"loans">, action: Action) {
    setBusy({ loanId, action });
    setError("");
    try {
      if (action === "return") await markReturned({ loanId });
      else await decide({ loanId, decision: action });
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

  // Named, so an approved request glides from "Waiting" down to "Lent out".
  const card = (loan: Loan) => {
    const working = busy?.loanId === loan._id ? busy.action : null;
    return (
      <ViewTransition
        key={loan._id}
        name={`loan-${loan._id}`}
        share="auto"
        enter="item-in"
        exit="item-out"
        update="auto"
        default="none"
      >
        <li>
          <LoanCard
            loan={loan}
            people={
              <>
                <span>for {loan.counterpart.name}</span>
                {loan.counterpart.email && (
                  <a
                    className="font-medium text-blue underline underline-offset-4"
                    href={`mailto:${loan.counterpart.email}`}
                  >
                    {loan.counterpart.email}
                  </a>
                )}
              </>
            }
            actions={
              loan.status === "pending" ? (
                <>
                  <Button busy={working === "approve"} disabled={!!working} onClick={() => run(loan._id, "approve")}>
                    Approve
                  </Button>
                  <Button
                    variant="secondary"
                    busy={working === "decline"}
                    disabled={!!working}
                    onClick={() => run(loan._id, "decline")}
                  >
                    Decline
                  </Button>
                </>
              ) : loan.status === "approved" ? (
                <Button variant="secondary" busy={working === "return"} onClick={() => run(loan._id, "return")}>
                  Mark returned
                </Button>
              ) : null
            }
          />
        </li>
      </ViewTransition>
    );
  };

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
              <ul className="grid gap-4">{waiting.map(card)}</ul>
            ) : (
              <EmptyState>You are all caught up.</EmptyState>
            )}
          </Section>
          {out.length > 0 && (
            <Section title="Lent out or booked" count={out.length}>
              <ul className="grid gap-4">{out.map(card)}</ul>
            </Section>
          )}
          {past.length > 0 && (
            <Section title="History" count={past.length}>
              <ul className="grid gap-4">{past.map(card)}</ul>
            </Section>
          )}
        </>
      )}
    </>
  );
}
