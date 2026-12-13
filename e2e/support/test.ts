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
  /** A field worker of Gradska uprava Sarajevo with seeded open tasks (Phase 14.4). */
  worker: "haris.kapetanovic@demo.mojgrad.local",
  /** City leadership of Gradska uprava Sarajevo, and a municipal leader of Centar (Phase 14.5). */
  leader: "jasna.catic@demo.mojgrad.local",
  municipalLeader: "emir.hadziselimovic@demo.mojgrad.local",
  /** Staff of Općinske službe — Centar, whose area is the municipality Centar (Phase 15.2). */
  municipalStaff: "alen.fazlic@demo.mojgrad.local",
} as const;

export const test = base.extend<{ externalRequests: string[]; cspViolations: string[] }>({
  // The preview sends the production Content Security Policy (apps/web/vite.config.ts): anything the
  // browser refuses under it (an inline script, eval, a foreign image) fails the test.
  cspViolations: [
    async ({ context }, use) => {
      const violations: string[] = [];
      context.on("console", (message) => {
        if (message.type() === "error" && message.text().includes("Content Security Policy")) violations.push(message.text());
      });
      await use(violations);
      expect(violations, "Content Security Policy violations").toEqual([]);
    },
    { auto: true },
  ],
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
