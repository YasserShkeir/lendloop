"use client";

import { useMutation } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { LIMITS, todayUtc } from "@/convex/lib/constants";
import { errorMessage } from "@/lib/errors";
import { Button, ErrorText, Field, inputClass } from "./ui";

export function RequestForm({
  toolId,
  toolName,
  onDone,
}: {
  toolId: Id<"tools">;
  toolName: string;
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

  if (sent) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg bg-accent-soft px-3 py-2.5 text-sm">
        <span>Request sent. The owner will be notified.</span>
        <Button variant="ghost" onClick={onDone}>
          Close
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-3 border-t border-line pt-3" aria-label={`Request ${toolName}`}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="From">
          <input
            type="date"
            required
            min={today}
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              if (e.target.value > endDate) setEndDate(e.target.value);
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
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? "Sending…" : "Send request"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
