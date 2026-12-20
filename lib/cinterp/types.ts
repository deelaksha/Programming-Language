// Type system and snapshot shapes for the educational C simulator.
// The simulator is a tree-walking interpreter for a teaching subset of C17.
// Addresses it produces are ILLUSTRATIVE (deterministic), not real process addresses.

export type CType =
  | { k: 'int'; size: 1 | 2 | 4 | 8; signed: boolean; name: string }
  | { k: 'void' }
  | { k: 'ptr'; to: CType }
  | { k: 'arr'; of: CType; len: number };

export const T = {
  char: { k: 'int', size: 1, signed: true, name: 'char' } as CType,
  uchar: { k: 'int', size: 1, signed: false, name: 'unsigned char' } as CType,
  short: { k: 'int', size: 2, signed: true, name: 'short' } as CType,
  ushort: { k: 'int', size: 2, signed: false, name: 'unsigned short' } as CType,
  int: { k: 'int', size: 4, signed: true, name: 'int' } as CType,
  uint: { k: 'int', size: 4, signed: false, name: 'unsigned int' } as CType,
  long: { k: 'int', size: 8, signed: true, name: 'long' } as CType,
  ulong: { k: 'int', size: 8, signed: false, name: 'unsigned long' } as CType,
  void: { k: 'void' } as CType,
};

export function sizeOf(t: CType): number {
  switch (t.k) {
    case 'int': return t.size;
    case 'void': return 1;
    case 'ptr': return 8;
    case 'arr': return t.len * sizeOf(t.of);
  }
}

export function alignOf(t: CType): number {
  if (t.k === 'arr') return alignOf(t.of);
  return Math.min(sizeOf(t), 8);
}

export function typeName(t: CType): string {
  switch (t.k) {
    case 'int': return t.name;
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
