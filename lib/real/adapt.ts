// Converts a RealResult (gdb trace) into the Snapshot list used by the stepper panels.
// Snapshots in real mode describe the state where gdb STOPPED, i.e. BEFORE the highlighted line runs.
import type { FrameView, HeapBlock, Snapshot, VarView } from '../cinterp/types';
import type { MapEntry, RealResult, RealVar } from './types';

const hex = (n: number) => '0x' + n.toString(16);

/** maps: the mappings at a given step (they change as the heap grows or mmap/munmap run); default: at start. */
export function regionClassifier(r: RealResult, maps?: MapEntry[]) {
  const t = r.trace!;
  const mapList = maps ?? t.maps;
  const sec = (name: string) => t.sections.find(s => s.name === name);
  const within = (a: number, s?: { start: number; end: number }) => !!s && a >= s.start && a < s.end;
  return (addr: number | null | undefined): VarView['region'] => {
    if (addr == null) return 'other';
    if (within(addr, sec('.bss'))) return 'bss';
    if (within(addr, sec('.data'))) return 'data';
    if (within(addr, sec('.rodata'))) return 'rodata';
    if (within(addr, sec('.text'))) return 'text';
    const m = mapList.find(x => addr >= x.start && addr < x.end);
    if (!m) return 'other';
    if (m.path === '[stack]') return 'stack';
    if (m.path === '[heap]') return 'heap';
    if (m.path.startsWith('/')) return m.path.endsWith('/prog') ? 'data' : 'lib';
    return 'other';
  };
}

function view(v: RealVar, region: (a: number | null) => VarView['region'], kind: VarView['kind']): VarView {
  return {
    name: v.name, type: v.type, addr: v.addr ?? 0, size: v.size, bytes: v.bytes ?? [],
    display: v.notYetDeclared ? `? (not declared yet — storage already exists: ${v.display})` : v.display,
    region: region(v.addr), initialized: !v.notYetDeclared, isPointer: !!v.isPointer,
    pointsTo: v.pointsTo, pointsToDesc: v.isPointer ? (v.pointsTo ? `${region(v.pointsTo)} memory` : 'NULL') : undefined,
    kind, note: v.notYetDeclared ? `declared on line ${v.line}` : undefined,
    ...(v.fields ? { fields: v.fields.map(f => ({ name: f.name, type: f.type, offset: f.offset, size: f.size, display: f.display, pointsTo: f.pointsTo, bits: f.bits })) } : {}),
  };
}

const sameBytes = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** glibc malloc chunk size field: size in the high bits, flags in the low 3 (PREV_INUSE 1, IS_MMAPPED 2, NON_MAIN_ARENA 4). */
export function decodeChunk(field: number) {
  const size = field - (field % 8);
  const mmapped = (field & 2) !== 0;
  return { size, prevInUse: (field & 1) !== 0, mmapped, usable: Math.max(0, size - (mmapped ? 16 : 8)) };
}

const FREE_CALL = /\bfree\s*\(\s*([A-Za-z_]\w*)\s*\)/g;

