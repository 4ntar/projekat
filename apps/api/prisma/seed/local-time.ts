// Wall-clock helpers for the demo seed. Seeded activity follows local habits in Europe/Sarajevo
// (every seeded city uses that zone): citizens act while awake, staff during office hours.
// Uses Intl only (no date library, per CLAUDE.md).
import type { Rng } from "./prng.ts";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const TIME_ZONE = "Europe/Sarajevo";
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  weekday: "short",
  month: "numeric",
  hour: "numeric",
  minute: "numeric",
});

/** Office hours of the simulated institutions, in minutes after local midnight. */
const OFFICE_START = 7 * 60 + 30;
const OFFICE_END = 15 * 60 + 30;
/** Citizens act between 07:00 and 23:00. */
const AWAKE_START = 7 * 60;
const AWAKE_END = 23 * 60;

export interface LocalTime {
  /** Minutes after local midnight. */
  minutes: number;
  /** 0 = Monday … 6 = Sunday. */
  weekday: number;
  /** 0 = January. */
  month: number;
}

export function localTime(ms: number): LocalTime {
  let hour = 0;
  let minute = 0;
  let weekday = 0;
  let month = 0;
  for (const part of formatter.formatToParts(new Date(ms))) {
    if (part.type === "hour") hour = Number(part.value);
    else if (part.type === "minute") minute = Number(part.value);
    else if (part.type === "weekday") weekday = WEEKDAYS.indexOf(part.value);
    else if (part.type === "month") month = Number(part.value) - 1;
  }
  return { minutes: hour * 60 + minute, weekday, month };
}

/** The instant on the same local calendar day at `minutes` after local midnight (minute precision). */
export function withLocalMinutes(ms: number, minutes: number): number {
  const base = Math.floor(ms / MINUTE) * MINUTE;
  let t = base + (minutes - localTime(base).minutes) * MINUTE;
  // A daylight-saving switch between the two times shifts the result by an hour; correct it once.
  const drift = minutes - localTime(t).minutes;
  if (drift !== 0 && Math.abs(drift) <= 60) t += drift * MINUTE;
  return t;
}

/** Local midnight of the day that contains `ms`. */
export function localMidnight(ms: number): number {
  return withLocalMinutes(ms, 0);
}

/** Moves a staff action forward into office hours (Monday–Friday 07:30–15:30). */
export function toOfficeHours(ms: number, rng: Rng): number {
  let t = ms;
  for (let i = 0; i < 10; i++) {
    const { minutes, weekday } = localTime(t);
    const workday = weekday < 5;
    if (workday && minutes >= OFFICE_START && minutes < OFFICE_END) return t;
    if (workday && minutes < OFFICE_START) return withLocalMinutes(t, OFFICE_START + rng.int(0, 150));
    t = localMidnight(t) + DAY + 2 * HOUR; // early next morning, then check again
  }
  return t;
}

/** Moves a citizen action forward into waking hours (07:00–23:00). */
export function toWakingHours(ms: number, rng: Rng): number {
  const { minutes } = localTime(ms);
  if (minutes >= AWAKE_START && minutes < AWAKE_END) return ms;
  const day = minutes < AWAKE_START ? ms : localMidnight(ms) + DAY + 2 * HOUR;
  return withLocalMinutes(day, AWAKE_START + rng.int(0, 150));
}

/** Hour-of-day weights for new reports: a morning bump, most activity after work. */
const REPORT_HOUR_WEIGHTS: ReadonlyArray<readonly [number, number]> = [
  [7, 3], [8, 5], [9, 5], [10, 4], [11, 4], [12, 4], [13, 4], [14, 4], [15, 5],
  [16, 6], [17, 7], [18, 7], [19, 7], [20, 6], [21, 5], [22, 3],
];

/** A plausible local time of day for a citizen submitting a report, in minutes after midnight. */
export function reportMinuteOfDay(rng: Rng): number {
  const [hour] = rng.weighted(REPORT_HOUR_WEIGHTS, ([, w]) => w);
  return hour * 60 + rng.int(0, 59);
}
