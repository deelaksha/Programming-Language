// ELF layout logic for lab m4-elf: parses the real readelf output in m4data.ts and maps
// file offsets <-> virtual addresses through the PT_LOAD program headers.
import * as D from './m4data';

export interface Section { nr: number; name: string; type: string; addr: number; off: number; size: number; flags: string; align: number }
export interface Segment { idx: number; type: string; off: number; vaddr: number; filesz: number; memsz: number; flags: string; align: number; sections: string[] }
export interface ElfFile {
  id: 'exe' | 'obj'; name: string; kind: string; fileSize: number; entry: number;
  phoff: number; phnum: number; phentsize: number; shoff: number; shnum: number; shentsize: number;
  sections: Section[]; segments: Segment[]; header: string; sectionText: string; segmentText: string;
}

export function parseSections(text: string): Section[] {
  const out: Section[] = [];
  for (const l of text.split('\n')) {
    const m = /^\s*\[\s*(\d+)\]\s+(\S*)\s+([A-Z_]+)\s+([0-9a-f]{16})\s+([0-9a-f]+)\s+([0-9a-f]+)\s+[0-9a-f]+\s+([A-Za-z]*)\s+\d+\s+\d+\s+(\d+)\s*$/.exec(l);
    if (!m) continue;
    // the NULL section has no name: the regex then shifts; handle it explicitly
    out.push({ nr: +m[1], name: m[2], type: m[3], addr: parseInt(m[4], 16), off: parseInt(m[5], 16), size: parseInt(m[6], 16), flags: m[7], align: +m[8] });
  }
  return out.filter(s => s.nr !== 0);
}

export function parseSegments(text: string): Segment[] {
  const segs: Segment[] = [];
  for (const l of text.split('\n')) {
    const m = /^\s+([A-Z_]+)\s+0x([0-9a-f]+)\s+0x([0-9a-f]+)\s+0x[0-9a-f]+\s+0x([0-9a-f]+)\s+0x([0-9a-f]+)\s+(R?\s?W?\s?E?)\s+0x([0-9a-f]+)\s*$/.exec(l);
    if (m) segs.push({ idx: segs.length, type: m[1], off: parseInt(m[2], 16), vaddr: parseInt(m[3], 16), filesz: parseInt(m[4], 16), memsz: parseInt(m[5], 16), flags: m[6].replace(/\s/g, ''), align: parseInt(m[7], 16), sections: [] });
  }
  const map = text.split('Section to Segment mapping:')[1] ?? '';
  for (const l of map.split('\n')) {
    const m = /^\s+(\d\d)\s*(.*)$/.exec(l);
    if (m && segs[+m[1]]) segs[+m[1]].sections = m[2].trim() ? m[2].trim().split(/\s+/) : [];
  }
  return segs;
}

const hdr = (h: string, key: string) => { const m = new RegExp(`${key}:\\s+(\\S+)`).exec(h); return m ? m[1] : ''; };
function build(id: 'exe' | 'obj'): ElfFile {
  const header = id === 'exe' ? D.ELF_H_EXE : D.ELF_H_OBJ;
  const sectionText = id === 'exe' ? D.ELF_S_EXE : D.ELF_S_OBJ;
  const segmentText = id === 'exe' ? D.ELF_L_EXE : '';
  const shoff = +hdr(header, 'Start of section headers'), shnum = +hdr(header, 'Number of section headers'), shentsize = +hdr(header, 'Size of section headers');
  return {
    id, name: id === 'exe' ? 'hello' : 'hello.o', kind: id === 'exe' ? 'DYN (Position-Independent Executable)' : 'REL (Relocatable file)',
    fileSize: shoff + shnum * shentsize, entry: parseInt(hdr(header, 'Entry point address'), 16),
    phoff: +hdr(header, 'Start of program headers'), phnum: +hdr(header, 'Number of program headers'), phentsize: +hdr(header, 'Size of program headers'),
    shoff, shnum, shentsize, sections: parseSections(sectionText), segments: id === 'exe' ? parseSegments(segmentText) : [], header, sectionText, segmentText,
  };
}
export const ELF_FILES: Record<'exe' | 'obj', ElfFile> = { exe: build('exe'), obj: build('obj') };

export const loads = (f: ElfFile) => f.segments.filter(s => s.type === 'LOAD');

/** File offset -> link-time virtual address, through the LOAD segment that contains it. */
export function offToVaddr(f: ElfFile, off: number): { seg: Segment; vaddr: number } | null {
  const s = loads(f).find(s => off >= s.off && off < s.off + s.filesz);
  return s ? { seg: s, vaddr: s.vaddr + (off - s.off) } : null;
}
/** Virtual address -> file offset. Addresses in [filesz, memsz) are zero-filled memory with no file bytes (.bss). */
export function vaddrToOff(f: ElfFile, v: number): { seg: Segment; off: number | null } | null {
  const s = loads(f).find(s => v >= s.vaddr && v < s.vaddr + s.memsz);
  if (!s) return null;
  const d = v - s.vaddr;
  return { seg: s, off: d < s.filesz ? s.off + d : null };
}
/** The LOAD segment a section falls in (by address range), or null if it is not loaded. */
export function sectionLoad(f: ElfFile, sec: Section): Segment | null {
  if (!sec.flags.includes('A')) return null;
  return loads(f).find(s => sec.addr >= s.vaddr && sec.addr + sec.size <= s.vaddr + s.memsz) ?? null;
}
export const pageDown = (x: number, p = 0x1000) => Math.floor(x / p) * p;
export const pageUp = (x: number, p = 0x1000) => Math.ceil(x / p) * p;

