import type { StrictRun } from './gcc';

// What each real-only debug program in this part of Module 7 must show (the lesson text relies on it).
export const DEBUG_M7REC: Record<string, (r: StrictRun) => boolean> = {
  // finds 56, then recursion that never shrinks the range overflows the stack: killed by a signal (status null)
  'm7-rec-limits': r => r.ok && r.diag === '' && r.out.startsWith('56 is at index 7') && !r.out.includes('95') && r.status === null,
};
