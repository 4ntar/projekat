// Phase 12.3 recognitions (docs/TESTING.md T-REC-E2E-01/02): the own profile and the public profile show
// the list the API computes, each with how it is earned, and a private profile shows nothing to others.
// Nothing here is hardcoded from the seed: the UI is compared with the API at the time of the test.
import type { Page } from "@playwright/test";
import { BASE_URL } from "./support/env.ts";
import { ACCOUNTS, expect, signIn, test } from "./support/test.ts";

interface Recognition {
  key: string;
  level: number | null;
}

const NAMES: Record<string, string> = {
  FIRST_STEP: "Prvi korak",
  RESOLVED_WITH_YOU: "Riješeno uz tvoju pomoć",
  RELIABLE_SOURCE: "Pouzdan izvor",
  VERIFIER: "Provjerivač",
  ORGANIZER: "Organizator",
};

const own = async (page: Page): Promise<Recognition[]> =>
  (await (await page.request.get("/api/v1/users/me/recognitions")).json()).data.recognitions as Recognition[];

/** The recognitions section of a profile page: its items, in order. */
const section = (page: Page) => page.getByRole("region", { name: "Priznanja" });

async function expectListed(page: Page, recognitions: Recognition[]) {
  const items = section(page).getByRole("listitem");
  await expect(items).toHaveCount(recognitions.length);
  for (const [i, r] of recognitions.entries()) {
    const item = items.nth(i);
    await expect(item).toContainText(NAMES[r.key]!);
    await expect(item).toContainText("Kako se dobija:");
    // Levels above the first show as "5+" with a spoken equivalent.
    if (r.level !== null && r.level > 1) await expect(item).toContainText(`nivo: najmanje ${r.level} riješenih prijava`);
  }
}

test("T-REC-E2E-01 own and public profile show the computed recognitions with how each is earned", async ({ page }) => {
  await signIn(page, ACCOUNTS.citizen, "/profil");
  const recognitions = await own(page);
  expect(recognitions.length, "the demo citizen has at least one recognition in the seed").toBeGreaterThan(0);
  await page.goto("/profil");
  await expectListed(page, recognitions);

  // Every recognition and its rule, also the ones not earned yet, behind one disclosure.
  await section(page).getByText("Sva priznanja i kako se dobijaju").click();
  for (const name of Object.values(NAMES)) await expect(section(page).getByRole("term").filter({ hasText: name })).toBeVisible();

  // The public view shows the same list to everyone.
  await page.getByRole("link", { name: "Pogledaj javni profil" }).click();
  await expect(page).toHaveURL(/\/korisnici\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectListed(page, recognitions);
  await expect(section(page)).toContainText("Nema bodova ni rang-liste.");
});

test("T-REC-E2E-02 a private profile keeps its recognitions to its owner", async ({ page, browser }) => {
  // Every seventh demo citizen keeps a private profile (seed people.ts); in Sarajevo the seventh is this one.
  const privateCitizen = "elma.causevic@demo.mojgrad.local";
  await signIn(page, privateCitizen, "/profil");
  const session = (await (await page.request.get("/api/v1/auth/session")).json()).data.user as { id: string };
  await expect(page.getByText("Profil je privatan")).toBeVisible();
  await expectListed(page, await own(page));

  const guest = await browser.newContext({ baseURL: BASE_URL, locale: "bs-BA", serviceWorkers: "block" });
  await guest.route(/^https?:\/\/(?!(?:localhost|127\.0\.0\.1)(?::\d+)?\/)/, (r) => r.abort());
  try {
    const visitor = await guest.newPage();
    await visitor.goto(`/korisnici/${session.id}`);
    await expect(visitor.getByRole("heading", { name: "Profil nije dostupan" })).toBeVisible();
    await expect(section(visitor)).toHaveCount(0);
  } finally {
    await guest.close();
  }
});
