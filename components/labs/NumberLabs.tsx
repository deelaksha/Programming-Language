'use client';
import { useState } from 'react';
import * as B from '@/lib/binary';
import { BitRow, LabFrame, Val, useStepper } from './common';

const W = [4, 8, 16, 32];

/* ---------------- bit editor / binary calculator ---------------- */
export function BitsLab({ width: w0 = 8, showWeights = false }: { width?: number; showWeights?: boolean }) {
  const [width, setWidth] = useState(w0);
  const [value, setValue] = useState(0xa5 & B.mask(w0));
  const bits = B.bitsOf(value, width);
  const toggle = (i: number) => { const b = [...bits]; b[i] ^= 1; setValue(B.fromBits(b)); };
  const setW = (n: number) => { setWidth(n); setValue(v => B.toUnsigned(v, n)); };
  const weights = bits.map((_, i) => 2 ** (width - 1 - i));
  const ones = bits.filter(Boolean).length;
  return (
    <LabFrame title="Bit editor & binary calculator" kind="real">
      <div className="row" style={{ marginBottom: 10 }}>
        <span className="small muted">width</span>
        {W.map(n => <button key={n} className={`small ${width === n ? 'on' : ''}`} onClick={() => setW(n)}>{n} bits{n === 4 ? ' (nibble)' : n === 8 ? ' (byte)' : ''}</button>)}
        <span className="small muted" style={{ marginLeft: 8 }}>set value</span>
        <input type="number" style={{ width: 130 }} value={value} onChange={e => setValue(B.toUnsigned(Math.trunc(+e.target.value || 0), width))} aria-label="value" />
        <button className="small" onClick={() => setValue(v => B.toUnsigned(v + 1, width))}>+1</button>
        <button className="small" onClick={() => setValue(v => B.toUnsigned(v - 1, width))}>−1</button>
        <button className="small" onClick={() => setValue(0)}>clear</button>
        <button className="small" onClick={() => setValue(B.mask(width))}>all 1s</button>
      </div>
      <BitRow bits={bits} onToggle={toggle} weights={showWeights || width <= 16 ? weights : undefined} />
      {showWeights && (
        <p className="mono small" style={{ marginTop: 10 }}>
          {bits.map((b, i) => b ? weights[i] : null).filter(x => x !== null).join(' + ') || '0'} = <b>{value}</b>
        </p>
      )}
      <div className="vals">
        <Val label="Unsigned decimal">{value}</Val>
        <Val label="Signed (two's complement)">{B.toSigned(value, width)}</Val>
        <Val label="Hexadecimal">0x{B.toBase(value, 16, width / 4)}</Val>
        <Val label="Octal">0{B.toBase(value, 8)}</Val>
        <Val label="Binary">{B.group(B.toBase(value, 2, width))}</Val>
        <Val label="1-bits set">{ones} of {width}</Val>
        <Val label={`Patterns with ${width} bits`}>2^{width} = {(2 ** width).toLocaleString()}</Val>
        <Val label="Bytes">{width / 8 >= 1 ? width / 8 : '½ (one nibble)'}</Val>
      </div>
    </LabFrame>
  );
}

/* ---------------- positional notation ---------------- */
export function PositionalLab() {
  const [base, setBase] = useState(10);
  const [digits, setDigits] = useState('4721');
  const valid = B.parseInBase(digits, base);
  const ds = digits.toUpperCase().replace(/\s/g, '');
  const n = ds.length;
  return (
    <LabFrame title="Place-value explorer" kind="real">
      <div className="row" style={{ marginBottom: 10 }}>
        <span className="small muted">base</span>
        {[2, 8, 10, 16].map(b => <button key={b} className={`small ${base === b ? 'on' : ''}`} onClick={() => setBase(b)}>{b}</button>)}
        <input value={digits} onChange={e => setDigits(e.target.value)} className="mono" style={{ width: 160 }} aria-label="digits" />
      </div>
      {valid === null ? <div className="callout err">“{digits}” is not a valid base-{base} number: allowed digits are {'0123456789ABCDEF'.slice(0, base).split('').join(' ')}.</div> : (
        <>
          <table className="t">
            <thead><tr><th>position k</th>{ds.split('').map((_, i) => <th key={i}>{n - 1 - i}</th>)}</tr></thead>
            <tbody>
              <tr><td>digit</td>{ds.split('').map((d, i) => <td key={i}><b>{d}</b></td>)}</tr>
              <tr><td>place value {base}^k</td>{ds.split('').map((_, i) => <td key={i}>{base ** (n - 1 - i)}</td>)}</tr>
              <tr><td>digit × place</td>{ds.split('').map((d, i) => <td key={i}>{parseInt(d, base) * base ** (n - 1 - i)}</td>)}</tr>
            </tbody>
          </table>
          <p className="mono" style={{ marginTop: 10 }}>{ds.split('').map((d, i) => `${parseInt(d, base)}×${base}^${n - 1 - i}`).join(' + ')} = <b>{valid}</b> (decimal)</p>
        </>
      )}
    </LabFrame>
  );
}

