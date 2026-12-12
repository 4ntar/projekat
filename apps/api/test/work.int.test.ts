// Field workers and their tasks against the real DB (Phase 14.4, docs/TESTING.md §4.3i, ARCHITECTURE ADR 026):
// invitations (T-WORK-02/03), no staff authority (T-WORK-04), tasks (T-WORK-05/06), approval through the
// lifecycle (T-WORK-07), the return loop (T-WORK-08), revocation (T-WORK-09), lifecycle and reassignment
// cancellations (T-WORK-10) and institution scoping (T-WORK-11). The route × actor matrix (worker archetype)
// covers every staff route refusing workers and every worker route refusing staff.
import { myWorkTaskSchema, myWorkTasksSchema, reportDetailSchema, reportWorkTasksSchema, sessionResponseSchema, workTaskSchema, type ReportStatus } from "@mojgrad/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLocalDiskStorage } from "../src/core/storage/storage.ts";
import { DAY_MS, HOUR_MS } from "../src/core/time/clock.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createMembership, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, mailsTo, signIn, tokenFromMail, type SignedIn } from "./helpers/http.ts";
import { createCategoryIn, createCityAt, insertReport, makeJpeg, SARAJEVO, tempStorageDir, TUZLA, uploadImage } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-12-11T09:00:00.000Z";
const tmp = tempStorageDir();
const t = createTestApp({ TRUST_PROXY: "1" }, { storage: createLocalDiskStorage(tmp.dir) });
/** A guest (no session). */
const request = () => browser(t.app);

const w = {} as {
  sarajevo: { id: string; slug: string };
  tuzla: { id: string; slug: string };
  category: { id: string };
  inst: { id: string; slug: string; name: string };
  other: { id: string; slug: string; name: string };
  instTz: { id: string; slug: string; name: string };
  superAdmin: TestUser;
  author: TestUser;
  users: Record<Who, TestUser>;
  memberships: Record<"workerA" | "workerB" | "workerOther", string>;
};
type Who = "admin" | "officer" | "officerOther" | "adminTz" | "workerA" | "workerB" | "workerOther" | "citizen";

const sessions = new Map<string, { agent: ReturnType<typeof browser>; s: SignedIn }>();
async function as(who: Who | TestUser) {
  const user = typeof who === "string" ? w.users[who] : who;
  let entry = sessions.get(user.id);
  if (!entry) {
    const agent = browser(t.app);
    entry = { agent, s: await signIn(agent, user) };
    sessions.set(user.id, entry);
  }
  const { agent, s } = entry;
  const h = (req: ReturnType<typeof agent.get>) => req.set("X-CSRF-Token", s.csrfToken);
  return {
    get: (p: string) => agent.get(`${API}${p}`),
    post: (p: string, body?: object) => h(agent.post(`${API}${p}`)).send(body ?? {}),
    put: (p: string, body?: object) => h(agent.put(`${API}${p}`)).send(body ?? {}),
    patch: (p: string, body: object) => h(agent.patch(`${API}${p}`)).send(body),
    del: (p: string) => h(agent.delete(`${API}${p}`)),
    upload: async (kind = "RESOLUTION") => {
      const res = await uploadImage(agent, s.csrfToken, await makeJpeg({ width: 900, height: 600 }), { kind });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      return res.body.data.imageId as string;
    },
  };
}

/** The raw agent and CSRF token of a signed-in archetype (for uploads of a chosen kind). */
async function sessionOf(who: Who) {
  await as(who);
  return sessions.get(w.users[who].id)!;
}

/** A visible report in Sarajevo, assigned to `institutionId` (the field-work institution by default). */
async function assignedReport(status: ReportStatus = "VERIFIED", institutionId = w.inst.id) {
  const r = await insertReport(t.db, { cityId: w.sarajevo.id, categoryId: w.category.id, authorId: w.author.id, status });
  await t.db.reportAssignment.create({ data: { reportId: r.id, institutionId, assignedById: w.users.officer.id } });
  return r;
}

const taskBody = (over: Record<string, unknown> = {}) => ({
  workerMembershipId: w.memberships.workerA,
  instructions: "Zakrpiti udarnu rupu i postaviti znak upozorenja dok se asfalt ne slegne.",
  expectedStatus: "VERIFIED",
  ...over,
});

async function createTask(reportId: string, over: Record<string, unknown> = {}) {
  const res = await (await as("officer")).post(`/reports/${reportId}/work-tasks`, taskBody(over));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return workTaskSchema.parse(res.body.data);
}

