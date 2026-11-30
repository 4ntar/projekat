// Phase 10 query review: the staff priority queue must rank and count the whole queue, whatever its size.
// Regression for a `take: 2000` without ORDER BY that scored an arbitrary subset once a city had more
// than 2,000 active reports (docs/PERFORMANCE.md).
import { normalizeForSearch, workspaceReportRowSchema } from "@mojgrad/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createMembership, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, signIn } from "./helpers/http.ts";
import { createCategoryIn, createCityAt, SARAJEVO } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const t = createTestApp();
const BULK = 2_050;
const w = {} as { city: { id: string; slug: string }; staff: TestUser; urgentId: string };

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  const db = t.db;
  w.city = await createCityAt(db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  const category = await createCategoryIn(db, { name: "Udarne rupe", group: "ROADS_TRAFFIC" });
  const admin = await createUser(db, { role: "SUPER_ADMIN" });
  const author = await createUser(db, { displayName: "Autor" });
  w.staff = await createUser(db, { displayName: "Službenica" });
  const inst = await createInstitution(db, { cityId: w.city.id, name: "Gradska uprava" });
  await createMembership(db, { userId: w.staff.id, institutionId: inst.id, grantedById: admin.id });

  const createdAt = new Date("2026-11-28T10:00:00.000Z");
  const row = (i: number, severity: "LOW" | "CRITICAL") => {
    const title = severity === "CRITICAL" ? "Otvoren šaht nasred ceste" : `Manja rupa broj ${i}`;
    const description = "Opis problema dovoljno dug za validaciju prijave.";
    return {
      cityId: w.city.id,
      categoryId: category.id,
      authorId: author.id,
      title,
      description,
      searchText: normalizeForSearch(`${title} ${description}`),
      latitude: SARAJEVO.center.lat,
      longitude: SARAJEVO.center.lng,
      status: "SUBMITTED" as const,
      statusChangedAt: createdAt,
      severity,
      createdAt,
    };
  };
  // The urgent report is inserted last, behind more than 2,000 low-priority ones.
  await db.report.createMany({ data: Array.from({ length: BULK }, (_, i) => row(i, "LOW")) });
  w.urgentId = (await db.report.create({ data: row(BULK, "CRITICAL"), select: { id: true } })).id;
});
afterAll(async () => {
  await t.close();
});

describe("workspace queue at scale", () => {
  it("T-WS-QUEUE-01 ranks and counts every active report, not an arbitrary first 2,000", async () => {
    const agent = browser(t.app);
    await signIn(agent, w.staff);
    const res = await agent.get(`${API}/workspace/reports?city=${w.city.slug}&sort=priority&pageSize=25`);
    expect(res.status).toBe(200);
    const rows = z.array(workspaceReportRowSchema).parse(res.body.data);
    expect(rows[0]?.id).toBe(w.urgentId);
    expect(res.body.meta).toMatchObject({ total: BULK + 1, page: 1, pageSize: 25, totalPages: Math.ceil((BULK + 1) / 25) });

    const last = await agent.get(`${API}/workspace/reports?city=${w.city.slug}&sort=priority&pageSize=25&page=${Math.ceil((BULK + 1) / 25)}`);
    expect(z.array(workspaceReportRowSchema).parse(last.body.data)).toHaveLength((BULK + 1) % 25 || 25);
  });
});
