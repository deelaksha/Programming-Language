import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 5, status: 'ready' });

// m5-malloc split into four one-idea lessons: malloc, free, calloc, realloc. Every program checks each
// allocation, writes every byte before reading it, and frees every block once. Bugs appear only in debug code.
export const parts: Lesson[] = [
  L({
    id: 'm5-malloc.1', title: 'Allocate with malloc',
    summary: 'malloc(n) reserves n bytes on the heap at run time and returns their address. When it cannot, it returns NULL.',
    prerequisites: ['m5-lifetime', 'm5-voidnull'],
    intro: [
      'The **heap** is memory you ask for while the program runs. Use it when the size is only known at run time, or when an object must outlive the function that creates it. `malloc(n)`, declared in stdlib.h, reserves a block of n bytes and returns a `void *` to its first byte. C converts that `void *` to your pointer type without a cast.',
      '**malloc counts bytes, not elements.** For n ints write `malloc(n * sizeof *v)`. `sizeof *v` is the size of one element, and it stays right if v\'s type changes later.',
      'Behind malloc sits the **allocator**: the library code that hands out blocks and takes them back. It can fail, and then malloc returns NULL. Check the pointer before you use it.',
      'The bytes you get are **uninitialized memory**: their values are indeterminate. Write every element before you read it. The program\'s last line, free(v), gives the block back; the next part covers it.',
    ],
    terms: [
      { term: 'Heap', meaning: 'Memory the allocator manages for objects with allocated storage duration.' },
      { term: 'malloc', meaning: 'Reserve n bytes, uninitialized. Returns void * to the block, or NULL on failure.' },
      { term: 'Allocator', meaning: 'The library code behind malloc and free (glibc\'s malloc on Linux).' },
      { term: 'Uninitialized memory', meaning: 'Bytes nothing has written yet. Their value is indeterminate; do not read them.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    size_t n = 4;
    int *v = malloc(n * sizeof *v);     // room for n ints: n * 4 bytes
    if (v == NULL) {                    // malloc returns NULL when it fails
        printf("out of memory\\n");
        return 1;
    }
    for (size_t i = 0; i < n; i++)
        v[i] = (int)(i * 10);           // write every element first...
    for (size_t i = 0; i < n; i++)
        printf("v[%zu] = %d\\n", i, v[i]);   // ...then read it
    free(v);                            // give the block back (next part)
    return 0;
}
`, note: 'Step the malloc line: a 16-byte block appears on the heap, its cells shown as unknown. The first loop fills every element; only then does the second loop read them. v itself is an ordinary local on the stack that holds the block\'s address.' },
    internals: [
      '**Request.** malloc does not ask the kernel for every request. glibc keeps a heap, grows it with the brk system call (big blocks get separate mmap regions), and hands out pieces of it. The allocator-internals lesson shows how.',
      '**Hand out.** The block is at least the size you asked for and aligned for any basic type (16 bytes on x86-64 with glibc). You may use only the bytes you requested.',
      '**First touch.** Details (optional): on Linux, malloc rarely returns NULL for moderate sizes, because memory is overcommitted. The kernel promises address space and assigns real frames on first touch. Limits such as ulimit -v or a container\'s memory limit make failures real, so the check stays.',
    ],
    experiments: [
      'Example 1: `double *d = malloc(10 * sizeof *d);` reserves 80 bytes on x86-64: ten doubles of 8 bytes each. `malloc(10)` reserves only 10 bytes, room for one double.',
      'Example 2: `int *v = malloc(4 * sizeof *v);` followed by a read of `v[2]` before any write reads an indeterminate value. The simulator warns. Real glibc may return a plausible-looking number, which is how the bug hides. Write first, then read.',
      'Example 3: `char *s = malloc(6); if (s == NULL) return 1; strcpy(s, "hello");` fills all 6 bytes: 5 letters plus the \'\\0\'. The NULL check comes before the first use of s.',
    ],
    debug: {
      brief: 'A real run aborts with "malloc(): corrupted top size" before printing anything. The bug is not on the line where it crashes.',
      code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int count = 8;
    int *ids = malloc(count);              /* bytes, not elements */
    if (ids == NULL) return 1;
    for (int i = 0; i < count; i++)
        ids[i] = 100 + i;
    printf("ids[7] = %d\\n", ids[7]);
    free(ids);
    return 0;
}
`,
      hint: 'How many bytes does malloc(count) reserve? How many does the loop write?',
      rootCause: 'malloc(count) reserves 8 BYTES, but the loop writes 8 ints = 32 bytes: a heap buffer overflow (undefined behaviour). The simulator flags every write outside the block. In the real run (glibc 2.39, x86-64 Linux) the extra bytes overwrote the allocator\'s bookkeeping after the block; printf then needed a buffer from malloc, glibc found the damage and aborted with SIGABRT. AddressSanitizer (-fsanitize=address) reports heap-buffer-overflow at the first bad write instead.',
      fix: 'int *ids = malloc(count * sizeof *ids);',
    },
    quiz: [
      { q: 'Allocate an array of n doubles:', options: ['double *d = malloc(n * sizeof *d);', 'double *d = malloc(n);', 'double *d = malloc(sizeof d);', 'double *d = malloc(n * sizeof d);'], answer: 0, explain: 'malloc counts bytes; sizeof *d is the size of one double. sizeof d is the size of the pointer.' },
      { q: 'int *m = malloc(4 * sizeof *m); and nothing is stored yet. What does m[2] hold?', options: ['An indeterminate value: it must be written before it is read', '0', 'The value of m[1]', 'NULL'], answer: 0, explain: 'malloc does not initialize the block. Assign every element first.' },
      { q: 'What does malloc return when it cannot reserve the memory?', options: ['NULL', 'A pointer to 0 bytes', 'It ends the program', '-1'], answer: 0, explain: 'malloc reports failure with a null pointer; check it before use.' },
      { q: 'On x86-64 Linux with gcc, how many bytes does malloc(5 * sizeof(int)) request?', options: ['20', '5', '40', '8'], answer: 0, explain: 'sizeof(int) is 4, so 5 × 4 = 20 bytes.' },
    ],
    practical: { task: 'Change n to 6 and run. What is the last line printed?', accept: ['v[5] = 50', 'v[5]=50', '50'], hint: 'Each element is i × 10.', explain: 'With n = 6 the block holds six ints, and v[5] = 5 × 10 = 50.' },
  }),

  L({
    id: 'm5-malloc.2', title: 'Release with free',
    summary: 'free(p) gives a block back to the allocator. Call it once per block, and only with a pointer malloc returned.',
    prerequisites: ['m5-malloc.1'],
    intro: [
      '**free** returns a borrowed block. `free(p)` ends the lifetime of the block p points to and gives it back to the allocator, which can hand it out again. Three rules: **free each block exactly once, pass only the address malloc returned, never touch the block afterwards.** malloc here also means calloc and realloc. A pointer into the middle of the block, or to a local, is not allowed.',
      'free does not change p. It still holds the old address, which now dangles. Set it to NULL right after free: `free(a); a = NULL;`. A later use then fails visibly, and a second free becomes harmless, because free(NULL) is defined to do nothing.',
      'When a function owns several blocks and one allocation fails, it must free the blocks it already has before it returns. That code is the **cleanup path**. Without it, those blocks leak.',
    ],
    terms: [
      { term: 'free', meaning: 'Release a block back to the allocator; pointers to it now dangle.' },
      { term: 'free(NULL)', meaning: 'Allowed, and does nothing.' },
      { term: 'Cleanup path', meaning: 'The code that frees what was already allocated when a later step fails.' },
    ],
    lab: { id: 'm5-heap', props: { scenario: 'basics' }, caption: 'A heap allocator MODEL: run "malloc, free and reuse" one step at a time. Watch free(p1) turn p1\'s block back into free space, and the next malloc reuse it.' },
    program: { code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *a = malloc(3 * sizeof *a);
    if (a == NULL) return 1;
    int *b = malloc(3 * sizeof *b);
    if (b == NULL) { free(a); return 1; }   // free what you already own
    for (int i = 0; i < 3; i++) { a[i] = i; b[i] = i * i; }
    printf("a[2] = %d, b[2] = %d\\n", a[2], b[2]);
    free(a);                // each block is freed exactly once
    a = NULL;               // forget the old address
    free(b);
    b = NULL;
    free(a);                // free(NULL) does nothing
    printf("both blocks freed\\n");
    return 0;
}
`, note: 'Step the free lines and watch each block in the heap view become freed, while a and b keep their old addresses until they are set to NULL. The last free(a) passes NULL, and the simulator notes that it does nothing.' },
    internals: [
      '**Read the header.** glibc keeps a small header just before each block. On x86-64 the block\'s size sits in the 8 bytes right before p, and free(p) reads it there. That is why p must be exactly the address malloc returned: with any other address, free reads unrelated bytes as a size.',
      '**Check.** glibc checks some of this. A pointer that is not a valid block start (for example misaligned) makes it abort with "free(): invalid pointer". It cannot catch every case.',
      '**Recycle.** free does not give memory back to the kernel each time. glibc puts the block on one of its free lists, so the next malloc of a similar size can reuse it quickly. Only large blocks from mmap, or free space at the top of the heap, go back to the system.',
    ],
    experiments: [
      'Example 1: `int *p = malloc(sizeof *p); *p = 5; free(p); p = NULL;` is the full pattern: allocate, check (omitted here), use, free once, forget the address.',
      'Example 2: `free(NULL);` does nothing; the C standard says so. That makes `free(a); a = NULL; ... free(a);` safe: the second call receives NULL.',
      'Example 3: `char *s = malloc(8); ... free(s + 1);` is undefined, because s + 1 is not an address malloc returned. glibc aborts with "free(): invalid pointer". gcc 13 even warns at compile time ("free called on pointer with nonzero offset").',
    ],
    debug: {
      brief: 'The program prints "10 20 30" and then a real run aborts with "free(): invalid pointer". The simulator stops at the same line.',
      code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *v = malloc(4 * sizeof *v);
    if (v == NULL) return 1;
    for (int i = 0; i < 4; i++) v[i] = i * 10;
    v++;                              /* skip the first element */
    printf("%d %d %d\\n", v[0], v[1], v[2]);
    free(v);
    return 0;
}
`,
      hint: 'After v++, does v still hold the address malloc returned?',
      rootCause: 'v++ moved v 4 bytes into the block, so free(v) receives an address malloc never returned: undefined behaviour. glibc looks for a block header before that address, finds none that makes sense and aborts with SIGABRT. gcc -Wall warns: "\'free\' called on pointer \'v\' with nonzero offset 4" (-Wfree-nonheap-object).',
      fix: 'Keep the original pointer for free, and walk with a second one: int *rest = v + 1; printf(..., rest[0], rest[1], rest[2]); free(v);',
    },
    quiz: [
      { q: 'free(NULL) …', options: ['does nothing', 'crashes', 'is undefined behaviour', 'frees every block'], answer: 0, explain: 'The standard defines free(NULL) as a no-op.' },
      { q: 'After free(p);, what does p hold?', options: ['The same address as before, now dangling', 'NULL', '0 bytes', 'The address of the next free block'], answer: 0, explain: 'free cannot change the caller\'s variable; set p = NULL yourself.' },
      { q: 'Which call is correct for a block from int *v = malloc(16);?', options: ['free(v);', 'free(v + 1);', 'free(&v);', 'free(*v);'], answer: 0, explain: 'free needs exactly the address malloc returned.' },
      { q: 'a was allocated, then b = malloc(...) returns NULL. What should the code do before returning?', options: ['free(a)', 'free(b)', 'Nothing: the OS frees a immediately', 'Call malloc for b again until it works'], answer: 0, explain: 'a is already owned; returning without freeing it leaks it. free(b) would only free NULL.' },
    ],
    practical: { task: 'Run the program. What does the first line print?', accept: ['a[2] = 2, b[2] = 4', 'a[2]=2, b[2]=4', 'a[2] = 2,b[2] = 4'], hint: 'a[i] = i and b[i] = i × i.', explain: 'a[2] = 2 and b[2] = 2 × 2 = 4.' },
  }),

  L({
    id: 'm5-malloc.3', title: 'Zero bytes with calloc',
    summary: 'calloc(count, size) reserves count × size bytes, all set to zero, and checks the multiplication for overflow.',
    prerequisites: ['m5-malloc.2'],
    intro: [
      '**calloc** is malloc with a clean slate. `calloc(count, size)` reserves room for count elements of size bytes each, and the block comes back **zero-filled: every byte is 0**. In an array of ints every element starts at 0, so counters and totals can be incremented straight away.',
      'calloc also guards against **multiplication overflow**. `malloc(count * size)` does not: if the product wraps around, malloc quietly returns a block that is too small. calloc checks count × size and returns NULL instead.',
      'Like malloc, calloc returns NULL on failure, and its block is released with free. Use malloc when you will write every element anyway. Use calloc when you need zeros.',
    ],
    terms: [
      { term: 'calloc', meaning: 'Reserve count × size bytes, all zero, with an overflow check. Returns NULL on failure.' },
      { term: 'Zero-filled', meaning: 'Every byte set to 0: ints are 0, and on x86-64 doubles are 0.0 and pointers are NULL.' },
      { term: 'Multiplication overflow', meaning: 'count × size is too large for size_t, so it wraps to a small number.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    size_t n = 5;
    int *counts = calloc(n, sizeof *counts);   // n ints, every byte 0
    if (counts == NULL) return 1;
    int votes[] = {1, 3, 1, 4, 1, 0};
    for (int i = 0; i < 6; i++)
        counts[votes[i]]++;                    // safe: each count starts at 0
    for (size_t i = 0; i < n; i++)
        printf("option %zu: %d\\n", i, counts[i]);
    free(counts);
    return 0;
}
`, note: 'Step the calloc line: the five new cells show 0, not unknown. counts[votes[i]]++ reads a count and adds 1, which is safe only because calloc put a 0 there first. Option 2 got no votes and still prints 0.' },
    internals: [
      '**Big block.** For big requests glibc gets fresh pages from the kernel with mmap. The kernel always hands out zeroed pages, so calloc can skip clearing them.',
      '**Small block.** For small blocks reused from glibc\'s free lists, calloc clears the bytes itself.',
      '**Why malloc sometimes shows zeros.** Fresh heap memory from the kernel is zero too, so a malloc block sometimes happens to contain zeros on a real run. That is luck, not a promise: a reused block holds whatever the previous owner left.',
      '**What zero means.** Details (optional): all-bits-zero means 0 for integers. For double and pointers it means 0.0 and NULL on x86-64 Linux, but the C standard does not promise that on every platform.',
    ],
    experiments: [
      'Example 1: `int *z = calloc(4, sizeof *z);` then `printf("%d %d %d %d\\n", z[0], z[1], z[2], z[3]);` prints `0 0 0 0`. calloc has written every byte.',
      'Example 2: `double *t = calloc(3, sizeof *t);` gives three doubles of 0.0 on x86-64 Linux, so `t[i] += x;` can add to a running total at once.',
      'Example 3: `calloc(SIZE_MAX, 2)` returns NULL, because SIZE_MAX × 2 does not fit in size_t. `malloc(SIZE_MAX * 2)` asks for SIZE_MAX − 1 bytes instead (the product wraps) and also fails. A smaller wrap could give a block that is too small, with no error at all.',
    ],
    debug: {
      brief: 'Someone replaced calloc with malloc. On a real run the counts happened to look right; the simulator prints garbage and warns. What is wrong?',
      code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    size_t n = 5;
    int *counts = malloc(n * sizeof *counts);
    if (counts == NULL) return 1;
    int votes[] = {1, 3, 1, 4, 1, 0};
    for (int i = 0; i < 6; i++)
        counts[votes[i]]++;
    for (size_t i = 0; i < n; i++)
        printf("option %zu: %d\\n", i, counts[i]);
    free(counts);
    return 0;
}
`,
      hint: 'What value does counts[1] have before the first ++?',
      rootCause: 'malloc does not clear the block, so counts[votes[i]]++ adds 1 to an indeterminate value, and option 2 is printed without ever being written. On a real run the block came from fresh, zeroed kernel pages, so the output looked correct by luck; in a longer program that reuses freed memory it would not be.',
      fix: 'int *counts = calloc(n, sizeof *counts); (or keep malloc and set every element to 0 in a loop first).',
    },
    quiz: [
      { q: 'What does calloc guarantee that malloc does not?', options: ['Zeroed memory and a checked count × size', 'A faster allocation', 'Memory on the stack', 'Alignment to 64 bytes'], answer: 0, explain: 'malloc memory is indeterminate, and malloc(count * size) cannot see an overflowed product.' },
      { q: 'What does this print?', code: `int *z = calloc(3, sizeof *z);\nif (z == NULL) return 1;\nz[1] += 7;\nprintf("%d %d %d\\n", z[0], z[1], z[2]);\nfree(z);`, options: ['0 7 0', '7 7 7', '0 0 0', 'undefined'], answer: 0, explain: 'Every element starts at 0; only z[1] gets 7 added.' },
      { q: 'calloc(4, sizeof(int)) on x86-64 Linux with gcc reserves how many bytes?', options: ['16', '4', '8', '32'], answer: 0, explain: '4 elements × 4 bytes = 16 bytes, all zero.' },
      { q: 'Which call releases a block that calloc returned?', options: ['free', 'cfree', 'release', 'nothing: calloc blocks free themselves'], answer: 0, explain: 'Blocks from malloc, calloc and realloc are all released with free.' },
    ],
    practical: { task: 'Add a 3 to the end of votes (and change the loop to i < 7). What does the line for option 3 print?', accept: ['option 3: 2', 'option 3:2', '2'], hint: 'Option 3 already had one vote.', explain: 'counts[3] starts at 0 and is incremented twice: option 3: 2.' },
  }),

  L({
    id: 'm5-malloc.4', title: 'Resize with realloc',
    summary: 'realloc changes a block\'s size and may move it. Store its result in a temporary and replace the old pointer only on success.',
    prerequisites: ['m5-malloc.3'],
    intro: [
      '**realloc** resizes a block. `realloc(p, newsize)` keeps the old contents, up to the smaller of the two sizes. When it grows the block, the new bytes are uninitialized: write them before you read them.',
      'realloc may grow the block in place. Or it may allocate a new block, copy the contents and free the old one. So the block may **move**: **after a successful realloc, use only the pointer it returned.** Every old pointer into the block may dangle.',
      'If realloc fails, it returns NULL and leaves the old block untouched. So never write `p = realloc(p, n);`. On failure that overwrites your only pointer with NULL, and the old block leaks. Store the result in a **temporary pointer**, check it, and only then replace p.',
    ],
    terms: [
      { term: 'realloc', meaning: 'Resize a block, possibly moving it; returns the (possibly new) address, or NULL with the old block unchanged.' },
      { term: 'Move', meaning: 'realloc copied the contents to a new block and freed the old one.' },
      { term: 'Temporary pointer', meaning: 'A second variable (tmp) that receives realloc\'s result until it is known to be non-NULL.' },
    ],
    lab: { id: 'm5-heap', props: { scenario: 'realloc' }, caption: 'A heap allocator MODEL: run "realloc in place vs move". The first realloc grows p1 in place because the space after it is free; after another malloc takes that space, the second realloc must allocate, copy and free.' },
    program: { code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    size_t n = 3;
    int *v = malloc(n * sizeof *v);
    if (v == NULL) return 1;
    for (size_t i = 0; i < n; i++) v[i] = (int)(i * 10);

    int *tmp = realloc(v, 6 * sizeof *v);   // ask for room for 6 ints
    if (tmp == NULL) { free(v); return 1; } // on failure v is still valid
    v = tmp;                                // success: only now replace v
    for (size_t i = n; i < 6; i++) v[i] = (int)(i * 10);  // the new part
    n = 6;

    printf("v:");
    for (size_t i = 0; i < n; i++) printf(" %d", v[i]);
    printf("\\n");
    free(v);
    return 0;
}
`, note: 'Step the realloc line. The simulator always moves the block: it copies the first 12 bytes (0, 10, 20) to a new 24-byte block and frees the old one. The three new elements are unknown until the loop writes them. Real glibc may grow the block in place instead; the code is correct either way.' },
    internals: [
      '**In place or move.** glibc grows a block in place when the memory right after it is free, or is the top of the heap. Otherwise it allocates, copies and frees. Which one happens depends on what else is allocated, so code must never assume either.',
      '**Copy cost.** Growing one element at a time costs a copy each time the block moves. Growable arrays usually double their capacity instead, so the total copying stays proportional to the final size.',
      '**Edge cases.** Details (optional): realloc(NULL, n) behaves like malloc(n). realloc(p, 0) is a trap: C17 leaves its result implementation-defined and C23 makes it undefined. To release a block, call free.',
    ],
    experiments: [
      'Example 1: `int *tmp = realloc(v, 8 * sizeof *v); if (tmp == NULL) { free(v); return 1; } v = tmp;` is the safe pattern. If realloc fails, v still points to the old, valid block, which can be freed.',
      'Example 2: `v = realloc(v, 8 * sizeof *v);` works when realloc succeeds. On failure it stores NULL in v. The old block is still allocated and nothing points to it any more: a leak.',
      'Example 3: shrinking with `realloc(v, 2 * sizeof *v)` keeps v[0] and v[1] and gives up the rest. After it, v[2] is outside the block.',
    ],
    debug: {
      brief: 'first points at v[0]. After a successful realloc the program prints first = 7, but the simulator warns, and AddressSanitizer reports heap-use-after-free. Why?',
      code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *v = malloc(2 * sizeof *v);
    if (v == NULL) return 1;
    v[0] = 7;
    v[1] = 8;
    int *first = &v[0];                    /* remember the first element */
    int *tmp = realloc(v, 1000 * sizeof *v);
    if (tmp == NULL) { free(v); return 1; }
    v = tmp;
    printf("first = %d\\n", *first);
    free(v);
    return 0;
}
`,
      hint: 'Did the block stay where first points?',
      rootCause: 'realloc may move the block. If it did, the old block was freed and first dangles, so *first is a use-after-free: undefined behaviour, even when it happens to print 7 because the old bytes were not yet reused. gcc 13 -Wall warns "pointer \'first\' may be used after \'realloc\'".',
      fix: 'After realloc, recompute every pointer into the block from the new one: first = &v[0]; (or keep an index instead of a pointer).',
    },
    quiz: [
      { q: 'p = realloc(p, bigger); returns NULL. What happened to the old block?', options: ['It is still allocated, but its only pointer was overwritten: a leak', 'It was freed', 'It was moved', 'Its contents were cleared'], answer: 0, explain: 'realloc leaves the old block untouched on failure; use a temporary variable.' },
      { q: 'After int *tmp = realloc(v, n); succeeds, which pointer must the code use?', options: ['tmp (stored back into v)', 'the old value of v', 'either one: they are always equal', 'neither: realloc returns a copy for reading only'], answer: 0, explain: 'The block may have moved; only the returned address is valid.' },
      { q: 'v holds {1, 2, 3} in 3 ints. After a successful realloc to 5 ints, what is v[4]?', options: ['Indeterminate until it is written', '0', '3', '1'], answer: 0, explain: 'The old 3 elements are copied; the 2 new ones are uninitialized, like malloc memory.' },
      { q: 'What does the program print?', code: `int *v = malloc(2 * sizeof *v);\nif (v == NULL) return 1;\nv[0] = 4; v[1] = 5;\nint *tmp = realloc(v, 3 * sizeof *v);\nif (tmp == NULL) { free(v); return 1; }\nv = tmp;\nv[2] = 6;\nprintf("%d %d %d\\n", v[0], v[1], v[2]);\nfree(v);`, options: ['4 5 6', '0 0 6', '6 5 4', 'undefined'], answer: 0, explain: 'realloc keeps the first 2 elements; v[2] is written before it is read.' },
    ],
    practical: { task: 'Run the program. What is the last number on the "v:" line?', accept: ['50'], hint: 'After realloc, v has 6 elements, each i × 10.', explain: 'v[5] = 5 × 10 = 50, written after the block was grown.' },
  }),
];
