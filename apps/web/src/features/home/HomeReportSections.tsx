import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ReportFeedCard, ReportRowCard } from "@/components/patterns/ReportCard";
import { Skeleton } from "@/components/ui/skeleton";
import { useReportFeed } from "@/features/reports/reports-api";

function Section({ id, title, link, linkLabel, children }: { id: string; title: string; link: string; linkLabel: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <div className="flex items-end justify-between gap-4">
        <h2 id={id} className="text-h2 text-ink-900">
          {title}
        </h2>
        <Link
          to={link}
          className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-body-sm font-bold whitespace-nowrap text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
        >
          {linkLabel}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Latest, most-supported open, and recently resolved reports. Sections with no data stay hidden. */
export function HomeReportSections({ citySlug, afterLatest }: { citySlug: string; afterLatest?: ReactNode }) {
  const { t } = useTranslation();
  const latest = useReportFeed({ city: citySlug, sort: "newest", limit: 8 });
  const priorities = useReportFeed({
    city: citySlug,
    sort: "most_supported",
    status: ["SUBMITTED", "UNDER_REVIEW", "VERIFIED", "PLANNED", "IN_PROGRESS", "REOPENED"],
    limit: 5,
  });
  const resolved = useReportFeed({ city: citySlug, sort: "recently_resolved", status: ["RESOLVED"], limit: 4 });

  const latestItems = latest.data?.pages[0]?.data ?? [];
  const priorityItems = priorities.data?.pages[0]?.data ?? [];
  const resolvedItems = resolved.data?.pages[0]?.data ?? [];

  return (
    <>
      {(latest.isPending || latestItems.length > 0) && (
        <Section id="latest-title" title={t("homeFeed.latest")} link={`/${citySlug}/prijave`} linkLabel={t("actions.seeAll")}>
          <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none] sm:-mx-6 sm:px-6">
            {latest.isPending
              ? Array.from({ length: 3 }, (_, i) => (
                  <li key={i} className="w-[78%] shrink-0 snap-start sm:w-[320px]">
                    <Skeleton className="aspect-[4/5] rounded-[28px]" />
                  </li>
                ))
              : latestItems.map((r) => (
                  <li key={r.id} className="w-[78%] shrink-0 snap-start sm:w-[320px]">
                    <ReportFeedCard report={r} className="h-full" />
                  </li>
                ))}
          </ul>
        </Section>
      )}
      {afterLatest}
      {priorityItems.length > 0 && (
        <Section id="priorities-title" title={t("homeFeed.priorities")} link={`/${citySlug}/prijave?sort=most_supported&status=open`} linkLabel={t("actions.seeAll")}>
          <ol className="surface-card divide-y divide-ink-100 overflow-hidden p-1.5">
            {priorityItems.map((r) => (
              <li key={r.id}>
                <ReportRowCard report={r} />
              </li>
            ))}
          </ol>
        </Section>
      )}
      {resolvedItems.length > 0 && (
        <Section id="resolved-title" title={t("homeFeed.resolved")} link={`/${citySlug}/rijeseno`} linkLabel={t("actions.seeAll")}>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {resolvedItems.map((r) => (
              <li key={r.id}>
                <ReportFeedCard report={r} className="h-full" />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
