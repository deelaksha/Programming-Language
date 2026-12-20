import { NextResponse } from 'next/server';
import { BadRequest, BusyError, CancelledError, UpstreamError, backendHealth, runProgram, validate } from '@/lib/real/runner';
import type { RealResponse } from '@/lib/real/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET() {
  const h = await backendHealth();
  return NextResponse.json(h, { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: Request) {
  let input;
  try { input = validate(await req.json()); }
  catch (e) { return NextResponse.json<RealResponse>({ ok: false, error: e instanceof BadRequest ? e.message : 'Invalid JSON body.' }, { status: 400 }); }
  const h = await backendHealth();
  if (!h.available) return NextResponse.json<RealResponse>({ ok: false, error: `Real execution is unavailable: ${h.reason}.`, unavailable: true }, { status: 503 });
  const client = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'local';
  const t0 = Date.now();
  try {
    const result = await runProgram(input, req.signal, client);
    return NextResponse.json<RealResponse>({ ok: true, result, ms: Date.now() - t0 });
  } catch (e) {
    const status = e instanceof BusyError ? 429 : e instanceof CancelledError ? 499 : e instanceof UpstreamError ? e.status : 500;
    return NextResponse.json<RealResponse>({ ok: false, error: (e as Error).message }, { status });
  }
}
