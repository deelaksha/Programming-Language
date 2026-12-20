'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { FlowDiagram, FlowEdge, FlowNode, ByteStrip } from '../../viz/Flow';
import { buildNicTrace, enableSteps, owner, NicEvent, NicStep, REG, RegName, fmtHex, DESC_DD, DESC_EOP, RING_DMA } from '@/lib/viz/m14nic';

const NODES: FlowNode[] = [
  { id: 'cpu', x: 20, y: 16, w: 190, h: 54, label: 'Driver (CPU)', sub: 'probe, IRQ handler, NAPI poll', kind: 'cpu' },
  { id: 'nic', x: 430, y: 16, w: 190, h: 54, label: 'NIC device', sub: 'registers in BAR 0', kind: 'io' },
  { id: 'ram', x: 430, y: 130, w: 190, h: 54, label: 'RAM', sub: 'descriptor ring + buffers', kind: 'mem' },
  { id: 'stack', x: 20, y: 130, w: 190, h: 54, label: 'Network stack', sub: 'sk_buff → IP, TCP…', kind: 'data' },
];
const EDGES: FlowEdge[] = [
  { id: 'mmio', from: 'cpu', to: 'nic', label: 'MMIO readl / writel', via: [[320, 32]], bidir: true },
  { id: 'irq', from: 'nic', to: 'cpu', label: 'interrupt (MSI)', via: [[320, 60]] },
  { id: 'dma', from: 'nic', to: 'ram', label: 'DMA', bidir: true },
  { id: 'cpuram', from: 'cpu', to: 'ram', label: 'loads / stores', via: [[320, 100]], bidir: true },
  { id: 'skb', from: 'cpu', to: 'stack' },
];
function flowFor(st: NicStep | null) {
  if (!st) return { active: [] as string[], edges: [] as string[] };
  if (st.actor === 'dma') return { active: ['nic', 'ram'], edges: ['dma'], packet: { edge: 'dma', label: st.bufAddr !== undefined && !st.title.startsWith('Write back') ? 'data' : 'desc', reverse: st.title.startsWith('Device reads') } };
  if (st.actor === 'irq') return st.reg === 'ICR' ? { active: ['nic', 'cpu'], edges: st.s.irq ? ['irq'] : [], packet: st.s.irq ? { edge: 'irq', label: 'IRQ' } : undefined } : { active: ['cpu'], edges: [] };
  if (st.actor === 'stack') return { active: ['cpu', 'stack'], edges: ['skb'], packet: { edge: 'skb', label: 'skb' } };
  if (st.actor === 'device') return { active: ['nic'], edges: [] };
  if (st.reg) return { active: ['cpu', 'nic'], edges: ['mmio'], packet: { edge: 'mmio', label: st.code?.startsWith('u32 icr') ? 'readl' : 'writel', reverse: st.code?.startsWith('u32 icr') } };
  if (st.slot !== undefined) return { active: ['cpu', 'ram'], edges: ['cpuram'] };
  return { active: ['cpu'], edges: [] };
}
const OWN_TEXT = { device: 'HW', done: 'DONE', empty: 'empty', driver: 'SW' } as const;
const REGS: RegName[] = ['CTRL', 'STATUS', 'RCTL', 'IMS', 'ICR', 'RDBAL', 'RDLEN', 'RDH', 'RDT', 'MPC'];

