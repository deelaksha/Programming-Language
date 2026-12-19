import { NextResponse } from 'next/server';
import { BusyError, IMAGE, LIMITS, runInSandbox, sandboxAvailable } from '@/lib/real/runner';
import type { RealRequest, RealResponse } from '@/lib/real/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STDS = new Set(['c99', 'c11', 'c17', 'c2x']);

export async function GET() {
  return NextResponse.json({ available: await sandboxAvailable(), image: IMAGE, limits: LIMITS });
}

export async function POST(req: Request) {
  let body: Partial<RealRequest>;
  try { body = await req.json(); } catch { return NextResponse.json<RealResponse>({ ok: false, error: 'Invalid JSON body.' }, { status: 400 }); }
  const { code, std = 'c17', sanitize = false, stdin = '' } = body;
  if (typeof code !== 'string' || !code.trim()) return NextResponse.json<RealResponse>({ ok: false, error: 'No source code.' }, { status: 400 });
  if (code.length > 64 * 1024) return NextResponse.json<RealResponse>({ ok: false, error: 'Source is larger than 64 KiB.' }, { status: 413 });
  if (!STDS.has(std)) return NextResponse.json<RealResponse>({ ok: false, error: 'Unsupported C standard.' }, { status: 400 });
  if (typeof stdin !== 'string' || stdin.length > 4096) return NextResponse.json<RealResponse>({ ok: false, error: 'stdin must be at most 4 KiB.' }, { status: 400 });
  const t0 = Date.now();
  try {
    const result = await runInSandbox({ code, std: std as RealRequest['std'], sanitize: !!sanitize, stdin });
    return NextResponse.json<RealResponse>({ ok: true, result, ms: Date.now() - t0 });
  } catch (e) {
    const status = e instanceof BusyError ? 429 : 500;
    return NextResponse.json<RealResponse>({ ok: false, error: (e as Error).message }, { status });
  }
}
