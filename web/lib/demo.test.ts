import { Buffer } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { POST } from '../app/api/demo/route';

const readSecret = 'private-read-credential';
const writeSecret = 'private-write-credential';
const signature = 'private-jwt-signature';
const tokenUrl = 'https://demo-showcase.us.auth0.com/oauth/token';
const apiUrl = 'https://qq205cdwi4.execute-api.us-east-2.amazonaws.com';
const audience = 'https://reinvent-webinar-api.focusotter.com';

function tokenFor(scope: string) {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return [
    encode({ alg: 'RS256', typ: 'JWT', kid: 'webinar-key', jku: 'https://ignore.example' }),
    encode({ iss: 'https://demo-showcase.us.auth0.com/', aud: [audience], scope, sub: 'webinar@clients', exp: 2000, ignored: 'do not return' }),
    signature,
  ].join('.');
}

function request(step: unknown, api?: 'http' | 'rest') {
  return new Request('http://localhost/api/demo', { method: 'POST', body: JSON.stringify({ step, api }) });
}

describe('POST /api/demo', () => {
  let handle: typeof POST;
  const upstream = vi.fn<typeof fetch>();

  beforeEach(async () => {
    vi.resetModules();
    upstream.mockReset();
    vi.stubGlobal('fetch', upstream);
    vi.stubEnv('AUTH0_READ_ONLY_CLIENT_SECRET', readSecret);
    vi.stubEnv('AUTH0_M2M_CLIENT_SECRET', writeSecret);
    vi.stubEnv('DEMO_API_URL', '');
    vi.stubEnv('DEMO_HTTP_API_URL', '');
    vi.stubEnv('DEMO_REST_API_URL', '');
    vi.stubEnv('AUTH0_DOMAIN', '');
    vi.stubEnv('AUTH0_AUDIENCE', '');
    vi.stubEnv('AUTH0_READ_ONLY_CLIENT_ID', '');
    vi.stubEnv('AUTH0_M2M_CLIENT_ID', '');
    ({ POST: handle } = await import('../app/api/demo/route'));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each([
    { step: 'public', method: 'GET', path: '/public', status: 200, profile: 'none' },
    { step: 'unauth', method: 'GET', path: '/items', status: 401, profile: 'none' },
    { step: 'read', method: 'GET', path: '/items', status: 200, profile: 'read-only' },
    { step: 'write-forbidden', method: 'POST', path: '/items', status: 403, profile: 'read-only', body: { name: 'Scout', species: 'river otter', favoriteSnack: 'crayfish' } },
    { step: 'write-allowed', method: 'POST', path: '/items', status: 201, profile: 'read-write', body: { name: 'Ruby', species: 'river otter', favoriteSnack: 'clam' } },
  ])('runs $step with the intended authorization and returns the upstream HTTP $status', async ({ step, method, path, status, profile, body }) => {
    const readOnly = profile === 'read-only';
    const scope = readOnly ? 'read:items' : 'read:items write:items';
    const token = tokenFor(scope);
    if (profile !== 'none') upstream.mockResolvedValueOnce(Response.json({ access_token: token, expires_in: 600 }));
    upstream.mockResolvedValueOnce(Response.json({ message: 'Live upstream result' }, { status }));

    const response = await handle(request(step));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const result = await response.json();
    expect(result).toEqual({
      step, method, path, status, expectedStatus: status,
      latencyMs: expect.any(Number),
      tokenProfile: profile,
      jwtHeader: profile === 'none' ? null : { alg: 'RS256', typ: 'JWT', kid: 'webinar-key' },
      jwtClaims: profile === 'none' ? null : { iss: 'https://demo-showcase.us.auth0.com/', aud: [audience], scope, sub: 'webinar@clients', exp: 2000 },
      responseBody: { message: 'Live upstream result' },
    });
    expect(upstream).toHaveBeenCalledTimes(profile === 'none' ? 1 : 2);
    if (profile !== 'none') {
      const [url, options] = upstream.mock.calls[0];
      expect(url).toBe(tokenUrl);
      expect(options?.method).toBe('POST');
      expect(JSON.parse(String(options?.body))).toEqual({
        grant_type: 'client_credentials',
        client_id: readOnly ? 'KVHmTmttDKDnQyQcn8tT2QcpnIPsP6oG' : 'R4TnXvRnHWrD5Ev0vV2PQr4jOFlHS6Fi',
        client_secret: readOnly ? readSecret : writeSecret,
        audience,
      });
    }
    const [url, options] = upstream.mock.calls.at(-1)!;
    expect(url).toBe(apiUrl + path);
    expect(options?.method).toBe(method);
    expect(new Headers(options?.headers).get('authorization')).toBe(profile === 'none' ? null : `Bearer ${token}`);
    expect(options?.body).toBe(body ? JSON.stringify(body) : undefined);
  });


  it('runs the same public step against the REST API stage URL when selected', async () => {
    upstream.mockResolvedValueOnce(Response.json({ message: 'REST result' }));

    const response = await handle(request('public', 'rest'));
    expect(response.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(upstream.mock.calls[0][0]).toBe('https://arnwivznd1.execute-api.us-east-2.amazonaws.com/demo/public');
  });

  it('redacts credentials and the raw token and signature from reflected data', async () => {
    const token = tokenFor('read:items');
    upstream.mockResolvedValueOnce(Response.json({ access_token: token, expires_in: 600 }));
    upstream.mockResolvedValueOnce(Response.json({
      nested: [{ [signature]: token }, `Bearer ${token}`, readSecret, writeSecret],
    }));

    const response = await handle(request('read'));
    const body = await response.text();
    for (const sensitive of [token, signature, readSecret, writeSecret]) expect(body).not.toContain(sensitive);
    expect(JSON.parse(body).responseBody.nested).toEqual([
      { '[redacted]': '[redacted]' }, 'Bearer [redacted]', '[redacted]', '[redacted]',
    ]);
  });

  it('reuses a token until one minute before expiry', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const token = tokenFor('read:items');
    upstream.mockImplementation(async url => String(url) === tokenUrl
      ? Response.json({ access_token: token, expires_in: 120 })
      : Response.json({}));

    await handle(request('read'));
    vi.setSystemTime(59000);
    await handle(request('write-forbidden'));
    vi.setSystemTime(60000);
    await handle(request('read'));

    expect(upstream.mock.calls.map(([url]) => url)).toEqual([
      tokenUrl, apiUrl + '/items', apiUrl + '/items', tokenUrl, apiUrl + '/items',
    ]);
  });

  it('keeps unexpected upstream statuses and handles plain text and empty bodies', async () => {
    upstream.mockResolvedValueOnce(new Response('Gateway unavailable', { status: 503 }));
    upstream.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect((await handle(request('public'))).json()).resolves.toMatchObject({
      status: 503, expectedStatus: 200, responseBody: 'Gateway unavailable',
    });
    await expect((await handle(request('public'))).json()).resolves.toMatchObject({
      status: 204, responseBody: null,
    });
  });

  it('rejects unknown steps and malformed requests without fetching', async () => {
    expect((await handle(request('https://example.com'))).status).toBe(400);
    const malformed = new Request('http://localhost/api/demo', { method: 'POST', body: '{' });
    expect((await handle(malformed)).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('does not substitute a write-capable token for missing read-only credentials', async () => {
    vi.stubEnv('AUTH0_READ_ONLY_CLIENT_SECRET', '');
    expect((await handle(request('read'))).status).toBe(503);
    expect((await handle(request('write-forbidden'))).status).toBe(503);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('hides Auth0 errors and retries the token request on the next run', async () => {
    upstream.mockResolvedValueOnce(Response.json({ error: readSecret }, { status: 401 }));
    upstream.mockResolvedValueOnce(Response.json({ access_token: 'malformed-jwt', expires_in: 600 }));
    upstream.mockResolvedValueOnce(Response.json({ access_token: tokenFor('read:items'), expires_in: 600 }));
    upstream.mockResolvedValueOnce(Response.json({}));

    const failed = await handle(request('read'));
    expect(failed.status).toBe(502);
    expect(await failed.json()).toEqual({ error: 'Could not obtain a demo token from Auth0.' });
    const malformed = await handle(request('read'));
    expect(malformed.status).toBe(502);
    expect(await malformed.json()).toEqual({ error: 'Auth0 did not return a decodable JWT.' });
    expect((await handle(request('read'))).status).toBe(200);
    expect(upstream.mock.calls.map(([url]) => url)).toEqual([tokenUrl, tokenUrl, tokenUrl, apiUrl + '/items']);
  });

  it('hides upstream connection error details', async () => {
    upstream.mockRejectedValueOnce(new Error(writeSecret));
    const response = await handle(request('public'));
    expect(response.status).toBe(502);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ error: 'Could not reach the demo API Gateway.' });
  });
});
