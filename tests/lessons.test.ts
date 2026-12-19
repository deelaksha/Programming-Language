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

for (const l of ready) {
  test(`lesson ${l.id}: structure is complete`, () => {
    assert.ok(l.intro.length && l.internals.length && l.experiments.length && l.quiz.length, 'missing sections');
    assert.ok(l.lab || l.program, 'needs a lab or a program');
    assert.ok(l.practical.accept.length);
    for (const p of l.prerequisites) assert.ok(lessonById(p), `unknown prerequisite ${p}`);
    for (const q of l.quiz) assert.ok(q.answer >= 0 && q.answer < q.options.length);
  });
  if (l.program) {
    test(`lesson ${l.id}: program runs and matches gcc`, { skip: !hasGcc }, () => {
      const r = runC(l.program!.code);
      assert.equal(r.compileError, undefined, JSON.stringify(r.compileError));
      assert.equal(r.snapshots.at(-1)!.error, undefined, r.snapshots.at(-1)!.error);
      // programs that print addresses (%p) cannot match a real run
      if (!l.program!.code.includes('%p')) assert.equal(r.output, gccRun(l.program!.code));
    });
  }
  if (l.debug.code) {
    test(`lesson ${l.id}: debug program parses`, () => {
      const r = runC(l.debug.code!);
      if (l.id === 'm3-first') assert.ok(r.compileError, 'intended compile error');
      else assert.equal(r.compileError, undefined, JSON.stringify(r.compileError));
    });
  }
}
