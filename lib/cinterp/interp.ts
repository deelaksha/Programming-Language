// Tree-walking interpreter that records a snapshot after every meaningful step.
// Memory is a byte-addressed model with illustrative addresses: .rodata, .data, .bss and a
// downward-growing stack. Values are stored as little-endian bytes, as on x86-64.
import { CType, T, sizeOf, alignOf, typeName, VarView, FrameView, Snapshot, RunResult } from './types';
import { parse, CompileError, Expr, Stmt, Decl, Init, FuncDef, Program } from './parser';

const RODATA = 0x00402000, DATA = 0x00404000, BSS = 0x00405000, REGION = 0x1000;
const STACK_TOP = 0x7ffc0000, STACK_SIZE = 0x10000;
const MAX_STEPS = 3000, MAX_DEPTH = 120, MAX_OUTPUT = 20000;

interface Obj {
  id: number; name: string; addr: number; size: number; t: CType;
  region: 'stack' | 'data' | 'bss' | 'rodata'; live: boolean; init: boolean;
  kind: VarView['kind']; frameId: number | null; isConst?: boolean;
}
interface Val { t: CType; v: number }
interface LVal { addr: number; t: CType; obj?: Obj; name: string }
interface Frame { id: number; func: string; callLine: number | null; scopes: Map<string, Obj>[]; spAtEntry: number; params: Obj[]; argText: string }

class RuntimeError extends Error { constructor(public line: number, msg: string) { super(msg); } }
class StepLimit extends Error {}
/** A 64-bit result outside ±2^53 cannot be held exactly in a JS number: stop instead of printing a wrong value. */
class PrecisionLimit extends Error { constructor(public exact: bigint, public type: string) { super(String(exact)); } }
type Flow = 'normal' | 'break' | 'continue' | { ret: Val | null };

const isInt = (t: CType) => t.k === 'int';
const isPtr = (t: CType) => t.k === 'ptr';

function wrap(v: bigint, t: CType): number {
  if (t.k === 'ptr') return Number(BigInt.asUintN(64, v));
  if (t.k !== 'int') return Number(v);
  const bits = t.size * 8;
  const r = t.signed ? BigInt.asIntN(bits, v) : BigInt.asUintN(bits, v);
  if (r > BigInt(Number.MAX_SAFE_INTEGER) || r < BigInt(Number.MIN_SAFE_INTEGER)) throw new PrecisionLimit(r, (t as any).name || `${t.signed ? '' : 'unsigned '}${bits}-bit`);
  return Number(r);
}

function promote(t: CType): CType {
  if (t.k === 'int' && t.size < 4) return T.int;
  return t;
}
function common(a: CType, b: CType): CType {
  const pa = promote(a), pb = promote(b);
  if (pa.k !== 'int' || pb.k !== 'int') return T.int;
  if (pa.size !== pb.size) return pa.size > pb.size ? pa : pb;
  if (!pa.signed) return pa;
  if (!pb.signed) return pb;
  return pa.size === 8 ? T.long : T.int;
}

export function hex(n: number, width = 0): string {
  return '0x' + n.toString(16).padStart(width, '0');
}

