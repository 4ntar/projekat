import { ANNOUNCEMENT_TYPES, type Announcement, type AnnouncementType } from "@mojgrad/shared";
import { ChevronDown, Info, Megaphone, Newspaper } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Segmented } from "@/components/patterns/Segmented";
import { Button } from "@/components/ui/button";
import { fieldControlClasses } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useCityDetail } from "@/features/cities/cities";
import { useNewsFeed } from "@/features/news/news-api";
import { AnnouncementCard, ArticleCard } from "@/features/news/news-ui";
import { cn } from "@/lib/utils";
import { useBoard } from "./board-api";
import "@/i18n/areas/board";

type View = "board" | "news";
const VIEWS: readonly View[] = ["board", "news"];
const isType = (v: string | null): v is AnnouncementType => (ANNOUNCEMENT_TYPES as readonly (string | null)[]).includes(v);
const selectClass = cn(fieldControlClasses, "h-12 w-auto max-w-full min-w-0 rounded-full px-4 pr-10 text-body-sm font-semibold");

/**
 * `/:citySlug/oglasna-ploca`: the institutions' official announcements grouped by validity (in force, upcoming,
 * without dates, archive), and the labelled demo news in their own tab. The view and the filters live in the URL.
 */
export function Component() {
  const { t } = useTranslation();
  const { citySlug = "" } = useParams();
  const city = useCityDetail(citySlug);
  const [params, setParams] = useSearchParams();
  const view: View = params.get("prikaz") === "vijesti" ? "news" : "board";
  const rawType = params.get("vrsta");
  const type = isType(rawType) ? rawType : undefined;
  const institution = params.get("institucija") || undefined;

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const title = t("board.title", { city: city.data?.localizedNames.bs.gen ?? "" });

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      <title>{`${title} · MojGrad.ba`}</title>
      {city.data ? <h1 className="text-h1 text-ink-900">{title}</h1> : <Skeleton className="h-10 w-64 rounded-xl" />}
      <p className="mt-2 text-body-lg text-ink-700">{t("board.lead")}</p>
      <Segmented
        className="mt-5"
        label={t("board.viewLabel")}
        value={view}
        options={VIEWS.map((v) => ({ value: v, label: t(`board.views.${v}`) }))}
        // The filters belong to the announcements; the news tab starts without them.
        onChange={(v) => setParams(v === "news" ? { prikaz: "vijesti" } : {}, { replace: true })}
      />
      {view === "board" ? (
        <BoardView citySlug={citySlug} type={type} institution={institution} setParam={setParam} onReset={() => setParams({}, { replace: true })} />
      ) : (
        <NewsView citySlug={citySlug} />
      )}
    </div>
  );
}

