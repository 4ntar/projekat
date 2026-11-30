// HTTP helpers for integration tests: browser-like clients (same-origin Origin header, own client
// IP so per-IP rate limits never leak between tests) and parsers for cookies, mail links and
// Problem Details. Apps that use `browser()` must be created with TRUST_PROXY=1.
import request, { type Agent, type Response } from "supertest";
import { expect } from "vitest";
import type { MailMessage } from "../../src/core/mail/mailer.ts";

export const APP_ORIGIN = "http://localhost:5173";
export const API = "/api/v1";

type App = Parameters<typeof request>[0];

let ipSeq = 0;
/** A fresh address from the 198.18.0.0/15 benchmarking range. */
export function nextIp(): string {
  ipSeq += 1;
  return `198.18.${Math.floor(ipSeq / 250)}.${(ipSeq % 250) + 1}`;
}

/** A cookie-keeping client that behaves like the SPA in a browser. */
export function browser(app: App, options: { ip?: string; userAgent?: string } = {}): Agent {
  const agent = request.agent(app).set("Origin", APP_ORIGIN).set("X-Forwarded-For", options.ip ?? nextIp());
  if (options.userAgent) agent.set("User-Agent", options.userAgent);
  return agent;
}

export interface SignedIn {
  csrfToken: string;
  /** `name=value`, for replaying the session cookie on a plain request. */
  cookie: string;
  res: Response;
}

/** Signs the agent in through POST /auth/login and returns the session's CSRF token. */
export async function signIn(
  agent: Agent,
  credentials: { email: string; password: string },
  options: { remember?: boolean; cookieName?: string } = {},
): Promise<SignedIn> {
  const res = await agent
    .post(`${API}/auth/login`)
    .send({ email: credentials.email, password: credentials.password, ...(options.remember === undefined ? {} : { remember: options.remember }) });
  if (res.status !== 200) throw new Error(`sign-in failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { csrfToken: res.body.data.csrfToken as string, cookie: cookiePair(res, options.cookieName ?? "mg_session"), res };
}

function setCookieLines(res: Response): string[] {
  const raw: unknown = res.headers["set-cookie"];
  if (Array.isArray(raw)) return raw.map(String);
  return typeof raw === "string" ? [raw] : [];
}

/** The Set-Cookie line for `name`, if the response set (or cleared) that cookie. */
export function setCookieLine(res: Response, name: string): string | undefined {
  return setCookieLines(res).find((line) => line.startsWith(`${name}=`));
}

/** `name=value` of a cookie the response set. */
export function cookiePair(res: Response, name: string): string {
  const line = setCookieLine(res, name);
  if (!line) throw new Error(`response did not set the ${name} cookie`);
  return line.split(";")[0]!;
}

/** Attributes of a Set-Cookie line, keyed by lower-cased name ("httponly" → ""). */
export function cookieAttributes(line: string): Map<string, string> {
  const [, ...attributes] = line.split(";").map((part) => part.trim());
  return new Map(
    attributes.map((attribute): [string, string] => {
      const eq = attribute.indexOf("=");
      return eq === -1 ? [attribute.toLowerCase(), ""] : [attribute.slice(0, eq).toLowerCase(), attribute.slice(eq + 1)];
    }),
  );
}

/** True when the Set-Cookie line deletes the cookie (empty value, expiry in 1970). */
export const isClearingCookie = (line: string | undefined): boolean =>
  !!line && /^[^=]+=;/.test(line) && /Expires=Thu, 01 Jan 1970/i.test(line);

export const mailsTo = (outbox: readonly MailMessage[], to: string): MailMessage[] => outbox.filter((m) => m.to === to);

/** The token from the newest e-mail to `to` that links to `path` (e.g. "/nova-lozinka"). */
export function tokenFromMail(outbox: readonly MailMessage[], to: string, path: string): string {
  const pattern = new RegExp(`${escapeRegExp(APP_ORIGIN + path)}\\?token=([A-Za-z0-9_-]+)`);
  const mail = mailsTo(outbox, to).findLast((m) => pattern.test(m.text));
  const token = mail ? pattern.exec(mail.text)?.[1] : undefined;
  if (!token) throw new Error(`no ${path} link e-mailed to ${to}`);
  return token;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Asserts an RFC 9457 Problem Details response with the given status and machine code. */
export function expectProblem(res: Response, status: number, code: string): void {
  expect({ status: res.status, code: res.body?.code }).toEqual({ status, code });
  expect(res.headers["content-type"]).toContain("application/problem+json");
  expect(res.body).toMatchObject({ status, code, type: expect.stringMatching(/^https:\/\/mojgrad\.ba\/problems\//) });
}

/** Problem body without the per-request id, for comparing two responses. */
export const withoutRequestId = (body: Record<string, unknown>): Record<string, unknown> => {
  const { requestId: _requestId, ...rest } = body;
  return rest;
};
