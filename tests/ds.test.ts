import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS, traceScenario, DEPTH_LIMIT } from '../lib/ds/recursion';
import { treeLayout } from '../lib/ds/layout';

const run = (id: string, input = '') => traceScenario(id, input || SCENARIOS.find(s => s.id === id)!.input.def);

test('recursion: every scenario traces, ends, and keeps the stack consistent', () => {
  for (const s of SCENARIOS) {
    const t = run(s.id);
    assert.ok(t.steps.length > 2, s.id);
    for (const st of t.steps) {
      assert.equal(st.depth, st.stack.length, s.id);
      assert.ok(st.maxDepth >= st.depth, s.id);
      if (st.current !== null) assert.equal(st.current, st.stack[st.stack.length - 1].node, s.id);
    }
    if (s.id !== 'nobase') assert.equal(t.steps[t.steps.length - 1].kind, 'end', s.id);
  }
});
test('recursion: results match the C functions', () => {
  assert.equal(run('fact', '5').result, '120');
  assert.equal(run('fact', '0').result, '1');
  assert.equal(run('facttail', '5').result, '120');
  assert.equal(run('sum', '3 1 4 1 5').result, '14');
  assert.equal(run('power', '2 10').result, '1024');
  assert.equal(run('power', '3 5').result, '243');
  assert.equal(run('reverse', 'HELLO').result, 'OLLEH');
  assert.equal(run('palindrome', 'RACECAR').result, 'palindrome');
  assert.equal(run('palindrome', 'ROTOR1').result, 'not a palindrome');
  assert.equal(run('fib', '6').result, '8');
  assert.equal(run('fibmemo', '10').result, '55');
  assert.equal(run('binsearch', '23').result, 'index 5');
  assert.equal(run('binsearch', '4').result, 'not found (-1)');
  assert.equal(run('mergesort', '5 2 9 1 5 6').result, '1 2 5 5 6 9');
  assert.equal(run('evenodd', '7').result, 'odd (0)');
  assert.equal(run('countdown', '3').steps.at(-1)!.output, '3 2 1 1 2 3 ');
});
test('recursion: call counts show tree vs memoized growth', () => {
  for (const n of [1, 3, 5, 7]) {
    const fib = (k: number): number => (k < 2 ? k : fib(k - 1) + fib(k - 2));
    assert.equal(run('fib', String(n)).steps.at(-1)!.calls, 2 * fib(n + 1) - 1);
    assert.equal(run('fib', String(n)).steps.at(-1)!.maxDepth, Math.max(1, n));
  }
  assert.equal(run('fibmemo', '10').steps.at(-1)!.calls, 19);    // 2n - 1
  assert.equal(run('fact', '6').steps.at(-1)!.maxDepth, 6);
});
test('recursion: hanoi, permutations, subsets, queens', () => {
  const h = run('hanoi', '3').steps.at(-1)!;
  assert.equal(h.output.trim().split('\n').length, 7);
  assert.equal(h.output.split('\n')[0], 'move disk 1 from A to C');
  assert.deepEqual(run('perms', 'ABC').steps.at(-1)!.output.trim().split(' '), ['ABC', 'ACB', 'BAC', 'BCA', 'CBA', 'CAB']);
  assert.equal(run('subsets', '1 2 3').steps.at(-1)!.output.trim().split(' ').length, 8);
  const q = run('nqueens', '4');
  assert.equal(q.result, 'solution found');
  assert.deepEqual(q.steps.at(-1)!.view, ['. Q . .', '. . . Q', 'Q . . .', '. . Q .']);
});
test('recursion: a missing base case stops at the depth limit', () => {
  const t = run('nobase', '5');
  assert.equal(t.result, undefined);
  assert.equal(t.steps.at(-1)!.kind, 'limit');
  assert.equal(t.steps.at(-1)!.depth, DEPTH_LIMIT);
  assert.equal(run('nobase', '4').result, '2');
});
test('tree layout: parents centred over children, leaves distinct', () => {
  const t = run('fib', '5').steps.at(-1)!.nodes;
  const p = treeLayout(t);
  const seen = new Set<string>();
  for (const n of t) {
    assert.equal(p[n.id].y, n.depth);
    const key = `${p[n.id].x},${p[n.id].y}`; assert.ok(!seen.has(key)); seen.add(key);
  }
});

