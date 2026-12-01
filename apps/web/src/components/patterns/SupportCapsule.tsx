import { cn } from "@/lib/utils";
import { ArrowBigDown, ArrowBigUp } from "lucide-react";
import * as m from "motion/react-m";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AnimatedCount } from "./AnimatedCount";

export type VoteValue = 1 | -1 | null;

interface SupportCapsuleProps {
  up: number;
  down: number;
  myVote: VoteValue;
  /** Called with the next vote (toggling the same value removes it). Omit for read-only. */
  onVote?: (next: VoteValue) => void;
  /** Why voting is unavailable (guest, author, closed): a tooltip on hover/focus, a toast on tap. */
  disabledReason?: string;
  size?: "sm" | "md";
  className?: string;
}

/**
 * "Podržavam / Nije prioritet". Two toggle buttons with aria-pressed and a polite live region
 * for the count. Copy explains that a vote is about priority, not authenticity (spec §12).
 */
export function SupportCapsule({ up, down, myVote, onVote, disabledReason, size = "md", className }: SupportCapsuleProps) {
  const { t } = useTranslation();
  const tipId = useId();
  const net = up - down;
  const interactive = !!onVote && !disabledReason;
  const h = size === "sm" ? "h-9" : "h-11";
  const describedBy = disabledReason ? tipId : undefined;

  const toggle = (value: 1 | -1) => {
    // Touch has no hover: tapping a disabled vote explains why instead of doing nothing.
    if (!interactive) {
      if (disabledReason) toast(disabledReason, { id: "vote-disabled" });
      return;
    }
    onVote?.(myVote === value ? null : value);
  };

  const capsule = (
    <div
      role="group"
      aria-label={t("support.net")}
      className={cn(
        "relative z-10 inline-flex items-center rounded-full border bg-surface",
        myVote === 1 ? "border-brand-200" : "border-ink-200",
        className,
      )}
    >
      <button
        type="button"
        data-key-action={size === "md" || undefined}
        aria-pressed={myVote === 1}
        aria-disabled={!interactive || undefined}
        aria-describedby={describedBy}
        title={disabledReason ? undefined : t("support.explain")}
        onClick={() => toggle(1)}
        className={cn(
          h,
          "group/up inline-flex items-center gap-1.5 rounded-l-full pr-2.5 pl-3 text-body-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
          myVote === 1 ? "bg-brand-50 text-brand-800" : "text-foreground",
          interactive ? "hover:bg-brand-50" : "cursor-default",
        )}
      >
        <m.span
          key={myVote === 1 ? "on" : "off"}
          initial={myVote === 1 ? { scale: 0.7 } : false}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 600, damping: 30 }}
          className="inline-flex"
        >
          <ArrowBigUp className={cn("size-5", myVote === 1 && "fill-current")} aria-hidden="true" />
        </m.span>
        <span className="sr-only">{t("support.upvote")}</span>
        <AnimatedCount value={net} />
      </button>
      <span aria-hidden="true" className="h-5 w-px bg-ink-200" />
      <button
        type="button"
        data-key-action={size === "md" || undefined}
        aria-pressed={myVote === -1}
        aria-disabled={!interactive || undefined}
        aria-describedby={describedBy}
        title={disabledReason ? undefined : t("support.downvote")}
        onClick={() => toggle(-1)}
        className={cn(
          h,
          "inline-flex aspect-square items-center justify-center rounded-r-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
          myVote === -1 ? "bg-ink-100 text-ink-900" : "text-muted-foreground",
          interactive ? "hover:bg-ink-100" : "cursor-default",
        )}
      >
        <ArrowBigDown className={cn("size-5", myVote === -1 && "fill-current")} aria-hidden="true" />
        <span className="sr-only">{t("support.downvote")}</span>
      </button>
      <span className="sr-only" aria-live="polite">
        {t("support.net")}: {net}
      </span>
    </div>
  );

  if (!disabledReason) return capsule;
  // CSS-only tooltip (no popper library in the bundle): shown on hover and keyboard focus.
  return (
    <span className="group/tip relative inline-flex">
      {capsule}
      <span
        role="tooltip"
        id={tipId}
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-max max-w-56 -translate-x-1/2 rounded-xl bg-ink-900 px-3 py-1.5 text-center text-caption font-semibold text-white opacity-0 shadow-lg transition-opacity duration-150 group-focus-within/tip:opacity-100 group-hover/tip:opacity-100"
      >
        {disabledReason}
      </span>
    </span>
  );
}
