// News feed (demo articles + official announcements, merged by publication time), the city notice board
// and institution announcements (docs/API_DESIGN.md §5.12, §5.6). External feeds are off (owner decision Q4); the
// display mode of each source is enforced here, so the UI can never show more than allowed.
import {
  announcementSchema,
  BOARD_ARCHIVE_DAYS,
  BOARD_GROUP_LIMITS,
  BOARD_GROUPS,
  boardQuerySchema,
  boardSchema,
  createAnnouncementBodySchema,
  newsItemSchema,
  newsQuerySchema,
  newsSourceSchema,
  updateAnnouncementBodySchema,
  type Announcement,
  type Board,
  type BoardGroup,
  type BoardQuery,
  type NewsItem,
} from "@mojgrad/shared";
import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { badRequest, forbidden, notFound } from "../../core/errors/app-error.ts";
import { defineRoute, type HandlerContext } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { DAY_MS } from "../../core/time/clock.ts";
import { cleanUserText } from "../../core/text/user-text.ts";
import { recordAudit } from "../audit/audit.ts";

const meta = (ctx: Pick<HandlerContext<unknown, unknown, unknown>, "req" | "requestId">) => ({ requestId: ctx.requestId, ip: ctx.req.ip });
/** Ended announcements stay visible this long, marked as finished. */
const ENDED_VISIBLE_DAYS = 14;

const announcementSelect = {
  id: true,
  type: true,
  title: true,
  body: true,
  affectedArea: true,
  latitude: true,
  longitude: true,
  validFrom: true,
  validUntil: true,
  publishedAt: true,
  isDemo: true,
  institution: { select: { slug: true, name: true, verification: true } },
  city: { select: { slug: true, name: true } },
} as const;

type AnnouncementRow = {
  id: string;
  type: Announcement["type"];
  title: string;
  body: string;
  affectedArea: string | null;
  latitude: number | null;
  longitude: number | null;
  validFrom: Date | null;
  validUntil: Date | null;
  publishedAt: Date | null;
  isDemo: boolean;
  institution: Announcement["institution"];
  city: Announcement["city"];
};

const toAnnouncement = (a: AnnouncementRow): Announcement => ({
  id: a.id,
  type: a.type,
  title: a.title,
  body: a.body,
  affectedArea: a.affectedArea,
  location: a.latitude !== null && a.longitude !== null ? { lat: a.latitude, lng: a.longitude } : null,
  validFrom: a.validFrom?.toISOString() ?? null,
  validUntil: a.validUntil?.toISOString() ?? null,
  publishedAt: a.publishedAt?.toISOString() ?? null,
  institution: a.institution,
  city: a.city,
  isDemo: a.isDemo,
});

// The board's groups as SQL. They mirror announcementPhase (packages/shared/src/board.ts), a closed window:
// T-BOARD-02 checks that every announcement lands in the group boardGroup() names.
const notEnded = (now: Date) => ({ OR: [{ validUntil: null }, { validUntil: { gte: now } }] });
const boardGroupWhere: Record<BoardGroup, (now: Date) => object> = {
  active: (now) => ({ AND: [notEnded(now), { OR: [{ validFrom: null }, { validFrom: { lte: now } }] }, { OR: [{ validFrom: { not: null } }, { validUntil: { not: null } }] }] }),
  upcoming: (now) => ({ AND: [notEnded(now), { validFrom: { gt: now } }] }),
  undated: () => ({ validFrom: null, validUntil: null }),
  archive: (now) => ({ validUntil: { lt: now, gte: new Date(now.getTime() - BOARD_ARCHIVE_DAYS * DAY_MS) } }),
};
const boardGroupOrder = {
  active: [{ publishedAt: "desc" }, { id: "desc" }],
  upcoming: [{ validFrom: "asc" }, { id: "asc" }],
  undated: [{ publishedAt: "desc" }, { id: "desc" }],
  archive: [{ validUntil: "desc" }, { id: "desc" }],
} as const;

/** CLAUDE.md rule 6: headline + link by default; an excerpt needs the display mode AND recorded permission. */
const excerptAllowed = (s: { displayMode: string; permissionStatus: string }) =>
  s.displayMode === "HEADLINE_EXCERPT" && (s.permissionStatus === "GRANTED" || s.permissionStatus === "NOT_REQUIRED");

