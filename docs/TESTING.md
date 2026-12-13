# MojGrad.ba — Testing & Quality Strategy

Status: **approved** and built (written 2026-11-29, kept current with the code). Tools (versions verified in `ARCHITECTURE.md` §5.4): Vitest 5, Supertest 7, React Testing Library 16, MSW 3, Playwright 1.65, axe-core/playwright 4.14, Lighthouse CI 0.16.

---

## 1. Principles

1. **Test behaviour and risk, not lines.** Every test protects a business or security requirement. Coverage is reported, never chased (spec §32).
2. **Real database for anything touching SQL.** Constraints, locks, transactions and analytics are tested against PostgreSQL 17, never mocks.
3. **Deterministic by default.** Seeded PRNG, injected clock, fixed time zone, no third-party network.
4. **One assertion story per test.** Names read as requirements: `rejects a second vote from the same user (T-VOTE-01)`.
5. **No real external services in automated tests.** News, geocoding and tiles use local mock servers or local assets. OSM and Nominatim policies forbid automated use anyway.
6. **Results are reported, never invented.** Performance and accessibility numbers go into docs with their environment details.

---

## 2. Test pyramid

| Layer | Scope | Tooling | Runs |
|---|---|---|---|
| Unit | Pure logic: lifecycle table, policies, priority score, KPI math helpers, search normalisation, city grammar, formatters, cursor codec | Vitest | Every commit (seconds) |
| Integration (API) | HTTP → service → DB: endpoints, validation, authz matrix, constraints, concurrency, jobs, providers against mock servers | Vitest + Supertest + PostgreSQL | Every PR (~3–5 min) |
| Component (web) | Components and feature widgets with mocked network | Vitest + RTL + MSW + jsdom | Every PR |
| End-to-end | Critical journeys in real browsers against built apps and a seeded DB | Playwright (Chromium desktop, Chromium mobile, WebKit mobile) | Every PR (smoke) / main (full) |
| Accessibility | axe scans plus keyboard-only paths in E2E. Manual screen-reader passes per phase. | @axe-core/playwright + checklist | PR (scans) / phase gates (manual) |
| Visual QA | Screenshots of every major page at 390/768/1440/1920, rubric review, selected regression snapshots | Playwright | Phase gates + main |
| Performance | Lighthouse CI (lab), API load smoke, `EXPLAIN ANALYZE` | lhci, autocannon | main / phase gates |
| Security | Authz, CSRF, upload, SSRF and abuse tests (integration); dependency audit; secret scan | Vitest, npm audit, gitleaks | Every PR |

---

## 3. Environments and test data

| Item | Approach |
|---|---|
| Databases | `mojgrad_test` for integration: migrated once per run, then each test file runs inside a **transaction that is rolled back**. Tests that need commits (concurrency, jobs) use **truncate-and-reseed** in an isolated schema. `mojgrad_e2e` is seeded deterministically before E2E. |
| Factories | `test/factories/*.ts` (e.g. `createCitizen()`, `createReport({ status })`) build valid rows through the same repositories, so the defaults satisfy constraints. Factories are typed and composable, and replace static fixtures. |
| Seed for E2E and screenshots | The demo seed with a fixed PRNG seed (`DATABASE_DESIGN.md` §13) and a fixed reference "now" |
| Clock | `core/time` injectable clock for the API. Playwright `page.clock` for the UI (stable relative times in screenshots). |
| Time zone | `TZ=UTC` for processes. Bucketing assertions use explicit `Europe/Sarajevo`, including DST transition fixtures. |
| External services | Mock news server (node:http) with scripted responses. Mock geocoder. Fake WAQI servers for air quality (`test/air-quality.int.test.ts`, `e2e/support/fake-waqi.mjs`). Local blank tiles (`apps/web/public/test-tiles`). **Mailpit** container in CI for e-mail flows (its REST API retrieves verification and reset links, so the app needs no test-only endpoints). |
| Network isolation | E2E contexts route-block every non-localhost request, so an accidental third-party call fails the test |
| Secrets | Tests use generated values only. No real keys in CI for automated tests. |

---

## 4. Backend tests

### 4.1 Unit

