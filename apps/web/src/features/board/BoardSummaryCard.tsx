// „Obavještenja na snazi" as a dashboard card (Phase 14.5: the command centre and the city overview): up to three
// announcements in force now, one line each, with a link to the board. Loaded lazily by its callers.
import { ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { AnnouncementTypeIcon, ValidityRange } from "@/features/news/news-ui";
import { useBoard } from "./board-api";
import "@/i18n/areas/board";

const SHOWN = 3;

export function BoardSummaryCard({ citySlug, titleId = "board-summary-title" }: { citySlug: string; titleId?: string }) {
  const { t } = useTranslation();
  const board = useBoard(citySlug);
  const active = board.data?.groups.active ?? [];
  return (
    <section aria-labelledby={titleId} className="surface-card p-5 sm:p-6">
      <h2 id={titleId} className="text-h3 text-ink-900">
        {t("board.homeTitle")}
      </h2>
      {board.isError ? (
        <ErrorState compact className="mt-4" error={board.error} onRetry={() => void board.refetch()} />
      ) : !board.data ? (
        <div className="mt-4 space-y-2" aria-busy="true">
          <Skeleton className="h-14 rounded-2xl" />
          <Skeleton className="h-14 rounded-2xl" />
        </div>
      ) : active.length === 0 ? (
        <p className="mt-3 text-body-sm text-ink-700">{t("board.noneActive")}</p>
      ) : (
        <ul className="mt-2 divide-y divide-ink-100">
          {active.slice(0, SHOWN).map((a) => (
            <li key={a.id} className="flex items-start gap-3 py-3">
              <AnnouncementTypeIcon type={a.type} />
              <div className="min-w-0 flex-1">
                <p className="text-body-sm font-bold text-ink-900">
                  <span className="sr-only">{t(`news.types.${a.type}`)}: </span>
                  {a.title}
                </p>
                <p className="mt-0.5 text-caption text-ink-600">
                  {a.institution.name}
                  {(a.validFrom || a.validUntil) && (
                    <>
                      {" · "}
                      <ValidityRange from={a.validFrom} until={a.validUntil} />
                    </>
                  )}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {active.length > SHOWN && <p className="mt-1 text-caption text-ink-600">{t("board.summaryMore", { count: active.length - SHOWN })}</p>}
      <Link
        to={`/${citySlug}/oglasna-ploca`}
        className="-ml-3 mt-2 inline-flex h-11 w-fit items-center gap-1 rounded-full px-3 text-body-sm font-bold text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
      >
        {t("board.homeLink")}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}
