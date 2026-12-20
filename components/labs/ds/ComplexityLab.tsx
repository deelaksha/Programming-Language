'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, Val, useStepper } from '../common';
import { Cells } from './kit';
import { GROWTH, SORTED, traceRace } from '@/lib/ds/complexity';

export function ComplexityLab() {
  const [n, setN] = useState(64);
  const counts = GROWTH.map(g => g.f(n));
  const maxLog = Math.log10(n * n + 1);
  const [key, setKey] = useState('58');
  const k = Math.trunc(Number(key)) || 0;
  const steps = useMemo(() => traceRace(k), [k]);
  const { i, controls } = useStepper(steps.length - 1, k, 'step');
  const st = steps[Math.min(i, steps.length - 1)];
  return (
    <LabFrame title="How cost grows with n" objective="Move n and compare how many basic steps each growth rate needs. Then race linear search against binary search.">
      <label className="small">n = <b className="mono">{n}</b> <input type="range" min={1} max={1024} value={n} onChange={e => setN(+e.target.value)} aria-label="n" /></label>
      <div className="cx-bars" aria-label="Operation counts (bar length on a log scale)">
        {GROWTH.map((g, j) => (
          <div key={g.name} className="cx-bar">
            <span className="mono">{g.name}</span>
            <span className="cx-track"><span className="cx-fill" style={{ display: 'block', width: `${Math.max(1, (Math.log10(counts[j] + 1) / maxLog) * 100)}%` }} /></span>
            <span className="mono" style={{ textAlign: 'right' }}>{counts[j].toLocaleString('en-US')}</span>
          </div>
        ))}
      </div>
      <p className="small muted">Bars use a logarithmic scale — on a normal scale O(n²) at n = 1024 (1,048,576) would make every other bar invisible. Doubling n doubles O(n), adds one step to O(log n), and quadruples O(n²).</p>
      <div className="lab-sub">
        <h4>Race: linear search vs binary search</h4>
        <label className="small">key <input className="mono" style={{ width: 64 }} value={key} onChange={e => setKey(e.target.value)} /></label>
        {controls}
        <StepNote tone={i === steps.length - 1 ? 'ok' : undefined}>{st.note}</StepNote>
        <Cells label={`linear — ${st.lin.cmp} comparisons`} cells={SORTED} hl={st.lin.i >= 0 && i > 0 ? [st.lin.i] : []} />
        <Cells label={`binary — ${st.bin.cmp} comparisons`} cells={SORTED.map((x, j) => (j >= st.bin.lo && j <= st.bin.hi) || j === st.bin.mid ? x : null)}
          hl={st.bin.mid >= 0 && i > 0 ? [st.bin.mid] : []} ptr={st.bin.done ? {} : { lo: st.bin.lo, hi: st.bin.hi }} />
        <div className="vals"><Val label="linear">{st.lin.done ? (st.lin.found ? 'found' : 'not found') : 'searching'}</Val><Val label="binary">{st.bin.done ? (st.bin.found ? 'found' : 'not found') : 'searching'}</Val></div>
      </div>
    </LabFrame>
  );
}