export function realToSnapshots(r: RealResult, src?: string): Snapshot[] {
  const t = r.trace;
  if (!t) return [];
  const srcLines = src?.split('\n') ?? [];
  let curMaps: MapEntry[] = t.maps;
  const freed = new Map<number, number>();            // block address -> line of the free() call
  const lastTarget = new Map<string, number>();      // pointer variable -> address it held at the previous step
  const snaps: Snapshot[] = [];
  let prevAll = new Map<number, number[]>();
  t.steps.forEach((s, i) => {
    if (s.maps) curMaps = s.maps;
    const region = regionClassifier(r, curMaps);
    // free(p) on the line that just ran (prev.line): the block p pointed to is now free. Inferred from the
    // source text; memory itself does not record it (glibc keeps the size field and reuses the payload).
    const ranLine = i > 0 ? t.steps[i - 1].line : null;
    if (ranLine) for (const fm of (srcLines[ranLine - 1] ?? '').matchAll(FREE_CALL)) {
      const pv = [...t.steps[i - 1].frames.flatMap(f => f.vars), ...t.steps[i - 1].globals].find(v => v.name === fm[1] && v.isPointer);
      if (pv?.pointsTo) freed.set(pv.pointsTo, ranLine);
    }
    const rawVars = [...s.frames.flatMap(f => f.vars.map(v => ({ v, key: `${f.func}|${v.name}`, label: `${v.name} in ${f.func}()` }))), ...s.globals.map(v => ({ v, key: `g|${v.name}`, label: v.name }))];
    rawVars.forEach(({ v, key }) => {
      if (!v.isPointer) return;
      // a pointer that newly receives an address that was freed: malloc reused the block
      if (v.pointsTo && lastTarget.get(key) !== v.pointsTo && freed.has(v.pointsTo) && freed.get(v.pointsTo) !== ranLine) freed.delete(v.pointsTo);
      lastTarget.set(key, v.pointsTo ?? 0);
    });
    const blocks = new Map<number, HeapBlock>();
    rawVars.forEach(({ v, label }) => {
      if (!v.isPointer || !v.pointsTo || v.chunkField === undefined) return;
      const m = curMaps.find(x => v.pointsTo! >= x.start && v.pointsTo! < x.end);
      const b = blocks.get(v.pointsTo) ?? { addr: v.pointsTo, chunkField: v.chunkField, ptrs: [], mapping: m ? (m.path === '[heap]' ? 'heap' : 'mmap') : 'gone', ...(freed.has(v.pointsTo) ? { freedAtLine: freed.get(v.pointsTo) } : {}) } as HeapBlock;
      b.ptrs.push(label); blocks.set(v.pointsTo, b);
    });
    // pointers whose target is no longer mapped at all (for example after free() of an mmap'd block)
    rawVars.forEach(({ v, label }) => {
      if (!v.isPointer || !v.pointsTo || blocks.has(v.pointsTo) || !freed.has(v.pointsTo)) return;
      if (!curMaps.some(x => v.pointsTo! >= x.start && v.pointsTo! < x.end)) blocks.set(v.pointsTo, { addr: v.pointsTo, chunkField: 0, ptrs: [label], mapping: 'gone', freedAtLine: freed.get(v.pointsTo) });
    });
    const userFrames = s.frames;
    // frames come innermost-first from gdb; panels want main at index 0
    const ordered = [...userFrames].reverse();
    const statics: VarView[] = [];
    const frames: FrameView[] = ordered.map((f, k) => {
      const callerLine = k > 0 ? ordered[k - 1].line : null;
      const vars = f.vars.filter(v => v.kind !== 'static').map(v => view(v, region, v.kind === 'param' ? 'param' : 'local'));
      f.vars.filter(v => v.kind === 'static').forEach(v => statics.push({ ...view(v, region, 'static'), name: `${v.name} (static in ${f.func})` }));
      return {
        id: f.fp ?? k, func: !f.user ? `${f.func} [C library, no debug info]` : f.varsOmitted ? `${f.func} [variables not read: only the 16 innermost frames and main are traced]` : f.func, callLine: callerLine,
        args: f.vars.filter(v => v.kind === 'param').map(v => `${v.name} = ${v.display}`).join(', '), vars,
      };
    });
    const globals = [...s.globals.map(g => view(g, region, g.kind === 'static' ? 'static' : 'global')), ...statics];
    // heap targets of pointers: a fixed 16-byte peek, labeled as such
    const seen = new Set<number>();
    [...frames.flatMap(f => f.vars), ...globals].forEach(v => {
      if (v.isPointer && v.pointsTo && region(v.pointsTo) === 'heap' && !seen.has(v.pointsTo)) {
        seen.add(v.pointsTo);
        const src = [...s.frames.flatMap(f => f.vars), ...s.globals].find(x => x.pointsTo === v.pointsTo);
        const blk = blocks.get(v.pointsTo); const ck = blk && blk.chunkField ? decodeChunk(blk.chunkField) : null;
        globals.push({
          name: `*${v.name} (heap)`, type: 'heap bytes', addr: v.pointsTo, size: 16, bytes: src?.targetBytes ?? [],
          display: (ck ? `malloc block: glibc chunk of ${ck.size} bytes (${ck.usable} usable)` : 'heap bytes') + `${blk?.freedAtLine ? `, freed at line ${blk.freedAtLine}` : ''} — first 16 bytes shown`, region: 'heap', initialized: true,
          isPointer: false, kind: 'global',
        });
      }
    });
    const all = [...frames.flatMap(f => f.vars), ...globals];
    // name the pointer's target when it lies inside a known object
    all.forEach(v => {
      if (!v.isPointer || !v.pointsTo) return;
      const tgt = all.find(o => o !== v && v.pointsTo! >= o.addr && v.pointsTo! < o.addr + Math.max(1, o.size));
      if (tgt) { const off = v.pointsTo - tgt.addr; v.pointsToDesc = off ? `${tgt.name} + ${off} bytes` : `&${tgt.name}`; }
    });
    all.forEach(v => {
      const b = v.isPointer && v.pointsTo ? blocks.get(v.pointsTo) : undefined;
      if (!b) return;
      const what = b.mapping === 'gone' ? 'unmapped memory' : b.mapping === 'mmap' ? 'a malloc block in its own mmap mapping' : v.pointsToDesc ?? 'heap memory';
      v.pointsToDesc = b.freedAtLine ? `${what} — freed at line ${b.freedAtLine} (dangling)` : what;
    });
    const now = new Map(all.map(v => [v.addr, v.bytes]));
    const changed = i === 0 ? [] : all.filter(v => { const p = prevAll.get(v.addr); return !p || !sameBytes(p, v.bytes); }).map(v => v.addr);
    prevAll = now;
    const prev = t.steps[i - 1];
    const top = s.frames[0];
    let explanation: string;
    if (i === 0) explanation = `The program is running as a real Linux process inside the sandbox. gdb stopped it at a temporary breakpoint on main(): line ${s.line} has NOT run yet. Everything in the panels is read from the live process by gdb.`;
    else {
      const d = s.frames.length - prev.frames.length;
      const moved = d > 0 ? ` That line called ${s.func}(), so gdb followed the call into it (a new stack frame).` : d < 0 ? ` ${prev.func}() returned, so its frame was removed and execution is back in ${s.func}().` : '';
      const printed = s.outLen > prev.outLen ? ` It printed ${JSON.stringify(t.stdout.slice(prev.outLen, s.outLen))}.` : '';
      explanation = `gdb \`step\` ran line ${prev.line} of ${prev.func}().${moved}${printed} Now stopped BEFORE line ${s.line}. ${changed.length ? `${changed.length} object(s) changed bytes (see Changes / Memory).` : 'No variable changed.'}`;
    }
    let error: string | undefined;
    if (s.signal) {
      error = `${s.signal}: the process received ${s.signal} while running line ${s.line} of ${userFrames.find(f => f.user)?.func ?? '?'}()${top && !top.user ? ` — the faulting instruction is inside ${top.func}, a C library function called from line ${s.line}` : ''}.`;
      explanation = `The kernel delivered ${s.signal} to the process. ${s.signal === 'SIGSEGV' ? 'A memory access touched an address that is not mapped (or not allowed, such as writing to read-only memory); the CPU raised a page fault and the kernel turned it into SIGSEGV.' : ''} The call stack shows exactly where it happened.`;
    }
    if (s.interrupted) {
      error = `Line ${s.line} did not finish within 2 seconds, so the tracer interrupted the program with SIGINT.`;
      explanation = 'The same line kept running: typically an endless loop whose condition never becomes false, or a call that blocks. The values shown are the live state at the moment of the interrupt.';
    }
    snaps.push({
      step: i, line: s.line ?? 0, kind: i === 0 ? 'start' : error ? 'error' : 'stmt', func: s.func,
      caller: userFrames[1]?.func ?? null, depth: frames.length, explanation, frames, globals,
      output: t.stdout.slice(0, s.outLen), changed, warnings: [], error,
      real: { regs: s.regs, pc: s.pc, asmFunc: s.frames.find(f => f.user)?.func ?? null, signal: s.signal, interrupted: s.interrupted,
        maps: curMaps, heap: [...blocks.values()].sort((a, b) => a.addr - b.addr),
        ...(s.objects ? { objects: s.objects.map(o => ({ addr: o.addr, type: o.type, size: o.size, bytes: o.bytes ?? [],
          fields: o.fields.map(f => ({ name: f.name, type: f.type, offset: f.offset, size: f.size, display: f.display, pointsTo: f.pointsTo, bits: f.bits })) })) } : {}) },
    });
  });
  const last = snaps[snaps.length - 1];
  if (last && !last.error) {
    const why = t.stopReason === 'exited'
      ? `The process exited with status ${t.exitCode ?? 0}.`
      : t.stopReason === 'limit' ? `The tracer stopped after ${t.steps.length} steps (its step/time limit). The plain run's full output is in the terminal summary.`
      : `Tracing ended: ${t.stopReason}.`;
    snaps.push({ ...last, step: snaps.length, kind: 'end', explanation: why, output: t.stopReason === 'exited' ? t.stdout : last.output, changed: [], frames: t.stopReason === 'exited' ? [] : last.frames, depth: t.stopReason === 'exited' ? 0 : last.depth, real: last.real });
  }
  return snaps;
}

export { hex };
