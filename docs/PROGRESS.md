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

## Phase 10: PWA, performance and accessibility (done 2026-12-01)

Details and every measurement: `docs/PERFORMANCE.md`, `docs/ACCESSIBILITY.md`.

- **PWA:** manifest and icons (192, 512, maskable, Apple touch, SVG favicon) rendered from the logo by `apps/web/scripts/generate-icons.mjs`; service worker precaching only the app shell (12 entries, ~1 MB, was 2.4 MB), route chunks cached on first use, public reference data stale-while-revalidate, nothing private (unit test + T-PWA-02 in Chrome); update prompt ("Osvježi") instead of auto-reload; install card on the city home and Settings → Aplikacija, shown only when the browser can install; offline banner in every shell; wizard draft label and offline rules (photo upload and sending disabled with a reason); TanStack `networkMode: "offlineFirst"`; `robots.txt`.
- **Performance:** entry JS 270 → 192.5 kB gzip (zod out of the entry, Motion features lazy, tooltip library removed, project-fitted `cn` tables, `WithSlot` instead of `<Trans>`); route loaders start the main request while the page's code loads; image priority hints; Aurora swirl pre-blurred at build time; layout shifts fixed on home, report detail and analytics. Lighthouse (mobile, median of 3): landing 73, home 82, map 75, report detail 100, analytics 98; A11y 100 and SEO 100 on all five. Queries at 100k reports: city search 480 → 33 ms (indexable trigram operator).
- **Correctness bug found by the volume test:** the staff priority queue scored an arbitrary 2,000 rows once a city had more; it now ranks and counts the whole queue (T-WS-QUEUE-01).
- **Accessibility:** axe (WCAG 2.2 A/AA) on 30 pages × desktop and mobile with zero findings; keyboard paths, 320/640 px reflow and reduced motion covered by e2e; fixes for contrast, a map attribution hidden inside `role="img"`, the bell's label-in-name, focus lost after state-opened dialogs, and filter radio groups without arrow keys (one `Segmented` control everywhere).
- **E2E harness:** Playwright in the installed Chrome (no browser download), own stack on :4100/:4174 with `mojgrad_e2e` reseeded per run, every non-local request aborted.
- **Grammar fix:** analytics lead used the genitive after "za" ("za Sarajeva"); it takes the accusative now.
- Tests: unit 157 (shared 97, API 33, web 27), integration 182 (12 files), e2e 28 passed + 4 skipped by design (desktop and mobile). Lint and typecheck (incl. e2e) clean.
- **Known gaps (with causes in PERFORMANCE.md / ACCESSIBILITY.md):** entry + home is 217.7 kB vs the 200 kB budget and analytics 132.1 vs 130 kB; Lighthouse Perf below 90 on landing and home (lab TBT is a GPU raster wait that simulated throttling multiplies; applied 4× CPU gives ~0.3–0.5 s) and on the map (LCP is a map tile, 5.2 s); INP not measured; no screen-reader, real-device zoom or forced-colours pass; WebKit project not configured; `npm audit`: 3 high in the Prisma CLI's `effect` dependency (CLI-only ReDoS; the offered fix downgrades Prisma to 6.12, so not applied) and 4 moderate in `workbox-build`'s `glob` (build-time only).
- Local leftovers: the disposable `mojgrad_perf_test` database (~100k synthetic reports) can be dropped any time.

## Phase 11: Visual and usability audit (done 2026-12-01)

Every finding, the rubric pass and the run numbers: `docs/VISUAL_AUDIT.md`. Before/after evidence: `docs/visual-audit/`.

