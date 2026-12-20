'use client';
import { useState } from 'react';
import * as B from '@/lib/binary';
import Icon from '../ui/Icon';
import { BitRow, LabFrame, LabInputs, StepNote, Val, useStepper } from './common';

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
  const oneIdx = bits.map((b, i) => (b ? i : -1)).filter(i => i >= 0);   // MSB-first positions of the 1-bits
  const st = useStepper(oneIdx.length, `${value}-${width}`, 'term');
  const partial = oneIdx.slice(0, st.i).reduce((acc, i) => acc + weights[i], 0);
  const curIdx = st.i > 0 ? oneIdx[st.i - 1] : -1;
  return (
    <LabFrame title="Bit editor & binary calculator" kind="real"
      objective={showWeights ? 'Read a binary number by adding the place values of the 1-bits, one term at a time.' : 'Flip bits and watch the same pattern read as decimal, signed, hex, octal and binary.'}>
      <LabInputs>
        <span className="small muted">width</span>
        {W.map(n => <button key={n} className={`small ${width === n ? 'on' : ''}`} onClick={() => setW(n)}>{n} bits{n === 4 ? ' (nibble)' : n === 8 ? ' (byte)' : ''}</button>)}
        <span className="small muted" style={{ marginLeft: 8 }}>set value</span>
        <input type="number" style={{ width: 130 }} value={value} onChange={e => setValue(B.toUnsigned(Math.trunc(+e.target.value || 0), width))} aria-label="value" />
        <button className="small" onClick={() => setValue(v => B.toUnsigned(v + 1, width))}>+1</button>
        <button className="small" onClick={() => setValue(v => B.toUnsigned(v - 1, width))}>−1</button>
        <button className="small" onClick={() => setValue(0)}>clear</button>
        <button className="small" onClick={() => setValue(B.mask(width))}>all 1s</button>
      </LabInputs>
      {showWeights && st.controls}
      <BitRow bits={bits} onToggle={toggle} weights={showWeights || width <= 16 ? weights : undefined}
        focus={showWeights ? i => i === curIdx : undefined} dim={showWeights && st.i > 0 ? i => !oneIdx.slice(0, st.i).includes(i) : undefined} />
      {showWeights && (
        <StepNote tone={st.i >= oneIdx.length && st.i > 0 ? 'ok' : undefined}>
          {st.i === 0 ? <>{oneIdx.length} bit{oneIdx.length === 1 ? ' is' : 's are'} 1. Step through to add each one’s place value.</> : (<>
            <span className="mono">{oneIdx.slice(0, st.i).map(i => weights[i]).join(' + ')} = <b>{partial}</b></span>
            {st.i < oneIdx.length ? <> — bit b{width - 1 - curIdx} adds {weights[curIdx]}.</> : <> — that is the value: <b>{value}</b>.</>}
          </>)}
        </StepNote>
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
  const st = useStepper(valid === null ? 0 : n, `${base}-${ds}`, 'digit');
  const terms = ds.split('').map((d, i) => parseInt(d, base) * base ** (n - 1 - i));
  const cur = st.i - 1;
  return (
    <LabFrame title="Place-value explorer" kind="real" objective="See that every digit is multiplied by a power of the base, then all the products are added — in any base.">
      <LabInputs>
        <span className="small muted">base</span>
        <div className="seg" role="group" aria-label="Base">{[2, 8, 10, 16].map(b => <button key={b} className={base === b ? 'on' : ''} aria-pressed={base === b} onClick={() => setBase(b)}>{b}</button>)}</div>
        <input value={digits} onChange={e => setDigits(e.target.value)} className="mono" style={{ width: 160 }} aria-label="digits" />
      </LabInputs>
      {valid === null ? <div className="callout err"><Icon name="warn" /><div>“{digits}” is not a valid base-{base} number: allowed digits are {'0123456789ABCDEF'.slice(0, base).split('').join(' ')}.</div></div> : (
        <>
          {st.controls}
          <div className="table-scroll"><table className="t">
            <thead><tr><th>position k</th>{ds.split('').map((_, i) => <th key={i} className={i === cur ? 'cur' : ''}>{n - 1 - i}</th>)}</tr></thead>
            <tbody>
              <tr><td>digit</td>{ds.split('').map((d, i) => <td key={i} className={i === cur ? 'cur' : ''}><b>{d}</b></td>)}</tr>
              <tr><td>place value {base}^k</td>{ds.split('').map((_, i) => <td key={i} className={i === cur ? 'cur' : ''}>{base ** (n - 1 - i)}</td>)}</tr>
              <tr><td>digit × place</td>{terms.map((t, i) => <td key={i} className={i === cur ? 'cur' : ''}>{i < st.i ? t : ''}</td>)}</tr>
            </tbody>
          </table></div>
          <StepNote tone={st.i >= n && n > 0 ? 'ok' : undefined}>
            {st.i === 0 ? 'Step through the digits from left (highest place) to right.'
              : <><span className="mono">{terms.slice(0, st.i).join(' + ')} = <b>{terms.slice(0, st.i).reduce((a, b) => a + b, 0)}</b></span>
                {st.i < n ? <> — digit {ds[cur]} × {base}^{n - 1 - cur} = {terms[cur]}.</> : <> — so {ds} in base {base} is <b>{valid}</b> in decimal.</>}</>}
          </StepNote>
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
  return (
    <LabFrame title="Number base converter" kind="real" objective="Convert between bases, see why one hex digit is exactly four bits, and follow the repeated-division method.">
      <div className="grid2">
        {fields.map(([label, base]) => {
          const shown = edit && edit.base === base ? edit.text : B.toBase(v, base);
          const bad = edit && edit.base === base && B.parseInBase(edit.text, base) === null && edit.text.trim() !== '';
          return (
            <label key={base} className="small">{label} (base {base})<br />
              <input className="mono" style={{ width: '100%' }} aria-invalid={!!bad} value={shown}
                onChange={e => { const t = e.target.value; setEdit({ base, text: t }); const p = B.parseInBase(t, base); if (p !== null && p <= 0xffffffff) setV(p); }}
                onBlur={() => setEdit(null)} aria-label={label} />
              {bad && <span className="err-text">invalid digit for base {base}</span>}
            </label>
          );
        })}
      </div>
      <BasesRelation v={v} />
      {showTrace && <DivisionViz v={v} target={target} setTarget={setTarget} />}
    </LabFrame>
  );
}

/** How one value looks in every base: binary bits with weights, grouped by 3 (octal) and by 4 (hex), and the decimal sum. */
function BasesRelation({ v }: { v: number }) {
  const bin = B.toBase(v, 2);
  const n = Math.max(4, Math.ceil(bin.length / 12) * 12);           // a multiple of 3 and 4 so both groupings line up
  const bits = bin.padStart(n, '0').split('').map(Number);
  const ones = bits.map((b, i) => (b ? 2 ** (n - 1 - i) : 0)).filter(Boolean);
  const group = (k: number) => Array.from({ length: n / k }, (_, g) => bits.slice(g * k, g * k + k));
  return (
    <div className="lab-sub">
      <h4>One value, four notations</h4>
      <div className="ds-scroll">
        <div className="br-grid" style={{ gridTemplateColumns: `72px repeat(${n}, 26px)` }}>
          <span className="br-lbl">weight</span>{bits.map((_, i) => <span key={i} className="br-w">{n - 1 - i < 12 ? 2 ** (n - 1 - i) : ''}</span>)}
          <span className="br-lbl">binary</span>{bits.map((b, i) => <span key={i} className={`br-bit ${b ? 'one' : 'zero'}`}>{b}</span>)}
          <span className="br-lbl">octal</span>{group(3).map((g, k) => <span key={k} className="br-grp oct" style={{ gridColumn: `span 3` }}>{parseInt(g.join(''), 2).toString(8)}<small>{g.join('')}</small></span>)}
          <span className="br-lbl">hex</span>{group(4).map((g, k) => <span key={k} className="br-grp hex" style={{ gridColumn: `span 4` }}>{parseInt(g.join(''), 2).toString(16).toUpperCase()}<small>{g.join('')}</small></span>)}
        </div>
      </div>
      <p className="small"><b>decimal</b> = sum of the weights of the 1 bits = <span className="mono">{ones.length ? ones.join(' + ') : '0'} = {v}</span></p>
      <p className="small muted">Every 3 bits make one octal digit and every 4 bits one hex digit, because 8 = 2³ and 16 = 2⁴. Decimal has no such grouping — 10 is not a power of 2 — so converting to decimal needs the weighted sum.</p>
    </div>
  );
}

/** Repeated division, step by step: the division, quotient and remainder, and the remainder dropping into its digit cell. */
function DivisionViz({ v, target, setTarget }: { v: number; target: number; setTarget: (b: number) => void }) {
  const trace = B.divisionTrace(v, target);
  const st = useStepper(trace.length, `${v}-${target}`, 'division');
  const k = st.i;                                         // divisions done
  const curStep = k > 0 ? trace[k - 1] : null;
  const digits = trace.map(t => t.remainder.toString(16).toUpperCase());
  const done = k >= trace.length;
  return (
    <div className="lab-sub">
      <div className="row" style={{ gap: 'var(--s3)', flexWrap: 'wrap' }}>
        <h4>Repeated division: {v} → base {target}</h4>
        <div className="seg sm" role="group" aria-label="Target base">{[2, 8, 16].map(b => <button key={b} className={target === b ? 'on' : ''} aria-pressed={target === b} onClick={() => setTarget(b)}>base {b}</button>)}</div>
      </div>
      {st.controls}
      <div className="dv-stage">
        <div className="dv-op" aria-live="polite">
          {curStep ? (<>
            <span className="dv-box data">{curStep.value}</span><span className="dv-sym">÷</span><span className="dv-box">{target}</span><span className="dv-sym">=</span>
            <span className="dv-part"><small>quotient</small><span className="dv-box cpu">{curStep.quotient}</span></span>
            <span className="dv-part"><small>remainder</small><span key={k} className="dv-box rem">{digits[k - 1]}</span></span>
          </>) : <span className="muted small">Start with {v}. Each division by {target} produces one digit (the remainder) and a smaller number to keep dividing (the quotient).</span>}
        </div>
        <div className="dv-result" aria-label={`Result digits so far: ${digits.slice(0, k).reverse().join('') || 'none'}`}>
          {digits.map((_, i) => trace.length - 1 - i).map(pos => (
            <span key={pos} className={`dv-digit ${pos < k ? 'set' : ''} ${pos === k - 1 ? 'new' : ''}`}>
              <b>{pos < k ? digits[pos] : ''}</b><small>{target}<sup>{pos}</sup></small>
            </span>
          ))}
        </div>
        <ol className="dv-ladder" aria-label="Divisions so far">
          {trace.slice(0, k).map((t, i) => (
            <li key={i} className={i === k - 1 ? 'cur' : ''}><span className="mono">{t.value} ÷ {target} = {t.quotient}</span><span className="dv-r">r <b>{digits[i]}</b></span>{done && <span className="dv-read">{i === 0 ? 'read last ↑' : i === trace.length - 1 ? 'read first' : ''}</span>}</li>
          ))}
        </ol>
      </div>
      <StepNote tone={done ? 'ok' : undefined}>
        {k === 0 ? `Divide ${v} by ${target} repeatedly; each remainder is one digit, starting with the lowest place (${target}⁰).`
          : !done ? <>{curStep!.value} ÷ {target} = {curStep!.quotient} remainder <b>{digits[k - 1]}</b>. The remainder is what is left over that does not fill a whole group of {target}, so it is the digit for place {target}<sup>{k - 1}</sup>. Continue with the quotient {curStep!.quotient}.</>
          : <>The quotient reached 0, so there is nothing left to divide. The first remainder is the lowest digit, so read the remainders from the last division back to the first: <b className="mono">{B.toBase(v, target)}</b>.</>}
      </StepNote>
    </div>
  );
}

/* ---------------- signed vs unsigned ---------------- */
export function SignedUnsignedLab() {
  const [width, setWidth] = useState(8);
  const [value, setValue] = useState(0xff);
  const bits = B.bitsOf(value, width);
  const toggle = (i: number) => { const b = [...bits]; b[i] ^= 1; setValue(B.fromBits(b)); };
  const sw = bits.map((_, i) => (i === 0 ? -(2 ** (width - 1)) : 2 ** (width - 1 - i)));
  const oneIdx = bits.map((b, i) => (b ? i : -1)).filter(i => i >= 0);
  const st = useStepper(oneIdx.length, `${value}-${width}`, 'term');
  const cur = st.i > 0 ? oneIdx[st.i - 1] : -1;
  const partial = oneIdx.slice(0, st.i).reduce((a, i) => a + sw[i], 0);
  const r = (n: number) => n === 64
    ? { unsignedMax: (2n ** 64n - 1n).toString(), signedMin: (-(2n ** 63n)).toString(), signedMax: (2n ** 63n - 1n).toString() }
    : { unsignedMax: String(B.ranges(n).unsignedMax), signedMin: String(B.ranges(n).signedMin), signedMax: String(B.ranges(n).signedMax) };
  return (
    <LabFrame title="Signed vs unsigned explorer" kind="real" objective="See that the same bits give two numbers: in a signed type the top bit counts as a large negative weight.">
      <LabInputs>
        <div className="seg" role="group" aria-label="Width">{[8, 16].map(n => <button key={n} className={width === n ? 'on' : ''} aria-pressed={width === n} onClick={() => { setWidth(n); setValue(v => B.toUnsigned(v, n)); }}>{n} bits</button>)}</div>
        <button className="small" onClick={() => setValue(2 ** (width - 1))}>only MSB</button>
        <button className="small" onClick={() => setValue(B.mask(width))}>all 1s</button>
        <button className="small" onClick={() => setValue(B.mask(width - 1))}>max signed</button>
      </LabInputs>
      {st.controls}
      <BitRow bits={bits} onToggle={toggle} weights={bits.map((_, i) => i === 0 ? `−${2 ** (width - 1)}` : 2 ** (width - 1 - i))} colors={i => i === 0 ? 'var(--f-sign)' : undefined}
        focus={i => i === cur} />
      <StepNote tone={st.i >= oneIdx.length && st.i > 0 ? 'ok' : undefined}>
        {st.i === 0 ? <>Signed weights: the sign bit (red ring) counts as <b>−{2 ** (width - 1)}</b>; as unsigned it counts +{2 ** (width - 1)}. Step through to add the signed weights.</>
          : <><span className="mono">{oneIdx.slice(0, st.i).map(i => sw[i]).join(' + ').replace(/\+ -/g, '− ')} = <b>{partial}</b></span>
            {st.i < oneIdx.length ? <> — bit b{width - 1 - cur} adds {sw[cur]}.</> : <> — the int{width}_t value. As uint{width}_t the same bits are {value}.</>}</>}
      </StepNote>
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
    <LabFrame title="Two's complement simulator (8-bit)" kind="real" objective="Negate a number the way the CPU does: invert every bit, add one, then check that x + (−x) wraps to 0.">
      <LabInputs>
        <span className="small muted">x =</span>
        <input type="number" min={-128} max={127} value={x} onChange={e => setX(Math.max(-128, Math.min(127, Math.trunc(+e.target.value || 0))))} style={{ width: 90 }} aria-label="x" />
        {[5, 6, 1, 0, 127, -128].map(v => <button key={v} className="small" onClick={() => setX(v)}>{v}</button>)}
      </LabInputs>
      {st.controls}
      <div className="table-scroll"><table className="t bits-table">
        <tbody>
          <tr><th>x</th><td><BitRow bits={B.bitsOf(s.original, width)} compact labels={false} /></td><td>{B.toSigned(s.original, width)}</td></tr>
          {st.i >= 1 && <tr className="fade-in"><th>~x (invert every bit)</th><td><BitRow bits={B.bitsOf(s.inverted, width)} compact labels={false} focus={() => st.i === 1} /></td><td>{B.toSigned(s.inverted, width)} <span className="muted small">(one's complement)</span></td></tr>}
          {st.i >= 2 && <tr className="fade-in"><th>~x + 1</th><td><BitRow bits={B.bitsOf(s.result, width)} compact labels={false} /></td><td><b>{B.toSigned(s.result, width)}</b>{add.carryFlag && <span className="muted small"> (carry out discarded)</span>}</td></tr>}
        </tbody>
      </table></div>
      {st.i < 3 && <StepNote>{['Step 1 inverts every bit of x.', 'Every 0 became 1 and every 1 became 0: this is the one’s complement ~x.', 'Adding 1 to ~x gives the two’s complement: the bit pattern of −x.'][st.i]}</StepNote>}
      {st.i >= 3 && (
        <div className="callout ok fade-in"><Icon name="check" /><div>
          Check: x + (−x) = {B.toUnsigned(x, width)} + {s.result} = {B.toUnsigned(x, width) + s.result}; keeping 8 bits gives <b>{check.result}</b>
          {check.carryFlag ? ' (the carry out of bit 7 is discarded)' : ''}.
          {x === -128 && <> Note: −(−128) is −128 again — there is no +128 in 8 bits. In C, negating INT_MIN is undefined behavior.</>}
        </div></div>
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
    <LabFrame title="Overflow & wrap-around simulator" kind="real" objective="Add and subtract past the end of a type’s range and see unsigned wrap-around next to signed overflow.">
      <LabInputs>
        {OTYPES.map((o, i) => <button key={o.name} className={`small ${ti === i ? 'on' : ''}`} aria-pressed={ti === i} onClick={() => { setTi(i); setRaw(B.toUnsigned(o.signed ? 2 ** (o.bits - 1) - 6 : 2 ** o.bits - 6, o.bits)); setLog([]); }}>{o.name}</button>)}
      </LabInputs>
      <div className="row" style={{ alignItems: 'flex-start', gap: 20 }}>
        <svg width="170" height="170" viewBox="-85 -85 170 170" aria-label="value wheel">
          <circle r="70" fill="none" stroke="var(--border)" strokeWidth="10" />
          <circle r="70" fill="none" stroke="var(--accent)" strokeWidth="10" strokeDasharray={`${frac * 440} 440`} transform="rotate(-90)" className="anim-step" />
          <line x1="0" y1="0" x2={60 * Math.cos(ang)} y2={60 * Math.sin(ang)} stroke="var(--viz-focus)" strokeWidth="3" />
          <text y="-74" textAnchor="middle" fontSize="10" fill="var(--text-2)">{t.signed ? `${r.signedMin} | ${r.signedMax}` : `0 | ${r.unsignedMax}`}</text>
          <text y="5" textAnchor="middle" fontSize="20" fill="var(--text)">{v}</text>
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
      {log.length > 0 && <ul className="lab-log" aria-live="polite">{log.map((l, i) => <li key={i} className={`${i === 0 ? 'fade-in' : ''} ${l.includes('UNDEFINED') ? 'err-text' : l.includes('wrapped') ? 'warn-text' : ''}`}>{l}</li>)}</ul>}
    </LabFrame>
  );
}

