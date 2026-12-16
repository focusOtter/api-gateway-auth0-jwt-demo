# API Gateway + Auth0 JWT authorizer demo

**Little paws. Checked tokens.** A standalone AWS CDK demo that shows the same Auth0-secured routes behind two Amazon API Gateway front doors:

1. an **HTTP API** JWT authorizer — the simpler, lower-cost path teams have used for years;
2. a **REST API** native JWT authorizer — the newer API Gateway release that brings direct JWT validation to the feature-rich REST API surface.

The repository is intentionally small enough to open live during a webinar while still showing the security boundary that matters: API Gateway accepts or rejects the call before Lambda runs.

![Architecture: a machine client gets an Auth0 access token, calls either API Gateway HTTP API or REST API with the bearer token, and protected routes are checked before Lambda](docs/architecture.png)

[Full-size HTML](docs/architecture.html) · [Vector SVG](docs/architecture.svg) · [Artwork attribution](docs/ATTRIBUTION.md)

## What this demonstrates

Both API types expose the same route behavior:

| Route | API Gateway authorization | Expected result |
| --- | --- | --- |
| `GET /public` | None | `200` without a token |
| `GET /auth/context` | Valid Auth0 JWT | `200`, with selected token claims |
| `GET /items` | Valid JWT plus `read:items` | `200` with the otter inventory |
| `POST /items` | Valid JWT plus `write:items` | `201` when the body is valid |

The Lambda function does **not** verify the JWT again. API Gateway verifies the RS256 signature against Auth0's JWKS, the issuer, audience and token lifetime, then evaluates any route scopes. Accepted claims are passed to Lambda in the authorizer context; the handler accepts both HTTP API and REST API proxy-event shapes.

A missing, malformed, expired or otherwise invalid token is rejected with **401**. A valid token that lacks a required route scope is rejected with **403**. Both responses happen before Lambda invocation.

## HTTP API versus REST API

