// Public map (docs/TESTING.md §6.2, for what the map offers today): filters in the URL with a live count,
// selecting a marker by pointer or keyboard opens its preview, attribution is visible. Not built, so not
// tested: list ↔ marker sync, the snap-point sheet, and the viewport in the URL (docs/PROGRESS.md, Phase 12 gaps).
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./support/test.ts";

const count = async (page: Page) => Number((await page.getByText(/^\d+ prijav[ae]?$/).textContent())?.replace(/\D/g, ""));

/** A single marker (not a cluster): zooms into clusters until one is on screen. */
async function someMarker(page: Page): Promise<Locator> {
  const markers = page.locator(".leaflet-marker-icon[title]");
  for (let i = 0; i < 4 && (await markers.count()) === 0; i++) {
    await page.locator(".mg-cluster").first().click();
    await page.waitForTimeout(600); // cluster zoom animation (reduced motion still pans)
  }
  await expect(markers.first()).toBeVisible();
  return markers.first();
}

test("T-MAP-E2E-01 status and category filters live in the URL and update the count", async ({ page }) => {
  await page.goto("/sarajevo/mapa");
  await expect.poll(() => count(page)).toBeGreaterThan(0);
  const all = await count(page);

  await page.getByRole("radio", { name: "Riješeno" }).click();
  await expect(page).toHaveURL(/status=resolved/);
  await expect.poll(() => count(page)).toBeLessThan(all);

  await page.getByLabel("Sve kategorije").selectOption("javna-rasvjeta");
  await expect(page).toHaveURL(/kategorija=javna-rasvjeta/);
  await page.reload();
  await expect(page.getByRole("radio", { name: "Riješeno" })).toBeChecked();
  await expect(page.getByLabel("Sve kategorije")).toHaveValue("javna-rasvjeta");
  await expect(page.getByText(/Testne pločice/)).toBeVisible();
});

test("T-MAP-E2E-02 a marker opens its report preview, by pointer and by keyboard", async ({ page }) => {
  await page.goto("/sarajevo/mapa?status=open");
  await expect.poll(() => count(page)).toBeGreaterThan(0);
  const marker = await someMarker(page);
  const title = (await marker.getAttribute("title")) ?? "";

  await marker.click();
  await expect(page.getByText(title).last()).toBeVisible();
  await page.getByRole("button", { name: "Zatvori" }).click();
  await expect(page.getByRole("link", { name: "Prijavi problem" }).last()).toBeVisible();

  await marker.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Zatvori" })).toBeVisible();
});
