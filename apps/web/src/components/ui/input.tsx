import { cn } from "@/lib/utils";
import type * as React from "react";

export const fieldControlClasses = [
  "w-full min-w-0 rounded-2xl border border-input bg-surface text-foreground",
  "placeholder:text-ink-500 transition-[border-color,box-shadow,background-color] duration-150 outline-none",
  "hover:border-ink-600 focus-visible:border-brand-600 focus-visible:ring-4 focus-visible:ring-brand-500/20",
  "aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/20",
  "disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-70",
].join(" ");

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        fieldControlClasses,
        "h-13 px-4 text-body file:mr-3 file:border-0 file:bg-transparent file:font-semibold file:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
