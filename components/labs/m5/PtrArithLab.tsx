'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { ELEM_TYPES, ptrArith, maxLen, hex, EXAMPLE_BASE } from '@/lib/viz/m5-ptr';

/** p + k on an array of T, drawn byte by byte. */
export function PtrArithLab({ type = 'int', n: n0 = 5, k: k0 = 3 }: { type?: string; n?: number; k?: number }) {
  const [ti, setTi] = useState(Math.max(0, ELEM_TYPES.findIndex(t => t.name === type)));
  const t = ELEM_TYPES[ti];
  const [n, setN] = useState(n0);
  const [k, setK] = useState(k0);
  const r = useMemo(() => ptrArith(t, n, k), [t, n, k]);
  const { i, controls } = useStepper(r.steps.length - 1, `${ti}-${r.n}-${r.k}`, 'step');
  const st = r.steps[Math.min(i, r.steps.length - 1)];
  const shown = r.n + 1;   // the array plus one element-sized slot past the end
  const byteOn = (b: number) => !!st.bytes && b >= st.bytes[0] && b < st.bytes[1];
  const marksAt = (b: number) => st.marks.filter(m => m.byte === b);
  const offDrawing = st.marks.filter(m => m.byte < 0 || m.byte >= shown * t.size);
  return (
    <LabFrame title="Pointer arithmetic: p + k moves k elements" kind="sim"
      objective="Pick an element type, an array length and k. Step through p + k to see the compiler scale k by sizeof(T), and compare it with (char *)p + k.">
      <p className="m5-note">A model computed in your browser. Sizes are the real x86-64 Linux sizes (checked against gcc); the address {hex(EXAMPLE_BASE)} of a[0] is an example. Real addresses differ on every run because of ASLR.</p>
      <LabInputs>
        <label>element type <select value={ti} onChange={e => setTi(+e.target.value)} aria-label="element type">
          {ELEM_TYPES.map((x, j) => <option key={x.name} value={j}>{x.name} ({x.size} B)</option>)}</select></label>
        <label>array length n <input className="m5-input m5-num" type="number" min={1} max={maxLen(t.size)} value={n} onChange={e => setN(+e.target.value)} aria-label="array length" /></label>
        <label>k <input className="m5-input m5-num" type="number" min={-r.n} max={2 * r.n} value={k} onChange={e => setK(+e.target.value)} aria-label="k" /></label>
      </LabInputs>
      {controls}
      <div className="m5-expr" aria-live="polite">{st.code}</div>
      <StepNote tone={st.tone}>{st.note}</StepNote>
      <div className="m5-elems" role="list" aria-label={`array a of ${r.n} ${t.name}, plus the slot one past the end`}>
        {Array.from({ length: shown }, (_, e) => {
          const beyond = e >= r.n;
          return (
            <div key={e} role="listitem" className={`m5-elem ${st.elems.includes(e) ? 'on' : ''} ${beyond ? 'beyond' : ''}`}
              aria-label={`${beyond ? 'one past the end, not part of a' : `a[${e}]`} at ${hex(EXAMPLE_BASE + e * t.size)}${st.elems.includes(e) ? ', highlighted' : ''}`}>
              <div className="m5-elem-h"><span>{beyond ? `a + ${r.n} (end)` : `a[${e}]`}</span><span>+{e * t.size}</span></div>
              <div className="m5-bytes">
                {Array.from({ length: t.size }, (_, b) => { const at = e * t.size + b; return <span key={b} className={`m5-byte ${byteOn(at) ? 'on' : ''}`} title={hex(EXAMPLE_BASE + at)}>{at}</span>; })}
              </div>
              <div className="m5-marks">{Array.from({ length: t.size }, (_, b) => marksAt(e * t.size + b).map(m => <span key={m.name} className="m5-mark">{m.name}{b ? ` (byte ${b})` : ''}</span>))}</div>
            </div>
          );
        })}
      </div>
      {offDrawing.length > 0 && <p className="m5-err">{offDrawing.map(m => `${m.name} = ${hex(EXAMPLE_BASE + m.byte)} lies outside the array and is not drawn.`).join(' ')}</p>}
      <div className="vals">
        <Val label="sizeof element">{t.size} bytes</Val>
        <Val label="k × sizeof">{r.k} × {t.size} = {r.k * t.size} bytes</Val>
        <Val label="p + k">{hex(r.addr)}</Val>
        <Val label="where">{r.where === 'inside' ? `a[${r.k}]` : r.where === 'one-past' ? 'one past the end' : 'outside: UB'}</Val>
      </div>
      <p className="m5-note">Numbers in the small boxes are byte offsets from a[0]; hover a box for its example address.</p>
    </LabFrame>
  );
}
