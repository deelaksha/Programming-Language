// The Visual Execution scene for one step: which operation the executed line performed, which objects
// take part (with their values before and after), and which pointer arrows connect them.
// Everything here is derived from the execution snapshots (simulator or gdb). Nothing is invented: when the
// operation cannot be identified from the data, the scene says so (op 'other') and shows the changed objects.
import type { Snapshot, VarView, HeapBlock, HeapObject } from '../cinterp/types';
import { breakdown, type Breakdown } from '../expr-steps';
import { decodeChunk } from '../real/adapt';

export type Op =
  | 'start' | 'declare' | 'arith' | 'assign' | 'ptr-declare' | 'ptr-assign' | 'deref-read' | 'deref-write'
  | 'array' | 'string' | 'call' | 'return' | 'returned' | 'branch' | 'loop' | 'malloc' | 'free' | 'output'
  | 'end' | 'error' | 'invalid' | 'other';

export interface SceneObj {
  /** stable identity across steps: frame position + function + name, `g:name` for globals, `h:addr` for heap blocks */
  key: string;
  v: VarView;
  frame: string | null;
  /** focus: the line wrote or named it; target: reached through a pointer; context: other objects of the frame */
  role: 'focus' | 'target' | 'context';
  before?: VarView;
  /** written during this step */
  changed: boolean;
  /** byte offsets whose value changed during this step */
  changedBytes: number[];
  /** element indexes that changed (arrays) */
  changedElems: number[];
  /** new in this step (declared, allocated or a new frame) */
  isNew: boolean;
  /** a heap block (Real mode) */
  heap?: { size: number | null; freed: boolean; mapping: HeapBlock['mapping'] };
  /** arrays: integer variables the program uses as an index of this array, and where they point now (i, j, top, rear…) */
  markers?: { name: string; i: number; changed: boolean }[];
}

export interface SceneArrow {
  from: string; to: string;
  /** the arrow starts at this member of the source object (a struct's pointer field), not at the object */
  field?: string;
  /** element index inside the target when it points into an array */
  toIndex?: number;
  /** the pointer was given a new address during this step */
  changed: boolean;
  /** the address it held before this step pointed somewhere else (shown as a faded arrow) */
  prevTo?: string;
  /** the address is not the start of a known object (out of bounds, freed or unknown memory) */
  dangling?: 'unknown' | 'freed' | 'null';
}

export interface Scene {
  op: Op;
  title: string;
  /** one plain sentence: what the line did */
  summary: string;
  line: number;
  src: string;
  objects: SceneObj[];
  arrows: SceneArrow[];
  expr?: Breakdown | null;
  branch?: { construct: string; cond: string; value: boolean | null; taken: string; iteration?: number };
  call?: { caller: string; callee: string; args: { name: string; value: string }[]; calleeKey: string; callerKey: string };
  ret?: { from: string; to: string | null; value: string };
  output?: string;
  /** array element accessed on this line, for highlighting; oob: the index is outside the array */
  index?: { key: string; i: number; oob?: boolean };
  /** problems the execution engine reported for this step (out of bounds, writes outside objects…) */
  warnings: string[];
  real: boolean;
}

type Located = { v: VarView; frame: string | null; key: string };

const SIGNED = /^(int|long|short|long long|int16_t|int32_t|int64_t)$/;
const isArray = (v: VarView) => /\[\d*\]$/.test(v.type) || !!v.elements;
const elemSize = (v: VarView) => (v.elements && v.elements.length ? v.size / v.elements.length : v.size);

/** every object visible in a snapshot, with stable keys */
export function locate(s: Snapshot): Located[] {
  const out: Located[] = [];
  s.frames.forEach((f, i) => { for (const v of f.vars) out.push({ v, frame: f.func, key: `${i}:${f.func}:${v.name}` }); });
  // (the Real-mode adapter adds 16-byte peeks at heap targets as pseudo-globals: they are not objects)
  for (const v of s.globals) if (v.kind !== 'literal' && v.type !== 'heap bytes') out.push({ v, frame: null, key: `g:${v.name}` });
  return out;
}

