"use client";

import { useQuery } from "convex/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, CATEGORY_KEYS, CONDITIONS, type Category } from "@/convex/lib/constants";
import { formatDay } from "@/lib/format";
import { RequestForm } from "./RequestForm";
import { Badge, Button, Card, EmptyState, Loading, PageHeader } from "./ui";

export function BrowseTools() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get("category");
  const category = raw && raw in CATEGORIES ? (raw as Category) : undefined;
  const tools = useQuery(api.tools.list, { category });
  const [requesting, setRequesting] = useState<Id<"tools"> | null>(null);

  const setCategory = (next?: Category) => {
    router.replace(next ? `/tools?category=${next}` : "/tools", { scroll: false });
  };

  return (
    <>
      <PageHeader title="Browse tools" description="Everything your neighbors are lending." />

      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
        <FilterChip active={!category} onClick={() => setCategory()}>
          All
        </FilterChip>
        {CATEGORY_KEYS.map((key) => (
          <FilterChip key={key} active={category === key} onClick={() => setCategory(key)}>
            {CATEGORIES[key]}
          </FilterChip>
        ))}
      </div>

      {tools === undefined ? (
        <Loading />
      ) : tools.length === 0 ? (
        <EmptyState>No tools {category ? `in ${CATEGORIES[category]} ` : ""}yet.</EmptyState>
      ) : (
        <ul className="grid items-start gap-3 md:grid-cols-2">
          {tools.map((tool) => (
            <li key={tool._id}>
              <Card className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">
                      {CATEGORIES[tool.category]} · {CONDITIONS[tool.condition]}
                    </p>
                    <h2 className="mt-1 font-semibold">{tool.name}</h2>
                  </div>
                  <AvailabilityBadge availability={tool.availability} />
                </div>
                {tool.description && <p className="text-sm text-muted">{tool.description}</p>}
                <div className="mt-auto flex items-center justify-between gap-3 pt-1">
                  <p className="flex items-center gap-1.5 text-sm">
                    {tool.isMine ? "Your listing" : tool.owner.name}
                    {tool.owner.trustedLender && <Badge tone="green">Trusted Lender</Badge>}
                  </p>
                  {!tool.isMine && requesting !== tool._id && (
                    <Button variant="secondary" onClick={() => setRequesting(tool._id)}>
                      Request to borrow
                    </Button>
                  )}
                </div>
                {requesting === tool._id && (
                  <RequestForm toolId={tool._id} toolName={tool.name} onDone={() => setRequesting(null)} />
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-8 rounded-full border px-3 text-sm transition-colors ${
        active ? "border-ink bg-ink text-paper" : "border-line bg-surface text-muted hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

type Availability =
  { state: "available"; nextBookedFrom?: string } | { state: "on_loan"; until: string; overdue: boolean };

export function AvailabilityBadge({ availability }: { availability: Availability }) {
  if (availability.state === "on_loan") {
    return availability.overdue ? (
      <Badge tone="red">Overdue</Badge>
    ) : (
      <Badge tone="amber">On loan until {formatDay(availability.until)}</Badge>
    );
  }
  return (
    <Badge tone="green">
      {availability.nextBookedFrom ? `Free until ${formatDay(availability.nextBookedFrom)}` : "Available"}
    </Badge>
  );
}
