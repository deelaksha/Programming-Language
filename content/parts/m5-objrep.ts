import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 5, status: 'ready' });

// m5-objrep split in two: looking at an object's bytes through unsigned char, then the strict aliasing rule
// and the defined ways to reinterpret bits (memcpy, union). The aliasing violation appears only in debug code.
// Byte dumps and the -O2 behaviour were checked with gcc 13.3 on x86-64 Ubuntu 24.04.
export const parts: Lesson[] = [
  L({
    id: 'm5-objrep.1', title: 'Inspect bytes',
    summary: 'Every object is stored as sizeof bytes, its object representation. You may read those bytes through unsigned char *.',
    prerequisites: ['m5-voidnull', 'm5-align', 'm1-float', 'm3-union'],
    intro: [
      'Every object is stored as `sizeof` bytes in memory: its **object representation**. On x86-64 the int 1000 is stored as the bytes `e8 03 00 00`, and the float 1.0 as `00 00 80 3f`. The value is what the program computes with. The representation is how that value is laid out in bytes.',
      'C lets you look at the bytes of any object. Convert its address to `unsigned char *` and read `sizeof` bytes. The rule: **the character types (char, signed char, unsigned char) may read every object, of every type.**',
      'x86-64 is **little-endian**: the least significant byte of a number is stored at the lowest address. So 1000 = 0x000003e8 appears as `e8 03 00 00` in a **hex dump** that prints the bytes lowest address first.',
    ],
    terms: [
      { term: 'Object representation', meaning: 'The sequence of sizeof(object) bytes that stores an object\'s value.' },
      { term: 'Character types', meaning: 'char, signed char and unsigned char: they may be used to read the bytes of any object.' },
      { term: 'Little-endian', meaning: 'Byte order where the least significant byte is stored at the lowest address (x86-64).' },
      { term: 'Hex dump', meaning: 'A listing of bytes as two-digit hexadecimal numbers, such as e8 03 00 00.' },
    ],
    program: { code: `#include <stdio.h>

// Print an object's bytes, lowest address first.
void bytes(const char *label, const void *obj, size_t n) {
    const unsigned char *b = obj;        // unsigned char may look at ANY object
    printf("%-10s", label);
    for (size_t i = 0; i < n; i++)
        printf(" %02x", b[i]);
    printf("\\n");
}

int main(void) {
    int    i = 1000;                     // 0x000003e8
    int    m = -1;
    float  f = 1.0f;
    double d = 0.1;
    bytes("int 1000", &i, sizeof i);
    bytes("int -1", &m, sizeof m);
    bytes("float 1.0", &f, sizeof f);
    bytes("double 0.1", &d, sizeof d);
    return 0;
}
`, note: 'bytes() receives any object\'s address as a const void * and reads it through unsigned char *, one byte at a time, lowest address first. Compare the lines: an int is 4 bytes, a double 8; -1 is all ff; the float 1.0 has nothing in common with the int 1.' },
    internals: [
      '**The standard.** C17 (6.2.6.1) says the bytes of any object can be copied into an unsigned char array of sizeof bytes; that array is the object representation. This is why memcpy, memset, hex dumps and network code all work on unsigned char.',
      '**Read a byte.** Use unsigned char, not plain char. On x86-64 Linux plain char is signed, so the byte 0xe8 read as char is -24, and printf("%02x") then prints ffffffe8.',
      '**Surprises.** Some representations surprise beginners. -1 is ff ff ff ff (two\'s complement). 0.1 is 9a 99 99 99 99 99 b9 3f, because 0.1 cannot be stored exactly in binary. Struct padding bytes have unspecified values.',
      '**Null pointer.** Details (optional): a null pointer is eight 00 bytes on x86-64 Linux, but the C standard does not promise that on every platform.',
    ],
    experiments: [
      'Example 1: `int one = 1;` dumps as `01 00 00 00`, and `int n = 256;` as `00 01 00 00`. 256 = 0x100, so its low byte is 00 and the next byte is 01.',
      'Example 2: `int s = 0x01020304;` dumps as `04 03 02 01`. Little-endian puts the least significant byte, 04, at the lowest address.',
      'Example 3: `short sh = -2;` is 2 bytes and dumps as `fe ff`. -2 in two\'s complement is 0xfffe, low byte first.',
    ],
    debug: { brief: 'The program should print the bytes of 1000 as ` e8 03 00 00`, but the first byte comes out as `ffffffe8`.', code: `#include <stdio.h>

int main(void) {
    int i = 1000;
    const char *b = (const char *)&i;
    for (int k = 0; k < 4; k++)
        printf(" %02x", b[k]);
    printf("\\n");
    return 0;
}
`, hint: 'Is plain char signed or unsigned on x86-64? What happens to a negative char passed to printf?', rootCause: 'b is a pointer to plain char, which is signed on x86-64. The byte 0xe8 is read as -24, promoted to the int -24 = 0xffffffe8, and %02x prints all of it. Bytes below 0x80 (03, 00) look fine, which hides the bug.', fix: 'const unsigned char *b = (const unsigned char *)&i; so every byte is a value from 0 to 255.' },
    quiz: [
      { q: 'Which access does C17 always allow?', options: ['Reading any object\'s bytes through unsigned char *', 'Reading a float through int *', 'Reading a long through double *', 'Reading an int through float *'], answer: 0, explain: 'Character types may read every object; the others break the aliasing rules of the next lesson.' },
      { q: 'On x86-64, what are the bytes of the int 1000, lowest address first?', options: ['e8 03 00 00', '00 00 03 e8', '03 e8 00 00', '10 00 00 00'], answer: 0, explain: '1000 = 0x3e8, stored little-endian.' },
      { q: 'On x86-64, what are the bytes of the int 256, lowest address first?', options: ['00 01 00 00', '01 00 00 00', '00 00 01 00', '00 00 00 01'], answer: 0, explain: '256 = 0x00000100: low byte 00, then 01.' },
      { q: 'Why does byte-dump code use unsigned char rather than char?', options: ['char is signed on x86-64, so bytes of 0x80 and above would read as negative numbers', 'char cannot point to other types', 'unsigned char is 2 bytes', 'char reads the bytes in reverse order'], answer: 0, explain: 'unsigned char gives each byte as 0–255.' },
    ],
    practical: { task: 'Run the program. What are the bytes of float 1.0, lowest address first?', accept: ['00 00 80 3f', '0000803f'], hint: 'The "float 1.0" line.', explain: '1.0f = 0x3f800000, stored little-endian as 00 00 80 3f.' },
  }),

  L({
    id: 'm5-objrep.2', title: 'Aliasing rules',
    summary: 'Reading an object through a pointer to an unrelated type is undefined behaviour. memcpy and unions are the defined ways to reinterpret bits.',
    prerequisites: ['m5-objrep.1'],
    intro: [
      'Two pointers **alias** when they point at the same object. An **lvalue** is an expression that names an object, such as x or *p, and its type decides how the access is made. The **strict aliasing rule** (C17 6.5p7) limits those types: **access an object only through its own (compatible) type**, a signed/unsigned or qualified version of it, a struct or union that contains it, or a character type. The type the rule checks against is the object\'s **effective type**.',
      'So `*(uint32_t *)&f`, reading a float through a uint32_t lvalue, is undefined behaviour, even when it seems to work in a quick test. The rule lets the compiler assume that a store through an `int *` cannot change a `float`. It can then keep values in registers and reorder memory accesses.',
      'Reading the bytes of one type as another is **type punning**, and C has two defined ways to do it. **memcpy** copies the bytes into an object of the other type. A **union** lets you write one member and read another: C reinterprets the bytes (C++ does not allow this).',
    ],
    terms: [
      { term: 'Alias', meaning: 'Two pointers or names that refer to the same object.' },
      { term: 'Strict aliasing rule', meaning: 'C17 6.5p7: access an object only through compatible types, plus a few exceptions such as character types.' },
      { term: 'Lvalue', meaning: 'An expression that designates an object, such as x or *p; its type decides how the access is made.' },
      { term: 'Effective type', meaning: 'The type the standard considers an object to have, which decides which lvalues may access it.' },
      { term: 'Type punning', meaning: 'Reading the bytes of one type as another type.' },
    ],
    program: { code: `#include <stdio.h>
#include <string.h>
#include <stdint.h>

int main(void) {
    float f = 1.0f;

    uint32_t value = (uint32_t)f;            // converts the VALUE: 1.0 becomes 1
    uint32_t bits;
    memcpy(&bits, &f, sizeof bits);          // copies the BYTES: defined behaviour
    printf("(uint32_t)f = %u\\n", (unsigned)value);
    printf("memcpy bits = 0x%08x\\n", (unsigned)bits);

    union { float f; uint32_t u; } pun;      // a union is also defined in C
    pun.f = -2.5f;
    printf("union bits  = 0x%08x\\n", (unsigned)pun.u);
    return 0;
}
`, note: '(uint32_t)f converts the VALUE: 1.0 becomes 1. memcpy copies the BYTES, giving 0x3f800000, the same four bytes the previous lesson dumped as 00 00 80 3f. The union shows the bits of -2.5f. All three are defined behaviour.' },
    internals: [
      '**Access, not conversion.** The rule is about the lvalue used for the access, not about pointer conversions. Converting a float * to uint32_t * is allowed; reading through the result is the problem. Memory from malloc has no effective type until something is stored into it. The first store through a non-character type gives it one.',
      '**Optimize.** Optimizers use the rule (type-based alias analysis). With gcc 13.3 -O2, `int set_and_read(int *i, float *f) { *i = 1; *f = 0.0f; return *i; }` compiles to code that returns the constant 1, assuming f cannot point at an int. At -O0 it reloads *i. gcc -O2 -Wall also warns "dereferencing type-punned pointer will break strict-aliasing rules" for `*(uint32_t *)&f`.',
      '**memcpy is free.** memcpy costs nothing after optimization: gcc -O2 compiles `memcpy(&u, &f, sizeof u)` in a function returning u to a single `movd eax, xmm0`.',
      '**Opt out.** Details (optional): gcc\'s `-fno-strict-aliasing` turns the assumption off; the Linux kernel is built with it. C++20 adds std::bit_cast for the same job.',
    ],
    experiments: [
      'Example 1: with `float f = 1.0f;`, `(uint32_t)f` is 1, a value conversion. `memcpy(&bits, &f, sizeof bits)` gives 0x3f800000, the representation. Only memcpy shows the IEEE 754 bits.',
      'Example 2: in the union, -2.5f reads back as 0xc0200000 and 2.5f as 0x40200000. Only bit 31, the sign bit, differs.',
      'Example 3: `set_and_read(&x, (float *)&x)`, with `int x = 0;`, writes x through a float lvalue: undefined behaviour. Built with gcc 13.3 at -O0 it returns 0. At -O2 it returns 1, because the compiler assumed the float store could not change *i.',
    ],
    debug: { brief: 'This program passes all tests built with -O0. Built with gcc -O2 for release, set_and_read prints 1 instead of 0, and gcc -O2 -Wall warns about type punning. Which lines are wrong?', code: `#include <stdio.h>
#include <stdint.h>

/* Returns the bits of a float, the "quick" way. */
uint32_t float_bits(float f) {
    return *(uint32_t *)&f;
}

int set_and_read(int *i, float *f) {
    *i = 1;
    *f = 0.0f;
    return *i;
}

int main(void) {
    int x = 0;
    printf("bits of 1.0f = 0x%08x\\n", float_bits(1.0f));
    printf("set_and_read = %d\\n", set_and_read(&x, (float *)&x));
    return 0;
}
`, hint: 'Through which type is the int x accessed? Through which type is the float f accessed?', rootCause: 'Both functions break the strict aliasing rule. float_bits reads a float through a uint32_t lvalue, and set_and_read writes the int x through a float lvalue. That is undefined behaviour, so the optimizer may assume *f = 0.0f does not change *i and return the 1 it just stored (gcc 13.3 -O2 does exactly that). At -O0, as in the simulator, you see 0, which hides the bug.', fix: 'Use memcpy for punning (uint32_t u; memcpy(&u, &f, sizeof u); return u;) or a union, and never write an int object through a float *. As a last resort, -fno-strict-aliasing makes gcc stop assuming the rule.' },
    quiz: [
      { q: 'Which of these reads is undefined behaviour?', options: ['*(uint32_t *)&f, where f is a float', '((unsigned char *)&f)[0]', 'memcpy(&u, &f, sizeof u) followed by reading u', 'Writing union member .f, then reading member .u'], answer: 0, explain: 'A float may not be read through a uint32_t lvalue; character types, memcpy and unions are allowed in C.' },
      { q: 'With float f = 1.0f, what is (uint32_t)f?', options: ['1', '0x3f800000', '0', 'undefined'], answer: 0, explain: 'A cast converts the value, not the bits.' },
      { q: 'What is the portable way to get the bits of a float as a uint32_t?', options: ['memcpy into a uint32_t', '*(uint32_t *)&f', '(uint32_t)f', '*(int *)f'], answer: 0, explain: 'memcpy copies the representation and has defined behaviour.' },
      { q: 'Why does C have the strict aliasing rule?', options: ['So the compiler may assume a store through an int * does not change a float, and keep values in registers', 'So that unions are forbidden', 'To make memcpy slower', 'To stop pointers being converted to other pointer types'], answer: 0, explain: 'It enables optimizations; pointer conversions themselves stay allowed.' },
    ],
    practical: { task: 'Run the program. What does the memcpy line print?', accept: ['0x3f800000', 'memcpy bits = 0x3f800000', '3f800000'], hint: 'The second line of output.', explain: 'memcpy copies the four bytes of 1.0f, which read as 0x3f800000.' },
  }),
];
