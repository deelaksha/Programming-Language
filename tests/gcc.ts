import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface StrictRun { ok: boolean; diag: string; out: string; status: number | null }

// the same flags the sandbox uses: returns diagnostics, and the program's stdout if it compiled
export function gccStrict(code: string, stdin = ''): StrictRun {
  const dir = mkdtempSync(join(tmpdir(), 'b2h-'));
  try {
    writeFileSync(join(dir, 'p.c'), code);
    const c = spawnSync('gcc', ['-std=c17', '-g', '-O0', '-Wall', '-Wextra', '-o', join(dir, 'p'), join(dir, 'p.c')]);
    const diag = c.stderr.toString();
    if (c.status !== 0) return { ok: false, diag, out: '', status: null };
    const r = spawnSync(join(dir, 'p'), { timeout: 2000, input: stdin });
    return { ok: true, diag, out: r.stdout.toString(), status: r.status };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
