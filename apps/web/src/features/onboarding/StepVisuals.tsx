// Illustrated mock-ups for the onboarding steps. They show how the app works; none of the
// numbers or names are data (the card carries an "Ilustracija" tag for that reason).
import * as m from "motion/react-m";
import { Check, Heart, MapPin } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CategoryGlyph } from "@/components/patterns/CategoryGlyph";
import { AnimatedCount } from "@/components/patterns/AnimatedCount";
import { useLessMotion } from "@/features/preferences/motion";
import { cn } from "@/lib/utils";

const spring = { type: "spring", stiffness: 380, damping: 26 } as const;

function Frame({ children, className, dark = false }: { children: ReactNode; className?: string; dark?: boolean }) {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        "relative size-full overflow-hidden rounded-[32px] shadow-xl ring-1",
        dark ? "bg-ink-900 ring-white/10" : "bg-white ring-ink-900/5",
        className,
      )}
    >
      {children}
      <span
        className={cn(
          "absolute right-3 bottom-3 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
          dark ? "bg-white/10 text-white/70" : "bg-ink-100 text-ink-600",
        )}
      >
        {t("onboarding.illustrative")}
      </span>
    </div>
  );
}

/** Step 1: a camera viewfinder framing a pothole; the shutter pulses and the flash fires. */
export function PhotoVisual() {
  return (
    <Frame dark>
      <svg viewBox="0 0 280 320" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="ob-asphalt" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4a5568" />
            <stop offset="1" stopColor="#1f2733" />
          </linearGradient>
          <radialGradient id="ob-hole" cx=".5" cy=".45" r=".6">
            <stop offset="0" stopColor="#0b1018" />
            <stop offset=".7" stopColor="#151c27" />
            <stop offset="1" stopColor="#5d6879" />
          </radialGradient>
        </defs>
        <rect width="280" height="320" fill="url(#ob-asphalt)" />
        {/* lane markings converging in perspective */}
        <path d="M134 0h12l14 320h-40Z" fill="#e8edf5" opacity=".18" />
        <path d="M131 40h18l4 46h-26ZM124 140h32l6 70h-44ZM113 262h54l8 58h-70Z" fill="#f4f6fa" opacity=".75" />
        <ellipse cx="96" cy="196" rx="54" ry="24" fill="url(#ob-hole)" />
        <ellipse cx="88" cy="192" rx="22" ry="7" fill="#45e3ff" opacity=".22" />
        <path d="M44 196c10-18 30-26 52-26" stroke="#7d889a" strokeWidth="2" fill="none" opacity=".6" />
      </svg>
      {/* viewfinder */}
      <m.div
        initial={{ scale: 1.12, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ ...spring, delay: 0.15 }}
        className="absolute inset-6"
        aria-hidden="true"
      >
        {["top-0 left-0 border-t-[3px] border-l-[3px] rounded-tl-2xl", "top-0 right-0 border-t-[3px] border-r-[3px] rounded-tr-2xl", "bottom-14 left-0 border-b-[3px] border-l-[3px] rounded-bl-2xl", "right-0 bottom-14 border-r-[3px] border-b-[3px] rounded-br-2xl"].map((c) => (
          <span key={c} className={cn("absolute size-9 border-white", c)} />
        ))}
        <span className="absolute top-[47%] left-[18%] size-20 animate-pulse-soft rounded-xl border-2 border-amber-300" />
      </m.div>
      <m.div
        initial={{ y: -12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ ...spring, delay: 0.35 }}
        className="absolute top-4 left-4 flex items-center gap-2 rounded-full bg-white/15 py-1 pr-3 pl-1 text-caption font-semibold text-white backdrop-blur-md"
      >
        <CategoryGlyph iconKey="pothole" group="ROADS_TRAFFIC" size="xs" className="rounded-full" />
        Udarne rupe
      </m.div>
      {/* shutter */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2" aria-hidden="true">
        <span className="absolute inset-0 animate-ping rounded-full bg-white/30 [animation-duration:2.2s]" />
        <span className="relative flex size-14 items-center justify-center rounded-full border-4 border-white/90">
          <span className="size-10 rounded-full bg-white" />
        </span>
      </div>
      {/* opacity-0 at rest: the keyframes flash it; without the animation (reduced motion) it must stay invisible. */}
      <span className="pointer-events-none absolute inset-0 animate-flash bg-white opacity-0" aria-hidden="true" />
    </Frame>
  );
}

const MINI_PIN = "M32 78C29.6 78 10 53.4 10 33a22 22 0 0 1 44 0c0 20.4-19.6 45-22 45Z";

/** Step 2: a stylised city map; the pin drops onto the exact spot. */
export function MapVisual() {
  return (
    <Frame className="bg-[#eef1f7]">
      <svg viewBox="0 0 280 320" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="280" height="320" fill="#eef1f7" />
        {[
          [12, 14, 96, 70],
          [124, 14, 70, 70],
          [214, 14, 60, 120],
          [12, 108, 60, 96],
          [92, 108, 102, 52],
          [12, 228, 120, 80],
          [214, 156, 60, 60],
        ].map(([x, y, w, h]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="10" fill="#fff" />
        ))}
        <rect x="150" y="236" width="118" height="72" rx="14" fill="var(--color-green-100)" />
        {[
          [170, 258],
          [196, 280],
          [228, 256],
          [248, 286],
        ].map(([cx, cy]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="7" fill="var(--color-green-400)" opacity=".7" />
        ))}
        <path d="M-10 186C60 170 110 214 170 196S250 170 290 182" stroke="var(--color-aqua-200)" strokeWidth="16" fill="none" strokeLinecap="round" />
        <path d="M0 96H280M110 0V320M204 0V228" stroke="#dfe4ee" strokeWidth="9" />
      </svg>
      <div className="absolute top-[37%] left-[39%]" aria-hidden="true">
        <span className="absolute -bottom-1.5 left-1/2 h-3 w-10 -translate-x-1/2 rounded-[50%] bg-ink-900/25 blur-[2px]" />
        <span className="absolute -bottom-6 left-1/2 size-16 -translate-x-1/2 animate-ping rounded-full border-2 border-brand-400 [animation-duration:2s]" />
        <m.svg
          viewBox="0 0 64 80"
          className="relative h-16 w-[52px] drop-shadow-[0_10px_14px_rgb(61_19_107/0.4)]"
          initial={{ y: -150, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 14, delay: 0.2 }}
        >
          <defs>
            <linearGradient id="ob-pin" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--color-brand-500)" />
              <stop offset="1" stopColor="var(--color-iris-500)" />
            </linearGradient>
          </defs>
          <path d={MINI_PIN} fill="url(#ob-pin)" />
          <circle cx="32" cy="33" r="9" fill="#fff" />
        </m.svg>
      </div>
      <m.div
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ ...spring, delay: 0.75 }}
        className="glass absolute inset-x-4 bottom-10 flex items-center gap-3 rounded-2xl p-3 shadow-md"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[image:var(--gradient-cta)] text-white">
          <MapPin className="size-[18px]" strokeWidth={2.4} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-body-sm font-bold text-ink-900">Zmaja od Bosne</span>
          <span className="block truncate text-caption text-ink-600">Marijin Dvor, Sarajevo</span>
        </span>
      </m.div>
    </Frame>
  );
}

