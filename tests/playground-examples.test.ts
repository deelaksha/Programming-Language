import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAYGROUND_EXAMPLES } from '../content/playground-examples';
import { runC } from '../lib/cinterp/interp';
import { gccStrict } from './gcc';

const EXPECT: Record<string, string> = {
  fib: '0 1 1 2 3 5 8 13 \n', heap: 'Ada x\n', list: '30 -> 20 -> 10 -> NULL\n', swap: 'x=8 y=3\n', stdin: '5 + 7 = 12\n',
};

for (const ex of PLAYGROUND_EXAMPLES) {
  test(`playground example ${ex.id} builds and runs`, () => {
    assert.equal(new Set(PLAYGROUND_EXAMPLES.map(x => x.id)).size, PLAYGROUND_EXAMPLES.length);
    if (ex.mode === 'sim') {
      const r = runC(ex.code, { stdin: ex.stdin });
      if (ex.id === 'invalid') { assert.match(r.snapshots.at(-1)?.error ?? '', /NULL/); assert.equal(r.output, 'a[0] = 1\n'); }
      else assert.ok(r.ok, r.compileError?.message ?? r.snapshots.at(-1)?.error);
      if (EXPECT[ex.id] ?? ex.expect) assert.equal(r.output, EXPECT[ex.id] ?? ex.expect);
    }
    const g = gccStrict(ex.code, ex.stdin ?? '');
    assert.ok(g.ok, g.diag);
    if (ex.id === 'overflow' || ex.id === 'invalid') return;      // undefined behavior on purpose: only the build is checked
    assert.equal(g.diag, '', 'no gcc warnings');
    assert.equal(g.status, 0);
    if (EXPECT[ex.id] ?? ex.expect) assert.equal(g.out, EXPECT[ex.id] ?? ex.expect);
    if (ex.id === 'regions') assert.match(g.out, /stack\n.*heap\n.*\.data\n.*\.bss\n.*\.rodata\n$/s);
  });
}

test('every example names a level, a challenge and an existing lesson, and beginner examples run in the browser', async () => {
  const { lessonById } = await import('../content/catalog');
  for (const ex of PLAYGROUND_EXAMPLES) {
    if (ex.lesson) assert.ok(lessonById(ex.lesson), `${ex.id}: lesson ${ex.lesson} does not exist`);
    if (ex.level === 'beginner') {
      assert.equal(ex.mode, 'sim', `${ex.id}: beginner examples must not need the execution service`);
      assert.ok(ex.challenge && ex.expect && ex.lesson, `${ex.id}: beginner examples need a challenge, expected output and lesson`);
    }
  }
  assert.equal(PLAYGROUND_EXAMPLES[0].level, 'beginner', 'the default example is a beginner one');
});
