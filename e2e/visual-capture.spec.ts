// Visual QA capture (docs/TESTING.md §8): the page matrix at 390, 768, 1440 and 1920 px (full page),
// a 320 px overflow pass, and automated checks per page: overflow, key touch targets, console errors and
// failed requests, axe (768 and 1920; a11y.spec covers 1440 and the Pixel 7 width), raw-text scan and,
// on key pages, focus never hidden under sticky bars.
//   VISUAL_TAG=before npx playwright test e2e/visual-capture.spec.ts --project=desktop
//   VISUAL_PAGES=air,air-no-station (optional) captures only those page ids, e.g. while building a feature
//   node scripts/visual-contact-sheet.mjs before        (contact sheets + index.html)
// Output (gitignored): artifacts/visual/<tag>/<page>@<width>.png and report-<role>-<width>.json.
import AxeBuilder from "@axe-core/playwright";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { browserKeys } from "../apps/api/test/helpers/push.ts";
import { apiAs, signInApi } from "./support/api.ts";
import { FAKE_PUSH_URL } from "./support/env.ts";
import { appLink, uniqueEmail, waitForMail } from "./support/mail.ts";
import { stubPushManager } from "./support/push-stub.ts";
import { ACCOUNTS, expect, signIn, test } from "./support/test.ts";

