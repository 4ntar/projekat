import { cn } from "@/lib/utils";
import type * as React from "react";

export const fieldControlClasses = [
  "w-full min-w-0 rounded-md border border-input bg-surface text-foreground shadow-xs",
  "placeholder:text-muted-foreground transition-[border-color,box-shadow] duration-150 outline-none",
  "hover:border-moss-600 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/20",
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
        "h-11 px-3.5 text-body file:mr-3 file:border-0 file:bg-transparent file:font-semibold file:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
