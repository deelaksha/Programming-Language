'use client';
import { useMemo, useState } from 'react';
import { LabFrame, StepNote, Val, useStepper } from '../common';
import { newHeap, traceHeap, HeapS, HeapOp, SCENARIOS, at, freeStats, usable, HEAP_SIZE, HDR, Block } from '@/lib/viz/m5-heap';

const opText = (o: HeapOp) => o.kind === 'malloc' ? `malloc(${o.n})` : o.kind === 'free' ? `free(${o.p})` : o.kind === 'realloc' ? `${o.p} = realloc(${o.p}, ${o.n})` : `strcpy(${o.p}, "${o.text}")`;

function BlockView({ b, on, scan }: { b: Block; on: boolean; scan: boolean }) {
  const bad = !!b.corrupt;
  return (
    <div className={`m5-blk ${b.free ? 'free' : 'used'} ${bad ? 'bad' : ''} ${on ? 'on' : ''} ${scan ? 'scan' : ''}`} style={{ flex: `${b.size} 1 0` }}
      role="listitem" aria-label={`${b.free ? 'free' : 'in use by ' + b.owner} block at ${at(b.off)}, ${b.size} bytes${bad ? ', free-list link corrupted' : ''}${on ? ', involved in this step' : ''}`}>
      <span className="h" title={`header at ${at(b.off)}: size ${b.size}, ${b.free ? 'free' : 'in use'}`} />
      <span className="b">
        <span className="o">{at(b.off + HDR)}</span>
        <span className="n">{b.free ? (bad ? 'FREE (link smashed)' : 'free') : b.owner}</span>
        <span className="d">{b.size} B{b.free ? '' : ` · ${usable(b.size)} usable`}</span>
        {b.data ? <span className="d">"{b.data}"</span> : b.free && <span className="d">next → {bad ? '???' : b.next == null ? 'NULL' : at(b.next)}</span>}
      </span>
    </div>
  );
}

