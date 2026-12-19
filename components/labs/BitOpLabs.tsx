'use client';
import { useState } from 'react';
import * as B from '@/lib/binary';
import { BitRow, LabFrame, LabInputs, StepNote, Val, useStepper } from './common';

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
    <td key={pos} className={`bitcol ${st.i - 1 === pos ? 'cur' : ''} ${extra ?? ''}`}>{v}</td>
  );
  const op = (label: string, v: number, set: (n: number) => void) => (
    <label className="small">{label} = <input type="number" min={0} max={255} value={v} onChange={e => set(B.toUnsigned(Math.trunc(+e.target.value || 0), 8))} style={{ width: 70 }} />
      <span className="mono muted"> ({B.toSigned(v, 8)} signed)</span></label>
  );
  const s = tr.steps;
  return (
    <LabFrame title="8-bit ripple-carry adder" kind="real" objective="Add two bytes one column at a time, the way a chain of full adders does, and see where the carry flag and overflow flag come from.">
      <LabInputs>
        {op('a', a, setA)}{op('b', b, setB)}
        <button className="small" onClick={() => { setA(127); setB(1); }}>127 + 1</button>
        <button className="small" onClick={() => { setA(255); setB(1); }}>255 + 1</button>
        <button className="small" onClick={() => { setA(200); setB(100); }}>200 + 100</button>
        <button className="small" onClick={() => { setA(0b1011); setB(0b0110); }}>1011 + 0110</button>
      </LabInputs>
      {st.controls}
      <div className="table-scroll"><table className="t">
        <thead><tr><th></th>{cols.map(p => <th key={p}>b{p}</th>)}<th>dec</th></tr></thead>
        <tbody>
          <tr><th className="muted">carry in</th>{cols.map(p => cell(p, p < st.i ? (s[p].carryIn ? '1' : '0') : '', s[p].carryIn && p < st.i ? 'tk-num' : ''))}<td></td></tr>
          <tr><th>a</th>{cols.map(p => cell(p, s[p].a))}<td>{a}</td></tr>
          <tr><th>+ b</th>{cols.map(p => cell(p, s[p].b))}<td>{b}</td></tr>
          <tr><th>sum</th>{cols.map(p => cell(p, p < st.i ? <b>{s[p].sum}</b> as any : ''))}<td>{done ? tr.result : ''}</td></tr>
          <tr><th className="muted">carry out</th>{cols.map(p => cell(p, p < st.i ? s[p].carryOut : ''))}<td></td></tr>
        </tbody>
      </table></div>
      <StepNote>{st.i === 0 ? 'Press Play or Next to add the rightmost column (b0) first.' : (() => { const c = s[st.i - 1]; return (
        <>Column b{c.pos}: {c.a} + {c.b} + carry {c.carryIn} = {c.a + c.b + c.carryIn} → write <b>{c.sum}</b>, carry <b>{c.carryOut}</b> {c.pos === 7 ? 'out of the byte (this becomes the carry flag)' : `into column b${c.pos + 1}`}.
          <span className="muted"> Full adder: sum = a XOR b XOR cin; carry = (a AND b) OR (cin AND (a XOR b)).</span></>); })()}</StepNote>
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
  const [v, setV] = useState(0b10010110);
  const [signed, setSigned] = useState(false);
  const [dir, setDir] = useState<'l' | 'r'>('l');
  const [n, setN] = useState(2);
  // states[j] = the value after j single-bit shifts
  const states = [v];
  for (let j = 0; j < n; j++) {
    const s = states[j];
    states.push(dir === 'l' ? B.toUnsigned(s << 1, 8) : signed ? B.toUnsigned(B.toSigned(s, 8) >> 1, 8) : s >>> 1);
  }
  const st = useStepper(n, `${v}-${signed}-${dir}-${n}`, 'shift');
  const cur = states[st.i];
  const before = st.i > 0 ? states[st.i - 1] : null;
  const outBit = before === null ? null : dir === 'l' ? (before >> 7) & 1 : before & 1;
  const fillPos = dir === 'l' ? 7 : 0;            // index in the MSB-first row that was filled in
  const fillVal = before === null ? null : B.bitsOf(cur, 8)[fillPos];
  const show = (u: number) => signed ? B.toSigned(u, 8) : u;
  const op = dir === 'l' ? '<<' : '>>';
  const final = states[n];
  return (
    <LabFrame title="Shift lab (8-bit)" kind="real" objective="Watch every bit move one place per shift, see which bit falls off the end and what fills the empty position.">
      <LabInputs>
        <div className="seg" role="group" aria-label="Type">
          <button className={!signed ? 'on' : ''} aria-pressed={!signed} onClick={() => setSigned(false)}>uint8_t</button>
          <button className={signed ? 'on' : ''} aria-pressed={signed} onClick={() => setSigned(true)}>int8_t</button>
        </div>
        <div className="seg" role="group" aria-label="Direction">
          <button className={dir === 'l' ? 'on' : ''} aria-pressed={dir === 'l'} onClick={() => setDir('l')}>v &lt;&lt; n</button>
          <button className={dir === 'r' ? 'on' : ''} aria-pressed={dir === 'r'} onClick={() => setDir('r')}>v &gt;&gt; n</button>
        </div>
        <label className="small">n = <select value={n} onChange={e => setN(+e.target.value)} aria-label="shift amount">{[1, 2, 3, 4, 5, 6, 7].map(k => <option key={k}>{k}</option>)}</select></label>
        <button className="small" onClick={() => setV(1)}>v = 1</button>
        <button className="small" onClick={() => setV(0xf0)}>v = 0xF0</button>
      </LabInputs>
      {st.controls}
      <div className="shift-view">
        {dir === 'r' && <div className="spill" aria-hidden />}
        <BitRow bits={B.bitsOf(cur, 8)} onToggle={st.i === 0 ? i => { const b = B.bitsOf(v, 8); b[i] ^= 1; setV(B.fromBits(b)); } : undefined}
          focus={i => before !== null && i === fillPos} />
        <div className={`spill ${outBit !== null ? 'has' : ''}`} aria-label={outBit !== null ? `bit shifted out: ${outBit}` : undefined}>
          <span className="small muted">shifted out</span><b>{outBit ?? '–'}</b></div>
      </div>
      <StepNote>
        {before === null
          ? <>Start: v = <b className="mono">{show(v)}</b> (0x{B.toBase(v, 16, 2)}). {dir === 'r' && signed ? 'gcc implements >> on a negative signed value as an arithmetic shift: the sign bit is copied.' : 'Flip bits to change the start value.'}</>
          : <>Shift {st.i}: every bit moves one place {dir === 'l' ? 'left (toward b7)' : 'right (toward b0)'}. Bit {dir === 'l' ? 'b7' : 'b0'} = <b>{outBit}</b> falls off the end
            {dir === 'l' ? ' (an x86 CPU puts it in the carry flag)' : ''}; the empty {dir === 'l' ? 'b0' : 'b7'} (highlighted) is filled with <b>{fillVal}</b>
            {dir === 'r' && signed && fillVal ? ' — a copy of the sign bit' : ''}. v is now <b className="mono">{show(cur)}</b>.</>}
      </StepNote>
      <div className="vals">
        <Val label="C expression">v {op} {n}</Val>
        <Val label={st.i >= n ? 'Result' : 'Result (after the last shift)'}>{st.i >= n ? `${show(final)} (0x${B.toBase(final, 16, 2)})` : '…'}</Val>
        <Val label={dir === 'l' ? `v × 2^${n}` : `v ÷ 2^${n}, rounded down`}>{dir === 'l' ? show(v) * 2 ** n : Math.floor(show(v) / 2 ** n)}</Val>
      </div>
      <p className="small muted">{dir === 'l' ? `v << n equals v × 2^n only while no 1-bit falls off the top.` : `v >> n equals v ÷ 2^n rounded toward −∞; for unsigned values that is plain integer division.`}
        {st.i >= n && <> <button className="ghost small" onClick={() => setV(final)}>Use the result as v</button></>}</p>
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
  // steps: 1 → 1 << k → (~ for clear) → apply
  const total = op === 'clear' ? 4 : 3;
  const st = useStepper(total, `${x}-${k}-${op}`);
  const built = st.i <= 1 ? 1 : st.i === 2 ? mask : operand;
  const applied = st.i >= total;
  const xb = B.bitsOf(x, 8), rb = B.bitsOf(result, 8);
  const isK = (i: number) => 7 - i === k;
  const fmask = (1 << fWidth) - 1;
  const field = (x >> fShift) & fmask;
  const notes = [
    <>Start with x = 0x{B.toBase(x, 16, 2)}. To {op} bit {k}, first build a mask with only that bit set.</>,
    <>Start from <code>1u</code>: only bit 0 is set.</>,
    <><code>1u &lt;&lt; {k}</code> moves that single 1 to position {k}: mask = 0x{B.toBase(mask, 16, 2)}.</>,
    ...(op === 'clear' ? [<><code>~(1u &lt;&lt; {k})</code> inverts every bit: now every bit is 1 <i>except</i> bit {k}: 0x{B.toBase(operand, 16, 2)}.</>] : []),
    op === 'check'
      ? <>x &amp; mask keeps only bit {k} of x: {result} → bit {k} is <b>{result ? 'SET (non-zero → true)' : 'CLEAR (0 → false)'}</b>.</>
      : <>x {sym} {op === 'clear' ? '~mask' : 'mask'}: {op === 'set' ? 'OR with 1 forces bit ' + k + ' to 1' : op === 'clear' ? 'AND with 0 forces bit ' + k + ' to 0' : 'XOR with 1 flips bit ' + k}; every other bit is combined with
        {op === 'clear' ? ' 1 (AND 1 keeps it)' : ' 0 (' + (op === 'set' ? 'OR' : 'XOR') + ' 0 keeps it)'}. Result = 0x{B.toBase(result, 16, 2)}.</>,
  ];
  return (
    <LabFrame title="Bit-mask visualizer" kind="real" objective="Build a one-bit mask step by step and see why |, & ~ and ^ change exactly one bit and leave the others alone.">
      <LabInputs>
        <div className="seg" role="group" aria-label="Operation">
          {(['set', 'clear', 'toggle', 'check'] as MOp[]).map(o => <button key={o} className={op === o ? 'on' : ''} aria-pressed={op === o} onClick={() => setOp(o)}>{o}</button>)}
        </div>
        <label className="small">bit k = <select value={k} onChange={e => setK(+e.target.value)} aria-label="bit position">{[0, 1, 2, 3, 4, 5, 6, 7].map(i => <option key={i}>{i}</option>)}</select></label>
      </LabInputs>
      {st.controls}
      <div className="table-scroll"><table className="t bits-table">
        <tbody>
          <tr><th>x</th><td><BitRow bits={xb} onToggle={i => { const b = [...xb]; b[i] ^= 1; setX(B.fromBits(b)); }} labels={false} focus={i => applied && isK(i)} /></td><td>0x{B.toBase(x, 16, 2)}</td></tr>
          {st.i >= 1 && <tr className="fade-in"><th>{st.i >= total ? `${sym} ${op === 'clear' ? '~mask' : 'mask'}` : 'mask'}</th>
            <td><BitRow bits={B.bitsOf(built, 8)} labels={false} focus={isK} /></td><td>0x{B.toBase(built, 16, 2)}</td></tr>}
          {applied && <tr className="fade-in"><th>result</th><td><BitRow bits={rb} labels={false} dim={i => op === 'check' && !isK(i)} focus={isK} /></td><td>0x{B.toBase(result, 16, 2)}</td></tr>}
        </tbody>
      </table></div>
      <StepNote>{notes[st.i]}</StepNote>
      <p className="mono code-line">{code}</p>
      {applied && op !== 'check' && <button className="small" onClick={() => setX(result)}>Store the result in x</button>}
      <div className="lab-sub">
        <h4>Field extraction: (x &gt;&gt; shift) &amp; ((1 &lt;&lt; width) − 1)</h4>
        <LabInputs>
          <label className="small">shift <input type="number" min={0} max={7} value={fShift} onChange={e => setFShift(Math.max(0, Math.min(7, +e.target.value)))} style={{ width: 64 }} /></label>
          <label className="small">width <input type="number" min={1} max={8} value={fWidth} onChange={e => setFWidth(Math.max(1, Math.min(8 - fShift, +e.target.value)))} style={{ width: 64 }} /></label>
          <span className="mono">({`0x${B.toBase(x, 16, 2)} >> ${fShift}) & 0x${fmask.toString(16)}`} = <b>{field}</b></span>
        </LabInputs>
        <BitRow bits={xb} labels={false} dim={i => { const p = 7 - i; return p < fShift || p >= fShift + fWidth; }} focus={i => { const p = 7 - i; return p >= fShift && p < fShift + fWidth; }} />
        <p className="small muted">The same pattern extracts the 12-bit VLAN ID from a TCI or the 4-bit IHL from an IPv4 header.</p>
      </div>
    </LabFrame>
  );
}
