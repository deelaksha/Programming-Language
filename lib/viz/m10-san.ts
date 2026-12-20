// Module 10 sanitizer-report lab: split REAL sanitizer reports (lib/viz/m10-captures.ts) into annotated parts,
// and a model of AddressSanitizer's shadow memory for a heap block (8 application bytes per shadow byte).
import { REPORTS } from './m10-captures';

export interface Rule { re: RegExp; title: string; note: string }
export interface Segment { from: number; to: number; title: string; note: string }

/** Group the lines of a report: each line takes the first rule that matches it; blank lines join the previous part. */
export function segmentReport(text: string, rules: Rule[]): Segment[] {
  const lines = text.split('\n');
  const segs: Segment[] = [];
  let cur: Rule | null = null;
  lines.forEach((l, i) => {
    const r = l.trim() === '' ? cur : rules.find(x => x.re.test(l)) ?? null;
    const last = segs[segs.length - 1];
    if (r && last && r === cur) last.to = i;
    else segs.push({ from: i, to: i, title: r?.title ?? '?', note: r?.note ?? '' });
    cur = r;
  });
  return segs;
}

const ADDR = /^\s+#\d+ 0x[0-9a-f]+ in |^\s+#\d+ 0x[0-9a-f]+\s+\(/;

export const RULES: Record<string, { title: string; tool: string; how: string; rules: Rule[] }> = {
  asan: {
    title: 'AddressSanitizer: heap-buffer-overflow', tool: 'gcc 12.2 -fsanitize=address,undefined (the workspace\'s "ASan + UBSan" build)',
    how: 'Lesson program with the off-by-one loop (i <= n). The plain build printed the right sum and exited with status 0; this build stopped at the bad write.',
    rules: [
      { re: /^=+$/, title: 'Separator', note: 'A line of = signs starts and ends every ASan report, so you can find it in a long log.' },
      { re: /ERROR: AddressSanitizer:/, title: 'Kind of error', note: '==12== is the process id. heap-buffer-overflow: an access just outside a block from malloc. "on address" is the bad address; pc/bp/sp are the program counter, frame pointer and stack pointer at the access.' },
      { re: /^(WRITE|READ) of size/, title: 'What the program did', note: 'A WRITE of 4 bytes (one int) by thread T0, the main thread.' },
      { re: /^\s+#0 .* in main \/work\/prog\.c:9$/, title: 'Where: the bad access', note: 'The stack at the moment of the access. Frame #0 is the line that did it: prog.c line 9, sq[i] = i * i, with i == n.' },
      { re: /^\s+#[1-3] .*(libc|_start)/, title: 'Start-up frames', note: 'The frames below main are the C runtime (libc calling main, and _start). They are the same in every report: skip them.' },
      { re: /located 0 bytes to the right of/, title: 'Which block', note: 'The key line. The block is 36 bytes, [0x…010, 0x…034), and the access is 0 bytes past its end, the first byte after it. That is exactly one element too far: the classic off-by-one.' },
      { re: /^allocated by thread/, title: 'Who allocated it', note: 'ASan remembers the stack of every malloc, so it can show where the overflowed block came from.' },
      { re: /__interceptor_malloc/, title: 'ASan\'s malloc', note: 'ASan replaces malloc with its own version (an "interceptor") that adds poisoned red zones around each block.' },
      { re: /in main \/work\/prog\.c:6$/, title: 'Allocation site', note: 'prog.c line 6: malloc(n * sizeof *sq) with n = 9, so 9 ints = 36 bytes.' },
      { re: /^SUMMARY:/, title: 'One-line summary', note: 'Kind, file:line and function in one line. Search logs and CI output for "SUMMARY: AddressSanitizer".' },
      { re: /^Shadow bytes around|^=>?\s*0x[0-9a-f]+:|^\s+0x[0-9a-f]+: /, title: 'Shadow memory', note: 'Each shadow byte describes 8 bytes of program memory. 00 = all 8 addressable, 04 = only the first 4, fa = heap red zone. The [04] in brackets is the granule containing the bad address: bytes 32..35 of the block are valid, byte 36 is not.' },
      { re: /^Shadow byte legend|^\s+(Addressable|Partially|Heap|Freed|Stack|Global|Poisoned|Container|Array|Intra|ASan|Left|Right)/, title: 'Legend', note: 'The meaning of each shadow value. You only need the ones that appear above.' },
      { re: /ABORTING/, title: 'Stop', note: 'By default ASan stops at the first error (exit status 1) so the corruption cannot spread.' },
    ],
  },
  ubsan: {
    title: 'UndefinedBehaviorSanitizer: two runtime errors', tool: 'gcc 12.2 -fsanitize=address,undefined (the workspace\'s "ASan + UBSan" build)',
    how: 'A program that computes (a + b) / 2 with a = INT_MAX - 1 and evaluates 1 << 32 on a 32-bit int. Without the sanitizer it printed average = -1073741820 and 1 << bits = 1, with no warning.',
    rules: [
      { re: /signed integer overflow/, title: 'Signed overflow', note: 'file:line:column, then the exact values: 2147483646 + 10 does not fit in an int. In C this is undefined behaviour, not wrap-around (C17 6.5p5).' },
      { re: /shift exponent/, title: 'Shift too large', note: 'Shifting a 32-bit int by 32 or more is undefined (C17 6.5.7p3). x86 happens to use only the low 5 bits of the count, which is why the plain run printed 1, but the compiler is allowed to assume it never happens.' },
      { re: /^\s+#0 .* in average/, title: 'Where (frame 0)', note: 'With print_stacktrace=1 UBSan adds a stack: the overflow is in average() …' },
      { re: /^\s+#[01] .* in main \/work\/prog\.c:(10|12)$/, title: 'Caller / location in main', note: '… called from main, or (for the shift) directly in main.' },
      { re: /^\s+#\d+ .*(libc|_start)/, title: 'Start-up frames', note: 'C runtime frames below main.' },
    ],
  },
  tsan: {
    title: 'ThreadSanitizer: data race', tool: 'gcc 12.2 -fsanitize=thread (not available in the workspace; captured in the same sandbox image)',
    how: 'Two threads each do counter++ 100 000 times with no lock. Plain runs printed 129760, 121590 and 108880; the TSan run happened to print 200000 and still reported the race.',
    rules: [
      { re: /^=+$/, title: 'Separator', note: 'Start and end of one report.' },
      { re: /WARNING: ThreadSanitizer: data race/, title: 'Kind', note: 'A data race: two threads touch the same memory, at least one writes, and nothing orders the accesses (no lock, no atomic). In C11/C17 that is undefined behaviour (5.1.2.4).' },
      { re: /^\s+Read of size 8 .* by thread T2/, title: 'Access 1', note: 'Thread T2 read 8 bytes (a long) …' },
      { re: /^\s+Previous write of size 8/, title: 'Access 2', note: '… and thread T1 earlier wrote the same 8 bytes. TSan found no "happens-before" link between them.' },
      { re: /^\s+#0 work /, title: 'Both stacks', note: 'Both accesses are counter++ on line 10: a read, an add and a write that another thread can interleave.' },
      { re: /Location is global/, title: 'What memory', note: 'The shared object: the global variable counter, 8 bytes.' },
      { re: /^\s+Thread T\d .* created by main thread/, title: 'Thread origins', note: 'Where each thread was created. T1 is already finished: the race is reported even though the two threads did not overlap on this run.' },
      { re: /pthread_create|in main |main \/work\/t1\.c/, title: 'Creation stacks', note: 'pthread_create calls on lines 16 and 17.' },
      { re: /^SUMMARY:|reported \d+ warnings/, title: 'Summary', note: 'TSan keeps running after a report and exits with status 66 at the end if it reported anything.' },
    ],
  },
  lsan: {
    title: 'LeakSanitizer: memory leak', tool: 'gcc 12.2 -fsanitize=address with leak detection ON (the workspace\'s sanitizer run turns it off with detect_leaks=0)',
    how: 'The Valgrind lesson program: dup_upper("leak") is never freed. LeakSanitizer runs when the program exits and looks for heap blocks that no pointer refers to any more.',
    rules: [
      { re: /^=+$/, title: 'Separator', note: 'Start of the report.' },
      { re: /ERROR: LeakSanitizer/, title: 'Kind', note: 'At exit, LeakSanitizer scanned memory (globals, stacks, registers, heap) for pointers to each live heap block.' },
      { re: /^Direct leak/, title: 'What leaked', note: 'Direct leak: no pointer at all refers to this block (an "indirect" leak is a block reachable only from another leaked block). 5 bytes = "LEAK" plus its terminating zero.' },
      { re: /__interceptor_malloc/, title: 'malloc', note: 'The allocation went through ASan\'s malloc, which recorded this stack.' },
      { re: /in dup_upper/, title: 'Allocated in', note: 'v1.c line 9, the malloc inside dup_upper.' },
      { re: /in main \/work\/v1\.c/, title: 'Called from', note: 'v1.c line 18: a = dup_upper("leak"). a is never passed to free.' },
      { re: /^\s+#\d+ .*(libc|_start)/, title: 'Start-up frames', note: 'C runtime frames.' },
      { re: /^SUMMARY:/, title: 'Summary', note: 'Total leaked bytes and blocks. The process exit status becomes 1, which makes a CI test fail.' },
    ],
  },
};

export const reportSegments = (key: string) => segmentReport(REPORTS[key].text, RULES[key].rules);

/* ---------- shadow memory model ---------- */

export type Shadow = { kind: 'ok' } | { kind: 'partial'; valid: number } | { kind: 'redzone' };

/** Shadow bytes for a heap block of `size` bytes: full 8-byte granules are 00, a final partial granule is its valid count, then red zone. */
export function shadowFor(size: number, granules: number): Shadow[] {
  const out: Shadow[] = [];
  for (let g = 0; g < granules; g++) {
    const start = g * 8;
    if (start + 8 <= size) out.push({ kind: 'ok' });
    else if (start < size) out.push({ kind: 'partial', valid: size - start });
    else out.push({ kind: 'redzone' });
  }
  return out;
}

export const shadowText = (s: Shadow) => s.kind === 'ok' ? '00' : s.kind === 'partial' ? '0' + s.valid : 'fa';

/**
 * ASan's check for an access of `width` bytes at byte offset `off` into the block: look up the shadow byte of the granule;
 * 0 means fine; k (1..7) means fine only if the last accessed byte is below k within the granule; a red zone is always an error.
 * (Real ASan does this with a few inline instructions before every load and store.)
 */
export function checkAccess(size: number, off: number, width: number) {
  const bad: number[] = [];
  for (let b = off; b < off + width; b++) if (b < 0 || b >= size) bad.push(b);
  const g = Math.floor(off / 8);
  const sh = shadowFor(size, g + 1)[g];
  return { ok: bad.length === 0, granule: g, shadow: off < 0 ? 'fa' : shadowText(sh), firstBad: bad[0], bytesPastEnd: bad.length ? Math.max(0, off - size) : 0 };
}
