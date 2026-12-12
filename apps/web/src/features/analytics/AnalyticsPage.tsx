import type { AnalyticsRange, CategoryGroup, StatusMix } from "@mojgrad/shared";
import { ArrowDownRight, ArrowUpRight, BarChart3, ChevronDown, Minus } from "lucide-react";
import { lazy, Suspense, useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useParams, useSearchParams } from "react-router";
import { CategoryGlyph } from "@/components/patterns/CategoryGlyph";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Segmented } from "@/components/patterns/Segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { useCityDetail } from "@/features/cities/cities";
import { formatDurationHours, formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AnalyticsCard as Card, TableToggle } from "./AnalyticsCard";
import { useAnalyticsAreas, useAnalyticsCategories, useAnalyticsStatuses, useAnalyticsSummary, useAnalyticsTimeseries } from "./analytics-api";
import { StatusDonut } from "./StatusDonut";
import { TrendChart, trendTotals } from "./TrendChart";
import "@/i18n/areas/analytics";

// Last card on the page and the route is over its size budget (docs/PERFORMANCE.md §1): its own chunk.
const Hotspots = lazy(() => import("./Hotspots").then((m) => ({ default: m.Hotspots })));

const RANGES: Exclude<AnalyticsRange, "custom">[] = ["7d", "30d", "90d", "365d"];
// Validated with the dataviz palette checker (CVD + contrast); see docs/DESIGN_SYSTEM.md §2.4 (the trend's in TrendChart).
const STATUS_COLORS: Record<StatusMix["items"][number]["group"], string> = { open: "#5166d7", resolved: "#187a43", progress: "#e39b00", closed: "#c13d4f" };
const GROUP_VAR: Record<CategoryGroup, string> = {
  ROADS_TRAFFIC: "roads",
  LIGHTING: "lighting",
  WASTE: "waste",
  WATER: "water",
  PUBLIC_SPACES: "spaces",
  ACCESSIBILITY: "access",
  ENVIRONMENT: "env",
  OTHER: "other",
};
function Delta({ value }: { value: number | null }) {
  const { t } = useTranslation();
  if (value === null) return <p className="mt-2 text-caption font-semibold text-ink-600">{t("analytics.noComparison")}</p>;
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-1 text-caption font-semibold text-ink-700">
      <span className="inline-flex items-center gap-0.5 rounded-full bg-ink-100 px-2 py-0.5 font-bold text-ink-900 tabular">
        <Icon className="size-3.5" aria-hidden="true" />
        {value > 0 ? "+" : ""}
        {formatNumber(value)}%
      </span>
      {t("analytics.vsPrevious")}
    </p>
  );
}

function Kpi({ label, value, children, accent }: { label: string; value: string; children?: ReactNode; accent?: boolean }) {
  // A labelled group, so assistive tech reads "Riješeno, 27, …" as one figure.
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className={cn("surface-card relative overflow-hidden p-5", accent && "bg-[image:var(--gradient-cta)] text-white")}>
      <p id={labelId} className={cn("text-overline uppercase", accent ? "text-white/85" : "text-ink-600")}>
        {label}
      </p>
      <p className={cn("mt-2 text-kpi tabular", accent ? "text-white" : "text-ink-900")}>{value}</p>
      {children}
    </div>
  );
}

