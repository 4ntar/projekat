#!/usr/bin/env bash
# Creates the least-privilege roles and the dev/test/e2e databases.
# Runs once, on first container start (empty data volume).
#   mojgrad_migrator: owns the schemas, runs migrations and seeds
#   mojgrad_app:      runtime role, DML only (see docs/DATABASE_DESIGN.md §12)
set -euo pipefail

APP_PW="${MOJGRAD_APP_PASSWORD:?MOJGRAD_APP_PASSWORD is required}"
MIG_PW="${MOJGRAD_MIGRATOR_PASSWORD:?MOJGRAD_MIGRATOR_PASSWORD is required}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  CREATE ROLE mojgrad_migrator LOGIN CREATEDB PASSWORD '${MIG_PW}';
  CREATE ROLE mojgrad_app LOGIN PASSWORD '${APP_PW}';
EOSQL

for db in mojgrad_dev mojgrad_test mojgrad_e2e; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    -c "CREATE DATABASE ${db} OWNER mojgrad_migrator;"

  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$db" <<-EOSQL
    REVOKE ALL ON DATABASE ${db} FROM PUBLIC;
    GRANT CONNECT, TEMPORARY ON DATABASE ${db} TO mojgrad_app;
    CREATE EXTENSION IF NOT EXISTS pg_trgm;
    -- Role-wide default privileges survive schema re-creation by "prisma migrate reset".
    ALTER DEFAULT PRIVILEGES FOR ROLE mojgrad_migrator GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO mojgrad_app;
    ALTER DEFAULT PRIVILEGES FOR ROLE mojgrad_migrator GRANT USAGE, SELECT ON SEQUENCES TO mojgrad_app;
    ALTER DEFAULT PRIVILEGES FOR ROLE mojgrad_migrator GRANT EXECUTE ON FUNCTIONS TO mojgrad_app;
    -- Library-managed schemas live outside Prisma's "public" schema (no drift).
    CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION mojgrad_app;
    CREATE SCHEMA IF NOT EXISTS ratelimit AUTHORIZATION mojgrad_app;
    ALTER ROLE mojgrad_app IN DATABASE ${db} SET statement_timeout = '15s';
    ALTER ROLE mojgrad_app IN DATABASE ${db} SET idle_in_transaction_session_timeout = '10s';
EOSQL
done
