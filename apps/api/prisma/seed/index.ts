// Seed v1: cities, administrative units, categories, simulated institutions (with departments,
// categories and jurisdictions), demo users and staff memberships.
// Seed v2 (reports.ts): about 360 demo reports with replayed lifecycles, votes, comments, follows,
// saves, resolution feedback and notifications. news.ts adds demo news and announcements, and
// initiatives.ts demo citizen initiatives (only while none exist, like v2).
//
// v1 is idempotent: every row is upserted by its natural key, so running it again restores the
// demo state without duplicating anything. v2 runs only while the database has no demo reports
// (report history is append-only, so reports cannot be replaced); use --fresh to rebuild them.
//
//   npm run db:seed                          upsert the demo data (MIGRATOR_DATABASE_URL)
//   npm run db:seed -- --fresh               empty all tables first (*_dev, *_test, *_e2e only)
//   npm run db:seed -- --now=2026-11-30T12:00:00Z   fixed reference time for report dates (E2E, screenshots)
//   npm run db:seed -- --allow-production-seed   required for the hosted demo (NODE_ENV=production or a
//                                            *_demo database); its accounts use SEED_DEMO_PASSWORD
//   npm run db:seed -- --if-empty            only when the database has no cities yet (container start)
import { fileURLToPath } from "node:url";
import { CATEGORY_CATALOG, TERMS_VERSION } from "@mojgrad/shared";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { hashPassword } from "../../src/core/auth/password.ts";
import { truncateAllTables } from "../../src/core/db/truncate.ts";
import { PrismaClient } from "../../src/generated/prisma/client.ts";
import { SEED_CITIES } from "./data/cities.ts";
import { SEED_INSTITUTIONS } from "./data/institutions.ts";
import { DEMO_PASSWORD, SEED_ADMINS, SEED_CITIZENS, SEED_LEADERS, SEED_STAFF, SEED_WORKERS } from "./data/people.ts";
import { seedInitiatives } from "./initiatives.ts";
import { seedNews } from "./news.ts";
import { seedReports } from "./reports.ts";
import { seedWorkTasks } from "./work.ts";

const FRESH_ALLOWED_SUFFIXES = ["_dev", "_test", "_e2e"] as const;

interface CityRef {
  id: string;
  units: Map<string, string>;
}
interface InstitutionRef {
  id: string;
  departments: Map<string, string>;
}

async function seedCities(db: PrismaClient): Promise<Map<string, CityRef>> {
  const cities = new Map<string, CityRef>();
  for (const [index, c] of SEED_CITIES.entries()) {
    const data = {
      code: c.code,
      kind: c.kind,
      name: c.name,
      localizedNames: { bs: c.grammar },
      description: c.description,
      centerLat: c.center[0],
      centerLng: c.center[1],
      defaultZoom: c.zoom,
      bboxMinLat: c.bbox[0],
      bboxMinLng: c.bbox[1],
      bboxMaxLat: c.bbox[2],
      bboxMaxLng: c.bbox[3],
      sortOrder: index,
      isActive: true,
    };
    const city = await db.city.upsert({ where: { slug: c.slug }, create: { slug: c.slug, ...data }, update: data, select: { id: true } });

    // Municipalities first, so local communities can point at their parent.
    const units = new Map<string, string>();
    const ordered = [...c.units].sort((a, b) => Number(Boolean(a.parent)) - Number(Boolean(b.parent)));
    for (const [sortOrder, u] of ordered.entries()) {
      const parentId = u.parent ? units.get(u.parent) : null;
      if (parentId === undefined) throw new Error(`Unit "${u.slug}" in ${c.slug} references unknown parent "${u.parent}"`);
      const unitData = { name: u.name, centerLat: u.lat, centerLng: u.lng, parentId, sortOrder, isActive: true };
      const unit = await db.administrativeUnit.upsert({
        where: { cityId_type_slug: { cityId: city.id, type: u.type, slug: u.slug } },
        create: { cityId: city.id, type: u.type, slug: u.slug, ...unitData },
        update: unitData,
        select: { id: true },
      });
      units.set(u.slug, unit.id);
    }
    cities.set(c.slug, { id: city.id, units });
  }
  return cities;
}

