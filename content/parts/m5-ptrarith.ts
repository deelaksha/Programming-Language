import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 5, status: 'ready' });

// m5-ptrarith split into three one-idea parts: moving by elements, the one-past-the-end position,
// and subtracting pointers.
export const parts: Lesson[] = [
  L({
    id: 'm5-ptrarith.1', title: 'Move by elements',
    summary: 'p + k moves k ELEMENTS, not k bytes. The compiler multiplies k by the size of the pointed-to type.',
    prerequisites: ['m5-ptrdecl', 'm3-arrays'],
    intro: [
      'A pointer into an array is a finger on one element. **Pointer arithmetic** moves the finger: if p points to `a[i]`, then `p + k` points to `a[i + k]`. **p + k moves k elements, not k bytes.** The compiler multiplies k by the element size for you; this is called **scaling**. For an `int *` the size is 4, so `p + 3` is 12 bytes further on.',
      '`p++` moves p to the next element and `p--` to the previous one. `p += 3` moves it three elements on. `*(p + 2)` reads the element two places after the one p points to, and `p[2]` means exactly the same thing: p[k] is shorthand for *(p + k).',
      'Because the step is one element, the same `+ 1` moves a different number of bytes for different types: 1 byte for a `char *`, 2 for a `short *`, 4 for an `int *`, 8 for a `long *`. To move in single bytes, use a `char *`.',
      'All of this is allowed only while the pointer stays inside the array. The next part shows exactly where the edge is.',
    ],
    terms: [
      { term: 'Pointer arithmetic', meaning: 'Adding an integer to a pointer, or subtracting one from it, to move it along an array.' },
      { term: 'Scaling', meaning: 'The multiplication by the element size (sizeof the pointee type) that the compiler performs in p + k.' },
      { term: 'p[k]', meaning: 'Defined as *(p + k): the element k places after the one p points to.' },
    ],
    lab: { id: 'm5-ptrarith', props: { type: 'int', n: 5, k: 3 }, caption: 'Choose the element type (char, short, int, long, double, a pointer or a struct) and k, keeping k inside the array. Step p + k: see the scaling k × sizeof and the resulting byte address, with the same + k on a char * for comparison.' },
    program: { code: `#include <stdio.h>

int main(void) {
    int ports[5] = {1, 2, 49, 50, 52};
    int *p = ports;               // same as &ports[0]

    printf("*(p + 2) = %d, p[2] = %d\\n", *(p + 2), p[2]);
    p++;                          // one int further: now at ports[1]
    printf("after p++: *p = %d\\n", *p);
    p += 3;                       // three ints further: now at ports[4]
    printf("after p += 3: *p = %d\\n", *p);

    short s[4] = {7, 8, 9, 10};
    short *sp = s;
    sp += 2;                      // two shorts further = 4 bytes
    printf("*sp = %d\\n", *sp);
    return 0;
}
`, note: 'Open the Memory tab and watch p\'s arrow jump one whole int (4 bytes) at p++ and three ints (12 bytes) at p += 3. sp += 2 moves only 4 bytes, because a short is 2 bytes. The source never mentions a byte count: the compiler scales by the element type.' },
    internals: [
      '**Source.** C defines `a[i]` as `*(a + i)`, so indexing IS pointer arithmetic.',
      '**Compile.** For an `int *p`, p + k becomes one instruction such as `lea rax, [rdx + rcx*4]`: x86-64 addressing can scale by 1, 2, 4 or 8 for free. For element sizes it cannot scale directly (12 bytes for a struct of three ints), the compiler multiplies (with imul, or a shift and an add) and then adds. The source still only says `p + k`.',
      '**No size, no step.** Details (optional): `void *` has no element size, so ISO C forbids arithmetic on it. gcc allows it as an extension (treating the size as 1) and warns only with -Wpointer-arith or -pedantic. Portable code converts to `char *` first.',
    ],
    experiments: [
      'Example 1: a `double *d` points at address 0x1000. `d + 2` is 0x1010, because 2 × sizeof(double) = 2 × 8 = 16 = 0x10 bytes.',
      'Example 2: a `short *s` points at 0x2000. After `s++`, s is 0x2002: a short is 2 bytes, so the next element is 2 bytes further.',
      'Example 3: `int a[4] = {5, 6, 7, 8}; int *p = a;` then `printf("%d %d\\n", *(p + 3), p[3]);` prints `8 8`. Both spellings are the same access to a[3].',
      'In the lab, pick `long` with k = 2, then `char` with the same k. How many bytes does each one move?',
    ],
    debug: {
      brief: 'The programmer wants the third element, 49, and "skips 2 ints" by counting bytes. A real run prints a garbage number, and the simulator warns that the read is outside every live object. Find the mistake.',
      code: `#include <stdio.h>

int main(void) {
    int ports[8] = {1, 2, 49, 50, 52, 53, 54, 55};
    int *p = ports;
    int *third = p + 2 * sizeof(int);   // meant: 2 ints further, at ports[2]
    printf("third = %d\\n", *third);
    return 0;
}
`,
      hint: 'p + k already multiplies k by 4. What is k here?',
      rootCause: '2 * sizeof(int) is 8, and p + 8 moves 8 ELEMENTS (32 bytes), not 8 bytes. That is one past the end of ports[8], so *third reads outside the array: undefined behaviour.',
      fix: 'int *third = p + 2;   // the compiler scales by sizeof(int) itself',
    },
    quiz: [
      { q: 'double *d points to 0x1000. What is d + 2?', options: ['0x1010', '0x1002', '0x1008', '0x1020'], answer: 0, explain: 'sizeof(double) is 8, so 2 × 8 = 16 = 0x10.' },
      { q: 'short *s points to 0x2000. After s++, s is…', options: ['0x2002', '0x2001', '0x2004', '0x2008'], answer: 0, explain: 'A short is 2 bytes.' },
      { q: 'What does this print?', code: 'int a[5] = {10, 20, 30, 40, 50};\nint *p = a + 1;\nprintf("%d\\n", *(p + 2));', options: ['40', '30', '20', '12'], answer: 0, explain: 'p points to a[1]; p + 2 points to a[3], which holds 40.' },
      { q: 'For an int *p, which expression means the same as p[3]?', options: ['*(p + 3)', '*p + 3', '*(p + 12)', '&p + 3'], answer: 0, explain: 'p[k] is defined as *(p + k). *p + 3 adds 3 to the value, and p + 12 moves 12 elements.' },
    ],
    practical: { task: 'Run the program. What does the line after p += 3 print?', accept: ['after p += 3: *p = 52', '52'], hint: 'p was at ports[1]; three more ints takes it to ports[4].', explain: 'p points to ports[4] after p++ and p += 3, and ports[4] is 52.' },
  }),

  L({
    id: 'm5-ptrarith.2', title: 'One-past boundary',
    summary: 'A pointer may point to any element, or to one past the last element. The one-past pointer may be compared but never dereferenced.',
    prerequisites: ['m5-ptrarith.1'],
    intro: [
      'Pointer arithmetic is defined only inside one array object, plus one extra position: **one past the end**. For `int a[5]`, the pointers a + 0 to a + 4 point to the elements, and `a + 5` points just after the last one. Think of it as the fence post after the last plank.',
      '**The one-past pointer may be computed, stored and compared, but never dereferenced**: there is no element there. It is the usual **stop marker** for a loop. `for (q = a; q != a + 5; q++)` visits each element once and stops as soon as q reaches the end, before reading it. `q < a + 5` works the same way.',
      'Anything further is **out of bounds**. Computing `a + 6` or `a - 1` is already undefined behaviour, even if the result is never used to read memory.',
    ],
    terms: [
      { term: 'One past the end', meaning: 'The position just after an array\'s last element: valid to compute and compare, not to dereference.' },
      { term: 'Stop marker', meaning: 'A pointer a loop compares against to know when to stop, usually one past the end.' },
      { term: 'Out of bounds', meaning: 'Outside [first element, one past the end]: forming or using such a pointer is undefined behaviour.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    int ports[5] = {1, 2, 49, 50, 52};
    int *end = ports + 5;          // one past the last element: a stop marker

    int sum = 0;
    int count = 0;
    for (int *q = ports; q != end; q++) {   // stops before *end is ever read
        sum += *q;
        count++;
    }
    printf("sum = %d over %d elements\\n", sum, count);
    printf("end == ports + 5: %d\\n", end == ports + 5);
    printf("end == &ports[4] + 1: %d\\n", end == &ports[4] + 1);
    return 0;
}
`, note: 'Watch q in the pointer diagram walk across the array, one int per q++. When q reaches end, the condition q != end is false and the loop stops without reading *end. end is never dereferenced anywhere; it is only compared.' },
    internals: [
      '**The rule.** The one-past position exists so that loops like this one are valid: after the last pass, q++ must produce a pointer that can still be compared. C17 6.5.6 allows that one position and nothing further, and forbids dereferencing it.',
      '**Indexing.** Because a[i] is *(a + i), `a[5]` on an `int a[5]` dereferences the one-past position. It is out of bounds, even though `&a[5]`, which is just a + 5, may be computed.',
      '**Optimizer.** Undefined behaviour here is not hypothetical. Optimizers assume pointer arithmetic stays in bounds. A check such as `p + n < p` can be folded to false, because it could only be true after UB.',
      '**Run time.** gcc at -O0 just computes the address, so an out-of-bounds pointer usually reads or writes whatever object happens to lie next.',
    ],
    experiments: [
      'Example 1: for `int a[5];`, `int *end = a + 5;` is allowed, and so is `end == a + 5`. Only `*end` is forbidden: there is no element there.',
      'Example 2: the loop `for (int *q = a; q != a + 5; q++)` runs 5 times. q points to a[0], a[1], a[2], a[3] and a[4], then equals a + 5, and the loop stops.',
      'Example 3: `int *before = a - 1;` is undefined behaviour already at the subtraction, even if `*before` is never read. There is no "one before the start" position.',
      'Change the condition to `q != ports + 4`, and predict sum and count before running.',
    ],
    debug: {
      brief: 'The sum of {1, 2, 3, 4} should be 10, but a real run prints a different large number each time. Step to the last pass and look at where q points when *q is read. Find the off-by-one.',
      code: `#include <stdio.h>

int main(void) {
    int ports[4] = {1, 2, 3, 4};
    int *end = ports + 4;
    int sum = 0;
    for (int *q = ports; q <= end; q++) {
        sum += *q;
    }
    printf("sum = %d\\n", sum);
    return 0;
}
`,
      hint: 'How many times does the loop body run? Which element does *q read on the last pass?',
      rootCause: 'q <= end lets q reach end, the one-past-the-end pointer, and *q then reads beyond the array: undefined behaviour. A real run adds whatever lies next on the stack (two runs here printed 633538986 and 1473087882).',
      fix: 'Loop while q != end (or q < end). The one-past-the-end pointer is a stop marker, never an element.',
    },
    quiz: [
      { q: 'int a[5]; Which expression is allowed?', options: ['a + 5 (but not *(a + 5))', '*(a + 5)', 'a + 6', 'a - 1'], answer: 0, explain: 'Only the one-past-the-end pointer may be formed beyond the last element, and it may not be dereferenced.' },
      { q: 'How many times does the body run?', code: 'int a[3] = {1, 2, 3};\nint n = 0;\nfor (int *q = a; q != a + 3; q++) n++;', options: ['3', '2', '4', 'It never stops'], answer: 0, explain: 'q takes the values a, a + 1 and a + 2; at a + 3 the loop stops.' },
      { q: 'What does printf("%d\\n", a[4]); print for int a[4] = {1, 2, 3, 4};?', options: ['Undefined: a[4] is one past the end and may not be read', '4', '0', 'It does not compile'], answer: 0, explain: 'a[4] is *(a + 4), a dereference of the one-past position. It compiles, but the behaviour is undefined.' },
      { q: 'For int a[5], is `&a[5]` allowed?', options: ['Yes: it is a + 5, which may be computed but not read through', 'No: any mention of a[5] is an error', 'Only inside a loop', 'Only if a[5] was initialized'], answer: 0, explain: 'C17 defines &a[5] as a + 5 without reading the element, so it is the one-past pointer.' },
    ],
    practical: { task: 'Run the program. What does its first line print?', accept: ['sum = 154 over 5 elements', '154'], hint: '1 + 2 + 49 + 50 + 52.', explain: 'The loop visits the 5 elements and stops at end without reading it: the sum is 154.' },
  }),

  L({
    id: 'm5-ptrarith.3', title: 'Pointer differences',
    summary: 'Subtracting two pointers into the same array gives the number of elements between them, as a ptrdiff_t.',
    prerequisites: ['m5-ptrarith.2'],
    intro: [
      'If p and q point into the same array, their **pointer difference** `q - p` is the number of ELEMENTS from p to q, not the number of bytes. If p points to a[1] and q to a[4], `q - p` is 3, and `p - q` is -3.',
      'The result has type **ptrdiff_t**, a signed integer type from <stddef.h>. printf prints it with `%td`. On x86-64 Linux it is 8 bytes, the same size as a long.',
      'Pointers into the same array can also be compared with `<`, `>`, `<=` and `>=`: the one with the higher index is greater. To count bytes instead of elements, cast both pointers first, as in (char *)p. A char is 1 byte, so the difference is in bytes.',
      '**Subtracting or ordering pointers into two DIFFERENT objects is undefined behaviour.** Only `==` and `!=` work for any two pointers.',
    ],
    terms: [
      { term: 'Pointer difference', meaning: 'q - p for two pointers into the same array: the number of elements between them.' },
      { term: 'ptrdiff_t', meaning: 'The signed integer type (in <stddef.h>) of a pointer difference; printed with %td.' },
      { term: '(char *)p', meaning: 'A cast: the same address, seen as a pointer to 1-byte chars, so differences count bytes.' },
    ],
    program: { code: `#include <stdio.h>
#include <stddef.h>

int main(void) {
    int ports[5] = {1, 2, 49, 50, 52};
    int *p = &ports[1];
    int *hit = &ports[4];

    ptrdiff_t elems = hit - p;                     // counted in ints
    ptrdiff_t bytes = (char *)hit - (char *)p;     // counted in bytes
    printf("hit - p = %td elements\\n", elems);
    printf("bytes apart = %td\\n", bytes);
    printf("p - hit = %td\\n", p - hit);
    printf("p < hit: %d, hit < p: %d\\n", p < hit, hit < p);
    printf("index of hit: %td, value %d\\n", hit - ports, *hit);
    return 0;
}
`, note: 'In the Memory view, the two addresses differ by 12 bytes, yet hit - p prints 3: the difference counts ints. Seen as char * the same two addresses are 12 apart. hit - ports gives hit\'s index, because ports converts to a pointer to its first element.' },
    internals: [
      '**Subtract, then divide.** The compiler subtracts the two addresses and divides by the element size: for `int *` the byte difference is shifted right by 2. That division is exact only when both pointers point at elements of the same array, which is why the standard requires it.',
      '**Signed result.** ptrdiff_t is signed because the result can be negative. On x86-64 Linux with gcc it is `long` (8 bytes), and %td is its printf format. Printing it with %d is a mismatch that gcc -Wall reports.',
      '**The standard.** Details (optional): C17 6.5.6 defines subtraction only for pointers into the same array object (or one past it), and 6.5.8 does the same for `<` and `>`. For unrelated objects the result is undefined, even if the machine would just subtract two numbers.',
    ],
    experiments: [
      'Example 1: `int a[10]; int *p = &a[7], *q = &a[2];` then `printf("%td\\n", p - q);` prints `5`. Five elements, although the addresses are 20 bytes apart.',
      'Example 2: with the same p and q, `printf("%td\\n", q - p);` prints `-5`. ptrdiff_t is signed, so the order of the subtraction matters.',
      'Example 3: `short s[6]; short *x = &s[1], *y = &s[5];` then `printf("%td %td\\n", y - x, (char *)y - (char *)x);` prints `4 8`: four shorts, eight bytes.',
      'Make p point to ports[0] instead, and predict every line before running.',
    ],
    debug: {
      brief: 'The programmer wants the number of elements from ports[0] to hit, which is 4, but the program prints 1.',
      code: `#include <stdio.h>

int main(void) {
    int ports[5] = {1, 2, 49, 50, 52};
    int *hit = ports + 4;
    long n = (hit - ports) / sizeof(int);   // "turn bytes into elements"
    printf("n = %ld elements\\n", n);
    return 0;
}
`,
      hint: 'Is hit - ports counted in bytes or in elements?',
      rootCause: 'hit - ports is already 4 ELEMENTS: the compiler has divided by sizeof(int). Dividing again by 4 gives 4 / 4 = 1.',
      fix: 'long n = hit - ports;   (or better: ptrdiff_t n = hit - ports; printed with %td)',
    },
    quiz: [
      { q: 'int a[10]; int *p = &a[7], *q = &a[2]; What is p - q?', options: ['5', '20', '-5', '0x14'], answer: 0, explain: 'The difference is counted in elements.' },
      { q: 'Which printf format prints a ptrdiff_t?', options: ['%td', '%zu', '%p', '%c'], answer: 0, explain: 't is the length modifier for ptrdiff_t; %zu is for size_t.' },
      { q: 'What does this print?', code: 'int a[6];\nint *p = &a[1], *q = &a[4];\nprintf("%td\\n", (char *)q - (char *)p);', options: ['12', '3', '4', '-12'], answer: 0, explain: 'As char * the difference counts bytes: 3 ints × 4 bytes = 12.' },
      { q: 'int x, y; int *p = &x, *q = &y; What is the value of p < q?', options: ['Undefined: x and y are different objects', '1', '0', 'It does not compile'], answer: 0, explain: 'Ordering comparisons are defined only for pointers into the same array (or struct). Use == or != for unrelated pointers.' },
    ],
    practical: { task: 'Run the program. How many bytes apart are hit and p?', accept: ['12', '12 bytes', 'bytes apart = 12'], hint: 'hit is 3 ints after p, and each int is 4 bytes.', explain: '3 elements × 4 bytes = 12.' },
  }),
];
