// Problem heat map (Phase 12.2, AC-MAP-10): cells of about 300 × 300 m in one sequential hue, a
// numeric legend of the class breaks and a table of the busiest cells as the text alternative.
import { densityClassOf, densityShade, type AnalyticsDensity, type DensityCell, type DensityClass } from "@mojgrad/shared";
import { LocateFixed, Table2, X } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Rectangle } from "react-leaflet";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { densityDetailLine, densityUnitName } from "@/features/analytics/density-labels";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Rows in the table alternative: the busiest cells. */
export const HEAT_TABLE_ROWS = 20;

// One entry per shade of the ramp. Cells are SVG paths coloured in CSS (`.mg-heat-*`, tokens only);
// the swatches are the same fill at the same opacity with the same outline.
const CELL_CLASS = ["mg-heat mg-heat-0", "mg-heat mg-heat-1", "mg-heat mg-heat-2", "mg-heat mg-heat-3", "mg-heat mg-heat-4"] as const;
const SWATCH_CLASS = ["bg-brand-200/70", "bg-brand-400/70", "bg-brand-600/70", "bg-brand-800/70", "bg-brand-950/70"] as const;

const shadeOf = (count: number, classes: readonly DensityClass[]) => densityShade(densityClassOf(count, classes), classes.length);
const boundsOf = (c: DensityCell): [[number, number], [number, number]] => [
  [c.south, c.west],
  [c.north, c.east],
];
const classLabel = (c: DensityClass) => (c.min === c.max ? formatNumber(c.min) : `${formatNumber(c.min)}–${formatNumber(c.max)}`);

function Swatch({ shade, className }: { shade: number; className?: string }) {
  return <span className={cn("size-4 shrink-0 rounded-[4px] border border-brand-700", SWATCH_CLASS[shade], className)} aria-hidden="true" />;
}

/** The cells as rectangles, inside MapContainer. The selected cell gets a white halo and a dark outline on top. */
export function HeatCells({
  cells,
  classes,
  selected,
  onSelect,
}: {
  cells: readonly DensityCell[];
  classes: readonly DensityClass[];
  selected: DensityCell | null;
  onSelect: (cell: DensityCell) => void;
}) {
  return (
    <>
      {cells.map((c) => {
        const shade = shadeOf(c.count, classes);
        // Constructor options, not pathOptions: Leaflet sets a path's class only when it creates the path,
        // so the shade is part of the key and a new class means a new path.
        return (
          <Rectangle
            key={`${c.id}-${shade}`}
            bounds={boundsOf(c)}
            className={CELL_CLASS[shade]}
            weight={1}
            opacity={0.8}
            fillOpacity={0.7}
            eventHandlers={{ click: () => onSelect(c) }}
          />
        );
      })}
      {selected && <Rectangle key={`halo-${selected.id}`} bounds={boundsOf(selected)} className="mg-heat-halo" weight={7} opacity={1} fill={false} interactive={false} />}
      {selected && <Rectangle key={`outline-${selected.id}`} bounds={boundsOf(selected)} className="mg-heat-outline" weight={3} opacity={1} fill={false} interactive={false} />}
    </>
  );
}

interface HeatPanelProps {
  data: AnalyticsDensity | undefined;
  error: unknown;
  isError: boolean;
  onRetry: () => void;
  classes: readonly DensityClass[];
  selected: DensityCell | null;
  /** A table row asked to show its cell: select it and bring it into view. */
  onFocus: (cell: DensityCell) => void;
  onClearSelection: () => void;
}

