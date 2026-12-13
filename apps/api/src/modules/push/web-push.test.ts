// Web Push on node:crypto (ADR 028): the encryption against RFC 8291's own example, and VAPID tokens a
// push service can verify (docs/TESTING.md §4.3k).
import { createPublicKey, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { browserKeys, decryptPushMessage } from "../../../test/helpers/push.ts";
import { encryptPushMessage, generateVapidKeys, PUSH_MAX_PLAINTEXT, vapidAuthorization, vapidSigningKey } from "./web-push.ts";

const b64 = (s: string) => Buffer.from(s, "base64url");

// RFC 8291 Appendix A, with the line breaks of the RFC removed.
const RFC = {
  plaintext: "V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  uaPrivate: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  authSecret: "BTBZMqHH6r4Tts7J_aSIgg",
  // The RFC gives the header and the ciphertext apart (each in its own base64url).
  header: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  ciphertext: "8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ",
};

describe("Web Push encryption (RFC 8291)", () => {
  it("T-PUSH-01: reproduces the RFC's example message octet for octet", () => {
    const out = encryptPushMessage(
      b64(RFC.plaintext),
      { p256dh: b64(RFC.uaPublic), auth: b64(RFC.authSecret) },
      { senderPrivateKey: b64(RFC.asPrivate), salt: b64(RFC.salt) },
    );
    expect(out.equals(Buffer.concat([b64(RFC.header), b64(RFC.ciphertext)]))).toBe(true);
    expect(decryptPushMessage(out, { privateKey: b64(RFC.uaPrivate), auth: RFC.authSecret }).toString()).toBe("When I grow up, I want to be a watermelon");
  });

  it("T-PUSH-01: a fresh key and salt for every message, and the browser decrypts each", () => {
    const keys = browserKeys();
    const text = Buffer.from(JSON.stringify({ title: "Prijava #12 je sada: Riješeno", path: "/prijave/12#tok" }));
    const a = encryptPushMessage(text, { p256dh: b64(keys.p256dh), auth: b64(keys.auth) });
    const b = encryptPushMessage(text, { p256dh: b64(keys.p256dh), auth: b64(keys.auth) });
    expect(a.equals(b)).toBe(false);
    expect(decryptPushMessage(a, keys).equals(text)).toBe(true);
    expect(decryptPushMessage(b, keys).equals(text)).toBe(true);
  });

  it("T-PUSH-01: refuses a key that is not a P-256 point, a short secret and an oversized message", () => {
    const keys = browserKeys();
    const good = { p256dh: b64(keys.p256dh), auth: b64(keys.auth) };
    const offCurve = Buffer.from(good.p256dh);
    offCurve[64] = offCurve[64]! ^ 0x01;
    expect(() => encryptPushMessage(Buffer.from("x"), { ...good, p256dh: offCurve })).toThrow();
    expect(() => encryptPushMessage(Buffer.from("x"), { ...good, p256dh: good.p256dh.subarray(0, 33) })).toThrow(TypeError);
    expect(() => encryptPushMessage(Buffer.from("x"), { ...good, auth: good.auth.subarray(0, 8) })).toThrow(TypeError);
    expect(() => encryptPushMessage(Buffer.alloc(PUSH_MAX_PLAINTEXT + 1), good)).toThrow(RangeError);
    // The largest plaintext still fits the one 4096-octet record (RFC 8291 §4).
    expect(encryptPushMessage(Buffer.alloc(PUSH_MAX_PLAINTEXT, 0x61), good).length).toBeLessThanOrEqual(4096 + 86);
  });
});

describe("VAPID (RFC 8292)", () => {
  it("T-PUSH-02: signs an ES256 token for the push service's origin that its public key verifies", () => {
    const keys = generateVapidKeys();
    const now = new Date("2026-12-13T08:00:00Z");
    const header = vapidAuthorization({
      endpoint: "https://fcm.googleapis.com/fcm/send/abc:def",
      subject: "https://mojgrad.example",
      publicKey: keys.publicKey,
      signingKey: vapidSigningKey(keys),
      now,
    });
    const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header);
    expect(match).not.toBeNull();
    const [, head, payload, signature, k] = match!;
    expect(k).toBe(keys.publicKey);
    expect(JSON.parse(b64(head!).toString())).toEqual({ typ: "JWT", alg: "ES256" });
    const claims = JSON.parse(b64(payload!).toString()) as { aud: string; exp: number; sub: string };
    expect(claims).toEqual({ aud: "https://fcm.googleapis.com", exp: now.getTime() / 1000 + 12 * 3600, sub: "https://mojgrad.example" });
    const pub = b64(keys.publicKey);
    const key = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") } });
    expect(verify("sha256", Buffer.from(`${head}.${payload}`), { key, dsaEncoding: "ieee-p1363" }, b64(signature!))).toBe(true);
  });

  it("T-PUSH-02: refuses a malformed or mismatched key pair", () => {
    const a = generateVapidKeys();
    const b = generateVapidKeys();
    expect(b64(a.privateKey)).toHaveLength(32);
    expect(b64(a.publicKey)).toHaveLength(65);
    expect(() => vapidSigningKey({ publicKey: a.publicKey, privateKey: b.privateKey })).toThrow(/does not belong/);
    expect(() => vapidSigningKey({ publicKey: a.publicKey.slice(0, 40), privateKey: a.privateKey })).toThrow(TypeError);
    expect(() => vapidSigningKey({ publicKey: a.publicKey, privateKey: "" })).toThrow(TypeError);
  });
});
