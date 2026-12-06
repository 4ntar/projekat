// Citizen initiatives and volunteering (Phase 12.1, docs/TESTING.md §6.2). Guests see demo-labelled
// initiatives with the active/past switch and the kind filter in the URL; a citizen starts one through the
// form (photo included); another citizen supports it and signs up (pressed toggles that persist, rollback
// when the request fails); the organiser sees who signed up, posts an important update that reaches
// supporters and completes the initiative; city staff endorse it and the organiser is notified.
// Desktop profile: the phone renders the same components in one column (layout: visual-capture.spec).
// Each test that creates an initiative uses its own organiser (the API allows five new initiatives a day per person).
import type { Page } from "@playwright/test";
import { apiAs, asUser, runToken, signInApi, testPhoto } from "./support/api.ts";
import { ACCOUNTS, expect, test } from "./support/test.ts";

test.skip(({ isMobile }) => isMobile, "covered once, on desktop (the phone uses the same components)");

const FORM_ORGANIZER = "igor.babic@demo.mojgrad.local";
const ORGANIZER = "dzenana.ljubovic@demo.mojgrad.local";
const UPDATES_ORGANIZER = "asja.muratovic@demo.mojgrad.local";
const SUPPORTER = "lejla.spahic@demo.mojgrad.local";
const SECOND_SUPPORTER = "merima.hadziahmetovic@demo.mojgrad.local";
const DAY = 86_400_000;

/** Literal text inside a pattern (titles carry a run token in parentheses). */
const literal = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

/** YYYY-MM-DD in the city's time zone, `days` from now (for <input type="datetime-local">). */
const localDate = (days: number) => new Date(Date.now() + days * DAY).toLocaleDateString("sv-SE", { timeZone: "Europe/Sarajevo" });

interface CreatedInitiative {
  id: string;
  title: string;
}

/** Creates an initiative in Sarajevo as the page's (verified) user. A start time makes it SCHEDULED. */
async function createInitiative(page: Page, title: string, startInDays?: number): Promise<CreatedInitiative> {
  const api = await apiAs(page);
  const full = `${title} (${runToken()})`;
  const { data } = await api.post<{ data: { id: string } }>("/initiatives", {
    citySlug: "sarajevo",
    category: "CLEANUP",
    title: full,
    goal: "Očistiti park i odvojiti otpad za reciklažu",
    description: "Okupljamo komšije da zajedno očistimo park i trotoare oko njega. Rukavice i vreće dijelimo na licu mjesta.",
    addressText: "Ulaz u park kod škole",
    eventStartAt: startInDays ? new Date(Date.now() + startInDays * DAY).toISOString() : null,
  });
  return { id: data.id, title: full };
}

const displayNameOf = async (page: Page): Promise<string> =>
  ((await (await page.request.get("/api/v1/auth/session")).json()) as { data: { user: { displayName: string } } }).data.user.displayName;

test("T-INIT-E2E-01 guests see labelled demo initiatives, switch to past ones and filter by kind in the URL", async ({ page }) => {
  await page.goto("/sarajevo/inicijative");
  await expect(page.getByRole("heading", { level: 1, name: "Inicijative u Sarajevu" })).toBeVisible();
  const cards = page.getByRole("main").getByRole("link").filter({ has: page.getByRole("heading", { level: 3 }) });
  await expect(cards.first()).toBeVisible();
  await expect(cards.first()).toContainText("Demo");
  await expect(page.getByRole("link", { name: "Prijavi se da pokreneš inicijativu" })).toHaveAttribute("href", /\/prijavi-se\?next=/);

  await page.getByRole("radio", { name: "Završene" }).click();
  await expect(page).toHaveURL(/prikaz=zavrsene/);
  await expect(cards.first()).toContainText(/Završena|Otkazana/);

  await page.getByRole("radio", { name: "Aktivne" }).click();
  await page.getByLabel("Vrsta inicijative").selectOption({ label: "Čišćenje" });
  await expect(page).toHaveURL(/vrsta=CLEANUP/);
  await expect(cards.first()).toContainText("Čišćenje");
  await page.reload();
  await expect(page.getByLabel("Vrsta inicijative")).toHaveValue("CLEANUP");

  // The detail: counts, the simulated endorsement, and a sign-in path instead of the toggles.
  await cards.filter({ hasText: "Službeno podržava" }).first().click();
  await expect(page).toHaveURL(/\/inicijative\/[0-9a-f-]{36}$/);
  await expect(page.getByText(/osob[ae]? podržava/).first()).toBeVisible();
  await expect(page.getByText("Simulacija")).toBeVisible();
  await expect(page.getByText("Prijavi se da podržiš inicijativu ili da učestvuješ.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Podržavam" })).toHaveCount(0);
});

