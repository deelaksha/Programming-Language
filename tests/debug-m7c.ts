import type { StrictRun } from './gcc';

// What each real-only debug program in this part of Module 7 must show (the lesson text relies on it).
export const DEBUG_M7C: Record<string, (r: StrictRun) => boolean> = {
  // 1 << 40 on a 32-bit int: no warning (variable count), x86-64 masks the count to 5 bits -> bit 8
  'm7-bitset': r => r.ok && r.diag.trim() === '' && r.status === 0
    && r.out.includes('set = 0000000000000108') && r.out.includes('contains 40? 0') && r.out.includes('contains 8?  1'),
};
