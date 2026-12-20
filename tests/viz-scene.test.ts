import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runC } from '../lib/cinterp/interp';
import { buildScene, columns, type Scene } from '../lib/viz/scene';

/** the scene of every step of a simulated program, as the playground builds it */
function scenes(src: string): Scene[] {
  const r = runC(src); assert.ok(r.ok, JSON.stringify(r.compileError));
  const lines = src.split('\n');
  return r.snapshots.map((s, i) => buildScene({ before: r.snapshots[i - 1], after: s, line: s.line, lines, real: false }));
}
const at = (sc: Scene[], text: string) => { const s = sc.find(x => x.src.startsWith(text)); assert.ok(s, `no step for ${text}`); return s!; };
const obj = (s: Scene, name: string) => s.objects.find(o => o.v.name === name)!;

const PTR = `#include <stdio.h>
int main(void) {
    int x = 13;
    int *ptr = &x;
    *ptr = *ptr + 5;
    int y = 7;
    ptr = &y;
    int **pp = &ptr;
    printf("%d\\n", **pp);
    return 0;
}
`;

test('the spec pointer program: declare, point, write through the pointer', () => {
  const sc = scenes(PTR);
  const d = at(sc, 'int x = 13;');
  assert.equal(d.op, 'declare'); assert.ok(obj(d, 'x').isNew); assert.equal(obj(d, 'x').v.display, '13');

  const p = at(sc, 'int *ptr = &x;');
  assert.equal(p.op, 'ptr-declare');
  assert.deepEqual(p.arrows.map(a => [a.from.split(':')[2], a.to.split(':')[2]]), [['ptr', 'x']]);
  assert.deepEqual(columns(p).map(c => c.map(k => k.split(':')[2])), [['ptr'], ['x']], 'pointer left of its target');
  assert.equal(obj(p, 'ptr').v.size, 8); assert.equal(obj(p, 'x').v.size, 4);

  const w = at(sc, '*ptr = *ptr + 5;');
  assert.equal(w.op, 'deref-write');
  const x = obj(w, 'x');
  assert.equal(x.before!.display, '13'); assert.equal(x.v.display, '18');
  assert.deepEqual(x.changedBytes, [0], 'only the lowest byte changes');
  assert.equal(x.before!.bytes[0], 0x0d); assert.equal(x.v.bytes[0], 0x12);
  assert.equal(obj(w, 'ptr').changed, false, "the pointer's stored address is unchanged");
  assert.equal(w.arrows[0].changed, false);
});

test('pointer reassignment and double pointers', () => {
  const sc = scenes(PTR);
  const r = at(sc, 'ptr = &y;');
  assert.equal(r.op, 'ptr-assign');
  const a = r.arrows.find(x => x.from.endsWith(':ptr'))!;
  assert.ok(a.changed); assert.ok(a.to.endsWith(':y')); assert.ok(a.prevTo?.endsWith(':x'), 'the old target is known');
  const pp = at(sc, 'int **pp = &ptr;');
  assert.deepEqual(columns(pp).map(c => c.map(k => k.split(':')[2])), [['pp'], ['ptr'], ['y']], 'pp → ptr → y, left to right');
  assert.equal(at(sc, 'printf').op, 'output');
});

test('arithmetic, arrays, strings, loops, branches, calls and returns', () => {
  const sc = scenes(`#include <stdio.h>
int sq(int n) {
    return n * n;
}
int main(void) {
    int a = 2, b = 3;
    int c = (a + b) * 4;
    int arr[3] = {1, 2, 3};
    arr[1] = 9;
    char s[] = "hi";
    for (int i = 0; i < 2; i++) {
        c = c + 1;
    }
    if (c > 5) {
        c = sq(3);
    }
    return 0;
}
`);
  const ar = at(sc, 'int c = (a + b) * 4;');
  assert.equal(ar.op, 'arith'); assert.equal(ar.expr!.result, 20);
  const el = at(sc, 'arr[1] = 9;');
  assert.equal(el.op, 'array'); assert.deepEqual(el.index!.i, 1); assert.deepEqual(obj(el, 'arr').changedElems, [1]);
  assert.equal(at(sc, 'char s[] = "hi";').op, 'string');
  const loops = sc.filter(s => s.op === 'branch' && s.branch!.construct === 'for');
  assert.deepEqual(loops.map(s => [s.branch!.iteration, s.branch!.value]), [[1, true], [2, true], [3, false]]);
  const iff = sc.find(s => s.op === 'branch' && s.branch!.construct === 'if')!;
  assert.equal(iff.branch!.value, true); assert.equal(iff.branch!.cond, 'c > 5');
  const call = sc.find(s => s.op === 'call' && s.call!.callee === 'sq')!;
  assert.deepEqual(call.call!.args, [{ name: 'n', value: '3' }]); assert.equal(call.call!.caller, 'main');
  const ret = sc.find(s => s.op === 'return' && s.ret!.from === 'sq')!;
  assert.equal(ret.ret!.value, '9');
  assert.equal(sc.find(s => s.op === 'returned')!.ret!.value, '9');
});

test('object identities are stable from step to step', () => {
  const sc = scenes(PTR);
  const keys = sc.flatMap(s => s.objects.filter(o => o.v.name === 'x').map(o => o.key));
  assert.equal(new Set(keys).size, 1);
});
