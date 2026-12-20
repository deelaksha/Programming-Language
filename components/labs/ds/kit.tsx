'use client';
import { useState } from 'react';

/** A row of array cells with index labels, highlighted cells and named pointers underneath. */
export function Cells({ cells, hl = [], ptr = {}, label, dimFrom, addr }: {
  cells: (number | string | null)[]; hl?: number[]; ptr?: Record<string, number | null>; label?: string; dimFrom?: number; addr?: number;
}) {
  const at = (k: number) => Object.entries(ptr).filter(([, v]) => v === k).map(([n]) => n);
  return (
    <div className="ds-row">
      {label && <div className="ds-row-label small">{label}{addr !== undefined && <span className="mono muted"> @0x{addr.toString(16)}</span>}</div>}
      <div className="ds-cells" role="list">
        {cells.map((c, k) => (
          <div key={k} role="listitem" className={`ds-cell ${hl.includes(k) ? 'hl' : ''} ${c === null || (dimFrom !== undefined && k >= dimFrom) ? 'empty' : ''}`}
            aria-label={`index ${k}: ${c === null ? 'empty' : c}${at(k).length ? ', ' + at(k).join(', ') : ''}`}>
            <span className="ds-idx">{k}</span>
            <span className="ds-v mono">{c === null ? '·' : c}</span>
            <span className="ds-ptr">{at(k).join(' ')}</span>
          </div>
        ))}
      </div>
      {Object.entries(ptr).filter(([, v]) => v !== null && (v < 0 || v >= cells.length)).map(([n, v]) =>
        <span key={n} className="small muted mono">{n} = {v}</span>)}
    </div>
  );
}

/** A number box plus operation buttons. `ops` maps a label to a callback taking the typed number. */
export function OpBar({ ops, def = '5', disabled, text }: { ops: [string, (v: number | string) => void, boolean?][]; def?: string; disabled?: boolean; text?: boolean }) {
  const [v, setV] = useState(def);
  const val = () => (text ? v.trim() : Math.trunc(Number(v)) || 0);
  return (
    <div className="lab-inputs">
      <label className="small">{text ? 'key' : 'value'} <input className="mono" style={{ width: text ? 130 : 70 }} value={v} onChange={e => setV(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && ops[0]) ops[0][1](val()); }} /></label>
      {ops.map(([l, f, noArg]) => <button key={l} className="small" disabled={disabled || (!noArg && (text ? !v.trim() : !Number.isFinite(Number(v)) || v.trim() === ''))} onClick={() => f(val())}>{l}</button>)}
    </div>
  );
}
