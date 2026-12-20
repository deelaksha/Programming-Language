'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper, Val } from '../common';
import { PROGRAMS, trace, schedule, cycleSummary, Predictor } from '@/lib/viz/m2pipe';

const PRED: { id: Predictor; label: string }[] = [
  { id: 'static', label: 'always not taken' }, { id: '1bit', label: '1-bit (last outcome)' }, { id: '2bit', label: '2-bit counter' },
];

export function PipeLab({ program: p0 = 'chain', pipelined: pl0 = true, forwarding: f0 = true, predictor: pr0 = '2bit' }:
  { program?: string; pipelined?: boolean; forwarding?: boolean; predictor?: Predictor }) {
  const [prog, setProg] = useState(PROGRAMS[p0] ? p0 : 'chain');
  const [pipelined, setPipelined] = useState(pl0), [forwarding, setForwarding] = useState(f0);
  const [predictor, setPredictor] = useState<Predictor>(pr0);
  const [loopN, setLoopN] = useState(4);
  const res = useMemo(() => schedule(trace(PROGRAMS[prog].code, loopN), { pipelined, forwarding, predictor }), [prog, loopN, pipelined, forwarding, predictor]);
  const st = useStepper(res.cycles, `${prog}-${loopN}-${pipelined}-${forwarding}-${predictor}`, 'cycle');
  const c = st.i;
  const evs = res.events.filter(e => e.cycle === c);
  const done = c >= res.cycles;
  const cpi = (res.cycles / res.instructions).toFixed(2);
  const toggle = (label: string, v: boolean, set: (b: boolean) => void, aria: string) => (
    <button className={v ? 'on' : ''} aria-pressed={v} aria-label={aria} onClick={() => set(!v)}>{label}: {v ? 'on' : 'off'}</button>
  );
  return (
    <LabFrame title="5-stage pipeline: hazards and branch prediction" kind="sim"
      objective="Step cycle by cycle through IF, ID, EX, MEM and WB. Turn pipelining, forwarding and the branch predictor on and off and compare the cycle counts.">
      <p className="small muted">Educational model of the classic in-order 5-stage RISC pipeline. Branches resolve in EX; a correctly predicted taken branch costs nothing (a branch target buffer is assumed). Modern x86-64 and ARM64 cores are much deeper, wider and out-of-order.</p>
      <LabInputs>
        <div className="seg sm m2-segwrap" role="group" aria-label="Program">{Object.entries(PROGRAMS).map(([k, v]) => <button key={k} className={prog === k ? 'on' : ''} aria-pressed={prog === k} onClick={() => setProg(k)}>{v.name}</button>)}</div>
      </LabInputs>
      <LabInputs>
        {toggle('pipelining', pipelined, setPipelined, 'Pipelining')}
        {toggle('forwarding', forwarding, setForwarding, 'Forwarding')}
        <div className="seg sm m2-segwrap" role="group" aria-label="Branch predictor">{PRED.map(x => <button key={x.id} className={predictor === x.id ? 'on' : ''} aria-pressed={predictor === x.id} onClick={() => setPredictor(x.id)}>{x.label}</button>)}</div>
        {prog === 'loop' && <label className="small">N = <span className="seg sm m2-segwrap" role="group" aria-label="Loop count">{[2, 4, 6].map(n => <button key={n} className={loopN === n ? 'on' : ''} aria-pressed={loopN === n} onClick={() => setLoopN(n)}>{n}</button>)}</span></label>}
      </LabInputs>
      <p className="small">{PROGRAMS[prog].about}</p>
      {st.controls}
      <StepNote tone={done ? 'ok' : evs.some(e => e.kind === 'resolve' && e.text.includes('MISPREDICTED')) ? 'err' : evs.some(e => e.kind === 'stall') ? 'warn' : undefined}>
        {c === 0 ? `Start: ${res.instructions} instructions will run. Press Next to advance one clock cycle.`
          : <>Cycle {c}: {cycleSummary(res, c)}.{evs.map((e, k) => <span key={k}><br />{e.kind === 'stall' ? '⏸ ' : e.kind === 'forward' ? '↪ ' : e.kind === 'resolve' ? '⑂ ' : e.kind === 'flush' ? '✗ ' : '• '}{e.text}</span>)}
            {done && <><br />Finished: {res.instructions} instructions in {res.cycles} cycles (CPI {cpi}).</>}</>}
      </StepNote>
      <div className="m2-scroll">
        <table className="m2-pipe" aria-label="Pipeline diagram: instructions by clock cycle">
          <thead><tr><th scope="col">instruction</th>{Array.from({ length: res.cycles }, (_, k) => <th key={k} scope="col" className={k + 1 === c ? 'cur' : ''}>{k + 1}</th>)}</tr></thead>
          <tbody>{res.rows.map((r, ri) => (
            <tr key={ri} className={r.wrongPath ? 'wrong' : ''}>
              <th scope="row" className="mono">{r.label}</th>
              {Array.from({ length: res.cycles }, (_, k) => {
                const cell = k + 1 <= c ? r.cells[k + 1] : undefined;
                return <td key={k} className={`${cell ? 'st-' + cell : ''} ${k + 1 === c ? 'cur' : ''}`}>{cell === 'flush' ? '✗' : cell === 'stall' ? '··' : cell ?? ''}</td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="tiny muted">IF fetch · ID decode + read registers · EX execute (ALU, branch decided) · MEM data memory · WB write register. ·· = stalled (bubble behind it), ✗ = flushed wrong-path instruction. 2-bit counter states: 0 strongly not-taken, 1 weakly not-taken, 2 weakly taken, 3 strongly taken (starts at 1).</p>
      <div className="vals">
        <Val label="cycles">{res.cycles}</Val><Val label="instructions">{res.instructions}</Val><Val label="cycles per instruction">{cpi}</Val>
        <Val label="data-hazard stall cycles">{res.stalls}</Val><Val label="mispredictions">{res.mispredicts}</Val>
      </div>
    </LabFrame>
  );
}
