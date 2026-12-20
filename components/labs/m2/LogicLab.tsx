'use client';
import { useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import { cmos, cmosNote, decoder, mux, rowsFor, LogicMode } from '@/lib/viz/m2logic';

const MODES: { id: LogicMode; label: string }[] = [
  { id: 'not', label: 'CMOS NOT' }, { id: 'nand', label: 'CMOS NAND' }, { id: 'nor', label: 'CMOS NOR' },
  { id: 'dec', label: '2→4 decoder' }, { id: 'mux', label: '4→1 mux' },
];

type Box = { id: string; x: number; y: number };
type Wire = { net: 'up' | 'down'; pts: [number, number][] };
interface Geo { boxes: Box[]; wires: Wire[]; node: number; gnd: number; vdd: number }
const BW = 96, BH = 40;
const GEO: Record<'not' | 'nand' | 'nor', Geo> = {
  not: {
    vdd: 22, gnd: 282, node: 150,
    boxes: [{ id: 'P1', x: 132, y: 55 }, { id: 'N1', x: 132, y: 205 }],
    wires: [{ net: 'up', pts: [[180, 22], [180, 55]] }, { net: 'up', pts: [[180, 95], [180, 150]] },
      { net: 'down', pts: [[180, 150], [180, 205]] }, { net: 'down', pts: [[180, 245], [180, 282]] }],
  },
  nand: {
    vdd: 22, gnd: 282, node: 135,
    boxes: [{ id: 'P1', x: 62, y: 50 }, { id: 'P2', x: 202, y: 50 }, { id: 'N1', x: 132, y: 160 }, { id: 'N2', x: 132, y: 222 }],
    wires: [{ net: 'up', pts: [[110, 22], [110, 50]] }, { net: 'up', pts: [[250, 22], [250, 50]] },
      { net: 'up', pts: [[110, 90], [110, 112], [250, 112], [250, 90]] }, { net: 'up', pts: [[180, 112], [180, 135]] },
      { net: 'down', pts: [[180, 135], [180, 160]] }, { net: 'down', pts: [[180, 200], [180, 222]] }, { net: 'down', pts: [[180, 262], [180, 282]] }],
  },
  nor: {
    vdd: 22, gnd: 282, node: 162,
    boxes: [{ id: 'P1', x: 132, y: 40 }, { id: 'P2', x: 132, y: 100 }, { id: 'N1', x: 62, y: 195 }, { id: 'N2', x: 202, y: 195 }],
    wires: [{ net: 'up', pts: [[180, 22], [180, 40]] }, { net: 'up', pts: [[180, 80], [180, 100]] }, { net: 'up', pts: [[180, 140], [180, 162]] },
      { net: 'down', pts: [[180, 162], [180, 180], [110, 180], [110, 195]] }, { net: 'down', pts: [[180, 180], [250, 180], [250, 195]] },
      { net: 'down', pts: [[110, 235], [110, 260], [250, 260], [250, 235]] }, { net: 'down', pts: [[180, 260], [180, 282]] }],
  },
};

function CmosSvg({ mode, a, b }: { mode: 'not' | 'nand' | 'nor'; a: number; b: number }) {
  const r = cmos(mode, a, b), g = GEO[mode];
  const live = (net: 'up' | 'down') => (net === 'up' ? r.pullUp : r.pullDown);
  const outTxt = r.out === 1 ? 'OUT = 1 (to VDD)' : r.out === 0 ? 'OUT = 0 (to GND)' : r.out === 'Z' ? 'OUT floating' : 'SHORT';
  return (
    <svg className="m2-svg" viewBox="0 0 380 300" role="img"
      aria-label={`CMOS ${mode.toUpperCase()} gate. ${r.transistors.map(t => `${t.id} ${t.on ? 'on' : 'off'}`).join(', ')}. ${outTxt}.`}>
      <line x1={40} y1={g.vdd} x2={320} y2={g.vdd} className="m2-rail" />
      <text x={44} y={g.vdd - 6} className="m2-t">VDD (logic 1)</text>
      <line x1={40} y1={g.gnd} x2={320} y2={g.gnd} className="m2-rail" />
      <text x={44} y={g.gnd + 14} className="m2-t">GND (logic 0)</text>
      {g.wires.map((w, k) => <polyline key={k} points={w.pts.map(p => p.join(',')).join(' ')} className={`m2-wire ${live(w.net) ? 'live' : ''}`} />)}
      {r.transistors.map(t => {
        const bx = g.boxes.find(x => x.id === t.id)!;
        return (
          <g key={t.id} className={`m2-tr ${t.on ? 'on' : 'off'} ${t.type}`}>
            <rect x={bx.x} y={bx.y} width={BW} height={BH} rx={6} />
            <text x={bx.x + 8} y={bx.y + 16} className="m2-t b">{t.id} {t.type === 'p' ? 'pMOS' : 'nMOS'}</text>
            <text x={bx.x + 8} y={bx.y + 32} className="m2-t">{t.input}={t.input === 'A' ? a : b} → {t.on ? 'ON' : 'OFF'}</text>
          </g>
        );
      })}
      <circle cx={180} cy={g.node} r={5} className={`m2-node ${r.out === 1 ? 'one' : r.out === 0 ? 'zero' : 'bad'}`} />
      <line x1={180} y1={g.node} x2={300} y2={g.node} className="m2-wire" />
      <text x={262} y={g.node - 8} className="m2-t b">{outTxt}</text>
    </svg>
  );
}

export function LogicLab({ mode: initial = 'nand' }: { mode?: LogicMode }) {
  const [mode, setMode] = useState<LogicMode>(initial);
  const [a, setA] = useState(1), [b, setB] = useState(0), [en, setEn] = useState(1);
  const [d, setD] = useState([0, 1, 1, 0]);
  const rows = rowsFor(mode);
  const st = useStepper(rows.length, mode, 'row');
  const A = st.i > 0 ? rows[st.i - 1][0] : a;
  const Bv = st.i > 0 ? (rows[st.i - 1][1] ?? 0) : b;
  const flip = (which: 'a' | 'b') => { st.setI(0); if (which === 'a') { setA(A ^ 1); setB(Bv); } else { setB(Bv ^ 1); setA(A); } };
  const isCmos = mode === 'not' || mode === 'nand' || mode === 'nor';
  const names = mode === 'dec' ? ['A1', 'A0'] : mode === 'mux' ? ['S1', 'S0'] : ['A', 'B'];

  let note: React.ReactNode;
  let body: React.ReactNode;
  if (isCmos) {
    note = cmosNote(mode, A, Bv);
    const r = cmos(mode, A, Bv);
    body = (
      <div className="m2-logic">
        <CmosSvg mode={mode} a={A} b={Bv} />
        <div className="m2-side">
          <p className="small"><b>Pull-up network</b> ({r.arrangement.up} pMOS): {r.pullUp ? 'conducts ✓' : 'open'}<br />
            <b>Pull-down network</b> ({r.arrangement.down} nMOS): {r.pullDown ? 'conducts ✓' : 'open'}</p>
          <table className="t" aria-label="Truth table"><thead><tr><th>A</th>{mode !== 'not' && <th>B</th>}<th>OUT</th></tr></thead>
            <tbody>{rows.map(([x, y], k) => (
              <tr key={k} className={x === A && (mode === 'not' || y === Bv) ? 'active' : ''}><td>{x}</td>{mode !== 'not' && <td>{y}</td>}<td><b>{cmos(mode, x, y ?? 0).out}</b></td></tr>
            ))}</tbody></table>
          <p className="tiny muted">A pMOS switch conducts when its gate is 0; an nMOS switch conducts when its gate is 1. Exactly one network conducts for every input, so OUT is always driven and no current flows straight from VDD to GND.</p>
        </div>
      </div>
    );
  } else if (mode === 'dec') {
    const y = decoder(A, Bv, en);
    const terms = ['EN · Ā1 · Ā0', 'EN · Ā1 · A0', 'EN · A1 · Ā0', 'EN · A1 · A0'];
    note = en ? `Input A1A0 = ${A}${Bv} (binary ${A * 2 + Bv}): only the AND gate for Y${A * 2 + Bv} sees all its inputs at 1, so exactly one output is 1. In memory chips this is how an address selects one row.`
      : 'EN = 0: every AND gate gets a 0, so no output is selected. Enable inputs let several decoders share address lines.';
    body = (
      <div className="m2-rows" role="list" aria-label="Decoder outputs">
        {y.map((v, k) => (
          <div key={k} role="listitem" className={`m2-row ${v ? 'sel' : ''}`}>
            <span className="mono">Y{k}</span><span className="mono small">= {terms[k]}</span>
            <b className="mono">{v}</b>{v ? <span className="small">◀ selected</span> : <span />}
          </div>
        ))}
      </div>
    );
  } else {
    const m = mux(d, A, Bv);
    const s = A * 2 + Bv;
    note = `Select S1S0 = ${A}${Bv} = ${s}: the internal decoder enables only AND gate ${s}, which passes D${s} = ${d[s]}. The OR gate combines the four AND outputs, so OUT = ${m.out}. Toggle D${s} and OUT follows; toggling other data inputs changes nothing.`;
    body = (
      <div className="m2-rows" role="list" aria-label="Multiplexer paths">
        {d.map((v, k) => (
          <div key={k} role="listitem" className={`m2-row ${m.sel[k] ? 'sel' : ''}`}>
            <button className={`sm ${v ? 'on' : ''}`} aria-pressed={!!v} aria-label={`Data input D${k} is ${v}, press to flip`}
              onClick={() => setD(d.map((x, j) => (j === k ? x ^ 1 : x)))}>D{k} = {v}</button>
            <span className="mono small">AND sel{k}={m.sel[k]}</span>
            <b className="mono">→ {m.terms[k]}</b>{m.sel[k] ? <span className="small">◀ path open</span> : <span />}
          </div>
        ))}
        <div className="m2-row out"><span className="mono">OR</span><span className="small">of the four AND outputs</span><b className="mono">OUT = {m.out}</b><span /></div>
      </div>
    );
  }

  return (
    <LabFrame title="Transistors to gates, decoders and multiplexers" kind="sim"
      objective="Flip the inputs and see which transistors switch on, or which decoder output and multiplexer path is selected.">
      <p className="small muted">Educational model: transistors are drawn as ideal on/off switches. Real transistors also have resistance, capacitance and a switching delay.</p>
      <LabInputs>
        <div className="seg m2-segwrap" role="group" aria-label="Circuit">{MODES.map(x => <button key={x.id} className={mode === x.id ? 'on' : ''} aria-pressed={mode === x.id} onClick={() => setMode(x.id)}>{x.label}</button>)}</div>
        <div className="m2-btns">
          <button className={A ? 'on' : ''} aria-pressed={!!A} onClick={() => flip('a')}>{names[0]} = {A}</button>
          {mode !== 'not' && <button className={Bv ? 'on' : ''} aria-pressed={!!Bv} onClick={() => flip('b')}>{names[1]} = {Bv}</button>}
          {mode === 'dec' && <button className={en ? 'on' : ''} aria-pressed={!!en} onClick={() => setEn(en ^ 1)}>EN = {en}</button>}
        </div>
      </LabInputs>
      {st.controls}
      <StepNote>{st.i === 0 ? <>Press Play to walk every input combination, or set the inputs yourself. {note}</> : note}</StepNote>
      {body}
    </LabFrame>
  );
}