async function seedCategories(db: PrismaClient): Promise<Map<string, string>> {
  const categories = new Map<string, string>();
  for (const [sortOrder, c] of CATEGORY_CATALOG.entries()) {
    const data = {
      group: c.group,
      name: c.name,
      description: c.description,
      examples: c.examples,
      iconKey: c.iconKey,
      defaultSeverity: c.defaultSeverity,
      safetyHint: c.safetyHint,
      sortOrder,
      isActive: true,
    };
    const row = await db.category.upsert({ where: { slug: c.slug }, create: { slug: c.slug, ...data }, update: data, select: { id: true } });
    categories.set(c.slug, row.id);
  }
  return categories;
}

async function seedInstitutions(
  db: PrismaClient,
  cities: Map<string, CityRef>,
  categories: Map<string, string>,
): Promise<Map<string, InstitutionRef>> {
  const institutions = new Map<string, InstitutionRef>();
  for (const inst of SEED_INSTITUTIONS) {
    const city = cities.get(inst.city);
    if (!city) throw new Error(`Institution "${inst.slug}" references unknown city "${inst.city}"`);
    // No invented contact details: simulated bodies show only what the platform itself knows.
    const data = {
      cityId: city.id,
      type: inst.type,
      name: inst.name,
      shortName: inst.shortName,
      description: inst.description,
      verification: "SIMULATED" as const,
      isCoordinator: inst.isCoordinator,
      isActive: true,
    };
    const row = await db.institution.upsert({ where: { slug: inst.slug }, create: { slug: inst.slug, ...data }, update: data, select: { id: true } });

    const departments = new Map<string, string>();
    for (const name of inst.departments) {
      const dept = await db.department.upsert({
        where: { institutionId_name: { institutionId: row.id, name } },
        create: { institutionId: row.id, name },
        update: { isActive: true },
        select: { id: true },
      });
      departments.set(name, dept.id);
    }

    const categoryIds = inst.categories.map((slug) => {
      const id = categories.get(slug);
      if (!id) throw new Error(`Institution "${inst.slug}" references unknown category "${slug}"`);
      return id;
    });
    await db.institutionCategory.deleteMany({ where: { institutionId: row.id, categoryId: { notIn: categoryIds } } });
    await db.institutionCategory.createMany({ data: categoryIds.map((categoryId) => ({ institutionId: row.id, categoryId })), skipDuplicates: true });

    const unitIds = (inst.jurisdiction ?? []).map((slug) => {
      const id = city.units.get(slug);
      if (!id) throw new Error(`Institution "${inst.slug}" references unknown unit "${slug}"`);
      return id;
    });
    await db.institutionJurisdiction.deleteMany({ where: { institutionId: row.id, adminUnitId: { notIn: unitIds } } });
    await db.institutionJurisdiction.createMany({ data: unitIds.map((adminUnitId) => ({ institutionId: row.id, adminUnitId })), skipDuplicates: true });

    institutions.set(inst.slug, { id: row.id, departments });
  }
  return institutions;
}