import { newList, traceList, order, ListKind, ListS } from '../lib/ds/list';
import { newStack, traceStack, newRing, traceRing, traceBrackets, newDyn, traceDyn, CAP } from '../lib/ds/linear';

const vals = (s: ListS) => order(s).map(a => s.nodes[a].v);
const last = <S,>(st: { s: S }[]) => st[st.length - 1].s;
test('linked lists: operations keep the list consistent for every kind', () => {
  for (const kind of ['single', 'double', 'circular'] as ListKind[]) {
    let s = newList(kind);
    s = last(traceList(s, { kind: 'head', v: 5 }));
    s = last(traceList(s, { kind: 'tail', v: 40 }));
    s = last(traceList(s, { kind: 'after', pos: 1, v: 15 }));
    assert.deepEqual(vals(s), [5, 10, 15, 20, 30, 40], kind);
    for (const v of [5, 40, 20, 99]) s = last(traceList(s, { kind: 'delete', v }));
    assert.deepEqual(vals(s), [10, 15, 30], kind);
    assert.equal(s.nodes[s.tail!].v, 30, kind);
    if (kind === 'circular') assert.equal(s.nodes[s.tail!].next, s.head);
    else assert.equal(s.nodes[s.tail!].next, null);
    if (kind === 'double') for (const a of order(s)) { const n = s.nodes[a]; if (n.next !== null) assert.equal(s.nodes[n.next].prev, a); }
    for (const v of [10, 15, 30]) s = last(traceList(s, { kind: 'delete', v }));
    assert.equal(s.head, null, kind); assert.equal(s.tail, null, kind);
    s = last(traceList(s, { kind: 'tail', v: 1 }));
    assert.deepEqual(vals(s), [1], kind);
    assert.equal(Object.keys(s.nodes).length, 1, kind);
  }
});
test('stack, ring buffer, brackets and dynamic array behave like the C versions', () => {
  let st = newStack();
  for (let k = 0; k < CAP; k++) st = last(traceStack(st, { kind: 'push', v: k }));
  assert.equal(traceStack(st, { kind: 'push', v: 9 }).at(-1)!.tone, 'err');
  st = last(traceStack(st, { kind: 'pop' }));
  assert.equal(st.top, CAP - 2);
  let r = newRing();
  for (let k = 0; k < 6; k++) r = last(traceRing(r, { kind: 'push_back', v: k }, true));
  for (let k = 0; k < 5; k++) r = last(traceRing(r, { kind: 'pop_front' }, true));
  for (let k = 6; k < 12; k++) r = last(traceRing(r, { kind: 'push_back', v: k }, true));
  assert.equal(r.count, 7); assert.equal(r.head, 5); assert.equal(r.tail, 4);
  r = last(traceRing(r, { kind: 'push_front', v: 99 }, false));
  assert.equal(r.a[r.head], 99); assert.equal(r.count, 8);
  assert.equal(traceRing(r, { kind: 'push_back', v: 1 }, false).at(-1)!.tone, 'err');
  r = last(traceRing(r, { kind: 'pop_back' }, false));
  assert.equal(r.count, 7);
  assert.equal(last(traceBrackets('{ a[i] + (b * c) }')).ok, true);
  assert.equal(last(traceBrackets('( ]')).ok, false);
  assert.equal(last(traceBrackets('((')).ok, false);
  let d = newDyn();
  for (let k = 1; k <= 9; k++) d = last(traceDyn(d, { kind: 'push', v: k }));
  assert.equal(d.cap, 16); assert.equal(d.size, 9); assert.equal(d.copies, 1 + 2 + 4 + 8);
  assert.deepEqual(d.data.slice(0, 9), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

import { newTree, traceInsert, traceDelete, traceSearch, traceWalk, inorder, bf, TreeS } from '../lib/ds/tree';
import { newHeap, traceHeap, isHeap } from '../lib/ds/heap';

const height = (s: TreeS, id = s.root): number => (id === null ? 0 : 1 + Math.max(height(s, s.nodes[id].l), height(s, s.nodes[id].r)));
function checkTree(s: TreeS) {
  for (const n of Object.values(s.nodes)) {
    assert.equal(n.h, height(s, n.id));
    if (n.l !== null) { assert.equal(s.nodes[n.l].p, n.id); }
    if (n.r !== null) { assert.equal(s.nodes[n.r].p, n.id); }
    if (s.avl) assert.ok(Math.abs(bf(s, n.id)) <= 1, `balance at ${n.v}`);
  }
  const io = inorder(s);
  assert.deepEqual(io, [...io].sort((a, b) => a - b));
}
test('BST and AVL: insert/delete keep the invariants (random)', () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) % 60;
  for (const avl of [false, true]) {
    let s = newTree([], avl); const set = new Set<number>();
    for (let k = 0; k < 120; k++) {
      const v = rnd();
      if (k % 3 === 2) { s = traceDelete(s, v).at(-1)!.s; set.delete(v); if (avl) s = newTree(inorder(s), true); }
      else { s = traceInsert(s, v).at(-1)!.s; set.add(v); }
      checkTree(s);
      assert.deepEqual(inorder(s), [...set].sort((a, b) => a - b));
    }
    if (avl) assert.ok(height(newTree([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], true)) === 4);
  }
  const s = newTree([50, 30, 70, 20, 40, 60, 80]);
  assert.equal(traceSearch(s, 60).at(-1)!.tone, 'ok');
  assert.equal(traceSearch(s, 65).at(-1)!.tone, 'warn');
});
test('tree traversals', () => {
  const s = newTree([50, 30, 70, 20, 40, 60, 80]);
  const ord = (w: 'pre' | 'in' | 'post' | 'level') => { const f = traceWalk(s, w).at(-1)!.s; return f.order!.map(i => f.nodes[i].v); };
  assert.deepEqual(ord('pre'), [50, 30, 20, 40, 70, 60, 80]);
  assert.deepEqual(ord('in'), [20, 30, 40, 50, 60, 70, 80]);
  assert.deepEqual(ord('post'), [20, 40, 30, 60, 80, 70, 50]);
  assert.deepEqual(ord('level'), [50, 30, 70, 20, 40, 60, 80]);
});
test('heap: insert, extract, build, heapsort', () => {
  for (const min of [true, false]) {
    let h = newHeap(min);
    assert.ok(isHeap(h));
    const got: number[] = [];
    for (const v of [3, 30, 1]) { h = traceHeap(h, { kind: 'insert', v }).at(-1)!.s; assert.ok(isHeap(h)); }
    while (h.a.length) { h = traceHeap(h, { kind: 'extract' }).at(-1)!.s; got.push(h.out.at(-1)!); assert.ok(isHeap(h)); }
    const all = [5, 12, 8, 20, 15, 9, 3, 30, 1].sort((a, b) => (min ? a - b : b - a));
    assert.deepEqual(got, all);
    h = traceHeap(h, { kind: 'build', values: [9, 4, 7, 1, 8, 2, 6] }).at(-1)!.s;
    assert.ok(isHeap(h));
    h = traceHeap(h, { kind: 'sort' }).at(-1)!.s;
    assert.deepEqual(h.a, [9, 4, 7, 1, 8, 2, 6].sort((a, b) => (min ? b - a : a - b)));
    h = traceHeap(h, { kind: 'insert', v: 5 }).at(-1)!.s;
    assert.ok(isHeap(h)); assert.equal(h.a.length, 8);
  }
});

import { traceCpu, PROGRAM } from '../lib/viz/cpu';
test('conceptual CPU: architectural results match the real instructions', () => {
  const t = traceCpu(); const end = t[t.length - 1];
  assert.equal(end.regs.RAX, 18);
  assert.deepEqual(end.mem, [0x12, 0, 0, 0]);
  assert.equal(end.regs.RIP, PROGRAM[2].addr + PROGRAM[2].bytes.length);
  for (let k = 0; k < PROGRAM.length - 1; k++) assert.equal(PROGRAM[k].addr + PROGRAM[k].bytes.length, PROGRAM[k + 1].addr);
  assert.ok(t.every(s => s.phase >= 0 && s.phase < 7));
});
