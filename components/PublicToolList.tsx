"use client";

import { usePreloadedQuery, type Preloaded } from "convex/react";
import type { api } from "@/convex/_generated/api";
import { CATEGORIES } from "@/convex/lib/constants";
import { EmptyState } from "./ui";

export function PublicToolList({ preloaded }: { preloaded: Preloaded<typeof api.tools.listPublic> }) {
  const tools = usePreloadedQuery(preloaded);

  if (tools.length === 0) {
    return <EmptyState>Nothing listed yet. Sign in and be the first to lend something.</EmptyState>;
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <li key={tool._id} className="rounded-xl border border-line bg-surface px-4 py-3.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">{CATEGORIES[tool.category]}</p>
          <p className="mt-1 font-medium">{tool.name}</p>
        </li>
      ))}
    </ul>
  );
}
