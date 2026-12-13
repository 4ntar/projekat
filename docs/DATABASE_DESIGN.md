# MojGrad.ba — Database Design

Status: **approved** and built (written 2026-11-29, kept current with the code). Target: PostgreSQL 17 + Prisma ORM 7.10.1 (`prisma-client` generator, `@prisma/adapter-pg`).

---

## 1. Principles

| Topic | Rule |
|---|---|
| Normal form | 3NF by default. Every denormalisation is listed in §7 with its maintenance strategy. |
| Naming | Prisma models are `PascalCase` singular, mapped to `snake_case` plural tables (`@@map("reports")`). Columns are `snake_case` (`@map`). |
| Primary keys | UUIDv7 (`@default(uuid(7))`): time-ordered for index locality, unguessable in URLs. Join tables use composite PKs. |
| Public references | `reports.number` is a sequence-backed integer (`#10042`), used in share links and UI. It is never used for authorization. |
| Time | Every timestamp is `timestamptz(3)` (`@db.Timestamptz(3)`). Prisma's default `timestamp` **without** time zone is forbidden. Values are stored in UTC. Analytics buckets use the city time zone (§10). |
| Text | `varchar(n)` where the product enforces a limit, `text` otherwise. Limits match the zod schemas in `packages/shared`. |
| Booleans | `is_`/`has_`/`show_` prefixes with explicit defaults |
| Soft delete | `content_state` (VISIBLE / HIDDEN / DELETED) plus `deleted_at` on user-generated content. Users are anonymised, never hard-deleted (§9). |
| Integrity | FKs on every relation, CHECK constraints for ranges and exclusive arcs, partial uniques for "one active X". Constraints Prisma cannot express are added in raw SQL migrations (§5). |
| Library schemas | pg-boss uses schema `pgboss` and the rate limiter uses schema `ratelimit`, both outside Prisma's `public` schema, so `migrate dev` never sees drift. |

---

## 2. Entity-relationship diagram

```mermaid
erDiagram
  USER ||--o{ SESSION : has
  USER ||--o{ AUTH_TOKEN : has
  USER }o--o| CITY : "primary city"
  USER ||--o{ INSTITUTION_MEMBERSHIP : holds
  USER ||--o{ REPORT : authors
  USER ||--o{ REPORT_VOTE : casts
  USER ||--o{ REPORT_COMMENT : writes
  USER ||--o{ SAVED_REPORT : saves
  USER ||--o{ REPORT_FOLLOWER : follows
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ NOTIFICATION_PREFERENCE : configures
  USER ||--o{ CONTENT_FLAG : raises
  USER ||--o{ RESOLUTION_FEEDBACK : gives

  CITY ||--o{ ADMINISTRATIVE_UNIT : contains
  ADMINISTRATIVE_UNIT ||--o{ ADMINISTRATIVE_UNIT : parent
  CITY ||--o{ INSTITUTION : hosts
  INSTITUTION ||--o{ DEPARTMENT : has
  INSTITUTION ||--o{ INSTITUTION_MEMBERSHIP : employs
  DEPARTMENT |o--o{ INSTITUTION_MEMBERSHIP : "staff of"
  INSTITUTION ||--o{ INSTITUTION_JURISDICTION : covers
  ADMINISTRATIVE_UNIT ||--o{ INSTITUTION_JURISDICTION : "covered by"
  INSTITUTION ||--o{ INSTITUTION_CATEGORY : handles
  CATEGORY ||--o{ INSTITUTION_CATEGORY : "handled by"

  CITY ||--o{ REPORT : "located in"
  CATEGORY ||--o{ REPORT : classifies
  ADMINISTRATIVE_UNIT |o--o{ REPORT : "area of"
  REPORT |o--o{ REPORT : "duplicate of"
  REPORT ||--o{ REPORT_IMAGE : has
  REPORT ||--o{ REPORT_VOTE : receives
  REPORT ||--o{ REPORT_COMMENT : has
  REPORT_COMMENT |o--o{ REPORT_COMMENT : "reply to"
  INSTITUTION |o--o{ REPORT_COMMENT : "official voice"
  REPORT ||--o{ REPORT_STATUS_HISTORY : records
  REPORT_STATUS_HISTORY |o--o{ REPORT_IMAGE : evidence
  REPORT ||--o{ REPORT_ASSIGNMENT : "assigned via"
  INSTITUTION ||--o{ REPORT_ASSIGNMENT : responsible
  DEPARTMENT |o--o{ REPORT_ASSIGNMENT : responsible
  REPORT ||--o{ SAVED_REPORT : "saved in"
  REPORT ||--o{ REPORT_FOLLOWER : "followed by"
  REPORT ||--o{ RESOLUTION_FEEDBACK : "feedback on"

  CITY |o--o{ NEWS_SOURCE : "news for"
  NEWS_SOURCE ||--o{ NEWS_ARTICLE : yields
  INSTITUTION ||--o{ OFFICIAL_ANNOUNCEMENT : publishes

  REPORT |o--o{ CONTENT_FLAG : "flagged"
  REPORT_COMMENT |o--o{ CONTENT_FLAG : "flagged"
  REPORT_IMAGE |o--o{ CONTENT_FLAG : "flagged"

  CITY ||--o{ CITIZEN_INITIATIVE : "P2"
  CITIZEN_INITIATIVE ||--o{ INITIATIVE_SUPPORT : "P2"
  CITIZEN_INITIATIVE ||--o{ INITIATIVE_PARTICIPANT : "P2"

  USER |o--o{ AUDIT_LOG : "actor"

  MEDIA_OBJECT {
    varchar key PK
  }
```

The diagram is simplified: actor, assigner and moderator FKs to `USER` on lifecycle, assignment and moderation tables are omitted for readability and listed in §4. `MEDIA_OBJECT` (Phase 13) stands alone: one row per stored image variant, keyed by its storage path, with no foreign keys (§4.8).

---

## 3. Enum catalogue

Enum values are mirrored as `as const` arrays in `packages/shared/src/enums.ts`. A unit test asserts that the Prisma enums and the shared enums are identical.

| Enum | Values |
|---|---|
| `UserRole` | `CITIZEN`, `MODERATOR`, `SUPER_ADMIN` |
| `UserStatus` | `ACTIVE`, `SUSPENDED`, `DELETED` |
| `AuthTokenType` | `EMAIL_VERIFICATION`, `PASSWORD_RESET` |
| `CityKind` | `CITY`, `DISTRICT` |
| `AdminUnitType` | `MUNICIPALITY`, `CITY_AREA`, `LOCAL_COMMUNITY`, `SETTLEMENT` |
| `InstitutionType` | `CITY_ADMINISTRATION`, `MUNICIPALITY`, `DISTRICT_GOVERNMENT`, `CANTONAL_AUTHORITY`, `PUBLIC_UTILITY`, `PUBLIC_COMPANY`, `OTHER_PUBLIC_BODY` |
| `InstitutionVerification` | `SIMULATED`, `UNVERIFIED`, `VERIFIED` |
| `MembershipRole` | `OFFICER`, `INSTITUTION_ADMIN`, `WORKER` (Phase 14.4: a field worker, no staff authority, ADR 026), `LEADERSHIP` (Phase 14.5: city or municipal leadership, read-only, ADR 027; migration `20261212090000_leadership_role`; the API grants it only in a city administration, municipality or district government, without a department) |
| `CategoryGroup` | `ROADS_TRAFFIC`, `LIGHTING`, `WASTE`, `WATER`, `PUBLIC_SPACES`, `ACCESSIBILITY`, `ENVIRONMENT`, `OTHER` |
| `ReportStatus` | `SUBMITTED`, `UNDER_REVIEW`, `VERIFIED`, `PLANNED`, `IN_PROGRESS`, `RESOLVED`, `REJECTED`, `DUPLICATE`, `REOPENED` |
| `ReportSeverity` | `UNASSESSED`, `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` |
| `ContentState` | `VISIBLE`, `HIDDEN`, `DELETED` |
| `ImageKind` | `EVIDENCE` (citizen), `PROGRESS` (staff, during work), `RESOLUTION` (staff, "after"), `FEEDBACK` (citizen, resolution feedback) |
| `ImageState` | `PENDING`, `ATTACHED`, `QUARANTINED` |
| `FeedbackType` | `CONFIRMED_RESOLVED`, `NOT_RESOLVED` |
| `FeedbackReview` | `PENDING`, `ACCEPTED`, `DECLINED` (only meaningful for `NOT_RESOLVED`) |
| `NotificationType` | `REPORT_STATUS_CHANGED`, `REPORT_OFFICIAL_RESPONSE`, `COMMENT_REPLY`, `REPORT_ASSIGNED`, `RESOLUTION_FEEDBACK_RECEIVED`, `CONTENT_MODERATED`, `INITIATIVE_UPDATED` (P2), `WORK_TASK_ASSIGNED`, `WORK_TASK_SUBMITTED`, `WORK_TASK_RETURNED`, `WORK_TASK_APPROVED`, `WORK_TASK_CANCELLED` (Phase 14.4) |
| `NewsSourceType` | `RSS`, `ATOM`, `WORLD_NEWS_API`, `DEMO` |
| `NewsDisplayMode` | `HEADLINE_ONLY`, `HEADLINE_EXCERPT` |
| `NewsPermissionStatus` | `NOT_REQUESTED`, `REQUESTED`, `GRANTED`, `DENIED`, `NOT_REQUIRED` |
| `AnnouncementType` | `ROAD_CLOSURE`, `UTILITY_OUTAGE`, `PLANNED_WORKS`, `COMMUNITY_EVENT`, `GENERAL` |
| `FlagReason` | `SPAM`, `ABUSIVE`, `PRIVACY`, `POSSIBLE_DUPLICATE`, `MISLEADING`, `OFF_TOPIC`, `OTHER` |
| `FlagStatus` | `OPEN`, `ACTION_TAKEN`, `DISMISSED` |
| `InitiativeCategory` (P2) | `CLEANUP`, `TREE_PLANTING`, `PLAYGROUND`, `PUBLIC_SPACE`, `ACCESSIBILITY`, `VOLUNTEERING`, `ENVIRONMENT`, `OTHER` |
| `InitiativeStatus` (P2) | `OPEN`, `SCHEDULED`, `COMPLETED`, `CANCELLED` |
| `WorkTaskState` (Phase 14.4) | `OPEN`, `SUBMITTED`, `RETURNED`, `APPROVED`, `CANCELLED` |
| `WorkTaskCancelReason` (Phase 14.4) | `STAFF`, `WORKER_REVOKED`, `REPORT_CLOSED`, `REPORT_REASSIGNED` |

