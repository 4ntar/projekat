import { useId } from "react";
import { cn } from "@/lib/utils";

// The tree-and-home mark on a 32 × 32 grid (ADR 025). Mirrored in apps/web/scripts/generate-icons.mjs,
// which also renders the e-mail logo: keep them identical.
/** The crown: four overlapping circles, [cx, cy, r]. */
export const CROWN_CIRCLES = [
  [16, 10.8, 6.8],
  [10.9, 15, 5],
  [21.1, 15, 5],
  [16, 15.8, 5],
] as const;
/** The home in the crown, painted in the tile's colour so it reads as a cut-out. */
export const HOME_PATH = "M17 9.8L19.9 12.5H18.9V16.4H15.1V12.5H14.1Z";
/** The home's window, in the mark's colour again. */
export const WINDOW_PATH = "M16.2 13.5H17.8V15.1H16.2Z";
/** The trunk that turns into a path along the ground, then the ground line: one stroke, 2.4 wide. */
export const TRUNK_PATH = "M16 19.6C16 22 13.4 22.2 13.4 24.5C13.4 26.2 15.2 26.8 17.4 26.8M7.6 26.8H24.4";

/**
 * The brand mark (owner's brief 2026-12-11): a tree whose crown holds a home, with a trunk that becomes
 * a path on the ground, for a greener neighbourhood to live in. White on the app-icon tile in the Fairy
 * gradient, or the gradient on a white tile (`inverse`) (docs/DESIGN_SYSTEM.md §1.1, §1.5).
 */
export function BrandMark({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  const id = useId().replaceAll(":", "");
  const gradient = `url(#${id}-tile)`;
  const ink = inverse ? gradient : "var(--color-white)";
  const tile = inverse ? "var(--color-white)" : gradient;
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} aria-hidden="true" focusable="false">
      <defs>
        {/* User space, so the tile and the home cut-out take the same colour at the same spot. */}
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
      <rect width="32" height="32" rx="9" fill={tile} />
      {CROWN_CIRCLES.map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill={ink} />
      ))}
      <path d={HOME_PATH} fill={tile} />
      <path d={WINDOW_PATH} fill={ink} />
      <path d={TRUNK_PATH} fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      {/* The sheen goes last: invisible on the white mark, it lights the cut-out like the tile around it. */}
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
