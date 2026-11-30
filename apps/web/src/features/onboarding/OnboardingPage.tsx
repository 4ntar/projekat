import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ArrowRight, Pause, Play } from "lucide-react";
import { useCallback, useRef, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useNavigate } from "react-router";
import { ArchMark, Logo } from "@/components/brand/Logo";
import { Aurora } from "@/components/effects/Aurora";
import { GlassCube, Orb, Pin3D, Ring3D } from "@/components/effects/Scene3D";
import { Button } from "@/components/ui/button";
import { homePathFor } from "@/features/cities/city-preference";
import { useSession } from "@/features/session/session";
import { useLessMotion } from "@/features/preferences/motion";
import { cn } from "@/lib/utils";
import { MapVisual, PhotoVisual, TogetherVisual, TrackVisual } from "./StepVisuals";

const STEP_MS = 5600;
const STEPS = [
  { key: "photo", Visual: PhotoVisual },
  { key: "pin", Visual: MapVisual },
  { key: "send", Visual: TrackVisual },
  { key: "together", Visual: TogetherVisual },
] as const;

type StepKey = (typeof STEPS)[number]["key"];

/**
 * First screen for guests (owner's brief): how the app works in four animated steps, then
 * "Započni" (browse a city) or "Prijavi se". Signed-in people go straight to their home.
 */
