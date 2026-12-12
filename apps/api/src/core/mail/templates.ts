// Transactional e-mails in Bosnian (docs/IMPLEMENTATION_PLAN.md 14.1). Built for Gmail first:
// - a table layout with inline styles only: Gmail drops some <style> rules, never shows SVG, never runs scripts;
// - the logo travels inside the message as an inline image (cid:), so it shows without a public site, and the
//   wordmark next to it is text;
// - no web fonts and no text in images; a message stays far below the 102 kB at which Gmail clips.
// Every interpolation is escaped (docs/SECURITY.md §15).
import { BRAND_LOGO_PNG_BASE64 } from "./brand-logo.ts";
import type { InlineImage, MailMessage } from "./mailer.ts";

/** The `cid:` of the logo every e-mail carries. */
export const LOGO_CID = "logo@mojgrad.ba";
const LOGO: InlineImage = {
  cid: LOGO_CID,
  filename: "mojgrad.png",
  contentType: "image/png",
  content: Buffer.from(BRAND_LOGO_PNG_BASE64, "base64"),
};

/** Every city on the platform keeps its local time in this zone (City.timezone). */
const TIME_ZONE = "Europe/Sarajevo";

// The design tokens (apps/web/src/styles/index.css) as hex, because e-mail has no CSS variables.
const C = {
  canvas: "#f3f4f9",
  card: "#ffffff",
  line: "#e2e6ed", // Ink 200
  ink900: "#182232",
  ink700: "#424e60",
  ink600: "#596475", // small text: 5.5:1 on the canvas
  brand600: "#8848da", // the button: 5.27:1 with white text
  brand700: "#6f33b7", // links
  brand50: "#f8f5ff",
  brand200: "#e0d2ff",
  iris500: "#6881f4", // the accent bar where gradients are not shown
} as const;
const GRADIENT = "linear-gradient(120deg,#a163f7 0%,#6881f4 60%,#01b9d2 100%)";
const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
const DEFAULT_FOOTER = "Ovu poruku si dobio/la jer je tvoja e-mail adresa korištena na MojGrad.ba. Ako to nisi bio/la ti, slobodno je zanemari.";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Intl converts to the city's time zone; the words come from these tables, because Intl has no Bosnian
// genitive (after „do") and the web app spells the months the same way (apps/web/src/lib/format.ts).
const MONTHS = ["januar", "februar", "mart", "april", "maj", "juni", "juli", "august", "septembar", "oktobar", "novembar", "decembar"];
const MONTHS_GENITIVE = ["januara", "februara", "marta", "aprila", "maja", "juna", "jula", "augusta", "septembra", "oktobra", "novembra", "decembra"];
/** Indexed by Date#getUTCDay (0 = Sunday). */
const WEEKDAYS_GENITIVE = ["nedjelje", "ponedjeljka", "utorka", "srijede", "četvrtka", "petka", "subote"];
const LOCAL_PARTS = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: TIME_ZONE,
});

