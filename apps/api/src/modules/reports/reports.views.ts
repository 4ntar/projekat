// Read models for reports: ReportCard, ReportDetail and the "own reports" card (docs/API_DESIGN.md
// §6). Lists load the report rows once and batch every related lookup in a fixed number of queries
// (images, assignment, my vote/saved/following), so the query count never depends on page size.
import {
  isTerminal,
  LIMITS,
  priorityScore,
  type AuthorRef,
  type ImageKind,
  type MyReportCard,
  type ReportCard,
  type ReportDetail,
  type StatusHistoryEntry,
} from "@mojgrad/shared";
import type { AppConfig } from "../../config/env.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { reportPolicy, type PolicyContext } from "../../core/auth/policies.ts";
import type { DbClient } from "../../core/db/database.ts";
import { mediaUrl } from "../../core/storage/urls.ts";
import type { Clock } from "../../core/time/clock.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import { imageRowSelect, toImageRef, type StoredImageRow } from "../media/media.service.ts";

export const cardSelect = {
  id: true,
  number: true,
  title: true,
  status: true,
  statusChangedAt: true,
  severity: true,
  latitude: true,
  longitude: true,
  addressText: true,
  upvoteCount: true,
  downvoteCount: true,
  commentCount: true,
  followerCount: true,
  isAnonymousPublic: true,
  authorId: true,
  cityId: true,
  contentState: true,
  hiddenReason: true,
  resolvedAt: true,
  createdAt: true,
  isDemo: true,
  city: { select: { slug: true, name: true, code: true } },
  category: { select: { id: true, slug: true, name: true, iconKey: true, group: true, defaultSeverity: true } },
  adminUnit: { select: { id: true, name: true } },
  author: { select: { id: true, displayName: true, avatarKey: true, status: true } },
} as const satisfies Prisma.ReportSelect;

export const detailSelect = {
  ...cardSelect,
  description: true,
  locationNote: true,
  estimatedResolutionAt: true,
  resolutionCycle: true,
  editedAt: true,
  duplicateOf: { select: { id: true, number: true, title: true } },
} as const satisfies Prisma.ReportSelect;

export type CardRow = Prisma.ReportGetPayload<{ select: typeof cardSelect }>;
export type DetailRow = Prisma.ReportGetPayload<{ select: typeof detailSelect }>;

type GalleryImage = StoredImageRow & { kind: ImageKind; reportId: string | null };

interface CardContext {
  viewer: Actor | null;
  images: Map<string, GalleryImage[]>;
  assignments: Map<string, AssignmentRow>;
  votes: Map<string, number>;
  saved: Set<string>;
  following: Set<string>;
}

type AssignmentRow = {
  reportId: string;
  institution: { slug: string; name: string; logoKey: string | null; verification: "SIMULATED" | "UNVERIFIED" | "VERIFIED" };
  department: { name: string } | null;
};

const groupBy = <T, K>(items: T[], key: (item: T) => K): Map<K, T[]> => {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
};

