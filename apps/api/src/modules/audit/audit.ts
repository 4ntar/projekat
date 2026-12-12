// Append-only audit trail, written in the same transaction as the action (docs/SECURITY.md §11.2).
import type { Actor } from "../../core/auth/actor.ts";
import type { AuditAction, AuditEntityType } from "@mojgrad/shared";
import type { DbClient } from "../../core/db/database.ts";

export { AUDIT_ACTIONS, type AuditAction } from "@mojgrad/shared";

export interface AuditEntry {
  action: AuditAction;
  entityType: AuditEntityType;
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
  if (membership) return `${membership.role}@${membership.institutionSlug}`;
  const worker = institutionId ? actor.workerMemberships.find((m) => m.institutionId === institutionId) : undefined;
  return worker ? `WORKER@${worker.institutionSlug}` : actor.role;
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
