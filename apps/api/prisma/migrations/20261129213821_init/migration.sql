-- pg_trgm must exist before the trigram GIN index below (docs/DATABASE_DESIGN.md §5).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('CITIZEN', 'MODERATOR', 'SUPER_ADMIN');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');

-- CreateEnum
CREATE TYPE "AuthTokenType" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET');

-- CreateEnum
CREATE TYPE "CityKind" AS ENUM ('CITY', 'DISTRICT');

-- CreateEnum
CREATE TYPE "AdminUnitType" AS ENUM ('MUNICIPALITY', 'CITY_AREA', 'LOCAL_COMMUNITY', 'SETTLEMENT');

-- CreateEnum
CREATE TYPE "InstitutionType" AS ENUM ('CITY_ADMINISTRATION', 'MUNICIPALITY', 'DISTRICT_GOVERNMENT', 'CANTONAL_AUTHORITY', 'PUBLIC_UTILITY', 'PUBLIC_COMPANY', 'OTHER_PUBLIC_BODY');

-- CreateEnum
CREATE TYPE "InstitutionVerification" AS ENUM ('SIMULATED', 'UNVERIFIED', 'VERIFIED');

-- CreateEnum
CREATE TYPE "MembershipRole" AS ENUM ('OFFICER', 'INSTITUTION_ADMIN');

