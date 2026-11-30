// Seed v2 planner (docs/DATABASE_DESIGN.md §13): demo reports whose histories are replayed through
// the shared state machine, plus votes, comments, follows, saves, resolution feedback and the
// notifications those events produce for demo citizens.
//
// Pure and deterministic: no database access, and the same seed with the same reference "now"
// always yields the same rows. reports.ts inserts the result.
import {
  CATEGORY_CATALOG,
  FEEDBACK_WINDOW_DAYS,
  LIMITS,
  canTransition,
  isTerminal,
  normalizeForSearch,
  transitionRequirements,
  type AssessedSeverity,
  type ReportSeverity,
  type ReportStatus,
} from "@mojgrad/shared";
import type { Prisma } from "../../src/generated/prisma/client.ts";
import { SEED_CITIES, type SeedCity, type SeedUnit } from "./data/cities.ts";
import { SEED_INSTITUTIONS, type SeedInstitution } from "./data/institutions.ts";
import {
  ASSIGNMENT_NOTES,
  BACKWARD_REASONS,
  CATEGORY_REJECTION_REASONS,
  CITIZEN_COMMENTS,
  DUPLICATE_REASONS,
  FEEDBACK_TEXTS,
  OFFICIAL_COMMENTS,
  REJECTION_REASONS,
  REOPEN_REASONS,
  STATUS_NOTES,
  SUPPORT_BY_GROUP,
} from "./data/lifecycle-texts.ts";
import { SEED_ADMINS, SEED_CITIZENS, SEED_STAFF } from "./data/people.ts";
import {
  CATEGORY_PROFILES,
  CLOSINGS,
  DURATION_DETAILS,
  IMPACT_DETAILS,
  LOCATION_NOTES,
  type CategoryProfile,
  type ProblemTemplate,
} from "./data/report-templates.ts";
import { DAY, HOUR, MINUTE, localMidnight, localTime, reportMinuteOfDay, toOfficeHours, toWakingHours, withLocalMinutes } from "./local-time.ts";
import { Rng } from "./prng.ts";

/** Fixed PRNG seed: change it only on purpose, since screenshots and E2E runs depend on it. */
export const REPORT_SEED = 20_261_129;

export const REPORTS_PER_CITY: Readonly<Record<string, number>> = {
  sarajevo: 90,
  "banja-luka": 45,
  tuzla: 40,
  mostar: 35,
  zenica: 30,
  bihac: 25,
  bijeljina: 25,
  brcko: 20,
  prijedor: 20,
  doboj: 15,
  trebinje: 15,
};

/** Target mix of final statuses (DATABASE_DESIGN §13). */
export const STATUS_MIX: ReadonlyArray<readonly [ReportStatus, number]> = [
  ["SUBMITTED", 0.18],
  ["UNDER_REVIEW", 0.1],
  ["VERIFIED", 0.15],
  ["PLANNED", 0.05],
  ["IN_PROGRESS", 0.07],
  ["RESOLVED", 0.3],
  ["REJECTED", 0.08],
  ["DUPLICATE", 0.04],
  ["REOPENED", 0.03],
];

/**
 * Where each final status tends to sit on the age axis (0 = newest report of the city, 1 = oldest)
 * and how old a report must at least be for its history to look plausible.
 */
const AGE_PROFILE: Readonly<Record<ReportStatus, { center: number; spread: number; minAgeHours: number }>> = {
  SUBMITTED: { center: 0.05, spread: 0.1, minAgeHours: 0 },
  UNDER_REVIEW: { center: 0.16, spread: 0.14, minAgeHours: 6 },
  VERIFIED: { center: 0.34, spread: 0.24, minAgeHours: 30 },
  PLANNED: { center: 0.38, spread: 0.22, minAgeHours: 96 },
  IN_PROGRESS: { center: 0.32, spread: 0.2, minAgeHours: 96 },
  // Resolutions keep pace with new reports instead of bunching up months ago.
  RESOLVED: { center: 0.5, spread: 0.3, minAgeHours: 120 },
  REJECTED: { center: 0.45, spread: 0.28, minAgeHours: 30 },
  DUPLICATE: { center: 0.42, spread: 0.25, minAgeHours: 30 },
  REOPENED: { center: 0.5, spread: 0.2, minAgeHours: 21 * 24 },
};

/** Status changes that notify followers as well as the author (USER_FLOWS J7). */
const SIGNIFICANT_FOR_FOLLOWERS: ReadonlySet<ReportStatus> = new Set([
  "VERIFIED",
  "IN_PROGRESS",
  "RESOLVED",
  "REJECTED",
  "DUPLICATE",
  "REOPENED",
]);

/** Read notifications older than this are purged by the app (DATABASE_DESIGN §9), so none are seeded. */
const NOTIFICATION_HORIZON_DAYS = 180;
const MAX_JITTER_METERS = 395; // ≤ 400 m from the unit centre even after rounding to 6 decimals
const EARTH_RADIUS_METERS = 6_371_000;

export interface PlanRefs {
  cities: ReadonlyMap<string, { id: string; units: ReadonlyMap<string, string> }>;
  categories: ReadonlyMap<string, string>;
  institutions: ReadonlyMap<string, { id: string; departments: ReadonlyMap<string, string> }>;
  /** Demo user ids by e-mail. */
  users: ReadonlyMap<string, string>;
}

export interface ReportSeedPlan {
  reports: Prisma.ReportCreateManyInput[];
  history: Prisma.ReportStatusHistoryCreateManyInput[];
  assignments: Prisma.ReportAssignmentCreateManyInput[];
  feedback: Prisma.ResolutionFeedbackCreateManyInput[];
  comments: Prisma.ReportCommentCreateManyInput[];
  votes: Prisma.ReportVoteCreateManyInput[];
  followers: Prisma.ReportFollowerCreateManyInput[];
  saved: Prisma.SavedReportCreateManyInput[];
  notifications: Prisma.NotificationCreateManyInput[];
  /** Account creation time per demo user id, before any of that user's seeded activity. */
  accountsSince: Map<string, Date>;
  /** Membership grant time per staff user id: after account creation, before their first action. */
  membershipsSince: Map<string, Date>;
  /** History ids whose reason contains `{ref}`, mapped to the canonical report id. */
  duplicateRefs: Map<string, string>;
}

// ───────────────────────────── drafts ─────────────────────────────

interface LifecycleEvent {
  id: string;
  from: ReportStatus;
  to: ReportStatus;
  at: number;
  actorId: string;
  reason: string | null;
  feedbackId: string | null;
}

interface AssignmentDraft {
  id: string;
  institutionId: string;
  departmentId: string | null;
  assignedById: string;
  at: number;
  endedAt: number | null;
  endedById: string | null;
  note: string | null;
}

interface FeedbackDraft {
  id: string;
  userId: string;
  cycle: number;
  type: "CONFIRMED_RESOLVED" | "NOT_RESOLVED";
  comment: string | null;
  review: "PENDING" | "ACCEPTED" | "DECLINED";
  reviewedById: string | null;
  reviewedAt: number | null;
  reviewNote: string | null;
  at: number;
}

type CitizenCommentKind = keyof typeof CITIZEN_COMMENTS;

interface CommentDraft {
  id: string;
  authorId: string;
  parentId: string | null;
  body: string;
  institutionId: string | null;
  at: number;
  kind: CitizenCommentKind | "official";
}

interface ReportDraft {
  id: string;
  city: SeedCity;
  cityId: string;
  createdAt: number;
  status: ReportStatus;
  categorySlug: string;
  categoryId: string;
  profile: CategoryProfile;
  problem: ProblemTemplate;
  unit: SeedUnit;
  unitId: string;
  lat: number;
  lng: number;
  addressText: string;
  locationNote: string | null;
  authorId: string;
  isAnonymous: boolean;
  title: string;
  openingIndex: number;
  titleIndex: number;
  description: string;
  institution: SeedInstitution;
  institutionId: string;
  departmentId: string | null;
  officers: readonly string[];
  primaryOfficer: string;
  events: LifecycleEvent[];
  assignments: AssignmentDraft[];
  feedback: FeedbackDraft[];
  canonical: ReportDraft | null;
  severity: ReportSeverity;
  estimatedResolutionAt: number | null;
  editedAt: number | null;
  statusChangedAt: number;
  resolvedAt: number | null;
  resolvedTimes: number[];
  resolutionCycle: number;
  /** First entry into a terminal status (voting closes). */
  terminalAt: number | null;
  votes: { userId: string; value: 1 | -1; at: number }[];
  comments: CommentDraft[];
  followers: Map<string, number>;
  saves: { userId: string; at: number }[];
}

interface Ctx {
  now: number;
  refs: PlanRefs;
  citizensByCity: Map<string, string[]>;
  staffByInstitution: Map<string, { id: string; weight: number }[]>;
  coordinatorByCity: Map<string, SeedInstitution>;
  nameById: Map<string, string>;
  institutionNames: Map<string, string>;
  defaultSeverity: Map<string, AssessedSeverity>;
  groupOf: Map<string, string>;
}

