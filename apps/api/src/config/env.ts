// Environment configuration, validated once at startup (fail fast with readable errors).
import { z } from "zod";

const bool = z.stringbool({ truthy: ["true", "1", "yes"], falsy: ["false", "0", "no", ""] });

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_ORIGIN: z.url(),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  DEMO_MODE: bool.default(false),
  OPENAPI_DOCS_ENABLED: bool.default(false),

  DATABASE_URL: z.string().min(1),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),

  SESSION_COOKIE_NAME: z.string().min(1).default("mg_session"),
  COOKIE_SECURE: bool.default(false),

  /** The built web app to serve from this process (the Docker image sets /app/apps/web/dist). Unset in development. */
  WEB_DIST_DIR: z.string().optional(),
  /** The map tile URL the web app was built with: the production CSP allows images from its origin. */
  VITE_MAP_TILE_URL: z.string().optional(),

  /**
   * local: files on disk (development, tests); database: rows in Postgres, for hosts without a
   * persistent disk such as Render's free plan (ADR 024). Object storage (S3) is not built.
   */
  STORAGE_DRIVER: z.enum(["local", "database"]).default("local"),
  STORAGE_LOCAL_DIR: z.string().default("./storage"),
  MEDIA_PUBLIC_PATH: z.string().default("/media"),

  /** smtp: Mailpit or any SMTP relay; brevo: Brevo's HTTPS API (hosts that block SMTP ports, e.g. Render's free plan). */
  MAIL_DRIVER: z.enum(["smtp", "brevo", "memory", "none"]).default("none"),
  /** Brevo API key (Settings → SMTP & API → API keys); not the SMTP key. */
  BREVO_API_KEY: z.string().optional(),
  /** Brevo's API base; tests point it at a local fake. */
  BREVO_API_URL: z.url().default("https://api.brevo.com/v3"),
  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().int().default(1025),
  SMTP_SECURE: bool.default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().default("MojGrad.ba <no-reply@mojgrad.local>"),

  /** Google sign-in (docs/SECURITY.md §3.7): off unless both are set. */
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  /** Endpoints and issuer are Google's; tests point them at a local fake (no third-party network in tests). */
  GOOGLE_AUTH_URL: z.url().default("https://accounts.google.com/o/oauth2/v2/auth"),
  GOOGLE_TOKEN_URL: z.url().default("https://oauth2.googleapis.com/token"),
  GOOGLE_ISSUER: z.string().min(1).default("https://accounts.google.com"),

  /**
   * City air quality from the World Air Quality Index project (ARCHITECTURE §11.5): off unless a token is
   * set. The token is personal (aqicn.org/data-platform/token) and never leaves the server. Tests point the
   * base URL at a local fake (no third-party network in tests).
   */
  WAQI_TOKEN: z.string().optional(),
  WAQI_BASE_URL: z.url().default("https://api.waqi.info"),

  /**
   * Web Push (ADR 028): off unless both VAPID keys are set (base64url, P-256; `npm run push:keys` makes a
   * pair). The private key never leaves the server. The subject is the contact push services see: the
   * site's URL by default, never a personal e-mail. Apple refuses a localhost subject.
   */
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().optional(),
  /** Test-only escape hatch for the push-service allowlist (host:port of a local mock push service); refused in production. */
  PUSH_TEST_ENDPOINT_HOSTS: z.string().default(""),

  GEOCODER_PROVIDER: z.enum(["nominatim", "none"]).default("none"),
  GEOCODER_BASE_URL: z.url().default("https://nominatim.openstreetmap.org"),
  GEOCODER_USER_AGENT: z.string().min(8).default("MojGrad.ba/0.1"),

  RATE_LIMIT_STORE: z.enum(["memory", "postgres"]).default("postgres"),
  RATE_LIMIT_GLOBAL_PER_MINUTE: z.coerce.number().int().min(1).default(300),
  /**
   * Multiplies the per-network limits (sign-in attempts, registrations, password resets, new reports per
   * address) for an event where many people share one network, e.g. a presentation on school Wi-Fi.
   */
  RATE_LIMIT_IP_FACTOR: z.coerce.number().int().min(1).max(50).default(1),

  JOBS_ENABLED: bool.default(true),
  NEWS_REFRESH_ENABLED: bool.default(false),
  /** Test-only escape hatch for the SSRF guard (allows a localhost mock feed server). */
  NEWS_FETCH_ALLOW_HOSTS: z.string().default(""),
});

