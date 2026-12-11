// /:citySlug/zrak (Phase 14.2): the latest reading of every official station in the city, with its
// pollutants, and what the categories mean. No history and no ranking (WAQI's terms, ARCHITECTURE §11.5).
import { AIR_READING_STALE_HOURS, AQI_BANDS, type AirStation } from "@mojgrad/shared";
import { Clock, CloudOff, Info, Wind } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { useCityDetail } from "@/features/cities/cities";
import { usePlatformMeta, usePlatformMetaLoaded } from "@/features/meta/meta";
import { NotFoundPage } from "@/features/system/SystemPages";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCityAirQuality } from "./air-api";
import { AirSourceNote, AQI_STYLE, AqiBadge, AqiMeter, SourceLink, useMeasuredLabel } from "./air-ui";
import "@/i18n/areas/air";

/** "aqicn.org" for the station's page link; null for anything that is not a URL. */
function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

function StationCard({ station, now }: { station: AirStation; now: number }) {
  const { t } = useTranslation();
  const measured = useMeasuredLabel();
  const headingId = `station-${station.id}`;
  const host = station.url ? hostOf(station.url) : null;
  return (
    <article aria-labelledby={headingId} className="surface-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <h2 id={headingId} className="text-h3 text-ink-900">
          {station.name}
        </h2>
        {station.url && host && (
          <SourceLink href={station.url} className="inline-block py-0.5 text-body-sm">
            {t("air.stationPage", { host })}
          </SourceLink>
        )}
      </div>

      {station.aqi !== null && station.category ? (
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-h1 text-ink-900 tabular-nums">
              {station.aqi}
              <span className="sr-only"> ({t("air.indexShort")})</span>
            </p>
            <AqiBadge category={station.category} />
          </div>
          <AqiMeter aqi={station.aqi} className="mt-3 max-w-md" />
        </div>
      ) : (
        <p className="mt-3 text-body text-ink-700">
          <span className="font-bold text-ink-900">{t("air.noCurrent")}</span> {t("air.noCurrentText")}
        </p>
      )}

      <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-body-sm text-ink-700">
        <span>
          {t("air.measured")}: {measured(station.measuredAt, now)}
        </span>
        {station.stale && (
          <span className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2.5 py-0.5 text-caption font-semibold text-ink-700">
            <Clock className="size-3.5" aria-hidden="true" />
            {t("air.stale", { hours: AIR_READING_STALE_HOURS })}
          </span>
        )}
      </p>

      {station.pollutants.length > 0 && (
        <div className="mt-4">
          <p className="text-body-sm font-semibold text-ink-900">
            {t("air.perPollutant")}
            {station.dominantPollutant && (
              <span className="font-normal text-ink-700">
                {" · "}
                {t("air.dominant")}: {t(`air.pollutants.${station.dominantPollutant}`)}
              </span>
            )}
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {station.pollutants.map((p) => (
              <div key={p.key} className="rounded-2xl bg-surface-muted px-3 py-2">
                <dt className="text-caption text-ink-600">
                  <span className="font-semibold text-ink-700">{t(`air.pollutants.${p.key}`)}</span> {t(`air.pollutantNames.${p.key}`)}
                </dt>
                <dd className="text-body font-bold text-ink-900 tabular-nums">{Math.round(p.aqi)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-caption text-ink-600">{t("air.perPollutantNote")}</p>
        </div>
      )}

      {station.attributions.length > 0 && (
        <p className="mt-4 text-caption text-ink-600">
          {t("air.measuredBy")}:{" "}
          {station.attributions.map((a, i) => (
            <span key={a.name}>
              {i > 0 && ", "}
              {a.url ? <SourceLink href={a.url}>{a.name}</SourceLink> : a.name}
            </span>
          ))}
        </p>
      )}
    </article>
  );
}

function ScaleLegend() {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="air-scale" className="surface-card mt-8 p-5 sm:p-6">
      <h2 id="air-scale" className="text-h3 text-ink-900">
        {t("air.scaleTitle")}
      </h2>
      <ul className="mt-4 space-y-3">
        {AQI_BANDS.map((b) => (
          <li key={b.category} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-3">
            <span className="flex items-center gap-2 pt-1 text-body-sm font-bold whitespace-nowrap text-ink-900 tabular-nums">
              <span className={cn("size-3 shrink-0 rounded-full", AQI_STYLE[b.category].swatch)} aria-hidden="true" />
              {b.max === null ? t("air.rangeOpen", { min: b.min }) : t("air.range", { min: b.min, max: b.max })}
            </span>
            <div>
              <AqiBadge category={b.category} />
              <p className="mt-1 text-body-sm text-ink-700">{t(`air.meanings.${b.category}`)}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-caption text-ink-600">{t("air.scaleNote")}</p>
    </section>
  );
}

export function Component() {
  const { t } = useTranslation();
  const { citySlug = "" } = useParams();
  const city = useCityDetail(citySlug);
  const metaLoaded = usePlatformMetaLoaded();
  const { airQuality: on } = usePlatformMeta();
  const air = useCityAirQuality(citySlug, metaLoaded && on);
  const [now] = useState(() => Date.now());

  if (metaLoaded && !on) return <NotFoundPage />;
  if (air.data && !air.data.available && air.data.reason === "off") return <NotFoundPage />;

  const title = t("air.title", { city: city.data?.localizedNames.bs.loc ?? "" });
  let body: React.ReactNode;
  if (air.isError) {
    body = <ErrorState error={air.error} onRetry={() => void air.refetch()} />;
  } else if (!air.data) {
    body = Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-56 rounded-[28px]" />);
  } else if (!air.data.available) {
    const noStation = air.data.reason === "no_station";
    body = (
      <EmptyState
        icon={noStation ? Wind : CloudOff}
        title={t(noStation ? "air.noStation" : "air.unavailable")}
        description={t(noStation ? "air.noStationText" : "air.unavailableText")}
      />
    );
  } else {
    body = (
      <>
        {air.data.stations.map((s) => (
          <StationCard key={s.id} station={s} now={now} />
        ))}
        <p className="px-1 text-caption text-ink-600">{t("air.fetched", { time: formatDateTime(air.data.fetchedAt) })}</p>
      </>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      {city.data && <title>{`${title} · MojGrad.ba`}</title>}
      {city.data ? <h1 className="text-h1 text-ink-900">{title}</h1> : <Skeleton className="h-10 w-72 max-w-full rounded-xl" />}
      <p className="mt-2 text-body-lg text-ink-700">{t("air.lead")}</p>
      <div className="mt-4 flex gap-2 rounded-2xl bg-brand-50 p-4 text-body-sm text-ink-700">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden="true" />
        {air.data?.available ? <AirSourceNote stations={air.data.stations} className="text-body-sm text-ink-700" /> : <p>{t("air.aboutSource")}</p>}
      </div>
      <div className="mt-6 space-y-4">{body}</div>
      {/* Only next to readings: a city without a station gets nothing but the notice (plan 14.2). */}
      {air.data?.available && <ScaleLegend />}
    </div>
  );
}
