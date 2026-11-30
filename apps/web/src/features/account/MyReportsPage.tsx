import type { ReportCard } from "@mojgrad/shared";
import { useInfiniteQuery } from "@tanstack/react-query";
import { FilePlus2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { ReportFeedCard } from "@/components/patterns/ReportCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/client";

type Page = { data: (ReportCard & { contentState?: string; hiddenReason?: string | null })[]; meta: { nextCursor: string | null; hasMore: boolean } };

/** The signed-in user's own reports, including hidden ones with the moderator's reason. */
export function Component() {
  const { t } = useTranslation();
  const q = useInfiniteQuery({
    queryKey: ["me", "reports"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => api<Page>("/users/me/reports", { signal, query: { cursor: pageParam } }),
    getNextPageParam: (last) => (last.meta.hasMore ? (last.meta.nextCursor ?? undefined) : undefined),
  });
  const items = q.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-12 sm:px-6 lg:pt-2">
      <title>{`${t("myReports.title")} · MojGrad.ba`}</title>
      <h1 className="text-h1 text-ink-900">{t("myReports.title")}</h1>
      <p className="mt-2 text-body-lg text-ink-700">{t("myReports.lead")}</p>
      <div className="mt-6">
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        ) : q.isPending ? (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <li key={i}>
                <Skeleton className="aspect-[4/5] rounded-[28px]" />
              </li>
            ))}
          </ul>
        ) : items.length === 0 ? (
          <EmptyState
            icon={FilePlus2}
            title={t("myReports.empty")}
            description={t("myReports.emptyText")}
            action={
              <Button asChild>
                <Link to="/prijavi">{t("actions.reportProblem")}</Link>
              </Button>
            }
          />
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((r) => (
                <li key={r.id} className="space-y-2">
                  <ReportFeedCard report={r} className="h-full" />
                  {r.contentState === "HIDDEN" && (
                    <p className="rounded-2xl bg-warning-tint px-4 py-2 text-caption font-semibold text-warning-fg">
                      {t("report.hidden", { reason: r.hiddenReason ?? "" })}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            {q.hasNextPage && (
              <div className="mt-8 flex justify-center">
                <Button variant="secondary" loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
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