export type AppConfig = z.infer<typeof schema> & {
  isProduction: boolean;
  isTest: boolean;
  mailEnabled: boolean;
  googleEnabled: boolean;
  airQualityEnabled: boolean;
  pushEnabled: boolean;
  vapidSubject: string;
  pushTestEndpointHosts: string[];
  sessionCookieName: string;
};

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  // An empty value (`KEY=` in an env file or a blank field in a hosting dashboard) counts as unset,
  // so the default applies.
  const parsed = schema.safeParse(Object.fromEntries(Object.entries(source).filter(([, value]) => value !== "")));
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  • ${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join("\n")}`);
  }
  const c = parsed.data;
  if (c.NODE_ENV === "production") {
    if (!c.COOKIE_SECURE) throw new Error("COOKIE_SECURE must be true in production");
    if (!c.APP_ORIGIN.startsWith("https://")) throw new Error("APP_ORIGIN must be https in production");
    // The ID token is trusted because it comes straight from Google's token endpoint over TLS.
    if (c.GOOGLE_CLIENT_ID && !c.GOOGLE_TOKEN_URL.startsWith("https://")) throw new Error("GOOGLE_TOKEN_URL must be https in production");
    if (c.MAIL_DRIVER === "brevo" && !c.BREVO_API_URL.startsWith("https://")) throw new Error("BREVO_API_URL must be https in production");
    // The token travels in the query string: never over plain http.
    if (c.WAQI_TOKEN && !c.WAQI_BASE_URL.startsWith("https://")) throw new Error("WAQI_BASE_URL must be https in production");
    if (c.PUSH_TEST_ENDPOINT_HOSTS) throw new Error("PUSH_TEST_ENDPOINT_HOSTS is for tests only");
    const subject = c.VAPID_SUBJECT ?? c.APP_ORIGIN;
    if (c.VAPID_PUBLIC_KEY && !/^(https:\/\/|mailto:)/.test(subject)) throw new Error("VAPID_SUBJECT must be an https: URL or a mailto: address in production");
  }
  if (!!c.VAPID_PUBLIC_KEY !== !!c.VAPID_PRIVATE_KEY) throw new Error("VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set together or not at all");
  if (c.MAIL_DRIVER === "brevo" && !c.BREVO_API_KEY) throw new Error("BREVO_API_KEY is required when MAIL_DRIVER=brevo");
  return {
    ...c,
    isProduction: c.NODE_ENV === "production",
    isTest: c.NODE_ENV === "test",
    mailEnabled: c.MAIL_DRIVER !== "none",
    googleEnabled: !!(c.GOOGLE_CLIENT_ID && c.GOOGLE_CLIENT_SECRET),
    airQualityEnabled: !!c.WAQI_TOKEN,
    pushEnabled: !!(c.VAPID_PUBLIC_KEY && c.VAPID_PRIVATE_KEY),
    vapidSubject: c.VAPID_SUBJECT ?? c.APP_ORIGIN,
    pushTestEndpointHosts: c.PUSH_TEST_ENDPOINT_HOSTS.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean),
    // The __Host- prefix requires the Secure attribute (docs/SECURITY.md §3.3).
    sessionCookieName: c.COOKIE_SECURE ? `__Host-${c.SESSION_COOKIE_NAME}` : c.SESSION_COOKIE_NAME,
  };
}
