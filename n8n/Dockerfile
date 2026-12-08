# n8n with the LendLoop workflows baked in. Used by docker-compose.yml and
# by any Docker host (Railway, Render, Fly). Secrets are runtime env vars;
# nothing secret is in this image.
FROM docker.n8n.io/n8nio/n8n:2.50.8

COPY --chown=node:node workflows /workflows
COPY --chown=node:node --chmod=755 start.sh /start.sh

ENV GENERIC_TIMEZONE=UTC \
    TZ=UTC \
    # Code nodes read the LendLoop secrets from the environment and sign with Node's crypto.
    N8N_BLOCK_ENV_ACCESS_IN_NODE=false \
    NODE_FUNCTION_ALLOW_BUILTIN=crypto \
    # Keep failed runs for a week; successful runs are not saved (see workflow settings).
    EXECUTIONS_DATA_PRUNE=true \
    EXECUTIONS_DATA_MAX_AGE=168 \
    CODE_ENABLE_STDOUT=true \
    N8N_DIAGNOSTICS_ENABLED=false \
    N8N_PERSONALIZATION_ENABLED=false

ENTRYPOINT ["tini", "--", "/start.sh"]
