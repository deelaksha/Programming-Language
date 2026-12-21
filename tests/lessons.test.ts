import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runC } from '../lib/cinterp/interp';
import { allLessons, lessonById } from '../content/curriculum';
import { gccStrict } from './gcc';
import { DEBUG_EXPECT } from './debug-expect';

const hasGcc = spawnSync('gcc', ['--version']).status === 0;
const ready = allLessons().filter(l => l.status === 'ready');

function gccRun(code: string, stdin = ''): string {
  const dir = mkdtempSync(join(tmpdir(), 'b2h-'));
  try {
    writeFileSync(join(dir, 'p.c'), code);
    execFileSync('gcc', ['-std=gnu17', '-w', '-O0', '-o', join(dir, 'p'), join(dir, 'p.c')]);
    const r = spawnSync(join(dir, 'p'), { timeout: 5000, input: stdin });
    return r.stdout.toString();
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

for (const l of ready) {
  test(`lesson ${l.id}: structure is complete`, () => {
    assert.ok(l.intro.length && l.internals.length && l.experiments.length && l.quiz.length, 'missing sections');
    // Fundamentals (module 0) come before any code: a few are reading-and-quiz lessons on purpose
    if (l.module !== 0) assert.ok(l.lab || l.program, 'needs a lab or a program');
    assert.ok(l.practical.accept.length);
    for (const p of l.prerequisites) assert.ok(lessonById(p), `unknown prerequisite ${p}`);
    for (const q of l.quiz) assert.ok(q.answer >= 0 && q.answer < q.options.length);
  });
  if (l.program?.realOnly) {
    test(`lesson ${l.id}: real-mode program compiles cleanly and runs`, { skip: !hasGcc }, () => {
      const r = gccStrict(l.program!.code, l.program!.stdin);
      assert.ok(r.ok, r.diag);
      assert.equal(r.status, 0);
      assert.ok(r.out.length > 0);
    });
  } else if (l.program) {
    test(`lesson ${l.id}: program runs and matches gcc`, { skip: !hasGcc }, () => {
      const r = runC(l.program!.code, { stdin: l.program!.stdin ?? '' });
      assert.equal(r.compileError, undefined, JSON.stringify(r.compileError));
      assert.equal(r.snapshots.at(-1)!.error, undefined, r.snapshots.at(-1)!.error);
      // programs that print addresses (%p) cannot match a real run
      if (!l.program!.code.includes('%p')) assert.equal(r.output, gccRun(l.program!.code, l.program!.stdin ?? ''));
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
      // a "find the compile error" exercise says so in its brief, and then must not compile
      if (/does not compile/i.test(l.debug.brief)) assert.ok(r.compileError, 'intended compile error');
      else assert.equal(r.compileError, undefined, JSON.stringify(r.compileError));
    });
  }
}
