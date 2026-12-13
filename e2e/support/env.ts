// The e2e stack: its own database (mojgrad_e2e), API on :4100 and a production preview on :4174 that
// proxies /api to it. Nothing here talks to the dev stack, OpenStreetMap or Nominatim; e-mail goes to the local Mailpit.
import { createECDH } from "node:crypto";
import { fileURLToPath } from "node:url";

try {
  process.loadEnvFile(fileURLToPath(new URL("../../.env", import.meta.url)));
} catch {
  // CI provides real environment variables.
}

const swapDatabase = (url: string | undefined, name: string): string | undefined => {
  if (!url) return undefined;
  const u = new URL(url);
  u.pathname = `/${name}`;
  return u.toString();
};

export const API_PORT = 4100;
export const FAKE_GOOGLE_PORT = 4199; // not 4190: that one is on the Fetch standard's blocked "bad ports" list
export const FAKE_GOOGLE_URL = `http://localhost:${FAKE_GOOGLE_PORT}`;
export const FAKE_GOOGLE_CLIENT_ID = "e2e-client.apps.googleusercontent.com";
export const FAKE_WAQI_PORT = 4198;
// 127.0.0.1, not localhost: the API calls it from Node, which may resolve "localhost" to ::1 first.
export const FAKE_WAQI_URL = `http://127.0.0.1:${FAKE_WAQI_PORT}`;
export const FAKE_WAQI_TOKEN = "e2e-waqi-token";
export const FAKE_PUSH_PORT = 4197;
/** The stubbed PushManager (e2e/push.spec.ts) hands out endpoints here; the API posts to it from Node. */
export const FAKE_PUSH_URL = `http://127.0.0.1:${FAKE_PUSH_PORT}`;

// Web Push: a VAPID key pair made for this run, never the developer's own from .env.
const vapid = (() => {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const privateKey = ecdh.getPrivateKey();
  return { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: Buffer.concat([Buffer.alloc(32 - privateKey.length), privateKey]).toString("base64url") };
})();
export const WEB_PORT = 4174;
export const BASE_URL = `http://localhost:${WEB_PORT}`;

export const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? swapDatabase(process.env.DATABASE_URL, "mojgrad_e2e");
export const E2E_MIGRATOR_DATABASE_URL = process.env.E2E_MIGRATOR_DATABASE_URL ?? swapDatabase(process.env.MIGRATOR_DATABASE_URL, "mojgrad_e2e");

/** Only disposable databases may be migrated, wiped and seeded by the e2e run. */
export function assertE2eDatabase(url: string | undefined): asserts url is string {
  if (!url) throw new Error("Set E2E_DATABASE_URL / E2E_MIGRATOR_DATABASE_URL (or DATABASE_URL to derive them).");
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith("_e2e")) throw new Error(`Refusing to use "${name}" for e2e: the database name must end with _e2e.`);
}

/** Map tiles in tests come from the blank local tile, never from a tile provider (CLAUDE.md rule 5). */
export const TEST_TILE_URL = "/test-tiles/blank.png?z={z}&x={x}&y={y}";

export const apiEnv = (): Record<string, string> => ({
  NODE_ENV: "test",
  PORT: String(API_PORT),
  APP_ORIGIN: BASE_URL,
  LOG_LEVEL: "warn",
  DATABASE_URL: E2E_DATABASE_URL ?? "",
  MIGRATOR_DATABASE_URL: E2E_MIGRATOR_DATABASE_URL ?? "",
  DEMO_MODE: "true",
  // Local Mailpit (docker compose), read by e2e/support/mail.ts. Delivery is fire-and-forget, so only the
  // specs that open e-mail links need it running.
  MAIL_DRIVER: "smtp",
  SMTP_HOST: "localhost",
  SMTP_PORT: "1025",
  GEOCODER_PROVIDER: "none",
  // Google sign-in against the local fake (e2e/support/fake-google.mjs, port 4199), never accounts.google.com.
  GOOGLE_CLIENT_ID: FAKE_GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: "e2e-secret",
  GOOGLE_AUTH_URL: `${FAKE_GOOGLE_URL}/o/oauth2/v2/auth`,
  // The API calls the token endpoint itself: 127.0.0.1, since Node may resolve "localhost" to ::1 first.
  GOOGLE_TOKEN_URL: `http://127.0.0.1:${FAKE_GOOGLE_PORT}/token`,
  // Air quality from the local fake (e2e/support/fake-waqi.mjs, port 4198), never api.waqi.info. Both are set
  // here because Playwright passes the developer's environment (with .env loaded above) to the API.
  WAQI_TOKEN: FAKE_WAQI_TOKEN,
  WAQI_BASE_URL: FAKE_WAQI_URL,
  // Web Push to the local fake push service only (e2e/support/fake-push.mjs, port 4197).
  VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  VAPID_SUBJECT: BASE_URL,
  PUSH_TEST_ENDPOINT_HOSTS: `127.0.0.1:${FAKE_PUSH_PORT}`,
  JOBS_ENABLED: "false",
  COOKIE_SECURE: "false",
  STORAGE_DRIVER: "local",
  STORAGE_LOCAL_DIR: "./storage-e2e",
  RATE_LIMIT_STORE: "memory",
  RATE_LIMIT_GLOBAL_PER_MINUTE: "100000",
  OPENAPI_DOCS_ENABLED: "false",
});
