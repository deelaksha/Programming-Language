#!/usr/bin/env node
// Binary to Hardware execution service: compiles and traces untrusted C programs in disposable
// sandbox containers. It runs on a dedicated Linux VM with Docker; the web app (for example on
// Vercel) calls it over HTTPS with a shared bearer token. No dependencies: `node server.mjs`.
//
//   GET  /health  → { ok, reason, image, limits, active }       (no authentication)
//   POST /run     → { ok: true, result, ms } | { ok: false, error }  (Authorization: Bearer <token>)
//
// Environment: B2H_EXEC_TOKEN (required), B2H_EXEC_HOST (127.0.0.1), B2H_EXEC_PORT (8787),
// B2H_RATE_PER_MIN (per client, 12), B2H_RATE_GLOBAL_PER_MIN (90), plus runner.mjs's variables.
import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { BadRequest, BusyError, CancelledError, IMAGE, LIMITS, activeRuns, health, runInSandbox, sweepStale, validate } from './runner.mjs';

const TOKEN = process.env.B2H_EXEC_TOKEN || '';
const HOST = process.env.B2H_EXEC_HOST || '127.0.0.1';
const PORT = Number(process.env.B2H_EXEC_PORT || 8787);
const PER_MIN = Number(process.env.B2H_RATE_PER_MIN || 12);
const GLOBAL_PER_MIN = Number(process.env.B2H_RATE_GLOBAL_PER_MIN || 90);
const MAX_BODY = 96 * 1024;

if (TOKEN.length < 24) {
  console.error('B2H_EXEC_TOKEN must be set to a random secret of at least 24 characters (for example: openssl rand -hex 32).');
  process.exit(1);
}
const tokenBuf = Buffer.from(TOKEN);
const authorized = h => { const b = Buffer.from(String(h || '').replace(/^Bearer\s+/i, '')); return b.length === tokenBuf.length && timingSafeEqual(b, tokenBuf); };

// sliding one-minute windows, per client and global
const hits = new Map(); let globalHits = [];
function allow(client) {
  const now = Date.now(), cut = now - 60_000;
  globalHits = globalHits.filter(t => t > cut);
  const l = (hits.get(client) ?? []).filter(t => t > cut);
  if (l.length >= PER_MIN || globalHits.length >= GLOBAL_PER_MIN) { hits.set(client, l); return false; }
  l.push(now); hits.set(client, l); globalHits.push(now); return true;
}
setInterval(() => { const cut = Date.now() - 60_000; for (const [k, l] of hits) if (!l.some(t => t > cut)) hits.delete(k); }, 60_000).unref();

const send = (res, status, obj, extra = {}) => {
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra });
  res.end(JSON.stringify(obj));
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (req.method === 'GET' && url.pathname === '/health') {
    const h = await health();
    return send(res, h.ok ? 200 : 503, { ok: h.ok, reason: h.reason, image: LIMITS.isolation === 'docker' ? IMAGE : null, limits: LIMITS, active: activeRuns() });
  }
  if (url.pathname !== '/run') return send(res, 404, { ok: false, error: 'Not found.' });
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Use POST.' }, { allow: 'POST' });
  if (!authorized(req.headers.authorization)) return send(res, 401, { ok: false, error: 'Unauthorized.' });
  // the web app forwards the learner's address; it is trusted only because the caller holds the token
  const client = String(req.headers['x-b2h-client'] || req.socket.remoteAddress || '?').slice(0, 64);
  if (!allow(client)) return send(res, 429, { ok: false, error: 'Too many runs in the last minute. Wait a moment and try again.' }, { 'retry-after': '20' });

  let body = ''; let size = 0;
  try {
    for await (const chunk of req) { size += chunk.length; if (size > MAX_BODY) throw new BadRequest('Request body too large.'); body += chunk; }
  } catch (e) { return send(res, e instanceof BadRequest ? 413 : 400, { ok: false, error: e.message }); }

  let input;
  try { input = validate(JSON.parse(body)); }
  catch (e) { return send(res, 400, { ok: false, error: e instanceof BadRequest ? e.message : 'Invalid JSON body.' }); }

  // the caller hung up (the learner pressed Stop or closed the page): remove the container
  const ac = new AbortController();
  res.on('close', () => { if (!res.writableEnded) ac.abort(); });
  const t0 = Date.now();
  try {
    const result = await runInSandbox(input, ac.signal);
    send(res, 200, { ok: true, result, ms: Date.now() - t0 });
  } catch (e) {
    const status = e instanceof BusyError ? 429 : e instanceof CancelledError ? 499 : 500;
    send(res, status, { ok: false, error: e.message });
  }
  console.log(JSON.stringify({ t: new Date().toISOString(), client: client.replace(/\d+$/, 'x'), ms: Date.now() - t0, bytes: size }));
});
server.requestTimeout = 60_000;
server.headersTimeout = 10_000;

await sweepStale();
server.listen(PORT, HOST, () => console.log(`b2h exec service on http://${HOST}:${PORT} (image ${IMAGE})`));
const stop = () => server.close(() => process.exit(0));
process.on('SIGTERM', stop); process.on('SIGINT', stop);
