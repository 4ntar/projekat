// Pieces shared by the queue and the command centre: the priority badge, the compact report row and the KPI tile.
import type { WorkspaceReportRow } from "@mojgrad/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { CategoryGlyph } from "@/components/patterns/CategoryGlyph";
import { StatusPill } from "@/components/patterns/StatusPill";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import "@/i18n/areas/workspace";

const BAND_TONE: Record<string, string> = {
  CRITICAL: "bg-coral-600 text-white",
  HIGH: "bg-orange-700 text-white", // 5.9:1; Orange 500 with white was 2.9:1
  MEDIUM: "bg-amber-100 text-amber-700",
  LOW: "bg-ink-100 text-ink-700",
};

export function PriorityBadge({ row }: { row: WorkspaceReportRow }) {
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

/**
 * Compact report row (the command centre's lists; the queue below `lg`, where its table would be cut off).
 * `detail` replaces the age at the end of the second line (the overdue list says how late the report is).
 */
export function QueueRow({ row: r, onOpen, detail }: { row: WorkspaceReportRow; onOpen: (number: number) => void; detail?: string }) {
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
          #{r.number} · {r.location.adminUnit?.name ?? r.location.addressText ?? "—"} · {detail ?? t("workspace.ageDays", { count: r.ageDays })}
        </span>
        <StatusPill status={r.status} size="sm" className="mt-1.5 sm:hidden" />
      </span>
      <StatusPill status={r.status} size="sm" className="hidden shrink-0 sm:inline-flex" />
    </button>
  );
}

export function Tile({ icon, label, value, to, tone }: { icon: ReactNode; label: string; value: number | undefined; to: string; tone: string }) {
  return (
    <Link to={to} className="surface-card group flex flex-col gap-3 p-5 transition-[transform,box-shadow] duration-200 outline-none hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-brand-300">
      <span className={cn("flex size-10 items-center justify-center rounded-2xl", tone)}>{icon}</span>
      <span className="text-body-sm font-bold text-ink-700">{label}</span>
      {value === undefined ? <Skeleton className="h-10 w-16 rounded-xl" /> : <span className="text-kpi text-ink-900 tabular">{formatNumber(value)}</span>}
    </Link>
  );
}
