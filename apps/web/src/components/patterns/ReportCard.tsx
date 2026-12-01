import type { ReportCard as ReportCardData } from "@mojgrad/shared";
import { cn } from "@/lib/utils";
import { Bookmark, BookmarkCheck, Images, MapPin, MessageCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { formatRelative } from "@/lib/format";
import { CategoryGlyph } from "./CategoryGlyph";
import { MediaPlaceholder } from "./MediaPlaceholder";
import { StatusPill } from "./StatusPill";
import { SupportCapsule, type VoteValue } from "./SupportCapsule";

export const reportHref = (r: Pick<ReportCardData, "number">) => `/prijave/${r.number}`;

/** `priority` for the one image likely to be the page's LCP element: loads eagerly at high priority. */
function ReportImage({ report, sizes, className, priority = false }: { report: ReportCardData; sizes: string; className?: string; priority?: boolean }) {
  const img = report.coverImage;
  if (!img) return <MediaPlaceholder iconKey={report.category.iconKey} group={report.category.group} className={className} />;
  const srcSet = (["400", "800", "1600"] as const)
    .filter((w) => img.urls[w])
    .map((w) => `${img.urls[w]} ${w}w`)
    .join(", ");
  return (
    <img
      src={img.urls["800"] ?? img.urls["400"] ?? img.urls["1600"]}
      srcSet={srcSet}
      sizes={sizes}
      alt={img.alt}
      width={img.width}
      height={img.height}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      style={{ backgroundImage: `url(${img.placeholder})`, backgroundSize: "cover" }}
      className={cn("size-full object-cover", className)}
    />
  );
}

function AddressLine({ report, className }: { report: ReportCardData; className?: string }) {
  const parts = [report.location.addressText, report.location.adminUnit?.name].filter(Boolean);
  if (!parts.length) return null;
  return (
    <p className={cn("flex min-w-0 items-center gap-1 text-body-sm text-muted-foreground", className)}>
      <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">{parts.join(" · ")}</span>
    </p>
  );
}

interface FeedCardProps {
  report: ReportCardData;
  onVote?: (next: VoteValue) => void;
  onToggleSave?: () => void;
  voteDisabledReason?: string;
  now?: Date;
  className?: string;
  /** First card above the fold: its photo is fetched eagerly at high priority. */
  priority?: boolean;
}

/** Photo-forward card for feeds and grids. The whole card is one link; inner controls sit above it. */
export function ReportFeedCard({ report, onVote, onToggleSave, voteDisabledReason, now, className, priority = false }: FeedCardProps) {
  const { t } = useTranslation();
  return (
    <article
      className={cn(
        "surface-card group relative flex flex-col overflow-hidden rounded-[28px] p-2 transition-[box-shadow,transform] duration-200",
        "hover:-translate-y-0.5 hover:shadow-md focus-within:shadow-md",
        className,
      )}
    >
      {/* Photos get 4:3; a report without one gets a short category banner instead of a big empty box. */}
      <div className={cn("relative overflow-hidden rounded-[22px] bg-ink-100", report.coverImage ? "aspect-[4/3]" : "aspect-[5/2]")}>
        <ReportImage
          report={report}
          priority={priority}
          sizes="(min-width: 1280px) 400px, (min-width: 640px) 50vw, 100vw"
          className="transition-transform duration-500 ease-out group-hover:scale-[1.02]"
        />
        <StatusPill status={report.status} tone="overlay" size="sm" className="absolute top-3 left-3" />
        {report.imageCount > 1 && (
          <span className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-ink-950/75 px-2 py-0.5 text-caption font-medium text-white">
            <Images className="size-3.5" aria-hidden="true" />
            {report.imageCount}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 px-3 pt-3 pb-2">
        <div className="flex items-center gap-2 text-caption text-muted-foreground">
          <CategoryGlyph iconKey={report.category.iconKey} group={report.category.group} size="xs" />
          <span className="truncate font-medium text-foreground/80">{report.category.name}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={report.createdAt} className="shrink-0">
            {formatRelative(report.createdAt, now)}
          </time>
        </div>
        <h3 className="line-clamp-2 text-title text-foreground">
          <Link to={reportHref(report)} className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline">
            {report.title}
          </Link>
        </h3>
        <AddressLine report={report} />
      </div>
      <footer className="flex items-center gap-1 px-2 pt-1 pb-1">
        <SupportCapsule
          size="sm"
          up={report.support.up}
          down={report.support.down}
          myVote={report.myVote}
          {...(onVote ? { onVote } : {})}
          {...(voteDisabledReason ? { disabledReason: voteDisabledReason } : {})}
        />
        <span className="ml-2 inline-flex items-center gap-1 text-body-sm text-muted-foreground">
          <MessageCircle className="size-4" aria-hidden="true" />
          <span className="tabular">{report.commentCount}</span>
          <span className="sr-only">{t("counts.comments", { count: report.commentCount })}</span>
        </span>
        {onToggleSave && report.isSaved !== null && (
          <button
            type="button"
            onClick={onToggleSave}
            aria-pressed={report.isSaved}
            className="relative z-10 ml-auto inline-flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-ink-100 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-brand-300"
            aria-label={report.isSaved ? t("actions.saved") : t("actions.save")}
          >
            {report.isSaved ? (
              <BookmarkCheck className="size-[18px] text-primary" aria-hidden="true" />
            ) : (
              <Bookmark className="size-[18px]" aria-hidden="true" />
            )}
          </button>
        )}
      </footer>
    </article>
  );
}

interface RowCardProps {
  report: ReportCardData;
  selected?: boolean;
  onSelect?: () => void;
  now?: Date;
  className?: string;
  /** When true, the row is a link to the report. Otherwise a button that selects it (map list). */
  asLink?: boolean;
}

/** Compact row for map lists and dense lists. A selected state shows a left accent bar. */
export function ReportRowCard({ report, selected = false, onSelect, now, className, asLink = true }: RowCardProps) {
  const content = (
    <>
      <div className="relative size-[72px] shrink-0 overflow-hidden rounded-2xl bg-ink-100">
        <ReportImage report={report} sizes="72px" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-body-sm font-semibold text-foreground">{report.title}</p>
        <p className="mt-0.5 flex items-center gap-1.5 truncate text-caption text-muted-foreground">
          <span className="truncate">{report.category.name}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={report.createdAt} className="shrink-0">
            {formatRelative(report.createdAt, now)}
          </time>
        </p>
        <div className="mt-1.5 flex items-center gap-2">
          <StatusPill status={report.status} size="sm" />
          <span className="text-caption font-semibold text-muted-foreground tabular">
            {report.support.net > 0 ? `+${report.support.net}` : report.support.net}
          </span>
        </div>
      </div>
    </>
  );
  const classes = cn(
    "relative flex w-full gap-3 rounded-lg p-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
    "before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-primary before:opacity-0 before:transition-opacity",
    selected ? "bg-brand-50 before:opacity-100" : "hover:bg-ink-100",
    className,
  );
  if (asLink) {
    return (
      <Link to={reportHref(report)} className={classes} aria-current={selected || undefined}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onSelect} className={classes} aria-pressed={selected}>
      {content}
    </button>
  );
}

/** Positive-impact card with before/after thumbnails on a warm surface (spec §13 "Uspješno riješeni problemi"). */
export function ReportResolvedCard({
  report,
  after,
  daysToResolve,
  className,
}: {
  report: ReportCardData;
  after?: ReportCardData["coverImage"];
  daysToResolve: number | null;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <article className={cn("surface-card group relative flex flex-col overflow-hidden rounded-[28px] bg-surface-warm p-2", className)}>
      <div className="grid grid-cols-2 gap-1.5 overflow-hidden rounded-[22px]">
        <figure className="relative aspect-square overflow-hidden bg-ink-100">
          <ReportImage report={report} sizes="200px" />
          <figcaption className="absolute bottom-2 left-2 rounded-full bg-ink-950/75 px-2 py-0.5 text-caption font-medium text-white">
            Prije
          </figcaption>
        </figure>
        <figure className="relative aspect-square overflow-hidden bg-ink-100">
          {after ? (
            <img src={after.urls["400"] ?? after.urls["800"]} alt={after.alt} className="size-full object-cover" loading="lazy" />
          ) : (
            <MediaPlaceholder iconKey={report.category.iconKey} group={report.category.group} showLabel={false} />
          )}
          <figcaption className="absolute bottom-2 left-2 rounded-full bg-status-resolved px-2 py-0.5 text-caption font-medium text-white">
            Poslije
          </figcaption>
        </figure>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-3 pt-3 pb-2">
        <h3 className="line-clamp-2 text-title">
          <Link to={reportHref(report)} className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline">
            {report.title}
          </Link>
        </h3>
        <p className="text-body-sm text-muted-foreground">
          {daysToResolve !== null ? (
            <>
              {t("status.RESOLVED")} za <strong className="font-semibold text-foreground">{t("counts.days", { count: daysToResolve })}</strong>
            </>
          ) : (
            t("status.RESOLVED")
          )}
          {report.assignment && <> · {report.assignment.institution.name}</>}
        </p>
      </div>
    </article>
  );
}
