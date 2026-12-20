'use client';
import { useEffect, useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { SCENARIOS, runSchedule, initialThr, ThrState } from '@/lib/viz/m9thr';

const STATUS_TEXT = { ready: 'runnable', blocked: 'BLOCKED', sleeping: 'asleep on cv', relock: 'woken', done: 'finished' } as const;

export function ThreadLab({ scenario = 'race', only }: { scenario?: string; only?: string[] }) {
  const list = only ? SCENARIOS.filter(s => only.includes(s.id)) : SCENARIOS;
  const [id, setId] = useState(list.some(s => s.id === scenario) ? scenario : list[0].id);
  const sc = list.find(s => s.id === id)!;
  const [sched, setSched] = useState(sc.schedule);
  useEffect(() => { setSched(sc.schedule); }, [sc]);
  const run = useMemo(() => runSchedule(sc, sched), [sc, sched]);
  const { i, setI, controls } = useStepper(run.steps.length, `${id}|${sched}`, 'step');
  const step = i > 0 ? run.steps[i - 1] : undefined;
  const st: ThrState = step?.st ?? initialThr(sc);
  const finished = i === run.steps.length && i > 0;
  const result = sc.check(st.mem, st.th.map(t => t.regs));
  const allDone = st.th.every(t => t.status === 'done');
  // after "+ T1" etc. jump to the newest step (this effect runs after the stepper's own reset)
  const [jump, setJump] = useState(false);
  useEffect(() => { if (jump) { setI(run.steps.length); setJump(false); } }, [jump, run.steps.length, setI]);
  const append = (tok: string) => { setSched((sched.trim() + ' ' + tok).trim()); setJump(true); };

  return (
    <LabFrame title="Threads: you are the scheduler" kind="sim"
      objective="Decide which thread runs each step and watch shared memory, locks and store buffers. Find a schedule that breaks the program, then see how the fix makes every schedule safe.">
      <p className="small muted">A model: each step is one indivisible action. On a real machine the kernel and the hardware choose the interleaving, differently on every run.</p>
      <div className="seg sm m9-wrap" role="group" aria-label="Scenario">
        {list.map(s => <button key={s.id} className={id === s.id ? 'on' : ''} aria-pressed={id === s.id} onClick={() => setId(s.id)}>{s.label}</button>)}
      </div>
      <p className="small">{sc.intro}</p>
      <div className="lab-inputs">
        <label className="small">schedule <input className="small mono" style={{ width: 230, maxWidth: '100%' }} value={sched} onChange={e => setSched(e.target.value)} aria-label="Schedule: thread numbers in order" /></label>
        <button className="small" onClick={() => setSched(sc.schedule)}>example</button>
        {sc.alt && <button className="small" onClick={() => setSched(sc.alt!)}>other order</button>}
        {sc.threads.map((t, k) => <button key={k} className="small" onClick={() => append(String(k + 1))} aria-label={`Append one step of ${t.name}`}>+ {t.name.split(' ')[0]}</button>)}
        {sc.storeBuffer && sc.threads.map((_, k) => <button key={'d' + k} className="small" onClick={() => append('d' + (k + 1))}>+ drain {k + 1}</button>)}
        <button className="small ghost" onClick={() => setSched('')}>clear</button>
      </div>
      {run.error && <p className="small err-text" role="alert">{run.error}</p>}
      {controls}
      <StepNote tone={step?.tone ?? (finished ? (result.ok ? 'ok' : 'err') : undefined)}>
        {step ? <><b className="mono">[{step.tok}]</b> {step.note}</> : 'Start: every thread is at its first line; shared memory holds the initial values. Press Next to run the first step of the schedule.'}
      </StepNote>
      <div className="m9-cols" style={{ '--m9-cols': sc.threads.length + 1 } as React.CSSProperties}>
        {sc.threads.map((t, k) => {
          const T = st.th[k];
          return (
            <section key={k} className={`m9-card m9-thread ${step?.tid === k ? 'hl' : ''}`} aria-label={`Thread ${t.name}`}>
              <div className="m9-card-h"><b>{t.name}</b><span className={`m9-badge t-${T.status}`}>{STATUS_TEXT[T.status]}</span></div>
              {T.why && <p className="tiny warn-text">{T.why}</p>}
              <ol className="m9-code mono">
                {t.code.map((c, j) => (
                  <li key={j} className={j === T.pc && T.status !== 'done' ? 'pc' : j < T.pc ? 'done' : ''} aria-current={j === T.pc ? 'step' : undefined}>
                    <span aria-hidden className="m9-mark">{j === T.pc && T.status !== 'done' ? '▶' : j < T.pc ? '✓' : ''}</span>{c.c}
                  </li>
                ))}
              </ol>
              <div className="m9-kv small">{Object.keys(T.regs).length ? Object.entries(T.regs).map(([r, v]) => <span key={r}>{r} = <b className="mono">{v}</b></span>) : <span className="muted">registers: —</span>}</div>
              {sc.storeBuffer && <div className="m9-kv small"><span>store buffer:</span>{T.buf.length ? T.buf.map((e, q) => <span key={q} className="m9-flag">{e.v} = {e.n}</span>) : <span className="muted">empty</span>}</div>}
            </section>
          );
        })}
        <section className="m9-card" aria-label="Shared memory and locks">
          <div className="m9-card-h"><b>Shared memory</b></div>
          <table className="m9-tbl"><tbody>
            {Object.entries(st.mem).map(([v, n]) => <tr key={v} className={step?.changedVars.includes(v) ? 'hl' : ''}><th className="mono">{v}</th><td className="mono">{n}</td></tr>)}
            {Object.entries(st.owner).map(([m, o]) => <tr key={m}><th className="mono">mutex {m}</th><td>{o === null ? <span className="ok-text">free</span> : <b>held by {sc.threads[o].name}</b>}</td></tr>)}
            {Object.entries(st.cvq).map(([cv, q]) => <tr key={cv}><th className="mono">cond {cv}</th><td>{q.length ? `sleeping: ${q.map(x => sc.threads[x].name).join(', ')}` : 'no waiters'}</td></tr>)}
          </tbody></table>
        </section>
      </div>
      {finished && (
        <p className={`small ${run.deadlock || !result.ok ? 'err-text' : 'ok-text'}`} role="status">
          {run.deadlock ? '✖ Deadlock: the program can never finish.' : !allDone ? '… Not every thread has finished: add more steps to the schedule.' : result.ok ? `✓ Correct: ${result.text}.` : `✖ Wrong result: ${result.text}.`}
        </p>
      )}
    </LabFrame>
  );
}
