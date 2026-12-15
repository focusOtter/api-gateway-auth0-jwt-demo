# Live webinar flow

A compact sequence for demonstrating the stack in roughly 10 minutes.

## 0. Before going live

- Deploy the stack and copy `ApiUrl`.
- Put both M2M client secrets in an uncommitted `.env`.
- Run `scripts/demo.sh` once as a smoke test.
- Keep two terminals ready: one for curl output, one for `lib/api-gateway-auth0-jwt-stack.ts`.
- Do not show the client secrets. Access tokens are sensitive too; clear or blur them if the recording will be public.

## 1. Establish the shape — 1 minute

Say: "This is not a Lambda authorizer. The HTTP API has a native JWT authorizer pointed at Auth0. Lambda only runs after the gateway accepts the call."

Show the architecture diagram, then the route table in the README.

## 2. Public versus protected — 1 minute

```sh
curl -i "$API_URL/public"
curl -i "$API_URL/items"
```

Expected: public `200`; protected `401`.

Talking point: the second call never reaches Lambda. There is no application code making that first decision.

## 3. Mint a machine token — 2 minutes

```sh
TOKEN=$(scripts/get-token.sh)
printf '%s' "$TOKEN" | node scripts/decode-jwt.mjs
auth_config() { printf 'header = "Authorization: Bearer %s"\n' "$1"; }
```

Point at:

- `iss`: `https://demo-showcase.us.auth0.com/`
- `aud`: `https://reinvent-webinar-api.focusotter.com`
- `scope`: `read:items write:items`
- `exp`: token lifetime

Talking point: the audience is an API identifier, not necessarily a browsable URL. The API is the intended recipient of this token.

## 4. Read with the token — 1 minute

```sh
curl -i --config <(auth_config "$TOKEN") "$API_URL/items"
```

Expected `200` with the otter inventory and the machine client's `sub`.

Talking point: Lambda receives validated claims at `requestContext.authorizer.jwt.claims`; it does not need JWKS or signature-verification code.

## 5. Write with the token — 1 minute

```sh
curl -i -X POST \
  --config <(auth_config "$TOKEN") \
  -H 'content-type: application/json' \
  --data '{"name":"Ruby","species":"river otter","favoriteSnack":"clam"}' \
  "$API_URL/items"
```

Expected `201`, with `persisted: false`.

Talking point: the stateless response is deliberate. Adding a database would make the demo bigger without making the authorization boundary clearer.

## 6. Valid token, wrong permission — 2 minutes

```sh
READ_ONLY_TOKEN=$(scripts/get-token.sh read-only)
curl -i -X POST \
  --config <(auth_config "$READ_ONLY_TOKEN") \
  -H 'content-type: application/json' \
  --data '{"name":"Scout"}' \
  "$API_URL/items"
```

Expected `403`.

Talking point: this is the difference between authentication and authorization. The token is real; the permission is insufficient.

## 7. Land the CDK takeaway — 2 minutes

Open `lib/api-gateway-auth0-jwt-stack.ts` and highlight:

```ts
new HttpJwtAuthorizer('Auth0Jwt', issuer, { jwtAudience: [audience] })
authorizationScopes: ['read:items']
authorizationScopes: ['write:items']
```

Close with: "The security rule is infrastructure-readable. You can see which routes are public, which need a token, and which need a scope before reading any Lambda code."

## Fallback if Auth0 or AWS is unavailable

Run:

```sh
npm test
npm run synth
```

The tests prove the intended route table and authorizer configuration locally, but they do not prove live Auth0/AWS behavior. Say that explicitly rather than presenting unit tests as an end-to-end substitute.
