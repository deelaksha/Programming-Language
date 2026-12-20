'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, Val, useStepper } from '../common';
import { parseFields, layout, layoutSteps, reorderBySize, PRESETS, Layout } from '@/lib/viz/m5-layout';

function Grid({ L, upto, label }: { L: Layout; upto: number; label: string }) {
  // which field (index) or 'pad' owns each byte, for the fields placed so far
  const owner: (number | 'pad' | null)[] = Array(L.size).fill(null);
  L.fields.slice(0, upto).forEach((f, k) => {
    for (let b = f.offset - f.padBefore; b < f.offset; b++) owner[b] = 'pad';
    for (let b = f.offset; b < f.offset + f.size; b++) owner[b] = k;
  });
  if (upto >= L.fields.length) for (let b = L.size - L.tailPad; b < L.size; b++) owner[b] = 'pad';
  const rows = Math.ceil(L.size / 8);
  return (
    <div className="m5-grid8" role="table" aria-label={label}>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} role="row" style={{ display: 'contents' }}>
          <span className="ofs" role="rowheader">+{r * 8}</span>
          {Array.from({ length: 8 }, (_, c) => {
            const b = r * 8 + c;
            if (b >= L.size) return <span key={c} role="cell" />;
            const o = owner[b];
            const f = typeof o === 'number' ? L.fields[o] : null;
            const isNew = typeof o === 'number' && o === upto - 1;
            return (
              <span key={c} role="cell" className={`m5-cell ${o === 'pad' ? 'pad' : o === null ? 'empty' : 'f' + ((o as number) % 4)} ${isNew ? 'new' : ''}`}
                aria-label={`byte ${b}: ${o === 'pad' ? 'padding' : f ? f.name : 'not placed yet'}`}>
                <span className="nm">{o === 'pad' ? 'pad' : f ? (b === f.offset ? f.name : '·') : ''}</span><span className="bi">{b}</span>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** sizeof / offsetof / padding calculator, x86-64 System V rules (checked against gcc in the tests). */
export function LayoutLab({ src: src0 = PRESETS[0].src }: { src?: string }) {
  const [src, setSrc] = useState(src0);
  const [packed, setPacked] = useState(false);
  const parsed = useMemo(() => parseFields(src), [src]);
  const L = useMemo(() => layout(parsed.fields, packed), [parsed, packed]);
  const steps = useMemo(() => layoutSteps(parsed.fields, packed), [parsed, packed]);
  const R = useMemo(() => layout(reorderBySize(parsed.fields), packed), [parsed, packed]);
  const { i, controls } = useStepper(steps.length - 1, `${src}-${packed}`, 'step');
  const st = steps[Math.min(i, steps.length - 1)];
  return (
    <LabFrame title="Struct layout: alignment and padding" kind="real"
      objective="Type the fields of a struct. Step through how gcc places each one on x86-64: round the offset up to the field's alignment, then pad the end so sizeof is a multiple of the struct's alignment.">
      <p className="m5-note">Computed with the x86-64 System V ABI rules gcc follows (char 1, short 2, int/float 4, long/double/pointers 8, long double 16). The test suite compiles every preset with gcc and compares sizeof, _Alignof and every offsetof. Other ABIs (32-bit ARM, Windows) can give different numbers.</p>
      <div className="lab-inputs">
        <label className="m5-wide" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>struct s {'{'}
          <input className="m5-input" style={{ flex: '1 1 220px' }} value={src} onChange={e => setSrc(e.target.value)} aria-label="struct fields" /> {'}'};</label>
        <label><input type="checkbox" checked={packed} onChange={e => setPacked(e.target.checked)} /> __attribute__((packed))</label>
      </div>
      <div className="m5-row">{PRESETS.map(p => <button key={p.name} className="sm" onClick={() => setSrc(p.src)} aria-pressed={src === p.src}>{p.name}</button>)}</div>
      {parsed.error && <p className="m5-err" role="alert">{parsed.error}</p>}
      {!parsed.error && <>
        {controls}
        <StepNote tone={st.tone}>{st.note}</StepNote>
        <Grid L={L} upto={st.upto} label={`Bytes of struct s, 8 per row; ${L.size} bytes in total`} />
        <div className="m5-legend" aria-hidden><span><i className="m5-sw" style={{ background: 'color-mix(in srgb, var(--f-a) 28%, transparent)' }} />a field (name on its first byte)</span>
          <span><i className="m5-sw" style={{ background: 'repeating-linear-gradient(135deg, var(--err-soft) 0 3px, transparent 3px 6px)' }} />padding</span></div>
        <div className="m5-scroll">
          <table className="m5-table" aria-label="Fields">
            <thead><tr><th>field</th><th>offsetof</th><th>size</th><th>align</th><th>padding before</th></tr></thead>
            <tbody>{L.fields.map((f, k) => <tr key={k} style={k < st.upto ? undefined : { opacity: .45 }}><td className="mono">{f.type} {f.name}{f.count > 1 ? `[${f.count}]` : ''}</td><td className="mono">{f.offset}</td><td>{f.size}</td><td>{packed ? 1 : f.align}</td><td>{f.padBefore || '—'}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="vals">
          <Val label="sizeof(struct s)">{L.size}</Val>
          <Val label="_Alignof(struct s)">{L.align}</Val>
          <Val label="padding bytes">{L.padTotal} ({L.size ? Math.round(L.padTotal / L.size * 100) : 0}%)</Val>
          <Val label="sorted by alignment">{R.size} bytes{R.size < L.size ? ` (saves ${L.size - R.size})` : ''}</Val>
        </div>
        {packed && <p className="m5-note">packed removes all padding, but members may now be misaligned. x86-64 tolerates misaligned loads (sometimes slower); some other CPUs fault, and taking the address of a packed member (int *p = &s.b) gives a pointer the compiler assumes is aligned — gcc warns with -Waddress-of-packed-member.</p>}
      </>}
    </LabFrame>
  );
}
