'use client';

import { useState } from 'react';
import { steps, type DemoResult, type Step } from '../lib/steps';
import { RiverMark } from './marks';

type Run = { id: Step['id']; result?: DemoResult; error?: string };

function tone(status: number, expectedStatus: number) {
  return status !== expectedStatus ? 'unexpected' : status < 400 ? 'success' : 'gate';
}

function Json({ value }: { value: unknown }) {
  return <pre>{typeof value === 'string' ? value : JSON.stringify(value, null, 2)}</pre>;
}

export default function Home() {
  const [api, setApi] = useState<'http' | 'rest'>('http');
  const [run, setRun] = useState<Run>();
  const [statuses, setStatuses] = useState<Partial<Record<Step['id'], number>>>({});
  const active = steps.find(step => step.id === run?.id);
  const busy = Boolean(run && !run.result && !run.error);
  const result = run?.result;

  async function trigger(id: Step['id']) {
    setRun({ id });
    setStatuses(previous => ({ ...previous, [id]: undefined }));
    try {
      const response = await fetch('/api/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: id, api }),
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) {
        setRun({ id, error: typeof data?.error === 'string' ? data.error : 'The demo server could not complete the request.' });
        return;
      }
      const result = data as DemoResult;
      setRun({ id, result });
      setStatuses(previous => ({ ...previous, [id]: result.status }));
    } catch {
      setRun({ id, error: 'Connection interrupted. Try this step again.' });
    }
  }

  return (
    <main className="shell">
      <header className="nav">
        <div className="brand"><RiverMark /><span>OTTER OPS <span className="brand-dot">·</span> DEMO 1</span></div>
        <span className="region">AWS <span> / </span> US-EAST-2</span>
      </header>

      <section className="hero" aria-labelledby="hero-title">
        <div>
          <p className="eyebrow"><span /> THE RIVER CHECKPOINT</p>
          <h1 id="hero-title">Little paws. <em>Checked tokens.</em></h1>
          <p className="intro">Run five live requests through either the simpler HTTP API or the feature-rich REST API. Both use the same Auth0 JWT authorizer boundary before Lambda runs.</p>
        </div>
        <div className="river-card" aria-hidden="true">
          <div className="river-line" />
          <RiverMark kind="reed" className="reed" />
          <RiverMark className="floating-otter" />
          <span className="checkpoint">JWT CHECKPOINT</span>
        </div>
      </section>

      <div className="flow" aria-label="Request path">
        <span>01 <b>Next.js server</b></span><span aria-hidden="true">→</span>
        <span>02 <b>Auth0 token</b></span><span aria-hidden="true">→</span>
        <span>03 <b>API Gateway</b></span><span aria-hidden="true">→</span>
        <span>04 <b>Lambda</b></span>
      </div>

      <div className="console-grid">
        <section className="card" aria-labelledby="steps-heading">
          <div className="section-heading">
            <div><p className="eyebrow">LIVE REQUESTS</p><h2 id="steps-heading">Run the demo</h2></div>
            <label className="api-picker">Gateway
              <select aria-label="API Gateway type" value={api} disabled={busy} onChange={event => {
                setApi(event.target.value as 'http' | 'rest');
                setRun(undefined);
                setStatuses({});
              }}>
                <option value="http">HTTP API · simpler</option>
                <option value="rest">REST API · more features</option>
              </select>
            </label>
          </div>
          <ol className="step-list">
            {steps.map((step, index) => {
              const status = statuses[step.id];
              return (
                <li key={step.id}>
                  <button type="button" className="step" aria-pressed={active?.id === step.id} disabled={busy} onClick={() => void trigger(step.id)}>
                    <span className="step-number">{String(index + 1).padStart(2, '0')}</span>
                    <span className="step-info">
                      <strong>{step.title}</strong>
                      <span><code>{step.method} {step.path}</code> <span className="scope">· {step.scope}</span></span>
                    </span>
                    <span className="step-codes">
                      {status !== undefined && <span className={`badge ${tone(status, step.expectedStatus)}`}>Live {status}</span>}
                      <span className="badge expected">Exp. {step.expectedStatus}</span>
                    </span>
                    <span className="arrow" aria-hidden="true">→</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="terminal" aria-labelledby="inspector-heading">
          <div className="terminal-bar">
            <h2 id="inspector-heading"><i /> LIVE INSPECTOR</h2>
            <span>SERVER → GATEWAY</span>
          </div>
          <div className="terminal-content" aria-live="polite">
            {!run && <div className="terminal-empty"><span aria-hidden="true">›_</span><p>Run a step to inspect its HTTP status, decoded JWT fields, and live response.</p></div>}
            {busy && <p className="terminal-message">Running {active?.method} {active?.path}…</p>}
            {run?.error && <p className="terminal-message error">{run.error}</p>}
            {result && <>
              <div className="request-line">
                <strong className={`badge ${tone(result.status, result.expectedStatus)}`}>HTTP {result.status}</strong>
                <span>{result.method} {result.path}</span>
                <span className="latency">{result.latencyMs} ms</span>
              </div>
              <p className="result-note">{result.status !== result.expectedStatus
                ? `Expected HTTP ${result.expectedStatus} for this step.`
                : result.status === 401 || result.status === 403 ? 'Blocked by API Gateway before Lambda.' : 'Request reached Lambda.'}</p>
              {result.jwtClaims ? (
                <div className="jwt-fields">
                  <div className="terminal-field"><h3>Decoded JWT header</h3><Json value={result.jwtHeader} /></div>
                  <div className="terminal-field"><h3>Decoded JWT claims</h3><Json value={result.jwtClaims} /></div>
                </div>
              ) : <p className="no-token">No token sent.</p>}
              <div className="terminal-field">
                <h3>Live {result.status < 300 ? 'Lambda' : 'API Gateway'} response</h3>
                {result.responseBody === null ? <p className="empty-response">Empty response body.</p> : <Json value={result.responseBody} />}
              </div>
            </>}
          </div>
          <p className="terminal-foot">Client secrets, raw JWTs, and signatures stay server-side.</p>
        </section>
      </div>
    </main>
  );
}
