import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 10, status: 'ready' });

// m10-valgrind split into 2 one-idea lessons: invalid accesses (Memcheck's shadow state) and leak reports.
// Valgrind is NOT installed on the course machine or in the sandbox: no Memcheck output is captured here.
// Report shapes are described in words; the one format block kept from the parent is labelled as not captured.
// The real reports quoted come from AddressSanitizer/LeakSanitizer, gcc 13.3 on x86-64 Ubuntu 24.04.
// Programs are the correct versions and run in the simulator; the bugs are in the debug exercises.
export const parts: Lesson[] = [
  L({
    id: 'm10-valgrind.1', title: 'Invalid access',
    summary: 'Valgrind\'s Memcheck runs the unchanged program on a simulated CPU and reports every read or write outside a live heap block.',
    prerequisites: ['m10-coredump', 'm3-strings'],
    intro: [
      'Many memory bugs do not crash. One byte past the end of a heap block usually lands in memory the allocator owns, so the program carries on. The damage shows up much later, or never on your machine. **A crash only happens when the access reaches an unmapped page.**',
      '**Valgrind** watches a program run. Its default tool, **Memcheck**, checks every memory access and reports an **invalid read / invalid write**: an access outside any live heap block, such as one byte past the end or into a freed block. It also notices an **uninitialised value** being used. Run it on the normal executable, `valgrind ./prog`. Nothing is recompiled, but a `-g` build adds file and line numbers.',
      '**Valgrind is not installed on this machine or in the course sandbox.** So this lesson describes Memcheck\'s reports instead of quoting them, and shows the same bug caught by AddressSanitizer, which is available here. The program is the correct version: it allocates exactly enough room for a string and its terminating `\'\\0\'`.',
    ],
    terms: [
      { term: 'Valgrind', meaning: 'A framework that runs a program on a simulated CPU with added checks (dynamic binary instrumentation).' },
      { term: 'Memcheck', meaning: 'Valgrind\'s default tool: invalid reads and writes, uninitialised values, bad frees, leaks.' },
      { term: 'Invalid read / invalid write', meaning: 'Memcheck\'s name for an access to memory the program does not own: past the end of a heap block, or into a freed block.' },
      { term: 'Dynamic binary instrumentation', meaning: 'Adding analysis code to a program\'s machine code while it runs, without recompiling it.' },
      { term: 'Shadow state', meaning: 'Extra data a checker keeps for every program byte: is it addressable, is it defined?' },
      { term: 'Uninitialised value', meaning: 'A variable or heap byte read before anything was stored in it.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    const char *src = "uplink0";
    size_t n = strlen(src);              // 7 characters
    char *copy = malloc(n + 1);          // + 1 for the '\\0'
    if (copy == NULL) return 1;
    for (size_t i = 0; i <= n; i++)      // indexes 0 .. 7: 8 bytes, all inside the block
        copy[i] = src[i];
    printf("%s uses %zu bytes\\n", copy, n + 1);
    free(copy);
    copy = NULL;                         // no dangling pointer is left behind
    return 0;
}
`, note: 'Every write stays inside the 8-byte block: indexes 0 to 7. After free(), copy is set to NULL, so no later line can use the freed block by mistake. Built with gcc -fsanitize=address it runs to the end without a report, because nothing it touches is outside a live block.' },
    internals: [
      '**Translate.** Valgrind never runs the program directly on the CPU. It translates the machine code, a small block at a time, into its own intermediate form, adds checking code, and runs the result. This **dynamic binary instrumentation** is why nothing is recompiled, and also why it is slow: the Valgrind quick-start guide says programs run 20 to 30 times slower under Memcheck.',
      '**Shadow.** Memcheck keeps **shadow state** for every byte: an "A bit" (is this byte addressable?) and 8 "V bits" (is each bit of the value defined?). malloc marks a new block addressable but undefined; writes make bytes defined; free marks the block unaddressable and keeps it in a queue for a while, so a use after free hits memory that is still marked as freed. An access to a byte whose A bit is clear is an invalid read or write. Undefined values may be copied freely (copying a struct with padding is legal C); Memcheck only reports them when they affect behaviour, such as a conditional jump, an address or a system call argument.',
      '**Report.** What a Memcheck error report contains (described, not captured here): a line naming the error, such as an invalid write and its size in bytes; the stack where it happened; and a line that places the address relative to a heap block, for example "0 bytes after a block of size 7 alloc\'d", followed by the stack that allocated that block. Each line starts with the process id between == signs. AddressSanitizer\'s report for the debug program below has the same parts, and was captured on this machine:\n```\n==549912==ERROR: AddressSanitizer: heap-buffer-overflow on address 0x502000000017 at pc …\nWRITE of size 8 at 0x502000000017 thread T0\n    #0 0x7f91524a7922 in strcpy ../../../../src/libsanitizer/asan/asan_interceptors.cpp:563\n    #1 0x564791db22a0 in main d1.c:10\n…\n0x502000000017 is located 0 bytes after 7-byte region [0x502000000010,0x502000000017)\nallocated by thread T0 here:\n    #0 0x7f91524fd9c7 in malloc ../../../../src/libsanitizer/asan/asan_malloc_linux.cpp:69\n    #1 0x564791db227b in main d1.c:8\n```\n(gcc 13.3, `-g -fsanitize=address`; paths shortened.)',
    ],
    experiments: [
      'Example 1: `char *p = malloc(7); strcpy(p, "uplink0");` copies 8 bytes (7 letters and the \'\\0\') into a 7-byte block. The last byte is an invalid write: Memcheck places it "0 bytes after a block of size 7". Without a checker the program usually prints the word and exits normally.',
      'Example 2: `free(p); printf("%c\\n", p[0]);` reads from a freed block. Memcheck still marks those bytes unaddressable (the block waits in its free queue), so it reports an invalid read inside a block that was free\'d, with the stack of the free() call too.',
      'Example 3: `int best; if (a[0] > best) …` compares with a variable that was never given a value. That is not an invalid access (best\'s memory exists) but an uninitialised value; Memcheck reports it at the `if`, as "Conditional jump or move depends on uninitialised value(s)". gcc -Wall does not always warn about this at -O0.',
      'In the program, change `malloc(n + 1)` to `malloc(n)` and build with `gcc -g -fsanitize=address`. The report points at the write of copy[7], the \'\\0\'.',
    ],
    debug: {
      brief: 'This program prints "uplink0" and exits with status 0 in a normal build, every time. AddressSanitizer (gcc -fsanitize=address) stops it with "heap-buffer-overflow … 0 bytes after 7-byte region"; Memcheck would report an invalid write at the same line. Find the bug.',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    const char *src = "uplink0";
    size_t n = strlen(src);
    char *copy = malloc(n);
    if (copy == NULL) return 1;
    strcpy(copy, src);
    printf("%s\\n", copy);
    free(copy);
    return 0;
}
`,
      hint: 'strlen counts the letters. How many bytes does strcpy write?',
      rootCause: 'strlen("uplink0") is 7, so malloc(n) gives 7 bytes, but strcpy writes 8: the 7 letters and the terminating \'\\0\'. The eighth byte is written past the end of the block. The normal build does not notice because glibc\'s chunk has spare room after the 7 bytes; that is luck, and it is still undefined behaviour.',
      fix: 'Allocate room for the terminator: `char *copy = malloc(n + 1);`.',
    },
    quiz: [
      { q: 'Why does a program run 20–30× slower under Memcheck?', options: ['It recompiles the program with -O0', 'It translates the machine code and runs it on a simulated CPU with checks added', 'It writes every access to disk', 'It runs it in a virtual machine with a different kernel'], answer: 1, explain: 'Valgrind translates each block of code before it runs, and every memory access also updates shadow state.' },
      { q: 'What must you do to a program before running it under Memcheck?', options: ['Rebuild it with -fsanitize=address', 'Nothing: it runs the normal executable (a -g build just gives better line numbers)', 'Link it statically', 'Run it as root'], answer: 1, explain: 'Memcheck instruments the machine code at run time, so any executable works.' },
      { q: 'Memcheck copies an uninitialised int into another variable without using it. Does it report an error?', options: ['Yes, immediately', 'No: it reports only when the undefined value affects control flow, an address or a system call', 'Only with -g', 'Only for heap memory'], answer: 1, explain: 'Copying undefined bytes is common and legal (struct padding). Memcheck tracks definedness and reports where it matters.' },
      { q: 'A block of 16 bytes is allocated and the program writes p[16]. How does a report describe the address?', options: ['0 bytes after a block of size 16', '16 bytes before a block of size 16', 'Inside a block of size 16', '1 byte after a block of size 16'], answer: 0, explain: 'Valid indexes are 0 to 15. p[16] is the first byte after the block: "0 bytes after".' },
    ],
    practical: { task: 'Which Memcheck option also reports where an uninitialised value came from (the allocation or stack variable)? Type the option.', accept: ['--track-origins=yes', 'track-origins=yes', '--track-origins'], hint: '--track-…', explain: '`valgrind --track-origins=yes ./prog`. It makes Memcheck slower, so it is off by default.' },
  }),

  L({
    id: 'm10-valgrind.2', title: 'Leak report',
    summary: 'At exit, a leak checker lists every heap block that was never freed, with the stack that allocated it.',
    prerequisites: ['m10-valgrind.1'],
    intro: [
      'A **memory leak** is memory that was allocated and is never freed. In a short program it is harmless: the operating system takes back all of a process\'s memory at exit. In a daemon that runs for months, such as a network service on a switch, a few bytes per request eventually use up all the memory.',
      'Leaks are invisible from outside: the output is right and the exit status is 0. A **leak checker** runs at exit, finds heap blocks still allocated, and lists each with its size and the stack that allocated it. **That stack tells you which malloc is missing its free.** A block no pointer refers to any more is **definitely lost**; Memcheck also sorts blocks as **indirectly lost / possibly lost / still reachable**.',
      'With Valgrind the command is `valgrind --leak-check=full ./prog`; **--leak-check=full** lists every leaked block with its stack. Valgrind is not installed here, so the reports in this lesson come from **LeakSanitizer (LSan)**, the leak checker built into AddressSanitizer (`gcc -g -fsanitize=address`). The program is the correct version: every block it allocates is freed.',
    ],
    terms: [
      { term: 'Memory leak', meaning: 'Allocated memory that is never freed.' },
      { term: 'Definitely lost', meaning: 'Memcheck\'s category for a leaked block no pointer refers to any more. LeakSanitizer calls it a "direct leak".' },
      { term: 'Indirectly lost / possibly lost / still reachable', meaning: 'Memcheck\'s other categories: only reachable from another leaked block; only through a pointer into its middle; still pointed to at exit.' },
      { term: 'LeakSanitizer (LSan)', meaning: 'A leak detector built into AddressSanitizer. It scans memory for pointers at exit.' },
      { term: '--leak-check=full', meaning: 'Memcheck option that lists each leaked block with the stack that allocated it.' },
    ],
    lab: { id: 'm10-sanitizer', props: { report: 'lsan' }, caption: 'A real LeakSanitizer report for the leaking version of this program (dup_upper("leak") never freed), captured in the course sandbox. Step through it: what leaked, how many bytes, and the allocation stack.' },
    program: { code: `#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// returns a new upper-case copy of s; the caller must free() it
char *dup_upper(const char *s) {
    size_t n = strlen(s);
    char *p = malloc(n + 1);
    if (p == NULL) exit(1);
    for (size_t i = 0; i < n; i++)
        p[i] = (char)toupper((unsigned char)s[i]);
    p[n] = '\\0';
    return p;
}

int main(void) {
    char *a = dup_upper("leak");
    char *b = dup_upper("ok");
    printf("%s %s\\n", a, b);
    free(a);                         // every malloc has its free
    free(b);
    return 0;
}
`, note: 'dup_upper returns a new heap block, so the caller owns it and must free it. main frees both a and b, so a leak checker finds nothing. Delete the line free(a); and the program still prints LEAK OK, but LeakSanitizer reports 5 bytes leaked.' },
    internals: [
      '**Capture.** The leaking version (without `free(a);`), built with `gcc -g -fsanitize=address` on this machine (gcc 13.3):\n```\n==549401==ERROR: LeakSanitizer: detected memory leaks\n\nDirect leak of 5 byte(s) in 1 object(s) allocated from:\n    #0 0x7fd192efd9c7 in malloc ../../../../src/libsanitizer/asan/asan_malloc_linux.cpp:69\n    #1 0x5612a26252f8 in dup_upper v1.c:9\n    #2 0x5612a2625429 in main v1.c:18\n    …\n\nSUMMARY: AddressSanitizer: 5 byte(s) leaked in 1 allocation(s).\n```\nThe exit status became 1. 5 bytes is strlen("leak") + 1. "LEAK OK" was missing from that captured output: stdout was a pipe, so it was fully buffered, and LeakSanitizer ends the process before the buffer is flushed. In a terminal (line-buffered) the line appears.',
      '**Memcheck.** The shape of a Memcheck leak report for the same program (illustrative format, not captured: Valgrind is not installed here; PID, addresses and the counts marked N are placeholders):\n```\n==PID== HEAP SUMMARY:\n==PID==     in use at exit: 5 bytes in 1 blocks\n==PID==   total heap usage: N allocs, N-1 frees, … bytes allocated\n==PID==\n==PID== 5 bytes in 1 blocks are definitely lost in loss record 1 of 1\n==PID==    at 0x…: malloc (vg_replace_malloc.c:…)\n==PID==    by 0x…: dup_upper (v1.c:9)\n==PID==    by 0x…: main (v1.c:18)\n==PID==\n==PID== LEAK SUMMARY:\n==PID==    definitely lost: 5 bytes in 1 blocks\n```',
      '**Compare.** Valgrind needs no recompilation and also finds uninitialised reads, but it is 20–30× slower and only knows heap block boundaries. AddressSanitizer needs a rebuild, is about 2× slower, and also catches stack and global overflows, but it does not detect uninitialised reads. Useful Memcheck options: `--leak-check=full --show-leak-kinds=all`, `--error-exitcode=1` (fail a test run on any error) and `--gen-suppressions=yes` (silence known library noise).',
    ],
    experiments: [
      'Example 1: `char *a = dup_upper("leak");` with no `free(a);` leaks one block of 5 bytes: 4 letters and the \'\\0\'. The leak report gives the size and the stack dup_upper ← main.',
      'Example 2: `dup_upper("a much longer leaking string")` without a free leaks strlen + 1 = 29 bytes. The report\'s byte count grows; the allocation stack stays the same.',
      'Example 3: a global pointer `static char *cache;` that still points at a block when main returns is not "definitely lost": a pointer to it exists. Memcheck lists it as "still reachable", and LeakSanitizer does not report it as a leak.',
      'In the lab, find the line that says how many bytes leaked and check it against the code.',
    ],
    debug: {
      brief: 'trimmed_len() works on a copy of its string and frees it before returning. The program prints 5, 0 and 4, which are right, but LeakSanitizer (gcc -g -fsanitize=address) reports "Direct leak of 1 byte(s) in 1 object(s)", allocated in trimmed_len at line 7, called from main at line 21. Which call leaks, and why?',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// length of s without trailing spaces, worked out on a copy
size_t trimmed_len(const char *s) {
    char *copy = malloc(strlen(s) + 1);
    if (copy == NULL) exit(1);
    strcpy(copy, s);
    size_t n = strlen(copy);
    if (n == 0)
        return 0;
    while (n > 0 && copy[n - 1] == ' ')
        n--;
    free(copy);
    return n;
}

int main(void) {
    printf("%zu\\n", trimmed_len("port1  "));
    printf("%zu\\n", trimmed_len(""));
    printf("%zu\\n", trimmed_len("vlan"));
    return 0;
}
`,
      hint: 'Line 21 is the call with the empty string. Which return statement does it take?',
      rootCause: 'For the empty string, strlen + 1 = 1 byte is allocated, and then the early `return 0;` leaves the function before `free(copy);`. The block is lost: no pointer to it remains. The two other calls reach the free. Early returns that skip cleanup are the most common source of leaks.',
      fix: 'Free on every path: `if (n == 0) { free(copy); return 0; }`, or have a single exit point that frees, or (simplest here) do the check before allocating.',
    },
    quiz: [
      { q: 'A leak report says "definitely lost". What does that mean?', options: ['The block was freed twice', 'No pointer anywhere in memory refers to the block any more', 'The block is still in use', 'The program crashed'], answer: 1, explain: 'Definitely lost: the program can never free it again. "Still reachable" means a pointer still exists at exit.' },
      { q: 'How many bytes does LeakSanitizer report for `char *p = malloc(strlen("vlan") + 1);` that is never freed?', options: ['4', '5', '8', '0: the OS frees it at exit'], answer: 1, explain: 'strlen("vlan") is 4, plus 1 for the terminator. The OS does free it at exit, but the checker still reports the block.' },
      { q: 'A program leaks memory but prints the right result. What exit status does it have without a leak checker?', options: ['0, as usual: leaks are invisible from outside', '1', '139', 'It depends on the size of the leak'], answer: 0, explain: 'Nothing in a normal run notices a leak. LeakSanitizer changes the exit status to 1 when it finds one.' },
      { q: 'Which part of a leak report tells you where to add the missing free()?', options: ['The SUMMARY line', 'The stack that allocated the block', 'The process id', 'The shadow bytes'], answer: 1, explain: 'The allocation stack shows which malloc produced the block; follow that pointer to see where it should be freed.' },
    ],
    practical: { task: 'Which Valgrind command-line option makes Memcheck list each leaked block with the stack that allocated it? Type the option.', accept: ['--leak-check=full', 'leak-check=full'], hint: '--leak-check=…', explain: '`valgrind --leak-check=full ./prog`. Add --show-leak-kinds=all to include "still reachable" blocks too.' },
    revisitedIn: ['m10-sanitizers'],
  }),
];
