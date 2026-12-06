// Whether `prisma migrate deploy` has work to do (docs/OPERATIONS.md §2). The container's start step
// (scripts/prepare-production.ts) skips the Prisma CLI when it has none: on a 0.1 CPU instance the CLI
// alone takes well over a minute to load, on every wake-up. The rule mirrors the CLI, checked against
// Prisma 7.10.1: a failed migration stops it (P3009), a migration of this build that is not applied
// gets applied, and anything else is "No pending migrations to apply": also migrations that the
// database has and this build does not (after a rollback), and a changed checksum.

/** One row of `_prisma_migrations`, as far as the decision needs it. */
export interface MigrationRow {
  migration_name: string;
  finished_at: Date | null;
  rolled_back_at: Date | null;
}

/** True when the CLI would apply nothing and succeed: no failed migration, every local one applied. */
export function migrationsUpToDate(applied: readonly MigrationRow[], local: readonly string[]): boolean {
  // Unfinished and not marked rolled back: failed (or still running elsewhere). The CLI must report it.
  if (applied.some((m) => m.finished_at === null && m.rolled_back_at === null)) return false;
  const done = new Set(applied.filter((m) => m.finished_at !== null && m.rolled_back_at === null).map((m) => m.migration_name));
  return local.length > 0 && local.every((name) => done.has(name));
}