const TAG = process.env.VISUAL_TAG ?? "latest";
const OUT = `artifacts/visual/${TAG}`;
const WIDTHS = [390, 768, 1440, 1920] as const;
const AXE_WIDTHS = new Set<number>([768, 1920]);
const MOBILE_WIDTHS = new Set<number>([320, 390, 768]);
/** VISUAL_PAGES: only these page ids (comma-separated); empty means the whole matrix. */
const ONLY = new Set(
  (process.env.VISUAL_PAGES ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

type Role = "guest" | keyof typeof ACCOUNTS;
interface Data {
  submitted: number;
  progress: number;
  resolved: number;
  /** A Sarajevo initiative with an official (simulated) endorsement. */
  initiative: string;
}
type Capture = (id: string) => Promise<void>;
/** Client errors a page shows by design: the not-found page's 404 and the refused invalid invitation link. */
const EXPECTED_CLIENT_ERRORS: Record<string, RegExp> = {
  "not-found": /./,
  "invitation-invalid": /^\/api\/v1\/worker-invitations\/preview HTTP 400$/,
};

interface Shot {
  id: string;
  path?: (d: Data) => string;
  /** Multi-step states (wizard, dialogs): drive the page and call capture() at each state. */
  flow?: (page: Page, capture: Capture, width: number) => Promise<void>;
  /** Key pages get the focus-visibility tab-through. */
  focusCheck?: boolean;
}

interface Result {
  id: string;
  role: Role;
  width: number;
  url: string;
  overflow: { scrollWidth: number; innerWidth: number; culprits?: string[] } | null;
  textHits: string[];
  smallKeyTargets: string[];
  smallTargets: string[];
  consoleErrors: string[];
  failedRequests: string[];
  /** 4xx API responses (the 404 page expects some). */
  clientErrors: string[];
  axe: string[];
  hiddenFocus: string[];
  /** A flow step that could not be completed. */
  flowError?: string;
}

// Top-level i18n namespaces (apps/web/src/i18n/bs.ts): a visible "nav.home" means a missing key.
const I18N_KEY =
  /(?<![@\w./-])(?:app|hero|onboarding|search|forms|auth|cityPicker|home|account|publicProfile|recognitions|wizard|report|myReports|comments|engagement|analytics|notifications|institutions|initiatives|workspace|flag|moderation|admin|map|homeFeed|feed|actions|nav|states|demo|status|statusHelp|severity|categoryGroup|support|counts|pulse|news|board|sources|air|work|leadership|pwa|footer)\.[a-zA-Z]+(?:\.[a-zA-Z0-9]+)*/g;
const RAW_TEXT = /\{\{|\bundefined\b|\bNaN\b|\[object Object\]|Lorem ipsum/g;

const SHOTS: Record<Role, Shot[]> = {
  guest: [
    { id: "landing", path: () => "/" },
    { id: "about", path: () => "/o-platformi" },
    { id: "city-picker", path: () => "/gradovi" },
    { id: "home-guest", path: () => "/sarajevo", focusCheck: true },
    { id: "map", path: () => "/sarajevo/mapa" },
    { id: "map-heat", path: () => "/sarajevo/mapa?prikaz=podrucja" },
    {
      // The heat map's table, then a cell picked from it (Phase 12.2). Reduced motion: fitBounds jumps.
      id: "map-heat-states",
      flow: async (page, capture) => {
        await page.goto("/sarajevo/mapa?prikaz=podrucja");
        await expect(page.locator("path.mg-heat").first()).toBeAttached();
        await page.getByRole("button", { name: "Tabela" }).click();
        await expect(page.getByRole("table", { name: "Polja s najviše prijava" })).toBeVisible();
        await capture("map-heat-table");
        await page.getByRole("button", { name: "Prikaži polje 1 na mapi" }).click();
        await expect(page.locator("path.mg-heat-outline")).toHaveCount(1);
        await capture("map-heat-selected");
      },
    },
    { id: "feed", path: () => "/sarajevo/prijave", focusCheck: true },
    { id: "feed-filtered", path: () => "/sarajevo/prijave?status=progress" },
    { id: "feed-empty", path: () => "/sarajevo/prijave?q=zzqqxxnema" },
    { id: "resolved", path: () => "/sarajevo/rijeseno" },
    { id: "detail-submitted", path: (d) => `/prijave/${d.submitted}` },
    { id: "detail-in-progress", path: (d) => `/prijave/${d.progress}` },
    { id: "detail-resolved", path: (d) => `/prijave/${d.resolved}`, focusCheck: true },
    { id: "initiatives", path: () => "/sarajevo/inicijative", focusCheck: true },
    { id: "initiatives-past", path: () => "/sarajevo/inicijative?prikaz=zavrsene" },
    { id: "initiatives-empty", path: () => "/trebinje/inicijative?vrsta=ACCESSIBILITY" },
    { id: "initiative-detail", path: (d) => `/inicijative/${d.initiative}`, focusCheck: true },
    { id: "analytics", path: () => "/sarajevo/analitika?period=365d" },
    { id: "analytics-small-city", path: () => "/trebinje/analitika?period=7d" },
    { id: "air", path: () => "/sarajevo/zrak", focusCheck: true },
    { id: "air-no-station", path: () => "/tuzla/zrak" },
    { id: "board", path: () => "/sarajevo/oglasna-ploca", focusCheck: true },
    { id: "board-news", path: () => "/sarajevo/oglasna-ploca?prikaz=vijesti" },
    { id: "board-empty", path: () => "/sarajevo/oglasna-ploca?vrsta=COMMUNITY_EVENT&institucija=komunalna-sluzba-sarajevo" },
    { id: "institutions", path: () => "/sarajevo/institucije" },
    { id: "institution", path: () => "/institucije/gradska-uprava-sarajevo" },
    { id: "data-sources", path: () => "/izvori-podataka" },
    { id: "privacy", path: () => "/privatnost" },
    { id: "terms", path: () => "/uslovi-koristenja" },
    { id: "login", path: () => "/prijavi-se", focusCheck: true },
    { id: "register", path: () => "/registracija" },
    { id: "forgot", path: () => "/zaboravljena-lozinka" },
    { id: "reset-no-token", path: () => "/nova-lozinka" },
    { id: "verify-no-token", path: () => "/potvrda-emaila" },
    // A worker invitation (Phase 14.4): a link that is not valid, and a real one as a guest sees it.
    { id: "invitation-invalid", path: () => "/pozivnica?token=nevazeci-token-koji-ne-postoji-123" },
    {
      id: "invitation-guest",
      flow: async (page, capture) => {
        await page.goto(await invitationLink(page));
        await expect(page.getByRole("heading", { name: /te poziva u terensku ekipu/ })).toBeVisible();
        await capture("invitation-guest");
      },
    },
    {
      // A worker's account the municipality made (Phase 15.3, ADR 030): its first sign-in, then the two mistakes
      // shown together. Signs out at the end, so the guest's next shots stay a guest's.
      id: "first-sign-in",
      flow: async (page, capture) => {
        const made = await madeAccount(page);
        await page.goto("/prijavi-se");
        await page.getByLabel("E-mail adresa").fill(made.email);
        await page.getByLabel("Lozinka", { exact: true }).fill(made.temporaryPassword);
        await page.getByRole("button", { name: "Prijavi se", exact: true }).click();
        await expect(page.getByRole("heading", { name: "Izaberi svoju lozinku" })).toBeVisible();
        await capture("first-sign-in");
        await page.getByLabel("Nova lozinka").fill("Vizuelna-Provjera-15");
        await page.getByLabel("Ponovi lozinku").fill("Vizuelna-Provjera-16");
        await page.getByRole("button", { name: "Sačuvaj i nastavi" }).click();
        await expect(page.getByText("Lozinke se ne podudaraju.")).toBeVisible();
        await capture("first-sign-in-errors");
        await page.getByRole("button", { name: "Odjavi se" }).click();
        await page.waitForURL(/\/prijavi-se/);
      },
    },
    { id: "not-found", path: () => "/ne-postoji-ovakva-stranica" },
    { id: "forbidden", path: () => "/zabranjen-pristup" },
    {
      // Google's nickname step, reached through the local fake Google (e2e/support/fake-google.mjs).
      id: "google",
      flow: async (page, capture, width) => {
        await page.goto("/prijavi-se");
        await page.getByRole("link", { name: "Nastavi s Google-om" }).click();
        await page.getByLabel("E-mail").fill(`vizuelno.${width}.${Date.now().toString(36)}@mojgrad.test`);
        await page.getByRole("button", { name: "Nastavi kao ovaj korisnik" }).click();
        await expect(page.getByLabel("Nadimak")).toHaveValue("Lejla T.");
        await capture("google-complete");
        if (width === 390) {
          // The 320 pass below visits plain URLs only, and this step needs the flow (VA-25: long e-mail addresses).
          await page.setViewportSize({ width: 320, height: 844 });
          const { overflow } = await checks(page, 320);
          await page.setViewportSize({ width: 390, height: 844 });
          expect(overflow, "google-complete@320 overflows (WCAG 1.4.10)").toBeNull();
        }
      },
    },
  ],
  citizen: [
    { id: "home-citizen", path: () => "/sarajevo" },
    { id: "notifications", path: () => "/aktivnosti" },
    { id: "profile", path: () => "/profil" },
    {
      // Phase 12.3: every recognition and its rule (the disclosure open), then the public view of the same profile.
      id: "profile-recognitions",
      flow: async (page, capture) => {
        await page.goto("/profil");
        await page.getByText("Sva priznanja i kako se dobijaju").click();
        await expect(page.getByRole("term").first()).toBeVisible();
        await capture("profile-recognitions-all");
        await page.getByRole("link", { name: "Pogledaj javni profil" }).click();
        await expect(page.getByRole("region", { name: "Priznanja" })).toBeVisible();
        await capture("public-profile");
      },
    },
    { id: "my-reports", path: () => "/moje-prijave" },
    { id: "settings", path: () => "/postavke" },
    { id: "initiative-new", path: () => "/sarajevo/inicijative/nova" },
    { id: "initiative-detail-citizen", path: (d) => `/inicijative/${d.initiative}` },
    {
      // The organiser's panel and the edit form, on the citizen's own initiative.
      id: "initiative-organizer",
      flow: async (page, capture) => {
        const id = await ownInitiative(page);
        await page.goto(`/inicijative/${id}`);
        await expect(page.getByRole("heading", { name: "Upravljanje" })).toBeVisible();
        await capture("initiative-organizer");
        await page.goto(`/inicijative/${id}/uredi`);
        await expect(page.getByRole("button", { name: "Sačuvaj izmjene" })).toBeVisible();
        await capture("initiative-edit");
      },
    },
    {
      id: "wizard",
      flow: async (page, capture, width) => {
        await page.goto("/prijavi");
        const restore = page.getByRole("button", { name: "Počni ispočetka" });
        if (await restore.isVisible().catch(() => false)) await restore.click();
        await expect(page.locator("label:has(input[name=category])").first()).toBeVisible();
        await capture("wizard-1-category");
        await page.locator("label:has(input[name=category])").first().click();
        await page.getByRole("button", { name: /Dalje/ }).click();
        await expect(page.getByRole("button", { name: "Dodaj fotografiju" })).toBeVisible();
        await capture("wizard-2-photos");
        await page.getByRole("button", { name: /Nastavi bez fotografije/ }).click();
        const map = page.locator(".leaflet-container").first();
        await expect(map).toBeVisible();
        await capture("wizard-3-location");
        // "Move the map" picker: dragging the map sets the location under the pin.
        const box = (await map.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 30, {
          steps: 8,
        });
        await page.mouse.up();
        await expect(page.getByRole("button", { name: /Dalje/ })).toBeEnabled({ timeout: 10_000 });
        await page.getByRole("button", { name: /Dalje/ }).click();
        // A different report per width: the API rejects the same author repeating the same report.
        const variants: Record<number, [string, string]> = {
          390: [
            "Oštećena klupa u parku",
            "Klupa je polomljena i ima oštre ivice, opasno za djecu koja se igraju u blizini.",
          ],
          768: [
            "Ugašena ulična lampa kod škole",
            "Lampa ispred ulaza u školu ne radi već sedmicu, ujutro je potpuno mračno.",
          ],
          1440: [
            "Zatrpan slivnik nakon kiše",
            "Slivnik na uglu je pun lišća i zemlje, voda se zadržava na trotoaru.",
          ],
          1920: [
            "Grafiti na novoj autobuskoj stanici",
            "Nadstrešnica stanice je išarana sprejom, natpisi prekrivaju i red vožnje.",
          ],
        };
        const [title, description] = variants[width] ?? variants[390]!;
        await page.getByLabel("Naslov").fill(title);
        await page.getByLabel("Opis").fill(description);
        await capture("wizard-4-details");
        await page.getByRole("button", { name: /Dalje/ }).click();
        await page.waitForLoadState("networkidle");
        await capture("wizard-5-similar");
        await page.getByRole("button", { name: /Moj problem je drugačiji|Dalje/ }).click();
        await capture("wizard-6-review");
        await page.getByRole("button", { name: /Pošalji/ }).click();
        await expect(page.getByRole("status")).toBeVisible({ timeout: 15_000 });
        await capture("wizard-7-success");
      },
    },
  ],
  staff: [
    {
      // „Obavještenja na telefonu" turned on (Phase 14.6): all four kinds and the test button. PushManager is
      // stubbed as in push.spec, so nothing reaches a real push service; the flow turns pushes off again.
      id: "settings-push-on",
      flow: async (page, capture) => {
        const keys = browserKeys();
        await page.context().grantPermissions(["notifications"]);
        await page.addInitScript(stubPushManager, { endpoint: `${FAKE_PUSH_URL}/push/${randomUUID()}`, p256dh: keys.p256dh, auth: keys.auth });
        await page.goto("/postavke#obavjestenja");
        const device = page.locator("#obavjestenja").getByRole("switch", { name: /Na ovom uređaju/ });
        await device.click();
        await expect(device).toBeChecked();
        await expect(page.getByText("Obavještenja su uključena na ovom uređaju.")).toBeHidden({ timeout: 15_000 });
        await capture("settings-push-on");
        await device.click();
        await expect(device).not.toBeChecked();
      },
    },
    // The command centre (Phase 14.5); on phones also with the map opened (Leaflet loads only then).
    { id: "ws-overview", path: () => "/radni-prostor", focusCheck: true },
    {
      id: "ws-overview-map",
      flow: async (page, capture, width) => {
        await page.goto("/radni-prostor");
        if (width < 1024) await page.getByRole("button", { name: "Prikaži na mapi" }).click();
        await expect(page.locator(".leaflet-container")).toBeVisible();
        await page.waitForLoadState("networkidle");
        await capture("ws-overview-map");
      },
    },
    { id: "ws-queue-overdue", path: () => "/radni-prostor/prijave?kasni=1&sort=due" },
    { id: "ws-queue", path: () => "/radni-prostor/prijave" },
    // An institution's account on the public pages (Phase 15.1, ADR 029): the viewer bar, no citizen's controls.
    // (`/profil` belongs to citizens since 15.1 and sends staff to the workspace, so it has no shot of its own here.)
    { id: "public-view-staff", path: () => "/sarajevo" },
    { id: "initiative-detail-staff", path: (d) => `/inicijative/${d.initiative}` },
    {
      id: "ws-report-sheet",
      flow: async (page, capture) => {
        await page.goto("/radni-prostor/prijave");
        await page.locator("[data-queue-row]:visible").first().click(); // table row from lg, compact list below
        await expect(page.getByRole("dialog")).toBeVisible();
        await page.waitForLoadState("networkidle");
        await capture("ws-report-sheet");
      },
    },
    { id: "ws-reopen", path: () => "/radni-prostor/ponovno-otvaranje" },
    { id: "ws-announcements", path: () => "/radni-prostor/obavjestenja" },
    {
      id: "ws-announcement-editor",
      flow: async (page, capture) => {
        await page.goto("/radni-prostor/obavjestenja");
        const add = page.getByRole("button", { name: "Novo obavještenje" });
        await expect(add).toBeEnabled();
        await add.click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await capture("ws-announcement-editor");
      },
    },
    // Field work (Phase 14.4): the crew page (invitations sent by the guest shots below are listed), the
    // „Teren" tab of a report with a seeded open task, and of a confirmed report without one (the new-task form).
    { id: "ws-field", path: () => "/radni-prostor/radnici" },
    {
      id: "ws-field-sheet",
      flow: async (page, capture) => {
        const tasks = (await (await page.request.get("/api/v1/workspace/work-tasks?city=sarajevo")).json()).data as { report: { number: number } }[];
        await page.goto(`/radni-prostor/radnici?prijava=${tasks[0]!.report.number}`);
        await expect(page.getByRole("tab", { name: "Teren", selected: true })).toBeVisible();
        await capture("ws-field-sheet");
      },
    },
    {
      id: "ws-field-new-task",
      flow: async (page, capture) => {
        const reports = (await (await page.request.get("/api/v1/reports?city=sarajevo&status=VERIFIED&limit=50")).json()).data as { id: string; number: number }[];
        let number: number | undefined;
        for (const r of reports) {
          const field = (await (await page.request.get(`/api/v1/reports/${r.id}/work-tasks`)).json()).data as { canCreate: boolean };
          if (field.canCreate) {
            number = r.number;
            break;
          }
        }
        if (number === undefined) throw new Error("no confirmed report of the staff's institution without a field task");
        await page.goto(`/radni-prostor/prijave?prijava=${number}`);
        const sheet = page.getByRole("dialog");
        await sheet.getByRole("tab", { name: "Teren" }).click();
        await expect(sheet.getByRole("button", { name: "Daj zadatak" })).toBeVisible();
        await capture("ws-field-new-task");
      },
    },
    {
      // „Dodaj radnika" → „Napravi račun" (Phase 15.3, ADR 030): the dialog with the temporary password, shown once.
      id: "ws-field-credentials",
      flow: async (page, capture, width) => {
        await page.goto("/radni-prostor/radnici");
        await page.getByLabel("Ime i prezime radnika").fill("Vizuelni Radnik Terena");
        await page.getByLabel("E-mail adresa radnika").fill(uniqueEmail(`vizuelno.dijalog.${width}`));
        await page.getByRole("button", { name: "Napravi račun" }).click();
        await expect(page.getByRole("dialog", { name: "Račun je napravljen" })).toBeVisible();
        await capture("ws-field-credentials");
        await page.getByRole("button", { name: "Gotovo" }).click();
      },
    },
  ],
  moderator: [
    { id: "moderation", path: () => "/moderacija" },
    { id: "notifications-empty", path: () => "/aktivnosti" },
  ],
  admin: [
    { id: "admin-overview", path: () => "/admin" },
    // A Super Admin opens any city's overview (Phase 14.5): Tuzla, a city without municipalities.
    { id: "city-overview-admin", path: () => "/radni-prostor/grad?grad=tuzla" },
    { id: "admin-users", path: () => "/admin?tab=korisnici" },
    { id: "admin-institutions", path: () => "/admin?tab=institucije" },
    { id: "admin-audit", path: () => "/admin?tab=audit" },
  ],
  // A field worker with seeded open tasks (Phase 14.4): the list and one task with the completion form.
  worker: [
    { id: "worker-tasks", path: () => "/zadaci", focusCheck: true },
    // The worker's own small app (Phase 15.1, ADR 029): settings and notifications in its shell, the public view's bar.
    { id: "settings-worker", path: () => "/postavke" },
    { id: "notifications-worker", path: () => "/aktivnosti" },
    { id: "public-view-worker", path: () => "/sarajevo" },
    {
      id: "worker-task",
      flow: async (page, capture) => {
        const mine = (await (await page.request.get("/api/v1/users/me/work-tasks")).json()).data as { active: { id: string }[] };
        await page.goto(`/zadaci/${mine.active[0]!.id}`);
        await expect(page.getByRole("button", { name: "Pošalji na pregled" })).toBeVisible();
        await capture("worker-task");
      },
    },
  ],
  // City leadership (Phase 14.5, ADR 027): the city overview with its table view, and a municipal leader's.
  leader: [
    { id: "city-overview", path: () => "/radni-prostor/grad", focusCheck: true },
    { id: "city-overview-year", path: () => "/radni-prostor/grad?period=365d" },
    {
      id: "city-overview-table",
      flow: async (page, capture) => {
        await page.goto("/radni-prostor/grad?period=90d");
        await page.getByRole("button", { name: "Prikaži kao tabelu" }).click();
        await expect(page.getByRole("table").first()).toBeVisible();
        await capture("city-overview-table");
      },
    },
  ],
  municipalLeader: [{ id: "city-overview-municipality", path: () => "/radni-prostor/grad" }],
  // A municipality's staff (Phase 15.2): „Moje područje", the queue on their area, and „Uvid" on their municipality.
  municipalStaff: [
    { id: "ws-overview-area", path: () => "/radni-prostor", focusCheck: true },
    { id: "ws-queue-area", path: () => "/radni-prostor/prijave" },
    { id: "ws-insight", path: () => "/radni-prostor/grad" },
  ],
};

async function guardedContext(
  browser: Browser,
  width: number,
  extra: Parameters<Browser["newContext"]>[0] = {},
): Promise<BrowserContext> {
  const mobile = width <= 430;
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width, height: mobile ? 844 : width <= 800 ? 1024 : 900 },
    // Phone layouts come from the width alone (no UA sniffing in the app). Mobile emulation is off because its
    // full-page screenshots paint sticky bars and the skip link mid-page; headless Chrome hides scrollbars, so 390 stays 390.
    isMobile: false,
    hasTouch: mobile,
    deviceScaleFactor: 1,
    locale: "bs-BA",
    timezoneId: "Europe/Sarajevo",
    reducedMotion: "reduce",
    serviceWorkers: "block",
    ...extra,
  });
  // Same guard as the shared fixture: nothing may leave the local stack (no OSM tiles, no geocoder).
  await context.route(/^https?:\/\/(?!(?:localhost|127\.0\.0\.1)(?::\d+)?\/)/, (r) => r.abort());
  return context;
}

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('[data-slot="skeleton"]'))
    .toHaveCount(0, { timeout: 8_000 })
    .catch(() => undefined);
  // Let finite animations end (step and page entrances), so a capture never lands mid-fade.
  await page
    .waitForFunction(
      () =>
        document
          .getAnimations()
          .every(
            (a) =>
              a.playState !== "running" || a.effect?.getComputedTiming().iterations === Infinity,
          ),
      undefined,
      { timeout: 3_000 },
    )
    .catch(() => undefined);
}

