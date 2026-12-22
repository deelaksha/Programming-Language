import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 5, status: 'ready' });

// m5-heapbugs split into four one-idea lessons: leak, dangling pointer, double free, use after free.
// Every program is correct and frees each block once; each bug appears only in debug code (it parses, and
// fails at run time in the simulator) or in prose.
export const parts: Lesson[] = [
  L({
    id: 'm5-heapbugs.1', title: 'Leak',
    summary: 'A memory leak is a block that is never freed, usually because its last pointer was lost.',
    prerequisites: ['m5-malloc'],
    intro: [
      'A **memory leak** is a heap block that the program no longer needs but never frees. Most often the last pointer to it is lost: overwritten, or held by a local that went out of scope. The block is now an **unreachable block**: nothing can free it any more.',
      'A leak is not undefined behaviour, and the operating system takes all of a process\'s memory back when it exits. It matters for programs that run for a long time: a daemon, or a switch\'s control-plane process, that leaks a few bytes per request eventually runs out of memory.',
      'The cure is ownership: **for every successful malloc there is exactly one free, on every path**, including error paths. To find leaks, run with **LeakSanitizer**, which lists the blocks still allocated at exit.',
    ],
    terms: [
      { term: 'Memory leak', meaning: 'Allocated memory that is never freed although the program no longer needs it.' },
      { term: 'Unreachable block', meaning: 'A block that no pointer in the program refers to any more; it can never be freed.' },
      { term: 'LeakSanitizer', meaning: 'Part of AddressSanitizer on Linux: lists blocks still allocated when the program exits.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    for (int i = 0; i < 3; i++) {
        char *msg = malloc(32);            // one block per request
        if (msg == NULL) return 1;
        snprintf(msg, 32, "request %d", i);
        printf("%s\\n", msg);
        free(msg);                         // without this: 32 bytes leaked per pass
    }
    printf("every block was freed\\n");
    return 0;
}
`, note: 'Each pass creates a block and frees it before msg goes out of scope at the closing brace. Watch the heap view: the blocks never pile up. Without the free, each pass would leave one more unreachable block, and the simulator would report a leak at the end.' },
    internals: [
      '**Lose.** Losing a pointer does not free the block. The allocator only knows that the block is in use; it has no idea whether any pointer still refers to it, because C has no garbage collector.',
      '**Detect.** LeakSanitizer (on by default with -fsanitize=address on x86-64 Linux) scans memory at exit for pointers to each block still allocated, and reports the ones no pointer refers to as "Direct leak of N byte(s)", with the call stack of the malloc. Valgrind\'s memcheck does a similar check.',
      '**Reclaim.** A program that exits soon may skip freeing on purpose, because the OS reclaims everything. Long-running code cannot, so the habit of freeing everything is worth keeping everywhere.',
    ],
    experiments: [
      'Example 1: `char *p = malloc(16); p = malloc(16);` leaks the first block: the second malloc overwrote its only address.',
      'Example 2: `void f(void) { char *buf = malloc(64); /* ... */ }` leaks 64 bytes per call. buf is automatic and dies at the closing brace, but the block it pointed to does not.',
      'Example 3: `if (error) return -1;` placed between a malloc and its free leaks the block on the error path only. The fix is to free before that return too.',
    ],
    debug: {
      brief: 'The program prints "first" and "second" and exits normally, but the simulator reports a leak, and so does -fsanitize=address. Which block leaks?',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char *buf = malloc(16);
    if (buf == NULL) return 1;
    strcpy(buf, "first");
    printf("%s\\n", buf);
    buf = malloc(16);                  /* reuse the variable for a new block */
    if (buf == NULL) return 1;
    strcpy(buf, "second");
    printf("%s\\n", buf);
    free(buf);
    return 0;
}
`,
      hint: 'What happens to the address of the "first" block on the second malloc line?',
      rootCause: 'The second malloc stores a new address in buf, overwriting the only pointer to the first block. That block is still allocated but unreachable, so it can never be freed: a 16-byte leak. free(buf) frees only the second block. LeakSanitizer reports "detected memory leaks" at exit.',
      fix: 'Free the first block before reusing the variable: free(buf); then buf = malloc(16);',
    },
    quiz: [
      { q: 'Which of these is NOT undefined behaviour in C17?', options: ['A memory leak', 'A double free', 'Reading freed memory', 'free() of a pointer into the middle of a block'], answer: 0, explain: 'A leak wastes memory but is well-defined.' },
      { q: 'When does a leaked block\'s memory go back to the system?', options: ['When the process exits', 'When the pointer goes out of scope', 'At the next malloc', 'Never, even after the process exits'], answer: 0, explain: 'The kernel reclaims all of a process\'s memory when it ends.' },
      { q: 'How many bytes does this leak after 10 calls?', code: `void f(void) {\n    char *b = malloc(8);\n    if (b == NULL) return;\n    b[0] = 'x';\n}`, options: ['80', '8', '0', 'undefined'], answer: 0, explain: 'Each call leaks one 8-byte block (counting the bytes requested).' },
      { q: 'Which tool reports leaked blocks at exit on x86-64 Linux?', options: ['LeakSanitizer (with -fsanitize=address)', 'gcc -Wall', 'strace', 'ldd'], answer: 0, explain: 'gcc cannot see most leaks at compile time; LeakSanitizer checks at run time.' },
    ],
    practical: { task: 'Change the loop to run 5 times. How many bytes would leak if the free(msg) line were removed?', accept: ['160', '160 bytes'], hint: 'One 32-byte block per pass.', explain: '5 passes × 32 bytes = 160 bytes requested and never freed.' },
  }),

  L({
    id: 'm5-heapbugs.2', title: 'Dangling pointer',
    summary: 'After free, every pointer that still holds the block\'s address dangles, and free does not clear any of them.',
    prerequisites: ['m5-heapbugs.1'],
    intro: [
      'A **dangling pointer** holds the address of a block (or a local) whose lifetime has ended. free(p) ends the block\'s lifetime, but it cannot change p, and it knows nothing about other copies of the address. All of them now dangle.',
      'A copy of an address is an **alias**: `char *alias = a;` gives two pointers to one block. Setting a to NULL after free protects a, but alias still holds the old address. To let a function clear the caller\'s pointer, pass a **pointer-to-pointer** (`char **`), as free_and_null does.',
      'A dangling pointer looks exactly like a valid one. **A NULL check cannot tell them apart**: `if (p != NULL)` passes for both. The only defence is discipline: clear every pointer to a block when it is freed, or make sure only one pointer to it exists.',
    ],
    terms: [
      { term: 'Dangling pointer', meaning: 'A pointer to an object whose lifetime has ended.' },
      { term: 'Alias', meaning: 'A second pointer holding the same address as another.' },
      { term: 'Pointer-to-pointer', meaning: 'char **pp: lets a function change the caller\'s pointer, for example to set it to NULL.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// Frees *pp and sets the caller's pointer to NULL, so it cannot dangle.
void free_and_null(char **pp) {
    free(*pp);
    *pp = NULL;
}

int main(void) {
    char *a = malloc(16);
    if (a == NULL) return 1;
    strcpy(a, "config A");
    printf("before: %s\\n", a);
    char *alias = a;              // a second pointer to the same block
    free_and_null(&a);            // the block is gone; a is NULL...
    alias = NULL;                 // ...and every other copy must be cleared too
    printf("a is %s\\n", a == NULL ? "NULL" : "set");
    printf("alias is %s\\n", alias == NULL ? "NULL" : "set");
    return 0;
}
`, note: 'Step past free_and_null: a becomes NULL, but alias still shows the old address, marked as dangling in the pointer view. Only the next line clears it. The program never reads through alias while it dangles.' },
    internals: [
      '**Copy.** free receives a copy of the pointer\'s value, like any C function argument, so it cannot change the caller\'s variable. free_and_null takes the ADDRESS of the caller\'s pointer (char **) and writes NULL through it.',
      '**Reuse.** The allocator reuses freed blocks quickly. With glibc, a new malloc of the same size often gets exactly the address just freed, so a dangling pointer soon points at someone else\'s data.',
      '**Indeterminate.** C17 6.2.4p2 makes the dangling pointer\'s value indeterminate: even comparing it (`alias == a`) or printing it is undefined, not only reading the block through it.',
    ],
    experiments: [
      'Example 1: `char *p = malloc(8); free(p);` leaves p holding the old address. `if (p != NULL)` is still true, so the check does not detect the dangling pointer.',
      'Example 2: `char *q = p; free(p); p = NULL;` clears p, but q still dangles. Every alias has to be cleared or go out of scope.',
      'Example 3: `char *label(void) { char buf[8] = "eth0"; return buf; }` returns a dangling pointer without any free: buf\'s lifetime ended when label returned.',
    ],
    debug: {
      brief: 'The programmer added a NULL check "so the printf only runs while name is still valid". The simulator warns use after free. Why does the check not help?',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char *name = malloc(16);
    if (name == NULL) return 1;
    strcpy(name, "Ethernet0");
    free(name);
    if (name != NULL)                  /* "is it still valid?" */
        printf("name = %s\\n", name);
    return 0;
}
`,
      hint: 'What value does name hold right after free(name)?',
      rootCause: 'free(name) does not change name: it still holds the old, non-NULL address, so the check passes and printf reads freed memory (undefined behaviour). In a real run with glibc 2.39 it printed different garbage on each run, because glibc had already stored its own free-list data in the block. gcc 13 -Wall warns "pointer \'name\' may be used after \'free\'".',
      fix: 'Set the pointer to NULL right after freeing: free(name); name = NULL; Then the check really means "still owned".',
    },
    quiz: [
      { q: 'After `char *q = p; free(p); p = NULL;`, which pointer dangles?', options: ['q', 'p', 'both', 'neither'], answer: 0, explain: 'p was cleared; q still holds the freed block\'s address.' },
      { q: 'What does setting a pointer to NULL after free protect against?', options: ['Accidental reuse or a second free through THAT pointer', 'All use-after-free bugs', 'Leaks', 'Buffer overflows'], answer: 0, explain: 'Other copies (aliases) of the address still dangle.' },
      { q: 'Why does free_and_null take a char ** rather than a char *?', options: ['To change the caller\'s pointer to NULL', 'Because free needs a char **', 'To free two blocks at once', 'To avoid copying the string'], answer: 0, explain: 'A char * parameter is only a copy; writing NULL to the copy would not affect the caller.' },
    ],
    practical: { task: 'Run the program. What does the last line print?', accept: ['alias is null', 'alias is null.'], hint: 'alias was cleared by hand.', explain: 'alias = NULL; ran after free_and_null, so the check sees NULL.' },
  }),

  L({
    id: 'm5-heapbugs.3', title: 'Double free',
    summary: 'Freeing the same block twice is undefined behaviour; glibc usually detects it and aborts.',
    prerequisites: ['m5-heapbugs.2'],
    intro: [
      'A **double free** passes the same block to free twice. The first call gave the block back to the allocator; the second hands it back again, although it may already belong to someone else.',
      'It is undefined behaviour. The allocator may put the block on its free list twice, and then two later mallocs return the same memory to two different owners. glibc keeps recently freed small blocks in its **tcache** and detects the common cases there: it kills the program with **SIGABRT**, printing for example "free(): double free detected in tcache 2".',
      'Double frees usually come from unclear ownership: two pieces of code each think they must free the block, or an error path frees something the normal path frees again. **Set the pointer to NULL after free**: the second free becomes the harmless free(NULL).',
    ],
    terms: [
      { term: 'Double free', meaning: 'Calling free twice on the same block.' },
      { term: 'tcache', meaning: 'glibc\'s per-thread cache of recently freed small blocks (since glibc 2.26).' },
      { term: 'SIGABRT', meaning: 'The signal abort() raises; glibc calls it when it detects heap corruption.' },
    ],
    lab: { id: 'm5-heap', props: { scenario: 'bugs' }, caption: 'The allocator MODEL under attack: run "use after free and double free". Watch free(p1) a second time put the same block on the free list twice. glibc\'s real reaction is described at each step.' },
    program: { code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct port { char *name; char *desc; };

// Frees both fields and clears them, so calling it twice is harmless.
void port_clear(struct port *p) {
    free(p->name);
    p->name = NULL;
    free(p->desc);
    p->desc = NULL;
}

int main(void) {
    struct port p = { malloc(16), malloc(32) };
    if (p.name == NULL || p.desc == NULL) { port_clear(&p); return 1; }
    strcpy(p.name, "Ethernet0");
    strcpy(p.desc, "uplink");
    printf("%s: %s\\n", p.name, p.desc);
    port_clear(&p);
    port_clear(&p);               // second call: free(NULL) twice, no harm
    printf("cleared twice, each block freed once\\n");
    return 0;
}
`, note: 'The first port_clear frees both blocks and clears both fields. The second call passes NULL to free twice, which does nothing. The same function also serves the error path: if one malloc failed, it frees the other block and ignores the NULL.' },
    internals: [
      '**Check.** glibc keeps freed small blocks in per-thread tcache lists, stored as a linked list INSIDE the freed blocks. Since glibc 2.29 each tcache entry also holds a "key" marking it as free; free checks the key and aborts with "free(): double free detected in tcache 2". Other free lists have other checks, for example "double free or corruption (fasttop)".',
      '**Miss.** None of these checks catches every case. If another free or malloc happens between the two frees, the block may no longer look free, and the corruption can go unnoticed until much later.',
      '**Detect.** AddressSanitizer catches double frees reliably: it reports "attempting double-free" with the call stacks of both frees and of the malloc.',
    ],
    experiments: [
      'Example 1: `free(p); free(p);` with glibc 2.39 on x86-64 Linux aborts at the second call with "free(): double free detected in tcache 2" (SIGABRT, exit status 134 in the shell).',
      'Example 2: `free(p); p = NULL; free(p);` is fine: the second call receives NULL and does nothing.',
      'Example 3: `char *q = p; free(p); p = NULL; free(q);` is still a double free. q is an alias that holds the old address, and clearing one pointer does not clear its copies.',
    ],
    debug: {
      brief: 'An error path frees name a second time. The simulator stops at the second free, and a real run aborts. When stdout goes to a file, even the "port Ethernet0" line is missing. Why?',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char *name = malloc(16);
    if (name == NULL) return 1;
    strcpy(name, "Ethernet0");
    printf("port %s\\n", name);
    free(name);
    /* ... later, in an error path ... */
    free(name);
    printf("done\\n");
    return 0;
}
`,
      hint: 'Count the calls to free(name). Then think about stdout buffering when output is not a terminal.',
      rootCause: 'The block is freed twice: undefined behaviour. glibc 2.39 finds the block already in its tcache and aborts with "free(): double free detected in tcache 2" (SIGABRT). gcc 13 -Wall warns at compile time: "pointer \'name\' used after \'free\'". When stdout is a file or pipe it is fully buffered, and abort does not flush it, so the earlier printf output is lost; on a terminal it is line-buffered and appears.',
      fix: 'Free once and clear the pointer: free(name); name = NULL; Then the error path\'s free(name) is free(NULL).',
    },
    quiz: [
      { q: 'What does glibc typically do on `free(p); free(p);` with nothing in between?', options: ['Aborts with "free(): double free detected in tcache 2"', 'Ignores the second call', 'Sets p to NULL', 'Returns an error code from free'], answer: 0, explain: 'free returns void; glibc detects the tcache key and aborts (SIGABRT).' },
      { q: 'Which sequence is safe?', options: ['free(p); p = NULL; free(p);', 'free(p); free(p);', 'q = p; free(p); p = NULL; free(q);', 'free(p); free(p + 0);'], answer: 0, explain: 'Only the first passes NULL the second time; the others free the same block twice.' },
      { q: 'What does the C standard say about a double free?', options: ['It is undefined behaviour', 'free must ignore it', 'free must abort', 'It is implementation-defined'], answer: 0, explain: 'glibc\'s abort is a courtesy, not a guarantee.' },
    ],
    practical: { task: 'Run the program. What does its last line print?', accept: ['cleared twice, each block freed once'], hint: 'The second port_clear passes NULL to free.', explain: 'Both blocks are freed once; the second call frees NULL twice, which does nothing.' },
  }),

  L({
    id: 'm5-heapbugs.4', title: 'Use after free',
    summary: 'Reading or writing a block through a dangling pointer is a use-after-free; the memory may already belong to someone else.',
    prerequisites: ['m5-heapbugs.3'],
    intro: [
      'A **use-after-free** (UAF) reads or writes a block through a pointer after the block was freed. It is undefined behaviour: nothing is promised, not even a crash.',
      'The allocator reuses freed blocks quickly, so the memory usually already belongs to someone else. A read returns their data; a write corrupts it, or corrupts the allocator\'s own list, which lives inside freed blocks. UAF is one of the most exploited bug classes in C and C++ programs. **AddressSanitizer** (ASan) catches it: it keeps freed blocks in **quarantine**, unused for a while, so a late access hits poisoned memory and is reported.',
      'The safe pattern: **copy what you need out of the block before freeing it**, and after free use only the copies.',
    ],
    terms: [
      { term: 'Use-after-free (UAF)', meaning: 'Reading or writing a block after it was freed.' },
      { term: 'AddressSanitizer (ASan)', meaning: 'Compiler instrumentation (-fsanitize=address) that detects out-of-bounds access, UAF and double free at run time.' },
      { term: 'Quarantine', meaning: 'ASan keeps freed blocks unused for a while, so a UAF hits "poisoned" memory and is reported.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *scores = malloc(3 * sizeof *scores);
    if (scores == NULL) return 1;
    scores[0] = 70;
    scores[1] = 85;
    scores[2] = 90;
    int best = scores[2];          // copy the value out while the block lives
    free(scores);
    scores = NULL;
    printf("best = %d\\n", best);   // uses the copy, not the freed block
    return 0;
}
`, note: 'best is an ordinary local that receives a copy of 90 before free. After free the block is gone and scores is NULL, but best still holds 90 in main\'s frame, so the printf reads nothing from the heap.' },
    internals: [
      '**Reuse.** glibc\'s tcache hands out the most recently freed block of the same size class first. So in `free(a); b = malloc(same size);` b very often gets a\'s old address, and a dangling pointer to a now reads b\'s data.',
      '**Corrupt.** A UAF write into a block that is still free overwrites the allocator\'s list link stored there. Later mallocs may then return an address chosen by whoever wrote the data, giving an attacker a write anywhere in memory. Since glibc 2.32 these links are mangled ("safe-linking") to make that harder.',
      '**Detect.** ASan replaces malloc and free, delays reuse of freed memory (quarantine) and checks every load and store against a shadow map. It reports "heap-use-after-free" at the faulty line with the stacks of the malloc and the free. It slows the program about 2×, so it is a testing tool, not a production setting.',
    ],
    experiments: [
      'Example 1: `int *p = malloc(sizeof *p); *p = 5; int v = *p; free(p);` then `printf("%d\\n", v);` is correct: v is a copy made before the free.',
      'Example 2: `free(p);` then `printf("%d\\n", *p);` is a UAF read. It may print 5, garbage, or crash; the simulator warns and ASan reports heap-use-after-free.',
      'Example 3: `free(a); char *b = malloc(24);` and then `strcpy(a, "x");` through the old pointer is a UAF write. With glibc, b often has a\'s old address, so the write silently changes b\'s contents.',
    ],
    debug: {
      brief: 'alias still points at the "config A" block after it was freed. A real run printed "alias: config B"; the simulator prints "config A" and warns. Explain both.',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char *a = malloc(24);
    if (a == NULL) return 1;
    strcpy(a, "config A");
    char *alias = a;
    free(a);
    a = NULL;
    char *b = malloc(24);
    if (b == NULL) return 1;
    strcpy(b, "config B");
    printf("alias: %s\\n", alias);
    free(b);
    return 0;
}
`,
      hint: 'Which address did the second malloc(24) get on the real run?',
      rootCause: 'alias dangles after free(a), so reading through it is a use-after-free (undefined behaviour). On x86-64 Linux with glibc 2.39, tcache handed the freed block straight to the next malloc(24), so alias pointed into b\'s block and printed someone else\'s data, "config B". The simulator never reuses addresses, so it shows the stale bytes and flags every read. Both outputs are possible results of the same bug. gcc 13 -Wall warns "pointer \'alias\' may be used after \'free\'".',
      fix: 'Do not keep aliases past free: clear alias when the block is freed (alias = NULL;), and use b for the new data.',
    },
    quiz: [
      { q: 'char *a = malloc(24); free(a); char *b = malloc(24); With glibc, b most likely…', options: ['equals a\'s old address', 'is NULL', 'is far away from a', 'crashes'], answer: 0, explain: 'tcache returns the most recently freed block of the same size class.' },
      { q: 'What does this print?', code: `int *p = malloc(sizeof *p);\nif (p == NULL) return 1;\n*p = 5;\nfree(p);\nprintf("%d\\n", *p);`, options: ['undefined: it reads freed memory', '5', '0', 'It does not compile'], answer: 0, explain: 'A use-after-free read: any output, or a crash, is allowed.' },
      { q: 'Which tool reports a heap-use-after-free at the faulty line?', options: ['AddressSanitizer', 'gcc -O2', 'strace', 'ldd'], answer: 0, explain: 'ASan instruments every memory access and quarantines freed blocks.' },
      { q: 'How should code keep a value from a block it is about to free?', options: ['Copy the value into a variable before free', 'Keep the pointer and read it after free', 'Call free twice', 'Cast the pointer to int before free'], answer: 0, explain: 'The copy lives on independently of the block.' },
    ],
    practical: { task: 'Change best to copy scores[1] instead and run. What does the program print?', accept: ['best = 85', 'best=85', '85'], hint: 'scores[1] is the middle value.', explain: 'The copy is taken before free, so it holds 85.' },
  }),
];
