// Citizen initiatives and volunteering (docs/API_DESIGN.md §5.17, Phase 12.1): list, detail, create,
// organiser edits and status changes, support and sign-ups (row lock + counter deltas, like votes),
// organiser updates (an important one notifies supporters and participants once) and endorsement by
// staff of an institution in the city or a Super Admin (ARCHITECTURE Q12). Authorization happens
// here, after loading the initiative, with the shared policy functions.
import {
  ACTIVE_INITIATIVE_STATUSES,
  LIMITS,
  PAST_INITIATIVE_STATUSES,
  canTransitionInitiative,
  initiativeScheduleProblem,
  type AuthorRef,
  type CreateInitiativeBody,
  type CreateInitiativeUpdateBody,
  type InitiativeCard,
  type InitiativeDetail,
  type InitiativeEngagement,
  type InitiativeListQuery,
  type UpdateInitiativeBody,
} from "@mojgrad/shared";
import type { ResolvedAppDeps } from "../../app-deps.ts";
import { hasMembership, isModerator, isSuperAdmin, type Actor } from "../../core/auth/actor.ts";
import { assertCitizen } from "../../core/auth/citizen.ts";
import { initiativePolicy, isOrganizer, type EndorsementTarget, type InitiativePolicyTarget } from "../../core/auth/policies.ts";
import type { DbClient } from "../../core/db/database.ts";
import { AppError, badRequest, conflict, forbidden, notFound, unprocessable } from "../../core/errors/app-error.ts";
import { inBbox, type LatLng } from "../../core/geo/geo.ts";
import { mediaUrl } from "../../core/storage/urls.ts";
import { cleanUserText } from "../../core/text/user-text.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import { recordAudit } from "../audit/audit.ts";
import { findActiveCity, listActiveCities, type CityContext } from "../cities/city-lookup.ts";
import { imageRowSelect, toImageRef, type StoredImageRow } from "../media/media.service.ts";

type Meta = { requestId: string; ip: string | undefined };

const cardSelect = {
  id: true,
  title: true,
  goal: true,
  category: true,
  status: true,
  addressText: true,
  eventStartAt: true,
  eventEndAt: true,
  supportCount: true,
  participantCount: true,
  isDemo: true,
  createdAt: true,
  cityId: true,
  organizerId: true,
  contentState: true,
  endorsedAt: true,
  endorsedByInstitutionId: true,
  city: { select: { slug: true, name: true } },
  organizer: { select: { id: true, displayName: true, avatarKey: true, status: true } },
  endorsedBy: { select: { id: true, slug: true, name: true, logoKey: true, verification: true } },
} as const satisfies Prisma.CitizenInitiativeSelect;

const detailSelect = {
  ...cardSelect,
  description: true,
  latitude: true,
  longitude: true,
  hiddenReason: true,
} as const satisfies Prisma.CitizenInitiativeSelect;

type CardRow = Prisma.CitizenInitiativeGetPayload<{ select: typeof cardSelect }>;
type DetailRow = Prisma.CitizenInitiativeGetPayload<{ select: typeof detailSelect }>;

const targetSelect = {
  id: true,
  title: true,
  organizerId: true,
  cityId: true,
  status: true,
  contentState: true,
  eventStartAt: true,
  eventEndAt: true,
  latitude: true,
  longitude: true,
  endorsedByInstitutionId: true,
} as const satisfies Prisma.CitizenInitiativeSelect;
type TargetRow = Prisma.CitizenInitiativeGetPayload<{ select: typeof targetSelect }>;

const fieldError = (path: string, code: string, message: string) => [{ path, code, message }];
const notFoundInitiative = () => notFound("Inicijativa nije pronađena.");
const closed = (status: string) =>
  conflict("INITIATIVE_CLOSED", "Inicijativa je završena ili otkazana, pa se više ne može mijenjati ni podržati.", { status });

