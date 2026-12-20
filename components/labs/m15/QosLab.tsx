'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import { QOS_EXAMPLE, Sched, parseSizes, traceQos } from '@/lib/viz/m15qos';

const NAMES: Record<Sched, string> = { sp: 'Strict priority', wrr: 'WRR', dwrr: 'DWRR' };

export default function QosLab({ mode: mode0 = 'dwrr' }: { mode?: Sched }) {
  const [mode, setMode] = useState<Sched>(mode0);
  const [txt, setTxt] = useState<string[]>(QOS_EXAMPLE.queues);
  const [weights, setWeights] = useState<number[]>(QOS_EXAMPLE.weights);
  const [limit, setLimit] = useState(QOS_EXAMPLE.limit);
  const [quantum, setQuantum] = useState(QOS_EXAMPLE.quantum);
  const parsed = txt.map(parseSizes);
  const queues = parsed.map(q => q ?? []);
  const tr = useMemo(() => traceQos({ queues, weights, limit, mode, quantum }), [JSON.stringify(queues), weights, limit, mode, quantum]); // eslint-disable-line react-hooks/exhaustive-deps
  const { i, controls } = useStepper(tr.steps.length, JSON.stringify([queues, weights, limit, mode, quantum]), 'packet');
  const st = i > 0 ? tr.steps[i - 1] : null;
  const cur = st?.queues ?? tr.admitted;
  const bytes = st?.bytes ?? queues.map(() => 0);
  const total = bytes.reduce((a, b) => a + b, 0);
  const wire = tr.steps.slice(0, i).filter(s => s.sent !== null);
  const maxQ = Math.max(1, ...tr.admitted.map(q => q.reduce((a, b) => a + b, 0)));

  return (
    <LabFrame title="Egress queues and the scheduler" kind="sim"
      objective="Fill four queues with packets, choose strict priority, WRR or DWRR, and watch which queue the scheduler serves at each step and how the bytes are shared.">
      <p className="small muted">Model of one output port. Packet sizes, weights, the queue limit and the quantum are example values. Higher queue number = higher strict priority here; real chips combine these schedulers hierarchically and add shapers.</p>
      <LabInputs>
        <div className="seg sm" role="group" aria-label="Scheduler">
          {(Object.keys(NAMES) as Sched[]).map(m => <button key={m} className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => setMode(m)}>{NAMES[m]}</button>)}
        </div>
        <label className="small">queue limit <input type="number" min={1} max={32} className="small m15-num" value={limit} onChange={e => setLimit(Math.max(1, Math.min(32, +e.target.value || 1)))} /> packets</label>
        {mode === 'dwrr' && <label className="small">quantum <input type="number" min={64} max={9216} step={64} className="small m15-num" value={quantum} onChange={e => setQuantum(Math.max(64, Math.min(9216, +e.target.value || 64)))} /> bytes × weight</label>}
      </LabInputs>
      <div className="m15-qin">
        {txt.map((t, q) => (
          <div key={q} className="m15-qin-row">
            <label className="small">q{q} packet sizes <input className={`small mono ${parsed[q] === null ? 'bad' : ''}`} aria-invalid={parsed[q] === null} value={t} onChange={e => setTxt(x => x.map((y, j) => (j === q ? e.target.value : y)))} /></label>
            {mode !== 'sp' && <label className="small">weight <input type="number" min={1} max={8} className="small m15-num" value={weights[q]} onChange={e => setWeights(w => w.map((y, j) => (j === q ? Math.max(1, Math.min(8, +e.target.value || 1)) : y)))} /></label>}
          </div>
        ))}
        {parsed.some(p => p === null) && <p className="tiny m15-no" role="alert">Sizes must be whole numbers from 64 to 9216, separated by spaces.</p>}
      </div>

      {controls}
      <StepNote tone={i >= tr.steps.length && tr.steps.length > 0 ? 'ok' : undefined}>
        {st ? st.note : `Arrival: each queue accepts up to ${limit} packets (tail drop). ${tr.dropped.some(d => d.length) ? `Dropped on arrival: ${tr.dropped.map((d, q) => (d.length ? `${d.length} in q${q}` : '')).filter(Boolean).join(', ')}.` : 'Nothing was dropped.'} Press Next to let the scheduler pick.`}
      </StepNote>

      <div className="m15-queues" role="group" aria-label="Queues">
        {[...cur.keys()].reverse().map(q => (
          <div key={q} className={`m15-q ${st?.q === q ? 'on' : ''}`}>
            <div className="m15-q-h small"><b>q{q}</b>{mode === 'sp' ? (q === cur.length - 1 ? ' highest' : '') : ` w=${weights[q]}`}{mode === 'dwrr' && <span className="mono"> deficit {st?.deficit[q] ?? 0}</span>}</div>
            <div className="m15-q-slots" aria-label={`q${q}: ${cur[q].length} packets waiting`}>
              {cur[q].map((s, k) => <span key={k} className="m15-pk" style={{ flexBasis: `${Math.max(4, (s / maxQ) * 100)}%` }} title={`${s} bytes`}>{s}</span>)}
              {tr.dropped[q].map((s, k) => <span key={'d' + k} className="m15-pk drop" title={`${s} bytes, dropped`}>✕{s}</span>)}
              {cur[q].length === 0 && tr.dropped[q].length === 0 && <span className="tiny muted">empty</span>}
            </div>
            <div className="m15-q-sent small mono">{bytes[q]} B sent{total ? ` (${Math.round((100 * bytes[q]) / total)}%)` : ''}</div>
          </div>
        ))}
      </div>
      <div className="m15-tbl-name small">On the wire, in order (most recent last)</div>
      <div className="m15-wire" role="list" aria-label="Transmitted packets in order">
        {wire.length === 0 ? <span className="tiny muted">nothing sent yet</span> : wire.map((s, k) => <span role="listitem" key={k} className={`m15-pk q${s.q}`}>q{s.q}:{s.sent}</span>)}
      </div>
      <div className="vals">
        <Val label="packets sent">{wire.length}</Val>
        <Val label="bytes sent">{total}</Val>
        <Val label="tail-dropped">{tr.dropped.reduce((a, d) => a + d.length, 0)}</Val>
      </div>
    </LabFrame>
  );
}
