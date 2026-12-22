import type { RefEntry } from './types';

// One entry per C keyword (C17). Every example is a complete program checked by tests/reference.test.ts.

export const ENTRIES: RefEntry[] = [
  {
    id:'kw-complex', name:'_Complex', cat:'keyword', group:'Arithmetic types',
    syntax:'double _Complex z = 3.0 + 4.0 * I;',
    summary:'A complex number has a real part and an imaginary part.',
    explain:['Include `<complex.h>` for `I`, `creal` and `cimag`. Change either coefficient to see which component changes.'],
    examples:[{title:'Read both components', code:String.raw`#include <stdio.h>
#include <complex.h>
int main(void) {
    double _Complex z = 3.0 + 4.0 * I;
    printf("%.0f %.0f\n", creal(z), cimag(z));
    return 0;
}
`,output:'3 4\n'}],
    behavior:['C17 implementations can omit complex arithmetic. This example uses GCC.'],
    mistakes:['Use creal and cimag to print the two components separately.'],related:['kw-imaginary'],
  },
  {
    id:'kw-imaginary', name:'_Imaginary', cat:'keyword', group:'Arithmetic types',
    syntax:'double _Imaginary y;  /* only with imaginary type support */',
    summary:'An optional C keyword for purely imaginary values. GCC supports complex numbers but does not implement this separate type.',
    explain:['For a purely imaginary value with GCC, use `double _Complex` and a zero real component.'],
    examples:[{title:'GCC alternative with a zero real part', code:String.raw`#include <stdio.h>
#include <complex.h>
int main(void) {
    double _Complex z = 5.0 * I;
    printf("%.0fi\n", cimag(z));
    return 0;
}
`,output:'5i\n'}],
    behavior:['The example demonstrates the complex alternative on GCC.'],
    mistakes:['Including complex.h alone does not make the optional imaginary type available.'], related:['kw-complex'],
  },
  // ───────────────────────────── Types ─────────────────────────────
  {
    id: 'kw-char',
    name: 'char',
    cat: 'keyword',
    group: 'Types',
    syntax: 'char name;  signed char name;  unsigned char name;',
    summary: "Declares the smallest addressable integer type, exactly one byte, used for characters and raw bytes.",
    explain: [
      "`char` is an integer type that holds one byte. `sizeof(char)` is 1 by definition, and every other size in C is measured in units of `char`. On x86-64 Linux a byte is 8 bits (`CHAR_BIT` is 8).",
      "A character constant such as `'A'` is just a small integer (65 in ASCII). Printing a `char` with `%c` shows the character; printing it with `%d` shows the number. Strings are arrays of `char` ending in a zero byte `'\\0'`.",
      "There are three distinct types: `char`, `signed char` and `unsigned char`. Whether plain `char` is signed is **implementation-defined**: it is signed on x86-64 (range -128..127) and unsigned on ARM64 Linux (0..255). Use `unsigned char` for raw bytes and plain `char` for text.",
    ],
    examples: [
      {
        title: 'Characters are small integers',
        code: `#include <stdio.h>

int main(void) {
    char c = 'A';
    printf("%c %d\\n", c, c);
    c = c + 2;
    printf("%c %d\\n", c, c);
    printf("sizeof(char) = %zu\\n", sizeof(char));
    return 0;
}
`,
        output: "A 65\nC 67\nsizeof(char) = 1\n",
        note: "Adding 2 to 'A' gives 'C' because letters are consecutive in ASCII.",
      },
      {
        title: 'Plain char is signed on x86-64',
        code: `#include <stdio.h>

int main(void) {
    unsigned char u = 200;
    signed char s = (signed char)u;
    char c = (char)u;
    printf("%d %d %d\\n", u, s, c);
    return 0;
}
`,
        output: "200 -56 -56\n",
        note: "The byte 0xC8 reads as 200 when unsigned and as -56 when signed. Plain char behaves like signed char here; on ARM64 it would print 200.",
      },
      {
        title: 'Hex dump of packet bytes',
        code: `#include <stdio.h>

int main(void) {
    const unsigned char pkt[] = {0x45, 0x00, 0x00, 0x54, 'G', 'E', 'T', 0xff};
    size_t n = sizeof pkt;
    for (size_t i = 0; i < n; i++)
        printf("%02x%c", pkt[i], i + 1 < n ? ' ' : '\\n');
    for (size_t i = 0; i < n; i++)
        putchar(pkt[i] >= 32 && pkt[i] < 127 ? pkt[i] : '.');
    putchar('\\n');
    return 0;
}
`,
        output: "45 00 00 54 47 45 54 ff\nE..TGET.\n",
        note: "Use unsigned char for raw bytes: 0xff prints as ff, not as a negative number. Non-printable bytes are shown as dots, printable ones as their character.",
      },
    ],
    behavior: [
      "`sizeof(char)`, `sizeof(signed char)` and `sizeof(unsigned char)` are always 1.",
      "x86-64 Linux gcc: plain `char` is signed (-128..127). ARM64 Linux: unsigned (0..255). gcc flags `-funsigned-char` / `-fsigned-char` change this.",
      "In arithmetic a `char` is promoted to `int` first, so `'a' + 1` has type `int`.",
      "Converting an out-of-range value to `signed char` is implementation-defined; gcc wraps modulo 256.",
      "`unsigned char` is the only type guaranteed to have no padding bits and no trap representations, so any object can be inspected byte by byte through an `unsigned char *`.",
    ],
    mistakes: [
      "Storing the result of `getchar()` in a `char`: EOF (-1) can collide with byte 0xFF. Store it in an `int` and compare with `EOF`.",
      "Passing a negative `char` to `isalpha()` or `toupper()` is undefined behavior. Cast to `unsigned char` first: `isalpha((unsigned char)c)`.",
      "Assuming plain `char` is signed (or unsigned) everywhere. Use `signed char` or `unsigned char` (or `int8_t`/`uint8_t`) when the sign matters.",
    ],
    related: ['kw-signed', 'kw-unsigned', 'kw-sizeof', 'kw-int'],
    lessons: ['m3-vars', 'm1-text', 'm3-strings'],
    aliases: ['character', 'byte', 'signed char', 'unsigned char'],
  },
  {
    id: 'kw-short',
    name: 'short',
    cat: 'keyword',
    group: 'Types',
    syntax: 'short name;  short int name;  unsigned short name;',
    summary: "Declares a short integer, at least 16 bits wide (exactly 16 bits on x86-64).",
    explain: [
      "`short` is a size modifier. `short`, `short int`, `signed short` and `signed short int` all name the same type. `unsigned short` is its unsigned partner.",
      "The standard only guarantees at least 16 bits and a range of at least -32767..32767. On x86-64 Linux `short` is 2 bytes with range -32768..32767.",
      "A `short` never takes part in arithmetic as a `short`: it is first **promoted** to `int`. That means `a * b` with two shorts is computed in 32-bit `int` and only truncates if you store the result back into a `short`.",
    ],
    examples: [
      {
        title: 'Size, range and promotion',
        code: `#include <limits.h>
#include <stdio.h>

int main(void) {
    printf("sizeof(short) = %zu\\n", sizeof(short));
    printf("SHRT_MIN = %d, SHRT_MAX = %d\\n", SHRT_MIN, SHRT_MAX);
    short a = 300, b = 200;
    int product = a * b;
    printf("300 * 200 = %d\\n", product);
    return 0;
}
`,
        output: "sizeof(short) = 2\nSHRT_MIN = -32768, SHRT_MAX = 32767\n300 * 200 = 60000\n",
        note: "60000 does not fit in a short, but the multiplication happens in int, so the int result is correct.",
      },
      {
        title: 'A 16-bit port from two network bytes',
        code: `#include <stdio.h>

int main(void) {
    const unsigned char hdr[4] = {0x1f, 0x90, 0x00, 0x35};
    unsigned short src = (unsigned short)(hdr[0] << 8 | hdr[1]);
    unsigned short dst = (unsigned short)(hdr[2] << 8 | hdr[3]);
    printf("src port %hu, dst port %hu\\n", src, dst);
    printf("sizeof src = %zu\\n", sizeof src);
    return 0;
}
`,
        output: "src port 8080, dst port 53\nsizeof src = 2\n",
        note: "Network byte order is big-endian: the first byte is the high byte. Both bytes are promoted to int before the shift. sizeof is for gcc on x86-64 Linux.",
      },
      {
        title: 'Storing back into a short truncates',
        code: `#include <limits.h>
#include <stdio.h>

int main(void) {
    short a = 300, b = 200;
    int wide = a * b;
    short narrow = a * b;
    printf("int: %d, short: %d\\n", wide, narrow);
    short s = SHRT_MAX;
    s++;
    printf("SHRT_MAX + 1 stored in a short: %d\\n", s);
    return 0;
}
`,
        output: "int: 60000, short: -5536\nSHRT_MAX + 1 stored in a short: -32768\n",
        note: "gcc on x86-64 Linux keeps the low 16 bits when an out-of-range value is stored in a short (60000 - 65536 = -5536). The arithmetic itself was done in int and was correct.",
      },
    ],
    behavior: [
      "x86-64 Linux gcc: 2 bytes, 2-byte alignment, range -32768..32767; `unsigned short` 0..65535.",
      "Integer promotion converts `short` and `unsigned short` operands to `int` before any arithmetic.",
      "Storing an out-of-range value into a `short` is implementation-defined; gcc keeps the low 16 bits.",
      "printf uses `%hd` / `%hu`, but `%d` also works because the argument is promoted to `int`. scanf must use `%hd` / `%hu`.",
    ],
    mistakes: [
      "Using `short` to save memory for single local variables. It saves nothing in registers and adds conversions; use `int` unless you store large arrays or match a binary layout.",
      "Reading a `short` with `scanf(\"%d\", &s)`. That writes 4 bytes into a 2-byte object; use `%hd`.",
      "Relying on `short` for exactly 16 bits in a file or packet format. Use `int16_t` / `uint16_t` from `<stdint.h>`.",
    ],
    related: ['kw-int', 'kw-long', 'kw-signed', 'kw-unsigned'],
    lessons: ['m3-vars', 'm3-fixedwidth', 'm3-overflow'],
    aliases: ['short int', 'unsigned short', '16-bit'],
  },
  {
    id: 'kw-int',
    name: 'int',
    cat: 'keyword',
    group: 'Types',
    syntax: 'int name;  int name = value;  int func(int param);',
    summary: "Declares the natural signed integer type of the machine, 32 bits on x86-64 Linux.",
    explain: [
      "`int` is the default choice for whole numbers. The standard requires at least 16 bits; on x86-64 Linux (and every common 32/64-bit platform) it is 4 bytes with range -2147483648..2147483647.",
      "Smaller integer types are promoted to `int` before arithmetic, and an integer constant like `42` has type `int` if it fits. Integer division truncates toward zero, so `-7 / 2` is `-3` and `-7 % 2` is `-1`.",
      "`int` is also used in combinations: `short int`, `long int`, `unsigned int`. In those, the word `int` is optional.",
    ],
    examples: [
      {
        title: 'Range from <limits.h>',
        code: `#include <limits.h>
#include <stdio.h>

int main(void) {
    printf("INT_MIN = %d\\n", INT_MIN);
    printf("INT_MAX = %d\\n", INT_MAX);
    int total = 2147483000;
    int add = 1000;
    if (total > INT_MAX - add)
        printf("adding %d would overflow\\n", add);
    return 0;
}
`,
        output: "INT_MIN = -2147483648\nINT_MAX = 2147483647\nadding 1000 would overflow\n",
        note: "Check against the limit before adding: computing INT_MAX + 1 itself would be undefined behavior.",
      },
      {
        title: 'Size of int on this platform',
        code: `#include <limits.h>
#include <stdio.h>

int main(void) {
    printf("sizeof(short) = %zu\\n", sizeof(short));
    printf("sizeof(int)   = %zu (%zu bits)\\n", sizeof(int), sizeof(int) * CHAR_BIT);
    printf("sizeof(long)  = %zu\\n", sizeof(long));
    printf("sizeof(int *) = %zu\\n", sizeof(int *));
    return 0;
}
`,
        output: "sizeof(short) = 2\nsizeof(int)   = 4 (32 bits)\nsizeof(long)  = 8\nsizeof(int *) = 8\n",
        note: "gcc on x86-64 Linux: int is 4 bytes (32 bits) even though pointers and long are 8 bytes. The standard only promises at least 16 bits.",
      },
      {
        title: 'Division and remainder with negatives',
        code: `#include <stdio.h>

int main(void) {
    int pairs[][2] = {{7, 2}, {-7, 2}, {7, -2}, {-7, -2}};
    for (int i = 0; i < 4; i++) {
        int a = pairs[i][0], b = pairs[i][1];
        printf("%2d / %2d = %2d, %2d %% %2d = %2d, check %2d\\n",
               a, b, a / b, a, b, a % b, (a / b) * b + a % b);
    }
    return 0;
}
`,
        output: " 7 /  2 =  3,  7 %  2 =  1, check  7\n-7 /  2 = -3, -7 %  2 = -1, check -7\n 7 / -2 = -3,  7 % -2 =  1, check  7\n-7 / -2 =  3, -7 % -2 = -1, check -7\n",
        note: "Division truncates toward zero, so the remainder takes the sign of the dividend. (a / b) * b + a % b always gives back a.",
      },
    ],
    behavior: [
      "x86-64 Linux gcc: 4 bytes, 4-byte alignment, two's complement.",
      "Signed overflow (for example `INT_MAX + 1`) is **undefined behavior**. The optimizer may assume it never happens.",
      "Division truncates toward zero. Division by zero and `INT_MIN / -1` are undefined behavior (on x86-64 both raise SIGFPE).",
      "Shifting a negative `int` left, or shifting by 32 or more, is undefined; right-shifting a negative value is implementation-defined (gcc does an arithmetic shift).",
      "Mixing `int` with `unsigned int` converts the `int` to unsigned, so `-1 < 0u` is false.",
    ],
    mistakes: [
      "Computing `a * b` in `int` when the result can exceed 2^31-1. Cast one operand first: `(long)a * b`.",
      "Using `int` for sizes and indexes of very large arrays. Use `size_t`, which is 64 bits on x86-64.",
      "Checking overflow after the fact with `if (a + b < a)`. The overflow already happened and was undefined; check before: `if (b > 0 && a > INT_MAX - b)`.",
    ],
    related: ['kw-short', 'kw-long', 'kw-unsigned', 'kw-signed', 'kw-sizeof'],
    lessons: ['m3-vars', 'm3-overflow', 'm3-arith', 'm1-signed'],
    aliases: ['integer', 'signed int', '32-bit'],
  },
  {
    id: 'kw-long',
    name: 'long',
    cat: 'keyword',
    group: 'Types',
    syntax: 'long name;  long long name;  long double name;  unsigned long name;',
    summary: "A size modifier for larger integers (long, long long) and for extended-precision floating point (long double).",
    explain: [
      "`long` (same as `long int`) is at least 32 bits; `long long` (C99) is at least 64 bits. On x86-64 Linux both are 8 bytes. On 64-bit Windows `long` is only 4 bytes, so code that must be portable should use `int64_t` or `long long`.",
      "Suffixes give constants these types: `10L` is `long`, `10LL` is `long long`, `10UL` is `unsigned long`. printf uses `%ld`, `%lld`, `%lu`.",
      "`long double` is a separate floating type. On x86-64 Linux it is the 80-bit x87 extended format stored in 16 bytes, with about 18-19 significant decimal digits.",
    ],
    examples: [
      {
        title: 'Avoiding int overflow',
        code: `#include <limits.h>
#include <stdio.h>

int main(void) {
    printf("long: %zu bytes, long long: %zu bytes\\n", sizeof(long), sizeof(long long));
    printf("LONG_MAX = %ld\\n", LONG_MAX);
    int a = 100000;
    long product = (long)a * a;
    printf("100000 * 100000 = %ld\\n", product);
    return 0;
}
`,
        output: "long: 8 bytes, long long: 8 bytes\nLONG_MAX = 9223372036854775807\n100000 * 100000 = 10000000000\n",
        note: "The cast makes the multiplication happen in 64-bit long. Without it, a * a would overflow int.",
      },
      {
        title: 'Totalling file sizes past 4 GiB',
        code: `#include <stdio.h>

int main(void) {
    long long sizes[] = {1610612736LL, 2147483648LL, 805306368LL};
    long long total = 0;
    for (int i = 0; i < 3; i++)
        total += sizes[i];
    printf("total = %lld bytes\\n", total);
    printf("      = %lld MiB\\n", total / (1024 * 1024));
    return 0;
}
`,
        output: "total = 4563402752 bytes\n      = 4352 MiB\n",
        note: "The sum does not fit in 32 bits, so the sizes and the total are long long (64 bits). The LL suffix makes the constants long long too.",
      },
      {
        title: 'Constant suffixes and long double',
        code: `#include <stdio.h>

int main(void) {
    printf("sizeof 1 = %zu, 1L = %zu, 1LL = %zu\\n", sizeof 1, sizeof 1L, sizeof 1LL);
    long tera = 1L << 40;
    printf("1L << 40 = %ld\\n", tera);
    long double third = 1.0L / 3;
    printf("sizeof(long double) = %zu\\n", sizeof(long double));
    printf("1/3 = %.18Lf\\n", third);
    return 0;
}
`,
        output: "sizeof 1 = 4, 1L = 8, 1LL = 8\n1L << 40 = 1099511627776\nsizeof(long double) = 16\n1/3 = 0.333333333333333333\n",
        note: "gcc on x86-64 Linux: long is 8 bytes, and long double is the 80-bit x87 format stored in 16 bytes. Without the L suffix, 1 << 40 would shift a 32-bit int: undefined behavior.",
      },
    ],
    behavior: [
      "x86-64 Linux gcc (LP64 model): `long` and `long long` are 8 bytes, `long double` is 16 bytes (80-bit extended precision plus padding).",
      "Windows x64 (LLP64): `long` is 4 bytes. Code that stores pointers in `long` breaks there; use `intptr_t`.",
      "Signed overflow of `long` and `long long` is undefined behavior, exactly like `int`.",
      "`long long long` does not exist; gcc reports an error.",
    ],
    mistakes: [
      "Printing a `long` with `%d`. gcc warns, and the output is wrong on some platforms. Use `%ld` (`%lld` for long long, `%lu` for unsigned long).",
      "Writing `long x = a * b;` with two `int` operands and expecting 64-bit math. The multiplication is done in `int` before the conversion; cast an operand: `(long)a * b`.",
      "Assuming `long` is 64 bits on every platform. Use `int64_t` when you need exactly 64 bits.",
    ],
    related: ['kw-int', 'kw-short', 'kw-double', 'kw-unsigned'],
    lessons: ['m3-vars', 'm3-fixedwidth', 'm3-overflow'],
    aliases: ['long int', 'long long', 'long double', 'unsigned long', '64-bit'],
  },
  {
    id: 'kw-signed',
    name: 'signed',
    cat: 'keyword',
    group: 'Types',
    syntax: 'signed char c;  signed int n;  signed n;',
    summary: "Makes an integer type signed, able to hold negative values.",
    explain: [
      "`int`, `short`, `long` and `long long` are already signed, so `signed int` and `int` are the same type, and `signed` alone means `int`. The keyword matters mainly for `char`: `signed char` is a separate type from plain `char`.",
      "A signed type with N bits stores values from -2^(N-1) to 2^(N-1)-1. C17 allows three representations, but every real platform (and C23, which requires it) uses **two's complement**.",
      "Signed arithmetic that goes out of range is undefined behavior. This is different from unsigned types, which wrap around.",
    ],
    examples: [
      {
        title: 'signed char range',
        code: `#include <limits.h>
#include <stdio.h>

int main(void) {
    signed char lo = SCHAR_MIN;
    signed char hi = SCHAR_MAX;
    signed int n = -5;
    printf("signed char: %d..%d\\n", lo, hi);
    printf("signed int n = %d, sizeof = %zu\\n", n, sizeof n);
    return 0;
}
`,
        output: "signed char: -128..127\nsigned int n = -5, sizeof = 4\n",
      },
      {
        title: 'Decoding a signed 16-bit sensor reading',
        code: `#include <stdio.h>

int main(void) {
    const unsigned char raw[2] = {0xff, 0x38};
    unsigned bits = (unsigned)(raw[0] << 8 | raw[1]);
    signed short tenths = (signed short)bits;
    printf("raw 0x%04x -> %d tenths\\n", bits, tenths);
    printf("temperature %.1f C\\n", tenths / 10.0);
    return 0;
}
`,
        output: "raw 0xff38 -> -200 tenths\ntemperature -20.0 C\n",
        note: "0xff38 does not fit in signed short; converting it is implementation-defined, and gcc on x86-64 Linux wraps it to -200 (two's complement).",
      },
      {
        title: 'Shifting a negative value is not division',
        code: `#include <stdio.h>

int main(void) {
    signed int v[] = {16, -16, -7};
    for (int i = 0; i < 3; i++)
        printf("%3d / 4 = %2d   %3d >> 2 = %2d\\n", v[i], v[i] / 4, v[i], v[i] >> 2);
    return 0;
}
`,
        output: " 16 / 4 =  4    16 >> 2 =  4\n-16 / 4 = -4   -16 >> 2 = -4\n -7 / 4 = -1    -7 >> 2 = -2\n",
        note: "Right-shifting a negative int is implementation-defined; gcc on x86-64 Linux does an arithmetic shift, which rounds toward minus infinity, while / rounds toward zero.",
      },
    ],
    behavior: [
      "`signed`, `signed int` and `int` are one type; `signed short` is `short`; `signed long` is `long`.",
      "`char`, `signed char` and `unsigned char` are three distinct types even though `char` has the same range as one of the others.",
      "Signed overflow is undefined behavior; gcc may remove overflow checks that rely on wrap-around. `-fwrapv` makes it wrap.",
      "Right-shifting a negative value is implementation-defined; gcc on x86-64 does an arithmetic shift (`-8 >> 1` is `-4`).",
    ],
    mistakes: [
      "Writing `signed` everywhere for clarity. It adds noise; write `int`. Use `signed` only with `char`.",
      "Expecting signed overflow to wrap like on the hardware. Use unsigned types or check before the operation.",
    ],
    related: ['kw-unsigned', 'kw-char', 'kw-int'],
    lessons: ['m1-signed', 'm1-twos', 'm3-overflow'],
    aliases: ['signed char', 'negative numbers', 'two\'s complement'],
  },
  {
    id: 'kw-unsigned',
    name: 'unsigned',
    cat: 'keyword',
    group: 'Types',
    syntax: 'unsigned int n;  unsigned n;  unsigned char b;  unsigned long long x;',
    summary: "Makes an integer type unsigned: no negative values, and arithmetic wraps around modulo 2^N.",
    explain: [
      "An unsigned type with N bits holds 0 to 2^N-1. `unsigned` alone means `unsigned int` (0..4294967295 on x86-64).",
      "Unsigned arithmetic never overflows in the undefined sense: results are reduced **modulo 2^N**. `0u - 1` is `UINT_MAX`. This makes unsigned types right for bit masks, hashes, checksums and raw bytes.",
      "When an expression mixes a signed and an unsigned operand of the same rank, the signed one is converted to unsigned. A negative number then becomes a huge positive one, which is a frequent source of bugs.",
    ],
    examples: [
      {
        title: 'Wrap-around is defined',
        code: `#include <limits.h>
#include <stdio.h>

int main(void) {
    unsigned int u = 0;
    u = u - 1;
    printf("0 - 1 = %u\\n", u);
    printf("UINT_MAX = %u\\n", UINT_MAX);
    unsigned char c = 250;
    c += 10;
    printf("250 + 10 in a byte = %d\\n", c);
    return 0;
}
`,
        output: "0 - 1 = 4294967295\nUINT_MAX = 4294967295\n250 + 10 in a byte = 4\n",
        note: "260 does not fit in 8 bits, so the stored value is 260 - 256 = 4.",
      },
      {
        title: 'Permission bits in an unsigned mask',
        code: `#include <stdio.h>

#define P_READ  0x1u
#define P_WRITE 0x2u
#define P_EXEC  0x4u

int main(void) {
    unsigned perms = P_READ | P_WRITE;
    printf("perms = 0x%x\\n", perms);
    perms |= P_EXEC;
    perms &= ~P_WRITE;
    printf("perms = 0x%x\\n", perms);
    printf("can write? %s\\n", (perms & P_WRITE) ? "yes" : "no");
    printf("can exec?  %s\\n", (perms & P_EXEC) ? "yes" : "no");
    return 0;
}
`,
        output: "perms = 0x3\nperms = 0x5\ncan write? no\ncan exec?  yes\n",
        note: "Bit operations are best done on unsigned types: no sign bit gets in the way, and the U suffix keeps constants unsigned.",
      },
      {
        title: 'Subtraction below zero and counting down',
        code: `#include <stdio.h>

int main(void) {
    unsigned used = 3, cap = 5;
    printf("used - cap = %u\\n", used - cap);
    unsigned room = used < cap ? cap - used : 0;
    printf("room = %u\\n", room);
    for (unsigned i = 3; i-- > 0;)
        printf("slot %u\\n", i);
    return 0;
}
`,
        output: "used - cap = 4294967294\nroom = 2\nslot 2\nslot 1\nslot 0\n",
        note: "used - cap wraps modulo 2^32 (unsigned is 32 bits with gcc on x86-64 Linux) instead of going negative, so compare before subtracting. A loop like i >= 0 never ends for an unsigned i; test i-- > 0 instead.",
      },
    ],
    behavior: [
      "Unsigned arithmetic is modulo 2^N; there is no undefined overflow (but division by zero is still undefined).",
      "Converting a negative value to unsigned adds 2^N: `(unsigned)-1 == UINT_MAX`.",
      "Usual arithmetic conversions: `int` combined with `unsigned int` becomes `unsigned int`; `int` combined with `unsigned long` becomes `unsigned long`.",
      "printf: `%u`, `%lu`, `%llu`, `%x`. `size_t` is `unsigned long` on x86-64 and prints with `%zu`.",
    ],
    mistakes: [
      "Counting down with `for (unsigned i = n - 1; i >= 0; i--)`. The condition is always true and the loop never ends. Use `for (size_t i = n; i-- > 0; )` or a signed index.",
      "Comparing a signed value with an unsigned one, such as `if (len < sizeof buf)` with a negative `len`. The negative value becomes huge. Check for negative first, or keep both operands the same signedness (`-Wsign-compare` warns).",
      "Subtracting two unsigned sizes, `a - b`, when `b` can be larger. The result wraps to a huge number; compare first.",
    ],
    related: ['kw-signed', 'kw-int', 'kw-char', 'kw-long'],
    lessons: ['m1-signed', 'm3-overflow', 'm3-bitwise', 'm3-fixedwidth'],
    aliases: ['unsigned int', 'unsigned char', 'wrap around', 'modulo'],
  },
  {
    id: 'kw-float',
    name: 'float',
    cat: 'keyword',
    group: 'Types',
    syntax: 'float x = 1.5f;',
    summary: "Declares a single-precision IEEE 754 floating-point number (4 bytes, about 7 significant digits).",
    explain: [
      "`float` stores a binary fraction and exponent in 32 bits: 1 sign bit, 8 exponent bits and 23 fraction bits. That gives about 7 significant decimal digits and a range up to about 3.4e38.",
      "A floating constant without suffix, like `1.5`, is a `double`. Add `f` (`1.5f`) to make it a `float`. When a `float` is passed to `printf`, it is promoted to `double`, so `%f` works for both.",
      "Most decimal fractions, such as 0.1, have no exact binary form, so they are stored rounded. Above 2^24 (16777216) a `float` cannot even represent every integer.",
    ],
    examples: [
      {
        title: 'Limited precision',
        code: `#include <stdio.h>

int main(void) {
    float f = 16777216.0f;
    float g = f + 1.0f;
    printf("%.1f %.1f\\n", f, g);
    printf("%.10f\\n", 0.1f);
    printf("sizeof(float) = %zu\\n", sizeof(float));
    return 0;
}
`,
        output: "16777216.0 16777216.0\n0.1000000015\nsizeof(float) = 4\n",
        note: "16777217 cannot be represented, so adding 1 changes nothing. 0.1f is stored as the nearest binary value.",
      },
      {
        title: 'Averaging sensor readings',
        code: `#include <stdio.h>

int main(void) {
    float temps[] = {21.5f, 22.25f, 23.0f, 22.25f};
    int n = sizeof temps / sizeof temps[0];
    float sum = 0.0f;
    for (int i = 0; i < n; i++)
        sum += temps[i];
    printf("average %.2f C over %d readings\\n", sum / n, n);
    return 0;
}
`,
        output: "average 22.25 C over 4 readings\n",
        note: "These values are exact in binary (quarters and halves), so the average prints cleanly. The f suffix keeps the constants float instead of double.",
      },
      {
        title: 'Adding 0.1 ten times',
        code: `#include <stdio.h>

int main(void) {
    float f = 0.0f;
    double d = 0.0;
    for (int i = 0; i < 10; i++) {
        f += 0.1f;
        d += 0.1;
    }
    printf("float:  %.10f  equal to 1? %d\\n", f, f == 1.0f);
    printf("double: %.17f  equal to 1? %d\\n", d, d == 1.0);
    return 0;
}
`,
        output: "float:  1.0000001192  equal to 1? 0\ndouble: 0.99999999999999989  equal to 1? 0\n",
        note: "0.1 has no exact binary form, and float keeps only about 7 digits, so the error shows up quickly. double has the same problem, just much smaller.",
      },
    ],
    behavior: [
      "x86-64 Linux gcc: IEEE 754 binary32, 4 bytes, 4-byte alignment. `FLT_EPSILON` is about 1.19e-7.",
      "Arithmetic on x86-64 uses SSE registers; `float` math is done in single precision (`FLT_EVAL_METHOD` is 0).",
      "Overflow gives infinity, and 0.0f/0.0f gives NaN; these are not undefined for IEEE types. Converting an out-of-range `float` to an integer type is undefined behavior.",
      "`float` arguments to variadic functions like `printf` are promoted to `double`. scanf needs `%f` for `float *` and `%lf` for `double *`.",
    ],
    mistakes: [
      "Comparing floats with `==` after arithmetic. Compare with a tolerance: `fabsf(a - b) < 1e-6f`.",
      "Using `float` for money. Use integer cents (or a decimal library).",
      "Using `float` by default. `double` is just as fast on x86-64 and much more precise; choose `float` only for large arrays or GPU/hardware formats.",
    ],
    related: ['kw-double', 'kw-long', 'kw-sizeof'],
    lessons: ['m1-float', 'm3-vars', 'm3-conversions'],
    aliases: ['floating point', 'single precision', 'IEEE 754', 'binary32'],
  },
  {
    id: 'kw-double',
    name: 'double',
    cat: 'keyword',
    group: 'Types',
    syntax: 'double x = 3.14;',
    summary: "Declares a double-precision IEEE 754 floating-point number (8 bytes, about 15-16 significant digits).",
    explain: [
      "`double` is the default floating type in C: unsuffixed constants like `3.14` are `double`, and the `<math.h>` functions (`sqrt`, `sin`, `pow`) take and return `double`.",
      "It uses 64 bits: 1 sign bit, 11 exponent bits and 52 fraction bits, giving 15-17 significant decimal digits and a range up to about 1.8e308.",
      "Values like 0.1 and 0.2 are stored rounded, so `0.1 + 0.2` is not exactly `0.3`. This is a property of binary floating point, not a bug in C.",
    ],
    examples: [
      {
        title: 'Rounding in binary',
        code: `#include <stdio.h>

int main(void) {
    double a = 0.1, b = 0.2;
    printf("%.17f\\n", a + b);
    printf("equal to 0.3? %d\\n", a + b == 0.3);
    printf("sizeof(double) = %zu\\n", sizeof(double));
    return 0;
}
`,
        output: "0.30000000000000004\nequal to 0.3? 0\nsizeof(double) = 8\n",
      },
      {
        title: 'Average of integers',
        code: `#include <stdio.h>

int main(void) {
    int scores[] = {90, 85, 78};
    double total = 0;
    for (int i = 0; i < 3; i++)
        total += scores[i];
    printf("average = %.2f\\n", total / 3);
    printf("integer average = %d\\n", (90 + 85 + 78) / 3);
    return 0;
}
`,
        output: "average = 84.33\ninteger average = 84\n",
        note: "Dividing a double by 3 keeps the fraction; dividing two ints truncates.",
      },
      {
        title: 'Comparing with a tolerance',
        code: `#include <math.h>
#include <stdio.h>

static int nearly_equal(double a, double b) {
    return fabs(a - b) < 1e-9;
}

int main(void) {
    double sum = 0.1 + 0.2;
    printf("== says %d\\n", sum == 0.3);
    printf("nearly_equal says %d\\n", nearly_equal(sum, 0.3));
    printf("difference = %.3g\\n", sum - 0.3);
    return 0;
}
`,
        output: "== says 0\nnearly_equal says 1\ndifference = 5.55e-17\n",
        note: "Compare doubles by checking that the difference is small instead of using ==. Scale the tolerance to the size of the values when they can be large.",
        flags: ['-lm'],
      },
    ],
    behavior: [
      "x86-64 Linux gcc: IEEE 754 binary64, 8 bytes, 8-byte alignment. `DBL_EPSILON` is about 2.22e-16.",
      "Arguments and return values travel in SSE registers xmm0-xmm7 under the System V ABI.",
      "Division by zero gives +inf, -inf or NaN. NaN compares unequal to everything, including itself.",
      "printf uses `%f`, `%e`, `%g` for `double`; scanf needs `%lf` for `double *`.",
      "Converting a `double` outside the range of the target integer type (for example `(int)1e10`) is undefined behavior.",
    ],
    mistakes: [
      "Writing `double avg = sum / n;` with `int sum, n`. The division is integer division; write `(double)sum / n`.",
      "Testing `x == 0.3` after computation. Compare with a tolerance: `fabs(x - 0.3) < 1e-9`.",
      "Reading a double with `scanf(\"%f\", &d)`. That expects `float *`; use `%lf`.",
    ],
    related: ['kw-float', 'kw-long', 'kw-int'],
    lessons: ['m1-float', 'm3-vars', 'm6-math'],
    aliases: ['floating point', 'double precision', 'binary64', 'real number'],
  },
  {
    id: 'kw-void',
    name: 'void',
    cat: 'keyword',
    group: 'Types',
    syntax: 'void f(void);  void *p;  (void)expr;',
    summary: "The empty type: a function that returns nothing, a function with no parameters, or a generic pointer.",
    explain: [
      "`void` has no values, so you cannot declare a `void` variable. It is used in three ways. As a return type, `void f(...)` means the function returns nothing. As a parameter list, `int f(void)` means the function takes no arguments.",
      "`void *` is a **generic object pointer**: it can hold the address of any object and converts implicitly to and from other object pointer types. `malloc` returns `void *`, and `memcpy` takes `void *`. You cannot dereference a `void *` or do arithmetic on it in standard C; convert it to a typed pointer first.",
      "A cast to `void`, as in `(void)x;`, evaluates an expression and discards its value. It tells the compiler and the reader that ignoring the value is deliberate, and silences unused-variable warnings.",
    ],
    examples: [
      {
        title: 'The three uses of void',
        code: `#include <stdio.h>

static void greet(const char *name) {
    printf("hello, %s\\n", name);
}

static int answer(void) {
    return 42;
}

int main(void) {
    greet("world");
    printf("%d\\n", answer());
    int x = 7;
    void *p = &x;
    int *ip = p;
    printf("%d\\n", *ip);
    (void)answer();
    return 0;
}
`,
        output: "hello, world\n42\n7\n",
      },
      {
        title: 'A qsort comparator takes const void *',
        code: `#include <stdio.h>
#include <stdlib.h>

static int by_port(const void *a, const void *b) {
    int x = *(const int *)a;
    int y = *(const int *)b;
    return (x > y) - (x < y);
}

int main(void) {
    int ports[] = {8080, 22, 443, 53, 80};
    size_t n = sizeof ports / sizeof ports[0];
    qsort(ports, n, sizeof ports[0], by_port);
    for (size_t i = 0; i < n; i++)
        printf("%d%c", ports[i], i + 1 < n ? ' ' : '\\n');
    return 0;
}
`,
        output: "22 53 80 443 8080\n",
        note: "qsort works on any element type, so it passes void pointers; the comparator converts them back to the real type. (a > b) - (a < b) avoids overflow that a - b could cause.",
      },
      {
        title: 'A generic swap needs the size',
        code: `#include <stdio.h>

static void swap(void *a, void *b, size_t size) {
    unsigned char *p = a, *q = b;
    for (size_t i = 0; i < size; i++) {
        unsigned char t = p[i];
        p[i] = q[i];
        q[i] = t;
    }
}

int main(void) {
    int x = 1, y = 2;
    double u = 1.5, v = 2.5;
    swap(&x, &y, sizeof x);
    swap(&u, &v, sizeof u);
    printf("%d %d %.1f %.1f\\n", x, y, u, v);
    return 0;
}
`,
        output: "2 1 2.5 1.5\n",
        note: "A void * carries no size or type, so the caller must pass the size and the function works on bytes through unsigned char *. Arithmetic on void * itself is not allowed in standard C.",
      },
    ],
    behavior: [
      "In C17, `int f();` (empty parentheses) declares a function with unspecified parameters, not zero parameters. Write `int f(void)`. C23 changes `()` to mean no parameters.",
      "`void *` converts implicitly to any object pointer type in C (not in C++), so `int *p = malloc(n * sizeof *p);` needs no cast.",
      "`sizeof(void)` and arithmetic on `void *` are constraint violations in standard C; gcc allows them as an extension and treats the size as 1 (`-Wpointer-arith` warns).",
      "`void *` is not guaranteed to hold a function pointer in ISO C, though POSIX (and `dlsym`) requires it to work.",
      "Falling off the end of a `void` function is fine; `return expr;` with a value in a `void` function is an error.",
    ],
    mistakes: [
      "Dereferencing a `void *` directly (`*p`). Convert it to the real type first: `int *ip = p; *ip`.",
      "Declaring `int main()` and other functions with empty parentheses in C17. Write `(void)` so the compiler checks calls.",
      "Using the result of a `void` function, for example `x = free(p);`. A `void` function has no value to use.",
    ],
    related: ['kw-return', 'kw-sizeof', 'kw-int'],
    lessons: ['m5-voidnull', 'm3-functions'],
    aliases: ['void pointer', 'void *', 'generic pointer', 'no return value'],
  },
  {
    id: 'kw-bool',
    name: '_Bool',
    cat: 'keyword',
    group: 'Types',
    syntax: '_Bool flag = 1;  #include <stdbool.h>  bool ok = true;',
    summary: "The boolean type (C99): an unsigned integer type that holds only 0 or 1.",
    explain: [
      "`_Bool` holds 0 or 1. Converting any scalar value to `_Bool` gives 0 if the value compares equal to zero and 1 otherwise. So `_Bool b = 5;` stores 1, and `_Bool h = 0.5;` also stores 1 (an `int` would store 0).",
      "The header `<stdbool.h>` defines the friendlier names `bool`, `true` (1) and `false` (0). Most code uses those. In **C23**, `bool`, `true` and `false` become real keywords and `_Bool` remains as an alternative spelling.",
      "Comparison and logical operators (`==`, `<`, `&&`, `!`) still produce `int` values 0 or 1 in C17, not `_Bool`.",
    ],
    examples: [
      {
        title: 'Conversion to _Bool',
        code: `#include <stdbool.h>
#include <stdio.h>

int main(void) {
    _Bool a = 5;
    _Bool half = 0.5;
    int ihalf = (int)0.5;
    bool done = false;
    done = !done;
    printf("%d %d %d %d\\n", a, half, ihalf, done);
    printf("sizeof(_Bool) = %zu\\n", sizeof(_Bool));
    return 0;
}
`,
        output: "1 1 0 1\nsizeof(_Bool) = 1\n",
        note: "0.5 is nonzero, so it becomes true; converting it to int truncates to 0.",
      },
      {
        title: 'A predicate that returns bool',
        code: `#include <stdbool.h>
#include <stdio.h>

static bool valid_port(long p) {
    return p > 0 && p <= 65535;
}

int main(void) {
    long ports[] = {22, 0, 65535, 70000};
    for (int i = 0; i < 4; i++)
        printf("%ld: %s\\n", ports[i], valid_port(ports[i]) ? "valid" : "invalid");
    return 0;
}
`,
        output: "22: valid\n0: invalid\n65535: valid\n70000: invalid\n",
      },
      {
        title: 'bool versus a narrow integer flag',
        code: `#include <stdbool.h>
#include <stdio.h>

int main(void) {
    int status = 0x100;
    unsigned char as_byte = status;
    bool as_bool = status;
    printf("as unsigned char: %d\\n", as_byte);
    printf("as bool:          %d\\n", as_bool);
    return 0;
}
`,
        output: "as unsigned char: 0\nas bool:          1\n",
        note: "Converting to bool tests for nonzero, so 0x100 becomes 1. Converting to unsigned char keeps only the low byte, so the same value becomes 0 and the flag is silently lost.",
      },
    ],
    behavior: [
      "x86-64 Linux gcc: `sizeof(_Bool)` is 1; values are stored as the byte 0 or 1.",
      "Any nonzero value, including a non-null pointer or NaN, converts to 1.",
      "Reading a `_Bool` object whose byte is not 0 or 1 (for example after `memcpy` of garbage) is undefined behavior.",
      "C23: `bool`, `true`, `false` are keywords; `true` and `false` have type `bool`.",
    ],
    mistakes: [
      "Writing `if (flag == true)` with an `int` flag that may hold 2. Test the value itself: `if (flag)`.",
      "Defining your own `#define bool int` alongside `<stdbool.h>`. Use the standard header.",
    ],
    related: ['kw-int', 'kw-if', 'kw-unsigned'],
    lessons: ['m6-stdint', 'm3-logic'],
    aliases: ['bool', 'boolean', 'true', 'false', 'stdbool.h'],
  },

  // ───────────────────────── Type qualifiers ─────────────────────────
  {
    id: 'kw-const',
    name: 'const',
    cat: 'keyword',
    group: 'Type qualifiers',
    syntax: 'const int n = 10;  const char *p;  char *const q = buf;',
    summary: "Qualifies an object as read-only: the program may not modify it through this name.",
    explain: [
      "A `const` object must be initialized and cannot be assigned afterwards; the compiler rejects `n = 5;`. Static-duration `const` objects are typically placed in the **.rodata** section, which is mapped read-only, so writing to them at run time causes a segmentation fault.",
      "With pointers, position matters. Read the declaration right to left: `const char *p` is a pointer to const char (you cannot change `*p`, but you can move `p`). `char *const q` is a const pointer to char (you can change `*q`, but not `q`).",
      "Use `const` on pointer parameters to promise that a function only reads the data, like `strlen(const char *s)`. The caller can then pass both const and non-const data.",
      "Unlike in C++, a `const int` is **not** a constant expression in C. You cannot use it as a `case` label or as a file-scope array size; use an `enum` constant or `#define` for that.",
    ],
    examples: [
      {
        title: 'Read-only lookup table',
        code: `#include <stdio.h>

static const int days[12] = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
static const char *const names[] = {"Jan", "Feb", "Mar"};

int main(void) {
    for (int m = 0; m < 3; m++)
        printf("%s has %d days\\n", names[m], days[m]);
    return 0;
}
`,
        output: "Jan has 31 days\nFeb has 28 days\nMar has 31 days\n",
        note: "Both arrays live in .rodata. names is an array of const pointers to const characters.",
      },
      {
        title: 'const pointer parameter',
        code: `#include <stdio.h>

static size_t count_char(const char *s, char c) {
    size_t n = 0;
    for (; *s != '\\0'; s++)
        if (*s == c)
            n++;
    return n;
}

int main(void) {
    printf("%zu\\n", count_char("banana", 'a'));
    return 0;
}
`,
        output: "3\n",
        note: "s itself is moved forward; only the characters it points to are read-only.",
      },
      {
        title: 'Pointer to const versus const pointer',
        code: `#include <stdio.h>

int main(void) {
    const char *msg = "link up";
    msg = "link down";          /* fine: the pointer itself is not const */
    char buf[] = "eth0";
    char *const slot = buf;
    slot[3] = '1';              /* fine: the chars are not const */
    const char *const fixed = "lo";
    printf("%s, %s, %s\\n", msg, slot, fixed);
    return 0;
}
`,
        output: "link down, eth1, lo\n",
        note: "Read the declaration from the name outward: msg is a pointer to const char (it may move, the chars may not change); slot is a const pointer to char (it may not move, the chars may change).",
      },
    ],
    behavior: [
      "Modifying a `const`-defined object through a cast pointer is **undefined behavior**; for globals and string literals on Linux it usually crashes with SIGSEGV because .rodata is read-only.",
      "A pointer to non-const converts implicitly to a pointer to const, but not the other way round (gcc warns: discards const qualifier).",
      "`T **` does not convert implicitly to `const T **`; that conversion would allow const data to be modified.",
      "A `const` local variable still lives on the stack; `const` controls what the code may do, not always where the object is stored.",
      "String literals have type `char[]` in C (not `const char[]`), but modifying them is undefined behavior. Store them in `const char *`.",
    ],
    mistakes: [
      "Writing `char *s = \"text\"; s[0] = 'T';`. The literal is read-only; use `char s[] = \"text\";` to get a writable copy.",
      "Using a `const int` as a case label or file-scope array size. Use `enum { SIZE = 16 };` or `#define SIZE 16`.",
      "Confusing `const char *p` with `char *const p`. Read right to left: the `const` applies to what is on its left (or right, if it is first).",
      "Casting away `const` to silence a warning. Fix the function signature instead, so it takes `const T *`.",
    ],
    related: ['kw-volatile', 'kw-restrict', 'kw-static', 'kw-enum'],
    lessons: ['m3-storage', 'm5-ptrdecl', 'm5-segments'],
    aliases: ['read-only', 'constant', 'const pointer', 'pointer to const', 'rodata'],
  },
  {
    id: 'kw-volatile',
    name: 'volatile',
    cat: 'keyword',
    group: 'Type qualifiers',
    syntax: 'volatile int flag;  volatile uint32_t *reg;',
    summary: "Tells the compiler that an object may change or be observed outside the program's control, so every access must really happen.",
    explain: [
      "Normally the optimizer keeps a variable in a register, merges repeated reads and removes writes nobody reads. `volatile` forbids that for the qualified object: each read in the source becomes a real load from memory, and each write becomes a real store, in program order relative to other volatile accesses.",
      "It exists for memory-mapped hardware registers (a status register can change by itself; writing a command register has side effects), for variables changed by a signal handler (`volatile sig_atomic_t`), and for variables that must survive `longjmp`.",
      "`volatile` is **not** a threading tool. It gives no atomicity and no ordering with ordinary memory or with other CPUs. Use `_Atomic` / `<stdatomic.h>` or mutexes for data shared between threads.",
    ],
    examples: [
      {
        title: 'Flag set by a signal handler',
        code: `#include <signal.h>
#include <stdio.h>

static volatile sig_atomic_t got_signal = 0;

static void handler(int sig) {
    (void)sig;
    got_signal = 1;
}

int main(void) {
    signal(SIGINT, handler);
    raise(SIGINT);
    if (got_signal)
        printf("handler ran, flag = %d\\n", (int)got_signal);
    return 0;
}
`,
        output: "handler ran, flag = 1\n",
        note: "The handler runs outside normal control flow, so main must re-read the flag from memory.",
      },
      {
        title: 'Every access is kept',
        code: `#include <stdio.h>

int main(void) {
    volatile int spins = 0;
    for (int i = 0; i < 1000; i++)
        spins++;
    printf("%d\\n", spins);
    return 0;
}
`,
        output: "1000\n",
        note: "With -O2 a plain int loop would be folded into a constant; with volatile the compiler emits 1000 loads and stores (useful in delay loops and benchmarks).",
      },
      {
        title: 'Locals that must survive longjmp',
        code: `#include <setjmp.h>
#include <stdio.h>

static jmp_buf env;

static void connect_or_fail(int attempt) {
    if (attempt < 3)
        longjmp(env, attempt);
    printf("connected on attempt %d\\n", attempt);
}

int main(void) {
    volatile int attempts = 0;
    if (setjmp(env) != 0)
        printf("attempt %d failed, retrying\\n", attempts);
    attempts++;
    connect_or_fail(attempts);
    printf("total attempts: %d\\n", attempts);
    return 0;
}
`,
        output: "attempt 1 failed, retrying\nattempt 2 failed, retrying\nconnected on attempt 3\ntotal attempts: 3\n",
        note: "A local changed between setjmp and longjmp has an indeterminate value afterwards unless it is volatile. With volatile, the count of 3 is guaranteed.",
      },
    ],
    behavior: [
      "Accessing a volatile object is a side effect; the compiler may not remove, merge or reorder volatile accesses relative to each other.",
      "Ordinary (non-volatile) loads and stores may still be moved across a volatile access, and the CPU may reorder at run time; hardware drivers add barriers for that.",
      "Accessing a volatile-defined object through a non-volatile pointer is undefined behavior.",
      "Local variables modified between `setjmp` and `longjmp` have indeterminate values unless they are `volatile`.",
      "In the Linux kernel, `READ_ONCE`/`WRITE_ONCE` and `readl`/`writel` wrap volatile accesses with the needed barriers.",
    ],
    mistakes: [
      "Using `volatile int counter` to share a counter between threads. `counter++` is still a non-atomic read-modify-write; use `_Atomic int` or a mutex.",
      "Declaring `volatile uint32_t *reg` when you mean the pointer itself is volatile. `volatile uint32_t *reg` (pointer to volatile) is what MMIO needs.",
      "Sprinkling `volatile` to make a bug go away with -O2. Find the real data race or undefined behavior instead.",
    ],
    related: ['kw-const', 'kw-atomic', 'kw-restrict', 'kw-register'],
    lessons: ['m3-storage', 'm2-mmio', 'm14-mmio', 'm9-ordering'],
    aliases: ['memory-mapped I/O', 'MMIO', 'optimizer', 'sig_atomic_t', 'hardware register'],
  },
  {
    id: 'kw-restrict',
    name: 'restrict',
    cat: 'keyword',
    group: 'Type qualifiers',
    syntax: 'void f(int *restrict dst, const int *restrict src);',
    summary: "A pointer qualifier (C99) promising that, while the pointer is in use, the object it points to is accessed only through it.",
    explain: [
      "Without extra information, the compiler must assume two pointers may point at overlapping memory (aliasing). A write through `dst` might change what `src` points at, so it has to reload `*src` after every store, and it cannot easily vectorize loops.",
      "`restrict` is a promise from the programmer: for the lifetime of this pointer, any object accessed through it and also modified is not accessed through any other pointer. The compiler can then keep values in registers and use SIMD instructions.",
      "The standard library uses it to document contracts: `memcpy(void *restrict dst, const void *restrict src, size_t n)` requires non-overlapping buffers, while `memmove` (no restrict) allows overlap.",
    ],
    examples: [
      {
        title: 'Adding arrays with restrict pointers',
        code: `#include <stdio.h>

static void add_arrays(int n, int *restrict dst,
                       const int *restrict a, const int *restrict b) {
    for (int i = 0; i < n; i++)
        dst[i] = a[i] + b[i];
}

int main(void) {
    int a[] = {1, 2, 3};
    int b[] = {10, 20, 30};
    int d[3];
    add_arrays(3, d, a, b);
    printf("%d %d %d\\n", d[0], d[1], d[2]);
    return 0;
}
`,
        output: "11 22 33\n",
        note: "The three arrays are distinct objects, so the promise holds.",
      },
      {
        title: 'A scale factor that cannot alias the data',
        code: `#include <stdio.h>

static void scale(int *restrict v, const int *restrict factor, int n) {
    for (int i = 0; i < n; i++)
        v[i] *= *factor;
}

int main(void) {
    int sizes[] = {1, 2, 4, 8};
    int kib = 1024;
    scale(sizes, &kib, 4);
    for (int i = 0; i < 4; i++)
        printf("%d%c", sizes[i], i < 3 ? ' ' : '\\n');
    return 0;
}
`,
        output: "1024 2048 4096 8192\n",
        note: "Because of restrict, the compiler may read *factor once instead of after every store to v[i]. Calling scale(v, &v[0], n) would break the promise and is undefined behavior.",
      },
      {
        title: 'Overlapping copies need memmove',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char buf[16] = "HDR:payload";
    size_t hdr = 4;
    size_t len = strlen(buf);
    memmove(buf, buf + hdr, len - hdr + 1);
    printf("[%s]\\n", buf);
    return 0;
}
`,
        output: "[payload]\n",
        note: "memcpy's parameters are declared restrict, so it must not be given overlapping buffers. memmove has no restrict and handles overlap, which is what dropping a consumed prefix from a buffer needs.",
      },
    ],
    behavior: [
      "Breaking the promise (passing overlapping buffers where one is modified) is **undefined behavior**; the compiler will not detect it.",
      "`restrict` applies only to pointer types: `int *restrict p` is valid, `restrict int x` is an error.",
      "It is a C keyword only; C++ has no `restrict` (gcc and clang offer `__restrict__`).",
      "Removing every `restrict` from a correct program never changes its meaning; it only affects optimization.",
    ],
    mistakes: [
      "Calling `memcpy` with overlapping source and destination. Use `memmove` when buffers can overlap.",
      "Adding `restrict` to pointers that can legitimately alias (for example `dst` and `src` that may be the same array). Leave it off in that case.",
      "Writing `restrict int *p`. The qualifier goes after the `*`: `int *restrict p`.",
    ],
    related: ['kw-const', 'kw-volatile'],
    lessons: ['m3-storage', 'm5-objrep', 'm6-impl-mem'],
    aliases: ['aliasing', 'pointer aliasing', '__restrict', 'memcpy overlap'],
  },

  // ───────────────────────── Storage class ─────────────────────────
  {
    id: 'kw-auto',
    name: 'auto',
    cat: 'keyword',
    group: 'Storage class',
    syntax: 'auto int n = 0;  /* C17: same as  int n = 0;  inside a block */',
    summary: "In C17, the storage class for automatic (stack) variables, which is already the default for block-scope variables.",
    explain: [
      "Every variable declared inside a function without `static`, `extern` or `_Thread_local` has **automatic storage duration**: it is created when execution enters its block and destroyed when it leaves. `auto` states this explicitly, so `auto int n;` and `int n;` inside a function mean the same thing. That is why you almost never see it.",
      "Automatic variables normally live in the function's stack frame (or only in registers). They are not initialized unless you give an initializer; reading one before assigning it gives an indeterminate value.",
      "**C23 change:** `auto` can infer a type from the initializer, like `auto x = 3.5;` (x is `double`). In C++ `auto` already means type inference. In C17 `auto x = 3.5;` relies on the old implicit-int rule and is invalid.",
    ],
    examples: [
      {
        title: 'auto versus static locals',
        code: `#include <stdio.h>

static void tick(void) {
    auto int a = 0;
    static int s = 0;
    a++;
    s++;
    printf("auto %d, static %d\\n", a, s);
}

int main(void) {
    tick();
    tick();
    tick();
    return 0;
}
`,
        output: "auto 1, static 1\nauto 1, static 2\nauto 1, static 3\n",
        note: "a is created fresh on each call; s keeps its value between calls.",
      },
      {
        title: 'Each call gets its own copy',
        code: `#include <stdio.h>

static void depth(int n) {
    auto int mine = n * 10;
    if (n < 3)
        depth(n + 1);
    printf("level %d sees %d\\n", n, mine);
}

int main(void) {
    depth(1);
    return 0;
}
`,
        output: "level 3 sees 30\nlevel 2 sees 20\nlevel 1 sees 10\n",
        note: "Every active call of depth() has its own auto variable on the stack, so the values come back in reverse order as the calls return.",
      },
      {
        title: 'Do not return an auto array; fill the caller\'s buffer',
        code: `#include <stdio.h>

static void format_ip(unsigned ip, char *out, size_t size) {
    snprintf(out, size, "%u.%u.%u.%u",
             ip >> 24, (ip >> 16) & 0xff, (ip >> 8) & 0xff, ip & 0xff);
}

int main(void) {
    char text[16];
    format_ip(0xC0A80001u, text, sizeof text);
    printf("%s\\n", text);
    return 0;
}
`,
        output: "192.168.0.1\n",
        note: "An auto variable dies when its function returns, so returning its address leaves a dangling pointer. Let the caller own the storage. (In C23, auto changes meaning: it deduces a type.)",
      },
    ],
    behavior: [
      "`auto` is allowed only at block scope (inside functions); at file scope it is an error.",
      "An automatic variable's lifetime ends at the closing brace of its block; using a pointer to it afterwards is undefined behavior.",
      "Reading an uninitialized automatic variable gives an indeterminate value; in some cases (if its address is never taken) it is undefined behavior.",
      "C23: `auto` with an initializer and no type infers the type.",
    ],
    mistakes: [
      "Writing `auto` everywhere because it looks explicit. It adds nothing in C17; leave it out.",
      "Expecting C++-style type inference (`auto x = 1.5;`) in C17. Write the type, or compile with `-std=c23`.",
      "Returning the address of an automatic variable from a function. Return the value, use `static`, or allocate with `malloc`.",
    ],
    related: ['kw-static', 'kw-register', 'kw-extern'],
    lessons: ['m3-storage', 'm3-scope', 'm5-frames'],
    aliases: ['automatic storage', 'stack variable', 'local variable', 'type inference'],
  },
  {
    id: 'kw-register',
    name: 'register',
    cat: 'keyword',
    group: 'Storage class',
    syntax: 'register int i;',
    summary: "A hint that an automatic variable is used heavily; its only enforced effect is that its address cannot be taken.",
    explain: [
      "`register` was a request to keep a variable in a CPU register. Modern compilers allocate registers far better than programmers, so gcc ignores the hint when optimizing.",
      "One rule is still enforced: you cannot apply `&` to a `register` variable, even if the compiler keeps it in memory. A `register` array cannot be indexed meaningfully, because indexing needs the array's address.",
      "`register` is allowed only for block-scope variables and function parameters. C++17 removed it, but it remains valid in C17 and C23.",
    ],
    examples: [
      {
        title: 'A register loop counter',
        code: `#include <stdio.h>

int main(void) {
    register int sum = 0;
    for (register int i = 1; i <= 100; i++)
        sum += i;
    printf("sum 1..100 = %d\\n", sum);
    return 0;
}
`,
        output: "sum 1..100 = 5050\n",
        note: "Writing &sum here would be a compile error.",
      },
      {
        title: 'A checksum with a register accumulator',
        code: `#include <stdio.h>

static unsigned short checksum(const unsigned char *p, size_t n) {
    register unsigned long sum = 0;
    for (size_t i = 0; i + 1 < n; i += 2)
        sum += (unsigned long)(p[i] << 8 | p[i + 1]);
    while (sum >> 16)
        sum = (sum & 0xffff) + (sum >> 16);
    return (unsigned short)~sum;
}

int main(void) {
    const unsigned char hdr[] = {0x45, 0x00, 0x00, 0x1c, 0xab, 0xcd, 0x00, 0x00};
    printf("checksum 0x%04x\\n", checksum(hdr, sizeof hdr));
    return 0;
}
`,
        output: "checksum 0x0f16\n",
        note: "This is the one's-complement sum used by IP headers. register is only a hint; at -O1 and above gcc keeps sum in a register anyway.",
      },
      {
        title: 'Only sizeof works on a register array',
        code: `#include <stdio.h>

int main(void) {
    register int a[4] = {1, 2, 3, 4};
    printf("sizeof a = %zu\\n", sizeof a);
    printf("elements = %zu\\n", sizeof a / sizeof(int));
    return 0;
}
`,
        output: "sizeof a = 16\nelements = 4\n",
        note: "Indexing a register array needs its address, which register forbids, so a[0] would not compile. sizeof and _Alignof are the only operators allowed on it, which makes register arrays almost useless. Sizes are for gcc on x86-64 Linux.",
      },
    ],
    behavior: [
      "Taking the address of a `register` object (`&x`) is a constraint violation; gcc reports an error.",
      "At `-O0` gcc may actually keep a `register` variable in a register instead of on the stack; at `-O1` and above the keyword has no effect on code generation.",
      "Not allowed at file scope. gcc's `register int x asm(\"rbx\");` is a separate GNU extension for global register variables.",
      "A `register` array decays to a pointer only through its address, so using it as `arr[i]` is undefined in standard C.",
    ],
    mistakes: [
      "Adding `register` to speed up code. It does nothing at -O2; measure and optimize the algorithm instead.",
      "Passing `&r` of a register variable to `scanf`. Remove `register` from any variable whose address you need.",
    ],
    related: ['kw-auto', 'kw-volatile', 'kw-static'],
    lessons: ['m3-storage', 'm2-registers'],
    aliases: ['CPU register', 'register hint'],
  },
  {
    id: 'kw-static',
    name: 'static',
    cat: 'keyword',
    group: 'Storage class',
    syntax: 'static int count;  static void helper(void);  void f(int a[static 4]);',
    summary: "Gives a local variable a lifetime of the whole program, or makes a file-scope name private to its source file.",
    explain: [
      "`static` has two main meanings depending on where it appears. **Inside a function**, it gives a variable static storage duration: the variable is created once before `main` runs, keeps its value between calls, and lives in **.data** (if initialized to nonzero) or **.bss** (if zero), not on the stack. Its initializer must be a constant expression and runs only once.",
      "**At file scope** (outside any function), `static` gives a variable or function **internal linkage**: the name is visible only inside that translation unit (the .c file after preprocessing). Other files cannot reach it with `extern`, and two files can each have their own `static int count;` without a clash. Use it for every helper that is not part of a module's public interface.",
      "A third, rarer use appears in array parameters: `void f(int a[static 4])` promises that the caller passes a pointer to at least 4 elements, which lets the compiler warn about NULL or short arrays.",
    ],
    examples: [
      {
        title: 'A counter that remembers',
        code: `#include <stdio.h>

static int next_id(void) {
    static int id = 100;
    return id++;
}

int main(void) {
    int a = next_id();
    int b = next_id();
    int c = next_id();
    printf("%d %d %d\\n", a, b, c);
    return 0;
}
`,
        output: "100 101 102\n",
        note: "id is initialized once (it is stored in .data); each call continues from the previous value. next_id itself is static, so other .c files cannot call it.",
      },
      {
        title: 'File-private state for a small log',
        code: `#include <stdio.h>

#define SLOTS 3
static int ring[SLOTS];
static unsigned next;

static void log_event(int code) {
    ring[next % SLOTS] = code;
    next++;
}

int main(void) {
    for (int code = 100; code <= 104; code++)
        log_event(code);
    for (unsigned i = next - SLOTS; i < next; i++)
        printf("%d\\n", ring[i % SLOTS]);
    return 0;
}
`,
        output: "102\n103\n104\n",
        note: "The static buffer and index are invisible to other source files, and the static functions cannot clash with functions of the same name elsewhere. The oldest entry is overwritten when the ring is full.",
      },
      {
        title: '[static 4] in an array parameter',
        code: `#include <stdio.h>

static unsigned ipv4_to_u32(const unsigned char addr[static 4]) {
    return (unsigned)addr[0] << 24 | (unsigned)addr[1] << 16 |
           (unsigned)addr[2] << 8 | addr[3];
}

int main(void) {
    unsigned char ip[4] = {10, 0, 0, 1};
    printf("0x%08x\\n", ipv4_to_u32(ip));
    return 0;
}
`,
        output: "0x0a000001\n",
        note: "Inside the brackets of a parameter, static promises at least that many elements. gcc warns when a caller passes a smaller array or NULL.",
      },
    ],
    behavior: [
      "Static-duration objects without an initializer are zero-initialized (pointers to NULL) and placed in .bss, which takes no space in the executable file.",
      "The initializer of a static object must be a constant expression; `static int x = f();` is an error in C (it is allowed in C++).",
      "A `static` local is shared by all calls, including recursive calls and calls from different threads; that makes such functions non-reentrant and not thread-safe.",
      "`static` functions appear as local (`t`) symbols in `nm` output; non-static ones are global (`T`).",
      "`static` and `extern` cannot both be applied to the same declaration.",
    ],
    mistakes: [
      "Returning a pointer to a static buffer (like `strtok` or `asctime` do) and calling the function again before using the result. The second call overwrites the first; copy the data or let the caller pass a buffer.",
      "Putting `static int x;` in a header. Every .c file that includes it gets its own private copy; put `extern int x;` in the header and define it once in one .c file.",
      "Forgetting `static` on internal helper functions, which pollutes the global namespace and can clash at link time. Make every file-local function `static`.",
    ],
    related: ['kw-extern', 'kw-auto', 'kw-const', 'kw-thread-local'],
    lessons: ['m3-scope', 'm3-linkage', 'm5-segments', 'm4-reloc'],
    aliases: ['static local', 'internal linkage', 'file scope', 'persistent variable', '.bss', '.data'],
  },
  {
    id: 'kw-extern',
    name: 'extern',
    cat: 'keyword',
    group: 'Storage class',
    syntax: 'extern int counter;  extern void log_msg(const char *s);',
    summary: "Declares a name with external linkage that is defined elsewhere, without allocating storage for it.",
    explain: [
      "A **declaration** says a name exists and what its type is. A **definition** also creates the object (allocates storage) or provides the function body. `extern int counter;` is only a declaration: it tells the compiler that some translation unit defines `int counter`, and the linker will connect the uses to that definition.",
      "The usual pattern is: put `extern int counter;` in a header, include the header everywhere `counter` is used, and write `int counter = 0;` in exactly one .c file. This follows the **one definition rule**: many declarations are fine, but only one definition.",
      "Function declarations are `extern` by default, so `extern void f(void);` and `void f(void);` are identical. Writing `extern` on functions is legal but redundant.",
    ],
    examples: [
      {
        title: 'Declaration before definition',
        code: `#include <stdio.h>

extern int counter;     /* declaration: no storage yet */
void bump(void);        /* functions are extern by default */

int main(void) {
    bump();
    bump();
    printf("counter = %d\\n", counter);
    return 0;
}

int counter = 10;       /* definition: storage in .data */

void bump(void) {
    counter++;
}
`,
        output: "counter = 12\n",
        note: "In a real program the extern line lives in a header and the definition in another .c file; the linker resolves it the same way.",
      },
      {
        title: 'Declaring a table defined elsewhere',
        code: `#include <stddef.h>
#include <stdio.h>

extern const int port_table[];
extern const size_t port_count;

int main(void) {
    for (size_t i = 0; i < port_count; i++)
        printf("port %d\\n", port_table[i]);
    return 0;
}

const int port_table[] = {22, 80, 443};
const size_t port_count = sizeof port_table / sizeof port_table[0];
`,
        output: "port 22\nport 80\nport 443\n",
        note: "This is what a header does: it declares the array with unknown size and a separate count, and one .c file defines them. sizeof cannot be used on the incomplete array, hence port_count.",
      },
      {
        title: 'Reaching a shadowed global',
        code: `#include <stdio.h>

int level = 3;

int main(void) {
    int level = 1;
    {
        extern int level;
        printf("global level = %d\\n", level);
    }
    printf("local level = %d\\n", level);
    return 0;
}
`,
        output: "global level = 3\nlocal level = 1\n",
        note: "The block-scope extern declaration refers to the file-scope level, even though a local of the same name hides it in main.",
      },
    ],
    behavior: [
      "`extern int x = 5;` at file scope is a definition (the initializer wins); gcc warns that it is initialized and declared extern.",
      "If a name is used but never defined anywhere, compilation succeeds and linking fails with `undefined reference to 'x'`.",
      "Two definitions of the same external object cause `multiple definition` at link time (gcc 10+ defaults to `-fno-common`, so even uninitialized globals in two files clash).",
      "An `extern` declaration inside a block refers to the file-scope object, not a new local.",
      "`extern` declarations of the same name must have compatible types in all files; a mismatch is undefined behavior that the linker does not detect.",
    ],
    mistakes: [
      "Defining a global in a header (`int count = 0;`). Each .c file that includes it defines it again and linking fails. Put `extern int count;` in the header and the definition in one .c file.",
      "Declaring `extern int buf[];` in one file but defining `int *buf;` in another. Arrays and pointers are different; declare exactly the type that is defined.",
      "Trying to reach a `static` global from another file with `extern`. Static names have internal linkage; remove `static` or add an accessor function.",
    ],
    related: ['kw-static', 'kw-typedef', 'kw-inline'],
    lessons: ['m3-linkage', 'm4-tu', 'm4-reloc', 'm4-linking'],
    aliases: ['external linkage', 'global variable', 'declaration', 'one definition rule', 'undefined reference'],
  },

  // ───────────────────────── Control flow ─────────────────────────
  {
    id: 'kw-if',
    name: 'if',
    cat: 'keyword',
    group: 'Control flow',
    syntax: 'if (condition) statement  if (condition) statement else statement',
    summary: "Runs a statement only when a condition is nonzero.",
    explain: [
      "`if` evaluates its condition, which must have scalar type (integer, floating or pointer). If the value is not equal to zero the statement runs; otherwise it is skipped (or the `else` branch runs). There is no special boolean requirement: `if (n % 2)` and `if (ptr)` are common idioms.",
      "The controlled statement is a single statement. Use braces `{ }` to group several statements into one compound statement. Always using braces avoids the classic bug where a second indented line silently runs unconditionally.",
      "In machine code an `if` becomes a compare (`cmp`/`test`) followed by a conditional jump (`je`, `jne`, `jl`...). Optimizers may turn simple ones into a branch-free `cmov`.",
    ],
    examples: [
      {
        title: 'Conditions are just numbers',
        code: `#include <stdio.h>

int main(void) {
    int flags = 0x4;
    int n = 7;
    const char *name = "eth0";

    if (flags & 0x4)
        printf("bit 2 is set\\n");
    if (!(flags & 0x1))
        printf("bit 0 is clear\\n");
    if (n % 2)
        printf("%d is odd\\n", n);
    if (name)
        printf("name is %s\\n", name);
    return 0;
}
`,
        output: "bit 2 is set\nbit 0 is clear\n7 is odd\nname is eth0\n",
      },
      {
        title: 'Validating a port argument',
        code: `#include <stdio.h>
#include <stdlib.h>

static int parse_port(const char *s) {
    char *end;
    long v = strtol(s, &end, 10);
    if (end == s || *end != '\\0')
        return -1;
    if (v < 1 || v > 65535)
        return -2;
    return (int)v;
}

int main(void) {
    const char *args[] = {"8080", "80x", "70000", ""};
    for (int i = 0; i < 4; i++)
        printf("\\"%s\\" -> %d\\n", args[i], parse_port(args[i]));
    return 0;
}
`,
        output: "\"8080\" -> 8080\n\"80x\" -> -1\n\"70000\" -> -2\n\"\" -> -1\n",
        note: "Each if rejects one kind of bad input and returns early, so the code that follows only ever sees a valid port.",
      },
      {
        title: 'Short-circuit guards the second test',
        code: `#include <stdio.h>

struct msg { int len; };

int main(void) {
    struct msg m = { 5 };
    struct msg *list[] = { &m, NULL };
    for (int k = 0; k < 2; k++) {
        struct msg *p = list[k];
        if (p != NULL && p->len > 0)
            printf("message %d has %d bytes\\n", k, p->len);
        else
            printf("message %d is missing or empty\\n", k);
    }
    const char buf[3] = {'a', 'b', 'c'};
    int i = 3;
    if (i < 3 && buf[i] == 'c')
        printf("not reached\\n");
    return 0;
}
`,
        output: "message 0 has 5 bytes\nmessage 1 is missing or empty\n",
        note: "&& stops as soon as the left side is false, so p->len is never read through a null pointer and buf[i] is never read past the end.",
      },
    ],
    behavior: [
      "The condition is compared with 0: integers with 0, floating values with 0.0, pointers with NULL.",
      "Only the selected branch is evaluated.",
      "C has no `elif`; `else if` is just an `else` whose statement is another `if`.",
      "C17 does not allow a declaration in the condition (`if (int x = f())` is C++); declare the variable before the `if`.",
    ],
    mistakes: [
      "Writing `if (x = 5)` instead of `if (x == 5)`. The assignment always yields 5 (true). gcc warns with -Wall; some people write `if (5 == x)`.",
      "Putting a semicolon after the condition: `if (x > 0); { ... }`. The `;` is an empty statement and the block always runs.",
      "Omitting braces, then adding a second indented line under the `if`. Use braces for every multi-line branch (gcc's -Wmisleading-indentation catches some cases).",
      "Writing `if (0 < x < 10)`. That compares `(0 < x)` (0 or 1) with 10; write `if (0 < x && x < 10)`.",
    ],
    related: ['kw-else', 'kw-switch', 'kw-bool'],
    lessons: ['m3-if', 'm3-logic', 'm2-pipeline'],
    aliases: ['conditional', 'branch', 'if statement', 'condition'],
  },
  {
    id: 'kw-else',
    name: 'else',
    cat: 'keyword',
    group: 'Control flow',
    syntax: 'if (c) stmt else stmt  if (c1) stmt else if (c2) stmt else stmt',
    summary: "Introduces the branch of an if statement that runs when the condition is zero.",
    explain: [
      "`else` attaches an alternative to an `if`: exactly one of the two statements runs. Chains of `else if` test conditions in order and stop at the first true one, so put the most specific tests first.",
      "An `else` always belongs to the **nearest** preceding `if` that does not already have an `else`, regardless of indentation. This is the *dangling else* rule. Braces make the intended pairing explicit.",
    ],
    examples: [
      {
        title: 'An else-if chain',
        code: `#include <stdio.h>

static char grade(int score) {
    if (score >= 90)
        return 'A';
    else if (score >= 80)
        return 'B';
    else if (score >= 70)
        return 'C';
    else
        return 'F';
}

int main(void) {
    int scores[] = {95, 85, 72, 40};
    for (int i = 0; i < 4; i++)
        printf("%d %c\\n", scores[i], grade(scores[i]));
    return 0;
}
`,
        output: "95 A\n85 B\n72 C\n40 F\n",
        note: "85 is also >= 70, but the chain stops at the first match.",
      },
      {
        title: 'Handling a read() style result',
        code: `#include <stdio.h>

static void report(long n) {
    if (n < 0)
        printf("%ld: error\\n", n);
    else if (n == 0)
        printf("%ld: end of input\\n", n);
    else
        printf("%ld: got %ld bytes\\n", n, n);
}

int main(void) {
    long results[] = {512, 0, -1};
    for (int i = 0; i < 3; i++)
        report(results[i]);
    return 0;
}
`,
        output: "512: got 512 bytes\n0: end of input\n-1: error\n",
        note: "Like read(), the function returns a negative value for an error, 0 for end of input, and a byte count otherwise; each branch handles one case.",
      },
      {
        title: 'Braces decide which if owns the else',
        code: `#include <stdio.h>

static const char *nearest(int up, int ok) {
    if (up) {
        if (ok) return "all good";
        else    return "link down";
    }
    return "(no message)";
}

static const char *outer(int up, int ok) {
    if (up) {
        if (ok) return "all good";
    } else {
        return "link down";
    }
    return "(no message)";
}

int main(void) {
    printf("up=0 ok=0: %-12s | %s\\n", nearest(0, 0), outer(0, 0));
    printf("up=1 ok=0: %-12s | %s\\n", nearest(1, 0), outer(1, 0));
    return 0;
}
`,
        output: "up=0 ok=0: (no message) | link down\nup=1 ok=0: link down    | (no message)\n",
        note: "Without braces, if (up) if (ok) ...; else ...; attaches the else to the nearest if, which is what nearest() spells out, and the message goes to the wrong case. gcc -Wall warns about that unbraced form; brace nested ifs.",
      },
    ],
    behavior: [
      "`else` cannot appear without a matching `if`; a stray `;` between them (`if (c); else`) is legal but makes the `if` body empty.",
      "Dangling else: `if (a) if (b) x(); else y();` pairs the `else` with `if (b)`. gcc -Wall warns (`-Wdangling-else`) and suggests braces.",
      "Only one branch is evaluated, so side effects in the other branch do not happen.",
    ],
    mistakes: [
      "Indenting an `else` under the outer `if` and expecting it to pair with it. Add braces around the inner `if`.",
      "Ordering an else-if chain from least to most specific (`>= 70` before `>= 90`). The broad test catches everything first; test the narrowest condition first.",
    ],
    related: ['kw-if', 'kw-switch'],
    lessons: ['m3-if'],
    aliases: ['else if', 'dangling else', 'otherwise'],
  },
  {
    id: 'kw-switch',
    name: 'switch',
    cat: 'keyword',
    group: 'Control flow',
    syntax: 'switch (integer-expression) { case CONST: ... break; default: ... }',
    summary: "Jumps to the case label whose constant matches the value of an integer expression.",
    explain: [
      "`switch` evaluates an integer expression once and jumps to the `case` label with the equal constant, or to `default` if none matches (or past the whole switch if there is no `default`). Case labels must be integer constant expressions: literals, character constants or `enum` constants.",
      "After the jump, execution simply continues downward through the following statements, crossing other labels. This **fall-through** is why each case normally ends with `break`. Intentional fall-through should be marked with a comment such as `/* fall through */` (or `[[fallthrough]];` in C23); gcc's `-Wimplicit-fallthrough` (enabled by -Wextra) warns otherwise.",
      "With dense case values, gcc compiles a switch into a **jump table**: one indexed indirect jump instead of a chain of comparisons. That makes switch a good fit for state machines and opcode dispatch.",
    ],
    examples: [
      {
        title: 'A traffic-light state machine',
        code: `#include <stdio.h>

enum light { RED, GREEN, YELLOW };
static const char *const names[] = {"RED", "GREEN", "YELLOW"};

static enum light next(enum light l) {
    switch (l) {
    case RED:    return GREEN;
    case GREEN:  return YELLOW;
    case YELLOW: return RED;
    }
    return RED;
}

int main(void) {
    enum light l = RED;
    for (int i = 0; i < 4; i++) {
        printf("%s\\n", names[l]);
        l = next(l);
    }
    return 0;
}
`,
        output: "RED\nGREEN\nYELLOW\nRED\n",
        note: "Without a default, gcc -Wall warns if an enum value is missing from the cases.",
      },
      {
        title: 'Intentional fall-through',
        code: `#include <stdio.h>

static void setup(int level) {
    switch (level) {
    case 3:
        printf("load plugins\\n");
        /* fall through */
    case 2:
        printf("load config\\n");
        /* fall through */
    case 1:
        printf("init core\\n");
        break;
    default:
        printf("nothing to do\\n");
    }
}

int main(void) {
    setup(2);
    setup(0);
    return 0;
}
`,
        output: "load config\ninit core\nnothing to do\n",
      },
      {
        title: 'A block for locals inside a case',
        code: `#include <stdio.h>

static void run(char cmd, int arg) {
    switch (cmd) {
    case 'k': {
        int kib = arg / 1024;
        printf("%d bytes = %d KiB\\n", arg, kib);
        break;
    }
    case 'p': {
        int pct = arg * 100 / 4096;
        printf("%d of 4096 = %d%%\\n", arg, pct);
        break;
    }
    default:
        printf("unknown command '%c'\\n", cmd);
    }
}

int main(void) {
    run('k', 8192);
    run('p', 1024);
    run('x', 0);
    return 0;
}
`,
        output: "8192 bytes = 8 KiB\n1024 of 4096 = 25%\nunknown command 'x'\n",
        note: "A declaration cannot directly follow a case label in C17, and a variable declared in one case is in scope in the later ones. Braces give it its own scope.",
      },
    ],
    behavior: [
      "The controlling expression undergoes integer promotion; each case constant is converted to the promoted type.",
      "Duplicate case values are a compile error. Floating-point values and strings cannot be switched on.",
      "Jumping past the initialization of a variable declared inside the switch body leaves it uninitialized; jumping into the scope of a VLA is an error.",
      "`break` leaves the switch; `continue` inside a switch applies to the enclosing loop.",
      "gcc supports case ranges (`case 1 ... 5:`) as an extension; it is not standard C.",
    ],
    mistakes: [
      "Forgetting `break`, so one case runs into the next. End each case with `break` or `return`, and comment deliberate fall-through.",
      "Trying `switch` on a string. Compare with `strcmp` in an if-else chain, or map strings to enum values first.",
      "Declaring a variable right after a case label (`case 1: int x = 0;`). A label must be followed by a statement in C17; wrap the case body in braces.",
    ],
    related: ['kw-case', 'kw-default', 'kw-break', 'kw-enum', 'kw-if'],
    lessons: ['m3-switch', 'm7-statemachine'],
    aliases: ['switch statement', 'case', 'jump table', 'fall through', 'fallthrough'],
  },
  {
    id: 'kw-case',
    name: 'case',
    cat: 'keyword',
    group: 'Control flow',
    syntax: 'case constant-expression: statement',
    summary: "Labels a point inside a switch body that is jumped to when the switch value equals the constant.",
    explain: [
      "A `case` label is a jump target, not a block. It marks a position inside a `switch` body. When the switch value equals its constant, execution starts there and continues until a `break`, `return` or the end of the switch.",
      "Several labels can share one body by stacking them: `case 'a': case 'e': ...`. The constant must be an integer constant expression known at compile time, such as `42`, `'x'`, an `enum` constant or `1 << 3`. A `const int` variable is not allowed in C.",
    ],
    examples: [
      {
        title: 'Grouping case labels',
        code: `#include <stdio.h>

static const char *kind(char c) {
    switch (c) {
    case 'a': case 'e': case 'i': case 'o': case 'u':
        return "vowel";
    case ' ':
        return "space";
    default:
        return "other";
    }
}

int main(void) {
    const char *s = "hi you";
    for (int i = 0; s[i] != '\\0'; i++)
        printf("'%c' %s\\n", s[i], kind(s[i]));
    return 0;
}
`,
        output: "'h' other\n'i' vowel\n' ' space\n'y' other\n'o' vowel\n'u' vowel\n",
      },
      {
        title: 'Dispatching on a packet type byte',
        code: `#include <stdio.h>

static void handle(const unsigned char *pkt) {
    switch (pkt[0]) {
    case 0x01: printf("HELLO from node %d\\n", pkt[1]); break;
    case 0x02: printf("DATA, %d bytes\\n", pkt[1]); break;
    case 0x03: printf("BYE\\n"); break;
    default:   printf("unknown type 0x%02x\\n", pkt[0]); break;
    }
}

int main(void) {
    const unsigned char pkts[][2] = {{0x01, 7}, {0x02, 64}, {0x7f, 0}, {0x03, 0}};
    for (int i = 0; i < 4; i++)
        handle(pkts[i]);
    return 0;
}
`,
        output: "HELLO from node 7\nDATA, 64 bytes\nunknown type 0x7f\nBYE\n",
      },
      {
        title: 'Any integer constant expression works as a label',
        code: `#include <stdio.h>

static const char *width(size_t bytes) {
    switch (bytes) {
    case sizeof(short): return "short";
    case sizeof(int):   return "int";
    case sizeof(long):  return "long";
    case sizeof(char):  return "char";
    default:            return "?";
    }
}

int main(void) {
    for (size_t b = 1; b <= 8; b *= 2)
        printf("%zu bytes: %s\\n", b, width(b));
    return 0;
}
`,
        output: "1 bytes: char\n2 bytes: short\n4 bytes: int\n8 bytes: long\n",
        note: "sizeof yields a constant, so it can label a case. On gcc on x86-64 Linux the sizes are 2, 4 and 8; on a platform where two were equal this would be a duplicate-case compile error.",
      },
    ],
    behavior: [
      "`case` may only appear inside a `switch` body (possibly nested inside blocks or loops in that body).",
      "Each case value must be unique within its switch; duplicates are a compile error.",
      "In C17 a label must be followed by a statement; `case 1: }` or `case 1: int x;` is an error (C23 relaxes this).",
      "The constant is converted to the promoted type of the switch expression.",
    ],
    mistakes: [
      "Using a variable or `const int` as a case value. Use an `enum` constant or a `#define`.",
      "Thinking each case is its own scope. Variables declared after one label are visible in later ones; wrap a case body in `{ }` when it declares variables.",
    ],
    related: ['kw-switch', 'kw-default', 'kw-break', 'kw-enum'],
    lessons: ['m3-switch'],
    aliases: ['case label', 'switch case'],
  },
  {
    id: 'kw-default',
    name: 'default',
    cat: 'keyword',
    group: 'Control flow',
    syntax: 'default: statement',
    summary: "Labels the place a switch jumps to when no case constant matches; in C11 it also names the fallback branch of _Generic.",
    explain: [
      "Inside a `switch`, `default:` catches every value that has no matching `case`. A switch may have at most one `default`, and it can appear anywhere among the labels; position does not affect matching, only fall-through.",
      "If there is no `default` and nothing matches, the whole switch body is skipped. Adding `default` for unexpected values (for example to report an error) makes bugs visible.",
      "In a `_Generic` selection, `default:` names the expression chosen when the controlling type matches none of the listed types.",
    ],
    examples: [
      {
        title: 'Handling unknown values',
        code: `#include <stdio.h>

static const char *http_text(int code) {
    switch (code) {
    case 200: return "OK";
    case 404: return "Not Found";
    default:  return "Unknown";
    }
}

int main(void) {
    int codes[] = {200, 404, 418};
    for (int i = 0; i < 3; i++)
        printf("%d %s\\n", codes[i], http_text(codes[i]));
    return 0;
}
`,
        output: "200 OK\n404 Not Found\n418 Unknown\n",
      },
      {
        title: 'The default branch of _Generic',
        code: `#include <stdio.h>

#define FMT(x) _Generic((x), int: "%d\\n", double: "%.2f\\n", default: "(unsupported)\\n")

int main(void) {
    int port = 443;
    double load = 0.75;
    long big = 5;
    printf(FMT(port), port);
    printf(FMT(load), load);
    printf("%s", FMT(big));
    return 0;
}
`,
        output: "443\n0.75\n(unsupported)\n",
        note: "When no listed type matches, _Generic picks the default association, just as switch falls back to default.",
      },
      {
        title: 'default does not have to be last',
        code: `#include <stdio.h>

static void level(int v) {
    switch (v) {
    default:
        printf("%d: invalid, using 1\\n", v);
        break;
    case 1:
        printf("%d: low\\n", v);
        break;
    case 2:
        printf("%d: high\\n", v);
        break;
    }
}

int main(void) {
    level(2);
    level(9);
    level(1);
    return 0;
}
`,
        output: "2: high\n9: invalid, using 1\n1: low\n",
        note: "The position of default does not matter for matching; it is only taken when no case matches. Its break matters, though: without it, control would fall into case 1.",
      },
    ],
    behavior: [
      "At most one `default` per switch; two is a compile error.",
      "`default` does not have to be last, but statements before the next label fall through as usual.",
      "When switching on an enum, gcc's `-Wswitch` (in -Wall) warns about missing enum values only when there is no `default`; `-Wswitch-enum` warns even with one.",
    ],
    mistakes: [
      "Putting `default` in the middle without a `break`, so it falls into the next case. End it with `break` like any other case.",
      "Adding a silent `default: break;` that hides new enum values. Either list every enum case without `default` (so -Wswitch warns) or make `default` report an error.",
    ],
    related: ['kw-switch', 'kw-case', 'kw-generic'],
    lessons: ['m3-switch'],
    aliases: ['default case', 'default label'],
  },
  {
    id: 'kw-for',
    name: 'for',
    cat: 'keyword',
    group: 'Control flow',
    syntax: 'for (init; condition; step) statement',
    summary: "A loop with an initialization, a condition tested before each iteration, and a step executed after each iteration.",
    explain: [
      "`for (init; cond; step) body` runs `init` once, then repeats: test `cond`; if it is zero, stop; otherwise run `body`, then run `step`. It is equivalent to a `while` loop with the step at the end, except that `continue` still runs the step.",
      "Since C99, `init` may be a declaration (`for (int i = 0; ...)`). The variable's scope is the loop only, so it cannot be used after the loop. All three parts are optional; `for (;;)` loops forever until a `break` or `return`.",
      "The comma operator lets you update several variables in the step, as in the string-reversal example below.",
    ],
    examples: [
      {
        title: 'Counting loop',
        code: `#include <stdio.h>

int main(void) {
    for (int i = 1; i <= 5; i++)
        printf("%d squared is %d\\n", i, i * i);
    return 0;
}
`,
        output: "1 squared is 1\n2 squared is 4\n3 squared is 9\n4 squared is 16\n5 squared is 25\n",
      },
      {
        title: 'Two indexes moving toward each other',
        code: `#include <stdio.h>

int main(void) {
    char s[] = "hello";
    for (size_t i = 0, j = sizeof s - 2; i < j; i++, j--) {
        char t = s[i];
        s[i] = s[j];
        s[j] = t;
    }
    printf("%s\\n", s);
    return 0;
}
`,
        output: "olleh\n",
        note: "sizeof s is 6 (five letters plus the null terminator), so the last letter is at index 4.",
      },
      {
        title: 'for (;;) with an exit in the middle',
        code: `#include <stdio.h>

int main(void) {
    int delay_ms = 100;
    for (int attempt = 1;; attempt++) {
        int ok = attempt == 4;
        printf("attempt %d: %s\\n", attempt, ok ? "connected" : "failed");
        if (ok)
            break;
        printf("  waiting %d ms\\n", delay_ms);
        delay_ms *= 2;
    }
    return 0;
}
`,
        output: "attempt 1: failed\n  waiting 100 ms\nattempt 2: failed\n  waiting 200 ms\nattempt 3: failed\n  waiting 400 ms\nattempt 4: connected\n",
        note: "All three parts of a for are optional; an empty condition means \"forever\". The loop ends only through the break, here after a retry delay that doubles each time.",
      },
    ],
    behavior: [
      "An omitted condition is treated as true (nonzero).",
      "A loop variable declared in `init` has block scope covering the condition, step and body only.",
      "An infinite loop without side effects (no I/O, volatile or atomic access) whose condition is not a constant expression may be assumed to terminate by the optimizer (C11 6.8.5p6).",
      "Modifying the loop counter inside the body is legal but makes the iteration count hard to follow.",
    ],
    mistakes: [
      "Off-by-one with `<=`: `for (i = 0; i <= n; i++)` over an array of `n` elements reads one past the end. Use `i < n`.",
      "A stray semicolon: `for (i = 0; i < n; i++);` runs an empty body n times, then the block once. Remove the `;`.",
      "Counting down with an unsigned index: `for (size_t i = n - 1; i >= 0; i--)` never ends. Use `for (size_t i = n; i-- > 0; )`.",
    ],
    related: ['kw-while', 'kw-do', 'kw-break', 'kw-continue'],
    lessons: ['m3-for', 'm3-nested'],
    aliases: ['for loop', 'loop', 'iteration', 'infinite loop'],
  },
  {
    id: 'kw-while',
    name: 'while',
    cat: 'keyword',
    group: 'Control flow',
    syntax: 'while (condition) statement  do statement while (condition);',
    summary: "Repeats a statement as long as a condition, tested before each iteration, is nonzero.",
    explain: [
      "`while (cond) body` tests `cond` first. If it is nonzero, it runs `body` and tests again. If the condition is false at the start, the body never runs.",
      "Use `while` when the number of iterations is not known in advance: reading input until EOF, walking a linked list until NULL, or iterating until a value converges. The keyword also closes a `do ... while` loop.",
    ],
    examples: [
      {
        title: 'Collatz steps',
        code: `#include <stdio.h>

int main(void) {
    unsigned n = 27;
    int steps = 0;
    while (n != 1) {
        n = (n % 2) ? 3 * n + 1 : n / 2;
        steps++;
    }
    printf("27 reaches 1 after %d steps\\n", steps);
    return 0;
}
`,
        output: "27 reaches 1 after 111 steps\n",
      },
      {
        title: 'Reading until end of input',
        code: `#include <stdio.h>

int main(void) {
    int c;
    int lines = 0;
    while ((c = getchar()) != EOF)
        if (c == '\\n')
            lines++;
    printf("%d lines\\n", lines);
    return 0;
}
`,
        stdin: "one\ntwo\nthree\n",
        output: "3 lines\n",
        note: "c is an int so that EOF (-1) can be told apart from every byte value.",
      },
      {
        title: 'Walking the set bits of a mask',
        code: `#include <stdio.h>

int main(void) {
    unsigned mask = 0x2c;   /* ports 2, 3 and 5 are up */
    while (mask != 0) {
        unsigned low = mask & -mask;
        int port = 0;
        while ((low >>= 1) != 0)
            port++;
        printf("port %d is up\\n", port);
        mask &= mask - 1;
    }
    return 0;
}
`,
        output: "port 2 is up\nport 3 is up\nport 5 is up\n",
        note: "mask & (mask - 1) clears the lowest set bit, so the loop runs once per set bit and stops when the mask reaches zero.",
      },
    ],
    behavior: [
      "The condition is evaluated before every iteration, including the first.",
      "`while (1)` is the usual infinite loop; leave it with `break` or `return`.",
      "`continue` jumps straight to the condition test.",
      "A side-effect-free loop with a non-constant condition may be assumed by the optimizer to terminate.",
    ],
    mistakes: [
      "Forgetting to update the loop variable, so the loop never ends. Make sure every path through the body moves toward the exit condition.",
      "Writing `while (x != 0);` with a semicolon. The empty statement loops forever if x is nonzero; remove the `;`.",
      "Storing `getchar()` in a `char` and testing for EOF. Use an `int`.",
    ],
    related: ['kw-do', 'kw-for', 'kw-break', 'kw-continue'],
    lessons: ['m3-while'],
    aliases: ['while loop', 'loop', 'pre-test loop'],
  },
  {
    id: 'kw-do',
    name: 'do',
    cat: 'keyword',
    group: 'Control flow',
    syntax: 'do statement while (condition);',
    summary: "A loop that runs its body first and tests the condition afterwards, so the body always runs at least once.",
    explain: [
      "`do body while (cond);` executes `body`, then evaluates `cond`; if it is nonzero, it repeats. Note the semicolon after the closing parenthesis.",
      "It fits tasks that must happen once before you can test anything: counting digits (0 still has one digit), prompting for input until it is valid, or retrying an operation.",
      "Macros often use `do { ... } while (0)` so that a multi-statement macro behaves like a single statement and works correctly after an `if` without braces.",
    ],
    examples: [
      {
        title: 'Counting digits',
        code: `#include <stdio.h>

static int digits(unsigned n) {
    int d = 0;
    do {
        d++;
        n /= 10;
    } while (n != 0);
    return d;
}

int main(void) {
    printf("%d %d %d\\n", digits(0), digits(7), digits(12345));
    return 0;
}
`,
        output: "1 1 5\n",
        note: "A while loop would return 0 digits for 0; do-while runs the body once first.",
      },
      {
        title: 'Prompt until the input is valid',
        code: `#include <stdio.h>

int main(void) {
    int choice = 0;
    int got;
    do {
        printf("choose 1-3: ");
        got = scanf("%d", &choice);
        printf("%d\\n", choice);
    } while (got == 1 && (choice < 1 || choice > 3));
    printf("selected %d\\n", choice);
    return 0;
}
`,
        output: "choose 1-3: 7\nchoose 1-3: 0\nchoose 1-3: 2\nselected 2\n",
        stdin: "7\n0\n2\n",
        note: "The prompt must be shown at least once, so do-while fits. The loop also stops if scanf fails, so bad input cannot make it spin forever.",
      },
      {
        title: 'do { } while (0) in a macro',
        code: `#include <stdio.h>

#define LOG_AND_COUNT(msg, n) do { printf("%s\\n", msg); (n)++; } while (0)

int main(void) {
    int errors = 0;
    for (int code = 0; code < 3; code++)
        if (code != 1)
            LOG_AND_COUNT("bad code", errors);
        else
            printf("code ok\\n");
    printf("errors = %d\\n", errors);
    return 0;
}
`,
        output: "bad code\ncode ok\nbad code\nerrors = 2\n",
        note: "Wrapping a multi-statement macro in do { } while (0) makes it a single statement that needs a semicolon, so it works as the body of an unbraced if/else.",
      },
    ],
    behavior: [
      "The body runs at least once even if the condition is initially false.",
      "`continue` in a do-while jumps to the condition test, not to the top of the body.",
      "The terminating `;` is required; omitting it is a syntax error.",
    ],
    mistakes: [
      "Using do-while when the body must not run for empty input (for example an empty list). Use `while` instead.",
      "Writing a multi-statement macro without `do { } while (0)`. Then `if (x) MACRO(); else ...` breaks; wrap the macro body.",
    ],
    related: ['kw-while', 'kw-for', 'kw-continue'],
    lessons: ['m3-while', 'm4-preproc'],
    aliases: ['do while', 'do-while loop', 'post-test loop', 'do { } while (0)'],
  },
  {
    id: 'kw-break',
    name: 'break',
    cat: 'keyword',
    group: 'Control flow',
    syntax: 'break;',
    summary: "Immediately leaves the innermost enclosing loop or switch.",
    explain: [
      "`break;` transfers control to the statement just after the innermost `for`, `while`, `do` or `switch` that contains it. In a switch it ends the current case; in a loop it stops the loop early, for example when a search has found its target.",
      "It only leaves **one** level. To leave nested loops at once, use a flag variable, move the loops into a function and `return`, or use `goto` to a label after the loops.",
    ],
    examples: [
      {
        title: 'Stop a search early',
        code: `#include <stdio.h>

int main(void) {
    int data[] = {4, 8, 15, 16, 23, 42};
    int n = sizeof data / sizeof data[0];
    int found = -1;
    for (int i = 0; i < n; i++) {
        if (data[i] == 16) {
            found = i;
            break;
        }
    }
    printf("16 found at index %d\\n", found);
    return 0;
}
`,
        output: "16 found at index 3\n",
      },
      {
        title: 'Only the inner loop ends',
        code: `#include <stdio.h>

int main(void) {
    for (int i = 0; i < 3; i++) {
        for (int j = 0; j < 3; j++) {
            if (j == 1)
                break;
            printf("i=%d j=%d\\n", i, j);
        }
    }
    return 0;
}
`,
        output: "i=0 j=0\ni=1 j=0\ni=2 j=0\n",
      },
      {
        title: 'break inside a switch inside a loop',
        code: `#include <stdio.h>

int main(void) {
    const char *cmds = "aqb";
    int running = 1;
    for (int i = 0; cmds[i] != '\\0' && running; i++) {
        switch (cmds[i]) {
        case 'q':
            printf("quit requested\\n");
            running = 0;
            break;
        default:
            printf("command %c\\n", cmds[i]);
            break;
        }
    }
    printf("loop finished\\n");
    return 0;
}
`,
        output: "command a\nquit requested\nloop finished\n",
        note: "The break in case 'q' only leaves the switch, so the loop goes on. A flag (or a return) is needed to stop the loop itself.",
      },
    ],
    behavior: [
      "`break` outside a loop or switch is a compile error.",
      "Inside a switch that is inside a loop, `break` leaves the switch, not the loop.",
      "It compiles to a single unconditional jump (`jmp`) to the end of the loop or switch.",
    ],
    mistakes: [
      "Expecting `break` inside a switch to end the surrounding loop. Use a flag, `return`, or `goto`.",
      "Expecting `break` to leave an `if` block. `if` is not a loop; `break` leaves the enclosing loop instead.",
    ],
    related: ['kw-continue', 'kw-switch', 'kw-for', 'kw-while', 'kw-goto'],
    lessons: ['m3-break', 'm3-switch'],
    aliases: ['exit loop', 'break statement'],
  },
  {
    id: 'kw-continue',
    name: 'continue',
    cat: 'keyword',
    group: 'Control flow',
    syntax: 'continue;',
    summary: "Skips the rest of the current loop iteration and goes on with the next one.",
    explain: [
      "`continue;` jumps to the end of the loop body of the innermost `for`, `while` or `do`. In a `for` loop the step expression then runs; in `while` and `do` the condition is tested next.",
      "It is useful for filtering: handle the cases you want to skip at the top of the body and keep the main work unindented.",
    ],
    examples: [
      {
        title: 'Skip odd numbers',
        code: `#include <stdio.h>

int main(void) {
    int sum = 0;
    for (int i = 1; i <= 10; i++) {
        if (i % 2 != 0)
            continue;
        sum += i;
    }
    printf("sum of evens 1..10 = %d\\n", sum);
    return 0;
}
`,
        output: "sum of evens 1..10 = 30\n",
      },
      {
        title: 'continue in a while loop',
        code: `#include <stdio.h>

int main(void) {
    const char *s = "a b  c";
    int i = -1;
    int letters = 0;
    while (s[++i] != '\\0') {
        if (s[i] == ' ')
            continue;
        letters++;
    }
    printf("%d letters\\n", letters);
    return 0;
}
`,
        output: "3 letters\n",
        note: "The index is advanced in the condition, so continue cannot skip the update.",
      },
      {
        title: 'Skipping comments and blank lines',
        code: `#include <stdio.h>

int main(void) {
    char line[64];
    int n = 0;
    while (fgets(line, sizeof line, stdin) != NULL) {
        if (line[0] == '#' || line[0] == '\\n')
            continue;
        printf("setting %d: %s", ++n, line);
    }
    return 0;
}
`,
        output: "setting 1: port=8080\nsetting 2: host=lo\n",
        stdin: "# server config\nport=8080\n\nhost=lo\n# end\n",
        note: "continue jumps straight to the next fgets call, so only real settings reach the printf.",
      },
    ],
    behavior: [
      "`continue` outside a loop is a compile error. It is allowed inside a switch only if the switch is inside a loop, and then it applies to the loop.",
      "In `for`, the step expression still runs after `continue`.",
      "In `while`, any update placed at the bottom of the body is skipped by `continue`.",
    ],
    mistakes: [
      "In a `while` loop, putting `i++` at the end of the body and then using `continue`. The update is skipped and the loop never ends; update before the `continue` or use a `for` loop.",
      "Using `continue` to mean break out of a switch. Use `break` for that.",
    ],
    related: ['kw-break', 'kw-for', 'kw-while', 'kw-do'],
    lessons: ['m3-break'],
    aliases: ['skip iteration', 'next iteration'],
  },
  {
    id: 'kw-goto',
    name: 'goto',
    cat: 'keyword',
    group: 'Control flow',
    syntax: 'goto label;  ...  label: statement',
    summary: "Jumps unconditionally to a labeled statement in the same function.",
    explain: [
      "`goto label;` transfers control to the statement marked `label:` anywhere in the same function. Labels have function scope and their own name space, so a label can share a name with a variable.",
      "Unrestricted jumping makes code hard to follow, so most code avoids `goto`. The accepted, idiomatic use is **error cleanup**: when a function acquires several resources in order and any step can fail, each failure jumps forward to a label that releases what was acquired so far, in reverse order. The Linux kernel uses this pattern everywhere.",
      "`goto` is also a clean way to leave deeply nested loops at once, which `break` cannot do.",
    ],
    examples: [
      {
        title: 'Error cleanup pattern',
        code: `#include <stdio.h>
#include <stdlib.h>

static int process(size_t n) {
    int rc = -1;
    int *a, *b;

    a = malloc(n * sizeof *a);
    if (a == NULL)
        goto fail;
    b = malloc(n * sizeof *b);
    if (b == NULL)
        goto free_a;

    for (size_t i = 0; i < n; i++) {
        a[i] = (int)i;
        b[i] = a[i] * 2;
    }
    printf("b[%zu] = %d\\n", n - 1, b[n - 1]);
    rc = 0;

    free(b);
free_a:
    free(a);
fail:
    return rc;
}

int main(void) {
    printf("rc = %d\\n", process(4));
    return 0;
}
`,
        output: "b[3] = 6\nrc = 0\n",
        note: "Each failure point jumps to the label that frees exactly what was allocated before it.",
      },
      {
        title: 'Leaving nested loops',
        code: `#include <stdio.h>

int main(void) {
    int grid[3][3] = {{1, 2, 3}, {4, 5, 6}, {7, 8, 9}};
    for (int r = 0; r < 3; r++) {
        for (int c = 0; c < 3; c++) {
            if (grid[r][c] == 6) {
                printf("found 6 at row %d, col %d\\n", r, c);
                goto done;
            }
        }
    }
    printf("not found\\n");
done:
    return 0;
}
`,
        output: "found 6 at row 1, col 2\n",
      },
      {
        title: 'Retrying with a backward jump',
        code: `#include <stdio.h>

static int try_send(int attempt) {
    return attempt >= 3 ? 0 : -1;
}

int main(void) {
    int attempt = 0;
retry:
    attempt++;
    if (try_send(attempt) != 0) {
        printf("send failed on attempt %d\\n", attempt);
        if (attempt < 5)
            goto retry;
        return 1;
    }
    printf("sent on attempt %d\\n", attempt);
    return 0;
}
`,
        output: "send failed on attempt 1\nsend failed on attempt 2\nsent on attempt 3\n",
        note: "A backward goto works as a loop, but a for or do-while usually says the same thing more clearly. Keep goto for forward jumps to cleanup code.",
      },
    ],
    behavior: [
      "The target label must be in the same function; jumping between functions needs `setjmp`/`longjmp`.",
      "Jumping into the scope of a variable-length array (VLA) from outside it is a constraint violation.",
      "Jumping past the initializer of an ordinary variable is allowed, but the variable is then uninitialized; reading it gives an indeterminate value.",
      "A label must be followed by a statement in C17 (`label: ;` if there is nothing else; C23 relaxes this).",
      "gcc also supports computed goto (`goto *ptr;` with `&&label`) as an extension used in fast interpreters.",
    ],
    mistakes: [
      "Using `goto` to jump backwards to build loops. Use `for`, `while` or `do` so the structure is visible.",
      "Freeing resources in the wrong order or freeing ones that were never acquired. Order the labels in reverse acquisition order, or initialize pointers to NULL and free them all at one label (`free(NULL)` is safe).",
      "Jumping over a variable's initialization and then using it. Declare variables used after the label before the first `goto`.",
    ],
    related: ['kw-break', 'kw-return', 'kw-continue'],
    lessons: ['m3-goto', 'm7-api'],
    aliases: ['jump', 'label', 'error cleanup', 'goto fail', 'unwind'],
  },
  {
    id: 'kw-return',
    name: 'return',
    cat: 'keyword',
    group: 'Control flow',
    syntax: 'return;  return expression;',
    summary: "Ends the current function and, for non-void functions, gives the caller a value.",
    explain: [
      "`return expr;` evaluates `expr`, converts it to the function's return type, and transfers control back to the caller. `return;` (no value) is used in `void` functions. A function can have many `return` statements; early returns keep code flat.",
      "On x86-64 Linux, integer and pointer results are returned in the `rax` register and floating results in `xmm0`; small structs use `rax`/`rdx`, larger ones are written to memory supplied by the caller. The `ret` instruction pops the return address that `call` pushed.",
      "Returning from `main` ends the program: `return n;` from `main` is equivalent to `exit(n)`, and the shell sees `n & 255` as the exit status. Reaching the closing `}` of `main` returns 0 automatically (only `main` has this rule).",
    ],
    examples: [
      {
        title: 'Early return from a search',
        code: `#include <stdio.h>

static int find(const int *a, int n, int key) {
    for (int i = 0; i < n; i++)
        if (a[i] == key)
            return i;
    return -1;
}

int main(void) {
    int a[] = {5, 3, 9};
    printf("%d %d\\n", find(a, 3, 9), find(a, 3, 7));
    return 0;
}
`,
        output: "2 -1\n",
      },
      {
        title: 'A status code plus an out-parameter',
        code: `#include <stdio.h>

static int parse_mtu(const char *s, int *out) {
    int v = 0;
    if (*s == '\\0')
        return -1;
    for (; *s != '\\0'; s++) {
        if (*s < '0' || *s > '9')
            return -1;
        v = v * 10 + (*s - '0');
        if (v > 9000)
            return -1;
    }
    *out = v;
    return 0;
}

int main(void) {
    int mtu = 1500;
    int rc = parse_mtu("9000", &mtu);
    printf("rc %d, mtu %d\\n", rc, mtu);
    rc = parse_mtu("15x0", &mtu);
    printf("rc %d, mtu %d\\n", rc, mtu);
    return 0;
}
`,
        output: "rc 0, mtu 9000\nrc -1, mtu 9000\n",
        note: "The return value only says whether it worked; the result goes through the pointer, and only on success.",
      },
      {
        title: 'Returning a struct by value',
        code: `#include <stdio.h>

struct range { int lo, hi; };

static struct range min_max(const int *a, int n) {
    struct range r = { a[0], a[0] };
    for (int i = 1; i < n; i++) {
        if (a[i] < r.lo) r.lo = a[i];
        if (a[i] > r.hi) r.hi = a[i];
    }
    return r;
}

int main(void) {
    int rtt_ms[] = {12, 7, 31, 9};
    struct range r = min_max(rtt_ms, 4);
    printf("rtt min %d ms, max %d ms\\n", r.lo, r.hi);
    return 0;
}
`,
        output: "rtt min 7 ms, max 31 ms\n",
        note: "A function can return only one value, but that value can be a struct, which is copied to the caller. This is also the safe alternative to returning a pointer to a local.",
      },
    ],
    behavior: [
      "Falling off the end of a non-void function (other than main) is fine only if the caller does not use the value; using it is undefined behavior. gcc warns with -Wreturn-type (in -Wall).",
      "`return expr;` in a `void` function, or `return;` in a non-void function, is a constraint violation (gcc errors or warns).",
      "Returning the address of a local (automatic) variable gives a dangling pointer; gcc warns and at -O2 may return NULL instead.",
      "Structs are returned by value (copied); arrays cannot be returned, but a struct containing an array can.",
    ],
    mistakes: [
      "Returning a pointer to a local array, as in `char buf[16]; ... return buf;`. Have the caller pass the buffer, allocate with `malloc`, or return a struct.",
      "Forgetting a `return` on one path of a non-void function. Compile with -Wall and fix every -Wreturn-type warning.",
      "Expecting `return 300;` from main to show as 300 in the shell. Exit statuses are 0-255; use small codes (0 success, 1 failure).",
    ],
    related: ['kw-void', 'kw-goto', 'kw-noreturn'],
    lessons: ['m3-functions', 'm3-callstack', 'm5-frames', 'm4-abi'],
    aliases: ['return value', 'exit status', 'return statement'],
  },

  // ───────────────────────── Declarations ─────────────────────────
  {
    id: 'kw-struct',
    name: 'struct',
    cat: 'keyword',
    group: 'Declarations',
    syntax: 'struct tag { type member; ... };  struct tag var = { .member = value };',
    summary: "Defines a structure type: a group of named members stored together in one object, in declaration order.",
    explain: [
      "A `struct` bundles related values of different types into one object, such as a point with `x` and `y` or a packet header with fields. Members are accessed with `.` on a struct and `->` through a pointer (`p->x` means `(*p).x`).",
      "Members are laid out in memory in the order they are declared. To keep each member at its required alignment, the compiler inserts **padding** bytes between members and at the end. So `sizeof(struct)` is often larger than the sum of its members, and reordering members from largest to smallest can shrink it.",
      "Structs can be initialized with designated initializers (`{ .x = 1, .y = 2 }`, unlisted members become zero), assigned with `=`, passed to and returned from functions; all of these copy the whole object. They cannot be compared with `==`.",
      "The tag lives in its own name space, so the type is written `struct point`. Many codebases add a `typedef` to write just `point`.",
    ],
    examples: [
      {
        title: 'Members, copies and pointers',
        code: `#include <stdio.h>

struct point {
    int x;
    int y;
};

int main(void) {
    struct point p = { .x = 3, .y = 4 };
    struct point q = p;
    q.x = 10;
    printf("p = (%d, %d), q = (%d, %d)\\n", p.x, p.y, q.x, q.y);
    struct point *pp = &p;
    pp->y = 7;
    printf("p.y = %d\\n", p.y);
    return 0;
}
`,
        output: "p = (3, 4), q = (10, 4)\np.y = 7\n",
        note: "q = p copies both members; changing q does not affect p.",
      },
      {
        title: 'Padding and offsets',
        code: `#include <stddef.h>
#include <stdio.h>

struct rec {
    char tag;
    int value;
    char flag;
};

int main(void) {
    printf("size %zu\\n", sizeof(struct rec));
    printf("offsets %zu %zu %zu\\n", offsetof(struct rec, tag),
           offsetof(struct rec, value), offsetof(struct rec, flag));
    return 0;
}
`,
        output: "size 12\noffsets 0 4 8\n",
        note: "3 padding bytes follow tag so value is 4-aligned, and 3 more follow flag so arrays of rec stay aligned.",
      },
      {
        title: 'Flexible array member for a variable-length packet',
        code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct packet {
    unsigned short type;
    unsigned short len;
    unsigned char data[];
};

int main(void) {
    const char *payload = "ping";
    size_t len = strlen(payload);
    struct packet *p = malloc(sizeof *p + len);
    if (p == NULL)
        return 1;
    p->type = 1;
    p->len = (unsigned short)len;
    memcpy(p->data, payload, len);
    printf("header %zu bytes, total %zu bytes\\n", sizeof *p, sizeof *p + p->len);
    printf("type %d: %.*s\\n", p->type, (int)p->len, (const char *)p->data);
    free(p);
    return 0;
}
`,
        output: "header 4 bytes, total 8 bytes\ntype 1: ping\n",
        note: "The last member data[] has no size; one malloc reserves the header plus exactly len payload bytes. sizeof the struct counts only the fixed part. Sizes are for gcc on x86-64 Linux.",
      },
    ],
    behavior: [
      "x86-64 System V ABI: each member is aligned to its own alignment; the struct's alignment is the largest member alignment; its size is a multiple of that alignment.",
      "Padding bytes have unspecified values, so comparing structs with `memcmp` is unreliable unless they were zeroed first.",
      "A struct may end with a flexible array member `type data[];` (C99) whose size is not counted in `sizeof`.",
      "A struct cannot contain itself, but it can contain a pointer to its own type (linked lists).",
      "`__attribute__((packed))` (gcc extension) removes padding; unaligned member access is then slower or, on some CPUs, faults.",
    ],
    mistakes: [
      "Comparing structs with `==`. Compare member by member, or write an `equal` function.",
      "Using `memcpy` or `fwrite` of a struct as a wire or file format. Padding, alignment and byte order differ between platforms; serialize each field explicitly.",
      "Forgetting the semicolon after the closing brace of a struct definition. The compiler then reports a confusing error on the next line.",
      "Using `.` on a pointer (`p.x`). Use `p->x`.",
    ],
    related: ['kw-union', 'kw-typedef', 'kw-enum', 'kw-sizeof', 'kw-alignas'],
    lessons: ['m3-struct', 'm5-align', 'm5-strstruct', 'm7-structs'],
    aliases: ['structure', 'record', 'member', 'padding', 'designated initializer', '->'],
  },
  {
    id: 'kw-union',
    name: 'union',
    cat: 'keyword',
    group: 'Declarations',
    syntax: 'union tag { type1 a; type2 b; };',
    summary: "Defines a type whose members all share the same memory, so it holds one of them at a time.",
    explain: [
      "In a `union` every member starts at offset 0. The size is that of the largest member (rounded up for alignment). Writing one member overwrites the bytes of the others.",
      "Unions save memory when an object holds one of several kinds of value at a time. The common safe pattern is a **tagged union**: a struct with an `enum` tag saying which member is valid, plus the union itself.",
      "C also allows reading a different member than the one last written. The bytes are then reinterpreted as the new type (**type punning**). This is defined in C (unlike C++) and is a common way to inspect the bytes of a value.",
    ],
    examples: [
      {
        title: 'Shared bytes',
        code: `#include <stdio.h>

union value {
    unsigned int u;
    unsigned char bytes[4];
};

int main(void) {
    union value v;
    v.u = 0x01020304;
    printf("sizeof = %zu\\n", sizeof v);
    printf("%02x %02x %02x %02x\\n", v.bytes[0], v.bytes[1], v.bytes[2], v.bytes[3]);
    return 0;
}
`,
        output: "sizeof = 4\n04 03 02 01\n",
        note: "x86-64 is little-endian, so the lowest byte of the integer is stored first.",
      },
      {
        title: 'Tagged union',
        code: `#include <stdio.h>

enum kind { K_INT, K_DOUBLE };

struct number {
    enum kind kind;
    union {
        int i;
        double d;
    } u;
};

static void show(struct number n) {
    switch (n.kind) {
    case K_INT:    printf("int %d\\n", n.u.i); break;
    case K_DOUBLE: printf("double %.2f\\n", n.u.d); break;
    }
}

int main(void) {
    struct number a = { K_INT, { .i = 42 } };
    struct number b = { K_DOUBLE, { .d = 2.5 } };
    show(a);
    show(b);
    return 0;
}
`,
        output: "int 42\ndouble 2.50\n",
      },
      {
        title: 'Inspecting a float\'s bit pattern',
        code: `#include <stdint.h>
#include <stdio.h>

union fbits {
    float f;
    uint32_t u;
};

int main(void) {
    float vals[] = {1.0f, -2.0f, 0.5f};
    for (int i = 0; i < 3; i++) {
        union fbits b = { .f = vals[i] };
        printf("%5.1f = 0x%08x  sign %u, exponent %u\\n", b.f, (unsigned)b.u,
               (unsigned)(b.u >> 31), (unsigned)(b.u >> 23 & 0xff));
    }
    return 0;
}
`,
        output: "  1.0 = 0x3f800000  sign 0, exponent 127\n -2.0 = 0xc0000000  sign 1, exponent 128\n  0.5 = 0x3f000000  sign 0, exponent 126\n",
        note: "Reading a different union member than the one last written is allowed in C (not in C++) and reinterprets the bytes. 1.0f is sign 0, exponent 127, mantissa 0 in IEEE 754.",
      },
    ],
    behavior: [
      "All members have offset 0; `sizeof` is at least the largest member and is a multiple of the strictest member alignment.",
      "An initializer without designator initializes the first member; use `{ .d = 2.5 }` for another member.",
      "Reading a member other than the last one written reinterprets the bytes; if the bytes are not a valid value of that type (a trap representation) the behavior is undefined. Bytes beyond the written member are unspecified.",
      "C11 allows anonymous unions inside structs, so members can be accessed directly (`n.i` instead of `n.u.i`).",
    ],
    mistakes: [
      "Forgetting which member is valid. Store a tag next to the union and check it before every read.",
      "Using a union to convert between integer and float values (`u.f = 3.7; u.i` is not 3). That reinterprets bits; use a cast for value conversion.",
      "Assuming byte order when punning through a byte array. The result depends on endianness; use shifts and masks for portable byte extraction.",
    ],
    related: ['kw-struct', 'kw-enum', 'kw-typedef', 'kw-sizeof'],
    lessons: ['m3-union', 'm1-endian', 'm5-objrep'],
    aliases: ['tagged union', 'variant', 'type punning', 'shared memory layout'],
  },
  {
    id: 'kw-enum',
    name: 'enum',
    cat: 'keyword',
    group: 'Declarations',
    syntax: 'enum tag { NAME1, NAME2 = value, NAME3 };',
    summary: "Defines a set of named integer constants and an enumerated type to hold them.",
    explain: [
      "An enumeration gives names to integer values. The first constant is 0 unless given a value, and each following constant is one more than the previous one. `enum color { RED, GREEN = 5, BLUE };` makes RED 0, GREEN 5 and BLUE 6.",
      "Enumeration constants have type `int` and are true **integer constant expressions**, so they can be used as `case` labels and array sizes, unlike `const int` variables. This makes `enum { BUF_SIZE = 256 };` a useful alternative to `#define`.",
      "An `enum` variable is just an integer (on gcc x86-64, usually 4 bytes). C does not check that it holds one of the listed values. Debuggers show the names, and `-Wswitch` warns when a switch misses a value, so enums make state machines and error codes much easier to read.",
    ],
    examples: [
      {
        title: 'Values of enumeration constants',
        code: `#include <stdio.h>

enum color { RED, GREEN = 5, BLUE };
enum { BUF_SIZE = 16 };

int main(void) {
    char buf[BUF_SIZE];
    printf("%d %d %d\\n", RED, GREEN, BLUE);
    printf("buf holds %zu bytes\\n", sizeof buf);
    return 0;
}
`,
        output: "0 5 6\nbuf holds 16 bytes\n",
      },
      {
        title: 'A tiny state machine',
        code: `#include <stdio.h>

enum state { IDLE, RUNNING, DONE };
static const char *const names[] = { "IDLE", "RUNNING", "DONE" };

int main(void) {
    enum state s = IDLE;
    while (s != DONE) {
        printf("%s\\n", names[s]);
        s = (s == IDLE) ? RUNNING : DONE;
    }
    printf("%s\\n", names[s]);
    return 0;
}
`,
        output: "IDLE\nRUNNING\nDONE\n",
      },
      {
        title: 'Bit-flag constants combined with |',
        code: `#include <stdio.h>

enum perm { PERM_READ = 1 << 0, PERM_WRITE = 1 << 1, PERM_EXEC = 1 << 2 };

static void show(unsigned p) {
    printf("%u: %c%c%c\\n", p,
           (p & PERM_READ) ? 'r' : '-',
           (p & PERM_WRITE) ? 'w' : '-',
           (p & PERM_EXEC) ? 'x' : '-');
}

int main(void) {
    show(PERM_READ | PERM_EXEC);
    show(PERM_READ | PERM_WRITE | PERM_EXEC);
    show(0);
    return 0;
}
`,
        output: "5: r-x\n7: rwx\n0: ---\n",
        note: "Giving each constant its own bit lets several be combined in one int. The combination (5) is not itself a named enumerator, so store it in an unsigned rather than in the enum type.",
      },
    ],
    behavior: [
      "Enumeration constants are `int` and must fit in `int` in C17 (C23 allows a fixed underlying type: `enum e : uint8_t { ... }`).",
      "The enum type itself is compatible with an implementation-chosen integer type; gcc uses `unsigned int` if no constant is negative, otherwise `int` (`-fshort-enums` picks the smallest type).",
      "Any integer can be assigned to an enum variable without a cast in C; there is no range check.",
      "Two constants may have the same value. Constant names share the ordinary identifier name space, so two enums in one scope cannot both define `NONE`.",
    ],
    mistakes: [
      "Assuming the enum stops invalid values. Validate input before converting it to an enum, and handle unexpected values with `default`.",
      "Defining parallel tables (like a names array) that get out of sync when a constant is added. Add a final `COUNT` constant and use `_Static_assert` to check the table size.",
      "Giving common short names like `OK` or `ERROR` that collide with other headers. Prefix constants with the enum name (`STATE_IDLE`).",
    ],
    related: ['kw-switch', 'kw-case', 'kw-typedef', 'kw-const', 'kw-static-assert'],
    lessons: ['m3-enum', 'm7-statemachine'],
    aliases: ['enumeration', 'named constants', 'enumerator'],
  },
  {
    id: 'kw-typedef',
    name: 'typedef',
    cat: 'keyword',
    group: 'Declarations',
    syntax: 'typedef existing-type new_name;',
    summary: "Creates a new name (alias) for an existing type; it does not create a new type.",
    explain: [
      "`typedef` is written like a variable declaration, but instead of declaring a variable it declares a type name. `typedef unsigned char byte;` makes `byte` mean `unsigned char`. Grammatically it is a storage-class specifier, which is why it goes where `static` or `extern` would.",
      "Common uses: shortening `struct point` to `Point`; naming function pointer types, whose syntax is hard to read (`typedef int (*binop)(int, int);`); and making portable names like `uint32_t` and `size_t`, which the standard headers define with typedef.",
      "A typedef name is only an alias. `byte` and `unsigned char` are the same type, so there is no extra type checking. It is handled entirely by the compiler and produces no code.",
    ],
    examples: [
      {
        title: 'Three kinds of typedef',
        code: `#include <stdint.h>
#include <stdio.h>

typedef uint8_t byte;
typedef struct {
    int x, y;
} Point;
typedef int (*binop)(int, int);

static int add(int a, int b) {
    return a + b;
}

int main(void) {
    byte b = 255;
    Point p = { 1, 2 };
    binop f = add;
    printf("%d %d %d %d\\n", b, p.x, p.y, f(2, 3));
    return 0;
}
`,
        output: "255 1 2 5\n",
      },
      {
        title: 'A self-referential struct',
        code: `#include <stdio.h>

typedef struct node {
    int port;
    struct node *next;
} node;

int main(void) {
    node c = { 443, NULL };
    node b = { 80, &c };
    node a = { 22, &b };
    for (const node *p = &a; p != NULL; p = p->next)
        printf("port %d\\n", p->port);
    return 0;
}
`,
        output: "port 22\nport 80\nport 443\n",
        note: "Inside the braces the typedef name does not exist yet, so the next pointer must use the struct tag. After the declaration, node works as a type name.",
      },
      {
        title: 'An alias is not a new type',
        code: `#include <stdio.h>

typedef int meters;
typedef int seconds;
typedef struct { int v; } safe_meters;

int main(void) {
    meters distance = 100;
    seconds timeout = distance;     /* compiles: same type */
    safe_meters d = { 100 };
    /* seconds t = d;  would be an error: struct is not int */
    printf("timeout %d, d.v %d\\n", timeout, d.v);
    return 0;
}
`,
        output: "timeout 100, d.v 100\n",
        note: "meters and seconds are both just int, so mixing them compiles without a warning. Wrapping the value in a one-member struct makes the types distinct, and the mix-up becomes a compile error.",
      },
    ],
    behavior: [
      "A typedef does not create a distinct type; values convert freely between the alias and the original.",
      "Typedef names share the ordinary identifier name space with variables and functions, unlike struct tags.",
      "C11 allows repeating an identical typedef in the same scope; C99 did not.",
      "`typedef` cannot be combined with another storage class (`typedef static int x;` is an error).",
    ],
    mistakes: [
      "Hiding pointers behind typedefs (`typedef struct node *Node;`). Readers cannot see that `Node` is a pointer, and `const Node` makes the pointer const, not the data. Keep the `*` visible.",
      "Using names ending in `_t` for your own types. POSIX reserves them; choose another convention.",
      "Expecting `typedef int meters; typedef int seconds;` to stop mixing them. They are both `int`; wrap them in distinct structs if you need type safety.",
    ],
    related: ['kw-struct', 'kw-union', 'kw-enum', 'kw-extern'],
    lessons: ['m3-typedef', 'm5-funcptr', 'm6-stdint'],
    aliases: ['type alias', 'type name', 'typedef struct', 'function pointer type'],
  },
  {
    id: 'kw-inline',
    name: 'inline',
    cat: 'keyword',
    group: 'Declarations',
    syntax: 'static inline int f(int x) { ... }',
    summary: "A function specifier (C99) suggesting that calls be replaced by the function body, and changing how the definition is linked.",
    explain: [
      "`inline` hints that calling the function should be fast, for example by **inlining**: copying the body into the caller and removing the call overhead. Compilers decide on their own at -O2 whether to inline any function; at -O0 gcc does not inline at all.",
      "The keyword's most important effect is on linkage. The safest and most common form is `static inline` in a header: each .c file gets its own private copy, so there are no linker conflicts.",
      "Plain `inline` without `static` follows the C99 rules: an `inline` definition in a header is not an external definition by itself, and exactly one .c file must provide one with `extern inline int f(int);`. If you forget that, the program may fail to link at -O0 with `undefined reference`. These rules differ from C++ and from old GNU89 inline.",
    ],
    examples: [
      {
        title: 'static inline helper',
        code: `#include <stdio.h>

static inline int max_int(int a, int b) {
    return a > b ? a : b;
}

int main(void) {
    printf("%d\\n", max_int(3, 9));
    printf("%d\\n", max_int(-2, -7));
    return 0;
}
`,
        output: "9\n-2\n",
      },
      {
        title: 'Inline helpers for header fields',
        code: `#include <stdint.h>
#include <stdio.h>

static inline unsigned ip_version(uint8_t b) { return b >> 4; }
static inline unsigned ip_hdr_len(uint8_t b) { return (b & 0x0fu) * 4; }

int main(void) {
    uint8_t first = 0x45;
    printf("version %u, header %u bytes\\n", ip_version(first), ip_hdr_len(first));
    first = 0x46;
    printf("version %u, header %u bytes\\n", ip_version(first), ip_hdr_len(first));
    return 0;
}
`,
        output: "version 4, header 20 bytes\nversion 4, header 24 bytes\n",
        note: "Small accessors like these are typical static inline functions, often placed in a header. They have type checking, unlike macros, and cost nothing once inlined.",
      },
      {
        title: 'Inline function versus macro: arguments evaluated once',
        code: `#include <stdio.h>

#define MAX_MACRO(a, b) ((a) > (b) ? (a) : (b))

static inline int max_inline(int a, int b) {
    return a > b ? a : b;
}

int main(void) {
    int i = 5;
    int m = MAX_MACRO(i++, 3);
    printf("macro:  max %d, i now %d\\n", m, i);
    i = 5;
    m = max_inline(i++, 3);
    printf("inline: max %d, i now %d\\n", m, i);
    return 0;
}
`,
        output: "macro:  max 6, i now 7\ninline: max 5, i now 6\n",
        note: "The macro pastes i++ into two places, so i is incremented twice and the larger value is returned. The inline function evaluates each argument exactly once.",
      },
    ],
    behavior: [
      "`inline` is a hint; the compiler may ignore it, and may inline functions that lack it. `__attribute__((always_inline))` and `noinline` give real control in gcc.",
      "A non-static inline function may not define modifiable `static` local variables or refer to identifiers with internal linkage.",
      "C99 inline semantics: a function declared `inline` in every declaration of a translation unit (without `extern`) provides only an inline definition; another unit must define it externally.",
      "Inline functions are type-checked and evaluate arguments once, unlike function-like macros.",
    ],
    mistakes: [
      "Putting plain `inline int f(...) {...}` in a header and getting `undefined reference to f` at -O0. Use `static inline`, or add `extern inline int f(...);` in one .c file.",
      "Making large functions inline to gain speed. Code size grows and the instruction cache suffers; let the compiler decide and measure.",
      "Using a macro like `#define MAX(a,b) ((a)>(b)?(a):(b))` where `MAX(i++, j)` evaluates `i++` twice. Use a `static inline` function.",
    ],
    related: ['kw-static', 'kw-extern', 'kw-noreturn'],
    lessons: ['m4-opt', 'm3-linkage', 'm4-preproc'],
    aliases: ['inline function', 'static inline', 'inlining'],
  },

  // ───────────────────────── Operators ─────────────────────────
  {
    id: 'kw-sizeof',
    name: 'sizeof',
    cat: 'keyword',
    group: 'Operators',
    syntax: 'sizeof expression  sizeof(type-name)',
    summary: "An operator that gives the size in bytes of a type or of an expression's type, as a size_t, usually at compile time.",
    explain: [
      "`sizeof` is an operator, not a function. With a type name, parentheses are required: `sizeof(int)`. With an expression they are optional: `sizeof x`, `sizeof arr[0]`. The result has type `size_t` (an unsigned type, 8 bytes on x86-64) and is printed with `%zu`.",
      "The operand expression is **not evaluated** (except for variable-length arrays). `sizeof x++` does not change `x`, and `sizeof *p` is fine even when `p` is NULL, because only the type is used. This makes `p = malloc(n * sizeof *p);` a robust idiom: it stays correct if the type of `p` changes.",
      "Applied to an array, `sizeof` gives the size of the whole array, so `sizeof a / sizeof a[0]` is the element count. But array parameters are really pointers, so inside a function `sizeof param` gives the pointer size (8), not the array size.",
    ],
    examples: [
      {
        title: 'Arrays, pointers and element counts',
        code: `#include <stdio.h>

int main(void) {
    int arr[10] = {0};
    int *p = arr;
    printf("sizeof arr = %zu\\n", sizeof arr);
    printf("elements   = %zu\\n", sizeof arr / sizeof arr[0]);
    printf("sizeof p   = %zu\\n", sizeof p);
    return 0;
}
`,
        output: "sizeof arr = 40\nelements   = 10\nsizeof p   = 8\n",
      },
      {
        title: 'The operand is not evaluated',
        code: `#include <stdio.h>

struct s {
    char c;
    int i;
};

int main(void) {
    int x = 5;
    size_t n = sizeof x++;
    printf("x = %d, n = %zu\\n", x, n);
    printf("sizeof(struct s) = %zu\\n", sizeof(struct s));
    return 0;
}
`,
        output: "x = 5, n = 4\nsizeof(struct s) = 8\n",
        note: "x++ is never executed. The struct has 3 padding bytes after c.",
      },
      {
        title: 'Sizing malloc with sizeof *p',
        code: `#include <stdio.h>
#include <stdlib.h>

struct route {
    unsigned dest;
    unsigned char prefix;
    unsigned short metric;
};

int main(void) {
    size_t n = 100;
    struct route *table = malloc(n * sizeof *table);
    if (table == NULL)
        return 1;
    printf("one route: %zu bytes\\n", sizeof *table);
    printf("allocated: %zu bytes\\n", n * sizeof *table);
    free(table);
    return 0;
}
`,
        output: "one route: 8 bytes\nallocated: 800 bytes\n",
        note: "sizeof *table is computed from the pointer's type, so the allocation stays correct even if the struct changes. Nothing is dereferenced: sizeof does not evaluate its operand. Sizes are for gcc on x86-64 Linux.",
      },
    ],
    behavior: [
      "x86-64 Linux gcc sizes: char 1, short 2, int 4, long 8, long long 8, pointer 8, float 4, double 8, long double 16, size_t 8.",
      "`sizeof(char)` is 1 by definition; all sizes count in bytes (chars).",
      "For a variable-length array, `sizeof` is evaluated at run time.",
      "`sizeof` cannot be applied to a function, an incomplete type (like `struct x;` before its definition) or a bit-field.",
      "`sizeof \"abc\"` is 4: string literals are arrays including the terminating `'\\0'`.",
    ],
    mistakes: [
      "Using `sizeof param` inside a function to get an array's length. The parameter is a pointer; pass the length as a separate argument (gcc warns with -Wsizeof-array-argument).",
      "Using `sizeof` on a `char *` string to get its length. That gives 8; use `strlen` for the length of a string.",
      "Writing `malloc(n * sizeof(int *))` for an `int` array. Use `sizeof *p` so the size always matches the pointer's target type.",
      "Printing the result with `%d`. It is `size_t`; use `%zu`.",
    ],
    related: ['kw-alignof', 'kw-char', 'kw-struct', 'kw-int'],
    lessons: ['m3-vars', 'm5-arrays', 'm5-align', 'm5-malloc'],
    aliases: ['size of', 'size_t', 'array length', 'byte size'],
  },

  // ───────────────────────── C11 additions ─────────────────────────
  {
    id: 'kw-alignas',
    name: '_Alignas',
    cat: 'keyword',
    group: 'C11 additions',
    syntax: '_Alignas(N) type name;  _Alignas(type) type name;  #include <stdalign.h>  alignas(N)',
    summary: "Requests a stricter alignment for a variable or struct member (C11).",
    explain: [
      "Every type has an alignment: its address must be a multiple of that number. `_Alignas(N)` raises the alignment of one object or member to N bytes, where N is a power of two. `_Alignas(type)` uses that type's alignment.",
      "Typical uses: aligning buffers to 16, 32 or 64 bytes for SIMD instructions, putting a frequently written counter on its own 64-byte cache line to avoid **false sharing** between CPU cores, and matching hardware requirements for DMA descriptors.",
      "`<stdalign.h>` defines the spelling `alignas`. In C23, `alignas` is a keyword and `_Alignas` is an alternative spelling.",
    ],
    examples: [
      {
        title: 'Cache-line alignment',
        code: `#include <stdint.h>
#include <stdio.h>

struct counter {
    _Alignas(64) long hits;
};

int main(void) {
    _Alignas(16) char buf[32] = {0};
    printf("alignof(struct counter) = %zu\\n", _Alignof(struct counter));
    printf("sizeof(struct counter)  = %zu\\n", sizeof(struct counter));
    printf("buf address %% 16 = %d\\n", (int)((uintptr_t)buf % 16));
    return 0;
}
`,
        output: "alignof(struct counter) = 64\nsizeof(struct counter)  = 64\nbuf address % 16 = 0\n",
        note: "The struct grows to 64 bytes so that each element of an array of counters starts on its own cache line.",
      },
      {
        title: 'Pushing a member to an 8-byte boundary',
        code: `#include <stdalign.h>
#include <stddef.h>
#include <stdio.h>

struct msg {
    char tag;
    alignas(8) unsigned char data[4];
};

int main(void) {
    printf("offsetof data = %zu\\n", offsetof(struct msg, data));
    printf("sizeof msg    = %zu\\n", sizeof(struct msg));
    return 0;
}
`,
        output: "offsetof data = 8\nsizeof msg    = 16\n",
        note: "alignas from <stdalign.h> is the same as _Alignas. Without it, data would sit at offset 1; with it, 7 bytes of padding are inserted before it. Offsets and sizes are for gcc on x86-64 Linux.",
      },
      {
        title: 'Over-alignment costs space in arrays',
        code: `#include <stdalign.h>
#include <stdio.h>

struct plain   { long hits; };
struct aligned { alignas(64) long hits; };

int main(void) {
    struct plain p[4];
    struct aligned a[4];
    printf("plain:   element %zu, array %zu\\n", sizeof p[0], sizeof p);
    printf("aligned: element %zu, array %zu\\n", sizeof a[0], sizeof a);
    return 0;
}
`,
        output: "plain:   element 8, array 32\naligned: element 64, array 256\n",
        note: "Each element must start on a 64-byte boundary, so a struct holding one 8-byte counter grows to 64 bytes, and an array of 4 uses 256 bytes. That is worth it only to keep threads off each other's cache lines. Sizes are for gcc on x86-64 Linux.",
      },
    ],
    behavior: [
      "N must be a valid alignment (a power of two supported by the implementation); `_Alignas(0)` has no effect.",
      "You cannot request a weaker alignment than the type's natural one; that is a constraint violation.",
      "It cannot be applied to typedefs, bit-fields, function parameters or `register` objects.",
      "`malloc` only guarantees `_Alignof(max_align_t)` (16 on x86-64 glibc); use `aligned_alloc` for heap memory with larger alignment.",
    ],
    mistakes: [
      "Expecting `_Alignas(64)` on a struct member to also align heap allocations from `malloc`. Use `aligned_alloc(64, size)` (size must be a multiple of 64).",
      "Using `__attribute__((aligned(N)))` in portable code. `_Alignas` is the standard form.",
    ],
    related: ['kw-alignof', 'kw-struct', 'kw-sizeof'],
    lessons: ['m5-align', 'm2-cache', 'm3-standards'],
    aliases: ['alignas', 'alignment', 'stdalign.h', 'cache line', 'false sharing'],
  },
  {
    id: 'kw-alignof',
    name: '_Alignof',
    cat: 'keyword',
    group: 'C11 additions',
    syntax: '_Alignof(type-name)  #include <stdalign.h>  alignof(type)',
    summary: "An operator that gives the alignment requirement of a type in bytes, as a size_t constant (C11).",
    explain: [
      "`_Alignof(T)` returns the number N such that every object of type T must be stored at an address that is a multiple of N. Like `sizeof`, it is a compile-time constant of type `size_t`.",
      "Alignment explains struct padding: the compiler pads so each member sits at a multiple of its own alignment, and the struct's alignment is the largest of its members'.",
      "`<stdalign.h>` provides the spelling `alignof`; in C23 `alignof` is a keyword.",
    ],
    examples: [
      {
        title: 'Alignments on x86-64',
        code: `#include <stdio.h>

struct mixed {
    char c;
    double d;
};

int main(void) {
    printf("char %zu, short %zu, int %zu, long %zu\\n",
           _Alignof(char), _Alignof(short), _Alignof(int), _Alignof(long));
    printf("double %zu, pointer %zu, long double %zu\\n",
           _Alignof(double), _Alignof(void *), _Alignof(long double));
    printf("struct mixed: align %zu, size %zu\\n",
           _Alignof(struct mixed), sizeof(struct mixed));
    return 0;
}
`,
        output: "char 1, short 2, int 4, long 8\ndouble 8, pointer 8, long double 16\nstruct mixed: align 8, size 16\n",
      },
      {
        title: 'Rounding an offset up to an alignment',
        code: `#include <stdalign.h>
#include <stdio.h>

static size_t align_up(size_t off, size_t align) {
    return (off + align - 1) & ~(align - 1);
}

int main(void) {
    size_t off = 0;
    off += 1;   /* a char */
    size_t at_int = align_up(off, alignof(int));
    size_t at_dbl = align_up(at_int + sizeof(int), alignof(double));
    printf("char at 0, int at %zu, double at %zu\\n", at_int, at_dbl);
    return 0;
}
`,
        output: "char at 0, int at 4, double at 8\n",
        note: "This is how an arena allocator places objects: round the current offset up to the type's alignment. The bit trick works because alignments are powers of two. Alignments are for gcc on x86-64 Linux.",
      },
      {
        title: 'Member order changes the padding',
        code: `#include <stdalign.h>
#include <stdio.h>

struct loose { char a; double d; char b; };
struct tight { double d; char a; char b; };

int main(void) {
    printf("loose: align %zu, size %zu\\n", alignof(struct loose), sizeof(struct loose));
    printf("tight: align %zu, size %zu\\n", alignof(struct tight), sizeof(struct tight));
    return 0;
}
`,
        output: "loose: align 8, size 24\ntight: align 8, size 16\n",
        note: "A struct's alignment is that of its strictest member, here double (8). Putting the double first lets the two chars share the tail padding, saving 8 bytes per object. Sizes are for gcc on x86-64 Linux.",
      },
    ],
    behavior: [
      "The operand must be a complete object type in parentheses; `_Alignof(expression)` is a gcc extension (warned by -Wpedantic).",
      "For an array type, the result is the alignment of the element type.",
      "x86-64 System V: scalar types are aligned to their size, except `long double` (16) and `_Bool`/`char` (1). `max_align_t` has alignment 16.",
      "The result is always a power of two.",
    ],
    mistakes: [
      "Assuming alignment equals size. A struct of three `char`s has size 3 but alignment 1; check with `_Alignof`.",
      "Using gcc's `__alignof__` in portable code. Use `_Alignof` or `alignof` from `<stdalign.h>`.",
    ],
    related: ['kw-alignas', 'kw-sizeof', 'kw-struct'],
    lessons: ['m5-align', 'm3-struct'],
    aliases: ['alignof', 'alignment', 'stdalign.h'],
  },
  {
    id: 'kw-atomic',
    name: '_Atomic',
    cat: 'keyword',
    group: 'C11 additions',
    syntax: '_Atomic int n;  _Atomic(int) n;  #include <stdatomic.h>  atomic_int n;',
    summary: "Makes a type atomic (C11): every access is indivisible and, by default, sequentially consistent between threads.",
    explain: [
      "An `_Atomic` object can be read and written by several threads at once without a data race. Each load, store and read-modify-write (such as `++`, `+=`, `atomic_fetch_add`) happens as one indivisible step, so no update is lost.",
      "Plain operators on an atomic variable use the strongest ordering, `memory_order_seq_cst`. `<stdatomic.h>` adds functions with explicit, weaker orderings (`atomic_load_explicit(&x, memory_order_acquire)`), plus convenience typedefs like `atomic_int` and `atomic_flag`.",
      "On x86-64, an atomic `int` increment compiles to a `lock add` or `lock xadd` instruction, and a sequentially consistent store uses `xchg` or `mov` followed by `mfence`. Atomics of up to 8 bytes (16 with `cmpxchg16b`) are lock-free; larger ones may use a lock inside libatomic (link with `-latomic`).",
    ],
    examples: [
      {
        title: 'Atomic read-modify-write',
        code: `#include <stdatomic.h>
#include <stdio.h>

static _Atomic int hits = 0;

int main(void) {
    for (int i = 0; i < 5; i++)
        hits++;
    atomic_fetch_add(&hits, 10);
    int old = atomic_exchange(&hits, 0);
    printf("old = %d, now = %d\\n", old, atomic_load(&hits));
    return 0;
}
`,
        output: "old = 15, now = 0\n",
      },
      {
        title: 'No lost updates between threads',
        code: `#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>

static _Atomic long counter = 0;

static void *work(void *arg) {
    (void)arg;
    for (int i = 0; i < 100000; i++)
        counter++;
    return NULL;
}

int main(void) {
    pthread_t t1, t2;
    pthread_create(&t1, NULL, work, NULL);
    pthread_create(&t2, NULL, work, NULL);
    pthread_join(t1, NULL);
    pthread_join(t2, NULL);
    printf("counter = %ld\\n", (long)counter);
    return 0;
}
`,
        flags: ['-pthread'],
        output: "counter = 200000\n",
        note: "With a plain long the result would usually be less than 200000, because increments from both threads overlap.",
      },
      {
        title: 'Compare-and-swap to claim a slot once',
        code: `#include <stdatomic.h>
#include <stdio.h>

static _Atomic int owner = 0;

static int claim(int id) {
    int expected = 0;
    if (atomic_compare_exchange_strong(&owner, &expected, id))
        return 1;
    printf("worker %d: already owned by %d\\n", id, expected);
    return 0;
}

int main(void) {
    printf("worker 7 claim: %d\\n", claim(7));
    printf("worker 9 claim: %d\\n", claim(9));
    printf("owner = %d\\n", atomic_load(&owner));
    return 0;
}
`,
        output: "worker 7 claim: 1\nworker 9: already owned by 7\nworker 9 claim: 0\nowner = 7\n",
        note: "compare_exchange stores the new value only if the current value equals expected; otherwise it copies the current value into expected. Only the first claim succeeds, even if threads race.",
      },
    ],
    behavior: [
      "`_Atomic(T)` (type specifier) and `_Atomic T` (qualifier) both work; the size and alignment of an atomic type may differ from the plain type.",
      "Compound operators like `x++` and `x += n` on atomics are single atomic read-modify-write operations. But `x = x + 1` is a separate atomic load and atomic store, so it can lose updates.",
      "Accessing an atomic struct member is undefined; load the whole struct atomically, then use the copy.",
      "`atomic_is_lock_free(&x)` tells whether an object is lock-free; `ATOMIC_INT_LOCK_FREE` is 2 (always) on x86-64.",
      "If `__STDC_NO_ATOMICS__` is defined, the implementation does not support atomics.",
    ],
    mistakes: [
      "Using `volatile` instead of `_Atomic` for shared counters. `volatile` gives neither atomicity nor inter-thread ordering.",
      "Writing `x = x + 1` on an atomic and expecting it to be indivisible. Use `x++`, `x += 1` or `atomic_fetch_add(&x, 1)`.",
      "Making several related variables atomic separately and expecting the group to update together. Each is atomic on its own; protect the group with a mutex.",
    ],
    related: ['kw-volatile', 'kw-thread-local', 'kw-const'],
    lessons: ['m6-stdatomic', 'm9-atomics', 'm9-ordering', 'm9-races'],
    aliases: ['atomic', 'stdatomic.h', 'atomic_int', 'lock-free', 'memory order', 'data race'],
  },
  {
    id: 'kw-generic',
    name: '_Generic',
    cat: 'keyword',
    group: 'C11 additions',
    syntax: '_Generic(expression, type1: expr1, type2: expr2, default: expr3)',
    summary: "Selects one of several expressions at compile time based on the type of a controlling expression (C11).",
    explain: [
      "`_Generic` looks at the **type** of its first operand (without evaluating it) and picks the association whose type matches. Only the chosen expression becomes part of the program. If no type matches and there is no `default`, compilation fails.",
      "It is almost always used inside macros to write type-generic interfaces: a `print(x)` macro that chooses a format, or an `ABS(x)` that calls `abs`, `labs` or `fabs`. `<tgmath.h>` uses the same idea so that `sqrt(x)` picks `sqrtf`, `sqrt` or `sqrtl`.",
      "The controlling expression undergoes lvalue conversion: arrays decay to pointers, functions to function pointers, and top-level qualifiers are dropped. So a string literal matches `char *`, and a `const int` variable matches `int`.",
    ],
    examples: [
      {
        title: 'Name the type',
        code: `#include <stdio.h>

#define type_name(x) _Generic((x), \\
    int: "int",                      \\
    double: "double",                \\
    char *: "char *",                \\
    default: "other")

int main(void) {
    printf("%s, %s, %s, %s\\n",
           type_name(1), type_name(1.0), type_name("hi"), type_name(1.0f));
    return 0;
}
`,
        output: "int, double, char *, other\n",
        note: "\"hi\" has type char[3], which decays to char * before matching.",
      },
      {
        title: 'Type-generic absolute value',
        code: `#include <math.h>
#include <stdio.h>
#include <stdlib.h>

#define ABS(x) _Generic((x), int: abs, long: labs, double: fabs)(x)

int main(void) {
    printf("%d %ld %.1f\\n", ABS(-3), ABS(-4L), ABS(-2.5));
    return 0;
}
`,
        flags: ['-lm'],
        output: "3 4 2.5\n",
        note: "_Generic selects the function; the (x) after it calls the selected function.",
      },
      {
        title: 'No promotions: \'a\' is int, a short stays short',
        code: `#include <stdio.h>

#define type_name(x) _Generic((x), char: "char", short: "short", \\
                              int: "int", long: "long", default: "other")

int main(void) {
    char c = 'a';
    short s = 1;
    printf("'a': %s, c: %s\\n", type_name('a'), type_name(c));
    printf("s: %s, s + 0: %s\\n", type_name(s), type_name(s + 0));
    printf("sizeof 'a' = %zu\\n", sizeof 'a');
    return 0;
}
`,
        output: "'a': int, c: char\ns: short, s + 0: int\nsizeof 'a' = 4\n",
        note: "_Generic matches the exact type with no integer promotion. In C a character constant has type int, and short + 0 is promoted to int by the addition, not by _Generic. sizeof(int) is 4 with gcc on x86-64 Linux.",
      },
    ],
    behavior: [
      "The controlling expression is not evaluated; side effects in it do not happen.",
      "Two associations with compatible types, or two `default`s, are compile errors.",
      "`char`, `signed char` and `unsigned char` are distinct types and need separate associations; so are `long` and `long long` even though both are 8 bytes on x86-64.",
      "Unselected associations must still be valid expressions, though they are never evaluated.",
    ],
    mistakes: [
      "Forgetting `default` and getting a compile error for an unlisted type such as `float` or `unsigned`. Add the types you need or a `default`.",
      "Expecting `const char *` and `char *` to match the same association. Qualifiers on the pointed-to type are part of the type; list both if needed.",
    ],
    related: ['kw-default', 'kw-typedef', 'kw-sizeof'],
    lessons: ['m7-variadic', 'm3-standards'],
    aliases: ['generic selection', 'type-generic macro', 'overloading', 'tgmath.h'],
  },
  {
    id: 'kw-noreturn',
    name: '_Noreturn',
    cat: 'keyword',
    group: 'C11 additions',
    syntax: '_Noreturn void fatal(const char *msg);  #include <stdnoreturn.h>  noreturn',
    summary: "A function specifier (C11) declaring that a function never returns to its caller.",
    explain: [
      "Functions like `exit`, `abort` and `longjmp` never come back. Marking your own such functions `_Noreturn` tells the compiler that code after a call to them is unreachable.",
      "That has two benefits: gcc does not warn about missing return values on paths that end in the call, and it can generate smaller code (no need to restore registers or set up the return).",
      "`<stdnoreturn.h>` defines `noreturn` as a spelling. C23 replaces this with the attribute `[[noreturn]]` and marks `_Noreturn` as obsolescent.",
    ],
    examples: [
      {
        title: 'A fatal-error helper',
        code: `#include <stdio.h>
#include <stdlib.h>

static _Noreturn void die(const char *msg) {
    fprintf(stderr, "fatal: %s\\n", msg);
    exit(1);
}

static int parse_digit(char c) {
    if (c >= '0' && c <= '9')
        return c - '0';
    die("not a digit");
}

int main(void) {
    printf("%d\\n", parse_digit('7'));
    return 0;
}
`,
        output: "7\n",
        note: "parse_digit has no return after die(); gcc knows that path never returns, so -Wreturn-type does not warn.",
      },
      {
        title: 'A usage helper that ends the program',
        code: `#include <stdio.h>
#include <stdlib.h>
#include <stdnoreturn.h>

static noreturn void usage(void) {
    printf("usage: portcheck PORT\\n");
    exit(2);
}

int main(int argc, char **argv) {
    if (argc < 2)
        usage();
    printf("checking %s\\n", argv[1]);
    return 0;
}
`,
        output: "usage: portcheck PORT\n",
        note: "noreturn from <stdnoreturn.h> spells _Noreturn. After usage() the compiler knows control cannot continue, so no return or else is needed after the call.",
      },
      {
        title: 'exit() still runs atexit handlers',
        code: `#include <stdio.h>
#include <stdlib.h>

static void cleanup(void) {
    printf("cleanup: closing log\\n");
}

static _Noreturn void fatal(const char *msg) {
    printf("fatal: %s\\n", msg);
    exit(1);
}

int main(void) {
    atexit(cleanup);
    printf("starting\\n");
    fatal("config missing");
}
`,
        output: "starting\nfatal: config missing\ncleanup: closing log\n",
        note: "A noreturn function usually ends in exit(), which flushes stdout and runs handlers registered with atexit. _Exit() or abort() would skip them.",
      },
    ],
    behavior: [
      "If a `_Noreturn` function does return, the behavior is undefined; gcc warns if it can see a path that returns.",
      "It may only appear on function declarations, not on variables or function pointers.",
      "Standard library functions `exit`, `_Exit`, `abort`, `quick_exit`, `longjmp` and `thrd_exit` are declared `_Noreturn` in C11.",
      "gcc's older equivalent is `__attribute__((noreturn))`.",
    ],
    mistakes: [
      "Marking a function `_Noreturn` that returns on some error path. Make every path end in `exit`, `abort` or an infinite loop.",
      "Using `_Noreturn` on a function that returns `void` normally just to silence warnings. Fix the missing return instead.",
    ],
    related: ['kw-return', 'kw-void', 'kw-inline'],
    lessons: ['m6-stdlib', 'm3-standards'],
    aliases: ['noreturn', 'stdnoreturn.h', 'does not return', 'exit', 'abort'],
  },
  {
    id: 'kw-static-assert',
    name: '_Static_assert',
    cat: 'keyword',
    group: 'C11 additions',
    syntax: '_Static_assert(constant-expression, "message");  #include <assert.h>  static_assert(...)',
    summary: "Checks a condition at compile time and stops compilation with a message if it is false (C11).",
    explain: [
      "`_Static_assert(cond, \"msg\");` evaluates an integer constant expression while compiling. If it is zero, compilation fails and the compiler prints the message. If it is nonzero, nothing is generated: there is no run-time cost.",
      "Use it to document and enforce assumptions the code depends on: the size of a wire-format struct, that `int` is 32 bits, or that a lookup table has one entry per enum value. It can appear at file scope or inside functions and struct definitions.",
      "`<assert.h>` defines `static_assert` as a friendlier spelling. In C17 the message is required; C23 makes it optional and makes `static_assert` a keyword.",
    ],
    examples: [
      {
        title: 'Checking a wire format',
        code: `#include <stdint.h>
#include <stdio.h>

struct header {
    uint16_t type;
    uint16_t len;
    uint32_t seq;
};

_Static_assert(sizeof(struct header) == 8, "header must be 8 bytes on the wire");

int main(void) {
    _Static_assert(sizeof(int) == 4, "this code assumes a 32-bit int");
    printf("header is %zu bytes\\n", sizeof(struct header));
    return 0;
}
`,
        output: "header is 8 bytes\n",
        note: "If someone adds a field and the size changes, the program no longer compiles.",
      },
      {
        title: 'Stating platform assumptions with static_assert',
        code: `#include <assert.h>
#include <limits.h>
#include <stdio.h>

static_assert(CHAR_BIT == 8, "bytes must be 8 bits");
static_assert(sizeof(long) == 8, "this code assumes LP64");
static_assert(sizeof(void *) == sizeof(long), "pointers must fit in long");

int main(void) {
    printf("assumptions hold: %d-bit bytes, %zu-byte long\\n", CHAR_BIT, sizeof(long));
    return 0;
}
`,
        output: "assumptions hold: 8-bit bytes, 8-byte long\n",
        note: "static_assert from <assert.h> spells _Static_assert. If code is moved to a platform where an assumption is false, it stops compiling instead of misbehaving. All three hold with gcc on x86-64 Linux.",
      },
      {
        title: 'Keeping a table in sync with an enum',
        code: `#include <stdio.h>

enum state { ST_DOWN, ST_INIT, ST_UP, ST_COUNT };
static const char *const names[] = { "DOWN", "INIT", "UP" };

_Static_assert(sizeof names / sizeof names[0] == ST_COUNT,
               "names[] must have one entry per state");

int main(void) {
    for (int s = 0; s < ST_COUNT; s++)
        printf("%d %s\\n", s, names[s]);
    return 0;
}
`,
        output: "0 DOWN\n1 INIT\n2 UP\n",
        note: "Adding an enumerator without adding a name makes the two counts differ and the build fails, instead of names[] being read out of bounds at run time.",
      },
    ],
    behavior: [
      "The condition must be an integer constant expression: `sizeof`, `_Alignof`, enum constants and literals work; variables (even `const` ones) do not.",
      "It is a declaration, so it can appear wherever declarations can, including file scope.",
      "Failure message from gcc: `error: static assertion failed: \"message\"`.",
      "Unlike `assert()` from `<assert.h>`, it is not affected by `NDEBUG`.",
    ],
    mistakes: [
      "Using run-time `assert()` for facts known at compile time, like type sizes. Use `_Static_assert` so the error appears at build time.",
      "Passing a non-constant expression such as a variable. Only compile-time constants are allowed; check run-time values with `assert()`.",
      "Omitting the message in C17 code (`_Static_assert(x);`). gcc accepts it only as a C2x extension; always pass a message string.",
    ],
    related: ['kw-sizeof', 'kw-enum', 'kw-alignof'],
    lessons: ['m6-errno-assert', 'm3-standards'],
    aliases: ['static_assert', 'compile-time assert', 'compile time check'],
  },
  {
    id: 'kw-thread-local',
    name: '_Thread_local',
    cat: 'keyword',
    group: 'C11 additions',
    syntax: '_Thread_local int n;  static _Thread_local int n;  #include <threads.h>  thread_local',
    summary: "Gives a variable thread storage duration (C11): each thread has its own separate copy.",
    explain: [
      "A `_Thread_local` variable exists once **per thread**. It is created when the thread starts, initialized from its constant initializer, and destroyed when the thread ends. Changes made by one thread are invisible to the others, so no locking is needed.",
      "It is how per-thread state such as `errno` is implemented: each thread sees its own error code. Typical uses are per-thread caches, counters and scratch buffers.",
      "On x86-64 Linux, thread-local variables live in the **TLS** (thread-local storage) block of each thread, reached through the `fs` segment register. It can be combined with `static` or `extern` only. `<threads.h>` defines `thread_local`; in C23 `thread_local` is a keyword.",
    ],
    examples: [
      {
        title: 'Each thread counts on its own',
        code: `#include <pthread.h>
#include <stdio.h>

static _Thread_local int calls = 0;

static void *work(void *arg) {
    int n = *(int *)arg;
    for (int i = 0; i < n; i++)
        calls++;
    *(int *)arg = calls;
    return NULL;
}

int main(void) {
    int a = 3, b = 5;
    pthread_t t1, t2;
    pthread_create(&t1, NULL, work, &a);
    pthread_create(&t2, NULL, work, &b);
    pthread_join(t1, NULL);
    pthread_join(t2, NULL);
    calls++;
    printf("thread 1: %d, thread 2: %d, main: %d\\n", a, b, calls);
    return 0;
}
`,
        flags: ['-pthread'],
        output: "thread 1: 3, thread 2: 5, main: 1\n",
        note: "The threads incremented their own copies, so main's copy is still 0 before its own increment.",
      },
      {
        title: 'A per-thread error code, like errno',
        code: `#include <pthread.h>
#include <stdio.h>

static _Thread_local int last_error = 0;

static void *work(void *arg) {
    int *port = arg;
    if (*port < 1024)
        last_error = 13;    /* EACCES: needs root */
    if (last_error != 0)
        *port = -last_error;
    return NULL;
}

int main(void) {
    int a = 80, b = 8080;
    pthread_t t1, t2;
    pthread_create(&t1, NULL, work, &a);
    pthread_create(&t2, NULL, work, &b);
    pthread_join(t1, NULL);
    pthread_join(t2, NULL);
    printf("thread 1: %d, thread 2: %d, main last_error: %d\\n", a, b, last_error);
    return 0;
}
`,
        output: "thread 1: -13, thread 2: 8080, main last_error: 0\n",
        note: "errno itself works this way: each thread has its own copy, so one thread's failure cannot overwrite the code another thread is about to check.",
        flags: ['-pthread'],
      },
      {
        title: 'Each new thread starts from the initializer',
        code: `#include <pthread.h>
#include <stdio.h>

static _Thread_local int budget = 100;

static void *work(void *arg) {
    *(int *)arg = budget;
    return NULL;
}

int main(void) {
    budget = 999;
    int seen = 0;
    pthread_t t;
    pthread_create(&t, NULL, work, &seen);
    pthread_join(t, NULL);
    printf("main sees %d, new thread saw %d\\n", budget, seen);
    return 0;
}
`,
        output: "main sees 999, new thread saw 100\n",
        note: "main changes its own copy to 999, but the new thread's copy starts at the initial value 100. Thread-local variables are not inherited from the creating thread.",
        flags: ['-pthread'],
      },
    ],
    behavior: [
      "Allowed at file scope, or at block scope only together with `static` or `extern`; a plain local `_Thread_local int x;` is an error.",
      "The initializer must be a constant expression, as for static objects.",
      "Taking the address of a thread-local variable gives the current thread's copy; using that pointer after the thread exits is undefined behavior.",
      "gcc's older spelling is `__thread`.",
    ],
    mistakes: [
      "Expecting a value set in `main` to be visible in a new thread. Each thread starts with the initializer value; pass data to threads through arguments.",
      "Returning a pointer to a thread-local buffer to another thread. The buffer belongs to (and dies with) its thread; copy the data instead.",
    ],
    related: ['kw-static', 'kw-extern', 'kw-atomic'],
    lessons: ['m9-pthreads', 'm3-standards'],
    aliases: ['thread_local', '__thread', 'TLS', 'thread-local storage', 'per-thread variable'],
  },
];
