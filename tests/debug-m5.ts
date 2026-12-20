import type { StrictRun } from './gcc';

// What each real-only debug program in module 5 must show (the lesson text relies on it).
// Each expectation was checked with gcc 13.3/glibc 2.39 (Ubuntu) and gcc 12.2/glibc 2.36 (the Debian sandbox).
const q = (s: string) => s.replace(/[‘’]/g, "'");
export const DEBUG_M5: Record<string, (r: StrictRun) => boolean> = {
  // after fork the child's write goes to its own copy-on-write page
  'm5-virtual': r => r.ok && r.status === 0 && r.out.includes('child: done = 1') && r.out.includes('parent: done = 0'),
  // writing to a string literal in .rodata: SIGSEGV
  'm5-strstruct': r => r.ok && r.status === null,
  // the subtracting comparator overflows and the array comes out unsorted
  'm5-funcptr': r => r.ok && r.status === 0 && r.out.trim() === '3 7 2147483647 -2147483648 -2',
  // the uninitialized local reads the previous call's leftover
  'm5-frames': r => r.ok && /'attempts' is used uninitialized/.test(q(r.diag)) && r.out.includes('check: attempts = 1234'),
  // padding moves length to offset 4
  'm5-align': r => r.ok && r.status === 0 && r.out.includes('sizeof(struct hdr) = 12') && r.out.includes('type=1 length=10752 id=0'),
  // at -O0 the aliasing violation is hidden
  'm5-objrep': r => r.ok && r.status === 0 && r.out.includes('bits of 1.0f = 0x3f800000') && r.out.includes('set_and_read = 0'),
  // gcc warns and returns NULL; the dereference crashes
  'm5-lifetime': r => r.ok && /returns address of local variable/.test(r.diag) && r.status === null,
  // heap overflow corrupts the top chunk; glibc aborts in the next malloc
  'm5-malloc': r => r.ok && r.status === null && r.out === '',
  // double free: compile-time warning, then glibc aborts
  'm5-heapbugs': r => r.ok && /used after 'free'/.test(q(r.diag)) && r.status === null,
  // off-by-one overwrites the low byte of vlan
  'm5-overflow': r => r.ok && r.status === 0 && r.out.trim() === 'name=Ethernet vlan=0',
  // free() of a pointer that malloc did not return: glibc aborts
  'm5-allocator': r => r.ok && r.status === null,
};