export const FLAG_MEANING: Record<string, string> = {
  A: 'alloc: occupies memory when the program runs', W: 'write: writable at run time', X: 'execute: contains instructions',
  M: 'merge: identical entries may be merged', S: 'strings: holds NUL-terminated strings', I: 'info: its sh_info field names another section',
};
export const SECTION_ROLE: Record<string, string> = {
  '.interp': 'path of the dynamic loader (/lib64/ld-linux-x86-64.so.2)', '.note.gnu.property': 'CPU feature notes (for example CET/IBT)',
  '.note.gnu.build-id': 'unique build ID hash', '.note.ABI-tag': 'minimum kernel ABI', '.gnu.hash': 'hash table to look up dynamic symbols fast',
  '.dynsym': 'symbols needed for dynamic linking', '.dynstr': 'names for .dynsym', '.gnu.version': 'symbol version indexes', '.gnu.version_r': 'required versions (GLIBC_2.34…)',
  '.rela.dyn': 'relocations the dynamic loader applies at load time', '.rela.plt': 'relocations for PLT/GOT slots of called functions', '.rela.text': 'relocations to patch into .text at link time',
  '.rela.eh_frame': 'relocations for .eh_frame', '.init': 'legacy initialisation code', '.plt': 'Procedure Linkage Table: stubs that reach shared-library functions',
  '.plt.got': 'PLT stubs that jump through .got', '.plt.sec': 'IBT-friendly PLT stubs (one per called function)', '.text': 'machine code (main, _start, …)', '.fini': 'legacy finalisation code',
  '.rodata': 'read-only data: string literals, constants', '.eh_frame_hdr': 'index into .eh_frame', '.eh_frame': 'unwind tables (for debuggers, exceptions, backtraces)',
  '.init_array': 'pointers to constructors run before main', '.fini_array': 'pointers to destructors run after main', '.dynamic': 'table the dynamic loader reads: NEEDED libs, flags, addresses of tables',
  '.got': 'Global Offset Table: addresses filled in at load time', '.got.plt': 'GOT slots used by PLT stubs', '.data': 'initialised writable globals', '.bss': 'zero-initialised globals: takes memory, no file bytes (NOBITS)',
  '.comment': 'compiler version string', '.symtab': 'full symbol table (not loaded; strip removes it)', '.strtab': 'names for .symtab', '.shstrtab': 'names of the sections',
  '.note.GNU-stack': 'marks that the stack need not be executable',
};

export interface LoadStep { title: string; seg?: Segment; note: string }
export function loadSteps(f: ElfFile): LoadStep[] {
  if (f.id === 'obj') return [{ title: 'Not loadable', note: 'A relocatable object has no program headers, so the kernel cannot run it. Every address is 0: the linker decides where each section goes when it combines objects into an executable.' }];
  const interp = f.segments.find(s => s.type === 'INTERP');
  const steps: LoadStep[] = [
    { title: 'execve reads the headers', note: `The kernel reads the 64-byte ELF header, then the ${f.phnum} program headers at offset ${f.phoff} (${f.phnum} × ${f.phentsize} bytes). Section headers are not used for loading at all.` },
  ];
  for (const s of loads(f)) {
    const bss = s.memsz > s.filesz;
    steps.push({ title: `Map LOAD ${s.flags}`, seg: s, note: `File bytes 0x${s.off.toString(16)}–0x${(s.off + s.filesz).toString(16)} are mapped at base + 0x${s.vaddr.toString(16)} with permissions ${s.flags.split('').map(c => ({ R: 'read', W: 'write', E: 'execute' } as Record<string, string>)[c]).join(' + ')}. Mapping works in 4 KiB pages, so the mapping really starts at page 0x${pageDown(s.vaddr).toString(16)}. Sections inside: ${s.sections.join(' ') || '—'}.${bss ? ` MemSiz (0x${s.memsz.toString(16)}) is larger than FileSiz (0x${s.filesz.toString(16)}): the extra 0x${(s.memsz - s.filesz).toString(16)} bytes are .bss, filled with zeros and never stored in the file.` : ''}` });
  }
  if (interp) steps.push({ title: 'Start the dynamic loader', seg: interp, note: 'PT_INTERP names /lib64/ld-linux-x86-64.so.2. The kernel maps that loader too and starts it first; it maps libc.so.6, applies relocations (.rela.dyn, .rela.plt) and then jumps to the entry point.' });
  const relro = f.segments.find(s => s.type === 'GNU_RELRO');
  if (relro) steps.push({ title: 'RELRO: lock the GOT', seg: relro, note: `After relocation the loader makes 0x${relro.vaddr.toString(16)}–0x${(relro.vaddr + relro.memsz).toString(16)} (${relro.sections.join(' ')}) read-only with mprotect, so an attacker cannot overwrite those pointers later.` });
  steps.push({ title: 'Jump to the entry point', note: `Execution starts at base + 0x${f.entry.toString(16)} (_start), not at main. _start calls __libc_start_main, which calls main.` });
  return steps;
}
