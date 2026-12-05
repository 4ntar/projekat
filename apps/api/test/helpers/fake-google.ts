// A stand-in for Google's token endpoint on 127.0.0.1 (no third-party network in tests). The test plays
// the part of the browser at Google: `authorize()` takes the authorization URL the API redirected to and
// returns the code Google would send back; the token endpoint then checks PKCE like Google does.
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface FakeGoogleIdentity {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
  given_name?: string;
  family_name?: string;
}

export async function startFakeGoogle(options: { clientId: string; issuer?: string; now: () => number }) {
  const codes = new Map<string, { identity: FakeGoogleIdentity; nonce: string; challenge: string }>();
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => (raw += chunk.toString()));
    req.on("end", () => {
      const form = new URLSearchParams(raw);
      const code = form.get("code") ?? "";
      const entry = codes.get(code);
      const pkceOk = !!entry && createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url") === entry.challenge;
      if (req.method !== "POST" || !entry || !pkceOk || form.get("client_id") !== options.clientId || form.get("grant_type") !== "authorization_code") {
        res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "invalid_grant" }));
        return;
      }
      codes.delete(code);
      const now = Math.floor(options.now() / 1000);
      const claims = { iss: options.issuer ?? "https://accounts.google.com", aud: options.clientId, iat: now, exp: now + 3600, nonce: entry.nonce, email_verified: true, ...entry.identity };
      res
        .writeHead(200, { "content-type": "application/json" })
        .end(JSON.stringify({ access_token: "fake", token_type: "Bearer", expires_in: 3600, id_token: `${b64({ alg: "RS256", kid: "fake" })}.${b64(claims)}.c2ln` }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    tokenUrl: `http://127.0.0.1:${port}/token`,
    /** The user picked `identity` at Google: remember the request and hand back code + state. */
    authorize(authorizationUrl: string, identity: FakeGoogleIdentity): { code: string; state: string } {
      const url = new URL(authorizationUrl);
      const code = randomUUID();
      codes.set(code, { identity, nonce: url.searchParams.get("nonce") ?? "", challenge: url.searchParams.get("code_challenge") ?? "" });
      return { code, state: url.searchParams.get("state") ?? "" };
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
