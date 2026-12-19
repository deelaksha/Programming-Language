// Converts a RealResult (gdb trace) into the Snapshot list used by the stepper panels.
// Snapshots in real mode describe the state where gdb STOPPED, i.e. BEFORE the highlighted line runs.
import type { FrameView, Snapshot, VarView } from '../cinterp/types';
import type { RealResult, RealVar } from './types';

const hex = (n: number) => '0x' + n.toString(16);

export function regionClassifier(r: RealResult) {
  const t = r.trace!;
  const sec = (name: string) => t.sections.find(s => s.name === name);
  const within = (a: number, s?: { start: number; end: number }) => !!s && a >= s.start && a < s.end;
  return (addr: number | null | undefined): VarView['region'] => {
    if (addr == null) return 'other';
    if (within(addr, sec('.bss'))) return 'bss';
    if (within(addr, sec('.data'))) return 'data';
    if (within(addr, sec('.rodata'))) return 'rodata';
    if (within(addr, sec('.text'))) return 'text';
    const m = t.maps.find(x => addr >= x.start && addr < x.end);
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
  };
}

const sameBytes = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export function realToSnapshots(r: RealResult): Snapshot[] {
  const t = r.trace;
  if (!t) return [];
  const region = regionClassifier(r);
  const snaps: Snapshot[] = [];
  let prevAll = new Map<number, number[]>();
  t.steps.forEach((s, i) => {
    const userFrames = s.frames;
    // frames come innermost-first from gdb; panels want main at index 0
    const ordered = [...userFrames].reverse();
    const statics: VarView[] = [];
    const frames: FrameView[] = ordered.map((f, k) => {
      const callerLine = k > 0 ? ordered[k - 1].line : null;
      const vars = f.vars.filter(v => v.kind !== 'static').map(v => view(v, region, v.kind === 'param' ? 'param' : 'local'));
      f.vars.filter(v => v.kind === 'static').forEach(v => statics.push({ ...view(v, region, 'static'), name: `${v.name} (static in ${f.func})` }));
      return {
        id: f.fp ?? k, func: f.user ? f.func : `${f.func} [C library, no debug info]`, callLine: callerLine,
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
        globals.push({
          name: `*${v.name} (heap)`, type: 'heap bytes', addr: v.pointsTo, size: 16, bytes: src?.targetBytes ?? [],
          display: 'first 16 bytes shown — gdb does not know the allocation size', region: 'heap', initialized: true,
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
      real: { regs: s.regs, pc: s.pc, asmFunc: s.frames.find(f => f.user)?.func ?? null, signal: s.signal, interrupted: s.interrupted },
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
