import type { StrictRun } from './gcc';

// What each real-only debug program in module 14 must show (the lesson text relies on it).
export const DEBUG_M14: Record<string, (r: StrictRun) => boolean> = {
  // the wrong goto label leaks the regions, so the retry fails with -16
  'm14-probe': r => r.ok && r.status === 0 && r.out.includes('request_regions FAILED (already held)') && /probe #2[\s\S]*-> -16/.test(r.out),
  // write() errors on /dev/full are summed as byte counts
  'm14-devtypes': r => r.ok && r.status === 0 && r.out.trim() === 'logged -3 bytes',
  // underscore vs hyphen: no match
  'm14-platform': r => r.ok && r.status === 0 && r.out.trim() === 'no driver for serial@fe650000',
  // the cause is never cleared: the handler runs repeatedly
  'm14-irq': r => r.ok && r.status === 0 && r.out.includes('interrupt storm: line still asserted after 5 runs'),
  // wrong DMA direction: unmap copies nothing back
  'm14-dma': r => r.ok && r.status === 0 && r.out.includes('driver sees: "(old data)"'),
  // empty interface name
  'm14-ethtool': r => r.ok && r.status === 0 && r.out.includes('No such device'),
};
