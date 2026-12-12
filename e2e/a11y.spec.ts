// Automated accessibility pass (WCAG 2.2 A/AA rules in axe-core) over every major page, per role,
// on desktop and mobile. Serious and critical violations fail the test; the report lists every page.
// Reduced motion: fading entrance animations would otherwise make axe sample half-transparent text.
import AxeBuilder from "@axe-core/playwright";
import type { APIRequestContext, Page } from "@playwright/test";
import { ACCOUNTS, expect, signIn, test } from "./support/test.ts";

test.use({ reducedMotion: "reduce" });

type Finding = { page: string; id: string; impact: string; help: string; targets: string[] };

async function scan(page: Page, path: string, findings: Finding[]): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await expect(page.locator('[data-slot="skeleton"], .animate-pulse').first()).toHaveCount(0, { timeout: 10_000 }).catch(() => undefined);
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  for (const v of result.violations) {
    findings.push({ page: path, id: v.id, impact: v.impact ?? "unknown", help: v.help, targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) });
  }
}

function report(findings: Finding[]): string {
  return findings.map((f) => `${f.page}  [${f.impact}] ${f.id}: ${f.help}\n      ${f.targets.join("\n      ")}`).join("\n");
}

function expectNoSerious(findings: Finding[]): void {
  const serious = findings.filter((f) => f.impact === "serious" || f.impact === "critical");
  const minor = findings.filter((f) => !serious.includes(f));
  if (minor.length) {
    test.info().annotations.push({ type: "axe (moderate/minor)", description: report(minor) });
    console.log(`axe moderate/minor findings:\n${report(minor)}`);
  }
  expect(serious, report(serious)).toEqual([]);
}

// In groups, so each stays well inside the test timeout (a page takes about 2 s with axe).
const PUBLIC_PAGES = {
  "landing and city": [
    "/",
    "/o-platformi",
    "/gradovi",
    "/sarajevo",
    "/sarajevo/prijave",
    "/sarajevo/rijeseno",
    "/sarajevo/mapa",
    "/sarajevo/mapa?prikaz=podrucja",
    "/sarajevo/analitika",
  ],
  "board, institutions, reports, initiatives and air": [
    "/sarajevo/oglasna-ploca",
    "/sarajevo/oglasna-ploca?prikaz=vijesti",
    "/sarajevo/institucije",
    "/institucije/gradska-uprava-sarajevo",
    "/prijave/{report}",
    "/sarajevo/inicijative",
    "/inicijative/{initiative}",
    "/sarajevo/zrak",
    "/tuzla/zrak",
  ],
  "information and sign-in": [
    "/izvori-podataka",
    "/privatnost",
    "/uslovi-koristenja",
    "/prijavi-se",
    "/registracija",
    "/zaboravljena-lozinka",
    "/pozivnica?token=nevazeci-token-koji-ne-postoji-123",
    "/ne-postoji-ovakva-stranica",
  ],
} as const;

/** Fills {report} and {initiative} with a seeded Sarajevo report number and initiative id. */
async function resolve(request: APIRequestContext, path: string): Promise<string> {
  if (path.includes("{report}")) {
    const reports = await (await request.get("/api/v1/reports?city=sarajevo&limit=1")).json();
    return path.replace("{report}", String(reports.data[0].number));
  }
  if (path.includes("{initiative}")) {
    const initiatives = await (await request.get("/api/v1/initiatives?city=sarajevo&limit=1")).json();
    return path.replace("{initiative}", String(initiatives.data[0].id));
  }
  return path;
}

for (const [group, paths] of Object.entries(PUBLIC_PAGES)) {
  test(`T-A11Y-01 public pages have no serious axe violations: ${group}`, async ({ page, request }) => {
    const findings: Finding[] = [];
    for (const path of paths) await scan(page, await resolve(request, path), findings);
    expectNoSerious(findings);
  });
}

const ROLE_PAGES = {
  citizen: ["/profil", "/postavke", "/moje-prijave", "/aktivnosti", "/prijavi", "/sarajevo/inicijative/nova"],
  staff: ["/radni-prostor", "/radni-prostor/prijave", "/radni-prostor/ponovno-otvaranje", "/radni-prostor/obavjestenja", "/radni-prostor/radnici"],
  worker: ["/zadaci"],
  leader: ["/radni-prostor/grad", "/radni-prostor/grad?period=365d"],
  municipalLeader: ["/radni-prostor/grad"],
  moderator: ["/moderacija"],
  admin: ["/admin", "/radni-prostor/grad?grad=tuzla"],
} as const;

for (const [role, paths] of Object.entries(ROLE_PAGES) as [keyof typeof ROLE_PAGES, readonly string[]][]) {
  test(`T-A11Y-02 ${role} pages have no serious axe violations`, async ({ page }) => {
    await signIn(page, ACCOUNTS[role]);
    const findings: Finding[] = [];
    // The citizen's public profile with recognitions (Phase 12.3): its id is known only after signing in.
    const extra: string[] = [];
    if (role === "citizen") extra.push(`/korisnici/${(await (await page.request.get("/api/v1/auth/session")).json()).data.user.id as string}`);
    // A field worker's task page (Phase 14.4): the first of the seeded open tasks.
    if (role === "worker") extra.push(`/zadaci/${(await (await page.request.get("/api/v1/users/me/work-tasks")).json()).data.active[0].id as string}`);
    for (const path of [...paths, ...extra]) await scan(page, path, findings);
    expectNoSerious(findings);
  });
}
