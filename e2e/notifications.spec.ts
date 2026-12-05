// Notifications (docs/TESTING.md §6.2): a status change reaches the author, the bell counts it, opening
// it goes to the report and marks it read.
import type { Page } from "@playwright/test";
import { advance, asUser, createReport, signInApi } from "./support/api.ts";
import { expect, test } from "./support/test.ts";

test.skip(({ isMobile }) => isMobile, "covered once, on desktop (the phone uses the same page)");

const AUTHOR = "kenan.alic@demo.mojgrad.local";

/** The bell is named by its content: "Obavijesti" or "Obavijesti 3 nepročitane". */
async function unread(page: Page): Promise<number> {
  const name = (await page.getByRole("link", { name: /^Obavijesti/ }).first().textContent()) ?? "";
  return Number(name.match(/\d+/)?.[0] ?? 0);
}

test("T-NOTIF-E2E-01 status change → badge → open → marked read", async ({ page, browser }) => {
  await signInApi(page, AUTHOR);
  const report = await createReport(page, {
    category: "neodvezen-otpad",
    title: "Kontejneri nisu ispražnjeni sedmicu",
    description: "Kontejneri kod zgrade su puni već sedam dana, smeće se gomila oko njih.",
  });
  await page.goto("/sarajevo");
  const before = await unread(page);

  const staff = await asUser(browser, "mirza.delic@demo.mojgrad.local");
  await advance(staff.page, report, [{ to: "VERIFIED" }]);
  await staff.context.close();

  await page.reload();
  await expect.poll(() => unread(page)).toBe(before + 1);
  await page.getByRole("link", { name: /^Obavijesti/ }).first().click();
  await expect(page).toHaveURL(/\/aktivnosti$/);
  const item = page.getByRole("button", { name: new RegExp(`Prijava je sada: Potvrđeno.*#${report.number}`) });
  await expect(item).toContainText("Nepročitano");
  await item.click();
  await expect(page).toHaveURL(new RegExp(`/prijave/${report.number}`));

  await page.goto("/aktivnosti");
  await expect(page.getByRole("button", { name: new RegExp(`Prijava je sada: Potvrđeno.*#${report.number}`) })).not.toContainText("Nepročitano");
  await expect.poll(() => unread(page)).toBe(before);
});