- **Harness:** `e2e/visual-capture.spec.ts` drives five roles through 51 page states at 390, 768, 1440 and 1920 px, plus a 320 px overflow pass and the offline shell (205 screenshots, 204 checked states per run). Automated checks: overflow (naming the culprit), key targets ≥ 44 px, console errors, failed requests and unexpected 4xx, axe at 768 and 1920, a raw-text scan (i18n keys, `undefined`, codes; `<code>` is exempt), a focus walk against sticky bars, and a list of controls under 24 px. `scripts/visual-contact-sheet.mjs` prints the defect summary and builds the index, review sheets (`--cols` grids) and before/after pairs (`--compare`). All widths use plain viewports: phone emulation painted sticky bars and the skip link mid-page in many full-page captures (a few still do; see the audit's limitations).
- **Findings:** 24 (3 high, 12 medium, 7 low, plus 1 limitation and 1 not reproduced); 20 fixed, 2 low ones open. Fixed among others: blank onboarding illustration under reduced motion; raw audit codes and an English tab in the admin audit log (now one shared vocabulary in `packages/shared/src/audit.ts`, so a missing Bosnian label fails the typecheck); invisible search icons in glass fields; clipped filters and tabs at 390; report detail actions below the comments on phones; oversized photo placeholders; the staff queue table cut off on phones (compact rows below 1024 px); the workspace nav clipping its current tab; a 220 ms empty panel between wizard steps; map attribution clipped by a rounded corner; 3D decoration in the wizard (DESIGN_SYSTEM §8.2 forbids it); every nav item marked current on the city picker; nav links built from an unknown slug on the 404 page; an undefined "Riješeno" figure on analytics.
- **Automated results:** first run 31 defects (4 real, the rest harness noise and one emulation artifact, all fixed in the spec); final run 0.
- **Tests:** unit 161 (shared 97, API 33, web 31 incl. the new T-NAV-01/02), integration 182 (12 files), e2e 28 passed + 4 skipped by design (desktop and mobile) plus the visual capture 21/21 (desktop); the admin pages were re-captured after the last two audit-log fixes (VA-23, VA-24: 6/6). Lint and typecheck (incl. e2e) clean. All run on 2026-12-01.
- **Open (low, accepted):** offline lists without cached data stay skeletons (VA-15); admin tables scroll sideways on phones (VA-22). Limitations: Windows Chrome only, device scale factor 1, no real iOS/Android, no screen readers.

## Remaining E2E specs from TESTING §6.2 (done 2026-12-01)

- **New specs** (projects `desktop` and `mobile`/Pixel 7, installed Chrome): `auth` (registration and reset through Mailpit, throttling, sign-out), `report-create` (phone: photo, granted and denied location, draft restore), `engagement` (phone: votes with rollback, comments, follow/save), `lifecycle` (409 across two tabs, "not resolved" feedback → reopen), `authz`, `notifications`, `analytics`, `news` (adapted to owner decision Q4: no external feeds), `map` (what the map offers), and `demo-scenario` (all 17 steps of USER_FLOWS §5 across four browsers). Helpers: `e2e/support/api.ts` (acts as a page's user: session cookie, CSRF token and the app `Origin`; creates reports, moves them along the lifecycle, generates test JPEGs) and `e2e/support/mail.ts` (reads the local Mailpit). The e2e API now sends mail to Mailpit (fire-and-forget, so only the specs that open e-mail links need it running).
- **Product gaps the specs exposed, now built:** a photo picker in the staff status form for progress and resolution steps (the API took evidence, the UI could not send it; demo steps 14–15); the citizen card „Da li je problem zaista riješen?" on resolved reports with its counts (J8: the API existed, the web had nothing, so citizens could not trigger a reopen); „Otvori u radnom prostoru" on the public report page for staff who may manage it, with `?prijava=<broj>` opening the queue sheet; after a 409 the staff sheet refetches and keeps the explanation; analytics KPI tiles are labelled groups.
- **Bugs found and fixed:** the API incremented `resolution_cycle` on REOPENED instead of on every RESOLVED (DATABASE_DESIGN), so a first resolution stayed at cycle 0 and its feedback counts never showed (T-LIFE-05 now checks the counts, cycle 2 after a second resolution and feedback again in it; there is no production data yet, and dev databases may keep cycle 0 on reports resolved before the fix until reseeded). Map markers were focusable „buttons" that Enter and Space did not open (Leaflet 1.9 forwards only key events).
- **Tests (2026-12-01/05):** unit 161 (shared 97, API 33, web 31), integration 182 (12 files), lint and typecheck clean. Full e2e suite, both projects: 75 passed, 48 skipped by design, 1 failed: the visual capture for citizen @1920 hit its 7-minute cap during a 32-minute run on a machine with ~2 GB free RAM (the worker was force-killed); run on its own, the visual capture passed 21/21.
- **Not covered, with reasons:** the map has no list ↔ marker sync, snap-point sheet or viewport in the URL (CLAUDE.md asks for the viewport in the URL; still a gap), so `map.spec.ts` tests filters, count and marker selection only; the 2,000-point truncation message is unreachable with seed data; the e2e stack has no geocoder (`GEOCODER_PROVIDER=none`), so address search and reverse lookup are not exercised end to end (the demo types its address); WebKit is not configured (it would need a browser download).

## Google sign-in, real e-mail delivery, onboarding tags (done 2026-12-05)

The owner's request of 2026-12-05 and their answers to five questions (ARCHITECTURE §16 Q7–Q11, ADR 020 and 021).

- **„Ilustracija" tags removed** from the onboarding illustrations (the camera and photo simulation and the other steps); everything else is unchanged. The „Demo" and „Simulacija" labels on demo content stay (CLAUDE.md rule 1). DESIGN_SYSTEM §8.1 and rubric point 8 updated.
- **Verification e-mails to real inboxes:** sending itself was not broken. In development every e-mail goes to Mailpit (http://localhost:8025) by design and never leaves the machine; real delivery needs an SMTP provider. Brevo setup is in the README and `.env.example`. The API now checks the SMTP connection at startup and logs „e-mail delivery ready" or the SMTP error code, never the credentials (checked against Mailpit and against a closed port). Delivery through Brevo itself is not verified: it needs the owner's Brevo account and SMTP key.
- **Sign-in with Google** (on once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set): „Nastavi s Google-om" on the sign-in and registration pages; OIDC code flow with PKCE, state and nonce, no new dependency (SECURITY §3.7). A verified Google e-mail that matches an account signs in to it (audited as `user.identity_linked`). A new person lands on `/dovrsi-prijavu` with a suggested nickname (first name and surname initial, e.g. „Amra K.", from the Google profile or the e-mail address; reserved official words are never suggested; „Komšija" as the last resort), may edit it, picks a city and accepts the terms. Google-only accounts have no password: Settings says how to set one (the reset e-mail), deletion needs only the typed word, and Super Admin step-ups refuse them. New tables `user_identities` and `oauth_signups` (migration `20261205090000_google_sign_in`, also applied to `mojgrad_dev`). The flow against the real Google is not verified: it needs the owner's OAuth client. Tests use a local fake.
- **Found by the visual capture:** the nickname step overflowed at 390 px with a 34-character e-mail address (VA-25). Every displayed e-mail now wraps (`EmailAddress` breaks after „@"), and the capture checks that step at 320 px as well.
- **Also:** `npm run e2e:stack` starts the fake Google too (the e2e API is configured for it); the `/meta` and session shape tests know the new fields (`googleSignIn`, `hasPassword`).
- **Tests (2026-12-05):** unit 164 (shared 97, API 36 incl. T-OAUTH-08..10), integration 190 (13 files, incl. T-OAUTH-01..07 and 11), lint and typecheck clean. E2E, functional specs on both projects: 56 passed, 29 skipped by design, 1 failed: T-MOTION-01 on mobile, a test race (`/` swaps its splash for the onboarding once the session is known, and the test read the style of the splash's aurora after it was removed); it now reads in one page task and polls, 20/20 over 5 repeats per project. Visual capture (desktop, guest role): 390 with the 320 pass, 768, 1440 and 1920 clean; the other roles were not re-captured (their pages only gained the wrapping e-mail).
- **Known gaps:** the authorization-matrix completeness test that TESTING §4.3 describes was never built (now stated there; authorization is tested per module and in `authz.spec.ts`); admin tables still scroll sideways on phones (VA-22).

## 3D removed, swoosh logo, sign-in from local addresses (done 2026-12-06)

The owner's requests of 2026-12-06 (ADR 022 and 023).

- **3D removed, previous design kept.** Every CSS 3D shape is gone: the extruded pin, orbs, the tumbling ring and the glass cube around the onboarding illustration, the hero scene on the desktop auth panel and the accents on the home KPI and „Prijavi problem" cards (`Scene3D.tsx`, its keyframes and its utilities are deleted). Nothing replaces them; layout, colours, the aurora and the illustrations are unchanged. A Duolingo-style cat mascot was tried first, as asked, and removed again the same day when the owner rejected it; nothing of it remains.
- **New logo.** The mark is a swoosh that opens into a leaf, with a sparkle („swoosh, cleaning, eco"), on the same gradient tile. The favicon, the PWA icons (192, 512, maskable) and the Apple touch icon are regenerated from the same paths.
- **„Zahtjev nije poslan sa MojGrad.ba" on sign-in** was never about the e-mail address (Gmail, Yahoo and organisation addresses all sign in the same way). The origin check (SECURITY §4) refused every sign-in when the app was opened through `127.0.0.1` or a network address (the owner's Vite listens on `0.0.0.0` for phone testing), because `Origin` was not `APP_ORIGIN`. In development, local and private-network addresses now pass (ADR 023); test and production keep the exact match, and the message names the expected address. Checked on the running dev server: a demo account signs in at `http://127.0.0.1:5173`, the API accepts a `192.168.x.x` origin and still refuses a foreign one. Not checked on a real phone.
- **Google, checked again:** the code has been in place since 2026-12-05; the button stays hidden until `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are in `.env`. The owner created a Google OAuth client the same day and put both values in the local `.env` (not in the repo, not in chat). Checked: `/meta` reports `googleSignIn: true`, the button shows at `http://localhost:5173`, the start endpoint redirects to Google with the localhost callback, PKCE, state and nonce, and Google answers with its sign-in page (no `redirect_uri_mismatch`, no `invalid_client`). The secret is used only when the code is exchanged, so a complete sign-in by the owner is still to be confirmed. Google allows plain http only on localhost and no raw IP addresses, so in development it works only at `http://localhost:5173`, and on phones once the app is on https (Phase 13). Development builds say so where the button would be; both cases were seen in the browser (before the client existed, and with the client through a LAN address). README has a phone-testing note.
- **Also:** the „Smanji animacije" hint no longer mentions 3D effects; DESIGN_SYSTEM's success-moment description now matches the app (a check badge with confetti).
- **Phase 12 mini-plans** written (IMPLEMENTATION_PLAN, open questions Q12–Q15); nothing is built before the owner approves them.
- **Tests (2026-12-06):** lint and typecheck clean; unit 165 (shared 97, API 37 incl. T-CSRF-07, web 31); integration 191 (13 files, incl. T-CSRF-06). E2E for the touched areas on both projects (auth, google-auth, a11y, keyboard-reflow incl. T-MOTION-01/02, pwa): 32 passed, 10 skipped by design. Visual capture for guest @390/768/1440/1920 and citizen @390/1440: 6 of 6 passed, 136 states with 0 defects (VISUAL_AUDIT). Screenshots spot-checked: landing and guest home at 390 from the capture; onboarding, home and sign-in at 1440 in the dev server. Not re-run for this change: the other capture roles and the remaining functional specs (demo scenario, wizard, map, lifecycle and others).

## Phase 12.1: Citizen initiatives and volunteering (done 2026-12-06)

The owner approved the Phase 12 mini-plans on 2026-12-06 without answering Q12–Q15, so their defaults apply (ARCHITECTURE §16). The plan and its deliberate differences: IMPLEMENTATION_PLAN, Phase 12 mini-plans, 12.1.

- **Citizens:** `/:citySlug/inicijative` lists active („Prikuplja podršku", „Zakazana") and past („Završena", „Otkazana") initiatives with a kind filter, both in the URL. The sidebar has „Inicijative"; on phones the city home's „Inicijative građana" section is the way in. A verified citizen starts one at `/:citySlug/inicijative/nova` (kind, title, goal, description, optional start and end, place text and map point, up to four photos); a start time makes it „Zakazana". The detail page has the pressed toggles „Podržavam" and „Učestvujem" (optimistic, with rollback), organiser news (an important one notifies supporters and participants), share and flag. Everyone sees how many take part; only the organiser sees their display names, never e-mail addresses (Q13).
- **Organisers:** edit (`/inicijative/:id/uredi`), schedule, complete or cancel behind confirmations (completed and cancelled initiatives are read-only), post news, see who signed up. Status and schedule changes notify supporters and participants once per change.
- **Institutions (Q12):** staff of an institution in the city endorse an initiative officially for their own institution, a Super Admin for any; the organiser, supporters and participants are notified. Only the endorsing institution or a Super Admin may change or withdraw an endorsement (VA-29).
- **Moderation and profiles:** initiatives can be flagged; a hidden one leaves the lists, stays readable for its organiser and notifies them. Public profiles count supported visible initiatives (G-29).
- **API and data:** `/initiatives` (list, detail, create, edit and status with `expectedStatus`, news, support, participation, endorsement, photos through `POST /initiatives/images`), policies in `core/auth/policies.ts`, counters changed under a row lock in the same transaction, audit entries, deduplicated notifications, rate limits (5 new initiatives and 30 news posts a day per person; support and sign-ups share the vote budget). No migration: the tables have existed since the first one (DATABASE_DESIGN §4.9). Seed: 17 demo initiatives (Sarajevo, Tuzla and Banja Luka three each, including a clean-up with the coordinating institution's simulated endorsement; the other eight cities one each), 89 supports and 69 sign-ups as real rows. OpenAPI regenerated: 85 paths, including the three Google sign-in routes that the 2026-12-05 commit had left out of the file.
- **Found by the visual capture and review, fixed:** the detail's facts broke the definition-list structure (axe, VA-26); the start button and the toggles overflowed at 320 px (VA-27, VA-28); staff whose institution already endorsed an initiative saw a „Službeno podrži" that changed nothing, and staff of another institution could replace that endorsement (VA-29); phones had no way in when a city had no active initiative (VA-30); the side column stayed sticky with the organiser's and staff panels (VA-31); the „Važno" checkbox was a native 20 px box and the form's back link 22 px tall (VA-32); one „Nije obavezno" sat out of line (VA-33). Eight findings, all fixed (VISUAL_AUDIT).
- **Dev tooling:** `npm run dev` no longer hands a preview tool's `PORT` to both servers (the API took it and clashed with Vite on 5173).
- **Performance:** entry + home route 222.0 kB gzip (budget 200 kB; 217.7 kB at the end of Phase 10, PERFORMANCE §1). The home section loads as its own 0.9 kB chunk; imported directly it put the home route at 226.0 kB. The entry JS grew from 192.5 to 196.0 kB since Phase 10 over three changes that were not measured one by one; the initiative strings are at most about 2.5 kB of it. Analytics 132.4 kB (over by 2.4 kB, Recharts).
- **Tests (2026-12-06):** lint and typecheck (incl. e2e) clean; unit 165 (shared 97, API 37, web 31); integration 203 (14 files, incl. T-INIT-01..11). E2E, every functional spec on both projects: 62 passed, 34 skipped by design, 0 failed (4.0 min), including `initiatives.spec.ts` (T-INIT-E2E-01..05, desktop) and the initiative list, detail and form added to `a11y.spec.ts` (axe: nothing at any impact) and to T-REFLOW-01. Visual capture: full matrix 21/21 with 0 defects in 244 checked states (61 page states), then the citizen role twice more after VA-32 and VA-33 (4/4 each, 0 defects). The home section without active initiatives was checked by hand on the e2e stack at 390 px (VA-30).
- **Not built or not verified:** the background jobs of ARCHITECTURE §7.4 other than the media purge (no counter reconciliation, no reminders); per-type notification settings (none exist yet); the initiatives E2E runs on desktop only (the phone uses the same components, and the capture covers 390 px); the seed has no initiative photos (the form test uploads one); Lighthouse was not re-run; no real phone.

## Phase 12.2: Problem heat map (done 2026-12-06)

Built from the approved mini-plan (IMPLEMENTATION_PLAN, Phase 12 mini-plans, 12.2, with its deliberate differences).

- **Map:** `/:citySlug/mapa` has a „Prikaz mape" switch („Markeri" / „Toplotna mapa", `?prikaz=toplotna`, kept on reload). The heat map counts visible reports without duplicates in cells of about 300 × 300 m, under the same status and category filters as the markers, in five steps of one purple hue with an outline (DESIGN_SYSTEM §2.4). The panel at the bottom explains the cells and shows a legend whose classes come from the counts themselves (at most five, contiguous, ending at the busiest cell). „Tabela" lists the 20 busiest cells (area, address, most common category or „različite kategorije", count). „Prikaži polje N na mapi" or a tap on a cell selects it and fits the map to it; below 1024 px the table closes first so the cell stays in view. The count pill shows the reports the heat map counts, and marker requests stop while it is shown. More than 2000 cells: the busiest 2000 are drawn with a note to narrow the filters.
- **Analytics:** „Grad u brojkama" gets „Mjesta s najviše prijava": up to five cells of the selected period with at least two reports each (one report is not a concentration), with area, address and most common category, a link to the heat map, and a note that the map counts all reports to date. The methodology section has the definition (ARCHITECTURE §10.3).
- **API and data:** `GET /analytics/cities/{citySlug}/density`, public and cached like the other analytics (API_DESIGN §5.11). One SQL query groups the reports per cell, picks the most common category, unit and address, and computes the totals with window functions before the 2000-cell cap. The grid and legend rules live in `packages/shared/src/density.ts` and are used by the API, the web app and the tests. No migration, no new dependency (no `leaflet.heat`), no reverse geocoding: a cell's area is the administrative unit with most of its reports, and its address is the most common address text, which report cards already show. OpenAPI regenerated: 86 paths.
- **Found and fixed while building and reviewing:**
  - Leaflet applies `pathOptions` through `setStyle`, which ignores `className`, so the cells first drew without their shade classes. The class is now a constructor prop, with the shade in the key.
  - A cell with four reports in four categories read „najčešće X (1)"; it now says „različite kategorije".
  - Several hotspot tiles showed the same municipality name; the address tells them apart.
  - Single-report cells were listed as hotspots; the list now needs at least two reports per cell.
  - VA-34, older than this phase: from 1024 px up the map card's rounded corner clipped the end of the tile attribution. It is now an inset pill, as in the wizard (VA-11).
- **Performance:** map route 87.7 kB gzip (budget 90 kB; +3.5 kB). Entry + home 222.5 kB (+0.5 kB, budget 200 kB). Analytics 133.0 kB (+0.6 kB, budget 130 kB; Recharts). The hotspot card loads as its own 1.3 kB chunk and never pulls in Leaflet (PERFORMANCE §1).
- **Tests (2026-12-06):**
  - Lint and typecheck (incl. e2e) clean.
  - Unit 172 (shared 104, incl. T-HEAT-01/02; API 37; web 31). Integration 207 in 15 files, incl. T-HEAT-03..06 against PostgreSQL.
  - One run of the whole Playwright suite on both projects: 86 passed (65 functional, 21 visual capture), 56 skipped by design, 0 failed (11.6 min). This includes T-HEAT-E2E-01 (both projects) and 02 (desktop), the heat map in `a11y.spec.ts` (axe: nothing at any impact) and T-REFLOW-01.
  - Visual capture: 21/21 passed, 256 checked states (64 page states, incl. map-heat, map-heat-table and map-heat-selected), 0 defects. After VA-34 the guest role was re-captured at 1440 and 1920 (2/2, 70 states, 0 defects), and the map specs were re-run (7 passed, 1 skipped by design).
  - `npm run build` passes.
- **Not built or not verified:**
  - The map page has no period filter, so its heat map counts all time, like the markers. The viewport is still not in the URL.
  - The grid is planar (`floor` on degrees), without PostGIS (ARCHITECTURE §12).
  - The 2000-cell message is not reachable with seed data; only T-HEAT-05 covers the cap.
  - T-HEAT-E2E-02 runs on desktop only.
  - Lighthouse was not re-run, and nothing was checked on a real phone.

## Phase 12.3: Recognitions (done 2026-12-06)

Built from the approved mini-plan (IMPLEMENTATION_PLAN, Phase 12 mini-plans, 12.3, with its deliberate differences), with the defaults for Q14 and Q15 (ARCHITECTURE §16).

- **Profiles:** „Priznanja" on `/profil` and on the public profile `/korisnici/:userId` (only while it is public). Each recognition shows an icon, its name and „Kako se dobija". There are five: „Prvi korak", „Riješeno uz tvoju pomoć" (levels 1, 5 and 20; levels 5 and 20 show „5+" and „20+"), „Pouzdan izvor", „Provjerivač" and „Organizator". The own profile says which reports count and has „Sva priznanja i kako se dobijaju" with all five rules, so the ones not earned yet are explained without a progress checklist. No points, no leaderboard, no notifications (Q15), no volunteer badge (Q14). The public-profile switch's hint now says that others also see your recognitions.
- **Rules and data:** the rules and thresholds live in `packages/shared/src/recognitions.ts` (used by the API and the tests), and `lifecycle.ts` gains two status groups (accepted, refused); ARCHITECTURE §10.4 lists them. The facts come from one SQL query per profile (`apps/api/src/modules/users/profile-facts.ts`), which also gives the public profile its three numbers (0.28 ms execution on the demo data). Only reports published under the person's name count; anonymous ones neither earn nor cost. Hidden reports never earn, and refused ones count against even when hidden. No migration, no new table, no new dependency, no cache.
- **API:** `GET /users/me/recognitions` (the own list, also while the profile is private; `private, no-store`) and `recognitions` on `GET /users/{userId}` (now `private, no-cache`, so a profile made private is not shown from a cache). OpenAPI regenerated: 87 paths.
- **Found and fixed while building and reviewing:**
  - A multi-value `z.literal()` reached OpenAPI with its first value only, so the level is a union of three literals.
  - VA-35: axe `definition-list` and `dlitem` on the open list of all recognitions, the same mistake as VA-26. The capture opens the list; `a11y.spec.ts` scans the profile with it closed, where axe skips its content.
- **Performance:** entry + home 223.1 kB (+0.6 kB, mainly the Bosnian strings; budget 200 kB). Map 87.7 kB and CSS 30.8 kB unchanged; analytics 132.9 kB, a route this phase did not touch. The recognitions section is a 1.9 kB chunk shared by both profile pages (PERFORMANCE §1).
- **Tests (2026-12-06):**
  - Lint and typecheck (incl. e2e) clean.
  - Unit 180 (shared 112, incl. T-REC-01 and the status groups; API 37; web 31). Integration 216 in 16 files, incl. T-REC-02 and T-REC-03 against PostgreSQL.
  - One run of the whole Playwright suite on both projects: 90 passed (69 functional, 21 visual capture), 56 skipped by design, 0 failed (14.6 min). This includes T-REC-E2E-01 and 02 on both projects and the citizen's public profile in `a11y.spec.ts` (axe: nothing at any impact).
  - Visual capture: the first run (citizen and staff) found VA-35 (6 of 8 tests passed, 4 axe results). After the fix the citizen re-capture passed 4 of 4 (72 states, 0 defects), and the full matrix in the suite run passed 21 of 21 (268 checked states, 67 page states, incl. profile-recognitions-all, public-profile and profile-staff; 0 defects).
  - `npm run build` passes.
- **Not built or not verified:**
  - Links from author names to public profiles (IMPLEMENTATION_PLAN 12.3).
  - No demo user has „Provjerivač" (at most one accepted resolution feedback each) or the 20+ level of „Riješeno uz tvoju pomoć", so those states are covered only by the unit and integration tests. The e2e data has nobody at level 5 either, so the captures show no level pill; the „5+" pill was checked by hand on the dev server (desktop and 390 px).
  - Lighthouse was not re-run, and nothing was checked on a real phone.

## Phase 13: Deployment, documentation, presentation readiness (built 2026-12-06, not deployed)

Built for the owner's Q7 answer, free hosting: Render's free plan and Neon's free Postgres, both in Frankfurt (ADR 024). Going live needs the owner's Neon, Render and Brevo accounts, the Google redirect URI and a push (`OPERATIONS.md` §1). The differences from the original plan are listed under Phase 13 in IMPLEMENTATION_PLAN.

- **Image and start:**
  - `Dockerfile`: multi-stage on `node:24-bookworm-slim`, pinned by the digest of its multi-platform index (Node 24.23.0). `npm ci --ignore-scripts`; the runtime stage has production dependencies only and runs as the non-root `node` user. It has a health check, and no source maps or test tile.
  - Start: `docker/start.sh` runs `dist/prepare.mjs` (`apps/api/scripts/prepare-production.ts`) as the database owner. That step provisions `mojgrad_app` with the same grants and timeouts as locally, runs `prisma migrate deploy` and seeds an empty database (`--if-empty`). It starts the Prisma CLI and the seed only when they have work (T-DEPLOY-04). The server then starts without the owner's credentials in its environment.
  - `render.yaml`: a Blueprint for one free web service with health check `/api/health`, deploying only after the GitHub checks pass.
- **One origin:** the API serves the built web app (`WEB_DIST_DIR`, `core/http/web-app.ts`) with its CSP and headers. The rules live in `packages/shared/src/web-security.ts`, and `vite preview` sends the same headers, so the e2e suite runs under the production CSP. Hashed assets are cached as immutable; `index.html` revalidates.
- **Storage and mail:**
  - `STORAGE_DRIVER=database` keeps image variants in `media_objects` (migration `20261207090000_media_objects`), served under `/media`.
  - `MAIL_DRIVER=brevo` sends through Brevo's HTTPS API, with a startup check.
- **Rate limits:** `RATE_LIMIT_IP_FACTOR` (1–50) multiplies only the per-network limits, for events. The rate-limit table is created once at startup.
- **CI:** a new `docker` job builds the image and runs it against a Postgres 17 service with a non-superuser owner. It then runs the smoke script (`scripts/docker-smoke.sh`), checks that only `mojgrad_app` is connected and that the server's environment holds no owner credentials, restarts the container and smoke-tests it again.
- **Operations and presentation:**
  - `docs/OPERATIONS.md`: going live, start sequence, Brevo, client address check, events, backup and restore, base image, rotation, incidents, free-plan limits.
  - `docs/PRESENTATION.md`: checklist, demo reset, rehearsal script, wake-up, offline plan, audience.
  - `npm run demo:reset`: only a `*_demo` database, never `MIGRATOR_DATABASE_URL`.
  - Other docs: ARCHITECTURE §6.2, ADR 024 and §17 (known limitations, future improvements); `media_objects` in the ER diagram; the README hosting section; `.env.example`; the design docs' status lines (they still said "proposed").
- **Found and fixed while building:**
  - The restore drill crashed the server at startup: on a database without the rate-limit table, the limiters ran `CREATE TABLE IF NOT EXISTS` at the same moment, and Postgres failed the losers with 42710 or 42P07. A probe of 20 cold starts with 19 limiters each had 4 of the 380 table creations fail. Fix: `prepareRateLimitStore` creates the table once before the limiters start (T-ABUSE-06).
  - `pg_dump` as the owner cannot read the `pgboss` and `ratelimit` schemas, which `mojgrad_app` owns. Dumps exclude them; they rebuild themselves.
  - An empty Docker build argument replaced the map defaults with an empty string, so `map-config.ts` now treats empty as unset.
  - T-NOTIF-E2E-01 read the bell's count before it had loaded (expected 1, got 3). The starting count now comes from the API.
  - With Render's free plan imitated locally (512 MB, 0.1 CPU), a start with nothing to do took 156 s. The Prisma CLI needed most of it to report "No pending migrations to apply", and the seed process needed 17 s to find the data. Every wake-up from sleep pays that. The start step now reads `_prisma_migrations` and the cities table itself and starts neither process when there is nothing to do; the same start then took 32 s. The skip rule copies how `prisma migrate deploy` 7.10.1 behaved against a throwaway database (a failed migration still reaches the CLI and stops the start with P3009).
- **After the first push (2026-12-06):**
  - With the owner's OK, the 13 local commits went to GitHub (`483c1a1..8a6f974`). CI failed there: "Lint, typecheck, unit" stopped at the typecheck and "API integration" at the tests, because `apps/api/src/core/storage/storage.ts` and `urls.ts` were missing. "Build" and "Docker image" wait for the first job, so they were skipped. Nothing was deployed (Render is not connected yet).
  - Cause: the `.gitignore` rule `storage/`, meant for the runtime upload folder, also matched `apps/api/src/core/storage`, so those two files had never been committed. Local builds, the tests and the image built from the working folder had them; a clean checkout did not. The earlier check for ignored files missed them because it left out paths containing `/storage`. Fix (`8738e6a`): the rule is anchored to the root (`/storage/`) and both files are committed.
  - Every CI step was then run on Linux from a `git archive` of the commit (`node:24-bookworm-slim`, Postgres 17 set up by the CI roles script, the CI environment variables). That found two failures the typecheck had hidden (`0f0a37f`):
    - The OpenAPI drift step loaded `../../.env`, which CI does not have. The script now uses `--env-file-if-exists`.
    - `npm audit --omit=dev --audit-level=high` reported a high advisory in `effect` 3.20.0, which `@prisma/config` 7.10.1 pins (GHSA-7589-6fvf-x4pw, fixed in 3.22.1). The root `package.json` overrides it to 3.22.6 (`SECURITY.md` §14). Prisma generate, the migrations and the integration tests run with it.
  - With the owner's OK, the fixes went to GitHub (`8a6f974..b1fc329`). CI passed there: all four jobs, including the first run of the `docker` job on GitHub's runner (build, start, smoke test, restart).
- **Tests (2026-12-06):**
  - Lint and typecheck (incl. e2e) clean.
  - Unit 199: shared 115 (incl. T-DEPLOY-01), API 53 (incl. T-DEPLOY-03/04, T-MAIL-02/03, T-ABUSE-05), web 31.
  - Integration: 224 in 18 files, all passed (incl. T-DEPLOY-02, T-STORE-01/02 and T-ABUSE-06), run again after Docker Desktop was restarted.
  - Playwright, first run of the whole suite on both projects: 89 passed, 56 skipped by design, 1 failed (T-NOTIF-E2E-01, fixed above; the spec then passed on its own). No CSP violations.
  - The second full run was cut short. Docker Desktop shut down at 15:39 while the suite ran (no Docker command was running from this session then), taking the test database with it. The first 67 of 146 tests ran without a failure. The 68th (visual capture, admin @390) got HTTP 500 `INTERNAL_ERROR` from the API while the database was gone. The run was stopped there.
  - Third full run, after Docker Desktop was restarted: 90 passed, 56 skipped by design, 0 failed (16.4 min, both projects). No CSP violations. The e2e stack runs the API from source, so the later start-step change does not affect it.
  - By hand, against a throwaway local Postgres 17 with a non-superuser owner: the production bundles' first start (role, 4 migrations, demo seed, 7 s), the smoke script, only `mojgrad_app` connected, an idempotent second start (3 s), the restore drill (`OPERATIONS.md` §6.3) and `npm run demo:reset` with its three refusals.
  - `npm run build` passes.
  - The Docker image, built from the pinned base image (308 s, 943 MB) and run locally through the steps of the CI `docker` job, also with Render's free plan imitated: all checks passed. Numbers and details in `TESTING.md` §4.3e and `OPERATIONS.md` §2.
  - The CI steps on Linux from a `git archive` of `0f0a37f`: npm ci, Prisma generate, lint, typecheck, unit, OpenAPI (no drift), integration (224 in 18 files), build and the audit (0 vulnerabilities) all passed.
  - The image built from a `git archive` of `0f0a37f`, as Render builds it: smoke script green on the first start (7.8 s) and after a restart (1.4 s, demo seed skipped), only `mojgrad_app` connected, health check healthy.
  - CI on GitHub for `b1fc329`: "Lint, typecheck, unit" (46 s), "API integration" (81 s), "Build" (35 s) and "Docker image" (81 s), all passed.
- **Not built or not verified:**
  - Everything that needs the real Render, Neon or Brevo accounts (`OPERATIONS.md` §1.5), including the proxy hop count and the real start and wake-up times.
  - The manual rehearsal on the presentation machine, and anything on a real phone.
  - Lighthouse was not re-run.

## Quality pass after Phase 13 (2026-12-06)

Quality items that ARCHITECTURE §17.2 listed as remaining.

- **Authorization matrix (`TESTING.md` §4.3):**
  - `apps/api/test/authz/matrix.ts` gives every `/api/v1` route (108) its access level and a probe that changes nothing. `matrix.int.test.ts` sends each probe as seven archetypes: guest, unverified, citizen, suspended, officer, moderator and Super Admin (T-AUTHZ-MATRIX-01, 756 tests).
  - The completeness test fails when a route has no row, a row has no route, or the access levels differ (T-AUTHZ-MATRIX-02).
  - T-AUTHZ-MATRIX-03: citizen writes need a verified e-mail even where the route only asks for sign-in.
  - T-AUTHZ-CITY-01..06: a Tuzla officer against Sarajevo reports, reopen requests, official responses, hidden content, announcements and endorsements.
  - The matrix found no authorization gap. Every expectation that failed on the first run was a probe outcome guessed wrong while writing the table:
    - Google routes answer 404 or redirect while Google is off;
    - three lists need a `city` parameter;
    - uploads refuse JSON with 415;
    - removing a vote already asks for a verified e-mail.
  - It confirmed one difference between the docs and the code: `API_DESIGN.md` §4.1 says a Super Admin reads workspace data, but every workspace route needs a membership. That table also lists capabilities that have no route yet. Both are now noted under the table; whether a Super Admin should read the workspace is the owner's call.
- **Bundle budgets (`PERFORMANCE.md` §1):**
  - After Phase 12.3 two budgets were over: the entry and home route at 223.1 kB gzip (budget 200) and the analytics route at 132.9 kB (budget 130). Now: entry and home 197.8 kB, map 81.5 kB (90), analytics 127.2 kB, CSS 30.9 kB (35). All four are within, with 2.2 kB to spare on the entry and home route.
  - The Toaster loads lazily. Code raises toasts through `@/lib/toast`, which holds a toast raised before the Toaster has mounted (T-TOAST-01).
  - Motion runs only inside `MotionScope`, on the onboarding walkthrough and in the report wizard. The vote count roll and the vote arrow pop are CSS keyframes.
  - The analytics status donut is SVG (`StatusDonut.tsx`, T-ANL-DONUT-01..02) instead of Recharts' `PieChart`. It now starts at 12 o'clock and runs clockwise.
  - ESLint rejects `sonner` outside the Toaster, and Motion outside `MotionScope` and its two pages.
  - CI's `build` job runs the size report with `--strict` after the build (NFR-PERF-03): the table goes to the job summary, and an exceeded budget fails the job. Checked locally that the step passes within budget and fails with a budget set below the measured size. It has not run on GitHub yet.
  - Checked by hand in the dev preview: the donut on Sarajevo's analytics; the count roll and the arrow pop in the UI gallery (the old number's copy is removed when its animation ends); toasts through the lazy Toaster; Motion running on `/o-platformi` and the wizard opening without console errors.
  - Noticed, not changed: `DESIGN_SYSTEM.md` §7 describes a bottom sheet with a Motion spring, and `components/ui/sheet.tsx` points to `patterns/BottomSheet`, but no such component exists in the code.
- **Tests (2026-12-06):** the new file has 764 tests, all passing. The whole integration suite: 988 tests in 19 files, all passing. Lint and typecheck clean. Checked by hand that the matrix catches a mistake: `GET /admin/stats` opened to signed-in users failed four cells and the completeness test.
- **Tests for the bundle pass (2026-12-06):** lint and typecheck (incl. e2e) clean. Unit tests: 202 (shared 115, API 53, web 34, of which T-ANL-DONUT-01..02 and T-TOAST-01 are new). The whole Playwright suite on both projects: 90 passed, 56 skipped by design, 0 failed (15.4 min). That run includes the visual capture, full matrix: 21 of 21 tests passed, 269 screenshots, 268 checked states, 0 defects, and the same list of targets under 24 px as after Phase 12.3. The analytics donut was reviewed in the captures at 390, 1440 and 1920. This pass changed no API code; the integration suite, re-run on the final tree (`8776089`), passed: 988 tests in 19 files.

## Phase 14 planning (2026-12-11)

- **The owner asked for:**
  - a city air-quality index from a free public source;
  - a dashboard for authorities, for desktop and mobile;
  - a designed verification e-mail (nodemailer, looking good in Gmail);
  - workers, added by institutions, who photograph finished work;
  - Web Push;
  - a notice board for each city, with news taken from the cities' official sites.

  Sharing comes later.
- **The review:** I checked each request against the code and the rules, then asked the owner six questions. The answers are in ARCHITECTURE §16, Q16 to Q21. The main points:
  - No news scraping (Q4, rule 6, Q20).
  - WAQI's terms (read 2026-12-11) rule out a history archive and rankings. They require attribution, and a notice to WAQI before public use.
  - The worker role changes rule 4 (ADR 026, written with the build).
  - Nothing push-related existed: no keys, no subscriptions and no push handler in the service worker.
- **The plan:** mini-plans in `IMPLEMENTATION_PLAN.md`, Phase 14, in the order 14.1 to 14.6.
- **Approved the same day.** The owner asked for the whole phase without questions, with each part committed locally. The app stays on localhost and will not be deployed (Q22).

## New logo and clearer map names (2026-12-11)

- **The owner sent a new logo idea:** a tree whose round crown holds a small house, with the trunk turning into a path along the ground. Drawn again on the 32-unit grid as a white mark on the Fairy gradient tile (ADR 025, `DESIGN_SYSTEM.md` v2.2):
  - `Logo.tsx` exports the geometry, and `scripts/generate-icons.mjs` builds every icon from it: favicon, PWA icons, the maskable icon (the mark kept inside the safe circle), the Apple touch icon, and a 96 px tile for the e-mails (`apps/api/src/core/mail/brand-logo.ts`).
  - The house is cut out of the crown in the tile's gradient, so it reads at 16 px and in the inverse (white tile) version.
  - Checked by eye: tile and inverse at 16, 32 and 48 px, the maskable icon inside the circle mask, the Apple touch and PWA icons, and the sidebar on the dev server.
- **„Toplotna mapa" is now „Prijave po području":** the owner found the old name unclear (VA-36).
  - The map switch reads „Svaka prijava" / „Prijave po području"; the URL value is `prikaz=podrucja`.
  - The old `prikaz=toplotna` still opens the area view, so saved links keep working (T-HEAT-E2E-01 checks it).
  - Analytics links „Pogledaj sva područja na mapi"; the methodology names the new view.

## Phase 14.1: Designed e-mails (done 2026-12-11)

- **One Gmail-first layout for all four e-mails** (verification, account exists, password reset, password changed) in `core/mail/templates.ts`:
  - a 600 px table layout with inline styles only: no SVG, scripts, `<style>`, classes or web fonts;
  - the tree-and-home logo as an inline PNG (`cid:`, 96 px shown at 44) next to the text wordmark, so it shows without a public site. SMTP sends it as an inline attachment; the Brevo HTTPS driver drops it and keeps the wordmark;
  - the brand colours (button Brand 600 with white text, 5.27:1), a 48 px button, a hidden preheader, the link as text under the button, and a footer that says why the message came;
  - each whole message, logo included, is 15–16.5 kB, far under Gmail's 102 kB clipping limit.
- **Link expiry in words:** the verification and reset e-mails say until when the link works, from the token's `expiresAt` in `Europe/Sarajevo`: „Link vrijedi do subote, 12. decembra 2026. u 14:35". `issueToken` now returns the expiry with the token. In HTML, „u 14:35" and „12. decembra" never break across lines.
- **Password changed:** says when („Promijenjeno: 11. decembar 2026. u 11:44") and links to a new password at once („Nisi to bio/la ti?").
- **Tests:** T-MAIL-04..07 (unit, 4 tests): escaping, times across both daylight-saving changes and the turn of the year, Gmail-safe markup and size, the inline logo by driver. The auth and account integration tests (50) and the sign-in e2e (`auth.spec.ts`: 4 passed, 4 skipped by design) pass with the new templates.
- **Checked by eye in Mailpit** at 320, 390 and 1440 px: all four e-mails, no sideways scroll at 320. Mailpit's HTML check: 92% supported, 7% partial, 1% unsupported across clients; for Gmail, `word-break`, `margin` and the `<body>` element are partial, and the preheader's `display:none` is not supported in Gmail's mobile web view, where the preheader text could show.
- **Not verified:** real Gmail (web, Android, iOS), including its dark mode. That needs a real inbox through Brevo (`OPERATIONS.md` §1) and was not done.


## Phase 14.2: City air quality (done 2026-12-11)

- **Source:** the World Air Quality Index project (WAQI) with the owner's personal token (`WAQI_TOKEN` in the local `.env`, not in the repository or the chat), official stations only (Q16). Real answers confirmed the shapes before the code was written (ARCHITECTURE §11.5): errors arrive with HTTP 200, `"-"` means no value, `time.v` is local time written as UTC (never used), and one station (12656 „Visoko centar") is listed at Zenica's coordinates, so it shows in Zenica.
- **API:** `GET /api/v1/air-quality/cities/:citySlug` (public, API_DESIGN §5.18), `airQuality` in `/meta`, and the module `modules/air-quality` (WAQI client and parsers, service, route, job). Two tables, `air_quality_stations` and `air_quality_city_states` (migration `20261211090000_air_quality`, also applied to `mojgrad_dev`), hold only the latest reading per station; a refresh deletes stations that left the box. Refreshes: a job at :05 and :35, and on demand when a page finds the cache 30 minutes old, one per city at a time, with a 5-minute pause after a failure. Nothing older than 3 hours is served. The token never leaves the server and no user's location is sent.
- **Web:** „Zrak danas" on the city home (its own chunk, only while the feature is on): the city's highest current index with its category (icon, label and colour, DESIGN_SYSTEM §2.5), the station, the time, links to WAQI and the agencies, and „Podaci nisu u potpunosti provjereni". `/:citySlug/zrak` lists every station with its pollutant indices, a chip for old readings and its sources, then what the categories mean (the US EPA's descriptions in Bosnian, credited). „Izvori podataka" explains the source and the terms. Without a token none of it shows.
- **Against the real WAQI on the dev stack (2026-12-11):** Sarajevo showed its 5 official stations (at 12:00, for example, Ilidža 163 „Nezdrav" and Bjelave 27 „Dobar"), Trebinje „Nema mjerne stanice", an unknown city 404. The job ran at 13:05 and refreshed the 9 cities not refreshed in the previous 30 minutes, without a failure; it skipped Sarajevo and Trebinje, which the pages had refreshed at 12:54.
- **Tests** (TESTING §4.3f and §6.2), every one against a local fake WAQI, never WAQI itself:
  - unit: T-AIR-01 (shared, 2 tests), T-AIR-02..03 (WAQI parsers, 4), T-AIR-10..11 (web, 2);
  - integration: T-AIR-04..09 (`test/air-quality.int.test.ts`, 6);
  - e2e: T-AIR-E2E-01..02, 4 passed (desktop and mobile) against `e2e/support/fake-waqi.mjs`. The e2e API now gets a fake token and base URL, so a developer's real token never reaches the e2e stack. `a11y.spec.ts` covers `/sarajevo/zrak` and `/tuzla/zrak`: 10 of 10 passed;
  - the authorization matrix: 771 of 771 with the new public row;
  - the whole integration suite: 1,001 tests, 999 passed. The 2 failures were `/meta` tests in `places.int.test.ts` that still expected the old body; with `airQuality` added, that file passed 6 of 6. Lint, typecheck and every unit suite pass (117, 61 and 36 tests).
- **Visual review:** the new pages, the city home and data sources at 390, 768, 1440 and 1920 (+320), with the new `VISUAL_PAGES` filter of the capture: no automated defects. Looking at the captures gave five small fixes (VISUAL_AUDIT VA-37 to VA-41), checked in two re-captures.
- **Bundle:** entry and home route 199.4 of 200 kB (197.8 after the bundle pass), mainly the new Bosnian strings; the card and the page are separate chunks (1.2 and 2.0 kB, plus 2.0 kB shared). Splitting the catalogue comes next, before 14.3 (PERFORMANCE §1).
- **Limits:**
  - WAQI's terms require a prior e-mail to WAQI for public use by a non-profit. The app stays on localhost (Q22); before any public deployment, e-mail WAQI or leave the token empty (OPERATIONS §1.4).
  - A real WAQI outage was not observed; errors, slowness and over-quota answers were tested against the fakes only.
  - The figures above are from one moment: the values change every hour.

## The owner's own drawing as the logo (2026-12-11)

- **The owner sent the logo itself,** white on a transparent background, and asked for exactly that mark on the tile, with the gradient kept. The redraw from earlier the same day had its own crown, house and trunk; it is gone (ADR 025, amended; `DESIGN_SYSTEM.md` v2.3).
- **Traced, not redrawn:** `scripts/trace-mark.mjs` turns the owner's file (`apps/web/brand/mark-source.webp`, now in the repository) into one path on the 32-unit grid, `components/brand/mark-path.ts`: the outline at half opacity, corners where it turns, straight runs as lines, the rest as cubic Béziers. 2 outlines (the tree and the window), 35 segments, 1.1 kB. Against the drawing at 1024 px: at most 0.45 px off (median 0.08 px), 0.25 % of the area differs; the script refuses anything over 0.6 px.
- **One source:** `Logo.tsx` and `generate-icons.mjs` read the same path, so no copy is kept by hand. The house is a true cut-out, so the tile's gradient shows through it. The mark keeps the old footprint: centred, 24 of 32 units tall.
- **Regenerated:** the favicon, the PWA icons (the maskable one keeps the mark inside the safe circle: 11.4 of 12.8 units), the Apple touch icon and the e-mail logo. The aurora and the test tile, which the same script writes, came out byte for byte the same.
- **Checked:** by eye, the drawing placed on the tile next to the trace at 256, 64, 32 and 16 px (no visible difference), every icon, and the sidebar on the dev server. ESLint and the web typecheck are clean; the e-mail template tests pass (4 of 4; T-MAIL-07 carries the logo).

## Phase 14.3: City notice board (done 2026-12-11)

- **One rule on both sides:** `packages/shared/src/board.ts` says where an official announcement belongs at an instant: „Sada na snazi" (inside its window, start and end included), „Uskoro" (starts later), „Ostala obavještenja" (no dates) or the archive (ended in the last 30 days). The API's queries mirror it and the cards' labels use the same function with the server's time, so a card under „Sada na snazi" can never say „Završeno" (ARCHITECTURE §10.5).
- **API:** `GET /api/v1/cities/:citySlug/board` (public, API_DESIGN §5.12): the four groups, each in its own order and capped (50, 50, 30 and 20), and the institutions with anything on the board for the filter. Type and institution filters apply to every group. Drafts, later publications, withdrawn items, inactive institutions and other cities never show. One minute of shared caching, as for the news.
- **Web:** `/:citySlug/oglasna-ploca` with two views:
  - „Obavještenja": type and institution filters in the URL, the groups, the archive closed behind „Prikaži arhivu (n)", an empty state, and an empty state for filters with no match with „Poništi filtere";
  - „Vijesti": the labelled demo news that used to be the news page.
  - `/:citySlug/vijesti` redirects to the board and `?vrsta=news` to its news tab, so old links keep working. The sidebar says „Oglasna ploča".
  - On the city home, „Obavještenja na snazi" shows up to three announcements in force and links to the board. It loads as its own chunk after the page; so does the data sources page now.
- **Seed:** one announcement without dates per city, so every group has an example.
- **Tests** (TESTING §4.3h and §6.2):
  - unit: T-BOARD-01 (the window's edges, in Sarajevo time);
  - integration: T-BOARD-02..05 (`test/board.int.test.ts`, 4 tests) with the authorization matrix and its new public row, 782 of 782; with the news tests, 10 of 10;
  - e2e: T-BOARD-E2E-01..03 (desktop), T-NEWS-E2E-01/02 moved to the board, and T-KBD-02 on the board's view switch: 26 passed, 6 skipped by design, 2 failed. The failures were T-A11Y-01 running out of its 45 s on the last of its 25 pages, on desktop and mobile. It now scans the public pages in three groups (16.6, 14.4 and 9.8 s on desktop), and all 14 axe tests pass, the board and its news tab included;
  - lint, typecheck and every unit suite pass (118, 61 and 38 tests).
- **Bundle:** entry and home 186.1 of 200 kB (188.5 before): the home's announcements moved into the lazy strip. The map, analytics and CSS did not change (PERFORMANCE §1).
- **Visual review:** the board, its news tab, filters with no match, the city home (guest and citizen), an institution profile, data sources and the landing page at 390, 768, 1440 and 1920 (+320): no automated defects. One finding, VA-42: the institution link in announcement cards was 18 px tall; it and the card's „Prikaži više" are now at least 24 px, checked in a re-capture.
- **Not built (approved plan):** external feeds or scraping, comments on announcements, announcements on the main map.

## Phase 14.4: Field workers and completion photos (done 2026-12-12)

- **Decision (ADR 026):** a `WORKER` membership role without staff authority. The actor keeps worker memberships apart (`workerMemberships`), so no staff check sees them; workers get the standard session policy. Rule 4 is amended for this role only: an admin of the institution may grant it, through an e-mail invitation that the invitee accepts with the invited, verified address. CLAUDE.md, SECURITY §5 and ARCHITECTURE §3 say so.
- **Data:** `worker_invitations` (token as SHA-256, 7 days, one open invitation per address), `work_tasks` (OPEN → SUBMITTED → APPROVED, the return loop, CANCELLED with a reason; one active task per report), `report_images.work_task_id` for completion photos; check constraints for every state's required fields (DATABASE_DESIGN §4.11, §5). Migration `20261211120000_field_workers`.
- **API** (`modules/work`, API_DESIGN §5.19): 15 routes for crews and invitations, tasks on a report, the workspace's task list, review (approve, return, cancel) and the worker's own tasks with submission. Approval resolves the report through `changeStatusInTx` with `expectedStatus`, and the task's photos become the „Riješeno" entry's evidence. Tasks end by themselves when the report closes or moves to another institution, or the worker leaves (removed by the admin or a Super Admin, or the account deleted). Notifications for every step, audit entries for every change, `Cache-Control: private, no-store`, two new rate limits.
- **Web:** „Moji zadaci" (`/zadaci`) and the task page (`/zadaci/:taskId`) for phones, with camera and gallery inputs for one to three photos and a directions link (Google Maps in a new tab, ADR 026); the invitation page (`/pozivnica`); „Terenski rad" (`/radni-prostor/radnici`: tasks with waiting work first, crews, invitations); the report sheet's „Teren" tab (give, review, cancel). The worker finds „Moji zadaci" in the sidebar and on `/profil`; notifications open the task. The privacy notice says who sees a worker's name and photos.
- **Found by the e2e test:** opening an invitation link while signed in failed with „Sigurnosni token nije ispravan": the page asked for the preview (a POST) before the session, and with it the CSRF token, had loaded. The preview now waits for the session.
- **Seed:** five fictional workers with up to two open tasks each (10 in all, on confirmed and in-progress demo reports), each with its notification. Only open tasks: submitted, returned or approved ones would need completion photos, and the seed has none (ADR 026; the approved plan asked for every state).
- **Found while planning 14.5:** `/workspace/context` listed every membership of the person, so an officer who is also a worker of another institution got that institution (and its city) in the workspace, where every request then failed with 403, and the response broke its own schema. It now lists staff memberships only (T-WORK-04).
- **Visual QA** (`docs/VISUAL_AUDIT.md`): VA-43 to VA-48, all fixed. Two pages overflowed (`Terenski rad` at 320 px, the invitation page at 390 px with a long address), the report sheet's tab row no longer fit at 320 px with the fifth tab (measured with a one-off script, since the spec's 320 px pass does not open sheets), and three smaller ones: the photo counter's grammar („0 od 3 fotografija"), the directions note under the wrong link, and the invitation form squeezed in the crew column. The capture spec now lists the invalid invitation's 400 as expected, like the not-found page's 404.
- **Bundle** (`docs/PERFORMANCE.md` §1): all four budgets within; the entry JS grew by 0.6 kB (entry and home route 186.7 of 200 kB).
- **Checks, 2026-12-11:** `npm run lint` and `npm run typecheck` (with e2e) exit 0; `npm run test`: shared 9 files / 122 tests, api 14 / 61, web 9 / 38, all passed; `npm run test:integration`: 22 files, 1255 tests passed; every e2e spec except the visual capture: 83 passed, 39 skipped (tests that run in one of the two projects only), 0 failed (6.6 min). The first run of `field-work.spec.ts` had failed on the CSRF bug above. Visual capture: 11 of 16 tests passed, 6 defects (`docs/VISUAL_AUDIT.md`).
- **Checks after the fixes, 2026-12-12:** the field-work and authorization integration files: 2 files, 1022 tests passed; lint and typecheck exit 0; unit tests the same counts as above, all passed; e2e `demo-scenario`, `field-work` and `lifecycle` (the specs that open the report sheet): 4 passed, 4 skipped, 0 failed; visual re-captures: 12 of 12 and 4 of 4 passed, 0 defects; `bundle-report.mjs`: all budgets within; then the whole `npm run test:integration`: 22 files, 1256 tests passed (one more than before: the T-WORK-04 case above). The whole e2e suite was not run again after these fixes; it runs at the end of Phase 14.
- **Not built yet:** a push to the worker's phone for a new or returned task (planned in 14.6; until then the worker gets in-app notifications) and sending photos while offline (the task page asks to wait for the connection).

## Phase 14.5: Dashboards for institutions and city leadership (done 2026-12-13)

- **Decision (ADR 027):** a read-only `LEADERSHIP` membership role (Q17: both dashboards). Only a Super Admin grants it, and only in a city administration, a municipality or a district government, without a department (422 `LEADERSHIP_NOT_ALLOWED` otherwise). Like workers, the actor keeps it apart (`leadershipMemberships`), so no staff check sees it and the sessions follow the standard policy. A Super Admin opens the city overview of any city, which settles, for this page, the API_DESIGN/code mismatch on Super Admin reads of the workspace. A migration adds the enum value.
- **API:** `GET /workspace/overview` adds `mine` (the actor's institutions in the city: open, overdue, open by status), `fieldWork` (tasks by state and per worker, „čeka pregled" first) and `feedback` (answers to „Je li riješeno?" of the last 90 days and the five newest comments, without authors). The queue has an `overdue` filter; `GET /workspace/map` serves the institutions' open reports. `GET /leadership/cities/:citySlug/overview` (API_DESIGN §5.20) serves the city overview with the ARCHITECTURE §10.3 definitions, four new rows among them (first response, reopen rate, satisfaction, per institution). Every number is a DB query; medians and shares stay hidden below 5 and always show their N.
- **Web:** the command centre on `/radni-prostor` (DESIGN_SYSTEM §12.14): the city's tiles, „Prijave moje institucije" with status chips that open the filtered queue, the map of those reports (on phones behind „Prikaži na mapi", Leaflet loads on opening), the overdue, unassigned and top-priority lists, field work, citizens' feedback, air quality and the notices in force. The city overview on `/radni-prostor/grad` (§12.15) for leadership and Super Admins: now and the period, the trend with its table, every institution by name (never ranked), areas with the link to the map's area view, categories, endorsed initiatives, air and the board, „Kako računamo"; filters for city, municipality and period in the URL. A leader asking for a staff page lands there; staff without leadership get the 403 page. „Pregled grada" in the sidebar and the profile; „Rukovodstvo" in `/admin` only for the three institution types. The analytics trend chart is now the shared `TrendChart`.
- **Seed:** two fictional leaders, one in Gradska uprava — Sarajevo (the whole city) and one in Općinske službe — Centar (opens on Centar).
- **Found on the way:** the trend's table view scrolled inside its card but could not take focus (VA-50, on the analytics page since Phase 7); the workspace header cut long institution names without „…" (VA-49, since Phase 6). Both fixed. The city overview first loaded the shared zod schemas (31 kB) through its period list; the list moved to `constants.ts`.
- **Bundle** (`docs/PERFORMANCE.md` §1): every budget within. Entry and home 187.2 of 200 kB (+0.5), map 83.5 of 90, analytics 128.8 of 130 (sharing the chart first cost it 1.0 kB; the chart's `responsive` prop instead of `ResponsiveContainer` won it back), CSS 31.5 of 35. New row: the command centre, 68.0 of 75 kB.
- **Visual QA** (`docs/VISUAL_AUDIT.md`): staff, admin, leader and municipal leader at 390, 768, 1440 and 1920, limited to the pages this phase added or changed (36 screenshots): 2 axe results, both VA-50, and VA-49 by eye; after the fixes 24 of 24 states clean. No overflow at 320.
- **Checks, 2026-12-13:** `npm run test:integration`: 23 files, 1411 tests passed (the authorization matrix file alone: 1151 tests, 127 routes × 9 archetypes plus its other tests); after the last shared-package change `dashboards` and `session` again: 2 files, 32 passed. `npm run lint` and `npm run typecheck` exit 0; `npm run test`: shared 9 files / 122 tests, api 14 / 61, web 9 / 38, all passed. e2e `a11y`, `analytics`, `authz`, `dashboards`, `demo-scenario`, `field-work`, `keyboard-reflow` and `lifecycle`: 46 passed, 15 skipped by design, 1 failed: T-DASH-E2E-01, whose own pattern for the section name („mojih?") missed the singular „moje"; with the pattern fixed, `dashboards` passed (4 passed, 4 skipped by design). After the last fixes (VA-49, VA-50, the period list), `dashboards` and `analytics` again: 8 passed, 8 skipped by design. The full e2e suite and the full visual matrix run at the end of Phase 14.
- **Not built (approved plan):** PDF or CSV exports, custom date ranges, figures per person, reports sent by e-mail. The institution rows show volume and resolution time, not all eight city measures, so the table stays readable on phones.

## E-mail verification and test accounts (owner request, 2026-12-13)

- **Report:** the verification e-mail reached neither the inbox nor spam.
- **Cause:** the local `.env` sends every e-mail to Mailpit (`SMTP_HOST=localhost`, port 1025), the development catcher at http://localhost:8025; no provider was ever configured (README, ADR 021). Mailpit keeps messages only while it runs and held none on 2026-12-13, and the account registered on 2026-12-01 is still unverified. The sending code works: T-AUTH-E2E-01 (register, the link from Mailpit, verified) passed the same day.
- **Fixes:** at startup the API used to log „e-mail delivery ready" also for Mailpit; for an SMTP server on this machine it now warns that e-mail goes to Mailpit and not to real inboxes. With an SMTP login set it insists on TLS (`requireTLS`), so the password never travels in plain text. README and `.env.example` describe two ways to real inboxes: Gmail with an app password (quickest on localhost) and Brevo.
- **Left to the owner:** an SMTP account in `.env` (a Gmail app password or a Brevo SMTP key), which only the owner can create; then „Pošalji link ponovo" for the unverified account.
- **Test accounts:** `npm run accounts:test` (`apps/api/scripts/create-test-accounts.ts`) adds two verified accounts to the local `*_dev` database with the local demo password: `gradjanin@test.mojgrad.local` (citizen of Sarajevo) and `opcina@test.mojgrad.local` (administrator of the simulated Općinske službe — Centar). The membership is granted in the Super Admin's name and audited (`via: cli`); a second run added nothing; a non-`_dev` database is refused. In the browser on the dev server: the citizen lands on the Sarajevo home without the verification bar; the municipality account opens „Radni prostor" with the queue of Sarajevo reports and „Terenski rad". Its own institution has no open reports in the demo data, so „Prijave moje institucije" shows 0 until a report is assigned to it.
- **Checks:** `tsc` for the API and ESLint on the changed files, no errors; API unit tests 16 files, 69 passed; T-AUTH-E2E-01 passed (desktop). The SMTP changes have no automated test: integration tests use the memory driver, and e2e uses Mailpit without a login.

## Phase 14.6: Web Push (done 2026-12-13)

- **Decision (ADR 028):** our own RFC 8291 encryption and RFC 8292 VAPID on `node:crypto` instead of the `web-push` package. The API posts only to the four browser push services' hosts (`modules/push/endpoint-policy.ts`). An outbox flag `push_pending` on notification and announcement rows is drained every 2 s by an in-process loop. Kinds and defaults follow Q21: own and followed reports and field work on, unhealthy air and new announcements off. Staff get a summary of overdue reports on weekdays, the first time the job runs after 07:00 local time; its once-a-day marks are deleted after 7 days.
- **API:** `/push/config`, `/push/preferences`, `/push/settings`, `/push/subscriptions` and `/push/test` (`API_DESIGN.md` §5.21), each pinned in the authorization matrix. Rate limits: 30 subscriptions and 10 test pushes per hour. Pushes are on only while `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` are in `.env`; `npm run push:keys` wrote a pair into the owner's local `.env` on 2026-12-13 (never printed or committed). Safari needs an https: or mailto: `VAPID_SUBJECT`.
- **Web:** „Obavještenja na telefonu" in `/postavke` (DESIGN_SYSTEM §12.16): the device switch stays busy until the browser and the server agree; the kind switches are optimistic with rollback. The handlers live in `apps/web/public/push-sw.js`, which the Workbox service worker imports; in development it is registered alone.
- **Bundle** (`docs/PERFORMANCE.md` §1): every budget within. Entry and home 187.3 of 200 kB, map 83.4 of 90, analytics 128.8 of 130, command centre 68.0 of 75, CSS 31.5 of 35. `push-sw.js` is 1.3 kB gzip and is not precached.
- **Checks, 2026-12-13:** `npm run lint` and `npm run typecheck` exit 0. `npm run test`: shared 9 files / 122 tests, api 16 / 69, web 10 / 42, all passed. `npm run test:integration`: 24 files, 1479 tests passed. `e2e/push.spec.ts` against a local fake push service: 2 passed on the desktop project, 2 skipped by design on the phone project. No automated test contacted a real push service.
- **Not run yet:** the full e2e suite and the visual capture, including the new „Obavještenja na telefonu" shot (`settings-push-on`), so there is no `VISUAL_AUDIT.md` entry for this part. The owner asked to do these in Phase 14's final round.

## Phase 15.1: Each role in its own interface (done 2026-12-13)

- **Request:** the owner signed in as the test municipality and saw the citizen home; they asked for a separate interface for citizens, for the municipality and for field workers (Q23 to Q26, ARCHITECTURE §16).
- **Decision (ADR 029):** an account with any membership (staff, worker, leadership) is an institution's account. It starts in its own interface: staff in `/radni-prostor`, leadership in `/radni-prostor/grad`, workers in `/zadaci`. It takes no part as a citizen.
- **API:** new reports, votes, citizen comments, resolution feedback, flags, and starting, supporting or joining an initiative answer 403 `INSTITUTION_ACCOUNT` (`citizenRefusal`, `assertCitizen`). Following and saving stay. Official answers have their own policy, `reportPolicy.answerOfficially`, shown as `permissions.canAnswerOfficially` (the report sheet's „Odgovor" tab uses it). No new route.
- **Web:** sign-in, `/` and the guest-only pages send each role home (`homeAfterSignIn` keeps a `?next=` only inside the account's own areas). The workspace header has „Javna stranica", the bell with the unread count, Postavke and Odjavi se. Field workers have their own small app around `/zadaci` (`WorkerLayout`). `/aktivnosti` and `/postavke` open in the person's own shell (`RoleShell`). `CitizenOnly` sends an institution's account away from `/profil`, `/moje-prijave`, `/prijavi` and the initiative form. The public pages show it a bar back („Nazad u radni prostor", „Nazad na pregled grada" or „Nazad na zadatke") and none of the citizen's controls; voting and the initiative buttons say why they are off.
- **Found on the way:** signing out of a guarded page raced the guard's redirect, so where it ended depended on timing. Sign-out is now a full page load: to `/prijavi-se` from the workspace and the worker app, to `/` elsewhere. On phones the bottom nav's role item is wider (84 px), so „Radni prostor" and „Pregled grada" fit whole at 320 px (measured: no overflow, no truncation). The worker pages had a top padding meant for the public shell.
- **Bundle** (`docs/PERFORMANCE.md` §1): every budget within. Entry and home 188.2 of 200 kB (+0.9; the entry JS +0.8), map 83.5 of 90, analytics 128.6 of 130, command centre 68.2 of 75, CSS 31.5 of 35.
- **Checks, 2026-12-13:** `npm run lint` and `npm run typecheck` exit 0. `npm run test:integration`: 25 files, 1489 tests passed (`roles.int.test.ts` new: 10 tests, T-ROLE-01 to T-ROLE-06). Web unit tests: 11 files, 44 passed (T-ROLE-07 and T-ROLE-08 new). `npm run build -w @mojgrad/web` and `node apps/web/scripts/bundle-report.mjs --strict` exit 0. Checked in the dev app's browser: the municipality's test account lands on `/radni-prostor`; `/prijavi` sends it back there; `/postavke` opens in the workspace; the public home has the bar and no report links; the demo field worker lands on `/zadaci` in the worker app (390 and 320 px); the test citizen's home is unchanged.
- **Not run yet:** the full e2e suite and the visual capture of the new shells (planned for 15.4).

## Phase 15.2: The municipality's area and „Uvid" (done 2026-12-13)

- **Request:** the municipality's own, detailed dashboard: every problem of its area, resolved and in progress (the Phase 15 request; Q24: everything in its area).
- **Area** (ARCHITECTURE §10.6): the jurisdiction units of the staff member's institutions in the city and every unit below them. „Moje područje" holds the visible reports in the area, or assigned now to those institutions wherever they are. A city-wide institution among them means no area. The rule is `modules/workspace/area.ts`; the unit-tree helpers moved to `modules/admin-units/areas.ts`, which the city overview uses too.
- **API:** `/workspace/context` lists `areas`; `/workspace/overview` adds `area` (total, open, overdue, resolved, and every status with closed ones); `/workspace/reports` and `/workspace/map` take `area=mine`, which holds together with every other filter. The city overview opens for the city's staff (`leadershipPolicy.viewCity`; the route level `leadership` is now `overview`). Staff of municipal services open it on their municipality.
- **Web:** for staff with an area, the command centre shows „Moje područje" in place of the institutions' block. Its figures and status chips open the queue on the area, and it has the area's map. The three lists hold the area, and the city tiles link to „Cijeli grad". The queue has an „Područje" filter: „Moje područje (Centar)" by default, `?podrucje=moje|grad`, with a row of its own on phones. The status filter gains „Odbijeno", „Duplikat" and „Svi statusi" (`status=sve`), and its default is now called „Otvorene", which is what it always showed. Staff have the tab „Uvid": the overview with its own title and lead. On narrow phones the tab row scrolls the current tab into view (at 320 px the sixth tab was cut off).
- **Found on the way:** the OpenAPI document had not been regenerated in 15.1 (`canAnswerOfficially`). It now has that and 15.2's fields. The queue's first status option said „Svi statusi" but held only open reports.
- **Bundle** (`docs/PERFORMANCE.md` §1): the command centre 69.0 of 75 kB (+0.8), CSS 31.6 of 35 kB (+0.1); the entry and home unchanged at 188.2 of 200 kB.
- **Checks, 2026-12-13:** `npm run lint` and `npm run typecheck` exit 0. `npm run test:integration`: 26 files, 1494 tests passed (`areas.int.test.ts` is new: T-AREA-01 to T-AREA-05; T-DASH-04 was changed to the new rule). Web unit tests: 11 files, 44 passed. `npm run build -w @mojgrad/web` exit 0; `npm run perf:bundle`: every budget within. `npm run openapi` regenerated `apps/api/openapi.json`. E2E: `dashboards`, `a11y`, `keyboard-reflow` and `authz` (desktop and phone): 40 passed, 0 failed, 8 skipped. The 8 are the tests written for one viewport only (5 in `dashboards`, 1 in `keyboard-reflow`, 2 in `authz`). In `dashboards`, T-DASH-E2E-04 was changed to the new rule and T-AREA-E2E-01 is new. The rest of the e2e suite was not run.
- **Checked in the browser** (dev, as `opcina@test.mojgrad.local`):
  - „Moje područje": Ukupno 13, Otvoreno 7, Kasni 2, Riješeno 5; the status chips add up to 13.
  - The queue opens on the area with a total of 7; „Cijeli grad" shows 52.
  - „Uvid" opens on Centar with 7 open and 2 overdue.
  - At 320 and 390 px the page does not overflow and the current tab is in view. At 390 px the area filter's text fits.
- **Left for 15.4:** at 390 px, three long options of the queue's two-per-row selects are 1 to 4 px wider than their room when chosen: „Ponovo otvoreno", „Dodijeljeno meni" and „Nije procijenjeno" (measured; the same before 15.2). The visual capture's `profile-staff` shot now lands on the workspace, because since 15.1 `/profil` belongs to citizens.

## Phase 15.3: Worker accounts made by the municipality (done 2026-12-13)

- **Request:** the municipality gives its field workers access (the Phase 15 request; Q25: both ways, an account it makes or an e-mail invitation). Decision: ARCHITECTURE ADR 030, SECURITY §3.8, USER_FLOWS J21.
- **Database:** migration `20261213150000_worker_accounts`: `users.must_change_password`, `temporary_password_expires_at` and `provisioned_by_institution_id` (FK SET NULL, indexed); the terms columns are nullable until the first sign-in; CHECKs `users_temporary_password_ck` and `users_terms_ck`.
- **API:** `POST /institutions/:slug/worker-accounts` (the temporary password once, `no-store`), `POST /institutions/:slug/workers/:membershipId/temporary-password` and `POST /auth/first-password`. The auth guard answers 403 `PASSWORD_CHANGE_REQUIRED` while the password must change, except on routes marked `beforeFirstPassword`. A sign-in after the 7 days answers 403 `TEMPORARY_PASSWORD_EXPIRED` (only with the right password). „Zaboravljena lozinka" sends nothing to such an account. Removing a worker who never signed in anonymises the account (`modules/users/anonymize.ts`, shared with account deletion). The session `user` has `mustChangePassword`; the workers list has `madeAccount` for the admins of the institution that made it. Audit: `worker.account_created`, `worker.temporary_password_reset`, `user.first_password_set`.
- **Web:** „Terenski rad" → „Dodaj radnika" („Napravi račun · Pošalji pozivnicu"), the dialog with the temporary password (shown once, „Kopiraj"), and on the rows „Čeka prvu prijavu · lozinka vrijedi do …" or „Privremena lozinka je istekla" with „Nova lozinka". An address with an account is handed over to the invitation („Pošalji pozivnicu na ovu adresu"). `/prva-prijava`: every page leads there while the password must change (`RootLayout`), and the home rules send such an account there after sign-in.
- **Test accounts:** `npm run accounts:test` adds `radnik@test.mojgrad.local`, a worker of Općinske službe — Centar whose account that municipality made, past its first sign-in (the same local demo password). Run twice on `mojgrad_dev`: both runs exit 0.
- **Bundle** (`docs/PERFORMANCE.md` §1): entry and home 188.4 of 200 kB (+0.2, the gate); the command centre 69.8 of 75 kB (+0.8, the field-work strings it loads); the map 83.4 (−0.1, not traced); analytics and CSS unchanged.
- **Checks, 2026-12-13:** `npm run lint` and `npm run typecheck` exit 0. `npm run test:integration`: 27 files, 1670 tests passed (`worker-accounts.int.test.ts` is new: T-WACC-01 to T-WACC-08; the authorization matrix probes every route with the new `firstSignIn` archetype). Unit tests: shared 122, API 69, web 45 (T-WACC-09 is new), all passed. `npm run build -w @mojgrad/web` exit 0; `npm run perf:bundle`: every budget within. `npm run openapi` regenerated `apps/api/openapi.json` (113 paths).
- **E2E:** `auth`, `authz`, `a11y`, `keyboard-reflow`, `dashboards` and `field-work` (desktop and phone): 46 passed, 0 failed, 14 skipped. The 14 are the tests written for one viewport only (4 in `auth`, 2 in `authz`, 1 in `keyboard-reflow` and 5 in `dashboards` on the phone; the 2 of `field-work` on desktop). After the address hand-off was added, `field-work` and the new `roles.spec.ts` (built for 15.4) ran again: 16 passed, 0 failed, 2 skipped (`field-work` on desktop). T-WACC-E2E-01 includes an axe pass of `/prva-prijava` on the phone: no serious or critical issue.
- **Checked in the browser** (dev):
  - As `opcina@test.mojgrad.local`: made an account and read the dialog.
  - As the new worker: signed in with the temporary password and landed on `/prva-prijava`, also when opening `/zadaci`. A mismatch and missing terms showed together. After „Sačuvaj i nastavi": „Moji zadaci".
  - A second account: „Nova lozinka" gave a new password. Removing it (never signed in) anonymised it in the database.
  - The first account, removed after its first sign-in, kept its account. It was then deleted through its own „Obriši račun", to leave the dev database as it was.
  - An address with an account: the alert and the hand-off to the invitation, with the address filled in and the focus on „Pošalji poziv" (not sent).
  - „Kopiraj" is refused in the app's built-in browser pane (no clipboard permission there); the message now says to copy by hand. Copying was not checked in a regular Chrome.
- **Found on the way:** the invitation e2e (T-WORK-E2E-01) now picks „Pošalji pozivnicu" first. zod skips an object's refine while a field has an issue, so the password mismatch showed only after the terms box was ticked; now both show.
- **Not run yet:** the full e2e suite and the visual capture (15.4).

## Phase 15.4: Checks (partly done 2026-12-13)

- **Request:** the checks of Phase 15 (IMPLEMENTATION_PLAN 15.4). The owner then asked to commit and push what is there and nothing more (2026-12-13), so the whole suite was not repeated and the screenshots were not reviewed.
- **E2E:** `e2e/roles.spec.ts` is new: T-ROLE-E2E-01 to 03, on desktop and on the phone. Run together with `field-work.spec.ts` (after the address hand-off of 15.3): 16 passed, 0 failed, 2 skipped (`field-work` on desktop).
- **VA-51 (fixed):** at 390 px the queue's two-per-row selects cut a long choice („Ponovo otvoreno", „Dodijeljeno meni", „Nije procijenjeno"). Below `sm` their right padding is 8 px (the browser keeps about 21 px for its arrow on top of it), and below 390 px each select takes a row. Checked in the browser: at 390 every choice fits (the longest with 8 px to spare), at 375 one per row without horizontal scrolling, at 768 the natural width as before.
- **Visual capture spec:** new shots `public-view-staff`, `public-view-worker`, `settings-worker`, `notifications-worker`, `ws-field-credentials`, `first-sign-in` and `first-sign-in-errors`; `profile-staff` removed (since 15.1 `/profil` belongs to citizens).
- **Docs:** ACCEPTANCE_CRITERIA §3.26 (AC-ROLE, AC-AREA, AC-WACC), TESTING §6.2 (`roles.spec.ts`), VISUAL_AUDIT (VA-51, the new shots, this run).
- **The whole suite, once (17.1 min): 73 passed, 27 failed, 10 skipped, 120 did not run.** On desktop every spec from `a11y` to `roles` passed (the 10 skips are the tests written for the other viewport), and so did the capture of the guest at all four widths (with the new first sign-in) and of the citizen at 390 and 768, with no defects. During the citizen's 1440 capture every API call began to answer 500 (`/api/v1/meta`, `/api/v1/cities`, `/api/v1/auth/session`), and then Playwright could no longer start its workers (Windows code 0xC0000142). One failure is the citizen's 1440 capture, on those 500s; the other 26 (the citizen's 1920 capture, `wizard-offline` on desktop and 24 phone tests) are workers that could not start; the 120 that did not run are the other roles' captures, the offline shell and the rest of the phone run. Docker Desktop's engine was not running when checked afterwards. So the run says nothing about the code past that point, and it has to be repeated with Docker up.
- **Checks:** `npm run typecheck -w @mojgrad/web` and the e2e typecheck exit 0; web unit tests: 11 files, 45 passed; ESLint on the changed files: clean.
- **Not done:** the whole suite with Docker up; the capture of staff, moderator, admin, the field worker, leadership and the municipality (with `settings-push-on` from Phase 14.6 and the Phase 15 shots); the review of the screenshots by eye.