async function seedUsers(db: PrismaClient, cities: Map<string, CityRef>, institutions: Map<string, InstitutionRef>, password: string) {
  // One hash for every demo account keeps the seed fast.
  const passwordHash = await hashPassword(password);
  const now = new Date();

  const upsertUser = async (u: { email: string; name: string; city: string; role?: "CITIZEN" | "MODERATOR" | "SUPER_ADMIN"; isProfilePublic?: boolean }) => {
    const city = cities.get(u.city);
    if (!city) throw new Error(`User "${u.email}" references unknown city "${u.city}"`);
    const data = {
      displayName: u.name,
      passwordHash,
      role: u.role ?? "CITIZEN",
      status: "ACTIVE" as const,
      suspendedUntil: null,
      suspensionReason: null,
      deletedAt: null,
      primaryCityId: city.id,
      emailVerifiedAt: now,
      isProfilePublic: u.isProfilePublic ?? true,
      termsVersion: TERMS_VERSION,
      termsAcceptedAt: now,
    };
    const row = await db.user.upsert({ where: { email: u.email }, create: { email: u.email, ...data }, update: data, select: { id: true } });
    return row.id;
  };

  const adminIds = new Map<string, string>();
  for (const admin of SEED_ADMINS) adminIds.set(admin.email, await upsertUser(admin));
  const grantedById = adminIds.get(SEED_ADMINS[0]!.email)!;

  for (const s of SEED_STAFF) {
    // Staff are ordinary accounts; their institution role lives on the membership.
    const userId = await upsertUser({ email: s.email, name: s.name, city: s.city });
    const institution = institutions.get(s.institution);
    if (!institution) throw new Error(`Staff "${s.email}" references unknown institution "${s.institution}"`);
    const departmentId = s.department ? institution.departments.get(s.department) : null;
    if (departmentId === undefined) throw new Error(`Staff "${s.email}" references unknown department "${s.department}"`);
    const data = { departmentId, role: s.role, title: s.title, showNamePublicly: s.showNamePublicly ?? false };
    const existing = await db.institutionMembership.findFirst({
      where: { userId, institutionId: institution.id, revokedAt: null },
      select: { id: true },
    });
    if (existing) await db.institutionMembership.update({ where: { id: existing.id }, data });
    else await db.institutionMembership.create({ data: { userId, institutionId: institution.id, grantedById, ...data } });
  }

  // Field workers (ADR 026): the grant is the institution admin's where it has one, else the Super Admin's.
  for (const w of SEED_WORKERS) {
    const userId = await upsertUser({ email: w.email, name: w.name, city: w.city });
    const institution = institutions.get(w.institution);
    if (!institution) throw new Error(`Worker "${w.email}" references unknown institution "${w.institution}"`);
    const admin = SEED_STAFF.find((s) => s.institution === w.institution && s.role === "INSTITUTION_ADMIN");
    const grantor = admin ? await db.user.findUniqueOrThrow({ where: { email: admin.email }, select: { id: true } }).then((u) => u.id) : grantedById;
    const existing = await db.institutionMembership.findFirst({ where: { userId, institutionId: institution.id, revokedAt: null }, select: { id: true } });
    if (!existing) await db.institutionMembership.create({ data: { userId, institutionId: institution.id, grantedById: grantor, role: "WORKER" } });
  }

  // City and municipal leadership (ADR 027): granted by the Super Admin, never by an institution's admin.
  for (const l of SEED_LEADERS) {
    const userId = await upsertUser({ email: l.email, name: l.name, city: l.city });
    const institution = institutions.get(l.institution);
    if (!institution) throw new Error(`Leader "${l.email}" references unknown institution "${l.institution}"`);
    const existing = await db.institutionMembership.findFirst({ where: { userId, institutionId: institution.id, revokedAt: null }, select: { id: true } });
    if (existing) await db.institutionMembership.update({ where: { id: existing.id }, data: { role: "LEADERSHIP", departmentId: null, title: l.title } });
    else await db.institutionMembership.create({ data: { userId, institutionId: institution.id, grantedById, role: "LEADERSHIP", title: l.title } });
  }

  for (const citizen of SEED_CITIZENS) await upsertUser(citizen);
  return { admins: SEED_ADMINS.length, staff: SEED_STAFF.length, workers: SEED_WORKERS.length, leaders: SEED_LEADERS.length, citizens: SEED_CITIZENS.length };
}

