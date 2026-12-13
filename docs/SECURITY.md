# MojGrad.ba — Security & Privacy Design

Status: **approved** and built (written 2026-11-29, kept current with the code). Scope: API, web app, data, infrastructure, integrations. The controls below map to spec §28 and the OWASP Top 10.

---

## 1. Principles

1. **Deny by default.** Every route declares its auth requirement. A route without a declaration fails a startup assertion.
2. **Authorization lives in services, next to the data.** It is never only in the UI or in route wiring (spec §7: "sve autorizacijske provjere … na backendu").
3. **Least privilege** for users (roles, scopes), for the database (separate migrator and app roles) and for CI (read-only tokens by default).
4. **Defense in depth.** SameSite cookies + Origin checks + CSRF tokens. Validation at the edge plus DB constraints. Client-side and server-side image re-encoding.
5. **Fail closed for security, fail soft for features.** If authorization is uncertain, deny. If a non-essential integration (news, geocoder, breach check) fails, degrade that feature only.
6. **Privacy by design.** Collect the minimum, keep it for the shortest useful time, never log what we do not need.

---

## 2. Threat model

### 2.1 Assets

| Asset | Why it matters |
|---|---|
| Account credentials and sessions | Account takeover lets an attacker impersonate citizens or institutions |
| Staff and admin capabilities | Lifecycle manipulation, fake official responses, role escalation |
| Personal data (e-mail, IP, sessions, reporter identity on anonymous reports) | Privacy harm, retaliation risk in small communities |
| Integrity of reports, votes and statistics | Public trust is the product |
| Audit trail | Accountability for official actions |
| Availability | Civic reporting should work when people need it |

### 2.2 Actors

Anonymous internet users; registered citizens (honest, spammers, vote manipulators); malicious insiders (rogue staff, compromised staff accounts); automated bots (credential stuffing, scraping, upload abuse); compromised third-party feeds.

### 2.3 Trust boundaries

```mermaid
flowchart LR
  B["Browser (untrusted)"] -->|TLS| C["Caddy (edge)"]
  C -->|"/api"| A["API (trusted code)"]
  A --> D[("PostgreSQL")]
  A --> S[("Object storage")]
  A -->|"outbound, SSRF-guarded"| N["News feeds (untrusted content)"]
  A -->|"outbound"| G["Geocoder (untrusted content)"]
  B -->|"tiles direct"| T["Tile server (third party)"]
```

All data that crosses into the API (request bodies, uploaded files, feed XML, geocoder JSON) is **untrusted input**. It is validated, normalised and treated as text.

### 2.4 Threats, controls and tests

| Threat (spec §28 / OWASP 2021) | Controls | Verified by |
|---|---|---|
| Broken access control, IDOR (A01) | Policy functions after resource load; city scoping derived from the **resource**, never the client; 404 for unknown or hidden resources; DTO whitelists | Table-driven authorization matrix tests; cross-city tests (T-AUTHZ-*) |
| Unauthorised access to other cities' data | `canManageReport` compares `report.cityId` with the actor's membership cities; workspace queries are always intersected with actor cities | T-AUTHZ-CITY-01…06 |
| SQL injection (A03) | Prisma parameterisation; raw SQL only via `$queryRaw` tagged templates; ESLint ban on `$queryRawUnsafe`/`$executeRawUnsafe`; sort and filter values from enums | Lint rule; injection payload tests on `q`, `sort`, filters |
| XSS (A03) | React escaping; plain-text user content; ESLint ban on `dangerouslySetInnerHTML`; safe linkify (http/https only); CSP `script-src 'self'`; feed HTML stripped server-side; SVG uploads refused | Component tests rendering `<script>`/`<img onerror>` payloads; CSP header test |
| CSRF | SameSite=Lax + Origin/Fetch-Metadata check + per-session synchronizer token (§4) | T-CSRF-01…07 |
| Brute force, credential stuffing (A07) | Layered rate limits (§3.5); generic errors; Argon2id cost | T-AUTH-THROTTLE-* |
| Session hijacking, fixation | HttpOnly/Secure/`__Host-` cookie, 256-bit token hashed at rest, rotation on login, revocation on privilege or password change, idle and absolute timeouts | T-SESSION-* |
| Mass assignment | Strict zod objects (unknown keys → 400); separate staff/citizen schemas; Prisma `data` built field by field | Tests sending `role`, `status`, `upvoteCount`, `authorId` |
| Malicious file uploads | Size limit; decode with sharp; format allow-list; pixel limit; re-encode; random keys; nosniff; no SVG (§7) | T-UPLOAD-01…08 |
| Spam | Verified e-mail for writes; per-action limits; duplicate-content check; link limits; flags; moderation | T-ABUSE-* |
| Resource exhaustion | Body size limits; pagination caps; bbox span cap; map point cap; query timeouts (`statement_timeout` 5 s for the app role); geocoder queue; upload concurrency per user | Load smoke (autocannon) on hot endpoints (P1) |
| Cryptographic failures (A02) | TLS everywhere, HSTS; Argon2id; SHA-256 for token-at-rest; `crypto.randomBytes`; DB TLS in production | Config tests; header tests |
| Security misconfiguration (A05) | Helmet; CSP; `x-powered-by` off; prod error masking; docs off in prod; env validation at boot | Startup tests; header snapshot test |
| Vulnerable components (A06) | Lockfile, `npm ci`, Renovate, `npm audit` gate, pinned majors (ARCHITECTURE §5) | CI |
| Integrity failures (A08) | CI pinned actions (SHA), no untrusted `pull_request_target`, signed images optional (P2) | Workflow lint |
| Logging failures (A09) | Structured logs, audit trail, auth event logging, alerts (§11) | Audit tests |
| SSRF (A10) | News fetcher: https only, DNS resolution checked against private ranges at connect time, redirect re-validation, size and time caps; only Super Admin can add sources. Web Push: the client sends the endpoint, so the API posts only to an exact list of push-service hosts over https:443, checked on subscription and again before each send, without following redirects (§15) | T-SSRF-01…04, T-PUSH-03, T-PUSH-04 |

