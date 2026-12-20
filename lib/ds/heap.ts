// Binary heap step generator: the tree lives in an array, parent (i-1)/2, children 2i+1 and 2i+2.
import { DsStep, Rec, deep } from './oplab';

export interface HeapS { a: number[]; min: boolean; sorted: number; out: number[] }   // a[sorted..] is the finished part of heapsort
export type HeapOp = { kind: 'insert'; v: number } | { kind: 'extract' } | { kind: 'build'; values: number[] } | { kind: 'sort' };

const before = (s: HeapS, x: number, y: number) => (s.min ? x < y : x > y);
const word = (s: HeapS) => (s.min ? 'smaller' : 'larger');

export function newHeap(min = true): HeapS {
  let s: HeapS = { a: [], min, sorted: Infinity, out: [] };
  for (const v of [5, 12, 8, 20, 15, 9]) s = traceHeap(s, { kind: 'insert', v }).at(-1)!.s;
  return s;
}

export const isHeap = (s: HeapS, n = Math.min(s.a.length, s.sorted)) =>
  s.a.slice(0, n).every((x, i) => i === 0 || !before(s, x, s.a[(i - 1) >> 1]));

function siftDown(R: Rec<HeapS>, i: number, n: number) {
  const s = R.s;
  for (;;) {
    const l = 2 * i + 1, r = 2 * i + 2;
    let best = i;
    if (l < n && before(s, s.a[l], s.a[best])) best = l;
    if (r < n && before(s, s.a[r], s.a[best])) best = r;
    const kids = [l, r].filter(k => k < n);
    if (best === i) { R.step(kids.length ? `a[${i}] = ${s.a[i]} is not ${word(s)} than its children (${kids.map(k => s.a[k]).join(', ')}): sift-down stops.` : `a[${i}] = ${s.a[i]} has no children: sift-down stops.`, { hl: [i, ...kids] }); return; }
    R.step(`Children of a[${i}] = ${s.a[i]}: ${kids.map(k => `a[${k}] = ${s.a[k]}`).join(', ')}. The ${word(s)} child is ${s.a[best]}, and it beats ${s.a[i]}: swap.`, { hl: [i, best] });
    [s.a[i], s.a[best]] = [s.a[best], s.a[i]];
    R.step(`Swapped. Continue from index ${best}.`, { hl: [best] });
    i = best;
  }
}

export function traceHeap(s0: HeapS, op: HeapOp): DsStep<HeapS>[] {
  const R = new Rec(deep(s0), deep);
  const s = R.s;
  if (s.sorted !== Infinity) {   // after a heapsort the array is sorted, not a heap: quietly rebuild the heap first
    s.sorted = Infinity;
    const q = new Rec(s, x => x);
    for (let i = (s.a.length >> 1) - 1; i >= 0; i--) siftDown(q, i, s.a.length);
  }
  if (op.kind === 'insert') {
    if (s.a.length >= 15) { R.step('This lab keeps at most 15 elements (four levels).', { tone: 'warn' }); return R.steps; }
    s.a.push(op.v);
    let i = s.a.length - 1;
    R.step(`insert(${op.v}): put it in the first free slot, a[${i}] — the next position in the bottom level keeps the tree complete.`, { hl: [i] });
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!before(s, s.a[i], s.a[p])) { R.step(`Parent a[${p}] = ${s.a[p]} is not ${s.min ? 'larger' : 'smaller'} than ${s.a[i]}: the heap property holds, sift-up stops.`, { hl: [i, p], tone: 'ok' }); return R.steps; }
      R.step(`Parent of index ${i} is (${i} - 1) / 2 = ${p}, holding ${s.a[p]}. ${s.a[i]} is ${word(s)}: swap them.`, { hl: [i, p] });
      [s.a[i], s.a[p]] = [s.a[p], s.a[i]];
      i = p;
    }
    R.step(`${op.v} reached the root: it is the new ${s.min ? 'minimum' : 'maximum'}.`, { hl: [0], tone: 'ok' });
  } else if (op.kind === 'extract') {
    if (!s.a.length) { R.step('The heap is empty.', { tone: 'err' }); return R.steps; }
    const top = s.a[0];
    s.out.push(top);
    R.step(`extract: the ${s.min ? 'minimum' : 'maximum'} is always at a[0] = ${top}. Remove it.`, { hl: [0] });
    const last = s.a.pop()!;
    if (!s.a.length) { R.step(`That was the only element. Returned ${top}.`, { tone: 'ok' }); return R.steps; }
    s.a[0] = last;
    R.step(`Move the last element (${last}) into the root so the tree stays complete. Now sift it down.`, { hl: [0] });
    siftDown(R, 0, s.a.length);
    R.step(`Returned ${top}. Cost: one swap per level, O(log n).`, { tone: 'ok' });
  } else if (op.kind === 'build') {
    s.a = op.values.slice(0, 15); s.out = [];
    R.step(`build-heap from [${s.a.join(', ')}]: the array is a complete tree already, just not ordered. Sift down every non-leaf node, from the last one up to the root.`);
    for (let i = (s.a.length >> 1) - 1; i >= 0; i--) { R.step(`Sift down index ${i} (${s.a[i]}).`, { hl: [i] }); siftDown(R, i, s.a.length); }
    R.step('Done: a valid heap. Building this way is O(n) — most nodes are near the bottom and move only a little.', { tone: 'ok' });
  } else {
    s.sorted = s.a.length;
    R.step(`Heapsort: repeatedly swap the root (the ${s.min ? 'smallest' : 'largest'}) with the last element of the heap, shrink the heap by one, and sift down.`);
    for (let end = s.a.length - 1; end > 0; end--) {
      [s.a[0], s.a[end]] = [s.a[end], s.a[0]]; s.sorted = end;
      R.step(`Swap a[0] and a[${end}]: ${s.a[end]} is now in its final place. The heap is a[0..${end - 1}].`, { hl: [0, end] });
      siftDown(R, 0, end);
    }
    s.sorted = 0;
    R.step(`Sorted in ${s.min ? 'descending' : 'ascending'} order: ${s.a.join(' ')}. (A max-heap gives ascending order.) In place, O(n log n).`, { tone: 'ok' });
  }
  return R.steps;
}
