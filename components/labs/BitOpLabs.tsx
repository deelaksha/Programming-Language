'use client';
import { useState } from 'react';
import * as B from '@/lib/binary';
import { BitRow, LabFrame, Val, useStepper } from './common';

/* ---------------- ripple-carry adder ---------------- */
export function AdderLab() {
  const [a, setA] = useState(0b01011011);
  const [b, setB] = useState(0b00110110);
  const bits = 8;
  const tr = B.addTrace(a, b, bits);
  const st = useStepper(bits, `${a}-${b}`);
  const done = st.i >= bits;
  // columns MSB..LSB for display; step k reveals column pos < k
  const cols = Array.from({ length: bits }, (_, c) => bits - 1 - c);
  const cell = (pos: number, v: number | string, extra?: string) => (
    <td key={pos} style={{ width: 38, background: st.i - 1 === pos ? 'var(--hi)' : undefined }} className={extra}>{v}</td>
  );
  const op = (label: string, v: number, set: (n: number) => void) => (
    <label className="small">{label} = <input type="number" min={0} max={255} value={v} onChange={e => set(B.toUnsigned(Math.trunc(+e.target.value || 0), 8))} style={{ width: 70 }} />
      <span className="mono muted"> ({B.toSigned(v, 8)} signed)</span></label>
  );
  const s = tr.steps;
  return (
    <LabFrame title="8-bit ripple-carry adder" kind="real">
      <div className="row" style={{ marginBottom: 8 }}>
        {op('a', a, setA)}{op('b', b, setB)}
        <button className="small" onClick={() => { setA(127); setB(1); }}>127 + 1</button>
        <button className="small" onClick={() => { setA(255); setB(1); }}>255 + 1</button>
        <button className="small" onClick={() => { setA(200); setB(100); }}>200 + 100</button>
        <button className="small" onClick={() => { setA(0b1011); setB(0b0110); }}>1011 + 0110</button>
      </div>
      {st.controls}
      <table className="t" style={{ marginTop: 10 }}>
        <thead><tr><th></th>{cols.map(p => <th key={p}>b{p}</th>)}<th>dec</th></tr></thead>
        <tbody>
          <tr><th className="muted">carry in</th>{cols.map(p => cell(p, p < st.i ? (s[p].carryIn ? '1' : '0') : '', s[p].carryIn && p < st.i ? 'tk-num' : ''))}<td></td></tr>
          <tr><th>a</th>{cols.map(p => cell(p, s[p].a))}<td>{a}</td></tr>
          <tr><th>+ b</th>{cols.map(p => cell(p, s[p].b))}<td>{b}</td></tr>
          <tr><th>sum</th>{cols.map(p => cell(p, p < st.i ? <b>{s[p].sum}</b> as any : ''))}<td>{done ? tr.result : ''}</td></tr>
          <tr><th className="muted">carry out</th>{cols.map(p => cell(p, p < st.i ? s[p].carryOut : ''))}<td></td></tr>
        </tbody>
      </table>
      {st.i > 0 && !done && (() => { const c = s[st.i - 1]; return (
        <p className="small fade-in" key={st.i}>Column b{c.pos}: {c.a} + {c.b} + carry {c.carryIn} = {c.a + c.b + c.carryIn} → write <b>{c.sum}</b>, carry <b>{c.carryOut}</b> into column b{c.pos + 1}{c.pos === 7 ? ' (out of the byte!)' : ''}.
          <span className="muted"> Full adder: sum = a XOR b XOR cin; carry = (a AND b) OR (cin AND (a XOR b)).</span></p>); })()}
      {done && (
        <div className="vals fade-in">
          <Val label="8-bit result">{tr.result} (0x{B.toBase(tr.result, 16, 2)})</Val>
          <Val label="True sum">{a + b}</Val>
          <Val label="CF carry flag">{tr.carryFlag ? '1 — unsigned overflow' : '0'}</Val>
          <Val label="OF overflow flag">{tr.overflowFlag ? '1 — signed overflow' : '0'}</Val>
          <Val label="ZF zero flag">{tr.zeroFlag ? 1 : 0}</Val>
          <Val label="SF sign flag">{tr.signFlag ? 1 : 0}</Val>
        </div>
      )}
      <p className="small muted">The flags are what an x86-64 <code>add</code> instruction on 8-bit registers would set. The adder itself does not know whether you meant signed or unsigned — the same bits are correct for both; only the flags you check differ.</p>
    </LabFrame>
  );
}

