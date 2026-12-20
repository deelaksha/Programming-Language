import type { StrictRun } from './gcc';

// What each real-only debug program in module 6 must show (the lesson text relies on it).
export const DEBUG_M6: Record<string, (r: StrictRun) => boolean> = {
  // storing fgetc's result in a char: the byte 0xFF looks like EOF, so only 2 of 5 bytes are counted
  'm6-stdio': r => r.ok && r.status === 0 && r.out.includes('read 2 bytes'),
  // p = realloc(p, huge) fails: p becomes NULL and p[0] is dereferenced (killed by SIGSEGV)
  'm6-stdlib': r => r.ok && r.status === null,
  // strncpy writes no terminator: gcc warns, and printing reads on into the next member
  'm6-string': r => r.ok && /Wstringop-truncation/.test(r.diag) && r.out.includes('eth0UP'),
  // uint8_t loop counter < 300 is always true: gcc warns and the watchdog stops the loop
  'm6-stdint': r => r.ok && /comparison is always true/.test(r.diag) && r.out.includes('vid = 231'),
  // a float counter stops at 2^24
  'm6-limits': r => r.ok && r.status === 0 && r.out.includes('counted 16777216 packets'),
  // sqrt is in libm, which is not linked: the link fails
  'm6-math': r => !r.ok && /undefined reference to .sqrt/.test(r.diag),
  // glibc's isdigit returns 2048, never 1, so the count stays 0
  'm6-ctype': r => r.ok && r.diag === '' && r.status === 0 && r.out.includes(': 0\n'),
  // a stale ENOENT from the failed fopen makes the valid "8080" look like an error
  'm6-errno-assert': r => r.ok && r.diag === '' && r.status === 0 && r.out.includes('bad port "8080": No such file or directory') && r.out.includes('port = -1'),
  // va_arg(ap, char): gcc warns about the promotion and compiles a trap (ud2): killed by SIGILL
  'm6-stdarg': r => r.ok && /promoted to .int. when passed through/.test(r.diag) && /program will abort/.test(r.diag) && r.status === null && r.out.includes('printing 3 characters:'),
  // both pointers refer to gmtime's single static struct tm
  'm6-time-signal': r => r.ok && r.diag === '' && r.status === 0 && r.out.includes('start year: 2025') && r.out.includes('same object? yes'),
  // load + store is not an atomic increment: the count varies with scheduling, so only the shape is checked
  'm6-stdatomic': r => r.ok && r.diag === '' && r.status === 0 && /counter = \d+ \(expected 200000\)/.test(r.out),
  // %lld / %llu with int64_t / uint64_t: -Wformat warnings, but correct output on x86-64
  'm6-misc-headers': r => r.ok && /expects argument of type .long long int., but argument 2 has type .int64_t./.test(r.diag.replace(/[‘’]/g, "'")) && r.out.trim() === 'rx=5000000000 tx=7000000000',
  // overlapping memcpy is UB: only check that it builds cleanly (gcc cannot see the overlap inside the function) and runs
  'm6-impl-mem': r => r.ok && r.diag === '' && r.status === 0,
  // atoi("8o80") returns 8, which passes the range check
  'm6-impl-atoi': r => r.ok && r.status === 0 && r.out.includes("listening on port 8 (from '8o80')") && r.out.includes("bad port 'http'"),
  // the overflowing comparator gives a wrong order (UB; it wraps on x86-64 at -O0)
  'm6-sort-search': r => r.ok && r.status === 0 && r.out !== '-2000000000\n-1\n5\n2000000000\n',
  // the remainder header lands inside the payload; filling the payload corrupts its next pointer -> SIGSEGV
  'm6-allocator': r => r.ok && r.diag === '' && r.status === null && r.out.includes('malloc(40)   [0: USED 48] [48: free 144]'),
  // _exit skips the stdio flush: with stdout a pipe nothing is printed
  'm6-trace-printf': r => r.ok && r.diag === '' && r.status === 0 && r.out === '',
  // realloc of ~1 TiB fails, buf becomes NULL, memset(NULL, ...) -> SIGSEGV after the flushed message
  'm6-trace-malloc': r => r.ok && r.diag === '' && r.status === null && r.out.includes('growing buffer to 1099511562240 bytes'),
};
