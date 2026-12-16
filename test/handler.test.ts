import { describe, expect, it } from 'vitest';
import { handler, type DemoEvent } from '../lambda/handler';

const eventFor = (routeKey: string, body?: string, claims: Record<string, unknown> = {}): DemoEvent => ({
  routeKey,
  body,
  isBase64Encoded: false,
  requestContext: {
    authorizer: {
      jwt: {
        claims,
        scopes: [],
      },
    },
  },
} as unknown as DemoEvent);

const authClaims = {
  sub: 'auth0|m2m-test-client',
  iss: 'https://demo-showcase.us.auth0.com/',
  aud: 'https://reinvent-webinar-api.focusotter.com',
  scope: 'read:items write:items',
};

const restEventFor = (method: string, resource: string, body?: string, claims: Record<string, unknown> = {}): DemoEvent => ({
  httpMethod: method,
  resource,
  body,
  isBase64Encoded: false,
  requestContext: {
    authorizer: {
      claims,
    },
  },
} as unknown as DemoEvent);

const parse = async (event: DemoEvent) => {
  const response = await handler(event);
  return { statusCode: response.statusCode, body: JSON.parse(String(response.body)) };
};

describe('otter demo handler', () => {
  it('serves the public route without claims', async () => {
    const result = await parse(eventFor('GET /public'));
    expect(result.statusCode).toBe(200);
    expect(result.body.fact).toContain('Sea otters');
  });

  it('returns items with the caller subject', async () => {
    const result = await parse(eventFor('GET /items', undefined, authClaims));
    expect(result.statusCode).toBe(200);
    expect(result.body.caller).toBe(authClaims.sub);
    expect(result.body.items).toHaveLength(3);
  });

  it('exposes normalized token context', async () => {
    const result = await parse(eventFor('GET /auth/context', undefined, authClaims));
    expect(result.statusCode).toBe(200);
    expect(result.body.scopes).toEqual(['read:items', 'write:items']);
    expect(result.body.issuer).toBe(authClaims.iss);
  });

  it('rejects an invalid write body', async () => {
    const result = await parse(eventFor('POST /items', '{"name":""}', authClaims));
    expect(result.statusCode).toBe(400);
  });

  it('accepts a valid write body without pretending to persist it', async () => {
    const result = await parse(eventFor('POST /items', '{"name":"Ruby","species":"river otter"}', authClaims));
    expect(result.statusCode).toBe(201);
    expect(result.body.received.name).toBe('Ruby');
    expect(result.body.persisted).toBe(false);
  });

  it('accepts REST API proxy events with claims nested by the JWT authorizer', async () => {
    const result = await parse(restEventFor('GET', '/items', undefined, authClaims));
    expect(result.statusCode).toBe(200);
    expect(result.body.caller).toBe(authClaims.sub);
    expect(result.body.items).toHaveLength(3);
  });

  it('reflects an allowed browser origin on Lambda responses', async () => {
    process.env.ALLOWED_ORIGINS = 'https://one.example,https://two.example';
    try {
      const event = eventFor('GET /public');
      event.headers = { origin: 'https://two.example' };
      const response = await handler(event);
      expect(response.headers).toMatchObject({
        'access-control-allow-origin': 'https://two.example',
        vary: 'Origin',
      });
    } finally {
      delete process.env.ALLOWED_ORIGINS;
    }
  });

  it('accepts REST API proxy events with flattened authorizer claims', async () => {
    const event = restEventFor('GET', '/items', undefined, authClaims);
    (event.requestContext as { authorizer: Record<string, unknown> }).authorizer = authClaims;
    const result = await parse(event);
    expect(result.statusCode).toBe(200);
    expect(result.body.caller).toBe(authClaims.sub);
  });
});