async function checks(
  page: Page,
  width: number,
): Promise<Pick<Result, "overflow" | "textHits" | "smallKeyTargets" | "smallTargets">> {
  return page.evaluate(
    ({ width, i18n, raw, mobile }) => {
      // Identifiers shown on purpose (e.g. audit codes next to their label) are marked up as <code>.
      let text = document.body.innerText;
      for (const c of document.querySelectorAll("code")) text = text.replace((c as HTMLElement).innerText, "");
      const textHits = [
        ...new Set([
          ...(text.match(new RegExp(i18n, "g")) ?? []),
          ...(text.match(new RegExp(raw, "g")) ?? []),
        ]),
      ];
      const scrollWidth = document.documentElement.scrollWidth;
      // Name the culprit: the outermost element past the edge that no clipping/fixed ancestor contains.
      const culprits = () => {
        const W = document.documentElement.clientWidth;
        const clipped = (el: Element) => {
          for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
            const s = getComputedStyle(a);
            if (
              s.position === "fixed" ||
              (s.overflowX !== "visible" && a.getBoundingClientRect().right <= W + 1)
            )
              return true;
          }
          return false;
        };
        return [...document.querySelectorAll("body *")]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const p = el.parentElement?.getBoundingClientRect();
            return (
              r.width > 0 &&
              r.right > W + 1 &&
              !!p &&
              p.right <= W + 1 &&
              getComputedStyle(el).position !== "fixed" &&
              !clipped(el)
            );
          })
          .slice(0, 3)
          .map(
            (el) =>
              `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className?.toString() ?? "").slice(0, 70)} right=${Math.round(el.getBoundingClientRect().right)}`,
          );
      };
      const overflow =
        scrollWidth > width || window.innerWidth > width
          ? { scrollWidth, innerWidth: window.innerWidth, culprits: culprits() }
          : null;
      const visible = (el: Element) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
      };
      const label = (el: Element) =>
        `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}" ${Math.round(el.getBoundingClientRect().width)}×${Math.round(el.getBoundingClientRect().height)}`;
      const smallKeyTargets = mobile
        ? [...document.querySelectorAll("[data-key-action]")]
            .filter(
              (el) =>
                visible(el) &&
                (el.getBoundingClientRect().width < 44 || el.getBoundingClientRect().height < 44),
            )
            .map(label)
        : [];
      // WCAG 2.5.8 minimum (24 × 24) for controls that are not inline text links.
      const smallTargets = [
        ...document.querySelectorAll(
          "button, [role=button], [role=radio], [role=tab], a[href], input:not([type=hidden]), select, textarea",
        ),
      ]
        .filter(
          (el) =>
            visible(el) &&
            getComputedStyle(el).display !== "inline" &&
            !el.closest(".sr-only") &&
            !el.classList.contains("sr-only"),
        )
        // Proxies that are not the target: Radix's hidden native inputs and transparent file inputs under a visible control.
        .filter((el) => !el.closest("[aria-hidden=true]") && getComputedStyle(el).opacity !== "0")
        .filter(
          (el) => el.getBoundingClientRect().width < 24 || el.getBoundingClientRect().height < 24,
        )
        .map(label);
      return { overflow, textHits, smallKeyTargets, smallTargets: [...new Set(smallTargets)] };
    },
    { width, i18n: I18N_KEY.source, raw: RAW_TEXT.source, mobile: MOBILE_WIDTHS.has(width) },
  );
}

