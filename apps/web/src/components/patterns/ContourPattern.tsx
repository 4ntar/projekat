import { cn } from "@/lib/utils";

/**
 * Faint topographic contour lines, a nod to BiH's valleys and hills. Used only where it serves
 * a purpose: empty media slots, auth panels, the 404 page (DESIGN_SYSTEM §1.1).
 */
export function ContourPattern({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 300"
      preserveAspectRatio="xMidYMid slice"
      className={cn("pointer-events-none absolute inset-0 size-full", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M-20 262c80-40 140 20 220-20s140-50 220-10" />
      <path d="M-20 232c70-40 130 20 210-20s140-50 230-10" />
      <path d="M-20 202c60-40 120 20 200-20s140-50 240-10" />
      <path d="M-20 172c50-40 110 20 190-20s140-50 250-10" />
      <path d="M118 74c40-30 120-30 150 0s-20 60-70 55-110-25-80-55Z" />
      <path d="M146 82c25-18 75-18 95 2s-15 32-45 30-70-14-50-32Z" />
      <path d="M176 88c12-8 34-8 44 2s-8 14-22 13-32-7-22-15Z" />
    </svg>
  );
}
