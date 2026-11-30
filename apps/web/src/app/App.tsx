import { QueryClientProvider } from "@tanstack/react-query";
import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import { RouterProvider } from "react-router/dom";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { queryClient } from "./query-client";
import { useReducedMotionPreference } from "@/features/preferences/motion";
import { router } from "./router";

export function App() {
  const reduceMotion = useReducedMotionPreference();
  return (
    <QueryClientProvider client={queryClient}>
      {/* LazyMotion keeps Motion's bundle small; `strict` forbids the heavy `motion.*` components. */}
      <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>
          <TooltipProvider>
            <RouterProvider router={router} />
            <Toaster />
          </TooltipProvider>
        </MotionConfig>
      </LazyMotion>
    </QueryClientProvider>
  );
}