const TRACK = [
  { label: "Zaprimljeno", note: "Danas, 08:12", tone: "bg-green-500 text-white", done: true },
  { label: "Proslijeđeno službi", note: "Komunalna služba", tone: "bg-iris-500 text-white", done: true },
  { label: "U radu", note: "Ekipa je na terenu", tone: "bg-amber-400 text-ink-900", current: true },
  { label: "Riješeno", note: "Stiže ti obavijest", tone: "bg-ink-100 text-ink-400" },
];

/** Step 3: the report's timeline lighting up step by step. */
export function TrackVisual() {
  return (
    <Frame className="p-4 pb-9 sm:p-5 sm:pb-10">
      <div className="flex items-center gap-3">
        <CategoryGlyph iconKey="pothole" group="ROADS_TRAFFIC" size="md" />
        <div className="min-w-0">
          <p className="truncate text-body-sm font-bold text-ink-900">Udarna rupa kod škole</p>
          <p className="text-caption text-ink-600">Prije 2 sata · Centar</p>
        </div>
      </div>
      <ol className="mt-4 sm:mt-5">
        {TRACK.map((s, i) => (
          <m.li
            key={s.label}
            initial={{ opacity: 0, x: -14 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ ...spring, delay: 0.25 + i * 0.32 }}
            className="relative flex gap-3 pb-3 last:pb-0 sm:pb-4"
          >
            {i < TRACK.length - 1 && <span className="absolute top-8 bottom-0 left-[15px] w-0.5 rounded-full bg-ink-200" aria-hidden="true" />}
            <span className={cn("relative flex size-8 shrink-0 items-center justify-center rounded-full", s.tone)}>
              {s.done ? <Check className="size-4" strokeWidth={3} aria-hidden="true" /> : <span className="size-2.5 rounded-full bg-current" />}
              {s.current && <span className="absolute inset-0 animate-ping rounded-full bg-amber-300 [animation-duration:1.8s]" aria-hidden="true" />}
            </span>
            <span className="pt-0.5">
              <span className={cn("block text-body-sm font-bold", s.done || s.current ? "text-ink-900" : "text-ink-600")}>{s.label}</span>
              <span className="block text-caption text-ink-600">{s.note}</span>
            </span>
          </m.li>
        ))}
      </ol>
    </Frame>
  );
}

