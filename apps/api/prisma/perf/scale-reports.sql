-- Synthetic volume for the query-plan review (docs/PERFORMANCE.md). Copies the seeded demo reports
-- (with their status history and assignments) `copies` times: locations jittered by up to ~500 m and
-- timestamps shifted back in 15-day steps, so lifecycle data and counters stay internally consistent.
-- Votes, comments and images are not copied (feeds sort by the stored counters).
--
-- Disposable databases only:
--   docker exec -i mojgrad-postgres-1 psql -U mojgrad_migrator -d mojgrad_perf_test -v copies=9 < scale-reports.sql
\set ON_ERROR_STOP on

DO $$
BEGIN
  IF current_database() NOT LIKE '%\_perf\_test' THEN
    RAISE EXCEPTION 'Refusing to add synthetic reports to %: run this only on a *_perf_test database.', current_database();
  END IF;
END $$;

-- The original seeded reports, remembered on the first run so repeated runs copy the same set.
CREATE TABLE IF NOT EXISTS perf_originals AS SELECT id FROM reports WHERE duplicate_of_id IS NULL;

CREATE TEMP TABLE perf_map AS
SELECT o.id AS src, gen_random_uuid() AS dst, (random() * 0.01 - 0.005) AS dlat, (random() * 0.01 - 0.005) AS dlng,
       ((g % 24) * interval '15 days') AS shift
FROM perf_originals o CROSS JOIN generate_series(1, :copies) AS g;

INSERT INTO reports (
  id, city_id, category_id, author_id, admin_unit_id, title, description, search_text, latitude, longitude,
  address_text, location_note, status, status_changed_at, severity, estimated_resolution_at, is_anonymous_public,
  upvote_count, downvote_count, comment_count, follower_count, first_response_at, resolved_at, resolution_cycle,
  content_state, is_demo, created_at, updated_at)
SELECT m.dst, r.city_id, r.category_id, r.author_id, r.admin_unit_id, r.title, r.description, r.search_text,
       r.latitude + m.dlat, r.longitude + m.dlng, r.address_text, r.location_note, r.status, r.status_changed_at - m.shift,
       r.severity, r.estimated_resolution_at - m.shift, r.is_anonymous_public,
       r.upvote_count, r.downvote_count, r.comment_count, r.follower_count,
       r.first_response_at - m.shift, r.resolved_at - m.shift, r.resolution_cycle,
       r.content_state, r.is_demo, r.created_at - m.shift, r.updated_at - m.shift
FROM perf_map m JOIN reports r ON r.id = m.src;

INSERT INTO report_status_history (id, report_id, from_status, to_status, changed_by_id, institution_id, reason, is_public, created_at)
SELECT gen_random_uuid(), m.dst, h.from_status, h.to_status, h.changed_by_id, h.institution_id, h.reason, h.is_public, h.created_at - m.shift
FROM perf_map m JOIN report_status_history h ON h.report_id = m.src;

INSERT INTO report_assignments (id, report_id, institution_id, department_id, assigned_by_id, note, due_at, ended_at, ended_by_id, created_at)
SELECT gen_random_uuid(), m.dst, a.institution_id, a.department_id, a.assigned_by_id, a.note, a.due_at - m.shift, a.ended_at - m.shift,
       a.ended_by_id, a.created_at - m.shift
FROM perf_map m JOIN report_assignments a ON a.report_id = m.src;

ANALYZE;
SELECT count(*) AS reports, (SELECT count(*) FROM report_status_history) AS history, (SELECT count(*) FROM report_assignments) AS assignments FROM reports;
