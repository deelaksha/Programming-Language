'use client';
import type { HeapBlock, Snapshot, VarView } from '@/lib/cinterp/types';
import { decodeChunk } from '@/lib/real/adapt';

const hex = (n: number) => '0x' + n.toString(16);
function human(n: number) {
  const u = ['B', 'KiB', 'MiB', 'GiB', 'TiB']; let i = 0; let v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v >= 10 || i === 0 ? Math.round(v) : v.toFixed(1)} ${u[i]}`;
}
type Map1 = { start: number; end: number; perms: string; path: string };

function describe(m: Map1, exe: string): { name: string; kind: string; why: string } {
  const p = m.path; const x = m.perms.includes('x'), w = m.perms.includes('w');
  if (p === '[stack]') return { name: 'stack', kind: 'stack', why: 'local variables, parameters and return addresses; grows toward lower addresses' };
  if (p === '[heap]') return { name: 'heap', kind: 'heap', why: 'malloc/calloc/realloc blocks; grows upward with brk()' };
  if (p === '[vdso]' || p === '[vvar]' || p === '[vsyscall]') return { name: p, kind: 'kernel', why: 'kernel-provided page for fast system calls such as clock_gettime' };
  if (p === exe) return { name: `${p.split('/').pop()} ${x ? '(.text: machine code)' : w ? '(.data/.bss: globals)' : '(read-only: .rodata, headers)'}`, kind: 'prog', why: 'your program file mapped into memory' };
  if (p.startsWith('/')) return { name: `${p.split('/').pop()}${x ? ' (code)' : w ? ' (data)' : ' (read-only)'}`, kind: 'lib', why: 'shared library or loader mapped from a file' };
  return { name: 'anonymous mapping', kind: 'anon', why: w ? 'mmap memory: thread stacks, library data, or a large malloc block' : m.perms.startsWith('---') ? 'guard or reserved space: no access allowed, touching it causes SIGSEGV' : 'read-only anonymous memory (set up by the loader or the C library)' };
}

/** The whole process, highest address first: every real mapping, gaps between them, and what lives where. */
export function AddressSpaceView({ snap, prev, real }: { snap: Snapshot; prev?: Snapshot; real: boolean }) {
  const vars: (VarView & { where: string })[] = [
    ...snap.frames.flatMap(f => f.vars.map(v => ({ ...v, where: `${f.func}()` }))),
    ...snap.globals.map(v => ({ ...v, where: v.kind })),
  ];
  if (!real || !snap.real?.maps?.length) return <SimSpace vars={vars} real={real} />;
  const sorted = [...snap.real.maps].sort((a, b) => b.start - a.start);
  // a shared library is mapped as several adjacent pieces (code, read-only, data): show one row per file
  type Row = Map1 & { parts: Map1[] };
  const maps: Row[] = [];
  for (const m of sorted) {
    const last = maps[maps.length - 1];
    if (last && m.path.startsWith('/') && !m.path.endsWith('/prog') && last.path === m.path && last.start === m.end) { last.start = m.start; last.parts.push(m); }
    else maps.push({ ...m, parts: [m] });
  }
  const before = new Set((prev?.real?.maps ?? snap.real.maps).map(m => `${m.start}-${m.end}`));
  const after = new Set(snap.real.maps.map(m => `${m.start}-${m.end}`));
  const removed = (prev?.real?.maps ?? []).filter(m => !after.has(`${m.start}-${m.end}`));
  const exe = maps.find(m => m.path.endsWith('/prog'))?.path ?? '';
  const sp = Number(snap.real.regs?.rsp ?? NaN);
  const blocks = snap.real.heap ?? [];
  return (
    <div className="as">
      <p className="small muted">The process's real mappings from <code>/proc/&lt;pid&gt;/maps</code> at this step, highest address at the top. Permissions: r read, w write, x execute, p private. Addresses change on every run (ASLR).</p>
      {removed.length > 0 && <div className="callout small"><span>Removed in this step: {removed.map(m => `${hex(m.start)}–${hex(m.end)} ${m.path || 'anonymous'} (${human(m.end - m.start)})`).join('; ')} — memory returned to the kernel (munmap).</span></div>}
      <ol className="as-list" aria-label="Process memory mappings">
        {maps.map((m, k) => {
          const d = m.parts.length > 1 ? { name: m.path.split('/').pop()!, kind: 'lib', why: `shared library or loader: ${m.parts.length} adjacent mappings (${m.parts.map(x => `${x.perms} ${human(x.end - x.start)}`).join(', ')}) — code is r-x, constants r--, writable data rw-` } : describe(m, exe);
          const inside = vars.filter(v => v.addr >= m.start && v.addr < m.end);
          const hb = blocks.filter(b => b.addr >= m.start && b.addr < m.end);
          const isNew = m.parts.some(x => !before.has(`${x.start}-${x.end}`));
          const gap = k + 1 < maps.length ? m.start - maps[k + 1].end : 0;
          return (
            <li key={`${m.start}`} className={`as-row k-${d.kind} ${isNew ? 'new' : ''}`}>
              <div className="as-head">
                <span className="as-addr mono">{hex(m.start)}–{hex(m.end)}</span>
                <b>{d.name}</b>{m.parts.length === 1 && <span className="as-perm mono" title="permissions">{m.perms}</span>}<span className="as-size">{human(m.end - m.start)}</span>
                {isNew && <span className="tag sm warn">new this step</span>}
              </div>
              <div className="as-why small muted">{d.why}</div>
              {d.kind === 'stack' && Number.isFinite(sp) && sp >= m.start && sp < m.end && (
                <div className="as-sp small">stack pointer <code>rsp = {hex(sp)}</code>: {human(m.end - sp)} of the stack mapping in use below the top</div>)}
              {inside.length > 0 && <div className="as-vars">{inside.slice(0, 14).map(v => (
                <span key={`${v.addr}${v.name}`} className={`as-var ${v.isPointer ? 'ptr' : ''}`} title={`${v.type} at ${hex(v.addr)}${v.isPointer ? ` → ${v.pointsToDesc}` : ''}`}>
                  {v.name}<small>{v.where}</small></span>))}{inside.length > 14 && <span className="faint small">+{inside.length - 14} more</span>}</div>}
              {hb.length > 0 && <div className="as-vars">{hb.map(b => <span key={b.addr} className={`as-var blk ${b.freedAtLine ? 'freed' : ''}`}>block @{hex(b.addr)}<small>{b.chunkField ? human(decodeChunk(b.chunkField).size) : ''}{b.freedAtLine ? ' · freed' : ''} · via {b.ptrs.join(', ')}</small></span>)}</div>}
              {gap > 0 && <div className="as-gap small faint" aria-label="unmapped gap">{m.start >= 0xffff800000000000
                ? '⋮ kernel half and the non-canonical hole: no user mapping can live here (user space ends at 0x7fffffffffff)'
                : `⋮ unmapped gap of ${human(gap)} — touching it causes SIGSEGV`}</div>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function SimSpace({ vars, real }: { vars: (VarView & { where: string })[]; real: boolean }) {
  const order: [VarView['region'][], string, string][] = [
    [['stack'], 'Stack', 'locals and parameters; each call adds a frame, growing toward lower addresses'],
    [['heap'], 'Heap', 'malloc memory (the simulator has no malloc — use Real gcc to see real heap blocks)'],
    [['bss'], '.bss', 'zero-initialized globals and statics'],
    [['data'], '.data', 'initialized globals and statics'],
    [['rodata'], '.rodata', 'string literals and other read-only data'],
    [['text', 'lib', 'other'], '.text and libraries', 'machine code'],
  ];
  return (
    <div className="as">
      <p className="small muted">{real ? 'No mapping list was recorded for this step.' : 'Simulated layout: the regions and their order follow x86-64 Linux; the addresses are illustrative. Switch to Real gcc to see the process’s real mappings.'}</p>
      <ol className="as-list">
        {order.map(([regs, name, why]) => {
          const inside = vars.filter(v => regs.includes(v.region));
          return (
            <li key={name} className={`as-row k-${regs[0] === 'stack' ? 'stack' : regs[0] === 'heap' ? 'heap' : 'prog'}`}>
              <div className="as-head"><b>{name}</b>{inside.length > 0 && <span className="as-addr mono">{hex(Math.min(...inside.map(v => v.addr)))}…</span>}</div>
              <div className="as-why small muted">{why}</div>
              {inside.length > 0 && <div className="as-vars">{inside.map(v => <span key={`${v.addr}${v.name}`} className={`as-var ${v.isPointer ? 'ptr' : ''}`} title={`${v.type} at ${hex(v.addr)}`}>{v.name}<small>{v.where}</small></span>)}</div>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** malloc blocks reached through pointer variables, with glibc's real chunk size field. */
export function HeapView({ snap, real }: { snap: Snapshot; real: boolean }) {
  if (!real) return (
    <div className="callout info"><div><b>The simulator has no heap.</b> malloc, calloc, realloc and free run only in <b>Real gcc</b> mode: switch modes in the toolbar to see each block’s real address, glibc chunk size, which pointers reach it, and what happens after free().</div></div>);
  const blocks = snap.real?.heap ?? [];
  const heapMap = snap.real?.maps?.find(m => m.path === '[heap]');
  const peek = (addr: number) => snap.globals.find(g => g.region === 'heap' && g.addr === addr)?.bytes;
  const ended = snap.kind === 'end';
  const live = blocks.filter(b => !b.freedAtLine && b.mapping !== 'gone');
  return (
    <div className="hp">
      <p className="small muted">Blocks reached through your pointer variables, in address order. The size comes from glibc’s chunk header (the 8 bytes before the block), read by gdb from the live process.
        {heapMap ? <> The <code>[heap]</code> mapping is {hex(heapMap.start)}–{hex(heapMap.end)} ({human(heapMap.end - heapMap.start)}; glibc asks the kernel for it in large pieces with <code>brk</code>).</> : ' There is no [heap] mapping yet: it appears at the first small malloc.'}</p>
      {blocks.length === 0 ? <p className="empty">No pointer variable points into the heap at this step.</p> : (
        <ol className="hp-list" aria-label="Heap blocks">
          {blocks.map(b => <HeapCard key={b.addr} b={b} bytes={peek(b.addr)} heapStart={heapMap?.start} />)}
        </ol>)}
      {ended && live.length > 0 && <div className="callout warn small"><div><b>Not freed before exit:</b> {live.map(b => `${b.ptrs.join('/')} (${human(decodeChunk(b.chunkField).size)})`).join(', ')}. The kernel reclaims all of a process’s memory when it exits, but in a long-running program this would be a leak.</div></div>}
      <p className="tiny faint">“Freed” is inferred from the free(p) calls in your source as they run; memory itself does not mark a block as free in a way gdb can read reliably (glibc keeps the size field and reuses the first bytes for its free lists).</p>
    </div>
  );
}

function HeapCard({ b, bytes, heapStart }: { b: HeapBlock; bytes?: number[]; heapStart?: number }) {
  const c = b.chunkField ? decodeChunk(b.chunkField) : null;
  const state = b.mapping === 'gone' ? 'gone' : b.freedAtLine ? 'freed' : b.mapping === 'mmap' ? 'mmap' : 'used';
  const label = { used: 'in use', freed: `freed at line ${b.freedAtLine}`, mmap: 'in use · own mmap mapping', gone: `freed at line ${b.freedAtLine} · mapping removed (munmap)` }[state];
  return (
    <li className={`hp-blk s-${state}`}>
      <div className="hp-top"><span className="mono">{hex(b.addr)}</span><span className={`tag sm ${state === 'used' || state === 'mmap' ? 'data' : state === 'gone' ? 'err' : ''}`}>{label}</span>
        {heapStart !== undefined && b.mapping === 'heap' && <span className="faint small">heap + {b.addr - heapStart}</span>}</div>
      {c && <div className="hp-hdr">
        <span className="hp-field mono" title="glibc chunk size field, read 8 bytes before the block">size field {hex(b.chunkField)}</span>
        <span>= chunk of <b>{c.size}</b> bytes, <b>{c.usable}</b> usable</span>
        <span className="hp-flags">{c.prevInUse && <i title="PREV_INUSE: the chunk just before this one is in use">PREV_INUSE</i>}{c.mmapped && <i title="IS_MMAPPED: this block has its own mmap mapping (large request)">IS_MMAPPED</i>}</span>
      </div>}
      {bytes && bytes.length > 0 && state !== 'gone' && <div className="hp-bytes mono" aria-label="first 16 bytes of the block">{bytes.map((x, i) => <span key={i}>{x.toString(16).padStart(2, '0')}</span>)}<small>first 16 bytes</small></div>}
      <div className="hp-ptrs small">pointed to by <b>{b.ptrs.join(', ')}</b>{(state === 'freed' || state === 'gone') && <span className="hp-dangle"> — dangling: using {b.ptrs.length > 1 ? 'them' : 'it'} now is undefined behavior{state === 'gone' ? ' (and would crash: the memory is no longer mapped)' : ''}</span>}</div>
    </li>
  );
}
