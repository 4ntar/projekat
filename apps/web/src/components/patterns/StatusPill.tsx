import type { ReportStatus } from "@mojgrad/shared";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { STATUS_META } from "@/lib/status";

interface StatusPillProps {
  status: ReportStatus;
  size?: "sm" | "md";
  /** `overlay` adds separation for use on top of photos. */
  tone?: "default" | "overlay";
  className?: string;
}

/** Icon + label + colour: status is never conveyed by colour alone (WCAG 1.4.1). */
export function StatusPill({ status, size = "md", tone = "default", className }: StatusPillProps) {
  const { t } = useTranslation();
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-full font-semibold whitespace-nowrap",
        size === "sm" ? "h-6 px-2 text-caption [&_svg]:size-3.5" : "h-7 px-2.5 text-body-sm [&_svg]:size-4",
        meta.pill,
        tone === "overlay" && "shadow-sm ring-1 ring-black/5",
        className,
      )}
    >
      <Icon aria-hidden="true" strokeWidth={2.25} />
      {t(`status.${status}`)}
    </span>
  );
}
