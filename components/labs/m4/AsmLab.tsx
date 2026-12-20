'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper } from '../common';
import * as D from '@/lib/viz/m4data';
import {
  ABI_PRESETS, ArgType, CALLEE_SAVED, CALLER_SAVED, C_TYPE, INT_REGS64, OPT_ASM, OPT_LEVELS, OPT_NOTES, OPT_TEXT_BYTES, OPT_TIMES, OptLevel, RetType, SSE_REGS,
  START_RSP, classify, countInsns, functionLines, runSumTo,
} from '@/lib/viz/m4asm';
import { Listing, RealOut, Seg, hx } from './kit';

export function AsmLab({ view = 'abi' }: { view?: 'abi' | 'opt' }) {
  const [v, setV] = useState<'abi' | 'opt'>(view);
  return (
    <LabFrame title={v === 'abi' ? 'System V AMD64 calling convention' : 'Optimization levels: the same C, different machine code'} kind={v === 'abi' ? 'sim' : 'real'}
      objective={v === 'abi' ? 'Choose a function signature and see which register or stack slot each argument travels in, and where the result comes back.'
        : 'Compare the assembly gcc emits at -O0, -O1, -O2, -O3 and -Os, then run the loops and count instructions and memory accesses.'}>
      <Seg label="View" value={v} onChange={setV} options={[['abi', 'calling convention'], ['opt', 'optimization levels']]} />
      {v === 'abi' ? <AbiView /> : <OptView />}
    </LabFrame>
  );
}

