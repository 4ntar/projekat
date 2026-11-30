// Shared fixtures: every test fails if the app tries to reach a host other than the local stack
// (map tiles, geocoders, fonts CDNs…), and a sign-in helper for the seeded demo accounts.
import { test as base, expect, type Page } from "@playwright/test";
import { DEMO_PASSWORD } from "../../apps/api/prisma/seed/data/people.ts";

/** Seeded demo accounts (apps/api/prisma/seed/README.md). Local test values only. */
export const ACCOUNTS = {
  citizen: "amra.kurtovic@demo.mojgrad.local",
  staff: "mirza.delic@demo.mojgrad.local",
  moderator: "moderator@demo.mojgrad.local",
  admin: "admin@demo.mojgrad.local",
} as const;

export const test = base.extend<{ externalRequests: string[] }>({
  externalRequests: [
    async ({ context }, use) => {
      const blocked: string[] = [];
      await context.route(/^https?:\/\/(?!(?:localhost|127\.0\.0\.1)(?::\d+)?\/)/, (route) => {
        blocked.push(route.request().url());
        return route.abort();
      });
      await use(blocked);
      expect(blocked, "requests that tried to leave the local test stack").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function signIn(page: Page, email: string, next = "/"): Promise<void> {
  await page.goto(`/prijavi-se?next=${encodeURIComponent(next)}`);
  await page.getByLabel("E-mail adresa").fill(email);
  await page.getByLabel("Lozinka", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Prijavi se", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/prijavi-se"));
}
