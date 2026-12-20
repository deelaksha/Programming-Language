'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { parseCidr, subnetInfo, intToIp, bits32, ipToInt, parseRoutes, lpmTrace } from '@/lib/viz/m11-net';

/** 32 bits as four octets; the first `len` bits (the prefix) are marked. */
function Bits({ v, len, label }: { v: number; len: number; label: string }) {
  const b = bits32(v);
  return (
    <div className="m11-bits" aria-label={`${label}: ${intToIp(v)}`}>
      <span className="m11-bl">{label}</span>
      <span className="m11-oct">{[0, 1, 2, 3].map(o => (
        <span key={o}>{b.slice(o * 8, o * 8 + 8).map((x, k) => <i key={k} className={o * 8 + k < len ? 'p' : 'h'}>{x}</i>)}</span>))}</span>
      <span className="mono m11-dd">{intToIp(v)}</span>
    </div>
  );
}

function SubnetMode() {
  const [txt, setTxt] = useState('192.168.10.77/26');
  const c = parseCidr(txt);
  const s = c ? subnetInfo(c.addr, c.len) : null;
  const { i, controls } = useStepper(5, txt, 'step');
  const notes = s ? [
    `The address ${intToIp(s.addr)} with prefix length /${s.len}: the first ${s.len} bits (marked) are the network part, the other ${32 - s.len} the host part.`,
    `The mask has ${s.len} one-bits followed by ${32 - s.len} zero-bits: ${intToIp(s.mask)}. "/${s.len}" and "${intToIp(s.mask)}" say the same thing.`,
    `Network address = address AND mask: keep the prefix bits, clear the host bits → ${intToIp(s.network)}.`,
    `Wildcard (host mask) = NOT mask → ${intToIp(s.wildcard)}: the bits that are free to vary inside the subnet.`,
    `Broadcast address = network OR wildcard: set all host bits → ${intToIp(s.broadcast)}.`,
    `${s.note} Hosts: ${intToIp(s.first)} – ${intToIp(s.last)}.`,
  ] : [];
  return (
    <>
      <LabInputs>
        <label className="small">address/prefix <input className="mono" value={txt} onChange={e => setTxt(e.target.value)} style={{ width: 170 }} aria-label="address and prefix length" /></label>
        {['192.168.10.77/26', '10.20.30.40/8', '172.16.5.1/20', '203.0.113.9/31'].map(p => <button key={p} className="small" onClick={() => setTxt(p)}>{p}</button>)}
      </LabInputs>
      {!s ? <div className="callout err" role="alert"><div>Write an address and prefix length such as 192.168.10.77/26 (prefix 0–32).</div></div> : <>
        {controls}
        <div className="m11-bitbox">
          <Bits v={s.addr} len={s.len} label="address" />
          {i >= 1 && <Bits v={s.mask} len={s.len} label="mask" />}
          {i >= 2 && <Bits v={s.network} len={s.len} label="network" />}
          {i >= 3 && <Bits v={s.wildcard} len={s.len} label="wildcard" />}
          {i >= 4 && <Bits v={s.broadcast} len={s.len} label="broadcast" />}
        </div>
        <p className="legend small"><span className="sw" style={{ '--c': 'var(--accent)' } as React.CSSProperties}>prefix (network) bits</span><span className="sw" style={{ '--c': 'var(--text-3)' } as React.CSSProperties}>host bits</span></p>
        <StepNote tone={i === 5 ? 'ok' : undefined}>{notes[i]}</StepNote>
        {i === 5 && <div className="m11-vals"><Val label="network">{intToIp(s.network)}/{s.len}</Val><Val label="mask">{intToIp(s.mask)}</Val><Val label="broadcast">{s.len >= 31 ? 'none' : intToIp(s.broadcast)}</Val><Val label="usable hosts">{s.hosts}</Val></div>}
      </>}
    </>
  );
}

