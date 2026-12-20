'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper, Val } from '../common';
import { GPROF_FLAT, GPROF_GRAPH, PROFILE_SRC } from '@/lib/viz/m10-captures';
import { buildFlame, explainNode, flatten, parseCallGraph, samples } from '@/lib/viz/m10-flame';

const W = 720, RH = 30;

export function FlameLab() {
  const root = useMemo(() => buildFlame(parseCallGraph(GPROF_GRAPH)), []);
  const nodes = useMemo(() => flatten(root), [root]);
  const depth = Math.max(...nodes.map(n => n.depth)) + 1;
  const H = depth * RH + 28;
  const { i, setI, controls } = useStepper(nodes.length, 'flame', 'box');
  const [hover, setHover] = useState<number | null>(null);
  const sel = hover ?? (i === 0 ? null : i - 1);
  const n = sel === null ? null : nodes[sel];
  return (
    <LabFrame title="Flame graph from a real profile" kind="real"
      objective="Read a flame graph: width is time, stacking is who-calls-whom, and the bare top edge of a box is where the CPU actually spent it.">
      <p className="small muted">Built from a real gprof profile captured on this machine (gcc 13.3 with <code>-O0 -g -pg -DN=16000 -DREPS=40</code>; 41 samples of 10 ms that landed in the program&apos;s own functions). perf could not be used here: this machine sets perf_event_paranoid = 4. gprof splits time between callers using call counts; every function here has a single caller, so the boxes are exact up to sampling error.</p>
      {controls}
      <StepNote tone={i === nodes.length ? 'ok' : undefined}>
        {n ? explainNode(n, root) : 'Start: each box is a function. The bottom box (main) is 100% wide; the boxes above a function are the functions it called, as wide as the time spent in them. Press Next or click a box.'}
      </StepNote>
      <svg className="m10-flame" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Flame graph: main at the bottom, callees stacked above, width proportional to time">
        {nodes.map((b, k) => {
          const x = b.x * W, w = Math.max(b.w * W, 2), y = H - 24 - (b.depth + 1) * RH;
          const label = `${b.name} ${samples(b.total)}`;
          const fits = w > label.length * 7.4 + 8;
          return (
            <g key={b.path.join('>')} className={`m10-fr ${sel === k ? 'on' : ''} ${b.children.length === 0 ? 'self' : ''}`} tabIndex={0} role="button"
              aria-label={`${b.name}, ${samples(b.total)} samples, ${samples(b.self)} self`} aria-pressed={sel === k}
              onClick={() => { setHover(null); setI(k + 1); }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setI(k + 1); } }}
              onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)}>
              <rect x={x + 0.5} y={y + 1} width={w - 1} height={RH - 3} rx={3} />
              {fits ? <text x={x + 6} y={y + RH / 2 + 3}>{label}</text> : w > 40 ? <text x={x + 4} y={y + RH / 2 + 3}>{b.name.slice(0, Math.floor((w - 8) / 7.4))}</text> : null}
            </g>
          );
        })}
        <line x1={0} x2={W} y1={H - 20} y2={H - 20} stroke="var(--border-strong)" />
        {[0, 0.25, 0.5, 0.75, 1].map(f => <text key={f} className="m10-axis" x={Math.min(W - 30, f * W + 2)} y={H - 6}>{Math.round(f * 100)}%</text>)}
      </svg>
      {n && <div className="vals"><Val label="function">{n.name}</Val><Val label="total (inclusive)">{samples(n.total)} samples</Val><Val label="self">{samples(n.self)} samples</Val><Val label="stack">{n.path.join(' → ')}</Val></div>}
      <details className="small"><summary>gprof flat profile (real output)</summary><pre className="m10-term">{GPROF_FLAT}</pre></details>
      <details className="small"><summary>gprof call graph (real output, the data behind the boxes)</summary><pre className="m10-term">{GPROF_GRAPH}</pre></details>
      <details className="small"><summary>The profiled program</summary><pre className="m10-src">{PROFILE_SRC}</pre></details>
    </LabFrame>
  );
}
