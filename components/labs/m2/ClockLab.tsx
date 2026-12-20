'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { simulate, slotNote, Q } from '@/lib/viz/m2clock';

const N = 16, SW = 34, LX = 96, RH = 40;
const PRESETS: Record<string, number[]> = {
  'clean changes': [0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0],
  'glitch while HIGH': [0, 1, 1, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, 1, 1, 0],
  'change at an edge': [0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1],
};
const SLOT_PS = 100;                 // example: one slot = 100 ps

function wave(vals: Q[], y: number, upto: number) {
  // step waveform: 1 = high (y), 0 = low (y + 24); X drawn separately
  let d = '';
  vals.forEach((v, t) => {
    if (t >= upto) return;
    if (v === 'X') { d += `M ${LX + (t + 1) * SW} ${y + 12} `; return; }
    const yy = v === 1 ? y : y + 24;
    const x = LX + t * SW;
    d += t === 0 || vals[t - 1] === 'X' ? `M ${x} ${yy} ` : `L ${x} ${yy} `;
    d += `L ${x + SW} ${yy} `;
  });
  return d;
}

export function ClockLab({ half: h0 = 2, setup: s0 = 1, hold: hd0 = 1, preset = 'clean changes' }: { half?: number; setup?: number; hold?: number; preset?: string }) {
  const [d, setD] = useState<number[]>(PRESETS[preset] ?? PRESETS['clean changes']);
  const [half, setHalf] = useState(h0), [setup, setSetup] = useState(s0), [hold, setHold] = useState(hd0);
  const o = { half, setup, hold };
  const slots = useMemo(() => simulate(d, o), [d, half, setup, hold]); // eslint-disable-line react-hooks/exhaustive-deps
  const st = useStepper(N, `${d.join('')}-${half}-${setup}-${hold}`, 'time slot');
  const upto = st.i;
  const cur = upto - 1;
  const rowsY = { clk: 18, d: 18 + RH, latch: 18 + 2 * RH, ff: 18 + 3 * RH };
  const viol = slots.filter(s => s.violation).length;
  const periodPs = 2 * half * SLOT_PS;
  return (
    <LabFrame title="Clock, D latch and D flip-flop" kind="sim"
      objective="Draw a D signal, then step through time: the latch follows D while the clock is HIGH; the flip-flop changes only at rising edges.">
      <p className="small muted">Educational model with ideal timing. One time slot stands for an example {SLOT_PS} ps, so this clock period is {periodPs} ps ({Math.round(1e6 / periodPs)} MHz). Real setup and hold times come from the chip's datasheet or timing library.</p>
      <LabInputs>
        <div className="seg sm m2-segwrap" role="group" aria-label="D presets">{Object.keys(PRESETS).map(k => <button key={k} onClick={() => setD(PRESETS[k])}>{k}</button>)}</div>
        <label className="small">half period <span className="seg sm m2-segwrap" role="group" aria-label="Clock half period in slots">{[1, 2, 3].map(x => <button key={x} className={half === x ? 'on' : ''} aria-pressed={half === x} onClick={() => setHalf(x)}>{x}</button>)}</span></label>
        <label className="small">setup <span className="seg sm m2-segwrap" role="group" aria-label="Setup time in slots">{[0, 1, 2].map(x => <button key={x} className={setup === x ? 'on' : ''} aria-pressed={setup === x} onClick={() => setSetup(x)}>{x}</button>)}</span></label>
        <label className="small">hold <span className="seg sm m2-segwrap" role="group" aria-label="Hold time in slots">{[0, 1, 2].map(x => <button key={x} className={hold === x ? 'on' : ''} aria-pressed={hold === x} onClick={() => setHold(x)}>{x}</button>)}</span></label>
      </LabInputs>
      <div className="m2-dedit" role="group" aria-label="D input, one button per time slot">
        <span className="small muted">D:</span>
        {d.map((v, t) => <button key={t} className={`sm ${v ? 'on' : ''}`} aria-pressed={!!v} aria-label={`D in slot ${t} is ${v}, press to flip`}
          onClick={() => setD(d.map((x, j) => (j === t ? x ^ 1 : x)))}>{v}</button>)}
      </div>
      {st.controls}
      <StepNote tone={cur >= 0 && slots[cur].violation ? 'warn' : undefined}>
        {cur < 0 ? 'Start: both outputs begin at 0 in this model (a real flip-flop powers up in an unknown state unless it is reset). Press Next to advance one time slot.' : slotNote(slots, cur, o)}
      </StepNote>
      <div className="m2-scroll">
        <svg className="m2-svg m2-timing" viewBox={`0 0 ${LX + N * SW + 10} ${18 + 4 * RH + 22}`} role="img"
          aria-label={`Timing diagram up to slot ${cur}. ${viol} setup/hold violation(s) in the whole trace.`}>
          {slots.map(s => s.window && <rect key={`w${s.t}`} x={LX + s.t * SW} y={8} width={SW} height={4 * RH} className="m2-win" />)}
          {slots.map(s => s.edge && (
            <g key={`e${s.t}`}>
              <line x1={LX + s.t * SW} y1={8} x2={LX + s.t * SW} y2={8 + 4 * RH} className={`m2-edge ${s.violation ? 'bad' : ''}`} />
              <text x={LX + s.t * SW - 4} y={8 + 4 * RH + 14} className="m2-t">▲{s.violation ? ' X' : ''}</text>
            </g>
          ))}
          {cur >= 0 && <rect x={LX + cur * SW} y={6} width={SW} height={4 * RH + 4} className="m2-cursor" />}
          {(['clk', 'd', 'latch', 'ff'] as const).map(k => (
            <text key={k} x={6} y={rowsY[k] + 16} className="m2-t b">{{ clk: 'CLK', d: 'D', latch: 'latch Q', ff: 'flip-flop Q' }[k]}</text>
          ))}
          <path d={wave(slots.map(s => s.clk as Q), rowsY.clk, N)} className="m2-w clk" />
          <path d={wave(d as Q[], rowsY.d, N)} className="m2-w d" />
          <path d={wave(slots.map(s => s.latch), rowsY.latch, upto)} className="m2-w q" />
          <path d={wave(slots.map(s => s.ff), rowsY.ff, upto)} className="m2-w q" />
          {slots.map(s => s.t < upto && s.ff === 'X' && (
            <g key={`x${s.t}`}><rect x={LX + s.t * SW + 2} y={rowsY.ff} width={SW - 4} height={24} className="m2-x" />
              <text x={LX + s.t * SW + SW / 2 - 4} y={rowsY.ff + 16} className="m2-t b">X</text></g>
          ))}
        </svg>
      </div>
      <p className="tiny muted">▲ = rising edge. Shaded = setup/hold window (D must not change there). X = the flip-flop may be metastable: its value is unknown until the next clean edge. {viol ? `${viol} violation(s) in this trace.` : 'No violations in this trace.'}</p>
    </LabFrame>
  );
}
