// `/radni-prostor/grad`: the city overview for city and municipal leadership (Phase 14.5, ADR 027,
// DESIGN_SYSTEM §12.15), and since Phase 15.2 the staff's „Uvid" tab (staff of municipal services open on their municipality). Read-only: the numbers of ARCHITECTURE §10.3 for the whole city or one municipality,
// every institution of the city by name (never ranked), the areas, the categories, the trend, the endorsed
// citizen initiatives, air quality and the notice board. Filters live in the URL (`grad`, `opcina`, `period`).
import { KPI_MIN_N, LEADERSHIP_RANGES, type LeadershipOverview, type LeadershipRange } from "@mojgrad/shared";
import { ArrowRight, BarChart3, ChevronDown, HandHeart, Landmark, Map as MapIcon } from "lucide-react";
import { lazy, Suspense, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { CategoryGlyph } from "@/components/patterns/CategoryGlyph";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Segmented } from "@/components/patterns/Segmented";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AnalyticsCard as Card, TableToggle } from "@/features/analytics/AnalyticsCard";
import { formatDurationHours, formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSession } from "@/features/session/session";
import { useLeadershipOverview, useOverviewCity } from "./leadership-api";
import "@/i18n/areas/analytics";
import "@/i18n/areas/initiatives";
import "@/i18n/areas/leadership";

// Recharts loads only with the trend card; the summary cards load with their own strings.
const TrendChart = lazy(() => import("@/features/analytics/TrendChart").then((m) => ({ default: m.TrendChart })));
const AirSummaryCard = lazy(() => import("@/features/air-quality/AirSummaryCard").then((m) => ({ default: m.AirSummaryCard })));
const BoardSummaryCard = lazy(() => import("@/features/board/BoardSummaryCard").then((m) => ({ default: m.BoardSummaryCard })));

const isRange = (v: string | null): v is LeadershipRange => (LEADERSHIP_RANGES as readonly string[]).includes(v ?? "");
type Median = LeadershipOverview["kpis"]["medianResolutionHours"];

/** One figure: a labelled group, so assistive tech reads "Kasni, 4, …" together. */
function Figure({ label, value, detail, alert = false }: { label: string; value: string; detail?: string; alert?: boolean }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={cn("rounded-[22px] p-4 sm:p-5", alert ? "bg-danger-tint" : "bg-surface ring-1 ring-ink-900/[0.06]")}>
      <p id={id} className={cn("text-body-sm font-bold", alert ? "text-danger-fg" : "text-ink-700")}>
        {label}
      </p>
      <p className="mt-1 text-kpi text-ink-900 tabular">{value}</p>
      {detail && <p className="mt-1.5 text-caption font-semibold text-ink-600">{detail}</p>}
    </div>
  );
}

function useMedianText() {
  const { t } = useTranslation();
  return (m: Median) => ({
    value: m.value === null ? "—" : formatDurationHours(m.value),
    detail: m.value === null ? t("leadership.hints.notEnough", { count: m.n, min: KPI_MIN_N }) : t("leadership.hints.medianOf", { count: m.n }),
  });
}

function Figures({ o }: { o: LeadershipOverview }) {
  const { t } = useTranslation();
  const median = useMedianText();
  const k = o.kpis;
  const first = median(k.medianFirstResponseHours);
  const resolution = median(k.medianResolutionHours);
  return (
    <>
      <section aria-labelledby="lo-now" className="mt-6">
        <h2 id="lo-now" className="text-overline text-ink-600 uppercase">
          {t("leadership.now")}
        </h2>
        <div className="mt-2 grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
          <Figure label={t("leadership.kpi.open")} value={formatNumber(k.open)} detail={t("leadership.hints.open")} />
          <Figure label={t("leadership.kpi.overdue")} value={formatNumber(k.overdue)} detail={t("leadership.hints.overdue")} alert={k.overdue > 0} />
          <Figure label={t("leadership.kpi.unassigned")} value={formatNumber(k.unassigned)} detail={t("leadership.hints.unassigned")} />
        </div>
      </section>
      <section aria-labelledby="lo-period" className="mt-6">
        <h2 id="lo-period" className="text-overline text-ink-600 uppercase">
          {t("leadership.inPeriod")}
        </h2>
        <div className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
          <Figure label={t("leadership.kpi.created")} value={formatNumber(k.created)} />
          <Figure label={t("leadership.kpi.resolved")} value={formatNumber(k.resolved)} />
          <Figure label={t("leadership.kpi.firstResponse")} value={first.value} detail={first.detail} />
          <Figure label={t("leadership.kpi.resolution")} value={resolution.value} detail={resolution.detail} />
          <Figure
            label={t("leadership.kpi.reopen")}
            value={k.reopenRate.value === null ? "—" : formatPercent(k.reopenRate.value)}
            detail={
              k.reopenRate.value === null
                ? t("leadership.hints.notEnough", { count: k.reopenRate.resolutions, min: KPI_MIN_N })
                : t("leadership.hints.reopen", { reopened: k.reopenRate.reopened, resolutions: k.reopenRate.resolutions })
            }
          />
          <Figure
            label={t("leadership.kpi.satisfaction")}
            value={k.satisfaction.value === null ? "—" : formatPercent(k.satisfaction.value)}
            detail={
              k.satisfaction.value === null
                ? t("leadership.hints.notEnough", { count: k.satisfaction.answers, min: KPI_MIN_N })
                : t("leadership.hints.satisfaction", { confirmed: k.satisfaction.confirmed, answers: k.satisfaction.answers })
            }
          />
        </div>
      </section>
    </>
  );
}