// ───────────────────────────── helpers ─────────────────────────────

function must<T>(value: T | undefined | null, message: string): T {
  if (value === undefined || value === null) throw new Error(message);
  return value;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a));
}

function offsetPoint(lat: number, lng: number, meters: number, bearing: number): [number, number] {
  const dLat = (meters * Math.cos(bearing)) / 111_320;
  const dLng = (meters * Math.sin(bearing)) / (111_320 * Math.cos((lat * Math.PI) / 180));
  return [lat + dLat, lng + dLng];
}

function clampToCity(city: SeedCity, lat: number, lng: number): [number, number] {
  const [minLat, minLng, maxLat, maxLng] = city.bbox;
  const margin = 0.0005;
  return [round6(clamp(lat, minLat + margin, maxLat - margin)), round6(clamp(lng, minLng + margin, maxLng - margin))];
}

/** Inverse-CDF sample of an exponential (given mean) truncated to [0, span). */
function truncatedExp(rng: Rng, mean: number, span: number): number {
  if (span <= 0) return 0;
  const u = rng.next();
  return -mean * Math.log(1 - u * (1 - Math.exp(-span / mean)));
}

/** Largest-remainder apportionment; ties keep STATUS_MIX order. */
function apportion(total: number): Map<ReportStatus, number> {
  const raw = STATUS_MIX.map(([status, share]) => ({ status, quota: total * share }));
  const out = new Map(raw.map(({ status, quota }) => [status, Math.floor(quota)] as const));
  let rest = total - [...out.values()].reduce((a, b) => a + b, 0);
  const byRemainder = [...raw].sort((a, b) => b.quota - Math.floor(b.quota) - (a.quota - Math.floor(a.quota)));
  for (const { status } of byRemainder) {
    if (rest <= 0) break;
    out.set(status, (out.get(status) ?? 0) + 1);
    rest--;
  }
  return out;
}

/** Per-city status counts whose grand totals match the global target mix exactly. */
export function statusCountsByCity(): Map<string, Map<ReportStatus, number>> {
  const cities = Object.entries(REPORTS_PER_CITY);
  const grandTotal = cities.reduce((sum, [, n]) => sum + n, 0);
  const target = apportion(grandTotal);
  const perCity = new Map(cities.map(([slug, n]) => [slug, apportion(n)] as const));
  const share = new Map(STATUS_MIX);
  const totalOf = (status: ReportStatus) => [...perCity.values()].reduce((sum, counts) => sum + (counts.get(status) ?? 0), 0);
  for (let guard = 0; guard < 200; guard++) {
    const over = STATUS_MIX.map(([s]) => s).find((s) => totalOf(s) > (target.get(s) ?? 0));
    const under = STATUS_MIX.map(([s]) => s).find((s) => totalOf(s) < (target.get(s) ?? 0));
    if (!over || !under) break;
    // Move one report from `over` to `under` in the city whose own mix improves the most.
    let best: Map<ReportStatus, number> | null = null;
    let bestScore = -Infinity;
    for (const [slug, n] of cities) {
      const counts = must(perCity.get(slug), slug);
      if ((counts.get(over) ?? 0) === 0) continue;
      const score =
        (counts.get(over) ?? 0) - n * (share.get(over) ?? 0) + (n * (share.get(under) ?? 0) - (counts.get(under) ?? 0));
      if (score > bestScore) {
        bestScore = score;
        best = counts;
      }
    }
    if (!best) break;
    best.set(over, (best.get(over) ?? 0) - 1);
    best.set(under, (best.get(under) ?? 0) + 1);
  }
  return perCity;
}

// ───────────────────────────── context ─────────────────────────────

function buildContext(refs: PlanRefs, now: number): Ctx {
  const userId = (email: string) => must(refs.users.get(email), `Demo user ${email} is missing; seed v1 must run first.`);
  const citizensByCity = new Map<string, string[]>();
  const nameById = new Map<string, string>();
  for (const c of SEED_CITIZENS) {
    const id = userId(c.email);
    nameById.set(id, c.name);
    citizensByCity.set(c.city, [...(citizensByCity.get(c.city) ?? []), id]);
  }
  const staffByInstitution = new Map<string, { id: string; weight: number }[]>();
  for (const s of SEED_STAFF) {
    const id = userId(s.email);
    nameById.set(id, s.name);
    const list = staffByInstitution.get(s.institution) ?? [];
    list.push({ id, weight: s.role === "OFFICER" ? 3 : 1 });
    staffByInstitution.set(s.institution, list);
  }
  const coordinatorByCity = new Map<string, SeedInstitution>();
  for (const inst of SEED_INSTITUTIONS) if (inst.isCoordinator) coordinatorByCity.set(inst.city, inst);
  return {
    now,
    refs,
    citizensByCity,
    staffByInstitution,
    coordinatorByCity,
    nameById,
    institutionNames: new Map(SEED_INSTITUTIONS.map((i) => [must(refs.institutions.get(i.slug), i.slug).id, i.name])),
    defaultSeverity: new Map(CATEGORY_CATALOG.map((c) => [c.slug, c.defaultSeverity])),
    groupOf: new Map(CATEGORY_CATALOG.map((c) => [c.slug, c.group])),
  };
}

/** The body that handles a category at a location: a body with a matching jurisdiction wins over city-wide ones. */
function responsibleInstitution(city: SeedCity, categorySlug: string, unit: SeedUnit): SeedInstitution {
  const candidates = SEED_INSTITUTIONS.filter((i) => i.city === city.slug && i.categories.includes(categorySlug));
  const scope = [unit.slug, unit.parent].filter((s): s is string => Boolean(s));
  const local = candidates.find((i) => i.jurisdiction?.some((u) => scope.includes(u)));
  const citywide = candidates.find((i) => !i.jurisdiction);
  return must(local ?? citywide, `No institution handles "${categorySlug}" in ${city.slug}`);
}

const DEPARTMENT_HINTS: Readonly<Record<string, readonly string[]>> = {
  "ostecenja-cesta": ["cest", "saobra"],
  "udarne-rupe": ["cest", "saobra"],
  "osteceni-trotoari": ["cest", "saobra"],
  "autobuska-stajalista": ["cest", "saobra"],
  "saobracajna-signalizacija": ["signaliz", "saobra"],
  "javna-rasvjeta": ["rasvjet", "komunaln"],
  "divlje-deponije": ["otpad"],
  "neodvezen-otpad": ["otpad"],
  vodovod: ["vodovod", "kanaliz"],
  kanalizacija: ["kanaliz", "vodovod"],
  "zelene-povrsine": ["zelen"],
  "djecija-igralista": ["zelen", "komunaln"],
  "javne-klupe": ["zelen", "komunaln"],
  "javni-objekti": ["komunaln"],
  pristupacnost: ["pristupa", "komunaln"],
  "buka-i-zagadjenje": ["komunaln"],
  ostalo: ["komunaln"],
};

function departmentName(institution: SeedInstitution, categorySlug: string): string | null {
  for (const hint of DEPARTMENT_HINTS[categorySlug] ?? []) {
    const match = institution.departments.find((d) => normalizeForSearch(d).includes(hint));
    if (match) return match;
  }
  return institution.departments[0] ?? null;
}

function departmentId(ctx: Ctx, institution: SeedInstitution, categorySlug: string): string | null {
  const name = departmentName(institution, categorySlug);
  if (!name) return null;
  return must(ctx.refs.institutions.get(institution.slug)?.departments.get(name), `Department "${name}" of ${institution.slug}`);
}

function staffOf(ctx: Ctx, institution: SeedInstitution): { id: string; weight: number }[] {
  const staff = ctx.staffByInstitution.get(institution.slug) ?? [];
  if (staff.length === 0) throw new Error(`Institution "${institution.slug}" receives reports but has no staff in SEED_STAFF.`);
  return staff;
}

// ───────────────────────────── timing ─────────────────────────────

function drawCreatedAts(count: number, rng: Rng, now: number): number[] {
  const today = localMidnight(now);
  const out: number[] = [];
  while (out.length < count) {
    // More recent weight: an exponential component plus a uniform floor over the year.
    const ageDays = rng.chance(0.55) ? rng.exponential(75) : rng.float(0, 365);
    if (ageDays >= 364) continue;
    let t = withLocalMinutes(today - Math.floor(ageDays) * DAY + 12 * HOUR, reportMinuteOfDay(rng));
    if (t > now - 20 * MINUTE) t -= DAY;
    out.push(t + rng.int(0, 59_999));
  }
  return out.sort((a, b) => a - b);
}

