# Production image (ADR 024, docs/OPERATIONS.md). One Node process serves the API, the uploaded media
# and the built web app on one origin. Render builds it from render.yaml; locally:
#   docker build -t mojgrad .
# Only the committed files, as Render builds it (Git Bash):
#   git archive --format=tar HEAD | docker build -t mojgrad -
#
#   build    every dependency; builds the API bundles (server, prepare, seed) and the web app
#   runtime  the API's production dependencies, the bundles, the migrations and the start script
#
# Node 24 LTS on Debian 12 (slim), pinned by the digest of its multi-platform index (linux/amd64 and
# arm64). Pinned 2026-12-06 (Node 24.23.0). Moving it forward: docs/OPERATIONS.md §7.
ARG NODE_IMAGE=node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f

FROM ${NODE_IMAGE} AS base
WORKDIR /app
# openssl: Prisma's CLI picks its schema engine (migrations) by the OpenSSL version.
# ca-certificates: TLS to the managed database, Brevo, Google and Nominatim.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*
# No update checks or install telemetry from npm, Prisma or Scarf (a dependency of swagger-ui-dist).
ENV CHECKPOINT_DISABLE=1 \
  PRISMA_HIDE_UPDATE_MESSAGE=1 \
  SCARF_ANALYTICS=false \
  NPM_CONFIG_UPDATE_NOTIFIER=false \
  NPM_CONFIG_FUND=false \
  NPM_CONFIG_AUDIT=false
# npm ci checks the lockfile against every workspace manifest.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

FROM base AS build
# Dependency install scripts stay off, as in development (package.json "allowScripts", docs/PROGRESS.md).
RUN npm ci --ignore-scripts
COPY . .
# Public build-time settings of the web app (apps/web/src/env.d.ts). Empty means the default
# (OpenStreetMap). The runtime stage repeats VITE_MAP_TILE_URL, so the CSP allows the same tile host.
ARG VITE_MAP_TILE_URL
ARG VITE_MAP_TILE_ATTRIBUTION
ARG VITE_MAP_TILE_ATTRIBUTION_URL
ARG VITE_MAP_MAX_ZOOM
ARG VITE_DEMO_MODE=true
# prisma generate loads prisma.config.ts, whose env() needs a value. Nothing connects during the build.
# Source maps and the test tile stay out of the image (the service worker never precaches them).
RUN MIGRATOR_DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build \
  && find apps/web/dist -name "*.map" -delete \
  && rm -rf apps/web/dist/test-tiles

FROM base AS runtime
ENV NODE_ENV=production
# Prisma's CLI (migrations at start) is a production dependency. Its schema engine is fetched here,
# for this platform, because the container has no writable disk to fetch it later.
RUN npm ci --omit=dev --ignore-scripts --workspace @mojgrad/api \
  && node node_modules/@prisma/engines/scripts/postinstall.js \
  && npm cache clean --force
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/web/dist apps/web/dist
COPY apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma/schema.prisma apps/api/prisma/
COPY apps/api/prisma/migrations apps/api/prisma/migrations
COPY docker/start.sh docker/
ARG VITE_MAP_TILE_URL
# PORT: Render's default for Docker services. Media live in Postgres: the free plan has no disk.
ENV PORT=10000 \
  WEB_DIST_DIR=/app/apps/web/dist \
  STORAGE_DRIVER=database \
  VITE_MAP_TILE_URL=${VITE_MAP_TILE_URL}
USER node
EXPOSE 10000
# Liveness only; Render runs its own check on healthCheckPath (render.yaml).
HEALTHCHECK --interval=30s --timeout=5s --start-period=180s --retries=3 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["sh", "/app/docker/start.sh"]
