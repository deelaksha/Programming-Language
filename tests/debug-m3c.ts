import type { StrictRun } from './gcc';

// What each real-only debug program in module 3c must show (the lesson text relies on it).
export const DEBUG_M3C: Record<string, (r: StrictRun) => boolean> = {
  // "\x41BAD" is one out-of-range hex escape: gcc warns and keeps the low byte 0xad
  'm3-literals': r => r.ok && /hex escape sequence out of range/.test(r.diag) && r.status === 0 && r.out.trim() === '1 byte(s): ad',
};
