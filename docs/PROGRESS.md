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

## Phase 2: Schema, seed, authentication and accounts (done 2026-11-30)

- Sessions (SHA-256 token, raw per-session CSRF token, see SECURITY.md §4), Origin/CSRF guards, Postgres rate limits with login escalation, register (mail on/off, no enumeration), verify, login/logout, forgot/reset, password policy.
- Accounts: profile, password change, sessions list/revoke, delete with anonymisation, public profile with stats.
- Seed v1 (11 cities, 70 units, 17 categories, 29 simulated institutions, demo users and memberships) and `admin:create` CLI with a hidden prompt.
- Web: login, register (verification flow), forgot, reset, verify, city picker, profile, settings (profile, password, devices, reduce motion, delete account), public profile, terms and privacy.
- **Deviation:** CSRF token stored raw instead of hashed (reloads in several tabs); documented in SECURITY.md and DATABASE_DESIGN.md.

## Visual direction v2 "Fairy" (owner's request, 2026-11-30)

- Owner asked for an Apple/Duolingo-style restyle, the "Fairy" palette, bolder iPhone-like type, rotating blur/3D backgrounds, a pill bottom nav, an onboarding with steps and a "Prijavi se" button, and analytics. Implemented as tokens + restyled primitives + CSS-only 3D (no WebGL). ADR 019, DESIGN_SYSTEM.md v2.

## Phases 3–7: reports, map, engagement, lifecycle, workspace, analytics, notifications (in progress)

Done and covered by integration tests (166 passing on 2026-11-30):

- Phase 3: uploads (sharp pipeline, EXIF/GPS stripped, WebP 400/800/1600, PENDING expiry and purge job), report create (idempotent), detail, edit/delete rules, feed with filters, sorts and keyset cursors, trigram search, similar reports, map points, own reports, geocoding adapters (Nominatim behind a 1 req/s queue and cache; never called from tests). Seed v2: 360 demo reports with replayed lifecycles, votes, comments, follows, feedback and notifications.
- Web: report wizard (6 steps, IndexedDB drafts, client compression, upload progress, "move the map" picker, similar reports, review, success), report detail (gallery, mini map, timeline), feed with URL filters, city home sections, my reports.
- Phase 4: map page with clustering, status filters and selection preview.
- Phase 5: votes (row lock), follow, save, threaded comments, official responses (staff of the city only), notifications for replies and official responses.
- Phase 6: status changes (expectedStatus, allowed transitions, reasons, duplicate targets, evidence images), triage, assignment, resolution feedback and reopen review; workspace overview, priority queue, reopen requests; institution directory and profiles with real stats (medians hidden below n = 5).
- Phase 7: public analytics (summary, time series, categories, areas, status mix) per ARCHITECTURE §10.3 in city time; notifications page with unread counter.

Not done yet: news and announcements (Phase 9), PWA/performance hardening (Phase 10), the full visual audit with Playwright captures (Phase 11), E2E suites, deployment configs (Phase 13). Map tiles in automated tests and the 2,000-marker performance spike are still to do.

## Phase 8: Moderation and Super Admin (done 2026-11-30)

- Flags for reports, comments, photos and users (one open flag per target per user, no flagging own content, "possible duplicate" with a candidate report), moderation queue with privacy complaints first, hide/restore for reports, comments and photos (reason required, author notified, open flags closed, audited), summary by reason.
- Super Admin: platform stats, user search, role changes (no self-change; sessions of the target revoked), suspend/unsuspend (sessions revoked, sign-in blocked), institution verification with password step-up, membership grant/revoke (sessions revoked), read-only audit viewer and CSV export (UTF-8 BOM, formula-injection safe).
- Web: flag dialog on reports and comments, `/moderacija`, `/admin` (overview, users, institutions and members, audit log), navigation entries for moderators and admins.
- Tests: 175 integration and 33 API unit tests passing (incl. T-MOD-01..03, T-AUTHZ-ADMIN-01..05, CSV injection).
- **Notes (Phase 8):** the last-Super-Admin guard (409 LAST_SUPER_ADMIN) is defence in depth; through the API an acting admin is always another active Super Admin. Not built yet from the Phase 8 list: city/unit/category CRUD screens (seeded data), GeoJSON boundary upload, failed-jobs viewer, institution self-management of profile and departments.

## Phase 9: Local news and official announcements (done 2026-11-30)

Scope follows owner decision Q4: only labelled demo news and official announcements. External feeds (RSS/Atom, World News API), the ingestion jobs, SSRF-guarded fetching and `/admin/news-sources` are **deferred**, not built.

- API: merged city feed `GET /news` (announcements + articles, newest first, keyset cursor over `(publishedAt, id)` so equal timestamps never skip items), `GET /news/sources`, institution announcements (public list, staff create/edit/publish/take down, workspace list with drafts). Display rules are enforced server-side: excerpt only with display mode **and** recorded permission, demo items link nowhere, reuse-prohibited sources stay out until permission is granted (the DB CHECKs `news_sources_excerpt_ck` and `news_sources_prohibited_ck` back this up). Publishing is audited.
- Seed: one demo source ("MojGrad.ba demo vijesti", `is_demo`), 40 fictional civic stories (no numbers, no real people), 5 announcements per city from the simulated coordinator and communal service. Validity windows use local wall-clock hours in Europe/Sarajevo so the text ("od 9 do 14 sati") matches the shown window. Re-running the seed refreshes demo dates; staff-written announcements are never touched.
- Web: `/:city/vijesti` (filter Sve / Obavještenja / Vijesti in the URL, type icon, phase pill U toku / Uskoro / Završeno, Simulacija/Demo badges, load more), "Službena obavještenja" strip on the city home (hidden when none are current), announcements on institution profiles, `/izvori-podataka` (map, geocoding, data and news sources, live source list), workspace tab "Obavještenja" with create/edit dialog (RHF + zod, Bosnian errors), publish and take-down with confirmation.
- Shared fixes found on the way: new `Segmented` control (radio group with arrow keys, 44 px targets; the older copies on other pages move to it in Phase 10); `ConfirmDialog` now stays open and shows an error toast when the action fails (it used to swallow errors); `formatDateTimeRange` (compact same-day windows) and Bosnian "sedmica" in relative time when the browser lacks bs data (it said Croatian "tjedna").
- Tests: 181 integration (6 new: T-NEWS-08..10, T-ANN-01..03), API unit 33, shared 97, web 23 (1 new: time-zone windows and "sedmica"). All passing on 2026-11-30; lint and typecheck clean.
- Browser check (built-in browser, 1024 and 390 px; the full 4-width audit stays in Phase 11): news page, home strip, institution profile, data sources page, and the staff editor end to end (draft → publish → take down, validation). Found and fixed: sr-only labels in the home strip widened the page by 408 px; keyboard focus dropped to `<body>` after publish/take-down.
- **Known gaps:** no map pin for announcements yet (the API accepts coordinates, the editor does not set them); announcements cannot be deleted, only taken down; dev servers sometimes exit on Windows (Vite 8's command lock refuses a second instance while an orphaned one is still running).
