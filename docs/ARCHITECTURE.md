# MojGrad.ba — Architecture

| | |
|---|---|
| Status | **Approved** by the owner and built in Phases 0–13 (`PROGRESS.md`). Kept current with the code. |
| Date | 2026-11-29, last updated 2026-12-06 |
| Source of truth for requirements | `PROJECT_SPEC.md` (spec §n refers to its sections) and its Addendum A |
| Companion documents | `DATABASE_DESIGN.md`, `API_DESIGN.md`, `SECURITY.md`, `DESIGN_SYSTEM.md`, `USER_FLOWS.md`, `TESTING.md`, `IMPLEMENTATION_PLAN.md`, `ACCEPTANCE_CRITERIA.md`, `PROGRESS.md`, `PERFORMANCE.md`, `ACCESSIBILITY.md`, `VISUAL_AUDIT.md`, `OPERATIONS.md`, `PRESENTATION.md` |

---

## 1. Product overview

**Problem.** Residents of Bosnian-Herzegovinian cities run into the same small, fixable problems every day: potholes, dark streets, illegal dumps, broken benches. They have no simple way to report them, see whether anyone else already did, or follow what happens next. Institutions get complaints scattered across phone calls, e-mail and social media. That gives them no shared picture and no way to show what they have fixed.

**Solution.** MojGrad.ba is a mobile-first civic platform. Citizens report problems with a photo and a map location, support existing reports instead of duplicating them, and follow a transparent lifecycle. Responsible institutions work through those reports in a dedicated workspace, respond officially, and publish proof of resolution. Public analytics built only from real data show how a city is doing.

**Target audience.**

| Audience | What they need | Primary surface |
|---|---|---|
| Citizens (guests and registered) | Fast reporting on a phone, seeing what is happening nearby, feeling heard | Mobile web / PWA |
| Institution staff (city administrations, municipalities, Brčko District government, utilities) | A triage queue, assignment, status updates, official voice, workload analytics | Desktop workspace (works on tablet) |
| Moderators | Handling flagged content quickly with recorded reasons | Desktop |
| Platform administrators | Cities, units, categories, institutions, roles, news sources, audit | Desktop |
| Journalists, NGOs, researchers (secondary) | Transparent public statistics and exports | Public analytics |

**Product principles** (these break ties during design):

1. **Constructive, not adversarial.** The product celebrates resolutions as much as it surfaces problems (spec §2, §13).
2. **Honest by construction.** No fabricated numbers, sources or institutional activity. Demo content is always labelled (spec §15, §16, §34).
3. **Phone first, thumb first.** Every citizen flow is designed at 390 px before it is designed at 1440 px (spec §22).
4. **Officials are accountable people behind institutional identities.** See §4.
5. **Boring technology, carefully assembled.** A modular monolith, PostgreSQL, and as few moving parts as possible (spec §6, §39).

---

## 2. Requirements analysis

### 2.1 Functional scope map

