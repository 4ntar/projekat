// Field workers end to end on a phone (Phase 14.4, docs/TESTING.md §6.2, T-WORK-E2E-01): the institution
// admin invites a worker by e-mail, the worker accepts with the invited account, an officer gives a task from
// the report sheet, the worker sends completion photos from /zadaci, the officer sends the work back once
// and then approves it, and the report is resolved publicly with the worker's photos but not their name.
// Since Phase 15.3 (ADR 030, T-WACC-E2E-01) also an account the admin makes: its temporary password, shown once,
// and the worker's first sign-in, where they choose their own password and accept the terms.
// Mobile project only: it registers one account (registrations are rate-limited per IP).
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { apiAs, asUser, createReport, testPhoto } from "./support/api.ts";
import { appLink, uniqueEmail, waitForMail } from "./support/mail.ts";
import { ACCOUNTS, expect, signIn, test } from "./support/test.ts";

test.skip(({ isMobile }) => !isMobile, "the worker's flow is a phone flow; it runs once, in the mobile project");
test.use({ viewport: { width: 390, height: 844 } });

const INSTITUTION = "gradska-uprava-sarajevo";
const PASSWORD = "Teren-Lopata-Asfalt-73";

/** A JPEG from the gallery input (the camera input is the same file input with `capture`). */
async function addPhoto(page: Page, shade: number) {
  await page.locator('input[type="file"]:not([capture])').setInputFiles({ name: `zavrseno-${shade}.jpg`, mimeType: "image/jpeg", buffer: await testPhoto(shade, 140, 90) });
}