const ROUTES = '0.0.0.0/0 via 192.0.2.254\n10.0.0.0/8 via 10.255.0.1\n10.1.0.0/16 via 10.0.0.2\n10.1.2.0/24 dev eth1';
function LpmMode() {
  const [rt, setRt] = useState(ROUTES);
  const [dst, setDst] = useState('10.1.2.3');
  const { routes, errors } = useMemo(() => parseRoutes(rt), [rt]);
  const d = ipToInt(dst);
  const tr = useMemo(() => (d === null ? null : lpmTrace(routes, d)), [routes, d]);
  const { i, controls } = useStepper(routes.length, `${rt}|${dst}`, 'route');
  const cur = tr && i > 0 ? tr.steps[i - 1] : null;
  const best = cur?.best ?? null;
  return (
    <>
      <div className="m11-lpmin">
        <label className="small">routing table (one route per line)<textarea className="mono" rows={5} value={rt} onChange={e => setRt(e.target.value)} aria-label="routing table" /></label>
        <LabInputs>
          <label className="small">destination <input className="mono" value={dst} onChange={e => setDst(e.target.value)} style={{ width: 130 }} aria-label="destination IP" /></label>
          {['10.1.2.3', '10.1.9.9', '10.200.0.1', '203.0.113.5'].map(p => <button key={p} className="small" onClick={() => setDst(p)}>{p}</button>)}
        </LabInputs>
      </div>
      {errors.length > 0 && <div className="callout err" role="alert"><div>{errors.join('; ')}</div></div>}
      {d === null ? <div className="callout err" role="alert"><div>Destination must be an IPv4 address.</div></div> : tr && <>
        {controls}
        {cur && <div className="m11-bitbox"><Bits v={d} len={routes[cur.r].len} label="destination" /><Bits v={routes[cur.r].prefix} len={routes[cur.r].len} label={`/${routes[cur.r].len} prefix`} /></div>}
        <div className="table-scroll"><table className="t m11-rt" aria-label="Routing table lookup">
          <thead><tr><th>prefix</th><th>next hop</th><th>dst AND mask</th><th>match?</th></tr></thead>
          <tbody>{routes.map((r, k) => { const s = tr.steps[k]; const seen = k < i; return (
            <tr key={k} className={`${k === i - 1 ? 'active' : ''} ${i === routes.length && k === tr.best ? 'm11-best' : ''}`}>
              <td>{intToIp(r.prefix)}/{r.len}{r.fixed ? ' *' : ''}</td><td>{r.nh}</td><td>{seen ? intToIp(s.masked) : ''}</td>
              <td>{seen ? (s.match ? (k === best ? '✓ best so far' : '✓') : '✗') : ''}</td></tr>); })}</tbody>
        </table></div>
        {routes.some(r => r.fixed) && <p className="tiny muted">* host bits were set in the prefix you typed; they were cleared (the kernel rejects such a route with "Invalid prefix for given prefix length").</p>}
        <StepNote tone={i === routes.length ? (tr.best === null ? 'err' : 'ok') : undefined}>
          {i === 0 ? `Look up ${dst}: compare it with every route. A route matches when the first /len bits of the destination equal the prefix; among all matches the longest prefix (most specific) wins.`
            : i < routes.length ? cur!.note
            : tr.best === null ? `${cur ? cur.note + ' ' : ''}No route matched and there is no default route (0.0.0.0/0): the packet is dropped and the sender gets "Network is unreachable" (or an ICMP destination-unreachable from a router).`
            : `${cur!.note} Result: ${dst} → ${intToIp(routes[tr.best].prefix)}/${routes[tr.best].len}, ${routes[tr.best].nh}.`}
        </StepNote>
        <p className="tiny muted">Checking every route is O(n). Real routers use a trie (Linux: an LC-trie for IPv4) or a TCAM in the switch ASIC, which compares all entries in parallel; the answer is the same.</p>
      </>}
    </>
  );
}

export function RouteLab({ mode = 'lpm' }: { mode?: 'subnet' | 'lpm' }) {
  return (
    <LabFrame title={mode === 'subnet' ? 'Subnet calculator' : 'Longest-prefix-match routing'} kind="real"
      objective={mode === 'subnet' ? 'Turn an address and prefix length into mask, network, broadcast and host range, one bitwise operation at a time.' : 'Look up a destination in a routing table route by route, and see why the most specific matching prefix wins.'}>
      {mode === 'subnet' ? <SubnetMode /> : <LpmMode />}
    </LabFrame>
  );
}
