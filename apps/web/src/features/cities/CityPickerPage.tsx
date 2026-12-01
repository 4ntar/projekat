import { normalizeForSearch } from "@mojgrad/shared";
import { Check, MapPin, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { storeCity, useCurrentCitySlug } from "./city-preference";
import { useCities } from "./cities";

export function Component() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const current = useCurrentCitySlug();
  const cities = useCities();
  const [query, setQuery] = useState("");
  const q = normalizeForSearch(useDeferredValue(query));
  const list = (cities.data ?? []).filter((c) => !q || normalizeForSearch(c.name).includes(q));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-6 pb-10 sm:px-6 lg:pt-4">
      <title>{`${t("cityPicker.title")} · MojGrad.ba`}</title>
      <h1 className="text-h1 text-ink-900">{t("cityPicker.title")}</h1>
      <p className="mt-2 max-w-2xl text-body-lg text-ink-700">{t("cityPicker.subtitle")}</p>
      <div className="relative mt-6 max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-4 z-10 size-5 -translate-y-1/2 text-ink-500" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t("cityPicker.search")}
          placeholder={t("cityPicker.search")}
          className="glass h-13 w-full rounded-full pr-4 pl-12 text-body font-medium shadow-sm outline-none placeholder:text-ink-500 focus-visible:ring-4 focus-visible:ring-brand-500/20"
        />
      </div>

      {cities.isError ? (
        <ErrorState className="mt-8" error={cities.error} onRetry={() => void cities.refetch()} />
      ) : (
        <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cities.isPending
            ? Array.from({ length: 6 }, (_, i) => (
                <li key={i}>
                  <Skeleton className="h-36 rounded-[28px]" />
                </li>
              ))
            : list.map((c, i) => {
                const selected = c.slug === current;
                return (
                  <li key={c.slug} className="animate-pop" style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}>
                    <button
                      type="button"
                      onClick={() => {
                        storeCity(c.slug);
                        void navigate(`/${c.slug}`);
                      }}
                      aria-current={selected ? "true" : undefined}
                      className={cn(
                        "surface-card group flex h-full w-full flex-col p-5 text-left transition-[transform,box-shadow] duration-200 outline-none",
                        "hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-brand-300 active:scale-[0.99]",
                        selected && "ring-2 ring-brand-500",
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[image:var(--gradient-brand)] text-body font-extrabold tracking-wide text-white shadow-sm">
                          {c.code}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-h3 text-ink-900">{c.name}</span>
                          <span className="block text-caption font-semibold text-ink-600">
                            {c.kind === "DISTRICT" ? t("cityPicker.district") : t("cityPicker.city")}
                          </span>
                        </span>
                        {selected && (
                          <span className="flex size-8 items-center justify-center rounded-full bg-brand-600 text-white" title={t("cityPicker.current")}>
                            <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                            <span className="sr-only">{t("cityPicker.current")}</span>
                          </span>
                        )}
                      </span>
                      <span className="mt-3 line-clamp-2 text-body-sm text-ink-700">{c.description}</span>
                      <span className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-ink-100 px-3 py-1 text-caption font-bold text-ink-700">
                        <MapPin className="size-3.5 text-brand-600" aria-hidden="true" />
                        {c.activeReports > 0 ? t("cityPicker.activeReports", { count: c.activeReports }) : t("cityPicker.noReports")}
                      </span>
                    </button>
                  </li>
                );
              })}
        </ul>
      )}
      {!cities.isPending && !cities.isError && list.length === 0 && <p className="mt-8 text-body text-ink-600">{t("cityPicker.empty")}</p>}
    </div>
  );
}
