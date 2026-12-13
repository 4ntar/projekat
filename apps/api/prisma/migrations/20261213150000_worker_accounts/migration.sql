-- Worker accounts made by the municipality (Phase 15.3, docs/ARCHITECTURE.md ADR 030, docs/DATABASE_DESIGN.md §2.1).
-- An institution admin makes a field worker's account with a temporary password (stored only as its Argon2id hash).
-- Until the worker chooses their own password and accepts the terms, must_change_password holds and the API answers
-- only the session, sign-out and the first-password step. The terms columns are therefore null for such an account.

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "must_change_password" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "provisioned_by_institution_id" UUID,
ADD COLUMN     "temporary_password_expires_at" TIMESTAMPTZ(3),
ALTER COLUMN "terms_version" DROP NOT NULL,
ALTER COLUMN "terms_accepted_at" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "users_provisioned_by_institution_id_idx" ON "users"("provisioned_by_institution_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_provisioned_by_institution_id_fkey" FOREIGN KEY ("provisioned_by_institution_id") REFERENCES "institutions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Hand-written (docs/DATABASE_DESIGN.md §5): a temporary password has an expiry exactly while it must be changed,
-- and it needs a password hash; terms are either both recorded or both missing, and missing only while the account
-- still awaits its first sign-in.
ALTER TABLE "users" ADD CONSTRAINT "users_temporary_password_ck"
  CHECK (must_change_password = (temporary_password_expires_at IS NOT NULL)
         AND (NOT must_change_password OR password_hash IS NOT NULL));
ALTER TABLE "users" ADD CONSTRAINT "users_terms_ck"
  CHECK ((terms_version IS NULL) = (terms_accepted_at IS NULL)
         AND (must_change_password OR terms_accepted_at IS NOT NULL));
