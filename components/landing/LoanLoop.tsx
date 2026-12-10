"use client";

import { useEffect, useRef, type CSSProperties } from "react";

const STEPS = [
  {
    title: "List it",
    body: "Add the tools you rarely use: a name, a category, the condition and a line about what comes with it.",
    place: "lg:col-start-1 lg:row-start-1 lg:text-right lg:[&>p]:ml-auto",
  },
  {
    title: "A neighbor asks",
    body: "They pick the days they need it and can leave you a note. You are told straight away.",
    place: "lg:col-start-3 lg:row-start-1",
  },
  {
    title: "You decide",
    body: "Approve, and those days are booked. Anyone else who asked for the same days is turned down for you.",
    place: "lg:col-start-3 lg:row-start-2",
  },
  {
    title: "It comes back",
    body: "Mark it returned and it is free to lend again. If it runs late, the borrower is reminded every day.",
    place: "lg:col-start-1 lg:row-start-2 lg:text-right lg:[&>p]:ml-auto",
  },
];

/** Where each step sits on the ring, clockwise from the top left. */
const STOPS = [
  { x: 76.6, y: 76.6 },
  { x: 243.4, y: 76.6 },
  { x: 243.4, y: 243.4 },
  { x: 76.6, y: 243.4 },
];

/**
 * How a loan goes round, as a loop. The ring draws itself once, the first
 * time it scrolls into view; without JavaScript, or with reduced motion,
 * it is simply shown complete.
 */
export function LoanLoop() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.dataset.state = "armed";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        el.dataset.state = "playing";
        observer.disconnect();
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={root}
      className="loop grid items-center gap-x-12 gap-y-10 lg:grid-cols-[1fr_20rem_1fr] lg:grid-rows-[10rem_10rem] lg:gap-y-0"
      data-state="idle"
    >
      <svg
        viewBox="0 0 320 320"
        aria-hidden="true"
        className="mx-auto w-full max-w-64 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-w-none"
      >
        <circle cx="160" cy="160" r="118" fill="none" strokeWidth="12" className="stroke-ink/10" />
        <circle
          cx="160"
          cy="160"
          r="118"
          fill="none"
          strokeWidth="12"
          pathLength="100"
          transform="rotate(-135 160 160)"
          className="loop-progress stroke-ink"
        />
        {/* The thing going round: a crate off the shelf. */}
        <g transform="translate(160 160)">
          <rect x="-62" y="-34" width="124" height="68" rx="8" className="fill-blue" />
          <path d="M-62 -26a8 8 0 0 1 8-8h108a8 8 0 0 1 8 8v2h-124z" className="fill-ink/25" />
          <text y="15" textAnchor="middle" className="fill-white font-display text-[17px] font-bold">
            Cordless drill
          </text>
        </g>
        {STOPS.map((stop, i) => (
          <g key={i} className="loop-step" style={{ "--i": i } as CSSProperties}>
            <circle cx={stop.x} cy={stop.y} r="22" strokeWidth="4" className="fill-sun stroke-ink" />
            <text
              x={stop.x}
              y={stop.y + 7}
              textAnchor="middle"
              className="fill-ink font-display text-[20px] font-extrabold"
            >
              {i + 1}
            </text>
          </g>
        ))}
      </svg>

      <ol className="contents">
        {STEPS.map((step, i) => (
          <li key={step.title} className={`loop-step ${step.place}`} style={{ "--i": i } as CSSProperties}>
            <h3 className="font-display text-2xl font-bold">
              <span className="text-blue">{i + 1}.</span> {step.title}
            </h3>
            <p className="mt-2 text-[17px] leading-relaxed text-muted lg:max-w-sm">{step.body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