export function createReportViews(deps: { db: DbClient; config: AppConfig; clock: Clock }) {
  const { db, config, clock } = deps;

  const institutionRef = (i: AssignmentRow["institution"]) => ({
    slug: i.slug,
    name: i.name,
    logoUrl: i.logoKey ? mediaUrl(config, i.logoKey, "256.webp") : null,
    verification: i.verification,
  });

  const fallbackAlt = (r: Pick<CardRow, "category" | "addressText">) =>
    `Fotografija prijave: ${r.category.name}${r.addressText ? `, ${r.addressText}` : ""}`;

  function authorRef(r: CardRow, viewer: Actor | null): AuthorRef {
    const own = !!viewer && viewer.userId === r.authorId;
    if (r.isAnonymousPublic && !own) return { kind: "anonymous" };
    if (r.author.status === "DELETED") return { kind: "former_user" };
    return {
      kind: "user",
      id: r.author.id,
      displayName: r.author.displayName,
      avatarUrl: r.author.avatarKey ? mediaUrl(config, r.author.avatarKey, "256.webp") : null,
    };
  }

  /** Fixed number of queries for any number of reports. */
  async function loadContext(ids: string[], viewer: Actor | null): Promise<CardContext> {
    const none = Promise.resolve([] as { reportId: string; value?: number }[]);
    const [images, assignments, votes, saved, following] = await Promise.all([
      ids.length
        ? db.reportImage.findMany({
            // The report's own gallery; staff evidence and feedback photos belong to their events.
            where: { reportId: { in: ids }, state: "ATTACHED", statusHistoryId: null, feedbackId: null },
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
            select: { ...imageRowSelect, kind: true, reportId: true },
          })
        : Promise.resolve([]),
      ids.length
        ? db.reportAssignment.findMany({
            where: { reportId: { in: ids }, endedAt: null },
            select: {
              reportId: true,
              institution: { select: { slug: true, name: true, logoKey: true, verification: true } },
              department: { select: { name: true } },
            },
          })
        : Promise.resolve([]),
      viewer && ids.length ? db.reportVote.findMany({ where: { userId: viewer.userId, reportId: { in: ids } }, select: { reportId: true, value: true } }) : none,
      viewer && ids.length ? db.savedReport.findMany({ where: { userId: viewer.userId, reportId: { in: ids } }, select: { reportId: true } }) : none,
      viewer && ids.length ? db.reportFollower.findMany({ where: { userId: viewer.userId, reportId: { in: ids } }, select: { reportId: true } }) : none,
    ]);
    return {
      viewer,
      images: groupBy(images as GalleryImage[], (i) => i.reportId ?? ""),
      assignments: new Map(assignments.map((a) => [a.reportId, a])),
      votes: new Map(votes.map((v) => [v.reportId, v.value ?? 0])),
      saved: new Set(saved.map((s) => s.reportId)),
      following: new Set(following.map((f) => f.reportId)),
    };
  }

  function toCard(r: CardRow, ctx: CardContext, distanceMeters?: number): ReportCard {
    const signedIn = !!ctx.viewer;
    const gallery = ctx.images.get(r.id) ?? [];
    const cover = gallery[0];
    const assignment = ctx.assignments.get(r.id);
    const vote = ctx.votes.get(r.id);
    return {
      id: r.id,
      number: r.number,
      ref: `${r.city.code}-${r.number}`,
      title: r.title,
      city: { slug: r.city.slug, name: r.city.name },
      category: { id: r.category.id, slug: r.category.slug, name: r.category.name, iconKey: r.category.iconKey, group: r.category.group },
      status: r.status,
      statusChangedAt: r.statusChangedAt.toISOString(),
      severity: r.severity,
      location: {
        lat: r.latitude,
        lng: r.longitude,
        addressText: r.addressText,
        adminUnit: r.adminUnit ? { id: r.adminUnit.id, name: r.adminUnit.name } : null,
      },
      coverImage: cover ? toImageRef(config, cover, fallbackAlt(r)) : null,
      imageCount: gallery.length,
      support: { up: r.upvoteCount, down: r.downvoteCount, net: r.upvoteCount - r.downvoteCount },
      myVote: vote === 1 || vote === -1 ? vote : null,
      commentCount: r.commentCount,
      followerCount: r.followerCount,
      isSaved: signedIn ? ctx.saved.has(r.id) : null,
      isFollowing: signedIn ? ctx.following.has(r.id) : null,
      author: authorRef(r, ctx.viewer),
      assignment: assignment
        ? { institution: institutionRef(assignment.institution), department: assignment.department ? { name: assignment.department.name } : null }
        : null,
      createdAt: r.createdAt.toISOString(),
      resolvedAt: r.resolvedAt?.toISOString() ?? null,
      isDemo: r.isDemo,
      ...(distanceMeters === undefined ? {} : { distanceMeters: Math.round(distanceMeters) }),
    };
  }

  /** Cards in the order of `ids` (rows that disappeared in between are skipped). */
  async function cards(ids: string[], viewer: Actor | null, distances?: Map<string, number>): Promise<ReportCard[]> {
    if (ids.length === 0) return [];
    const [rows, ctx] = await Promise.all([db.report.findMany({ where: { id: { in: ids } }, select: cardSelect }), loadContext(ids, viewer)]);
    const byId = new Map(rows.map((r) => [r.id, r]));
    return ids.flatMap((id) => {
      const row = byId.get(id);
      return row ? [toCard(row, ctx, distances?.get(id))] : [];
    });
  }

  /** The author's own list: cards plus moderation state (docs/API_DESIGN.md §5.3 `/me/reports`). */
  async function myCards(ids: string[], viewer: Actor): Promise<MyReportCard[]> {
    if (ids.length === 0) return [];
    const [rows, ctx] = await Promise.all([db.report.findMany({ where: { id: { in: ids } }, select: cardSelect }), loadContext(ids, viewer)]);
    const byId = new Map(rows.map((r) => [r.id, r]));
    return ids.flatMap((id) => {
      const row = byId.get(id);
      if (!row) return [];
      return [
        {
          ...toCard(row, ctx),
          contentState: row.contentState,
          hiddenReason: row.contentState === "HIDDEN" ? row.hiddenReason : null,
          isAnonymousPublic: row.isAnonymousPublic,
        },
      ];
    });
  }

  async function loadRow(where: { id: string } | { number: number }): Promise<DetailRow | null> {
    return db.report.findUnique({ where, select: detailSelect });
  }

  async function detail(row: DetailRow, viewer: Actor | null): Promise<ReportDetail> {
    const now = clock.now();
    const policyCtx: PolicyContext = { mailEnabled: config.mailEnabled, now };
    const target = { authorId: row.authorId, cityId: row.cityId, status: row.status, contentState: row.contentState, resolvedAt: row.resolvedAt };
    const canManage = reportPolicy.manage(viewer, target);

    const [ctx, history, duplicateCount, feedbackCounts, ownFeedback] = await Promise.all([
      loadContext([row.id], viewer),
      db.reportStatusHistory.findMany({
        where: { reportId: row.id, ...(canManage ? {} : { isPublic: true }) },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          fromStatus: true,
          toStatus: true,
          reason: true,
          isPublic: true,
          createdAt: true,
          changedById: true,
          institutionId: true,
          feedbackId: true,
          institution: { select: { slug: true, name: true, logoKey: true, verification: true } },
          changedBy: { select: { displayName: true } },
          evidence: { where: { state: "ATTACHED" }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: imageRowSelect },
        },
      }),
      db.report.count({ where: { duplicateOfId: row.id, contentState: "VISIBLE" } }),
      row.resolutionCycle > 0
        ? db.resolutionFeedback.groupBy({ by: ["type"], where: { reportId: row.id, resolutionCycle: row.resolutionCycle }, _count: { _all: true } })
        : Promise.resolve(null),
      viewer && row.status === "RESOLVED"
        ? db.resolutionFeedback.count({ where: { reportId: row.id, userId: viewer.userId, resolutionCycle: row.resolutionCycle } })
        : Promise.resolve(0),
    ]);

    // Officer names appear only when the officer opted in (showNamePublicly).
    const pairs = history.filter((h) => h.institutionId && h.changedById).map((h) => ({ userId: h.changedById!, institutionId: h.institutionId! }));
    const named = pairs.length
      ? await db.institutionMembership.findMany({ where: { showNamePublicly: true, OR: pairs }, select: { userId: true, institutionId: true } })
      : [];
    const namedKeys = new Set(named.map((m) => `${m.userId}|${m.institutionId}`));

    const alt = fallbackAlt(row);
    const entries: StatusHistoryEntry[] = history.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      reason: h.reason,
      isPublic: h.isPublic,
      createdAt: h.createdAt.toISOString(),
      actor: h.institution
        ? {
            kind: "institution" as const,
            institution: institutionRef(h.institution),
            officerName: h.changedById && namedKeys.has(`${h.changedById}|${h.institutionId}`) ? (h.changedBy?.displayName ?? null) : null,
          }
        : h.changedById
          ? { kind: "citizen" as const }
          : { kind: "system" as const },
      evidence: h.evidence.map((img) => toImageRef(config, img, alt)),
      triggeredByFeedback: h.feedbackId !== null,
    }));

    const gallery = ctx.images.get(row.id) ?? [];
    const card = toCard(row, ctx);
    const score = canManage && !isTerminal(row.status)
      ? priorityScore({
          severity: row.severity,
          categoryDefaultSeverity: row.category.defaultSeverity === "UNASSESSED" ? "MEDIUM" : row.category.defaultSeverity,
          createdAt: row.createdAt,
          now,
          upvotes: row.upvoteCount,
          downvotes: row.downvoteCount,
        })
      : null;

    return {
      ...card,
      description: row.description,
      locationNote: row.locationNote,
      images: gallery.map((img) => ({ ...toImageRef(config, img, alt), kind: img.kind })),
      estimatedResolutionAt: row.estimatedResolutionAt?.toISOString() ?? null,
      duplicateOf: row.duplicateOf ? { id: row.duplicateOf.id, number: row.duplicateOf.number, title: row.duplicateOf.title } : null,
      duplicateCount,
      resolutionFeedback: feedbackCounts
        ? {
            confirmed: feedbackCounts.find((f) => f.type === "CONFIRMED_RESOLVED")?._count._all ?? 0,
            notResolved: feedbackCounts.find((f) => f.type === "NOT_RESOLVED")?._count._all ?? 0,
          }
        : null,
      ...(score ? { priority: { score: score.score, band: score.severityEffective, agePoints: score.agePoints, supportPoints: score.supportPoints } } : {}),
      history: entries,
      contentState: row.contentState,
      hiddenReason: row.contentState === "HIDDEN" ? row.hiddenReason : null,
      editedAt: row.editedAt?.toISOString() ?? null,
      isAnonymousPublic: row.isAnonymousPublic,
      permissions: {
        canEdit: reportPolicy.edit(viewer, target),
        canDelete: reportPolicy.delete(viewer, target),
        canAddImages: reportPolicy.addImages(viewer, target) && gallery.length < LIMITS.citizenImagesPerReport,
        canVote: reportPolicy.vote(viewer, target, policyCtx),
        canComment: reportPolicy.comment(viewer, target, policyCtx),
        canFlag: reportPolicy.flag(viewer, target, policyCtx),
        canGiveFeedback: reportPolicy.giveFeedback(viewer, target, policyCtx) && ownFeedback === 0,
        canManage,
        canAnswerOfficially: reportPolicy.answerOfficially(viewer, target, policyCtx),
      },
    };
  }

  return { cards, myCards, loadRow, detail };
}

export type ReportViews = ReturnType<typeof createReportViews>;
