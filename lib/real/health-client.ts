'use client';
import { useEffect, useState } from 'react';
import type { ExecHealth } from './types';

// One health request per page load, shared by every workspace and badge on the page.
let check: Promise<ExecHealth> | null = null;
export function execHealth(): Promise<ExecHealth> {
  check ??= fetch('/api/run', { cache: 'no-store' }).then(r => r.json() as Promise<ExecHealth>)
    .catch(() => ({ available: false, backend: 'none', reason: 'the web server did not answer the health check' } as ExecHealth));
  return check;
}
/** Re-checks after a failure (for example when a run reports the service is unreachable). */
export function recheckExecHealth() { check = null; return execHealth(); }

export function useExecHealth(): ExecHealth | null {
  const [h, setH] = useState<ExecHealth | null>(null);
  useEffect(() => { let on = true; execHealth().then(x => { if (on) setH(x); }); return () => { on = false; }; }, []);
  return h;
}