---

## 3. Authentication

### 3.1 Passwords

- Length 10–128 characters. No composition rules (NIST SP 800-63B style). Paste and password managers allowed (WCAG 3.3.8).
- Rejected: passwords on a bundled common-password list (licence-checked list, added in Phase 2), and passwords containing the e-mail local part or the display name.
- P1 option: Have I Been Pwned range API (k-anonymity, sends only 5 SHA-1 hex chars), 1.5 s timeout, **fails open** with a log entry.
- Strength feedback in the UI uses length plus the list check. No heavy client-side estimator libraries.

### 3.2 Hashing

- **Argon2id** via `argon2`: `memoryCost = 19456` KiB (19 MiB), `timeCost = 2`, `parallelism = 1`, 16-byte salt, 32-byte hash. This is the OWASP Password Storage Cheat Sheet baseline. Parameters are configurable and stored in the PHC string.
- On successful login, `argon2.needsRehash()` upgrades hashes when parameters increase.
- Unknown e-mail: verify against a constant dummy hash so response timing does not reveal account existence.
- Login concurrency is bounded by the rate limits plus a small semaphore (max 8 concurrent hash operations per process) so memory stays predictable.

### 3.3 Sessions

| Property | Value |
|---|---|
| Token | 32 random bytes (`crypto.randomBytes`), base64url in the cookie; SHA-256 hex stored in `sessions.token_hash` |
| Cookie | `__Host-mg_session`; `HttpOnly; Secure; SameSite=Lax; Path=/`. Persistent (`Max-Age`) only with "Zapamti me". |
| Citizen timeouts | Remember-me: idle 14 days, absolute 30 days. Without: idle 12 h, absolute 7 days (browser-session cookie). |
| Privileged timeouts (staff, moderator, admin) | Idle **4 h**, absolute **12 h**. Remember-me not offered. Field workers (`WORKER` memberships, ADR 026) and city leadership (`LEADERSHIP`, ADR 027) hold no staff authority, so they get the citizen timeouts. |
| Sliding | `last_seen_at` / `idle_expires_at` refreshed at most every 5 min |
| Rotation | New session on login (the old one, if presented, is revoked). Membership or role change revokes **all** of the target's sessions (except a worker membership accepted or removed in the field-work flow, which changes no authority or timeout: §5.2, ADR 026). Password change revokes all others. Reset revokes all. |
| Limits | ≤ 10 active sessions per user (the oldest is revoked) |
| Visibility | `/postavke → Sigurnost`: list sessions (device summary, created, last active), revoke one or all others |
| Step-up (P1) | Super-admin role changes and institution verification require a password re-entry within the last 10 min (`sessions.reauthenticated_at`) |
| MFA (P2) | TOTP for staff and admins |

```mermaid
sequenceDiagram
  participant B as Browser (SPA)
  participant A as API
  participant D as DB
  B->>A: POST /auth/login {email, password} (Origin)
  A->>A: originGuard, rate-limit (ip+email)
  A->>D: find user by email
  A->>A: argon2.verify (dummy hash if not found)
  alt valid
    A->>D: revoke presented session (if any); insert session {token_hash, csrf_token, timeouts}
    A-->>B: 200 {user, capabilities, csrfToken} + Set-Cookie __Host-mg_session
  else invalid
    A->>A: record failure (ip+email, ip)
    A-->>B: 401 INVALID_CREDENTIALS (generic)
  end
  B->>A: PATCH /reports/:id (Cookie, X-CSRF-Token, Origin)
  A->>D: session by sha256(token): not revoked, not expired
  A->>A: verify Origin + CSRF token, load actor, authorize
  A-->>B: 200
```

### 3.4 E-mail verification and reset

| Token | Lifetime | Storage | Notes |
|---|---|---|---|
| Verification | 24 h | SHA-256 in `auth_tokens` | Resend limited to 3/h |
| Password reset | 30 min, single use | SHA-256 in `auth_tokens` | A new request invalidates older ones. Success revokes all sessions and sends a "lozinka promijenjena" notice. |

The reset page reads the token from the URL, immediately removes it with `history.replaceState`, and sends no third-party requests. Referrer-Policy `strict-origin-when-cross-origin` keeps paths and queries from leaking.

When mail is configured, **unverified accounts can browse, follow and save but not write.** Creating reports, voting, commenting, flagging, resolution feedback and initiatives require a verified e-mail (`S✓` in `API_DESIGN.md`). This raises the cost of sock-puppet vote manipulation.

### 3.5 Brute-force and credential stuffing

| Limiter (rate-limiter-flexible, Postgres store in schema `ratelimit`) | Rule |
|---|---|
| Consecutive failures per `(ip, email)` | 5 → block 1 min; 10 → 15 min; 20 → 1 h (escalation window 24 h); reset on success |
| Failures per IP | 50 / h → block 1 h |
| Failures per e-mail (any IP) | 100 / day → slow down (1 attempt / 30 s) and send a security notice e-mail to the account owner |
| Login attempts per IP (all outcomes) | 30 / min |

Responses during a block: `429 LOGIN_THROTTLED` with `Retry-After`. **No hard account lockout**, which would let attackers lock out victims.

### 3.6 Account enumeration

- Login: one generic error for an unknown e-mail or a wrong password. Timing equalised (§3.2).
- Forgot password: always `202`.
- Registration with mail on: always `202 "Provjeri e-mail"`. An existing address receives "već imate nalog — prijavite se ili resetujte lozinku" instead of a verification mail. With mail off (dev without Mailpit only): explicit `409`, rate-limited to 5/h per IP.