/* ---------------- base converter with division trace ---------------- */
export function BaseConvLab({ showTrace = false }: { showTrace?: boolean }) {
  const [v, setV] = useState(60);
  const [edit, setEdit] = useState<{ base: number; text: string } | null>(null);
  const [target, setTarget] = useState(2);
  const fields: [string, number][] = [['Decimal', 10], ['Binary', 2], ['Octal', 8], ['Hexadecimal', 16]];
  const trace = B.divisionTrace(v, target);
  const st = useStepper(trace.length, `${v}-${target}`);
  const bin = B.toBase(v, 2);
  const padded = bin.padStart(Math.ceil(bin.length / 4) * 4, '0');
  return (
    <LabFrame title="Number base converter" kind="real">
      <div className="grid2">
        {fields.map(([label, base]) => {
          const shown = edit && edit.base === base ? edit.text : B.toBase(v, base);
          const bad = edit && edit.base === base && B.parseInBase(edit.text, base) === null && edit.text.trim() !== '';
          return (
            <label key={base} className="small">{label} (base {base})<br />
              <input className="mono" style={{ width: '100%', borderColor: bad ? 'var(--err)' : undefined }} value={shown}
                onChange={e => { const t = e.target.value; setEdit({ base, text: t }); const p = B.parseInBase(t, base); if (p !== null && p <= 0xffffffff) setV(p); }}
                onBlur={() => setEdit(null)} aria-label={label} />
              {bad && <span style={{ color: 'var(--err)' }}>invalid digit for base {base}</span>}
            </label>
          );
        })}
      </div>
      <p className="small muted" style={{ marginTop: 10 }}>Binary grouped into nibbles — each group is exactly one hex digit:</p>
      <div className="row mono">
        {padded.match(/.{4}/g)!.map((g, i) => (
          <div key={i} style={{ textAlign: 'center', background: 'var(--bg3)', borderRadius: 6, padding: '4px 8px' }}>
            <div>{g}</div><div style={{ color: 'var(--accent)', fontWeight: 700 }}>{parseInt(g, 2).toString(16).toUpperCase()}</div>
          </div>
        ))}
      </div>
      {showTrace && (
        <div style={{ marginTop: 14 }}>
          <div className="row">
            <b className="small">Repeated division: {v} → base</b>
            {[2, 8, 16].map(b => <button key={b} className={`small ${target === b ? 'on' : ''}`} onClick={() => setTarget(b)}>{b}</button>)}
          </div>
          <div style={{ margin: '8px 0' }}>{st.controls}</div>
          <table className="t">
            <thead><tr><th>step</th><th>value ÷ {target}</th><th>quotient</th><th>remainder (digit)</th></tr></thead>
            <tbody>
              {trace.slice(0, st.i).map((s, i) => (
                <tr key={i} className={`fade-in ${i === st.i - 1 ? 'active' : ''}`}><td>{i + 1}</td><td>{s.value} ÷ {target}</td><td>{s.quotient}</td><td><b>{s.remainder.toString(16).toUpperCase()}</b></td></tr>
              ))}
            </tbody>
          </table>
          {st.i >= trace.length && <p className="fade-in">Read the remainders from bottom to top: <b className="mono">{B.toBase(v, target)}</b></p>}
        </div>
      )}
    </LabFrame>
  );
}

