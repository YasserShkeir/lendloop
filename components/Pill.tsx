"use client";

import { useLayoutEffect, type RefObject } from "react";

/**
 * Keeps a `<Pill />` under the container's current item (the element marked
 * `data-current`), so the highlight slides from one choice to the next
 * instead of jumping. Positions are written as CSS variables.
 */
export function usePill(container: RefObject<HTMLElement | null>, current: string | undefined) {
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;

    const place = () => {
      const active = el.querySelector<HTMLElement>("[data-current]");
      el.style.setProperty("--pill-o", active ? "1" : "0");
      if (!active) return;
      el.style.setProperty("--pill-x", `${active.offsetLeft}px`);
      el.style.setProperty("--pill-y", `${active.offsetTop}px`);
      el.style.setProperty("--pill-w", `${active.offsetWidth}px`);
      el.style.setProperty("--pill-h", `${active.offsetHeight}px`);
    };

    place();
    // Only glide once the pill has a first position; otherwise it would fly in from the corner.
    const frame = requestAnimationFrame(() => el.setAttribute("data-pill-ready", ""));
    const observer = new ResizeObserver(place);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [container, current]);
}

/** The sliding highlight. Its container must be `relative`, and items must sit above it. */
export function Pill({ className = "bg-ink" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`pill pointer-events-none absolute top-0 left-0 rounded-full ${className}`} />
  );
}
