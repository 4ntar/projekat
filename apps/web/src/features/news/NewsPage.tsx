import type { NewsSource } from "@mojgrad/shared";
import { useQuery } from "@tanstack/react-query";
import { Database, Info, Map as MapIcon, Newspaper, Search, Wind } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Segmented } from "@/components/patterns/Segmented";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCityDetail } from "@/features/cities/cities";
import { api } from "@/lib/api/client";
import { formatRelative } from "@/lib/format";
import { newsKeys, safeHref, useNewsFeed, type NewsFeedType } from "./news-api";
import { AnnouncementCard, ArticleCard } from "./news-ui";
import "@/i18n/areas/sources";

const TYPES: readonly NewsFeedType[] = ["all", "official", "news"];
const isFeedType = (v: string | null): v is NewsFeedType => (TYPES as readonly (string | null)[]).includes(v);

/** `/:citySlug/vijesti`: official announcements and (demo) news, newest first. Filter lives in the URL. */
export function Component() {
  const { t } = useTranslation();
  const { citySlug = "" } = useParams();
  const city = useCityDetail(citySlug);
  const [params, setParams] = useSearchParams();
  const raw = params.get("vrsta");
  const type: NewsFeedType = isFeedType(raw) ? raw : "all";
  const feed = useNewsFeed(citySlug, type);
  const [now] = useState(() => Date.now());
  const items = feed.data?.pages.flatMap((p) => p.data) ?? [];
  const title = t("news.title", { city: city.data?.localizedNames.bs.gen ?? "" });
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      <title>{`${title} · MojGrad.ba`}</title>
      {city.data ? <h1 className="text-h1 text-ink-900">{title}</h1> : <Skeleton className="h-10 w-64 rounded-xl" />}
      <p className="mt-2 text-body-lg text-ink-700">{t("news.lead")}</p>
      <p className="mt-3 flex gap-2 text-body-sm text-ink-600">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
        <span>
          {t("news.demoNote")}{" "}
          <Link to="/izvori-podataka" className="rounded-sm font-bold text-brand-700 underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300">
            {t("news.sourcesLink")}
          </Link>
        </span>
      </p>
      <Segmented
        className="mt-5"
        label={t("news.filter")}
        value={type}
        options={TYPES.map((k) => ({ value: k, label: t(`news.filters.${k}`) }))}
        onChange={(k) => setParams(k === "all" ? {} : { vrsta: k }, { replace: true })}
      />
      <div className="mt-6 space-y-3">
        {feed.isError ? (
          <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />
        ) : feed.isPending ? (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-36 rounded-[28px]" />)
        ) : items.length === 0 ? (
          <EmptyState icon={Newspaper} title={t("news.empty")} />
        ) : (
          items.map((it) => (it.kind === "official" ? <AnnouncementCard key={it.announcement.id} a={it.announcement} now={now} /> : <ArticleCard key={it.article.id} item={it} />))
        )}
        {feed.hasNextPage && (
          <div className="flex justify-center pt-3">
            <Button variant="secondary" loading={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>
              {t("feed.loadMore")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function SourceBlock({ icon: Icon, title, children }: { icon: typeof MapIcon; title: string; children: ReactNode }) {
  return (
    <section className="surface-card p-6">
      <h2 className="flex items-center gap-2 text-h3 text-ink-900">
        <Icon className="size-5 text-brand-600" aria-hidden="true" />
        {title}
      </h2>
      {children}
    </section>
  );
}

/** `/izvori-podataka`: where each kind of data comes from, with attribution and the live list of news sources. */
export function DataSourcesComponent() {
  const { t } = useTranslation();
  const sources = useQuery({
    queryKey: newsKeys.sources,
    queryFn: ({ signal }) => api<{ data: NewsSource[] }>("/news/sources", { signal }).then((r) => r.data),
  });
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      <title>{`${t("sources.title")} · MojGrad.ba`}</title>
      <h1 className="text-h1 text-ink-900">{t("sources.title")}</h1>
      <p className="text-body-lg text-ink-700">{t("sources.lead")}</p>
      <SourceBlock icon={MapIcon} title={t("sources.map.title")}>
        <p className="mt-2 text-body text-ink-700">{t("sources.map.body")}</p>
      </SourceBlock>
      <SourceBlock icon={Search} title={t("sources.geo.title")}>
        <p className="mt-2 text-body text-ink-700">{t("sources.geo.body")}</p>
      </SourceBlock>
      <SourceBlock icon={Database} title={t("sources.data.title")}>
        <p className="mt-2 text-body text-ink-700">{t("sources.data.body")}</p>
      </SourceBlock>
      <SourceBlock icon={Wind} title={t("sources.air.title")}>
        <p className="mt-2 text-body text-ink-700">{t("sources.air.body")}</p>
      </SourceBlock>
      <SourceBlock icon={Newspaper} title={t("sources.news.title")}>
        <p className="mt-2 text-body text-ink-700">{t("sources.news.body")}</p>
        <h3 className="mt-5 text-body-sm font-bold text-ink-900">{t("sources.news.list")}</h3>
        {sources.isError ? (
          <ErrorState compact className="mt-3" error={sources.error} onRetry={() => void sources.refetch()} />
        ) : sources.isPending ? (
          <Skeleton className="mt-3 h-16 rounded-2xl" />
        ) : sources.data.length === 0 ? (
          <p className="mt-3 text-body-sm text-ink-600">{t("sources.news.empty")}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {sources.data.map((s) => (
              <li key={s.id} className="rounded-2xl bg-ink-50 px-4 py-3">
                <span className="block text-body-sm font-bold text-ink-900">
                  {safeHref(s.homepageUrl) ? (
                    <a href={safeHref(s.homepageUrl)!} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      {s.name}
                    </a>
                  ) : (
                    s.name
                  )}
                </span>
                <span className="block text-caption text-ink-600">
                  {s.isDemo ? t("sources.news.demo") : t(`sources.news.permission.${s.permissionStatus}`)} · {s.isActive ? t("sources.news.active") : t("sources.news.inactive")}
                  {/* Only a real feed has a meaningful "last fetched" time; demo items are written by the seed. */}
                  {s.lastSuccessAt && !s.isDemo ? ` · ${t("sources.news.updated", { time: formatRelative(s.lastSuccessAt) })}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SourceBlock>
    </div>
  );
}
