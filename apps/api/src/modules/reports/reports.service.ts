// Reports: creation (idempotent), author edits, soft delete, photos, detail, feed, similar reports,
// map points and the author's own list (docs/API_DESIGN.md §5.7, docs/DATABASE_DESIGN.md §8).
// Authorization happens here, after loading the report, with the shared policy functions.
import {
  isTerminal,
  LIMITS,
  normalizeForSearch,
  REPORT_STATUSES,
  type CategoryGroup,
  type MapPoint,
  type MyReportCard,
  type ReportCard,
  type ReportDetail,
  type ReportSort,
  type ReportStatus,
  type SimilarReport,
} from "@mojgrad/shared";
import type { ResolvedAppDeps } from "../../app-deps.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { assertCitizen } from "../../core/auth/citizen.ts";
import { isAuthor, reportPolicy, type ReportPolicyTarget } from "../../core/auth/policies.ts";
import type { DbClient } from "../../core/db/database.ts";
import { AppError, badRequest, conflict, forbidden, notFound, unprocessable } from "../../core/errors/app-error.ts";
import { inBbox, type Bbox, type LatLng } from "../../core/geo/geo.ts";
import { cleanUserText } from "../../core/text/user-text.ts";
import { HOUR_MS } from "../../core/time/clock.ts";
import { Prisma } from "../../generated/prisma/client.ts";
import { suggestAdminUnit } from "../admin-units/admin-units.service.ts";
import { recordAudit } from "../audit/audit.ts";
import { findActiveCity, findCityById, listActiveCities, type CityContext } from "../cities/city-lookup.ts";
import { decodeCursor, encodeCursor, type CursorKey } from "./reports.cursor.ts";
import { queryFeed, queryMapPoints, querySimilarCandidates, type FeedRow, type ListFilters } from "./reports.queries.ts";
import { createReportViews } from "./reports.views.ts";

/** Same author, near-identical text, within 24 h → 409 DUPLICATE_CONTENT (docs/SECURITY.md §8). */
const DUPLICATE_CONTENT_SIMILARITY = 0.9;
const MAP_MAX_SPAN_DEGREES = 1.5;

export interface CreateReportInput {
  clientSubmissionId: string;
  citySlug: string;
  categoryId: string;
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  addressText?: string | null | undefined;
  locationNote?: string | null | undefined;
  imageIds: string[];
  isAnonymousPublic: boolean;
}

export interface UpdateReportInput {
  title?: string | undefined;
  description?: string | undefined;
  categoryId?: string | undefined;
  latitude?: number | undefined;
  longitude?: number | undefined;
  addressText?: string | null | undefined;
  locationNote?: string | null | undefined;
  isAnonymousPublic?: boolean | undefined;
}

export interface FeedQuery {
  status?: ReportStatus[] | undefined;
  category?: string[] | undefined;
  group?: CategoryGroup[] | undefined;
  q?: string | undefined;
  sort: ReportSort;
  near?: string | undefined;
  radius?: number | undefined;
  from?: string | undefined;
  to?: string | undefined;
  cursor?: string | undefined;
  limit: number;
}

