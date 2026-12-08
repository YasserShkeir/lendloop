"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { errorMessage } from "@/lib/errors";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LoanCard } from "@/components/LoanCard";
import { Badge, EmptyState, ErrorText, Loading, PageHeader, Section } from "@/components/ui";

type Loan = FunctionReturnType<typeof api.loans.myRequests>[number];

export default function MyRequestsPage() {
  const loans = useQuery(api.loans.myRequests);
  const cancel = useMutation(api.loans.cancel);
  const [error, setError] = useState("");

  if (loans === undefined) return <Loading />;

  const open = loans.filter((l) => l.status === "pending" || l.status === "approved");
  const past = loans.filter((l) => l.status !== "pending" && l.status !== "approved");

  const card = (loan: Loan) => (
    <li key={loan._id}>
      <LoanCard
        loan={loan}
        people={
          <>
            from {loan.counterpart.name} {loan.counterpart.trustedLender && <Badge tone="green">Trusted Lender</Badge>}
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
          (loan.status === "pending" || (loan.status === "approved" && !loan.started)) && (
            <ConfirmButton
              label="Cancel request"
              confirmLabel="Yes, cancel"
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
  );

  return (
    <>
      <PageHeader title="My requests" description="Things you asked to borrow." />
      <ErrorText>{error}</ErrorText>
      {loans.length === 0 ? (
        <EmptyState>You have not asked to borrow anything yet.</EmptyState>
      ) : (
        <>
          <Section title="Open" count={open.length}>
            {open.length ? <ul className="grid gap-3">{open.map(card)}</ul> : <EmptyState>Nothing open.</EmptyState>}
          </Section>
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
