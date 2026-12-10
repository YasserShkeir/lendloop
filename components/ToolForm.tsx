"use client";

import { useState, type FormEvent } from "react";
import {
  CATEGORIES,
  CATEGORY_KEYS,
  CONDITIONS,
  CONDITION_KEYS,
  LIMITS,
  type Category,
  type Condition,
} from "@/convex/lib/constants";
import { errorMessage } from "@/lib/errors";
import { Button, ErrorText, Field, Select, inputClass } from "./ui";

export type ToolInput = { name: string; category: Category; condition: Condition; description: string };

const EMPTY: ToolInput = { name: "", category: "power_tools", condition: "good", description: "" };

export function ToolForm({
  initial = EMPTY,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: ToolInput;
  submitLabel: string;
  onSubmit: (input: ToolInput) => Promise<unknown>;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof ToolInput>(key: K, value: ToolInput[K]) => setValues((v) => ({ ...v, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const { name, category, condition, description } = values;
      await onSubmit({ name, category, condition, description });
      if (initial === EMPTY) setValues(EMPTY);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <Field label="Name">
          <input
            required
            minLength={LIMITS.toolName.min}
            maxLength={LIMITS.toolName.max}
            value={values.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder="Cordless drill"
            className={inputClass}
          />
        </Field>
        <Field label="Category">
          <Select value={values.category} onChange={(e) => set("category", e.target.value as Category)}>
            {CATEGORY_KEYS.map((key) => (
              <option key={key} value={key}>
                {CATEGORIES[key]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Condition">
          <Select value={values.condition} onChange={(e) => set("condition", e.target.value as Condition)}>
            {CONDITION_KEYS.map((key) => (
              <option key={key} value={key}>
                {CONDITIONS[key]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Short description" hint={`${values.description.length}/${LIMITS.description.max}`}>
        <textarea
          rows={2}
          maxLength={LIMITS.description.max}
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="18V, two batteries and a charger. Bits not included."
          className={`${inputClass} h-auto py-2.5 leading-relaxed`}
        />
      </Field>
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button type="submit" variant="lend" busy={saving}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
