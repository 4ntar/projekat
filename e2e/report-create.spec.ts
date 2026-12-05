// Mobile report creation (docs/TESTING.md §6.2, spec §32): category → photo → location → details →
// similar → review → success, the location permission granted and denied paths, and draft restore.
// Phone profile only. The account is a seeded citizen not used by other specs that create reports.
import type { Page } from "@playwright/test";
import { runToken, signInApi, testPhoto } from "./support/api.ts";
import { expect, test } from "./support/test.ts";

test.skip(({ isMobile }) => !isMobile, "the citizen report flow is tested on the phone profile");

const CITIZEN = "haris.pasic@demo.mojgrad.local";
const next = (page: Page) => page.getByRole("button", { name: /^Dalje/ });

async function startReport(page: Page): Promise<void> {
  await signInApi(page, CITIZEN);
  await page.goto("/prijavi");
  await page.locator("label", { hasText: "Pokvarena javna rasvjeta" }).click();
  await next(page).click();
  await expect(page.getByRole("heading", { name: "Dodaj fotografije" })).toBeVisible();
}

async function dragMap(page: Page): Promise<void> {
  const box = (await page.locator(".leaflet-container").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 30, { steps: 8 });
  await page.mouse.up();
}

test.describe("with location permission", () => {
  // Central Sarajevo, inside the city's coverage.
  test.use({ geolocation: { latitude: 43.8563, longitude: 18.4131 }, permissions: ["geolocation"] });

  test("T-WIZ-E2E-01 a photo report from the phone: every step to the published report", async ({ page }) => {
    await startReport(page);
    await page.locator('input[type="file"]').setInputFiles({ name: "lampa.jpg", mimeType: "image/jpeg", buffer: await testPhoto(30, 34, 52) });
    await expect(page.getByRole("progressbar", { name: "Šaljem fotografiju…" })).toHaveCount(0, { timeout: 20_000 });
    await expect(page.getByRole("button", { name: /Ukloni fotografiju/ })).toBeVisible();
    await next(page).click();

    await expect(page.getByRole("heading", { name: "Gdje je problem?" })).toBeVisible();
    await page.getByRole("button", { name: "Moja lokacija" }).click();
    await expect(next(page)).toBeEnabled();
    await next(page).click();

    const title = `Ugašena lampa kod pješačkog prelaza (${runToken()})`;
    await page.getByLabel("Naslov").fill(title);
    await page.getByLabel("Opis").fill("Lampa na stubu kod pješačkog prelaza ne svijetli već tri noći, prelaz je potpuno mračan.");
    await next(page).click();

    await expect(page.getByRole("heading", { name: "Možda je već prijavljeno" })).toBeVisible();
    await page.getByRole("button", { name: /^(Dalje|Moj problem je drugačiji)/ }).click();

    await expect(page.getByRole("heading", { name: "Provjeri i pošalji" })).toBeVisible();
    await expect(page.getByText(title)).toBeVisible();
    await expect(page.getByText("Bez fotografija")).toHaveCount(0);
    await page.getByRole("button", { name: "Pošalji prijavu" }).click();

    await expect(page.getByRole("heading", { name: "Prijava je poslana!" })).toBeVisible();
    await page.getByRole("link", { name: "Pogledaj prijavu" }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByRole("button", { name: "Otvori fotografiju 1 od 1" })).toBeVisible();
    await expect(page.getByText("Zaprimljeno").first()).toBeVisible();
  });
});

test("T-WIZ-E2E-02 location permission denied: explained, and moving the map still sets the place", async ({ page }) => {
  await startReport(page);
  await page.getByRole("button", { name: "Nastavi bez fotografije" }).click();
  await expect(next(page)).toBeDisabled();
  await page.getByRole("button", { name: "Moja lokacija" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Pristup lokaciji nije dozvoljen" })).toBeVisible();
  await dragMap(page);
  await expect(next(page)).toBeEnabled();
});

test("T-WIZ-E2E-03 a started report survives a reload", async ({ page }) => {
  await startReport(page);
  await page.reload();
  await expect(page.getByText(/Imaš započetu prijavu/)).toBeVisible();
  await page.getByRole("button", { name: "Nastavi", exact: true }).click();
  // Back on the step where it stopped, with the category still chosen.
  await expect(page.getByRole("heading", { name: "Dodaj fotografije" })).toBeVisible();
  await page.getByRole("button", { name: "Nazad" }).click();
  await expect(page.getByRole("radio", { name: "Pokvarena javna rasvjeta" })).toBeChecked();
});