/** Legend, the selected cell and the table alternative, in the map's bottom slot. */
export function HeatPanel({ data, error, isError, onRetry, classes, selected, onFocus, onClearSelection }: HeatPanelProps) {
  const { t } = useTranslation();
  const [tableOpen, setTableOpen] = useState(false);
  const titleId = useId();
  const tableId = useId();
  const cells = data?.cells ?? [];
  const rows = cells.slice(0, HEAT_TABLE_ROWS);
  const unitName = (c: DensityCell) => densityUnitName(t, c);
  const detail = (c: DensityCell) => densityDetailLine(t, c);

  return (
    <section aria-labelledby={titleId} className="glass rounded-[28px] p-4 shadow-lg animate-pop">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-body font-bold text-ink-900">
            {t("map.heat.title")}
          </h2>
          <p className="mt-0.5 text-caption text-ink-700">{t("map.heat.lead")}</p>
        </div>
        {cells.length > 0 && (
          <button
            type="button"
            aria-expanded={tableOpen}
            aria-controls={tableId}
            onClick={() => setTableOpen((open) => !open)}
            className="-mr-1 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-caption font-bold text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
          >
            <Table2 className="size-4" aria-hidden="true" />
            {tableOpen ? t("map.heat.hideTable") : t("map.heat.showTable")}
          </button>
        )}
      </div>

      {isError ? (
        <ErrorState compact className="pb-2" error={error} onRetry={onRetry} />
      ) : !data ? (
        <Skeleton className="mt-3 h-5 w-52 rounded-full" />
      ) : !cells.length ? (
        <p className="mt-3 text-body-sm font-semibold text-ink-800">{t("map.heat.empty")}</p>
      ) : (
        <>
          <ul aria-label={t("map.heat.legend")} className="mt-3 flex flex-wrap gap-x-3.5 gap-y-1.5">
            {classes.map((c, i) => (
              <li key={c.min} className="inline-flex items-center gap-1.5 text-caption font-bold text-ink-800 tabular">
                <Swatch shade={densityShade(i, classes.length)} />
                {classLabel(c)}
              </li>
            ))}
          </ul>

          {selected && (
            <div className="mt-3 flex items-start gap-3 rounded-2xl bg-white/75 p-3 ring-1 ring-brand-200" aria-live="polite">
              <Swatch shade={shadeOf(selected.count, classes)} className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="text-body-sm font-bold text-ink-900">{t("map.heat.cellCount", { count: selected.count })}</p>
                <p className="text-caption text-ink-700">
                  {unitName(selected)} · {detail(selected)}
                </p>
              </div>
              <button
                type="button"
                onClick={onClearSelection}
                aria-label={t("map.heat.clearSelection")}
                className="-m-1 flex size-9 shrink-0 items-center justify-center rounded-full text-ink-700 outline-none hover:bg-ink-900/5 focus-visible:ring-[3px] focus-visible:ring-brand-300"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Rendered while collapsed too, so aria-controls always points at it. */}
          <div id={tableId} hidden={!tableOpen} className="mt-3 max-h-[30vh] overflow-auto rounded-2xl bg-white/80 ring-1 ring-ink-100 lg:max-h-72">
            <table className="w-full text-left text-body-sm">
              <caption className="sr-only">{t("map.heat.tableCaption")}</caption>
              <thead className="sticky top-0 z-10 bg-ink-50 text-caption font-bold text-ink-600 uppercase">
                <tr>
                  <th scope="col" className="w-9 py-2 pl-3">
                    <span aria-hidden="true">#</span>
                    <span className="sr-only">{t("map.heat.colRank")}</span>
                  </th>
                  <th scope="col" className="px-2 py-2">
                    {t("map.heat.colPlace")}
                  </th>
                  <th scope="col" className="px-2 py-2 text-right">
                    {t("map.heat.colCount")}
                  </th>
                  <th scope="col" className="w-12 py-2 pr-2">
                    <span className="sr-only">{t("map.heat.colMap")}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {rows.map((c, i) => (
                  <tr key={c.id} className={cn(selected?.id === c.id && "bg-brand-50")}>
                    <td className="py-2.5 pl-3 align-top text-ink-600 tabular">{i + 1}.</td>
                    <td className="px-2 py-2.5">
                      <span className="block font-semibold text-ink-900">{unitName(c)}</span>
                      <span className="block text-caption text-ink-600">{detail(c)}</span>
                    </td>
                    <td className="px-2 py-2.5 align-top">
                      <span className="flex items-center justify-end gap-1.5 font-bold text-ink-900 tabular">
                        <Swatch shade={shadeOf(c.count, classes)} />
                        {formatNumber(c.count)}
                      </span>
                    </td>
                    <td className="py-1 pr-2 align-top">
                      <button
                        type="button"
                        onClick={() => {
                          // On phones the open table covers the map: close it so the cell can be seen.
                          if (!window.matchMedia("(min-width: 64rem)").matches) setTableOpen(false);
                          onFocus(c);
                        }}
                        aria-label={t("map.heat.showOnMap", { rank: i + 1 })}
                        className="flex size-11 items-center justify-center rounded-full text-brand-700 outline-none hover:bg-brand-50 focus-visible:ring-[3px] focus-visible:ring-brand-300"
                      >
                        <LocateFixed className="size-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.cellCount > rows.length && (
              <p className="border-t border-ink-100 px-3 py-2 text-caption text-ink-600">{t("map.heat.more", { shown: formatNumber(rows.length), total: formatNumber(data.cellCount) })}</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
