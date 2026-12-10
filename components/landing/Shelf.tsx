"use client";

import { usePreloadedQuery, type Preloaded } from "convex/react";
import { useDeferredValue, useState, ViewTransition, type CSSProperties } from "react";
import type { api } from "@/convex/_generated/api";
import { CATEGORIES, CATEGORY_KEYS } from "@/convex/lib/constants";

const PAINTS = [
  "bg-white text-ink shadow-[inset_0_5px_0_rgb(14_26_75/0.12)]",
  "bg-blue text-white shadow-[inset_0_5px_0_rgb(14_26_75/0.22)]",
  "bg-ink text-sun shadow-[inset_0_5px_0_rgb(255_255_255/0.16)]",
];
const HEIGHTS = ["min-h-11", "min-h-[3.25rem]", "min-h-[3.875rem]"];

/** A stable number per tool, so a crate keeps its size and paint between visits. */
function hash(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/**
 * The public list, drawn as a shelving unit: one shelf per category, one
 * crate per tool. It shows a tool's name and category and nothing else,
 * and it is live: a tool listed elsewhere lands here without a reload.
 */
export function Shelf({ preloaded }: { preloaded: Preloaded<typeof api.tools.listPublic> }) {
  const live = usePreloadedQuery(preloaded);
  // Deferring makes each change a transition, which lets the crates animate.
  const tools = useDeferredValue(live);
  // Tools that were there on first paint drop in with the page; later ones arrive on their own.
  const [firstPaint] = useState(() => new Set<string>(live.map((tool) => tool._id)));

  const shelves = CATEGORY_KEYS.map((key) => ({ key, tools: tools.filter((tool) => tool.category === key) })).filter(
    (shelf) => shelf.tools.length > 0,
  );
  let position = 0;

  return (
    <section aria-labelledby="shelf-title">
      <h2 id="shelf-title" className="mb-4 font-display text-lg font-bold">
        On the shelf right now
      </h2>

      {shelves.length === 0 ? (
        <div className="border-x-[6px] border-ink pb-4">
          <p className="px-4 pb-4 pt-10 text-[15px] font-medium">
            Nothing here yet. Sign in and be the first to lend something.
          </p>
          <div className="h-7 rounded-[5px] bg-ink" />
        </div>
      ) : (
        <ol className="grid gap-3.5 border-x-[6px] border-ink pb-4 pt-2">
          {shelves.map((shelf, row) => (
            <ViewTransition key={shelf.key} enter="item-in" exit="item-out" update="shelf" default="none">
              <li className="flex flex-col-reverse">
                <h3
                  className="shelf-board flex h-7 items-center justify-between rounded-[5px] bg-ink px-3 text-[13px] font-semibold text-white"
                  style={{ "--i": row } as CSSProperties}
                >
                  {CATEGORIES[shelf.key]}
                  <span className="tabular-nums text-sun">
                    {shelf.tools.length}
                    <span className="sr-only"> listed</span>
                  </span>
                </h3>
                {/* Rows fill from the board upwards, so "start" is the bottom: every crate rests on something. */}
                <ul className="flex flex-wrap-reverse items-start gap-x-1.5 gap-y-0 px-3">
                  {shelf.tools.map((tool) => {
                    const seed = hash(tool._id);
                    return (
                      <ViewTransition key={tool._id} enter="crate-in" exit="item-out" update="auto" default="none">
                        <li
                          className={`crate flex max-w-full items-end rounded-t-md rounded-b-[3px] px-3.5 pb-2 pt-3.5 font-display text-[15px] leading-tight font-bold [overflow-wrap:anywhere] ${PAINTS[seed % PAINTS.length]} ${HEIGHTS[(seed >>> 3) % HEIGHTS.length]}`}
                          data-live={firstPaint.has(tool._id) ? undefined : ""}
                          style={{ "--i": position++ } as CSSProperties}
                        >
                          {tool.name}
                        </li>
                      </ViewTransition>
                    );
                  })}
                </ul>
              </li>
            </ViewTransition>
          ))}
        </ol>
      )}
    </section>
  );
}
