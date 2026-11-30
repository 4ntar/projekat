import { QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion, MotionConfig } from "motion/react";
import { RouterProvider } from "react-router/dom";
import { Toaster } from "@/components/ui/sonner";
import { queryClient } from "./query-client";
import { useReducedMotionPreference } from "@/features/preferences/motion";
import { PwaUpdater } from "@/pwa/PwaUpdater";
import { router } from "./router";

const loadMotionFeatures = () => import("./motion-features").then((m) => m.default);

export function App() {
  const reduceMotion = useReducedMotionPreference();
  return (
    <QueryClientProvider client={queryClient}>
      {/* LazyMotion keeps Motion out of the entry chunk; `strict` forbids the heavy `motion.*` components. */}
      <LazyMotion features={loadMotionFeatures} strict>
        <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>
          <RouterProvider router={router} />
          <Toaster />
          <PwaUpdater />
        </MotionConfig>
      </LazyMotion>
    </QueryClientProvider>
  );
}
