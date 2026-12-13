// Dashboards end to end (Phase 14.5, docs/TESTING.md §6.2): the staff command centre's figures equal the API's
// and lead to the matching queue (T-DASH-E2E-01); on a phone the map waits behind a toggle and Leaflet loads
// only once it is opened (T-DASH-E2E-02); city leadership opens the read-only city overview, whose figures
// equal the API's for the whole city and for a municipality, and a municipal leader opens on their own
// municipality (T-DASH-E2E-03); the staff pages stay closed to leadership, and staff open the overview as their
// „Uvid" tab (T-DASH-E2E-04, Phase 15.2). A municipality's staff see their area in the command centre, the queue
// opens on it, and „Uvid" opens on their municipality (T-AREA-E2E-01).
import type { LeadershipOverview, WorkspaceOverview } from "@mojgrad/shared";
import type { Locator, Page } from "@playwright/test";
import { apiAs } from "./support/api.ts";
import { ACCOUNTS, expect, signIn, test } from "./support/test.ts";

/** A command-centre figure: the <dd> after its <dt>. */
const stat = (scope: Locator, label: string) => scope.locator("dt", { hasText: label }).locator("xpath=following-sibling::dd");
/** A city-overview figure: a labelled group whose second paragraph is the value. */
const figure = (page: Page, label: string) => page.getByRole("group", { name: label, exact: true }).locator("p").nth(1);
const n = (v: number) => new Intl.NumberFormat("bs-BA").format(v);

test.describe("staff command centre", () => {
  test("T-DASH-E2E-01 its figures equal the API and its links open the matching queue", async ({ page, isMobile }) => {
    test.skip(isMobile, "covered once, on desktop");
    await signIn(page, ACCOUNTS.staff, "/radni-prostor");
    const { data: o } = await (await apiAs(page)).get<{ data: WorkspaceOverview }>("/workspace/overview?city=sarajevo");
    const mine = page.getByRole("region", { name: /^Prijave (moje institucije|mojih institucija)$/ });
    await expect(stat(mine, "Otvoreno")).toHaveText(n(o.mine.open));
    await expect(stat(mine, "Kasni")).toHaveText(n(o.mine.overdue));
    expect(o.mine.byStatus.length).toBeGreaterThan(0);

    // A status chip opens the queue filtered to the institution and that status, with the chip's count.
    const chip = o.mine.byStatus[0]!;
    await mine.getByRole("listitem").first().getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`dodjela=my_institution.*status=${chip.status}|status=${chip.status}.*dodjela=my_institution`));
    await expect(page.getByText(new RegExp(`ukupno ${chip.count}$`))).toBeVisible();

    // The overdue tile opens the queue with „Samo kasne" on; its total is the city's overdue figure.
    await page.goto("/radni-prostor");
    await page.getByRole("link", { name: /^Kasni\s*\d/ }).click();
    await expect(page).toHaveURL(/kasni=1/);
    await expect(page.getByRole("button", { name: "Samo kasne" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(new RegExp(`ukupno ${o.overdue}$`))).toBeVisible();
  });

  test("T-DASH-E2E-02 on a phone the map waits behind a toggle that keeps focus", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the phone layout; desktop shows the map at once");
    await signIn(page, ACCOUNTS.staff, "/radni-prostor");
    const toggle = page.getByRole("button", { name: "Prikaži na mapi" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(".leaflet-container")).toHaveCount(0);
    await toggle.click();
    const hide = page.getByRole("button", { name: "Sakrij mapu" });
    await expect(hide).toHaveAttribute("aria-expanded", "true");
    await expect(hide).toBeFocused();
    await expect(page.locator(".leaflet-container")).toBeVisible();
    await hide.click();
    await expect(page.locator(".leaflet-container")).toHaveCount(0);
  });
});

