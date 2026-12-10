import { ViewTransition, type ReactNode } from "react";

/**
 * A template is created again for each page, unlike the layout around it.
 * That gives every move between sections an old page that leaves and a new
 * one that arrives, while the header in the layout stays where it is.
 */
export default function AppTemplate({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
