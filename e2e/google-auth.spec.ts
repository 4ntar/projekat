// Google sign-in end to end (docs/SECURITY.md §3.7) against the local fake Google (e2e/support/fake-google.mjs):
// a new person confirms or edits the suggested nickname (owner's choice); an existing e-mail is linked.
import { uniqueEmail } from "./support/mail.ts";
import { expect, test } from "./support/test.ts";

test.skip(({ isMobile }) => isMobile, "covered once, on desktop");

test("T-OAUTH-E2E-01 a new person: Google → suggested nickname → account without a password", async ({ page }) => {
  const email = uniqueEmail("e2e.google");
  await page.goto("/prijavi-se");
  await page.getByRole("link", { name: "Nastavi s Google-om" }).click();
  await expect(page.getByRole("heading", { name: /Lažni Google/ })).toBeVisible();
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Ime", { exact: true }).fill("Lejla");
  await page.getByLabel("Prezime").fill("Testić");
  await page.getByRole("button", { name: "Nastavi kao ovaj korisnik" }).click();

  await expect(page).toHaveURL(/\/dovrsi-prijavu/);
  await expect(page.getByText("Google nalog")).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  const nickname = page.getByLabel("Nadimak");
  await expect(nickname).toHaveValue("Lejla T.");
  await nickname.fill("Lejla iz Tuzle");
  await page.getByLabel("Tvoj grad").selectOption("tuzla");
  await page.getByRole("checkbox", { name: /Prihvatam/ }).check();
  await page.getByRole("button", { name: "Napravi račun" }).click();
  await expect(page).toHaveURL(/\/tuzla$/);

  await page.goto("/postavke");
  await expect(page.getByText(/Prijavljuješ se Google nalogom/)).toBeVisible();
  await page.goto("/profil");
  await expect(page.getByText("Lejla iz Tuzle").first()).toBeVisible();
});

test("T-OAUTH-E2E-02 the e-mail of an existing account is linked: Google signs in to that account", async ({ page }) => {
  await page.goto("/registracija");
  await page.getByRole("link", { name: "Nastavi s Google-om" }).click();
  await page.getByLabel("E-mail").fill("selma.jahic@demo.mojgrad.local");
  await page.getByRole("button", { name: "Nastavi kao ovaj korisnik" }).click();
  await expect(page).toHaveURL(/\/tuzla$/);
  await page.goto("/profil");
  await expect(page.getByText("Selma Jahić").first()).toBeVisible();
});