/** First-fit free-list allocator MODEL with headers, splitting, coalescing and the classic heap bugs. */
export function HeapLab({ scenario = 'basics' }: { scenario?: string }) {
  const [sid, setSid] = useState(scenario);
  const sc = SCENARIOS.find(s => s.id === sid) ?? SCENARIOS[0];
  const [base, setBase] = useState<HeapS>(() => newHeap(sc.coalesce));
  const [op, setOp] = useState<{ op: HeapOp; n: number } | null>(null);
  const [pos, setPos] = useState(0);         // next scenario op
  const [size, setSize] = useState('40');
  const [target, setTarget] = useState('p1');
  const [text, setText] = useState('AAAAAAAA');
  const steps = useMemo(() => op ? traceHeap(base, op.op) : [{ s: base, note: `A ${HEAP_SIZE}-byte heap that is one big free block. Run the scenario one operation at a time, or type your own operations below.` }], [base, op]);
  const total = steps.length - 1;
  const { i, controls } = useStepper(total, op ? op.n : -1, 'step');
  const st = steps[Math.min(i, total)] as ReturnType<typeof traceHeap>[number];
  const final = steps[total].s;
  const run = (o: HeapOp) => { setBase(final); setOp({ op: o, n: (op?.n ?? 0) + 1 }); };
  const load = (id: string) => { const s = SCENARIOS.find(x => x.id === id)!; setSid(id); setBase(newHeap(s.coalesce)); setOp(null); setPos(0); };
  const nextScript = () => { if (pos < sc.ops.length) { run(sc.ops[pos]); setPos(pos + 1); } };
  const s = st.s;
  const fs = freeStats(s);
  const freeList = s.blocks.filter(b => b.free);
  const ptrNames = Object.keys(final.ptrs);
  return (
    <LabFrame title="Heap allocator model: headers, free list, split and coalesce" kind="sim"
      objective="Watch malloc search a free list and split a block, free put it back and merge neighbours, realloc grow in place or move, and what double free and use-after-free do to the allocator's own data.">
      <p className="m5-note">A teaching MODEL, not glibc's real layout: one address-ordered free list, first fit. Matches glibc on x86-64 in the size rounding (16-byte multiples, 32 minimum, measured), the 8-byte size header just before the returned pointer, and storing the free-list link inside freed blocks. glibc adds per-thread caches (tcache), several kinds of bins and arenas.</p>
      <div className="m5-ops">
        <label>scenario <select value={sid} onChange={e => load(e.target.value)} aria-label="scenario">{SCENARIOS.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
        <button className="sm primary" onClick={nextScript} disabled={pos >= sc.ops.length}>{pos < sc.ops.length ? `run: ${opText(sc.ops[pos])}` : 'scenario finished'}</button>
        <button className="sm" onClick={() => load(sid)}>reset</button>
      </div>
      <ol className="m5-script" aria-label="Scenario operations">{sc.ops.map((o, k) => <li key={k} className={k < pos - 1 ? 'done' : k === pos - 1 ? 'cur' : ''}>{opText(o)}</li>)}</ol>
      <div className="m5-ops">
        <fieldset><legend>your own</legend>
          <label>size <input className="m5-input m5-num" type="number" min={0} max={300} value={size} onChange={e => setSize(e.target.value)} aria-label="size in bytes" /></label>
          <button className="sm" onClick={() => run({ kind: 'malloc', n: +size || 0 })}>malloc</button>
          <label>pointer <select value={target} onChange={e => setTarget(e.target.value)} aria-label="pointer">{(ptrNames.length ? ptrNames : ['p1']).map(p => <option key={p}>{p}</option>)}</select></label>
          <button className="sm" onClick={() => run({ kind: 'free', p: target })}>free</button>
          <button className="sm" onClick={() => run({ kind: 'realloc', p: target, n: +size || 0 })}>realloc to size</button>
          <input className="m5-input" style={{ width: 110 }} value={text} maxLength={24} onChange={e => setText(e.target.value)} aria-label="text to write" />
          <button className="sm" onClick={() => run({ kind: 'write', p: target, text })}>strcpy text</button>
        </fieldset>
      </div>
      {controls}
      {op && <div className="m5-expr">{opText(op.op)}</div>}
      <StepNote tone={st.tone}>{st.note}</StepNote>
      <div className="m5-heap" role="list" aria-label="Heap blocks from low to high address">
        {s.blocks.map((b, k) => <BlockView key={b.off} b={b} on={!!st.hl?.includes(k)} scan={st.scan === k} />)}
      </div>
      <div className="m5-legend" aria-hidden>
        <span><i className="m5-sw" style={{ background: 'var(--cpu)' }} />8-byte header (size + flag)</span>
        <span><i className="m5-sw" style={{ background: 'var(--data-soft)' }} />in use (name = pointer)</span>
        <span><i className="m5-sw" style={{ background: 'repeating-linear-gradient(135deg, var(--surface-2) 0 3px, var(--surface) 3px 6px)' }} />free (striped)</span>
        <span><i className="m5-sw" style={{ background: 'var(--err-soft)' }} />corrupted</span>
      </div>
      <p className="m5-note mono">free list: {freeList.length ? freeList.map(b => at(b.off + HDR) + (b.corrupt ? ' → ???' : '')).join(' → ') + (freeList.at(-1)?.corrupt ? '' : ' → NULL') : 'empty'}</p>
      <div className="vals">
        {Object.entries(s.ptrs).map(([p, v]) => <Val key={p} label={p}>{at(v.pay)} {v.live ? <span className="m5-tag ok">live</span> : <span className="m5-tag err">dangling</span>}</Val>)}
        <Val label="free bytes (usable)">{fs.total} in {fs.count} block{fs.count === 1 ? '' : 's'}</Val>
        <Val label="largest free block">{fs.largest} usable</Val>
        <Val label="fragmentation">{Math.round(fs.frag * 100)}% <span className="small muted">(1 − largest / total)</span></Val>
        <Val label="coalescing">{s.coalesce ? 'on' : 'off'}</Val>
      </div>
    </LabFrame>
  );
}
