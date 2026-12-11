// City home: „Zrak danas" (Phase 14.2). Loaded lazily and only while the feature is on (/meta), below
// the first screen, so it adds nothing to the home route's entry bundle (docs/PERFORMANCE.md §1).
import { ArrowRight, CloudOff, Wind } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { headlineStation, useCityAirQuality } from "./air-api";
import { AirSourceNote, AqiBadge, AqiMeter, useMeasuredLabel } from "./air-ui";
import { AIR_READING_STALE_HOURS } from "@mojgrad/shared";
import "@/i18n/areas/air";

export function HomeAirQuality({ citySlug }: { citySlug: string }) {
  const { t } = useTranslation();
  const air = useCityAirQuality(citySlug);
  const measured = useMeasuredLabel();
  const [now] = useState(() => Date.now());
  const page = `/${citySlug}/zrak`;

  let body: React.ReactNode;
  if (air.isPending) {
    body = <Skeleton className="h-40 rounded-[28px]" />;
  } else if (air.isError) {
    body = <ErrorState compact className="surface-card" error={air.error} onRetry={() => void air.refetch()} />;
  } else if (!air.data.available) {
    if (air.data.reason === "off") return null;
    const noStation = air.data.reason === "no_station";
    body = (
      <div className="surface-card flex items-start gap-3 p-5 sm:p-6">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-ink-100 text-ink-700">
          {noStation ? <Wind className="size-5" aria-hidden="true" /> : <CloudOff className="size-5" aria-hidden="true" />}
        </span>
        <div>
          <p className="text-body font-bold text-ink-900">{t(noStation ? "air.noStation" : "air.unavailable")}</p>
          <p className="mt-1 text-body-sm text-ink-700">{t(noStation ? "air.noStationText" : "air.unavailableText")}</p>
        </div>
      </div>
    );
  } else {
    const stations = air.data.stations;
    const top = headlineStation(stations);
    body = (
      <div className="surface-card grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-8">
        {top ? (
          <div>
            <p className="text-caption font-semibold text-ink-600">{t("air.index")}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-kpi text-ink-900 tabular-nums">{top.aqi}</p>
              <AqiBadge category={top.category!} />
            </div>
            <AqiMeter aqi={top.aqi!} className="mt-4 max-w-sm" />
          </div>
        ) : (
          <div>
            <p className="text-body font-bold text-ink-900">{t("air.noFresh")}</p>
            <p className="mt-1 text-body-sm text-ink-700">{t("air.noFreshText", { hours: AIR_READING_STALE_HOURS })}</p>
          </div>
        )}
        <div className="flex flex-col gap-3 lg:justify-between">
          {top && (
            <p className="text-body-sm text-ink-700">
              {t(stations.length > 1 ? "air.highestOfMany" : "air.highestOne", { station: top.name })} · {measured(top.measuredAt, now)}
            </p>
          )}
          <AirSourceNote stations={stations} />
          <Link
            to={page}
            className="-ml-3 inline-flex h-11 w-fit items-center gap-1 rounded-full px-3 text-body-sm font-bold text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
          >
            {t("air.allStations")}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <section aria-labelledby="air-title" className="mt-10">
      <h2 id="air-title" className="text-h2 text-ink-900">
        {t("air.homeTitle")}
      </h2>
      <div className="mt-4">{body}</div>
    </section>
  );
}