async function submit(who: Who, taskId: string, photos = 1, note?: string) {
  const s = await as(who);
  const imageIds: string[] = [];
  for (let i = 0; i < photos; i++) imageIds.push(await s.upload());
  const res = await s.post(`/users/me/work-tasks/${taskId}/submit`, { imageIds, ...(note ? { note } : {}) });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return { task: myWorkTaskSchema.parse(res.body.data), imageIds };
}

const notificationsOf = (userId: string, type: string) => t.db.notification.findMany({ where: { userId, type: type as never }, orderBy: { createdAt: "asc" } });
const auditOf = (action: string, entityId: string) => t.db.auditLog.findMany({ where: { action, entityId } });

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  t.clock.set(START);
  const db = t.db;
  w.sarajevo = await createCityAt(db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  w.tuzla = await createCityAt(db, { name: "Tuzla", code: "TZ", ...TUZLA });
  w.category = await createCategoryIn(db, { name: "Udarne rupe", group: "ROADS_TRAFFIC" });
  w.inst = await createInstitution(db, { cityId: w.sarajevo.id, name: "Komunalna služba Sarajevo" });
  w.other = await createInstitution(db, { cityId: w.sarajevo.id, name: "Služba za javnu rasvjetu Sarajevo" });
  w.instTz = await createInstitution(db, { cityId: w.tuzla.id, name: "Gradska uprava Tuzla" });
  w.superAdmin = await createUser(db, { role: "SUPER_ADMIN", displayName: "Super Admin" });
  w.author = await createUser(db, { displayName: "Autorica" });
  w.users = {
    admin: await createUser(db, { displayName: "Admin Komunalne" }),
    officer: await createUser(db, { displayName: "Službenica Komunalne" }),
    officerOther: await createUser(db, { displayName: "Službenik Rasvjete" }),
    adminTz: await createUser(db, { displayName: "Admin Tuzla" }),
    workerA: await createUser(db, { displayName: "Radnik Amer" }),
    workerB: await createUser(db, { displayName: "Radnica Belma" }),
    workerOther: await createUser(db, { displayName: "Radnik Rasvjete" }),
    citizen: await createUser(db, { displayName: "Komšinica" }),
  };
  const grant = (who: Who, institutionId: string, role: "OFFICER" | "INSTITUTION_ADMIN" | "WORKER") =>
    createMembership(db, { userId: w.users[who].id, institutionId, grantedById: w.superAdmin.id, role });
  await grant("admin", w.inst.id, "INSTITUTION_ADMIN");
  await grant("officer", w.inst.id, "OFFICER");
  await grant("officerOther", w.other.id, "OFFICER");
  await grant("adminTz", w.instTz.id, "INSTITUTION_ADMIN");
  w.memberships = {
    workerA: (await grant("workerA", w.inst.id, "WORKER")).id,
    workerB: (await grant("workerB", w.inst.id, "WORKER")).id,
    workerOther: (await grant("workerOther", w.other.id, "WORKER")).id,
  };
});
beforeEach(() => t.clock.set(START));
afterAll(async () => {
  await t.close();
  tmp.cleanup();
});

