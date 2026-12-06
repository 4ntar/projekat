#!/usr/bin/env bash
# Smoke test for a running production container (CI job "docker", docs/OPERATIONS.md §6).
#   bash scripts/docker-smoke.sh http://localhost:10000
# Waits until the API is ready, then checks the same-origin web app, its headers and the demo data.
# The container must run with an https APP_ORIGIN (as in production), so HSTS is expected.
set -euo pipefail

BASE="${1:?usage: docker-smoke.sh <base URL>}"
fail() { echo "FAIL: $*" >&2; exit 1; }
headers() { curl -fsS -o /dev/null -D - "$BASE$1" | tr -d '\r'; }

echo "Waiting for $BASE/api/health/ready (provisioning, migrations and the first seed run first)"
for _ in $(seq 1 90); do
  if curl -fsS -o /dev/null "$BASE/api/health/ready" 2>/dev/null; then ready=1; break; fi
  sleep 2
done
[ "${ready:-0}" = 1 ] || fail "the API did not become ready within 3 minutes"

page="$(headers /prijava)"
grep -qi '^content-type: text/html' <<<"$page" || fail "/prijava is not the web app"
grep -qi "^content-security-policy: .*script-src 'self'" <<<"$page" || fail "the web app has no CSP"
grep -qi '^strict-transport-security: ' <<<"$page" || fail "no HSTS on an https origin"
grep -qi '^cache-control: no-cache' <<<"$page" || fail "index.html must revalidate"

asset="$(curl -fsS "$BASE/" | grep -o '/assets/[^"]*\.js' | head -n 1)"
[ -n "$asset" ] || fail "index.html references no script under /assets/"
grep -qi '^cache-control: public, max-age=31536000, immutable' <<<"$(headers "$asset")" || fail "$asset is not cached as immutable"

api="$(headers /api/v1/meta)"
grep -qi "^content-security-policy: default-src 'none'" <<<"$api" || fail "the API lost its own CSP"
curl -fsS "$BASE/api/v1/meta" | grep -q '"demoMode":true' || fail "DEMO_MODE is not on"

cities="$(curl -fsS "$BASE/api/v1/cities")"
grep -q '"slug":"sarajevo"' <<<"$cities" || fail "the demo seed did not run (no Sarajevo)"

status="$(curl -s -o /dev/null -w '%{http_code}' "$BASE/media/reports/00000000-0000-0000-0000-000000000000/640.webp")"
[ "$status" = 404 ] || fail "a missing media file answered $status, not 404"

echo "OK: web app, headers, API and demo data"