---

## 4. Entity catalogue

Notation: **PK** primary key, **FK→** foreign key (on-delete rule), **UQ** unique, **IX** index, **CK** check (raw SQL). Every table except join tables and `audit_logs` has `created_at` and `updated_at` (`@updatedAt`), not repeated below.

### 4.1 Identity and access

**`users`**: a person's account (citizen and, through memberships, staff).

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| email | varchar(254) | | UQ. Stored trimmed and lower-cased. CK `email = lower(email)`. |
| password_hash | text | ✓ | Argon2id PHC string. Null for accounts that only sign in with Google (SECURITY §3.7, migration `20261205090000_google_sign_in`). |
| display_name | varchar(40) | | 2–40 characters, shown publicly |
| avatar_key | text | ✓ | Storage key prefix |
| primary_city_id | uuid | ✓ | FK→cities (SET NULL) |
| role | UserRole | | Default `CITIZEN`. Changed only by Super Admin (audited). |
| status | UserStatus | | Default `ACTIVE` |
| suspended_until | timestamptz | ✓ | |
| suspension_reason | varchar(500) | ✓ | |
| email_verified_at | timestamptz | ✓ | |
| locale | varchar(10) | | Default `bs` |
| is_profile_public | boolean | | Default true |
| terms_version | varchar(20) | ✓ | Version of the terms accepted at registration, or at the first sign-in of an account its institution made (null until then, ADR 030) |
| terms_accepted_at | timestamptz | ✓ | Null exactly when `terms_version` is (CK `users_terms_ck`) |
| must_change_password | boolean | | Default false. True for an account its institution made, until the worker chooses their own password at `/prva-prijava` (Phase 15.3, ADR 030) |
| temporary_password_expires_at | timestamptz | ✓ | When the temporary password stops working (7 days). Set exactly while `must_change_password` (CK `users_temporary_password_ck`) |
| provisioned_by_institution_id | uuid | ✓ | FK→institutions (SET NULL). The institution whose admin made the account; only it may give a new temporary password |
| last_login_at | timestamptz | ✓ | |
| deleted_at | timestamptz | ✓ | Set when anonymised |

IX: `primary_city_id`; `provisioned_by_institution_id`; `(role)` partial `WHERE role <> 'CITIZEN'` (small admin lookup).

CK (migration `20261213150000_worker_accounts`): `users_temporary_password_ck` = `must_change_password = (temporary_password_expires_at IS NOT NULL) AND (NOT must_change_password OR password_hash IS NOT NULL)`; `users_terms_ck` = `(terms_version IS NULL) = (terms_accepted_at IS NULL) AND (must_change_password OR terms_accepted_at IS NOT NULL)`: only an account still at its first sign-in may lack accepted terms.

**`sessions`**: server-side sessions (ADR-003).

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| token_hash | char(64) | | UQ. SHA-256 hex of the 256-bit cookie token. |
| csrf_token | varchar(64) | | Per-session CSRF synchronizer token (random, base64url). Stored raw so `/auth/session` can return it after a reload; it is not a credential on its own (useless without the HttpOnly session cookie). |
| user_id | uuid | | FK→users (CASCADE) |
| is_privileged | boolean | | Snapshot: did the user hold staff, moderator or admin capability at creation? Selects the timeouts. |
| created_at | timestamptz | | |
| last_seen_at | timestamptz | | Written at most every 5 minutes |
| reauthenticated_at | timestamptz | ✓ | Step-up re-entry of the password for sensitive admin actions (P1) |
| idle_expires_at | timestamptz | | Sliding |
| absolute_expires_at | timestamptz | | Fixed |
| revoked_at | timestamptz | ✓ | |
| revoked_reason | varchar(50) | ✓ | `logout`, `password_changed`, `role_changed`, `admin`, `user_deleted` |
| ip_address | inet | ✓ | For the user's "active sessions" list. Retained ≤ 30 days after expiry. |
| user_agent | varchar(255) | ✓ | |

IX: `user_id`; `absolute_expires_at` (purge job).

**`auth_tokens`**: single-use e-mail verification and password reset tokens.

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| user_id | uuid | | FK→users (CASCADE) |
| type | AuthTokenType | | |
| token_hash | char(64) | | UQ |
| expires_at | timestamptz | | Verification 24 h, reset 30 min |
| used_at | timestamptz | ✓ | |

IX: `(user_id, type)`. Creating a new token of a type invalidates (marks used) the user's earlier unused tokens of that type.

**`user_identities`**: external sign-ins linked to a user (Google today; SECURITY §3.7). Only what is needed to recognise the person again.

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK (UUIDv7) |
| user_id | uuid | | FK→users (CASCADE); account deletion also deletes the rows explicitly (users are anonymised, not deleted) |
| provider | varchar(20) | | CHECK `IN ('google')` |
| subject | varchar(255) | | The provider's stable user id (`sub`) |
| email | varchar(254) | | The address the provider verified, lower case (CHECK) |
| created_at | timestamptz | | |
| last_used_at | timestamptz | ✓ | Last sign-in with this identity |

UQ: `(provider, subject)`. IX: `(user_id)`.

**`oauth_signups`**: a Google sign-in waiting for the new person to choose a nickname and accept the terms.

