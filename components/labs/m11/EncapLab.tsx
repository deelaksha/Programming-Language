'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { PhaseBar } from '../../viz/Flow';
import { encapTrace, Hdr } from '@/lib/viz/m11-net';

const COLOR: Record<string, string> = { L7: 'var(--text-3)', L4: 'var(--f-c)', L3: 'var(--f-b)', L2: 'var(--f-a)', L1: 'var(--cpu)', VXLAN: 'var(--f-e)', inner: 'var(--data)' };
const OSI = [['7', 'Application'], ['6', 'Presentation'], ['5', 'Session'], ['4', 'Transport'], ['3', 'Network'], ['2', 'Data link'], ['1', 'Physical']];

export function EncapLab({ mode = 'tcpip' }: { mode?: 'tcpip' | 'vxlan' }) {
  const [payload, setPayload] = useState(mode === 'vxlan' ? 1472 : 5);
  const [l4, setL4] = useState<'tcp' | 'udp'>('udp');
  const [vni, setVni] = useState(5000);
  const r = useMemo(() => encapTrace(mode, { payload, l4, vni }), [mode, payload, l4, vni]);
  const { i, controls } = useStepper(r.steps.length - 1, `${mode}${payload}${l4}${vni}`, 'step');
  const s = r.steps[i];
  const total = s.stack.reduce((a, h) => a + h.size, 0);
  const phases = r.steps.map(x => x.layer.replace(/ — receiver$/, ' ↑'));
  const box = (h: Hdr, k: number) => (
    <div key={h.name + k} className={`m11-hdr ${h.outer ? 'outer' : ''}`} style={{ '--c': COLOR[h.layer] ?? 'var(--text-3)', flexGrow: Math.max(1, Math.log2(1 + h.size)) } as React.CSSProperties}
      title={h.detail}>
      <b>{h.name}</b><span className="mono">{h.size} B</span><small>{h.detail}</small>
    </div>
  );
  return (
    <LabFrame title={mode === 'vxlan' ? 'VXLAN encapsulation' : 'Encapsulation through the layers'} kind="sim"
      objective={mode === 'vxlan' ? 'Watch a VTEP wrap a tenant Ethernet frame in VXLAN, UDP, IP and Ethernet headers, count the 50 bytes of overhead, and check it against the MTU.'
        : 'Follow data down the TCP/IP stack on the sender, across the wire, and up the stack on the receiver: each layer adds its header on the way down and removes it on the way up.'}>
      <p className="small muted">A model: the header sizes are the real minimum sizes (no IP or TCP options, no VLAN tag); box widths are not to scale.</p>
      <LabInputs>
        <label className="small">data bytes <input type="number" min={0} max={9000} value={payload} onChange={e => setPayload(Math.max(0, Math.min(9000, +e.target.value || 0)))} style={{ width: 80 }} /></label>
        <div className="seg sm" role="group" aria-label="Transport protocol">{(['udp', 'tcp'] as const).map(p => <button key={p} className={l4 === p ? 'on' : ''} aria-pressed={l4 === p} onClick={() => setL4(p)}>{p.toUpperCase()}</button>)}</div>
        {mode === 'vxlan' && <label className="small">VNI <input type="number" min={0} max={16777215} value={vni} onChange={e => setVni(Math.max(0, Math.min(16777215, +e.target.value || 0)))} style={{ width: 100 }} /></label>}
      </LabInputs>
      {controls}
      <PhaseBar phases={phases} current={i} />
      <div className="m11-encap">
        <div className="m11-side" aria-label={s.dir === 'up' ? 'receiver' : s.dir === 'wire' ? 'on the wire' : 'sender'}>
          <span className={`tag ${s.dir === 'up' ? 'data' : 'cpu'}`}>{s.dir === 'up' ? '▲ receiver: decapsulate' : s.dir === 'wire' ? '⇄ on the wire' : '▼ sender: encapsulate'}</span>
          {mode === 'tcpip' && <ol className="m11-osi" aria-label="OSI layers">{OSI.map(([n, name]) => {
            const on = s.layer.startsWith(name) || (n === '7' && s.layer.startsWith('Application'));
            return <li key={n} className={on ? 'on' : ''}>{n} {name}{['6', '5'].includes(n) ? ' (inside the app in TCP/IP)' : ''}</li>;
          })}</ol>}
        </div>
        <div className="m11-stack" role="img" aria-label={`Current unit: ${s.stack.map(h => `${h.name} ${h.size} bytes`).join(', ')}`}>
          {s.stack.map(box)}
        </div>
      </div>
      <StepNote tone={i === r.steps.length - 1 ? 'ok' : undefined}><b>{s.layer}.</b> {s.note}</StepNote>
      <div className="m11-vals">
        <Val label="unit size now">{total} bytes</Val>
        <Val label={mode === 'vxlan' ? 'outer IP packet' : 'IP packet'}>{r.ipTotal} bytes</Val>
        <Val label="Ethernet frame (with FCS)">{r.frame} bytes</Val>
      </div>
      {r.warn && <div className="callout" role="note"><div>{r.warn}</div></div>}
    </LabFrame>
  );
}
