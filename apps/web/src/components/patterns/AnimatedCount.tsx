import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useState } from "react";
import { formatNumber } from "@/lib/format";

/** Rolls the number up or down when it changes (vote feedback). Respects reduced motion via MotionConfig. */
export function AnimatedCount({ value, className }: { value: number; className?: string }) {
  // "Adjusting state when a prop changes" (react.dev): track the previous value without refs.
  const [previous, setPrevious] = useState(value);
  const [direction, setDirection] = useState<1 | -1>(1);
  if (value !== previous) {
    setDirection(value > previous ? 1 : -1);
    setPrevious(value);
  }
  return (
    <span className={className} style={{ display: "inline-grid", overflow: "hidden" }}>
      <AnimatePresence initial={false} mode="popLayout">
        <m.span
          key={value}
          className="tabular col-start-1 row-start-1"
          initial={{ y: direction * 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: direction * -10, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {formatNumber(value)}
        </m.span>
      </AnimatePresence>
    </span>
  );
}
