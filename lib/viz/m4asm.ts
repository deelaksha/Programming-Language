// Logic for lab m4-asm: System V AMD64 argument classification (view 'abi') and a tiny x86-64
// interpreter for the exact gcc listings of sum_to at -O0/-O1/-O2/-Os (view 'opt').
import * as D from './m4data';

/* ================= calling convention ================= */
export type ArgType = 'char' | 'int' | 'long' | 'ptr' | 'double';
export type RetType = ArgType | 'void';
export const INT_REGS64 = ['rdi', 'rsi', 'rdx', 'rcx', 'r8', 'r9'];
const INT_REGS32 = ['edi', 'esi', 'edx', 'ecx', 'r8d', 'r9d'];
const INT_REGS8 = ['dil', 'sil', 'dl', 'cl', 'r8b', 'r9b'];
export const SSE_REGS = ['xmm0', 'xmm1', 'xmm2', 'xmm3', 'xmm4', 'xmm5', 'xmm6', 'xmm7'];
export const CALLER_SAVED = ['rax', 'rcx', 'rdx', 'rsi', 'rdi', 'r8', 'r9', 'r10', 'r11', 'xmm0–xmm15'];
export const CALLEE_SAVED = ['rbx', 'rbp', 'r12', 'r13', 'r14', 'r15'];
export const C_TYPE: Record<ArgType, string> = { char: 'char', int: 'int', long: 'long', ptr: 'char *', double: 'double' };

export interface ArgPlace {
  i: number; type: ArgType; cls: 'INTEGER' | 'SSE';
  reg?: string;          // full register (rdi, xmm0…)
  regView?: string;      // the part actually holding the value (edi for an int)
  stackSlot?: number;    // 0 = first stack argument
  callerAt?: string;     // where it is at the call instruction
  calleeAt?: string;     // where the callee finds it after push rbp; mov rbp, rsp
}
export interface AbiPlan { args: ArgPlace[]; stackSlots: number; padding: number; ret: string; note: string }

export function classify(types: ArgType[], ret: RetType = 'long'): AbiPlan {
  let gi = 0, si = 0, slot = 0;
  const args: ArgPlace[] = types.map((type, i) => {
    const cls = type === 'double' ? 'SSE' : 'INTEGER';
    if (cls === 'INTEGER' && gi < 6) {
      const k = gi++;
      return { i, type, cls, reg: INT_REGS64[k], regView: type === 'int' ? INT_REGS32[k] : type === 'char' ? INT_REGS8[k] : INT_REGS64[k], callerAt: INT_REGS64[k], calleeAt: INT_REGS64[k] };
    }
    if (cls === 'SSE' && si < 8) { const r = SSE_REGS[si++]; return { i, type, cls, reg: r, regView: r, callerAt: r, calleeAt: r }; }
    const s = slot++;
    return { i, type, cls, stackSlot: s, callerAt: s === 0 ? '[rsp]' : `[rsp+${8 * s}]`, calleeAt: `${16 + 8 * s}[rbp]` };
  });
  const padding = slot % 2 ? 8 : 0;   // rsp must be a multiple of 16 at the call instruction
  const retLoc = ret === 'void' ? 'nothing' : ret === 'double' ? 'xmm0' : ret === 'int' ? 'eax' : ret === 'char' ? 'al' : 'rax';
  return { args, stackSlots: slot, padding, ret: retLoc,
    note: `${Math.min(gi, 6)} integer register(s), ${si} SSE register(s), ${slot} stack slot(s)${padding ? ' + 8 bytes of padding to keep the stack 16-byte aligned at the call' : ''}.` };
}

export const ABI_PRESETS: { id: string; label: string; sig: string; types: ArgType[]; ret: RetType }[] = [
  { id: 'sum8', label: 'sum8: 8 ints', sig: 'long sum8(int a, int b, int c, int d, int e, int f, int g, int h)', types: ['int', 'int', 'int', 'int', 'int', 'int', 'int', 'int'], ret: 'long' },
  { id: 'mix', label: 'mix: ints, doubles, pointer', sig: 'double mix(int i, double x, long j, double y, char *p)', types: ['int', 'double', 'long', 'double', 'ptr'], ret: 'double' },
];

/** The callee's register spill order at -O0 (first lines after mov rbp, rsp), read from the real listing. */
export function spillRegs(asm: string, fn: string): string[] {
  const lines = asm.split('\n');
  const start = lines.findIndex(l => l.startsWith(fn + ':'));
  const regs: string[] = [];
  for (let k = start + 3; k < lines.length; k++) {
    const m = /^\t(?:mov|movsd)\t(?:DWORD|QWORD) PTR -\d+\[rbp\], (\w+)$/.exec(lines[k]);
    if (!m) break;
    regs.push(m[1]);
  }
  return regs;
}
/** Stack arguments the callee reads: "DWORD PTR 16[rbp]" etc. */
export function stackReads(asm: string, fn: string): string[] {
  const body = asm.split(fn + ':')[1].split(/\n\w+:/)[0];
  return [...body.matchAll(/PTR (\d+)\[rbp\]/g)].map(m => `${m[1]}[rbp]`);
}