/** the object containing an address, and the element index when it is an array */
export function resolve(all: Located[], addr: number): { o: Located; index?: number; offset: number } | null {
  for (const o of all) {
    const { v } = o;
    if (!v.size || addr < v.addr || addr >= v.addr + v.size) continue;
    const off = addr - v.addr;
    return { o, offset: off, index: isArray(v) ? Math.floor(off / elemSize(v)) : undefined };
  }
  return null;
}

const identsOf = (src: string) => new Set([...src.replace(/"(\\.|[^"\\])*"|'(\\.|[^'\\])*'/g, '').matchAll(/[A-Za-z_]\w*/g)].map(m => m[0]));
const changedBytesOf = (a: VarView, b?: VarView) => (b ? a.bytes.map((x, i) => (x !== b.bytes[i] ? i : -1)).filter(i => i >= 0) : []);
const changedElemsOf = (a: VarView, b?: VarView) =>
  a.elements && b?.elements ? a.elements.map((x, i) => (x !== b.elements![i] ? i : -1)).filter(i => i >= 0) : [];

export interface SceneInput {
  before?: Snapshot;
  after: Snapshot;
  /** the line whose execution produced `after` */
  line: number | undefined;
  lines: string[];
  real: boolean;
  /** the snapshot after `after` (for real-mode branches: where execution went next) */
  next?: Snapshot;
  /** loop checks counted so far at this line (iteration number) */
  iteration?: number;
  /** include every pointer in every frame (the pointer map), not only the objects of this line */
  everyPointer?: boolean;
}

export function buildScene({ before, after, line, lines, real, next, iteration, everyPointer }: SceneInput): Scene {
  const ln = line ?? after.line;
  const src = ln ? (lines[ln - 1] ?? '').trim() : '';
  const all = locate(after);
  const prevAll = before ? locate(before) : [];
  const prevByKey = new Map(prevAll.map(o => [o.key, o]));
  const changed = new Set(after.changed);
  const named = identsOf(src.replace(/\/\/.*$/, ''));
  const heapBlocks = after.real?.heap ?? [];
  const objs = new Map<string, SceneObj>();
  // gdb lists a local from the moment its declaration line is reached, before that line runs: in Real mode a
  // variable is new when the line that just ran is its declaration
  const code0 = src.replace(/\/\/.*$/, '').trim();
  // a type (keywords or a typedef name) followed by a declarator: "u32 flags = …", "int (*op)(int, int) = add;"
  const isDeclLine = /^(?!(?:return|case|goto|else|do|break|continue|default|sizeof)\b)[A-Za-z_]\w*[\s*]+[\w(*]/.test(code0);
  const declares = (name: string) => isDeclLine && (new RegExp(`(^|[\\s*,])${name}\\s*(\\[[^\\]]*\\]\\s*)*(=|;|,)`).test(code0)
    || new RegExp(`\\(\\s*\\*\\s*${name}\\b`).test(code0));

  const add = (o: Located, role: SceneObj['role']) => {
    const ex = objs.get(o.key);
    if (ex) { if (role === 'focus') ex.role = 'focus'; return ex; }
    const p = prevByKey.get(o.key)?.v;
    const wasLive = !!p && p.initialized;
    // a pointer changes when the address it holds changes (gdb's display of a char * also shows the bytes it points at)
    const isChanged = changed.has(o.v.addr) || (!!p && (p.isPointer && o.v.isPointer ? p.pointsTo !== o.v.pointsTo : p.display !== o.v.display));
    const so: SceneObj = {
      key: o.key, v: o.v, frame: o.frame, role, before: p, changed: isChanged,
      changedBytes: isChanged ? changedBytesOf(o.v, p) : [], changedElems: isChanged ? changedElemsOf(o.v, p) : [],
      isNew: real ? declares(o.v.name) && o.v.initialized : !wasLive && o.v.initialized,
    };
    objs.set(o.key, so);
    return so;
  };

  // the current function's objects first (locals shadow globals of the same name)
  const topFrame = after.frames.length - 1;
  const inScope = (name: string) => all.find(o => o.v.name === name && o.key.startsWith(`${topFrame}:`)) ?? all.find(o => o.v.name === name && o.frame === null);

  for (const o of all) if (changed.has(o.v.addr) && o.v.kind !== 'literal') add(o, 'focus');
  for (const n of named) { const o = inScope(n); if (o) add(o, 'focus'); }
  if (everyPointer) for (const o of all) if (o.v.isPointer && o.v.initialized) add(o, 'focus');

  // follow pointers from the objects in focus: targets, and targets of targets (double pointers)
  const arrows: SceneArrow[] = [];
  const heapKey = (addr: number) => `h:${addr.toString(16)}`;
  const heapObjs: HeapObject[] = after.real?.objects ?? [];
  const prevHeapObjs = new Map((before?.real?.objects ?? []).map(o => [o.addr, o]));
  /** a heap struct read by gdb, as a scene object (members included) */
  const heapStruct = (ho: HeapObject): SceneObj => {
    const key = heapKey(ho.addr);
    const ex = objs.get(key); if (ex) return ex;
    const hb = heapBlocks.find(b => b.addr === ho.addr);
    const size = hb ? decodeChunk(hb.chunkField).usable : null;
    const freed = !!hb && (hb.mapping === 'gone' || (hb.freedAtLine !== undefined && src.includes('free(')));
    const p = prevHeapObjs.get(ho.addr);
    const v: VarView = { name: ho.type, type: ho.type, addr: ho.addr, size: ho.size, bytes: ho.bytes, display: '', region: 'heap', initialized: true,
      isPointer: false, kind: 'local', fields: ho.fields };
    const pv: VarView | undefined = p && { ...v, bytes: p.bytes, fields: p.fields };
    const ch = !!p && JSON.stringify(p.fields) !== JSON.stringify(ho.fields);
    const so: SceneObj = { key, v, frame: null, role: 'target', before: pv, changed: ch, changedBytes: ch ? changedBytesOf(v, pv) : [], changedElems: [],
      isNew: !p && !before?.real?.heap?.some(b => b.addr === ho.addr), heap: { size, freed, mapping: hb?.mapping ?? 'heap' } };
    objs.set(key, so);
    return so;
  };
  const objectAt = (addr: number): { so: SceneObj; index?: number } | null => {
    const hit = resolve(all, addr);
    if (hit) return { so: add(hit.o, 'target'), index: hit.index };
    const ho = heapObjs.find(o => addr >= o.addr && addr < o.addr + Math.max(1, o.size));
    return ho ? { so: heapStruct(ho) } : null;
  };
  const follow = (so: SceneObj, depth: number) => {
    const v = so.v;
    if (depth > 6) return;
    // pointer members of a struct: one arrow per member (list links, tree children)
    if (v.fields && !arrows.some(a => a.from === so.key && a.field)) {
      for (const f of v.fields) {
        if (f.pointsTo === undefined) continue;
        if (!f.pointsTo) { arrows.push({ from: so.key, field: f.name, to: '', changed: false, dangling: 'null' }); continue; }
        const t = objectAt(f.pointsTo);
        const pf = so.before?.fields?.find(x => x.name === f.name);
        if (t) { arrows.push({ from: so.key, field: f.name, to: t.so.key, toIndex: t.index, changed: !!pf && pf.pointsTo !== f.pointsTo }); follow(t.so, depth + 1); }
        else arrows.push({ from: so.key, field: f.name, to: '', changed: false, dangling: 'unknown' });
      }
    }
    if (!v.isPointer || arrows.some(a => a.from === so.key && !a.field)) return;
    const pt = v.pointsTo ?? 0;
    const prevPt = so.before?.isPointer ? so.before.pointsTo : undefined;
    const retarget = so.changed && !so.isNew && prevPt !== pt;
    const prevTarget = retarget && prevPt ? resolve(all, prevPt) : null;
    // the old target stays in the picture, so the learner sees the arrow move away from it
    if (prevTarget) add(prevTarget.o, 'target');
    if (!pt) { arrows.push({ from: so.key, to: '', changed: retarget, dangling: 'null' }); return; }
    const hit = objectAt(pt);
    if (hit) {
      const t = hit.so;
      arrows.push({ from: so.key, to: t.key, toIndex: hit.index, changed: retarget, prevTo: prevTarget?.o.key,
        dangling: t.heap?.freed ? 'freed' : undefined });
      follow(t, depth + 1);
      return;
    }
    const hb = heapBlocks.find(b => b.addr === pt);
    if (hb) {
      const key = heapKey(hb.addr);
      if (!objs.has(key)) {
        const size = decodeChunk(hb.chunkField)?.usable ?? null;
        const wasThere = before?.real?.heap?.some(b => b.addr === hb.addr && b.mapping !== 'gone');
        const freed = hb.mapping === 'gone' || (hb.freedAtLine !== undefined && ln >= hb.freedAtLine && src.includes('free('));
        objs.set(key, {
          key, frame: null, role: 'target', changed: false, changedBytes: [], changedElems: [], isNew: !wasThere,
          v: { name: 'heap block', type: 'malloc block', addr: hb.addr, size: size ?? 0, bytes: [], display: size !== null ? `${size} usable bytes` : 'size unknown',
            region: 'heap', initialized: true, isPointer: false, kind: 'local' },
          heap: { size, freed, mapping: hb.mapping },
        });
      }
      arrows.push({ from: so.key, to: key, changed: retarget, prevTo: prevTarget?.o.key, dangling: objs.get(key)!.heap!.freed ? 'freed' : undefined });
      return;
    }
    // a function pointer: gdb prints the function's name, e.g. "0x401136 <add>"
    const fn = v.display.match(/<(\w+)(\+\d+)?>/);
    if (fn && !fn[2]) {
      const key = `fn:${fn[1]}`;
      if (!objs.has(key)) objs.set(key, { key, frame: null, role: 'target', changed: false, changedBytes: [], changedElems: [], isNew: false,
        v: { name: `${fn[1]}()`, type: 'function', addr: pt, size: 0, bytes: [], display: 'machine code', region: 'text', initialized: true, isPointer: false, kind: 'global',
          note: 'A function’s address is where its machine code starts, in the read-only .text section.' } });
      arrows.push({ from: so.key, to: key, changed: retarget, prevTo: prevTarget?.o.key });
      return;
    }
    arrows.push({ from: so.key, to: '', changed: retarget, dangling: 'unknown' });
  };
  for (const so of [...objs.values()]) follow(so, 0);

  // index variables: for each array, the integer variables used as its subscript anywhere in the program
  const code = lines.join('\n').replace(/\/\/.*$/gm, '');
  // also the variables an index is computed from or assigned to: lo and hi in mid = (lo + hi) / 2, lo = mid + 1
  const assigns = [...code.matchAll(/(?:^|[;{(,]\s*)(?:[A-Za-z_]\w*\s+)?([A-Za-z_]\w*)\s*=(?!=)\s*([^;,{})]+)/gm)].map(m => ({ to: m[1], from: identsOf(m[2]), indexes: m[2].includes('[') }));
  const subscripts = (arr: string) => {
    const s = new Set([...code.matchAll(new RegExp(`\\b${arr}\\s*\\[\\s*(?:[+-]{2})?([A-Za-z_]\\w*)`, 'g'))].map(m => m[1]));
    if (!s.size) return s;
    const base = [...s];
    for (const a of assigns) {
      if (base.includes(a.to)) a.from.forEach(n => s.add(n));
      else if (!a.indexes && base.some(b => a.from.has(b))) s.add(a.to);   // v = stack[top] reads data: v is not a position
    }
    return s;
  };
  const markerOf = (arr: SceneObj) => {
    const out: NonNullable<SceneObj['markers']> = [];
    for (const n of subscripts(arr.v.name)) {
      const o = inScope(n);
      if (!o || o.v.elements || o.v.isPointer || !o.v.initialized || !/^-?\d+$/.test(o.v.display)) continue;
      const p = prevByKey.get(o.key)?.v;
      out.push({ name: n, i: Number(o.v.display), changed: !p || !p.initialized || p.display !== o.v.display });
    }
    return out;
  };
  // an index variable that changed (i++, top--) brings its array into the picture, to show where it now points
  for (const o of all) {
    if (!o.v.elements || o.v.type.startsWith('char') && !subscripts(o.v.name).size) continue;
    if (o.frame !== null && !o.key.startsWith(`${topFrame}:`)) continue;
    const ms = markerOf({ v: o.v } as SceneObj);
    if (ms.some(m => m.changed) && !objs.has(o.key)) add(o, 'target');
  }
  for (const so of objs.values()) if (so.v.elements) { const ms = markerOf(so); if (ms.length) so.markers = ms; }

  const focus = [...objs.values()].filter(o => o.role === 'focus');
  const written = focus.filter(o => o.changed);
  const scene: Scene = { op: 'other', title: 'Statement', summary: after.explanation, line: ln, src, objects: [...objs.values()], arrows, real, warnings: after.warnings ?? [] };

  // --- which operation ---
  // gdb steps carry no call/return kind: a new innermost frame is a call, a removed one a return
  const k = real && before && after.kind === 'stmt' && before.frames.length && after.frames.length !== before.frames.length
    ? (after.frames.length > before.frames.length ? 'call' : 'returned') : after.kind;
  if (k === 'start') return { ...scene, op: 'start', title: 'Program loaded' };
  if (k === 'end') return { ...scene, op: 'end', title: 'Program finished' };
  if (k === 'error' || after.error) return { ...scene, op: 'error', title: 'Run-time error', summary: after.error ?? after.explanation };
  // an access the engine flagged as outside every object: show where it landed, never a normal write
  const oob = scene.warnings.find(w => /out-of-bounds|outside every live variable/i.test(w));
  if (oob) {
    const m = oob.match(/(\w+)\[(\d+)\]/);
    const arr = m ? [...objs.values()].find(o => o.v.name === m[1] && o.v.elements) : undefined;
    return { ...scene, op: 'invalid', title: 'Invalid memory access', summary: scene.warnings.join(' '),
      ...(arr && m ? { index: { key: arr.key, i: Number(m[2]), oob: true } } : {}) };
  }
  if (k === 'call') {
    const callee = after.frames[topFrame];
    const callerF = after.frames[topFrame - 1];
    const params = callee ? callee.vars.filter(v => v.kind === 'param') : [];
    const calleeObjs = params.map(v => add({ v, frame: callee.func, key: `${topFrame}:${callee.func}:${v.name}` }, 'focus'));
    calleeObjs.forEach(o => { o.isNew = true; });
    return { ...scene, objects: [...objs.values()], op: 'call', title: `Function call: ${callee?.func ?? after.func}()`,
      call: { caller: callerF?.func ?? 'the C runtime', callee: callee?.func ?? after.func, args: params.map(v => ({ name: v.name, value: v.display })),
        calleeKey: `${topFrame}`, callerKey: `${topFrame - 1}` } };
  }
  if (k === 'return') {
    const m = after.explanation.match(/→ (\S+?):/);
    return { ...scene, op: 'return', title: `Return from ${after.func}()`, ret: { from: after.func, to: after.caller, value: m?.[1] ?? '' } };
  }
  if (k === 'returned' && real) {
    return { ...scene, op: 'returned', title: `${before!.func}() returned to ${after.func}()`,
      ret: { from: before!.func, to: after.func, value: '' },
      summary: `${before!.func}() finished and its stack frame was removed; execution continues in ${after.func}(). ${after.explanation}` };
  }
  if (k === 'returned') {
    const m = after.explanation.match(/^(\w+)\(\) returned (\S+?) to (\w+)\(\)/);
    return { ...scene, op: 'returned', title: m ? `${m[1]}() returned to ${m[3]}()` : 'Back in the caller',
      ret: { from: m?.[1] ?? '', to: m?.[3] ?? after.func, value: m?.[2] ?? '' } };
  }
  if (k === 'cond' || k === 'loop') {
    const m = after.explanation.match(/^(\w+)(?: \(check #(\d+)\))?: evaluate '(.+?)' → (-?\d+)/);
    if (k === 'cond' && m) {
      const value = m[4] !== '0';
      const taken = /Leave the loop/.test(after.explanation) ? 'leave the loop' : /Run the loop body/.test(after.explanation) ? 'run the loop body'
        : /Run the if-body/.test(after.explanation) ? 'run the if-body' : /else/i.test(after.explanation) ? 'run the else-branch' : value ? 'continue inside' : 'skip it';
      const loop = /^(for|while|do)/.test(m[1]);
      return { ...scene, op: 'branch', title: loop ? `Loop condition (${m[1]})` : `Condition (${m[1]})`,
        branch: { construct: m[1], cond: m[3], value, taken, iteration: m[2] ? Number(m[2]) : iteration } };
    }
    return { ...scene, op: 'loop', title: 'Loop update' };
  }

  // statements
  const line0 = src.replace(/\/\/.*$/, '').trim();
  const condM = line0.match(/^(if|while|for|else if|switch)\s*\((.*)\)\s*\{?$/) ?? line0.match(/^(if|while)\s*\((.*?)\)/);
  if (real && condM && next) {
    // gdb shows where execution went next; the condition's value is not captured separately
    return { ...scene, op: 'branch', title: `Condition (${condM[1]})`,
      branch: { construct: condM[1], cond: condM[2], value: null, taken: `execution continued at line ${next.line}` } };
  }
  const assertM = line0.match(/^assert\s*\((.*)\);$/);
  if (assertM && next) {
    return { ...scene, op: 'branch', title: 'assert: an assumption checked at run time',
      branch: { construct: 'assert', cond: assertM[1], value: true, taken: 'the assumption held, so the program continues (if it were false, assert would print the condition and abort)' } };
  }
  if (/^errno\s*=/.test(line0)) {
    return { ...scene, op: 'assign', title: 'errno is set',
      summary: 'errno is a per-thread integer inside the C library (a macro for *__errno_location()), so it is not drawn as one of the program\'s variables. Setting it to 0 first makes a later value meaningful.' };
  }
  if (/\bfree\s*\(/.test(line0)) return { ...scene, op: 'free', title: 'free(): the block is released' };
  if (/\b(malloc|calloc|realloc)\s*\(/.test(line0) && written.some(o => o.v.isPointer)) return { ...scene, op: 'malloc', title: 'malloc(): a new heap block' };
  const newOut = before ? after.output.slice(before.output.length) : '';
  if (/\b(printf|puts|putchar)\s*\(/.test(line0) && !written.length) {
    return { ...scene, op: 'output', title: 'Output', output: newOut };
  }

  if (/^static\b/.test(line0) && !written.length) {
    return { ...scene, op: 'declare', title: 'A static variable (already exists)',
      summary: 'A static object is created and initialized once, before main() starts, in static storage — not in the stack frame. Reaching this line again does nothing to it.' };
  }
  const declared = written.filter(o => o.isNew || !o.before);
  const lhs = line0.split(/(?<![=!<>])=(?!=)/)[0] ?? '';
  // micro-steps for an int assignment, shown only if they reproduce the stored value
  const vals = new Map<string, number>();
  if (before) for (const o of locate(before)) {
    const v = o.v; if (!SIGNED.test(v.type) || !v.initialized || !/^-?\d+$/.test(v.display)) continue;
    if (o.key.startsWith(`${topFrame}:`) || (o.frame === null && !vals.has(v.name))) vals.set(v.name, Number(v.display));
  }
  const b = breakdown(line0, vals);
  const expr = b && written.some(o => o.v.name === b.target && SIGNED.test(o.v.type) && Number(o.v.display) === b.result) ? b : null;

  const idxBase = lhs.match(/^\s*(\w+)\s*\[/)?.[1];
  const derefWrite = /^\s*\*+\s*\(?\s*\w/.test(lhs) || /->/.test(lhs) || (!!idxBase && !!inScope(idxBase)?.v.isPointer);
  const writtenAny = [...objs.values()].filter(o => o.changed);
  if (derefWrite && writtenAny.length) {
    const tgt = writtenAny.find(o => o.role === 'target' || !named.has(o.v.name)) ?? writtenAny[0];
    return { ...scene, op: 'deref-write', title: 'Write through a pointer', expr,
      summary: `The value is stored in the object the pointer points to (${tgt.v.name}); the pointer itself does not change.` };
  }
  if (derefWrite && /=/.test(line0)) {
    return { ...scene, op: 'deref-write', title: 'Write through a pointer', expr,
      summary: 'The store went to the object the pointer points to. It already held that value, so no byte changed.' };
  }
  const retM = real ? line0.match(/^return\s+(\w+)\s*;/) : null;
  if (retM || (real && /^return\b/.test(line0))) {
    const rv = retM ? inScope(retM[1])?.v.display : undefined;
    return { ...scene, op: 'return', title: `Return from ${after.func}()`,
      ret: { from: after.func, to: after.frames.length > 1 ? after.frames[after.frames.length - 2].func : null, value: rv ?? '' } };
  }
  const arr = written.find(o => isArray(o.v));
  const idxM = lhs.match(/(\w+)\s*\[\s*([^\]]+)\]/);
  if (arr && idxM) {
    const i = arr.changedElems[0] ?? 0;
    return { ...scene, op: 'array', title: `Array element ${idxM[1]}[${idxM[2].trim()}]`, index: { key: arr.key, i }, expr };
  }
  const ptrW = written.find(o => o.v.isPointer);
  if (ptrW) {
    if (declared.includes(ptrW)) return { ...scene, op: 'ptr-declare', title: `Pointer ${ptrW.v.name} is created` };
    return { ...scene, op: 'ptr-assign', title: `Pointer ${ptrW.v.name} gets a new address` };
  }
  if (arr) return { ...scene, op: /^char\b/.test(arr.v.type) ? 'string' : 'array', title: /^char\b/.test(arr.v.type) ? `String ${arr.v.name}` : `Array ${arr.v.name}`, expr };
  const rhs0 = line0.slice(lhs.length + 1);
  if (declared.length && /(^|[^\w)\]])\*\s*\w/.test(rhs0) && scene.arrows.length)
    return { ...scene, op: 'deref-read', title: `Read through a pointer into ${declared[0].v.name}`, expr };
  if (declared.length) return { ...scene, op: expr ? 'arith' : 'declare', title: `Variable ${declared[0].v.name} is created`, expr };
  if (expr) return { ...scene, op: 'arith', title: `Arithmetic: ${expr.target} is computed`, expr };
  // reading through a pointer without writing (int y = *p was handled above as a declaration)
  const rhs = line0.slice(lhs.length);
  if (/(^|[^\w)\]])\*\s*\w/.test(rhs) && !written.length) return { ...scene, op: 'deref-read', title: 'Read through a pointer' };
  if (written.length) return { ...scene, op: 'assign', title: `${written[0].v.name} is assigned`, expr };
  // a declaration or assignment that wrote the value the bytes already held (common in Real mode: stack memory is often 0)
  const declName = real ? all.find(o => o.key.startsWith(`${topFrame}:`) && declares(o.v.name)) : undefined;
  if (declName) {
    add(declName, 'focus').isNew = true;
    return { ...scene, objects: [...objs.values()], op: declName.v.isPointer ? 'ptr-declare' : 'declare', title: `Variable ${declName.v.name} is created`,
      summary: `${declName.v.name} gets its initial value ${declName.v.display}. Its bytes already held that value, so no byte changed.` };
  }
  const callStmt = line0.match(/^(\w+)\s*\(.*\)\s*;$/);
  if (callStmt && !written.length && !/^(printf|puts|putchar|if|while|for|switch|return)$/.test(callStmt[1])) {
    return { ...scene, op: 'other', title: `${callStmt[1]}() call complete`,
      summary: `${callStmt[1]}() has returned and its frame is gone; this statement is finished, so execution moves on to the next one.` };
  }
  const baseM = lhs.trim().match(/^(\w+)(?:\.\w+)*$/);
  const tgt0 = baseM && /=/.test(line0) ? inScope(baseM[1]) : undefined;
  if (tgt0) {
    add(tgt0, 'focus');
    return { ...scene, objects: [...objs.values()], op: tgt0.v.isPointer ? 'ptr-assign' : 'assign', title: `${lhs.trim()} is assigned`,
      summary: `${lhs.trim()} already held the value that was stored, so no byte changed.` };
  }
  return scene;
}

/** the arrow-ordered columns: pointers to the left of what they point to (double pointers further left) */
export function columns(scene: Scene): string[][] {
  const out = new Map<string, string[]>();
  for (const a of scene.arrows) if (a.to) { const l = out.get(a.from) ?? []; l.push(a.to); out.set(a.from, l); }
  const level = new Map<string, number>();
  const lv = (k: string, seen = new Set<string>()): number => {
    if (level.has(k)) return level.get(k)!;
    if (seen.has(k)) return 0;
    seen.add(k);
    const tos = out.get(k) ?? [];
    const l = tos.length ? 1 + Math.max(...tos.map(t => lv(t, seen))) : 0;
    level.set(k, l);
    return l;
  };
  const shown = scene.objects.filter(o => o.role !== 'context');
  for (const o of shown) lv(o.key);
  const max = Math.max(0, ...shown.map(o => level.get(o.key) ?? 0));
  const cols: string[][] = Array.from({ length: max + 1 }, () => []);
  for (const o of shown) cols[max - (level.get(o.key) ?? 0)].push(o.key);
  return cols.filter(c => c.length);
}
