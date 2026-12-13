// Each role in its own interface (Phase 15.1, ADR 029; docs/TESTING.md §6.2, T-ROLE-E2E-01..03): after a plain
// sign-in the citizen, the municipality, a city-wide institution's staff, the field worker and city leadership each
// land on their own home; an institution's account sees the public pages as citizens do, with the viewer bar and
// without the citizen's controls, and the citizen-only pages send it home. Runs on desktop and on the phone.
import type { Page } from "@playwright/test";
import { DEMO_PASSWORD } from "../apps/api/prisma/seed/data/people.ts";
import { ACCOUNTS, expect, test } from "./support/test.ts";

/** The sign-in page without `?next=`: where the account lands is its own home. */
async function signInPlain(page: Page, email: string): Promise<void> {
  await page.goto("/prijavi-se");
  await page.getByLabel("E-mail adresa").fill(email);
  await page.getByLabel("Lozinka", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Prijavi se", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/prijavi-se"));
}

const HOMES = [
  { role: "citizen", email: ACCOUNTS.citizen, path: /\/sarajevo$/, landmark: { role: "link", name: "Prijavi problem" } },
  { role: "municipality", email: ACCOUNTS.municipalStaff, path: /\/radni-prostor$/, landmark: { role: "heading", name: "Moje područje" } },
  { role: "city-wide staff", email: ACCOUNTS.staff, path: /\/radni-prostor$/, landmark: { role: "heading", name: "Prijave moje institucije" } },
  { role: "field worker", email: ACCOUNTS.worker, path: /\/zadaci$/, landmark: { role: "heading", name: "Moji zadaci" } },
  { role: "city leadership", email: ACCOUNTS.leader, path: /\/radni-prostor\/grad$/, landmark: { role: "heading", name: /Pregled grada/ } },
] as const;

for (const home of HOMES) {
  test(`T-ROLE-E2E-01 the ${home.role} lands on its own home after sign-in`, async ({ page }) => {
    await signInPlain(page, home.email);
    await expect(page).toHaveURL(home.path);
    await expect(page.getByRole(home.landmark.role, { name: home.landmark.name }).first()).toBeVisible();
  });
}

test("T-ROLE-E2E-02 an institution's account sees the public pages as citizens do, and the citizen's pages send it home", async ({ page }) => {
  await signInPlain(page, ACCOUNTS.municipalStaff);
  await page.goto("/sarajevo");
  const bar = page.getByRole("note");
  await expect(bar.getByRole("link", { name: "Nazad u radni prostor" })).toBeVisible();
  // No citizen's controls: nothing to report from here.
  await expect(page.getByRole("link", { name: "Prijavi problem" })).toHaveCount(0);

  for (const path of ["/prijavi", "/profil", "/moje-prijave"]) {
    await page.goto(path);
    await expect(page, `${path} sends an institution's account home`).toHaveURL(/\/radni-prostor$/);
  }

  await page.goto("/sarajevo");
  await bar.getByRole("link", { name: "Nazad u radni prostor" }).click();
  await expect(page).toHaveURL(/\/radni-prostor$/);
});

test("T-ROLE-E2E-03 the field worker's way back from the public pages leads to the tasks", async ({ page }) => {
  await signInPlain(page, ACCOUNTS.worker);
  await page.goto("/sarajevo");
  await page.getByRole("note").getByRole("link", { name: "Nazad na zadatke" }).click();
  await expect(page).toHaveURL(/\/zadaci$/);
  await page.goto("/prijavi");
  await expect(page).toHaveURL(/\/zadaci$/);
});