describe("T-WORK-02 inviting workers", () => {
  it("only an admin of the institution invites; the e-mail carries a one-time link and a re-invite replaces it", async () => {
    const email = "nova.radnica@mojgrad.test";
    expectProblem(await (await as("officer")).post(`/institutions/${w.inst.slug}/worker-invitations`, { email }), 403, "FORBIDDEN");
    expectProblem(await (await as("adminTz")).post(`/institutions/${w.inst.slug}/worker-invitations`, { email }), 403, "FORBIDDEN");
    expectProblem(await (await as("workerA")).post(`/institutions/${w.inst.slug}/worker-invitations`, { email }), 403, "FORBIDDEN");

    const admin = await as("admin");
    const first = await admin.post(`/institutions/${w.inst.slug}/worker-invitations`, { email: "Nova.Radnica@MojGrad.test" });
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({ email, invitedBy: "Admin Komunalne", expired: false });
    expect(Date.parse(first.body.data.expiresAt) - Date.parse(START)).toBe(7 * DAY_MS);
    const mail = mailsTo(t.mailer.outbox, email).at(-1)!;
    expect(mail.subject).toBe(`Poziv za terenskog radnika: ${w.inst.name}`);
    const firstToken = tokenFromMail(t.mailer.outbox, email, "/pozivnica");

    const again = await admin.post(`/institutions/${w.inst.slug}/worker-invitations`, { email });
    expect(again.status).toBe(201);
    const secondToken = tokenFromMail(t.mailer.outbox, email, "/pozivnica");
    expect(secondToken).not.toBe(firstToken);
    expectProblem(await request().post(`${API}/worker-invitations/preview`).send({ token: firstToken }), 400, "INVITATION_INVALID");
    expect((await request().post(`${API}/worker-invitations/preview`).send({ token: secondToken })).body.data).toEqual({
      institution: { slug: w.inst.slug, name: w.inst.name, cityName: "Sarajevo" },
      email,
      expiresAt: again.body.data.expiresAt,
    });

    const list = await admin.get(`/institutions/${w.inst.slug}/workers`);
    expect(list.body.data.canManage).toBe(true);
    expect(list.body.data.invitations.map((i: { email: string }) => i.email)).toEqual([email]);
    expect(list.body.data.workers.map((x: { displayName: string }) => x.displayName)).toEqual(["Radnica Belma", "Radnik Amer"]);
    // Officers see the workers (to give tasks), not the invitations.
    const asOfficer = await (await as("officer")).get(`/institutions/${w.inst.slug}/workers`);
    expect(asOfficer.body.data).toMatchObject({ canManage: false, invitations: [] });
    expect(await auditOf("worker.invited", again.body.data.id)).toHaveLength(1);

    // An address that already belongs to a member is refused.
    expectProblem(await admin.post(`/institutions/${w.inst.slug}/worker-invitations`, { email: w.users.officer.email }), 409, "ALREADY_MEMBER");
    // Withdrawing ends the link.
    expect((await admin.del(`/institutions/${w.inst.slug}/worker-invitations/${again.body.data.id}`)).status).toBe(204);
    expectProblem(await request().post(`${API}/worker-invitations/preview`).send({ token: secondToken }), 400, "INVITATION_INVALID");
    expect(await auditOf("worker.invitation_revoked", again.body.data.id)).toHaveLength(1);
  });
});


describe("T-WORK-03 accepting an invitation", () => {
  async function invite(email: string) {
    const res = await (await as("admin")).post(`/institutions/${w.inst.slug}/worker-invitations`, { email });
    expect(res.status).toBe(201);
    return tokenFromMail(t.mailer.outbox, email, "/pozivnica");
  }

  it("needs the invited address, verified; works once; the worker's session stays standard and lists the membership apart", async () => {
    const invitee = await createUser(t.db, { email: "dzenan.teren@mojgrad.test", displayName: "Dženan" });
    const stranger = await createUser(t.db, { email: "neko.drugi@mojgrad.test" });
    const token = await invite(invitee.email);

    expectProblem(await (await as(stranger)).post("/worker-invitations/accept", { token }), 403, "INVITATION_EMAIL_MISMATCH");
    expectProblem(await request().post(`${API}/worker-invitations/accept`).send({ token }), 401, "UNAUTHENTICATED");

    const s = await as(invitee);
    const accepted = await s.post("/worker-invitations/accept", { token });
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    expect(accepted.body.data).toEqual({ institution: { slug: w.inst.slug, name: w.inst.name } });
    expectProblem(await s.post("/worker-invitations/accept", { token }), 400, "INVITATION_INVALID");

    const membership = await t.db.institutionMembership.findFirstOrThrow({ where: { userId: invitee.id, revokedAt: null } });
    expect(membership).toMatchObject({ role: "WORKER", institutionId: w.inst.id, grantedById: w.users.admin.id });
    expect(await auditOf("worker.joined", membership.id)).toHaveLength(1);

    const session = sessionResponseSchema.parse((await s.get("/auth/session")).body).data;
    expect(session.memberships).toEqual([]);
    expect(session.workerMemberships).toEqual([{ institutionSlug: w.inst.slug, institutionName: w.inst.name, citySlug: w.sarajevo.slug }]);
    // A fresh sign-in as a worker gets the standard session policy, not the privileged staff one.
    await signIn(browser(t.app), invitee);
    const newest = await t.db.session.findFirstOrThrow({ where: { userId: invitee.id }, orderBy: { createdAt: "desc" } });
    expect(newest.isPrivileged).toBe(false);
  });

  it("refuses an unverified account, a current member and an expired link", async () => {
    const unverified = await createUser(t.db, { email: "nepotvrden.radnik@mojgrad.test", emailVerified: false });
    const token = await invite(unverified.email);
    expectProblem(await (await as(unverified)).post("/worker-invitations/accept", { token }), 403, "EMAIL_NOT_VERIFIED");

    const officerToken = await (async () => {
      // An invitation can be sent before the person becomes a member another way; accepting then is a conflict.
      const email = "kasnije.clan@mojgrad.test";
      const token = await invite(email);
      const user = await createUser(t.db, { email });
      await createMembership(t.db, { userId: user.id, institutionId: w.inst.id, grantedById: w.superAdmin.id });
      return { token, user };
    })();
    expectProblem(await (await as(officerToken.user)).post("/worker-invitations/accept", { token: officerToken.token }), 409, "ALREADY_MEMBER");

    const late = await createUser(t.db, { email: "zakasnio.radnik@mojgrad.test" });
    const lateToken = await invite(late.email);
    t.clock.advance(7 * DAY_MS + 1000);
    expectProblem(await request().post(`${API}/worker-invitations/preview`).send({ token: lateToken }), 400, "INVITATION_INVALID");
    expectProblem(await (await as(late)).post("/worker-invitations/accept", { token: lateToken }), 400, "INVITATION_INVALID");
    expect(await t.db.institutionMembership.count({ where: { userId: late.id } })).toBe(0);
  });
});

