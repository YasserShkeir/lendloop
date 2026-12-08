// One mock reminder per overdue loan. A failure for one borrower is written
// back as "failed" for that loan and does not stop the others.
const loans = $input.first().json.loans || [];
const results = [];

for (const loan of loans) {
  const { loanId, reminderKey, toolName, endDate, daysOverdue, borrower } = loan;
  let status = "sent";
  let detail;
  try {
    if ($env.LENDLOOP_MOCK_FAIL_REMINDERS === "true") throw new Error("Mock mail provider is unavailable");
    if (!borrower.email) throw new Error("No verified email address");
    const masked = borrower.email.replace(/^(.).*(@.*)$/, "$1***$2");
    const days = `${daysOverdue} day${daysOverdue === 1 ? "" : "s"}`;
    console.log(
      `[mock-email] to=${masked} subject="LendLoop: please return the ${toolName}" ` +
        `(due ${endDate}, ${days} late) idempotency-key=${reminderKey}`,
    );
  } catch (error) {
    status = "failed";
    detail = String(error.message || error).slice(0, 200);
  }
  results.push({
    json: convexRequest("POST", "/automation/reminders", {
      loanId,
      reminderKey,
      status,
      channel: "mock-email",
      detail,
    }),
  });
}

return results;
