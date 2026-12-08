#!/bin/sh
# Starts n8n with the LendLoop workflows. On every start it imports the
# workflow files (so the running copy always matches the repo), publishes
# all three, then hands over to n8n. (n8n would call the error handler
# unpublished too; publishing it shows all three as live in the editor.)
set -e

WORKFLOWS_DIR="${WORKFLOWS_DIR:-/workflows}"

n8n import:workflow --separate --input="$WORKFLOWS_DIR"
n8n publish:workflow --id=LLoopLoanEvents1
n8n publish:workflow --id=LLoopReminders01
n8n publish:workflow --id=LLoopErrorFlow01

exec n8n start
