// Votes, follow, save and comments (docs/API_DESIGN.md §5.7–5.8). Authorization runs here,
// after loading the report, with the same policy functions that fill ReportDetail.permissions.
import { LIMITS, type Comment, type ContentState, type ReportStatus } from "@mojgrad/shared";
import type { AppDeps } from "../../app.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { isModerator, isStaffOf } from "../../core/auth/actor.ts";
import { assertCitizen } from "../../core/auth/citizen.ts";
import { canActAsCitizen, isAuthor, reportPolicy, type ReportPolicyTarget } from "../../core/auth/policies.ts";
import type { DbClient } from "../../core/db/database.ts";
import { AppError, badRequest, conflict, forbidden, notFound } from "../../core/errors/app-error.ts";
import { cleanUserText } from "../../core/text/user-text.ts";
import { recordAudit } from "../audit/audit.ts";

const policyTarget = (r: { authorId: string; cityId: string; status: ReportStatus; contentState: ContentState; resolvedAt: Date | null }): ReportPolicyTarget => r;

export function createEngagementService(deps: AppDeps) {
  const { db, clock, config, rateLimits } = deps;
  const ctx = () => ({ mailEnabled: config.mailEnabled, now: clock.now() });

  async function readable(actor: Actor | null, reportId: string) {
    const r = await db.report.findUnique({
      where: { id: reportId },
      select: { id: true, number: true, title: true, authorId: true, cityId: true, status: true, contentState: true, resolvedAt: true, firstResponseAt: true },
    });
    if (!r || !reportPolicy.read(actor, policyTarget(r))) throw notFound("Prijava nije pronađena.");
    return r;
  }

  /** Suspended, an institution's account (ADR 029) or an unverified e-mail: no citizen action. */
  function citizenGate(actor: Actor): void {
    assertCitizen(actor, ctx());
  }

  const authorRef = (u: { id: string; displayName: string; status: string; avatarKey: string | null }) =>
    u.status === "DELETED" ? ({ kind: "former_user" } as const) : ({ kind: "user", id: u.id, displayName: u.displayName, avatarUrl: null } as const);

  const commentSelect = {
    id: true,
    reportId: true,
    parentId: true,
    body: true,
    isOfficial: true,
    contentState: true,
    deletedAt: true,
    editedAt: true,
    createdAt: true,
    authorId: true,
    author: { select: { id: true, displayName: true, status: true, avatarKey: true } },
    institution: { select: { id: true, slug: true, name: true, logoKey: true, verification: true } },
  } as const;
  type CommentRow = Awaited<ReturnType<typeof db.reportComment.findMany<{ select: typeof commentSelect }>>>[number];

  /** Officer names appear only when the membership opts in (showNamePublicly). */
  async function officerNames(rows: CommentRow[]): Promise<Map<string, string>> {
    const pairs = rows.filter((c) => c.isOfficial && c.institution).map((c) => ({ userId: c.authorId, institutionId: c.institution!.id }));
    if (!pairs.length) return new Map();
    const ms = await db.institutionMembership.findMany({
      where: { showNamePublicly: true, OR: pairs.map((p) => ({ userId: p.userId, institutionId: p.institutionId })) },
      select: { userId: true, institutionId: true, user: { select: { displayName: true } } },
    });
    return new Map(ms.map((m) => [`${m.userId}:${m.institutionId}`, m.user.displayName]));
  }

  function toComment(c: CommentRow, viewer: Actor | null, report: ReportPolicyTarget, names: Map<string, string>, replyCount: number): Omit<Comment, "replies"> {
    const visible = c.contentState === "VISIBLE" && !c.deletedAt;
    const mine = !!viewer && viewer.userId === c.authorId;
    const canComment = reportPolicy.comment(viewer, report, ctx());
    return {
      id: c.id,
      body: visible ? c.body : null,
      state: c.deletedAt ? "DELETED" : c.contentState,
      author: authorRef(c.author),
      isOfficial: c.isOfficial,
      institution: c.isOfficial && c.institution ? { slug: c.institution.slug, name: c.institution.name, logoUrl: null, verification: c.institution.verification } : null,
      officerName: c.isOfficial && c.institution ? (names.get(`${c.authorId}:${c.institution.id}`) ?? null) : null,
      parentId: c.parentId,
      replyCount,
      createdAt: c.createdAt.toISOString(),
      editedAt: c.editedAt?.toISOString() ?? null,
      permissions: {
        canEdit: visible && mine && viewer?.status === "ACTIVE",
        canDelete: visible && (mine || isModerator(viewer)),
        canReply: visible && !c.parentId && canComment,
        canFlag: visible && !mine && canActAsCitizen(viewer, ctx()),
      },
    };
  }

  async function notify(tx: DbClient, rows: { userId: string; type: "COMMENT_REPLY" | "REPORT_OFFICIAL_RESPONSE"; reportId: string; commentId: string; actorInstitutionId: string | null; dedupeKey: string; data: Record<string, string | number | null> }[]) {
    if (rows.length) await tx.notification.createMany({ data: rows, skipDuplicates: true });
  }

  return {
    async vote(actor: Actor, reportId: string, value: 1 | -1 | null) {
      citizenGate(actor);
      await rateLimits.consume("vote", actor.userId);
      return db.$transaction(async (tx) => {
        // Lock the row so concurrent votes apply their deltas one after another (CLAUDE.md).
        const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM reports WHERE id = ${reportId}::uuid FOR UPDATE`;
        if (!locked.length) throw notFound("Prijava nije pronađena.");
        const r = await tx.report.findUniqueOrThrow({
          where: { id: reportId },
          select: { authorId: true, cityId: true, status: true, contentState: true, resolvedAt: true, upvoteCount: true, downvoteCount: true },
        });
        const target = policyTarget(r);
        if (!reportPolicy.read(actor, target)) throw notFound("Prijava nije pronađena.");
        if (isAuthor(actor, target)) throw forbidden("Ne možeš glasati za svoju prijavu.", "CANNOT_VOTE_OWN_REPORT");
        if (!reportPolicy.vote(actor, target, ctx())) throw conflict("VOTING_CLOSED", "Glasanje je zatvoreno za ovu prijavu.");
        const existing = await tx.reportVote.findUnique({ where: { reportId_userId: { reportId, userId: actor.userId } }, select: { value: true } });
        let dUp = 0;
        let dDown = 0;
        if (existing?.value === 1) dUp--;
        if (existing?.value === -1) dDown--;
        if (value === 1) dUp++;
        if (value === -1) dDown++;
        if (value === null) {
          if (existing) await tx.reportVote.delete({ where: { reportId_userId: { reportId, userId: actor.userId } } });
        } else {
          await tx.reportVote.upsert({
            where: { reportId_userId: { reportId, userId: actor.userId } },
            create: { reportId, userId: actor.userId, value },
            update: { value },
          });
        }
        const upvoteCount = r.upvoteCount + dUp;
        const downvoteCount = r.downvoteCount + dDown;
        if (dUp || dDown) await tx.report.update({ where: { id: reportId }, data: { upvoteCount, downvoteCount } });
        return { myVote: value, upvoteCount, downvoteCount, net: upvoteCount - downvoteCount };
      });
    },

    async follow(actor: Actor, reportId: string, on: boolean) {
      await readable(actor, reportId);
      await db.$transaction(async (tx) => {
        if (on) {
          const { count } = await tx.reportFollower.createMany({ data: [{ userId: actor.userId, reportId }], skipDuplicates: true });
          if (count) await tx.report.update({ where: { id: reportId }, data: { followerCount: { increment: 1 } } });
        } else {
          const { count } = await tx.reportFollower.deleteMany({ where: { userId: actor.userId, reportId } });
          if (count) await tx.report.update({ where: { id: reportId }, data: { followerCount: { decrement: 1 } } });
        }
      });
    },

    async save(actor: Actor, reportId: string, on: boolean) {
      await readable(actor, reportId);
      if (on) await db.savedReport.createMany({ data: [{ userId: actor.userId, reportId }], skipDuplicates: true });
      else await db.savedReport.deleteMany({ where: { userId: actor.userId, reportId } });
    },

    async listComments(viewer: Actor | null, reportId: string, q: { cursor?: string | undefined; parentId?: string | undefined; limit: number }) {
      const r = await readable(viewer, reportId);
      const target = policyTarget(r);
      const after = q.cursor ? new Date(Buffer.from(q.cursor, "base64url").toString("utf8")) : null;
      if (after && Number.isNaN(after.getTime())) throw badRequest("VALIDATION_FAILED", "Neispravan kursor.");
      const top = await db.reportComment.findMany({
        where: { reportId, parentId: q.parentId ?? null, ...(after ? { createdAt: { gt: after } } : {}) },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: q.limit + 1,
        select: commentSelect,
      });
      const page = top.slice(0, q.limit);
      const replies = q.parentId
        ? []
        : await db.reportComment.findMany({ where: { parentId: { in: page.map((c) => c.id) } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: commentSelect });
      const names = await officerNames([...page, ...replies]);
      const byParent = new Map<string, CommentRow[]>();
      for (const c of replies) byParent.set(c.parentId!, [...(byParent.get(c.parentId!) ?? []), c]);
      const data: Comment[] = page
        // A removed comment without replies leaves nothing worth showing.
        .filter((c) => (c.contentState === "VISIBLE" && !c.deletedAt) || (byParent.get(c.id)?.length ?? 0) > 0)
        .map((c) => {
          const kids = byParent.get(c.id) ?? [];
          return {
            ...toComment(c, viewer, target, names, kids.length),
            replies: kids.slice(0, 50).map((k) => toComment(k, viewer, target, names, 0)),
          };
        });
      const last = page.at(-1);
      return {
        data,
        meta: { nextCursor: top.length > q.limit && last ? Buffer.from(last.createdAt.toISOString()).toString("base64url") : null, hasMore: top.length > q.limit },
      };
    },

    async createComment(
      actor: Actor,
      reportId: string,
      input: { body: string; parentId?: string | undefined; asOfficial?: boolean | undefined; institutionId?: string | undefined },
      meta: { requestId: string; ip: string | undefined },
    ) {
      const r = await readable(actor, reportId);
      const target = policyTarget(r);
      // An official answer is a staff action; any other comment is a citizen's (ADR 029: never from an institution's account).
      if (input.asOfficial) {
        if (actor.status !== "ACTIVE") throw forbidden("Račun je privremeno ograničen.", "ACCOUNT_SUSPENDED");
        if (ctx().mailEnabled && !actor.emailVerified) throw forbidden("Potvrdi e-mail adresu da možeš učestvovati.", "EMAIL_NOT_VERIFIED");
        if (!reportPolicy.answerOfficially(actor, target, ctx())) throw forbidden("Službene odgovore objavljuje osoblje nadležne institucije.");
      } else {
        citizenGate(actor);
        if (!reportPolicy.comment(actor, target, ctx())) throw forbidden("Komentarisanje nije dostupno za ovu prijavu.");
      }
      await rateLimits.consume("comment", actor.userId);
      const body = cleanUserText(input.body, { multiline: true });
      if (body.length < LIMITS.comment.min) throw badRequest("VALIDATION_FAILED", "Komentar je prazan.", [{ path: "body", code: "too_small", message: "Napiši komentar." }]);

      let parent: { id: string; authorId: string; parentId: string | null } | null = null;
      if (input.parentId) {
        parent = await db.reportComment.findFirst({ where: { id: input.parentId, reportId, deletedAt: null, contentState: "VISIBLE" }, select: { id: true, authorId: true, parentId: true } });
        if (!parent) throw new AppError(422, "VALIDATION_FAILED", "Komentar na koji odgovaraš više nije dostupan.", { fieldErrors: [{ path: "parentId", code: "invalid", message: "Komentar nije dostupan." }] });
      }
      // One reply level: answering a reply attaches to its top-level comment.
      const parentId = parent ? (parent.parentId ?? parent.id) : null;

      let institutionId: string | null = null;
      if (input.asOfficial) {
        if (!isStaffOf(actor, r.cityId)) throw forbidden("Službene odgovore objavljuje osoblje nadležne institucije.");
        const m = actor.memberships.find((x) => x.cityId === r.cityId && (!input.institutionId || x.institutionId === input.institutionId));
        if (!m) throw forbidden("Nisi član te institucije.");
        institutionId = m.institutionId;
      }

      const now = clock.now();
      const comment = await db.$transaction(async (tx) => {
        const c = await tx.reportComment.create({
          data: { reportId, authorId: actor.userId, parentId, body, isOfficial: !!institutionId, institutionId, createdAt: now },
          select: commentSelect,
        });
        await tx.report.update({
          where: { id: reportId },
          data: { commentCount: { increment: 1 }, ...(institutionId && !r.firstResponseAt ? { firstResponseAt: now } : {}) },
        });
        const data = { reportNumber: r.number, title: r.title };
        const rows: Parameters<typeof notify>[1] = [];
        if (institutionId) {
          const followers = await tx.reportFollower.findMany({ where: { reportId }, select: { userId: true } });
          for (const userId of new Set([r.authorId, ...followers.map((f) => f.userId)])) {
            if (userId !== actor.userId) rows.push({ userId, type: "REPORT_OFFICIAL_RESPONSE", reportId, commentId: c.id, actorInstitutionId: institutionId, dedupeKey: `official:${c.id}`, data });
          }
          await recordAudit(tx, { action: "comment.official_posted", entityType: "comment", entityId: c.id, actor, cityId: r.cityId, institutionId, requestId: meta.requestId, ip: meta.ip });
        }
        if (parent && parent.authorId !== actor.userId && !rows.some((x) => x.userId === parent.authorId)) {
          rows.push({ userId: parent.authorId, type: "COMMENT_REPLY", reportId, commentId: c.id, actorInstitutionId: institutionId, dedupeKey: `reply:${c.id}`, data });
        }
        await notify(tx, rows);
        return c;
      });
      const names = await officerNames([comment]);
      return { ...toComment(comment, actor, target, names, 0), replies: [] };
    },

    async updateComment(actor: Actor, commentId: string, raw: string, meta: { requestId: string; ip: string | undefined }) {
      const c = await db.reportComment.findUnique({ where: { id: commentId }, select: { ...commentSelect, report: { select: { authorId: true, cityId: true, status: true, contentState: true, resolvedAt: true } } } });
      if (!c || !reportPolicy.read(actor, policyTarget(c.report))) throw notFound("Komentar nije pronađen.");
      if (c.authorId !== actor.userId) throw forbidden("Možeš uređivati samo svoje komentare.");
      if (c.deletedAt || c.contentState !== "VISIBLE") throw conflict("CONFLICT", "Komentar se više ne može uređivati.");
      const body = cleanUserText(raw, { multiline: true });
      if (body.length < LIMITS.comment.min) throw badRequest("VALIDATION_FAILED", "Komentar je prazan.", [{ path: "body", code: "too_small", message: "Napiši komentar." }]);
      const updated = await db.reportComment.update({ where: { id: commentId }, data: { body, editedAt: clock.now() }, select: commentSelect });
      if (c.isOfficial) await recordAudit(db, { action: "comment.official_edited", entityType: "comment", entityId: c.id, actor, cityId: c.report.cityId, requestId: meta.requestId, ip: meta.ip });
      const names = await officerNames([updated]);
      return { ...toComment(updated, actor, policyTarget(c.report), names, 0), replies: [] };
    },

    async deleteComment(actor: Actor, commentId: string) {
      const c = await db.reportComment.findUnique({ where: { id: commentId }, select: { id: true, authorId: true, reportId: true, deletedAt: true, report: { select: { authorId: true, cityId: true, status: true, contentState: true, resolvedAt: true } } } });
      if (!c || !reportPolicy.read(actor, policyTarget(c.report))) throw notFound("Komentar nije pronađen.");
      if (c.authorId !== actor.userId && !isModerator(actor)) throw forbidden("Možeš obrisati samo svoje komentare.");
      if (c.deletedAt) return;
      await db.$transaction([
        db.reportComment.update({ where: { id: commentId }, data: { deletedAt: clock.now(), contentState: "DELETED" } }),
        db.report.update({ where: { id: c.reportId }, data: { commentCount: { decrement: 1 } } }),
      ]);
    },
  };
}
