import type { ReportDetail, StatusHistoryEntry } from "@mojgrad/shared";
import { nextExpectedStatus } from "@mojgrad/shared";
import type { TFunction } from "i18next";
import { Bell, BellRing, Bookmark, BookmarkCheck, Briefcase, Building2, CalendarClock, ChevronLeft, ChevronRight, Copy, FlaskConical, MapPin, Share2, Trash2, Users } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "@/lib/toast";
import { SimulationBadge } from "@/components/brand/SimulationBadge";
import { CategoryGlyph } from "@/components/patterns/CategoryGlyph";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { MediaPlaceholder } from "@/components/patterns/MediaPlaceholder";
import { StatusPill } from "@/components/patterns/StatusPill";
import { SupportCapsule } from "@/components/patterns/SupportCapsule";
import { Timeline, type TimelineEntry } from "@/components/patterns/Timeline";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlatformMeta } from "@/features/meta/meta";
import { isApiError } from "@/lib/api/client";
import { formatDate, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSession } from "@/features/session/session";
import { FlagDialog } from "@/features/moderation/FlagDialog";
import { Comments } from "./Comments";
import { useToggleFollow, useToggleSave, useVote } from "./engagement-api";
import { ResolutionFeedback } from "./ResolutionFeedback";
import { useDeleteReport, useReport } from "./reports-api";

const MiniMap = lazy(() => import("@/components/map/MiniMap").then((m) => ({ default: m.MiniMap })));

function authorName(r: ReportDetail, t: TFunction) {
  if (r.author.kind === "user") return r.author.displayName;
  return r.author.kind === "anonymous" ? t("report.anonymous") : t("report.formerUser");
}

function toTimeline(history: StatusHistoryEntry[], t: TFunction): TimelineEntry[] {
  return history.map((h) => ({
    id: h.id,
    status: h.toStatus,
    at: h.createdAt,
    actor:
      h.actor.kind === "institution"
        ? [h.actor.institution.name, h.actor.officerName].filter(Boolean).join(" · ")
        : h.actor.kind === "citizen"
          ? t("report.actor.citizen")
          : t("report.actor.system"),
    reason: h.reason,
    official: h.actor.kind === "institution",
    evidence: h.evidence.map((e) => ({ id: e.id, src: e.urls["400"] ?? e.urls["800"] ?? "", alt: e.alt })),
  }));
}

