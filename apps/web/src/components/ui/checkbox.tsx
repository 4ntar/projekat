import { cn } from "@/lib/utils";
import { Check } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type * as React from "react";

function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        // 20px box with an enlarged invisible hit area (≥44px with the label)
        "peer relative flex size-[22px] shrink-0 items-center justify-center rounded-[7px] border-[1.5px] border-input bg-surface",
        "transition-colors outline-none after:absolute after:-inset-3",
        "focus-visible:ring-[3px] focus-visible:ring-brand-300 focus-visible:ring-offset-2",
        "data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground",
        "aria-invalid:border-danger disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator data-slot="checkbox-indicator" className="grid place-content-center text-current">
        <Check className="size-3.5" strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
