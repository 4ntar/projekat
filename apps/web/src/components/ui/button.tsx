import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { Slot } from "radix-ui";
import type * as React from "react";

// docs/DESIGN_SYSTEM.md §10.1: one primary per region; 44px default (WCAG 2.5.8 target size).
const buttonVariants = cva(
  [
    "relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold select-none",
    "transition-[background-color,color,border-color,box-shadow,transform] duration-150 ease-out",
    "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "active:not-disabled:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
    "aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px]",
  ],
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover active:bg-primary-active",
        secondary:
          "border border-moss-300 bg-surface text-foreground shadow-xs hover:border-moss-400 hover:bg-moss-50 aria-expanded:bg-moss-100",
        subtle: "bg-green-50 text-green-800 hover:bg-green-100 aria-pressed:bg-green-100",
        tertiary: "text-foreground hover:bg-moss-100 aria-expanded:bg-moss-100",
        danger: "bg-danger text-white shadow-xs hover:bg-danger-fg",
        inverse: "bg-white text-green-900 shadow-xs hover:bg-green-50",
        link: "h-auto px-0 text-primary underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-9 px-3 text-body-sm",
        md: "h-11 px-4 text-body-sm",
        lg: "h-[52px] px-5 text-body",
        icon: "size-11",
        "icon-sm": "size-9",
      },
    },
    compoundVariants: [{ variant: "link", className: "h-auto px-0" }],
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Shows a spinner (revealed after 300ms) and marks the button busy; keeps the label for width stability. */
    loading?: boolean;
  };

function Button({ className, variant, size, asChild = false, loading = false, children, disabled, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      aria-busy={loading || undefined}
      disabled={asChild ? undefined : disabled || loading}
      {...props}
    >
      {loading && !asChild ? (
        <>
          <span className="invisible inline-flex items-center gap-2">{children}</span>
          <span className="reveal-delayed absolute inset-0 inline-flex items-center justify-center" aria-hidden="true">
            <Loader2 className="animate-spin" />
          </span>
        </>
      ) : (
        children
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
export type { ButtonProps };
