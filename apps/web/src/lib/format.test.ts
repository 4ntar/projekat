import { describe, expect, it } from "vitest";
import { formatDateTimeRange, formatDurationHours, formatNumber, formatRelative, formatTime, pluralCategory } from "./format";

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
    expect(formatRelative("2026-11-15T12:00:00Z", now)).toBe("prije 2 sedmice"); // never Croatian "tjedna"
  });

  it("shows announcement windows in the city time zone, compact within one local day", () => {
    // 08:00Z–13:00Z is 09:00–14:00 in Sarajevo (CET) on the same day.
    expect(formatDateTimeRange("2026-12-01T08:00:00Z", "2026-12-01T13:00:00Z")).toMatch(/^1\. decemb\w+ 2026\. 09:00–14:00$/);
    // 22:00Z–23:30Z is 23:00–00:30 in Sarajevo: two local days, so both dates are shown.
    expect(formatDateTimeRange("2026-12-01T22:00:00Z", "2026-12-01T23:30:00Z")).toContain(" – ");
    expect(formatTime("2026-07-01T06:05:00Z")).toBe("08:05"); // CEST, UTC+2
  });

  it("formats durations with Bosnian plurals", () => {
    expect(formatDurationHours(5)).toBe("5 h");
    expect(formatDurationHours(24 * 3)).toBe("3 dana");
    expect(formatDurationHours(24 * 21)).toBe("3 sedmice");
  });
});
