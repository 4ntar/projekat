// WAQI answers as they really come (shapes checked against api.waqi.info on 2026-12-11), parsed offline.
import { describe, expect, it } from "vitest";
import { parseStation, parseStationsInBox, safeHttpUrl, waqiNumber, type WaqiError } from "./waqi.ts";

const BOX = { minLat: 43.8, minLng: 18.25, maxLat: 43.9, maxLng: 18.48 };

const feed = (data: Record<string, unknown>) => ({
  status: "ok",
  data: {
    aqi: 96,
    idx: 9272,
    attributions: [
      { url: "http://www.fhmzbih.gov.ba/", name: "Federalni Hidrometeorološki Zavod", logo: "x.png" },
      { url: "https://waqi.info/", name: "World Air Quality Index Project" },
    ],
    city: { geo: [43.848324, 18.363396], name: "Sarajevo Otoka, Bosnia Herzegovina", url: "https://aqicn.org/city/bosnia-herzegovina/sarajevo/otoka", location: "" },
    dominentpol: "pm25",
    iaqi: { co: { v: 1.6 }, dew: { v: 2 }, h: { v: 100 }, no2: { v: 17.3 }, o3: { v: 11 }, p: { v: 1004 }, pm10: { v: 33 }, pm25: { v: 96 }, so2: { v: 14.2 }, t: { v: 2 }, w: { v: 1.5 } },
    time: { s: "2026-12-11 11:00:00", tz: "+01:00", v: 1796986800, iso: "2026-12-11T11:00:00+01:00" },
    forecast: { daily: {} },
    debug: { sync: "2026-12-11T19:07:57+09:00" },
    ...data,
  },
});

const caught = (fn: () => unknown) => {
  try {
    fn();
  } catch (err) {
    return err as WaqiError;
  }
  throw new Error("expected an error");
};

describe("WAQI answers (Phase 14.2)", () => {
  it("T-AIR-02 reads a station: index, pollutants without weather, time with its offset, attributions", () => {
    const s = parseStation(feed({}));
    expect(s).toEqual({
      uid: 9272,
      name: "Sarajevo Otoka, Bosnia Herzegovina",
      url: "https://aqicn.org/city/bosnia-herzegovina/sarajevo/otoka",
      lat: 43.848324,
      lng: 18.363396,
      aqi: 96,
      dominantPollutant: "pm25",
      pollutants: { pm25: 96, pm10: 33, no2: 17.3, o3: 11, so2: 14.2, co: 1.6 },
      // 11:00 at +01:00, not time.v (local time written as UTC).
      measuredAt: new Date("2026-12-11T10:00:00.000Z"),
      attributions: [
        { name: "Federalni Hidrometeorološki Zavod", url: "http://www.fhmzbih.gov.ba/" },
        { name: "World Air Quality Index Project", url: "https://waqi.info/" },
      ],
    });
  });

  it('T-AIR-02 treats "-" and missing values as no value, and refuses unsafe links', () => {
    const s = parseStation(
      feed({
        aqi: "-",
        dominentpol: "",
        iaqi: { pm25: { v: "-" }, pm10: { v: "41" }, no2: {} },
        time: { s: "2026-12-11 11:00:00" },
        city: { geo: [43.85, 18.36], name: "Bez vrijednosti", url: "javascript:alert(1)" },
        attributions: [{ name: "Agencija", url: "javascript:alert(1)" }, { name: "", url: "https://a.ba" }, { url: "https://b.ba" }],
      }),
    );
    expect(s.aqi).toBeNull();
    expect(s.dominantPollutant).toBeNull();
    expect(s.pollutants).toEqual({ pm10: 41 });
    // A time without an offset would have to be guessed: none.
    expect(s.measuredAt).toBeNull();
    expect(s.url).toBeNull();
    expect(s.attributions).toEqual([{ name: "Agencija", url: null }]);
    expect(waqiNumber("-")).toBeNull();
    expect(waqiNumber("")).toBeNull();
    expect(waqiNumber(-3)).toBeNull();
    expect(waqiNumber("12.5")).toBe(12.5);
    expect(safeHttpUrl("data:text/html,x")).toBeNull();
  });

  it("T-AIR-02 lists only stations inside the box, once each", () => {
    const refs = parseStationsInBox(
      {
        status: "ok",
        data: [
          { lat: 43.848324, lon: 18.363396, uid: 9272, aqi: "96", station: { name: "Sarajevo Otoka", time: "2026-12-11T19:00:00+09:00" } },
          { lat: 43.848324, lon: 18.363396, uid: 9272, aqi: "96", station: { name: "Sarajevo Otoka", time: "2026-12-11T19:00:00+09:00" } },
          { lat: 43.99, lon: 18.18, uid: 12656, aqi: "230", station: { name: "Izvan okvira", time: "2026-12-11T18:00:00+09:00" } },
          { lat: "x", lon: 18.3, uid: 1 },
        ],
      },
      BOX,
    );
    expect(refs).toEqual([{ uid: 9272, lat: 43.848324, lng: 18.363396 }]);
    expect(parseStationsInBox({ status: "ok", data: [] }, BOX)).toEqual([]);
  });

  it("T-AIR-03 reads the errors WAQI sends with HTTP 200", () => {
    expect(caught(() => parseStationsInBox({ status: "error", data: "Invalid key" }, BOX)).code).toBe("invalid_key");
    expect(caught(() => parseStation({ status: "error", data: "Over quota" })).code).toBe("over_quota");
    expect(caught(() => parseStation({ status: "ok", data: { status: "error", msg: "Unknown ID" } })).code).toBe("unknown_station");
    expect(caught(() => parseStation({ status: "error", data: "Something else" })).code).toBe("error_answer");
    expect(caught(() => parseStation({ nothing: true })).code).toBe("bad_answer");
    expect(caught(() => parseStation(feed({ city: { name: "Bez položaja" } }))).code).toBe("bad_answer");
    expect(caught(() => parseStationsInBox({ status: "ok", data: { status: "error", msg: "Unknown ID" } }, BOX)).code).toBe("unknown_station");
  });
});
