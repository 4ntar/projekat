import { INITIATIVE_CATEGORIES, type InitiativeCategory, type InitiativeListScope } from "@mojgrad/shared";
import { HandHeart, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Segmented } from "@/components/patterns/Segmented";
import { Button } from "@/components/ui/button";
import { fieldControlClasses } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useCityDetail } from "@/features/cities/cities";
import { useSession } from "@/features/session/session";
import { cn } from "@/lib/utils";
import { InitiativeCard } from "./initiative-ui";
import { useInitiatives } from "./initiatives-api";
import "@/i18n/areas/initiatives";

const isCategory = (v: string | null): v is InitiativeCategory => !!v && (INITIATIVE_CATEGORIES as readonly string[]).includes(v);

export function Component() {
  const { t } = useTranslation();
  const { citySlug = "" } = useParams();
  const city = useCityDetail(citySlug);
  const { user, isInstitutionAccount } = useSession();
  const [params, setParams] = useSearchParams();
  const scope: InitiativeListScope = params.get("prikaz") === "zavrsene" ? "past" : "active";
  const rawCategory = params.get("vrsta");
  const category = isCategory(rawCategory) ? rawCategory : undefined;

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const list = useInitiatives({ city: citySlug, status: scope, ...(category ? { category } : {}) });
  const items = list.data?.pages.flatMap((p) => p.data) ?? [];
  const loc = city.data?.localizedNames.bs.loc ?? "";
  const title = t("initiatives.title", { city: loc });
  const startTo = user ? `/${citySlug}/inicijative/nova` : `/prijavi-se?next=${encodeURIComponent(`/${citySlug}/inicijative/nova`)}`;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      <title>{`${title} · MojGrad.ba`}</title>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-h1 text-ink-900">{title}</h1>
          <p className="mt-2 text-body-lg text-ink-700">{t("initiatives.lead")}</p>
        </div>
        {/* Wraps instead of overflowing: the guest label is long for 320 px. Citizens start initiatives (ADR 029). */}
        {!isInstitutionAccount && (
          <Button asChild className="h-auto min-h-12 shrink py-3 text-left whitespace-normal">
            <Link to={startTo}>
              <Plus aria-hidden="true" />
              {user ? t("initiatives.start") : t("initiatives.signInToStart")}
            </Link>
          </Button>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Segmented
          size="sm"
          label={t("initiatives.scopeLabel")}
          value={scope}
          options={(["active", "past"] as const).map((s) => ({ value: s, label: t(`initiatives.scope.${s}`) }))}
          onChange={(s) => setParam("prikaz", s === "past" ? "zavrsene" : null)}
        />
        <label className="sr-only" htmlFor="initiative-category">
          {t("initiatives.form.category")}
        </label>
        <select
          id="initiative-category"
          value={category ?? ""}
          onChange={(e) => setParam("vrsta", e.target.value || null)}
          className={cn(fieldControlClasses, "h-12 w-auto max-w-full rounded-full px-4 pr-10 text-body-sm font-semibold")}
        >
          <option value="">{t("initiatives.allCategories")}</option>
          {INITIATIVE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`initiatives.categories.${c}`)}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-6" aria-live="polite" aria-busy={list.isFetching}>
        {list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.isPending ? (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <Skeleton className="aspect-[4/5] rounded-[28px]" />
              </li>
            ))}
          </ul>
        ) : items.length === 0 ? (
          <EmptyState
            icon={HandHeart}
            title={category ? t("initiatives.emptyFiltered") : scope === "past" ? t("initiatives.emptyPast") : t("initiatives.empty")}
            {...(!category && scope === "active" ? { description: t("initiatives.emptyText") } : {})}
            action={
              category ? (
                <Button variant="secondary" onClick={() => setParam("vrsta", null)}>
                  {t("initiatives.clear")}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((i, n) => (
                <li key={i.id} className="animate-pop" style={{ animationDelay: `${Math.min(n % 20, 8) * 30}ms` }}>
                  <InitiativeCard initiative={i} className="h-full" />
                </li>
              ))}
            </ul>
            {list.hasNextPage && (
              <div className="mt-8 flex justify-center">
                <Button variant="secondary" size="lg" loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
                  {t("initiatives.loadMore")}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
