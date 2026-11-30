import { useRef } from "react";
import { cn } from "@/lib/utils";

interface SegmentedProps<T extends string> {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  /** Accessible name of the group. */
  label: string;
  className?: string;
}

/** Pill segmented control (WAI-ARIA radio group): one tab stop, arrow keys / Home / End move and select. */
export function Segmented<T extends string>({ value, options, onChange, label, className }: SegmentedProps<T>) {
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
    <div role="radiogroup" aria-label={label} className={cn("glass inline-flex max-w-full overflow-x-auto rounded-full p-1 shadow-xs", className)}>
      {options.map((o, i) => {
        const checked = o.value === value;
        return (
          <button
            key={o.value}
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
              "h-11 shrink-0 rounded-full px-4 text-body-sm font-bold whitespace-nowrap outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-brand-300",
              checked ? "bg-ink-900 text-white" : "text-ink-700 hover:text-ink-900",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
