// Mail delivery behind an interface: SMTP (Mailpit in development), in-memory (tests), or none.
import nodemailer from "nodemailer";
import type { AppConfig } from "../../config/env.ts";
import type { Logger } from "../logging/logger.ts";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
  /** Fire-and-forget: never blocks or fails the request; failures are logged. */
  sendLater(message: MailMessage): void;
  /** Only populated by the memory driver (tests). */
  readonly outbox: MailMessage[];
}

export function createMailer(config: AppConfig, logger: Logger): Mailer {
  const outbox: MailMessage[] = [];
  let send: (m: MailMessage) => Promise<void>;

  if (config.MAIL_DRIVER === "smtp") {
    const transport = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE,
      ...(config.SMTP_USER ? { auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD ?? "" } } : {}),
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 10_000,
      ...(config.isProduction ? { requireTLS: true } : {}),
    });
    send = async (m) => {
      await transport.sendMail({ from: config.MAIL_FROM, to: m.to, subject: m.subject, text: m.text, html: m.html });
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
    sendLater(message) {
      send(message).catch((err: unknown) =>
        logger.error({ err, integration: "smtp", outcome: "failed" }, "e-mail delivery failed"),
      );
    },
  };
}