/* ---------------- shifts ---------------- */
export function ShiftLab() {
  const [v, setV] = useState(0b00010110);
  const [signed, setSigned] = useState(false);
  const [last, setLast] = useState<{ op: string; out: number; fill: number[] } | null>(null);
  const bits = B.bitsOf(v, 8);
  const shift = (dir: 'l' | 'r') => {
    if (dir === 'l') {
      setLast({ op: '<< 1', out: bits[0], fill: [7] });
      setV(B.toUnsigned(v << 1, 8));
    } else {
      setLast({ op: signed && bits[0] ? '>> 1 (arithmetic: sign bit copied)' : '>> 1', out: bits[7], fill: [0] });
      setV(signed ? B.toUnsigned(B.toSigned(v, 8) >> 1, 8) : v >>> 1);
    }
  };
  const view = signed ? B.toSigned(v, 8) : v;
  return (
    <LabFrame title="Shift lab (8-bit)" kind="real">
      <div className="row" style={{ marginBottom: 10 }}>
        <button className={`small ${!signed ? 'on' : ''}`} onClick={() => setSigned(false)}>uint8_t (logical &gt;&gt;)</button>
        <button className={`small ${signed ? 'on' : ''}`} onClick={() => setSigned(true)}>int8_t (arithmetic &gt;&gt; in gcc)</button>
        <button className="small" onClick={() => { setV(1); setLast(null); }}>v = 1</button>
        <button className="small" onClick={() => { setV(0xf0); setLast(null); }}>v = 0xF0</button>
      </div>
      <BitRow bits={bits} onToggle={i => { const b = [...bits]; b[i] ^= 1; setV(B.fromBits(b)); setLast(null); }} colors={i => last?.fill.includes(i) ? 'var(--accent2)' : undefined} />
      <div className="row" style={{ marginTop: 10 }}>
        <button onClick={() => shift('l')}>v &lt;&lt;= 1</button>
        <button onClick={() => shift('r')}>v &gt;&gt;= 1</button>
        <span className="mono">v = {view} (0x{B.toBase(v, 16, 2)})</span>
      </div>
      {last && <p className="small fade-in">Last op <code>{last.op}</code>: bit shifted out = <b>{last.out}</b> (an x86 CPU puts it in the carry flag). The green-bordered position was filled in.</p>}
      <p className="small muted">Left shift by 1 = ×2 while nothing falls off. Right shift by 1 = ÷2 rounding down (toward −∞ for arithmetic shifts of negative numbers).</p>
    </LabFrame>
  );
}

/* ---------------- bit masking ---------------- */
type MOp = 'set' | 'clear' | 'toggle' | 'check';
export function BitmaskLab() {
  const [x, setX] = useState(0b10100101);
  const [k, setK] = useState(3);
  const [op, setOp] = useState<MOp>('set');
  const [fShift, setFShift] = useState(5);
  const [fWidth, setFWidth] = useState(3);
  const mask = 1 << k;
  const operand = op === 'clear' ? B.toUnsigned(~mask, 8) : mask;
  const result = op === 'set' ? x | mask : op === 'clear' ? x & ~mask & 0xff : op === 'toggle' ? x ^ mask : x & mask;
  const code = { set: `x |= (1u << ${k});`, clear: `x &= ~(1u << ${k});`, toggle: `x ^= (1u << ${k});`, check: `if (x & (1u << ${k})) …   /* or (x >> ${k}) & 1 */` }[op];
  const sym = { set: '|', clear: '&', toggle: '^', check: '&' }[op];
  const xb = B.bitsOf(x, 8), rb = B.bitsOf(result, 8);
  const fmask = (1 << fWidth) - 1;
  const field = (x >> fShift) & fmask;
  return (
    <LabFrame title="Bit-mask visualizer" kind="real">
      <div className="row" style={{ marginBottom: 10 }}>
        {(['set', 'clear', 'toggle', 'check'] as MOp[]).map(o => <button key={o} className={`small ${op === o ? 'on' : ''}`} onClick={() => setOp(o)}>{o}</button>)}
        <span className="small muted">bit k =</span>
        <select value={k} onChange={e => setK(+e.target.value)} aria-label="bit position">{[0, 1, 2, 3, 4, 5, 6, 7].map(i => <option key={i}>{i}</option>)}</select>
      </div>
      <table className="t">
        <tbody>
          <tr><th>x</th><td><BitRow bits={xb} onToggle={i => { const b = [...xb]; b[i] ^= 1; setX(B.fromBits(b)); }} labels={false} /></td><td>0x{B.toBase(x, 16, 2)}</td></tr>
          <tr><th>{sym} {op === 'clear' ? '~mask' : 'mask'}</th><td><BitRow bits={B.bitsOf(operand, 8)} labels={false} colors={i => 7 - i === k ? 'var(--warn)' : undefined} /></td><td>0x{B.toBase(operand, 16, 2)}</td></tr>
          <tr><th>result</th><td><BitRow bits={rb} labels={false} dim={i => op === 'check' && 7 - i !== k} colors={i => xb[i] !== rb[i] && op !== 'check' ? 'var(--accent2)' : undefined} /></td><td>0x{B.toBase(result, 16, 2)}</td></tr>
        </tbody>
      </table>
      <p className="mono" style={{ marginTop: 8 }}>{code}</p>
      {op === 'check'
        ? <div className="callout info">Bit {k} is <b>{result ? 'SET' : 'CLEAR'}</b>: x &amp; mask = {result} ({result ? 'non-zero → true' : '0 → false'}).</div>
        : <div className="row"><button className="primary" onClick={() => setX(result)}>Apply to x</button><span className="small muted">Changed bits have a green border. Only bit {k} can change.</span></div>}
      <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '14px 0' }} />
      <b className="small">Field extraction: (x &gt;&gt; shift) &amp; ((1 &lt;&lt; width) − 1)</b>
      <div className="row" style={{ marginTop: 6 }}>
        <label className="small">shift <input type="number" min={0} max={7} value={fShift} onChange={e => setFShift(Math.max(0, Math.min(7, +e.target.value)))} style={{ width: 60 }} /></label>
        <label className="small">width <input type="number" min={1} max={8} value={fWidth} onChange={e => setFWidth(Math.max(1, Math.min(8 - fShift, +e.target.value)))} style={{ width: 60 }} /></label>
        <span className="mono">({`0x${B.toBase(x, 16, 2)} >> ${fShift}) & 0x${fmask.toString(16)}`} = <b>{field}</b></span>
      </div>
      <BitRow bits={xb} labels={false} dim={i => { const p = 7 - i; return p < fShift || p >= fShift + fWidth; }} />
      <p className="small muted">The same pattern extracts the 12-bit VLAN ID from a TCI or the 4-bit IHL from an IPv4 header.</p>
    </LabFrame>
  );
}