/* ================= optimisation levels ================= */
export type OptLevel = 'O0' | 'O1' | 'O2' | 'O3' | 'Os';
export const OPT_LEVELS: OptLevel[] = ['O0', 'O1', 'O2', 'O3', 'Os'];
export const OPT_ASM: Record<OptLevel, string> = { O0: D.OPT_O0, O1: D.OPT_O1, O2: D.OPT_O2, O3: D.OPT_O3, Os: D.OPT_Os };
/** .text size in bytes (readelf -SW opt.o, same flags as the listings). -O3 also has 32 bytes of .rodata.cst16 (the vector constants). */
export const OPT_TEXT_BYTES: Record<OptLevel, number> = { O0: 0x46, O1: 0x2b, O2: 0x57, O3: 0xe7, Os: 0x1b };
/** Wall-clock seconds, two runs each: sum_to(60000) called 20000 times (bench.c compiled -O0, opt.c at each level), Intel Xeon E5-2696 v4. */
export const OPT_TIMES: Record<OptLevel, [number, number]> = { O0: [3.93, 3.72], O1: [0.60, 0.61], O2: [0.86, 0.73], O3: [0.23, 0.22], Os: [0.58, 0.65] };
export const OPT_NOTES: Record<OptLevel, string> = {
  O0: 'No optimisation: every variable lives in memory on the stack (-20[rbp], -8[rbp], -4[rbp]), and each C statement is translated on its own. Easy to debug: every variable can be inspected at every line.',
  O1: 'Variables live in registers (edx = s, eax = i), the frame pointer is gone, and the loop test moved to the bottom. square_plus becomes imul + lea.',
  O2: 'Like -O1, plus the loop is unrolled by 2: one lea adds i and i+1 at once (lea edx, 1[rdx+rax*2] = s + 2i + 1), with a fix-up for odd n. More code, and on this CPU not faster than -O1.',
  O3: 'Auto-vectorised: SSE paddd adds 4 values of i at a time in xmm registers, then a horizontal sum and an unrolled tail. Biggest code, fastest here.',
  Os: 'Optimise for size: the shortest loop (inc instead of add 1, jumps instead of duplicated tests). Smallest .text.',
};
export function functionLines(asm: string, fn: string): string[] {
  const lines = asm.split('\n');
  const s = lines.findIndex(l => l === fn + ':');
  const out: string[] = [];
  for (let k = s; k < lines.length; k++) {
    if (k > s && /^[A-Za-z_]\w*:$/.test(lines[k])) break;   // next function (local labels start with .)
    if (lines[k].trim()) out.push(lines[k]);
  }
  return out;
}
export const countInsns = (lines: string[]) => lines.filter(l => l.startsWith('\t') && !/^\t\./.test(l)).length;

/* ---- tiny interpreter ---- */
type Reg = 'rax' | 'rcx' | 'rdx' | 'rsi' | 'rdi' | 'rbp' | 'rsp';
const R32: Record<string, Reg> = { eax: 'rax', ecx: 'rcx', edx: 'rdx', esi: 'rsi', edi: 'rdi' };
const R64 = new Set(['rax', 'rcx', 'rdx', 'rsi', 'rdi', 'rbp', 'rsp']);
export interface Flags { ZF: boolean; SF: boolean; OF: boolean; CF: boolean }
export interface ExecStep { line: number; text: string; regs: Record<Reg, number>; flags: Flags; mem: string | null; changed: string[]; jumped: boolean }
export interface ExecResult { result: number; insns: number; memReads: number; memWrites: number; steps: ExecStep[]; truncated: boolean }

const s32 = (x: number) => x | 0;
type Op = { k: 'reg'; r: Reg; w: 32 | 64; name: string } | { k: 'imm'; v: number } | { k: 'mem'; disp: number; base?: Reg; index?: Reg; scale: number; size: number } | { k: 'label'; l: string };
function parseOp(s: string): Op {
  s = s.trim();
  if (R32[s]) return { k: 'reg', r: R32[s], w: 32, name: s };
  if (R64.has(s)) return { k: 'reg', r: s as Reg, w: 64, name: s };
  if (/^-?\d+$/.test(s)) return { k: 'imm', v: +s };
  const m = /^(?:(DWORD|QWORD) PTR )?(-?\d+)?\[(\w+)(?:\+(\w+)(?:\*(\d))?)?\]$/.exec(s);
  if (m) {
    const reg = (x: string) => (R32[x] ?? x) as Reg;
    return { k: 'mem', size: m[1] === 'QWORD' ? 8 : 4, disp: m[2] ? +m[2] : 0, base: reg(m[3]), index: m[4] ? reg(m[4]) : undefined, scale: m[5] ? +m[5] : 1 };
  }
  return { k: 'label', l: s };
}

/** Example starting state (not real values): rsp and the return address are illustrative. */
export const START_RSP = 0x7fffffffe0d8;
const RET_ADDR = 0x401000;

