import { cn } from "@/lib/utils";

// Film grain keeps large gradients from banding on 8-bit screens. Tiny inline SVG, no request.
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .55 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

interface AuroraProps {
  className?: string;
  /** "vivid" for onboarding and auth, "soft" as a glow behind app pages. */
  intensity?: "soft" | "vivid";
  /** Fixed to the viewport instead of the nearest positioned ancestor. */
  fixed?: boolean;
}

/**
 * A slowly turning, blurred colour field in the Fairy palette (owner's request: a rotating
 * blur gradient). Only `transform` animates, so it runs on the compositor; the light pools are
 * radial gradients (no filter) and only the swirl uses one blur. Static with reduced motion.
 */
export function Aurora({ className, intensity = "soft", fixed = false }: AuroraProps) {
  const vivid = intensity === "vivid";
  return (
    <div aria-hidden="true" className={cn("pointer-events-none inset-0 -z-10 overflow-hidden", fixed ? "fixed" : "absolute", className)}>
      {/* swirl: a conic gradient spinning behind everything */}
      <div
        className={cn(
          "absolute top-[38%] left-1/2 aspect-square -translate-x-1/2 -translate-y-1/2",
          vivid ? "w-[min(115vmax,1500px)] opacity-60" : "w-[min(95vmax,1200px)] opacity-30",
        )}
      >
        <div
          className="size-full animate-aurora rounded-full blur-[72px] will-change-transform"
          style={{
            background:
              "conic-gradient(from 0deg, var(--color-brand-400), var(--color-iris-400), var(--color-aqua-300), var(--color-coral-300), var(--color-brand-400))",
          }}
        />
      </div>
      {/* drifting light pools */}
      <div
        className={cn(
          "absolute -top-[18%] -left-[12%] size-[70vmax] max-h-[1100px] max-w-[1100px] animate-drift rounded-full",
          vivid ? "opacity-80" : "opacity-50",
        )}
        style={{ background: "radial-gradient(closest-side, rgb(161 99 247 / 0.42), transparent)" }}
      />
      <div
        className={cn(
          "absolute top-[8%] -right-[16%] size-[60vmax] max-h-[950px] max-w-[950px] animate-drift rounded-full [animation-delay:-6s] [animation-duration:22s]",
          vivid ? "opacity-80" : "opacity-45",
        )}
        style={{ background: "radial-gradient(closest-side, rgb(69 227 255 / 0.4), transparent)" }}
      />
      <div
        className={cn(
          "absolute -bottom-[22%] left-[18%] size-[58vmax] max-h-[900px] max-w-[900px] animate-drift rounded-full [animation-delay:-11s] [animation-duration:26s]",
          vivid ? "opacity-70" : "opacity-35",
        )}
        style={{ background: "radial-gradient(closest-side, rgb(255 117 130 / 0.32), transparent)" }}
      />
      {/* veil keeps text contrast predictable over the colour field */}
      <div className={cn("absolute inset-0", vivid ? "bg-canvas/35" : "bg-canvas/55")} />
      <div className="absolute inset-0 opacity-[0.07] mix-blend-multiply" style={{ backgroundImage: GRAIN }} />
    </div>
  );
}
