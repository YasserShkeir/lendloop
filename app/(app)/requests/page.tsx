"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState, ViewTransition } from "react";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/errors";
import { useLive } from "@/lib/useLive";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LoanCard } from "@/components/LoanCard";
import { EmptyState, ErrorText, Loading, PageHeader, Section, TrustedBadge } from "@/components/ui";

type Loan = FunctionReturnType<typeof api.loans.myRequests>[number];

export default function MyRequestsPage() {
  const loans = useLive(useQuery(api.loans.myRequests));
  const cancel = useMutation(api.loans.cancel);
  const [error, setError] = useState("");

  if (loans === undefined) return <Loading />;

  const open = loans.filter((l) => l.status === "pending" || l.status === "approved");
  const past = loans.filter((l) => l.status !== "pending" && l.status !== "approved");

  // Named, so a loan that changes section glides to its new place.
  const card = (loan: Loan) => (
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
              <span className="inline-flex flex-wrap items-center gap-2">
                from {loan.counterpart.name}
                {loan.counterpart.trustedLender && <TrustedBadge />}
              </span>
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
            (loan.status === "pending" || (loan.status === "approved" && !loan.started)) && (
              <ConfirmButton
                label="Cancel request"
                confirmLabel="Yes, cancel"
                variant="secondary"
                onConfirm={() =>
                  cancel({ loanId: loan._id }).then(
                    () => setError(""),
                    (err) => setError(errorMessage(err)),
                  )
                }
              />
            )
          }
        />
      </li>
    </ViewTransition>
  );

  return (
    <>
      <PageHeader title="My requests" description="Things you asked to borrow." />
      <ErrorText>{error}</ErrorText>
      {loans.length === 0 ? (
        <EmptyState>You have not asked to borrow anything yet. Browse the tools to find something.</EmptyState>
      ) : (
        <>
          <Section title="Open" count={open.length}>
            {open.length ? <ul className="grid gap-4">{open.map(card)}</ul> : <EmptyState>Nothing open.</EmptyState>}
          </Section>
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