test.describe("city leadership", () => {
  test.skip(({ isMobile }) => isMobile, "covered once, on desktop");

  test("T-DASH-E2E-03 the city overview equals the API, for the city and for a municipality", async ({ page }) => {
    // The workspace entry leads leadership straight to the overview.
    await signIn(page, ACCOUNTS.leader, "/radni-prostor");
    await expect(page).toHaveURL(/\/radni-prostor\/grad/);
    await expect(page.getByRole("heading", { level: 1, name: "Pregled grada" })).toBeVisible();
    const api = await apiAs(page);
    const city = (await api.get<{ data: LeadershipOverview }>("/leadership/cities/sarajevo/overview")).data;
    expect(city.unit).toBeNull();
    await expect(figure(page, "Otvoreno")).toHaveText(n(city.kpis.open));
    await expect(figure(page, "Kasni")).toHaveText(n(city.kpis.overdue));
    await expect(figure(page, "Čeka dodjelu")).toHaveText(n(city.kpis.unassigned));
    await expect(figure(page, "Prijavljeno")).toHaveText(n(city.kpis.created));
    // Every institution of the city is listed, by name.
    await expect(page.getByRole("table").getByRole("rowheader")).toHaveText(city.institutions.map((i) => i.name));

    // One municipality: the URL keeps it and the figures follow.
    const centar = city.units.find((u) => u.name === "Centar")!;
    await page.getByLabel("Općina").selectOption({ label: "Centar" });
    await expect(page).toHaveURL(new RegExp(`opcina=${centar.id}`));
    const unit = (await api.get<{ data: LeadershipOverview }>(`/leadership/cities/sarajevo/overview?unit=${centar.id}`)).data;
    await expect(figure(page, "Otvoreno")).toHaveText(n(unit.kpis.open));
    await expect(figure(page, "Prijavljeno")).toHaveText(n(unit.kpis.created));

    // A municipal leader opens on their municipality and can still look at the whole city.
    await page.context().clearCookies();
    await signIn(page, ACCOUNTS.municipalLeader, "/radni-prostor/grad");
    await expect(page.getByLabel("Općina")).toHaveValue(centar.id);
    await page.getByLabel("Općina").selectOption({ label: "Cijeli grad" });
    await expect(page).toHaveURL(/opcina=sve/);
    await expect(figure(page, "Otvoreno")).toHaveText(n(city.kpis.open));
  });

  test("T-DASH-E2E-04 leadership has no staff pages; staff open the overview as „Uvid“", async ({ page }) => {
    await signIn(page, ACCOUNTS.leader, "/radni-prostor/prijave");
    await expect(page).toHaveURL(/\/radni-prostor\/grad/);
    await expect(page.getByRole("navigation", { name: "Radni prostor" })).toHaveCount(0);

    // A city-wide institution's staff open it on the whole city, read-only.
    await page.context().clearCookies();
    await signIn(page, ACCOUNTS.staff, "/radni-prostor/grad");
    await expect(page.getByRole("heading", { level: 1, name: "Uvid" })).toBeVisible();
    await expect(page.getByLabel("Općina")).toHaveValue("sve");
  });
});

test.describe("a municipality's area (Phase 15.2)", () => {
  test.skip(({ isMobile }) => isMobile, "covered once, on desktop");

  test("T-AREA-E2E-01 „Moje područje“ equals the API, the queue opens on the area, and „Uvid“ on the municipality", async ({ page }) => {
    await signIn(page, ACCOUNTS.municipalStaff, "/radni-prostor");
    const api = await apiAs(page);
    const { data: o } = await api.get<{ data: WorkspaceOverview }>("/workspace/overview?city=sarajevo");
    const area = o.area!;
    expect(area.units.map((u) => u.name)).toEqual(["Centar"]);
    const card = page.getByRole("region", { name: "Moje područje" });
    // The figures are the card's first list; the per-status chips (RESOLVED among them) follow in the second.
    const figureLink = (label: string, value: number) => card.getByRole("list").first().getByRole("link", { name: new RegExp(`^${label}\\s*${n(value)}$`) });
    await expect(figureLink("Otvoreno", area.open)).toBeVisible();
    await expect(figureLink("Riješeno", area.resolved)).toBeVisible();

    // The total opens the queue on the area with every status, closed ones included.
    await figureLink("Ukupno", area.total).click();
    await expect(page).toHaveURL(/podrucje=moje/);
    await expect(page.getByLabel("Područje")).toHaveValue("moje");
    await expect(page.getByLabel("Status")).toHaveValue("sve");
    await expect(page.getByText(new RegExp(`ukupno ${area.total}$`))).toBeVisible();

    // The queue opens on the area by default; „Cijeli grad" widens it to the city's open reports.
    await page.goto("/radni-prostor/prijave");
    await expect(page.getByLabel("Područje")).toHaveValue("moje");
    await expect(page.getByText(new RegExp(`ukupno ${area.open}$`))).toBeVisible();
    const city = await api.get<{ meta: { total: number } }>("/workspace/reports?city=sarajevo");
    await page.getByLabel("Područje").selectOption({ label: "Cijeli grad" });
    await expect(page).toHaveURL(/podrucje=grad/);
    await expect(page.getByText(new RegExp(`ukupno ${city.meta.total}$`))).toBeVisible();

    // „Uvid": the city overview, on the municipality.
    await page.getByRole("navigation", { name: "Radni prostor" }).getByRole("link", { name: "Uvid" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Uvid" })).toBeVisible();
    await expect(page.getByLabel("Općina")).toHaveValue(area.units[0]!.id);
  });
});
