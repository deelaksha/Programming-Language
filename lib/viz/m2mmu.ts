// Module 2 MMU lab: x86-64 4-level paging (4 KiB pages, 48-bit virtual addresses) with a TLB.
// A teaching model. The address split, the entry flag bits (P, R/W, U/S, NX) and the walk order are
// the real x86-64 ones; the mappings, CR3 and every physical address are EXAMPLE values.
// Simplified: no huge pages, no 5-level paging, no PCID, no SMEP/SMAP, accessed/dirty bits not shown.

export type Access = 'read' | 'write' | 'exec';
export type Mode = 'user' | 'kernel';
export interface Flags { p: boolean; rw: boolean; us: boolean; nx: boolean }
export interface Mapping { name: string; vpage: number; frame: number; flags: Flags }

const PAGE = 4096;
// Example mappings, in the style of a Linux x86-64 process (addresses are illustrative).
export const MAPPINGS: Mapping[] = [
  { name: 'program code', vpage: 0x555555554000 / PAGE, frame: 0x2a1b3, flags: { p: true, rw: false, us: true, nx: false } },
  { name: 'global data', vpage: 0x555555558000 / PAGE, frame: 0x2a1c0, flags: { p: true, rw: true, us: true, nx: true } },
  { name: 'stack', vpage: 0x7ffd5c3a1000 / PAGE, frame: 0x3f00e, flags: { p: true, rw: true, us: true, nx: true } },
  { name: 'kernel code', vpage: 0xffff81000000 / PAGE, frame: 0x01000, flags: { p: true, rw: false, us: false, nx: false } },
];
export const CR3_FRAME = 0x01a2b;              // example: physical frame of this process's PML4 table

export const LEVELS = ['PML4', 'PDPT', 'PD', 'PT'] as const;

/** Split a 48-bit virtual address (as a Number < 2^48) into its fields. */
export function splitVA(va48: number) {
  const vpn = Math.floor(va48 / PAGE);
  return {
    idx: [Math.floor(vpn / 2 ** 27) % 512, Math.floor(vpn / 2 ** 18) % 512, Math.floor(vpn / 2 ** 9) % 512, vpn % 512],
    offset: va48 % PAGE,
    vpn,
  };
}

/** Parse a hex address. Returns the low 48 bits, and whether the full 64-bit value is canonical. */
export function parseVA(text: string): { va48: number; canonical: boolean } | null {
  const h = text.trim().toLowerCase().replace(/^0x/, '').replace(/_/g, '');
  if (!/^[0-9a-f]{1,16}$/.test(h)) return null;
  const full = h.padStart(16, '0');
  const va48 = parseInt(full.slice(4), 16);
  const top = full.slice(0, 4);
  const bit47 = va48 >= 2 ** 47;
  const canonical = bit47 ? top === 'ffff' : top === '0000';
  return { va48, canonical };
}

export const fmtVA = (va48: number) => '0x' + (va48 >= 2 ** 47 ? 'ffff' : '') + va48.toString(16).padStart(12, '0');
export const fmtPA = (pa: number) => '0x' + pa.toString(16);

/** Build the example page tables: every level gets its own example physical frame. */
interface Tables { frameOf: Map<string, number> }
function build(): Tables {
  const frameOf = new Map<string, number>([['', CR3_FRAME]]);
  let next = CR3_FRAME + 1;
  for (const m of MAPPINGS) {
    const { idx } = splitVA(m.vpage * PAGE);
    for (let l = 1; l < 4; l++) {
      const key = idx.slice(0, l).join('/');
      if (!frameOf.has(key)) frameOf.set(key, next++);
    }
  }
  return { frameOf };
}
const TABLES = build();

export interface Entry { present: boolean; frame: number; flags: Flags; raw: string }
const flagBits = (f: Flags) => (f.p ? 1 : 0) | (f.rw ? 2 : 0) | (f.us ? 4 : 0);
function rawEntry(frame: number, f: Flags) {
  const low = frame * PAGE + flagBits(f);
  return '0x' + (f.nx ? '8' : '0') + low.toString(16).padStart(15, '0');
}

/** The entry the hardware would read at a given level for a given address. */
export function entryAt(va48: number, level: number): Entry {
  const { idx } = splitVA(va48);
  const key = idx.slice(0, level + 1).join('/');
  if (level < 3) {
    const frame = TABLES.frameOf.get(key);
    if (frame === undefined) return { present: false, frame: 0, flags: { p: false, rw: false, us: false, nx: false }, raw: '0x0000000000000000' };
    // upper levels: present, writable; user-accessible only on the user half of the address space
    const flags = { p: true, rw: true, us: idx[0] < 256, nx: false };
    return { present: true, frame, flags, raw: rawEntry(frame, flags) };
  }
  const m = MAPPINGS.find(x => x.vpage === Math.floor(va48 / PAGE));
  if (!m) return { present: false, frame: 0, flags: { p: false, rw: false, us: false, nx: false }, raw: '0x0000000000000000' };
  return { present: true, frame: m.frame, flags: m.flags, raw: rawEntry(m.frame, m.flags) };
}

export function tableBase(va48: number, level: number): number {
  const { idx } = splitVA(va48);
  return TABLES.frameOf.get(idx.slice(0, level).join('/'))! * PAGE;
}

export interface WalkStep { kind: 'split' | 'tlb' | 'level' | 'check' | 'done' | 'fault'; level?: number; title: string; note: string; entryAddr?: number; entry?: Entry }
export interface WalkResult { steps: WalkStep[]; pa?: number; fault?: string }

