-- CSRF tokens are stored per session so they survive page reloads in every open tab
-- (docs/SECURITY.md §4). Existing sessions only carry hashes, so they are cleared;
-- affected users simply sign in again.
DELETE FROM "sessions";
ALTER TABLE "sessions" DROP COLUMN "csrf_token_hash",
ADD COLUMN "csrf_token" VARCHAR(64) NOT NULL;
