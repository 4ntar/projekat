// Brevo HTTPS driver against a local fake of Brevo's API (no third-party network in tests).
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "../../config/env.ts";
import { createLogger } from "../logging/logger.ts";
import { createMailer, parseMailbox } from "./mailer.ts";

const API_KEY = "xkeysib-test-only";
interface Seen {
  method: string;
  url: string;
  headers: IncomingMessage["headers"];
  body: unknown;
}
let seen: Seen[] = [];
let reply: { status: number; body: unknown } = { status: 201, body: { messageId: "<test@smtp-relay.mailin.fr>" } };
let server: Server;
let baseUrl = "";

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => (raw += chunk.toString("utf8")));
    req.on("end", () => {
      seen.push({ method: req.method ?? "", url: req.url ?? "", headers: req.headers, body: raw ? JSON.parse(raw) : null });
      res.writeHead(reply.status, { "content-type": "application/json" }).end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v3`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
beforeEach(() => {
  seen = [];
  reply = { status: 201, body: { messageId: "<test@smtp-relay.mailin.fr>" } };
});

function brevoMailer(extra: Record<string, string> = {}) {
  const config = loadConfig({
    NODE_ENV: "test",
    APP_ORIGIN: "http://localhost:5173",
    DATABASE_URL: "postgresql://unused@localhost/unused",
    LOG_LEVEL: "silent",
    MAIL_DRIVER: "brevo",
    BREVO_API_KEY: API_KEY,
    BREVO_API_URL: baseUrl,
    MAIL_FROM: '"MojGrad.ba" <prijave@example.org>',
    ...extra,
  });
  return createMailer(config, createLogger(config));
}

const message = { to: "amra@example.org", subject: "Potvrdi e-mail", text: "Zdravo", html: "<p>Zdravo</p>" };

describe("Brevo mail driver (docs/ARCHITECTURE.md §11.4)", () => {
  it("T-MAIL-02 sends one transactional e-mail through the HTTPS API with the verified sender", async () => {
    await brevoMailer().send(message);
    expect(seen).toHaveLength(1);
    const [call] = seen;
    expect(call).toMatchObject({ method: "POST", url: "/v3/smtp/email" });
    expect(call!.headers["api-key"]).toBe(API_KEY);
    expect(call!.headers["content-type"]).toBe("application/json");
    expect(call!.body).toEqual({
      sender: { name: "MojGrad.ba", email: "prijave@example.org" },
      to: [{ email: "amra@example.org" }],
      subject: "Potvrdi e-mail",
      htmlContent: "<p>Zdravo</p>",
      textContent: "Zdravo",
    });
  });

  it("T-MAIL-02 checks the key at startup with the account endpoint, without sending mail", async () => {
    reply = { status: 200, body: { email: "owner@example.org" } };
    await expect(brevoMailer().verify()).resolves.toEqual({ ok: true });
    expect(seen.map((s) => `${s.method} ${s.url}`)).toEqual(["GET /v3/account"]);
  });

  it("T-MAIL-03 reports Brevo's refusal (code and message, never the key)", async () => {
    reply = {
      status: 401,
      body: { code: "unauthorized", message: "We have detected you are using an unrecognised IP address 203.0.113.7." },
    };
    const mailer = brevoMailer();
    const verified = await mailer.verify();
    expect(verified).toEqual({ ok: false, reason: "401 unauthorized We have detected you are using an unrecognised IP address 203.0.113.7." });
    const failure = await mailer.send(message).catch((err: unknown) => err as Error);
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain("401 unauthorized");
    expect((failure as Error).message).not.toContain(API_KEY);
  });

  it("T-MAIL-03 refuses to start without a key, or with a plain-http API in production", () => {
    expect(() => brevoMailer({ BREVO_API_KEY: "" })).toThrow(/BREVO_API_KEY is required/);
    expect(() =>
      loadConfig({
        NODE_ENV: "production",
        APP_ORIGIN: "https://mojgrad.example.org",
        COOKIE_SECURE: "true",
        DATABASE_URL: "postgresql://unused@localhost/unused",
        MAIL_DRIVER: "brevo",
        BREVO_API_KEY: API_KEY,
        BREVO_API_URL: "http://127.0.0.1:1/v3",
      }),
    ).toThrow(/BREVO_API_URL must be https/);
  });

  it("parses MAIL_FROM into Brevo's sender object", () => {
    expect(parseMailbox("MojGrad.ba <no-reply@mojgrad.local>")).toEqual({ name: "MojGrad.ba", email: "no-reply@mojgrad.local" });
    expect(parseMailbox('"Moj Grad" <a@b.ba>')).toEqual({ name: "Moj Grad", email: "a@b.ba" });
    expect(parseMailbox("<a@b.ba>")).toEqual({ email: "a@b.ba" });
    expect(parseMailbox(" a@b.ba ")).toEqual({ email: "a@b.ba" });
    expect(() => parseMailbox("MojGrad.ba")).toThrow(/not an e-mail address/);
  });
});
