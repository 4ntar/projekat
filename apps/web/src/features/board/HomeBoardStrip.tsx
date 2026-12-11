import { ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { AnnouncementCard } from "@/features/news/news-ui";
import { useBoard } from "./board-api";
import "@/i18n/areas/board";

/**
 * City home: up to three announcements in force now, with a link to the board. It stays hidden while loading,
 * on an error and when nothing is in force: the home page does not depend on it, and the board shows those states.
 */
export function HomeBoardStrip({ citySlug }: { citySlug: string }) {
  const { t } = useTranslation();
  const board = useBoard(citySlug);
  const items = board.data?.groups.active.slice(0, 3) ?? [];
  if (!board.data || items.length === 0) return null;
  const now = Date.parse(board.data.now);
  return (
    <section aria-labelledby="board-strip-title" className="mt-10">
      <div className="flex items-end justify-between gap-4">
        <h2 id="board-strip-title" className="text-h2 text-ink-900">
          {t("board.homeTitle")}
        </h2>
        <Link
          to={`/${citySlug}/oglasna-ploca`}
          className="inline-flex h-11 shrink-0 items-center gap-1 rounded-full px-3 text-body-sm font-bold whitespace-nowrap text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
        >
          {t("board.homeLink")}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <ul className="-mx-4 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none] sm:-mx-6 sm:px-6">
        {items.map((a) => (
          <li key={a.id} className="w-[85%] shrink-0 snap-start sm:w-[360px]">
            <AnnouncementCard a={a} now={now} compact className="h-full" />
          </li>
        ))}
      </ul>
    </section>
  );
}
