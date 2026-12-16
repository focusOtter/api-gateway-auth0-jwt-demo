# Live webinar flow

A compact sequence for demonstrating the HTTP API versus REST API comparison in roughly 12 minutes.

## 0. Before going live

- Deploy the stack and copy both `HttpApiUrl` and `RestApiUrl`.
- Put both M2M client secrets in an uncommitted `.env` or in `web/.env.local`.
- Run `scripts/demo.sh` once against each API URL as a smoke test.
- Open the live console in `web/` and confirm the **Gateway** selector switches between **HTTP API · simpler** and **REST API · more features**.
- Keep two views ready: the terminal/console and `lib/api-gateway-auth0-jwt-stack.ts`.
- Do not show the client secrets. Access tokens are sensitive too; clear or blur them if the recording will be public.

## 1. Establish the shape — 1 minute

Say: "This is not a Lambda authorizer. Both API Gateway API types have native JWT authorizer support pointed at the same Auth0 issuer and audience. Lambda only runs after the gateway accepts the call."

Show the architecture diagram, then the route table in the README.

## 2. Frame the product choice — 2 minutes

Slide-ready comparison:

| HTTP API | REST API |
| --- | --- |
| Simpler API surface | Broader API Gateway feature set |
| Lower per-request pricing posture | Higher per-request pricing posture |
| Less configuration for common proxy APIs | Usage plans, API keys, request validation, caching and deeper integration controls |
| Best default when its features are enough | Best when API-management features justify the cost |
| Native JWT authorizers have been the simple path | Native JWT authorizers are the new release being demonstrated |

Say: "The token rules are intentionally identical. The decision is which API Gateway product surface you want around those rules."

## 3. Public versus protected — 1 minute

Use either API first. For the HTTP API:

```sh
export API_URL="$HTTP_API_URL"
curl -i "$API_URL/public"
curl -i "$API_URL/items"
```

For the REST API, remember the stage path:

```sh
export API_URL="$REST_API_URL" # ends in /demo
curl -i "$API_URL/public"
curl -i "$API_URL/items"
```

Expected: public `200`; protected `401` in both cases.

Talking point: the second call never reaches Lambda. There is no application code making that first decision.

## 4. Mint a machine token — 2 minutes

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

Talking point: the audience is an API identifier, not necessarily a browsable URL. Both API Gateway API types are validating the same token contract.

## 5. Read with the token through both gateways — 2 minutes

```sh
curl -i --config <(auth_config "$TOKEN") "$HTTP_API_URL/items"
curl -i --config <(auth_config "$TOKEN") "$REST_API_URL/items"
```

Expected `200` in both cases with the otter inventory and the machine client's `sub`.

Talking point: Lambda receives validated claims after the gateway decision; it does not need JWKS or signature-verification code. The handler normalizes HTTP API and REST API proxy-event shapes, so the same small function can serve both front doors.

## 6. Write with the token — 1 minute

```sh
curl -i -X POST \
  --config <(auth_config "$TOKEN") \
  -H 'content-type: application/json' \
  --data '{"name":"Ruby","species":"river otter","favoriteSnack":"clam"}' \
  "$API_URL/items"
```

Expected `201`, with `persisted: false`.

Talking point: the stateless response is deliberate. Adding a database would make the demo bigger without making the authorization boundary clearer.

## 7. Valid token, wrong permission — 2 minutes

```sh
READ_ONLY_TOKEN=$(scripts/get-token.sh read-only)
curl -i -X POST \
  --config <(auth_config "$READ_ONLY_TOKEN") \
  -H 'content-type: application/json' \
  --data '{"name":"Scout"}' \
  "$API_URL/items"
```

Expected `403`.

Talking point: this is the difference between authentication and authorization. The token is real; the permission is insufficient. Repeat against the other API type if time permits — the status code is the same because the token contract and route scopes are the same.

## 8. Land the side-by-side CDK takeaway — 2 minutes

Open `lib/api-gateway-auth0-jwt-stack.ts` and highlight the adjacent sections.

HTTP API:

```ts
new HttpJwtAuthorizer('Auth0Jwt', issuer, {
  authorizerName: 'auth0-jwt',
  jwtAudience: [audience],
});
```

REST API:

```ts
new apigateway.CfnAuthorizer(this, 'Auth0RestJwt', {
  type: 'JWT',
  identitySource: 'method.request.header.Authorization',
  jwtConfiguration: {
    defaultAlgorithms: ['RS256'],
    issuers: [{ issuer, audiences: [audience] }],
  },
});
```

Then point at the scope wiring:

```ts
authorizationScopes: ['read:items'] // HTTP API route
authorizationScopes: ['write:items'] // HTTP API route

cfnMethod.authorizationScopes = ['read:items']; // REST API method
cfnMethod.authorizationScopes = ['write:items']; // REST API method
```

Close with: "The security rule is infrastructure-readable in both variants. You can see which operations are public, which need a token, and which need a scope before reading any Lambda code. The choice is cost and simplicity versus API-management feature depth."

## Fallback if Auth0 or AWS is unavailable

Run:

```sh
npm test
npm run synth
cd web && npm test
```

The tests prove the intended route table, authorizer configuration, and console targeting locally, but they do not prove live Auth0/AWS behavior. Say that explicitly rather than presenting unit tests as an end-to-end substitute.
