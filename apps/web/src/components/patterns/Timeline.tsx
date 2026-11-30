import type { ReportStatus } from "@mojgrad/shared";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/lib/format";
import { STATUS_META } from "@/lib/status";

export interface TimelineEntry {
  id: string;
  status: ReportStatus;
  at: string;
  actor: string;
  reason?: string | null;
  official?: boolean;
  evidence?: { id: string; src: string; alt: string }[];
}

/**
 * The report "journey": a vertical timeline citizens can follow (spec §10). The connector stops at
 * the current step; the next expected step is shown faintly.
 */
export function Timeline({ entries, next, className }: { entries: TimelineEntry[]; next?: ReportStatus | null; className?: string }) {
  const { t } = useTranslation();
  return (
    <ol className={cn("relative", className)}>
      {entries.map((entry, i) => {
        const meta = STATUS_META[entry.status];
        const Icon = meta.icon;
        const isLast = i === entries.length - 1 && !next;
        return (
          <li key={entry.id} className="relative flex gap-4 pb-7 last:pb-0">
            {!isLast && <span aria-hidden="true" className="absolute top-9 bottom-1 left-[17px] w-0.5 rounded-full bg-ink-200" />}
            <span className={cn("relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full text-white ring-4 ring-surface", meta.solid)}>
              <Icon className="size-[18px]" aria-hidden="true" strokeWidth={2.25} />
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <p className="text-body-sm font-semibold text-foreground">{t(`status.${entry.status}`)}</p>
              <p className="mt-0.5 text-caption text-muted-foreground">
                {entry.actor} · <time dateTime={entry.at}>{formatDateTime(entry.at)}</time>
              </p>
              {entry.reason && (
                <p
                  className={cn(
                    "mt-2 rounded-md px-3 py-2 text-body-sm whitespace-pre-line",
                    entry.official ? "border border-cream-200 bg-surface-warm" : "bg-surface-muted",
                  )}
                >
                  {entry.reason}
                </p>
              )}
              {!!entry.evidence?.length && (
                <ul className="mt-2 flex gap-2">
                  {entry.evidence.map((img) => (
                    <li key={img.id} className="size-16 overflow-hidden rounded-md bg-ink-100">
                      <img src={img.src} alt={img.alt} className="size-full object-cover" loading="lazy" />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        );
      })}
      {next && (
        <li className="relative flex gap-4">
          {/* Only the marker is faded: dimming the text would drop it below 4.5:1. */}
          <span className="relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-ink-300 bg-surface opacity-70" aria-hidden="true" />
          <div className="pt-1.5">
            <p className="text-body-sm text-muted-foreground">
              {t("report.nextStep")} <span className="font-semibold text-foreground">{t(`status.${next}`)}</span>
            </p>
          </div>
        </li>
      )}
    </ol>
  );
}
