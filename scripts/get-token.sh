#!/usr/bin/env bash
set -euo pipefail

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

profile="${1:-read-write}"
if [[ "$profile" != "read-write" && "$profile" != "read-only" ]]; then
  echo "Usage: scripts/get-token.sh [read-write|read-only]" >&2
  exit 1
fi

AUTH0_ISSUER="${AUTH0_ISSUER:-https://demo-showcase.us.auth0.com/}"
AUTH0_AUDIENCE="${AUTH0_AUDIENCE:-https://reinvent-webinar-api.focusotter.com}"

if [[ "$profile" == "read-only" ]]; then
  client_id="${AUTH0_READ_ONLY_CLIENT_ID:-KVHmTmttDKDnQyQcn8tT2QcpnIPsP6oG}"
  client_secret="${AUTH0_READ_ONLY_CLIENT_SECRET:-}"
  default_scope='read:items'
  secret_name='AUTH0_READ_ONLY_CLIENT_SECRET'
else
  client_id="${AUTH0_READ_WRITE_CLIENT_ID:-${AUTH0_CLIENT_ID:-R4TnXvRnHWrD5Ev0vV2PQr4jOFlHS6Fi}}"
  client_secret="${AUTH0_READ_WRITE_CLIENT_SECRET:-${AUTH0_CLIENT_SECRET:-}}"
  default_scope='read:items write:items'
  secret_name='AUTH0_READ_WRITE_CLIENT_SECRET'
fi

if [[ -z "$client_secret" ]]; then
  echo "Set $secret_name for the $profile M2M test client. Never commit it." >&2
  exit 1
fi

if [[ "$AUTH0_ISSUER" != */ ]]; then
  echo "AUTH0_ISSUER must end with a trailing slash" >&2
  exit 1
fi

response=$(curl -sS --request POST \
  --url "${AUTH0_ISSUER}oauth/token" \
  --header 'content-type: application/x-www-form-urlencoded' \
  --data-urlencode grant_type=client_credentials \
  --data-urlencode "client_id=${client_id}" \
  --data-urlencode "client_secret=${client_secret}" \
  --data-urlencode "audience=${AUTH0_AUDIENCE}" \
  --data-urlencode "scope=${AUTH0_SCOPE:-$default_scope}")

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
