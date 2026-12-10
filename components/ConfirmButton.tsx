"use client";

import { useState } from "react";
import { Button } from "./ui";

/** A destructive action that needs a second click instead of a browser dialog. */
export function ConfirmButton({
  label,
  confirmLabel,
  variant = "ghost",
  onConfirm,
}: {
  label: string;
  confirmLabel: string;
  variant?: "ghost" | "secondary";
  onConfirm: () => Promise<unknown>;
}) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!armed) {
    return (
      <Button variant={variant} onClick={() => setArmed(true)}>
        {label}
      </Button>
    );
  }
  return (
    <span className="inline-flex animate-pop gap-1 max-sm:[&>*]:flex-1">
      <Button
        variant="danger"
        busy={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onConfirm();
          } finally {
            setBusy(false);
            setArmed(false);
          }
        }}
      >
        {confirmLabel}
      </Button>
      <Button variant="ghost" onClick={() => setArmed(false)}>
        Keep
      </Button>
    </span>
  );
}
