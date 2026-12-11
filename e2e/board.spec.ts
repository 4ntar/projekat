// The city notice board (Phase 14.3, docs/TESTING.md §6.2): announcements grouped by validity, filters in the
// URL, the archive collapsed, the old news address redirected, and the strip on the city home. The groups'
// edges are T-BOARD-01/02; this checks what a citizen sees, on the seeded demo announcements
// (apps/api/prisma/seed/news.ts: one road closure in force, three later, one without dates, one ended).
import { expect, test } from "./support/test.ts";

test.skip(({ isMobile }) => isMobile, "covered once, on desktop; the visual capture covers phone widths");

test("T-BOARD-E2E-01 groups by validity, filters in the URL, the archive collapsed", async ({ page }) => {
  await page.goto("/sarajevo/oglasna-ploca");
  await expect(page.getByRole("heading", { level: 1, name: "Oglasna ploča Sarajeva" })).toBeVisible();
  const active = page.getByRole("region", { name: "Sada na snazi" });
  const upcoming = page.getByRole("region", { name: "Uskoro" });
  const undated = page.getByRole("region", { name: "Ostala obavještenja" });
  const archive = page.getByRole("region", { name: "Arhiva" });

  const closure = active.getByRole("article").filter({ hasText: "Privremena zabrana saobraćaja" });
  await expect(closure).toContainText("U toku");
  await expect(closure).toContainText("Simulacija");
  // Soonest first: the water outage tomorrow comes before the works in five days.
  await expect(upcoming.getByRole("article").first()).toContainText("Prekid snabdijevanja vodom");
  await expect(upcoming.getByRole("article").filter({ hasText: "Orezivanje stabala" })).toContainText("Uskoro");
  await expect(undated.getByRole("article").filter({ hasText: "Kako pratiti prijavu" })).toBeVisible();

  // The archive starts collapsed.
  const ended = archive.getByRole("article").filter({ hasText: "Radovi na trotoaru" });
  await expect(ended).toBeHidden();
  await archive.getByRole("button", { name: /^Prikaži arhivu \(\d+\)$/ }).click();
  await expect(archive.getByRole("button", { name: "Sakrij arhivu" })).toHaveAttribute("aria-expanded", "true");
  await expect(ended).toBeVisible();
  await expect(ended).toContainText("Završeno");

  // Filters live in the URL and narrow every group.
  const articles = page.getByRole("main").getByRole("article");
  await page.getByLabel("Vrsta obavještenja").selectOption({ label: "Prekid snabdijevanja" });
  await expect(page).toHaveURL(/vrsta=UTILITY_OUTAGE/);
  await expect(articles.first()).toContainText("Prekid snabdijevanja vodom");
  await expect(articles.filter({ hasNotText: "Prekid snabdijevanja" })).toHaveCount(0);

  await page.getByLabel("Institucija").selectOption({ label: "Gradska uprava — Sarajevo" });
  await expect(page).toHaveURL(/institucija=gradska-uprava-sarajevo/);
  await expect(page.getByRole("heading", { name: "Nema obavještenja za odabrane filtere" })).toBeVisible();
  await page.getByRole("button", { name: "Poništi filtere" }).click();
  await expect(page).toHaveURL(/\/sarajevo\/oglasna-ploca$/);
  await expect(closure).toBeVisible();
});

test("T-BOARD-E2E-02 the old news address leads to the board, and to the news tab when it asked for news", async ({ page }) => {
  await page.goto("/sarajevo/vijesti?vrsta=news");
  await expect(page).toHaveURL(/\/sarajevo\/oglasna-ploca\?prikaz=vijesti$/);
  await expect(page.getByRole("radio", { name: "Vijesti" })).toHaveAttribute("aria-checked", "true");
  await page.goto("/sarajevo/vijesti");
  await expect(page).toHaveURL(/\/sarajevo\/oglasna-ploca$/);
  await expect(page.getByRole("radio", { name: "Obavještenja" })).toHaveAttribute("aria-checked", "true");
});

test("T-BOARD-E2E-03 the city home shows at most three announcements in force and links to the board", async ({ page }) => {
  await page.goto("/sarajevo");
  const strip = page.getByRole("region", { name: "Obavještenja na snazi" });
  await expect(strip.getByRole("article").first()).toContainText("Privremena zabrana saobraćaja");
  expect(await strip.getByRole("article").count()).toBeLessThanOrEqual(3);
  await expect(strip.getByRole("article").filter({ hasNotText: "U toku" })).toHaveCount(0);
  await strip.getByRole("link", { name: "Oglasna ploča" }).click();
  await expect(page).toHaveURL(/\/sarajevo\/oglasna-ploca$/);
});
