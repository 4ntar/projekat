// All user-facing numbers and dates go through Intl with bs-BA (DESIGN_SYSTEM §1.2).
export const LOCALE = "bs-BA";
export const TIME_ZONE = "Europe/Sarajevo";

// Some browsers (Chromium builds with trimmed ICU data, several Android WebViews) claim
// "bs-BA" support but format with root data ("2026 M11 30", "12,345.6"). We probe once and
// fall back to Croatian number/relative-time data (same separators and phrases as Bosnian)
// and to Bosnian month names composed by hand.
const BS_MONTHS = ["januar", "februar", "mart", "april", "maj", "juni", "juli", "august", "septembar", "oktobar", "novembar", "decembar"];

function bosnianDataAvailable(): boolean {
  try {
    const month = new Intl.DateTimeFormat(LOCALE, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 10, 15)));
    return month.toLowerCase().startsWith("novemb") && new Intl.NumberFormat(LOCALE).format(1234.5) === "1.234,5";
  } catch {
    return false;
  }
}
const BS_OK = bosnianDataAvailable();
const DATA_LOCALE = BS_OK ? LOCALE : "hr-HR";

const numberFmt = new Intl.NumberFormat(DATA_LOCALE);
const percentFmt = new Intl.NumberFormat(DATA_LOCALE, { style: "percent", maximumFractionDigits: 0 });
const relativeFmt = new Intl.RelativeTimeFormat(DATA_LOCALE, { numeric: "auto" });
const partsFmt = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: TIME_ZONE,
});
const dateLongFmt = BS_OK ? new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", year: "numeric", timeZone: TIME_ZONE }) : null;
const dateShortFmt = BS_OK ? new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "numeric", year: "numeric", timeZone: TIME_ZONE }) : null;
const dateTimeFmt = BS_OK
  ? new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE })
  : null;

function parts(d: Date | string) {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(d)).map((x) => [x.type, x.value]));
  return { day: Number(p.day), month: Number(p.month), year: p.year ?? "", time: `${p.hour}:${p.minute}` };
}

export const formatNumber = (n: number): string => numberFmt.format(n);
export const formatPercent = (ratio: number): string => percentFmt.format(ratio);
export function formatDate(d: Date | string): string {
  if (dateLongFmt) return dateLongFmt.format(new Date(d));
  const p = parts(d);
  return `${p.day}. ${BS_MONTHS[p.month - 1]} ${p.year}.`;
}
export function formatDateShort(d: Date | string): string {
  if (dateShortFmt) return dateShortFmt.format(new Date(d));
  const p = parts(d);
  return `${p.day}. ${p.month}. ${p.year}.`;
}
export function formatDateTime(d: Date | string): string {
  if (dateTimeFmt) return dateTimeFmt.format(new Date(d));
  const p = parts(d);
  return `${p.day}. ${BS_MONTHS[p.month - 1]} ${p.year}. u ${p.time}`;
}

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
