import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 10, status: 'ready' });

// m10-sanitizers split into 3 one-idea lessons: AddressSanitizer, UBSan, ThreadSanitizer.
// Programs are the correct versions (ASan and UBSan ones run in the simulator; the TSan one uses threads, so
// it is real). Every sanitizer report quoted was captured on the course machine: gcc 13.3, x86-64 Ubuntu 24.04,
// with the buggy versions shown in the debug exercises.
export const parts: Lesson[] = [
  L({
    id: 'm10-sanitizers.1', title: 'AddressSanitizer',
    summary: 'gcc -fsanitize=address adds a check before every memory access and stops the program at the first one outside a valid object.',
    prerequisites: ['m10-valgrind', 'm3-ub', 'm3-arrays'],
    intro: [
      'Memory bugs in C usually **do not crash where the bug is**. One element past the end of an array may change nothing, silently corrupt another variable, or crash much later inside malloc. A classic source is the **off-by-one** loop. A **sanitizer** is a smoke detector: the compiler inserts checks, so the program stops at the first bad operation and prints the file, line and stack.',
      '**AddressSanitizer (ASan)** is turned on with `gcc -g -fsanitize=address`. It checks every load and store and reports heap, stack and global overflows, use after free, use after return and double free. It records which bytes are valid in **shadow memory**, surrounds every object with a poisoned **red zone**, and holds freed blocks in **quarantine**. Unlike Valgrind it needs a rebuild, but it is much faster (typically about 2× slower than normal) and it also sees overflows of stack arrays and globals.',
      'In Real mode the workspace has an **ASan + UBSan** checkbox. It builds your program a second time with `-fsanitize=address,undefined` and shows the report in the Build & run tab. The program is the correct version of a classic off-by-one; the debug exercise has the bug.',
    ],
    terms: [
      { term: 'Sanitizer', meaning: 'Run-time checking code inserted by the compiler (-fsanitize=…).' },
      { term: 'AddressSanitizer (ASan)', meaning: 'Detects invalid memory accesses using shadow memory and red zones.' },
      { term: 'Shadow memory', meaning: 'A separate memory area where ASan records, for every 8 bytes of program memory, how many are addressable.' },
      { term: 'Red zone', meaning: 'Poisoned bytes around each heap block, stack array and global, where overflows land.' },
      { term: 'Quarantine', meaning: 'ASan keeps freed blocks unusable for a while, so a use after free hits poisoned memory.' },
      { term: 'Off-by-one', meaning: 'A loop or index that goes one element too far (or stops one too early), e.g. i <= n instead of i < n.' },
    ],
    lab: { id: 'm10-sanitizer', props: { report: 'asan' }, caption: 'A real ASan report for the buggy version of this program, annotated line by line. Under the report, change the block size and the index to see how the shadow byte decides whether a write is allowed.' },
    program: { code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int n = 9;
    int *sq = malloc(n * sizeof *sq);      // room for sq[0] .. sq[8]
    if (sq == NULL) return 1;
    for (int i = 0; i < n; i++)            // i stops at 8, the last valid index
        sq[i] = i * i;
    long sum = 0;
    for (int i = 0; i < n; i++)
        sum += sq[i];
    printf("sum of squares 0..%d = %ld\\n", n - 1, sum);
    free(sq);
    return 0;
}
`, note: 'Both loops use i < n, so every access is to sq[0] … sq[8], inside the 36-byte block. Built with -fsanitize=address,undefined it prints the same line and no report. The debug exercise changes one character in the first loop.' },
    internals: [
      '**Check.** Every 8 bytes of memory have one **shadow byte**: 0 means all 8 are addressable, k (1–7) means only the first k are, and special negative values (printed as fa, fd, f1 …) mark red zones, freed memory and so on. Before each access the compiler inserts, roughly: `s = *((addr >> 3) + offset); if (s != 0 && ((addr & 7) + size - 1) >= s) report();`. malloc(36) gives 4 full granules (00 00 00 00) and one with 4 valid bytes (04).',
      '**Report.** The buggy version (loop `i <= n`), built with `gcc -g -fsanitize=address,undefined` on this machine:\n```\n==552567==ERROR: AddressSanitizer: heap-buffer-overflow on address 0x504000000034 at pc …\nWRITE of size 4 at 0x504000000034 thread T0\n    #0 0x55e10273b3fc in main a1.c:9\n…\n0x504000000034 is located 0 bytes after 36-byte region [0x504000000010,0x504000000034)\nallocated by thread T0 here:\n    #0 0x7f1c29cfd9c7 in malloc ../../../../src/libsanitizer/asan/asan_malloc_linux.cpp:69\n    #1 0x55e10273b30f in main a1.c:6\n…\nSUMMARY: AddressSanitizer: heap-buffer-overflow a1.c:9 in main\nShadow bytes around the buggy address:\n…\n=>0x504000000000: fa fa 00 00 00 00[04]fa fa fa fa fa fa fa fa fa\n```\nThe write to sq[9] covers bytes 36–39 of the block, which fall at offsets 4–7 of the granule marked 04, so the check fails. The exit status was 1. (Paths shortened.)',
      '**Padding.** Why the normal build did not notice: on x86-64 glibc, malloc(36) returns a chunk with room for 40 bytes (chunk sizes are rounded to multiples of 16, minus 8 bytes of header), so sq[9] landed in padding and the plain build printed the right sum. That is luck: it is still undefined behaviour, and with a different size the same mistake overwrites the allocator\'s data. Details (optional): `ASAN_OPTIONS=halt_on_error=1:abort_on_error=1` and `-fno-omit-frame-pointer` are common in test builds; ASan and ThreadSanitizer cannot be combined in one build.',
    ],
    experiments: [
      'Example 1: `int *sq = malloc(9 * sizeof *sq); sq[9] = 81;` writes the 4 bytes right after a 36-byte block. ASan stops at that line with "heap-buffer-overflow … 0 bytes after 36-byte region".',
      'Example 2: `int a[4]; a[4] = 1;` inside a function is a stack overflow. Valgrind\'s Memcheck cannot see it (it only knows heap blocks), but ASan places red zones around stack arrays and reports "stack-buffer-overflow".',
      'Example 3: `free(p); p[0] = 1;` writes into a block in ASan\'s quarantine. Its shadow bytes are marked freed (fd), and ASan reports "heap-use-after-free" with three stacks: the bad access, the free(), and the original malloc().',
      'In the lab\'s shadow model, set the index to 8 (the last valid int), then 9, then 10. Read the shadow byte and the verdict each time.',
    ],
    debug: {
      brief: 'This version prints "sum of squares 0..8 = 204" and exits with status 0 in a normal build. Built with -fsanitize=address it stops with heap-buffer-overflow at line 9 (the report is in the internals section). Find the one-character bug.',
      code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int n = 9;
    int *sq = malloc(n * sizeof *sq);
    if (sq == NULL) return 1;
    for (int i = 0; i <= n; i++)
        sq[i] = i * i;
    long sum = 0;
    for (int i = 0; i < n; i++)
        sum += sq[i];
    printf("sum of squares 0..%d = %ld\\n", n - 1, sum);
    free(sq);
    return 0;
}
`,
      hint: 'Compare the conditions of the two loops. What is the last value of i in the first one?',
      rootCause: 'The first loop runs while i <= n, so its last pass writes sq[9], one int past the end of a block that holds sq[0] to sq[8]. The second loop only reads up to sq[8], so the printed sum is right and nothing looks wrong. ASan reports the write "0 bytes after 36-byte region".',
      fix: 'Use `i < n` in the first loop as well.',
    },
    quiz: [
      { q: 'ASan reports "heap-buffer-overflow … 0 bytes after 40-byte region". What happened?', options: ['A read 40 bytes before the block', 'An access to the first byte just after the end of a 40-byte block', 'A double free', 'A leak of 40 bytes'], answer: 1, explain: '"0 bytes after" means the access starts exactly at the end of the block: the classic one-element-too-far.' },
      { q: 'A program passes all its tests normally, but ASan reports an error. What is the right conclusion?', options: ['ASan is wrong: the tests pass', 'The program has a real bug that the normal build did not show on these runs', 'The bug is in libc', 'The tests need -O2'], answer: 1, explain: 'Undefined behaviour can look fine for years. ASan checks every access, so its report is almost always a true positive.' },
      { q: 'An ASan shadow byte is 04. Which of the 8 bytes it covers may be accessed?', options: ['The first 4', 'The last 4', 'All 8', 'None'], answer: 0, explain: 'A value k from 1 to 7 means the first k bytes of the granule are addressable; 0 means all 8.' },
      { q: 'Which bug can ASan find that Valgrind\'s Memcheck cannot?', options: ['Writing past the end of a local array on the stack', 'A heap leak', 'Writing past the end of a malloc block', 'A double free'], answer: 0, explain: 'The compiler puts red zones around stack arrays. Memcheck only knows heap block boundaries, so it misses overflows between stack variables.' },
    ],
    practical: { task: 'Which gcc option builds a program with AddressSanitizer?', accept: ['-fsanitize=address', 'fsanitize=address'], hint: '-fsanitize=…', explain: '`-fsanitize=address` (add `-g` for line numbers). The workspace uses `-fsanitize=address,undefined`.' },
  }),

  L({
    id: 'm10-sanitizers.2', title: 'UBSan',
    summary: 'gcc -fsanitize=undefined reports operations C leaves undefined, such as signed overflow and too-large shifts, one line per problem.',
    prerequisites: ['m10-sanitizers.1'],
    intro: [
      'Not every bug is a bad memory access. C also leaves some **operations** undefined: adding two ints whose sum does not fit (**signed integer overflow**), shifting by the type\'s width or more, dividing INT_MIN by -1. The compiler may assume these never happen. A program that does them can print anything, and usually prints a plausible wrong number.',
      '**UBSan** (UndefinedBehaviorSanitizer), `gcc -g -fsanitize=undefined`, adds a check to such operations. When one goes wrong it prints one line with file, line, column and what happened, for example `runtime error: signed integer overflow`. **By default it then continues**, so one run can show several problems. **-fno-sanitize-recover=all** makes it stop at the first.',
      'The program is the correct version of two common mistakes. It adds in a wider type, so the sum cannot overflow, and it keeps the **shift exponent** (the right operand of <<) below the width of the type.',
    ],
    terms: [
      { term: 'UBSan', meaning: 'UndefinedBehaviorSanitizer: run-time checks for undefined operations (-fsanitize=undefined).' },
      { term: 'Signed integer overflow', meaning: 'A signed arithmetic result that does not fit in its type. Undefined behaviour in C (unsigned arithmetic wraps instead).' },
      { term: 'Shift exponent', meaning: 'The right operand of << or >>. It must be at least 0 and less than the width of the (promoted) left operand.' },
      { term: '-fno-sanitize-recover=all', meaning: 'Make every sanitizer error fatal: print the report and exit with status 1.' },
    ],
    lab: { id: 'm10-sanitizer', props: { report: 'ubsan' }, caption: 'Real UBSan reports for signed overflow and a too-large shift, annotated: what each part of the line means and why the plain build printed a wrong number without a warning.' },
    program: { code: `#include <stdio.h>

int average(int a, int b) {
    return (int)(((long long)a + b) / 2);   // the sum is computed in long long: no overflow
}

int main(void) {
    int big = 2147483646;
    printf("average = %d\\n", average(big, 10));
    int bits = 31;                          // must be less than 32, the width of unsigned int
    printf("1u << %d = %u\\n", bits, 1u << bits);
    return 0;
}
`, note: 'The cast makes a a long long, so b is converted too and the sum 2147483656 fits; the average 1073741828 fits back in int. The shift uses an unsigned 1u and a count of 31, both defined. Built with -fsanitize=undefined it prints the same two lines and no runtime error.' },
    internals: [
      '**Report.** The buggy version (in the debug exercise), built with `gcc -std=c17 -g -fsanitize=undefined` on this machine:\n```\nu1.c:4:15: runtime error: signed integer overflow: 2147483646 + 10 cannot be represented in type \'int\'\nu1.c:11:34: runtime error: shift exponent 32 is too large for 32-bit type \'int\'\naverage = -1073741820\n1 << bits = 1\n```\nThe exit status stayed 0, because UBSan continued after each report. The normal build printed the same two wrong numbers and no message at all. (The runtime errors come first here because stderr is unbuffered and stdout went to a pipe.)',
      '**Stop.** With `-fno-sanitize-recover=all` the run stopped after the first line, `u1.c:4:15: runtime error: signed integer overflow …`, with exit status 1. That is what you want in tests: a UBSan error fails the test instead of scrolling past.',
      '**Wrap.** X86-64\'s add instruction wraps around, so 2147483646 + 10 became -2147483640 and half of it -1073741820; the shl instruction uses only the low 5 bits of a 32-bit shift count, so a shift by 32 became a shift by 0. But C does not promise either result. Because overflow "cannot happen", gcc may also optimise, for example, `x + 1 > x` to always true.',
    ],
    experiments: [
      'Example 1: `int x = 2147483647; x = x + 1;` overflows int. UBSan prints "signed integer overflow: 2147483647 + 1 cannot be represented in type \'int\'" at that line.',
      'Example 2: `unsigned u = 4294967295u; u = u + 1;` is not reported: unsigned arithmetic is defined to wrap, so u becomes 0.',
      'Example 3: `int bits = 32; int r = 1 << bits;` shifts a 32-bit int by 32. UBSan prints "shift exponent 32 is too large for 32-bit type \'int\'". `1 << 31` is also undefined in C17 for an int (the result does not fit), which is why the program uses `1u`.',
      'In the program, change bits to 32 and build with -fsanitize=undefined. Read the runtime error line, then compare with the unsanitized output.',
    ],
    debug: {
      brief: 'average(2147483646, 10) should be 1073741828, and 1 << 32 was meant to be a mask with bit 32 set. The normal build prints "average = -1073741820" and "1 << bits = 1" without any warning. UBSan\'s two runtime errors are quoted in the internals section. Explain both.',
      code: `#include <stdio.h>

int average(int a, int b) {
    return (a + b) / 2;
}

int main(void) {
    int big = 2147483646;
    printf("average = %d\\n", average(big, 10));
    int bits = 32;
    printf("1 << bits = %d\\n", 1 << bits);
    return 0;
}
`,
      hint: 'What is the largest int? How wide is the 1 being shifted?',
      rootCause: 'a + b is computed in int, and 2147483646 + 10 is larger than INT_MAX (2147483647): signed overflow, undefined behaviour. 1 is an int, 32 bits wide, so shifting it by 32 is also undefined. A bit 32 does not exist in a 32-bit type.',
      fix: 'Compute the sum in a wider type: `(int)(((long long)a + b) / 2)`. For bit 32, use a 64-bit type: `1ULL << 32` (or `UINT64_C(1) << 32`).',
    },
    quiz: [
      { q: 'Which sanitizer finds `int x = INT_MAX; x + 1`?', options: ['ASan', 'UBSan', 'TSan', 'LeakSanitizer'], answer: 1, explain: 'Signed overflow is undefined behaviour, not a memory error. UBSan prints "signed integer overflow".' },
      { q: 'What does `int big = 2147483646; printf("%d\\n", big + 10);` print?', options: ['-2147483640', '2147483656', 'Undefined: signed overflow, the program may print anything', '2147483647'], answer: 2, explain: 'The sum does not fit in int, so the behaviour is undefined. The plain build on x86-64 happened to print a wrapped value, but C promises nothing.' },
      { q: 'By default, what does a UBSan-built program do after printing a runtime error?', options: ['It continues running', 'It aborts with SIGABRT', 'It exits with status 1', 'It restarts the function'], answer: 0, explain: 'UBSan recovers by default; -fno-sanitize-recover=all makes errors fatal.' },
      { q: 'Which of these does UBSan report?', options: ['`unsigned u = 0; u = u - 1;`', '`int n = 40; int s = 1 << n;`', '`long long v = 2147483647LL + 1;`', '`double d = 1e308 * 10.0;` (IEEE infinity)'], answer: 1, explain: 'Shifting a 32-bit int by 40 is undefined. Unsigned wrap is defined, the long long sum fits, and floating-point overflow to infinity is not reported by -fsanitize=undefined by default.' },
    ],
    practical: { task: 'Which gcc option makes every sanitizer error stop the program instead of continuing?', accept: ['-fno-sanitize-recover=all', 'fno-sanitize-recover=all', '-fno-sanitize-recover'], hint: '-fno-sanitize-…', explain: '`-fno-sanitize-recover=all`: the first runtime error ends the program with exit status 1.' },
  }),

  L({
    id: 'm10-sanitizers.3', title: 'ThreadSanitizer',
    summary: 'gcc -fsanitize=thread finds data races: two threads touching the same memory, at least one writing, with nothing ordering the accesses.',
    prerequisites: ['m10-sanitizers.2'],
    intro: [
      'Threads that share a variable must agree on who touches it when. A **data race** is two threads accessing the same memory at the same time, at least one writing, with nothing (a lock, an atomic, a thread join) ordering the two accesses. **In C17 a data race is undefined behaviour.** `counter++` is the classic victim: a **read-modify-write** of three steps that another thread can slip between.',
      'Races are hard to find by testing: the result depends on timing, so a program may be right a thousand times and then wrong once. **ThreadSanitizer (TSan)**, `gcc -g -fsanitize=thread`, does not wait for a wrong answer. It tracks the **happens-before** order that synchronisation creates and reports any pair of accesses outside it, even on a run where nothing went wrong.',
      'The program is the correct version. Two threads each add 1 to a shared counter 100 000 times, and a **mutex** (a lock only one thread can hold at a time) makes each increment happen alone.',
    ],
    terms: [
      { term: 'ThreadSanitizer (TSan)', meaning: 'Detects data races by tracking which accesses are ordered by locks, atomics and thread start/join.' },
      { term: 'Data race', meaning: 'Two threads access the same memory, at least one writes, and nothing orders the accesses. Undefined behaviour in C11/C17.' },
      { term: 'Mutex', meaning: 'A lock: pthread_mutex_lock waits until no other thread holds it; pthread_mutex_unlock releases it.' },
      { term: 'Happens-before', meaning: 'The ordering that synchronisation creates: everything before an unlock is visible after the next lock of the same mutex.' },
      { term: 'Read-modify-write', meaning: 'An update such as counter++: load the value, change it, store it back. Three steps that another thread can interleave with.' },
    ],
    lab: { id: 'm10-sanitizer', props: { report: 'tsan' }, caption: 'A real TSan data-race report for the unlocked version of this program, annotated: the two conflicting accesses, the variable, and where each thread was created.' },
    program: { realOnly: true, code: `#define _POSIX_C_SOURCE 200809L
#include <pthread.h>
#include <stdio.h>

static long counter = 0;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;

static void *work(void *arg) {
    (void)arg;
    for (int i = 0; i < 100000; i++) {
        pthread_mutex_lock(&lock);       // only one thread at a time past here
        counter++;
        pthread_mutex_unlock(&lock);
    }
    return NULL;
}

int main(void) {
    pthread_t a, b;
    pthread_create(&a, NULL, work, NULL);
    pthread_create(&b, NULL, work, NULL);
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    printf("counter = %ld (expected 200000)\\n", counter);
    return 0;
}
`, note: 'Every counter++ happens while holding the mutex, so the increments cannot interleave, and main reads counter only after both pthread_join calls. It prints 200000 on every run. Built with gcc -g -fsanitize=thread it prints the same line with no warning and exit status 0.' },
    internals: [
      '**Report.** The unlocked version (the debug exercise), built with `gcc -std=c17 -g -fsanitize=thread` on this machine, printed two reports like this one and then the total:\n```\nWARNING: ThreadSanitizer: data race (pid=…)\n  Read of size 8 at 0x5573ae527018 by thread T2:\n    #0 work t1.c:10 (t1+0x127d)\n\n  Previous write of size 8 at 0x5573ae527018 by thread T1:\n    #0 work t1.c:10 (t1+0x1297)\n\n  Location is global \'counter\' of size 8 at 0x5573ae527018 (t1+0x4018)\n\n  Thread T2 (tid=…, running) created by main thread at:\n    #0 pthread_create …/tsan_interceptors_posix.cpp:1022 (libtsan.so.2+0x5ac1a)\n    #1 main t1.c:17 (t1+0x1320)\n…\nSUMMARY: ThreadSanitizer: data race t1.c:10 in work\n…\nThreadSanitizer: reported 2 warnings\ncounter = 200000 (expected 200000)\n```\nThe total was right on that run, yet TSan reported the race, and the exit status was 66. (Paths shortened.)',
      '**Decide.** Each thread keeps a **vector clock**: a counter per thread recording which events of the other threads it has "seen" through locks, atomics, pthread_create and pthread_join. Each 8-byte word of memory remembers its last few accesses. If two accesses to the same word, one a write, are not ordered by that happens-before relation, it is a race, whether or not the threads really overlapped this time. TSan typically slows a program 5–15× and uses much more memory, so it belongs in test runs.',
      '**Limits.** TSan is not available in the workspace (only ASan + UBSan). It cannot be combined with ASan in one build, and every part of the program, including libraries that create threads, should be built with it for complete results.',
    ],
    experiments: [
      'Example 1: two threads both run `counter++;` on a shared `long counter` with no lock. Each increment is load, add, store; if both load 5000 before either stores, both store 5001 and one increment is lost. TSan reports "data race" at that line.',
      'Example 2: the same two threads, but each increment is between `pthread_mutex_lock(&lock)` and `pthread_mutex_unlock(&lock)`. The unlock in one thread happens-before the next lock in the other, so the accesses are ordered: no race, no report.',
      'Example 3: main reads counter after `pthread_join(a, NULL); pthread_join(b, NULL);`. The joins order everything the threads did before main\'s read, so that read is not a race even though it uses no lock.',
      'Move the printf line above the two pthread_join calls. Now main reads counter while the threads may still be writing it: TSan reports that pair, and the printed value is no longer reliable.',
    ],
    debug: {
      brief: 'Two threads each add 1 to a shared `static long counter` 100 000 times, with `counter++;` in the loop and no lock, then main joins both and prints counter, expecting 200000. The printed value differs from run to run, and some runs are even right. A TSan build (internals section) reports "data race" at the counter++ line. Why is the total wrong, and how do you fix it?',
      hint: 'counter++ is three steps: load, add, store. What happens if both threads load the same value before either stores?',
      rootCause: 'counter++ on a shared variable is a read-modify-write with no synchronisation. Two threads can both read 5000, both add 1 and both store 5001: one increment is lost. Because nothing orders the accesses, this is a data race, which C17 makes undefined behaviour, so "lost updates" is only what typically happens.',
      fix: 'Protect the increment with a mutex, as in this lesson\'s program, or make it atomic (`#include <stdatomic.h>`, `static atomic_long counter;`, then `counter++` is an atomic read-modify-write). Faster still: count in a local variable in each thread and add it to the total once, under the lock, at the end.',
    },
    quiz: [
      { q: 'A TSan run happened to print the correct total, but TSan still reported a data race. Why?', options: ['TSan is wrong', 'TSan reports accesses that are not ordered by synchronisation, whether or not they overlapped on this run', 'The program was too fast', 'TSan always reports something'], answer: 1, explain: 'TSan reasons about happens-before, not about timing, so it finds races that only rarely cause wrong results.' },
      { q: 'Which of these is a data race?', options: ['Two threads read the same global, neither writes', 'Two threads increment the same global with no lock', 'Two threads each increment their own local variable', 'main reads a global after joining the thread that wrote it'], answer: 1, explain: 'A race needs a write and no ordering. Concurrent reads are fine, locals are not shared, and pthread_join orders the thread\'s writes before main\'s read.' },
      { q: 'What does the lesson\'s program print?', options: ['counter = 200000 (expected 200000)', 'A different number below 200000 on each run', 'counter = 100000 (expected 200000)', 'It deadlocks and prints nothing'], answer: 0, explain: 'The mutex makes every increment happen alone, and main prints only after both joins: 2 × 100000.' },
      { q: 'Why can ASan and TSan not be used in the same build?', options: ['They are different compilers', 'Each needs its own shadow memory layout and run-time library', 'TSan only works on ARM', 'ASan already detects races'], answer: 1, explain: 'Both reserve large shadow regions and replace malloc and friends in incompatible ways. Run two separate test builds.' },
    ],
    practical: { task: 'Which gcc option builds a program with ThreadSanitizer?', accept: ['-fsanitize=thread', 'fsanitize=thread'], hint: '-fsanitize=…', explain: '`gcc -g -fsanitize=thread`. A run that finds a race exits with status 66 by default.' },
  }),
];
