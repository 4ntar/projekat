import { describe, expect, it } from "vitest";
import type { AppConfig } from "../../config/env.ts";
import { decodeTransaction, encodeTransaction, GoogleSignInError, newTransaction, profileFromIdToken, safeNext, suggestNickname } from "./google-oidc.ts";

const NOW = new Date("2026-11-29T12:00:00.000Z");
const config = { GOOGLE_CLIENT_ID: "client-1", GOOGLE_ISSUER: "https://accounts.google.com" } as AppConfig;
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = (claims: Record<string, unknown>) =>
  `${b64({ alg: "RS256" })}.${b64({ iss: "https://accounts.google.com", aud: "client-1", exp: NOW.getTime() / 1000 + 600, nonce: "n-1", sub: "123", email: "Amra@Gmail.com", email_verified: true, ...claims })}.sig`;
const reason = (fn: () => unknown) => {
  try {
    fn();
  } catch (err) {
    return err instanceof GoogleSignInError ? err.reason : "other";
  }
  return "none";
};

describe("Google nickname suggestion (owner's choice: the user confirms or edits it)", () => {
  it("T-OAUTH-08 first name and surname initial, from the profile or the e-mail; always a valid display name", () => {
    expect(suggestNickname({ name: "Amra Kurtović", givenName: "Amra", familyName: "Kurtović", email: "a@x.ba" })).toBe("Amra K.");
    expect(suggestNickname({ name: "Đorđe Šarić", givenName: null, familyName: null, email: "x@y.ba" })).toBe("Đorđe Š.");
    expect(suggestNickname({ name: null, givenName: null, familyName: null, email: "amra.kurtovic91@gmail.com" })).toBe("Amra K.");
    expect(suggestNickname({ name: "Cher", givenName: "Cher", familyName: null, email: "cher@x.com" })).toBe("Cher");
    expect(suggestNickname({ name: "😀 Lejla Begić ✨", givenName: null, familyName: null, email: "l@x.ba" })).toBe("Lejla B.");
    // Reserved words (official identities) never come out of a suggestion.
    expect(suggestNickname({ name: "Gradska Uprava", givenName: "Gradska", familyName: "Uprava", email: "g@x.ba" })).not.toMatch(/uprava/i);
    expect(suggestNickname({ name: null, givenName: null, familyName: null, email: "7@x.ba" })).toBe("Komšija");
  });
});

describe("Google ID token checks (OIDC Core 3.1.3.7)", () => {
  it("T-OAUTH-09 accepts a fresh token for our client and nonce, refuses wrong issuer, audience, nonce, expiry or an unverified e-mail", () => {
    expect(profileFromIdToken(config, token({}), "n-1", NOW)).toMatchObject({ subject: "123", email: "amra@gmail.com" });
    expect(reason(() => profileFromIdToken(config, token({ iss: "https://evil.example" }), "n-1", NOW))).toBe("token");
    expect(reason(() => profileFromIdToken(config, token({ aud: "someone-else" }), "n-1", NOW))).toBe("token");
    expect(reason(() => profileFromIdToken(config, token({}), "other-nonce", NOW))).toBe("token");
    expect(reason(() => profileFromIdToken(config, token({ exp: NOW.getTime() / 1000 - 1 }), "n-1", NOW))).toBe("token");
    expect(reason(() => profileFromIdToken(config, token({ email_verified: false }), "n-1", NOW))).toBe("email_unverified");
    expect(reason(() => profileFromIdToken(config, "not-a-jwt", "n-1", NOW))).toBe("token");
  });

  it("T-OAUTH-10 the handshake round-trips and only same-site return paths survive", () => {
    const t = newTransaction("/sarajevo/mapa");
    expect(decodeTransaction(encodeTransaction(t))).toEqual(t);
    expect(decodeTransaction("garbage")).toBeNull();
    expect(safeNext("/prijave/12")).toBe("/prijave/12");
    for (const bad of ["//evil.example", "https://evil.example", "\\\\evil", "relative", 42]) expect(safeNext(bad)).toBeNull();
  });
});
