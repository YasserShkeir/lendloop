"use client";

import { useMutation, useQuery } from "convex/react";
import { startTransition, useState, ViewTransition } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES } from "@/convex/lib/constants";
import { errorMessage } from "@/lib/errors";
import { conditionLabel } from "@/lib/format";
import { useLive } from "@/lib/useLive";
import { AvailabilityBadge } from "@/components/BrowseTools";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ToolForm } from "@/components/ToolForm";
import { Badge, Button, Card, CategoryTag, EmptyState, ErrorText, Loading, PageHeader, Section } from "@/components/ui";

export default function MyListingsPage() {
  const tools = useLive(useQuery(api.tools.mine));
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const remove = useMutation(api.tools.remove);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Id<"tools"> | null>(null);
  const [error, setError] = useState("");

  // Transitions, so forms open and close in place instead of snapping.
  const showAdd = (open: boolean) => startTransition(() => setAdding(open));
  const showEdit = (toolId: Id<"tools"> | null) => startTransition(() => setEditing(toolId));

  return (
    <>
      <PageHeader
        title="My listings"
        description="Tools you lend. Edit or remove them at any time."
        action={
          !adding && (
            <Button variant="lend" onClick={() => showAdd(true)}>
              List a tool
            </Button>
          )
        }
      />

      {adding && (
        <ViewTransition enter="item-in" exit="item-out" default="none">
          <div className="mb-10">
            <Card className="border-sun-deep/50 bg-sun-soft/40">
              <h2 className="mb-4 font-display text-xl font-bold">List a tool</h2>
              <ToolForm
                submitLabel="Publish listing"
                onSubmit={async (input) => {
                  await create(input);
                  showAdd(false);
                }}
                onCancel={() => showAdd(false)}
              />
            </Card>
          </div>
        </ViewTransition>
      )}

      <ErrorText>{error}</ErrorText>

      {tools === undefined ? (
        <Loading />
      ) : tools.length === 0 ? (
        !adding && <EmptyState>You are not lending anything yet. List a tool and it shows up on the shelf.</EmptyState>
      ) : (
        <Section title="Listed" count={tools.length}>
          <ul className="grid gap-4">
            {tools.map((tool) => (
              <ViewTransition key={tool._id} enter="item-in" exit="item-out" update="auto" default="none">
                <li>
                  <Card>
                    {editing === tool._id ? (
                      <ToolForm
                        initial={{
                          name: tool.name,
                          category: tool.category,
                          condition: tool.condition,
                          description: tool.description,
                        }}
                        submitLabel="Save changes"
                        onSubmit={async (input) => {
                          await update({ toolId: tool._id, ...input });
                          showEdit(null);
                        }}
                        onCancel={() => showEdit(null)}
                      />
                    ) : (
                      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                        <div className="min-w-0">
                          <h3 className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 font-display text-xl font-bold">
                            {tool.name}
                            <AvailabilityBadge availability={tool.availability} />
                            {tool.pendingRequests > 0 && (
                              <Badge tone="sun" glyph="open">
                                {tool.pendingRequests} pending request{tool.pendingRequests > 1 ? "s" : ""}
                              </Badge>
                            )}
                          </h3>
                          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                            <CategoryTag>{CATEGORIES[tool.category]}</CategoryTag>
                            {conditionLabel(tool.condition)}
                          </p>
                          {tool.description && (
                            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">{tool.description}</p>
                          )}
                        </div>
                        <div className="flex gap-1 max-sm:-ml-4">
                          <Button variant="ghost" onClick={() => showEdit(tool._id)}>
                            Edit
                          </Button>
                          <ConfirmButton
                            label="Remove"
                            confirmLabel="Remove listing"
                            onConfirm={() =>
                              remove({ toolId: tool._id }).then(
                                () => setError(""),
                                (err) => setError(errorMessage(err)),
                              )
                            }
                          />
                        </div>
                      </div>
                    )}
                  </Card>
                </li>
              </ViewTransition>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
