import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * The "Most" mark: a bridge arch with a pin at the keystone, a bridge between residents and
 * the people who look after the city (docs/DESIGN_SYSTEM.md §1.1, §1.5). v2 sets it on an
 * app-icon tile in the Fairy gradient.
 */
export function ArchMark({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  const id = useId().replaceAll(":", "");
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-brand-500)" />
          <stop offset=".6" stopColor="var(--color-iris-500)" />
          <stop offset="1" stopColor="var(--color-aqua-400)" />
        </linearGradient>
        <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".28" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={inverse ? "#fff" : `url(#${id}-tile)`} />
      {!inverse && <rect width="32" height="32" rx="9" fill={`url(#${id}-sheen)`} />}
      {/* a map pin whose window is a bridge arch: place + the bridge between residents and the city */}
      <path
        fillRule="evenodd"
        d="M16 27.6c-1.1 0-8.9-9-8.9-15a8.9 8.9 0 0 1 17.8 0c0 6-7.8 15-8.9 15ZM12.4 16.6v-3.3a3.6 3.6 0 0 1 7.2 0v3.3Z"
        fill={inverse ? `url(#${id}-tile)` : "#fff"}
      />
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
      <ArchMark inverse={inverse} />
      {!compact && <Wordmark inverse={inverse} />}
      <span className="sr-only">MojGrad.ba</span>
    </span>
  );
}
