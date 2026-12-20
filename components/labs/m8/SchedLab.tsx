'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, Val, useStepper } from '../common';
import { FlowDiagram, FlowEdge, FlowNode } from '../../viz/Flow';
import {
  PEvent, PState, ProcModel, TRANSITIONS, LETTER, newProc, applyEvent, allowed,
  Algo, ALGO_NAME, SchedTask, simulate, cpuTime, weightOf, contextSwitchSteps,
} from '@/lib/viz/m8-sched';

/* ---------------- process state machine ---------------- */
const S_NODES: FlowNode[] = [
  { id: 'new', x: 10, y: 100, w: 120, h: 50, label: 'new', sub: 'being created', kind: 'neutral' },
  { id: 'ready', x: 180, y: 30, w: 130, h: 50, label: 'ready (R)', sub: 'on a run queue', kind: 'ctl' },
  { id: 'running', x: 420, y: 30, w: 130, h: 50, label: 'running (R)', sub: 'on a CPU', kind: 'cpu' },
  { id: 'sleeping', x: 300, y: 180, w: 140, h: 50, label: 'sleeping (S)', sub: 'waiting for an event', kind: 'data' },
  { id: 'zombie', x: 600, y: 120, w: 120, h: 50, label: 'zombie (Z)', sub: 'exit status kept', kind: 'io' },
  { id: 'gone', x: 600, y: 210, w: 120, h: 44, label: 'gone', sub: 'reaped', kind: 'neutral' },
];
const S_EDGES: FlowEdge[] = [
  { id: 'fork', from: 'new', to: 'ready', label: 'fork' },
  { id: 'dispatch', from: 'ready', to: 'running', label: 'dispatch', via: [[365, 14]] },
  { id: 'preempt', from: 'running', to: 'ready', label: 'preempt', via: [[365, 100]] },
  { id: 'block', from: 'running', to: 'sleeping', label: 'block' },
  { id: 'wake', from: 'sleeping', to: 'ready', label: 'wake' },
  { id: 'exit', from: 'running', to: 'zombie', label: 'exit' },
  { id: 'wait', from: 'zombie', to: 'gone', label: 'wait' },
];
const DEFAULT_LIFE: PEvent[] = ['fork', 'dispatch', 'preempt', 'dispatch', 'block', 'wake', 'dispatch', 'exit', 'wait'];

function replay(events: PEvent[]) {
  const out: { m: ProcModel; note: string; ev: PEvent | null }[] = [{ m: newProc(), note: '', ev: null }];
  for (const e of events) { const r = applyEvent(out[out.length - 1].m, e, 0); out.push({ m: r.m, note: r.note, ev: e }); }
  return out;
}

