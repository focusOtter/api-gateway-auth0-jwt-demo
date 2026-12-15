export const steps = [
  { id: 'public', title: 'Public route', method: 'GET', path: '/public', expectedStatus: 200, tokenProfile: 'none', scope: 'No token required' },
  { id: 'unauth', title: 'Missing credentials', method: 'GET', path: '/items', expectedStatus: 401, tokenProfile: 'none', scope: 'No token sent' },
  { id: 'read', title: 'Read items', method: 'GET', path: '/items', expectedStatus: 200, tokenProfile: 'read-only', scope: 'read:items' },
  { id: 'write-forbidden', title: 'Write without permission', method: 'POST', path: '/items', expectedStatus: 403, tokenProfile: 'read-only', scope: 'read:items only' },
  { id: 'write-allowed', title: 'Write with permission', method: 'POST', path: '/items', expectedStatus: 201, tokenProfile: 'read-write', scope: 'read:items write:items' },
] as const;

export type Step = (typeof steps)[number];

export type DemoResult = {
  step: Step['id'];
  method: Step['method'];
  path: Step['path'];
  expectedStatus: Step['expectedStatus'];
  status: number;
  latencyMs: number;
  tokenProfile: Step['tokenProfile'];
  jwtHeader: Record<string, unknown> | null;
  jwtClaims: Record<string, unknown> | null;
  responseBody: unknown;
};
