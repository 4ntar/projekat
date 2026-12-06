import type { AppConfig } from "../../config/env.ts";

/** Public URL of a stored media variant. Both drivers serve media on this origin under MEDIA_PUBLIC_PATH. */
export function mediaUrl(config: Pick<AppConfig, "MEDIA_PUBLIC_PATH">, key: string, file: string): string {
  return `${config.MEDIA_PUBLIC_PATH.replace(/\/$/, "")}/${key}/${file}`;
}
