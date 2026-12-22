import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 6, status: 'ready' });

// m6-errno-assert split into two one-idea lessons: errno, then assertions.
export const parts: Lesson[] = [
  L({
    id: 'm6-errno-assert.1', title: 'errno: why a call failed',
    summary: 'A library function reports failure in its return value. errno, read only after that failure, says why.',
    prerequisites: ['m3-functions', 'm3-if', 'm3-ub'],
    intro: [
      'A C library function cannot throw an exception. It reports failure in its **return value**: `fopen` returns NULL, `malloc` returns NULL, `printf` returns a negative number, `strtol` returns `LONG_MAX` or `LONG_MIN` on overflow. That documented value is the **failure indication**. Many functions also store a reason code in **errno**, declared by `<errno.h>`. The rule: **check the return value first, then read errno to learn why**.',
      'errno behaves like a global `int`, but each thread has its own copy. ISO C defines only three codes, EDOM / ERANGE / EILSEQ: argument outside a math function\'s domain, result out of range, invalid multibyte sequence. POSIX adds the rest (ENOENT, EACCES, …): `ENOENT` is "no such file or directory" and `EACCES` is "permission denied", and `fopen` uses them on Linux. To turn a code into text, use strerror / perror: `strerror(code)` returns the message, `perror("msg")` prints "msg: message" to stderr.',
      'The trap: **no library function ever sets errno to 0**, and a function may set it to nonzero **even when it succeeds**, unless its description says otherwise. So errno means something only right after a call that reported failure. `strtol` needs extra care: LONG_MAX is also a valid result, so its return value alone cannot signal overflow. The protocol: set `errno = 0` yourself, call, then check errno. Its **endptr** argument receives a pointer to the first character it did not use.',
    ],
    terms: [
      { term: 'errno', meaning: 'A modifiable int (one per thread) where library functions store an error code. Declared in <errno.h>.' },
      { term: 'Failure indication', meaning: 'The documented return value that means a call failed: NULL, EOF, -1, a negative count, LONG_MAX with ERANGE…' },
      { term: 'EDOM / ERANGE / EILSEQ', meaning: 'The three error codes ISO C defines: domain error, range error, illegal byte sequence.' },
      { term: 'ENOENT, EACCES, …', meaning: 'Error codes defined by POSIX, used by system calls and by functions such as fopen on Linux.' },
      { term: 'strerror / perror', meaning: 'strerror returns the message for a code; perror prints a prefix and the message for the current errno to stderr.' },
      { term: 'endptr', meaning: 'strtol\'s second argument. It receives a pointer to the first character strtol did not use.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>

static int parse_long(const char *s, long *out) {
    char *end;
    errno = 0;                       // strtol reports overflow ONLY through errno
    long v = strtol(s, &end, 10);
    if (end == s) { printf("\\"%s\\": no digits\\n", s); return -1; }
    if (errno == ERANGE) { printf("\\"%s\\": out of range, got %ld (%s)\\n", s, v, strerror(errno)); return -1; }
    if (*end != '\\0') { printf("\\"%s\\": trailing junk \\"%s\\"\\n", s, end); return -1; }
    *out = v;
    return 0;
}

int main(void) {
    const char *inputs[] = {"1500", "99999999999999999999", "12abc", "xyz"};
    long v;
    for (int i = 0; i < 4; i++)
        if (parse_long(inputs[i], &v) == 0) printf("\\"%s\\": ok, %ld\\n", inputs[i], v);
    FILE *f = fopen("/no/such/dir/file.txt", "r");   // fails: returns NULL
    if (f == NULL) { int saved = errno; printf("fopen failed: errno = %d (%s)\\n", saved, strerror(saved)); }
    return 0;
}
`, note: 'Runs for real (the simulator does not model errno). Every check follows the same order: the return value or endptr first, errno second. parse_long clears errno before strtol, because strtol reports overflow only through errno. The fopen branch copies errno into saved before calling anything else. The message texts come from glibc\'s strerror.' },
    internals: [
      '**Kernel.** At the system-call level Linux reports an error by returning a small negative number in rax, for example -2 for ENOENT.',
      '**Wrapper.** The glibc wrapper sees a value in the range -4095..-1, stores its negation in errno and returns -1 to you. "Returns -1 and sets errno" in a man page is literally what the wrapper does.',
      '**Storage.** In glibc, `errno` is a macro: `# define errno (*__errno_location ())`. `__errno_location()` returns the address of a **thread-local** int, so two threads never see each other\'s codes. That is why errno is not in a debugger\'s list of globals, and why writing `extern int errno;` by hand is wrong.',
      '**Read.** Save errno at once (`int saved = errno;`) if you will call anything else before using it: even printf may change it. strtol is the textbook case of the "clear first" protocol. On overflow it returns LONG_MAX or LONG_MIN and sets ERANGE. With no digits it returns 0 and sets `*endptr = s`. Trailing junk shows only through endptr. A complete check looks at all three, as `parse_long` does. Details (optional): C17 7.5 says errno is 0 at program start and is never set to 0 by a library function.',
    ],
    experiments: [
      'Example 1: `errno = 0; long v = strtol("99999999999999999999", NULL, 10);` leaves v = 9223372036854775807 (LONG_MAX) and errno = ERANGE (34 on Linux). The return value alone cannot tell this from a genuine LONG_MAX. errno can, because you cleared it first.',
      'Example 2: `FILE *f = fopen("/no/such/dir/file.txt", "r");` returns NULL. errno is then 2, ENOENT, and glibc\'s strerror(2) is "No such file or directory". The NULL says "failed"; errno says why.',
      'Example 3: `errno = ENOENT; char *p = malloc(16);` The malloc succeeds (p is not NULL), and errno is still 2. A successful call does not clear errno, so errno alone says nothing about the call you just made.',
      'Add "-123" and "  77" (leading spaces) to the inputs array and change the loop bound. strtol skips leading white space and accepts a sign, so both parse cleanly, as -123 and 77.',
      'Change the fopen path to "/etc/shadow": it exists, but only root can read it. Run as an ordinary user, errno is 13, EACCES, "Permission denied".',
    ],
    debug: {
      brief: 'A function read_port(s) runs `long v = strtol(s, NULL, 10);` and then `if (errno != 0)` prints "bad port" and returns -1. main first tries `fopen("/no/such/config", "r")`, which fails, then calls read_port("8080"). The program prints `bad port "8080": No such file or directory`. Nothing in read_port opens a file.',
      hint: 'Who set errno to ENOENT, and does a successful strtol reset it?',
      rootCause: 'The failed fopen in main set errno = ENOENT. strtol("8080") succeeded and, like every library function, did not set errno back to 0. read_port then tested errno without any failure indication of its own and saw the stale ENOENT.',
      fix: 'Set `errno = 0;` immediately before strtol, and treat errno as meaningful only together with strtol\'s documented signals (LONG_MAX/LONG_MIN with ERANGE, or endptr == s for "no digits"). In general: check the return value first; read errno only after a reported failure.',
    },
    quiz: [
      { q: 'A function succeeds. What do you know about errno afterwards?', options: ['It is 0', 'It is unchanged', 'Nothing reliable: it may be unchanged or set to some nonzero value', 'It is set to the success code ESUCCESS'], answer: 2, explain: 'C17 allows a successful call to set errno to nonzero (unless its description says otherwise), and no library function ever clears it. Only a reported failure makes errno meaningful.' },
      { q: 'Which errno codes does ISO C itself define?', options: ['ENOENT, EACCES, EINTR', 'EDOM, ERANGE, EILSEQ', 'Only ERANGE', 'All codes listed in errno(3)'], answer: 1, explain: 'ISO C defines EDOM, ERANGE and EILSEQ. The rest (ENOENT, EACCES, EINTR, …) come from POSIX.' },
      { q: 'On x86-64 Linux with glibc, what do v and errno hold afterwards?', code: `errno = 0;\nlong v = strtol("99999999999999999999", NULL, 10);`, options: ['v = 9223372036854775807 (LONG_MAX), errno = ERANGE', 'v = 0, errno = ERANGE', 'v = -1, errno = EDOM', 'v = the number cut to 64 bits, errno = 0'], answer: 0, explain: 'On overflow strtol returns LONG_MAX (LONG_MIN for a negative number) and sets errno to ERANGE. The program shows the same line.' },
      { q: 'Why does the program copy errno into saved right after fopen fails?', options: ['The next library call, even printf, may change errno', 'errno can only be read once', 'strerror needs a local variable', 'fopen resets errno when it returns'], answer: 0, explain: 'Any library call may overwrite errno, so keep the value before calling anything else.' },
    ],
    practical: { task: 'In the program\'s output, what errno number does fopen leave for a missing file on Linux?', accept: ['2', 'enoent', 'errno 2', 'errno = 2'], hint: 'Look at the line starting with "fopen failed".', explain: 'ENOENT is 2 on Linux ("No such file or directory"). The number is chosen by the system, not by ISO C, so compare with the name ENOENT, not with 2.' },
  }),

  L({
    id: 'm6-errno-assert.2', title: 'Assertions: assert and static_assert',
    summary: 'assert checks at run time a condition that must hold if the program is correct. static_assert checks a constant condition at compile time.',
    prerequisites: ['m6-errno-assert.1'],
    intro: [
      '`<assert.h>` provides `assert(expression)`: a tripwire for something that must be true if **your program** is correct, such as an index your own loop computed being in range. Such a condition is an **invariant**. If the expression is false, assert prints the expression, file, line and function to stderr and ends the program with **abort / SIGABRT**: abort() kills it with the signal SIGABRT.',
      'Define the macro NDEBUG (compile with `-DNDEBUG`, or write `#define NDEBUG` before `#include <assert.h>`) and every assert disappears. The expression inside is **not evaluated** at all. So **asserts catch bugs; they never handle bad input or failed I/O**. Those need an `if` and an error path, as in the previous part.',
      'C11 added static_assert: `static_assert(condition, "message")`. The **compiler** checks it, so it costs nothing at run time. `static_assert(sizeof(long) == 8, "needs LP64");` stops the build on a platform where the assumption fails. The keyword is spelled `_Static_assert`; `<assert.h>` defines `static_assert` as the friendlier name.',
    ],
    terms: [
      { term: 'assert', meaning: 'A macro that aborts with a diagnostic if its expression is false. Removed entirely when NDEBUG is defined.' },
      { term: 'Invariant', meaning: 'A condition that is always true if the program is correct.' },
      { term: 'NDEBUG', meaning: 'A macro name. If defined when <assert.h> is included, assert(e) becomes ((void)0) and e is not evaluated.' },
      { term: 'abort / SIGABRT', meaning: 'abort() ends the program abnormally by raising the signal SIGABRT, without running atexit handlers.' },
      { term: 'static_assert', meaning: 'A compile-time check: the build fails with your message if the constant condition is false.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <assert.h>

static_assert(sizeof(int) == 4, "this program assumes a 32-bit int");

static int checks = 0;              // counts how often assert evaluated its condition

static int in_range(int i, int n) {
    checks++;
    return i >= 0 && i < n;
}

int main(void) {
    int table[4] = {10, 20, 30, 40};
    for (int i = 0; i < 4; i++) {
        assert(in_range(i, 4));     // must hold if the loop is correct
        printf("table[%d] = %d\\n", i, table[i]);
    }
    printf("assert checked its condition %d times\\n", checks);
    return 0;
}
`, note: 'Runs for real (the simulator supports neither assert nor static_assert). Every condition holds, so the program runs to the end. The counter inside in_range exists only to show how often assert evaluated its condition: 4 times. Compile the same file with -DNDEBUG and the last line says 0 times, because the asserts, and the calls inside them, are gone (gcc -Wall then also warns that in_range is unused).' },
    internals: [
      '**Fail.** A failing assert with gcc 13.3 and glibc 2.39 prints one line to stderr. It names the program, file, line and function and quotes the expression as written: for a program as.c it starts `as: as.c:4: main: Assertion` and ends `failed.`, with `idx >= 0 && idx < 4` in between (glibc puts a backtick before the expression and an apostrophe after it). Then it calls abort(). The shell reports exit status 134 = 128 + 6, where 6 is SIGABRT.',
      '**Release build.** Under NDEBUG, assert(e) expands to `((void)0)`. The whole expression disappears, so never put a needed side effect inside: `assert(fclose(f) == 0)` would stop closing the file in a release build. Large projects often build release binaries with NDEBUG, so they keep two tools: assert for internal invariants that "cannot" fail, and explicit if checks with error returns for everything that depends on the outside world (files, user input, network data, memory allocation).',
      '**Compile time.** static_assert is a declaration, so it may appear at file scope (as in the program) or inside a block. Its condition must be an integer constant expression, such as a sizeof comparison; a variable\'s value is not allowed. NDEBUG does not affect it.',
    ],
    experiments: [
      'Example 1: `int idx = 7; assert(idx >= 0 && idx < 4);` The condition is false, so glibc prints a line such as `as: as.c:4: main: Assertion ... failed.` (with the expression in place of ...) to stderr, and abort() ends the program with exit status 134. Nothing after the assert runs.',
      'Example 2: the same program compiled with `gcc -DNDEBUG` returns 0. The check did not pass; it was removed, and the expression was never evaluated.',
      'Example 3: `static_assert(sizeof(int) == 2, "16-bit int expected");` at file scope stops the build with `error: static assertion failed: "16-bit int expected"`, because sizeof(int) is 4 on x86-64 Linux. Nothing ever runs.',
      'Change the loop bound to 5 (i < 5). On the fifth pass in_range(4, 4) is false, so the assert fires, and the program never reads the out-of-bounds table[4].',
    ],
    debug: {
      brief: 'A log tool opens one file per day in a loop and closes each with `assert(fclose(f) == 0);`. The debug build processes a year of files. The release build (compiled with -DNDEBUG) stops after roughly a thousand files: fopen starts returning NULL with errno EMFILE, "Too many open files".',
      hint: 'What does assert(e) become when NDEBUG is defined, and is e still evaluated?',
      rootCause: 'With NDEBUG, assert(fclose(f) == 0) expands to ((void)0), so fclose is never called. Every file stays open until the process runs out of file descriptors (commonly 1024 per process), and then fopen fails with EMFILE.',
      fix: 'Do the work outside the assert and check the result separately: `int rc = fclose(f); if (rc != 0) { /* report the error */ }`. Use assert only for conditions without side effects.',
    },
    quiz: [
      { q: 'This program was compiled with gcc 13.3 and run on glibc 2.39. What happens?', code: `#include <assert.h>\nint main(void) {\n    int idx = 7;\n    assert(idx >= 0 && idx < 4);\n    return 0;\n}\n/* real output of ./as:\nas: as.c:4: main: Assertion \`idx >= 0 && idx < 4' failed.\nAborted (core dumped)   <- printed by the shell, exit status 134 */`, options: ['It returns 0', 'assert prints the failed expression and abort() kills it with SIGABRT', 'It prints a warning and continues', 'Compilation fails'], answer: 1, explain: 'The condition is false, so assert writes the diagnostic to stderr and calls abort(); the exit status is 134 = 128 + 6 (SIGABRT). Compiled with -DNDEBUG the same program returns 0.' },
      { q: 'Why is assert(fclose(f) == 0) a bug?', options: ['fclose cannot be used in an expression', 'With NDEBUG defined, the whole expression is removed, so the file is never closed', 'assert only accepts constants', 'fclose returns a pointer'], answer: 1, explain: 'assert(e) expands to ((void)0) under NDEBUG; e is not evaluated. Never put required side effects inside an assert.' },
      { q: 'Which of these should be checked with an if and an error path, not with assert?', options: ['fopen returning NULL for a file name the user typed', 'An index computed by your own loop being in range', 'A pointer your own function just set being non-NULL', 'A switch default that your own code can never reach'], answer: 0, explain: 'A missing file is a normal event caused by the outside world, and it must still be handled in a release build. The other three are invariants of your own code.' },
      { q: 'When is static_assert(sizeof(long) == 8, "needs LP64") checked?', options: ['At compile time', 'At run time, when main starts', 'At run time, but only when NDEBUG is not defined', 'At link time'], answer: 0, explain: 'static_assert is checked by the compiler and generates no code. NDEBUG does not affect it.' },
    ],
    practical: { task: 'The program prints "assert checked its condition 4 times". If you compile it with gcc -DNDEBUG, what number does that line show?', accept: ['0', 'zero', '0 times'], hint: 'Under NDEBUG, is the expression inside assert evaluated?', explain: 'NDEBUG turns every assert into ((void)0), so in_range is never called and checks stays 0.' },
  }),
];
