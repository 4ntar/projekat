// Makes a VAPID key pair for Web Push (Phase 14.6, ADR 028).
//   npm run push:keys             puts the pair into the repository's .env, if that file has no VAPID keys yet
//                                 (filling the empty lines copied from .env.example, or adding them at the end);
//                                 prints only the public key, so the private one never reaches a terminal log.
//   npm run push:keys -- --stdout prints both lines instead, for a hosting dashboard (docs/OPERATIONS.md §8).
// Replacing a pair that is in use silently stops pushes to every subscribed browser until each one turns
// pushes on again (the browsers hold the old public key), so this script never overwrites one.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { generateVapidKeys } from "../src/modules/push/web-push.ts";

const envFile = fileURLToPath(new URL("../../../.env", import.meta.url));
const keys = generateVapidKeys();

if (process.argv.includes("--stdout")) {
  process.stdout.write(`VAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}\n`);
  process.exit(0);
}

if (!existsSync(envFile)) {
  console.error("No .env in the repository root. Copy .env.example to .env first, then run this again.");
  process.exit(1);
}
const current = readFileSync(envFile, "utf8");
// One line each ([ \t], never \s: an empty "VAPID_PUBLIC_KEY=" must not reach into the next line).
const filled = (name: string) => new RegExp(`^[ \\t]*${name}[ \\t]*=[ \\t]*[^\\s#]`, "m");
const empty = (name: string) => new RegExp(`^([ \\t]*${name}[ \\t]*=)[ \\t]*(\\r?)$`, "m");
if (filled("VAPID_PUBLIC_KEY").test(current) || filled("VAPID_PRIVATE_KEY").test(current)) {
  console.log(".env already has VAPID keys; nothing changed. Replacing them stops existing subscriptions (docs/OPERATIONS.md §8).");
  process.exit(0);
}

let next: string;
if (empty("VAPID_PUBLIC_KEY").test(current) && empty("VAPID_PRIVATE_KEY").test(current)) {
  next = current.replace(empty("VAPID_PUBLIC_KEY"), `$1${keys.publicKey}$2`).replace(empty("VAPID_PRIVATE_KEY"), `$1${keys.privateKey}$2`);
} else {
  const eol = current.includes("\r\n") ? "\r\n" : "\n";
  const day = new Date().toISOString().slice(0, 10);
  const block = [
    `# ---- Web Push (made by npm run push:keys on ${day}; docs/OPERATIONS.md §8). Never commit the private key.`,
    `VAPID_PUBLIC_KEY=${keys.publicKey}`,
    `VAPID_PRIVATE_KEY=${keys.privateKey}`,
  ].join(eol);
  next = `${current}${current === "" || current.endsWith("\n") ? "" : eol}${eol}${block}${eol}`;
}
writeFileSync(envFile, next);
console.log(`Added a VAPID key pair to .env (public key ${keys.publicKey.slice(0, 12)}…). Restart the API to turn Web Push on.`);
