import { Buffer } from 'node:buffer';
import type { DemoResult, Step } from './steps';

const clientIds = {
  'read-only': 'KVHmTmttDKDnQyQcn8tT2QcpnIPsP6oG',
  'read-write': 'R4TnXvRnHWrD5Ev0vV2PQr4jOFlHS6Fi',
};

type TokenProfile = keyof typeof clientIds;

const defaultApiUrls = {
  http: 'https://qq205cdwi4.execute-api.us-east-2.amazonaws.com',
  rest: 'https://arnwivznd1.execute-api.us-east-2.amazonaws.com/demo/',
};

export type ApiKind = keyof typeof defaultApiUrls;

function apiUrlFor(api: ApiKind) {
  const configured = api === 'http'
    ? process.env.DEMO_HTTP_API_URL || process.env.DEMO_API_URL
    : process.env.DEMO_REST_API_URL;
  return (configured || defaultApiUrls[api]).replace(/\/$/, '');
}
type Token = { value: string; expiresAt: number };
const tokens = new Map<TokenProfile, Token>();
const pendingTokens = new Map<TokenProfile, Promise<Token>>();

export class DemoError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function pick(segment: string, keys: readonly string[]): Record<string, unknown> {
  const value: unknown = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid JWT object');
  return Object.fromEntries(Object.entries(value).filter(([key, val]) => keys.includes(key) && (
    typeof val === 'string' || typeof val === 'number' ||
    (key === 'aud' && Array.isArray(val) && val.every(item => typeof item === 'string'))
  )));
}

export function decodeJwt(token: string) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts.every(part => /^[\w-]+$/.test(part))) throw new Error('Invalid JWT format');
    return {
      jwtHeader: pick(parts[0], ['alg', 'typ', 'kid']),
      jwtClaims: pick(parts[1], ['iss', 'aud', 'scope', 'sub', 'iat', 'exp', 'gty']),
    };
  } catch {
    throw new DemoError(502, 'Auth0 did not return a decodable JWT.');
  }
}

async function requestToken(profile: TokenProfile, fetcher: typeof fetch): Promise<Token> {
  const readOnly = profile === 'read-only';
  const clientId = (readOnly ? process.env.AUTH0_READ_ONLY_CLIENT_ID : process.env.AUTH0_M2M_CLIENT_ID) || clientIds[profile];
  const clientSecret = readOnly ? process.env.AUTH0_READ_ONLY_CLIENT_SECRET : process.env.AUTH0_M2M_CLIENT_SECRET;
  if (!clientSecret) throw new DemoError(503, 'This token profile is not configured on the demo server.');

  try {
    const domain = process.env.AUTH0_DOMAIN || 'demo-showcase.us.auth0.com';
    const startedAt = Date.now();
    const response = await fetcher(`https://${domain}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret,
        audience: process.env.AUTH0_AUDIENCE || 'https://reinvent-webinar-api.focusotter.com',
      }),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Token request failed');
    const data = await response.json();
    if (typeof data?.access_token !== 'string') throw new Error('Missing access token');
    decodeJwt(data.access_token);
    const ttl = Number.isFinite(data.expires_in) ? data.expires_in : 0;
    return { value: data.access_token, expiresAt: startedAt + (ttl - 60) * 1000 };
  } catch (error) {
    if (error instanceof DemoError) throw error;
    throw new DemoError(502, 'Could not obtain a demo token from Auth0.');
  }
}

async function getToken(profile: TokenProfile, fetcher: typeof fetch) {
  const cached = tokens.get(profile);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  let pending = pendingTokens.get(profile);
  if (!pending) {
    pending = requestToken(profile, fetcher).then(token => {
      tokens.set(profile, token);
      return token;
    }).finally(() => pendingTokens.delete(profile));
    pendingTokens.set(profile, pending);
  }
  return (await pending).value;
}

function redact(value: unknown, sensitive: string[]): unknown {
  if (typeof value === 'string') {
    return sensitive.reduce((text, secret) => text.replaceAll(secret, '[redacted]'), value);
  }
  if (Array.isArray(value)) return value.map(item => redact(item, sensitive));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [redact(key, sensitive), redact(item, sensitive)]));
  }
  return value;
}

function parseBody(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function runDemo(step: Step, api: ApiKind = 'http', fetcher: typeof fetch = fetch): Promise<DemoResult> {
  const token = step.tokenProfile === 'none' ? null : await getToken(step.tokenProfile, fetcher);
  const decoded = token ? decodeJwt(token) : { jwtHeader: null, jwtClaims: null };
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const body = step.method === 'POST'
    ? JSON.stringify(step.id === 'write-allowed'
      ? { name: 'Ruby', species: 'river otter', favoriteSnack: 'clam' }
      : { name: 'Scout', species: 'river otter', favoriteSnack: 'crayfish' })
    : undefined;
  if (body) headers.set('Content-Type', 'application/json');

  const startedAt = performance.now();
  let response: Response;
  let text: string;
  try {
    response = await fetcher(`${apiUrlFor(api)}${step.path}`, {
      method: step.method, headers, body, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
    });
    text = await response.text();
  } catch {
    throw new DemoError(502, 'Could not reach the demo API Gateway.');
  }

  const sensitive = [
    token,
    token?.split('.')[2],
    process.env.AUTH0_M2M_CLIENT_SECRET,
    process.env.AUTH0_READ_ONLY_CLIENT_SECRET,
  ].filter((item): item is string => Boolean(item));

  return {
    step: step.id,
    method: step.method,
    path: step.path,
    expectedStatus: step.expectedStatus,
    status: response.status,
    latencyMs: Math.round(performance.now() - startedAt),
    tokenProfile: step.tokenProfile,
    jwtHeader: redact(decoded.jwtHeader, sensitive) as DemoResult['jwtHeader'],
    jwtClaims: redact(decoded.jwtClaims, sensitive) as DemoResult['jwtClaims'],
    responseBody: redact(parseBody(text), sensitive),
  };
}
