// The browser's side of Web Push, for tests: a subscription's keys and the decryption of a pushed message
// (RFC 8291 §3.4 and RFC 8188 §2, receiver side). Production code only encrypts (src/modules/push/web-push.ts).
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";

export interface BrowserKeys {
  /** As PushSubscription.toJSON() gives them: base64url. */
  p256dh: string;
  auth: string;
  privateKey: Buffer;
}

/** A browser's subscription keys: a P-256 key pair and a 16-octet authentication secret. */
export function browserKeys(): BrowserKeys {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { p256dh: ecdh.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url"), privateKey: ecdh.getPrivateKey() };
}

const hkdf = (ikm: Buffer, salt: Buffer, info: string | Buffer, length: number) =>
  Buffer.from(hkdfSync("sha256", ikm, salt, typeof info === "string" ? Buffer.from(info) : info, length));

/** Decrypts one aes128gcm push message as the browser would; throws on any mismatch. */
export function decryptPushMessage(body: Buffer, keys: { privateKey: Buffer; auth: string }): Buffer {
  const salt = body.subarray(0, 16);
  const recordSize = body.readUInt32BE(16);
  const keyLength = body.readUInt8(20);
  const senderPublic = body.subarray(21, 21 + keyLength);
  const ciphertext = body.subarray(21 + keyLength);
  if (ciphertext.length > recordSize) throw new Error("more than one record");
  const ua = createECDH("prime256v1");
  ua.setPrivateKey(keys.privateKey);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), senderPublic]);
  const ikm = hkdf(ua.computeSecret(senderPublic), Buffer.from(keys.auth, "base64url"), keyInfo, 32);
  const decipher = createDecipheriv("aes-128-gcm", hkdf(ikm, salt, "Content-Encoding: aes128gcm\0", 16), hkdf(ikm, salt, "Content-Encoding: nonce\0", 12));
  decipher.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
  const padded = Buffer.concat([decipher.update(ciphertext.subarray(0, ciphertext.length - 16)), decipher.final()]);
  let end = padded.length - 1;
  while (end >= 0 && padded[end] === 0) end--;
  if (padded[end] !== 0x02) throw new Error("the last record must end with the 0x02 delimiter");
  return padded.subarray(0, end);
}
