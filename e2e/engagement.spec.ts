// Citizen engagement on a report (docs/TESTING.md §6.2): vote, switch, remove; rollback when the vote
// request fails; comment, reply, edit, delete; follow and save. Phone profile (citizen flows).
// Each test works on a fresh report from another citizen, so seeded data and other specs do not interfere.
import type { Browser, Page } from "@playwright/test";
import { asUser, createReport, signInApi, type CreatedReport } from "./support/api.ts";
import { expect, test } from "./support/test.ts";

test.skip(({ isMobile }) => !isMobile, "citizen engagement is tested on the phone profile");

const AUTHOR = "lana.kovac@demo.mojgrad.local";
const CITIZEN = "tarik.hasanovic@demo.mojgrad.local";

async function freshReport(browser: Browser, title: string): Promise<CreatedReport> {
  const author = await asUser(browser, AUTHOR);
  try {
    return await createReport(author.page, {
      category: "javne-klupe",
      title,
      description: "Daska na sjedištu je napukla i viri ekser, djeca se lako mogu povrijediti.",
    });
  } finally {
    await author.context.close();
  }
}

/** The capsule's live region ("Podrška zajednice: 3"). */
const net = async (page: Page) => Number((await page.getByText(/^Podrška zajednice: -?\d+$/).textContent())?.split(": ")[1]);

test("T-VOTE-E2E-01 support, switch to not a priority, remove: counts and pressed state follow", async ({ page, browser }) => {
  const report = await freshReport(browser, "Polomljena klupa kod fontane");
  await signInApi(page, CITIZEN);
  await page.goto(`/prijave/${report.number}`);
  const up = page.getByRole("button", { name: /^Podržavam/ });
  const down = page.getByRole("button", { name: "Nije prioritet" });
  const start = await net(page);

  await up.click();
  await expect(up).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => net(page)).toBe(start + 1);

  await down.click();
  await expect(down).toHaveAttribute("aria-pressed", "true");
  await expect(up).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => net(page)).toBe(start - 1);

  await down.click();
  await expect(down).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => net(page)).toBe(start);

  // The server agrees: a reload shows the same state.
  await up.click();
  await expect.poll(() => net(page)).toBe(start + 1);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Podržavam/ })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => net(page)).toBe(start + 1);
});

test("T-VOTE-E2E-02 a vote that fails to save rolls back and says so", async ({ page, browser }) => {
  const report = await freshReport(browser, "Klupa bez naslona u parku");
  await signInApi(page, CITIZEN);
  await page.goto(`/prijave/${report.number}`);
  const up = page.getByRole("button", { name: /^Podržavam/ });
  const start = await net(page);

  await page.route("**/api/v1/reports/*/vote", (route) => route.abort());
  await up.click();
  await expect(page.getByText("Glas nije sačuvan. Pokušaj ponovo.")).toBeVisible();
  await expect(up).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => net(page)).toBe(start);
});

test("T-COMMENT-E2E-01 comment, reply, edit and delete own comments", async ({ page, browser }) => {
  const report = await freshReport(browser, "Klupa s istrunulim daskama");
  await signInApi(page, CITIZEN);
  await page.goto(`/prijave/${report.number}`);
  const comments = page.locator("#komentari");

  await comments.getByRole("textbox", { name: "Dodaj koristan detalj ili pitanje…" }).fill("Prošao sam danas pored klupe, i dalje je opasna.");
  await comments.getByRole("button", { name: "Objavi" }).click();
  const first = comments.getByRole("listitem").filter({ hasText: "i dalje je opasna" }).first();
  await expect(first).toBeVisible();

  await first.getByRole("button", { name: "Odgovori" }).click();
  await first.getByRole("textbox", { name: "Odgovori" }).fill("Dodajem: ekser viri sa lijeve strane.");
  await first.getByRole("button", { name: "Objavi" }).click();
  const reply = first.getByRole("listitem").filter({ hasText: "ekser viri sa lijeve strane" });
  await expect(reply).toBeVisible();

  // While editing, the text lives in the textbox, so the edit form is found inside the parent comment.
  await reply.getByRole("button", { name: "Uredi" }).click();
  await first.getByRole("textbox", { name: "Uredi" }).fill("Dodajem: ekser viri sa desne strane.");
  await first.getByRole("button", { name: "Sačuvaj" }).click();
  const edited = first.getByRole("listitem").filter({ hasText: "ekser viri sa desne strane" });
  await expect(edited).toBeVisible();
  await expect(edited.getByText(/uređeno/i)).toBeVisible();

  await edited.getByRole("button", { name: "Obriši" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Obriši" }).click();
  await expect(page.getByText("Komentar je obrisan.").first()).toBeVisible();
  await expect(comments.getByText("Dodajem: ekser viri sa desne strane.")).toHaveCount(0);
});

test("T-FOLLOW-E2E-01 follow and save are pressed toggles that persist", async ({ page, browser }) => {
  const report = await freshReport(browser, "Klupa prevrnuta na travnjak");
  await signInApi(page, CITIZEN);
  await page.goto(`/prijave/${report.number}`);

  await page.getByRole("button", { name: "Prati" }).click();
  await expect(page.getByRole("button", { name: "Pratiš" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Sačuvaj" }).click();
  await expect(page.getByRole("button", { name: "Sačuvano" })).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await expect(page.getByRole("button", { name: "Pratiš" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Sačuvano" })).toHaveAttribute("aria-pressed", "true");
});
