'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from '../ui/Icon';

/**
 * A row of bits, MSB first, as aligned labeled cells. Bits that changed since the last render flash briefly.
 * `focus` marks the bits involved in the current operation; `colors` gives a bit a colored ring (field colors).
 */
export function BitRow({ bits, onToggle, weights, labels, dim, colors, focus, compact }: {
  bits: number[]; onToggle?: (i: number) => void; weights?: (string | number)[]; labels?: boolean;
  dim?: (i: number) => boolean; colors?: (i: number) => string | undefined; focus?: (i: number) => boolean; compact?: boolean;
}) {
  const prev = useRef<number[]>(bits);
  const [flash, setFlash] = useState<Set<number>>(new Set());
  useEffect(() => {
    const ch = new Set<number>();
    bits.forEach((b, i) => { if (prev.current[i] !== undefined && prev.current[i] !== b) ch.add(i); });
    prev.current = bits;
    if (ch.size) { setFlash(ch); const t = setTimeout(() => setFlash(new Set()), 600); return () => clearTimeout(t); }
  }, [bits]);
  const n = bits.length;
  return (
    <div className={`bitrow ${compact ? 'compact' : ''}`} role="group" aria-label="bits">
      {bits.map((b, i) => (
        <div key={i} style={{ display: 'contents' }}>
          {i > 0 && i % 4 === 0 && !compact && <span className="nibble-gap" />}
          <div className={`bit ${focus?.(i) ? 'focus' : ''}`}>
            {weights && <span className="w">{weights[i]}</span>}
            <button
              className={`${b ? 'one' : ''} ${flash.has(i) ? 'flash' : ''} ${dim?.(i) ? 'dim' : ''} ${onToggle ? '' : 'ro'} ${colors?.(i) ? 'ringed' : ''}`}
              style={colors?.(i) ? { '--ring': colors(i) } as React.CSSProperties : undefined}
              onClick={() => onToggle?.(i)} tabIndex={onToggle ? 0 : -1} aria-disabled={!onToggle}
              aria-label={`bit ${n - 1 - i} is ${b}${onToggle ? ', press to flip' : ''}`}>{b}</button>
            {labels !== false && <span className="pos">b{n - 1 - i}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Frame for every lab: title, honest real/simulated label, one-line objective, full-screen toggle. */
export function LabFrame({ title, objective, children, kind = 'sim' }: { title: string; objective?: string; children: React.ReactNode; kind?: 'sim' | 'real' }) {
  const [fs, setFs] = useState(false);
  useEffect(() => {
    if (!fs) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setFs(false); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [fs]);
  return (
    <div className={`lab ${fs ? 'fs' : ''}`} role="region" aria-label={title}>
      <div className="lab-head">
        <h3>{title}</h3>
        <span className={`tag ${kind}`} data-tip={kind === 'sim' ? 'A deterministic model of the operation, computed in your browser' : 'Computed exactly, the way the hardware does it'}>
          {kind === 'sim' ? 'Educational simulation' : 'Real computation'}</span>
        <span className="spacer" />
        <button className="ghost icon-btn sm" onClick={() => setFs(f => !f)} data-tip={fs ? 'Exit full screen (Esc)' : 'Full screen'} data-tip-pos="left"
          aria-label={fs ? 'Exit full screen' : 'Full screen'}><Icon name={fs ? 'shrink' : 'expand'} /></button>
      </div>
      {objective && <p className="lab-objective"><Icon name="target" size={14} /><span>{objective}</span></p>}
      {children}
    </div>
  );
}

/** Groups the inputs of a lab. */
export function LabInputs({ children }: { children: React.ReactNode }) {
  return <div className="lab-inputs">{children}</div>;
}

export function Val({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="val"><b>{label}</b><span>{children}</span></div>;
}

/** Explanation of the current step; announced to screen readers. */
export function StepNote({ children, tone }: { children: React.ReactNode; tone?: 'ok' | 'warn' | 'err' }) {
  return <div className={`step-note ${tone ?? ''}`} aria-live="polite">{children}</div>;
}

const SPEEDS = [{ label: '0.5×', ms: 1300 }, { label: '1×', ms: 700 }, { label: '2×', ms: 350 }];

/**
 * Step-through helper for labs: step 0 is the starting state, step `total` the final result.
 * Returns the index and a control bar with Reset, Previous, Play/Pause, Next, Finish and speed.
 */
export function useStepper(total: number, resetKey: unknown, label = 'step') {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  useEffect(() => { setI(0); setPlaying(false); }, [resetKey]);
  useEffect(() => {
    if (!playing) return;
    if (i >= total) { setPlaying(false); return; }
    const t = setTimeout(() => setI(x => x + 1), SPEEDS[speed].ms);
    return () => clearTimeout(t);
  }, [playing, i, total, speed]);
  const play = () => { if (i >= total) setI(0); setPlaying(p => !p); };
  const controls = (
    <div className="step-bar" role="toolbar" aria-label="Step controls">
      <div className="tb-group">
        <button className="icon-btn sm" onClick={() => { setI(0); setPlaying(false); }} disabled={i === 0} aria-label="Reset" data-tip="Reset"><Icon name="restart" size={15} /></button>
        <button className="icon-btn sm" onClick={() => { setPlaying(false); setI(x => Math.max(0, x - 1)); }} disabled={i === 0} aria-label="Previous step" data-tip="Previous step"><Icon name="stepBack" size={15} /></button>
        <button className={`sm play ${playing ? 'on' : 'primary'}`} onClick={play} aria-label={playing ? 'Pause' : 'Play'}>
          <Icon name={playing ? 'pause' : 'play'} size={14} fill />{playing ? 'Pause' : i >= total ? 'Replay' : 'Play'}</button>
        <button className="icon-btn sm" onClick={() => { setPlaying(false); setI(x => Math.min(total, x + 1)); }} disabled={i >= total} aria-label="Next step" data-tip="Next step"><Icon name="stepFwd" size={15} /></button>
        <button className="icon-btn sm" onClick={() => { setPlaying(false); setI(total); }} disabled={i >= total} aria-label="Show the result" data-tip="Jump to result"><Icon name="cont" size={15} /></button>
      </div>
      <div className="seg sm" role="group" aria-label="Animation speed">
        {SPEEDS.map((s, k) => <button key={s.label} className={speed === k ? 'on' : ''} aria-pressed={speed === k} onClick={() => setSpeed(k)}>{s.label}</button>)}
      </div>
      <span className="step-count">{i === 0 ? 'start' : `${label} ${i} of ${total}`}</span>
      <div className="step-progress" aria-hidden><div style={{ width: `${(i / Math.max(1, total)) * 100}%` }} /></div>
    </div>
  );
  return { i, setI, controls, playing };
}
