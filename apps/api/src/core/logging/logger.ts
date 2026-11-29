import { pino, type Logger } from "pino";
import type { AppConfig } from "../../config/env.ts";

export type { Logger };

// Never log secrets, tokens, cookies or e-mail addresses (docs/SECURITY.md §11.1).
const REDACT_PATHS = [
  "req.headers.cookie",
  "req.headers.authorization",
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  "*.password",
  "*.newPassword",
  "*.currentPassword",
  "*.token",
  "*.email",
  "*.passwordHash",
];

export function createLogger(config: Pick<AppConfig, "LOG_LEVEL" | "NODE_ENV">): Logger {
  const pretty = config.NODE_ENV === "development";
  return pino({
    level: config.LOG_LEVEL,
    base: { service: "mojgrad-api" },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: REDACT_PATHS, censor: "[redacted]" },
    ...(pretty
      ? {
          transport: {
            target: "pino-pretty",
            options: { colorize: true, translateTime: "SYS:HH:MM:ss", ignore: "pid,hostname,service" },
          },
        }
      : {}),
  });
}

/**
 * Strips secrets from URLs before logging and coarsens coordinates so that a user's
 * location is never stored precisely in logs (docs/SECURITY.md §11.1).
 */
export function scrubUrl(url: string | undefined): string {
  if (!url) return "";
  const q = url.indexOf("?");
  if (q === -1) return url;
  const params = new URLSearchParams(url.slice(q + 1));
  for (const key of [...params.keys()]) {
    if (key === "token") params.set(key, "[redacted]");
    if (["near", "bbox", "lat", "lng"].includes(key)) {
      const coarse = (params.get(key) ?? "")
        .split(",")
        .map((p) => (Number.isFinite(Number(p)) && p !== "" ? Number(p).toFixed(2) : "?"))
        .join(",");
      params.set(key, coarse);
    }
  }
  return `${url.slice(0, q)}?${params.toString()}`;
}