export interface RequestMeta {
  requestId: string;
  ip: string | undefined;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fieldError = (path: string, code: string, message: string) => [{ path, code, message }];

export const searchText = (title: string, description: string) => normalizeForSearch(`${title} ${description}`);

export function createReportsService(deps: ResolvedAppDeps) {
  const { db, clock, rateLimits, storage, logger, config } = deps;
  const views = createReportViews(deps);

  // ───────────────────────── shared checks ─────────────────────────

  async function requireCity(slug: string, path: string): Promise<CityContext> {
    const city = await findActiveCity(db, slug);
    if (!city) throw unprocessable("VALIDATION_FAILED", "Grad nije pronađen.", fieldError(path, "unknown_city", "Grad nije pronađen."));
    return city;
  }

  async function requireActiveCategory(id: string) {
    const category = await db.category.findUnique({ where: { id }, select: { id: true, isActive: true } });
    if (!category?.isActive) {
      throw unprocessable("CATEGORY_INACTIVE", "Kategorija nije dostupna. Odaberi drugu.", fieldError("categoryId", "category_inactive", "Kategorija nije dostupna."));
    }
  }

  /** Inside the city's bbox; otherwise suggest the city that covers the point (docs/DATABASE_DESIGN.md §11). */
  async function assertCoverage(city: CityContext, point: LatLng): Promise<void> {
    if (inBbox(point, city.bbox)) return;
    const other = (await listActiveCities(db)).find((c) => c.id !== city.id && inBbox(point, c.bbox));
    const message = other ? `Lokacija je u području grada ${other.name}.` : "Lokacija je izvan područja pokrivenosti.";
    throw new AppError(422, "LOCATION_OUT_OF_COVERAGE", message, {
      fieldErrors: [
        { path: "latitude", code: "out_of_coverage", message },
        { path: "longitude", code: "out_of_coverage", message },
      ],
      ...(other ? { meta: { suggestedCity: { slug: other.slug, name: other.name } } } : {}),
    });
  }

  /** NFC, no control/zero-width/bidi characters (docs/SECURITY.md §6); minimum lengths re-checked afterwards. */
  function cleanTexts<T extends Pick<UpdateReportInput, "title" | "description" | "addressText" | "locationNote">>(input: T): T {
    const out = { ...input };
    const tooShort = (path: string, min: number) =>
      badRequest("VALIDATION_FAILED", "Neki podaci nisu ispravni.", fieldError(path, "too_small", `Unesi najmanje ${min} znakova.`));
    if (input.title !== undefined) {
      out.title = cleanUserText(input.title, { multiline: false });
      if (out.title.length < LIMITS.reportTitle.min) throw tooShort("title", LIMITS.reportTitle.min);
    }
    if (input.description !== undefined) {
      out.description = cleanUserText(input.description, { multiline: true });
      if (out.description.length < LIMITS.reportDescription.min) throw tooShort("description", LIMITS.reportDescription.min);
    }
    for (const key of ["addressText", "locationNote"] as const) {
      const value = input[key];
      if (value !== undefined) out[key] = value === null ? null : cleanUserText(value, { multiline: false }) || null;
    }
    return out;
  }

  function assertUniqueIds(ids: string[]): void {
    if (new Set(ids).size !== ids.length) {
      throw badRequest("VALIDATION_FAILED", "Ista fotografija je navedena više puta.", fieldError("imageIds", "duplicate", "Ista fotografija je navedena više puta."));
    }
  }

  const pendingImageInvalid = () =>
    unprocessable(
      "PENDING_IMAGE_INVALID",
      "Neka fotografija nije dostupna (istekla je, već je iskorištena ili nije tvoja). Dodaj je ponovo.",
      fieldError("imageIds", "pending_image_invalid", "Fotografija nije dostupna."),
    );

  /**
   * Claims PENDING evidence photos of `uploaderId` for a report, keeping the request order. All or
   * nothing: if any id is not claimable the caller's transaction is rolled back.
   */
  async function attachPending(tx: DbClient, reportId: string, uploaderId: string, imageIds: string[], startPosition: number): Promise<void> {
    if (imageIds.length === 0) return;
    const now = clock.now();
    const claimed = await tx.$executeRaw`
      UPDATE report_images AS i
      SET report_id = ${reportId}::uuid, state = 'ATTACHED', expires_at = NULL,
          position = ${startPosition}::int + t.ord::int - 1, updated_at = ${now}
      FROM unnest(${imageIds}::uuid[]) WITH ORDINALITY AS t(id, ord)
      WHERE i.id = t.id AND i.uploader_id = ${uploaderId}::uuid AND i.state = 'PENDING'
        AND i.report_id IS NULL AND i.kind = 'EVIDENCE' AND i.expires_at > ${now}`;
    if (claimed !== imageIds.length) throw pendingImageInvalid();
  }

  async function loadTarget(reportId: string) {
    return db.report.findUnique({
      where: { id: reportId },
      select: { id: true, number: true, authorId: true, cityId: true, status: true, contentState: true, resolvedAt: true, title: true, description: true },
    });
  }

  /** 404 unless readable, 403 unless the author, then the action-specific state rule (409). */
  function authorize(actor: Actor, target: ReportPolicyTarget, allowed: (a: Actor, r: ReportPolicyTarget) => boolean): void {
    if (!reportPolicy.read(actor, target)) throw notFound("Prijava nije pronađena.");
    if (!isAuthor(actor, target)) throw forbidden("Samo autor može mijenjati prijavu.");
    if (!allowed(actor, target)) {
      throw conflict("REPORT_NOT_EDITABLE", "Prijava se više ne može mijenjati jer je institucija već započela obradu.", { status: target.status });
    }
  }

  async function detailOrThrow(where: { id: string } | { number: number }, actor: Actor | null): Promise<ReportDetail> {
    const row = await views.loadRow(where);
    if (!row || !reportPolicy.read(actor, row)) throw notFound("Prijava nije pronađena.");
    return views.detail(row, actor);
  }

  // ───────────────────────── list helpers ─────────────────────────

  async function resolveCategories(entries: string[] | undefined): Promise<string[] | null | "none"> {
    if (!entries?.length) return null;
    const ids = entries.filter((e) => UUID_PATTERN.test(e));
    const slugs = entries.filter((e) => !UUID_PATTERN.test(e));
    const rows = await db.category.findMany({
      where: { OR: [...(ids.length ? [{ id: { in: ids } }] : []), ...(slugs.length ? [{ slug: { in: slugs } }] : [])] },
      select: { id: true },
    });
    return rows.length ? rows.map((r) => r.id) : "none";
  }

  function parseDateRange(from: string | undefined, to: string | undefined) {
    if (from && to && from > to) {
      throw badRequest("VALIDATION_FAILED", "Početni datum mora biti prije krajnjeg.", fieldError("query.from", "invalid_range", "Početni datum mora biti prije krajnjeg."));
    }
    return { from: from ?? null, to: to ?? null };
  }

  function parseNear(near: string | undefined): LatLng | null {
    if (!near) return null;
    const [lat, lng] = near.split(",").map(Number);
    if (lat === undefined || lng === undefined || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw badRequest("VALIDATION_FAILED", "Neispravna lokacija.", fieldError("query.near", "invalid_point", "Neispravna lokacija."));
    }
    return { lat, lng };
  }

  function parseBbox(raw: string): Bbox {
    const [minLng, minLat, maxLng, maxLat] = raw.split(",").map(Number) as [number, number, number, number];
    const invalid = (message: string) => badRequest("VALIDATION_FAILED", message, fieldError("query.bbox", "invalid_bbox", message));
    if ([minLng, minLat, maxLng, maxLat].some((v) => !Number.isFinite(v)) || Math.abs(minLat) > 90 || Math.abs(maxLat) > 90 || Math.abs(minLng) > 180 || Math.abs(maxLng) > 180) {
      throw invalid("Neispravno područje mape.");
    }
    if (minLat >= maxLat || minLng >= maxLng) throw invalid("Neispravno područje mape.");
    if (maxLat - minLat > MAP_MAX_SPAN_DEGREES || maxLng - minLng > MAP_MAX_SPAN_DEGREES) throw invalid("Područje je preveliko. Približi mapu.");
    return { minLat, minLng, maxLat, maxLng };
  }

  async function listFilters(
    citySlug: string,
    q: { status?: ReportStatus[] | undefined; category?: string[] | undefined; group?: CategoryGroup[] | undefined; from?: string | undefined; to?: string | undefined },
  ): Promise<ListFilters | null> {
    const city = await findActiveCity(db, citySlug);
    if (!city) throw notFound("Grad nije pronađen.");
    const categoryIds = await resolveCategories(q.category);
    if (categoryIds === "none") return null; // unknown categories match nothing
    const { from, to } = parseDateRange(q.from, q.to);
    return {
      cityId: city.id,
      timezone: city.timezone,
      statuses: q.status?.length ? [...new Set(q.status)] : null,
      categoryIds,
      groups: q.group?.length ? [...new Set(q.group)] : null,
      from,
      to,
    };
  }

  function nextCursorFor(sort: ReportSort, row: FeedRow): string {
    switch (sort) {
      case "newest":
        return encodeCursor("newest", [row.created_at.toISOString()], row.id);
      case "recently_resolved":
        return encodeCursor("recently_resolved", [(row.resolved_at ?? row.created_at).toISOString()], row.id);
      case "most_supported":
        return encodeCursor("most_supported", [row.upvote_count - row.downvote_count, row.upvote_count, row.created_at.toISOString()], row.id);
      case "nearby":
        return encodeCursor("nearby", [row.dist ?? 0], row.id);
    }
  }

  return {
    // ───────────────────────── create ─────────────────────────

    async create(actor: Actor, raw: CreateReportInput, meta: RequestMeta): Promise<{ created: boolean; report: ReportDetail }> {
      // Citizens report; an institution's account works in its own interface (ADR 029).
      assertCitizen(actor, { mailEnabled: config.mailEnabled }, "Potvrdi e-mail adresu da možeš prijaviti problem.");
      const existing = await db.report.findUnique({
        where: { authorId_clientSubmissionId: { authorId: actor.userId, clientSubmissionId: raw.clientSubmissionId } },
        select: { id: true },
      });
      // A retry of the same submission returns the original, even if the payload changed meanwhile.
      if (existing) return { created: false, report: await detailOrThrow({ id: existing.id }, actor) };

      const input = cleanTexts(raw);
      assertUniqueIds(input.imageIds);
      const city = await requireCity(input.citySlug, "citySlug");
      await requireActiveCategory(input.categoryId);
      const point = { lat: input.latitude, lng: input.longitude };
      await assertCoverage(city, point);

      const text = searchText(input.title, input.description);
      const now = clock.now();
      const [dupe] = await db.$queryRaw<{ id: string; number: number }[]>`
        SELECT id, number FROM reports
        WHERE author_id = ${actor.userId}::uuid AND content_state <> 'DELETED'
          AND client_submission_id IS DISTINCT FROM ${input.clientSubmissionId}::uuid
          AND created_at > ${new Date(now.getTime() - 24 * HOUR_MS)}
          AND similarity(search_text, ${text}) > ${DUPLICATE_CONTENT_SIMILARITY}
        ORDER BY created_at DESC LIMIT 1`;
      if (dupe) {
        throw conflict("DUPLICATE_CONTENT", `Već si poslao/la gotovo istu prijavu (#${dupe.number}).`, { reportId: dupe.id, number: dupe.number });
      }

      // Counted only for real submissions (an idempotent retry above costs nothing).
      await rateLimits.consume("reportCreateIp", meta.ip ?? "unknown");
      await rateLimits.consume("reportCreate", actor.userId);

      const unit = await suggestAdminUnit(db, city.id, point);
      let reportId: string;
      try {
        reportId = await db.$transaction(async (tx) => {
          // Inserting first means a concurrent duplicate submission waits on the unique index
          // (author_id, client_submission_id) and then fails with P2002, before touching images.
          const report = await tx.report.create({
            data: {
              cityId: city.id,
              categoryId: input.categoryId,
              authorId: actor.userId,
              adminUnitId: unit?.id ?? null,
              title: input.title,
              description: input.description,
              searchText: text,
              latitude: input.latitude,
              longitude: input.longitude,
              addressText: input.addressText ?? null,
              locationNote: input.locationNote ?? null,
              isAnonymousPublic: input.isAnonymousPublic,
              clientSubmissionId: input.clientSubmissionId,
              followerCount: 1,
            },
            select: { id: true, number: true, createdAt: true },
          });
          await attachPending(tx, report.id, actor.userId, input.imageIds, 0);
          await tx.reportStatusHistory.create({
            data: { reportId: report.id, fromStatus: null, toStatus: "SUBMITTED", changedById: actor.userId, isPublic: true, createdAt: report.createdAt },
          });
          await tx.reportFollower.create({ data: { reportId: report.id, userId: actor.userId } });
          await recordAudit(tx, {
            action: "report.created",
            entityType: "report",
            entityId: report.id,
            actor,
            cityId: city.id,
            metadata: { number: report.number, images: input.imageIds.length, anonymous: input.isAnonymousPublic },
            requestId: meta.requestId,
            ip: meta.ip,
          });
          return report.id;
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
          const winner = await db.report.findUnique({
            where: { authorId_clientSubmissionId: { authorId: actor.userId, clientSubmissionId: input.clientSubmissionId } },
            select: { id: true },
          });
          if (winner) return { created: false, report: await detailOrThrow({ id: winner.id }, actor) };
        }
        throw err;
      }
      return { created: true, report: await detailOrThrow({ id: reportId }, actor) };
    },

    // ───────────────────────── read ─────────────────────────

    detailById: (id: string, actor: Actor | null) => detailOrThrow({ id }, actor),
    detailByNumber: (number: number, actor: Actor | null) => detailOrThrow({ number }, actor),

    // ───────────────────────── author edits ─────────────────────────

    async update(actor: Actor, reportId: string, raw: UpdateReportInput, meta: RequestMeta): Promise<ReportDetail> {
      const input = cleanTexts(raw);
      const fields = Object.entries(input)
        .filter(([, v]) => v !== undefined)
        .map(([k]) => k);
      if (fields.length === 0) throw badRequest("VALIDATION_FAILED", "Nema izmjena za spremanje.");

      const current = await loadTarget(reportId);
      if (!current) throw notFound("Prijava nije pronađena.");
      authorize(actor, current, reportPolicy.edit);

      if (input.categoryId !== undefined) await requireActiveCategory(input.categoryId);
      let adminUnitId: string | null | undefined;
      if (input.latitude !== undefined && input.longitude !== undefined) {
        const city = await findCityById(db, current.cityId);
        if (!city) throw notFound("Prijava nije pronađena.");
        const point = { lat: input.latitude, lng: input.longitude };
        await assertCoverage(city, point);
        adminUnitId = (await suggestAdminUnit(db, city.id, point))?.id ?? null;
      }

      const title = input.title ?? current.title;
      const description = input.description ?? current.description;
      const now = clock.now();
      await db.$transaction(async (tx) => {
        // Conditional update: a status change in between makes this a no-op → 409.
        const { count } = await tx.report.updateMany({
          where: { id: reportId, authorId: actor.userId, status: "SUBMITTED", contentState: "VISIBLE" },
          data: {
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.title !== undefined || input.description !== undefined ? { searchText: searchText(title, description) } : {}),
            ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
            ...(input.latitude !== undefined && input.longitude !== undefined ? { latitude: input.latitude, longitude: input.longitude, adminUnitId } : {}),
            ...(input.addressText !== undefined ? { addressText: input.addressText } : {}),
            ...(input.locationNote !== undefined ? { locationNote: input.locationNote } : {}),
            ...(input.isAnonymousPublic !== undefined ? { isAnonymousPublic: input.isAnonymousPublic } : {}),
            editedAt: now,
          },
        });
        if (count === 0) throw conflict("REPORT_NOT_EDITABLE", "Prijava se više ne može mijenjati jer je institucija već započela obradu.");
        await recordAudit(tx, {
          action: "report.edited",
          entityType: "report",
          entityId: reportId,
          actor,
          cityId: current.cityId,
          metadata: { fields },
          requestId: meta.requestId,
          ip: meta.ip,
        });
      });
      return detailOrThrow({ id: reportId }, actor);
    },

    async remove(actor: Actor, reportId: string, meta: RequestMeta): Promise<void> {
      const current = await loadTarget(reportId);
      if (!current) throw notFound("Prijava nije pronađena.");
      authorize(actor, current, reportPolicy.delete);
      const now = clock.now();
      await db.$transaction(async (tx) => {
        const { count } = await tx.report.updateMany({
          where: { id: reportId, authorId: actor.userId, status: "SUBMITTED", contentState: "VISIBLE" },
          data: { contentState: "DELETED", deletedAt: now },
        });
        if (count === 0) throw conflict("REPORT_NOT_EDITABLE", "Prijava se više ne može obrisati.");
        await recordAudit(tx, {
          action: "report.deleted_by_author",
          entityType: "report",
          entityId: reportId,
          actor,
          cityId: current.cityId,
          metadata: { number: current.number },
          requestId: meta.requestId,
          ip: meta.ip,
        });
      });
    },

    async attachImages(actor: Actor, reportId: string, imageIds: string[], meta: RequestMeta): Promise<ReportDetail> {
      assertUniqueIds(imageIds);
      const current = await loadTarget(reportId);
      if (!current) throw notFound("Prijava nije pronađena.");
      authorize(actor, current, reportPolicy.addImages);

      await db.$transaction(async (tx) => {
        // Serialise concurrent attaches on the report so the 6-photo limit holds.
        await tx.$queryRaw`SELECT id FROM reports WHERE id = ${reportId}::uuid FOR UPDATE`;
        const gallery = await tx.reportImage.aggregate({
          where: { reportId, state: { in: ["ATTACHED", "QUARANTINED"] }, kind: "EVIDENCE", statusHistoryId: null, feedbackId: null },
          _count: { _all: true },
          _max: { position: true },
        });
        if (gallery._count._all + imageIds.length > LIMITS.citizenImagesPerReport) {
          throw unprocessable(
            "TOO_MANY_IMAGES",
            `Prijava može imati najviše ${LIMITS.citizenImagesPerReport} fotografija.`,
            fieldError("imageIds", "too_many_images", `Najviše ${LIMITS.citizenImagesPerReport} fotografija.`),
          );
        }
        await attachPending(tx, reportId, actor.userId, imageIds, (gallery._max.position ?? -1) + 1);
        await recordAudit(tx, {
          action: "report.edited",
          entityType: "report",
          entityId: reportId,
          actor,
          cityId: current.cityId,
          metadata: { imagesAdded: imageIds },
          requestId: meta.requestId,
          ip: meta.ip,
        });
      });
      return detailOrThrow({ id: reportId }, actor);
    },

    async removeImage(actor: Actor, reportId: string, imageId: string, meta: RequestMeta): Promise<void> {
      const current = await loadTarget(reportId);
      if (!current) throw notFound("Prijava nije pronađena.");
      authorize(actor, current, reportPolicy.removeImage);
      const image = await db.reportImage.findFirst({
        where: { id: imageId, reportId, state: "ATTACHED", kind: "EVIDENCE", statusHistoryId: null, feedbackId: null },
        select: { id: true, storageKey: true },
      });
      if (!image) throw notFound("Fotografija nije pronađena.");
      await db.$transaction(async (tx) => {
        await tx.reportImage.delete({ where: { id: image.id } });
        await recordAudit(tx, {
          action: "report.edited",
          entityType: "report",
          entityId: reportId,
          actor,
          cityId: current.cityId,
          metadata: { imageRemoved: image.id },
          requestId: meta.requestId,
          ip: meta.ip,
        });
      });
      // Files go after the commit; a failure only leaves an unreferenced folder behind.
      await storage.deletePrefix(image.storageKey).catch((err: unknown) => logger.warn({ err, imageId }, "image files not deleted"));
    },

    // ───────────────────────── lists ─────────────────────────

    async feed(citySlug: string, q: FeedQuery, actor: Actor | null): Promise<{ data: ReportCard[]; meta: { nextCursor: string | null; hasMore: boolean } }> {
      const empty = { data: [], meta: { nextCursor: null, hasMore: false } };
      const near = parseNear(q.near);
      if (q.sort === "nearby" && !near) {
        throw badRequest("VALIDATION_FAILED", "Za prikaz u blizini potrebna je lokacija.", fieldError("query.near", "required", "Potrebna je lokacija."));
      }
      if (q.radius !== undefined && !near) {
        throw badRequest("VALIDATION_FAILED", "Radijus zahtijeva lokaciju.", fieldError("query.near", "required", "Potrebna je lokacija."));
      }
      const after = q.cursor ? decodeCursor(q.cursor, q.sort) : null;
      const filters = await listFilters(citySlug, q);
      if (!filters) return empty;

      // "Najpodržanije" ranks open reports only (docs/ARCHITECTURE.md §10.1).
      if (q.sort === "most_supported") {
        filters.statuses = (filters.statuses ?? [...REPORT_STATUSES]).filter((s) => !isTerminal(s));
        if (filters.statuses.length === 0) return empty;
      }
      let search: { normalized: string; terms: string[] } | null = null;
      if (q.q) {
        const normalized = normalizeForSearch(q.q);
        if (!normalized) return empty;
        search = { normalized, terms: normalized.split(" ").slice(0, 8) };
      }

      const rows = await queryFeed(db, {
        ...filters,
        search,
        near,
        radiusMeters: q.radius ?? LIMITS.nearbyRadiusMeters.default,
        sort: q.sort,
        after: after as { key: CursorKey<ReportSort>; id: string } | null,
        limit: q.limit,
      });
      const hasMore = rows.length > q.limit;
      const page = rows.slice(0, q.limit);
      const distances = q.sort === "nearby" ? new Map(page.map((r) => [r.id, r.dist ?? 0])) : undefined;
      const data = await views.cards(
        page.map((r) => r.id),
        actor,
        distances,
      );
      const last = page[page.length - 1];
      return { data, meta: { nextCursor: hasMore && last ? nextCursorFor(q.sort, last) : null, hasMore } };
    },

    async mine(actor: Actor, q: { cursor?: string | undefined; limit: number }): Promise<{ data: MyReportCard[]; meta: { nextCursor: string | null; hasMore: boolean } }> {
      const after = q.cursor ? decodeCursor(q.cursor, "mine") : null;
      const ts = after ? new Date(after.key[0]) : null;
      const rows = await db.report.findMany({
        where: {
          authorId: actor.userId,
          contentState: { not: "DELETED" },
          ...(after && ts ? { OR: [{ createdAt: { lt: ts } }, { createdAt: ts, id: { lt: after.id } }] } : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: q.limit + 1,
        select: { id: true, createdAt: true },
      });
      const hasMore = rows.length > q.limit;
      const page = rows.slice(0, q.limit);
      const last = page[page.length - 1];
      return {
        data: await views.myCards(
          page.map((r) => r.id),
          actor,
        ),
        meta: { nextCursor: hasMore && last ? encodeCursor("mine", [last.createdAt.toISOString()], last.id) : null, hasMore },
      };
    },

    async similar(actor: Actor | null, q: { city: string; category: string; lat: number; lng: number; text?: string | undefined }): Promise<SimilarReport[]> {
      const city = await findActiveCity(db, q.city);
      if (!city) throw notFound("Grad nije pronađen.");
      const category = await db.category.findUnique({ where: { id: q.category }, select: { id: true, group: true } });
      if (!category) throw notFound("Kategorija nije pronađena.");
      const normalized = q.text ? normalizeForSearch(q.text) : "";
      const candidates = await querySimilarCandidates(db, {
        cityId: city.id,
        categoryId: category.id,
        group: category.group,
        point: { lat: q.lat, lng: q.lng },
        text: normalized || null,
        now: clock.now(),
      });
      // Closer, textually similar and same-category reports first (weights sum to 1).
      const radius = LIMITS.similarRadiusMeters;
      const ranked = candidates
        .map((c) => {
          const proximity = Math.max(0, 1 - c.dist / radius);
          const textSimilarity = Math.min(1, Math.max(0, c.sim));
          const score = 0.5 * proximity + 0.4 * textSimilarity + (c.same_category ? 0.1 : 0);
          return { id: c.id, distanceMeters: Math.round(c.dist), textSimilarity: Math.round(textSimilarity * 1000) / 1000, score: Math.round(score * 1000) / 1000 };
        })
        .sort((a, b) => b.score - a.score || a.distanceMeters - b.distanceMeters || (a.id < b.id ? -1 : 1))
        .slice(0, 5);
      const cards = await views.cards(
        ranked.map((r) => r.id),
        actor,
      );
      const byId = new Map(cards.map((c) => [c.id, c]));
      return ranked.flatMap((r) => {
        const card = byId.get(r.id);
        return card ? [{ card, distanceMeters: r.distanceMeters, textSimilarity: r.textSimilarity, score: r.score }] : [];
      });
    },

    async map(q: {
      city: string;
      bbox: string;
      status?: ReportStatus[] | undefined;
      category?: string[] | undefined;
      group?: CategoryGroup[] | undefined;
      from?: string | undefined;
      to?: string | undefined;
    }): Promise<{ points: MapPoint[]; truncated: boolean; total: number }> {
      const bbox = parseBbox(q.bbox);
      const filters = await listFilters(q.city, q);
      if (!filters) return { points: [], truncated: false, total: 0 };
      const { rows, total } = await queryMapPoints(db, filters, bbox, LIMITS.mapPointCap);
      return {
        points: rows.map((r) => ({
          id: r.id,
          number: r.number,
          lat: r.latitude,
          lng: r.longitude,
          status: r.status,
          categoryId: r.category_id,
          net: r.net,
          title: r.title.length > 80 ? `${r.title.slice(0, 79)}…` : r.title,
        })),
        truncated: total > rows.length,
        total,
      };
    },
  };
}

export type ReportsService = ReturnType<typeof createReportsService>;
