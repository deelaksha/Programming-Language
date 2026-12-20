import { Lesson } from '../lib/lesson-types';

// Module 7, part A: complexity, arrays, linked lists, stacks, queues, deques.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

export const module7a: Lesson[] = [
  L({
    id: 'm7-complexity', title: 'Data structures and the cost of operations (Big-O)', level: 'beginner',
    summary: 'What a data structure is, how to measure its cost with Big-O, and why arrays and binary search are fast.',
    prerequisites: ['m3-arrays', 'm3-for', 'm3-functions'],
    intro: [
      'A **data structure** is a way of arranging data in memory together with the operations you can do on it: insert, remove, search, visit everything. An array, a linked list, a stack, a hash table and a tree can all hold the same ten numbers. They differ in **how fast each operation is** and **how much memory** they use. Choosing a data structure means choosing which operations you want to be cheap.',
      'To compare structures we do not time them with a stopwatch: timings change with the CPU, the compiler and the input. Instead we **count the basic steps** (comparisons, assignments, memory reads) as a function of the input size **n**. Searching an unsorted array for a missing key compares every element once: n comparisons. Comparing every element with every other element takes about n × n steps.',
      '**Big-O notation** keeps only the part of that count that dominates when n grows, and drops constant factors. 3n + 5 steps is **O(n)**; n²/2 + n is **O(n²)**. The common classes, from best to worst: **O(1)** constant (the same work for any n), **O(log n)** logarithmic (halve the problem each step), **O(n)** linear (look at each element once), **O(n log n)** (good sorting algorithms), **O(n²)** quadratic (nested loops over the data). For n = 1024 these are roughly 1, 10, 1024, 10 240 and 1 048 576 steps.',
      'The same operation can cost different amounts on different inputs. **Best case** is the luckiest input (the key is the first element), **worst case** the unluckiest (the key is missing), and **average case** the expected cost over typical inputs. Engineers usually quote the worst case, because it is a guarantee. We also measure **space**: how much extra memory an algorithm needs besides its input. Often you can trade one for the other, for example by spending memory on an index to make searches faster.',
      'The **array** is the base of most other structures. Its elements sit **contiguously** (side by side) in memory, so the address of element i is simply `base + i * sizeof(element)`. One multiply and one add find any element: indexing is O(1). Contiguous data is also **cache-friendly**: the CPU loads memory in 64-byte cache lines, so reading a[0] also brings its neighbours (up to 16 ints per line) into the cache for free.',
      'Searching shows how much the algorithm matters. **Linear search** checks a[0], a[1], a[2] … until it finds the key: O(n). If the array is **sorted**, **binary search** compares the key with the middle element and throws away the half that cannot contain it. Each comparison halves the range, so 1024 elements need at most 11 comparisons instead of 1024: O(log n).',
    ],
    terms: [
      { term: 'Data structure', meaning: 'A layout of data in memory plus the operations defined on it.' },
      { term: 'n', meaning: 'The size of the input: the number of elements the operation works on.' },
      { term: 'Big-O, O(f(n))', meaning: 'An upper bound on how the step count grows with n, ignoring constant factors and smaller terms.' },
      { term: 'Best / worst / average case', meaning: 'The cost on the luckiest input, the unluckiest input, and the expected cost on typical inputs.' },
      { term: 'Time vs space complexity', meaning: 'How the number of steps grows vs how the extra memory grows.' },
      { term: 'Contiguous', meaning: 'Stored side by side with no gaps, as array elements are.' },
      { term: 'Cache line', meaning: 'The unit the CPU copies between RAM and its caches: 64 bytes on x86-64.' },
      { term: 'Linear search', meaning: 'Check elements one by one from the start: O(n).' },
      { term: 'Binary search', meaning: 'On sorted data, compare with the middle and keep only the half that can hold the key: O(log n).' },
      { term: 'log₂ n', meaning: 'How many times n can be halved before it reaches 1. log₂ 1024 = 10.' },
    ],
    lab: { id: 'complexity', caption: 'Move the n slider (up to 1024) and compare the operation counts of O(1), O(log n), O(n), O(n log n) and O(n²) in the table and bars. Then pick a key and step the race: linear search and binary search on the same sorted array of 16 numbers, counting comparisons as they go.' },
    program: { note: 'Step into both search functions. Watch lo, mid and hi close in on the key in binary_search, and compare the two comparison counters at the end.', code: `#include <stdio.h>

#define N 16

// Linear search: look at every element from the left until the key is found.
int linear_search(int a[], int n, int key, int *comparisons) {
    for (int i = 0; i < n; i++) {
        (*comparisons)++;
        if (a[i] == key) {
            return i;
        }
    }
    return -1;                       // not found after n comparisons
}

// Binary search: the array must be sorted. Each step halves the range [lo, hi].
int binary_search(int a[], int n, int key, int *comparisons) {
    int lo = 0, hi = n - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;  // middle index, written so it cannot overflow
        (*comparisons)++;
        if (a[mid] == key) {
            return mid;
        } else if (a[mid] < key) {
            lo = mid + 1;              // key can only be in the right half
        } else {
            hi = mid - 1;              // key can only be in the left half
        }
    }
    return -1;
}

int main(void) {
    int a[N] = {3, 7, 11, 15, 19, 23, 27, 31, 35, 39, 43, 47, 51, 55, 59, 63};
    int key = 55;
    int lin = 0, bin = 0;
    int i1 = linear_search(a, N, key, &lin);
    int i2 = binary_search(a, N, key, &bin);
    printf("linear: index %d after %d comparisons\\n", i1, lin);
    printf("binary: index %d after %d comparisons\\n", i2, bin);

    // Counting the work of a nested loop: the inner line runs n * n times.
    int n = 4, ops = 0;
    for (int i = 0; i < n; i++) {
        for (int j = 0; j < n; j++) {
            ops++;
        }
    }
    printf("nested loop, n=%d: %d operations\\n", n, ops);
    // a[i] lives at base + i * sizeof(int): indexing is one calculation, O(1)
    printf("a[5] = %d, element size = %d bytes\\n", a[5], (int)sizeof a[0]);
    return 0;
}
` },
    internals: [
      'Indexing compiles to a single instruction with scaled-index addressing, for example `mov eax, DWORD PTR [rdi+rcx*4]`: the CPU computes base + i × 4 itself. That is why a[1000] costs the same as a[0].',
      'Why binary search is O(log n): after k comparisons at most n / 2ᵏ candidates remain. The search ends when fewer than one remains, so k is about log₂ n. For 16 elements this program needs at most 5 comparisons; for 1024 at most 11.',
      '`mid = lo + (hi - lo) / 2` instead of `(lo + hi) / 2`: on very large arrays lo + hi can overflow an int (signed overflow is undefined behavior, see m3-ub). The subtraction form never exceeds hi.',
      'Big-O hides constants, and constants still matter for small n. A linear scan of 16 contiguous ints touches one cache line and the CPU predicts its branches well, so for tiny arrays it can beat a cleverer structure. Big-O tells you who wins when n becomes large.',
      'Rules of thumb for reading code: a loop over n elements is O(n); two nested loops over n are O(n²); a loop that halves (or doubles) a variable each time is O(log n); sequential blocks add, and the biggest term wins: O(n) + O(n²) = O(n²).',
      'Binary search only works on **sorted** data. Sorting first costs O(n log n), so it pays off when you search the same array many times. Data structures in the rest of this module (hash tables, balanced trees, heaps) are different ways of paying some cost up front to make later operations cheap.',
    ],
    experiments: [
      'In the lab, set n to 16, then 256, then 1024. Watch how the O(n²) bar explodes while O(log n) barely moves.',
      'In the race, choose the first element of the array as the key, then the last, then a number that is not in the array. Which search wins in each case? These are the best and worst cases of linear search.',
      'In the program, change key to 3 (the first element) and run. Linear search now makes only 1 comparison: its best case.',
      'Change key to 4 (not in the array). Count how many comparisons each search makes before returning -1.',
      'Change n in the nested loop to 8 and predict ops before running (8 × 8 = 64). Then change the inner loop to start at j = i + 1 and predict again.',
    ],
    debug: {
      brief: 'This binary search finds 12, but reports -1 for 56 and for 2, which are both in the array. Step the search for 56 and watch lo and hi.',
      code: `#include <stdio.h>

int binary_search(int a[], int n, int key) {
    int lo = 0, hi = n - 1;
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        if (a[mid] == key) {
            return mid;
        } else if (a[mid] < key) {
            lo = mid + 1;
        } else {
            hi = mid - 1;
        }
    }
    return -1;
}

int main(void) {
    int a[8] = {2, 5, 8, 12, 16, 23, 38, 56};
    printf("12 -> %d\\n", binary_search(a, 8, 12));
    printf("56 -> %d\\n", binary_search(a, 8, 56));
    printf("2 -> %d\\n", binary_search(a, 8, 2));
    return 0;
}
`,
      hint: 'What happens when lo and hi become equal? Is that last candidate ever compared?',
      rootCause: 'The range [lo, hi] includes both ends, so when lo == hi exactly one candidate is still left. `while (lo < hi)` stops before checking it. For 56 the loop ends with lo = hi = 7 (the very element we want) and returns -1; for 2 it ends with lo = hi = 0.',
      fix: 'Use `while (lo <= hi)` when hi starts at n - 1. (The other common style uses hi = n, the exclusive end, with `while (lo < hi)` and `hi = mid`. Mixing the two styles is the classic binary-search bug.)',
    },
    quiz: [
      { q: 'Linear search on an unsorted array of 1000 elements, and the key is NOT in the array. How many comparisons with the key?', options: ['10', '500', '1000', '1 000 000'], answer: 2, explain: 'To be sure the key is missing, every element must be checked once: n comparisons. That is the worst case.' },
      { q: 'The binary search in this lesson runs on a sorted array of 1024 ints. What is the maximum number of comparisons it can make?', options: ['10', '11', '512', '1024'], answer: 1, explain: 'Each comparison removes the middle element and half the rest: 1024 → 511 or 512 → … → 1. That takes at most 11 comparisons (⌊log₂ 1024⌋ + 1). We verified this by searching for every key and for missing keys.' },
      { q: 'How many times does count++ run when n = 8?', code: `int count = 0;
for (int i = 0; i < n; i++)
    for (int j = i + 1; j < n; j++)
        count++;`, options: ['64', '28', '36', '8'], answer: 1, explain: '7 + 6 + 5 + 4 + 3 + 2 + 1 + 0 = 28 = n(n-1)/2. Still O(n²): halving the work does not change the growth class.' },
      { q: 'int a[100]; a starts at address 0x1000. What is the address of a[5]?', options: ['0x1005', '0x1014', '0x1020', '0x1050'], answer: 1, explain: 'base + i × sizeof(int) = 0x1000 + 5 × 4 = 0x1000 + 20 = 0x1014.' },
      { q: 'A function first loops once over n elements, then runs two nested loops over n. What is its complexity?', options: ['O(n)', 'O(n + n²) and that cannot be simplified', 'O(n²)', 'O(n³)'], answer: 2, explain: 'Sequential parts add: n + n². For large n the n² term dominates, so the function is O(n²).' },
    ],
    practical: { task: 'Change key to 63 (the last element) and run the program. How many comparisons does binary search make?', accept: ['5'], hint: 'Follow mid: 7, 11, 13, 14, 15.', explain: 'The mids are indexes 7 (31), 11 (47), 13 (55), 14 (59) and 15 (63): 5 comparisons. Linear search needs 16 for the same key.' },
    revisitedIn: ['m7-dynarray', 'm7-hash', 'm7-bintree', 'm7-heap'],
  }),

  L({
    id: 'm7-dynarray', title: 'Dynamic arrays: growth, capacity and amortized O(1)',
    summary: 'An array that grows by doubling with realloc, why push is amortized O(1), and the safe realloc idiom.',
    prerequisites: ['m7-complexity', 'm3-struct'],
    intro: [
      'A plain C array has a fixed size chosen when it is created. Real programs often do not know in advance how many items will arrive: routes learned from neighbours, lines read from a file, packets in a capture. A **dynamic array** (C++ calls it `std::vector`) is an array on the **heap** that grows when it fills up.',
      'It keeps three things: a pointer to the heap block, the **size** (how many elements are in use) and the **capacity** (how many fit in the block). Pushing when size < capacity is just `data[size++] = value`: O(1). When size == capacity the array must **grow**: get a bigger block, copy the old elements into it, free the old block.',
      'How much bigger? If we added one slot each time, every push would copy all existing elements: 0 + 1 + 2 + … + (n−1) copies, which is O(n²) for n pushes. If we **double** the capacity, growth happens rarely: at sizes 1, 2, 4, 8, 16 … The copies add up to 1 + 2 + 4 + … which is always less than 2n. Spread over n pushes that is a constant amount per push. We say push is **amortized O(1)**: a single push can be slow (O(n) when it triggers a copy), but any long sequence of pushes averages a constant cost.',
      'C\'s tool for growing is `realloc(ptr, new_size)`. It returns a pointer to a block of the new size containing the old contents. It may **grow the block in place** (if the memory after it is free) or **allocate a new block, copy, and free the old one**. `realloc(NULL, n)` behaves like `malloc(n)`, which lets the first push use the same code path.',
      'realloc can **fail** and return NULL. In that case the old block is NOT freed and still holds your data. So never write `p = realloc(p, n)`: on failure it overwrites your only pointer to the old block with NULL, leaking it and losing the data. The safe idiom stores the result in a temporary first: `tmp = realloc(p, n); if (tmp == NULL) { handle error; } p = tmp;`.',
      '**Shrinking**: after many pops the array may use far less than its capacity. Implementations shrink (for example halve the capacity) only when size drops to a quarter of capacity. Shrinking at half would let a push/pop sequence right at the boundary grow and shrink on every operation, giving O(n) per operation.',
    ],
    terms: [
      { term: 'Heap', meaning: 'Memory obtained at run time with malloc/realloc and released with free. It lives until freed, not until a function returns.' },
      { term: 'malloc / realloc / free', meaning: 'Allocate a block / resize a block (possibly moving it) / release a block. Declared in <stdlib.h>.' },
      { term: 'Size', meaning: 'The number of elements currently stored.' },
      { term: 'Capacity', meaning: 'The number of elements the current block can hold before it must grow.' },
      { term: 'Growth factor', meaning: 'What capacity is multiplied by when the array grows: 2 here (and in GCC\'s libstdc++ vector).' },
      { term: 'Amortized cost', meaning: 'The average cost per operation over a long sequence, even if a few individual operations are expensive.' },
      { term: 'Memory leak', meaning: 'A heap block that is still allocated but no pointer refers to it any more, so it can never be freed.' },
      { term: 'size_t', meaning: 'The unsigned type used for sizes and counts (64 bits on x86-64). Printed with %zu.' },
    ],
    lab: { id: 'dynarray', caption: 'Push values one at a time and watch size, capacity and the backing cells. When the array is full, the steps show the growth: allocate a block of double capacity, copy each element across, free the old block. The running totals of pushes and element copies show the amortized cost per push staying small.' },
    program: { realOnly: true, note: 'Runs for real: the addresses are real heap addresses from glibc. Watch v.size and v.cap in the Variables tab, and notice that realloc sometimes grows the block in place (same address) and sometimes moves it. Which happens depends on what else is on the heap, so your addresses and in-place/moved lines may differ between runs.', code: `#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

// A growable array of ints, like C++ std::vector<int>.
struct vec {
    int    *data;   // heap block with room for cap ints
    size_t  size;   // how many elements are in use
    size_t  cap;    // how many elements fit before we must grow
};

static size_t copies = 0;   // elements a move would copy (the worst case)

// Append one value. Returns 0 on success, -1 if memory ran out.
int vec_push(struct vec *v, int value) {
    if (v->size == v->cap) {                       // full: grow first
        size_t new_cap = v->cap ? v->cap * 2 : 1;  // 1, 2, 4, 8, 16 ...
        uintptr_t old = (uintptr_t)v->data;        // remember the old address as a number
        int *tmp = realloc(v->data, new_cap * sizeof *tmp);
        if (tmp == NULL) {
            return -1;                             // v->data is untouched and still valid
        }
        copies += v->size;
        printf("grow: cap %zu -> %zu, block %p (%s)\\n", v->cap, new_cap, (void *)tmp,
               old == 0 ? "first allocation" :
               (uintptr_t)tmp == old ? "grown in place" : "moved and copied");
        v->data = tmp;
        v->cap = new_cap;
    }
    v->data[v->size++] = value;                     // the common, O(1) case
    return 0;
}

int main(void) {
    struct vec v = { NULL, 0, 0 };
    for (int i = 1; i <= 9; i++) {
        if (vec_push(&v, i * 10) != 0) {
            printf("out of memory\\n");
            break;
        }
    }
    printf("size=%zu cap=%zu worst-case copies=%zu\\n", v.size, v.cap, copies);
    for (size_t i = 0; i < v.size; i++) {
        printf("%d ", v.data[i]);
    }
    printf("\\n");
    free(v.data);                                   // one free for the whole array
    return 0;
}
` },
    internals: [
      'glibc rounds every heap block up (a request of 4 bytes gets a 24-byte usable chunk on x86-64), so the first few doublings often fit in the block already owned and realloc returns the same address. That is why the program prints "grown in place" for small capacities.',
      'When the block cannot grow in place, realloc does exactly what the lab shows: malloc a new block, memcpy the old bytes, free the old block. In our run the 4 → 8 growth moved: the next chunk on the heap was the stdout buffer that the first printf had allocated. Very large blocks (128 KiB and up by default) are mmap-ed, and glibc grows them with mremap, which remaps pages instead of copying bytes.',
      'Why doubling gives amortized O(1): with n pushes the copies are at most 1 + 2 + 4 + … + n/2 + … < 2n. Add the n ordinary writes and the total work is under 3n, so the average is under 3 steps per push no matter how large n gets.',
      'Any pointer into the old block becomes invalid after a growth that moves the data. Code that keeps `int *p = &v.data[0]` and then pushes may be left holding a dangling pointer. C++ calls this iterator invalidation; in C it is a use-after-free bug.',
      'The struct itself (data, size, cap) is small and can live on the stack; only the elements live on the heap. One `free(v.data)` releases them all, because they are one block.',
      '`new_cap * sizeof *tmp` can overflow for absurd sizes. Production code checks `new_cap > SIZE_MAX / sizeof *tmp` before multiplying, so that a huge request fails instead of silently allocating a tiny block.',
    ],
    experiments: [
      'In the lab, push 9 values and count how many element copies the growths cost in total. Compare with the number of pushes.',
      'Keep pushing until capacity 16 is full and one more push triggers growth. How many copies does that single push cost? How does the average per push change?',
      'In the program, change the growth to `v->cap + 1` (with a start of 1) and push 9 values. Count the grow lines and the worst-case copies (it becomes 0 + 1 + … + 8 = 36).',
      'Change the loop to push 17 values and predict the final capacity and the number of grow lines before running.',
      'Add a vec_pop function that returns the last element and decrements size. Then add shrinking: halve the capacity with the tmp = realloc idiom when size falls to a quarter of cap.',
    ],
    debug: {
      realOnly: true,
      brief: 'vec_reserve is supposed to leave the array untouched when memory runs out. A corrupted length asks for an impossible amount, and the program crashes with a segmentation fault instead of printing the first element. Run it and step through vec_reserve.',
      code: `#include <stdio.h>
#include <stdlib.h>

struct vec { int *data; size_t size; size_t cap; };

// Make room for at least n elements. Returns 0 on success, -1 on failure.
int vec_reserve(struct vec *v, size_t n) {
    if (n <= v->cap) {
        return 0;
    }
    v->data = realloc(v->data, n * sizeof *v->data);
    if (v->data == NULL) {
        return -1;                       // "the old data is still there", right?
    }
    v->cap = n;
    return 0;
}

int main(void) {
    struct vec v = { NULL, 0, 0 };
    vec_reserve(&v, 4);
    v.data[0] = 10; v.data[1] = 20; v.data[2] = 30;
    v.size = 3;

    size_t requested = (size_t)1 << 60;  // a corrupted length field asks for 2^60 ints
    if (vec_reserve(&v, requested) != 0) {
        printf("reserve failed, keeping the old contents\\n");
    }
    printf("first element: %d\\n", v.data[0]);
    free(v.data);
    return 0;
}
`,
      hint: 'When realloc fails, what does it return, and what happens to the old block? What does this code do with v->data in that case?',
      rootCause: '2⁶⁰ ints is 4 EiB, far larger than the address space, so realloc returns NULL. On failure realloc does NOT free the old block, but `v->data = realloc(...)` has already overwritten the only pointer to it with NULL. The old 10, 20, 30 are leaked, and `v.data[0]` then dereferences NULL: SIGSEGV. The comment\'s promise is broken by the assignment itself.',
      fix: 'Use a temporary: `int *tmp = realloc(v->data, n * sizeof *tmp); if (tmp == NULL) return -1; v->data = tmp; v->cap = n;`. Now a failure leaves v->data pointing at the intact old block.',
    },
    quiz: [
      { q: 'Capacity starts at 0, the first growth makes it 1, and each growth doubles it. What is the capacity after 9 pushes?', options: ['9', '10', '16', '18'], answer: 2, explain: 'Growths happen at pushes 1, 2, 3, 5 and 9, giving capacities 1, 2, 4, 8, 16. The program prints cap=16.' },
      { q: 'With the same doubling scheme, how many element copies happen in the worst case (every growth moves the block) during 17 pushes?', options: ['17', '31', '136', '32'], answer: 1, explain: 'Growths copy 0, 1, 2, 4, 8 and 16 elements: 31 in total, fewer than 2 × 17. Change the program to 17 pushes and it prints worst-case copies=31.' },
      { q: 'What is wrong with this line if realloc fails?', code: `buf = realloc(buf, new_size);`, options: ['Nothing: realloc frees buf and returns NULL, so there is no leak', 'buf becomes NULL, and the old block, which is still allocated, is leaked', 'The program is terminated by realloc', 'buf keeps its old value'], answer: 1, explain: 'On failure realloc returns NULL and leaves the old block allocated. Assigning straight back to buf loses the only pointer to it. Use a temporary.' },
      { q: 'A dynamic array grows by adding 10 slots each time it is full. What is the total cost of n pushes?', options: ['O(n)', 'O(n log n)', 'O(n²)', 'O(log n)'], answer: 2, explain: 'Growth happens every 10 pushes, and each copies everything so far: 10 + 20 + 30 + … ≈ n²/20 copies. Constant-size growth is O(n²) in total; only multiplying the capacity gives amortized O(1).' },
      { q: 'What does realloc(NULL, 64) do?', options: ['Crashes', 'Returns NULL', 'Behaves like malloc(64)', 'Frees nothing and returns the same pointer'], answer: 2, explain: 'The C standard defines realloc with a null pointer to behave like malloc. The program uses this for the first push.' },
    ],
    practical: { task: 'Change the program to push 17 values (i <= 17). What number does it print after worst-case copies=?', accept: ['31'], hint: 'Growths happen when size is 0, 1, 2, 4, 8 and 16.', explain: '0 + 1 + 2 + 4 + 8 + 16 = 31 copies for 17 pushes, and the capacity ends at 32.' },
    revisitedIn: ['m7-stack', 'm7-heap', 'm7-hash'],
  }),

  L({
    id: 'm7-slist', title: 'Singly linked lists',
    summary: 'Nodes joined by next pointers: insert, search, delete (with the pointer-to-pointer trick) and free.',
    prerequisites: ['m7-dynarray', 'm3-struct'],
    intro: [
      'An array keeps elements side by side, so inserting at the front means shifting every element one place: O(n). A **linked list** stores each element in its own heap block, a **node**, and each node holds the address of the next one. The elements can be anywhere in memory; the **next pointers** define the order.',
      'In C a node is a struct that contains a pointer to its own type: `struct node { int value; struct node *next; };`. The list itself is just a pointer to the first node, the **head**. The last node\'s next is NULL, which marks the end. An empty list is `head == NULL`.',
      '**Insert at head** is O(1) and needs two pointer writes, in this order: `n->next = head;` then `head = n;`. Reverse the order and the new node points to itself and the rest of the list is lost. **Insert at tail** must walk to the last node first: O(n), unless you also keep a tail pointer. **Search** walks from head until it finds the value: O(n). **Traversal** is the loop `for (cur = head; cur != NULL; cur = cur->next)`.',
      '**Delete** needs to change the pointer that points AT the victim. For a middle node that is the previous node\'s next field; for the first node it is head itself. Beginners write two code paths for this. The elegant way walks a **pointer to a pointer**, `struct node **pp`, which holds the address of "the link we are looking at" (first &head, then &node->next …). `*pp = victim->next` then works the same for the head and for any other node.',
      'Every node was allocated with malloc, so every node must be freed. **Freeing the list** must save `cur->next` before calling free(cur): after free, reading the node is use-after-free.',
      '**Array vs list**: arrays give O(1) indexing, no per-element overhead and excellent cache behaviour. Lists give O(1) insert/delete at a known position without moving other elements and never need a big copy to grow, but finding the i-th element is O(n), every node costs a malloc plus a pointer, and walking the list jumps around memory (a cache miss per node). On modern CPUs arrays win more often than textbooks suggest; lists shine when elements must stay at fixed addresses or are spliced in and out constantly.',
    ],
    terms: [
      { term: 'Node', meaning: 'One heap block of the list: the stored value plus the link(s) to other nodes.' },
      { term: 'next pointer', meaning: 'The field holding the address of the following node, or NULL at the end.' },
      { term: 'head', meaning: 'The pointer to the first node. NULL means the list is empty.' },
      { term: 'NULL', meaning: 'The null pointer: a pointer that points to no object. Dereferencing it crashes on Linux.' },
      { term: 'p->field', meaning: 'Access a member through a pointer; the same as (*p).field (see m3-struct).' },
      { term: 'struct node **pp', meaning: 'A pointer to a pointer: here, the address of a link (head or some node\'s next) so we can change that link.' },
      { term: 'Traversal', meaning: 'Visiting every node in order by following next pointers.' },
      { term: 'Use-after-free', meaning: 'Reading or writing a heap block after it was freed: undefined behavior.' },
    ],
    lab: { id: 'linkedlist', props: { kind: 'single' }, caption: 'Nodes are boxes holding a value and a next pointer, with illustrative addresses and arrows; head (and tail) point at the ends. Run insert at head, insert at tail, insert after a position, delete by value and search. Each operation is stepped one pointer write at a time ("new->next = head", "head = new", "prev->next = cur->next", "free(cur)"), and the pointer being changed is highlighted.' },
    program: { realOnly: true, note: 'Runs for real with gcc and gdb: each node is a separate malloc block with a real heap address. Step into delete_value(&head, 10) and watch pp: it starts as the address of head, so *pp = victim->next changes head itself.', code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int          value;
    struct node *next;     // address of the next node, or NULL at the end
};

// Insert at the head: O(1). Order matters: link the new node first, then move head.
void push_front(struct node **head, int value) {
    struct node *n = malloc(sizeof *n);
    if (n == NULL) {
        return;
    }
    n->value = value;
    n->next = *head;       // new node points at the old first node
    *head = n;             // head now points at the new node
}

// Insert at the tail: O(n) because we must walk to the last node.
void push_back(struct node **head, int value) {
    struct node *n = malloc(sizeof *n);
    if (n == NULL) {
        return;
    }
    n->value = value;
    n->next = NULL;
    struct node **pp = head;          // pp points at the pointer we may change
    while (*pp != NULL) {
        pp = &(*pp)->next;            // move to the next node's "next" field
    }
    *pp = n;                          // works for an empty list too
}

// Search: O(n). Returns the node, or NULL.
struct node *find(struct node *head, int value) {
    for (struct node *cur = head; cur != NULL; cur = cur->next) {
        if (cur->value == value) {
            return cur;
        }
    }
    return NULL;
}

// Delete the first node holding value. pp walks the links themselves,
// so deleting the head needs no special case.
int delete_value(struct node **head, int value) {
    for (struct node **pp = head; *pp != NULL; pp = &(*pp)->next) {
        if ((*pp)->value == value) {
            struct node *victim = *pp;
            *pp = victim->next;       // unlink: the previous link skips the victim
            free(victim);
            return 1;
        }
    }
    return 0;
}

void print_list(const char *label, struct node *head) {
    printf("%s:", label);
    for (struct node *cur = head; cur != NULL; cur = cur->next) {
        printf(" %d", cur->value);
    }
    printf("\\n");
}

void free_list(struct node *head) {
    while (head != NULL) {
        struct node *next = head->next;   // save the link BEFORE freeing the node
        free(head);
        head = next;
    }
}

int main(void) {
    struct node *head = NULL;           // empty list
    push_front(&head, 20);
    push_front(&head, 10);
    push_back(&head, 30);
    push_back(&head, 40);
    print_list("list", head);
    printf("find 30: %s\\n", find(head, 30) ? "found" : "not found");
    delete_value(&head, 10);            // the head case
    delete_value(&head, 30);            // a middle node
    print_list("after deleting 10 and 30", head);
    printf("find 30: %s\\n", find(head, 30) ? "found" : "not found");
    free_list(head);
    head = NULL;
    return 0;
}
` },
    internals: [
      'sizeof(struct node) is 16 on x86-64: a 4-byte int, 4 bytes of padding, and an 8-byte pointer. glibc adds its own bookkeeping and rounds up, so each 16-byte node actually occupies a 32-byte heap chunk. A list of ints uses about 8 times the memory of an int array.',
      'In push_back, pp starts at &head and moves with `pp = &(*pp)->next`. When the loop stops, *pp is the NULL link at the end, whether that is head (empty list) or the last node\'s next. One assignment appends in both cases.',
      'In delete_value, the same walk finds the link that points at the victim. `*pp = victim->next` reroutes that link around the victim before free. Without pp you need a prev variable and a special case `if (prev == NULL) head = cur->next;`.',
      'Functions that may change head take `struct node **head` (the address of the caller\'s head). If push_front took `struct node *head`, it would update only its own copy and the caller\'s list would never change.',
      'Walking a list is a chain of dependent loads: the CPU cannot fetch node 5 until node 4 has arrived and revealed its next field. With nodes scattered across memory, each step can be a cache miss, which is why traversing a list is much slower than scanning an array with the same Big-O.',
      'Real software uses lists where elements must not move: free lists inside allocators, hash-table chains (m7-hash), and many lists of objects in the Linux kernel (m7-dlist).',
    ],
    experiments: [
      'In the lab, insert 10, 20 and 30 at the head and watch the order come out reversed. Then do the same with insert at tail.',
      'Delete the head value and then a middle value in the lab. Note which pointer is highlighted in each case: head itself, or the previous node\'s next.',
      'In the program, swap the two lines in push_front (`*head = n;` before `n->next = *head;`) and predict what print_list will do before stepping it. Stop the run when you have seen it.',
      'Add a function `int length(struct node *head)` that counts nodes, and a `struct node *tail` pointer that makes push_back O(1). Which functions must now update tail?',
      'Call delete_value for a value that is not in the list and step through it: pp reaches the final NULL link and the function returns 0.',
    ],
    debug: {
      realOnly: true,
      brief: 'Deleting 20 works, but deleting 10 leaves the list unchanged: the output still says 10 30. Run it and step into the second delete_value call.',
      code: `#include <stdio.h>
#include <stdlib.h>

struct node { int value; struct node *next; };

void push_front(struct node **head, int value) {
    struct node *n = malloc(sizeof *n);
    if (n == NULL) return;
    n->value = value;
    n->next = *head;
    *head = n;
}

// Delete the first node holding value.
void delete_value(struct node *head, int value) {
    struct node *prev = head;
    struct node *cur = head->next;
    while (cur != NULL) {
        if (cur->value == value) {
            prev->next = cur->next;
            free(cur);
            return;
        }
        prev = cur;
        cur = cur->next;
    }
}

void print_list(const char *label, struct node *head) {
    printf("%s:", label);
    for (struct node *cur = head; cur != NULL; cur = cur->next) printf(" %d", cur->value);
    printf("\\n");
}

int main(void) {
    struct node *head = NULL;
    push_front(&head, 30);
    push_front(&head, 20);
    push_front(&head, 10);
    print_list("before", head);
    delete_value(head, 20);
    print_list("after deleting 20", head);
    delete_value(head, 10);
    print_list("after deleting 10", head);
    while (head != NULL) {
        struct node *next = head->next;
        free(head);
        head = next;
    }
    return 0;
}
`,
      hint: 'Which node does the loop compare first? And which variable would have to change to remove the first node?',
      rootCause: 'The loop starts at head->next, so the first node is never compared, and the function has no way to change the caller\'s head anyway: it receives a copy of the pointer. Deleting the head is the special case this code forgot.',
      fix: 'Take `struct node **head` and walk links with a pointer to pointer: `for (struct node **pp = head; *pp; pp = &(*pp)->next) if ((*pp)->value == value) { struct node *v = *pp; *pp = v->next; free(v); return; }` and call it as delete_value(&head, 10).',
    },
    quiz: [
      { q: 'push_front inserts at the head. What does print_list show after these calls on an empty list?', code: `push_front(&head, 1);
push_front(&head, 2);
push_front(&head, 3);`, options: ['1 2 3', '3 2 1', '3', '1'], answer: 1, explain: 'Each new node becomes the first one, so the last inserted value comes first: 3 2 1.' },
      { q: 'What goes wrong with this head insertion?', code: `n->value = v;
*head = n;
n->next = *head;`, options: ['Nothing, the order of the two lines does not matter', 'n->next points to n itself: the old list is lost and traversal never ends', 'head becomes NULL', 'It does not compile'], answer: 1, explain: 'After *head = n, reading *head gives n, so n->next = n. The old first node is no longer reachable (a leak), and a traversal loops on n forever.' },
      { q: 'Why is this loop wrong?', code: `for (struct node *p = head; p != NULL; p = p->next)
    free(p);`, options: ['It frees the nodes in the wrong order', 'p = p->next reads a node that was just freed (use-after-free)', 'It skips the last node', 'free cannot take a struct pointer'], answer: 1, explain: 'The increment p = p->next runs after free(p), reading freed memory. glibc reuses the start of freed chunks for its own bookkeeping, so this can crash or follow garbage. Save next first.' },
      { q: 'You have only a head pointer (no tail pointer). What is the cost of inserting at the end of a list of n nodes?', options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'], answer: 2, explain: 'You must walk all n nodes to find the last one. Keeping a tail pointer makes it O(1).' },
      { q: 'struct node { int value; struct node *next; }; What is sizeof(struct node) on x86-64?', options: ['12', '16', '8', '24'], answer: 1, explain: '4 bytes for value, 4 bytes of padding so that next is 8-byte aligned, then 8 bytes for next: 16.' },
    ],
    practical: { task: 'Run the program. Which numbers does the line "after deleting 10 and 30" show? (numbers separated by spaces)', accept: ['20 40'], hint: 'The list was 10 20 30 40.', explain: 'Removing the head (10) and a middle node (30) leaves 20 40.' },
    revisitedIn: ['m7-dlist', 'm7-stack', 'm7-hash'],
  }),

  L({
    id: 'm7-dlist', title: 'Doubly linked and circular lists',
    summary: 'prev and next pointers, O(1) removal given a node, sentinel heads and circular traversal.',
    prerequisites: ['m7-slist'],
    intro: [
      'A singly linked list can only move forward. To delete a node you need the node BEFORE it, which means walking from the head: O(n). A **doubly linked list** gives every node two links, **next** and **prev**. With a pointer to any node you can reach both neighbours, so **removing it is O(1)**: `n->prev->next = n->next; n->next->prev = n->prev;`.',
      'Inserting a node after position pos needs four pointer writes: the new node\'s prev and next, the old neighbour\'s prev, and pos->next. The order matters in the same way as before: read pos->next before you overwrite it.',
      'Ends of the list create special cases: removing the first node changes head, removing the last changes tail, and an empty list has no nodes at all. A **sentinel** (or **dummy head**) removes all of them. The sentinel is an extra node that holds no data and is never removed. In a **circular** list the last node\'s next points back to the sentinel and the sentinel\'s prev points to the last node. An empty list is a sentinel pointing at itself. Now every real node always has a real prev and next, so insert and remove need no if-statements.',
      'Traversal of a circular list cannot stop at NULL, because there is no NULL. It stops when it comes back to where it started: `for (p = s->next; p != s; p = p->next)`. Forgetting this turns the walk into an infinite loop. Walking backwards is the same loop using prev.',
      'This is exactly how the Linux kernel builds its lists. `struct list_head { struct list_head *next, *prev; }` is a circular doubly linked list with a sentinel head. The kernel embeds the list_head inside its own structures (an **intrusive list**) instead of allocating separate nodes, and uses container_of to get back from the link to the containing structure. Module 12 studies it in the kernel source.',
    ],
    terms: [
      { term: 'prev pointer', meaning: 'The link to the previous node, in addition to next.' },
      { term: 'Doubly linked list', meaning: 'A list whose nodes have both prev and next pointers.' },
      { term: 'Circular list', meaning: 'A list whose last node links back to the first (or to the sentinel) instead of NULL.' },
      { term: 'Sentinel / dummy head', meaning: 'A node without data that is always present, so the list is never truly empty and edge cases disappear.' },
      { term: 'Unlink', meaning: 'Make a node\'s neighbours point to each other, taking the node out of the list (without freeing it).' },
      { term: 'Intrusive list', meaning: 'A list whose link fields are embedded inside the stored objects themselves, as in the Linux kernel\'s list_head.' },
    ],
    lab: { id: 'linkedlist', props: { kind: 'double' }, caption: 'Each node box shows its value with a prev and a next pointer, and arrows in both directions; head and tail point at the ends. Insert at head, at tail and after a position, delete by value and search, one pointer write per step: watch which of the four links each insertion changes, and the two that a deletion changes.' },
    program: { realOnly: true, note: 'Runs for real. The sentinel lives on main\'s stack while the nodes are on the heap: compare their addresses. Step into unlink_node(twenty) and watch two pointers change without any search.', code: `#include <stdio.h>
#include <stdlib.h>

struct dnode {
    int           value;
    struct dnode *prev;
    struct dnode *next;
};

// The sentinel is a dummy node that is never removed. The list is circular:
// sentinel.next is the first node and sentinel.prev is the last one.
// An empty list is a sentinel pointing at itself, so there is never a NULL to check.
void list_init(struct dnode *s) {
    s->prev = s;
    s->next = s;
}

// Insert n right after pos. Four pointer writes, O(1).
void insert_after(struct dnode *pos, struct dnode *n) {
    n->prev = pos;
    n->next = pos->next;
    pos->next->prev = n;
    pos->next = n;
}

// Remove n from whatever list it is in: O(1), no search for the previous node.
void unlink_node(struct dnode *n) {
    n->prev->next = n->next;
    n->next->prev = n->prev;
}

struct dnode *push_back(struct dnode *s, int value) {
    struct dnode *n = malloc(sizeof *n);
    if (n != NULL) {
        n->value = value;
        insert_after(s->prev, n);     // after the last node = before the sentinel
    }
    return n;
}

void print_both_ways(const char *label, struct dnode *s) {
    printf("%s: forward", label);
    for (struct dnode *p = s->next; p != s; p = p->next) {   // stop when back at the sentinel
        printf(" %d", p->value);
    }
    printf(" | backward");
    for (struct dnode *p = s->prev; p != s; p = p->prev) {
        printf(" %d", p->value);
    }
    printf("\\n");
}

int main(void) {
    struct dnode sentinel;
    list_init(&sentinel);
    push_back(&sentinel, 10);
    struct dnode *twenty = push_back(&sentinel, 20);
    push_back(&sentinel, 30);
    print_both_ways("start", &sentinel);

    unlink_node(twenty);              // we hold a pointer to it: no search needed
    free(twenty);
    print_both_ways("removed 20", &sentinel);

    struct dnode *five = malloc(sizeof *five);
    if (five != NULL) {
        five->value = 5;
        insert_after(&sentinel, five); // after the sentinel = new first node
    }
    print_both_ways("added 5 at front", &sentinel);

    while (sentinel.next != &sentinel) {   // free every real node
        struct dnode *n = sentinel.next;
        unlink_node(n);
        free(n);
    }
    print_both_ways("emptied", &sentinel);
    return 0;
}
` },
    internals: [
      'insert_after does `n->prev = pos; n->next = pos->next; pos->next->prev = n; pos->next = n;`. The last line must come last: once pos->next is overwritten, the old neighbour can no longer be found.',
      'With a sentinel, "insert at the front" is insert_after(&sentinel, n) and "insert at the back" is insert_after(sentinel.prev, n). One function covers both ends, and the empty list needs no special case because sentinel.prev and sentinel.next are the sentinel itself.',
      'unlink_node only touches the two neighbours. It does not free the node, so the caller can free it or move it into another list. This separation is how the kernel moves objects between lists (list_move) in O(1).',
      'sizeof(struct dnode) is 24 bytes on x86-64 (int value, 4 bytes padding, two 8-byte pointers). The second pointer is the memory price of O(1) removal and backward traversal.',
      'Circular lists are also useful without a sentinel, for round-robin work: a scheduler can keep a pointer to the current task and just move to cur->next, wrapping around forever. Such a walk must remember its starting node to know when one full cycle is done.',
      'In the Linux kernel, list_del also writes poison values (LIST_POISON1 and LIST_POISON2) into the removed entry\'s next and prev, so that a later use of a removed entry faults at a recognisable address instead of corrupting the list quietly.',
    ],
    experiments: [
      'In the lab, delete a middle node and count the pointer writes. Compare with the singly linked lab, where the list must be walked to find the previous node.',
      'Insert at head and insert at tail on an empty list in the lab, and note which pointers change in each case.',
      'In the program, add a `push_front` that calls insert_after(&sentinel, n), and use it to put 1 in front.',
      'Change the loop condition in print_both_ways from `p != s` to `p != NULL` and predict what happens before stepping (stop the run once you see it).',
      'In the program, write `int count_backward(struct dnode *s)` that walks from s->prev until it returns to s, and check that it agrees with the forward walk.',
    ],
    debug: {
      realOnly: true,
      brief: 'After removing 20, the forward walk prints 10 30 but the backward walk still prints 30 20 10. Run it and look at the links of the node holding 30.',
      code: `#include <stdio.h>
#include <stdlib.h>

struct dnode { int value; struct dnode *prev, *next; };

void insert_after(struct dnode *pos, struct dnode *n) {
    n->prev = pos;
    n->next = pos->next;
    pos->next->prev = n;
    pos->next = n;
}

// Remove n from the list.
void unlink_node(struct dnode *n) {
    n->prev->next = n->next;
}

void print_both_ways(struct dnode *s) {
    printf("forward:");
    for (struct dnode *p = s->next; p != s; p = p->next) printf(" %d", p->value);
    printf("\\nbackward:");
    for (struct dnode *p = s->prev; p != s; p = p->prev) printf(" %d", p->value);
    printf("\\n");
}

int main(void) {
    struct dnode s = { 0, &s, &s };              // sentinel of an empty circular list
    struct dnode *n[3];
    for (int i = 0; i < 3; i++) {
        n[i] = malloc(sizeof *n[i]);
        if (n[i] == NULL) return 1;
        n[i]->value = (i + 1) * 10;
        insert_after(s.prev, n[i]);              // append: 10 20 30
    }
    unlink_node(n[1]);                           // remove 20
    print_both_ways(&s);
    for (int i = 0; i < 3; i++) free(n[i]);      // freed only after printing
    return 0;
}
`,
      hint: 'A doubly linked node is referenced by two neighbours. How many pointers does unlink_node change?',
      rootCause: 'unlink_node fixes only the forward link (10\'s next now skips 20). The node holding 30 still has prev pointing at 20, so the backward walk goes 30 → 20 → 10. If node 20 had been freed right after unlinking, the backward walk would read freed memory.',
      fix: 'Update both neighbours: `n->prev->next = n->next; n->next->prev = n->prev;`.',
    },
    quiz: [
      { q: 'How many pointer assignments does insert_after (inserting a new node into a doubly linked list) perform?', options: ['2', '3', '4', '6'], answer: 2, explain: 'n->prev, n->next, pos->next->prev and pos->next: four.' },
      { q: 'In the lesson\'s circular list with a sentinel s, what is true when the list is empty?', options: ['s.next == NULL', 's.next == &s and s.prev == &s', 's.next == s.prev == NULL', 'The sentinel is freed'], answer: 1, explain: 'list_init makes the sentinel point to itself in both directions. That is the empty state, and it needs no NULL checks.' },
      { q: 'You hold a pointer to a node in the middle of a list. What does it cost to remove it from a singly vs a doubly linked list?', options: ['O(1) and O(1)', 'O(n) and O(1)', 'O(1) and O(n)', 'O(n) and O(n)'], answer: 1, explain: 'The singly linked list must find the previous node by walking from head; the doubly linked node knows its prev.' },
      { q: 'What happens with this loop on the lesson\'s circular list?', code: `for (struct dnode *p = s->next; p != NULL; p = p->next)
    printf(" %d", p->value);`, options: ['It prints every value once', 'It never stops: a circular list has no NULL, so it keeps cycling, and it even visits the sentinel', 'It prints nothing', 'It crashes immediately'], answer: 1, explain: 'In a circular list next is never NULL. The loop must stop when it returns to the sentinel: p != s.' },
      { q: 'struct dnode { int value; struct dnode *prev, *next; }; What is sizeof(struct dnode) on x86-64?', options: ['16', '20', '24', '32'], answer: 2, explain: '4 (int) + 4 padding + 8 + 8 = 24.' },
    ],
    practical: { task: 'Run the program. What does the backward walk print on the line "added 5 at front"? (numbers separated by spaces)', accept: ['30 10 5'], hint: 'The forward order is 5 10 30.', explain: 'Backward starts at sentinel.prev, the last node: 30 10 5.' },
    revisitedIn: ['m7-deque'],
  }),

  L({
    id: 'm7-stack', title: 'Stacks (LIFO)',
    summary: 'push, pop, peek and isEmpty on an array with a top index, overflow/underflow checks, and balanced brackets.',
    prerequisites: ['m7-complexity', 'm3-arrays', 'm3-strings', 'm3-callstack'],
    intro: [
      'A **stack** is a collection where you can only add and remove at one end, the **top**. The last item pushed is the first one popped: **LIFO** (last in, first out). Think of a pile of plates.',
      'The operations are **push** (put an item on top), **pop** (remove and return the top item), **peek** (look at the top item without removing it) and **isEmpty**. All four are O(1). A stack does not let you search or index into the middle; that restriction is what makes it simple and fast.',
      'The **array implementation** uses a fixed array and an integer **top**. In this lesson top is the index of the top element and starts at −1 (empty). push does `stack[++top] = x`, pop does `return stack[top--]`. Two checks keep it safe: **overflow** (push when top == CAP − 1, the array is full) and **underflow** (pop or peek when top == −1, the stack is empty). Another common convention keeps top as the COUNT of items (starting at 0); then the top element is stack[top − 1]. Mixing the two conventions causes off-by-one bugs.',
      'A **linked implementation** uses a singly linked list where the head is the top: push is push_front and pop removes the first node. It never overflows (until malloc fails) but pays a malloc and a pointer per item. A dynamic array (m7-dynarray) gives a growable stack with array speed.',
      'Stacks are everywhere. The **call stack** (m3-callstack) pushes a frame on every function call and pops it on return. **Undo** in an editor pops the most recent change. **Expression evaluation** uses stacks for operands and operators. And **balanced brackets**: read the text left to right, push every opening bracket, and for every closing bracket pop and check that it matches. The text is balanced if every pop matched and the stack is empty at the end.',
    ],
    terms: [
      { term: 'Stack', meaning: 'A collection with access at one end only.' },
      { term: 'LIFO', meaning: 'Last in, first out: the newest item leaves first.' },
      { term: 'push / pop / peek', meaning: 'Add on top / remove from top / read the top without removing it.' },
      { term: 'top', meaning: 'The index of the top element (−1 when empty, in this lesson\'s convention).' },
      { term: 'Overflow', meaning: 'Pushing onto a full fixed-size stack.' },
      { term: 'Underflow', meaning: 'Popping or peeking an empty stack.' },
      { term: '#define CAP 8', meaning: 'An object-like macro: the preprocessor replaces CAP with 8 everywhere.' },
    ],
    lab: { id: 'stackqueue', props: { mode: 'stack' }, caption: 'An array of capacity 8 with a top index. Push, pop and peek and watch top move; push a ninth item to see the overflow message and pop an empty stack to see underflow. Then type an expression into "check balanced brackets" and step through it one character at a time: opening brackets are pushed, closing brackets pop and compare.' },
    program: { note: 'Runs in the simulator. Watch top and the stack array while stepping push and pop, then step into balanced("([)]") and see where the mismatch is found.', code: `#include <stdio.h>

#define CAP 8

char stack[CAP];
int top = -1;                 // index of the top element; -1 means empty

int is_empty(void) { return top == -1; }

int push(char c) {
    if (top == CAP - 1) {     // overflow check: no room left
        printf("overflow\\n");
        return 0;
    }
    top++;
    stack[top] = c;
    return 1;
}

char pop(void) {
    if (is_empty()) {         // underflow check: nothing to remove
        printf("underflow\\n");
        return 0;
    }
    char c = stack[top];
    top--;
    return c;
}

char peek(void) {
    return is_empty() ? 0 : stack[top];
}

// Every closing bracket must match the most recent unmatched opening bracket:
// exactly what a stack gives us (last in, first out).
int balanced(const char *s) {
    top = -1;                                  // start with an empty stack
    for (int i = 0; s[i] != '\\0'; i++) {
        char c = s[i];
        if (c == '(' || c == '[' || c == '{') {
            if (!push(c)) return 0;
        } else if (c == ')' || c == ']' || c == '}') {
            char want = c == ')' ? '(' : c == ']' ? '[' : '{';
            if (is_empty() || pop() != want) return 0;
        }
    }
    return is_empty();                         // leftovers mean an unclosed bracket
}

int main(void) {
    push('a');
    push('b');
    push('c');
    printf("peek=%c\\n", peek());
    char x = pop();
    char y = pop();
    printf("popped %c then %c, top=%d\\n", x, y, top);
    pop();
    pop();                                     // the stack is already empty
    printf("{[()]} -> %d\\n", balanced("{[()]}"));
    printf("([)] -> %d\\n", balanced("([)]"));
    printf("((x) -> %d\\n", balanced("((x)"));
    return 0;
}
` },
    internals: [
      'pop does not erase anything: it only moves top down. The old value stays in the array until a later push overwrites it. The same is true of the real call stack, which is why uninitialized local variables can contain leftovers from earlier calls.',
      'The x86-64 hardware stack grows DOWN: push decrements rsp by 8 and stores, pop loads and increments rsp. The direction is a convention; our array stack grows up. Both are LIFO.',
      'In balanced(), when a closing bracket arrives, the most recent unmatched opening bracket is exactly the top of the stack. "([)]" fails at the ")" because the top is "[": the brackets cross instead of nesting.',
      'The checks `is_empty() || pop() != want` rely on short-circuit evaluation: pop is not called when the stack is empty.',
      'Recursion uses the call stack as an implicit stack. Any recursive algorithm can be rewritten with an explicit stack and a loop, which avoids a stack overflow on very deep inputs (m7-rec-model).',
      'Using globals keeps this program simple. A reusable stack would be a struct holding the array and top, passed by pointer, so a program can have several stacks.',
    ],
    experiments: [
      'In the lab, push 8 items and then a ninth. Then pop until empty and pop once more. Read the overflow and underflow messages.',
      'In the lab\'s bracket checker, try "{[()]}", "([)]", "((" and "())". For each, predict the step where the answer is decided.',
      'In the program, push 9 characters in a loop and watch push refuse the ninth.',
      'Write a function that reverses a string by pushing all its characters and then popping them.',
      'Change the convention: start top at 0 and treat it as the count. Rewrite push, pop and peek, and test them with the same main.',
    ],
    debug: {
      brief: 'The stack holds 5 and 7, but peek returns 0. Step it and compare top with the indexes that actually hold data.',
      code: `#include <stdio.h>

#define CAP 8

int stack[CAP];
int top = 0;                  // number of elements on the stack

void push(int v) {
    if (top == CAP) {
        printf("overflow\\n");
        return;
    }
    stack[top] = v;
    top++;
}

int peek(void) {
    return stack[top];
}

int main(void) {
    push(5);
    push(7);
    printf("peek = %d (expected 7)\\n", peek());
    return 0;
}
`,
      hint: 'In this code, is top the index of the top element, or the number of elements?',
      rootCause: 'push uses the "top is the count" convention: after two pushes top is 2 and the items are at indexes 0 and 1. peek reads stack[top], one slot ABOVE the top element. Here that slot is a never-used global, so it reads 0; with top == CAP it would read past the end of the array.',
      fix: '`return stack[top - 1];` (and check top > 0 first, to catch underflow).',
    },
    quiz: [
      { q: 'Starting from an empty stack, what values are printed?', code: `push(1); push(2); push(3);
printf("%d ", pop());
push(4);
printf("%d ", pop());
printf("%d\\n", pop());`, options: ['3 4 2', '1 2 3', '3 2 1', '1 4 2'], answer: 0, explain: 'After the first pop the stack is 1 2; push 4 gives 1 2 4; pops return 4, then 2.' },
      { q: 'With CAP 8 and top starting at -1, which condition means the stack is full?', options: ['top == 8', 'top == 7', 'top == -1', 'top > 8'], answer: 1, explain: 'The elements occupy indexes 0 … top, so full means top == CAP - 1 == 7.' },
      { q: 'Which string does the lesson\'s balanced() accept?', options: ['"([)]"', '"(()"', '"{[]()}"', '")("'], answer: 2, explain: '"{[]()}" nests properly. "([)]" crosses, "(()" leaves an opening bracket on the stack, and ")(" pops an empty stack.' },
      { q: 'Which of these is NOT a typical use of a stack?', options: ['Function calls and returns', 'Undo history', 'Checking balanced brackets', 'Serving network packets in arrival order'], answer: 3, explain: 'Arrival order is first in, first out: a queue (m7-queue).' },
    ],
    practical: { task: 'Run the program. What value of top does the line "popped c then b" show?', accept: ['0'], hint: 'Three pushes make top 2; two pops subtract 2.', explain: 'Only \'a\' remains, at index 0, so top is 0.' },
    revisitedIn: ['m7-deque', 'm7-rec-model'],
  }),

  L({
    id: 'm7-queue', title: 'Queues (FIFO) and ring buffers',
    summary: 'Enqueue at the tail, dequeue at the head, and a circular buffer that reuses its slots with modulo.',
    prerequisites: ['m7-stack'],
    intro: [
      'A **queue** serves items in the order they arrived: **FIFO**, first in, first out. Items are added at the **tail** (**enqueue**) and removed at the **head** (**dequeue**), like people waiting at a counter.',
      'A naive array queue keeps head and tail as indexes that only move right. After enqueue 10, 20, 30 and two dequeues, slots 0 and 1 are free but the queue can never use them again, and once tail reaches the end the queue reports "full" while most of the array is empty. Shifting all elements left on every dequeue fixes the waste but makes dequeue O(n).',
      'The **ring buffer** (circular buffer) solves both problems. Treat the array as a circle: when an index steps past the last slot it wraps back to 0, with `i = (i + 1) % CAP`. head and tail chase each other around the circle; enqueue and dequeue are both O(1), and every slot is reused.',
      'The tricky part is telling **full from empty**: in both states head == tail. Two standard fixes: keep a **count** of stored items (empty when count == 0, full when count == CAP), or **leave one slot always empty** (empty when head == tail, full when (tail + 1) % CAP == head), which stores only CAP − 1 items but needs no extra variable. This lesson\'s program and lab use a count.',
      'Queues and ring buffers are central to systems programming. A network card and its driver exchange packets through **descriptor rings**. Device drivers buffer bytes in ring buffers (the Linux kernel has kfifo). A **producer/consumer** pair (one thread fills, another empties) communicates through a bounded queue. **Breadth-first search** (m7-bfs) visits a graph level by level using a queue.',
    ],
    terms: [
      { term: 'Queue', meaning: 'A collection where items are added at one end and removed at the other.' },
      { term: 'FIFO', meaning: 'First in, first out: the oldest item leaves first.' },
      { term: 'Enqueue / dequeue', meaning: 'Add at the tail / remove from the head.' },
      { term: 'head / tail', meaning: 'Index of the oldest item / index where the next item will be stored.' },
      { term: 'Ring buffer', meaning: 'A fixed array used as a circle: indexes wrap from the last slot back to 0.' },
      { term: 'Modulo, %', meaning: 'The remainder of a division. (i + 1) % 8 counts 0 … 7 and then wraps to 0.' },
      { term: 'Producer / consumer', meaning: 'One part of a program creates items and another processes them, with a queue in between.' },
    ],
    lab: { id: 'stackqueue', props: { mode: 'queue' }, caption: 'A ring buffer of capacity 8 with head, tail and count. Enqueue and dequeue and watch the indexes move; keep going past slot 7 to see the wrap-around computed as index = (i + 1) % 8. Fill it to see "full" detected by count, and empty it to see "empty".' },
    program: { note: 'Runs in the simulator. CAP is only 4 here so the wrap-around happens quickly: watch tail go from 3 to 0 on enqueue(40), and see that head and tail are equal both when the queue is full and when it is empty. Only count tells them apart.', code: `#include <stdio.h>

#define CAP 4                 // small on purpose, so the wrap-around comes quickly

int buf[CAP];
int head = 0;                 // index of the oldest element (next to dequeue)
int tail = 0;                 // index where the next element will be stored
int count = 0;                // how many elements are stored: tells full from empty

int enqueue(int v) {
    if (count == CAP) {
        printf("enqueue %d: full\\n", v);
        return 0;
    }
    buf[tail] = v;
    tail = (tail + 1) % CAP;  // step forward, wrapping from CAP-1 back to 0
    count++;
    return 1;
}

int dequeue(int *out) {
    if (count == 0) {
        printf("dequeue: empty\\n");
        return 0;
    }
    *out = buf[head];
    head = (head + 1) % CAP;
    count--;
    return 1;
}

void show(void) {
    printf("head=%d tail=%d count=%d:", head, tail, count);
    for (int i = 0; i < count; i++) {
        printf(" %d", buf[(head + i) % CAP]);   // walk from the oldest element
    }
    printf("\\n");
}

int main(void) {
    int v;
    enqueue(10);
    enqueue(20);
    enqueue(30);
    show();
    dequeue(&v);
    printf("dequeued %d\\n", v);
    dequeue(&v);
    printf("dequeued %d\\n", v);
    enqueue(40);              // stored at index 3; tail wraps from 3 to 0
    enqueue(50);              // stored at index 0, in front of head
    enqueue(60);
    show();
    enqueue(70);              // 4 elements stored: full
    while (dequeue(&v)) {
        printf("dequeued %d\\n", v);
    }
    show();
    return 0;
}
` },
    internals: [
      'The element at position i (counting from the oldest) lives at buf[(head + i) % CAP]. show() uses this to print in queue order even when the data wraps around the end of the array.',
      'tail is always (head + count) % CAP, so a ring could store just head and count. Keeping all three is redundant but makes the code easier to read.',
      'Division is relatively slow on CPUs. When CAP is a power of two, `(i + 1) % CAP` can be written `(i + 1) & (CAP - 1)`, a single AND. The Linux kernel\'s kfifo rounds its size up to a power of two for this reason, and lets its in/out counters run freely, masking them only when indexing.',
      'With one producer and one consumer, a ring buffer can work without locks: only the producer writes tail and only the consumer writes head. This is how many NIC drivers and logging systems pass data between CPUs (memory ordering, Module 13).',
      'A queue can also be a linked list with a head and a tail pointer: enqueue appends at the tail, dequeue removes at the head, both O(1). It grows without limit, but each item costs a malloc.',
      'A bounded queue must decide what to do when full: refuse the new item (as here), block the producer until there is room, or overwrite the oldest item (common for logs and audio).',
    ],
    experiments: [
      'In the lab, enqueue 8 values, then dequeue 3 and enqueue 3 more. Watch tail wrap from 7 to 0 and the new values fill the freed slots.',
      'In the lab, fill the ring and note that head equals tail; empty it and note that head equals tail again. Which field tells the two states apart?',
      'In the program, change CAP to 8 and predict where 50 is stored now.',
      'Rewrite the program with the one-empty-slot convention (no count). How many values fit with CAP 4?',
      'Add a function `int peek_front(int *out)` that returns the oldest element without removing it.',
    ],
    debug: {
      brief: 'Four values go into a ring buffer with four slots, but then the queue claims to be empty and nothing comes out. Step it and watch head and tail.',
      code: `#include <stdio.h>

#define CAP 4

int buf[CAP];
int head = 0;                 // next element to dequeue
int tail = 0;                 // next free slot

int is_empty(void) { return head == tail; }

void enqueue(int v) {
    buf[tail] = v;
    tail = (tail + 1) % CAP;
}

int dequeue(void) {
    int v = buf[head];
    head = (head + 1) % CAP;
    return v;
}

int main(void) {
    for (int v = 1; v <= CAP; v++) {   // the ring has CAP slots, so CAP values fit... right?
        enqueue(v);
    }
    printf("after %d enqueues: empty=%d\\n", CAP, is_empty());
    while (!is_empty()) {
        printf("dequeued %d\\n", dequeue());
    }
    printf("done\\n");
    return 0;
}
`,
      hint: 'What are head and tail after the fourth enqueue? What were they before the first one?',
      rootCause: 'After CAP enqueues, tail has gone all the way around and is back at 0, equal to head. With only head and tail, "completely full" and "empty" look identical, and is_empty() says 1. The four values are still in buf but can never be dequeued.',
      fix: 'Track a count (empty when count == 0, full when count == CAP) and refuse enqueue when full, or keep one slot empty: full when (tail + 1) % CAP == head, so at most CAP - 1 items are stored.',
    },
    quiz: [
      { q: 'CAP is 8 and tail is 7. After one enqueue, what is tail?', code: `tail = (tail + 1) % CAP;`, options: ['8', '0', '1', '7'], answer: 1, explain: '(7 + 1) % 8 = 0: the index wraps to the start of the array.' },
      { q: 'A ring buffer with CAP 8 uses the "one empty slot" convention (no count). How many items can it hold at most?', options: ['8', '7', '9', '4'], answer: 1, explain: 'One slot always stays empty, so full is reached at CAP - 1 = 7 items.' },
      { q: 'CAP is 8, head is 6 and count is 3. Which array indexes hold the queue\'s items, oldest first?', options: ['6, 7, 8', '6, 7, 0', '3, 4, 5', '0, 1, 2'], answer: 1, explain: '(6 + 0) % 8 = 6, (6 + 1) % 8 = 7, (6 + 2) % 8 = 0. tail is (6 + 3) % 8 = 1.' },
      { q: 'Why is the naive array queue (head and tail only move right, no wrapping) a problem?', options: ['Dequeue is O(n)', 'Slots freed by dequeue are never reused, so it reports full while mostly empty', 'It is LIFO instead of FIFO', 'It cannot store negative numbers'], answer: 1, explain: 'Without wrapping, head only moves away from slot 0, and the space behind it is lost.' },
      { q: 'Breadth-first search explores a graph level by level. Which structure holds the nodes waiting to be visited?', options: ['A stack', 'A queue', 'A sorted array', 'A doubly linked list with a sentinel, used as a stack'], answer: 1, explain: 'Nodes found first must be visited first, which is FIFO. Using a stack instead gives depth-first search.' },
    ],
    practical: { task: 'Run the program. What is tail in the second show() line (after enqueue(60))?', accept: ['2'], hint: '40 went to index 3, 50 to index 0, 60 to index 1.', explain: 'After storing 60 at index 1, tail moves to 2. head is also 2 because the queue is full: count is what tells you so.' },
    revisitedIn: ['m7-deque', 'm7-bfs'],
  }),

  L({
    id: 'm7-deque', title: 'Deques: double-ended queues',
    summary: 'push and pop at both ends of a ring buffer, the negative-modulo trap, and the sliding-window maximum.',
    prerequisites: ['m7-queue'],
    intro: [
      'A **deque** (pronounced "deck", short for double-ended queue) allows push and pop at **both ends**: push_front, push_back, pop_front and pop_back, all O(1). It generalizes both previous lessons.',
      'Use only push_back and pop_back and it is a **stack**. Use push_back and pop_front and it is a **queue**. That is why many libraries provide one deque type and build stacks and queues on top of it.',
      'The ring buffer from m7-queue extends naturally. Keep head (the index of the front element) and count. The back element is at `(head + count - 1) % CAP`. push_back writes at `(head + count) % CAP`. push_front moves head one step BACKWARDS around the circle and writes there.',
      'Moving backwards hides a trap. In C, `%` takes the sign of the left operand, so `(0 - 1) % 8` is **−1**, not 7. Writing to dq[−1] is out of bounds. The fix is to add CAP before taking the remainder: `(head + CAP - 1) % CAP` is 7 when head is 0.',
      'A classic deque algorithm is the **sliding-window maximum**: for every window of k consecutive values, report the largest. The deque holds indexes whose values decrease from front to back. For each new value, pop from the back every index whose value is not larger (it can never be a maximum again), push the new index, and pop from the front any index that has slid out of the window. The front is always the current maximum. Every index is pushed and popped at most once, so the whole scan is O(n) instead of O(n × k). Network rate monitors and stream processing use this kind of windowed computation.',
    ],
    terms: [
      { term: 'Deque', meaning: 'Double-ended queue: insertion and removal at both the front and the back.' },
      { term: 'push_front / push_back', meaning: 'Add at the front / at the back.' },
      { term: 'pop_front / pop_back', meaning: 'Remove from the front / from the back.' },
      { term: 'Sliding window', meaning: 'A range of k consecutive elements that moves forward one element at a time.' },
      { term: 'Monotonic deque', meaning: 'A deque kept in increasing or decreasing order of value, as in the sliding-window maximum.' },
    ],
    lab: { id: 'stackqueue', props: { mode: 'deque' }, caption: 'The same ring buffer of capacity 8, now with push and pop at both the front and the back. Push at the front from an empty ring and watch head wrap backwards from 0 to 7; push at the back and watch the other end move forward.' },
    program: { note: 'Runs in the simulator. Step push_front(10) and watch head go from 0 to 7. In the sliding-window loop, watch the deque of indexes: values behind a bigger new value are popped from the back.', code: `#include <stdio.h>

#define CAP 8

int dq[CAP];
int head = 0;                 // index of the front element
int count = 0;                // number of elements stored

// The back element lives at (head + count - 1) % CAP.
int push_back(int v) {
    if (count == CAP) return 0;
    dq[(head + count) % CAP] = v;
    count++;
    return 1;
}

int push_front(int v) {
    if (count == CAP) return 0;
    head = (head + CAP - 1) % CAP;   // step back one slot; + CAP keeps it non-negative
    dq[head] = v;
    count++;
    return 1;
}

int pop_front(void) {             // callers check count > 0 first
    int v = dq[head];
    head = (head + 1) % CAP;
    count--;
    return v;
}

int pop_back(void) {
    count--;
    return dq[(head + count) % CAP];
}

int front(void) { return dq[head]; }
int back(void)  { return dq[(head + count - 1) % CAP]; }

int main(void) {
    push_back(20);
    push_back(30);
    push_front(10);               // head wraps from 0 to 7
    printf("head=%d count=%d front=%d back=%d\\n", head, count, front(), back());
    int a = pop_back();
    int b = pop_front();
    printf("pop_back=%d pop_front=%d, left: %d\\n", a, b, front());
    pop_front();

    // Sliding-window maximum: the largest value in every window of 3.
    // The deque holds INDEXES whose values decrease from front to back.
    int x[8] = {4, 2, 12, 3, 8, 7, 1, 5};
    int k = 3;
    printf("window max:");
    for (int i = 0; i < 8; i++) {
        if (count > 0 && front() <= i - k) {
            pop_front();                          // front index slid out of the window
        }
        while (count > 0 && x[back()] <= x[i]) {
            pop_back();                           // smaller values can never be a maximum again
        }
        push_back(i);
        if (i >= k - 1) {
            printf(" %d", x[front()]);
        }
    }
    printf("\\n");
    return 0;
}
` },
    internals: [
      'C99 and later define integer division to truncate toward zero, so a % b has the sign of a. (head - 1) % CAP is negative when head is 0. Adding CAP first keeps the left operand non-negative: (head + CAP - 1) % CAP.',
      'With a power-of-two CAP, `(head - 1) & (CAP - 1)` also works: in two\'s complement, -1 & 7 is 7. The mask trick wraps correctly in both directions.',
      'This deque stores head and count instead of head and tail, so full (count == CAP) and empty (count == 0) are never confused, exactly as in m7-queue.',
      'pop_front and pop_back here do not check for underflow; the callers check count first. A library would check inside, or document the precondition clearly.',
      'In the sliding-window loop, the values stored in the deque are indexes, not values. Indexes are needed to know when the front has left the window (front() <= i - k).',
      'A deque could also be built as a doubly linked list with a sentinel (m7-dlist): every operation is O(1), but each item needs a malloc and two pointers. The ring is faster and smaller when a bound on the size is known.',
    ],
    experiments: [
      'In the lab, push at the front three times on an empty ring and watch head move 0 → 7 → 6 → 5.',
      'In the lab, use the deque as a stack (push and pop at the back only), then as a queue (push at the back, pop at the front).',
      'In the program, change k to 2 and predict the window maximums before running.',
      'Change the sliding-window code to compute the minimum instead (which comparison changes?).',
      'Replace `(head + CAP - 1) % CAP` with `(head - 1) % CAP` and step push_front(10) to see head become -1.',
    ],
    debug: {
      brief: 'After one push_front on an empty deque, head is -1. Step it and watch head.',
      code: `#include <stdio.h>

#define CAP 8

int dq[CAP];
int head = 0;                 // index of the front element
int count = 0;

int push_front(int v) {
    if (count == CAP) return 0;
    head = (head - 1) % CAP;  // step back one slot, wrapping around
    dq[head] = v;
    count++;
    return 1;
}

int main(void) {
    push_front(10);
    printf("head=%d front=%d\\n", head, dq[head]);
    return 0;
}
`,
      hint: 'What does C give for (0 - 1) % 8?',
      rootCause: 'In C the remainder takes the sign of the dividend: (0 - 1) % 8 == -1. head becomes -1, and dq[head] writes outside the array, which is undefined behavior. It does not wrap to 7 as intended.',
      fix: 'head = (head + CAP - 1) % CAP; keeps the left operand non-negative, so 0 wraps to 7.',
    },
    quiz: [
      { q: 'What does this print in C?', code: `printf("%d\\n", (0 - 1) % 8);`, options: ['7', '-1', '1', '0'], answer: 1, explain: 'C\'s % keeps the sign of the left operand. This is why push_front adds CAP before taking the remainder.' },
      { q: 'Which pair of deque operations makes it behave as a queue (FIFO)?', options: ['push_back and pop_back', 'push_back and pop_front', 'push_front and pop_front', 'pop_front and pop_back'], answer: 1, explain: 'Items enter at the back and leave from the front, in arrival order. push_back + pop_back would be a stack.' },
      { q: 'CAP is 8, head is 0 and count is 0. After push_front(5) using head = (head + CAP - 1) % CAP, what is head?', options: ['0', '1', '7', '-1'], answer: 2, explain: '(0 + 8 - 1) % 8 = 7. The front element is at index 7, and the back element ((7 + 1 - 1) % 8) is the same slot.' },
      { q: 'What does the sliding-window maximum give for the values 1 3 2 5 4 with k = 2?', options: ['3 3 5 5', '3 2 5 4', '1 3 2 5', '3 5 5 5'], answer: 0, explain: 'Windows: [1 3] → 3, [3 2] → 3, [2 5] → 5, [5 4] → 5.' },
      { q: 'Why is the deque-based sliding-window maximum O(n) rather than O(n × k)?', options: ['Because k is a constant', 'Each index is pushed once and popped at most once, so all deque work adds up to at most 2n operations', 'Because the deque is sorted with binary search', 'It is not: it is O(n log n)'], answer: 1, explain: 'The inner while loop may run several times for one i, but across the whole scan it cannot pop more items than were pushed.' },
    ],
    practical: { task: 'Run the program. What does the window max line print? (just the numbers, separated by spaces)', accept: ['12 12 12 8 8 7', 'window max: 12 12 12 8 8 7'], hint: 'The windows are [4 2 12], [2 12 3], [12 3 8], [3 8 7], [8 7 1], [7 1 5].', explain: 'The maximums of the six windows are 12, 12, 12, 8, 8 and 7.' },
    revisitedIn: ['m7-bfs'],
  }),
];