/* ---------------- ABI ---------------- */
const TYPES: ArgType[] = ['int', 'long', 'char', 'ptr', 'double'];
const NAMES = 'abcdefghijkl'.split('');
function AbiView() {
  const [types, setTypes] = useState<ArgType[]>(ABI_PRESETS[0].types);
  const [ret, setRet] = useState<RetType>('long');
  const plan = useMemo(() => classify(types, ret), [types, ret]);
  const key = JSON.stringify([types, ret]);
  const total = types.length + 2;   // each argument, then call, then return
  const { i, controls } = useStepper(total, key, 'step');
  const placed = plan.args.slice(0, Math.min(i, types.length));
  const cur = i >= 1 && i <= types.length ? plan.args[i - 1] : null;
  const preset = ABI_PRESETS.find(p => JSON.stringify(p.types) === JSON.stringify(types) && p.ret === ret);
  const sig = `${ret === 'ptr' ? 'char *' : ret} f(${types.map((t, k) => `${C_TYPE[t]} ${NAMES[k]}`).join(', ') || 'void'})`;
  const regHolder = (r: string) => placed.find(a => a.reg === r);
  const stackArgs = plan.args.filter(a => a.stackSlot !== undefined);
  const called = i > types.length;

  let note: string;
  if (i === 0) note = `Start: the caller is about to call ${sig.split('(')[0].split(' ').pop()}. The ABI fixes where each argument goes, so separately compiled code (and libraries) agree. Press Next to place the arguments left to right.`;
  else if (cur) note = cur.reg
    ? `${NAMES[cur.i]} (${C_TYPE[cur.type]}) is class ${cur.cls}: it takes the next free ${cur.cls === 'SSE' ? 'vector register' : 'integer register'}, ${cur.reg}${cur.regView !== cur.reg ? ` (the value is in the low part, ${cur.regView})` : ''}.`
    : `${NAMES[cur.i]} (${C_TYPE[cur.type]}): no ${cur.cls === 'SSE' ? 'xmm' : 'integer'} register is left, so it goes on the stack, slot ${cur.stackSlot} (8 bytes even for an int). The caller pushes stack arguments right to left, so the first one ends up at the lowest address, ${cur.callerAt} at the call.`;
  else if (i === types.length + 1) note = `call pushes the return address (8 bytes). Before it, rsp was a multiple of 16${plan.padding ? ' (the caller added 8 bytes of padding because there is an odd number of stack slots)' : ''}. The callee runs push rbp; mov rbp, rsp, so stack arguments are now at 16[rbp], 24[rbp], …`;
  else note = `Return: the result is left in ${plan.ret}. After the call the caller removes its stack arguments (add rsp, ${8 * plan.stackSlots + plan.padding}). ${plan.note}`;

  return (<>
    <p className="small muted">The rules are those of the System V AMD64 psABI used by Linux, BSD and macOS on x86-64 (Windows x64 uses a different convention). Only scalar types are modelled (no structs, no varargs). The two presets show the real gcc 13.3.0 -O0 code below.</p>
    <LabInputs>
      {ABI_PRESETS.map(p => <button key={p.id} className={`small ${preset?.id === p.id ? 'm4-on' : ''}`} onClick={() => { setTypes(p.types); setRet(p.ret); }}>{p.label}</button>)}
      <label className="small">return <select value={ret} onChange={e => setRet(e.target.value as RetType)} aria-label="Return type">{(['void', 'int', 'long', 'ptr', 'double'] as RetType[]).map(t => <option key={t} value={t}>{t === 'ptr' ? 'char *' : t}</option>)}</select></label>
      <button className="small" onClick={() => setTypes(t => t.length < 10 ? [...t, 'int'] : t)} disabled={types.length >= 10}>+ argument</button>
      <button className="small" onClick={() => setTypes(t => t.slice(0, -1))} disabled={!types.length}>− argument</button>
    </LabInputs>
    <div className="m4-args" role="group" aria-label="Argument types">
      {types.map((t, k) => (
        <label key={k} className={`m4-arg ${cur?.i === k ? 'm4-hot' : ''}`}><span className="mono">{NAMES[k]}</span>
          <select value={t} onChange={e => setTypes(ts => ts.map((x, j) => (j === k ? (e.target.value as ArgType) : x)))} aria-label={`type of argument ${NAMES[k]}`}>
            {TYPES.map(x => <option key={x} value={x}>{C_TYPE[x]}</option>)}</select></label>))}
    </div>
    <p className="mono small m4-sig">{sig}</p>
    {controls}
    <StepNote tone={i === total ? 'ok' : undefined}>{note}</StepNote>
    <div className="m4-grid2">
      <div className="m4-col">
        <div className="m4-h"><span className="small"><b>Integer registers</b> (class INTEGER: int, long, char, pointers)</span></div>
        <div className="m4-regs">{INT_REGS64.map(r => { const a = regHolder(r); return (
          <div key={r} className={`m4-reg-cell ${a ? 'm4-full' : ''} ${cur?.reg === r ? 'm4-hot' : ''}`}><b className="mono">{r}</b><span className="mono">{a ? `${NAMES[a.i]} (${a.regView})` : '·'}</span></div>); })}
          <div className={`m4-reg-cell m4-ret ${i === total && ['rax', 'eax', 'al'].includes(plan.ret) ? 'm4-hot m4-full' : ''}`}><b className="mono">rax</b><span className="small">{['rax', 'eax', 'al'].includes(plan.ret) ? `return value (${plan.ret})` : 'scratch'}</span></div>
        </div>
        <div className="m4-h"><span className="small"><b>Vector registers</b> (class SSE: double, float)</span></div>
        <div className="m4-regs">{SSE_REGS.map(r => { const a = regHolder(r); return (
          <div key={r} className={`m4-reg-cell ${a ? 'm4-full' : ''} ${cur?.reg === r ? 'm4-hot' : ''} ${i === total && r === 'xmm0' && plan.ret === 'xmm0' ? 'm4-hot m4-full' : ''}`}><b className="mono">{r}</b><span className="mono">{a ? NAMES[a.i] : r === 'xmm0' && plan.ret === 'xmm0' && i === total ? 'return value' : '·'}</span></div>); })}</div>
      </div>
      <div className="m4-col">
        <div className="m4-h"><span className="small"><b>Stack</b> at the start of the callee (higher addresses at the top)</span></div>
        <div className="m4-stackcol" aria-label="Stack slots">
          {[...stackArgs].reverse().map(a => {
            const shown = placed.includes(a);
            return <div key={a.i} className={`m4-slot ${shown ? 'm4-full' : 'm4-empty'} ${cur === a ? 'm4-hot' : ''}`}><span className="mono">{shown ? `${NAMES[a.i]} (${C_TYPE[a.type]})` : '(not yet)'}</span><span className="mono tiny">{a.calleeAt}</span></div>;
          })}
          {plan.padding > 0 && <div className="m4-slot m4-pad"><span className="small">padding (alignment)</span><span className="mono tiny">—</span></div>}
          <div className={`m4-slot ${called ? 'm4-full' : 'm4-empty'}`}><span className="small">return address (pushed by call)</span><span className="mono tiny">8[rbp]</span></div>
          <div className={`m4-slot ${called ? 'm4-full' : 'm4-empty'}`}><span className="small">saved rbp (push rbp)</span><span className="mono tiny">0[rbp] ← rbp</span></div>
          <div className="m4-slot m4-zone"><span className="small">locals / red zone: 128 bytes below rsp a leaf function may use without moving rsp</span><span className="mono tiny">−…[rbp]</span></div>
        </div>
        {!stackArgs.length && <p className="tiny muted">No stack arguments: everything fits in registers.</p>}
      </div>
    </div>
    <ul className="small m4-kv">
      <li><b>caller-saved</b> <span className="mono">{CALLER_SAVED.join(' ')}</span>: a call may destroy them; the caller saves what it still needs.</li>
      <li><b>callee-saved</b> <span className="mono">{CALLEE_SAVED.join(' ')}</span>: a function that uses them must restore them before ret.</li>
      <li><b>variadic calls</b> (printf): al holds the number of vector registers used — that is why gcc emits <code>mov eax, 0</code> before <code>call printf</code>.</li>
    </ul>
    <RealOut title="Real: abi.c" text={D.ABI_SRC} />
    <RealOut title="Real: gcc -std=c17 -O0 -fno-asynchronous-unwind-tables -fcf-protection=none -fno-stack-protector -masm=intel -S abi.c (gcc 13.3.0)" text={D.ABI_ASM} open={!!preset} />
  </>);
}

