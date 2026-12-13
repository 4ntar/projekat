// The authorization matrix (docs/TESTING.md §4.3): one row per /api/v1 route with the access level
// it must have and a probe request. matrix.int.test.ts sends the probe as every actor archetype and
// checks the status: actors the access level refuses get the route-level refusal, the others get the
// probe's outcome. The completeness test fails when a route has no row, a row has no route, or a
// route's declared `auth` differs from the access level written here. Adding or opening up a route
// therefore means adding or changing its row on purpose (docs/API_DESIGN.md §4).
import type { AuthRequirement } from "../../src/core/http/define-route.ts";

export type Access = AuthRequirement;

/** `firstSignIn`: a field worker whose account the institution made and who has not chosen their own password yet (ADR 030). */
export const ARCHETYPES = ["guest", "unverified", "citizen", "suspended", "officer", "worker", "firstSignIn", "leader", "moderator", "superAdmin"] as const;
export type Archetype = (typeof ARCHETYPES)[number];

export interface Outcome {
  status: number;
  /** Problem Details `code`; omitted for successful responses. */
  code?: string;
}

export interface Probe {
  /** Path parameters. Unset ones are filled by name: `…Id` → MISSING_ID, slugs → MISSING_SLUG, `number` → MISSING_NUMBER. */
  params?: Record<string, string>;
  query?: Record<string, string>;
  /** JSON body for unsafe methods (none when unset). */
  body?: object;
  /** What an actor that the access level lets through gets. */
  pass: Outcome;
  /** Archetypes that the access level lets through but a service-level rule refuses (or answers differently). */
  passFor?: Partial<Record<Archetype, Outcome>>;
  /** The request ends the caller's session (sign-out): send it from a throwaway session. */
  freshSession?: boolean;
}

export interface MatrixRow {
  access: Access;
  probe: Probe;
  /** The route answers an account that must still choose its own password (ADR 030): only the first-password step. */
  beforeFirstPassword?: true;
}

/** A well-formed UUIDv7 that no fixture ever gets. */
export const MISSING_ID = "0190a000-0000-7000-8000-000000000000";
export const MISSING_SLUG = "nema-takvog";
export const MISSING_NUMBER = "999999";

/** Strict request schemas refuse unknown keys (the mass-assignment defence), so this never reaches a handler. */
export const UNKNOWN_FIELD_BODY = { nepoznatoPolje: true };

const VALIDATION_FAILED: Outcome = { status: 400, code: "VALIDATION_FAILED" };
const NOT_FOUND: Outcome = { status: 404, code: "NOT_FOUND" };

/** Read-only call; the status the route answers with when it may run. */
const ok = (status = 200): Probe => ({ pass: { status } });
/** A body with an unknown field: validation refuses it, so nothing changes. */
const unknownField: Probe = { body: UNKNOWN_FIELD_BODY, pass: VALIDATION_FAILED };
/** Path parameters that name nothing: the service loads the resource and answers 404. */
const missing: Probe = { pass: NOT_FOUND };
/** Required query parameters left out. */
const noQuery: Probe = { pass: VALIDATION_FAILED };
/** Uploads accept only multipart/form-data, so a JSON body is refused before any file handling. */
const jsonInsteadOfMultipart: Probe = { body: UNKNOWN_FIELD_BODY, pass: { status: 415, code: "UNSUPPORTED_MEDIA_TYPE" } };
/** Citizen writes need a verified e-mail also where the route only asks for a signed-in user. */
const UNVERIFIED_REFUSED = { unverified: { status: 403, code: "EMAIL_NOT_VERIFIED" } } as const;
/** Citizen actions are never an institution's account's (ADR 029): staff, workers and leadership get 403 INSTITUTION_ACCOUNT. */
const INSTITUTION_ACCOUNT: Outcome = { status: 403, code: "INSTITUTION_ACCOUNT" };
const CITIZENS_ONLY = { ...UNVERIFIED_REFUSED, officer: INSTITUTION_ACCOUNT, worker: INSTITUTION_ACCOUNT, leader: INSTITUTION_ACCOUNT } as const;

const row = (access: Access, probe: Probe): MatrixRow => ({ access, probe });

