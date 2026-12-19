'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import type { Snapshot, VarView } from '@/lib/cinterp/types';

type ByteMode = 'hex' | 'bin' | 'dec';
const hex = (n: number) => '0x' + n.toString(16);

function fmtBytes(b: number[], mode: ByteMode) {
  return b.map(x => mode === 'hex' ? x.toString(16).padStart(2, '0') : mode === 'bin' ? x.toString(2).padStart(8, '0') : String(x)).join(' ');
}

/** Memory map grouped by region, with arrows from each pointer to the object it points into. */
export default function MemoryView({ snap, changed, real = false }: { snap: Snapshot; changed: Set<number>; real?: boolean }) {
  const [mode, setMode] = useState<ByteMode>('hex');
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const rows = useRef(new Map<number, HTMLDivElement>());
  const [arrows, setArrows] = useState<{ d: string; key: string }[]>([]);

  const stack: (VarView & { frame: string })[] = [];
  [...snap.frames].reverse().forEach(f => f.vars.slice().sort((a, b) => b.addr - a.addr).forEach(v => stack.push({ ...v, frame: f.func })));
  const regions: [string, string, VarView[]][] = [
    ['stack', 'Stack — grows toward lower addresses', stack],
    ['heap', 'Heap — malloc/calloc/realloc memory', snap.globals.filter(g => g.region === 'heap')],
    ['bss', '.bss — zero-initialized static storage', snap.globals.filter(g => g.region === 'bss')],
    ['data', '.data — initialized static storage', snap.globals.filter(g => g.region === 'data')],
    ['rodata', '.rodata — read-only (string literals)', snap.globals.filter(g => g.region === 'rodata')],
    ['other', 'Other mappings (shared libraries, mmap)', snap.globals.filter(g => ['lib', 'other', 'text'].includes(g.region))],
  ];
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
        <span className="muted">bytes:</span>
        {(['hex', 'bin', 'dec'] as ByteMode[]).map(m => <button key={m} className={`small ${mode === m ? 'on' : ''}`} onClick={() => setMode(m)}>{m}</button>)}
        <span className="muted">Raw bytes are in memory order (lowest address first, little-endian).</span>
      </div>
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
      </div>
    </div>
  );
}
