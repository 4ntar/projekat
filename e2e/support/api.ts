// Test setup through the API, acting as the page's signed-in user exactly like the app does
// (session cookie + the CSRF token from /auth/session). Used to arrange state quickly; the behaviour
// under test is always driven through the UI.
import { randomUUID } from "node:crypto";
import type { APIResponse, Browser, BrowserContext, BrowserContextOptions, Page } from "@playwright/test";
import sharp from "sharp";
import { DEMO_PASSWORD } from "../../apps/api/prisma/seed/data/people.ts";
import { BASE_URL } from "./env.ts";

/** The API refuses unsafe requests without the app's Origin (docs/SECURITY.md §4); a browser sends it, Playwright's request context does not. */
const ORIGIN = { origin: BASE_URL };

type Body = Record<string, unknown>;

async function parse<T>(res: APIResponse, what: string): Promise<T> {
  if (!res.ok()) throw new Error(`${what} → ${res.status()} ${await res.text()}`);
  return (res.status() === 204 ? undefined : await res.json()) as T;
}

/** /api/v1 as the page's user. `raw` returns the response, for asserting refusals (403, 409). */
export async function apiAs(page: Page) {
  const session = await parse<{ data: { csrfToken?: string } }>(await page.request.get("/api/v1/auth/session"), "GET /auth/session");
  const headers: Record<string, string> = { ...ORIGIN, ...(session.data.csrfToken ? { "X-CSRF-Token": session.data.csrfToken } : {}) };
  const raw = (method: string, path: string, data?: Body) => page.request.fetch(`/api/v1${path}`, { method, headers, ...(data === undefined ? {} : { data }) });
  const send = async <T>(method: string, path: string, data?: Body) => parse<T>(await raw(method, path, data), `${method} ${path}`);
  return {
    raw,
    get: <T>(path: string) => send<T>("GET", path),
    post: <T>(path: string, data?: Body) => send<T>("POST", path, data),
    put: <T>(path: string, data?: Body) => send<T>("PUT", path, data),
    patch: <T>(path: string, data?: Body) => send<T>("PATCH", path, data),
    async upload(kind: "EVIDENCE" | "PROGRESS" | "RESOLUTION"): Promise<string> {
      const res = await page.request.post(`/api/v1/uploads/images?kind=${kind}`, {
        headers,
        multipart: { file: { name: "photo.jpg", mimeType: "image/jpeg", buffer: await testPhoto() } },
      });
      return (await parse<{ data: { imageId: string } }>(res, "POST /uploads/images")).data.imageId;
    },
  };
}

/** A small generated JPEG (no downloaded photos in tests). */
export const testPhoto = (r = 96, g = 120, b = 150) =>
  sharp({ create: { width: 800, height: 600, channels: 3, background: { r, g, b } } })
    .jpeg({ quality: 80 })
    .toBuffer();

/** Signs the page in through the API (faster than the form when sign-in is not under test). */
export async function signInApi(page: Page, email: string, password = DEMO_PASSWORD): Promise<void> {
  const res = await page.request.post("/api/v1/auth/login", { headers: ORIGIN, data: { email, password, remember: false } });
  await parse(res, `POST /auth/login (${email})`);
}

export interface CreatedReport {
  id: string;
  number: number;
  title: string;
}

/** A point inside Sarajevo (the city bbox, shifted from its south-west corner) so reports are accepted. */
export async function pointIn(page: Page, city = "sarajevo", fx = 0.5, fy = 0.5): Promise<{ lat: number; lng: number }> {
  const { data } = await parse<{ data: { bbox: { minLat: number; minLng: number; maxLat: number; maxLng: number }; center: { lat: number; lng: number } } }>(
    await page.request.get(`/api/v1/cities/${city}`),
    `GET /cities/${city}`,
  );
  if (fx === 0.5 && fy === 0.5) return data.center;
  return { lat: data.bbox.minLat + (data.bbox.maxLat - data.bbox.minLat) * fy, lng: data.bbox.minLng + (data.bbox.maxLng - data.bbox.minLng) * fx };
}

/** Creates a report as the page's (verified) user. Titles carry a run token: the API refuses exact repeats. */
export async function createReport(
  page: Page,
  input: { category: string; title: string; description: string; city?: string; at?: { lat: number; lng: number }; withPhoto?: boolean },
): Promise<CreatedReport> {
  const api = await apiAs(page);
  const city = input.city ?? "sarajevo";
  const { data: categories } = await api.get<{ data: { id: string; slug: string }[] }>("/categories");
  const categoryId = categories.find((c) => c.slug === input.category)?.id;
  if (!categoryId) throw new Error(`unknown category ${input.category}`);
  const at = input.at ?? (await pointIn(page, city));
  const imageIds = input.withPhoto ? [await api.upload("EVIDENCE")] : [];
  const title = `${input.title} (${runToken()})`;
  const { data } = await api.post<{ data: { id: string; number: number } }>("/reports", {
    clientSubmissionId: randomUUID(),
    citySlug: city,
    categoryId,
    title,
    description: input.description,
    latitude: at.lat,
    longitude: at.lng,
    imageIds,
  });
  return { id: data.id, number: data.number, title };
}

/** Moves a report along the lifecycle as a staff member (each step guarded by expectedStatus, as in the UI). */
export async function advance(page: Page, report: { id: string }, steps: { to: string; reason?: string; evidence?: boolean }[]): Promise<void> {
  const api = await apiAs(page);
  for (const step of steps) {
    const { data } = await api.get<{ data: { status: string } }>(`/reports/${report.id}`);
    const evidenceImageIds = step.evidence ? [await api.upload("RESOLUTION")] : [];
    await api.patch(`/reports/${report.id}/status`, { expectedStatus: data.status, toStatus: step.to, ...(step.reason ? { reason: step.reason } : {}), evidenceImageIds });
  }
}

let token: string | undefined;
/** Short, per-run token for unique titles. */
export const runToken = () => (token ??= Date.now().toString(36).slice(-5));

/** Another signed-in user in the same test: own cookie jar, same guard against leaving the local stack. */
export async function asUser(browser: Browser, email: string, options: BrowserContextOptions = {}): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ baseURL: BASE_URL, locale: "bs-BA", timezoneId: "Europe/Sarajevo", serviceWorkers: "block", ...options });
  await context.route(/^https?:\/\/(?!(?:localhost|127\.0\.0\.1)(?::\d+)?\/)/, (r) => r.abort());
  const page = await context.newPage();
  await signInApi(page, email);
  return { context, page };
}
