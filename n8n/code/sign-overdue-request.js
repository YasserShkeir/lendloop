// Signed GET for the overdue list. Convex returns only loans that have not
// had a successful reminder today.
return [{ json: convexRequest("GET", "/automation/overdue-loans") }];
