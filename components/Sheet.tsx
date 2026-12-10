"use client";

import { useEffect, useId, useRef, type PointerEvent, type ReactNode } from "react";

const DISMISS_AFTER_PX = 90;
const EXIT_MS = 200;

/**
 * A modal that rises from the bottom edge on phones and sits in the middle
 * of wider screens. It is a `<dialog>`, so focus stays inside and Escape
 * closes it. On phones it can also be dragged down by its handle.
 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startY: number; distance: number } | null>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  // Mark the dialog as closing, let it slide away, then tell the parent to remove it.
  function close() {
    const el = dialog.current;
    if (!el || el.dataset.closing !== undefined) return;
    el.dataset.closing = "";
    window.setTimeout(onClose, EXIT_MS);
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    drag.current = { startY: event.clientY, distance: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || !panel.current) return;
    drag.current.distance = Math.max(0, event.clientY - drag.current.startY);
    panel.current.style.transition = "none";
    panel.current.style.transform = `translateY(${drag.current.distance}px)`;
  }

  function endDrag() {
    const distance = drag.current?.distance ?? 0;
    drag.current = null;
    if (!panel.current) return;
    // Hand the position back to the stylesheet: it either settles or slides away from here.
    panel.current.style.transition = "";
    panel.current.style.transform = "";
    if (distance > DISMISS_AFTER_PX) close();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="sheet"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => event.target === event.currentTarget && close()}
    >
      <div
        ref={panel}
        className="sheet-panel max-h-[92dvh] w-full overflow-y-auto rounded-t-[1.75rem] bg-surface px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgb(14_26_75/0.25)] sm:max-w-md sm:rounded-[1.75rem] sm:p-6"
      >
        <div
          className="-mx-5 flex cursor-grab touch-none justify-center pt-3 pb-4 active:cursor-grabbing sm:hidden"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <span className="h-1.5 w-11 rounded-full bg-ink/15" />
        </div>
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 id={titleId} className="font-display text-2xl font-extrabold tracking-tight">
            {title}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="-mt-1 -mr-2 grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-ink/5 hover:text-ink"
          >
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-4">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
