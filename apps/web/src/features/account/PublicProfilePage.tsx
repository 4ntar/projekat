import { CircleCheckBig, FileText, HandHeart, Lock, MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar } from "@/layouts/TopBars";
import { isApiError } from "@/lib/api/client";
import { formatDate, formatNumber } from "@/lib/format";
import { usePublicProfile } from "./account-api";
import { RecognitionsSection } from "./Recognitions";

export function Component() {
  const { t } = useTranslation();
  const { userId } = useParams();
  const profile = usePublicProfile(userId);

  if (profile.isError) {
    if (isApiError(profile.error) && profile.error.status === 404) {
      return <EmptyState className="mt-16" icon={Lock} title={t("publicProfile.notFound")} description={t("publicProfile.notFoundText")} />;
    }
    return <ErrorState className="mt-16" error={profile.error} onRetry={() => void profile.refetch()} />;
  }
  const p = profile.data;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-12 sm:px-6 lg:pt-2">
      {p && <title>{`${p.displayName} · MojGrad.ba`}</title>}
      <section className="surface-card relative overflow-hidden p-6 text-center sm:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[image:var(--gradient-brand)] opacity-25" aria-hidden="true" />
        {p ? (
          <>
            <Avatar name={p.displayName} className="relative mx-auto size-24 text-[2.25rem] ring-4" />
            <h1 className="relative mt-4 text-h2 text-ink-900">{p.displayName}</h1>
            <p className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-body-sm text-ink-600">
              {p.primaryCity && (
                <Link to={`/${p.primaryCity.slug}`} className="inline-flex items-center gap-1 font-semibold text-ink-800 hover:underline">
                  <MapPin className="size-4 text-brand-600" aria-hidden="true" />
                  {p.primaryCity.name}
                </Link>
              )}
              <span>{t("publicProfile.joined", { date: formatDate(p.joinedAt) })}</span>
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-3 text-left sm:grid-cols-3">
              <div className="rounded-3xl bg-brand-50 p-4">
                <dt className="flex items-center gap-1.5 text-caption font-bold text-brand-700">
                  <FileText className="size-4" aria-hidden="true" /> {t("publicProfile.reports")}
                </dt>
                <dd className="mt-1 text-kpi text-ink-900">{formatNumber(p.stats.reportsCount)}</dd>
              </div>
              <div className="rounded-3xl bg-success-tint p-4">
                <dt className="flex items-center gap-1.5 text-caption font-bold text-success-fg">
                  <CircleCheckBig className="size-4" aria-hidden="true" /> {t("publicProfile.resolved")}
                </dt>
                <dd className="mt-1 text-kpi text-ink-900">{formatNumber(p.stats.resolvedReportsCount)}</dd>
              </div>
              <div className="col-span-2 rounded-3xl bg-iris-50 p-4 sm:col-span-1">
                <dt className="flex items-center gap-1.5 text-caption font-bold text-iris-800">
                  <HandHeart className="size-4" aria-hidden="true" /> {t("publicProfile.supportedInitiatives")}
                </dt>
                <dd className="mt-1 text-kpi text-ink-900">{formatNumber(p.stats.supportedInitiativesCount)}</dd>
              </div>
            </dl>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <Skeleton className="size-24 rounded-full" />
            <Skeleton className="h-7 w-48 rounded-xl" />
          </div>
        )}
      </section>
      <RecognitionsSection perspective="public" recognitions={p?.recognitions} />
    </div>
  );
}
