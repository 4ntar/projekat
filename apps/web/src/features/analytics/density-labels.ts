// Text for heat map cells, shared by the map panel and the analytics card (no Leaflet in here, so the
// analytics route does not load the map library).
import type { DensityCell } from "@mojgrad/shared";
import type { TFunction } from "i18next";
import { formatNumber } from "@/lib/format";
import "@/i18n/areas/analytics";

/**
 * "najčešće Udarne rupe (3)", or "različite kategorije" when every report in the cell has another
 * category: then no category is the most common one.
 */
export function densityCategoryLine(t: TFunction, cell: DensityCell): string {
  if (cell.count > 1 && cell.topCategory.count === 1) return t("map.heat.mixed");
  return t("map.heat.mostCommon", { category: cell.topCategory.category.name, n: formatNumber(cell.topCategory.count) });
}

/** The cell's area: the administrative unit most of its reports belong to. */
export const densityUnitName = (t: TFunction, cell: DensityCell): string => cell.unit?.name ?? t("analytics.unassignedArea");

/** The line under the area: the address reporters gave most often (when any) and the category line. */
export const densityDetailLine = (t: TFunction, cell: DensityCell): string => [cell.address, densityCategoryLine(t, cell)].filter(Boolean).join(" · ");
