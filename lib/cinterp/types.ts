// Type system and snapshot shapes for the educational C simulator.
// The simulator is a tree-walking interpreter for a teaching subset of C17 on an LP64 x86-64 model
// (char 1, short 2, int 4, long 8, long long 8, pointers 8 bytes; little-endian; IEEE 754 float/double).
// Integers are held exactly as BigInt; float and double as JS numbers rounded to their format.
// Addresses it produces are ILLUSTRATIVE (deterministic), not real process addresses.

export type CType =
  /** enumerators: an enum type (gcc: unsigned int underneath unless an enumerator is negative) */
  | { k: 'int'; size: 1 | 2 | 4 | 8; signed: boolean; name: string; bool?: boolean; enumerators?: [string, bigint][] }
  /** float, double, and long double: the x87 80-bit format in 16 bytes */
  | { k: 'flt'; size: 4 | 8 | 16; name: string }
  | { k: 'void' }
  /** one object per struct type (shared by every use, so `struct node *next` refers to the type being defined) */
  | { k: 'struct'; tag: string; fields: StructField[]; size: number; align: number; complete: boolean; union?: boolean }
  | { k: 'ptr'; to: CType }
  | { k: 'arr'; of: CType; len: number };

/** a member, at its byte offset (x86-64 System V layout: each member aligned to its own alignment) */
export interface StructField { name: string; t: CType; offset: number }

export const T = {
  char: { k: 'int', size: 1, signed: true, name: 'char' } as CType,
  uchar: { k: 'int', size: 1, signed: false, name: 'unsigned char' } as CType,
  schar: { k: 'int', size: 1, signed: true, name: 'signed char' } as CType,
  bool: { k: 'int', size: 1, signed: false, name: '_Bool', bool: true } as CType,
  short: { k: 'int', size: 2, signed: true, name: 'short' } as CType,
  ushort: { k: 'int', size: 2, signed: false, name: 'unsigned short' } as CType,
  int: { k: 'int', size: 4, signed: true, name: 'int' } as CType,
  uint: { k: 'int', size: 4, signed: false, name: 'unsigned int' } as CType,
  long: { k: 'int', size: 8, signed: true, name: 'long' } as CType,
  ulong: { k: 'int', size: 8, signed: false, name: 'unsigned long' } as CType,
  llong: { k: 'int', size: 8, signed: true, name: 'long long' } as CType,
  ullong: { k: 'int', size: 8, signed: false, name: 'unsigned long long' } as CType,
  float: { k: 'flt', size: 4, name: 'float' } as CType,
  double: { k: 'flt', size: 8, name: 'double' } as CType,
  ldouble: { k: 'flt', size: 16, name: 'long double' } as CType,
  void: { k: 'void' } as CType,
};

export function sizeOf(t: CType): number {
  switch (t.k) {
    case 'int': case 'flt': return t.size;
    case 'struct': return t.size;
    case 'void': return 1;
    case 'ptr': return 8;
    case 'arr': return t.len * sizeOf(t.of);
  }
}

export function alignOf(t: CType): number {
  if (t.k === 'arr') return alignOf(t.of);
  if (t.k === 'struct') return t.align;
  if (t.k === 'flt' && t.size === 16) return 16;
  return Math.min(sizeOf(t), 8);
}

export function typeName(t: CType): string {
  switch (t.k) {
    case 'int': case 'flt': return t.name;
    case 'struct': return `${t.union ? 'union' : 'struct'} ${t.tag || '<anonymous>'}`;
    case 'void': return 'void';
    case 'ptr': return typeName(t.to) + ' *';
    case 'arr': {
      // int[3][4] style
      let base: CType = t; let dims = '';
      while (base.k === 'arr') { dims += `[${base.len}]`; base = base.of; }
      return typeName(base) + dims;
    }
  }
}

export interface VarView {
  name: string;
  type: string;
  addr: number;
  size: number;
  bytes: number[];
  display: string;
  region: 'stack' | 'data' | 'bss' | 'rodata' | 'heap' | 'text' | 'lib' | 'other';
  initialized: boolean;
  note?: string;
  isPointer: boolean;
  pointsTo?: number;
  pointsToDesc?: string;
  elements?: string[];
  kind: 'local' | 'param' | 'global' | 'static' | 'literal';
  /** struct or union members (Real mode, read by gdb) */
  fields?: FieldView[];
}

export interface FieldView { name: string; type: string; offset: number; size: number; display: string; pointsTo?: number; bits?: number }
/** a struct on the heap, read by gdb through a pointer */
export interface HeapObject { addr: number; type: string; size: number; fields: FieldView[]; bytes: number[] }

export interface FrameView {
  id: number;
  func: string;
  callLine: number | null; // line in caller that made the call
  args: string;            // "a = 2, b = 3"
  vars: VarView[];
}

