// „Zrak danas" as a dashboard card (Phase 14.5: the command centre and the city overview). The same data, rules
// and source note as the city home's card (14.2), laid out for a narrow column. Callers load it lazily and only
// while the feature is on (/meta), so it adds nothing to their own chunk.
import { AIR_READING_STALE_HOURS } from "@mojgrad/shared";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { headlineStation, useCityAirQuality } from "./air-api";
import { AirSourceNote, AqiBadge, AqiMeter, useMeasuredLabel } from "./air-ui";
import "@/i18n/areas/air";

export function AirSummaryCard({ citySlug, titleId = "air-summary-title" }: { citySlug: string; titleId?: string }) {
  const { t } = useTranslation();
  const air = useCityAirQuality(citySlug);
  const measured = useMeasuredLabel();
  const [now] = useState(() => Date.now());
  if (air.data && !air.data.available && air.data.reason === "off") return null;

  let body: React.ReactNode;
  if (air.isPending) {
    body = <Skeleton className="mt-4 h-24 rounded-2xl" />;
  } else if (air.isError) {
    body = <ErrorState compact className="mt-4" error={air.error} onRetry={() => void air.refetch()} />;
  } else if (!air.data.available) {
    const noStation = air.data.reason === "no_station";
    body = (
      <div className="mt-3">
        <p className="text-body font-bold text-ink-900">{t(noStation ? "air.noStation" : "air.unavailable")}</p>
        <p className="mt-1 text-body-sm text-ink-700">{t(noStation ? "air.noStationText" : "air.unavailableText")}</p>
      </div>
    );
  } else {
    const stations = air.data.stations;
    const top = headlineStation(stations);
    body = (
      <div className="mt-3 space-y-3">
        {top ? (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-kpi text-ink-900 tabular-nums">{top.aqi}</p>
              <AqiBadge category={top.category!} />
            </div>
            <AqiMeter aqi={top.aqi!} />
            <p className="text-body-sm text-ink-700">
              {t(stations.length > 1 ? "air.highestOfMany" : "air.highestOne", { station: top.name })} · {measured(top.measuredAt, now)}
            </p>
          </>
        ) : (
          <div>
            <p className="text-body font-bold text-ink-900">{t("air.noFresh")}</p>
            <p className="mt-1 text-body-sm text-ink-700">{t("air.noFreshText", { hours: AIR_READING_STALE_HOURS })}</p>
          </div>
        )}
        <AirSourceNote stations={stations} />
      </div>
    );
  }

  return (
    <section aria-labelledby={titleId} className="surface-card p-5 sm:p-6">
      <h2 id={titleId} className="text-h3 text-ink-900">
        {t("air.homeTitle")}
      </h2>
      {body}
      <Link
        to={`/${citySlug}/zrak`}
        className="-ml-3 mt-2 inline-flex h-11 w-fit items-center gap-1 rounded-full px-3 text-body-sm font-bold text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
      >
        {t("air.allStations")}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}
