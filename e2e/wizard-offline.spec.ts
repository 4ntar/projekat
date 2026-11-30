// Offline behaviour of the report wizard (ARCHITECTURE §8.7): the draft says it is only on this device,
// and actions that need the network are disabled with an explanation instead of failing.
import { ACCOUNTS, expect, signIn, test } from "./support/test.ts";

test("T-PWA-04 the wizard labels its local draft and blocks network-only steps while offline", async ({ page, context }) => {
  await signIn(page, ACCOUNTS.citizen, "/prijavi");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.locator("label:has(input[name=category])").first().click();
  const localDraft = page.getByText("Nije poslano. Sačuvano samo na ovom uređaju.");
  await expect(localDraft).toBeVisible();

  await page.getByRole("button", { name: /Dalje/ }).click();
  const addPhoto = page.getByRole("button", { name: "Dodaj fotografiju" });
  await expect(addPhoto).toBeEnabled();

  await context.setOffline(true);
  await expect(page.getByRole("status").filter({ hasText: "Nema internet veze" })).toBeVisible();
  await expect(addPhoto).toBeDisabled();
  await expect(addPhoto).toHaveAccessibleDescription("Fotografije možeš dodati kad se veza vrati.");
  await expect(localDraft).toBeVisible();

  await context.setOffline(false);
  await expect(addPhoto).toBeEnabled();
});
