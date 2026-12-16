import { DemoError, runDemo } from '../../../lib/demo';
import { steps } from '../../../lib/steps';

export const runtime = 'nodejs';

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const id = body && typeof body === 'object' && 'step' in body ? body.step : null;
  const api = body && typeof body === 'object' && 'api' in body && body.api === 'rest' ? 'rest' as const : 'http' as const;
  const step = steps.find(item => item.id === id);
  if (!step) return json({ error: 'Choose one of the five demo steps.' }, 400);

  try {
    return json(await runDemo(step, api));
  } catch (error) {
    if (error instanceof DemoError) return json({ error: error.message }, error.status);
    return json({ error: 'The demo request could not be completed.' }, 500);
  }
}
