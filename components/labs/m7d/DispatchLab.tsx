'use client';
import { useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val } from '../common';
import { useOpLab } from '../ds/useOpLab';
import { newDisp, traceDispatch, TABLE, TABLE_BASE, DispOp } from '@/lib/viz/m7d-dispatch';

const hx = (n: number) => '0x' + n.toString(16);
const clamp = (v: string) => Math.max(-1000, Math.min(1000, Math.trunc(Number(v)) || 0));

export function DispatchLab() {
  const L = useOpLab(newDisp, traceDispatch,
    'table[] holds 5 function pointers: four handlers and one NULL (reserved opcode). Pick an opcode and two operands, then press dispatch. Try opcode 4 (NULL), 9 (out of range) and 3 with b = 0.');
  const [op, setOp] = useState('1'), [a, setA] = useState('7'), [b, setB] = useState('5');
  const s = L.st.s;
  const hl = L.st.hl ?? [];
  return (
    <LabFrame title="Dispatch table: calling through function pointers" kind="sim"
      objective="Follow one indirect call: bounds check, read the function pointer from table[opcode], NULL check, jump to the handler, return.">
      <p className="small muted">Model. Addresses are examples: a real position-independent executable is loaded at a random base, so its function addresses change on every run.</p>
      <pre className="m7-decl mono">{`typedef int (*op_fn)(int a, int b, int *out);
static op_fn table[5] = { op_add, op_sub, op_mul, op_div, NULL };`}</pre>
      <LabInputs>
        <label className="small">opcode <input className="mono" style={{ width: 60 }} value={op} onChange={e => setOp(e.target.value)} aria-label="opcode" /></label>
        <label className="small">a <input className="mono" style={{ width: 70 }} value={a} onChange={e => setA(e.target.value)} aria-label="operand a" /></label>
        <label className="small">b <input className="mono" style={{ width: 70 }} value={b} onChange={e => setB(e.target.value)} aria-label="operand b" /></label>
        <button className="small primary" onClick={() => L.run({ opcode: Math.trunc(Number(op)), a: clamp(a), b: clamp(b) } as DispOp)} disabled={!/^-?\d+$/.test(op.trim())}>dispatch</button>
        <button className="small" onClick={() => L.reset()}>reset</button>
      </LabInputs>
      {L.controls}
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <div className="m7-two">
        <div className="m7-scroll"><table className="m7-table" aria-label="Function pointer table">
          <thead><tr><th>index</th><th>address of entry</th><th>contents (8 bytes)</th><th>points to</th></tr></thead>
          <tbody>{TABLE.map((e, k) => (
            <tr key={k} className={hl.includes(k) ? 'm7-row-cur' : ''}>
              <td className="mono">[{k}]</td><td className="mono">{hx(TABLE_BASE + k * 8)}</td>
              <td className="mono">{e.addr === null ? '0x0' : hx(e.addr)}</td>
              <td className="mono">{e.name ?? <span className="m7-bad">NULL</span>}{hl.includes(k) && ' ◀'}</td>
            </tr>
          ))}</tbody>
        </table></div>
        <div className="m7-stack" aria-label="Call stack, innermost on top">
          <div className="small muted">call stack</div>
          {[...s.stack].reverse().map((f, k) => <div key={f + k} className={`m7-frame ${k === 0 ? 'm7-frame-top' : ''}`}>{f}()</div>)}
        </div>
      </div>
      <div className="vals">
        <Val label="rax (pointer / return)">{s.rax}</Val>
        <Val label="results">{s.log.length ? s.log.slice(-3).join(' | ') : '—'}</Val>
      </div>
    </LabFrame>
  );
}
