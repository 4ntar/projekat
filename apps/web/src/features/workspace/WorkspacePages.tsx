import type { WorkspaceReportRow } from "@mojgrad/shared";
import { AlarmClock, ArrowRight, CalendarClock, CheckCheck, Copy, Hourglass, Inbox, RefreshCcw, Search, UserX } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { toast } from "@/lib/toast";
import { CategoryGlyph } from "@/components/patterns/CategoryGlyph";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { StatusPill } from "@/components/patterns/StatusPill";
import { Button } from "@/components/ui/button";
import { fieldControlClasses } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatDateShort, formatNumber, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ReportSheet } from "./ReportSheet";
import { useReopenRequests, useReviewFeedback, useWorkspaceCity, useWorkspaceOverview, useWorkspaceReports } from "./workspace-api";
import "@/i18n/areas/workspace";

const BAND_TONE: Record<string, string> = {
  CRITICAL: "bg-coral-600 text-white",
  HIGH: "bg-orange-700 text-white", // 5.9:1; Orange 500 with white was 2.9:1
  MEDIUM: "bg-amber-100 text-amber-700",
  LOW: "bg-ink-100 text-ink-700",
};

function PriorityBadge({ row }: { row: WorkspaceReportRow }) {
  const { t } = useTranslation();
  const p = row.priority;
  return (
    <span
      className={cn("inline-flex h-7 min-w-12 items-center justify-center rounded-full px-2 text-caption font-extrabold tabular", BAND_TONE[p.severityEffective])}
      title={t("workspace.priorityTitle", { severity: t(`severity.${p.severityEffective}`), age: Math.round(p.agePoints), support: Math.round(p.supportPoints) })}
    >
      {Math.round(p.score)}
    </span>
  );
}

/** Compact report row (overview list; the queue below `lg`, where its table would be cut off). */
function QueueRow({ row: r, onOpen }: { row: WorkspaceReportRow; onOpen: (number: number) => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      data-queue-row=""
      onClick={() => onOpen(r.number)}
      className="flex w-full items-center gap-3 py-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300"
    >
      <PriorityBadge row={r} />
      <CategoryGlyph iconKey={r.category.iconKey} group={r.category.group} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body-sm font-bold text-ink-900">{r.title}</span>
        <span className="block truncate text-caption text-ink-600">
          #{r.number} · {r.location.adminUnit?.name ?? r.location.addressText ?? "—"} · {t("workspace.ageDays", { count: r.ageDays })}
        </span>
        <StatusPill status={r.status} size="sm" className="mt-1.5 sm:hidden" />
      </span>
      <StatusPill status={r.status} size="sm" className="hidden shrink-0 sm:inline-flex" />
    </button>
  );
}

function Tile({ icon, label, value, to, tone }: { icon: ReactNode; label: string; value: number | undefined; to: string; tone: string }) {
  return (
    <Link to={to} className="surface-card group flex flex-col gap-3 p-5 transition-[transform,box-shadow] duration-200 outline-none hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-brand-300">
      <span className={cn("flex size-10 items-center justify-center rounded-2xl", tone)}>{icon}</span>
      <span className="text-body-sm font-bold text-ink-700">{label}</span>
      {value === undefined ? <Skeleton className="h-10 w-16 rounded-xl" /> : <span className="text-kpi text-ink-900 tabular">{formatNumber(value)}</span>}
    </Link>
  );
}

