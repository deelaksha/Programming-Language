'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { FlowDiagram, FlowEdge, FlowNode } from '../../viz/Flow';
import { HOSTS, GW, switchTrace, arpTrace, Frame, MacEntry } from '@/lib/viz/m11-net';

const SW: FlowNode = { id: 'sw', x: 225, y: 118, w: 150, h: 56, label: 'Switch', sub: 'ports 1–4', kind: 'ctl' };
const hostNode = (id: string, x: number, y: number, w = 150): FlowNode => {
  const h = [...HOSTS, GW].find(z => z.id === id)!;
  return { id, x, y, w, h: 48, label: id === 'R' ? 'R (router)' : `Host ${id}`, sub: `${h.ip} · ${h.mac.slice(-5)}`, kind: id === 'R' ? 'cpu' : 'data' };
};
const MAC_NODES: FlowNode[] = [SW, hostNode('A', 10, 14), hostNode('B', 440, 14), hostNode('C', 10, 236),
  { id: 'hub', x: 440, y: 150, w: 150, h: 40, label: 'Hub', sub: 'repeats to D and E', kind: 'neutral' }, hostNode('D', 360, 246, 115), hostNode('E', 485, 246, 115)];
const MAC_EDGES: FlowEdge[] = [
  { id: 'l-A', from: 'sw', to: 'A', label: 'port 1', bidir: true }, { id: 'l-B', from: 'sw', to: 'B', label: 'port 2', bidir: true },
  { id: 'l-C', from: 'sw', to: 'C', label: 'port 3', bidir: true }, { id: 'l-hub', from: 'sw', to: 'hub', label: 'port 4', bidir: true },
  { id: 'l-D', from: 'hub', to: 'D', bidir: true }, { id: 'l-E', from: 'hub', to: 'E', bidir: true }];
const ARP_NODES: FlowNode[] = [SW, hostNode('A', 10, 14), hostNode('B', 440, 14), hostNode('C', 10, 236), hostNode('R', 440, 236)];
const ARP_EDGES: FlowEdge[] = [
  { id: 'l-A', from: 'sw', to: 'A', label: 'port 1', bidir: true }, { id: 'l-B', from: 'sw', to: 'B', label: 'port 2', bidir: true },
  { id: 'l-C', from: 'sw', to: 'C', label: 'port 3', bidir: true }, { id: 'l-R', from: 'sw', to: 'R', label: 'port 4', bidir: true }];
const PORT_EDGE: Record<number, string> = { 1: 'l-A', 2: 'l-B', 3: 'l-C', 4: 'l-hub' };
const hostEdge = (id: string) => (id === 'D' || id === 'E' ? 'l-hub' : `l-${id}`);

const PRESET: Frame[] = [{ src: 'A', dst: 'B' }, { src: 'B', dst: 'A' }, { src: 'A', dst: 'B' }, { src: 'D', dst: 'E' }, { src: 'E', dst: 'D' }, { src: 'C', dst: 'bcast' }];
const fname = (f: Frame) => `${f.src} → ${f.dst === 'bcast' ? 'broadcast' : f.dst}`;

function MacTable({ rows, hi }: { rows: MacEntry[]; hi?: string }) {
  return (
    <div className="table-scroll"><table className="t m11-mt" aria-label="MAC address table">
      <thead><tr><th>MAC address</th><th>port</th><th>host</th></tr></thead>
      <tbody>{rows.length === 0 ? <tr><td colSpan={3} className="muted">empty</td></tr> : rows.map(e => (
        <tr key={e.mac} className={e.mac === hi ? 'active' : ''}><td>{e.mac}</td><td>{e.port}</td><td>{e.host}</td></tr>))}</tbody>
    </table></div>
  );
}

function MacMode() {
  const [frames, setFrames] = useState<Frame[]>(PRESET);
  const [src, setSrc] = useState('C'); const [dst, setDst] = useState('A');
  const steps = useMemo(() => switchTrace(frames), [frames]);
  const { i, controls } = useStepper(steps.length, frames.map(fname).join(), 'frame');
  const st = i > 0 ? steps[i - 1] : null;
  const srcMac = st ? HOSTS.find(h => h.id === st.frame.src)!.mac : undefined;
  const outEdges = st ? st.out.map(p => PORT_EDGE[p]) : [];
  const hubCopies = st && (st.out.includes(4) || st.inPort === 4) ? ['l-D', 'l-E'] : [];
  return (
    <>
      <LabInputs>
        <label className="small">from <select value={src} onChange={e => setSrc(e.target.value)}>{HOSTS.map(h => <option key={h.id}>{h.id}</option>)}</select></label>
        <label className="small">to <select value={dst} onChange={e => setDst(e.target.value)}>{HOSTS.filter(h => h.id !== src).map(h => <option key={h.id}>{h.id}</option>)}<option value="bcast">broadcast</option></select></label>
        <button className="small" onClick={() => setFrames(f => [...f, { src, dst: dst === src ? 'bcast' : dst }].slice(-12))}>Add frame</button>
        <button className="small" onClick={() => setFrames(PRESET)}>Example sequence</button>
        <button className="small" onClick={() => setFrames([])}>Clear</button>
      </LabInputs>
      <ol className="m11-frames" aria-label="Frames to send">{frames.map((f, k) => <li key={k} className={k === i - 1 ? 'on' : k < i - 1 ? 'done' : ''}>{k + 1}. {fname(f)}</li>)}</ol>
      {controls}
      <FlowDiagram nodes={MAC_NODES} edges={MAC_EDGES} width={600} height={300} stepKey={i}
        state={st ? { active: ['sw', st.frame.src], edges: [hostEdge(st.frame.src), ...outEdges, ...hubCopies], packet: { edge: hostEdge(st.frame.src), label: fname(st.frame), reverse: true }, changed: st.learned === 'new' ? ['sw'] : [] } : {}}
        label={st ? `Frame ${fname(st.frame)} enters port ${st.inPort}; action ${st.action}${st.out.length ? ' to ports ' + st.out.join(', ') : ''}` : 'Switch with hosts A, B, C on ports 1–3 and a hub with D and E on port 4'} />
      {st && <p className="small"><span className={`m11-act ${st.action}`}>{st.action === 'flood' ? '⇶ FLOOD' : st.action === 'forward' ? '→ FORWARD' : '✕ FILTER'}</span> in on port {st.inPort}{st.out.length ? `, out on port${st.out.length > 1 ? 's' : ''} ${st.out.join(', ')}` : ', sent nowhere'}</p>}
      <StepNote tone={i === steps.length && steps.length ? 'ok' : undefined}>{st ? st.note : frames.length ? 'The MAC table starts empty. Press Next to send the first frame: the switch learns from the source address and decides from the destination address.' : 'Add frames to send.'}</StepNote>
      <MacTable rows={st?.table ?? []} hi={srcMac} />
      <p className="tiny muted">D and E share port 4 through a hub, so a frame from D to E reaches the switch too. Real switches also age entries out (300 s is a common default) and hold the table per VLAN.</p>
    </>
  );
}

