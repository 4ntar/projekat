import { useId } from "react";
import { cn } from "@/lib/utils";
import { MARK_PATH } from "./mark-path";

/**
 * The brand mark (ADR 025): the owner's own drawing of a tree whose crown holds a home, its trunk bending
 * down to the ground line, traced onto the 32 × 32 grid (`mark-path.ts`, which
 * apps/web/scripts/generate-icons.mjs also renders into the icons and the e-mail logo). White on the
 * app-icon tile in the Fairy gradient, where the home shows the tile through the crown, or the gradient on
 * a white tile (`inverse`) (docs/DESIGN_SYSTEM.md §1.1, §1.5).
 */
export function BrandMark({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  const id = useId().replaceAll(":", "");
  const gradient = `url(#${id}-tile)`;
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} aria-hidden="true" focusable="false">
      <defs>
        {/* User space: one gradient across the tile, also where it fills the mark (inverse). */}
        <linearGradient id={`${id}-tile`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="32" y2="32">
          <stop offset="0" stopColor="var(--color-brand-500)" />
          <stop offset=".6" stopColor="var(--color-iris-500)" />
          <stop offset="1" stopColor="var(--color-aqua-400)" />
        </linearGradient>
        <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-white)" stopOpacity=".28" />
          <stop offset=".5" stopColor="var(--color-white)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={inverse ? "var(--color-white)" : gradient} />
      <path d={MARK_PATH} fill={inverse ? gradient : "var(--color-white)"} />
      {/* The sheen goes last: invisible on the white mark, it lights the home like the tile around it. */}
      {!inverse && <rect width="32" height="32" rx="9" fill={`url(#${id}-sheen)`} />}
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