test("T-WORK-E2E-01 invite, accept, give a task, send photos, return once, approve", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const workerEmail = uniqueEmail("e2e.radnik");

  // ── The citizen's report, assigned to the institution and verified (arranged through the API) ──
  const citizen = await asUser(browser, ACCOUNTS.citizen);
  const report = await createReport(citizen.page, {
    category: "udarne-rupe",
    title: "Udarna rupa ispred škole",
    description: "Duboka udarna rupa na kolovozu ispred ulaza u školu, opasna za bicikliste.",
  });
  await citizen.context.close();

  await signIn(page, ACCOUNTS.staff, "/radni-prostor/radnici");
  const staffApi = await apiAs(page);
  const { data: ctx } = await staffApi.get<{ data: { assignable: { id: string; slug: string }[] } }>("/workspace/context");
  const institutionId = ctx.assignable.find((i) => i.slug === INSTITUTION)!.id;
  await staffApi.put(`/reports/${report.id}/assignment`, { institutionId });
  await staffApi.patch(`/reports/${report.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "VERIFIED" });

  // ── The institution admin invites the worker ───────────────────────────────────────────────────
  await expect(page.getByRole("heading", { name: "Terenski rad", level: 1 })).toBeVisible();
  // „Dodaj radnika" opens on „Napravi račun" (Phase 15.3); this worker already has an account, so: an invitation.
  await page.getByRole("radio", { name: "Pošalji pozivnicu" }).click();
  await page.getByLabel("E-mail adresa radnika").fill(workerEmail);
  await page.getByRole("button", { name: "Pošalji poziv" }).click();
  await expect(page.getByText(`Poziv je poslan na ${workerEmail}`)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Poslani pozivi" })).toBeVisible();

  // ── The worker registers with the invited address and accepts ──────────────────────────────────
  const workerContext = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, locale: "bs-BA", timezoneId: "Europe/Sarajevo", serviceWorkers: "block" });
  await workerContext.route(/^https?:\/\/(?!(?:localhost|127\.0\.0\.1)(?::\d+)?\/)/, (r) => r.abort());
  const worker = await workerContext.newPage();
  const register = await worker.request.post("/api/v1/auth/register", {
    headers: { origin: test.info().project.use.baseURL! },
    data: { email: workerEmail, password: PASSWORD, displayName: "E2E Radnik Teren", primaryCitySlug: "sarajevo", acceptTerms: true },
  });
  // 202: the verification e-mail was sent (the e2e API sends mail to Mailpit).
  expect(register.status(), await register.text()).toBe(202);
  const verify = await waitForMail(worker.request, workerEmail, /Potvrdi e-mail/);
  await worker.goto(appLink(verify.text, "/potvrda-emaila"));
  await expect(worker.getByText("E-mail je potvrđen. Sve je spremno!")).toBeVisible();

  const invitation = await waitForMail(worker.request, workerEmail, /Poziv za terenskog radnika/);
  await worker.goto(appLink(invitation.text, "/pozivnica"));
  await expect(worker.getByRole("heading", { name: "Gradska uprava — Sarajevo te poziva u terensku ekipu" })).toBeVisible();
  await worker.getByRole("button", { name: "Prihvati poziv" }).click();
  await expect(worker).toHaveURL(/\/zadaci$/);
  await expect(worker.getByRole("heading", { name: "Nemaš otvorenih zadataka" })).toBeVisible();

  // ── An officer gives the task from the report sheet's „Teren" tab ──────────────────────────────
  const { data: crew } = await staffApi.get<{ data: { workers: { membershipId: string; displayName: string }[] } }>(`/institutions/${INSTITUTION}/workers`);
  const membershipId = crew.workers.find((w) => w.displayName === "E2E Radnik Teren")!.membershipId;
  await page.goto(`/radni-prostor/prijave?prijava=${report.number}`);
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("tab", { name: "Teren" }).click();
  await sheet.getByLabel("Radnik", { exact: true }).selectOption(membershipId);
  await sheet.getByLabel("Šta treba uraditi").fill("Zakrpiti udarnu rupu i postaviti znak upozorenja.");
  await sheet.getByRole("button", { name: "Daj zadatak" }).click();
  await expect(page.getByText("Zadatak je poslan radniku")).toBeVisible();
  await expect(sheet.getByText("Dodijeljen", { exact: true })).toBeVisible();

  // ── The worker sends the finished work ─────────────────────────────────────────────────────────
  await worker.goto("/zadaci");
  await worker.getByRole("link", { name: new RegExp(`#${report.number}`) }).click();
  await expect(worker.getByRole("heading", { name: `#${report.number} · ${report.title}`, level: 1 })).toBeVisible();
  await expect(worker.getByText("Zakrpiti udarnu rupu i postaviti znak upozorenja.")).toBeVisible();
  await expect(worker.getByRole("link", { name: "Upute do lokacije" })).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=/);
  const send = worker.getByRole("button", { name: "Pošalji na pregled" });
  await expect(send).toBeDisabled();
  await addPhoto(worker, 60);
  await expect(worker.getByText("1 od 3", { exact: true })).toBeVisible();
  await expect(send).toBeEnabled();
  await send.click();
  await expect(worker.getByRole("heading", { name: "Poslano na pregled" })).toBeVisible();

  // ── The officer sends it back once ─────────────────────────────────────────────────────────────
  await page.reload();
  await sheet.getByRole("tab", { name: "Teren" }).click();
  await expect(sheet.getByText("Čeka pregled", { exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "Vrati na doradu" }).click();
  await sheet.getByLabel("Šta treba doraditi").fill("Na fotografiji se ne vidi znak upozorenja.");
  await sheet.getByRole("button", { name: "Vrati na doradu" }).click();
  await expect(page.getByText("Zadatak je vraćen radniku")).toBeVisible();

  await worker.reload();
  await expect(worker.getByRole("heading", { name: "Vraćeno na doradu" })).toBeVisible();
  await expect(worker.getByText("Na fotografiji se ne vidi znak upozorenja.")).toBeVisible();
  await addPhoto(worker, 200);
  await expect(worker.getByText("1 od 3", { exact: true })).toBeVisible();
  await worker.getByLabel("Napomena za službenika").fill("Znak je postavljen lijevo od rupe.");
  await worker.getByRole("button", { name: "Pošalji na pregled" }).click();
  await expect(worker.getByRole("heading", { name: "Poslano na pregled" })).toBeVisible();

  // ── The officer approves: the report is resolved ───────────────────────────────────────────────
  await page.reload();
  await sheet.getByRole("tab", { name: "Teren" }).click();
  await expect(sheet.getByText("Znak je postavljen lijevo od rupe.")).toBeVisible();
  await sheet.getByRole("button", { name: "Odobri i riješi prijavu" }).click();
  await sheet.getByLabel("Javna napomena o rješenju").fill("Udarna rupa je sanirana, a znak upozorenja postavljen.");
  await sheet.getByRole("button", { name: "Odobri i riješi prijavu" }).click();
  await expect(page.getByText("Posao je odobren, a prijava riješena")).toBeVisible();

  // ── Publicly: resolved with the note and the photo, without the worker's name ─────────────────
  await worker.goto(`/prijave/${report.number}`);
  await expect(worker.getByText("Udarna rupa je sanirana, a znak upozorenja postavljen.").first()).toBeVisible();
  const { data: detail } = await (await apiAs(worker)).get<{ data: { status: string; history: { toStatus: string; evidence: unknown[] }[] } }>(`/reports/${report.id}`);
  expect(detail.status).toBe("RESOLVED");
  expect(detail.history.find((h) => h.toStatus === "RESOLVED")?.evidence).toHaveLength(1);
  // The page itself (the signed-in worker's own name is in the app's account menu, not in the report).
  await expect(worker.locator("main").getByText("E2E Radnik Teren")).toHaveCount(0);

  await worker.goto("/zadaci");
  await expect(worker.getByRole("heading", { name: /Završeno u posljednjih 30 dana/ })).toBeVisible();
  await expect(worker.getByText("Odobren", { exact: true })).toBeVisible();
  await workerContext.close();
});

