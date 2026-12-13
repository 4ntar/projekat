// Phase 15.2: a municipality's area in the workspace (T-AREA-*): its jurisdiction units and every unit below them,
// plus whatever is assigned to it. The context names the area, the queue and the map filter by it, the command
// centre counts it by status (resolved included), and the city overview („Uvid") opens on the municipality.
import {
  leadershipOverviewSchema,
  workspaceContextSchema,
  workspaceOverviewSchema,
  workspaceReportRowSchema,
  type ReportStatus,
} from "@mojgrad/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { DAY_MS } from "../src/core/time/clock.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createMembership, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, signIn, type SignedIn } from "./helpers/http.ts";
import { createCategoryIn, createCityAt, createUnitAt, insertReport, offset, SARAJEVO } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = new Date("2026-12-13T09:00:00.000Z");
const t = createTestApp({ TRUST_PROXY: "1" });

type Who = "centar" | "city" | "both";
type Key = "kosevo" | "centarLate" | "centarResolved" | "assignedOutside" | "outside" | "noUnit" | "hidden";
const w = {} as {
  sarajevo: { id: string; slug: string };
  units: Record<"centar" | "kosevo" | "novo" | "grbavica", { id: string; name: string }>;
  opcinaCentar: { id: string };
  users: Record<Who, TestUser>;
  reports: Record<Key, { id: string; number: number }>;
};

