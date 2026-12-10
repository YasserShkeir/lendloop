"use client";

import { useMutation } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { LIMITS, daysBetween, todayUtc } from "@/convex/lib/constants";
import { errorMessage } from "@/lib/errors";
import { addDays, formatRange } from "@/lib/format";
import { Button, ErrorText, Field, inputClass } from "./ui";

const LENGTHS = [
  { days: 1, label: "1 day" },
  { days: 2, label: "2 days" },
  { days: 3, label: "3 days" },
  { days: 7, label: "1 week" },
];

/**
 * Asks to borrow a tool for a range of days. `inline` sits inside the
 * tool's card; `sheet` fills the phone sheet, with larger controls.
 */
export function RequestForm({
  toolId,
  toolName,
  layout = "inline",
  onDone,
}: {
  toolId: Id<"tools">;
  toolName: string;
  layout?: "inline" | "sheet";
  onDone: () => void;
}) {
  const request = useMutation(api.loans.request);
  const today = todayUtc();
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(false);
  const days = daysBetween(startDate, endDate) + 1;
  const inSheet = layout === "sheet";

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await request({ toolId, startDate, endDate, note: note || undefined });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (sent && inSheet) {
    return (
      <div className="grid justify-items-center gap-2 pt-2 text-center">
        <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className="size-16 text-green">
          <circle
            cx="32"
            cy="32"
            r="27"
            stroke="currentColor"
            strokeWidth="5"
            pathLength="1"
            transform="rotate(-90 32 32)"
            className="draw"
          />
          <path
            d="M21 33l8 8 15-17"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength="1"
            className="draw [--delay:0.3s]"
          />
        </svg>
        <p className="mt-2 font-display text-2xl font-extrabold">Request sent</p>
        <p className="max-w-xs text-[15px] text-muted">
          The owner will be notified. Their answer shows up under My requests.
        </p>
        <Button className="mt-5 h-12 w-full" onClick={onDone}>
          Done
        </Button>
      </div>
    );
  }

  if (sent) {
    return (
      <div className="flex animate-pop items-center justify-between gap-3 rounded-xl bg-green-soft py-1.5 pr-1.5 pl-3.5 text-[15px] font-medium text-green-deep">
        <span>Request sent. The owner will be notified.</span>
        <Button variant="ghost" onClick={onDone}>
          Close
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      className={`grid gap-4 ${inSheet ? "" : "border-t border-dashed border-line pt-4"}`}
      aria-label={`Request ${toolName}`}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="From">
          <input
            type="date"
            required
            min={today}
            value={startDate}
            onChange={(e) => {
              // Moving the start keeps the length of the loan.
              setStartDate(e.target.value);
              if (e.target.value) setEndDate(addDays(e.target.value, days - 1));
            }}
            className={inputClass}
          />
        </Field>
        <Field label="Until">
          <input
            type="date"
            required
            min={startDate}
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Length of the loan">
        {LENGTHS.map((length) => (
          <button
            key={length.days}
            type="button"
            aria-pressed={days === length.days}
            onClick={() => setEndDate(addDays(startDate, length.days - 1))}
            className={`h-9 rounded-full px-3.5 text-sm font-semibold transition-colors duration-150 active:scale-[0.96] ${
              days === length.days ? "bg-ink text-white" : "bg-ink/6 text-ink hover:bg-ink/12"
            }`}
          >
            {length.label}
          </button>
        ))}
      </div>
      <Field label="Note to the owner" hint="Optional. Only the owner sees it.">
        <input
          value={note}
          maxLength={LIMITS.note.max}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What it's for, when you could pick it up"
          className={inputClass}
        />
      </Field>
      <ErrorText>{error}</ErrorText>
      <div className={inSheet ? "grid gap-3" : "flex flex-wrap items-center gap-x-4 gap-y-3"}>
        <div className={inSheet ? "contents" : "flex gap-2"}>
          <Button type="submit" variant="borrow" busy={saving} className={inSheet ? "h-12 w-full" : ""}>
            Send request
          </Button>
          {!inSheet && (
            <Button type="button" variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          )}
        </div>
        {days > 0 && (
          <p className={`text-sm text-muted ${inSheet ? "order-first" : ""}`}>
            <span className="font-semibold text-ink">{formatRange(startDate, endDate)}</span>, {days} day
            {days === 1 ? "" : "s"}
          </p>
        )}
      </div>
    </form>
  );
}