/** Tab through the page; every focused control must be visible, not hidden under a sticky or fixed bar. */
async function hiddenFocus(page: Page): Promise<string[]> {
  const hidden: string[] = [];
  for (let i = 0; i < 24; i++) {
    await page.keyboard.press("Tab");
    // Let focus styles and scroll-into-view settle (two frames) before measuring.
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    const problem = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || el.classList.contains("sr-only")) return null;
      const x = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1);
      const y = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1);
      const hit = document.elementFromPoint(x, y);
      const inView = r.bottom > 0 && r.top < innerHeight;
      if (inView && hit && (el.contains(hit) || hit.contains(el))) return null;
      return `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}" covered by ${hit ? `${hit.tagName.toLowerCase()}.${String(hit.className).slice(0, 40)}` : "nothing (off screen)"}`;
    });
    if (problem) hidden.push(problem);
  }
  return [...new Set(hidden)];
}

async function reportData(page: Page): Promise<Data> {
  const first = async (status: string) => {
    const res = await page.request.get(`/api/v1/reports?city=sarajevo&status=${status}&limit=1`);
    return ((await res.json()).data[0]?.number ?? 1) as number;
  };
  const initiatives = (await (await page.request.get("/api/v1/initiatives?city=sarajevo&limit=50")).json()).data as {
    id: string;
    endorsement: unknown;
  }[];
  return {
    submitted: await first("SUBMITTED"),
    progress: await first("IN_PROGRESS"),
    resolved: await first("RESOLVED"),
    initiative: (initiatives.find((i) => i.endorsement) ?? initiatives[0])?.id ?? "nema",
  };
}