const sessions = new Map<Who, { agent: ReturnType<typeof browser>; s: SignedIn }>();
async function get(who: Who, path: string) {
  let entry = sessions.get(who);
  if (!entry) {
    const agent = browser(t.app);
    entry = { agent, s: await signIn(agent, w.users[who]) };
    sessions.set(who, entry);
  }
  const res = await entry.agent.get(`${API}${path}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as { data: unknown; meta?: unknown };
}
const numbers = (rows: unknown) => z.array(workspaceReportRowSchema).parse(rows).map((r) => r.number).sort((a, b) => a - b);
const of = (...keys: Key[]) => keys.map((k) => w.reports[k].number).sort((a, b) => a - b);

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  const db = t.db;
  t.clock.set(START);
  w.sarajevo = await createCityAt(db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  const category = await createCategoryIn(db, { name: "Udarne rupe" });
  const at = (north: number) => offset(SARAJEVO.center, north, 0);
  const centar = await createUnitAt(db, { cityId: w.sarajevo.id, name: "Centar", type: "MUNICIPALITY", ...at(0) });
  const novo = await createUnitAt(db, { cityId: w.sarajevo.id, name: "Novo Sarajevo", type: "MUNICIPALITY", ...at(-2000) });
  w.units = {
    centar,
    novo,
    kosevo: await createUnitAt(db, { cityId: w.sarajevo.id, name: "Koševo", parentId: centar.id, ...at(800) }),
    grbavica: await createUnitAt(db, { cityId: w.sarajevo.id, name: "Grbavica", parentId: novo.id, ...at(-2400) }),
  };
  const superAdmin = await createUser(db, { role: "SUPER_ADMIN" });
  w.opcinaCentar = await createInstitution(db, { cityId: w.sarajevo.id, name: "Općina Centar", type: "MUNICIPALITY" });
  const gradska = await createInstitution(db, { cityId: w.sarajevo.id, name: "Gradska uprava Sarajevo" });
  await db.institutionJurisdiction.create({ data: { institutionId: w.opcinaCentar.id, adminUnitId: centar.id } });
  w.users = {
    centar: await createUser(db, { displayName: "Službenica Centra" }),
    city: await createUser(db, { displayName: "Službenik grada" }),
    both: await createUser(db, { displayName: "Službenik oba" }),
  };
  const grant = (who: Who, institutionId: string) => createMembership(db, { userId: w.users[who].id, institutionId, grantedById: superAdmin.id });
  await grant("centar", w.opcinaCentar.id);
  await grant("city", gradska.id);
  await grant("both", w.opcinaCentar.id);
  await grant("both", gradska.id);

  const author = await createUser(db);
  const report = async (key: Key, input: { unit: string | null; status?: ReportStatus; late?: boolean; assignTo?: string; hidden?: boolean }) => {
    const r = await insertReport(db, {
      cityId: w.sarajevo.id,
      categoryId: category.id,
      authorId: author.id,
      adminUnitId: input.unit,
      title: `Područje test ${key}`,
      createdAt: new Date(START.getTime() - 5 * DAY_MS),
      ...(input.status ? { status: input.status } : {}),
      ...(input.hidden ? { contentState: "HIDDEN" as const, hiddenReason: "Test" } : {}),
    });
    if (input.late) await db.report.update({ where: { id: r.id }, data: { estimatedResolutionAt: new Date(START.getTime() - DAY_MS) } });
    if (input.assignTo) await db.reportAssignment.create({ data: { reportId: r.id, institutionId: input.assignTo, assignedById: superAdmin.id } });
    return r;
  };
  w.reports = {
    kosevo: await report("kosevo", { unit: w.units.kosevo.id }),
    centarLate: await report("centarLate", { unit: centar.id, status: "IN_PROGRESS", late: true }),
    centarResolved: await report("centarResolved", { unit: centar.id, status: "RESOLVED" }),
    // Outside the area but assigned to Općina Centar: it is theirs too.
    assignedOutside: await report("assignedOutside", { unit: w.units.grbavica.id, assignTo: w.opcinaCentar.id }),
    outside: await report("outside", { unit: w.units.grbavica.id, status: "VERIFIED" }),
    noUnit: await report("noUnit", { unit: null }),
    hidden: await report("hidden", { unit: w.units.kosevo.id, hidden: true }),
  };
});
afterAll(async () => {
  await t.close();
});

describe("a municipality's area in the workspace", () => {
  it("T-AREA-01 the context names the area by its top units; a city-wide membership means no area", async () => {
    const centar = workspaceContextSchema.parse((await get("centar", "/workspace/context")).data);
    expect(centar.areas).toEqual([{ citySlug: w.sarajevo.slug, units: [{ id: w.units.centar.id, name: "Centar" }] }]);
    expect(workspaceContextSchema.parse((await get("city", "/workspace/context")).data).areas).toEqual([]);
    // Općina Centar and the city administration together: the whole city stays theirs.
    expect(workspaceContextSchema.parse((await get("both", "/workspace/context")).data).areas).toEqual([]);
  });

  it("T-AREA-02 the queue's area=mine keeps the area's reports and those assigned to the institution, and works with search", async () => {
    const city = `/workspace/reports?city=${w.sarajevo.slug}`;
    expect(numbers((await get("centar", `${city}&area=mine`)).data)).toEqual(of("kosevo", "centarLate", "assignedOutside"));
    expect(numbers((await get("centar", `${city}&area=mine&status=RESOLVED`)).data)).toEqual(of("centarResolved"));
    // Without the filter the whole city's open reports, as before.
    expect(numbers((await get("centar", city)).data)).toEqual(of("kosevo", "centarLate", "assignedOutside", "outside", "noUnit"));
    // The search's own OR does not undo the area (both must hold).
    expect(numbers((await get("centar", `${city}&area=mine&q=${encodeURIComponent("Područje test")}`)).data)).toEqual(of("kosevo", "centarLate", "assignedOutside"));
    // Without an area, area=mine is the whole city.
    expect(numbers((await get("city", `${city}&area=mine`)).data)).toEqual(of("kosevo", "centarLate", "assignedOutside", "outside", "noUnit"));
  });

  it("T-AREA-03 the command centre counts the area by status, resolved included, as the database has it", async () => {
    const o = workspaceOverviewSchema.parse((await get("centar", `/workspace/overview?city=${w.sarajevo.slug}`)).data);
    const inArea = [w.reports.kosevo, w.reports.centarLate, w.reports.centarResolved, w.reports.assignedOutside].map((r) => r.id);
    const byStatus = await t.db.report.groupBy({ by: ["status"], where: { id: { in: inArea } }, _count: { _all: true } });
    expect(byStatus.map((g) => [g.status, g._count._all]).sort()).toEqual([
      ["IN_PROGRESS", 1],
      ["RESOLVED", 1],
      ["SUBMITTED", 2],
    ]);
    expect(o.area).toEqual({
      units: [{ id: w.units.centar.id, name: "Centar" }],
      total: 4,
      open: 3,
      overdue: 1,
      resolved: 1,
      // Lifecycle order.
      byStatus: [
        { status: "SUBMITTED", count: 2 },
        { status: "IN_PROGRESS", count: 1 },
        { status: "RESOLVED", count: 1 },
      ],
    });
    expect(workspaceOverviewSchema.parse((await get("city", `/workspace/overview?city=${w.sarajevo.slug}`)).data).area).toBeNull();
  });

  it("T-AREA-04 the map's area=mine shows the area's open reports; without it, the institution's assigned ones", async () => {
    const map = z.strictObject({ points: z.array(z.object({ number: z.int() }).loose()), truncated: z.boolean(), total: z.int() });
    const area = map.parse((await get("centar", `/workspace/map?city=${w.sarajevo.slug}&area=mine`)).data);
    expect(area.points.map((p) => p.number).sort((a, b) => a - b)).toEqual(of("kosevo", "centarLate", "assignedOutside"));
    expect(area.total).toBe(3);
    const assigned = map.parse((await get("centar", `/workspace/map?city=${w.sarajevo.slug}`)).data);
    expect(assigned.points.map((p) => p.number)).toEqual(of("assignedOutside"));
  });

  it("T-AREA-05 „Uvid“: the city overview opens a municipality's staff on their municipality, others on the whole city", async () => {
    const centar = leadershipOverviewSchema.parse((await get("centar", `/leadership/cities/${w.sarajevo.slug}/overview`)).data);
    expect(centar.unit?.id).toBe(w.units.centar.id);
    // The overview scopes by unit (Centar and Koševo), not by assignment: two open reports.
    expect(centar.kpis.open).toBe(2);
    expect(leadershipOverviewSchema.parse((await get("centar", `/leadership/cities/${w.sarajevo.slug}/overview?scope=city`)).data).unit).toBeNull();
    expect(leadershipOverviewSchema.parse((await get("both", `/leadership/cities/${w.sarajevo.slug}/overview`)).data).unit).toBeNull();
    expect(leadershipOverviewSchema.parse((await get("city", `/leadership/cities/${w.sarajevo.slug}/overview`)).data).unit).toBeNull();
  });
});
