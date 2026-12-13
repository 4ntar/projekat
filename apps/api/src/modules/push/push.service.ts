// Web Push (Phase 14.6, docs/API_DESIGN.md §5.21, ADR 028).
//
// Subscriptions: the browser's PushSubscription, checked against the push-service allowlist (SSRF) and
// stored per person, bound to the session that subscribed. Preferences: four kinds (Q21).
//
// Delivery. In-app notifications and published announcements carry an outbox flag (`push_pending`):
// a loop in the API process claims pending rows every 2 seconds (FOR UPDATE SKIP LOCKED), so a push
// leaves only after the transaction that created the row has committed, and no notification call site
// knows about push. Scheduled pushes (the air alert, staff's morning summary) run as pg-boss jobs, at
// most once a day per key (push_daily_marks). Messages are encrypted for the browser (RFC 8291) and
// signed with VAPID (RFC 8292), with a 24-hour TTL. A 404 or 410 from the push service deletes the
// subscription. Delivery is never guaranteed, and scheduled pushes run only while the API runs.
import {
  ACTIVE_STATUSES,
  aqiCategory,
  AIR_READING_STALE_HOURS,
  type NotificationType,
  PUSH_AIR_ALERT_AQI,
  PUSH_DEFAULTS,
  PUSH_DIGEST_FIRST_HOUR,
  PUSH_DIGEST_LAST_HOUR,
  PUSH_MAX_DEVICES,
  PUSH_TTL_SECONDS,
  pushKindOf,
  type PushKind,
  type PushPreferences,
  type PushSettings,
  type PushSubscriptionBody,
  type PushTestResult,
  PUSH_KINDS,
  STAFF_MEMBERSHIP_ROLES,
} from "@mojgrad/shared";
import { createECDH, createHmac } from "node:crypto";
import type { AppConfig } from "../../config/env.ts";
import { sha256Hex } from "../../core/auth/crypto.ts";
import type { Actor } from "../../core/auth/actor.ts";
import type { Db } from "../../core/db/database.ts";
import { notFound, unprocessable } from "../../core/errors/app-error.ts";
import { describeDevice } from "../../core/http/device.ts";
import type { Logger } from "../../core/logging/logger.ts";
import { HOUR_MS, type Clock } from "../../core/time/clock.ts";
import { stationDisplayName } from "../air-quality/air-quality.service.ts";
import { pushEndpointAllowed } from "./endpoint-policy.ts";
import { airMessage, announcementMessage, notificationMessage, overdueMessage, type PushMessage, TEST_MESSAGE } from "./push-messages.ts";
import { encryptPushMessage, vapidAuthorization, vapidSigningKey } from "./web-push.ts";

/** The outbox loop's pause between passes; a full batch is followed by the next pass at once. */
export const PUSH_LOOP_MS = 2000;
const NOTIFICATION_BATCH = 100;
const ANNOUNCEMENT_BATCH = 20;
/** Parallel requests to push services. */
const CONCURRENCY = 6;
const REQUEST_TIMEOUT_MS = 10_000;
/** A subscription that failed this many times in a row, with no success for a week, is dropped. */
const MAX_FAILURES = 15;

type Delivery = "sent" | "gone" | "failed";

interface SubscriptionRow {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  failureCount: number;
  lastSuccessAt: Date | null;
}

const subscriptionSelect = { id: true, userId: true, endpoint: true, p256dh: true, auth: true, failureCount: true, lastSuccessAt: true } as const;

export interface DrainResult {
  notifications: number;
  announcements: number;
  sent: number;
  failed: number;
  removed: number;
}