function BoardView({
  citySlug,
  type,
  institution,
  setParam,
  onReset,
}: {
  citySlug: string;
  type: AnnouncementType | undefined;
  institution: string | undefined;
  setParam: (key: string, value: string | null) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const board = useBoard(citySlug, { type, institution });
  const typeId = useId();
  const institutionId = useId();
  const institutions = board.data?.institutions ?? [];
  // A slug from an old link that no longer has anything on the board still shows as chosen.
  const unknownInstitution = institution && board.data && !institutions.some((i) => i.slug === institution) ? institution : null;

  return (
    <>
      <div className="mt-4 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor={typeId}>
          {t("board.filters.type")}
        </label>
        <select id={typeId} value={type ?? ""} onChange={(e) => setParam("vrsta", e.target.value || null)} className={selectClass}>
          <option value="">{t("board.filters.allTypes")}</option>
          {ANNOUNCEMENT_TYPES.map((k) => (
            <option key={k} value={k}>
              {t(`news.types.${k}`)}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor={institutionId}>
          {t("board.filters.institution")}
        </label>
        <select id={institutionId} value={institution ?? ""} onChange={(e) => setParam("institucija", e.target.value || null)} className={selectClass}>
          <option value="">{t("board.filters.allInstitutions")}</option>
          {institutions.map((i) => (
            <option key={i.slug} value={i.slug}>
              {i.name}
            </option>
          ))}
          {unknownInstitution && <option value={unknownInstitution}>{unknownInstitution}</option>}
        </select>
      </div>

      {board.isError ? (
        <ErrorState className="mt-8" error={board.error} onRetry={() => void board.refetch()} />
      ) : board.isPending ? (
        <BoardSkeleton />
      ) : (
        <div aria-busy={board.isPlaceholderData || undefined} className={cn("transition-opacity", board.isPlaceholderData && "opacity-60")}>
          {Object.values(board.data.groups).every((g) => g.length === 0) ? (
            type || institution ? (
              <EmptyState
                className="mt-6"
                icon={Megaphone}
                title={t("board.emptyFiltered")}
                action={
                  <Button variant="secondary" onClick={onReset}>
                    {t("board.filters.reset")}
                  </Button>
                }
              />
            ) : (
              <EmptyState className="mt-6" icon={Megaphone} title={t("board.empty")} description={t("board.emptyText")} />
            )
          ) : (
            <>
              <GroupSection group="active" items={board.data.groups.active} now={Date.parse(board.data.now)} />
              {board.data.groups.upcoming.length > 0 && <GroupSection group="upcoming" items={board.data.groups.upcoming} now={Date.parse(board.data.now)} />}
              {board.data.groups.undated.length > 0 && <GroupSection group="undated" items={board.data.groups.undated} now={Date.parse(board.data.now)} />}
              {board.data.groups.archive.length > 0 && <ArchiveSection items={board.data.groups.archive} now={Date.parse(board.data.now)} days={board.data.archiveDays} />}
            </>
          )}
        </div>
      )}
    </>
  );
}

/** The count is for sighted readers; screen readers hear it from the list ("list, 3 items"). */
function GroupHeading({ id, title, count }: { id: string; title: string; count: number }) {
  return (
    <div className="flex items-center gap-2">
      <h2 id={id} className="text-h2 text-ink-900">
        {title}
      </h2>
      <span aria-hidden="true" className="rounded-full bg-ink-100 px-2.5 py-0.5 text-caption font-bold text-ink-700 tabular-nums">
        {count}
      </span>
    </div>
  );
}

function AnnouncementList({ id, items, now, hidden }: { id?: string; items: Announcement[]; now: number; hidden?: boolean }) {
  return (
    <ul id={id} hidden={hidden} className="mt-4 space-y-3">
      {items.map((a) => (
        <li key={a.id}>
          <AnnouncementCard a={a} now={now} />
        </li>
      ))}
    </ul>
  );
}

function GroupSection({ group, items, now }: { group: "active" | "upcoming" | "undated"; items: Announcement[]; now: number }) {
  const { t } = useTranslation();
  const id = `board-${group}`;
  return (
    <section aria-labelledby={id} className="mt-8">
      <GroupHeading id={id} title={t(`board.groups.${group}`)} count={items.length} />
      <p className="mt-1 text-body-sm text-ink-600">{t(`board.hints.${group}`)}</p>
      {items.length === 0 ? <p className="surface-card mt-4 p-5 text-body-sm text-ink-600">{t("board.noneActive")}</p> : <AnnouncementList items={items} now={now} />}
    </section>
  );
}

/** Ended announcements: collapsed, so what still matters comes first. */
function ArchiveSection({ items, now, days }: { items: Announcement[]; now: number; days: number }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="board-archive" className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <GroupHeading id="board-archive" title={t("board.groups.archive")} count={items.length} />
        <Button variant="secondary" aria-expanded={open} aria-controls="board-archive-list" onClick={() => setOpen((o) => !o)}>
          <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
          {open ? t("board.hideArchive") : t("board.showArchive", { n: items.length })}
        </Button>
      </div>
      <p className="mt-1 text-body-sm text-ink-600">{t("board.hints.archive", { days })}</p>
      <AnnouncementList id="board-archive-list" items={items} now={now} hidden={!open} />
    </section>
  );
}

function BoardSkeleton() {
  return (
    <div className="mt-8 space-y-3" aria-hidden="true">
      <Skeleton className="h-8 w-48 rounded-xl" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-36 rounded-[28px]" />
      ))}
    </div>
  );
}

/** The labelled demo news (external feeds are off: ARCHITECTURE §16, Q4 and Q20). */
function NewsView({ citySlug }: { citySlug: string }) {
  const { t } = useTranslation();
  const feed = useNewsFeed(citySlug, "news");
  const items = (feed.data?.pages.flatMap((p) => p.data) ?? []).flatMap((it) => (it.kind === "news" ? [it] : []));
  return (
    <>
      <p className="mt-4 flex gap-2 text-body-sm text-ink-600">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
        <span>
          {t("news.demoNote")}{" "}
          <Link to="/izvori-podataka" className="rounded-sm font-bold text-brand-700 underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300">
            {t("news.sourcesLink")}
          </Link>
        </span>
      </p>
      <div className="mt-6 space-y-3">
        {feed.isError ? (
          <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />
        ) : feed.isPending ? (
          Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-32 rounded-[28px]" />)
        ) : items.length === 0 ? (
          <EmptyState icon={Newspaper} title={t("news.empty")} />
        ) : (
          items.map((it) => <ArticleCard key={it.article.id} item={it} />)
        )}
        {feed.hasNextPage && (
          <div className="flex justify-center pt-3">
            <Button variant="secondary" loading={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>
              {t("feed.loadMore")}
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
