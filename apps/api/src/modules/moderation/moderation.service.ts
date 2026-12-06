// Content flags and moderation (docs/API_DESIGN.md §5.13, SECURITY.md §7). Moderators never
// delete: they hide or restore, always with a reason, always audited; authors are notified.
import { FLAG_REASONS, type AuditEntityType, type CreateFlagBody, type FlagQueueItem, type FlagReason, type ModerationActionBody } from "@mojgrad/shared";
import type { AppDeps } from "../../app.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { canActAsCitizen, initiativePolicy, reportPolicy } from "../../core/auth/policies.ts";
import { conflict, forbidden, notFound, unprocessable } from "../../core/errors/app-error.ts";
import { mediaUrl } from "../../core/storage/urls.ts";
import { cleanUserText } from "../../core/text/user-text.ts";
import { recordAudit } from "../audit/audit.ts";
import { Prisma } from "../../generated/prisma/client.ts";

type Meta = { requestId: string; ip: string | undefined };
type TargetKey = { reportId?: string | null; commentId?: string | null; imageId?: string | null; targetUserId?: string | null; initiativeId?: string | null };

/** The flag columns that identify a target (exactly one is set). */
const targetWhere = (f: TargetKey) => ({
  reportId: f.reportId ?? null,
  commentId: f.commentId ?? null,
  imageId: f.imageId ?? null,
  targetUserId: f.targetUserId ?? null,
  initiativeId: f.initiativeId ?? null,
});
const keyOf = (f: TargetKey) => [f.reportId, f.commentId, f.imageId, f.targetUserId, f.initiativeId].join("|");

/** The flag columns for a hide/restore target. */
const actionTarget = (type: ModerationActionBody["targetType"], id: string): TargetKey =>
  type === "report" ? { reportId: id } : type === "comment" ? { commentId: id } : type === "image" ? { imageId: id } : { initiativeId: id };

