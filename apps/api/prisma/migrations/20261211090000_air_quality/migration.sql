-- City air quality (Phase 14.2): the latest official reading per WAQI station, no archive (WAQI's terms).
CREATE TABLE "air_quality_stations" (
    "city_id" UUID NOT NULL,
    "waqi_id" INTEGER NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "url" VARCHAR(500),
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "aqi" INTEGER,
    "dominant_pollutant" VARCHAR(10),
    "pollutants" JSONB NOT NULL,
    "attributions" JSONB NOT NULL,
    "measured_at" TIMESTAMPTZ(3),
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "air_quality_stations_pkey" PRIMARY KEY ("city_id","waqi_id"),
    CONSTRAINT "air_quality_stations_aqi_ck" CHECK ("aqi" IS NULL OR "aqi" >= 0)
);

CREATE TABLE "air_quality_city_states" (
    "city_id" UUID NOT NULL,
    "checked_at" TIMESTAMPTZ(3),
    "failed_at" TIMESTAMPTZ(3),
    "failure" VARCHAR(30),

    CONSTRAINT "air_quality_city_states_pkey" PRIMARY KEY ("city_id")
);

ALTER TABLE "air_quality_stations" ADD CONSTRAINT "air_quality_stations_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "air_quality_city_states" ADD CONSTRAINT "air_quality_city_states_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Least-privilege runtime role, as in the init migration (no-op where the role does not exist).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mojgrad_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "air_quality_stations", "air_quality_city_states" TO mojgrad_app;
  END IF;
END $$;
