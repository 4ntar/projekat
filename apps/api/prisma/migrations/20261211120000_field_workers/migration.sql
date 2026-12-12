-- Field workers and their tasks (Phase 14.4, docs/ARCHITECTURE.md ADR 026, docs/DATABASE_DESIGN.md §2.9).
-- WORKER is a membership role without staff authority; an institution admin invites workers by e-mail
-- (worker_invitations, token stored as its SHA-256) and officers give them tasks on reports (work_tasks).
-- The new enum values are added inside the migration's transaction (PostgreSQL 12+); nothing below uses them.

-- CreateEnum
CREATE TYPE "WorkTaskState" AS ENUM ('OPEN', 'SUBMITTED', 'RETURNED', 'APPROVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "WorkTaskCancelReason" AS ENUM ('STAFF', 'WORKER_REVOKED', 'REPORT_CLOSED', 'REPORT_REASSIGNED');

-- AlterEnum
ALTER TYPE "MembershipRole" ADD VALUE 'WORKER';

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'WORK_TASK_ASSIGNED';
ALTER TYPE "NotificationType" ADD VALUE 'WORK_TASK_SUBMITTED';
ALTER TYPE "NotificationType" ADD VALUE 'WORK_TASK_RETURNED';
ALTER TYPE "NotificationType" ADD VALUE 'WORK_TASK_APPROVED';
ALTER TYPE "NotificationType" ADD VALUE 'WORK_TASK_CANCELLED';

-- AlterTable
ALTER TABLE "report_images" ADD COLUMN     "work_task_id" UUID;

-- CreateTable
CREATE TABLE "worker_invitations" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "invited_by_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),
    "accepted_by_id" UUID,
    "revoked_at" TIMESTAMPTZ(3),
    "revoked_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worker_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_tasks" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "worker_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "instructions" VARCHAR(1000) NOT NULL,
    "due_at" TIMESTAMPTZ(3),
    "state" "WorkTaskState" NOT NULL DEFAULT 'OPEN',
    "completion_note" VARCHAR(1000),
    "submitted_at" TIMESTAMPTZ(3),
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "review_note" VARCHAR(1000),
    "status_history_id" UUID,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by_id" UUID,
    "cancel_reason" "WorkTaskCancelReason",
    "cancel_note" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "work_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "worker_invitations_token_hash_key" ON "worker_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "worker_invitations_institution_id_created_at_idx" ON "worker_invitations"("institution_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "work_tasks_status_history_id_key" ON "work_tasks"("status_history_id");

-- CreateIndex
CREATE INDEX "work_tasks_report_id_created_at_idx" ON "work_tasks"("report_id", "created_at");

-- CreateIndex
CREATE INDEX "work_tasks_worker_id_state_idx" ON "work_tasks"("worker_id", "state");

-- CreateIndex
CREATE INDEX "work_tasks_institution_id_state_idx" ON "work_tasks"("institution_id", "state");

-- CreateIndex
CREATE INDEX "report_images_work_task_id_idx" ON "report_images"("work_task_id");

-- AddForeignKey
ALTER TABLE "worker_invitations" ADD CONSTRAINT "worker_invitations_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worker_invitations" ADD CONSTRAINT "worker_invitations_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worker_invitations" ADD CONSTRAINT "worker_invitations_accepted_by_id_fkey" FOREIGN KEY ("accepted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worker_invitations" ADD CONSTRAINT "worker_invitations_revoked_by_id_fkey" FOREIGN KEY ("revoked_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "institution_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_status_history_id_fkey" FOREIGN KEY ("status_history_id") REFERENCES "report_status_history"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_images" ADD CONSTRAINT "report_images_work_task_id_fkey" FOREIGN KEY ("work_task_id") REFERENCES "work_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- One open invitation per institution and address; re-inviting revokes the open one first.
CREATE UNIQUE INDEX "worker_invitations_one_open" ON "worker_invitations" ("institution_id", "email") WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL;
ALTER TABLE "worker_invitations" ADD CONSTRAINT "worker_invitations_email_lower_ck" CHECK ("email" = lower("email"));
ALTER TABLE "worker_invitations" ADD CONSTRAINT "worker_invitations_closed_once_ck" CHECK ("accepted_at" IS NULL OR "revoked_at" IS NULL);
ALTER TABLE "worker_invitations" ADD CONSTRAINT "worker_invitations_accepted_ck" CHECK (("accepted_at" IS NULL) = ("accepted_by_id" IS NULL));

-- At most one active task per report: a second officer's task gets 409 instead of a parallel job.
CREATE UNIQUE INDEX "work_tasks_one_active" ON "work_tasks" ("report_id") WHERE "state" IN ('OPEN', 'SUBMITTED', 'RETURNED');
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_submitted_ck" CHECK ("state" NOT IN ('SUBMITTED', 'APPROVED') OR "submitted_at" IS NOT NULL);
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_reviewed_ck" CHECK ("state" NOT IN ('RETURNED', 'APPROVED') OR ("reviewed_at" IS NOT NULL AND "reviewed_by_id" IS NOT NULL));
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_cancelled_ck" CHECK (("state" = 'CANCELLED') = ("cancelled_at" IS NOT NULL AND "cancel_reason" IS NOT NULL));

-- Only completion photos belong to a task.
ALTER TABLE "report_images" ADD CONSTRAINT "report_images_work_task_kind_ck" CHECK ("work_task_id" IS NULL OR "kind" = 'RESOLUTION');
