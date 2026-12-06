// Keyboard-only paths, reflow at 320 CSS px (WCAG 1.4.10, the 400 % zoom case) and reduced motion.
import type { Page } from "@playwright/test";
import { ACCOUNTS, expect, signIn, test } from "./support/test.ts";

const focusedText = (page: Page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
// Query and read in one page task: "/" swaps its splash for the onboarding once the session is known, and an
// aurora detached in between has an empty computed style (seen once under full-suite load, 2026-12-05).
const auroraTiming = (page: Page) =>
  page.evaluate(() => {
    const el = document.querySelector(".animate-aurora");
    if (!el) return null;
    const s = getComputedStyle(el);
    return { duration: s.animationDuration, iterations: s.animationIterationCount };
  });

test.describe("keyboard", () => {
  test("T-KBD-01 the skip link is the first stop and moves focus to the main content", async ({ page }) => {
    await page.goto("/sarajevo");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.keyboard.press("Tab");
    expect(await focusedText(page)).toBe("Preskoči na sadržaj");
    await page.keyboard.press("Enter");
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe("main");
  });

  test("T-KBD-02 filters are radio groups: one tab stop, arrow keys move and select", async ({ page }) => {
    await page.goto("/sarajevo/vijesti");
    const all = page.getByRole("radio", { name: "Sve" });
    await expect(all).toHaveAttribute("aria-checked", "true");
    await all.focus();
    await page.keyboard.press("ArrowRight");
    const official = page.getByRole("radio", { name: "Obavještenja" });
    await expect(official).toHaveAttribute("aria-checked", "true");
    await expect(official).toBeFocused();
    await expect(page).toHaveURL(/vrsta=official/);
    await page.keyboard.press("End");
    await expect(page.getByRole("radio", { name: "Vijesti" })).toBeFocused();
    // Only the checked option is in the tab order.
    await expect(page.getByRole("radiogroup").getByRole("radio").and(page.locator('[tabindex="0"]'))).toHaveCount(1);
  });

  test("T-KBD-03 a dialog traps focus and returns it to its trigger on Escape", async ({ page }) => {
    await signIn(page, ACCOUNTS.staff, "/radni-prostor/obavjestenja");
    const trigger = page.getByRole("button", { name: "Novo obavještenje" });
    await expect(trigger).toBeEnabled(); // disabled until the workspace context has loaded
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("T-KBD-04 a report can be started with the keyboard alone", async ({ page }) => {
    await signIn(page, ACCOUNTS.citizen, "/prijavi");
    const first = page.getByRole("radio").first();
    await first.focus();
    await page.keyboard.press("Space");
    await expect(first).toBeChecked();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio").nth(1)).toBeChecked();
    await page.getByRole("button", { name: /Dalje/ }).focus();
    await page.keyboard.press("Enter");
    // The new step's heading takes focus, so screen readers announce where the person is.
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  });
});

test.describe("reflow at 320 and 640 CSS px", () => {
  test.skip(({ isMobile }) => isMobile, "uses plain viewports (mobile emulation would widen the layout viewport instead)");

  test("T-REFLOW-01 no page needs horizontal scrolling at 320 px (400 % zoom) or 640 px (200 % zoom)", async ({ page, request }) => {
    const number = ((await (await request.get("/api/v1/reports?city=sarajevo&limit=1")).json()).data[0].number) as number;
    const initiativeId = ((await (await request.get("/api/v1/initiatives?city=sarajevo&limit=1")).json()).data[0].id) as string;
    const paths = [
      "/",
      "/gradovi",
      "/sarajevo",
      "/sarajevo/prijave",
      "/sarajevo/rijeseno",
      "/sarajevo/mapa",
      "/sarajevo/mapa?prikaz=toplotna",
      "/sarajevo/analitika",
      "/sarajevo/vijesti",
      "/sarajevo/institucije",
      "/institucije/gradska-uprava-sarajevo",
      `/prijave/${number}`,
      "/sarajevo/inicijative",
      `/inicijative/${initiativeId}`,
      "/izvori-podataka",
      "/prijavi-se",
      "/registracija",
    ];
    const overflowing: string[] = [];
    for (const width of [320, 640]) {
      await page.setViewportSize({ width, height: 720 });
      for (const path of paths) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
        if (scrollWidth > width) overflowing.push(`${path} at ${width}px: ${scrollWidth}px`);
      }
    }
    expect(overflowing).toEqual([]);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("T-MOTION-01 decorative animations stop when the system asks for reduced motion", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => auroraTiming(page)).toEqual({ duration: "1e-05s", iterations: "1" });
  });

  test("T-MOTION-02 the in-app 'Smanji animacije' setting has the same effect", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "no-preference" });
    await context.addInitScript(() => localStorage.setItem("mg.motion", "reduced"));
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    await expect.poll(async () => (await auroraTiming(page))?.iterations).toBe("1");
    await context.close();
  });
});