| Spec § | Capability | Backend module(s) | Priority |
|---|---|---|---|
| 8 | Registration, login, sessions, verification, reset, profile | `auth`, `users` | P0 (email verification and reset: P0 when a mail provider is configured, Mailpit in dev; recognitions on profiles built in Phase 12.3, §10.4) |
| 4 | Cities, administrative units, city profile | `cities`, `admin-units` | P0 |
| A | Institution profiles, departments, staff memberships | `institutions` | P0 (core), P1 (self-management by the institution's admin) |
| 9 | Categories | `categories` | P0 |
| 9 | Report creation wizard, images, drafts, edit rules | `reports`, `media` | P0 |
| 9 | Similar-report detection | `reports` (similarity query) | P1 (a cheap version ships with the wizard in P0) |
| 10 | Lifecycle, history, assignment, resolution feedback, reopen | `lifecycle` | P0 |
| 11 | Interactive map, bbox queries, clustering, filters | `reports` (map query) + web `map` feature | P0 (heat map built in Phase 12.2) |
| 12 | Voting, priority scores | `votes`, `reports` | P0 |
| 13 | Community feed, search, resolved showcase | `reports` | P0 |
| 14 | Comments, replies, official responses | `comments` | P0 |
| 15 | Public and municipal analytics, CSV export | `analytics` | P1 (pulse KPIs are P0, because the home page needs them) |
| 15 | City Health Index | `analytics` | P2 |
| 16 | Local news, official announcements | `news` | P1 |
| 17 | Citizen initiatives | `initiatives` | P2 |
| 18 | In-app notifications, preferences | `notifications` | P1 (needed by presentation step 13) |
| 19 | Municipal workspace | `lifecycle`, `analytics`, web `workspace` | P0 |
| 20 | Super-admin panel | `admin` | P1 (minimal staff and institution management ships in P0) |
| 20, 28 | Audit logs | `audit` | P1 (writing audit rows starts in P0) |
| 14, 28 | Moderation, content flags | `moderation` | P1 |
| 30 | PWA, offline drafts | web only | P1 |
| 31 | WCAG 2.2 AA, i18n | cross-cutting | P0 for structure; English translation is P2 |

### 2.2 Non-functional requirements

| Area | Requirement | How it is verified |
|---|---|---|
| Performance | Lighthouse Perf ≥ 90, A11y ≥ 95, BP ≥ 90; LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms on key public pages (spec §29). These are targets, not promises. | Lighthouse CI on a production build, mobile preset. Results recorded in `docs/PERFORMANCE.md` with the environment, and never estimated. |
| API latency | p95 ≤ 300 ms for list and detail endpoints, ≤ 800 ms for analytics, on the demo dataset scaled ×10 | Integration benchmark script plus `EXPLAIN ANALYZE` of hot queries |
| Availability | Non-essential integrations (news, geocoding, mail) never take the app down | Failure-injection tests (`TESTING.md` §4.6) |
| Security | OWASP Top 10 controls, spec §28 list | `SECURITY.md` §2 mapping plus authorization matrix tests |
| Accessibility | WCAG 2.2 AA | axe in E2E plus a manual checklist (`TESTING.md` §9) |
| Localization | Bosnian primary; i18n-ready for en, hr, sr-Latn, sr-Cyrl; Europe/Sarajevo time zone | i18n key lint; unit tests for pluralisation and date formatting |
| Maintainability | Strict TypeScript everywhere, one module per domain, no cyclic module dependencies | `tsc --noEmit`, ESLint import rules, review |
| Portability | `docker compose up` plus `npm run dev` on Windows, macOS and Linux | Spike in Phase 0, CI on Linux |
| Data honesty | Every statistic traces to a documented SQL definition | KPI definitions in §10 plus analytics fixture tests |

### 2.3 Gaps, inconsistencies and decisions

The spec is strong, but it leaves out or contradicts the points below. Each one gets a decision, which the owner may overrule.

| ID | Finding | Decision |
|---|---|---|
| G-01 | Statuses are listed, but there is **no transition matrix** and no rule for who may perform each transition. | Explicit state machine (§9), shared by frontend and backend. Only institution staff change status. Backward moves need a reason. |
| G-02 | **REOPENED** is ambiguous: a working state or a transient one? | A working state. Staff must move it on (to UNDER_REVIEW, VERIFIED, PLANNED, IN_PROGRESS, RESOLVED, REJECTED or DUPLICATE). |
| G-03 | "Aktivni / U procesu / Riješeni" are undefined. | Defined precisely in §10 and reused everywhere: pulse, analytics, filters. |
| G-04 | Resolution time is ambiguous for reports that were reopened. | Time from `createdAt` to the **latest** RESOLVED. Reopen counts are reported separately. |
| G-05 | Entities `Municipality` and `Settlement` assume one hierarchy, but spec §4 says not to assume identical structures (Sarajevo: city → 4 municipalities → local communities; Tuzla: city → local communities; Brčko: district → local communities). | One self-referencing **`AdministrativeUnit`** table with a `type` (MUNICIPALITY, CITY_AREA, LOCAL_COMMUNITY, SETTLEMENT). The `/municipalities` resource group becomes `/administrative-units`. |
| G-06 | "Municipal Officer" is a global role in §7, but Addendum A introduces institutions. | An officer is a **membership** in an institution scoped to a city, not a global role (§4). |
| G-07 | "Moderation report" clashes with "report" (the problem report). | The entity is called **`ContentFlag`**. In the UI: "Prijavi neprimjeren sadržaj". |
| G-08 | Can authors vote on their own reports? Can anyone vote on closed reports? | No to both. The author's support is implicit. Voting is frozen on RESOLVED, REJECTED and DUPLICATE, and existing votes are kept. |
| G-09 | Edit rules are only "u skladu s pravilima statusa". | The author may edit content only while SUBMITTED, which stops bait-and-switch after votes arrive. Later, the author may only add photos (until terminal) and comments. |
| G-10 | Reporter privacy: in small communities, publishing a name can deter reporting (retaliation risk). | Per-report **"Objavi anonimno"** flag. The public sees "Anonimno". Staff see the display name but never the e-mail. Anonymous reports never appear on the public profile. |
| G-11 | The hero copy „Zajedno za ljepši [naziv grada]" is **ungrammatical for most cities**: the accusative and the gender agreement change ("za ljepše Sarajevo", "za ljepšu Tuzlu", "za ljepši Mostar"). | Cities store grammatical forms (nominative, genitive, accusative, locative, gender) per locale. Full table in `DESIGN_SYSTEM.md` §1.4. |
| G-12 | **"Prijava" means both "report" and "login"** in Bosnian. The nav item "Prijavi" (report) sits next to account actions. | Glossary: auth uses "Prijavi se", "Registracija" and "Nalog". Reporting uses "Prijavi problem" and "prijava (problema)". URL `/prijavi-se` is login, `/prijavi` is the report wizard (`DESIGN_SYSTEM.md` §1.3). |
| G-13 | Sarajevo/RS context: user content and news may be in **Cyrillic** (Banja Luka, Doboj and Bijeljina feeds are Cyrillic). | Store text as written. Search normalisation transliterates Serbian Cyrillic to Latin and folds diacritics (č→c, đ→dj). i18n plans sr-Cyrl. |
| G-14 | Spec §16 wants real local news, but the verified feeds carry only "all rights reserved" footers, and Tuzla expressly forbids reproduction (§11.3). | Headline-and-link mode by default. Per-source permission tracking. First-party **official announcements** from institution profiles. Labelled demo items. The owner decides on activation (§15 Q4). |
| G-15 | The OSM tile server and the Nominatim API **forbid** heavy use, autocomplete, bulk geocoding and offline caching. | Browser fetches tiles directly with attribution. Geocoding is search-on-submit through a backend throttle (1 req/s globally) and a cache. Tests never hit OSM. Production tile and geocoder providers are configurable (§11). |
| G-16 | Demo seed must not present invented institutional activity as real (spec §34). | Simulated institutions get **generic names** ("Služba za javnu rasvjetu — Sarajevo"), never real company names, and carry a "Simulacija" badge. A global demo banner appears in `DEMO_MODE`. |
| G-17 | Seed photos: only own, generated or licensed images are allowed. | Category-tinted "bez fotografije" media treatment by default. Optional CC0/CC-BY illustrative photos with stored attribution, downloaded only with the owner's approval. The live demo uses a real phone photo. |
| G-18 | "Aktivnosti" in the bottom nav is undefined. | The personal activity hub: notifications plus followed reports. The community feed lives on Početna and on `/:city/prijave`. |
| G-19 | Analytics bucketing time zone is unspecified. | All timestamps are `timestamptz` in UTC. Bucketing uses the city's time zone (`Europe/Sarajevo`). |
| G-20 | Brčko is a district, not a city. | `City.kind = DISTRICT`, so the UI says "Brčko distrikt BiH". |
| G-21 | Account deletion rules are missing (spec §26 asks for deletion and archival rules). | Anonymise-in-place. Reports stay as a civic record attributed to "Bivši korisnik". Details in `DATABASE_DESIGN.md` §9. |
| G-22 | Emergency guidance must exist (spec §9), but the numbers are not given. | Show BiH emergency numbers (122 police, 123 fire, 124 ambulance). **Verify against an official source before launch.** Categories carry a safety hint. |
| G-23 | 17 categories overlap ("Oštećenja cesta" vs "Udarne rupe"; "Divlje deponije" vs "Neodvezen otpad"). | Group them into 8 families with examples and "kada odabrati" hints in the picker (`DESIGN_SYSTEM.md` §4.2). Staff can reclassify. |
| G-24 | Share links to reports have no previews: an SPA has no per-page Open Graph tags. | P2: server-side meta injection for `/prijave/:number`. |
| G-25 | Who may mark duplicates: moderators ("identifikovati duplikate") or officers (status)? | Moderators flag "moguć duplikat", which shows up in the staff queue. Only staff set DUPLICATE, so lifecycle authority stays in one role. |
| G-26 | Concurrent staff edits of the same report. | Optimistic concurrency: status changes carry `expectedStatus`, and a conflict returns 409. |
| G-27 | Users on flaky mobile networks resubmit reports. | Each report POST carries a client-generated `clientSubmissionId`. The server returns the same report on retry (idempotent). |
| G-28 | Spec §32 needs "nedostupnost news API-ja", but the real feeds are third-party sites. | News tests run against a local mock HTTP server. CI never fetches real feeds. |
| G-29 | Profile statistic "Broj podržanih inicijativa" depends on a P2 module. | Shipped with the initiatives module (Phase 12.1): „Podržane inicijative" counts visible initiatives the person supports, from the DB. |
| G-30 | Registration can be used for account enumeration. | When mail is configured, registration always answers "provjeri e-mail". Without mail, the explicit error is rate-limited (`SECURITY.md` §3.6). |

### 2.4 Risk register

| ID | Risk | L | I | Mitigation |
|---|---|---|---|---|
| R-01 | **The project lives in OneDrive with spaces in the path.** OneDrive syncs tens of thousands of `node_modules` files, locks native binaries (Prisma, esbuild, sharp) and slows Docker bind mounts. | H | H | Move the repo to e.g. `C:\dev\mojgrad` before Phase 0 (owner decision), or exclude it from sync. |
| R-02 | **Version traps.** `npm i prisma` installs **8.0.0-rc.36** (npm `latest` tag). TypeScript 7 breaks typescript-eslint (peer `<6.1`). ESLint 10 breaks jsx-a11y (peer `≤9`). React Router 8 removed `react-router-dom`. Tailwind 4 is CSS-first. Zod 4 and Prisma 7 APIs differ from older tutorials. | H | M | Exact pins (§5), CLAUDE.md rules, a Renovate group per ecosystem. |
| R-03 | The Prisma 7 + ESM + bundling + Docker chain is new territory. | M | H | Phase 0 spike: dev (tsx), test, prod bundle and Docker image end to end, before any feature work. |
| R-04 | Native modules (argon2, sharp) on Windows and in Linux images. | M | M | Debian-slim images (glibc). Spike installs them on both. Fallback `@node-rs/argon2`. |
| R-05 | **Scope breadth**: 29+ pages and 17 modules. Risk of many half-done features. | H | H | Strict P0 gate (`IMPLEMENTATION_PLAN.md`). DoD per feature. Unfinished features are hidden, never faked. |
| R-06 | News sources have no explicit reuse licence. Some feeds are stale or malformed. | H | M | §11.3: headline-only mode, permission tracking, official announcements, labelled demo. |
| R-07 | OSM tile and Nominatim policy violations (CI, autocomplete, bulk seeding). | M | H | Local blank tiles in tests. Submit-only search. No geocoding during seed. |
| R-08 | `vaul` (the shadcn Drawer dependency) is unmaintained ("This repo is unmaintained"). | — | M | Custom accessible `BottomSheet` built on Motion and Radix Dialog primitives. |
| R-09 | iOS Safari: HEIC photos, sticky footers with the soft keyboard, geolocation prompts. | M | M | Client-side re-encode to WebP/JPEG. `interactive-widget=resizes-content`. Playwright WebKit project. Manual test on a real iPhone. |
| R-10 | LCP on the hero photo and the map. | M | M | Responsive AVIF/WebP, `fetchpriority=high`, map lazy-loaded below the fold, performance budget (§8.8). |
| R-11 | Seed realism vs honesty (fake but believable). | M | H | Global demo banner, "Simulacija" badges, `isDemo` flags, deterministic seed. |
| R-12 | Map accessibility (WCAG). | M | M | The list is the accessible equivalent, keyboard-focusable markers, non-drag alternatives (§8.6). |
| R-13 | Analytics correctness: off-by-one-day bucketing, survivorship bias in averages. | M | H | Fixture tests with hand-computed answers. The N behind every KPI is shown. |
| R-14 | Library-managed tables (pg-boss, rate limiter) trigger Prisma "drift detected". | M | M | Separate Postgres schemas (`pgboss`, `ratelimit`) outside Prisma's schema. |
| R-15 | The generic "shadcn look" reads as AI-generated, which spec §1 explicitly forbids. | H | H | Original token set, signature components, and a visual audit rubric (`DESIGN_SYSTEM.md` §15). |
| R-16 | Seeding real street names next to fictional problems could mislead. | L | M | Demo banner plus per-report "Simulirani podaci" footnote. No real people or companies. |

L = likelihood, I = impact (L/M/H).

---

## 3. Users, roles and scopes (summary)

| Actor | How assigned | Scope | Notes |
|---|---|---|---|
| Guest | — | Public read | Cannot report, vote, comment or flag |
| Citizen | Registration | Own resources | `User.role = CITIZEN` |
| Institution staff — `OFFICER` | Super Admin grants an `InstitutionMembership` | The institution's **city** | This is the spec's "Municipal Officer" |
| Institution staff — `INSTITUTION_ADMIN` | Super Admin | Own institution's profile, departments, and (P1) members; adds the institution's field workers (an e-mail invitation, ADR 026, or an account it makes, ADR 030) and removes them | Cannot grant platform roles |
| Field worker — `WORKER` (Phase 14.4) | Accepts an e-mail invitation from an `INSTITUTION_ADMIN` of the institution, gets an account that admin makes (ADR 030), or a Super Admin grants it | Own tasks only: the task's report, photos and location, and sending completion photos | **No staff authority** (ADR 026): no workspace, status changes, assignment, official answers or invitations |
| Moderator | Super Admin sets `User.role = MODERATOR` | Global, content only | Cannot change lifecycle status |
| Super Admin | Bootstrap CLI or another Super Admin | Platform | Cannot edit or delete audit logs, cannot change their own role, and the last Super Admin cannot be demoted |

Since Phase 15.1 (ADR 029) an account with any membership is an **institution's account**: it starts in its own interface and takes no part as a citizen (no reports, votes, citizen comments, feedback, flags or initiatives).

The full permission matrix is in `API_DESIGN.md` §4. Enforcement design is in `SECURITY.md` §5.

---

## 4. Institutional profiles (Addendum A)

The owner asked that citizens **and** the responsible authorities have profiles. The design:

```mermaid
flowchart LR
  subgraph Public
    IP["Institution profile<br/>/institucije/:slug<br/>• verified / simulated badge<br/>• jurisdiction (city, units)<br/>• contacts & emergency line<br/>• departments<br/>• real performance stats<br/>• official responses & announcements"]
  end
  U1["Lejla (user account)"] -- "membership: OFFICER<br/>dept: Javna rasvjeta" --> I["Institution<br/>Gradska uprava — Sarajevo (simulacija)"]
  U2["Mirza (user account)"] -- "membership: INSTITUTION_ADMIN" --> I
  I --> IP
  I -- "assigned reports" --> R["Reports"]
  U1 -- "acts as institution:<br/>status change, official response" --> R
  R -- "public sees: 'Gradska uprava — Sarajevo · službeni odgovor'" --> Public
  U1 -. "audit log records the person" .-> A["AuditLog"]
```

Decisions:

1. **No shared institutional logins.** An institution is an organisation record. People act on its behalf through `InstitutionMembership`. Accountability (audit) and the security basics (individual credentials, revocation) depend on this. Spec §28 requires session hygiene, which shared accounts would break.
2. **The public sees the institution.** Official responses and status changes render with the institution's name, logo and "Službeni odgovor" treatment. The officer's name appears only if they enable `showNamePublicly`. Internally, audit and history always record the individual.
3. **Verification states.** `SIMULATED` (demo; badge "Simulacija"), `UNVERIFIED` (created, not yet confirmed), `VERIFIED` (confirmed by a Super Admin after real-world verification, with `verifiedAt` and `verifiedBy`).
4. **City-scoped authority (P0).** Staff of any institution in city X can triage and progress reports in city X. Assignment says who is responsible. (Spec §7 requires city scoping, and the presentation scenario has one officer do everything.) The P1 option "only the assigned institution may progress status, coordinators may triage" is modelled with `Institution.isCoordinator` but stays off by default.
5. **Performance stats on profiles** are real queries: assigned, resolved, median time to first response, median time to resolution, reopen rate. A minimum N applies before a median is shown.
6. **Official announcements (P1)** published from institution profiles feed the local news section. That gives a first-party source that needs no third-party licence (§11.3).

---

## 5. Technology stack (verified 2026-11-29)

Versions were read from the public npm registry on 2026-11-29. "Pin" is the version line we will install. Exact versions are locked in `package-lock.json`.

### 5.1 Platform

| Component | Choice | Notes |
|---|---|---|
| Runtime | **Node.js 24 LTS** ("Krypton", local 24.21.0, latest 24.22.3) | Node 26 is the newer LTS ("Lithium", 26.13.1). We stay on 24 because it is installed locally and every dependency supports it. Upgrading is a one-line change. All engines constraints checked (e.g. `jsdom` needs ≥ 24.15, React Router 8 needs ≥ 22.22). |
| Package manager | **npm 11 workspaces** | Already installed. pnpm/Turborepo are not justified for 3 packages. |
| Database | **PostgreSQL 17** (`postgres:17` image) | Mature and universally supported by managed hosts. Images for 18 and 19 exist. 18 is a candidate after the Prisma compatibility check in Phase 0. PostGIS path: `postgis/postgis:17-3.7` (§12). |
| Extensions | `pg_trgm` (contrib) | Trigram similarity for search and duplicate detection. No `unaccent`: normalisation happens in the application (`DATABASE_DESIGN.md` §6.3). |
| Containers | Docker 29 / Compose v5 (installed, daemon running) | Debian-slim based images (glibc) for native modules |

### 5.2 Frontend

| Package | Latest seen | Pin | Why / notes |
|---|---|---|---|
| react, react-dom | 19.3.1 | ^19.3 | Required by React Router 8 (≥ 19.2.7) and react-leaflet 5 |
| vite | 8.4.0 | ^8.4 | Rolldown-based. Node ≥ 22.12. |
| @vitejs/plugin-react | 6.3.0 | ^6.3 | Requires Vite 8 |
| typescript | **7.0.2** | **6.0.3 (exact)** | TS 7 (native compiler) is not yet supported by typescript-eslint 8.74 (peer `>=4.8.4 <6.1.0`). Configs stay TS 7-ready: no `baseUrl`, `moduleResolution: bundler`, `verbatimModuleSyntax`, `erasableSyntaxOnly`. |
| tailwindcss + @tailwindcss/vite | 4.3.5 | ^4.3 | CSS-first config (`@theme`). No `tailwind.config.js`. |
| shadcn (CLI) | 4.23.1 | dev tool | Generates component source into the repo. Initialise with **Radix** primitives (spec §5), then restyle with our tokens. |
| radix-ui | 1.8.1 | ^1.8 | Unified package |
| motion | 14.14.0 | ^14 | `motion/react`, only inside `MotionScope` (onboarding, report wizard): `LazyMotion` + `m`. Everything else animates with CSS (`PERFORMANCE.md` §1). |
| lucide-react | 1.84.0 | ^1 | Plus custom category glyphs drawn on Lucide's grid (`DESIGN_SYSTEM.md` §9) |
| react-router | **8.5.3** | ^8.5 | Data mode (`createBrowserRouter`; `RouterProvider` from `react-router/dom`). **`react-router-dom` no longer exists in v8.** ESM-only, middleware always on. |
| @tanstack/react-query | 5.108.4 | ^5 | Server state, caching, dedup, optimistic updates |
| @tanstack/react-virtual | 3.14.29 | ^3 | Virtualised lists (map list panel, long feeds) |
| react-hook-form + @hookform/resolvers | 7.92.0 / 7.0.9 | ^7 | v8 is still beta. The resolvers support zod ^4. |
| zod | 4.6.7 | ^4.6 | Shared with the backend (`packages/shared`) |
| recharts | 3.11.3 | ^3 | Lazy-loaded only on the analytics route and with the city overview's trend card (Phase 14.5); the trend chart only (the status donut is plain SVG). The chart sizes itself with its `responsive` prop (3.3+), without `ResponsiveContainer` |
| leaflet | 1.9.4 | 1.9.4 | 2.0 is still **beta.5**. react-leaflet 5 declares `leaflet ^1.9`. |
| react-leaflet | 5.0.0 | ^5 | Peer react ^19. v6 is a beta. |
| react-leaflet-cluster | 4.1.3 | ^4 | Declares react-leaflet ^5. Wraps `leaflet.markercluster` ^1.5.3 (spiderfy, `zoomToShowLayer`). |
| leaflet.heat | 1.0.1 | not installed | Not needed: the Phase 12.2 heat map draws the server-side density grid (§10.3) as plain Leaflet rectangles with a numeric legend, so no blur layer and no new dependency. |
| sonner | 2.0.8 | ^2 | Toasts (shadcn convention). The Toaster loads lazily; code raises toasts through `@/lib/toast` |
| vite-plugin-pwa | 2.0.0 | ^2 | Peer includes Vite 8. Workbox 7.4. |
| idb-keyval | 6.3.0 | ^6 | IndexedDB for drafts with photo blobs (localStorage cannot hold them) |
| i18next + react-i18next | 27.2.10 / 18.0.3 | ^27 / ^18 | Namespaces, lazy locales, `Intl.PluralRules` plurals (Bosnian one/few/other) |
| @fontsource-variable/inter | 5.3.0 | ^5 | Self-hosted (no Google Fonts CDN, which is a privacy concern), `standard.css` (weight + optical-size axes), latin-ext plus cyrillic subsets via `unicode-range`. Apple devices use the system SF Pro first. Manrope was dropped in v2 (ADR 019). |
| clsx, tailwind-merge, class-variance-authority | 2.1.1 / 3.7.1 / 0.7.1 | — | shadcn conventions |

**Deliberately not used:** `vaul` (unmaintained, see R-08), `embla-carousel` (CSS scroll-snap is enough), `date-fns` and other date libraries (the `Intl` APIs cover `bs-BA` formatting and relative time), axios (a small typed `fetch` wrapper is enough), Redux/Zustand (TanStack Query plus URL state cover our needs), `cmdk` (only if a command palette is added later).

### 5.3 Backend

| Package | Latest seen | Pin | Why / notes |
|---|---|---|---|
| express | 5.3.0 | ^5.3 | Rejected promises reach the error handler natively. path-to-regexp v8 syntax. |
| prisma, @prisma/client, @prisma/adapter-pg | **8.0.0-rc.36** tagged `latest` / 7.10.1 | **7.10.1 (exact, all three)** | Prisma 7: `prisma-client` generator with an explicit `output`, `prisma.config.ts` holds connection and seed settings, **a driver adapter is required**, env vars are not auto-loaded, ESM only, `migrate dev` no longer seeds or generates. Since Phase 13 the `prisma` CLI is a production dependency: the container runs `prisma migrate deploy` when it starts and a migration is pending (ADR 024). The root `package.json` overrides Prisma's dependency `effect` to 3.22.6: `@prisma/config` 7.10.1 pins 3.20.0, which has a high advisory (`SECURITY.md` §14). |
| pg | 8.23.1 | ^8.23 | Driver for the adapter. Configure pool timeouts explicitly (Prisma 7 inherits pg's no-timeout default). |
| zod | 4.6.7 | ^4.6 | Validation plus the OpenAPI source |
| argon2 | 0.45.2 | ^0.45 | Argon2id with PHC strings and `needsRehash`. Fallback: `@node-rs/argon2` 2.2.2. |
| helmet | 8.3.0 | ^8 | Security headers for API responses |
| rate-limiter-flexible | 11.6.2 | ^11 | In-memory limits plus Postgres-backed brute-force counters (schema `ratelimit`) |
| multer | 2.5.0 | ^2 | Multipart parsing (memory storage, strict limits) |
| sharp | 0.35.6 | ^0.35 | Decode-validate, auto-orient, strip metadata, resize, WebP |
| pino, pino-http (+ pino-pretty dev) | 10.4.0 / 11.0.0 | ^10 / ^11 | Structured JSON logs with redaction |
| @asteasolutions/zod-to-openapi | 9.1.0 | ^9 | Peer zod ^4. OpenAPI 3.1 is generated from the same schemas the routes validate with. |
| swagger-ui-express | 5.0.1 | ^5 | Spec §5 asks for Swagger. Disabled by default in production. |
| pg-boss | 12.40.0 | ^12 | Postgres-backed jobs: cron, retries, a record of failed jobs (spec §33). No Redis. |
| nodemailer | 10.6.1 | ^10 | SMTP. Mailpit in development; Brevo SMTP for real inboxes (owner decision 2026-12-05). Hosts that block SMTP ports (Render's free plan) use the Brevo HTTPS API driver instead, written on the platform `fetch` (no SDK). |
| fast-xml-parser | 5.12.1 | ^5 | RSS/Atom parsing with our own normalisation (the real feeds have locale-specific dates and relative links, §11.3). `rss-parser` was rejected: no release since 2023. |
| tsx | 4.23.15 | ^4 | Dev runner |
| tsdown / esbuild | 0.23.7 / 0.28.2 | decided in the Phase 0 spike | Production bundle of the API, including workspace sources and the Prisma-generated client |

Not used: an object-storage SDK (`@aws-sdk/client-s3` was planned for media). The hosted demo keeps media in Postgres (ADR 024), so no S3 driver was built.

### 5.4 Quality tooling

| Package | Latest seen | Pin | Notes |
|---|---|---|---|
| vitest (+ @vitest/coverage-v8) | 5.1.2 | ^5.1 | Peer Vite ≤ 8 |
| @testing-library/react / user-event / jest-dom | 16.3.3 / 14.6.13 / 8.0.0 | — | jest-dom 8 requires vitest 5 |
| jsdom | 31.0.1 | ^31 | Node ≥ 24.15 |
| msw | 3.0.8 | ^3 | Network mocking in component tests |
| supertest | 7.3.2 | ^7 | HTTP integration tests |
| @playwright/test, @axe-core/playwright | 1.65.1 / 4.14.1 | — | E2E, visual QA, accessibility |
| @lhci/cli | 0.16.1 | — | Lighthouse CI |
| eslint + @eslint/js | **10.16.0** latest | **9.39.x** | `eslint-plugin-jsx-a11y` 6.10.2 peer allows ESLint ≤ 9 |
| typescript-eslint | 8.74.0 | ^8.74 | Supports ESLint 9/10 and TS < 6.1 |
| eslint-plugin-react-hooks, eslint-plugin-jsx-a11y | 7.1.1 / 6.10.2 | — | |
| prettier | 3.10.1 | ^3 | |
| @types/node | 26.x latest | **^24** | Matches the runtime |
| fake-indexeddb, autocannon, gitleaks (CI) | — | checked at install | Supporting test tools: IndexedDB in jsdom, API load smoke, secret scanning |

---

## 6. System architecture

### 6.1 Context

```mermaid
flowchart TB
  citizen(["Citizen / Guest<br/>mobile browser, PWA"])
  staff(["Institution staff<br/>desktop"])
  mod(["Moderator / Super Admin"])
  subgraph platform["MojGrad.ba"]
    web["Web app (SPA, PWA)"]
    api["API + job worker<br/>(modular monolith)"]
    db[("PostgreSQL 17")]
    obj[("Object storage<br/>local disk / S3")]
  end
  tiles["Map tile provider<br/>OSM (demo) / CARTO etc. (prod)"]
  geo["Geocoder<br/>Nominatim (demo) / Geoapify etc. (prod)"]
  news["News sources<br/>RSS/Atom feeds, optional news API"]
  mail["SMTP provider<br/>(Mailpit in dev)"]

  citizen --> web
  staff --> web
  mod --> web
  web -- "HTTPS JSON /api/v1" --> api
  web -- "tiles fetched directly by browser" --> tiles
  api --> db
  api --> obj
  web -- "images /media/*" --> obj
  api -- "throttled 1 rps, cached" --> geo
  api -- "scheduled, SSRF-guarded" --> news
  api --> mail
```

### 6.2 Containers and deployment

The hosted demo (Phase 13, ADR 024) runs on free plans: one Docker web service on Render and a Neon Postgres database, both in Frankfurt. Setup, secrets and procedures: `OPERATIONS.md`.

```mermaid
flowchart LR
  browser["Browser"] -->|HTTPS| edge
  subgraph render["Render, free web service (Frankfurt)"]
    edge["Render proxy<br/>TLS, compression"]
    api["Docker container, user node<br/>Node 24: API + web app + media<br/>pg-boss jobs in process"]
    edge --> api
  end
  api -->|"TLS, runtime role mojgrad_app"| neon[("Neon free Postgres 17 (Frankfurt)<br/>data and media_objects<br/>scales to zero")]
  api -->|HTTPS API| brevo["Brevo (e-mail)"]
  api -->|"HTTPS, at most 1 req/s"| nominatim["Nominatim (geocoding)"]
  browser -->|"tiles, browser-direct"| osm["OpenStreetMap tiles"]
  browser -->|"sign-in redirect"| google["Google (optional)"]
```

- **Same origin.** One Node process serves the built web app (`WEB_DIST_DIR`, with its own headers and CSP, `SECURITY.md` §9), `/api` and `/media` from one origin, so there is no CORS, cookies are first-party and CSRF stays simple (`SECURITY.md` §4). Render terminates TLS and compresses responses; Caddy is not used on the hosted demo (amends ADR 002). In development the Vite dev server proxies `/api` and `/media` to the API, so dev is same-origin too.
- **Start.** `docker/start.sh` runs `dist/prepare.mjs` as the database owner (it provisions the runtime role, applies migrations and seeds an empty database), then starts the API as the runtime role only; the owner's URL and the passwords leave the API's environment. Render's free plan has no pre-deploy command or shell, so this runs on every start and is idempotent.
- **Worker.** pg-boss workers run inside the API process (`JOBS_ENABLED`). A separate worker process is not built.
- **Free-plan limits** (Render docs, 2026-12): 512 MB and 0.1 CPU; the service sleeps after 15 minutes without traffic and the next request wakes it in about a minute; no persistent disk; a restart can happen at any time. Nothing is kept on local disk: media live in Postgres (`STORAGE_DRIVER=database`). Neon's free compute scales to zero after 5 minutes idle and wakes on the next connection.
- **Environments.**

| | Development | CI / test | Hosted demo |
|---|---|---|---|
| Apps | `npm run dev` on the host (HMR) | built apps or Vite preview; the Docker image in the `docker` job | Docker image on Render (`render.yaml`) |
| DB | compose `postgres:17` (`mojgrad_dev`) | GitHub Actions service container (`mojgrad_test`; `mojgrad_demo` in the `docker` job) | Neon free Postgres 17 (`mojgrad_demo`) |
| Mail | compose Mailpit (web UI on :8025), or Brevo SMTP to reach real inboxes (README) | `MAIL_DRIVER=memory` (integration), Mailpit service (E2E), a local fake Brevo (unit) | Brevo HTTPS API (`MAIL_DRIVER=brevo`) with a verified sender |
| Storage | local disk `./storage` | temp dir, or Postgres (`T-STORE-*`) | Postgres table `media_objects` |
| Tiles | OSM standard (attribution) | **local blank tiles** (no third-party traffic) | OSM standard (attribution); the CSP allows exactly the configured tile host |
| Geocoder | Nominatim via throttle | mock server | Nominatim via throttle |
| News | demo plus enabled sources | mock server | demo items and official announcements (external feeds off, Q4) |

### 6.3 Repository layout

```
mojgrad/
├─ apps/
│  ├─ api/                    Express API (+ jobs)
│  │  ├─ prisma/              schema.prisma, migrations/, seed/
│  │  ├─ prisma.config.ts
│  │  ├─ src/
│  │  │  ├─ app.ts            express app factory (used by tests)
│  │  │  ├─ server.ts         bootstrap, listen, graceful shutdown
│  │  │  ├─ config/           zod-validated env
│  │  │  ├─ core/             http, errors, auth, security, logging, db, storage, images, mail, jobs, geo, cache, openapi
│  │  │  ├─ modules/          one folder per domain module (§7.2)
│  │  │  └─ generated/prisma/ Prisma client output (git-ignored)
│  │  └─ test/                integration tests, factories, mock servers
│  └─ web/                    React SPA
│     ├─ public/              icons, manifest assets, blank test tiles
│     └─ src/                 (§8.1)
├─ packages/
│  └─ shared/                 zod schemas, enums, lifecycle table, scoring, KPI ids, constants (no Node/DOM deps)
├─ e2e/                       Playwright specs, fixtures, visual-audit script
├─ docker/                    Dockerfiles, Caddyfile, postgres init (roles, extensions)
├─ docs/
├─ .github/workflows/
├─ docker-compose.yml         dev infrastructure (postgres, mailpit, optional minio)
├─ docker-compose.prod.yml
├─ .env.example
├─ package.json               workspaces + root scripts
├─ tsconfig.base.json
├─ eslint.config.js
├─ CLAUDE.md
└─ PROJECT_SPEC.md
```

`packages/shared` is an internal package that exports TypeScript source. Vite and tsx consume it directly, and the production API bundle inlines it. **Rule:** shared code imports nothing from `node:*`, the DOM, Prisma or React.

---

## 7. Backend architecture

### 7.1 Layers and request pipeline

```
routes      → HTTP binding: path, method, auth guard, zod validation, OpenAPI registration
controller  → maps validated HTTP input to service calls and service results to DTOs
service     → business rules, policies, transactions, side effects (notifications, audit)
repository  → all Prisma / SQL access for the module (select only needed fields)
```

A single `defineRoute()` helper registers the Express handler **and** the OpenAPI operation from the same zod schemas, so docs cannot drift from validation (`API_DESIGN.md` §9).

Middleware order (top to bottom):

1. `requestId` (accepts a valid inbound `X-Request-Id` from the trusted proxy, otherwise generates a UUIDv7, and echoes it back)
2. `pino-http` logger (redaction, route pattern instead of raw URL, coarse coordinates)
3. `helmet` (API headers) and `trust proxy` (configured hop count)
4. body parsers with size limits (JSON 100 kB; multipart only on upload routes)
5. `session` (cookie → hashed token lookup → actor context, sliding idle expiry)
6. `originGuard` + `csrfGuard` on unsafe methods
7. rate limiters (global and per route)
8. routes (`/api/v1/*`, `/api/health*`, `/api/docs` when enabled)
9. 404 handler, then the central error handler (RFC 9457 Problem Details)

### 7.2 Module catalog

| Module | Responsibility | Depends on | Pri. |
|---|---|---|---|
| `auth` | Register, login, logout, session, CSRF token, verification, reset, sign-in with Google (OIDC, §11.4) | users, mail, audit | P0 |
| `users` | Profile, settings, sessions list, notification preferences, deletion, public profile, stats, recognitions (Phase 12.3) | cities, media | P0 |
| `cities` | Cities, city profile, grammar forms | — | P0 |
| `admin-units` | Administrative unit hierarchy, point-to-unit suggestion | cities | P0 |
| `institutions` | Institutions, departments, memberships, public profile stats, announcements (P1) | cities, admin-units, categories, audit | P0 |
| `categories` | Category catalogue | — | P0 |
| `media` | Upload pipeline, storage driver, variants, quarantine | storage, images | P0 |
| `reports` | Create, edit, delete, detail, feed, search, map bbox query, similar reports, follow, save | cities, admin-units, categories, media, audit | P0 |
| `votes` | Votes with transactional counters | reports | P0 |
| `comments` | Comments, replies, official responses | reports, institutions, notifications | P0 |
| `lifecycle` | State machine, status changes, history, assignment, triage, resolution feedback, reopen review | reports, institutions, media, notifications, audit, analytics-cache | P0 |
| `notifications` | Creation, listing, unread count, preferences, dedupe | users | P1 |
| `analytics` | Pulse, public KPIs, time series, categories, areas, density grid, municipal KPIs, CSV | reports (read-only SQL) | P0 pulse / P1 rest |
| `news` | Sources, provider adapters, refresh jobs, articles, merged feed | cities, institutions, jobs | P1 |
| `moderation` | Content flags, moderation actions, queue | reports, comments, media, audit, notifications | P1 |
| `admin` | Super-admin CRUD (cities, units, categories, institutions, users and roles, news sources), system stats | most modules, through their services | P1 |
| `audit` | Append-only audit writer and read API | — | P0 writer / P1 viewer |
| `geocoding` | Forward and reverse geocoding proxy, throttle, cache | geo core | P0 |
| `initiatives` | Initiatives, support, participation, updates | cities, media, notifications | P2 |
| `work` | Field workers (Phase 14.4, ADR 026): invitations, crews, tasks, completion photos, review; cancels tasks when a report closes, moves or loses its worker | institutions, lifecycle, media, mail, notifications, audit | P2 |

**Dependency rules.** Modules call each other only through exported service functions, never another module's repository. `audit` and `notifications` are leaf modules: they write rows and import no domain modules. Cycles are forbidden and enforced with an ESLint `import/no-cycle`-style rule or `dependency-cruiser`, decided in Phase 0.

### 7.3 Cross-cutting concerns

| Concern | Design |
|---|---|
| Config | `config/env.ts` parses `process.env` with zod at startup and fails fast with readable errors. Node's native `--env-file` loads `.env` (no `dotenv`). `prisma.config.ts` loads env explicitly (Prisma 7 does not). |
| Errors | `AppError` subclasses map to status codes. Prisma known errors are mapped (P2002 → 409, P2025 → 404). Unknown errors return a 500 with `requestId` only. Messages are localisable codes (`API_DESIGN.md` §2). |
| Actor context | `req.actor = { userId, role, emailVerified, memberships: [{institutionId, cityId, role, departmentId}] }`, loaded once per request with the session. |
| Policies | `core/auth/policies.ts` has pure functions (`canManageReport(actor, report)`, …) that are unit-tested exhaustively and called from services after loading the resource (`SECURITY.md` §5). |
| Transactions | `db.$transaction(async tx => …)`. Repositories accept `tx`. Row locks via `SELECT … FOR UPDATE` where documented (`DATABASE_DESIGN.md` §8). |
| Storage | `StorageDriver { put, delete, move, publicUrl }` with `LocalDiskStorage` (dev) and `S3Storage` (prod). Keys are random UUID paths, never user filenames. |
| Images | `core/images` pipeline (`SECURITY.md` §7): decode-validate → orient → strip → 400/800/1600 px WebP → 16 px placeholder. |
| Mail | `Mailer { send(template, to, data) }` with `smtp`, `memory` (tests) and `none` drivers. Templates are plain text plus simple HTML, in Bosnian. With SMTP the API verifies the connection and login at startup and logs the result (no credentials in the log). |
| Jobs | pg-boss in schema `pgboss`. Handlers are registered by modules (§7.4). Failed jobs stay visible to Super Admin. |
| Cache | An in-process TTL cache for public read models (cities, categories, pulse, analytics). Explicit invalidation on lifecycle events. A Redis adapter only when a second API instance exists (spec §5). |
| Geo | `core/geo` has bbox math, haversine distance, and point-in-polygon for unit suggestion (GeoJSON boundaries when available). |
| OpenAPI | Registry plus generator. `/api/v1/openapi.json` and `/api/docs` (Swagger UI) appear when `OPENAPI_DOCS_ENABLED=true`. |
| Time | `core/time` defines `now()` (injectable clock for tests), city time-zone helpers, and duration formatting for analytics. |

### 7.4 Background jobs

| Job | Schedule / trigger | Notes | Pri. |
|---|---|---|---|
| `media.purgeOrphans` | hourly | Deletes PENDING uploads older than 24 h (DB row and storage objects) | P0 |
| `sessions.purgeExpired` | daily | Deletes sessions expired more than 7 days ago, and used or expired auth tokens | P0 |
| `reports.scrubDeleted` | daily | Scrubs the content of author-deleted reports older than 30 days and deletes their images. Rows and history are kept. | P1 |
| `news.refreshSource` | per source (`refreshIntervalMinutes`, default 60) | Conditional GET, parse, dedupe, health tracking, exponential backoff | P1 |
| `notifications.purgeOld` | weekly | Read notifications older than 180 days | P1 |
| `mail.send` | on demand | Verification, reset and (P2) notification e-mails, with retry and backoff | P0/P2 |
| `analytics.reconcileCounters` | nightly | Recomputes vote, comment and follower counters and **logs** any drift (it does not hide drift silently) | P1 |

**Built so far (checked in the code on 2026-12-06):** only `media.purgeOrphans` runs as a scheduled pg-boss job (`purge-pending-uploads`, hourly; since Phase 12.1 it also purges PENDING initiative photos). E-mail goes out through `mailer.sendLater` from the request (in process, no queue job). `sessions.purgeExpired`, `reports.scrubDeleted`, `notifications.purgeOld` and `analytics.reconcileCounters` are **not built**; `news.refreshSource` is deferred with the external feeds (Q4). Until the reconciliation job exists, vote and initiative counters rely on their transactional maintenance alone (row lock plus delta, covered by the concurrency tests T-VOTE-03 and T-INIT-04).

---

## 8. Frontend architecture

### 8.1 Structure

```
apps/web/src/
├─ main.tsx
├─ app/            providers (QueryClient, Router, i18n, lazy Toaster), error boundary, session bootstrap
├─ routes/         route tree (lazy), guards (requireAuth, requireStaff, requireRole), route metadata
├─ layouts/        PublicShell, FocusedFlowLayout (wizard), AuthLayout, WorkspaceShell, AdminShell
├─ features/       auth, home, cities, reports (feed, detail, create, edit, mine, saved), map, analytics,
│                  news, notifications, profile, settings, institutions, workspace, moderation, admin,
│                  initiatives (P2), legal, system (404, 403, offline)
│                  each feature: pages/, components/, api.ts (query/mutation hooks), keys.ts, utils
├─ components/
│  ├─ ui/          shadcn-generated Radix primitives, restyled with tokens
│  ├─ brand/       Logo, mark, demo banner, simulation badge
│  └─ patterns/    StatusPill, CategoryGlyph, ReportCard (4 variants), VoteControl, Timeline, KpiTile,
│                  EmptyState, ErrorState, Skeletons, PageHeader, FilterBar, BottomSheet, ImageUploader,
│                  Gallery, LocationPicker, CitySwitcher, ConfirmDialog, OfflineBanner, DataTable
├─ lib/            api client (fetch + CSRF + Problem parsing), format (Intl bs-BA), geo, image compression,
│                  drafts (idb-keyval), search normalisation (from shared), cn()
├─ hooks/          useMediaQuery, useReducedMotion, useGeolocation, useOnlineStatus, useDebouncedValue
├─ i18n/           bs (default: the core that ships with the entry; areas/ holds the strings of lazily loaded pages), en (P2) resources, typed keys
└─ styles/         tokens.css (@theme), base.css
```

### 8.2 Route map

Bosnian, human-readable URLs. City-scoped pages live under `/:citySlug`. City slugs are validated against a **reserved list** shared with the backend (`prijave`, `prijavi`, `profil`, `admin`, …), so static routes never collide with city routes.

| # (spec §24) | Page | Path | Access | Layout |
|---|---|---|---|---|
| 1 | Landing: onboarding | `/` (guests; signed-in users are redirected to their city home), `/o-platformi` (everyone) | public | standalone, outside PublicShell (`DESIGN_SYSTEM.md` §12.8) |
| 2 | Login | `/prijavi-se` | guest | AuthLayout |
| 3 | Register | `/registracija` | guest | AuthLayout |
| 4 | Forgot password | `/zaboravljena-lozinka`, `/nova-lozinka?token=` | guest | AuthLayout |
| — | Verify e-mail | `/potvrda-emaila?token=` | public | AuthLayout |
| 5 | City selection | `/gradovi` | public | PublicShell |
| 6 | Personalised home | `/:citySlug` | public (personalised when signed in) | PublicShell |
| 7 | Interactive map | `/:citySlug/mapa` | public | PublicShell (full-bleed) |
| 8 | Community feed | `/:citySlug/prijave` | public | PublicShell |
| 9 | Report details | `/prijave/:number` | public (hidden content: author and staff only) | PublicShell |
| 10 | Create report | `/prijavi` | citizen | FocusedFlowLayout |
| 11 | Edit report | `/prijave/:number/uredi` | author, while SUBMITTED | FocusedFlowLayout |
| 12 | City overview | `/:citySlug/o-gradu` | public | PublicShell |
| 13 | City analytics | `/:citySlug/analitika` | public | PublicShell |
| 14 | Resolved issues | `/:citySlug/rijeseno` | public | PublicShell |
| 15 | Notice board and local news | `/:citySlug/oglasna-ploca` (`?prikaz=vijesti`: the news tab; `/:citySlug/vijesti` redirects here since Phase 14.3) | public | PublicShell |
| — | Institutions | `/:citySlug/institucije`, `/institucije/:slug` | public | PublicShell |
| 16 | Notifications / activity | `/aktivnosti` (tabs: Obavijesti, Praćeno) | citizen | PublicShell |
| 17 | User profile | `/profil` (own), `/korisnici/:userId` (public) | citizen / public | PublicShell |
| 18 | My reports | `/profil/prijave` | citizen | PublicShell |
| 19 | Saved reports | `/profil/sacuvano` | citizen | PublicShell |
| 20 | Account settings | `/postavke` (profil, sigurnost i sesije, obavijesti, privatnost, brisanje naloga) | citizen | PublicShell |
| 21 | Privacy policy | `/privatnost` | public | PublicShell |
| 22 | Terms of use | `/uslovi-koristenja` | public | PublicShell |
| — | Data sources & attribution | `/izvori-podataka` | public | PublicShell |
| 23 | Municipal dashboard | `/radni-prostor` | staff | WorkspaceShell |
| 24 | Report management | `/radni-prostor/prijave`, `/radni-prostor/prijave/:number` | staff (city-scoped) | WorkspaceShell |
| — | Operational map | `/radni-prostor/mapa` | staff | WorkspaceShell |
| 25 | Municipal analytics | `/radni-prostor/analitika` | staff | WorkspaceShell |
| — | Institution management | `/radni-prostor/institucija` | institution admin (P1) | WorkspaceShell |
| — | Activity history | `/radni-prostor/aktivnost` | staff | WorkspaceShell |
| 26 | Super-admin dashboard | `/admin` (+ `/admin/gradovi`, `/jedinice`, `/institucije`, `/korisnici`, `/kategorije`, `/izvori-vijesti`, `/audit`, `/sistem`) | super admin | AdminShell |
| 27 | Moderation | `/moderacija` | moderator, super admin | WorkspaceShell |
| 28 | Not found | `*` | public | PublicShell |
| 29 | Access denied | rendered by guards; `/zabranjen-pristup` | public | PublicShell |
| — | Offline fallback | served by the service worker | public | minimal |
| 12.1 | Initiatives | `/:citySlug/inicijative` (list), `/inicijative/:id` (detail), `/:citySlug/inicijative/nova` (start, signed in), `/inicijative/:id/uredi` (organiser) | public / signed in | PublicShell |
| 14.4 | My tasks (field worker) | `/zadaci` (list), `/zadaci/:taskId` (task, completion photos) | worker | PublicShell |
| 14.4 | Worker invitation | `/pozivnica?token=` | public (accepting: signed in, verified, the invited address) | AuthLayout |
| 14.4 | Field work | `/radni-prostor/radnici` (tasks of the staff's institutions, crews, invitations; `?prikaz=` filter, `?prijava=` opens the report sheet on its „Teren" tab) | staff (invitations: institution admin) | WorkspaceShell |
| dev | UI gallery | `/dev/ui` (excluded from production builds) | dev only | — |

Guards fetch the session once (TanStack Query `['session']`). Client guards are a UX convenience only. **Every rule is enforced by the API.**

### 8.3 Server state and caching

| Data | Query key | staleTime | Notes |
|---|---|---|---|
| Session | `['session']` | 5 min | Refetched on focus. Holds the CSRF token in memory only. |
| Cities, categories | `['cities']`, `['categories']` | 1 h | Also cached in the service worker (stale-while-revalidate, public) |
| Feed pages | `['reports', filters]` | 30 s | Infinite query with cursors |
| Map points | `['reports-map', bboxRounded, filters]` | 30 s | bbox rounded to tile-like steps so small pans reuse the cache. `placeholderData: keepPreviousData`. |
| Report detail | `['report', id]` | 30 s | Seeded from card data for instant navigation |
| Comments, history | `['report', id, 'comments']` … | 30 s | |
| Unread count | `['notifications', 'unread']` | — | Polls every 60 s while visible. SSE in P2. |
| Analytics | `['analytics', city, range]` | 5 min | |

Optimistic updates (with rollback and a toast on failure): vote, follow, save, mark notification read. Mutations invalidate their precise keys. A lifecycle change invalidates `report`, `reports`, `reports-map` and `analytics` for that city.

### 8.4 Forms and validation

React Hook Form + `zodResolver` with the **same zod schemas** the API uses (`packages/shared/schemas`). Server Problem responses that carry field errors map back onto form fields. The report wizard is one form validated per step (`trigger(stepFields)`). It persists a debounced draft to IndexedDB, photos included.

### 8.5 UI state

Filters, sort, search, map viewport and selected report live in the **URL search params**, so shareable links restore the same view. Ephemeral UI state (sheet snap point, open dialogs) uses local component state. Map ↔ list selection sync uses a small context.

### 8.6 Map architecture

- `react-leaflet` 5 with a `TileLayer` configured by env (`VITE_MAP_TILE_URL`, attribution, max zoom). The attribution is always visible.
- Data: `GET /reports/map?bbox=…` on `moveend` (debounced 250 ms). The server caps results at 2,000 points and returns `truncated: true` with the prompt "Približi mapu za sve prijave". Points are lightweight (`API_DESIGN.md` §6.3).
- Clustering: `react-leaflet-cluster` with `chunkedLoading`. Custom cluster icons show the count and a status ring (P1 polish).
- Markers: `divIcon` pins with the category glyph. Fill and badge show status, using **shape and badge, not colour alone**. Selected and hovered states are synced with the list.
- Desktop (≥ 1024 px): split view, a virtualised list (400–440 px) plus the map. Clicking a list item calls `zoomToShowLayer` and opens the preview. Clicking a marker scrolls to and highlights the list item.
- Mobile: a full-bleed map, floating controls (locate, reset, layers) at ≥ 44 px, and a **non-modal BottomSheet** with snap points (peek / half / full). Preview cards render in the sheet, never as Leaflet popups.
- Accessibility: markers are keyboard-focusable with full `aria-label`s. "Prikaži kao listu" switches to an equivalent list. Buttons offer an alternative to dragging the sheet (WCAG 2.5.7). A skip link jumps past the map.
- The Leaflet bundle is lazy-loaded per route. The home page shows a lightweight map preview that loads on viewport intersection.

### 8.7 PWA and offline

- `vite-plugin-pwa` (generateSW, as built in Phase 10): precaches only the **app shell** (index.html, the entry JS and CSS, the two Inter files Bosnian needs, icons, manifest, Aurora image; ~1 MB). Other hashed assets (route chunks) are cached on first use (cache-first). Offline navigations get the cached `index.html`; the SPA then shows its offline banner and error states (no separate offline page). Stale-while-revalidate only for **public, unauthenticated** GETs: `/api/v1/cities`, `/api/v1/cities/:slug`, `/api/v1/categories`. Rules: `apps/web/src/pwa/cache-policy.ts` (unit-tested). TanStack Query uses `networkMode: "offlineFirst"` so offline queries try once and can be answered from that cache.
- **Never cached by the service worker:** authenticated API responses, `/api/v1/auth/*`, map tiles (provider policy), uploads under `/media`. Verified in Chrome by T-PWA-02.
- Updates: `registerType: "prompt"`; a toast offers "Osvježi" (no automatic reload that could interrupt a report). The first install claims the open tab.
- Drafts: IndexedDB (`idb-keyval`) stores the form state and references to photos already uploaded (photos upload immediately, so adding photos is disabled offline with an explanation). The wizard says "Nije poslano. Sačuvano samo na ovom uređaju." while a draft exists and the device accepted it.
- An online/offline banner (`navigator.onLine`) in every shell. Submit is disabled offline, with a clear explanation. No background sync in P1. It is a P2 option where supported.
- Install: Chromium's `beforeinstallprompt` is captured at startup; a dismissible card on the city home and Settings → Aplikacija offer installation only when the browser can actually install (iOS gets the Share → Add to Home Screen steps).
- Web Push (Phase 14.6, ADR 028): the Workbox worker imports `public/push-sw.js` (`workbox.importScripts`). It shows each push as a notification (one per report or task: a newer one with the same tag replaces it) and, on a click, opens only a path on this site. Development has no Workbox worker, so the settings page registers `push-sw.js` alone. The precache is unchanged.

### 8.8 Performance budget (initial, revised after the Phase 1 measurement)

| Asset | Budget (gzip) |
|---|---|
| Entry JS for `/:city` (home) | ≤ 200 kB |
| Map route chunk (Leaflet + cluster + map UI) | ≤ 90 kB extra |
| Analytics route chunk (Recharts) | ≤ 130 kB extra |
| Workspace command centre (`/radni-prostor`, Phase 14.5; its map loads apart, only when opened) | ≤ 75 kB extra |
| CSS total | ≤ 35 kB |
| Fonts on first paint | ≤ 2 woff2 files (Inter latin + latin-ext, `font-display: swap`). Apple devices render the system SF Pro and normally need none. |
| Hero image | AVIF/WebP, responsive `srcset`, ≤ 120 kB at 390 px width |

---

## 9. Report lifecycle

```mermaid
stateDiagram-v2
  [*] --> SUBMITTED : citizen submits
  SUBMITTED --> UNDER_REVIEW
  SUBMITTED --> VERIFIED
  SUBMITTED --> REJECTED : reason required
  SUBMITTED --> DUPLICATE : canonical + reason
  UNDER_REVIEW --> VERIFIED
  UNDER_REVIEW --> REJECTED : reason required
  UNDER_REVIEW --> DUPLICATE : canonical + reason
  VERIFIED --> PLANNED
  VERIFIED --> IN_PROGRESS
  VERIFIED --> RESOLVED : public note
  VERIFIED --> REJECTED : reason (e.g. not in jurisdiction)
  VERIFIED --> DUPLICATE
  PLANNED --> IN_PROGRESS
  PLANNED --> RESOLVED : public note
  PLANNED --> VERIFIED : reason (plan cancelled)
  IN_PROGRESS --> RESOLVED : public note (+ evidence encouraged)
  IN_PROGRESS --> PLANNED : reason (rescheduled)
  RESOLVED --> REOPENED : staff decision or accepted reopen request, reason required
  REOPENED --> UNDER_REVIEW
  REOPENED --> VERIFIED
  REOPENED --> PLANNED
  REOPENED --> IN_PROGRESS
  REOPENED --> RESOLVED
  REOPENED --> REJECTED
  REOPENED --> DUPLICATE
  REJECTED --> UNDER_REVIEW : re-review, reason required
  DUPLICATE --> UNDER_REVIEW : unlinked, reason required
```

Rules (encoded once in `packages/shared/lifecycle.ts` and tested exhaustively):

- **Who:** only active staff of an institution in the report's city. Citizens never change status. The author may delete their own report while SUBMITTED, which is a soft delete, not a status.
- **Reasons:** required for REJECTED, DUPLICATE, REOPENED and every backward move. RESOLVED requires a public resolution note. Evidence photos are strongly prompted, and a per-city policy can make them mandatory.
- **DUPLICATE:** `duplicateOfId` must be in the same city, must not be the report itself, must not itself be a DUPLICATE (chain depth 1), and must not be REJECTED. Followers of the duplicate become followers of the canonical report.
- **Concurrency:** the request carries `expectedStatus`. The update is `WHERE status = expectedStatus`. Zero rows means 409.
- **Side effects, in one transaction:** a history row, `statusChangedAt`, `firstResponseAt` (first staff action), `resolvedAt` and `resolutionCycle` (on RESOLVED), notifications, an audit row, and analytics cache invalidation.
- **Resolution feedback:** after RESOLVED, any registered citizen may submit `CONFIRMED_RESOLVED` or `NOT_RESOLVED` (with a reason, optional photo) once per resolution cycle, within 30 days. `NOT_RESOLVED` items enter the staff queue. Accepting one performs RESOLVED → REOPENED, citing the feedback. Declining records a public response. Citizens never reopen directly.

---

## 10. Scoring and KPI definitions

### 10.1 Community support (popularity, public)

`support = upvotes − downvotes`. It is shown as "+12" with a breakdown ("15 podržava · 3 ne smatra prioritetom"). "Najpodržanije" sorts by `support DESC, upvotes DESC, createdAt DESC` over non-terminal reports. Copy states that a vote expresses **priority or relevance, not authenticity**, and a downvote never hides a report.

### 10.2 Operational priority (urgency, staff queue default sort)

```
severityEffective = report.severity (staff-assessed) if not UNASSESSED, else category.defaultSeverity
band              = { CRITICAL: 300, HIGH: 200, MEDIUM: 100, LOW: 0 }[severityEffective]
agePoints         = min(60, wholeDaysOpen)                          // open = not RESOLVED/REJECTED/DUPLICATE
supportPoints     = min(30, round(10 × log10(1 + max(0, support))))  // 1→3, 9→10, 99→20, 999→30
priority          = band + agePoints + supportPoints
```

Modifiers add up to at most 90, which is less than the 100-point gap between bands. **So a more severe band always outranks a less severe one,** and a dangerous problem with few votes can never fall behind a popular cosmetic one (spec §12). Within a band, older and better-supported reports rise. The UI explains each score ("Zašto je ovo prioritet?"). The score is computed in SQL at read time and never stored.

### 10.3 KPI definitions (identical across pulse, analytics and exports)

The period P = [from, to) is in the city's time zone. Cohort = reports *created* in P. HIDDEN (moderated) and DELETED reports are excluded from public figures and reported separately to staff.

| KPI | Definition |
|---|---|
| Active (snapshot) | status ∈ {SUBMITTED, UNDER_REVIEW, VERIFIED, PLANNED, IN_PROGRESS, REOPENED} |
| In progress (snapshot) | status ∈ {PLANNED, IN_PROGRESS} |
| Resolved (all time / in P) | status = RESOLVED / `resolvedAt` ∈ P |
| Total reported in P | count(cohort) |
| Resolution rate (cohort) | resolved ÷ (cohort − REJECTED − DUPLICATE). REJECTED and DUPLICATE counts and shares are shown next to it. |
| Average / median resolution time | mean / `percentile_cont(0.5)` of (`resolvedAt − createdAt`) for reports with `resolvedAt` ∈ P. N is always shown. Hidden when N < 5. |
| Top categories | count(cohort) by category |
| Most active areas | count(cohort) by the most specific administrative unit, with "Neodređeno" for unassigned |
| Time series | created per bucket (by `createdAt`) and resolved per bucket (by `resolvedAt`); day/week/month buckets in city time |
| Geographic concentration (heat map, Phase 12.2) | Visible, non-deleted reports with status ≠ DUPLICATE, counted per grid cell of about 300 × 300 m: row = `floor(lat / (300 / 111 320))`, column = `floor(lng / (row step / cos(city centre latitude)))`, so a cell is the same size anywhere in one city. Uses the map's status and category filters and a period on `createdAt` (or all time). Legend classes come from the counts themselves (`densityBreaks` in `packages/shared/density.ts`: at most 5, every count in exactly one class). The cell's area is the administrative unit with most of its reports. Server-side, at most 2000 cells (busiest first) with totals computed before the cap, and a text table alternative. „Mjesta s najviše prijava" lists cells of the selected period that have at least 2 reports. |
| Trend indicator | change vs the previous period of equal length, shown as "nedovoljno podataka" if the previous N < 5 |
| Avg age of unresolved (staff) | mean(now − createdAt) over Active |
| Awaiting first response (staff) | SUBMITTED, `firstResponseAt` null, age > 3 days |
| Overdue (staff) | Active and `estimatedResolutionAt` < now |
| Workload (staff) | Active count by assigned institution / department |
| Unassigned (staff, leadership; Phase 14.5) | Active with no current assignment (`ended_at` null) |
| Median time to first response (leadership; Phase 14.5) | `percentile_cont(0.5)` of (`firstResponseAt − createdAt`) for reports with `firstResponseAt` ∈ P. `firstResponseAt` is set by the first staff status change or official response. N is always shown; hidden when N < 5. |
| Reopen rate (leadership; Phase 14.5) | Of the transitions to RESOLVED recorded in P (`report_status_history`), the share whose report has a later transition to REOPENED. Hidden when there are fewer than 5 resolutions; the counts are always shown. |
| Citizen satisfaction (leadership; Phase 14.5) | CONFIRMED_RESOLVED ÷ all answers to „Je li riješeno?" given in P (`resolution_feedback.createdAt` ∈ P), whatever their review state. Hidden below 5 answers; the counts are always shown. |
| Per institution (leadership; Phase 14.5) | For every active institution of the city, by name: the reports assigned to it now (an assignment ends only on reassignment or unassignment, so a resolved report stays with the institution that resolved it): open, overdue, resolved in P, median resolution time (N ≥ 5). Volume and time only, never per person, never ranked. |
| Leadership scope (Phase 14.5) | The whole city, or one municipality: the MUNICIPALITY unit and every unit below it (`admin_unit_id` in its subtree). Areas list the top-level units (or the municipality's own units) with everything below them, plus one row for reports in no listed unit. |
| Staff area (Phase 15.2) | See §10.6: the jurisdiction units of the actor's institutions in the city and every unit below them; „Moje područje" = visible reports in the area or assigned now to those institutions. Its `open` is Active, `overdue` is Overdue, `resolved` is status = RESOLVED now, `total` is every status. |
| Command-centre feedback (staff; Phase 14.5) | Answers to „Je li riješeno?" given in the last 90 days on reports assigned now to the actor's institutions in the city, whatever their review state: confirmed, not resolved, and the share confirming from 5 answers; the five newest with a comment, never with the author. |

City Health Index (P2): a transparent weighted composite (resolution rate, median first response, median resolution time, reopen rate, backlog trend), named "Indeks uspješnosti rješavanja prijava". It shows its methodology, its data sufficiency, and why it changed. It never claims to measure quality of life.

### 10.4 Recognitions (Phase 12.3)

Unobtrusive recognition of constructive contribution (spec §8), computed on read from these facts and never stored: no points, no ranking, no notifications (Q14, Q15). The rules live in `packages/shared/recognitions.ts`; the API reads the facts in one query per profile (`apps/api/src/modules/users/profile-facts.ts`).

Only reports published under the person's name count: anonymous reports never reach a profile (AC-PROF-02), so they neither earn nor cost a recognition. Hidden reports never earn one. "Accepted" = `ACCEPTED_STATUSES` (VERIFIED, PLANNED, IN_PROGRESS, RESOLVED, REOPENED); "refused" = `REFUSED_STATUSES` (REJECTED, DUPLICATE); SUBMITTED and UNDER_REVIEW count for nothing yet.

| Recognition | Earned when |
|---|---|
| „Prvi korak" | at least 1 visible accepted report |
| „Riješeno uz tvoju pomoć" | 1, 5 or 20 visible reports resolved now (three levels; the highest reached is shown) |
| „Pouzdan izvor" | at least 5 visible accepted reports, and refused × 5 ≤ accepted + refused. Refused reports count even when hidden, so hiding one never improves the share. |
| „Provjerivač" | the person's resolution feedback is ACCEPTED on at least 3 different visible reports: a confirmation counts at once, a "not resolved" when staff uphold it; a declined or pending one does not count |
| „Organizator" | at least 1 visible initiative the person organised is COMPLETED |

The public profile shows the list only while it is public; the person always sees it on their own profile. Only the keys (and the resolved level) leave the server, never the counts behind them.

### 10.5 The city notice board (Phase 14.3)

`/:citySlug/oglasna-ploca` („Oglasna ploča") shows the institutions' official announcements grouped by where „now" falls in each one's validity window. The rule lives in `packages/shared/src/board.ts` (`announcementPhase`, `boardGroup`); the API's SQL mirrors it (T-BOARD-02 checks that they agree) and the web labels each card with the same rule and the server's `now`, so a card in „Sada na snazi" never says „Završeno".

| Group | Holds | Order | At most |
|---|---|---|---|
| „Sada na snazi" | at least one date, the start (if any) not after now, the end (if any) not before now: the window is closed at both ends | newest published first | 50 |
| „Uskoro" | the start after now (and not ended) | soonest start first | 50 |
| „Ostala obavještenja" | no dates at all | newest published first | 30 |
| „Arhiva" | ended within the last 30 days (`BOARD_ARCHIVE_DAYS`); collapsed on the page | most recently ended first | 20 |

- **Which announcements.** The same as `/news`: published (not drafts, not scheduled later), visible (not withdrawn or hidden by moderation), from an active institution of that city. The dates are instants entered as date and time in the city's time zone (the workspace form), so comparing instants compares city time; T-BOARD-01 checks the edges with Sarajevo times.
- **Filters.** Type and institution, in the URL (`vrsta`, `institucija`) and applied by the API to every group. The institution list holds the institutions with anything on the board, regardless of the filters.
- **City home.** „Obavještenja na snazi" shows up to three of „Sada na snazi" and links to the board; it stays hidden when nothing is in force.
- **News.** The labelled demo news moved to the board's „Vijesti" tab (`?prikaz=vijesti`). External feeds stay off (Q4, Q20; CLAUDE.md rule 6).
- **Not built (approved plan):** external feeds or scraping, comments on announcements, announcements on the main map.

### 10.6 A staff member's area (Phase 15.2)

A municipality's staff work on their municipality, so the workspace opens on it. The rule lives in `apps/api/src/modules/workspace/area.ts` (unit trees: `modules/admin-units/areas.ts`, shared with the city overview).

- **Area.** The active jurisdiction units (`institution_jurisdictions`) of the actor's institutions in the city, and every unit below them. When one of those institutions has no jurisdiction (a city-wide body), the whole city is the actor's and there is no area.
- **Named by** its top units: those not below another unit of the area („Centar", not also its local communities), in the city's unit order.
- **„Moje područje".** A visible report is in it when its `admin_unit_id` is in the area, or when it is assigned now to one of the actor's institutions in the city, wherever it is. A report without a unit is in it only when assigned.
- **Queue.** `area=mine` applies that rule together with every other filter, the search included. The web queue opens on it for staff with an area (`?podrucje=moje`, the default); „Cijeli grad" is `?podrucje=grad`. The command centre's city-wide tiles and lists link to „Cijeli grad", so their counts match the queue.
- **Command centre.** „Moje područje" replaces the institutions' block for staff with an area: total, open, overdue and resolved (§10.3 „Staff area"), the count per status with closed ones, and a map of the open ones. Every figure and status links to the queue on the area.
- **„Uvid".** The city overview (§10.3 „Leadership scope") opens for the city's staff too, read-only. Without `unit` or `scope`, staff whose institutions in the city are all municipal services open on their municipality; everyone else on the whole city. Leadership in the city decides first.
- **Not built:** area outlines on the map (the units have no boundary data).

---

## 11. External integrations

All of them are **non-essential**. Their failure degrades one feature with a clear message. It never breaks a page.

### 11.1 Map tiles (verified 2026-11-29 on provider pages, re-verify before production)

| Use | Provider | Key facts |
|---|---|---|
| Development and demo | OSM standard tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) | Attribution "© OpenStreetMap contributors" visible on the map. Valid Referer (browser default policy). No prefetch, bulk download or offline use. Best effort, no SLA. Access "may be withdrawn". **Not for production.** |
| Production, preferred | CARTO basemaps (raster) | Free tier allows commercial use up to a stated monthly volume (page read via a summariser). A key is required (no key gives a watermark). Attribution "© OpenStreetMap © CARTO". Verify the full terms before committing. |
| Production, alternatives | MapTiler / Stadia (free tiers worded non-commercial), Thunderforest (paid), self-hosted tiles | Choose at deployment time, by config only |
| Tests and CI | Local blank tiles from `apps/web/public/test-tiles` | No automated traffic to third-party tile servers |

### 11.2 Geocoding

| Use | Provider | Rules we implement |
|---|---|---|
| Development and demo | Nominatim public API | **1 request/s for the whole application** (a server-side queue rejects with 503 after 3 s of waiting). An identifying `User-Agent`, set by the operator via `GEOCODER_USER_AGENT`, never a personal e-mail hard-coded. Results cached (30 days forward, 90 days reverse keyed by 4-decimal coordinates). **No search-as-you-type.** Search runs on submit only. Reverse geocoding only for the single point a user chose, never grids or seeds. Attribution shown. |
| Production | Geoapify (free tier allows production within limits, per its pricing page), paid OpenCage (allows permanent storage), or self-hosted Nominatim | Same `Geocoder` interface: `search(q, cityBbox)`, `reverse(lat, lng)` |

Searches are restricted to the selected city (`viewbox` + `bounded=1`, `countrycodes=ba`, `accept-language=bs`).

### 11.3 News sources (verified 2026-11-29 by fetching each feed)

| Source | Feed | Finding | Proposed default |
|---|---|---|---|
| Grad Mostar | `mostar.ba/feed/` | Recent, 10 items, excerpt plus full text, no images. Official domain to confirm. | Headline + link |
| Općina Novi Grad Sarajevo | `novigradsarajevo.ba/feed/` | Recent, full HTML with images | Headline + link |
| Općina Stari Grad Sarajevo | `starigrad.ba/feed/` | Recent, excerpt plus full text | Headline + link |
| Grad Zenica | `zenica.ba/feed/` | Recent | Headline + link |
| Grad Banja Luka | `banjaluka.rs.ba/feed/` | Recent, Cyrillic, **pubDate uses Serbian day/month names** (needs a custom date parser) | Headline + link |
| Grad Trebinje | `trebinje.rs.ba/feed/` | Recent | Headline + link |
| Grad Doboj | `doboj.gov.ba/feed/` | Last item 18 Nov 2026 | Headline + link (monitor freshness) |
| Grad Bijeljina | `gradbijeljina.org/rss/` | Malformed: relative links, no pubDate, date only in description | Adapter options, or skip |
| Grad Tuzla | `grad.tuzla.ba/feed/` | Stale (29 Oct 2026). **Footer expressly forbids reproduction without written permission.** | **Disabled until permission is granted** |
| Kanton Sarajevo Vlada | `vlada.ks.gov.ba/rss.xml` | Stale (Mar 2026) | Disabled |
| KJKP GRAS | `gras.ba/feed/` | Recent service notices | Headline + link |
| ViK Sarajevo | `vik.ba/feed/` | Recent outage notices. Titles often just "OBAVIJEST!" | Headline + link with a source-labelled fallback title |
| Vodovod Banja Luka | `vodovod-bl.com/feed/` | Recent service information | Headline + link |
| Grad Sarajevo, Centar, Novo Sarajevo, Bihać, Brčko, Prijedor (official) | — | No feed found | Covered by official announcements and demo items |
| News APIs | World News API | The only API with confirmed BiH coverage (`ba`, 13 sources). The free plan requires a backlink. Commercial terms unconfirmed. | Optional provider, off by default |
| | NewsAPI.org, GNews (free), Google News RSS | Dev-only, non-commercial, or terms prohibit display | Not used |

No verified source grants an explicit reuse licence. Every one carries a generic "all rights reserved" footer. **Policy:** store and show only the title, source, date, city and link (no full text, no feed images). Excerpts or images only after recorded permission (`NewsSource.permissionStatus = GRANTED`). Sources flagged `reuseProhibited` cannot be activated without permission. Permission requests should go out before any production launch.

Design: `NewsProvider` interface (RSS/Atom adapter with per-source parser options for date locale, relative-link resolution and date extraction; optional World News API adapter). Fetching goes through an SSRF-guarded HTTP client with timeouts, a size cap, conditional GET and per-host rate limits. URL-hash deduplication. Per-source health: `lastSuccessAt`, `consecutiveFailures`, backoff. The news page **merges** external headlines, **official announcements** from institution profiles (first-party, P1) and **demo items** (labelled "Demo").

### 11.4 Sign-in with Google and e-mail delivery (owner decisions 2026-12-05)

| Use | Provider | Rules we implement |
|---|---|---|
| Sign-in | Google (OpenID Connect) | Optional: on only when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set; the button is hidden otherwise (`/meta`). Authorization code + PKCE + state + nonce; the ID token comes straight from Google's token endpoint over TLS, so no signing-key download (OIDC Core 3.1.3.7). Only a verified e-mail links to an existing account. If Google is down, e-mail and password sign-in still works. Details: `SECURITY.md` §3.7. Tests use a local fake (`apps/api/test/helpers/fake-google.ts`, `e2e/support/fake-google.mjs`), never Google. |
| E-mail | Brevo SMTP (`smtp-relay.brevo.com:587`, STARTTLS) | Plain SMTP through the existing nodemailer adapter, so any SMTP provider works by env alone. The API checks the connection at startup and logs „e-mail delivery ready" or the SMTP error code (never the credentials). Development and tests use Mailpit. Without the sender's own domain (SPF/DKIM), some inboxes may file messages as spam. On the hosted demo Render's free plan blocks SMTP ports, so `MAIL_DRIVER=brevo` sends through Brevo's HTTPS API (`POST /v3/smtp/email`, API key in a header) and the startup check calls `GET /v3/account`. Brevo's IP restriction must allow Render's addresses (`OPERATIONS.md` §3). Tests use a local fake Brevo server. **Design (Phase 14.1):** one Gmail-first layout for every e-mail (`core/mail/templates.ts`): tables with inline styles only, no SVG, scripts or web fonts, under Gmail's 102 kB clipping limit. The logo travels inside the message as an inline PNG (`cid:`), so it shows without a public site; the Brevo HTTPS driver sends no attachments and drops that image, leaving the text wordmark. Expiry and change times are written in the city's time zone (`Europe/Sarajevo`), e.g. „Link vrijedi do petka, 12. decembra 2026. u 14:35". |

### 11.5 City air quality (WAQI, Phase 14.2, owner decision Q16)

| Use | Provider | Rules we implement |
|---|---|---|
| „Zrak danas" on the city home and `/:city/zrak` | World Air Quality Index project (WAQI), JSON API `api.waqi.info` (`aqicn.org/json-api/doc`) | **On only when `WAQI_TOKEN` is set** (`/meta` `airQuality`). Without it the card, the page and the job do not exist, and the endpoint answers `off`. **Official stations only:** `GET /map/bounds?latlng=<the city's box>&networks=official`, keeping the stations whose position is really inside the box (WAQI's box search also returns some just outside), at most 12 per city, then `GET /feed/@{uid}/` for each. Only city boxes from the database are sent, never a user's location. The token travels in the query string (WAQI's scheme), so request URLs are never logged. WAQI's errors arrive with HTTP 200 and are logged by code only (`invalid_key`, `over_quota`, `unknown_station`, …). Timeout 5 s per request. Tests use local fakes (`apps/api/test/air-quality.int.test.ts`, `e2e/support/fake-waqi.mjs`), never WAQI: `test/env.ts` drops a developer's token and the e2e API gets a fake one. |

- **What is shown.** Indices on the US EPA scale as aqicn.org publishes it (0–50 „Dobar" up to 301+ „Opasan", `packages/shared/src/air-quality.ts`), not concentrations. The values per pollutant (PM2,5, PM10, NO₂, O₃, SO₂, CO) are indices on the same scale. Weather values in the same list are dropped. The measurement time comes from `time.iso` (or `s` with `tz`). `time.v` is the local time written as if it were UTC and is never used. A reading measured more than 3 hours ago is marked („Mjerenje starije od 3 sata") and left out of the home card's value. A station without a current index (`"-"`) says „Nema trenutnog indeksa".
- **Cache, no archive.** One row per station with its latest reading (`air_quality_stations`) and one row of fetch state per city (`air_quality_city_states`). A refresh replaces the city's rows in one transaction and deletes the stations that left the box, so no history exists anywhere. While the API runs, a job refreshes every active city at :05 and :35 (`air-quality-refresh`). A page that finds a city's cache 30 minutes old starts a refresh: one per city at a time, shared by concurrent requests. A cache younger than 3 hours is served while the refresh runs; an older one makes the request wait up to 8 s. After a failed refresh nobody asks WAQI again for 5 minutes. A cache older than 3 hours is never served: the card and the page say „Podaci o zraku trenutno nisu dostupni". So the readings are normally at most 30 minutes old, and up to 3 hours old only while WAQI fails.
- **Load.** On 2026-12-11 the 11 city boxes held 13 official stations: Sarajevo 5, Tuzla 3, Zenica 3, Mostar 1, Bihać 1, and none in Banja Luka, Bijeljina, Brčko, Doboj, Prijedor and Trebinje. One round is 11 + 13 = 24 requests, so 48 rounds a day are about 1,150 requests, far below WAQI's quota.
- **WAQI's terms** (`aqicn.org/api/tos`, `aqicn.org/data-platform/tos`, read 2026-12-11) and what we do about each:
  - attribution to WAQI and to the agency that measured, with links, on every display: the card and the page carry a source line, and every station card lists its own sources;
  - „Podaci nisu u potpunosti provjereni" on every display;
  - no redistribution as cached or archived data: only the latest reading, no history, no export;
  - no official comparisons, rankings or reports: stations are listed by name. The home card shows the city's highest current value and its station, as the approved plan says; nothing lists stations or cities in order of pollution. No forecasts (model data, Q16) and no estimates for cities without a station;
  - free with a personal token, never in a paid product. **Public use by a non-profit needs a prior e-mail to WAQI.** The app stays on localhost (Q22), so it is not public use. Before any public deployment, e-mail WAQI first or leave `WAQI_TOKEN` empty (`OPERATIONS.md` §1.4).
- **WAQI data quirks seen on 2026-12-11.** Station 12656 „Visoko centar" is listed at Zenica's coordinates (44.199, 17.913), so it falls inside Zenica's box and shows there under its own name. Two of Zenica's stations (9267, 9268) and one of Tuzla's (9321) had no current index.


### 11.6 Web Push (Phase 14.6, owner decision Q21)

| Use | Provider | Rules we implement |
|---|---|---|
| „Obavještenja na telefonu" | The browser's own push service, which the browser chooses: Google's (FCM) for Chrome, Mozilla's for Firefox, Apple's for Safari, Microsoft's (WNS) for Edge on Windows | **On only when `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` are set** (`npm run push:keys`). Every message is encrypted for the browser (RFC 8291) and signed with our VAPID key (RFC 8292). The API posts only to the services' own hosts (`SECURITY.md` §15). |

- **The allowlist.** `fcm.googleapis.com`, `updates.push.services.mozilla.com`, one label under `.push.apple.com` and one under `.notify.windows.com`, over https on the default port, without credentials or a fragment. Taken on 2026-12-13 from Pushpad's overview of the browser push services and a Stack Overflow answer that lists their endpoints. A browser whose service is not on the list gets 422 `PUSH_ENDPOINT_NOT_ALLOWED`, and the settings say so. Tests add exact `host:port` pairs with `PUSH_TEST_ENDPOINT_HOSTS`, which production refuses to start with.
- **What a push service sees.** That we send a message, when, how large, its urgency, an opaque 32-character topic (an HMAC of the message's tag, so not „prijava-12") and our VAPID public key and subject. Never the content.
- **Messages.** A title, one short line and a path in the app (`apps/api/src/modules/push/push-messages.ts`), a few hundred bytes before encryption (the limit is 3,993). TTL 24 hours: what waited longer in the outbox is dropped, not sent late. Urgency normal, high for the test message.
- **Delivery is not guaranteed.** A push service may drop a message to a browser that stays offline past the TTL, and phones may delay pushes to save battery. The in-app notifications (polled every 60 s) stay the record.
- **VAPID subject.** `VAPID_SUBJECT`, else `APP_ORIGIN`. RFC 8292 asks for an https: or mailto: contact, so production refuses anything else; Apple's service also refuses a localhost subject. Never a personal address.

---

## 12. Spatial strategy

- **Now:** `latitude` / `longitude` as `double precision` with CHECK ranges and a B-tree index. Bbox queries use range predicates. Distance uses haversine in SQL after a bbox prefilter. Density grids use `floor(lat / cell)` grouping. That is adequate for tens of thousands of reports per city.
- **Upgrade trigger:** more than about 250k reports, polygon-heavy features (official unit boundaries, point-in-polygon in SQL), or measured p95 above target.
- **Upgrade path:** switch the image to `postgis/postgis:17-3.7`. Add `geom geography(Point, 4326)` generated from lat/lng plus a GiST index in a raw migration. Declare it in Prisma as `Unsupported("geography(Point,4326)")`. Port bbox, nearby and grid queries to `ST_MakeEnvelope`, `ST_DWithin` and `ST_SnapToGrid`. API contracts stay unchanged.

---

## 13. Observability and reliability

| Concern | Design |
|---|---|
| Logs | pino JSON to stdout: `time, level, msg, requestId, userId, method, route (pattern), status, durationMs`. Redaction covers `password`, `token`, `cookie`, `authorization`, `x-csrf-token` and e-mail fields. Query coordinates are rounded to 2 decimals. |
| Request IDs | `X-Request-Id` on every response, and `requestId` in every Problem body, so a user can quote it to support |
| Health | `GET /api/health` (liveness), `GET /api/health/ready` (DB `SELECT 1` with a 2 s timeout) → 200/503. Render checks the liveness path (a database probe every few seconds would keep Neon awake); the image's `HEALTHCHECK` uses it too. Migrations are checked at start instead: the container stops if `prisma migrate deploy` fails. |
| Metrics | Duration logged per request. An in-memory rolling p50/p95 per route, exposed to Super Admin at `/admin/sistem` (P1). |
| External failures | Each integration call logs `{integration, outcome, durationMs}`. News source health is persisted. Geocoder errors become a friendly 503 Problem. |
| Jobs | The pg-boss failed-job archive is visible to Super Admin, with retry and backoff per job type |
| Shutdown | SIGTERM → stop accepting connections → drain (10 s) → stop pg-boss → disconnect Prisma |
| Backups | Hosted demo: Neon's point-in-time restore within the free plan's history window, plus a logical `pg_dump -Fc` (owner role, without the `pgboss` and `ratelimit` schemas) before each presentation and before risky deploys, kept off the server. Media are rows in the same dump. Restore drill: `OPERATIONS.md` §6, last run 2026-12-06 on a local Postgres 17 copy. Scheduled, encrypted backups with retention tiers (`DATABASE_DESIGN.md` §14) are not built. |

---

## 14. CI/CD

GitHub Actions (`.github/workflows/ci.yml`; actions are pinned by tag until the repository is on GitHub, then by commit SHA, `SECURITY.md` §14):

1. **quality:** `npm ci` → Prisma generate → lint → typecheck → unit tests → OpenAPI drift check.
2. **integration:** the API integration suite against a `postgres:17` service container with the same roles as local development.
3. **build:** production build, the bundle budgets (`npm run perf:bundle -- --strict`: the size table goes to the job summary, an exceeded budget fails the job), then `npm audit --omit=dev --audit-level=high`.
4. **docker:** builds the production image, starts it against a fresh `postgres:17` with a Neon-like owner role (CREATEROLE, no superuser), runs `scripts/docker-smoke.sh` (web app, headers, API, demo data), checks that only the runtime role is connected and that the API's environment holds no owner credentials, then restarts the container to prove that a second start keeps the data.
5. **Deploy:** Render builds `main` from `render.yaml` only after the commit's checks pass (`autoDeployTrigger: checksPass`). Migrations run at container start, so they must stay backward compatible with the version still serving (`OPERATIONS.md` §2).

Not in CI yet: the Playwright suite (it runs locally against the installed Chrome, `TESTING.md`) and Lighthouse CI (run by hand, `PERFORMANCE.md`). Dependency updates are manual: there is no Dependabot or Renovate configuration.

---

## 15. Architecture decision log

| ADR | Decision | Rationale |
|---|---|---|
| 001 | Modular monolith, one API process (+ in-process workers) | Spec §6. Lowest operational cost, clear module boundaries. |
| 002 | Same-origin deployment behind Caddy (amended by ADR 024: on the hosted demo the API serves the web app itself) | No CORS, first-party cookies, simple CSRF |
| 003 | Custom DB-backed sessions (random 256-bit token, SHA-256 stored) | Revocation, session list, idle and absolute timeouts, hashed at rest. Express-session stores raw IDs. |
| 004 | Origin check + per-session synchronizer CSRF token | Defense in depth beyond SameSite. Covers login CSRF. |
| 005 | Shared zod schemas drive validation, forms and OpenAPI | One contract, no drift |
| 006 | Hierarchical `AdministrativeUnit` instead of fixed Municipality/Settlement tables | Spec §4: heterogeneous structures |
| 007 | Institutions + memberships, no shared logins | Addendum A plus accountability |
| 008 | lat/lng now, PostGIS-ready | Spec §5. §12 upgrade path. |
| 009 | Denormalised counters with transactional maintenance | Feed sorting performance. Reconciled nightly (`DATABASE_DESIGN.md` §7). |
| 010 | pg-boss for jobs, no Redis | Spec §5 (Redis only when needed). Failed-job history (spec §33). |
| 011 | Local-disk / S3 storage driver (amended by ADR 024: local disk or Postgres; S3 not built) | Spec §5 |
| 012 | Prisma 7.10.1, TS 6.0.3, ESLint 9 pinned | Verified compatibility (§5) |
| 013 | Custom BottomSheet (no vaul) | vaul is unmaintained |
| 014 | Headline-only news by default, official announcements as first-party source | Verified licensing situation (§11.3) |
| 015 | OSM tiles and Nominatim for demo only, configurable providers for production | Provider policies (§11) |
| 016 | Bosnian URLs, English code and API | Spec §31 (Bosnian UI), engineering convention |
| 017 | Problem Details (RFC 9457) error format | Standard, machine-readable codes plus localisable messages |
| 018 | UUIDv7 primary keys + public sequential report numbers | Index locality, unguessable resource IDs, shareable short refs |
| 019 | Visual direction v2 "Fairy" (2026-11-30): the owner's palette as accessible tonal scales, system SF Pro / Inter typography, CSS-only 3D and animated gradients, floating pill navigation, guest onboarding | The owner asked for a complete restyle. Details below. |
| 020 | Sign-in with Google (2026-12-05): OIDC code flow with PKCE, written against the platform's `fetch` and `crypto` without an OAuth library; one account per e-mail (a verified Google e-mail links to an existing account); a new person confirms or edits a suggested nickname; Google-only accounts have no password | Owner request and answers (§16 Q8–Q10). No new dependency to vet, the flow is short and fully tested against a local fake. Linking by verified e-mail avoids duplicate accounts. The nickname step keeps real names out of public view unless the person wants them. |
| 021 | Brevo SMTP for real inboxes (2026-12-05) through the existing SMTP adapter, with a startup connection check | Owner's choice. No provider SDK, so switching providers is an env change. The startup check makes a wrong key visible at once instead of at the first registration. |
| 022 | No 3D effects and a swoosh logo (2026-12-06): every CSS 3D shape is removed and nothing replaces it; the aurora stays; the logo mark becomes a swoosh that opens into a leaf, with a sparkle. Amends ADR 019. | Owner request. Details below. |
| 023 | Development-only allowance for local-network origins in the origin guard (2026-12-06): with `NODE_ENV=development`, unsafe requests from `localhost`, `127.0.0.0/8`, `10/8`, `172.16/12` and `192.168/16` pass the origin check; every other environment still requires `Origin` = `APP_ORIGIN` | The owner opened the dev server through `127.0.0.1` and a LAN address (to test on a phone) and every sign-in failed with 403 `ORIGIN_NOT_ALLOWED`. Browsers set `Origin` to the page's own origin, so a public website cannot pass as a local address (only IP literals and `localhost` count; host names such as `*.nip.io` are refused). The per-session CSRF token and SameSite=Lax still apply, and every other environment keeps the strict check (`SECURITY.md` §4). |
| 024 | Free hosting on Render and Neon (2026-12-06): one Docker web service serves the API, the web app and media on one origin; Neon's free Postgres 17; media in Postgres; e-mail through Brevo's HTTPS API; the container provisions the runtime role, migrates and seeds an empty database when it starts | Owner's answer to Q7 (free hosting, Render or Railway). Details below. |
| 025 | A tree-and-home logo (2026-12-11): the mark becomes a tree whose crown holds a home and whose trunk becomes a path; tile, gradient, sizes and clear space stay. Amends ADR 022. | The owner sent a reference picture and asked for it in the app's colours. Details below. |
| 026 | Field workers (2026-12-11): a `WORKER` membership role without staff authority, granted by the institution's admin through an e-mail invitation (or by a Super Admin); officers give workers tasks on reports and approve their completion photos, which resolves the report. Amends rule 4. | The owner's answer to Q18. Details below. |
| 027 | City and municipal leadership (2026-12-12): a read-only `LEADERSHIP` membership role without staff authority, granted only by a Super Admin and only in a city administration, municipality or district government; it opens the city overview `/radni-prostor/grad`, which a Super Admin may open for any city | The owner's answer to Q17 (both dashboards). Details below. |
| 028 | Web Push (2026-12-13): our own RFC 8291 encryption and RFC 8292 VAPID on `node:crypto` instead of the `web-push` package; an outbox flag on notification and announcement rows, drained by an in-process loop, instead of a pg-boss job per event; posts only to the push services' own hosts | The owner's answer to Q21, and the dependency check the plan asked for. Details below. |
| 029 | Each role in its own interface (2026-12-13): an account with any membership (staff, `WORKER`, `LEADERSHIP`) is an institution's account; it starts in its own interface (workspace, city overview or tasks), reads the public app in a viewer mode and takes no part as a citizen (403 `INSTITUTION_ACCOUNT`); official answers become a rule of their own | Accepted |

### ADR 019: Visual direction v2 "Fairy" (2026-11-30)

**Context.** After Phase 1 the project owner asked for a complete restyle so the product no longer looks AI-generated: an Apple-type design with Duolingo-style UX; rotating 3D effects and a turning blur gradient; an iPhone-like, slightly bolder font; a new palette from a board called "Fairy" (`#A163F7` purple, `#6F88FC` periwinkle, `#45E3FF` aqua, and a fourth swatch labelled `#FF7582` coral but displayed as cream); analytics in the main navigation; a pill-shaped bottom bar instead of a full-width one; and a first screen that explains the app in a few animated steps, with a „Prijavi se" button that leads to the home page. References: a Dribbble app UI ("SubPilot") and Duolingo's screens. The request overrides the visual guidance of spec §21 (the spec colours, "moderate radii", "avoid glassmorphism and gradients") and changes parts of spec §22 and §23.

**Decision.**

- **Palette:** each anchor becomes a tonal ramp (Brand, Iris, Aqua, Coral), plus Cream for warm surfaces, Ink neutrals tinted toward the board's navy, and functional green, amber, orange and olive for meaning. The bright originals are decorative only; text-bearing fills use the 600+ steps. The stock Tailwind palette is reset so off-palette colours cannot be used.
- **Typography:** the system SF Pro on Apple devices, self-hosted Inter Variable with optical sizes everywhere else (Apple's licence does not allow serving SF Pro as a web font to other devices). Manrope is dropped. Body weight 450, headings 700–800 with negative tracking.
- **Effects:** an animated aurora (a rotating conic gradient and drifting light pools) and CSS-only 3D shapes (perspective + `preserve-3d`, transform-only keyframes) instead of a WebGL library such as three.js. This protects mobile performance and battery and keeps the effects out of the bundle budget (§8.8). 3D appears on the onboarding and auth pages, plus small accents on highlight cards. *Amended by ADR 022 (2026-12-06): the 3D shapes were removed; the aurora stays.*
- **Navigation and controls:** a floating glass pill nav on phones (Početna, Mapa, „+", Analitika, Profil; notifications move to the header bell), a floating glass sidebar on desktop, capsule buttons with a pressable lip, white cards on a grey-blue canvas.
- **First run:** a guest onboarding at `/` (four illustrated steps, „Započni" / „Prijavi se"). The city home is rebuilt around a greeting, a KPI card and a quick-report card.

**Consequences.**

- Contrast rules: text only on 600+ fills and steps; the bright originals, `--gradient-brand` and `--gradient-sunset` never carry text; focus indicators and glyphs on solid status fills must reach 3:1, so IN_PROGRESS and DUPLICATE solids take dark glyphs. Verified pairs are listed in `DESIGN_SYSTEM.md` §2.1.
- Motion obligations: all ambient motion is static under `prefers-reduced-motion` or the in-app „Smanji animacije" switch; auto-advancing content needs a pause button (WCAG 2.2.2); 3D stays off task screens (forms, wizard, map, lists, detail, workspace).
- Spec deviations, accepted by the owner's request: spec §21's visual guidance; spec §22's „Aktivnosti" tab gives its place to „Analitika" (notifications stay one tap away behind the header bell); spec §23's photo hero gives way to the greeting and highlight cards.
- Docs and tokens updated: `DESIGN_SYSTEM.md` v2 (palette, type, shape, effects, components, blueprints 12.1, 12.6 and 12.8, rubric) and `apps/web/src/styles/index.css`; in this document, the fonts rows in §5.2 and §8.8 and the landing route in §8.2. Visual QA gates use the updated rubric (`DESIGN_SYSTEM.md` §15).

### ADR 022: No 3D effects and a swoosh logo (2026-12-06)

**Context.** After using the v2 screens, the owner asked to get rid of "the awful 3D effects" and to replace the logo (a map pin with a bridge-arch window) with something in a "swoosh, cleaning, eco" style. A Duolingo-like mascot (a cat) was tried in place of the 3D shapes the same day; the owner rejected it as pointless and asked to keep the previous design and only remove every 3D effect, everything that spins.

**Decision.**

- Delete the CSS 3D layer (`components/effects/Scene3D.tsx`: the extruded pin, the orbs, the tumbling ring, the glass cube and the auth hero scene) with its keyframes (`float-y`, `spin-y`, `tumble`) and the `.preserve-3d` / `.backface-hidden` utilities. Nothing replaces it: the onboarding stage shows the step illustration alone, the desktop auth panel keeps the logo, slogan and benefit points, and the home highlight cards keep their content.
- No mascot.
- Keep the aurora (a flat, blurred colour field that turns and drifts slowly). It is not 3D and belongs to the design the owner asked to keep.
- The logo mark becomes a swoosh that sweeps up and opens into a leaf with its vein, plus a four-point sparkle: cleaning up, a greener city. Tile, gradient, sizes and clear space stay as they were. The favicon and app icons are regenerated from the same paths (`apps/web/scripts/generate-icons.mjs`).

**Consequences.**

- Fewer animated layers on the onboarding, auth and home pages (not re-measured; `PERFORMANCE.md` records the earlier measurements). No dependency change.
- The "Most" (bridge) idea stays in the brand story and copy, no longer in the mark (`DESIGN_SYSTEM.md` §1.1).
- Docs updated: `DESIGN_SYSTEM.md` v2.1 (§1.1, §1.5, §2, §7, §8.2, components, blueprints 12.1 and 12.8, rubric item 5), `VISUAL_AUDIT.md`, `PERFORMANCE.md`; the in-app „Smanji animacije" hint no longer mentions 3D.

---

### ADR 024: Free hosting on Render and Neon (2026-12-06)

**Context.** The owner chose free hosting (Q7). Render's free web service (checked in Render's docs, 2026-12) runs Docker images but has no persistent disk, no pre-deploy command, no shell or one-off jobs, blocks outbound SMTP ports (25, 465, 587), sleeps after 15 minutes idle and may restart at any time. Render's own free Postgres expires 30 days after creation. Neon's free plan keeps a Postgres 17 database without expiry, scales the compute to zero after 5 minutes idle and lets the owner role create roles.

**Decision.**
- One Docker image (`Dockerfile`, `render.yaml`): the API process serves the built web app with its own security headers and CSP, `/api` and `/media`. No Caddy.
- Neon free Postgres 17 in Frankfurt, next to the Render service. The container's start step (`apps/api/scripts/prepare-production.ts`) provisions the least-privilege role `mojgrad_app` with a generated password, applies migrations and loads the demo data into an empty database; the API then runs as `mojgrad_app` only.
- Media in a Postgres table (`media_objects`, `STORAGE_DRIVER=database`): a demo's photos fit in the free plan's storage, while object storage would add a provider, a key and a bucket policy.
- E-mail through Brevo's HTTPS API (`MAIL_DRIVER=brevo`), because SMTP ports are blocked.

**Consequences.** The first request after an idle period waits about a minute (`PRESENTATION.md` tells the presenter to wake the app first). Restarts repeat the idempotent start step. Migrations run before the new version serves, so they must stay compatible with the version still running. The start step re-applies the append-only and no-delete grants after a restore. Another host or a paid plan needs no code change: the same image runs anywhere with `MIGRATOR_DATABASE_URL` and `MOJGRAD_APP_PASSWORD`, or with `DATABASE_URL` alone when migrations run elsewhere.

### ADR 025: A tree-and-home logo (2026-12-11)

**Context.** The owner sent a picture of a green tree whose crown holds a small house, with a trunk that curves into a path along the ground. They asked for it as the logo, with the colours adapted.

**Decision.**

- The mark is redrawn as our own vector on the 32-unit grid:
  - a crown of four circles;
  - a home cut out of the crown, with a window;
  - the trunk and the ground line as one 2.4-unit round stroke.
- It is white on the existing tile, which keeps its gradient, sheen, sizes and clear space.
- The gradient is in user space, so the home cut-out shows the colour the tile has at that spot. The sheen is painted last.
- "Adapted colours" means the brand palette, not the picture's green. The rest of the app stays in the Fairy palette (ADR 019).

**Consequences.**

- Regenerated with `apps/web/scripts/generate-icons.mjs`: the favicon, the PWA icons (any and maskable), the Apple touch icon, and the e-mail logo module `apps/api/src/core/mail/brand-logo.ts`.
- Checked by eye at 16 px to 512 px and inside the maskable circle.
- Docs updated: `DESIGN_SYSTEM.md` v2.2 (§1.1, §1.5).

**Amendment (later on 2026-12-11).** The owner sent the drawing itself, white on a transparent background, and asked for exactly that mark on the tile, with the gradient kept. The redraw above is replaced:

- `apps/web/scripts/trace-mark.mjs` traces the owner's file (`apps/web/brand/mark-source.webp`, kept in the repository) into one path, `components/brand/mark-path.ts`: the outline at half opacity, split at corners, straight runs as lines, the rest as cubic Béziers. No new dependency: it uses sharp, like the icon script.
- The script measures the trace against the drawing at 1024 px: at most 0.45 px off (median 0.08 px), and 0.25 % of the area differs. It refuses to write an outline more than 0.6 px off.
- The home is a true cut-out, so the tile's gradient shows through it. The mark keeps the old footprint: centred, 24 of 32 units tall.
- `Logo.tsx` and `generate-icons.mjs` read the same path, so no copy is kept by hand. The icons and the e-mail logo are regenerated; in the maskable icon the mark's farthest point is 11.4 units from the centre, inside the safe circle's 12.8.
- Docs updated: `DESIGN_SYSTEM.md` v2.3 (§1.5).

### ADR 026: Field workers (2026-12-11)

**Context.** The owner's answer to Q18: an institution admin invites the workers who photograph finished work, and an officer approves the photos before the report is resolved. Until now rule 4 said that only a Super Admin grants authority through a membership.

**Decision.**

- **A role without staff authority.** `MembershipRole.WORKER` is a membership, but the actor keeps it apart: `Actor.memberships` and `staffCityIds` hold only `OFFICER` and `INSTITUTION_ADMIN`, and worker memberships are a separate list (`workerMemberships`). So every existing staff check ignores workers. A worker cannot open the workspace, triage, change a status, assign, answer officially, see hidden content or invite anyone. Their sessions follow the standard policy, not the privileged one (`SECURITY.md` §3).
- **Rule 4, amended.** Staff authority is granted by a Super Admin. The only exception is `WORKER`, which an `INSTITUTION_ADMIN` of that institution may also grant, by an e-mail invitation. A Super Admin can grant and revoke it too (`/admin`). Every invitation, acceptance, revocation and task step is in the audit log.
- **Invitations.** A random 32-byte token, stored as SHA-256, valid for 7 days. One open invitation per institution and address: a new one revokes the open one. The link carries the token, but the app sends it to the API in a request body (`/worker-invitations/preview`, `/accept`), never in a URL the API would log. Accepting needs a signed-in account whose verified e-mail is the invited address; the membership records the inviting admin as `granted_by_id`.
- **Tasks.** An officer or admin of the institution the report is assigned to gives a task to an active worker of that institution, with instructions and an optional due time, while the report can still reach „Riješeno" (VERIFIED, PLANNED, IN_PROGRESS, REOPENED: `reportAcceptsWork` in `packages/shared/src/work-tasks.ts`). One active task per report (a partial unique index). The same step can move the report to „U toku" through the lifecycle.
- **Completion.** The worker sends one to three photos through the existing upload pipeline (`kind=RESOLUTION`: EXIF removed, re-encoded) and an optional note. The photos stay private to the task. An officer then either approves, which resolves the report through the normal lifecycle (`expectedStatus`, the public resolution note, and the photos as the „Riješeno" entry's evidence), or returns the work with a note, and the worker sends new photos.
- **Automatic cancellation.** An active task is cancelled when the report leaves the states that take work (resolved without it, rejected, a duplicate), when the report is reassigned or unassigned, and when the worker leaves (removed by the admin or a Super Admin, or the account is deleted). The worker is told the task ended; when the worker left, the officer who gave the task is told instead. Photos of a cancelled task are released to the purge of expired uploads.
- **Directions.** The task page links to Google Maps directions (`https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>`) in a new tab. It is a plain link to a public location (the report page already shows it): no API, key or script, and nothing is requested until the worker taps it. The OpenStreetMap services we use have no directions.
- **Privacy.** Worker names never reach public views or citizens: the „Riješeno" entry names the institution, as before. Workers' locations are never tracked.
- **Demo seed.** Five simulated workers, each with up to two open tasks on their institution's demo reports. The plan asked for tasks in every state; a submitted, returned or approved task needs completion photos, and the seed has none to show (no downloaded or generated photos passed off as work), so the seed stops at „Dodijeljen".

**Consequences.**

- New tables `worker_invitations` and `work_tasks`, and `report_images.work_task_id` (`DATABASE_DESIGN.md` §4.11). 15 routes (`API_DESIGN.md` §5.19), each pinned in the authorization matrix, which has a new `worker` archetype.
- New pages: `/zadaci`, `/zadaci/:taskId`, `/pozivnica`, `/radni-prostor/radnici`, and the report sheet's „Teren" tab (§8.2).
- Invitations need e-mail: without a mail driver the invite route answers 503.
- Approving locks the report row, then the task row, the same order as every status change, so concurrent approvals resolve the report exactly once, and a status change in between makes the approval fail with 409 (`T-WORK-07`).
- Not built (the plan's "not in scope"): check-in or GPS tracking, time sheets, routes over several tasks, chat, completing a task offline, rankings of workers.

### ADR 027: City and municipal leadership (2026-12-12)

**Context.** The owner's answer to Q17: both dashboards, one for institution staff (the command centre) and one for city leadership. Leadership needs to see how a city and its institutions are doing without acting on reports, and no role could do that: staff memberships carry authority over reports, and a Super Admin is not city staff.

**Decision.**

- **A read-only role.** `MembershipRole.LEADERSHIP`, held in an institution of type CITY_ADMINISTRATION, MUNICIPALITY or DISTRICT_GOVERNMENT (`LEADERSHIP_INSTITUTION_TYPES`). Like `WORKER`, it never enters `Actor.memberships` or `staffCityIds`: the actor keeps `leadershipMemberships` apart, so no staff check counts it. A leader has a citizen's rights plus the city overview of their cities: no workspace, triage, status change, assignment or official response. Sessions follow the standard policy, not the privileged one.
- **Who grants it.** Only a Super Admin, through `POST /institutions/:slug/members`. The API refuses it for any other institution type (422 `LEADERSHIP_NOT_ALLOWED`) and with a department (400). Rule 4 stands: staff authority comes from a Super Admin, and LEADERSHIP is no authority over reports.
- **The page.** `/radni-prostor/grad`, in the workspace shell. A leader sees only that tab (`/radni-prostor` and the staff pages send them there); staff who also hold leadership see it next to their tabs; staff without it get the 403 page. A Super Admin opens it for any city without a membership, which settles, for this page only, the "Super Admin reads the workspace" row of `API_DESIGN.md` §4.1.
- **Numbers.** One endpoint, `GET /leadership/cities/:citySlug/overview` (`API_DESIGN.md` §5.20), from DB queries with the §10.3 definitions. Medians and shares are hidden below `KPI_MIN_N`, and their N is always shown. Institutions are listed by name, never ranked, with volume and time only: no figures per person.
- **Municipality filter.** A municipality limits every report number to its subtree. A leader whose leadership in the city is all municipal opens on the MUNICIPALITY unit of their institution's jurisdiction. The overview holds aggregate numbers only (no report content, no names), so they may switch to the whole city or another municipality of the same city. Endorsed initiatives stay city-wide: initiatives have no area.
- **Demo seed.** Two simulated leaders: one in Gradska uprava — Sarajevo (city-wide), one in Općinske službe — Centar (opens on Centar).

**Consequences.**

- A migration adds the enum value (`20261212090000_leadership_role`); no table changes.
- The authorization matrix has a `leader` archetype: every staff route refuses it, and the overview admits it and a Super Admin.
- Not built (the plan's "not in scope"): PDF or CSV exports, custom date ranges, figures per person, reports sent by e-mail.

### ADR 028: Web Push (2026-12-13)

**Context.** The owner's answer to Q21: pushes for own and followed reports, field tasks, unhealthy air in the person's city and new announcements there. The approved plan named the `web-push` package after a dependency check, a pg-boss job per send, and a fake `self` for testing the service worker's handlers.

**Decision.**

- **Our own Web Push on `node:crypto`.** The check (2026-12-13, `npm view web-push`): version 4.0.0 (MPL-2.0) brings four dependencies, `jws`, `asn1.js`, `http_ece` and `https-proxy-agent`, with their own, for what Node 24's `crypto` does natively: P-256 ECDH, HKDF, AES-128-GCM and ES256 signatures. It also makes the HTTP request itself, outside our `fetch` with the allowlist check, `redirect: "error"` and a timeout. So it fails the dependency rule in `CLAUDE.md`. `apps/api/src/modules/push/web-push.ts` (98 lines) encrypts one aes128gcm record (RFC 8291, RFC 8188) and signs a 12-hour ES256 JWT (RFC 8292). Its test reproduces RFC 8291's Appendix A byte for byte (T-PUSH-01).
- **An outbox, not a job per event.** Notifications are written inside the services' own transactions (lifecycle, comments, field work). A pg-boss job queued there goes through pg-boss's own connection pool, so it could run before the commit or survive a rollback. Instead every new `notifications` and `official_announcements` row carries `push_pending` (true by default; rows from before the migration are false), committed with the row. An in-process loop claims pending rows every 2 s with `FOR UPDATE SKIP LOCKED`, clears the flag and sends: at most once, never twice. It runs only with `JOBS_ENABLED`, and without VAPID keys it only clears flags. The scheduled pushes are pg-boss cron jobs: `push-air-alerts` at :15 and :45 (only while air quality is on) and `push-overdue-digest` at :02, which sends on weekdays from 07:00 to 11:59 city time. `push_daily_marks` keeps both to once a day per city or person.
- **Kinds (Q21), with their defaults.**
  - `reports`, on: a status change or an official response on one's own or a followed report.
  - `work`, on: a new or returned task for a field worker; submitted work and the morning summary of overdue reports for staff.
  - `air`, off: a station in the person's primary city at index 151 or more, read in the last three hours; at most once a day per city.
  - `announcements`, off: a newly published announcement in the person's primary city; never to its author, never for seeded demo notices.
  - The settings offer only the kinds a person can get (`available`): `work` needs a staff or worker membership, `air` needs air quality on. Never a push for one's own action: the in-app notifications already leave out the actor.
- **Subscriptions.** One row per browser endpoint (unique by its SHA-256), bound to the person and to the session that subscribed; a browser belongs to the last person who subscribed with it; at most 10 per person (the oldest goes). A row is deleted on a 404 or 410 from the push service, after 15 failures in a row with no success for 7 days, on signing out (that session's), on „Odjavi" for one device, on signing out everywhere else and on a password change or reset (the other sessions'), and with the account. A new staff role ends sessions so the person signs in again, but keeps the devices. On signing out the browser also drops its own subscription.
- **Testing the worker.** Instead of a fake `self`, the e2e spec dispatches real `PushEvent` and `NotificationEvent` objects inside the production service worker in Chrome (T-PUSH-E2E-02): the shipped file, in the worker that ships it.

**Consequences.**

- Migration `20261213090000_web_push`: three tables (`push_subscriptions`, `push_preferences`, `push_daily_marks`) and the two outbox columns with partial indexes (`DATABASE_DESIGN.md` §4.12).
- No new dependency. The authorization matrix has six `/push` rows; each acts on the caller's own rows only.
- The seed marks its simulated notifications and notices as already pushed, so demo data never reaches a real phone.
- Not built (the plan's "not in scope"): e-mail notifications, native apps, action buttons in notifications, quiet hours. Also not `pushsubscriptionchange`: when a browser replaces its subscription, the old endpoint answers 410 and is deleted, and the settings show pushes as off until the person turns them on again.

### ADR 029: Each role in its own interface (2026-12-13)

**Context.** The owner (2026-12-13) asked for a separate interface for citizens, for field workers and for the municipality: the municipality's test account landed on the citizen home after sign-in, with „Radni prostor" only behind a sidebar link. Q23: an institution's account has only its own interface and sees the public part through „Javna stranica", without reporting or voting in the institution's name.

**Decision.**

- **An institution's account** is any account with an active membership: staff (`OFFICER`, `INSTITUTION_ADMIN`), `WORKER` or `LEADERSHIP` (`isInstitutionAccount` in `core/auth/actor.ts`). The platform role does not count: a moderator or Super Admin without a membership keeps a citizen's account.
- **Its own home.** After sign-in staff go to `/radni-prostor`, leadership to `/radni-prostor/grad`, field workers to `/zadaci` (`roleHomePath`, `homeAfterSignIn` in the web app). A `?next=` is kept only inside the account's own areas (`/radni-prostor`, `/zadaci`, `/pozivnica`, `/postavke`, `/aktivnosti`); a citizen's `?next=` is kept as before.
- **No citizen actions** (backend rule): creating a report, voting, a citizen's comment, resolution feedback, flagging, and starting, supporting or joining an initiative answer 403 `INSTITUTION_ACCOUNT` (`citizenRefusal` in `core/auth/policies.ts`, thrown by `assertCitizen` in `core/auth/citizen.ts`; checked before the e-mail verification, after suspension). Following and saving stay: they are the account's own reading list. A revoked membership makes the account a citizen's again; what it wrote before stays.
- **Official answers are a rule of their own:** `reportPolicy.answerOfficially` (active, verified when mail is on, staff of the report's city, report visible), shown to the web as `permissions.canAnswerOfficially`. The report sheet's „Odgovor" tab uses it, so an officer still answers there while `canComment` is false. Official endorsements of initiatives stay the institution's action (unchanged).
- **Shells.** The workspace shell (staff and leadership) gets notifications (a bell with the unread count, `/aktivnosti`), settings (`/postavke`), „Javna stranica" and sign-out in its header. Field workers get their own small app (`layouts/WorkerLayout.tsx`): their tasks, settings and sign-out. `/aktivnosti` and `/postavke` keep their addresses and render in the person's own shell (`layouts/RoleShell.tsx`, which loads the two shells lazily). The citizen-only pages (`/profil`, `/moje-prijave`, `/prijavi`, the initiative form) send an institution's account to its home (`CitizenOnly`).
- **Public view.** The public pages stay readable for an institution's account, with a bar „Gledaš javnu stranicu, onako kako je vide građani. ← Nazad u radni prostor" and without the citizen's controls: no „Prijavi problem", no „+", no categories to report, no citizen account menu, bell or verify-e-mail banner. The last item of the phone navigation leads to the account's own home.
- **Sign-out** is a full page load: to `/prijavi-se` from the workspace and the worker app, to `/` elsewhere. Every page there is guarded, so a client-side navigation raced the guard's redirect; a full load also leaves nothing of the session in memory on a shared computer.

**Consequences.**

- A person who is staff and also wants to report as a citizen uses a second, personal account. One account switching between a personal and an institution identity is not built.
- Data written before the rule (votes or comments by accounts that are now staff) stays as it is.
- Tests: T-ROLE-01 to T-ROLE-06 (`apps/api/test/roles.int.test.ts`), T-ROLE-07 and T-ROLE-08 (`apps/web/src/features/cities/home-path.test.ts`); the authorization matrix expects `INSTITUTION_ACCOUNT` for the officer, worker and leader archetypes where the probe reaches the rule.
- No new route, table or dependency.

### ADR 030: Worker accounts made by the municipality (2026-12-13)

**Context.** Q25 (2026-12-13): a municipality gives a field worker access both ways. The invitation of ADR 026 needs the worker to read e-mail, register and verify the address first. Many crews work only from a phone and have never had an account, so the municipality may also make the account itself.

**Decision.**

- **Making the account.** An institution's admin (`INSTITUTION_ADMIN`) uses „Terenski rad" → „Dodaj radnika" → „Napravi račun": name and e-mail. `POST /institutions/:slug/worker-accounts` creates the user (`provisioned_by_institution_id` = the institution, the institution's city as primary city) and the `WORKER` membership in one transaction, withdraws open invitations to that address and answers once with a temporary password (`Cache-Control: private, no-store`). The password is never stored in clear, logged, put in a URL or sent by e-mail: the admin gives it to the worker in person. The web app keeps it only in the dialog's state („Kopiraj", shown once). Audit `worker.account_created` (no password in the metadata).
- **The temporary password.** Twelve characters from an alphabet without look-alikes (no `i l o 0 1`), in groups of four (`k7mp-x3qa-9vtr`, about 59 bits, `temporaryPassword` in `core/auth/password.ts`), hashed with Argon2id like any password and valid for 7 days (`users.temporary_password_expires_at`, `TEMPORARY_PASSWORD_TTL_DAYS`).
- **Before the first password** (`users.must_change_password`) a session reaches only the session, sign-out and the first-password step: every other route answers 403 `PASSWORD_CHANGE_REQUIRED` (the auth guard; a route opts in with `beforeFirstPassword: true`, today only `POST /auth/first-password`). The web app sends every page to `/prva-prijava` except the terms and the privacy policy. Signing in after the 7 days answers 403 `TEMPORARY_PASSWORD_EXPIRED`, and only after the password was right, so the answer tells nothing to someone without it. „Zaboravljena lozinka" sends nothing to such an account.
- **`/prva-prijava`.** The worker chooses a password (the normal policy, not the temporary one) and accepts the terms: `POST /auth/first-password` sets both in one statement guarded by `must_change_password`, ends the account's other sessions and keeps this one (audit `user.first_password_set`). The terms are accepted by the worker, never by the admin: `users.terms_version` and `terms_accepted_at` stay null until this step (`users_terms_ck`), and `users_temporary_password_ck` ties the flag to its expiry and to a password hash.
- **A new temporary password** (`POST /institutions/:slug/workers/:membershipId/temporary-password`, „Nova privremena lozinka") only for an account this institution made and only while the worker has not chosen their own. It ends the account's sessions. Afterwards the password is the worker's: the admin never resets it, and „Zaboravljena lozinka" does it by e-mail.
- **An address that already has an account** is refused (409 `EMAIL_TAKEN`): the admin sends an invitation instead, so nobody's existing account is taken over.
- **Removing the worker** works as in ADR 026. An account this institution made that never got past its first sign-in is deleted with the membership (anonymised as in account deletion), so the address can be used again. An account that is in use stays the person's own.
- The account is an institution's account (ADR 029). Its e-mail address is not verified by being made (the admin typed it). A password reset by e-mail later proves it, and a worker needs no verified address for the task flow.

**Consequences.**

- CLAUDE.md rule 4: the `WORKER` role is granted by an invitation the invitee accepts or by an account the institution's admin makes.
- The authorization matrix gets rows for the two new routes and the first-password route, and a `firstSignIn` archetype (a made account before its first password): every route without `beforeFirstPassword` must refuse it with `PASSWORD_CHANGE_REQUIRED`, and the completeness test checks the flag against the rows. Tests T-WACC-01 to T-WACC-09 and T-WACC-E2E-01.
- `npm run accounts:test` adds a test worker of Općinske službe — Centar, past the first sign-in.
- Not built: QR codes for handing over the password, and an admin resetting a password the worker has already chosen.

## 16. Open questions for the owner

| # | Question | Default if no answer |
|---|---|---|
| Q1 | May I move the project out of OneDrive (e.g. to `C:\dev\mojgrad`) and run `git init`? | Ask again at Phase 0. Work stays in place until then. |
| Q2 | Do you approve the institution-profile design (§4), including generic simulated institution names? | As designed |
| Q3 | Do you approve the `AdministrativeUnit` deviation from the spec's Municipality/Settlement entities (G-05)? | As designed |
| Q4 | News: may the demo show headline + link from the verified official feeds (§11.3, excluding Tuzla), or should all external feeds stay off until permission is obtained? | Off. Demo items and official announcements only. |
| Q5 | Photos: may I later download CC0/CC-BY city cover photos (Wikimedia Commons) with attribution, or will you supply your own? | Ask at Phase 3 with a concrete file list |
| Q6 | Working cadence: a checkpoint for your review after each phase, or only at the P0 gate and the end? | After each phase |
| Q7 | Will there be a real deployment (domain, VPS, managed DB), or is local plus CI enough for the course? | Answered 2026-12-05: free hosting (Render or Railway). Built in Phase 13 for Render and Neon (ADR 024). Going live needs the owner's accounts and secrets (`OPERATIONS.md` §1). |
| Q8 | Which provider delivers e-mail to real inboxes? | Answered 2026-12-05: Brevo SMTP (ADR 021) |
| Q9 | Nickname for people who sign in with Google: generated, or chosen? | Answered 2026-12-05: the person confirms or edits a suggestion (ADR 020) |
| Q10 | Which sign-in methods? | Answered 2026-12-05: Google and e-mail with password; the same e-mail is one account (ADR 020) |
| Q11 | Which optional innovations (Phase 12)? | Answered 2026-12-05: initiatives and volunteering, a problem heat map, badges and recognition. Each gets a mini-plan and a checkpoint before it is built. |
| Q12 | Who may mark an initiative as officially endorsed? (`IMPLEMENTATION_PLAN.md`, Phase 12 mini-plans) | Default applied 2026-12-06 (the owner approved the work without answering): staff of an institution in that city, for their own institution, and the Super Admin. Built that way in 12.1; only the endorsing institution or a Super Admin may change or withdraw an endorsement. |
| Q13 | Are the names of an initiative's participants visible to everyone? | Default applied 2026-12-06: no. Everyone sees the count, the organiser sees display names (never e-mails). Built that way in 12.1. |
| Q14 | Badge list and thresholds (12.3), and a volunteer badge (needs attendance confirmation by the organiser)? | Default applied 2026-12-06: the list in the mini-plan, without a volunteer badge. Built that way in 12.3 (definitions in §10.4). |
| Q15 | A notification when a badge is earned? | Default applied 2026-12-06: none; the badge just appears on the profile. Built that way in 12.3. |
| Q16 | Air quality (Phase 14.2): which free source? | Answered 2026-12-11: WAQI official stations only. These are measurements; there are no model estimates. The owner registers the token. |
| Q17 | A dashboard for authorities: what does it show, and who sees it? | Answered 2026-12-11: both. A command centre in the workspace for institution staff, and a read-only overview for city leadership (14.5). |
| Q18 | Who adds the workers who photograph finished work? | Answered 2026-12-11: an institution admin invites them by e-mail. An officer approves the photo before the report is resolved (14.4). This changes rule 4, for the worker role only (ADR 026, built on 2026-12-11). |
| Q19 | What goes into the verification e-mail? | Answered 2026-12-11: the brand design and the link's exact expiry, without a chart. Every e-mail gets the same design (14.1). |
| Q20 | News taken from the cities' official sites? | Answered 2026-12-11: stays off, as in Q4. The notice board shows the institutions' own announcements (14.3). |
| Q21 | Which events send a push notification? | Answered 2026-12-11: own and followed reports, worker tasks, unhealthy air in the user's city, and new announcements in the user's city (14.6). |
| Q22 | Will the app be deployed? | Answered 2026-12-11: no. It is a course project that runs on localhost. Phase 13's hosting setup stays in the repo, unused. |
| Q23 | Do institution accounts and workers see only their own interface? | Answered 2026-12-13: yes. After sign-in they go straight to their own dashboard. They open the public app only through „Javna stranica", and never report, vote or comment as citizens (Phase 15.1, ADR 029). |
| Q24 | Which reports does a municipality see in its dashboard? | Answered 2026-12-13: every report in its area (its local communities), whoever handles it, plus every report assigned to it (15.2). |
| Q25 | How does a municipality give a worker access? | Answered 2026-12-13: both ways. It makes the account, with a temporary password shown once and changed at the first sign-in, or it sends an e-mail invitation (15.3, ADR 030). |
| Q26 | What happens when a worker sends the photos? | Answered 2026-12-13: the municipality approves them, and only then do citizens see „Riješeno" (as built in 14.4). |

---

## 17. Known limitations and future improvements

Kept current as the product changes (spec §35, ACCEPTANCE_CRITERIA §6). State on 2026-12-13, after Phase 14.6. Each item points to where it is described in detail.

### 17.1 Known limitations

**Hosting and operations** (ADR 024, `OPERATIONS.md`)

- **Free plans.** The service sleeps after 15 minutes without requests and takes about a minute to wake. It has 512 MB of memory and 0.1 CPU: with those limits imitated locally, a wake-up adds about 30 s for the start sequence and a 12-megapixel photo takes 5 to 9 s to process (`OPERATIONS.md` §2, §10). Neon caps storage per project, and photos are stored in the database.
- **A large image.** The image is 943 MB, most of it Prisma: the runtime client, and the CLI with what it brings (Prisma Studio, PGlite, effect, TypeScript), which the container needs for migrations at start.
- **One process.** Background jobs run inside the API process (§6.2). The general per-address request limit is counted in memory per process; the abuse limits are durable in Postgres.
- **Backups by hand.** A dump before each presentation and before risky deploys, plus Neon's point-in-time restore. There are no scheduled encrypted backups and no alerting (`DATABASE_DESIGN.md` §14).
- **Not deployed.** The owner decided on 2026-12-11 that the app stays on localhost (Q22). These would wait for a first real deploy (`OPERATIONS.md` §1.5): the CI Docker job on GitHub, Render's proxy hop count, Brevo from Render's addresses, role creation on Neon, and the real start and wake-up times. The image itself was built and run locally (`TESTING.md` §4.3e).
- **E-mail.** No domain of our own, so without SPF/DKIM some inboxes file messages as spam. Brevo's free plan sends 300 e-mails a day.
- **Third-party services.** Map tiles come from the public OpenStreetMap servers and addresses from the public Nominatim. That suits a demo; a real deployment needs its own tile and geocoding capacity (§11).

**Product**

- **Simulated institutions.** Institutions, staff and their activity are simulated and labelled „Simulacija". No real institution has been onboarded (§4).
- **Reference data.** The administrative units are a representative subset, not an official registry, and the city centres and boxes are approximate (`apps/api/prisma/seed/README.md`).
- **News.** Only labelled demo news and official announcements; external feeds stay off (Q4, §11.3).
- **Notifications.** In the app the unread count is polled every 60 s, without per-type settings. Web Push covers four kinds (§11.6, ADR 028); there are no e-mail notifications. Delivery of a push is not guaranteed, the scheduled pushes (air, the morning summary) run only while the API runs, and iPhone and iPad receive pushes only for the app added to the Home Screen (iOS 16.4 or newer).
- **Language.** The interface is in Bosnian only.
- **Background jobs.** Of the jobs in §7.4 only the media purge runs: no counter reconciliation and no reminders.
- **Administration.** No screens to manage cities, units or categories (they come from the seed), no GeoJSON boundary upload, no failed-jobs viewer, and institutions cannot edit their own profile and departments (`PROGRESS.md`, Phase 8).
- **Map.** No period filter, and the viewport is not in the URL. The heat map's grid is planar, without PostGIS (§12).
- **Profiles.** Author names don't link to public profiles (`IMPLEMENTATION_PLAN.md`, 12.3).
- **Field work.** Invitations need e-mail (503 without a mail driver). A worker completes tasks online only; nothing is queued offline. The demo seed has open tasks only (ADR 026).
- **Initiatives.** Not built: photos at completion, messages between participants, calendar export, initiatives on the main map, attendance confirmation (`USER_FLOWS.md` J15).
- **Legal.** The privacy policy and the terms of use are drafts that need legal review (`SECURITY.md`).

**Quality evidence**

- **Bundle size.** All four budgets are met since 2026-12-06, but the entry and home route has only 2.2 kB to spare (197.8 of 200 kB gzip; `PERFORMANCE.md` §1 names the next step).
- **Not tested by hand.** No real phone, and no screen-reader pass with NVDA or VoiceOver (`ACCESSIBILITY.md` §3). Web Push was tested against a local fake push service only: no message has gone through Google's, Mozilla's, Apple's or Microsoft's service (§11.6). Lighthouse was last run before Phase 12 (`PERFORMANCE.md` §3).
- **Documented, not built.** Some rows of the permission matrix have no route yet, for example the CSV export per city and Super Admin reads of the workspace (`API_DESIGN.md` §4.1 lists them).

### 17.2 Future improvements

- **Hosting:** a paid instance or a small VPS (no sleep, more CPU); a faster API start on small instances (bundle the dependencies so fewer modules load) and migrations from a separate image, so the runtime image drops the Prisma CLI; S3-compatible object storage for photos behind a CDN; a separate worker process; scheduled encrypted backups with retention tiers and short-interval point-in-time restore (`DATABASE_DESIGN.md` §14); error tracking and uptime alerts; a domain of our own with SPF, DKIM and DMARC.
- **The rest of the Phase 12 backlog** (`IMPLEMENTATION_PLAN.md`): City Health Index, e-mail notifications with preferences and digests, English localisation with groundwork for hr / sr-Latn / sr-Cyrl, open-data exports, share previews, dark mode, TOTP for staff.
- **Institutions:** onboarding real institutions with verification of the institution and its staff; links to municipal systems.
- **News:** official external feeds, headline and link only, once permission is recorded (§11.3).
- **Sharing:** a before/after card and link previews for reports. The owner wants these later (2026-12-11).
- **Data:** an official registry of administrative units with boundaries; PostGIS once the spatial queries need it (§12).
- **Initiatives:** attendance confirmation, which would also allow a volunteer recognition (Q14); photos at completion; initiatives on the main map.
- **Quality:** a real-device and screen-reader pass and a Lighthouse re-run. (The i18n catalogue split per area was done on 2026-12-11: PERFORMANCE §1.)
