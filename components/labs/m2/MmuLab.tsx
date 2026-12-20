'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, useStepper, Val } from '../common';
import { walk, parseVA, splitVA, fmtVA, fmtPA, MAPPINGS, LEVELS, EXAMPLES, CR3_FRAME, Access, Mode } from '@/lib/viz/m2mmu';

const FIELD = [
  { name: 'PML4', bits: '47–39', cls: 'l0' }, { name: 'PDPT', bits: '38–30', cls: 'l1' }, { name: 'PD', bits: '29–21', cls: 'l2' },
  { name: 'PT', bits: '20–12', cls: 'l3' }, { name: 'offset', bits: '11–0', cls: 'off' },
];

export function MmuLab() {
  const [va, setVa] = useState(EXAMPLES[0].va);
  const [access, setAccess] = useState<Access>('read');
  const [mode, setMode] = useState<Mode>('user');
  const [warm, setWarm] = useState(false);
  const res = useMemo(() => walk(va, access, mode, warm), [va, access, mode, warm]);
  const st = useStepper(res.steps.length, `${va}-${access}-${mode}-${warm}`, 'step');
  const cur = st.i > 0 ? res.steps[st.i - 1] : null;
  const parsed = parseVA(va);
  const sp = parsed ? splitVA(parsed.va48) : null;
  const shown = res.steps.slice(0, st.i);
  const levelState = (l: number) => {
    const s = shown.find(x => x.level === l);
    if (!s) return '';
    return s.kind === 'fault' ? 'bad' : cur === s ? 'cur' : 'ok';
  };
  const done = st.i >= res.steps.length;
  const fieldVal = (k: number) => (!sp ? '?' : k < 4 ? String(sp.idx[k]) : '0x' + sp.offset.toString(16));
  const fieldBin = (k: number) => (!sp ? '' : k < 4 ? sp.idx[k].toString(2).padStart(9, '0') : sp.offset.toString(2).padStart(12, '0'));
  return (
    <LabFrame title="MMU: x86-64 page walk and TLB" kind="sim"
      objective="Translate a virtual address to a physical one: split it into four table indexes and an offset, walk the page tables (or hit in the TLB), and check the permissions.">
      <p className="small muted">Educational model. The bit split, the 4-level walk and the P, R/W, U/S and NX permission bits are real x86-64; the mappings, CR3 and all physical addresses are example values. No huge pages or 5-level paging.</p>
      <LabInputs>
        <input className="mono m2-in" aria-label="Virtual address in hex" value={va} onChange={e => setVa(e.target.value)} />
        <div className="seg sm m2-segwrap" role="group" aria-label="Access type">{(['read', 'write', 'exec'] as Access[]).map(x => <button key={x} className={access === x ? 'on' : ''} aria-pressed={access === x} onClick={() => setAccess(x)}>{x}</button>)}</div>
        <div className="seg sm m2-segwrap" role="group" aria-label="CPU mode">{(['user', 'kernel'] as Mode[]).map(x => <button key={x} className={mode === x ? 'on' : ''} aria-pressed={mode === x} onClick={() => setMode(x)}>{x} mode</button>)}</div>
        <div className="seg sm m2-segwrap" role="group" aria-label="TLB state">{[false, true].map(x => <button key={String(x)} className={warm === x ? 'on' : ''} aria-pressed={warm === x} onClick={() => setWarm(x)}>{x ? 'TLB warm' : 'TLB cold'}</button>)}</div>
      </LabInputs>
      <div className="m2-btns" role="group" aria-label="Examples">
        {EXAMPLES.map(e => <button key={e.label} className="sm" onClick={() => { setVa(e.va); setAccess(e.access); setMode(e.mode); }}>{e.label}</button>)}
      </div>
      {st.controls}
      <StepNote tone={cur?.kind === 'fault' ? 'err' : done && res.pa !== undefined ? 'ok' : undefined}>
        {cur ? <><b>{cur.title}.</b> {cur.note}</> : `Start: the CPU needs the physical address for a ${mode}-mode ${access} of ${parsed ? fmtVA(parsed.va48) : va}. Press Next.`}
      </StepNote>
      <div className="m2-vafields" aria-label="Virtual address fields">
        {FIELD.map((f, k) => (
          <div key={f.name} className={`m2-vaf ${f.cls} ${st.i >= 1 ? 'shown' : ''}`}>
            <small>{f.name} · bits {f.bits}</small>
            <span className="mono m2-binw">{st.i >= 1 ? fieldBin(k) : '·'.repeat(k < 4 ? 9 : 12)}</span>
            <b className="mono">{st.i >= 1 ? fieldVal(k) : '?'}</b>
          </div>
        ))}
      </div>
      <div className="m2-walk" role="list" aria-label="Page walk">
        <div role="listitem" className={`m2-lvl ${st.i >= 2 ? 'ok' : ''}`}><small>{warm ? 'TLB' : 'CR3'}</small><b className="mono">{warm ? 'lookup' : fmtPA(CR3_FRAME * 4096)}</b></div>
        {LEVELS.map((name, l) => {
          const s = shown.find(x => x.level === l);
          return (
            <div role="listitem" key={name} className={`m2-lvl ${levelState(l)}`}>
              <small>{name}[{sp ? sp.idx[l] : '?'}]</small>
              <b className="mono">{s?.entry ? (s.entry.present ? `→ ${fmtPA(s.entry.frame * 4096)}` : 'P = 0') : warm ? 'skipped' : '…'}</b>
              {s?.entry?.present && <span className="tiny mono">RW={+s.entry.flags.rw} US={+s.entry.flags.us} NX={+s.entry.flags.nx}</span>}
              {s?.entryAddr !== undefined && <span className="tiny muted mono">@ {fmtPA(s.entryAddr)}</span>}
            </div>
          );
        })}
        <div role="listitem" className={`m2-lvl ${done ? (res.pa !== undefined ? 'ok' : 'bad') : ''}`}>
          <small>result</small><b className="mono">{done ? (res.pa !== undefined ? fmtPA(res.pa) : res.fault) : '?'}</b>
        </div>
      </div>
      <div className="vals">
        <Val label="memory reads for translation">{warm && res.pa !== undefined ? 0 : shown.filter(s => s.level !== undefined).length}</Val>
        <Val label="outcome">{done ? (res.pa !== undefined ? 'translated' : res.fault ?? '') : '…'}</Val>
      </div>
      <details className="small">
        <summary>Example mappings in this model</summary>
        <table className="t" aria-label="Example mappings"><thead><tr><th>region</th><th>virtual page</th><th>frame</th><th>R/W</th><th>U/S</th><th>NX</th></tr></thead>
          <tbody>{MAPPINGS.map(m => <tr key={m.name}><td>{m.name}</td><td className="mono">{fmtVA(m.vpage * 4096)}</td><td className="mono">0x{m.frame.toString(16)}</td><td>{+m.flags.rw}</td><td>{+m.flags.us}</td><td>{+m.flags.nx}</td></tr>)}</tbody></table>
      </details>
    </LabFrame>
  );
}