function cEscape(s: string): string {
  return s.replace(/[\\"\n\t\r\0]/g, c => ({ '\\': '\\\\', '"': '\\"', '\n': '\\n', '\t': '\\t', '\r': '\\r', '\0': '\\0' } as any)[c]);
}
function charDesc(v: number): string {
  const c = v & 0xff;
  if (c === 0) return "'\\0'";
  if (c === 10) return "'\\n'";
  if (c === 9) return "'\\t'";
  if (c >= 32 && c < 127) return `'${String.fromCharCode(c)}'`;
  return '';
}

export class Interpreter {
  prog!: Program;
  mem = new Map<number, number>(); // address -> byte
  objs: Obj[] = [];
  frames: Frame[] = [];
  globalsScope = new Map<string, Obj>();
  statics = new Map<string, Obj>(); // key func::name
  literals = new Map<string, Obj>();
  sp = STACK_TOP;
  dataTop = DATA; bssTop = BSS; roTop = RODATA;
  nextId = 1; nextFrameId = 1;
  out = '';
  snaps: Snapshot[] = [];
  dirty = new Set<number>();
  warnings: string[] = [];
  allWarnings: RunResult['allWarnings'] = [];
  notes: string[] = [];
  reads = new Map<string, string>();
  curLine = 0;
  rng = 0x2545f491;

  constructor(private src: string) {}

  // ---------------- memory ----------------
  private garbage(): number { // deterministic pseudo-random "previous stack contents"
    this.rng ^= this.rng << 13; this.rng ^= this.rng >>> 17; this.rng ^= this.rng << 5;
    return (this.rng >>> 0) & 0xff;
  }
  private regionOf(addr: number): Obj['region'] | null {
    if (addr >= RODATA && addr < RODATA + REGION) return 'rodata';
    if (addr >= DATA && addr < DATA + REGION) return 'data';
    if (addr >= BSS && addr < BSS + REGION) return 'bss';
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
  private checkAccess(addr: number, size: number, write: boolean) {
    const reg = this.regionOf(addr);
    if (addr === 0) throw new RuntimeError(this.curLine, 'Segmentation fault (simulated): dereferenced a NULL pointer. Address 0 is never mapped, so the CPU raises a page fault and the kernel sends SIGSEGV.');
    if (!reg || this.regionOf(addr + size - 1) !== reg) throw new RuntimeError(this.curLine, `Segmentation fault (simulated): address ${hex(addr)} is not mapped in this process.`);
    if (write && reg === 'rodata') throw new RuntimeError(this.curLine, `Segmentation fault (simulated): attempted to write to read-only memory at ${hex(addr)} (.rodata holds string literals and is mapped read-only).`);
    const o = this.objAt(addr, size);
    if (!o) {
      const near = this.objs.find(x => addr >= x.addr && addr < x.addr + x.size);
      this.warn(near && !near.live
        ? `${write ? 'Write to' : 'Read from'} ${hex(addr)} which belonged to '${near.name}', whose lifetime has ended (undefined behavior).`
        : `${write ? 'Write to' : 'Read from'} ${hex(addr)} is outside every live variable — undefined behavior. Real programs may silently corrupt data here.`);
    }
    return o;
  }
  private rawWrite(addr: number, t: CType, v: number) {
    const size = sizeOf(t);
    let big = BigInt.asUintN(size * 8, BigInt(Math.trunc(v)));
    for (let i = 0; i < size; i++) { this.mem.set(addr + i, Number(big & 0xffn)); big >>= 8n; }
  }
  /** exact = false: for display only (e.g. leftover bytes of an uninitialized variable), never stops the run. */
  private rawRead(addr: number, t: CType, exact = true): number {
    const size = sizeOf(t);
    let big = 0n;
    for (let i = size - 1; i >= 0; i--) big = (big << 8n) | BigInt(this.mem.get(addr + i) ?? 0);
    if (!exact && t.k === 'int') return Number(t.signed ? BigInt.asIntN(size * 8, big) : big);
    return wrap(big, t);
  }
  private store(lv: LVal, v: number) {
    if (lv.obj?.isConst && lv.obj.init) throw new RuntimeError(this.curLine, `error: assignment of read-only variable '${lv.obj.name}' (it is declared const). gcc rejects this at compile time.`);
    const o = this.checkAccess(lv.addr, sizeOf(lv.t), true);
    this.rawWrite(lv.addr, lv.t, v);
    if (o) { o.init = true; this.dirty.add(o.addr); }
  }
  private load(lv: LVal): number {
    const o = this.checkAccess(lv.addr, sizeOf(lv.t), false);
    if (o && !o.init && o.region === 'stack') {
      this.warn(`Reading '${o.name}' before it was given a value. Its contents are indeterminate (leftover bytes from earlier stack use) — the simulator shows those leftover bytes.`);
      o.init = true; // warn once
    }
    return this.rawRead(lv.addr, lv.t);
  }
  private allocObj(name: string, t: CType, region: Obj['region'], kind: Obj['kind']): Obj {
    const size = Math.max(1, sizeOf(t)); const al = alignOf(t);
    let addr: number;
    if (region === 'stack') {
      this.sp = Math.floor((this.sp - size) / al) * al;
      if (this.sp < STACK_TOP - STACK_SIZE + 64) throw new RuntimeError(this.curLine, 'Stack overflow (simulated): the stack region is exhausted. Real programs receive SIGSEGV when they run past the stack guard page.');
      addr = this.sp;
      for (let i = 0; i < size; i++) this.mem.set(addr + i, this.garbage());
    } else {
      const top = region === 'data' ? 'dataTop' : region === 'bss' ? 'bssTop' : 'roTop';
      addr = Math.ceil(this[top] / al) * al; this[top] = addr + size;
      for (let i = 0; i < size; i++) this.mem.set(addr + i, 0);
    }
    const o: Obj = { id: this.nextId++, name, addr, size, t, region, live: true, init: region !== 'stack', kind, frameId: this.frames.length ? this.top().id : null };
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
    if (!this.warnings.includes(msg)) {
      this.warnings.push(msg);
      this.allWarnings.push({ step: this.snaps.length, line: this.curLine, message: msg });
    }
  }
  private top() { return this.frames[this.frames.length - 1]; }

  // ---------------- views ----------------
  private describeAddr(addr: number): string {
    if (addr === 0) return 'NULL';
    const o = this.objs.slice().reverse().find(x => addr >= x.addr && addr < x.addr + Math.max(1, x.size));
    if (!o) return addr === 0 ? 'NULL' : 'not a known object';
    const off = addr - o.addr;
    const dead = o.live ? '' : ' — DANGLING: that object no longer exists';
    if (o.t.k === 'arr') {
      const es = sizeOf(o.t.of);
      if (off % es === 0) return `&${o.name}[${off / es}]${dead}`;
    }
    return off ? `${o.name} + ${off} bytes${dead}` : `&${o.name}${dead}`;
  }
  private formatVal(t: CType, v: number): string {
    if (t.k === 'ptr') return v === 0 ? 'NULL' : hex(v);
    if (t.k === 'int' && t.size === 1) { const c = charDesc(v); return c ? `${v} ${c}` : String(v); }
    return String(v);
  }
  private view(o: Obj): VarView {
    const bytes: number[] = [];
    for (let i = 0; i < o.size; i++) bytes.push(this.mem.get(o.addr + i) ?? 0);
    let display: string; let elements: string[] | undefined; let pointsTo: number | undefined; let pointsToDesc: string | undefined;
    if (o.t.k === 'arr') {
      const et = o.t.of; const es = sizeOf(et);
      elements = [];
      for (let i = 0; i < o.t.len; i++) {
        if (et.k === 'arr') elements.push(`{${Array.from({ length: et.len }, (_, j) => this.formatVal(et.of, this.rawRead(o.addr + i * es + j * sizeOf(et.of), et.of, false))).join(', ')}}`);
        else elements.push(this.formatVal(et, this.rawRead(o.addr + i * es, et, false)));
      }
      if (et.k === 'int' && et.size === 1) {
        let s = ''; for (let i = 0; i < o.t.len; i++) { const b = bytes[i]; s += b === 0 ? '\\0' : b >= 32 && b < 127 ? String.fromCharCode(b) : `\\x${b.toString(16)}`; }
        display = `"${s}"`;
      } else display = `{${elements.join(', ')}}`;
    } else {
      const v = this.rawRead(o.addr, o.t, false);
      display = this.formatVal(o.t, v);
      if (o.t.k === 'ptr') { pointsTo = v; pointsToDesc = this.describeAddr(v); }
    }
    if (!o.init) display = `? (uninitialized: ${display})`;
    return { name: o.name, type: typeName(o.t), addr: o.addr, size: o.size, bytes, display, region: o.region, initialized: o.init, isPointer: o.t.k === 'ptr', pointsTo, pointsToDesc, elements, kind: o.kind };
  }
  private snap(kind: Snapshot['kind'], line: number, explanation: string, error?: string) {
    if (this.snaps.length >= MAX_STEPS) throw new StepLimit();
    const frames: FrameView[] = this.frames.map(f => ({
      id: f.id, func: f.func, callLine: f.callLine, args: f.argText,
      vars: this.objs.filter(o => o.live && o.frameId === f.id && o.region === 'stack').map(o => this.view(o)),
    }));
    const globals = this.objs.filter(o => o.live && o.region !== 'stack').map(o => this.view(o));
    const fr = this.top();
    this.snaps.push({
      step: this.snaps.length, line, kind, func: fr ? fr.func : '(startup)',
      caller: this.frames.length > 1 ? this.frames[this.frames.length - 2].func : null,
      depth: this.frames.length, explanation, frames, globals, output: this.out,
      changed: [...this.dirty], warnings: [...this.warnings], error,
    });
    this.dirty.clear(); this.warnings = []; this.notes = []; this.reads.clear();
  }

  // ---------------- scopes ----------------
  private lookup(name: string, line: number): Obj {
    const f = this.top();
    if (f) for (let i = f.scopes.length - 1; i >= 0; i--) { const o = f.scopes[i].get(name); if (o) return o; }
    const g = this.globalsScope.get(name);
    if (g) return g;
    throw new RuntimeError(line, `'${name}' undeclared (first use in this function)`);
  }
  private isDeclared(name: string): boolean {
    const f = this.top();
    return !!(f && f.scopes.some(sc => sc.has(name))) || this.globalsScope.has(name);
  }
  private pushScope() { this.top().scopes.push(new Map()); return this.sp; }
  private popScope(savedSp: number) {
    const sc = this.top().scopes.pop()!;
    sc.forEach(o => { if (o.region === 'stack') o.live = false; });
    this.sp = savedSp;
  }

  // ---------------- expressions ----------------
  private lval(e: Expr): LVal {
    switch (e.e) {
      case 'id': { const o = this.lookup(e.name, e.line); return { addr: o.addr, t: o.t, obj: o, name: o.name }; }
      case 'index': {
        const base = this.rval(e.a); const idx = this.rval(e.i);
        if (!isPtr(base.t)) throw new RuntimeError(e.line, 'subscripted value is neither array nor pointer');
        const et = (base.t as any).to as CType;
        if (e.a.e === 'id') {
          const o = this.lookup(e.a.name, e.line);
          if (o.t.k === 'arr' && (idx.v < 0 || idx.v >= o.t.len)) {
            const victim = this.objAt(base.v + idx.v * sizeOf(et), sizeOf(et));
            this.warn(`Out-of-bounds: ${o.name}[${idx.v}] — '${o.name}' only has indexes 0..${o.t.len - 1}. This is undefined behavior${victim ? `; in this simulated memory layout it touches '${victim.name}'` : ''}.`);
          }
        }
        return { addr: base.v + idx.v * sizeOf(et), t: et, name: `${e.a.src}[${idx.v}]` };
      }
      case 'un':
        if (e.op === '*') {
          const p = this.rval(e.a);
          if (!isPtr(p.t)) throw new RuntimeError(e.line, "invalid type argument of unary '*' (have '" + typeName(p.t) + "')");
          return { addr: p.v, t: (p.t as any).to, name: `*${e.a.src}` };
        }
    }
    throw new RuntimeError(e.line, `lvalue required: '${e.src}' is not something you can assign to or take the address of`);
  }
  private decay(lv: LVal): Val {
    if (lv.t.k === 'arr') return { t: { k: 'ptr', to: lv.t.of }, v: lv.addr };
    const v = this.load(lv);
    return { t: lv.t, v };
  }
  private toBool(v: Val) { return v.v !== 0; }
  private convert(v: Val, t: CType): Val {
    if (t.k === 'void') return { t, v: 0 };
    return { t, v: wrap(BigInt(Math.trunc(v.v)), t) };
  }

  private arith(op: string, a: Val, b: Val, e: Expr): Val {
    // pointer arithmetic
    if (isPtr(a.t) || isPtr(b.t)) {
      if (op === '+' || op === '-') {
        if (isPtr(a.t) && isPtr(b.t) && op === '-') return { t: T.long, v: (a.v - b.v) / sizeOf((a.t as any).to) };
        const [p, n] = isPtr(a.t) ? [a, b] : [b, a];
        const es = sizeOf((p.t as any).to);
        return { t: p.t, v: op === '+' ? p.v + n.v * es : p.v - n.v * es };
      }
      if (['==', '!=', '<', '>', '<=', '>='].includes(op)) return { t: T.int, v: cmp(op, a.v, b.v) ? 1 : 0 };
      throw new RuntimeError(e.line, `invalid operands to binary ${op} (pointer)`);
    }
    if (op === '<<' || op === '>>') {
      const lt = promote(a.t);
      const bits = sizeOf(lt) * 8;
      if (b.v < 0 || b.v >= bits) this.warn(`Shift count ${b.v} is negative or >= width of type (${bits} bits): undefined behavior.`);
      const av = BigInt(a.v), n = BigInt(b.v & (bits - 1));
      if (op === '<<' && (lt as any).signed && a.v < 0) this.warn('Left-shifting a negative signed value is undefined behavior.');
      const exact = op === '<<' ? av << n : av >> n;
      const res = wrap(exact, lt);
      if (op === '<<' && (lt as any).signed && a.v >= 0 && BigInt(res) !== exact) this.warn(`'${e.src}': the result ${exact} does not fit in ${typeName(lt)} — shifting a 1 into or past the sign bit of a signed type is undefined behavior. Use an unsigned operand (for example 1u << 31).`);
      return { t: lt, v: res };
    }
    const ct = common(a.t, b.t);
    const x = BigInt(wrap(BigInt(a.v), ct)), y = BigInt(wrap(BigInt(b.v), ct));
    let r: bigint;
    switch (op) {
      case '+': r = x + y; break;
      case '-': r = x - y; break;
      case '*': r = x * y; break;
      case '/': case '%':
        if (y === 0n) throw new RuntimeError(e.line, `Floating point exception (simulated SIGFPE): integer ${op === '/' ? 'division' : 'remainder'} by zero in '${e.src}'. On x86-64 the 'div' instruction raises a divide-error exception (#DE) and the kernel sends SIGFPE.`);
        r = op === '/' ? x / y : x % y; break;
      case '&': r = x & y; break;
      case '|': r = x | y; break;
      case '^': r = x ^ y; break;
      default: return { t: T.int, v: cmp(op, Number(x), Number(y)) ? 1 : 0 };
    }
    const w = wrap(r, ct);
    if ((ct as any).signed && BigInt(w) !== r) this.warn(`Signed integer overflow in '${e.src}': the true result ${r} does not fit in ${typeName(ct)}. This is undefined behavior in C; the simulator shows the two's-complement wrap-around (${w}) that most hardware produces, but compilers may assume it never happens.`);
    if (!(ct as any).signed && BigInt(w) !== r) this.notes.push(`unsigned wrap-around: ${r} → ${w} (modulo 2^${sizeOf(ct) * 8}, well-defined for unsigned types)`);
    return { t: ct, v: w };
  }

  rval(e: Expr): Val {
    switch (e.e) {
      case 'num': return { t: e.t, v: e.v };
      case 'str': { const o = this.literal(e.v); return { t: { k: 'ptr', to: T.char }, v: o.addr }; }
      case 'id': {
        if (!this.isDeclared(e.name)) {
          if (e.name === 'NULL') return { t: { k: 'ptr', to: T.void }, v: 0 };
          if (e.name === 'true' || e.name === 'false') return { t: T.int, v: e.name === 'true' ? 1 : 0 };
        }
        const o = this.lookup(e.name, e.line);
        const v = this.decay({ addr: o.addr, t: o.t, obj: o, name: o.name });
        if (o.t.k !== 'arr') this.reads.set(o.name, this.formatVal(o.t, v.v));
        return v;
      }
      case 'index': { const lv = this.lval(e); const v = this.decay(lv); this.reads.set(lv.name, this.formatVal(lv.t, v.v)); return v; }
      case 'cast': return this.convert(this.rval(e.a), e.t);
      case 'sizeofT': return { t: T.ulong, v: sizeOf(e.t) };
      case 'sizeofE': {
        if (e.a.e === 'id') return { t: T.ulong, v: sizeOf(this.lookup(e.a.name, e.line).t) };
        if (e.a.e === 'str') return { t: T.ulong, v: e.a.v.length + 1 };
        const saved = new Map(this.mem); const v = this.rval(e.a); this.mem = saved; // sizeof does not evaluate its operand
        return { t: T.ulong, v: sizeOf(v.t) };
      }
      case 'comma': this.rval(e.a); return this.rval(e.b);
      case 'cond': return this.toBool(this.rval(e.c)) ? this.rval(e.a) : this.rval(e.b);
      case 'un': {
        switch (e.op) {
          case '&': {
            if (e.a.e === 'id') { const o = this.lookup(e.a.name, e.line); return { t: { k: 'ptr', to: o.t }, v: o.addr }; }
            const lv = this.lval(e.a); return { t: { k: 'ptr', to: lv.t }, v: lv.addr };
          }
          case '*': { const lv = this.lval(e); const v = this.decay(lv); this.reads.set(`*${e.a.src}`, this.formatVal(lv.t, v.v)); return v; }
          case '!': return { t: T.int, v: this.toBool(this.rval(e.a)) ? 0 : 1 };
          case '~': { const a = this.rval(e.a); const t = promote(a.t); return { t, v: wrap(~BigInt(a.v), t) }; }
          case '-': { const a = this.rval(e.a); const t = promote(a.t); const r = -BigInt(a.v); const w = wrap(r, t); if ((t as any).signed && BigInt(w) !== r) this.warn(`Signed overflow negating ${a.v}: undefined behavior.`); return { t, v: w }; }
          case '+': { const a = this.rval(e.a); return { t: promote(a.t), v: a.v }; }
          case 'pre++': case 'pre--': {
            const lv = this.lval(e.a); const old = this.decay(lv);
            const r = this.arith(e.op === 'pre++' ? '+' : '-', old, { t: T.int, v: 1 }, e);
            const nv = this.convert(r, lv.t); this.store(lv, nv.v);
            this.notes.push(`${e.src}: ${lv.name} changes ${this.formatVal(lv.t, old.v)} → ${this.formatVal(lv.t, nv.v)}, and the expression's value is the NEW value ${this.formatVal(lv.t, nv.v)}`);
            return nv;
          }
        }
        break;
      }
      case 'post': {
        const lv = this.lval(e.a); const old = this.decay(lv);
        const r = this.arith(e.op === '++' ? '+' : '-', old, { t: T.int, v: 1 }, e);
        const nv = this.convert(r, lv.t); this.store(lv, nv.v);
        this.notes.push(`${e.src}: ${lv.name} changes ${this.formatVal(lv.t, old.v)} → ${this.formatVal(lv.t, nv.v)}; the expression's value is the OLD value ${this.formatVal(lv.t, old.v)}`);
        return old;
      }
      case 'bin': {
        if (e.op === '&&') { const a = this.rval(e.a); if (!this.toBool(a)) { this.notes.push(`short-circuit: '${e.a.src}' is false, so '${e.b.src}' is NOT evaluated`); return { t: T.int, v: 0 }; } return { t: T.int, v: this.toBool(this.rval(e.b)) ? 1 : 0 }; }
        if (e.op === '||') { const a = this.rval(e.a); if (this.toBool(a)) { this.notes.push(`short-circuit: '${e.a.src}' is true, so '${e.b.src}' is NOT evaluated`); return { t: T.int, v: 1 }; } return { t: T.int, v: this.toBool(this.rval(e.b)) ? 1 : 0 }; }
        const a = this.rval(e.a), b = this.rval(e.b);
        if (['<', '>', '<=', '>='].includes(e.op) && isInt(a.t) && isInt(b.t)) {
          const ct = common(a.t, b.t);
          if (!(ct as any).signed && ((a.v < 0) || (b.v < 0))) this.notes.push(`mixed signed/unsigned comparison: the negative operand is converted to ${typeName(ct)} (${wrap(BigInt(Math.min(a.v, b.v)), ct)}) before comparing`);
        }
        return this.arith(e.op, a, b, e);
      }
      case 'assign': {
        const lv = this.lval(e.a);
        if (lv.t.k === 'arr') throw new RuntimeError(e.line, `assignment to expression with array type ('${e.a.src}'). Arrays cannot be assigned as a whole in C — copy elements or use strcpy/memcpy.`);
        let rv = this.rval(e.b);
        if (e.op !== '=') {
          const old = this.decay(lv);
          rv = this.arith(e.op.slice(0, -1), old, rv, e);
        }
        const nv = this.convert(rv, lv.t);
        if (lv.t.k === 'int' && rv.t.k === 'int' && nv.v !== rv.v) this.notes.push(`value ${rv.v} does not fit in ${typeName(lv.t)}; it is converted to ${nv.v} (only the low ${sizeOf(lv.t) * 8} bits are kept)`);
        const before = lv.obj && !lv.obj.init ? '?' : this.formatVal(lv.t, this.rawRead(lv.addr, lv.t, false));
        this.store(lv, nv.v);
        this.notes.push(`${lv.name} ${e.op} ... : ${lv.name} was ${before}, now ${this.formatVal(lv.t, nv.v)} (stored at ${hex(lv.addr)})`);
        return nv;
      }
      case 'call': return this.call(e) ?? { t: T.void, v: 0 };
    }
    throw new RuntimeError(e.line, `cannot evaluate '${e.src}'`);
  }

  // ---------------- functions ----------------
  private readCString(addr: number, line: number): string {
    let s = '';
    for (let i = 0; i < 4096; i++) {
      this.curLine = line;
      const b = this.load({ addr: addr + i, t: T.uchar, name: '' });
      if (b === 0) return s;
      s += String.fromCharCode(b);
    }
    this.warn('String has no null terminator within 4096 bytes — reading ran past the end of the buffer.');
    return s;
  }
  private emit(s: string) {
    this.out += s;
    if (this.out.length > MAX_OUTPUT) throw new RuntimeError(this.curLine, 'Output limit reached (simulated sandbox limit).');
  }
  private printf(e: Expr & { e: 'call' }, args: Val[]): number {
    if (!args.length || !isPtr(args[0].t)) throw new RuntimeError(e.line, 'printf needs a format string as its first argument');
    const fmt = this.readCString(args[0].v, e.line);
    let ai = 1, out = '';
    const re = /%([-+ 0#]*)(\d+|\*)?(?:\.(\d+))?(hh|h|ll|l|z|j|t)?([diuxXcsp%o])/g;
    let last = 0, m: RegExpExecArray | null;
    while ((m = re.exec(fmt))) {
      out += fmt.slice(last, m.index); last = re.lastIndex;
      const [, flags, widthS, prec, lenMod, conv] = m;
      if (conv === '%') { out += '%'; continue; }
      const a = args[ai++];
      if (!a) { this.warn(`printf: format '%${conv}' has no matching argument (undefined behavior — real printf reads garbage from a register or the stack).`); out += '?'; continue; }
      let s: string;
      let v = a.v;
      if ('dixXuoc'.includes(conv) && !isInt(a.t)) this.warn(`printf: '%${conv}' expects an integer but the argument '${e.args[ai - 1].src}' is a pointer.`);
      if (conv === 's' && !isPtr(a.t)) throw new RuntimeError(e.line, `printf: '%s' expects a char * but got ${typeName(a.t)} — real programs usually crash here (Segmentation fault).`);
      const bits = lenMod === 'hh' ? 8 : lenMod === 'h' ? 16 : (lenMod && lenMod !== 'hh') ? 64 : 32;
      switch (conv) {
        case 'd': case 'i': s = String(wrap(BigInt(v), { k: 'int', size: (bits / 8) as any, signed: true, name: '' })); break;
        case 'u': s = String(wrap(BigInt(v), { k: 'int', size: (bits / 8) as any, signed: false, name: '' })); break;
        case 'x': case 'X': case 'o': {
          const u = BigInt.asUintN(bits, BigInt(v));
          s = u.toString(conv === 'o' ? 8 : 16); if (conv === 'X') s = s.toUpperCase();
          if (flags.includes('#') && u !== 0n) s = (conv === 'o' ? '0' : conv === 'x' ? '0x' : '0X') + s;
          break;
        }
        case 'c': s = String.fromCharCode(v & 0xff); break;
        case 's': s = this.readCString(v, e.line); if (prec !== undefined) s = s.slice(0, +prec); break;
        case 'p': s = v === 0 ? '(nil)' : hex(v); break;
        default: s = '';
      }
      if (prec !== undefined && 'diuxXo'.includes(conv)) { const neg = s.startsWith('-'); const d = neg ? s.slice(1) : s; s = (neg ? '-' : '') + d.padStart(+prec, '0'); }
      if (flags.includes('+') && 'di'.includes(conv) && !s.startsWith('-')) s = '+' + s;
      const width = widthS === '*' ? (args[ai++]?.v ?? 0) : widthS ? +widthS : 0;
      if (s.length < width) {
        if (flags.includes('-')) s = s.padEnd(width);
        else if (flags.includes('0') && conv !== 's' && conv !== 'c' && prec === undefined) { const neg = /^[-+]/.test(s) ? s[0] : ''; s = neg + s.slice(neg.length).padStart(width - neg.length, '0'); }
        else s = s.padStart(width);
      }
      out += s;
    }
    out += fmt.slice(last);
    if (ai < args.length) this.warn(`printf: ${args.length - ai} extra argument(s) not used by the format string.`);
    this.emit(out);
    this.notes.push(`printf wrote "${cEscape(out)}" to standard output (returns ${out.length}, the number of characters printed)`);
    return out.length;
  }

  private call(e: Expr & { e: 'call' }): Val | null {
    const args = e.args.map(a => this.rval(a));
    switch (e.name) {
      case 'printf': return { t: T.int, v: this.printf(e, args) };
      case 'putchar': this.emit(String.fromCharCode(args[0].v & 0xff)); this.notes.push(`putchar wrote ${charDesc(args[0].v) || args[0].v}`); return { t: T.int, v: args[0].v & 0xff };
      case 'puts': { const s = this.readCString(args[0].v, e.line); this.emit(s + '\n'); this.notes.push(`puts wrote "${cEscape(s)}" plus a newline`); return { t: T.int, v: s.length + 1 }; }
      case 'strlen': {
        if (!this.prog.includes.includes('string.h')) this.warn("strlen used without '#include <string.h>' — gcc reports an implicit declaration error/warning.");
        const s = this.readCString(args[0].v, e.line); this.notes.push(`strlen counted ${s.length} characters before the '\\0' terminator`); return { t: T.ulong, v: s.length };
      }
      case 'abs': return { t: T.int, v: Math.abs(args[0].v) };
    }
    const f = this.prog.funcs.get(e.name);
    if (!f) throw new RuntimeError(e.line, `implicit declaration / undefined reference to function '${e.name}' (the simulator provides printf, putchar, puts, strlen and abs from the C library)`);
    if (f.params.length !== args.length) throw new RuntimeError(e.line, `too ${args.length < f.params.length ? 'few' : 'many'} arguments to function '${e.name}' (expects ${f.params.length})`);
    return this.invoke(f, args, e.line);
  }

  private invoke(f: FuncDef, args: Val[], callLine: number | null): Val | null {
    if (this.frames.length >= MAX_DEPTH) throw new RuntimeError(this.curLine, `Stack overflow (simulated): more than ${MAX_DEPTH} nested calls. Each call pushes a new stack frame; unbounded recursion eventually exhausts the stack and the process receives SIGSEGV.`);
    const caller = this.top();
    const frame: Frame = { id: this.nextFrameId++, func: f.name, callLine, scopes: [new Map()], spAtEntry: this.sp, params: [], argText: '' };
    this.frames.push(frame);
    // illustrative: reserve 16 bytes for return address + saved frame pointer
    this.sp -= 16;
    const parts: string[] = [];
    f.params.forEach((p, i) => {
      const o = this.allocObj(p.name || `arg${i}`, p.t, 'stack', 'param');
      const v = this.convert(args[i], p.t);
      this.rawWrite(o.addr, p.t, v.v); o.init = true; this.dirty.add(o.addr);
      frame.scopes[0].set(p.name, o); frame.params.push(o);
      parts.push(`${p.name} = ${this.formatVal(p.t, v.v)}`);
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
    if (f.name === 'main' && !ret) ret = { t: T.int, v: 0 };
    if (ret && f.ret.k !== 'void') ret = this.convert(ret, f.ret);
    // destroy frame
    this.objs.forEach(o => { if (o.frameId === frame.id && o.region === 'stack') o.live = false; });
    this.frames.pop();
    this.sp = frame.spAtEntry;
    if (caller) {
      this.curLine = callLine!;
      this.snap('returned', callLine!, `${f.name}() returned${ret && f.ret.k !== 'void' ? ' ' + this.formatVal(f.ret, ret.v) : ''} to ${caller.func}(). Its stack frame is removed: its local variables no longer exist (their bytes may still be in memory, but using them is undefined behavior). Execution continues in ${caller.func} at line ${callLine}.`);
    }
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
    const v = this.rval(c); const b = this.toBool(v);
    this.snap('cond', line, this.explainExpr(`${what}: evaluate '${c.src}' → ${v.v} (${b ? 'true' : 'false'}; in C any non-zero value is true). ${b ? yes : no}`));
    return b;
  }
  private initObj(o: Obj, init: Init, line: number) {
    const writeAt = (addr: number, t: CType, ini: Init) => {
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
        ini.items.slice(0, t.len).forEach((it, i) => writeAt(addr + i * es, t.of, it));
        return;
      }
      const e = ini.kind === 'expr' ? ini.e : (ini.items[0] as any)?.e;
      if (!e) throw new RuntimeError(line, 'empty scalar initializer');
      const v = this.convert(this.rval(e), t);
      this.rawWrite(addr, t, v.v);
    };
    writeAt(o.addr, o.t, init);
    o.init = true; this.dirty.add(o.addr);
  }
  private declare(d: Decl, line: number) {
    this.curLine = line;
    const f = this.top();
    if (f.scopes[f.scopes.length - 1].has(d.name)) throw new RuntimeError(line, `redeclaration of '${d.name}' in the same scope`);
    if (d.isStatic) {
      const key = `${f.func}::${d.name}`;
      const o = this.statics.get(key)!; // created once at program start (see run)
      f.scopes[f.scopes.length - 1].set(d.name, o);
      this.snap('stmt', line, `static local '${d.name}' is NOT created on the stack. It lives in ${o.region === 'data' ? '.data' : '.bss'} for the whole program, was initialized once before main() started, and keeps its value between calls. The initializer does NOT run again here — the current value is ${this.formatVal(o.t, this.rawRead(o.addr, o.t, false))}.`);
      return;
    }
    const o = this.allocObj(d.name, d.t, 'stack', 'local');
    o.isConst = d.isConst;
    f.scopes[f.scopes.length - 1].set(d.name, o);
    this.dirty.add(o.addr);
    if (d.init) {
      this.initObj(o, d.init, line);
      this.snap('stmt', line, this.explainExpr(`Declare ${typeName(d.t)} ${d.name}: ${sizeOf(d.t)} byte(s) reserved on the stack at ${hex(o.addr)} and initialized to ${this.view(o).display}.`));
    } else {
      this.snap('stmt', line, `Declare ${typeName(d.t)} ${d.name}: ${sizeOf(d.t)} byte(s) reserved on the stack at ${hex(o.addr)}. No initializer, so the bytes still hold whatever was there before (shown as '?' — indeterminate).`);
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
        if (st.body.s !== 'block') throw new RuntimeError(st.line, 'switch body must be a block in this simulator');
        const body = st.body.body;
        let start = -1;
        body.forEach((s, i) => { if (start < 0 && s.s === 'case' && s.v && this.rval(s.v).v === v.v) start = i; });
        const matched = start >= 0;
        if (!matched) start = body.findIndex(s => s.s === 'case' && s.v === null);
        this.snap('cond', st.line, this.explainExpr(`switch: '${st.c.src}' is ${v.v}. ${matched ? `Jump to 'case ${v.v}:' (line ${body[start].line}).` : start >= 0 ? `No case matches; jump to 'default:' (line ${body[start].line}).` : 'No case matches and there is no default: skip the whole switch.'}`));
        if (start < 0) return 'normal';
        const saved = this.pushScope();
        try {
          for (let i = start; i < body.length; i++) {
            const s = body[i];
            if (s.s === 'case') { if (i !== start) this.snap('loop', s.line, `Fall-through: no 'break' before this label, so execution continues into ${s.v ? `case ${s.v.src}` : 'default'}.`); continue; }
            const fl = this.exec(s);
            if (fl === 'break') { this.snap('loop', s.line, 'break: leave the switch.'); return 'normal'; }
            if (fl !== 'normal') return fl;
          }
        } finally { this.popScope(saved); }
        return 'normal';
      }
      case 'case': throw new RuntimeError(st.line, "'case' label not within a switch statement");
      case 'break': return 'break';
      case 'continue': this.snap('loop', st.line, 'continue: skip the rest of this loop body and go to the next iteration.'); return 'continue';
      case 'return': {
        const v = st.e ? this.rval(st.e) : null;
        this.snap('return', st.line, this.explainExpr(`return${v ? ` '${st.e!.src}' → ${v.v}` : ''}: ${this.top().func}() finishes${v ? ` and hands ${v.v} back to its caller (on x86-64 the return value travels in the RAX register)` : ''}.`));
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
        case 'decl': s.decls.filter(d => d.isStatic).forEach(d => this.initGlobal(d, `${func}::${d.name}`, 'static', `${d.name} (static in ${func})`)); break;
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
    } catch (err) {
      if (err instanceof CompileError) return { ok: false, compileError: { line: err.line, message: err.message }, snapshots: [], output: '', exitCode: null, allWarnings: [] };
      throw err;
    }
    let exitCode: number | null = null;
    try {
      for (const d of this.prog.globals) {
        this.curLine = d.line;
        this.initGlobal(d, d.name, 'global', d.name);
      }
      this.prog.funcs.forEach(f => { if (f.body) this.collectStatics(f.body, f.name); });
      const g = this.objs.length;
      this.snap('start', 0, `Program loaded (simulated). ${g ? 'Globals and static variables already exist before main() runs: initialized ones in .data, zero/uninitialized ones in .bss (filled with 0). ' : ''}String literals will live in read-only .rodata. Next: the C runtime calls main().`);
      const ret = this.invoke(this.prog.funcs.get('main')!, [], null);
      exitCode = ret ? ret.v & 0xff : 0;
      this.snap('end', this.prog.funcs.get('main')!.body!.endLine, `main() returned ${ret ? ret.v : 0}. The C runtime calls exit(${ret ? ret.v : 0}): stdout is flushed, then the exit_group system call ends the process. A shell sees exit status ${exitCode} (in 'echo $?').`);
    } catch (err) {
      if (err instanceof RuntimeError) {
        this.snaps.length = Math.min(this.snaps.length, MAX_STEPS - 1);
        this.snap('error', err.line, `The program stopped at line ${err.line}.`, err.message);
        exitCode = 139;
      } else if (err instanceof PrecisionLimit) {
        this.snaps.length = Math.min(this.snaps.length, MAX_STEPS - 1);
        this.snap('error', this.curLine, `The simulator stopped at line ${this.curLine}.`, `This step produces the ${err.type} value ${err.exact}, which needs more than 53 bits. The simulator stores numbers in JavaScript doubles and cannot hold it exactly, so it stops rather than show a wrong result. Switch to Real gcc to run this program.`);
      } else if (err instanceof StepLimit) {
        this.snaps.pop();
        this.snap('error', this.curLine, 'Execution stopped by the simulator.', `Step limit reached (${MAX_STEPS} steps). The program may contain an infinite loop — check that the loop condition can become false.`);
      } else throw err;
    }
    return { ok: true, snapshots: this.snaps, output: this.out, exitCode, allWarnings: this.allWarnings };
  }
}

function cmp(op: string, a: number, b: number): boolean {
  switch (op) {
    case '==': return a === b; case '!=': return a !== b; case '<': return a < b;
    case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b;
  }
  return false;
}

export function runC(src: string): RunResult {
  return new Interpreter(src).run();
}
