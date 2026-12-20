'use client';
import { useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val } from '../common';
import { useOpLab } from '../ds/useOpLab';
import { newLpm, traceLpm, routeStr, bit, ipStr } from '@/lib/viz/m7d-lpm';

const START: [string, string][] = [['0.0.0.0/0', 'eth0'], ['10.0.0.0/8', 'eth1'], ['10.1.0.0/16', 'eth2'], ['10.1.2.0/24', 'eth3'], ['192.168.0.0/16', 'eth4']];

export function LpmLab() {
  const L = useOpLab(() => newLpm(START), traceLpm,
    'Five example routes are loaded, including a default route. Look up 10.1.2.3, then 10.1.9.9, 10.200.0.1 and 8.8.8.8: each walks the address bits and keeps the deepest route it passes.');
  const [ip, setIp] = useState('10.1.2.3'), [cidr, setCidr] = useState('10.1.2.128/25'), [nh, setNh] = useState('eth5');
  const s = L.st.s;
  const a = s.addr;
  const routeAt: Record<number, string> = {};
  s.routes.forEach(r => { if (a !== null && r.len > 0 && ((a >>> (32 - r.len)) === (r.net >>> (32 - r.len)))) routeAt[r.len - 1] = `/${r.len}`; });
  return (
    <LabFrame title="Routing table as a binary trie: longest prefix match" kind="sim"
      objective="Look up an IPv4 address bit by bit in a binary trie and see why the deepest route on the path is the longest matching prefix.">
      <p className="small muted">Model: one trie level per address bit (real routers compress the trie, for example the Linux FIB uses an LC-trie, and switch ASICs use TCAM). Routes and next hops are examples.</p>
      <LabInputs>
        <label className="small">address <input className="mono" style={{ width: 130 }} value={ip} onChange={e => setIp(e.target.value)} aria-label="IPv4 address to look up" /></label>
        <button className="small primary" onClick={() => L.run({ kind: 'lookup', ip })}>lookup</button>
        <label className="small">route <input className="mono" style={{ width: 140 }} value={cidr} onChange={e => setCidr(e.target.value)} aria-label="prefix to add" /></label>
        <label className="small">via <input className="mono" style={{ width: 60 }} value={nh} onChange={e => setNh(e.target.value)} aria-label="next hop" /></label>
        <button className="small" onClick={() => L.run({ kind: 'add', cidr, nh: nh.trim() || 'eth?' })}>add route</button>
        <button className="small" onClick={() => L.reset()}>reset</button>
      </LabInputs>
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      {a !== null && (
        <div className="m7-addr" role="list" aria-label={`bits of ${ipStr(a)}, ${s.depth} used`}>
          {[0, 1, 2, 3].map(o => (
            <div key={o} className="m7-octet">
              <span className="tiny muted">{(a >>> (24 - 8 * o)) & 255}</span>
              <div className="m7-bitcells">
                {Array.from({ length: 8 }, (_, k) => {
                  const i = o * 8 + k;
                  return (
                    <span key={i} role="listitem" className={`m7-bit ${i < s.depth ? 'm7-used' : ''} ${i === s.depth - 1 ? 'm7-cur' : ''}`}
                      aria-label={`bit ${i} = ${bit(a, i)}${i < s.depth ? ', used' : ''}${routeAt[i] && i < s.depth ? `, a ${routeAt[i]} route ends here` : ''}`}>
                      {bit(a, i)}{routeAt[i] && i < s.depth && <em className="m7-flag">{routeAt[i]}</em>}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="m7-scroll">
        <table className="m7-table" aria-label="Routes">
          <thead><tr><th>prefix</th><th>next hop</th><th>on this lookup&apos;s path</th></tr></thead>
          <tbody>{s.routes.map((r, k) => (
            <tr key={k} className={s.best === k ? 'm7-row-best' : ''}>
              <td className="mono">{routeStr(r)}</td><td className="mono">{r.nh}</td>
              <td>{s.best === k ? '★ best match so far' : s.seen.includes(k) ? '✓ matched, shorter' : ''}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="vals">
        <Val label="trie nodes">{s.nodes.length}</Val>
        <Val label="bits used">{a === null ? '—' : s.depth}</Val>
        <Val label="result">{s.best === null ? '—' : `${routeStr(s.routes[s.best])} → ${s.routes[s.best].nh}`}</Val>
      </div>
    </LabFrame>
  );
}
