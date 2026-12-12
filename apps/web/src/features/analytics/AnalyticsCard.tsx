import { BarChart3, Table2 } from "lucide-react";
import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import "@/i18n/areas/analytics";

/** A white analytics card led by its title and an optional one-sentence takeaway (DESIGN_SYSTEM §12.6). */
export function AnalyticsCard({ title, takeaway, children, className, action }: { title: string; takeaway?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("surface-card p-5 sm:p-6", className)}>
      {/* Wraps at 320 px: the title and the table toggle together are wider than a phone at 400 % zoom. */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={id} className="text-h3 text-ink-900">
            {title}
          </h2>
          {takeaway && <p className="mt-1 text-body-sm text-ink-700">{takeaway}</p>}
        </div>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** Switches a chart card between the chart and a table with the same numbers. */
export function TableToggle({ table, onToggle }: { table: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={table}
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-caption font-bold text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
    >
      {table ? <BarChart3 className="size-4" aria-hidden="true" /> : <Table2 className="size-4" aria-hidden="true" />}
      {table ? t("analytics.showChart") : t("analytics.showTable")}
    </button>
  );
}
