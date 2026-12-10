"use client";

import { useQuery } from "convex/react";
import { useRouter, useSearchParams } from "next/navigation";
import { startTransition, useRef, useState, ViewTransition } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, CATEGORY_KEYS, type Category } from "@/convex/lib/constants";
import { conditionLabel, formatDay } from "@/lib/format";
import { useLive } from "@/lib/useLive";
import { Pill, usePill } from "./Pill";
import { RequestForm } from "./RequestForm";
import { Sheet } from "./Sheet";
import { Badge, Button, Card, CategoryTag, EmptyState, Loading, PageHeader, Person, Select, TrustedBadge } from "./ui";

/** Below this width the request form opens in a sheet. Matches Tailwind's `sm`. */
const PHONE = "(max-width: 639px)";

export function BrowseTools() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get("category");
  const category = raw && raw in CATEGORIES ? (raw as Category) : undefined;
  const tools = useLive(useQuery(api.tools.list, { category }));
  const [requesting, setRequesting] = useState<{ toolId: Id<"tools">; inSheet: boolean } | null>(null);
  const filters = useRef<HTMLDivElement>(null);
  usePill(filters, category ?? "all");

  const setCategory = (next?: Category) => {
    router.replace(next ? `/tools?category=${next}` : "/tools", { scroll: false });
  };
  // Phones get the form in a sheet. Wider screens open it inside the card, as a
  // transition, so the card grows and its neighbors make room instead of jumping.
  const openRequest = (toolId: Id<"tools">) => {
    if (window.matchMedia(PHONE).matches) setRequesting({ toolId, inSheet: true });
    else startTransition(() => setRequesting({ toolId, inSheet: false }));
  };
  const closeInline = () => startTransition(() => setRequesting(null));
  const inSheet = requesting?.inSheet ? tools?.find((tool) => tool._id === requesting.toolId) : undefined;
  const inlineFor = requesting && !requesting.inSheet ? requesting.toolId : null;

  return (
    <>
      <PageHeader title="Browse tools" description="Everything your neighbors are lending." />

      {/* Phones get one dropdown; wider screens get the row of filters. */}
      <div className="mb-6 sm:hidden">
        <Select
          aria-label="Filter by category"
          value={category ?? ""}
          onChange={(e) => setCategory((e.target.value || undefined) as Category | undefined)}
        >
          <option value="">All categories</option>
          {CATEGORY_KEYS.map((key) => (
            <option key={key} value={key}>
              {CATEGORIES[key]}
            </option>
          ))}
        </Select>
      </div>
      <div
        ref={filters}
        className="relative mb-7 hidden flex-wrap gap-1 sm:flex"
        role="group"
        aria-label="Filter by category"
      >
        <Pill />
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
        <EmptyState>
          {category ? `Nobody is lending anything in ${CATEGORIES[category]} yet.` : "Nobody is lending anything yet."}
        </EmptyState>
      ) : (
        <ul className="grid items-start gap-4 md:grid-cols-2">
          {tools.map((tool) => (
            <ViewTransition key={tool._id} enter="item-in" exit="item-out" update="auto" default="none">
              <li>
                <Card className="flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-display text-[22px] leading-tight font-bold">{tool.name}</h2>
                      <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                        <CategoryTag>{CATEGORIES[tool.category]}</CategoryTag>
                        {conditionLabel(tool.condition)}
                      </p>
                    </div>
                    <AvailabilityBadge availability={tool.availability} />
                  </div>
                  {tool.description && <p className="text-[15px] leading-relaxed text-muted">{tool.description}</p>}
                  <div className="mt-auto flex flex-col gap-4 border-t border-dashed border-line pt-4 sm:min-h-14 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
                    <Owner tool={tool} />
                    {!tool.isMine && !(inlineFor === tool._id) && (
                      <Button variant="borrow" className="max-sm:h-11" onClick={() => openRequest(tool._id)}>
                        Request to borrow
                      </Button>
                    )}
                  </div>
                  {inlineFor === tool._id && (
                    <RequestForm toolId={tool._id} toolName={tool.name} onDone={closeInline} />
                  )}
                </Card>
              </li>
            </ViewTransition>
          ))}
        </ul>
      )}

      {inSheet && (
        <Sheet title="Request to borrow" onClose={() => setRequesting(null)}>
          <div className="mb-5 rounded-2xl bg-paper p-4">
            <p className="font-display text-xl leading-tight font-bold">{inSheet.name}</p>
            <div className="mt-2.5">
              <Owner tool={inSheet} />
            </div>
          </div>
          <RequestForm toolId={inSheet._id} toolName={inSheet.name} layout="sheet" onDone={() => setRequesting(null)} />
        </Sheet>
      )}
    </>
  );
}

function Owner({ tool }: { tool: { isMine: boolean; owner: { name: string; trustedLender: boolean } } }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-[15px]">
      {tool.isMine ? <Badge tone="sun">Your listing</Badge> : <Person name={tool.owner.name} />}
      {tool.owner.trustedLender && <TrustedBadge />}
    </p>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      data-current={active ? "" : undefined}
      className={`relative h-9 rounded-full px-3.5 text-[15px] font-semibold transition-colors duration-200 ${
        active ? "text-white" : "text-muted hover:bg-ink/5 hover:text-ink"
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
      <Badge tone="red" glyph="alert">
        Overdue
      </Badge>
    ) : (
      <Badge tone="blue" glyph="ring">
        On loan until {formatDay(availability.until)}
      </Badge>
    );
  }
  return (
    <Badge tone="green" glyph="dot">
      {availability.nextBookedFrom ? `Free until ${formatDay(availability.nextBookedFrom)}` : "Available"}
    </Badge>
  );
}
