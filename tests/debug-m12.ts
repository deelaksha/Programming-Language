import type { StrictRun } from './gcc';

// What each real-only debug program in module 12 must show (the lesson text relies on it).
export const DEBUG_M12: Record<string, (r: StrictRun) => boolean> = {
  // gcc warns that the undo label is never used, and the char device leaks
  'm12-init-printk': r => r.ok && /label .?unreg.? defined but not used/.test(r.diag.replace(/[‘’]/g, "'")) && r.status === 0
    && r.out.includes('step 3: request_irq failed') && r.out.includes('leaked: char device still registered'),
  // the 32-bit size truncates to 16 bytes
  'm12-kmalloc': r => r.ok && r.diag === '' && r.status === 0 && r.out.includes('bytes requested = 16\n') && r.out.includes('buffer holds 1 entries, the loop would write 268435457'),
  // the freed slot is reused at once and the stale pointer sees the new owner's data
  'm12-slab': r => r.ok && r.diag === '' && r.status === 0 && r.out.includes('same memory? yes') && r.out.includes('stale pointer now reads: user=root role=admin'),
  // returning copy_to_user's result makes read() return 0 = end of file
  'm12-uaccess': r => r.ok && r.diag === '' && r.status === 0 && r.out.includes('read returned 0\n'),
  // the uninitialised list head: the first add writes through NULL and the process is killed
  'm12-lists': r => r.ok && r.diag === '' && r.status === null && r.out.includes('adding eth0...') && !r.out.includes('added\n'),
  // the reader sees the 0x6b poison
  'm12-locking': r => r.ok && r.diag === '' && r.status === 0 && r.out.includes('reader got mtu=1500') && r.out.includes('mtu=1802201963 (0x6b6b6b6b)'),
  // NULL write: killed by a signal before "not reached"
  'm12-oops': r => r.ok && r.diag === '' && r.status === null && r.out.includes('offsetof(irq) = 0') && !r.out.includes('not reached'),
  // one read() of a procfs file returns only the first 64 bytes
  'm12-pseudofs': r => r.ok && r.diag === '' && r.status === 0 && r.out.startsWith('got 64 bytes:\nName:'),
  // read() never returns 0
  'm12-chardev': r => r.ok && r.diag === '' && r.status === 0 && r.out === 'hi\n'.repeat(5) + 'still not EOF after 5 reads: cat would never stop\n',
};
