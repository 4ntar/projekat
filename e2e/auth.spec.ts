// Accounts end to end (docs/TESTING.md §6.2): registration with the e-mail link, sign-in errors and
// throttling, password reset by e-mail, sign-out. E-mails arrive in the local Mailpit (e2e/support/mail.ts).
// Desktop project only: registrations are rate-limited per IP (5 per hour), so each run registers once here.
import { expect, test } from "./support/test.ts";
import { appLink, uniqueEmail, waitForMail } from "./support/mail.ts";

test.describe.configure({ mode: "serial" });
test.skip(({ isMobile }) => isMobile, "accounts are covered once, on desktop");

const email = uniqueEmail("e2e.auth");
const password = "Planina-Most-Jezero-74";
const newPassword = "Rijeka-Kamen-Svjetlo-58";

test("T-AUTH-E2E-01 register, open the e-mail link, land signed in on the chosen city", async ({ page }) => {
  await page.goto("/registracija");
  await page.getByLabel("Ime za prikaz").fill("Test Građanin");
  await page.getByLabel("E-mail adresa").fill(email);
  await page.getByLabel("Lozinka", { exact: true }).fill(password);
  await page.getByLabel("Tvoj grad").selectOption("sarajevo");
  await page.getByRole("checkbox", { name: /Prihvatam/ }).check();
  await page.getByRole("button", { name: "Napravi račun" }).click();
  await expect(page.getByRole("heading", { name: "Provjeri e-mail" })).toBeVisible();

  const mail = await waitForMail(page.request, email, /Potvrdi e-mail/);
  await page.goto(appLink(mail.text, "/potvrda-emaila"));
  await expect(page.getByText("E-mail je potvrđen. Sve je spremno!")).toBeVisible();
  await expect(page).toHaveURL(/\/sarajevo$/);
  await expect(page.getByRole("heading", { name: "Šta se dešava u Sarajevu" })).toBeVisible();
});

test("T-AUTH-E2E-02 wrong password is refused, repeated failures are throttled", async ({ page }) => {
  await page.goto("/prijavi-se");
  await page.getByLabel("E-mail adresa").fill(email);
  await page.getByLabel("Lozinka", { exact: true }).fill("Pogresna-Lozinka-123");
  await page.getByRole("button", { name: "Prijavi se", exact: true }).click();
  await expect(page.getByText("Neispravna e-mail adresa ili lozinka.")).toBeVisible();
  await expect(page).toHaveURL(/\/prijavi-se/);

  // Five failures for one address block it for a minute; a throwaway address keeps other accounts usable.
  const victim = uniqueEmail("e2e.throttle");
  await page.getByLabel("E-mail adresa").fill(victim);
  for (let i = 0; i < 5; i++) {
    await page.getByLabel("Lozinka", { exact: true }).fill(`Pogresna-${i}-Lozinka`);
    await page.getByRole("button", { name: "Prijavi se", exact: true }).click();
    await expect(page.getByText("Neispravna e-mail adresa ili lozinka.")).toBeVisible();
  }
  await page.getByRole("button", { name: "Prijavi se", exact: true }).click();
  await expect(page.getByText("Previše neuspješnih pokušaja. Pokušaj ponovo kasnije.")).toBeVisible();
});

test("T-AUTH-E2E-03 forgot password: e-mail link, new password, sign in with it", async ({ page }) => {
  await page.goto("/zaboravljena-lozinka");
  await page.getByLabel("E-mail adresa").fill(email);
  await page.getByRole("button", { name: "Pošalji link" }).click();

  const mail = await waitForMail(page.request, email, /nova lozinku|novu lozinku/);
  await page.goto(appLink(mail.text, "/nova-lozinka"));
  await page.getByLabel("Nova lozinka", { exact: true }).fill(newPassword);
  await page.getByLabel("Ponovi lozinku").fill(newPassword);
  await page.getByRole("button", { name: "Sačuvaj lozinku" }).click();
  await expect(page.getByText("Lozinka je promijenjena. Sve je spremno.")).toBeVisible();

  // The old password no longer works; the new one does.
  await page.context().clearCookies();
  await page.goto("/prijavi-se");
  await page.getByLabel("E-mail adresa").fill(email);
  await page.getByLabel("Lozinka", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Prijavi se", exact: true }).click();
  await expect(page.getByText("Neispravna e-mail adresa ili lozinka.")).toBeVisible();
  await page.getByLabel("Lozinka", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Prijavi se", exact: true }).click();
  await expect(page).toHaveURL(/\/sarajevo$/);
});

test("T-AUTH-E2E-04 sign out ends the session", async ({ page }) => {
  await page.goto("/prijavi-se?next=%2Fprofil");
  await page.getByLabel("E-mail adresa").fill(email);
  await page.getByLabel("Lozinka", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Prijavi se", exact: true }).click();
  await expect(page).toHaveURL(/\/profil$/);

  await page.getByRole("button", { name: "Odjavi se" }).click();
  await page.goto("/profil");
  await expect(page).toHaveURL(/\/prijavi-se/);
});
