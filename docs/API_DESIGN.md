# MojGrad.ba — REST API Design

Status: **approved** and built (written 2026-11-29, kept current with the code). The OpenAPI 3.1 document is generated from code (§9). This file is the human-readable contract and the design rationale.

---

## 1. Conventions

| Topic | Convention |
|---|---|
| Base path | `/api/v1`. Health: `/api/health`, `/api/health/ready`. Docs: `/api/docs` (when enabled). On the hosted demo the same process also serves the web app: any other GET returns `index.html` (the SPA's routes), files under `/assets/` are immutable, and a missing path with a file extension is a plain 404 (`SECURITY.md` §9). |
| Format | JSON (`application/json; charset=utf-8`). Uploads use `multipart/form-data`. CSV export uses `text/csv`. |
| Naming | Plural nouns, kebab-case paths (`/administrative-units`), camelCase JSON fields |
| IDs | UUIDv7 strings. Reports also have a public `number` (integer) and a display `ref` (`SA-10042`). |
| Cities in paths | The **slug** is the public identifier (`/cities/sarajevo/...`). It is stable, readable, and identical to the frontend URLs. |
| Dates | ISO 8601 UTC (`2026-11-29T18:30:00.000Z`). Date-only filters (`from`, `to`) are `YYYY-MM-DD`, interpreted in the city's time zone. |
| Language | `Accept-Language` (`bs` default, `en` P2) selects the language of human-readable messages. Machine `code`s never change. |
| Pagination: feeds | Keyset: `?limit=20&cursor=…` → `meta: { nextCursor: string \| null, hasMore: boolean }`. `limit` max 50. |
| Pagination: tables (staff/admin) | Offset: `?page=1&pageSize=25` → `meta: { page, pageSize, total, totalPages }`. `pageSize` max 100. |
| Filters | Query params, with lists comma-separated (`status=SUBMITTED,UNDER_REVIEW`). Every param is validated by zod. Unknown params give 400 (strict schemas catch typos). |
| Sorting | `sort=<mode>` from a closed enum per endpoint. Never raw column names. |
| Partial updates | `PATCH` with a strict schema. Unknown fields give 400 (**mass-assignment defence**: no `.passthrough()`). Fields such as `role`, `status`, `authorId` and the counters are never accepted by citizen endpoints. |
| Idempotency | `PUT` endpoints are idempotent (vote, follow, save). `POST /reports` takes `clientSubmissionId` (UUID). A retry returns `200` with the existing report instead of `201`. |
| Caching | Public read models: `Cache-Control: public, max-age=60, stale-while-revalidate=300` (cities and categories 3600). Personalised responses: `Cache-Control: private, no-store`. |
| Rate limits | `429` with `Retry-After` and the IETF `RateLimit` / `RateLimit-Policy` headers. Limits are in `SECURITY.md` §8. |
| Request ID | `X-Request-Id` response header on every response, also in the Problem body |
| Versioning | Breaking changes go to `/api/v2`. Additive changes (new fields or endpoints) are not breaking. Clients must ignore unknown fields. Deprecations announce a `Sunset` header ≥ 90 days ahead. |

---

## 2. Responses and errors

### 2.1 Success envelope

```json
{ "data": { "...": "..." } }
{ "data": [ { "...": "..." } ], "meta": { "nextCursor": "eyJ…", "hasMore": true } }
```

`201 Created` returns the created resource plus a `Location` header. `204 No Content` is used for idempotent toggles and deletions where no body is useful.

### 2.2 Errors: RFC 9457 Problem Details

```json
{
  "type": "https://mojgrad.ba/problems/report-invalid-transition",
  "title": "Nedozvoljena promjena statusa",
  "status": 409,
  "code": "REPORT_INVALID_TRANSITION",
  "detail": "Prijava u statusu „Riješeno“ ne može preći u „Radovi u toku“.",
  "requestId": "0193b6c2-6f0e-7d2a-9c1e-2b9b0e7f4a11",
  "errors": [
    { "path": "toStatus", "code": "invalid_transition", "message": "Dozvoljeno: REOPENED" }
  ]
}
```

Served as `application/problem+json`. In production, `500` responses contain only the generic title, the `code` and the `requestId`. No stack traces, SQL or Prisma messages, ever.

### 2.3 Status codes

| Code | Used for |
|---|---|
| 200 / 201 / 204 | Success (see above) |
| 400 | `VALIDATION_FAILED` (schema), `MALFORMED_REQUEST` (bad JSON, unknown params) |
| 401 | `UNAUTHENTICATED`, `SESSION_EXPIRED` |
| 403 | `FORBIDDEN`, `CSRF_INVALID`, `ORIGIN_NOT_ALLOWED`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_SUSPENDED`, `INSTITUTION_ACCOUNT` (ADR 029), `PASSWORD_CHANGE_REQUIRED` and `TEMPORARY_PASSWORD_EXPIRED` (ADR 030), `CANNOT_VOTE_OWN_REPORT` |
| 404 | `NOT_FOUND`. Also returned for resources the caller may not know exist (hidden content, other cities' staff-only data), to avoid confirming existence |
| 409 | `CONFLICT`, `EMAIL_TAKEN`, `REPORT_STATUS_CONFLICT` (stale `expectedStatus`), `REPORT_INVALID_TRANSITION`, `REPORT_NOT_EDITABLE`, `VOTING_CLOSED`, `FEEDBACK_WINDOW_CLOSED`, `FEEDBACK_ALREADY_GIVEN`, `ALREADY_FLAGGED`, `LAST_SUPER_ADMIN`, `ASSIGNMENT_CONFLICT` |
| 413 | `PAYLOAD_TOO_LARGE`, `IMAGE_TOO_LARGE` |
| 415 | `IMAGE_UNSUPPORTED_FORMAT`, `UNSUPPORTED_MEDIA_TYPE` |
| 422 | Business-rule validation: `LOCATION_OUT_OF_COVERAGE`, `TOO_MANY_IMAGES`, `IMAGE_DIMENSIONS_EXCEEDED`, `DUPLICATE_TARGET_INVALID`, `REASON_REQUIRED`, `CATEGORY_INACTIVE`, `PENDING_IMAGE_INVALID` |
| 429 | `RATE_LIMITED`, `LOGIN_THROTTLED` |
| 500 | `INTERNAL_ERROR` |
| 503 | `SERVICE_UNAVAILABLE` (DB not ready), `GEOCODER_UNAVAILABLE`, `GEOCODER_BUSY` |

The frontend chooses its own copy by `code` (`i18n/errors.*`) and falls back to `detail`. Field errors map onto React Hook Form fields by `path`.

---

## 3. Authentication protocol (SPA ↔ API)

1. **Bootstrap.** The SPA calls `GET /api/v1/auth/session`. It gets `{ user: null }` for guests, or `{ user, memberships, workerMemberships, capabilities, csrfToken }` (`memberships` holds staff roles only; a field worker's institutions are in `workerMemberships`, ADR 026). The CSRF token is kept **in memory only**.
2. **Login.** `POST /api/v1/auth/login` with `Origin: https://mojgrad.ba`. The response sets the session cookie and returns the same shape as `/session`, including a fresh `csrfToken`. The old session, if any, is revoked (fixation defence).
3. **Mutations.** Every `POST/PUT/PATCH/DELETE` carries `X-CSRF-Token: <token>` and the browser's `Origin`. Requests without a session (register, login, forgot or reset password) need only the Origin check.
4. **Expiry.** A `401 SESSION_EXPIRED` makes the client clear session state and redirect to `/prijavi-se?next=…`, keeping any wizard draft (it lives in IndexedDB).
5. **First sign-in** (ADR 030). An account its institution made signs in with a temporary password; its session `user` carries `mustChangePassword: true`. Until `POST /auth/first-password` every route except the session, logout and that step answers `403 PASSWORD_CHANGE_REQUIRED`, and the SPA shows `/prva-prijava` (only the terms and the privacy policy stay open).
6. **Cookie.** `__Host-mg_session` in production (`Secure; HttpOnly; SameSite=Lax; Path=/`, no `Domain`). In development, `mg_session` over `http://localhost`.

The sequence diagram and the threat analysis are in `SECURITY.md` §3–4.

---

## 4. Authorization model

**Capabilities** are derived per request from `User.role` and active `InstitutionMembership`s (`SECURITY.md` §5). "Staff (city)" means an active membership in any institution whose `cityId` equals the target report's city.

### 4.1 Permission matrix

✓ allowed · ○ allowed with condition · — denied

| Action | Guest | Citizen | Author | Staff (same city) | Staff (other city) | Inst. admin | Moderator | Super admin |
|---|---|---|---|---|---|---|---|---|
| Read public reports, map, feed, cities, analytics, news, institutions | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Read a public profile with its recognitions | ○ while the profile is public | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| Read own recognitions (`/users/me/recognitions`) | — | ✓ own, also while private | ✓ own | ✓ own | ✓ own | ✓ own | ✓ own | ✓ own |
| Sign in or sign up with Google (`/auth/google/*`) | ✓ | — | — | — | — | — | — | — |
| Read a HIDDEN report | — | — | ✓ (with reason) | ✓ | — | ○ same city | ✓ | ✓ |
| Create report | — | ✓ (rate-limited, stricter if e-mail unverified) | — | — | — | — | ✓ | ✓ |
| Edit / delete report content | — | — | ○ status SUBMITTED | — | — | — | — | — |
| Add photos to own report | — | — | ○ non-terminal status | — | — | — | — | — |
| Vote | — | ○ not own, non-terminal | — | — | — | — | ○ | ○ |
| Comment / reply (a citizen's) | — | ✓ | ✓ | — | — | — | ✓ | ✓ |
| Official response (`asOfficial`) | — | — | — | ✓ | — | ○ same city | — | — |
| Edit / delete own comment | — | ○ own | ○ own | ○ own | ○ own | ○ own | ○ own | ○ own |
| Follow / save | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Own push settings, devices and test push (`/push/*`, Phase 14.6) | — | ✓ own | ✓ own | ✓ own | ✓ own | ✓ own | ✓ own | ✓ own |
| Flag content | — | ✓ | ✓ | — | — | — | ✓ | ✓ |
| Change status, triage, set estimate | — | — | — | ✓ | — | ○ same city | — | — |
| Assign / unassign | — | — | — | ✓ | — | ○ same city | — | — |
| Review reopen requests | — | — | — | ✓ | — | ○ same city | — | — |
| Resolution feedback | — | ○ status RESOLVED, once per cycle | ○ | — | — | — | ○ | ○ |
| Workspace queue and analytics for city X | — | — | — | ✓ | — | ○ same city | — | ✓ (read) |
| CSV export (city) | — | — | — | ✓ | — | ○ same city | — | ✓ |
| Edit institution profile, departments | — | — | — | — | — | ✓ own institution | — | ✓ |
| Manage institution members | — | — | — | — | — | ○ own institution (P1) | — | ✓ |
| Moderation queue, hide / restore content | — | — | — | — | — | — | ✓ | ✓ |
| Suspend user | — | — | — | — | — | — | — | ✓ |
| Change user platform role | — | — | — | — | — | — | — | ✓ (not self; last-admin guard) |
| Cities, units, categories, news sources | — | — | — | — | — | — | — | ✓ |
| Read audit logs | — | — | — | — | — | — | — | ✓ (read-only; nobody can edit) |
| Read visible initiatives (list, detail) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Read a HIDDEN initiative | — | — | ✓ organiser (with reason) | ✓ | — | ○ same city | ✓ | ✓ |
| Start an initiative | — | ✓ (5 a day) | — | — | — | — | ✓ | ✓ |
| Edit an initiative, change its status, post updates | — | — | ○ organiser, OPEN or SCHEDULED, visible | — | — | — | — | — |
| Support / sign up for an initiative | — | ○ not own, OPEN or SCHEDULED | — | — | — | — | ○ | ○ |
| See who signed up (display names, never e-mails) | — | — | ✓ organiser | — | — | — | — | — |
| Endorse an initiative | — | — | — | ○ own institution, not CANCELLED, not endorsed by another institution | — | ○ same as staff | — | ✓ any active institution of the city |
| Withdraw an endorsement | — | — | — | ○ endorsing institution only | — | ○ endorsing institution only | — | ✓ |
| See an institution's field workers and tasks (Phase 14.4) | — | — | — | ○ own institution | — | ○ own institution | — | — |
| Invite, make the account of (ADR 030) or remove field workers | — | — | — | — | — | ○ own institution | — | ○ through `/admin` memberships |
| A new temporary password for a worker's account (ADR 030) | — | — | — | — | — | ○ own institution, an account it made, before the worker's first password | — | — |
| Give, return, approve or cancel a field task | — | — | — | ○ staff of the institution the report is assigned to | — | ○ same as staff | — | — |
| Accept a worker invitation | — | ○ signed in with the invited address, verified | ○ | ○ | ○ | ○ | ○ | ○ |
| Read the city overview (`/leadership/cities/:citySlug/overview`, Phase 14.5; staff since Phase 15.2 as „Uvid") | — | — | — | ✓ (read-only) | — | ✓ same city (read-only) | — | ✓ any city (read-only) |

In the initiative rows "Author" means the organiser.

A **field worker** (`WORKER` membership, ADR 026) has their own tasks: read them and send completion photos (`/users/me/work-tasks*`). Nobody else can, a Super Admin included, and a worker has none of the staff rights above. An account its institution made (ADR 030) reaches nothing but the session, sign-out and `/auth/first-password` until the worker has chosen their own password (403 `PASSWORD_CHANGE_REQUIRED`).

**City leadership** (`LEADERSHIP` membership, ADR 027) has one read: the city overview of the cities where it holds the role (§5.20); since Phase 15.2 the city's staff read it too, as the workspace's „Uvid" tab. It has none of the staff rights above: no workspace, no triage, no official response, no assignment. Only a Super Admin grants it, and only in a city administration, a municipality or a district government (`LEADERSHIP_INSTITUTION_TYPES`); `POST /institutions/:slug/members` answers 422 `LEADERSHIP_NOT_ALLOWED` for any other institution and 400 when a department is given.

**An institution's account** (Phase 15.1, ADR 029) is any account with an active membership: staff, `WORKER` or `LEADERSHIP`. It takes no part as a citizen: the rows above marked — for staff, and the same actions for field workers and leadership, answer 403 `INSTITUTION_ACCOUNT` (checked after suspension and before the e-mail verification). Following and saving stay. The official response and endorsements are the institution's own actions and stay as above. The Moderator and Super admin columns mean those platform roles without a membership; with one, the account is an institution's. A revoked membership makes it a citizen's account again.

"Citizen" write actions (create report, vote, comment, flag, resolution feedback, start, support or join an initiative) require a **verified e-mail** whenever a mail driver is configured (`SECURITY.md` §3.4). Unverified accounts can browse, follow and save.

Super Admin is **not** implicitly city staff: lifecycle actions require a membership. This keeps "who acted for which institution" unambiguous. Super Admin reads workspace data for support purposes.

**Not built yet** (no route exists):
- the CSV export per city;
- editing institution profiles and departments;
- institution admins managing members (P1);
- Super Admin management of cities, units, categories and news sources;
- Super Admin reads of the staff workspace (queue, overview, map). Every workspace route needs a staff membership, also for a Super Admin; a Super Admin reads a city through the city overview instead (§5.20, Phase 14.5).

What is built is pinned route by route in `apps/api/test/authz/matrix.ts` (`TESTING.md` §4.3).

---

## 5. Endpoint catalogue

Legend: **Auth**: `—` public, `S` signed in, `S✓` signed in and e-mail verified (when mail is configured), `Staff`, `Worker` (a field worker, ADR 026), `Mod`, `SA` (super admin). **Pri**: P0/P1/P2.

### 5.1 Health and docs

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| GET | `/api/health` | — | Liveness `{ status: "ok" }` | P0 |
| GET | `/api/health/ready` | — | DB plus migrations check → 200 or 503 | P0 |
| GET | `/api/v1/openapi.json` | — | Generated OpenAPI 3.1 (when docs enabled) | P0 |
| GET | `/api/docs` | — | Swagger UI (dev/staging; off in prod by default) | P0 |

### 5.2 Auth (`/api/v1/auth`)

| Method | Path | Auth | Request | Response | Errors | Pri |
|---|---|---|---|---|---|---|
| GET | `/session` | — | — | `{ user \| null, memberships, workerMemberships, capabilities, csrfToken? }` | — | P0 |
| POST | `/register` | — | `{ email, password, displayName, primaryCitySlug?, acceptTerms: true }` | Mail on: `202 { status: "verification_sent" }` (same answer for existing e-mails). Mail off: `201` + session. | 400, 409 (mail off only), 429 | P0 |
| POST | `/login` | — | `{ email, password, remember?: boolean }` | `200` session shape + cookie | 400, 401 (`INVALID_CREDENTIALS`, generic), 403 `ACCOUNT_SUSPENDED` / `TEMPORARY_PASSWORD_EXPIRED` (a made account's temporary password after its 7 days; only once the password was right, ADR 030), 429 `LOGIN_THROTTLED` | P0 |
| POST | `/first-password` | S (also before the first password) | `{ newPassword, acceptTerms: true }`. Only for an account its institution made, before it has chosen its own password (ADR 030). The normal password policy; not the temporary password. Ends the account's other sessions. | `200` session shape (`user.mustChangePassword: false`) | 400 (`weak_password`, `same_as_temporary`), 403 `TEMPORARY_PASSWORD_EXPIRED`, 409 (already chosen) | 15.3 |
| POST | `/logout` | S | — | `204`. Current session revoked, cookie cleared. | — | P0 |
| POST | `/verify-email` | — | `{ token }` | `200 { verified: true }` | 400 (invalid or expired) | P0* |
| POST | `/verify-email/resend` | S | — | `202` | 429 | P0* |
| POST | `/forgot-password` | — | `{ email }` | `202` always. Nothing is sent to an account still at its first sign-in (ADR 030). | 429 | P0* |
| POST | `/reset-password` | — | `{ token, newPassword }` | `200`. All sessions revoked, notice e-mail sent. | 400 | P0* |
| GET | `/google/start?next=` | — | — | `302` to Google (state, PKCE, nonce in a scoped cookie) | 404 when not configured | P1† |
| GET | `/google/callback` | — | Google's `code`, `state` (other Google parameters ignored) | `302` into the app: `next` or home, `/dovrsi-prijavu` for a new person, or `/prijavi-se?greska=google\|google-otkazano\|google-email\|suspendovan` | — (always a redirect) | P1† |
| GET | `/google/signup` | — (pending sign-up cookie) | — | `200 { email, suggestedName }` | 404 (none or expired) | P1† |
| POST | `/google/signup` | — (pending sign-up cookie) | `{ displayName, primaryCitySlug?, acceptTerms: true }` | `201` session shape + cookie (`user.hasPassword: false`) | 400, 404, 429 | P1† |

\* when a mail driver is configured (Mailpit in dev, Brevo for real inboxes).
† when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set (docs/SECURITY.md §3.7). The session `user` carries `hasPassword`, and since Phase 15.3 `mustChangePassword` (ADR 030).

### 5.3 Users (`/api/v1/users`)

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| GET | `/me` | S | Private profile (email, locale, primary city, preferences summary) | P0 |
| PATCH | `/me` | S | `{ displayName?, primaryCitySlug?, locale?, isProfilePublic? }` | P0 |
| POST | `/me/avatar` | S | multipart `file`. Square-cropped 128/256 px WebP. | P1 |
| DELETE | `/me/avatar` | S | | P1 |
| PUT | `/me/password` | S | `{ currentPassword, newPassword }` → `204`. Other sessions revoked. | P0 |
| GET | `/me/sessions` | S | List: device (UA summary), approximate location none, created, lastSeen, current flag | P0 |
| DELETE | `/me/sessions/:sessionId` | S | Revoke one (own only; otherwise 404) | P0 |
| DELETE | `/me/sessions` | S | Revoke all except the current one | P0 |
| GET / PUT | `/me/notification-preferences` | S | `{ preferences: [{ type, inApp, email }] }` | P1 |
| GET | `/me/reports` | S | Own reports, all states including HIDDEN (with reason), cursor | P0 |
| GET | `/me/saved` | S | Saved reports, cursor | P0 |
| GET | `/me/following` | S | Followed reports, cursor | P0 |
| GET | `/me/activity` | S | Own activity timeline (reports, comments, feedback, initiative actions), cursor | P1 |
| GET | `/me/recognitions` | S | `{ recognitions: Recognition[] }`: the list the public profile shows, also while the profile is private (Phase 12.3, ARCHITECTURE §10.4). `Cache-Control: private, no-store`. | P2 |
| DELETE | `/me` | S | `{ password, confirm: "OBRIŠI" }` → `202`. Anonymises the account (`DATABASE_DESIGN.md` §9). | P1 |
| GET | `/:userId` | — | Public profile: displayName, avatar, primary city, joinedAt, stats `{ reportsCount, resolvedReportsCount, supportedInitiativesCount }` (visible initiatives the person supports, since Phase 12.1), `recognitions: Recognition[]` (Phase 12.3). Stats and recognition facts come from one query. 404 if not public or deleted. `Cache-Control: private, no-cache`: revalidated on every view, so a profile made private disappears at once. | P0 |
| GET | `/:userId/reports` | — | Public, **non-anonymous** reports only, cursor | P0 |

### 5.4 Cities and geography

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| GET | `/cities` | — | Active cities: `{ slug, code, kind, name, localizedNames, center, defaultZoom, bbox, coverImage, coverAttribution }` | P0 |
| GET | `/cities/:citySlug` | — | City profile plus top-level units and the institutions summary | P0 |
| GET | `/cities/:citySlug/pulse` | — | `{ active, inProgress, resolved, resolvedThisMonth, activeInitiatives? }` (cached, invalidated on lifecycle) | P0 |
| GET | `/cities/:citySlug/reports` | — | Alias of `GET /reports?city=…` (spec §27) | P0 |
| GET | `/cities/:citySlug/analytics` | — | Alias of the analytics summary (spec §27) | P1 |
| GET | `/cities/:citySlug/news` | — | Not provided: the merged feed is `GET /news?city=` (§5.12) | — |
| GET | `/cities/:citySlug/institutions` | — | Institutions in the city | P0 |
| GET | `/administrative-units?city=sarajevo&type=&parentId=` | — | Unit tree (replaces the spec's `/municipalities`, ARCHITECTURE G-05) | P0 |
| GET | `/administrative-units/:unitId` | — | Unit detail plus children | P0 |
| GET | `/administrative-units/suggest?city=&lat=&lng=` | — | Point → best unit suggestion (`DATABASE_DESIGN.md` §11) | P0 |

### 5.5 Categories

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| GET | `/categories` | — | Active categories with group, iconKey, description, examples, safetyHint | P0 |

### 5.6 Institutions (`/api/v1/institutions`, Addendum A)

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| GET | `/institutions?city=&type=` | — | List | P0 |
| GET | `/institutions/:slug` | — | Public profile: identity, verification badge, jurisdiction, categories, contacts, departments (public fields), **stats** `{ assignedOpen, resolvedTotal, medianFirstResponseHours, medianResolutionHours, reopenRate, n }` (medians hidden when n < 5) | P0 |
| GET | `/institutions/:slug/reports?status=&cursor=` | — | Reports currently assigned to the institution | P0 |
| GET | `/institutions/:slug/responses?cursor=` | — | Recent official responses (public) | P1 |
| PATCH | `/institutions/:slug` | Inst. admin, SA | Public profile fields only (verification is SA-only via `/admin`) | P1 |
| GET / POST / PATCH | `/institutions/:slug/departments[/:id]` | Inst. admin, SA | Department management | P1 |
| GET | `/institutions/:slug/members` | Inst. admin, SA | Members list | P0 (SA) / P1 |
| POST | `/institutions/:slug/members` | SA (P0), Inst. admin (P1) | `{ userEmail, role, departmentId?, title? }`, `role` one of OFFICER, INSTITUTION_ADMIN, WORKER, LEADERSHIP. The user must exist. Audited. Target sessions revoked. LEADERSHIP (ADR 027): only in a city administration, municipality or district government (else 422 `LEADERSHIP_NOT_ALLOWED`), never with a department (400) | P0 |
| PATCH / DELETE | `/institutions/:slug/members/:membershipId` | SA, Inst. admin (P1) | Change role/department or revoke | P0 |
| GET | `/institutions/:slug/announcements` | — | Published announcements (same visibility rules as the feed, max 20) | P1 |
| POST / PATCH | `/institutions/:slug/announcements[/:id]` | Staff of the institution (membership; a Super Admin without one gets 403) | Create (`publish` defaults to false = draft), edit, publish (`published: true`, audited `announcement.published`) or take down (`published: false`). Validity window checked on both sides. | P1 |

### 5.7 Reports (`/api/v1/reports`)

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| GET | `/reports` | — | Feed. Query: `city` (required), `status`, `category`, `group`, `q` (≥ 2 chars), `sort=newest\|most_supported\|nearby\|recently_resolved`, `near=lat,lng` (required for `nearby`), `radius` (m, ≤ 5000), `from`, `to`, `cursor`, `limit` → `ReportCard[]`. Personal lists (`/users/me/reports`, `/me/saved`, `/me/following`) are separate endpoints. | P0 |
| GET | `/reports/map` | — | `bbox=minLng,minLat,maxLng,maxLat` (max span ≈ 1.5° × 1.5°), filters as above → `{ points: MapPoint[], truncated: boolean, total: number }` (cap 2000) | P0 |
| GET | `/reports/similar` | S | `city, category, lat, lng, text` → up to 5 `{ card, distanceMeters, textSimilarity, score }` | P0/P1 |
| POST | `/reports` | S✓ | `{ clientSubmissionId, citySlug, categoryId, title, description, latitude, longitude, addressText?, locationNote?, imageIds: uuid[] (≤ 6), isAnonymousPublic }` → `201 ReportDetail` (or `200` on idempotent retry) | P0 |
| GET | `/reports/:reportId` | — | `ReportDetail` (HIDDEN or DELETED: 404 except for the author, staff of the city and moderators) | P0 |
| GET | `/reports/ref/:number` | — | Same as above, looked up by public number | P0 |
| PATCH | `/reports/:reportId` | Author | `{ title?, description?, categoryId?, latitude?, longitude?, addressText?, locationNote?, isAnonymousPublic? }`, only while SUBMITTED → `ReportDetail` | P0 |
| DELETE | `/reports/:reportId` | Author | Soft delete, only while SUBMITTED → `204` | P0 |
| POST | `/reports/:reportId/images` | Author | `{ imageIds }` attaches PENDING uploads (non-terminal status, total ≤ 6 citizen images) | P0 |
| DELETE | `/reports/:reportId/images/:imageId` | Author | While SUBMITTED | P0 |
| PUT | `/reports/:reportId/vote` | S✓ | `{ value: 1 \| -1 }` → `{ myVote, upvoteCount, downvoteCount, net }` | P0 |
| DELETE | `/reports/:reportId/vote` | S✓ | → `{ myVote: null, … }` | P0 |
| PUT / DELETE | `/reports/:reportId/follow` | S | → `204` | P0 |
| PUT / DELETE | `/reports/:reportId/save` | S | → `204` | P0 |
| GET | `/reports/:reportId/comments` | — | Threaded: top-level page (cursor) with replies embedded (max 50 replies, more via `?parentId=`) | P0 |
| POST | `/reports/:reportId/comments` | S✓ | `{ body, parentId?, asOfficial?, institutionId? }` → `201 Comment` | P0 |
| GET | `/reports/:reportId/history` | — | Public history entries. Staff of the city also get internal notes. | P0 |
| PATCH | `/reports/:reportId/status` | Staff (city) | `{ expectedStatus, toStatus, reason?, isPublic?, evidenceImageIds?, duplicateOfId?, estimatedResolutionAt? }` → `{ report, historyEntry }` | P0 |
| PATCH | `/reports/:reportId/triage` | Staff (city) | `{ severity?, categoryId?, adminUnitId?, estimatedResolutionAt? }` (reclassification is audited) | P0 |
| PUT | `/reports/:reportId/assignment` | Staff (city) | `{ institutionId, departmentId?, dueAt?, note? }` | P0 |
| DELETE | `/reports/:reportId/assignment` | Staff (city) | Unassign (reason in audit) | P0 |
| GET | `/reports/:reportId/resolution-feedback` | — / Staff | Public: `{ confirmed, notResolved }` counts. Staff: full list. | P0 |
| POST | `/reports/:reportId/resolution-feedback` | S✓ | `{ type, comment?, imageIds? }` (RESOLVED only, once per cycle, ≤ 30 days) | P0 |
| POST | `/reports/:reportId/resolution-feedback/:feedbackId/review` | Staff (city) | `{ outcome: "ACCEPT" \| "DECLINE", note }`. ACCEPT performs RESOLVED → REOPENED. | P0 |

### 5.8 Comments (`/api/v1/comments`)

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| PATCH | `/comments/:commentId` | Author of the comment | `{ body }`. Official responses: edits are audited and show "uređeno". | P0 |
| DELETE | `/comments/:commentId` | Author of the comment | Soft delete → `204` | P0 |

### 5.9 Uploads and media

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| POST | `/uploads/images?kind=EVIDENCE\|PROGRESS\|RESOLUTION\|FEEDBACK` | S (staff for PROGRESS/RESOLUTION) | multipart, single `file` ≤ 10 MB, JPEG/PNG/WebP/AVIF → `201 { imageId, kind, urls: { 400, 800, 1600 }, width, height, placeholder, expiresAt }`. The image stays PENDING until attached. | P0 |
| GET | `/media/*` | — | Variant files (not under `/api`), served by the API from local disk (development, tests) or from the `media_objects` table (`STORAGE_DRIVER=database`, the hosted demo). Only `/<key>/<width>.webp` paths are looked up; anything else is 404. `Cache-Control: public, max-age=31536000, immutable`, an ETag (304 on revalidation) and the API's CSP `default-src 'none'`. | P0 |

### 5.10 Notifications (`/api/v1/notifications`)

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| GET | `/notifications?unreadOnly=&cursor=` | S | `Notification[]` | P1 |
| GET | `/notifications/unread-count` | S | `{ count }` (cheap, polled every 60 s) | P1 |
| POST | `/notifications/:id/read` | S | `204` (own only; otherwise 404) | P1 |
| POST | `/notifications/read-all` | S | `204` | P1 |

### 5.11 Analytics

Public endpoints are city-scoped under `/api/v1/analytics/cities/:citySlug`. Range params: `range=7d|30d|90d|365d|custom` plus `from`/`to` for custom (≤ 3 years).

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| GET | `…/summary` | — | KPIs with the previous-period comparison and N (ARCHITECTURE §10.3) | P1 |
| GET | `…/timeseries?metric=created\|resolved&interval=day\|week\|month` | — | Buckets in city time | P1 |
| GET | `…/categories` | — | Counts by category (+ share) | P1 |
| GET | `…/areas` | — | Counts by administrative unit | P1 |
| GET | `…/density?range=&status=&category=&from=&to=` | — | Heat map cells (built in Phase 12.2, ARCHITECTURE §10.3). Visible reports without duplicates, counted in a fixed grid of about 300 × 300 m (no cell-size parameter). The map's filters: `status` takes lifecycle values and `category` takes slugs or ids, both comma-separated; an unknown category gives an empty result. `range` also accepts `all` (no period); the default is `30d`. Cells come sorted by count, busiest first, at most 2000. `cellCount` (all cells), `total` (all counted reports) and `truncated` are computed before the cap. Each cell (`DensityCell`) has `id` (`"row:col"`), the bounds `south`/`west`/`north`/`east`, `count`, `topCategory` (the most common category and its count), `unit` (the administrative unit with most of the cell's reports, or null) and `address` (the most common address text, already public on report cards, or null). `Cache-Control: public, max-age=120`. | P1/P2 (built) |
| GET | `…/methodology` | — | KPI definitions and methodology version (shown in UI tooltips) | P1 |
| GET | `/api/v1/workspace/analytics?city=` | Staff (city), SA | Aging buckets, workload by institution/department, overdue, awaiting first response, weekly/monthly progress | P1 |
| GET | `/api/v1/workspace/analytics/export.csv?city=&range=` | Staff (city), SA | CSV (UTF-8 with BOM for Excel). Cells starting with `= + - @` are prefixed with `'` (formula-injection defence). | P1 |

### 5.12 News (`/api/v1/news`)

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| GET | `/news?city=&type=all\|official\|news&cursor=&limit=` | — | Merged feed, newest first. Items: `{ kind: "official", publishedAt, announcement: Announcement }` or `{ kind: "news", publishedAt, article: { id, title, excerpt \| null, url \| null, isDemo, source: { name, homepageUrl } } }`. Rules enforced here: `excerpt` only when the source's display mode is `HEADLINE_EXCERPT` **and** permission is `GRANTED`/`NOT_REQUIRED`; `url` is null for demo items (they link nowhere); reuse-prohibited sources stay out until permission is `GRANTED`; announcements must be published, visible, from an active institution, and ended at most 14 days ago. Keyset cursor over `(publishedAt, id)` (opaque base64url). `Cache-Control: public, max-age=60, stale-while-revalidate=60`. | P1 |
| GET | `/cities/:citySlug/board?type=&institution=` | — | The notice board (Phase 14.3, ARCHITECTURE §10.5): `{ now, archiveDays, groups: { active, upcoming, undated, archive }, institutions: [{ slug, name }] }`, each group an `Announcement[]` with its own order and cap (50, 50, 30, 20). Same visibility rules as `/news`; the archive keeps announcements ended within `archiveDays` (30). `type` is an `AnnouncementType`, `institution` an institution slug; both filter every group, and an unknown or foreign slug gives empty groups. `institutions` lists the institutions with anything on the board, ignoring the filters (for the filter control). 404 for an unknown city. `Cache-Control: public, max-age=60, stale-while-revalidate=60`. | P1 |
| GET | `/news/sources` | — | All sources (active first) with type, display mode, permission status, `isDemo` and `lastSuccessAt` (for `/izvori-podataka`) | P1 |
| GET | `/workspace/announcements` | Staff | Announcements of the actor's institutions, drafts included (newest edit first, max 100) | P1 |

Owner decision Q4 (2026-11-29): external feeds (RSS/Atom, World News API) stay off. Only the labelled demo source and official announcements are served; ingestion and `/admin/news-sources` are deferred.

### 5.13 Moderation (`/api/v1/moderation`)

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| POST | `/moderation/flags` | S✓ | `{ targetType: "report"\|"comment"\|"image"\|"initiative"\|"user", targetId, reason, details?, candidateReportId? }` → `201` (one open flag per target per user) | P1 |
| GET | `/moderation/flags?status=OPEN&reason=&targetType=&page=` | Mod, SA | Queue with target previews | P1 |
| POST | `/moderation/flags/:flagId/resolve` | Mod, SA | `{ outcome: "ACTION_TAKEN"\|"DISMISSED", note }` | P1 |
| POST | `/moderation/actions` | Mod, SA | `{ targetType, targetId, action: "HIDE"\|"RESTORE", reason }` (images: quarantine or restore) | P1 |
| GET | `/moderation/summary` | Mod, SA | Open counts by reason | P1 |

### 5.14 Workspace (`/api/v1/workspace`)

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| GET | `/workspace/context` | Staff | Memberships, cities, institutions, departments the actor can act for. `areas` (Phase 15.2): per city where every one of the actor's institutions has a jurisdiction, the area's top units (ARCHITECTURE §10.6); a city with a city-wide institution among them is not listed | P0 |
| GET | `/workspace/overview?city=` | Staff (city) | The city: `{ incomingToday, incomingWeek, unassigned, overdue, awaitingFirstResponse, pendingReopenRequests, possibleDuplicates }`. The command centre (Phase 14.5) adds: `mine` (the actor's institutions in the city, their open and overdue reports and the open ones by status, counted over the reports assigned to them now), `fieldWork` (`WorkSummary`: active tasks by state and per worker, „čeka pregled" first; null when the institutions have neither workers nor active tasks) and `feedback` (answers to „Je li riješeno?" on those reports in the last 90 days: confirmed, not resolved, and the five newest with a comment, without the author). `area` (Phase 15.2, „Moje područje"; null without an area): `units`, `total`, `open`, `overdue`, `resolved` and `byStatus` (every status, lifecycle order) over the visible reports in the actor's area or assigned to their institutions (ARCHITECTURE §10.6) | P0 |
| GET | `/workspace/reports?city=&status=&category=&severity=&assigned=me\|my_institution\|unassigned\|any&area=mine&institution=&department=&minAgeDays=&q=&overdue=true\|false&sort=priority\|oldest\|newest\|due&page=&pageSize=` | Staff (city) | Table rows with priority score and its components. Without `status`, the active statuses. `overdue=true`: only active reports past their estimate (ARCHITECTURE §10.3 „Overdue"); with a status filter, its active statuses only. `area=mine` (Phase 15.2): in the actor's area or assigned to their institutions, together with every other filter; without an area, the whole city | P0 |
| GET | `/workspace/map?city=&area=mine` | Staff (city) | The command-centre map (Phase 14.5): `{ points: MapPoint[], truncated, total }`, the visible active reports assigned now to the actor's institutions in the city, newest first, capped at `LIMITS.mapPointCap`. With `area=mine` (Phase 15.2): those in the actor's area or assigned to their institutions. `private, no-store` | P0 |
| GET | `/workspace/reopen-requests?city=&page=` | Staff (city) | Pending NOT_RESOLVED feedback | P0 |
| GET | `/workspace/activity?city=&cursor=` | Staff (city) | City-scoped activity (status changes, assignments, official responses) | P1 |

### 5.15 Geocoding (`/api/v1/geocode`)

| Method | Path | Auth | Description | Pri |
|---|---|---|---|---|
| GET | `/geocode/search?q=&city=` | — (rate-limited) | Forward search **on submit only**, restricted to the city bbox → `GeocodeResult[]` (`{ label, lat, lng, attribution }`, max 5). `503 GEOCODER_UNAVAILABLE` without a provider. | P0 |
| GET | `/geocode/reverse?lat=&lng=&city=` | — (rate-limited) | Point inside the city bbox (else `422`) → `{ addressText, adminUnit, attribution }`. The unit suggestion is local, so it is returned even when the provider is `none` (`addressText: null`). | P0 |

### 5.16 Admin (`/api/v1/admin`, Super Admin only, all audited)

| Method | Path | Description | Pri |
|---|---|---|---|
| GET / POST / PATCH | `/admin/cities[/:id]` | City CRUD (deactivate instead of delete). Reserved-slug validation. | P0 (seed) / P1 (UI) |
| GET / POST / PATCH | `/admin/administrative-units[/:id]` | Unit CRUD, boundary upload (GeoJSON validated, ≤ 2 MB) | P1 |
| GET / POST / PATCH | `/admin/institutions[/:id]` | Institution CRUD and **verification** state changes | P0 (minimal) / P1 |
| GET | `/admin/users?q=&role=&status=&page=` | User search (e-mail visible to SA only) | P1 |
| PATCH | `/admin/users/:userId/role` | `{ role }`. Not self. Last-super-admin guard. Target sessions revoked. | P1 |
| POST | `/admin/users/:userId/suspend` / `unsuspend` | `{ until?, reason }` | P1 |
| GET / POST / PATCH | `/admin/categories[/:id]` | Category CRUD (deactivate) | P1 |
| GET / POST / PATCH | `/admin/news-sources[/:id]` | Source CRUD, permission tracking | P1 |
| POST | `/admin/news-sources/:id/refresh` | Enqueue an immediate refresh | P1 |
| GET | `/admin/stats` | Users, reports by status, jobs health, failed jobs, news source health, route latency p50/p95 | P1 |
| GET | `/admin/audit-logs?actorId=&action=&entityType=&entityId=&cityId=&from=&to=&page=` | Read-only audit viewer. No mutation endpoints exist. | P1 |
| GET | `/admin/audit-logs/export.csv` | Same filters | P1 |
| GET | `/admin/jobs/failed` / POST `/admin/jobs/:id/retry` | Failed pg-boss jobs | P1 |

### 5.17 Initiatives (`/api/v1/initiatives`, built in Phase 12.1)

Lifecycle: OPEN (collecting support, no date yet) → SCHEDULED (has a start time) → COMPLETED, and OPEN or SCHEDULED → CANCELLED (`packages/shared/src/initiatives.ts`). Completed and cancelled initiatives are read-only. Counters (`supportCount`, `participantCount`) change inside the same transaction as the row under a `SELECT … FOR UPDATE` lock, like votes. There is no reconciliation job (none exists for any counter yet, see ARCHITECTURE §7.4).

| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/initiatives?city=&status=active\|past&category=&cursor=&limit=` | — | `status` defaults to `active` (OPEN, SCHEDULED); `past` is COMPLETED and CANCELLED. Visible initiatives only, newest first, keyset cursor. Guests get `Cache-Control: public, max-age=60`. | `{ data: InitiativeCard[], meta: { nextCursor } }` | 400, 404 (city) |
| GET | `/initiatives/:initiativeId` | — | | `InitiativeDetail`: organiser, schedule, place, photos, goal, updates, endorsement, counts, `viewer` (supported, participating), `permissions` (manage, endorse, withdrawEndorsement, flag), `participants` (organiser only), `endorsableInstitutions` (`id`, `slug`, `name`; empty unless `permissions.endorse`) | 404 (also for a hidden one the viewer may not read) |
| POST | `/initiatives` | S✓ | `{ citySlug, category, title, description, goal, latitude?, longitude?, addressText?, eventStartAt?, eventEndAt?, imageIds? }`. A start time (in the future) makes it SCHEDULED, otherwise OPEN. 5 a day per person. | `201` + `Location`, `InitiativeDetail` | 403 EMAIL_NOT_VERIFIED / INSTITUTION_ACCOUNT, 422 VALIDATION_FAILED / LOCATION_OUT_OF_COVERAGE / PENDING_IMAGE_INVALID, 429 |
| PATCH | `/initiatives/:initiativeId` | Organiser | Any editable field, `status` (SCHEDULED, COMPLETED, CANCELLED), `expectedStatus`. Status and schedule changes notify supporters and participants (once per change). | `InitiativeDetail` | 403, 409 INITIATIVE_CLOSED / INITIATIVE_STATUS_CONFLICT, 422 INITIATIVE_INVALID_TRANSITION / VALIDATION_FAILED |
| POST | `/initiatives/:initiativeId/updates` | Organiser | `{ body, isImportant }`. An important update notifies supporters and participants once. | `201`, `InitiativeDetail` | 403, 409 INITIATIVE_CLOSED, 429 |
| PUT / DELETE | `/initiatives/:initiativeId/support` | S✓ | — (idempotent) | `InitiativeEngagement` | 403 CANNOT_SUPPORT_OWN_INITIATIVE / EMAIL_NOT_VERIFIED / INSTITUTION_ACCOUNT, 409 INITIATIVE_CLOSED, 429 |
| PUT / DELETE | `/initiatives/:initiativeId/participation` | S✓ | — (idempotent; cancelling keeps the row with `cancelledAt`) | `InitiativeEngagement` | as for support |
| PUT | `/initiatives/:initiativeId/endorsement` | Staff (city), SA | `{ institutionId }`: staff endorse only for an institution they belong to; an initiative another institution endorsed can be changed only by that institution or a Super Admin. Notifies the organiser, supporters and participants. | `InitiativeDetail` | 403, 409 INITIATIVE_CLOSED (cancelled or hidden), 422 (institution inactive or from another city) |
| DELETE | `/initiatives/:initiativeId/endorsement` | Staff of the endorsing institution, SA | — | `InitiativeDetail` | 403 |
| POST | `/initiatives/images` | S✓ | `multipart/form-data` `file` (same pipeline and limits as report photos) | `201`, `UploadedInitiativeImage` (PENDING for 24 h, claimed by `imageIds` on create) | 413, 415, 422, 429 |

### 5.18 Air quality (`/api/v1/air-quality`, built in Phase 14.2)

The latest official readings from WAQI for a city (ARCHITECTURE §11.5). On only while the server has `WAQI_TOKEN`; `/meta` reports it as `airQuality`.

| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/air-quality/cities/:citySlug` | — | — | `AirQuality`: `{ available: true, fetchedAt, stations: AirStation[] }` (at least one station, sorted by name) or `{ available: false, reason: "off" \| "no_station" \| "unreachable", fetchedAt }` (`fetchedAt` is null before the first successful fetch). An old cache is refreshed first (the request waits up to 8 s). `Cache-Control: public, max-age=300`. | 404 (city) |

`AirStation`: `id` (WAQI's station id), `name` (without „, Bosnia Herzegovina"), `url` (the station's aqicn.org page, or null), `lat`, `lng`, `aqi` (null when the station has no current index), `category` (`good`, `moderate`, `sensitive`, `unhealthy`, `very_unhealthy`, `hazardous`; null with `aqi`), `dominantPollutant`, `pollutants` (`[{ key, aqi }]`: indices, not concentrations, in the order PM2.5, PM10, NO₂, O₃, SO₂, CO, measured ones only), `measuredAt`, `stale` (measured more than 3 hours ago, or the time is unknown), `attributions` (`[{ name, url }]`, http(s) links only).

### 5.19 Field work (built in Phase 14.4)

Field workers and their tasks (ARCHITECTURE ADR 026). States: OPEN → SUBMITTED → APPROVED, SUBMITTED → RETURNED → SUBMITTED, and any active state (OPEN, SUBMITTED, RETURNED) → CANCELLED (`packages/shared/src/work-tasks.ts`). Every response is `Cache-Control: private, no-store`.

| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/institutions/:slug/workers` | Staff of the institution | — | `InstitutionWorkers`: `workers` (`membershipId`, `displayName`, `joinedAt`, `activeTasks`, `madeAccount`: for the admins of the institution that made the account (ADR 030) `{ email, awaitingFirstSignIn, temporaryPasswordExpiresAt, temporaryPasswordExpired }`, otherwise null), `invitations` (open ones, only for its admins: `id`, `email`, `invitedBy`, `createdAt`, `expiresAt`, `expired`), `canManage` | 403, 404 (unknown or inactive institution) |
| POST | `/institutions/:slug/worker-invitations` | Its `INSTITUTION_ADMIN` | `{ email }`. Revokes an open invitation to the same address, then sends the e-mail (14.1 design) with `/pozivnica?token=…`, valid 7 days. 30 a day per admin. | `201`, `WorkerInvitation` | 403, 409 ALREADY_MEMBER, 429, 503 (no mail driver) |
| DELETE | `/institutions/:slug/worker-invitations/:invitationId` | Its admin | — | `204` | 403, 404 (not open) |
| POST | `/institutions/:slug/worker-accounts` | Its admin | `{ displayName, email }` (Phase 15.3, ADR 030). Makes the account and the `WORKER` membership in one transaction and withdraws open invitations to the address. 30 a day per admin (with invitations). | `201`, `WorkerAccountCredentials`: `membershipId`, `displayName`, `email`, `temporaryPassword` (this response only, `no-store`), `expiresAt` (7 days) | 400 (name), 403, 409 `EMAIL_TAKEN` (the address has an account: send an invitation), 429 |
| POST | `/institutions/:slug/workers/:membershipId/temporary-password` | Its admin | — Only for an account this institution made, before the worker has chosen their own password. Ends the account's sessions. | `WorkerAccountCredentials` | 403, 404, 409 (the worker already chose a password), 429 |
| DELETE | `/institutions/:slug/workers/:membershipId` | Its admin | Cancels the worker's active tasks (`WORKER_REVOKED`) and tells the officers who gave them. An account this institution made that never got past its first sign-in is deleted with the membership (ADR 030). | `204` | 403, 404 |
| POST | `/worker-invitations/preview` | — | `{ token }` in the body, never the URL. 30 an hour per IP (with accept). | `{ institution: { slug, name, cityName }, email, expiresAt }` | 400 INVITATION_INVALID (unknown, expired, used or revoked), 429 |
| POST | `/worker-invitations/accept` | S✓ | `{ token }`. The signed-in account's e-mail must be the invited address. | `{ institution: { slug, name } }` | 400 INVITATION_INVALID, 403 INVITATION_EMAIL_MISMATCH / EMAIL_NOT_VERIFIED, 409 ALREADY_MEMBER, 429 |
| GET | `/reports/:reportId/work-tasks` | Staff of an institution of the report's city | — | `{ tasks: WorkTask[] (the caller's institutions only, newest 20), workers (active workers of the assigned institution, for its staff), canCreate }` | 403, 404 |
| POST | `/reports/:reportId/work-tasks` | Staff of the assigned institution | `{ workerMembershipId, instructions (3–1000), dueAt?, expectedStatus, startWork? }`. `startWork` also moves the report to IN_PROGRESS when the lifecycle allows it. Notifies the worker. | `201`, `WorkTask` | 403, 404, 409 REPORT_STATUS_CONFLICT / REPORT_NOT_READY_FOR_WORK / WORK_TASK_ALREADY_ACTIVE, 422 VALIDATION_FAILED (worker not in the crew, due time in the past) |
| GET | `/workspace/work-tasks?city=&state=` | Staff | `state` defaults to the active ones. The caller's institutions only, `SUBMITTED` first, then by due time; at most 100. | `WorkTask[]` | 403, 404 (city) |
| POST | `/work-tasks/:taskId/approve` | Staff of the task's institution | `{ expectedStatus, resolutionNote }`. Resolves the report through the lifecycle; the task's photos become the „Riješeno" entry's evidence. Notifies the worker. | `WorkTask` | 404 (also for other institutions), 409 WORK_TASK_STATE_CONFLICT (not SUBMITTED) / REPORT_STATUS_CONFLICT |
| POST | `/work-tasks/:taskId/return` | Staff of the task's institution | `{ note (3–1000) }`. Notifies the worker. | `WorkTask` | 404, 409 WORK_TASK_STATE_CONFLICT, 422 |
| POST | `/work-tasks/:taskId/cancel` | Staff of the task's institution | `{ note? }` (seen by staff only). Notifies the worker; the photos are released to the purge. | `WorkTask` | 404, 409 (no longer active) |
| GET | `/users/me/work-tasks` | Worker | — | `{ active: MyWorkTask[] (RETURNED, OPEN, SUBMITTED; then by due time), recent: MyWorkTask[] (approved or cancelled in the last 30 days, at most 20) }` | 403 (not a worker) |
| GET | `/users/me/work-tasks/:taskId` | Worker | Own task only. | `MyWorkTask` | 404 |
| POST | `/users/me/work-tasks/:taskId/submit` | Worker | `{ imageIds (1–3 own pending RESOLUTION uploads), note? }` from OPEN or RETURNED. A re-submission may keep photos of the previous one; photos left out are released. Notifies the officer who gave the task and the last reviewer (or the institution's staff when neither is staff any more). | `MyWorkTask` | 404, 409 WORK_TASK_STATE_CONFLICT, 422 PENDING_IMAGE_INVALID |

`WorkTask` (staff): `id`, `state`, `instructions`, `dueAt`, `createdAt`, `submittedAt`, `completionNote`, `photos`, `reviewedAt`, `reviewNote`, `cancelledAt`, `cancelReason`, `simulated`, `report` (`id`, `number`, `title`, `status`), `institution`, `worker` (`membershipId`, `displayName`, `active`), `createdBy`, `reviewedBy`, `cancelNote`, `permissions` (`canReview`, `canCancel`). `MyWorkTask` (the worker) has the same task fields, the review note included, but no staff names, cancel note or permissions; it adds the institution, the report's public details (number, title, description, category, address, location note, coordinates and its visible photos) and `canSubmit`.

Notifications: `WORK_TASK_ASSIGNED`, `WORK_TASK_SUBMITTED`, `WORK_TASK_RETURNED`, `WORK_TASK_APPROVED`, `WORK_TASK_CANCELLED`, with `data.taskId` and `data.audience`. Their `href` is `/zadaci/:taskId` for the worker and `/radni-prostor/radnici?prijava=<number>` for staff.

### 5.20 City leadership (built in Phase 14.5)

The read-only city overview for city and municipal leadership (ARCHITECTURE ADR 027, §10.3), and since Phase 15.2 the staff's „Uvid" tab (§10.6). Every number is a DB query.

| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/leadership/cities/:citySlug/overview` | `LEADERSHIP` or staff in the city, or Super Admin (any city); route level `overview` | `range=7d\|30d\|90d\|365d` (default 30d); `unit=<uuid>`, a municipality of the city; `scope=city`, the whole city. Without `unit` and `scope`, a leader whose leadership in the city is all municipal opens on their municipality (its jurisdiction's MUNICIPALITY unit); without leadership in the city, staff whose institutions there are all municipal services do the same (Phase 15.2); everyone else opens on the whole city | `LeadershipOverview`: `city`, `period`, `timezone`, `unit` (or null), `units` (the city's municipalities), `kpis` (`open`, `overdue`, `unassigned` now; `created`, `resolved`, `medianFirstResponseHours`, `medianResolutionHours` (`{ value, n }`), `reopenRate` (`{ value, resolutions, reopened }`) and `satisfaction` (`{ value, confirmed, answers }`) in the period; values null below `KPI_MIN_N`), `institutions` (every active institution of the city, by name: `open`, `overdue`, `resolved`, `medianResolutionHours`), `areas` (the top-level areas, or the chosen municipality's own areas, plus one row without an area: `created`, `open`), `categories` (top 8 by reports created), `trend` (`interval`, `points`), `endorsedInitiatives` (newest six, whole city). `private, no-store` | 400, 401, 403 (neither leadership nor staff in the city; workers never), 404 (city, or a unit that is not a municipality of the city) |

Leadership is granted through `POST /institutions/:slug/members` with `role: "LEADERSHIP"` (Super Admin; 422 `LEADERSHIP_NOT_ALLOWED` outside a city administration, municipality or district government; 400 with a department). Sessions list it apart, as `leadershipMemberships`, and follow the standard (not the privileged) session policy.


### 5.21 Web Push (built in Phase 14.6)

The person's own push settings and devices (ARCHITECTURE ADR 028, §11.6). Every route needs a session and acts only on the caller's own rows. Push is off while the server has no VAPID keys: `config` says so, subscribing answers 404, and the settings page leaves the section out.

| Method | Path | Auth | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/push/config` | S | — | `{ enabled, publicKey }`: the VAPID public key (base64url), PushManager's `applicationServerKey` | 401 |
| GET | `/push/settings` | S | `endpointHash=<64 hex>`, the SHA-256 of this browser's endpoint, so the endpoint never travels in a URL | `PushSettings { preferences, devices, thisDevice, available }`; `thisDevice` is null without a hash. `Cache-Control: private, no-store` | 400, 401 |
| PUT | `/push/preferences` | S | `{ reports, work, air, announcements }`, all four, for all the person's devices | `PushSettings` | 400, 401 |
| POST | `/push/subscriptions` | S, 30 an hour | `{ endpoint, expirationTime?, keys: { p256dh, auth } }`, as `PushSubscription.toJSON()` gives it | 201 `PushSettings` | 400, 401, 404 (push off), 422 `PUSH_ENDPOINT_NOT_ALLOWED`, 422 `PUSH_KEYS_INVALID`, 429 |
| DELETE | `/push/subscriptions` | S | `{ endpoint }` | 204, also when it was not there | 400, 401 |
| POST | `/push/test` | S, 10 an hour | `{ endpoint }` | `{ result: "sent" \| "gone" \| "failed" }`. `gone`: the push service no longer knows the browser, so the row is deleted | 400, 401, 404 (not the caller's device, or push off), 429 |

- The endpoint must be on the push-service allowlist (`SECURITY.md` §15). `p256dh` must be an uncompressed P-256 point and `auth` 16 octets.
- A browser belongs to the last person who subscribed with it: subscribing again moves the row to the caller and to the current session. At most 10 devices per person; the oldest goes.
- `available` lists the kinds this person can get: `work` with a staff or field-worker membership, `air` while air quality is on (`/meta` `airQuality`).
- What the service worker receives (encrypted, RFC 8291): `{ title, body, path, tag }`, where `path` is a path in the app and `tag` groups messages about one report or task.
---

## 6. Key DTOs

Defined as zod schemas in `packages/shared/src/schemas/*`. TypeScript types are inferred with `z.infer`.

### 6.1 `ReportCard`

```ts
{
  id: string; number: number; ref: string;            // "SA-10042"
  title: string;
  city: { slug: string; name: string };
  category: { id: string; slug: string; name: string; iconKey: string; group: CategoryGroup };
  status: ReportStatus; statusChangedAt: string;
  severity: ReportSeverity;                            // UNASSESSED shown as nothing
  location: { lat: number; lng: number; addressText: string | null; adminUnit: { id: string; name: string } | null };
  coverImage: ImageRef | null; imageCount: number;
  support: { up: number; down: number; net: number }; myVote: 1 | -1 | null;
  commentCount: number; followerCount: number;
  isSaved: boolean | null; isFollowing: boolean | null; // null for guests
  author: { kind: "user"; id: string; displayName: string; avatarUrl: string | null }
        | { kind: "anonymous" } | { kind: "former_user" };
  assignment: { institution: InstitutionRef; department: { name: string } | null } | null;
  createdAt: string; resolvedAt: string | null;
  distanceMeters?: number;                              // nearby sort only
}
type ImageRef = { id: string; urls: Partial<Record<400 | 800 | 1600, string>>; width: number; height: number;
                  placeholder: string; alt: string };
type InstitutionRef = { slug: string; name: string; logoUrl: string | null; verification: InstitutionVerification };
```

### 6.2 `ReportDetail`

`ReportCard` plus:

```ts
{
  description: string; locationNote: string | null; images: (ImageRef & { kind: ImageKind })[];
  estimatedResolutionAt: string | null;
  duplicateOf: { id: string; number: number; title: string } | null; duplicateCount: number;
  resolutionFeedback: { confirmed: number; notResolved: number } | null;
  priority?: { score: number; band: string; agePoints: number; supportPoints: number }; // staff only
  editedAt: string | null; isDemo: boolean;
  permissions: { canEdit: boolean; canDelete: boolean; canAddImages: boolean; canVote: boolean;
                 canComment: boolean; canFlag: boolean; canGiveFeedback: boolean; canManage: boolean };
}
```

`permissions` is computed by the same policy functions the server enforces, so the UI never shows an action that will fail. The UI still handles a 403 gracefully.

### 6.3 `MapPoint`

```ts
{ id: string; number: number; lat: number; lng: number; status: ReportStatus;
  categoryId: string; net: number; title: string /* ≤ 80 chars, for aria-label */ }
```

≈ 150 bytes per point, so 2,000 points ≈ 300 kB raw, ≈ 60 kB gzip. Details load on selection.

### 6.4 `Comment`

```ts
{ id: string; body: string | null /* null when deleted */; state: ContentState;
  author: ReportCard["author"]; isOfficial: boolean;
  institution: InstitutionRef | null; officerName: string | null /* only if showNamePublicly */;
  parentId: string | null; replies?: Comment[]; replyCount: number;
  createdAt: string; editedAt: string | null;
  permissions: { canEdit: boolean; canDelete: boolean; canReply: boolean; canFlag: boolean } }
```

### 6.5 `StatusHistoryEntry`

```ts
{ id: string; fromStatus: ReportStatus | null; toStatus: ReportStatus; reason: string | null;
  isPublic: boolean; createdAt: string;
  actor: { kind: "citizen" } | { kind: "institution"; institution: InstitutionRef; officerName: string | null }
       | { kind: "system" };
  evidence: ImageRef[]; triggeredByFeedback: boolean }
```

### 6.6 `Notification`

```ts
{ id: string; type: NotificationType; createdAt: string; readAt: string | null;
  report: { id: string; number: number; title: string } | null;
  data: Record<string, string | number | null>; href: string /* relative app URL */ }
```

### 6.7 `AnalyticsSummary`

```ts
{ period: { from: string; to: string; preset: string }; timezone: string; methodologyVersion: string;
  kpis: {
    totalReported:   { value: number; previous: number | null; deltaPct: number | null };
    active:          { value: number };
    inProgress:      { value: number };
    resolvedInPeriod:{ value: number; previous: number | null; deltaPct: number | null };
    resolutionRate:  { value: number | null; resolved: number; valid: number; rejected: number; duplicate: number };
    avgResolutionHours:    { value: number | null; n: number };
    medianResolutionHours: { value: number | null; n: number };
  };
  sufficiency: { cohortSize: number; sufficient: boolean } }
```

### 6.8 `Recognition` (Phase 12.3)

```ts
{ key: "FIRST_STEP" | "RESOLVED_WITH_YOU" | "RELIABLE_SOURCE" | "VERIFIER" | "ORGANIZER";  // display order
  level: 1 | 5 | 20 | null }   // only RESOLVED_WITH_YOU has a level: the highest one reached
```

Only what was earned is listed, never the counts behind it. Rules: ARCHITECTURE §10.4, `packages/shared/recognitions.ts`.

---

## 7. Lifecycle API rules

- `PATCH /reports/:id/status` validates in this order: authentication → CSRF → policy (staff of the report's city) → `expectedStatus` equals the current status (else `409 REPORT_STATUS_CONFLICT`) → transition allowed by `packages/shared/lifecycle.ts` (else `409 REPORT_INVALID_TRANSITION` with the allowed targets) → required fields (`REASON_REQUIRED`, duplicate target, resolution note) → evidence images are PENDING and uploaded by the actor (`PENDING_IMAGE_INVALID`).
- The response includes the updated `ReportDetail` and the new history entry, so the UI can render the timeline without refetching.
- Notification fan-out and analytics invalidation happen inside or right after the transaction (`DATABASE_DESIGN.md` §8).
- Citizens calling the endpoint get `403 FORBIDDEN`. Staff of another city get `404 NOT_FOUND` for staff-only reads and `403` for mutations on public reports (the report is public, so its existence is not secret).

---

## 8. Upload contract

1. The client compresses on device (≤ 2048 px long edge, WebP or JPEG, EXIF dropped by re-encode) and uploads each photo as soon as it is selected (`XMLHttpRequest` for progress events).
2. The server enforces the limits (10 MB, one file, MIME allow-list), **decodes with sharp** (actual format check, `limitInputPixels` 40 MP), auto-orients, strips all metadata, writes the 400/800/1600 px WebP variants plus a placeholder, and stores the PENDING row with `expiresAt = now + 24 h`.
3. The client sends `imageIds` with `POST /reports` (or with the status change, for evidence). The server attaches only PENDING images uploaded by the same user that have not expired.
4. Orphans are purged hourly. Details and threats: `SECURITY.md` §7.

---

## 9. OpenAPI generation

- Each route is declared once:

```ts
defineRoute({
  method: "patch", path: "/reports/{reportId}/status",
  summary: "Change report status", tags: ["Lifecycle"],
  auth: "staff", rateLimit: "staffWrite",
  request: { params: ReportIdParams, body: ChangeStatusBody },
  responses: { 200: ChangeStatusResponse, 403: Problem, 404: Problem, 409: Problem, 422: Problem },
  handler: lifecycleController.changeStatus,
});
```

- `defineRoute` wires the Express route, the validation middleware and the auth guard, and registers the operation in `@asteasolutions/zod-to-openapi`'s registry. `npm run openapi` writes `apps/api/openapi.json`. CI fails if the committed file differs from the generated one, which keeps contract changes visible in PRs.
- Swagger UI at `/api/docs`, enabled by `OPENAPI_DOCS_ENABLED` (true in dev and staging, false in production unless deliberately enabled).

---

## 10. Contract testing

- Every endpoint has integration tests for the happy path, validation (400), authentication (401), authorization (403/404 per the matrix in §4.1) and the main business errors (`TESTING.md` §4).
- The authorization matrix is **table-driven**: one data table generates `role × endpoint` cases and asserts the status code. Adding an endpoint without adding it to the table fails a completeness test that compares the router registry with the table.
- Response bodies are parsed with the same zod response schemas in tests. Extra or missing fields fail, which guards against leaking internal fields.
