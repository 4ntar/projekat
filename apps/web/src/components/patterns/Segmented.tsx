import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SegmentedProps<T extends string> {
  value: T;
  options: readonly { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  /** Accessible name of the group. */
  label: string;
  className?: string;
  /** "sm" for floating map controls; "md" (44 px) everywhere else. */
  size?: "md" | "sm";
  /** "pill": one glass capsule (filters); "chips": wrapping separate chips (e.g. reasons with counts). */
  variant?: "pill" | "chips";
}

/** Segmented control (WAI-ARIA radio group): one tab stop, arrow keys / Home / End move and select. */
export function Segmented<T extends string>({ value, options, onChange, label, className, size = "md", variant = "pill" }: SegmentedProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const hasValue = options.some((o) => o.value === value);
  const move = (index: number) => {
    const i = (index + options.length) % options.length;
    const next = options[i];
    if (!next) return;
    onChange(next.value);
    refs.current[i]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(variant === "pill" ? "glass inline-flex max-w-full overflow-x-auto rounded-full p-1 shadow-xs" : "flex flex-wrap gap-2", className)}
    >
      {options.map((o, i) => {
        const checked = o.value === value;
        return (
          <button
            key={o.value || "__all"}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked || (!hasValue && i === 0) ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
              if (delta) move(i + delta);
              else if (e.key === "Home") move(0);
              else if (e.key === "End") move(options.length - 1);
              else return;
              e.preventDefault();
            }}
            className={cn(
              "shrink-0 rounded-full font-bold whitespace-nowrap outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-brand-300",
              size === "sm" ? "h-10 px-3 text-caption sm:px-4 sm:text-body-sm" : "h-11 px-4 text-body-sm",
              checked ? "bg-ink-900 text-white" : variant === "chips" ? "glass text-ink-700 shadow-xs hover:text-ink-900" : "text-ink-700 hover:text-ink-900",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
