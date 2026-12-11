import { ArrowRight, HandHeart } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { InitiativeCard } from "./initiative-ui";
import { useInitiatives } from "./initiatives-api";
import "@/i18n/areas/initiatives";

/**
 * City home: up to three active initiatives. On phones this section is the way to the initiatives page
 * (the bottom nav has no room for it), so a city without active initiatives gets a short empty state with
 * the link instead of nothing. Loading and errors render nothing: secondary content below the first screen.
 */
export function HomeInitiatives({ citySlug }: { citySlug: string }) {
  const { t } = useTranslation();
  const list = useInitiatives({ city: citySlug, status: "active", limit: 3 });
  if (!list.isSuccess) return null;
  const items = list.data.pages[0]?.data ?? [];
  const all = `/${citySlug}/inicijative`;
  return (
    <section aria-labelledby="initiatives-title" className="mt-10">
      <div className="flex items-end justify-between gap-4">
        <h2 id="initiatives-title" className="text-h2 text-ink-900">
          {t("initiatives.home.title")}
        </h2>
        {items.length > 0 && (
          <Link
            to={all}
            className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-body-sm font-bold whitespace-nowrap text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
          >
            {t("actions.seeAll")}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        )}
      </div>
      {items.length > 0 ? (
        <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((i) => (
            <li key={i.id}>
              <InitiativeCard initiative={i} className="h-full" />
            </li>
          ))}
        </ul>
      ) : (
        <div className="surface-card mt-4 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
              <HandHeart className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-body font-bold text-ink-900">{t("initiatives.empty")}</p>
              <p className="mt-1 text-body-sm text-ink-700">{t("initiatives.emptyText")}</p>
            </div>
          </div>
          <Button asChild variant="secondary" className="shrink-0">
            <Link to={all}>{t("initiatives.home.open")}</Link>
          </Button>
        </div>
      )}
    </section>
  );
}
