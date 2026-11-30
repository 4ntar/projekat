import { useId } from "react";
import { cn } from "@/lib/utils";

// CSS-only 3D (perspective + preserve-3d), no WebGL bundle: a handful of composited layers
// that turn slowly. Every shape is decorative (aria-hidden) and freezes under reduced motion.

const PIN_PATH = "M32 78C29.6 78 10 53.4 10 33a22 22 0 0 1 44 0c0 20.4-19.6 45-22 45Z";

/** The brand map pin, extruded from stacked layers so it reads as a solid while it turns. */
export function Pin3D({ className, layers = 14 }: { className?: string; layers?: number }) {
  const id = useId().replaceAll(":", "");
  return (
    <div className={cn("[perspective:900px]", className)} aria-hidden="true">
      <div className="preserve-3d relative size-full animate-spin-y">
        {Array.from({ length: layers }, (_, i) => {
          const front = i === layers - 1;
          const back = i === 0;
          return (
            <svg
              key={i}
              viewBox="0 0 64 80"
              className="absolute inset-0 size-full"
              style={{ transform: `translateZ(${(i - layers / 2) * 1.3}px)` }}
            >
              {front && (
                <defs>
                  <linearGradient id={`${id}-f`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="var(--color-brand-400)" />
                    <stop offset=".55" stopColor="var(--color-iris-400)" />
                    <stop offset="1" stopColor="var(--color-aqua-300)" />
                  </linearGradient>
                  <radialGradient id={`${id}-g`} cx=".32" cy=".22" r=".5">
                    <stop offset="0" stopColor="#fff" stopOpacity=".85" />
                    <stop offset="1" stopColor="#fff" stopOpacity="0" />
                  </radialGradient>
                </defs>
              )}
              <path
                d={PIN_PATH}
                fill={front ? `url(#${id}-f)` : back ? "var(--color-iris-700)" : i % 2 ? "var(--color-brand-700)" : "var(--color-iris-700)"}
              />
              {front && <path d={PIN_PATH} fill={`url(#${id}-g)`} />}
              {(front || back) && <circle cx="32" cy="33" r="9" fill="#fff" />}
            </svg>
          );
        })}
      </div>
    </div>
  );
}

const ORB_FILLS = {
  brand:
    "radial-gradient(circle at 32% 26%, #fff 0%, var(--color-brand-200) 10%, var(--color-brand-400) 34%, var(--color-iris-500) 68%, var(--color-iris-800) 100%)",
  aqua: "radial-gradient(circle at 32% 26%, #fff 0%, var(--color-aqua-100) 12%, var(--color-aqua-300) 38%, var(--color-iris-400) 78%, var(--color-iris-700) 100%)",
  coral:
    "radial-gradient(circle at 32% 26%, #fff 0%, var(--color-coral-100) 12%, var(--color-coral-400) 40%, var(--color-brand-500) 80%, var(--color-brand-800) 100%)",
} as const;

/** Glossy sphere lit from the top left, floating gently. */
export function Orb({ className, tone = "brand" }: { className?: string; tone?: keyof typeof ORB_FILLS }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-float rounded-full", className)}
      style={{
        background: ORB_FILLS[tone],
        boxShadow:
          "inset -10px -16px 36px rgb(30 39 105 / 0.35), inset 8px 8px 22px rgb(255 255 255 / 0.45), 0 28px 50px -22px rgb(61 19 107 / 0.55)",
      }}
    />
  );
}

const RING_MASK = "radial-gradient(farthest-side, transparent 58%, #000 59.5%)";

/** A thick gradient ring (stacked discs) tumbling in space. */
export function Ring3D({ className, layers = 9 }: { className?: string; layers?: number }) {
  return (
    <div className={cn("[perspective:800px]", className)} aria-hidden="true">
      <div className="preserve-3d relative size-full animate-tumble">
        {Array.from({ length: layers }, (_, i) => (
          <div
            key={i}
            className="absolute inset-0 rounded-full"
            style={{
              transform: `translateZ(${(i - layers / 2) * 1.6}px)`,
              background:
                i === layers - 1
                  ? "conic-gradient(from 210deg, var(--color-aqua-300), var(--color-iris-400), var(--color-brand-400), var(--color-coral-300), var(--color-aqua-300))"
                  : "conic-gradient(from 210deg, var(--color-aqua-500), var(--color-iris-600), var(--color-brand-600), var(--color-coral-500), var(--color-aqua-500))",
              WebkitMask: RING_MASK,
              mask: RING_MASK,
            }}
          />
        ))}
      </div>
    </div>
  );
}

/** Frosted glass cube with rounded faces. */
export function GlassCube({ className, size = 72 }: { className?: string; size?: number }) {
  const half = size / 2;
  const faces = [
    `rotateY(0deg) translateZ(${half}px)`,
    `rotateY(90deg) translateZ(${half}px)`,
    `rotateY(180deg) translateZ(${half}px)`,
    `rotateY(-90deg) translateZ(${half}px)`,
    `rotateX(90deg) translateZ(${half}px)`,
    `rotateX(-90deg) translateZ(${half}px)`,
  ];
  return (
    <div className={cn("[perspective:700px]", className)} style={{ width: size, height: size }} aria-hidden="true">
      <div className="preserve-3d relative size-full animate-tumble [animation-duration:34s]">
        {faces.map((transform, i) => (
          <div
            key={transform}
            className="absolute inset-0 rounded-[22%] border border-white/70"
            style={{
              transform,
              background:
                i % 2
                  ? "linear-gradient(135deg, rgb(255 255 255 / 0.65), rgb(111 136 252 / 0.28))"
                  : "linear-gradient(135deg, rgb(255 255 255 / 0.7), rgb(161 99 247 / 0.3))",
            }}
          />
        ))}
      </div>
    </div>
  );
}

/** Pre-composed hero scene: the pin in the middle, satellites around it. */
export function HeroScene({ className }: { className?: string }) {
  return (
    <div className={cn("relative", className)} aria-hidden="true">
      <div className="absolute inset-[16%] rounded-full bg-[radial-gradient(closest-side,rgb(255_255_255/0.9),transparent)]" />
      <Ring3D className="absolute top-[6%] left-[4%] size-[32%]" />
      <Orb className="absolute top-[12%] right-[10%] size-[15%]" tone="aqua" />
      <Orb className="absolute bottom-[14%] left-[12%] size-[11%] [animation-delay:-3s]" tone="coral" />
      <GlassCube className="absolute right-[8%] bottom-[18%]" size={56} />
      <Pin3D className="absolute top-1/2 left-1/2 h-[54%] w-[43%] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_30px_40px_rgb(61_19_107/0.35)]" />
    </div>
  );
}
