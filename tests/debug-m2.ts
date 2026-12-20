import type { StrictRun } from './gcc';

// What each real-only debug program in module 2 must show (the lesson text relies on it).
export const DEBUG_M2: Record<string, (r: StrictRun) => boolean> = {
  // missing return: gcc warns, the program still compiles and runs
  'm2-asm': r => r.ok && /control reaches end of non-void function/.test(r.diag) && r.out.startsWith('sign(0) = '),
  // pointer stored in an int: gcc warns about the size mismatch
  'm2-isa': r => r.ok && /cast from pointer to integer of different size/.test(r.diag),
  // writing to a string literal: first line printed, then killed by a signal (SIGSEGV)
  'm2-mmu': r => r.ok && r.diag === '' && r.out === 'before: eth0\n' && r.status === null,
};
