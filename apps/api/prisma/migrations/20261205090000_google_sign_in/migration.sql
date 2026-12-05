-- Google sign-in (docs/SECURITY.md §3.7): accounts may exist without a password; linked identities
-- keep only the provider's stable subject and the e-mail; a pending sign-up waits for the nickname.
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;

CREATE TABLE "user_identities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" VARCHAR(20) NOT NULL,
    "subject" VARCHAR(255) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(3),
    CONSTRAINT "user_identities_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_identities_provider_ck" CHECK ("provider" IN ('google')),
    CONSTRAINT "user_identities_email_lower_ck" CHECK ("email" = lower("email"))
);
CREATE UNIQUE INDEX "user_identities_provider_subject_uq" ON "user_identities"("provider", "subject");
CREATE INDEX "user_identities_user_idx" ON "user_identities"("user_id");
ALTER TABLE "user_identities" ADD CONSTRAINT "user_identities_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "oauth_signups" (
    "token_hash" CHAR(64) NOT NULL,
    "provider" VARCHAR(20) NOT NULL,
    "subject" VARCHAR(255) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "name_hint" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "oauth_signups_pkey" PRIMARY KEY ("token_hash"),
    CONSTRAINT "oauth_signups_provider_ck" CHECK ("provider" IN ('google'))
);

-- Least-privilege runtime role, as in the init migration (no-op where the role does not exist).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mojgrad_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "user_identities", "oauth_signups" TO mojgrad_app;
  END IF;
END $$;
