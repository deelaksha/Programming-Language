'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import type { Snapshot, VarView } from '@/lib/cinterp/types';

type ByteMode = 'hex' | 'bin' | 'dec' | 'ascii';
const hex = (n: number) => '0x' + n.toString(16);

const fmt1 = (x: number, mode: ByteMode) => mode === 'hex' ? x.toString(16).padStart(2, '0') : mode === 'bin' ? x.toString(2).padStart(8, '0')
  : mode === 'dec' ? String(x) : x >= 32 && x < 127 ? JSON.stringify(String.fromCharCode(x)).slice(1, -1) || ' ' : x === 0 ? '\\0' : '·';
function fmtBytes(b: number[], mode: ByteMode) { return b.map(x => fmt1(x, mode)).join(' '); }

/** Memory map grouped by region, with arrows from each pointer to the object it points into. */
export default function MemoryView({ snap, prev, changed, real = false }: { snap: Snapshot; prev?: Snapshot; changed: Set<number>; real?: boolean }) {
  const [mode, setMode] = useState<ByteMode>('hex');
  const [view, setView] = useState<'bytes' | 'list' | 'ptr'>('bytes');
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const rows = useRef(new Map<number, HTMLDivElement>());
  const [arrows, setArrows] = useState<{ d: string; key: string }[]>([]);

  const regions = memoryRegions(snap);
  const all = regions.flatMap(r => r[2]);
  const targetOf = (p: number) => all.find(v => p >= v.addr && p < v.addr + Math.max(1, v.size));

  useLayoutEffect(() => {
    const host = box.current; if (!host) return;
    const top = host.getBoundingClientRect().top;
    const out: { d: string; key: string }[] = [];
    all.filter(v => v.isPointer && v.pointsTo).forEach((v, i) => {
      const t = targetOf(v.pointsTo!); const a = rows.current.get(v.addr); const b = t && rows.current.get(t.addr);
      if (!a || !b || t === v) return;
      const y1 = a.getBoundingClientRect().top - top + a.offsetHeight / 2;
      const y2 = b.getBoundingClientRect().top - top + b.offsetHeight / 2;
      const x = 30 - (i % 4) * 6;
      out.push({ key: `${v.addr}`, d: `M 38 ${y1} C ${x - 20} ${y1}, ${x - 20} ${y2}, 36 ${y2}` });
    });
    setArrows(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, mode]);

  const hoverTarget = hover !== null ? targetOf(hover) : undefined;
  return (
    <div>
      <div className="row small" style={{ marginBottom: 6 }}>
        {real ? <span className="tag real">real addresses from gdb</span> : <span className="tag sim">illustrative addresses</span>}
        <div className="seg sm" role="group" aria-label="Memory view">
          <button className={view === 'bytes' ? 'on' : ''} aria-pressed={view === 'bytes'} onClick={() => setView('bytes')}>Byte map</button>
          <button className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} onClick={() => setView('list')}>Variables</button>
          <button className={view === 'ptr' ? 'on' : ''} aria-pressed={view === 'ptr'} onClick={() => setView('ptr')}>Pointer diagram</button>
        </div>
        <div className="seg sm" role="group" aria-label="Byte format">
          {(['hex', 'bin', 'dec', 'ascii'] as ByteMode[]).map(m => <button key={m} className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => setMode(m)}>{m}</button>)}
        </div>
        <span className="muted">Regions and the objects in them are listed lowest address first; each object's bytes run from its lowest address. x86-64 is little-endian, so a number's least significant byte comes first.</span>
      </div>
      {view === 'ptr' ? <PointerDiagram snap={snap} prev={prev} real={real} /> : view === 'bytes' ? <ByteMap regions={regions} prev={prev} mode={mode} real={real} changed={changed} /> : (
      <div className="mem" ref={box}>
        <svg className="mem-arrows" width="40" height="100%" style={{ height: '100%' }}>
          <defs><marker id="ah" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 z" fill="var(--warn)" stroke="none" /></marker></defs>
          {arrows.map(a => <path key={a.key} d={a.d} markerEnd="url(#ah)" />)}
        </svg>
        {regions.map(([id, title, vars]) => vars.length > 0 && (
          <div key={id}>
            <div className="mem-region"><span>{title}</span></div>
            {vars.map(v => (
              <div key={`${id}${v.addr}${v.name}`} ref={el => { if (el) rows.current.set(v.addr, el); }}
                className={`mem-row ${changed.has(v.addr) ? 'chg' : ''} ${hoverTarget && hoverTarget.addr === v.addr ? 'target' : ''}`}
                onMouseEnter={() => v.isPointer && setHover(v.pointsTo ?? null)} onMouseLeave={() => setHover(null)}>
                <span className="addr">{hex(v.addr)}</span>
                <span title={v.type}><b style={{ color: 'var(--accent)' }}>{v.name}</b><br /><span className="muted">{v.type} · {v.size}B{'frame' in v ? ` · ${(v as any).frame}()` : ''}</span></span>
                <span>
                  <span>{v.display}</span>
                  {v.isPointer && <span className="muted"> → {v.pointsToDesc}</span>}
                  <br /><span className="bytes">{fmtBytes(v.bytes.slice(0, 64), mode)}{v.bytes.length > 64 ? ' …' : ''}</span>
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>)}
    </div>
  );
}

/** Byte-level map: one cell per byte, grouped by region and owner. Changed bytes show old → new; click a variable to select it. */
function ByteMap({ regions, prev, mode, real, changed }: { regions: [string, string, VarView[]][]; prev?: Snapshot; mode: ByteMode; real: boolean; changed: Set<number> }) {
  const [sel, setSel] = useState<number | null>(null);
  const old = new Map<number, number>();
  if (prev) [...prev.frames.flatMap(f => f.vars), ...prev.globals].forEach(v => v.bytes.forEach((b, i) => old.set(v.addr + i, b)));
  const all = regions.flatMap(r => r[2]);
  const selected = all.find(v => v.addr === sel);
  const target = selected?.isPointer && selected.pointsTo ? all.find(v => selected.pointsTo! >= v.addr && selected.pointsTo! < v.addr + Math.max(1, v.size)) : undefined;
  const changedBytes: { v: VarView; i: number; was: number; now: number }[] = [];
  all.forEach(v => v.bytes.forEach((b, i) => { const w = old.get(v.addr + i); if (prev && w !== undefined && w !== b) changedBytes.push({ v, i, was: w, now: b }); }));
  return (
    <div className="bm">
      {regions.map(([id, title, vars]) => vars.length > 0 && (
        <section key={id} className={`bm-region r-${id}`} aria-label={title}>
          <h5>{title}</h5>
          {vars.map((v, k) => {
            const next = vars[k + 1];
            const gap = next ? next.addr - (v.addr + v.size) : 0;   // ascending: unused bytes up to the next object
            const isSel = sel === v.addr, isTarget = target?.addr === v.addr;
            return (
              <div key={`${v.addr}${v.name}`}>
                <div className={`bm-var ${isSel ? 'sel' : ''} ${isTarget ? 'target' : ''} ${changed.has(v.addr) ? 'chg' : ''}`}>
                  <button className="bm-name" onClick={() => setSel(isSel ? null : v.addr)} aria-pressed={isSel}
                    aria-label={`${v.name}: ${v.type}, ${v.size} bytes at 0x${v.addr.toString(16)}, value ${v.display}`}>
                    <b>{v.name}</b><small>{v.type} · {v.size} B</small>
                  </button>
                  <div className="bm-bytes">
                    {v.bytes.slice(0, 32).map((b, i) => {
                      const was = old.get(v.addr + i);
                      const ch = prev !== undefined && was !== undefined && was !== b;
                      return (
                        <span key={i} className={`bm-b ${ch ? 'ch' : ''} ${!v.initialized ? 'uninit' : ''} ${isTarget && v.addr + i === selected?.pointsTo ? 'pt' : ''}`}
                          title={`0x${(v.addr + i).toString(16)} · ${v.name} byte ${i} of ${v.size}\nvalue 0x${b.toString(16).padStart(2, '0')} = ${b} = ${b.toString(2).padStart(8, '0')}${ch ? `\nchanged this step: was 0x${was!.toString(16).padStart(2, '0')}` : ''}${!v.initialized ? '\nnot initialized: leftover bytes' : ''}`}>
                          {fmt1(b, mode)}
                        </span>
                      );
                    })}
                    {v.bytes.length > 32 && <span className="bm-more">+{v.bytes.length - 32} B</span>}
                  </div>
                  <span className="bm-addr mono">0x{v.addr.toString(16)}</span>
                </div>
                {id === 'stack' && gap > 0 && gap <= 64 && <div className="bm-gap">{gap} byte{gap > 1 ? 's' : ''} not used by any variable (alignment padding or space the compiler reserved)</div>}
              </div>
            );
          })}
        </section>
      ))}
      <div className="bm-detail" aria-live="polite">
        {selected ? (<>
          <b className="mono">{selected.name}</b> <span className="muted">({selected.kind}, {selected.type})</span>: {selected.size} byte{selected.size > 1 ? 's' : ''} at 0x{selected.addr.toString(16)}–0x{(selected.addr + selected.size - 1).toString(16)} (both ends inclusive), value <b className="mono">{selected.display}</b>.
          {selected.isPointer && <> It holds an address{target ? <>, which lies inside <b className="mono">{target.name}</b> (outlined).</> : selected.pointsTo ? ' that does not belong to any visible object.' : ' (NULL or not set).'}</>}
          {!selected.initialized && ' It has not been given a value yet, so its bytes are whatever was left in that memory.'}
        </>) : <span className="muted">Select a variable name to see its address range, size and what it points to.</span>}
      </div>
      {changedBytes.length > 0 && (
        <div className="bm-changes"><b>Bytes changed by this step:</b>{' '}
          {changedBytes.slice(0, 12).map(c => <span key={`${c.v.addr}-${c.i}`} className="mono">{c.v.name}[{c.i}] 0x{c.was.toString(16).padStart(2, '0')} → 0x{c.now.toString(16).padStart(2, '0')}</span>)}
          {changedBytes.length > 12 && <span className="muted">and {changedBytes.length - 12} more</span>}
        </div>
      )}
      <p className="tiny muted">{real ? 'Addresses and bytes were read from the running process by gdb.' : 'Simulation: the layout and addresses are illustrative (a real compiler chooses its own); the byte values are exact for the types shown.'}</p>
    </div>
  );
}

/**
 * Boxes for every object, grouped by where it lives, with an arrow from each pointer to the object its address
 * falls inside. NULL pointers and addresses that match no visible object are labelled, never guessed.
 */
function PointerDiagram({ snap, prev, real }: { snap: Snapshot; prev?: Snapshot; real: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const boxes = useRef(new Map<number, HTMLDivElement>());
  const [paths, setPaths] = useState<{ d: string; key: string; cls: string }[]>([]);
  const cols: [string, string, VarView[]][] = [
    ['Stack', 'locals and parameters, lowest address first', snap.frames.flatMap(f => f.vars).sort((a, b) => a.addr - b.addr)],
    ['Static storage', 'globals, statics, string literals', snap.globals.filter(g => ['data', 'bss', 'rodata', 'text', 'lib', 'other'].includes(g.region))],
    ['Heap', 'malloc / calloc / realloc', snap.globals.filter(g => g.region === 'heap')],
  ];
  const all = cols.flatMap(c => c[2]);
  const owner = (p: number) => all.find(v => p >= v.addr && p < v.addr + Math.max(1, v.size));
  const oldVal = new Map<string, string>();
  if (prev) [...prev.frames.flatMap(f => f.vars), ...prev.globals].forEach(v => oldVal.set(`${v.name}@${v.addr}`, v.display));
  useLayoutEffect(() => {
    const h = host.current; if (!h) return;
    const r0 = h.getBoundingClientRect();
    const out: { d: string; key: string; cls: string }[] = [];
    all.filter(v => v.isPointer && v.pointsTo).forEach(v => {
      const t = owner(v.pointsTo!); const a = boxes.current.get(v.addr); const b = t && boxes.current.get(t.addr);
      if (!a || !b || t === v) return;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const x1 = ra.right - r0.left, y1 = ra.top - r0.top + ra.height / 2;
      const sameCol = Math.abs(ra.left - rb.left) < 4;
      const x2 = (sameCol ? rb.right : rb.left) - r0.left, y2 = rb.top - r0.top + rb.height / 2;
      const bend = sameCol ? 28 : Math.max(30, (x2 - x1) / 2);
      out.push({ key: `${v.addr}`, cls: 'ok', d: sameCol ? `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 + bend} ${y2}, ${x2 + 2} ${y2}` : `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2 - 2} ${y2}` });
    });
    setPaths(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap]);
  const ptrNote = (v: VarView) => {
    if (!v.isPointer) return null;
    if (!v.initialized) return <span className="pd-flag err">uninitialized: holds a garbage address — dereferencing it is undefined behavior</span>;
    if (!v.pointsTo) return <span className="pd-flag">NULL — points to nothing; dereferencing it is undefined behavior (on Linux it normally crashes with SIGSEGV)</span>;
    const t = owner(v.pointsTo);
    if (!t) return <span className="pd-flag err">0x{v.pointsTo.toString(16)} is not inside any object visible here (freed, out of bounds, or outside the traced program)</span>;
    const off = v.pointsTo - t.addr;
    return <span className="pd-flag ok">→ {t.name}{off ? ` + ${off} bytes` : ''}</span>;
  };
  return (
    <div className="pd" ref={host}>
      <svg className="pd-arrows" aria-hidden><defs><marker id="pd-ah" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" /></marker></defs>
        {paths.map(p => <path key={p.key} d={p.d} className={p.cls} markerEnd="url(#pd-ah)" />)}</svg>
      {cols.map(([title, sub, vars]) => (
        <section key={title} className="pd-col" aria-label={title}>
          <h5>{title}<small>{sub}</small></h5>
          {vars.length === 0 && <p className="tiny muted">none</p>}
          {vars.map(v => {
            const was = oldVal.get(`${v.name}@${v.addr}`);
            const changed = prev && was !== undefined && was !== v.display;
            return (
              <div key={`${v.name}${v.addr}`} ref={el => { if (el) boxes.current.set(v.addr, el); }} className={`pd-box ${v.isPointer ? 'ptr' : ''} ${changed ? 'chg' : ''}`}>
                <div className="pd-h"><b>{v.name}</b><small>{v.type}</small></div>
                <div className="pd-v mono">{v.initialized ? v.display : '?'}</div>
                {changed && <div className="pd-was mono">was {was}</div>}
                <div className="pd-a mono">0x{v.addr.toString(16)}</div>
                {ptrNote(v)}
              </div>
            );
          })}
        </section>
      ))}
      <p className="tiny muted pd-foot">{real ? 'Addresses read from the process by gdb.' : 'Simulation: addresses are illustrative; which object a pointer refers to is exact.'} Arrows follow the address stored in each pointer.</p>
    </div>
  );
}

const REGION_TITLES: Record<string, string> = {
  stack: 'Stack — grows toward lower addresses; the newest frame is lowest',
  heap: 'Heap — malloc/calloc/realloc memory',
  bss: '.bss — zero-initialized static storage',
  data: '.data — initialized static storage',
  rodata: '.rodata — read-only (string literals)',
  other: 'Other mappings (shared libraries, mmap)',
};

/**
 * Objects grouped by region. Inside a region objects are sorted by address, lowest first, and the regions
 * themselves are ordered by their lowest object, so the whole map reads in one direction.
 */
export function memoryRegions(snap: Snapshot): [string, string, (VarView & { frame?: string })[]][] {
  const stack = snap.frames.flatMap(f => f.vars.map(v => ({ ...v, frame: f.func })));
  const groups: [string, (VarView & { frame?: string })[]][] = [
    ['stack', stack],
    ['heap', snap.globals.filter(g => g.region === 'heap')],
    ['bss', snap.globals.filter(g => g.region === 'bss')],
    ['data', snap.globals.filter(g => g.region === 'data')],
    ['rodata', snap.globals.filter(g => g.region === 'rodata')],
    ['other', snap.globals.filter(g => ['lib', 'other', 'text'].includes(g.region))],
  ];
  return groups.filter(([, vs]) => vs.length)
    .map(([id, vs]) => [id, REGION_TITLES[id], vs.slice().sort((a, b) => a.addr - b.addr)] as [string, string, (VarView & { frame?: string })[]])
    .sort((a, b) => a[2][0].addr - b[2][0].addr);
}
