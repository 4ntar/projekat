// Recognitions ("priznanja", Phase 12.3, spec §8): unobtrusive, computed on read from facts in the
// database, never for the number of reports alone. No points, no ranking, no notifications.
// One definition for the API, the profile copy and the tests (docs/ARCHITECTURE.md §10.3).

/** Display order on both profiles. */
export const RECOGNITION_KEYS = ["FIRST_STEP", "RESOLVED_WITH_YOU", "RELIABLE_SOURCE", "VERIFIER", "ORGANIZER"] as const;
export type RecognitionKey = (typeof RECOGNITION_KEYS)[number];

export const RECOGNITION_RULES = {
  /** „Riješeno uz tvoju pomoć": levels by the number of the person's reports that are resolved. */
  resolvedLevels: [1, 5, 20],
  /** „Pouzdan izvor": at least this many accepted reports… */
  reliableMinAccepted: 5,
  /** …and at most one in this many reviewed reports refused (rejected or duplicate). */
  reliableRefusedOneIn: 5,
  /** „Provjerivač": accepted resolution feedback on this many different reports. */
  verifierMinReports: 3,
  /** „Organizator": completed initiatives organised. */
  organizerMinCompleted: 1,
} as const;

/**
 * What the rules read. Only reports published under the person's name count: anonymous reports never
 * reach a profile (AC-PROF-02), so they neither earn nor cost a recognition. Hidden reports never earn one.
 */
export interface RecognitionFacts {
  /** Visible reports in an accepted status (ACCEPTED_STATUSES: verified or later). */
  acceptedReports: number;
  /** Visible reports that are resolved now. */
  resolvedReports: number;
  /** Reports refused as rejected or duplicate, hidden ones included, so hiding never improves the share. */
  refusedReports: number;
  /** Different visible reports with the person's resolution feedback accepted (a confirmation, or a "not resolved" staff upheld). */
  checkedReports: number;
  /** Visible initiatives the person organised that are completed. */
  completedInitiatives: number;
}

export interface Recognition {
  key: RecognitionKey;
  /** Only for RESOLVED_WITH_YOU: the highest level reached (1, 5 or 20). Null otherwise. */
  level: number | null;
}

/** The recognitions the facts earn, in display order. */
export function earnedRecognitions(facts: RecognitionFacts): Recognition[] {
  const r = RECOGNITION_RULES;
  const earned: Recognition[] = [];
  if (facts.acceptedReports >= 1) earned.push({ key: "FIRST_STEP", level: null });
  const level = [...r.resolvedLevels].reverse().find((l) => facts.resolvedReports >= l);
  if (level !== undefined) earned.push({ key: "RESOLVED_WITH_YOU", level });
  const reviewed = facts.acceptedReports + facts.refusedReports;
  if (facts.acceptedReports >= r.reliableMinAccepted && facts.refusedReports * r.reliableRefusedOneIn <= reviewed) {
    earned.push({ key: "RELIABLE_SOURCE", level: null });
  }
  if (facts.checkedReports >= r.verifierMinReports) earned.push({ key: "VERIFIER", level: null });
  if (facts.completedInitiatives >= r.organizerMinCompleted) earned.push({ key: "ORGANIZER", level: null });
  return earned;
}