| Column | Type | Null | Notes |
|---|---|---|---|
| token_hash | char(64) | | PK, SHA-256 of the random token in the httpOnly cookie |
| provider | varchar(20) | | CHECK `IN ('google')` |
| subject, email | varchar | | From the verified ID token |
| name_hint | varchar(80) | ✓ | The suggested nickname only („Amra K."), not the full name |
| created_at | timestamptz | | |
| expires_at | timestamptz | | created + 15 min; single use (deleted when the account is created); expired rows are deleted on the next insert |

### 4.2 Geography and institutions

**`cities`**: a platform area (a city or Brčko District).

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| slug | varchar(60) | | UQ. Lower-case kebab. Not in the shared reserved-slug list (checked in service). |
| code | varchar(3) | | UQ. Report prefix and short label (`SA`, `TZ`, `BL`, `MO`, `ZE`, `BI`, `BN`, `BR`, `PD`, `DO`, `TB`). |
| kind | CityKind | | |
| name | varchar(80) | | Official local name |
| localized_names | jsonb | | `{ "bs": { "nom", "gen", "acc", "loc", "gender" }, "en": { "nom" }, "sr-Cyrl": { "nom" } }`, validated by a zod schema |
| description | text | | |
| cover_image_key | text | ✓ | |
| cover_attribution | jsonb | ✓ | `{ author, license, licenseUrl, sourceUrl }`, required whenever the photo is not the owner's own |
| center_lat, center_lng | double precision | | CK ranges |
| default_zoom | smallint | | CK 8–18 |
| bbox_min_lat, bbox_min_lng, bbox_max_lat, bbox_max_lng | double precision | | Coverage area for location validation and the initial map fit. CK min < max. |
| timezone | varchar(40) | | Default `Europe/Sarajevo` |
| is_active | boolean | | Inactive cities are hidden from pickers. Their history is kept. |
| sort_order | smallint | | |

**`administrative_units`**: heterogeneous hierarchy (municipality, city area, local community, settlement).

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| city_id | uuid | | FK→cities (RESTRICT) |
| parent_id | uuid | ✓ | FK→administrative_units (RESTRICT). The service checks that the parent is in the same city and that there are no cycles. |
| type | AdminUnitType | | |
| name | varchar(120) | | |
| slug | varchar(120) | | |
| official_code | varchar(40) | ✓ | |
| center_lat, center_lng | double precision | ✓ | |
| boundary_geojson | jsonb | ✓ | Polygon or MultiPolygon (WGS84) when licensed boundary data exists (e.g. OSM, ODbL with attribution). Used for point-in-polygon suggestions. |
| boundary_source | varchar(200) | ✓ | Attribution for the boundary data |
| is_active | boolean | | |
| sort_order | smallint | | |

UQ `(city_id, type, slug)`. IX `(city_id, parent_id)`.

**`institutions`**: a responsible body with a public profile (Addendum A).

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| slug | varchar(120) | | UQ |
| city_id | uuid | | FK→cities (RESTRICT). Primary jurisdiction. |
| type | InstitutionType | | |
| name | varchar(160) | | Generic names for simulated institutions (ARCHITECTURE G-16) |
| short_name | varchar(60) | ✓ | |
| description | text | ✓ | |
| logo_key, cover_key | text | ✓ | |
| website_url | varchar(300) | ✓ | https only (service validation) |
| public_email | varchar(254) | ✓ | |
| public_phone | varchar(40) | ✓ | |
| emergency_phone | varchar(40) | ✓ | For utilities ("dežurna služba") |
| address | varchar(200) | ✓ | |
| working_hours | varchar(200) | ✓ | |
| verification | InstitutionVerification | | Default `UNVERIFIED`. Seed uses `SIMULATED`. |
| verified_at | timestamptz | ✓ | |
| verified_by_id | uuid | ✓ | FK→users (SET NULL) |
| is_coordinator | boolean | | Default false. Reserved for the P1 assignment-scoped policy (ARCHITECTURE §4). |
| is_active | boolean | | |

IX `(city_id, is_active)`.

**`institution_jurisdictions`**: PK `(institution_id, admin_unit_id)`, FKs CASCADE. No rows means the whole city.

**`institution_categories`**: PK `(institution_id, category_id)`, FKs CASCADE. Used to suggest an assignee for a category.

**`departments`**: the spec's `MunicipalDepartment`.

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| institution_id | uuid | | FK→institutions (CASCADE) |
| name | varchar(120) | | UQ `(institution_id, name)` |
| description | varchar(500) | ✓ | |
| public_email | varchar(254) | ✓ | |
| is_active | boolean | | |

**`institution_memberships`**: the spec's `CityStaffMembership`.

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| user_id | uuid | | FK→users (CASCADE) |
| institution_id | uuid | | FK→institutions (CASCADE) |
| department_id | uuid | ✓ | FK→departments (SET NULL). The service checks that the department belongs to the institution. |
| role | MembershipRole | | |
| title | varchar(120) | ✓ | e.g. "Referent za komunalne poslove" |
| show_name_publicly | boolean | | Default false |
| granted_by_id | uuid | | FK→users (RESTRICT) |
| granted_at | timestamptz | | |
| revoked_at | timestamptz | ✓ | |
| revoked_by_id | uuid | ✓ | FK→users (RESTRICT) |

Partial UQ `(user_id, institution_id) WHERE revoked_at IS NULL`. IX `(institution_id) WHERE revoked_at IS NULL`. Granting or revoking a membership revokes the user's sessions (forces a fresh actor context and privileged timeouts).

**`categories`**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| slug | varchar(60) | | UQ |
| group | CategoryGroup | | |
| name | varchar(80) | | Bosnian canonical name |
| description | varchar(300) | | "Kada odabrati" guidance |
| examples | varchar(300) | ✓ | |
| icon_key | varchar(40) | | Frontend glyph id (`DESIGN_SYSTEM.md` §9) |
| default_severity | ReportSeverity | | Used for priority when unassessed. CK `<> 'UNASSESSED'`. |
| safety_hint | varchar(300) | ✓ | Shown in the wizard for dangerous categories |
| translations | jsonb | | `{ "en": { "name", "description" } }` |
| is_active | boolean | | Deactivate, never delete (reports reference it) |
| sort_order | smallint | | |

### 4.3 Reports and engagement

**`reports`**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| number | integer | | UQ, sequence default. Public ref `#10042`. Display `SA-10042` = city code + number. |
| city_id | uuid | | FK→cities (RESTRICT) |
| category_id | uuid | | FK→categories (RESTRICT) |
| author_id | uuid | | FK→users (RESTRICT). Users are anonymised, never deleted. |
| admin_unit_id | uuid | ✓ | FK→administrative_units (SET NULL). Most specific known unit. |
| title | varchar(120) | | 8–120 characters |
| description | varchar(2000) | | 20–2000 characters |
| search_text | text | | Normalised `title + description` (§6.3), maintained by the service on every write |
| latitude, longitude | double precision | | CK ranges. The service validates the city bbox. |
| address_text | varchar(200) | ✓ | Reverse-geocode suggestion, editable by the user |
| location_note | varchar(200) | ✓ | e.g. "ispred ulaza br. 12" |
| status | ReportStatus | | Default `SUBMITTED` |
| status_changed_at | timestamptz | | |
| severity | ReportSeverity | | Default `UNASSESSED`. Staff only. |
| estimated_resolution_at | timestamptz | ✓ | Staff only |
| duplicate_of_id | uuid | ✓ | FK→reports (RESTRICT). CK `duplicate_of_id <> id`. CK `(status = 'DUPLICATE') = (duplicate_of_id IS NOT NULL)`. |
| is_anonymous_public | boolean | | Default false (ARCHITECTURE G-10) |
| client_submission_id | uuid | ✓ | Idempotency key. UQ `(author_id, client_submission_id)`. |
| upvote_count, downvote_count, comment_count, follower_count | integer | | Default 0. CK `>= 0`. Denormalised (§7). |
| first_response_at | timestamptz | ✓ | First staff lifecycle action (§7) |
| resolved_at | timestamptz | ✓ | Latest transition into RESOLVED. Cleared on REOPENED (§7). |
| resolution_cycle | smallint | | Default 0. Incremented on every RESOLVED. |
| content_state | ContentState | | Default `VISIBLE` |
| hidden_reason | varchar(500) | ✓ | |
| hidden_by_id | uuid | ✓ | FK→users (SET NULL) |
| hidden_at | timestamptz | ✓ | |
| edited_at | timestamptz | ✓ | Author edit (shown as "uređeno") |
| deleted_at | timestamptz | ✓ | Author soft delete (SUBMITTED only) |

Indexes (justified in §6):

```
IX reports_city_status_created   (city_id, status, created_at DESC)
IX reports_city_category_created (city_id, category_id, created_at DESC)
IX reports_lat_lng               (latitude, longitude)
IX reports_city_resolved         (city_id, resolved_at DESC) WHERE resolved_at IS NOT NULL
IX reports_author_created        (author_id, created_at DESC)
IX reports_duplicate_of          (duplicate_of_id) WHERE duplicate_of_id IS NOT NULL
GIN reports_search_trgm          (search_text gin_trgm_ops)
```

**`report_images`**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| report_id | uuid | ✓ | FK→reports (CASCADE). Null while PENDING. |
| uploader_id | uuid | | FK→users (RESTRICT) |
| kind | ImageKind | | |
| state | ImageState | | Default `PENDING` |
| status_history_id | uuid | ✓ | FK→report_status_history (SET NULL). Staff evidence attached to a transition. |
| feedback_id | uuid | ✓ | FK→resolution_feedback (SET NULL) |
| storage_key | text | | Prefix. Variants at `{key}/{400,800,1600}.webp`. |
| widths | smallint[] | | Variants actually generated (never upscaled) |
| width, height | integer | | Of the largest variant |
| size_bytes | integer | | Largest variant |
| placeholder | varchar(600) | | Base64 16 px WebP for blur-up |
| alt_text | varchar(200) | ✓ | User description. A generated fallback is used when empty. |
| position | smallint | | Order within the report |
| expires_at | timestamptz | ✓ | PENDING uploads expire after 24 h. A field task's photos have none while the task holds them (§4.11). |
| hidden_reason | varchar(500) | ✓ | When QUARANTINED by moderation |
| work_task_id | uuid | ✓ | FK→work_tasks (SET NULL). Phase 14.4: a worker's completion photo, held by the task (still PENDING) until approval attaches it to the „Riješeno" history entry. CK: only `kind = 'RESOLUTION'`. |

IX `(report_id, position)`; `(state, expires_at)` partial `WHERE state = 'PENDING'`; `uploader_id`; `work_task_id`. CK `(state = 'PENDING') = (report_id IS NULL)`.

**`report_votes`**: one active vote per user per report.

| Column | Type | Notes |
|---|---|---|
| report_id | uuid | PK part. FK→reports (CASCADE). |
| user_id | uuid | PK part. FK→users (CASCADE). |
| value | smallint | CK `value IN (-1, 1)` |
| created_at, updated_at | timestamptz | |

PK `(report_id, user_id)` is **the DB-level guarantee against double voting** (spec §12). IX `(user_id)`.

**`report_comments`**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| report_id | uuid | | FK→reports (CASCADE) |
| author_id | uuid | | FK→users (RESTRICT) |
| parent_id | uuid | ✓ | FK→report_comments (CASCADE). One level only: the service rejects replies to replies. |
| body | varchar(2000) | | Plain text only. Never rendered as HTML. |
| is_official | boolean | | Default false |
| institution_id | uuid | ✓ | FK→institutions (RESTRICT). CK `is_official = (institution_id IS NOT NULL)`. |
| content_state | ContentState | | |
| hidden_reason, hidden_by_id, hidden_at | | ✓ | As in reports |
| edited_at | timestamptz | ✓ | |
| deleted_at | timestamptz | ✓ | Body blanked in API output. The row is kept for thread integrity, and the stored body is scrubbed after 30 days. |

IX `(report_id, created_at)`; `(parent_id)`; `(author_id, created_at DESC)`.

**`saved_reports`**: PK `(user_id, report_id)`, FKs CASCADE, `created_at`. Private bookmarks.

**`report_followers`**: PK `(user_id, report_id)`, FKs CASCADE, `created_at`. IX `(report_id)` for notification fan-out. The author auto-follows. "Support instead of duplicate" also follows.

### 4.4 Lifecycle

**`report_status_history`**: append-only (UPDATE and DELETE blocked by trigger, §5).

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| report_id | uuid | | FK→reports (CASCADE) |
| from_status | ReportStatus | ✓ | Null for the creation entry |
| to_status | ReportStatus | | |
| changed_by_id | uuid | ✓ | FK→users (RESTRICT). Null only for system entries. |
| institution_id | uuid | ✓ | FK→institutions (RESTRICT). The acting institution, shown publicly. |
| reason | varchar(1000) | ✓ | Required by service rules (ARCHITECTURE §9) |
| is_public | boolean | | Default true. Internal notes are staff-only. |
| feedback_id | uuid | ✓ | FK→resolution_feedback (SET NULL). Set when a reopen was triggered by citizen feedback. |
| created_at | timestamptz | | |

IX `(report_id, created_at)`; `(institution_id, created_at)` for workspace activity.

**`report_assignments`**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| report_id | uuid | | FK→reports (CASCADE) |
| institution_id | uuid | | FK→institutions (RESTRICT). Must be in the report's city (service). |
| department_id | uuid | ✓ | FK→departments (RESTRICT). Must belong to the institution. |
| assigned_by_id | uuid | | FK→users (RESTRICT) |
| note | varchar(500) | ✓ | Internal |
| due_at | timestamptz | ✓ | |
| ended_at | timestamptz | ✓ | Set on reassignment or unassignment |
| ended_by_id | uuid | ✓ | FK→users (RESTRICT) |
| created_at | timestamptz | | |

Partial UQ `(report_id) WHERE ended_at IS NULL` (**one active assignment**). IX `(institution_id, department_id) WHERE ended_at IS NULL` (workload).

**`resolution_feedback`**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| report_id | uuid | | FK→reports (CASCADE) |
| user_id | uuid | | FK→users (CASCADE) |
| resolution_cycle | smallint | | Snapshot of `reports.resolution_cycle` |
| type | FeedbackType | | |
| comment | varchar(1000) | ✓ | Required for `NOT_RESOLVED` (service) |
| review | FeedbackReview | | Default `PENDING` for NOT_RESOLVED. Not used for CONFIRMED. |
| reviewed_by_id | uuid | ✓ | FK→users (RESTRICT) |
| reviewed_at | timestamptz | ✓ | |
| review_note | varchar(1000) | ✓ | Public response |
| created_at | timestamptz | | |

UQ `(report_id, user_id, resolution_cycle)`. IX `(report_id, review)` partial `WHERE type = 'NOT_RESOLVED' AND review = 'PENDING'`.

### 4.5 Notifications

**`notifications`**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| user_id | uuid | | FK→users (CASCADE). Recipient. |
| type | NotificationType | | |
| report_id | uuid | ✓ | FK→reports (CASCADE) |
| comment_id | uuid | ✓ | FK→report_comments (CASCADE) |
| actor_institution_id | uuid | ✓ | FK→institutions (SET NULL) |
| data | jsonb | | Small render payload, e.g. `{ fromStatus, toStatus, reportNumber, title }`. Never secrets. |
| dedupe_key | varchar(200) | | UQ `(user_id, dedupe_key)`, e.g. `status:{historyId}` |
| read_at | timestamptz | ✓ | |
| push_pending | boolean | | Web Push outbox (Phase 14.6, ADR 028): true until the push loop has looked at the row. Default true; rows from before the migration are false, and the seed writes false. |
| created_at | timestamptz | | |

IX `(user_id, created_at DESC)`; partial `(user_id) WHERE read_at IS NULL` for the unread counter; partial `(created_at) WHERE push_pending` for the push loop.

**`notification_preferences`**: PK `(user_id, type)`. Columns `in_app boolean`, `email boolean` (P2). Missing rows mean the defaults in `packages/shared`.

### 4.6 News and announcements

**`news_sources`**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| city_id | uuid | ✓ | FK→cities (CASCADE). Null means national. |
| name | varchar(120) | | Displayed as attribution |
| type | NewsSourceType | | |
| feed_url | varchar(500) | ✓ | https. SSRF-validated on save and on every fetch. |
| homepage_url | varchar(500) | ✓ | |
| parser_options | jsonb | | `{ dateLocale?, resolveRelativeLinks?, dateFromDescriptionPattern?, maxItems? }` |
| display_mode | NewsDisplayMode | | Default `HEADLINE_ONLY` |
| allow_images | boolean | | Default false |
| permission_status | NewsPermissionStatus | | Default `NOT_REQUESTED` |
| permission_note | varchar(1000) | ✓ | Who granted what, and when (or a link to the terms) |
| reuse_prohibited | boolean | | Default false. If true, activation requires `GRANTED` (service plus CK). |
| is_active | boolean | | Default false |
| is_demo | boolean | | |
| refresh_interval_minutes | smallint | | Default 60. CK 15–1440. |
| etag, last_modified | varchar(200) | ✓ | Conditional GET |
| last_fetched_at, last_success_at, last_error_at | timestamptz | ✓ | |
| last_error | varchar(500) | ✓ | Sanitised, never raw HTML or stack traces |
| consecutive_failures | smallint | | Default 0. Drives the backoff. |

CK `NOT (is_active AND reuse_prohibited AND permission_status <> 'GRANTED')`. CK `NOT (display_mode = 'HEADLINE_EXCERPT' AND permission_status NOT IN ('GRANTED','NOT_REQUIRED'))`.

**`news_articles`**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| source_id | uuid | | FK→news_sources (CASCADE) |
| city_id | uuid | ✓ | FK→cities (SET NULL). Copied from the source; per-item tagging possible later. |
| external_id | varchar(500) | ✓ | Feed GUID |
| url | varchar(1000) | | Canonical link (tracking parameters stripped) |
| url_hash | char(64) | | UQ. Deduplication across sources. |
| title | varchar(300) | | Plain text after entity decoding and tag stripping |
| excerpt | varchar(400) | ✓ | Only if the source mode allows it. Truncated by us. |
| image_url | varchar(1000) | ✓ | Only if `allow_images` |
| published_at | timestamptz | | Falls back to `fetched_at` if unparseable (flagged in `parse_warnings`) |
| fetched_at | timestamptz | | |
| parse_warnings | jsonb | ✓ | |
| is_demo | boolean | | |
| content_state | ContentState | | An admin can hide an item |

IX `(city_id, published_at DESC)`; `(source_id, published_at DESC)`.

**`official_announcements`** (P1): first-party news published by institutions.

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| institution_id | uuid | | FK→institutions (CASCADE) |
| city_id | uuid | | FK→cities (RESTRICT) |
| author_id | uuid | | FK→users (RESTRICT) |
| type | AnnouncementType | | |
| title | varchar(160) | | |
| body | varchar(4000) | | Plain text with paragraphs |
| affected_area | varchar(200) | ✓ | |
| latitude, longitude | double precision | ✓ | Optional map layer (P2) |
| valid_from, valid_until | timestamptz | ✓ | |
| published_at | timestamptz | ✓ | Null means draft |
| content_state | ContentState | | |
| push_pending | boolean | | Web Push outbox (Phase 14.6): the push loop takes a row once it is published. Default true; older rows and seeded notices are false. |

IX `(city_id, published_at DESC)`; `(institution_id, published_at DESC)`; partial `(published_at) WHERE push_pending AND published_at IS NOT NULL` for the push loop.

### 4.7 Moderation and audit

**`content_flags`**: the spec's `ModerationReport`, renamed (ARCHITECTURE G-07).

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| reporter_id | uuid | | FK→users (CASCADE) |
| reason | FlagReason | | |
| details | varchar(1000) | ✓ | Required for `OTHER` and `PRIVACY` |
| candidate_report_id | uuid | ✓ | FK→reports (SET NULL). For `POSSIBLE_DUPLICATE`. |
| report_id | uuid | ✓ | FK→reports (CASCADE) |
| comment_id | uuid | ✓ | FK→report_comments (CASCADE) |
| image_id | uuid | ✓ | FK→report_images (CASCADE) |
| initiative_id | uuid | ✓ | FK→citizen_initiatives (CASCADE) (P2) |
| target_user_id | uuid | ✓ | FK→users (CASCADE) |
| status | FlagStatus | | Default `OPEN` |
| resolved_by_id | uuid | ✓ | FK→users (RESTRICT) |
| resolved_at | timestamptz | ✓ | |
| resolution_note | varchar(1000) | ✓ | Required when resolving (spec §7: reasons recorded) |
| created_at | timestamptz | | |

CK **exclusive arc**: `num_nonnulls(report_id, comment_id, image_id, initiative_id, target_user_id) = 1`. UQ `NULLS NOT DISTINCT (reporter_id, report_id, comment_id, image_id, initiative_id, target_user_id) WHERE status = 'OPEN'` (one open flag per reporter and target). IX `(status, created_at)`.

**`audit_logs`**: append-only (trigger plus no UPDATE/DELETE privilege for the app role, §12).

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK (UUIDv7) |
| occurred_at | timestamptz | | Default `now()` |
| actor_id | uuid | ✓ | FK→users (RESTRICT). Null means system. |
| actor_role | varchar(40) | ✓ | Snapshot (e.g. `SUPER_ADMIN`, `OFFICER@<institutionId>`) |
| action | varchar(80) | | Namespaced, from a const list (`SECURITY.md` §11.3), e.g. `report.status.changed` |
| entity_type | varchar(40) | | |
| entity_id | varchar(64) | | |
| city_id | uuid | ✓ | For city-scoped views |
| institution_id | uuid | ✓ | |
| request_id | uuid | ✓ | |
| ip_address | inet | ✓ | |
| metadata | jsonb | | Changed fields (before/after) for business data. **Never** passwords, tokens or full e-mails. |

IX `(occurred_at DESC)`; `(entity_type, entity_id, occurred_at DESC)`; `(actor_id, occurred_at DESC)`; `(city_id, occurred_at DESC)`.

### 4.8 Supporting tables

**`geocode_cache`**: persistent cache that keeps us within provider policies.

| Column | Type | Notes |
|---|---|---|
| key | char(64) | PK. SHA-256 of `provider|op|normalisedQuery-or-roundedLatLng|cityId|lang`. |
| provider | varchar(30) | |
| op | varchar(10) | `search` / `reverse` |
| response | jsonb | Normalised results only (label, lat, lng, address parts) |
| attribution | varchar(200) | |
| created_at, expires_at | timestamptz | 30 days forward, 90 days reverse (only where the provider allows storage) |

**`media_objects`** (Phase 13, ADR 024): image variant files when `STORAGE_DRIVER=database`, for hosts without a persistent disk (Render's free plan). Development and tests keep files on local disk; the table then stays empty.

| Column | Type | Notes |
|---|---|---|
| key | varchar(200) | PK. The storage key including the variant file, e.g. `reports/<imageId>/640.webp`. CHECK: lowercase letters, digits, `/ _ . -`, no `..`, no `//` (the storage layer validates keys too). |
| content_type | varchar(100) | `image/webp` |
| body | bytea | Storage `EXTERNAL`: WebP is already compressed, so Postgres keeps it out of line without trying to compress it again |
| created_at | timestamptz | |

Purging an image deletes its key and every key under `<key>/` in one statement (`starts_with`, so `_` and `%` in keys are taken literally, T-STORE-02). Responses carry the same immutable cache headers and ETag as files from disk (T-STORE-01).

### 4.9 Citizen initiatives (P2)

| Table | Key columns |
|---|---|
| `citizen_initiatives` | id, city_id FK, organizer_id FK users, category InitiativeCategory, title (8–120), description (≤ 4000), goal (≤ 300), latitude/longitude ✓, address_text ✓, event_start_at ✓, event_end_at ✓ (CK end ≥ start), status InitiativeStatus, support_count, participant_count (denormalised, §7), endorsed_by_institution_id ✓ FK, endorsed_at ✓, content_state, hidden_* |
| `initiative_images` | as `report_images`, FK `initiative_id` |
| `initiative_supports` | PK `(initiative_id, user_id)`, created_at |
| `initiative_participants` | PK `(initiative_id, user_id)`, created_at, cancelled_at ✓ |
| `initiative_updates` | id, initiative_id FK, author_id FK, body (≤ 2000), is_important boolean (drives notifications), created_at |

The UI labels endorsement explicitly: "Nije službeno odobreno" unless `endorsed_by_institution_id` is set.

### 4.10 City air quality (Phase 14.2)

The latest official reading per WAQI station and the fetch state per city (ARCHITECTURE §11.5). WAQI's terms allow no archive: a refresh replaces the city's rows, and nothing older is kept. Migration `20261211090000_air_quality`.

| Table | Key columns |
|---|---|
| `air_quality_stations` | PK `(city_id, waqi_id)`, city_id FK (CASCADE), name (≤ 200), url ✓ (≤ 500, http(s) only, checked before it is stored), lat, lng, aqi ✓ (CK ≥ 0; null when the station has no current index), dominant_pollutant ✓, pollutants jsonb (`{ "pm25": 163, … }`, indices), attributions jsonb (`[{ name, url }]`), measured_at ✓, fetched_at |
| `air_quality_city_states` | PK city_id (FK, CASCADE), checked_at ✓ (last successful refresh), failed_at ✓, failure ✓ (≤ 30, an error code such as `over_quota`; never a URL or the token) |

### 4.11 Field work (Phase 14.4)

Field workers and their tasks (ARCHITECTURE ADR 026). A worker is an `institution_memberships` row with `role = WORKER`; `granted_by_id` is the admin whose invitation was accepted. Migration `20261211120000_field_workers`.

**`worker_invitations`**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| institution_id | uuid | | FK→institutions (CASCADE) |
| email | varchar(254) | | Lowercase (CK) |
| token_hash | char(64) | | UQ. SHA-256 of the 32-byte token; the token itself is only in the e-mail |
| invited_by_id | uuid | | FK→users (RESTRICT) |
| expires_at | timestamptz | | 7 days after sending |
| accepted_at, accepted_by_id | timestamptz, uuid | ✓ | Both or neither (CK) |
| revoked_at, revoked_by_id | timestamptz, uuid | ✓ | A re-invitation or the admin revokes it. CK: never both accepted and revoked. |
| created_at | timestamptz | | |

Partial UQ `(institution_id, email) WHERE accepted_at IS NULL AND revoked_at IS NULL`: one open invitation per address. IX `(institution_id, created_at DESC)`.

**`work_tasks`**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| report_id | uuid | | FK→reports (CASCADE) |
| institution_id | uuid | | FK→institutions (RESTRICT). The institution the report was assigned to when the task was given |
| membership_id, worker_id | uuid | | FK→institution_memberships, FK→users (RESTRICT): the worker's `WORKER` membership and user |
| created_by_id | uuid | | FK→users (RESTRICT): the officer who gave the task |
| instructions | varchar(1000) | | |
| due_at | timestamptz | ✓ | |
| state | WorkTaskState | | Default `OPEN` |
| completion_note | varchar(1000) | ✓ | The worker's note with the photos |
| submitted_at | timestamptz | ✓ | The latest submission. CK: set for SUBMITTED and APPROVED |
| reviewed_by_id, reviewed_at | uuid, timestamptz | ✓ | The latest review. CK: set for RETURNED and APPROVED |
| review_note | varchar(1000) | ✓ | Why the work was returned; kept after a later approval |
| status_history_id | uuid | ✓ | UQ, FK→report_status_history (SET NULL): the „Riješeno" entry an approval created |
| cancelled_at, cancelled_by_id, cancel_reason, cancel_note | | ✓ | CK: `state = 'CANCELLED'` exactly when `cancelled_at` and `cancel_reason` are set. `cancelled_by_id` is null when the system ended the task |
| created_at, updated_at | timestamptz | | |

Partial UQ `(report_id) WHERE state IN ('OPEN', 'SUBMITTED', 'RETURNED')`: one active task per report. IX `(report_id, created_at)`, `(worker_id, state)`, `(institution_id, state)`. Completion photos are `report_images` rows with `work_task_id` (§4.3).

---

### 4.12 Web Push (Phase 14.6)

ARCHITECTURE ADR 028 and §11.6. Migration `20261213090000_web_push`.

**`push_subscriptions`**: one row per browser that receives pushes.

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid | | PK |
| user_id | uuid | | FK→users (CASCADE). IX |
| session_id | uuid | ✓ | FK→sessions (SET NULL). The session that subscribed: signing out deletes its rows (`core/auth/session.ts`). IX |
| endpoint | varchar(1000) | | The push service's URL for this browser. CK `push_subscriptions_endpoint_https` (`^https?://`; the allowlist in the service admits plain http only for test hosts) |
| endpoint_hash | char(64) | | UQ. SHA-256 of the endpoint: a browser is one row, and the settings ask by hash, never by URL |
| p256dh | varchar(100) | | The browser's P-256 public key (base64url, 65 octets) |
| auth | varchar(30) | | The browser's authentication secret (base64url, 16 octets) |
| device | varchar(60) | | "Chrome · Android", from the User-Agent at subscription |
| created_at | timestamptz | | |
| last_success_at, last_failure_at | timestamptz | ✓ | |
| failure_count | integer | | Failures since the last success. At 15 with no success for 7 days, the row is deleted. |

**`push_preferences`**: PK and FK `user_id` (CASCADE). Booleans `reports`, `work`, `air`, `announcements`, plus `updated_at`. No row means the defaults of Q21 (`PUSH_DEFAULTS` in `packages/shared/src/push.ts`: reports and work on, air and announcements off).

**`push_daily_marks`**: PK `(key, day)`, with `created_at`. `INSERT … ON CONFLICT DO NOTHING` keeps the air alert to once a day per city (`air:{cityId}`) and the morning summary to once a day per person (`overdue:{userId}`). `day` is the city's local date.

## 5. Constraints and triggers added in raw SQL migrations

Prisma cannot express these. They live in hand-edited migration files under `apps/api/prisma/migrations/*/migration.sql` and are covered by DB constraint tests (`TESTING.md` §4.4).

```sql
-- extensions (first migration)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ranges
ALTER TABLE reports ADD CONSTRAINT reports_lat_ck CHECK (latitude BETWEEN -90 AND 90);
ALTER TABLE reports ADD CONSTRAINT reports_lng_ck CHECK (longitude BETWEEN -180 AND 180);
ALTER TABLE reports ADD CONSTRAINT reports_counts_ck CHECK (upvote_count >= 0 AND downvote_count >= 0 AND comment_count >= 0 AND follower_count >= 0);
ALTER TABLE reports ADD CONSTRAINT reports_dup_self_ck CHECK (duplicate_of_id IS NULL OR duplicate_of_id <> id);
ALTER TABLE reports ADD CONSTRAINT reports_dup_status_ck CHECK ((status = 'DUPLICATE') = (duplicate_of_id IS NOT NULL));
ALTER TABLE report_votes ADD CONSTRAINT report_votes_value_ck CHECK (value IN (-1, 1));
ALTER TABLE report_comments ADD CONSTRAINT report_comments_official_ck CHECK (is_official = (institution_id IS NOT NULL));
ALTER TABLE report_images ADD CONSTRAINT report_images_pending_ck CHECK ((state = 'PENDING') = (report_id IS NULL));
ALTER TABLE users ADD CONSTRAINT users_email_lower_ck CHECK (email = lower(email));
-- worker accounts made by an institution (Phase 15.3, ADR 030)
ALTER TABLE users ADD CONSTRAINT users_temporary_password_ck CHECK (
  must_change_password = (temporary_password_expires_at IS NOT NULL) AND (NOT must_change_password OR password_hash IS NOT NULL));
ALTER TABLE users ADD CONSTRAINT users_terms_ck CHECK (
  (terms_version IS NULL) = (terms_accepted_at IS NULL) AND (must_change_password OR terms_accepted_at IS NOT NULL));
ALTER TABLE content_flags ADD CONSTRAINT content_flags_target_ck
  CHECK (num_nonnulls(report_id, comment_id, image_id, initiative_id, target_user_id) = 1);

-- partial uniques
CREATE UNIQUE INDEX report_assignments_one_active ON report_assignments (report_id) WHERE ended_at IS NULL;
CREATE UNIQUE INDEX memberships_one_active ON institution_memberships (user_id, institution_id) WHERE revoked_at IS NULL;
-- field work (Phase 14.4)
CREATE UNIQUE INDEX worker_invitations_one_open ON worker_invitations (institution_id, email) WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE UNIQUE INDEX work_tasks_one_active ON work_tasks (report_id) WHERE state IN ('OPEN', 'SUBMITTED', 'RETURNED');
ALTER TABLE worker_invitations ADD CONSTRAINT worker_invitations_email_lower_ck CHECK (email = lower(email));
ALTER TABLE worker_invitations ADD CONSTRAINT worker_invitations_closed_once_ck CHECK (accepted_at IS NULL OR revoked_at IS NULL);
ALTER TABLE worker_invitations ADD CONSTRAINT worker_invitations_accepted_ck CHECK ((accepted_at IS NULL) = (accepted_by_id IS NULL));
ALTER TABLE work_tasks ADD CONSTRAINT work_tasks_submitted_ck CHECK (state NOT IN ('SUBMITTED', 'APPROVED') OR submitted_at IS NOT NULL);
ALTER TABLE work_tasks ADD CONSTRAINT work_tasks_reviewed_ck CHECK (state NOT IN ('RETURNED', 'APPROVED') OR (reviewed_at IS NOT NULL AND reviewed_by_id IS NOT NULL));
ALTER TABLE work_tasks ADD CONSTRAINT work_tasks_cancelled_ck CHECK ((state = 'CANCELLED') = (cancelled_at IS NOT NULL AND cancel_reason IS NOT NULL));
ALTER TABLE report_images ADD CONSTRAINT report_images_work_task_kind_ck CHECK (work_task_id IS NULL OR kind = 'RESOLUTION');
-- Web Push (Phase 14.6): the outbox indexes stay small, since a row leaves them within seconds
CREATE INDEX notifications_push_pending ON notifications (created_at) WHERE push_pending;
CREATE INDEX official_announcements_push_pending ON official_announcements (published_at) WHERE push_pending AND published_at IS NOT NULL;
ALTER TABLE push_subscriptions ADD CONSTRAINT push_subscriptions_endpoint_https CHECK (endpoint ~ '^https?://');
CREATE UNIQUE INDEX content_flags_one_open ON content_flags
  (reporter_id, report_id, comment_id, image_id, initiative_id, target_user_id) NULLS NOT DISTINCT
  WHERE status = 'OPEN';

-- append-only tables
CREATE FUNCTION forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END $$;
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER status_history_append_only BEFORE UPDATE OR DELETE ON report_status_history
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
```

**Reports are never hard-deleted by the application.** The append-only triggers fire for every role, including table owners and cascaded deletes, so a hard delete of a report would fail anyway. For author-deleted reports, the purge job therefore **scrubs** content after 30 days instead of deleting rows: title, description, address text and search text are replaced, and the images are deleted from storage and their rows removed. History and audit references stay intact. The app role has no DELETE privilege on `reports`, `report_status_history` or `audit_logs` (§12).

Partial indexes and `NULLS NOT DISTINCT` may become expressible in Prisma's schema. Until that is verified for 7.10.1, they stay in SQL. The Phase 2 checklist includes running `prisma migrate diff` to confirm these objects cause no drift.

---

## 6. Query patterns and index justification

### 6.1 Hot queries

| Query | Shape | Index used |
|---|---|---|
| City feed, newest, status filter | `WHERE city_id=$1 AND content_state='VISIBLE' AND status = ANY($2) ORDER BY created_at DESC, id DESC LIMIT 20` with a keyset cursor | `reports_city_status_created` |
| Category filter | `… AND category_id = $3 …` | `reports_city_category_created` |
| Map bbox | `WHERE latitude BETWEEN $1 AND $2 AND longitude BETWEEN $3 AND $4 AND content_state='VISIBLE' [filters] LIMIT 2001` | `reports_lat_lng` (range on lat, filter on lng) |
| Nearby | bbox prefilter (radius → degree deltas) + haversine `ORDER BY distance` | `reports_lat_lng` |
| Recently resolved | `WHERE city_id=$1 AND resolved_at IS NOT NULL ORDER BY resolved_at DESC` | `reports_city_resolved` |
| Most supported | `… ORDER BY (upvote_count - downvote_count) DESC, upvote_count DESC, created_at DESC` | city/status index plus sort. City-sized sets (≤ 10⁴) sort quickly. Add an expression index only if `EXPLAIN` shows a need. |
| Search | `WHERE city_id=$1 AND search_text ILIKE '%'||$q||'%' ORDER BY similarity(search_text,$q) DESC` | `reports_search_trgm` (GIN supports ILIKE) |
| Similar reports | bbox ≈ 250 m + same city + category family + recent/open, then `similarity()` on ≤ ~50 rows | `reports_lat_lng` |
| Staff queue | `WHERE city_id=$1 AND status = ANY(active) ORDER BY priority_expr DESC` with offset pagination and a total | `reports_city_status_created`. The priority expression is computed per row on the filtered set. |
| My vote state on a page | `WHERE user_id=$1 AND report_id = ANY($ids)` | PK `(report_id, user_id)` |
| Unread count | `WHERE user_id=$1 AND read_at IS NULL` | partial unread index |
| Profile stats and recognition facts (Phase 12.3) | one row: `count(*) FILTER (…)` over `reports WHERE author_id=$1 AND NOT is_anonymous_public`, plus scalar subqueries over `resolution_feedback` (accepted, on visible reports), `citizen_initiatives` (completed, organised) and `initiative_supports` | `reports_author_id_client_submission_id_key` (leading `author_id`). The three small tables are scanned: 0.28 ms execution on the demo data (`EXPLAIN ANALYZE`, 2026-12-06). Add `user_id` / `organizer_id` indexes when those tables grow past what a scan handles quickly. No new table (ARCHITECTURE §10.4). |

**N+1 avoidance:** list endpoints fetch reports, then batch the related data in fixed extra queries (first image per report, my votes, saved flags, category and city from in-memory caches). Never per-row queries. Integration tests assert a fixed query count for the feed, using the Prisma query log in test.

**Validation:** Phase 7 runs `EXPLAIN (ANALYZE, BUFFERS)` for every row above against a ×10 seed (≈ 3,600 reports) and a synthetic 100k-report dataset. The plans and timings go into `docs/PERFORMANCE.md`. Indexes that are not used are dropped.

### 6.2 Keyset cursors

Cursor = base64url(JSON `{ sortValue, id }`) where the sort value is defined per sort mode. The server validates its shape with zod. Cursors are opaque but not secret, so they never encode authorization.

### 6.3 Search normalisation

`normalizeForSearch(text)` in `packages/shared` (used by API writes **and** queries):

1. Transliterate Serbian Cyrillic to Latin (`љ→lj, њ→nj, џ→dž, ђ→đ, ћ→ć, ч→č, ш→š, ж→ž`, …).
2. Lower-case (locale-independent).
3. `đ → dj` (đ has no Unicode decomposition), then NFD and strip combining marks (č/ć→c, š→s, ž→z).
4. Collapse whitespace and strip punctuation except digits.

So "Džemala Bijedića", "dzemala bijedica" and "Џемала Биједића" all match.

---

## 7. Denormalisation register

| Field | Why | Maintained by | Safety net |
|---|---|---|---|
| `reports.upvote_count`, `downvote_count` | Feed cards and sorting without per-row aggregation | Vote transaction: lock the report row, apply the delta (§8) | Nightly reconciliation job logs drift. Concurrency tests assert counts equal the `report_votes` aggregate. |
| `reports.comment_count` | Card display | Comment create and delete (visible only) in the same transaction | Same job |
| `reports.follower_count` | "N prati" display, notification sizing | Follow and unfollow transaction | Same job |
| `reports.resolved_at` | Analytics and "recently resolved" without scanning history | Lifecycle transaction (set on RESOLVED, cleared on REOPENED) | Derivable from history. The test compares them. |
| `reports.first_response_at` | "Awaiting first response" KPI | First staff lifecycle action (status, triage, assignment or official comment) | Derivable from history and audit |
| `reports.status_changed_at` | Age-in-status displays | Lifecycle transaction | Equals the latest history row |
| `reports.search_text` | Trigram search with transliteration | Service on create and edit | Rebuild script |
| `news_articles.city_id` | Simple city filtering | Copied from the source | — |
| `citizen_initiatives.support_count`, `participant_count` (P2) | Same as votes | Same as votes | Same job |

---

## 8. Transactions catalogue

| Operation | Steps (one transaction unless noted) | Concurrency control |
|---|---|---|
| **Create report** | Validate category, city and bbox. Insert the report (number from sequence). Attach PENDING images owned by the author (UPDATE … WHERE uploader_id=$me AND state='PENDING' AND expires_at > now(); the affected count must equal the requested count). Insert the history row (null → SUBMITTED). Insert the author follow. Write the audit row. | UQ `(author_id, client_submission_id)` makes retries return the existing report |
| **Edit report** | `UPDATE … WHERE id=$1 AND author_id=$me AND status='SUBMITTED' AND content_state='VISIBLE'`. Recompute `search_text`. Audit. | The conditional update means a status change in between gives 0 rows, which returns 409 |
| **Vote / change / remove** | `SELECT id, status FROM reports WHERE id=$1 FOR UPDATE`. Check that the status is votable and the voter is not the author. Read the existing vote. Upsert or delete. Apply the counter deltas. | The row lock serialises votes per report (cheap: votes per report are low-frequency). PK prevents duplicates even if logic regresses. |
| **Comment** | Insert the comment. Increment `comment_count`. If official, set `first_response_at` when null. Create notifications (author, followers, parent author) with dedupe keys. | — |
| **Status change** | `UPDATE reports SET status=$to, … WHERE id=$1 AND status=$expected`. If 0 rows, return 409. Insert history. Attach evidence images. Set `resolved_at`, `resolution_cycle` and `first_response_at`. For DUPLICATE: validate the canonical (same city, not a duplicate) and move followers. Create notifications. Audit. Invalidate the analytics cache after commit. | Optimistic (expected status) |
| **Assign** | End the active assignment (`ended_at`). Insert the new one (the partial unique guards against races). Set `first_response_at`. Notify the institution's members. Audit. | Partial UQ violation → 409 |
| **Resolution feedback** | Check `status=RESOLVED`, the cycle and the 30-day window. Insert (UQ per cycle). Notify the assigned institution's staff if NOT_RESOLVED. | UQ |
| **Accept reopen** | Mark the feedback ACCEPTED. Perform RESOLVED → REOPENED with `feedback_id` (same transaction as a status change). | Optimistic on both rows |
| **Moderation hide** | Set `content_state=HIDDEN` plus the reason fields. Resolve related open flags. Quarantine the storage object (for images). Notify the author. Audit. Storage moves happen after commit, with a compensating retry job on failure. | — |
| **Invite / accept a worker** (Phase 14.4) | Invite: revoke the open invitation to the address, insert the new one, audit; the e-mail goes out after commit. Accept: `SELECT … FROM worker_invitations WHERE token_hash=$1 FOR UPDATE`, check open, unexpired, address and verification, insert the `WORKER` membership, mark the invitation accepted, audit. | Row lock on the invitation; partial UQs on open invitations and active memberships |
| **Give a field task** | Lock the report (`FOR UPDATE`), check the assignment, `expectedStatus` and the worker's membership, insert the task, optionally change the status to IN_PROGRESS (the status-change path), notify the worker, audit. | Report row lock; the one-active-task partial UQ → 409 |
| **Submit a field task** | Lock the task, release photos left out, claim the new ones (`UPDATE report_images SET work_task_id=$task, expires_at=NULL, position=… WHERE id = ANY($ids) AND uploader_id=$me AND state='PENDING' AND kind='RESOLUTION' AND (unclaimed and unexpired, or already this task's)`; the count must match), set SUBMITTED, notify, audit. | Task row lock |
| **Approve a field task** | Lock the report, then the task; check SUBMITTED; change the status to RESOLVED through the status-change path with `expectedStatus` (its evidence: the task's photos); store the history id on the task, set APPROVED, notify, audit. | Report then task row locks (the order of every status change), so a second approval sees APPROVED → 409 |
| **Cancel field tasks** | `UPDATE work_tasks SET state='CANCELLED' … WHERE state IN (active) AND …` (by task, by report, or by membership), release their photos to the expiry purge, notify, audit. Runs inside the status change, assignment, membership revocation or account deletion that caused it. | The conditional update |
| **Make a worker's account** (Phase 15.3, ADR 030) | Check the address is free; insert the user (`must_change_password`, the expiry, `provisioned_by_institution_id`), insert the `WORKER` membership, withdraw open invitations to the address, audit. The temporary password is hashed before the transaction and returned only in the answer. | UQ on `users.email` (a race → 409 `EMAIL_TAKEN`) |
| **First password / new temporary password** (ADR 030) | `UPDATE users … WHERE id=$1 AND must_change_password` (the new hash, the flag, the expiry, and for the first password the terms), then revoke sessions (all but the current one for the first password; all for a new temporary one), audit. | The conditional update: 0 rows → 409 |
| **Grant / revoke membership or role** | Insert or update the membership or role. Revoke the target's sessions. Audit. | Last-super-admin check inside the transaction (`SELECT … FOR UPDATE` on super admins) |
| **Delete account** | Anonymise the user (§9). Delete sessions, tokens, notifications, saved, follows, preferences, push subscriptions and push preferences. Revoke memberships. Audit. | — |
| **Push outbox** (Phase 14.6) | `UPDATE notifications SET push_pending = false WHERE id IN (SELECT id … WHERE push_pending ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED) RETURNING …` (and the same for published announcements), then send outside the transaction. | `SKIP LOCKED`: two loops never take the same row; a row is sent at most once |
| **Sign out, revoke sessions** | Revoke the session(s) and delete their push subscriptions in the same transaction: one session on sign-out or „Odjavi"; all but the current one on „Odjavi sve ostale uređaje", a password change or a reset. | Conditional `UPDATE … WHERE revoked_at IS NULL` |

All transactions use READ COMMITTED (the PostgreSQL default) with explicit locks where listed, and a 10 s timeout.

---

## 9. Deletion, retention and archival

| Data | Rule |
|---|---|
| User account deletion | **Anonymise in place**: email → `deleted+{id}@deleted.invalid`, display name → "Bivši korisnik", password hash → an unusable random value, avatar removed, `status=DELETED`, `deleted_at` set. Sessions, tokens, notifications, saved reports, follows and preferences are deleted. Memberships are revoked. Reports, comments and votes stay as a civic record attributed to "Bivši korisnik" (the user may delete their own comments first). |
| Reports | The author may soft-delete while SUBMITTED (`content_state=DELETED`). After 30 days the content is **scrubbed** (text replaced, images deleted). The row and its history remain. Moderated reports stay HIDDEN (kept for accountability, visible to the author with the reason). The application never hard-deletes report rows. |
| Comments | An author delete blanks the body in API output and keeps the row for thread integrity. The body is purged after 30 days. A moderated comment is HIDDEN. |
| Images | PENDING expire after 24 h and are purged. QUARANTINED stay in private storage for 30 days, then are purged. A field task holds its photos without expiry; cancelling the task, or leaving a photo out of a re-submission, makes it expire at once. |
| Worker invitations (Phase 14.4) | Kept with the institution as the record of who invited whom (accepted, revoked and expired ones too). No purge yet. |
| Worker accounts made by an institution (Phase 15.3) | Removing the worker before their first sign-in anonymises the account as in account deletion, in the same transaction as the membership's revocation (ADR 030). An account in use stays its person's. |
| Sessions / auth tokens | Purged 7 days after expiry or use. Session IPs are therefore retained ≤ ~30 days. |
| Notifications | Read notifications are purged after 180 days |
| Push subscriptions (Phase 14.6) | Deleted when the push service answers 404 or 410, after 15 failures in a row with no success for 7 days, on signing out of that session, on revoking sessions, and with the account. At most 10 per person. |
| Push daily marks | Deleted after 7 days by the hourly morning-summary job |
| News articles | Purged after 90 days (headline cache only) |
| Geocode cache | Purged at `expires_at` |
| Air quality readings (Phase 14.2) | Only the latest reading per station. Each refresh replaces it and deletes stations that left the city's box (WAQI's terms: no archive). |
| Audit logs | Append-only. Retained 3 years, then archived by an operator using DB-level tooling outside the app. Never editable via the application. |
| Content flags | Retained 2 years after resolution |

FK on-delete conventions: **CASCADE** for owned children (votes, follows, saved, comments). It is declared for integrity, but reports and users are never hard-deleted by the application. **RESTRICT** for reference data (cities, categories and institutions are deactivated, not deleted) and for actor references (users are never deleted). **SET NULL** for optional context links.

---

## 10. Time handling

- The database stores `timestamptz`, and Node sends `Date` objects (UTC). The API returns ISO 8601 with `Z`.
- Business "days" (analytics buckets, "today" counters, age in days) use the **city time zone**: `date_trunc('day', created_at AT TIME ZONE c.timezone)`.
- Durations (resolution time) are computed in SQL as `EXTRACT(EPOCH FROM resolved_at - created_at)` and formatted client-side ("3 dana 4 h").
- Tests inject a clock (`core/time`). Fixture datasets use fixed timestamps, including a DST transition (last Sunday of March and October) for bucketing tests.

---

## 11. Spatial notes

See ARCHITECTURE §12 for the PostGIS path. Location validation, in order: (1) inside the selected city's bbox, otherwise check other cities' bboxes and suggest switching, otherwise 422 "izvan područja pokrivenosti"; (2) admin-unit suggestion via point-in-polygon when the city's units have boundaries, otherwise the nearest unit centre within 1.5 km, otherwise null. The user and staff can correct the unit.

---

## 12. Migrations, roles and environments

- `prisma migrate dev` (local) creates migrations. Hand edits add §5 SQL. Migrations are reviewed in PRs.
- `prisma migrate deploy` runs in CI/CD against staging and production, using the **migrator** role.
- Prisma 7 specifics: `prisma.config.ts` holds `datasource.url = env("MIGRATOR_DATABASE_URL")` (the CLI connects as the owner), the schema path and the seed command. `migrate dev` no longer seeds or generates, so the scripts call `prisma generate` and `prisma db seed` explicitly. `env()` throws when the variable is missing, so the Docker build passes a placeholder URL to `prisma generate` (nothing connects).
- **Hosted demo** (Neon, ADR 024): migrations run when the container starts and one is pending (`prisma migrate deploy` from `apps/api/scripts/prepare-production.ts`), as Neon's database owner. They must stay backward compatible with the version still serving (`OPERATIONS.md` §2).
- **Roles** (locally created by `docker/postgres/init/01-roles-and-databases.sh`):

| Role | Privileges | Used by |
|---|---|---|
| `mojgrad_migrator` | Owner of schema `public`: DDL | `prisma migrate deploy`, seed |
| `mojgrad_app` | CONNECT; USAGE on `public`; SELECT/INSERT/UPDATE/DELETE on tables; **no UPDATE/DELETE on `audit_logs` and `report_status_history`; no DELETE on `reports` and `users`**; USAGE on sequences; full rights on schemas `pgboss` and `ratelimit` | The API at runtime |
| `mojgrad_readonly` | SELECT (optional, not created) | Ad-hoc analysis, backups verification |

- **On Neon** there is no superuser and no init script. Neon's owner role (for example `neondb_owner`) owns the database and plays the migrator. The container's start step logs in as the owner and, when `MOJGRAD_APP_PASSWORD` is set: creates `mojgrad_app` (or sets its password when it cannot sign in with the configured one); grants CONNECT and TEMPORARY on the database, USAGE on `public` and default privileges for tables, sequences and functions the owner creates later; creates the schemas `pgboss` and `ratelimit` (owned by the owner) with USAGE and CREATE for `mojgrad_app`, which then owns the tables it creates there; sets the role's timeouts; and, when the tables exist but `mojgrad_app` cannot read `users` (a restore with `--no-privileges`, or migrations that ran before the role existed), re-applies the init migration's grants and revocations. The run is idempotent and repeats on every start.
- Databases: `mojgrad_dev`, `mojgrad_test` (reset per test run), `mojgrad_e2e` (seeded deterministically), and on Neon `mojgrad_demo` (the hosted demo; the `_demo` suffix is what the seed's and the reset command's guards look for).

---

## 13. Seed and demo data plan

Seeds are TypeScript scripts (`apps/api/prisma/seed/`) driven by a **deterministic PRNG** (fixed seed), so screenshots and E2E runs are reproducible. **Hosted demo guard:** a database counts as hosted when `NODE_ENV=production` or its name ends with `_demo`. Then the seed needs `--allow-production-seed` and `SEED_DEMO_PASSWORD` (at least 12 characters, not the repository's local demo password), so the public demo's accounts never use a password published in the repository. `--if-empty` (the container's first start) seeds only a database without cities. `--fresh` empties the tables first and accepts only `*_dev`, `*_test`, `*_e2e` and, when hosted, `*_demo` databases. `npm run demo:reset` wraps `--fresh` for the hosted demo (`PRESENTATION.md` §2). The bundled seed (`dist/seed.mjs`) is the same code.

| Dataset | Content |
|---|---|
| Cities (11) | Real names, codes, grammatical forms (`DESIGN_SYSTEM.md` §1.4), approximate centre, bbox and zoom (to verify against OSM during Phase 2), `timezone`. Brčko has `kind=DISTRICT`. |
| Administrative units | Sarajevo: Centar, Stari Grad, Novo Sarajevo, Novi Grad (MUNICIPALITY) with 3–4 local communities each. Other cities: 5–8 local communities each. Marked in docs as a **representative subset, not an official registry**. Names to verify against official city sources. No boundaries initially (licensing). |
| Categories (17) | The spec list, grouped into 8 families with icons, default severity and safety hints |
| Institutions | Per city: a city administration (`CITY_ADMINISTRATION`) plus 1–2 service bodies with **generic simulated names** ("Služba za javnu rasvjetu — Sarajevo", "Komunalna služba — Tuzla"). `verification=SIMULATED`. Sarajevo also gets one per-municipality body. Departments per institution. |
| Users | 1 Super Admin, 2 moderators, staff per city (Sarajevo 4 including one institution admin; others 1–2), about 60 citizens spread across cities. Display names are fictional. Credentials are **test values for local dev only**, recorded in `apps/api/prisma/seed/README.md`, never in production. |
| Reports | **≈ 360** (spec minimum 100): Sarajevo 90, Banja Luka 45, Tuzla 40, Mostar 35, Zenica 30, Bihać 25, Bijeljina 25, Brčko 20, Prijedor 20, Doboj 15, Trebinje 15. Spread over the last 12 months. Locations are curated neighbourhood anchor points per city plus a jitter of ≤ 400 m (no bulk geocoding, which Nominatim forbids). Address text comes from a curated street list per city. Text comes from per-category Bosnian templates with variation. |
| Lifecycles | Each report's history is generated by **replaying transitions through the real state machine** (`packages/shared/lifecycle.ts`), so the seed can never contain an illegal history. Target mix: about 30% resolved, 12% in progress or planned, 15% verified, 10% under review, 18% submitted, 8% rejected, 4% duplicate, 3% reopened. |
| Engagement | Votes (long-tail distribution), comments including official responses, follows, saves, resolution feedback (confirmations and a few NOT_RESOLVED, some accepted, which triggers REOPENED) |
| Notifications | Generated from the replayed events for demo citizens |
| Images | Default: none. Cards use the category media placeholder. Optional: a small set of CC0/CC-BY illustrative photos with stored attribution, labelled "Ilustrativna fotografija", only after the owner approves the downloads. |
| News | Labelled demo items per city (`is_demo`, titles prefixed with the "Demo" badge in the UI, fictional content), plus simulated official announcements: per city some in force, upcoming and ended (the notice board's groups, ARCHITECTURE §10.5) and, since Phase 14.3, one without dates. Real sources are seeded **inactive**, with verified feed URLs and their permission status. |
| Field work (Phase 14.4, `seed/work.ts`) | Five fictional workers (`@demo.mojgrad.local`) with `WORKER` memberships in Gradska uprava, Komunalna služba, Služba za javnu rasvjetu and Služba za ceste i saobraćaj — Sarajevo, and Komunalna služba — Tuzla, granted by the institution's admin where it has one, otherwise by the Super Admin. Each gets up to two **open** tasks on its institution's most recently confirmed demo reports, given by one of its officers, with due times 2–3 days ahead and a WORK_TASK_ASSIGNED notification. No submitted, returned or approved tasks: those need completion photos, and the seed has none (ADR 026). Runs once; `--fresh` rebuilds it. |
| City leadership (Phase 14.5) | Two fictional leaders (`@demo.mojgrad.local`) with `LEADERSHIP` memberships granted by the Super Admin: one in Gradska uprava — Sarajevo (the whole city), one in Općinske službe — Centar (opens on Centar). |
| Initiatives (Phase 12.1, `seed/initiatives.ts`) | 17, all `is_demo`: Sarajevo, Tuzla and Banja Luka get three each (a scheduled clean-up endorsed by the city's coordinating institution, which is `SIMULATED` so the UI shows „Simulacija"; a tree planting still collecting support; a completed playground repair), the other eight cities one volunteering initiative each. The rest show „Nije službeno odobreno". Supports (89) and sign-ups (69) are real rows of demo citizens and the counters are set from them. Organiser updates are included; no photos. Seeded only while no demo initiative exists (`--fresh` rebuilds). |

**Honesty markers:** a global banner in `DEMO_MODE` ("Demo verzija — prijave, institucije i aktivnosti su simulirane"), a "Simulacija" badge on institutions, a "Simulirani podaci" footnote on report pages in demo mode, and "Demo" on demo news.

---

## 14. Backup and recovery

What the hosted demo actually has (Phase 13). The procedures are in `OPERATIONS.md` §6.

| Item | Policy |
|---|---|
| Point-in-time restore | Neon's history on the free plan: restore a branch to an earlier moment within the plan's window (check the current window in Neon's console) |
| Logical backups | `pg_dump -Fc` as the owner role, without the schemas `pgboss` and `ratelimit` (their tables belong to `mojgrad_app`, so the owner cannot read them, and they hold only the job queue and rate counters that rebuild themselves), with `--no-owner --no-privileges`. Taken by hand before each presentation and before risky deploys, kept off the server. Not scheduled. |
| Media | Rows of `media_objects`, so they are in the same dump and the same point-in-time history |
| Restore | `pg_restore --no-owner --no-privileges` into an empty database, then the container's start step repairs the runtime role's grants. Verified 2026-12-06 on a local Postgres 17 copy: 420 KB dump of the full demo data, identical row counts in ten tables, grants repaired (append-only and no-delete restrictions back), smoke test green. |
| Targets | No formal RPO/RTO for the demo. A presentation-day restore takes minutes: the dump is small. |

Not built (earlier plan, still the target for a real deployment): scheduled encrypted dumps with 7 daily / 4 weekly / 6 monthly retention, PITR with RPO ≤ 15 min on a paid plan, and a monthly restore drill.

---

## 15. Mapping to the spec's suggested entities (spec §26)

| Spec entity | This design |
|---|---|
| User, Session | `users`, `sessions` (+ `auth_tokens`) |
| City | `cities` |
| Municipality, Settlement | `administrative_units` (types MUNICIPALITY, CITY_AREA, LOCAL_COMMUNITY, SETTLEMENT) |
| MunicipalDepartment | `departments` (belongs to an institution) |
| CityStaffMembership | `institution_memberships` (city derived from the institution) |
| Category | `categories` |
| Report, ReportImage, ReportVote, ReportComment, ReportStatusHistory, ReportAssignment, SavedReport, ReportFollower | same names, plural snake_case tables |
| Notification | `notifications` (+ `notification_preferences`) |
| NewsSource, NewsArticle | `news_sources`, `news_articles` (+ `official_announcements`) |
| CitizenInitiative, InitiativeSupport, InitiativeParticipant | same (+ `initiative_images`, `initiative_updates`) (P2) |
| ModerationReport | `content_flags` |
| AuditLog | `audit_logs` |
| *(new)* | `institutions`, `institution_jurisdictions`, `institution_categories` (Addendum A); `resolution_feedback` (spec §10); `geocode_cache` (provider policy) |
