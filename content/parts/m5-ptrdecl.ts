import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 5, status: 'ready' });

// m5-ptrdecl split into three one-idea parts: read and write a pointer declaration, give every pointer
// a value before use, and say with const what may change.
export const parts: Lesson[] = [
  L({
    id: 'm5-ptrdecl.1', title: 'Declare a pointer',
    summary: 'A pointer declaration names the type of the object it points to. The * belongs to each name separately.',
    prerequisites: ['m5-addrof'],
    intro: [
      'A pointer declaration says what the pointer points AT. `int *ip;` declares a pointer to int, `char *cp;` a pointer to char, `long *lp;` a pointer to long. This pointed-to type is the **pointee type**. It decides how many bytes `*ip` reads and what they mean: a char * reads one byte, an int * four.',
      'The pointers themselves are all the same size: 8 bytes on x86-64 Linux, because every one holds a 64-bit address. `sizeof ip` is 8, while `sizeof *ip` is the size of the int it points to, 4.',
      '**The star belongs to the name, not to the type keyword.** The name together with its * (or [ ]) is a **declarator**. `int *r, n;` has two declarators, *r and n: r is an `int *`, but n is a plain `int`. To declare two pointers, write the star twice: `int *r, *s;`. Many style guides write one declaration per line, with the star next to the name.',
    ],
    terms: [
      { term: 'Pointee type', meaning: 'The type of the object a pointer points to: int in int *p.' },
      { term: 'Declarator', meaning: 'The part of a declaration with the name and the * (or [ ]) that builds the type around it. In int *r, n; the declarators are *r and n.' },
      { term: 'char *', meaning: 'Pointer to char: *cp reads or writes one byte.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    int speed = 100;
    char grade = 'A';
    int *ip = &speed;        // pointer to int
    char *cp = &grade;       // pointer to char
    int *r, n;               // careful: r is int *, but n is a plain int
    r = &speed;
    n = 7;

    printf("*ip = %d, *cp = %c, *r = %d, n = %d\\n", *ip, *cp, *r, n);
    printf("sizeof ip = %zu, sizeof cp = %zu\\n", sizeof ip, sizeof cp);
    printf("sizeof *ip = %zu, sizeof *cp = %zu\\n", sizeof *ip, sizeof *cp);
    printf("sizeof r = %zu, sizeof n = %zu\\n", sizeof r, sizeof n);
    return 0;
}
`, note: 'In the Variables panel, compare the types: ip and r are int *, cp is char *, and n is a plain int. The size lines show that every pointer is 8 bytes, while *ip is 4 bytes (an int) and *cp is 1 byte (a char).' },
    internals: [
      '**Declare.** C declarations mirror how the name is used: `int *ip;` says "*ip is an int". That is why the * goes with the name: in `int *r, n;`, *r is an int, and so is n.',
      '**Check.** The compiler checks pointer types. Storing a `char *` into an `int *` without a cast draws "assignment to \'int *\' from incompatible pointer type \'char *\'" from gcc (gcc 14 makes it an error), because *p would then read 4 bytes where only 1 belongs to the char.',
      '**Load and store.** In memory a pointer is just 8 bytes holding an address; nothing in those bytes says what it points to. The pointee type exists only in the compiler, which uses it to pick the right load or store size: 4 bytes for `*ip`, 1 byte for `*cp`.',
    ],
    experiments: [
      'Example 1: `long big = 5; long *lp = &big;` then `printf("%zu %zu\\n", sizeof lp, sizeof *lp);` prints `8 8` on x86-64 Linux with gcc: an 8-byte pointer to an 8-byte long.',
      'Example 2: `char c = \'z\'; char *cp = &c;` then `printf("%zu %zu\\n", sizeof cp, sizeof *cp);` prints `8 1`. The pointer is 8 bytes; the char it points to is 1.',
      'Example 3: `int *a, *b;` declares two pointers. `int *a, b;` declares one pointer and one int. With the second form, `b = &x;` draws a gcc warning, "makes integer from pointer without a cast".',
      'Change `int *r, n;` to `int *r, *n;`, then fix the rest of the program so it compiles again.',
    ],
    debug: {
      brief: 'This program does not compile. The programmer thought both names on line 5 were pointers. Find the mistake.',
      code: `#include <stdio.h>

int main(void) {
    int mtu = 9100;
    int *first, second;
    first = &mtu;
    second = &mtu;
    printf("%d %d\\n", *first, *second);
    return 0;
}
`,
      hint: 'Which names on line 5 have a * of their own?',
      rootCause: 'In int *first, second; only first has a star, so second is a plain int. gcc warns on second = &mtu; ("makes integer from pointer without a cast") and stops at *second: "invalid type argument of unary \'*\' (have \'int\')".',
      fix: 'int *first, *second;   (or one declaration per line)',
    },
    quiz: [
      { q: 'What is the type of b in `int *a, b;`?', options: ['int', 'int *', 'int **', 'a compile error'], answer: 0, explain: 'The * applies to a only.' },
      { q: 'On x86-64 Linux with gcc, what is sizeof(char *)?', options: ['8', '1', '4', 'It depends on the char it points to'], answer: 0, explain: 'Every object pointer holds a 64-bit address, whatever it points to.' },
      { q: 'What does this print on x86-64 Linux with gcc?', code: 'int x = 1;\nint *p = &x;\nprintf("%zu %zu\\n", sizeof p, sizeof *p);', options: ['8 4', '4 8', '8 8', '4 4'], answer: 0, explain: 'p is a pointer (8 bytes); *p is the int it points to (4 bytes).' },
      { q: 'Which declaration makes both p and q pointers to int?', options: ['int *p, *q;', 'int *p, q;', 'int p, *q;', 'int* p, q;'], answer: 0, explain: 'Each name needs its own *. int* p, q; still makes q a plain int.' },
    ],
    practical: { task: 'Run the program. What does it print for sizeof cp (just the number)?', accept: ['8', '8 bytes'], hint: 'Look at the second line.', explain: 'cp points to a 1-byte char, but the pointer itself holds a 64-bit address: 8 bytes.' },
  }),

  L({
    id: 'm5-ptrdecl.2', title: 'Initialize a pointer',
    summary: 'A pointer must hold the address of an object, or NULL, before it is used. A local pointer with no initializer holds an indeterminate value.',
    prerequisites: ['m5-ptrdecl.1'],
    intro: [
      'A pointer declared inside a function without an initializer is an **uninitialized pointer**, like any other local. Its 8 bytes are leftovers, so it holds some unknown address: a "wild" pointer. Reading or writing through it is undefined behaviour. It may crash, or silently change some other variable.',
      'So **give every pointer a value when you declare it**: the address of an object (`int *p = &speed;`), or **NULL** if there is nothing to point at yet. A pointer equal to NULL is a **null pointer**: it points to no object at all. You can test for it: `if (q != NULL)`.',
      'A null pointer is safe to store, copy and compare, but not to dereference. On Linux, `*q` with q equal to NULL ends the program with SIGSEGV. That at least makes the bug visible at once.',
    ],
    terms: [
      { term: 'Uninitialized pointer', meaning: 'A pointer whose value was never set: its contents are indeterminate (a "wild" pointer).' },
      { term: 'NULL', meaning: 'A null pointer constant, defined in <stddef.h> and <stdio.h> among others. A pointer equal to it points to no object.' },
      { term: 'Null pointer', meaning: 'A pointer value that compares unequal to the address of every object.' },
    ],
    program: { code: `#include <stdio.h>

int *global_p;               // a global: starts as a null pointer

int main(void) {
    int speed = 100;
    int *p = &speed;         // initialized with an object's address
    int *q = NULL;           // initialized to "points nowhere", on purpose

    printf("*p = %d\\n", *p);
    printf("q == NULL: %d\\n", q == NULL);
    printf("global_p == NULL: %d\\n", global_p == NULL);

    q = &speed;              // now q has an object to point at
    if (q != NULL) {
        printf("*q = %d\\n", *q);
    }
    return 0;
}
`, note: 'Step it: p shows an arrow to speed at once, while q is shown as NULL until q = &speed runs. global_p was never assigned and still compares equal to NULL, because globals start zeroed. The if checks q before using *q.' },
    internals: [
      '**Start-up.** Global and static pointers without an initializer start as null pointers, because static storage is zero-initialized before main runs. Local pointers get no such treatment: their bytes are whatever an earlier call left in that stack slot.',
      '**Compile.** gcc -Wall can warn "\'p\' is used uninitialized", but it does not catch every case (for example when the pointer is set only on some paths). Initializing every pointer is the reliable defence.',
      '**Representation.** The standard does not say a null pointer is all-zero bits, but on x86-64 Linux it is: the 8 bytes are 00. Writing `if (p)` is the same test as `if (p != NULL)`.',
      '**Fault.** Linux never maps page 0, so a NULL dereference faults.',
    ],
    experiments: [
      'Example 1: `int *p;` inside main, then `*p = 5;` is undefined behaviour. p holds leftover bytes, so the 5 goes to an unknown address. The simulator stops, and gcc -Wall warns "\'p\' is used uninitialized".',
      'Example 2: `int *q = NULL;` then `printf("%d\\n", q == NULL);` prints `1`. Comparing a null pointer is fine; only `*q` is forbidden.',
      'Example 3: `int *g;` written outside every function, then `printf("%d\\n", g == NULL);` inside main prints `1`. Globals start zeroed, and a zeroed pointer is a null pointer on x86-64 Linux.',
      'Remove the initializer of q (write `int *q;`) and step. What does the Variables panel show for q, and what does the simulator say at q == NULL?',
    ],
    debug: {
      brief: 'The counter works sometimes and crashes other times. The simulator stops at the first *count. Find the cause.',
      code: `#include <stdio.h>

int main(void) {
    int *count;            // declared, never pointed anywhere
    *count = 0;
    for (int i = 0; i < 3; i++) {
        *count = *count + 1;
    }
    printf("count = %d\\n", *count);
    return 0;
}
`,
      hint: 'Where does count point before the first *count = 0?',
      rootCause: 'count is an uninitialized local pointer, so its value is leftover stack bytes. *count = 0 writes to an unknown address: undefined behaviour. gcc -Wall warns "\'count\' is used uninitialized". In one real test (gcc 13, -O0) the leftover value happened to be a valid stack address and the program even printed 3, silently overwriting other data; in other builds it crashes.',
      fix: 'Give the pointer an object first: int n = 0; int *count = &n; (or simply use an int).',
    },
    quiz: [
      { q: 'A local `int *p;` is declared and never assigned. What does it hold?', options: ['An indeterminate value: leftover bytes', 'NULL', '0', 'The address of p'], answer: 0, explain: 'Local variables are not initialized automatically.' },
      { q: 'A global `int *g;` has no initializer. What is g when main starts?', options: ['A null pointer', 'Indeterminate', 'The address of main', 'It does not compile'], answer: 0, explain: 'Objects with static storage are zero-initialized; for a pointer that means a null pointer.' },
      { q: 'q is NULL. Which of these is undefined behaviour?', options: ['*q = 1;', 'q == NULL', 'int *r = q;', 'q = &x;'], answer: 0, explain: 'A null pointer may be compared, copied and reassigned, but never dereferenced.' },
      { q: 'Which test is the same as `if (p != NULL)`?', options: ['if (p)', 'if (*p)', 'if (!p)', 'if (&p)'], answer: 0, explain: 'A pointer used as a condition is true when it is not null. if (*p) tests the pointee instead.' },
    ],
    practical: { task: 'Run the program. What does the line for global_p print?', accept: ['global_p == null: 1', '1'], hint: 'Globals start zeroed.', explain: 'global_p was never assigned, so it is still a null pointer and the comparison is true: 1.' },
  }),

  L({
    id: 'm5-ptrdecl.3', title: 'Pointer to const',
    summary: 'const can protect the pointee (const int *p), the pointer itself (int *const p), or both.',
    prerequisites: ['m5-ptrdecl.2'],
    intro: [
      'A pointer involves two things that might change: the address stored in the pointer, and the object at that address. The qualifier **const** locks one of them. **Where you write const decides what it locks.**',
      'const int *p is a **pointer to const int**. With `const int *ro`, you may not write `*ro = 5;`, but you may point ro somewhere else. Use it for a pointer that only reads.',
      'int *const p is a **const pointer** to int. `int *const fixed` always points at the same int, but you may write `*fixed = 5;`. `const int *const both` locks both.',
      'To read such a declaration, start at the name and go right to left. `int *const fixed` is "fixed is a const pointer to int". `const int *ro` is "ro is a pointer to an int that is const".',
    ],
    terms: [
      { term: 'const', meaning: 'A qualifier meaning "may not be modified through this name"; the compiler enforces it.' },
      { term: 'const int *p', meaning: 'Pointer to const int: the pointee cannot be modified through p; p itself can change.' },
      { term: 'int *const p', meaning: 'Const pointer to int: p cannot be re-pointed; *p can be modified.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    int speed = 100;
    int mtu = 9100;

    const int *ro = &speed;   // pointer to const int: *ro = 5 would not compile
    printf("*ro = %d\\n", *ro);
    ro = &mtu;                // allowed: ro itself is not const
    printf("*ro = %d\\n", *ro);

    int *const fixed = &mtu;  // const pointer: fixed = &speed would not compile
    *fixed = 1500;            // allowed: the int itself is not const
    printf("mtu = %d, *ro = %d\\n", mtu, *ro);

    speed = 120;              // speed is still writable by its own name
    printf("speed = %d\\n", speed);
    return 0;
}
`, note: 'Watch ro\'s arrow move from speed to mtu: a pointer to const may be re-pointed. Then *fixed = 1500 changes mtu, and *ro, which points at mtu too, now reads 1500. const on ro did not freeze mtu; it only stops writes through ro.' },
    internals: [
      '**Compile time only.** const is checked when the program is compiled. `*ro = 5;` draws "error: assignment of read-only location \'*ro\'", and `fixed = &speed;` draws "error: assignment of read-only variable \'fixed\'". The compiled program contains no extra checks.',
      '**A promise, not a lock.** A pointer to const does not make the object read-only. speed can still change through its own name, or through another, non-const pointer. It is a promise that this one pointer will only read.',
      '**Conversions.** Converting an `int *` to a `const int *` is automatic: adding a promise is safe. The other way needs a cast. Writing through it to an object that was DEFINED const, such as `const int limit = 5;`, is undefined behaviour.',
    ],
    experiments: [
      'Example 1: `const int *ro = &speed;` then `*ro = 5;` does not compile. gcc says "assignment of read-only location \'*ro\'". Reading `*ro` is fine.',
      'Example 2: `int *const fixed = &mtu;` then `*fixed = 1500;` compiles and changes mtu. `fixed = &speed;` does not compile: "assignment of read-only variable \'fixed\'".',
      'Example 3: `const int *const both = &speed;` then both `*both = 1;` and `both = &mtu;` are rejected. Only reading `*both` is allowed.',
      'Add `int *w = &speed; *w = 130;` after the last printf, then print *ro. Which int does ro point at, and did the write through w change it?',
    ],
    debug: {
      brief: 'The programmer wanted a pointer that can move from low to high but must never change the numbers. gcc rejects line 8, and the simulator stops there. Fix the declaration, not the use.',
      code: `#include <stdio.h>

int main(void) {
    int low = 4;
    int high = 9;
    int *const cur = &low;      // meant: "I will only read through cur"
    printf("%d\\n", *cur);
    cur = &high;
    printf("%d\\n", *cur);
    return 0;
}
`,
      hint: 'Read int *const cur right to left. What does it lock: the pointer or the int?',
      rootCause: 'int *const cur is a const POINTER: it may never be re-pointed, so cur = &high is rejected ("assignment of read-only variable \'cur\'"). The intent, "read only, but free to move", is a pointer to const.',
      fix: 'const int *cur = &low;   // the ints are read-only through cur; cur can move',
    },
    quiz: [
      { q: 'Given `const int *p = &x;`, which line does NOT compile?', options: ['*p = 3;', 'p = &y;', 'int v = *p;', 'p = NULL;'], answer: 0, explain: 'The pointee is const through p; p itself can change.' },
      { q: 'Given `int *const p = &x;`, which line does NOT compile?', options: ['p = &y;', '*p = 3;', 'int v = *p;', '*p = *p + 1;'], answer: 0, explain: 'p is a const pointer: it cannot be re-pointed, but the int it points to can be written.' },
      { q: 'What does this print?', code: 'int x = 1;\nconst int *ro = &x;\nx = 2;\nprintf("%d\\n", *ro);', options: ['2', '1', 'It does not compile', 'Undefined'], answer: 0, explain: 'x itself is not const; ro only promises not to write. Reading *ro sees the new value 2.' },
      { q: 'How do you read `int *const p`?', options: ['p is a const pointer to int', 'p is a pointer to const int', 'p is a const int', 'p is a pointer to a const pointer'], answer: 0, explain: 'Start at the name and go right to left: p is const, a pointer, to int.' },
    ],
    practical: { task: 'Run the program. What does the line starting with mtu print?', accept: ['mtu = 1500, *ro = 1500', 'mtu=1500, *ro=1500', '1500'], hint: 'ro was re-pointed at mtu before *fixed = 1500 ran.', explain: 'fixed and ro both point at mtu, so after *fixed = 1500 both mtu and *ro are 1500.' },
  }),
];
