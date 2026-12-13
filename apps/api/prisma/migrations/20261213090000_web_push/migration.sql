-- Web Push (Phase 14.6, docs/ARCHITECTURE.md ADR 028, docs/DATABASE_DESIGN.md §2.10).
-- push_subscriptions: the browsers that receive pushes (the endpoint is stored with its SHA-256, unique);
-- push_preferences: the kinds a person turned on (no row = the defaults of Q21);
-- push_daily_marks: once-a-day pushes (air alert per city, overdue summary per staff member).
-- notifications and official_announcements gain a push outbox flag: rows from before this migration are
-- false (nothing old is pushed), new rows default to true, and a partial index covers the pending ones.

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN "push_pending" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "notifications" ALTER COLUMN "push_pending" SET DEFAULT true;

-- AlterTable
ALTER TABLE "official_announcements" ADD COLUMN "push_pending" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "official_announcements" ALTER COLUMN "push_pending" SET DEFAULT true;

-- CreateTable
CREATE TABLE "push_subscriptions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "session_id" UUID,
    "endpoint" VARCHAR(1000) NOT NULL,
    "endpoint_hash" CHAR(64) NOT NULL,
    "p256dh" VARCHAR(100) NOT NULL,
    "auth" VARCHAR(30) NOT NULL,
    "device" VARCHAR(60) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_success_at" TIMESTAMPTZ(3),
    "last_failure_at" TIMESTAMPTZ(3),
    "failure_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_preferences" (
    "user_id" UUID NOT NULL,
    "reports" BOOLEAN NOT NULL DEFAULT true,
    "work" BOOLEAN NOT NULL DEFAULT true,
    "air" BOOLEAN NOT NULL DEFAULT false,
    "announcements" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "push_preferences_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "push_daily_marks" (
    "key" VARCHAR(100) NOT NULL,
    "day" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_daily_marks_pkey" PRIMARY KEY ("key","day")
);

-- CreateIndex
CREATE UNIQUE INDEX "push_subscriptions_endpoint_hash_key" ON "push_subscriptions"("endpoint_hash");

-- CreateIndex
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions"("user_id");

-- CreateIndex
CREATE INDEX "push_subscriptions_session_id_idx" ON "push_subscriptions"("session_id");

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_preferences" ADD CONSTRAINT "push_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Outbox indexes Prisma cannot express (docs/DATABASE_DESIGN.md §5): the dispatcher reads only pending rows.
CREATE INDEX "notifications_push_pending" ON "notifications" ("created_at") WHERE "push_pending";
CREATE INDEX "official_announcements_push_pending" ON "official_announcements" ("published_at") WHERE "push_pending" AND "published_at" IS NOT NULL;

-- The API stores only endpoints on its push-service allowlist (https; http only for test hosts outside production).
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_endpoint_https" CHECK ("endpoint" ~ '^https?://');

-- Least-privilege runtime role, as in the init migration (no-op where the role does not exist).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mojgrad_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "push_subscriptions", "push_preferences", "push_daily_marks" TO mojgrad_app;
  END IF;
END $$;
