// Transactional e-mails in Bosnian. Every interpolation is escaped (docs/SECURITY.md §15).
import type { MailMessage } from "./mailer.ts";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(title: string, paragraphs: string[], action?: { label: string; url: string }): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.55">${escapeHtml(p)}</p>`).join("");
  const button = action
    ? `<p style="margin:22px 0"><a href="${escapeHtml(action.url)}" style="background:#176b53;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block">${escapeHtml(action.label)}</a></p>
       <p style="margin:0 0 14px;font-size:13px;color:#5b6b65">Ako dugme ne radi, kopiraj ovaj link u preglednik:<br>${escapeHtml(action.url)}</p>`
    : "";
  return `<!doctype html><html lang="bs"><body style="margin:0;background:#f6f8f7;font-family:Inter,Segoe UI,Arial,sans-serif;color:#172521">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px">
    <p style="font-weight:800;font-size:18px;color:#103f35;margin:0 0 24px">mojgrad<span style="color:#176b53">.ba</span></p>
    <div style="background:#ffffff;border:1px solid #e3e9e6;border-radius:12px;padding:28px">
      <h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(title)}</h1>${body}${button}
    </div>
    <p style="font-size:12px;color:#5b6b65;margin:20px 4px 0">Ovu poruku si dobio/la jer je tvoja e-mail adresa korištena na MojGrad.ba. Ako to nisi bio/la ti, slobodno je zanemari.</p>
  </div></body></html>`;
}

const text = (paragraphs: string[], url?: string) => [...paragraphs, ...(url ? ["", url] : [])].join("\n\n");

export function verificationEmail(to: string, name: string, url: string): MailMessage {
  const p = [`Zdravo ${name},`, "potvrdi svoju e-mail adresu da bi mogao/la prijavljivati probleme, glasati i komentarisati. Link vrijedi 24 sata."];
  return { to, subject: "Potvrdi e-mail adresu za MojGrad.ba", text: text(p, url), html: layout("Potvrdi e-mail adresu", p, { label: "Potvrdi e-mail", url }) };
}

export function accountExistsEmail(to: string, loginUrl: string, resetUrl: string): MailMessage {
  const p = [
    "Neko je pokušao napraviti novi nalog s ovom e-mail adresom, ali nalog već postoji.",
    "Ako si to bio/la ti, prijavi se. Ako si zaboravio/la lozinku, možeš je resetovati.",
  ];
  return {
    to,
    subject: "Već imaš nalog na MojGrad.ba",
    text: text([...p, `Prijava: ${loginUrl}`, `Nova lozinka: ${resetUrl}`]),
    html: layout("Već imaš nalog", p, { label: "Prijavi se", url: loginUrl }),
  };
}

export function passwordResetEmail(to: string, name: string, url: string): MailMessage {
  const p = [`Zdravo ${name},`, "zatražena je nova lozinka za tvoj nalog. Link vrijedi 30 minuta i može se iskoristiti samo jednom."];
  return { to, subject: "Postavi novu lozinku za MojGrad.ba", text: text(p, url), html: layout("Postavi novu lozinku", p, { label: "Postavi novu lozinku", url }) };
}

export function passwordChangedEmail(to: string, name: string): MailMessage {
  const p = [
    `Zdravo ${name},`,
    "lozinka za tvoj MojGrad.ba nalog je upravo promijenjena i odjavljen/a si sa ostalih uređaja.",
    "Ako to nisi bio/la ti, odmah resetuj lozinku i javi nam se.",
  ];
  return { to, subject: "Lozinka je promijenjena", text: text(p), html: layout("Lozinka je promijenjena", p) };
}
