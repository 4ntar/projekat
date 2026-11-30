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

  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_LOCAL_DIR: z.string().default("./storage"),
  MEDIA_PUBLIC_PATH: z.string().default("/media"),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_PUBLIC_BASE_URL: z.string().optional(),

  MAIL_DRIVER: z.enum(["smtp", "memory", "none"]).default("none"),
  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().int().default(1025),
  SMTP_SECURE: bool.default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().default("MojGrad.ba <no-reply@mojgrad.local>"),

  GEOCODER_PROVIDER: z.enum(["nominatim", "none"]).default("none"),
  GEOCODER_BASE_URL: z.url().default("https://nominatim.openstreetmap.org"),
  GEOCODER_USER_AGENT: z.string().min(8).default("MojGrad.ba/0.1"),

  RATE_LIMIT_STORE: z.enum(["memory", "postgres"]).default("postgres"),
  RATE_LIMIT_GLOBAL_PER_MINUTE: z.coerce.number().int().min(1).default(300),

  JOBS_ENABLED: bool.default(true),
  NEWS_REFRESH_ENABLED: bool.default(false),
  /** Test-only escape hatch for the SSRF guard (allows a localhost mock feed server). */
  NEWS_FETCH_ALLOW_HOSTS: z.string().default(""),
});

export type AppConfig = z.infer<typeof schema> & {
  isProduction: boolean;
  isTest: boolean;
  mailEnabled: boolean;
  sessionCookieName: string;
};

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  • ${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join("\n")}`);
  }
  const c = parsed.data;
  if (c.NODE_ENV === "production") {
    if (!c.COOKIE_SECURE) throw new Error("COOKIE_SECURE must be true in production");
    if (!c.APP_ORIGIN.startsWith("https://")) throw new Error("APP_ORIGIN must be https in production");
  }
  return {
    ...c,
    isProduction: c.NODE_ENV === "production",
    isTest: c.NODE_ENV === "test",
    mailEnabled: c.MAIL_DRIVER !== "none",
    // The __Host- prefix requires the Secure attribute (docs/SECURITY.md §3.3).
    sessionCookieName: c.COOKIE_SECURE ? `__Host-${c.SESSION_COOKIE_NAME}` : c.SESSION_COOKIE_NAME,
  };
}
