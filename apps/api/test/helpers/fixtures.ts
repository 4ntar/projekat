// Test data builders. Rows are inserted through Prisma with valid defaults, so the database
// constraints (CHECKs, uniques, FKs) still apply. Each call gets unique slugs and e-mails.
import {
  TERMS_VERSION,
  type CategoryGroup,
  type CityGrammar,
  type InstitutionType,
  type MembershipRole,
  type ReportStatus,
  type UserRole,
  type UserStatus,
} from "@mojgrad/shared";
import { hashPassword } from "../../src/core/auth/password.ts";
import type { DbClient } from "../../src/core/db/database.ts";

let seq = 0;
const next = (): number => ++seq;

/** Not on the common list and unrelated to fixture e-mails and names. */
export const DEFAULT_PASSWORD = "Zelena-klupa-u-parku-7";
const LONG_AGO = new Date("2026-01-15T10:00:00.000Z");

export const uniqueEmail = (prefix = "korisnik"): string => `${prefix}.${next()}.${Date.now().toString(36)}@example.com`;

export interface TestUser {
  id: string;
  email: string;
  password: string;
  displayName: string;
}

/** A user with a real Argon2id hash. E-mail is verified unless `emailVerified: false`. */
export async function createUser(
  db: DbClient,
  input: {
    email?: string;
    password?: string;
    displayName?: string;
    role?: UserRole;
    status?: UserStatus;
    suspendedUntil?: Date | null;
    emailVerified?: boolean;
    isProfilePublic?: boolean;
    primaryCityId?: string | null;
  } = {},
): Promise<TestUser> {
  const email = input.email ?? uniqueEmail();
  const password = input.password ?? DEFAULT_PASSWORD;
  const displayName = input.displayName ?? `Građanin ${next()}`;
  const user = await db.user.create({
    data: {
      email,
      passwordHash: await hashPassword(password),
      displayName,
      role: input.role ?? "CITIZEN",
      status: input.status ?? "ACTIVE",
      suspendedUntil: input.suspendedUntil ?? null,
      emailVerifiedAt: input.emailVerified === false ? null : LONG_AGO,
      isProfilePublic: input.isProfilePublic ?? true,
      primaryCityId: input.primaryCityId ?? null,
      termsVersion: TERMS_VERSION,
      termsAcceptedAt: LONG_AGO,
    },
    select: { id: true },
  });
  return { id: user.id, email, password, displayName };
}

export async function createCity(
  db: DbClient,
  input: {
    slug?: string;
    name?: string;
    grammar?: CityGrammar;
    isActive?: boolean;
    sortOrder?: number;
    coverImageKey?: string;
    coverAttribution?: Record<string, string>;
    extraNames?: Record<string, { nom: string }>;
  } = {},
) {
  const n = next();
  const name = input.name ?? `Testgrad ${n}`;
  const grammar = input.grammar ?? { nom: name, gen: name, acc: name, loc: name, gender: "m" };
  return db.city.create({
    data: {
      slug: input.slug ?? `testgrad-${n}`,
      code: `Q${n.toString(36)}`.slice(0, 3),
      kind: "CITY",
      name,
      localizedNames: { bs: grammar, ...input.extraNames },
      description: `${name} je grad za testiranje.`,
      centerLat: 44.54,
      centerLng: 18.67,
      defaultZoom: 13,
      bboxMinLat: 44.49,
      bboxMinLng: 18.6,
      bboxMaxLat: 44.59,
      bboxMaxLng: 18.74,
      isActive: input.isActive ?? true,
      sortOrder: input.sortOrder ?? 0,
      coverImageKey: input.coverImageKey ?? null,
      ...(input.coverAttribution ? { coverAttribution: input.coverAttribution } : {}),
    },
    select: { id: true, slug: true, name: true },
  });
}

export async function createAdminUnit(
  db: DbClient,
  input: { cityId: string; name: string; slug: string; type?: "MUNICIPALITY" | "LOCAL_COMMUNITY"; parentId?: string; isActive?: boolean; sortOrder?: number },
) {
  return db.administrativeUnit.create({
    data: {
      cityId: input.cityId,
      name: input.name,
      slug: input.slug,
      type: input.type ?? "MUNICIPALITY",
      parentId: input.parentId ?? null,
      isActive: input.isActive ?? true,
      sortOrder: input.sortOrder ?? 0,
    },
    select: { id: true, slug: true },
  });
}

export async function createInstitution(
  db: DbClient,
  input: { cityId: string; name?: string; slug?: string; logoKey?: string; isActive?: boolean; type?: InstitutionType },
) {
  const n = next();
  return db.institution.create({
    data: {
      cityId: input.cityId,
      slug: input.slug ?? `institucija-${n}`,
      name: input.name ?? `Gradska služba ${n}`,
      type: input.type ?? "CITY_ADMINISTRATION",
      verification: "SIMULATED",
      logoKey: input.logoKey ?? null,
      isActive: input.isActive ?? true,
    },
    select: { id: true, slug: true, name: true },
  });
}

export async function createMembership(
  db: DbClient,
  input: { userId: string; institutionId: string; grantedById: string; role?: MembershipRole },
) {
  return db.institutionMembership.create({
    data: { userId: input.userId, institutionId: input.institutionId, grantedById: input.grantedById, role: input.role ?? "OFFICER" },
    select: { id: true },
  });
}

export async function createCategory(
  db: DbClient,
  input: { slug?: string; name?: string; group?: CategoryGroup; iconKey?: string; isActive?: boolean; sortOrder?: number } = {},
) {
  const n = next();
  return db.category.create({
    data: {
      slug: input.slug ?? `kategorija-${n}`,
      group: input.group ?? "ROADS_TRAFFIC",
      name: input.name ?? `Kategorija ${n}`,
      description: "Oštećenja kolovoza i trotoara.",
      examples: "Rupe, ulegnuća, oštećeni rubnjaci",
      iconKey: input.iconKey ?? "road",
      defaultSeverity: "MEDIUM",
      safetyHint: null,
      isActive: input.isActive ?? true,
      sortOrder: input.sortOrder ?? 0,
    },
    select: { id: true, slug: true },
  });
}

export async function createReport(
  db: DbClient,
  input: {
    cityId: string;
    categoryId: string;
    authorId: string;
    status?: ReportStatus;
    isAnonymousPublic?: boolean;
    contentState?: "VISIBLE" | "HIDDEN" | "DELETED";
  },
) {
  return db.report.create({
    data: {
      cityId: input.cityId,
      categoryId: input.categoryId,
      authorId: input.authorId,
      title: "Rupa na kolovozu kod škole",
      description: "Duboka rupa na kolovozu ispred ulaza u školu, opasna za bicikliste.",
      searchText: "rupa na kolovozu kod skole",
      latitude: 44.54,
      longitude: 18.67,
      status: input.status ?? "SUBMITTED",
      isAnonymousPublic: input.isAnonymousPublic ?? false,
      contentState: input.contentState ?? "VISIBLE",
    },
    select: { id: true },
  });
}