function localParts(date: Date) {
  const p = Object.fromEntries(LOCAL_PARTS.formatToParts(date).map((x) => [x.type, x.value]));
  const year = Number(p.year);
  const month = Number(p.month);
  const day = Number(p.day);
  return { year, month, day, time: `${p.hour}:${p.minute}`, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
}

/** „11. decembar 2026. u 14:35" in the city's time zone, as the web app writes it. */
export function formatDateTime(date: Date): string {
  const t = localParts(date);
  return `${t.day}. ${MONTHS[t.month - 1]} ${t.year}. u ${t.time}`;
}

/** The words after „do": „petka, 12. decembra 2026. u 14:35", in the city's time zone. */
export function formatUntil(date: Date): string {
  const t = localParts(date);
  return `${WEEKDAYS_GENITIVE[t.weekday]}, ${t.day}. ${MONTHS_GENITIVE[t.month - 1]} ${t.year}. u ${t.time}`;
}

interface Link {
  label: string;
  url: string;
}

interface EmailContent {
  to: string;
  subject: string;
  /** The preview line inboxes show after the subject; hidden in the message itself. */
  preheader: string;
  title: string;
  greeting?: string;
  paragraphs: string[];
  action?: Link;
  /** A highlighted fact under the button, e.g. until when the link works; `text` is its plain-text line. */
  fact?: { label: string; value: string; text: string };
  /** A smaller link under the button, e.g. to reset a forgotten password. */
  secondary?: Link & { lead: string };
  /** Small print at the end of the card. */
  note?: string;
  /** Why the person got this message; the default suits messages they can ignore. */
  footer?: string;
  /** The site, for the footer link: APP_ORIGIN. */
  appOrigin: string;
}

function renderHtml(e: EmailContent): string {
  const text = (s: string) => escapeHtml(s);
  const link = (l: Link, style: string) => `<a href="${text(l.url)}" target="_blank" style="${style}">${text(l.label)}</a>`;
  // A date wraps before „u 14:35" or after the month, never leaving „u" or „12." at the end of a line.
  const keepTogether = (s: string) => text(s).replace(/ (u|\d{1,2}\.) /g, " $1&nbsp;");
  const paragraph = (s: string, extra = "") =>
    `<p style="margin:0 0 16px;${FONT}font-size:16px;line-height:24px;color:${C.ink700};${extra}">${text(s)}</p>`;
  const rows: string[] = [
    // The accent bar: the brand gradient, or plain Iris where gradients are not shown.
    `<tr><td style="height:6px;line-height:6px;font-size:0;background-color:${C.iris500};background-image:${GRADIENT};border-radius:15px 15px 0 0;">&nbsp;</td></tr>`,
    `<tr><td style="padding:32px 32px 8px;">` +
      `<h1 style="margin:0 0 16px;${FONT}font-size:24px;line-height:30px;font-weight:800;color:${C.ink900};">${text(e.title)}</h1>` +
      (e.greeting ? paragraph(e.greeting, `color:${C.ink900};font-weight:600;`) : "") +
      e.paragraphs.map((s) => paragraph(s)).join("") +
      `</td></tr>`,
  ];
  if (e.action) {
    rows.push(
      `<tr><td style="padding:8px 32px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>` +
        `<td bgcolor="${C.brand600}" style="border-radius:12px;background-color:${C.brand600};">` +
        link(e.action, `display:inline-block;padding:14px 28px;${FONT}font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;`) +
        `</td></tr></table></td></tr>`,
    );
  }
  if (e.fact) {
    rows.push(
      `<tr><td style="padding:20px 32px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>` +
        `<td style="background-color:${C.brand50};border:1px solid ${C.brand200};border-radius:12px;padding:14px 18px;">` +
        `<p style="margin:0;${FONT}font-size:13px;line-height:18px;color:${C.ink600};">${text(e.fact.label)}</p>` +
        `<p style="margin:4px 0 0;${FONT}font-size:18px;line-height:24px;font-weight:700;color:${C.ink900};">${keepTogether(e.fact.value)}</p>` +
        `</td></tr></table></td></tr>`,
    );
  }
  if (e.secondary) {
    rows.push(
      `<tr><td style="padding:16px 32px 0;${FONT}font-size:14px;line-height:21px;color:${C.ink700};">${text(e.secondary.lead)} ` +
        link(e.secondary, `color:${C.brand700};font-weight:600;text-decoration:underline;`) +
        `</td></tr>`,
    );
  }
  if (e.action) {
    rows.push(
      `<tr><td style="padding:20px 32px 0;${FONT}font-size:13px;line-height:20px;color:${C.ink600};">` +
        `<p style="margin:0 0 4px;">Ako dugme ne radi, kopiraj ovaj link u preglednik:</p>` +
        `<p style="margin:0;word-break:break-all;">${link({ label: e.action.url, url: e.action.url }, `color:${C.brand700};text-decoration:underline;`)}</p>` +
        `</td></tr>`,
    );
  }
  if (e.note) rows.push(`<tr><td style="padding:20px 32px 0;${FONT}font-size:13px;line-height:20px;color:${C.ink600};">${text(e.note)}</td></tr>`);
  rows.push(`<tr><td style="height:32px;line-height:32px;font-size:0;">&nbsp;</td></tr>`);

  return (
    `<!doctype html><html lang="bs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">` +
    `<title>${text(e.subject)}</title></head>` +
    `<body style="margin:0;padding:0;background-color:${C.canvas};-webkit-text-size-adjust:100%;">` +
    `<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${C.canvas};">${text(e.preheader)}</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${C.canvas};"><tr><td align="center" style="padding:32px 16px;">` +
    `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">` +
    // Header: the logo tile and the wordmark as text.
    `<tr><td style="padding:0 4px 20px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>` +
    `<td style="padding-right:12px;vertical-align:middle;"><img src="cid:${LOGO_CID}" width="44" height="44" alt="" style="display:block;width:44px;height:44px;border:0;outline:none;text-decoration:none;"></td>` +
    `<td style="vertical-align:middle;${FONT}font-size:22px;line-height:28px;font-weight:800;letter-spacing:-0.5px;color:${C.ink900};">mojgrad<span style="color:${C.brand600};">.ba</span></td>` +
    `</tr></table></td></tr>` +
    // The card.
    `<tr><td style="background-color:${C.card};border:1px solid ${C.line};border-radius:16px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("")}</table></td></tr>` +
    // Footer.
    `<tr><td style="padding:24px 8px 0;${FONT}font-size:13px;line-height:20px;color:${C.ink600};">` +
    `<p style="margin:0 0 8px;">${text(e.footer ?? DEFAULT_FOOTER)}</p>` +
    `<p style="margin:0;">${link({ label: "MojGrad.ba", url: e.appOrigin }, `color:${C.brand700};text-decoration:underline;`)} · prijavi problem u svom gradu i prati kako se rješava.</p>` +
    `</td></tr></table></td></tr></table></body></html>`
  );
}

function renderText(e: EmailContent): string {
  const blocks = [
    e.title,
    ...(e.greeting ? [e.greeting] : []),
    ...e.paragraphs,
    ...(e.action ? [`${e.action.label}: ${e.action.url}`] : []),
    ...(e.fact ? [e.fact.text] : []),
    ...(e.secondary ? [`${e.secondary.lead} ${e.secondary.label}: ${e.secondary.url}`] : []),
    ...(e.note ? [e.note] : []),
    `—\n${e.footer ?? DEFAULT_FOOTER}\nMojGrad.ba: ${e.appOrigin}`,
  ];
  return blocks.join("\n\n");
}

function untilFact(expiresAt: Date): NonNullable<EmailContent["fact"]> {
  const value = formatUntil(expiresAt);
  return { label: "Link vrijedi do", value, text: `Link vrijedi do ${value}.` };
}

function compose(e: EmailContent): MailMessage {
  return { to: e.to, subject: e.subject, text: renderText(e), html: renderHtml(e), inlineImages: [LOGO] };
}

export function verificationEmail(a: { to: string; name: string; url: string; expiresAt: Date; appOrigin: string }): MailMessage {
  return compose({
    to: a.to,
    appOrigin: a.appOrigin,
    subject: "Potvrdi e-mail adresu za MojGrad.ba",
    preheader: "Jedan klik i možeš prijavljivati probleme, podržavati prijave i komentarisati.",
    title: "Potvrdi e-mail adresu",
    greeting: `Zdravo ${a.name},`,
    paragraphs: ["hvala što si se pridružio/la. Potvrdi svoju e-mail adresu da bi mogao/la prijavljivati probleme, podržavati prijave i komentarisati."],
    action: { label: "Potvrdi e-mail adresu", url: a.url },
    fact: untilFact(a.expiresAt),
    note: "Ako link istekne, otvori MojGrad.ba i zatraži novi link za potvrdu.",
  });
}

/** An institution admin's invitation for a field worker (Phase 14.4). The link works once, until it expires. */
export function workerInvitationEmail(a: { to: string; institutionName: string; inviterName: string; url: string; expiresAt: Date; appOrigin: string }): MailMessage {
  return compose({
    to: a.to,
    appOrigin: a.appOrigin,
    subject: `Poziv za terenskog radnika: ${a.institutionName}`,
    preheader: "Prihvati poziv i zadaci s terena stižu ti na telefon.",
    title: "Poziv za terenskog radnika",
    paragraphs: [
      `${a.inviterName} te poziva da na MojGrad.ba budeš terenski radnik institucije ${a.institutionName}.`,
      "Kao terenski radnik dobijaš zadatke s prijava građana i šalješ fotografije završenog posla. Službenici institucije ih pregledaju prije nego što prijava postane riješena.",
    ],
    action: { label: "Pogledaj poziv", url: a.url },
    fact: untilFact(a.expiresAt),
    note: "Poziv prihvataš nalogom s ovom e-mail adresom. Ako nalog još nemaš, napravi ga s ovom adresom pa otvori link ponovo. Ako ne očekuješ ovaj poziv, zanemari poruku.",
  });
}

export function accountExistsEmail(a: { to: string; loginUrl: string; resetUrl: string; appOrigin: string }): MailMessage {
  return compose({
    to: a.to,
    appOrigin: a.appOrigin,
    subject: "Već imaš nalog na MojGrad.ba",
    preheader: "Neko je pokušao napraviti novi nalog s tvojom e-mail adresom.",
    title: "Već imaš nalog",
    paragraphs: ["Neko je pokušao napraviti novi nalog s ovom e-mail adresom, ali nalog već postoji.", "Ako si to bio/la ti, samo se prijavi."],
    action: { label: "Prijavi se", url: a.loginUrl },
    secondary: { lead: "Zaboravio/la si lozinku?", label: "Postavi novu lozinku", url: a.resetUrl },
  });
}

export function passwordResetEmail(a: { to: string; name: string; url: string; expiresAt: Date; appOrigin: string }): MailMessage {
  return compose({
    to: a.to,
    appOrigin: a.appOrigin,
    subject: "Postavi novu lozinku za MojGrad.ba",
    preheader: "Link za novu lozinku vrijedi 30 minuta.",
    title: "Postavi novu lozinku",
    greeting: `Zdravo ${a.name},`,
    paragraphs: ["zatražena je nova lozinka za tvoj nalog. Link se može iskoristiti samo jednom."],
    action: { label: "Postavi novu lozinku", url: a.url },
    fact: untilFact(a.expiresAt),
    note: "Ako nisi tražio/la novu lozinku, zanemari ovu poruku: tvoja lozinka ostaje ista.",
  });
}

export function passwordChangedEmail(a: { to: string; name: string; changedAt: Date; resetUrl: string; appOrigin: string }): MailMessage {
  return compose({
    to: a.to,
    appOrigin: a.appOrigin,
    subject: "Lozinka je promijenjena",
    preheader: "Lozinka za tvoj MojGrad.ba nalog je upravo promijenjena.",
    title: "Lozinka je promijenjena",
    greeting: `Zdravo ${a.name},`,
    paragraphs: ["lozinka za tvoj MojGrad.ba nalog je upravo promijenjena i odjavljen/a si sa ostalih uređaja."],
    fact: { label: "Promijenjeno", value: formatDateTime(a.changedAt), text: `Promijenjeno: ${formatDateTime(a.changedAt)}` },
    secondary: { lead: "Nisi to bio/la ti?", label: "Odmah postavi novu lozinku", url: a.resetUrl },
    footer: "Ovu poruku šaljemo nakon svake promjene lozinke, radi sigurnosti tvog naloga.",
  });
}
