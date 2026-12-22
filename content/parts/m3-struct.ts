import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

// m3-struct split into three one-idea lessons: defining a structure type, using its members,
// and how alignment adds padding.
export const parts: Lesson[] = [
  L({
    id: 'm3-struct.1', title: 'Define a structure',
    summary: 'A structure type groups named members, possibly of different types, into one object.',
    prerequisites: ['m3-arrays', 'm3-callstack'],
    intro: [
      'An array holds many values of ONE type. A **structure** groups several values of possibly DIFFERENT types under one name. Think of a form with labelled boxes: a port\'s name, its received count, its sent count.',
      '`struct packet_stats { char name[8]; int rx; int tx; };` defines a new type, `struct packet_stats`. The word after struct, packet_stats, is the structure tag. Each line inside the braces declares a **member**. **A struct definition is a blueprint: it creates no variable and uses no memory.** Note the semicolon after the closing brace.',
      'Declare a variable of the new type like any other: `struct packet_stats eth0 = { "eth0", 10, 4 };`. The values fill the members in declaration order. Members left out of the list are set to zero.',
      'A designated initializer names the members instead: `{ .name = "eth1", .tx = 2 }`. Order no longer matters, and rx, not named, becomes 0.',
    ],
    terms: [
      { term: 'Structure (struct)', meaning: 'A type made of named members, which may have different types.' },
      { term: 'Member (field)', meaning: 'One named part of a structure, such as rx.' },
      { term: 'Structure tag', meaning: 'The name after struct (packet_stats). The full type name is struct packet_stats.' },
      { term: 'Designated initializer', meaning: 'Names the member it sets: { .rx = 10 }. Members not named become 0.' },
    ],
    program: { code: `#include <stdio.h>

struct packet_stats {           // a new type with three members
    char name[8];
    int  rx;
    int  tx;
};                              // the semicolon ends the definition

int main(void) {
    struct packet_stats eth0 = { "eth0", 10, 4 };     // in member order
    struct packet_stats eth1 = { .name = "eth1", .tx = 2 };  // rx becomes 0
    printf("%s rx=%d tx=%d\\n", eth0.name, eth0.rx, eth0.tx);
    printf("%s rx=%d tx=%d\\n", eth1.name, eth1.rx, eth1.tx);
    printf("size: %zu\\n", sizeof(struct packet_stats));
    return 0;
}
`, note: 'The definition at the top only describes the shape; eth0 and eth1 are two separate objects with that shape. eth0 is initialized in member order; eth1 names its members, and rx, which is not named, becomes 0. eth0.name reads one member (the dot is explained in the next part).' },
    internals: [
      '**Layout.** Members are stored in declaration order: name (8 bytes), then rx (4), then tx (4). With gcc on x86-64 no gaps are needed here, so sizeof(struct packet_stats) is 16.',
      '**Offsets.** A structure type exists only for the compiler. The machine code knows each member as an offset from the start of the object: rx starts 8 bytes in, tx 12 bytes in.',
      '**Naming.** In C you must write struct every time. m3-typedef showed how typedef gives the type a one-word name, as in typedef struct { ... } mac_addr_t;.',
    ],
    experiments: [
      'Example 1: `struct point { int x; int y; };` then `struct point p = { 3, 4 };` gives p.x the value 3 and p.y the value 4. Values go to members in declaration order.',
      'Example 2: `struct point q = { .y = 9 };` sets q.y to 9 and q.x to 0. The designated initializer names y; anything not named is zero.',
      'Example 3: `struct point;` followed by a variable is not enough. A struct type needs its member list before you can make variables of it. Without the definition gcc reports "storage size of \'p\' isn\'t known".',
    ],
    debug: { brief: 'eth0 received 10 packets and sent 4, but the program prints `eth0 rx=4 tx=10`.', code: `#include <stdio.h>

struct packet_stats {
    char name[8];
    int  tx;
    int  rx;
};

int main(void) {
    struct packet_stats eth0 = { "eth0", 10, 4 };
    printf("%s rx=%d tx=%d\\n", eth0.name, eth0.rx, eth0.tx);
    return 0;
}
`, hint: 'In which order are the members declared, and in which order does the initializer fill them?', rootCause: 'A plain initializer fills members in declaration order. Here tx is declared before rx, so 10 goes into tx and 4 into rx.', fix: 'Name the members so order no longer matters: { .name = "eth0", .rx = 10, .tx = 4 }.' },
    quiz: [
      { q: 'What does `struct point { int x; int y; };` create?', options: ['A new type, struct point; no variable yet', 'A variable named point', 'Two int variables named x and y', 'An array of two ints'], answer: 0, explain: 'A structure definition describes a shape. Variables are made later: struct point p;' },
      { q: 'What does this print?', code: `struct point { int x; int y; };\nstruct point p = { .y = 5 };\nprintf("%d %d\\n", p.x, p.y);`, options: ['0 5', '5 0', '5 5', 'Nothing predictable: p.x is indeterminate'], answer: 0, explain: 'With an initializer, every member not named is set to zero, so p.x is 0.' },
      { q: 'With gcc on x86-64 Linux, what is sizeof(struct packet_stats) for `struct packet_stats { char name[8]; int rx; int tx; };`?', options: ['16', '12', '3', '24'], answer: 0, explain: '8 bytes of name, then two 4-byte ints, with no gaps needed: 16.' },
      { q: 'Which line declares a variable of the type correctly in C?', options: ['struct point p;', 'point p;', 'struct p;', 'p struct point;'], answer: 0, explain: 'In C the type name is struct point, both words. point alone works only after a typedef.' },
    ],
    practical: { task: 'Change eth1\'s initializer to { .name = "eth1", .rx = 7, .tx = 2 } and run. What does the second line print?', accept: ['eth1 rx=7 tx=2'], hint: 'Each named member gets its value.', explain: 'Every member is named now, so eth1 rx=7 tx=2.' },
  }),

  L({
    id: 'm3-struct.2', title: 'Member access',
    summary: 'The dot operator reads and writes one member. = and function calls copy a whole structure.',
    prerequisites: ['m3-struct.1'],
    intro: [
      'The **dot operator** selects one member: `eth0.rx` is the rx member of eth0. Read it like any int, or assign to it: `eth0.tx = 5;` changes only tx.',
      'Structure assignment copies the whole thing: `saved = eth0;` copies every member, arrays inside included. Afterwards the two are independent. Changing eth0 does not change saved.',
      'C uses pass by value for structures too: the parameter is a copy, like an int parameter (m3-functions). The function works on a photocopy. **Changes to the copy are lost unless the function returns the structure and the caller stores it.**',
    ],
    terms: [
      { term: 'Dot operator (.)', meaning: 'Selects a member of a structure object: eth0.rx.' },
      { term: 'Pass by value', meaning: 'The function receives a copy of the argument; changing the copy does not change the caller\'s object.' },
      { term: 'Structure assignment', meaning: 'a = b; copies every member of b into a.' },
    ],
    program: { code: `#include <stdio.h>

struct counter { int rx; int tx; };

struct counter bump(struct counter c) {     // c is a copy of the argument
    c.rx = c.rx + 1;
    return c;                               // hand the changed copy back
}

int main(void) {
    struct counter eth0 = { 10, 4 };
    struct counter saved = eth0;            // = copies every member
    eth0.tx = 5;                            // change one member
    bump(eth0);                             // result thrown away
    printf("after bump(eth0):  rx=%d tx=%d\\n", eth0.rx, eth0.tx);
    eth0 = bump(eth0);                      // keep the returned copy
    printf("after eth0 = ...:  rx=%d tx=%d\\n", eth0.rx, eth0.tx);
    printf("saved:             rx=%d tx=%d\\n", saved.rx, saved.tx);
    return 0;
}
`, note: 'Watch three copies. saved is a copy made before tx changed, so it still shows 10 and 4. The first bump(eth0) changes only its own copy c, and the result is thrown away, so eth0.rx stays 10. eth0 = bump(eth0); stores the returned copy, so rx becomes 11.' },
    internals: [
      '**Access.** eth0.rx compiles to a read at a fixed offset from the start of eth0. The compiler knows the offset from the struct definition. There is no lookup by name at run time.',
      '**Copy.** Copying a structure is a plain copy of its bytes. For a small struct gcc emits a few mov instructions; for a large one it may call memcpy.',
      '**Call and return.** Passing and returning a struct copy it the same way, so very large structs are costly to pass by value.',
      '**No compare.** C has no == or != for structures: `if (a == b)` is a compile error ("invalid operands to binary =="). Compare the members one by one.',
    ],
    experiments: [
      'Example 1: `struct counter c = { 1, 2 }; c.tx = c.tx + 10;` leaves c.rx at 1 and c.tx at 12. The dot picks one member; the other is untouched.',
      'Example 2: `struct counter a = { 1, 2 }; struct counter b = a; a.rx = 9;` then `printf("%d\\n", b.rx);` prints `1`. b received a copy. It is a separate object.',
      'Example 3: `void reset(struct counter c) { c.rx = 0; }` called as `reset(eth0);` leaves eth0.rx unchanged. reset only zeroed its own copy. Returning the struct (`eth0 = reset2(eth0);`) is one way to keep the change.',
    ],
    debug: { brief: 'The program should print `rx=11`, but it prints `rx=10`.', code: `#include <stdio.h>

struct counter { int rx; int tx; };

struct counter bump(struct counter c) {
    c.rx = c.rx + 1;
    return c;
}

int main(void) {
    struct counter eth0 = { 10, 4 };
    bump(eth0);
    printf("rx=%d\\n", eth0.rx);
    return 0;
}
`, hint: 'Step into bump. Which object does c.rx = c.rx + 1 change, and what happens to the value bump returns?', rootCause: 'eth0 is passed by value, so bump changes its own copy c. It returns the changed copy, but main ignores the return value, so eth0 is still 10.', fix: 'eth0 = bump(eth0);' },
    quiz: [
      { q: 'What does this print?', code: `struct s { int rx; };\nvoid inc(struct s v) { v.rx++; }\n/* in main: */\nstruct s a = {10};\ninc(a);\nprintf("%d\\n", a.rx);`, options: ['10', '11', '0', 'It does not compile'], answer: 0, explain: 'A struct is passed by value: inc changes its copy v, and a is untouched.' },
      { q: 'What does this print?', code: `struct counter { int rx; int tx; };\nstruct counter a = { 1, 2 };\nstruct counter b = a;\na.tx = 7;\nprintf("%d %d\\n", b.rx, b.tx);`, options: ['1 2', '1 7', '7 2', '0 0'], answer: 0, explain: '= copied a into b. Changing a.tx afterwards does not affect the separate object b.' },
      { q: 'What does gcc do with `if (a == b)` when a and b are struct point variables?', options: ['Compile error: invalid operands to binary ==', 'Compares every member', 'Compares only the first member', 'Compares their sizes'], answer: 0, explain: 'C defines no == for structures. Compare the members: a.x == b.x && a.y == b.y.' },
      { q: 'Which expression is the tx member of eth0?', options: ['eth0.tx', 'tx.eth0', 'eth0[tx]', 'struct.tx'], answer: 0, explain: 'The object comes first, then the dot, then the member name.' },
    ],
    practical: { task: 'Replace the line bump(eth0); with eth0 = bump(eth0); and run. What does the first line print?', accept: ['after bump(eth0):  rx=11 tx=5', 'after bump(eth0): rx=11 tx=5', 'rx=11 tx=5'], hint: 'Now the first call\'s result is kept too.', explain: 'The first call now stores its result, so rx is already 11 on the first line (and 12 on the second).' },
  }),

  L({
    id: 'm3-struct.3', title: 'Alignment',
    summary: 'Each member must start at a multiple of its alignment. The compiler adds padding to make that true, so member order changes sizeof.',
    prerequisites: ['m3-struct.2'],
    intro: [
      'Every type has an **alignment**: the number its address must be a multiple of. With gcc on x86-64 a char can start anywhere (alignment 1), an int at a multiple of 4, a double at a multiple of 8. `_Alignof(type)` reports it. The processor reads aligned data in one step.',
      'Inside a structure the compiler keeps every member aligned by inserting unused **padding** bytes. Think of parking spaces that only start at certain marks. In `struct padded { char a; double b; char c; };`, a takes 1 byte, then 7 padding bytes so b starts at offset 8. c sits at offset 16.',
      'Then comes **tail padding**, up to 24 bytes, so the next element\'s b is aligned too when the struct sits in an array. **sizeof a struct is always a multiple of its largest member alignment.**',
      'Order largest first, `struct reordered { double b; char a; char c; };`, and only 6 tail padding bytes remain: 16 bytes in total. Member order is your choice, and it decides how much memory is wasted.',
    ],
    terms: [
      { term: 'Alignment', meaning: 'The number a type\'s address must be a multiple of (double: 8 with gcc on x86-64).' },
      { term: 'Padding', meaning: 'Unused bytes the compiler inserts between members to keep each one aligned.' },
      { term: 'Tail padding', meaning: 'Padding at the end of a struct so every element of an array of it stays aligned.' },
      { term: 'Offset', meaning: 'How many bytes from the start of the struct a member begins.' },
      { term: '_Alignof(type)', meaning: 'C11 operator giving a type\'s alignment, as a size_t.' },
    ],
    program: { code: `#include <stdio.h>

struct padded    { char a; double b; char c; };   // wasteful order
struct reordered { double b; char a; char c; };   // largest first

int main(void) {
    printf("char: size %zu, align %zu\\n", sizeof(char), _Alignof(char));
    printf("int: size %zu, align %zu\\n", sizeof(int), _Alignof(int));
    printf("double: size %zu, align %zu\\n", sizeof(double), _Alignof(double));
    printf("struct padded:    %zu bytes\\n", sizeof(struct padded));
    printf("struct reordered: %zu bytes\\n", sizeof(struct reordered));
    struct padded p = { 'a', 2.5, 'c' };
    printf("%c %.1f %c\\n", p.a, p.b, p.c);
    return 0;
}
`, note: 'Both structs hold the same three members, 10 bytes of data. padded is 24 bytes (1 + 7 padding + 8 + 1 + 7 tail padding); reordered is 16 (8 + 1 + 1 + 6 tail padding). The padding is invisible to member access: p.a, p.b and p.c read normally.' },
    internals: [
      '**Place.** The compiler places members in declaration order. C does not let it reorder them.',
      '**Align.** For each member it rounds the offset up to that member\'s alignment, filling the gap with padding.',
      '**Round up.** At the end it rounds the total size up to the largest alignment of any member: that is the tail padding.',
      '**Leftover bytes.** Padding bytes belong to the struct but to no member. Their contents are unspecified, which is one reason C has no == for structs, and comparing two structs byte by byte can fail even when every member is equal.',
      '**Measure.** offsetof(type, member) from <stddef.h> gives a member\'s offset. With gcc on x86-64, offsetof(struct padded, b) is 8 and offsetof(struct padded, c) is 16. Packed layouts without padding, used for wire formats, come in Module 7.',
    ],
    experiments: [
      'Example 1: `struct s1 { char c; int i; };` is 8 bytes with gcc on x86-64: c at offset 0, 3 padding bytes, i at offset 4.',
      'Example 2: `struct s3 { int i; char c; };` is also 8 bytes: i at 0, c at 4, then 3 bytes of tail padding. An array of s3 keeps every i 4-aligned.',
      'Example 3: `struct s2 { char a; short s; int i; };` is 8 bytes: a at 0, 1 padding byte, s at 2, i at 4. An array of three is 24 bytes.',
    ],
    debug: { brief: 'A programmer estimates that 1000 records take 10000 bytes (1 + 8 + 1 bytes each), but the program reports 24000. Which is right, and how can it be reduced?', code: `#include <stdio.h>

struct record { char flag; double value; char kind; };

int main(void) {
    struct record table[1000];
    table[0].flag = 'y';
    printf("one: %zu bytes\\n", sizeof(struct record));
    printf("table: %zu bytes\\n", sizeof table);
    return 0;
}
`, hint: 'Where must value start, and how big must the whole struct be so that table[1].value is also aligned?', rootCause: 'The estimate ignores padding. value needs an offset that is a multiple of 8, so 7 bytes follow flag, and 7 bytes of tail padding follow kind: each record is 24 bytes, 24000 in total.', fix: 'Order the members largest first: struct record { double value; char flag; char kind; }; is 16 bytes, so the table takes 16000.' },
    quiz: [
      { q: 'With gcc on x86-64, what is sizeof(struct { char c; int i; })?', options: ['8', '5', '4', '6'], answer: 0, explain: 'c at 0, 3 padding bytes, i at 4: 8 bytes.' },
      { q: 'With gcc on x86-64, what is sizeof(struct { char a; short s; int i; })?', options: ['8', '7', '12', '6'], answer: 0, explain: 'a at 0, 1 padding byte so the short is 2-aligned (offset 2), then i at 4: 8 bytes. 7 ignores padding; 12 would pad every member to 4.' },
      { q: 'With gcc on x86-64, what is sizeof(struct { int i; char c; })?', options: ['8', '5', '4', '6'], answer: 0, explain: 'i at 0 and c at 4 make 5 bytes, then tail padding rounds up to a multiple of int\'s alignment, 4: 8 bytes.' },
      { q: 'Why does a struct get tail padding?', options: ['So every element of an array of it stays aligned', 'To leave room for new members', 'Because sizeof must be a power of two', 'To hold the struct\'s name'], answer: 0, explain: 'Array elements are placed back to back. Rounding the size up to the largest alignment keeps every element\'s members aligned.' },
    ],
    practical: { task: 'Add a third struct, struct mixed { char a; char c; double b; };, and print its sizeof. What number does it print?', accept: ['16'], hint: 'a at 0, c at 1, then b must start at a multiple of 8.', explain: 'a and c take offsets 0 and 1, 6 padding bytes, b at 8: 16 bytes.' },
  }),
];
