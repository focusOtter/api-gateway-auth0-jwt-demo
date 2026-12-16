import type { APIGatewayProxyEvent, APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResult } from 'aws-lambda';
import { randomUUID } from 'node:crypto';

export type DemoEvent = APIGatewayProxyEvent | APIGatewayProxyEventV2WithJWTAuthorizer;

const items = [
  { id: 'miso', name: 'Miso', species: 'sea otter', favoriteSnack: 'clam' },
  { id: 'poppy', name: 'Poppy', species: 'river otter', favoriteSnack: 'crayfish' },
  { id: 'kelp', name: 'Kelp', species: 'sea otter', favoriteSnack: 'urchin' },
];

const headers = {
  'content-type': 'application/json',
  'cache-control': 'no-store',
};

export const json = (statusCode: number, body: unknown, corsHeaders: Record<string, string> = {}): APIGatewayProxyResult => ({
  statusCode,
  headers: { ...headers, ...corsHeaders },
  body: JSON.stringify(body),
});

const corsHeadersOf = (event: DemoEvent): Record<string, string> => {
  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);
  if (allowedOrigins.length === 0) return {};
  const requestOrigin = event.headers?.origin ?? event.headers?.Origin;
  return {
    'access-control-allow-origin': requestOrigin && allowedOrigins.includes(requestOrigin) ? requestOrigin : allowedOrigins[0],
    vary: 'Origin',
  };
};

const claimsOf = (event: DemoEvent): Record<string, unknown> => {
  const authorizer = event.requestContext.authorizer as Record<string, any> | undefined;
  const nested = authorizer?.jwt?.claims ?? authorizer?.claims;
  if (nested && typeof nested === 'object') return nested as Record<string, unknown>;
  return (authorizer ?? {}) as Record<string, unknown>;
};

const routeKeyOf = (event: DemoEvent): string => {
  if ('routeKey' in event) return event.routeKey;
  return `${event.httpMethod} ${event.resource}`;
};

const stringClaim = (claims: Record<string, unknown>, name: string): string | undefined => {
  const value = claims[name];
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.filter(item => typeof item === 'string').join(' ');
  return undefined;
};

const callerOf = (event: DemoEvent): string | undefined => stringClaim(claimsOf(event), 'sub');

const parseBody = (event: DemoEvent): unknown => {
  const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : event.body ?? '';
  return JSON.parse(raw);
};

const requireName = (body: unknown): string | undefined => {
  if (!body || typeof body !== 'object' || !('name' in body)) return undefined;
  const name = body.name;
  if (typeof name !== 'string') return undefined;
  const trimmed = name.trim();
  return trimmed.length > 0 && trimmed.length <= 80 ? trimmed : undefined;
};

export const handler = async (event: DemoEvent): Promise<APIGatewayProxyResult> => {
  const claims = claimsOf(event);
  const subject = callerOf(event);
  const scope = stringClaim(claims, 'scope') ?? stringClaim(claims, 'scp') ?? '';
  const routeKey = routeKeyOf(event);
  const respond = (statusCode: number, body: unknown) => json(statusCode, body, corsHeadersOf(event));

  switch (routeKey) {
    case 'GET /public':
      return respond(200, {
        message: 'Public otter facts are open water. No token required.',
        fact: 'Sea otters hold paws while resting so they do not drift apart.',
      });

    case 'GET /auth/context':
      return respond(200, {
        message: 'API Gateway validated this access token before invoking Lambda.',
        caller: subject,
        issuer: stringClaim(claims, 'iss'),
        audience: claims.aud,
        scopes: scope.split(' ').filter(Boolean),
        claims,
      });

    case 'GET /items':
      return respond(200, {
        items,
        caller: subject,
        authorization: 'read:items accepted by API Gateway',
      });

    case 'POST /items': {
      let body: unknown;
      try {
        body = parseBody(event);
      } catch {
        return respond(400, { error: 'Send a JSON object with a non-empty name string.' });
      }
      const name = requireName(body);
      if (!name) return respond(400, { error: 'name must be a non-empty string of at most 80 characters.' });
      const candidate = body as Record<string, unknown>;
      return respond(201, {
        message: `${name} passed the write:items checkpoint.`,
        received: {
          id: randomUUID(),
          name,
          species: typeof candidate.species === 'string' ? candidate.species : 'otter',
          favoriteSnack: typeof candidate.favoriteSnack === 'string' ? candidate.favoriteSnack : 'clam',
        },
        caller: subject,
        persisted: false,
        note: 'This webinar demo intentionally keeps data stateless so the security boundary stays in focus.',
      });
    }

    default:
      return respond(404, { error: `No demo route exists for ${routeKey}.` });
  }
};
