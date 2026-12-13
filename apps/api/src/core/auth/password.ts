// Argon2id with the OWASP baseline parameters (docs/SECURITY.md §3.2).
import { normalizeForSearch } from "@mojgrad/shared";
import argon2 from "argon2";
import { randomInt } from "node:crypto";
import { COMMON_PASSWORDS } from "./common-passwords.ts";

const OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

/** Lower case and digits without look-alikes (no i, l, o, 0, 1): read aloud or typed on a phone without mistakes. */
const TEMPORARY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/**
 * A temporary password for an account an institution made (ADR 030): 12 characters from 31, about 59 bits, in three
 * groups of four (`k7mp-x3qa-9vtr`). It is hashed like any password and shown once to the admin who asked for it.
 */
export function temporaryPassword(): string {
  const chars = Array.from({ length: 12 }, () => TEMPORARY_ALPHABET[randomInt(TEMPORARY_ALPHABET.length)]!);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8)].map((g) => g.join("")).join("-");
}

// Bounds memory use under load: at most 8 hashes in flight per process.
const MAX_CONCURRENT = 8;
let running = 0;
const queue: (() => void)[] = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_CONCURRENT) await new Promise<void>((resolve) => queue.push(resolve));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    queue.shift()?.();
  }
}

export const hashPassword = (plain: string): Promise<string> => withSlot(() => argon2.hash(plain, OPTIONS));

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await withSlot(() => argon2.verify(hash, plain));
  } catch {
    return false;
  }
}

export const needsRehash = (hash: string): boolean => argon2.needsRehash(hash, OPTIONS);

// Verified against when the e-mail is unknown, so timing does not reveal account existence.
let dummyHash: Promise<string> | null = null;
export async function verifyAgainstDummy(plain: string): Promise<false> {
  dummyHash ??= hashPassword("dummy-password-for-timing-equalisation");
  await verifyPassword(await dummyHash, plain);
  return false;
}

/** Returns a Bosnian error message, or null when the password is acceptable (SECURITY.md §3.1). */
export function passwordPolicyError(password: string, context: { email?: string; displayName?: string }): string | null {
  const compact = password.toLowerCase().replace(/\s+/g, "");
  if (COMMON_PASSWORDS.has(compact)) return "Ova lozinka je previše česta. Odaberi drugu.";
  if (/^(.)\1+$/.test(compact)) return "Lozinka ne smije biti jedan isti znak.";
  const normalized = normalizeForSearch(password).replace(/\s+/g, "");
  const local = context.email?.split("@")[0]?.toLowerCase();
  if (local && local.length >= 4 && normalized.includes(normalizeForSearch(local).replace(/\s+/g, ""))) {
    return "Lozinka ne smije sadržavati tvoju e-mail adresu.";
  }
  const name = context.displayName ? normalizeForSearch(context.displayName).replace(/\s+/g, "") : "";
  if (name.length >= 4 && normalized.includes(name)) return "Lozinka ne smije sadržavati tvoje ime.";
  return null;
}
