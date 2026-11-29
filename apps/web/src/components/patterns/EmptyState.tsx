import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import type * as React from "react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  tone?: "neutral" | "positive";
}

/** Explains why something is empty, what it means, and offers one useful next step (DESIGN_SYSTEM §11). */
export function EmptyState({ icon: Icon, title, description, action, className, tone = "neutral" }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      <span
        className={cn(
          "relative mb-4 flex size-16 items-center justify-center rounded-full",
          tone === "positive" ? "bg-green-50 text-green-700" : "bg-moss-100 text-moss-700",
        )}
      >
        <span className="absolute inset-[-6px] rounded-full border border-dashed border-current opacity-25" />
        <Icon className="size-7" strokeWidth={1.6} aria-hidden="true" />
      </span>
      <h3 className="text-h3 text-foreground">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-body-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
