// Writes the delivery result back to Convex. Idempotent on eventId, so a
// retried run never creates a second activity entry.
const { eventId, status, channel, detail } = $input.first().json;
return [{ json: convexRequest("POST", "/automation/notifications", { eventId, status, channel, detail }) }];