function StateLab() {
  const [events, setEvents] = useState<PEvent[]>(DEFAULT_LIFE);
  const frames = useMemo(() => replay(events), [events]);
  const { i, setI, controls } = useStepper(events.length, 'states', 'event');
  const f = frames[i];
  const t = f.m.t;
  const last = frames[frames.length - 1].m.t.state;
  const add = (e: PEvent) => { const nx = [...events.slice(0, i), e]; setEvents(nx); setI(nx.length); };
  return (
    <LabFrame title="Process life cycle and its task_struct" kind="sim"
      objective="Drive one process through its states with events, and watch the fields the kernel keeps for it change.">
      <p className="small muted">Teaching model of Linux process states. PIDs are examples. Linux also has D (uninterruptible sleep, usually disk I/O), T (stopped by a signal or debugger) and I (idle kernel thread), not drawn here.</p>
      <div className="lab-inputs" role="group" aria-label="Events">
        <span className="small">From the current step, send:</span>
        {(Object.keys(TRANSITIONS) as PEvent[]).map(e => (
          <button key={e} className="small mono" disabled={!allowed(t.state).includes(e)} onClick={() => add(e)}
            aria-label={`${e}: ${TRANSITIONS[e].label}`}>{e}</button>
        ))}
        <button className="small" onClick={() => { setEvents(DEFAULT_LIFE); setI(0); }}>typical life</button>
      </div>
      {controls}
      <FlowDiagram nodes={S_NODES} edges={S_EDGES} width={730} height={262} stepKey={i}
        state={{ active: [t.state], edges: f.ev ? [f.ev] : [], changed: f.ev ? [t.state] : [] }}
        label={`State diagram. Current state: ${t.state}${f.ev ? `, after event ${f.ev}` : ''}`} />
      <StepNote tone={t.state === 'gone' ? 'ok' : undefined}>
        {f.ev ? <><b>{f.ev}</b>: {f.note}</> : `The parent (pid ${t.ppid}) is about to call fork(). Press Next to follow the script (${events.join(' → ')}), or send your own events.`}
        {i === events.length && last !== 'gone' && <span className="muted"> Allowed next: {allowed(last).join(', ')}.</span>}
      </StepNote>
      <div className="m8-scroll">
        <table className="m8-table" aria-label="Selected task_struct fields">
          <caption className="small muted">Some of the child&apos;s task_struct fields (the names in /proc/{t.pid}/status in brackets)</caption>
          <tbody>
            <tr><th>pid (Pid)</th><td className="mono">{t.state === 'new' ? '—' : t.pid}</td></tr>
            <tr><th>real_parent → pid (PPid)</th><td className="mono">{t.ppid}</td></tr>
            <tr className={f.ev ? 'm8-chg' : ''}><th>__state (State)</th><td className="mono">{t.kstate} {t.state !== 'new' && t.state !== 'gone' && `→ shown as ${LETTER[t.state as PState]}`}</td></tr>
            <tr><th>on_rq</th><td className="mono">{t.onRq ? '1 (on a run queue)' : '0'}</td></tr>
            <tr className={f.ev === 'block' ? 'm8-chg' : ''}><th>nvcsw (voluntary_ctxt_switches)</th><td className="mono">{t.nvcsw}</td></tr>
            <tr className={f.ev === 'preempt' ? 'm8-chg' : ''}><th>nivcsw (nonvoluntary_ctxt_switches)</th><td className="mono">{t.nivcsw}</td></tr>
            <tr className={f.ev === 'exit' ? 'm8-chg' : ''}><th>exit_code</th><td className="mono">{t.exitCode === null ? '—' : t.exitCode}</td></tr>
          </tbody>
        </table>
      </div>
    </LabFrame>
  );
}

/* ---------------- scheduler timeline ---------------- */
const NAMES = ['A', 'B', 'C', 'D'];
const COLORS = ['var(--f-a)', 'var(--f-b)', 'var(--f-c)', 'var(--f-e)'];

function Gantt({ tasks, slices, upto, ncpu, length }: { tasks: SchedTask[]; slices: ReturnType<typeof simulate>['slices']; upto: number; ncpu: number; length: number }) {
  const L = 60, PX = Math.max(8, Math.min(24, Math.floor(600 / Math.max(1, length)))), RH = 34;
  const width = L + length * PX + 10, height = 22 + ncpu * (RH + 6);
  const cur = slices[upto - 1];
  return (
    <div className="m8-scroll">
      <svg className="m8-gantt" viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', maxWidth: width, minWidth: Math.min(width, 340) }} role="img"
        aria-label={`Timeline with ${upto} of ${slices.length} time slices shown${cur ? `; now ${tasks[cur.task].name} on CPU ${cur.cpu} from ${cur.start} to ${cur.end} ms` : ''}`}>
        {[...Array(length + 1).keys()].filter(t => t % 5 === 0).map(t => (
          <g key={t}><line x1={L + t * PX} y1={14} x2={L + t * PX} y2={height} className="m8-grid" /><text x={L + t * PX} y={10} className="m8-tick">{t}</text></g>
        ))}
        {[...Array(ncpu).keys()].map(c => <text key={c} x={4} y={22 + c * (RH + 6) + RH / 2 + 4} className="m8-rowlabel">CPU {c}</text>)}
        {slices.slice(0, upto).map((s, k) => (
          <g key={k} className={k === upto - 1 ? 'm8-bar cur' : 'm8-bar'}>
            <rect x={L + s.start * PX} y={20 + s.cpu * (RH + 6)} width={(s.end - s.start) * PX} height={RH} rx={3} style={{ fill: COLORS[s.task] }} />
            {(s.end - s.start) * PX >= 14 && <text x={L + s.start * PX + 4} y={20 + s.cpu * (RH + 6) + RH / 2 + 4}>{tasks[s.task].name}</text>}
            {s.switched && <line x1={L + s.start * PX} y1={16 + s.cpu * (RH + 6)} x2={L + s.start * PX} y2={24 + s.cpu * (RH + 6) + RH} className="m8-switch" />}
          </g>
        ))}
      </svg>
      <p className="tiny muted">x axis: time in ms. A thin vertical mark at the start of a bar = a context switch on that CPU.</p>
    </div>
  );
}

