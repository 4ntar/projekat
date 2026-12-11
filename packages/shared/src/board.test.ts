import { describe, expect, it } from "vitest";
import { announcementPhase, BOARD_GROUPS, boardGroup } from "./board";

// 11 December 2026, 10:00 in Sarajevo (UTC+1 in winter).
const NOW = Date.parse("2026-12-11T10:00:00+01:00");
const MS = 1;
const iso = (ms: number) => new Date(ms).toISOString();
const w = (from: number | null, until: number | null) => ({ validFrom: from === null ? null : iso(from), validUntil: until === null ? null : iso(until) });

describe("notice board groups (ARCHITECTURE §10.5)", () => {
  it("T-BOARD-01 the window is closed at both ends; just outside it the announcement is upcoming or ended", () => {
    const cases: [string, ReturnType<typeof w>, ReturnType<typeof boardGroup>][] = [
      ["starts exactly now", w(NOW, NOW + 3_600_000), "active"],
      ["ends exactly now", w(NOW - 3_600_000, NOW), "active"],
      ["starts and ends now", w(NOW, NOW), "active"],
      ["starts 1 ms later", w(NOW + MS, NOW + 3_600_000), "upcoming"],
      ["ended 1 ms ago", w(NOW - 3_600_000, NOW - MS), "archive"],
      ["only a start, in the past", w(NOW - 86_400_000, null), "active"],
      ["only a start, later", w(NOW + 86_400_000, null), "upcoming"],
      ["only an end, later", w(null, NOW + 86_400_000), "active"],
      ["only an end, in the past", w(null, NOW - 86_400_000), "archive"],
      ["no dates", w(null, null), "undated"],
      // Midnight in the city is 23:00 UTC the day before: a closure for "11 December" entered in city time.
      ["the whole city day of 11 December", { validFrom: "2026-12-10T23:00:00.000Z", validUntil: "2026-12-11T22:59:59.999Z" }, "active"],
      ["the city day before", { validFrom: "2026-12-09T23:00:00.000Z", validUntil: "2026-12-10T22:59:59.999Z" }, "archive"],
    ];
    for (const [name, window, group] of cases) {
      expect(boardGroup(window, NOW), name).toBe(group);
      expect(BOARD_GROUPS).toContain(group);
    }
    expect(announcementPhase(w(null, null), NOW)).toBeNull();
    expect(announcementPhase(w(NOW - MS, NOW + MS), NOW)).toBe("active");
  });
});
