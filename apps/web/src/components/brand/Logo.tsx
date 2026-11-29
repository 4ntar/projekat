import { cn } from "@/lib/utils";

/**
 * The "Most" mark: a bridge arch with a pin at the keystone, a bridge between residents and
 * the people who look after the city (docs/DESIGN_SYSTEM.md §1.1, §1.5).
 */
export function ArchMark({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" className={inverse ? "fill-white" : "fill-green-900"} />
      {/* humped deck (Stari most), arch beneath, river banks, and a map pin resting on the crown */}
      <g fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={inverse ? "stroke-green-900" : "stroke-white"}>
        <path d="M5.5 17.5Q16 12.8 26.5 17.5" />
        <path d="M9 25.5c0-4.3 3.1-7.6 7-7.6s7 3.3 7 7.6" />
        <path d="M5 25.5h4M23 25.5h4" />
      </g>
      <path
        d="M16 13.4c-2.5-2.6-3.7-4.5-3.7-5.9a3.7 3.7 0 0 1 7.4 0c0 1.4-1.2 3.3-3.7 5.9Z"
        className={inverse ? "fill-green-600" : "fill-green-300"}
      />
    </svg>
  );
}

export function Wordmark({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  return (
    <span
      className={cn(
        "font-display text-[1.1875rem] leading-none font-extrabold tracking-[-0.02em]",
        inverse ? "text-white" : "text-green-900",
        className,
      )}
    >
      mojgrad<span className={cn("font-bold", inverse ? "text-green-300" : "text-green-600")}>.ba</span>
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