export const MATRIX: Record<string, MatrixRow> = {
  // meta and auth
  "GET /meta": row("public", ok()),
  "GET /auth/session": row("public", ok()),
  "POST /auth/register": row("public", unknownField),
  "POST /auth/login": row("public", unknownField),
  // Google sign-in is off in tests: the API answers 404, and Google's redirect target sends the browser
  // back to the sign-in page with an error.
  "GET /auth/google/start": row("public", { pass: NOT_FOUND }),
  "GET /auth/google/callback": row("public", { pass: { status: 302 } }),
  "GET /auth/google/signup": row("public", { pass: NOT_FOUND }),
  "POST /auth/google/signup": row("public", unknownField),
  "POST /auth/logout": row("public", { freshSession: true, pass: { status: 204 } }),
  "POST /auth/verify-email": row("public", unknownField),
  "POST /auth/verify-email/resend": row("public", unknownField),
  "POST /auth/forgot-password": row("public", unknownField),
  "POST /auth/reset-password": row("public", unknownField),
  // ADR 030: the one route besides the public session and sign-out that a made account answers before its first password.
  "POST /auth/first-password": { ...row("user", unknownField), beforeFirstPassword: true },

  // own account
  "GET /users/me": row("user", ok()),
  "PATCH /users/me": row("user", unknownField),
  "PUT /users/me/password": row("user", unknownField),
  "GET /users/me/sessions": row("user", ok()),
  "DELETE /users/me/sessions/{sessionId}": row("user", missing),
  "DELETE /users/me/sessions": row("user", ok(204)),
  "DELETE /users/me": row("user", unknownField),
  "GET /users/me/recognitions": row("user", ok()),
  "GET /users/{userId}": row("public", missing),

  // cities and catalogue
  "GET /cities": row("public", ok()),
  "GET /cities/{citySlug}": row("public", missing),
  "GET /categories": row("public", ok()),

  // reports
  "GET /reports": row("public", noQuery),
  "GET /cities/{citySlug}/reports": row("public", missing),
  "GET /reports/map": row("public", noQuery),
  "GET /reports/similar": row("user", noQuery),
  "GET /reports/ref/{number}": row("public", missing),
  "POST /reports": row("verified", unknownField),
  "GET /reports/{reportId}": row("public", missing),
  "PATCH /reports/{reportId}": row("user", unknownField),
  "DELETE /reports/{reportId}": row("user", missing),
  "POST /reports/{reportId}/images": row("user", unknownField),
  "DELETE /reports/{reportId}/images/{imageId}": row("user", missing),
  "GET /users/me/reports": row("user", ok()),

  // engagement
  "PUT /reports/{reportId}/vote": row("user", unknownField),
  "DELETE /reports/{reportId}/vote": row("user", { ...missing, passFor: CITIZENS_ONLY }),
  "PUT /reports/{reportId}/follow": row("user", missing),
  "DELETE /reports/{reportId}/follow": row("user", missing),
  "PUT /reports/{reportId}/save": row("user", missing),
  "DELETE /reports/{reportId}/save": row("user", missing),
  "GET /reports/{reportId}/comments": row("public", missing),
  "POST /reports/{reportId}/comments": row("user", unknownField),
  "PATCH /comments/{commentId}": row("user", unknownField),
  "DELETE /comments/{commentId}": row("user", missing),

  // initiatives
  "GET /initiatives": row("public", noQuery),
  "POST /initiatives": row("verified", unknownField),
  "GET /initiatives/{initiativeId}": row("public", missing),
  "PATCH /initiatives/{initiativeId}": row("user", unknownField),
  "POST /initiatives/{initiativeId}/updates": row("user", unknownField),
  "PUT /initiatives/{initiativeId}/support": row("verified", missing),
  "DELETE /initiatives/{initiativeId}/support": row("verified", missing),
  "PUT /initiatives/{initiativeId}/participation": row("verified", missing),
  "DELETE /initiatives/{initiativeId}/participation": row("verified", missing),
  "PUT /initiatives/{initiativeId}/endorsement": row("user", unknownField),
  "DELETE /initiatives/{initiativeId}/endorsement": row("user", missing),

  // lifecycle (staff actions are city-scoped again in the service: T-AUTHZ-CITY-*)
  "PATCH /reports/{reportId}/status": row("staff", unknownField),
  "PATCH /reports/{reportId}/triage": row("staff", unknownField),
  "PUT /reports/{reportId}/assignment": row("staff", unknownField),
  "DELETE /reports/{reportId}/assignment": row("staff", missing),
  "POST /reports/{reportId}/resolution-feedback": row("user", unknownField),
  "POST /reports/{reportId}/resolution-feedback/{feedbackId}/review": row("staff", unknownField),

  // workspace
  "GET /workspace/context": row("staff", ok()),
  "GET /workspace/overview": row("staff", noQuery),
  "GET /workspace/map": row("staff", noQuery),
  "GET /workspace/reports": row("staff", noQuery),
  "GET /workspace/reopen-requests": row("staff", noQuery),

  // media
  "POST /uploads/images": row("user", jsonInsteadOfMultipart),
  "POST /initiatives/images": row("verified", jsonInsteadOfMultipart),

  // geocoding
  "GET /geocode/search": row("public", noQuery),
  "GET /geocode/reverse": row("public", noQuery),

  // institutions
  "GET /institutions": row("public", ok()),
  "GET /institutions/{slug}": row("public", missing),

  // analytics
  "GET /analytics/cities/{citySlug}/summary": row("public", missing),
  "GET /cities/{citySlug}/analytics": row("public", missing),
  "GET /analytics/cities/{citySlug}/timeseries": row("public", missing),
  "GET /analytics/cities/{citySlug}/categories": row("public", missing),
  "GET /analytics/cities/{citySlug}/areas": row("public", missing),
  "GET /analytics/cities/{citySlug}/statuses": row("public", missing),
  "GET /analytics/cities/{citySlug}/density": row("public", missing),

  // air quality (Phase 14.2)
  "GET /air-quality/cities/{citySlug}": row("public", missing),

  // notifications
  "GET /notifications": row("user", ok()),
  "GET /notifications/unread-count": row("user", ok()),
  "POST /notifications/{notificationId}/read": row("user", missing),
  "POST /notifications/read-all": row("user", ok(204)),

  // Web Push (Phase 14.6): the person's own settings and devices. Push is off in this suite (no VAPID keys).
  "GET /push/config": row("user", ok()),
  "GET /push/settings": row("user", ok()),
  "PUT /push/preferences": row("user", unknownField),
  "POST /push/subscriptions": row("user", unknownField),
  "DELETE /push/subscriptions": row("user", unknownField),
  "POST /push/test": row("user", unknownField),

  // moderation
  "POST /moderation/flags": row("user", unknownField),
  "GET /moderation/flags": row("moderator", ok()),
  "POST /moderation/flags/{flagId}/resolve": row("moderator", unknownField),
  "POST /moderation/actions": row("moderator", unknownField),
  "GET /moderation/summary": row("moderator", ok()),

  // news and official announcements
  "GET /cities/{citySlug}/board": row("public", missing),
  "GET /news": row("public", noQuery),
  "GET /news/sources": row("public", ok()),
  "GET /institutions/{slug}/announcements": row("public", missing),
  "GET /workspace/announcements": row("staff", ok()),
  "POST /institutions/{slug}/announcements": row("staff", unknownField),
  "PATCH /institutions/{slug}/announcements/{announcementId}": row("staff", unknownField),

  // Super Admin
  "GET /admin/stats": row("superAdmin", ok()),
  "GET /admin/users": row("superAdmin", ok()),
  "PATCH /admin/users/{userId}/role": row("superAdmin", unknownField),
  "POST /admin/users/{userId}/suspend": row("superAdmin", unknownField),
  "POST /admin/users/{userId}/unsuspend": row("superAdmin", missing),
  "GET /admin/institutions": row("superAdmin", ok()),
  "PATCH /admin/institutions/{institutionId}/verification": row("superAdmin", unknownField),
  "GET /institutions/{slug}/members": row("superAdmin", missing),
  "POST /institutions/{slug}/members": row("superAdmin", unknownField),
  "DELETE /institutions/{slug}/members/{membershipId}": row("superAdmin", missing),
  "GET /admin/audit-logs": row("superAdmin", ok()),
  "GET /admin/audit-logs/export.csv": row("superAdmin", ok()),

  // field workers and tasks (Phase 14.4): staff routes refuse workers, worker routes refuse staff
  "GET /institutions/{slug}/workers": row("staff", missing),
  "POST /institutions/{slug}/worker-invitations": row("staff", unknownField),
  "POST /institutions/{slug}/worker-accounts": row("staff", unknownField),
  "POST /institutions/{slug}/workers/{membershipId}/temporary-password": row("staff", missing),
  "DELETE /institutions/{slug}/worker-invitations/{invitationId}": row("staff", missing),
  "DELETE /institutions/{slug}/workers/{membershipId}": row("staff", missing),
  "POST /worker-invitations/preview": row("public", unknownField),
  "POST /worker-invitations/accept": row("verified", unknownField),
  "GET /reports/{reportId}/work-tasks": row("staff", missing),
  "POST /reports/{reportId}/work-tasks": row("staff", unknownField),
  "GET /workspace/work-tasks": row("staff", ok()),
  "POST /work-tasks/{taskId}/approve": row("staff", unknownField),
  "POST /work-tasks/{taskId}/return": row("staff", unknownField),
  "POST /work-tasks/{taskId}/cancel": row("staff", unknownField),
  "GET /users/me/work-tasks": row("worker", ok()),
  "GET /users/me/work-tasks/{taskId}": row("worker", missing),
  "POST /users/me/work-tasks/{taskId}/submit": row("worker", unknownField),
  // the city overview (Phase 14.5, ADR 027; staff since Phase 15.2): an unknown city is not found for every actor the level lets through
  "GET /leadership/cities/{citySlug}/overview": row("overview", missing),
};

