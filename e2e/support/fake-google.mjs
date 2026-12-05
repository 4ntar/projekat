// A local stand-in for Google sign-in, used only by the e2e stack (no third-party network in tests).
// GET  /o/oauth2/v2/auth  a small page where the test types who signs in, then back to redirect_uri.
// POST /token             trades the code for an ID token (checks client id and PKCE like Google).
// GET  /health            readiness for playwright.config.ts.
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.FAKE_GOOGLE_PORT ?? 4199);
const CLIENT_ID = process.env.FAKE_GOOGLE_CLIENT_ID ?? "e2e-client.apps.googleusercontent.com";
const codes = new Map();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

const readBody = (req) =>
  new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => resolve(new URLSearchParams(raw)));
  });

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  if (url.pathname === "/health") return res.writeHead(200).end("ok");

  if (req.method === "GET" && url.pathname === "/o/oauth2/v2/auth") {
    const keep = ["redirect_uri", "state", "nonce", "code_challenge"].map((k) => `<input type="hidden" name="${k}" value="${esc(url.searchParams.get(k) ?? "")}">`).join("");
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(`<!doctype html><meta charset="utf-8"><title>Lažni Google (testovi)</title>
<h1>Lažni Google (samo za e2e testove)</h1>
<form method="post" action="/o/oauth2/v2/auth/approve">${keep}
<label>E-mail <input name="email" required></label>
<label>Ime <input name="given_name" value="Lejla"></label>
<label>Prezime <input name="family_name" value="Testić"></label>
<button type="submit">Nastavi kao ovaj korisnik</button></form>`);
  }

  if (req.method === "POST" && url.pathname === "/o/oauth2/v2/auth/approve") {
    const form = await readBody(req);
    const email = (form.get("email") ?? "").toLowerCase();
    const code = randomUUID();
    codes.set(code, {
      nonce: form.get("nonce"),
      challenge: form.get("code_challenge"),
      claims: { sub: `fake-${createHash("sha256").update(email).digest("hex").slice(0, 20)}`, email, email_verified: true, given_name: form.get("given_name"), family_name: form.get("family_name"), name: `${form.get("given_name")} ${form.get("family_name")}` },
    });
    const back = new URL(form.get("redirect_uri") ?? "");
    back.searchParams.set("code", code);
    back.searchParams.set("state", form.get("state") ?? "");
    back.searchParams.set("authuser", "0");
    return res.writeHead(302, { location: back.toString() }).end();
  }

  if (req.method === "POST" && url.pathname === "/token") {
    const form = await readBody(req);
    const entry = codes.get(form.get("code") ?? "");
    const pkce = entry && createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url") === entry.challenge;
    if (!entry || !pkce || form.get("client_id") !== CLIENT_ID) {
      return res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "invalid_grant" }));
    }
    codes.delete(form.get("code"));
    const now = Math.floor(Date.now() / 1000);
    const claims = { iss: "https://accounts.google.com", aud: CLIENT_ID, iat: now, exp: now + 3600, nonce: entry.nonce, ...entry.claims };
    return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id_token: `${b64({ alg: "RS256" })}.${b64(claims)}.c2ln`, access_token: "fake", token_type: "Bearer", expires_in: 3600 }));
  }

  res.writeHead(404).end();
}).listen(PORT, "127.0.0.1");
