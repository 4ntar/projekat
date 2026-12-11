// Public map (docs/TESTING.md §6.2, for what the map offers today): filters in the URL with a live count,
// selecting a marker by pointer or keyboard opens its preview, attribution is visible, and the problem
// heat map (Phase 12.2) whose cells, legend and table agree with the API. Not built, so not tested:
// list ↔ marker sync, the snap-point sheet, and the viewport in the URL (docs/PROGRESS.md, remaining E2E specs).
import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { expect, test } from "./support/test.ts";

interface Density {
  total: number;
  cellCount: number;
  cells: { id: string; count: number; unit: { name: string } | null }[];
}
const density = async (request: APIRequestContext, query: string): Promise<Density> =>
  (await (await request.get(`/api/v1/analytics/cities/sarajevo/density?${query}`)).json()).data as Density;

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

test("T-HEAT-E2E-01 the heat map's cells, legend and table agree with the API and follow the filters", async ({ page, request }) => {
  const all = await density(request, "range=all");
  expect(all.cells.length).toBeGreaterThan(1);
  await page.goto("/sarajevo/mapa");
  await page.getByRole("radio", { name: "Prijave po području" }).click();
  await expect(page).toHaveURL(/prikaz=podrucja/);

  // One rectangle per cell; the count is the reports the heat map counts (duplicates left out).
  await expect(page.locator("path.mg-heat")).toHaveCount(all.cells.length);
  await expect.poll(() => count(page)).toBe(all.total);
  // The legend's last class ends at the busiest cell.
  const legend = page.getByRole("list", { name: "Legenda: broj prijava u polju" });
  await expect(legend.getByRole("listitem").last()).toHaveText(new RegExp(`(^|–)${all.cells[0]!.count}$`));

  // The table lists the busiest cells first, with the same counts and areas.
  await page.getByRole("button", { name: "Tabela" }).click();
  const rows = page.getByRole("table", { name: "Polja s najviše prijava" }).getByRole("row");
  await expect(rows).toHaveCount(Math.min(20, all.cells.length) + 1);
  const first = rows.nth(1).getByRole("cell");
  await expect(first.nth(2)).toHaveText(String(all.cells[0]!.count));
  await expect(first.nth(1)).toContainText(all.cells[0]!.unit?.name ?? "Neodređeno područje");

  // Showing a row's cell selects it on the map and names its count.
  await page.getByRole("button", { name: "Prikaži polje 1 na mapi" }).click();
  await expect(page.getByText(new RegExp(`^${all.cells[0]!.count} prijav[ae]? u ovom polju$`))).toBeVisible();
  await expect(page.locator("path.mg-heat-outline")).toHaveCount(1);
  await page.getByRole("button", { name: "Zatvori detalje polja" }).click();
  await expect(page.locator("path.mg-heat-outline")).toHaveCount(0);

  // The status filter applies to the heat map, and the mode survives a reload.
  const resolved = await density(request, "range=all&status=RESOLVED");
  await page.getByRole("radio", { name: "Riješeno" }).click();
  await expect(page).toHaveURL(/status=resolved/);
  await expect.poll(() => count(page)).toBe(resolved.total);
  await page.reload();
  await expect(page.getByRole("radio", { name: "Prijave po području" })).toBeChecked();
  await expect(page.locator("path.mg-heat")).toHaveCount(resolved.cells.length);

  // Back to markers: no cells, the report action returns.
  await page.getByRole("radio", { name: "Svaka prijava" }).click();
  await expect(page).not.toHaveURL(/prikaz=/);
  await expect(page.locator("path.mg-heat")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Prijavi problem" }).last()).toBeVisible();

  // Links from before the rename (2026-12-11) still open the grid.
  await page.goto("/sarajevo/mapa?prikaz=toplotna");
  await expect(page.getByRole("radio", { name: "Prijave po području" })).toBeChecked();
});

test("T-HEAT-E2E-02 'Mjesta s najviše prijava' lists the period's busiest cells and opens the heat map", async ({ page, request, isMobile }) => {
  test.skip(isMobile, "covered once, on desktop");
  const year = await density(request, "range=365d");
  const expected = year.cells.filter((c) => c.count >= 2).slice(0, 5);
  expect(expected.length).toBeGreaterThan(0);
  await page.goto("/sarajevo/analitika?period=365d");
  const card = page.getByRole("region", { name: "Mjesta s najviše prijava" });
  const items = card.getByRole("listitem");
  await expect(items).toHaveCount(expected.length);
  await expect(items.first()).toContainText(new RegExp(String.raw`^1\.\s*` + `${expected[0]!.count} prijav`));
  await card.getByRole("link", { name: "Pogledaj sva područja na mapi" }).click();
  await expect(page).toHaveURL(/\/sarajevo\/mapa\?prikaz=podrucja/);
  await expect(page.getByRole("radio", { name: "Prijave po području" })).toBeChecked();
});