/** The signed-in citizen's own active Sarajevo initiative, created once if they have none (organiser view). */
async function ownInitiative(page: Page): Promise<string> {
  const me = (await (await page.request.get("/api/v1/auth/session")).json()).data.user.id as string;
  const list = (await (await page.request.get("/api/v1/initiatives?city=sarajevo&limit=50")).json()).data as {
    id: string;
    organizer: { kind: string; id?: string };
  }[];
  const own = list.find((i) => i.organizer.kind === "user" && i.organizer.id === me);
  if (own) return own.id;
  const start = new Date(Date.now() + 9 * 86_400_000);
  start.setUTCHours(9, 0, 0, 0); // a plausible morning time in Sarajevo
  const { data } = await (await apiAs(page)).post<{ data: { id: string } }>("/initiatives", {
    citySlug: "sarajevo",
    category: "PUBLIC_SPACE",
    title: "Uređenje klupa i cvijeća na Trgu djece Sarajeva",
    goal: "Obojiti šest klupa i zasaditi cvijeće u žardinjere",
    description: "Tražimo komšije koji mogu pomoći jedne subote: brušenje i farbanje klupa, sadnja cvijeća. Boju i alat obezbjeđujemo.",
    addressText: "Trg djece Sarajeva",
    eventStartAt: start.toISOString(),
  });
  return data.id;
}