function CtxSwitch() {
  const [thread, setThread] = useState(false);
  const steps = useMemo(() => contextSwitchSteps('A', 'B', thread), [thread]);
  const { i, controls } = useStepper(steps.length - 1, thread, 'step');
  const s = steps[i];
  const keys = Object.keys(s.cpu);
  return (
    <div className="m8-sub">
      <h4 className="small">One context switch, A → B</h4>
      <div className="lab-inputs"><label className="small"><input type="checkbox" checked={thread} onChange={e => setThread(e.target.checked)} /> A and B are threads of the same process</label></div>
      {controls}
      <div className={`m8-cpl ${s.kernel ? 'k' : 'u'}`}>{s.kernel ? 'CPL 0: kernel mode' : 'CPL 3: user mode'} · {s.title}</div>
      <StepNote>{s.note}</StepNote>
      <div className="m8-scroll">
        <table className="m8-table" aria-label="CPU registers and A's saved registers (example values)">
          <thead><tr><th>register</th><th>in the CPU now</th><th>A&apos;s saved user state</th></tr></thead>
          <tbody>{keys.map(k => (
            <tr key={k} className={s.changed.includes(k) ? 'm8-chg' : ''}><th className="mono">{k}</th><td className="mono">{s.cpu[k]}{s.changed.includes(k) && ' ◀ changed'}</td><td className="mono">{(s.savedA as Record<string, string>)[k] ?? '—'}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

function TimelineLab({ cpus = 1, affinity = false }: { cpus?: number; affinity?: boolean }) {
  const [algo, setAlgo] = useState<Algo>('eevdf');
  const [quantum, setQuantum] = useState(3);
  const [tasks, setTasks] = useState<SchedTask[]>(affinity
    ? [{ name: 'A', burst: 12, nice: 0, cpus: [0] }, { name: 'B', burst: 12, nice: 0, cpus: [0] }, { name: 'C', burst: 12, nice: 0 }]
    : [{ name: 'A', burst: 12, nice: 0 }, { name: 'B', burst: 12, nice: 5 }, { name: 'C', burst: 6, nice: 0 }]);
  const res = useMemo(() => simulate(tasks, algo, quantum, cpus), [tasks, algo, quantum, cpus]);
  const { i, controls } = useStepper(res.slices.length, JSON.stringify([tasks, algo, quantum]), 'slice');
  const cur = i ? res.slices[i - 1] : null;
  const now = cur ? cur.end : 0;
  const got = cpuTime(res, tasks.length, now);
  const upd = (k: number, p: Partial<SchedTask>) => setTasks(ts => ts.map((t, j) => (j === k ? { ...t, ...p } : t)));
  return (
    <LabFrame title={affinity ? 'CPU affinity: where each task may run' : 'Scheduler timeline: round-robin vs weighted fair sharing'} kind="sim"
      objective={affinity ? 'Restrict tasks to some CPUs and watch the run queues and the finishing times change.'
        : 'Pick a policy, give the tasks different nice values, and step through the scheduler\'s decisions one time slice at a time.'}>
      <p className="small muted">Teaching model on 1-ms ticks: CPU-bound tasks that never sleep, a fixed request of {quantum} ms per decision, no migration between CPUs. The weights are the kernel&apos;s real nice-to-weight table. Linux 6.6 replaced CFS with EEVDF; the course machine runs Linux 7.0, so its normal tasks use EEVDF.</p>
      <div className="lab-inputs" role="group" aria-label="Scheduler settings">
        <div className="seg sm" role="group" aria-label="Policy">
          {(Object.keys(ALGO_NAME) as Algo[]).map(a => <button key={a} className={algo === a ? 'on' : ''} aria-pressed={algo === a} onClick={() => setAlgo(a)}>{ALGO_NAME[a]}</button>)}
        </div>
        <label className="small">slice / request <input type="number" min={1} max={10} value={quantum} onChange={e => setQuantum(Math.max(1, Math.min(10, +e.target.value || 1)))} style={{ width: 56 }} /> ms</label>
      </div>
      <div className="m8-scroll">
        <table className="m8-table" aria-label="Tasks">
          <thead><tr><th>task</th><th>CPU work (ms)</th><th>nice</th><th>weight</th>{affinity && <th>allowed CPUs</th>}<th>on CPU</th><th>CPU time so far</th><th>vruntime</th><th>finished at</th></tr></thead>
          <tbody>{tasks.map((t, k) => (
            <tr key={k} className={cur?.task === k ? 'm8-chg' : ''}>
              <th><span className="m8-swatch" style={{ background: COLORS[k] }} aria-hidden /> {t.name}</th>
              <td><input type="number" min={1} max={30} value={t.burst} aria-label={`work of ${t.name}`} onChange={e => upd(k, { burst: Math.max(1, Math.min(30, +e.target.value || 1)) })} style={{ width: 56 }} /></td>
              <td><select value={t.nice} aria-label={`nice of ${t.name}`} onChange={e => upd(k, { nice: +e.target.value })}>
                {[-10, -5, -1, 0, 1, 5, 10, 19].map(n => <option key={n} value={n}>{n}</option>)}</select></td>
              <td className="mono">{weightOf(t.nice)}</td>
              {affinity && <td>{[...Array(cpus).keys()].map(c => (
                <label key={c} className="small m8-cb"><input type="checkbox" checked={!t.cpus || t.cpus.includes(c)} aria-label={`${t.name} may run on CPU ${c}`}
                  onChange={e => { const all = t.cpus ?? [...Array(cpus).keys()]; const nx = e.target.checked ? [...new Set([...all, c])] : all.filter(x => x !== c); upd(k, { cpus: nx.sort() }); }} />{c}</label>))}</td>}
              <td className="mono">{res.cpuOf[k] < 0 ? 'none!' : res.cpuOf[k]}</td>
              <td className="mono">{got[k]} ms</td>
              <td className="mono">{algo === 'rr' ? 'n/a' : cur ? cur.vr[k] : 0}</td>
              <td className="mono">{res.finish[k] >= 0 && res.finish[k] <= now ? `${res.finish[k]} ms` : '—'}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {tasks.length < 4 && <button className="small" onClick={() => setTasks(ts => [...ts, { name: NAMES[ts.length], burst: 6, nice: 0 }])}>add task</button>}
      {tasks.length > 1 && <button className="small" onClick={() => setTasks(ts => ts.slice(0, -1))}>remove last task</button>}
      {controls}
      <Gantt tasks={tasks} slices={res.slices} upto={i} ncpu={cpus} length={res.length} />
      <StepNote tone={i === res.slices.length ? 'ok' : undefined}>
        {cur ? <>t = {cur.start}–{cur.end} ms, CPU {cur.cpu}: <b>{tasks[cur.task].name}</b> runs. {cur.why} {cur.switched ? 'A different task than before: the kernel performs a context switch first.' : ''}{' '}
          {algo !== 'rr' && <span className="muted">Running {cur.end - cur.start} ms adds {cur.end - cur.start} × 1024 / {weightOf(tasks[cur.task].nice)} to its vruntime: heavier tasks age more slowly, so they are picked more often.</span>}</>
          : `All tasks are runnable at t = 0. ${res.cpuOf.includes(-1) ? 'Warning: a task has no allowed CPU and can never run (the real sched_setaffinity would reject such a mask with EINVAL). ' : ''}Press Next to see the first decision.`}
        {i === res.slices.length && ` Done at ${res.length} ms with ${res.switches} context switches.`}
      </StepNote>
      <div className="vals m8-vals">
        <Val label="policy">{ALGO_NAME[algo]}</Val>
        <Val label="time">{now} ms</Val>
        <Val label="context switches so far">{res.slices.slice(0, i).filter(s => s.switched).length}</Val>
      </div>
      {!affinity && <CtxSwitch />}
    </LabFrame>
  );
}

export function SchedLab({ mode = 'timeline', cpus, affinity }: { mode?: 'states' | 'timeline'; cpus?: number; affinity?: boolean }) {
  return mode === 'states' ? <StateLab /> : <TimelineLab cpus={cpus} affinity={affinity} />;
}