-- CreateEnum
CREATE TYPE "CategoryGroup" AS ENUM ('ROADS_TRAFFIC', 'LIGHTING', 'WASTE', 'WATER', 'PUBLIC_SPACES', 'ACCESSIBILITY', 'ENVIRONMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'PLANNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED', 'DUPLICATE', 'REOPENED');

-- CreateEnum
CREATE TYPE "ReportSeverity" AS ENUM ('UNASSESSED', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "ContentState" AS ENUM ('VISIBLE', 'HIDDEN', 'DELETED');

-- CreateEnum
CREATE TYPE "ImageKind" AS ENUM ('EVIDENCE', 'PROGRESS', 'RESOLUTION', 'FEEDBACK');

-- CreateEnum
CREATE TYPE "ImageState" AS ENUM ('PENDING', 'ATTACHED', 'QUARANTINED');

-- CreateEnum
CREATE TYPE "FeedbackType" AS ENUM ('CONFIRMED_RESOLVED', 'NOT_RESOLVED');

-- CreateEnum
CREATE TYPE "FeedbackReview" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('REPORT_STATUS_CHANGED', 'REPORT_OFFICIAL_RESPONSE', 'COMMENT_REPLY', 'REPORT_ASSIGNED', 'RESOLUTION_FEEDBACK_RECEIVED', 'CONTENT_MODERATED', 'INITIATIVE_UPDATED');

-- CreateEnum
CREATE TYPE "NewsSourceType" AS ENUM ('RSS', 'ATOM', 'WORLD_NEWS_API', 'DEMO');

-- CreateEnum
CREATE TYPE "NewsDisplayMode" AS ENUM ('HEADLINE_ONLY', 'HEADLINE_EXCERPT');

-- CreateEnum
CREATE TYPE "NewsPermissionStatus" AS ENUM ('NOT_REQUESTED', 'REQUESTED', 'GRANTED', 'DENIED', 'NOT_REQUIRED');

-- CreateEnum
CREATE TYPE "AnnouncementType" AS ENUM ('ROAD_CLOSURE', 'UTILITY_OUTAGE', 'PLANNED_WORKS', 'COMMUNITY_EVENT', 'GENERAL');

-- CreateEnum
CREATE TYPE "FlagReason" AS ENUM ('SPAM', 'ABUSIVE', 'PRIVACY', 'POSSIBLE_DUPLICATE', 'MISLEADING', 'OFF_TOPIC', 'OTHER');

-- CreateEnum
CREATE TYPE "FlagStatus" AS ENUM ('OPEN', 'ACTION_TAKEN', 'DISMISSED');

-- CreateEnum
CREATE TYPE "InitiativeCategory" AS ENUM ('CLEANUP', 'TREE_PLANTING', 'PLAYGROUND', 'PUBLIC_SPACE', 'ACCESSIBILITY', 'VOLUNTEERING', 'ENVIRONMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "InitiativeStatus" AS ENUM ('OPEN', 'SCHEDULED', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "display_name" VARCHAR(40) NOT NULL,
    "avatar_key" TEXT,
    "primary_city_id" UUID,
    "role" "UserRole" NOT NULL DEFAULT 'CITIZEN',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "suspended_until" TIMESTAMPTZ(3),
    "suspension_reason" VARCHAR(500),
    "email_verified_at" TIMESTAMPTZ(3),
    "locale" VARCHAR(10) NOT NULL DEFAULT 'bs',
    "is_profile_public" BOOLEAN NOT NULL DEFAULT true,
    "terms_version" VARCHAR(20) NOT NULL,
    "terms_accepted_at" TIMESTAMPTZ(3) NOT NULL,
    "last_login_at" TIMESTAMPTZ(3),
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "csrf_token_hash" CHAR(64) NOT NULL,
    "user_id" UUID NOT NULL,
    "is_privileged" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reauthenticated_at" TIMESTAMPTZ(3),
    "idle_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "absolute_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "revoked_reason" VARCHAR(50),
    "ip_address" INET,
    "user_agent" VARCHAR(255),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "AuthTokenType" NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cities" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "code" VARCHAR(3) NOT NULL,
    "kind" "CityKind" NOT NULL DEFAULT 'CITY',
    "name" VARCHAR(80) NOT NULL,
    "localized_names" JSONB NOT NULL,
    "description" TEXT NOT NULL,
    "cover_image_key" TEXT,
    "cover_attribution" JSONB,
    "center_lat" DOUBLE PRECISION NOT NULL,
    "center_lng" DOUBLE PRECISION NOT NULL,
    "default_zoom" SMALLINT NOT NULL,
    "bbox_min_lat" DOUBLE PRECISION NOT NULL,
    "bbox_min_lng" DOUBLE PRECISION NOT NULL,
    "bbox_max_lat" DOUBLE PRECISION NOT NULL,
    "bbox_max_lng" DOUBLE PRECISION NOT NULL,
    "timezone" VARCHAR(40) NOT NULL DEFAULT 'Europe/Sarajevo',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_units" (
    "id" UUID NOT NULL,
    "city_id" UUID NOT NULL,
    "parent_id" UUID,
    "type" "AdminUnitType" NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "official_code" VARCHAR(40),
    "center_lat" DOUBLE PRECISION,
    "center_lng" DOUBLE PRECISION,
    "boundary_geojson" JSONB,
    "boundary_source" VARCHAR(200),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "administrative_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "institutions" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "city_id" UUID NOT NULL,
    "type" "InstitutionType" NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "short_name" VARCHAR(60),
    "description" TEXT,
    "logo_key" TEXT,
    "cover_key" TEXT,
    "website_url" VARCHAR(300),
    "public_email" VARCHAR(254),
    "public_phone" VARCHAR(40),
    "emergency_phone" VARCHAR(40),
    "address" VARCHAR(200),
    "working_hours" VARCHAR(200),
    "verification" "InstitutionVerification" NOT NULL DEFAULT 'UNVERIFIED',
    "verified_at" TIMESTAMPTZ(3),
    "verified_by_id" UUID,
    "is_coordinator" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "institutions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "institution_jurisdictions" (
    "institution_id" UUID NOT NULL,
    "admin_unit_id" UUID NOT NULL,

    CONSTRAINT "institution_jurisdictions_pkey" PRIMARY KEY ("institution_id","admin_unit_id")
);

-- CreateTable
CREATE TABLE "institution_categories" (
    "institution_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,

    CONSTRAINT "institution_categories_pkey" PRIMARY KEY ("institution_id","category_id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "public_email" VARCHAR(254),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "institution_memberships" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "department_id" UUID,
    "role" "MembershipRole" NOT NULL,
    "title" VARCHAR(120),
    "show_name_publicly" BOOLEAN NOT NULL DEFAULT false,
    "granted_by_id" UUID NOT NULL,
    "granted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(3),
    "revoked_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "institution_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "group" "CategoryGroup" NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(300) NOT NULL,
    "examples" VARCHAR(300),
    "icon_key" VARCHAR(40) NOT NULL,
    "default_severity" "ReportSeverity" NOT NULL,
    "safety_hint" VARCHAR(300),
    "translations" JSONB NOT NULL DEFAULT '{}',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "city_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "admin_unit_id" UUID,
    "title" VARCHAR(120) NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "search_text" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "address_text" VARCHAR(200),
    "location_note" VARCHAR(200),
    "status" "ReportStatus" NOT NULL DEFAULT 'SUBMITTED',
    "status_changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "severity" "ReportSeverity" NOT NULL DEFAULT 'UNASSESSED',
    "estimated_resolution_at" TIMESTAMPTZ(3),
    "duplicate_of_id" UUID,
    "is_anonymous_public" BOOLEAN NOT NULL DEFAULT false,
    "client_submission_id" UUID,
    "upvote_count" INTEGER NOT NULL DEFAULT 0,
    "downvote_count" INTEGER NOT NULL DEFAULT 0,
    "comment_count" INTEGER NOT NULL DEFAULT 0,
    "follower_count" INTEGER NOT NULL DEFAULT 0,
    "first_response_at" TIMESTAMPTZ(3),
    "resolved_at" TIMESTAMPTZ(3),
    "resolution_cycle" SMALLINT NOT NULL DEFAULT 0,
    "content_state" "ContentState" NOT NULL DEFAULT 'VISIBLE',
    "hidden_reason" VARCHAR(500),
    "hidden_by_id" UUID,
    "hidden_at" TIMESTAMPTZ(3),
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "edited_at" TIMESTAMPTZ(3),
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_images" (
    "id" UUID NOT NULL,
    "report_id" UUID,
    "uploader_id" UUID NOT NULL,
    "kind" "ImageKind" NOT NULL,
    "state" "ImageState" NOT NULL DEFAULT 'PENDING',
    "status_history_id" UUID,
    "feedback_id" UUID,
    "storage_key" TEXT NOT NULL,
    "widths" SMALLINT[],
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "placeholder" VARCHAR(600) NOT NULL,
    "alt_text" VARCHAR(200),
    "position" SMALLINT NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(3),
    "hidden_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "report_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_votes" (
    "report_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "value" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "report_votes_pkey" PRIMARY KEY ("report_id","user_id")
);

-- CreateTable
CREATE TABLE "report_comments" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "parent_id" UUID,
    "body" VARCHAR(2000) NOT NULL,
    "is_official" BOOLEAN NOT NULL DEFAULT false,
    "institution_id" UUID,
    "content_state" "ContentState" NOT NULL DEFAULT 'VISIBLE',
    "hidden_reason" VARCHAR(500),
    "hidden_by_id" UUID,
    "hidden_at" TIMESTAMPTZ(3),
    "edited_at" TIMESTAMPTZ(3),
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "report_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_reports" (
    "user_id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_reports_pkey" PRIMARY KEY ("user_id","report_id")
);

-- CreateTable
CREATE TABLE "report_followers" (
    "user_id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_followers_pkey" PRIMARY KEY ("user_id","report_id")
);

-- CreateTable
CREATE TABLE "report_status_history" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "from_status" "ReportStatus",
    "to_status" "ReportStatus" NOT NULL,
    "changed_by_id" UUID,
    "institution_id" UUID,
    "reason" VARCHAR(1000),
    "is_public" BOOLEAN NOT NULL DEFAULT true,
    "feedback_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_assignments" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "department_id" UUID,
    "assigned_by_id" UUID NOT NULL,
    "note" VARCHAR(500),
    "due_at" TIMESTAMPTZ(3),
    "ended_at" TIMESTAMPTZ(3),
    "ended_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resolution_feedback" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "resolution_cycle" SMALLINT NOT NULL,
    "type" "FeedbackType" NOT NULL,
    "comment" VARCHAR(1000),
    "review" "FeedbackReview" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "review_note" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resolution_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "report_id" UUID,
    "comment_id" UUID,
    "actor_institution_id" UUID,
    "data" JSONB NOT NULL DEFAULT '{}',
    "dedupe_key" VARCHAR(200) NOT NULL,
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "user_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "in_app" BOOLEAN NOT NULL DEFAULT true,
    "email" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("user_id","type")
);

-- CreateTable
CREATE TABLE "news_sources" (
    "id" UUID NOT NULL,
    "city_id" UUID,
    "name" VARCHAR(120) NOT NULL,
    "type" "NewsSourceType" NOT NULL,
    "feed_url" VARCHAR(500),
    "homepage_url" VARCHAR(500),
    "parser_options" JSONB NOT NULL DEFAULT '{}',
    "display_mode" "NewsDisplayMode" NOT NULL DEFAULT 'HEADLINE_ONLY',
    "allow_images" BOOLEAN NOT NULL DEFAULT false,
    "permission_status" "NewsPermissionStatus" NOT NULL DEFAULT 'NOT_REQUESTED',
    "permission_note" VARCHAR(1000),
    "reuse_prohibited" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "refresh_interval_minutes" SMALLINT NOT NULL DEFAULT 60,
    "etag" VARCHAR(200),
    "last_modified" VARCHAR(200),
    "last_fetched_at" TIMESTAMPTZ(3),
    "last_success_at" TIMESTAMPTZ(3),
    "last_error_at" TIMESTAMPTZ(3),
    "last_error" VARCHAR(500),
    "consecutive_failures" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "news_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "news_articles" (
    "id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "city_id" UUID,
    "external_id" VARCHAR(500),
    "url" VARCHAR(1000) NOT NULL,
    "url_hash" CHAR(64) NOT NULL,
    "title" VARCHAR(300) NOT NULL,
    "excerpt" VARCHAR(400),
    "image_url" VARCHAR(1000),
    "published_at" TIMESTAMPTZ(3) NOT NULL,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "parse_warnings" JSONB,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "content_state" "ContentState" NOT NULL DEFAULT 'VISIBLE',

    CONSTRAINT "news_articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "official_announcements" (
    "id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "city_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "type" "AnnouncementType" NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "body" VARCHAR(4000) NOT NULL,
    "affected_area" VARCHAR(200),
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "valid_from" TIMESTAMPTZ(3),
    "valid_until" TIMESTAMPTZ(3),
    "published_at" TIMESTAMPTZ(3),
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "content_state" "ContentState" NOT NULL DEFAULT 'VISIBLE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "official_announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_flags" (
    "id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reason" "FlagReason" NOT NULL,
    "details" VARCHAR(1000),
    "candidate_report_id" UUID,
    "report_id" UUID,
    "comment_id" UUID,
    "image_id" UUID,
    "initiative_id" UUID,
    "target_user_id" UUID,
    "status" "FlagStatus" NOT NULL DEFAULT 'OPEN',
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMPTZ(3),
    "resolution_note" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_flags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" UUID,
    "actor_role" VARCHAR(80),
    "action" VARCHAR(80) NOT NULL,
    "entity_type" VARCHAR(40) NOT NULL,
    "entity_id" VARCHAR(64) NOT NULL,
    "city_id" UUID,
    "institution_id" UUID,
    "request_id" VARCHAR(64),
    "ip_address" INET,
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geocode_cache" (
    "key" CHAR(64) NOT NULL,
    "provider" VARCHAR(30) NOT NULL,
    "op" VARCHAR(10) NOT NULL,
    "response" JSONB NOT NULL,
    "attribution" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "geocode_cache_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "citizen_initiatives" (
    "id" UUID NOT NULL,
    "city_id" UUID NOT NULL,
    "organizer_id" UUID NOT NULL,
    "category" "InitiativeCategory" NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "description" VARCHAR(4000) NOT NULL,
    "goal" VARCHAR(300) NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "address_text" VARCHAR(200),
    "event_start_at" TIMESTAMPTZ(3),
    "event_end_at" TIMESTAMPTZ(3),
    "status" "InitiativeStatus" NOT NULL DEFAULT 'OPEN',
    "support_count" INTEGER NOT NULL DEFAULT 0,
    "participant_count" INTEGER NOT NULL DEFAULT 0,
    "endorsed_by_institution_id" UUID,
    "endorsed_at" TIMESTAMPTZ(3),
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "content_state" "ContentState" NOT NULL DEFAULT 'VISIBLE',
    "hidden_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "citizen_initiatives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "initiative_images" (
    "id" UUID NOT NULL,
    "initiative_id" UUID,
    "uploader_id" UUID NOT NULL,
    "state" "ImageState" NOT NULL DEFAULT 'PENDING',
    "storage_key" TEXT NOT NULL,
    "widths" SMALLINT[],
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "placeholder" VARCHAR(600) NOT NULL,
    "alt_text" VARCHAR(200),
    "position" SMALLINT NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "initiative_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "initiative_supports" (
    "initiative_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "initiative_supports_pkey" PRIMARY KEY ("initiative_id","user_id")
);

-- CreateTable
CREATE TABLE "initiative_participants" (
    "initiative_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "initiative_participants_pkey" PRIMARY KEY ("initiative_id","user_id")
);

-- CreateTable
CREATE TABLE "initiative_updates" (
    "id" UUID NOT NULL,
    "initiative_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" VARCHAR(2000) NOT NULL,
    "is_important" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "initiative_updates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_primary_city_id_idx" ON "users"("primary_city_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_absolute_expires_at_idx" ON "sessions"("absolute_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "auth_tokens_token_hash_key" ON "auth_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "auth_tokens_user_id_type_idx" ON "auth_tokens"("user_id", "type");

-- CreateIndex
CREATE UNIQUE INDEX "cities_slug_key" ON "cities"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "cities_code_key" ON "cities"("code");

-- CreateIndex
CREATE INDEX "administrative_units_city_id_parent_id_idx" ON "administrative_units"("city_id", "parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "administrative_units_city_id_type_slug_key" ON "administrative_units"("city_id", "type", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "institutions_slug_key" ON "institutions"("slug");

-- CreateIndex
CREATE INDEX "institutions_city_id_is_active_idx" ON "institutions"("city_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "departments_institution_id_name_key" ON "departments"("institution_id", "name");

-- CreateIndex
CREATE INDEX "institution_memberships_user_id_idx" ON "institution_memberships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "reports_number_key" ON "reports"("number");

-- CreateIndex
CREATE INDEX "reports_city_status_created" ON "reports"("city_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "reports_city_category_created" ON "reports"("city_id", "category_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "reports_lat_lng" ON "reports"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "reports_author_created" ON "reports"("author_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "reports_search_trgm" ON "reports" USING GIN ("search_text" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "reports_author_id_client_submission_id_key" ON "reports"("author_id", "client_submission_id");

-- CreateIndex
CREATE INDEX "report_images_report_id_position_idx" ON "report_images"("report_id", "position");

-- CreateIndex
CREATE INDEX "report_images_uploader_id_idx" ON "report_images"("uploader_id");

-- CreateIndex
CREATE INDEX "report_votes_user_id_idx" ON "report_votes"("user_id");

-- CreateIndex
CREATE INDEX "report_comments_report_id_created_at_idx" ON "report_comments"("report_id", "created_at");

-- CreateIndex
CREATE INDEX "report_comments_parent_id_idx" ON "report_comments"("parent_id");

-- CreateIndex
CREATE INDEX "report_comments_author_id_created_at_idx" ON "report_comments"("author_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "report_followers_report_id_idx" ON "report_followers"("report_id");

-- CreateIndex
CREATE INDEX "report_status_history_report_id_created_at_idx" ON "report_status_history"("report_id", "created_at");

-- CreateIndex
CREATE INDEX "report_status_history_institution_id_created_at_idx" ON "report_status_history"("institution_id", "created_at");

-- CreateIndex
CREATE INDEX "report_assignments_report_id_idx" ON "report_assignments"("report_id");

-- CreateIndex
CREATE UNIQUE INDEX "resolution_feedback_report_id_user_id_resolution_cycle_key" ON "resolution_feedback"("report_id", "user_id", "resolution_cycle");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "notifications_user_id_dedupe_key_key" ON "notifications"("user_id", "dedupe_key");

-- CreateIndex
CREATE UNIQUE INDEX "news_articles_url_hash_key" ON "news_articles"("url_hash");

-- CreateIndex
CREATE INDEX "news_articles_city_id_published_at_idx" ON "news_articles"("city_id", "published_at" DESC);

-- CreateIndex
CREATE INDEX "news_articles_source_id_published_at_idx" ON "news_articles"("source_id", "published_at" DESC);

-- CreateIndex
CREATE INDEX "official_announcements_city_id_published_at_idx" ON "official_announcements"("city_id", "published_at" DESC);

-- CreateIndex
CREATE INDEX "official_announcements_institution_id_published_at_idx" ON "official_announcements"("institution_id", "published_at" DESC);

-- CreateIndex
CREATE INDEX "content_flags_status_created_at_idx" ON "content_flags"("status", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_occurred_at_idx" ON "audit_logs"("occurred_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_occurred_at_idx" ON "audit_logs"("entity_type", "entity_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_occurred_at_idx" ON "audit_logs"("actor_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_city_id_occurred_at_idx" ON "audit_logs"("city_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "geocode_cache_expires_at_idx" ON "geocode_cache"("expires_at");

-- CreateIndex
CREATE INDEX "citizen_initiatives_city_id_status_created_at_idx" ON "citizen_initiatives"("city_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "initiative_images_initiative_id_position_idx" ON "initiative_images"("initiative_id", "position");

-- CreateIndex
CREATE INDEX "initiative_updates_initiative_id_created_at_idx" ON "initiative_updates"("initiative_id", "created_at");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_primary_city_id_fkey" FOREIGN KEY ("primary_city_id") REFERENCES "cities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_units" ADD CONSTRAINT "administrative_units_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_units" ADD CONSTRAINT "administrative_units_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "administrative_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_jurisdictions" ADD CONSTRAINT "institution_jurisdictions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_jurisdictions" ADD CONSTRAINT "institution_jurisdictions_admin_unit_id_fkey" FOREIGN KEY ("admin_unit_id") REFERENCES "administrative_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_categories" ADD CONSTRAINT "institution_categories_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_categories" ADD CONSTRAINT "institution_categories_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_memberships" ADD CONSTRAINT "institution_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_memberships" ADD CONSTRAINT "institution_memberships_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_memberships" ADD CONSTRAINT "institution_memberships_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_memberships" ADD CONSTRAINT "institution_memberships_granted_by_id_fkey" FOREIGN KEY ("granted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_memberships" ADD CONSTRAINT "institution_memberships_revoked_by_id_fkey" FOREIGN KEY ("revoked_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_admin_unit_id_fkey" FOREIGN KEY ("admin_unit_id") REFERENCES "administrative_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_duplicate_of_id_fkey" FOREIGN KEY ("duplicate_of_id") REFERENCES "reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_hidden_by_id_fkey" FOREIGN KEY ("hidden_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_images" ADD CONSTRAINT "report_images_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_images" ADD CONSTRAINT "report_images_uploader_id_fkey" FOREIGN KEY ("uploader_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_images" ADD CONSTRAINT "report_images_status_history_id_fkey" FOREIGN KEY ("status_history_id") REFERENCES "report_status_history"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_images" ADD CONSTRAINT "report_images_feedback_id_fkey" FOREIGN KEY ("feedback_id") REFERENCES "resolution_feedback"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_votes" ADD CONSTRAINT "report_votes_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_votes" ADD CONSTRAINT "report_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_comments" ADD CONSTRAINT "report_comments_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_comments" ADD CONSTRAINT "report_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_comments" ADD CONSTRAINT "report_comments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "report_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_comments" ADD CONSTRAINT "report_comments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_comments" ADD CONSTRAINT "report_comments_hidden_by_id_fkey" FOREIGN KEY ("hidden_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_reports" ADD CONSTRAINT "saved_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_reports" ADD CONSTRAINT "saved_reports_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_followers" ADD CONSTRAINT "report_followers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_followers" ADD CONSTRAINT "report_followers_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_status_history" ADD CONSTRAINT "report_status_history_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_status_history" ADD CONSTRAINT "report_status_history_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_status_history" ADD CONSTRAINT "report_status_history_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_status_history" ADD CONSTRAINT "report_status_history_feedback_id_fkey" FOREIGN KEY ("feedback_id") REFERENCES "resolution_feedback"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_assignments" ADD CONSTRAINT "report_assignments_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_assignments" ADD CONSTRAINT "report_assignments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_assignments" ADD CONSTRAINT "report_assignments_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_assignments" ADD CONSTRAINT "report_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_assignments" ADD CONSTRAINT "report_assignments_ended_by_id_fkey" FOREIGN KEY ("ended_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resolution_feedback" ADD CONSTRAINT "resolution_feedback_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resolution_feedback" ADD CONSTRAINT "resolution_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resolution_feedback" ADD CONSTRAINT "resolution_feedback_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "report_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor_institution_id_fkey" FOREIGN KEY ("actor_institution_id") REFERENCES "institutions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_sources" ADD CONSTRAINT "news_sources_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_articles" ADD CONSTRAINT "news_articles_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "news_sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_articles" ADD CONSTRAINT "news_articles_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "official_announcements" ADD CONSTRAINT "official_announcements_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "official_announcements" ADD CONSTRAINT "official_announcements_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "official_announcements" ADD CONSTRAINT "official_announcements_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_flags" ADD CONSTRAINT "content_flags_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_flags" ADD CONSTRAINT "content_flags_candidate_report_id_fkey" FOREIGN KEY ("candidate_report_id") REFERENCES "reports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_flags" ADD CONSTRAINT "content_flags_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_flags" ADD CONSTRAINT "content_flags_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "report_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_flags" ADD CONSTRAINT "content_flags_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "report_images"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_flags" ADD CONSTRAINT "content_flags_initiative_id_fkey" FOREIGN KEY ("initiative_id") REFERENCES "citizen_initiatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_flags" ADD CONSTRAINT "content_flags_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_flags" ADD CONSTRAINT "content_flags_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_initiatives" ADD CONSTRAINT "citizen_initiatives_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_initiatives" ADD CONSTRAINT "citizen_initiatives_organizer_id_fkey" FOREIGN KEY ("organizer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_initiatives" ADD CONSTRAINT "citizen_initiatives_endorsed_by_institution_id_fkey" FOREIGN KEY ("endorsed_by_institution_id") REFERENCES "institutions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "initiative_images" ADD CONSTRAINT "initiative_images_initiative_id_fkey" FOREIGN KEY ("initiative_id") REFERENCES "citizen_initiatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "initiative_images" ADD CONSTRAINT "initiative_images_uploader_id_fkey" FOREIGN KEY ("uploader_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "initiative_supports" ADD CONSTRAINT "initiative_supports_initiative_id_fkey" FOREIGN KEY ("initiative_id") REFERENCES "citizen_initiatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "initiative_supports" ADD CONSTRAINT "initiative_supports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "initiative_participants" ADD CONSTRAINT "initiative_participants_initiative_id_fkey" FOREIGN KEY ("initiative_id") REFERENCES "citizen_initiatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "initiative_participants" ADD CONSTRAINT "initiative_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "initiative_updates" ADD CONSTRAINT "initiative_updates_initiative_id_fkey" FOREIGN KEY ("initiative_id") REFERENCES "citizen_initiatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "initiative_updates" ADD CONSTRAINT "initiative_updates_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ═════════════════ Raw SQL additions (docs/DATABASE_DESIGN.md §5) ═════════════════

-- CHECK constraints
ALTER TABLE "users" ADD CONSTRAINT "users_email_lower_ck" CHECK ("email" = lower("email"));
ALTER TABLE "cities" ADD CONSTRAINT "cities_center_ck" CHECK ("center_lat" BETWEEN -90 AND 90 AND "center_lng" BETWEEN -180 AND 180);
ALTER TABLE "cities" ADD CONSTRAINT "cities_bbox_ck" CHECK ("bbox_min_lat" < "bbox_max_lat" AND "bbox_min_lng" < "bbox_max_lng");
ALTER TABLE "cities" ADD CONSTRAINT "cities_zoom_ck" CHECK ("default_zoom" BETWEEN 8 AND 18);
ALTER TABLE "categories" ADD CONSTRAINT "categories_default_severity_ck" CHECK ("default_severity" <> 'UNASSESSED');
ALTER TABLE "reports" ADD CONSTRAINT "reports_lat_ck" CHECK ("latitude" BETWEEN -90 AND 90);
ALTER TABLE "reports" ADD CONSTRAINT "reports_lng_ck" CHECK ("longitude" BETWEEN -180 AND 180);
ALTER TABLE "reports" ADD CONSTRAINT "reports_counts_ck" CHECK ("upvote_count" >= 0 AND "downvote_count" >= 0 AND "comment_count" >= 0 AND "follower_count" >= 0);
ALTER TABLE "reports" ADD CONSTRAINT "reports_dup_self_ck" CHECK ("duplicate_of_id" IS NULL OR "duplicate_of_id" <> "id");
ALTER TABLE "reports" ADD CONSTRAINT "reports_dup_status_ck" CHECK (("status" = 'DUPLICATE') = ("duplicate_of_id" IS NOT NULL));
ALTER TABLE "report_votes" ADD CONSTRAINT "report_votes_value_ck" CHECK ("value" IN (-1, 1));
ALTER TABLE "report_comments" ADD CONSTRAINT "report_comments_official_ck" CHECK ("is_official" = ("institution_id" IS NOT NULL));
ALTER TABLE "report_images" ADD CONSTRAINT "report_images_pending_ck" CHECK (("state" = 'PENDING') = ("report_id" IS NULL));
ALTER TABLE "initiative_images" ADD CONSTRAINT "initiative_images_pending_ck" CHECK (("state" = 'PENDING') = ("initiative_id" IS NULL));
ALTER TABLE "content_flags" ADD CONSTRAINT "content_flags_target_ck" CHECK (num_nonnulls("report_id", "comment_id", "image_id", "initiative_id", "target_user_id") = 1);
ALTER TABLE "news_sources" ADD CONSTRAINT "news_sources_refresh_ck" CHECK ("refresh_interval_minutes" BETWEEN 15 AND 1440);
ALTER TABLE "news_sources" ADD CONSTRAINT "news_sources_prohibited_ck" CHECK (NOT ("is_active" AND "reuse_prohibited" AND "permission_status" <> 'GRANTED'));
ALTER TABLE "news_sources" ADD CONSTRAINT "news_sources_excerpt_ck" CHECK (NOT ("display_mode" = 'HEADLINE_EXCERPT' AND "permission_status" NOT IN ('GRANTED', 'NOT_REQUIRED')));
ALTER TABLE "citizen_initiatives" ADD CONSTRAINT "citizen_initiatives_dates_ck" CHECK ("event_end_at" IS NULL OR "event_start_at" IS NULL OR "event_end_at" >= "event_start_at");

-- Partial and special indexes
CREATE UNIQUE INDEX "report_assignments_one_active" ON "report_assignments" ("report_id") WHERE "ended_at" IS NULL;
CREATE INDEX "report_assignments_workload" ON "report_assignments" ("institution_id", "department_id") WHERE "ended_at" IS NULL;
CREATE UNIQUE INDEX "memberships_one_active" ON "institution_memberships" ("user_id", "institution_id") WHERE "revoked_at" IS NULL;
CREATE INDEX "memberships_active_by_institution" ON "institution_memberships" ("institution_id") WHERE "revoked_at" IS NULL;
CREATE INDEX "reports_city_resolved" ON "reports" ("city_id", "resolved_at" DESC) WHERE "resolved_at" IS NOT NULL;
CREATE INDEX "reports_duplicate_of" ON "reports" ("duplicate_of_id") WHERE "duplicate_of_id" IS NOT NULL;
CREATE INDEX "report_images_pending_expiry" ON "report_images" ("expires_at") WHERE "state" = 'PENDING';
CREATE INDEX "notifications_unread" ON "notifications" ("user_id") WHERE "read_at" IS NULL;
CREATE INDEX "resolution_feedback_pending" ON "resolution_feedback" ("report_id") WHERE "type" = 'NOT_RESOLVED' AND "review" = 'PENDING';
CREATE INDEX "users_staff_roles" ON "users" ("role") WHERE "role" <> 'CITIZEN';
CREATE UNIQUE INDEX "content_flags_one_open" ON "content_flags"
  ("reporter_id", "report_id", "comment_id", "image_id", "initiative_id", "target_user_id") NULLS NOT DISTINCT
  WHERE "status" = 'OPEN';

-- Append-only tables (fires for every role, including owners)
CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;
CREATE TRIGGER "audit_logs_append_only" BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER "status_history_append_only" BEFORE UPDATE OR DELETE ON "report_status_history"
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Least-privilege runtime role (no-op where the role does not exist)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mojgrad_app') THEN
    GRANT USAGE ON SCHEMA public TO mojgrad_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO mojgrad_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO mojgrad_app;
    REVOKE UPDATE, DELETE ON "audit_logs", "report_status_history" FROM mojgrad_app;
    REVOKE DELETE ON "reports", "users" FROM mojgrad_app;
    IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
      REVOKE INSERT, UPDATE, DELETE ON "_prisma_migrations" FROM mojgrad_app;
    END IF;
  END IF;
END $$;