export interface PushService {
  readonly enabled: boolean;
  readonly publicKey: string | null;
  settings(userId: string, endpointHash?: string): Promise<PushSettings>;
  savePreferences(userId: string, preferences: PushPreferences): Promise<PushSettings>;
  subscribe(actor: Actor, body: PushSubscriptionBody, userAgent: string | undefined): Promise<PushSettings>;
  unsubscribe(userId: string, endpoint: string): Promise<void>;
  sendTest(userId: string, endpoint: string): Promise<PushTestResult["result"]>;
  /** One pass over the outbox (pending notifications and announcements). Without VAPID keys it only clears the flags. */
  drainOutbox(): Promise<DrainResult>;
  /** The job: cities whose highest fresh station reaches PUSH_AIR_ALERT_AQI, once a day each. */
  airAlerts(): Promise<{ cities: number; sent: number }>;
  /** The job: staff's morning summary of overdue reports, on weekdays, once a day each. */
  overdueDigest(): Promise<{ users: number; sent: number }>;
  /** Starts the outbox loop (the server, while jobs are on). */
  start(): void;
  stop(): Promise<void>;
}

/** The local date, hour and weekday (0 = Sunday) of an instant in a time zone. */
export function zonedClock(at: Date, timeZone: string): { date: string; hour: number; weekday: number } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, hour: Number(p.hour), weekday: new Date(`${date}T12:00:00Z`).getUTCDay() };
}

const decode = (value: string) => Buffer.from(value.replace(/=+$/, ""), "base64url");

/** A browser key pair as RFC 8291 needs it: an uncompressed point on P-256 and a 16-octet secret. */
function validKeys(keys: { p256dh: string; auth: string }): boolean {
  const p256dh = decode(keys.p256dh);
  if (decode(keys.auth).length !== 16 || p256dh.length !== 65 || p256dh[0] !== 0x04) return false;
  try {
    // Throws for a point that is not on the curve.
    const probe = createECDH("prime256v1");
    probe.generateKeys();
    probe.computeSecret(p256dh);
    return true;
  } catch {
    return false;
  }
}