/** A heap block found through a pointer (Real mode). chunkField is the raw glibc size field read by gdb. */
export interface HeapBlock {
  addr: number; chunkField: number; ptrs: string[];
  /** the line whose source is free(p) for a pointer to this block — inferred from the source, not from memory */
  freedAtLine?: number; mapping: 'heap' | 'mmap' | 'gone';
}

/**
 * One evaluated (sub)expression, recorded by the simulator while it ran: every panel that explains a
 * calculation reads these, so the values shown are the values the program used.
 */
export interface EvalNode {
  /** source text of the subexpression */
  src: string;
  /** 'lit' 'var' 'str' 'bin' 'un' 'post' 'assign' 'init' 'cast' 'cond' 'call' 'index' 'sizeof' 'comma' 'skipped' */
  kind: string;
  /** the operator ('+', '<<', '&&', '+=', 'pre++', '*', '&', '?:' …) or the called function / variable name */
  op: string;
  /** C type of the result */
  type: string;
  /** the result as C would print it ('' when evaluation stopped with an error here) */
  value: string;
  /** the result's bit pattern in hexadecimal, `bits` wide (integers, pointers, float and double) */
  pattern?: string;
  bits?: number;
  /** order in which this node finished evaluating, within its step (1 = first) */
  seq: number;
  kids: EvalNode[];
  /** implicit conversions applied to operands or to the stored value */
  conv?: { what: string; from: string; to: string; before: string; after: string; why: string }[];
  /** a defined but notable effect (wrap-around, truncation, short-circuit, rounding) */
  note?: string;
  /** undefined behavior or an error detected while evaluating this node */
  ub?: string;
  /** assignment and initialization: the object written */
  target?: { name: string; addr: number; before: string; after: string };
}

export interface Snapshot {
  step: number;
  line: number;            // line just executed (0 = program start)
  kind: 'start' | 'stmt' | 'cond' | 'call' | 'return' | 'returned' | 'end' | 'error' | 'loop';
  func: string;
  caller: string | null;
  depth: number;
  explanation: string;
  frames: FrameView[];     // index 0 = main (bottom)
  globals: VarView[];      // globals + statics + string literals
  output: string;
  changed: number[];       // start addresses of objects written during this step
  warnings: string[];      // warnings raised during this step
  error?: string;
  /** Simulated mode: the expressions evaluated during this step, with every intermediate value */
  evals?: EvalNode[];
  /** Simulated mode: a printf-family or scanf-family call made in this step, piece by piece */
  fmt?: FmtView[];
  // Present only for Real C execution mode: values read by gdb from the live process.
  real?: { regs: Record<string, string>; pc: number; asmFunc: string | null; signal?: string; interrupted?: boolean;
    /** the process's mappings at this step (/proc/<pid>/maps) */
    maps?: { start: number; end: number; perms: string; path: string }[];
    /** malloc blocks reached through pointer variables, with glibc's real chunk size field */
    heap?: HeapBlock[];
    /** heap structs reachable through pointers, with their members */
    objects?: HeapObject[] };
}

export interface RunResult {
  ok: boolean;
  compileError?: { line: number; message: string };
  snapshots: Snapshot[];
  output: string;
  exitCode: number | null;
  allWarnings: { step: number; line: number; message: string }[];
}

/** one printf- or scanf-family call, as the format diagram draws it (plain strings: snapshots stay plain data) */
export interface FmtView {
  fn: string;
  dir: 'out' | 'in';
  format: string;
  pieces: FmtPieceView[];
  out?: string;                                          // printf family: the characters produced
  input?: { text: string; from: number; to: number };    // scanf family: the input, and the part this call consumed
  ret: number; retNote: string;
  issues: string[];
  /** the call's arguments in order — the fixed ones (format, buffer, size) then the variadic ones — with
   *  their x86-64 System V class: gp = integer register / stack, sse = xmm register, mem = always on the stack */
  args: FmtArgView[]; nFixed: number;
}
export interface FmtArgView { src: string; type: string; cls: 'gp' | 'sse' | 'mem' }
export interface FmtPartsView { padL: string; sign: string; prefix: string; zeros: string; body: string; padR: string }
export interface FmtPieceView {
  raw: string;
  kind: 'lit' | 'spec' | 'bad' | 'ws';
  text?: string;                                         // printf: what this piece printed
  conv?: {
    flags: string; width?: string; prec?: string; len: string; conv: string; pos?: number;
    wants: string; reg: 'gp' | 'sse' | 'mem'; bytes: number;
    fetched: string; converted?: string; argIdx: number[];
    parts: FmtPartsView;
    int?: { base: number; value: string; steps: [string, string, string][] };   // n ÷ base = q remainder r
    flt?: { exact: string; digits: string; dropped: string; roundedUp: boolean; exp10?: number; gStyle?: string; gP?: number; hex?: { lead: string; frac: string; exp: number; bits: number } };
    notes: string[]; ub?: string; stored?: string;
  };
  scan?: { skipped: [number, number]; item: [number, number]; ok: boolean; note: string; failure?: string; stored?: string; argIdx?: number; wants: string; suppress: boolean };
}