/** A fresh worker invitation from the institution admin (ACCOUNTS.staff), read from Mailpit: a real link for the guest's view. */
async function invitationLink(page: Page): Promise<string> {
  const browser = page.context().browser();
  if (!browser) throw new Error("no browser for the institution admin's context");
  const context = await guardedContext(browser, 1440);
  try {
    const admin = await context.newPage();
    await signInApi(admin, ACCOUNTS.staff);
    const email = uniqueEmail("vizuelno.radnik");
    await (await apiAs(admin)).post("/institutions/gradska-uprava-sarajevo/worker-invitations", { email });
    return appLink((await waitForMail(admin.request, email, /Poziv za terenskog radnika/)).text, "/pozivnica");
  } finally {
    await context.close();
  }
}

/** A worker's account the institution admin (ACCOUNTS.staff) makes (Phase 15.3): its e-mail and temporary password. */
async function madeAccount(page: Page): Promise<{ email: string; temporaryPassword: string }> {
  const browser = page.context().browser();
  if (!browser) throw new Error("no browser for the institution admin's context");
  const context = await guardedContext(browser, 1440);
  try {
    const admin = await context.newPage();
    await signInApi(admin, ACCOUNTS.staff);
    const { data } = await (await apiAs(admin)).post<{ data: { email: string; temporaryPassword: string } }>(
      "/institutions/gradska-uprava-sarajevo/worker-accounts",
      { displayName: "Vizuelni Radnik", email: uniqueEmail("vizuelno.racun") },
    );
    return data;
  } finally {
    await context.close();
  }
}

