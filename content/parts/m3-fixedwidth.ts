import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

const c = String.raw; // C source below is written exactly as the learner sees it

// m3-fixedwidth split into 3 one-idea lessons (CURRICULUM_RESTRUCTURING.md, section 9).
export const parts: Lesson[] = [
  L({
    id: 'm3-fixedwidth.1', title: 'Fixed widths',
    summary: '<stdint.h> provides integer types with an exact number of bits, such as uint8_t and int64_t.',
    prerequisites: ['m3-vars', 'm1-signed'],
    intro: [
      'The C standard gives only minimum sizes for short, int and long. Their real sizes differ between platforms: long is 8 bytes on x86-64 Linux but 4 on 64-bit Windows. Protocol headers and hardware registers need sizes that never change.',
      '`<stdint.h>` provides **fixed-width integer types**, named uintN_t / intN_t. **The number in the name is the width in bits.** `int8_t`, `int16_t`, `int32_t`, `int64_t` are signed, two\'s complement. `uint8_t`, `uint16_t`, `uint32_t`, `uint64_t` are unsigned.',
      'Each one is a **typedef**: a new name for a basic type that already has that size.',
      'Exact width means an exact range. A uint16_t holds 0 to 65535 everywhere. Store 65535 + 1 into it and it wraps to 0, like any unsigned type (m3-overflow.3).',
    ],
    terms: [
      { term: 'uintN_t / intN_t', meaning: 'Exactly N bits, unsigned / two\'s-complement signed (N = 8, 16, 32 or 64).' },
      { term: '<stdint.h>', meaning: 'The header that defines the fixed-width types and their limits.' },
      { term: 'typedef', meaning: 'A new name for an existing type. uint32_t is a typedef for unsigned int on x86-64 Linux (m3-typedef covers typedef).' },
    ],
    program: { code: c`#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint8_t  port  = 48;            // exactly 8 bits, unsigned
    int16_t  temp  = -40;           // exactly 16 bits, signed
    uint32_t ip    = 0xC0A8010A;    // exactly 32 bits
    int64_t  bytes = 5000000000;    // exactly 64 bits
    printf("sizes: %zu %zu %zu %zu\n", sizeof port, sizeof temp, sizeof ip, sizeof bytes);
    printf("port = %d, temp = %d\n", port, temp);
    uint16_t count = 65535;         // the largest 16-bit value
    count = count + 1;              // 65536 needs 17 bits: wraps to 0
    printf("count = %d\n", count);
    return 0;
}
`, note: 'Watch the Memory panel: each variable takes exactly the bytes its type promises, 1, 2, 4 and 8. port and temp are printed with %d because, being smaller than int, they are promoted to int (m3-overflow.1). The 64-bit and 32-bit values need special printf formats, shown in m3-fixedwidth.3. count wraps from 65535 to 0.' },
    internals: [
      '**Include.** <stdint.h> maps each fixed-width name to a basic type of that size. On x86-64 Linux with glibc: int8_t is signed char, int16_t is short, int32_t is int, and int64_t is long.',
      '**Compile.** Because they are typedefs, they cost nothing. To the compiler on this platform, a uint32_t simply is an unsigned int.',
      'Details (optional): the exact-width types are optional in the standard (a machine without, say, 8-bit bytes cannot provide them). <stdint.h> also has types that always exist, such as uint_least16_t (at least 16 bits) and uint_fast32_t (the fastest type of at least 32 bits).',
    ],
    experiments: [
      'Example 1: `printf("%zu\\n", sizeof(int64_t));` prints `8` on every platform that has int64_t. 64 bits is 8 bytes.',
      'Example 2: `uint16_t a = 65535;` then `a = a + 1;` gives a = 0. The int 65536 does not fit in 16 bits; the unsigned store keeps 65536 modulo 2¹⁶.',
      'Example 3: `int8_t t = 127;` is the largest int8_t. The range is -128 to 127, the 8-bit two\'s-complement range from m1-signed.',
      'Assign 300 to port and run. It prints 44, and gcc warns that the conversion changes the value.',
    ],
    debug: { brief: 'The packet counter should show 300, but it prints `packets: 44`.', code: c`#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint8_t packets = 200;
    packets = packets + 100;
    printf("packets: %d\n", packets);
    return 0;
}
`, hint: 'What is the largest value a uint8_t can hold?', rootCause: 'uint8_t is exactly 8 bits, 0 to 255. packets + 100 is the int 300, and storing it keeps 300 modulo 256 = 44.', fix: 'Use a type wide enough for the count, such as uint32_t packets = 200;' },
    quiz: [
      { q: 'What does this print?', code: c`uint16_t a = 65535;
a = a + 1;
printf("%u\n", (unsigned)a);`, options: ['0', '65536', '65535', '-1'], answer: 0, explain: 'uint16_t is exactly 16 bits, so 65536 does not fit and the stored value wraps to 65536 mod 2¹⁶ = 0.' },
      { q: 'What is sizeof(int64_t)?', options: ['8', '4', '64', 'It depends on the platform'], answer: 0, explain: 'int64_t is exactly 64 bits, which is 8 bytes, wherever it exists.' },
      { q: 'Why does an IPv4 header struct use uint32_t instead of unsigned long for the address field?', options: ['unsigned long is 8 bytes on x86-64 Linux, but uint32_t is exactly 4 bytes wherever it exists', 'uint32_t is always faster than unsigned long', 'printf cannot print unsigned long', 'uint32_t can hold negative addresses'], answer: 0, explain: 'The address is exactly 32 bits on the wire. unsigned long is only guaranteed to be at least 32 bits, and on x86-64 Linux it is 64.' },
      { q: 'What is the range of int8_t?', options: ['-128 to 127', '0 to 255', '-127 to 127', '-256 to 255'], answer: 0, explain: 'int8_t is 8-bit two\'s complement: -2⁷ to 2⁷ − 1.' },
    ],
    practical: { task: 'Run the program. What is sizeof(int64_t)? (the last number on the first line)', accept: ['8'], hint: 'The first output line.', explain: '64 bits = 8 bytes.' },
  }),

  L({
    id: 'm3-fixedwidth.2', title: 'Limits',
    summary: '<limits.h> and <stdint.h> name the smallest and largest value of each integer type.',
    prerequisites: ['m3-fixedwidth.1'],
    intro: [
      'Every integer type has a floor and a ceiling. Do not type 2147483647 by hand: use the named limit. Each limit is a **macro**, a name the preprocessor swaps for its number.',
      '`<limits.h>` has the limits of the basic types: CHAR_BIT (bits in a byte), `INT_MIN`, `INT_MAX`, `UINT_MAX`, `LONG_MAX` and so on.',
      '`<stdint.h>` has the limits of the fixed-width types: `INT8_MIN`, `INT8_MAX`, `UINT16_MAX`, `INT64_MIN`, `UINT32_MAX` and the rest. **Unsigned types have no _MIN macro: their minimum is always 0.**',
      'Limits are how you guard against overflow. Before adding a positive y to x, the test `x > INT_MAX - y` says whether the sum would fit, without ever computing it (m3-overflow.3).',
    ],
    terms: [
      { term: 'Macro', meaning: 'A name that the preprocessor replaces with its text before compiling; INT_MAX becomes 2147483647 (on x86-64 Linux).' },
      { term: '<limits.h>', meaning: 'Header with the ranges of the basic types: CHAR_BIT, INT_MAX, UINT_MAX, LONG_MAX…' },
      { term: 'CHAR_BIT', meaning: 'The number of bits in a byte: 8 on every mainstream platform.' },
    ],
    program: { code: c`#include <stdio.h>
#include <limits.h>
#include <stdint.h>

int main(void) {
    printf("CHAR_BIT   = %d\n", CHAR_BIT);
    printf("INT_MIN    = %d\n", INT_MIN);
    printf("INT_MAX    = %d\n", INT_MAX);
    printf("UINT_MAX   = %u\n", UINT_MAX);
    printf("LONG_MAX   = %ld\n", LONG_MAX);
    printf("INT8_MIN   = %d, INT8_MAX = %d\n", INT8_MIN, INT8_MAX);
    printf("UINT16_MAX = %d\n", UINT16_MAX);
    int x = 2000000000, y = 500000000;
    if (x > INT_MAX - y) {                   // a limit used as a guard
        printf("x + y would not fit in int\n");
    }
    return 0;
}
`, note: 'Each line prints one limit with the specifier for its type: %d for int, %u for unsigned int, %ld for long. INT_MIN is one further from 0 than INT_MAX (two\'s complement, m1-twos). The last lines use INT_MAX as a guard: x + y would be 2500000000, too big for an int, so the program says so instead of computing it.' },
    internals: [
      '**Preprocess.** The limits are plain macros. The preprocessor pastes in the number, so using INT_MAX costs nothing at run time.',
      '**Target.** Their values describe the platform the program is compiled for. On x86-64 Linux with gcc, INT_MAX is 2³¹ − 1 and LONG_MAX is 2⁶³ − 1; on 64-bit Windows LONG_MAX is 2³¹ − 1. The fixed-width limits (INT32_MAX and so on) are the same everywhere.',
      'Details (optional): each limit macro has the type of the values it describes after promotion. UINT_MAX is an unsigned int (print it with %u), LONG_MAX a long (%ld). UINT8_MAX and UINT16_MAX are plain int constants on glibc, so %d is correct for them.',
    ],
    experiments: [
      'Example 1: `printf("%d\\n", INT_MIN + INT_MAX);` prints `-1`. -2147483648 + 2147483647: the negative range is one larger than the positive one.',
      'Example 2: `printf("%d\\n", INT16_MAX);` prints `32767`, which is 2¹⁵ − 1, on every platform with int16_t.',
      'Example 3: `int x = 2000000000, y = 500000000;` then `x > INT_MAX - y` is true. INT_MAX - y is 1647483647, so x + y would overflow. The check never computes x + y.',
    ],
    debug: { brief: 'The disk size should be 3000000000 bytes, but the program prints `disk: -1294967296 bytes`, and gcc warns about line 4.', code: c`#include <stdio.h>

int main(void) {
    int disk_bytes = 3000000000;
    printf("disk: %d bytes\n", disk_bytes);
    return 0;
}
`, hint: 'Compare 3000000000 with INT_MAX.', rootCause: '3000000000 is larger than INT_MAX (2147483647), so it does not fit in an int. gcc warns "overflow in conversion from \'long int\' to \'int\' changes value from \'3000000000\' to \'-1294967296\'"; gcc keeps the low 32 bits, which read as a signed int are -1294967296.', fix: 'Use a type whose range is large enough: int64_t disk_bytes = 3000000000; (printed portably as shown in m3-fixedwidth.3), or long long with %lld.' },
    quiz: [
      { q: 'On x86-64 Linux with gcc, what is CHAR_BIT?', options: ['8', '1', '16', '32'], answer: 0, explain: 'CHAR_BIT is the number of bits in a byte: 8.' },
      { q: 'Which header defines INT_MAX and LONG_MAX?', options: ['<limits.h>', '<stdint.h>', '<stdio.h>', '<inttypes.h>'], answer: 0, explain: 'The basic types\' ranges are in <limits.h>. <stdint.h> has the fixed-width ones, such as INT32_MAX.' },
      { q: 'On x86-64 Linux with gcc, what does `printf("%d\\n", INT_MIN + INT_MAX);` print?', options: ['-1', '0', '1', 'Undefined: it overflows'], answer: 0, explain: '-2147483648 + 2147483647 = -1, which fits in an int, so there is no overflow.' },
      { q: 'Why is there no UINT_MIN macro?', options: ['The minimum of every unsigned type is 0', 'It is in <stdint.h> instead', 'Unsigned types have no minimum', 'It is spelled UINT_MAX_NEG'], answer: 0, explain: 'Unsigned types cannot hold negative values, so their minimum is always 0.' },
    ],
    practical: { task: 'Run the program. What value does UINT16_MAX print?', accept: ['65535'], hint: '2¹⁶ − 1', explain: 'A 16-bit unsigned type holds 0 to 65535.' },
  }),

  L({
    id: 'm3-fixedwidth.3', title: 'Portable printing',
    summary: '<inttypes.h> macros such as PRIu32 and PRId64 give printf the right format for each fixed-width type.',
    prerequisites: ['m3-fixedwidth.2'],
    intro: [
      'printf has no letter for "int64_t". On x86-64 Linux int64_t is a long and needs `%ld`; on 32-bit Linux it is a long long and needs `%lld`. A hard-coded letter is right on one platform and wrong on another.',
      '`<inttypes.h>` (which also includes `<stdint.h>`) fixes this with **format macros**: PRId64, PRIu32, PRIX32 and the rest. The name spells the job: PRI, then d/u/x/X, then the width. `PRIX32` is a uint32_t in upper-case hex. Each macro is a string literal holding the right letters for the platform.',
      'You place it between two pieces of the format string: `printf("bytes = %" PRId64 "\\n", bytes);`. **String-literal concatenation** does the rest: **adjacent string literals are joined into one.** On x86-64 Linux this becomes `"bytes = %ld\\n"`.',
    ],
    terms: [
      { term: '<inttypes.h>', meaning: 'Header with printf/scanf format macros for the fixed-width types; it includes <stdint.h>.' },
      { term: 'PRId64, PRIu32, PRIX32', meaning: 'String macros that expand to the printf letters for int64_t, uint32_t, and uint32_t in hex.' },
      { term: 'String-literal concatenation', meaning: 'Adjacent string literals are joined by the compiler: "%" "ld" "\\n" is "%ld\\n".' },
    ],
    program: { code: c`#include <stdio.h>
#include <inttypes.h>               // also includes <stdint.h>

int main(void) {
    uint32_t ip    = 0xC0A8010A;
    int64_t  bytes = 5000000000;
    printf("ip = %" PRIu32 " (0x%" PRIX32 ")\n", ip, ip);
    printf("bytes = %" PRId64 "\n", bytes);
    printf("INT64_MIN = %" PRId64 "\n", INT64_MIN);
    printf("here PRId64 is \"%s\" and PRIu32 is \"%s\"\n", PRId64, PRIu32);
    return 0;
}
`, note: 'Each "%" PRI… piece is glued to its neighbours to make one format string. The last line prints the macros themselves with %s, so you can see what they expand to on this platform: "ld" and "u".' },
    internals: [
      '**Expand.** The preprocessor replaces PRId64 with its string, "ld" on x86-64 Linux.',
      '**Join.** The compiler glues the adjacent literals, so the format string in the program is just "bytes = %ld\\n". Nothing is decided at run time.',
      '**Print.** printf finds its arguments by the format, so a wrong letter is a real bug. %d with an int64_t is undefined behavior. On x86-64 it reads only the low 32 bits of the register, so 5000000000 prints as 705032704. gcc -Wall warns about the mismatch.',
      'Details (optional): there are matching SCN macros for scanf, such as SCNu32. The 8- and 16-bit types are promoted to int when passed to printf, which is why %d also works for a uint8_t or int16_t.',
    ],
    experiments: [
      'Example 1: `printf("%s\\n", PRId64);` prints `ld` on x86-64 Linux with glibc. int64_t is a long there.',
      'Example 2: `"%" PRIu32 "\\n"` becomes the single literal `"%u\\n"` on x86-64 Linux. Three adjacent literals, joined by the compiler.',
      'Example 3: `uint32_t ip = 0xC0A8010A;` then `printf("0x%" PRIx32 "\\n", ip);` prints `0xc0a8010a`. With PRIX32 the hex digits are upper case: `0xC0A8010A`.',
    ],
    debug: { brief: 'The byte counter prints 705032704 instead of 5000000000 when compiled with gcc, and gcc -Wall warns about the printf line. The simulator refuses to guess and prints `?`.', code: c`#include <stdio.h>
#include <stdint.h>

int main(void) {
    int64_t bytes = 5000000000;
    printf("%d\n", bytes);
    return 0;
}
`, hint: 'Does %d match a 64-bit argument?', rootCause: '%d tells printf to read an int (32 bits). Passing an int64_t is undefined behavior; on x86-64 printf reads the low 32 bits of the register, 5000000000 mod 2³² = 705032704. gcc warns: format \'%d\' expects argument of type \'int\', but argument 2 has type \'int64_t\'.', fix: 'printf("%" PRId64 "\\n", bytes); with #include <inttypes.h>.' },
    quiz: [
      { q: 'Which header defines PRIu32?', options: ['<inttypes.h>', '<stdint.h>', '<stdio.h>', '<limits.h>'], answer: 0, explain: '<inttypes.h> includes <stdint.h> and adds the printf/scanf macros.' },
      { q: 'On x86-64 Linux with glibc, what string does PRId64 expand to?', options: ['"ld"', '"lld"', '"d"', '"I64d"'], answer: 0, explain: 'There int64_t is a typedef for long, so the format is "%ld". On 32-bit platforms it is long long and PRId64 is "lld".' },
      { q: 'On x86-64 Linux with glibc, what single string does `"%" PRIu32 "\\n"` become?', options: ['"%u\\n"', '"%PRIu32\\n"', '"%lu\\n"', '"%d\\n"'], answer: 0, explain: 'PRIu32 is "u" there (uint32_t is unsigned int), and the compiler joins the three adjacent literals.' },
      { q: 'What happens with `int64_t b = 5000000000; printf("%d\\n", b);`?', options: ['Undefined behavior: %d does not match an int64_t (gcc -Wall warns)', 'It prints 5000000000', 'It does not compile', 'printf converts b to int and prints INT_MAX'], answer: 0, explain: 'A format that does not match its argument is undefined behavior. On x86-64 it typically prints the low 32 bits, 705032704, but C promises nothing.' },
    ],
    practical: { task: 'Run the program. What does the second line print after the equals sign?', accept: ['5000000000'], hint: 'PRId64 prints the whole 64-bit value.', explain: 'With the right format the full value prints: 5000000000.' },
  }),
];
