"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, CONDITIONS } from "@/convex/lib/constants";
import { errorMessage } from "@/lib/errors";
import { AvailabilityBadge } from "@/components/BrowseTools";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ToolForm } from "@/components/ToolForm";
import { Badge, Button, Card, EmptyState, ErrorText, Loading, PageHeader, Section } from "@/components/ui";

export default function MyListingsPage() {
  const tools = useQuery(api.tools.mine);
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const remove = useMutation(api.tools.remove);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Id<"tools"> | null>(null);
  const [error, setError] = useState("");

  return (
    <>
      <PageHeader
        title="My listings"
        description="Tools you lend. Edit or remove them at any time."
        action={!adding && <Button onClick={() => setAdding(true)}>List a tool</Button>}
      />

      {adding && (
        <Card className="mb-8">
          <h2 className="mb-4 font-semibold">List a tool</h2>
          <ToolForm
            submitLabel="Publish listing"
            onSubmit={async (input) => {
              await create(input);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        </Card>
      )}

      <ErrorText>{error}</ErrorText>

      {tools === undefined ? (
        <Loading />
      ) : tools.length === 0 ? (
        !adding && <EmptyState>You are not lending anything yet.</EmptyState>
      ) : (
        <Section title="Listed" count={tools.length}>
          <ul className="grid gap-3">
            {tools.map((tool) => (
              <li key={tool._id}>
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
                        setEditing(null);
                      }}
                      onCancel={() => setEditing(null)}
                    />
                  ) : (
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium uppercase tracking-wide text-muted">
                          {CATEGORIES[tool.category]} · {CONDITIONS[tool.condition]}
                        </p>
                        <h3 className="mt-1 flex flex-wrap items-center gap-2 font-semibold">
                          {tool.name}
                          <AvailabilityBadge availability={tool.availability} />
                          {tool.pendingRequests > 0 && (
                            <Badge tone="amber">
                              {tool.pendingRequests} pending request{tool.pendingRequests > 1 ? "s" : ""}
                            </Badge>
                          )}
                        </h3>
                        {tool.description && <p className="mt-1 text-sm text-muted">{tool.description}</p>}
                      </div>
                      <div className="flex gap-1">
                        <Button variant="ghost" onClick={() => setEditing(tool._id)}>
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
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