/* ---------------- signed vs unsigned ---------------- */
export function SignedUnsignedLab() {
  const [width, setWidth] = useState(8);
  const [value, setValue] = useState(0xff);
  const bits = B.bitsOf(value, width);
  const toggle = (i: number) => { const b = [...bits]; b[i] ^= 1; setValue(B.fromBits(b)); };
  const r = (n: number) => n === 64
    ? { unsignedMax: (2n ** 64n - 1n).toString(), signedMin: (-(2n ** 63n)).toString(), signedMax: (2n ** 63n - 1n).toString() }
    : { unsignedMax: String(B.ranges(n).unsignedMax), signedMin: String(B.ranges(n).signedMin), signedMax: String(B.ranges(n).signedMax) };
  return (
    <LabFrame title="Signed vs unsigned explorer" kind="real">
      <div className="row" style={{ marginBottom: 10 }}>
        {[8, 16].map(n => <button key={n} className={`small ${width === n ? 'on' : ''}`} onClick={() => { setWidth(n); setValue(v => B.toUnsigned(v, n)); }}>{n} bits</button>)}
        <button className="small" onClick={() => setValue(2 ** (width - 1))}>only MSB</button>
        <button className="small" onClick={() => setValue(B.mask(width))}>all 1s</button>
        <button className="small" onClick={() => setValue(B.mask(width - 1))}>max signed</button>
      </div>
      <BitRow bits={bits} onToggle={toggle} weights={bits.map((_, i) => i === 0 ? `−${2 ** (width - 1)}` : 2 ** (width - 1 - i))} colors={i => i === 0 ? 'var(--warn)' : undefined} />
      <p className="small muted">Signed weights: the MSB (orange) counts as <b>−{2 ** (width - 1)}</b>. Unsigned weights: the MSB counts as +{2 ** (width - 1)}.</p>
      <div className="vals">
        <Val label={`as uint${width}_t (unsigned)`}>{value}</Val>
        <Val label={`as int${width}_t (signed)`}>{B.toSigned(value, width)}</Val>
        <Val label="hex (same bits)">0x{B.toBase(value, 16, width / 4)}</Val>
      </div>
      <table className="t" style={{ marginTop: 12 }}>
        <thead><tr><th>bits</th><th>C type</th><th>unsigned range</th><th>signed range</th></tr></thead>
        <tbody>{[8, 16, 32, 64].map(n => {
          const x = r(n);
          return <tr key={n} className={n === width ? 'active' : ''}><td>{n}</td><td>uint{n}_t / int{n}_t</td><td>0 … {x.unsignedMax}</td><td>{x.signedMin} … {x.signedMax}</td></tr>;
        })}</tbody>
      </table>
    </LabFrame>
  );
}

