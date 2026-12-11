// "Mjesta s najviše prijava" (Phase 12.2): the busiest heat map cells of the selected period, as a
// ranked list with a link to the heat map. No map here: Leaflet stays out of the analytics route.
import type { AnalyticsRange } from "@mojgrad/shared";
import { Grid2x2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AnalyticsCard } from "./AnalyticsCard";
import { useDensity } from "./analytics-api";
import { densityCategoryLine, densityUnitName } from "./density-labels";
import "@/i18n/areas/analytics";

const TOP = 5;
/** One report is not a concentration: a place needs at least two to be listed. */
const MIN_REPORTS = 2;

export function Hotspots({ citySlug, range, className }: { citySlug: string; range: AnalyticsRange; className?: string }) {
  const { t } = useTranslation();
  const density = useDensity(citySlug, { range });
  const top = (density.data?.cells ?? []).filter((c) => c.count >= MIN_REPORTS).slice(0, TOP);
  return (
    <AnalyticsCard
      className={className}
      title={t("analytics.hotspotsTitle")}
      takeaway={t("analytics.hotspotsTakeaway")}
      action={
        <Button asChild variant="subtle" size="sm">
          <Link to={`/${citySlug}/mapa?prikaz=podrucja`}>
            <Grid2x2 aria-hidden="true" />
            {t("analytics.hotspotsOpenMap")}
          </Link>
        </Button>
      }
    >
      {density.isError && !density.data ? (
        <ErrorState compact error={density.error} onRetry={() => void density.refetch()} />
      ) : !density.data ? (
        <Skeleton className="h-28 rounded-2xl" />
      ) : !top.length ? (
        <p className="text-body-sm font-semibold text-ink-700">{t("analytics.hotspotsEmpty")}</p>
      ) : (
        // grid-cols-1 = minmax(0, 1fr): long names truncate instead of widening a column.
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {top.map((cell, i) => (
            <li key={cell.id} className="min-w-0 rounded-3xl bg-ink-50 p-4">
              <p className="flex items-baseline gap-2">
                <span className="text-caption font-bold text-ink-600 tabular">{i + 1}.</span>
                <span className="text-h3 text-ink-900 tabular">{t("map.count", { count: cell.count })}</span>
              </p>
              <p className="mt-1 truncate text-body-sm font-bold text-ink-900">{densityUnitName(t, cell)}</p>
              {cell.address && <p className="truncate text-caption font-semibold text-ink-700">{cell.address}</p>}
              <p className="mt-0.5 line-clamp-2 text-caption text-ink-600">{densityCategoryLine(t, cell)}</p>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 text-caption text-ink-600">{t("analytics.hotspotsMapNote")}</p>
    </AnalyticsCard>
  );
}