async function eachLimited<T>(items: readonly T[], limit: number, run: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++]!;
      await run(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

const preferencesOf = (row: PushPreferences | null): PushPreferences =>
  row ? { reports: row.reports, work: row.work, air: row.air, announcements: row.announcements } : { ...PUSH_DEFAULTS };

export function createPushService(deps: { config: AppConfig; db: Db; clock: Clock; logger: Logger }): PushService {
  const { config, db, clock, logger } = deps;
  const vapid = config.pushEnabled ? { publicKey: config.VAPID_PUBLIC_KEY!, privateKey: config.VAPID_PRIVATE_KEY! } : null;
  // Fails at startup on a malformed or mismatched pair, never at the first push.
  const signingKey = vapid ? vapidSigningKey(vapid) : null;
  const testHosts = config.pushTestEndpointHosts;

  async function settings(userId: string, endpointHash?: string): Promise<PushSettings> {
    const [row, devices, mine, fieldWork] = await Promise.all([
      db.pushPreference.findUnique({ where: { userId } }),
      db.pushSubscription.count({ where: { userId } }),
      endpointHash ? db.pushSubscription.count({ where: { userId, endpointHash } }) : Promise.resolve(null),
      // Work pushes reach staff (submitted work, the overdue summary) and field workers (their tasks).
      db.institutionMembership.count({ where: { userId, revokedAt: null, role: { in: [...STAFF_MEMBERSHIP_ROLES, "WORKER"] } } }),
    ]);
    const available = PUSH_KINDS.filter((kind) => (kind === "work" ? fieldWork > 0 : kind === "air" ? config.airQualityEnabled : true));
    return { preferences: preferencesOf(row), devices, thisDevice: mine === null ? null : mine > 0, available };
  }

  /** 32 base64url characters (RFC 8030 §5.4), the same for the same tag, meaningless without the server's key. */
  const topicOf = (tag: string) =>
    createHmac("sha256", Buffer.from(vapid?.privateKey ?? "", "base64url"))
      .update(`push-topic:${tag}`)
      .digest("base64url")
      .slice(0, 32);

  /** Sends one message to one subscription and books the outcome. */
  async function deliver(sub: SubscriptionRow, message: PushMessage, urgency: "normal" | "high" = "normal"): Promise<Delivery> {
    if (!vapid || !signingKey) return "failed";
    // The allowlist again at send time: a row from before a narrower list never gets a request.
    if (!pushEndpointAllowed(sub.endpoint, testHosts)) {
      await db.pushSubscription.deleteMany({ where: { id: sub.id } });
      return "gone";
    }
    const now = clock.now();
    let status = 0;
    try {
      const body = encryptPushMessage(Buffer.from(JSON.stringify(message)), { p256dh: decode(sub.p256dh), auth: decode(sub.auth) });
      const res = await fetch(sub.endpoint, {
        method: "POST",
        headers: {
          TTL: String(PUSH_TTL_SECONDS),
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          Urgency: urgency,
          // RFC 8030 §5.4: a newer message with the same topic replaces an undelivered one. The push service
          // reads this header in the clear, so it gets an opaque value, not "prijava-12".
          Topic: topicOf(message.tag),
          Authorization: vapidAuthorization({ endpoint: sub.endpoint, subject: config.vapidSubject, publicKey: vapid.publicKey, signingKey, now }),
        },
        body,
        redirect: "error",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      status = res.status;
      await res.arrayBuffer().catch(() => undefined);
    } catch (err) {
      logger.warn({ err: { name: (err as Error).name }, host: new URL(sub.endpoint).host }, "push delivery failed");
    }
    if (status >= 200 && status < 300) {
      await db.pushSubscription.updateMany({ where: { id: sub.id }, data: { lastSuccessAt: now, failureCount: 0 } });
      return "sent";
    }
    if (status === 404 || status === 410) {
      await db.pushSubscription.deleteMany({ where: { id: sub.id } });
      return "gone";
    }
    if (status) logger.warn({ status, host: new URL(sub.endpoint).host }, "push service refused a message");
    const stale = !sub.lastSuccessAt || now.getTime() - sub.lastSuccessAt.getTime() > 7 * 24 * HOUR_MS;
    if (sub.failureCount + 1 >= MAX_FAILURES && stale) {
      await db.pushSubscription.deleteMany({ where: { id: sub.id } });
      return "gone";
    }
    await db.pushSubscription.updateMany({ where: { id: sub.id }, data: { failureCount: { increment: 1 }, lastFailureAt: now } });
    return "failed";
  }

  /** Sends each (subscription, message) pair, a few at a time, and counts the outcomes. */
  async function deliverAll(jobs: { sub: SubscriptionRow; message: PushMessage }[], tally: { sent: number; failed: number; removed: number }) {
    await eachLimited(jobs, CONCURRENCY, async ({ sub, message }) => {
      const outcome = await deliver(sub, message);
      if (outcome === "sent") tally.sent++;
      else if (outcome === "gone") tally.removed++;
      else tally.failed++;
    });
  }

  /** Active people with at least one subscription and the kind on (no preference row = the Q21 defaults). */
  const wantsKind = (kind: PushKind) =>
    PUSH_DEFAULTS[kind] ? { OR: [{ pushPreference: { is: null } }, { pushPreference: { is: { [kind]: true } } }] } : { pushPreference: { is: { [kind]: true } } };

  async function drainNotifications(tally: DrainResult): Promise<number> {
    const claimed = await db.$queryRaw<{ id: string; user_id: string; type: NotificationType; report_id: string | null; actor_institution_id: string | null; data: unknown; created_at: Date }[]>`
      UPDATE notifications SET push_pending = false
      WHERE id IN (SELECT id FROM notifications WHERE push_pending ORDER BY created_at LIMIT ${NOTIFICATION_BATCH} FOR UPDATE SKIP LOCKED)
      RETURNING id, user_id, type, report_id, actor_institution_id, data, created_at`;
    if (!vapid || claimed.length === 0) return claimed.length;
    const cutoff = clock.now().getTime() - PUSH_TTL_SECONDS * 1000;
    const due = claimed.flatMap((n) => {
      const kind = pushKindOf(n.type);
      return kind && n.created_at.getTime() >= cutoff ? [{ ...n, kind }] : [];
    });
    if (due.length === 0) return claimed.length;
    const userIds = [...new Set(due.map((n) => n.user_id))];
    const [prefs, subs, reports, institutions] = await Promise.all([
      db.pushPreference.findMany({ where: { userId: { in: userIds } } }),
      db.pushSubscription.findMany({ where: { userId: { in: userIds }, user: { status: "ACTIVE" } }, select: subscriptionSelect }),
      db.report.findMany({ where: { id: { in: [...new Set(due.flatMap((n) => (n.report_id ? [n.report_id] : [])))] } }, select: { id: true, number: true, title: true } }),
      db.institution.findMany({ where: { id: { in: [...new Set(due.flatMap((n) => (n.actor_institution_id ? [n.actor_institution_id] : [])))] } }, select: { id: true, name: true } }),
    ]);
    const prefOf = new Map(prefs.map((p) => [p.userId, preferencesOf(p)]));
    const reportOf = new Map(reports.map((r) => [r.id, r]));
    const institutionOf = new Map(institutions.map((i) => [i.id, i.name]));
    const jobs: { sub: SubscriptionRow; message: PushMessage }[] = [];
    for (const n of due) {
      if (!(prefOf.get(n.user_id) ?? PUSH_DEFAULTS)[n.kind]) continue;
      const message = notificationMessage({
        type: n.type,
        data: n.data && typeof n.data === "object" && !Array.isArray(n.data) ? (n.data as Record<string, unknown>) : {},
        report: n.report_id ? (reportOf.get(n.report_id) ?? null) : null,
        institutionName: n.actor_institution_id ? (institutionOf.get(n.actor_institution_id) ?? null) : null,
      });
      if (!message) continue;
      for (const sub of subs) if (sub.userId === n.user_id) jobs.push({ sub, message });
    }
    await deliverAll(jobs, tally);
    return claimed.length;
  }

  async function drainAnnouncements(tally: DrainResult): Promise<number> {
    const claimed = await db.$queryRaw<{ id: string; city_id: string; author_id: string; institution_id: string; title: string; published_at: Date; valid_until: Date | null; content_state: string; is_demo: boolean }[]>`
      UPDATE official_announcements SET push_pending = false
      WHERE id IN (
        SELECT id FROM official_announcements WHERE push_pending AND published_at IS NOT NULL
        ORDER BY published_at LIMIT ${ANNOUNCEMENT_BATCH} FOR UPDATE SKIP LOCKED
      )
      RETURNING id, city_id, author_id, institution_id, title, published_at, valid_until, content_state, is_demo`;
    if (!vapid || claimed.length === 0) return claimed.length;
    const now = clock.now().getTime();
    // Seeded demo notices never push; neither do hidden, expired or old ones.
    const due = claimed.filter(
      (a) => !a.is_demo && a.content_state === "VISIBLE" && a.published_at.getTime() >= now - PUSH_TTL_SECONDS * 1000 && (!a.valid_until || a.valid_until.getTime() > now),
    );
    for (const a of due) {
      const [institution, city, subs] = await Promise.all([
        db.institution.findUnique({ where: { id: a.institution_id }, select: { name: true } }),
        db.city.findUnique({ where: { id: a.city_id }, select: { slug: true } }),
        // Everyone whose primary city it is and who turned announcements on, except the author.
        db.pushSubscription.findMany({
          where: { user: { primaryCityId: a.city_id, status: "ACTIVE", id: { not: a.author_id }, ...wantsKind("announcements") } },
          select: subscriptionSelect,
        }),
      ]);
      if (!institution || !city) continue;
      const message = announcementMessage({ id: a.id, title: a.title, institutionName: institution.name, citySlug: city.slug });
      await deliverAll(subs.map((sub) => ({ sub, message })), tally);
    }
    return claimed.length;
  }

  /** Books the day's mark for a key; true only for the first caller that day. */
  async function firstToday(key: string, day: string): Promise<boolean> {
    const inserted = await db.$executeRaw`INSERT INTO push_daily_marks (key, day) VALUES (${key}, ${day}::date) ON CONFLICT DO NOTHING`;
    return inserted > 0;
  }

  let timer: NodeJS.Timeout | null = null;
  let running: Promise<unknown> | null = null;
  let stopped = true;

  async function drainOutbox(): Promise<DrainResult> {
    const result: DrainResult = { notifications: 0, announcements: 0, sent: 0, failed: 0, removed: 0 };
    result.notifications = await drainNotifications(result);
    result.announcements = await drainAnnouncements(result);
    if (result.sent || result.failed || result.removed) logger.info({ push: result }, "push outbox drained");
    return result;
  }

  function schedule(delay: number) {
    if (stopped) return;
    timer = setTimeout(() => {
      const pass = drainOutbox();
      running = pass;
      pass
        .then((r) => schedule(r.notifications >= NOTIFICATION_BATCH || r.announcements >= ANNOUNCEMENT_BATCH ? 0 : PUSH_LOOP_MS))
        .catch((err: unknown) => {
          logger.error({ err }, "push outbox pass failed");
          schedule(PUSH_LOOP_MS * 5);
        })
        .finally(() => {
          if (running === pass) running = null;
        });
    }, delay);
    timer.unref();
  }

  return {
    enabled: vapid !== null,
    publicKey: vapid?.publicKey ?? null,
    settings,

    async savePreferences(userId, preferences) {
      await db.pushPreference.upsert({ where: { userId }, create: { userId, ...preferences }, update: preferences });
      return settings(userId);
    },

    async subscribe(actor, body, userAgent) {
      if (!vapid) throw notFound("Obavještenja na telefonu nisu uključena na ovom serveru.");
      if (!pushEndpointAllowed(body.endpoint, testHosts)) {
        throw unprocessable("PUSH_ENDPOINT_NOT_ALLOWED", "Ovaj preglednik koristi push servis koji MojGrad ne podržava.");
      }
      if (!validKeys(body.keys)) throw unprocessable("PUSH_KEYS_INVALID", "Ključevi pretplate nisu ispravni.");
      const endpointHash = sha256Hex(body.endpoint);
      const keys = { p256dh: body.keys.p256dh.replace(/=+$/, ""), auth: body.keys.auth.replace(/=+$/, "") };
      const device = describeDevice(userAgent).slice(0, 60);
      await db.$transaction(async (tx) => {
        // One browser belongs to the last person who turned pushes on in it.
        await tx.pushSubscription.upsert({
          where: { endpointHash },
          create: { userId: actor.userId, sessionId: actor.sessionId, endpoint: body.endpoint, endpointHash, ...keys, device },
          update: { userId: actor.userId, sessionId: actor.sessionId, ...keys, device, failureCount: 0, lastFailureAt: null },
        });
        const all = await tx.pushSubscription.findMany({ where: { userId: actor.userId }, select: { id: true, createdAt: true, lastSuccessAt: true } });
        const used = (s: { createdAt: Date; lastSuccessAt: Date | null }) => Math.max(s.createdAt.getTime(), s.lastSuccessAt?.getTime() ?? 0);
        const extra = all.sort((a, b) => used(b) - used(a)).slice(PUSH_MAX_DEVICES);
        if (extra.length) await tx.pushSubscription.deleteMany({ where: { id: { in: extra.map((s) => s.id) } } });
      });
      return settings(actor.userId, endpointHash);
    },

    async unsubscribe(userId, endpoint) {
      await db.pushSubscription.deleteMany({ where: { userId, endpointHash: sha256Hex(endpoint) } });
    },

    async sendTest(userId, endpoint) {
      const sub = await db.pushSubscription.findFirst({ where: { userId, endpointHash: sha256Hex(endpoint) }, select: subscriptionSelect });
      if (!sub || !vapid) throw notFound("Ovaj uređaj ne prima obavještenja.");
      return deliver(sub, TEST_MESSAGE, "high");
    },

    drainOutbox,

    async airAlerts() {
      if (!vapid) return { cities: 0, sent: 0 };
      const now = clock.now();
      const fresh = new Date(now.getTime() - AIR_READING_STALE_HOURS * HOUR_MS);
      // The highest fresh reading per active city, where it reaches the threshold.
      const peaks = await db.$queryRaw<{ city_id: string; slug: string; timezone: string; localized_names: unknown; aqi: number; name: string }[]>`
        SELECT DISTINCT ON (s.city_id) s.city_id, c.slug, c.timezone, c.localized_names, s.aqi, s.name
        FROM air_quality_stations s JOIN cities c ON c.id = s.city_id
        WHERE c.is_active AND s.aqi >= ${PUSH_AIR_ALERT_AQI} AND s.measured_at >= ${fresh}
        ORDER BY s.city_id, s.aqi DESC, s.name`;
      const tally = { sent: 0, failed: 0, removed: 0 };
      let cities = 0;
      for (const p of peaks) {
        if (!(await firstToday(`air:${p.city_id}`, zonedClock(now, p.timezone).date))) continue;
        cities++;
        const names = p.localized_names as { bs?: { loc?: string } } | null;
        const message = airMessage({ citySlug: p.slug, cityLocative: names?.bs?.loc ?? p.slug, aqi: p.aqi, category: aqiCategory(p.aqi), station: stationDisplayName(p.name) });
        const subs = await db.pushSubscription.findMany({
          where: { user: { primaryCityId: p.city_id, status: "ACTIVE", ...wantsKind("air") } },
          select: subscriptionSelect,
        });
        await deliverAll(subs.map((sub) => ({ sub, message })), tally);
      }
      return { cities, sent: tally.sent };
    },

    async overdueDigest() {
      const now = clock.now();
      // The once-a-day marks are needed for a day; a week of them is plenty (DATABASE_DESIGN §9).
      await db.pushDailyMark.deleteMany({ where: { day: { lt: new Date(now.getTime() - 7 * 24 * HOUR_MS) } } });
      if (!vapid) return { users: 0, sent: 0 };
      const cities = await db.city.findMany({ where: { isActive: true }, select: { id: true, slug: true, timezone: true } });
      const open = cities.filter((c) => {
        const local = zonedClock(now, c.timezone);
        return local.weekday >= 1 && local.weekday <= 5 && local.hour >= PUSH_DIGEST_FIRST_HOUR && local.hour <= PUSH_DIGEST_LAST_HOUR;
      });
      if (open.length === 0) return { users: 0, sent: 0 };
      const cityOf = new Map(open.map((c) => [c.id, c]));
      const memberships = await db.institutionMembership.findMany({
        where: {
          revokedAt: null,
          role: { in: [...STAFF_MEMBERSHIP_ROLES] },
          institution: { isActive: true, cityId: { in: [...cityOf.keys()] } },
          user: { status: "ACTIVE", pushSubscriptions: { some: {} }, ...wantsKind("work") },
        },
        select: { userId: true, institutionId: true, institution: { select: { cityId: true } } },
      });
      const byUser = new Map<string, { institutionIds: Set<string>; cityIds: Set<string> }>();
      for (const m of memberships) {
        const entry = byUser.get(m.userId) ?? { institutionIds: new Set<string>(), cityIds: new Set<string>() };
        entry.institutionIds.add(m.institutionId);
        entry.cityIds.add(m.institution.cityId);
        byUser.set(m.userId, entry);
      }
      const tally = { sent: 0, failed: 0, removed: 0 };
      let users = 0;
      for (const [userId, scope] of byUser) {
        const institutionIds = [...scope.institutionIds];
        // The command centre's definition: open reports of these institutions past the expected date.
        const count = await db.report.count({
          where: {
            contentState: "VISIBLE",
            deletedAt: null,
            status: { in: [...ACTIVE_STATUSES] },
            estimatedResolutionAt: { lt: now },
            assignments: { some: { endedAt: null, institutionId: { in: institutionIds } } },
          },
        });
        if (count === 0) continue;
        const firstCity = cityOf.get([...scope.cityIds][0]!)!;
        if (!(await firstToday(`overdue:${userId}`, zonedClock(now, firstCity.timezone).date))) continue;
        users++;
        const message = overdueMessage({ count, institutions: institutionIds.length, citySlug: scope.cityIds.size === 1 ? firstCity.slug : null });
        const subs = await db.pushSubscription.findMany({ where: { userId }, select: subscriptionSelect });
        await deliverAll(subs.map((sub) => ({ sub, message })), tally);
      }
      return { users, sent: tally.sent };
    },

    start() {
      if (!stopped) return;
      stopped = false;
      schedule(PUSH_LOOP_MS);
    },

    async stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      await running?.catch(() => undefined);
    },
  };
}
