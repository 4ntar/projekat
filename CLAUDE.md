# CLAUDE.md — MojGrad.ba

Civic-tech platform for Bosnia and Herzegovina. Citizens report urban problems (photo + map location), support existing reports, and follow a transparent lifecycle. Responsible institutions triage and resolve reports in a dedicated workspace. Spec: `PROJECT_SPEC.md` (Bosnian, plus Addendum A: institution profiles). Architecture and plans: `docs/`.

**Current status (2026-12-13):** the owner approved the whole plan ("uradi sav projekat"). Phases 0–11 are implemented and committed locally (auth and accounts, visual direction v2 "Fairy", reports, uploads, feed, map, engagement, lifecycle, workspace, analytics, notifications, institution profiles, moderation and Super Admin, demo news and official announcements, PWA/performance/accessibility hardening: `docs/PERFORMANCE.md`, `docs/ACCESSIBILITY.md`, visual and usability audit: `docs/VISUAL_AUDIT.md`), plus every E2E spec planned in `docs/TESTING.md` §6.2 including the 17-step demo scenario, plus (owner request 2026-12-05) sign-in with Google (nickname step, linking by verified e-mail; ADR 020), Brevo SMTP setup for real inboxes (ADR 021) and the onboarding "Ilustracija" tags removed, plus (owner request 2026-12-06) every 3D effect removed with no replacement (no mascot either) and a swoosh/leaf logo (ADR 022, replaced on 2026-12-11 by a tree-and-home logo, ADR 025), and dev sign-in through `127.0.0.1` or a LAN address (ADR 023). Google needs `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` in `.env` (the owner's local `.env` has them since 2026-12-06; never print or commit them) and works only at `http://localhost:5173` in dev. Phase 12 = the owner's three picks (initiatives and volunteering, problem heat map, badges and recognition). The owner approved its mini-plans in `docs/IMPLEMENTATION_PLAN.md` on 2026-12-06 without answering Q12–Q15, so their defaults apply (ARCHITECTURE §16). 12.1 citizen initiatives (`/:citySlug/inicijative`, API `/initiatives`, ownership rule for official endorsements), 12.2 problem heat map („Prijave po području" since 2026-12-11, `/:citySlug/mapa?prikaz=podrucja`, API `/analytics/cities/:citySlug/density`, „Mjesta s najviše prijava" on analytics) and 12.3 recognitions („Priznanja" on `/profil` and `/korisnici/:userId`, rules in `packages/shared/recognitions.ts` and ARCHITECTURE §10.4, API `/users/me/recognitions`) are built and committed locally. Phase 13 (free hosting, ADR 024) is built and committed locally: one Docker image on Render's free plan serves the web app, the API and the photos (stored in Postgres, `STORAGE_DRIVER=database`) from one origin; Neon Postgres; mail through Brevo's HTTPS API (`MAIL_DRIVER=brevo`); the container provisions the runtime role, migrates and seeds an empty database at start (`apps/api/scripts/prepare-production.ts`); a CI `docker` job gates deploys; runbooks `docs/OPERATIONS.md` and `docs/PRESENTATION.md`; `npm run demo:reset`. The repo is on GitHub (`origin/main`, pushed with the owner's OK on 2026-12-06, and again on 2026-12-13 with everything through Phase 15.4; CI for that push was not checked here). The first push turned CI red: two storage sources that `.gitignore` hid, then (found by a Linux replica of CI) the OpenAPI step needing `.env` and a high advisory in Prisma's `effect`. After the fixes, CI is green on GitHub (`b1fc329`, all four jobs including the Docker smoke test). A quality pass after Phase 13 (2026-12-06, committed locally) added the table-driven authorization matrix (`apps/api/test/authz/`) and brought all four bundle budgets back within limits (`docs/PERFORMANCE.md` §1). **Not deployed, by the owner's decision (Q22, 2026-12-11):** the app is a course project and stays on localhost. Phase 13's hosting setup (`docs/OPERATIONS.md`) stays in the repo, unused. The Docker image (base image pinned by digest) was built and smoke-tested locally on 2026-12-06, also with Render's free-plan memory and CPU imitated. External news feeds stay off (owner decisions Q4 and Q20). Phase 14 (owner request 2026-12-11) is planned in `docs/IMPLEMENTATION_PLAN.md`. The owner approved it the same day and asked for the whole phase without questions, with each part committed locally. Built so far: 14.1 designed e-mails (Gmail-first layout, the logo inline as `cid:`, link expiry in the city's time zone), 14.2 city air quality from WAQI (official stations only, „Zrak danas" on the city home and `/:citySlug/zrak`, latest reading only by WAQI's terms; on only while `WAQI_TOKEN` is in `.env`, which the owner's local `.env` has since 2026-12-11: never print or commit it; tests and e2e use local fake WAQI servers), 14.3 the city notice board (`/:citySlug/oglasna-ploca`, API `/cities/:citySlug/board`, groups by validity in `packages/shared/src/board.ts`, ARCHITECTURE §10.5; the news are its „Vijesti" tab and `/:citySlug/vijesti` redirects there) and 14.4 field workers (ADR 026: a `WORKER` membership without staff authority, invited by the institution's admin by e-mail on „Terenski rad" `/radni-prostor/radnici`, accepted at `/pozivnica`; officers give tasks in the report sheet's „Teren" tab, workers send one to three completion photos from `/zadaci` on their phones, and an approval resolves the report through the lifecycle; rules in `packages/shared/src/work-tasks.ts`, API `modules/work`, API_DESIGN §5.19) and 14.5 dashboards (the staff command centre on `/radni-prostor`: the institutions' open reports by status, their map, which on phones loads only when opened, the overdue and unassigned lists, field work, citizens' feedback, air quality and the board; and the read-only city overview `/radni-prostor/grad` for a new `LEADERSHIP` membership role, ADR 027: no staff authority, granted only by a Super Admin in a city administration, municipality or district government; a Super Admin may open any city; API `/leadership/cities/:citySlug/overview`, KPI definitions in ARCHITECTURE §10.3) and 14.6 Web Push (ADR 028: our own RFC 8291 encryption and VAPID on `node:crypto`, no `web-push` package; the API posts only to the four browser push services' hosts, `modules/push/endpoint-policy.ts`; an outbox flag `push_pending` on notifications and announcements, drained every 2 s; „Obavještenja na telefonu" in `/postavke`; the handlers in `apps/web/public/push-sw.js`; tests and e2e use local fake push services, never a real one; on only while `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` are in `.env`, which `npm run push:keys` wrote into the owner's local `.env` on 2026-12-13: never print or commit the private key). It covers designed e-mails, WAQI air quality, a city notice board, field workers, dashboards for institutions and city leadership, and Web Push. Sharing comes later. The owner's answers are ARCHITECTURE §16, Q16 to Q21. Phase 15 (owner request 2026-12-13, answers Q23 to Q26) gives each role its own interface and is planned in `docs/IMPLEMENTATION_PLAN.md`: 15.1 (ADR 029: an account with any membership is an institution's account, starts in its own interface and takes no part as a citizen, 403 `INSTITUTION_ACCOUNT`), 15.2 (a municipality's area, „Moje područje" and the „Uvid" tab, ARCHITECTURE §10.6) and 15.3 (ADR 030: „Dodaj radnika" makes a worker's account with a temporary password shown once; until the worker chooses their own at `/prva-prijava` the API answers 403 `PASSWORD_CHANGE_REQUIRED`) are built and committed locally. 15.4 (checks) is partly done: `e2e/roles.spec.ts` and VA-51 are committed, but the whole e2e suite and the visual capture still have to run once with Docker up (the run of 2026-12-13 lost its database midway, `docs/PROGRESS.md`). `npm run accounts:test` makes the local test citizen, the municipality's administrator and a field worker of that municipality. Progress log: `docs/PROGRESS.md`. Local commits after each phase are allowed; pushing needs the owner's explicit OK.

## Docs map (read the relevant one before changing an area)

| Area | Doc |
|---|---|
| Gaps, decisions, risks, stack, lifecycle, KPIs, integrations | `docs/ARCHITECTURE.md` |
| Tables, constraints, indexes, transactions, retention, seed | `docs/DATABASE_DESIGN.md` |
| Endpoints, permission matrix, DTOs, errors | `docs/API_DESIGN.md` |
| Auth, CSRF, authz, uploads, rate limits, headers, privacy | `docs/SECURITY.md` |
| Tokens, components, copy, glossary, a11y, audit rubric | `docs/DESIGN_SYSTEM.md` |
| Journeys, IA, demo scenario | `docs/USER_FLOWS.md` |
| Test strategy, test IDs, visual QA protocol | `docs/TESTING.md` |
| Acceptance criteria and DoD | `docs/ACCEPTANCE_CRITERIA.md` |
| Hosting, deploys, backups, secret rotation, incidents | `docs/OPERATIONS.md` |
| Presentation day: checklist, demo reset, rehearsal, offline plan | `docs/PRESENTATION.md` |

## Non-negotiable rules

1. **Never fabricate anything:** statistics, test results, performance numbers, API availability, news, RSS feeds, or institutional activity. Analytics come only from DB queries with the definitions in ARCHITECTURE §10.3. Demo content is always labelled ("Demo", "Simulacija").
2. **No fake UI.** No dead buttons, placeholder interactions or hardcoded numbers. Unfinished features are hidden from production builds.
3. **Authorization happens on the backend, in services, after loading the resource.** Use `core/auth/policies.ts`. Never trust a client-sent `cityId` for staff actions (derive it from the report).
4. **Users never grant themselves privileges.** Staff authority = `InstitutionMembership` granted by a Super Admin. The one exception is the `WORKER` role, which carries no staff authority: an `INSTITUTION_ADMIN` of that institution may also grant it, through an e-mail invitation the invitee accepts (ADR 026) or by making the worker's account, whose temporary password the worker replaces at the first sign-in (ADR 030). The read-only `LEADERSHIP` role (ADR 027) carries no staff authority either, and only a Super Admin grants it. No shared institution logins.
5. **Respect provider policies.** OSM tiles load browser-direct with visible attribution, and **never** from tests or CI (use `apps/web/public/test-tiles`). Nominatim: ≤ 1 req/s app-wide via the backend queue, cache, **search on submit only (no autocomplete)**, no bulk/seed geocoding, identifying User-Agent from env (never a personal e-mail).
6. **News:** headline + link by default. Excerpts and images only with recorded permission. Never show full articles. Sources with `reuse_prohibited` (e.g. Grad Tuzla) stay off until permission is recorded.
7. **Ask before** downloading files (e.g. photos), moving the repo, pushing, or anything outward-facing.

## Stack pins (verified 2026-11-29). Do not "upgrade" past these without a compatibility check

- Node **24 LTS**, npm workspaces, PostgreSQL **17** (Docker `postgres:17`, extension `pg_trgm`).
- **Prisma 7.10.1 exact** for `prisma`, `@prisma/client` and `@prisma/adapter-pg`. ⚠ `npm i prisma` installs **8.0.0-rc** (npm `latest` tag). Prisma 7: `prisma-client` generator with `output`, `prisma.config.ts`, driver adapter required, env **not** auto-loaded, ESM only, `migrate dev` does **not** run generate or seed. The root `package.json` overrides Prisma's `effect` to 3.22.6 (the 3.20.0 that `@prisma/config` pins has a high advisory); keep it until Prisma requires a fixed version.
- **TypeScript 6.0.3 exact.** ⚠ TS 7 breaks typescript-eslint (peer `<6.1`). Keep configs TS 7-ready (no `baseUrl`, `moduleResolution: bundler`, `verbatimModuleSyntax`, `erasableSyntaxOnly`).
- **ESLint 9.x.** ⚠ ESLint 10 breaks `eslint-plugin-jsx-a11y` (peer ≤ 9).
- **React Router 8** data mode: `createBrowserRouter` from `react-router`, `RouterProvider` from `react-router/dom`. ⚠ `react-router-dom` no longer exists.
- React 19.3, Vite 8, Tailwind 4 (CSS-first `@theme`, no `tailwind.config.js`), shadcn CLI 4 initialised with **Radix**, Motion 14 (`motion/react`, `LazyMotion`, only inside `MotionScope`), TanStack Query 5, RHF 7 + zod 4, Recharts 3, Leaflet **1.9.4** + react-leaflet 5 + react-leaflet-cluster 4 (Leaflet 2 is beta: do not use).
- Express 5, zod 4, argon2 (Argon2id), multer 2, sharp 0.35, pino 10, pg-boss 12, `@asteasolutions/zod-to-openapi` 9 + swagger-ui-express.
- **Do not add:** `vaul` (unmaintained; use our `BottomSheet`), `react-router-dom`, `rss-parser`, `dotenv` (use Node `--env-file`), date libraries (use `Intl`), axios, Redux/Zustand. Any new dependency needs a written justification plus a peer/version check.

## Layout

```
apps/api      Express API: src/{config,core,modules/<module>/{routes,controller,service,repository,schemas}}, prisma/
apps/web      React SPA: src/{app,routes,layouts,features/<feature>,components/{ui,brand,patterns},lib,hooks,i18n,styles}
packages/shared  zod schemas, enums, lifecycle table, scoring, normalizeForSearch (no node:/DOM/Prisma/React imports)
e2e/          Playwright specs incl. demo-scenario and visual-capture
docs/         design docs (keep current)
```

Commands: `npm run dev`, `build`, `lint`, `typecheck` (workspaces + e2e), `test`, `test:integration`, `test:e2e`, `e2e:stack`, `perf:bundle`, `db:migrate`, `db:seed`, `db:reset`, `demo:reset` (hosted demo, `*_demo` databases only), `accounts:test` (a verified citizen and a municipality administrator in the local `*_dev` database), `push:keys`, `openapi`. Infrastructure: `docker compose up -d` (postgres + Mailpit). Production: `Dockerfile` + `render.yaml` (`docs/OPERATIONS.md`), smoke test `scripts/docker-smoke.sh`.

## Backend conventions

- Layers: routes (`defineRoute` = Express + zod validation + auth guard + OpenAPI) → controller → service (rules, policies, transactions, audit, notifications) → repository (all Prisma/SQL). Modules call other modules only through services.
- Errors: throw `AppError` subclasses. They become RFC 9457 Problem Details with a machine `code` (API_DESIGN §2). Never leak Prisma or SQL messages.
- Strict zod objects (unknown keys → 400) is the mass-assignment defence. Responses are mapped through whitelisting DTO mappers and parsed by response schemas in tests.
- Raw SQL only through `$queryRaw` tagged templates. `$queryRawUnsafe` and `$executeRawUnsafe` are banned.
- Timestamps are `@db.Timestamptz(3)`. IDs are UUIDv7. Reports also have a public `number`. Business days use the city time zone.
- Votes: lock the report row (`SELECT … FOR UPDATE`) and apply counter deltas. Status changes use `expectedStatus` (409 on mismatch). Report creation is idempotent via `clientSubmissionId`.
- Lifecycle rules live **only** in `packages/shared/lifecycle.ts` (used by API, UI and seed).

## Frontend conventions

- Bosnian UI, English code. All copy via i18n keys. Strings used only by lazily loaded pages live in area modules (`src/i18n/areas/<area>.ts`); a file using `<area>.*` keys imports `@/i18n/areas/<area>` itself (T-I18N-01). **Sentence case.** Informal "ti". Glossary: "Prijavi problem" (report) vs "Prijavi se" (sign in), "Podržavam" / "Nije prioritet", "Službeni odgovor", "Radni prostor" (DESIGN_SYSTEM §1.3).
- City names in sentences use the stored grammatical forms (`za ljepše Sarajevo / ljepšu Tuzlu / ljepši Mostar`). Never concatenate.
- Use tokens only: semantic ones where they exist (`bg-surface`, `text-muted-foreground`, `status-*`), palette steps otherwise (`ink-*`, `brand-*`; the stock Tailwind palette is reset). No raw hex in TSX. shadcn components must be restyled. The default shadcn look is a defect.
- Status is always icon + label (+ marker badge shape), never colour alone. Key touch targets ≥ 44 × 44.
- Server state in TanStack Query (keys per feature). Filters and map viewport in URL params. Optimistic updates with rollback for vote, follow, save and read.
- Every page and async component implements loading (skeleton), empty and error states.
- `dangerouslySetInnerHTML` is banned. User text renders as text. Linkify http(s) only, with `rel="nofollow ugc noopener noreferrer"`.
- Respect `prefers-reduced-motion`. Animate with CSS keyframes from the `--animate-*` tokens (the global reduced-motion rule covers them). Motion only inside `MotionScope` (onboarding, report wizard), which sets `MotionConfig reducedMotion`. Toasts go through `@/lib/toast` (the Toaster loads lazily). ESLint enforces both, to keep the entry bundle within budget (`docs/PERFORMANCE.md` §1). No exit animations that delay navigation.

## Testing rules

- Tests must protect real requirements. Use the IDs in `docs/TESTING.md` (e.g. `T-VOTE-03`) in test names. No coverage-padding tests.
- Integration tests use a real PostgreSQL (transaction rollback per file). Concurrency, constraints and analytics must hit the DB. No third-party network in any automated test (mock servers, Mailpit, local tiles).
- A new route needs a row in the authorization matrix, `apps/api/test/authz/matrix.ts` (the completeness test fails otherwise).
- **Visual QA** (UI phases and before the presentation): capture every major page at **390, 768, 1440, 1920** (+ 320 overflow check) with `e2e/visual-capture.spec.ts`, review against the DESIGN_SYSTEM §15 rubric, log findings in `docs/VISUAL_AUDIT.md`, fix, re-capture. Report anything that could not be verified.
- Report test results exactly as they ran. If something was not run, say so.

## Definition of Done (short form; full list in ACCEPTANCE_CRITERIA §1)

UI + API + DB wired · validation + backend authorization · loading/empty/error states · works at 390/768/1440/1920 · keyboard + axe clean · Bosnian i18n · tests green · no critical security issues · docs + OpenAPI updated · nothing fake.

## Environment notes

- Windows dev machine (PowerShell + Git Bash). Docker Desktop is available.
- The repo lives at `C:\dev\mojgrad` (moved out of OneDrive with the owner's OK). Docker: `mojgrad-postgres-1` on host port **5433** (5432 belongs to the owner's other container) and `mojgrad-mailpit-1` (8025). Never touch the containers `postgresdb` or `atlas-redis`.
- Prisma refuses `migrate reset` when an AI agent runs it without the owner's consent: ask first. Tests use `migrate deploy` plus guarded truncation of `*_test` / `*_e2e` databases.
- Render builds from git, not from the working folder: check an image with `git archive --format=tar HEAD | docker build -t mojgrad -` (Git Bash). `docker build .` also takes files that git ignores. `.gitignore` ignores only the root `/storage/` (a bare `storage/` once hid `apps/api/src/core/storage`).
- Playwright uses the installed Google Chrome (`channel: "chrome"`); do not download Playwright browsers. `npx playwright test` starts its own stack (API :4100 on `mojgrad_e2e`, production preview :4174 with the blank test tile, a fake Google on 127.0.0.1:4199; 4190 is a Fetch "bad port"); `npm run e2e:stack` starts the same stack by hand (e.g. for `npx lhci collect`). Vite 8 allows one preview per project: the e2e preview uses `--bypass-lock`.
- `apps/web/src/lib/cn-tables.ts` is generated by the `cn/vite` plugin from our sources (class-merge tables). Commit it; never edit it. Like Tailwind, class names must be static strings.
