// Ready-made accounts in the local development database (owner request 2026-12-13), so every side of MojGrad.ba
// can be tried without waiting for an e-mail: a citizen of Sarajevo, the administrator of a simulated municipality
// (Općinske službe — Centar) and, since Phase 15.3, a field worker whose account that municipality made (ADR 030),
// past its first sign-in. All are verified and use the local demo password, DEMO_PASSWORD in
// prisma/seed/data/people.ts, the same test value as every demo account.
//
//   npm run accounts:test
//
// Safe to run again: it restores the accounts (password, verified e-mail, the memberships). It refuses any
// database whose name does not end in _dev, so the test password never reaches a hosted database.
// `npm run db:seed -- --fresh` empties the tables, these accounts included; run this again afterwards.
import { TERMS_VERSION } from "@mojgrad/shared";
import { loadConfig } from "../src/config/env.ts";
import { hashPassword } from "../src/core/auth/password.ts";
import { revokeAllSessions } from "../src/core/auth/session.ts";
import { createDatabase } from "../src/core/db/database.ts";
import { createLogger } from "../src/core/logging/logger.ts";
import { recordAudit } from "../src/modules/audit/audit.ts";
import { DEMO_PASSWORD } from "../prisma/seed/data/people.ts";

const CITY = "sarajevo";
const CITIZEN = { email: "gradjanin@test.mojgrad.local", name: "Test Građanin" };
const MUNICIPALITY = {
  email: "opcina@test.mojgrad.local",
  name: "Test Općina",
  institution: "opcinske-sluzbe-centar",
  department: "Služba za komunalne poslove i infrastrukturu",
  title: "Testni račun općine",
  // The institution's administrator: everything an officer does, plus its field workers (ADR 026).
  role: "INSTITUTION_ADMIN",
} as const;
/** A field worker of the same municipality; its administrator made the account (ADR 030). */
const WORKER = { email: "radnik@test.mojgrad.local", name: "Test Radnik" };

async function main(): Promise<void> {
  const config = loadConfig({ ...process.env, LOG_LEVEL: "silent" });
  const dbName = new URL(config.DATABASE_URL).pathname.slice(1);
  if (config.isProduction || !dbName.endsWith("_dev")) {
    throw new Error(`Refusing to create test accounts in "${dbName}": only a local *_dev database may hold them.`);
  }

  const database = createDatabase(config, createLogger(config));
  const db = database.prisma;
  try {
    const city = await db.city.findUnique({ where: { slug: CITY }, select: { id: true } });
    const institution = await db.institution.findUnique({
      where: { slug: MUNICIPALITY.institution },
      select: { id: true, cityId: true, name: true, departments: { where: { name: MUNICIPALITY.department }, select: { id: true } } },
    });
    // Memberships are granted by a Super Admin (CLAUDE.md rule 4); the seed's first one stands in for it.
    const grantor = await db.user.findFirst({ where: { role: "SUPER_ADMIN", status: "ACTIVE" }, orderBy: { createdAt: "asc" }, select: { id: true } });
    if (!city || !institution || !grantor) throw new Error("The demo data is missing: run `npm run db:seed` first.");

    const now = new Date();
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const account = {
      passwordHash,
      role: "CITIZEN" as const,
      status: "ACTIVE" as const,
      suspendedUntil: null,
      suspensionReason: null,
      deletedAt: null,
      // Past the first sign-in (ADR 030): the demo password is the account's own.
      mustChangePassword: false,
      temporaryPasswordExpiresAt: null,
    };
    const fresh = { primaryCityId: city.id, emailVerifiedAt: now, termsVersion: TERMS_VERSION, termsAcceptedAt: now };
    const upsert = async (u: { email: string; name: string }, extra: { provisionedByInstitutionId?: string } = {}) => {
      // An account still at its first sign-in has no terms yet: they are recorded with the step it skips here.
      await db.user.updateMany({
        where: { email: u.email, termsAcceptedAt: null },
        data: { termsVersion: TERMS_VERSION, termsAcceptedAt: now, mustChangePassword: false, temporaryPasswordExpiresAt: null },
      });
      return db.user.upsert({
        where: { email: u.email },
        create: { email: u.email, displayName: u.name, ...account, ...fresh, ...extra },
        // Keeps what the person changed in the app (name, city), but restores the password and the verified e-mail.
        update: { ...account, emailVerifiedAt: now },
        select: { id: true },
      });
    };

    await upsert(CITIZEN);
    const official = await upsert(MUNICIPALITY);

    const membership = await db.institutionMembership.findFirst({
      where: { userId: official.id, institutionId: institution.id, revokedAt: null },
      select: { id: true, role: true },
    });
    const data = { role: MUNICIPALITY.role, departmentId: institution.departments[0]?.id ?? null, title: MUNICIPALITY.title };
    if (membership?.role === MUNICIPALITY.role) {
      await db.institutionMembership.update({ where: { id: membership.id }, data });
    } else {
      // A new or changed staff role ends the person's sessions, as when a Super Admin grants it in /admin.
      await db.$transaction(async (tx) => {
        const row = membership
          ? await tx.institutionMembership.update({ where: { id: membership.id }, data, select: { id: true } })
          : await tx.institutionMembership.create({ data: { userId: official.id, institutionId: institution.id, grantedById: grantor.id, ...data }, select: { id: true } });
        await revokeAllSessions(tx, official.id, "membership_granted", now);
        await recordAudit(tx, {
          action: "membership.granted",
          entityType: "membership",
          entityId: row.id,
          cityId: institution.cityId,
          institutionId: institution.id,
          metadata: { userId: official.id, role: MUNICIPALITY.role, via: "cli" },
        });
      });
    }

    // The worker: a WORKER membership in the same municipality, given by its administrator (ADR 026, ADR 030).
    const worker = await upsert(WORKER, { provisionedByInstitutionId: institution.id });
    const crew = await db.institutionMembership.findFirst({ where: { userId: worker.id, institutionId: institution.id, revokedAt: null }, select: { id: true, role: true } });
    if (crew && crew.role !== "WORKER") throw new Error(`${WORKER.email} already has another role in ${institution.name}.`);
    if (!crew) {
      await db.$transaction(async (tx) => {
        const row = await tx.institutionMembership.create({ data: { userId: worker.id, institutionId: institution.id, role: "WORKER", grantedById: official.id }, select: { id: true } });
        await recordAudit(tx, {
          action: "worker.account_created",
          entityType: "user",
          entityId: worker.id,
          actorId: official.id,
          cityId: institution.cityId,
          institutionId: institution.id,
          metadata: { membershipId: row.id, via: "cli" },
        });
      });
    }

    console.log(`Test accounts ready in ${dbName} (password: DEMO_PASSWORD in apps/api/prisma/seed/data/people.ts):`);
    console.log(`  citizen of Sarajevo:  ${CITIZEN.email}`);
    console.log(`  municipality:         ${MUNICIPALITY.email} (administrator, ${institution.name})`);
    console.log(`  field worker:         ${WORKER.email} (${institution.name}; the municipality made the account)`);
  } finally {
    await database.close();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
