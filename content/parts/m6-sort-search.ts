import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 6, status: 'ready' });

const c = String.raw; // C source below is written exactly as the learner sees it

// m6-sort-search split into 3 one-idea lessons (CURRICULUM_RESTRUCTURING.md, section 9).
export const parts: Lesson[] = [
  L({
    id: 'm6-sort-search.1', title: 'Comparator',
    summary: 'A comparator receives pointers to two elements and returns a negative number, 0 or a positive number to say which comes first.',
    prerequisites: ['m6-impl-mem', 'm6-stdlib'],
    intro: [
      'The sort and search functions in `<stdlib.h>` are each a **generic function**: they work on arrays of any element type, using addresses and sizes instead of typed values. They cannot know how to order your elements, so you hand them a **comparator**, a referee function `int cmp(const void *a, const void *b)`. Each argument points to one element.',
      '**Negative: the first comes first. 0: equal. Positive: the second comes first.** The answers must be consistent: if a < b and b < c, then a < c, and nothing may change while the sort runs. That consistency is called a **strict weak ordering**.',
      'Each argument arrives as const void *: a pointer to an unknown type that you promise not to modify through. Convert it back to your element type and read the value. For ints: `int a = *(const int *)pa;`. For an array of strings (`const char *names[]`) each element is itself a pointer, so the argument points to a pointer: `*(const char *const *)pa`, which you then pass to strcmp.',
      'Do not write `return a - b;` for ints. When a is large and b very negative, the subtraction overflows an int: undefined behaviour. The safe idiom is `return (a > b) - (a < b);`. Each comparison is 0 or 1, so the result is always -1, 0 or 1.',
    ],
    terms: [
      { term: 'Comparator', meaning: 'A function int cmp(const void *, const void *) that returns <0, 0 or >0 to say how two elements are ordered.' },
      { term: 'Generic function', meaning: 'A function that works on any element type by taking addresses and sizes instead of typed values, like qsort and bsearch.' },
      { term: 'const void *', meaning: 'A pointer to an object of unknown type that the function promises not to modify through it.' },
      { term: 'Strict weak ordering', meaning: 'The consistency a comparator must have: if a<b and b<c then a<c, and its answers must not change while it is in use.' },
    ],
    program: { code: c`#include <stdio.h>
#include <string.h>

int cmp_int(const void *pa, const void *pb) {
    int a = *(const int *)pa;          // turn the void * back into an int *
    int b = *(const int *)pb;
    return (a > b) - (a < b);          // -1, 0 or 1; never overflows
}

int cmp_str(const void *pa, const void *pb) {
    const char *a = *(const char *const *)pa;   // each element is a char *
    const char *b = *(const char *const *)pb;
    return strcmp(a, b);
}

int main(void) {
    int v[] = {2000000000, -2000000000, 7, 7};
    printf("cmp_int(v[0], v[1]) = %d\n", cmp_int(&v[0], &v[1]));
    printf("cmp_int(v[1], v[0]) = %d\n", cmp_int(&v[1], &v[0]));
    printf("cmp_int(v[2], v[3]) = %d\n", cmp_int(&v[2], &v[3]));
    const char *names[] = {"lo", "eth0"};
    printf("cmp_str(lo, eth0) > 0: %d\n", cmp_str(&names[0], &names[1]) > 0);
    return 0;
}
`, note: 'Here main calls the comparators itself, passing the addresses of two elements, exactly as the library will. 2000000000 against -2000000000 gives 1 (the first is larger), the reverse gives -1, and the two 7s give 0. The values were picked because 2000000000 - (-2000000000) would not fit in an int: comparing instead of subtracting avoids that. For strings, cmp_str dereferences once to get each char * and hands them to strcmp.' },
    internals: [
      '**Pass addresses.** A generic library function cannot receive a value of a type it does not know, but it can always pass its address, as a void *.',
      '**Convert back.** The comparator is the only code that knows the real type, so it is the one that converts the pointers back and reads the values.',
      '**Compare safely.** In `(a > b) - (a < b)` each comparison has type int and value 0 or 1. Only one can be 1, so the result is 1, -1 or 0, and no intermediate value is ever large.',
      '**Reverse.** To reverse the order, swap the arguments: `return cmp_int(pb, pa);`. Never negate a result that could be INT_MIN, and never return `a < b` alone: it is never negative, so it cannot say "a comes first".',
    ],
    experiments: [
      'Example 1: with `int x = 3, y = 9;`, `cmp_int(&x, &y)` returns -1 (3 comes first), `cmp_int(&y, &x)` returns 1, and `cmp_int(&x, &x)` returns 0.',
      'Example 2: with `const char *n[] = {"eth2", "eth10"};`, `cmp_str(&n[0], &n[1])` is positive. strcmp finds \'2\' (50) against \'1\' (49) at index 3, so "eth2" sorts after "eth10". Byte order is not number order.',
      'Example 3: a comparator for descending order, `int cmp_desc(const void *pa, const void *pb) { return cmp_int(pb, pa); }`, gives -1 for 9 against 3. The larger value now comes first.',
    ],
    debug: { brief: '3 should come before 9, so cmp(3, 9) must be negative. The program prints `cmp(3, 9) = 1` and `cmp(9, 3) = 0`.', code: c`#include <stdio.h>

// Bug hunt: 3 should come before 9, so cmp(3, 9) must be negative.
int cmp(const void *pa, const void *pb) {
    int a = *(const int *)pa;
    int b = *(const int *)pb;
    return a < b;
}

int main(void) {
    int x = 3, y = 9;
    printf("cmp(3, 9) = %d\n", cmp(&x, &y));
    printf("cmp(9, 3) = %d\n", cmp(&y, &x));
    return 0;
}
`, hint: 'Which values can `a < b` take?', rootCause: '`a < b` is 1 or 0, never negative. It answers "a is smaller" with 1, which means "a comes after b", and it says "equal" for 9 against 3. A sort using it gets wrong and inconsistent answers.', fix: 'return (a > b) - (a < b);' },
    quiz: [
      { q: 'Which comparator is correct for all int values?', options: ['return (a > b) - (a < b);', 'return a - b;', 'return a < b;', 'return a > b ? 1 : -1;'], answer: 0, explain: 'a - b can overflow. a < b never returns a negative value. The last one never returns 0 for equal values. (a > b) - (a < b) gives -1, 0 or 1.' },
      { q: 'You sort `const char *names[4]`. What does each comparator argument point to?', options: ['An element of names, which is itself a char pointer', 'The first character of a name', 'The whole array', 'A copy of the string'], answer: 0, explain: 'The library passes pointers to elements. The elements are char pointers, so the argument is a pointer to a pointer: dereference once to get the string.' },
      { q: 'With a = 2000000000 and b = -2000000000 (32-bit int), what is `a - b`?', options: ['Undefined: the true result 4000000000 does not fit in int', '4000000000', '-294967296 on every compiler', '0'], answer: 0, explain: 'Signed overflow is undefined behaviour. In practice it often wraps to a negative number, which would make the comparator say a comes first.' },
    ],
    practical: { task: 'What does cmp_int return for the elements -5 and 3, in that order? Type the number.', accept: ['-1'], hint: '(a > b) is 0 and (a < b) is 1.', explain: '0 - 1 = -1: -5 comes first.' },
  }),

  L({
    id: 'm6-sort-search.2', title: 'qsort',
    summary: 'qsort sorts an array of any type by moving bytes and asking your comparator for every decision.',
    prerequisites: ['m6-sort-search.1'],
    intro: [
      '`qsort(base, n, size, cmp)` sorts the array at base: n elements of `size` bytes each. It never looks inside the elements. It knows only their addresses (base + i·size), moves their bytes, and asks your comparator whenever it must decide which of two comes first.',
      'Passing a function name such as `cmp_int` as an argument passes its address: a **function pointer**. qsort calls it later. A function a library calls back like this is a **callback**.',
      'Two arguments are easy to get wrong. **n counts elements** (`sizeof v / sizeof v[0]`); **size is one element** (`sizeof v[0]`). And the standard does not say which algorithm qsort uses, or whether it is a **stable sort**: two elements that compare equal may end up in either order.',
    ],
    terms: [
      { term: 'Function pointer', meaning: 'The address of a function, which can be passed as an argument and called later. qsort receives the comparator this way.' },
      { term: 'Callback', meaning: 'A function you pass to a library so that the library calls it back, as qsort calls your comparator.' },
      { term: 'Stable sort', meaning: 'A sort that keeps equal elements in their original relative order. qsort is not required to be stable.' },
    ],
    lab: { id: 'm6-qsort', props: { mode: 'qsort' }, caption: 'A model sort (insertion sort, not glibc\'s algorithm) that calls a comparator for every decision. Watch each cmp(a, b) call and its return value. Then switch to the a - b comparator with the large example values and see a wrong sign produce a wrong order.' },
    program: { realOnly: true, code: c`#include <stdio.h>
#include <stdlib.h>

int cmp_int(const void *pa, const void *pb) {
    int a = *(const int *)pa;
    int b = *(const int *)pb;
    return (a > b) - (a < b);
}

int cmp_int_desc(const void *pa, const void *pb) {
    return cmp_int(pb, pa);            // swapped arguments: reverse order
}

int main(void) {
    int v[] = {42, -7, 19, 0, 2000000000, -2000000000};
    size_t n = sizeof v / sizeof v[0]; // element count, not bytes
    qsort(v, n, sizeof v[0], cmp_int);
    for (size_t i = 0; i < n; i++) printf(" %d", v[i]);
    printf("\n");
    qsort(v, n, sizeof v[0], cmp_int_desc);
    for (size_t i = 0; i < n; i++) printf(" %d", v[i]);
    printf("\n");
    return 0;
}
`, note: 'Runs for real with glibc\'s qsort. Step into qsort: gdb shows glibc calling back into cmp_int again and again, each time with pointers to two elements of v. How many calls and in which order depends on the glibc version, so do not rely on it. The large values sort correctly because cmp_int never subtracts. All values are distinct, so stability does not matter here.' },
    internals: [
      '**Move bytes.** qsort cannot use `=` on elements of unknown type. It moves each element as `size` raw bytes, much like memcpy. That is why it needs the element size and why the comparator receives pointers.',
      '**Call back.** Every comparison is a call through a function pointer, which the compiler usually cannot inline. That makes qsort slower on simple types than a sort written for one specific type.',
      '**Algorithm.** Details (optional): glibc 2.39 implements qsort as a merge sort with a temporary buffer (on the stack for small arrays, otherwise allocated), with an in-place fallback if the allocation fails. musl and the BSD libraries use other algorithms. Portable code must not depend on stability or on the number of comparisons. If equal elements must keep their order, add a tie-breaker, such as the original index, to the comparator.',
    ],
    experiments: [
      'Example 1: `int v[] = {3, 1, 2}; qsort(v, 3, sizeof v[0], cmp_int);` leaves v as 1 2 3. n is 3 elements; size is 4 bytes on x86-64 Linux.',
      'Example 2: `const char *names[] = {"eth2", "lo", "eth10", "bond0"}; qsort(names, 4, sizeof names[0], cmp_str);` gives bond0 eth10 eth2 lo. qsort moves the 8-byte pointers; the strings themselves stay where they are.',
      'Example 3: sort structs `{key, name}` by key alone, and two records with the same key may come out in either order. The standard allows it, so print or test only what the comparator fully decides.',
    ],
    debug: { brief: 'A colleague sorts `int v[6]` with `qsort(v, sizeof v, sizeof v[0], cmp_int);`. It compiles without a warning, but the reviewer says it is a serious bug. Why?', hint: 'The second argument is a count of elements. What is sizeof v?', rootCause: 'sizeof v is 24 (bytes), not 6. qsort treats the array as 24 ints and reads and writes 72 bytes past its end. That is undefined behaviour: it may corrupt other variables or crash.', fix: 'qsort(v, sizeof v / sizeof v[0], sizeof v[0], cmp_int);' },
    quiz: [
      { q: 'Does the C standard guarantee that qsort keeps two equal elements in their original order?', options: ['No, stability is not specified', 'Yes, qsort is stable', 'Only for ints', 'Only when the array is already sorted'], answer: 0, explain: 'The standard specifies neither the algorithm nor stability. If you need a stable order, add a tie-breaker to the comparator.' },
      { q: 'double d[10]; Which call sorts all of d?', options: ['qsort(d, 10, sizeof d[0], cmp_double)', 'qsort(d, sizeof d, sizeof d[0], cmp_double)', 'qsort(d, 10, sizeof d, cmp_double)', 'qsort(d, 10, 1, cmp_double)'], answer: 0, explain: 'n is the element count (10) and size is the size of one element (8 bytes). sizeof d is 80, the whole array.' },
      { q: 'Why does qsort need the size argument?', options: ['To find element i at base + i·size and move it as raw bytes', 'To check that the array is big enough', 'To choose a sorting algorithm', 'To know how many elements there are'], answer: 0, explain: 'qsort does not know the element type. With size it can compute every element\'s address and move the bytes.' },
    ],
    practical: { task: 'int v[] = {5, -2, 9, 0}; after qsort(v, 4, sizeof v[0], cmp_int_desc) from the program, what is v? Type the numbers separated by spaces.', accept: ['9 5 0 -2', '9, 5, 0, -2', '9,5,0,-2'], hint: 'cmp_int_desc puts larger values first.', explain: 'Descending order: 9 5 0 -2.' },
  }),

  L({
    id: 'm6-sort-search.3', title: 'bsearch',
    summary: 'bsearch finds a key in a sorted array by halving the range. It returns a pointer to a match, or NULL.',
    prerequisites: ['m6-sort-search.2'],
    intro: [
      '`bsearch(&key, base, n, size, cmp)` searches a **sorted** array for an element equal to the **key**, the value you are looking for. It returns a pointer to a match, or NULL if there is none. To turn the pointer into an index, subtract the array start: `hit - v`, printed with %td.',
      'It is a **binary search**, like finding a word in a dictionary: compare the key with the middle element and keep only the half where the key can be. Repeat until a match or an empty range. That is O(log n): about log₂ n comparisons, roughly 10 for 1000 elements.',
      'Two rules. **The array must be sorted in the comparator\'s order**, or the answer is meaningless. And the key is always the comparator\'s **first** argument; the array element is the second.',
    ],
    terms: [
      { term: 'Binary search', meaning: 'Searching a sorted range by comparing with its middle element and discarding the half that cannot contain the key.' },
      { term: 'Key', meaning: 'The value being searched for. bsearch receives its address.' },
      { term: '%td', meaning: 'printf conversion for ptrdiff_t, the type of a difference of two pointers.' },
      { term: 'O(log n)', meaning: 'A cost that grows with the logarithm of n: doubling the array adds only one more step.' },
    ],
    lab: { id: 'm6-qsort', props: { mode: 'bsearch' }, caption: 'bsearch mode. Choose a key and step: each comparison with the middle element either finds the key or throws away half the range. Try a key that is not in the array and watch the range become empty.' },
    program: { realOnly: true, code: c`#include <stdio.h>
#include <stdlib.h>

int cmp_int(const void *pa, const void *pb) {
    int a = *(const int *)pa;          // pa points to the key
    int b = *(const int *)pb;          // pb points to an array element
    return (a > b) - (a < b);
}

int main(void) {
    int v[] = {-7, 0, 3, 19, 42, 88, 105};   // already sorted ascending
    size_t n = sizeof v / sizeof v[0];
    int keys[] = {19, -7, 105, 5};
    for (int k = 0; k < 4; k++) {
        int *hit = bsearch(&keys[k], v, n, sizeof v[0], cmp_int);
        if (hit != NULL) {
            printf("%d: found at index %td\n", keys[k], hit - v);
        } else {
            printf("%d: not found (NULL)\n", keys[k]);
        }
    }
    return 0;
}
`, note: 'Runs for real with glibc\'s bsearch. Step into bsearch: the first call compares the key with the middle element, v[3] = 19, and returns at once. -7 and 105 are found at the two ends after a few halvings. 5 falls between 3 and 19, so the range becomes empty and bsearch returns NULL. All values are distinct, so each found index is certain.' },
    internals: [
      '**Halve.** bsearch keeps a range of candidates and compares the key with the middle one: negative means "look left", positive "look right", 0 "found". Each step halves the range, so it needs at most about log₂ n + 1 comparisons.',
      '**Match.** If several elements compare equal to the key, bsearch may return any of them. Do not assume it returns the first.',
      '**Key first.** Because the key always comes first, it may have a different type from the elements, as long as the comparator knows both. For example, the key can be a string and the elements structs whose name field is compared with it.',
    ],
    experiments: [
      'Example 1: in the array -7 0 3 19 42 88 105, searching for 42 compares with 19 (look right), then 88 (look left), then 42 (found): index 4. The exact sequence depends on how the library picks the middle, but only a few comparisons are ever needed.',
      'Example 2: searching for 5 in the same array returns NULL. Dereferencing the result without a NULL check would be undefined behaviour.',
      'Example 3: in `int v[] = {1, 4, 4, 4, 9};` searching for 4 may return the address of v[1], v[2] or v[3]. The standard promises only that the returned element compares equal to the key.',
    ],
    debug: { brief: 'After sorting v in descending order with cmp_int_desc, a program calls `bsearch(&key, v, n, sizeof v[0], cmp_int)` with the ascending comparator. For some keys it returns NULL although the value is in the array. Why?', hint: 'In which order does cmp_int expect the array to be sorted?', rootCause: 'bsearch assumes the array is sorted in the order its comparator defines. The array is descending but cmp_int describes ascending order, so "look left" and "look right" point the wrong way and the search discards the half that holds the key. The result is not meaningful, even when it happens to look right.', fix: 'Search with the same comparator used to sort: bsearch(&key, v, n, sizeof v[0], cmp_int_desc), or sort ascending first.' },
    quiz: [
      { q: 'bsearch on an array of 1000 sorted ints: about how many comparator calls at most?', options: ['10 to 11', '500', '1000', 'It depends on qsort'], answer: 0, explain: 'Binary search halves the range each time: log₂ 1000 is about 10, so at most 10 or 11 comparisons.' },
      { q: 'Which argument of the comparator does bsearch pass the key as?', options: ['Always the first', 'Always the second', 'Either one', 'The key is not passed to the comparator'], answer: 0, explain: 'The C standard says the comparator is called with the key first and an array element second.' },
      { q: 'The ascending array is -7 0 3 19 42 42. Which indexes can bsearch return for key 42?', options: ['4 or 5', 'Always 4', 'Always 5', 'NULL, because 42 appears twice'], answer: 0, explain: 'Both v[4] and v[5] compare equal to the key, and bsearch may return either one.' },
      { q: 'int *hit = bsearch(&key, v, n, sizeof v[0], cmp_int); How do you get the index of the element found?', options: ['hit - v, after checking hit != NULL', '*hit', 'hit - &key', '(int)hit'], answer: 0, explain: 'The difference of two pointers into the same array is the number of elements between them. *hit is the value, not the index.' },
    ],
    practical: { task: 'In the program\'s array -7 0 3 19 42 88 105, at which index does bsearch find the key 88?', accept: ['5'], hint: 'Count from 0.', explain: '88 is v[5], so hit - v is 5.' },
  }),
];
