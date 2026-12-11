// Phase 14.2 city air quality (docs/TESTING.md T-AIR-E2E-01/02), against the local fake WAQI
// (e2e/support/fake-waqi.mjs): the „Zrak danas" card and /:citySlug/zrak show what the API answers, name WAQI
// and the measuring agency and say „Podaci nisu u potpunosti provjereni" on every display; a city without an
// official station says so. The UI is compared with the API's answer at the time of the test.
import type { Page } from "@playwright/test";
import { expect, test } from "./support/test.ts";

interface Station {
  id: number;
  name: string;
  aqi: number | null;
  category: string | null;
  stale: boolean;
  pollutants: { key: string; aqi: number }[];
  attributions: { name: string; url: string | null }[];
}
type Air = { available: true; fetchedAt: string; stations: Station[] } | { available: false; reason: string; fetchedAt: string | null };

const CATEGORY: Record<string, string> = {
  good: "Dobar",
  moderate: "Umjeren",
  sensitive: "Nezdrav za osjetljive grupe",
  unhealthy: "Nezdrav",
  very_unhealthy: "Vrlo nezdrav",
  hazardous: "Opasan",
};
const NOT_VERIFIED = "Podaci nisu u potpunosti provjereni.";
const WAQI_NAME = "World Air Quality Index Project";

const air = async (page: Page, slug: string): Promise<Air> => (await (await page.request.get(`/api/v1/air-quality/cities/${slug}`)).json()).data as Air;

test("T-AIR-E2E-01 the home card and the air page show the API's readings, each with its sources", async ({ page }) => {
  const data = await air(page, "sarajevo");
  if (!data.available) throw new Error(`expected readings for Sarajevo, got ${data.reason}`);
  // The fake also lists a station just outside the city's box (like WAQI does); the API leaves it out.
  expect(data.stations.map((s) => s.name)).not.toContain("Testna stanica Izvan grada");
  const fresh = data.stations.filter((s) => s.aqi !== null && !s.stale);
  const top = fresh.reduce((a, b) => (b.aqi! > a.aqi! ? b : a));
  const agencies = [...new Set(data.stations.flatMap((s) => s.attributions.map((a) => a.name)))].filter((n) => n !== WAQI_NAME);

  await page.goto("/sarajevo");
  const card = page.getByRole("region", { name: "Zrak danas" });
  await expect(card).toContainText(String(top.aqi));
  await expect(card).toContainText(CATEGORY[top.category!]!);
  await expect(card).toContainText(`Najviša vrijednost u gradu: stanica ${top.name}`);
  await expect(card.getByRole("link", { name: WAQI_NAME })).toHaveAttribute("href", "https://waqi.info/");
  for (const agency of agencies) await expect(card).toContainText(agency);
  await expect(card).toContainText(NOT_VERIFIED);

  await card.getByRole("link", { name: "Sve stanice i zagađivači" }).click();
  await expect(page).toHaveURL(/\/sarajevo\/zrak$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kvalitet zraka u Sarajevu");
  await expect(page.getByText(NOT_VERIFIED).first()).toBeVisible();
  const stations = page.getByRole("article");
  await expect(stations).toHaveCount(data.stations.length);
  for (const [i, s] of data.stations.entries()) {
    const card = stations.nth(i);
    await expect(card.getByRole("heading")).toHaveText(s.name);
    if (s.aqi === null) {
      await expect(card).toContainText("Nema trenutnog indeksa.");
    } else {
      await expect(card).toContainText(String(s.aqi));
      await expect(card).toContainText(CATEGORY[s.category!]!);
    }
    if (s.stale) await expect(card).toContainText("Mjerenje starije od 3 sata");
    else await expect(card).not.toContainText("Mjerenje starije od");
    await expect(card.getByRole("definition")).toHaveText(s.pollutants.map((p) => String(Math.round(p.aqi))));
    for (const a of s.attributions) await expect(card).toContainText(a.name);
  }
  // What the categories mean: all six, each with its range.
  const scale = page.getByRole("region", { name: "Šta znače kategorije" });
  for (const label of Object.values(CATEGORY)) await expect(scale.getByText(label, { exact: true })).toBeVisible();
  await expect(scale).toContainText("0–50");
  await expect(scale).toContainText("301+");
});

test("T-AIR-E2E-02 a city without an official station says so on the home page and the air page", async ({ page }) => {
  expect(await air(page, "tuzla")).toMatchObject({ available: false, reason: "no_station" });

  await page.goto("/tuzla");
  const card = page.getByRole("region", { name: "Zrak danas" });
  await expect(card).toContainText("Nema mjerne stanice");
  await expect(card.getByRole("link")).toHaveCount(0);

  await page.goto("/tuzla/zrak");
  await expect(page.getByRole("heading", { name: "Nema mjerne stanice" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
});
