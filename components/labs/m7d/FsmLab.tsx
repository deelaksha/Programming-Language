'use client';
import { useMemo } from 'react';
import { LabFrame, StepNote, Val } from '../common';
import { useOpLab } from '../ds/useOpLab';
import { Cells } from '../ds/kit';
import { FlowDiagram, FlowEdge, FlowNode } from '../../viz/Flow';
import { newFsm, traceFsm, STATES, EVENTS, TABLE, QCAP, Ev, FsmS } from '@/lib/viz/m7d-fsm';

const NODES: FlowNode[] = [
  { id: 'ADMIN_DOWN', x: 20, y: 100, w: 150, h: 50, label: 'ADMIN_DOWN', sub: 'disabled', kind: 'neutral' },
  { id: 'DOWN', x: 340, y: 20, w: 150, h: 50, label: 'DOWN', sub: 'enabled, no link', kind: 'ctl' },
  { id: 'UP', x: 340, y: 180, w: 150, h: 50, label: 'UP', sub: 'enabled, link', kind: 'data' },
];
const EDGES: FlowEdge[] = [
  { id: 'ADMIN_DOWN-DOWN', from: 'ADMIN_DOWN', to: 'DOWN', label: 'admin_up', via: [[150, 40]] },
  { id: 'DOWN-ADMIN_DOWN', from: 'DOWN', to: 'ADMIN_DOWN', label: 'admin_down', via: [[250, 100]] },
  { id: 'ADMIN_DOWN-UP', from: 'ADMIN_DOWN', to: 'UP', label: 'admin_up', via: [[150, 215]] },
  { id: 'UP-ADMIN_DOWN', from: 'UP', to: 'ADMIN_DOWN', label: 'admin_down', via: [[250, 150]] },
  { id: 'DOWN-UP', from: 'DOWN', to: 'UP', label: 'link_up', via: [[470, 125]] },
  { id: 'UP-DOWN', from: 'UP', to: 'DOWN', label: 'link_down', via: [[360, 125]] },
];

function nextOf(s: FsmS) {
  if (!s.cell) return null;
  const n = TABLE[s.cell[0]][s.cell[1]].next;
  return n === 'carrier?' ? (s.carrier ? 'UP' : 'DOWN') : n;
}

export function FsmLab({ queue = false }: { queue?: boolean }) {
  const trace = useMemo(() => (s: FsmS, e: Ev) => traceFsm(s, e, queue), [queue]);
  const L = useOpLab(newFsm, trace, queue
    ? 'The interface starts ADMIN_DOWN with an empty transmit queue of 4 slots. Try: admin_up, tx, tx, link_up (watch the queue drain), link_down, tx ×5, admin_down.'
    : 'The interface starts ADMIN_DOWN with no carrier. Send events and watch each one become a single table lookup. Try link_up before admin_up, and admin_up twice.');
  const s = L.st.s;
  const evs = EVENTS.filter(e => queue || e !== 'tx');
  const nx = nextOf(s);
  const edge = s.cell && nx && nx !== s.cell[0] ? `${s.cell[0]}-${nx}` : null;
  return (
    <LabFrame title={queue ? 'Interface state machine with a packet queue' : 'Interface state machine'} kind="sim"
      objective={queue ? 'Send events and packets: the state decides whether a packet is sent, queued or dropped, and a transition to UP drains the queue in order.'
        : 'Send events to the interface and follow each one through the transition table: look up [state][event], run the action, move to the next state.'}>
      <p className="small muted">Teaching model: three states built from admin state and carrier, loosely like a NIC driver and the kernel&apos;s link state. Real interfaces have more states (Linux reports RFC 2863 operational states such as LOWERLAYERDOWN and DORMANT).</p>
      <div className="lab-inputs" role="group" aria-label="Events">
        {evs.map(e => <button key={e} className="small mono" onClick={() => L.run(e)}>{e}</button>)}
        <button className="small" onClick={() => L.reset()}>reset</button>
      </div>
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <div className="m7-two">
        <FlowDiagram nodes={NODES} edges={EDGES} width={520} height={250} stepKey={`${s.state}-${s.history.length}-${s.cell?.join()}`}
          state={{ active: [s.state], edges: edge ? [edge] : [], changed: [] }} label={`State diagram. Current state ${s.state}${edge ? `, transition ${edge.replace('-', ' to ')}` : ''}`} />
        <div className="m7-scroll">
          <table className="m7-table m7-fsm" aria-label="Transition table: rows are states, columns are events">
            <thead><tr><th>state \ event</th>{evs.map(e => <th key={e} className="mono">{e}</th>)}</tr></thead>
            <tbody>{STATES.map(st => (
              <tr key={st} className={st === s.state ? 'm7-row-state' : ''}>
                <th className="mono">{st}{st === s.state && ' ●'}</th>
                {evs.map(e => {
                  const c = TABLE[st][e];
                  const on = s.cell && s.cell[0] === st && s.cell[1] === e;
                  return <td key={e} className={`${on ? 'm7-cell-cur' : ''} ${c.action === 'ignore' ? 'muted' : ''}`}>
                    <span className="mono">{c.next === 'carrier?' ? 'UP / DOWN' : c.next}</span><br /><small>{c.action}</small></td>;
                })}
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
      {queue && <Cells label={`transmit queue (ring of ${QCAP}, head = ${s.head})`} cells={s.queue.map(x => (x === null ? null : `#${x}`))} hl={L.st.hl ?? []} ptr={{ head: s.head }} />}
      <div className="vals">
        <Val label="state">{s.state}</Val>
        <Val label="carrier">{s.carrier ? '1 (link)' : '0 (no link)'}</Val>
        {queue && <Val label="sent (in order)">{s.sent.length ? s.sent.map(x => '#' + x).join(' ') : '—'}</Val>}
        {queue && <Val label="dropped">{s.dropped}</Val>}
        <Val label="last transitions">{s.history.slice(-2).join(', ') || '—'}</Val>
      </div>
    </LabFrame>
  );
}
