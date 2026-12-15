#!/usr/bin/env bash
set -euo pipefail

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

AUTH0_ISSUER="${AUTH0_ISSUER:-https://demo-showcase.us.auth0.com/}"
AUTH0_AUDIENCE="${AUTH0_AUDIENCE:-https://reinvent-webinar-api.focusotter.com}"
AUTH0_CLIENT_ID="${AUTH0_CLIENT_ID:-R4TnXvRnHWrD5Ev0vV2PQr4jOFlHS6Fi}"
: "${AUTH0_CLIENT_SECRET:?Set AUTH0_CLIENT_SECRET for the M2M test client. Never commit it.}"

if [[ "$AUTH0_ISSUER" != */ ]]; then
  echo "AUTH0_ISSUER must end with a trailing slash" >&2
  exit 1
fi

response=$(curl -sS --request POST \
  --url "${AUTH0_ISSUER}oauth/token" \
  --header 'content-type: application/x-www-form-urlencoded' \
  --data-urlencode grant_type=client_credentials \
  --data-urlencode "client_id=${AUTH0_CLIENT_ID}" \
  --data-urlencode "client_secret=${AUTH0_CLIENT_SECRET}" \
  --data-urlencode "audience=${AUTH0_AUDIENCE}" \
  --data-urlencode "scope=${AUTH0_SCOPE:-read:items write:items}")

node -e '
const body = process.argv[1];
let payload;
try { payload = JSON.parse(body); } catch {
  console.error("Auth0 returned a non-JSON response");
  process.exit(1);
}
if (!payload.access_token) {
  console.error(payload.error_description || payload.error || "Auth0 did not return an access token");
  process.exit(1);
}
process.stdout.write(payload.access_token);
' "$response"
