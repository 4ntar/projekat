import { cn } from "@/lib/utils";
import { ArrowBigDown, ArrowBigUp } from "lucide-react";
import * as m from "motion/react-m";
import { useTranslation } from "react-i18next";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AnimatedCount } from "./AnimatedCount";

export type VoteValue = 1 | -1 | null;

interface SupportCapsuleProps {
  up: number;
  down: number;
  myVote: VoteValue;
  /** Called with the next vote (toggling the same value removes it). Omit for read-only. */
  onVote?: (next: VoteValue) => void;
  /** Why voting is unavailable (guest, author, closed). Shown as the button title and tooltip. */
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
  const net = up - down;
  const interactive = !!onVote && !disabledReason;
  const h = size === "sm" ? "h-9" : "h-11";

  const toggle = (value: 1 | -1) => {
    if (!interactive) return;
    onVote?.(myVote === value ? null : value);
  };

  const capsule = (
    <div
      role="group"
      aria-label={t("support.net")}
      className={cn(
        "relative z-10 inline-flex items-center rounded-full border bg-surface",
        myVote === 1 ? "border-green-200" : "border-moss-200",
        className,
      )}
    >
      <button
        type="button"
        aria-pressed={myVote === 1}
        aria-disabled={!interactive || undefined}
        title={disabledReason ?? t("support.explain")}
        onClick={() => toggle(1)}
        className={cn(
          h,
          "group/up inline-flex items-center gap-1.5 rounded-l-full pr-2.5 pl-3 text-body-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
          myVote === 1 ? "bg-green-50 text-green-800" : "text-foreground",
          interactive ? "hover:bg-green-50" : "cursor-default",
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
      <span aria-hidden="true" className="h-5 w-px bg-moss-200" />
      <button
        type="button"
        aria-pressed={myVote === -1}
        aria-disabled={!interactive || undefined}
        title={disabledReason ?? t("support.downvote")}
        onClick={() => toggle(-1)}
        className={cn(
          h,
          "inline-flex aspect-square items-center justify-center rounded-r-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
          myVote === -1 ? "bg-moss-100 text-moss-900" : "text-muted-foreground",
          interactive ? "hover:bg-moss-100" : "cursor-default",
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
  return (
    <Tooltip>
      <TooltipTrigger asChild>{capsule}</TooltipTrigger>
      <TooltipContent>{disabledReason}</TooltipContent>
    </Tooltip>
  );
}
