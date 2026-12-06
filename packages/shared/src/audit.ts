// Audit trail vocabulary (docs/SECURITY.md §11.2). Shared so the API writes only these codes and the
// admin UI has a label for every one (the typed i18n keys fail the build when a label is missing).
// Not Prisma enums: the columns are text, so older rows with retired codes still read back.

export const AUDIT_ACTIONS = [
  "user.registered",
  "user.email_verified",
  "user.password_changed",
  "user.password_reset",
  "user.deleted",
  "user.suspended",
  "user.unsuspended",
  "user.role_changed",
  "user.identity_linked",
  "session.revoked_all",
  "institution.created",
  "institution.updated",
  "institution.verification_changed",
  "membership.granted",
  "membership.updated",
  "membership.revoked",
  "department.created",
  "department.updated",
  "report.created",
  "report.edited",
  "report.deleted_by_author",
  "report.status_changed",
  "report.triaged",
  "report.assigned",
  "report.unassigned",
  "report.reopen_reviewed",
  "comment.official_posted",
  "comment.official_edited",
  "moderation.flag_resolved",
  "moderation.content_hidden",
  "moderation.content_restored",
  "moderation.image_quarantined",
  "city.created",
  "city.updated",
  "admin_unit.created",
  "admin_unit.updated",
  "category.created",
  "category.updated",
  "news_source.created",
  "news_source.updated",
  "announcement.published",
  "initiative.created",
  "initiative.edited",
  "initiative.status_changed",
  "initiative.endorsed",
  "initiative.endorsement_removed",
  "config.changed",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ENTITY_TYPES = [
  "user",
  "institution",
  "membership",
  "department",
  "report",
  "comment",
  "image",
  "content_flag",
  "city",
  "admin_unit",
  "category",
  "news_source",
  "announcement",
  "initiative",
  "config",
] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export const isAuditAction = (value: string): value is AuditAction =>
  (AUDIT_ACTIONS as readonly string[]).includes(value);
export const isAuditEntityType = (value: string): value is AuditEntityType =>
  (AUDIT_ENTITY_TYPES as readonly string[]).includes(value);
