# MojGrad.ba — Implementation Plan

Status: **approved** by the owner („uradi sav projekat"); Phases 0–13 are built (`PROGRESS.md`). Written 2026-11-29; approval was the gate for writing application code.

---

## 1. Strategy

1. **Vertical slices.** Each phase delivers working features end to end (DB → API → UI → tests → docs) that can be verified on their own (spec §39).
2. **P0 first, then P1, then P2** (spec §36). Nothing from a later tier starts while an earlier-tier feature is unstable. Unfinished features are **hidden**, never faked (spec §37).
3. **De-risk early.** Phase 0 proves the riskiest technical chain (Prisma 7 + ESM + bundling + Docker + native modules on Windows and Linux) before any feature work.
4. **Design system before screens.** Phase 1 builds the visual language once, so later phases assemble rather than improvise. That is the main defence against the generic look.
5. **Every phase ends with a checkpoint:** real test results, screenshots at the four widths for UI phases, known issues, and updated docs, presented to the owner (cadence per ARCHITECTURE Q6).
6. **Definition of Done** (`ACCEPTANCE_CRITERIA.md` §1) applies to every feature, not only at the end.

Relative size: **S** (≈ 1–2 focused sessions), **M** (3–5), **L** (6+). These are sizing guidance, not time promises.

---

## 2. Module dependency graph

```mermaid
flowchart LR
  F0[Phase 0<br/>Foundation] --> F1[Phase 1<br/>Design system + shell]
  F0 --> F2[Phase 2<br/>Schema, seed, auth]
  F1 --> F2
  F2 --> F3[Phase 3<br/>Reports core + media]
  F3 --> F4[Phase 4<br/>Map]
  F3 --> F5[Phase 5<br/>Engagement]
  F3 --> F6[Phase 6<br/>Lifecycle + workspace + institutions]
  F5 --> F6
  F6 --> GATE{{P0 gate}}
  F4 --> GATE
  GATE --> F7[Phase 7<br/>Notifications + analytics]
  GATE --> F8[Phase 8<br/>Moderation, audit, admin]
  GATE --> F9[Phase 9<br/>News + announcements]
  F7 --> F10[Phase 10<br/>PWA, performance, a11y]
  F8 --> F10
  F9 --> F10
  F10 --> F11[Phase 11<br/>Visual & usability audit]
  F11 --> F12[Phase 12<br/>P2 innovations]
  F11 --> F13[Phase 13<br/>Deploy, docs, presentation]
  F12 --> F13
```

---

## 3. Phases

### Phase 0: Foundation and technical spikes (M)

**Goal:** a reproducible monorepo that runs, tests and builds on Windows (dev) and Linux (CI and Docker), with every risky integration proven.

| Area | Deliverables |
|---|---|
| Repo | (After owner approval) move out of OneDrive, `git init`, `.gitignore`, `.editorconfig`, npm workspaces (`apps/api`, `apps/web`, `packages/shared`), `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `moduleResolution: bundler`), ESLint 9 flat config (typescript-eslint, react-hooks, jsx-a11y, import cycle rule, banned APIs), Prettier |
| Infra | `docker-compose.yml`: `postgres:17` (with an init script for roles and `pg_trgm`), Mailpit. `.env.example`. Root scripts: `dev`, `build`, `test`, `test:integration`, `test:e2e`, `lint`, `typecheck`, `db:migrate`, `db:seed`, `db:reset`, `openapi`. |
| API skeleton | Express 5 app factory, zod env config, pino + request ID, Problem Details error handler, `/api/health` + `/api/health/ready`, `defineRoute` + OpenAPI registry + Swagger UI, Prisma 7 (`prisma-client` generator, `prisma.config.ts`, `@prisma/adapter-pg`), one trivial model + migration |
| Web skeleton | Vite 8 + React 19 + TS, Tailwind 4 (`@tailwindcss/vite`), shadcn init with Radix, React Router 8 data mode, TanStack Query, i18next (bs), dev proxy `/api` → API |
| CI | GitHub Actions workflow skeleton (lint, typecheck, unit, integration with a postgres service, build). Pinned actions. |
| **Spikes** (each records a short result note in the ARCHITECTURE decision log) | S1: Prisma 7 generate/migrate/seed + ESM + `tsx` dev + **production bundle** (tsdown or esbuild) + Docker image (`node:24-bookworm-slim`, non-root) runs migrations and serves health. S2: `argon2` and `sharp` install and run on Windows and in the Linux image (fallback `@node-rs/argon2`). S3: Vite 8 + Tailwind 4 + shadcn (Radix) + `vite-plugin-pwa` production build. S4: react-leaflet 5 + react-leaflet-cluster with 2,000 synthetic markers on a throttled mobile profile (record FPS/jank). S5: PostgreSQL 17 vs 18 with Prisma 7.10.1 migrations (decide the version). |

**Verification:** `docker compose up -d` + `npm run dev` work from a clean clone. CI green. Health endpoints return 200/503 correctly (DB stopped → 503). Spike notes committed.
**Exit:** all spikes resolved with a recorded decision. No unknowns left in the build chain.

### Phase 1: Design system and application shell (M/L)

**Goal:** the visual identity implemented as tokens and components, plus navigable layouts for every route (no fake features).

| Area | Deliverables |
|---|---|
| Tokens | `styles/tokens.css` (`DESIGN_SYSTEM.md` §2–7), shadcn variable mapping, a contrast checker test over the token pairs |
| Fonts and icons | Fontsource Inter and Manrope (latin-ext and cyrillic subsets), Lucide config (stroke 1.75), the first custom category glyphs (all 11 drawn and reviewed at 16/24/40 px) |
| Primitives | Restyled Button, IconButton, Input, Textarea, Select, Checkbox, Radio, Switch, Tabs, SegmentedControl, Dialog, AlertDialog, Sheet, DropdownMenu, Popover, Tooltip, Toast, Avatar, Badge, Chip, Progress, Skeleton, Accordion, Table, Pagination |
| Signature components | AppHeader, BottomNav (arch notch), Sidebar, CitySwitcher (static data), StatusPill, CategoryGlyph, ReportCard variants (fixture props), SupportCapsule (visual), Timeline (fixture), KpiTile, EmptyState, ErrorState, PageHeader, DemoBanner, SimulationBadge, OfflineBanner, **BottomSheet** (custom, Motion + Radix primitives), ConfirmDialog |
| Layouts and routing | PublicShell, FocusedFlowLayout, AuthLayout, WorkspaceShell, AdminShell. The full route tree with lazy routes and guards (guards backed by a mocked session until Phase 2). 404 and 403 pages. |
| Dev gallery | `/dev/ui` (excluded from production builds) showing every component in every state, the main subject of visual QA in this phase |
| i18n | Resource structure, typed keys, plural rules, `Intl` formatters, the city grammar helper (unit-tested) |

**Verification:** component tests (StatusPill, BottomSheet keyboard, ConfirmDialog), contrast test, axe on `/dev/ui`, **visual QA gate #1** (gallery + shells at 390/768/1440/1920) against the rubric.
**Exit:** the owner approves the visual direction from screenshots. Route placeholders are never deployable outside dev (production build check).

### Phase 2: Schema, seed, authentication and accounts (L) [P0]

| Area | Deliverables |
|---|---|
| Data | Full P0 schema (users, sessions, auth_tokens, cities, administrative_units, institutions + jurisdictions/categories, departments, memberships, categories, reports, report_images, report_votes, report_comments, report_status_history, report_assignments, saved_reports, report_followers, resolution_feedback, audit_logs, geocode_cache). Raw SQL constraints and triggers (`DATABASE_DESIGN.md` §5). DB roles. Enum parity test. |
| Seed v1 | 11 cities (grammar forms, centres, bboxes verified against OSM by hand), units subset, 17 categories, simulated institutions and departments, demo users per role (test credentials in the seed README) |
| Auth | Register (mail on/off), verify, login, logout, session middleware (timeouts, sliding, privileged), Origin + CSRF guards, rate limiting and brute-force protection (Postgres store), forgot and reset (Mailpit), password policy, account enumeration defences |
| Accounts | `/users/me` profile, password change, sessions list and revoke, public profile + stats (reports, resolved), city preference |
| Audit | Audit writer and the first audited actions |
| Admin (minimal) | CLI `npm run admin:create` (bootstrap Super Admin, password from prompt) |
| Web | Login, register, verify, forgot, reset, session bootstrap, real guards, settings (profile, security/sessions), city selection, profile page (basic) |

**Tests:** T-AUTH-*, T-CSRF-*, T-SESSION-*, T-MASS (users), T-DB-01..10 (constraints that exist so far), authz matrix scaffolding with the completeness test. E2E `auth.spec`.
**Exit:** a real user can register, verify via Mailpit, sign in on mobile and desktop, manage sessions. All auth security tests green.

### Phase 3: Reports core: creation, media, detail, feed (L) [P0]

| Area | Deliverables |
|---|---|
| Media | Upload endpoint, sharp pipeline, LocalDiskStorage driver (S3 driver interface stubbed), PENDING lifecycle, orphan purge job (pg-boss introduced here) |
| Reports API | Create (idempotent), detail (by id and number), edit and delete rules, feed with filters, sorts (newest, most supported, nearby, recently resolved) and keyset cursors, trigram search with normalisation, similar-report query, follow and save, admin-unit suggestion |
| Geocoding | Nominatim adapter behind the `Geocoder` interface, global 1 rps queue, persistent cache, submit-only search, reverse lookup |
| Web | **Report wizard** (6 steps, IndexedDB drafts, client compression, upload progress, LocationPicker, similar reports, review, success animation), report detail page (gallery and lightbox, description, mini map, initial timeline, permissions-driven actions), community feed page with filters and URL state, city home (hero, pulse with real counts, latest, priorities, resolved, real data only), My reports, Saved, Resolved page |
| Seed v2 | ≈ 360 reports with replayed lifecycles, votes, comments, follows (deterministic). City cover photos only after the owner decides (Q5). Otherwise the designed placeholder. |

**Tests:** T-REP-*, T-REP-VAL-*, T-UPLOAD-*, T-GEO-*, wizard component tests, E2E `report-create` (mobile Chromium and WebKit), query-count tests for the feed.
**Visual gate #2:** wizard steps, detail, feed and home at the four widths.
**Exit:** reports can be created on a phone with photos and location and appear in the feed and detail pages with real data.

### Phase 4: Interactive map (M) [P0]

| Area | Deliverables |
|---|---|
| API | `/reports/map` bbox query (cap and truncation), staff variant later. Density grid endpoint stub reserved for P1/P2. |
| Web | Map page: desktop split view with a virtualised list and two-way sync; mobile full-bleed with the BottomSheet (peek/half/full) and MapPreview; clustering (react-leaflet-cluster); custom markers (category glyph, status fill and badge); filters (category, status, date, city) in the URL; locate me (permission on tap); reset view; nearby; list mode toggle; legend; keyboard support; attribution; lazy loading; local test tiles |
| Home | Lazy map preview |

**Tests:** bbox query integration (bounds, filters, cap), sync logic unit tests, E2E `map.spec` (desktop sync, mobile sheet via buttons, keyboard markers).
**Visual gate #3.**
**Exit:** smooth map on a throttled mobile profile with the full seed. Accessible list alternative verified.

### Phase 5: Engagement: votes, comments, follow, save (M) [P0]

| Area | Deliverables |
|---|---|
| API | Vote PUT/DELETE with a row lock and counter deltas; comments (create, edit, delete, one reply level, official flag with institution validation); counters maintained transactionally |
| Web | SupportCapsule with optimistic updates, rollback and the explainer; comment thread (replies, edit, delete, official response styling, safe linkify); follow and save toggles everywhere; sign-in prompts for guests |

**Tests:** T-VOTE-01..06 (including concurrency), T-XSS-*, comment authz, component tests (VoteControl rollback), E2E `engagement.spec`.
**Exit:** concurrency tests green 5× in CI. Optimistic UI rollback verified with network failure.

### Phase 6: Lifecycle, municipal workspace and institution profiles (L) [P0]: ends at the **P0 gate**

| Area | Deliverables |
|---|---|
| API | Status change (state machine, `expectedStatus`, reasons, evidence, duplicates, side effects), triage (severity, reclassify, unit, estimate), assignment (one active), resolution feedback and reopen review, workspace endpoints (context, overview, queue with priority score, operational map, reopen requests), institution public profile with real stats, membership management by Super Admin (API) |
| Web | WorkspaceShell; overview KPIs; queue DataTable (filters, sorts, pagination); quick-triage side sheet and full management page; confirm dialogs; evidence upload; before/after display; full timeline on report detail; resolution feedback UI; institution profile page; minimal admin screens for institutions and memberships |

**Tests:** lifecycle matrix (unit), T-LIFE-*, T-ASSIGN-*, T-AUTHZ-CITY-*, institution stats correctness, E2E `lifecycle.spec`, `authz.spec`.
**P0 gate (go/no-go with the owner):**
- [ ] Every P0 feature meets the DoD (`ACCEPTANCE_CRITERIA.md` §1)
- [ ] Demo scenario steps 1–12, 14, 15 and 17 pass in E2E (13 and 16 arrive in Phase 7)
- [ ] Full regression green. No open critical or high bugs.
- [ ] Visual gate #4 across all P0 pages at the four widths
- [ ] Security checklist items for P0 scope green (`SECURITY.md` §17)

### Phase 7: Notifications and analytics (L) [P1]

| Area | Deliverables |
|---|---|
| Notifications | Creation on lifecycle, official response, reply, assignment and moderation events (dedupe keys, preferences), list, unread count (polling), mark read, Aktivnosti page (Obavijesti and Praćeno tabs), bell popover |
| Analytics | KPI definitions implemented exactly (ARCHITECTURE §10.3): summary with deltas and N, time series in city time, categories, areas, density grid, methodology endpoint, cache with lifecycle invalidation; public analytics page (KpiTiles, Recharts line/bar/donut, density map, table toggles, insufficient-data states); workspace analytics (aging, workload, overdue, awaiting first response, progress) and CSV export (formula-injection safe); priority explanation UI |

**Tests:** T-ANL-01..10 with hand-computed fixtures, notification trigger tests, E2E `notifications.spec`, `analytics.spec`, and the **complete demo-scenario spec (all 17 steps)**.
**Exit:** the full presentation scenario passes in E2E. The analytics numbers match the hand-computed fixtures.

### Phase 8: Moderation, audit viewer, super admin, legal pages (M) [P1]

| Area | Deliverables |
|---|---|
| Moderation | Flags (all target types, PRIVACY priority), queue, hide/restore, quarantine, author notification, "possible duplicate" handoff to staff |
| Admin | Cities, units (GeoJSON upload validation), categories, institutions (verification, with step-up re-auth), users (search, role change with guards, suspend), system stats, failed jobs, read-only audit viewer + CSV |
| Institution self-management | Institution admin edits the profile and departments, and (optionally, P1) manages members |
| Legal | Privacy policy, terms of use and data sources pages, drafted with real content, marked "potrebna pravna provjera" |

**Tests:** T-AUTHZ-ADMIN-*, role-escalation and last-admin tests, audit immutability (T-DB-06), moderation flow tests.
**Exit:** admin and moderation flows complete with audit coverage for every action in `SECURITY.md` §11.3.

### Phase 9: Local news and official announcements (M) [P1]

| Area | Deliverables |
|---|---|
| Providers | `NewsProvider` interface; RSS/Atom adapter (fast-xml-parser, per-source parser options: Serbian-locale dates, relative links, date-in-description); SSRF-guarded HTTP client; conditional GET; dedupe; health and backoff; pg-boss schedules; optional World News API adapter (off by default) |
| Sources | Verified feeds seeded **inactive** with their permission status. Activation follows the owner's decision on Q4. Tuzla stays blocked (`reuse_prohibited`). Labelled demo items. |
| Announcements | Institution staff publish official announcements; they appear in news and on profiles |
| Web | News page (merged, filters, stale notice), home news section, `/izvori-podataka` with source health and attribution |

**Tests:** T-NEWS-01..07, T-SSRF-01..04, parser unit tests with real feed samples saved as fixtures (only the minimal excerpts needed for the parser tests), E2E `news.spec`.
**Exit:** news failure never affects other pages. Every displayed item obeys its source's display mode.

### Phase 10: PWA, performance and accessibility hardening (M) [P1]

| Area | Deliverables |
|---|---|
| PWA | Manifest, icons (including maskable), service worker (shell precache, offline fallback, public-only runtime caching, no tile or authenticated caching), install prompt UX, offline banner, offline-draft labelling verified |
| Performance | Route chunk audit against the budgets, image `srcset` and priority hints, font preloading, query-plan review on ×10 and 100k datasets, Lighthouse CI baselines → `docs/PERFORMANCE.md` |
| Accessibility | Full axe pass, keyboard-only paths, screen-reader checklist (NVDA, VoiceOver, TalkBack), 200/400% zoom, reduced motion |

**Exit:** measured results recorded honestly. Remaining gaps listed with causes.

### Phase 11: Visual and usability audit + polish (M) [owner's audit request]

Run the complete protocol in `TESTING.md` §8: capture **every major page at 390, 768, 1440 and 1920 px**, review against the 16-point rubric and the usability heuristics, log findings in `docs/VISUAL_AUDIT.md`, fix iteratively, re-capture, and verify with automated browser tests (overflow, targets, console, axe, text scan). Report limitations that could not be verified (e.g. real-device Safari, specific screen readers).
**Exit:** no open "generic / unfinished / AI-looking" findings of high severity. Before/after evidence committed.

### Phase 12: P2 innovations (ordered backlog, each optional and independently shippable)

1. **Citizen initiatives + volunteer participation** (list, detail, create, support, participate, updates, endorsement label)
2. **City Health Index** (methodology page, sufficiency rules, change explanation)
3. **Advanced geographic heatmaps** (leaflet.heat layer or density-grid choropleth with a time slider)
4. **E-mail notifications** (preferences, digest option, unsubscribe link)
5. **Web Push** (VAPID, permission UX, supported browsers only)
6. **English localisation** (+ groundwork for hr / sr-Latn / sr-Cyrl)
7. **Transparency exports** (public CSV/JSON open-data endpoints with documentation and rate limits)
8. Optional: share previews (Open Graph meta injection for report pages), recognitions ("priznanja") on profiles, dark mode, TOTP MFA for staff

Each P2 item gets its own mini-plan, acceptance criteria and checkpoint before starting.

#### Phase 12 mini-plans (written 2026-12-06, approved by the owner the same day with the defaults for Q12–Q15)

The owner picked three items (ARCHITECTURE §16 Q11). Order: initiatives first (the largest; badges build on it), then the heat map, then badges. Each ships on its own with tests, a visual capture of its pages, docs and a local commit, and none starts before the owner approves its plan. No new dependency is planned.

**12.1 Initiatives and volunteering (L).** Spec §17, J15, AC-INIT-01/02.

- *Already there:* the tables and enums from the first migration (`citizen_initiatives`, `initiative_images`, `initiative_supports`, `initiative_participants`, `initiative_updates`, `InitiativeCategory`, `InitiativeStatus`, the `INITIATIVE_UPDATED` notification type, flags on initiatives), the endpoint list (API_DESIGN §5.17) and the routes (ARCHITECTURE §8.2). No new table is expected.
- *API:* an `initiatives` module: list (city, status, category, cursor), detail, create (verified e-mail, rate-limited, photos through the existing upload pipeline), organiser edits and status changes (OPEN → SCHEDULED → COMPLETED or CANCELLED), support and participation with row locks and counter deltas like votes (plus the nightly reconciliation), organiser updates (an important one notifies supporters and participants once), endorsement by staff of an institution in that city or a Super Admin, flags through the existing moderation queue. Authorization-matrix rows and OpenAPI for every route.
- *Web:* `/:city/inicijative` (list with filters), `/inicijative/:id` (organiser, date, place with a map preview, photos, goal, counts, „Podržavam" and „Prijavi učešće", updates, „Nije službeno odobreno" or the endorsement badge), `/inicijative/nova` (a form reusing the wizard's photo and location parts; address search on submit only), the home „Inicijative" section and pulse tile, the profile count „Podržane inicijative" (G-29), the notification type and its setting.
- *Privacy:* participants are public as a count only; the organiser sees their display names, never e-mails.
- *Demo seed:* 2–4 initiatives per larger city, labelled as demo and „Nije službeno odobreno", one with a simulated endorsement (DATABASE_DESIGN, seed).
- *Tests:* T-INIT-01… (validation and the verified-e-mail rule, idempotent support and participation under concurrency, organiser-only edits and updates, one notification per important update, endorsement only by staff of that city, hidden initiatives leave every list, the profile count), `e2e/initiatives.spec.ts` (create → another person supports and signs up → update → notification), visual capture and axe for the three pages.
- *Not in scope:* messages between participants, calendar export, initiatives as markers on the main map, attendance confirmation.
- **Status: built 2026-12-06.** Differences from this plan, on purpose or for lack of a base to build on:
  - The join button says „Učestvujem", not „Prijavi učešće": „Prijavi" already means reporting a problem and signing in (DESIGN_SYSTEM §1.3).
  - Starting an initiative lives at `/:citySlug/inicijative/nova`, with the city in the URL like the list. Editing is `/inicijative/:id/uredi`.
  - Endorsement is `PUT/DELETE /initiatives/:id/endorsement`, not under `/admin`. An endorsement given by one institution can be changed or withdrawn only by that institution or a Super Admin.
  - Initiative photos upload through `POST /initiatives/images`, the same pipeline as report photos.
  - No pulse tile: since visual direction v2 the city home has one KPI (active reports), and the multi-tile pulse endpoint was never built. The home page instead gets an „Inicijative građana" section with up to three active initiatives. When there are none it shows a short empty state with the link, because on phones the bottom nav has no room for initiatives and this section is the way in (VISUAL_AUDIT VA-30).
  - No notification setting: the app has no per-type notification settings yet.
  - No nightly counter reconciliation: no reconciliation job exists for any counter (ARCHITECTURE §7.4). Counters are maintained in the same transaction under a row lock, and T-INIT-04 checks this under concurrency.

**12.2 Problem heat map (M).** Spec §11 („Opcionalni heatmap prikaz"), AC-MAP-10, ARCHITECTURE §10.3.

- *API:* `GET /analytics/density` with the map's filters (city, category, status, period). It counts visible, non-duplicate reports per grid cell of about 300 m (`floor(lat / cell)` grouping, PostGIS-ready per §12) and returns cell bounds and counts; the number of cells is capped and the result cached like the other analytics.
- *Web:* a „Markeri / Toplotna mapa" switch on the map page draws the cells as rectangles in one sequential hue (light to dark) with a numeric legend of the class breaks. No leaflet.heat: blurred blobs have no readable scale, and AC-MAP-10 asks for numbers. The text alternative is a table of the busiest cells with their report count, main category and the administrative unit most of their reports belong to (no reverse geocoding, so Nominatim is not touched). A smaller version goes into „Grad u brojkama".
- *Tests:* T-HEAT-01… (counts equal a direct DB count on a fixture, hidden and duplicate reports excluded, filters, the cell cap), an e2e check that the layer, legend and table appear and agree, visual capture with the local test tiles, axe.
- **Status: built 2026-12-06.** Differences from this plan:
  - The endpoint is `GET /analytics/cities/{citySlug}/density`, scoped by city in the path like the other public analytics.
  - The cell size is fixed (about 300 m, no parameter). The longitude step uses the city centre's latitude, so cells are close to square everywhere in one city.
  - At most 2000 cells come back, busiest first, the same cap as the map's markers. The totals are counted before the cap, and the page says when cells are left out.
  - On the map page the heat map counts all reports to date (`range=all`), like the markers, which have no period filter either. The analytics card uses the selected period and says so.
  - The „smaller version" in „Grad u brojkama" is a ranked list of up to five cells with at least 2 reports each, with a link to the heat map, not a small map. The analytics route never loads Leaflet, and one report is not a concentration.
  - Each cell also carries its most common address text (already public on report cards). Many cells share one municipality name, and the name alone did not tell them apart.
  - A cell where no category repeats says „različite kategorije" instead of naming one category with count 1.

**12.3 Badges and recognition (S–M).** Spec §8: unobtrusive recognition of constructive contribution, never for volume alone.

- *Rules from DB facts only* (no points, no leaderboard): „Prvi korak" (the first report the service accepted: VERIFIED or later), „Riješeno uz tvoju pomoć" at 1, 5 and 20 of your reports resolved, „Pouzdan izvor" (at least 5 reports, at most 1 in 5 rejected or marked duplicate), „Provjerivač" (resolution feedback on 3 resolved reports), and after 12.1 „Organizator" (organised a completed initiative). Rejected, duplicate and hidden reports never count. A volunteer badge would need attendance confirmation, which 12.1 does not build (Q14).
- *How:* computed on read with one SQL query per profile and a short cache; no new table and no notifications in this version. Shown on the public profile (only while it is public) and on your own profile, each with an icon, a label and „Kako se dobija".
- *Tests:* T-REC-01… for every threshold and exclusion, the privacy rule and the profile UI.
- **Status: built 2026-12-06.** Rules in ARCHITECTURE §10.4. Differences from this plan:
  - No cache. The facts are one query per profile that uses the index on the report's author (0.28 ms execution on the demo data, `EXPLAIN ANALYZE` on 2026-12-06), and an HTTP cache would keep a profile visible after its owner makes it private. The public profile is sent `private, no-cache` instead, so a browser revalidates it on every view.
  - The own list comes from a new route, `GET /users/me/recognitions`, because the public profile answers 404 while the profile is private. The public profile carries `recognitions`, and its three stats now come from the same query.
  - Anonymous reports neither earn nor cost a recognition. Only reports under the person's name count, so both profiles show the same list and a recognition never hints at an anonymous report.
  - „Pouzdan izvor" compares refused reports with all reviewed ones (accepted + refused); reports still waiting for review count for neither. A refused report counts even when hidden, so hiding one never improves the share.
  - „Provjerivač" counts feedback the service accepted: a confirmation at once, a "not resolved" when staff uphold it. Declined and pending ones do not count, and each report counts once.
  - Level 1 of „Riješeno uz tvoju pomoć" has no mark; levels 5 and 20 show „5+" and „20+".
  - The own profile also has a disclosure „Sva priznanja i kako se dobijaju" with all five rules, so the ones not earned yet are explained without a progress checklist.
  - Not built: links from author names to public profiles. A public profile is reached from the owner's „Pogledaj javni profil" or by its address; the author reference carries no visibility flag, so such links could lead to „Profil nije dostupan".

Open questions for these plans are Q12–Q15 in ARCHITECTURE §16; the defaults apply if the owner approves without answering them.

### Phase 13: Deployment, documentation, presentation readiness (M)

| Area | Deliverables |
|---|---|
| Deployment | Production Dockerfiles (multi-stage), `docker-compose.prod.yml` (Caddy, API, optional Postgres), Caddyfile with CSP and headers, S3 storage driver, migration step with the migrator role, backup job + restore drill, deploy workflow (manual approval) |
| Docs | README (setup, env, migrations, seed, tests, troubleshooting on Windows), `OPERATIONS.md` (backup/restore, rotation, incidents), final architecture/ERD/use-case/lifecycle/auth diagrams, performance results, known limitations, future improvements (spec §35) |
| Presentation | Demo-scenario rehearsal script, a reset-demo command (re-seed + fixed accounts), a backup plan for presenting offline (local stack) |

- **Status: built 2026-12-06, not deployed yet** (going live needs the owner's Neon, Render and Brevo accounts and a push; `OPERATIONS.md` §1). Q7 changed the target from a VPS to free hosting, so the deployment differs from the row above (ADR 024):
  - One Docker image on Render's free plan serves the web app, `/api` and `/media` from one Node process with the CSP and headers (`core/http/web-app.ts`), instead of Caddy and `docker-compose.prod.yml`.
  - Photos are stored in Postgres (`STORAGE_DRIVER=database`, table `media_objects`) because the free plan has no disk. No S3 driver.
  - Mail goes through Brevo's HTTPS API (`MAIL_DRIVER=brevo`), because the free plan blocks SMTP ports.
  - The migration step runs at container start as the database owner and also provisions the runtime role on Neon (`scripts/prepare-production.ts`): the free plan has no pre-deploy command.
  - Backups: a manual dump plus Neon's point-in-time restore, not a scheduled job. The restore drill ran on a local Postgres 17 copy (`OPERATIONS.md` §6.3).
  - Deploy gate: Render deploys a `main` commit only after its GitHub checks pass, including the new CI `docker` job (build, smoke test, runtime-role and restart checks). Pushing to `main` needs the owner's OK, which is the manual approval.
  - Docs: README, `OPERATIONS.md`, `PRESENTATION.md`, ARCHITECTURE §6.2, ADR 024 and §17 (known limitations, future improvements). Presentation: `PRESENTATION.md` and `npm run demo:reset`.
  - Not done: the first real deploy and the manual rehearsal on the presentation machine. The image was built and smoke-tested locally on 2026-12-06 (`TESTING.md` §4.3e).

---

## 4. Requirement → phase traceability

| Spec § | Phase |
|---|---|
| 8 Auth & profile | 2 (core), 7 (notifications settings), 12 (recognitions) |
| 4 Cities & units | 2 (seed), 8 (admin UI) |
| A Institutions | 2 (schema/seed), 6 (profiles, memberships), 8 (self-management), 9 (announcements) |
| 9 Reporting | 3 |
| 10 Lifecycle | 6 |
| 11 Map | 4 (heatmap 12) |
| 12 Voting & priority | 5 (votes), 6 (priority in queue), 7 (explanations) |
| 13 Feed | 3 |
| 14 Comments | 5 |
| 15 Analytics | 3 (pulse), 7 (full), 12 (Health Index) |
| 16 News | 9 |
| 17 Initiatives | 12 |
| 18 Notifications | 7 (e-mail/push 12) |
| 19 Workspace | 6, 7 |
| 20 Super admin | 2 (bootstrap), 6 (memberships), 8 (full) |
| 21–25 UI/UX, mobile, homepage, pages, motion | 1, then every UI phase, audit in 11 |
| 26 Database | 2, then incremental migrations |
| 27 API | every phase (OpenAPI generated) |
| 28 Security | 0–2 foundations, every phase, checklist in 13 |
| 29 Performance | 10 (measured), budgets from 1 |
| 30 PWA | 10 |
| 31 Accessibility & localisation | 1 (foundations), every phase, 10 (hardening), 12 (en) |
| 32 Testing | every phase |
| 33 Observability | 0 (logging, health), 8 (admin stats), 13 (alerts, backups) |
| 34 Demo data | 2–3 (seed v1/v2), 9 (demo news), 12 (initiatives) |
| 35 Documentation | every phase, final pass 13 |
| 38 Presentation | E2E from 6/7, rehearsal 13 |

---

## 5. Working agreements

- **Branching:** `main` is protected and always releasable. A branch per slice (`feat/reports-wizard`), squash merges, conventional commit messages. Pushing and opening PRs happen only when the owner asks.
- **PR checklist:** DoD items, tests added, docs updated (`docs/*`, OpenAPI regenerated), screenshots for UI changes, no secrets, migration reviewed.
- **Docs are part of the change.** A behaviour change without a doc update is incomplete. `CLAUDE.md` is updated whenever a convention changes.
- **Dependencies:** a new dependency needs a one-line justification in the PR and a version/peer check. Prefer the platform (`Intl`, `fetch`, CSS) first.
- **Honesty:** test results, measurements and limitations are reported exactly as observed.

---

## 6. Owner decisions needed before Phase 0

See `ARCHITECTURE.md` §16 (Q1–Q7). The decisions that **block Phase 0** are Q1 (move out of OneDrive and `git init`) and approval of this plan. Q2–Q4 influence Phases 2–9 and can be answered at those checkpoints.
