// Static linking model for lab m4-link: main.o + util.o -> prog (real data in m4data.ts).
// Relocation arithmetic for x86-64 (System V psABI): R_X86_64_PC32 and R_X86_64_PLT32 both store
// the 32-bit value S + A - P, where S = symbol (or PLT entry) address, A = addend, P = address of the field.

export interface Reloc { obj: 'main.o' | 'util.o'; off: number; type: 'R_X86_64_PC32' | 'R_X86_64_PLT32'; sym: string; addend: number; insn: string; insnOff: number }
export interface Layout {
  mainText: number;   // where main.o's .text starts in prog
  utilText: number;   // where util.o's .text starts
  rodata: number;     // where main.o's .rodata (the format string) starts
  counter: number;    // address of util.o's counter (.bss)
  printfPlt: number;  // address of the PLT stub printf@plt
}
/** Real addresses from `nm prog` / `objdump -d prog` (gcc 13.3.0, ld 2.42). */
export const REAL_LAYOUT: Layout = { mainText: 0x1149, utilText: 0x118d, rodata: 0x2004, counter: 0x4014, printfPlt: 0x1050 };
export const MAIN_TEXT_SIZE = 0x44;   // readelf -S main.o: .text size

/** Real relocations: readelf -rW main.o and util.o (.rela.text). */
export const RELOCS: Reloc[] = [
  { obj: 'main.o', off: 0x17, type: 'R_X86_64_PLT32', sym: 'add', addend: -4, insnOff: 0x16, insn: 'call add' },
  { obj: 'main.o', off: 0x20, type: 'R_X86_64_PC32', sym: 'counter', addend: -4, insnOff: 0x1e, insn: 'mov edx, DWORD PTR [rip+…]  ; read counter' },
  { obj: 'main.o', off: 0x2c, type: 'R_X86_64_PC32', sym: '.rodata', addend: -4, insnOff: 0x29, insn: 'lea rax, [rip+…]  ; address of "r=%d counter=%d\\n"' },
  { obj: 'main.o', off: 0x39, type: 'R_X86_64_PLT32', sym: 'printf', addend: -4, insnOff: 0x38, insn: 'call printf' },
  { obj: 'util.o', off: 0x10, type: 'R_X86_64_PC32', sym: 'counter', addend: -4, insnOff: 0x0e, insn: 'mov eax, DWORD PTR [rip+…]  ; read counter' },
  { obj: 'util.o', off: 0x19, type: 'R_X86_64_PC32', sym: 'counter', addend: -4, insnOff: 0x17, insn: 'mov DWORD PTR [rip+…], eax  ; write counter' },
];
/** The 4 bytes at each relocation in the real linked prog (objdump -d prog), in RELOCS order. */
export const REAL_PATCHED: number[][] = [
  [0x29, 0x00, 0x00, 0x00], [0xa7, 0x2e, 0x00, 0x00], [0x8b, 0x0e, 0x00, 0x00], [0xca, 0xfe, 0xff, 0xff], [0x73, 0x2e, 0x00, 0x00], [0x6a, 0x2e, 0x00, 0x00],
];

export function symbolAddr(sym: string, L: Layout): number {
  switch (sym) {
    case 'add': return L.utilText;        // add is at offset 0 of util.o's .text
    case 'counter': return L.counter;
    case '.rodata': return L.rodata;
    case 'printf': return L.printfPlt;    // a call to a shared-library function goes to its PLT stub
    case 'main': return L.mainText;
  }
  throw new Error('unknown symbol ' + sym);
}
export const placeAddr = (r: Reloc, L: Layout) => (r.obj === 'main.o' ? L.mainText : L.utilText) + r.off;

export interface Patch { S: number; A: number; P: number; value: number; bytes: number[]; fits: boolean; target: number }
export function applyReloc(r: Reloc, L: Layout): Patch {
  const S = symbolAddr(r.sym, L), A = r.addend, P = placeAddr(r, L);
  const value = S + A - P;
  const fits = value >= -0x80000000 && value <= 0x7fffffff;
  const u = ((value % 0x100000000) + 0x100000000) % 0x100000000;
  const bytes = [0, 1, 2, 3].map(k => Math.floor(u / 2 ** (8 * k)) & 0xff);  // little-endian
  // the CPU adds the 32-bit value to the address of the NEXT instruction (= P + 4 here)
  return { S, A, P, value, bytes, fits, target: P + 4 + value };
}

export interface Sym { name: string; type: string; value: number | null; obj: string; meaning: string }
export const SYMBOLS: Sym[] = [
  { obj: 'main.o', name: 'main', type: 'T', value: 0, meaning: 'defined here, in .text (global)' },
  { obj: 'main.o', name: 'add', type: 'U', value: null, meaning: 'undefined: used here, must be defined elsewhere' },
  { obj: 'main.o', name: 'counter', type: 'U', value: null, meaning: 'undefined: declared extern' },
  { obj: 'main.o', name: 'printf', type: 'U', value: null, meaning: 'undefined: comes from libc' },
  { obj: 'util.o', name: 'add', type: 'T', value: 0, meaning: 'defined in util.o .text' },
  { obj: 'util.o', name: 'counter', type: 'B', value: 0, meaning: 'defined in util.o .bss (zero-initialised)' },
];
export interface Resolution { name: string; from: string; definedIn: string; how: string }
export const RESOLUTION: Resolution[] = [
  { name: 'add', from: 'main.o', definedIn: 'util.o', how: 'util.o defines add (T): the reference is bound to util.o\'s .text' },
  { name: 'counter', from: 'main.o', definedIn: 'util.o', how: 'util.o defines counter (B): bound to util.o\'s .bss' },
  { name: 'printf', from: 'main.o', definedIn: 'libc.so.6', how: 'no object defines it; libc.so.6 (linked by default) exports printf, so ld creates a PLT stub printf@plt and a GOT slot filled at run time' },
];