| Subject | Examples |
|---|---|
| `lifecycle.ts` | **Exhaustive 9 × 9 matrix**: every `(from, to)` pair asserts allowed or denied. Reason-required rules. Duplicate preconditions. |
| `policies.ts` | Every policy × actor archetype (guest, citizen, author, staff same city, staff other city, institution admin, moderator, super admin) × resource state |
| Priority score | Band dominance property: for random modifiers, `CRITICAL` with 0 votes always outranks `HIGH` with maximum modifiers. Log scaling values. |
| KPI helpers | Resolution rate with rejected and duplicate exclusion. Median for even and odd N. Insufficient-N flags. |
| `normalizeForSearch` | Cyrillic ↔ Latin, `đ→dj`, diacritics, punctuation |
| City grammar | Hero and locative strings for all 11 cities match `DESIGN_SYSTEM.md` §1.4 |
| Cursor codec | Round trip; tampered cursors are rejected |
| Heat map grid and legend (`packages/shared/src/density.test.ts`, Phase 12.2) | T-HEAT-01 the grid is about 300 m in both directions at Sarajevo's latitude (and square at the equator); T-HEAT-02 legend classes: empty and invalid counts, the Sarajevo seed (1, 2, 3, 4–11), a long tail (1, 2, 3, 4–5, 6–30; with 3 classes 1, 2–3, 4–30), a 300-run property test (contiguous classes, at most 5, ending at the maximum, every count in exactly one class, equal counts never split), class lookup at the boundaries, and the evenly spread shades for 1–5 classes |
| Recognitions (`packages/shared/src/recognitions.test.ts`, `lifecycle.test.ts`, Phase 12.3) | T-REC-01 every threshold at its boundary: „Prvi korak" (1 accepted; refused ones never count), the resolved levels (0, 1, 4, 5, 19, 20, 75 → none, 1, 1, 5, 5, 20, 20), „Pouzdan izvor" (4 or 5 accepted, 1 of 6, 2 of 7, exactly 1 in 5, and volume alone never adds up), „Provjerivač" (2 or 3 reports), „Organizator" (0 or 1), the display order and the level only on the resolved recognition; the lifecycle test splits the statuses into accepted, refused and awaiting review with no overlap |
| News parsing | RSS 2.0 / Atom samples, **Serbian-locale pubDate** („Сун, 29 Нов 2026"), relative links, date-in-description extraction, entity decoding, HTML stripping |

### 4.2 Integration (Supertest + PostgreSQL)

Each endpoint group has: happy path, schema validation (400), unauthenticated (401), unauthorised (403/404), the main business errors, response-schema conformance (zod parse of the body), and a **fixed query count** check for list endpoints (N+1 guard).

### 4.3 Authorization matrix (table-driven)

- **The matrix (T-AUTHZ-MATRIX-01).** `apps/api/test/authz/matrix.ts` holds one row per **route**: the access level it must have and a probe request. `matrix.int.test.ts` sends the probe as each of the **actor archetypes**: guest, unverified, citizen, suspended, officer, moderator, Super Admin and (since Phase 14.4) a field worker, who passes the signed-in and verified levels and the new `worker` level, but never `staff`, and (since Phase 14.5) a city leader, who passes the signed-in and verified levels and the `overview` level (named `leadership` until Phase 15.2, when the city's staff got it too), but never `staff`. That makes 127 routes × 9 = 1143 generated tests (1151 in the file with the completeness and verified-e-mail tests, 2026-12-13).
  - Actors the access level refuses must get the route-level refusal: 401 `UNAUTHENTICATED`, or 403 with `ACCOUNT_SUSPENDED`, `EMAIL_NOT_VERIFIED` or `FORBIDDEN`. The others get the probe's outcome.
  - Probes change nothing. Each is one of: a body with an unknown field (400, from the strict schemas), ids that name nothing (404), required query parameters left out (400), or a read.
- **The completeness test (T-AUTHZ-MATRIX-02)** compares the route registry (`buildRoutes`, from `defineRoute`) with the matrix. It fails CI when a route has no row, a row has no route, or a route's declared `auth` differs from its row. Checked by hand: opening `GET /admin/stats` to signed-in users failed four cells and the completeness test.
- **Verified e-mail (T-AUTHZ-MATRIX-03).** Comment, flag, vote and resolution feedback refuse an unverified account (403 `EMAIL_NOT_VERIFIED`), although their routes only ask for a signed-in user. Nothing is written, and the same requests work for a verified citizen.
- **Cross-city suite (T-AUTHZ-CITY-01..06).** A Tuzla officer gets 403, and nothing changes, for:
  - every staff action on a visible Sarajevo report: status, triage, assignment, reopen review and official response;
  - a Sarajevo institution's announcements;
  - a Sarajevo initiative's endorsement.

  The same requests work for Sarajevo staff. Hidden Sarajevo reports and initiatives answer 404, also to a staff action, so their existence is not revealed. The Sarajevo workspace queues answer 403, since the city itself is public.

**Status (2026-12-06):** built, 764 tests, all passing. Ownership rules (the author, the organiser, own comments) stay in the module suites. Rows of `docs/API_DESIGN.md` §4.1 that have no route are not in the matrix; they are listed under that table.

### 4.3a Google sign-in (`test/google-auth.int.test.ts`, `src/modules/auth/google-oidc.test.ts`)

A local fake stands in for Google's token endpoint (`test/helpers/fake-google.ts`, PKCE checked like Google does). T-OAUTH-01 start (redirect parameters, scoped handshake cookie, 404 and `/meta` flag when not configured); 02 callback without the matching handshake, and cancelled consent; 03 new person: nickname step, passwordless verified account, identity row, audit, single-use pending sign-up; 04 the same e-mail as a password account links to it; 05 returning user and `next` handling (foreign targets ignored); 06 unverified Google e-mail and suspended account; 07 passwordless account rules (generic password sign-in error, no password change, deletion by typed word removes the identity); 11 such an account sets a password through the reset e-mail, as Settings tells it to, and Google keeps working. Unit: T-OAUTH-08 nickname suggestion; 09 ID-token checks (issuer, audience, nonce, expiry, unverified e-mail); 10 handshake round trip and same-site `next`.

### 4.3b Citizen initiatives (`test/initiatives.int.test.ts`, Phase 12.1)

T-INIT-01 a verified citizen starts an initiative, a start time makes it SCHEDULED, audited; 01b unverified users, places outside the city and past start times are refused; 02 lists split active and past, filter by category, page by cursor, skip hidden initiatives and other cities; 03 support and sign-up are idempotent and the counters follow, the organiser, unverified users and closed initiatives are refused; 04 concurrent support never loses an increment (row lock, §4.5); 05 participants are a count for everyone and display names (never e-mails) for the organiser; 06 status rules (a start time is needed to schedule, final states stay final, `expectedStatus` guards, organiser only); 07 a status change and an important update notify supporters and participants once, a normal update and the organiser do not; 08 endorsement by staff of the city for their own institution, other cities, citizens and foreign institutions refused, another institution's endorsement can be changed or withdrawn only by that institution or a Super Admin, withdrawing is refused to citizens and other cities' staff even when there is nothing to withdraw, audited; 09 photos upload as PENDING and only their uploader can attach them; 10 a moderator-hidden initiative leaves the list, stays readable for its organiser and notifies them; 11 the public profile counts supported visible initiatives (G-29). Rate limits persist per test file (memory store), so tests that are not about creation insert their initiatives directly.

### 4.3c Problem heat map (`test/density.int.test.ts`, Phase 12.2)

A fixture city at Sarajevo's coordinates with three hand-placed cells (A: two potholes and a verified lighting report, plus a HIDDEN, a DELETED and a DUPLICATE report that must not count; C: two resolved lighting reports; B: one report 60 days old) and one report in another city at A's coordinates. T-HEAT-03 `range=all` counts 6 reports in 3 cells, busiest first, each count equal to a direct DB count inside the returned bounds, cells about 300 m wide, with the most common category, unit and address (blank addresses ignored, whitespace trimmed); T-HEAT-04 the status filter (one and several values), the category filter by slug and by id, an unknown category (empty), the default 30-day period and a custom period; T-HEAT-05 2001 cells return the busiest 2000 with `truncated`, while `cellCount` and `total` still cover all of them; T-HEAT-06 unknown city 404, a bad range, custom without dates, `from` after `to`, a bad status and an unknown key 400, and the public cache header.

### 4.3d Recognitions (`test/recognitions.int.test.ts`, Phase 12.3)

Facts inserted straight into the database, the list read through the public profile. T-REC-02 „Prvi korak" ignores submitted, under review, rejected, duplicate, hidden and anonymous reports and counts a reopened one; „Riješeno uz tvoju pomoć" ignores hidden, anonymous and reopened reports and steps through levels 1, 5 and 20 at the exact counts; „Pouzdan izvor" ignores hidden accepted reports, counts a hidden duplicate against the share and ignores anonymous rejections; „Provjerivač" counts accepted feedback on different visible reports only (a later cycle on the same report counts once; declined, pending and hidden-report feedback do not count); „Organizator" ignores open, scheduled, cancelled and hidden initiatives. T-REC-03 your own list (`GET /users/me/recognitions`, `private, no-store`) equals the public one and stays available after the profile is made private, when the public profile answers 404 at once; the public profile is sent `private, no-cache`; own recognitions need a session; only keys and the level leave the server. The AC-PROF-02 test in `test/account.int.test.ts` also asserts the recognitions of its fixture.

### 4.3e Hosting and production start (Phase 13)

| ID | Where | What it protects |
|---|---|---|
| T-DEPLOY-01 | `packages/shared/src/web-security.test.ts` (unit) | The web app's CSP allows map images only from the configured tile host (`{s}` subdomains become `*.`, a bad host throws), forbids inline scripts, eval, framing and third-party connections, and adds HSTS and `upgrade-insecure-requests` only over https |
| T-DEPLOY-02 | `test/hosting.int.test.ts` | The API serving a built web app: client-side routes get `index.html` with the web headers and `no-cache`; hashed assets are immutable for a year, the service worker is revalidated; a missing file with an extension is a plain 404, dotfiles are not served; `/api` and `/media` keep the API's own CSP |
| T-DEPLOY-03 | `src/core/db/runtime-role.test.ts` (unit) | The runtime role's connection string keeps the owner's host, database and options, carries only the runtime role's credentials (a base64 password with `+`, `/`, `=` survives), and asks `pg` for full certificate verification |
| T-DEPLOY-04 | `src/core/db/migration-status.test.ts` (unit) | The start step skips the Prisma CLI only when `prisma migrate deploy` would apply nothing: every migration of the build applied and none failed. A failed migration still reaches the CLI (P3009 stops the start), a migration marked rolled back is pending again, and migrations the database has but the build does not (a rollback) leave nothing to do, as the CLI 7.10.1 behaves |
| T-STORE-01..02 | `test/hosting.int.test.ts` | Media in Postgres: an upload becomes one row per variant, served with immutable headers and an ETag (304); deleting an image removes its variants by prefix, the purge job clears expired uploads, unsafe keys are refused and `_` in a prefix is literal |
| T-MAIL-04..07 | `src/core/mail/templates.test.ts` (unit) | The designed e-mails (Phase 14.1): every interpolation escaped in text and links; link expiry and change times in the city's time zone, across both daylight-saving changes and the turn of the year, with „u 14:35" kept on one line; Gmail-safe markup in all four (no SVG, script, `<style>`, classes or positioning; sized images with alt text; under 102 kB; the links in the plain-text part); the logo as one inline PNG (`cid:`), sent by SMTP as an inline attachment and dropped by the Brevo driver |
| T-MAIL-02..03 | `src/core/mail/mailer.test.ts` (unit, local fake Brevo server) | The Brevo HTTPS driver sends one e-mail with the verified sender and the key in a header, checks the key at startup through the account endpoint without sending mail, reports Brevo's refusal by status, code and message without the key, and refuses to start without a key or with a plain-http API in production |
| T-ABUSE-05 | `src/core/security/rate-limit.test.ts` (unit) | `RATE_LIMIT_IP_FACTOR` raises only the limits keyed by network address (including the sign-in failure ceiling per address); limits per account and per e-mail stay |
| T-ABUSE-06 | `test/rate-limit-store.int.test.ts` | The Postgres rate-limit table is created once at startup, also when several processes start together, and the limiters work at once (the earlier per-limiter creation raced and crashed the API on a restored database) |

**E2E under the production CSP.** `vite preview` sends the same headers as the hosted app, and the auto fixture `cspViolations` (`e2e/support/test.ts`) fails any test in which the browser reports a Content Security Policy violation.

**Container.** The CI job `docker` builds the image and runs it against a fresh Postgres 17 with a Neon-like owner role; `scripts/docker-smoke.sh` checks the web app, its headers, the API and the demo data, then the job checks the connected roles, the API's environment and a restart (`ARCHITECTURE.md` §14). It runs on GitHub's runner after the job "Lint, typecheck, unit" passes. It first passed there on 2026-12-06 (`b1fc329`); the push before did not reach it, because that job failed (`PROGRESS.md` Phase 13).

**Checked by hand on 2026-12-06** (local machine, Windows, Docker Desktop 4.92), each time against a throwaway Postgres 17 container (for the bundles and the image with a non-superuser owner role, as on Neon):

- **The production bundles** (`dist/prepare.mjs`, `dist/server.mjs`) before the image existed: first start (role created, 4 migrations, demo seed, 7 s), smoke script green, only `mojgrad_app` connected, second start idempotent (3 s). Also the backup and restore drill (`OPERATIONS.md` §6) and `npm run demo:reset` with its three refusals.
- **The Docker image**, built from the pinned base image (first build 308 s, 943 MB), run through the steps of the CI `docker` job. The CI job uses `--network host`; here the two containers shared a Docker network instead. Smoke script green on the first and the second start; only `mojgrad_app` connected; no owner credentials in the server's environment (the server is PID 1); the app runs as `node` (uid 1000) and cannot write its own files; no web source maps, test tile or `.env` file in the image; SIGTERM handled (a restart takes 1 to 3 s); Docker's health check reports healthy. First start 11 s, second start 1.5 s.
- **The same with Render's free plan imitated** (`--memory 512m --memory-swap 512m --cpus 0.1`): everything above passed. First start 134 s, second start 32 s (156 s before the start step skipped idle work: the Prisma CLI alone took most of it). Memory at rest 120 MiB; peak during the first start 193 MB (cgroup, page cache included). The sharp steps of the upload pipeline on a synthetic 12-megapixel JPEG: 0.4 s without the limits, 5 to 9 s with them.
- **`prisma migrate deploy` 7.10.1**, the behaviour T-DEPLOY-04 copies: a migration that the database has and the image does not, and a changed checksum, both give "No pending migrations to apply" (exit 0); an unfinished migration gives P3009 (exit 1).
- **The CI steps on Linux from a clean checkout**, after the first push turned CI red on GitHub: a `git archive` of the commit in `node:24-bookworm-slim`, Postgres 17 set up by the same roles script as the CI `integration` job, the CI environment variables. On `0f0a37f`, npm ci, Prisma generate, lint, typecheck, unit, OpenAPI (no drift), integration (224 in 18 files), build and `npm audit --omit=dev --audit-level=high` (0 vulnerabilities) all passed.
- **The image built from `git archive`**, as Render builds it (a build from the working folder also takes files that git ignores): smoke script green on the first start (7.8 s) and after a restart (1.4 s, the log shows the skipped demo seed), only `mojgrad_app` connected, health check healthy.

Not verified: anything that needs the real Render, Neon or Brevo accounts (`OPERATIONS.md` §1 lists the checks after the first deploy).

### 4.3f City air quality (Phase 14.2)

Every test runs against a local fake WAQI that answers in the shapes of the real API (checked 2026-12-11), never against WAQI.

| ID | Where | What it protects |
|---|---|---|
| T-AIR-01 | `packages/shared/src/air-quality.test.ts` (unit) | The category boundaries 0, 50/51, 100/101, 150/151, 200/201, 300/301 and above (fractions count as rounded; negative and NaN refused); one contiguous band per category, in order |
| T-AIR-02..03 | `src/modules/air-quality/waqi.test.ts` (unit) | Reading a station: the index, the pollutants without weather, missing pollutants and `"-"`, the time from `iso` or `s` + `tz` (never `v`), attributions with http(s) links only; only stations inside the box, once each; WAQI's errors sent with HTTP 200 (invalid key, over quota, unknown station) |
| T-AIR-04 | `test/air-quality.int.test.ts` | Off without a token: `/meta` says so, the endpoint answers `off`, WAQI is never asked |
| T-AIR-05 | same | The answer: categories, pollutants, the stale flag, attributions, stations sorted by name, the token nowhere in it |
| T-AIR-06 | same | One request per city at a time (concurrent pages share it), none while the cache is younger than 30 minutes |
| T-AIR-07 | same | WAQI's errors: a 5-minute pause, a recent cache kept, one older than 3 hours never served |
| T-AIR-08 | same | No archive: a station that leaves the box is deleted; a box without stations answers `no_station` |
| T-AIR-09 | same | A slow WAQI: the page answers within its wait limit; the job refreshes every active city, skips one refreshed in the last 30 minutes and counts failures |
| T-AIR-10..11 | `apps/web/src/features/air-quality/air-quality.test.ts` (unit) | The home card's value is the highest current index (old readings and stations without one left out); the scale marker sits inside its own category's segment |

### 4.3g The split Bosnian catalogue (PERFORMANCE §1)

| ID | Where | What it protects |
|---|---|---|
| T-I18N-01 | `apps/web/src/i18n/areas.test.ts` (unit) | Every source file that uses an area's keys (`"wizard.…"`, `"workspace.…"` …) imports that area's module itself, so its strings are loaded before it renders, whichever page loads first |
| T-I18N-02 | same | Each area module adds exactly its own namespace to i18next, and the core catalogue does not carry it |

### 4.3h The city notice board (Phase 14.3)

| ID | Where | What it protects |
|---|---|---|
| T-BOARD-01 | `packages/shared/src/board.test.ts` (unit) | The window is closed: starting or ending exactly now is in force, 1 ms outside it is upcoming or ended; only a start or only an end; no dates; a whole city day of 11 December in Sarajevo time (UTC+1) |
| T-BOARD-02 | `test/board.int.test.ts` | Each announcement lands in the group `boardGroup()` names (the SQL mirrors the shared rule), each group in its own order; a minute later the edges move; the archive keeps 30 days and at most 20 |
| T-BOARD-03 | same | Drafts, a publication scheduled later, withdrawn items, an inactive institution, another city's and long-ended items never appear; the institution list sorts the Bosnian way; an empty city; 404 for an unknown city |
| T-BOARD-04 | same | Type and institution filters, alone and together, narrow every group; the institution list ignores them; a foreign institution gives nothing; an unknown type or parameter is a 400 |
| T-BOARD-05 | same | The fields the labels need (`isDemo`, the institution's verification, the type) and the one-minute shared cache |

### 4.3i Field work (Phase 14.4)

| ID | Where | What it protects |
|---|---|---|
| T-WORK-01 | `packages/shared/src/work-tasks.test.ts` (unit) | A report takes field work exactly in the statuses from which it can be resolved; „start the work" only where the lifecycle allows the step; who may submit (OPEN, RETURNED) and review (SUBMITTED); overdue only while active |
| T-WORK-02 | `test/work.int.test.ts` | Only an admin of the institution invites (an officer, another institution's admin and a worker get 403); the e-mail carries a one-time link; a re-invitation replaces the open one; audit |
| T-WORK-03 | same | Accepting needs the invited address, verified; works once; the worker's session stays standard and lists the membership apart from staff ones; refuses an unverified account, a current member and an expired link |
| T-WORK-04 | same | A worker cannot change a status, triage, assign or answer officially, and uploads only completion photos; an officer who is also a worker elsewhere sees only the staff membership in the workspace and gains no city |
| T-WORK-05 | same | Only officers of the assigned institution give tasks, for a report that can take work, without an active task, to one of their workers; reports that cannot take work yet are refused; „start the work" moves the report to IN_PROGRESS in the same step |
| T-WORK-06 | same | A worker sees only their own tasks (another worker gets 404) and sends only their own completion photos: another person's upload, a photo of another kind and a fourth photo are refused; submitted photos stop expiring until the review |
| T-WORK-07 | same | Two concurrent approvals: exactly one wins; the report is resolved once with the note and the worker's photos as evidence, without the worker's name; a stale `expectedStatus` is refused and the task keeps waiting |
| T-WORK-08 | same | The return loop: back with a note, a new submission replaces the photos (the left-out one is released), then the approval; notifications at every step |
| T-WORK-09 | same | Removing a worker ends their access at once, cancels their active tasks and tells the officer who gave them |
| T-WORK-10 | same | Resolving or rejecting the report without the task, or reassigning it, cancels the task and tells the worker |
| T-WORK-11 | same | Another institution's officer, another city's admin and another institution's worker never see or act on the task |

The authorization matrix (§4.3) has a row for each of the 15 routes.

### 4.3j Dashboards (Phase 14.5, `test/dashboards.int.test.ts`)

| ID | Where | What it protects |
|---|---|---|
| T-DASH-01 | `test/dashboards.int.test.ts` | The command centre's new blocks equal direct SQL on a fixture: the actor's institutions (open, overdue, by status; a report moved to another institution counts there), field work by state and per worker („čeka pregled" first; null for a city without workers or tasks), and the citizens' answers of the last 90 days (comments without authors) |
| T-DASH-02 | same | The queue's `overdue` filter and the command-centre map follow the same definitions and stay inside the actor's institutions and cities: another city, a worker and an unknown city are refused; an officer of two institutions sees both |
| T-DASH-03 | same | Every number of the leadership overview equals a direct count through another code path (Prisma, not the overview's SQL), city-wide and for one municipality: KPIs, medians with N, reopen rate, satisfaction, institutions, areas, categories, the trend and endorsed initiatives (hidden ones left out) |
| T-DASH-04 | same | Only leadership and staff of the city (staff since Phase 15.2, „Uvid") and a Super Admin read the overview; leaders and officers of another city and workers get 403; a city-wide institution's officer opens on the whole city; a unit outside the city or below a municipality is not found; a leader has no staff authority (workspace and official response refused) |
| T-DASH-05 | same | A municipal leader opens on their municipality and may switch to the whole city or another municipality; city leadership and Super Admins open on the whole city |
| T-DASH-06 | same | Only a Super Admin grants LEADERSHIP, only in a city administration, municipality or district government, never with a department; the grant is audited; the leader's session lists it apart and stays standard |

The authorization matrix (§4.3) has a `leader` archetype: every staff route refuses it, and a row for each new route (`GET /workspace/map`, `GET /leadership/cities/{citySlug}/overview`).

### 4.3k Web Push (Phase 14.6, ADR 028)

No test reaches a real push service. Integration tests post to a mock push service on 127.0.0.1 (a random port, admitted through `PUSH_TEST_ENDPOINT_HOSTS`) and decrypt what it received with the browser's side of RFC 8291 (`test/helpers/push.ts`). The developer's own VAPID keys are dropped (`test/env.ts`); each file makes its own.

| ID | Where | What it protects |
|---|---|---|
| T-PUSH-01 | `src/modules/push/web-push.test.ts` | The encryption reproduces RFC 8291 Appendix A byte for byte; a fresh key and salt per message, which the receiver decrypts; an off-curve or short key, a short secret and an oversized message are refused |
| T-PUSH-02 | same | The VAPID JWT verifies with the public key, for the push service's origin, 12 hours, with the subject; a mismatched or malformed key pair is refused |
| T-PUSH-03 | `src/modules/push/endpoint-policy.test.ts` | The allowlist: the four services' hosts over https:443 only; look-alike hosts, other ports, plain http, credentials, fragments and private addresses refused; test hosts by exact `host:port` |
| T-PUSH-04 | `test/push.int.test.ts` | Subscribing: the config gives the public key; endpoints off the list (metadata address, look-alike host, `localhost` for an allowed IP) and invalid keys are refused before any request; unknown keys are 400; the row is the caller's, bound to the session, with the device label; `thisDevice` by hash |
| T-PUSH-05 | same | A browser belongs to the last person who subscribed with it; nobody removes another person's device; at most ten devices, the oldest goes |
| T-PUSH-06 | same | The kinds: Q21's defaults until changed, all four required, saved for the person; `available` offers work only with a membership and air only while air quality is on |
| T-PUSH-07 | same | A status change reaches the author's device encrypted (decrypted in the test), with TTL, aes128gcm, urgency and an opaque topic, signed with VAPID for the push service's origin; the staff member who changed it gets nothing although they follow the report; each outbox row is sent once |
| T-PUSH-08 | same | A kind turned off, and kinds outside Q21 (replies, initiatives), push nothing; the in-app notifications stay |
| T-PUSH-09 | same | Field work pushes to the worker (new task, `/zadaci/{id}`) and to staff (work to review); an approval pushes nothing |
| T-PUSH-10 | same | 404 or 410 deletes the subscription; another failure is counted |
| T-PUSH-11 | same | A notification older than the TTL is dropped, not sent late |
| T-PUSH-12 | same | A published announcement reaches people in its city who turned announcements on; never its author, a draft, another city or a second time after republishing; seeded demo notices never push |
| T-PUSH-13 | same | The air alert: only for 151 or more, from a reading of the last three hours, to those who asked, once per city and local day |
| T-PUSH-14 | same | The morning summary of overdue reports: staff only, weekdays from 07:00 city time, once a day, with the queue link; week-old marks are cleared |
| T-PUSH-15 | same | The test push goes to this device only, with high urgency; a device the push service forgot is `gone` and removed; another person's device is not found |
| T-PUSH-16 | same | Signing out, „Odjavi" for one device, signing out everywhere else and deleting the account delete the subscriptions they should; a new staff role keeps them |
| T-PUSH-17 | same | Without VAPID keys push is off: the config says so, subscribing is 404, and the outbox only clears its flags |
| T-PUSH-WEB-01 | `apps/web/src/features/push/push-device.test.ts` | The settings explain Home Screen installation in a Safari tab on iPhone and https on a plain-http address; the endpoint hash matches the API's |

The authorization matrix (§4.3) has a row for each of the six `/push` routes.
### 4.3l Each role in its own interface (Phase 15.1, ADR 029)

| ID | Where | What it protects |
|---|---|---|
| T-ROLE-01 | `test/roles.int.test.ts` | An officer, a field worker and a leader each get 403 `INSTITUTION_ACCOUNT` for a new report, both votes, a citizen comment, resolution feedback and a flag, and nothing is written |
| T-ROLE-02 | same | The same three cannot start, support or join an initiative |
| T-ROLE-03 | same | Following and saving stay allowed for an institution's account |
| T-ROLE-04 | same | Official answers: the city's staff post one; a field worker or a leader gets 403 `FORBIDDEN` |
| T-ROLE-05 | same | The report's `permissions` say the same: staff `canAnswerOfficially` but not `canVote`, `canComment`, `canFlag` or `canGiveFeedback`; a citizen the other way round |
| T-ROLE-06 | same | A revoked membership gives the person back a citizen's account |
| T-ROLE-07 | `apps/web/src/features/cities/home-path.test.ts` | Home is the workspace for staff (also when they lead), the city overview for leadership, the tasks for workers, the city for citizens |
| T-ROLE-08 | same | After sign-in an institution's account keeps `?next=` only inside its own areas; a citizen's `?next=` is kept |

The authorization matrix (§4.3) expects `INSTITUTION_ACCOUNT` for the officer, worker and leader archetypes on `DELETE /reports/{reportId}/vote`, the one citizen row whose probe reaches the rule before a 400 or 404.

### 4.3m A municipality's area (Phase 15.2, ARCHITECTURE §10.6)

| ID | Where | What it protects |
|---|---|---|
| T-AREA-01 | `test/areas.int.test.ts` | The workspace context names the area by its top units („Centar", not its local communities); an officer of a city-wide institution, or of a municipality and a city-wide institution together, has no area |
| T-AREA-02 | same | The queue's `area=mine` keeps the reports of the area's units (a local community included) and those assigned to the institution elsewhere, never another municipality's, an unplaced one or a hidden one; it holds together with `status` and with the search's own OR; without an area it is the whole city |
| T-AREA-03 | same | The command centre's `area` equals a direct count: total, open, overdue, resolved, and the count per status in lifecycle order; null without an area |
| T-AREA-04 | same | The map's `area=mine` shows the area's open reports; without it, the institution's assigned ones, as before |
| T-AREA-05 | same | „Uvid": the overview opens a municipality's staff on their municipality (scoped by unit), `scope=city` on the whole city; staff of a city-wide institution (alone or with a municipality) open on the whole city |

The authorization matrix gives the overview route the level `overview`: leadership, staff (the `officer` archetype) and Super Admins pass; workers, moderators and citizens get 403.

### 4.3n Worker accounts made by the municipality (Phase 15.3, ADR 030)

| ID | Where | What it protects |
|---|---|---|
| T-WACC-01 | `test/worker-accounts.int.test.ts` | The admin's `201` carries the temporary password once (`no-store`, the `k7mp-x3qa-9vtr` shape); the database keeps only an Argon2id hash; the account is unverified, has no terms yet, awaits its first sign-in for 7 days, and has a `WORKER` membership; the audit metadata holds no password and nothing is e-mailed; open invitations to the address are withdrawn; the admin's list shows the address and the password's state, an officer's does not |
| T-WACC-02 | same | Only the institution's admin makes accounts (officers, other institutions' admins and citizens get 403); an address with an account gets 409 `EMAIL_TAKEN`, a reserved name and unknown fields 400; two racing requests for one address make one account |
| T-WACC-03 | same | Signed in with the temporary password, the session says `mustChangePassword: true`, and every route but the session, sign-out and the first-password step answers 403 `PASSWORD_CHANGE_REQUIRED`; „Zaboravljena lozinka" sends no reset link to such an account |
| T-WACC-04 | same | The first password refuses a weak one, the temporary one and missing terms; then it records the terms, ends the account's other sessions, keeps this one, and the account works like any worker's (the temporary password no longer signs in) |
| T-WACC-05 | same | After 7 days the sign-in (only with the right password) and the first-password step answer 403 `TEMPORARY_PASSWORD_EXPIRED`, also for a remembered session; the admin's list says it expired |
| T-WACC-06 | same | A new temporary password replaces the old one and ends the account's sessions; only the admin of the institution that made the account may give one, only before the worker's own password, and never for an invited account |
| T-WACC-07 | same | Removing a worker who never signed in anonymises the account, so the address is free again; an account in use keeps its person, only the membership ends |
| T-WACC-08 | same | `users_temporary_password_ck` and `users_terms_ck` refuse a temporary password without its expiry, missing terms outside the first sign-in and half-recorded terms |
| T-WACC-09 | `apps/web/src/features/cities/home-path.test.ts` | An account that must still choose its password starts on `/prva-prijava`, whatever `?next=` says, and is an ordinary worker's afterwards |

The authorization matrix (§4.3) has a `firstSignIn` archetype: a field worker's account its institution made, before its first password. Every route refuses it with 403 `PASSWORD_CHANGE_REQUIRED` except those marked `beforeFirstPassword` (rows and routes must agree; the completeness test checks it), and the public ones. New rows: `POST /auth/first-password`, `POST /institutions/{slug}/worker-accounts`, `POST /institutions/{slug}/workers/{membershipId}/temporary-password`.

### 4.4 Database constraint tests

Direct SQL through the app role, asserting the DB rejects what the app should never send:

| ID | Constraint |
|---|---|
| T-DB-01 | Duplicate `(report_id, user_id)` vote → unique violation |
| T-DB-02 | Vote value `2` → check violation |
| T-DB-03 | Two active assignments for one report → partial unique violation |
| T-DB-04 | `status='DUPLICATE'` without `duplicate_of_id` (and vice versa) → check violation |
| T-DB-05 | `content_flags` with two targets → exclusive-arc check violation |
| T-DB-06 | UPDATE/DELETE on `audit_logs` and `report_status_history` → exception (trigger) **and** permission denied for the app role |
| T-DB-07 | DELETE on `reports` as the app role → permission denied |
| T-DB-08 | Upper-case e-mail insert → check violation |
| T-DB-09 | Second open flag by the same reporter on the same target → unique violation (NULLS NOT DISTINCT) |
| T-DB-10 | Latitude 91 → check violation |

### 4.5 Concurrency tests

| ID | Scenario | Expected |
|---|---|---|
| T-VOTE-02 | 50 different users `PUT +1` in parallel on one report | `upvote_count = 50`, equal to `COUNT(*)` in `report_votes` |
| T-VOTE-03 | One user fires 20 parallel `PUT` (alternating ±1) | Exactly one vote row. Counters equal the table aggregate. No 500s. |
| T-VOTE-06 | 30 users × random up/down/remove sequences in parallel | Counters equal the aggregates after all settle |
| T-LIFE-09 | Two officers `PATCH status` with the same `expectedStatus` | One `200`, one `409 REPORT_STATUS_CONFLICT`. Exactly one new history row. |
| T-ASSIGN-03 | Two parallel `PUT assignment` | One active assignment. One `200`, one `409 ASSIGNMENT_CONFLICT`. |
| T-REP-07 | Same `clientSubmissionId` posted 5× in parallel | One report. Responses: one `201`, the others `200` with the same id. |
| T-INIT-04 | 8 users `PUT support` on one initiative in parallel | All `200`; `support_count = 8`, equal to `COUNT(*)` in `initiative_supports` (row lock plus delta). Participation follows the same lock-and-delta pattern and is not load-tested separately. |

Parallelism uses `Promise.all` over independent Supertest agents with separate sessions and the pool sized above the request count. Each test repeats 5× in CI to catch intermittent races.

### 4.6 External dependency tests

| ID | Scenario | Expected |
|---|---|---|
| T-NEWS-01 | Source returns 500 | Job records a failure, `consecutive_failures++`, backoff scheduled. `/news` still serves the cached items. |
| T-NEWS-02 | Source never responds | Aborted at 15 s (fake timers). Same handling as above. |
| T-NEWS-03 | Malformed XML | Failure recorded with a sanitised error. No partial garbage rows. |
| T-NEWS-04 | Body > 2 MB | Aborted, recorded |
| T-NEWS-05 | All sources down | `/cities/:slug/news` returns 200 with cached items and `stale: true`. Home page renders. |
| T-NEWS-06 | Duplicate items across fetches and sources | Deduplicated by URL hash |
| T-NEWS-07 | `304 Not Modified` with ETag | No writes, `last_success_at` updated |
| T-NEWS-08 | Feed for a city | Announcements and articles merged newest first; `type=official\|news` filters; unknown city 404 |
| T-NEWS-09 | Display rules | Excerpt only with display mode + recorded permission (also a DB CHECK); demo `url` is null; reuse-prohibited without grant, inactive, hidden, future and other-city items never appear |
| T-NEWS-10 | Paging through equal timestamps | Keyset cursor `(publishedAt, id)` returns every item exactly once in order; a forged cursor gives 400 |
| T-ANN-01 | Announcement visibility | Drafts, hidden items, inactive institutions and items ended over 14 days ago are not public (feed and institution profile) |
| T-ANN-02 | Who may write | Anonymous 401; citizen, staff of another institution and a Super Admin without membership 403; another institution's item via my path 404; unknown keys 400 |
| T-ANN-03 | Draft → publish → take down | Draft only in the workspace list of its institution; publish sets `publishedAt` and writes one audit row; take-down hides it; inverted window 400 |

T-NEWS-01..07 and T-SSRF-* belong to external feed ingestion, which is deferred by owner decision Q4 (no external feeds). T-NEWS-08..10 and T-ANN-01..03 are in `apps/api/test/news.int.test.ts`.
| T-SSRF-01..04 | Feed URL resolving to `127.0.0.1`, `169.254.169.254`, `10.0.0.5`, or redirecting to a private IP | Blocked before connect. (The mock server's localhost address is allow-listed **only** under `NODE_ENV=test` via an explicit setting. A separate test proves that localhost is blocked without it.) |
| T-GEO-01..03 | Geocoder 500, slow, or over the 1 rps budget | `503 GEOCODER_UNAVAILABLE` / `GEOCODER_BUSY`. The cache hit path needs no outbound call. |
| T-MAIL-01 | SMTP failure on registration | User created. The job retries. Response unchanged (no enumeration leak). |
| T-MAIL-02..03 | Brevo HTTPS API driver against a local fake (§4.3e) | One e-mail per call with the verified sender; startup key check without sending; refusals reported without the key |
| T-MAIL-04..07 | The designed e-mails (14.1) | Escaped values; local times across daylight-saving changes; Gmail-safe markup under 102 kB; the inline logo (`cid:`) through SMTP, none through Brevo |
| T-AIR-03, 07, 09 | WAQI errors sent with HTTP 200, WAQI down or slow (§4.3f) | Logged by code, never with the token; a 5-minute pause; a recent cache served, one older than 3 hours never; pages answer within 8 s |

### 4.7 Upload tests

| ID | Input | Expected |
|---|---|---|
| T-UPLOAD-01 | Valid JPEG with EXIF GPS and orientation 6 | `201`. Stored variants have **no EXIF/GPS** (asserted with `sharp().metadata()`) and are correctly rotated. |
| T-UPLOAD-02 | Text file named `.jpg`, `image/jpeg` | `415` |
| T-UPLOAD-03 | SVG (even with `image/png` declared) | `415` |
| T-UPLOAD-04 | 11 MB file | `413` |
| T-UPLOAD-05 | Pixel bomb (tiny PNG, 30 000 × 30 000) | `422 IMAGE_DIMENSIONS_EXCEEDED`, memory stays bounded |
| T-UPLOAD-06 | Truncated JPEG | `415` |
| T-UPLOAD-07 | JPEG with an appended HTML/JS payload | `201`. Re-encoded output contains none of the trailing bytes. |
| T-UPLOAD-08 | Attach another user's or an expired PENDING image | `422 PENDING_IMAGE_INVALID` |

### 4.8 Analytics correctness

A hand-built fixture city (about 40 reports with explicit timestamps, statuses, resolutions, rejections, duplicates and a reopen, plus events across the late-March DST change) with **expected values computed by hand in the test file**: daily buckets, resolution rate, average and median resolution hours, top categories, areas, and the previous-period delta. Additional tests: insufficient-N responses, the HIDDEN/DELETED exclusion, and cache invalidation after a status change (the summary reflects it immediately; spec §38 step 16).

---

## 5. Frontend tests

### 5.1 Component and widget tests (RTL + MSW)

| Subject | What is asserted |
|---|---|
| VoteControl | Optimistic update; **rollback and toast on a 500**; `aria-pressed`; live-region text; disabled reasons (guest, author, closed) |
| StatusPill | Every status renders an icon + Bosnian label. Accessible name includes the status. |
| ReportWizard | Cannot advance without the required fields; step-level errors; draft saved and restored (fake IndexedDB); submit disabled while uploads are pending; Problem field errors mapped onto inputs; idempotency key reused on retry |
| ImageUploader | Compression called; per-file errors (format, size); retry; remove; cover selection |
| LocationPicker | Permission granted, denied and unavailable paths; out-of-coverage message; search runs **only on submit** (no request while typing) |
| Comments | Official badge and institution identity; `<script>`/`<img onerror>` payloads render as inert text; edit and delete own only |
| FilterBar | URL ⇄ state sync; chip removal; reset |
| BottomSheet | Buttons change snap points (non-drag alternative); Esc collapses; focus management in the modal variant |
| KpiTile / ChartCard | Delta text and arrow (not colour only); insufficient-data state; table toggle renders the same data |
| StatusDonut (`features/analytics/StatusDonut.test.ts`) | T-ANL-DONUT-01 each status group's sector matches its share, empty groups are skipped, 2° gaps; T-ANL-DONUT-02 a single group is a full ring, no data draws nothing (the donut is hand-drawn SVG, not a chart library) |
| Toast queue (`lib/toast.test.ts`) | T-TOAST-01 a toast raised before the lazily loaded Toaster has mounted is shown once it has, in order; later toasts go straight to it |
| Guards | Guest → sign-in prompt; citizen → access denied on staff routes |
| Navigation (`layouts/nav.test.tsx`) | T-NAV-01 while no city is chosen, no city item is the current page; T-NAV-02 only a known city in the URL drives the nav (a one-segment 404 URL does not; the URL is trusted while the city list loads) |
| i18n | `bs` plural forms for counts 1, 2, 5, 11, 21, 22, 25; date and number formats |

### 5.2 Rules

Query by role and label (`getByRole`, `getByLabelText`), never by class names. No snapshot tests of DOM trees, only of accessible names where useful.

---

## 6. End-to-end (Playwright)

### 6.1 Projects

| Project | Device | Purpose |
|---|---|---|
| `desktop-chromium` | 1440 × 900 | Workspace, admin, desktop layouts |
| `mobile-chromium` | Pixel 7 profile | Citizen mobile flows |
| `mobile-webkit` | iPhone 15 profile | Safari quirks (file input, sticky footer, safe areas) |

Setup: build web and API, migrate and seed `mojgrad_e2e`, start Mailpit and the mock news/geocoder servers, block third-party hosts. Authentication states are prepared once per role (`storageState`). Every test runs under the production CSP and fails on a reported violation (§4.3e).

### 6.2 Specs

| Spec | Covers |
|---|---|
| `auth.spec.ts` (built) | T-AUTH-E2E-01 register → Mailpit link → verified, signed in on the chosen city; 02 invalid credentials and the throttling message (throwaway address); 03 forgot/reset via Mailpit, old password refused; 04 logout. Desktop only (registration limit). |
| `report-create.spec.ts` (built, mobile) | **Mobile report creation flow** (spec §32): T-WIZ-E2E-01 category → photo (`setInputFiles`, generated JPEG) → location from granted geolocation → details → similar → review → success → published detail with the photo; 02 denied geolocation is explained and dragging the map still sets the place; 03 draft restore after reload. Offline draft labelling is `wizard-offline.spec.ts`. |
| `map.spec.ts` (built, for what exists) | T-MAP-E2E-01 status and category filters in the URL with the live count, kept on reload, attribution visible; 02 a marker opens its preview by pointer and by keyboard; T-HEAT-E2E-01 (Phase 12.2) the „Prijave po području" switch puts `prikaz=podrucja` in the URL (the old `prikaz=toplotna` still opens it), draws one cell per API cell with the API total as the count, the legend ends at the busiest cell, the table lists the busiest cells with the API's counts and areas, „Prikaži polje 1 na mapi" selects that cell (detail line, one outline) and closing clears it, the status filter changes the total to the API's, the mode survives a reload, and „Markeri" removes the cells; 02 „Mjesta s najviše prijava" on analytics lists the period's cells with at least 2 reports in the API's order and links to the heat map (desktop only). Not built in the product, so not tested: desktop list ↔ marker sync, the snap-point sheet, the viewport in the URL; the 2,000-point truncation message is not reachable with seed data. |
| `engagement.spec.ts` (built, mobile) | T-VOTE-E2E-01 vote, change, remove, persisted; 02 **rollback when the request is aborted** (`route.abort`) with the error toast; T-COMMENT-E2E-01 comment, reply, edit, delete; T-FOLLOW-E2E-01 follow and save persist |
| `lifecycle.spec.ts` (built) | T-LC-E2E-01 409 conflict across two tabs: message, then the sheet shows the current state; 02 citizen „Nije riješeno" feedback → reopen queue → accepted → REOPENED with the note public. The verify → assign → in progress → evidence → resolve path is `demo-scenario.spec.ts`. |
| `authz.spec.ts` (built) | T-AUTHZ-E2E-01 citizen visiting `/radni-prostor`, `/admin` and `/moderacija` sees access denied; 02 a Tuzla officer gets no „Otvori u radnom prostoru" on a Sarajevo report (Sarajevo staff do), the Tuzla queue does not list it, and a direct API call returns 403 |
| `notifications.spec.ts` (built) | T-NOTIF-E2E-01 status change → bell count +1 → open → report → marked read, count back |
| `analytics.spec.ts` (built) | T-AN-E2E-01 period in the URL; 02 table toggle; 03 insufficient-data state (Trebinje, 7 days); 04 „Riješeno" +1 right after a resolution |
| `news.spec.ts` (built, adapted to Q4; on the notice board since Phase 14.3) | No external feeds (owner decision Q4), so no mock source and no stale state. T-NEWS-E2E-01 announcements on the board carry „Simulacija", the news in the „Vijesti" tab carry „Demo", and the tab is in the URL; 02 an announcement published in the workspace reaches the board („Ostala obavještenja", it has no dates) and the institution profile, and disappears when taken down |
| `dashboards.spec.ts` (built, Phase 14.5) | T-DASH-E2E-01 (desktop) the command centre's figures for the staff member's institution equal the API's; a status chip opens the queue with that filter and its count, the „Kasni" tile the queue with „Samo kasne" on and the city's overdue count. T-DASH-E2E-02 (phone) the map waits behind „Prikaži na mapi", Leaflet loads only on opening, focus stays on the toggle. T-DASH-E2E-03 (desktop) a leader is sent from `/radni-prostor` to the city overview, whose figures equal the API's for the whole city and for Centar (kept in the URL); every institution is listed by name; the municipal leader opens on Centar and can switch to the whole city. T-DASH-E2E-04 a leader asking for a staff page lands on the overview with no staff tabs; staff of a city-wide institution open it as „Uvid" on the whole city (Phase 15.2). T-AREA-E2E-01 (desktop, Phase 15.2) a municipality's officer sees „Moje područje" with the API's figures; „Ukupno" opens the queue on the area with every status and the same total; the queue opens on the area with the area's open count, and „Cijeli grad" gives the city's; „Uvid" opens on Centar. |
| `field-work.spec.ts` (built, Phase 14.4, mobile at 390 px; T-WACC-E2E-01 since Phase 15.3) | T-WACC-E2E-01: an address with an account is refused and handed over to „Pošalji pozivnicu" (filled in, focus on „Pošalji poziv") → the admin makes an account in „Dodaj radnika" and reads the temporary password from the dialog → the worker signs in with it on a phone and lands on „Izaberi svoju lozinku" (also when opening `/zadaci`; the API answers 403 `PASSWORD_CHANGE_REQUIRED`), axe finds no serious or critical issue there → a mismatch and missing terms show together → the worker's own password and the terms → „Moji zadaci" → the temporary password no longer signs in, and the admin's row no longer waits. T-WORK-E2E-01 the whole flow: the institution admin invites a new address on „Terenski rad" („Dodaj radnika" → „Pošalji pozivnicu") → the invitee registers, opens the Mailpit links (verification, then the invitation) and accepts → empty „Moji zadaci" → an officer gives the task in the report sheet's „Teren" tab → the worker adds a generated photo from the gallery input and sends it → the officer returns it with a note → the worker sees the note, sends a new photo with a note → the officer approves with a public note → the report is resolved with one photo as evidence, the page never shows the worker's name, and the task is listed as „Odobren". The directions link is checked by its address, never opened. |
| `roles.spec.ts` (built, Phase 15.4, desktop and phone) | T-ROLE-E2E-01 after a sign-in without `?next=` each account lands on its own home: the citizen on the city („Prijavi problem"), the municipality's staff on „Moje područje", a city-wide institution's staff on the command centre („Prijave moje institucije"), the field worker on „Moji zadaci", city leadership on „Pregled grada"; T-ROLE-E2E-02 an institution's account sees `/sarajevo` with the viewer bar („Nazad u radni prostor", which leads back) and without „Prijavi problem", and `/prijavi`, `/profil` and `/moje-prijave` send it to `/radni-prostor`; T-ROLE-E2E-03 the field worker's bar leads to „Moji zadaci", where `/prijavi` sends it too |
| `board.spec.ts` (built, Phase 14.3) | On the seeded demo announcements. T-BOARD-E2E-01 the groups (the closure in force with „U toku" and „Simulacija", the soonest upcoming first, the undated one), the archive collapsed until „Prikaži arhivu", type and institution filters in the URL, the filtered empty state and „Poništi filtere"; 02 `/sarajevo/vijesti` leads to the board, `?vrsta=news` to its news tab; 03 the Sarajevo home shows at most three announcements, all in force, and its link opens the board. Desktop. |
| `a11y.spec.ts` | axe on every page in §8.2 (fails on serious/critical); **keyboard-only report creation**; reduced-motion emulation. Since Phase 14.3, T-A11Y-01 scans the public pages in three groups (landing and city; board, institutions, reports, initiatives and air; information and sign-in), each well inside the 45 s test timeout: 25 pages in one test had run out of time on the last pages |
| `pwa.spec.ts` (built, Phase 10) | T-PWA-01 manifest + icons installable; T-PWA-02 the service worker caches the shell and public reference data, never private API responses (signed in, after personal pages); T-PWA-03 offline reload of a visited page shows the cached shell and the offline banner |
| `wizard-offline.spec.ts` (built, Phase 10) | T-PWA-04 local-draft label; offline the photo upload is disabled with its reason as accessible description |
| `keyboard-reflow.spec.ts` (built, Phase 10) | T-KBD-01 skip link; T-KBD-02 radio-group filters (one tab stop, arrows, Home; on the board's view switch since Phase 14.3); T-KBD-03 dialog focus trap and return on Escape; T-KBD-04 keyboard-only start of a report; T-REFLOW-01 no horizontal scrolling at 320 and 640 px; T-MOTION-01/02 OS and in-app reduced motion |
| `visual-capture.spec.ts` (built, Phase 11) | §8 screenshot matrix (51 page states in Phase 11, 52 with the Google nickname step, 61 since Phase 12.1 added nine initiative states, 64 since Phase 12.2 added the heat map, its table and a selected cell, 67 since Phase 12.3 added the open list of all recognitions, the public profile and a profile without recognitions, 69 since Phase 14.2 added two air-quality states, 71 since Phase 14.3 replaced the news page with the board, its news tab and a filtered empty board, 78 since Phase 14.4 added the invalid and the guest invitation, „Terenski rad", the „Teren" tab with a task and with the new-task form, and the worker's list and task, × 390/768/1440/1920, 320 overflow pass, offline shell) plus automated layout checks; desktop project only, it builds its own contexts per width |
| `recognitions.spec.ts` (built, Phase 12.3) | T-REC-E2E-01 the demo citizen's own profile lists the recognitions the API computes, in order, each with „Kako se dobija:" (and the spoken level for 5 and 20), the disclosure shows all five rules, and „Pogledaj javni profil" shows the same list to everyone; 02 a private demo profile (every seventh demo citizen) still shows its owner the list, while a guest gets „Profil nije dostupan" and no recognitions. The UI is compared with the API, nothing is hardcoded from the seed. Desktop and mobile. |
| `air-quality.spec.ts` (built, Phase 14.2) | Against the local fake WAQI (`e2e/support/fake-waqi.mjs`, port 4198; the e2e API gets a fake token, never a developer's). T-AIR-E2E-01 „Zrak danas" on the Sarajevo home shows the API's highest current value with its category, station, the WAQI link, every agency and „Podaci nisu u potpunosti provjereni"; „Sve stanice i zagađivači" opens `/sarajevo/zrak`, which lists the API's stations in its order, each with its index and category (or „Nema trenutnog indeksa"), the old-reading chip only where the API says so, its per-pollutant values and its sources, then the six categories with their ranges; the fake's station just outside the city's box is not shown; 02 Tuzla (no station in the fake) says „Nema mjerne stanice" on the home card and on the page. Desktop and mobile. |
| `initiatives.spec.ts` (built, Phase 12.1) | T-INIT-E2E-01 guests see demo-labelled initiatives, the active/past switch and the kind filter live in the URL, the detail shows the simulated endorsement and a sign-in path; 02 a citizen starts one through the form (validation first, photo upload, then the organiser's view); 03 support and sign-up are pressed toggles that persist, only the organiser sees the display name; 04 a support that fails to save rolls back with the error toast (`route.abort`); 05 an important update reaches a supporter (notification → `#novosti`), city staff endorse it and the organiser is notified, completing it closes support and notifies. Desktop only. |
| `google-auth.spec.ts` (built) | T-OAUTH-E2E-01 a new person through the local fake Google (`e2e/support/fake-google.mjs`, port 4199): suggested nickname „Lejla T.", edited, account without a password (Settings shows the note); 02 an existing account's e-mail is linked and signs in. Desktop only. |
| `push.spec.ts` (built, Phase 14.6, desktop) | Against the local fake push service (`e2e/support/fake-push.mjs`, port 4197) with a VAPID pair made for the run. The page's `PushManager` is stubbed, because a real subscription would reach Google's push service. T-PUSH-E2E-01 in Settings the citizen turns pushes on (the browser's permission granted), sees the kinds they can get, sends the test push, and the fake service receives it encrypted for the stub's keys (decrypted in the test); a kind and the device stay on after a reload; turning off removes both subscriptions. T-PUSH-E2E-02 real `PushEvent` and `NotificationEvent` objects dispatched inside the production service worker: the notification shows title, text, tag, icon and path, a click opens the page in the open tab, and a path to another site opens the home page instead |
| `demo-scenario.spec.ts` (built) | T-DEMO-01, the **17-step presentation scenario** (`USER_FLOWS.md` §5) across four browser contexts (citizen A on a phone with a new account, a guest on desktop, citizen B on a phone, the coordinator's officer on desktop) |

**Status (Phase 11):** `pwa`, `wizard-offline`, `a11y` (T-A11Y-01/02) and `keyboard-reflow` specs exist and pass in the projects `desktop` (1440 × 900) and `mobile` (Pixel 7), both running the locally installed Google Chrome (`channel: "chrome"`, no browser download). WebKit is not configured yet. The stack is started by `playwright.config.ts`: API on :4100 against `mojgrad_e2e` (migrated and freshly seeded by `e2e/global-setup.ts`, guarded to `*_e2e` names), production build served by `vite preview` on :4174 with the blank test tile; every request to another host is aborted and fails the test (`e2e/support/test.ts`). `visual-capture` (Phase 11) runs in the `desktop` project only (`VISUAL_TAG=<tag> npx playwright test e2e/visual-capture.spec.ts --project=desktop`); its results are in `docs/VISUAL_AUDIT.md`.

### 6.3 Demo-scenario spec

Runs on `desktop-chromium` (officer) and `mobile-chromium` (citizens) contexts in one test, with assertions at each of the 17 steps. It is the single most important regression test and gates every merge to `main` after the P0 milestone.

---

## 7. Mandatory test catalogue (spec §32 → tests)

| Spec requirement | Tests |
|---|---|
| Registration and login | T-AUTH-01 register (mail on/off), T-AUTH-02 verify, T-AUTH-03 login, T-AUTH-04 session cookie flags, T-AUTH-05 logout revokes; E2E `auth.spec` |
| Invalid credentials | T-AUTH-06 wrong password (generic 401), T-AUTH-07 unknown e-mail (same body, timing within tolerance), T-AUTH-08 throttling escalation and `Retry-After` |
| Report creation | T-REP-01 happy path with images, T-REP-02 history plus author follow created, T-REP-07 idempotency; E2E `report-create` |
| Invalid input | T-REP-VAL-01..12 (lengths, missing fields, unknown fields, inactive category, out-of-coverage location, > 6 images, malformed coordinates, mass-assignment fields) |
| Invalid photos | T-UPLOAD-01..08 |
| Double voting | T-VOTE-01 (second identical vote is idempotent, counts unchanged), T-DB-01 |
| Concurrent voting | T-VOTE-02, T-VOTE-03, T-VOTE-06 |
| Vote change | T-VOTE-04 (+1 → −1 adjusts both counters) |
| Vote removal | T-VOTE-05 |
| Illegal status transitions | Unit matrix; T-LIFE-01..08 (each forbidden transition returns 409 with the allowed list; citizen 403; reason required 422; duplicate rules 422) |
| Admin without the role | T-AUTHZ-ADMIN-01..n (every `/admin/*` route × citizen/staff/moderator → 403) |
| Managing another city's reports | T-AUTHZ-CITY-01..06 |
| Analytics queries | T-ANL-01..10 (§4.8) |
| News API unavailable | T-NEWS-01..05 |
| Mobile report creation | E2E `report-create.spec.ts` on `mobile-chromium` and `mobile-webkit` |

Additional security tests: T-CSRF-01..05 (missing token, wrong token, wrong Origin, missing Origin plus cross-site Fetch-Metadata, token from another session), T-CSRF-06 (integration: with `NODE_ENV=development` sign-in works from `127.0.0.1`, `192.168.x.x` and `10.x.x.x` origins with Gmail, Yahoo and organisation addresses; a foreign origin and the strict test configuration still get 403), T-CSRF-07 (unit: which origins count as local; `172.15`/`172.32`, `nip.io` names, `localhost.evil.example` and non-http schemes do not), T-SESSION-01..06 (idle expiry, absolute expiry, privileged timeouts, revocation on password or role change, fixation), T-MASS-01..04, T-XSS-01..03, T-ABUSE-01..04 (rate limits, duplicate content), T-ABUSE-05..06 (per-network limit factor, Postgres limit store; §4.3e).

---

## 8. Visual QA protocol

This operationalises the owner's request for a full visual and usability audit with screenshots at 390, 768, 1440 and 1920 px.

### 8.1 When

At the end of Phases 1, 3, 4, 6, 7 and 10 (gates), and the full audit in Phase 11 (`IMPLEMENTATION_PLAN.md`). Also before the presentation.

### 8.2 Page matrix

Landing · City selection · City home (guest and signed in) · Map (default, marker selected, filters open) · Feed (default, filtered, empty) · Report detail (submitted, in progress, resolved with before/after, hidden as the author) · Create wizard (each of the 6 steps, success) · Edit report · City overview · Analytics (data, insufficient data) · Resolved · Notice board (Phase 14.3: groups with the archive closed, the news tab, filters with no match; News (normal, stale) before it) · Institutions list · Institution profile · Notifications (with and without items) · Profile · My reports · Saved · Settings (each tab; since Phase 14.6 also „Obavještenja na telefonu" turned on, as staff, with the PushManager stub) · Login · Register · Forgot / reset · Verify · Privacy · Terms · Data sources · Workspace overview · Workspace queue · Workspace report management · Workspace analytics · Moderation · Admin dashboard and sub-pages · 404 · 403 · Offline fallback · Initiatives (Phase 12.1: list active, past and empty-filtered; detail as guest, citizen, organiser and staff; start form; edit form) · Air quality (Phase 14.2: every station, a city without a station; the home card is part of City home) · Field work (Phase 14.4: the invitation, invalid and as a guest; „Terenski rad"; the report sheet's „Teren" tab with a task and with the new-task form; the worker's „Moji zadaci" and a task with the completion form).

### 8.3 Capture

`e2e/visual-capture.spec.ts` iterates the matrix × widths **[390, 768, 1440, 1920]** (and 320 for overflow only):

- State: `mojgrad_e2e` reseeded per run, reduced motion on, fonts awaited (`document.fonts.ready`), no skeletons left, finite animations finished, map tiles from the local test tile set, every non-local request aborted. The clock is not frozen: relative times ("prije 14 sati") follow the run.
- Viewports: plain viewports at every width, touch enabled at 320/390, device scale factor 1. Phone emulation is not used because its full-page screenshots paint sticky and fixed bars mid-page; the layout depends on width only.
- Run: `VISUAL_TAG=<tag> npx playwright test e2e/visual-capture.spec.ts --project=desktop` (about 7 minutes). `VISUAL_PAGES=air,air-no-station` limits a run to those page ids (and skips the offline shell).
- Output: `artifacts/visual/<tag>/<page>@<width>.png` (full page) and `report-<role>-<width>.json` (check results). `node scripts/visual-contact-sheet.mjs <tag>` prints the defect summary and writes `index.html` plus downscaled review sheets; `--compare <before-tag> --pages … --widths …` writes before/after evidence to `docs/visual-audit/`. No CI upload yet (CI arrives with Phase 13).

### 8.4 Automated checks per screenshot

| Check | Rule |
|---|---|
| Horizontal overflow | `document.documentElement.scrollWidth <= innerWidth` at every width (320 included); a failure names up to three culprit elements |
| Touch targets | Elements tagged `data-key-action` have a bounding box ≥ 44 × 44 at 320, 390 and 768. Other controls under 24 × 24 (WCAG 2.5.8) are listed for review, not failed. |
| Console and network | No console errors (the browser's own "Failed to load resource" line is skipped; 4xx/5xx responses are tracked separately, the not-found page's 404 is expected). No failed requests. |
| Accessibility | axe: no serious/critical violations at 768 and 1920 (1440 and Pixel 7 are covered by `a11y.spec.ts`) |
| Text | No visible `{{`, `undefined`, `NaN`, `[object Object]`, `Lorem`, raw i18n keys or raw codes (regex scan of `innerText`). Identifiers shown on purpose are marked up as `<code>` and skipped. |
| Focus | 24 Tab presses on key pages never land on an element hidden under sticky bars (focused element rect fully inside the visible viewport) |

### 8.5 Human review

Each gate reviews the contact sheet against `DESIGN_SYSTEM.md` §15 (the 16-point anti-generic rubric) plus a usability heuristics pass (Nielsen's 10). Findings are logged in `docs/VISUAL_AUDIT.md` (severity, page, width, screenshot, fix, before/after) and fixed iteratively. **Limitations are recorded honestly:** e.g. real-device Safari rendering, screen-reader nuances, or performance on low-end hardware that was not tested.

### 8.6 Regression snapshots

`toHaveScreenshot` only for a curated set of stable component and page states (StatusPill set, ReportCard variants, Timeline, empty states, the wizard steps). Dynamic text is masked. Baselines are generated and compared **in CI on Linux only** (font rendering differs by OS). Thresholds stay tight and intentional updates are reviewed in PRs.

---

## 9. Accessibility testing

| Method | Scope | Frequency |
|---|---|---|
| axe (Playwright) | Every page in §8.2 at 390 and 1440 | Every PR |
| Keyboard-only E2E | Report creation, voting, workspace status change | Every PR |
| Reduced motion | Emulated in E2E. Animations verified disabled or simplified. | Every PR |
| Zoom / reflow | 200% and 400% zoom at 1280 px (= 320 px CSS) without loss of content | Phase gates |
| Screen readers | NVDA + Chrome (Windows), VoiceOver + Safari (iOS), TalkBack + Chrome (Android) on: home, report creation, report detail, map list mode, workspace queue | Phase gates (manual checklist in `docs/A11Y_CHECKLIST.md`) |
| Contrast | Token pair checker in CI (`DESIGN_SYSTEM.md` §2) | Every PR |

Phase 10 results and the list of what was **not** verified (screen readers, real-device zoom, forced colours): `docs/ACCESSIBILITY.md`. The planned `docs/A11Y_CHECKLIST.md` is that file's §3.

---

## 10. Performance testing

| What | How | Recorded where |
|---|---|---|
| Lighthouse (lab) | `lhci autorun` against the production build (`vite preview` + API + e2e seed) for Landing, City home, Map, Report detail, Analytics. Mobile preset, 3 runs, median. | `docs/PERFORMANCE.md`: date, commit, machine, network throttling, scores, LCP/CLS/TBT |
| INP | Lighthouse navigation mode cannot measure INP (it reports TBT as a proxy). INP is measured with the `web-vitals` library in scripted Playwright interactions (vote tap, filter change, sheet snap). The method is stated next to the numbers. | same |
| Bundle budgets | `npm run perf:bundle` (gzip sizes from the Vite manifest) against `ARCHITECTURE.md` §8.8. Since 2026-12-06 CI's `build` job runs it with `--strict`: the table goes to the job summary, and an exceeded budget fails the job. There is no comparison with earlier runs. | CI job summary, `docs/PERFORMANCE.md` §1 |
| API latency | autocannon on `GET /reports`, `/reports/map`, `/analytics/.../summary`, `PUT /vote` against the ×10 dataset. p50/p95 recorded. | `docs/PERFORMANCE.md` |
| Query plans | `EXPLAIN (ANALYZE, BUFFERS)` for the hot queries (`DATABASE_DESIGN.md` §6.1) on ×10 and 100k datasets | `docs/PERFORMANCE.md` |

Targets from spec §29 are **targets**. Unmet targets are documented with the cause and the next step, never hidden. There is no field data (no real users), and the document says so.

Phase 10 tooling: `apps/web/scripts/bundle-report.mjs` (budgets), `lighthouserc.cjs` + `scripts/lighthouse-summary.mjs` (`lhci collect`, mobile preset, 3 runs), `apps/api/prisma/perf/scale-reports.sql` + `apps/api/scripts/perf-measure.mjs` (sequential `fetch` timing instead of autocannon; ×10 and 100k datasets in a disposable `mojgrad_perf_test`). API regression for the queue at scale: **T-WS-QUEUE-01** (`apps/api/test/workspace-queue.int.test.ts`).

---

## 11. CI pipeline and quality gates

**Built (2026-12-06):** `.github/workflows/ci.yml` has four jobs: `quality` (lint, typecheck, unit, OpenAPI drift), `integration` (Postgres 17 service), `build` (production build, the bundle budgets with `--strict`, and `npm audit --omit=dev --audit-level=high`) and `docker` (image build, start, smoke test, role and restart checks). Render deploys a commit only after these checks pass. E2E, secret scanning, Lighthouse and the coverage report from the target below are not in CI yet; the Playwright suite runs locally. The diagram is the target.

```mermaid
flowchart LR
  A[install npm ci] --> B[lint + typecheck + openapi diff]
  A --> C[unit tests]
  A --> D[integration tests<br/>postgres:17 service]
  A --> E[web component tests]
  B & C & D & E --> F[build web + api]
  F --> G[e2e smoke<br/>postgres + mailpit + mocks]
  F --> H[audit: npm audit + gitleaks]
  G --> I{main?}
  I -- yes --> J[e2e full + visual capture + lighthouse + docker images]
```

| Gate | Required to merge |
|---|---|
| Lint, typecheck, OpenAPI drift | ✓ |
| Unit, integration, component | ✓ |
| Build | ✓ |
| E2E smoke (auth, report-create mobile, lifecycle, authz, demo-scenario after P0) | ✓ |
| Dependency audit (high/critical) and secret scan | ✓ |
| Lighthouse | Reported. A gate only after baselines exist (Phase 10). |
| Coverage | Reported. **Branch coverage ≥ 90% enforced only for** `lifecycle`, `policies`, `votes`, `auth` modules, where it signals risk. |

Target pipeline time: PR ≤ 15 min.

---

## 12. Conventions

- File naming: `*.test.ts` (unit/integration), `*.test.tsx` (components), `e2e/*.spec.ts`.
- Test IDs from this document appear in test names for traceability (`T-VOTE-03`).
- **Flaky test policy:** a flaky test is quarantined within 24 h with an issue link and fixed or deleted within one phase. No silent retries above 1 in CI.
- Every bug fix adds a regression test that fails before the fix.
