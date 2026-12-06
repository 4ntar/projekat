#!/bin/sh
# Container entry point (Dockerfile CMD, docs/OPERATIONS.md §2).
#   1. dist/prepare.mjs, as the database owner: runtime role, migrations, demo seed on an empty
#      database. It prints the runtime role's connection string and nothing else.
#   2. The API, as the runtime role only: the owner's URL and the passwords leave its environment.
# A failed step stops the container, so the deploy fails instead of serving a half-prepared database.
set -eu
cd /app/apps/api
# Render sets RENDER_EXTERNAL_URL (https://<service>.onrender.com). APP_ORIGIN overrides it (custom domain).
APP_ORIGIN="${APP_ORIGIN:-${RENDER_EXTERNAL_URL:-}}"
export APP_ORIGIN
DATABASE_URL="$(node dist/prepare.mjs)"
export DATABASE_URL
exec env -u MIGRATOR_DATABASE_URL -u MOJGRAD_APP_PASSWORD -u SEED_DEMO_PASSWORD \
  node --enable-source-maps dist/server.mjs
