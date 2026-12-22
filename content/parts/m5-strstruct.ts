import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 5, status: 'ready' });

// m5-strstruct split into 2 one-idea lessons: walking strings through char pointers, then structs through pointers.
export const parts: Lesson[] = [
  L({
    id: 'm5-strstruct.1', title: 'String pointer',
    summary: 'A char pointer walks a string up to its \\0. A pointer to a string literal is not the same as a char array.',
    prerequisites: ['m5-arrays', 'm3-strings', 'm3-struct'],
    intro: [
      'A C string is a char array that ends with a `\'\\0\'` byte, the **terminating null**. Code usually handles a string through a `char *` that points at its first character, and walks it with `p++` until `*p == \'\\0\'`. That is all `strlen` does: the length is how far the pointer moved.',
      '**char array vs char pointer**: there are two very different ways to "have a string". `char buf[] = "Ethernet4";` creates an **array** of 10 bytes and copies the text into it: you may change it. `const char *lit = "Ethernet0";` creates a **pointer** to the **string literal** itself, which is stored in read-only memory.',
      '**Writing to a string literal is undefined behaviour.** For historical reasons a literal has type `char[]` in C, so `char *s = "eth0";` compiles, and the compiler does not stop a later write through s. Declare pointers to literals as `const char *` and it will.',
    ],
    terms: [
      { term: 'String literal', meaning: 'Text in double quotes in the source. It is stored once, in read-only data, for the whole run of the program.' },
      { term: 'char array vs char pointer', meaning: 'char a[] = "x" is a modifiable copy; const char *p = "x" points at the literal itself.' },
      { term: 'Terminating null', meaning: 'The \\0 byte that ends every C string.' },
    ],
    program: { code: `#include <stdio.h>

// count characters by walking a char pointer up to the '\\0'
size_t my_strlen(const char *s) {
    const char *p = s;
    while (*p != '\\0') {
        p++;
    }
    return (size_t)(p - s);
}

int main(void) {
    const char *lit = "Ethernet0";   // pointer to a string literal (read-only)
    char buf[] = "Ethernet4";        // an array: a writable copy
    buf[8] = '8';
    printf("%s has %zu chars\\n", lit, my_strlen(lit));
    printf("buf = %s\\n", buf);
    printf("sizeof buf = %zu, sizeof lit = %zu\\n", sizeof buf, sizeof lit);
    printf("from lit + 5: %s\\n", lit + 5);
    return 0;
}
`, note: 'Step into my_strlen and watch p move one char at a time until it reaches the \\0; p - s is then 9. buf is a writable copy, so buf[8] = \'8\' is fine. sizeof buf is the whole array (9 chars + \\0 = 10); sizeof lit is just a pointer (8 on x86-64). lit + 5 is a pointer into the middle of the string, and %s prints from there to the \\0.' },
    internals: [
      '**Literal.** gcc places string literals in the .rodata section, which Linux maps read-only. A write to it makes the CPU fault, and the kernel sends SIGSEGV. Identical literals may be merged into one copy, so two pointers to "eth0" can compare equal; the standard allows this but does not require it.',
      '**Array.** char buf[] = "Ethernet4" is an ordinary local array: the compiler copies the 10 bytes into the stack frame when the declaration runs.',
      '**Walk.** Walking a string assumes the \\0 is there. A char array filled without one makes strlen and printf("%s") run past the end of the array: a buffer over-read.',
    ],
    experiments: [
      'Example 1: `const char *s = "vlan100"; const char *t = s; while (*t != \'\\0\') t++;` leaves t - s equal to 7, the number of characters before the \\0.',
      'Example 2: `char a[] = "port";` gives sizeof a == 5: four characters plus the \\0. `const char *q = "port";` gives sizeof q == 8 on x86-64 Linux with gcc, the size of a pointer.',
      'Example 3: `char b[] = "eth0"; char *c = b; c[0] = \'E\';` then `printf("%s\\n", b);` prints `Eth0`. c points into the writable array b, so writing through it is fine.',
    ],
    debug: { brief: 'shout() should upper-case "eth0" in place, but on Linux the program dies with a segmentation fault before printing anything.', code: `#include <stdio.h>

void shout(char *s) {
    for (char *p = s; *p != '\\0'; p++)
        if (*p >= 'a' && *p <= 'z')
            *p = *p - 'a' + 'A';      /* modify the string in place */
}

int main(void) {
    char *name = "eth0";               /* points at a string literal */
    shout(name);
    printf("%s\\n", name);
    return 0;
}
`, hint: 'Where does name point? Is that memory writable?', rootCause: 'name points at the string literal "eth0", which gcc puts in .rodata, mapped read-only. The first write *p = ... faults: SIGSEGV (the simulator stops there too). Modifying a string literal is undefined behaviour; gcc does not warn because the literal has type char[] in C.', fix: 'Make a writable copy: char name[] = "eth0"; (and declare pointers to literals as const char * so the compiler catches such writes).' },
    quiz: [
      { q: 'char *s = "hi"; s[0] = \'H\'; is…', options: ['Undefined behaviour (typically SIGSEGV on Linux)', 'Fine', 'A compile error', 'Fine only with -O2'], answer: 0, explain: 'String literals must not be modified. It compiles, because the literal has type char[] in C.' },
      { q: 'char a[] = "port"; sizeof a is…', options: ['5', '4', '8', '6'], answer: 0, explain: '4 characters plus the \\0.' },
      { q: 'What does this print?', code: `const char *s = "vlan100";\nprintf("%s\\n", s + 4);`, options: ['100', 'vlan', 'vlan100', '0'], answer: 0, explain: 's + 4 points at the \'1\'; %s prints from there up to the \\0.' },
      { q: 'Which declaration gives you a string you may modify?', options: ['char a[] = "eth0";', 'char *a = "eth0";', 'const char *a = "eth0";', 'const char a[] = "eth0";'], answer: 0, explain: 'Only the non-const array is a writable copy. The pointers point at the read-only literal, and a const array cannot be written.' },
    ],
    practical: { task: 'Change lit to "Ethernet12" and run. What does the first line print?', accept: ['ethernet12 has 10 chars'], hint: 'Count the characters before the \\0.', explain: 'my_strlen walks 10 characters before it reaches the \\0, so it returns 10.' },
  }),

  L({
    id: 'm5-strstruct.2', title: 'Structure pointer',
    summary: 'Reach a struct\'s members through a pointer with ->, so functions can change the caller\'s struct without copying it.',
    prerequisites: ['m5-strstruct.1'],
    intro: [
      'Structs are usually handled through pointers. A pointer is 8 bytes on x86-64, while passing a struct by value copies all of it. And only through a pointer can a function change the caller\'s struct.',
      'For `struct port *pt`, the member is `(*pt).speed`: follow the pointer, then pick the member. The parentheses are needed, because `.` binds tighter than `*`. This is so common that C has a shorthand, the arrow ->: p->m means exactly (*p).m. So `pt->speed` is `(*pt).speed`.',
      'A struct may contain a pointer to its own type, such as `struct port *peer`. That makes it a **self-referential struct**: each one can hold the address of another, which is how linked lists, trees and graphs are built. Chains such as `pa->peer->peer->name` follow one pointer per arrow.',
    ],
    terms: [
      { term: '->', meaning: 'Member access through a pointer: p->m is (*p).m.' },
      { term: 'Self-referential struct', meaning: 'A struct with a member that points to the same struct type.' },
    ],
    program: { code: `#include <stdio.h>

struct port {
    char name[16];
    int  speed;          // Mb/s
    struct port *peer;   // a pointer to another struct of the same type
};

// takes a pointer, so it changes the caller's struct (and no copy is made)
void set_speed(struct port *pt, int mbps) {
    pt->speed = mbps;    // pt->speed is (*pt).speed
}

int main(void) {
    struct port a = { "Ethernet0", 0, NULL };
    struct port b = { "Ethernet4", 0, NULL };
    a.peer = &b;
    b.peer = &a;
    struct port *pa = &a;
    set_speed(pa, 100000);
    set_speed(pa->peer, 25000);
    printf("%s: %d\\n", pa->name, pa->speed);
    printf("peer %s: %d\\n", pa->peer->name, (*pa->peer).speed);
    printf("back again: %s\\n", pa->peer->peer->name);
    printf("sizeof(struct port) = %zu, sizeof pa = %zu\\n", sizeof(struct port), sizeof pa);
    return 0;
}
`, note: 'Watch the pointer diagram: pa → a, a.peer → b, b.peer → a. set_speed receives an address, so pt->speed = ... changes main\'s struct. pa->peer->name and (*pa->peer).speed are two spellings of the same kind of access. pa->peer->peer goes to b and back to a. The struct is 32 bytes; the pointer to it is 8.' },
    internals: [
      '**Layout.** Member offsets are fixed at compile time. sizeof(struct port) is 32 on x86-64 Linux with gcc: 16 bytes of name, 4 of speed, 4 bytes of padding so that the 8-byte pointer peer starts at a multiple of 8, then 8 for peer. So name is at 0, speed at 16 and peer at 24.',
      '**Access.** -> compiles to "load the pointer, add the member\'s offset, access". pt->speed is the int 16 bytes after the address in pt.',
      '**Pass.** Passing a struct by value is legal and copies every byte. Passing const struct port * gives the low cost of a pointer plus a compile-time promise not to modify the struct.',
    ],
    experiments: [
      'Example 1: `struct p { int x; }; struct p v = {3}; struct p *q = &v; q->x = 8;` then `printf("%d\\n", v.x);` prints `8`. q->x is v.x reached through the pointer.',
      'Example 2: `*q.x` does not compile. `.` binds tighter than `*`, so it means *(q.x), and q is a pointer, not a struct. Write (*q).x or q->x.',
      'Example 3: with a.peer = &b and b.peer = &a, `a.peer->peer == &a` is true (1). Two arrows lead back to the start.',
    ],
    debug: { brief: 'set_speed should set a\'s speed to 100000, but the program prints `Ethernet0: 0`.', code: `#include <stdio.h>

struct port {
    char name[16];
    int  speed;
};

void set_speed(struct port pt, int mbps) {
    pt.speed = mbps;
}

int main(void) {
    struct port a = { "Ethernet0", 0 };
    set_speed(a, 100000);
    printf("%s: %d\\n", a.name, a.speed);
    return 0;
}
`, hint: 'What does set_speed receive: main\'s struct, or something else?', rootCause: 'The struct is passed by value: set_speed gets a copy of a and changes the copy, which disappears when the function returns. main\'s a.speed stays 0. gcc -Wextra warns "parameter \'pt\' set but not used".', fix: 'Pass a pointer: void set_speed(struct port *pt, int mbps) { pt->speed = mbps; } and call set_speed(&a, 100000);' },
    quiz: [
      { q: 'struct p { int x; }; struct p v; struct p *q = &v; Which expression is v.x?', options: ['q->x', 'q.x', '*q.x', '&q->x'], answer: 0, explain: 'q->x is (*q).x. *q.x parses as *(q.x), which is an error.' },
      { q: 'Why do functions usually take struct port * rather than struct port?', options: ['No copy is made, and the function can change the caller\'s struct', 'Structs cannot be passed by value in C', 'A pointer argument checks the members\' types', 'It makes the struct smaller'], answer: 0, explain: 'Passing by value is legal but copies the whole struct, and changes affect only the copy.' },
      { q: 'With a.peer = &b; b.peer = &a; struct port *pa = &a;, which struct is pa->peer->peer?', options: ['a', 'b', 'Neither: it is NULL', 'It does not compile'], answer: 0, explain: 'pa → a, a.peer → b, b.peer → a.' },
    ],
    practical: { task: 'Run the program. What does it print for sizeof(struct port)?', accept: ['32'], hint: 'Look at the last line.', explain: '16 bytes of name, 4 of speed, 4 of padding so the 8-byte pointer is 8-aligned, then 8 for peer: 32.' },
  }),
];