test("T-INIT-E2E-02 a citizen starts an initiative through the form, photo included", async ({ page }) => {
  await signInApi(page, FORM_ORGANIZER);
  await page.goto("/sarajevo/inicijative");
  await page.getByRole("link", { name: "Pokreni inicijativu" }).click();
  await expect(page).toHaveURL(/\/sarajevo\/inicijative\/nova$/);

  // Nothing is sent before the required fields are filled in.
  await page.getByRole("button", { name: "Objavi inicijativu" }).click();
  await expect(page.getByText("Odaberi vrstu inicijative.")).toBeVisible();

  const title = `Čišćenje obale Miljacke kod Skenderije (${runToken()})`;
  const date = localDate(7);
  await page.locator("label:has(input[name=category])").filter({ hasText: "Čišćenje" }).click();
  await expect(page.getByRole("radio", { name: "Čišćenje" })).toBeChecked();
  await page.getByLabel("Naslov").fill(title);
  await page.getByLabel("Cilj").fill("Očistiti obalu od Skenderije do Vrbanje mosta");
  await page.getByLabel("Opis").fill("Skupljamo plastiku i granje s obale. Vreće i rukavice donosimo, ponesi vodu i dobru volju.");
  await page.getByLabel("Početak").fill(`${date}T10:00`);
  await page.getByLabel("Kraj").fill(`${date}T13:00`);
  await page.getByLabel("Mjesto okupljanja").fill("Ispred Doma mladih na Skenderiji");
  await page.locator('input[type="file"]').setInputFiles({ name: "akcija.jpg", mimeType: "image/jpeg", buffer: await testPhoto(80, 140, 90) });
  await expect(page.getByRole("button", { name: "Ukloni fotografiju 1" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Objavi inicijativu" }).click();

  await expect(page).toHaveURL(/\/inicijative\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByText("Zakazana").first()).toBeVisible();
  await expect(page.getByText("Ispred Doma mladih na Skenderiji")).toBeVisible();
  await expect(page.getByRole("main").getByRole("img").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Upravljanje" })).toBeVisible();
  await expect(page.getByText("Ti organizuješ ovu inicijativu.")).toBeVisible();

  await page.goto("/sarajevo/inicijative");
  await expect(page.getByRole("link", { name: literal(title) })).toBeVisible();
});

test("T-INIT-E2E-03 support and sign-up are pressed toggles that persist; only the organiser sees who signed up", async ({ page, browser }) => {
  const organizer = await asUser(browser, ORGANIZER);
  const initiative = await createInitiative(organizer.page, "Uređenje dječijeg igrališta na Ciglanama", 10);
  await signInApi(page, SUPPORTER);
  await page.goto(`/inicijative/${initiative.id}`);
  const support = page.getByRole("button", { name: "Podržavam" });
  const join = page.getByRole("button", { name: "Učestvujem" });
  await expect(support).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("0 osoba podržava", { exact: true })).toBeVisible();

  await support.click();
  await expect(support).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("1 osoba podržava", { exact: true })).toBeVisible();
  await join.click();
  await expect(join).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("1 učesnik", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Podržavam" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Učestvujem" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: /^Učesnici/ })).toHaveCount(0);

  // The organiser sees the display name, never the e-mail address.
  const name = await displayNameOf(page);
  await organizer.page.goto(`/inicijative/${initiative.id}`);
  await expect(organizer.page.getByRole("heading", { name: "Učesnici (1)" })).toBeVisible();
  await expect(organizer.page.getByText(name, { exact: true })).toBeVisible();
  await expect(organizer.page.getByText(SUPPORTER)).toHaveCount(0);

  await page.getByRole("button", { name: "Učestvujem" }).click();
  await expect(page.getByRole("button", { name: "Učestvujem" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("0 učesnika", { exact: true })).toBeVisible();
  await organizer.page.reload();
  await expect(organizer.page.getByRole("heading", { name: "Učesnici (0)" })).toBeVisible();
  await organizer.context.close();
});

test("T-INIT-E2E-04 a support that fails to save rolls back and says so", async ({ page }) => {
  await signInApi(page, SECOND_SUPPORTER);
  const me = ((await (await page.request.get("/api/v1/auth/session")).json()) as { data: { user: { id: string } } }).data.user.id;
  const { data } = (await (await page.request.get("/api/v1/initiatives?city=sarajevo&limit=50")).json()) as {
    data: { id: string; organizer: { kind: string; id?: string }; viewer: { supported: boolean } | null }[];
  };
  const target = data.find((i) => !i.viewer?.supported && !(i.organizer.kind === "user" && i.organizer.id === me));
  if (!target) throw new Error("no active Sarajevo initiative this citizen can support");

  await page.goto(`/inicijative/${target.id}`);
  const support = page.getByRole("button", { name: "Podržavam" });
  const count = page.getByText(/^\d+ osob[ae]? podržava(ju)?$/);
  const before = await count.textContent();
  await page.route("**/api/v1/initiatives/*/support", (route) => route.abort());
  await support.click();
  await expect(page.getByText("Promjena nije sačuvana. Pokušaj ponovo.")).toBeVisible();
  await expect(support).toHaveAttribute("aria-pressed", "false");
  await expect(count).toHaveText(before ?? "");
});

test("T-INIT-E2E-05 an important update reaches supporters, city staff endorse, and completing it closes support", async ({ page, browser }) => {
  await signInApi(page, UPDATES_ORGANIZER);
  const initiative = await createInitiative(page, "Sadnja lipa u Ulici Zmaja od Bosne", 12);
  const supporter = await asUser(browser, SUPPORTER);
  await (await apiAs(supporter.page)).put(`/initiatives/${initiative.id}/support`);

  await page.goto(`/inicijative/${initiative.id}`);
  await page.getByLabel("Nova objava").fill("Okupljanje je u 9:30 kod fontane. Ponesite rukavice i vodu.");
  await page.getByRole("checkbox", { name: "Važna objava: obavijesti podržavaoce i učesnike" }).check();
  await page.getByRole("button", { name: "Objavi", exact: true }).click();
  const updates = page.locator("#novosti");
  await expect(updates.getByText("Okupljanje je u 9:30 kod fontane.", { exact: false })).toBeVisible();
  await expect(updates.getByText("Važno", { exact: true })).toBeVisible();

  // The supporter is told and lands on the updates.
  await supporter.page.goto("/aktivnosti");
  await supporter.page.getByRole("button", { name: literal(`Važna objava organizatora: ${initiative.title}`) }).click();
  await expect(supporter.page).toHaveURL(new RegExp(`/inicijative/${initiative.id}#novosti$`));

  // City staff endorse it in the name of their institution.
  const staff = await asUser(browser, ACCOUNTS.staff);
  await staff.page.goto(`/inicijative/${initiative.id}`);
  const institution = ((await staff.page.locator("#endorse-institution option:checked").textContent()) ?? "").trim();
  expect(institution).not.toBe("");
  await staff.page.getByRole("button", { name: "Službeno podrži" }).click();
  await expect(staff.page.getByText(`Službeno podržava: ${institution}`)).toBeVisible();
  await expect(staff.page.getByRole("button", { name: "Povuci službenu podršku" })).toBeVisible();
  // Their only institution already endorses it, so endorsing again is not offered.
  await expect(staff.page.getByRole("button", { name: "Službeno podrži", exact: true })).toHaveCount(0);
  await staff.context.close();

  await page.goto("/aktivnosti");
  await expect(page.getByRole("button", { name: literal(`${institution} službeno podržava inicijativu „${initiative.title}“`) })).toBeVisible();

  // Completing it closes support for everyone and ends the organiser's tools.
  await page.goto(`/inicijative/${initiative.id}`);
  await expect(page.getByText(`Službeno podržava: ${institution}`)).toBeVisible();
  await page.getByRole("button", { name: "Označi kao završenu" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Označi kao završenu" }).click();
  await expect(page.getByText("Završena").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Upravljanje" })).toHaveCount(0);

  await supporter.page.reload();
  await expect(supporter.page.getByText("Inicijativa je završena ili otkazana, pa se podrška više ne prikuplja.")).toBeVisible();
  await expect(supporter.page.getByRole("button", { name: "Podržavam" })).toHaveCount(0);
  await supporter.page.goto("/aktivnosti");
  await expect(supporter.page.getByRole("button", { name: literal(`Inicijativa „${initiative.title}“ je sada: Završena`) })).toBeVisible();
  await supporter.context.close();
});
