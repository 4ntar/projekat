// The status mix donut, drawn by hand: the analytics page then needs only Recharts' cartesian charts,
// which keeps the route within its size budget (docs/PERFORMANCE.md §1). It has no interaction; the
// legend under it carries the names, counts and shares (AC-ANL-04).

const CENTER = 100;
const OUTER = 100;
/** Same ring as before (Recharts `innerRadius="64%"`). */
const INNER = 64;
const GAP = (2 * Math.PI) / 180;
const CORNER = 4;

export interface DonutSector {
  key: string;
  /** Radians, clockwise from 12 o'clock. */
  start: number;
  end: number;
}

/**
 * One sector per group with a count, in the given order, each sized by its share of the total, with a
 * 2° gap after each. A single group is a full ring (no gap); nothing to show gives no sectors.
 */
export function donutSectors(items: readonly { key: string; count: number }[]): DonutSector[] {
  const shown = items.filter((x) => x.count > 0);
  const total = shown.reduce((sum, x) => sum + x.count, 0);
  if (total === 0) return [];
  if (shown.length === 1) return [{ key: shown[0]!.key, start: 0, end: 2 * Math.PI }];
  const available = 2 * Math.PI - shown.length * GAP;
  let angle = GAP / 2;
  return shown.map((x) => {
    const start = angle;
    const end = start + (available * x.count) / total;
    angle = end + GAP;
    return { key: x.key, start, end };
  });
}

const point = (radius: number, angle: number) =>
  `${(CENTER + radius * Math.sin(angle)).toFixed(2)} ${(CENTER - radius * Math.cos(angle)).toFixed(2)}`;

/**
 * The sector shrunk by `corner` on every side. Filled and stroked `2 × corner` wide with round joins, it
 * covers exactly the sector with corners rounded by `corner`.
 */
function insetSectorPath({ start, end }: DonutSector, corner: number) {
  const outer = OUTER - corner;
  const inner = INNER + corner;
  const outerInset = Math.asin(corner / outer);
  const innerInset = Math.asin(corner / inner);
  const largeOuter = end - start - 2 * outerInset > Math.PI ? 1 : 0;
  const largeInner = end - start - 2 * innerInset > Math.PI ? 1 : 0;
  return [
    `M${point(outer, start + outerInset)}`,
    `A${outer} ${outer} 0 ${largeOuter} 1 ${point(outer, end - outerInset)}`,
    `L${point(inner, end - innerInset)}`,
    `A${inner} ${inner} 0 ${largeInner} 0 ${point(inner, start + innerInset)}`,
    "Z",
  ].join("");
}

/** The largest corner a thin sector can take: its rounded sides must not cross at the inner edge. */
function cornerFor({ start, end }: DonutSector) {
  const s = Math.sin((end - start) / 2);
  return Math.min(CORNER, ((INNER * s) / (1 - s)) * 0.9);
}

export function StatusDonut({ items, colors }: { items: readonly { key: string; count: number }[]; colors: Record<string, string> }) {
  const sectors = donutSectors(items);
  return (
    <svg viewBox="0 0 200 200" className="size-full" aria-hidden="true">
      {sectors.length === 1 ? (
        <circle cx={CENTER} cy={CENTER} r={(OUTER + INNER) / 2} fill="none" stroke={colors[sectors[0]!.key]} strokeWidth={OUTER - INNER} />
      ) : (
        sectors.map((sector) => {
          const corner = cornerFor(sector);
          const color = colors[sector.key];
          return (
            <path
              key={sector.key}
              d={insetSectorPath(sector, corner)}
              fill={color}
              stroke={color}
              strokeWidth={2 * corner}
              strokeLinejoin="round"
            />
          );
        })
      )}
    </svg>
  );
}
