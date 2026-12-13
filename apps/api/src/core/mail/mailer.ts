// Mail delivery behind an interface: SMTP (Mailpit in development), in-memory (tests), or none.
import nodemailer from "nodemailer";
import type { AppConfig } from "../../config/env.ts";
import type { Logger } from "../logging/logger.ts";

/** An image the HTML shows through `cid:` (the logo), so it needs no public address. */
export interface InlineImage {
  cid: string;
  filename: string;
  contentType: string;
  content: Buffer;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  inlineImages?: InlineImage[];
}

/** nodemailer's message: inline images become attachments with a Content-ID, shown in place by Gmail and Mailpit. */
export function toNodemailerMessage(m: MailMessage, from: string) {
  return {
    from,
    to: m.to,
    subject: m.subject,
    text: m.text,
    html: m.html,
    attachments: (m.inlineImages ?? []).map((i) => ({
      filename: i.filename,
      content: i.content,
      contentType: i.contentType,
      cid: i.cid,
      contentDisposition: "inline" as const,
    })),
  };
}

/** The Brevo HTTPS driver sends no inline images: drop their <img> tags so no broken image shows. */
export const withoutInlineImages = (html: string) => html.replace(/<img\b[^>]*\bsrc="cid:[^"]*"[^>]*>/g, "");

export interface Mailer {
  send(message: MailMessage): Promise<void>;
  /** Fire-and-forget: never blocks or fails the request; failures are logged. */
  sendLater(message: MailMessage): void;
  /** Only populated by the memory driver (tests). */
  readonly outbox: MailMessage[];
  /** SMTP and Brevo: one authenticated call at startup, so a wrong host, key or blocked address shows in the log. */
  verify(): Promise<{ ok: true } | { ok: false; reason: string }>;
}

export function createMailer(config: AppConfig, logger: Logger): Mailer {
  const outbox: MailMessage[] = [];
  let send: (m: MailMessage) => Promise<void>;
  let verify: Mailer["verify"] = async () => ({ ok: true });

  if (config.MAIL_DRIVER === "smtp") {
    const transport = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE,
      ...(config.SMTP_USER ? { auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD ?? "" } } : {}),
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 10_000,
      // TLS in production, and wherever a login is sent (Gmail, Brevo): a password never travels in plain text.
      // Mailpit on localhost needs no login, so it stays plain.
      ...(config.isProduction || config.SMTP_USER ? { requireTLS: true } : {}),
    });
    send = async (m) => {
      await transport.sendMail(toNodemailerMessage(m, config.MAIL_FROM));
    };
    verify = async () => {
      try {
        await transport.verify();
        return { ok: true };
      } catch (err) {
        // Only the error class and SMTP code: the message can echo the login.
        const e = err as { code?: string; responseCode?: number };
        return { ok: false, reason: [e.code, e.responseCode].filter(Boolean).join(" ") || "unknown" };
      }
    };
  } else if (config.MAIL_DRIVER === "brevo") {
    // Brevo's transactional API over HTTPS (port 443), for hosts that block outbound SMTP ports
    // (Render's free plan blocks 25, 465 and 587). No SDK: one POST with the platform's fetch.
    const base = config.BREVO_API_URL.replace(/\/+$/, "");
    const sender = parseMailbox(config.MAIL_FROM);
    const headers = { "api-key": config.BREVO_API_KEY ?? "", accept: "application/json", "content-type": "application/json" };
    send = async (m) => {
      const res = await fetch(`${base}/smtp/email`, {
        method: "POST",
        headers,
        body: JSON.stringify({ sender, to: [{ email: m.to }], subject: m.subject, htmlContent: withoutInlineImages(m.html), textContent: m.text }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Brevo API answered ${await describeBrevoError(res)}`);
    };
    verify = async () => {
      try {
        // Account details: proves the key (and the server's IP, if Brevo restricts IPs) without sending mail.
        const res = await fetch(`${base}/account`, { headers, signal: AbortSignal.timeout(5_000) });
        return res.ok ? { ok: true } : { ok: false, reason: await describeBrevoError(res) };
      } catch (err) {
        return { ok: false, reason: err instanceof Error ? err.name : "unknown" };
      }
    };
  } else if (config.MAIL_DRIVER === "memory") {
    send = async (m) => {
      outbox.push(m);
    };
  } else {
    send = async () => undefined;
  }

  return {
    outbox,
    send,
    verify,
    sendLater(message) {
      send(message).catch((err: unknown) =>
        logger.error({ err, integration: config.MAIL_DRIVER, outcome: "failed" }, "e-mail delivery failed"),
      );
    },
  };
}

/** "MojGrad.ba <no-reply@example.org>" → { name, email }; a bare address gives { email }. */
export function parseMailbox(value: string): { name?: string; email: string } {
  const match = /^\s*(?:"?([^"<]*?)"?\s*)?<([^<>\s]+@[^<>\s]+)>\s*$/.exec(value);
  if (match) return match[1] ? { name: match[1].trim(), email: match[2]! } : { email: match[2]! };
  const bare = value.trim();
  if (/^[^<>\s"]+@[^<>\s"]+$/.test(bare)) return { email: bare };
  throw new Error(`MAIL_FROM is not an e-mail address: ${value}`);
}

/** Status plus Brevo's machine code and a short message (it names the blocked IP; never the key). */
async function describeBrevoError(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as { code?: unknown; message?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code : "";
  const message = typeof body?.message === "string" ? body.message.slice(0, 200) : "";
  return [res.status, code, message].filter(Boolean).join(" ");
}