| | HTTP API | REST API |
| --- | --- | --- |
| Best webinar framing | Simpler and lower-cost default | Feature-rich API management surface |
| Pricing posture | Lower per-request price | Higher per-request price; check [current regional pricing](https://aws.amazon.com/api-gateway/pricing/) |
| JWT support | Native JWT authorizers | Native JWT authorizers are the new release highlighted in this demo |
| Feature depth | Focused, streamlined API surface | Broader API Gateway features such as usage plans, API keys, request validation, caching, and deeper integration controls |
| CDK shape in this repo | High-level `HttpJwtAuthorizer` construct | `CfnAuthorizer` with `type: 'JWT'` plus method-level scopes |

Use HTTP APIs when the required feature set fits and cost/simplicity dominate. Use REST APIs when the workload needs API Gateway's broader feature set; the new JWT authorizer means that choice no longer requires a Lambda authorizer just to validate OIDC tokens.

## The code to show live

Open [`lib/api-gateway-auth0-jwt-stack.ts`](lib/api-gateway-auth0-jwt-stack.ts). The two implementations are deliberately adjacent:

- **HTTP API, existing simpler pattern:** the `HttpApi`, `HttpJwtAuthorizer`, and scoped `addRoutes` calls.
- **REST API, new native JWT release:** the `RestApi`, `CfnAuthorizer` with `type: 'JWT'`, `jwtConfiguration`, and the `useRestJwt` helper applying method scopes.

The REST API authorizer uses the same issuer and audience as the HTTP API:

```ts
new apigateway.CfnAuthorizer(this, 'Auth0RestJwt', {
  restApiId: restApi.restApiId,
  name: 'auth0-jwt',
  type: 'JWT',
  identitySource: 'method.request.header.Authorization',
  jwtConfiguration: {
    defaultAlgorithms: ['RS256'],
    issuers: [{ issuer, audiences: [audience] }],
  },
});
```

The contrast to show in the talk is not the token rules — those are intentionally identical — but the API Gateway product choice around them.

## Verified webinar configuration

The repository defaults to the demo tenant values in [`cdk.json`](cdk.json):

| Setting | Value |
| --- | --- |
| Issuer | `https://demo-showcase.us.auth0.com/` |
| Audience | `https://reinvent-webinar-api.focusotter.com` |
| Signing algorithm | `RS256` |
| Scopes | `read:items`, `write:items` |
| M2M read/write client ID | `R4TnXvRnHWrD5Ev0vV2PQr4jOFlHS6Fi` |
| M2M read-only client ID | `KVHmTmttDKDnQyQcn8tT2QcpnIPsP6oG` |

The issuer's trailing slash is significant. The audience is an API identifier, not a URL that has to resolve in a browser. The client secrets are **not** in this repository.

## Prerequisites

- Node.js 22 (`nvm use` reads `.nvmrc`)
- AWS CLI credentials with permission to bootstrap and deploy CDK resources
- Auth0 machine-to-machine applications authorized for the API above: one with both scopes and one read-only client for the 403 comparison
- The M2M client secrets, exported or placed in a local uncommitted `.env`

AWS resources can incur charges. Deploy only into an account and region you intend to use, and destroy the stack when the webinar is done.

## Repository layout

```text
bin/app.ts                         CDK application entry point
lib/api-gateway-auth0-jwt-stack.ts HTTP API + REST API authorizer comparison
lambda/handler.ts                  otter-themed routes for both proxy-event shapes
scripts/get-token.sh               Auth0 client-credentials token helper
scripts/demo.sh                    guided curl walkthrough for either API URL
scripts/decode-jwt.mjs             local JWT decoder for webinar narration
test/                              handler and CloudFormation assertions
web/                               live webinar console with HTTP/REST selector
docs/                              architecture artwork and webinar flow
```

## Validate locally

No AWS credentials or Auth0 secret are needed for these checks:

```sh
nvm use
npm ci
npm run lint
npm test
npm run synth

cd web
npm ci
npm run lint
npm test
```

The backend tests assert the HTTP and REST route authorization tables, issuer, audience, scopes, CORS configuration, Lambda runtime, and stateless handler behavior. The web tests verify that the console can target either API type without exposing secrets to the browser.

## Auth0 setup for a fresh tenant

Skip this section when using the already configured `demo-showcase` tenant.

1. In **Auth0 Dashboard → Applications → APIs**, create an API with identifier `https://reinvent-webinar-api.focusotter.com` and signing algorithm **RS256**.
2. On the API's **Permissions** tab, add `read:items` and `write:items`.
3. In **Applications → Applications**, create or select two **Machine to Machine** applications: a read/write demo client and a read-only demo client.
4. Authorize both applications for the API. Grant `read:items` and `write:items` to the read/write client; grant only `read:items` to the read-only client.
5. Copy the client IDs and client secrets. Keep the secrets out of git, tickets, slides and terminal recordings.
6. If an access token does not contain the expected scopes, review the API's RBAC and access-token settings. API Gateway evaluates scopes in the access token's `scope` or `scp` claim.

## Deploy the demo stack

Deploying creates one HTTP API, one REST API, one shared Node.js 22 Lambda function, its IAM role, and a one-week CloudWatch log group.

```sh
export AWS_REGION=us-east-2

# Once per AWS account/region:
npx cdk bootstrap "aws://$(aws sts get-caller-identity --query Account --output text)/$AWS_REGION"

npm run synth
npm run deploy
```

CDK prints two important outputs:

- `HttpApiUrl` — the simpler HTTP API endpoint;
- `RestApiUrl` — the REST API endpoint, including its stage path such as `/demo/`.

`ApiUrl` is retained as a backward-compatible alias for `HttpApiUrl`. Because the webinar Auth0 values are already in `cdk.json`, no Auth0 environment variables are needed for the default deployment.

To use another tenant or API, override the context values with environment variables before synth/deploy:

```sh
export AUTH0_ISSUER='https://your-tenant.us.auth0.com/'
export AUTH0_AUDIENCE='https://your-api-identifier'
export ALLOWED_ORIGINS='http://localhost:3000'
npm run deploy
```

Environment variables win over `cdk.json` context. `AUTH0_ISSUER` must include `https://` and end in `/`. `ALLOWED_ORIGINS` is comma-separated and matters only for browser clients; curl is not restricted by CORS.

## Run the guided demo

### Browser walkthrough

The Next.js app in `web/` runs the five live webinar steps against either deployed API type. Use the **Gateway** selector to compare HTTP API and REST API behavior. It shows the status, selected decoded JWT fields, and the Lambda or API Gateway response without returning OAuth credentials to the browser.

Use Node.js 22, then run:

```sh
cd web
npm ci
cp .env.example .env.local
# Set the two Auth0 client secrets in .env.local.
npm run dev
```

Open [localhost:3000](http://localhost:3000). For Vercel, set the project root to `web` and configure the two secrets as server-side environment variables. The other variables in [`web/.env.example`](web/.env.example) are optional overrides.

### Terminal walkthrough

Create a local `.env` from the example and fill in only the two secrets:

```sh
cp .env.example .env
$EDITOR .env
```

Then set either deployed API URL and run the walkthrough:

```sh
# HTTP API: no stage path
export API_URL='https://your-http-api-id.execute-api.us-east-2.amazonaws.com'
scripts/demo.sh

# REST API: includes the stage path
export API_URL='https://your-rest-api-id.execute-api.us-east-2.amazonaws.com/demo'
scripts/demo.sh
```

The script:

1. calls `GET /public` without a token and expects `200`;
2. calls `GET /items` without a token and expects `401`;
3. gets a client-credentials token from Auth0 and decodes it locally for narration;
4. reads items with `read:items` and expects `200`;
5. writes an item with `write:items` and expects `201`.

Manual equivalent:

```sh
TOKEN=$(scripts/get-token.sh)
auth_config() { printf 'header = "Authorization: Bearer %s"\n' "$1"; }

curl -i "$API_URL/public"
curl -i "$API_URL/items"
curl -i --config <(auth_config "$TOKEN") "$API_URL/auth/context"
curl -i --config <(auth_config "$TOKEN") "$API_URL/items"
curl -i -X POST \
  --config <(auth_config "$TOKEN") \
  -H 'content-type: application/json' \
  --data '{"name":"Ruby","species":"river otter","favoriteSnack":"clam"}' \
  "$API_URL/items"
```

The Bash process substitution keeps bearer tokens out of curl's process argument list.

### Show the 403 case

Request a token from the separate read-only M2M client (`KVHmTmttDKDnQyQcn8tT2QcpnIPsP6oG`):

```sh
READ_ONLY_TOKEN=$(scripts/get-token.sh read-only)
curl -i -X POST \
  --config <(auth_config "$READ_ONLY_TOKEN") \
  -H 'content-type: application/json' \
  --data '{"name":"Scout"}' \
  "$API_URL/items"
```

The token is valid, but `POST /items` requires `write:items`, so API Gateway returns **403** before Lambda. Using a second client makes the comparison cleaner than relying on tenant-specific down-scoping behavior: one client is authorized for both permissions, the other only for `read:items`.

`POST` responses include `persisted: false`. The function intentionally keeps no database or mutable state so the webinar focus stays on authorization rather than data consistency across Lambda execution environments.

## The CDK security boundary

The HTTP API wiring is deliberately small:

```ts
const authorizer = new HttpJwtAuthorizer('Auth0Jwt', issuer, {
  authorizerName: 'auth0-jwt',
  jwtAudience: [audience],
});

api.addRoutes({ path: '/items', methods: [HttpMethod.GET], integration, authorizer, authorizationScopes: ['read:items'] });
api.addRoutes({ path: '/items', methods: [HttpMethod.POST], integration, authorizer, authorizationScopes: ['write:items'] });
```

The REST API wiring makes the new authorizer type explicit:

```ts
const restAuthorizer = new apigateway.CfnAuthorizer(this, 'Auth0RestJwt', {
  restApiId: restApi.restApiId,
  name: 'auth0-jwt',
  type: 'JWT',
  identitySource: 'method.request.header.Authorization',
  jwtConfiguration: {
    defaultAlgorithms: ['RS256'],
    issuers: [{ issuer, audiences: [audience] }],
  },
});

cfnMethod.authorizationType = 'JWT';
cfnMethod.authorizationScopes = ['read:items'];
```

That small surface is the talk track:

- the public route deliberately has no authorizer;
- the JWT authorizer is attached at the route or method level;
- read and write permissions differ by operation;
- Lambda is an enforcement beneficiary, not the first enforcement point.

CORS is also configured, but it is not authentication. CORS tells browsers whether an origin may make or read a cross-origin request. The JWT authorizer authenticates the bearer token and authorizes scopes independently.

## Webinar flow

Use [`docs/webinar-flow.md`](docs/webinar-flow.md) for a compact live-demo sequence with talking points, expected status codes, side-by-side code moments, and slide-ready comparison bullets.

## Clean up

```sh
npm run destroy
```

This removes the stack resources. It does not remove the shared CDK bootstrap stack, which may be used by other CDK applications in the same account/region.

## References

- [Securing REST APIs with JWT authorizers in Amazon API Gateway](https://aws.amazon.com/blogs/compute/securing-rest-apis-with-jwt-authorizers-in-amazon-api-gateway/)
- [Control access to HTTP APIs with JWT authorizers](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html)
- [HTTP API route authorization scopes](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-access-control-oauth.html)
- [API Gateway pricing](https://aws.amazon.com/api-gateway/pricing/)
- [AWS CDK API Gateway v2](https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.aws_apigatewayv2-readme.html)
- [Auth0: register APIs](https://auth0.com/docs/get-started/apis)
- [Auth0: client credentials flow](https://auth0.com/docs/get-started/authentication-and-authorization-flow/client-credentials-flow)
