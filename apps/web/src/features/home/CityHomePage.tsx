import { Building2, ChevronDown, Plus } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { SimulationBadge } from "@/components/brand/SimulationBadge";
import { AnimatedCount } from "@/components/patterns/AnimatedCount";
import { CategoryGlyph } from "@/components/patterns/CategoryGlyph";
import { ErrorState } from "@/components/patterns/ErrorState";
import { WithSlot } from "@/components/patterns/WithSlot";
import { Skeleton } from "@/components/ui/skeleton";
import { storeCity } from "@/features/cities/city-preference";
import { useCategories, useCityDetail } from "@/features/cities/cities";
import { usePlatformMeta } from "@/features/meta/meta";
import { useSession } from "@/features/session/session";
import { NotFoundPage } from "@/features/system/SystemPages";
import { HomeReportSections } from "./HomeReportSections";
import { isApiError } from "@/lib/api/client";
import { SLOT } from "@/lib/slot";
import { InstallCard } from "@/pwa/InstallUi";
import { cn } from "@/lib/utils";

const PREVIEW_CATEGORIES = 8;

// Below the first screen and empty until its list loads, so it stays out of the home route's bundle
// (entry + home is over its budget, docs/PERFORMANCE.md §1).
const HomeInitiatives = lazy(() => import("@/features/initiatives/HomeInitiatives").then((m) => ({ default: m.HomeInitiatives })));
// Likewise „Zrak danas", and only while the feature is on (a WAQI token on the server).
const HomeBoardStrip = lazy(() => import("@/features/board/HomeBoardStrip").then((m) => ({ default: m.HomeBoardStrip })));
const HomeAirQuality = lazy(() => import("@/features/air-quality/HomeAirQuality").then((m) => ({ default: m.HomeAirQuality })));

function greetingKey(hour: number) {
  if (hour < 11) return "home.greetingMorning";
  if (hour < 18) return "home.greetingDay";
  return "home.greetingEvening";
}