function Ring({ share, color, track }: { share: number; color: string; track: string }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 44 44" className="size-12 shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="22" cy="22" r={r} fill="none" stroke={track} strokeWidth="5" />
      <circle cx="22" cy="22" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${Math.max(share * c, 0.001)} ${c}`} />
    </svg>
  );
}

export function Component() {
  const { t } = useTranslation();
  const { citySlug = "" } = useParams();
  const city = useCityDetail(citySlug);
  const [params, setParams] = useSearchParams();
  const range = (RANGES as string[]).includes(params.get("period") ?? "") ? (params.get("period") as AnalyticsRange) : "30d";
  const summary = useAnalyticsSummary(citySlug, range);
  const series = useAnalyticsTimeseries(citySlug, range);
  const categories = useAnalyticsCategories(citySlug, range);
  const statuses = useAnalyticsStatuses(citySlug, range);
  const areas = useAnalyticsAreas(citySlug, range);
  const [tables, setTables] = useState<Record<string, boolean>>({});
  const toggle = (k: string) => setTables((s) => ({ ...s, [k]: !s[k] }));
  // "za" takes the accusative: "za Sarajevo", "za Tuzlu" (the stored form, never concatenated).
  const acc = city.data?.localizedNames.bs.acc ?? "";

  if (summary.isError) return <ErrorState className="mt-16" error={summary.error} onRetry={() => void summary.refetch()} />;
  const k = summary.data?.kpis;
  const totals = trendTotals(series.data?.points ?? []);
  const topCats = (categories.data?.items ?? []).slice(0, 7);
  const restCats = (categories.data?.items ?? []).slice(7).reduce((s, x) => s + x.count, 0);
  const maxArea = Math.max(1, ...(areas.data?.items ?? []).map((a) => a.count));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      <title>{`${t("analytics.title")} · ${city.data?.name ?? ""} · MojGrad.ba`}</title>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-h1 text-ink-900">{t("analytics.title")}</h1>
          {/* Lines reserved while the city loads: the sentence gains its name and must not push the KPIs down. */}
          <p className="mt-2 min-h-[3lh] max-w-2xl text-body-lg text-ink-700 sm:min-h-[2lh]">{city.data ? t("analytics.lead", { city: acc }) : null}</p>
        </div>
        <Segmented
          label={t("analytics.rangeLabel")}
          value={range}
          options={RANGES.map((r) => ({ value: r, label: t(`analytics.ranges.${r}`) }))}
          onChange={(r) => setParams(r === "30d" ? {} : { period: r }, { replace: true })}
        />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy={summary.isFetching}>
        {!k ? (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-36 rounded-[28px]" />)
        ) : (
          <>
            <Kpi label={t("analytics.kpi.reported")} value={formatNumber(k.totalReported.value)} accent>
              <p className="mt-2 text-caption font-semibold text-white/90">
                {k.totalReported.deltaPct === null
                  ? t("analytics.noComparison")
                  : `${k.totalReported.deltaPct > 0 ? "+" : ""}${formatNumber(k.totalReported.deltaPct)}% ${t("analytics.vsPrevious")}`}
              </p>
            </Kpi>
            <Kpi label={t("analytics.kpi.resolved")} value={formatNumber(k.resolvedInPeriod.value)}>
              <Delta value={k.resolvedInPeriod.deltaPct} />
            </Kpi>
            <Kpi label={t("analytics.kpi.rate")} value={k.resolutionRate.value === null ? "—" : formatPercent(k.resolutionRate.value)}>
              <p className="mt-2 text-caption font-semibold text-ink-600">
                {k.resolutionRate.value === null ? t("analytics.notEnough") : t("analytics.rateDetail", { resolved: k.resolutionRate.resolved, valid: k.resolutionRate.valid })}
              </p>
            </Kpi>
            <Kpi label={t("analytics.kpi.median")} value={k.medianResolutionHours.value === null ? "—" : formatDurationHours(k.medianResolutionHours.value)}>
              <p className="mt-2 text-caption font-semibold text-ink-600">
                {k.medianResolutionHours.value === null ? t("analytics.notEnough") : t("analytics.medianDetail", { n: k.medianResolutionHours.n })}
              </p>
            </Kpi>
          </>
        )}
      </div>
      {k && (
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="glass inline-flex h-9 items-center gap-2 rounded-full px-4 text-body-sm font-semibold text-ink-800 shadow-xs">
            <span className="size-2.5 rounded-full bg-status-review" aria-hidden="true" />
            {t("analytics.kpi.active")}: <strong className="tabular">{formatNumber(k.active.value)}</strong>
          </span>
          <span className="glass inline-flex h-9 items-center gap-2 rounded-full px-4 text-body-sm font-semibold text-ink-800 shadow-xs">
            <span className="size-2.5 rounded-full bg-status-progress" aria-hidden="true" />
            {t("analytics.kpi.inProgress")}: <strong className="tabular">{formatNumber(k.inProgress.value)}</strong>
          </span>
        </div>
      )}

      {summary.data && !summary.data.sufficiency.cohortSize ? (
        <EmptyState className="mt-10" icon={BarChart3} title={t("analytics.empty")} />
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card
            className="lg:col-span-3"
            title={t("analytics.trendTitle")}
            takeaway={series.data ? t("analytics.trendTakeaway", { created: formatNumber(totals.created), resolved: formatNumber(totals.resolved) }) : undefined}
            action={<TableToggle table={!!tables.trend} onToggle={() => toggle("trend")} />}
          >
            {!series.data ? (
              <Skeleton className="h-64 rounded-2xl" />
            ) : (
              <TrendChart
                points={series.data.points}
                interval={series.data.interval}
                table={!!tables.trend}
                gradientId="an-created"
                label={t("analytics.trendTakeaway", { created: totals.created, resolved: totals.resolved })}
              />
            )}
          </Card>

          <Card className="lg:col-span-2" title={t("analytics.categoriesTitle")} action={<TableToggle table={!!tables.cats} onToggle={() => toggle("cats")} />}>
            {!categories.data ? (
              <Skeleton className="h-64 rounded-2xl" />
            ) : (
              <ul
                // grid-cols-1 = minmax(0, 1fr): an implicit column grows to the longest (truncated) name and overflows phones.
                className={cn("grid grid-cols-1 gap-3", !tables.cats && "sm:grid-cols-2")}
              >
                {topCats.map((x) => {
                  const v = GROUP_VAR[x.category.group];
                  return (
                    <li key={x.category.id} className="flex items-center gap-3 rounded-3xl bg-ink-50 p-3">
                      {tables.cats ? (
                        <CategoryGlyph iconKey={x.category.iconKey} group={x.category.group} size="sm" />
                      ) : (
                        <span className="relative">
                          <Ring share={x.share} color={`var(--color-cat-${v})`} track={`var(--color-cat-${v}-tint)`} />
                          <span className="absolute inset-0 flex items-center justify-center text-[11px] font-extrabold text-ink-900 tabular">{Math.round(x.share * 100)}%</span>
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body-sm font-bold text-ink-900">{x.category.name}</span>
                        <span className="block text-caption text-ink-600 tabular">{formatNumber(x.count)}</span>
                      </span>
                      {tables.cats && <span className="text-body-sm font-bold text-ink-900 tabular">{formatPercent(x.share)}</span>}
                    </li>
                  );
                })}
                {restCats > 0 && (
                  <li className="flex items-center gap-3 rounded-3xl bg-ink-50 p-3">
                    <span className="flex size-12 items-center justify-center text-caption font-bold text-ink-600">+</span>
                    <span className="flex-1 text-body-sm font-bold text-ink-900">{t("analytics.other")}</span>
                    <span className="text-caption text-ink-600 tabular">{formatNumber(restCats)}</span>
                  </li>
                )}
              </ul>
            )}
          </Card>

          <Card title={t("analytics.statusTitle")}>
            {!statuses.data ? (
              <Skeleton className="h-64 rounded-2xl" />
            ) : (
              <>
                <div className="relative mx-auto h-48 w-48" role="img" aria-label={statuses.data.items.map((x) => `${t(`analytics.statusGroups.${x.group}`)}: ${x.count}`).join(", ")}>
                  <StatusDonut items={statuses.data.items.map((x) => ({ key: x.group, count: x.count }))} colors={STATUS_COLORS} />
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-h2 text-ink-900 tabular">{formatNumber(statuses.data.total)}</span>
                    <span className="text-caption font-semibold text-ink-600">{t("analytics.total")}</span>
                  </div>
                </div>
                <ul className="mt-5 space-y-2">
                  {statuses.data.items.map((x) => (
                    <li key={x.group} className="flex items-center gap-2.5 text-body-sm">
                      <span className="size-3 rounded-full" style={{ background: STATUS_COLORS[x.group] }} aria-hidden="true" />
                      <span className="flex-1 font-semibold text-ink-800">{t(`analytics.statusGroups.${x.group}`)}</span>
                      <span className="font-bold text-ink-900 tabular">{formatNumber(x.count)}</span>
                      <span className="w-12 text-right text-caption text-ink-600 tabular">{formatPercent(x.share)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>

          <Card className="lg:col-span-3" title={t("analytics.areasTitle")}>
            {!areas.data ? (
              <Skeleton className="h-48 rounded-2xl" />
            ) : (
              <ol className="space-y-2.5">
                {areas.data.items.slice(0, 8).map((a, i) => (
                  <li key={a.unit?.id ?? "none"} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 sm:grid-cols-[minmax(0,14rem)_1fr_auto]">
                    <span className="truncate text-body-sm font-semibold text-ink-800">
                      <span className="mr-1.5 text-ink-600 tabular">{i + 1}.</span>
                      {a.unit?.name ?? t("analytics.unassignedArea")}
                    </span>
                    <span className="h-3 overflow-hidden rounded-full bg-ink-100" aria-hidden="true">
                      <span className="block h-full rounded-full bg-brand-500" style={{ width: `${Math.max(3, (a.count / maxArea) * 100)}%` }} />
                    </span>
                    <span className="w-10 text-right text-body-sm font-bold text-ink-900 tabular">{formatNumber(a.count)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Suspense fallback={<Skeleton className="h-64 rounded-[28px] lg:col-span-3" />}>
            <Hotspots className="lg:col-span-3" citySlug={citySlug} range={range} />
          </Suspense>
        </div>
      )}

      <details className="surface-card group mt-6 p-5 sm:p-6">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-h3 text-ink-900 outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
          {t("analytics.methodologyTitle")}
          <ChevronDown className="size-5 text-ink-500 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <ul className="mt-4 space-y-2 text-body-sm text-ink-700">
          {(["cohort", "resolved", "rate", "median", "trend", "density", "time"] as const).map((key) => (
            <li key={key} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
              {t(`analytics.methodology.${key}`)}
            </li>
          ))}
        </ul>
        {summary.data && <p className="mt-4 text-caption font-semibold text-ink-600">{t("analytics.version", { version: summary.data.methodologyVersion })}</p>}
      </details>
    </div>
  );
}
