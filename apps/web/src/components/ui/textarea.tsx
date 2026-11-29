import { cn } from "@/lib/utils";
import type * as React from "react";
import { fieldControlClasses } from "./input";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldControlClasses, "flex min-h-28 field-sizing-content px-3.5 py-3 text-body leading-relaxed", className)}
      {...props}
    />
  );
}

export { Textarea };
