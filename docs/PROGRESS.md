# Implementation progress

Running log of what is built and verified, phase by phase (`IMPLEMENTATION_PLAN.md`). Results are recorded as observed.

## Phase 0: Foundation and spikes (done 2026-11-29)

- Monorepo (npm workspaces): `apps/api`, `apps/web`, `packages/shared`. Repo moved to `C:\dev\mojgrad` (out of OneDrive), local git.
- Full Prisma schema plus the initial migration with the raw SQL from `DATABASE_DESIGN.md` §5: CHECKs, partial uniques, append-only triggers, runtime-role grants. Verified: the app role cannot DELETE reports or UPDATE audit_logs.
- API core: `defineRoute` (validation, auth guard, OpenAPI), Problem Details, pino with redaction, health/readiness, Swagger UI.
- Tests: shared unit 97 ✓, API integration 8 ✓ (real PostgreSQL 17).
- Spikes:
  - argon2 and sharp work on Windows without install scripts.
  - The Prisma 7 production bundle (tsdown) runs on plain Node.
  - Vite 8 + Tailwind 4 + vite-plugin-pwa 2 build.
  - Deferred: Docker image build (Phase 13) and map performance with 2,000 markers (Phase 4).
- **Deviations / findings:**
  - npm 11 holds back package install scripts. All five were denied after verifying they are not needed (`package.json` `allowScripts`).
  - Prisma blocks `migrate reset` when run by an AI agent and requires explicit user consent. Integration tests therefore use `migrate deploy` plus guarded truncation of `*_test` databases only.
  - `NODE_ENV` was removed from `.env`: Vite applied it to production builds, which shipped React's development build.

## Phase 1: Design system and app shell (done 2026-11-29)

- Tokens (`apps/web/src/styles/index.css`):
  - Stock Tailwind palette reset. Brand green, moss neutrals, tenelija sand, 9 status triplets, 8 category families.
  - Type scale, radii, forest-tinted shadows, motion easings.
- shadcn (Radix) primitives restyled:
  - 44 px controls, focus rings, inputs with 3.25:1 borders.
  - Dialogs open as bottom sheets on phones.
- Brand: the "Most" mark (bridge deck + arch + map pin), wordmark, demo banner, simulation badge.
- Patterns:
  - StatusPill, CategoryGlyph (11 custom glyphs plus Lucide), MediaPlaceholder with the contour motif.
  - Report cards (feed, row, resolved), SupportCapsule (optimistic-ready, live region), KpiTile, Timeline.
  - EmptyState, ErrorState, ConfirmDialog, OfflineBanner.
- Shell:
  - Desktop sidebar and top bar.
  - Mobile header and bottom navigation, with "Prijavi" under a bridge arch (drop-shadow follows the silhouette).
  - Skip link, route announcer, scroll restoration.
- Router: React Router 8 data mode with lazy routes. Landing page (static, real content), 404, 403, dev-only `/dev/ui` gallery.
- i18n: Bosnian resources with typed keys and bs plurals.
- Visual QA gate #1 (built-in browser):
  - Checked at 390, 768, 1440 and 1920 px. No horizontal overflow at 390.
  - Fixes from review: logo redrawn (it read as a coat hanger), swing glyph clarified, nav arch made visible, 1 px seam removed.
  - **Class-merge bug found and fixed:** `cn` treated custom `text-body` as a colour and dropped `text-green-900`. Regression test added.
- Tests: web 22 ✓ (StatusPill × 9 statuses, SupportCapsule toggle/disable/live region, KpiTile wording, format, cn).
- **Deviation:** `concurrently` hung the API in this environment. `npm run dev` now uses a dependency-free runner (`scripts/dev.mjs`).