export function runSumTo(level: Exclude<OptLevel, 'O3'>, n: number, maxSteps = 4000): ExecResult {
  const lines = functionLines(OPT_ASM[level], 'sum_to');
  const labels: Record<string, number> = {};
  lines.forEach((l, k) => { const m = /^(\.?\w+):$/.exec(l); if (m) labels[m[1]] = k; });
  const regs: Record<Reg, number> = { rax: 0, rcx: 0, rdx: 0, rsi: 0, rdi: n >>> 0, rbp: 0x7fffffffe100, rsp: START_RSP };
  const flags: Flags = { ZF: false, SF: false, OF: false, CF: false };
  const mem = new Map<number, number>();
  mem.set(START_RSP, RET_ADDR);
  let pc = 1, insns = 0, memReads = 0, memWrites = 0, done = false;
  const steps: ExecStep[] = [];
  const addr = (o: Extract<Op, { k: 'mem' }>) => o.disp + (o.base ? regs[o.base] : 0) + (o.index ? regs[o.index] * o.scale : 0);
  const read = (o: Op): number => {
    if (o.k === 'imm') return o.v;
    if (o.k === 'reg') return o.w === 32 ? s32(regs[o.r]) : regs[o.r];
    if (o.k === 'mem') { memReads++; const v = mem.get(addr(o)) ?? 0; return o.size === 4 ? s32(v) : v; }
    throw new Error('bad operand');
  };
  const write = (o: Op, v: number) => {
    if (o.k === 'reg') regs[o.r] = o.w === 32 ? v >>> 0 : v;    // writing a 32-bit register zero-extends into 64 bits
    else if (o.k === 'mem') { memWrites++; mem.set(addr(o), o.size === 4 ? s32(v) : v); }
  };
  const setFlags = (exact: number, res: number, cf: boolean) => { flags.ZF = res === 0; flags.SF = res < 0; flags.OF = exact !== res; flags.CF = cf; };
  while (!done && insns < 200000) {
    const text = lines[pc];
    if (text === undefined) throw new Error('ran off the end of sum_to');
    if (!text.startsWith('\t')) { pc++; continue; }
    const [mn, rest = ''] = text.trim().split('\t');
    const ops = rest ? rest.split(/,\s*(?![^[]*\])/).map(parseOp) : [];
    const before = { ...regs }; const r0 = memReads, w0 = memWrites;
    let next = pc + 1, jumped = false, memNote: string | null = null;
    const jump = (c: boolean) => { if (c) { next = labels[(ops[0] as { l: string }).l]; jumped = true; } };
    insns++;
    switch (mn) {
      case 'push': regs.rsp -= 8; mem.set(regs.rsp, read(ops[0])); memWrites++; memNote = `write 8 bytes at rsp`; break;
      case 'pop': write(ops[0], mem.get(regs.rsp) ?? 0); memReads++; regs.rsp += 8; memNote = 'read 8 bytes at rsp'; break;
      case 'mov': write(ops[0], read(ops[1])); break;
      case 'lea': { const o = ops[1] as Extract<Op, { k: 'mem' }>; write(ops[0], addr(o)); break; }   // address arithmetic only: no memory access
      case 'add': case 'sub': case 'cmp': {
        const a = read(ops[0]), b = read(ops[1]);
        const exact = mn === 'add' ? a + b : a - b; const res = s32(exact);
        setFlags(exact, res, mn === 'add' ? (a >>> 0) + (b >>> 0) > 0xffffffff : (a >>> 0) < (b >>> 0));
        if (mn !== 'cmp') write(ops[0], res);
        break;
      }
      case 'inc': { const a = read(ops[0]); const exact = a + 1, res = s32(exact); const cf = flags.CF; setFlags(exact, res, cf); write(ops[0], res); break; }
      case 'and': case 'xor': case 'test': {
        const a = read(ops[0]), b = read(ops[1]); const res = s32(mn === 'xor' ? a ^ b : a & b);
        setFlags(res, res, false); if (mn !== 'test') write(ops[0], res); break;
      }
      case 'jmp': jump(true); break;
      case 'je': jump(flags.ZF); break;
      case 'jne': jump(!flags.ZF); break;
      case 'jle': jump(flags.ZF || flags.SF !== flags.OF); break;
      case 'jl': jump(flags.SF !== flags.OF); break;
      case 'jg': jump(!flags.ZF && flags.SF === flags.OF); break;
      case 'ret': memReads++; regs.rsp += 8; done = true; memNote = 'read the return address at rsp'; break;
      default: throw new Error(`instruction ${mn} is not modelled`);
    }
    if (!memNote && (memReads > r0 || memWrites > w0)) memNote = `${memReads > r0 ? 'read' : ''}${memReads > r0 && memWrites > w0 ? ' + ' : ''}${memWrites > w0 ? 'write' : ''} memory`;
    if (steps.length < maxSteps) steps.push({ line: pc, text: text.trim(), regs: { ...regs }, flags: { ...flags }, mem: memNote, changed: (Object.keys(regs) as Reg[]).filter(k => regs[k] !== before[k]), jumped });
    pc = next;
  }
  return { result: s32(regs.rax), insns, memReads, memWrites, steps, truncated: insns > steps.length };
}
