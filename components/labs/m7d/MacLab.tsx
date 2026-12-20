'use client';
import { useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val } from '../common';
import { useOpLab } from '../ds/useOpLab';
import { newMac, traceMac, HOSTS, BCAST, PORTS, AGEING, CAPACITY } from '@/lib/viz/m7d-mac';

const nameOf = (mac: string) => Object.keys(HOSTS).find(k => HOSTS[k] === mac) ?? 'bcast';

export function MacLab() {
  const L = useOpLab(newMac, traceMac,
    `An empty table on a 4-port switch. Send A → B from port 1 (flooded: B is unknown), then B → A from port 2 (forwarded: A was learned). Then move A to another port, or advance time past ${AGEING} s.`);
  const [src, setSrc] = useState('A'), [dst, setDst] = useState('B'), [port, setPort] = useState(1);
  const s = L.st.s;
  const hl = L.st.hl ?? [];
  return (
    <LabFrame title="MAC learning table (FDB)" kind="sim"
      objective="Send frames and watch the switch learn source addresses, then forward, filter or flood by destination; advance time to see entries age out.">
      <p className="small muted">Model of a transparent bridge. MAC addresses are example locally administered addresses; the ageing time is {AGEING} s (the Linux bridge default; switches let you configure it). Table capacity {CAPACITY} entries.</p>
      <LabInputs>
        <label className="small">src <select className="small" value={src} onChange={e => setSrc(e.target.value)} aria-label="source host">{Object.keys(HOSTS).map(h => <option key={h}>{h}</option>)}</select></label>
        <label className="small">dst <select className="small" value={dst} onChange={e => setDst(e.target.value)} aria-label="destination host">{[...Object.keys(HOSTS), 'broadcast'].map(h => <option key={h}>{h}</option>)}</select></label>
        <label className="small">in port <select className="small" value={port} onChange={e => setPort(Number(e.target.value))} aria-label="ingress port">{PORTS.map(p => <option key={p}>{p}</option>)}</select></label>
        <button className="small primary" onClick={() => L.run({ kind: 'frame', src: HOSTS[src], dst: dst === 'broadcast' ? BCAST : HOSTS[dst], port })}>send frame</button>
        <button className="small" onClick={() => L.run({ kind: 'tick', secs: 100 })}>+100 s</button>
        <button className="small" onClick={() => L.run({ kind: 'tick', secs: AGEING + 1 })}>+{AGEING + 1} s</button>
        <button className="small" onClick={() => L.reset()}>reset</button>
      </LabInputs>
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <div className="m7-ports" role="list" aria-label="Switch ports">
        {PORTS.map(p => {
          const isIn = s.inPort === p, out = s.out.includes(p);
          return (
            <div key={p} role="listitem" className={`m7-port ${isIn ? 'm7-port-in' : ''} ${out ? 'm7-port-out' : ''}`}
              aria-label={`port ${p}${isIn ? ', frame came in here' : ''}${out ? ', frame sent out here' : ''}`}>
              <b>port {p}</b>
              <span className="small">{isIn ? '▼ in' : out ? '▲ out' : '—'}</span>
              <span className="tiny muted">{s.table.filter(e => e.port === p).map(e => nameOf(e.mac)).join(' ') || 'no hosts learned'}</span>
            </div>
          );
        })}
      </div>
      <div className="m7-scroll">
        <table className="m7-table" aria-label="MAC address table">
          <thead><tr><th>MAC</th><th>host</th><th>port</th><th>last seen</th><th>idle</th></tr></thead>
          <tbody>
            {s.table.length === 0 && <tr><td colSpan={5} className="muted">empty</td></tr>}
            {s.table.map((e, k) => (
              <tr key={e.mac} className={hl.includes(k) ? 'm7-row-cur' : ''}>
                <td className="mono">{e.mac}</td><td>{nameOf(e.mac)}</td><td className="mono">{e.port}</td>
                <td className="mono">t = {e.seen}</td><td className="mono">{s.now - e.seen} s{s.now - e.seen > AGEING ? ' (expired)' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="vals">
        <Val label="time">t = {s.now} s</Val>
        <Val label="verdict">{s.verdict || '—'}</Val>
        <Val label="entries">{s.table.length} / {CAPACITY}</Val>
        <Val label="table lookups">{s.lookups}</Val>
      </div>
    </LabFrame>
  );
}
