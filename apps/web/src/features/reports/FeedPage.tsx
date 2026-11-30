import type { ReportSort, ReportStatus } from "@mojgrad/shared";
import { CircleCheckBig, Inbox, Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams, useSearchParams } from "react-router";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { ReportFeedCard } from "@/components/patterns/ReportCard";
import { Button } from "@/components/ui/button";
import { fieldControlClasses } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useCategories, useCityDetail } from "@/features/cities/cities";
import { cn } from "@/lib/utils";
import { useReportFeed } from "./reports-api";

const STATUS_GROUPS: Record<string, ReportStatus[]> = {
  open: ["SUBMITTED", "UNDER_REVIEW", "VERIFIED", "REOPENED"],
  progress: ["PLANNED", "IN_PROGRESS"],
  resolved: ["RESOLVED"],
};
const SORTS: ReportSort[] = ["newest", "most_supported", "nearby"];

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return v;
}

export function Component({ mode = "all" }: { mode?: "all" | "resolved" }) {
  const { t } = useTranslation();
  const { citySlug = "" } = useParams();
  const city = useCityDetail(citySlug);
  const categories = useCategories();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const q = useDebounced(query.trim(), 300);
  const [near, setNear] = useState<{ lat: number; lng: number } | null>(null);
  const [geoDenied, setGeoDenied] = useState(false);

  const resolved = mode === "resolved";
  const statusKey = resolved ? "resolved" : (params.get("status") ?? "");
  const categorySlug = params.get("kategorija") ?? "";
  const sortParam = (params.get("sort") as ReportSort | null) ?? (resolved ? "recently_resolved" : "newest");
  const sort: ReportSort = sortParam === "nearby" && !near ? "newest" : sortParam;

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const current = params.get("q") ?? "";
    if (q !== current && (q.length >= 2 || q.length === 0)) setParam("q", q || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync debounced input into the URL only
  }, [q]);

  useEffect(() => {
    if (sortParam !== "nearby" || near) return;
    navigator.geolocation?.getCurrentPosition(
      (p) => setNear({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => {
        setGeoDenied(true);
        setParam("sort", null);
      },
      { timeout: 10_000, maximumAge: 60_000 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the user picks "nearby"
  }, [sortParam, near]);

  const feed = useReportFeed({
    city: citySlug,
    status: statusKey ? STATUS_GROUPS[statusKey] : undefined,
    category: categorySlug ? [categorySlug] : undefined,
    q: q.length >= 2 ? q : undefined,
    sort,
    near: sort === "nearby" ? near : null,
  });

  const items = feed.data?.pages.flatMap((p) => p.data) ?? [];
  const loc = city.data?.localizedNames.bs.loc ?? "";
  const filtered = !!(statusKey && !resolved) || !!categorySlug || q.length >= 2;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      <title>{`${resolved ? t("feed.resolvedTitle", { city: loc }) : t("feed.title", { city: loc })} · MojGrad.ba`}</title>
      <h1 className="text-h1 text-ink-900">{resolved ? t("feed.resolvedTitle", { city: loc }) : t("feed.title", { city: loc })}</h1>
      <p className="mt-2 max-w-2xl text-body-lg text-ink-700">{resolved ? t("feed.resolvedLead") : t("feed.lead")}</p>

      <div className="mt-6 space-y-3">
        <div className="relative max-w-xl">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-500" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("feed.search")}
            aria-label={t("feed.search")}
            className="glass h-13 w-full rounded-full pr-4 pl-12 text-body font-medium shadow-sm outline-none placeholder:text-ink-500 focus-visible:ring-4 focus-visible:ring-brand-500/20"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!resolved && (
            <div role="radiogroup" aria-label={t("feed.allStatuses")} className="glass flex rounded-full p-1 shadow-xs">
              {(["", "open", "progress", "resolved"] as const).map((k) => (
                <button
                  key={k || "all"}
                  type="button"
                  role="radio"
                  aria-checked={statusKey === k}
                  onClick={() => setParam("status", k || null)}
                  className={cn(
                    "h-10 rounded-full px-4 text-body-sm font-bold transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300",
                    statusKey === k ? "bg-ink-900 text-white shadow-sm" : "text-ink-700 hover:text-ink-900",
                  )}
                >
                  {k ? t(`feed.statusGroups.${k}`) : t("feed.allStatuses")}
                </button>
              ))}
            </div>
          )}
          <label className="sr-only" htmlFor="feed-category">
            {t("feed.allCategories")}
          </label>
          <select
            id="feed-category"
            value={categorySlug}
            onChange={(e) => setParam("kategorija", e.target.value || null)}
            className={cn(fieldControlClasses, "h-12 w-auto max-w-full rounded-full px-4 pr-10 text-body-sm font-semibold")}
          >
            <option value="">{t("feed.allCategories")}</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
          {!resolved && (
            <div className="ml-auto flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-ink-500" aria-hidden="true" />
              <label className="sr-only" htmlFor="feed-sort">
                {t("feed.sort.newest")}
              </label>
              <select
                id="feed-sort"
                value={sortParam}
                onChange={(e) => setParam("sort", e.target.value === "newest" ? null : e.target.value)}
                className={cn(fieldControlClasses, "h-12 w-auto rounded-full px-4 pr-10 text-body-sm font-semibold")}
              >
                {SORTS.map((s) => (
                  <option key={s} value={s}>
                    {t(`feed.sort.${s}`)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        {geoDenied && <p className="text-body-sm font-semibold text-ink-600">{t("feed.nearbyDenied")}</p>}
      </div>

      <div className="mt-6" aria-live="polite" aria-busy={feed.isFetching}>
        {feed.isError ? (
          <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />
        ) : feed.isPending ? (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <Skeleton className="aspect-[4/5] rounded-[28px]" />
              </li>
            ))}
          </ul>
        ) : items.length === 0 ? (
          <EmptyState
            icon={resolved ? CircleCheckBig : Inbox}
            title={filtered ? t("feed.empty") : t("feed.emptyCity")}
            action={
              filtered ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setParams(new URLSearchParams(), { replace: true });
                  }}
                >
                  {t("feed.clear")}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((r, i) => (
                <li key={r.id} className="animate-pop" style={{ animationDelay: `${Math.min(i % 20, 8) * 30}ms` }}>
                  <ReportFeedCard report={r} className="h-full" />
                </li>
              ))}
            </ul>
            {feed.hasNextPage && (
              <div className="mt-8 flex justify-center">
                <Button variant="secondary" size="lg" loading={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>
                  {t("feed.loadMore")}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function ResolvedComponent() {
  return <Component mode="resolved" />;
}
