// The city notice board (Phase 14.3, ARCHITECTURE §10.5): where an official announcement belongs at a given
// instant. One definition for the API's groups and the web's labels, so a card inside „Sada na snazi" can
// never say „Završeno".

export type AnnouncementPhase = "upcoming" | "active" | "ended";

/** The board's groups, in page order: in force now, starting later, without dates, ended. */
export const BOARD_GROUPS = ["active", "upcoming", "undated", "archive"] as const;
export type BoardGroup = (typeof BOARD_GROUPS)[number];

/** Ended announcements stay in the board's archive this long after their end. */
export const BOARD_ARCHIVE_DAYS = 30;

/** At most this many announcements per group, so one busy city cannot make the page unbounded. */
export const BOARD_GROUP_LIMITS: Readonly<Record<BoardGroup, number>> = { active: 50, upcoming: 50, undated: 30, archive: 20 };

/**
 * Where `now` (epoch ms) falls in the announcement's validity window. The window is closed: the start and the
 * end instants both count as in force. Null when the announcement has no dates. The instants come from a
 * date and time entered in the city's time zone, so comparing instants is comparing city time.
 */
export function announcementPhase(a: { validFrom: string | null; validUntil: string | null }, now: number): AnnouncementPhase | null {
  const from = a.validFrom ? Date.parse(a.validFrom) : null;
  const until = a.validUntil ? Date.parse(a.validUntil) : null;
  if (until !== null && until < now) return "ended";
  if (from !== null && from > now) return "upcoming";
  if (from !== null || until !== null) return "active";
  return null;
}

/** The board group of an announcement at `now` (epoch ms). */
export function boardGroup(a: { validFrom: string | null; validUntil: string | null }, now: number): BoardGroup {
  const phase = announcementPhase(a, now);
  if (phase === "ended") return "archive";
  return phase ?? "undated";
}
