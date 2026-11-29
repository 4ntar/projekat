// All user-facing numbers and dates go through Intl with bs-BA (DESIGN_SYSTEM §1.2).
export const LOCALE = "bs-BA";
export const TIME_ZONE = "Europe/Sarajevo";

const numberFmt = new Intl.NumberFormat(LOCALE);
const percentFmt = new Intl.NumberFormat(LOCALE, { style: "percent", maximumFractionDigits: 0 });
const dateLongFmt = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", year: "numeric", timeZone: TIME_ZONE });
const dateShortFmt = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "numeric", year: "numeric", timeZone: TIME_ZONE });
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TIME_ZONE,
});
const relativeFmt = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });

export const formatNumber = (n: number): string => numberFmt.format(n);
export const formatPercent = (ratio: number): string => percentFmt.format(ratio);
export const formatDate = (d: Date | string): string => dateLongFmt.format(new Date(d));
export const formatDateShort = (d: Date | string): string => dateShortFmt.format(new Date(d));
export const formatDateTime = (d: Date | string): string => dateTimeFmt.format(new Date(d));

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** "prije 3 sata", "jučer", "upravo sada". */
export function formatRelative(d: Date | string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(d).getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return "upravo sada";
  for (const [unit, size] of UNITS) {
    if (abs >= size || unit === "minute") return relativeFmt.format(Math.round(seconds / size), unit);
  }
  return relativeFmt.format(seconds, "second");
}

/** Bosnian plural category for counts: one / few / other (1 prijava, 2 prijave, 5 prijava). */
const pluralRules = new Intl.PluralRules(LOCALE);
export const pluralCategory = (n: number) => pluralRules.select(n) as "one" | "few" | "other";

/** Human duration from hours: "18 h", "3 dana", "2 sedmice". */
export function formatDurationHours(hours: number): string {
  if (hours < 1) return "< 1 h";
  if (hours < 48) return `${Math.round(hours)} h`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${days} ${{ one: "dan", few: "dana", other: "dana" }[pluralCategory(days)]}`;
  const weeks = Math.round(days / 7);
  return `${weeks} ${{ one: "sedmica", few: "sedmice", other: "sedmica" }[pluralCategory(weeks)]}`;
}
