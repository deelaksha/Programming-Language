// Parses a captured /proc/self/maps listing (lib/viz/m5-maps-data.ts) and classifies each mapping, so the
// module 5 lab can show where text, rodata, data, bss, heap, mmap, libraries and the stack really were.

export type SegKind = 'exe-hdr' | 'text' | 'rodata' | 'relro' | 'data' | 'heap' | 'lib' | 'anon' | 'stack' | 'kernel-vdso' | 'vsyscall';
export interface Region {
  start: bigint; end: bigint; perms: string; offset: number; path: string;
  kind: SegKind; label: string; explain: string; line: string;
}
export interface VarAddr { name: string; claimed: string; addr: bigint }

const EXPLAIN: Record<SegKind, [string, string]> = {
  'exe-hdr': ['ELF headers + dynamic-linking tables', 'The first page of the executable file: ELF and program headers, .interp, .dynsym, .dynstr and relocation tables. Read-only, not executable.'],
  text: ['text (code)', 'The program\'s machine code (.text, .plt, .init). r-x: readable and executable but NOT writable, so a bug cannot overwrite instructions.'],
  rodata: ['rodata', 'Read-only data: string literals, const globals (.rodata) and unwinding tables (.eh_frame). Writing here raises SIGSEGV.'],
  relro: ['RELRO (GOT, .dynamic)', 'Written by the dynamic loader while it resolves symbols, then made read-only ("RELocation Read-Only") with mprotect before main runs. Same file offset as the next mapping: one page of the file mapped twice.'],
  data: ['data + bss', 'Writable globals and statics. .data holds those with a non-zero initial value (copied from the file); .bss holds zero-initialised ones, which take no space in the file: the kernel provides zero-filled memory.'],
  heap: ['heap', 'The region malloc grows with the brk system call. It starts at a random gap after the program\'s data. Small malloc blocks come from here.'],
  lib: ['shared library', 'A shared library (libc, the dynamic loader). Each one is mapped with the same pattern as the program: headers, r-x code, read-only data, RELRO and rw data.'],
  anon: ['anonymous mmap', 'Memory not backed by any file ("anonymous"), created with mmap: big malloc blocks, thread stacks, the loader\'s own data. The kernel may merge neighbouring anonymous mappings with the same permissions into one line.'],
  stack: ['stack (main thread)', 'Local variables, saved registers and return addresses. It starts near the top of the user address space and grows DOWN, toward lower addresses, on demand.'],
  'kernel-vdso': ['vdso / vvar', 'Pages the kernel maps into every process so calls such as clock_gettime can run without entering the kernel (vDSO = virtual dynamic shared object; vvar = its data).'],
  vsyscall: ['vsyscall (legacy)', 'An old fixed-address page kept for compatibility. It sits in the top half of the 64-bit space; on current kernels it is execute-only emulation.'],
};

export function parseMaps(text: string): Region[] {
  const out: Region[] = [];
  let exePath = '';
  for (const line of text.split('\n')) {
    const m = /^([0-9a-f]+)-([0-9a-f]+) (\S{4}) ([0-9a-f]+) \S+ \d+\s*(.*)$/.exec(line);
    if (!m) continue;
    const [, a, b, perms, off, rawPath] = m;
    const path = rawPath.trim();
    if (!exePath && path && !path.startsWith('[')) exePath = path;
    const offset = parseInt(off, 16);
    let kind: SegKind;
    if (path === '[heap]') kind = 'heap';
    else if (path === '[stack]') kind = 'stack';
    else if (path.startsWith('[vvar') || path === '[vdso]') kind = 'kernel-vdso';
    else if (path === '[vsyscall]') kind = 'vsyscall';
    else if (!path) kind = 'anon';
    else if (path !== exePath) kind = 'lib';
    else if (perms.includes('x')) kind = 'text';
    else if (perms.includes('w')) kind = 'data';
    else if (offset === 0) kind = 'exe-hdr';
    else {
      // read-only, after the code: the first such mapping is rodata; a second one with the same offset is RELRO
      const prev = out[out.length - 1];
      kind = prev && prev.path === path && prev.kind === 'rodata' ? 'relro' : 'rodata';
    }
    out.push({ start: BigInt('0x' + a), end: BigInt('0x' + b), perms, offset, path, kind, label: EXPLAIN[kind][0], explain: EXPLAIN[kind][1], line });
  }
  return out;
}

/** Lines such as "counter (data)   0x5586e2d07010" printed before the maps listing. */
export function parseVars(text: string): VarAddr[] {
  const out: VarAddr[] = [];
  for (const line of text.split('\n')) {
    const m = /^(\w+)\s+\((\w+)\)\s+0x([0-9a-f]+)$/.exec(line.trim());
    if (m) out.push({ name: m[1], claimed: m[2], addr: BigInt('0x' + m[3]) });
  }
  return out;
}

export const regionOf = (rs: Region[], a: bigint) => rs.findIndex(r => a >= r.start && a < r.end);

export const hexB = (v: bigint) => '0x' + v.toString(16);

/** Human size of a mapping: "4 KiB", "132 KiB", "1.0 MiB". */
export function sizeStr(r: Region): string {
  const n = Number(r.end - r.start);
  if (n >= 1 << 20) return (n / (1 << 20)).toFixed(1) + ' MiB';
  return Math.round(n / 1024) + ' KiB';
}

/** Which kinds a printed variable label is expected to fall in. */
export const EXPECT: Record<string, SegKind[]> = {
  text: ['text'], rodata: ['rodata'], data: ['data'], bss: ['data'], heap: ['heap'], mmap: ['anon'], libc: ['lib'], stack: ['stack'],
};
