import { describe, expect, it } from "vitest";
import { cleanText, createRateGate, formatAddress } from "./geocoder.ts";

describe("createRateGate", () => {
  it("spaces calls one interval apart and refuses callers that would wait too long", async () => {
    let now = 0;
    const waits: number[] = [];
    const acquire = createRateGate({ intervalMs: 1000, maxWaitMs: 3000, now: () => now, sleep: async (ms) => void waits.push(ms) });
    for (let i = 0; i < 4; i += 1) await acquire(); // slots at 0, 1000, 2000, 3000
    expect(waits).toEqual([1000, 2000, 3000]);
    await expect(acquire()).rejects.toMatchObject({ status: 503, code: "GEOCODER_BUSY" });
    now = 2500; // time passes: the next free slot (4000) is 1.5 s away again
    await acquire();
    expect(waits.at(-1)).toBe(1500);
  });

  it("lets a call through immediately when the budget is free", async () => {
    let now = 10_000;
    const waits: number[] = [];
    const acquire = createRateGate({ intervalMs: 1000, maxWaitMs: 3000, now: () => now, sleep: async (ms) => void waits.push(ms) });
    await acquire();
    now = 12_000;
    await acquire();
    expect(waits).toEqual([]);
  });
});

describe("provider text handling", () => {
  it("strips tags, control and bidi characters and caps the length", () => {
    const rlo = String.fromCharCode(0x202e); // right-to-left override (spoofing)
    expect(cleanText(`<b>Titova</b>${rlo} 12${String.fromCharCode(7)}`, 200)).toBe("Titova 12");
    expect(cleanText("a".repeat(300), 200)).toHaveLength(200);
  });

  it("builds short addresses from the parts, falling back to the display name", () => {
    const place = { lat: 43.8, lon: 18.4, display_name: "5, Ferhadija, Stari Grad, Sarajevo, Bosna i Hercegovina" };
    expect(formatAddress({ ...place, address: { road: "Ferhadija", house_number: "5", suburb: "Stari Grad", city: "Sarajevo" } }, false)).toBe("Ferhadija 5, Stari Grad");
    expect(formatAddress({ ...place, address: { road: "Ferhadija", city: "Sarajevo" } }, true)).toBe("Ferhadija, Sarajevo");
    expect(formatAddress({ ...place, name: "Vijećnica", address: { suburb: "Stari Grad" } }, false)).toBe("Vijećnica, Stari Grad");
    expect(formatAddress(place, false)).toBe(place.display_name);
  });
});
