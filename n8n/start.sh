#!/bin/sh
# Starts n8n with the LendLoop workflows. On every start it imports the
# workflow files (so the running copy always matches the repo), publishes
# the two workflows that have triggers, then hands over to n8n.
# The error handler needs no publishing: n8n calls it by id.
set -e

WORKFLOWS_DIR="${WORKFLOWS_DIR:-/workflows}"

n8n import:workflow --separate --input="$WORKFLOWS_DIR"
n8n publish:workflow --id=LLoopLoanEvents1
n8n publish:workflow --id=LLoopReminders01

exec n8n start