### 3.7 Sign in with Google (owner decision 2026-12-05)

OpenID Connect authorization-code flow with PKCE, next to e-mail and password (both stay). Code: `apps/api/src/modules/auth/google-oidc.ts` and the Google methods of `auth.service.ts`. Off unless `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set; `/meta` tells the web app whether to show „Nastavi s Google-om".

- **Start** (`GET /auth/google/start`): random `state`, PKCE `code_verifier` (S256 challenge) and `nonce`, kept in an httpOnly, SameSite=Lax cookie scoped to `/api/v1/auth/google` for 10 minutes. `next` is kept only if it is a same-site path.
- **Callback** (`GET /auth/google/callback`): the handshake cookie is cleared at once; `state` must match it (constant-time). The code is exchanged at Google's token endpoint (10 s timeout). The ID token comes straight from that endpoint over TLS, so per OIDC Core 3.1.3.7 step 6 the TLS server check stands in for the signature; `iss`, `aud`, `exp`, `nonce`, `sub` and `email_verified` are checked (no JWT library, no new dependency). Production refuses a non-https token URL. Rate-limited with the sign-in attempts per IP. Every failure becomes a redirect to the sign-in page with a reason (`?greska=…`); details go to the log as a reason and an HTTP status or network code, never tokens.
- **Accounts:** a known Google subject signs in. Otherwise the e-mail Google verified links to an existing account (one account per e-mail, the owner's choice; the password keeps working; `user.identity_linked` is audited). Otherwise a new person picks a nickname first: the verified profile waits server-side in `oauth_signups` (hashed random token in an httpOnly cookie, 15 minutes, single use), and `POST /auth/google/signup` creates the account with the chosen name, terms acceptance, `email_verified_at = now` and **no password**. Suspended accounts are refused.
- **Data kept:** `user_identities` holds only the provider, the stable subject and the e-mail. The Google name is used only to suggest the nickname („Amra K."), which the user confirms or edits; no photo, no tokens are stored.
- **Accounts without a password:** sign-in with a password fails with the generic error (same timing); the password form in Settings is replaced by a note (a password can be set through „Zaboravljena lozinka", which proves the e-mail); account deletion needs only the typed confirmation and removes the linked identities; Super Admin step-ups that ask for a password are refused.
- **Tests:** a local fake Google stands in for both endpoints (`apps/api/test/helpers/fake-google.ts`, `e2e/support/fake-google.mjs`), so no test reaches Google (T-OAUTH-01..11, T-OAUTH-E2E-01/02).

### 3.8 Worker accounts made by an institution (Phase 15.3, ADR 030)

An institution's admin may make a field worker's account instead of inviting them (Q25). The admin then knows a password for someone else's account for a while, so the design keeps that window short and narrow.

- **The temporary password** is twelve characters from `abcdefghjkmnpqrstuvwxyz23456789` (no look-alikes) drawn with `crypto.randomInt`, in groups of four (about 59 bits). It is hashed with Argon2id like any password. It appears once, in the `201` answer (`Cache-Control: private, no-store`): never in a URL, a log line, the audit metadata, an e-mail or the query cache (the web app keeps it in the dialog's state only). It works for 7 days (`users.temporary_password_expires_at`).
- **Nothing but the first step.** While `users.must_change_password` is set, the auth guard answers every route `403 PASSWORD_CHANGE_REQUIRED` after the suspension check, except the routes marked `beforeFirstPassword` (only `POST /auth/first-password`); the session and logout routes are public. The authorization matrix probes every route with such an account (the `firstSignIn` archetype).
- **The first password** follows the normal policy and must differ from the temporary one. It is set with the terms in one statement guarded by `must_change_password = true`, so two tabs cannot both win; the account's other sessions end. The admin never accepts the terms for the worker: they stay null until this step (`users_terms_ck`).
- **Expiry and sign-in.** After 7 days the sign-in answers `403 TEMPORARY_PASSWORD_EXPIRED`, and only after the password was verified, so the code tells nothing to someone who does not know it (an unknown password still gets the generic `401`). The admin can give a new temporary password while the worker has not chosen one; it ends the account's sessions. Once the worker has chosen a password, nobody but the worker changes it („Zaboravljena lozinka" proves the e-mail).
- **No password reset by e-mail** is sent to an account still at its first sign-in (the address was typed by the admin and is not verified). `/forgot-password` still answers `202`.
- **No takeover.** An address that already has an account is refused (`409 EMAIL_TAKEN`); the admin invites that person instead (ADR 026), and only the person can accept. `EMAIL_TAKEN` tells the admin that an address has an account; making accounts is limited to admins, 30 a day each (with invitations), and audited.
- **Removal.** Removing the worker ends the membership as before; an account this institution made that never got past its first sign-in is anonymised with it (as in account deletion), so no unused account with a known password stays behind.
- **Tests:** T-WACC-01..09, T-WACC-E2E-01, and the `firstSignIn` rows of the authorization matrix.

---

## 4. CSRF and CORS

- **Deployment is same-origin** (ARCHITECTURE ADR-002), so CORS is **disabled**: no `Access-Control-Allow-Origin` is ever sent. If a split-origin deployment is ever needed, an explicit allow-list via `cors` with `credentials: true` and exact origins only, never `*`.
- **Origin guard** on every unsafe method (POST/PUT/PATCH/DELETE): `Origin` must equal `APP_ORIGIN`. If `Origin` is absent, `Sec-Fetch-Site` must be `same-origin`. If neither is present, reject with `403 ORIGIN_NOT_ALLOWED` and the detail „Zahtjev nije poslan sa adrese aplikacije (`APP_ORIGIN`). Otvori MojGrad.ba preko te adrese i pokušaj ponovo.", so a person who opened the app under another address knows what to do. This also covers login CSRF. The check never looks at the e-mail address: any provider or organisation domain signs in the same way (T-CSRF-06).
- **Development only** (`NODE_ENV=development`, ADR 023): an `Origin` on the local machine or a private network also passes (`localhost`, `*.localhost`, `[::1]`, `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`; IP literals only, no DNS names), so the dev server works through `127.0.0.1` or a LAN address when testing on a phone. Test and production configurations keep the exact match; never run a hosted deployment with `NODE_ENV=development`. Google sign-in still needs `http://localhost:5173` in development, because Google accepts no raw IP addresses in redirect URIs (§3.7).
- **Synchronizer token** for authenticated unsafe requests: a random 32-byte token per session, returned in `/auth/session` and login responses, and sent as `X-CSRF-Token`. Compared with `crypto.timingSafeEqual`. Rotated with the session. It is stored raw (not hashed) in `sessions.csrf_token` so a reloaded tab can fetch it again from `/auth/session`; this is safe because the token is worthless without the HttpOnly session cookie, and the session token itself is stored only as a SHA-256 hash. (Changed during Phase 2; the first design hashed it, which made reloads impossible without rotating the token for every tab.)
- **SameSite=Lax** cookies. GET endpoints never change state (enforced in review and tests).
- The CSRF token never lives in `localStorage`. It is held in memory and refetched on boot.