function wanted(shot: Shot): boolean {
  return ONLY.size === 0 || ONLY.has(shot.id);
}

test.describe("visual capture", () => {
  // Independent tests (one worker runs them in order): a page with defects must not skip the rest.
  test.skip(({ isMobile }) => isMobile, "builds its own contexts per width; runs once");

  for (const role of Object.keys(SHOTS) as Role[]) {
    if (!SHOTS[role].some(wanted)) continue;
    for (const width of WIDTHS) {
      test(`${role} @${width}`, async ({ browser }) => {
        test.setTimeout(420_000);
        mkdirSync(OUT, { recursive: true });
        const context = await guardedContext(browser, width);
        const page = await context.newPage();
        const consoleErrors: string[] = [];
        const failedRequests: string[] = [];
        const clientErrors: string[] = [];
        page.on("console", (m) => {
          // The browser also logs every 4xx/5xx as "Failed to load resource"; responses are tracked below.
          if (m.type() === "error" && !m.text().startsWith("Failed to load resource"))
            consoleErrors.push(m.text().slice(0, 200));
        });
        page.on("requestfailed", (r) => {
          const failure = r.failure()?.errorText ?? "";
          if (!failure.includes("ERR_ABORTED"))
            failedRequests.push(`${r.url().replace(/^https?:\/\/[^/]+/, "")} ${failure}`);
        });
        page.on("response", (r) => {
          const path = r.url().replace(/^https?:\/\/[^/]+/, "");
          if (r.status() >= 500) failedRequests.push(`${path} HTTP ${r.status()}`);
          else if (r.status() >= 400) clientErrors.push(`${path} HTTP ${r.status()}`);
        });
        if (role !== "guest") await signIn(page, ACCOUNTS[role]);
        const data = await reportData(page);
        const results: Result[] = [];

        const capture = async (id: string, focusCheck = false) => {
          await settle(page);
          const base = await checks(page, width);
          const axe = AXE_WIDTHS.has(width)
            ? (
                await new AxeBuilder({ page })
                  .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
                  .analyze()
              ).violations
                .filter((v) => v.impact === "serious" || v.impact === "critical")
                .map(
                  (v) =>
                    `${v.id}: ${v.nodes
                      .map((n) => n.target.join(" "))
                      .slice(0, 2)
                      .join(", ")}`,
                )
            : [];
          await page.screenshot({
            path: `${OUT}/${id}@${width}.png`,
            fullPage: true,
            animations: "disabled",
          });
          const focus = focusCheck && width === 390 ? await hiddenFocus(page) : [];
          results.push({
            id,
            role,
            width,
            url: page.url().replace(/^https?:\/\/[^/]+/, ""),
            ...base,
            consoleErrors: consoleErrors.splice(0),
            failedRequests: failedRequests.splice(0),
            clientErrors: clientErrors.splice(0).filter((e) => !EXPECTED_CLIENT_ERRORS[id]?.test(e)),
            axe,
            hiddenFocus: focus,
          });
        };

        for (const shot of SHOTS[role].filter(wanted)) {
          // One broken state must not cost the rest of the matrix: record it as a finding and go on.
          try {
            if (shot.flow) await shot.flow(page, (id) => capture(id), width);
            else {
              await page.goto(shot.path!(data));
              await capture(shot.id, shot.focusCheck);
            }
          } catch (error) {
            await page
              .screenshot({ path: `${OUT}/${shot.id}-error@${width}.png`, fullPage: true })
              .catch(() => undefined);
            const empty = {
              overflow: null,
              textHits: [],
              smallKeyTargets: [],
              smallTargets: [],
              consoleErrors: consoleErrors.splice(0),
              failedRequests: failedRequests.splice(0),
              clientErrors: clientErrors.splice(0),
              axe: [],
              hiddenFocus: [],
            };
            results.push({
              id: shot.id,
              role,
              width,
              url: page.url().replace(/^https?:\/\/[^/]+/, ""),
              ...empty,
              flowError: String(error).split("\n")[0]!.slice(0, 300),
            });
          }
        }
        // 320 px: overflow only (WCAG 1.4.10), on a plain viewport so overflow cannot hide behind zoom-out.
        if (width === 390) {
          const narrow = await guardedContext(browser, 320, {
            storageState: await context.storageState(),
          });
          const p320 = await narrow.newPage();
          for (const shot of SHOTS[role].filter((s) => s.path && wanted(s))) {
            await p320.goto(shot.path!(data));
            await settle(p320);
            const o = await checks(p320, 320);
            if (o.overflow)
              results.push({
                id: shot.id,
                role,
                width: 320,
                url: shot.path!(data),
                overflow: o.overflow,
                textHits: [],
                smallKeyTargets: o.smallKeyTargets,
                smallTargets: [],
                consoleErrors: [],
                failedRequests: [],
                clientErrors: [],
                axe: [],
                hiddenFocus: [],
              });
          }
          await narrow.close();
        }
        writeFileSync(`${OUT}/report-${role}-${width}.json`, JSON.stringify(results, null, 2));
        await context.close();

        const defects = results.flatMap((r) =>
          [
            r.overflow && `${r.id}@${r.width}: horizontal overflow ${r.overflow.scrollWidth}px`,
            ...r.textHits.map((h) => `${r.id}@${r.width}: raw text "${h}"`),
            ...r.smallKeyTargets.map((t) => `${r.id}@${r.width}: key target under 44 px: ${t}`),
            ...r.consoleErrors.map((e) => `${r.id}@${r.width}: console error: ${e}`),
            ...r.failedRequests.map((e) => `${r.id}@${r.width}: failed request: ${e}`),
            ...r.clientErrors.map((e) => `${r.id}@${r.width}: client error: ${e}`),
            r.flowError && `${r.id}@${r.width}: could not complete: ${r.flowError}`,
            ...r.axe.map((a) => `${r.id}@${r.width}: axe ${a}`),
            ...r.hiddenFocus.map((f) => `${r.id}@${r.width}: focus hidden: ${f}`),
          ].filter(Boolean),
        );
        expect(defects, defects.join("\n")).toEqual([]);
      });
    }
  }

  test("offline shell @390", async ({ browser }) => {
    test.skip(ONLY.size > 0, "VISUAL_PAGES limits the run to the listed pages");
    const context = await guardedContext(browser, 390, { serviceWorkers: "allow" });
    const page = await context.newPage();
    await page.goto("/sarajevo");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);
    await settle(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("status").filter({ hasText: "Nema internet veze" })).toBeVisible();
    mkdirSync(OUT, { recursive: true });
    await page.screenshot({
      path: `${OUT}/offline@390.png`,
      fullPage: true,
      animations: "disabled",
    });
    await context.close();
  });
});
