'use client';
// A lesson's visual walkthrough: a short program, executed by the simulator (or replayed from a recorded gcc +
// gdb run), shown as the Visual Execution diagram one step at a time. No editor: the learner watches the
// concept happen, steps back and forth, and can predict the next change.
import React, { useEffect, useMemo, useState } from 'react';
import { runC } from '@/lib/cinterp/interp';
import type { Snapshot } from '@/lib/cinterp/types';
import { buildScene } from '@/lib/viz/scene';
import { loadRecording } from '@/lib/real/recorded';
import { realToSnapshots } from '@/lib/real/adapt';
import { highlightLine } from '@/components/stepper/highlight';
import type { Visual } from '@/content/visuals';
import VisualCanvas from './VisualCanvas';
import Icon from '@/components/ui/Icon';

export default function Walkthrough({ id, v }: { id: string; v: Visual }) {
  const real = v.mode === 'real';
  const [snaps, setSnaps] = useState<Snapshot[] | null>(null);
  const [err, setErr] = useState('');
  const [recAt, setRecAt] = useState('');
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ms, setMs] = useState(1400);
  const lines = useMemo(() => v.code.split('\n'), [v.code]);

  useEffect(() => {
    setI(0); setPlaying(false); setErr('');
    if (!real) { const r = runC(v.code); setSnaps(r.snapshots); return; }
    setSnaps(null);
    loadRecording(`viz-${id}`).then(rec => { setSnaps(realToSnapshots(rec.result, v.code)); setRecAt(rec.recordedAt); })
      .catch(() => setErr('The recorded run for this walkthrough could not be loaded.'));
  }, [id, v.code, real]);

  const last = (snaps?.length ?? 1) - 1;
  useEffect(() => {
    if (!playing) return;
    if (i >= last) { setPlaying(false); return; }
    const t = setTimeout(() => setI(x => x + 1), ms);
    return () => clearTimeout(t);
  }, [playing, i, last, ms]);

  const cur = snaps?.[i]; const prev = snaps?.[i - 1];
  // the simulator records a step after its line ran; gdb stops before the line it shows
  const execLine = real ? (cur?.kind === 'end' ? cur.line : prev?.line) : cur?.line;
  const scene = useMemo(() => cur ? buildScene({ before: prev, after: cur, line: execLine, lines, real, next: snaps?.[i + 1] }) : null, [cur, prev, execLine, lines, real, snaps, i]);
  const nextScene = useMemo(() => {
    const n = snaps?.[i + 1]; if (!n || !cur) return null;
    return buildScene({ before: cur, after: n, line: real ? (n.kind === 'end' ? n.line : cur.line) : n.line, lines, real, next: snaps?.[i + 2] });
  }, [snaps, i, cur, lines, real]);
  const ptrScene = useMemo(() => cur ? buildScene({ before: prev, after: cur, line: execLine, lines, real, everyPointer: true }) : null, [cur, prev, execLine, lines, real]);

  if (err) return <div className="callout err"><Icon name="warn" /><div>{err}</div></div>;
  if (!snaps || !cur) return <div className="lab-loading">Loading the walkthrough…</div>;
  const out = cur.output;
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') { setI(x => Math.min(last, x + 1)); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { setI(x => Math.max(0, x - 1)); e.preventDefault(); }
  };
  const inComment = { v: false };
  return (
    <div className="walk" onKeyDown={key}>
      <p className="walk-watch"><Icon name="eye" size={15} /> <span><b>Watch:</b> {v.watch}</span></p>
      {real && <p className="tiny faint">Recorded run: compiled with gcc and traced with gdb in the sandbox{recAt ? ` on ${recAt}` : ''}. Addresses are real; this is a replay.</p>}
      <div className="walk-bar" role="toolbar" aria-label="Walkthrough controls">
        <button className="icon-btn" onClick={() => { setPlaying(false); setI(0); }} aria-label="Reset" data-tip="Reset"><Icon name="restart" size={15} /></button>
        <button className="icon-btn" onClick={() => { setPlaying(false); setI(x => Math.max(0, x - 1)); }} disabled={i === 0} aria-label="Previous step" data-tip="Previous (←)"><Icon name="stepBack" size={15} /></button>
        <button className="primary" onClick={() => setPlaying(p => !p)} disabled={i >= last && !playing} aria-label={playing ? 'Pause' : 'Play'}><Icon name={playing ? 'pause' : 'play'} size={14} />{playing ? 'Pause' : 'Play'}</button>
        <button className="icon-btn" onClick={() => { setPlaying(false); setI(x => Math.min(last, x + 1)); }} disabled={i >= last} aria-label="Next step" data-tip="Next (→)"><Icon name="stepFwd" size={15} /></button>
        <label className="vz-speed">speed <input type="range" min={300} max={2600} step={100} value={2900 - ms} onChange={e => setMs(2900 - Number(e.target.value))} aria-label="Playback speed" /></label>
        <input type="range" className="walk-scrub" min={0} max={last} value={i} onChange={e => { setPlaying(false); setI(Number(e.target.value)); }} aria-label="Step" />
        <span className="walk-count" aria-live="polite">step {i}/{last}</span>
      </div>
      <div className="walk-main">
        <div className="walk-code" aria-label="Program">
          {lines.map((l, k) => {
            const n = k + 1;
            if (k === lines.length - 1 && !l) return null;
            return (
              <div key={k} className={`ln ${n === execLine ? 'cur' : ''} ${real && n === cur.line && cur.kind !== 'end' ? 'next' : ''}`} aria-current={n === execLine ? 'step' : undefined}>
                <span className="gutter">{n}</span><span className="marker" aria-hidden>{n === execLine ? '➜' : ''}</span>
                <span className="src">{highlightLine(l, inComment)}</span>
              </div>
            );
          })}
          <div className="walk-out" aria-label="Output"><span className="vz-k">output</span><pre>{out || ' '}</pre></div>
        </div>
        <div className="walk-canvas">
          <VisualCanvas scene={scene} pointers={ptrScene} next={nextScene} beginner stepKey={`${id}-${i}`}
            onNext={i < last ? () => setI(x => x + 1) : undefined} frameNames={cur.frames.length > 1} trace={{ snaps, idx: i, lines }} />
        </div>
      </div>
    </div>
  );
}