function Onboarding() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const reduced = useLessMotion();
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const swipeStart = useRef<number | null>(null);

  const autoplay = !reduced && !paused;
  const running = autoplay && !hovering;
  const total = STEPS.length;
  const go = useCallback((i: number) => setStep(((i % total) + total) % total), [total]);
  const current = STEPS[step] ?? STEPS[0];
  const key: StepKey = current.key;

  const onPointerDown = (e: PointerEvent) => {
    swipeStart.current = e.clientX;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (swipeStart.current === null) return;
    const dx = e.clientX - swipeStart.current;
    swipeStart.current = null;
    if (Math.abs(dx) > 40) go(step + (dx < 0 ? 1 : -1));
  };

  return (
    <div
      className="relative isolate flex min-h-dvh flex-col overflow-hidden data-paused:**:[animation-play-state:paused]"
      data-paused={paused || undefined}
    >
      <Aurora intensity="vivid" />
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center px-5 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8 lg:pt-8">
        <Logo />
      </header>

      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] outline-none sm:px-8 lg:pb-12"
      >
        <section
          aria-roledescription="carousel"
          aria-label={t("onboarding.carousel")}
          onPointerEnter={() => setHovering(true)}
          onPointerLeave={() => setHovering(false)}
          className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-14"
        >
          {/* Stage: the step illustration, with the 3D scene orbiting around it */}
          <div
            className="relative mx-auto mt-2 w-[min(72vw,320px,31.5dvh)] touch-pan-y select-none sm:w-[min(340px,36dvh)] lg:order-2 lg:w-[min(400px,48dvh)] xl:w-[min(430px,50dvh)]"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            aria-hidden="true"
          >
            <Ring3D className="absolute top-[2%] -left-[26%] size-[44%] opacity-90" />
            <Orb className="absolute -top-[6%] -right-[15%] size-[22%]" tone="aqua" />
            <Orb className="absolute bottom-[6%] -left-[15%] size-[14%] [animation-delay:-4s]" tone="coral" />
            <GlassCube className="absolute -right-[12%] bottom-[12%] hidden sm:block" size={64} />
            <div className="relative aspect-[7/8] w-full">
              <AnimatePresence mode="wait" initial={false}>
                <m.div
                  key={key}
                  className="absolute inset-0"
                  initial={{ opacity: 0, y: 24, rotate: -2.5, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -18, rotate: 2, scale: 0.96 }}
                  transition={{ type: "spring", stiffness: 260, damping: 26 }}
                >
                  <current.Visual />
                </m.div>
              </AnimatePresence>
            </div>
            <Pin3D className="absolute -top-[14%] -right-[2%] h-[22%] w-[16%] drop-shadow-[0_14px_18px_rgb(61_19_107/0.35)] lg:-top-[12%] lg:h-[26%] lg:w-[19%]" />
          </div>

          {/* Copy, progress and actions */}
          <div className="relative mx-auto w-full max-w-md lg:order-1 lg:mx-0 lg:max-w-xl">
            <p className="text-overline text-brand-700 uppercase">{t("onboarding.eyebrow")}</p>
            <h1 className="sr-only lg:not-sr-only lg:mt-3 lg:block lg:text-display-xl lg:text-ink-900">
              {t("onboarding.headline")} <span className="text-gradient">{t("onboarding.headlineAccent")}</span>
            </h1>
            <p className="mt-4 hidden max-w-lg text-body-lg text-ink-700 lg:block">{t("onboarding.lead")}</p>

            {/* Phone: the current step only. Desktop: all steps as a list. */}
            <div className="mt-1.5 min-h-[7.75rem] lg:hidden" aria-live={running ? "off" : "polite"}>
              <AnimatePresence mode="wait" initial={false}>
                <m.div
                  key={key}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={t("onboarding.stepOf", { current: step + 1, total })}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                >
                  <h2 className="mt-1 text-h1 text-ink-900">{t(`onboarding.steps.${key}.title`)}</h2>
                  <p className="mt-2 text-body-lg text-ink-700">{t(`onboarding.steps.${key}.text`)}</p>
                </m.div>
              </AnimatePresence>
            </div>
            <ol className="mt-6 hidden space-y-1.5 lg:block">
              {STEPS.map((s, i) => {
                const active = i === step;
                return (
                  <li key={s.key}>
                    <button
                      type="button"
                      onClick={() => go(i)}
                      aria-current={active ? "step" : undefined}
                      className={cn(
                        "flex w-full items-start gap-4 rounded-3xl px-4 py-3 text-left transition-[background-color,box-shadow] duration-200 outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300",
                        active ? "surface-card" : "hover:bg-white/50",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-10 shrink-0 items-center justify-center rounded-2xl text-body font-extrabold transition-colors",
                          active ? "bg-[image:var(--gradient-cta)] text-white shadow-glow" : "bg-white/70 text-ink-600 ring-1 ring-ink-900/5",
                        )}
                      >
                        {i + 1}
                      </span>
                      <span className="min-w-0 pt-2">
                        <span className={cn("block text-title", active ? "text-ink-900" : "text-ink-700")}>{t(`onboarding.steps.${s.key}.title`)}</span>
                        {active && <span className="mt-1 block text-body text-ink-700">{t(`onboarding.steps.${s.key}.text`)}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>

            <div className="mt-3 flex items-center gap-3 lg:mt-6">
              <div className="flex flex-1 gap-1.5">
                {STEPS.map((s, i) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => go(i)}
                    aria-label={t("onboarding.goToStep", { n: i + 1 })}
                    aria-current={i === step ? "step" : undefined}
                    className="group flex h-8 flex-1 items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300"
                  >
                    <span className="h-2 w-full overflow-hidden rounded-full bg-ink-900/10">
                      <span
                        className={cn(
                          "block h-full origin-left rounded-full bg-[image:var(--gradient-cta)]",
                          i < step || (i === step && !autoplay) ? "scale-x-100" : i > step && "scale-x-0",
                        )}
                        style={
                          i === step && autoplay
                            ? { animation: `fill-x ${STEP_MS}ms linear forwards`, animationPlayState: running ? "running" : "paused" }
                            : undefined
                        }
                        onAnimationEnd={i === step ? () => go(step + 1) : undefined}
                      />
                    </span>
                  </button>
                ))}
              </div>
              {!reduced && (
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-pressed={paused}
                  aria-label={paused ? t("onboarding.play") : t("onboarding.pause")}
                  className="glass flex size-10 shrink-0 items-center justify-center rounded-full text-ink-800 shadow-sm outline-none hover:bg-white focus-visible:ring-[3px] focus-visible:ring-brand-300"
                >
                  {paused ? <Play className="size-4 fill-current" aria-hidden="true" /> : <Pause className="size-4 fill-current" aria-hidden="true" />}
                </button>
              )}
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Button size="lg" onClick={() => void navigate(homePathFor(null))}>
                {t("onboarding.start")}
                <ArrowRight aria-hidden="true" strokeWidth={2.5} />
              </Button>
              <Button size="lg" variant="secondary" asChild>
                <Link to="/prijavi-se">{t("onboarding.signIn")}</Link>
              </Button>
            </div>
            <p className="mt-4 text-center text-body-sm text-ink-700 sm:text-left">
              {t("onboarding.noAccount")}{" "}
              <Link to="/registracija" className="rounded-sm font-bold text-brand-700 underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300">
                {t("onboarding.register")}
              </Link>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

function Splash() {
  return (
    <div className="relative isolate flex min-h-dvh items-center justify-center">
      <Aurora intensity="vivid" />
      <ArchMark className="size-16 animate-pulse-soft" />
    </div>
  );
}

export function Component() {
  const { user, isPending } = useSession();
  if (isPending) return <Splash />;
  if (user) return <Navigate to={homePathFor(user)} replace />;
  return <Onboarding />;
}

/** `/o-platformi`: the same walkthrough, reachable for everyone. */
export function AboutComponent() {
  return <Onboarding />;
}
