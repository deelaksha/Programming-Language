import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

// m3-union split into two one-idea lessons: members that share bytes, and the tag that says
// which member is valid.
export const parts: Lesson[] = [
  L({
    id: 'm3-union.1', title: 'Shared representation',
    summary: 'All members of a union start at the same address and share the same bytes.',
    prerequisites: ['m3-struct', 'm1-endian'],
    intro: [
      'A **union** is written like a struct, but its members do not sit one after another. **Every member starts at offset 0, so all members overlap.** Writing one member changes the bytes every other member reads.',
      'Think of one window with several lenses. `union reg32 { uint32_t word; uint8_t bytes[4]; };` gives two views of the same 4 bytes: one 32-bit number, or four separate bytes. Its size is its largest member, rounded up to the largest alignment: 4 here.',
      'Reading a different member from the one last written **reinterprets** the bytes as the other type. This is **type punning**, and C allows it through a union.',
      'What you see depends on how the CPU stores numbers. x86-64 is little-endian (m1-endian), so bytes[0] is the least significant byte of word.',
    ],
    terms: [
      { term: 'Union', meaning: 'A type whose members all start at the same address and share the same bytes.' },
      { term: 'Type punning', meaning: 'Reading bytes written as one type through a member of another type.' },
      { term: 'Little-endian', meaning: 'The least significant byte of a number is stored at the lowest address (x86-64).' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

union reg32 {                   // both members start at the same address
    uint32_t word;
    uint8_t  bytes[4];
};

int main(void) {
    union reg32 r;
    r.word = 0x11223344;
    printf("size: %zu\\n", sizeof r);
    printf("bytes: %02x %02x %02x %02x\\n", r.bytes[0], r.bytes[1], r.bytes[2], r.bytes[3]);
    r.bytes[0] = 0xff;          // writing one member changes the shared bytes
    printf("word: 0x%08x\\n", (unsigned)r.word);
    return 0;
}
`, note: 'One store to r.word fills all 4 bytes, and r.bytes reads them back one by one. On x86-64 (little-endian) the output is 44 33 22 11: the low byte comes first. Writing bytes[0] then changes the low byte of word, giving 0x112233ff.' },
    internals: [
      '**Reserve.** A union reserves room for its largest member only.',
      '**Overlap.** Every member has offset 0, so r.word and r.bytes are two names for the same memory.',
      '**Byte order.** The order is the CPU\'s, not the union\'s. On a big-endian CPU the same program would print 11 22 33 44 and 0xff223344.',
      '**C vs C++.** C allows reading a union member other than the last one written; the bytes are reinterpreted. C++ does not allow this, which matters when C headers are shared with C++ code.',
    ],
    experiments: [
      'Example 1: `union { char c; int i; double d; } u;` has sizeof 8 with gcc on x86-64. The largest member, the double, decides the size. A struct with the same members would need 16.',
      'Example 2: on x86-64 (little-endian), after `r.word = 0x11223344; r.bytes[3] = 0;`, r.word is 0x00223344. bytes[3] is the most significant byte.',
      'Example 3: on x86-64 (little-endian), `r.word = 0x01;` makes bytes[0] 1 and bytes[1], bytes[2], bytes[3] 0. This is a common way to test a machine\'s byte order.',
    ],
    debug: { brief: 'A driver wants the TOP byte of word (0x11) and prints r.bytes[0], but on x86-64 it gets 44.', code: `#include <stdio.h>
#include <stdint.h>

union reg32 { uint32_t word; uint8_t bytes[4]; };

int main(void) {
    union reg32 r;
    r.word = 0x11223344;
    printf("top byte: %02x\\n", r.bytes[0]);
    return 0;
}
`, hint: 'On a little-endian CPU, which byte is stored at the lowest address?', rootCause: 'x86-64 is little-endian: bytes[0] holds the least significant byte, 0x44. The top byte is in bytes[3]. Code that indexes the bytes of a union gives different answers on big-endian CPUs.', fix: 'For a value that does not depend on byte order, use a shift: (r.word >> 24) & 0xff. On x86-64 only, r.bytes[3] also works.' },
    quiz: [
      { q: 'With gcc on x86-64, what is sizeof(union { char c; int i; double d; })?', options: ['8', '13', '16', '4'], answer: 0, explain: 'All members overlap, so the size is that of the largest member, the 8-byte double.' },
      { q: 'On x86-64 (little-endian), what is r.word after this?', code: `union reg32 { uint32_t word; uint8_t bytes[4]; } r;\nr.word = 0x11223344;\nr.bytes[3] = 0;`, options: ['0x00223344', '0x11223300', '0x11220044', '0x11223344'], answer: 0, explain: 'bytes[0] holds the least significant byte (0x44), so bytes[3] holds the most significant one (0x11). 0x11223300 assumes big-endian.' },
      { q: 'What is the offset of every member of a union?', options: ['0', 'The sum of the sizes of the members before it', 'It depends on the alignment of the previous member', '4'], answer: 0, explain: 'Every member starts at the beginning of the union; that is what makes them share bytes.' },
      { q: 'On x86-64 (little-endian), what does this print?', code: `union reg32 { uint32_t word; uint8_t bytes[4]; } r;\nr.word = 0x0a0b0c0d;\nprintf("%x\\n", r.bytes[1]);`, options: ['c', 'b', 'd', 'a'], answer: 0, explain: 'From the lowest address: bytes[0] = 0x0d, bytes[1] = 0x0c, bytes[2] = 0x0b, bytes[3] = 0x0a.' },
    ],
    practical: { task: 'Change r.bytes[0] = 0xff; to r.bytes[1] = 0xff; and run. On x86-64, what does the last line print?', accept: ['word: 0x1122ff44', '0x1122ff44', '1122ff44'], hint: 'bytes[1] is the second-lowest byte, which held 0x33.', explain: 'The 0x33 byte becomes 0xff: 0x1122ff44.' },
  }),

  L({
    id: 'm3-union.2', title: 'Tagged union',
    summary: 'A tagged union pairs a union with an enum tag. The tag records which member holds a valid value.',
    prerequisites: ['m3-union.1'],
    intro: [
      'A union also saves memory when a value is ONE of several alternatives: an int or a double, never both. But C does not remember which member was written last. Read the wrong one and the bytes are reinterpreted into nonsense.',
      'A **tagged union** fixes this with a label on the box. A struct holds a **tag** next to the union: an enum (m3-enum) that records which member is valid. `struct value { enum kind kind; union { int i; double d; } as; };`',
      'The tag is only a convention. **C never checks the tag.** Your code must set the tag and the matching member together, and test the tag before reading a member.',
    ],
    terms: [
      { term: 'Tagged union', meaning: 'A struct holding a tag plus a union; the tag says which member of the union is valid.' },
      { term: 'Tag (discriminant)', meaning: 'The enum member that records which union member was stored.' },
    ],
    program: { code: `#include <stdio.h>

enum kind { V_INT, V_DOUBLE };

struct value {                  // a tagged union
    enum kind kind;             // the tag: which member is valid
    union { int i; double d; } as;
};

void show(struct value v) {
    if (v.kind == V_INT) printf("int %d\\n", v.as.i);
    else                 printf("double %.2f\\n", v.as.d);
}

int main(void) {
    struct value a = { V_INT, { .i = 42 } };
    struct value b = { V_DOUBLE, { .d = 2.5 } };
    show(a);
    show(b);
    printf("size: %zu\\n", sizeof(struct value));
    return 0;
}
`, note: 'Each value sets its tag and the matching member together; .i = 42 and .d = 2.5 are designated initializers that pick the union member. show tests the tag before it reads, so each value is printed with the right type. The struct is 16 bytes on x86-64: a 4-byte tag, 4 padding bytes, and the 8-byte union.' },
    internals: [
      '**Layout.** struct value is laid out like any struct (m3-struct.3): kind at offset 0, then padding so the union, which contains a double, starts at offset 8. The union itself is 8 bytes, the size of its largest member.',
      '**Saving.** The saving grows with the number of alternatives. A struct holding an int, a double and a 16-byte array side by side needs room for all three; a union needs room for the largest only.',
      '**In the wild.** Tagged unions are common in systems code. Netlink attributes and many protocol parsers carry a type field that says how to read the bytes that follow.',
    ],
    experiments: [
      'Example 1: `struct value v = { V_INT, { .i = 7 } };` and `show(v);` print `int 7`. The tag and the member agree.',
      'Example 2: `v.kind = V_DOUBLE; v.as.d = 0.5;` turns v into a double, and `show(v);` prints `double 0.50`. Change the member and the tag together.',
      'Example 3: with gcc on x86-64, sizeof(struct value) is 16: kind (4) + padding (4) + union (8). Storing int and double side by side in a struct instead would need 4 + 4 + 8 = 16 too, but adding a third alternative, say char name[16], makes the union 16 and the struct value 24, while side by side would need 32.',
    ],
    debug: { brief: 'The program should print `int 42`, but it prints a meaningless double.', code: `#include <stdio.h>

struct value {
    enum { V_INT, V_DOUBLE } kind;
    union { int i; double d; } as;
};

int main(void) {
    struct value v;
    v.kind = V_DOUBLE;       // tag says "double"...
    v.as.i = 42;             // ...but an int was stored
    if (v.kind == V_INT) printf("int %d\\n", v.as.i);
    else                 printf("double %f\\n", v.as.d);
    return 0;
}
`, hint: 'Do the tag and the member that was written agree?', rootCause: 'The tag says V_DOUBLE, so the program reads as.d. Only 4 of its 8 bytes were written (by as.i = 42); the other 4 hold leftover bytes, so the double is meaningless. C does not check tags.', fix: 'Set the tag that matches the member: v.kind = V_INT; v.as.i = 42;' },
    quiz: [
      { q: 'Why does a tagged union need its tag?', options: ['C does not remember which member was last written, so the tag records it', 'The compiler refuses to compile a union without an enum', 'The tag makes the union smaller', 'The tag makes C check every member access'], answer: 0, explain: 'All members share the same bytes and C performs no check when you read one. The tag is a convention your code sets and tests.' },
      { q: 'With gcc on x86-64, what is sizeof(struct value)?', code: `struct value {\n    enum { V_INT, V_DOUBLE } kind;\n    union { int i; double d; } as;\n};`, options: ['16', '12', '8', '20'], answer: 0, explain: 'kind is 4 bytes, then 4 padding bytes so the union (8 bytes, 8-aligned because of the double) starts at 8: 16. 12 forgets the padding.' },
      { q: 'What does this print?', code: `struct value v = { V_DOUBLE, { .d = 1.5 } };\nif (v.kind == V_INT) printf("int %d\\n", v.as.i);\nelse printf("double %.1f\\n", v.as.d);`, options: ['double 1.5', 'int 1', 'int 0', 'Nothing: it does not compile'], answer: 0, explain: 'The tag is V_DOUBLE and the double member was stored, so the else branch prints 1.5.' },
      { q: 'What does C do if code reads v.as.d while v.kind is V_INT?', options: ['Nothing: it reads the bytes as a double without any check', 'Stops with a run-time error', 'Refuses to compile', 'Converts the int to a double'], answer: 0, explain: 'C knows nothing about the tag. The bytes are reinterpreted, and the result is usually meaningless.' },
    ],
    practical: { task: 'Change a to { V_INT, { .i = -7 } } and run. What does the first line print?', accept: ['int -7'], hint: 'The tag is V_INT, so show reads as.i.', explain: 'Tag and member agree, so show prints int -7.' },
  }),
];
