import { LazyMotion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { useReducedMotionPreference } from "@/features/preferences/motion";

const loadMotionFeatures = () => import("./motion-features").then((m) => m.default);

/**
 * Motion for the pages that animate with it (onboarding, report wizard), so it stays out of the entry
 * chunk (docs/PERFORMANCE.md §1). LazyMotion loads the animation features after first paint, and `strict`
 * forbids the heavy `motion.*` components. Reduced motion follows the OS setting or the in-app preference.
 */
export function MotionScope({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotionPreference();
  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>{children}</MotionConfig>
    </LazyMotion>
  );
}
