import type { StrictRun } from './gcc';

const q = (s: string) => s.replace(/[‘’]/g, "'");

// What each real-only debug program in module 10 must show (the lesson text relies on it).
export const DEBUG_M10: Record<string, (r: StrictRun) => boolean> = {
  // -Wparentheses points at `if (a[i] = 0)`; the loop zeroes the array and counts nothing
  'm10-warnings': r => r.ok && /suggest parentheses around assignment used as truth value/.test(r.diag) && r.out.includes('positive: 0\n') && r.out.includes('data: 0 0 0 0\n'),
  // the pointer aims at hits, so hits ends as the last reading (9) and last never changes
  'm10-gdb': r => r.ok && r.diag === '' && r.status === 0 && r.out === 'hits = 9, last = 0\n',
  // char is signed on x86-64: 0x84 is printed sign-extended as ffffff84
  'm10-gdb-regs': r => r.ok && r.status === 0 && r.out.startsWith('byte 0: ffffff84\nbyte 1: 33\nbyte 2: 22\nbyte 3: 11\n'),
  // double free: glibc aborts the process (killed by SIGABRT, so no exit status)
  'm10-coredump': r => r.ok && r.diag === '' && r.status === null,
  // reading an uninitialised local: no warning at -O0, the program still runs
  'm10-valgrind': r => r.ok && r.diag === '' && r.status === 0 && r.out.startsWith('max = '),
  // the data race: compiles cleanly, runs, prints some count
  'm10-sanitizers': r => r.ok && r.diag === '' && r.status === 0 && /^counter = \d+ \(expected 200000\)\n$/.test(r.out),
  // the missing file is silently ignored
  'm10-strace': r => r.ok && r.diag === '' && r.status === 0 && r.out === 'loaded 0 settings\n',
  // strlen in the loop condition: correct result, quadratic time
  'm10-perf': r => r.ok && r.diag === '' && r.status === 0 && r.out === 'spaces: 2500\n',
  // the benchmark runs and prints its two (nondeterministic) timings
  'm10-profiling': r => r.ok && r.diag === '' && r.status === 0 && /loop +[\d.]+ ms\n +memset +[\d.]+ ms\n$/.test(r.out),
  // in ONE file the compiler sees both declarations and refuses
  'm10-multifile': r => !r.ok && /conflicting types for 'mean'/.test(q(r.diag)),
};
