import 'server-only';
import type { RealRequest, RealResult } from './types';
import * as local from '../../exec-service/runner.mjs';

// Where Real-mode programs run:
//  - remote: B2H_EXEC_URL points at the execution service (exec-service/server.mjs on a sandbox VM).
//    This is the production setup: the web host (for example Vercel) never runs Docker or student code.
//  - local:  Docker on this machine, for development (`next dev` with the sandbox image built).
//  - none:   neither is available; the UI says so and offers simulation or a recorded run.
const REMOTE = (process.env.B2H_EXEC_URL || '').replace(/\/+$/, '');
const TOKEN = process.env.B2H_EXEC_TOKEN || '';
const LOCAL_ALLOWED = !process.env.VERCEL && process.env.B2H_LOCAL_DOCKER !== '0';

export type Backend = 'remote' | 'local' | 'none';
export interface Health { available: boolean; backend: Backend; reason: string; limits?: typeof local.LIMITS }
export { BadRequest, BusyError, CancelledError, validate } from '../../exec-service/runner.mjs';

let cached: { at: number; h: Health } | null = null;
export async function backendHealth(): Promise<Health> {
  if (cached && Date.now() - cached.at < 15_000) return cached.h;
  let h: Health;
  if (REMOTE) {
    try {
      const r = await fetch(`${REMOTE}/health`, { signal: AbortSignal.timeout(4000), cache: 'no-store' });
      const j = await r.json() as { ok: boolean; reason?: string; limits?: typeof local.LIMITS };
      h = { available: !!j.ok && !!TOKEN, backend: 'remote', reason: !TOKEN ? 'B2H_EXEC_TOKEN is not configured on the web server' : j.ok ? '' : `the execution service reports: ${j.reason}`, limits: j.limits };
    } catch (e) {
      h = { available: false, backend: 'remote', reason: `the execution service is not responding (${(e as Error).name === 'TimeoutError' ? 'timed out' : (e as Error).message})` };
    }
  } else if (LOCAL_ALLOWED) {
    const l = await local.health();
    h = { available: l.ok, backend: l.ok ? 'local' : 'none', reason: l.reason, limits: local.LIMITS };
  } else {
    h = { available: false, backend: 'none', reason: 'no execution service is configured for this deployment' };
  }
  cached = { at: Date.now(), h };
  return h;
}

export class UpstreamError extends Error { constructor(msg: string, public status: number) { super(msg); } }

export async function runProgram(req: RealRequest, signal: AbortSignal, client: string): Promise<RealResult> {
  if (REMOTE) {
    let r: Response;
    try {
      r = await fetch(`${REMOTE}/run`, {
        method: 'POST', signal, cache: 'no-store',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}`, 'x-b2h-client': client },
        body: JSON.stringify(req),
      });
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw new local.CancelledError('Run cancelled.');
      cached = null;
      throw new UpstreamError('The execution service could not be reached.', 503);
    }
    const j = await r.json().catch(() => null) as { ok: boolean; result?: RealResult; error?: string } | null;
    if (!j) throw new UpstreamError(`The execution service returned an unreadable response (HTTP ${r.status}).`, 502);
    if (!j.ok) throw new UpstreamError(j.error ?? 'Run failed.', r.status);
    return j.result!;
  }
  if (!LOCAL_ALLOWED) throw new UpstreamError('No execution service is configured for this deployment.', 503);
  return local.runInSandbox(req, signal);
}
