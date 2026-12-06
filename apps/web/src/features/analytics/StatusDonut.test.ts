import { describe, expect, it } from "vitest";
import { donutSectors } from "./StatusDonut";

const GAP = Math.PI / 90; // 2°
const span = (s: { start: number; end: number }) => s.end - s.start;

// The status donut is drawn by hand (no chart library), so its geometry must show the shares exactly (AC-ANL-05).
describe("Status donut (AC-ANL-05)", () => {
  it("T-ANL-DONUT-01 sizes each group's sector by its share, skips empty groups and keeps a 2° gap", () => {
    const sectors = donutSectors([
      { key: "open", count: 12 },
      { key: "resolved", count: 0 },
      { key: "progress", count: 2 },
      { key: "closed", count: 1 },
    ]);
    expect(sectors.map((s) => s.key)).toEqual(["open", "progress", "closed"]);
    const drawn = 2 * Math.PI - 3 * GAP;
    expect(span(sectors[0]!)).toBeCloseTo((drawn * 12) / 15, 10);
    expect(span(sectors[1]!)).toBeCloseTo((drawn * 2) / 15, 10);
    expect(span(sectors[2]!)).toBeCloseTo((drawn * 1) / 15, 10);
    expect(sectors[1]!.start - sectors[0]!.end).toBeCloseTo(GAP, 10);
    expect(sectors[2]!.start - sectors[1]!.end).toBeCloseTo(GAP, 10);
    expect(sectors[0]!.start + 2 * Math.PI - sectors[2]!.end).toBeCloseTo(GAP, 10);
  });

  it("T-ANL-DONUT-02 draws a single group as a full ring and nothing when there is no data", () => {
    expect(donutSectors([{ key: "open", count: 3 }, { key: "closed", count: 0 }])).toEqual([{ key: "open", start: 0, end: 2 * Math.PI }]);
    expect(donutSectors([{ key: "open", count: 0 }])).toEqual([]);
  });
});