describe("T-WORK-04 a worker has no staff authority", () => {
  it("cannot change a status, triage, assign or answer officially, and uploads only completion photos", async () => {
    const r = await assignedReport();
    const worker = await as("workerA");
    expectProblem(await worker.patch(`/reports/${r.id}/status`, { expectedStatus: "VERIFIED", toStatus: "IN_PROGRESS" }), 403, "FORBIDDEN");
    expectProblem(await worker.patch(`/reports/${r.id}/triage`, { severity: "HIGH" }), 403, "FORBIDDEN");
    expectProblem(await worker.put(`/reports/${r.id}/assignment`, { institutionId: w.inst.id }), 403, "FORBIDDEN");
    expectProblem(await worker.get("/workspace/context"), 403, "FORBIDDEN");
    const official = await worker.post(`/reports/${r.id}/comments`, { body: "Izlazimo na teren.", asOfficial: true });
    expect(official.status).toBe(403);
    await worker.upload("RESOLUTION");
    const ws = await sessionOf("workerA");
    expectProblem(await uploadImage(ws.agent, ws.s.csrfToken, await makeJpeg({ width: 900, height: 600 }), { kind: "PROGRESS" }), 403, "FORBIDDEN");
    // A citizen cannot upload completion photos either.
    const citizen = await sessionOf("citizen");
    expectProblem(await uploadImage(citizen.agent, citizen.s.csrfToken, await makeJpeg({ width: 900, height: 600 }), { kind: "RESOLUTION" }), 403, "FORBIDDEN");
  });

  it("a worker membership adds nothing to an officer's workspace elsewhere", async () => {
    const both = await createUser(t.db, { displayName: "Službenik i radnik" });
    await createMembership(t.db, { userId: both.id, institutionId: w.other.id, grantedById: w.superAdmin.id, role: "OFFICER" });
    await createMembership(t.db, { userId: both.id, institutionId: w.instTz.id, grantedById: w.superAdmin.id, role: "WORKER" });
    const s = await as(both);
    const ctx = await s.get("/workspace/context");
    expect(ctx.status, JSON.stringify(ctx.body)).toBe(200);
    expect(ctx.body.data.memberships.map((m: { institution: { slug: string }; role: string }) => [m.institution.slug, m.role])).toEqual([[w.other.slug, "OFFICER"]]);
    expect(ctx.body.data.assignable.every((i: { citySlug: string }) => i.citySlug === w.sarajevo.slug)).toBe(true);
    expectProblem(await s.get(`/workspace/overview?city=${w.tuzla.slug}`), 403, "FORBIDDEN");
  });
});