/* ---------------- two's complement ---------------- */
export function TwosLab() {
  const [x, setX] = useState(5);
  const width = 8;
  const s = B.twosComplementSteps(x, width);
  const st = useStepper(3, x);
  const add = B.addTrace(s.inverted, 1, width);
  const check = B.addTrace(B.toUnsigned(x, width), s.result, width);
  return (
    <LabFrame title="Two's complement simulator (8-bit)" kind="real">
      <div className="row" style={{ marginBottom: 10 }}>
        <span className="small muted">x =</span>
        <input type="number" min={-128} max={127} value={x} onChange={e => setX(Math.max(-128, Math.min(127, Math.trunc(+e.target.value || 0))))} style={{ width: 90 }} aria-label="x" />
        {[5, 6, 1, 0, 127, -128].map(v => <button key={v} className="small" onClick={() => setX(v)}>{v}</button>)}
      </div>
      {st.controls}
      <table className="t" style={{ marginTop: 10 }}>
        <tbody>
          <tr><th>x</th><td><BitRow bits={B.bitsOf(s.original, width)} compact labels={false} /></td><td>{B.toSigned(s.original, width)}</td></tr>
          {st.i >= 1 && <tr className="fade-in"><th>~x (invert every bit)</th><td><BitRow bits={B.bitsOf(s.inverted, width)} compact labels={false} /></td><td>{B.toSigned(s.inverted, width)} <span className="muted small">(one's complement)</span></td></tr>}
          {st.i >= 2 && <tr className="fade-in"><th>~x + 1</th><td><BitRow bits={B.bitsOf(s.result, width)} compact labels={false} /></td><td><b>{B.toSigned(s.result, width)}</b>{add.carryFlag && <span className="muted small"> (carry out discarded)</span>}</td></tr>}
        </tbody>
      </table>
      {st.i >= 3 && (
        <div className="callout ok fade-in">
          Check: x + (−x) = {B.toUnsigned(x, width)} + {s.result} = {B.toUnsigned(x, width) + s.result}; keeping 8 bits gives <b>{check.result}</b>
          {check.carryFlag ? ' (the carry out of bit 7 is discarded)' : ''}.
          {x === -128 && <> Note: −(−128) is −128 again — there is no +128 in 8 bits. In C, negating INT_MIN is undefined behavior.</>}
        </div>
      )}
    </LabFrame>
  );
}

/* ---------------- overflow / wrap-around ---------------- */
const OTYPES = [
  { name: 'uint8_t', bits: 8, signed: false }, { name: 'int8_t', bits: 8, signed: true },
  { name: 'uint16_t', bits: 16, signed: false }, { name: 'int16_t', bits: 16, signed: true },
];
export function OverflowLab() {
  const [ti, setTi] = useState(0);
  const t = OTYPES[ti];
  const [raw, setRaw] = useState(250);
  const [log, setLog] = useState<string[]>([]);
  const show = (u: number) => t.signed ? B.toSigned(u, t.bits) : u;
  const r = B.ranges(t.bits);
  const apply = (d: number) => {
    const before = show(raw);
    const res = B.addTrace(raw, B.toUnsigned(d, t.bits), t.bits);
    const after = show(res.result);
    const exact = before + d;
    const wrapped = exact !== after;
    const msg = `${before} ${d >= 0 ? '+' : '−'} ${Math.abs(d)} → ${after}` + (wrapped
      ? t.signed ? `  ⚠ signed overflow (true result ${exact}; OF=1). In C this is UNDEFINED BEHAVIOR.` : `  wrapped modulo ${2 ** t.bits} (true result ${exact}); well-defined for unsigned`
      : '');
    setLog(l => [msg, ...l].slice(0, 8));
    setRaw(res.result);
  };
  const v = show(raw);
  const frac = (v - (t.signed ? r.signedMin : 0)) / (2 ** t.bits);
  const ang = frac * 2 * Math.PI - Math.PI / 2;
  return (
    <LabFrame title="Overflow & wrap-around simulator" kind="real">
      <div className="row" style={{ marginBottom: 10 }}>
        {OTYPES.map((o, i) => <button key={o.name} className={`small ${ti === i ? 'on' : ''}`} onClick={() => { setTi(i); setRaw(B.toUnsigned(o.signed ? 2 ** (o.bits - 1) - 6 : 2 ** o.bits - 6, o.bits)); setLog([]); }}>{o.name}</button>)}
      </div>
      <div className="row" style={{ alignItems: 'flex-start', gap: 20 }}>
        <svg width="170" height="170" viewBox="-85 -85 170 170" aria-label="value wheel">
          <circle r="70" fill="none" stroke="var(--border)" strokeWidth="10" />
          <circle r="70" fill="none" stroke="var(--accent)" strokeWidth="10" strokeDasharray={`${frac * 440} 440`} transform="rotate(-90)" style={{ transition: 'stroke-dasharray var(--dur)' }} />
          <line x1="0" y1="0" x2={60 * Math.cos(ang)} y2={60 * Math.sin(ang)} stroke="var(--warn)" strokeWidth="3" style={{ transition: 'all var(--dur)' }} />
          <text y="-74" textAnchor="middle" fontSize="10" fill="var(--muted)">{t.signed ? `${r.signedMin} | ${r.signedMax}` : `0 | ${r.unsignedMax}`}</text>
          <text y="5" textAnchor="middle" fontSize="20" fill="var(--text)" fontFamily="monospace">{v}</text>
        </svg>
        <div>
          <BitRow bits={B.bitsOf(raw, t.bits)} compact={t.bits > 8} />
          <div className="row" style={{ marginTop: 10 }}>
            {[-10, -1, 1, 10].map(d => <button key={d} onClick={() => apply(d)}>{d > 0 ? '+' : '−'}{Math.abs(d)}</button>)}
            <button className="small" onClick={() => setRaw(B.toUnsigned(t.signed ? r.signedMax : r.unsignedMax, t.bits))}>max</button>
            <button className="small" onClick={() => setRaw(B.toUnsigned(t.signed ? r.signedMin : 0, t.bits))}>min</button>
          </div>
          <p className="small muted">Range of {t.name}: {t.signed ? r.signedMin : 0} … {t.signed ? r.signedMax : r.unsignedMax}. The wheel shows why values “wrap”: past the top they come back round to the bottom.</p>
        </div>
      </div>
      <ul className="tight mono small">{log.map((l, i) => <li key={i} className={i === 0 ? 'fade-in' : ''} style={{ color: l.includes('UNDEFINED') ? 'var(--err)' : l.includes('wrapped') ? 'var(--warn)' : undefined }}>{l}</li>)}</ul>
    </LabFrame>
  );
}

