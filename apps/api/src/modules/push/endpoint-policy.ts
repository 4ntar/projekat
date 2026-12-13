// Which push endpoints the API will post to (docs/SECURITY.md §15, ADR 028). A subscription's endpoint
// comes from the browser, i.e. from the client: without this allowlist the server could be made to send
// requests anywhere (SSRF). Only https on the default port at the known push services: Google (Chrome,
// Edge on Android, Opera, Samsung Internet), Mozilla (Firefox), Apple (Safari) and Microsoft (Edge on
// Windows). Tests add a local mock service by host:port; configuration refuses that in production.

const EXACT_HOSTS = new Set(["fcm.googleapis.com", "updates.push.services.mozilla.com"]);
/** One label under these: web.push.apple.com, wns2-par02p.notify.windows.com. */
const ONE_LABEL_UNDER = [/^[a-z0-9-]+\.push\.apple\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];

export function pushEndpointAllowed(endpoint: string, testHosts: readonly string[] = []): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.username || url.password || url.hash) return false;
  if (testHosts.length > 0 && testHosts.includes(url.host.toLowerCase()) && (url.protocol === "http:" || url.protocol === "https:")) return true;
  if (url.protocol !== "https:" || url.port !== "") return false;
  const host = url.hostname.toLowerCase();
  return EXACT_HOSTS.has(host) || ONE_LABEL_UNDER.some((re) => re.test(host));
}
