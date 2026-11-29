import { describe, expect, it } from "vitest";
import { formatDurationHours, formatNumber, formatRelative, pluralCategory } from "./format";

describe("format (bs-BA)", () => {
  it("uses Bosnian number separators", () => {
    expect(formatNumber(1234567)).toBe("1.234.567");
  });

  it("selects Bosnian plural categories (NFR-I18N-01)", () => {
    expect([1, 2, 4, 5, 11, 12, 21, 22, 25].map(pluralCategory)).toEqual([
      "one", "few", "few", "other", "other", "other", "one", "few", "other",
    ]);
  });

  it("formats relative time in Bosnian", () => {
    const now = new Date("2026-11-29T12:00:00Z");
    expect(formatRelative("2026-11-29T11:59:50Z", now)).toBe("upravo sada");
    expect(formatRelative("2026-11-29T09:00:00Z", now)).toMatch(/prije 3 sata/);
  });

  it("formats durations with Bosnian plurals", () => {
    expect(formatDurationHours(5)).toBe("5 h");
    expect(formatDurationHours(24 * 3)).toBe("3 dana");
    expect(formatDurationHours(24 * 21)).toBe("3 sedmice");
  });
});
