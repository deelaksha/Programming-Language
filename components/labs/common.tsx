'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from '../ui/Icon';

/** A row of clickable bits, MSB first. Bits that changed since the last render flash briefly. */
export function BitRow({ bits, onToggle, weights, labels, dim, colors, compact }: {
  bits: number[]; onToggle?: (i: number) => void; weights?: (string | number)[]; labels?: boolean;
  dim?: (i: number) => boolean; colors?: (i: number) => string | undefined; compact?: boolean;
}) {
  const prev = useRef<number[]>(bits);
  const [flash, setFlash] = useState<Set<number>>(new Set());
  useEffect(() => {
    const ch = new Set<number>();
    bits.forEach((b, i) => { if (prev.current[i] !== undefined && prev.current[i] !== b) ch.add(i); });
    prev.current = bits;
    if (ch.size) { setFlash(ch); const t = setTimeout(() => setFlash(new Set()), 450); return () => clearTimeout(t); }
  }, [bits]);
  const n = bits.length;
  return (
    <div className="bitrow" role="group" aria-label="bits">
      {bits.map((b, i) => (
        <div key={i} style={{ display: 'contents' }}>
          {i > 0 && i % 4 === 0 && !compact && <span className="nibble-gap" />}
          <div className="bit">
            {weights && <span className="w">{weights[i]}</span>}
            <button
              className={`${b ? 'one' : ''} ${flash.has(i) ? 'flash' : ''} ${dim?.(i) ? 'dim' : ''} ${onToggle ? '' : 'ro'}`}
              style={colors?.(i) ? { borderColor: colors(i), borderWidth: 2 } : undefined}
              onClick={() => onToggle?.(i)} tabIndex={onToggle ? 0 : -1} aria-disabled={!onToggle}
              aria-label={`bit ${n - 1 - i} is ${b}`}>{b}</button>
            {labels !== false && <span className="pos">b{n - 1 - i}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

export function LabFrame({ title, children, kind = 'sim' }: { title: string; children: React.ReactNode; kind?: 'sim' | 'real' }) {
  const [fs, setFs] = useState(false);
  return (
    <div className={`lab ${fs ? 'fs' : ''}`}>
      <div className="lab-head">
        <b>{title}</b>
        <span className={`tag ${kind}`} title={kind === 'sim' ? 'A deterministic model of the operation, computed in your browser' : 'Computed exactly, the same way the hardware does'}>{kind === 'sim' ? 'Educational simulation' : 'Real computation'}</span>
        <span className="spacer" />
        <button className="ghost icon-btn sm" onClick={() => setFs(f => !f)} title={fs ? 'Exit full screen' : 'Full screen'} aria-label={fs ? 'Exit full screen' : 'Full screen'}><Icon name={fs ? 'shrink' : 'expand'} /></button>
      </div>
      {children}
    </div>
  );
}

export function Val({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="val"><b>{label}</b><span>{children}</span></div>;
}

/** Step-through helper for animated labs: index into a sequence, with play/pause and speed. */
export function useStepper(total: number, resetKey: unknown) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(700);
  useEffect(() => { setI(0); setPlaying(false); }, [resetKey]);
  useEffect(() => {
    if (!playing) return;
    if (i >= total) { setPlaying(false); return; }
    const t = setTimeout(() => setI(x => x + 1), speed);
    return () => clearTimeout(t);
  }, [playing, i, total, speed]);
  const controls = (
    <div className="row">
      <button className="small" onClick={() => { setI(0); setPlaying(false); }}>⏮ Reset</button>
      <button className="small" onClick={() => setI(x => Math.max(0, x - 1))} disabled={i === 0}>◀ Back</button>
      <button className="small" onClick={() => setI(x => Math.min(total, x + 1))} disabled={i >= total}>Step ▶</button>
      <button className="small" onClick={() => setPlaying(p => !p)} disabled={i >= total}>{playing ? '⏸ Pause' : '⏵ Play'}</button>
      <button className="small" onClick={() => setI(total)} disabled={i >= total}>⏭ Finish</button>
      <label className="small muted row" style={{ gap: 4 }}>speed<input type="range" min={100} max={1400} step={100} value={1500 - speed} onChange={e => setSpeed(1500 - +e.target.value)} style={{ width: 80 }} /></label>
      <span className="small muted">step {i}/{total}</span>
    </div>
  );
  return { i, setI, controls };
}