const ADMITTED: Record<Exclude<Access, "public">, readonly Archetype[]> = {
  user: ["unverified", "citizen", "officer", "worker", "firstSignIn", "leader", "moderator", "superAdmin"],
  verified: ["citizen", "officer", "worker", "leader", "moderator", "superAdmin"],
  // Super Admin is not implicitly city staff (docs/API_DESIGN.md §4): staff routes need a membership.
  // Field workers (ADR 026) and city leadership (ADR 027) carry no staff authority: every staff route refuses them.
  staff: ["officer"],
  worker: ["worker", "firstSignIn"],
  // Read-only: the city overview is the one route at this level, for leadership and staff (the „Uvid" tab, Phase 15.2);
  // a Super Admin may open any city's.
  overview: ["officer", "leader", "superAdmin"],
  moderator: ["moderator", "superAdmin"],
  superAdmin: ["superAdmin"],
};

/** The route-level refusal for an actor, or null when the access level lets the actor through. */
export function routeRefusal(entry: Pick<MatrixRow, "access" | "beforeFirstPassword">, who: Archetype): Outcome | null {
  const { access } = entry;
  if (access === "public") return null;
  if (who === "guest") return { status: 401, code: "UNAUTHENTICATED" };
  if (who === "suspended") return { status: 403, code: "ACCOUNT_SUSPENDED" };
  // Before its first password a made account reaches only the routes marked for it (ADR 030), whatever its role.
  if (who === "firstSignIn" && !entry.beforeFirstPassword) return { status: 403, code: "PASSWORD_CHANGE_REQUIRED" };
  if (ADMITTED[access].includes(who)) return null;
  return access === "verified" && who === "unverified" ? { status: 403, code: "EMAIL_NOT_VERIFIED" } : { status: 403, code: "FORBIDDEN" };
}

/** What one cell of the matrix expects. */
export const expectedOutcome = (entry: MatrixRow, who: Archetype): Outcome =>
  routeRefusal(entry, who) ?? entry.probe.passFor?.[who] ?? entry.probe.pass;

/** The concrete path for a probe, with every `{param}` filled. */
export function probePath(path: string, probe: Probe): string {
  return path.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const given = probe.params?.[name];
    if (given !== undefined) return encodeURIComponent(given);
    if (name.endsWith("Id")) return MISSING_ID;
    if (name === "number") return MISSING_NUMBER;
    return MISSING_SLUG;
  });
}
