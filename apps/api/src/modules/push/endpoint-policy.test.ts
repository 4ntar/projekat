// The push-service allowlist (SSRF guard, docs/SECURITY.md §15).
import { describe, expect, it } from "vitest";
import { pushEndpointAllowed } from "./endpoint-policy.ts";

describe("push endpoint allowlist", () => {
  it("T-PUSH-03: accepts the endpoints the four browser push services hand out", () => {
    for (const endpoint of [
      "https://fcm.googleapis.com/fcm/send/dpH5lCsTSSM:APA91bHqjZxM0VImWWqDRN7U0a3AycjUf4O-byuxb_wJsKRaKvV_iKw56s16ekq6FUqoCF7k2nICUpd8fHPxVTgqLunFsXz5RP_KGBQ",
      "https://fcm.googleapis.com/wp/e8lKs3Cz1rY:APA91bG4",
      "https://updates.push.services.mozilla.com/wpush/v2/gAAAAABnXo",
      "https://web.push.apple.com/QGz2rJx1ZbQ",
      "https://wns2-par02p.notify.windows.com/w/?token=BQYAAAB",
    ]) {
      expect(pushEndpointAllowed(endpoint), endpoint).toBe(true);
    }
  });

  it("T-PUSH-03: refuses everything else: other hosts, look-alikes, http, other ports, credentials", () => {
    for (const endpoint of [
      "https://example.com/push",
      "https://fcm.googleapis.com.evil.test/fcm/send/x",
      "https://evilfcm.googleapis.com/fcm/send/x",
      "https://a.b.push.apple.com/x",
      "https://push.apple.com/x",
      "https://notify.windows.com/w/x",
      "http://fcm.googleapis.com/fcm/send/x",
      "https://fcm.googleapis.com:8443/fcm/send/x",
      "https://user:pw@fcm.googleapis.com/fcm/send/x",
      "https://fcm.googleapis.com/fcm/send/x#frag",
      "https://127.0.0.1/push",
      "http://localhost:4100/api/v1/admin",
      "https://169.254.169.254/latest/meta-data",
      "file:///etc/passwd",
      "not a url",
    ]) {
      expect(pushEndpointAllowed(endpoint), endpoint).toBe(false);
    }
  });

  it("T-PUSH-03: a test host is allowed only by its exact host:port", () => {
    expect(pushEndpointAllowed("http://127.0.0.1:4196/push/abc", ["127.0.0.1:4196"])).toBe(true);
    expect(pushEndpointAllowed("http://127.0.0.1:4197/push/abc", ["127.0.0.1:4196"])).toBe(false);
    expect(pushEndpointAllowed("http://127.0.0.1:4196/push/abc")).toBe(false);
  });
});
