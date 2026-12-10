"use client";

import { useDeferredValue, useState } from "react";

/**
 * Wraps a Convex query result so that lists can animate their changes.
 *
 * Every change is handed over as a transition, which is what lets React's
 * `<ViewTransition>` show what was added, removed or moved. And while a
 * query loads again with new arguments, the last result stays on screen
 * instead of dropping back to a skeleton.
 */
export function useLive<T>(value: T | undefined): T | undefined {
  const [last, setLast] = useState(value);
  if (value !== undefined && value !== last) setLast(value);
  return useDeferredValue(value ?? last);
}
