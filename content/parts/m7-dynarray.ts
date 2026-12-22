import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-dynarray split into three one-idea lessons: size vs capacity, growing with realloc, and why doubling
// makes push amortized O(1). Every heap block is checked and freed; copy counts are computed, never timed.
export const parts: Lesson[] = [
  L({
    id: 'm7-dynarray.1', title: 'Capacity',
    summary: 'A dynamic array is a heap block plus two counts: size, the elements in use, and capacity, the elements that fit.',
    prerequisites: ['m7-complexity', 'm3-struct'],
    intro: [
      'A plain C array has a fixed length, chosen when it is created. Real programs often cannot know how many items will arrive: lines read from a file, routes learned from neighbours, packets in a capture. A **dynamic array** (C++ calls it `std::vector`) keeps its elements in a block on the **heap**, and can swap that block for a bigger one when it fills up.',
      'It is a small struct with three fields: a pointer to the heap block, the **size** (elements in use) and the **capacity** (elements the block can hold). Both counts have type **size_t**, the unsigned type C uses for sizes. Elements 0 to size − 1 hold data. Slots size to capacity − 1 are reserved but unused.',
      'Appending one value is a **push**: `data[size++] = value`, one write, O(1). The rule is **push only while size < capacity**. When size == capacity the block is full, and writing data[size] would go past its end. This lesson refuses the push in that case; the next one grows the block.',
    ],
    terms: [
      { term: 'Dynamic array', meaning: 'An array kept in a heap block that is replaced by a bigger one when it fills up.' },
      { term: 'Heap', meaning: 'Memory obtained at run time with malloc and released with free. It lives until freed, not until a function returns.' },
      { term: 'Size', meaning: 'The number of elements currently stored.' },
      { term: 'Capacity', meaning: 'The number of elements the current block can hold.' },
      { term: 'Push', meaning: 'Append one value after the last element in use.' },
      { term: 'size_t', meaning: 'The unsigned type for sizes and counts (64 bits on x86-64). Printed with %zu.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>

struct vec {
    int    *data;   // heap block with room for cap ints
    size_t  size;   // how many elements are in use
    size_t  cap;    // how many elements fit in the block
};

// Append if there is room: O(1). Returns -1 when the block is full.
int vec_push(struct vec *v, int value) {
    if (v->size == v->cap) return -1;
    v->data[v->size++] = value;
    return 0;
}

int main(void) {
    struct vec v = { malloc(4 * sizeof(int)), 0, 4 };
    if (v.data == NULL) return 1;
    for (int i = 1; i <= 5; i++) {
        int r = vec_push(&v, i * 10);
        printf("push %d: %s, size=%zu cap=%zu\\n", i * 10, r == 0 ? "ok" : "full", v.size, v.cap);
    }
    free(v.data);
    return 0;
}
`, note: 'The block has room for 4 ints. Watch v.size climb 1, 2, 3, 4 while v.cap stays 4; the fifth push finds size == cap and is refused. Only the first size slots of the block are ever read. One free releases the whole block.' },
    internals: [
      '**Layout.** The struct (data, size, cap) is small and can live on the stack; only the elements live on the heap. Passing `&v` lets vec_push change the caller\'s size.',
      '**Store.** `v->data[v->size++] = value` stores into the slot at index size, then adds one to size. The elements are contiguous, so data[i] is at data + i × sizeof(int): indexing stays O(1), as for any array.',
      '**Guard.** The check `size == cap` keeps every write inside the block. Without it the fifth push would write 4 bytes past the end of a 16-byte block: a heap buffer overflow, which is undefined behaviour.',
    ],
    experiments: [
      'Example 1: with cap = 4, pushes of 10, 20 and 30 leave size = 3 and cap = 4. Slot 3 is reserved but unused: reading it would read an indeterminate value.',
      'Example 2: a fourth push fills the block: size = cap = 4. The next push finds size == cap and returns -1 without writing anything.',
      'Example 3: `struct vec v = { malloc(8 * sizeof(int)), 0, 8 };` gives capacity 8. All five pushes in the program print ok, and the last line shows size=5 cap=8.',
    ],
    debug: {
      brief: 'The fifth push should be refused, but it prints `ok`, and the simulator warns about a write outside every live object. Step the fifth call of vec_push.',
      code: `#include <stdio.h>
#include <stdlib.h>

struct vec { int *data; size_t size; size_t cap; };

int vec_push(struct vec *v, int value) {
    if (v->size > v->cap) return -1;
    v->data[v->size++] = value;
    return 0;
}

int main(void) {
    struct vec v = { malloc(4 * sizeof(int)), 0, 4 };
    if (v.data == NULL) return 1;
    for (int i = 1; i <= 5; i++) {
        int r = vec_push(&v, i * 10);
        printf("push %d: %s\\n", i * 10, r == 0 ? "ok" : "full");
    }
    free(v.data);
    return 0;
}
`,
      hint: 'On the fifth call, size is 4 and cap is 4. Is 4 > 4?',
      rootCause: 'The valid indexes are 0 to cap − 1. When size == cap the block is already full, but `size > cap` is false, so the push writes data[4], one int past the end of the block. That is a heap buffer overflow: undefined behaviour. AddressSanitizer reports it as heap-buffer-overflow.',
      fix: 'Refuse the push when the block is full: `if (v->size == v->cap) return -1;` (or `>=`).',
    },
    quiz: [
      { q: 'A dynamic array has size 3 and capacity 8. How many more values can be pushed before the block is full?', options: ['5', '3', '8', '11'], answer: 0, explain: 'Capacity − size = 8 − 3 = 5 free slots.' },
      { q: 'Which slots of the block hold valid data?', options: ['Indexes 0 to size − 1', 'Indexes 0 to cap − 1', 'Indexes size to cap − 1', 'Only index size'], answer: 0, explain: 'size counts the elements in use, stored from index 0. Slots from size to cap − 1 are reserved but not written yet.' },
      { q: 'What does this print?', code: `struct vec v = { malloc(2 * sizeof(int)), 0, 2 };
if (v.data == NULL) return 1;
int a = vec_push(&v, 7);
int b = vec_push(&v, 8);
int c = vec_push(&v, 9);
printf("%d %d %d %zu\\n", a, b, c, v.size);
free(v.data);`, options: ['0 0 -1 2', '0 0 0 3', '0 -1 -1 1', '-1 -1 -1 0'], answer: 0, explain: 'The block holds 2 ints. The first two pushes succeed; the third finds size == cap and returns -1, so size stays 2.' },
      { q: 'What is the cost of a push when size < capacity?', options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'], answer: 0, explain: 'It is one store into data[size] and one increment, whatever the number of elements.' },
    ],
    practical: { task: 'Change the capacity in the program from 4 to 5 (both the malloc and the cap field) and run. What does the last line print?', accept: ['push 50: ok, size=5 cap=5', 'push 50: ok size=5 cap=5'], hint: 'Now the fifth push still fits.', explain: 'With room for 5 ints, all five pushes succeed; the last one leaves size = cap = 5.' },
  }),

  L({
    id: 'm7-dynarray.2', title: 'Resize',
    summary: 'When the block is full, grow it with realloc into a temporary pointer. Check the result, and only then update data and capacity.',
    prerequisites: ['m7-dynarray.1'],
    intro: [
      'When size == capacity, a push must first **grow** the block. **realloc** does it: `realloc(ptr, new_size)` returns a block of the new size that starts with the old contents. It may grow the block **in place**, or allocate a new block, copy the old bytes and free the old one. `realloc(NULL, n)` behaves like `malloc(n)`, so an empty array (data == NULL, capacity 0) uses the same code for its first push.',
      'How much bigger? A common **growth factor** is 2: **double** the capacity, 0 → 1 → 2 → 4 → 8 → 16. The next lesson shows why doubling, not adding one slot, keeps pushes cheap.',
      'realloc can **fail** and return NULL. Then the old block is NOT freed and still holds your data. So never write `v->data = realloc(v->data, n)`: on failure it overwrites the only pointer to the old block with NULL. That is a **memory leak**, and the data is lost. The rule: **realloc into a temporary pointer, check it, then update data and capacity**.',
    ],
    terms: [
      { term: 'realloc', meaning: 'Resize a heap block, possibly moving it. Returns the (possibly new) address, or NULL with the old block unchanged.' },
      { term: 'Grow', meaning: 'Replace the block with a bigger one that keeps the old elements.' },
      { term: 'Growth factor', meaning: 'What capacity is multiplied by when the array grows: 2 here.' },
      { term: 'Temporary pointer', meaning: 'A second variable (tmp) that holds realloc\'s result until it is known to be non-NULL.' },
      { term: 'Memory leak', meaning: 'A heap block still allocated that no pointer refers to any more, so it can never be freed.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>

struct vec { int *data; size_t size; size_t cap; };

// Append one value, growing the block when it is full. Returns -1 if memory ran out.
int vec_push(struct vec *v, int value) {
    if (v->size == v->cap) {
        size_t new_cap = v->cap ? v->cap * 2 : 1;            // 1, 2, 4, 8, 16 ...
        int *tmp = realloc(v->data, new_cap * sizeof *tmp);
        if (tmp == NULL) return -1;                          // v->data is still valid
        printf("grow: cap %zu -> %zu\\n", v->cap, new_cap);
        v->data = tmp;                                       // success: only now replace
        v->cap = new_cap;
    }
    v->data[v->size++] = value;
    return 0;
}

int main(void) {
    struct vec v = { NULL, 0, 0 };                           // empty: no block yet
    for (int i = 1; i <= 9; i++)
        if (vec_push(&v, i * 10) != 0) { printf("out of memory\\n"); break; }
    printf("size=%zu cap=%zu:", v.size, v.cap);
    for (size_t i = 0; i < v.size; i++) printf(" %d", v.data[i]);
    printf("\\n");
    free(v.data);                                            // one free for the whole array
    return 0;
}
`, note: 'Step the realloc line on the first push: data is NULL, so realloc acts like malloc. On later growths the simulator copies the old elements into a new block and frees the old one (real glibc sometimes grows in place instead). Growth happens at pushes 1, 2, 3, 5 and 9, giving capacities 1, 2, 4, 8, 16. data and cap change only after tmp was checked.' },
    internals: [
      '**Move.** When the block cannot grow in place, realloc does three things: allocate a new block, copy the old bytes (memcpy), free the old block. glibc rounds small blocks up (a 4-byte request gets a 24-byte usable chunk on x86-64), so the first few doublings often fit in the chunk already owned and come back at the same address.',
      '**Invalidate.** Any pointer into the old block is invalid after a growth that moves the data. Code that keeps `int *p = &v.data[0]` and then pushes may be left holding a dangling pointer; reading through it is a use-after-free. Keep an index instead, or recompute the pointer after the push.',
      '**Overflow check.** Details (optional): `new_cap * sizeof *tmp` can overflow for absurd capacities. Production code checks `new_cap > SIZE_MAX / sizeof *tmp` before multiplying, so a huge request fails instead of silently allocating a tiny block.',
    ],
    experiments: [
      'Example 1: the first push on `{ NULL, 0, 0 }` calls `realloc(NULL, 1 * sizeof(int))`, which is the same as malloc. The array gets its first block, with capacity 1.',
      'Example 2: the fifth push finds size = cap = 4. realloc returns a block for 8 ints whose first 4 are the old 10, 20, 30, 40. Then 50 is stored at index 4.',
      'Example 3: if realloc returned NULL, `if (tmp == NULL) return -1;` leaves v untouched. data still points to the old block with its 4 elements, and the caller can still print and free them.',
      'Change the loop to push 17 values. Predict the grow lines and the final capacity (32) before you run it.',
    ],
    debug: {
      brief: 'Code review: vec_reserve is supposed to leave the array untouched when memory runs out. Its key line is `v->data = realloc(v->data, n * sizeof *v->data); if (v->data == NULL) return -1;`. When a corrupted length asks for 2⁶⁰ ints, the program crashes with a segmentation fault at the next `v.data[0]` instead of keeping the old contents. Why?',
      hint: 'When realloc fails, what does it return, and what happens to the old block? Which variable receives the return value?',
      rootCause: '2⁶⁰ ints is far more than the address space, so realloc returns NULL. On failure realloc does NOT free the old block, but the assignment has already overwritten the only pointer to it with NULL. The old elements are leaked, and `v.data[0]` then dereferences NULL: SIGSEGV.',
      fix: 'Use a temporary: `int *tmp = realloc(v->data, n * sizeof *tmp); if (tmp == NULL) return -1; v->data = tmp; v->cap = n;`. Now a failure leaves v->data pointing at the intact old block.',
    },
    quiz: [
      { q: 'What is wrong with this line if realloc fails?', code: `buf = realloc(buf, new_size);`, options: ['Nothing: realloc frees buf and returns NULL, so there is no leak', 'buf becomes NULL, and the old block, which is still allocated, is leaked', 'The program is terminated by realloc', 'buf keeps its old value'], answer: 1, explain: 'On failure realloc returns NULL and leaves the old block allocated. Assigning straight back to buf loses the only pointer to it. Use a temporary.' },
      { q: 'What does realloc(NULL, 64) do?', options: ['Crashes', 'Returns NULL', 'Behaves like malloc(64)', 'Frees nothing and returns the same pointer'], answer: 2, explain: 'The C standard defines realloc with a null pointer to behave like malloc. The program uses this for the first push.' },
      { q: 'Capacity starts at 0, the first growth makes it 1, and each growth doubles it. What is the capacity after 9 pushes?', options: ['9', '10', '16', '18'], answer: 2, explain: 'Growths happen at pushes 1, 2, 3, 5 and 9, giving capacities 1, 2, 4, 8, 16. The program prints cap=16.' },
      { q: 'p points at v.data[0]. Then a push grows the array and realloc moves the block. What is *p?', options: ['Undefined: p points into the freed old block', 'The first element, as before', '0', 'NULL'], answer: 0, explain: 'When realloc moves the block it frees the old one, so p dangles. Reading through it is a use-after-free: undefined behaviour, even if it happens to print the old value.' },
    ],
    practical: { task: 'Change the loop to push 17 values (i <= 17) and run. How many "grow:" lines does it print?', accept: ['6'], hint: 'Growths happen when size reaches 0, 1, 2, 4, 8 and 16.', explain: 'The capacity goes 0 → 1 → 2 → 4 → 8 → 16 → 32: six growths.' },
  }),

  L({
    id: 'm7-dynarray.3', title: 'Amortized cost',
    summary: 'Doubling the capacity keeps the total copying under 2n for n pushes. So a push costs O(1) on average: amortized O(1).',
    prerequisites: ['m7-dynarray.2'],
    intro: [
      'Most pushes are one write. A push that grows the block may also copy every element already stored: O(n) for that one push. So is push cheap or expensive? Count the copies over a whole sequence of pushes and see. The count assumes every growth moves the block: the **worst-case copies**.',
      'Grow by **one slot** each time and every push copies everything so far: 0 + 1 + 2 + … + (n − 1), about n²/2 copies for n pushes. That is O(n²) in total. **Double** the capacity instead, a **geometric growth**, and growth happens only when size reaches 1, 2, 4, 8, 16 …. The copies add up to 1 + 2 + 4 + …, which is always less than 2n.',
      'Less than 2n copies over n pushes is fewer than 2 copies per push, however large n gets. This average is the **amortized cost**: **with doubling, push is amortized O(1)**. A single push can be slow, but the average over any long sequence is a constant.',
    ],
    terms: [
      { term: 'Amortized cost', meaning: 'The average cost per operation over a long sequence, even when a few single operations are expensive.' },
      { term: 'Worst-case copies', meaning: 'The copies counted as if every growth moved the block. realloc sometimes grows in place and copies nothing.' },
      { term: 'Geometric growth', meaning: 'Multiplying the capacity by a constant factor (here 2) at each growth.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>

struct vec { int *data; size_t size; size_t cap; };
static size_t copies = 0;     // elements a growth would copy if the block moved

int vec_push(struct vec *v, int value) {
    if (v->size == v->cap) {
        size_t new_cap = v->cap ? v->cap * 2 : 1;
        int *tmp = realloc(v->data, new_cap * sizeof *tmp);
        if (tmp == NULL) return -1;
        copies += v->size;    // every element already stored
        v->data = tmp;
        v->cap = new_cap;
    }
    v->data[v->size++] = value;
    return 0;
}

int main(void) {
    struct vec v = { NULL, 0, 0 };
    for (int i = 1; i <= 17; i++)
        if (vec_push(&v, i) != 0) break;
    printf("pushes=%zu cap=%zu copies=%zu (2n=%zu)\\n", v.size, v.cap, copies, 2 * v.size);
    free(v.data);
    return 0;
}
`, note: 'copies grows only on the pushes that trigger a growth: by 0, 1, 2, 4, 8 and 16. After 17 pushes it is 31, under 2n = 34. Most pushes leave it unchanged, so the average is under 2 copies per push.' },
    internals: [
      '**Count.** With n pushes the copies are at most 1 + 2 + 4 + … + n/2 + … < 2n. Add the n ordinary writes and the total work is under 3n: under 3 steps per push on average, no matter how large n gets.',
      '**Choose the factor.** Any constant growth factor above 1 gives amortized O(1); only the constant changes. Adding a constant number of slots (+1, +10, +100) does not: the copies still grow like n², just more slowly.',
      '**Shrink.** After many pops the array may use far less than its capacity. Implementations halve the capacity only when size drops to a quarter of it. Shrinking at half would let a push/pop sequence at the boundary grow and shrink on every operation, giving O(n) per operation.',
      '**Real allocator.** Details (optional): this counter is the worst case. glibc can grow a block in place, and very large blocks (128 KiB and up by default) are mmap-ed and grown with mremap, which remaps pages instead of copying bytes.',
    ],
    experiments: [
      'Example 1: 9 pushes with doubling grow at sizes 0, 1, 2, 4 and 8. Copies = 0 + 1 + 2 + 4 + 8 = 15, under 2 × 9 = 18.',
      'Example 2: 9 pushes growing by one slot copy 0 + 1 + 2 + … + 8 = 36. For 17 pushes it is 136, and the gap keeps widening: O(n²) in total.',
      'Example 3: the 17th push in the program is the expensive one. It grows 16 → 32 and copies 16 elements. The 18th to 32nd pushes copy nothing.',
      'In the program, change `v->cap * 2` to `v->cap + 1` and run. The counter reports 136 instead of 31.',
    ],
    debug: {
      brief: 'This vector is supposed to have amortized O(1) push, but the copy counter reports 36 for 9 pushes, more than 2n = 18, and it roughly quadruples when n doubles. Find the line responsible.',
      code: `#include <stdio.h>
#include <stdlib.h>

struct vec { int *data; size_t size; size_t cap; };
static size_t copies = 0;

int vec_push(struct vec *v, int value) {
    if (v->size == v->cap) {
        size_t new_cap = v->cap + 1;
        int *tmp = realloc(v->data, new_cap * sizeof *tmp);
        if (tmp == NULL) return -1;
        copies += v->size;
        v->data = tmp;
        v->cap = new_cap;
    }
    v->data[v->size++] = value;
    return 0;
}

int main(void) {
    struct vec v = { NULL, 0, 0 };
    for (int i = 1; i <= 9; i++)
        if (vec_push(&v, i) != 0) break;
    printf("pushes=%zu copies=%zu\\n", v.size, copies);
    free(v.data);
    return 0;
}
`,
      hint: 'How often does this array grow, and how many elements does each growth copy?',
      rootCause: '`new_cap = v->cap + 1` adds one slot, so every push finds the block full and grows, copying all elements so far: 0 + 1 + … + 8 = 36. The total is about n²/2, so each push is O(n) on average, not O(1).',
      fix: 'Grow geometrically: `size_t new_cap = v->cap ? v->cap * 2 : 1;`. 9 pushes then copy 15 elements.',
    },
    quiz: [
      { q: 'With doubling (0 → 1 → 2 → 4 …), how many element copies happen in the worst case during 17 pushes?', options: ['17', '31', '136', '32'], answer: 1, explain: 'Growths copy 0, 1, 2, 4, 8 and 16 elements: 31 in total, fewer than 2 × 17. The program prints copies=31.' },
      { q: 'A dynamic array grows by adding 10 slots each time it is full. What is the total cost of n pushes?', options: ['O(n)', 'O(n log n)', 'O(n²)', 'O(log n)'], answer: 2, explain: 'Growth happens every 10 pushes, and each copies everything so far: 10 + 20 + 30 + … ≈ n²/20 copies. Constant-size growth is O(n²) in total; only multiplying the capacity gives amortized O(1).' },
      { q: 'What does "push is amortized O(1)" mean?', options: ['Over any long sequence of pushes, the average cost per push is bounded by a constant', 'Every single push takes the same constant time', 'push never calls realloc', 'push is O(1) only for the first push'], answer: 0, explain: 'Individual pushes that grow the block cost O(n), but they are rare enough that the average stays constant.' },
      { q: 'Why do implementations shrink at a quarter full rather than at half full?', options: ['So a push/pop sequence at the boundary cannot grow and shrink on every operation', 'Because realloc cannot shrink by half', 'To keep capacity a power of 4', 'Shrinking at half would leak memory'], answer: 0, explain: 'With grow-when-full and shrink-at-half, a full array that is popped and pushed repeatedly would resize every time, each costing O(n). A quarter leaves room between the two thresholds.' },
    ],
    practical: { task: 'Change the program to push 33 values (i <= 33) and run. What number does it print after copies=?', accept: ['63'], hint: 'Growths happen when size reaches 0, 1, 2, 4, 8, 16 and 32.', explain: '0 + 1 + 2 + 4 + 8 + 16 + 32 = 63 copies for 33 pushes, under 2n = 66; the capacity ends at 64.' },
  }),
];
