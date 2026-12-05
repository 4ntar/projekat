// The 17-step presentation scenario (docs/USER_FLOWS.md §5, docs/TESTING.md §6.3) in one test across four
// browsers: citizen A (phone, new account), a guest (desktop map), citizen B (phone, supports and comments)
// and an officer of the city coordinator (desktop workspace). Desktop project only: it builds its own
// phone contexts. E-mail goes through the local Mailpit.
import { devices, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { asUser, pointIn, runToken, signInApi, testPhoto } from "./support/api.ts";
import { BASE_URL } from "./support/env.ts";
import { appLink, uniqueEmail, waitForMail } from "./support/mail.ts";
import { expect, test } from "./support/test.ts";

test.skip(({ isMobile }) => isMobile, "builds its own phone contexts; runs once");

const OFFICER = "mirza.delic@demo.mojgrad.local"; // Gradska uprava Sarajevo, the city coordinator
const CITIZEN_B = "sara.mujkic@demo.mojgrad.local";

async function phoneContext(browser: Browser, extra: Parameters<Browser["newContext"]>[0] = {}): Promise<BrowserContext> {
  const context = await browser.newContext({ ...devices["Pixel 7"], baseURL: BASE_URL, locale: "bs-BA", timezoneId: "Europe/Sarajevo", serviceWorkers: "block", ...extra });
  await context.route(/^https?:\/\/(?!(?:localhost|127\.0\.0\.1)(?::\d+)?\/)/, (r) => r.abort());
  return context;
}

const kpiValue = async (page: Page, label: string) =>
  Number((await page.getByRole("group", { name: label, exact: true }).locator("p").nth(1).textContent())?.replace(/\D/g, ""));

test("T-DEMO-01 the presentation scenario, step by step", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const center = await pointIn(page, "sarajevo");
  const title = `Pokvarena ulična lampa kod tržnice (${runToken()})`;
  const email = uniqueEmail("e2e.demo");

  // 1–2. Citizen A creates an account, chooses Sarajevo, confirms the e-mail and lands on the city home.
  const aContext = await phoneContext(browser, { geolocation: { latitude: center.lat, longitude: center.lng }, permissions: ["geolocation"] });
  const a = await aContext.newPage();
  await a.goto("/registracija");
  await a.getByLabel("Ime za prikaz").fill("Amina Demo");
  await a.getByLabel("E-mail adresa").fill(email);
  await a.getByLabel("Lozinka", { exact: true }).fill("Most-Sebilj-Trznica-26");
  await a.getByLabel("Tvoj grad").selectOption("sarajevo");
  await a.getByRole("checkbox", { name: /Prihvatam/ }).check();
  await a.getByRole("button", { name: "Napravi račun" }).click();
  await expect(a.getByRole("heading", { name: "Provjeri e-mail" })).toBeVisible();
  const mail = await waitForMail(a.request, email, /Potvrdi e-mail/);
  await a.goto(appLink(mail.text, "/potvrda-emaila"));
  await expect(a.getByRole("heading", { name: "Šta se dešava u Sarajevu" })).toBeVisible();

  // 3. Notices a broken streetlight.
  await a.goto("/prijavi");
  await a.locator("label", { hasText: "Pokvarena javna rasvjeta" }).click();
  await a.getByRole("button", { name: /^Dalje/ }).click();
  // 4. Photographs it.
  await a.locator('input[type="file"]').setInputFiles({ name: "lampa.jpg", mimeType: "image/jpeg", buffer: await testPhoto(20, 24, 40) });
  await expect(a.getByRole("progressbar", { name: "Šaljem fotografiju…" })).toHaveCount(0, { timeout: 20_000 });
  await a.getByRole("button", { name: /^Dalje/ }).click();
  // 5. Marks the location (and an address, since the e2e stack has no geocoder).
  await a.getByRole("button", { name: "Moja lokacija" }).click();
  await a.getByLabel("Adresa ili orijentir").fill("Ferhadija 12");
  await a.getByRole("button", { name: /^Dalje/ }).click();
  // 6. Creates the report.
  await a.getByLabel("Naslov").fill(title);
  await a.getByLabel("Opis").fill("Ulična lampa ispred ulaza u tržnicu ne radi od petka, prolaz je noću potpuno mračan.");
  await a.getByRole("button", { name: /^Dalje/ }).click();
  await a.getByRole("button", { name: /^(Dalje|Moj problem je drugačiji)/ }).click();
  await a.getByRole("button", { name: "Pošalji prijavu" }).click();
  await expect(a.getByRole("heading", { name: "Prijava je poslana!" })).toBeVisible();
  const number = Number((await a.getByText(/Prijava #\d+ je zaprimljena/).textContent())?.match(/#(\d+)/)?.[1]);
  expect(number).toBeGreaterThan(0);

  // 7. Visible on the public map to a guest.
  const guestContext = await browser.newContext({ baseURL: BASE_URL, locale: "bs-BA", serviceWorkers: "block" });
  await guestContext.route(/^https?:\/\/(?!(?:localhost|127\.0\.0\.1)(?::\d+)?\/)/, (r) => r.abort());
  const guest = await guestContext.newPage();
  await guest.goto("/sarajevo/mapa?status=open&kategorija=javna-rasvjeta");
  const marker = guest.locator(`.leaflet-marker-icon[title="${title}"]`);
  await guest.locator(".leaflet-container").focus();
  for (let i = 0; i < 6 && !(await marker.isVisible()); i++) {
    await guest.keyboard.press("Equal"); // Leaflet zooms in around the centre, where the report is
    await guest.waitForTimeout(500);
  }
  await expect(marker).toBeVisible();

  // 8. Citizen B supports it and comments.
  const b = await asUser(browser, CITIZEN_B, { ...devices["Pixel 7"] });
  await b.page.goto(`/prijave/${number}`);
  await b.page.getByRole("button", { name: /^Podržavam/ }).click();
  await expect(b.page.getByText("Podrška zajednice: 1")).toBeAttached();
  await b.page.locator("#komentari").getByRole("textbox", { name: "Dodaj koristan detalj ili pitanje…" }).fill("Potvrđujem, lampa ne radi već nekoliko noći.");
  await b.page.locator("#komentari").getByRole("button", { name: "Objavi" }).click();
  await expect(b.page.getByText("Potvrđujem, lampa ne radi već nekoliko noći.")).toBeVisible();

  // 9. The officer opens the dashboard: the new report counts and is in the queue.
  await signInApi(page, OFFICER);
  await page.goto("/radni-prostor");
  // Workspace tiles are links named by their content ("Novo danas 4").
  const newToday = async () => Number(((await page.getByRole("link", { name: /^Novo danas/ }).textContent()) ?? "").replace(/\D/g, ""));
  await expect.poll(newToday).toBeGreaterThan(0);
  await page.goto(`/radni-prostor/prijave?q=${number}`);
  await page.locator("[data-queue-row]:visible").first().click();
  const sheet = page.getByRole("dialog", { name: new RegExp(`#${number}`) });
  await expect(sheet).toBeVisible();

  // 10. Reviews and verifies.
  await sheet.getByRole("group", { name: "Novi status" }).getByText("Potvrđeno", { exact: true }).click();
  await sheet.getByRole("button", { name: "Promijeni status" }).click();
  await expect(page.getByText("Status je promijenjen: Potvrđeno.")).toBeVisible();

  // 11. Assigns it to the street-lighting service.
  await sheet.getByRole("tab", { name: "Dodjela" }).click();
  await sheet.getByLabel("Institucija").selectOption({ label: "Služba za javnu rasvjetu — Sarajevo" });
  await sheet.getByRole("button", { name: "Dodijeli" }).click();
  await expect(page.getByText("Prijava je dodijeljena.")).toBeVisible();

  // 12. Work starts.
  await sheet.getByRole("tab", { name: "Status" }).click();
  await sheet.getByRole("group", { name: "Novi status" }).getByText("Radovi u toku", { exact: true }).click();
  await sheet.getByRole("button", { name: "Promijeni status" }).click();
  await expect(page.getByText("Status je promijenjen: Radovi u toku.")).toBeVisible();

  // 13. Citizen A is notified and opens the report from the notification.
  await a.goto("/sarajevo");
  await expect(a.getByRole("link", { name: /^Obavijesti \d+/ }).first()).toBeVisible();
  await a.goto("/aktivnosti");
  await a.getByRole("button", { name: /Prijava je sada: Radovi u toku/ }).first().click();
  await expect(a).toHaveURL(new RegExp(`/prijave/${number}`));
  await a.goto("/aktivnosti");
  // A comment on the report does not notify its author (spec §18: no unnecessary notifications).
  await expect(a.getByRole("main").getByText(/komentar/i)).toHaveCount(0);

  // 14–15. The officer adds an "after" photo and resolves; 16 reads the analytics before and after.
  const stats = await guestContext.newPage();
  await stats.goto("/sarajevo/analitika?period=7d");
  const resolvedBefore = await kpiValue(stats, "Riješeno");

  await sheet.getByRole("group", { name: "Novi status" }).getByText("Riješeno", { exact: true }).click();
  await sheet.locator('input[type="file"]').setInputFiles({ name: "poslije.jpg", mimeType: "image/jpeg", buffer: await testPhoto(230, 220, 160) });
  await expect(sheet.getByLabel("Fotografija se šalje…")).toHaveCount(0, { timeout: 20_000 });
  await sheet.getByRole("textbox", { name: "Obrazloženje (obavezno)" }).fill("Lampa je zamijenjena novom LED svjetiljkom."); // resolving needs a reason
  await sheet.getByRole("button", { name: "Promijeni status" }).click();
  await expect(page.getByText("Status je promijenjen: Riješeno.")).toBeVisible();

  await stats.reload();
  await expect.poll(() => kpiValue(stats, "Riješeno")).toBe(resolvedBefore + 1);

  // 17. The whole lifecycle is public: before photo, timeline in order, reason and the "after" photo.
  await guest.goto(`/prijave/${number}`);
  await expect(guest.getByRole("button", { name: "Otvori fotografiju 1 od 1" })).toBeVisible();
  const timeline = guest.getByRole("region", { name: "Tok prijave" });
  await expect(timeline).toContainText("Lampa je zamijenjena novom LED svjetiljkom.");
  const text = (await timeline.textContent()) ?? "";
  const order = ["Zaprimljeno", "Potvrđeno", "Radovi u toku", "Riješeno"].map((s) => text.indexOf(s));
  expect(order.every((i) => i >= 0)).toBe(true);
  expect([...order].sort((x, y) => x - y)).toEqual(order);
  await expect(timeline.locator("img")).toHaveCount(1);

  await Promise.all([aContext.close(), guestContext.close(), b.context.close()]);
});
