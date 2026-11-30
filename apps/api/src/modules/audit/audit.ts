// Append-only audit trail, written in the same transaction as the action (docs/SECURITY.md §11.2).
import type { Actor } from "../../core/auth/actor.ts";
import type { DbClient } from "../../core/db/database.ts";

export const AUDIT_ACTIONS = [
  "user.registered",
  "user.email_verified",
  "user.password_changed",
  "user.password_reset",
  "user.deleted",
  "user.suspended",
  "user.unsuspended",
  "user.role_changed",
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
  "config.changed",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface AuditEntry {
  action: AuditAction;
  entityType: string;
  entityId: string;
  actor?: Actor | null;
  /** For actions without a request actor (e.g. registration), the subject user. */
  actorId?: string | null;
  cityId?: string | null;
  institutionId?: string | null;
  metadata?: Record<string, unknown>;
  requestId?: string;
  ip?: string | undefined;
}

function roleSnapshot(actor: Actor | null | undefined, institutionId?: string | null): string | null {
  if (!actor) return null;
  const membership = institutionId ? actor.memberships.find((m) => m.institutionId === institutionId) : undefined;
  return membership ? `${membership.role}@${membership.institutionSlug}` : actor.role;
}

export async function recordAudit(db: DbClient, entry: AuditEntry): Promise<void> {
  await db.auditLog.create({
    data: {
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      actorId: entry.actor?.userId ?? entry.actorId ?? null,
      actorRole: roleSnapshot(entry.actor, entry.institutionId),
      cityId: entry.cityId ?? null,
      institutionId: entry.institutionId ?? null,
      requestId: entry.requestId ?? null,
      ipAddress: entry.ip ?? null,
      metadata: (entry.metadata ?? {}) as object,
    },
  });
}
