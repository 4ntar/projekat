import { cn } from "@/lib/utils";
import { Info, Minus, TrendingDown, TrendingUp } from "lucide-react";
import type * as React from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export interface KpiDelta {
  /** Relative change, e.g. 0.12 for +12%. null when the previous period has too little data. */
  ratio: number | null;
  /** Which direction is good for this KPI ("Riješeno" up is good; "Čeka odgovor" up is bad). */
  better: "up" | "down";
  /** Comparison wording, e.g. "u odnosu na prethodnih 30 dana". */
  comparedTo: string;
}

interface KpiTileProps {
  label: string;
  value: React.ReactNode;
  sublabel?: React.ReactNode;
  delta?: KpiDelta;
  methodology?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
  tone?: "default" | "warm";
}

/** KPI: label · large tabular number · delta with arrow and words (never colour alone) · methodology. */
export function KpiTile({ label, value, sublabel, delta, methodology, icon, className, tone = "default" }: KpiTileProps) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-lg border p-4 lg:p-5",
        tone === "warm" ? "border-sand-200 bg-surface-warm" : "border-moss-200 bg-surface",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="flex items-center gap-2 text-body-sm font-medium text-muted-foreground">
          {icon}
          {label}
        </span>
        {methodology && (
          <Popover>
            <PopoverTrigger
              className="-m-2 inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-moss-100 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`Kako se računa: ${label}`}
            >
              <Info className="size-4" aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent className="w-80 text-body-sm">{methodology}</PopoverContent>
          </Popover>
        )}
      </div>
      <div className="mt-2 font-display text-kpi tabular text-foreground">{value}</div>
      {sublabel && <div className="mt-1 text-caption text-muted-foreground">{sublabel}</div>}
      {delta && <DeltaLine delta={delta} />}
    </div>
  );
}

function DeltaLine({ delta }: { delta: KpiDelta }) {
  if (delta.ratio === null) {
    return <div className="mt-2 text-caption text-muted-foreground">Nedovoljno podataka za poređenje</div>;
  }
  const pct = Math.round(delta.ratio * 100);
  const direction = pct === 0 ? "flat" : pct > 0 ? "up" : "down";
  const good = direction !== "flat" && direction === delta.better;
  const Icon = direction === "flat" ? Minus : direction === "up" ? TrendingUp : TrendingDown;
  return (
    <div
      className={cn(
        "mt-2 flex items-center gap-1 text-caption font-medium",
        direction === "flat" ? "text-muted-foreground" : good ? "text-success-fg" : "text-danger-fg",
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      <span>
        {direction === "flat" ? "Bez promjene" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)} %`} {delta.comparedTo}
      </span>
    </div>
  );
}
