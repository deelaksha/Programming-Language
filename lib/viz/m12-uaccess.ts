// Model of copy_to_user / copy_from_user: range check, then a page-by-page copy that stops at the first fault.
// Addresses and the page layout are EXAMPLE values on a model with 4 KiB pages, not a real process.

export const PAGE = 0x1000;
/** On x86-64 with 4-level paging the user address range ends at 0x00007ffffffff000 (TASK_SIZE_MAX). */
export const TASK_SIZE_MAX = 0x00007ffffffff000n;

export interface UPage { base: number; perm: 'rw' | 'r' | 'none'; label: string }
/** Example user mappings: a writable buffer page, a read-only page after it, then an unmapped hole. */
export const EXAMPLE_PAGES: UPage[] = [
  { base: 0x5000, perm: 'rw', label: 'heap buffer (rw)' },
  { base: 0x6000, perm: 'r', label: 'read-only data (r)' },
  { base: 0x7000, perm: 'none', label: 'unmapped' },
];

export type Dir = 'to_user' | 'from_user';
export interface UStep { title: string; note: string; tone?: 'ok' | 'err' | 'warn'; page?: number; copied: number }
export interface UResult { steps: UStep[]; notCopied: number; ret: string }

const hex = (n: number | bigint) => '0x' + n.toString(16);

/**
 * Simulates `copy_to_user(ubuf, kbuf, len)` (dir 'to_user': needs writable pages) or
 * `copy_from_user(kbuf, ubuf, len)` ('from_user': needs readable pages). `addr` may be any 64-bit value.
 * Returns the steps and the value the function returns: the number of bytes NOT copied.
 */
export function simulateCopy(dir: Dir, addr: bigint, len: number, pages: UPage[] = EXAMPLE_PAGES): UResult {
  const fn = dir === 'to_user' ? 'copy_to_user' : 'copy_from_user';
  const steps: UStep[] = [];
  const end = addr + BigInt(len);
  steps.push({ title: `${fn}(…, ${hex(addr)}, ${len})`, copied: 0,
    note: `The driver passes a user-space pointer it got from a system call (${hex(addr)}) and a length of ${len} bytes. The kernel must not simply dereference it: the address could be anything the program chose.` });
  // 1. range check (access_ok): the whole range must lie below the end of user space, without wrapping.
  if (len > 0 && (addr >= TASK_SIZE_MAX || end > TASK_SIZE_MAX || end < addr)) {
    steps.push({ title: 'access_ok() fails', tone: 'err', copied: 0,
      note: `${hex(addr)}..${hex(end - 1n)} is not entirely below ${hex(TASK_SIZE_MAX)}, the end of user space. It could point into kernel memory, so nothing is copied. ${fn} returns ${len} (all bytes not copied) and the driver returns -EFAULT.` });
    return { steps, notCopied: len, ret: '-EFAULT' };
  }
  steps.push({ title: 'access_ok() passes', copied: 0,
    note: `The range is entirely below ${hex(TASK_SIZE_MAX)}, so it is a user address. This check is only about the range: it says nothing about whether the pages are mapped.` });
  steps.push({ title: 'stac: open the user-access window', copied: 0,
    note: 'With SMAP (Supervisor Mode Access Prevention) the CPU faults on any kernel access to user pages. The copy routine executes stac to allow such accesses just for the copy, and clac afterwards.' });
  let copied = 0;
  let cur = addr;
  while (copied < len) {
    const pageBase = Number(cur - (cur % BigInt(PAGE)));
    const pg = pages.find(p => p.base === pageBase);
    const need = dir === 'to_user' ? 'rw' : 'r';
    const okPerm = pg && pg.perm !== 'none' && (need === 'r' || pg.perm === 'rw');
    const chunk = Math.min(len - copied, Number(BigInt(pageBase + PAGE) - cur));
    if (!okPerm) {
      const why = !pg || pg.perm === 'none' ? 'is not mapped' : 'is read-only';
      steps.push({ title: `Fault at ${hex(cur)}`, tone: 'err', page: pageBase, copied,
        note: `Page ${hex(pageBase)} ${why}. The CPU raises a page fault. The fault handler sees that the faulting instruction is listed in the exception table (only user-copy routines are), so instead of an Oops it jumps to the fix-up code, which ends the copy early.` });
      const left = len - copied;
      steps.push({ title: `clac; return ${left}`, tone: copied ? 'warn' : 'err', copied,
        note: `${copied} byte(s) were copied, ${left} were not. ${fn} returns ${left}.${dir === 'from_user' ? ' copy_from_user also zero-fills the uncopied tail of the kernel buffer, so no stale kernel data stays there.' : ''} Drivers usually turn any non-zero result into -EFAULT.` });
      return { steps, notCopied: left, ret: '-EFAULT' };
    }
    steps.push({ title: `Copy ${chunk} byte(s) in page ${hex(pageBase)}`, page: pageBase, copied: copied + chunk,
      note: dir === 'to_user'
        ? `Page ${hex(pageBase)} is mapped writable (${pg!.label}). Bytes ${copied}..${copied + chunk - 1} of the kernel buffer are stored there. A page that is merely not present yet (swapped out, never touched) would be faulted in here, which can sleep.`
        : `Page ${hex(pageBase)} is mapped readable (${pg!.label}). ${chunk} byte(s) are loaded into the kernel buffer. A page that is not present yet would be faulted in here, which can sleep.` });
    copied += chunk;
    cur += BigInt(chunk);
  }
  steps.push({ title: 'clac; return 0', tone: 'ok', copied,
    note: `All ${len} bytes were copied. ${fn} returns 0 (nothing left uncopied) and the driver typically returns the byte count, ${len}, to the system call.` });
  return { steps, notCopied: 0, ret: String(len) };
}

/** Parses "0x5ff0" or "24560"; null if not a number. */
export function parseAddr(s: string): bigint | null {
  const t = s.trim().toLowerCase();
  if (!/^(0x[0-9a-f]+|[0-9]+)$/.test(t)) return null;
  return BigInt(t);
}
