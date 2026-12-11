// Shared pieces of the air-quality card and page (Phase 14.2, DESIGN_SYSTEM §9.x). The category is
// always icon + label (+ colour), never colour alone; numbers and labels use text tokens.
import { AQI_BANDS, type AirStation, type AqiCategory } from "@mojgrad/shared";
import { ExternalLink, Frown, Meh, OctagonAlert, Siren, Smile, TriangleAlert, type LucideIcon } from "lucide-react";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import "@/i18n/areas/air";

// Conventional AQI hues (green, yellow, orange, red, purple, maroon) from our ramps. The chip pairs
// were checked at 5.3:1 or more; the swatches only decorate the meter.
export const AQI_STYLE: Record<AqiCategory, { icon: LucideIcon; chip: string; swatch: string }> = {
  good: { icon: Smile, chip: "bg-green-50 text-green-700", swatch: "bg-green-500" },
  moderate: { icon: Meh, chip: "bg-amber-50 text-amber-700", swatch: "bg-amber-400" },
  sensitive: { icon: Frown, chip: "bg-orange-50 text-orange-700", swatch: "bg-orange-500" },
  unhealthy: { icon: TriangleAlert, chip: "bg-coral-50 text-coral-700", swatch: "bg-coral-600" },
  very_unhealthy: { icon: OctagonAlert, chip: "bg-brand-50 text-brand-800", swatch: "bg-brand-700" },
  hazardous: { icon: Siren, chip: "bg-coral-100 text-coral-900", swatch: "bg-coral-900" },
};

export function AqiBadge({ category, className }: { category: AqiCategory; className?: string }) {
  const { t } = useTranslation();
  const style = AQI_STYLE[category];
  const Icon = style.icon;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-body-sm font-bold", style.chip, className)}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {t(`air.categories.${category}`)}
    </span>
  );
}

/**
 * Where an index sits on the scale (0–1): six equal segments, one per category, 0–500 drawn. Each whole
 * index value gets an equal slot inside its category's segment and the marker sits in the middle of it,
 * so 50 and 51 land on either side of the boundary.
 */
export function meterPosition(aqi: number): number {
  const value = Math.min(Math.max(Math.round(aqi), 0), 500);
  const i = AQI_BANDS.findIndex((b) => b.max === null || value <= b.max);
  const band = AQI_BANDS[i]!;
  const max = band.max ?? 500;
  return (i + (value - band.min + 0.5) / (max - band.min + 1)) / AQI_BANDS.length;
}

/** Decorative: the number and the category beside it say the same in text. */
export function AqiMeter({ aqi, className }: { aqi: number; className?: string }) {
  return (
    <div className={cn("relative h-4", className)} aria-hidden="true">
      <div className="absolute inset-x-0 top-1 flex h-2 gap-0.5 overflow-hidden rounded-full">
        {AQI_BANDS.map((b) => (
          <span key={b.category} className={cn("flex-1", AQI_STYLE[b.category].swatch)} />
        ))}
      </div>
      <span
        className="absolute top-0 size-4 -translate-x-1/2 rounded-full border-[3px] border-surface bg-ink-900 shadow-sm"
        style={{ left: `${meterPosition(aqi) * 100}%` }}
      />
    </div>
  );
}

/** „danas u 12:00", or the full date for an older reading. */
export function useMeasuredLabel() {
  const { t } = useTranslation();
  return (iso: string | null, now: number) => {
    if (!iso) return t("air.measuredUnknown");
    return formatDate(iso) === formatDate(new Date(now)) ? t("air.measuredToday", { time: formatTime(iso) }) : formatDateTime(iso);
  };
}

export function SourceLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("rounded-sm font-semibold text-brand-700 underline underline-offset-2 outline-none hover:text-brand-800 focus-visible:ring-[3px] focus-visible:ring-brand-300", className)}
    >
      {children}
      <ExternalLink className="ml-0.5 inline size-3.5 align-[-2px]" aria-hidden="true" />
    </a>
  );
}

const WAQI = { name: "World Air Quality Index Project", url: "https://waqi.info/" };
const isWaqi = (name: string) => /world air quality index/i.test(name);

/** WAQI and every agency named by the stations, once each, and the „not verified" notice (WAQI's terms). */
export function AirSourceNote({ stations, className }: { stations: readonly AirStation[]; className?: string }) {
  const { t } = useTranslation();
  const seen = new Set<string>();
  const agencies = stations
    .flatMap((s) => s.attributions)
    .filter((a) => !isWaqi(a.name) && !seen.has(a.name) && seen.add(a.name));
  const waqi = stations.flatMap((s) => s.attributions).find((a) => isWaqi(a.name) && a.url) ?? WAQI;
  return (
    <p className={cn("text-caption text-ink-600", className)}>
      {t("air.source")} <SourceLink href={waqi.url ?? WAQI.url}>{WAQI.name}</SourceLink>
      {agencies.length > 0 && (
        <>
          {"; "}
          {t("air.sourceAgencies")}{" "}
          {agencies.map((a, i) => (
            <Fragment key={a.name}>
              {i > 0 && ", "}
              {a.url ? <SourceLink href={a.url}>{a.name}</SourceLink> : a.name}
            </Fragment>
          ))}
        </>
      )}
      . <strong className="font-semibold text-ink-700">{t("air.notVerified")}</strong>
    </p>
  );
}
