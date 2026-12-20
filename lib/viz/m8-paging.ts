// Module 8 paging lab: what the kernel does on a page fault, demand paging, and copy-on-write after fork().
// A teaching model of Linux behaviour on x86-64 (4 KiB pages, 4-level paging) for private mappings:
//  - first READ of an untouched anonymous page maps the shared zero page read-only (no allocation);
//  - first WRITE allocates a zeroed frame (demand-zero);
//  - fork() copies the page tables, not the pages, and write-protects private writable pages in BOTH processes;
//  - a write to a write-protected page of a writable mapping copies it, or reuses it if nobody else maps it.
// Simplified: no TLB, no huge pages, no swap, no file-backed faults beyond the always-present code page.
// Every address and frame number is an EXAMPLE.
import { Rec, DsStep, deep } from '../ds/oplab';

export const PAGE = 4096;

/** Split a 48-bit virtual address the way the x86-64 MMU does: 9 + 9 + 9 + 9 index bits and a 12-bit offset. */
export function splitVA(va: number) {
  const vpn = Math.floor(va / PAGE);
  return {
    pml4: Math.floor(vpn / 2 ** 27) % 512,
    pdpt: Math.floor(vpn / 2 ** 18) % 512,
    pd: Math.floor(vpn / 2 ** 9) % 512,
    pt: vpn % 512,
    offset: va % PAGE,
    vpn,
  };
}

export type Access = 'read' | 'write' | 'exec';
export interface Vma { name: string; start: number; pages: number; perms: string }   // perms like r-x / rw-
export interface Pte { frame: number; writable: boolean }
export interface Proc { name: string; ptes: Record<number, Pte>; minflt: number; segv: string | null }
export interface Frame { refs: number; data: string }
export interface Focus { proc?: number; vpn?: number; frame?: number; stage?: string }
export interface PgState { vmas: Vma[]; procs: Proc[]; frames: Record<number, Frame>; next: number; focus: Focus }

export const ZERO_FRAME = 0x1000;              // example frame number of the kernel's shared zero page
const CODE_FRAME = 0x2a1b3;                    // example frame of the program's code (page cache)

export const CODE_VA = 0x555555554000;
export const HEAP_VA = 0x555555559000;
export const HEAP_PAGES = 4;

/** The addresses the lab offers: the code page, the four heap pages, NULL and the first page after the heap. */
export const ADDRS: { va: number; label: string }[] = [
  { va: CODE_VA, label: 'code' },
  ...[...Array(HEAP_PAGES).keys()].map(k => ({ va: HEAP_VA + k * PAGE, label: `heap page ${k}` })),
  { va: 0, label: 'NULL' },
  { va: HEAP_VA + HEAP_PAGES * PAGE, label: 'past the heap' },
];

export function newPaging(): PgState {
  const codeVpn = CODE_VA / PAGE;
  return {
    vmas: [
      { name: 'code (program file)', start: codeVpn, pages: 1, perms: 'r-x' },
      { name: 'heap (anonymous)', start: HEAP_VA / PAGE, pages: HEAP_PAGES, perms: 'rw-' },
    ],
    procs: [{ name: 'parent', ptes: { [codeVpn]: { frame: CODE_FRAME, writable: false } }, minflt: 0, segv: null }],
    frames: { [ZERO_FRAME]: { refs: 0, data: 'zeros (shared zero page)' }, [CODE_FRAME]: { refs: 1, data: 'program code' } },
    next: 0x3f000,
    focus: {},
  };
}

export type PgOp = { kind: 'access'; proc: number; va: number; access: Access } | { kind: 'fork' };

const hex = (n: number) => '0x' + n.toString(16);
const findVma = (s: PgState, vpn: number) => s.vmas.find(v => vpn >= v.start && vpn < v.start + v.pages);

