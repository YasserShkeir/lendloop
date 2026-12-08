// Builds the importable n8n workflow files in n8n/workflows/ from the Code
// node sources in n8n/code/, so the JavaScript can be read and reviewed as
// normal files. Run `pnpm n8n:build` after changing anything in n8n/code/.
//
// The output holds no secrets: Code nodes read them from the n8n
// container's environment at run time.

import { readFileSync, writeFileSync } from "node:fs";

const dir = new URL(".", import.meta.url);
const code = (name) => readFileSync(new URL(`code/${name}.js`, dir), "utf8").trim();
const withConvexRequest = (name) => `${code("_convex-request")}\n\n${code(name)}`;

const IDS = {
  loanEvents: "LLoopLoanEvents1",
  reminders: "LLoopReminders01",
  errors: "LLoopErrorFlow01",
};

const RETRY = { retryOnFail: true, maxTries: 3, waitBetweenTries: 5000 };

const codeNode = (id, name, position, jsCode) => ({
  id,
  name,
  type: "n8n-nodes-base.code",
  typeVersion: 2,
  position,
  parameters: { jsCode },
});

const httpNode = (id, name, position, method) => ({
  id,
  name,
  type: "n8n-nodes-base.httpRequest",
  typeVersion: 4.2,
  position,
  ...RETRY,
  parameters: {
    method,
    url: "={{ $json.url }}",
    sendHeaders: true,
    specifyHeaders: "json",
    jsonHeaders: "={{ JSON.stringify($json.headers) }}",
    ...(method === "POST"
      ? { sendBody: true, contentType: "raw", rawContentType: "application/json", body: "={{ $json.body }}" }
      : {}),
    options: { timeout: 10000 },
  },
});

const respondNode = (id, name, position, code, body) => ({
  id,
  name,
  type: "n8n-nodes-base.respondToWebhook",
  typeVersion: 1.1,
  position,
  parameters: {
    respondWith: "json",
    responseBody: `={{ JSON.stringify(${body}) }}`,
    options: { responseCode: code },
  },
});

const link = (...names) =>
  Object.fromEntries(
    names.slice(0, -1).map((name, i) => [name, { main: [[{ node: names[i + 1], type: "main", index: 0 }]] }]),
  );

const settings = (extra = {}) => ({
  executionOrder: "v1",
  // Successful runs hold members' addresses; keep only failed runs.
  saveDataSuccessExecution: "none",
  saveManualExecutions: false,
  errorWorkflow: IDS.errors,
  ...extra,
});

const workflows = {
  "lendloop-loan-notifications": {
    id: IDS.loanEvents,
    name: "LendLoop · Loan notifications",
    nodes: [
      {
        id: "a1",
        name: "Loan event from Convex",
        type: "n8n-nodes-base.webhook",
        typeVersion: 2,
        position: [0, 0],
        webhookId: "7b0c8f52-3d3e-4a51-9f0c-2f4f6f1c1a01",
        parameters: {
          httpMethod: "POST",
          path: "lendloop-loan-events",
          responseMode: "responseNode",
          options: { rawBody: true },
        },
      },
      codeNode("a2", "Verify signature", [220, 0], code("verify-loan-event")),
      {
        id: "a3",
        name: "Signature valid?",
        type: "n8n-nodes-base.if",
        typeVersion: 2.2,
        position: [440, 0],
        parameters: {
          conditions: {
            options: { caseSensitive: true, leftValue: "", typeValidation: "strict", version: 2 },
            conditions: [
              {
                id: "c1",
                leftValue: "={{ $json.valid }}",
                rightValue: "",
                operator: { type: "boolean", operation: "true", singleValue: true },
              },
            ],
            combinator: "and",
          },
          options: {},
        },
      },
      codeNode("a4", "Compose message", [660, -100], code("compose-notification")),
      codeNode("a5", "Send notification (mock)", [880, -100], code("send-notification")),
      codeNode("a6", "Sign write-back", [1100, -100], withConvexRequest("sign-notification-result")),
      httpNode("a7", "Record result in Convex", [1320, -100], "POST"),
      respondNode("a8", "Accepted", [1540, -100], 200, "{ ok: true }"),
      respondNode("a9", "Reject", [660, 120], 401, "{ error: 'invalid_signature' }"),
    ],
    connections: {
      ...link("Loan event from Convex", "Verify signature", "Signature valid?"),
      "Signature valid?": {
        main: [[{ node: "Compose message", type: "main", index: 0 }], [{ node: "Reject", type: "main", index: 0 }]],
      },
      ...link("Compose message", "Send notification (mock)", "Sign write-back", "Record result in Convex", "Accepted"),
    },
    settings: settings(),
  },

  "lendloop-overdue-reminders": {
    id: IDS.reminders,
    name: "LendLoop · Overdue reminders",
    nodes: [
      {
        id: "b1",
        name: "Every day at 09:00",
        type: "n8n-nodes-base.scheduleTrigger",
        typeVersion: 1.2,
        position: [0, 0],
        parameters: { rule: { interval: [{ field: "days", triggerAtHour: 9 }] } },
      },
      {
        id: "b0",
        name: "Run now",
        type: "n8n-nodes-base.manualTrigger",
        typeVersion: 1,
        position: [0, 180],
        parameters: {},
      },
      codeNode("b2", "Sign request", [220, 80], withConvexRequest("sign-overdue-request")),
      httpNode("b3", "Fetch overdue loans", [440, 80], "GET"),
      codeNode("b4", "Send reminders (mock)", [660, 80], withConvexRequest("send-reminders")),
      httpNode("b5", "Record reminders in Convex", [880, 80], "POST"),
    ],
    connections: {
      "Every day at 09:00": { main: [[{ node: "Sign request", type: "main", index: 0 }]] },
      "Run now": { main: [[{ node: "Sign request", type: "main", index: 0 }]] },
      ...link("Sign request", "Fetch overdue loans", "Send reminders (mock)", "Record reminders in Convex"),
    },
    settings: settings({ timezone: "UTC" }),
  },

  "lendloop-error-handler": {
    id: IDS.errors,
    name: "LendLoop · Error handler",
    nodes: [
      {
        id: "c1",
        name: "A LendLoop workflow failed",
        type: "n8n-nodes-base.errorTrigger",
        typeVersion: 1,
        position: [0, 0],
        parameters: {},
      },
      codeNode("c2", "Summarise and sign", [220, 0], withConvexRequest("report-failure")),
      httpNode("c3", "Report to Convex", [440, 0], "POST"),
    ],
    connections: link("A LendLoop workflow failed", "Summarise and sign", "Report to Convex"),
    // The error workflow must not point at itself.
    settings: { ...settings(), errorWorkflow: undefined, saveDataSuccessExecution: "all" },
  },
};

for (const [file, workflow] of Object.entries(workflows)) {
  const out = { ...workflow, active: false, pinData: {}, meta: { templateCredsSetupCompleted: true } };
  writeFileSync(new URL(`workflows/${file}.json`, dir), `${JSON.stringify(out, null, 2)}\n`);
  console.log(`wrote n8n/workflows/${file}.json`);
}
