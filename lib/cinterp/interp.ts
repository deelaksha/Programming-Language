// Tree-walking interpreter that records a snapshot after every meaningful step.
// Memory is a byte-addressed model with illustrative addresses: .rodata, .data, .bss, a heap and a
// downward-growing stack. Values are stored as little-endian bytes, as on x86-64 (LP64).
// Integers are exact (BigInt, wrapped to their type's width); float and double are IEEE 754 binary32/64.
// Every subexpression evaluated is recorded as an EvalNode, so the calculation diagrams show the values the
// program actually used.
import { CType, T, sizeOf, alignOf, typeName, VarView, FrameView, FieldView, Snapshot, RunResult, EvalNode, FmtView, FmtArgView } from './types';
import { parse, CompileError, Expr, Stmt, Decl, Init, FuncDef, Program } from './parser';
import { shortest, floatBits, bitsToFloat } from './float';
import { formatPrintf, scanInput, printfView, scanView, xfFromDouble, xfToDouble, xfFromText, FArg, ScanResult, XF } from './format';
import { ldAdd, ldSub, ldMul, ldDiv, ldCmp, ldNeg, ldIsZero, ldFromInt, ldFromDouble, ldToDouble, ldToFloat, ldTrunc, ldToX87, ldFromX87, ldShortest } from './ldouble';

// The program writes bytes (one JS char per byte); the terminal shows them as UTF-8 text, as a real terminal does.
const utf8 = (bytes: string) => /[\x80-\xff]/.test(bytes) ? new TextDecoder().decode(Uint8Array.from(bytes, c => c.charCodeAt(0) & 0xff)) : bytes;
import { check } from './sema';

const RODATA = 0x00402000, DATA = 0x00404000, BSS = 0x00405000, REGION = 0x1000;
const HEAP = 0x00406000, HEAP_SIZE = 0x40000;
const STACK_TOP = 0x7ffc0000, STACK_SIZE = 0x10000;
const MAX_STEPS = 3000, MAX_DEPTH = 120, MAX_OUTPUT = 20000, MAX_EVAL_NODES = 400;

type Region = 'stack' | 'data' | 'bss' | 'rodata' | 'heap';
interface Obj {
  id: number; name: string; addr: number; size: number; t: CType;
  region: Region; live: boolean; init: boolean;
  kind: VarView['kind']; frameId: number | null; isConst?: boolean; register?: boolean;
  /** a malloc block that has not been given an element type yet */
  untyped?: boolean; freedLine?: number;
}
/** bigint for integers and pointers, number for float and double, XF (exact) for long double */
type Num = bigint | number | XF;
interface Val { t: CType; v: Num }
interface LVal { addr: number; t: CType; obj?: Obj; name: string }
interface Frame { id: number; func: string; callLine: number | null; scopes: Map<string, Obj>[]; spAtEntry: number; params: Obj[]; argText: string }

class RuntimeError extends Error { constructor(public line: number, msg: string) { super(msg); } }
class StepLimit extends Error {}
class Exit extends Error { constructor(public code: bigint) { super('exit'); } }
type Flow = 'normal' | 'break' | 'continue' | { ret: Val | null };

const isInt = (t: CType) => t.k === 'int';
const isPtr = (t: CType) => t.k === 'ptr';
const isFlt = (t: CType) => t.k === 'flt';
const isArith = (t: CType) => t.k === 'int' || t.k === 'flt';
const big = (v: Num): bigint => typeof v === 'bigint' ? v : typeof v === 'number' ? BigInt(Math.trunc(v)) : ldTrunc(v);
const dbl = (v: Num): number => typeof v === 'number' ? v : typeof v === 'bigint' ? Number(v) : ldToDouble(v);
const isLD = (t: CType) => t.k === 'flt' && t.size === 16;
/** any arithmetic value as an exact long double */
const ld = (v: Num): XF => typeof v === 'object' ? v : typeof v === 'number' ? ldFromDouble(v) : ldFromInt(v);
const addrOf = (v: Num): number => Number(BigInt.asUintN(64, big(v)));
const fround = (x: number, size: number) => size === 4 ? Math.fround(x) : x;
const target = (t: CType): CType => (t as { to: CType }).to;

/** the value of v reduced to the width and signedness of t (two's complement, as C17 6.3.1.3 gives for unsigned) */
function wrap(v: bigint, t: CType): bigint {
  if (t.k === 'ptr') return BigInt.asUintN(64, v);
  if (t.k !== 'int') return v;
  if (t.bool) return v !== 0n ? 1n : 0n;
  const bits = t.size * 8;
  return t.signed ? BigInt.asIntN(bits, v) : BigInt.asUintN(bits, v);
}
const minOf = (t: CType & { k: 'int' }) => t.bool ? 0n : t.signed ? -(1n << BigInt(t.size * 8 - 1)) : 0n;
const maxOf = (t: CType & { k: 'int' }) => t.bool ? 1n : t.signed ? (1n << BigInt(t.size * 8 - 1)) - 1n : (1n << BigInt(t.size * 8)) - 1n;

/** integer conversion rank (C17 6.3.1.1), for the LP64 types the simulator knows */
function rank(t: CType & { k: 'int' }): number {
  if (t.bool) return 0;
  if (t.size < 8) return t.size === 1 ? 1 : t.size === 2 ? 2 : 3;
  return /long long/.test(t.name) ? 5 : 4;
}
/** integer promotions: _Bool, char and short become int */
function promote(t: CType): CType {
  if (t.k === 'int' && (t.size < 4 || t.bool)) return T.int;
  if (t.k === 'int' && t.enumerators) return t.signed ? T.int : T.uint;   // an enum acts as its underlying type
  return t;
}
function unsignedOf(t: CType & { k: 'int' }): CType {
  if (/^int\d+_t$|^intptr_t$/.test(t.name)) return { ...t, signed: false, name: 'u' + t.name };
  return { ...t, signed: false, name: t.name === 'ssize_t' || t.name === 'ptrdiff_t' ? 'unsigned long' : `unsigned ${t.name}` };
}
/** the usual arithmetic conversions (C17 6.3.1.8) */
function common(a: CType, b: CType): CType {
  if (isFlt(a) || isFlt(b)) {
    const sa = isFlt(a) ? sizeOf(a) : 0, sb = isFlt(b) ? sizeOf(b) : 0;
    return sa >= sb ? a : b;
  }
  const pa = promote(a) as CType & { k: 'int' }, pb = promote(b) as CType & { k: 'int' };
  if (pa.k !== 'int' || pb.k !== 'int') return T.int;
  if (pa.signed === pb.signed) return rank(pa) >= rank(pb) ? pa : pb;
  const [u, s] = pa.signed ? [pb, pa] : [pa, pb];
  if (rank(u) >= rank(s)) return u;
  if (s.size > u.size) return s;
  return unsignedOf(s);
}

export function hex(n: number | bigint, width = 0): string {
  return '0x' + n.toString(16).padStart(width, '0');
}

