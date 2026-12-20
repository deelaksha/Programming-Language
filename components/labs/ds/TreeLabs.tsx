'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, Val, useStepper } from '../common';
import { useOpLab } from './useOpLab';
import { Cells, OpBar } from './kit';
import { newTree, traceInsert, traceSearch, traceDelete, traceWalk, layoutTree, bf, TreeS, Walk } from '@/lib/ds/tree';
import { newHeap, traceHeap, HeapOp, HeapS } from '@/lib/ds/heap';

const START = [50, 30, 70, 20, 40, 60, 80];

/** Draws a TreeS: x by inorder rank, y by depth. */
function TreeSvg({ s, hl = [], showBf }: { s: TreeS; hl?: number[]; showBf?: boolean }) {
  const pos = layoutTree(s);
  const ids = Object.keys(pos).map(Number);
  const W = 52, Hh = 62, R = 18;
  const w = Math.max(1, ids.length) * W + 16, h = (Math.max(0, ...ids.map(i => pos[i].y)) + 1) * Hh + 10;
  const X = (i: number) => 8 + pos[i].x * W + W / 2, Y = (i: number) => 26 + pos[i].y * Hh;
  const order = s.order ?? [], stack = s.stack ?? [], done = s.done ?? [];
  if (!ids.length) return <p className="small muted">The tree is empty.</p>;
  return (
    <div className="ds-scroll">
      <svg className="ds-svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Binary tree, root ${s.root !== null ? s.nodes[s.root].v : 'none'}`}>
        {ids.map(i => [s.nodes[i].l, s.nodes[i].r].map(c => c !== null && pos[c] &&
          <line key={`${i}-${c}`} className={`edge ${stack.includes(c) && stack.includes(i) ? 'on' : ''}`} x1={X(i)} y1={Y(i) + R} x2={X(c)} y2={Y(c) - R} />))}
        {ids.map(i => {
          const cls = hl.includes(i) ? 'hl' : order.includes(i) ? 'mark' : stack.includes(i) ? 'seen' : done.includes(i) ? 'done' : '';
          const b = bf(s, i);
          return (
            <g key={i} className={`node ${cls}`}>
              <circle cx={X(i)} cy={Y(i)} r={R} />
              <text x={X(i)} y={Y(i) + 4} textAnchor="middle">{s.nodes[i].v}</text>
              {showBf && <text className={`lbl ${Math.abs(b) > 1 ? 'err' : ''}`} x={X(i)} y={Y(i) + R + 13} textAnchor="middle">h{s.nodes[i].h} {b > 0 ? '+' : ''}{b}</text>}
              {order.includes(i) && <text className="lbl" x={X(i) + R - 2} y={Y(i) - R + 2}>{order.indexOf(i) + 1}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function TreeLab({ mode = 'bst' }: { mode?: 'traverse' | 'bst' | 'avl' }) {
  return mode === 'traverse' ? <TraverseLab /> : <BstLab avl={mode === 'avl'} />;
}

function TraverseLab() {
  const tree = useMemo(() => newTree(START), []);
  const [walk, setWalk] = useState<Walk>('in');
  const steps = useMemo(() => traceWalk(tree, walk), [tree, walk]);
  const { i, controls } = useStepper(steps.length - 1, walk, 'step');
  const st = steps[Math.min(i, steps.length - 1)];
  const s = st.s;
  return (
    <LabFrame title="Tree traversals: preorder, inorder, postorder, level order" objective="Pick an order and step through the visits. The numbers beside the nodes show the visit order; the recursion stack (or queue) shows why.">
      <div className="seg" role="group" aria-label="Traversal order">
        {([['pre', 'Preorder'], ['in', 'Inorder'], ['post', 'Postorder'], ['level', 'Level order']] as [Walk, string][]).map(([k, l]) =>
          <button key={k} className={walk === k ? 'on' : ''} aria-pressed={walk === k} onClick={() => setWalk(k)}>{l}</button>)}
      </div>
      {controls}
      <StepNote tone={st.tone}>{st.note}</StepNote>
      <TreeSvg s={s} hl={st.hl} />
      <div className="vals">
        <Val label="visit order">{s.order!.map(x => s.nodes[x].v).join(' ') || '—'}</Val>
        {walk === 'level' ? <Val label="queue (front → back)">{(s.queue ?? []).map(x => s.nodes[x].v).join(' ') || 'empty'}</Val>
          : <Val label="recursion stack (bottom → top)">{s.stack!.map(x => s.nodes[x].v).join(' → ') || 'empty'}</Val>}
      </div>
    </LabFrame>
  );
}

type TreeOp = { kind: 'insert' | 'search' | 'delete'; v: number };
function BstLab({ avl }: { avl: boolean }) {
  const L = useOpLab(() => newTree(avl ? [] : START, avl),
    (s, op: TreeOp) => (op.kind === 'insert' ? traceInsert(s, op.v) : op.kind === 'search' ? traceSearch(s, op.v) : traceDelete(s, op.v)),
    avl ? 'An empty AVL tree. Insert 10, 20, 30 in that order and watch the first rotation; then try 25 and 27.' : 'A binary search tree: everything left of a node is smaller, everything right is larger. Insert, search or delete a value.');
  const s = L.st.s;
  const ops: [string, (v: number | string) => void, boolean?][] = [['insert', v => L.run({ kind: 'insert', v: v as number })], ['search', v => L.run({ kind: 'search', v: v as number })]];
  if (!avl) ops.push(['delete', v => L.run({ kind: 'delete', v: v as number })]);
  ops.push(['sorted input 1..7', () => { L.reset(newTree([1, 2, 3, 4, 5, 6, 7], avl)); }, true], ['reset', () => L.reset(), true]);
  const hgt = s.root === null ? 0 : s.nodes[s.root].h;
  const n = Object.keys(s.nodes).length;
  return (
    <LabFrame title={avl ? 'AVL tree: rotations keep it balanced' : 'Binary search tree: search, insert, delete'}
      objective={avl ? 'Insert values and watch heights and balance factors (h and ±). When a node reaches ±2, a rotation restores balance.' : 'Each step compares with one node and discards half of what is left. Compare sorted input: the tree degenerates into a list.'}>
      <OpBar def={avl ? '10' : '45'} ops={ops} />
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <TreeSvg s={s} hl={L.st.hl} showBf={avl} />
      <div className="vals"><Val label="nodes">{n}</Val><Val label="height">{hgt}</Val>
        <Val label="best possible height">{n ? Math.ceil(Math.log2(n + 1)) : 0}</Val></div>
    </LabFrame>
  );
}

export function HeapLab() {
  const [min, setMin] = useState(true);
  const L = useOpLab(() => newHeap(min), (s: HeapS, op: HeapOp) => traceHeap(s, op), `A ${min ? 'min' : 'max'}-heap stored in an array. Parent of i is (i - 1) / 2; children are 2i + 1 and 2i + 2.`);
  const s = L.st.s;
  const n = s.a.length;
  const W = 46, Hh = 56;
  const levels = n ? Math.floor(Math.log2(n)) + 1 : 1;
  const width = 2 ** (levels - 1) * W + 10;
  const X = (i: number) => { const d = Math.floor(Math.log2(i + 1)); const k = i + 1 - 2 ** d; return 5 + ((k + 0.5) / 2 ** d) * (width - 10); };
  const Y = (i: number) => 24 + Math.floor(Math.log2(i + 1)) * Hh;
  const live = (i: number) => i < Math.min(n, s.sorted);
  return (
    <LabFrame title="Binary heap: array and tree are the same thing" objective="Insert and extract, and watch each sift-up or sift-down swap in both views at once.">
      <div className="seg sm" role="group" aria-label="Heap kind">
        <button className={min ? 'on' : ''} aria-pressed={min} onClick={() => { setMin(true); L.reset(newHeap(true)); }}>min-heap</button>
        <button className={!min ? 'on' : ''} aria-pressed={!min} onClick={() => { setMin(false); L.reset(newHeap(false)); }}>max-heap</button>
      </div>
      <OpBar def="3" ops={[['insert', v => L.run({ kind: 'insert', v: v as number })], [`extract-${min ? 'min' : 'max'}`, () => L.run({ kind: 'extract' }), true],
        ['build-heap from 9 4 7 1 8 2 6', () => L.run({ kind: 'build', values: [9, 4, 7, 1, 8, 2, 6] }), true], ['heapsort', () => L.run({ kind: 'sort' }), true]]} />
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <Cells cells={s.a} hl={L.st.hl} dimFrom={s.sorted === Infinity ? undefined : s.sorted} />
      {n > 0 && (
        <div className="ds-scroll">
          <svg className="ds-svg" width={width} height={levels * Hh + 6} viewBox={`0 0 ${width} ${levels * Hh + 6}`} role="img" aria-label="Heap drawn as a tree">
            {s.a.map((_, i) => i > 0 && <line key={`e${i}`} className={`edge ${live(i) ? '' : 'muted'}`} x1={X((i - 1) >> 1)} y1={Y((i - 1) >> 1) + 17} x2={X(i)} y2={Y(i) - 17} />)}
            {s.a.map((v, i) => (
              <g key={i} className={`node ${L.st.hl?.includes(i) ? 'hl' : live(i) ? '' : 'done'}`}>
                <circle cx={X(i)} cy={Y(i)} r={17} />
                <text x={X(i)} y={Y(i) + 4} textAnchor="middle">{v}</text>
                <text className="lbl" x={X(i)} y={Y(i) + 30} textAnchor="middle">[{i}]</text>
              </g>
            ))}
          </svg>
        </div>
      )}
      <div className="vals"><Val label="size">{Math.min(n, s.sorted)}</Val><Val label={`${min ? 'min' : 'max'} (root)`}>{n ? s.a[0] : '—'}</Val>
        <Val label="extracted so far">{s.out.join(' ') || '—'}</Val></div>
    </LabFrame>
  );
}
