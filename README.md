# API Gateway + Auth0 JWT authorizer demo

**Little paws. Checked tokens.** A standalone AWS CDK demo of an Amazon API Gateway **HTTP API** protected by an **Auth0 JWT authorizer**. It is intentionally small enough to open live during a webinar while still showing the security boundary that matters: API Gateway accepts or rejects the call before Lambda runs.

![Architecture: a machine client gets an Auth0 access token, calls API Gateway with the bearer token, and protected routes are checked before Lambda](docs/architecture.png)

[Full-size HTML](docs/architecture.html) · [Vector SVG](docs/architecture.svg) · [Artwork attribution](docs/ATTRIBUTION.md)

## What this demonstrates

| Route | API Gateway authorization | Expected result |
| --- | --- | --- |
| `GET /public` | None | `200` without a token |
| `GET /auth/context` | Valid Auth0 JWT | `200`, with selected token claims |
| `GET /items` | Valid JWT plus `read:items` | `200` with the otter inventory |
| `POST /items` | Valid JWT plus `write:items` | `201` when the body is valid |

The Lambda function does **not** verify the JWT again. API Gateway verifies the RS256 signature against Auth0's JWKS, the issuer, audience and token lifetime, then evaluates any route scopes. Accepted claims arrive at Lambda under `event.requestContext.authorizer.jwt.claims`.

A missing, malformed, expired or otherwise invalid token is rejected with **401**. A valid token that lacks a required route scope is rejected with **403**. Both responses happen before Lambda invocation.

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
lib/api-gateway-auth0-jwt-stack.ts HTTP API, authorizer, routes, Lambda wiring
lambda/handler.ts                  otter-themed route implementation
scripts/get-token.sh               Auth0 client-credentials token helper
scripts/demo.sh                    guided curl walkthrough
scripts/decode-jwt.mjs             local JWT decoder for webinar narration
test/                              handler and CloudFormation assertions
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
```

The tests assert the exact route authorization table, issuer, audience, scopes, CORS configuration, Lambda runtime, and stateless handler behavior.

## Auth0 setup for a fresh tenant

Skip this section when using the already configured `demo-showcase` tenant.

1. In **Auth0 Dashboard → Applications → APIs**, create an API with identifier `https://reinvent-webinar-api.focusotter.com` and signing algorithm **RS256**.
2. On the API's **Permissions** tab, add `read:items` and `write:items`.
3. In **Applications → Applications**, create or select two **Machine to Machine** applications: a read/write demo client and a read-only demo client.
4. Authorize both applications for the API. Grant `read:items` and `write:items` to the read/write client; grant only `read:items` to the read-only client.
5. Copy the client IDs and client secrets. Keep the secrets out of git, tickets, slides and terminal recordings.
6. If an access token does not contain the expected scopes, review the API's RBAC and access-token settings. API Gateway evaluates scopes in the access token's `scope` or `scp` claim.

## Deploy the demo stack

Deploying creates an API Gateway HTTP API, one Node.js 22 Lambda function, its IAM role, and a one-week CloudWatch log group.

```sh
export AWS_REGION=us-east-1

# Once per AWS account/region:
npx cdk bootstrap "aws://$(aws sts get-caller-identity --query Account --output text)/$AWS_REGION"

npm run synth
npm run deploy
```

CDK prints `ApiGatewayAuth0JwtDemoStack.ApiUrl`. Because the webinar Auth0 values are already in `cdk.json`, no Auth0 environment variables are needed for the default deployment.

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

The Next.js app in `web/` runs the five live webinar steps against the deployed
`us-east-2` API. It shows the status, selected decoded JWT fields, and the
Lambda or API Gateway response without returning OAuth credentials to the browser.

Use Node.js 22, then run:

```sh
cd web
npm ci
cp .env.example .env.local
# Set the two Auth0 client secrets in .env.local.
npm run dev
```

Open [localhost:3000](http://localhost:3000). For Vercel, set the project root
to `web` and configure the two secrets as server-side environment variables.
The other variables in [`web/.env.example`](web/.env.example) are optional overrides.

### Terminal walkthrough

Create a local `.env` from the example and fill in only the two secrets:

```sh
cp .env.example .env
$EDITOR .env
```

Then set the deployed API URL and run the walkthrough:

```sh
export API_URL='https://your-api-id.execute-api.us-east-1.amazonaws.com'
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

The key wiring in [`lib/api-gateway-auth0-jwt-stack.ts`](lib/api-gateway-auth0-jwt-stack.ts) is:

```ts
const authorizer = new HttpJwtAuthorizer('Auth0Jwt', issuer, {
  authorizerName: 'auth0-jwt',
  jwtAudience: [audience],
});

api.addRoutes({ path: '/public', methods: [HttpMethod.GET], integration });
api.addRoutes({ path: '/items', methods: [HttpMethod.GET], integration, authorizer, authorizationScopes: ['read:items'] });
api.addRoutes({ path: '/items', methods: [HttpMethod.POST], integration, authorizer, authorizationScopes: ['write:items'] });
```

That small surface is the talk track:

- the public route deliberately has no authorizer;
- the JWT authorizer is attached at the route level;
- read and write permissions differ by route;
- Lambda is an enforcement beneficiary, not the first enforcement point.

CORS is also configured, but it is not authentication. CORS tells browsers whether an origin may make or read a cross-origin request. The JWT authorizer authenticates the bearer token and authorizes scopes independently.

## Webinar flow

Use [`docs/webinar-flow.md`](docs/webinar-flow.md) for a compact live-demo sequence with talking points, expected status codes and fallback explanations.

## Clean up

```sh
npm run destroy
```

This removes the stack resources. It does not remove the shared CDK bootstrap stack, which may be used by other CDK applications in the same account/region.

## References

- [Control access to HTTP APIs with JWT authorizers](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html)
- [HTTP API route authorization scopes](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-access-control-oauth.html)
- [AWS CDK API Gateway v2](https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.aws_apigatewayv2-readme.html)
- [Auth0: register APIs](https://auth0.com/docs/get-started/apis)
- [Auth0: client credentials flow](https://auth0.com/docs/get-started/authentication-and-authorization-flow/client-credentials-flow)
