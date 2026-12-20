'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, Val, useStepper } from '../common';
import { useOpLab } from './useOpLab';
import { Cells, OpBar } from './kit';
import { CAP, newStack, traceStack, StackOp, newRing, traceRing, RingOp, traceBrackets, newDyn, traceDyn, DynOp } from '@/lib/ds/linear';

export function StackQueueLab({ mode = 'stack' }: { mode?: 'stack' | 'queue' | 'deque' }) {
  return mode === 'stack' ? <><StackLab /><BracketLab /></> : <RingLab deque={mode === 'deque'} />;
}

function StackLab() {
  const L = useOpLab(newStack, (s, op: StackOp) => traceStack(s, op), `An empty stack: int a[${CAP}], top = -1. Push some values, then pop them.`);
  const s = L.st.s;
  return (
    <LabFrame title="Stack (LIFO) on an array" objective="Push and pop values and watch the top index: the last value pushed is always the first one popped.">
      <OpBar ops={[['push', v => L.run({ kind: 'push', v: v as number })], ['pop', () => L.run({ kind: 'pop' }), true], ['peek', () => L.run({ kind: 'peek' }), true],
        ['reset', () => L.reset(), true]]} />
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <div className="ds-stack-col" aria-label="Stack, top at the top">
        {[...s.a.keys()].reverse().map(k => (
          <div key={k} className={`ds-slot ${k <= s.top ? '' : 'empty'} ${L.st.hl?.includes(k) ? 'hl' : ''}`}>
            <span className="ds-idx">{k}</span><span className="mono">{k <= s.top ? s.a[k] : '·'}</span>{k === s.top && <span className="ds-ptr-tag">top</span>}
          </div>
        ))}
      </div>
      <div className="vals"><Val label="top">{s.top}</Val><Val label="size (top + 1)">{s.top + 1}</Val><Val label="capacity">{CAP}</Val></div>
    </LabFrame>
  );
}

function BracketLab() {
  const [text, setText] = useState('{ a[i] + (b * c) }');
  const steps = useMemo(() => traceBrackets(text.slice(0, 40)), [text]);
  const { i, controls } = useStepper(steps.length - 1, text, 'step');
  const st = steps[Math.min(i, steps.length - 1)];
  return (
    <LabFrame title="Use case: are the brackets balanced?" objective="A stack remembers which brackets are still open; each closing bracket must match the most recent one.">
      <div className="lab-inputs"><label className="small">expression <input className="mono" style={{ width: 260 }} value={text} onChange={e => setText(e.target.value)} /></label></div>
      {controls}
      <StepNote tone={st.tone}>{st.note}</StepNote>
      <Cells cells={st.s.text.slice(0, 40).split('')} hl={st.hl} />
      <div className="ds-row"><div className="ds-row-label small">stack (bottom → top)</div>
        <div className="ds-cells">{st.s.stack.length ? st.s.stack.map((c, k) => <div key={k} className={`ds-cell ${k === st.s.stack.length - 1 ? 'hl' : ''}`}><span className="ds-v mono">{c}</span></div>) : <span className="small muted">empty</span>}</div></div>
    </LabFrame>
  );
}

function RingLab({ deque }: { deque: boolean }) {
  const L = useOpLab(newRing, (s, op: RingOp) => traceRing(s, op, !deque),
    `An empty ${deque ? 'deque' : 'queue'}: a ring buffer int a[${CAP}] with head = 0, tail = 0, count = 0.`);
  const s = L.st.s;
  const ops: [string, (v: number | string) => void, boolean?][] = deque
    ? [['push_front', v => L.run({ kind: 'push_front', v: v as number })], ['push_back', v => L.run({ kind: 'push_back', v: v as number })],
       ['pop_front', () => L.run({ kind: 'pop_front' }), true], ['pop_back', () => L.run({ kind: 'pop_back' }), true]]
    : [['enqueue', v => L.run({ kind: 'push_back', v: v as number })], ['dequeue', () => L.run({ kind: 'pop_front' }), true]];
  return (
    <LabFrame title={deque ? 'Deque on a ring buffer' : 'Queue (FIFO) on a ring buffer'}
      objective={deque ? 'Add and remove at both ends. head and tail move in both directions and wrap around with modulo.' : 'Enqueue at the tail, dequeue at the head. Keep going past the end of the array and watch the indices wrap around.'}>
      <OpBar ops={[...ops, ['reset', () => L.reset(), true]]} />
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <Cells cells={s.a} hl={L.st.hl} ptr={L.st.ptr ?? { head: s.head, tail: s.tail }} />
      <div className="vals"><Val label="head (front)">{s.head}</Val><Val label="tail (next free at back)">{s.tail}</Val><Val label="count">{s.count} / {CAP}</Val>
        <Val label="in order, front → back">{Array.from({ length: s.count }, (_, k) => s.a[(s.head + k) % CAP]).join(' ') || '—'}</Val></div>
    </LabFrame>
  );
}

export function DynArrayLab() {
  const L = useOpLab(newDyn, (s, op: DynOp) => traceDyn(s, op), 'An empty dynamic array with capacity 1. Push values one by one and watch when it has to grow.');
  const s = L.st.s;
  const [n, setN] = useState(1);
  const push = () => { L.run({ kind: 'push', v: n * 10 }); setN(x => x + 1); };
  return (
    <LabFrame title="Dynamic array: size, capacity and doubling" objective="Push values and see the block double when full: each element is copied to the new block, yet the average cost per push stays constant.">
      <div className="lab-inputs">
        <button className="small" onClick={push}>push {n * 10}</button>
        <button className="small" onClick={() => L.run({ kind: 'pop' })}>pop</button>
        <button className="small" onClick={() => { L.reset(); setN(1); }}>reset</button>
      </div>
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <Cells label="data" addr={s.addr} cells={s.data} dimFrom={s.size} hl={s.next ? L.st.hl : L.st.hl} />
      {s.next && <Cells label="new block" addr={s.next.addr} cells={s.next.data} hl={L.st.hl} />}
      <div className="vals"><Val label="size">{s.size}</Val><Val label="capacity">{s.cap}</Val><Val label="pushes">{s.pushes}</Val><Val label="element copies">{s.copies}</Val>
        <Val label="copies per push">{s.pushes ? (s.copies / s.pushes).toFixed(2) : '—'}</Val></div>
    </LabFrame>
  );
}
