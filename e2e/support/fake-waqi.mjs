// A local stand-in for the World Air Quality Index API (WAQI), used only by the e2e stack (no third-party
// network in tests). It answers in the shapes of the real API (checked 2026-12-11, ARCHITECTURE §11.5):
// GET /map/bounds?latlng=minLat,minLng,maxLat,maxLng&networks=official
//     the test stations near the box (like WAQI, a little beyond it; the API keeps only those inside);
// GET /feed/@{uid}/   one station; the readings are dated relative to now;
// GET /health         readiness for playwright.config.ts.
// A wrong token gets WAQI's own error with HTTP 200 ({"status":"error","data":"Invalid key"}), so the e2e API
// shows air quality only with the fake token, never with a developer's real one.
// The stations are invented and named as test stations; they appear only in tests and test captures.
import { createServer } from "node:http";

const PORT = Number(process.env.FAKE_WAQI_PORT ?? 4198);
const TOKEN = process.env.FAKE_WAQI_TOKEN ?? "e2e-waqi-token";
const MINUTE = 60_000;

const WAQI = { url: "https://waqi.info/", name: "World Air Quality Index Project" };
const AGENCY = { url: "https://example.org/testna-agencija", name: "Testna agencija za zrak (e2e)" };

// Inside the seeded Sarajevo box (43.8, 18.25 to 43.9, 18.48), except 900004, which lies just outside it.
const STATIONS = [
  {
    uid: 900001,
    name: "Testna stanica Centar, Bosnia Herzegovina",
    geo: [43.859, 18.428],
    aqi: 163,
    dominentpol: "pm25",
    iaqi: { pm25: 163, pm10: 65, no2: 31, o3: 12, so2: 9, co: 2, t: 4, h: 81, w: 1.5 },
    ageMinutes: 20,
  },
  {
    uid: 900002,
    name: "Testna stanica Ilidža, Bosnia Herzegovina",
    geo: [43.83, 18.31],
    aqi: 42,
    dominentpol: "o3",
    iaqi: { o3: 42, pm10: 18, no2: 9 },
    ageMinutes: 20,
  },
  {
    uid: 900003,
    name: "Testna stanica Bez podataka, Bosnia Herzegovina",
    geo: [43.87, 18.4],
    aqi: "-",
    dominentpol: "",
    iaqi: {},
    ageMinutes: 5 * 60,
  },
  {
    uid: 900004,
    name: "Testna stanica Izvan grada, Bosnia Herzegovina",
    geo: [43.95, 18.2],
    aqi: 77,
    dominentpol: "pm10",
    iaqi: { pm10: 77 },
    ageMinutes: 20,
  },
];

/** WAQI's time block in the stations' zone: `s` local, `tz` its offset, `iso` both together. */
function waqiTime(ms) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Sarajevo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      timeZoneName: "longOffset",
    })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  const tz = p.timeZoneName === "GMT" ? "+00:00" : p.timeZoneName.replace("GMT", "");
  const s = `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:00`;
  return { s, tz, iso: `${s.replace(" ", "T")}${tz}` };
}

const measuredMs = (station) => Math.floor((Date.now() - station.ageMinutes * MINUTE) / MINUTE) * MINUTE;

const json = (res, body) => res.writeHead(200, { "content-type": "application/json; charset=utf-8" }).end(JSON.stringify(body));

createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  if (url.pathname === "/health") return res.writeHead(200).end("ok");
  if (url.searchParams.get("token") !== TOKEN) return json(res, { status: "error", data: "Invalid key" });

  if (url.pathname === "/map/bounds") {
    const [minLat, minLng, maxLat, maxLng] = (url.searchParams.get("latlng") ?? "").split(",").map(Number);
    const margin = 0.1;
    const near = STATIONS.filter(
      (s) => s.geo[0] >= minLat - margin && s.geo[0] <= maxLat + margin && s.geo[1] >= minLng - margin && s.geo[1] <= maxLng + margin,
    );
    return json(res, {
      status: "ok",
      data: near.map((s) => ({
        lat: s.geo[0],
        lon: s.geo[1],
        uid: s.uid,
        aqi: String(s.aqi),
        station: { name: s.name, time: waqiTime(measuredMs(s)).iso },
      })),
    });
  }

  const feed = /^\/feed\/@(\d+)\/?$/.exec(url.pathname);
  if (feed) {
    const s = STATIONS.find((x) => x.uid === Number(feed[1]));
    if (!s) return json(res, { status: "ok", data: { status: "error", msg: "Unknown ID" } });
    return json(res, {
      status: "ok",
      data: {
        aqi: s.aqi,
        idx: s.uid,
        attributions: [AGENCY, WAQI],
        city: { geo: s.geo, name: s.name, url: `https://example.org/stanica/${s.uid}`, location: "" },
        dominentpol: s.dominentpol,
        iaqi: Object.fromEntries(Object.entries(s.iaqi).map(([k, v]) => [k, { v }])),
        time: { ...waqiTime(measuredMs(s)), v: 0 },
      },
    });
  }

  return res.writeHead(404, { "content-type": "text/plain" }).end("not found");
}).listen(PORT, "127.0.0.1", () => console.log(`fake WAQI on http://127.0.0.1:${PORT}`));
