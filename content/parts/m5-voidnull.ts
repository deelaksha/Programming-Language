import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 5, status: 'ready' });

// m5-voidnull split into 4 one-idea lessons: the null pointer, void *, double pointers, triple pointers.
export const parts: Lesson[] = [
  L({
    id: 'm5-voidnull.1', title: 'Null pointer',
    summary: 'A null pointer points to no object. Check for it before you dereference.',
    prerequisites: ['m5-ptrarith', 'm3-functions'],
    intro: [
      'Sometimes a pointer has nothing to point at. C has a special value for that: the **null pointer**. It is an arrow to nowhere: it points to no object, and it compares unequal to the address of every object.',
      'You write it with **NULL**, a macro from `<stdio.h>` and other standard headers. `int *m = NULL;` means "m points nowhere yet". Functions return NULL to mean "nothing found" or "failed": a search over an empty array has no answer to point at.',
      'To **dereference** a pointer is to read or write through it with `*`. **Before you dereference a pointer that might be null, compare it**: `if (m != NULL) { ... *m ... }`. Dereferencing a null pointer is **undefined behaviour**. On Linux it normally kills the program with a segmentation fault (SIGSEGV).',
    ],
    terms: [
      { term: 'Null pointer', meaning: 'A pointer value that points to no object. It compares equal to NULL.' },
      { term: 'NULL', meaning: 'A null pointer constant, defined in <stdio.h>, <stddef.h> and other headers.' },
      { term: 'Dereference', meaning: 'Use *p to reach the object p points to.' },
      { term: 'Segmentation fault (SIGSEGV)', meaning: 'The signal Linux sends a process that touches memory it may not use; it ends the program.' },
    ],
    program: { code: `#include <stdio.h>

// returns a pointer to the largest element, or NULL if there is none
int *find_max(int *a, int n) {
    if (n <= 0) {
        return NULL;                // "no answer"
    }
    int *best = a;
    for (int i = 1; i < n; i++) {
        if (a[i] > *best) {
            best = &a[i];
        }
    }
    return best;
}

int main(void) {
    int v[4] = {7, 42, 3, 19};
    int *m = find_max(v, 4);
    int *none = find_max(v, 0);
    if (m != NULL) {
        printf("max = %d\\n", *m);
    }
    if (none == NULL) {
        printf("empty array: no max\\n");
    }
    return 0;
}
`, note: 'find_max answers with a pointer to the element, or with NULL when the array is empty. Step both calls: m gets an arrow to v[1], none gets no arrow. main compares each pointer with NULL before it uses *, so the empty case never dereferences anything.' },
    internals: [
      '**Source.** glibc defines NULL as ((void *)0) in C. The integer constant 0 used where a pointer is expected is also a null pointer constant, so p == 0 and !p both test for null.',
      '**Compile.** Because the behaviour is undefined, the compiler may assume a pointer you dereference is not null, and remove later NULL checks on it. Check first, then dereference.',
      '**Run.** On x86-64 Linux a null pointer is the address 0 (all bits zero). The lowest pages of every process are never mapped (the kernel setting vm.mmap_min_addr, typically 65536, keeps them unmappable). So a load or store through NULL makes the CPU raise a page fault, and the kernel sends SIGSEGV.',
    ],
    experiments: [
      'Example 1: `int *p = NULL;` then `printf("%d\\n", p == NULL);` prints `1`. The comparison is safe: it looks at the pointer, not at the memory it would point to.',
      'Example 2: `int x = 5; int *p = &x;` then `printf("%d\\n", p != NULL);` prints `1`. A pointer to a real object is never equal to NULL.',
      'Example 3: `int *p = NULL; if (p != NULL) printf("%d\\n", *p);` prints nothing. The test fails, so *p never runs. Without the test, *p would be undefined behaviour (SIGSEGV on Linux).',
    ],
    debug: { brief: 'The program should report that there is no maximum yet, but it crashes with a segmentation fault at the printf line.', code: `#include <stdio.h>

int *find_max(int *a, int n) {
    if (n <= 0) {
        return NULL;
    }
    int *best = a;
    for (int i = 1; i < n; i++) {
        if (a[i] > *best) best = &a[i];
    }
    return best;
}

int main(void) {
    int v[4] = {7, 42, 3, 19};
    int count = 0;                 /* no readings yet */
    int *m = find_max(v, count);
    printf("max = %d\\n", *m);
    return 0;
}
`, hint: 'What does find_max return when count is 0?', rootCause: 'With count 0, find_max returns NULL, and main dereferences it with *m. Dereferencing a null pointer is undefined behaviour; on Linux the page at address 0 is not mapped, so the program gets SIGSEGV (the simulator stops there).', fix: 'Check before using it: if (m != NULL) printf("max = %d\\n", *m); else printf("no readings\\n");' },
    quiz: [
      { q: 'What does a null pointer point to?', options: ['No object', 'The first byte of memory, which holds 0', 'The value 0 stored somewhere in the program', 'The last object that was freed'], answer: 0, explain: 'A null pointer points to no object at all. That is why reading through it is undefined.' },
      { q: 'What does this print?', code: `int *p = NULL;\nprintf("%d\\n", p == NULL);`, options: ['1', '0', 'Nothing: it crashes', 'It does not compile'], answer: 0, explain: 'Comparing a pointer does not dereference it, so it is safe. p is null, so the comparison is true: 1.' },
      { q: 'What happens when this runs?', code: `int *p = NULL;\nint x = *p;`, options: ['Undefined behaviour (on Linux, typically SIGSEGV)', 'x becomes 0', 'x becomes 1', 'A compile error'], answer: 0, explain: 'It compiles, but dereferencing a null pointer is undefined behaviour. On x86-64 Linux address 0 is not mapped, so it normally ends in a segmentation fault.' },
    ],
    practical: { task: 'In the program, change find_max(v, 0) to find_max(v, 2) and run. What does the program print?', accept: ['max = 42', 'max=42'], hint: 'With n = 2, is none still NULL?', explain: 'none now points at the larger of v[0] and v[1], so it is not NULL and the second message is not printed. Only max = 42 appears.' },
  }),

  L({
    id: 'm5-voidnull.2', title: 'Generic object pointer',
    summary: 'A void * can hold the address of any object. Convert it to a real type before you use it.',
    prerequisites: ['m5-voidnull.1'],
    intro: [
      'A void * is the **generic object pointer**: it can hold the address of an object of any type. C converts it to and from any other object pointer type without a cast: `void *g = &k;` and `int *ip = g;` both compile.',
      'A `void *` is an address with the label torn off. It says nothing about the object it points to: not its type, not its size. So **you cannot dereference it or do arithmetic on it** in standard C (`*g` is an error). Convert it to a concrete pointer type first.',
      'That is how **generic code** works. A function that takes `const void *data` and a byte count `n` can accept any object. Inside, it views the object as bytes through an unsigned char *. The caller must pass the right size, because the pointer does not carry one.',
    ],
    terms: [
      { term: 'void *', meaning: 'Pointer to an object of unknown type. Converts implicitly to and from other object pointer types.' },
      { term: 'Generic code', meaning: 'Code that works on objects of any type, usually by taking a void * plus a size.' },
      { term: 'unsigned char *', meaning: 'The type used to look at any object byte by byte.' },
    ],
    program: { code: `#include <stdio.h>

// a void * can hold the address of any object; n says how many bytes it has
void dump(const void *data, int n) {
    const unsigned char *b = data;   // view the object as bytes
    for (int i = 0; i < n; i++) {
        printf("%02x ", b[i]);
    }
    printf("\\n");
}

int main(void) {
    int k = 258;
    short s = 1;
    char c = 'A';
    dump(&k, 4);
    dump(&s, 2);
    dump(&c, 1);
    void *g = &k;                    // no cast needed
    int *ip = g;                     // and none on the way back
    printf("*ip = %d, same address: %d\\n", *ip, ip == &k);
    return 0;
}
`, note: 'One function, dump, takes an int, a short and a char: the void * parameter accepts any address. %02x prints each byte as two hex digits. 258 is 0x102, and x86-64 is little-endian, so k\'s bytes are 02 01 00 00. The last lines store &k in a void * and convert it back to int * without a cast; the pointer still compares equal to &k.' },
    internals: [
      '**Store.** A void * holds an address like any other object pointer: 8 bytes on x86-64 Linux.',
      '**Convert.** Converting between void * and int * does not change the address, only the type the compiler uses for it.',
      '**Library.** Standard library functions that work on any type use void *. malloc returns one, memcpy and memset take them, and qsort takes a void * to the array plus the element size.',
      '**Edge cases.** Details (optional): gcc accepts arithmetic on void * as an extension, treating the size as 1; -Wpedantic warns about it. C++ needs a cast to convert void * to another pointer type; C does not. Function pointers are not object pointers, and ISO C does not define converting them to void *.',
    ],
    experiments: [
      'Example 1: `int x = 7; void *g = &x; int *p = g; printf("%d\\n", *p);` prints `7`. The address goes into the void * and comes out unchanged.',
      'Example 2: `short s = 0x0102; dump(&s, 2);` prints `02 01`. On little-endian x86-64 the low byte comes first.',
      'Example 3: `void *g = &x; printf("%d\\n", *g);` does not compile. gcc reports "dereferencing \'void *\' pointer" and "invalid use of void expression": the compiler does not know what type of object is there.',
    ],
    debug: { brief: 'zero() is meant to clear k to 0, but the program prints `k = 256`.', code: `#include <stdio.h>

// set n bytes of any object to 0
void zero(void *data, int n) {
    unsigned char *b = data;
    for (int i = 0; i < n; i++) {
        b[i] = 0;
    }
}

int main(void) {
    int k = 258;
    zero(&k, 1);                   /* clear k */
    printf("k = %d\\n", k);
    return 0;
}
`, hint: 'How many bytes does k have, and how many does zero clear?', rootCause: 'A void * carries no size: zero clears exactly the n bytes it is told to. k is 4 bytes (02 01 00 00); clearing only the first leaves 00 01 00 00, which is 0x100 = 256.', fix: 'Pass the object\'s size: zero(&k, sizeof k);' },
    quiz: [
      { q: 'Which line is NOT valid C?', options: ['void *v = &x; int y = *v;', 'void *v = &x;', 'int *p = v;', 'v = NULL;'], answer: 0, explain: 'A void * cannot be dereferenced; convert it to int * first.' },
      { q: 'Why do generic functions such as memset take a size as well as a void *?', options: ['A void * does not say how big the object is', 'A void * can only point to one byte', 'Without a size the call does not compile', 'The size is needed to convert the pointer'], answer: 0, explain: 'void * means "address of an object of unknown type", so the size must come from somewhere else.' },
      { q: 'What does dump(&k, 4) print for int k = 258 on x86-64 Linux with gcc?', options: ['02 01 00 00', '00 00 01 02', '258', '01 02 00 00'], answer: 0, explain: '258 is 0x00000102, stored least significant byte first: 02 01 00 00.' },
    ],
    practical: { task: 'Change int k = 258; to int k = 255; and run. What does dump(&k, 4) print?', accept: ['ff 00 00 00', 'ff000000'], hint: '255 is 0xff.', explain: '255 is 0x000000ff; the low byte ff comes first on little-endian x86-64.' },
  }),

  L({
    id: 'm5-voidnull.3', title: 'Double pointer',
    summary: 'A pointer to a pointer lets a function change the caller\'s pointer.',
    prerequisites: ['m5-voidnull.2'],
    intro: [
      'A pointer is a variable too, so it has an address. `int **pp = &m;` declares a **pointer to a pointer to int**. `*pp` is m itself, and `**pp` is the int that m points to. Each `*` follows one arrow. The general form, for any type T, is the double pointer (T **).',
      'The main use: letting a function change a pointer that belongs to its caller. C uses **pass by value** for every argument. A function that receives `int *out` gets a copy of the pointer, and assigning to out changes only the copy. **To change the caller\'s pointer, pass its address** (`&m`, type `int **`) and assign through it: `*out = ...`.',
      'A parameter used this way is an **out-parameter**: the function stores its result there for the caller to read.',
    ],
    terms: [
      { term: 'Double pointer (T **)', meaning: 'A pointer whose pointee is itself a pointer.' },
      { term: 'Out-parameter', meaning: 'A pointer parameter through which a function stores a result for the caller.' },
      { term: 'Pass by value', meaning: 'C copies each argument into the parameter; the function works on the copy.' },
    ],
    program: { code: `#include <stdio.h>

int *find_max(int *a, int n) {
    int *best = a;
    for (int i = 1; i < n; i++) {
        if (a[i] > *best) {
            best = &a[i];
        }
    }
    return best;
}

// int ** lets a function change the CALLER'S pointer
void pick_max(int *a, int n, int **out) {
    *out = find_max(a, n);
}

int main(void) {
    int v[4] = {7, 42, 3, 19};
    int *m = NULL;
    pick_max(v, 4, &m);
    int **pp = &m;                 // pointer to pointer to int
    printf("*m = %d, **pp = %d\\n", *m, **pp);
    printf("m points at v[1]: %d\\n", m == &v[1]);
    return 0;
}
`, note: 'Step into pick_max: out holds the address of main\'s m, so *out = ... stores into m itself. Back in main, m now points at v[1]. pp points at m, so **pp follows two arrows (pp to m, m to v[1]) and reads 42.' },
    internals: [
      '**Call.** out is an ordinary 8-byte parameter holding the address of m.',
      '**Store.** `*out = ...` is a store to that address, which is where main keeps m.',
      '**Load.** Each * is one memory load: `**pp` loads m from pp\'s target, then loads the int from m\'s target.',
      '**Other uses.** Other common uses of a pointer to a pointer: an array of strings (`char **argv` in main), a table of rows, and list code that edits a "next" pointer in place.',
    ],
    experiments: [
      'Example 1: `int x = 1; int *p = &x; int **pp = &p; **pp = 5;` sets x to 5: pp to p, p to x.',
      'Example 2: `int a = 3, b = 4; int *q = &a; int **qq = &q; *qq = &b; **qq = 9;` leaves a at 3 and sets b to 9. *qq = &b changed q, so the next store went to b.',
      'Example 3: `sizeof(int *)` and `sizeof(int **)` are both 8 on x86-64 Linux with gcc. Every object pointer is 8 bytes, however many levels it has.',
    ],
    debug: { brief: 'pick_max should store a pointer to the largest element in m, but m stays NULL and the program crashes at printf.', code: `#include <stdio.h>

int *find_max(int *a, int n) {
    int *best = a;
    for (int i = 1; i < n; i++) {
        if (a[i] > *best) best = &a[i];
    }
    return best;
}

// meant to store the answer in the caller's pointer
void pick_max(int *a, int n, int *out) {
    out = find_max(a, n);
}

int main(void) {
    int v[4] = {7, 42, 3, 19};
    int *m = NULL;
    pick_max(v, 4, m);
    printf("max = %d\\n", *m);
    return 0;
}
`, hint: 'C passes every argument by value. What does out = ... change?', rootCause: 'pick_max receives a copy of m (NULL). Assigning out = ... changes only that copy; main\'s m stays NULL, and *m dereferences a null pointer (SIGSEGV; the simulator stops there). gcc -Wextra warns "parameter \'out\' set but not used".', fix: 'Pass the address of the pointer: void pick_max(int *a, int n, int **out) { *out = find_max(a, n); } and call pick_max(v, 4, &m).' },
    quiz: [
      { q: 'What is x after this runs?', code: `int x = 1;\nint *p = &x;\nint **pp = &p;\n**pp = 5;`, options: ['5', '1', 'The address of p', 'Undefined'], answer: 0, explain: '**pp follows two arrows: pp to p, p to x. The store goes to x.' },
      { q: 'A function must make the caller\'s char *s point to a different string. Which parameter type does it need?', options: ['char **', 'char *', 'char', 'void'], answer: 0, explain: 'To change a pointer in the caller, the function needs the pointer\'s address: a char **.' },
      { q: 'What does this print?', code: `int a = 3, b = 4;\nint *q = &a;\nint **qq = &q;\n*qq = &b;\n**qq = 9;\nprintf("%d %d\\n", a, b);`, options: ['3 9', '9 4', '9 9', '3 4'], answer: 0, explain: '*qq = &b makes q point at b, so **qq = 9 stores into b. a is untouched.' },
    ],
    practical: { task: 'Change v to {7, 42, 3, 99} and run. What does the first line print?', accept: ['*m = 99, **pp = 99', '*m=99, **pp=99'], hint: 'Which element is now the largest?', explain: 'find_max now returns &v[3], pick_max stores it in m, and both *m and **pp read 99.' },
  }),

  L({
    id: 'm5-voidnull.4', title: 'Triple pointer',
    summary: 'A triple pointer adds one more arrow. The number of stars you write picks which level you reach.',
    prerequisites: ['m5-voidnull.3'],
    intro: [
      'The pattern does not stop at two. `int ***ppp = &pp;` is a **pointer to a pointer to a pointer to int**. With x, p = &x, pp = &p and ppp = &pp there is a chain of arrows: ppp → pp → p → x. For any type T, this is the triple pointer (T ***).',
      'Each arrow is one **level of indirection**. **The number of stars in an expression says how many arrows to follow.** `***ppp` follows all three and reaches x. `**ppp` stops at p, a pointer: assigning to it makes p point somewhere else. `*ppp` stops at pp.',
      'Triple pointers are rare. They appear when a function must change a caller\'s `T **`, for example a function that sets a caller\'s `char **` list. If you need more levels than that, a struct or a typedef is usually clearer.',
    ],
    terms: [
      { term: 'Triple pointer (T ***)', meaning: 'A pointer to a pointer to a pointer to T.' },
      { term: 'Level of indirection', meaning: 'How many arrows must be followed to reach the final object; each * follows one.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    int x = 1;
    int y = 2;
    int *p = &x;
    int **pp = &p;
    int ***ppp = &pp;              // pointer to pointer to pointer to int
    printf("***ppp = %d\\n", ***ppp);
    ***ppp = 10;                   // three arrows: ppp -> pp -> p -> x
    printf("x = %d\\n", x);
    **ppp = &y;                    // two arrows: changes p itself
    printf("*p = %d, p points at y: %d\\n", *p, p == &y);
    printf("x is still %d\\n", x);
    return 0;
}
`, note: 'Follow the arrows in the pointer diagram. ***ppp = 10 reaches x. **ppp = &y stops one level earlier, at p, and redirects it to y; x keeps 10. The type tells you which level you are at: ***ppp is an int, **ppp is an int *.' },
    internals: [
      '**Compile.** Every level is just an 8-byte pointer variable on x86-64 Linux. The stars in the type are how the compiler knows what each load produces.',
      '**Run.** `***ppp = 10` needs three memory accesses: load pp\'s address from ppp, load p\'s value from pp, then store 10 at the address held in p.',
      '**Cost.** Data structures with many levels of pointers are slower than flat arrays. Each load depends on the one before it, and each can miss the cache.',
    ],
    experiments: [
      'Example 1: `int x = 7; int *p = &x; int **pp = &p; int ***ppp = &pp; ***ppp += 1;` makes x 8.',
      'Example 2: in the same chain, `**ppp` has type int * and is p itself, so `**ppp == &x` is true (1).',
      'Example 3: `int ****p4 = &ppp; ****p4 = 3;` sets x to 3. Four stars follow four arrows: p4 → ppp → pp → p → x.',
    ],
    debug: { brief: 'The program is meant to make p point at y and leave x at 1, but it prints `x = 2`.', code: `#include <stdio.h>

int main(void) {
    int x = 1;
    int y = 2;
    int *p = &x;
    int **pp = &p;
    int ***ppp = &pp;
    ***ppp = y;                    /* meant: make p point at y */
    printf("*p = %d\\n", *p);
    printf("x = %d\\n", x);
    return 0;
}
`, hint: 'Count the arrows. Where does ***ppp end up?', rootCause: '***ppp follows all three arrows and reaches x, so ***ppp = y copies the value 2 into x. p still points at x, which is why *p also prints 2. To change p, stop one level earlier: **ppp is p.', fix: '**ppp = &y;' },
    quiz: [
      { q: 'With int ***ppp = &pp; int **pp = &p; int *p = &x;, what type is **ppp?', options: ['int *', 'int', 'int **', 'int ***'], answer: 0, explain: 'Each * removes one level: ***ppp is int, so **ppp is int * (it is p).' },
      { q: 'What does this print?', code: `int x = 7;\nint *p = &x;\nint **pp = &p;\nint ***ppp = &pp;\n***ppp += 1;\nprintf("%d\\n", x);`, options: ['8', '7', '1', 'Undefined'], answer: 0, explain: '***ppp is x, so += 1 makes it 8.' },
      { q: 'How many bytes is an int *** on x86-64 Linux with gcc?', options: ['8', '24', '4', '12'], answer: 0, explain: 'Every object pointer is 8 bytes on x86-64, whatever it points to.' },
    ],
    practical: { task: 'In the program, change ***ppp = 10; to ***ppp = 50; and run. What does the last line print?', accept: ['x is still 50', '50'], hint: 'Redirecting p does not change x.', explain: '***ppp = 50 stores into x. **ppp = &y only moves p, so x keeps 50.' },
  }),
];
