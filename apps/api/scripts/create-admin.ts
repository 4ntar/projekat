// Bootstrap (or promote) a Super Admin from the command line. The password is read from a
// hidden prompt, never from argv, so it does not end up in shell history.
//
//   npm run admin:create -w @mojgrad/api -- --email admin@example.org --name "Ime Prezime"
import { createInterface } from "node:readline";
import { TERMS_VERSION } from "@mojgrad/shared";
import { loadConfig } from "../src/config/env.ts";
import { hashPassword, passwordPolicyError } from "../src/core/auth/password.ts";
import { createDatabase } from "../src/core/db/database.ts";
import { createLogger } from "../src/core/logging/logger.ts";
import { recordAudit } from "../src/modules/audit/audit.ts";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error("A terminal is required to type the password."));
      return;
    }
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    // Mute echo: print the question once, swallow every keystroke afterwards.
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WritableStream };
    let asked = false;
    out._writeToOutput = (s: string) => {
      if (!asked) {
        out.output.write(s);
        asked = true;
      }
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function main(): Promise<void> {
  const email = arg("email")?.trim().toLowerCase();
  const displayName = arg("name")?.trim();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !displayName) {
    throw new Error('Usage: npm run admin:create -w @mojgrad/api -- --email <email> --name "<display name>"');
  }
  const config = loadConfig({ ...process.env, LOG_LEVEL: "silent" });
  const password = await promptHidden("Lozinka (najmanje 10 znakova): ");
  const policy = passwordPolicyError(password, { email, displayName });
  if (policy) throw new Error(policy);
  if ((await promptHidden("Ponovi lozinku: ")) !== password) throw new Error("Lozinke se ne podudaraju.");

  const database = createDatabase(config, createLogger(config));
  try {
    const now = new Date();
    const passwordHash = await hashPassword(password);
    const user = await database.prisma.user.upsert({
      where: { email },
      create: { email, displayName, passwordHash, role: "SUPER_ADMIN", emailVerifiedAt: now, termsVersion: TERMS_VERSION, termsAcceptedAt: now },
      update: { role: "SUPER_ADMIN", passwordHash, status: "ACTIVE", suspendedUntil: null, deletedAt: null },
      select: { id: true },
    });
    await database.prisma.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now, revokedReason: "admin_cli" } });
    await recordAudit(database.prisma, { action: "user.role_changed", entityType: "user", entityId: user.id, metadata: { role: "SUPER_ADMIN", via: "cli" } });
    console.log(`Super Admin ready: ${email}`);
  } finally {
    await database.close();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