function Gallery({ report }: { report: ReportDetail }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  const images = report.images.filter((i) => i.kind === "EVIDENCE");
  if (images.length === 0) {
    // No photo: a slim category banner, so the title and description are not pushed below the fold.
    return <MediaPlaceholder iconKey={report.category.iconKey} group={report.category.group} className="aspect-[5/2] h-auto w-full rounded-[28px] sm:aspect-[3/1]" />;
  }
  const [first, ...rest] = images;
  const current = open !== null ? images[open] : null;
  return (
    <>
      <div className={cn("grid gap-2", rest.length ? "grid-cols-[2fr_1fr]" : "grid-cols-1")}>
        {[first, ...rest.slice(0, 2)].map((img, i) =>
          img ? (
            <button
              key={img.id}
              type="button"
              onClick={() => setOpen(i)}
              aria-label={t("report.openPhoto", { n: i + 1, total: images.length })}
              className={cn(
                "group relative overflow-hidden rounded-[24px] bg-ink-100 outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300",
                i === 0 ? "row-span-2 aspect-[4/3]" : "aspect-[4/3]",
              )}
            >
              <img
                src={img.urls["800"] ?? img.urls["400"]}
                srcSet={(["400", "800", "1600"] as const)
                  .filter((w) => img.urls[w])
                  .map((w) => `${img.urls[w]} ${w}w`)
                  .join(", ")}
                sizes={i === 0 ? "(min-width: 1024px) 560px, 66vw" : "(min-width: 1024px) 280px, 33vw"}
                // The first photo is the detail page's likely LCP element; the rest can wait.
                loading={i === 0 ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : "auto"}
                decoding="async"
                alt={img.alt}
                className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                style={{ backgroundImage: `url(${img.placeholder})`, backgroundSize: "cover" }}
              />
              {i === 2 && images.length > 3 && (
                <span className="absolute inset-0 flex items-center justify-center bg-ink-950/50 text-h3 text-white">+{images.length - 3}</span>
              )}
            </button>
          ) : null,
        )}
      </div>
      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-4xl bg-ink-950 p-3 text-white sm:p-4">
          <DialogTitle className="sr-only">{report.title}</DialogTitle>
          {current && (
            <div className="relative">
              <img src={current.urls["1600"] ?? current.urls["800"] ?? current.urls["400"]} alt={current.alt} className="max-h-[78dvh] w-full rounded-2xl object-contain" />
              {images.length > 1 && open !== null && (
                <div className="mt-3 flex items-center justify-between">
                  <Button variant="inverse" size="icon-sm" aria-label={t("report.prevPhoto")} onClick={() => setOpen((open - 1 + images.length) % images.length)}>
                    <ChevronLeft aria-hidden="true" />
                  </Button>
                  <span className="text-caption font-semibold text-white/80 tabular">
                    {open + 1} / {images.length}
                  </span>
                  <Button variant="inverse" size="icon-sm" aria-label={t("report.nextPhoto")} onClick={() => setOpen((open + 1) % images.length)}>
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function Component() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { number } = useParams();
  const n = Number(number);
  const report = useReport(Number.isInteger(n) && n > 0 ? n : undefined);
  const del = useDeleteReport(report.data?.id ?? "");
  const { demoMode } = usePlatformMeta();
  const { user, isInstitutionAccount } = useSession();
  const ref = { id: report.data?.id ?? "", number: n };
  const vote = useVote(ref);
  const follow = useToggleFollow(ref);
  const save = useToggleSave(ref);

  if (!Number.isInteger(n) || n <= 0 || (report.isError && isApiError(report.error) && report.error.status === 404)) {
    return <EmptyState className="mt-16" icon={MapPin} title={t("report.notFound")} description={t("report.notFoundText")} />;
  }
  if (report.isError) return <ErrorState className="mt-16" error={report.error} onRetry={() => void report.refetch()} />;
  const r = report.data;
  if (!r) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 pt-6 sm:px-6">
        <Skeleton className="aspect-[16/9] rounded-[28px]" />
        <Skeleton className="h-10 w-3/4 rounded-xl" />
        <Skeleton className="h-24 rounded-3xl" />
      </div>
    );
  }

  const share = async () => {
    const url = `${window.location.origin}/prijave/${r.number}`;
    try {
      if (navigator.share) await navigator.share({ title: r.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success(t("report.linkCopied"));
      }
    } catch {
      // user cancelled the share sheet
    }
  };
  const next = nextExpectedStatus(r.status);
  const isAuthor = r.author.kind === "user" && r.author.id === user?.id;
  const voteDisabledReason = r.permissions.canVote
    ? undefined
    : !user
      ? t("engagement.signInToVote")
      : isInstitutionAccount
        ? t("engagement.institutionVote")
        : !user.emailVerified
          ? t("engagement.verifyToVote")
          : isAuthor
            ? t("engagement.ownReport")
            : t("engagement.closedVote");
  const address = [r.location.addressText, r.location.adminUnit?.name].filter(Boolean).join(" · ");

  return (
    <article className="mx-auto w-full max-w-6xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      <title>{`${r.title} · #${r.number} · MojGrad.ba`}</title>
      <nav aria-label="Putanja" className="mb-4 flex items-center gap-1.5 text-body-sm font-semibold text-ink-600">
        <Link to={`/${r.city.slug}/prijave`} className="rounded-sm hover:text-ink-900 hover:underline">
          {r.city.name}
        </Link>
        <ChevronRight className="size-4" aria-hidden="true" />
        <span className="text-ink-900">#{r.number}</span>
      </nav>

      {r.contentState === "HIDDEN" && (
        <p className="mb-4 rounded-2xl bg-warning-tint px-4 py-3 text-body-sm font-semibold text-warning-fg">{t("report.hidden", { reason: r.hiddenReason ?? "" })}</p>
      )}

      {/* Three blocks so phones read: description → support and follow → timeline and comments (voting
          used to sit below every comment). On desktop the panel spans the right column and stays sticky. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start">
        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <Gallery report={r} />
          <header>
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status={r.status} />
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/80 pr-3 pl-1 text-body-sm font-semibold text-ink-800 ring-1 ring-ink-900/5">
                <CategoryGlyph iconKey={r.category.iconKey} group={r.category.group} size="xs" className="rounded-full" />
                {r.category.name}
              </span>
              {r.isDemo && demoMode && (
                <span className="inline-flex h-7 items-center gap-1 rounded-full bg-cream-200 px-2.5 text-caption font-semibold text-amber-700">
                  <FlaskConical className="size-3.5" aria-hidden="true" /> Demo
                </span>
              )}
            </div>
            <h1 className="mt-3 text-h1 text-ink-900">{r.title}</h1>
            <p className="mt-2 text-body-sm text-ink-600">
              {t("report.reportedBy", { name: authorName(r, t) })} · <time dateTime={r.createdAt}>{formatRelative(r.createdAt)}</time>
              {r.editedAt && ` · ${t("report.edited")}`}
            </p>
          </header>
          <section className="surface-card p-6">
            <p className="text-body-lg whitespace-pre-line text-ink-800">{r.description}</p>
            {r.duplicateOf && (
              <Link to={`/prijave/${r.duplicateOf.number}`} className="mt-4 inline-flex text-body-sm font-bold text-brand-700 hover:underline">
                {t("report.duplicateOf", { number: r.duplicateOf.number })}
              </Link>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-[calc(var(--app-header-h)+1rem)] lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <section className="surface-card p-5">
            <p className="text-overline text-ink-600 uppercase">{t("report.support")}</p>
            <div className="mt-3 flex items-center justify-between gap-3">
              <SupportCapsule
                up={r.support.up}
                down={r.support.down}
                myVote={r.myVote}
                onVote={(v) => vote.mutate(v, { onError: () => toast.error(t("engagement.voteFailed")) })}
                {...(voteDisabledReason ? { disabledReason: voteDisabledReason } : {})}
              />
              <span className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-ink-600">
                <Users className="size-4" aria-hidden="true" /> {r.followerCount}
              </span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {user && r.isFollowing !== null && (
                <Button
                  data-key-action
                  variant={r.isFollowing ? "subtle" : "secondary"}
                  size="sm"
                  className="h-11 lg:h-9"
                  aria-pressed={r.isFollowing}
                  title={t("engagement.followHint")}
                  onClick={() => follow.mutate(!r.isFollowing)}
                >
                  {r.isFollowing ? <BellRing aria-hidden="true" /> : <Bell aria-hidden="true" />}
                  {r.isFollowing ? t("engagement.following") : t("engagement.follow")}
                </Button>
              )}
              {user && r.isSaved !== null && (
                <Button variant={r.isSaved ? "subtle" : "secondary"} size="sm" className="h-11 lg:h-9" aria-pressed={r.isSaved} onClick={() => save.mutate(!r.isSaved)}>
                  {r.isSaved ? <BookmarkCheck aria-hidden="true" /> : <Bookmark aria-hidden="true" />}
                  {r.isSaved ? t("engagement.saved") : t("engagement.save")}
                </Button>
              )}
              {r.permissions.canManage && (
                <Button asChild variant="secondary" size="sm" className="h-11 lg:h-9">
                  <Link to={`/radni-prostor/prijave?grad=${r.city.slug}&prijava=${r.number}`}>
                    <Briefcase aria-hidden="true" />
                    {t("report.manage")}
                  </Link>
                </Button>
              )}
              <Button variant="secondary" size="sm" className="h-11 lg:h-9" onClick={() => void share()}>
                {"share" in navigator ? <Share2 aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {t("report.share")}
              </Button>
              {r.permissions.canFlag && <FlagDialog targetType="report" targetId={r.id} />}
              {r.permissions.canDelete && (
                <ConfirmDialog
                  trigger={
                    <Button variant="tertiary" size="sm" className="text-danger-fg">
                      <Trash2 aria-hidden="true" />
                      {t("report.delete")}
                    </Button>
                  }
                  title={t("report.deleteConfirm")}
                  description={t("report.deleteText")}
                  confirmLabel={t("report.delete")}
                  variant="danger"
                  onConfirm={async () => {
                    await del.mutateAsync();
                    toast.success(t("report.deleted"));
                    void navigate(`/${r.city.slug}/prijave`, { replace: true });
                  }}
                />
              )}
            </div>
          </section>

          {r.status === "RESOLVED" && <ResolutionFeedback report={r} />}

          <section className="surface-card overflow-hidden p-2">
            <Suspense fallback={<Skeleton className="h-52 rounded-[22px]" />}>
              <MiniMap lat={r.location.lat} lng={r.location.lng} label={t("report.mapLabel", { address: address || r.city.name })} className="h-52" />
            </Suspense>
            <p className="flex items-start gap-2 px-3 py-3 text-body-sm font-semibold text-ink-800">
              <MapPin className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
              <span>
                {address || `${r.location.lat.toFixed(5)}, ${r.location.lng.toFixed(5)}`}
                {r.locationNote && <span className="block font-normal text-ink-600">{r.locationNote}</span>}
              </span>
            </p>
          </section>

          <section className="surface-card p-5">
            <p className="text-overline text-ink-600 uppercase">{t("report.assignedTo")}</p>
            {r.assignment ? (
              <div className="mt-3 flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-ink-100 text-ink-700">
                  <Building2 className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body-sm font-bold text-ink-900">{r.assignment.institution.name}</span>
                  {r.assignment.department && <span className="block text-caption text-ink-600">{r.assignment.department.name}</span>}
                </span>
                {r.assignment.institution.verification === "SIMULATED" && <SimulationBadge />}
              </div>
            ) : (
              <p className="mt-2 text-body-sm text-ink-600">{t("report.unassigned")}</p>
            )}
            {r.estimatedResolutionAt && (
              <p className="mt-4 flex items-center gap-2 text-body-sm font-semibold text-ink-800">
                <CalendarClock className="size-4 text-brand-600" aria-hidden="true" />
                {t("report.estimated", { date: formatDate(r.estimatedResolutionAt) })}
              </p>
            )}
          </section>
          {r.isDemo && demoMode && <p className="px-2 text-caption text-ink-600">{t("report.demoNote")}</p>}
        </aside>

        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-2">
          <section aria-labelledby="timeline-title" className="surface-card p-6" id="tok">
            <h2 id="timeline-title" className="text-h3 text-ink-900">
              {t("report.timeline")}
            </h2>
            <Timeline className="mt-5" entries={toTimeline(r.history, t)} next={next} />
          </section>
          <Comments report={{ id: r.id, number: r.number, commentCount: r.commentCount }} canComment={r.permissions.canComment} />
        </div>
      </div>
    </article>
  );
}