function cEscape(s: string): string {
  return s.replace(/[\\"\n\t\r\0]/g, c => ({ '\\': '\\\\', '"': '\\"', '\n': '\\n', '\t': '\\t', '\r': '\\r', '\0': '\\0' } as Record<string, string>)[c]);
}
function charDesc(v: Num): string {
  const c = Number(BigInt.asUintN(8, big(v)));
  if (c === 0) return "'\\0'";
  if (c === 10) return "'\\n'";
  if (c === 9) return "'\\t'";
  if (c >= 32 && c < 127) return `'${String.fromCharCode(c)}'`;
  return '';
}

const P = (to: CType): CType => ({ k: 'ptr', to });
const CHARP = P(T.char), VOIDP = P(T.void);
/** library functions the simulator implements itself (educational implementations, not glibc's code) */
const BUILTINS: Record<string, { ret: CType; header: string; params?: CType[] }> = {
  printf: { ret: T.int, header: 'stdio.h' }, sprintf: { ret: T.int, header: 'stdio.h' }, snprintf: { ret: T.int, header: 'stdio.h' },
  scanf: { ret: T.int, header: 'stdio.h' }, sscanf: { ret: T.int, header: 'stdio.h' }, getchar: { ret: T.int, header: 'stdio.h', params: [] },
  putchar: { ret: T.int, header: 'stdio.h', params: [T.int] }, puts: { ret: T.int, header: 'stdio.h', params: [CHARP] },
  strlen: { ret: T.ulong, header: 'string.h', params: [CHARP] }, strcmp: { ret: T.int, header: 'string.h', params: [CHARP, CHARP] },
  strncmp: { ret: T.int, header: 'string.h', params: [CHARP, CHARP, T.ulong] }, strcpy: { ret: CHARP, header: 'string.h', params: [CHARP, CHARP] },
  strncpy: { ret: CHARP, header: 'string.h', params: [CHARP, CHARP, T.ulong] }, strcat: { ret: CHARP, header: 'string.h', params: [CHARP, CHARP] },
  memset: { ret: VOIDP, header: 'string.h', params: [VOIDP, T.int, T.ulong] }, memcpy: { ret: VOIDP, header: 'string.h', params: [VOIDP, VOIDP, T.ulong] },
  memmove: { ret: VOIDP, header: 'string.h', params: [VOIDP, VOIDP, T.ulong] }, memcmp: { ret: T.int, header: 'string.h', params: [VOIDP, VOIDP, T.ulong] },
  abs: { ret: T.int, header: 'stdlib.h', params: [T.int] }, labs: { ret: T.long, header: 'stdlib.h', params: [T.long] }, llabs: { ret: T.llong, header: 'stdlib.h', params: [T.llong] },
  atoi: { ret: T.int, header: 'stdlib.h', params: [CHARP] }, atol: { ret: T.long, header: 'stdlib.h', params: [CHARP] },
  malloc: { ret: VOIDP, header: 'stdlib.h', params: [T.ulong] }, calloc: { ret: VOIDP, header: 'stdlib.h', params: [T.ulong, T.ulong] },
  realloc: { ret: VOIDP, header: 'stdlib.h', params: [VOIDP, T.ulong] }, free: { ret: T.void, header: 'stdlib.h', params: [VOIDP] },
  exit: { ret: T.void, header: 'stdlib.h', params: [T.int] },
  sqrt: { ret: T.double, header: 'math.h', params: [T.double] }, pow: { ret: T.double, header: 'math.h', params: [T.double, T.double] },
  fabs: { ret: T.double, header: 'math.h', params: [T.double] }, floor: { ret: T.double, header: 'math.h', params: [T.double] },
  ceil: { ret: T.double, header: 'math.h', params: [T.double] }, fmod: { ret: T.double, header: 'math.h', params: [T.double, T.double] },
  round: { ret: T.double, header: 'math.h', params: [T.double] },
  toupper: { ret: T.int, header: 'ctype.h', params: [T.int] }, tolower: { ret: T.int, header: 'ctype.h', params: [T.int] },
  isdigit: { ret: T.int, header: 'ctype.h', params: [T.int] }, isalpha: { ret: T.int, header: 'ctype.h', params: [T.int] },
  isalnum: { ret: T.int, header: 'ctype.h', params: [T.int] }, isspace: { ret: T.int, header: 'ctype.h', params: [T.int] },
  isupper: { ret: T.int, header: 'ctype.h', params: [T.int] }, islower: { ret: T.int, header: 'ctype.h', params: [T.int] },
};

export class Interpreter {
  prog!: Program;
  mem = new Map<number, number>(); // address -> byte
  objs: Obj[] = [];
  frames: Frame[] = [];
  globalsScope = new Map<string, Obj>();
  statics = new Map<string, Obj>(); // key func::name
  literals = new Map<string, Obj>();
  sp = STACK_TOP;
  dataTop = DATA; bssTop = BSS; roTop = RODATA; heapTop = HEAP;
  nextId = 1; nextFrameId = 1; heapBlocks = 0;
  out = '';
  snaps: Snapshot[] = [];
  dirty = new Set<number>();
  warnings: string[] = [];
  allWarnings: RunResult['allWarnings'] = [];
  notes: string[] = [];
  reads = new Map<string, string>();
  curLine = 0;
  rng = 0x2545f491;
  // expression trace: evStack[0] collects the full expressions of the current step
  evStack: EvalNode[][] = [[]];
  evCur: EvalNode | null = null;
  evSeq = 0; evCount = 0;
  /** objects modified since the last sequence point (for unsequenced-modification diagnostics) */
  seqWrites = new Map<number, string>();

  /** standard input for scanf and getchar, and how much of it has been read */
  private stdinPos = 0;
  private fmtViews: FmtView[] = [];
  constructor(private src: string, private stdin = '') {}

  // ---------------- memory ----------------
  private garbage(): number { // deterministic pseudo-random "previous stack contents"
    this.rng ^= this.rng << 13; this.rng ^= this.rng >>> 17; this.rng ^= this.rng << 5;
    return (this.rng >>> 0) & 0xff;
  }
  private regionOf(addr: number): Region | null {
    if (addr >= RODATA && addr < RODATA + REGION) return 'rodata';
    if (addr >= DATA && addr < DATA + REGION) return 'data';
    if (addr >= BSS && addr < BSS + REGION) return 'bss';
    if (addr >= HEAP && addr < HEAP + HEAP_SIZE) return 'heap';
    if (addr >= STACK_TOP - STACK_SIZE && addr < STACK_TOP) return 'stack';
    return null;
  }
  private objAt(addr: number, size = 1): Obj | undefined {
    for (let i = this.objs.length - 1; i >= 0; i--) {
      const o = this.objs[i];
      if (o.live && addr >= o.addr && addr + size <= o.addr + o.size) return o;
    }
    return undefined;
  }
  /** the object (live or not) whose bytes include addr */
  private objNear(addr: number): Obj | undefined {
    for (let i = this.objs.length - 1; i >= 0; i--) { const o = this.objs[i]; if (addr >= o.addr && addr < o.addr + Math.max(1, o.size)) return o; }
    return undefined;
  }
  /** Both addresses lie in one object, counting its one-past-the-end address (C17 6.5.6p9, 6.5.8p5). */
  private sameObject(x: number, y: number): boolean {
    return this.objs.some(o => x >= o.addr && x <= o.addr + o.size && y >= o.addr && y <= o.addr + o.size);
  }
  private checkAccess(addr: number, size: number, write: boolean) {
    const reg = this.regionOf(addr);
    if (addr === 0) throw new RuntimeError(this.curLine, 'Segmentation fault (simulated): dereferenced a NULL pointer. Address 0 is never mapped, so the CPU raises a page fault and the kernel sends SIGSEGV.');
    if (!reg || this.regionOf(addr + size - 1) !== reg) throw new RuntimeError(this.curLine, `Segmentation fault (simulated): address ${hex(addr)} is not mapped in this process.`);
    if (write && reg === 'rodata') throw new RuntimeError(this.curLine, `Segmentation fault (simulated): attempted to write to read-only memory at ${hex(addr)} (.rodata holds string literals and is mapped read-only).`);
    const o = this.objAt(addr, size);
    if (!o) {
      const near = this.objNear(addr);
      if (near && !near.live && near.region === 'heap') {
        this.warn(`Use after free: ${write ? 'write to' : 'read from'} ${hex(addr)} inside ${near.name}, which was freed at line ${near.freedLine}. This is undefined behavior; AddressSanitizer reports it as heap-use-after-free.`);
      } else if (near && !near.live) {
        this.warn(`${write ? 'Write to' : 'Read from'} ${hex(addr)} which belonged to '${near.name}', whose lifetime has ended (undefined behavior).`);
      } else if (near && addr + size > near.addr + near.size) {
        this.warn(`${write ? 'Write' : 'Read'} of ${size} byte(s) at ${hex(addr)} runs past the end of '${near.name}' (${near.size} bytes): out-of-bounds access, undefined behavior.`);
      } else {
        this.warn(`${write ? 'Write to' : 'Read from'} ${hex(addr)} is outside every live object — undefined behavior. Real programs may silently corrupt data here.`);
      }
    }
    return o;
  }
  private rawWrite(addr: number, t: CType, v: Num) {
    const size = sizeOf(t);
    // long double: 10 bytes of x87 format, then 6 bytes of padding (written as zeros here)
    let b = isLD(t) ? ldToX87(ld(v)) : t.k === 'flt' ? floatBits(dbl(v), t.size as 4 | 8) : BigInt.asUintN(size * 8, big(v));
    for (let i = 0; i < size; i++) { this.mem.set(addr + i, Number(b & 0xffn)); b >>= 8n; }
  }
  /** an object's bytes as one little-endian integer; a struct value is carried this way */
  private rawRead(addr: number, t: CType): Num {
    const size = sizeOf(t);
    let b = 0n;
    for (let i = size - 1; i >= 0; i--) b = (b << 8n) | BigInt(this.mem.get(addr + i) ?? 0);
    return fromBits(b, t);
  }
  private store(lv: LVal, v: Num) {
    if (lv.obj?.isConst && lv.obj.init) throw new RuntimeError(this.curLine, `error: assignment of read-only variable '${lv.obj.name}' (it is declared const). gcc rejects this at compile time.`);
    const o = this.checkAccess(lv.addr, sizeOf(lv.t), true);
    this.rawWrite(lv.addr, lv.t, v);
    if (o) { o.init = true; this.dirty.add(o.addr); }
    this.retype(lv.t, v);
  }
  /** a malloc block takes the element type of the first pointer it is stored in */
  private retype(t: CType, v: Num) {
    if (t.k !== 'ptr' || target(t).k === 'void') return;
    const h = this.objs.find(x => x.untyped && x.live && x.addr === addrOf(v));
    const et = target(t); const es = sizeOf(et);
    if (h && et.k === 'struct' && h.size === es) { h.t = et; h.untyped = false; }
    else if (h && et.k !== 'arr' && es > 0 && h.size % es === 0) { h.t = { k: 'arr', of: et, len: h.size / es }; h.untyped = false; }
  }
  private load(lv: LVal): Num {
    const o = this.checkAccess(lv.addr, sizeOf(lv.t), false);
    if (o && !o.init && (o.region === 'stack' || o.region === 'heap')) {
      this.warn(o.region === 'heap'
        ? `Reading ${o.name} before anything was stored in it: malloc does not clear memory, so the value is indeterminate.`
        : `Reading '${o.name}' before it was given a value. Its contents are indeterminate (leftover bytes from earlier stack use) — the simulator shows those leftover bytes.`);
      o.init = true; // warn once
    }
    return this.rawRead(lv.addr, lv.t);
  }
  private allocObj(name: string, t: CType, region: Region, kind: Obj['kind']): Obj {
    const size = Math.max(1, sizeOf(t)); const al = alignOf(t);
    let addr: number;
    if (region === 'stack') {
      this.sp = Math.floor((this.sp - size) / al) * al;
      if (this.sp < STACK_TOP - STACK_SIZE + 64) throw new RuntimeError(this.curLine, 'Stack overflow (simulated): the stack region is exhausted. Real programs receive SIGSEGV when they run past the stack guard page.');
      addr = this.sp;
      for (let i = 0; i < size; i++) this.mem.set(addr + i, this.garbage());
    } else if (region === 'heap') {
      // illustrative: 16-byte aligned blocks, each after a 16-byte header, like glibc's malloc chunks
      addr = Math.ceil((this.heapTop + 16) / 16) * 16; this.heapTop = addr + size;
      if (this.heapTop > HEAP + HEAP_SIZE) throw new RuntimeError(this.curLine, 'out of simulated heap memory');
      for (let i = 0; i < size; i++) this.mem.set(addr + i, this.garbage());
    } else {
      const top = region === 'data' ? 'dataTop' : region === 'bss' ? 'bssTop' : 'roTop';
      addr = Math.ceil(this[top] / al) * al; this[top] = addr + size;
      for (let i = 0; i < size; i++) this.mem.set(addr + i, 0);
    }
    const o: Obj = { id: this.nextId++, name, addr, size, t, region, live: true, init: region !== 'stack' && region !== 'heap', kind, frameId: this.frames.length ? this.top().id : null };
    this.objs.push(o);
    return o;
  }
  private literal(s: string): Obj {
    let o = this.literals.get(s);
    if (!o) {
      o = this.allocObj(`"${cEscape(s)}"`, { k: 'arr', of: T.char, len: s.length + 1 }, 'rodata', 'literal');
      for (let i = 0; i < s.length; i++) this.mem.set(o.addr + i, s.charCodeAt(i) & 0xff);
      this.mem.set(o.addr + s.length, 0);
      this.literals.set(s, o);
    }
    return o;
  }

  private warn(msg: string) {
    if (this.evCur && !this.evCur.ub) this.evCur.ub = msg;
    if (!this.warnings.includes(msg)) {
      this.warnings.push(msg);
      this.allWarnings.push({ step: this.snaps.length, line: this.curLine, message: msg });
    }
  }
  private note(msg: string) {
    this.notes.push(msg);
    if (this.evCur) this.evCur.note = this.evCur.note ? `${this.evCur.note} ${msg}` : msg;
  }
  private top() { return this.frames[this.frames.length - 1]; }

  // ---------------- views ----------------
  private describeAddr(addr: number): string {
    if (addr === 0) return 'NULL';
    const o = this.objNear(addr);
    if (!o) return 'not a known object';
    const off = addr - o.addr;
    const dead = o.live ? '' : o.region === 'heap' ? ' — DANGLING: that block was freed' : ' — DANGLING: that object no longer exists';
    const path = pathAt(o.t, off);
    if (path !== null) return `&${o.name}${path}${dead}`;
    return `${o.name} + ${off} bytes${dead}`;
  }
  formatVal(t: CType, v: Num): string {
    if (t.k === 'struct' || t.k === 'arr') return this.formatAgg(t, big(v));
    if (t.k === 'ptr') return big(v) === 0n ? 'NULL' : hex(big(v));
    if (isLD(t)) return ldShortest(ld(v));
    if (t.k === 'flt') return shortest(dbl(v), t.size as 4 | 8);
    if (t.k === 'int' && t.size === 1 && !t.bool) { const c = charDesc(v); return c ? `${v} ${c}` : String(v); }
    if (t.k === 'int' && t.enumerators) { const n = t.enumerators.find(([, x]) => x === big(v)); return n ? `${v} (${n[0]})` : String(v); }
    return String(v);
  }
  /** a struct or array value from its bytes, as gdb prints it: {x = 1, y = 2} */
  private formatAgg(t: CType, b: bigint): string {
    const part = (off: number, ft: CType) => fromBits((b >> BigInt(off * 8)) & ((1n << BigInt(sizeOf(ft) * 8)) - 1n), ft);
    if (t.k === 'struct') return `{${t.fields.map(f => `${f.name} = ${this.formatVal(f.t, part(f.offset, f.t))}`).join(', ')}}`;
    if (t.k === 'arr') {
      if (t.of.k === 'int' && t.of.size === 1 && !t.of.bool) {
        let s = ''; for (let i = 0; i < t.len; i++) { const c = Number(BigInt.asUintN(8, big(part(i, t.of)))); if (c === 0) break; s += c >= 32 && c < 127 ? String.fromCharCode(c) : `\\x${c.toString(16)}`; }
        return `"${s}"`;
      }
      return `{${Array.from({ length: t.len }, (_, i) => this.formatVal(t.of, part(i * sizeOf(t.of), t.of))).join(', ')}}`;
    }
    return this.formatVal(t, fromBits(b, t));
  }
  /** struct members for the diagrams, in the same shape gdb's members have in Real mode */
  private fieldsOf(addr: number, t: CType & { k: 'struct' }): FieldView[] {
    return t.fields.map(f => {
      const v = this.rawRead(addr + f.offset, f.t);
      const fv: FieldView = { name: f.name, type: typeName(f.t), offset: f.offset, size: sizeOf(f.t), display: this.formatVal(f.t, v) };
      if (f.t.k === 'ptr') fv.pointsTo = addrOf(v);
      return fv;
    });
  }
  private view(o: Obj): VarView {
    const bytes: number[] = [];
    for (let i = 0; i < o.size; i++) bytes.push(this.mem.get(o.addr + i) ?? 0);
    let display: string; let elements: string[] | undefined; let pointsTo: number | undefined; let pointsToDesc: string | undefined;
    if (o.t.k === 'arr') {
      const et = o.t.of; const es = sizeOf(et);
      elements = [];
      for (let i = 0; i < o.t.len; i++) {
        if (et.k === 'arr') elements.push(`{${Array.from({ length: et.len }, (_, j) => this.formatVal(et.of, this.rawRead(o.addr + i * es + j * sizeOf(et.of), et.of))).join(', ')}}`);
        else elements.push(this.formatVal(et, this.rawRead(o.addr + i * es, et)));
      }
      if (et.k === 'int' && et.size === 1 && !et.bool) {
        let s = ''; for (let i = 0; i < o.t.len; i++) { const b = bytes[i]; s += b === 0 ? '\\0' : b >= 32 && b < 127 ? String.fromCharCode(b) : `\\x${b.toString(16)}`; }
        display = `"${s}"`;
      } else display = `{${elements.join(', ')}}`;
    } else {
      const v = this.rawRead(o.addr, o.t);
      display = this.formatVal(o.t, v);
      if (o.t.k === 'ptr') { pointsTo = addrOf(v); pointsToDesc = this.describeAddr(pointsTo); }
    }
    if (!o.init) display = `? (uninitialized: ${display})`;
    const fields = o.t.k === 'struct' ? this.fieldsOf(o.addr, o.t) : undefined;
    return { name: o.name, type: typeName(o.t), addr: o.addr, size: o.size, bytes, display, region: o.region, initialized: o.init, isPointer: o.t.k === 'ptr', pointsTo, pointsToDesc, elements, kind: o.kind, ...(fields ? { fields } : {}) };
  }
  private snap(kind: Snapshot['kind'], line: number, explanation: string, error?: string) {
    if (this.snaps.length >= MAX_STEPS) throw new StepLimit();
    const frames: FrameView[] = this.frames.map(f => ({
      id: f.id, func: f.func, callLine: f.callLine, args: f.argText,
      vars: this.objs.filter(o => o.live && o.frameId === f.id && o.region === 'stack').map(o => this.view(o)),
    }));
    const globals = this.objs.filter(o => o.live && o.region !== 'stack').map(o => this.view(o));
    const fr = this.top();
    const evals = this.evStack.length === 1 ? this.evStack[0].splice(0) : [];
    this.snaps.push({
      step: this.snaps.length, line, kind, func: fr ? fr.func : '(startup)',
      caller: this.frames.length > 1 ? this.frames[this.frames.length - 2].func : null,
      depth: this.frames.length, explanation, frames, globals, output: utf8(this.out),
      changed: [...this.dirty], warnings: [...this.warnings], error,
      ...(evals.length ? { evals } : {}),
      ...(this.fmtViews.length ? { fmt: this.fmtViews.splice(0) } : {}),
    });
    this.dirty.clear(); this.warnings = []; this.notes = []; this.reads.clear();
    this.evSeq = 0; this.evCount = 0; this.seqWrites.clear();
  }
  /** C17 6.5p2: two side effects on the same object with no sequence point between them are undefined */
  private sideEffect(lv: LVal, src: string) {
    const prev = this.seqWrites.get(lv.addr);
    if (prev !== undefined) this.warn(`'${prev}' and '${src}' both modify ${lv.name} with no sequence point between them: unsequenced modification, undefined behavior (C17 6.5p2). gcc warns with -Wsequence-point.`);
    this.seqWrites.set(lv.addr, src);
  }

  // ---------------- scopes ----------------
  private lookup(name: string, line: number): Obj {
    const f = this.top();
    if (f) for (let i = f.scopes.length - 1; i >= 0; i--) { const o = f.scopes[i].get(name); if (o) return o; }
    const g = this.globalsScope.get(name);
    if (g) return g;
    if (this.prog.globals.some(d => d.name === name && d.storage === 'extern')) throw new RuntimeError(line, `undefined reference to '${name}': it is declared extern but no file defines it (a linker error with gcc)`);
    throw new RuntimeError(line, `'${name}' undeclared (first use in this function)`);
  }
  private isDeclared(name: string): boolean {
    const f = this.top();
    return !!(f && f.scopes.some(sc => sc.has(name))) || this.globalsScope.has(name);
  }
  private pushScope() { this.top().scopes.push(new Map()); return this.sp; }
  private popScope(savedSp: number) {
    // a `finally` can run while a runtime error unwinds out of a callee whose frame is still on top:
    // there may be no scope left to pop, and the error being reported must not be replaced by a crash here
    const sc = this.top()?.scopes.pop();
    sc?.forEach(o => { if (o.region === 'stack') o.live = false; });
    this.sp = savedSp;
  }

  // ---------------- static types (sizeof does not evaluate its operand) ----------------
  private typeOf(e: Expr): CType {
    const decay = (t: CType): CType => t.k === 'arr' ? P(t.of) : t;
    switch (e.e) {
      case 'num': case 'fnum': return e.t;
      case 'str': return { k: 'arr', of: T.char, len: e.v.length + 1 };
      case 'id': if (!this.isDeclared(e.name) && e.name === 'NULL') return VOIDP; return this.lookup(e.name, e.line).t;
      case 'index': { const a = decay(this.typeOf(e.a)); const b = decay(this.typeOf(e.i)); return a.k === 'ptr' ? a.to : b.k === 'ptr' ? b.to : T.int; }
      case 'un': {
        const a = this.typeOf(e.a);
        if (e.op === '*') { const d = decay(a); return d.k === 'ptr' ? d.to : T.int; }
        if (e.op === '&') return P(a);
        if (e.op === '!') return T.int;
        if (e.op === 'pre++' || e.op === 'pre--') return a;
        return isFlt(a) ? a : promote(a);
      }
      case 'post': return this.typeOf(e.a);
      case 'bin': {
        if (['==', '!=', '<', '>', '<=', '>=', '&&', '||'].includes(e.op)) return T.int;
        const a = decay(this.typeOf(e.a)), b = decay(this.typeOf(e.b));
        if (e.op === '<<' || e.op === '>>') return promote(a);
        if (a.k === 'ptr' && b.k === 'ptr') return T.long;
        if (a.k === 'ptr') return a;
        if (b.k === 'ptr') return b;
        return common(a, b);
      }
      case 'assign': return this.typeOf(e.a);
      case 'cond': { const a = decay(this.typeOf(e.a)), b = decay(this.typeOf(e.b)); return isArith(a) && isArith(b) ? common(a, b) : a; }
      case 'cast': return e.t;
      case 'sizeofT': case 'sizeofE': return T.ulong;
      case 'comma': return decay(this.typeOf(e.b));
      case 'call': return this.prog.funcs.get(e.name)?.ret ?? BUILTINS[e.name]?.ret ?? T.int;
      case 'member': { const a = this.typeOf(e.a); const st = e.arrow ? (a.k === 'ptr' ? a.to : a) : a; return st.k === 'struct' ? st.fields.find(f => f.name === e.name)?.t ?? T.int : T.int; }
    }
  }
  /** the member named by e in struct type st (the semantic pass has checked it exists) */
  private member(st: CType, e: Expr & { e: 'member' }) {
    if (st.k !== 'struct') throw new RuntimeError(e.line, `request for member '${e.name}' in something not a structure`);
    const f = st.fields.find(x => x.name === e.name);
    if (!f) throw new RuntimeError(e.line, `'${typeName(st)}' has no member named '${e.name}'`);
    return f;
  }

  // ---------------- expressions ----------------
  private lval(e: Expr): LVal {
    switch (e.e) {
      case 'id': { const o = this.lookup(e.name, e.line); return { addr: o.addr, t: o.t, obj: o, name: o.name }; }
      case 'index': {
        let base = this.rval(e.a); let idx = this.rval(e.i);
        if (!isPtr(base.t) && isPtr(idx.t)) [base, idx] = [idx, base];        // i[arr] is arr[i]
        if (!isPtr(base.t)) throw new RuntimeError(e.line, 'subscripted value is neither array nor pointer');
        if (!isInt(idx.t)) throw new RuntimeError(e.line, 'array subscript is not an integer');
        const et = target(base.t); const i = big(idx.v);
        const o = e.a.e === 'id' ? this.lookup(e.a.name, e.line) : undefined;
        if (o && o.t.k === 'arr' && (i < 0n || i >= BigInt(o.t.len))) {
          const victim = this.objAt(addrOf(base.v) + Number(i) * sizeOf(et), sizeOf(et));
          this.warn(`Out-of-bounds: ${o.name}[${i}] — '${o.name}' only has indexes 0..${o.t.len - 1}. This is undefined behavior${victim ? `; in this simulated memory layout it touches '${victim.name}'` : ''}.`);
        }
        return { addr: addrOf(big(base.v) + i * BigInt(sizeOf(et))), t: et, name: `${e.a.src}[${i}]` };
      }
      case 'un':
        if (e.op === '*') {
          const p = this.rval(e.a);
          if (!isPtr(p.t)) throw new RuntimeError(e.line, "invalid type argument of unary '*' (have '" + typeName(p.t) + "')");
          if (target(p.t).k === 'void') throw new RuntimeError(e.line, `dereferencing a 'void *' pointer: cast it to a pointer to a real type first`);
          return { addr: addrOf(p.v), t: target(p.t), name: `*${e.a.src}` };
        }
    }
    if (e.e === 'member' && (e.arrow || isLvalue(e.a))) {
      let base: number, st: CType;
      if (e.arrow) {
        const p = this.rval(e.a);
        st = target(p.t); base = addrOf(p.v);
        if (base === 0) throw new RuntimeError(e.line, `Segmentation fault (simulated): '${e.src}' follows a NULL pointer. ${e.a.src} is NULL, so ${e.a.src}->${e.name} reads address 0 + ${this.member(st, e).offset}, which is never mapped; the kernel sends SIGSEGV.`);
      } else { const lv = this.lval(e.a); st = lv.t; base = lv.addr; }
      const f = this.member(st, e);
      this.note((st as { union?: boolean }).union
        ? `${e.src}: every member of ${typeName(st)} starts at offset 0 and shares the same ${sizeOf(st)} bytes, so '${f.name}' reads or writes the bytes at ${hex(base)} as ${typeName(f.t)}`
        : `${e.src}: member '${f.name}' is at offset ${f.offset} in ${typeName(st)}, so its address is ${hex(base)} + ${f.offset} = ${hex(base + f.offset)}`);
      return { addr: base + f.offset, t: f.t, name: e.src };
    }
    throw new RuntimeError(e.line, `lvalue required: '${e.src}' is not something you can assign to or take the address of`);
  }
  private decay(lv: LVal): Val {
    if (lv.t.k === 'arr') return { t: P(lv.t.of), v: BigInt(lv.addr) };
    return { t: lv.t, v: this.load(lv) };
  }
  private truth(v: Val) { return isLD(v.t) ? !ldIsZero(ld(v.v)) : isFlt(v.t) ? dbl(v.v) !== 0 : big(v.v) !== 0n; }
  /** convert a value to type t (C17 6.3); `why` collects what happened, for the diagrams */
  private convert(v: Val, t: CType): Val {
    if (t.k === 'void') return { t, v: 0n };
    if (isLD(t)) return { t, v: isFlt(v.t) ? ld(v.v) : ldFromInt(big(v.v)) };
    if (t.k === 'flt' && isLD(v.t)) return { t, v: t.size === 4 ? ldToFloat(ld(v.v)) : ldToDouble(ld(v.v)) };
    if (t.k === 'flt') {
      const x = isFlt(v.t) ? dbl(v.v) : Number(big(v.v));
      return { t, v: fround(x, t.size) };
    }
    if (t.k === 'int' && t.bool) return { t, v: this.truth(v) ? 1n : 0n };
    if (isLD(v.t)) {
      const x = ld(v.v);
      if (x.sp) { this.warn(`Converting ${ldShortest(x)} to ${typeName(t)}: the value cannot be represented, which is undefined behavior (C17 6.3.1.4).`); return { t, v: t.k === 'int' && t.signed ? minOf(t) : 0n }; }
      const tr = ldTrunc(x);
      if (t.k === 'int' && (tr < minOf(t) || tr > maxOf(t))) this.warn(`Converting ${ldShortest(x)} to ${typeName(t)}: after dropping the fraction the value ${tr} is out of range, which is undefined behavior (C17 6.3.1.4).`);
      return { t, v: wrap(tr, t) };
    }
    if (isFlt(v.t)) {
      const x = dbl(v.v);
      if (!Number.isFinite(x)) { this.warn(`Converting ${shortest(x, 8)} to ${typeName(t)}: the value cannot be represented, which is undefined behavior (C17 6.3.1.4).`); return { t, v: t.k === 'int' && t.signed ? minOf(t) : 0n }; }
      const tr = BigInt(Math.trunc(x));
      if (t.k === 'int' && (tr < minOf(t) || tr > maxOf(t))) this.warn(`Converting ${shortest(x, 8)} to ${typeName(t)}: after dropping the fraction the value ${tr} is out of range, which is undefined behavior (C17 6.3.1.4).`);
      return { t, v: wrap(tr, t) };
    }
    return { t, v: wrap(big(v.v), t) };
  }
  private conv(what: string, v: Val, t: CType, why: string) {
    const nv = this.convert(v, t);
    if (this.evCur && typeName(v.t) !== typeName(t)) {
      (this.evCur.conv ??= []).push({ what, from: typeName(v.t), to: typeName(t), before: this.formatVal(v.t, v.v), after: this.formatVal(t, nv.v), why });
    }
    return nv;
  }

  private arith(op: string, a: Val, b: Val, e: Expr & { a: Expr; b: Expr }): Val {
    const sa = e.a.src, sb = e.b.src;
    // pointer arithmetic
    if (isPtr(a.t) || isPtr(b.t)) {
      if (op === '+' || op === '-') {
        if (isPtr(a.t) && isPtr(b.t) && op === '-') {
          const es = BigInt(Math.max(1, sizeOf(target(a.t))));
          if (!this.sameObject(addrOf(a.v), addrOf(b.v))) this.warn(`'${e.src}': subtracting pointers into different objects is undefined behavior (C17 6.5.6).`);
          this.note(`pointer subtraction: (${hex(big(a.v))} − ${hex(big(b.v))}) / ${es} bytes per element = ${(big(a.v) - big(b.v)) / es} elements`);
          return { t: T.long, v: (big(a.v) - big(b.v)) / es };
        }
        if (isPtr(a.t) && isPtr(b.t)) throw new RuntimeError(e.line, `invalid operands to binary + (two pointers cannot be added)`);
        const [p, n] = isPtr(a.t) ? [a, b] : [b, a];
        if (!isInt(n.t)) throw new RuntimeError(e.line, `invalid operands to binary ${op}: a pointer can only be offset by an integer`);
        const es = sizeOf(target(p.t));
        if (target(p.t).k === 'void') this.note('arithmetic on void * is a GNU extension: gcc counts it in bytes');
        const r = BigInt.asUintN(64, op === '+' ? big(p.v) + big(n.v) * BigInt(es) : big(p.v) - big(n.v) * BigInt(es));
        const o = this.objNear(addrOf(p.v));
        if (o && o.live && (Number(r) < o.addr || Number(r) > o.addr + o.size)) this.warn(`'${e.src}' points outside '${o.name}' (and not just one past its end): pointer arithmetic outside an array is undefined behavior (C17 6.5.6).`);
        this.note(`pointer arithmetic: ${hex(big(p.v))} ${op} ${n.v} × ${es} bytes (sizeof ${typeName(target(p.t))}) = ${hex(r)}`);
        return { t: p.t, v: r };
      }
      if (['==', '!=', '<', '>', '<=', '>='].includes(op)) {
        if (!['==', '!='].includes(op) && isPtr(a.t) && isPtr(b.t) && !this.sameObject(addrOf(a.v), addrOf(b.v))) this.warn(`'${e.src}': ordering pointers into different objects is undefined behavior (C17 6.5.8).`);
        return { t: T.int, v: cmp(op, big(a.v), big(b.v)) ? 1n : 0n };
      }
      throw new RuntimeError(e.line, `invalid operands to binary ${op} (have '${typeName(a.t)}' and '${typeName(b.t)}')`);
    }
    if (['%', '&', '|', '^', '<<', '>>'].includes(op) && (isFlt(a.t) || isFlt(b.t)))
      throw new RuntimeError(e.line, `error: invalid operands to binary ${op} (have '${typeName(a.t)}' and '${typeName(b.t)}'): ${op} needs integer operands. gcc rejects this at compile time.`);
    if (op === '<<' || op === '>>') {
      const lt = promote(a.t) as CType & { k: 'int' };
      const av = this.conv(sa, a, lt, 'integer promotion: operands narrower than int are widened to int first');
      this.conv(sb, b, promote(b.t), 'integer promotion of the shift count');
      const bits = lt.size * 8; const n = big(b.v);
      if (n < 0n || n >= BigInt(bits)) this.warn(`Shift count ${n} is negative or >= the width of ${typeName(lt)} (${bits} bits): undefined behavior. x86-64 uses only the low ${bits === 64 ? 6 : 5} bits of the count, so the simulator shifts by ${n & BigInt(bits - 1)}.`);
      const k = n & BigInt(bits - 1);
      const x = big(av.v);
      if (op === '<<' && lt.signed && x < 0n) this.warn('Left-shifting a negative signed value is undefined behavior (C17 6.5.7).');
      const exact = op === '<<' ? x << k : x >> k;
      const res = wrap(exact, lt);
      if (op === '<<' && lt.signed && x >= 0n && res !== exact) this.warn(`'${e.src}': the result ${exact} does not fit in ${typeName(lt)} — shifting a 1 into or past the sign bit of a signed type is undefined behavior. Use an unsigned operand (for example 1u << 31).`);
      if (op === '<<' && !lt.signed && res !== exact) this.note(`bits shifted past bit ${bits - 1} are discarded (well defined for unsigned types)`);
      if (op === '>>' && lt.signed && x < 0n) this.note('right-shifting a negative value is implementation-defined; gcc copies the sign bit in (arithmetic shift)');
      return { t: lt, v: res };
    }
    const ct = common(a.t, b.t);
    const why = (t: CType) => isFlt(ct) ? `usual arithmetic conversions: the ${typeName(t)} operand becomes ${typeName(ct)}`
      : promote(t) === ct || typeName(promote(t)) === typeName(ct) && typeName(t) !== typeName(ct) ? 'integer promotion: operands narrower than int are widened to int'
      : `usual arithmetic conversions: both operands become ${typeName(ct)}`;
    const ca = this.conv(sa, a, ct, why(a.t)), cb = this.conv(sb, b, ct, why(b.t));
    if (['==', '!=', '<', '>', '<=', '>='].includes(op)) {
      if (isInt(ct) && !(ct as { signed: boolean }).signed && ((isInt(a.t) && big(a.v) < 0n) || (isInt(b.t) && big(b.v) < 0n)))
        this.note(`mixed signed/unsigned comparison: the negative operand is converted to ${typeName(ct)} (${big(ca.v) !== big(a.v) ? ca.v : cb.v}) before comparing`);
      const lc = isLD(ct) ? ldCmp(ld(ca.v), ld(cb.v)) : undefined;
      const r = isLD(ct) ? (lc === null ? op === '!=' : cmp(op, BigInt(lc!), 0n)) : isFlt(ct) ? cmpF(op, dbl(ca.v), dbl(cb.v)) : cmp(op, big(ca.v), big(cb.v));
      if (isFlt(ct) && (Number.isNaN(dbl(ca.v)) || Number.isNaN(dbl(cb.v)))) this.note('NaN compares unequal to everything, including itself');
      return { t: T.int, v: r ? 1n : 0n };
    }
    if (isLD(ct)) {
      const x = ld(ca.v), y = ld(cb.v);
      const f = ({ '+': ldAdd, '-': ldSub, '*': ldMul, '/': ldDiv } as Record<string, (a: XF, b: XF) => XF>)[op];
      if (!f) throw new RuntimeError(e.line, `invalid operands to binary ${op}`);
      const r = f(x, y);
      if (op === '/' && ldIsZero(y)) this.note(`floating-point division by zero gives ${ldShortest(r)} under IEEE 754 (Annex F); it does not trap`);
      this.note('long double arithmetic: the exact result is rounded once to 64 significant bits (the x87 extended format), 11 more than a double keeps');
      return { t: ct, v: r };
    }
    if (isFlt(ct)) {
      const x = dbl(ca.v), y = dbl(cb.v);
      let r: number;
      switch (op) {
        case '+': r = x + y; break; case '-': r = x - y; break; case '*': r = x * y; break;
        case '/': r = x / y; if (y === 0) this.note(`floating-point division by zero gives ${shortest(r, 8)} under IEEE 754 (Annex F); it does not trap`); break;
        default: throw new RuntimeError(e.line, `invalid operands to binary ${op}`);
      }
      const fr = fround(r, sizeOf(ct));
      if (fr !== r && Number.isFinite(r)) this.note(`the double result is rounded to the nearest float`);
      return { t: ct, v: fr };
    }
    const x = big(ca.v), y = big(cb.v);
    let r: bigint;
    switch (op) {
      case '+': r = x + y; break;
      case '-': r = x - y; break;
      case '*': r = x * y; break;
      case '/': case '%':
        if (y === 0n) throw new RuntimeError(e.line, `Floating point exception (simulated SIGFPE): integer ${op === '/' ? 'division' : 'remainder'} by zero in '${e.src}'. On x86-64 the 'div' instruction raises a divide-error exception (#DE) and the kernel sends SIGFPE.`);
        if ((ct as { signed: boolean }).signed && y === -1n && x === minOf(ct as CType & { k: 'int' })) throw new RuntimeError(e.line, `Floating point exception (simulated SIGFPE): ${x} ${op} -1 overflows ${typeName(ct)}; it is undefined behavior and the x86-64 'idiv' instruction traps (#DE).`);
        r = op === '/' ? x / y : x % y;
        if (op === '/' && x % y !== 0n) this.note(`integer division truncates toward zero: ${x} / ${y} = ${r} remainder ${x % y}`);
        break;
      case '&': r = x & y; break;
      case '|': r = x | y; break;
      case '^': r = x ^ y; break;
      default: throw new RuntimeError(e.line, `unknown operator ${op}`);
    }
    const w = wrap(r, ct);
    if ((ct as { signed: boolean }).signed && w !== r) this.warn(`Signed integer overflow in '${e.src}': the true result ${r} does not fit in ${typeName(ct)}. This is undefined behavior in C; the simulator shows the two's-complement wrap-around (${w}) that most hardware produces, but compilers may assume it never happens.`);
    if (!(ct as { signed: boolean }).signed && w !== r) this.note(`unsigned wrap-around: ${r} → ${w} (modulo 2^${sizeOf(ct) * 8}, well-defined for unsigned types)`);
    return { t: ct, v: w };
  }

  /** evaluate e and record it in the expression trace */
  rval(e: Expr): Val {
    const parentKids = this.evStack[this.evStack.length - 1];
    const node: EvalNode = { src: e.src, kind: KIND[e.e], op: opOf(e), type: '', value: '', seq: 0, kids: [] };
    const prevCur = this.evCur;
    this.evStack.push(node.kids); this.evCur = node;
    let ok = false;
    try {
      const v = this.rvalInner(e);
      node.type = typeName(v.t); node.value = v.t.k === 'void' ? '(void)' : this.formatVal(v.t, v.v);
      if (v.t.k === 'int' || v.t.k === 'ptr' || v.t.k === 'flt') {
        node.bits = isLD(v.t) ? 80 : sizeOf(v.t) * 8;
        node.pattern = (isLD(v.t) ? ldToX87(ld(v.v)) : v.t.k === 'flt' ? floatBits(dbl(v.v), v.t.size as 4 | 8) : BigInt.asUintN(node.bits, big(v.v))).toString(16);
      }
      ok = true;
      return v;
    } finally {
      this.evStack.pop(); this.evCur = prevCur;
      if (!ok && !node.ub) node.ub = 'evaluation stopped here';
      node.seq = ++this.evSeq;
      if (this.evCount++ < MAX_EVAL_NODES) parentKids.push(node);
    }
  }
  private skipped(e: Expr, why: string) {
    this.evStack[this.evStack.length - 1].push({ src: e.src, kind: 'skipped', op: '', type: '', value: '', seq: 0, kids: [], note: why });
  }

  private rvalInner(e: Expr): Val {
    switch (e.e) {
      case 'num': return { t: e.t, v: e.v };
      case 'fnum': return { t: e.t, v: e.text !== undefined ? xfFromText(e.text, 64)! : e.v };
      case 'str': { const o = this.literal(e.v); return { t: CHARP, v: BigInt(o.addr) }; }
      case 'id': {
        if (!this.isDeclared(e.name)) {
          if (e.name === 'NULL') return { t: VOIDP, v: 0n };
          if (e.name === 'true' || e.name === 'false') return { t: T.int, v: e.name === 'true' ? 1n : 0n };
        }
        const o = this.lookup(e.name, e.line);
        const v = this.decay({ addr: o.addr, t: o.t, obj: o, name: o.name });
        if (o.t.k !== 'arr') this.reads.set(o.name, this.formatVal(o.t, v.v));
        else this.note(`array-to-pointer conversion: '${o.name}' becomes a pointer to its first element (${hex(o.addr)})`);
        return v;
      }
      case 'index': { const lv = this.lval(e); const v = this.decay(lv); this.reads.set(lv.name, this.formatVal(lv.t, v.v)); return v; }
      case 'cast': {
        const a = this.rval(e.a);
        if (e.t.k === 'flt' && isPtr(a.t) || isFlt(a.t) && e.t.k === 'ptr') throw new RuntimeError(e.line, `error: cannot convert between a pointer and '${typeName(isFlt(a.t) ? a.t : e.t)}'`);
        const why = e.t.k === 'int' && e.t.bool ? 'conversion to _Bool: any non-zero value becomes 1'
          : e.t.k === 'int' && isFlt(a.t) ? 'floating to integer: the fraction is discarded (truncation toward zero)'
          : e.t.k === 'int' && !e.t.signed ? `conversion to an unsigned type keeps the value modulo 2^${e.t.size * 8} (C17 6.3.1.3)`
          : e.t.k === 'int' && isInt(a.t) && sizeOf(e.t) < sizeOf(a.t) ? `the value does not fit, so the result is implementation-defined: gcc keeps the low ${e.t.size * 8} bits`
          : e.t.k === 'flt' ? 'converted to the nearest representable floating value' : 'explicit cast';
        const r = this.conv(e.a.src, a, e.t, why);
        if (e.t.k === 'int' && isInt(a.t) && big(r.v) !== big(a.v)) this.note(`${a.v} does not fit in ${typeName(e.t)}: it becomes ${r.v}`);
        return r;
      }
      case 'sizeofT': this.note('sizeof is computed by the compiler; nothing is evaluated at run time'); return { t: T.ulong, v: BigInt(sizeOf(e.t)) };
      case 'sizeofE': {
        const t = this.typeOf(e.a);
        if (e.a.e !== 'id' && e.a.e !== 'str') this.skipped(e.a, 'the operand of sizeof is not evaluated: only its type matters');
        this.note(`sizeof (${typeName(t)}) = ${sizeOf(t)}: computed by the compiler; the operand is not evaluated`);
        return { t: T.ulong, v: BigInt(sizeOf(t)) };
      }
      case 'comma': this.rval(e.a); this.seqWrites.clear(); return this.rval(e.b);
      case 'cond': {
        const c = this.truth(this.rval(e.c));
        this.seqWrites.clear();   // after the condition of ?: is a sequence point
        const [run, skip] = c ? [e.a, e.b] : [e.b, e.a];
        const v = this.rval(run);
        this.skipped(skip, `not evaluated: the condition is ${c ? 'true' : 'false'}`);
        const other = this.typeOf(skip);
        return isArith(v.t) && isArith(other) ? this.conv(run.src, v, common(v.t, other), 'both branches of ?: are converted to a common type') : v;
      }
      case 'un': {
        switch (e.op) {
          case '&': {
            if (e.a.e === 'id') {
              const o = this.lookup(e.a.name, e.line);
              if (o.register) throw new RuntimeError(e.line, `error: address of register variable '${o.name}' requested. C forbids taking the address of an object declared register.`);
              return { t: P(o.t), v: BigInt(o.addr) };
            }
            const lv = this.lval(e.a); return { t: P(lv.t), v: BigInt(lv.addr) };
          }
          case '*': { const lv = this.lval(e); const v = this.decay(lv); this.reads.set(`*${e.a.src}`, this.formatVal(lv.t, v.v)); return v; }
          case '!': return { t: T.int, v: this.truth(this.rval(e.a)) ? 0n : 1n };
          case '~': {
            const a = this.rval(e.a);
            if (!isInt(a.t)) throw new RuntimeError(e.line, `error: wrong type argument to bit-complement (have '${typeName(a.t)}')`);
            const t = promote(a.t); const pa = this.conv(e.a.src, a, t, 'integer promotion');
            return { t, v: wrap(~big(pa.v), t) };
          }
          case '-': case '+': {
            const a = this.rval(e.a);
            if (!isArith(a.t)) throw new RuntimeError(e.line, `error: wrong type argument to unary ${e.op}`);
            if (isLD(a.t)) return { t: a.t, v: e.op === '-' ? ldNeg(ld(a.v)) : a.v };
            if (isFlt(a.t)) return { t: a.t, v: e.op === '-' ? -dbl(a.v) : dbl(a.v) };
            const t = promote(a.t); const pa = this.conv(e.a.src, a, t, 'integer promotion');
            if (e.op === '+') return pa;
            const r = -big(pa.v); const w = wrap(r, t);
            if ((t as { signed: boolean }).signed && w !== r) this.warn(`Signed overflow negating ${pa.v}: undefined behavior.`);
            if (!(t as { signed: boolean }).signed && r !== 0n) this.note(`negating an unsigned value wraps: 2^${sizeOf(t) * 8} − ${pa.v} = ${w}`);
            return { t, v: w };
          }
          case 'pre++': case 'pre--': {
            const lv = this.lval(e.a); const old = this.decay(lv);
            const nv = this.step(lv, old, e.op === 'pre++' ? '+' : '-', e);
            this.note(`${e.src}: ${lv.name} changes ${this.formatVal(lv.t, old.v)} → ${this.formatVal(lv.t, nv.v)}, and the expression's value is the NEW value ${this.formatVal(lv.t, nv.v)}`);
            return nv;
          }
        }
        break;
      }
      case 'post': {
        const lv = this.lval(e.a); const old = this.decay(lv);
        const nv = this.step(lv, old, e.op === '++' ? '+' : '-', e);
        this.note(`${e.src}: ${lv.name} changes ${this.formatVal(lv.t, old.v)} → ${this.formatVal(lv.t, nv.v)}; the expression's value is the OLD value ${this.formatVal(lv.t, old.v)}`);
        return old;
      }
      case 'bin': {
        if (e.op === '&&' || e.op === '||') {
          const a = this.truth(this.rval(e.a));
          this.seqWrites.clear();   // && and || are sequence points
          if (a === (e.op === '||')) {
            this.skipped(e.b, `short-circuit: '${e.a.src}' is ${a ? 'true' : 'false'}, so this operand is not evaluated`);
            this.note(`short-circuit: '${e.a.src}' is ${a ? 'true' : 'false'}, so '${e.b.src}' is NOT evaluated`);
            return { t: T.int, v: a ? 1n : 0n };
          }
          return { t: T.int, v: this.truth(this.rval(e.b)) ? 1n : 0n };
        }
        const a = this.rval(e.a), b = this.rval(e.b);
        return this.arith(e.op, a, b, e);
      }
      case 'assign': {
        const lv = this.lval(e.a);
        if (lv.t.k === 'arr') throw new RuntimeError(e.line, `assignment to expression with array type ('${e.a.src}'). Arrays cannot be assigned as a whole in C — copy elements or use strcpy/memcpy.`);
        const node = this.evCur!;
        const before = lv.obj && !lv.obj.init ? '?' : this.formatVal(lv.t, this.rawRead(lv.addr, lv.t));
        let rv = this.rval(e.b);
        if (e.op !== '=') {
          const old = this.decay(lv);
          this.evStack[this.evStack.length - 1].unshift({ src: e.a.src, kind: 'var', op: e.a.src, type: typeName(lv.t), value: this.formatVal(lv.t, old.v), seq: 0, kids: [], note: 'the current value is read first' });
          rv = this.arith(e.op.slice(0, -1), old, rv, { ...e, e: 'bin', op: e.op.slice(0, -1) } as Expr & { a: Expr; b: Expr });
        }
        if (isPtr(lv.t) && isFlt(rv.t)) throw new RuntimeError(e.line, `error: incompatible types when assigning to type '${typeName(lv.t)}' from type '${typeName(rv.t)}'`);
        const nv = this.conv(e.op === '=' ? e.b.src : e.src, rv, lv.t, `assignment converts the value to the type of '${lv.name}'`);
        this.sideEffect(lv, e.src);
        if (lv.t.k === 'int' && rv.t.k === 'int' && big(nv.v) !== big(rv.v) && !lv.t.bool) this.note(`value ${rv.v} does not fit in ${typeName(lv.t)}; it is converted to ${nv.v} (only the low ${sizeOf(lv.t) * 8} bits are kept)`);
        this.store(lv, nv.v);
        node.target = { name: lv.name, addr: lv.addr, before, after: this.formatVal(lv.t, nv.v) };
        this.notes.push(`${lv.name} ${e.op} ... : ${lv.name} was ${before}, now ${this.formatVal(lv.t, nv.v)} (stored at ${hex(lv.addr)})`);
        return nv;
      }
      case 'call': return this.call(e) ?? { t: T.void, v: 0n };
      case 'member': {
        if (e.arrow || isLvalue(e.a)) { const lv = this.lval(e); const v = this.decay(lv); this.reads.set(lv.name, this.formatVal(lv.t, v.v)); return v; }
        // a member of a struct value that is not stored in an object (a function's return value): take its bytes
        const s = this.rval(e.a); const f = this.member(s.t, e);
        const bits = (big(s.v) >> BigInt(f.offset * 8)) & ((1n << BigInt(sizeOf(f.t) * 8)) - 1n);
        if (f.t.k === 'arr') throw new RuntimeError(e.line, `the array member '${e.src}' of a returned struct value is not supported by the simulator`);
        return { t: f.t, v: fromBits(bits, f.t) };
      }
    }
    throw new RuntimeError(e.line, `cannot evaluate '${e.src}'`);
  }
  /** ++ and -- : add or subtract 1 (one element for pointers) and store */
  private step(lv: LVal, old: Val, op: '+' | '-', e: Expr): Val {
    if (lv.t.k === 'arr') throw new RuntimeError(e.line, `lvalue required as ${op === '+' ? 'increment' : 'decrement'} operand: an array name cannot be changed`);
    const one: Expr = { e: 'num', v: 1n, t: T.int, line: e.line, src: '1' };
    const r = isPtr(old.t) || isFlt(old.t) || isInt(old.t)
      ? this.arith(op, old, isFlt(old.t) ? { t: T.double, v: 1 } : { t: T.int, v: 1n }, { ...e, e: 'bin', op, a: (e as { a: Expr }).a, b: one } as Expr & { a: Expr; b: Expr })
      : old;
    const nv = this.convert(r, lv.t); this.sideEffect(lv, e.src); this.store(lv, nv.v);
    if (this.evCur) this.evCur.target = { name: lv.name, addr: lv.addr, before: this.formatVal(lv.t, old.v), after: this.formatVal(lv.t, nv.v) };
    return nv;
  }

  // ---------------- library ----------------
  private readCString(addr: number, line: number): string {
    let s = '';
    for (let i = 0; i < 4096; i++) {
      this.curLine = line;
      const b = Number(this.load({ addr: addr + i, t: T.uchar, name: '' }));
      if (b === 0) return s;
      s += String.fromCharCode(b);
    }
    this.warn('String has no null terminator within 4096 bytes — reading ran past the end of the buffer.');
    return s;
  }
  /** check a library function's access to n bytes at addr once, naming the object it overflows */
  private range(addr: number, n: number, write: boolean, fn: string) {
    if (n <= 0) return;
    if (addr === 0) throw new RuntimeError(this.curLine, `Segmentation fault (simulated): ${fn} was given a NULL pointer.`);
    const o = this.objNear(addr);
    if (o && o.live && addr + n > o.addr + o.size) this.warn(`${fn} ${write ? 'writes' : 'reads'} ${n} byte(s) at ${hex(addr)}, but '${o.name}' has only ${o.addr + o.size - addr} byte(s) from there: buffer overflow, undefined behavior.`);
    else this.checkAccess(addr, 1, write);
  }
  private writeBytes(addr: number, bytes: number[], fn: string) {
    this.range(addr, bytes.length, true, fn);
    bytes.forEach((b, i) => {
      const a = addr + i;
      if (!this.regionOf(a)) throw new RuntimeError(this.curLine, `Segmentation fault (simulated): ${fn} wrote to unmapped address ${hex(a)}.`);
      if (this.regionOf(a) === 'rodata') throw new RuntimeError(this.curLine, `Segmentation fault (simulated): ${fn} wrote to read-only memory at ${hex(a)} (a string literal).`);
      this.mem.set(a, b & 0xff);
      const o = this.objAt(a); if (o) { o.init = true; this.dirty.add(o.addr); }
    });
  }
  private readBytes(addr: number, n: number, fn: string): number[] {
    this.range(addr, n, false, fn);
    return Array.from({ length: n }, (_, i) => this.mem.get(addr + i) ?? 0);
  }
  private emit(s: string) {
    this.out += s;
    if (this.out.length > MAX_OUTPUT) throw new RuntimeError(this.curLine, 'Output limit reached (simulated sandbox limit).');
  }
  /** a C string of at most max bytes (no terminator needed within max): what %.3s reads */
  private readCStringMax(addr: number, line: number, max?: number): string {
    if (max === undefined) return this.readCString(addr, line);
    let s = '';
    for (let i = 0; i < max; i++) {
      this.curLine = line;
      const b = Number(this.load({ addr: addr + i, t: T.uchar, name: '' }));
      if (b === 0) break;
      s += String.fromCharCode(b);
    }
    return s;
  }
  /** a fixed (named) argument of a printf/scanf-family call, for the register diagram */
  private fixedArg(e: Expr & { e: 'call' }, i: number, a: Val): FmtArgView {
    return { src: e.args[i]?.src ?? '', type: typeName(a.t), cls: isFlt(a.t) ? (isLD(a.t) ? 'mem' : 'sse') : 'gp' };
  }
  /** an argument after the format, as printf's va_arg sees it (already promoted) */
  private fmtArg(a: Val, src: string): FArg {
    const type = typeName(a.t);
    if (isLD(a.t)) return { src, type, k: 'ldbl', x: ld(a.v) };
    if (a.t.k === 'flt') return { src, type, k: 'dbl', x: xfFromDouble(dbl(a.v)) };
    if (a.t.k === 'ptr' || a.t.k === 'arr') return { src, type, k: 'ptr', v: BigInt(addrOf(a.v)), to: a.t.k === 'ptr' ? typeName(a.t.to) : typeName(a.t.of) };
    if (a.t.k === 'int') return { src, type, k: 'int', v: big(a.v), bits: a.t.size === 8 ? 64 : 32, signed: a.t.signed };
    throw new RuntimeError(this.curLine, `a ${type} cannot be passed to a variadic function in the simulator`);
  }
  /** printf's work for the whole family: the text, its trace, and crashes where real printf would crash */
  private vformat(e: Expr & { e: 'call' }, fn: string, fmtAddr: number, args: Val[], exprs: Expr[]) {
    const fmt = this.readCString(fmtAddr, e.line);
    const fargs = args.map((a, i) => this.fmtArg(a, exprs[i]?.src ?? ''));
    const r = formatPrintf(fmt, fargs, {
      readStr: (addr, max) => this.readCStringMax(Number(addr), e.line, max),
      store: (addr, bytes, count) => this.writeBytes(Number(addr), Array.from({ length: bytes }, (_, i) => Number((BigInt(count) >> BigInt(8 * i)) & 0xffn)), `${fn} %n`),
    });
    for (const p of r.pieces) {
      const c = p.conv;
      if (!c?.ub) continue;
      if (c.spec.conv === 's' && c.arg && c.arg.k !== 'ptr') throw new RuntimeError(e.line, `Segmentation fault (simulated): ${c.ub}`);
      if (c.spec.conv === 'n' && c.arg?.k === 'ptr' && c.arg.v === 0n) throw new RuntimeError(e.line, `Segmentation fault (simulated): ${c.ub}`);
    }
    r.issues.forEach(m => this.warn(`${fn}: ${m}`));
    if (r.pieces.some(p => p.conv?.spec.conv === 'n')) this.note(`${fn}: %n writes to memory. A program that lets user text become the format string can be made to write anywhere with %n — which is why glibc refuses %n in a writable format string when built with -D_FORTIFY_SOURCE=2.`);
    return { fmt, r, fargs };
  }
  private printf(e: Expr & { e: 'call' }, args: Val[]): number {
    if (!args.length || !isPtr(args[0].t)) throw new RuntimeError(e.line, 'printf needs a format string as its first argument');
    const { fmt, r, fargs } = this.vformat(e, 'printf', addrOf(args[0].v), args.slice(1), e.args.slice(1));
    this.emit(r.out);
    this.fmtViews.push(printfView('printf', fmt, r, r.out.length, `printf returns ${r.out.length}: the number of characters it wrote`, fargs, [this.fixedArg(e, 0, args[0])]));
    this.note(`printf wrote "${cEscape(r.out)}" to standard output (returns ${r.out.length}, the number of characters printed)`);
    return r.out.length;
  }
  /** sprintf(buf, fmt, ...) and snprintf(buf, n, fmt, ...) */
  private sprintf(e: Expr & { e: 'call' }, args: Val[], bounded: boolean): number {
    const k = bounded ? 2 : 1;
    if (args.length <= k || !isPtr(args[k].t)) throw new RuntimeError(e.line, `${e.name} needs a buffer${bounded ? ', a size' : ''} and a format string`);
    const { fmt, r, fargs } = this.vformat(e, e.name, addrOf(args[k].v), args.slice(k + 1), e.args.slice(k + 1));
    const bytes = [...r.out].map(c => c.charCodeAt(0));
    const dst = addrOf(args[0].v);
    let note: string;
    if (!bounded) {
      this.writeBytes(dst, [...bytes, 0], 'sprintf');
      note = `sprintf wrote ${bytes.length} characters plus '\0' (${bytes.length + 1} bytes) into ${e.args[0].src}, without knowing how big it is — use snprintf`;
    } else {
      const n = Number(big(args[1].v));
      const keep = Math.max(0, Math.min(bytes.length, n - 1));
      if (n > 0) this.writeBytes(dst, [...bytes.slice(0, keep), 0], 'snprintf');
      note = n === 0 ? `snprintf with size 0 writes nothing and returns ${bytes.length}, the length the text needs`
        : keep < bytes.length ? `snprintf kept ${keep} of ${bytes.length} characters plus '\0' (size ${n}); it returns ${bytes.length}, so ret >= size means the text was truncated`
        : `snprintf wrote all ${bytes.length} characters plus '\0' (size ${n} was enough)`;
    }
    this.fmtViews.push(printfView(e.name, fmt, r, bytes.length, note, fargs, args.slice(0, k + 1).map((a, i) => this.fixedArg(e, i, a))));
    this.note(note);
    return bytes.length;
  }
  /** scanf(fmt, ...) reads stdin; sscanf(str, fmt, ...) reads a string. Stores go through the pointers. */
  private scanf(e: Expr & { e: 'call' }, args: Val[]): number {
    const fromStr = e.name === 'sscanf';
    const k = fromStr ? 1 : 0;
    if (args.length <= k || !isPtr(args[k].t)) throw new RuntimeError(e.line, `${e.name} needs ${fromStr ? 'a string and ' : ''}a format string`);
    const input = fromStr ? this.readCString(addrOf(args[0].v), e.line) : this.stdin;
    const from = fromStr ? 0 : this.stdinPos;
    const fmt = this.readCString(addrOf(args[k].v), e.line);
    const r: ScanResult = scanInput(fmt, input, from);
    const ptrs = args.slice(k + 1), srcs = e.args.slice(k + 1);
    r.issues.forEach(m => this.warn(`${e.name}: ${m}`));
    for (const st of r.steps) {
      if (st.argIdx === undefined || !st.store) continue;
      const p = ptrs[st.argIdx], src = srcs[st.argIdx]?.src ?? '?';
      const spec = r.toks[st.tok] as { raw: string };
      if (!p) { this.warn(`${e.name}: ${spec.raw} has no pointer argument to store into: undefined behaviour (it writes through whatever is in that register).`); continue; }
      if (!isPtr(p.t)) throw new RuntimeError(e.line, `Segmentation fault (simulated): ${e.name}'s ${spec.raw} needs a pointer, but '${src}' is ${typeName(p.t)}. scanf would store to the address ${big(p.v)} — did you forget the '&'? (${e.name}("…", &${src}))`);
      const addr = addrOf(p.v);
      const to = p.t.k === 'ptr' ? p.t.to : (p.t as { of: CType }).of;
      const s = st.store;
      const le = (v: bigint, n: number) => Array.from({ length: n }, (_, i) => Number((BigInt.asUintN(n * 8, v) >> BigInt(8 * i)) & 0xffn));
      const what = (n: number, t: string) => `${spec.raw} stores ${n} byte(s) as ${t}`;
      if (s.k === 'int') {
        if (to.k !== 'int' || to.size !== s.bytes) this.warn(`${e.name}: ${what(s.bytes, 'an integer')}, but ${src} points to ${typeName(to)} (${sizeOf(to)} bytes): undefined behaviour — the other bytes keep their old contents or a neighbour is overwritten.`);
        this.writeBytes(addr, le(s.v, s.bytes), e.name);
      } else if (s.k === 'flt') {
        if (to.k !== 'flt' || to.size !== s.bytes) this.warn(`${e.name}: ${what(s.bytes, s.bytes === 4 ? 'a float' : 'a double')}, but ${src} points to ${typeName(to)}: undefined behaviour. ${s.bytes === 4 && to.k === 'flt' && to.size === 8 ? 'Use %lf for a double: %f writes a float\'s 4 bytes into the double\'s low half, so the double holds garbage.' : ''}`);
        // a NaN's sign bit is written directly (a JavaScript NaN does not keep one)
        const bits = s.bytes === 16 ? ldToX87(s.x) : s.x.sp === 'nan' ? (s.bytes === 4 ? 0x7fc00000n : 0x7ff8000000000000n) | (s.x.neg ? 1n << BigInt(s.bytes * 8 - 1) : 0n) : floatBits(xfToDouble(s.x), s.bytes as 4 | 8);
        this.writeBytes(addr, le(bits, s.bytes), e.name);   // long double: 10 bytes of x87 format + 6 padding
      } else if (s.k === 'chars') {
        if (!(to.k === 'int' && to.size === 1)) this.warn(`${e.name}: ${spec.raw} stores characters, but ${src} points to ${typeName(to)}.`);
        this.writeBytes(addr, [...s.codes, ...(s.terminate ? [0] : [])], e.name);
      } else this.writeBytes(addr, le(s.v, 8), e.name);
    }
    if (!fromStr) this.stdinPos = r.pos;
    const consumed = input.slice(from, r.pos);
    const retNote = r.ret === -1 ? `${e.name} returns EOF (-1): the input ended before the first conversion`
      : `${e.name} returns ${r.ret}: the number of items assigned${r.ret < r.toks.filter(t => t.kind === 'spec' && !t.suppress && !'n%'.includes(t.conv)).length ? ' (it stopped early: check this value before using the variables)' : ''}`;
    this.fmtViews.push(scanView(e.name, fmt, input, from, r, retNote, ptrs.map((a, i) => this.fixedArg(e, k + 1 + i, a)), args.slice(0, k + 1).map((a, i) => this.fixedArg(e, i, a))));
    this.note(`${e.name} consumed "${cEscape(consumed)}"${fromStr ? '' : ' from standard input'}; ${retNote}`);
    if (!fromStr && from >= input.length && !input.length) this.warn('scanf: standard input is empty. Type the program\'s input in the stdin box.');
    return r.ret;
  }

  private builtin(e: Expr & { e: 'call' }, raw: Val[]): Val | null {
    const b = BUILTINS[e.name];
    if (!this.prog.includes.includes(b.header) && !(b.header === 'stdio.h' && e.name !== 'printf' && this.prog.includes.includes('stdio.h')))
      this.warn(`${e.name} used without '#include <${b.header}>': gcc 14 rejects the implicit declaration (older gcc only warns).`);
    if (b.params && e.name !== 'printf' && raw.length !== b.params.length) throw new RuntimeError(e.line, `too ${raw.length < b.params.length ? 'few' : 'many'} arguments to function '${e.name}' (expects ${b.params.length})`);
    const args = b.params ? raw.map((a, i) => isArith(b.params![i]) && isArith(a.t) ? this.conv(e.args[i].src, a, b.params![i], `the argument is converted to the parameter type ${typeName(b.params![i])} given by <${b.header}>`) : a) : raw;
    const A = (i: number) => addrOf(args[i].v), N = (i: number) => big(args[i].v), D = (i: number) => dbl(args[i].v);
    const I = (v: bigint | boolean): Val => ({ t: T.int, v: typeof v === 'boolean' ? (v ? 1n : 0n) : v });
    const ret = (t: CType, v: Num): Val => ({ t, v });
    const lib = (s: string) => this.note(`${s} (the simulator's own implementation of ${e.name}, not glibc's code)`);
    switch (e.name) {
      case 'printf': case 'sprintf': case 'snprintf': {
        // the default argument promotions: float → double, char/short → int
        const pr = raw.map(a => a.t.k === 'flt' && a.t.size === 4 ? this.convert(a, T.double) : isInt(a.t) ? this.convert(a, promote(a.t)) : a);
        return I(BigInt(e.name === 'printf' ? this.printf(e, pr) : this.sprintf(e, pr, e.name === 'snprintf')));
      }
      case 'scanf': case 'sscanf': return I(BigInt(this.scanf(e, raw)));
      case 'getchar': {
        if (this.stdinPos >= this.stdin.length) { this.note('getchar: standard input is exhausted, so it returns EOF (-1)'); return I(-1n); }
        const c = this.stdin.charCodeAt(this.stdinPos++) & 0xff;
        this.note(`getchar read ${charDesc(BigInt(c)) || c} from standard input and returns it as an int`);
        return I(BigInt(c));
      }
      case 'putchar': this.emit(String.fromCharCode(Number(BigInt.asUintN(8, N(0))))); this.note(`putchar wrote ${charDesc(N(0)) || N(0)}`); return I(BigInt.asUintN(8, N(0)));
      case 'puts': { const s = this.readCString(A(0), e.line); this.emit(s + '\n'); this.note(`puts wrote "${cEscape(s)}" plus a newline`); return I(BigInt(s.length + 1)); }
      case 'strlen': { const s = this.readCString(A(0), e.line); this.note(`strlen counted ${s.length} characters before the '\\0' terminator`); return ret(T.ulong, BigInt(s.length)); }
      case 'strcmp': case 'strncmp': {
        let s1 = this.readCString(A(0), e.line), s2 = this.readCString(A(1), e.line);
        if (e.name === 'strncmp') { s1 = s1.slice(0, Number(N(2))); s2 = s2.slice(0, Number(N(2))); }
        let i = 0; while (i < s1.length && s1[i] === s2[i]) i++;
        const c1 = i < s1.length ? s1.charCodeAt(i) : 0, c2 = i < s2.length ? s2.charCodeAt(i) : 0;
        lib(`${e.name} compared byte by byte: ${c1 === c2 ? 'all equal' : `first difference at index ${i}: ${c1} vs ${c2}`}; it returns ${c1 === c2 ? 0 : 'the difference'} (only its sign is guaranteed)`);
        return I(BigInt(c1 - c2));
      }
      case 'strcpy': case 'strncpy': case 'strcat': {
        const src = this.readCString(A(1), e.line);
        let bytes = [...src].map(c => c.charCodeAt(0)).concat(0);
        let dst = A(0);
        if (e.name === 'strncpy') { const n = Number(N(2)); bytes = bytes.slice(0, n); while (bytes.length < n) bytes.push(0); if (!src.length || src.length >= n) if (src.length >= n) this.note(`strncpy copied ${n} bytes and wrote NO '\\0': the destination is not a terminated string`); }
        if (e.name === 'strcat') dst += this.readCString(dst, e.line).length;
        this.writeBytes(dst, bytes, e.name);
        lib(`${e.name} copied ${bytes.length} byte(s) to ${hex(dst)}`);
        return ret(CHARP, BigInt(A(0)));
      }
      case 'memset': { const n = Number(N(2)); this.writeBytes(A(0), Array(n).fill(Number(N(1)) & 0xff), 'memset'); lib(`memset wrote the byte ${hex(Number(N(1)) & 0xff, 2)} ${n} times`); return ret(VOIDP, BigInt(A(0))); }
      case 'memcpy': case 'memmove': {
        const n = Number(N(2));
        if (e.name === 'memcpy' && Math.abs(A(0) - A(1)) < n) this.warn('memcpy with overlapping source and destination is undefined behavior; use memmove.');
        this.writeBytes(A(0), this.readBytes(A(1), n, e.name), e.name);
        lib(`${e.name} copied ${n} byte(s) from ${hex(A(1))} to ${hex(A(0))}`);
        return ret(VOIDP, BigInt(A(0)));
      }
      case 'memcmp': { const x = this.readBytes(A(0), Number(N(2)), 'memcmp'), y = this.readBytes(A(1), Number(N(2)), 'memcmp'); const i = x.findIndex((b, k) => b !== y[k]); return I(BigInt(i < 0 ? 0 : x[i] - y[i])); }
      case 'abs': case 'labs': case 'llabs': {
        const t = b.ret as CType & { k: 'int' }; const v = N(0);
        if (v === minOf(t)) this.warn(`${e.name}(${v}): the result does not fit in ${typeName(t)}, which is undefined behavior.`);
        return ret(t, wrap(v < 0n ? -v : v, t));
      }
      case 'atoi': case 'atol': {
        const s = this.readCString(A(0), e.line); const mm = /^[ \t\n\v\f\r]*([+-]?\d+)/.exec(s);
        lib(`${e.name} read "${cEscape(s)}": ${mm ? `the digits '${mm[1]}'` : 'no digits, so 0'}`);
        return ret(b.ret, wrap(mm ? BigInt(mm[1]) : 0n, b.ret));
      }
      case 'malloc': case 'calloc': {
        const n = e.name === 'malloc' ? N(0) : N(0) * N(1);
        if (n > BigInt(HEAP_SIZE)) { this.note(`${e.name}(${n}) failed: the request is larger than the simulated heap, so it returns NULL`); return ret(VOIDP, 0n); }
        const o = this.allocObj(`heap block #${++this.heapBlocks}`, { k: 'arr', of: T.uchar, len: Math.max(1, Number(n)) }, 'heap', 'local');
        o.untyped = true; o.frameId = null;
        if (e.name === 'calloc') { for (let i = 0; i < o.size; i++) this.mem.set(o.addr + i, 0); o.init = true; }
        this.dirty.add(o.addr);
        this.note(`${e.name} reserved ${n} byte(s) on the heap at ${hex(o.addr)}${e.name === 'calloc' ? ', all set to 0' : '; malloc does not clear them, so they hold leftover bytes'}. (Addresses are illustrative; glibc also keeps a 16-byte header before each block.)`);
        return ret(VOIDP, BigInt(o.addr));
      }
      case 'free': case 'realloc': {
        const p = A(0);
        const old = p ? this.objs.find(x => x.region === 'heap' && x.addr === p) : undefined;
        if (p && !old) throw new RuntimeError(e.line, `free(): invalid pointer — ${hex(p)} was not returned by malloc. glibc detects this and aborts the program (SIGABRT).`);
        if (old && !old.live) throw new RuntimeError(e.line, `free(): double free detected — ${old.name} at ${hex(p)} was already freed at line ${old.freedLine}. glibc aborts the program (SIGABRT); this is undefined behavior.`);
        if (e.name === 'free') {
          if (!old) { this.note('free(NULL) does nothing'); return null; }
          old.live = false; old.freedLine = e.line; this.dirty.add(old.addr);
          this.note(`free released ${old.name} (${old.size} bytes at ${hex(p)}). Pointers that still hold ${hex(p)} are now dangling.`);
          return null;
        }
        const n = N(1);
        const o = this.allocObj(`heap block #${++this.heapBlocks}`, { k: 'arr', of: T.uchar, len: Math.max(1, Number(n)) }, 'heap', 'local');
        o.untyped = true; o.frameId = null;
        if (old) {
          const keep = Math.min(old.size, o.size);
          for (let i = 0; i < keep; i++) this.mem.set(o.addr + i, this.mem.get(old.addr + i) ?? 0);
          o.init = old.init; old.live = false; old.freedLine = e.line; o.untyped = true;
          if (old.t.k === 'arr' && !old.untyped && o.size % sizeOf(old.t.of) === 0) { o.t = { k: 'arr', of: old.t.of, len: o.size / sizeOf(old.t.of) }; o.untyped = false; }
        }
        this.dirty.add(o.addr);
        this.note(`realloc gave a ${n}-byte block at ${hex(o.addr)}${old ? `, copied the first ${Math.min(old.size, o.size)} byte(s) from ${hex(p)} and freed the old block (glibc may instead grow a block in place)` : ' (realloc(NULL, n) is malloc(n))'}`);
        return ret(VOIDP, BigInt(o.addr));
      }
      case 'exit': this.note(`exit(${N(0)}) ends the program: stdout is flushed and the exit status is ${N(0) & 0xffn}`); throw new Exit(N(0));
      case 'sqrt': if (D(0) < 0) this.note('sqrt of a negative number is a domain error: the result is NaN'); return ret(T.double, Math.sqrt(D(0)));
      case 'pow': return ret(T.double, Math.pow(D(0), D(1)));
      case 'fabs': return ret(T.double, Math.abs(D(0)));
      case 'floor': return ret(T.double, Math.floor(D(0)));
      case 'ceil': return ret(T.double, Math.ceil(D(0)));
      case 'round': return ret(T.double, D(0) < 0 ? -Math.round(-D(0)) : Math.round(D(0)));
      case 'fmod': return ret(T.double, D(0) % D(1));
      case 'toupper': { const c = Number(N(0)); return I(BigInt(c >= 97 && c <= 122 ? c - 32 : c)); }
      case 'tolower': { const c = Number(N(0)); return I(BigInt(c >= 65 && c <= 90 ? c + 32 : c)); }
      case 'isdigit': case 'isalpha': case 'isalnum': case 'isspace': case 'isupper': case 'islower': {
        const c = String.fromCharCode(Number(N(0)) & 0xff);
        const re = { isdigit: /[0-9]/, isalpha: /[A-Za-z]/, isalnum: /[A-Za-z0-9]/, isspace: /[ \t\n\v\f\r]/, isupper: /[A-Z]/, islower: /[a-z]/ }[e.name]!;
        this.note(`${e.name} returns non-zero for true; glibc returns a bit mask, the simulator returns 1`);
        return I(re.test(c));
      }
    }
    return null;
  }

  private call(e: Expr & { e: 'call' }): Val | null {
    const args = e.args.map(a => this.rval(a));
    const f = this.prog.funcs.get(e.name);
    if (!f && BUILTINS[e.name]) return this.builtin(e, args);
    if (!f) throw new RuntimeError(e.line, `implicit declaration / undefined reference to function '${e.name}' (the simulator provides ${Object.keys(BUILTINS).join(', ')})`);
    if (f.params.length !== args.length) throw new RuntimeError(e.line, `too ${args.length < f.params.length ? 'few' : 'many'} arguments to function '${e.name}' (expects ${f.params.length})`);
    const conv = args.map((a, i) => {
      const pt = f.params[i].t;
      if (isFlt(a.t) && isPtr(pt) || isPtr(a.t) && isFlt(pt)) throw new RuntimeError(e.line, `error: incompatible type for argument ${i + 1} of '${e.name}'`);
      return this.conv(e.args[i].src, a, pt, `the argument initializes parameter '${f.params[i].name}' of type ${typeName(pt)}`);
    });
    return this.invoke(f, conv, e.line);
  }

  private invoke(f: FuncDef, args: Val[], callLine: number | null): Val | null {
    if (this.frames.length >= MAX_DEPTH) throw new RuntimeError(this.curLine, `Stack overflow (simulated): more than ${MAX_DEPTH} nested calls. Each call pushes a new stack frame; unbounded recursion eventually exhausts the stack and the process receives SIGSEGV.`);
    const caller = this.top();
    // the callee's statements record their own expressions; the caller's open ones resume after the return
    const savedStack = this.evStack, savedCur = this.evCur, savedSeq = this.evSeq, savedWrites = this.seqWrites;
    this.evStack = [[]]; this.evCur = null; this.seqWrites = new Map();
    const frame: Frame = { id: this.nextFrameId++, func: f.name, callLine, scopes: [new Map()], spAtEntry: this.sp, params: [], argText: '' };
    this.frames.push(frame);
    // illustrative: reserve 16 bytes for return address + saved frame pointer
    this.sp -= 16;
    const parts: string[] = [];
    f.params.forEach((p, i) => {
      const o = this.allocObj(p.name || `arg${i}`, p.t, 'stack', 'param');
      this.rawWrite(o.addr, p.t, args[i].v); o.init = true; this.dirty.add(o.addr);
      frame.scopes[0].set(p.name, o); frame.params.push(o);
      parts.push(`${p.name} = ${this.formatVal(p.t, args[i].v)}`);
    });
    frame.argText = parts.join(', ');
    this.curLine = f.line;
    this.snap('call', f.line, caller
      ? `${caller.func}() calls ${f.name}(${parts.length ? parts.join(', ') : ''}) from line ${callLine}. A new stack frame is created for ${f.name} below ${caller.func}'s frame (the stack grows toward lower addresses). Arguments are COPIES of the caller's values (pass-by-value).`
      : `The C runtime start-up code (_start → __libc_start_main) calls main(). A stack frame for main is created.`);
    let ret: Val | null = null;
    const flow = this.execBlockBody(f.body!, false);
    if (typeof flow === 'object') ret = flow.ret;
    else if (f.ret.k !== 'void' && f.name !== 'main') this.warn(`Control reached the end of non-void function '${f.name}' without a return statement — the caller receives an indeterminate value (undefined behavior if used).`);
    if (f.name === 'main' && !ret) ret = { t: T.int, v: 0n };
    if (ret && f.ret.k !== 'void') ret = this.convert(ret, f.ret);
    // destroy frame
    this.objs.forEach(o => { if (o.frameId === frame.id && o.region === 'stack') o.live = false; });
    this.frames.pop();
    this.sp = frame.spAtEntry;
    if (caller) {
      this.curLine = callLine!;
      this.snap('returned', callLine!, `${f.name}() returned${ret && f.ret.k !== 'void' ? ' ' + this.formatVal(f.ret, ret.v) : ''} to ${caller.func}(). Its stack frame is removed: its local variables no longer exist (their bytes may still be in memory, but using them is undefined behavior). Execution continues in ${caller.func} at line ${callLine}.`);
    }
    this.evStack = savedStack; this.evCur = savedCur; this.evSeq = savedSeq; this.seqWrites = savedWrites;
    return f.ret.k === 'void' ? null : ret;
  }

  // ---------------- statements ----------------
  private explainExpr(prefix: string): string {
    const reads = [...this.reads].map(([k, v]) => `${k} = ${v}`);
    const parts: string[] = [prefix];
    if (reads.length) parts.push(`Values read: ${reads.join(', ')}.`);
    if (this.notes.length) parts.push(this.notes.map(n => n.charAt(0).toUpperCase() + n.slice(1)).join('. ') + '.');
    return parts.join(' ');
  }
  private condition(c: Expr, line: number, what: string, yes: string, no: string): boolean {
    this.curLine = line;
    const v = this.rval(c); const b = this.truth(v);
    this.snap('cond', line, this.explainExpr(`${what}: evaluate '${c.src}' → ${this.formatVal(v.t, v.v)} (${b ? 'true' : 'false'}; in C any non-zero value is true). ${b ? yes : no}`));
    return b;
  }
  private initObj(o: Obj, init: Init, line: number) {
    const writeAt = (addr: number, t: CType, ini: Init, label: string) => {
      if (t.k === 'arr') {
        const es = sizeOf(t.of);
        // zero-fill whole array first: unlisted elements of a partially initialized array are 0
        for (let i = 0; i < sizeOf(t); i++) this.mem.set(addr + i, 0);
        if (ini.kind === 'expr' && ini.e.e === 'str' && t.of.k === 'int' && t.of.size === 1) {
          const s = ini.e.v;
          if (s.length > t.len) this.warn(`initializer-string for array '${o.name}' is too long (${s.length} chars into ${t.len} bytes).`);
          else if (s.length === t.len) this.warn(`'${o.name}' has exactly ${t.len} bytes for "${cEscape(s)}" — there is no room for the '\\0' terminator, so it is NOT a valid C string.`);
          for (let i = 0; i < Math.min(s.length, t.len); i++) this.mem.set(addr + i, s.charCodeAt(i) & 0xff);
          return;
        }
        if (ini.kind !== 'list') throw new RuntimeError(line, `invalid initializer for array '${o.name}'`);
        if (ini.items.length > t.len) this.warn(`excess elements in array initializer for '${o.name}'.`);
        ini.items.slice(0, t.len).forEach((it, i) => writeAt(addr + i * es, t.of, it, `${label}[${i}]`));
        return;
      }
      if (t.k === 'struct' && ini.kind === 'list') {
        // members not named in the list are zero
        for (let i = 0; i < t.size; i++) this.mem.set(addr + i, 0);
        let k = 0;
        // a union initializer sets one member: the first, or the one named by a designator
        if (t.union && ini.items.length > 1) this.warn(`excess elements in union initializer for '${label}': only one member of a union can be initialized.`);
        for (const it of t.union ? ini.items.slice(0, 1) : ini.items) {
          if (it.field !== undefined) { k = t.fields.findIndex(f => f.name === it.field); if (k < 0) throw new RuntimeError(line, `'${typeName(t)}' has no member named '${it.field}'`); }
          const f = t.fields[k++];
          if (!f) { this.warn(`excess elements in struct initializer for '${label}'.`); break; }
          writeAt(addr + f.offset, f.t, it, `${label}.${f.name}`);
        }
        return;
      }
      if (ini.kind === 'list' && ini.items[0]?.kind === 'list') throw new RuntimeError(line, `braces around scalar initializer for '${label}'`);
      const e = ini.kind === 'expr' ? ini.e : (ini.items[0] as { kind: 'expr'; e: Expr } | undefined)?.e;
      if (!e) throw new RuntimeError(line, 'empty scalar initializer');
      const rv = this.rval(e);
      if (isPtr(t) && isFlt(rv.t) || isFlt(t) && isPtr(rv.t)) throw new RuntimeError(line, `error: incompatible types when initializing type '${typeName(t)}' using type '${typeName(rv.t)}'`);
      // the initialization itself is a node: value, conversion to the declared type, and the bytes written
      const node: EvalNode = { src: `${label} = ${e.src}`, kind: 'init', op: '=', type: typeName(t), value: '', seq: 0, kids: [], target: { name: label, addr, before: '?', after: '' } };
      const roots = this.evStack[this.evStack.length - 1];
      const kid = roots.pop(); if (kid) node.kids.push(kid);
      const prev = this.evCur; this.evCur = node;
      const v = this.conv(e.src, rv, t, `initialization converts the value to the declared type ${typeName(t)}`);
      if (t.k === 'int' && rv.t.k === 'int' && big(v.v) !== big(rv.v) && !t.bool) this.note(`${rv.v} does not fit in ${typeName(t)}: ${t.signed ? 'gcc keeps the low bits (implementation-defined)' : `it is reduced modulo 2^${t.size * 8}`}, giving ${v.v}`);
      if (t.k === 'flt' && t.size !== 16 && isFlt(rv.t) && !isLD(rv.t) && dbl(v.v) !== dbl(rv.v)) this.note(`the double ${shortest(dbl(rv.v), 8)} is rounded to the nearest float, ${shortest(dbl(v.v), 4)}`);
      if (t.k === 'flt' && isLD(rv.t) && t.size !== 16) this.note(`the long double ${ldShortest(ld(rv.v))} is rounded to the nearest ${typeName(t)}, ${this.formatVal(t, v.v)}`);
      this.evCur = prev;
      this.rawWrite(addr, t, v.v); this.retype(t, v.v);
      node.value = this.formatVal(t, v.v); node.target!.after = node.value;
      if (t.k === 'int' || t.k === 'ptr' || t.k === 'flt') { node.bits = isLD(t) ? 80 : sizeOf(t) * 8; node.pattern = (isLD(t) ? ldToX87(ld(v.v)) : t.k === 'flt' ? floatBits(dbl(v.v), t.size as 4 | 8) : BigInt.asUintN(node.bits, big(v.v))).toString(16); }
      node.seq = ++this.evSeq;
      roots.push(node);
    };
    writeAt(o.addr, o.t, init, o.name);
    o.init = true; this.dirty.add(o.addr);
  }
  private declare(d: Decl, line: number) {
    this.curLine = line;
    const f = this.top();
    if (f.scopes[f.scopes.length - 1].has(d.name)) throw new RuntimeError(line, `redeclaration of '${d.name}' in the same scope`);
    if (d.storage === 'extern') {
      const g = this.globalsScope.get(d.name);
      if (!g) throw new RuntimeError(line, `undefined reference to '${d.name}': the extern declaration refers to a definition that does not exist (a linker error with gcc)`);
      f.scopes[f.scopes.length - 1].set(d.name, g);
      this.snap('stmt', line, `extern ${typeName(d.t)} ${d.name}: no new object is created. The name refers to the global '${d.name}' defined at file scope (external linkage), at ${hex(g.addr)}.`);
      return;
    }
    if (d.isStatic) {
      const key = `${f.func}::${d.name}`;
      const o = this.statics.get(key)!; // created once at program start (see run)
      f.scopes[f.scopes.length - 1].set(d.name, o);
      this.snap('stmt', line, `${d.storage === 'thread' ? '_Thread_local' : 'static'} local '${d.name}' is NOT created on the stack. It lives in ${o.region === 'data' ? '.data' : '.bss'} for the whole program (static storage duration${d.storage === 'thread' ? '; _Thread_local gives each thread its own copy, and this program has one thread' : ''}), was initialized once before main() started, and keeps its value between calls. The initializer does NOT run again here — the current value is ${this.formatVal(o.t, this.rawRead(o.addr, o.t))}.`);
      return;
    }
    const o = this.allocObj(d.name, d.t, 'stack', 'local');
    o.isConst = d.isConst; o.register = d.storage === 'register';
    f.scopes[f.scopes.length - 1].set(d.name, o);
    this.dirty.add(o.addr);
    const extra = (d.storage === 'register' ? " 'register' is only a hint: the compiler decides where the value lives (with optimization most locals are kept in registers anyway); the one rule it adds is that its address cannot be taken." : '')
      + (d.isVolatile ? " 'volatile': every read and write in the source must really happen in memory; the compiler may not keep the value in a register or remove the access." : '')
      + ' (Without optimization gcc keeps every local in the stack frame, as shown; with -O2 many locals live only in registers.)';
    if (d.init) {
      this.initObj(o, d.init, line);
      this.snap('stmt', line, this.explainExpr(`Declare ${typeName(d.t)} ${d.name}: ${sizeOf(d.t)} byte(s) reserved on the stack at ${hex(o.addr)} and initialized to ${this.view(o).display}.${extra}`));
    } else {
      this.snap('stmt', line, `Declare ${typeName(d.t)} ${d.name}: ${sizeOf(d.t)} byte(s) reserved on the stack at ${hex(o.addr)}. No initializer, so the bytes still hold whatever was there before (shown as '?' — indeterminate).${extra}`);
    }
  }

  private execBlockBody(b: Stmt & { s: 'block' }, newScope = true): Flow {
    const saved = newScope ? this.pushScope() : this.sp;
    try {
      for (const st of b.body) {
        const fl = this.exec(st);
        if (fl !== 'normal') return fl;
      }
      return 'normal';
    } finally { if (newScope) this.popScope(saved); }
  }

  private exec(st: Stmt): Flow {
    this.curLine = st.line;
    switch (st.s) {
      case 'empty': return 'normal';
      case 'block': return this.execBlockBody(st);
      case 'decl': for (const d of st.decls) this.declare(d, d.line); return 'normal';
      case 'expr': {
        this.rval(st.e);
        this.snap('stmt', st.line, this.explainExpr(`Execute '${st.e.src};'.`));
        return 'normal';
      }
      case 'if': {
        const b = this.condition(st.c, st.line, 'if', 'Run the if-body.', st.else ? 'Skip the if-body and run the else part.' : 'Skip the if-body.');
        if (b) return this.exec(st.then);
        if (st.else) return this.exec(st.else);
        return 'normal';
      }
      case 'while': {
        let iter = 0;
        for (;;) {
          if (!this.condition(st.c, st.line, `while (check #${++iter})`, 'Enter the loop body.', 'Leave the loop; continue after it.')) return 'normal';
          const fl = this.exec(st.body);
          if (fl === 'break') { this.snap('loop', st.line, 'break: jump out of the while loop immediately.'); return 'normal'; }
          if (typeof fl === 'object') return fl;
        }
      }
      case 'do': {
        let iter = 0;
        for (;;) {
          const fl = this.exec(st.body);
          if (fl === 'break') { this.snap('loop', st.condLine, 'break: jump out of the do-while loop immediately.'); return 'normal'; }
          if (typeof fl === 'object') return fl;
          if (!this.condition(st.c, st.condLine, `do-while (check #${++iter}, AFTER the body)`, 'Go back and run the body again.', 'Leave the loop.')) return 'normal';
        }
      }
      case 'for': {
        const saved = this.pushScope();
        try {
          if (st.init) {
            if (st.init.s === 'decl') this.exec(st.init);
            else if (st.init.s === 'expr') { this.rval(st.init.e); this.snap('loop', st.line, this.explainExpr(`for-loop initialization '${st.init.e.src}' runs exactly once.`)); }
          }
          let iter = 0;
          for (;;) {
            iter++;
            if (st.c && !this.condition(st.c, st.line, `for (check #${iter})`, 'Run the loop body.', 'Leave the loop.')) return 'normal';
            const fl = this.exec(st.body);
            if (fl === 'break') { this.snap('loop', st.line, 'break: exit the for loop immediately (the update expression does NOT run).'); return 'normal'; }
            if (typeof fl === 'object') return fl;
            if (st.step) {
              this.curLine = st.line;
              this.rval(st.step);
              this.snap('loop', st.line, this.explainExpr(`for-loop update '${st.step.src}' runs after each body${fl === 'continue' ? ' (continue jumps here)' : ''}.`));
            }
          }
        } finally { this.popScope(saved); }
      }
      case 'switch': {
        const v = this.rval(st.c);
        if (!isInt(v.t)) throw new RuntimeError(st.line, 'switch quantity not an integer');
        if (st.body.s !== 'block') throw new RuntimeError(st.line, 'switch body must be a block in this simulator');
        const body = st.body.body;
        let start = -1;
        const pv = big(this.convert(v, promote(v.t)).v);
        // case labels are constants: evaluate them outside the trace
        const saved = this.evStack; this.evStack = [[]];
        body.forEach((s, i) => { if (start < 0 && s.s === 'case' && s.v && big(this.rval(s.v).v) === pv) start = i; });
        this.evStack = saved;
        const matched = start >= 0;
        if (!matched) start = body.findIndex(s => s.s === 'case' && s.v === null);
        this.snap('cond', st.line, this.explainExpr(`switch: '${st.c.src}' is ${pv}. ${matched ? `Jump to 'case ${pv}:' (line ${body[start].line}).` : start >= 0 ? `No case matches; jump to 'default:' (line ${body[start].line}).` : 'No case matches and there is no default: skip the whole switch.'}`));
        if (start < 0) return 'normal';
        const savedSp = this.pushScope();
        try {
          for (let i = start; i < body.length; i++) {
            const s = body[i];
            if (s.s === 'case') { if (i !== start) this.snap('loop', s.line, `Fall-through: no 'break' before this label, so execution continues into ${s.v ? `case ${s.v.src}` : 'default'}.`); continue; }
            const fl = this.exec(s);
            if (fl === 'break') { this.snap('loop', s.line, 'break: leave the switch.'); return 'normal'; }
            if (fl !== 'normal') return fl;
          }
        } finally { this.popScope(savedSp); }
        return 'normal';
      }
      case 'case': throw new RuntimeError(st.line, "'case' label not within a switch statement");
      case 'break': return 'break';
      case 'continue': this.snap('loop', st.line, 'continue: skip the rest of this loop body and go to the next iteration.'); return 'continue';
      case 'return': {
        const v = st.e ? this.rval(st.e) : null;
        const shown = v ? this.formatVal(v.t, v.v) : '';
        this.snap('return', st.line, this.explainExpr(`return${v ? ` '${st.e!.src}' → ${shown}` : ''}: ${this.top().func}() finishes${v ? ` and hands ${shown} back to its caller (on x86-64 an integer return value travels in the RAX register, a double in XMM0)` : ''}.`));
        return { ret: v };
      }
    }
    return 'normal';
  }

  // ---------------- program ----------------
  private initGlobal(d: Decl, key: string, kind: Obj['kind'], display: string) {
    const nonZero = !!d.init;
    const region = nonZero ? 'data' : 'bss';
    const o = this.allocObj(display, d.t, region, kind);
    if (d.init) this.initObj(o, d.init, d.line);
    // a zero initializer still means .bss in gcc
    if (d.init && o.region === 'data') {
      let allZero = true; for (let i = 0; i < o.size; i++) if (this.mem.get(o.addr + i)) allZero = false;
      if (allZero) { // move to .bss
        o.region = 'bss';
        const addr = Math.ceil(this.bssTop / alignOf(d.t)) * alignOf(d.t); this.bssTop = addr + o.size;
        for (let i = 0; i < o.size; i++) this.mem.set(addr + i, 0);
        o.addr = addr;
      }
    }
    o.init = true; o.isConst = d.isConst;
    if (key.includes('::')) this.statics.set(key, o); else this.globalsScope.set(d.name, o);
  }
  private collectStatics(st: Stmt, func: string) {
    const visit = (s: Stmt) => {
      switch (s.s) {
        case 'decl': s.decls.filter(d => d.isStatic && d.storage !== 'extern').forEach(d => this.initGlobal(d, `${func}::${d.name}`, 'static', `${d.name} (static in ${func})`)); break;
        case 'block': s.body.forEach(visit); break;
        case 'if': visit(s.then); if (s.else) visit(s.else); break;
        case 'while': case 'do': case 'switch': visit(s.body); break;
        case 'for': if (s.init) visit(s.init); visit(s.body); break;
      }
    };
    visit(st);
  }

  run(): RunResult {
    try {
      this.prog = parse(this.src);
      check(this.prog, BUILTINS);
    } catch (err) {
      if (err instanceof CompileError) return { ok: false, compileError: { line: err.line, message: err.message }, snapshots: [], output: '', exitCode: null, allWarnings: [] };
      throw err;
    }
    for (const w of this.prog.warnings) this.allWarnings.push({ step: 0, line: w.line, message: w.message });
    let exitCode: number | null = null;
    try {
      for (const d of this.prog.globals) {
        this.curLine = d.line;
        if (d.storage === 'extern') continue;   // a declaration only: the definition (if any) creates the object
        if (this.globalsScope.has(d.name)) throw new RuntimeError(d.line, `redefinition of '${d.name}'`);
        this.initGlobal(d, d.name, 'global', d.name);
      }
      this.prog.funcs.forEach(f => { if (f.body) this.collectStatics(f.body, f.name); });
      this.evStack = [[]];
      const g = this.objs.length;
      this.snap('start', 0, `Program loaded (simulated). ${g ? 'Globals and static variables already exist before main() runs: initialized ones in .data, zero/uninitialized ones in .bss (filled with 0). ' : ''}String literals will live in read-only .rodata. Next: the C runtime calls main().`);
      let code: bigint;
      try {
        const main = this.prog.funcs.get('main')!;
        // int main(int argc, char **argv): the program is run with no arguments, as "./prog"
        const args: Val[] = [];
        if (main.params.length >= 1) args.push({ t: T.int, v: 1n });
        if (main.params.length >= 2) {
          const name = './prog';
          const str = this.allocObj('argv[0] text', { k: 'arr', of: T.char, len: name.length + 1 }, 'stack', 'local');
          for (let i = 0; i <= name.length; i++) this.mem.set(str.addr + i, i < name.length ? name.charCodeAt(i) : 0);
          const av = this.allocObj('argv', { k: 'arr', of: CHARP, len: 2 }, 'stack', 'local');
          this.rawWrite(av.addr, CHARP, BigInt(str.addr)); this.rawWrite(av.addr + 8, CHARP, 0n);
          str.init = av.init = true;
          args.push({ t: P(CHARP), v: BigInt(av.addr) });
        }
        const ret = this.invoke(main, args, null);
        code = ret ? big(ret.v) : 0n;
      } catch (x) {
        if (!(x instanceof Exit)) throw x;
        code = x.code;
        this.evStack = [[]]; this.evCur = null;
      }
      exitCode = Number(code & 0xffn);
      const leaks = this.objs.filter(o => o.region === 'heap' && o.live);
      if (leaks.length) this.warn(`Memory leak: ${leaks.length} heap block(s) (${leaks.reduce((s, o) => s + o.size, 0)} bytes) were never freed: ${leaks.map(o => `${o.name} at ${hex(o.addr)}`).join(', ')}. The operating system reclaims them when the process exits; LeakSanitizer would report them.`);
      this.snap('end', this.prog.funcs.get('main')!.body!.endLine, `main() returned ${code}. The C runtime calls exit(${code}): stdout is flushed, then the exit_group system call ends the process. A shell sees exit status ${exitCode} (in 'echo $?').`);
    } catch (err) {
      if (err instanceof RuntimeError) {
        this.snaps.length = Math.min(this.snaps.length, MAX_STEPS - 1);
        this.evStack = [this.evStack[0] ?? []];
        this.snap('error', err.line, `The program stopped at line ${err.line}.`, err.message);
        exitCode = /SIGABRT/.test(err.message) ? 134 : /SIGFPE/.test(err.message) ? 136 : 139;
      } else if (err instanceof StepLimit) {
        this.snaps.pop();
        this.evStack = [[]];
        this.snap('error', this.curLine, 'Execution stopped by the simulator.', `Step limit reached (${MAX_STEPS} steps). The program may contain an infinite loop — check that the loop condition can become false.`);
      } else throw err;
    }
    return { ok: true, snapshots: this.snaps, output: utf8(this.out), exitCode, allWarnings: this.allWarnings };
  }
}

const KIND: Record<Expr['e'], string> = {
  num: 'lit', fnum: 'lit', str: 'str', id: 'var', bin: 'bin', un: 'un', post: 'post', assign: 'assign', cond: 'cond',
  call: 'call', index: 'index', cast: 'cast', sizeofT: 'sizeof', sizeofE: 'sizeof', comma: 'comma', member: 'member',
};
function opOf(e: Expr): string {
  switch (e.e) {
    case 'bin': case 'un': case 'post': case 'assign': return e.op;
    case 'id': return e.name;
    case 'call': return e.name;
    case 'cond': return '?:';
    case 'index': return '[]';
    case 'cast': return `(${typeName(e.t)})`;
    case 'comma': return ',';
    case 'member': return e.arrow ? '->' : '.';
    case 'sizeofT': case 'sizeofE': return 'sizeof';
    default: return e.src;
  }
}

/** decode a value of type t from its bytes, given as one little-endian integer */
function fromBits(b: bigint, t: CType): Num {
  if (t.k === 'flt' && t.size === 16) return ldFromX87(b & ((1n << 80n) - 1n));
  if (t.k === 'flt') return bitsToFloat(b, t.size as 4 | 8);
  if (t.k === 'int' && t.bool) return b;      // a _Bool's byte, as stored
  return wrap(b, t);
}
/** an expression that designates an object (so e.a.member is an lvalue too) */
function isLvalue(e: Expr): boolean {
  return e.e === 'id' || e.e === 'index' || (e.e === 'un' && e.op === '*') || (e.e === 'member' && (e.arrow || isLvalue(e.a)));
}
/** the C expression for the byte offset `off` inside an object of type t: [2].next, .x … (null if it is not the start of a member or element) */
function pathAt(t: CType, off: number): string | null {
  if (off === 0 && t.k !== 'arr' && t.k !== 'struct') return '';
  if (t.k === 'arr') { const es = sizeOf(t.of); if (!es) return null; const i = Math.floor(off / es); if (i > t.len) return null; const rest = i === t.len ? (off % es ? null : '') : pathAt(t.of, off - i * es); return rest === null ? null : `[${i}]${rest}`; }
  if (t.k === 'struct') {
    if (off === 0) return '';
    const f = [...t.fields].reverse().find(x => x.offset <= off);
    if (!f || off >= f.offset + sizeOf(f.t)) return null;
    const rest = pathAt(f.t, off - f.offset);
    return rest === null ? null : `.${f.name}${rest}`;
  }
  return off === 0 ? '' : null;
}

function cmp(op: string, a: bigint, b: bigint): boolean {
  switch (op) {
    case '==': return a === b; case '!=': return a !== b; case '<': return a < b;
    case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b;
  }
  return false;
}
function cmpF(op: string, a: number, b: number): boolean {
  switch (op) {
    case '==': return a === b; case '!=': return a !== b; case '<': return a < b;
    case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b;
  }
  return false;
}

export function runC(src: string, opts: { stdin?: string } = {}): RunResult {
  return new Interpreter(src, opts.stdin ?? '').run();
}
