#!/usr/bin/env bash
set -euo pipefail

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

API_URL="${1:-${API_URL:-}}"
if [[ -z "$API_URL" ]]; then
  echo "Usage: API_URL=https://api-id.execute-api.region.amazonaws.com scripts/demo.sh" >&2
  echo "   or: scripts/demo.sh https://api-id.execute-api.region.amazonaws.com" >&2
  exit 1
fi
API_URL="${API_URL%/}"

if [[ -z "${TOKEN:-}" ]]; then
  TOKEN="$(scripts/get-token.sh)"
fi

request() {
  local label="$1"
  shift
  printf '\n\033[1m%s\033[0m\n' "$label"
  curl -sS -w '\nHTTP %{http_code}\n' "$@"
}

request '1. Public route — no token' \
  "$API_URL/public"

request '2. Protected route without a token — expect 401' \
  "$API_URL/items"

printf '\n\033[1m3. Machine token claims — decoded locally, not verified again\033[0m\n'
node scripts/decode-jwt.mjs "$TOKEN" | sed -n '1,28p'

request '4. Read items with read:items — expect 200' \
  -H "Authorization: Bearer $TOKEN" \
  "$API_URL/items"

request '5. Write an item with write:items — expect 201' \
  -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  --data '{"name":"Ruby","species":"river otter","favoriteSnack":"clam"}' \
  "$API_URL/items"

printf '\nTo demonstrate 403, use scripts/get-token.sh read-only and repeat step 5 with that token.\n'
