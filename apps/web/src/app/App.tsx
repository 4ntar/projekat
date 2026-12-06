import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { RouterProvider } from "react-router/dom";
import { queryClient } from "./query-client";
import { PwaUpdater } from "@/pwa/PwaUpdater";
import { router } from "./router";

// Kept out of the entry chunk (docs/PERFORMANCE.md §1): the Toaster loads right after the first render,
// and toasts raised before it has mounted wait in `@/lib/toast`. Motion loads only on the pages that
// animate, inside `MotionScope`.
const Toaster = lazy(() => import("@/components/ui/sonner").then((m) => ({ default: m.Toaster })));

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Suspense fallback={null}>
        <Toaster />
      </Suspense>
      <PwaUpdater />
    </QueryClientProvider>
  );
}
