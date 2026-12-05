// Reads the e-mails the e2e API sends through the local Mailpit (docker compose: SMTP :1025, HTTP API :8025).
// Every test uses its own recipient address, so messages from the dev stack or earlier runs never match.
import { expect, type APIRequestContext } from "@playwright/test";

export const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://localhost:8025";

interface MailpitSummary {
  ID: string;
  Subject: string;
}

/** A recipient no other test uses (`.test` is a reserved TLD: nothing is ever delivered). */
export const uniqueEmail = (prefix: string) => `${prefix}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@mojgrad.test`;

/** Waits for the newest e-mail to `to` (whose subject matches, if given) and returns its plain-text body. */
export async function waitForMail(request: APIRequestContext, to: string, subject?: RegExp): Promise<{ subject: string; text: string }> {
  let found: MailpitSummary | undefined;
  await expect
    .poll(
      async () => {
        const res = await request.get(`${MAILPIT_URL}/api/v1/search`, { params: { query: `to:"${to}"` } }).catch(() => null);
        if (!res?.ok()) return false;
        const { messages } = (await res.json()) as { messages: MailpitSummary[] };
        found = messages.find((m) => !subject || subject.test(m.Subject));
        return !!found;
      },
      { message: `an e-mail to ${to} in Mailpit at ${MAILPIT_URL} (start it with "docker compose up -d")`, timeout: 15_000 },
    )
    .toBe(true);
  const message = (await (await request.get(`${MAILPIT_URL}/api/v1/message/${found!.ID}`)).json()) as { Subject: string; Text: string };
  return { subject: message.Subject, text: message.Text };
}

/** The app link (path + query) for `path` in an e-mail body, so the test opens it on the e2e preview. */
export function appLink(text: string, path: string): string {
  const url = (text.match(/https?:\/\/[^\s"'<>]+/g) ?? []).map((u) => new URL(u)).find((u) => u.pathname === path);
  if (!url) throw new Error(`no ${path} link in the e-mail`);
  return `${url.pathname}${url.search}`;
}