export function createModerationService(deps: AppDeps) {
  const { db, clock, config, rateLimits } = deps;

  async function loadReportTarget(id: string) {
    return db.report.findUnique({ where: { id }, select: { id: true, number: true, authorId: true, cityId: true, status: true, contentState: true, resolvedAt: true } });
  }

  return {
    async createFlag(actor: Actor, body: CreateFlagBody): Promise<{ id: string }> {
      if (!canActAsCitizen(actor, { mailEnabled: config.mailEnabled })) throw forbidden("Potvrdi e-mail adresu da možeš prijaviti sadržaj.", "EMAIL_NOT_VERIFIED");
      const own = () => forbidden("Ne možeš prijaviti vlastiti sadržaj.");
      let key: TargetKey = {};
      let cityId: string | null = null;
      switch (body.targetType) {
        case "report": {
          const r = await loadReportTarget(body.targetId);
          if (!r || !reportPolicy.read(actor, r) || r.contentState !== "VISIBLE") throw notFound("Prijava nije pronađena.");
          if (r.authorId === actor.userId) throw own();
          key = { reportId: r.id };
          cityId = r.cityId;
          break;
        }
        case "comment": {
          const c = await db.reportComment.findUnique({ where: { id: body.targetId }, select: { id: true, authorId: true, contentState: true, deletedAt: true, reportId: true } });
          const r = c ? await loadReportTarget(c.reportId) : null;
          if (!c || !r || c.deletedAt || c.contentState !== "VISIBLE" || !reportPolicy.read(actor, r)) throw notFound("Komentar nije pronađen.");
          if (c.authorId === actor.userId) throw own();
          key = { commentId: c.id };
          break;
        }
        case "image": {
          const i = await db.reportImage.findUnique({ where: { id: body.targetId }, select: { id: true, uploaderId: true, state: true, reportId: true } });
          const r = i?.reportId ? await loadReportTarget(i.reportId) : null;
          if (!i || !r || i.state !== "ATTACHED" || !reportPolicy.read(actor, r)) throw notFound("Fotografija nije pronađena.");
          if (i.uploaderId === actor.userId) throw own();
          key = { imageId: i.id };
          break;
        }
        case "initiative": {
          const i = await db.citizenInitiative.findUnique({ where: { id: body.targetId }, select: { id: true, organizerId: true, cityId: true, status: true, contentState: true } });
          if (!i || !initiativePolicy.read(actor, i) || i.contentState !== "VISIBLE") throw notFound("Inicijativa nije pronađena.");
          if (i.organizerId === actor.userId) throw own();
          key = { initiativeId: i.id };
          break;
        }
        case "user": {
          const u = await db.user.findUnique({ where: { id: body.targetId }, select: { id: true, status: true } });
          if (!u || u.status === "DELETED") throw notFound("Korisnik nije pronađen.");
          if (u.id === actor.userId) throw own();
          key = { targetUserId: u.id };
          break;
        }
      }
      let candidateReportId: string | null = null;
      if (body.reason === "POSSIBLE_DUPLICATE" && body.candidateReportId) {
        const cand = await loadReportTarget(body.candidateReportId);
        if (!cand || cand.contentState !== "VISIBLE" || (cityId && cand.cityId !== cityId) || cand.id === key.reportId) {
          throw unprocessable("VALIDATION_FAILED", "Izvorna prijava mora biti druga prijava iz istog grada.", [{ path: "candidateReportId", code: "invalid", message: "Odaberi drugu prijavu iz istog grada." }]);
        }
        candidateReportId = cand.id;
      }
      await rateLimits.consume("flag", actor.userId);
      try {
        const flag = await db.contentFlag.create({
          data: { reporterId: actor.userId, reason: body.reason, details: body.details ? cleanUserText(body.details, { multiline: true }) || null : null, candidateReportId, ...targetWhere(key) },
          select: { id: true },
        });
        return flag;
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw conflict("ALREADY_FLAGGED", "Već si prijavio/la ovaj sadržaj. Moderatori ga pregledaju.");
        throw err;
      }
    },

    async queue(q: { status: "OPEN" | "ACTION_TAKEN" | "DISMISSED"; reason?: FlagReason | undefined; targetType?: string | undefined; page: number; pageSize: number }) {
      const typeFilter =
        q.targetType === "report" ? { reportId: { not: null } } : q.targetType === "comment" ? { commentId: { not: null } } : q.targetType === "image" ? { imageId: { not: null } } : q.targetType === "user" ? { targetUserId: { not: null } } : q.targetType === "initiative" ? { initiativeId: { not: null } } : {};
      const rows = await db.contentFlag.findMany({
        where: { status: q.status, ...(q.reason ? { reason: q.reason } : {}), ...typeFilter },
        orderBy: { createdAt: "asc" },
        take: 1000,
        select: {
          id: true,
          reason: true,
          details: true,
          status: true,
          createdAt: true,
          reportId: true,
          commentId: true,
          imageId: true,
          targetUserId: true,
          initiativeId: true,
          reporter: { select: { id: true, displayName: true } },
          candidateReport: { select: { number: true, title: true } },
          report: { select: { id: true, number: true, title: true, contentState: true } },
          comment: { select: { id: true, body: true, contentState: true, deletedAt: true, report: { select: { number: true } } } },
          image: { select: { id: true, storageKey: true, state: true, widths: true, report: { select: { number: true } } } },
          targetUser: { select: { id: true, displayName: true, status: true } },
          initiative: { select: { id: true, title: true, contentState: true } },
        },
      });
      // Privacy complaints first (personal data on public pages), then oldest first.
      rows.sort((a, b) => Number(b.reason === "PRIVACY") - Number(a.reason === "PRIVACY") || a.createdAt.getTime() - b.createdAt.getTime());
      const counts = new Map<string, number>();
      if (q.status === "OPEN") for (const r of rows) counts.set(keyOf(r), (counts.get(keyOf(r)) ?? 0) + 1);
      const total = rows.length;
      const data: FlagQueueItem[] = rows.slice((q.page - 1) * q.pageSize, q.page * q.pageSize).map((f) => {
        const base = { id: f.id, reason: f.reason, details: f.details, status: f.status, createdAt: f.createdAt.toISOString(), reporter: f.reporter, openFlagsOnTarget: counts.get(keyOf(f)) ?? 1, candidateReport: f.candidateReport };
        if (f.report) return { ...base, target: { type: "report" as const, id: f.report.id, state: f.report.contentState, text: f.report.title, imageUrl: null, reportNumber: f.report.number, href: `/prijave/${f.report.number}` } };
        if (f.comment) {
          const removed = !!f.comment.deletedAt;
          return {
            ...base,
            target: { type: "comment" as const, id: f.comment.id, state: removed ? "DELETED" : f.comment.contentState, text: removed ? null : f.comment.body.slice(0, 400), imageUrl: null, reportNumber: f.comment.report.number, href: `/prijave/${f.comment.report.number}#komentari` },
          };
        }
        if (f.image) {
          const w = f.image.widths.includes(400) ? 400 : (f.image.widths[0] ?? 400);
          return { ...base, target: { type: "image" as const, id: f.image.id, state: f.image.state, text: null, imageUrl: mediaUrl(config, f.image.storageKey, `${w}.webp`), reportNumber: f.image.report?.number ?? null, href: f.image.report ? `/prijave/${f.image.report.number}` : null } };
        }
        if (f.initiative) {
          return { ...base, target: { type: "initiative" as const, id: f.initiative.id, state: f.initiative.contentState, text: f.initiative.title, imageUrl: null, reportNumber: null, href: `/inicijative/${f.initiative.id}` } };
        }
        const u = f.targetUser!;
        return { ...base, target: { type: "user" as const, id: u.id, state: u.status, text: u.displayName, imageUrl: null, reportNumber: null, href: `/korisnici/${u.id}` } };
      });
      return { data, meta: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.ceil(total / q.pageSize) } };
    },

    async resolve(actor: Actor, flagId: string, body: { outcome: "ACTION_TAKEN" | "DISMISSED"; note: string }, meta: Meta) {
      const flag = await db.contentFlag.findUnique({ where: { id: flagId }, select: { id: true, status: true, reportId: true, commentId: true, imageId: true, targetUserId: true, initiativeId: true } });
      if (!flag) throw notFound("Prijava sadržaja nije pronađena.");
      if (flag.status !== "OPEN") throw conflict("CONFLICT", "Ova prijava je već riješena.");
      const note = cleanUserText(body.note, { multiline: true });
      // All open flags on the same target close together.
      const { count } = await db.contentFlag.updateMany({
        where: { status: "OPEN", ...targetWhere(flag) },
        data: { status: body.outcome, resolvedById: actor.userId, resolvedAt: clock.now(), resolutionNote: note },
      });
      await recordAudit(db, { action: "moderation.flag_resolved", entityType: "content_flag", entityId: flag.id, actor, metadata: { outcome: body.outcome, closed: count }, requestId: meta.requestId, ip: meta.ip });
      return { closed: count };
    },

    async act(actor: Actor, body: ModerationActionBody, meta: Meta) {
      const now = clock.now();
      const reason = cleanUserText(body.reason, { multiline: false });
      const hide = body.action === "HIDE";
      await db.$transaction(async (tx) => {
        let authorId: string;
        let reportId: string | null;
        let entityType: AuditEntityType;
        let cityId: string | null = null;
        if (body.targetType === "report") {
          const r = await tx.report.findUnique({ where: { id: body.targetId }, select: { id: true, number: true, title: true, authorId: true, contentState: true } });
          if (!r || r.contentState === "DELETED") throw notFound("Prijava nije pronađena.");
          if ((hide && r.contentState !== "VISIBLE") || (!hide && r.contentState !== "HIDDEN")) throw conflict("CONFLICT", hide ? "Prijava je već sakrivena." : "Prijava nije sakrivena.");
          await tx.report.update({
            where: { id: r.id },
            data: hide ? { contentState: "HIDDEN", hiddenReason: reason, hiddenById: actor.userId, hiddenAt: now } : { contentState: "VISIBLE", hiddenReason: null, hiddenById: null, hiddenAt: null },
          });
          authorId = r.authorId;
          reportId = r.id;
          entityType = "report";
        } else if (body.targetType === "comment") {
          const c = await tx.reportComment.findUnique({ where: { id: body.targetId }, select: { id: true, authorId: true, reportId: true, contentState: true, deletedAt: true } });
          if (!c || c.deletedAt) throw notFound("Komentar nije pronađen.");
          if ((hide && c.contentState !== "VISIBLE") || (!hide && c.contentState !== "HIDDEN")) throw conflict("CONFLICT", hide ? "Komentar je već sakriven." : "Komentar nije sakriven.");
          await tx.reportComment.update({
            where: { id: c.id },
            data: hide ? { contentState: "HIDDEN", hiddenReason: reason, hiddenById: actor.userId, hiddenAt: now } : { contentState: "VISIBLE", hiddenReason: null, hiddenById: null, hiddenAt: null },
          });
          await tx.report.update({ where: { id: c.reportId }, data: { commentCount: hide ? { decrement: 1 } : { increment: 1 } } });
          authorId = c.authorId;
          reportId = c.reportId;
          entityType = "comment";
        } else if (body.targetType === "initiative") {
          const i = await tx.citizenInitiative.findUnique({ where: { id: body.targetId }, select: { id: true, organizerId: true, cityId: true, contentState: true } });
          if (!i || i.contentState === "DELETED") throw notFound("Inicijativa nije pronađena.");
          if ((hide && i.contentState !== "VISIBLE") || (!hide && i.contentState !== "HIDDEN")) throw conflict("CONFLICT", hide ? "Inicijativa je već sakrivena." : "Inicijativa nije sakrivena.");
          await tx.citizenInitiative.update({ where: { id: i.id }, data: hide ? { contentState: "HIDDEN", hiddenReason: reason } : { contentState: "VISIBLE", hiddenReason: null } });
          authorId = i.organizerId;
          reportId = null;
          cityId = i.cityId;
          entityType = "initiative";
        } else {
          const i = await tx.reportImage.findUnique({ where: { id: body.targetId }, select: { id: true, uploaderId: true, reportId: true, state: true } });
          if (!i?.reportId) throw notFound("Fotografija nije pronađena.");
          if ((hide && i.state !== "ATTACHED") || (!hide && i.state !== "QUARANTINED")) throw conflict("CONFLICT", hide ? "Fotografija je već uklonjena." : "Fotografija nije uklonjena.");
          await tx.reportImage.update({ where: { id: i.id }, data: hide ? { state: "QUARANTINED", hiddenReason: reason } : { state: "ATTACHED", hiddenReason: null } });
          authorId = i.uploaderId;
          reportId = i.reportId;
          entityType = "image";
        }
        if (hide) {
          await tx.contentFlag.updateMany({
            where: { status: "OPEN", ...targetWhere(actionTarget(body.targetType, body.targetId)) },
            data: { status: "ACTION_TAKEN", resolvedById: actor.userId, resolvedAt: now, resolutionNote: reason },
          });
          await tx.notification.createMany({
            data: [
              {
                userId: authorId,
                type: "CONTENT_MODERATED",
                reportId,
                dedupeKey: `moderated:${entityType}:${body.targetId}:${now.getTime()}`,
                data: { targetType: entityType, reason, ...(entityType === "initiative" ? { initiativeId: body.targetId } : {}) },
              },
            ],
            skipDuplicates: true,
          });
        }
        await recordAudit(tx, {
          action: hide ? (entityType === "image" ? "moderation.image_quarantined" : "moderation.content_hidden") : "moderation.content_restored",
          entityType,
          entityId: body.targetId,
          actor,
          cityId,
          metadata: { reason },
          requestId: meta.requestId,
          ip: meta.ip,
        });
      });
    },

    async summary() {
      const rows = await db.contentFlag.groupBy({ by: ["reason"], where: { status: "OPEN" }, _count: { _all: true } });
      const byReason = Object.fromEntries(FLAG_REASONS.map((r) => [r, rows.find((x) => x.reason === r)?._count._all ?? 0])) as Record<FlagReason, number>;
      return { open: Object.values(byReason).reduce((s, v) => s + v, 0), byReason };
    },
  };
}