function assignStatuses(createdAts: readonly number[], counts: Map<ReportStatus, number>, rng: Rng, now: number): ReportStatus[] {
  const n = createdAts.length;
  const instances: { status: ReportStatus; key: number }[] = [];
  for (const [status] of STATUS_MIX) {
    const { center, spread } = AGE_PROFILE[status];
    for (let k = 0; k < (counts.get(status) ?? 0); k++) instances.push({ status, key: center + spread * rng.normal() });
  }
  if (instances.length !== n) throw new Error(`Status counts (${instances.length}) do not match report count (${n})`);
  instances.sort((a, b) => a.key - b.key);
  // createdAts are ascending, so the newest report is last.
  const result = instances.map((_, rank) => instances[n - 1 - rank]!.status);
  const age = (i: number) => now - createdAts[i]!;
  const minAge = (s: ReportStatus) => AGE_PROFILE[s].minAgeHours * HOUR;
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (let i = n - 1; i >= 0; i--) {
      if (age(i) >= minAge(result[i]!)) continue;
      for (let j = i - 1; j >= 0; j--) {
        if (age(j) >= minAge(result[i]!) && age(i) >= minAge(result[j]!)) {
          [result[i], result[j]] = [result[j]!, result[i]!];
          changed = true;
          break;
        }
      }
    }
    if (!changed) break;
  }
  // A duplicate needs an earlier report it can point to.
  for (let i = 0; i < n; i++) {
    if (result[i] !== "DUPLICATE") continue;
    if (result.slice(0, i).some((s) => s !== "DUPLICATE" && s !== "REJECTED")) continue;
    const j = result.findIndex((s, k) => k > i && s !== "DUPLICATE" && s !== "REJECTED" && age(k) >= minAge("DUPLICATE"));
    if (j > i) [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

/** Natural delay before a staff transition, in ms. `speed` scales hands-on work. */
function stepDelay(from: ReportStatus, to: ReportStatus, rng: Rng, speed: number): number {
  const hours = (median: number, sigma: number, min: number, max: number) => clamp(rng.logNormal(median, sigma), min, max) * HOUR;
  if (from === "SUBMITTED") return hours(20, 1, 0.75, 240);
  if (from === "UNDER_REVIEW") return hours(30, 0.9, 2, 336);
  switch (`${from}>${to}`) {
    case "VERIFIED>PLANNED":
      return hours(72 * Math.sqrt(speed), 0.8, 6, 720);
    case "VERIFIED>IN_PROGRESS":
      return hours(96 * speed, 0.9, 4, 1440);
    case "VERIFIED>RESOLVED":
      return hours(48 * speed, 0.9, 2, 720);
    case "VERIFIED>REJECTED":
      return hours(96, 0.8, 4, 720);
    case "PLANNED>IN_PROGRESS":
      return hours(200 * speed, 0.8, 12, 2160);
    case "PLANNED>RESOLVED":
      return hours(240 * speed, 0.8, 24, 2160);
    case "PLANNED>VERIFIED":
      return hours(240, 0.7, 24, 1440);
    case "IN_PROGRESS>RESOLVED":
      return hours(72 * speed, 1, 2, 1440);
    case "IN_PROGRESS>PLANNED":
      return hours(72, 0.7, 6, 720);
    case "REOPENED>IN_PROGRESS":
      return hours(72, 0.8, 4, 720);
    default:
      return hours(48, 0.8, 2, 480);
  }
}

/**
 * Places staff events after `start`: each keeps its natural delay after the previous event and is
 * then moved into office hours (Monday–Friday 07:30–15:30), so a weekend shifts the rest of the
 * history. Delays are scaled down when the report is too young for them. Times strictly increase.
 */
function scheduleStaffEvents(start: number, delays: readonly number[], now: number, rng: Rng): number[] {
  const limit = now - 5 * MINUTE;
  const total = delays.reduce((a, b) => a + b, 0);
  const budget = limit - start;
  // Leave room for the office-hours shifts (up to ~2.5 days per event over a weekend).
  const scale = total > budget * 0.8 ? (budget * 0.8) / total : 1;
  const out: number[] = [];
  let prev = start;
  for (const [i, d] of delays.entries()) {
    const reserve = (delays.length - 1 - i) * 2 * MINUTE;
    const candidate = prev + Math.max(2 * MINUTE, d * scale);
    const snapped = toOfficeHours(candidate, rng);
    const chosen =
      snapped <= limit - reserve ? snapped : candidate <= limit - reserve ? candidate : prev + Math.max(MINUTE, (limit - reserve - prev) / 2);
    if (chosen <= prev || chosen > limit) throw new Error("Report too recent for its planned history");
    out.push(chosen);
    prev = chosen;
  }
  return out;
}

/** A citizen action at `t`, moved into waking hours if that stays before `bound`. */
function citizenAt(t: number, bound: number, rng: Rng): number {
  const snapped = toWakingHours(t, rng);
  return snapped < bound ? snapped : t;
}

/** A staff action at `t`, moved into office hours if that stays before `bound`. */
function staffAt(t: number, bound: number, rng: Rng): number {
  const snapped = toOfficeHours(t, rng);
  return snapped < bound ? snapped : t;
}

// ───────────────────────────── lifecycle ─────────────────────────────

function choosePath(target: ReportStatus, rng: Rng, secondCycle: boolean): ReportStatus[] {
  const verify = (): ReportStatus[] => (rng.chance(0.45) ? ["UNDER_REVIEW", "VERIFIED"] : ["VERIFIED"]);
  const work = (): ReportStatus[] =>
    rng.weighted<ReportStatus[]>(
      [["IN_PROGRESS", "RESOLVED"], ["PLANNED", "IN_PROGRESS", "RESOLVED"], ["RESOLVED"], ["PLANNED", "RESOLVED"]],
      (_, i) => [0.42, 0.3, 0.18, 0.1][i] ?? 0,
    );
  switch (target) {
    case "SUBMITTED":
      return [];
    case "UNDER_REVIEW":
      return ["UNDER_REVIEW"];
    case "VERIFIED":
      return rng.chance(0.06) ? [...verify(), "PLANNED", "VERIFIED"] : verify();
    case "PLANNED":
      return rng.chance(0.1) ? [...verify(), "PLANNED", "IN_PROGRESS", "PLANNED"] : [...verify(), "PLANNED"];
    case "IN_PROGRESS":
      return [...verify(), ...(rng.chance(0.4) ? (["PLANNED", "IN_PROGRESS"] as const) : (["IN_PROGRESS"] as const))];
    case "RESOLVED":
      return secondCycle ? [...verify(), ...work(), "REOPENED", "IN_PROGRESS", "RESOLVED"] : [...verify(), ...work()];
    case "REOPENED":
      return [...verify(), ...work(), "REOPENED"];
    case "REJECTED": {
      const r = rng.next();
      return r < 0.35 ? ["REJECTED"] : r < 0.75 ? ["UNDER_REVIEW", "REJECTED"] : [...verify(), "REJECTED"];
    }
    case "DUPLICATE": {
      const r = rng.next();
      return r < 0.5 ? ["DUPLICATE"] : r < 0.9 ? ["UNDER_REVIEW", "DUPLICATE"] : ["VERIFIED", "DUPLICATE"];
    }
  }
}

/** Applies transitions through the shared state machine, mirroring the API's lifecycle side effects. */
class Replay {
  status: ReportStatus = "SUBMITTED";
  lastAt: number;
  resolutionCycle = 0;
  resolvedAt: number | null = null;
  readonly resolvedTimes: number[] = [];
  terminalAt: number | null = null;
  readonly events: LifecycleEvent[] = [];

  constructor(readonly createdAt: number) {
    this.lastAt = createdAt;
  }

  apply(event: Omit<LifecycleEvent, "from">, duplicateOfId: string | null): void {
    if (!canTransition(this.status, event.to)) throw new Error(`Illegal transition ${this.status} → ${event.to}`);
    const required = transitionRequirements(this.status, event.to);
    if (required.reasonRequired && !event.reason?.trim()) throw new Error(`${this.status} → ${event.to} needs a reason`);
    if (required.duplicateTargetRequired && !duplicateOfId) throw new Error("DUPLICATE needs a canonical report");
    if (event.at <= this.lastAt) throw new Error("History timestamps must strictly increase");
    this.events.push({ ...event, from: this.status });
    this.status = event.to;
    this.lastAt = event.at;
    if (event.to === "RESOLVED") {
      this.resolutionCycle++;
      this.resolvedAt = event.at;
      this.resolvedTimes.push(event.at);
    }
    if (event.to === "REOPENED") this.resolvedAt = null;
    if (isTerminal(event.to)) this.terminalAt ??= event.at;
  }
}

function reasonFor(from: ReportStatus, to: ReportStatus, d: { categorySlug: string; problem: ProblemTemplate }, rng: Rng): string | null {
  const key = `${from}>${to}`;
  if (key === "IN_PROGRESS>PLANNED" || key === "PLANNED>VERIFIED") return rng.pick(BACKWARD_REASONS[key]);
  switch (to) {
    case "RESOLVED":
      return rng.pick(d.problem.resolved);
    case "REJECTED": {
      const specific = CATEGORY_REJECTION_REASONS[d.categorySlug];
      return specific && rng.chance(0.4) ? rng.pick(specific) : rng.pick(REJECTION_REASONS);
    }
    case "DUPLICATE":
      return rng.pick(DUPLICATE_REASONS);
    case "REOPENED":
      return rng.pick(REOPEN_REASONS);
    case "UNDER_REVIEW":
    case "VERIFIED":
    case "PLANNED":
    case "IN_PROGRESS":
      return rng.chance(0.55) ? rng.pick(STATUS_NOTES[to]) : null;
    default:
      return null;
  }
}

function assessSeverity(rng: Rng, defaultSeverity: AssessedSeverity, hazard: boolean): ReportSeverity {
  const order: AssessedSeverity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
  let level = order.indexOf(defaultSeverity);
  if (hazard) {
    level = Math.max(level, 2);
    if (rng.chance(0.18)) level = 3;
  } else {
    const r = rng.next();
    if (r < 0.22) level = Math.max(0, level - 1);
    else if (r < 0.34) level = Math.min(2, level + 1);
  }
  return order[level] ?? defaultSeverity;
}

// ───────────────────────────── report content ─────────────────────────────

function composeText(profile: CategoryProfile, problem: ProblemTemplate, rng: Rng, avoid?: { title: number; opening: number }) {
  const pickIndex = (length: number, avoidIndex?: number) => {
    if (avoidIndex === undefined || length < 2) return rng.int(0, length - 1);
    const options = [...Array(length).keys()].filter((i) => i !== avoidIndex);
    return rng.pick(options);
  };
  const titleIndex = pickIndex(problem.titles.length, avoid?.title);
  // Titles and openings are written in pairs, so a title never contradicts its description.
  const openingIndex =
    problem.openings.length === problem.titles.length ? titleIndex : pickIndex(problem.openings.length, avoid?.opening);
  const sentences = new Set<string>([problem.openings[openingIndex]!]);
  const specific = [...(problem.details ?? []), ...profile.details];
  if (specific.length > 0 && rng.chance(0.65)) sentences.add(rng.pick(specific));
  if (rng.chance(0.45)) sentences.add(rng.pick(DURATION_DETAILS));
  if (profile.genericImpact && rng.chance(0.4)) sentences.add(rng.pick(IMPACT_DETAILS));
  if (rng.chance(0.6)) sentences.add(problem.closing && rng.chance(0.6) ? problem.closing : rng.pick(CLOSINGS));
  const title = problem.titles[titleIndex]!;
  const description = [...sentences].join(" ");
  if (title.length < LIMITS.reportTitle.min || title.length > LIMITS.reportTitle.max) throw new Error(`Title length: "${title}"`);
  if (description.length < LIMITS.reportDescription.min || description.length > LIMITS.reportDescription.max) {
    throw new Error(`Description length: "${description}"`);
  }
  return { title, titleIndex, description, openingIndex };
}

function chooseCategory(createdAt: number, rng: Rng): string {
  const month = localTime(createdAt).month;
  const slugs = Object.keys(CATEGORY_PROFILES);
  return rng.weighted(slugs, (slug) => {
    const p = must(CATEGORY_PROFILES[slug], slug);
    return p.weight * (p.season?.(month) ?? 1);
  });
}

function jitteredLocation(city: SeedCity, unit: SeedUnit, rng: Rng): [number, number] {
  const meters = MAX_JITTER_METERS * Math.sqrt(rng.next());
  const [lat, lng] = offsetPoint(unit.lat, unit.lng, meters, rng.float(0, 2 * Math.PI));
  return clampToCity(city, lat, lng);
}

/** A point a few metres from the canonical report, still within the unit's 400 m radius. */
function nearbyLocation(city: SeedCity, unit: SeedUnit, lat: number, lng: number, rng: Rng): [number, number] {
  const [jLat, jLng] = clampToCity(city, ...offsetPoint(lat, lng, rng.float(5, 35), rng.float(0, 2 * Math.PI)));
  if (distanceMeters(jLat, jLng, unit.lat, unit.lng) <= MAX_JITTER_METERS) return [jLat, jLng];
  const towardCentre = Math.atan2(
    (unit.lng - lng) * Math.cos((lat * Math.PI) / 180),
    unit.lat - lat,
  );
  return clampToCity(city, ...offsetPoint(lat, lng, 25, towardCentre));
}

function assignAuthors(count: number, citizens: readonly string[], rng: Rng): string[] {
  const order = rng.shuffle(citizens);
  const weights = order.map((_, i) => 1 / Math.pow(i + 1, 0.6));
  const slots = rng.shuffle([...Array(count).keys()]);
  const authors = new Array<string>(count);
  for (const [k, slot] of slots.entries()) {
    authors[slot] = k < order.length ? order[k]! : rng.weighted(order, (_, i) => weights[i] ?? 0);
  }
  return authors;
}

// ───────────────────────────── per city ─────────────────────────────

interface Slot {
  createdAt: number;
  status: ReportStatus;
  authorId: string;
  secondCycle: boolean;
}

function planCity(city: SeedCity, counts: Map<ReportStatus, number>, rng: Rng, ctx: Ctx): ReportDraft[] {
  const total = must(REPORTS_PER_CITY[city.slug], city.slug);
  const cityRef = must(ctx.refs.cities.get(city.slug), `City ${city.slug} not seeded`);
  const citizens = must(ctx.citizensByCity.get(city.slug), `No demo citizens in ${city.slug}`);
  const coordinator = must(ctx.coordinatorByCity.get(city.slug), `No coordinator in ${city.slug}`);
  const createdAts = drawCreatedAts(total, rng.fork("times"), ctx.now);
  const statuses = assignStatuses(createdAts, counts, rng.fork("statuses"), ctx.now);
  const authors = assignAuthors(total, citizens, rng.fork("authors"));

  // A few older resolved reports went through a reopen cycle before being resolved again.
  const cycleRng = rng.fork("second-cycle");
  const eligibleSecond = statuses
    .map((s, i) => (s === "RESOLVED" && ctx.now - createdAts[i]! > 45 * DAY ? i : -1))
    .filter((i) => i >= 0);
  const secondCycle = new Set(cycleRng.sample(eligibleSecond, Math.floor(total / 40)));

  const slots: Slot[] = createdAts.map((createdAt, i) => ({
    createdAt,
    status: statuses[i]!,
    authorId: authors[i]!,
    secondCycle: secondCycle.has(i),
  }));

  const content = rng.fork("content");
  const life = rng.fork("lifecycle");
  const ids = rng.fork("ids");
  const units = city.units.filter((u) => u.type === "LOCAL_COMMUNITY");
  const drafts: ReportDraft[] = [];

  const baseDraft = (slot: Slot, categorySlug: string, problem: ProblemTemplate, unit: SeedUnit, lat: number, lng: number) => {
    const profile = must(CATEGORY_PROFILES[categorySlug], categorySlug);
    const institution = responsibleInstitution(city, categorySlug, unit);
    const staff = staffOf(ctx, institution);
    const primary = content.weighted(staff, (s) => s.weight).id;
    return {
      id: ids.uuidv7(slot.createdAt),
      city,
      cityId: cityRef.id,
      createdAt: slot.createdAt,
      status: slot.status,
      categorySlug,
      categoryId: must(ctx.refs.categories.get(categorySlug), categorySlug),
      profile,
      problem,
      unit,
      unitId: must(cityRef.units.get(unit.slug), `Unit ${unit.slug}`),
      lat,
      lng,
      authorId: slot.authorId,
      isAnonymous: content.chance(0.1),
      institution,
      institutionId: must(ctx.refs.institutions.get(institution.slug), institution.slug).id,
      departmentId: departmentId(ctx, institution, categorySlug),
      officers: staff.map((s) => s.id),
      primaryOfficer: primary,
      events: [],
      assignments: [],
      feedback: [],
      severity: "UNASSESSED" as ReportSeverity,
      estimatedResolutionAt: null,
      editedAt: null,
      statusChangedAt: slot.createdAt,
      resolvedAt: null,
      resolvedTimes: [],
      resolutionCycle: 0,
      terminalAt: null,
      votes: [],
      comments: [],
      followers: new Map<string, number>([[slot.authorId, slot.createdAt]]),
      saves: [],
    };
  };

  // Non-duplicates first (chronologically), so duplicates can point at any earlier report.
  for (const slot of slots) {
    if (slot.status === "DUPLICATE") continue;
    const categorySlug = chooseCategory(slot.createdAt, content);
    const profile = must(CATEGORY_PROFILES[categorySlug], categorySlug);
    // Safety hazards are never the reports that end up rejected.
    const safe = profile.problems.filter((p) => !p.hazard);
    const problem = content.pick(slot.status === "REJECTED" && safe.length > 0 ? safe : profile.problems);
    const unit = content.weighted(units, (u) => (u.slug === "centar" ? 1.6 : 1));
    const [lat, lng] = jitteredLocation(city, unit, content);
    const text = composeText(profile, problem, content);
    const draft: ReportDraft = {
      ...baseDraft(slot, categorySlug, problem, unit, lat, lng),
      addressText: content.pick(city.streets),
      locationNote: content.chance(0.25) ? content.pick(LOCATION_NOTES) : null,
      title: text.title,
      titleIndex: text.titleIndex,
      openingIndex: text.openingIndex,
      description: text.description,
      canonical: null,
    };
    planLifecycle(draft, slot, coordinator, life, ids, ctx);
    drafts.push(draft);
  }

  for (const slot of slots) {
    if (slot.status !== "DUPLICATE") continue;
    // Chain depth 1: a canonical report is never a duplicate itself and never rejected.
    const eligible = drafts.filter((d) => d.createdAt < slot.createdAt && d.status !== "REJECTED" && d.status !== "DUPLICATE");
    const settled = eligible.filter((d) => d.createdAt < slot.createdAt - HOUR);
    const earlier = settled.length > 0 ? settled : eligible;
    if (earlier.length === 0) throw new Error(`No canonical report available for a duplicate in ${city.slug}`);
    const open = earlier.filter(
      (d) => (d.resolvedTimes[0] ?? Infinity) > slot.createdAt && slot.createdAt - d.createdAt < 150 * DAY,
    );
    const canonical =
      open.length > 0
        ? content.weighted(open, (d) => 1 / (1 + (slot.createdAt - d.createdAt) / (10 * DAY)))
        : earlier[earlier.length - 1]!;
    const authorId =
      slot.authorId !== canonical.authorId ? slot.authorId : content.pick(citizens.filter((c) => c !== canonical.authorId));
    const [lat, lng] = nearbyLocation(city, canonical.unit, canonical.lat, canonical.lng, content);
    const text = composeText(canonical.profile, canonical.problem, content, {
      title: canonical.titleIndex,
      opening: canonical.openingIndex,
    });
    const draft: ReportDraft = {
      ...baseDraft({ ...slot, authorId }, canonical.categorySlug, canonical.problem, canonical.unit, lat, lng),
      addressText: canonical.addressText,
      locationNote: canonical.locationNote,
      title: text.title,
      titleIndex: text.titleIndex,
      openingIndex: text.openingIndex,
      description: text.description,
      canonical,
    };
    planLifecycle(draft, { ...slot, authorId }, coordinator, life, ids, ctx);
    drafts.push(draft);
  }

  return drafts.sort((a, b) => a.createdAt - b.createdAt);
}

function planLifecycle(d: ReportDraft, slot: Slot, coordinator: SeedInstitution, rng: Rng, ids: Rng, ctx: Ctx): void {
  const path = choosePath(slot.status, rng, slot.secondCycle);
  const delays: number[] = [];
  const feedbackShare: number[] = [];
  for (const [i, to] of path.entries()) {
    const from = i === 0 ? "SUBMITTED" : path[i - 1]!;
    if (to === "REOPENED") {
      // A citizen reports "Nije riješeno" within the 30-day window; staff accept it a little later.
      const feedbackDelay = clamp(rng.logNormal(96, 0.8), 12, 600) * HOUR;
      const reviewDelay = clamp(rng.logNormal(40, 0.8), 2, 168) * HOUR;
      delays.push(feedbackDelay + reviewDelay);
      feedbackShare.push(feedbackDelay / (feedbackDelay + reviewDelay));
    } else {
      delays.push(stepDelay(from, to, rng, d.profile.speed));
      feedbackShare.push(0);
    }
  }
  const times = scheduleStaffEvents(d.createdAt, delays, ctx.now, rng);
  const replay = new Replay(d.createdAt);
  const actor = () => (d.officers.length > 1 && rng.chance(0.15) ? rng.pick(d.officers) : d.primaryOfficer);
  const citizens = must(ctx.citizensByCity.get(d.city.slug), d.city.slug);

  for (const [i, to] of path.entries()) {
    const at = times[i]!;
    const from = replay.status;
    const id = ids.uuidv7(at);
    const by = actor();
    let feedbackId: string | null = null;
    if (to === "REOPENED") {
      const resolvedAt = must(replay.resolvedAt, "REOPENED needs a prior resolution");
      let feedbackAt = resolvedAt + (at - resolvedAt) * (feedbackShare[i] ?? 0.5);
      feedbackAt = Math.max(resolvedAt + 10 * MINUTE, citizenAt(feedbackAt, at - 30 * MINUTE, rng));
      if (feedbackAt >= at || feedbackAt - resolvedAt > FEEDBACK_WINDOW_DAYS * DAY) {
        throw new Error("Reopen feedback falls outside the feedback window");
      }
      const others = citizens.filter((c) => c !== d.authorId);
      const feedback: FeedbackDraft = {
        id: ids.uuidv7(feedbackAt),
        userId: rng.chance(0.65) || others.length === 0 ? d.authorId : rng.pick(others),
        cycle: replay.resolutionCycle,
        type: "NOT_RESOLVED",
        comment: rng.pick(FEEDBACK_TEXTS.notResolved),
        review: "ACCEPTED",
        reviewedById: by,
        reviewedAt: at,
        reviewNote: rng.pick(FEEDBACK_TEXTS.accepted),
        at: feedbackAt,
      };
      d.feedback.push(feedback);
      feedbackId = feedback.id;
    }
    const reason = reasonFor(from, to, d, rng);
    replay.apply({ id, to, at, actorId: by, reason, feedbackId }, to === "DUPLICATE" ? (d.canonical?.id ?? null) : null);
  }

  d.events = replay.events;
  d.statusChangedAt = replay.lastAt;
  d.resolvedAt = replay.resolvedAt;
  d.resolvedTimes = replay.resolvedTimes;
  d.resolutionCycle = replay.resolutionCycle;
  d.terminalAt = replay.terminalAt;
  if (replay.status !== slot.status) throw new Error(`Replay ended in ${replay.status}, expected ${slot.status}`);

  // Assignment: reports that reached VERIFIED belong to the responsible institution.
  const verifiedIndex = path.indexOf("VERIFIED");
  if (verifiedIndex >= 0) {
    const verifiedAt = times[verifiedIndex]!;
    const prev = verifiedIndex === 0 ? d.createdAt : times[verifiedIndex - 1]!;
    // Routed shortly before verification, but not before the office opens that day.
    const officeOpens = withLocalMinutes(verifiedAt, 7 * 60 + 30);
    const earliestAssign = Math.max(prev + MINUTE, officeOpens <= verifiedAt ? officeOpens : prev + MINUTE);
    const assignAt = verifiedAt - prev > 10 * MINUTE ? Math.max(earliestAssign, verifiedAt - rng.int(2, 45) * MINUTE) : verifiedAt;
    const coordinatorStaff = staffOf(ctx, coordinator);
    const routedBy =
      d.institution.slug === coordinator.slug ? d.primaryOfficer : rng.weighted(coordinatorStaff, (s) => s.weight).id;
    const note = rng.chance(0.3) ? rng.pick(ASSIGNMENT_NOTES) : null;
    if (d.institution.slug !== coordinator.slug && rng.chance(0.05) && assignAt - prev > 20 * MINUTE) {
      // First routed to the coordinator itself, then reassigned to the responsible service.
      const firstAt = staffAt(prev + Math.max(MINUTE, Math.floor((assignAt - prev) * 0.35)), assignAt - MINUTE, rng);
      d.assignments.push({
        id: ids.uuidv7(firstAt),
        institutionId: must(ctx.refs.institutions.get(coordinator.slug), coordinator.slug).id,
        departmentId: departmentId(ctx, coordinator, d.categorySlug),
        assignedById: routedBy,
        at: firstAt,
        endedAt: assignAt,
        endedById: routedBy,
        note: null,
      });
    }
    d.assignments.push({
      id: ids.uuidv7(assignAt),
      institutionId: d.institutionId,
      departmentId: d.departmentId,
      assignedById: routedBy,
      at: assignAt,
      endedAt: null,
      endedById: null,
      note,
    });
  }

  // Triage: severity for reports staff have assessed (CRITICAL stays rare).
  const defaultSeverity = must(ctx.defaultSeverity.get(d.categorySlug), d.categorySlug);
  if (verifiedIndex >= 0 || (slot.status === "UNDER_REVIEW" && rng.chance(0.4))) {
    d.severity = assessSeverity(rng, defaultSeverity, Boolean(d.problem.hazard));
  }

  // Staff estimate when work was planned or started.
  const workIndex = path.findIndex((s) => s === "PLANNED" || s === "IN_PROGRESS");
  const estimateChance = slot.status === "PLANNED" || slot.status === "IN_PROGRESS" ? 0.8 : 0.4;
  if (workIndex >= 0 && rng.chance(estimateChance)) {
    const ahead = clamp(rng.logNormal(14 * d.profile.speed, 0.5), 3, 90) * DAY;
    d.estimatedResolutionAt = withLocalMinutes(times[workIndex]! + ahead, 15 * 60);
  }

  // A few authors corrected their report before staff picked it up.
  if (rng.chance(0.05)) {
    const editAt = d.createdAt + rng.int(5, 360) * MINUTE;
    const firstStaff = Math.min(times[0] ?? Infinity, d.assignments[0]?.at ?? Infinity);
    if (editAt < Math.min(firstStaff, ctx.now) - 5 * MINUTE) d.editedAt = editAt;
  }
}

// ───────────────────────────── engagement ─────────────────────────────

/** True if the report is RESOLVED (and not reopened since) at time `t`. */
function resolvedAtTime(d: ReportDraft, t: number): boolean {
  let resolved = false;
  for (const e of d.events) {
    if (e.at > t) break;
    if (e.to === "RESOLVED") resolved = true;
    else if (e.to === "REOPENED") resolved = false;
  }
  return resolved;
}

function addFollower(d: ReportDraft, userId: string, at: number): void {
  const since = d.followers.get(userId);
  if (since === undefined || at < since) d.followers.set(userId, at);
}

function planEngagement(d: ReportDraft, rng: Rng, ids: Rng, ctx: Ctx): void {
  const now = ctx.now;
  const citizens = must(ctx.citizensByCity.get(d.city.slug), d.city.slug);
  const others = citizens.filter((c) => c !== d.authorId);

  // Votes: long-tailed support from other citizens of the city, only while the report is open.
  const voteStart = d.createdAt + 10 * MINUTE;
  const voteEnd = (d.terminalAt ?? now) - MINUTE;
  const span = voteEnd - voteStart;
  if (span > 30 * MINUTE && others.length > 0) {
    const pareto = Math.pow(1 - rng.next(), -1 / 1.35) - 1;
    const windowFactor = Math.min(1, Math.sqrt(span / (10 * DAY)));
    const wanted = Math.round(pareto * 2 * d.profile.appeal * windowFactor * (d.problem.hazard ? 1.3 : 1));
    for (const userId of rng.sample(others, Math.min(wanted, others.length))) {
      const at = citizenAt(voteStart + truncatedExp(rng, Math.min(4 * DAY, span / 3), span), voteEnd, rng);
      const value: 1 | -1 = rng.chance(d.profile.downvoteShare) ? -1 : 1;
      d.votes.push({ userId, value, at });
      if (value === 1 && rng.chance(0.25)) addFollower(d, userId, Math.min(at + rng.int(0, 10) * MINUTE, now - MINUTE));
    }
  }

  // Citizen comments, more on well-supported reports. Closed reports get no new complaints.
  const commentStart = d.createdAt + 30 * MINUTE;
  const closedAt = d.status === "REJECTED" || d.status === "DUPLICATE" ? (d.terminalAt ?? now) : now;
  const commentEnd = Math.min(closedAt, d.createdAt + 90 * DAY, now) - 10 * MINUTE;
  const commentCount = Math.min(7, rng.poisson(0.3 + 0.3 * Math.pow(d.votes.length, 0.6)));
  if (commentEnd > commentStart && others.length > 0) {
    const times = Array.from({ length: commentCount }, () =>
      citizenAt(commentStart + truncatedExp(rng, 5 * DAY, commentEnd - commentStart), commentEnd, rng),
    ).sort((a, b) => a - b);
    for (const [k, at] of times.entries()) {
      const byAuthor = k > 0 && rng.chance(0.15);
      const authorId = byAuthor ? d.authorId : rng.pick(others);
      const resolved = resolvedAtTime(d, at);
      const topLevel = d.comments.filter((c) => c.parentId === null && c.authorId !== authorId && c.at < at);
      let kind: CitizenCommentKind;
      let parentId: string | null = null;
      if (k > 0 && topLevel.length > 0 && rng.chance(0.3)) {
        kind = "reply";
        parentId = rng.pick(topLevel).id;
      } else if (resolved) kind = "thanks";
      else if (byAuthor) kind = "authorUpdate";
      else if (at - d.createdAt < 3 * DAY) kind = "support";
      else kind = rng.chance(0.5) ? "question" : "stillBroken";
      const options =
        kind === "support" ? [...CITIZEN_COMMENTS.support, ...(SUPPORT_BY_GROUP[ctx.groupOf.get(d.categorySlug) ?? ""] ?? [])] : CITIZEN_COMMENTS[kind];
      const body = rng.pick(options);
      d.comments.push({ id: ids.uuidv7(at), authorId, parentId, body, institutionId: null, at, kind });
      if (authorId !== d.authorId && rng.chance(0.4)) addFollower(d, authorId, at);
    }
  }

  // Official responses from staff of the assigned institution.
  const active = d.assignments.find((a) => a.endedAt === null);
  if (active) {
    const officer = () => (d.officers.length > 1 && rng.chance(0.2) ? rng.pick(d.officers) : d.primaryOfficer);
    const stages = (["VERIFIED", "PLANNED", "IN_PROGRESS", "RESOLVED"] as const).flatMap((stage) => {
      const index = d.events.findIndex((e) => e.to === stage && e.at >= active.at);
      return index >= 0 ? [{ stage, index }] : [];
    });
    const chosen = rng.chance(0.4) ? rng.sample(stages, rng.chance(0.25) ? 2 : 1) : [];
    for (const { stage, index } of chosen) {
      const start = d.events[index]!.at;
      const bound = (d.events[index + 1]?.at ?? now) - 5 * MINUTE;
      if (bound <= start + MINUTE) continue;
      const at = staffAt(Math.min(start + rng.int(10, 20 * 60) * MINUTE, bound - MINUTE), bound, rng);
      d.comments.push({
        id: ids.uuidv7(at),
        authorId: officer(),
        parentId: null,
        body: rng.pick(OFFICIAL_COMMENTS[stage]),
        institutionId: d.institutionId,
        at,
        kind: "official",
      });
    }
    // Answers to citizens' questions posted after the assignment.
    for (const question of d.comments.filter((c) => c.kind === "question" && c.at > active.at)) {
      if (!rng.chance(0.5)) continue;
      const bound = now - 5 * MINUTE;
      const at = staffAt(question.at + rng.int(2, 72) * HOUR, bound, rng);
      if (at >= bound) continue;
      d.comments.push({
        id: ids.uuidv7(at),
        authorId: officer(),
        parentId: question.id,
        body: rng.pick(OFFICIAL_COMMENTS.answer),
        institutionId: d.institutionId,
        at,
        kind: "official",
      });
    }
    d.comments.sort((a, b) => a.at - b.at);
  }

  // A few private bookmarks.
  if (others.length > 0 && now - d.createdAt > 2 * HOUR && rng.chance(0.13)) {
    for (const userId of rng.sample(others, rng.chance(0.25) ? 2 : 1)) {
      const at = citizenAt(d.createdAt + 20 * MINUTE + truncatedExp(rng, 3 * DAY, now - d.createdAt - 30 * MINUTE), now - MINUTE, rng);
      d.saves.push({ userId, at });
    }
  }
}

/** Confirmations, declined and pending "Nije riješeno" feedback on resolved reports. */
function planFeedback(drafts: readonly ReportDraft[], rng: Rng, ids: Rng, ctx: Ctx): void {
  const now = ctx.now;
  const given = (d: ReportDraft, cycle: number) => new Set(d.feedback.filter((f) => f.cycle === cycle).map((f) => f.userId));
  const windowOf = (d: ReportDraft, cycle: number) => {
    const resolvedAt = must(d.resolvedTimes[cycle - 1], "cycle without resolution");
    const end = Math.min(resolvedAt + FEEDBACK_WINDOW_DAYS * DAY, now) - 10 * MINUTE;
    return { start: resolvedAt + 2 * HOUR, end };
  };
  const at = (start: number, end: number) => citizenAt(start + truncatedExp(rng, 3 * DAY, end - start), end, rng);

  // Reopened reports: sometimes another citizen confirmed before the reopen request.
  for (const d of drafts.filter((r) => r.status === "REOPENED")) {
    const request = must(d.feedback.find((f) => f.review === "ACCEPTED"), "reopened without feedback");
    const others = must(ctx.citizensByCity.get(d.city.slug), d.city.slug).filter((c) => !given(d, request.cycle).has(c));
    const start = must(d.resolvedTimes[request.cycle - 1], "cycle") + 2 * HOUR;
    const end = request.at - HOUR;
    if (others.length > 0 && end > start && rng.chance(0.3)) {
      const t = at(start, end);
      d.feedback.push(feedbackRow(ids, rng.pick(others), request.cycle, "CONFIRMED_RESOLVED", t, rng));
    }
  }

  const resolved = drafts.filter((d) => d.status === "RESOLVED");
  // Pending reopen requests for the workspace queue: fairly recent resolutions only.
  const recent = resolved.filter((d) => {
    const { start, end } = windowOf(d, d.resolutionCycle);
    return (d.resolvedAt ?? 0) > now - 60 * DAY && end - start > 6 * HOUR;
  });
  const pending = new Set(rng.sample(recent, 3));
  const older = resolved.filter((d) => !pending.has(d) && (d.resolvedAt ?? now) < now - 10 * DAY);
  const declined = new Set(rng.sample(older, 5));

  for (const d of resolved) {
    const cycle = d.resolutionCycle;
    const { start, end } = windowOf(d, cycle);
    if (end - start < HOUR) continue;
    const citizens = must(ctx.citizensByCity.get(d.city.slug), d.city.slug);
    if (pending.has(d) || declined.has(d)) {
      const userId = rng.chance(0.6) ? d.authorId : rng.pick(citizens);
      if (given(d, cycle).has(userId)) continue;
      const t = at(start, end);
      const row = feedbackRow(ids, userId, cycle, "NOT_RESOLVED", t, rng);
      if (declined.has(d)) {
        const reviewBound = now - 10 * MINUTE;
        const reviewedAt = staffAt(t + rng.int(4, 120) * HOUR, reviewBound, rng);
        if (reviewedAt < reviewBound) {
          row.review = "DECLINED";
          row.reviewedById = d.primaryOfficer;
          row.reviewedAt = reviewedAt;
          row.reviewNote = rng.pick(FEEDBACK_TEXTS.declined);
        }
      }
      d.feedback.push(row);
    }
    if (!rng.chance(0.45)) continue;
    const confirmations = 1 + (rng.chance(0.35) ? 1 : 0) + (rng.chance(0.15) ? 1 : 0);
    const pool = rng.chance(0.5) ? [d.authorId, ...rng.shuffle(citizens.filter((c) => c !== d.authorId))] : rng.shuffle(citizens);
    for (const userId of pool.filter((u) => !given(d, cycle).has(u)).slice(0, confirmations)) {
      d.feedback.push(feedbackRow(ids, userId, cycle, "CONFIRMED_RESOLVED", at(start, end), rng));
    }
  }
}

function feedbackRow(ids: Rng, userId: string, cycle: number, type: FeedbackDraft["type"], at: number, rng: Rng): FeedbackDraft {
  return {
    id: ids.uuidv7(at),
    userId,
    cycle,
    type,
    comment: type === "NOT_RESOLVED" ? rng.pick(FEEDBACK_TEXTS.notResolved) : rng.chance(0.4) ? rng.pick(FEEDBACK_TEXTS.confirmed) : null,
    review: "PENDING",
    reviewedById: null,
    reviewedAt: null,
    reviewNote: null,
    at,
  };
}

/** When a report becomes a duplicate, its followers also follow the canonical report (ARCHITECTURE §9). */
function transferDuplicateFollowers(drafts: readonly ReportDraft[]): void {
  for (const d of drafts) {
    if (!d.canonical) continue;
    const marked = must(d.events.find((e) => e.to === "DUPLICATE"), "duplicate without DUPLICATE event");
    for (const [userId, since] of d.followers) if (since <= marked.at) addFollower(d.canonical, userId, marked.at);
  }
}

function readAtFor(createdAt: number, rng: Rng, now: number): Date | null {
  const age = now - createdAt;
  const chance = age > 14 * DAY ? 0.93 : age > 3 * DAY ? 0.7 : 0.35;
  if (!rng.chance(chance)) return null;
  const readAt = createdAt + clamp(rng.logNormal(5 * HOUR, 1.2), 2 * MINUTE, 7 * DAY);
  return readAt < now - MINUTE ? new Date(readAt) : null;
}

// ───────────────────────────── plan ─────────────────────────────

export function planReportSeed(refs: PlanRefs, now: Date, seed: number = REPORT_SEED): ReportSeedPlan {
  const nowMs = Math.floor(now.getTime() / MINUTE) * MINUTE;
  const root = new Rng(seed);
  const ctx = buildContext(refs, nowMs);
  const counts = statusCountsByCity();

  const drafts: ReportDraft[] = [];
  for (const city of SEED_CITIES) {
    const cityCounts = counts.get(city.slug);
    if (!cityCounts) continue;
    drafts.push(...planCity(city, cityCounts, root.fork(`city:${city.slug}`), ctx));
  }
  drafts.sort((a, b) => a.createdAt - b.createdAt);

  const engagement = root.fork("engagement");
  const engagementIds = root.fork("engagement-ids");
  for (const d of drafts) planEngagement(d, engagement, engagementIds, ctx);
  transferDuplicateFollowers(drafts);
  planFeedback(drafts, root.fork("feedback"), root.fork("feedback-ids"), ctx);

  const plan = toRows(drafts, root.fork("rows"), ctx);
  assertPlan(plan, drafts, ctx);
  return plan;
}

function toRows(drafts: readonly ReportDraft[], rng: Rng, ctx: Ctx): ReportSeedPlan {
  const now = ctx.now;
  const date = (ms: number) => new Date(ms);
  const dateOrNull = (ms: number | null) => (ms === null ? null : new Date(ms));
  const plan: ReportSeedPlan = {
    reports: [],
    history: [],
    assignments: [],
    feedback: [],
    comments: [],
    votes: [],
    followers: [],
    saved: [],
    notifications: [],
    accountsSince: new Map(),
    membershipsSince: new Map(),
    duplicateRefs: new Map(),
  };
  const activity = new Map<string, number>();
  const touch = (userId: string, at: number) => activity.set(userId, Math.min(activity.get(userId) ?? Infinity, at));
  const staffFirst = new Map<string, number>();
  const touchStaff = (userId: string, at: number) => {
    touch(userId, at);
    staffFirst.set(userId, Math.min(staffFirst.get(userId) ?? Infinity, at));
  };
  const notify = (row: Omit<Prisma.NotificationCreateManyInput, "id" | "readAt" | "createdAt">, at: number) => {
    if (at < now - NOTIFICATION_HORIZON_DAYS * DAY) return;
    plan.notifications.push({ id: rng.uuidv7(at), ...row, readAt: readAtFor(at, rng, now), createdAt: date(at) });
  };

  for (const d of drafts) {
    const firstOfficial = d.comments.find((c) => c.institutionId !== null)?.at ?? Infinity;
    const firstResponse = Math.min(d.events[0]?.at ?? Infinity, d.assignments[0]?.at ?? Infinity, firstOfficial);
    const upvotes = d.votes.filter((v) => v.value === 1).length;
    const updatedAt = Math.max(
      d.statusChangedAt,
      d.editedAt ?? 0,
      ...d.votes.map((v) => v.at),
      ...d.comments.map((c) => c.at),
      ...d.followers.values(),
    );
    plan.reports.push({
      id: d.id,
      cityId: d.cityId,
      categoryId: d.categoryId,
      authorId: d.authorId,
      adminUnitId: d.unitId,
      title: d.title,
      description: d.description,
      searchText: normalizeForSearch(`${d.title} ${d.description} ${d.addressText}`),
      latitude: d.lat,
      longitude: d.lng,
      addressText: d.addressText,
      locationNote: d.locationNote,
      status: d.status,
      statusChangedAt: date(d.statusChangedAt),
      severity: d.severity,
      estimatedResolutionAt: dateOrNull(d.estimatedResolutionAt),
      duplicateOfId: d.canonical?.id ?? null,
      isAnonymousPublic: d.isAnonymous,
      clientSubmissionId: rng.uuidv4(),
      upvoteCount: upvotes,
      downvoteCount: d.votes.length - upvotes,
      commentCount: d.comments.length,
      followerCount: d.followers.size,
      firstResponseAt: Number.isFinite(firstResponse) ? date(firstResponse) : null,
      resolvedAt: dateOrNull(d.resolvedAt),
      resolutionCycle: d.resolutionCycle,
      contentState: "VISIBLE",
      isDemo: true,
      editedAt: dateOrNull(d.editedAt),
      createdAt: date(d.createdAt),
      updatedAt: date(updatedAt),
    });
    touch(d.authorId, d.createdAt);

    plan.history.push({
      id: rng.uuidv7(d.createdAt),
      reportId: d.id,
      fromStatus: null,
      toStatus: "SUBMITTED",
      changedById: d.authorId,
      institutionId: null,
      reason: null,
      isPublic: true,
      feedbackId: null,
      createdAt: date(d.createdAt),
    });
    for (const e of d.events) {
      plan.history.push({
        id: e.id,
        reportId: d.id,
        fromStatus: e.from,
        toStatus: e.to,
        changedById: e.actorId,
        institutionId: d.institutionId,
        reason: e.reason,
        isPublic: true,
        feedbackId: e.feedbackId,
        createdAt: date(e.at),
      });
      touchStaff(e.actorId, e.at);
      if (e.to === "DUPLICATE" && d.canonical) plan.duplicateRefs.set(e.id, d.canonical.id);

      // The author hears about every public change; followers about the significant ones.
      const recipients = new Set([d.authorId]);
      if (SIGNIFICANT_FOR_FOLLOWERS.has(e.to)) for (const [userId, since] of d.followers) if (since <= e.at) recipients.add(userId);
      for (const userId of recipients) {
        notify(
          {
            userId,
            type: "REPORT_STATUS_CHANGED",
            reportId: d.id,
            actorInstitutionId: d.institutionId,
            data: { fromStatus: e.from, toStatus: e.to, reportNumber: 0, title: d.title },
            dedupeKey: `status:${e.id}`,
          },
          e.at,
        );
      }
    }

    for (const a of d.assignments) {
      plan.assignments.push({
        id: a.id,
        reportId: d.id,
        institutionId: a.institutionId,
        departmentId: a.departmentId,
        assignedById: a.assignedById,
        note: a.note,
        dueAt: null,
        endedAt: dateOrNull(a.endedAt),
        endedById: a.endedById,
        createdAt: date(a.at),
      });
      touchStaff(a.assignedById, a.at);
      if (a.endedById && a.endedAt !== null) touchStaff(a.endedById, a.endedAt);
    }

    for (const f of d.feedback) {
      plan.feedback.push({
        id: f.id,
        reportId: d.id,
        userId: f.userId,
        resolutionCycle: f.cycle,
        type: f.type,
        comment: f.comment,
        review: f.review,
        reviewedById: f.reviewedById,
        reviewedAt: dateOrNull(f.reviewedAt),
        reviewNote: f.reviewNote,
        createdAt: date(f.at),
      });
      touch(f.userId, f.at);
      if (f.reviewedById && f.reviewedAt !== null) touchStaff(f.reviewedById, f.reviewedAt);
    }

    const byId = new Map(d.comments.map((c) => [c.id, c]));
    for (const c of d.comments) {
      plan.comments.push({
        id: c.id,
        reportId: d.id,
        authorId: c.authorId,
        parentId: c.parentId,
        body: c.body,
        isOfficial: c.institutionId !== null,
        institutionId: c.institutionId,
        contentState: "VISIBLE",
        createdAt: date(c.at),
        updatedAt: date(c.at),
      });
      if (c.institutionId !== null) touchStaff(c.authorId, c.at);
      else touch(c.authorId, c.at);

      const official = new Set<string>();
      if (c.institutionId !== null) {
        official.add(d.authorId);
        for (const [userId, since] of d.followers) if (since <= c.at) official.add(userId);
        for (const userId of official) {
          notify(
            {
              userId,
              type: "REPORT_OFFICIAL_RESPONSE",
              reportId: d.id,
              commentId: c.id,
              actorInstitutionId: c.institutionId,
              data: { reportNumber: 0, title: d.title },
              dedupeKey: `official:${c.id}`,
            },
            c.at,
          );
        }
      }
      const parent = c.parentId ? byId.get(c.parentId) : undefined;
      if (parent && parent.authorId !== c.authorId && parent.institutionId === null && !official.has(parent.authorId)) {
        const actorName = c.institutionId !== null ? (ctx.institutionNames.get(c.institutionId) ?? null) : (ctx.nameById.get(c.authorId) ?? null);
        notify(
          {
            userId: parent.authorId,
            type: "COMMENT_REPLY",
            reportId: d.id,
            commentId: c.id,
            actorInstitutionId: c.institutionId,
            data: { reportNumber: 0, title: d.title, actorName },
            dedupeKey: `reply:${c.id}`,
          },
          c.at,
        );
      }
    }

    for (const v of d.votes) {
      plan.votes.push({ reportId: d.id, userId: v.userId, value: v.value, createdAt: date(v.at), updatedAt: date(v.at) });
      touch(v.userId, v.at);
    }
    for (const [userId, since] of d.followers) {
      plan.followers.push({ userId, reportId: d.id, createdAt: date(since) });
      touch(userId, since);
    }
    for (const s of d.saves) {
      plan.saved.push({ userId: s.userId, reportId: d.id, createdAt: date(s.at) });
      touch(s.userId, s.at);
    }
  }

  const ms = (value: Date | string | undefined) => (value instanceof Date ? value.getTime() : 0);
  plan.history.sort((a, b) => ms(a.createdAt) - ms(b.createdAt));
  // Parents before replies, so a reply never references a row that is not inserted yet.
  plan.comments.sort((a, b) => ms(a.createdAt) - ms(b.createdAt));

  // Demo accounts must predate their activity, and memberships must predate staff actions.
  const earliest = now - 425 * DAY;
  const admins = SEED_ADMINS.map((a) => must(ctx.refs.users.get(a.email), a.email));
  for (const [i, adminId] of admins.entries()) plan.accountsSince.set(adminId, date(earliest + i * DAY));
  const allUsers = [...SEED_CITIZENS, ...SEED_STAFF].map((u) => must(ctx.refs.users.get(u.email), u.email));
  for (const userId of allUsers) {
    const first = activity.get(userId);
    const since =
      first === undefined
        ? now - rng.int(30, 365) * DAY
        : Math.max(earliest + 3 * DAY, first - rng.int(3, 60) * DAY - rng.int(0, 600) * MINUTE);
    plan.accountsSince.set(userId, date(since));
    const firstStaff = staffFirst.get(userId);
    const isStaff = SEED_STAFF.some((s) => ctx.refs.users.get(s.email) === userId);
    if (isStaff) {
      const granted = since + rng.int(1, 20) * HOUR;
      if (firstStaff !== undefined && granted >= firstStaff) throw new Error("Membership would start after the first staff action");
      plan.membershipsSince.set(userId, date(granted));
    }
  }
  return plan;
}

/** Fills in public report numbers once the database has assigned them. */
export function finalizePlan(plan: ReportSeedPlan, numbers: ReadonlyMap<string, number>): void {
  const numberOf = (reportId: string) => must(numbers.get(reportId), `No number for report ${reportId}`);
  for (const row of plan.history) {
    const canonicalId = typeof row.id === "string" ? plan.duplicateRefs.get(row.id) : undefined;
    if (canonicalId && row.reason) row.reason = row.reason.replaceAll("{ref}", `#${numberOf(canonicalId)}`);
  }
  for (const row of plan.notifications) {
    if (!row.reportId || typeof row.data !== "object" || row.data === null || Array.isArray(row.data)) continue;
    row.data = { ...(row.data as Record<string, string | number | null>), reportNumber: numberOf(row.reportId) };
  }
}

// ───────────────────────────── self-checks ─────────────────────────────

/** Fails loudly instead of inserting rows the API could never have produced. */
function assertPlan(plan: ReportSeedPlan, drafts: readonly ReportDraft[], ctx: Ctx): void {
  const fail = (message: string): never => {
    throw new Error(`Seed v2 self-check failed: ${message}`);
  };
  const unique = (label: string, keys: string[]) => {
    if (new Set(keys).size !== keys.length) fail(`duplicate ${label}`);
  };
  unique("report ids", plan.reports.map((r) => String(r.id)));
  unique("votes", plan.votes.map((v) => `${v.reportId}:${v.userId}`));
  unique("followers", plan.followers.map((f) => `${f.reportId}:${f.userId}`));
  unique("saves", plan.saved.map((s) => `${s.reportId}:${s.userId}`));
  unique("feedback", plan.feedback.map((f) => `${f.reportId}:${f.userId}:${f.resolutionCycle}`));
  unique("notifications", plan.notifications.map((n) => `${n.userId}:${n.dedupeKey}`));
  unique("history ids", plan.history.map((h) => String(h.id)));

  for (const d of drafts) {
    const [minLat, minLng, maxLat, maxLng] = d.city.bbox;
    if (d.lat < minLat || d.lat > maxLat || d.lng < minLng || d.lng > maxLng) fail(`report outside ${d.city.slug} bbox`);
    if (distanceMeters(d.lat, d.lng, d.unit.lat, d.unit.lng) > 400) fail(`report more than 400 m from ${d.unit.slug}`);
    if (d.votes.some((v) => v.userId === d.authorId)) fail("author voted on own report");
    for (const v of d.votes) {
      if (v.at <= d.createdAt || (d.terminalAt !== null && v.at >= d.terminalAt) || v.at >= ctx.now) fail("vote outside the open window");
    }
    if (!d.followers.has(d.authorId)) fail("author does not follow own report");
    if (d.status === "DUPLICATE") {
      const c = d.canonical ?? fail("duplicate without canonical");
      if (c.cityId !== d.cityId || c.categoryId !== d.categoryId || c.createdAt >= d.createdAt) fail("bad canonical");
      if (c.status === "DUPLICATE" || c.status === "REJECTED") fail("canonical is a duplicate or rejected");
    }
    for (const f of d.feedback) {
      const resolvedAt = d.resolvedTimes[f.cycle - 1] ?? fail("feedback for a cycle that never resolved");
      if (f.at <= resolvedAt || f.at - resolvedAt > FEEDBACK_WINDOW_DAYS * DAY || f.at >= ctx.now) fail("feedback outside its window");
    }
    if (d.status === "REOPENED" && !d.events.some((e) => e.to === "REOPENED" && e.feedbackId)) fail("reopen without feedback");
    const times = [d.createdAt, ...d.events.map((e) => e.at)];
    if (times.some((t, i) => i > 0 && t <= times[i - 1]!) || d.statusChangedAt >= ctx.now) fail("history times");
    if (d.assignments.filter((a) => a.endedAt === null).length > 1) fail("more than one active assignment");
  }
}
