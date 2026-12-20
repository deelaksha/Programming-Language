// Runs one untrusted C program in a fresh, disposable Docker container (image built from ../sandbox).
// Shared by the standalone execution service (server.mjs) and by `next dev` on a machine with Docker.
// Plain JavaScript with no dependencies so the service runs with `node server.mjs`.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';

export const IMAGE = process.env.B2H_SANDBOX_IMAGE || 'b2h-sandbox:dev';
/** optional OCI runtime for stronger isolation, for example `runsc` (gVisor) */
const RUNTIME = process.env.B2H_DOCKER_RUNTIME || '';
const MAX_CONCURRENT = Number(process.env.B2H_MAX_CONCURRENT || 2);
const WALL_TIMEOUT_MS = 45_000;
const MAX_STDOUT = 24 * 1024 * 1024;
const MARK = '@@B2H@@';
const STDS = new Set(['c99', 'c11', 'c17', 'c2x']);

export const LIMITS = {
  memory: '256m', cpus: '1', pids: 64, workTmpfs: '16m', wallSeconds: WALL_TIMEOUT_MS / 1000,
  runSeconds: 5, traceSteps: 1500, stepSeconds: 2, sourceBytes: 64 * 1024, stdinBytes: 4096, concurrent: MAX_CONCURRENT,
};

let running = 0;
export const activeRuns = () => running;

export class BusyError extends Error {}
export class CancelledError extends Error {}
export class BadRequest extends Error {}

/** Validates a request body; throws BadRequest with a learner-readable message. */
export function validate(body) {
  const { code, std = 'c17', sanitize = false, stdin = '' } = body ?? {};
  if (typeof code !== 'string' || !code.trim()) throw new BadRequest('No source code.');
  if (Buffer.byteLength(code) > LIMITS.sourceBytes) throw new BadRequest('Source is larger than 64 KiB.');
  if (!STDS.has(std)) throw new BadRequest('Unsupported C standard.');
  if (typeof stdin !== 'string' || Buffer.byteLength(stdin) > LIMITS.stdinBytes) throw new BadRequest('stdin must be at most 4 KiB.');
  return { code, std, sanitize: sanitize === true, stdin };
}

function dockerArgs(name, env) {
  return [
    'run', '-i', '--rm', '--name', name, '--label', 'b2h.sandbox=1',
    ...(RUNTIME ? ['--runtime', RUNTIME] : []),
    '--network', 'none',                       // no network access at all
    '--memory', LIMITS.memory, '--memory-swap', LIMITS.memory,
    '--cpus', LIMITS.cpus, '--pids-limit', String(LIMITS.pids),
    '--read-only',                              // immutable root filesystem
    '--tmpfs', `/work:rw,exec,nosuid,size=${LIMITS.workTmpfs},uid=10001,gid=10001`,
    '--tmpfs', '/tmp:rw,nosuid,size=8m',
    '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
    '--ulimit', 'core=0', '--ulimit', 'nofile=256:256', '--ulimit', 'fsize=16777216',
    '--user', '10001:10001',
    // nothing from the host is mounted: no Docker socket, no credentials, no host paths
    ...Object.entries(env).flatMap(([k, v]) => ['-e', `${k}=${v}`]),
    IMAGE,
  ];
}

function docker(args) {
  return new Promise(res => { const p = spawn('docker', args, { stdio: 'ignore' }); p.on('close', c => res(c ?? 1)); p.on('error', () => res(127)); });
}

/** { ok, reason }: the docker CLI runs, the daemon answers, and the sandbox image exists. */
export async function health() {
  const code = await docker(['image', 'inspect', IMAGE]);
  if (code === 0) return { ok: true, reason: '' };
  if (code === 127) return { ok: false, reason: 'the docker command is not installed on this server' };
  return { ok: false, reason: `the sandbox image ${IMAGE} is missing or the Docker daemon is not reachable` };
}

/** Removes sandbox containers left behind by a crash of an earlier service process. */
export async function sweepStale() {
  await new Promise(res => {
    const p = spawn('docker', ['ps', '-aq', '--filter', 'label=b2h.sandbox=1'], { stdio: ['ignore', 'pipe', 'ignore'] });
    let ids = ''; p.stdout.on('data', d => { ids += d; });
    p.on('error', () => res()); p.on('close', async () => { const l = ids.split(/\s+/).filter(Boolean); if (l.length) await docker(['rm', '-f', ...l]); res(); });
  });
}

/** Runs a validated request. `signal` (AbortSignal) cancels the run and removes its container. */
export async function runInSandbox(req, signal) {
  if (running >= MAX_CONCURRENT) throw new BusyError('The sandbox is busy; try again in a few seconds.');
  if (signal?.aborted) throw new CancelledError('Run cancelled.');
  running++;
  const name = 'b2h-' + randomBytes(6).toString('hex');
  const env = { B2H_STD: req.std ?? 'c17', B2H_SAN: req.sanitize ? '1' : '0' };
  if (req.stdin) env.B2H_STDIN = Buffer.from(req.stdin).toString('base64');
  try {
    return await new Promise((resolve, reject) => {
      const p = spawn('docker', dockerArgs(name, env), { stdio: ['pipe', 'pipe', 'pipe'] });
      let out = ''; let err = ''; let size = 0; let killed = ''; let cancelled = false;
      const kill = why => { if (!killed) { killed = why; docker(['rm', '-f', name]); } };
      const onAbort = () => { cancelled = true; kill('cancelled'); };
      signal?.addEventListener('abort', onAbort, { once: true });
      const timer = setTimeout(() => kill(`the sandbox exceeded its ${LIMITS.wallSeconds}s wall-clock limit`), WALL_TIMEOUT_MS);
      const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); };
      p.stdout.on('data', d => { size += d.length; if (size > MAX_STDOUT) kill('the result exceeded the output size limit'); else out += d.toString(); });
      p.stderr.on('data', d => { if (err.length < 8000) err += d.toString(); });
      p.on('error', e => { done(); reject(new Error(`cannot start docker: ${e.message}`)); });
      p.on('close', () => {
        done();
        if (cancelled) return reject(new CancelledError('Run cancelled.'));
        if (killed) return reject(new Error(`Run stopped: ${killed}.`));
        const i = out.lastIndexOf(MARK);
        if (i < 0) return reject(new Error(`The sandbox produced no result. ${err.slice(-600)}`));
        try { resolve(JSON.parse(out.slice(i + MARK.length).split('\n')[0])); }
        catch { reject(new Error('The sandbox result could not be parsed.')); }
      });
      p.stdin.on('error', () => {});
      p.stdin.end(req.code);
    });
  } finally {
    running--;
  }
}