/** Lowercase UUID strings sort like Postgres compares uuid bytes, so the in-memory merge matches SQL order. */
const itemId = (item: NewsItem) => (item.kind === "official" ? item.announcement.id : item.article.id);
const cursorSchema = z.strictObject({ at: z.iso.datetime(), id: z.uuid() });
const encodeCursor = (at: string, id: string) => Buffer.from(JSON.stringify({ at, id })).toString("base64url");
function decodeCursor(raw: string): { at: Date; id: string } {
  try {
    const parsed = cursorSchema.safeParse(JSON.parse(Buffer.from(raw, "base64url").toString("utf8")));
    if (parsed.success) return { at: new Date(parsed.data.at), id: parsed.data.id.toLowerCase() };
  } catch {
    // fall through to the 400 below
  }
  throw badRequest("VALIDATION_FAILED", "Neispravan kursor.", [{ path: "cursor", code: "invalid", message: "Neispravan kursor." }]);
}

export function newsRoutes(deps: AppDeps) {
  const { db, clock } = deps;

  const publicAnnouncements = (now: Date) => ({
    contentState: "VISIBLE" as const,
    publishedAt: { not: null, lte: now },
    OR: [{ validUntil: null }, { validUntil: { gte: new Date(now.getTime() - ENDED_VISIBLE_DAYS * DAY_MS) } }],
    institution: { isActive: true },
  });

  async function memberInstitution(actor: Actor, slug: string) {
    const inst = await db.institution.findUnique({ where: { slug }, select: { id: true, cityId: true, isActive: true } });
    if (!inst || !inst.isActive) throw notFound("Institucija nije pronađena.");
    if (!actor.memberships.some((m) => m.institutionId === inst.id)) throw forbidden("Obavještenja objavljuje osoblje ove institucije.");
    return inst;
  }

  const clean = (v: string | null | undefined, multiline = false) => (v === undefined ? undefined : v === null ? null : cleanUserText(v, { multiline }) || null);
  const required = (v: string | null | undefined, field: string) => {
    if (!v) throw badRequest("VALIDATION_FAILED", "Polje je obavezno.", [{ path: field, code: "required", message: "Polje je obavezno." }]);
    return v;
  };

  /** Published, visible announcements of the city's active institutions, with the board's filters. */
  const boardBase = (cityId: string, now: Date, q: BoardQuery) => ({
    cityId,
    contentState: "VISIBLE" as const,
    publishedAt: { not: null, lte: now },
    institution: { isActive: true, ...(q.institution ? { slug: q.institution } : {}) },
    ...(q.type ? { type: q.type } : {}),
  });

  return [
    defineRoute({
      method: "get",
      path: "/cities/{citySlug}/board",
      summary: "City notice board: official announcements grouped by validity",
      tags: ["News"],
      auth: "public",
      request: { params: z.object({ citySlug: z.string().min(1).max(60) }), query: boardQuerySchema },
      responses: { 200: { description: "Board", schema: envelope(boardSchema) }, ...problems(400, 404) },
      handler: async ({ params, query, res }) => {
        const city = await db.city.findFirst({ where: { slug: params.citySlug, isActive: true }, select: { id: true } });
        if (!city) throw notFound("Grad nije pronađen.");
        const now = clock.now();
        const [groups, institutions] = await Promise.all([
          Promise.all(
            BOARD_GROUPS.map((g) =>
              db.officialAnnouncement.findMany({
                where: { AND: [boardBase(city.id, now, query), boardGroupWhere[g](now)] },
                orderBy: [...boardGroupOrder[g]],
                take: BOARD_GROUP_LIMITS[g],
                select: announcementSelect,
              }),
            ),
          ),
          db.institution.findMany({
            where: {
              isActive: true,
              announcements: {
                some: {
                  cityId: city.id,
                  contentState: "VISIBLE",
                  publishedAt: { not: null, lte: now },
                  OR: [{ validUntil: null }, { validUntil: { gte: new Date(now.getTime() - BOARD_ARCHIVE_DAYS * DAY_MS) } }],
                },
              },
            },
            select: { slug: true, name: true },
          }),
        ]);
        const board: Board = {
          now: now.toISOString(),
          archiveDays: BOARD_ARCHIVE_DAYS,
          groups: Object.fromEntries(BOARD_GROUPS.map((g, i) => [g, groups[i]!.map(toAnnouncement)])) as Board["groups"],
          institutions: institutions.sort((a, b) => a.name.localeCompare(b.name, "bs")),
        };
        // Short shared caching, as for /news: a withdrawn announcement leaves caches within about two minutes.
        res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=60");
        return { body: { data: board } };
      },
    }),
    defineRoute({
      method: "get",
      path: "/news",
      summary: "Merged city feed: official announcements and (demo) news",
      tags: ["News"],
      auth: "public",
      request: { query: newsQuerySchema },
      responses: {
        200: { description: "Feed", schema: z.strictObject({ data: z.array(newsItemSchema), meta: z.strictObject({ nextCursor: z.string().nullable(), hasMore: z.boolean() }) }) },
        ...problems(400, 404),
      },
      handler: async ({ query, res }) => {
        const city = await db.city.findFirst({ where: { slug: query.city, isActive: true }, select: { id: true } });
        if (!city) throw notFound("Grad nije pronađen.");
        const now = clock.now();
        const cursor = query.cursor ? decodeCursor(query.cursor) : null;
        // Keyset on (publishedAt, id) across both streams, so items published at the same instant are never skipped.
        const after = cursor ? [{ OR: [{ publishedAt: { lt: cursor.at } }, { publishedAt: cursor.at, id: { lt: cursor.id } }] }] : [];
        const take = query.limit + 1;
        const [announcements, articles] = await Promise.all([
          query.type === "news"
            ? []
            : db.officialAnnouncement.findMany({
                where: { cityId: city.id, ...publicAnnouncements(now), AND: after },
                orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
                take,
                select: announcementSelect,
              }),
          query.type === "official"
            ? []
            : db.newsArticle.findMany({
                where: {
                  contentState: "VISIBLE",
                  OR: [{ cityId: city.id }, { cityId: null }],
                  // Reuse-prohibited sources stay off until permission is recorded (CLAUDE.md rule 6; also a DB CHECK).
                  source: { isActive: true, OR: [{ reuseProhibited: false }, { permissionStatus: "GRANTED" }] },
                  publishedAt: { lte: now },
                  AND: after,
                },
                orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
                take,
                select: {
                  id: true,
                  title: true,
                  excerpt: true,
                  url: true,
                  isDemo: true,
                  publishedAt: true,
                  source: { select: { name: true, homepageUrl: true, displayMode: true, permissionStatus: true } },
                },
              }),
        ]);
        const merged: NewsItem[] = [
          ...announcements.map((a) => ({ kind: "official" as const, publishedAt: a.publishedAt!.toISOString(), announcement: toAnnouncement(a) })),
          ...articles.map((a) => ({
            kind: "news" as const,
            publishedAt: a.publishedAt.toISOString(),
            article: {
              id: a.id,
              title: a.title,
              excerpt: excerptAllowed(a.source) ? a.excerpt : null,
              url: a.isDemo ? null : a.url,
              isDemo: a.isDemo,
              source: { name: a.source.name, homepageUrl: a.source.homepageUrl },
            },
          })),
        ].sort((x, y) => y.publishedAt.localeCompare(x.publishedAt) || itemId(y).localeCompare(itemId(x)));
        const page = merged.slice(0, query.limit);
        const last = page.at(-1);
        const hasMore = merged.length > query.limit;
        // Short shared caching: a withdrawn announcement disappears from caches within about two minutes.
        res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=60");
        return { body: { data: page, meta: { nextCursor: hasMore && last ? encodeCursor(last.publishedAt, itemId(last)) : null, hasMore } } };
      },
    }),
    defineRoute({
      method: "get",
      path: "/news/sources",
      summary: "News sources with attribution and health (for the data sources page)",
      tags: ["News"],
      auth: "public",
      responses: { 200: { description: "Sources", schema: envelope(z.array(newsSourceSchema)) } },
      handler: async () => {
        const rows = await db.newsSource.findMany({
          orderBy: [{ isActive: "desc" }, { name: "asc" }],
          select: { id: true, name: true, type: true, homepageUrl: true, displayMode: true, permissionStatus: true, isActive: true, isDemo: true, lastSuccessAt: true, city: { select: { slug: true, name: true } } },
        });
        return { body: { data: rows.map((r) => ({ ...r, lastSuccessAt: r.lastSuccessAt?.toISOString() ?? null })) } };
      },
    }),
    defineRoute({
      method: "get",
      path: "/institutions/{slug}/announcements",
      summary: "Published announcements of an institution",
      tags: ["News"],
      auth: "public",
      request: { params: z.object({ slug: z.string().min(1).max(120) }) },
      responses: { 200: { description: "Announcements", schema: envelope(z.array(announcementSchema)) }, ...problems(404) },
      handler: async ({ params }) => {
        const inst = await db.institution.findUnique({ where: { slug: params.slug }, select: { id: true, isActive: true } });
        if (!inst?.isActive) throw notFound("Institucija nije pronađena.");
        const rows = await db.officialAnnouncement.findMany({
          where: { institutionId: inst.id, ...publicAnnouncements(clock.now()) },
          orderBy: { publishedAt: "desc" },
          take: 20,
          select: announcementSelect,
        });
        return { body: { data: rows.map(toAnnouncement) } };
      },
    }),
    defineRoute({
      method: "get",
      path: "/workspace/announcements",
      summary: "Announcements (drafts included) of the institutions I belong to",
      tags: ["News", "Workspace"],
      auth: "staff",
      responses: { 200: { description: "Announcements", schema: envelope(z.array(announcementSchema)) }, ...problems(401, 403) },
      handler: async ({ actor }) => {
        const rows = await db.officialAnnouncement.findMany({
          where: { institutionId: { in: actor!.memberships.map((m) => m.institutionId) }, contentState: "VISIBLE" },
          orderBy: [{ updatedAt: "desc" }],
          take: 100,
          select: announcementSelect,
        });
        return { body: { data: rows.map(toAnnouncement) } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/institutions/{slug}/announcements",
      summary: "Create an announcement (staff of the institution); optionally publish now",
      tags: ["News"],
      auth: "staff",
      request: { params: z.object({ slug: z.string().min(1).max(120) }), body: createAnnouncementBodySchema },
      responses: { 201: { description: "Created", schema: envelope(announcementSchema) }, ...problems(400, 401, 403, 404) },
      handler: async (ctx) => {
        const inst = await memberInstitution(ctx.actor!, ctx.params.slug);
        const b = ctx.body;
        const now = clock.now();
        const title = required(clean(b.title), "title");
        const body = required(clean(b.body, true), "body");
        const row = await db.$transaction(async (tx) => {
          const a = await tx.officialAnnouncement.create({
            data: {
              institutionId: inst.id,
              cityId: inst.cityId,
              authorId: ctx.actor!.userId,
              type: b.type,
              title,
              body,
              affectedArea: clean(b.affectedArea) ?? null,
              latitude: b.latitude ?? null,
              longitude: b.longitude ?? null,
              validFrom: b.validFrom ? new Date(b.validFrom) : null,
              validUntil: b.validUntil ? new Date(b.validUntil) : null,
              publishedAt: b.publish ? now : null,
            },
            select: announcementSelect,
          });
          if (b.publish) await recordAudit(tx, { action: "announcement.published", entityType: "announcement", entityId: a.id, actor: ctx.actor!, cityId: inst.cityId, institutionId: inst.id, ...meta(ctx) });
          return a;
        });
        return { status: 201, body: { data: toAnnouncement(row) } };
      },
    }),
    defineRoute({
      method: "patch",
      path: "/institutions/{slug}/announcements/{announcementId}",
      summary: "Edit, publish or take down an announcement (staff of the institution)",
      tags: ["News"],
      auth: "staff",
      request: { params: z.object({ slug: z.string().min(1).max(120), announcementId: z.uuid() }), body: updateAnnouncementBodySchema },
      responses: { 200: { description: "Updated", schema: envelope(announcementSchema) }, ...problems(400, 401, 403, 404) },
      handler: async (ctx) => {
        const inst = await memberInstitution(ctx.actor!, ctx.params.slug);
        const existing = await db.officialAnnouncement.findFirst({ where: { id: ctx.params.announcementId, institutionId: inst.id, contentState: "VISIBLE" }, select: { id: true, publishedAt: true, validFrom: true, validUntil: true } });
        if (!existing) throw notFound("Obavještenje nije pronađeno.");
        const b = ctx.body;
        const from = b.validFrom === undefined ? existing.validFrom : b.validFrom ? new Date(b.validFrom) : null;
        const until = b.validUntil === undefined ? existing.validUntil : b.validUntil ? new Date(b.validUntil) : null;
        if (from && until && from > until) throw badRequest("VALIDATION_FAILED", "Kraj mora biti nakon početka.", [{ path: "validUntil", code: "invalid", message: "Kraj mora biti nakon početka." }]);
        const publishing = b.published === true && !existing.publishedAt;
        const row = await db.$transaction(async (tx) => {
          const a = await tx.officialAnnouncement.update({
            where: { id: existing.id },
            data: {
              ...(b.type ? { type: b.type } : {}),
              ...(b.title !== undefined ? { title: required(clean(b.title), "title") } : {}),
              ...(b.body !== undefined ? { body: required(clean(b.body, true), "body") } : {}),
              ...(b.affectedArea !== undefined ? { affectedArea: clean(b.affectedArea) ?? null } : {}),
              ...(b.latitude !== undefined ? { latitude: b.latitude } : {}),
              ...(b.longitude !== undefined ? { longitude: b.longitude } : {}),
              validFrom: from,
              validUntil: until,
              ...(b.published === true && !existing.publishedAt ? { publishedAt: clock.now() } : {}),
              ...(b.published === false ? { publishedAt: null } : {}),
            },
            select: announcementSelect,
          });
          if (publishing) await recordAudit(tx, { action: "announcement.published", entityType: "announcement", entityId: a.id, actor: ctx.actor!, cityId: inst.cityId, institutionId: inst.id, ...meta(ctx) });
          return a;
        });
        return { body: { data: toAnnouncement(row) } };
      },
    }),
  ];
}
