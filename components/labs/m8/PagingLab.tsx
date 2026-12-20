'use client';
import { useState } from 'react';
import { LabFrame, StepNote, Val } from '../common';
import { PhaseBar } from '../../viz/Flow';
import { useOpLab } from '../ds/useOpLab';
import { ADDRS, Access, PAGE, PgOp, ZERO_FRAME, newPaging, splitVA, tracePaging, framesInUse } from '@/lib/viz/m8-paging';

const hex = (n: number) => '0x' + n.toString(16);
const STAGES = ['mmu', 'fault', 'vma', 'fix', 'retry'];
const STAGE_NAMES = ['MMU walk', 'page fault', 'find VMA', 'fix the PTE', 'retry'];

function VaSplit({ va }: { va: number }) {
  const v = splitVA(va);
  const parts: [string, string, number][] = [['PML4', '47–39', v.pml4], ['PDPT', '38–30', v.pdpt], ['PD', '29–21', v.pd], ['PT', '20–12', v.pt], ['offset', '11–0', v.offset]];
  return (
    <div className="m8-split" role="group" aria-label={`Virtual address ${hex(va)} split into indexes`}>
      <span className="mono small m8-split-va">{hex(va)}</span>
      {parts.map(([n, bits, val]) => (
        <span key={n} className={`m8-split-part ${n === 'offset' ? 'off' : ''}`}><small>{n} (bits {bits})</small><b className="mono">{val}</b></span>
      ))}
    </div>
  );
}

export function PagingLab({ mode = 'fault' }: { mode?: 'fault' | 'cow' }) {
  const intro = mode === 'cow'
    ? 'The parent has a code page and an untouched 4-page heap. Suggested order: write heap page 0, fork, read heap page 0 in the child (no fault), write it in the child (copy), then write it in the parent (no copy needed any more).'
    : 'One process with a code page (already in memory) and a 4-page heap that mmap reserved but the kernel has not filled yet. Try: read heap page 0, write heap page 0, write heap page 1, then write the code page or read NULL.';
  const L = useOpLab(newPaging, tracePaging, intro);
  const [proc, setProc] = useState(0);
  const [ai, setAi] = useState(1);
  const [acc, setAcc] = useState<Access>('write');
  const s = L.st.s;
  const run = (op: PgOp) => L.run(op);
  const focusVa = s.focus.vpn !== undefined ? s.focus.vpn * PAGE : ADDRS[ai].va;
  const stage = s.focus.stage ? STAGES.indexOf(s.focus.stage) : -1;
  const shownPages = ADDRS.filter(a => a.va !== 0 && a.label !== 'past the heap');
  const frames = Object.entries(s.frames).filter(([f, x]) => x.refs > 0 || +f === ZERO_FRAME).map(([f, x]) => ({ f: +f, ...x }));
  return (
    <LabFrame title={mode === 'cow' ? 'fork() and copy-on-write' : 'Page faults and demand paging'} kind="sim"
      objective={mode === 'cow' ? 'Fork a process and see that page tables are copied but pages are not, until someone writes.'
        : 'Touch memory and follow what the MMU and the kernel\'s fault handler do: map a page, map the zero page, or kill the process.'}>
      <p className="small muted">Teaching model of Linux on x86-64 (4 KiB pages). The address split, error codes and fault decisions are the real ones; addresses and frame numbers are examples. No TLB, swap or huge pages.</p>
      <div className="lab-inputs" role="group" aria-label="Memory access">
        {mode === 'cow' && (
          <div className="seg sm" role="group" aria-label="Process">
            {['parent', 'child'].map((n, k) => <button key={n} className={proc === k ? 'on' : ''} aria-pressed={proc === k} onClick={() => setProc(k)} disabled={k === 1 && L.final.procs.length < 2}>{n}</button>)}
          </div>
        )}
        <select value={ai} onChange={e => setAi(+e.target.value)} aria-label="Address">
          {ADDRS.map((a, k) => <option key={k} value={k}>{a.label} ({hex(a.va)})</option>)}
        </select>
        <div className="seg sm" role="group" aria-label="Access type">
          {(['read', 'write', 'exec'] as Access[]).map(a => <button key={a} className={acc === a ? 'on' : ''} aria-pressed={acc === a} onClick={() => setAcc(a)}>{a}</button>)}
        </div>
        <button className="small primary" onClick={() => run({ kind: 'access', proc, va: ADDRS[ai].va, access: acc })}>do it</button>
        {mode === 'cow' && <button className="small" onClick={() => run({ kind: 'fork' })} disabled={L.final.procs.length > 1}>fork()</button>}
        <button className="small" onClick={() => { L.reset(); setProc(0); }}>reset</button>
      </div>
      {L.controls}
      <VaSplit va={focusVa} />
      <PhaseBar phases={STAGE_NAMES} current={stage} />
      <StepNote tone={L.st.tone}>{L.st.note}</StepNote>
      <div className="m8-cols">
        {s.procs.map((p, pk) => (
          <div key={pk} className={`m8-box ${s.focus.proc === pk ? 'on' : ''}`}>
            <h4 className="small">{p.name}&apos;s page table entries {p.segv && <span className="m8-bad">killed: SIGSEGV ({p.segv})</span>}</h4>
            <table className="m8-table" aria-label={`${p.name} page table`}>
              <thead><tr><th>virtual page</th><th>PTE</th></tr></thead>
              <tbody>{shownPages.map(a => {
                const vpn = a.va / PAGE, e = p.ptes[vpn];
                const on = s.focus.proc === pk && s.focus.vpn === vpn;
                return (
                  <tr key={vpn} className={on ? 'm8-chg' : ''}>
                    <th className="mono">{hex(a.va)}<br /><small className="muted">{a.label}</small></th>
                    <td className="mono">{e ? <>P=1 {e.writable ? 'W=1' : 'W=0'} → frame {hex(e.frame)}{e.frame === ZERO_FRAME && ' (zero page)'}</> : <span className="muted">P=0 (not present)</span>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
            <p className="tiny muted">minor faults (ru_minflt): <b className="mono">{p.minflt}</b></p>
          </div>
        ))}
        <div className="m8-box">
          <h4 className="small">Physical frames (RAM)</h4>
          <table className="m8-table" aria-label="Physical frames">
            <thead><tr><th>frame</th><th>mapped by</th><th>contents</th></tr></thead>
            <tbody>{frames.map(x => (
              <tr key={x.f} className={(L.st.hl ?? []).includes(x.f) ? 'm8-chg' : ''}>
                <th className="mono">{hex(x.f)}</th><td className="mono">{x.refs} PTE{x.refs === 1 ? '' : 's'}</td><td className="small">{x.data}</td>
              </tr>
            ))}</tbody>
          </table>
          <p className="tiny muted">frames in use (not counting the zero page): <b className="mono">{framesInUse(s)}</b></p>
        </div>
      </div>
      <div className="vals m8-vals">
        <Val label="VMAs (like /proc/self/maps)">{s.vmas.map(v => `${hex(v.start * PAGE)}-${hex((v.start + v.pages) * PAGE)} ${v.perms}`).join('  ')}</Val>
      </div>
    </LabFrame>
  );
}
