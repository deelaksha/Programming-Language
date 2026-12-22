import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 5, status: 'ready' });

// m5-allocator split into 2 one-idea lessons. Both programs are MODEL allocators over a static array:
// byte offsets stand in for addresses, so every run prints the same thing. Block sizes follow glibc's rule.
export const parts: Lesson[] = [
  L({
    id: 'm5-allocator.1', title: 'Allocator blocks',
    summary: 'malloc hands out blocks with a size header stored just before the pointer, and rounds every request up to the block granularity.',
    prerequisites: ['m5-heapbugs', 'm5-align'],
    intro: [
      'An **allocator** manages one large region of memory, the heap, and cuts it into blocks. glibc calls each one a chunk, so this course says **chunk / block**. Each carries a little metadata: a **header** right before the address malloc returns, holding the block\'s size (and, in real allocators, a few flag bits). The bytes after the header, the ones you may use, are the **payload**.',
      'The header is why `free(p)` needs no size argument: **free reads the size from the header just before p**. In glibc on x86-64 that size field is the 8 bytes at p − 8.',
      'Requests are rounded up. glibc on x86-64 makes every chunk a multiple of 16 bytes and at least 32: chunk = n + 8, rounded up to a multiple of 16, with 32 as the minimum. malloc(1) and malloc(24) both use a 32-byte chunk; malloc(25) uses 48. The bytes lost to rounding inside a block are **internal fragmentation**.',
    ],
    terms: [
      { term: 'Allocator', meaning: 'The code behind malloc and free that manages the heap.' },
      { term: 'Chunk / block', meaning: 'A unit of heap memory managed by the allocator, including its header.' },
      { term: 'Header (metadata)', meaning: 'Bookkeeping stored next to a block: its size and flags.' },
      { term: 'Payload', meaning: 'The part of a block the program may use: it starts at the pointer malloc returns.' },
      { term: 'Internal fragmentation', meaning: 'Unused bytes inside allocated blocks, caused by rounding and minimum sizes.' },
    ],
    program: { code: `#include <stdio.h>

// A MODEL heap: 32 words of 8 bytes. Byte offsets stand in for addresses.
static unsigned long heap[32];
static unsigned long top = 0;               // word where the next block starts

unsigned long model_malloc(unsigned long n) {
    unsigned long c = (n + 8 + 15) / 16 * 16; // glibc's rule: n + 8, rounded up to 16...
    if (c < 32) c = 32;                       // ...and never less than 32
    heap[top] = c;                            // header: the block's size
    unsigned long payload = (top + 1) * 8;    // the caller gets the bytes after it
    top += c / 8;
    return payload;
}

int main(void) {
    unsigned long req[] = {1, 24, 25, 100};
    for (int i = 0; i < 4; i++) {
        unsigned long p = model_malloc(req[i]);
        printf("malloc(%3lu) -> offset %3lu, header at %3lu holds %3lu\\n",
               req[i], p, p - 8, heap[p / 8 - 1]);
    }
    return 0;
}
`, note: 'A MODEL, not glibc itself: the heap is a static array and byte offsets stand in for addresses, so the output is the same on every run. model_malloc writes the chunk size into a header word, then returns the offset just after it, as malloc does. Watch the distance between consecutive offsets: it is the chunk size of the earlier block (32, 32, 48), never the size requested. The header 8 bytes before each offset is what free would read.' },
    internals: [
      '**Round.** The model\'s sizes are glibc\'s. Measured on glibc 2.36 and 2.39 on x86-64: malloc(1) and malloc(24) use 32-byte chunks with 24 usable bytes; malloc(25) and malloc(40) use 48 (40 usable); malloc(100) uses 112 (104 usable); malloc(1000) uses 1008 (1000 usable). The usable size is the chunk minus the 8-byte size field.',
      '**Flag.** Details (optional): in glibc the low 3 bits of the size field are flags, possible because sizes are multiples of 16: 1 = PREV_INUSE (the chunk before is in use), 2 = IS_MMAPPED (the block got its own mmap because it is above the mmap threshold, 128 KiB by default), 4 = NON_MAIN_ARENA. A chunk formally starts 8 bytes before the size field, at a prev_size field that belongs to the previous chunk while that chunk is in use, which is why usable = chunk − 8 and not chunk − 16.',
      '**Overwrite.** The metadata lives inline, next to user data, so writing past the end of a block overwrites the next block\'s header. That is how a heap overflow damages the allocator itself, and why glibc checks headers for plausibility before using them.',
    ],
    experiments: [
      'Example 1: malloc(40). 40 + 8 = 48, already a multiple of 16, so the chunk is 48 bytes and all 40 requested bytes are usable.',
      'Example 2: malloc(0). 0 + 8 = 8, rounded up to 16, then raised to the 32-byte minimum: a 32-byte chunk with 24 usable bytes. glibc returns a real, unique pointer here; free it like any other.',
      'Example 3: in the program, model_malloc(1) returns offset 8 and the next block starts 32 bytes later, at offset 40. The 23 bytes between the one byte asked for and the next header are internal fragmentation.',
      'Change the requests to {0, 40, 56, 9}. Predict the four headers before running (they total 176 bytes, so they fit in the 256-byte model heap).',
    ],
    debug: {
      brief: 'The trimming loop works and prints "[vlan 100]", then the program aborts with "free(): invalid pointer".',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char *line = malloc(32);
    if (line == NULL) return 1;
    strcpy(line, "   vlan 100");
    while (*line == ' ')
        line++;                              /* skip leading spaces */
    printf("[%s]\\n", line);
    free(line);
    return 0;
}
`,
      hint: 'Which address does free receive? Is it one that malloc returned?',
      rootCause: 'line++ moved the pointer 3 bytes into the block, and free(line) passes that address. free reads the "size field" 8 bytes before it, which is really part of the block (here, string data), and glibc\'s sanity checks fail: "free(): invalid pointer" and SIGABRT. In C17, freeing a pointer that malloc did not return is undefined behaviour.',
      fix: 'Keep the original pointer for free: char *buf = malloc(32); char *line = buf; … line++ … free(buf);',
    },
    quiz: [
      { q: 'With glibc on x86-64, what chunk size does malloc(40) use?', options: ['48', '40', '32', '64'], answer: 0, explain: '40 + 8 = 48, already a multiple of 16.' },
      { q: 'How does free(p) know the block\'s size?', options: ['It reads the header stored just before p', 'It scans the block for a terminator', 'The compiler passes the size as a hidden argument', 'It asks the kernel'], answer: 0, explain: 'The size field lives in the header, at p − 8 in glibc.' },
      { q: 'With glibc on x86-64, how many usable bytes does malloc(100) give?', options: ['104', '100', '112', '128'], answer: 0, explain: '100 + 8 = 108, rounded up to 112 for the chunk; usable = 112 − 8 = 104.' },
      { q: 'malloc(1) uses a 32-byte chunk. The 23 bytes beyond the requested one are an example of…', options: ['internal fragmentation', 'external fragmentation', 'a memory leak', 'a buffer overflow'], answer: 0, explain: 'Bytes wasted inside an allocated block by rounding and the minimum size are internal fragmentation.' },
    ],
    practical: { task: 'In the program, change the last request from 100 to 40 and run. What size does the last header hold?', accept: ['48', '48 bytes'], hint: '40 + 8, rounded up to a multiple of 16.', explain: '40 + 8 = 48 is already a multiple of 16, so the header holds 48.' },
  }),

  L({
    id: 'm5-allocator.2', title: 'Free list',
    summary: 'free puts a block on a free list linked through the free blocks themselves, and malloc searches that list before carving new space.',
    prerequisites: ['m5-allocator.1'],
    intro: [
      'A freed block goes on a **free list / bin**: a linked list of free blocks kept for reuse. The link costs no extra memory, because it is stored in the freed block\'s own payload, which nobody uses any more.',
      'malloc searches the list for a block that is big enough. **First fit** takes the first one found; best fit takes the smallest that fits; real allocators keep one list per **size class** (a range of sizes), so the search is short. If the block found is much bigger than needed, **splitting** cuts it: the front part is returned and the rest stays free.',
      'Freed blocks can end up scattered. If 64 bytes are free in two separate 32-byte pieces, a request for 48 fails although enough bytes are free in total: **external fragmentation**. **Coalescing**, merging free blocks that sit next to each other in memory, turns small pieces back into large ones.',
    ],
    terms: [
      { term: 'Free list / bin', meaning: 'A linked list of free blocks, often one per size class.' },
      { term: 'First fit', meaning: 'Take the first free block on the list that is large enough.' },
      { term: 'Size class', meaning: 'A range of request sizes served from the same list.' },
      { term: 'Splitting', meaning: 'Cutting a large free block into the requested block and a smaller free remainder.' },
      { term: 'Coalescing', meaning: 'Merging adjacent free blocks into one.' },
      { term: 'External fragmentation', meaning: 'Free memory scattered in pieces too small for a request.' },
    ],
    lab: { id: 'm5-heap', props: { scenario: 'frag' }, caption: 'A first-fit free-list allocator MODEL. Run "fragmentation without coalescing": after three frees, 176 usable bytes are free in four pieces, yet malloc(100) fails. Then pick "the same, with coalescing" and watch neighbours merge into one block that fits.' },
    program: { code: `#include <stdio.h>

// A MODEL heap: 32 words of 8 bytes. Byte offsets stand in for addresses; 0 means NULL.
static unsigned long heap[32];
static unsigned long free_head = 0;           // payload offset of the first free block

void model_free(unsigned long p) {
    heap[p / 8] = free_head;                  // the link is stored in the freed payload
    free_head = p;                            // the block becomes the head of the list
}

unsigned long first_fit(unsigned long need) {
    unsigned long *link = &free_head;
    for (unsigned long p = *link; p != 0; link = &heap[p / 8], p = *link)
        if (heap[p / 8 - 1] >= need) {        // the header just before p holds the size
            *link = heap[p / 8];              // unlink the block and hand it out
            return p;
        }
    return 0;                                 // no free block is big enough
}

int main(void) {
    heap[0] = 32; heap[4] = 48; heap[10] = 32; // three blocks: payloads at 8, 40, 88
    model_free(8);
    model_free(88);                            // list: 88 -> 8
    printf("need 48: got %lu\\n", first_fit(48));
    model_free(40);                            // list: 40 -> 88 -> 8
    printf("need 48: got %lu\\n", first_fit(48));
    printf("need 32: got %lu\\n", first_fit(32));
    return 0;
}
`, note: 'A MODEL over a static array: offsets stand in for addresses and 0 plays NULL. Three blocks of 32, 48 and 32 bytes sit side by side. model_free stores the old list head in the freed payload, so the newest free block is first on the list. Watch the first request: 64 bytes are free, in two 32-byte blocks, so a 48-byte request gets 0. After block 40 is freed, the same request succeeds, and the 32-byte request takes 88, the first block on the list that fits.' },
    internals: [
      '**Cache.** glibc keeps several kinds of list. Since glibc 2.26, small freed chunks (up to 1032 bytes) go first to a per-thread **tcache**: 64 singly linked lists, one per size class, at most 7 entries each by default, with no locking and no coalescing.',
      '**Sort.** A chunk that does not fit in the tcache goes to a fastbin (small, not coalesced at once) or the unsorted bin, and is sorted into small and large bins later. Space never used before is carved from the **top chunk** at the end of the heap.',
      '**Merge.** Coalescing needs to know whether the neighbours are free. glibc reads the PREV_INUSE bit in a chunk\'s size field, and the prev_size field just before it, to find and merge the previous chunk; it finds the next chunk through the current chunk\'s size. Chunks in the tcache and fastbins stay marked in use, so they are not merged until they move to the other bins.',
      '**Corrupt.** The links live inside freed payloads. A write through a dangling pointer (use after free) overwrites a free-list link, and a double free puts the same block on the list twice. Both corrupt the allocator\'s own data, which is why these bugs are so dangerous.',
    ],
    experiments: [
      'Example 1: free three 40-byte blocks in the order A, C, B, with a free list that pushes at the head. The list is now B → C → A: the most recently freed block is reused first (last in, first out), like glibc\'s tcache.',
      'Example 2: a 112-byte free block and a request whose chunk is 48. First fit takes the block and splits it: the front 48 bytes are returned, and a 64-byte free block stays on the list.',
      'Example 3: two free 32-byte blocks that sit next to each other in memory. Coalescing merges them into one 64-byte block, which can now satisfy a 48-byte chunk that neither piece could.',
      'In the program, free 40 before the first request instead of after it. Predict all three results before running.',
    ],
    debug: {
      brief: 'Two allocations from the model free list return the same offset, so two parts of the program would share one block. The model has no bug. Where is the mistake?',
      code: `#include <stdio.h>

static unsigned long heap[32];
static unsigned long free_head = 0;

void model_free(unsigned long p) {
    heap[p / 8] = free_head;
    free_head = p;
}

unsigned long first_fit(unsigned long need) {
    unsigned long *link = &free_head;
    for (unsigned long p = *link; p != 0; link = &heap[p / 8], p = *link)
        if (heap[p / 8 - 1] >= need) {
            *link = heap[p / 8];
            return p;
        }
    return 0;
}

int main(void) {
    heap[0] = 32; heap[4] = 32;     // two 32-byte blocks: payloads at 8 and 40
    model_free(8);
    model_free(8);                  // BUG?
    unsigned long a = first_fit(32);
    unsigned long b = first_fit(32);
    printf("a = %lu, b = %lu\\n", a, b);
    return 0;
}
`,
      hint: 'Draw the free list after each model_free call. What does block 8\'s link point to after the second call?',
      rootCause: 'Block 8 is freed twice. The second model_free stores the head (8 itself) in block 8\'s link, so the list is 8 → 8 → 8 …: a cycle. Each first_fit unlinks 8 and leaves 8 at the head, so every request gets the same block. In C17, freeing the same pointer twice is undefined behaviour; glibc 2.29 and later detect this simple case in the tcache and abort with "free(): double free detected in tcache 2", but other orders can slip through and corrupt the heap.',
      fix: 'Free each block once. After free(p), set p = NULL, so a second free(p) is free(NULL), which does nothing.',
    },
    quiz: [
      { q: 'Where does a simple free list store the link to the next free block?', options: ['Inside the free block\'s own payload', 'In a separate array managed by the kernel', 'In the program\'s stack frame', 'In the header of the block that was allocated last'], answer: 0, explain: 'A free block\'s payload is unused, so the link costs no extra memory there.' },
      { q: '200 bytes are free, in five separate 40-byte blocks that are not next to each other. malloc(100) fails. This is…', options: ['external fragmentation', 'internal fragmentation', 'a leak', 'a double free'], answer: 0, explain: 'Enough memory in total, none of it contiguous.' },
      { q: 'Which allocator step reduces external fragmentation?', options: ['Coalescing adjacent free blocks', 'Splitting large blocks', 'Rounding sizes up', 'Pushing freed blocks on the front of the list'], answer: 0, explain: 'Merging restores large contiguous free blocks.' },
      { q: 'In the program, the list is 40 → 88 → 8 and first_fit(32) is called. Which offset does it return?', options: ['40', '88', '8', '0'], answer: 0, explain: 'First fit takes the first block that is big enough. Block 40 holds 48 bytes, which is at least 32, so it is returned (unsplit, in this model).' },
    ],
    practical: { task: 'In the program, change the first request from first_fit(48) to first_fit(32) and run. What offset does that first line print?', accept: ['88'], hint: 'The list is 88 → 8 at that point. Is block 88 big enough?', explain: 'Block 88 is first on the list and holds 32 bytes, so first fit returns it.' },
  }),
];
