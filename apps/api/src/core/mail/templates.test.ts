// The designed e-mails (docs/IMPLEMENTATION_PLAN.md 14.1): escaping, local time, Gmail-safe markup, the inline logo.
import { describe, expect, it } from "vitest";
import { toNodemailerMessage, withoutInlineImages, type MailMessage } from "./mailer.ts";
import {
  LOGO_CID,
  accountExistsEmail,
  formatDateTime,
  formatUntil,
  passwordChangedEmail,
  passwordResetEmail,
  verificationEmail,
} from "./templates.ts";

const APP = "http://localhost:5173";
const expiresAt = new Date("2026-12-12T13:35:00Z");
const all: Record<string, MailMessage> = {
  verification: verificationEmail({ to: "amra@example.org", name: "Amra", url: `${APP}/potvrda-emaila?token=abc`, expiresAt, appOrigin: APP }),
  accountExists: accountExistsEmail({ to: "amra@example.org", loginUrl: `${APP}/prijavi-se`, resetUrl: `${APP}/zaboravljena-lozinka`, appOrigin: APP }),
  passwordReset: passwordResetEmail({ to: "amra@example.org", name: "Amra", url: `${APP}/nova-lozinka?token=abc`, expiresAt, appOrigin: APP }),
  passwordChanged: passwordChangedEmail({ to: "amra@example.org", name: "Amra", changedAt: expiresAt, resetUrl: `${APP}/zaboravljena-lozinka`, appOrigin: APP }),
};

describe("designed e-mails (14.1)", () => {
  it("T-MAIL-04 escapes every interpolation, in text and in links", () => {
    const m = verificationEmail({
      to: "amra@example.org",
      name: `<b>"Amra" & 'Co'</b>`,
      url: `${APP}/potvrda-emaila?token=a&next="x"`,
      expiresAt,
      appOrigin: APP,
    });
    expect(m.html).toContain("&lt;b&gt;&quot;Amra&quot; &amp; &#39;Co&#39;&lt;/b&gt;");
    expect(m.html).not.toContain(`<b>"Amra"`);
    expect(m.html).toContain(`href="${APP}/potvrda-emaila?token=a&amp;next=&quot;x&quot;"`);
    expect(m.html).not.toContain(`next="x"`);
  });

  it("T-MAIL-05 gives times in the city's zone, across both daylight-saving changes", () => {
    expect(formatUntil(new Date("2026-12-12T13:35:00Z"))).toBe("subote, 12. decembra 2026. u 14:35");
    expect(formatUntil(new Date("2026-12-11T13:35:00Z"))).toBe("petka, 11. decembra 2026. u 14:35");
    // Spring forward (29 March 2026, 02:00 → 03:00) and fall back (25 October 2026, 03:00 → 02:00).
    expect(formatUntil(new Date("2026-03-29T00:30:00Z"))).toBe("nedjelje, 29. marta 2026. u 01:30");
    expect(formatUntil(new Date("2026-03-29T01:30:00Z"))).toBe("nedjelje, 29. marta 2026. u 03:30");
    expect(formatUntil(new Date("2026-10-25T00:30:00Z"))).toBe("nedjelje, 25. oktobra 2026. u 02:30");
    expect(formatUntil(new Date("2026-10-25T01:30:00Z"))).toBe("nedjelje, 25. oktobra 2026. u 02:30");
    // The local date, not the UTC one, at the turn of the year.
    expect(formatUntil(new Date("2026-12-31T23:05:00Z"))).toBe("petka, 1. januara 2027. u 00:05");
    expect(formatDateTime(new Date("2026-08-03T07:04:00Z"))).toBe("3. august 2026. u 09:04");
    for (const m of [all.verification!, all.passwordReset!]) {
      expect(m.html).toContain("Link vrijedi do");
      // In HTML the time and the day stay on one line with their word: „u 14:35", „12. decembra".
      expect(m.html).toContain("subote, 12.&nbsp;decembra 2026. u&nbsp;14:35");
      expect(m.text).toContain("Link vrijedi do subote, 12. decembra 2026. u 14:35.");
    }
    expect(all.passwordChanged!.text).toContain("Promijenjeno: 12. decembar 2026. u 14:35");
  });

  it("T-MAIL-06 keeps every message Gmail-safe: inline styles only, no SVG or scripts, under 102 kB", () => {
    for (const [name, m] of Object.entries(all)) {
      const at = `${name}:`;
      for (const banned of ["<svg", "<script", "<style", "<link", " class=", "@import", "position:", "<form", "<video"]) {
        expect(m.html.includes(banned), `${at} ${banned}`).toBe(false);
      }
      expect(Buffer.byteLength(m.html, "utf8"), at).toBeLessThan(102 * 1024);
      // Every image has a size and alt text, so the layout holds while images load or stay blocked.
      for (const img of m.html.match(/<img\b[^>]*>/g) ?? []) expect(img, at).toMatch(/width="\d+".*height="\d+".*alt="/);
      // The link and the action are in the plain-text part too.
      expect(m.text, at).toContain(APP);
      expect(m.text, at).not.toMatch(/<[a-z]/i);
    }
    expect(all.verification!.text).toContain(`Potvrdi e-mail adresu: ${APP}/potvrda-emaila?token=abc`);
    expect(all.accountExists!.text).toContain(`${APP}/prijavi-se`);
    expect(all.accountExists!.text).toContain(`${APP}/zaboravljena-lozinka`);
  });

  it("T-MAIL-07 carries the logo inside the message (cid:), and the Brevo driver drops it", () => {
    for (const [name, m] of Object.entries(all)) {
      expect(m.html, name).toContain(`src="cid:${LOGO_CID}"`);
      expect(m.inlineImages, name).toHaveLength(1);
      const [logo] = m.inlineImages!;
      expect(logo!.cid).toBe(LOGO_CID);
      expect(logo!.contentType).toBe("image/png");
      // A PNG of 96 × 96 px (shown at 44).
      expect(logo!.content.subarray(1, 4).toString("latin1")).toBe("PNG");
      expect(logo!.content.readUInt32BE(16)).toBe(96);
      expect(logo!.content.readUInt32BE(20)).toBe(96);
    }
    const smtp = toNodemailerMessage(all.verification!, "MojGrad.ba <no-reply@mojgrad.local>");
    expect(smtp.attachments).toEqual([
      expect.objectContaining({ cid: LOGO_CID, contentType: "image/png", contentDisposition: "inline", filename: "mojgrad.png" }),
    ]);
    const brevoHtml = withoutInlineImages(all.verification!.html);
    expect(brevoHtml).not.toContain("cid:");
    expect(brevoHtml).toContain("mojgrad<span");
  });
});