export function Component() {
  const { t } = useTranslation();
  const { citySlug } = useParams();
  const { user, isInstitutionAccount } = useSession();
  const city = useCityDetail(citySlug);
  const categories = useCategories();
  const { airQuality } = usePlatformMeta();
  const [allCategories, setAllCategories] = useState(false);

  useEffect(() => {
    if (city.data) storeCity(city.data.slug);
  }, [city.data]);

  if (city.isError && isApiError(city.error) && city.error.status === 404) return <NotFoundPage />;
  if (city.isError) return <ErrorState className="mt-10" error={city.error} onRetry={() => void city.refetch()} />;

  const c = city.data;
  const loc = c?.localizedNames.bs.loc ?? "";
  const firstName = user?.displayName.split(" ")[0];
  const cats = categories.data ?? [];
  const shownCats = allCategories ? cats : cats.slice(0, PREVIEW_CATEGORIES);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      {c && <title>{`${c.name} · MojGrad.ba`}</title>}
      <header>
        <p className="text-body font-semibold text-ink-600">
          {t(greetingKey(new Date().getHours()))}
          {firstName ? `, ${firstName}` : ""}
        </p>
        {/* Reserve two heading lines on phones (one from sm up): the title wraps there, and a one-line
            skeleton made everything below jump by a line (0.42 layout shift in Lighthouse). */}
        <div className="mt-1 min-h-[2lh] text-h1 sm:min-h-[1lh]">
          {c ? (
            <h1 className="text-ink-900">
              <WithSlot text={t("home.title", { city: SLOT })} slot={<span className="text-gradient">{loc}</span>} />
            </h1>
          ) : (
            <Skeleton className="h-[1lh] w-72 max-w-full rounded-xl" />
          )}
        </div>
      </header>

      <div className={cn("mt-6 grid grid-cols-1 gap-4", !isInstitutionAccount && "lg:grid-cols-[1.2fr_1fr]")}>
        <section aria-labelledby="kpi-active" className="surface-card relative overflow-hidden p-6 sm:p-7">
          <p id="kpi-active" className="text-overline text-ink-600 uppercase">
            {t("home.activeLabel")}
          </p>
          <div className="mt-2 text-kpi text-ink-900">
            {c ? (
              <p>
                <AnimatedCount value={c.activeReports} />
              </p>
            ) : (
              <Skeleton className="h-[1lh] w-24 rounded-xl" />
            )}
          </div>
          <p className="mt-2 max-w-xs text-body-sm text-ink-700">{c && c.activeReports === 0 ? t("home.emptyActive") : t("home.activeHint")}</p>
        </section>

        {/* Citizens report; an institution's account reads the public app (ADR 029). */}
        {!isInstitutionAccount && (
        <Link
          data-key-action
          to="/prijavi"
          className="group relative flex flex-col justify-between overflow-hidden rounded-[28px] bg-[image:var(--gradient-cta)] p-6 text-white shadow-glow transition-transform duration-200 outline-none hover:-translate-y-0.5 focus-visible:ring-[3px] focus-visible:ring-brand-300 focus-visible:ring-offset-2 active:scale-[0.99] sm:p-7"
        >
          <span
            className="pointer-events-none absolute inset-0 opacity-50"
            style={{ background: "radial-gradient(circle at 85% 20%, rgb(69 227 255 / 0.55), transparent 45%)" }}
            aria-hidden="true"
          />
          <span className="relative max-w-[16rem]">
            <span className="block text-h3 text-white">{t("home.reportCta")}</span>
            <span className="mt-2 block text-body-sm text-white/90">{t("home.reportCtaText")}</span>
          </span>
          <span className="relative mt-6 inline-flex h-12 w-fit items-center gap-2 rounded-full bg-white px-5 text-body font-bold text-brand-700 shadow-[0_4px_0_0_rgb(255_255_255/0.35)] transition-transform group-active:translate-y-[3px]">
            <Plus className="size-5" strokeWidth={2.75} aria-hidden="true" />
            {t("actions.reportProblem")}
          </span>
        </Link>
        )}
      </div>

      {/* Started from the URL slug, not after the city loads: the latest-reports skeleton then holds its
          space from the first paint. Announcements (unknown height until loaded) come after it, below the
          first screen on phones, so their arrival never pushes visible content (CLS). */}
      {citySlug && <HomeReportSections citySlug={citySlug} afterLatest={
            <Suspense fallback={null}>
              <HomeBoardStrip citySlug={citySlug} />
            </Suspense>
          } />}
      {citySlug && airQuality && (
        <Suspense fallback={null}>
          <HomeAirQuality citySlug={citySlug} />
        </Suspense>
      )}
      {citySlug && (
        <Suspense fallback={null}>
          <HomeInitiatives citySlug={citySlug} />
        </Suspense>
      )}

      {!isInstitutionAccount && (
      <section aria-labelledby="cats-title" className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <h2 id="cats-title" className="text-h2 text-ink-900">
            {t("home.categoriesTitle")}
          </h2>
          {cats.length > PREVIEW_CATEGORIES && (
            <button
              type="button"
              onClick={() => setAllCategories((v) => !v)}
              aria-expanded={allCategories}
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-body-sm font-bold whitespace-nowrap text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
            >
              {allCategories ? t("home.fewerCategories") : t("home.allCategories")}
              <ChevronDown className={cn("size-4 transition-transform", allCategories && "rotate-180")} aria-hidden="true" />
            </button>
          )}
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {categories.isPending
            ? Array.from({ length: PREVIEW_CATEGORIES }, (_, i) => (
                <li key={i}>
                  <Skeleton className="h-[68px] rounded-3xl" />
                </li>
              ))
            : shownCats.map((cat) => (
                <li key={cat.slug}>
                  <Link
                    to={`/prijavi?kategorija=${cat.slug}`}
                    className="surface-card flex h-full items-center gap-3 rounded-3xl p-3.5 transition-[transform,box-shadow] duration-200 outline-none hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-brand-300 active:scale-[0.98]"
                  >
                    <CategoryGlyph iconKey={cat.iconKey} group={cat.group} size="md" />
                    <span className="min-w-0 text-body-sm leading-tight font-bold text-ink-900">{cat.name}</span>
                  </Link>
                </li>
              ))}
        </ul>
      </section>
      )}

      {c && c.institutions.length > 0 && (
        <section aria-labelledby="inst-title" className="mt-10">
          <h2 id="inst-title" className="text-h2 text-ink-900">
            {t("home.institutionsTitle", { city: loc })}
          </h2>
          <p className="mt-1.5 max-w-2xl text-body text-ink-700">{t("home.institutionsText")}</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {c.institutions.map((inst) => (
              <li key={inst.slug}>
                <Link
                  to={`/institucije/${inst.slug}`}
                  className="surface-card flex items-center gap-3.5 rounded-3xl p-4 transition-[transform,box-shadow] duration-200 outline-none hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-brand-300"
                >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-ink-100 text-ink-700">
                  <Building2 className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body-sm leading-snug font-bold text-ink-900">{inst.name}</span>
                  <span className="mt-0.5 block text-caption text-ink-600">{t(`home.institutionTypes.${inst.type}`)}</span>
                </span>
                {inst.verification === "SIMULATED" && <SimulationBadge />}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <InstallCard />

      <section aria-labelledby="how-title" className="surface-card mt-10 overflow-hidden p-6 sm:p-7">
        <h2 id="how-title" className="text-h3 text-ink-900">
          {t("home.howTitle")}
        </h2>
        <ol className="mt-5 grid gap-4 sm:grid-cols-3">
          {(["one", "two", "three"] as const).map((k, i) => (
            <li key={k} className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-[image:var(--gradient-cta)] text-body font-extrabold text-white shadow-glow">
                {i + 1}
              </span>
              <span className="text-body-sm font-bold text-ink-800">{t(`home.howSteps.${k}`)}</span>
            </li>
          ))}
        </ol>
        <Link
          to="/o-platformi"
          className="mt-5 inline-flex rounded-sm text-body-sm font-bold text-brand-700 underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300"
        >
          {t("home.howLink")}
        </Link>
      </section>
    </div>
  );
}
