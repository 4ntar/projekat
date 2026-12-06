-- Media bytes for STORAGE_DRIVER=database: free hosting without a persistent disk (ADR 024).
CREATE TABLE "media_objects" (
    "key" VARCHAR(200) NOT NULL,
    "content_type" VARCHAR(100) NOT NULL,
    "body" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_objects_pkey" PRIMARY KEY ("key"),
    -- Server-made keys only (the storage layer checks them too): no "..", no empty segments.
    CONSTRAINT "media_objects_key_ck" CHECK ("key" ~ '^[a-z0-9][a-z0-9/_.-]*$' AND "key" NOT LIKE '%..%' AND "key" NOT LIKE '%//%')
);

-- WebP bodies are already compressed: store them out of line without another compression attempt.
ALTER TABLE "media_objects" ALTER COLUMN "body" SET STORAGE EXTERNAL;

-- Least-privilege runtime role, as in the init migration (no-op where the role does not exist).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mojgrad_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "media_objects" TO mojgrad_app;
  END IF;
END $$;
