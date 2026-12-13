// Web Push on node:crypto (ARCHITECTURE ADR 028): message encryption (RFC 8291, the aes128gcm content
// coding of RFC 8188) and VAPID (RFC 8292), without a library. Tested against RFC 8291's example.
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign, type KeyObject } from "node:crypto";

/** RFC 8291 §4: a push message of at most 4096 octets leaves 3993 for the plaintext in one record. */
export const PUSH_MAX_PLAINTEXT = 3993;
const RECORD_SIZE = 4096;

export interface PushKeys {
  /** The browser's P-256 public key (65 octets, uncompressed). */
  p256dh: Buffer;
  /** The browser's authentication secret (16 octets). */
  auth: Buffer;
}

/** Fixed sender key and salt, only for the RFC's example in the unit test (never in production calls). */
export interface EncryptFixture {
  senderPrivateKey: Buffer;
  salt: Buffer;
}

const hkdf = (ikm: Buffer, salt: Buffer, info: Buffer, length: number) => Buffer.from(hkdfSync("sha256", ikm, salt, info, length));

/**
 * Encrypts one push message (RFC 8291 §3.4) as a single aes128gcm record (RFC 8188 §2): the header
 * (salt, record size, the sender's public key) followed by the ciphertext of the plaintext and the 0x02
 * padding delimiter. A new sender key and salt for every message. Throws when the browser's key is not
 * a point on P-256 (RFC 8291 §7) or the plaintext is too long.
 */
export function encryptPushMessage(plaintext: Buffer, keys: PushKeys, fixture?: EncryptFixture): Buffer {
  if (plaintext.length > PUSH_MAX_PLAINTEXT) throw new RangeError("push message too long");
  if (keys.p256dh.length !== 65 || keys.p256dh[0] !== 0x04) throw new TypeError("p256dh must be an uncompressed P-256 point");
  if (keys.auth.length !== 16) throw new TypeError("auth must be 16 octets");
  const sender = createECDH("prime256v1");
  if (fixture) sender.setPrivateKey(fixture.senderPrivateKey);
  else sender.generateKeys();
  const senderPublic = sender.getPublicKey();
  // computeSecret validates the point (it throws for a point that is not on the curve).
  const ecdhSecret = sender.computeSecret(keys.p256dh);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), keys.p256dh, senderPublic]);
  const ikm = hkdf(ecdhSecret, keys.auth, keyInfo, 32);
  const salt = fixture?.salt ?? randomBytes(16);
  const cek = hkdf(ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12);

  const header = Buffer.alloc(21 + senderPublic.length);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(senderPublic.length, 20);
  senderPublic.copy(header, 21);

  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(plaintext), cipher.update(Buffer.from([0x02])), cipher.final(), cipher.getAuthTag()]);
  return Buffer.concat([header, body]);
}

export interface VapidKeys {
  /** base64url, 65 octets (uncompressed P-256 point): the browser's `applicationServerKey`. */
  publicKey: string;
  /** base64url, 32 octets. */
  privateKey: string;
}

/** Validates a VAPID key pair and turns it into a signing key. Throws on a malformed or mismatched pair. */
export function vapidSigningKey(keys: VapidKeys): KeyObject {
  const pub = Buffer.from(keys.publicKey, "base64url");
  const priv = Buffer.from(keys.privateKey, "base64url");
  if (pub.length !== 65 || pub[0] !== 0x04 || priv.length !== 32) throw new TypeError("VAPID keys must be a P-256 key pair in base64url");
  const check = createECDH("prime256v1");
  check.setPrivateKey(priv);
  if (!check.getPublicKey().equals(pub)) throw new TypeError("the VAPID public key does not belong to the private key");
  return createPrivateKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", d: priv.toString("base64url"), x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") },
  });
}

/**
 * The `Authorization` header for one push service (RFC 8292 §2–3): an ES256 JWT for the endpoint's
 * origin, valid for 12 hours (the limit is 24), naming `subject` as the contact.
 */
export function vapidAuthorization(options: { endpoint: string; subject: string; publicKey: string; signingKey: KeyObject; now: Date }): string {
  const aud = new URL(options.endpoint).origin;
  const exp = Math.floor(options.now.getTime() / 1000) + 12 * 3600;
  const part = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud, exp, sub: options.subject })}`;
  const signature = sign("sha256", Buffer.from(unsigned), { key: options.signingKey, dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${signature.toString("base64url")}, k=${options.publicKey}`;
}

/** A new VAPID key pair (for `npm run push:keys`). */
export function generateVapidKeys(): VapidKeys {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  // getPrivateKey() drops leading zero octets; VAPID keys are always 32 octets.
  const priv = ecdh.getPrivateKey();
  return { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: Buffer.concat([Buffer.alloc(32 - priv.length), priv]).toString("base64url") };
}
