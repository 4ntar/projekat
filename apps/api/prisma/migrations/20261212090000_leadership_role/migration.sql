-- Phase 14.5 (ADR 027): city and municipal leadership, a read-only membership role without staff authority.
-- Who may hold it (city administration, municipality, district government) is checked by the API when a
-- Super Admin grants it; existing rows are unaffected.
ALTER TYPE "MembershipRole" ADD VALUE 'LEADERSHIP';
