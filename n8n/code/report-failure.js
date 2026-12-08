// Runs when a LendLoop workflow fails. Sends Convex only what an admin needs
// to find the run (workflow, execution id, node, error message), never the
// data the run was processing. Idempotent on the execution id.
const { execution = {}, workflow = {}, trigger } = $input.first().json;
const error = execution.error || (trigger && trigger.error) || {};

return [
  {
    json: convexRequest("POST", "/automation/failures", {
      workflow: String(workflow.name || "Unknown workflow").slice(0, 80),
      executionId: String(execution.id || `trigger-${Date.now()}`),
      node: execution.lastNodeExecuted || (error.node && error.node.name) || undefined,
      message: String(error.message || "Unknown error").slice(0, 500),
    }),
  },
];
