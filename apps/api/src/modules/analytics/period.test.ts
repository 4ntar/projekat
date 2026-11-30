import { describe, expect, it } from "vitest";
import { bucketStarts, defaultInterval, localDate, resolvePeriod, zonedMidnight } from "./period.ts";

const TZ = "Europe/Sarajevo";

describe("analytics periods (city time zone)", () => {
  it("finds local midnight in winter (UTC+1) and summer (UTC+2)", () => {
    expect(zonedMidnight("2026-01-15", TZ).toISOString()).toBe("2026-01-14T23:00:00.000Z");
    expect(zonedMidnight("2026-07-15", TZ).toISOString()).toBe("2026-07-14T22:00:00.000Z");
  });

  it("uses the local calendar date, not UTC", () => {
    // 23:30 UTC on 30 Nov is already 1 Dec in Sarajevo
    expect(localDate(new Date("2026-11-30T23:30:00Z"), TZ)).toBe("2026-12-01");
  });

  it("builds a 30-day period ending today with an equal previous period", () => {
    const p = resolvePeriod({ range: "30d" }, new Date("2026-11-30T10:00:00Z"), TZ);
    expect(p.firstDay).toBe("2026-11-01");
    expect(p.lastDay).toBe("2026-11-30");
    expect(p.from.toISOString()).toBe("2026-10-31T23:00:00.000Z");
    expect(p.to.toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(p.to.getTime() - p.from.getTime()).toBe(p.from.getTime() - p.prevFrom.getTime());
  });

  it("spans the DST change correctly (period lengths in wall-clock days)", () => {
    // 29 March 2026: clocks go forward, so that day has 23 hours
    const p = resolvePeriod({ range: "custom", from: "2026-03-29", to: "2026-03-29" }, new Date("2026-04-01T00:00:00Z"), TZ);
    expect(p.to.getTime() - p.from.getTime()).toBe(23 * 3600_000);
  });

  it("picks day/week/month buckets by period length", () => {
    const now = new Date("2026-11-30T10:00:00Z");
    expect(defaultInterval(resolvePeriod({ range: "30d" }, now, TZ))).toBe("day");
    expect(defaultInterval(resolvePeriod({ range: "90d" }, now, TZ))).toBe("week");
    expect(defaultInterval(resolvePeriod({ range: "365d" }, now, TZ))).toBe("month");
  });

  it("aligns week buckets to Monday and month buckets to the 1st, covering the whole period", () => {
    const p = resolvePeriod({ range: "custom", from: "2026-11-04", to: "2026-11-30" }, new Date("2026-12-01T10:00:00Z"), TZ);
    const weeks = bucketStarts(p, "week");
    expect(weeks[0]).toBe("2026-11-02"); // Monday before Wed 4 Nov
    expect(weeks.at(-1)).toBe("2026-11-30");
    expect(bucketStarts(p, "month")).toEqual(["2026-11-01"]);
    expect(bucketStarts(p, "day")).toHaveLength(27);
  });
});
