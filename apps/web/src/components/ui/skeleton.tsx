import { cn } from "@/lib/utils";
import type * as React from "react";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("animate-pulse-soft rounded-md bg-ink-200/80", className)}
      {...props}
    />
  );
}

export { Skeleton };
