import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VISUALS } from '../content/visuals';
import { lessonById } from '../content/catalog';
import { runC } from '../lib/cinterp/interp';
import { buildScene } from '../lib/viz/scene';
import { gccStrict } from './gcc';

for (const [id, v] of Object.entries(VISUALS)) {
  test(`visual walkthrough ${id}`, () => {
    assert.ok(lessonById(id), `lesson ${id} exists`);
    const g = gccStrict(v.code, '');
    assert.ok(g.ok, g.diag);
    if (id !== 'm3-ub' && id !== 'm5-lifetime') assert.equal(g.diag, '', 'no gcc warnings');
    if (v.expect && id !== 'm3-ub') assert.equal(g.out, v.expect);
    if (v.mode === 'real') return;
    const r = runC(v.code);
    assert.ok(r.ok, r.compileError?.message ?? r.snapshots.at(-1)?.error);
    if (v.expect) assert.equal(r.output, v.expect);
    const lines = v.code.split('\n');
    const ops = r.snapshots.map((s, i) => buildScene({ before: r.snapshots[i - 1], after: s, line: s.line, lines, real: false }).op);
    const unknown = ops.filter(o => o === 'other').length;
    assert.ok(unknown <= 1, `${unknown} steps without an identified operation: ${ops.join(' ')}`);
  });
}

test('the address-of lesson shows every operation the concept needs', () => {
  const v = VISUALS['m5-addrof'];
  const r = runC(v.code); const lines = v.code.split('\n');
  const ops = r.snapshots.map((s, i) => buildScene({ before: r.snapshots[i - 1], after: s, line: s.line, lines, real: false }).op);
  for (const op of ['declare', 'ptr-declare', 'deref-read', 'deref-write', 'ptr-assign'] as const) assert.ok(ops.includes(op), `${op} in ${ops.join(' ')}`);
});
