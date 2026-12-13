// `/radni-prostor`: the command centre (Phase 14.5, DESIGN_SYSTEM §12.14). Today's numbers for the whole city first,
// as before; then what the staff member's own institutions hold: their open reports by status with a map, the
// overdue and unassigned lists, the field crews' tasks, citizens' answers to „Je li riješeno?", air quality and the
// board. One column on phones with the KPI tiles first; there Leaflet loads only once the map is opened. Staff of a
// municipality see „Moje područje" in place of their institutions' block (Phase 15.2): every report of their area or
// assigned to them, closed ones included, and the three lists hold their area too; the city-wide tiles link to the
// queue's „Cijeli grad".
import { ACTIVE_STATUSES, KPI_MIN_N, type ReportStatus, type WorkspaceOverview, type WorkspaceReportRow } from "@mojgrad/shared";
import { AlarmClock, ArrowRight, CheckCheck, CircleCheckBig, CircleX, Copy, Hourglass, Inbox, Map as MapIcon, RefreshCcw, UserX } from "lucide-react";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { STATUS_COLORS } from "@/components/map/status-colors";
import { ErrorState } from "@/components/patterns/ErrorState";
import { StatusPill } from "@/components/patterns/StatusPill";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlatformMeta } from "@/features/meta/meta";
import { WorkStatePill } from "@/features/work/work-ui";
import { useIsDesktop } from "@/hooks/use-media-query";
import { formatNumber, formatPercent, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { QueueRow, Tile } from "./queue-ui";
import { ReportSheet } from "./ReportSheet";
import { useWorkspaceArea, useWorkspaceCity, useWorkspaceOverview, useWorkspaceReports } from "./workspace-api";
import "@/i18n/areas/workspace";

const CommandMap = lazy(() => import("./CommandMap").then((m) => ({ default: m.CommandMap })));
const AirSummaryCard = lazy(() => import("@/features/air-quality/AirSummaryCard").then((m) => ({ default: m.AirSummaryCard })));
const BoardSummaryCard = lazy(() => import("@/features/board/BoardSummaryCard").then((m) => ({ default: m.BoardSummaryCard })));

const DAY_MS = 86_400_000;
const LIST_SIZE = 5;
/** Statuses that have a marker on the map: their chips carry the marker's colour as a legend. */
const ON_MAP = new Set<ReportStatus>(ACTIVE_STATUSES);

/** A queue link that keeps the chosen city. */
function useQueueHref(city: string | null) {
  return (params: Record<string, string> = {}) => {
    const q = new URLSearchParams({ ...(city ? { grad: city } : {}), ...params }).toString();
    return `/radni-prostor/prijave${q ? `?${q}` : ""}`;
  };
}

function SeeAll({ to, label }: { to: string; label?: string }) {
  const { t } = useTranslation();
  return (
    <Button asChild variant="tertiary" size="sm" className="shrink-0">
      <Link to={to}>
        {label ?? t("actions.seeAll")}
        <ArrowRight aria-hidden="true" />
      </Link>
    </Button>
  );
}

function Card({ id, title, action, children, className }: { id: string; title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn("surface-card p-5 sm:p-6", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id={id} className="text-h3 text-ink-900">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, alert = false }: { label: string; value: number; alert?: boolean }) {
  return (
    <div className={cn("rounded-2xl px-4 py-3", alert ? "bg-danger-tint" : "bg-ink-50")}>
      <dt className={cn("text-body-sm font-bold", alert ? "text-danger-fg" : "text-ink-700")}>{label}</dt>
      <dd className="mt-1 text-kpi text-ink-900 tabular">{formatNumber(value)}</dd>
    </div>
  );
}

/** The actor's institutions: open reports by status (the map's legend too) and the map. */
function MineCard({ o, city, onOpen }: { o: WorkspaceOverview; city: string; onOpen: (number: number) => void }) {
  const { t } = useTranslation();
  const queueHref = useQueueHref(city);
  const desktop = useIsDesktop();
  const [mapOpen, setMapOpen] = useState(false);
  const mine = o.mine;
  return (
    <Card id="cc-mine" title={t("workspace.cc.mine", { count: mine.institutions.length })} action={<SeeAll to={queueHref({ dodjela: "my_institution" })} />}>
      <p className="mt-1 text-body-sm text-ink-700">{mine.institutions.map((i) => i.name).join(" · ")}</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:max-w-md">
        <Stat label={t("workspace.cc.open")} value={mine.open} />
        <Stat label={t("workspace.cc.overdue")} value={mine.overdue} alert={mine.overdue > 0} />
      </dl>
      {mine.byStatus.length > 0 && (
        <>
          <h3 className="sr-only">{t("workspace.cc.byStatus")}</h3>
          <ul className="mt-4 flex flex-wrap gap-2">
            {mine.byStatus.map((g) => (
              <li key={g.status}>
                <Link
                  to={queueHref({ dodjela: "my_institution", status: g.status })}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-surface pr-3.5 pl-2 ring-1 ring-ink-900/10 transition-colors outline-none hover:bg-ink-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
                >
                  {/* The swatch is the marker colour on the map below; the pill says the status in words. */}
                  <span aria-hidden="true" className="size-3 shrink-0 rounded-full ring-2 ring-white" style={{ background: STATUS_COLORS[g.status] }} />
                  <StatusPill status={g.status} size="sm" />
                  <span className="text-body-sm font-extrabold text-ink-900 tabular">{formatNumber(g.count)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {mine.open > 0 && (
        <>
          {/* Phones: a toggle that stays put (focus never falls to the page), and Leaflet loads on the first open. */}
          {!desktop && (
            <Button variant="secondary" className="mt-4 w-full" aria-expanded={mapOpen} aria-controls="cc-map" onClick={() => setMapOpen((v) => !v)}>
              <MapIcon aria-hidden="true" />
              {t(mapOpen ? "workspace.cc.hideMap" : "workspace.cc.showMap")}
            </Button>
          )}
          <div id="cc-map">
            {(desktop || mapOpen) && (
              <Suspense fallback={<Skeleton className="mt-4 h-72 rounded-[22px] lg:h-96" />}>
                <CommandMap city={city} onOpen={onOpen} />
              </Suspense>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

/** A figure that opens the queue it counts. */
function StatLink({ label, value, to, alert = false }: { label: string; value: number; to: string; alert?: boolean }) {
  return (
    <li>
      <Link
        to={to}
        className={cn(
          "block h-full rounded-2xl px-4 py-3 ring-1 ring-transparent transition-shadow outline-none hover:ring-ink-900/15 focus-visible:ring-[3px] focus-visible:ring-brand-300",
          alert ? "bg-danger-tint" : "bg-ink-50",
        )}
      >
        <span className={cn("block text-body-sm font-bold", alert ? "text-danger-fg" : "text-ink-700")}>{label}</span>
        <span className="mt-1 block text-kpi text-ink-900 tabular">{formatNumber(value)}</span>
      </Link>
    </li>
  );
}

/**
 * „Moje područje" (Phase 15.2): every report of the staff member's area (their institutions' jurisdiction units and the
 * units below them) or assigned to their institutions, whatever its status, each figure and status a link to the queue;
 * the map shows the area's open reports.
 */
function AreaCard({ o, area, city, onOpen }: { o: WorkspaceOverview; area: NonNullable<WorkspaceOverview["area"]>; city: string; onOpen: (number: number) => void }) {
  const { t } = useTranslation();
  const queueHref = useQueueHref(city);
  const desktop = useIsDesktop();
  const [mapOpen, setMapOpen] = useState(false);
  const inArea = (params: Record<string, string> = {}) => queueHref({ podrucje: "moje", ...params });
  return (
    <Card id="cc-area" title={t("workspace.cc.area")} action={<SeeAll to={inArea()} />}>
      <p className="mt-1 text-body-sm text-ink-700">{t("workspace.cc.areaLead", { units: area.units.map((u) => u.name).join(", ") })}</p>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatLink label={t("workspace.cc.total")} value={area.total} to={inArea({ status: "sve" })} />
        <StatLink label={t("workspace.cc.open")} value={area.open} to={inArea()} />
        <StatLink label={t("workspace.cc.overdue")} value={area.overdue} to={inArea({ kasni: "1", sort: "due" })} alert={area.overdue > 0} />
        <StatLink label={t("workspace.cc.resolved")} value={area.resolved} to={inArea({ status: "RESOLVED" })} />
      </ul>
      {area.byStatus.length > 0 && (
        <>
          <h3 className="mt-5 text-body-sm font-bold text-ink-700">{t("workspace.cc.areaByStatus")}</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {area.byStatus.map((g) => (
              <li key={g.status}>
                <Link
                  to={inArea({ status: g.status })}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-surface pr-3.5 pl-2 ring-1 ring-ink-900/10 transition-colors outline-none hover:bg-ink-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
                >
                  {/* Open statuses carry their marker colour (the map's legend); the pill says the status in words. */}
                  {ON_MAP.has(g.status) && <span aria-hidden="true" className="size-3 shrink-0 rounded-full ring-2 ring-white" style={{ background: STATUS_COLORS[g.status] }} />}
                  <StatusPill status={g.status} size="sm" />
                  <span className="text-body-sm font-extrabold text-ink-900 tabular">{formatNumber(g.count)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-4">
        <Link
          to={inArea({ dodjela: "my_institution" })}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-sm text-body-sm font-bold text-brand-700 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300"
        >
          {t("workspace.cc.areaAssigned", { count: o.mine.institutions.length, open: formatNumber(o.mine.open) })}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </p>
      {area.open > 0 && (
        <>
          {/* Phones: a toggle that stays put (focus never falls to the page), and Leaflet loads on the first open. */}
          {!desktop && (
            <Button variant="secondary" className="mt-2 w-full" aria-expanded={mapOpen} aria-controls="cc-area-map" onClick={() => setMapOpen((v) => !v)}>
              <MapIcon aria-hidden="true" />
              {t(mapOpen ? "workspace.cc.hideMap" : "workspace.cc.showMap")}
            </Button>
          )}
          <div id="cc-area-map">
            {(desktop || mapOpen) && (
              <Suspense fallback={<Skeleton className="mt-4 h-72 rounded-[22px] lg:h-96" />}>
                <CommandMap city={city} area onOpen={onOpen} />
              </Suspense>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

/** One of the command centre's report lists (overdue, unassigned, top priority), each a window into the queue. */
function ReportList({
  id,
  title,
  rows,
  empty,
  seeAll,
  onOpen,
  detail,
}: {
  id: string;
  title: string;
  rows: ReturnType<typeof useWorkspaceReports>;
  empty: string;
  seeAll: string;
  onOpen: (number: number) => void;
  detail?: (row: WorkspaceReportRow) => string;
}) {
  const data = rows.data;
  return (
    <Card id={id} title={title} action={data && data.meta.total > 0 ? <SeeAll to={seeAll} /> : undefined}>
      {rows.isError ? (
        <ErrorState compact className="mt-4" error={rows.error} onRetry={() => void rows.refetch()} />
      ) : !data ? (
        <div className="mt-4 space-y-2" aria-busy="true">
          <Skeleton className="h-14 rounded-2xl" />
          <Skeleton className="h-14 rounded-2xl" />
          <Skeleton className="h-14 rounded-2xl" />
        </div>
      ) : data.data.length === 0 ? (
        <p className="mt-3 flex items-center gap-2 text-body-sm text-ink-700">
          <CheckCheck className="size-4 shrink-0 text-success-fg" aria-hidden="true" />
          {empty}
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-ink-100">
          {data.data.map((r) => (
            <li key={r.id}>
              <QueueRow row={r} onOpen={onOpen} {...(detail ? { detail: detail(r) } : {})} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Field work of the actor's institutions: what waits for review first, then each worker's active tasks. */
function FieldWorkCard({ work, city }: { work: NonNullable<WorkspaceOverview["fieldWork"]>; city: string }) {
  const { t } = useTranslation();
  const manyInstitutions = new Set(work.workers.map((w) => w.institutionName)).size > 1;
  const counts = [
    ["SUBMITTED", work.submitted],
    ["OPEN", work.open],
    ["RETURNED", work.returned],
  ] as const;
  return (
    <Card id="cc-field" title={t("workspace.cc.field")} action={<SeeAll to={`/radni-prostor/radnici?grad=${city}`} label={t("workspace.cc.fieldOpen")} />}>
      <dl className="mt-4 space-y-2">
        {counts.map(([state, n]) => (
          <div key={state} className="flex items-center justify-between gap-3">
            <dt>
              <WorkStatePill state={state} />
            </dt>
            <dd className="text-h3 text-ink-900 tabular">{formatNumber(n)}</dd>
          </div>
        ))}
      </dl>
      {work.workers.length === 0 ? (
        <p className="mt-4 text-body-sm text-ink-700">{t("workspace.cc.fieldIdle")}</p>
      ) : (
        <>
          <h3 className="mt-5 text-body-sm font-bold text-ink-700">{t("workspace.cc.perWorker")}</h3>
          <ul className="mt-1 divide-y divide-ink-100">
            {work.workers.map((w) => (
              <li key={w.membershipId} className="py-2.5">
                <p className="text-body-sm font-bold text-ink-900">{w.displayName}</p>
                {manyInstitutions && <p className="text-caption text-ink-600">{w.institutionName}</p>}
                <p className="mt-0.5 text-caption text-ink-700">
                  {[
                    w.submitted > 0 && t("workspace.cc.workerSubmitted", { count: w.submitted }),
                    w.open > 0 && t("workspace.cc.workerOpen", { count: w.open }),
                    w.returned > 0 && t("workspace.cc.workerReturned", { count: w.returned }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

/** Citizens' answers to „Je li riješeno?" on the actor's institutions' reports, with the share only from N ≥ 5. */
function FeedbackCard({ feedback, onOpen }: { feedback: WorkspaceOverview["feedback"]; onOpen: (number: number) => void }) {
  const { t } = useTranslation();
  const [now] = useState(() => new Date());
  const total = feedback.confirmed + feedback.notResolved;
  return (
    <Card id="cc-feedback" title={t("workspace.cc.feedback")}>
      <p className="mt-1 text-body-sm text-ink-700">{t("workspace.cc.feedbackLead", { days: feedback.days })}</p>
      {total === 0 ? (
        <p className="mt-4 text-body-sm text-ink-700">{t("workspace.cc.feedbackEmpty")}</p>
      ) : (
        <>
          {total >= KPI_MIN_N ? (
            <p className="mt-4">
              <span className="text-kpi text-ink-900 tabular">{formatPercent(feedback.confirmed / total)}</span>
              <span className="mt-1 block text-body-sm text-ink-700">{t("workspace.cc.feedbackShare", { confirmed: formatNumber(feedback.confirmed), total: formatNumber(total) })}</span>
            </p>
          ) : (
            <p className="mt-4 text-body-sm text-ink-700">{t("workspace.cc.feedbackFew", { min: KPI_MIN_N })}</p>
          )}
          <dl className="mt-3 flex flex-wrap gap-2">
            <div className="inline-flex h-8 items-center gap-1.5 rounded-full bg-success-tint px-3 text-body-sm font-semibold text-success-fg">
              <CircleCheckBig className="size-4" aria-hidden="true" />
              <dt>{t("workspace.cc.confirmed")}</dt>
              <dd className="font-extrabold tabular">{formatNumber(feedback.confirmed)}</dd>
            </div>
            <div className="inline-flex h-8 items-center gap-1.5 rounded-full bg-warning-tint px-3 text-body-sm font-semibold text-warning-fg">
              <CircleX className="size-4" aria-hidden="true" />
              <dt>{t("workspace.cc.notResolved")}</dt>
              <dd className="font-extrabold tabular">{formatNumber(feedback.notResolved)}</dd>
            </div>
          </dl>
        </>
      )}
      {feedback.latest.length > 0 && (
        <>
          <h3 className="mt-5 text-body-sm font-bold text-ink-700">{t("workspace.cc.latestComments")}</h3>
          <ul className="mt-1 divide-y divide-ink-100">
            {feedback.latest.map((f) => (
              <li key={f.id} className="py-3">
                <p className="flex items-center gap-1.5 text-caption font-bold text-ink-700">
                  {f.type === "CONFIRMED_RESOLVED" ? (
                    <CircleCheckBig className="size-3.5 text-success-fg" aria-hidden="true" />
                  ) : (
                    <CircleX className="size-3.5 text-warning-fg" aria-hidden="true" />
                  )}
                  {t(f.type === "CONFIRMED_RESOLVED" ? "workspace.cc.confirmed" : "workspace.cc.notResolved")} · {formatRelative(f.createdAt, now)}
                </p>
                {/* The citizen's own words, as text. */}
                <p className="mt-1 line-clamp-3 text-body-sm whitespace-pre-line text-ink-800">{f.comment}</p>
                <button
                  type="button"
                  onClick={() => onOpen(f.reportNumber)}
                  className="mt-1 inline-flex min-h-6 max-w-full items-center rounded-sm text-left text-caption font-bold text-brand-700 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300"
                >
                  <span className="truncate">
                    #{f.reportNumber} · {f.reportTitle}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

export function Component() {
  const { t } = useTranslation();
  const { city } = useWorkspaceCity();
  const { airQuality } = usePlatformMeta();
  const queueHref = useQueueHref(city);
  // With an area (Phase 15.2) the lists hold it, and the queue opens on it: the city-wide tiles ask for the whole city.
  // The area comes with the context, as the city does, so the lists never load first for the whole city.
  const area = !!useWorkspaceArea(city);
  const cityWide: Record<string, string> = area ? { podrucje: "grad" } : {};
  const inArea: Record<string, string> = area ? { podrucje: "moje" } : {};
  const o = useWorkspaceOverview(city);
  const overdue = useWorkspaceReports(
    city,
    area ? { area: "mine", overdue: true, sort: "due", pageSize: LIST_SIZE } : { assigned: "my_institution", overdue: true, sort: "due", pageSize: LIST_SIZE },
  );
  const unassigned = useWorkspaceReports(city, { assigned: "unassigned", sort: "oldest", pageSize: LIST_SIZE, ...(area ? { area: "mine" as const } : {}) });
  const top = useWorkspaceReports(city, { sort: "priority", pageSize: LIST_SIZE, ...(area ? { area: "mine" as const } : {}) });
  const [open, setOpen] = useState<number | null>(null);
  const [now] = useState(() => Date.now());
  if (o.isError) return <ErrorState className="mt-16" error={o.error} onRetry={() => void o.refetch()} />;
  const d = o.data;
  // How late, in whole days (a report a few hours past its date is "1 dan").
  const lateDays = (r: WorkspaceReportRow) =>
    r.estimatedResolutionAt
      ? t("workspace.cc.lateDays", { count: Math.max(1, Math.ceil((now - Date.parse(r.estimatedResolutionAt)) / DAY_MS)) })
      : t("workspace.ageDays", { count: r.ageDays });
  return (
    <div className="space-y-6">
      <title>{`${t("workspace.overview")} · MojGrad.ba`}</title>
      <div>
        <h1 className="text-h1 text-ink-900">{t("workspace.overview")}</h1>
        <p className="mt-2 text-body-lg text-ink-700">{t("workspace.overviewLead")}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Tile icon={<Inbox className="size-5" aria-hidden="true" />} label={t("workspace.kpi.today")} value={d?.incomingToday} to={queueHref({ sort: "newest", ...cityWide })} tone="bg-iris-100 text-iris-700" />
        <Tile icon={<UserX className="size-5" aria-hidden="true" />} label={t("workspace.kpi.unassigned")} value={d?.unassigned} to={queueHref({ dodjela: "unassigned", ...cityWide })} tone="bg-brand-100 text-brand-700" />
        <Tile icon={<AlarmClock className="size-5" aria-hidden="true" />} label={t("workspace.kpi.overdue")} value={d?.overdue} to={queueHref({ kasni: "1", sort: "due", ...cityWide })} tone="bg-danger-tint text-danger-fg" />
        <Tile icon={<Hourglass className="size-5" aria-hidden="true" />} label={t("workspace.kpi.awaiting")} value={d?.awaitingFirstResponse} to={queueHref({ status: "SUBMITTED", ...cityWide })} tone="bg-warning-tint text-warning-fg" />
        <Tile icon={<RefreshCcw className="size-5" aria-hidden="true" />} label={t("workspace.kpi.reopen")} value={d?.pendingReopenRequests} to={`/radni-prostor/ponovno-otvaranje${city ? `?grad=${city}` : ""}`} tone="bg-orange-50 text-orange-700" />
        <Tile icon={<Copy className="size-5" aria-hidden="true" />} label={t("workspace.kpi.duplicates")} value={d?.possibleDuplicates} to={queueHref(cityWide)} tone="bg-ink-100 text-ink-700" />
      </div>
      {/* grid-cols-1 (minmax(0, 1fr)) so a long unbroken line can never widen the page (VA-43). */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          {!d || !city ? (
            <Skeleton className="h-64 rounded-[28px]" />
          ) : d.area ? (
            <AreaCard o={d} area={d.area} city={city} onOpen={setOpen} />
          ) : (
            <MineCard o={d} city={city} onOpen={setOpen} />
          )}
          <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
            <ReportList
              id="cc-overdue"
              title={t(area ? "workspace.cc.overdueListArea" : "workspace.cc.overdueList")}
              rows={overdue}
              empty={t(area ? "workspace.cc.overdueEmptyArea" : "workspace.cc.overdueEmpty")}
              seeAll={queueHref(area ? { podrucje: "moje", kasni: "1", sort: "due" } : { dodjela: "my_institution", kasni: "1", sort: "due" })}
              onOpen={setOpen}
              detail={lateDays}
            />
            <ReportList
              id="cc-unassigned"
              title={t(area ? "workspace.cc.unassignedListArea" : "workspace.cc.unassignedList")}
              rows={unassigned}
              empty={t(area ? "workspace.cc.unassignedEmptyArea" : "workspace.cc.unassignedEmpty")}
              seeAll={queueHref({ dodjela: "unassigned", sort: "oldest", ...inArea })}
              onOpen={setOpen}
            />
          </div>
          <ReportList
            id="cc-top"
            title={t(area ? "workspace.cc.topPriorityArea" : "workspace.topPriority")}
            rows={top}
            empty={t("workspace.emptyQueue")}
            seeAll={queueHref(inArea)}
            onOpen={setOpen}
          />
        </div>
        <div className="min-w-0 space-y-6">
          {!d ? (
            <Skeleton className="h-64 rounded-[28px]" />
          ) : (
            <>
              {d.fieldWork && city && <FieldWorkCard work={d.fieldWork} city={city} />}
              <FeedbackCard feedback={d.feedback} onOpen={setOpen} />
            </>
          )}
          {city && airQuality && (
            <Suspense fallback={<Skeleton className="h-48 rounded-[28px]" />}>
              <AirSummaryCard citySlug={city} />
            </Suspense>
          )}
          {city && (
            <Suspense fallback={<Skeleton className="h-48 rounded-[28px]" />}>
              <BoardSummaryCard citySlug={city} />
            </Suspense>
          )}
        </div>
      </div>
      <ReportSheet number={open} onClose={() => setOpen(null)} />
    </div>
  );
}