/** Every institution of the city by name: a table from 640 px, a list on phones (the same numbers). */
function Institutions({ o }: { o: LeadershipOverview }) {
  const { t } = useTranslation();
  const median = useMedianText();
  return (
    <Card title={t("leadership.institutions.title")} takeaway={t("leadership.institutions.lead")}>
      {o.institutions.length === 0 ? (
        <p className="text-body-sm text-ink-700">{t("leadership.institutions.empty")}</p>
      ) : (
        <>
          <table className="hidden w-full text-left text-body-sm sm:table">
            <thead className="text-caption font-bold text-ink-600 uppercase">
              <tr className="border-b border-ink-100">
                <th scope="col" className="py-2 pr-3">
                  {t("leadership.institutions.name")}
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  {t("leadership.institutions.open")}
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  {t("leadership.institutions.overdue")}
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  {t("leadership.institutions.resolved")}
                </th>
                <th scope="col" className="py-2 pl-3 text-right">
                  {t("leadership.institutions.median")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {o.institutions.map((i) => {
                const m = median(i.medianResolutionHours);
                return (
                  <tr key={i.slug}>
                    <th scope="row" className="py-2.5 pr-3 font-semibold">
                      <Link to={`/institucije/${i.slug}`} className="rounded text-ink-900 underline-offset-2 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300">
                        {i.name}
                      </Link>
                    </th>
                    <td className="px-3 py-2.5 text-right font-bold text-ink-900 tabular">{formatNumber(i.open)}</td>
                    <td className={cn("px-3 py-2.5 text-right font-bold tabular", i.overdue > 0 ? "text-danger-fg" : "text-ink-900")}>{formatNumber(i.overdue)}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-ink-900 tabular">{formatNumber(i.resolved)}</td>
                    <td className="py-2.5 pl-3 text-right tabular">
                      {i.medianResolutionHours.value === null ? <span className="text-caption text-ink-600">{t("leadership.institutions.notEnough")}</span> : <span className="font-bold text-ink-900">{m.value}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ul className="divide-y divide-ink-100 sm:hidden">
            {o.institutions.map((i) => {
              const m = median(i.medianResolutionHours);
              return (
                <li key={i.slug} className="py-3">
                  <Link to={`/institucije/${i.slug}`} className="rounded font-bold text-ink-900 outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
                    {i.name}
                  </Link>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-caption">
                    <div className="flex justify-between gap-2">
                      <dt className="text-ink-600">{t("leadership.institutions.open")}</dt>
                      <dd className="font-bold text-ink-900 tabular">{formatNumber(i.open)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-ink-600">{t("leadership.institutions.overdue")}</dt>
                      <dd className={cn("font-bold tabular", i.overdue > 0 ? "text-danger-fg" : "text-ink-900")}>{formatNumber(i.overdue)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-ink-600">{t("leadership.institutions.resolved")}</dt>
                      <dd className="font-bold text-ink-900 tabular">{formatNumber(i.resolved)}</dd>
                    </div>
                    <div className="col-span-2 flex justify-between gap-2">
                      <dt className="text-ink-600">{t("leadership.institutions.median")}</dt>
                      {i.medianResolutionHours.value === null ? (
                        <dd className="font-semibold text-ink-600">{t("leadership.institutions.notEnough")}</dd>
                      ) : (
                        <dd className="font-bold text-ink-900 tabular">{m.value}</dd>
                      )}
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}

function Areas({ o, city }: { o: LeadershipOverview; city: string }) {
  const { t } = useTranslation();
  const max = Math.max(1, ...o.areas.map((a) => a.created));
  return (
    <Card
      title={t("leadership.areas.title")}
      takeaway={o.unit ? t("leadership.areas.leadUnit", { unit: o.unit.name }) : t("leadership.areas.leadCity")}
      action={
        <Button asChild variant="tertiary" size="sm" className="shrink-0">
          <Link to={`/${city}/mapa?prikaz=podrucja`}>
            <MapIcon aria-hidden="true" />
            {t("leadership.areas.map")}
          </Link>
        </Button>
      }
    >
      {o.areas.length === 0 ? (
        <p className="text-body-sm text-ink-700">{t("leadership.areas.empty")}</p>
      ) : (
        <ul className="space-y-3">
          {o.areas.map((a) => (
            <li key={a.unit?.id ?? "none"} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,14rem)_1fr_auto]">
              <span className="truncate text-body-sm font-semibold text-ink-800">{a.unit?.name ?? t(o.unit ? "leadership.areas.noneUnit" : "leadership.areas.noneCity")}</span>
              <span className="col-span-2 row-start-2 h-2.5 overflow-hidden rounded-full bg-ink-100 sm:col-span-1 sm:row-start-auto" aria-hidden="true">
                <span className="block h-full rounded-full bg-brand-500" style={{ width: `${a.created ? Math.max(3, (a.created / max) * 100) : 0}%` }} />
              </span>
              <span className="text-right text-caption text-ink-700 tabular">
                <strong className="text-body-sm text-ink-900">{formatNumber(a.created)}</strong> {t("leadership.areas.created")} · <strong className="text-body-sm text-ink-900">{formatNumber(a.open)}</strong>{" "}
                {t("leadership.areas.open")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Categories({ o }: { o: LeadershipOverview }) {
  const { t } = useTranslation();
  return (
    <Card title={t("leadership.categories.title")}>
      {o.categories.length === 0 ? (
        <p className="text-body-sm text-ink-700">{t("leadership.categories.empty")}</p>
      ) : (
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {o.categories.map((c) => (
            <li key={c.category.id} className="flex items-center gap-3 rounded-3xl bg-ink-50 p-3">
              <CategoryGlyph iconKey={c.category.iconKey} group={c.category.group} size="sm" />
              <span className="min-w-0 flex-1 truncate text-body-sm font-bold text-ink-900">{c.category.name}</span>
              <span className="text-body-sm font-bold text-ink-900 tabular">{formatNumber(c.created)}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function Initiatives({ o }: { o: LeadershipOverview }) {
  const { t } = useTranslation();
  return (
    <Card title={t("leadership.initiatives.title")}>
      {o.endorsedInitiatives.length === 0 ? (
        <p className="text-body-sm text-ink-700">{t("leadership.initiatives.empty")}</p>
      ) : (
        <ul className="space-y-2">
          {o.endorsedInitiatives.map((i) => (
            <li key={i.id}>
              <Link
                to={`/inicijative/${i.id}`}
                className="flex items-start gap-3 rounded-2xl bg-ink-50 p-3 transition-colors outline-none hover:bg-ink-100 focus-visible:ring-[3px] focus-visible:ring-brand-300"
              >
                <HandHeart className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-body-sm font-bold text-ink-900">{i.title}</span>
                  <span className="block text-caption text-ink-700">
                    {t(`initiatives.statuses.${i.status}`)} · {t("leadership.initiatives.endorsedBy", { institution: i.endorsedBy.name })}
                  </span>
                </span>
                <ArrowRight className="mt-0.5 size-4 shrink-0 text-ink-500" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function Component() {
  const { t } = useTranslation();
  const { isLeader, isSuperAdmin } = useSession();
  // Staff without leadership see the same overview as their „Uvid" tab.
  const title = t(isLeader || isSuperAdmin ? "leadership.title" : "leadership.insightTitle");
  const { city, cities } = useOverviewCity();
  const [params, setParams] = useSearchParams();
  const range: LeadershipRange = isRange(params.get("period")) ? (params.get("period") as LeadershipRange) : "30d";
  const unitParam = params.get("opcina");
  const unit = unitParam === "sve" ? "city" : unitParam;
  const overview = useLeadershipOverview(city, range, unit);
  const [trendTable, setTrendTable] = useState(false);
  const o = overview.data;
  const cityName = cities.find((c) => c.slug === city)?.name ?? "";
  const totals = (o?.trend.points ?? []).reduce((s, p) => ({ created: s.created + p.created, resolved: s.resolved + p.resolved }), { created: 0, resolved: 0 });

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    // A municipality belongs to one city.
    if (key === "grad") next.delete("opcina");
    setParams(next, { replace: true });
  };

  return (
    <div className="pb-6">
      <title>{`${title} · ${cityName} · MojGrad.ba`}</title>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="flex items-center gap-2 text-caption font-bold text-brand-700 uppercase">
            <Landmark className="size-4" aria-hidden="true" />
            {cityName || "…"}
          </p>
          <h1 className="mt-1 text-h1 text-ink-900">{title}</h1>
          <p className="mt-2 text-body text-ink-700">{t(isLeader || isSuperAdmin ? "leadership.lead" : "leadership.insightLead")}</p>
        </div>
      </div>

      {/* Filters: city (when there is more than one), municipality (when the city has them), period. */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {cities.length > 1 && (
          <label className="flex items-center gap-2 text-body-sm font-semibold text-ink-800">
            {t("leadership.filters.city")}
            <select value={city ?? ""} onChange={(e) => setParam("grad", e.target.value)} className="h-11 rounded-full border border-input bg-surface px-4 pr-9 text-body-sm font-semibold">
              {cities.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {o && o.units.length > 0 && (
          <label className="flex items-center gap-2 text-body-sm font-semibold text-ink-800">
            {t("leadership.filters.unit")}
            <select value={o.unit?.id ?? "sve"} onChange={(e) => setParam("opcina", e.target.value)} className="h-11 rounded-full border border-input bg-surface px-4 pr-9 text-body-sm font-semibold">
              <option value="sve">{t("leadership.filters.wholeCity")}</option>
              {o.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <Segmented
          label={t("analytics.rangeLabel")}
          value={range}
          options={LEADERSHIP_RANGES.map((r) => ({ value: r, label: t(`analytics.ranges.${r}`) }))}
          onChange={(r) => setParam("period", r === "30d" ? null : r)}
        />
      </div>

      {overview.isError ? (
        <ErrorState className="mt-10" error={overview.error} onRetry={() => void overview.refetch()} />
      ) : !o ? (
        <div className="mt-6 space-y-3" aria-busy="true">
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-32 rounded-[22px]" />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-32 rounded-[22px]" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-[28px]" />
        </div>
      ) : (
        <div aria-busy={overview.isFetching}>
          <Figures o={o} />
          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="min-w-0 space-y-6">
              <Card
                title={t("leadership.trendTitle")}
                takeaway={t("analytics.trendTakeaway", { created: formatNumber(totals.created), resolved: formatNumber(totals.resolved) })}
                action={<TableToggle table={trendTable} onToggle={() => setTrendTable((v) => !v)} />}
              >
                {o.kpis.created + o.kpis.resolved === 0 ? (
                  <EmptyState icon={BarChart3} title={t("leadership.categories.empty")} />
                ) : (
                  <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
                    <TrendChart
                      points={o.trend.points}
                      interval={o.trend.interval}
                      table={trendTable}
                      gradientId="lo-created"
                      label={t("analytics.trendTakeaway", { created: totals.created, resolved: totals.resolved })}
                    />
                  </Suspense>
                )}
              </Card>
              <Institutions o={o} />
              <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
                <Areas o={o} city={o.city.slug} />
                <Categories o={o} />
              </div>
            </div>
            <div className="min-w-0 space-y-6">
              <Initiatives o={o} />
              <Suspense fallback={<Skeleton className="h-48 rounded-[28px]" />}>
                <AirSummaryCard citySlug={o.city.slug} titleId="lo-air" />
              </Suspense>
              <Suspense fallback={<Skeleton className="h-48 rounded-[28px]" />}>
                <BoardSummaryCard citySlug={o.city.slug} titleId="lo-board" />
              </Suspense>
            </div>
          </div>
          <details className="surface-card group mt-6 p-5 sm:p-6">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-h3 text-ink-900 outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
              {t("leadership.methodology.title")}
              <ChevronDown className="size-5 text-ink-500 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <ul className="mt-4 space-y-2 text-body-sm text-ink-700">
              {(["scope", "overdue", "firstResponse", "resolution", "reopen", "satisfaction", "minN", "institutions"] as const).map((key) => (
                <li key={key} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
                  {t(`leadership.methodology.items.${key}`, { min: KPI_MIN_N })}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}
