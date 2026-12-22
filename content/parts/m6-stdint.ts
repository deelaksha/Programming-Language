import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 6, status: 'ready' });

// m6-stdint split into three one-idea lessons: exact-width integers (stdint.h), the size and pointer-difference
// types (stddef.h), and bool (stdbool.h).
export const parts: Lesson[] = [
  L({
    id: 'm6-stdint.1', title: 'Exact widths',
    summary: '<stdint.h> names integer types with an exact number of bits, such as uint8_t and int32_t, and their limits.',
    prerequisites: ['m3-fixedwidth', 'm3-struct'],
    intro: [
      'C\'s basic types have only **minimum** sizes: int is at least 16 bits, long at least 32. On x86-64 Linux int is 32 bits and long 64, but on 64-bit Windows long is 32. Hardware registers, file formats and network packets need sizes that do not move, so `<stdint.h>` defines **exact-width** types.',
      'Each **exact-width type (intN_t)** has exactly N bits. `int8_t`, `int16_t`, `int32_t` and `int64_t` are signed, with no padding bits and two\'s complement representation; `uint8_t` … `uint64_t` are unsigned. **The name is the size.** The header also names their limits: `INT8_MIN`, `INT32_MAX`, `UINT16_MAX` and so on.',
      'Two more families promise "at least N bits": **int_leastN_t / int_fastN_t** are the smallest such type and the fastest one on this platform. Their sizes are platform choices. Use exact widths for data layouts and limits that must match the outside world.',
      'Small types still follow C\'s arithmetic rules. **Integer promotion** converts a uint8_t to int before any arithmetic. Unsigned results then get **wrap-around (unsigned)** when stored: 255 + 1 in a uint8_t gives 0.',
    ],
    terms: [
      { term: 'Exact-width type (intN_t)', meaning: 'An integer type with exactly N bits and no padding. Optional in the standard, but provided on every mainstream platform.' },
      { term: 'int_leastN_t / int_fastN_t', meaning: 'The smallest type with at least N bits / the fastest type with at least N bits. Always provided for N = 8, 16, 32, 64.' },
      { term: 'Wrap-around (unsigned)', meaning: 'Unsigned arithmetic is done modulo 2^N, so 255 + 1 stored in a uint8_t gives 0. Signed overflow is undefined instead.' },
      { term: 'Integer promotion', meaning: 'Before arithmetic, types smaller than int (such as uint8_t) are converted to int.' },
    ],
    lab: { id: 'signedunsigned', caption: 'Set a width of 8, 16 or 32 bits (the widths of uint8_t/int8_t, uint16_t/int16_t, uint32_t/int32_t) and flip bits. The range table shows the exact limits that stdint.h names INT8_MIN, UINT16_MAX and so on.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

int main(void) {
    printf("int8_t %zu, int16_t %zu, int32_t %zu, int64_t %zu bytes\\n",
           sizeof(int8_t), sizeof(int16_t), sizeof(int32_t), sizeof(int64_t));
    printf("INT32_MAX = %" PRId32 ", UINT16_MAX = %d\\n", INT32_MAX, UINT16_MAX);

    uint8_t ttl = 255;
    ttl++;                                   // unsigned: wraps modulo 256
    printf("uint8_t 255 + 1 = %d\\n", ttl);

    uint8_t a = 200, b = 100;
    int sum = a + b;                         // both promoted to int first
    uint8_t stored = (uint8_t)(a + b);       // 300 mod 256
    printf("a + b = %d, stored in uint8_t = %d\\n", sum, stored);
    return 0;
}
`, note: 'The sizes in the first line are the same on every platform that provides these types. PRId32 comes from <inttypes.h>: it expands to the right printf conversion for int32_t. Watch ttl go from 255 to 0, and note that a + b is the int 300: the wrap to 44 happens only when the result is stored back into a uint8_t.' },
    internals: [
      '**Typedefs.** stdint.h holds only typedefs and macros, no code. On x86-64 glibc, int32_t is int, int64_t is long and uint8_t is unsigned char. That is why printing an int64_t with %d is wrong even where it seems to work: use PRId64 from <inttypes.h>, or %ld after checking the typedef.',
      '**Promote.** Small types are promoted to int before arithmetic and comparison. `uint8_t vid` compared with 300 is first converted to int, and since a uint8_t holds only 0…255, `vid < 300` is always true.',
      '**Platform choice.** Details (optional): int_fast16_t is 8 bytes in glibc on x86-64 (glibc chose 64-bit fast types on 64-bit platforms), while musl uses 4. int_least16_t is 2 bytes on both.',
    ],
    experiments: [
      'Example 1: `uint16_t port = 65535; port++;` leaves port equal to 0. 65535 is UINT16_MAX, and unsigned arithmetic wraps modulo 2^16 = 65536.',
      'Example 2: `uint8_t x = 250; x += 10;` makes x equal to 4. x + 10 is computed as the int 260, and storing 260 in a uint8_t keeps 260 mod 256 = 4.',
      'Example 3: `printf("%zu\\n", sizeof(int64_t));` prints 8 on every platform that has int64_t, while `sizeof(long)` is 8 on x86-64 Linux and 4 on 64-bit Windows. That difference is why exact-width types exist.',
      'In the lab, set 8 bits, all ones. Read them as unsigned (255, UINT8_MAX) and as signed (-1).',
    ],
    debug: {
      brief: 'The loop should fill 300 VLAN entries, but it never stops on its own: a watchdog breaks out after 260 iterations. With -Wextra, gcc prints a warning that explains it.',
      code: `#include <stdio.h>
#include <stdint.h>

int main(void) {
    int filled = 0;
    for (uint8_t vid = 0; vid < 300; vid++) {
        filled++;
        if (filled == 260) {             // watchdog so the demo terminates
            printf("watchdog: still looping after %d iterations, vid = %d\\n", filled, vid);
            break;
        }
    }
    printf("filled = %d\\n", filled);
    return 0;
}
`,
      hint: 'What is the largest value a uint8_t can hold?',
      rootCause: 'vid is a uint8_t, so it holds 0…255. After 255, vid++ wraps to 0, and vid < 300 is always true. gcc says so: "comparison is always true due to limited range of data type" [-Wtype-limits]. At the 260th iteration vid is 259 mod 256 = 3.',
      fix: 'Use a counter type wide enough for the bound: `for (int vid = 0; vid < 300; vid++)` or `uint16_t vid`. Keep narrow types for stored data, not for loop counters.',
    },
    quiz: [
      { q: 'Which size is guaranteed on every platform that provides the type (with 8-bit bytes)?', options: ['sizeof(int32_t) == 4', 'sizeof(long) == 8', 'sizeof(int_fast16_t) == 2', 'sizeof(int) == 4'], answer: 0, explain: 'int32_t has exactly 32 bits. long is 4 bytes on 64-bit Windows, int_fast16_t is 8 in glibc on x86-64, and int only has to be at least 16 bits.' },
      { q: 'What does this print?', code: `uint8_t x = 250;
x += 10;
printf("%d\\n", x);`, options: ['4', '260', '255', 'Undefined'], answer: 0, explain: 'x + 10 is computed as int 260, then stored in a uint8_t: 260 mod 256 = 4. Unsigned conversion is fully defined.' },
      { q: 'What does this print?', code: `uint8_t a = 200, b = 100;
printf("%d\\n", a + b);`, options: ['300', '44', '255', 'Undefined'], answer: 0, explain: 'a and b are promoted to int before the addition, so a + b is the int 300. Nothing is stored back into a uint8_t.' },
      { q: 'How many bits does int_least16_t have?', options: ['At least 16; the exact number is a platform choice', 'Exactly 16 everywhere', 'Exactly 32 everywhere', 'At most 16'], answer: 0, explain: 'least types promise at least N bits. On x86-64 Linux it happens to be 16, but the standard only promises the minimum.' },
    ],
    practical: { task: 'In the program, change b = 100 to b = 56 and run. What number does the last line now show after "stored in uint8_t ="?', accept: ['0'], hint: '200 + 56 = 256. How many values does a uint8_t have?', explain: 'a + b is the int 256, and 256 mod 256 = 0, so the stored value is 0 (the line reads a + b = 256, stored in uint8_t = 0).' },
  }),

  L({
    id: 'm6-stdint.2', title: 'Size types',
    summary: '<stddef.h> defines size_t for sizes and counts, ptrdiff_t for pointer differences, NULL and offsetof.',
    prerequisites: ['m6-stdint.1'],
    intro: [
      '`<stddef.h>` names the types the language itself produces. size_t is the **unsigned** type of `sizeof` and of every object size: 64 bits on x86-64 Linux, printed with `%zu`. Use it for lengths, counts and array indexes; strlen, malloc and memcpy all do.',
      'ptrdiff_t is the **signed** type of the difference of two pointers into the same array, in elements, printed with `%td`. `NULL` is the null pointer constant. offsetof(type, member) gives the byte offset of a struct member from the start of the struct, as a size_t.',
      '**size_t is unsigned, so it can never be negative.** 0 minus 1 wraps to the largest size_t value, SIZE_MAX. Loops that count down need care, as the program shows.',
    ],
    terms: [
      { term: 'size_t', meaning: 'Unsigned type of sizeof and of object sizes. 64 bits on x86-64. Printed with %zu.' },
      { term: 'ptrdiff_t', meaning: 'Signed type of the difference between two pointers into the same array. Printed with %td.' },
      { term: 'offsetof', meaning: 'Macro giving the byte offset of a struct member from the start of the struct, as a size_t.' },
      { term: 'SIZE_MAX', meaning: 'The largest size_t value (2^64 - 1 on x86-64), from <stdint.h>.' },
    ],
    program: { code: `#include <stdio.h>
#include <stddef.h>

int main(void) {
    int arr[10];
    size_t n = sizeof arr / sizeof arr[0];   // element count, a size_t
    printf("sizeof(size_t) = %zu, n = %zu\\n", sizeof(size_t), n);

    ptrdiff_t gap = &arr[7] - &arr[2];       // difference of two pointers
    printf("gap = %td elements\\n", gap);

    for (size_t i = n; i-- > 0; )            // safe count-down with size_t
        arr[i] = (int)i;
    printf("arr[0] = %d, arr[9] = %d\\n", arr[0], arr[9]);
    printf("NULL == (void *)0: %d\\n", NULL == (void *)0);
    return 0;
}
`, note: 'n is a size_t holding 10. The gap between &arr[7] and &arr[2] is 5 elements (20 bytes), as a ptrdiff_t. Step the loop: the test i-- > 0 uses i and then decrements it, so the body sees 9 down to 0, and the loop stops before i could wrap.' },
    internals: [
      '**Typedefs.** On x86-64 glibc, size_t is unsigned long and ptrdiff_t is long, both 8 bytes. They are typedefs, so the compiler treats them as those types. %zu and %td exist so that code does not have to know which.',
      '**Offsets.** offsetof is implemented with a compiler builtin (__builtin_offsetof in gcc). The offsets include any padding added for alignment. For `struct eth_hdr { uint8_t dst[6]; uint8_t src[6]; uint16_t ethertype; }` the offsets are 0, 6 and 12 and the size is 14: the uint16_t already lands on an even offset, so no padding is needed.',
      '**NULL.** Details (optional): glibc defines NULL as ((void *)0) in C. The standard does not promise that a null pointer has all bits zero, though it does on every platform you are likely to use.',
    ],
    experiments: [
      'Example 1: `size_t len = strlen("vlan10");` is 6, printed with `printf("%zu\\n", len);`. With %d instead, gcc -Wall warns that the argument has type size_t.',
      'Example 2: `size_t a = 3, b = 5; size_t d = a - b;` does not give -2. Unsigned arithmetic wraps, so d is SIZE_MAX - 1 = 18446744073709551614 on x86-64. Use ptrdiff_t, or compare first, when a difference can be negative.',
      'Example 3: `struct h { uint8_t a[6]; uint8_t b[6]; uint16_t t; };` gives `offsetof(struct h, t) == 12`: 6 + 6 bytes come first, and 12 is already a multiple of 2.',
      'In the program, add a printf of `&arr[2] - &arr[7]` with %td. Predict the value before you run it.',
    ],
    debug: {
      brief: 'This loop should print the indexes 2, 1, 0 and stop, but it never ends: the watchdog stops it, and the index printed is huge. gcc -Wextra warns about the loop condition.',
      code: `#include <stdio.h>
#include <stddef.h>

int main(void) {
    size_t n = 3;
    int steps = 0;
    for (size_t i = n - 1; i >= 0; i--) {
        printf("i = %zu\\n", i);
        if (++steps == 5) break;            // watchdog
    }
    return 0;
}
`,
      hint: 'Can a size_t ever be less than 0?',
      rootCause: 'size_t is unsigned, so i >= 0 is always true. After i = 0, i-- wraps to SIZE_MAX (18446744073709551615 on x86-64) and the loop keeps going. gcc -Wextra reports "comparison of unsigned expression in \'>= 0\' is always true" [-Wtype-limits].',
      fix: 'Test before decrementing: `for (size_t i = n; i-- > 0; )`, as in the program.',
    },
    quiz: [
      { q: 'int a[10]; what is the type and value of &a[7] - &a[2]?', options: ['ptrdiff_t, 5', 'size_t, 20', 'int, 20', 'ptrdiff_t, 20'], answer: 0, explain: 'Pointer subtraction gives the difference in elements, not bytes, as a ptrdiff_t: 5.' },
      { q: 'Which printf conversion matches a size_t?', options: ['%zu', '%d', '%td', '%lu on every platform'], answer: 0, explain: '%zu is defined for size_t. %lu happens to match on x86-64 Linux, where size_t is unsigned long, but not on platforms where it is a different type.' },
      { q: 'On x86-64, size_t a = 3, b = 5; what is a - b?', options: ['18446744073709551614', '-2', '2', 'Undefined'], answer: 0, explain: 'size_t is unsigned and 64 bits: 3 - 5 wraps to 2^64 - 2. Unsigned wrap-around is defined.' },
      { q: 'What does offsetof(struct s, b) give for struct s { char a; int b; }; on x86-64 Linux with gcc?', options: ['4', '1', '0', '8'], answer: 0, explain: 'b needs 4-byte alignment, so gcc inserts 3 padding bytes after a. offsetof includes that padding.' },
    ],
    practical: { task: 'struct h { uint8_t a[6]; uint8_t b[6]; uint16_t t; }; What is offsetof(struct h, t) on x86-64?', accept: ['12'], hint: 'Add up the sizes of the members before t, and check that the result is a multiple of t\'s alignment (2).', explain: '6 + 6 = 12 bytes come before t, and 12 is already 2-byte aligned, so there is no padding: the offset is 12 and the struct is 14 bytes.' },
  }),

  L({
    id: 'm6-stdint.3', title: 'Booleans',
    summary: '<stdbool.h> gives the name bool for _Bool, a type that holds only 0 or 1. Any nonzero value converts to 1.',
    prerequisites: ['m6-stdint.2'],
    intro: [
      '`<stdbool.h>` defines `bool`, `true` and `false`. **_Bool / bool**: bool is a macro for the built-in type _Bool. **true / false** are just the integers 1 and 0.',
      'A _Bool holds only 0 or 1, like a light switch. **Any nonzero value converts to 1; zero converts to 0.** So `bool up = 42;` stores 1, and even `bool b = 0.5;` stores 1, while converting 0.5 to int gives 0.',
      'Conditions in C do not need bool. `if`, `while`, `&&`, `||` and `!` read the **truth value** of any number: nonzero is true. Use bool to mark a variable as a yes/no flag. Do not compare an int with `true`: true is just 1.',
    ],
    terms: [
      { term: '_Bool / bool', meaning: 'The boolean type: holds 0 or 1. Any nonzero value converts to 1.' },
      { term: 'true / false', meaning: 'Macros for 1 and 0 in <stdbool.h>. C23 makes bool, true and false keywords.' },
      { term: 'Truth value', meaning: 'How C reads a value in a condition: zero is false, anything else is true.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdbool.h>

int main(void) {
    bool up = 42;                  // any nonzero value becomes 1
    bool down = 0;
    bool half = 0.5;               // 0.5 is nonzero: true
    int truncated = (int)0.5;      // an int conversion drops the fraction: 0
    printf("up = %d, down = %d\\n", up, down);
    printf("bool from 0.5 = %d, int from 0.5 = %d\\n", half, truncated);
    printf("sizeof(bool) = %zu, true = %d, false = %d\\n", sizeof(bool), true, false);
    bool link = up && !down;
    if (link) printf("link is up\\n");
    return 0;
}
`, note: 'Watch up in the Variables panel: 42 is stored as 1. half is 1 although int from 0.5 is 0, because bool asks only "is it nonzero?". A bool is 1 byte on x86-64. The last lines use bool the intended way: as a flag in a condition.' },
    internals: [
      '**Convert.** On x86-64 a _Bool occupies one byte that holds 0 or 1. Converting to it compiles to a compare-with-zero followed by a set-on-not-equal instruction, not a plain copy of the low byte. That is why 256 converts to 1, while 256 stored in an unsigned char becomes 0.',
      '**Promote.** Like other small types, a bool is promoted to int in arithmetic and when passed to printf, so %d prints it.',
      '**Standard.** Details (optional): C23 makes bool, true and false keywords, and <stdbool.h> becomes unnecessary. In C17 the header is required.',
    ],
    experiments: [
      'Example 1: `bool b = 256;` stores 1, but `unsigned char c = 256;` stores 0 (gcc warns about the overflow). bool tests for nonzero; unsigned char keeps the low 8 bits.',
      'Example 2: `bool b = -1;` stores 1. Negative values are nonzero too.',
      'Example 3: `int flags = 4; bool on = flags & 4;` makes on equal to 1, while `int raw = flags & 4;` is 4. Storing into a bool turns the tested bit into a clean 0 or 1.',
    ],
    debug: {
      brief: 'flags has the link-up bit (bit 1) set, but the program prints "link down".',
      code: `#include <stdio.h>
#include <stdbool.h>

int main(void) {
    unsigned flags = 0x6;               // bit 1 = link up, bit 2 = admin up
    int link = flags & 0x2;             // 2 when the bit is set
    if (link == true)
        printf("link up\\n");
    else
        printf("link down\\n");
    return 0;
}
`,
      hint: 'What value does link hold, and what number is true?',
      rootCause: 'link is an int holding 2, and true is just the int 1. 2 == 1 is false, so the else branch runs. Comparing with true only works for values that are already exactly 0 or 1.',
      fix: 'Test the truth value: `if (link)`. Or make link a bool (`bool link = flags & 0x2;`), so that the 2 is converted to 1.',
    },
    quiz: [
      { q: 'What does this print?', code: `bool b = 0.5;
printf("%d\\n", b);`, options: ['1', '0', '0.5', 'Undefined'], answer: 0, explain: 'Converting any nonzero value to _Bool gives 1, and 0.5 is nonzero. Converting 0.5 to int would give 0.' },
      { q: 'What does this print?', code: `bool b = 256;
unsigned char c = 255;
c++;
printf("%d %d\\n", b, c);`, options: ['1 0', '0 0', '1 1', '0 1'], answer: 0, explain: '256 is nonzero, so b is 1. c wraps from 255 to 0 because unsigned char keeps only 8 bits.' },
      { q: 'int x = 4; which condition is true?', options: ['if (x)', 'if (x == true)', 'if (x == 1)', 'None of them'], answer: 0, explain: 'if (x) is true for any nonzero x. true is 1, and 4 == 1 is false.' },
      { q: 'What is sizeof(bool) with gcc on x86-64 Linux?', options: ['1', '4', '8', '1 bit'], answer: 0, explain: 'A _Bool is stored in one byte on x86-64. No object can be smaller than one byte.' },
    ],
    practical: { task: 'In the program, change bool down = 0; to bool down = 7; and run. Is "link is up" still printed? (yes or no)', accept: ['no'], hint: 'down becomes 1, so !down is 0.', explain: 'down is stored as 1, so up && !down is 0 and the if prints nothing. The first line also changes to up = 1, down = 1.' },
  }),
];
