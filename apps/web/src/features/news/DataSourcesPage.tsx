import type { NewsSource } from "@mojgrad/shared";
import { useQuery } from "@tanstack/react-query";
import { Database, Map as MapIcon, Newspaper, Search, Wind } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/client";
import { formatRelative } from "@/lib/format";
import { newsKeys, safeHref } from "./news-api";
import "@/i18n/areas/sources";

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
export function Component() {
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
