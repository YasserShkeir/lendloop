import type { Metadata } from "next";
import { Suspense } from "react";
import { BrowseTools } from "@/components/BrowseTools";
import { Loading } from "@/components/ui";

export const metadata: Metadata = { title: "Browse" };

export default function ToolsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <BrowseTools />
    </Suspense>
  );
}
