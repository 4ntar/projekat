import { useId } from "react";
import { cn } from "@/lib/utils";

/** The swoosh: a sweep that opens into a leaf (cleaning up, green city). Mirrored in apps/web/scripts/generate-icons.mjs. */
export const SWOOSH_PATH =
  "M4 17.2C7.6 22.6 12.6 24.6 17.6 23.4C23.6 22 27.4 15.6 27.8 5.4C21.6 6.4 17.4 9.6 15.6 14.6C14.6 17.4 13.2 19.4 10.6 19.8C8.4 20.1 6.2 19.2 4 17.2ZM16.6 20.6C19.4 16.4 22.4 12 25.6 8C21.6 11.2 18.6 15.4 16.6 20.6Z";
/** A four-point sparkle above the sweep: the clean result. */
export const SPARKLE_PATH = "M9 6Q9.61 8.79 12.4 9.4Q9.61 10.01 9 12.8Q8.39 10.01 5.6 9.4Q8.39 8.79 9 6Z";

/**
 * The brand mark (owner's brief 2026-12-06: "a swoosh, cleaning, eco"): a swoosh that sweeps up and
 * opens into a leaf with its vein, and a sparkle, on the app-icon tile in the Fairy gradient
 * (docs/DESIGN_SYSTEM.md §1.1, §1.5).
 */
export function BrandMark({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  const id = useId().replaceAll(":", "");
  const ink = inverse ? `url(#${id}-tile)` : "var(--color-white)";
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-brand-500)" />
          <stop offset=".6" stopColor="var(--color-iris-500)" />
          <stop offset="1" stopColor="var(--color-aqua-400)" />
        </linearGradient>
        <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-white)" stopOpacity=".28" />
          <stop offset=".5" stopColor="var(--color-white)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={inverse ? "var(--color-white)" : `url(#${id}-tile)`} />
      {!inverse && <rect width="32" height="32" rx="9" fill={`url(#${id}-sheen)`} />}
      <path fillRule="evenodd" d={SWOOSH_PATH} fill={ink} />
      <path d={SPARKLE_PATH} fill={ink} />
    </svg>
  );
}

export function Wordmark({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  return (
    <span
      className={cn(
        "font-display text-[1.25rem] leading-none font-extrabold tracking-[-0.035em]",
        inverse ? "text-white" : "text-ink-900",
        className,
      )}
    >
      mojgrad<span className={inverse ? "text-brand-200" : "text-brand-600"}>.ba</span>
    </span>
  );
}

export function Logo({ className, inverse = false, compact = false }: { className?: string; inverse?: boolean; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark inverse={inverse} />
      {!compact && <Wordmark inverse={inverse} />}
      <span className="sr-only">MojGrad.ba</span>
    </span>
  );
}
