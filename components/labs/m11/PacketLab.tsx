'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, Val, useStepper } from '../common';
import { ByteStrip } from '../../viz/Flow';
import { buildPacket, csumSteps, pseudoHeader, protoNum, parseIPv4, EXAMPLE, TCP_FLAGS, hex2, hex4, verifies, L4, PacketSpec, Layer } from '@/lib/viz/m11-packet';

const LAYER: Record<Layer, [string, string]> = {
  eth: ['Ethernet', 'var(--f-a)'], vlan: ['802.1Q tag', 'var(--f-e)'], ip: ['IPv4', 'var(--f-b)'], l4: ['L4', 'var(--f-c)'], payload: ['data', 'var(--text-3)'],
};
const num = (v: string, max: number) => Math.max(0, Math.min(max, Number.parseInt(v || '0', 10) || 0));

function NumIn({ label, value, max, on }: { label: string; value: number; max: number; on: (n: number) => void }) {
  return <label className="m11-in"><span>{label}</span><input type="number" min={0} max={max} value={value} onChange={e => on(num(e.target.value, max))} /></label>;
}
function TxtIn({ label, value, on, bad }: { label: string; value: string; on: (s: string) => void; bad?: boolean }) {
  return <label className="m11-in"><span>{label}</span><input className="mono" value={value} aria-invalid={bad} onChange={e => on(e.target.value)} /></label>;
}

