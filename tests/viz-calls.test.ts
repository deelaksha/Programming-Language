import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runC } from '../lib/cinterp/interp';
import { callTree } from '../lib/viz/calls';

const PRINT = `#include <stdio.h>
void printNumber(int n)
{
    if (n == 0)
        return;
    printNumber(n - 1);
    printf("%d\\n", n);
}
int main()
{
    printNumber(5);
    return 0;
}
`;
const FIB = `#include <stdio.h>
int fib(int n) {
    if (n < 2) return n;
    return fib(n - 1) + fib(n - 2);
}
int main(void) { int r = fib(3); printf("%d\\n", r); return 0; }
`;

test('linear recursion: one chain of six calls, unwound in reverse order', () => {
  const r = runC(PRINT);
  const t = callTree(r.snapshots);
  const calls = t.nodes.filter(n => n.func === 'printNumber');
  assert.deepEqual(calls.map(n => n.args), ['n = 5', 'n = 4', 'n = 3', 'n = 2', 'n = 1', 'n = 0']);
  assert.ok(t.recursive.has('printNumber') && !t.branching);
  // the deepest call finishes first
  const ends = calls.map(n => n.end!);
  assert.deepEqual([...ends].sort((a, b) => b - a), ends);
  // halfway: only part of the chain exists
  const mid = callTree(r.snapshots, 8);
  assert.equal(mid.nodes.filter(n => n.func === 'printNumber').length, 4);
  assert.ok(mid.nodes.every(n => n.end === undefined));
});

test('branching recursion: fib(3) makes five calls with their return values', () => {
  const r = runC(FIB);
  const t = callTree(r.snapshots);
  const f = t.nodes.filter(n => n.func === 'fib');
  assert.equal(f.length, 5);
  assert.ok(t.branching);
  const root = f[0];
  assert.equal(root.args, 'n = 3'); assert.equal(root.ret, '2');
  assert.deepEqual(root.children.map(c => t.nodes[c].args), ['n = 2', 'n = 1']);
  assert.deepEqual(f.map(n => n.ret), ['2', '1', '1', '0', '1']);
});

test('Real mode: gdb stepping from one call straight into the next at the same depth makes two calls', async () => {
  const { readFileSync } = await import('node:fs');
  const { gunzipSync } = await import('node:zlib');
  const { realToSnapshots } = await import('../lib/real/adapt');
  const { PLAYGROUND_EXAMPLES } = await import('../content/playground-examples');
  const code = PLAYGROUND_EXAMPLES.find(e => e.id === 'tree')!.code;
  const rec = JSON.parse(gunzipSync(readFileSync('public/recorded/pg-tree.json.gz')).toString());
  const t = callTree(realToSnapshots(rec.result, code), undefined, code.split('\n'));
  const fromMain = t.nodes.filter(n => n.func === 'insert' && n.parent === 0);
  assert.deepEqual(fromMain.map(n => n.args.match(/key = (\d+)/)![1]), ['50', '30', '70', '20']);
  const deepest = t.nodes.filter(n => n.func === 'insert').reduce((a, b) => (b.depth > a.depth ? b : a));
  assert.equal(deepest.depth, 3);
  assert.ok(t.recursive.has('insert') && !t.branching);
  assert.ok(fromMain.every(n => n.ret && /^0x/.test(n.ret)), 'returned pointers are read from the return line');
});