async function main(): Promise<void> {
  try {
    process.loadEnvFile(fileURLToPath(new URL("../../../../.env", import.meta.url)));
  } catch {
    // No .env file: rely on the real environment.
  }
  const args = new Set(process.argv.slice(2));
  const url = process.env.MIGRATOR_DATABASE_URL;
  if (!url) throw new Error("MIGRATOR_DATABASE_URL is not set.");
  const database = new URL(url).pathname.slice(1);
  // The hosted demo (docs/OPERATIONS.md): a production container, or a *_demo database reached from a
  // laptop. It needs the explicit flag, and its demo accounts never get the password from this repo.
  const hosted = process.env.NODE_ENV === "production" || database.endsWith("_demo");
  if (hosted && !args.has("--allow-production-seed")) {
    throw new Error(`Refusing to seed demo data into "${database}" (hosted demo). Pass --allow-production-seed for a demo deployment.`);
  }
  const password = hosted ? process.env.SEED_DEMO_PASSWORD ?? "" : DEMO_PASSWORD;
  if (hosted && (password.length < 12 || password === DEMO_PASSWORD)) {
    throw new Error("Set SEED_DEMO_PASSWORD (at least 12 characters, not the local demo password) for the hosted demo accounts.");
  }
  // Report dates are relative to this reference time; pass --now for byte-identical runs.
  const nowArg = process.argv.slice(2).find((a) => a.startsWith("--now="));
  const now = nowArg ? new Date(nowArg.slice("--now=".length)) : new Date();
  if (Number.isNaN(now.getTime())) throw new Error(`Invalid ${nowArg}: use an ISO date such as --now=2026-11-30T12:00:00Z.`);

  if (args.has("--fresh")) {
    // A hosted demo database may be rebuilt too, but only one named *_demo (truncate.ts refuses others).
    await truncateAllTables(url, hosted ? [...FRESH_ALLOWED_SUFFIXES, "_demo"] : FRESH_ALLOWED_SUFFIXES);
    console.log(`Emptied all tables in ${database}.`);
  }

  const pool = new pg.Pool({ connectionString: url, max: 4 });
  const db = new PrismaClient({ adapter: new PrismaPg(pool) });
  const started = performance.now();
  try {
    // --if-empty (the container's first start): only a database without cities gets the demo data.
    if (args.has("--if-empty") && (await db.city.count()) > 0) {
      console.log(`${database} already has data; skipped the demo seed (--if-empty).`);
      return;
    }
    const cities = await seedCities(db);
    const categories = await seedCategories(db);
    const institutions = await seedInstitutions(db, cities, categories);
    const users = await seedUsers(db, cities, institutions, password);
    const units = [...cities.values()].reduce((sum, c) => sum + c.units.size, 0);
    console.log(
      `Seeded ${database} in ${Math.round(performance.now() - started)} ms: ${cities.size} cities, ${units} units, ` +
        `${categories.size} categories, ${institutions.size} institutions, ${users.admins} admins/moderators, ` +
        `${users.staff} staff, ${users.workers} field workers, ${users.leaders} leaders, ${users.citizens} citizens.`,
    );

    const reportsStarted = performance.now();
    const reports = await seedReports(db, { cities, categories, institutions }, now);
    if (reports.skipped) {
      console.log(`${database} already has ${reports.existing} demo reports; run with --fresh to rebuild. Skipped report seeding.`);
    } else {
      const c = reports.counts;
      console.log(
        `Seeded reports in ${Math.round(performance.now() - reportsStarted)} ms: ${c.reports} reports, ${c.history} history entries, ` +
          `${c.assignments} assignments, ${c.votes} votes, ${c.comments} comments, ${c.followers} follows, ${c.saved} saves, ` +
          `${c.feedback} feedback, ${c.notifications} notifications.`,
      );
      console.log(`Statuses: ${Object.entries(reports.statuses).map(([s, n]) => `${s} ${n}`).join(", ")}.`);
    }
    const work = await seedWorkTasks(db, now);
    console.log(
      work.skipped
        ? `${database} already has ${work.existing} field tasks; run with --fresh to rebuild. Skipped field task seeding.`
        : `Seeded field work: ${work.tasks} open demo tasks for ${work.workers} workers.`,
    );
    const news = await seedNews(db, now);
    console.log(`Seeded news: ${news.articles} demo articles (upserted), ${news.announcements} new announcements.`);
    const initiatives = await seedInitiatives(db, now);
    console.log(
      initiatives.skipped
        ? `${database} already has ${initiatives.existing} demo initiatives; run with --fresh to rebuild. Skipped initiative seeding.`
        : `Seeded initiatives: ${initiatives.initiatives} demo initiatives, ${initiatives.supports} supports, ${initiatives.participants} sign-ups.`,
    );
  } finally {
    await db.$disconnect();
    await pool.end();
  }
}

await main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
