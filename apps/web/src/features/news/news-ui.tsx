import type { Announcement, AnnouncementType, NewsItem } from "@mojgrad/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, Construction, Droplets, Info, MapPin, Users, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { DemoBadge, SimulationBadge } from "@/components/brand/SimulationBadge";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/client";
import { formatDateTime, formatDateTimeRange, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { announcementPhase, newsKeys, safeHref, useNewsFeed, type AnnouncementPhase } from "./news-api";

const TYPE_META: Record<AnnouncementType, { icon: LucideIcon; tone: string }> = {
  ROAD_CLOSURE: { icon: Construction, tone: "bg-coral-100 text-coral-700" },
  UTILITY_OUTAGE: { icon: Droplets, tone: "bg-aqua-100 text-aqua-700" },
  PLANNED_WORKS: { icon: CalendarDays, tone: "bg-amber-100 text-amber-700" },
  COMMUNITY_EVENT: { icon: Users, tone: "bg-green-100 text-green-700" },
  GENERAL: { icon: Info, tone: "bg-iris-100 text-iris-700" },
};

const PHASE_TONE: Record<AnnouncementPhase, string> = {
  active: "bg-danger-tint text-danger-fg",
  upcoming: "bg-warning-tint text-warning-fg",
  ended: "bg-ink-100 text-ink-600",
};

export function PhasePill({ phase }: { phase: AnnouncementPhase }) {
  const { t } = useTranslation();
  return <span className={cn("rounded-full px-2 py-0.5 text-caption font-bold normal-case", PHASE_TONE[phase])}>{t(`news.phase.${phase}`)}</span>;
}

export function AnnouncementTypeIcon({ type, className }: { type: AnnouncementType; className?: string }) {
  const meta = TYPE_META[type];
  const Icon = meta.icon;
  return (
    <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-2xl", meta.tone, className)}>
      <Icon className="size-5" aria-hidden="true" />
    </span>
  );
}

export function ValidityRange({ from, until }: { from: string | null; until: string | null }) {
  const { t } = useTranslation();
  if (from && until) return <>{formatDateTimeRange(from, until)}</>;
  if (from) return <>{t("news.fromOnly", { time: formatDateTime(from) })}</>;
  if (until) return <>{t("news.untilOnly", { time: formatDateTime(until) })}</>;
  return null;
}

/** Official announcement: who, what, where, when. The text is the institution's own content. */
export function AnnouncementCard({ a, now, compact = false, className }: { a: Announcement; now: number; compact?: boolean; className?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const phase = announcementPhase(a, now);
  const long = a.body.length > 220;
  return (
    // `relative` keeps the sr-only labels inside the card, so they cannot widen a horizontal scroller.
    // Ended items are marked by the "Završeno" pill and a muted icon; fading the text would break contrast.
    <article className={cn("surface-card relative p-5", className)}>
      <div className="flex items-start gap-3">
        <AnnouncementTypeIcon type={a.type} className={phase === "ended" ? "opacity-50 grayscale" : undefined} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption font-bold text-ink-600 uppercase">
            {t(`news.types.${a.type}`)}
            {phase && <PhasePill phase={phase} />}
          </p>
          <h3 className="mt-1 text-title text-ink-900">{a.title}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-600">
            <Link to={`/institucije/${a.institution.slug}`} className="rounded-sm font-semibold text-ink-800 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300">
              {a.institution.name}
            </Link>
            {a.institution.verification === "SIMULATED" ? <SimulationBadge /> : a.isDemo ? <DemoBadge /> : null}
          </p>
        </div>
      </div>
      {!compact && (
        <>
          <p className={cn("mt-3 text-body whitespace-pre-line text-ink-800", long && !open && "line-clamp-3")}>{a.body}</p>
          {long && (
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className="mt-1 rounded-sm text-body-sm font-bold text-brand-700 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300"
            >
              {open ? t("actions.collapse") : t("actions.showMore")}
            </button>
          )}
        </>
      )}
      {(a.affectedArea || a.validFrom || a.validUntil) && (
        <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-ink-700">
          {a.affectedArea && (
            <div className="flex items-center gap-1.5">
              <dt>
                <MapPin className="size-4 text-brand-600" aria-hidden="true" />
                <span className="sr-only">{t("news.area")}</span>
              </dt>
              <dd>{a.affectedArea}</dd>
            </div>
          )}
          {(a.validFrom || a.validUntil) && (
            <div className="flex items-center gap-1.5">
              <dt>
                <CalendarDays className="size-4 text-brand-600" aria-hidden="true" />
                <span className="sr-only">{t("news.when")}</span>
              </dt>
              <dd>
                <ValidityRange from={a.validFrom} until={a.validUntil} />
              </dd>
            </div>
          )}
        </dl>
      )}
    </article>
  );
}

/** Demo (or permitted external) article: headline, excerpt only when allowed, source attribution. */
export function ArticleCard({ item }: { item: Extract<NewsItem, { kind: "news" }> }) {
  const { t } = useTranslation();
  const a = item.article;
  const href = safeHref(a.url);
  return (
    <article className="surface-card p-5">
      <p className="flex flex-wrap items-center gap-2 text-caption font-semibold text-ink-600">
        {a.isDemo && <DemoBadge />}
        <span>{a.source.name}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={item.publishedAt} title={formatDateTime(item.publishedAt)}>
          {formatRelative(item.publishedAt)}
        </time>
      </p>
      <h3 className="mt-2 text-title text-ink-900">
        {href ? (
          <a href={href} target="_blank" rel="nofollow ugc noopener noreferrer" className="rounded-sm outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300">
            {a.title}
          </a>
        ) : (
          a.title
        )}
      </h3>
      {a.excerpt && <p className="mt-1.5 text-body text-ink-700">{a.excerpt}</p>}
      {href && <p className="mt-2 text-caption text-ink-600">{t("news.readAtSource")}</p>}
    </article>
  );
}

/** City home: current and upcoming official announcements. Hidden when there are none. */
export function HomeAnnouncementsStrip({ citySlug }: { citySlug: string }) {
  const { t } = useTranslation();
  const feed = useNewsFeed(citySlug, "official", 10);
  const [now] = useState(() => Date.now());
  const items = (feed.data?.pages[0]?.data ?? [])
    .flatMap((it) => (it.kind === "official" ? [it.announcement] : []))
    .filter((a) => announcementPhase(a, now) !== "ended")
    .slice(0, 4);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="ann-title" className="mt-10">
      <div className="flex items-end justify-between gap-4">
        <h2 id="ann-title" className="text-h2 text-ink-900">
          {t("home.announcementsTitle")}
        </h2>
        <Link
          to={`/${citySlug}/vijesti`}
          className="inline-flex h-11 shrink-0 items-center gap-1 rounded-full px-3 text-body-sm font-bold whitespace-nowrap text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
        >
          {t("actions.seeAll")}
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

/** Institution profile: its published announcements. */
export function InstitutionAnnouncements({ slug }: { slug: string }) {
  const { t } = useTranslation();
  const q = useQuery({
    queryKey: newsKeys.institution(slug),
    queryFn: ({ signal }) => api<{ data: Announcement[] }>(`/institutions/${encodeURIComponent(slug)}/announcements`, { signal }).then((r) => r.data),
  });
  const [now] = useState(() => Date.now());
  return (
    <section aria-labelledby="inst-ann-title" className="mt-8">
      <h2 id="inst-ann-title" className="text-h2 text-ink-900">
        {t("institutions.announcements")}
      </h2>
      <div className="mt-4 space-y-3">
        {q.isError ? (
          <ErrorState compact error={q.error} onRetry={() => void q.refetch()} />
        ) : q.isPending ? (
          <Skeleton className="h-32 rounded-[28px]" />
        ) : q.data.length === 0 ? (
          <p className="surface-card p-5 text-body-sm text-ink-600">{t("institutions.noAnnouncements")}</p>
        ) : (
          q.data.map((a) => <AnnouncementCard key={a.id} a={a} now={now} />)
        )}
      </div>
    </section>
  );
}