const NEIGHBOURS = ["A", "H", "L", "T", "S"];
const CONFETTI = [
  { x: -96, y: -64, c: "bg-brand-400" },
  { x: -60, y: -96, c: "bg-aqua-300" },
  { x: 0, y: -110, c: "bg-coral-400" },
  { x: 64, y: -92, c: "bg-amber-400" },
  { x: 100, y: -58, c: "bg-iris-400" },
  { x: -110, y: -18, c: "bg-coral-300" },
  { x: 112, y: -14, c: "bg-brand-300" },
];

/** Step 4: neighbours add support, then the report flips to resolved with confetti. */
export function TogetherVisual() {
  const reduced = useLessMotion();
  const [count, setCount] = useState(reduced ? 48 : 12);
  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => setCount((c) => (c >= 48 ? c : c + 6)), 220);
    return () => window.clearInterval(id);
  }, [reduced]);
  return (
    <Frame className="flex flex-col items-center justify-center bg-[linear-gradient(180deg,#fff,var(--color-cream-100))] p-6 text-center">
      <div className="flex -space-x-2.5" aria-hidden="true">
        {NEIGHBOURS.map((n, i) => (
          <m.span
            key={n}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ ...spring, delay: 0.1 + i * 0.08 }}
            className="flex size-11 items-center justify-center rounded-full bg-[image:var(--gradient-brand)] text-body-sm font-extrabold text-white ring-[3px] ring-white"
            style={{ filter: `hue-rotate(${i * 28}deg)` }}
          >
            {n}
          </m.span>
        ))}
      </div>
      <p className="mt-4 text-kpi text-ink-900">
        <AnimatedCount value={count} />
      </p>
      <p className="text-body-sm font-semibold text-ink-600">komšija podržava</p>
      <div className="relative mt-6">
        {CONFETTI.map((p, i) => (
          <m.span
            key={`${p.x}-${p.y}`}
            className={cn("absolute top-1/2 left-1/2 size-2.5 rounded-full", p.c, i % 3 === 0 && "rounded-[3px]")}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
            animate={{ x: p.x, y: p.y, opacity: [0, 1, 0], scale: 1 }}
            transition={{ duration: 1.1, delay: 1.25, ease: "easeOut" }}
            aria-hidden="true"
          />
        ))}
        <m.span
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 500, damping: 15, delay: 1.2 }}
          className="relative inline-flex h-12 items-center gap-2 rounded-full bg-green-600 px-5 text-body font-extrabold text-white shadow-[0_4px_0_0_var(--color-green-800)]"
        >
          <Check className="size-5" strokeWidth={3} aria-hidden="true" />
          Riješeno!
        </m.span>
      </div>
      <span className="mt-5 inline-flex items-center gap-1.5 text-caption font-semibold text-coral-600">
        <Heart className="size-3.5 fill-current" aria-hidden="true" /> Hvala što brineš o gradu
      </span>
    </Frame>
  );
}
