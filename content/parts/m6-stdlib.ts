import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 6, status: 'ready' });

// m6-stdlib split into 3 one-idea lessons. The simulator has no strtol and no atexit, so parts 1 and 3
// run for real (gcc + glibc); part 2 runs in the simulator.
export const parts: Lesson[] = [
  L({
    id: 'm6-stdlib.1', title: 'Parse a number',
    summary: 'strtol converts text to a long and reports where it stopped and whether the value fit. atoi cannot report errors at all.',
    prerequisites: ['m6-stdio'],
    intro: [
      '`<stdlib.h>` is the **general utilities** header. First job: turning text such as `"4094"` into a number. Of the pair **atoi / strtol**, atoi is one call but has **no way to report an error**. `atoi("12abc")` returns 12, `atoi("abc")` returns 0 (the same as `atoi("0")`), and on a number too large for int its behaviour is **undefined**.',
      '`strtol(s, &end, base)` returns a `long` and tells you more. **Where it stopped**: the second argument, the **endptr**, receives a pointer to the first character not part of the number. If `end == s`, there were **no digits**. If `*end` is not `\'\\0\'`, there was **trailing junk**. **Whether it fit**: a value too large or too small gives `LONG_MAX` or `LONG_MIN` and sets **errno** to ERANGE.',
      'The **base** is 2 to 36, or 0 to detect it from the prefix: `0x` means hex and a leading `0` means octal. **strtol only sets errno on an error, never clears it**, so write `errno = 0;` just before the call if you test it afterwards. `strtoul`, `strtoll` and `strtod` follow the same pattern for unsigned long, long long and double.',
    ],
    terms: [
      { term: 'atoi / strtol', meaning: 'Text to integer. atoi cannot report errors; strtol reports where parsing stopped and range errors.' },
      { term: 'endptr', meaning: 'strtol\'s second argument: it receives a pointer to the first character that was not part of the number.' },
      { term: 'ERANGE', meaning: 'The errno value meaning "result out of range", set by strtol when the number does not fit in a long.' },
      { term: 'Base', meaning: 'strtol\'s third argument: the number system, 2 to 36, or 0 to detect it from a 0x or 0 prefix.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdlib.h>
#include <errno.h>

int main(void) {
    const char *inputs[] = { "4094", "12abc", "abc", "99999999999999999999" };
    for (int i = 0; i < 4; i++) {
        char *end;
        errno = 0;                              // strtol only SETS errno, on error
        long v = strtol(inputs[i], &end, 10);
        printf("\\"%s\\" -> %ld, stopped at \\"%s\\"%s%s\\n", inputs[i], v, end,
               end == inputs[i] ? ", no digits" : "",
               errno == ERANGE ? ", ERANGE" : "");
    }
    printf("atoi(\\"abc\\") = %d, atoi(\\"0\\") = %d\\n", atoi("abc"), atoi("0"));
    return 0;
}
`, note: 'Runs for real (the simulator has no strtol). For each input, compare the value with where strtol stopped. "4094" stops at the end: a clean number. "12abc" gives 12 but stops at "abc": trailing junk. "abc" stops at the very start: no digits. The 20-digit number gives LONG_MAX, 9223372036854775807, with errno ERANGE. atoi gives 0 for both "abc" and "0": it cannot tell them apart.' },
    internals: [
      '**Scan.** strtol skips leading white space, accepts an optional + or − sign, an optional base prefix, then as many digits as are valid in the base. If no digits were found it returns 0 and sets `*end = s` (the start): that is how you detect "no number". On overflow it still consumes all the digits, returns LONG_MAX or LONG_MIN, and sets errno to ERANGE.',
      '**Check.** A complete check has three tests: `end == s` (no digits), `errno == ERANGE` (out of range), `*end != \'\\0\'` (junk after the number; allow trailing white space or a newline if your input has them). A result that must fit in an int needs one more check against INT_MIN and INT_MAX, because on x86-64 Linux a long is 64 bits and an int 32.',
      '**atoi.** Details (optional): in glibc, atoi(s) is implemented as (int)strtol(s, NULL, 10). The C standard does not promise that, which is why atoi on an out-of-range value is undefined rather than "the same as strtol".',
    ],
    experiments: [
      'Example 1: `strtol("0x1F", &end, 0)` returns 31: base 0 sees the 0x prefix and reads hex. With base 10 it returns 0 and stops at "x1F".',
      'Example 2: `strtol("  -42 rest", &end, 10)` returns −42. Leading spaces are skipped and the sign is accepted; end points to " rest".',
      'Example 3: `strtol("0755", &end, 0)` returns 493. A leading 0 with base 0 means octal (7 × 64 + 5 × 8 + 5).',
      'Add "-99999999999999999999" to the inputs (make the array 5 long). Predict the value and the errno before running.',
    ],
    debug: {
      brief: 'A config line says "vlan 4O94" (someone typed the letter O instead of zero). The program configures VLAN 4 and reports no problem. Why?',
      code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    const char *field = "4O94";          // from a config file: "vlan 4O94"
    int vlan = atoi(field);              // BUG?
    printf("configuring vlan %d\\n", vlan);
    return 0;
}
`,
      hint: 'What does atoi do when it reaches a character that is not a digit?',
      rootCause: 'atoi converts the leading digits, "4", and silently stops at the letter O. It has no way to report that the rest of the text was not part of the number, so the typo becomes VLAN 4.',
      fix: 'Use strtol and check where it stopped: char *end; errno = 0; long v = strtol(field, &end, 10); if (end == field || *end != \'\\0\' || errno == ERANGE) { /* reject the line */ }.',
    },
    quiz: [
      { q: 'What do `atoi("abc")` and `atoi("0")` return?', options: ['0 and 0', '-1 and 0', 'Undefined and 0', '0 and -1'], answer: 0, explain: 'Both return 0, which is why atoi cannot tell a parse failure from a real zero. strtol\'s endptr can: for "abc", end == s.' },
      { q: 'strtol("99999999999999999999", &end, 10) on x86-64 Linux returns what?', options: ['LONG_MAX, with errno set to ERANGE', '0', 'A wrapped-around value', 'Undefined behaviour'], answer: 0, explain: 'The value is out of range for long, so strtol returns LONG_MAX (9223372036854775807) and sets errno = ERANGE. Unlike atoi, strtol\'s behaviour is fully defined.' },
      { q: 'After `long v = strtol(s, &end, 10);`, which test detects that s contained no digits at all?', options: ['end == s', 'v == 0', 'errno == ERANGE', '*end == \'\\0\''], answer: 0, explain: 'With no digits, strtol stores the start of the string in end. v == 0 cannot tell "0" from "abc".' },
      { q: 'Why set errno = 0 before calling strtol?', options: ['strtol sets errno only on an error and never clears it, so an old value would look like a new error', 'strtol fails if errno is not 0', 'It selects base 10', 'It is required by printf'], answer: 0, explain: 'A leftover ERANGE from an earlier call would make a good result look out of range.' },
    ],
    practical: { task: 'What does strtol("12abc", &end, 10) return, and what character does end point to? Answer as: value, character (e.g. 7, x).', accept: ['12, a', '12,a', '12 a', "12, 'a'", '12 and a'], hint: 'It converts digits until the first character that is not a decimal digit.', explain: 'It converts "12" and stops at the first non-digit: end points to \'a\'. A careful caller rejects this because *end is not \'\\0\'.' },
  }),

  L({
    id: 'm6-stdlib.2', title: 'Memory utilities',
    summary: 'malloc gives uninitialized memory, calloc gives zeroed memory, realloc resizes and may fail without freeing, and free releases a block once.',
    prerequisites: ['m6-stdlib.1'],
    intro: [
      'The **malloc / calloc / realloc / free** functions have precise contracts. `malloc(n)` returns a pointer to n bytes of **uninitialized memory**, whose contents are indeterminate until you store into them, or NULL. `calloc(count, size)` returns **zeroed** memory for count × size bytes, and returns NULL if that multiplication would overflow.',
      '`realloc(p, n)` resizes the block p points to. It keeps the old contents (up to the smaller of the two sizes), and it may **move** the block: the result can be a new address, and then the old block is freed. On failure it returns NULL and **leaves the old block untouched**. So `p = realloc(p, n);` is a bug: on failure it overwrites your only pointer to a block that still exists.',
      'The **safe realloc idiom** keeps the result in a temporary first: `tmp = realloc(p, n);`, and only if tmp is not NULL, `p = tmp;`.',
      '`free(p)` releases a block, and `free(NULL)` does nothing. **Free each block exactly once.** A second free, or freeing a pointer these functions did not return, is undefined behaviour. Setting the pointer to NULL right after free makes an accidental second free harmless.',
    ],
    terms: [
      { term: 'malloc / calloc / realloc / free', meaning: 'Allocate uninitialized memory / allocate zeroed memory / resize (maybe move) a block / release a block.' },
      { term: 'Uninitialized memory', meaning: 'Memory whose contents are indeterminate until the program stores into it.' },
      { term: 'Safe realloc idiom', meaning: 'tmp = realloc(p, n); if (tmp == NULL) { p is still valid } else p = tmp;' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *a = calloc(4, sizeof *a);               // 4 ints, all zero
    if (a == NULL) return 1;
    printf("calloc'd: %d %d %d %d\\n", a[0], a[1], a[2], a[3]);

    int *tmp = realloc(a, 8 * sizeof *a);        // grow to 8 ints; the block may move
    if (tmp == NULL) { free(a); return 1; }      // on failure, a is still valid
    a = tmp;
    for (int i = 4; i < 8; i++) a[i] = i * i;    // the 4 new cells start uninitialized
    printf("after realloc: a[3] = %d, a[7] = %d\\n", a[3], a[7]);

    free(a);
    a = NULL;
    free(a);                                     // free(NULL) does nothing
    printf("freed\\n");
    return 0;
}
`, note: 'calloc\'s four cells all read 0. realloc grows the block to 8 ints and keeps the first 4 (a[3] is still 0); the 4 new cells are uninitialized, so the loop stores into them before they are read. The result goes into tmp first, so a failure would leave a usable. The last free gets NULL and does nothing. Watch the heap block in the Memory tab change size at the realloc step.' },
    internals: [
      '**Allocate.** calloc exists for two reasons: zeroed memory, and an overflow check. `malloc(count * size)` silently wraps around if the product does not fit in size_t, allocating a tiny block; calloc must return NULL instead. In glibc, large calloc requests are served from fresh mmap\'d pages that the kernel already zeroed, so calloc can skip the memset.',
      '**Resize.** realloc tries to grow the block in place, using free space right after it. If there is none, it allocates a new block, copies the old contents, and frees the old block. That is why every other pointer into the old block dangles after a realloc that moved it.',
      '**Edge cases.** Details (optional): `realloc(NULL, n)` is exactly `malloc(n)`. `realloc(p, 0)` is a portability trap: in C17 its behaviour is implementation-defined (it may free p and return NULL, or return a unique pointer), and C23 makes it undefined. Write free(p) when you mean free.',
    ],
    experiments: [
      'Example 1: `int *a = malloc(4 * sizeof *a); printf("%d", a[0]);` reads an indeterminate value: malloc does not clear memory. calloc(4, sizeof *a) would give 0.',
      'Example 2: on x86-64 Linux, `calloc(SIZE_MAX / 2, 4)` returns NULL, because the product overflows size_t. `malloc(SIZE_MAX / 2 * 4)` would ask for a wrapped-around size instead.',
      'Example 3: `int *q = a; a = realloc(a, 1000 * sizeof *a);` If realloc moved the block, q still points to the old, freed block. Using q is now a use after free.',
      'In the program, change the loop to start at i = 0. Which number on the "after realloc" line changes?',
    ],
    debug: {
      brief: 'This program counts events in 4 slots and should print `total: 3`. The total it prints cannot be trusted, and the simulator warns. Why?',
      code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *counts = malloc(4 * sizeof *counts);   // BUG?
    if (counts == NULL) return 1;
    counts[1] += 1;
    counts[3] += 2;
    int total = 0;
    for (int i = 0; i < 4; i++)
        total += counts[i];
    printf("total: %d\\n", total);
    free(counts);
    return 0;
}
`,
      hint: 'What value does each slot hold before counts[1] += 1 runs?',
      rootCause: 'malloc does not clear memory. counts[0] and counts[2] are never stored into, and counts[1] += 1 reads the old, indeterminate value before adding. The total depends on whatever bytes were in the block.',
      fix: 'Allocate zeroed memory: int *counts = calloc(4, sizeof *counts);. Or store 0 in every slot before counting.',
    },
    quiz: [
      { q: 'realloc(p, n) fails. What is the state of the block p points to?', options: ['Unchanged and still allocated', 'Freed', 'Truncated to n bytes', 'Undefined'], answer: 0, explain: 'On failure realloc returns NULL and the original block is untouched. That is why you must keep p until you know the call succeeded.' },
      { q: 'What do the 4 ints from `calloc(4, sizeof(int))` hold?', options: ['0, 0, 0, 0', 'Indeterminate values', '1, 2, 3, 4', '-1, -1, -1, -1'], answer: 0, explain: 'calloc returns zeroed memory; all-zero bytes are the int 0.' },
      { q: 'What does `free(NULL)` do?', options: ['Nothing', 'Crashes with SIGSEGV', 'Frees the most recent block', 'Undefined behaviour'], answer: 0, explain: 'The standard defines free(NULL) as no operation.' },
      { q: 'What is wrong with `p = realloc(p, n);`?', options: ['If realloc fails, p becomes NULL and the old block can no longer be freed: a leak', 'Nothing: it is the recommended idiom', 'realloc cannot shrink a block', 'It always copies the block'], answer: 0, explain: 'On failure the old block still exists, but the only pointer to it was just overwritten with NULL.' },
    ],
    practical: { task: 'In the program, change realloc\'s size from 8 * sizeof *a to 6 * sizeof *a and the loop limit from 8 to 6, and print a[5] instead of a[7]. What value does it print?', accept: ['25'], hint: 'The loop stores i * i.', explain: 'a[5] = 5 × 5 = 25.' },
  }),

  L({
    id: 'm6-stdlib.3', title: 'Process exit',
    summary: 'exit and a return from main end the program properly: atexit handlers run in reverse order, streams are flushed, and the status goes to the parent.',
    prerequisites: ['m6-stdlib.2'],
    intro: [
      '**exit**`(status)` ends the program from any function, not only main, and it ends it **properly**. First it calls the functions registered with **atexit**, in reverse order of registration. Then it flushes and closes all stdio streams. Then it hands the **exit status** to the parent process (the shell, for example). **Returning a value from main is the same as calling exit with it.**',
      '**EXIT_SUCCESS / EXIT_FAILURE** (0, and 1 in glibc) are the portable status values. A shell treats 0 as success and anything else as failure: `./tool && echo ok` prints ok only after a 0. Report errors with a non-zero status, and write the message to stderr.',
      'Two other endings skip the cleanup. **abort**`()` ends the program abnormally with the SIGABRT signal: no atexit handlers, and no guarantee that stdio buffers are flushed. `_Exit(status)` ends it at once with the given status, also without handlers or flushing. Data still in a stdio buffer is lost by both.',
    ],
    terms: [
      { term: 'exit', meaning: 'Ends the program: runs atexit handlers, flushes and closes streams, returns the status to the parent.' },
      { term: 'Exit status', meaning: 'The number a program gives back to its parent when it ends: 0 for success, non-zero for failure.' },
      { term: 'atexit', meaning: 'Registers a function for exit() to call, in reverse order of registration. At least 32 registrations are guaranteed.' },
      { term: 'abort', meaning: 'Ends the process abnormally by raising SIGABRT; atexit handlers do not run.' },
      { term: 'EXIT_SUCCESS / EXIT_FAILURE', meaning: 'Portable status values from stdlib.h.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdlib.h>

static void first(void)  { printf("handler registered first: runs last\\n"); }
static void second(void) { printf("handler registered second: runs first\\n"); }

static void need(int ok, const char *what) {
    if (!ok) {
        fprintf(stderr, "error: %s\\n", what);
        exit(EXIT_FAILURE);              // ends the whole program, from any function
    }
}

int main(void) {
    atexit(first);
    atexit(second);
    need(1, "config file");
    printf("main is returning %d\\n", EXIT_SUCCESS);
    return EXIT_SUCCESS;                 // the same as exit(EXIT_SUCCESS)
}
`, note: 'Runs for real (the simulator has no atexit). main registers two handlers, passes its check, prints its line and returns 0. Only then do the handlers run, the one registered last first, and their output is flushed before the process ends with status 0. Change need(1, ...) to need(0, ...): the error goes to stderr, exit(EXIT_FAILURE) still runs both handlers, and the status is 1.' },
    internals: [
      '**Return.** The C runtime calls main roughly as `exit(main(argc, argv))`, which is why returning from main and calling exit behave the same.',
      '**Clean up.** exit runs the atexit handlers like a stack (last registered, first run), then flushes every open stream, then calls the `exit_group` system call with the status.',
      '**Report.** The status a parent sees is only the low 8 bits: on Linux, `exit(256)` looks like 0 to the shell, and `exit(-1)` like 255. Keep statuses between 0 and 125 (the shell reserves higher values for its own reports).',
      '**Signals and fork.** Details (optional): POSIX `_exit()` (unistd.h) behaves like `_Exit()`. A child process created with fork should end with _exit, not exit, so that it does not flush a copy of the parent\'s stdio buffers a second time. A process killed by a signal, including SIGABRT from abort, reports the signal instead of a status: the shell shows 128 + the signal number, 134 for SIGABRT.',
    ],
    experiments: [
      'Example 1: `atexit(a); atexit(b); exit(0);` runs b, then a. Handlers run in reverse order of registration.',
      'Example 2: `printf("saved"); _Exit(0);` with stdout redirected to a file leaves the file empty. "saved" was still in the stdio buffer, and _Exit does not flush it.',
      'Example 3: a program whose main ends with `return 3;`, run as `./a.out; echo $?`, prints 3 after its own output. The shell\'s $? holds the last exit status.',
      'In the program, change need(1, ...) to need(0, ...). Predict which lines appear, in what order, and the exit status. Then run it and compare with the status the sandbox reports.',
    ],
    debug: {
      brief: 'A shell script runs this tool as `./tool && deploy`. When the tool\'s input is bad, it prints an error, yet the script still deploys. Why?',
      code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    const char *arg = "x12";
    if (arg[0] < '0' || arg[0] > '9') {
        printf("error: not a number: %s\\n", arg);
        exit(0);                         // BUG?
    }
    printf("count = %d\\n", atoi(arg));
    return 0;
}
`,
      hint: 'Which exit status does the error path give to the shell?',
      rootCause: 'exit(0) reports success. The shell only sees the status, not the message, so && runs deploy. The message also goes to stdout, where it can be lost if stdout is redirected.',
      fix: 'Report the error on stderr and end with a failure status: fprintf(stderr, "error: not a number: %s\\n", arg); exit(EXIT_FAILURE);',
    },
    quiz: [
      { q: 'A program registers atexit(a) then atexit(b), then calls exit(0). In what order do they run?', options: ['b then a', 'a then b', 'Unspecified', 'Neither: exit skips them'], answer: 0, explain: 'atexit handlers run in reverse order of registration, like a stack.' },
      { q: 'Which of these runs atexit handlers?', options: ['return 0; from main', 'abort()', '_Exit(0)', 'Being killed by SIGKILL'], answer: 0, explain: 'Returning from main is the same as calling exit, which runs the handlers. abort, _Exit and signals skip them.' },
      { q: 'What exit status does a program report with `return EXIT_FAILURE;` from main under glibc?', options: ['1', '0', '-1', '255'], answer: 0, explain: 'EXIT_FAILURE is 1 in glibc; the standard only says it is a failure value.' },
      { q: 'printf("done") (no newline) is followed by abort(), with stdout going to a file. What does the file contain?', options: ['Nothing is guaranteed: abort does not flush stdio buffers', 'done', 'done and a newline', 'An error message from abort'], answer: 0, explain: 'The text is in the process\'s buffer; abort ends the process with SIGABRT without the exit cleanup.' },
    ],
    practical: { task: 'Run the program. Which line is printed last?', accept: ['handler registered first: runs last', 'handler registered first'], hint: 'Handlers run in reverse order of registration, after main returns.', explain: 'first was registered first, so it runs last, after second.' },
  }),
];
