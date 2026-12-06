import { useState } from "react";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Roll {
  value: number;
  /** The number that is rolling out, until its animation ends. */
  previous: number | null;
  up: boolean;
}

/**
 * Rolls the number up or down when it changes (vote feedback). CSS keyframes instead of an animation
 * library, so the entry chunk stays small (docs/PERFORMANCE.md §1). The old number leaves as an
 * aria-hidden copy that is removed when its animation ends. Reduced motion (the OS setting or the in-app
 * preference) shortens both animations to an instant through the global rule in styles/index.css.
 */
export function AnimatedCount({ value, className }: { value: number; className?: string }) {
  // "Adjusting state when a prop changes" (react.dev): no refs, no effects.
  const [roll, setRoll] = useState<Roll>({ value, previous: null, up: true });
  if (value !== roll.value) setRoll({ value, previous: roll.value, up: value > roll.value });
  const rolling = roll.previous !== null;
  return (
    <span className={cn("inline-grid overflow-hidden", className)}>
      {roll.previous !== null && (
        <span
          key={`out-${roll.previous}`}
          aria-hidden="true"
          className={cn("tabular col-start-1 row-start-1", roll.up ? "animate-count-out-up" : "animate-count-out-down")}
          onAnimationEnd={() => setRoll((current) => ({ ...current, previous: null }))}
        >
          {formatNumber(roll.previous)}
        </span>
      )}
      <span
        key={roll.value}
        className={cn("tabular col-start-1 row-start-1", rolling && (roll.up ? "animate-count-in-up" : "animate-count-in-down"))}
      >
        {formatNumber(roll.value)}
      </span>
    </span>
  );
}