test("T-WACC-E2E-01 the admin makes a worker's account; the first sign-in sets the worker's own password", async ({ page, browser, request }) => {
  test.setTimeout(90_000);
  const workerEmail = uniqueEmail("e2e.racun");

  // ── The institution admin makes the account and reads the temporary password, once ────────────
  await signIn(page, ACCOUNTS.staff, "/radni-prostor/radnici");
  await expect(page.getByRole("radio", { name: "Napravi račun" })).toBeChecked();

  // An address that has an account is refused, and handed over to an invitation (nothing is sent here).
  await page.getByLabel("Ime i prezime radnika").fill("E2E Postojeći Račun");
  await page.getByLabel("E-mail adresa radnika").fill(ACCOUNTS.citizen);
  await page.getByRole("button", { name: "Napravi račun" }).click();
  await expect(page.getByText("Ova adresa već ima račun na MojGrad.ba. Pošalji joj pozivnicu.")).toBeVisible();
  await page.getByRole("button", { name: "Pošalji pozivnicu na ovu adresu" }).click();
  await expect(page.getByRole("radio", { name: "Pošalji pozivnicu" })).toBeChecked();
  await expect(page.getByLabel("E-mail adresa radnika")).toHaveValue(ACCOUNTS.citizen);
  await expect(page.getByRole("button", { name: "Pošalji poziv" })).toBeFocused();
  await page.getByRole("radio", { name: "Napravi račun" }).click();

  await page.getByLabel("Ime i prezime radnika").fill("E2E Radnik Račun");
  await page.getByLabel("E-mail adresa radnika").fill(workerEmail);
  await page.getByRole("button", { name: "Napravi račun" }).click();
  const made = page.getByRole("dialog", { name: "Račun je napravljen" });
  await expect(made.getByText(workerEmail)).toBeVisible();
  // Twelve characters without look-alikes, in groups of four (apps/api/src/core/auth/password.ts).
  const temporary = (await made.getByText(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/).textContent())!;
  await made.getByRole("button", { name: "Gotovo" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "E2E Radnik Račun" });
  await expect(row.getByText(/^Čeka prvu prijavu · lozinka vrijedi do /)).toBeVisible();

  // ── The worker signs in with it and lands on the first-sign-in step, whatever page they open ─────
  const { context: workerContext, page: worker } = await (async () => {
    // Reduced motion: axe would otherwise sample text halfway through its entrance fade (as in a11y.spec.ts).
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, locale: "bs-BA", timezoneId: "Europe/Sarajevo", serviceWorkers: "block", reducedMotion: "reduce" });
    await context.route(/^https?:\/\/(?!(?:localhost|127\.0\.0\.1)(?::\d+)?\/)/, (r) => r.abort());
    return { context, page: await context.newPage() };
  })();
  await worker.goto("/prijavi-se");
  await worker.getByLabel("E-mail adresa").fill(workerEmail);
  await worker.getByLabel("Lozinka", { exact: true }).fill(temporary);
  await worker.getByRole("button", { name: "Prijavi se", exact: true }).click();
  await expect(worker).toHaveURL(/\/prva-prijava$/);
  await expect(worker.getByRole("heading", { name: "Izaberi svoju lozinku" })).toBeVisible();
  await expect(worker.getByText(/Račun ti je napravila institucija „Gradska uprava — Sarajevo”/)).toBeVisible();
  await worker.goto("/zadaci");
  await expect(worker).toHaveURL(/\/prva-prijava$/);
  // The API holds the same line (403 PASSWORD_CHANGE_REQUIRED), whatever the page does.
  const tasks = await worker.request.get("/api/v1/users/me/work-tasks");
  expect(tasks.status()).toBe(403);
  expect((await tasks.json()).code).toBe("PASSWORD_CHANGE_REQUIRED");

  const axe = await new AxeBuilder({ page: worker }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);

  // ── Their own password and the terms: both mistakes show at once, then the tasks open ───────────
  await worker.getByLabel("Nova lozinka").fill(PASSWORD);
  await worker.getByLabel("Ponovi lozinku").fill(`${PASSWORD}x`);
  await worker.getByRole("button", { name: "Sačuvaj i nastavi" }).click();
  await expect(worker.getByText("Lozinke se ne podudaraju.")).toBeVisible();
  await expect(worker.getByText("Potrebno je prihvatiti uslove korištenja i politiku privatnosti.")).toBeVisible();
  await worker.getByLabel("Ponovi lozinku").fill(PASSWORD);
  await worker.getByRole("checkbox").check();
  await worker.getByRole("button", { name: "Sačuvaj i nastavi" }).click();
  await expect(worker).toHaveURL(/\/zadaci$/);
  await expect(worker.getByRole("heading", { name: "Nemaš otvorenih zadataka" })).toBeVisible();

  // ── The temporary password is spent; the admin sees an ordinary worker ──────────────────────────
  // A request without the worker's cookies: with a session every POST also needs the CSRF header.
  const again = await request.post("/api/v1/auth/login", { headers: { origin: test.info().project.use.baseURL! }, data: { email: workerEmail, password: temporary } });
  expect(again.status(), await again.text()).toBe(401);
  await page.reload();
  await expect(row).toBeVisible();
  await expect(row.getByText(/Čeka prvu prijavu/)).toHaveCount(0);
  await expect(row.getByRole("button", { name: /Nova privremena lozinka/ })).toHaveCount(0);
  await workerContext.close();
});