export function tracePaging(s0: PgState, op: PgOp): DsStep<PgState>[] {
  const r = new Rec<PgState>(deep({ ...s0, focus: {} }), deep);
  const s = r.s;
  if (op.kind === 'fork') {
    if (s.procs.length > 1) { r.step('This model shows one fork only: there is already a child.', { tone: 'warn' }); return r.steps; }
    const p = s.procs[0];
    const child: Proc = { name: 'child', ptes: {}, minflt: 0, segv: null };
    s.procs.push(child);
    s.focus = { proc: 1, stage: 'fork' };
    r.step('fork(): the kernel creates the child\'s task_struct and a copy of the parent\'s list of VMAs. Now it copies the page tables, entry by entry. No page of data is copied.');
    for (const [k, pte] of Object.entries(p.ptes)) {
      const vpn = +k;
      const vma = findVma(s, vpn)!;
      const writableVma = vma.perms[1] === 'w';
      if (writableVma && pte.writable) pte.writable = false;   // write-protect the parent's entry too
      child.ptes[vpn] = { frame: pte.frame, writable: false };
      s.frames[pte.frame].refs++;
      s.focus = { proc: 1, vpn, frame: pte.frame, stage: 'fork' };
      r.step(writableVma
        ? `${hex(vpn * PAGE)} (${vma.name}): the child's entry points at the same frame ${hex(pte.frame)}, and BOTH entries are now read-only. The frame is shared by ${s.frames[pte.frame].refs} mappings; whoever writes first will get a copy.`
        : `${hex(vpn * PAGE)} (${vma.name}): read-only anyway, so it is simply shared: frame ${hex(pte.frame)} now has ${s.frames[pte.frame].refs} mappings.`, { hl: [pte.frame] });
    }
    s.focus = {};
    r.step(`fork() returns. Parent and child map the same physical frames, read-only. Memory used by the child so far: only its page tables.`, { tone: 'ok' });
    return r.steps;
  }

  const p = s.procs[op.proc];
  if (!p) { r.step('There is no child yet: run fork first.', { tone: 'warn' }); return r.steps; }
  if (p.segv) { r.step(`The ${p.name} was killed by SIGSEGV earlier. In this model it cannot run again; press reset.`, { tone: 'warn' }); return r.steps; }
  const v = splitVA(op.va);
  s.focus = { proc: op.proc, vpn: v.vpn, stage: 'mmu' };
  r.step(`The ${p.name} does a ${op.access} at ${hex(op.va)}. The MMU splits it: PML4 index ${v.pml4}, PDPT ${v.pdpt}, PD ${v.pd}, PT ${v.pt}, offset ${v.offset}, and walks the ${p.name}'s page tables to the entry for virtual page ${hex(v.vpn)}.`);
  const pte = p.ptes[v.vpn];
  const vma = findVma(s, v.vpn);
  const ok = pte && (op.access === 'read' || (op.access === 'write' && pte.writable) || (op.access === 'exec' && vma?.perms[2] === 'x'));
  if (ok) {
    s.focus = { proc: op.proc, vpn: v.vpn, frame: pte.frame, stage: 'hit' };
    const f = s.frames[pte.frame];
    if (op.access === 'write') f.data = `written by ${p.name}`;
    r.step(`The entry is present and allows a ${op.access}: physical address = frame ${hex(pte.frame)} × 4096 + ${v.offset} = ${hex(pte.frame * PAGE + v.offset)}. No fault, no kernel involvement.`, { tone: 'ok', hl: [pte.frame] });
    return r.steps;
  }
  const err = (pte ? 1 : 0) | (op.access === 'write' ? 2 : 0) | 4 | (op.access === 'exec' ? 16 : 0);
  s.focus = { proc: op.proc, vpn: v.vpn, stage: 'fault' };
  r.step(`${pte ? 'The entry is present but forbids this ' + op.access : 'No present entry'}: page fault (exception 14). CR2 = ${hex(op.va)}, error code ${hex(err)} (${pte ? 'protection violation' : 'not present'}, ${op.access === 'write' ? 'write' : op.access === 'exec' ? 'instruction fetch' : 'read'}, user mode). The kernel's handler runs.`, { tone: 'warn' });

  s.focus = { proc: op.proc, vpn: v.vpn, stage: 'vma' };
  if (!vma) {
    p.segv = 'SEGV_MAPERR';
    r.step(`find_vma: no VMA contains ${hex(op.va)}. The program touched memory it never asked for: the kernel sends SIGSEGV (si_code SEGV_MAPERR). Unhandled, it kills the ${p.name}: "Segmentation fault".`, { tone: 'err' });
    return r.steps;
  }
  const need = op.access === 'write' ? 1 : op.access === 'exec' ? 2 : 0;
  if (vma.perms[need] === '-') {
    p.segv = 'SEGV_ACCERR';
    r.step(`The address is inside "${vma.name}" (${vma.perms}), but that area does not allow ${op.access === 'exec' ? 'execution' : op.access + 's'}. SIGSEGV with si_code SEGV_ACCERR.`, { tone: 'err' });
    return r.steps;
  }
  r.step(`find_vma: ${hex(op.va)} is inside "${vma.name}" (${vma.perms}). The access is legal; the page just is not ${pte ? 'writable in this page table yet' : 'there yet'}.`);

  s.focus = { proc: op.proc, vpn: v.vpn, stage: 'fix' };
  if (!pte) {
    if (op.access === 'read') {
      p.ptes[v.vpn] = { frame: ZERO_FRAME, writable: false };
      s.frames[ZERO_FRAME].refs++;
      s.focus.frame = ZERO_FRAME;
      p.minflt++;
      r.step(`Demand paging, read: the kernel maps the shared zero page read-only. No memory is allocated; the program reads zeros. (minor fault ${p.minflt})`, { hl: [ZERO_FRAME] });
    } else {
      const f = s.next++;
      s.frames[f] = { refs: 1, data: `written by ${p.name}` };
      p.ptes[v.vpn] = { frame: f, writable: true };
      s.focus.frame = f;
      p.minflt++;
      r.step(`Demand paging, write: the kernel takes a free frame ${hex(f)}, fills it with zeros and maps it writable. (minor fault ${p.minflt})`, { hl: [f] });
    }
  } else {
    const old = pte.frame;
    const fr = s.frames[old];
    if (old !== ZERO_FRAME && fr.refs === 1) {
      pte.writable = true;
      fr.data = `written by ${p.name}`;
      s.focus.frame = old;
      p.minflt++;
      r.step(`Copy-on-write fault, but frame ${hex(old)} is mapped only by the ${p.name} now (the other copy already went its own way). No copy needed: the kernel just makes the entry writable. (minor fault ${p.minflt})`, { hl: [old] });
    } else {
      const f = s.next++;
      fr.refs--;
      s.frames[f] = { refs: 1, data: `copy, then written by ${p.name}` };
      p.ptes[v.vpn] = { frame: f, writable: true };
      s.focus.frame = f;
      p.minflt++;
      r.step(`Copy-on-write: frame ${hex(old)} is shared, so the kernel allocates frame ${hex(f)}, copies the 4096 bytes${old === ZERO_FRAME ? ' (zeros)' : ''}, and points the ${p.name}'s entry at the copy, writable. The other mappings keep the original. (minor fault ${p.minflt})`, { hl: [f, old] });
    }
  }
  s.focus = { proc: op.proc, vpn: v.vpn, frame: p.ptes[v.vpn].frame, stage: 'retry' };
  if (op.access === 'write') s.frames[p.ptes[v.vpn].frame].data = `written by ${p.name}`;
  r.step(`Return from the fault. The CPU re-executes the same instruction; this time the ${op.access} succeeds.`, { tone: 'ok', hl: [p.ptes[v.vpn].frame] });
  return r.steps;
}

/** Frames in use (referenced by at least one page-table entry), excluding the shared zero page. */
export function framesInUse(s: PgState): number {
  return Object.entries(s.frames).filter(([f, x]) => +f !== ZERO_FRAME && x.refs > 0).length;
}