export function walk(text: string, access: Access, mode: Mode, tlbWarm: boolean): WalkResult {
  const steps: WalkStep[] = [];
  const v = parseVA(text);
  if (!v) return { steps: [{ kind: 'fault', title: 'Bad input', note: 'Type a hexadecimal address of up to 16 digits.' }], fault: 'input' };
  const { idx, offset, vpn } = splitVA(v.va48);
  steps.push({ kind: 'split', title: 'Split the address', note: `${fmtVA(v.va48)}: bits 47–39 = PML4 index ${idx[0]}, 38–30 = PDPT index ${idx[1]}, 29–21 = PD index ${idx[2]}, 20–12 = PT index ${idx[3]}, 11–0 = page offset 0x${offset.toString(16)}. The offset passes through untranslated; only the 36-bit virtual page number 0x${vpn.toString(16)} is translated.` });
  if (!v.canonical) {
    steps.push({ kind: 'fault', title: 'Non-canonical address', note: 'Bits 63–48 must all copy bit 47. They do not, so the CPU raises a general-protection fault (#GP) before any lookup. Half of the 64-bit space is unusable this way.' });
    return { steps, fault: '#GP' };
  }
  const leaf = entryAt(v.va48, 3);
  let flagsChain: Flags[] = [];
  if (tlbWarm && leaf.present) {
    steps.push({ kind: 'tlb', title: 'TLB hit', note: `The TLB already holds page 0x${vpn.toString(16)} → frame 0x${leaf.frame.toString(16)} with its permissions. No page-table memory is read at all.` });
    flagsChain = [0, 1, 2, 3].map(l => entryAt(v.va48, l).flags);
  } else {
    steps.push({ kind: 'tlb', title: 'TLB miss', note: `The TLB has no entry for page 0x${vpn.toString(16)}${tlbWarm ? ' (an unmapped page is never cached)' : ''}. The page walker starts from CR3 = ${fmtPA(CR3_FRAME * PAGE)} (example), the physical address of this process's PML4 table.` });
    for (let l = 0; l < 4; l++) {
      const base = tableBase(v.va48, l), e = entryAt(v.va48, l);
      const entryAddr = base + idx[l] * 8;
      if (!e.present) {
        steps.push({ kind: 'fault', level: l, entryAddr, entry: e, title: `${LEVELS[l]}[${idx[l]}]: not present`, note: `Read 8 bytes at ${fmtPA(base)} + ${idx[l]} × 8 = ${fmtPA(entryAddr)}: P = 0. Nothing is mapped here, so the CPU raises a page fault (#PF), puts the address in CR2 and runs the kernel's handler. For an address the process never mapped, Linux sends SIGSEGV.` });
        return { steps, fault: '#PF (not present)' };
      }
      flagsChain.push(e.flags);
      steps.push({ kind: 'level', level: l, entryAddr, entry: e, title: `${LEVELS[l]}[${idx[l]}]`, note: `Read 8 bytes at ${fmtPA(base)} + ${idx[l]} × 8 = ${fmtPA(entryAddr)}: entry ${e.raw}. P = 1, R/W = ${+e.flags.rw}, U/S = ${+e.flags.us}, NX = ${+e.flags.nx}. ${l < 3 ? `It points to the next table at ${fmtPA(e.frame * PAGE)}.` : `It points to the page frame at ${fmtPA(e.frame * PAGE)}.`}` });
    }
  }
  const all = (k: keyof Flags) => flagsChain.every(f => f[k]);
  const anyNx = flagsChain.some(f => f.nx);
  let why = '';
  if (mode === 'user' && !all('us')) why = 'a user-mode access to a supervisor-only page (U/S = 0)';
  else if (access === 'write' && !all('rw')) why = 'a write to a read-only page (R/W = 0)';
  else if (access === 'exec' && anyNx) why = 'an instruction fetch from a no-execute page (NX = 1)';
  if (why) {
    steps.push({ kind: 'fault', title: 'Permission check failed', note: `The page is present, but this is ${why}. The CPU raises a page fault with the "protection violation" error-code bit set; Linux sends SIGSEGV to a user program that does this.` });
    return { steps, fault: '#PF (protection)' };
  }
  const pa = leaf.frame * PAGE + offset;
  steps.push({ kind: 'check', title: 'Permission check passed', note: `${mode === 'user' ? 'User' : 'Kernel'}-mode ${access} is allowed: the entries combined give R/W = ${+all('rw')}, U/S = ${+all('us')}, NX = ${+anyNx}.` });
  steps.push({ kind: 'done', title: 'Physical address', note: `Physical address = frame 0x${leaf.frame.toString(16)} × 4096 + offset 0x${offset.toString(16)} = ${fmtPA(pa)}. ${tlbWarm ? 'Translation took no extra memory reads.' : 'The translation is now stored in the TLB, so the next access to this page skips the 4 reads.'}` });
  return { steps, pa };
}

export const EXAMPLES: { label: string; va: string; access: Access; mode: Mode }[] = [
  { label: 'read a stack variable', va: '0x7ffd5c3a1e20', access: 'read', mode: 'user' },
  { label: 'write to code', va: '0x555555554139', access: 'write', mode: 'user' },
  { label: 'execute global data', va: '0x555555558010', access: 'exec', mode: 'user' },
  { label: 'NULL pointer', va: '0x0', access: 'read', mode: 'user' },
  { label: 'user reads kernel', va: '0xffffffff81000040', access: 'read', mode: 'user' },
  { label: 'non-canonical', va: '0x0000800000000000', access: 'read', mode: 'user' },
];
