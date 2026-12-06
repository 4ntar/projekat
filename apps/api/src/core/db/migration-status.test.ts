import { describe, expect, it } from "vitest";
import { migrationsUpToDate, type MigrationRow } from "./migration-status.ts";

// The cases follow `prisma migrate deploy` 7.10.1, run against a throwaway Postgres 17 (PROGRESS.md, Phase 13).
const LOCAL = ["20261129213821_init", "20261205090000_google_sign_in"];
const at = new Date("2026-12-06T12:00:00Z");
const applied = (migration_name: string): MigrationRow => ({ migration_name, finished_at: at, rolled_back_at: null });

describe("migration status before the start step's prisma migrate deploy (scripts/prepare-production.ts)", () => {
  it("T-DEPLOY-04: skips the CLI only when every migration of the build is applied", () => {
    expect(migrationsUpToDate(LOCAL.map(applied), LOCAL)).toBe(true);
    expect(migrationsUpToDate([applied(LOCAL[0]!)], LOCAL)).toBe(false);
    expect(migrationsUpToDate([], LOCAL)).toBe(false);
  });

  it("T-DEPLOY-04: a failed migration goes to the CLI, which stops the start with P3009", () => {
    const failed: MigrationRow = { migration_name: "20991231000000_failed", finished_at: null, rolled_back_at: null };
    expect(migrationsUpToDate([...LOCAL.map(applied), failed], LOCAL)).toBe(false);
  });

  it("T-DEPLOY-04: a migration marked rolled back is pending again; a later successful run counts", () => {
    const rolledBack: MigrationRow = { migration_name: LOCAL[1]!, finished_at: null, rolled_back_at: at };
    expect(migrationsUpToDate([applied(LOCAL[0]!), rolledBack], LOCAL)).toBe(false);
    expect(migrationsUpToDate([applied(LOCAL[0]!), rolledBack, applied(LOCAL[1]!)], LOCAL)).toBe(true);
  });

  it("T-DEPLOY-04: migrations the database has and the build does not (a rollback) leave nothing to do", () => {
    expect(migrationsUpToDate([...LOCAL.map(applied), applied("20991231000000_future")], LOCAL)).toBe(true);
  });

  it("T-DEPLOY-04: a build without migrations goes to the CLI", () => {
    expect(migrationsUpToDate(LOCAL.map(applied), [])).toBe(false);
  });
});