/* ---------------- optimization ---------------- */
type RunLevel = Exclude<OptLevel, 'O3'>;
function OptView() {
  const [lvl, setLvl] = useState<OptLevel>('O0');
  const [nS, setNS] = useState('5');
  const n = Math.max(0, Math.min(1000, Math.trunc(Number(nS)) || 0));
  const runLvl: RunLevel = lvl === 'O3' ? 'O2' : lvl;
  const runs = useMemo(() => Object.fromEntries((['O0', 'O1', 'O2', 'Os'] as RunLevel[]).map(l => [l, runSumTo(l, n, 1500)])) as Record<RunLevel, ReturnType<typeof runSumTo>>, [n]);
  const run = runs[runLvl];
  const { i, controls } = useStepper(run.steps.length, `${runLvl}-${n}`, 'instruction');
  const st = i === 0 ? null : run.steps[i - 1];
  const lines = functionLines(OPT_ASM[runLvl], 'sum_to');
  const all = functionLines(OPT_ASM[lvl], 'sum_to');
  const sq = functionLines(OPT_ASM[lvl], 'square_plus');
  const R = st?.regs;
  return (<>
    <p className="small muted">Real listings: <code>gcc -std=c17 -&lt;level&gt; -fno-asynchronous-unwind-tables -fcf-protection=none -masm=intel -S opt.c</code>, gcc 13.3.0, x86-64. The step-by-step run is an interpreter for exactly these instructions (stack addresses are example values).</p>
    <Seg label="Optimization level" value={lvl} onChange={setLvl} options={OPT_LEVELS.map(l => [l, `-${l}`] as [OptLevel, string])} />
    <p className="small">{OPT_NOTES[lvl]}</p>
    <div className="m4-grid2">
      <div className="m4-col"><div className="m4-h"><span className="small"><b>opt.c</b></span></div><Listing label="opt.c" text={D.OPT_SRC} numbered /></div>
      <div className="m4-col"><div className="m4-h"><span className="small"><b>-{lvl}</b>: sum_to {countInsns(all)} instructions, square_plus {countInsns(sq)}</span></div><Listing label={`assembly at -${lvl}`} lines={[...all, ...sq]} maxH={340} /></div>
    </div>
    <div className="m4-scroll">
      <table className="m4-table" aria-label="Comparison of optimization levels">
        <thead><tr><th>level</th><th>sum_to insns (static)</th><th>.text bytes</th><th>executed for n = {n}</th><th>memory accesses</th><th>bench time (2 runs)</th></tr></thead>
        <tbody>{OPT_LEVELS.map(l => { const r = l === 'O3' ? null : runs[l as RunLevel]; return (
          <tr key={l} className={l === lvl ? 'm4-hot' : ''}><td className="mono">-{l}</td><td className="mono">{countInsns(functionLines(OPT_ASM[l], 'sum_to'))}</td>
            <td className="mono">{OPT_TEXT_BYTES[l]}{l === 'O3' ? ' + 32 rodata' : ''}</td>
            <td className="mono">{r ? r.insns : 'not modelled (SIMD)'}</td><td className="mono">{r ? `${r.memReads} R / ${r.memWrites} W` : '—'}</td>
            <td className="mono">{OPT_TIMES[l][0].toFixed(2)} / {OPT_TIMES[l][1].toFixed(2)} s</td></tr>); })}</tbody>
      </table>
    </div>
    <p className="tiny muted">Bench: sum_to(60000) called 20 000 times, measured on an Intel Xeon E5-2696 v4. Timings vary between runs and CPUs: here -O2 was slower than -O1, a reminder to measure rather than assume. Memory accesses count stack reads/writes including push, pop and ret.</p>
    <div className="m4-h"><span className="small"><b>Run sum_to step by step</b>{lvl === 'O3' && ' (the -O3 vector code is not interpreted; showing -O2)'}</span></div>
    <LabInputs>
      <label className="small">n = <input className="m4-in mono" type="number" min={0} max={1000} value={nS} onChange={e => setNS(e.target.value)} aria-label="n (0 to 1000)" style={{ width: 80 }} /></label>
      <span className="small muted">0–1000 (larger n would overflow int: undefined behaviour in C)</span>
    </LabInputs>
    {controls}
    <StepNote tone={i === run.steps.length ? 'ok' : undefined}>{st
      ? <>Executed <code>{st.text}</code>{st.jumped ? ' — jump taken' : ''}{st.mem ? `; ${st.mem}` : ''}. {i === run.steps.length ? `Done: eax = ${run.result} = n(n+1)/2 after ${run.insns} instructions${run.truncated ? ` (only the first ${run.steps.length} are shown step by step)` : ''}.` : ''}</>
      : `Start: n = ${n} arrives in edi (first integer argument). rsp = ${hx(START_RSP)} (example) points at the return address.`}</StepNote>
    <div className="m4-grid2">
      <Listing label={`sum_to at -${runLvl}, current instruction marked`} lines={lines} cur={st ? st.line : null} maxH={320} />
      <div className="m4-col">
        <div className="m4-regs">{(['rax', 'rdi', 'rdx', 'rcx', 'rbp', 'rsp'] as const).map(r => (
          <div key={r} className={`m4-reg-cell m4-full ${st?.changed.includes(r) ? 'm4-hot' : ''}`}><b className="mono">{r}</b><span className="mono">{R ? (r === 'rbp' || r === 'rsp' ? hx(R[r]) : (R[r] | 0)) : r === 'rdi' ? n : '·'}</span></div>))}</div>
        <p className="small mono">flags: {st ? (['ZF', 'SF', 'OF', 'CF'] as const).map(f => `${f}=${st.flags[f] ? 1 : 0}`).join(' ') : '—'}</p>
        <p className="small">executed so far: <b>{i}</b> instructions</p>
      </div>
    </div>
  </>);
}
