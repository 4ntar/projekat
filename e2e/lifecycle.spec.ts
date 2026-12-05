// Staff lifecycle edges (docs/TESTING.md §6.2): a stale sheet meets a 409 and then shows the current
// state; a citizen's "not resolved" feedback reaches the reopen queue and accepting it reopens the report.
// The happy path (verify → assign → in progress → evidence → resolve) is in demo-scenario.spec.ts.
import type { Locator, Page } from "@playwright/test";
import { advance, asUser, createReport, signInApi } from "./support/api.ts";
import { expect, test } from "./support/test.ts";

test.skip(({ isMobile }) => isMobile, "staff workflows are tested on desktop");

const COORDINATOR = "mirza.delic@demo.mojgrad.local"; // Gradska uprava Sarajevo (city coordinator)
const AUTHOR = "adis.kadric@demo.mojgrad.local";
const NEIGHBOUR = "elma.causevic@demo.mojgrad.local";

async function openSheet(page: Page, number: number): Promise<Locator> {
  await page.goto(`/radni-prostor/prijave?prijava=${number}`);
  const sheet = page.getByRole("dialog", { name: new RegExp(`#${number}`) });
  await expect(sheet).toBeVisible();
  return sheet;
}

async function chooseStatus(sheet: Locator, label: string): Promise<void> {
  await sheet.getByRole("group", { name: "Novi status" }).getByText(label, { exact: true }).click();
  await expect(sheet.getByRole("radio", { name: label })).toBeChecked();
}

test("T-LC-E2E-01 a stale sheet gets the conflict message and then shows the current status", async ({ page, context, browser }) => {
  const author = await asUser(browser, AUTHOR);
  const report = await createReport(author.page, {
    category: "udarne-rupe",
    title: "Duboka rupa ispred škole",
    description: "Rupa na kolovozu ispred ulaza u školu, automobili je zaobilaze preko pješačkog prelaza.",
  });
  await author.context.close();

  await signInApi(page, COORDINATOR);
  const stalePage = await context.newPage();
  const fresh = await openSheet(page, report.number);
  const stale = await openSheet(stalePage, report.number);

  await chooseStatus(fresh, "Potvrđeno");
  await fresh.getByRole("button", { name: "Promijeni status" }).click();
  await expect(page.getByText("Status je promijenjen: Potvrđeno.")).toBeVisible();

  // The second tab still offers "Potvrđeno" from "Zaprimljeno".
  await chooseStatus(stale, "Potvrđeno");
  await stale.getByRole("button", { name: "Promijeni status" }).click();
  await expect(stale.getByText("Status se u međuvremenu promijenio. Osvježi prijavu i pokušaj ponovo.")).toBeVisible();
  // …and then refreshes to the real state: the next steps from "Potvrđeno".
  await expect(stale.getByRole("radio", { name: "Potvrđeno" })).toHaveCount(0);
  await expect(stale.getByRole("radio", { name: "Radovi u toku" })).toBeVisible();
});

test("T-LC-E2E-02 'not resolved' feedback goes to the reopen queue; accepting it reopens the report", async ({ page, browser }) => {
  const author = await asUser(browser, AUTHOR);
  const report = await createReport(author.page, {
    category: "udarne-rupe",
    title: "Zakrpljena rupa ponovo propala",
    description: "Rupa kod autobuske stanice je zakrpljena prošle sedmice, ali se zakrpa već odvaja.",
  });
  await author.context.close();
  await signInApi(page, COORDINATOR);
  await advance(page, report, [{ to: "VERIFIED" }, { to: "RESOLVED", reason: "Rupa je zakrpljena asfaltom." }]);

  // Any verified citizen may answer "is it really resolved?", once per resolution.
  const neighbour = await asUser(browser, NEIGHBOUR);
  await neighbour.page.goto(`/prijave/${report.number}`);
  const card = neighbour.page.getByRole("region", { name: "Da li je problem zaista riješen?" });
  await card.getByRole("button", { name: "Nije riješeno" }).click();
  await card.getByLabel("Šta još nije u redu?").fill("Zakrpa se već odvojila, rupa je opet duboka.");
  await card.getByRole("button", { name: "Pošalji" }).click();
  await expect(neighbour.page.getByText("Hvala. Nadležna služba će razmotriti zahtjev i javiti se.")).toBeVisible();
  await expect(card.getByText("1 zahtjev za ponovno razmatranje")).toBeVisible();
  await expect(card.getByRole("button", { name: "Nije riješeno" })).toHaveCount(0);

  await page.goto("/radni-prostor/ponovno-otvaranje");
  const request = page.getByRole("listitem").filter({ hasText: `#${report.number} ·` });
  await expect(request.getByText("Zakrpa se već odvojila, rupa je opet duboka.")).toBeVisible();
  await request.getByLabel("Napomena (vidljiva građaninu)").fill("Ekipa izlazi ponovo i radi zakrpu u punoj širini.");
  await request.getByRole("button", { name: "Prihvati i ponovo otvori" }).click();
  await expect(page.getByText("Prijava je ponovo otvorena.")).toBeVisible();

  await neighbour.page.reload();
  await expect(neighbour.page.getByRole("heading", { level: 1, name: report.title })).toBeVisible();
  await expect(neighbour.page.getByText("Ponovo otvoreno").first()).toBeVisible();
  await expect(neighbour.page.getByText("Ekipa izlazi ponovo i radi zakrpu u punoj širini.")).toBeVisible();
  await neighbour.context.close();
});