export function NicLab({ start = 'pkt' }: { start?: 'pkt' | 'none' }) {
  const [size, setSize] = useState(8);
  const [refill, setRefill] = useState(true);
  const [payload, setPayload] = useState('ping');
  const [events, setEvents] = useState<NicEvent[]>(start === 'pkt' ? [{ kind: 'pkt', payload: 'ping' }, { kind: 'service' }] : []);
  const steps = useMemo(() => buildNicTrace(events, { size, refill }), [events, size, refill]);
  const nEnable = useMemo(() => enableSteps(size).length, [size]);
  const { i, setI, controls } = useStepper(steps.length, `${size}-${refill}`, 'step');
  const st = i === 0 ? null : steps[i - 1];
  const s = st?.s ?? null;
  const add = (e: NicEvent) => { const at = steps.length; setEvents(v => [...v, e]); setI(at + 1); };
  const prevS = i >= 2 ? steps[i - 2].s : null;
  const buf = s && st?.bufAddr !== undefined ? (s.buf[st.bufAddr] ?? prevS?.buf[st.bufAddr] ?? []) : [];
  const phase = i === 0 ? 'start' : i <= nEnable ? 'bring-up' : 'traffic';
  return (
    <LabFrame title="A simulated NIC: registers, descriptor ring, DMA and interrupts" kind="sim"
      objective="Bring the device up with MMIO register writes, post receive buffers, then make packets arrive and watch DMA, the DD bit, the interrupt, the poll loop, the refill and the tail-register doorbell.">
      <p className="small muted">Educational model. Register names and offsets follow the Intel 8254x (e1000) family; behaviour is simplified (one RX queue, legacy 16-byte descriptors, small frames). All addresses are example values. Nothing here touches real hardware.</p>
      <LabInputs>
        <span className="small">ring size</span>
        <div className="seg sm m14-seg" role="group" aria-label="Ring size">
          {[4, 8].map(n => <button key={n} className={size === n ? 'on' : ''} aria-pressed={size === n} onClick={() => setSize(n)}>{n}</button>)}
        </div>
        <label className="small"><input type="checkbox" checked={refill} onChange={e => setRefill(e.target.checked)} /> driver refills buffers</label>
        <label className="small">frame bytes <input className="mono m14-in" value={payload} maxLength={16} onChange={e => setPayload(e.target.value.replace(/[^\x20-\x7e]/g, ''))} aria-label="Frame contents (up to 16 ASCII characters)" /></label>
        <button className="sm primary" onClick={() => add({ kind: 'pkt', payload: payload || 'x' })}>Packet arrives</button>
        <button className="sm" onClick={() => add({ kind: 'service' })}>Driver services IRQ</button>
        <button className="sm ghost" onClick={() => { setEvents([]); setI(0); }}>Clear events</button>
      </LabInputs>
      <p className="tiny muted" aria-live="polite">Events after bring-up: {events.length ? events.map(e => e.kind === 'pkt' ? `packet "${e.payload}"` : 'service IRQ').join(' → ') : 'none yet (press Packet arrives)'}.</p>
      {controls}
      <StepNote tone={st?.tone}>
        {st ? <><b>{st.title}.</b> {st.note}</> : 'Start: the driver\'s probe() has enabled the PCI device and mapped BAR 0, but the NIC is not set up. Press Next (or Play) to watch the bring-up register writes.'}
      </StepNote>
      {st?.code && <pre className="code m14-code" aria-label="Driver code for this step">{st.code}</pre>}
      <div className="m14-nic-grid">
        <div className="m14-col">
          <FlowDiagram nodes={NODES} edges={EDGES} width={640} height={200} stepKey={i} state={{ ...flowFor(st), values: { nic: s ? (s.irq ? 'IRQ pending' : s.regs.RCTL ? 'RX on' : 'off') : 'off' } }}
            label={`Who acts in this step: ${st ? st.actor : 'nobody yet'}. Phase: ${phase}.`} />
          <div className="m14-ring" role="list" aria-label={`Descriptor ring of ${size} descriptors`}>
            {Array.from({ length: size }, (_, k) => {
              const d = s?.desc[k] ?? { addr: null, len: 0, status: 0 };
              const own = s ? owner(s, k) : 'empty';
              const marks = s ? [s.enabled && s.regs.RDH === k ? 'RDH' : '', s.enabled && s.regs.RDT === k ? 'RDT' : '', s.enabled && s.ntc === k ? 'ntc' : ''].filter(Boolean) : [];
              return (
                <div key={k} role="listitem" className={`m14-slot m14-own-${own} ${st?.slot === k ? 'm14-cur' : ''}`}
                  aria-label={`descriptor ${k}: ${OWN_TEXT[own]}${d.addr !== null ? `, buffer ${fmtHex(d.addr)}` : ''}, length ${d.len}, DD ${d.status & DESC_DD ? 1 : 0}${marks.length ? ', ' + marks.join(' ') : ''}`}>
                  <div className="m14-slot-h"><b>#{k}</b><span className="m14-own">{OWN_TEXT[own]}</span></div>
                  <div className="mono tiny">{d.addr !== null ? fmtHex(d.addr) : '—'}</div>
                  <div className="mono tiny">len {d.len} · DD {d.status & DESC_DD ? 1 : 0} EOP {d.status & DESC_EOP ? 1 : 0}</div>
                  <div className="m14-marks">{marks.map(m => <span key={m} className={`m14-mark m14-mark-${m}`}>{m === 'ntc' ? '▲ ntc' : '▼ ' + m}</span>)}</div>
                </div>
              );
            })}
          </div>
          <p className="tiny muted">Ring at bus address {fmtHex(RING_DMA)} (example). HW = owned by the device (between RDH and RDT), DONE = DD set, waiting for the driver, SW = holds a buffer the device does not own yet, empty = no buffer. ntc = the driver's next_to_clean.</p>
          {buf.length > 0 && <ByteStrip label={`buffer ${fmtHex(st!.bufAddr!)}`} base={st!.bufAddr!} bytes={buf} />}
        </div>
        <div className="m14-col">
          <table className="t m14-regs" aria-label="Device registers (BAR 0)">
            <thead><tr><th>register</th><th>offset</th><th>value</th></tr></thead>
            <tbody>{REGS.map(r => (
              <tr key={r} className={st?.reg === r || (st?.reg === 'IMC' && r === 'IMS') ? 'm14-hot' : ''}>
                <th className="mono">{r}</th><td className="mono">{fmtHex(REG[r])}</td><td className="mono">{s ? fmtHex(s.regs[r]) : '0x0'}</td>
              </tr>))}</tbody>
          </table>
          <div className="vals">
            <Val label="IRQ line">{s?.irq ? 'asserted' : 'idle'}</Val>
            <Val label="delivered">{s?.delivered.length ? s.delivered.map(x => `"${x}"`).join(', ') : 'none'}</Val>
          </div>
        </div>
      </div>
    </LabFrame>
  );
}