/** `/radni-prostor`: what needs attention today. */
export function OverviewComponent() {
  const { t } = useTranslation();
  const { city } = useWorkspaceCity();
  const o = useWorkspaceOverview(city);
  const top = useWorkspaceReports(city, { sort: "priority", status: ["SUBMITTED", "UNDER_REVIEW", "VERIFIED", "PLANNED", "IN_PROGRESS", "REOPENED"] });
  const [open, setOpen] = useState<number | null>(null);
  const q = city ? `?grad=${city}` : "";
  if (o.isError) return <ErrorState className="mt-16" error={o.error} onRetry={() => void o.refetch()} />;
  const d = o.data;
  return (
    <div className="space-y-8">
      <title>{`${t("workspace.overview")} · MojGrad.ba`}</title>
      <div>
        <h1 className="text-h1 text-ink-900">{t("workspace.overview")}</h1>
        <p className="mt-2 text-body-lg text-ink-700">{t("workspace.overviewLead")}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Tile icon={<Inbox className="size-5" aria-hidden="true" />} label={t("workspace.kpi.today")} value={d?.incomingToday} to={`/radni-prostor/prijave${q}`} tone="bg-iris-100 text-iris-700" />
        <Tile icon={<UserX className="size-5" aria-hidden="true" />} label={t("workspace.kpi.unassigned")} value={d?.unassigned} to={`/radni-prostor/prijave${q ? `${q}&` : "?"}dodjela=unassigned`} tone="bg-brand-100 text-brand-700" />
        <Tile icon={<AlarmClock className="size-5" aria-hidden="true" />} label={t("workspace.kpi.overdue")} value={d?.overdue} to={`/radni-prostor/prijave${q}`} tone="bg-danger-tint text-danger-fg" />
        <Tile icon={<Hourglass className="size-5" aria-hidden="true" />} label={t("workspace.kpi.awaiting")} value={d?.awaitingFirstResponse} to={`/radni-prostor/prijave${q ? `${q}&` : "?"}status=SUBMITTED`} tone="bg-warning-tint text-warning-fg" />
        <Tile icon={<RefreshCcw className="size-5" aria-hidden="true" />} label={t("workspace.kpi.reopen")} value={d?.pendingReopenRequests} to={`/radni-prostor/ponovno-otvaranje${q}`} tone="bg-orange-50 text-orange-700" />
        <Tile icon={<Copy className="size-5" aria-hidden="true" />} label={t("workspace.kpi.duplicates")} value={d?.possibleDuplicates} to={`/radni-prostor/prijave${q}`} tone="bg-ink-100 text-ink-700" />
      </div>
      <section className="surface-card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-h3 text-ink-900">{t("workspace.topPriority")}</h2>
          <Button asChild variant="tertiary" size="sm">
            <Link to={`/radni-prostor/prijave${q}`}>
              {t("actions.seeAll")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
        <ul className="mt-4 divide-y divide-ink-100">
          {(top.data?.data ?? []).slice(0, 6).map((r) => (
            <li key={r.id}>
              <QueueRow row={r} onOpen={setOpen} />
            </li>
          ))}
        </ul>
      </section>
      <ReportSheet number={open} onClose={() => setOpen(null)} />
    </div>
  );
}

/** `/radni-prostor/prijave`: the triage queue with filters in the URL. */
export function QueueComponent() {
  const { t } = useTranslation();
  const { city } = useWorkspaceCity();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  // The open sheet lives in the URL (?prijava=123), so staff can link to it (e.g. from the public report
  // page) and Back closes it.
  const open = Number(params.get("prijava")) || null;
  const setOpen = (n: number | null) => {
    const next = new URLSearchParams(params);
    if (n) next.set("prijava", String(n));
    else next.delete("prijava");
    setParams(next);
  };
  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "strana") next.delete("strana");
    setParams(next, { replace: true });
  };
  useEffect(() => {
    const id = window.setTimeout(() => {
      if ((params.get("q") ?? "") !== query.trim() && (query.trim().length >= 2 || !query.trim())) set("q", query.trim() || null);
    }, 300);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce the search box only
  }, [query]);
  const page = Number(params.get("strana") ?? "1") || 1;
  const rows = useWorkspaceReports(city, {
    status: params.get("status")?.split(",").filter(Boolean),
    severity: params.get("hitnost")?.split(",").filter(Boolean),
    assigned: params.get("dodjela") ?? "any",
    q: params.get("q") ?? undefined,
    sort: params.get("sort") ?? "priority",
    page,
  });
  const data = rows.data;
  return (
    <div>
      <title>{`${t("workspace.queue")} · MojGrad.ba`}</title>
      <h1 className="text-h1 text-ink-900">{t("workspace.queue")}</h1>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-4 z-10 size-4 -translate-y-1/2 text-ink-500" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("workspace.search")}
            aria-label={t("workspace.search")}
            className="glass h-12 w-full rounded-full pr-4 pl-11 text-body-sm font-medium shadow-xs outline-none placeholder:text-ink-500 focus-visible:ring-4 focus-visible:ring-brand-500/20"
          />
        </div>
        {(
          [
            ["status", t("workspace.filters.status"), [["", t("feed.allStatuses")], ["SUBMITTED", t("status.SUBMITTED")], ["UNDER_REVIEW", t("status.UNDER_REVIEW")], ["VERIFIED", t("status.VERIFIED")], ["PLANNED,IN_PROGRESS", t("feed.statusGroups.progress")], ["REOPENED", t("status.REOPENED")], ["RESOLVED", t("status.RESOLVED")]]],
            ["dodjela", t("workspace.filters.assigned"), [["any", t("workspace.assigned.any")], ["my_institution", t("workspace.assigned.my_institution")], ["me", t("workspace.assigned.me")], ["unassigned", t("workspace.assigned.unassigned")]]],
            ["hitnost", t("workspace.filters.severity"), [["", t("workspace.filters.anySeverity")], ["CRITICAL", t("severity.CRITICAL")], ["HIGH", t("severity.HIGH")], ["MEDIUM", t("severity.MEDIUM")], ["LOW", t("severity.LOW")], ["UNASSESSED", t("severity.UNASSESSED")]]],
            ["sort", t("workspace.filters.sort"), [["priority", t("workspace.sort.priority")], ["oldest", t("workspace.sort.oldest")], ["newest", t("workspace.sort.newest")], ["due", t("workspace.sort.due")]]],
          ] as const
        ).map(([key, label, options]) => (
          // Two per row on phones (a ragged column of four otherwise), natural width from `sm`.
          <label key={key} className="flex min-w-0 flex-[1_1_calc(50%-0.25rem)] items-center sm:flex-none">
            <span className="sr-only">{label}</span>
            <select
              value={params.get(key) ?? options[0][0]}
              onChange={(e) => set(key, e.target.value === options[0][0] ? null : e.target.value)}
              className={cn(fieldControlClasses, "h-12 w-full rounded-full px-4 pr-10 text-body-sm font-semibold sm:w-auto")}
            >
              {options.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>

      <div className="mt-5" aria-busy={rows.isFetching}>
        {rows.isError ? (
          <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />
        ) : !data ? (
          <Skeleton className="h-96 rounded-[28px]" />
        ) : data.data.length === 0 ? (
          <EmptyState icon={CheckCheck} title={t("workspace.emptyQueue")} />
        ) : (
          <div className="surface-card overflow-hidden">
            <ul className="divide-y divide-ink-100 px-4 lg:hidden">
              {data.data.map((r) => (
                <li key={r.id}>
                  <QueueRow row={r} onOpen={setOpen} />
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[860px] text-left text-body-sm">
                <thead className="bg-ink-50 text-caption font-bold text-ink-600 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">{t("workspace.cols.priority")}</th>
                    <th scope="col" className="px-4 py-3">{t("workspace.cols.report")}</th>
                    <th scope="col" className="px-4 py-3">{t("workspace.cols.location")}</th>
                    <th scope="col" className="px-4 py-3">{t("workspace.cols.status")}</th>
                    <th scope="col" className="px-4 py-3">{t("workspace.cols.assigned")}</th>
                    <th scope="col" className="px-4 py-3">{t("workspace.cols.age")}</th>
                    <th scope="col" className="px-4 py-3 text-right">{t("workspace.cols.support")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {data.data.map((r) => (
                    <tr key={r.id} className="cursor-pointer transition-colors hover:bg-brand-50/50" onClick={() => setOpen(r.number)}>
                      <td className="px-4 py-3">
                        <PriorityBadge row={r} />
                      </td>
                      <td className="max-w-[22rem] px-4 py-3">
                        <button type="button" data-queue-row="" onClick={() => setOpen(r.number)} className="flex items-center gap-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
                          <CategoryGlyph iconKey={r.category.iconKey} group={r.category.group} size="sm" />
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-ink-900">{r.title}</span>
                            <span className="block text-caption text-ink-600">
                              #{r.number} · {r.category.name}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="max-w-[12rem] truncate px-4 py-3 text-ink-700">{r.location.adminUnit?.name ?? r.location.addressText ?? "—"}</td>
                      <td className="px-4 py-3">
                        <StatusPill status={r.status} size="sm" />
                      </td>
                      <td className="max-w-[12rem] truncate px-4 py-3 text-ink-700">{r.assignment ? (r.assignment.department?.name ?? r.assignment.institution.name) : <span className="text-ink-600">{t("workspace.assigned.unassigned")}</span>}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-ink-700">
                        {t("workspace.ageDays", { count: r.ageDays })}
                        {r.estimatedResolutionAt && (
                          <span className="mt-0.5 flex items-center gap-1 text-caption text-ink-600">
                            <CalendarClock className="size-3.5" aria-hidden="true" /> {formatDateShort(r.estimatedResolutionAt)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-ink-900 tabular">{r.support.net > 0 ? `+${r.support.net}` : r.support.net}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-ink-100 px-4 py-3 text-body-sm text-ink-700">
              <span>{t("workspace.pageInfo", { page: data.meta.page, pages: Math.max(1, data.meta.totalPages), total: data.meta.total })}</span>
              <span className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => set("strana", String(page - 1))}>
                  {t("actions.back")}
                </Button>
                <Button variant="secondary" size="sm" disabled={page >= data.meta.totalPages} onClick={() => set("strana", String(page + 1))}>
                  {t("actions.next")}
                </Button>
              </span>
            </div>
          </div>
        )}
      </div>
      <ReportSheet number={open} onClose={() => setOpen(null)} />
    </div>
  );
}

/** `/radni-prostor/ponovno-otvaranje`: citizens say a resolved problem is not fixed. */
export function ReopenComponent() {
  const { t } = useTranslation();
  const { city } = useWorkspaceCity();
  const list = useReopenRequests(city);
  const review = useReviewFeedback();
  const [notes, setNotes] = useState<Record<string, string>>({});
  return (
    <div>
      <title>{`${t("workspace.reopen")} · MojGrad.ba`}</title>
      <h1 className="text-h1 text-ink-900">{t("workspace.reopen")}</h1>
      <p className="mt-2 text-body-lg text-ink-700">{t("workspace.reopenLead")}</p>
      <div className="mt-6">
        {list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : !list.data ? (
          <Skeleton className="h-48 rounded-[28px]" />
        ) : list.data.data.length === 0 ? (
          <EmptyState icon={CheckCheck} title={t("workspace.reopenEmpty")} />
        ) : (
          <ul className="space-y-3">
            {list.data.data.map((f) => (
              <li key={f.feedbackId} className="surface-card p-5">
                <Link to={`/prijave/${f.report.number}`} className="text-body font-bold text-ink-900 hover:underline">
                  #{f.report.number} · {f.report.title}
                </Link>
                <p className="mt-1 text-caption text-ink-600">
                  {f.author.kind === "user" ? f.author.displayName : t("report.anonymous")} · {formatRelative(f.createdAt)}
                </p>
                {f.comment && <p className="mt-3 rounded-2xl bg-ink-50 p-3 text-body-sm whitespace-pre-line text-ink-800">{f.comment}</p>}
                <label className="mt-4 block text-body-sm font-bold text-ink-900" htmlFor={`note-${f.feedbackId}`}>
                  {t("workspace.reviewNote")}
                </label>
                <Textarea
                  id={`note-${f.feedbackId}`}
                  className="mt-2"
                  rows={2}
                  value={notes[f.feedbackId] ?? ""}
                  onChange={(e) => setNotes((n) => ({ ...n, [f.feedbackId]: e.target.value }))}
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  {(["ACCEPT", "DECLINE"] as const).map((outcome) => (
                    <Button
                      key={outcome}
                      variant={outcome === "ACCEPT" ? "primary" : "secondary"}
                      size="sm"
                      disabled={!notes[f.feedbackId]?.trim()}
                      loading={review.isPending && review.variables?.feedbackId === f.feedbackId && review.variables.body.outcome === outcome}
                      onClick={() =>
                        review.mutate(
                          { reportId: f.report.id, feedbackId: f.feedbackId, body: { outcome, note: notes[f.feedbackId]?.trim() ?? "" } },
                          { onSuccess: () => toast.success(t(outcome === "ACCEPT" ? "workspace.reopened" : "workspace.declined")) },
                        )
                      }
                    >
                      {t(outcome === "ACCEPT" ? "workspace.accept" : "workspace.decline")}
                    </Button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