---

## 5. Authorization

### 5.1 Model

- **RBAC:** `User.role ∈ {CITIZEN, MODERATOR, SUPER_ADMIN}`.
- **Scoped capabilities (ABAC):** active `InstitutionMembership` rows give `OFFICER` or `INSTITUTION_ADMIN` on an institution, which implies staff scope over `institution.cityId`.
- **Field workers (Phase 14.4, ADR 026):** a `WORKER` membership gives **no** staff scope. The actor keeps worker memberships in their own list (`workerMemberships`), so `memberships`, `staffCityIds` and every staff check ignore them. A worker reads and completes only their own tasks, and only while the membership is active.
- **City leadership (Phase 14.5, ADR 027):** a `LEADERSHIP` membership gives **no** staff scope either; the actor keeps it in `leadershipMemberships`. It adds one read: `leadershipPolicy.viewCity`, the city overview of a city where the actor holds it (a Super Admin: any city). Since Phase 15.2 the city's staff read it too, as „Uvid“ (route level `overview`); field workers never. The overview is aggregate numbers only (no report content, no names), `Cache-Control: private, no-store`. A staff member's area (Phase 15.2, ARCHITECTURE §10.6) only narrows what the workspace shows: it is derived on the server from the actor's own memberships and never widens staff scope beyond their cities. Only the session classifier and `auth.service` read membership roles; both list the staff roles explicitly (`STAFF_MEMBERSHIP_ROLES`), so a new role never becomes staff by default.
- **Institution accounts (Phase 15.1, ADR 029):** an account with any active membership (staff, worker or leadership) speaks for an institution, so it takes no part as a citizen: `citizenRefusal` (`core/auth/policies.ts`) refuses reports, votes, citizen comments, resolution feedback, flags and initiative actions with 403 `INSTITUTION_ACCOUNT`, in the services, before any write. It keeps a municipality from voting up its own reports or posting as a citizen. Official answers have their own policy (`reportPolicy.answerOfficially`: staff of the report's city).
- **Ownership:** author or uploader checks for edits, deletes and attachments.
- **State conditions:** e.g. edit only while SUBMITTED, vote only on non-terminal statuses, feedback only on RESOLVED within 30 days.

### 5.2 Policy engine

```ts
// core/auth/policies.ts  (pure, exhaustively unit-tested)
export const policies = {
  report: {
    read:        (a, r) => r.contentState === "VISIBLE" || isAuthor(a, r) || isStaffOf(a, r.cityId) || isModerator(a),
    edit:        (a, r) => isAuthor(a, r) && r.status === "SUBMITTED" && r.contentState === "VISIBLE",
    vote:        (a, r) => isVerified(a) && !isAuthor(a, r) && !TERMINAL.has(r.status) && r.contentState === "VISIBLE",
    manage:      (a, r) => isStaffOf(a, r.cityId),
    officialComment: (a, r, institutionId) => hasMembership(a, institutionId) && institutionCity(institutionId) === r.cityId,
  },
  institution: {
    editProfile: (a, i) => isSuperAdmin(a) || hasMembership(a, i.id, "INSTITUTION_ADMIN"),
    manageMembers: (a, i) => isSuperAdmin(a) /* P1: || hasMembership(a, i.id, "INSTITUTION_ADMIN") */,
  },
  admin: { any: (a) => isSuperAdmin(a) },
  moderation: { act: (a) => isModerator(a) || isSuperAdmin(a) },
} as const;
```

- Services load the resource with the minimal fields the policy needs, call the policy, and throw `ForbiddenError` or `NotFoundError`.
- `ReportDetail.permissions` is computed by the **same functions**, so UI affordances never drift from enforcement.
- **IDOR defence:** every `:id` lookup is followed by a policy check. Collection endpoints apply scoping in the query itself (`WHERE city_id = ANY(actor.staffCityIds)`), never post-filtered in memory.
- Staff mutations derive `cityId` from the report row, not from request input.
- Role and membership changes: Super Admin only (P0). Never self-service. Cannot change one's own role. The last Super Admin cannot be demoted (checked under a row lock).
- **The one exception (ADR 026):** an `INSTITUTION_ADMIN` may also grant the `WORKER` role of their own institution, by an e-mail invitation that the invitee accepts with a signed-in account whose verified e-mail is the invited address. The admin's own role still comes only from a Super Admin. Admins and Super Admins can revoke workers; revoking cancels the worker's active tasks. Access ends with the next request, because the actor is rebuilt from the active memberships on every request. A worker membership changes neither authority nor session timeouts, so accepting or losing one through the invitation flow keeps the person's sessions; a grant or revocation by a Super Admin in `/admin` revokes them, as for every membership.
- LEADERSHIP is granted only by a Super Admin, and only in a city administration, municipality or district government (`LEADERSHIP_INSTITUTION_TYPES`; 422 otherwise). An institution admin cannot grant it.
- `workPolicy` (field work): `view` (the institution's staff see its workers and tasks), `manageWorkers` (its admins invite and revoke), `manageTasks` (staff of the institution the report is assigned to give, review and cancel tasks), `workOn` (the task's own worker, while still a worker of that institution). Task lookups load the row first and answer 404 to anyone the policy refuses, so task ids cannot be probed.

### 5.3 Response shaping

DTO mappers whitelist fields. Public DTOs never contain e-mail, IP, session data, `client_submission_id`, internal notes, `hidden_by`, or the identity behind anonymous reports. Staff DTOs add operational fields (severity components, internal notes, assignment notes). Response zod schemas are asserted in tests (`API_DESIGN.md` §10).

---

## 6. Input validation and output encoding

- **Validation:** zod at the edge (params, query, body, strict objects, max lengths). Business rules in services. Constraints in the DB as the last line.
- **Normalisation of user text:** Unicode NFC, trim, strip control characters except `\n`, collapse more than 2 consecutive blank lines, remove zero-width and bidirectional override characters (anti-spoofing).
- **Display names:** 2–40 chars. A reserved-terms list (normalised, case- and diacritic-insensitive) blocks impersonation: `admin`, `moderator`, `mojgrad`, `službeno`, `gradska uprava`, `općina`/`opština`, `vlada`, `policija`, `institucija`, … Official identity comes only from institution badges.
- **Rendering:** user content is plain text. Newlines become `<br>` via React text nodes. URLs are linkified only for `http(s)`, with `rel="nofollow ugc noopener noreferrer" target="_blank"`. Display caps limit links per comment. No Markdown or HTML input in MVP.
- **Feeds and geocoder output:** decode entities, strip all tags to text server-side, enforce length limits. URLs must be `http(s)`. Nothing from a feed is ever rendered as HTML.
- **Lint:** forbid `dangerouslySetInnerHTML`, `eval`, `new Function`, `$queryRawUnsafe`, `$executeRawUnsafe`.

---

## 7. File upload security

| Step | Control |
|---|---|
| Transport | `multer` memory storage, `limits: { fileSize: 10 MB, files: 1, fields: 5, parts: 6 }`. Only on `/uploads/images`. |
| Rate | 40 uploads/h per user; max 3 concurrent uploads per user |
| Type check | Declared MIME in the allow-list (`image/jpeg`, `image/png`, `image/webp`, `image/avif`), **and** `sharp(buffer).metadata().format` ∈ {jpeg, png, webp, heif-AVIF}. The decoded format wins. Mismatch or decode failure → `415 IMAGE_UNSUPPORTED_FORMAT`. |
| Decompression bombs | `sharp(buffer, { limitInputPixels: 40_000_000, failOn: "error" })`. Min dimension 200 px. |
| Re-encode | `.rotate()` (apply EXIF orientation) → resize to 400/800/1600 px (no upscaling) → `.webp({ quality: 80 })`. **Metadata is not copied**: EXIF, GPS, XMP and ICC are stripped by default. Re-encoding also neutralises polyglot payloads. |
| Naming | Keys `reports/{yyyy}/{mm}/{uuidv7}/{width}.webp`. The original filename is never used or stored. |
| Serving | `Content-Type: image/webp`, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline`, immutable caching. Local dev serves from a dedicated directory via `express.static` with `dotfiles: "deny"`, index disabled. |
| SVG / HEIC | SVG refused (script vector). HEIC: the client converts in the browser where it can decode. Otherwise a friendly error (server-side HEVC decoding is not available in sharp's prebuilt binaries). |
| Privacy | Wizard guidance: "Izbjegavaj lica i registarske tablice". Flag reason `PRIVACY` gets priority moderation. Quarantine moves objects to a private prefix immediately. |
| Orphans | PENDING expires after 24 h and is purged hourly |

---

## 8. Rate limits and abuse prevention

Starting values. All are configurable and logged when they trigger.

| Action | Limit | Key |
|---|---|---|
| Any API request | 300 / min (hosted demo: 1200, `RATE_LIMIT_GLOBAL_PER_MINUTE`) | IP, in memory per process |
| Login | see §3.5 | IP, IP+e-mail, e-mail |
| Register | 5 / h | IP |
| Forgot password | 3 / h per e-mail; 10 / h per IP | e-mail, IP |
| Create report | 10 / day per user (verified), 30 / day per IP | user, IP |
| Upload image (report and initiative photos together) | 40 / h per user | user |
| Comment | 30 / h per user; 1 identical body per 24 h | user |
| Vote changes (also initiative support and sign-ups) | 120 / h per user | user |
| Create initiative | 5 / day per user (verified) | user |
| Initiative news post | 30 / day per user | user |
| Flags | 20 / day per user | user |
| Resolution feedback | 10 / day per user | user |
| Geocoder search / reverse | 20 / min per user or IP **and** a global 1 req/s provider queue | user/IP, global |
| CSV export | 10 / h per user | user |
| Worker invitations (Phase 14.4) | 30 / day per user | user |
| Worker invitation links: preview and accept | 30 / h per IP | IP |
| Push subscriptions (Phase 14.6) | 30 / h per user | user |
| Test push | 10 / h per user | user |

**Per-network limits.** The limits keyed by IP alone (login attempts and failures per IP, register, forgot password per IP, create report per IP) count everyone behind one address together: a school's Wi-Fi or a carrier's NAT. For an event such as a presentation, `RATE_LIMIT_IP_FACTOR` (1 to 50, default 1) multiplies exactly these limits; limits per account and per e-mail address never change (T-ABUSE-05, `OPERATIONS.md` §5). The IP is `req.ip`, which trusts `TRUST_PROXY` proxy hops: on Render 1, because Render's proxy appends the connecting address to `X-Forwarded-For` rather than replacing the header. A higher value than the real number of proxies would let clients choose their IP, so it is raised only after the check in `OPERATIONS.md` §4.

**Store.** Durable limits live in one Postgres table (`ratelimit.limits`). The API creates it once at startup, before any limiter uses it: when the limiters created it themselves, their simultaneous `CREATE TABLE IF NOT EXISTS` statements raced and crashed the process on a fresh or restored database (T-ABUSE-06).

Additional anti-abuse measures:

- New accounts (< 24 h old): links in comments are not linkified.
- Duplicate content: the same author with near-identical text (trigram similarity > 0.9) within 24 h returns 409 with a link to the existing report.
- **No automatic hiding from downvotes or flags.** Downvotes never remove a report (spec §12). Three or more open flags raise queue priority. Human moderators decide.
- Mass actions in the workspace (P2) require confirmation and are audited per item.

---

## 9. Security headers

**API and media responses (helmet, `/api` and `/media`):**

```
Content-Security-Policy: default-src 'none';frame-ancestors 'none'     (exactly this: helmet's useDefaults is off)
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Cross-Origin-Resource-Policy: same-origin
Cache-Control: private, no-store            (personalised responses)
(helmet's other default headers; x-powered-by disabled)
```

**Web app** (served by the API from `WEB_DIST_DIR` on the hosted demo, and by `vite preview` for the E2E suite and Lighthouse; one source: `packages/shared/src/web-security.ts`):

```
Content-Security-Policy:
  default-src 'self';
  script-src 'self';
  style-src 'self' 'unsafe-inline';          # runtime-injected styles (toasts, motion, Leaflet); nonces are a later hardening
  img-src 'self' data: blob: <tile host>;    # exactly the host of VITE_MAP_TILE_URL ({s} subdomains become *.)
  font-src 'self';
  connect-src 'self';
  worker-src 'self';
  manifest-src 'self';
  frame-ancestors 'none';
  base-uri 'self';
  form-action 'self';
  object-src 'none';
  upgrade-insecure-requests                  (https origins only)
Strict-Transport-Security: max-age=31536000; includeSubDomains   (https origins only; preload after a stable period)
Permissions-Policy: geolocation=(self), camera=(self), microphone=(), payment=(), usb=(), browsing-topics=()
Referrer-Policy: strict-origin-when-cross-origin
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Cache-Control: no-cache                      (index.html, sw.js, the manifest; /assets/* is public, max-age=31536000, immutable)
```

There is no inline script: Vite's modulepreload polyfill is off, the service worker registers from a module, and zod runs with `jitless: true` (no `new Function`). Paths with a file extension that do not exist answer 404 instead of the app shell, and dotfiles (`.vite/manifest.json`) are not served. Every Playwright test fails when the browser reports a CSP violation (`e2e/support/test.ts`), so the whole E2E suite runs under this policy. Swagger UI (development only) is served with its own relaxed CSP on `/api/docs`.

---

## 10. Secrets and configuration

- All secrets come from the environment and are validated at boot (an empty value counts as unset). `.env` is git-ignored. `.env.example` lists every variable with safe placeholders.
- Hosted demo: secrets are Render environment variables, entered in the dashboard (`sync: false` in `render.yaml`) and never baked into the image (`.dockerignore` keeps `.env*` out of the build context). Render generates `MOJGRAD_APP_PASSWORD`; nobody types or sees it in normal operation. The start script passes the owner's connection string and the passwords only to the prepare step: the API process gets the runtime role's URL and nothing else (the CI `docker` job checks the API's environment).
- `VITE_*` variables are **public** (embedded in the bundle). Never put secrets there. Tile keys must be domain-restricted.
- Secret scanning: GitHub secret scanning and push protection. The repository is on GitHub since 2026-12-06; whether both are switched on is visible only to the owner, in the repository's security settings, and has not been confirmed. `gitleaks` in CI is not set up.
- `WAQI_TOKEN` (Phase 14.2) is a personal key from aqicn.org: server-side only, never in `VITE_*` variables, responses or logs (the requests that carry it are not logged).
- `VAPID_PRIVATE_KEY` (Phase 14.6) signs every push: server-side only, never in `VITE_*` variables, responses or logs. `npm run push:keys` writes a new pair into `.env` and prints only the public key, which is public anyway (`GET /push/config`). The two keys are set together or not at all (checked at boot); production also requires an https: or mailto: `VAPID_SUBJECT` and refuses `PUSH_TEST_ENDPOINT_HOSTS`.
- Rotation runbook: `OPERATIONS.md` §8 (database owner, runtime role, Brevo, Google, WAQI, VAPID keys, demo password, and ending every session).

---

## 11. Logging, audit and monitoring

### 11.1 Application logs

- JSON via pino. Request bodies are **never** logged.
- Redaction paths: `req.headers.cookie`, `req.headers.authorization`, `req.headers["x-csrf-token"]`, `*.password`, `*.newPassword`, `*.currentPassword`, `*.token`, `*.email`, `res.headers["set-cookie"]`.
- Query strings: coordinates rounded to 2 decimals; `token` parameters dropped.
- Auth events: `auth.login.succeeded` (userId), `auth.login.failed` (SHA-256 of the normalised e-mail, IP), `auth.throttled`, `auth.password.reset`, all at `info`/`warn`.

### 11.2 Audit log

Append-only table (`DATABASE_DESIGN.md` §4.7): enforced by trigger and by the absence of UPDATE/DELETE grants. Written **in the same transaction** as the action. Readable only by Super Admin. No edit or delete API exists.

### 11.3 Audited actions (initial catalogue)

| Area | Actions |
|---|---|
| Auth / accounts | `user.registered`, `user.email_verified`, `user.password_changed`, `user.password_reset`, `user.first_password_set` (ADR 030), `user.deleted`, `user.suspended`, `user.unsuspended`, `user.role_changed`, `session.revoked_all` |
| Institutions | `institution.created`, `institution.updated`, `institution.verification_changed`, `membership.granted`, `membership.updated`, `membership.revoked`, `department.created/updated` |
| Reports | `report.created`, `report.edited`, `report.deleted_by_author`, `report.status_changed`, `report.triaged` (severity, category, unit, estimate), `report.assigned`, `report.unassigned`, `report.reopen_reviewed` |
| Comments | `comment.official_posted`, `comment.official_edited` |
| Moderation | `moderation.flag_resolved`, `moderation.content_hidden`, `moderation.content_restored`, `moderation.image_quarantined` |
| Field work (Phase 14.4) | `worker.invited`, `worker.invitation_revoked`, `worker.joined`, `worker.account_created` and `worker.temporary_password_reset` (Phase 15.3), `worker.revoked`, `work_task.created`, `work_task.submitted`, `work_task.returned`, `work_task.approved`, `work_task.cancelled` |
| Platform | `city.created/updated`, `admin_unit.created/updated`, `category.created/updated`, `news_source.created/updated/permission_changed`, `config.changed` |

### 11.4 Monitoring (minimum viable)

- Alerts (log-based or uptime monitor): readiness failing, error rate above 2% for 5 min, login throttling spikes, failed jobs, news sources failing for more than 24 h.
- Super Admin `/admin/sistem` dashboard: jobs, sources, latency p50/p95.

---

## 12. Privacy by design

| Topic | Design |
|---|---|
| Minimisation | E-mail plus a pseudonymous display name. No phone, legal name or address required. |
| Reporter protection | "Objavi anonimno" per report. The public never sees the identity. Staff see the display name only. Anonymous reports are excluded from public profiles. |
| Location | The live location is used only client-side to centre the map or as a "near me" query parameter. It is **never stored or logged precisely**. The report location is the problem's location, chosen deliberately by the user. Photo GPS EXIF is stripped (client and server). |
| Public vs private | E-mail, sessions, IPs, saved reports and notification data are private. Profiles can be made non-public. |
| Recognitions (Phase 12.3) | Computed only from reports under the person's name (anonymous ones neither earn nor cost one), so a recognition never hints at an anonymous report. The public profile lists only the earned keys (plus the resolved level), never the counts behind them, and only while the profile is public; it is sent with `Cache-Control: private, no-cache`, so no cache keeps showing it after the owner makes it private. „Provjerivač" discloses only that the person checked at least 3 resolutions, not which ones (per-person feedback stays non-public). The settings hint says that others see recognitions. |
| Field workers (Phase 14.4) | A worker's display name is shown only to staff of the worker's institution; citizens and the public see the institution, and after approval the completion photos without the worker's name. The invited e-mail address is shown only to the institution's staff. The invitation token travels in request bodies, never in API URLs, and field-work responses are `Cache-Control: private, no-store`. Workers' locations are never collected. |
| Web Push (Phase 14.6) | Off until the person turns it on for a device; the browser asks for permission only then. Stored: the endpoint the browser's push service gave, the browser's encryption keys and a device label, bound to the session that subscribed. The push service never sees the content (RFC 8291 encryption) and gets an opaque topic, not the report number. The endpoint never travels in a URL (the settings ask by its SHA-256) and is never logged (only its host). Signing out, revoking sessions or deleting the account deletes the rows; the privacy policy names the push services. |
| Retention | `DATABASE_DESIGN.md` §9 schedule (sessions ≤ ~30 days after expiry, read notifications 180 days, news 90 days, …) |
| User rights | Edit profile; delete account (anonymisation); data export JSON (`GET /users/me/export`, P2); revoke sessions |
| Cookies | Only the strictly necessary session cookie. No analytics or advertising trackers. Any future analytics must be privacy-friendly and consent-based. |
| Third parties | The browser contacts the tile provider (IP and Referer visible to it): disclosed in the privacy policy. The geocoder is called server-side, so user IPs are not forwarded. A worker's task page links to Google Maps directions to the report's (public) location; the browser contacts Google only when the worker opens the link. |
| Legal | Privacy policy and terms are drafted in Phase 8 and marked **"requires legal review"** against BiH personal-data-protection legislation, with GDPR as the benchmark. Minimum-age wording also needs legal confirmation. |

---

## 13. Database security

- Roles: `mojgrad_migrator` (DDL), `mojgrad_app` (DML, no UPDATE/DELETE on `audit_logs` and `report_status_history`, no DELETE on `reports` and `users`), and an optional `mojgrad_readonly`. The app never connects as superuser.
- `ALTER ROLE mojgrad_app IN DATABASE … SET statement_timeout = '15s'` and `idle_in_transaction_session_timeout = '10s'`, set by `docker/postgres/init` locally and by the start step on the hosted database.
- On the hosted demo the runtime role is created by the start step from the owner role (Neon's owner can create roles but is not a superuser); the API never connects as the owner.
- TLS to the DB on the hosted demo: Neon requires it, and the runtime role's URL says `sslmode=verify-full`, so `pg` verifies Neon's certificate and host name.
- Backups: a logical dump before each presentation and before risky deploys, kept off the server, plus Neon's point-in-time restore; restore drill in `OPERATIONS.md` §6.

---

## 14. Supply chain and build

- `npm ci` with a committed lockfile. Critical packages pinned exactly (Prisma trio, TypeScript). Renovate PRs are grouped and run the full CI.
- `npm audit --omit=dev --audit-level=high` blocks merges unless the advisory is reviewed and allow-listed with an expiry date. When a fixed version exists only outside a dependency's own pin, the root `package.json` overrides it within the same major version, after the affected tool is tested. Since 2026-12-06: `effect` 3.22.6 instead of the 3.20.0 that `@prisma/config` 7.10.1 pins (GHSA-7589-6fvf-x4pw, high, fixed in 3.22.1). An override goes once the dependency itself requires a fixed version.
- GitHub Actions: third-party actions pinned by **commit SHA**; top-level `permissions: contents: read`; `pull_request` (not `pull_request_target`) for untrusted code; OIDC instead of long-lived cloud keys where possible.
- Docker (`Dockerfile`): official `node:24-bookworm-slim`, pinned by digest and moved forward for security releases (`OPERATIONS.md` §7); multi-stage build with `npm ci --omit=dev` in the runtime stage and dependency install scripts off (`--ignore-scripts`, as in development); the app runs as the non-root `node` user and its files are root-owned, so it cannot change them (a read-only root filesystem is not configured on Render); `HEALTHCHECK`; no secrets in layers or build arguments (only the public `VITE_*` values are build arguments); source maps and the test tile are removed from the image.

---

## 15. External integrations

| Integration | Controls |
|---|---|
| News fetcher | Only Super Admin adds sources. `https:` URLs only. DNS is resolved and **every resolved IP is checked against private, loopback, link-local, CGNAT and metadata ranges** (`10/8`, `172.16/12`, `192.168/16`, `127/8`, `169.254/16`, `100.64/10`, `::1`, `fc00::/7`, `fe80::/10`) before connecting, using a custom `lookup` in the HTTP agent. Max 3 redirects, each re-validated. Connect timeout 5 s, total 15 s. Body cap 2 MB. Allowed content types: XML/RSS/Atom. Per-host 1 req/min. Exponential backoff on failure. Output stripped to text. |
| Geocoder | Server-side only. Query length ≤ 120, bbox-restricted. Responses parsed with zod and reduced to label, coordinates and address parts. Timeout 5 s. Global 1 req/s queue for Nominatim. Cache. Attribution stored and displayed. |
| Air quality (WAQI, Phase 14.2) | Server-side only. The token comes from the environment and goes only to WAQI (in the query string, WAQI's scheme), never into responses, logs or the bundle: request URLs are not logged, errors are logged by code. Only city boxes from the database are sent, never a user's location. The base URL comes from the environment (https required in production), timeout 5 s, one refresh per city at a time, a 5-minute pause after a failure. Answers are parsed with zod. Names are cut to 200 characters and rendered as text; links (station pages, agencies) are kept only as http(s) URLs of at most 500 characters and open with `rel="noopener noreferrer"`. |
| Web Push (Phase 14.6, ADR 028) | The endpoint comes from the client, so it is an SSRF vector: the API posts only to `fcm.googleapis.com`, `updates.push.services.mozilla.com`, one label under `.push.apple.com` or under `.notify.windows.com`, over https on the default port, without credentials or a fragment (`modules/push/endpoint-policy.ts`). Checked when subscribing (422 `PUSH_ENDPOINT_NOT_ALLOWED`) and again before every send. `redirect: "error"`, a 10 s timeout, the response body discarded, at most 6 requests at a time. The browser's key must be a P-256 point (ECDH is attempted) and its secret 16 octets. Exact test hosts come from `PUSH_TEST_ENDPOINT_HOSTS`, which production refuses. At most 10 devices per person. Logs carry the push service's host, never the endpoint. |
| SMTP | TLS required in production and whenever a login is configured (`requireTLS`), so an SMTP password never travels in plain text; only Mailpit on localhost, without a login, runs plain. Templates escape all interpolations. No user-controlled headers. |
| Tile provider | Browser-direct. CSP-restricted host. No keys in the bundle except domain-restricted tile keys. |

---

## 16. Incident response (baseline)

1. **Detect:** alerts, user reports (contact address on `/privatnost`), audit anomalies.
2. **Contain:** revoke sessions (single user, role-wide, or global), disable the affected feature flag, rotate secrets.
3. **Eradicate and recover:** patch, redeploy, restore from backup if data integrity is affected.
4. **Notify:** affected users and, where legally required, the data-protection authority. Document a timeline.
5. **Learn:** post-incident review. Add regression tests.

On the hosted demo these steps map to concrete actions (suspend the service, end every session, rotate a secret, restore a dump): `OPERATIONS.md` §9.

---

## 17. Pre-release security checklist

- [ ] Authorization matrix tests green; completeness test confirms every route is covered
- [ ] Cross-city, IDOR and mass-assignment tests green
- [ ] CSRF and Origin tests green; cookies verified in a production build (`__Host-`, Secure, HttpOnly, SameSite)
- [ ] Login throttling verified; enumeration responses identical
- [ ] Upload tests (fake extension, polyglot, pixel bomb, SVG, oversize) green; served images carry no EXIF (checked with `exiftool`)
- [ ] CSP and security headers verified on the deployed origin (manual + automated header test)
- [ ] No secrets in the repo (`gitleaks`), the bundle (grep built assets) or the images
- [ ] `npm audit` clean or allow-listed
- [ ] Audit log append-only verified (an UPDATE/DELETE attempt fails)
- [ ] Logs inspected for PII leakage during an E2E run
- [ ] Backup restore drill performed and recorded
- [ ] Privacy policy and terms reviewed (legal review status recorded)
