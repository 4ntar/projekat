// Web Push in real Chrome against a production build (Phase 14.6, ADR 028, docs/TESTING.md §6.2).
// A real subscription would reach Google's push service, so the page's PushManager is stubbed: it hands out an
// endpoint on the local fake push service (e2e/support/fake-push.mjs) with keys this test holds, so the test
// can decrypt what the API sent. The service worker's own handlers run for real.
import { randomUUID } from "node:crypto";
import { browserKeys, decryptPushMessage } from "../apps/api/test/helpers/push.ts";
import { FAKE_PUSH_URL } from "./support/env.ts";
import { stubPushManager } from "./support/push-stub.ts";
import { ACCOUNTS, expect, signIn, test } from "./support/test.ts";

test.describe("Web Push", () => {
  test.skip(({ isMobile }) => isMobile, "runs once, on the desktop project");

  test("T-PUSH-E2E-01 settings turn pushes on for this browser; the test push reaches its push service encrypted for it", async ({ page, context, request }) => {
    const keys = browserKeys();
    const path = `/push/${randomUUID()}`;
    await context.grantPermissions(["notifications"]);
    await page.addInitScript(stubPushManager, { endpoint: `${FAKE_PUSH_URL}${path}`, p256dh: keys.p256dh, auth: keys.auth });
    await signIn(page, ACCOUNTS.citizen, "/postavke");

    const section = page.locator("#obavjestenja");
    await expect(section.getByRole("heading", { name: "Obavještenja na telefonu" })).toBeVisible();
    const device = section.getByRole("switch", { name: /Na ovom uređaju/ });
    await expect(device).not.toBeChecked();
    // A citizen without a membership is not offered field work; this stack has air quality (the fake WAQI).
    await expect(section.getByRole("switch")).toHaveCount(4);
    await expect(section.getByRole("switch", { name: /Terenski rad/ })).toHaveCount(0);
    await expect(section.getByRole("switch", { name: /^Prijave/ })).toBeChecked();
    await expect(section.getByRole("switch", { name: /Oglasna ploča/ })).not.toBeChecked();

    await device.click();
    await expect(device).toBeChecked();
    await expect(page.getByText("Obavještenja su uključena na ovom uređaju.")).toBeVisible();
    await expect(section.getByText("Obavještenja sada stižu na 1 uređaj.", { exact: false })).toBeVisible();

    await section.getByRole("button", { name: "Pošalji probno obavještenje" }).click();
    await expect(page.getByText("Probno obavještenje je poslano.", { exact: false })).toBeVisible();
    const received: { headers: Record<string, string>; body: string }[] = await (await request.get(`${FAKE_PUSH_URL}/received?path=${encodeURIComponent(path)}`)).json();
    expect(received).toHaveLength(1);
    expect(received[0]!.headers).toMatchObject({ "content-encoding": "aes128gcm", ttl: "86400", urgency: "high" });
    expect(received[0]!.headers.authorization).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
    const message = JSON.parse(decryptPushMessage(Buffer.from(received[0]!.body, "base64"), keys).toString());
    expect(message).toEqual({ title: "Probno obavještenje", body: "Obavještenja na ovom uređaju rade.", path: "/postavke#obavjestenja", tag: "probno" });

    // A kind is saved for all devices and survives a reload, like this browser's subscription.
    await section.getByRole("switch", { name: /Oglasna ploča/ }).click();
    await page.reload();
    await expect(device).toBeChecked();
    await expect(section.getByRole("switch", { name: /Oglasna ploča/ })).toBeChecked();

    await device.click();
    await expect(device).not.toBeChecked();
    await expect(page.getByText("Obavještenja su isključena na ovom uređaju.")).toBeVisible();
    await expect(section.getByText("Još nijedan ne prima obavještenja.", { exact: false })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("mg.e2e.push"))).toBeNull();
  });

  test("T-PUSH-E2E-02 the service worker shows a pushed message and a click opens its page, never another site", async ({ page, context }) => {
    await context.grantPermissions(["notifications"]);
    await page.goto("/sarajevo");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));

    // Dispatches the event in the worker and waits for what its handler passed to waitUntil.
    const push = (message: unknown) =>
      worker.evaluate(async (data) => {
        const scope = self as unknown as { registration: ServiceWorkerRegistration; dispatchEvent(e: Event): boolean };
        const PushEventCtor = (globalThis as unknown as { PushEvent: new (type: string, init: { data: string }) => Event }).PushEvent;
        const pending: Promise<unknown>[] = [];
        const event = new PushEventCtor("push", { data });
        Object.defineProperty(event, "waitUntil", { value: (p: Promise<unknown>) => pending.push(p) });
        scope.dispatchEvent(event);
        await Promise.all(pending);
        const shown = await scope.registration.getNotifications();
        return shown.map((n) => ({ title: n.title, body: n.body, tag: n.tag, icon: n.icon, lang: n.lang, data: n.data as unknown }));
      }, JSON.stringify(message));
    const click = (tag: string) =>
      worker.evaluate(async (wanted) => {
        const scope = self as unknown as { registration: ServiceWorkerRegistration; dispatchEvent(e: Event): boolean };
        const NotificationEventCtor = (globalThis as unknown as { NotificationEvent: new (type: string, init: { notification: Notification }) => Event })
          .NotificationEvent;
        const [notification] = await scope.registration.getNotifications({ tag: wanted });
        if (!notification) throw new Error(`no notification tagged ${wanted}`);
        const pending: Promise<unknown>[] = [];
        const event = new NotificationEventCtor("notificationclick", { notification });
        Object.defineProperty(event, "waitUntil", { value: (p: Promise<unknown>) => pending.push(p) });
        scope.dispatchEvent(event);
        await Promise.all(pending);
      }, tag);

    const shown = await push({ title: "Novo obavještenje: Gradska uprava", body: "Bez vode u Ulici Zmaja od Bosne", path: "/sarajevo/oglasna-ploca", tag: "obavjestenje-e2e" });
    expect(shown).toContainEqual({
      title: "Novo obavještenje: Gradska uprava",
      body: "Bez vode u Ulici Zmaja od Bosne",
      tag: "obavjestenje-e2e",
      icon: expect.stringMatching(/\/pwa-192x192\.png$/),
      lang: "bs",
      data: { path: "/sarajevo/oglasna-ploca" },
    });
    await click("obavjestenje-e2e");
    await expect(page).toHaveURL(/\/sarajevo\/oglasna-ploca$/);

    // A path to another site is never opened: the click goes to the home page instead.
    const offSite = await push({ title: "Provjera", body: "", path: "//example.org/zamka", tag: "van-stranice" });
    expect(offSite.find((n) => n.tag === "van-stranice")?.data).toEqual({ path: "/" });
    await click("van-stranice");
    await expect(page).toHaveURL(/:\d+\/$/);
  });
});
