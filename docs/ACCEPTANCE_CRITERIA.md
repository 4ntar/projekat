# MojGrad.ba — Acceptance Criteria

Status: **approved** with the plan (written 2026-11-29). The checkboxes are ticked at the owner's final acceptance. Criteria are testable. "Verified by" points at test IDs (`TESTING.md`) or review steps. A feature is accepted only when **all** of its criteria and the global Definition of Done hold.

---

## 1. Definition of Done (every feature, spec §37)

- [ ] **Frontend** implemented with real data, no placeholder interactions, and reachable through navigation
- [ ] **Backend** implemented with validation (zod), authentication, **authorization in the service layer**, and Problem Details errors
- [ ] **Database** changes migrated, constraints in place, seed updated if the feature needs demo data
- [ ] **States**: loading (skeleton), empty (helpful), error (retry, input preserved) all implemented and reviewed
- [ ] **Responsive**: verified at 390 / 768 / 1440 / 1920 px (and no overflow at 320 px). Key touch targets ≥ 44 px.
- [ ] **Accessible**: keyboard operable, labelled, contrast-compliant, axe clean (no serious/critical), reduced motion respected
- [ ] **Localised**: all copy in Bosnian via i18n keys, correct plurals and `bs-BA` formats, sentence case
- [ ] **Tests**: the relevant unit, integration, component and E2E tests written and passing in CI. A bug fix includes a regression test.
- [ ] **Security**: no known critical or high issue. Authz matrix rows added. Rate limits where applicable. No secrets or PII in logs.
- [ ] **Docs**: API (OpenAPI regenerated), affected `docs/*.md`, and `CLAUDE.md` if conventions changed
- [ ] **Honesty**: no hardcoded statistics. Demo content labelled. Unfinished parts hidden in production builds.

---

## 2. Non-functional acceptance

| ID | Criterion | Verified by |
|---|---|---|
| NFR-PERF-01 | Lighthouse (mobile preset, production build, median of 3) on Landing, City home, Map, Report detail and Analytics is **measured and recorded**. Targets: Perf ≥ 90, A11y ≥ 95, BP ≥ 90. Misses are documented with cause and plan. | `docs/PERFORMANCE.md` |
| NFR-PERF-02 | LCP ≤ 2.5 s, CLS ≤ 0.1 (lab). INP ≤ 200 ms measured via scripted interactions. Method stated. | same |
| NFR-PERF-03 | Route JS budgets (ARCHITECTURE §8.8) are met, or the deviation is justified in a PR | CI size report |
| NFR-PERF-04 | API p95 ≤ 300 ms (lists, detail, map) and ≤ 800 ms (analytics) on the ×10 dataset | autocannon results |
| NFR-A11Y-01 | WCAG 2.2 AA criteria in `DESIGN_SYSTEM.md` §13 hold on all pages. Manual screen-reader checklist completed for the core flows. | TESTING §9 |
| NFR-SEC-01 | `SECURITY.md` §17 checklist fully green before any public deployment | Checklist |
| NFR-REL-01 | With the news sources, geocoder or SMTP down, all other pages and actions work and the affected feature shows a clear message | T-NEWS-05, T-GEO-01, T-MAIL-01 |
| NFR-REL-02 | `/api/health/ready` returns 503 when the DB is unreachable and 200 when it recovers | Integration test |
| NFR-I18N-01 | No hardcoded user-facing strings in components (lint rule). `bs` plurals correct for 1, 2–4, 5+ and 21/22/25. | Lint + unit |
| NFR-DATA-01 | Every displayed statistic is computed from DB data by a documented definition (ARCHITECTURE §10.3) | Code review + T-ANL |
| NFR-PORT-01 | A fresh clone runs on Windows with `docker compose up -d && npm ci && npm run db:reset && npm run dev` following the README | Manual check per phase |

---

## 3. Feature acceptance criteria

