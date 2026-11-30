// Times the main read endpoints against a running API (docs/PERFORMANCE.md, query-plan review).
// Sequential requests from the same machine: these are server + database latencies, not user-perceived
// page times. Usage: node scripts/perf-measure.mjs http://localhost:4200 [runs=20]
const base = process.argv[2] ?? "http://localhost:4200";
const runs = Number(process.argv[3] ?? 20);
const API = `${base}/api/v1`;

const OPEN = "SUBMITTED,UNDER_REVIEW,VERIFIED,PLANNED,IN_PROGRESS,REOPENED";

async function signIn(email, password) {
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: base },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`login failed: ${res.status} ${await res.text()}`);
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

async function time(path, cookie) {
  const headers = cookie ? { Cookie: cookie } : {};
  for (let i = 0; i < 3; i++) await (await fetch(`${API}${path}`, { headers })).arrayBuffer(); // warm-up
  const samples = [];
  let bytes = 0;
  let status = 0;
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    const res = await fetch(`${API}${path}`, { headers });
    const body = await res.arrayBuffer();
    samples.push(performance.now() - t0);
    bytes = body.byteLength;
    status = res.status;
  }
  samples.sort((a, b) => a - b);
  return { status, bytes, p50: pct(samples, 50), p95: pct(samples, 95), max: samples.at(-1) };
}

const { DEMO_PASSWORD } = await import("../prisma/seed/data/people.ts").catch(() => ({ DEMO_PASSWORD: process.env.DEMO_PASSWORD }));
const city = await (await fetch(`${API}/cities/sarajevo`)).json();
const { minLng, minLat, maxLng, maxLat } = city.data.bbox;
const firstReport = (await (await fetch(`${API}/reports?city=sarajevo&limit=1`)).json()).data[0];
const staffCookie = await signIn("mirza.delic@demo.mojgrad.local", DEMO_PASSWORD);

const endpoints = [
  ["City detail (active count)", "/cities/sarajevo"],
  ["Feed, newest", "/reports?city=sarajevo&sort=newest&limit=20"],
  ["Feed, most supported, open", `/reports?city=sarajevo&sort=most_supported&status=${OPEN}&limit=20`],
  ["Feed, recently resolved", "/reports?city=sarajevo&sort=recently_resolved&status=RESOLVED&limit=20"],
  ["Feed, text search", "/reports?city=sarajevo&q=rasvjeta&limit=20"],
  ["Map, whole city bbox", `/reports/map?city=sarajevo&bbox=${minLng},${minLat},${maxLng},${maxLat}`],
  ["Report detail", `/reports/ref/${firstReport.number}`],
  ["Analytics summary, 365 d", "/analytics/cities/sarajevo/summary?range=365d"],
  ["Analytics time series, 365 d", "/analytics/cities/sarajevo/timeseries?range=365d"],
  ["Analytics categories, 365 d", "/analytics/cities/sarajevo/categories?range=365d"],
  ["Analytics areas, 365 d", "/analytics/cities/sarajevo/areas?range=365d"],
  ["Analytics status mix, 365 d", "/analytics/cities/sarajevo/statuses?range=365d"],
  ["Institution profile (stats)", "/institutions/gradska-uprava-sarajevo"],
  ["News feed", "/news?city=sarajevo"],
  ["Workspace overview (staff)", "/workspace/overview?city=sarajevo", staffCookie],
  ["Workspace queue, priority (staff)", "/workspace/reports?city=sarajevo&sort=priority", staffCookie],
];

console.log(`| Endpoint | p50 ms | p95 ms | max ms | Size |\n|---|---:|---:|---:|---:|`);
for (const [label, path, cookie] of endpoints) {
  const r = await time(path, cookie);
  const flag = r.status === 200 ? "" : ` (HTTP ${r.status})`;
  console.log(`| ${label}${flag} | ${r.p50.toFixed(1)} | ${r.p95.toFixed(1)} | ${r.max.toFixed(1)} | ${(r.bytes / 1024).toFixed(1)} KiB |`);
}
