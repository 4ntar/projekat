// PWA behaviour in real Chrome against a production build (AC-PWA-01..03, ARCHITECTURE §8.7).
import type { Page } from "@playwright/test";
import { ACCOUNTS, expect, signIn, test } from "./support/test.ts";

const PUBLIC_REFERENCE = /^\/api\/v1\/(?:cities(?:\/[a-z0-9-]+)?|categories)$/;

async function cachedPaths(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys()) {
      for (const req of await (await caches.open(name)).keys()) out.push(new URL(req.url).pathname);
    }
    return out;
  });
}

test.describe("PWA", () => {
  test.skip(({ isMobile }) => isMobile, "runs once, on the desktop project");

  test("T-PWA-01 the manifest and its icons make the app installable", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBe(true);
    const manifest = await res.json();
    expect(manifest).toMatchObject({ name: "MojGrad.ba", short_name: "MojGrad", start_url: "/", scope: "/", display: "standalone", lang: "bs" });
    const icons: { src: string; sizes: string; purpose?: string }[] = manifest.icons;
    expect(icons.map((i) => `${i.sizes} ${i.purpose ?? "any"}`)).toEqual(expect.arrayContaining(["192x192 any", "512x512 any", "512x512 maskable"]));
    for (const icon of icons) expect((await request.get(icon.src)).headers()["content-type"]).toBe("image/png");
  });

  test("T-PWA-02 the service worker caches the shell and public reference data, never private API responses", async ({ page }) => {
    await signIn(page, ACCOUNTS.citizen, "/sarajevo");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    // Load pages that call personal and authenticated endpoints while the worker is in control.
    await page.goto("/sarajevo");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Sarajev");
    await page.goto("/aktivnosti");
    await page.goto("/moje-prijave");
    await page.goto("/sarajevo/prijave");
    const paths = await cachedPaths(page);
    expect(paths).toContain("/index.html");
    expect(paths).toContain("/api/v1/cities/sarajevo");
    expect(paths.filter((p) => p.startsWith("/api/") && !PUBLIC_REFERENCE.test(p))).toEqual([]);
    expect(paths.filter((p) => p.startsWith("/media/"))).toEqual([]);
  });

  test("T-PWA-03 offline, a visited page still opens from the cached shell and says it is offline", async ({ page, context }) => {
    await page.goto("/sarajevo");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Sarajev");

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("status").filter({ hasText: "Nema internet veze" })).toBeVisible();
    // The city comes from the worker's stale-while-revalidate cache (public reference data).
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Sarajev");
    await context.setOffline(false);
  });
});
