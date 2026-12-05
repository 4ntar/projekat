// Public analytics (docs/TESTING.md §6.2): period switching in the URL, the table view, the
// insufficient-data state, and a figure that moves right after a resolution (no stale cache).
import type { Page } from "@playwright/test";
import { advance, asUser, createReport } from "./support/api.ts";
import { expect, test } from "./support/test.ts";

test.skip(({ isMobile }) => isMobile, "covered once, on desktop");

/** A KPI tile is a labelled group: "Riješeno" → "27". */
const kpi = (page: Page, label: string) => page.getByRole("group", { name: label, exact: true });
const kpiValue = async (page: Page, label: string) => Number((await kpi(page, label).locator("p").nth(1).textContent())?.replace(/\D/g, ""));

test("T-AN-E2E-01 the period lives in the URL and drives the figures", async ({ page }) => {
  await page.goto("/sarajevo/analitika");
  await expect(kpi(page, "Prijavljeno")).toBeVisible();
  await page.getByRole("radio", { name: "7 dana" }).click();
  await expect(page).toHaveURL(/period=7d/);
  await page.getByRole("radio", { name: "Godina" }).click();
  await expect(page).toHaveURL(/period=365d/);
  await page.reload();
  await expect(page.getByRole("radio", { name: "Godina" })).toBeChecked();
});

test("T-AN-E2E-02 the chart has a table view with the same data", async ({ page }) => {
  await page.goto("/sarajevo/analitika?period=365d");
  await page.getByRole("button", { name: "Prikaži kao tabelu" }).first().click();
  const table = page.getByRole("table").first();
  await expect(table).toBeVisible();
  await expect(table.getByRole("row").nth(1)).toBeVisible();
  await page.getByRole("button", { name: "Prikaži grafikon" }).first().click();
  await expect(page.getByRole("button", { name: "Prikaži kao tabelu" }).first()).toBeVisible();
});

test("T-AN-E2E-03 a small sample shows the insufficient-data state, not a number", async ({ page }) => {
  await page.goto("/trebinje/analitika?period=7d");
  const median = kpi(page, "Medijan rješavanja");
  await expect(median).toContainText("—");
  await expect(median).toContainText("Potrebno najmanje 5 prijava");
});

test("T-AN-E2E-04 'Riješeno' goes up right after a resolution", async ({ page, browser }) => {
  await page.goto("/sarajevo/analitika?period=7d");
  const before = await kpiValue(page, "Riješeno");

  const citizen = await asUser(browser, "damir.husic@demo.mojgrad.local");
  const report = await createReport(citizen.page, {
    category: "saobracajna-signalizacija",
    title: "Prevrnut znak stop na raskrsnici",
    description: "Znak stop je oboren i leži na trotoaru, vozači ne znaju ko ima prednost.",
  });
  await citizen.context.close();
  const staff = await asUser(browser, "mirza.delic@demo.mojgrad.local");
  await advance(staff.page, report, [{ to: "VERIFIED" }, { to: "RESOLVED", reason: "Znak je vraćen i učvršćen." }]);
  await staff.context.close();

  await page.reload();
  await expect.poll(() => kpiValue(page, "Riješeno")).toBe(before + 1);
});
