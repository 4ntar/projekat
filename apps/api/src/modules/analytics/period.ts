// Analytics periods in the city's time zone (ARCHITECTURE §10.3: P = [from, to) in city time).
import type { AnalyticsInterval, AnalyticsRange } from "@mojgrad/shared";

export interface Period {
  from: Date;
  to: Date;
  prevFrom: Date;
  preset: AnalyticsRange;
  /** Local calendar dates (YYYY-MM-DD) of the first and last day in the period. */
  firstDay: string;
  lastDay: string;
}

const RANGE_DAYS: Record<Exclude<AnalyticsRange, "custom">, number> = { "7d": 7, "30d": 30, "90d": 90, "365d": 365 };
const DAY_MS = 86_400_000;

function offsetMinutes(at: Date, tz: string): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/** Local calendar date of an instant, as YYYY-MM-DD. */
export function localDate(at: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** The instant of local midnight at the start of a calendar date. DST changes never fall on midnight in Europe. */
export function zonedMidnight(date: string, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d);
  return new Date(guess - offsetMinutes(new Date(guess), tz) * 60_000);
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function resolvePeriod(q: { range: AnalyticsRange; from?: string | undefined; to?: string | undefined }, now: Date, tz: string): Period {
  let firstDay: string;
  let lastDay: string;
  if (q.range === "custom" && q.from && q.to) {
    firstDay = q.from;
    lastDay = q.to;
  } else {
    const days = RANGE_DAYS[q.range === "custom" ? "30d" : q.range];
    lastDay = localDate(now, tz);
    firstDay = addDays(lastDay, -(days - 1));
  }
  const from = zonedMidnight(firstDay, tz);
  const to = zonedMidnight(addDays(lastDay, 1), tz);
  const prevFrom = new Date(from.getTime() - (to.getTime() - from.getTime()));
  return { from, to, prevFrom, preset: q.range, firstDay, lastDay };
}

export function defaultInterval(p: Period): AnalyticsInterval {
  const days = Math.round((p.to.getTime() - p.from.getTime()) / DAY_MS);
  if (days <= 45) return "day";
  if (days <= 180) return "week";
  return "month";
}

/** Bucket start dates covering the period, matching Postgres date_trunc (weeks start on Monday). */
export function bucketStarts(p: Period, interval: AnalyticsInterval): string[] {
  const out: string[] = [];
  let cur = p.firstDay;
  if (interval === "week") {
    const [y, m, d] = cur.split("-").map(Number) as [number, number, number];
    const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // Monday = 0
    cur = addDays(cur, -dow);
  } else if (interval === "month") {
    cur = `${cur.slice(0, 7)}-01`;
  }
  while (cur <= p.lastDay) {
    out.push(cur);
    if (interval === "day") cur = addDays(cur, 1);
    else if (interval === "week") cur = addDays(cur, 7);
    else {
      const [y, m] = cur.split("-").map(Number) as [number, number];
      cur = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
    }
  }
  return out;
}
