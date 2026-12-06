import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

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
