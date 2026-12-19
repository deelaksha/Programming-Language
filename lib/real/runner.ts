import 'server-only';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import type { RealRequest, RealResult } from './types';

// Every run gets a fresh, disposable container. Student code never runs on the host.
export const IMAGE = process.env.B2H_SANDBOX_IMAGE || 'b2h-sandbox:dev';
const MAX_CONCURRENT = Number(process.env.B2H_MAX_CONCURRENT || 2);
const WALL_TIMEOUT_MS = 45_000;
const MAX_STDOUT = 24 * 1024 * 1024;
const MARK = '@@B2H@@';

let running = 0;

export const LIMITS = {
  memory: '256m', cpus: '1', pids: 64, workTmpfs: '16m', wallSeconds: WALL_TIMEOUT_MS / 1000,
  runSeconds: 5, traceSteps: 1500, stepSeconds: 2,
};

function dockerArgs(name: string, env: Record<string, string>): string[] {
  return [
    'run', '-i', '--rm', '--name', name,
    '--network', 'none',                       // no network access
    '--memory', LIMITS.memory, '--memory-swap', LIMITS.memory,
    '--cpus', LIMITS.cpus, '--pids-limit', String(LIMITS.pids),
    '--read-only',                              // immutable root filesystem
    '--tmpfs', `/work:rw,exec,nosuid,size=${LIMITS.workTmpfs},uid=10001,gid=10001`,
    '--tmpfs', '/tmp:rw,nosuid,size=8m',
    '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
    '--ulimit', 'core=0', '--ulimit', 'nofile=256:256',
    '--user', '10001:10001',
    ...Object.entries(env).flatMap(([k, v]) => ['-e', `${k}=${v}`]),
    IMAGE,
  ];
}

function docker(args: string[]): Promise<number> {
  return new Promise(res => { const p = spawn('docker', args, { stdio: 'ignore' }); p.on('close', c => res(c ?? 1)); p.on('error', () => res(127)); });
}

export async function sandboxAvailable(): Promise<boolean> {
  return (await docker(['image', 'inspect', IMAGE])) === 0;
}

export class BusyError extends Error {}

export async function runInSandbox(req: RealRequest): Promise<RealResult> {
  if (running >= MAX_CONCURRENT) throw new BusyError('The sandbox is busy; try again in a few seconds.');
  running++;
  const name = 'b2h-' + randomBytes(6).toString('hex');
  const env: Record<string, string> = { B2H_STD: req.std ?? 'c17', B2H_SAN: req.sanitize ? '1' : '0' };
  if (req.stdin) env.B2H_STDIN = Buffer.from(req.stdin).toString('base64');
  try {
    return await new Promise<RealResult>((resolve, reject) => {
      const p = spawn('docker', dockerArgs(name, env), { stdio: ['pipe', 'pipe', 'pipe'] });
      let out = ''; let err = ''; let size = 0; let killed = '';
      const kill = (why: string) => { if (!killed) { killed = why; docker(['rm', '-f', name]); } };
      const timer = setTimeout(() => kill(`the sandbox exceeded its ${LIMITS.wallSeconds}s wall-clock limit`), WALL_TIMEOUT_MS);
      p.stdout.on('data', (d: Buffer) => { size += d.length; if (size > MAX_STDOUT) kill('the result exceeded the output size limit'); else out += d.toString(); });
      p.stderr.on('data', (d: Buffer) => { if (err.length < 8000) err += d.toString(); });
      p.on('error', e => { clearTimeout(timer); reject(new Error(`cannot start docker: ${e.message}`)); });
      p.on('close', () => {
        clearTimeout(timer);
        const i = out.lastIndexOf(MARK);
        if (killed) return reject(new Error(`Run stopped: ${killed}.`));
        if (i < 0) return reject(new Error(`The sandbox produced no result. ${err.slice(-600)}`));
        try { resolve(JSON.parse(out.slice(i + MARK.length).split('\n')[0])); }
        catch { reject(new Error('The sandbox result could not be parsed.')); }
      });
      p.stdin.end(req.code);
    });
  } finally {
    running--;
  }
}