function ArpMode() {
  const [dst, setDst] = useState('10.0.0.2');
  const steps = useMemo(() => arpTrace(dst), [dst]);
  const n = steps?.length ?? 0;
  const { i, controls } = useStepper(Math.max(0, n - 1), dst, 'step');
  const st = steps?.[i];
  const pk = st?.pkt;
  return (
    <>
      <LabInputs>
        <label className="small">A (10.0.0.1/24, gateway 10.0.0.254) sends to <input className="mono" value={dst} onChange={e => setDst(e.target.value)} style={{ width: 130 }} aria-label="destination IP" /></label>
        {['10.0.0.2', '198.51.100.7', '10.0.0.9'].map(p => <button key={p} className="small" onClick={() => setDst(p)}>{p}</button>)}
      </LabInputs>
      {!steps ? <div className="callout err" role="alert"><div>Type an IPv4 address such as 10.0.0.2.</div></div> : st && (<>
        {controls}
        <FlowDiagram nodes={ARP_NODES} edges={ARP_EDGES} width={600} height={300} stepKey={i}
          state={{ active: st.at, edges: st.links, packet: pk && st.links[0] ? { edge: st.links[0], label: pk.op ? `ARP ${pk.op}` : 'IPv4 packet', reverse: !st.out } : undefined }}
          label={`${st.title}. Active: ${st.at.join(', ')}`} />
        <StepNote tone={i === n - 1 ? 'ok' : undefined}><b>{st.title}.</b> {st.note}</StepNote>
        <div className="m11-arp">
          {pk && <div><h4 className="small">Frame on the wire</h4><table className="t m11-mt"><tbody>
            <tr><th>Ethernet dst</th><td>{pk.ethDst}</td></tr><tr><th>Ethernet src</th><td>{pk.ethSrc}</td></tr><tr><th>EtherType</th><td>{pk.type}</td></tr>
            {pk.op && <><tr><th>opcode</th><td>{pk.op === 'request' ? '1 (request)' : '2 (reply)'}</td></tr><tr><th>sender MAC / IP</th><td>{pk.sha} / {pk.spa}</td></tr><tr><th>target MAC / IP</th><td>{pk.tha} / {pk.tpa}</td></tr></>}
            {pk.ipDst && <tr><th>IP dst</th><td>{pk.ipDst}</td></tr>}
          </tbody></table></div>}
          <div><h4 className="small">A's ARP cache</h4><table className="t m11-mt"><tbody>{st.cacheA.length ? st.cacheA.map(([ip, m]) => <tr key={ip}><td>{ip}</td><td>{m}</td></tr>) : <tr><td className="muted">empty</td></tr>}</tbody></table>
            <h4 className="small">Target's ARP cache</h4><table className="t m11-mt"><tbody>{st.cacheT.length ? st.cacheT.map(([ip, m]) => <tr key={ip}><td>{ip}</td><td>{m}</td></tr>) : <tr><td className="muted">empty</td></tr>}</tbody></table></div>
          <div><h4 className="small">Switch MAC table</h4><MacTable rows={st.mac} /></div>
        </div>
      </>)}
    </>
  );
}

export function SwitchLab({ mode = 'mac' }: { mode?: 'mac' | 'arp' }) {
  return (
    <LabFrame title={mode === 'arp' ? 'ARP: from IP address to MAC address' : 'L2 switch: MAC learning, flooding and forwarding'} kind="sim"
      objective={mode === 'arp' ? 'See why a host needs the next hop\'s MAC address, how it asks with a broadcast, how the reply fills its cache, and what the switch learns on the way.'
        : 'Send frames between hosts and watch the switch learn source MACs, flood unknown destinations, forward known ones, and filter frames that are already on the right segment.'}>
      <p className="small muted">A model of a single-VLAN learning switch with example addresses; real switches do this in hardware, per VLAN.</p>
      {mode === 'arp' ? <ArpMode /> : <MacMode />}
    </LabFrame>
  );
}
