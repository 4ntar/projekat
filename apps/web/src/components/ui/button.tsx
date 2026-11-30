import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { Slot } from "radix-ui";
import type * as React from "react";

// docs/DESIGN_SYSTEM.md §10.1. Capsule buttons (iOS) with a pressable "lip" (Duolingo): the
// bottom shadow collapses on press, so every tap feels physical. One primary per region;
// 48px default target (WCAG 2.5.8 needs 24px; bigger is easier).
const buttonVariants = cva(
  [
    "relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-bold tracking-[-0.01em] select-none",
    "transition-[background-color,color,box-shadow,transform,filter] duration-150 ease-out",
    "outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none",
    "aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px]",
  ],
  {
    variants: {
      variant: {
        primary:
          "bg-[image:var(--gradient-cta)] text-white shadow-[0_4px_0_0_var(--color-brand-800)] hover:brightness-110 active:not-disabled:translate-y-[3px] active:not-disabled:shadow-[0_1px_0_0_var(--color-brand-800)]",
        secondary:
          "bg-surface text-ink-900 shadow-[0_0_0_1px_var(--color-ink-200),0_4px_0_0_var(--color-ink-200)] hover:bg-ink-50 active:not-disabled:translate-y-[3px] active:not-disabled:shadow-[0_0_0_1px_var(--color-ink-200),0_1px_0_0_var(--color-ink-200)] aria-expanded:bg-ink-100",
        ink: "bg-ink-900 text-white shadow-[0_4px_0_0_var(--color-ink-950)] hover:bg-ink-800 active:not-disabled:translate-y-[3px] active:not-disabled:shadow-[0_1px_0_0_var(--color-ink-950)]",
        subtle: "bg-brand-50 text-brand-700 hover:bg-brand-100 active:not-disabled:scale-[0.97] aria-pressed:bg-brand-100",
        tertiary: "text-ink-800 hover:bg-ink-900/[0.05] active:not-disabled:scale-[0.97] aria-expanded:bg-ink-900/[0.06]",
        danger:
          "bg-danger text-white shadow-[0_4px_0_0_var(--color-coral-800)] hover:brightness-110 active:not-disabled:translate-y-[3px] active:not-disabled:shadow-[0_1px_0_0_var(--color-coral-800)]",
        inverse: "bg-white text-ink-900 shadow-[0_4px_0_0_rgb(255_255_255/0.35)] hover:bg-brand-50 active:not-disabled:translate-y-[3px] active:not-disabled:shadow-none",
        link: "h-auto rounded-sm px-0 font-semibold text-brand-700 underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-9 px-4 text-body-sm",
        md: "h-12 px-6 text-body",
        lg: "h-14 px-7 text-body-lg",
        icon: "size-12",
        "icon-sm": "size-10",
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
