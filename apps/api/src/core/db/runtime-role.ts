// The least-privilege runtime role (docs/DATABASE_DESIGN.md §12). Locally docker/postgres/init creates
// it; on a managed database (Neon) the container's start step does (scripts/prepare-production.ts).

export const APP_ROLE = "mojgrad_app";

/** The owner's URL with the runtime role's credentials, and pg's explicit name for the TLS check it does anyway. */
export function runtimeDatabaseUrl(ownerUrl: string, password: string): string {
  const url = new URL(ownerUrl);
  url.username = APP_ROLE;
  url.password = password;
  // pg treats prefer/require/verify-ca as verify-full and warns about it; say verify-full outright.
  const mode = url.searchParams.get("sslmode");
  if (mode === "prefer" || mode === "require" || mode === "verify-ca") url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}
