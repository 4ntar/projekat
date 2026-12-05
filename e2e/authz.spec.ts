// Authorization seen from the UI (docs/TESTING.md §6.2): citizens are refused staff areas; an officer of
// another city gets no staff controls for a report and a direct API call is refused (CLAUDE.md rule 3:
// the backend decides, the UI only reflects it).
import { apiAs, asUser, createReport, signInApi } from "./support/api.ts";
import { expect, test } from "./support/test.ts";

test.skip(({ isMobile }) => isMobile, "covered once, on desktop");

test("T-AUTHZ-E2E-01 a citizen visiting the workspace, admin and moderation sees access denied", async ({ page }) => {
  await signInApi(page, "nina.bosnjak@demo.mojgrad.local");
  for (const path of ["/radni-prostor", "/admin", "/moderacija"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Nemaš pristup ovoj stranici" })).toBeVisible();
  }
});

test("T-AUTHZ-E2E-02 a Tuzla officer gets no staff controls for a Sarajevo report and the API refuses", async ({ page, browser }) => {
  const citizen = await asUser(browser, "faruk.zukic@demo.mojgrad.local");
  const report = await createReport(citizen.page, {
    category: "divlje-deponije",
    title: "Smeće bačeno uz rijeku",
    description: "Neko je istresao vreće sa građevinskim otpadom uz obalu, odmah pored šetnice.",
  });
  await citizen.context.close();

  // Control: the responsible city's staff see the way into the workspace…
  const sarajevo = await asUser(browser, "mirza.delic@demo.mojgrad.local");
  await sarajevo.page.goto(`/prijave/${report.number}`);
  await expect(sarajevo.page.getByRole("link", { name: "Otvori u radnom prostoru" })).toBeVisible();
  await sarajevo.context.close();

  // …an officer from Tuzla does not, the Tuzla queue does not list it, and the API says 403.
  await signInApi(page, "adnan.hodzic@demo.mojgrad.local");
  await page.goto(`/prijave/${report.number}`);
  await expect(page.getByRole("heading", { level: 1, name: report.title })).toBeVisible();
  await expect(page.getByRole("link", { name: "Otvori u radnom prostoru" })).toHaveCount(0);

  await page.goto(`/radni-prostor/prijave?q=${report.number}`);
  await expect(page.getByText("Nema prijava za odabrane filtere.")).toBeVisible();

  const api = await apiAs(page);
  const res = await api.raw("PATCH", `/reports/${report.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "VERIFIED" });
  expect(res.status()).toBe(403);
});
