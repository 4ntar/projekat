// Profile numbers and the facts behind recognitions (Phase 12.3), read in one query per profile.
// Only reports published under the person's name count: anonymous reports never reach a profile
// (AC-PROF-02). The rules themselves live in @mojgrad/shared (recognitions.ts). Tagged templates only.
import { ACCEPTED_STATUSES, REFUSED_STATUSES, type RecognitionFacts } from "@mojgrad/shared";
import type { DbClient } from "../../core/db/database.ts";

export interface ProfileFacts {
  stats: { reportsCount: number; resolvedReportsCount: number; supportedInitiativesCount: number };
  recognition: RecognitionFacts;
}

interface Row {
  reports: number;
  resolved: number;
  accepted: number;
  refused: number;
  checked: number;
  completed: number;
  supported: number;
}

export async function loadProfileFacts(db: DbClient, userId: string): Promise<ProfileFacts> {
  // One aggregate over the person's own reports (index on author_id) plus three scalar subqueries.
  // Refused reports count whatever their visibility, so hiding one never improves the share.
  const [row] = await db.$queryRaw<Row[]>`
    SELECT
      count(*) FILTER (WHERE r.content_state = 'VISIBLE')::int AS reports,
      count(*) FILTER (WHERE r.content_state = 'VISIBLE' AND r.status = 'RESOLVED')::int AS resolved,
      count(*) FILTER (WHERE r.content_state = 'VISIBLE' AND r.status = ANY(${[...ACCEPTED_STATUSES]}::"ReportStatus"[]))::int AS accepted,
      count(*) FILTER (WHERE r.status = ANY(${[...REFUSED_STATUSES]}::"ReportStatus"[]))::int AS refused,
      (SELECT count(DISTINCT f.report_id)::int
         FROM resolution_feedback f JOIN reports fr ON fr.id = f.report_id
        WHERE f.user_id = ${userId}::uuid AND f.review = 'ACCEPTED' AND fr.content_state = 'VISIBLE') AS checked,
      (SELECT count(*)::int FROM citizen_initiatives i
        WHERE i.organizer_id = ${userId}::uuid AND i.status = 'COMPLETED' AND i.content_state = 'VISIBLE') AS completed,
      (SELECT count(*)::int
         FROM initiative_supports s JOIN citizen_initiatives si ON si.id = s.initiative_id
        WHERE s.user_id = ${userId}::uuid AND si.content_state = 'VISIBLE') AS supported
    FROM reports r
    WHERE r.author_id = ${userId}::uuid AND NOT r.is_anonymous_public`;
  const r = row!;
  return {
    stats: { reportsCount: r.reports, resolvedReportsCount: r.resolved, supportedInitiativesCount: r.supported },
    recognition: {
      acceptedReports: r.accepted,
      resolvedReports: r.resolved,
      refusedReports: r.refused,
      checkedReports: r.checked,
      completedInitiatives: r.completed,
    },
  };
}
