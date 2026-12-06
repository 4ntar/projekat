import { describe, expect, it } from "vitest";
import { isLocalNetworkOrigin } from "./request-guards.ts";

describe("local-network origins (accepted in development only, docs/SECURITY.md §4)", () => {
  it("T-CSRF-07 loopback and private IPv4 hosts count; public hosts and look-alikes do not", () => {
    const local = [
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://[::1]:5173",
      "http://app.localhost:5173",
      "http://192.168.1.20:5173",
      "http://10.0.0.7:5173",
      "http://172.16.0.1:5173",
      "https://172.31.255.254",
    ];
    for (const origin of local) expect(isLocalNetworkOrigin(origin), origin).toBe(true);
    const foreign = [
      "https://evil.example",
      "http://8.8.8.8",
      "http://172.15.0.1",
      "http://172.32.0.1",
      "http://192.169.1.1",
      "http://192.168.1.20.nip.io",
      "http://localhost.evil.example",
      "ftp://192.168.1.20",
      "null",
      "not a url",
    ];
    for (const origin of foreign) expect(isLocalNetworkOrigin(origin), origin).toBe(false);
  });
});
