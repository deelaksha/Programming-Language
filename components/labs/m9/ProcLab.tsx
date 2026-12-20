'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, useStepper } from '../common';
import { traceProc, PROC_SCENARIOS, PROC_DEFAULTS, ProcScenario, ProcParams, PNode } from '@/lib/viz/m9proc';
import { CallRow } from './kit';

const STATE_TEXT: Record<PNode['state'], string> = { running: 'running', waiting: 'sleeping in wait', zombie: 'ZOMBIE', gone: 'reaped' };

function Node({ p, procs, changed, actor }: { p: PNode; procs: PNode[]; changed: number[]; actor: number }) {
  const kids = procs.filter(c => c.ppid === p.pid && c.pid !== p.pid && (c.state !== 'gone' || changed.includes(c.pid)));
  return (
    <li>
      <div className={`m9-proc s-${p.state} ${changed.includes(p.pid) ? 'hl' : ''} ${actor === p.pid ? 'actor' : ''}`}
        aria-label={`PID ${p.pid}, ${p.prog}, ${STATE_TEXT[p.state]}${p.status ? ', ' + p.status : ''}${actor === p.pid ? ', acting now' : ''}`}>
        <b className="mono">PID {p.pid}</b>
        <span className="mono">{p.prog}</span>
        <span className="m9-badge">{STATE_TEXT[p.state]}</span>
        {p.status && p.state !== 'running' && <span className="tiny muted">{p.status}</span>}
        {actor === p.pid && <span className="m9-actor" aria-hidden>◀ now</span>}
      </div>
      {kids.length > 0 && <ul>{kids.map(c => <Node key={c.pid} p={c} procs={procs} changed={changed} actor={actor} />)}</ul>}
    </li>
  );
}

export function ProcLab({ scenario = 'forkwait' }: { scenario?: ProcScenario }) {
  const [sc, setSc] = useState<ProcScenario>(scenario);
  const [prm, setPrm] = useState<ProcParams>(PROC_DEFAULTS);
  const steps = useMemo(() => traceProc(sc, prm), [sc, prm]);
  const { i, controls } = useStepper(steps.length - 1, JSON.stringify([sc, prm]), 'event');
  const s = steps[i];
  const set = (k: keyof ProcParams, v: string | number | boolean) => setPrm(p => ({ ...p, [k]: v }));
  const root = s.procs.find(p => p.pid === 1)!;
  const zombies = s.procs.filter(p => p.state === 'zombie').length;
  const live = s.procs.filter(p => p.state !== 'gone').length;

  return (
    <LabFrame title="Process tree: fork, exec, exit, wait" kind="sim"
      objective="Step through process creation and termination, and see who is whose parent, when a child becomes a zombie, and who collects its exit status.">
      <p className="small muted">A model that follows Linux's rules. PIDs are example numbers; real ones are whatever is free.</p>
      <div className="seg sm m9-wrap" role="group" aria-label="Scenario">
        {PROC_SCENARIOS.map(x => <button key={x.id} className={sc === x.id ? 'on' : ''} aria-pressed={sc === x.id} onClick={() => setSc(x.id)}>{x.label}</button>)}
      </div>
      <div className="lab-inputs">
        {(sc === 'forkwait' || sc === 'nowait') && <>
          <label className="small">children <input type="number" min={1} max={4} className="small mono m9-num" value={prm.children} onChange={e => set('children', Number(e.target.value))} /></label>
          <label className="small">first exit status <input type="number" min={0} max={255} className="small mono m9-num" value={prm.code} onChange={e => set('code', Number(e.target.value))} /></label>
        </>}
        {sc === 'orphan' && <label className="small">child's exit status <input type="number" min={0} max={255} className="small mono m9-num" value={prm.code} onChange={e => set('code', Number(e.target.value))} /></label>}
        {sc === 'exec' && <>
          <label className="small">program <input className="small mono" style={{ width: 150 }} value={prm.prog} onChange={e => set('prog', e.target.value)} /></label>
          <label className="small"><input type="checkbox" checked={prm.progExists} onChange={e => set('progExists', e.target.checked)} /> file exists</label>
        </>}
        {sc === 'forkloop' && <label className="small">loop iterations <input type="number" min={1} max={3} className="small mono m9-num" value={prm.loops} onChange={e => set('loops', Number(e.target.value))} /></label>}
        {sc === 'pipeline' && <>
          <label className="small">left <input className="small mono" style={{ width: 110 }} value={prm.left} onChange={e => set('left', e.target.value)} /></label>
          <span className="mono">|</span>
          <label className="small">right <input className="small mono" style={{ width: 110 }} value={prm.right} onChange={e => set('right', e.target.value)} /></label>
        </>}
      </div>
      {controls}
      <CallRow who={`PID ${s.actor}`} call={s.call} ret={s.ret} tone={s.tone} />
      <StepNote tone={s.tone}>{s.note}</StepNote>
      <div className="m9-tree" role="group" aria-label="Process tree">
        <ul><Node p={root} procs={s.procs} changed={s.changed} actor={s.actor} /></ul>
      </div>
      <div className="vals">
        <div className="val"><b>processes that exist</b><span className="mono">{live}</span></div>
        <div className="val"><b>zombies</b><span className={`mono ${zombies ? 'warn-text' : ''}`}>{zombies}</span></div>
      </div>
      <p className="tiny muted">States: running · sleeping in wait (blocked in wait/waitpid) · ZOMBIE (finished, exit status not yet collected) · reaped (removed by wait). Arrows of the tree = "is the parent of".</p>
    </LabFrame>
  );
}
