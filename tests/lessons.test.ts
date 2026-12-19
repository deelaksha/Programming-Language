import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runC } from '../lib/cinterp/interp';
import { allLessons, lessonById } from '../content/curriculum';

const hasGcc = spawnSync('gcc', ['--version']).status === 0;
const ready = allLessons().filter(l => l.status === 'ready');

function gccRun(code: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'b2h-'));
  try {
    writeFileSync(join(dir, 'p.c'), code);
    execFileSync('gcc', ['-std=gnu17', '-w', '-O0', '-o', join(dir, 'p'), join(dir, 'p.c')]);
    const r = spawnSync(join(dir, 'p'), { timeout: 2000 });
    return r.stdout.toString();
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// the same flags the sandbox uses: returns diagnostics, and the program's stdout if it compiled
function gccStrict(code: string): { ok: boolean; diag: string; out: string; status: number | null } {
  const dir = mkdtempSync(join(tmpdir(), 'b2h-'));
  try {
    writeFileSync(join(dir, 'p.c'), code);
    const c = spawnSync('gcc', ['-std=c17', '-g', '-O0', '-Wall', '-Wextra', '-o', join(dir, 'p'), join(dir, 'p.c')]);
    const diag = c.stderr.toString();
    if (c.status !== 0) return { ok: false, diag, out: '', status: null };
    const r = spawnSync(join(dir, 'p'), { timeout: 2000 });
    return { ok: true, diag, out: r.stdout.toString(), status: r.status };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// what each real-only debug challenge must show (the text of the lesson relies on it)
const DEBUG_EXPECT: Record<string, (r: ReturnType<typeof gccStrict>) => boolean> = {
  'm3-fixedwidth': r => r.ok && /expects argument of type 'int'/.test(r.diag.replace(/[‘’]/g, "'")) && r.out.trim() === '705032704',
  'm3-precedence': r => r.ok && /value computed is not used/.test(r.diag) && r.out.startsWith('counts[0] = 5'),
  'm3-conversions': r => r.ok && r.out.startsWith('28 cents'),
  'm3-goto': r => r.ok,
  'm3-linkage': r => !r.ok && /redefinition of/.test(r.diag),
  'm3-storage': r => !r.ok && /address of register variable/.test(r.diag),
  'm3-enum': r => r.ok && /not handled in switch/.test(r.diag) && r.out.trim() === '?',
  'm3-typedef': r => r.ok && /makes integer from pointer/.test(r.diag),
  'm3-struct': r => !r.ok && /invalid operands to binary ==/.test(r.diag),
  'm3-union': r => r.ok && r.status !== 0,
  'm3-bitfields': r => r.ok && /changes value from '?4096'? to '?0'?/.test(r.diag.replace(/[‘’]/g, "'")) && r.out.trim() === 'vid = 0',
  'm3-ub': r => r.ok,
  'm3-standards': r => !r.ok && /static assertion failed/.test(r.diag),
};

for (const l of ready) {
  test(`lesson ${l.id}: structure is complete`, () => {
    assert.ok(l.intro.length && l.internals.length && l.experiments.length && l.quiz.length, 'missing sections');
    assert.ok(l.lab || l.program, 'needs a lab or a program');
    assert.ok(l.practical.accept.length);
    for (const p of l.prerequisites) assert.ok(lessonById(p), `unknown prerequisite ${p}`);
    for (const q of l.quiz) assert.ok(q.answer >= 0 && q.answer < q.options.length);
  });
  if (l.program?.realOnly) {
    test(`lesson ${l.id}: real-mode program compiles cleanly and runs`, { skip: !hasGcc }, () => {
      const r = gccStrict(l.program!.code);
      assert.ok(r.ok, r.diag);
      assert.equal(r.status, 0);
      assert.ok(r.out.length > 0);
    });
  } else if (l.program) {
    test(`lesson ${l.id}: program runs and matches gcc`, { skip: !hasGcc }, () => {
      const r = runC(l.program!.code);
      assert.equal(r.compileError, undefined, JSON.stringify(r.compileError));
      assert.equal(r.snapshots.at(-1)!.error, undefined, r.snapshots.at(-1)!.error);
      // programs that print addresses (%p) cannot match a real run
      if (!l.program!.code.includes('%p')) assert.equal(r.output, gccRun(l.program!.code));
    });
  }
  if (l.debug.code && l.debug.realOnly) {
    test(`lesson ${l.id}: debug program shows what the lesson describes`, { skip: !hasGcc }, () => {
      const check = DEBUG_EXPECT[l.id];
      assert.ok(check, 'add an expectation for this debug program');
      const r = gccStrict(l.debug.code!);
      assert.ok(check(r), `${r.diag}\n--- stdout:\n${r.out}`);
    });
  } else if (l.debug.code) {
    test(`lesson ${l.id}: debug program parses`, () => {
      const r = runC(l.debug.code!);
      if (l.id === 'm3-first') assert.ok(r.compileError, 'intended compile error');
      else assert.equal(r.compileError, undefined, JSON.stringify(r.compileError));
    });
  }
}