### 3.1 Authentication and accounts (P0)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-AUTH-01 | Given a new visitor, when they register with a valid e-mail, display name, password (≥ 10 characters) and accepted terms, then (mail configured) they see „Provjeri e-mail" and receive a verification link that signs them in when opened | T-AUTH-01/02, E2E auth |
| AC-AUTH-02 | Given an existing e-mail, when someone registers with it, then the response is identical to a new registration and the owner receives a "you already have an account" e-mail | T-AUTH-01b |
| AC-AUTH-03 | Given valid credentials, when the user signs in, then a `__Host-` HttpOnly Secure SameSite=Lax cookie is set (production), a new session replaces any previous one, and the user returns to the page they came from | T-AUTH-03/04 |
| AC-AUTH-04 | Given a wrong password or an unknown e-mail, then the same generic message appears and the timing is indistinguishable within tolerance | T-AUTH-06/07 |
| AC-AUTH-05 | Given 5 consecutive failures for the same e-mail and IP, then further attempts are blocked with `429` and `Retry-After`, escalating per `SECURITY.md` §3.5. A success resets the counter. | T-AUTH-08 |
| AC-AUTH-06 | Given an idle citizen session older than its idle timeout, when any request is made, then `401 SESSION_EXPIRED` returns, the UI asks for sign-in, and any wizard draft survives | T-SESSION-01, E2E |
| AC-AUTH-07 | Given a staff, moderator or admin user, then sessions follow the privileged timeouts (idle 4 h, absolute 12 h) and "Zapamti me" is not offered | T-SESSION-03 |
| AC-AUTH-08 | Given a forgot-password request, then the response is always `202`. The reset link expires after 30 min, works once, revokes all sessions on success and triggers a notice e-mail. | T-AUTH-09..11 |
| AC-AUTH-09 | Given a signed-in user in Settings → Sigurnost, then they can see active sessions and revoke any other one or all others | T-SESSION-05 |
| AC-AUTH-10 | Given a membership or role change for a user, then all their sessions are revoked | T-SESSION-04 |
| AC-AUTH-11 | Given an unverified account (mail configured), then creating reports, voting, commenting, flagging and feedback are refused with `403 EMAIL_NOT_VERIFIED` and a „Potvrdi e-mail" prompt with resend | T-AUTH-12 |
| AC-PROF-01 | A user profile shows avatar, display name, primary city, join date, number of created reports, number of their reports resolved, and (only when the initiatives module is enabled) supported initiatives. It never shows the e-mail. | Integration + E2E |
| AC-PROF-02 | Anonymous reports never appear on the author's public profile or in its counts | T-PRIV-01 |
| AC-PROF-03 | A user with `isProfilePublic=false` returns `404` on the public profile | Integration |
| AC-PROF-04 | Deleting the account (password + „OBRIŠI") anonymises it per `DATABASE_DESIGN.md` §9. The user is signed out everywhere. Their reports show „Bivši korisnik". | T-ACC-DEL-01 |
| AC-PROF-05 | Display names that match reserved institutional terms are rejected | T-MASS-04 |
| AC-PROF-06 | (P2, Phase 12.3) Given facts in the database, then both profiles show the same recognitions computed by ARCHITECTURE §10.4, each with an icon, its name and „Kako se dobija". Only reports under the person's name count (anonymous ones neither earn nor cost), hidden reports never earn, rejected and duplicate reports never earn, and no recognition is given for the number of reports alone. The public profile shows them only while it is public (404 otherwise, at once, not cached); the owner always sees them. No points, ranking or notifications. **Built and verified 2026-12-06.** | T-REC-01..03, T-REC-E2E-01/02 |

### 3.2 Cities, units and home (P0)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-CITY-01 | 11 cities are available. Each has a slug, description, cover (or designed placeholder), centre, zoom, bbox and grammatical forms. Brčko shows as „Brčko distrikt BiH". | Seed test |
| AC-CITY-02 | The hero headline is grammatical for every city („Zajedno za ljepše Sarajevo / ljepšu Tuzlu / ljepši Mostar") | Unit (grammar) + visual |
| AC-CITY-03 | City pulse shows Aktivni, U procesu rješavanja and Riješeni from live data per the KPI definitions. The initiatives tile appears only when that module is enabled. | T-ANL-PULSE |
| AC-CITY-04 | A guest's city choice persists locally, and `/` redirects to the preferred city on later visits | E2E |
| AC-CITY-05 | City overview shows description, administrative units (as structured for that city), institutions, and summary stats | Integration + visual |
| AC-CITY-06 | Adding a city via admin requires no code change and appears in pickers and on the map. Reserved slugs are rejected. | Integration |

### 3.3 Institutions (P0, Addendum A)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-INST-01 | Every institution has a public profile with name, type, verification badge („Simulacija" / „Neverifikovano" / „Verifikovano"), jurisdiction, contacts, departments and stats | E2E + visual |
| AC-INST-02 | Profile stats are computed from real data. Medians are hidden with an explanation when N < 5. | T-INST-STATS |
| AC-INST-03 | Official responses and status changes display the institution's identity. The officer's name appears only if they opted in. The audit log always records the individual user. | Integration + audit test |
| AC-INST-04 | Only a Super Admin can create institutions, change verification, and grant or revoke memberships (P0). A citizen attempting it gets `403`. | T-AUTHZ-ADMIN |
| AC-INST-05 | No shared institutional login exists. Every staff action requires an individual account with an active membership. | Design review + authz tests |
| AC-INST-06 (P1) | An institution admin can edit their own institution's public profile and departments, but not another institution's, and cannot grant platform roles | T-AUTHZ-INST |

### 3.4 Report creation, editing, deletion (P0)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-REP-01 | Given a verified citizen on a phone, when they tap „Prijavi", then a 6-step flow opens (Kategorija → Opis → Fotografije → Lokacija → Slične prijave → Pregled) with visible progress and sticky actions reachable by thumb | E2E mobile |
| AC-REP-02 | Step 1 shows 17 categories grouped into 8 families, each with icon, name and hint. Search filters them. | Component + visual |
| AC-REP-03 | Step 2 enforces title 8–120 and description 20–2000 with counters and examples. Dangerous categories show their safety hint. An emergency notice is always present. | Component |
| AC-REP-04 | Step 3 lets the user take a photo (camera capture where supported) or pick from the gallery. Each photo is compressed on the device, uploaded with progress, and can be removed. Unsupported formats and oversized files show specific errors. At most 6 photos. | Component + E2E + T-UPLOAD |
| AC-REP-05 | Step 4: „Koristi moju lokaciju" asks for permission **only on tap**. Denial falls back to manual selection. Address search runs only on submit. The address text is suggested by reverse geocoding and is editable. | Component + E2E |
| AC-REP-06 | A location outside the selected city suggests the correct city, or shows „izvan područja pokrivenosti" when outside all cities | T-REP-VAL-06, E2E |
| AC-REP-07 | Step 5 shows up to 5 similar reports (category family, ≤ ~250 m, open or recently resolved, ranked with text similarity). „Podrži ovu prijavu" upvotes and follows the existing report and discards the draft (with undo). | T-REP-SIM, E2E |
| AC-REP-08 | Step 6 summarises everything with edit links and the „Objavi anonimno" option. Submit is disabled while uploads are in progress. | Component |
| AC-REP-09 | On success: a confirmation with the reference (`SA-10042`), the author auto-follows, the report appears in the feed and on the map immediately | T-REP-01/02, E2E |
| AC-REP-10 | Retrying a submit with the same `clientSubmissionId` never creates a second report | T-REP-07 |
| AC-REP-11 | Leaving mid-flow and returning (even after a reload or closing the browser) offers to restore the draft, photos included. An offline draft is labelled „Nije poslano" until the server confirms. | Component + E2E offline |
| AC-REP-12 | The author can edit content only while SUBMITTED. Afterwards the edit action is absent and the API returns `409 REPORT_NOT_EDITABLE`. Edits show „uređeno". | T-REP-08, E2E |
| AC-REP-13 | The author can delete only while SUBMITTED (soft delete). The report disappears from public views. | T-REP-09 |
| AC-REP-14 | Uploaded images are stored without EXIF/GPS, under random names, in WebP variants. Unattached uploads expire after 24 h. | T-UPLOAD-01, job test |

### 3.5 Interactive map (P0)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-MAP-01 | Markers show the category glyph and a status-specific colour **and** badge shape. A legend explains them. | Visual + component |
| AC-MAP-02 | Only reports inside the current viewport are fetched (bbox). Results are capped at 2,000 with a „približi mapu" message when truncated. | T-MAP-01..03 |
| AC-MAP-03 | Markers cluster at low zoom and split as the user zooms in | E2E |
| AC-MAP-04 | Filters for category, status, date range and city update the map and the list together and are reflected in the URL (shareable) | E2E |
| AC-MAP-05 | Location search, „Moja lokacija" (permission on tap), „Resetuj prikaz" and „U blizini" work as described | E2E |
| AC-MAP-06 | Mobile: marker selection shows a preview in a bottom sheet (photo, title, category, location, status, votes, date, details link). The sheet has peek/half/full snap points that also work via buttons. No large popups. | E2E mobile |
| AC-MAP-07 | Desktop: split view (list left, map right). Clicking a list item focuses its marker. Clicking a marker highlights and scrolls to its list item. | E2E desktop |
| AC-MAP-08 | Markers are keyboard-focusable with descriptive labels. „Prikaži kao listu" provides an equivalent accessible view. | a11y E2E |
| AC-MAP-09 | Tile attribution is always visible. Tests use local tiles only. | Visual + network-isolation check |
| AC-MAP-10 (built in Phase 12.2) | Heat map mode („Prijave po području", `?prikaz=podrucja`; renamed from „Toplotna mapa" on 2026-12-11, and the old `?prikaz=toplotna` still opens it): visible reports without duplicates counted in cells of about 300 × 300 m under the map's status and category filters, one sequential hue with a numeric legend derived from the counts, a table of the busiest cells that can select a cell on the map, and the cap of 2000 cells with a message. „Grad u brojkama" lists the period's busiest cells (at least 2 reports) with a link to the heat map. | T-HEAT-01..06; E2E T-HEAT-E2E-01, 02; axe and reflow on `/sarajevo/mapa?prikaz=toplotna`; visual capture (map-heat states, `VISUAL_AUDIT.md`) |

### 3.6 Voting and priority (P0)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-VOTE-01 | A verified user can upvote or downvote a visible, non-terminal report that is not their own. A second identical vote changes nothing. | T-VOTE-01 |
| AC-VOTE-02 | Switching the vote adjusts both counters correctly. Removing the vote restores the counts. | T-VOTE-04/05 |
| AC-VOTE-03 | Guests see the counts but are prompted to sign in when they try to vote | E2E |
| AC-VOTE-04 | 50 parallel votes from different users produce exactly 50. Parallel requests from one user never produce two rows or wrong counters. | T-VOTE-02/03/06 |
| AC-VOTE-05 | The UI updates instantly (optimistic) and rolls back with a message if the request fails | Component + E2E |
| AC-VOTE-06 | Copy explains that votes express priority, not authenticity. Downvotes never hide or remove a report. | Visual + code review |
| AC-PRIO-01 | The staff queue's default order puts any CRITICAL report above any HIGH report regardless of votes or age (band dominance), and so on down the bands | Property test |
| AC-PRIO-02 | Each queue row can explain its score (band, age points, support points) | Component |

### 3.7 Community feed (P0)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-FEED-01 | The feed supports Najnovije, Najpodržanije, U blizini (with location) and Nedavno riješeno, plus category and status filters and search (≥ 2 characters, debounced, Cyrillic and diacritics insensitive) | Integration + E2E |
| AC-FEED-02 | Each card shows photo (or the designed placeholder), title, location, relative time, status, category, support, comment count and a details link | Visual |
| AC-FEED-03 | Pagination is cursor-based and stable while new reports arrive. Skeletons while loading. Helpful empty state. Error state with retry. | Integration + component |
| AC-FEED-04 | Saved reports are listed in `/profil/sacuvano`. The resolved showcase („Uspješno riješeni problemi") features before/after when available. | E2E + visual |

### 3.8 Comments (P0)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-COM-01 | A verified user can comment and reply (one level). They can edit („uređeno") and delete their own comments only. | T-COM-* |
| AC-COM-02 | Staff of the report's city can post as their institution. These responses are visually distinct („Službeni odgovor" + institution identity). | T-COM-OFFICIAL, visual |
| AC-COM-03 | HTML and script payloads render as plain text. Only http(s) URLs are linkified, with safe `rel` attributes. | T-XSS-01..03 |
| AC-COM-04 | Any comment can be flagged. Hidden comments show a neutral placeholder to others and the reason to the author. | Integration + E2E |

### 3.9 Lifecycle (P0)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-LIFE-01 | Only active staff of the report's city can change status. Citizens get `403`. Staff of other cities get `403` (mutations) / `404` (staff-only reads). | T-AUTHZ-CITY |
| AC-LIFE-02 | Only transitions in the state machine (ARCHITECTURE §9) are accepted. Others return `409` with the allowed targets. | Unit matrix + T-LIFE-01..08 |
| AC-LIFE-03 | Each change records previous status, new status, actor (user + institution), timestamp, reason (required for REJECTED, DUPLICATE, REOPENED and backward moves; a note for RESOLVED) and optional evidence photos | T-LIFE-03 |
| AC-LIFE-04 | A stale `expectedStatus` returns `409 REPORT_STATUS_CONFLICT` without changes | T-LIFE-09 |
| AC-LIFE-05 | DUPLICATE requires a valid canonical report in the same city (not itself, not a duplicate). Followers move to the canonical report. | T-LIFE-06 |
| AC-LIFE-06 | The report page shows a timeline citizens can follow: past steps, current status, upcoming step, institution identity, reasons, evidence and before/after | E2E + visual |
| AC-LIFE-07 | After RESOLVED, citizens can confirm the resolution or request re-review (with a reason) once per resolution cycle within 30 days. Requests reach staff. Staff accepting one moves the report to REOPENED with the link recorded. Declining records a public response. Citizens can never set any status. | T-LIFE-FB-* |
| AC-LIFE-08 | Staff can set severity, reclassify the category, correct the administrative unit, and set an estimated resolution date. All of these are audited. | Integration |

### 3.10 Municipal workspace (P0)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-WS-01 | Staff see an overview for their city: incoming (today/week), unassigned, overdue, awaiting first response, pending reopen requests, possible duplicates | Integration + E2E |
| AC-WS-02 | The queue supports search, filters (status, category, severity, assignment, institution/department, age) and sorts (priority, oldest, newest, due), with paginated totals | Integration |
| AC-WS-03 | Staff can assign a report to an institution and department in the same city. Only one active assignment exists. | T-ASSIGN-* |
| AC-WS-04 | Status changes that notify people, assignments, rejections and duplicate marking require a confirmation dialog that states the consequences | Component + E2E |
| AC-WS-05 | The operational map shows city reports with severity and assignment and supports the same filters | E2E |
| AC-WS-06 | Activity history lists city-scoped staff actions (status, assignment, official responses) | Integration (P1) |
| AC-WS-07 | Staff can never see another city's workspace data (UI and API) | T-AUTHZ-CITY |

### 3.11 Notifications (P1)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-NOTIF-01 | Notifications are created for: status change (author on every public change, followers on significant ones), official response, reply to the user's comment, followed report resolved, assignment (institution members), moderation outcome (author) | T-NOTIF-* |
| AC-NOTIF-02 | Exactly one notification per event per recipient (dedupe). The actor is not notified about their own action. | T-NOTIF-DEDUPE |
| AC-NOTIF-03 | The unread counter appears in the bottom nav and header. Items can be marked read individually or all at once. History is paginated. | E2E |
| AC-NOTIF-04 | Users can disable each notification type in settings, and the setting is respected | Integration |

### 3.12 Analytics (P0 pulse / P1 full)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-ANL-01 | Public analytics show: total, active, resolved, in progress, average and median resolution time, resolution rate (with rejected and duplicates separately), top categories, most active areas, created and resolved trends, geographic concentration | E2E + T-ANL |
| AC-ANL-02 | Range filters: 7 d, 30 d, 90 d, 1 year, custom (≤ 3 years). Buckets in the city time zone. | T-ANL-DST |
| AC-ANL-03 | Every KPI has a methodology popover matching ARCHITECTURE §10.3. N is shown. Insufficient data shows an explanatory empty state instead of a misleading chart. | Component + T-ANL |
| AC-ANL-04 | Every chart has a table alternative and does not rely on colour alone | a11y + visual |
| AC-ANL-05 | Values match hand-computed fixtures exactly | T-ANL-01..10 |
| AC-ANL-06 | A status change to RESOLVED is reflected in the city analytics on the next load (cache invalidation) | T-ANL-CACHE, demo E2E step 16 |
| AC-ANL-07 | Staff analytics: average age of unresolved, workload by institution/department, long-waiting reports, due dates, weekly and monthly progress, CSV export (formula-injection safe, UTF-8 BOM) | Integration + T-CSV |

### 3.13 Local news (P1)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-NEWS-01 | Each item shows title, source, publication date, city and a link to the original. An excerpt or image appears only when the source's recorded permission allows it. Full articles are never shown. | Integration + visual |
| AC-NEWS-02 | Sources are pluggable (provider interface). Adding an RSS source needs no code change. | Design review + test |
| AC-NEWS-03 | Refresh is periodic with caching, deduplication, timeouts, request limits, backoff and a recorded last successful refresh | T-NEWS-* |
| AC-NEWS-04 | When sources fail, the app keeps working and news shows cached items with a stale notice | T-NEWS-05, E2E news |
| AC-NEWS-05 | Demo news is clearly labelled „Demo". No invented items are presented as real. | Visual + seed test |
| AC-NEWS-06 | Sources flagged `reuse_prohibited` cannot be activated without recorded permission (DB constraint) | T-DB news |
| AC-NEWS-07 | Institutions can publish official announcements, which appear in news and on their profiles (P1) | Integration + E2E |

### 3.14 Moderation, audit, admin (P1)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-MOD-01 | Users can flag reports, comments, images and users with a reason. PRIVACY flags are prioritised. | Integration |
| AC-MOD-02 | Moderators can hide and restore content with a mandatory reason. Images are quarantined (no longer publicly reachable). Authors are notified. | T-MOD-* |
| AC-MOD-03 | Moderators cannot change lifecycle status. "Possible duplicate" flags are forwarded to staff. | T-AUTHZ |
| AC-AUDIT-01 | Every action in `SECURITY.md` §11.3 writes an audit row in the same transaction | T-AUDIT-* |
| AC-AUDIT-02 | Audit rows cannot be updated or deleted by the app or by Super Admin via the app (no endpoint, no DB privilege, trigger) | T-DB-06 |
| AC-ADMIN-01 | Super Admin can manage cities, units, institutions (including verification), users and roles, categories and news sources, and can view system stats, failed jobs and the audit log | E2E admin |
| AC-ADMIN-02 | Super Admin cannot change their own role. The last Super Admin cannot be demoted. Users can never grant themselves privileges (mass-assignment attempts fail). | T-ADMIN-GUARDS, T-MASS |

### 3.15 PWA and offline (P1)

| ID | Given / When / Then | Verified by |
|---|---|---|
| AC-PWA-01 | The manifest and icons (including maskable) make the app installable on supported browsers | Lighthouse PWA checks / manual |
| AC-PWA-02 | Offline, the app shell loads with an offline banner and a fallback page for uncached routes | E2E offline |
| AC-PWA-03 | The service worker never caches authenticated API responses, auth endpoints, uploads or map tiles | SW config test + manual inspection |
| AC-PWA-04 | Offline wizard drafts persist and are clearly labelled as unsent until the server confirms | E2E |

### 3.16 Accessibility and localisation (P0)

| ID | Criterion | Verified by |
|---|---|---|
| AC-A11Y-01 | Status is never conveyed by colour alone (icon + label, marker badge shapes) | Visual + component |
| AC-A11Y-02 | All functionality is keyboard operable, focus is always visible and never hidden under sticky elements | a11y E2E |
| AC-A11Y-03 | Bottom sheet, before/after slider and map have non-drag alternatives (WCAG 2.5.7) | Component |
| AC-A11Y-04 | Maps and charts have text alternatives (list view, data tables) | a11y E2E |
| AC-A11Y-05 | Forms have visible labels, inline errors and an error summary, and support paste and password managers | Component |
| AC-I18N-01 | Bosnian is the default. The i18n architecture supports adding `en` without component changes (key-based, plural-aware). | Unit + review |
| AC-I18N-02 | Dates, times and numbers use `bs-BA`. Analytics use `Europe/Sarajevo`. Geographic names are shown as officially written. Cyrillic content is preserved and searchable. | Unit + T-SEARCH |

### 3.17 Security (P0 baseline, P1 complete)

| ID | Criterion | Verified by |
|---|---|---|
| AC-SEC-01 | All authz checks happen on the backend. The authorization matrix test covers every route (completeness test). | T-AUTHZ-* |
| AC-SEC-02 | CSRF: unsafe requests without a valid token or with a foreign Origin are rejected | T-CSRF-* |
| AC-SEC-03 | Security headers and CSP are present on SPA and API responses as specified | Header tests |
| AC-SEC-04 | Production error responses never expose stack traces, SQL or Prisma messages | T-ERR-PROD |
| AC-SEC-05 | Logs contain no passwords, tokens, cookies, full e-mails or precise user coordinates | Log inspection test |
| AC-SEC-06 | News fetching is SSRF-protected | T-SSRF-* |

### 3.18 Observability (P0/P1)

| ID | Criterion | Verified by |
|---|---|---|
| AC-OBS-01 | Every response carries `X-Request-Id`. Errors show the request ID to users in a collapsible detail. | Integration |
| AC-OBS-02 | Structured logs include method, route pattern, status and duration per request | Log test |
| AC-OBS-03 | External integration failures and failed jobs are recorded and visible to Super Admin | T-NEWS, admin E2E |
| AC-OBS-04 | The backup and restore procedure is documented, and a restore drill has been performed and recorded before the presentation | OPERATIONS.md |

### 3.19 Demo data (P0/P1)

| ID | Criterion | Verified by |
|---|---|---|
| AC-DEMO-01 | The seed creates ≥ 10 cities (11), every role, ≥ 100 reports (≈ 360), varied categories and statuses, votes, comments, histories, resolved reports, notifications, and (P2) initiatives | Seed test |
| AC-DEMO-02 | Locations are geographically plausible (inside city bboxes, clustered around real neighbourhoods) | Seed test + visual map check |
| AC-DEMO-03 | Every seeded history is valid per the state machine (generated by replay) | Seed test |
| AC-DEMO-04 | Demo mode shows a global "simulirano" banner. Institutions carry „Simulacija". Demo news is labelled. No real company or person is impersonated. | Visual + review |
| AC-DEMO-05 | The seed is deterministic (same output for the same seed) and refuses to run in production without an explicit flag | Seed test |

### 3.20 Citizen initiatives (built in Phase 12.1)

| ID | Criterion | Verified by |
|---|---|---|
| AC-INIT-01 | Users can propose initiatives with title, description, goal, location, date and photos. Others can support and sign up to participate. | T-INIT-01, 01b, 03, 04, 09; E2E T-INIT-E2E-02, 03, 04 |
| AC-INIT-02 | Initiatives are visually distinct from problem reports and show „Nije službeno odobreno" unless endorsed by an institution | Visual capture (initiative pages, `VISUAL_AUDIT.md`); T-INIT-08; E2E T-INIT-E2E-01, 05 |
| AC-INIT-03 | Important organiser updates notify supporters and participants | T-INIT-07; E2E T-INIT-E2E-05 |

### 3.21 City air quality (built in Phase 14.2)

| ID | Criterion | Verified by |
|---|---|---|
| AC-AIR-01 | While a WAQI token is set, the city home shows „Zrak danas": the highest current index of the city's official stations with its category (icon + label + colour), the station and the measurement time; `/:city/zrak` lists every station with its pollutants. Without a token nothing of the feature shows. | T-AIR-04, 05, 10; E2E T-AIR-E2E-01 |
| AC-AIR-02 | Every display names WAQI and the measuring agencies with links and says „Podaci nisu u potpunosti provjereni" | E2E T-AIR-E2E-01; visual capture |
| AC-AIR-03 | Only the latest reading per station is kept (no history, no ranking). Readings older than 3 hours are marked and left out of the home card's value. A city without an official station says „Nema mjerne stanice". | T-AIR-05, 08, 10; E2E T-AIR-E2E-02 |
| AC-AIR-04 | WAQI is asked at most once per city per 30 minutes while it answers, not again for 5 minutes after a failure, and a cache older than 3 hours is never shown | T-AIR-06, 07, 09 |

### 3.22 City notice board (built in Phase 14.3)

| ID | Criterion | Verified by |
|---|---|---|
| AC-BOARD-01 | `/:city/oglasna-ploca` groups the city's published announcements into „Sada na snazi", „Uskoro", „Ostala obavještenja" and a collapsed „Arhiva" (ended in the last 30 days); the start and end instants count as in force | T-BOARD-01, 02; E2E T-BOARD-E2E-01 |
| AC-BOARD-02 | Drafts, scheduled, withdrawn and hidden announcements, inactive institutions and other cities never appear | T-BOARD-03; E2E T-NEWS-E2E-02 |
| AC-BOARD-03 | Filters by type and institution live in the URL and narrow every group; with nothing matching, the page says so and offers „Poništi filtere" | T-BOARD-04; E2E T-BOARD-E2E-01 |
| AC-BOARD-04 | Each card shows the type (icon + label), the phase, the institution with „Simulacija" or „Demo", the area and the dates; the labelled demo news are in the „Vijesti" tab, and `/:city/vijesti` leads to the board | T-BOARD-05; E2E T-NEWS-E2E-01, T-BOARD-E2E-02 |
| AC-BOARD-05 | The city home shows at most three announcements in force and links to the board; it shows nothing when none is in force | E2E T-BOARD-E2E-03 |

### 3.23 Field workers and completion photos (built in Phase 14.4)

| ID | Criterion | Verified by |
|---|---|---|
| AC-WORK-01 | Only an admin of the institution invites workers, by e-mail; the link works once, for 7 days, and only for a signed-in account whose verified e-mail is the invited address; every step is audited | T-WORK-02, 03; E2E T-WORK-E2E-01 |
| AC-WORK-02 | A worker has no staff authority: no workspace, status change, triage, assignment, official answer or invitation; their session follows the citizen timeouts | T-WORK-03, 04; T-AUTHZ-MATRIX-01 |
| AC-WORK-03 | Officers of the report's institution give a task only for a report that can still be resolved, one active task at a time, to one of their own workers, optionally starting the work | T-WORK-01, 05 |
| AC-WORK-04 | The worker sees only their own tasks with the report's photos, address and directions, and sends one to three of their own photos with an optional note, on a phone | T-WORK-06; E2E T-WORK-E2E-01 (390 px) |
| AC-WORK-05 | Approval resolves the report exactly once through the lifecycle (`expectedStatus`), with the public note and the worker's photos and never the worker's name; a return sends the work back with a note | T-WORK-07, 08; E2E T-WORK-E2E-01 |
| AC-WORK-06 | A task ends by itself when the report closes or moves to another institution, or the worker leaves; the right person is notified | T-WORK-09, 10 |
| AC-WORK-07 | Nothing crosses institutions: other institutions' staff and workers never see or act on a task | T-WORK-11 |

### 3.24 Dashboards for institutions and city leadership (built in Phase 14.5)

| ID | Criterion | Verified by |
|---|---|---|
| AC-DASH-01 | The command centre shows the actor's institutions' open and overdue reports, the open ones by status, field work by state and per worker („čeka pregled" first) and citizens' answers of the last 90 days; every number equals a direct DB count, and each tile or chip opens the queue with the same filter | T-DASH-01, 02; E2E T-DASH-E2E-01 |
| AC-DASH-02 | On phones the command centre is one column with the tiles first, and its map (Leaflet) loads only when opened; no horizontal overflow at 320 px | E2E T-DASH-E2E-02; visual capture (VISUAL_AUDIT) |
| AC-DASH-03 | The city overview shows the §10.3 KPIs (medians and shares with their N, hidden below 5), every institution by name with volume and times and never ranked, areas, categories, the trend with a table view and endorsed initiatives; every number equals a direct DB count | T-DASH-03; E2E T-DASH-E2E-03 |
| AC-DASH-04 | Only leadership of the city and Super Admins read the overview; leadership has no staff authority (workspace, triage, official answer refused) and the standard session policy | T-DASH-04, 06; T-AUTHZ-MATRIX-01; E2E T-DASH-E2E-04 |
| AC-DASH-05 | A municipal leader opens on their municipality and can switch to the whole city; the filters live in the URL | T-DASH-05; E2E T-DASH-E2E-03 |
| AC-DASH-06 | Only a Super Admin grants LEADERSHIP, only in a city administration, municipality or district government, without a department; the grant is audited | T-DASH-06 |

### 3.25 Web Push (built in Phase 14.6)

| ID | Criterion | Verified by |
|---|---|---|
| AC-PUSH-01 | Pushes are off until the person turns them on for a device in Settings → „Obavještenja na telefonu"; the browser asks for permission only after that click. The section appears only where the server has VAPID keys, and explains an iPhone or iPad Safari tab (Home Screen, iOS 16.4+), plain http and a blocked permission instead of offering a switch that cannot work | T-PUSH-17, T-PUSH-WEB-01, T-PUSH-E2E-01 |
| AC-PUSH-02 | The four kinds of Q21 with their defaults (own and followed reports on, field work on, unhealthy air off, announcements off) apply to all the person's devices; only kinds the person can get are offered | T-PUSH-06, T-PUSH-E2E-01 |
| AC-PUSH-03 | A push goes out for a status change or official response on an own or followed report, a new or returned task (worker), work to review and the weekday morning summary of overdue reports (staff), unhealthy air in the primary city (once a day) and a new announcement in the primary city; never for one's own action, never for simulated seed data | T-PUSH-07…09, T-PUSH-12…14 |
| AC-PUSH-04 | The content is encrypted for the browser and signed with VAPID; the push service sees neither the text nor the report number. The API posts only to the four push services' hosts over https | T-PUSH-01…04, T-PUSH-07 |
| AC-PUSH-05 | A notification shows the title and one line, replaces an older one about the same report or task, and a click opens its page in the app (a path to another site opens the home page) | T-PUSH-E2E-02 |
| AC-PUSH-06 | A test push reaches this device only; a device the push service forgot (404, 410) is removed, also when found by a regular push | T-PUSH-10, T-PUSH-15 |
| AC-PUSH-07 | Signing out stops pushes to that device (the server's row and the browser's subscription); revoking other sessions, a password change or reset, and deleting the account stop them where they should | T-PUSH-16, T-PUSH-E2E-01 |
| AC-PUSH-08 | The privacy policy says what is stored and names the push services | Privacy page (`/privatnost`) |

### 3.26 Each role in its own interface (built in Phase 15)

| ID | Criterion | Verified by |
|---|---|---|
| AC-ROLE-01 | An account with any membership is an institution's account (ADR 029): it starts in its own interface (staff on the workspace, a field worker on „Moji zadaci", leadership on the city overview) and takes no part as a citizen (no report, vote, comment, feedback, flag or initiative: 403 `INSTITUTION_ACCOUNT`); following and saving stay | T-ROLE-01…05, 07, 08; T-AUTHZ-MATRIX-01; E2E T-ROLE-E2E-01 |
| AC-ROLE-02 | An institution's account sees the public pages as citizens do, with a bar that leads back to its own interface and without the citizen's controls; the citizen's own pages (report, profile, my reports) send it home | E2E T-ROLE-E2E-02, 03 |
| AC-ROLE-03 | A revoked membership gives the person a citizen's account again | T-ROLE-06 |
| AC-AREA-01 | A municipality's staff see „Moje područje" (Phase 15.2, ARCHITECTURE §10.6): the area's units by name, total, open, overdue and resolved, open by status, each a link to the queue with that filter; every number equals a direct DB count | T-AREA-01, 03; E2E T-ROLE-E2E-01 |
| AC-AREA-02 | The queue and the map show the area (its units, local communities included, and the reports assigned to the institution elsewhere) or the whole city, never another municipality's reports in the area view | T-AREA-02, 04 |
| AC-AREA-03 | „Uvid" opens a municipality's staff on their municipality and lets them switch to the whole city; staff of a city-wide institution open on the whole city | T-AREA-05 |
| AC-WACC-01 | Only the institution's admin makes a worker's account (ADR 030); the temporary password is shown once, kept only as an Argon2id hash and valid for 7 days; an address that already has an account is refused and can be invited instead; every step is audited | T-WACC-01, 02; E2E T-WACC-E2E-01 |
| AC-WACC-02 | Until the worker chooses their own password and accepts the terms at `/prva-prijava`, nothing else works (403 `PASSWORD_CHANGE_REQUIRED`) and the page leads there; afterwards the temporary password no longer signs in | T-WACC-03, 04, 09; T-AUTHZ-MATRIX-01; E2E T-WACC-E2E-01 |
| AC-WACC-03 | An expired temporary password is named at sign-in (only after the right password); the admin gives a new one only before the worker's own password; removing a worker who never signed in deletes the account | T-WACC-05…07 |

---

## 4. Page acceptance checklist

Each page below must pass: real data or real interactions · loading, empty and error states · layout verified at 390/768/1440/1920 · axe clean · title and `h1` set · Bosnian copy per the glossary.

| # | Page | Extra page-specific criteria |
|---|---|---|
| 1 | Landing | Purpose understandable within ~5 s. Real cross-city pulse. City CTA. |
| 2 | Login | Generic error. Throttle message. Show/hide password. Paste allowed. |
| 3 | Register | Inline validation. Terms link. City preselected from context. |
| 4 | Forgot / reset password | Neutral responses. Token removed from the URL. |
| 5 | City selection | 11 cities with thumbnails and active counts. Keyboard navigable. |
| 6 | Personalised home | Grammatical hero. Pulse. Nearby (with permission) or latest. Priorities. Map preview. Positive impact. News. |
| 7 | Interactive map | AC-MAP-01..09 (AC-MAP-10 heat map, Phase 12.2) |
| 8 | Community feed | AC-FEED-01..03 |
| 9 | Report details | Gallery, timeline, support, comments, permissions-driven actions, author view of hidden content |
| 10 | Create report | AC-REP-01..11 |
| 11 | Edit report | Prefilled. Allowed only while SUBMITTED. |
| 12 | City overview | Units in the city's own structure. Institutions. Summary stats. |
| 13 | City analytics | AC-ANL-01..05 |
| 14 | Resolved issues | Before/after where available. Time to resolution. Institution chip. |
| 15 | Notice board and local news | AC-BOARD-01..05 (Phase 14.3); the news tab: AC-NEWS-01..05 |
| 16 | Notifications (Aktivnosti) | AC-NOTIF-03. Praćeno tab. |
| 17 | User profile | AC-PROF-01..03, AC-PROF-06 (recognitions, Phase 12.3) |
| 18 | My reports | All own reports, including hidden ones with the reason. Status filter. |
| 19 | Saved reports | Unsave inline. Empty state. |
| 20 | Account settings | Profile, security and sessions, „Obavještenja na telefonu" (Phase 14.6: AC-PUSH-01..07), privacy, deletion |
| 21 | Privacy policy | Real content, "potrebna pravna provjera" status visible in the repo docs |
| 22 | Terms of use | Same |
| 23 | Municipal dashboard | AC-WS-01; the command centre and the city overview (Phase 14.5): AC-DASH-01..06; „Moje područje" and „Uvid" (Phase 15.2): AC-AREA-01..03 |
| 24 | Municipal report management | AC-WS-02..04, AC-LIFE-* |
| 25 | Municipal analytics | AC-ANL-07 |
| 26 | Super admin dashboard | AC-ADMIN-01 |
| 27 | Moderation | AC-MOD-01..03 |
| 28 | Not found | Helpful links. No dead end. |
| 29 | Access denied | Explains the reason without internals. Offers sign-in or home. |
| + | Institution profile, data sources, verify e-mail, offline fallback, initiatives (P2), air quality (Phase 14.2: AC-AIR-01..04), field work (Phase 14.4: AC-WORK-01..07: „Moji zadaci", the task, the invitation, „Terenski rad" and the report sheet's „Teren" tab), an institution's account on the public pages (Phase 15.1: AC-ROLE-01..03), the first password (`/prva-prijava`) and „Dodaj radnika" (Phase 15.3: AC-WACC-01..03) | As in the corresponding sections |

---

## 5. Final presentation acceptance (spec §38)

- [ ] `e2e/demo-scenario.spec.ts` passes all 17 steps (`USER_FLOWS.md` §5) in CI on the release commit
- [ ] Manual rehearsal on the presentation machine with the reset-demo command, a real phone photo, Mailpit verification, and three browser profiles (citizen A, citizen B, officer)
- [ ] Analytics visibly change after step 15
- [ ] The complete lifecycle is visible publicly on the report page with institution identity, reasons, photos and timestamps
- [ ] An offline fallback plan exists (local stack, no internet dependency except map tiles; a local tile fallback is prepared)

---

## 6. Documentation acceptance (spec §35)

- [ ] README: setup on Windows/macOS/Linux, environment variables, migrations, seeding, tests, troubleshooting
- [ ] `.env.example` without real secrets
- [ ] Project overview, problem statement, proposed solution, target audience (ARCHITECTURE §1)
- [ ] Functional and non-functional requirements (ARCHITECTURE §2)
- [ ] System architecture diagram, ER diagram, use-case diagram, report lifecycle diagram, authentication flow (ARCHITECTURE, DATABASE_DESIGN, USER_FLOWS, SECURITY)
- [ ] API documentation (generated OpenAPI + API_DESIGN.md)
- [ ] Database design decisions, security considerations, testing strategy (respective docs)
- [ ] Performance results with environment and limitations (`PERFORMANCE.md`)
- [ ] Deployment instructions and operations runbook (`OPERATIONS.md`)
- [ ] Known limitations and future improvements (kept current in ARCHITECTURE)
