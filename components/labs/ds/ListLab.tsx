'use client';
import { useState } from 'react';
import { LabFrame, StepNote, Val } from '../common';
import { useOpLab } from './useOpLab';
import { newList, traceList, order, hex, ListKind, ListOp, ListS, LNode } from '@/lib/ds/list';

const TITLES: Record<ListKind, string> = { single: 'Singly linked list', double: 'Doubly linked list', circular: 'Circular linked list' };

export function LinkedListLab({ kind = 'single' }: { kind?: ListKind }) {
  const L = useOpLab(() => newList(kind), (s, op: ListOp) => traceList(s, op),
    `A ${TITLES[kind].toLowerCase()} with three nodes. Each node was allocated separately with malloc; only the pointers connect them.`);
  const s = L.st.s;
  const [v, setV] = useState('15');
  const [pos, setPos] = useState('0');
  const num = Math.trunc(Number(v)) || 0;
  const ok = v.trim() !== '' && Number.isFinite(Number(v));
  const linked = order(s);
  const loose = Object.values(s.nodes).filter(n => !linked.includes(n.addr));
  return (
    <LabFrame title={`${TITLES[kind]}: pointer by pointer`} objective="Insert, delete and search, one pointer assignment per step. Watch which pointer changes and in what order.">
      <div className="lab-inputs">
        <label className="small">value <input className="mono" style={{ width: 64 }} value={v} onChange={e => setV(e.target.value)} /></label>
        <button className="small" disabled={!ok} onClick={() => L.run({ kind: 'head', v: num })}>insert at head</button>
        <button className="small" disabled={!ok} onClick={() => L.run({ kind: 'tail', v: num })}>insert at tail</button>
        <label className="small">after position <input className="mono" style={{ width: 44 }} value={pos} onChange={e => setPos(e.target.value)} /></label>
        <button className="small" disabled={!ok} onClick={() => L.run({ kind: 'after', pos: Math.max(0, Math.trunc(Number(pos)) || 0), v: num })}>insert after</button>
        <button className="small" disabled={!ok} onClick={() => L.run({ kind: 'delete', v: num })}>delete value</button>
        <button className="small" disabled={!ok} onClick={() => L.run({ kind: 'search', v: num })}>search</button>
        <button className="small" onClick={() => L.reset()}>reset</button>
      </div>
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <div className="ds-scroll">
        <div className="ll-chain" aria-label="List in order from head">
          <span className="ll-ptr mono">head = {hex(s.head)}</span>
          {linked.length === 0 && <span className="mono muted">NULL (empty list)</span>}
          {linked.map((a, k) => (
            <span key={a} className="ll-link">
              <NodeBox n={s.nodes[a]} s={s} hl={L.st.hl?.includes(a)} />
              {k < linked.length - 1 ? <span className="ll-arrow" aria-hidden>{s.kind === 'double' ? '⇄' : '→'}</span>
                : <span className="ll-arrow mono small" aria-hidden>{s.kind === 'circular' ? '↺ back to head' : '→ NULL'}</span>}
            </span>
          ))}
        </div>
      </div>
      {loose.length > 0 && (
        <div className="ll-loose"><span className="small muted">not reachable from head:</span>
          {loose.map(n => <NodeBox key={n.addr} n={n} s={s} hl={L.st.hl?.includes(n.addr)} />)}</div>
      )}
      {s.freed !== undefined && <p className="small err-text">freed: {hex(s.freed)} — the memory is no longer ours.</p>}
      <div className="vals"><Val label="nodes">{linked.length}</Val><Val label="head">{hex(s.head)}</Val><Val label="tail">{hex(s.tail)}</Val>
        <Val label="values in order">{linked.map(a => s.nodes[a].v).join(' → ') || '—'}</Val></div>
    </LabFrame>
  );
}

function NodeBox({ n, s, hl }: { n: LNode; s: ListS; hl?: boolean }) {
  const tags = Object.entries({ ...s.cursors, head: s.head, tail: s.tail }).filter(([, a]) => a === n.addr).map(([k]) => k);
  return (
    <span className={`ll-node ${hl ? 'hl' : ''}`} aria-label={`node at ${hex(n.addr)}, value ${n.v}, next ${hex(n.next)}${tags.length ? ', ' + tags.join(', ') : ''}`}>
      <span className="ll-addr mono">{hex(n.addr)}</span>
      <span className="ll-fields">
        {s.kind === 'double' && <span className="ll-f mono"><i>prev</i>{hex(n.prev)}</span>}
        <span className="ll-f ll-val mono"><i>val</i>{n.v}</span>
        <span className="ll-f mono"><i>next</i>{hex(n.next)}</span>
      </span>
      <span className="ll-tags">{tags.join(' · ')}</span>
    </span>
  );
}
