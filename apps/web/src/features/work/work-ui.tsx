// Shared presentation for field tasks: the state pill (icon + label, never colour alone), the due line and
// the strip of completion photos. Class strings are static so Tailwind can see them.
import type { ImageRef, WorkTaskState } from "@mojgrad/shared";
import { isWorkTaskOverdue } from "@mojgrad/shared";
import { AlarmClock, Ban, CalendarClock, CircleCheckBig, ClipboardList, Hourglass, Undo2, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import "@/i18n/areas/work";

export const WORK_STATE_META: Readonly<Record<WorkTaskState, { icon: LucideIcon; pill: string }>> = {
  OPEN: { icon: ClipboardList, pill: "bg-iris-100 text-iris-700" },
  RETURNED: { icon: Undo2, pill: "bg-warning-tint text-warning-fg" },
  SUBMITTED: { icon: Hourglass, pill: "bg-aqua-100 text-aqua-700" },
  APPROVED: { icon: CircleCheckBig, pill: "bg-success-tint text-success-fg" },
  CANCELLED: { icon: Ban, pill: "bg-ink-100 text-ink-700" },
};

export function WorkStatePill({ state, className }: { state: WorkTaskState; className?: string }) {
  const { t } = useTranslation();
  const meta = WORK_STATE_META[state];
  const Icon = meta.icon;
  return (
    <span className={cn("inline-flex h-7 w-fit items-center gap-1.5 rounded-full px-2.5 text-body-sm font-semibold whitespace-nowrap [&_svg]:size-4", meta.pill, className)}>
      <Icon aria-hidden="true" strokeWidth={2.25} />
      {t(`work.states.${state}`)}
    </span>
  );
}

/** „Rok: …", in danger colours with an alarm icon once an active task is past it. */
export function DueLine({ task, now, className }: { task: { state: WorkTaskState; dueAt: string | null }; now: Date; className?: string }) {
  const { t } = useTranslation();
  if (!task.dueAt) return null;
  const overdue = isWorkTaskOverdue(task, now);
  const Icon = overdue ? AlarmClock : CalendarClock;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-caption font-semibold", overdue ? "text-danger-fg" : "text-ink-700", className)}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {t(overdue ? "work.overdue" : "work.due", { date: formatDateTime(task.dueAt) })}
    </span>
  );
}

/** Thumbnails that open the full photo in a new tab. */
export function PhotoStrip({ photos, altKey = "work.photoAlt", className }: { photos: ImageRef[]; altKey?: "work.photoAlt" | "work.task.reportPhotoAlt"; className?: string }) {
  const { t } = useTranslation();
  if (!photos.length) return null;
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {photos.map((p, i) => {
        const full = p.urls["1600"] ?? p.urls["800"] ?? p.urls["400"];
        const thumb = p.urls["400"] ?? p.urls["800"] ?? full;
        return (
          <li key={p.id}>
            <a
              href={full}
              target="_blank"
              rel="noopener"
              className="block size-24 overflow-hidden rounded-2xl bg-ink-100 outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300 sm:size-28"
            >
              <img
                src={thumb}
                alt={p.alt || t(altKey, { n: i + 1 })}
                width={p.width}
                height={p.height}
                loading="lazy"
                decoding="async"
                style={{ backgroundImage: `url(${p.placeholder})`, backgroundSize: "cover" }}
                className="size-full object-cover"
              />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