describe("T-WORK-05 giving a task", () => {
  it("only officers of the assigned institution, for a verified report with no active task, to one of its workers", async () => {
    const r = await assignedReport("VERIFIED");
    expectProblem(await (await as("officerOther")).post(`/reports/${r.id}/work-tasks`, taskBody()), 403, "FORBIDDEN");
    expectProblem(await (await as("adminTz")).post(`/reports/${r.id}/work-tasks`, taskBody()), 403, "FORBIDDEN");
    const officer = await as("officer");
    expectProblem(await officer.post(`/reports/${r.id}/work-tasks`, taskBody({ workerMembershipId: w.memberships.workerOther })), 422, "VALIDATION_FAILED");
    expectProblem(await officer.post(`/reports/${r.id}/work-tasks`, taskBody({ expectedStatus: "SUBMITTED" })), 409, "REPORT_STATUS_CONFLICT");
    expectProblem(await officer.post(`/reports/${r.id}/work-tasks`, taskBody({ dueAt: "2026-12-10T09:00:00.000Z" })), 422, "VALIDATION_FAILED");

    const task = await createTask(r.id, { dueAt: "2026-12-12T15:00:00.000Z" });
    expect(task).toMatchObject({ state: "OPEN", worker: { membershipId: w.memberships.workerA, displayName: "Radnik Amer", active: true }, createdBy: "Službenica Komunalne", permissions: { canReview: false, canCancel: true } });
    expectProblem(await officer.post(`/reports/${r.id}/work-tasks`, taskBody({ workerMembershipId: w.memberships.workerB })), 409, "WORK_TASK_ALREADY_ACTIVE");
    const view = reportWorkTasksSchema.parse((await officer.get(`/reports/${r.id}/work-tasks`)).body.data);
    expect(view).toMatchObject({ canCreate: false, tasks: [{ id: task.id }] });
    // The institution's own workers only (sorted by name), never another institution's.
    const names = view.workers.map((x) => x.displayName);
    expect(names).toEqual(expect.arrayContaining(["Radnica Belma", "Radnik Amer"]));
    expect(names).not.toContain("Radnik Rasvjete");
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "bs")));

    const [n] = await notificationsOf(w.users.workerA.id, "WORK_TASK_ASSIGNED");
    expect(n?.data).toMatchObject({ taskId: task.id, audience: "worker", reportNumber: r.number });
    const list = await (await as("workerA")).get("/notifications");
    expect(list.body.data.find((x: { type: string }) => x.type === "WORK_TASK_ASSIGNED")?.href).toBe(`/zadaci/${task.id}`);
    expect(await auditOf("work_task.created", task.id)).toHaveLength(1);
  });

  it("refuses reports that cannot take work yet, and can start the work in the same step", async () => {
    const submitted = await assignedReport("SUBMITTED");
    expectProblem(await (await as("officer")).post(`/reports/${submitted.id}/work-tasks`, taskBody({ expectedStatus: "SUBMITTED" })), 409, "REPORT_NOT_READY_FOR_WORK");
    const unassigned = await insertReport(t.db, { cityId: w.sarajevo.id, categoryId: w.category.id, authorId: w.author.id, status: "VERIFIED" });
    expectProblem(await (await as("officer")).post(`/reports/${unassigned.id}/work-tasks`, taskBody()), 409, "REPORT_NOT_READY_FOR_WORK");

    const r = await assignedReport("VERIFIED");
    await createTask(r.id, { startWork: true });
    const detail = reportDetailSchema.parse((await request().get(`${API}/reports/${r.id}`)).body.data);
    expect(detail.status).toBe("IN_PROGRESS");
    expect(detail.history.at(-1)).toMatchObject({ fromStatus: "VERIFIED", toStatus: "IN_PROGRESS", actor: { kind: "institution", institution: { slug: w.inst.slug } } });
  });
});

describe("T-WORK-06 the worker's own tasks and photos", () => {
  it("shows a worker only their own tasks and accepts only their own fresh completion photos", async () => {
    const r = await assignedReport();
    const task = await createTask(r.id);
    const mine = myWorkTasksSchema.parse((await (await as("workerA")).get("/users/me/work-tasks")).body.data);
    expect(mine.active.map((x) => x.id)).toContain(task.id);
    expect(mine.active.find((x) => x.id === task.id)).toMatchObject({ canSubmit: true, report: { number: r.number, title: r.title }, institution: { slug: w.inst.slug } });
    expectProblem(await (await as("workerB")).get(`/users/me/work-tasks/${task.id}`), 404, "NOT_FOUND");
    expect(myWorkTasksSchema.parse((await (await as("workerB")).get("/users/me/work-tasks")).body.data).active.map((x) => x.id)).not.toContain(task.id);

    const workerA = await as("workerA");
    const someoneElses = await (await as("workerB")).upload();
    expectProblem(await workerA.post(`/users/me/work-tasks/${task.id}/submit`, { imageIds: [someoneElses] }), 422, "PENDING_IMAGE_INVALID");
    const citizenPhoto = await (await as("workerA")).upload("EVIDENCE");
    expectProblem(await workerA.post(`/users/me/work-tasks/${task.id}/submit`, { imageIds: [citizenPhoto] }), 422, "PENDING_IMAGE_INVALID");
    const four = [await workerA.upload(), await workerA.upload(), await workerA.upload(), await workerA.upload()];
    expectProblem(await workerA.post(`/users/me/work-tasks/${task.id}/submit`, { imageIds: four }), 400, "VALIDATION_FAILED");
    expectProblem(await (await as("workerB")).post(`/users/me/work-tasks/${task.id}/submit`, { imageIds: [someoneElses] }), 404, "NOT_FOUND");
    expect((await t.db.workTask.findUniqueOrThrow({ where: { id: task.id } })).state).toBe("OPEN");

    const { task: sent } = await submit("workerA", task.id, 2, "Rupa zakrpljena, znak postavljen.");
    expect(sent).toMatchObject({ state: "SUBMITTED", canSubmit: false, completionNote: "Rupa zakrpljena, znak postavljen." });
    expect(sent.photos).toHaveLength(2);
    expectProblem(await workerA.post(`/users/me/work-tasks/${task.id}/submit`, { imageIds: [await workerA.upload()] }), 409, "WORK_TASK_STATE_CONFLICT");
    const [n] = await notificationsOf(w.users.officer.id, "WORK_TASK_SUBMITTED");
    expect(n?.data).toMatchObject({ taskId: task.id, audience: "staff" });
    // Submitted photos are kept for the review: they no longer expire with ordinary pending uploads.
    expect(await t.db.reportImage.count({ where: { workTaskId: task.id, expiresAt: null, state: "PENDING" } })).toBe(2);
  });
});

