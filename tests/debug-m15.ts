import type { StrictRun } from './gcc';

// What each real-only debug program in module 15 must show (the lesson text relies on it).
export const DEBUG_M15: Record<string, (r: StrictRun) => boolean> = {
  // the struct is passed by value: the table never fills, so every packet misses and is reprogrammed
  'm15-planes': r => r.ok && r.diag === '' && r.status === 0
    && r.out.includes('packet 2: miss, punt to CPU') && !r.out.includes('hit')
    && r.out.includes('(table now has 1 entries)'),
  // attr_count 1: the next hop is never seen, the route is written with action 0 (drop), yet status is 0
  'm15-sai': r => r.ok && r.diag === '' && r.status === 0
    && r.out.includes('next hop oid 0x0\n    SDK: write LPM row 0: c0a80000/ffff0000 action 0 egress 0')
    && r.out.includes('app: status 0'),
};