export function PacketLab({ vlan = false, proto = 'udp', focus = 'fields' }: { vlan?: boolean; proto?: L4; focus?: 'fields' | 'checksum' }) {
  const [s, setS] = useState<PacketSpec>({ ...EXAMPLE, vlan, proto, ...(proto === 'tcp' ? { dstPort: 80, payload: '' } : {}) });
  const set = (p: Partial<PacketSpec>) => setS(x => ({ ...x, ...p }));
  const b = useMemo(() => buildPacket(s), [s]);
  const l4name = s.proto.toUpperCase();
  const st = useStepper(b.fields.length, `${s.proto}${s.vlan}${s.payload.length}`, 'field');
  const fi = Math.min(st.i, b.fields.length);
  const cur = fi > 0 ? b.fields[fi - 1] : null;
  const fieldAt = (k: number) => b.fields.find(f => k >= f.off && k < f.off + f.len)!;

  // checksum walk-through: IPv4 header, or the L4 checksum (with its pseudo-header for UDP/TCP)
  const [ck, setCk] = useState<'ip' | 'l4'>('ip');
  const sip = parseIPv4(s.src) ?? [0, 0, 0, 0], dip = parseIPv4(s.dst) ?? [0, 0, 0, 0];
  const ipHdr = b.bytes.slice(b.ipStart, b.ipStart + 20); const ipZero = ipHdr.slice(); ipZero[10] = ipZero[11] = 0;
  const seg = b.bytes.slice(b.l4Start); const at = s.proto === 'udp' ? 6 : s.proto === 'tcp' ? 16 : 2;
  const segZero = seg.slice(); segZero[at] = segZero[at + 1] = 0;
  const ph = s.proto === 'icmp' ? [] : pseudoHeader(sip, dip, protoNum(s.proto), seg.length);
  const data = ck === 'ip' ? ipZero : [...ph, ...segZero];
  const cs = csumSteps(data);
  const cst = useStepper(cs.steps.length + 1, `${ck}${b.bytes.join(',')}`, 'word');
  const cw = cst.i > 0 && cst.i <= cs.steps.length ? cs.steps[cst.i - 1] : null;
  const csDone = cst.i > cs.steps.length;
  const result = ck === 'ip' ? b.ipCsum : b.l4Csum;

  const fieldsPanel = (
    <div className="lab-sub" key="f">
      <h4>Serialize field by field</h4>
      {st.controls}
      <div className="m11-hex" role="group" aria-label="Packet bytes in network order">
        {b.bytes.map((x, k) => { const f = fieldAt(k); const on = cur && k >= cur.off && k < cur.off + cur.len; return (
          <span key={k} className={`m11-byte ${on ? 'on' : ''} ${fi > 0 && k >= (cur ? cur.off + cur.len : 0) ? 'todo' : ''}`} style={{ '--c': LAYER[f.layer][1] } as React.CSSProperties}
            title={`offset ${k}: ${f.name}`}><small>{k}</small>{hex2(x)}</span>); })}
      </div>
      <p className="legend small">{(Object.keys(LAYER) as Layer[]).filter(l => l !== 'vlan' || s.vlan).map(l => <span key={l} className="sw" style={{ '--c': LAYER[l][1] } as React.CSSProperties}>{LAYER[l][0]}</span>)}<span>current field: outlined in orange</span></p>
      <StepNote tone={fi === b.fields.length ? 'ok' : undefined}>
        {!cur ? `${b.bytes.length} bytes in network order (most significant byte first). Press Next to write the header one field at a time, the way a C program fills a buffer.`
          : <>Bytes {cur.off}–{cur.off + cur.len - 1} ({LAYER[cur.layer][0]}): <b>{cur.name}</b> = <span className="mono">{b.bytes.slice(cur.off, cur.off + cur.len).map(hex2).join(' ')}</span> → {cur.text}.
            {fi < b.fields.length ? <span className="muted"> Next: {b.fields[fi].name}.</span> : <span> Done: a {b.bytes.length}-byte frame (the NIC adds the 4-byte FCS{b.bytes.length < 60 ? ` and ${60 - b.bytes.length} bytes of padding to reach the 64-byte minimum` : ''}).</span>}</>}
      </StepNote>
      <div className="table-scroll"><table className="t m11-ft">
        <thead><tr><th>offset</th><th>layer</th><th>field</th><th>bytes</th><th>meaning</th></tr></thead>
        <tbody>{b.fields.slice(0, fi || b.fields.length).map((f, k) => (
          <tr key={k} className={k === fi - 1 ? 'active' : ''}><td>{f.off}</td><td>{LAYER[f.layer][0]}</td><td className="m11-l">{f.name}</td><td>{b.bytes.slice(f.off, f.off + f.len).map(hex2).join(' ')}</td><td className="m11-l">{f.text}</td></tr>))}</tbody>
      </table></div>
      <details className="small"><summary>As a C array</summary>
        <pre className="code m11-pre">{`uint8_t frame[${b.bytes.length}] = {\n` + Array.from({ length: Math.ceil(b.bytes.length / 12) }, (_, r) => '    ' + b.bytes.slice(r * 12, r * 12 + 12).map(x => '0x' + hex2(x)).join(', ')).join(',\n') + '\n};'}</pre>
      </details>
    </div>
  );

  const ckPanel = (
    <div className="lab-sub" key="c">
      <h4>Compute a checksum</h4>
      <div className="seg sm" role="group" aria-label="Which checksum">
        <button className={ck === 'ip' ? 'on' : ''} aria-pressed={ck === 'ip'} onClick={() => setCk('ip')}>IPv4 header</button>
        <button className={ck === 'l4' ? 'on' : ''} aria-pressed={ck === 'l4'} onClick={() => setCk('l4')}>{l4name}{s.proto === 'icmp' ? '' : ' (with pseudo-header)'}</button>
      </div>
      {ck === 'l4' && s.proto !== 'icmp' && <ByteStrip bytes={ph} base={0} label="pseudo-header (not sent): source IP, destination IP, zero, protocol, length" />}
      <ByteStrip bytes={ck === 'ip' ? ipZero : segZero} base={0} label={ck === 'ip' ? 'IPv4 header with the checksum field set to 0' : `${l4name} header + data with the checksum field set to 0`} />
      {cst.controls}
      <StepNote tone={csDone ? 'ok' : undefined}>
        {cst.i === 0 ? `Add the ${data.length} bytes as ${cs.steps.length} big-endian 16-bit words${data.length % 2 ? ' (the odd last byte is padded with a zero byte)' : ''}. Any carry out of bit 15 is added back into bit 0 (one's-complement addition).`
          : cw ? <>Word {cst.i}: bytes {cw.i}–{cw.i + 1} = <span className="mono">0x{hex4(cw.word)}</span>. Sum so far <span className="mono">0x{hex4(cw.sum)}</span>{cw.carry ? ' (a carry came out of bit 15 and was added back at the bottom)' : ''}.</>
          : <>Invert every bit of the sum: ~0x{hex4(cs.sum)} = <b className="mono">0x{hex4(cs.csum)}</b>{ck === 'l4' && s.proto === 'udp' && cs.csum === 0 ? ', sent as 0xffff because 0 means "no checksum" in UDP' : ''}. That goes into the checksum field. The receiver adds everything including the checksum and expects 0xffff: {verifies(ck === 'ip' ? ipHdr : [...ph, ...seg]) ? 'it does ✓' : 'mismatch ✗'}.</>}
      </StepNote>
      <div className="table-scroll"><table className="t m11-ck">
        <thead><tr><th>#</th><th>bytes</th><th>word</th><th>running sum</th></tr></thead>
        <tbody>{cs.steps.slice(0, Math.min(cst.i, cs.steps.length)).map((w, k) => (
          <tr key={k} className={k === cst.i - 1 ? 'active' : ''}><td>{k + 1}</td><td>{w.i}–{w.i + 1}</td><td>0x{hex4(w.word)}</td><td>0x{hex4(w.sum)}{w.carry ? ' ↺ carry' : ''}</td></tr>))}</tbody>
      </table></div>
      <div className="m11-vals"><Val label="checksum in the packet">0x{hex4(result)}</Val><Val label="IPv4 header checksum">0x{hex4(b.ipCsum)}</Val><Val label={`${l4name} checksum`}>0x{hex4(b.l4Csum)}</Val></div>
    </div>
  );

  return (
    <LabFrame title="Packet builder" kind="real"
      objective="Edit the header fields of an Ethernet / IPv4 / UDP, TCP or ICMP packet, see its bytes in network order, and compute its checksums.">
      <p className="small muted">The bytes and checksums are computed exactly. The default values are examples (documentation addresses 192.0.2.0/24 and 198.51.100.0/24, locally administered MACs); the default UDP frame and the TCP/ICMP variants were checked with tcpdump 4.99.4, which reported the checksums as correct.</p>
      <div className="m11-form">
        <fieldset style={{ '--c': LAYER.eth[1] } as React.CSSProperties}><legend>Ethernet</legend>
          <TxtIn label="dst MAC" value={s.dstMac} on={v => set({ dstMac: v })} /><TxtIn label="src MAC" value={s.srcMac} on={v => set({ srcMac: v })} />
          <label className="m11-chk"><input type="checkbox" checked={s.vlan} onChange={e => set({ vlan: e.target.checked })} /> 802.1Q VLAN tag</label>
          {s.vlan && <><NumIn label="VLAN ID" value={s.vid} max={4095} on={v => set({ vid: v })} /><NumIn label="PCP" value={s.pcp} max={7} on={v => set({ pcp: v })} /><NumIn label="DEI" value={s.dei} max={1} on={v => set({ dei: v })} /></>}
        </fieldset>
        <fieldset style={{ '--c': LAYER.ip[1] } as React.CSSProperties}><legend>IPv4</legend>
          <TxtIn label="src IP" value={s.src} on={v => set({ src: v })} /><TxtIn label="dst IP" value={s.dst} on={v => set({ dst: v })} />
          <NumIn label="TTL" value={s.ttl} max={255} on={v => set({ ttl: v })} /><NumIn label="ID" value={s.ipId} max={65535} on={v => set({ ipId: v })} />
          <NumIn label="DSCP" value={s.dscp} max={63} on={v => set({ dscp: v })} />
          <label className="m11-chk"><input type="checkbox" checked={s.df} onChange={e => set({ df: e.target.checked })} /> DF</label>
        </fieldset>
        <fieldset style={{ '--c': LAYER.l4[1] } as React.CSSProperties}><legend>Transport</legend>
          <div className="seg sm" role="group" aria-label="Protocol">{(['udp', 'tcp', 'icmp'] as L4[]).map(p => <button key={p} className={s.proto === p ? 'on' : ''} aria-pressed={s.proto === p} onClick={() => set({ proto: p })}>{p.toUpperCase()}</button>)}</div>
          {s.proto !== 'icmp' && <><NumIn label="src port" value={s.srcPort} max={65535} on={v => set({ srcPort: v })} /><NumIn label="dst port" value={s.dstPort} max={65535} on={v => set({ dstPort: v })} /></>}
          {s.proto === 'tcp' && <><NumIn label="seq" value={s.seq} max={4294967295} on={v => set({ seq: v })} /><NumIn label="ack" value={s.ack} max={4294967295} on={v => set({ ack: v })} />
            <NumIn label="window" value={s.window} max={65535} on={v => set({ window: v })} />
            <div className="m11-flags" role="group" aria-label="TCP flags">{TCP_FLAGS.map(([n, bit]) => <label key={n} className="m11-chk"><input type="checkbox" checked={!!(s.tcpFlags & bit)} onChange={() => set({ tcpFlags: s.tcpFlags ^ bit })} /> {n}</label>)}</div></>}
          {s.proto === 'icmp' && <><NumIn label="type" value={s.icmpType} max={255} on={v => set({ icmpType: v })} /><NumIn label="code" value={s.icmpCode} max={255} on={v => set({ icmpCode: v })} />
            <NumIn label="id" value={s.icmpId} max={65535} on={v => set({ icmpId: v })} /><NumIn label="seq" value={s.icmpSeq} max={65535} on={v => set({ icmpSeq: v })} /></>}
          <TxtIn label="data (text)" value={s.payload} on={v => set({ payload: v.slice(0, 64) })} />
        </fieldset>
      </div>
      {b.errors.length > 0 && <div className="callout err" role="alert"><div>{b.errors.join('; ')}. Fields that cannot be parsed are written as zeros.</div></div>}
      {focus === 'checksum' ? [ckPanel, fieldsPanel] : [fieldsPanel, ckPanel]}
    </LabFrame>
  );
}