describe("T-WORK-07 approval resolves the report exactly once", () => {
  it("one of two concurrent approvals wins; the report is resolved with the note and the worker's photos, without the worker's name", async () => {
    const r = await assignedReport("IN_PROGRESS");
    const task = await createTask(r.id, { expectedStatus: "IN_PROGRESS" });
    const { imageIds } = await submit("workerA", task.id, 2);
    const body = { expectedStatus: "IN_PROGRESS", resolutionNote: "Udarna rupa je sanirana." };
    const [a, b] = await Promise.all([(await as("officer")).post(`/work-tasks/${task.id}/approve`, body), (await as("admin")).post(`/work-tasks/${task.id}/approve`, body)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const loser = a.status === 409 ? a : b;
    expect(["WORK_TASK_STATE_CONFLICT", "REPORT_STATUS_CONFLICT"]).toContain(loser.body.code);

    const row = await t.db.report.findUniqueOrThrow({ where: { id: r.id } });
    expect(row).toMatchObject({ status: "RESOLVED", resolutionCycle: 1 });
    expect(await t.db.reportStatusHistory.count({ where: { reportId: r.id, toStatus: "RESOLVED" } })).toBe(1);
    const approved = await t.db.workTask.findUniqueOrThrow({ where: { id: task.id } });
    expect(approved.state).toBe("APPROVED");

    const detail = reportDetailSchema.parse((await request().get(`${API}/reports/${r.id}`)).body.data);
    const resolved = detail.history.find((h) => h.toStatus === "RESOLVED")!;
    expect(resolved.reason).toBe("Udarna rupa je sanirana.");
    expect(resolved.evidence.map((e) => e.id).sort()).toEqual([...imageIds].sort());
    expect(resolved.actor).toMatchObject({ kind: "institution", institution: { slug: w.inst.slug } });
    expect(JSON.stringify(detail)).not.toContain("Radnik Amer");
    // The gallery stays the citizen's: completion photos belong to the „Riješeno" step.
    expect(detail.images).toEqual([]);

    expect((await notificationsOf(w.users.workerA.id, "WORK_TASK_APPROVED")).map((n) => n.reportId)).toContain(r.id);
    expect(await auditOf("work_task.approved", task.id)).toHaveLength(1);
    const mine = myWorkTasksSchema.parse((await (await as("workerA")).get("/users/me/work-tasks")).body.data);
    expect(mine.recent.find((x) => x.id === task.id)).toMatchObject({ state: "APPROVED", canSubmit: false });
  });

  it("a stale expected status is refused and the task keeps waiting", async () => {
    const r = await assignedReport("IN_PROGRESS");
    const task = await createTask(r.id, { expectedStatus: "IN_PROGRESS" });
    await submit("workerA", task.id);
    expectProblem(await (await as("officer")).post(`/work-tasks/${task.id}/approve`, { expectedStatus: "VERIFIED", resolutionNote: "Riješeno." }), 409, "REPORT_STATUS_CONFLICT");
    expect((await t.db.workTask.findUniqueOrThrow({ where: { id: task.id } })).state).toBe("SUBMITTED");
    expect((await t.db.report.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("IN_PROGRESS");
    expectProblem(await (await as("officer")).post(`/work-tasks/${task.id}/approve`, { expectedStatus: "IN_PROGRESS", resolutionNote: "" }), 400, "VALIDATION_FAILED");
  });
});

describe("T-WORK-08 the return loop", () => {
  it("sends work back with a note; the next submission replaces the photos and can then be approved", async () => {
    const r = await assignedReport();
    const task = await createTask(r.id);
    const first = await submit("workerA", task.id, 2);
    // The review and the second round happen later (an hour apart: within the staff session's idle timeout).
    t.clock.advance(HOUR_MS);
    expectProblem(await (await as("officer")).post(`/work-tasks/${task.id}/return`, { note: "x" }), 400, "VALIDATION_FAILED");
    const back = await (await as("officer")).post(`/work-tasks/${task.id}/return`, { note: "Na fotografiji se ne vidi znak upozorenja." });
    expect(back.status).toBe(200);
    expect(workTaskSchema.parse(back.body.data)).toMatchObject({ state: "RETURNED", reviewNote: "Na fotografiji se ne vidi znak upozorenja.", reviewedBy: "Službenica Komunalne" });
    expectProblem(await (await as("officer")).post(`/work-tasks/${task.id}/approve`, { expectedStatus: "VERIFIED", resolutionNote: "Riješeno." }), 409, "WORK_TASK_STATE_CONFLICT");
    expect(await notificationsOf(w.users.workerA.id, "WORK_TASK_RETURNED")).toHaveLength(1);
    const returned = myWorkTaskSchema.parse((await (await as("workerA")).get(`/users/me/work-tasks/${task.id}`)).body.data);
    expect(returned).toMatchObject({ state: "RETURNED", canSubmit: true, reviewNote: "Na fotografiji se ne vidi znak upozorenja." });

    // Keep one earlier photo, add a new one: the dropped photo is released to the purge.
    t.clock.advance(HOUR_MS);
    const workerA = await as("workerA");
    const fresh = await workerA.upload();
    const again = await workerA.post(`/users/me/work-tasks/${task.id}/submit`, { imageIds: [first.imageIds[0], fresh] });
    expect(again.status, JSON.stringify(again.body)).toBe(200);
    expect(myWorkTaskSchema.parse(again.body.data).photos.map((p) => p.id)).toEqual([first.imageIds[0], fresh]);
    const dropped = await t.db.reportImage.findUniqueOrThrow({ where: { id: first.imageIds[1]! } });
    expect(dropped).toMatchObject({ workTaskId: null, state: "PENDING" });
    expect(dropped.expiresAt!.getTime()).toBeLessThanOrEqual(t.clock.now().getTime());

    const ok = await (await as("officer")).post(`/work-tasks/${task.id}/approve`, { expectedStatus: "VERIFIED", resolutionNote: "Saniran kolovoz, postavljen znak." });
    expect(ok.status).toBe(200);
    expect(workTaskSchema.parse(ok.body.data)).toMatchObject({ state: "APPROVED", reviewNote: "Na fotografiji se ne vidi znak upozorenja." });
    expect(await notificationsOf(w.users.officer.id, "WORK_TASK_SUBMITTED").then((ns) => ns.filter((n) => (n.data as { taskId?: string }).taskId === task.id))).toHaveLength(2);
  });
});

describe("T-WORK-09 removing a worker", () => {
  it("ends their access at once, cancels their active tasks and hands them back to the officer", async () => {
    const leaving = await createUser(t.db, { displayName: "Radnik Odlazi" });
    const membership = await createMembership(t.db, { userId: leaving.id, institutionId: w.inst.id, grantedById: w.users.admin.id, role: "WORKER" });
    const r = await assignedReport();
    const task = await createTask(r.id, { workerMembershipId: membership.id });
    const s = await as(leaving);
    const photo = await s.upload();
    expect((await s.post(`/users/me/work-tasks/${task.id}/submit`, { imageIds: [photo] })).status).toBe(200);

    expectProblem(await (await as("officer")).del(`/institutions/${w.inst.slug}/workers/${membership.id}`), 403, "FORBIDDEN");
    expect((await (await as("admin")).del(`/institutions/${w.inst.slug}/workers/${membership.id}`)).status).toBe(204);

    expectProblem(await s.get("/users/me/work-tasks"), 403, "FORBIDDEN");
    const cancelled = await t.db.workTask.findUniqueOrThrow({ where: { id: task.id } });
    expect(cancelled).toMatchObject({ state: "CANCELLED", cancelReason: "WORKER_REVOKED", cancelledById: w.users.admin.id });
    expect(await t.db.reportImage.findUniqueOrThrow({ where: { id: photo } })).toMatchObject({ workTaskId: null, state: "PENDING" });
    const [n] = (await notificationsOf(w.users.officer.id, "WORK_TASK_CANCELLED")).filter((x) => (x.data as { taskId?: string }).taskId === task.id);
    expect(n?.data).toMatchObject({ audience: "staff", reason: "WORKER_REVOKED" });
    expect(await auditOf("worker.revoked", membership.id)).toHaveLength(1);
    expect(await auditOf("work_task.cancelled", task.id)).toHaveLength(1);
    // The report can take a new task at once.
    expect((await (await as("officer")).get(`/reports/${r.id}/work-tasks`)).body.data.canCreate).toBe(true);
  });
});

describe("T-WORK-10 the report moving on ends its task", () => {
  it("resolving or rejecting without the task, or reassigning the report, cancels it and tells the worker", async () => {
    const officer = await as("officer");
    const resolvedDirectly = await assignedReport();
    const t1 = await createTask(resolvedDirectly.id);
    expect((await officer.patch(`/reports/${resolvedDirectly.id}/status`, { expectedStatus: "VERIFIED", toStatus: "RESOLVED", reason: "Sanirano u redovnom održavanju." })).status).toBe(200);
    expect(await t.db.workTask.findUniqueOrThrow({ where: { id: t1.id } })).toMatchObject({ state: "CANCELLED", cancelReason: "REPORT_CLOSED" });

    const moved = await assignedReport();
    const t2 = await createTask(moved.id);
    expect((await officer.put(`/reports/${moved.id}/assignment`, { institutionId: w.other.id })).status).toBe(200);
    expect(await t.db.workTask.findUniqueOrThrow({ where: { id: t2.id } })).toMatchObject({ state: "CANCELLED", cancelReason: "REPORT_REASSIGNED" });

    const kept = await assignedReport();
    const t3 = await createTask(kept.id);
    expect((await officer.put(`/reports/${kept.id}/assignment`, { institutionId: w.inst.id, note: "Hitno" })).status).toBe(200);
    expect((await t.db.workTask.findUniqueOrThrow({ where: { id: t3.id } })).state).toBe("OPEN");

    const reasons = (await notificationsOf(w.users.workerA.id, "WORK_TASK_CANCELLED")).map((n) => (n.data as { taskId: string; reason: string }));
    expect(reasons).toEqual(expect.arrayContaining([expect.objectContaining({ taskId: t1.id, reason: "REPORT_CLOSED" }), expect.objectContaining({ taskId: t2.id, reason: "REPORT_REASSIGNED" })]));
    expect(myWorkTasksSchema.parse((await (await as("workerA")).get("/users/me/work-tasks")).body.data).active.map((x) => x.id)).not.toContain(t1.id);

    // An officer's own cancel needs an active task.
    const own = await officer.post(`/work-tasks/${t3.id}/cancel`, { note: "Radove preuzima druga ekipa." });
    expect(workTaskSchema.parse(own.body.data)).toMatchObject({ state: "CANCELLED", cancelReason: "STAFF", cancelNote: "Radove preuzima druga ekipa." });
    expectProblem(await officer.post(`/work-tasks/${t3.id}/cancel`, {}), 409, "WORK_TASK_STATE_CONFLICT");
  });
});

describe("T-WORK-11 tasks stay inside their institution", () => {
  it("another institution's officer, another city's admin and the worker of another institution never see or act on the task", async () => {
    const r = await assignedReport();
    const task = await createTask(r.id);
    await submit("workerA", task.id);
    for (const who of ["officerOther", "adminTz"] as const) {
      const s = await as(who);
      expectProblem(await s.post(`/work-tasks/${task.id}/approve`, { expectedStatus: "VERIFIED", resolutionNote: "Riješeno." }), 404, "NOT_FOUND");
      expectProblem(await s.post(`/work-tasks/${task.id}/return`, { note: "Ponovi." }), 404, "NOT_FOUND");
      expectProblem(await s.post(`/work-tasks/${task.id}/cancel`, {}), 404, "NOT_FOUND");
    }
    const other = reportWorkTasksSchema.parse((await (await as("officerOther")).get(`/reports/${r.id}/work-tasks`)).body.data);
    expect(other).toEqual({ tasks: [], workers: [], canCreate: false });
    expectProblem(await (await as("adminTz")).get(`/reports/${r.id}/work-tasks`), 403, "FORBIDDEN");
    expectProblem(await (await as("workerOther")).get(`/users/me/work-tasks/${task.id}`), 404, "NOT_FOUND");
    expectProblem(await (await as("adminTz")).get(`/institutions/${w.inst.slug}/workers`), 403, "FORBIDDEN");

    const queue = (await (await as("officer")).get(`/workspace/work-tasks?city=${w.sarajevo.slug}`)).body.data as { id: string; state: string }[];
    expect(queue[0]?.state).toBe("SUBMITTED");
    expect(queue.map((x) => x.id)).toContain(task.id);
    expect((await (await as("officerOther")).get("/workspace/work-tasks")).body.data.map((x: { id: string }) => x.id)).not.toContain(task.id);
  });
});
