// Loads the root .env (if present) and points everything at the test database.
import { fileURLToPath } from "node:url";

export function applyTestEnv(): void {
  try {
    process.loadEnvFile(fileURLToPath(new URL("../../../.env", import.meta.url)));
  } catch {
    // CI provides real environment variables.
  }
  // A developer's real Google OAuth client must never reach the tests: Google sign-in is off unless a
  // test opts in with its own fake-Google overrides (test/google-auth.int.test.ts).
  for (const key of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_AUTH_URL", "GOOGLE_TOKEN_URL", "GOOGLE_ISSUER"]) delete process.env[key];
  // Likewise a real WAQI token: air quality is off unless a test opts in with a local fake (test/air-quality.int.test.ts).
  for (const key of ["WAQI_TOKEN", "WAQI_BASE_URL"]) delete process.env[key];
  // And real VAPID keys: Web Push is off unless a test opts in with its own keys and a local mock push service (test/push.int.test.ts).
  for (const key of ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT", "PUSH_TEST_ENDPOINT_HOSTS"]) delete process.env[key];
  const testUrl = process.env.TEST_DATABASE_URL;
  const testMigratorUrl = process.env.TEST_MIGRATOR_DATABASE_URL;
  if (!testUrl || !testMigratorUrl) {
    throw new Error("TEST_DATABASE_URL and TEST_MIGRATOR_DATABASE_URL must be set for integration tests");
  }
  Object.assign(process.env, {
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    DATABASE_URL: testUrl,
    MIGRATOR_DATABASE_URL: testMigratorUrl,
    APP_ORIGIN: "http://localhost:5173",
    MAIL_DRIVER: "memory",
    GEOCODER_PROVIDER: "none",
    JOBS_ENABLED: "false",
    DEMO_MODE: "false",
    OPENAPI_DOCS_ENABLED: "true",
    COOKIE_SECURE: "false",
    STORAGE_DRIVER: "local",
    RATE_LIMIT_STORE: "memory",
    RATE_LIMIT_GLOBAL_PER_MINUTE: "100000",
  });
}