const encodeCursor = (createdAt: Date, id: string) => Buffer.from(`${createdAt.toISOString()}|${id}`).toString("base64url");
function decodeCursor(raw: string): { createdAt: Date; id: string } {
  const [iso, id] = Buffer.from(raw, "base64url").toString("utf8").split("|");
  const createdAt = new Date(iso ?? "");
  if (!id || Number.isNaN(createdAt.getTime())) throw badRequest("VALIDATION_FAILED", "Neispravan kursor.");
  return { createdAt, id };
}

const toDate = (value: string | null | undefined): Date | null => (value ? new Date(value) : null);
const sameTime = (a: Date | null, b: Date | null) => (a?.getTime() ?? null) === (b?.getTime() ?? null);

export function createInitiativesService(deps: ResolvedAppDeps) {
  const { db, config, clock, rateLimits } = deps;
  const policyCtx = { mailEnabled: config.mailEnabled };

  // ───────────────────────── read models ─────────────────────────

  function organizerRef(r: CardRow): AuthorRef {
    if (r.organizer.status === "DELETED") return { kind: "former_user" };
    return {
      kind: "user",
      id: r.organizer.id,
      displayName: r.organizer.displayName,
      avatarUrl: r.organizer.avatarKey ? mediaUrl(config, r.organizer.avatarKey, "256.webp") : null,
    };
  }

  function endorsementOf(r: CardRow): InitiativeCard["endorsement"] {
    if (!r.endorsedBy || !r.endorsedAt) return null;
    const i = r.endorsedBy;
    return {
      institution: { slug: i.slug, name: i.name, logoUrl: i.logoKey ? mediaUrl(config, i.logoKey, "256.webp") : null, verification: i.verification },
      endorsedAt: r.endorsedAt.toISOString(),
    };
  }

  const imageAlt = (r: Pick<CardRow, "title">) => `Fotografija inicijative: ${r.title}`;

  /** Fixed number of queries for any page size: photos, my support, my sign-ups. */
  async function loadContext(ids: string[], viewer: Actor | null) {
    const covers = new Map<string, StoredImageRow>();
    const supported = new Set<string>();
    const participating = new Set<string>();
    if (ids.length === 0) return { covers, supported, participating };
    const [images, supports, participations] = await Promise.all([
      db.initiativeImage.findMany({
        where: { initiativeId: { in: ids }, state: "ATTACHED" },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { ...imageRowSelect, initiativeId: true },
      }),
      viewer ? db.initiativeSupport.findMany({ where: { initiativeId: { in: ids }, userId: viewer.userId }, select: { initiativeId: true } }) : [],
      viewer
        ? db.initiativeParticipant.findMany({ where: { initiativeId: { in: ids }, userId: viewer.userId, cancelledAt: null }, select: { initiativeId: true } })
        : [],
    ]);
    for (const img of images) if (img.initiativeId && !covers.has(img.initiativeId)) covers.set(img.initiativeId, img);
    for (const s of supports) supported.add(s.initiativeId);
    for (const p of participations) participating.add(p.initiativeId);
    return { covers, supported, participating };
  }

  function toCard(r: CardRow, ctx: Awaited<ReturnType<typeof loadContext>>, viewer: Actor | null): InitiativeCard {
    const cover = ctx.covers.get(r.id);
    return {
      id: r.id,
      title: r.title,
      goal: r.goal,
      category: r.category,
      status: r.status,
      city: r.city,
      addressText: r.addressText,
      eventStartAt: r.eventStartAt?.toISOString() ?? null,
      eventEndAt: r.eventEndAt?.toISOString() ?? null,
      supportCount: r.supportCount,
      participantCount: r.participantCount,
      organizer: organizerRef(r),
      endorsement: endorsementOf(r),
      coverImage: cover ? toImageRef(config, cover, imageAlt(r)) : null,
      isDemo: r.isDemo,
      createdAt: r.createdAt.toISOString(),
      viewer: viewer ? { supported: ctx.supported.has(r.id), participating: ctx.participating.has(r.id) } : null,
    };
  }

  async function endorsableInstitutions(viewer: Actor | null, target: InitiativePolicyTarget & EndorsementTarget): Promise<{ id: string; slug: string; name: string }[]> {
    if (!viewer || !initiativePolicy.endorse(viewer, target)) return [];
    if (isSuperAdmin(viewer)) {
      return db.institution.findMany({ where: { cityId: target.cityId, isActive: true }, orderBy: { name: "asc" }, select: { id: true, slug: true, name: true } });
    }
    return viewer.memberships.filter((m) => m.cityId === target.cityId).map((m) => ({ id: m.institutionId, slug: m.institutionSlug, name: m.institutionName }));
  }

  async function toDetail(r: DetailRow, viewer: Actor | null): Promise<InitiativeDetail> {
    const organizer = isOrganizer(viewer, r);
    const [ctx, images, updates, participants, endorsable] = await Promise.all([
      loadContext([r.id], viewer),
      db.initiativeImage.findMany({ where: { initiativeId: r.id, state: "ATTACHED" }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: imageRowSelect }),
      db.initiativeUpdate.findMany({
        where: { initiativeId: r.id },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 50,
        select: { id: true, body: true, isImportant: true, createdAt: true },
      }),
      organizer
        ? db.initiativeParticipant.findMany({
            where: { initiativeId: r.id, cancelledAt: null, user: { status: { not: "DELETED" } } },
            orderBy: { createdAt: "asc" },
            take: 500,
            select: { createdAt: true, user: { select: { displayName: true } } },
          })
        : null,
      endorsableInstitutions(viewer, r),
    ]);
    return {
      ...toCard(r, ctx, viewer),
      description: r.description,
      latitude: r.latitude,
      longitude: r.longitude,
      images: images.map((img) => toImageRef(config, img, imageAlt(r))),
      updates: updates.map((u) => ({ id: u.id, body: u.body, isImportant: u.isImportant, createdAt: u.createdAt.toISOString() })),
      contentState: r.contentState,
      hiddenReason: r.contentState !== "VISIBLE" && (organizer || isModerator(viewer)) ? r.hiddenReason : null,
      participants: participants ? participants.map((p) => ({ displayName: p.user.displayName, joinedAt: p.createdAt.toISOString() })) : null,
      permissions: {
        manage: initiativePolicy.manage(viewer, r),
        endorse: initiativePolicy.endorse(viewer, r),
        withdrawEndorsement: initiativePolicy.withdrawEndorsement(viewer, r),
        flag: initiativePolicy.flag(viewer, r, policyCtx),
      },
      endorsableInstitutions: endorsable,
    };
  }

  async function detailOrThrow(id: string, viewer: Actor | null): Promise<InitiativeDetail> {
    const row = await db.citizenInitiative.findUnique({ where: { id }, select: detailSelect });
    if (!row || !initiativePolicy.read(viewer, row)) throw notFoundInitiative();
    return toDetail(row, viewer);
  }

  // ───────────────────────── shared checks ─────────────────────────

  /** Inside the city's bbox; otherwise suggest the city that covers the point (same rule as reports). */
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

  type TextFields = Pick<UpdateInitiativeBody, "title" | "description" | "goal" | "addressText">;

  /** NFC, no control/zero-width/bidi characters (docs/SECURITY.md §6); minimum lengths re-checked afterwards. */
  function cleanTexts<T extends TextFields>(input: T): T {
    const out = { ...input };
    const tooShort = (path: string, min: number) =>
      badRequest("VALIDATION_FAILED", "Neki podaci nisu ispravni.", fieldError(path, "too_small", `Unesi najmanje ${min} znakova.`));
    const limits = { title: LIMITS.initiativeTitle, description: LIMITS.initiativeDescription, goal: LIMITS.initiativeGoal } as const;
    for (const key of ["title", "description", "goal"] as const) {
      const value = input[key];
      if (value === undefined) continue;
      const cleaned = cleanUserText(value, { multiline: key === "description" });
      if (cleaned.length < limits[key].min) throw tooShort(key, limits[key].min);
      out[key] = cleaned;
    }
    if (input.addressText !== undefined) out.addressText = input.addressText === null ? null : cleanUserText(input.addressText, { multiline: false }) || null;
    return out;
  }

  function assertFutureStart(start: Date | null): void {
    // A minute of slack for clock differences between the browser and the server.
    if (start && start.getTime() < clock.now().getTime() - 60_000) {
      throw unprocessable("VALIDATION_FAILED", "Početak ne može biti u prošlosti.", fieldError("eventStartAt", "in_past", "Početak ne može biti u prošlosti."));
    }
  }

  function assertSchedule(status: InitiativeDetail["status"], start: Date | null, end: Date | null): void {
    const problem = initiativeScheduleProblem(status, start, end);
    if (problem === "start_required") {
      throw unprocessable("VALIDATION_FAILED", "Za zakazanu inicijativu unesi datum i vrijeme početka.", fieldError("eventStartAt", "required", "Unesi datum i vrijeme početka."));
    }
    if (problem === "end_before_start") {
      throw unprocessable("VALIDATION_FAILED", "Kraj ne može biti prije početka.", fieldError("eventEndAt", "end_before_start", "Kraj ne može biti prije početka."));
    }
  }

  /** Claims PENDING photos of `uploaderId`, keeping the request order. All or nothing. */
  async function attachPending(tx: DbClient, initiativeId: string, uploaderId: string, imageIds: string[]): Promise<void> {
    if (imageIds.length === 0) return;
    if (new Set(imageIds).size !== imageIds.length) {
      throw badRequest("VALIDATION_FAILED", "Ista fotografija je navedena više puta.", fieldError("imageIds", "duplicate", "Ista fotografija je navedena više puta."));
    }
    const now = clock.now();
    const claimed = await tx.$executeRaw`
      UPDATE initiative_images AS i
      SET initiative_id = ${initiativeId}::uuid, state = 'ATTACHED', expires_at = NULL, position = t.ord::int - 1
      FROM unnest(${imageIds}::uuid[]) WITH ORDINALITY AS t(id, ord)
      WHERE i.id = t.id AND i.uploader_id = ${uploaderId}::uuid AND i.state = 'PENDING'
        AND i.initiative_id IS NULL AND i.expires_at > ${now}`;
    if (claimed !== imageIds.length) {
      throw unprocessable(
        "PENDING_IMAGE_INVALID",
        "Neka fotografija nije dostupna (istekla je, već je iskorištena ili nije tvoja). Dodaj je ponovo.",
        fieldError("imageIds", "pending_image_invalid", "Fotografija nije dostupna."),
      );
    }
  }

  /** Locks the initiative row for the rest of the transaction (counters, status changes). */
  async function lockTarget(tx: DbClient, id: string): Promise<TargetRow | null> {
    await tx.$queryRaw`SELECT id FROM citizen_initiatives WHERE id = ${id}::uuid FOR UPDATE`;
    return tx.citizenInitiative.findUnique({ where: { id }, select: targetSelect });
  }

  /**
   * One INITIATIVE_UPDATED notification per supporter and active participant (never the organiser
   * or the actor). The dedupe key makes a retry or a double submit notify only once.
   */
  async function notifyAudience(
    tx: DbClient,
    target: Pick<TargetRow, "id" | "title" | "organizerId">,
    data: Record<string, string>,
    dedupeKey: string,
    options: { includeOrganizer?: boolean; exceptUserId?: string } = {},
  ): Promise<number> {
    const alive = { status: { not: "DELETED" as const } };
    // One connection inside a transaction: queries run one after another (pg refuses overlapping queries).
    const supporters = await tx.initiativeSupport.findMany({ where: { initiativeId: target.id, user: alive }, select: { userId: true } });
    const participants = await tx.initiativeParticipant.findMany({ where: { initiativeId: target.id, cancelledAt: null, user: alive }, select: { userId: true } });
    const recipients = new Set([...supporters, ...participants].map((r) => r.userId));
    if (options.includeOrganizer) recipients.add(target.organizerId);
    else recipients.delete(target.organizerId);
    if (options.exceptUserId) recipients.delete(options.exceptUserId);
    if (recipients.size === 0) return 0;
    const { count } = await tx.notification.createMany({
      data: [...recipients].map((userId) => ({
        userId,
        type: "INITIATIVE_UPDATED" as const,
        dedupeKey,
        data: { initiativeId: target.id, title: target.title, ...data },
      })),
      skipDuplicates: true,
    });
    return count;
  }

  async function engagementState(tx: DbClient, id: string, userId: string): Promise<InitiativeEngagement> {
    const row = await tx.citizenInitiative.findUniqueOrThrow({ where: { id }, select: { supportCount: true, participantCount: true } });
    const support = await tx.initiativeSupport.findUnique({ where: { initiativeId_userId: { initiativeId: id, userId } }, select: { userId: true } });
    const participation = await tx.initiativeParticipant.findUnique({ where: { initiativeId_userId: { initiativeId: id, userId } }, select: { cancelledAt: true } });
    return {
      supported: !!support,
      participating: !!participation && !participation.cancelledAt,
      supportCount: row.supportCount,
      participantCount: row.participantCount,
    };
  }

  /** 404 unless readable, 403 for the organiser, 409 unless active and visible. */
  function authorizeEngagement(actor: Actor, target: TargetRow | null): asserts target is TargetRow {
    if (!target || !initiativePolicy.read(actor, target)) throw notFoundInitiative();
    if (isOrganizer(actor, target)) {
      throw forbidden("Organizator ne može podržati niti se prijaviti na vlastitu inicijativu.", "CANNOT_SUPPORT_OWN_INITIATIVE");
    }
    assertCitizen(actor, policyCtx);
    if (!initiativePolicy.engage(actor, target, policyCtx)) throw closed(target.status);
  }

  /** 404 unless readable, 403 unless the organiser, 409 unless active and visible. */
  function authorizeManage(actor: Actor, target: TargetRow | null): asserts target is TargetRow {
    if (!target || !initiativePolicy.read(actor, target)) throw notFoundInitiative();
    if (!isOrganizer(actor, target)) throw forbidden("Samo organizator može mijenjati inicijativu.");
    if (!initiativePolicy.manage(actor, target)) throw closed(target.status);
  }

  return {
    // ───────────────────────── reads ─────────────────────────

    async list(query: InitiativeListQuery, viewer: Actor | null) {
      const city = await findActiveCity(db, query.city);
      if (!city) throw notFound("Grad nije pronađen.");
      const after = query.cursor ? decodeCursor(query.cursor) : null;
      const statuses = query.status === "past" ? PAST_INITIATIVE_STATUSES : ACTIVE_INITIATIVE_STATUSES;
      const rows = await db.citizenInitiative.findMany({
        where: {
          cityId: city.id,
          contentState: "VISIBLE",
          status: { in: [...statuses] },
          ...(query.category ? { category: query.category } : {}),
          ...(after ? { OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, id: { lt: after.id } }] } : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: query.limit + 1,
        select: cardSelect,
      });
      const page = rows.slice(0, query.limit);
      const ctx = await loadContext(
        page.map((r) => r.id),
        viewer,
      );
      const last = page.at(-1);
      const hasMore = rows.length > query.limit;
      return {
        data: page.map((r) => toCard(r, ctx, viewer)),
        meta: { nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id) : null, hasMore },
      };
    },

    detail: (id: string, viewer: Actor | null) => detailOrThrow(id, viewer),

    // ───────────────────────── organiser ─────────────────────────

    async create(actor: Actor, raw: CreateInitiativeBody, meta: Meta): Promise<InitiativeDetail> {
      assertCitizen(actor, policyCtx, "Potvrdi e-mail adresu da možeš pokrenuti inicijativu.");
      const input = cleanTexts(raw);
      const city = await findActiveCity(db, input.citySlug);
      if (!city) throw unprocessable("VALIDATION_FAILED", "Grad nije pronađen.", fieldError("citySlug", "unknown_city", "Grad nije pronađen."));
      const hasPoint = input.latitude != null && input.longitude != null;
      if (hasPoint) await assertCoverage(city, { lat: input.latitude!, lng: input.longitude! });
      const start = toDate(input.eventStartAt);
      const end = toDate(input.eventEndAt);
      assertFutureStart(start);
      // A known start time makes the initiative SCHEDULED from the start; otherwise it gathers support first.
      const status = start ? "SCHEDULED" : "OPEN";
      assertSchedule(status, start, end);

      await rateLimits.consume("initiativeCreate", actor.userId);
      const id = await db.$transaction(async (tx) => {
        const created = await tx.citizenInitiative.create({
          data: {
            cityId: city.id,
            organizerId: actor.userId,
            category: input.category,
            title: input.title,
            description: input.description,
            goal: input.goal,
            latitude: hasPoint ? input.latitude! : null,
            longitude: hasPoint ? input.longitude! : null,
            addressText: input.addressText ?? null,
            eventStartAt: start,
            eventEndAt: end,
            status,
          },
          select: { id: true },
        });
        await attachPending(tx, created.id, actor.userId, input.imageIds);
        await recordAudit(tx, {
          action: "initiative.created",
          entityType: "initiative",
          entityId: created.id,
          actor,
          cityId: city.id,
          metadata: { status, category: input.category, images: input.imageIds.length },
          requestId: meta.requestId,
          ip: meta.ip,
        });
        return created.id;
      });
      return detailOrThrow(id, actor);
    },

    async update(actor: Actor, id: string, raw: UpdateInitiativeBody, meta: Meta): Promise<InitiativeDetail> {
      await db.$transaction(async (tx) => {
        const target = await lockTarget(tx, id);
        if (!target || !initiativePolicy.read(actor, target)) throw notFoundInitiative();
        if (!isOrganizer(actor, target)) throw forbidden("Samo organizator može mijenjati inicijativu.");
        if (raw.expectedStatus && raw.expectedStatus !== target.status) {
          throw conflict("INITIATIVE_STATUS_CONFLICT", "Status inicijative se u međuvremenu promijenio. Osvježi stranicu.", { status: target.status });
        }
        authorizeManage(actor, target);

        const input = cleanTexts(raw);
        const statusChanged = raw.status !== undefined && raw.status !== target.status;
        if (statusChanged && !canTransitionInitiative(target.status, raw.status!)) {
          throw unprocessable("INITIATIVE_INVALID_TRANSITION", "Ova promjena statusa nije dozvoljena.", fieldError("status", "invalid_transition", "Ova promjena statusa nije dozvoljena."));
        }
        const nextStatus = raw.status ?? target.status;
        const nextStart = raw.eventStartAt !== undefined ? toDate(raw.eventStartAt) : target.eventStartAt;
        const nextEnd = raw.eventEndAt !== undefined ? toDate(raw.eventEndAt) : target.eventEndAt;
        const startChanged = !sameTime(nextStart, target.eventStartAt);
        const endChanged = !sameTime(nextEnd, target.eventEndAt);
        if (startChanged) assertFutureStart(nextStart);
        assertSchedule(nextStatus, nextStart, nextEnd);

        const data: Prisma.CitizenInitiativeUpdateInput = {};
        if (input.category !== undefined) data.category = input.category;
        if (input.title !== undefined) data.title = input.title;
        if (input.description !== undefined) data.description = input.description;
        if (input.goal !== undefined) data.goal = input.goal;
        if (input.addressText !== undefined) data.addressText = input.addressText;
        let locationChanged = false;
        if (raw.latitude !== undefined || raw.longitude !== undefined) {
          if (raw.latitude != null && raw.longitude != null) {
            const city = await tx.city.findUniqueOrThrow({ where: { id: target.cityId }, select: { slug: true } });
            const ctx = await findActiveCity(db, city.slug);
            if (ctx) await assertCoverage(ctx, { lat: raw.latitude, lng: raw.longitude });
            data.latitude = raw.latitude;
            data.longitude = raw.longitude;
          } else {
            data.latitude = null;
            data.longitude = null;
          }
          locationChanged = (data.latitude ?? null) !== target.latitude || (data.longitude ?? null) !== target.longitude;
        }
        if (startChanged) data.eventStartAt = nextStart;
        if (endChanged) data.eventEndAt = nextEnd;
        if (statusChanged) data.status = nextStatus;

        await tx.citizenInitiative.update({ where: { id }, data });

        const now = clock.now();
        if (statusChanged) {
          await notifyAudience(tx, target, { kind: "status", status: nextStatus }, `initiative:${id}:status:${nextStatus}`);
        } else if (startChanged || endChanged || locationChanged) {
          await notifyAudience(tx, target, { kind: "schedule" }, `initiative:${id}:schedule:${now.getTime()}`);
        }
        await recordAudit(tx, {
          action: statusChanged ? "initiative.status_changed" : "initiative.edited",
          entityType: "initiative",
          entityId: id,
          actor,
          cityId: target.cityId,
          metadata: {
            fields: Object.keys(data),
            ...(statusChanged ? { from: target.status, to: nextStatus } : {}),
          },
          requestId: meta.requestId,
          ip: meta.ip,
        });
      });
      return detailOrThrow(id, actor);
    },

    async postUpdate(actor: Actor, id: string, body: CreateInitiativeUpdateBody): Promise<InitiativeDetail> {
      const text = cleanUserText(body.body, { multiline: true });
      if (text.length < LIMITS.initiativeUpdate.min) {
        throw badRequest("VALIDATION_FAILED", "Neki podaci nisu ispravni.", fieldError("body", "too_small", `Unesi najmanje ${LIMITS.initiativeUpdate.min} znaka.`));
      }
      const target = await db.citizenInitiative.findUnique({ where: { id }, select: targetSelect });
      authorizeManage(actor, target);
      await rateLimits.consume("initiativeUpdate", actor.userId);
      await db.$transaction(async (tx) => {
        const update = await tx.initiativeUpdate.create({
          data: { initiativeId: id, authorId: actor.userId, body: text, isImportant: body.isImportant },
          select: { id: true },
        });
        if (body.isImportant) await notifyAudience(tx, target, { kind: "update" }, `initiative:${id}:update:${update.id}`);
      });
      return detailOrThrow(id, actor);
    },

    // ───────────────────────── support and sign-ups ─────────────────────────

    async setSupport(actor: Actor, id: string, on: boolean): Promise<InitiativeEngagement> {
      await rateLimits.consume("vote", actor.userId);
      return db.$transaction(async (tx) => {
        const target = await lockTarget(tx, id);
        authorizeEngagement(actor, target);
        if (on) {
          const { count } = await tx.initiativeSupport.createMany({ data: [{ initiativeId: id, userId: actor.userId }], skipDuplicates: true });
          if (count) await tx.citizenInitiative.update({ where: { id }, data: { supportCount: { increment: 1 } } });
        } else {
          const { count } = await tx.initiativeSupport.deleteMany({ where: { initiativeId: id, userId: actor.userId } });
          if (count) await tx.citizenInitiative.update({ where: { id }, data: { supportCount: { decrement: 1 } } });
        }
        return engagementState(tx, id, actor.userId);
      });
    },

    async setParticipation(actor: Actor, id: string, on: boolean): Promise<InitiativeEngagement> {
      await rateLimits.consume("vote", actor.userId);
      return db.$transaction(async (tx) => {
        const target = await lockTarget(tx, id);
        authorizeEngagement(actor, target);
        const key = { initiativeId_userId: { initiativeId: id, userId: actor.userId } };
        const existing = await tx.initiativeParticipant.findUnique({ where: key, select: { cancelledAt: true } });
        const now = clock.now();
        let delta = 0;
        if (on && !existing) {
          await tx.initiativeParticipant.create({ data: { initiativeId: id, userId: actor.userId, createdAt: now } });
          delta = 1;
        } else if (on && existing?.cancelledAt) {
          await tx.initiativeParticipant.update({ where: key, data: { cancelledAt: null, createdAt: now } });
          delta = 1;
        } else if (!on && existing && !existing.cancelledAt) {
          await tx.initiativeParticipant.update({ where: key, data: { cancelledAt: now } });
          delta = -1;
        }
        if (delta) await tx.citizenInitiative.update({ where: { id }, data: { participantCount: { increment: delta } } });
        return engagementState(tx, id, actor.userId);
      });
    },

    // ───────────────────────── endorsement ─────────────────────────

    async endorse(actor: Actor, id: string, institutionId: string, meta: Meta): Promise<InitiativeDetail> {
      await db.$transaction(async (tx) => {
        const target = await lockTarget(tx, id);
        if (!target || !initiativePolicy.read(actor, target)) throw notFoundInitiative();
        if (!isSuperAdmin(actor) && !actor.staffCityIds.includes(target.cityId)) {
          throw forbidden("Službenu podršku mogu dati samo službenici institucija iz ovog grada.");
        }
        if (target.endorsedByInstitutionId && !initiativePolicy.withdrawEndorsement(actor, target)) {
          throw forbidden("Inicijativu je već službeno podržala druga institucija. Promijeniti to može samo ta institucija ili Super Admin.");
        }
        if (!initiativePolicy.endorse(actor, target)) throw closed(target.status);
        const institution = await tx.institution.findUnique({ where: { id: institutionId }, select: { id: true, cityId: true, name: true, isActive: true } });
        if (!institution || !institution.isActive || institution.cityId !== target.cityId) {
          throw unprocessable("VALIDATION_FAILED", "Institucija mora biti iz grada inicijative.", fieldError("institutionId", "invalid", "Odaberi instituciju iz ovog grada."));
        }
        if (!isSuperAdmin(actor) && !hasMembership(actor, institution.id)) {
          throw forbidden("Podršku možeš dati samo u ime institucije u kojoj si član.");
        }
        if (target.endorsedByInstitutionId === institution.id) return;
        await tx.citizenInitiative.update({ where: { id }, data: { endorsedByInstitutionId: institution.id, endorsedAt: clock.now() } });
        await notifyAudience(tx, target, { kind: "endorsed", institutionName: institution.name }, `initiative:${id}:endorsed:${institution.id}`, {
          includeOrganizer: true,
          exceptUserId: actor.userId,
        });
        await recordAudit(tx, {
          action: "initiative.endorsed",
          entityType: "initiative",
          entityId: id,
          actor,
          cityId: target.cityId,
          institutionId: institution.id,
          metadata: { previousInstitutionId: target.endorsedByInstitutionId },
          requestId: meta.requestId,
          ip: meta.ip,
        });
      });
      return detailOrThrow(id, actor);
    },

    async removeEndorsement(actor: Actor, id: string, meta: Meta): Promise<InitiativeDetail> {
      await db.$transaction(async (tx) => {
        const target = await lockTarget(tx, id);
        if (!target || !initiativePolicy.read(actor, target)) throw notFoundInitiative();
        // Checked before the idempotent return, so a citizen never gets a 200 for a staff action.
        if (!isSuperAdmin(actor) && !actor.staffCityIds.includes(target.cityId)) {
          throw forbidden("Službenu podršku mogu povući samo službenici institucija iz ovog grada ili Super Admin.");
        }
        const institutionId = target.endorsedByInstitutionId;
        if (!institutionId) return;
        if (!initiativePolicy.withdrawEndorsement(actor, target)) {
          throw forbidden("Podršku može povući samo institucija koja ju je dala ili Super Admin.");
        }
        await tx.citizenInitiative.update({ where: { id }, data: { endorsedByInstitutionId: null, endorsedAt: null } });
        await recordAudit(tx, {
          action: "initiative.endorsement_removed",
          entityType: "initiative",
          entityId: id,
          actor,
          cityId: target.cityId,
          institutionId,
          requestId: meta.requestId,
          ip: meta.ip,
        });
      });
      return detailOrThrow(id, actor);
    },
  };
}
