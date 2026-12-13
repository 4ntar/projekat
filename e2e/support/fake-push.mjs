// A local stand-in for a browser push service (Google's, Mozilla's…), used only by the e2e stack: no
// third-party network in tests. The e2e browser's PushManager is stubbed (e2e/push.spec.ts) to hand out
// endpoints on this server, which the API accepts through PUSH_TEST_ENDPOINT_HOSTS.
// POST /push/{id}          a pushed message: recorded, answered 201 Created like a real push service;
// GET  /received?path=...  what reached that path: [{ headers, body (base64) }];
// GET  /health             readiness for playwright.config.ts.
import { createServer } from "node:http";

const PORT = Number(process.env.FAKE_PUSH_PORT ?? 4197);
const received = new Map();

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  if (req.method === "GET" && url.pathname === "/health") {
    res.writeHead(200, { "content-type": "text/plain" }).end("ok");
    return;
  }
  if (req.method === "GET" && url.pathname === "/received") {
    const list = received.get(url.searchParams.get("path") ?? "") ?? [];
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(list));
    return;
  }
  if (req.method === "POST" && url.pathname.startsWith("/push/")) {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const list = received.get(url.pathname) ?? [];
      list.push({ headers: req.headers, body: Buffer.concat(chunks).toString("base64") });
      received.set(url.pathname, list.slice(-20));
      res.writeHead(201).end();
    });
    return;
  }
  res.writeHead(404).end();
});

server.listen(PORT, "127.0.0.1", () => console.log(`fake push service on http://127.0.0.1:${PORT}`));
