import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Slot } from "radix-ui";
import type * as React from "react";

const badgeVariants = cva(
  "inline-flex h-7 w-fit shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-caption font-semibold whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3.5",
  {
    variants: {
      variant: {
        neutral: "bg-ink-100 text-ink-700",
        brand: "bg-brand-100 text-brand-700",
        outline: "bg-surface text-ink-700 ring-1 ring-ink-200 ring-inset",
        warm: "bg-cream-200 text-amber-700",
        inverse: "bg-ink-900 text-white",
        danger: "bg-danger-tint text-danger-fg",
        warning: "bg-warning-tint text-warning-fg",
        info: "bg-info-tint text-info-fg",
        success: "bg-success-tint text-success-fg",
      },
    },
    defaultVariants: { variant: "neutral" },
  },
);

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span";
  return <Comp data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
