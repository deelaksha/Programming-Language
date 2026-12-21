import type { RefEntry } from './types';

// C data types on x86-64 Linux (LP64, gcc). Example code is written with String.raw so the C source
// keeps its backslashes exactly as typed (\n stays \n).
const c = String.raw;

export const ENTRIES: RefEntry[] = [
  // ───────────────────────────── Integer types ─────────────────────────────
  {
    id: 'type-char',
    name: 'char',
    cat: 'type',
    group: 'Integer types',
    syntax: "char c = 'A';",
    summary: "The smallest addressable integer type: exactly one byte (8 bits on every Linux target), used for characters and raw bytes.",
    explain: [
      "`char` is an **integer type** one byte wide. `sizeof(char)` is 1 by definition and `CHAR_BIT` is 8 on x86-64. A character constant such as `'A'` is just the number 65 (its ASCII code); `printf(\"%c\", c)` prints the glyph, `printf(\"%d\", c)` prints the number.",
      "Plain `char` is a **distinct type** from both `signed char` and `unsigned char`, and whether it is signed is implementation-defined. On **x86-64 gcc it is signed** (range -128..127); on **ARM Linux (AArch64, ARM32) it is unsigned** (0..255). gcc lets you choose with `-fsigned-char` / `-funsigned-char`. Code that stores bytes above 127 in a plain `char` and compares or shifts them behaves differently between the two platforms.",
      "In C (unlike C++) a character constant has type **`int`**, so `sizeof('A')` is 4. In expressions a `char` is promoted to `int` before any arithmetic, which is why `'7' - '0'` gives the integer 7. Use `%c` to print a character, `%hhd` / `%hhu` to print or scan a `char`-sized number, and `unsigned char` whenever you mean \"a byte\".",
    ],
    examples: [
      {
        title: 'Characters are small integers',
        code: c`#include <stdio.h>
#include <limits.h>

int main(void) {
    char c = 'A';
    printf("sizeof(char) = %zu, CHAR_BIT = %d\n", sizeof(char), CHAR_BIT);
    printf("'%c' = %d = 0x%X\n", c, c, (unsigned)c);
    printf("CHAR_MIN = %d, CHAR_MAX = %d\n", CHAR_MIN, CHAR_MAX);
    c = c + 1;
    printf("next: %c\n", c);
    printf("'7' - '0' = %d\n", '7' - '0');
    printf("sizeof('A') = %zu\n", sizeof('A'));
    return 0;
}
`,
        output: "sizeof(char) = 1, CHAR_BIT = 8\n'A' = 65 = 0x41\nCHAR_MIN = -128, CHAR_MAX = 127\nnext: B\n'7' - '0' = 7\nsizeof('A') = 4\n",
        note: "CHAR_MIN is -128 because plain char is signed on x86-64 gcc; on ARM Linux it would print 0 and 255. A character constant has type int in C, hence sizeof('A') = 4.",
      },
      {
        title: 'Classify and convert characters',
        code: c`#include <ctype.h>
#include <stdio.h>

int main(void) {
    char line[64];
    if (!fgets(line, sizeof line, stdin))
        return 1;
    int digits = 0, letters = 0;
    for (char *p = line; *p != '\0' && *p != '\n'; p++) {
        unsigned char u = (unsigned char)*p;
        if (isdigit(u))
            digits++;
        else if (isalpha(u))
            letters++;
        *p = (char)toupper(u);
    }
    printf("%d letters, %d digits: %s", letters, digits, line);
    return 0;
}
`,
        output: "6 letters, 5 digits: ETH0 MTU 9216\n",
        stdin: "eth0 mtu 9216\n",
        note: "Convert to `unsigned char` before calling `<ctype.h>` functions; a negative plain `char` would be undefined there.",
      },
      {
        title: 'A plain char cannot tell byte 0xFF from EOF',
        code: c`#include <stdio.h>

int main(void) {
    int as_int = 0xFF;
    char as_char = (char)0xFF;
    printf("int:  %d, equals EOF: %d\n", as_int, as_int == EOF);
    printf("char: %d, equals EOF: %d\n", as_char, as_char == EOF);
    return 0;
}
`,
        output: "int:  255, equals EOF: 0\nchar: -1, equals EOF: 1\n",
        note: "gcc on x86-64 Linux: plain `char` is signed, so byte 0xFF becomes -1, the value of `EOF`. A loop storing `getchar()` in a `char` would stop at the first 0xFF byte. Keep the result in an `int`.",
      },
    ],
    behavior: [
      "Size 1 byte, alignment 1. Range -128..127 on x86-64 gcc (plain char is signed); 0..255 on ARM Linux (plain char is unsigned).",
      "`char`, `signed char` and `unsigned char` are three distinct types; `char *` and `unsigned char *` are incompatible pointer types without a cast.",
      "A character constant like `'A'` has type `int` in C, so `sizeof('A') == 4`; multi-character constants like `'ab'` are implementation-defined.",
      "Any `char` operand is promoted to `int` before arithmetic; a negative plain `char` (byte 0x80..0xFF on x86-64) sign-extends to a negative `int`.",
      "Character types may alias any object: reading an object's bytes through `unsigned char *` is always allowed.",
      "printf: `%c` for the character, `%hhd`/`%hhu` for the number; scanf: `%c` reads one character (including whitespace), `\" %c\"` skips leading whitespace first.",
    ],
    mistakes: [
      "Storing `getchar()`'s result in a `char`: EOF (-1) becomes indistinguishable from byte 0xFF, and on ARM the loop `while ((c = getchar()) != EOF)` never ends. Store it in an `int`.",
      "Using plain `char` for raw bytes (packet data, file contents) and then testing `b > 127` or shifting it: on x86-64 the value is negative. Use `unsigned char` or `uint8_t` for bytes.",
      "Passing a possibly negative `char` to `isdigit`/`toupper` etc.: that is undefined behavior for values other than EOF. Cast first: `isdigit((unsigned char)c)`.",
    ],
    related: ['type-signed-unsigned-char', 'type-string', 'type-integer-promotion', 'type-intn-t'],
    lessons: ['m3-vars', 'm1-text', 'm3-literals', 'm3-overflow'],
    aliases: ['character', 'byte', 'char signedness', 'CHAR_BIT', 'ascii'],
  },
  {
    id: 'type-signed-unsigned-char',
    name: 'signed char / unsigned char',
    cat: 'type',
    group: 'Integer types',
    syntax: 'unsigned char byte = 0xF0;\nsigned char delta = -5;',
    summary: "The explicitly signed (-128..127) and unsigned (0..255) one-byte integer types; unsigned char is C's \"raw byte\" type.",
    explain: [
      "`signed char` holds -128..127 in two's complement; `unsigned char` holds 0..255. Both are one byte with alignment 1. Unlike plain `char`, their signedness is fixed on every platform, so use them whenever the numeric value of a byte matters.",
      "`unsigned char` is special: it has **no padding bits and no trap representations**, so any object's bytes can be copied or inspected through an `unsigned char *` (this is how `memcpy` and byte dumps work). `uint8_t` from `<stdint.h>` is a typedef for `unsigned char` on Linux.",
      "The same bit pattern reads differently: byte `0xF0` is 240 as `unsigned char` and -16 as `signed char`. Both promote to `int` in arithmetic, and `unsigned char` arithmetic stored back wraps modulo 256. Print them with `%hhd` / `%hhu` (or `%d` after promotion); scan with `%hhd` / `%hhu`.",
    ],
    examples: [
      {
        title: 'One bit pattern, three readings',
        code: c`#include <stdio.h>

int main(void) {
    unsigned char b = 0xF0;
    signed char s = (signed char)b;
    char c = (char)b;
    printf("unsigned char: %d\n", b);
    printf("signed char:   %d\n", s);
    printf("plain char:    %d\n", c);
    unsigned char u = 255;
    u++;
    printf("255 + 1 as unsigned char = %d\n", u);
    return 0;
}
`,
        output: "unsigned char: 240\nsigned char:   -16\nplain char:    -16\n255 + 1 as unsigned char = 0\n",
        note: "Plain char reads -16 because it is signed on x86-64; on ARM Linux it would read 240. The increment wraps modulo 256.",
      },
      {
        title: 'Dump the bytes of any object',
        code: c`#include <stdio.h>

static void dump(const void *p, size_t n) {
    const unsigned char *b = p;
    for (size_t i = 0; i < n; i++)
        printf("%02x ", b[i]);
    printf("\n");
}

int main(void) {
    short s = -2;
    unsigned int u = 0xCAFE;
    dump(&s, sizeof s);
    dump(&u, sizeof u);
    return 0;
}
`,
        output: "fe ff \nfe ca 00 00 \n",
        note: "Bytes come out least-significant first: x86-64 is little-endian. -2 in 16-bit two's complement is 0xFFFE.",
      },
      {
        title: 'Ranges, and reading byte-sized numbers',
        code: c`#include <limits.h>
#include <stdio.h>

int main(void) {
    printf("signed char:   %d..%d\n", SCHAR_MIN, SCHAR_MAX);
    printf("unsigned char: 0..%d\n", UCHAR_MAX);
    unsigned char ttl;
    signed char offset;
    if (scanf("%hhu %hhd", &ttl, &offset) != 2)
        return 1;
    printf("ttl %hhu, offset %hhd, sum %d\n", ttl, offset, ttl + offset);
    return 0;
}
`,
        output: "signed char:   -128..127\nunsigned char: 0..255\nttl 200, offset -5, sum 195\n",
        stdin: "200 -5\n",
        note: "`hh` tells scanf the target is one byte; plain `%u` would write four bytes into `ttl`. The sum is computed in `int`.",
      },
    ],
    behavior: [
      "Both are 1 byte, alignment 1. `SCHAR_MIN`/`SCHAR_MAX` = -128/127, `UCHAR_MAX` = 255.",
      "Converting an out-of-range value to `unsigned char` is defined: it is reduced modulo 256 (300 becomes 44, -1 becomes 255).",
      "Converting an out-of-range value to `signed char` is implementation-defined; gcc wraps modulo 256 (200 becomes -56).",
      "`unsigned char` has no padding bits, so inspecting any object through `unsigned char *` is defined and is the portable way to see its object representation.",
      "Both promote to `int` in expressions: `(unsigned char)200 + (unsigned char)100` is the `int` 300.",
    ],
    mistakes: [
      "Printing a byte with `%x` through a plain `char *`: 0xF0 sign-extends and prints `fffffff0`. Use `unsigned char *` (or `%02hhx`).",
      "Using `signed char` for byte buffers and comparing to hex constants like `b == 0xFF`, which is always false. Use `unsigned char`/`uint8_t` for raw data.",
      "Assuming `unsigned char` arithmetic is done in 8 bits: `uc1 * uc2` is computed in `int` and only wraps when stored back into an `unsigned char`.",
    ],
    related: ['type-char', 'type-intn-t', 'type-integer-promotion'],
    lessons: ['m1-signed', 'm1-twos', 'm1-endian', 'm5-objrep', 'm3-overflow'],
    aliases: ['unsigned char', 'signed char', 'byte', 'uchar', 'raw bytes'],
  },
  {
    id: 'type-short',
    name: 'short',
    cat: 'type',
    group: 'Integer types',
    syntax: 'short s = 1000;\nunsigned short port = 8080;',
    summary: "A 16-bit integer type on x86-64 Linux: short covers -32768..32767 and unsigned short covers 0..65535.",
    explain: [
      "`short` (also spelled `short int`, `signed short`) is **2 bytes, 2-byte aligned**, stored as 16-bit two's complement in little-endian byte order. `unsigned short` uses the same 16 bits for 0..65535. The standard only guarantees at least 16 bits; on every mainstream Linux target it is exactly 16.",
      "`short` values are **promoted to `int`** before any arithmetic, so `s + 1` never overflows a 16-bit range — the result is an `int`. Overflow only appears when the result is stored back: conversion to `unsigned short` wraps modulo 65536 (defined), conversion to `short` is implementation-defined (gcc wraps).",
      "printf and scanf use the `h` length modifier: `%hd`, `%hu`, `%hx`. For printf it is optional (the argument was promoted to `int` anyway), but **scanf requires it** — `scanf(\"%d\", &s)` writes 4 bytes into a 2-byte object.",
    ],
    examples: [
      {
        title: 'Range, promotion and storing back',
        code: c`#include <stdio.h>
#include <limits.h>

int main(void) {
    short s = SHRT_MAX;
    unsigned short us = USHRT_MAX;
    printf("sizeof(short) = %zu\n", sizeof(short));
    printf("SHRT_MIN..SHRT_MAX = %d..%d\n", SHRT_MIN, SHRT_MAX);
    printf("USHRT_MAX = %hu\n", us);
    printf("s + 1 = %d (computed as int)\n", s + 1);
    printf("(short)(s + 1) = %hd\n", (short)(s + 1));
    us = us + 1;
    printf("USHRT_MAX + 1 stored = %hu\n", us);
    return 0;
}
`,
        output: "sizeof(short) = 2\nSHRT_MIN..SHRT_MAX = -32768..32767\nUSHRT_MAX = 65535\ns + 1 = 32768 (computed as int)\n(short)(s + 1) = -32768\nUSHRT_MAX + 1 stored = 0\n",
        note: "The addition happens in int. Storing 32768 into a short is implementation-defined; gcc wraps it to -32768.",
      },
      {
        title: 'A 16-bit port from network bytes',
        code: c`#include <stdio.h>

int main(void) {
    unsigned char tcp[] = {0xC3, 0x50, 0x01, 0xBB};
    unsigned short src = (unsigned short)(tcp[0] << 8 | tcp[1]);
    unsigned short dst = (unsigned short)(tcp[2] << 8 | tcp[3]);
    printf("src port %hu, dst port %hu\n", src, dst);
    printf("sizeof src = %zu\n", sizeof src);
    return 0;
}
`,
        output: "src port 50000, dst port 443\nsizeof src = 2\n",
        note: "TCP sends ports big-endian, so the first byte is the high byte. Building the value with shifts works on any host byte order.",
      },
      {
        title: 'unsigned short promotes to signed int',
        code: c`#include <stdio.h>

int main(void) {
    unsigned short a = 65535, b = 65535;
    unsigned long ok = (unsigned long)a * b;
    printf("%lu\n", ok);
    unsigned short s = 300;
    printf("%d\n", s - 400);
    return 0;
}
`,
        output: "4294836225\n-100\n",
        note: "`a * b` without the cast is computed in signed `int`, and 4294836225 does not fit: undefined behavior, even though both operands are unsigned. Likewise `s - 400` is the `int` -100, not a wrapped unsigned value.",
      },
    ],
    behavior: [
      "Size 2, alignment 2. `SHRT_MIN` = -32768, `SHRT_MAX` = 32767, `USHRT_MAX` = 65535.",
      "Stored little-endian: `(short)0x1234` is the bytes `34 12` in memory.",
      "Always promoted to `int` in arithmetic; the expression `s1 + s2` has type `int`.",
      "No literal suffix exists for `short`; write `(short)5` or let the `int` constant convert.",
      "printf `%hd`/`%hu`, scanf `%hd`/`%hu` (the `h` is mandatory for scanf).",
    ],
    mistakes: [
      "`scanf(\"%d\", &my_short)` writes 4 bytes into 2 and corrupts the neighbour. Use `%hd` (gcc -Wformat warns about this).",
      "Using `short` to \"save memory\" for loop counters or locals: it saves nothing (registers are 64-bit) and adds conversions. Use `int`; reserve `short`/`int16_t` for arrays and wire formats.",
      "Expecting `unsigned short` multiplication to wrap at 16 bits: `65535 * 65535` with `unsigned short` operands is done in signed `int` and overflows (UB). Cast one operand to `unsigned` or `uint32_t` first.",
    ],
    related: ['type-int', 'type-intn-t', 'type-integer-promotion'],
    lessons: ['m3-vars', 'm1-signed', 'm3-overflow', 'm6-limits'],
    aliases: ['short int', 'unsigned short', 'int16', '16-bit', '%hd', '%hu'],
  },
  {
    id: 'type-int',
    name: 'int',
    cat: 'type',
    group: 'Integer types',
    syntax: 'int x = 42;',
    summary: "The natural signed integer type: 32 bits on x86-64 Linux, range -2147483648..2147483647, two's complement, little-endian.",
    explain: [
      "`int` is the default integer type of C: unsuffixed decimal constants that fit are `int`, smaller types are promoted to it, and most library functions return it. On x86-64 Linux (the **LP64** model) it is **4 bytes, 4-byte aligned**, stored in **two's complement** with the least significant byte first.",
      "**Signed overflow is undefined behavior.** `INT_MAX + 1` is not guaranteed to give `INT_MIN`; the optimizer assumes it never happens and may, for example, turn `x + 1 > x` into `1`. Check before the operation (`if (a > INT_MAX - b)`) or use gcc's `__builtin_add_overflow`. Compile with `-fsanitize=undefined` to catch it at run time.",
      "Integer division truncates toward zero (C99 and later): `-7 / 2` is -3 and `-7 % 2` is -1, with `(a / b) * b + a % b == a`. Dividing by zero, and `INT_MIN / -1`, are undefined. Print with `%d` (or `%i`), scan with `%d`; hex constants like `0x80000000` that do not fit `int` become `unsigned int`.",
    ],
    examples: [
      {
        title: 'Little-endian bytes of an int',
        code: c`#include <stdio.h>
#include <limits.h>

int main(void) {
    int x = 0x12345678;
    const unsigned char *p = (const unsigned char *)&x;
    printf("sizeof(int) = %zu\n", sizeof x);
    for (size_t i = 0; i < sizeof x; i++)
        printf("byte %zu: %02x\n", i, p[i]);
    int m = -1;
    p = (const unsigned char *)&m;
    printf("-1 is %02x %02x %02x %02x\n", p[0], p[1], p[2], p[3]);
    printf("INT_MIN = %d, INT_MAX = %d\n", INT_MIN, INT_MAX);
    return 0;
}
`,
        output: "sizeof(int) = 4\nbyte 0: 78\nbyte 1: 56\nbyte 2: 34\nbyte 3: 12\n-1 is ff ff ff ff\nINT_MIN = -2147483648, INT_MAX = 2147483647\n",
        note: "The lowest-addressed byte holds the least significant bits (0x78). In two's complement, -1 is all ones.",
      },
      {
        title: 'Division and checking for overflow',
        code: c`#include <stdio.h>
#include <limits.h>

int main(void) {
    printf("7 / 2 = %d, -7 / 2 = %d, -7 %% 2 = %d\n", 7 / 2, -7 / 2, -7 % 2);
    int a = INT_MAX, b = 1;
    if (a > INT_MAX - b)
        printf("a + b would overflow\n");
    int r;
    if (__builtin_add_overflow(a, b, &r))
        printf("builtin: overflow detected\n");
    if (!__builtin_add_overflow(a, -b, &r))
        printf("a - b = %d\n", r);
    return 0;
}
`,
        output: "7 / 2 = 3, -7 / 2 = -3, -7 % 2 = -1\na + b would overflow\nbuiltin: overflow detected\na - b = 2147483646\n",
        note: "Test before adding: computing INT_MAX + 1 and then checking the result is already undefined behavior.",
      },
      {
        title: 'Read, compute and print ints',
        code: c`#include <stdio.h>

int main(void) {
    int rx, tx;
    if (scanf("%d %d", &rx, &tx) != 2)
        return 1;
    printf("total %d, difference %d\n", rx + tx, rx - tx);
    printf("average %d\n", (rx + tx) / 2);
    return 0;
}
`,
        output: "total 1300, difference 1700\naverage 650\n",
        stdin: "1500 -200\n",
        note: "`%d` reads and prints an `int`. Integer division truncates toward zero.",
      },
    ],
    behavior: [
      "Size 4, alignment 4. `INT_MIN` = -2147483648, `INT_MAX` = 2147483647 (`<limits.h>`).",
      "Signed overflow (`INT_MAX + 1`, `INT_MIN - 1`, `INT_MIN * -1`, `-INT_MIN`, `INT_MIN / -1`) is undefined behavior; gcc's `-fwrapv` makes it wrap, `-ftrapv` makes it abort.",
      "Division truncates toward zero; the remainder takes the sign of the dividend. Division or `%` by zero is undefined.",
      "Right-shifting a negative `int` is implementation-defined (gcc: arithmetic shift, copies the sign bit); left-shifting a negative value or shifting into the sign bit is undefined.",
      "Decimal constants with no suffix are `int` if they fit, otherwise `long`; hex/octal constants may also become `unsigned int` (`0xFFFFFFFF` is `unsigned int`).",
      "printf `%d`/`%i`, scanf `%d` (`%i` in scanf also accepts `0x` and leading-0 octal).",
    ],
    mistakes: [
      "Checking overflow after the fact: `if (a + b < a)` is UB for signed `int` and gcc may delete the check. Test `a > INT_MAX - b` first or use `__builtin_add_overflow`.",
      "Computing a large product in `int` and assigning to `long`: `long n = 100000 * 100000;` overflows in `int` before the conversion. Write `100000L * 100000`.",
      "Writing `-2147483648` for INT_MIN: it is unary minus applied to 2147483648, which is a `long`. Use `INT_MIN` from `<limits.h>`.",
      "Averaging with `(lo + hi) / 2` on large values overflows. Use `lo + (hi - lo) / 2`.",
    ],
    related: ['type-unsigned-int', 'type-long', 'type-short', 'type-integer-promotion', 'type-intn-t'],
    lessons: ['m3-vars', 'm1-signed', 'm1-twos', 'm1-overflow', 'm3-overflow', 'm1-endian', 'm6-limits'],
    aliases: ['integer', 'signed int', 'int32', 'INT_MAX', 'INT_MIN', '%d', 'two\'s complement'],
  },
  {
    id: 'type-unsigned-int',
    name: 'unsigned int',
    cat: 'type',
    group: 'Integer types',
    syntax: 'unsigned int u = 10u;\nunsigned mask = 0xFFu;',
    summary: "A 32-bit unsigned integer on x86-64 Linux (0..4294967295) whose arithmetic is defined to wrap modulo 2^32.",
    explain: [
      "`unsigned int` (or just `unsigned`) uses all 32 bits for magnitude: range 0..`UINT_MAX` = 4294967295, 4 bytes, 4-byte aligned. The suffix `u`/`U` makes a constant unsigned: `10u`, `0xFFu`.",
      "**Unsigned arithmetic never overflows** in the C sense: results are reduced modulo 2^32. `0u - 1` is 4294967295 and `UINT_MAX + 1u` is 0. That makes unsigned types right for bit masks, hashes, checksums and counters that are meant to wrap.",
      "Converting a negative value to `unsigned` is also defined: add 2^32 until it fits, so `(unsigned)-1` is `UINT_MAX` — the same bit pattern. The danger is **mixing** signed and unsigned: in `i < u` the `int` is converted to `unsigned`, so `-1 < 1u` is false (gcc's `-Wsign-compare`, enabled by `-Wextra`, warns). Print with `%u`, `%x`, `%o`; scan with `%u`.",
    ],
    examples: [
      {
        title: 'Wrapping modulo 2^32',
        code: c`#include <stdio.h>
#include <limits.h>

int main(void) {
    unsigned int u = 0;
    u = u - 1;
    printf("0u - 1 = %u (UINT_MAX = %u)\n", u, UINT_MAX);
    u = u + 1;
    printf("UINT_MAX + 1 = %u\n", u);
    printf("(unsigned)-1 = %u = 0x%x\n", (unsigned)-1, (unsigned)-1);
    printf("3000000000u = %u\n", 3000000000u);
    return 0;
}
`,
        output: "0u - 1 = 4294967295 (UINT_MAX = 4294967295)\nUINT_MAX + 1 = 0\n(unsigned)-1 = 4294967295 = 0xffffffff\n3000000000u = 3000000000\n",
      },
      {
        title: 'Counting down safely',
        code: c`#include <stdio.h>

int main(void) {
    int a[] = {10, 20, 30};
    unsigned n = sizeof a / sizeof a[0];
    for (unsigned i = n; i-- > 0; )
        printf("a[%u] = %d\n", i, a[i]);
    return 0;
}
`,
        output: "a[2] = 30\na[1] = 20\na[0] = 10\n",
        note: "`i >= 0` is always true for an unsigned i, so a normal count-down loop never ends; `i-- > 0` tests before decrementing.",
      },
      {
        title: 'FNV-1a hash relies on wrapping',
        code: c`#include <stdio.h>

static unsigned fnv1a(const char *s) {
    unsigned h = 2166136261u;
    for (; *s; s++) {
        h ^= (unsigned char)*s;
        h *= 16777619u;
    }
    return h;
}

int main(void) {
    const char *keys[] = {"eth0", "eth1", "vlan100"};
    for (int i = 0; i < 3; i++)
        printf("%-8s 0x%08X bucket %u\n", keys[i], fnv1a(keys[i]), fnv1a(keys[i]) % 64);
    return 0;
}
`,
        output: "eth0     0x67B19724 bucket 36\neth1     0x68B198B7 bucket 55\nvlan100  0x3BE2106F bucket 47\n",
        note: "The multiply overflows on almost every step; for `unsigned int` that is defined as reduction modulo 2^32, which is exactly what the hash wants. With `int` it would be undefined.",
      },
    ],
    behavior: [
      "Size 4, alignment 4, range 0..4294967295 (`UINT_MAX`).",
      "All arithmetic wraps modulo 2^32: `+`, `-`, `*` and `<<` never cause undefined behavior (shifting by 32 or more still does).",
      "Conversion from any integer value is defined: the value is reduced modulo 2^32.",
      "Usual arithmetic conversions: `int` op `unsigned int` is done in `unsigned int`; `long` op `unsigned int` is done in `long` (on LP64 `long` can hold every `unsigned int`).",
      "printf `%u`, `%x`/`%X`, `%o`; scanf `%u` (it also accepts a leading minus sign and negates modulo 2^32).",
    ],
    mistakes: [
      "`for (unsigned i = n - 1; i >= 0; i--)` loops forever (and with n == 0 starts at UINT_MAX). Use `for (unsigned i = n; i-- > 0; )` or a signed index.",
      "Comparing a signed value with an unsigned one: `if (len - 1 < x)` with `len == 0u` wraps to UINT_MAX. Keep both sides the same signedness, or check `len > 0` first.",
      "Printing an `unsigned` with `%d`: values above `INT_MAX` show as negative. Use `%u`.",
    ],
    related: ['type-int', 'type-integer-promotion', 'type-size-t', 'type-intn-t'],
    lessons: ['m1-signed', 'm1-overflow', 'm3-overflow', 'm3-bitwise', 'm6-limits'],
    aliases: ['unsigned', 'uint', 'UINT_MAX', '%u', 'wraparound', 'modular arithmetic'],
  },
  {
    id: 'type-long',
    name: 'long',
    cat: 'type',
    group: 'Integer types',
    syntax: 'long n = 3000000000L;\nunsigned long ul = 10UL;',
    summary: "A signed integer that is 64 bits on x86-64 Linux (LP64) but 32 bits on 64-bit Windows and on 32-bit Linux.",
    explain: [
      "Linux and macOS on 64-bit CPUs use the **LP64** data model: `int` is 32 bits, `long` and pointers are 64 bits. So on x86-64 Linux `long` is **8 bytes, 8-byte aligned**, range -9223372036854775808..9223372036854775807, and `unsigned long` goes up to 18446744073709551615. 64-bit Windows uses **LLP64**, where `long` stays 32 bits, and 32-bit Linux (ILP32) also has a 32-bit `long`.",
      "Because its width depends on the platform, use `long` where the platform's word size is the point (the Linux kernel uses `unsigned long` for addresses) and `int64_t`/`uint64_t` for values that must be exactly 64 bits, such as file formats and protocols.",
      "Constants take the suffix `L` (`3000000000L`) or `UL`; an unsuffixed decimal constant too big for `int` already becomes `long`. Print with `%ld`/`%lu`/`%lx`, scan with `%ld`/`%lu`. Signed overflow is undefined as for `int`; `unsigned long` wraps modulo 2^64.",
    ],
    examples: [
      {
        title: 'LP64 sizes and limits',
        code: c`#include <stdio.h>
#include <limits.h>

int main(void) {
    printf("int %zu, long %zu, pointer %zu\n", sizeof(int), sizeof(long), sizeof(void *));
    printf("LONG_MIN  = %ld\n", LONG_MIN);
    printf("LONG_MAX  = %ld\n", LONG_MAX);
    printf("ULONG_MAX = %lu\n", ULONG_MAX);
    int a = 100000, b = 100000;
    long ok = (long)a * b;
    printf("(long)a * b = %ld\n", ok);
    return 0;
}
`,
        output: "int 4, long 8, pointer 8\nLONG_MIN  = -9223372036854775808\nLONG_MAX  = 9223372036854775807\nULONG_MAX = 18446744073709551615\n(long)a * b = 10000000000\n",
        note: "Widen one operand before multiplying; `long bad = a * b;` would overflow in int (undefined) and only then convert.",
      },
      {
        title: 'Parse a number with strtol and check it',
        code: c`#include <errno.h>
#include <stdio.h>
#include <stdlib.h>

static void parse(const char *s) {
    char *end;
    errno = 0;
    long v = strtol(s, &end, 10);
    if (end == s || *end != '\0')
        printf("%-22s not a number\n", s);
    else if (errno == ERANGE)
        printf("%-22s out of range\n", s);
    else
        printf("%-22s %ld\n", s, v);
}

int main(void) {
    parse("9216");
    parse("12abc");
    parse("99999999999999999999");
    return 0;
}
`,
        output: "9216                   9216\n12abc                  not a number\n99999999999999999999   out of range\n",
        note: "`strtol` returns a `long`; `end` shows where parsing stopped and `errno == ERANGE` flags overflow (the value is then `LONG_MAX`).",
      },
      {
        title: 'long meets unsigned int',
        code: c`#include <stdio.h>

int main(void) {
    long l = -1;
    unsigned u = 1;
    printf("l < u: %d\n", l < u);
    printf("l + u = %ld\n", l + u);
    return 0;
}
`,
        output: "l < u: 1\nl + u = 0\n",
        note: "gcc on x86-64 Linux: `long` is 64 bits and can hold every `unsigned int`, so `u` is converted to `long` and -1 < 1 holds. Where `long` is 32 bits (Windows, 32-bit Linux) both become `unsigned long` and the comparison is false.",
      },
    ],
    behavior: [
      "x86-64 Linux: size 8, alignment 8, `LONG_MIN`..`LONG_MAX` = -2^63..2^63-1, `ULONG_MAX` = 2^64-1.",
      "Windows x64 (LLP64) and 32-bit Linux: `long` is 4 bytes. Code that stores pointers in `long` breaks on Windows; use `intptr_t`.",
      "Literal suffixes: `L`/`l` for `long`, `UL` for `unsigned long`. Prefer uppercase `L` — `1l` looks like `11`.",
      "On LP64, `long` and `long long` have the same size and range but are distinct types (matters for `_Generic`, format strings and pointer compatibility).",
      "printf `%ld`, `%lu`, `%lx`; scanf `%ld`, `%lu`. `strtol`/`strtoul` parse into `long`/`unsigned long`.",
    ],
    mistakes: [
      "Printing a `long` with `%d`: undefined behavior and wrong output for large values (gcc -Wformat warns). Use `%ld`.",
      "Assuming `long` is 64 bits in portable code: it is 32 bits on Windows. Use `int64_t` (`PRId64`) when the width matters.",
      "Writing `long x = a * b;` with `int` operands and expecting 64-bit math. Convert first: `(long)a * b`.",
    ],
    related: ['type-int', 'type-long-long', 'type-intn-t', 'type-intptr-t'],
    lessons: ['m3-vars', 'm6-limits', 'm3-fixedwidth', 'm2-isa', 'm4-abi'],
    aliases: ['long int', 'unsigned long', 'LP64', 'LLP64', '%ld', '%lu', 'LONG_MAX'],
  },
  {
    id: 'type-long-long',
    name: 'long long',
    cat: 'type',
    group: 'Integer types',
    syntax: 'long long big = 9000000000LL;\nunsigned long long ull = 1ULL << 63;',
    summary: "A signed integer of at least 64 bits (exactly 64 on all mainstream platforms), with the LL / ULL literal suffixes and %lld / %llu formats.",
    explain: [
      "`long long` was added in C99 to guarantee a 64-bit type everywhere, including platforms where `long` is 32 bits. On x86-64 Linux it is **8 bytes, 8-byte aligned**, range -9223372036854775808..9223372036854775807; `unsigned long long` covers 0..18446744073709551615.",
      "Literals use `LL` / `ULL` (`1ULL << 63`). The suffix matters for shifts: `1 << 40` shifts an `int` and is undefined, while `1ULL << 40` is 1099511627776.",
      "printf and scanf use `%lld`, `%llu`, `%llx`. On LP64 Linux `long` and `long long` have identical representation but are different types, which is why `int64_t` (a `long` on Linux) needs `PRId64` rather than a hard-coded `%lld` in portable code.",
    ],
    examples: [
      {
        title: 'Reading and printing 64-bit values',
        code: c`#include <stdio.h>
#include <limits.h>

int main(void) {
    long long v;
    if (scanf("%lld", &v) != 1)
        return 1;
    printf("read %lld, doubled %lld\n", v, v * 2);
    printf("LLONG_MAX  = %lld\n", LLONG_MAX);
    printf("ULLONG_MAX = %llu\n", ULLONG_MAX);
    printf("1ULL << 40 = %llu\n", 1ULL << 40);
    return 0;
}
`,
        stdin: "123456789012\n",
        output: "read 123456789012, doubled 246913578024\nLLONG_MAX  = 9223372036854775807\nULLONG_MAX = 18446744073709551615\n1ULL << 40 = 1099511627776\n",
      },
      {
        title: 'Byte counters beyond 4 GiB',
        code: c`#include <stdio.h>

int main(void) {
    long long rx = 0;
    long long pkt = 1500;
    for (int i = 0; i < 4000000; i++)
        rx += pkt;
    printf("rx bytes %lld\n", rx);
    printf("rx GiB   %.2f\n", rx / (1024.0 * 1024 * 1024));
    printf("10 GiB = %lld\n", 10LL * 1024 * 1024 * 1024);
    return 0;
}
`,
        output: "rx bytes 6000000000\nrx GiB   5.59\n10 GiB = 10737418240\n",
        note: "6000000000 does not fit in 32 bits. `10LL * 1024 * ...` keeps the whole product in `long long`; without the suffix the constant expression would overflow `int`.",
      },
      {
        title: 'strtoll detects out-of-range input',
        code: c`#include <errno.h>
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    char buf[64];
    while (scanf("%63s", buf) == 1) {
        errno = 0;
        long long v = strtoll(buf, NULL, 10);
        if (errno == ERANGE)
            printf("%s: out of range, got %lld\n", buf, v);
        else
            printf("%s: %lld\n", buf, v);
    }
    return 0;
}
`,
        output: "9223372036854775807: 9223372036854775807\n9223372036854775808: out of range, got 9223372036854775807\n-9223372036854775809: out of range, got -9223372036854775808\n",
        stdin: "9223372036854775807 9223372036854775808 -9223372036854775809\n",
        note: "Unlike `scanf(\"%lld\")`, whose behavior on overflow is undefined, `strtoll` clamps to `LLONG_MAX` or `LLONG_MIN` and sets `errno`.",
      },
    ],
    behavior: [
      "Size 8, alignment 8 on x86-64 (4-byte aligned inside structs on 32-bit x86 Linux).",
      "Range: `LLONG_MIN` = -9223372036854775808, `LLONG_MAX` = 9223372036854775807, `ULLONG_MAX` = 18446744073709551615.",
      "Signed overflow is undefined; `unsigned long long` wraps modulo 2^64.",
      "Literal suffixes `LL`/`ll` and `ULL`; mixed case like `lL` is not allowed.",
      "printf `%lld`/`%llu`/`%llx`; scanf `%lld`/`%llu`; parse with `strtoll`/`strtoull`.",
    ],
    mistakes: [
      "Shifting an `int` constant past 31 bits: `1 << 40` is undefined. Write `1ULL << 40`.",
      "Using `%ld` for a `long long` or `%lld` for an `int64_t`: works by luck on x86-64 Linux but gcc -Wformat warns and it is wrong elsewhere. Match the type, or use `PRId64` for `int64_t`.",
      "Forgetting the suffix on a large hex mask in an expression with `int`s, so the arithmetic happens at 32 bits. Suffix the constant (`0xFFFFFFFFFULL`) or cast an operand.",
    ],
    related: ['type-long', 'type-intn-t', 'type-intmax-t', 'type-int'],
    lessons: ['m3-vars', 'm6-limits', 'm3-literals', 'm6-format'],
    aliases: ['long long int', 'unsigned long long', 'LL', 'ULL', '%lld', '%llu', 'int64'],
  },
  {
    id: 'type-bool',
    name: 'bool',
    cat: 'type',
    group: 'Integer types',
    syntax: '#include <stdbool.h>\nbool done = false;',
    summary: "The boolean type: _Bool is a one-byte unsigned integer that can only hold 0 or 1; <stdbool.h> spells it bool with true and false.",
    explain: [
      "C99 added the keyword `_Bool`. `<stdbool.h>` defines the macros `bool` (= `_Bool`), `true` (= 1) and `false` (= 0). (C23 makes `bool`, `true` and `false` real keywords.) On x86-64 Linux `sizeof(bool)` is 1 and its alignment is 1.",
      "The special rule is in **conversion**: any scalar value converts to `_Bool` as `value != 0`. So `bool b = 256;` gives 1, whereas `unsigned char c = 256;` gives 0 (256 mod 256). A pointer converts to `true` when it is not null.",
      "`true` and `false` are plain `int` constants, and a `bool` promotes to `int` in arithmetic (`true + true` is 2). There is no printf specifier for `bool`: print it with `%d`, or as text with `b ? \"true\" : \"false\"`. To scan one, read an `int` and convert.",
    ],
    examples: [
      {
        title: 'Conversion to bool means \"not zero\"',
        code: c`#include <stdio.h>
#include <stdbool.h>

int main(void) {
    int n = 256;
    bool b = n;
    unsigned char c = (unsigned char)n;
    printf("sizeof(bool) = %zu\n", sizeof(bool));
    printf("bool from 256: %d\n", b);
    printf("unsigned char from 256: %d\n", c);
    printf("true + true = %d\n", true + true);
    printf("%s\n", b ? "true" : "false");
    return 0;
}
`,
        output: "sizeof(bool) = 1\nbool from 256: 1\nunsigned char from 256: 0\ntrue + true = 2\ntrue\n",
      },
      {
        title: 'Predicates return bool',
        code: c`#include <stdio.h>
#include <stdbool.h>

static bool is_power_of_two(unsigned x) {
    return x != 0 && (x & (x - 1)) == 0;
}

int main(void) {
    unsigned v[] = {0, 1, 6, 64, 100, 1024};
    for (int i = 0; i < 6; i++)
        printf("%u: %s\n", v[i], is_power_of_two(v[i]) ? "yes" : "no");
    return 0;
}
`,
        output: "0: no\n1: yes\n6: no\n64: yes\n100: no\n1024: yes\n",
      },
      {
        title: 'bool versus a byte for a bit test',
        code: c`#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

int main(void) {
    unsigned flags = 0x100;
    uint8_t as_byte = flags & 0x100;
    bool as_bool = flags & 0x100;
    printf("uint8_t: %d\n", as_byte);
    printf("bool:    %d\n", as_bool);
    return 0;
}
`,
        output: "uint8_t: 0\nbool:    1\n",
        note: "The test yields 256. Stored in a `uint8_t` it is reduced modulo 256 to 0, so the set flag reads as false. Conversion to `bool` compares with zero instead, giving 1.",
      },
    ],
    behavior: [
      "Size 1, alignment 1 on x86-64 Linux; only the values 0 and 1 are valid.",
      "Converting any scalar (integer, floating, pointer) to `_Bool` yields 0 if it compares equal to 0, else 1. `(bool)0.5` is 1, while `(int)0.5` is 0.",
      "`true` and `false` are `int` constants 1 and 0; comparison and logical operators (`==`, `<`, `&&`, `!`) already yield `int` 0 or 1.",
      "No format specifier of its own: `%d` prints 0/1 (bool promotes to int).",
      "Writing a byte other than 0 or 1 into a `bool` through a pointer or union produces an invalid value; reading it is undefined.",
    ],
    mistakes: [
      "Comparing with `true`: `if (flags & MASK == true)` both misparses (`==` binds tighter than `&`) and fails when the masked value is 4. Write `if (flags & MASK)`.",
      "Using `bool` without including `<stdbool.h>` in C17: it is not a keyword before C23. Include the header (or write `_Bool`).",
      "`scanf(\"%d\", &flag)` with a `bool flag` writes 4 bytes into 1. Scan into an `int` and assign.",
    ],
    related: ['type-int', 'type-integer-promotion', 'type-char'],
    lessons: ['m3-logic', 'm6-stdint', 'm3-if'],
    aliases: ['_Bool', 'boolean', 'true', 'false', 'stdbool.h'],
  },

  // ───────────────────────────── Floating-point types ─────────────────────────────
  {
    id: 'type-float',
    name: 'float',
    cat: 'type',
    group: 'Floating-point types',
    syntax: 'float f = 1.5f;',
    summary: "IEEE 754 binary32: 4 bytes, 24-bit significand (about 7 decimal digits), range about ±3.4e38.",
    explain: [
      "A `float` is stored as **IEEE 754 binary32**: 1 sign bit, 8 exponent bits (bias 127) and 23 stored fraction bits with an implicit leading 1, giving a **24-bit significand** — about 6-7 significant decimal digits (`FLT_DIG` is 6). It is 4 bytes, 4-byte aligned. `1.5f` is sign 0, exponent 127, fraction .1 → bits `0x3FC00000`.",
      "Every integer up to 2^24 = 16777216 is exact; beyond that, gaps appear: **16777217 rounds to 16777216**. Decimal fractions like 0.1 are not representable, so `0.1f` is really 0.100000001490116... Errors accumulate quickly in sums; use `double` unless memory or SIMD throughput matters.",
      "A constant like `1.5` is a `double`; add the **`f` suffix** for a `float` constant. In variadic calls (`printf`) a `float` is promoted to `double`, so printf uses **`%f`, `%e`, `%g`** for both; but **scanf needs `%f` for `float *` and `%lf` for `double *`**. Converting a `float` to an integer truncates toward zero; if the truncated value does not fit, the behavior is undefined.",
    ],
    examples: [
      {
        title: 'Bits, precision and the 2^24 limit',
        code: c`#include <stdio.h>
#include <float.h>
#include <string.h>
#include <stdint.h>
#include <inttypes.h>

int main(void) {
    float x = 1.5f;
    uint32_t bits;
    memcpy(&bits, &x, sizeof bits);
    printf("1.5f bits = 0x%08" PRIX32 "\n", bits);
    float big = 16777217;
    printf("16777217 as float = %.1f\n", big);
    printf("0.1f = %.10f\n", 0.1f);
    printf("FLT_DIG = %d, FLT_EPSILON = %g, FLT_MAX = %g\n", FLT_DIG, FLT_EPSILON, FLT_MAX);
    return 0;
}
`,
        output: "1.5f bits = 0x3FC00000\n16777217 as float = 16777216.0\n0.1f = 0.1000000015\nFLT_DIG = 6, FLT_EPSILON = 1.19209e-07, FLT_MAX = 3.40282e+38\n",
        note: "memcpy is the defined way to view a float's bits. 16777217 needs 25 significant bits, so it rounds to the nearest even value, 16777216.",
      },
      {
        title: 'Rounding error accumulates',
        code: c`#include <stdio.h>

int main(void) {
    float f = 0.0f;
    double d = 0.0;
    for (int i = 0; i < 10; i++) {
        f += 0.1f;
        d += 0.1;
    }
    printf("float  sum = %.9g\n", f);
    printf("double sum = %.17g\n", d);
    printf("(int)2.99f = %d, (int)-2.99f = %d\n", (int)2.99f, (int)-2.99f);
    return 0;
}
`,
        output: "float  sum = 1.00000012\ndouble sum = 0.99999999999999989\n(int)2.99f = 2, (int)-2.99f = -2\n",
        note: "Neither sum is exactly 1. Conversion to int truncates toward zero, it does not round.",
      },
      {
        title: 'Declare, compute and print floats',
        code: c`#include <float.h>
#include <stdio.h>

int main(void) {
    float volts = 3.3f;
    float amps = 0.25f;
    printf("sizeof(float) = %zu, FLT_DIG = %d\n", sizeof(float), FLT_DIG);
    printf("power = %.3f W\n", volts * amps);
    printf("%f %e\n", volts, amps);
    return 0;
}
`,
        output: "sizeof(float) = 4, FLT_DIG = 6\npower = 0.825 W\n3.300000 2.500000e-01\n",
        note: "The `f` suffix makes a `float` constant (plain `3.3` is a `double`). `printf` receives floats promoted to `double`, so `%f` is right for both.",
      },
    ],
    behavior: [
      "Size 4, alignment 4. `FLT_MIN` = 1.17549e-38 (smallest normal), `FLT_MAX` = 3.40282e+38, `FLT_EPSILON` = 2^-23 ≈ 1.19209e-07, `FLT_MANT_DIG` = 24.",
      "On x86-64 float arithmetic is done in SSE registers at true single precision (`FLT_EVAL_METHOD` is 0).",
      "Overflow gives ±infinity, 0/0 and similar give NaN — no trap by default. NaN compares unequal to everything, including itself.",
      "float → integer truncates toward zero; out of range (including NaN and infinity) is undefined behavior. integer → float rounds to nearest when the value has more than 24 significant bits.",
      "Literal: `1.5f`, `1e-3f`, `0x1.8p0f`. printf `%f`/`%e`/`%g`/`%a` (float is promoted to double); scanf `%f`.",
    ],
    mistakes: [
      "`scanf(\"%lf\", &f)` with a `float f` writes 8 bytes into 4. For `float` use `%f`; `%lf` is for `double`.",
      "Testing `if (x == 0.1f * 3)` or similar exact equality after arithmetic. Compare with a tolerance: `fabsf(a - b) <= 1e-6f * fabsf(b)`.",
      "Using `float` for money or large counters: above 16777216 increments are lost. Use integers (cents) or `double`.",
      "Writing `float x = 1 / 3;` and getting 0: the division is integer. Write `1.0f / 3`.",
    ],
    related: ['type-double', 'type-long-double', 'type-integer-promotion', 'type-union'],
    lessons: ['m1-float', 'm3-conversions', 'm6-limits', 'm6-math'],
    aliases: ['single precision', 'binary32', 'IEEE 754', 'FLT_MAX', 'FLT_EPSILON', '%f', 'floating point'],
  },
  {
    id: 'type-double',
    name: 'double',
    cat: 'type',
    group: 'Floating-point types',
    syntax: 'double d = 3.14;',
    summary: "IEEE 754 binary64: 8 bytes, 53-bit significand (15-17 significant decimal digits), the default floating-point type in C.",
    explain: [
      "A `double` is **IEEE 754 binary64**: 1 sign bit, 11 exponent bits (bias 1023), 52 stored fraction bits plus an implicit 1 — a **53-bit significand**. It is 8 bytes, 8-byte aligned, and stored little-endian; `1.0` has the bits `0x3FF0000000000000`. Unsuffixed floating constants (`3.14`, `1e9`) are `double`, and `<math.h>` functions work on `double`.",
      "Integers up to 2^53 = 9007199254740992 are exact. `DBL_DIG` is 15 (decimal → double → decimal round-trips 15 digits) and 17 significant digits always identify a double uniquely, so print with **`%.17g`** to see the stored value. `0.1 + 0.2` is 0.30000000000000004 because neither 0.1 nor 0.2 is exact in binary.",
      "printf uses `%f`, `%e`, `%g`, `%a` (`%lf` is accepted and means the same); **scanf must use `%lf`**. Conversion to an integer type truncates toward zero, and is undefined if the result does not fit. Floating overflow produces infinity and invalid operations produce NaN; they do not trap.",
    ],
    examples: [
      {
        title: '0.1 + 0.2 and the bits of a double',
        code: c`#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <inttypes.h>

int main(void) {
    double a = 0.1, b = 0.2;
    printf("0.1       = %.17g\n", a);
    printf("0.1 + 0.2 = %.17g\n", a + b);
    printf("equal to 0.3? %s\n", a + b == 0.3 ? "yes" : "no");
    double one = 1.0;
    uint64_t bits;
    memcpy(&bits, &one, sizeof bits);
    printf("1.0 bits  = 0x%016" PRIX64 "\n", bits);
    printf("2^53 + 1  = %.0f\n", 9007199254740993.0);
    return 0;
}
`,
        output: "0.1       = 0.10000000000000001\n0.1 + 0.2 = 0.30000000000000004\nequal to 0.3? no\n1.0 bits  = 0x3FF0000000000000\n2^53 + 1  = 9007199254740992\n",
        note: "9007199254740993 needs 54 significant bits; the nearest double is 9007199254740992.",
      },
      {
        title: 'Reading doubles and comparing with a tolerance',
        code: c`#include <stdio.h>

int main(void) {
    double x, y;
    if (scanf("%lf %lf", &x, &y) != 2)
        return 1;
    double diff = x * 3 - y;
    if (diff < 0)
        diff = -diff;
    printf("x = %g, y = %g, x * 3 = %.17g\n", x, y, x * 3);
    printf("x * 3 == y: %d, close: %d\n", x * 3 == y, diff < 1e-9);
    return 0;
}
`,
        stdin: "0.1 0.3\n",
        output: "x = 0.1, y = 0.3, x * 3 = 0.30000000000000004\nx * 3 == y: 0, close: 1\n",
        note: "scanf needs %lf for double. Exact equality fails; a tolerance test succeeds.",
      },
      {
        title: 'Arithmetic and printf formats',
        code: c`#include <stdio.h>

int main(void) {
    double rtt_ms = 12.5, samples = 3;
    double avg = (rtt_ms + 11.0 + 14.25) / samples;
    printf("%f\n", avg);
    printf("%.2f\n", avg);
    printf("%e\n", avg);
    printf("%g %g\n", avg, 1e20);
    return 0;
}
`,
        output: "12.583333\n12.58\n1.258333e+01\n12.5833 1e+20\n",
        note: "`%f` prints 6 decimals by default, `%.2f` rounds to 2, `%e` uses an exponent, and `%g` picks the shorter of the two.",
      },
    ],
    behavior: [
      "Size 8, alignment 8. `DBL_MIN` ≈ 2.22507e-308 (smallest normal), `DBL_MAX` ≈ 1.79769e+308, `DBL_EPSILON` = 2^-52 ≈ 2.22045e-16, `DBL_MANT_DIG` = 53.",
      "x86-64 computes `double` in SSE2 registers at exactly 64-bit precision, so results are reproducible (unlike 32-bit x87 code).",
      "Division by zero gives ±inf (or NaN for 0.0/0.0); `x != x` is true only for NaN. Use `isnan`/`isinf` from `<math.h>`.",
      "double → integer truncates toward zero; out-of-range is undefined (x86-64 typically yields `INT_MIN`, but do not rely on it). integer → double is exact up to 2^53, then rounds to nearest even.",
      "printf `%f` (6 decimals), `%e`, `%g`, `%.17g` for full precision, `%a` for exact hex; scanf `%lf`.",
    ],
    mistakes: [
      "`scanf(\"%f\", &d)` with a `double d`: writes a float's 4 bytes into an 8-byte double. Use `%lf`.",
      "Comparing with `==` after arithmetic. Compare `fabs(a - b) <= eps * fabs(b)` with a tolerance suited to the magnitudes.",
      "Printing with `%f` and concluding the value is exact: `%f` rounds to 6 decimals. Use `%.17g` to see what is stored.",
      "Forgetting `-lm` when calling `sqrt`, `pow`, etc. with non-constant arguments. Link with `-lm`.",
    ],
    related: ['type-float', 'type-long-double', 'type-integer-promotion'],
    lessons: ['m1-float', 'm3-conversions', 'm6-limits', 'm6-math', 'm6-format'],
    aliases: ['double precision', 'binary64', 'IEEE 754', 'DBL_MAX', 'DBL_EPSILON', '%lf', '%g', '0.1 + 0.2'],
  },
  {
    id: 'type-long-double',
    name: 'long double',
    cat: 'type',
    group: 'Floating-point types',
    syntax: 'long double x = 1.5L;',
    summary: "On x86-64 Linux, the x87 80-bit extended format (64-bit significand) stored in 16 bytes; use the L suffix and %Lf.",
    explain: [
      "C only requires `long double` to be at least as precise as `double`. On **x86-64 Linux** gcc uses the **x87 80-bit extended precision** format: 1 sign bit, 15 exponent bits (bias 16383) and a **64-bit significand with an explicit integer bit** (`LDBL_MANT_DIG` = 64, about 18 decimal digits). The 10 meaningful bytes are padded to **`sizeof` 16 with 16-byte alignment**; the last 6 bytes are unused.",
      "Other platforms differ: on **AArch64 Linux** it is IEEE binary128 (quad precision, done in software), and on **Windows (MSVC)** it is the same as `double`. Code that depends on its exact precision is not portable.",
      "Constants need the **`L` suffix** (`0.1L`) — `0.1` without it is a `double` and only has double's precision even after conversion. printf and scanf both use **`%Lf`, `%Le`, `%Lg`**. Arithmetic runs on the x87 FPU, which is much slower than SSE `double` arithmetic.",
    ],
    examples: [
      {
        title: 'Size, precision and the 10 significant bytes',
        code: c`#include <stdio.h>
#include <float.h>

int main(void) {
    long double one = 1.0L;
    const unsigned char *p = (const unsigned char *)&one;
    printf("sizeof = %zu, align = %zu\n", sizeof(long double), _Alignof(long double));
    printf("LDBL_MANT_DIG = %d, LDBL_DIG = %d\n", LDBL_MANT_DIG, LDBL_DIG);
    printf("1.0L bytes:");
    for (int i = 0; i < 10; i++)
        printf(" %02x", p[i]);
    printf("\n");
    printf("0.1L = %.25Lf\n", 0.1L);
    printf("0.1  = %.25f\n", 0.1);
    return 0;
}
`,
        output: "sizeof = 16, align = 16\nLDBL_MANT_DIG = 64, LDBL_DIG = 18\n1.0L bytes: 00 00 00 00 00 00 00 80 ff 3f\n0.1L = 0.1000000000000000000013553\n0.1  = 0.1000000000000000055511151\n",
        note: "The significand 0x8000000000000000 has its integer bit set explicitly; the exponent 0x3FFF is the bias 16383. The remaining 6 bytes are padding and are not printed.",
      },
      {
        title: 'The L suffix and %Lf',
        code: c`#include <float.h>
#include <stdio.h>

int main(void) {
    long double third = 1.0L / 3;
    double d = 1.0 / 3;
    printf("double:      %.20f\n", d);
    printf("long double: %.20Lf\n", third);
    printf("LDBL_DIG = %d, DBL_DIG = %d\n", LDBL_DIG, DBL_DIG);
    return 0;
}
`,
        output: "double:      0.33333333333333331483\nlong double: 0.33333333333333333334\nLDBL_DIG = 18, DBL_DIG = 15\n",
        note: "gcc on x86-64 Linux: `long double` is the 80-bit x87 format with about 18 significant decimal digits. Use the `L` suffix on constants and `%Lf` in printf.",
      },
      {
        title: 'A longer accumulator loses less',
        code: c`#include <stdio.h>

int main(void) {
    float f = 0;
    double d = 0;
    long double ld = 0;
    for (int i = 0; i < 100000; i++) {
        f += 0.1f;
        d += 0.1;
        ld += 0.1L;
    }
    printf("float       %.10f\n", f);
    printf("double      %.10f\n", d);
    printf("long double %.10Lf\n", ld);
    return 0;
}
`,
        output: "float       9998.5566406250\ndouble      10000.0000000188\nlong double 10000.0000000000\n",
        note: "The exact answer is 10000. Each addition rounds to the precision of the accumulator, so the error shrinks as the type grows. gcc on x86-64 Linux.",
      },
    ],
    behavior: [
      "x86-64 Linux: size 16, alignment 16, 80-bit x87 extended format; `LDBL_MANT_DIG` = 64, `LDBL_DIG` = 18, `LDBL_MAX` ≈ 1.18973e+4932, `LDBL_EPSILON` = 2^-63 ≈ 1.0842e-19.",
      "AArch64 Linux: IEEE binary128 (113-bit significand). MSVC on Windows: identical to `double`.",
      "The 6 padding bytes have unspecified contents, so `memcmp` of two equal `long double`s may fail.",
      "Literal suffix `L` (`1.5L`); printf and scanf `%Lf`, `%Le`, `%Lg`; `<math.h>` functions with an `l` suffix (`sqrtl`, `fabsl`).",
      "Passed and returned on the x87 stack or in memory under the System V ABI, not in SSE registers.",
    ],
    mistakes: [
      "Printing with `%f` or `%lf`: `long double` needs `%Lf` (capital L). gcc -Wformat warns.",
      "Writing `long double x = 0.1;` and expecting extra precision: the constant was already rounded to double. Write `0.1L`.",
      "Using `long double` for speed or for portable extra precision: it is slow on x86-64 and is only a `double` on Windows.",
    ],
    related: ['type-double', 'type-float'],
    lessons: ['m1-float', 'm6-limits', 'm6-format'],
    aliases: ['extended precision', 'x87', '80-bit', '%Lf', 'LDBL_MAX', 'binary128'],
  },

  // ───────────────────────────── Fixed-width and size types ─────────────────────────────
  {
    id: 'type-size-t',
    name: 'size_t',
    cat: 'type',
    group: 'Fixed-width and size types',
    syntax: '#include <stddef.h>\nsize_t n = sizeof buf;',
    summary: "The unsigned integer type of sizeof and of object sizes and counts; unsigned long (64 bits) on x86-64 Linux, printed with %zu.",
    explain: [
      "`size_t` is the type produced by `sizeof` and `_Alignof`, taken by `malloc`, `memcpy`, `strlen` and friends, and the natural type for array indexes and byte counts. It is defined in `<stddef.h>` (and also `<stdio.h>`, `<stdlib.h>`, `<string.h>`). On x86-64 Linux it is a typedef for **`unsigned long`**: 8 bytes, 0..`SIZE_MAX` = 18446744073709551615.",
      "Because it is **unsigned**, `size_t` arithmetic wraps: `0 - 1` is `SIZE_MAX`. A subtraction like `strlen(a) - strlen(b)` is never negative, and a count-down loop with `i >= 0` never ends.",
      "Print with **`%zu`** (`%zx` for hex) and scan with `%zu`. Do not use `%d`, `%u` or `%lu` — the last happens to work on Linux but not on 64-bit Windows, where `size_t` is `unsigned long long`.",
    ],
    examples: [
      {
        title: 'sizeof, strlen and %zu',
        code: c`#include <stdio.h>
#include <stdint.h>
#include <string.h>

int main(void) {
    const char *s = "router";
    double samples[12];
    size_t len = strlen(s);
    printf("strlen = %zu\n", len);
    printf("sizeof samples = %zu, count = %zu\n", sizeof samples, sizeof samples / sizeof samples[0]);
    printf("sizeof(size_t) = %zu, SIZE_MAX = %zu\n", sizeof(size_t), SIZE_MAX);
    size_t zero = 0;
    printf("zero - 1 = %zu\n", zero - 1);
    return 0;
}
`,
        output: "strlen = 6\nsizeof samples = 96, count = 12\nsizeof(size_t) = 8, SIZE_MAX = 18446744073709551615\nzero - 1 = 18446744073709551615\n",
      },
      {
        title: 'Subtracting sizes safely',
        code: c`#include <stdio.h>
#include <string.h>

int main(void) {
    const char *a = "eth0", *b = "Ethernet0";
    size_t la = strlen(a), lb = strlen(b);
    printf("la - lb wraps to %zu\n", la - lb);
    if (la < lb)
        printf("b is longer by %zu\n", lb - la);
    for (size_t i = la; i-- > 0; )
        putchar(a[i]);
    putchar('\n');
    return 0;
}
`,
        output: "la - lb wraps to 18446744073709551611\nb is longer by 5\n0hte\n",
        note: "Compare first, then subtract the smaller from the larger.",
      },
      {
        title: 'Duplicate a string with size_t lengths',
        code: c`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static char *dup_str(const char *s) {
    size_t len = strlen(s);
    char *copy = malloc(len + 1);
    if (copy)
        memcpy(copy, s, len + 1);
    return copy;
}

int main(void) {
    char *name = dup_str("PortChannel0001");
    if (!name)
        return 1;
    printf("%s (%zu chars, %zu bytes allocated)\n", name, strlen(name), strlen(name) + 1);
    free(name);
    return 0;
}
`,
        output: "PortChannel0001 (15 chars, 16 bytes allocated)\n",
        note: "`strlen`, `malloc` and `memcpy` all use `size_t`, so keeping lengths in `size_t` avoids conversions and sign problems.",
      },
    ],
    behavior: [
      "x86-64 Linux: `unsigned long`, size 8, alignment 8, `SIZE_MAX` = 2^64-1 (from `<stdint.h>`). On 32-bit Linux it is `unsigned int` (32 bits).",
      "`sizeof` expressions have type `size_t` and are evaluated at compile time (except for variable-length arrays).",
      "Arithmetic wraps modulo 2^64; there is no negative `size_t`.",
      "printf `%zu`/`%zx`, scanf `%zu`. The signed counterpart for printf is `%zd` (`ssize_t` on POSIX).",
      "No object can be larger than `SIZE_MAX` bytes; `PTRDIFF_MAX` (2^63-1) is the practical limit for arrays you subtract pointers in.",
    ],
    mistakes: [
      "`printf(\"%d\", sizeof x)` is undefined (8-byte argument, `int` format) and gcc warns. Use `%zu`.",
      "`if (strlen(a) - strlen(b) > 0)` is true whenever the lengths differ. Compare directly: `if (strlen(a) > strlen(b))`.",
      "`for (size_t i = n - 1; i >= 0; i--)` never terminates. Use `for (size_t i = n; i-- > 0; )`.",
      "Storing a size in `int` and then passing a negative value to `malloc` or `memcpy`: it converts to a huge `size_t`. Keep sizes in `size_t` end to end and validate input first.",
    ],
    related: ['type-ssize-t', 'type-ptrdiff-t', 'type-unsigned-int', 'type-array'],
    lessons: ['m6-stdint', 'm3-vars', 'm6-format', 'm3-strings'],
    aliases: ['size_t', '%zu', 'SIZE_MAX', 'sizeof result', 'stddef.h'],
  },
  {
    id: 'type-ssize-t',
    name: 'ssize_t',
    cat: 'type',
    group: 'Fixed-width and size types',
    syntax: '#include <sys/types.h>\nssize_t n = read(fd, buf, sizeof buf);',
    summary: "POSIX signed counterpart of size_t (long on x86-64 Linux), returned by read and write so that -1 can signal an error.",
    explain: [
      "`ssize_t` is not part of ISO C; it comes from **POSIX** (`<sys/types.h>`, also exposed by `<unistd.h>`). On x86-64 Linux it is a typedef for **`long`**: 8 bytes, range -1..`SSIZE_MAX` is all that POSIX promises, but in practice -2^63..2^63-1.",
      "It exists so that byte-count functions can return either a count or **-1 with `errno` set**: `read`, `write`, `recv`, `send`, `getline`, `readlink`. A `read` returning 0 means end of file. Always store the result in an `ssize_t`; putting it in a `size_t` turns -1 into 18446744073709551615.",
      "Print with **`%zd`** and compare against 0 before converting to `size_t`. With `-std=c17` define `_POSIX_C_SOURCE` (e.g. `200809L`) before any include so that POSIX declarations are visible.",
    ],
    examples: [
      {
        title: 'read() returns a count, 0 at EOF, or -1',
        code: c`#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <limits.h>
#include <unistd.h>

int main(void) {
    char buf[64];
    ssize_t n = read(STDIN_FILENO, buf, sizeof buf);
    if (n < 0) {
        perror("read");
        return 1;
    }
    printf("first read: %zd bytes\n", n);
    n = read(STDIN_FILENO, buf, sizeof buf);
    printf("second read: %zd (end of file)\n", n);
    printf("sizeof(ssize_t) = %zu, SSIZE_MAX = %zd\n", sizeof(ssize_t), (ssize_t)SSIZE_MAX);
    return 0;
}
`,
        stdin: "abc",
        output: "first read: 3 bytes\nsecond read: 0 (end of file)\nsizeof(ssize_t) = 8, SSIZE_MAX = 9223372036854775807\n",
      },
      {
        title: 'Write everything, even after a partial write',
        code: c`#define _POSIX_C_SOURCE 200809L
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

static int write_all(int fd, const char *buf, size_t len) {
    while (len > 0) {
        ssize_t n = write(fd, buf, len);
        if (n < 0)
            return -1;
        buf += n;
        len -= (size_t)n;
    }
    return 0;
}

int main(void) {
    int fd = open("state.txt", O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (fd < 0 || write_all(fd, "link up\n", 8) != 0)
        return 1;
    printf("file size %lld\n", (long long)lseek(fd, 0, SEEK_END));
    close(fd);
    return 0;
}
`,
        output: "file size 8\n",
        note: "`write` may write fewer bytes than asked (pipes, sockets, signals). The signed `ssize_t` lets it report -1; after that check the count is converted to `size_t` to advance.",
      },
      {
        title: 'Check for -1 before treating the count as a size',
        code: c`#define _POSIX_C_SOURCE 200809L
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    char buf[16];
    ssize_t n = read(-1, buf, sizeof buf);
    printf("n = %zd, errno = %s\n", n, strerror(errno));
    printf("as size_t: %zu\n", (size_t)n);
    if (n < 0)
        printf("error handled before use\n");
    return 0;
}
`,
        output: "n = -1, errno = Bad file descriptor\nas size_t: 18446744073709551615\nerror handled before use\n",
        note: "Assigning the result straight to a `size_t` turns -1 into 18446744073709551615, which then looks like a huge successful read.",
      },
    ],
    behavior: [
      "x86-64 Linux: `long`, size 8, alignment 8; `SSIZE_MAX` (from `<limits.h>` with POSIX enabled) = 9223372036854775807.",
      "Returned by `read`/`write`/`recv`/`send`/`getline`: >0 is a byte count (possibly short), 0 is EOF (for read), -1 is an error with `errno` set.",
      "printf `%zd`; there is no standard scanf use for it.",
      "Not in ISO C: compile with POSIX feature macros (`_POSIX_C_SOURCE`, or `-std=gnu17`) to get it.",
    ],
    mistakes: [
      "`size_t n = read(...); if (n < 0)` — the test is always false. Store the result in `ssize_t`.",
      "Treating a short read or write as an error or as complete: `write` may write fewer bytes than asked. Loop until all bytes are transferred.",
      "Printing with `%d` or `%ld` by habit; `%zd` matches `ssize_t` on every POSIX platform.",
    ],
    related: ['type-size-t', 'type-ptrdiff-t', 'type-long'],
    lessons: ['m9-fileio', 'm6-stdint', 'm6-format'],
    aliases: ['ssize_t', '%zd', 'SSIZE_MAX', 'read return value', 'signed size'],
  },
  {
    id: 'type-ptrdiff-t',
    name: 'ptrdiff_t',
    cat: 'type',
    group: 'Fixed-width and size types',
    syntax: '#include <stddef.h>\nptrdiff_t d = p - q;',
    summary: "The signed integer type of the difference between two pointers, counted in elements; long on x86-64 Linux, printed with %td.",
    explain: [
      "Subtracting two pointers into the same array gives the number of **elements** between them, as a `ptrdiff_t` (from `<stddef.h>`). On x86-64 Linux it is **`long`**: 8 bytes, range `PTRDIFF_MIN`..`PTRDIFF_MAX` = -2^63..2^63-1 (`<stdint.h>`).",
      "The result is scaled by the element size: for `int *p, *q` 5 elements apart, `p - q` is 5 even though the addresses differ by 20 bytes. Cast to `char *` to get bytes. Subtracting pointers into **different** objects is undefined.",
      "Print with **`%td`**. A common use is turning a search result back into an index, e.g. `strchr(s, ':') - s`.",
    ],
    examples: [
      {
        title: 'Element and byte distances',
        code: c`#include <stdio.h>
#include <stddef.h>
#include <string.h>

int main(void) {
    int a[10] = {0};
    int *p = &a[7], *q = &a[2];
    printf("p - q = %td, q - p = %td\n", p - q, q - p);
    printf("bytes apart = %td\n", (char *)p - (char *)q);
    const char *s = "Ethernet4:up";
    const char *colon = strchr(s, ':');
    ptrdiff_t idx = colon - s;
    printf("':' at index %td, name = %.*s\n", idx, (int)idx, s);
    return 0;
}
`,
        output: "p - q = 5, q - p = -5\nbytes apart = 20\n':' at index 9, name = Ethernet4\n",
      },
      {
        title: 'Remaining space in an output buffer',
        code: c`#include <stddef.h>
#include <stdio.h>

int main(void) {
    char out[24];
    char *cur = out, *end = out + sizeof out;
    const char *names[] = {"eth0", "eth1", "eth2", "eth3", "eth4"};
    for (int i = 0; i < 5; i++) {
        ptrdiff_t room = end - cur;
        int n = snprintf(cur, (size_t)room, "%s,", names[i]);
        if (n >= room) {
            *cur = '\0';
            break;
        }
        cur += n;
    }
    printf("%s (%td bytes used, %td free)\n", out, cur - out, end - cur);
    return 0;
}
`,
        output: "eth0,eth1,eth2,eth3, (20 bytes used, 4 free)\n",
        note: "The distance `end - cur` is the space left; it is cast to `size_t` for `snprintf` only after it is known to be non-negative. The fifth name did not fit.",
      },
      {
        title: 'Binary search midpoint from a pointer difference',
        code: c`#include <stddef.h>
#include <stdio.h>

static const int *find(const int *lo, const int *hi, int key) {
    while (lo < hi) {
        const int *mid = lo + (hi - lo) / 2;
        if (*mid < key)
            lo = mid + 1;
        else
            hi = mid;
    }
    return lo;
}

int main(void) {
    int vlans[] = {1, 10, 20, 100, 200, 4094};
    const int *p = find(vlans, vlans + 6, 100);
    printf("100 at index %td\n", p - vlans);
    printf("150 would go at index %td\n", find(vlans, vlans + 6, 150) - vlans);
    return 0;
}
`,
        output: "100 at index 3\n150 would go at index 4\n",
        note: "Two pointers cannot be added, so `(lo + hi) / 2` does not compile. `hi - lo` is a `ptrdiff_t`, and adding half of it to `lo` stays inside the array.",
      },
    ],
    behavior: [
      "x86-64 Linux: `long`, size 8, alignment 8; `PTRDIFF_MIN`/`PTRDIFF_MAX` = -2^63 / 2^63-1.",
      "`p - q` is defined only when both point into (or one past the end of) the same array; the result counts elements, not bytes.",
      "If the difference does not fit in `ptrdiff_t` the behavior is undefined (only possible for char arrays larger than `PTRDIFF_MAX`).",
      "printf `%td`, scanf `%td`.",
    ],
    mistakes: [
      "Expecting a byte count from `int *` subtraction. Cast both to `char *` (or multiply by `sizeof *p`).",
      "Storing the difference in `int` and printing with `%d`: truncates for large buffers and mismatches the format. Use `ptrdiff_t` and `%td`.",
      "Subtracting pointers to two separate variables or allocations: undefined. Only subtract within one array.",
    ],
    related: ['type-pointer', 'type-size-t', 'type-array', 'type-intptr-t'],
    lessons: ['m5-ptrarith', 'm5-arrays', 'm6-stdint'],
    aliases: ['ptrdiff_t', '%td', 'pointer difference', 'PTRDIFF_MAX'],
  },
  {
    id: 'type-intn-t',
    name: 'int8_t … uint64_t',
    cat: 'type',
    group: 'Fixed-width and size types',
    syntax: '#include <stdint.h>\nuint32_t addr = 0xC0A80001;\nint16_t temp = -40;',
    summary: "Exact-width integer types from <stdint.h> (int8_t, int16_t, int32_t, int64_t and their unsigned uintN_t forms), printed with the PRI macros from <inttypes.h>.",
    explain: [
      "`intN_t` is a signed two's-complement integer of exactly N bits with no padding; `uintN_t` is the unsigned version. They are the right choice for **wire formats, file formats, registers and hashes**, where the width is part of the specification. On x86-64 Linux (glibc): `int8_t` = `signed char`, `uint8_t` = `unsigned char`, `int16_t` = `short`, `int32_t` = `int`, `int64_t` = `long`. `<stdint.h>` also defines `INT8_MIN`, `UINT32_MAX`, `INT64_C(x)` etc.",
      "The arithmetic rules are those of the underlying type: `uint8_t` and `uint16_t` are **promoted to `int`** before arithmetic and wrap only when stored back (modulo 256 / 65536); `uint32_t` and `uint64_t` wrap modulo 2^32 / 2^64; signed overflow of any of them is undefined.",
      "Because the underlying type differs between platforms (`int64_t` is `long` on Linux but `long long` on Windows and 32-bit Linux), use the **`<inttypes.h>` macros**: `printf(\"%\" PRIu64 \"\\n\", x)`, `PRId32`, `PRIx8`, and `SCNu16` etc. for scanf. The related `int_leastN_t` and `int_fastN_t` types exist too (on x86-64 glibc `int_fast16_t` is 8 bytes).",
    ],
    examples: [
      {
        title: 'uint8_t wraparound and PRI macros',
        code: c`#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

int main(void) {
    uint8_t u = 250;
    for (int i = 0; i < 8; i++) {
        printf("%" PRIu8 " ", u);
        u++;
    }
    printf("\n");
    printf("int8_t:   %d..%d\n", INT8_MIN, INT8_MAX);
    printf("UINT64_MAX = %" PRIu64 "\n", UINT64_MAX);
    printf("INT64_MIN  = %" PRId64 "\n", INT64_MIN);
    uint16_t a = 60000, b = 60000;
    uint16_t sum = (uint16_t)(a + b);
    printf("a + b = %d as int, %" PRIu16 " as uint16_t\n", a + b, sum);
    return 0;
}
`,
        output: "250 251 252 253 254 255 0 1 \nint8_t:   -128..127\nUINT64_MAX = 18446744073709551615\nINT64_MIN  = -9223372036854775808\na + b = 120000 as int, 54464 as uint16_t\n",
        note: "a + b is computed in int (120000); only storing into uint16_t reduces it modulo 65536.",
      },
      {
        title: 'Packing an IPv4 address into a uint32_t',
        code: c`#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

int main(void) {
    uint8_t o[4] = {192, 168, 10, 1};
    uint32_t ip = (uint32_t)o[0] << 24 | (uint32_t)o[1] << 16 | (uint32_t)o[2] << 8 | o[3];
    printf("0x%08" PRIX32 " = %" PRIu32 "\n", ip, ip);
    uint32_t mask = UINT32_MAX << (32 - 24);
    uint32_t net = ip & mask;
    printf("network %" PRIu32 ".%" PRIu32 ".%" PRIu32 ".%" PRIu32 "/24\n",
           net >> 24, net >> 16 & 0xFF, net >> 8 & 0xFF, net & 0xFF);
    return 0;
}
`,
        output: "0xC0A80A01 = 3232238081\nnetwork 192.168.10.0/24\n",
        note: "Cast o[0] to uint32_t before shifting by 24: as a promoted int, 192 << 24 would overflow.",
      },
      {
        title: 'Widening: sign extension versus zero extension',
        code: c`#include <inttypes.h>
#include <stdint.h>
#include <stdio.h>

int main(void) {
    int8_t s = -1;
    uint8_t u = 0xFF;
    printf("%" PRIu32 " %" PRIu32 "\n", (uint32_t)s, (uint32_t)u);
    printf("%" PRId32 " %" PRId32 "\n", (int32_t)s, (int32_t)u);
    uint8_t ttl;
    if (scanf("%" SCNu8, &ttl) == 1)
        printf("ttl %" PRIu8 "\n", ttl);
    return 0;
}
`,
        output: "4294967295 255\n-1 255\nttl 64\n",
        stdin: "64\n",
        note: "The same byte 0xFF widens to 4294967295 or 255 depending on whether its type is signed. `SCNu8` is the scanf counterpart of `PRIu8`.",
      },
    ],
    behavior: [
      "Sizes are exact: 1, 2, 4, 8 bytes; alignment equals size on x86-64. Ranges: `INT8_MIN`..`INT8_MAX` = -128..127, `UINT16_MAX` = 65535, `INT32_MIN` = -2147483648, `UINT64_MAX` = 18446744073709551615.",
      "glibc x86-64 typedefs: `int8_t`=`signed char`, `int16_t`=`short`, `int32_t`=`int`, `int64_t`=`long` (unsigned versions likewise).",
      "`uint8_t`/`uint16_t`/`int8_t`/`int16_t` promote to `int` in expressions; unsigned 32/64-bit arithmetic wraps; signed overflow is undefined.",
      "Literal macros: `INT64_C(5)`, `UINT32_C(5)` expand to a constant with the right suffix.",
      "Formats: printf `PRId8`..`PRId64`, `PRIu*`, `PRIx*`, `PRIX*`; scanf `SCNd*`, `SCNu*`, `SCNx*` (all from `<inttypes.h>`).",
    ],
    mistakes: [
      "Hard-coding `%lu` or `%lld` for `uint64_t`: wrong on some platforms and warned by gcc on others. Use `PRIu64`.",
      "Shifting a promoted small type into the sign bit: `(uint8_t)0x80 << 24` is an `int` shift and overflows. Cast to `uint32_t` first.",
      "`scanf(\"%d\", &u8)` writes 4 bytes into a 1-byte `uint8_t`. Use `SCNu8` (`%hhu`).",
      "Assuming `uint16_t` arithmetic wraps at 16 bits: `a * b` is computed in `int` (and can overflow). Cast to `uint32_t` before multiplying.",
    ],
    related: ['type-intptr-t', 'type-intmax-t', 'type-integer-promotion', 'type-signed-unsigned-char', 'type-long-long'],
    lessons: ['m3-fixedwidth', 'm6-stdint', 'm6-misc-headers', 'm3-overflow', 'm11-serialize'],
    aliases: ['int8_t', 'int16_t', 'int32_t', 'int64_t', 'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t', 'stdint.h', 'inttypes.h', 'PRIu64', 'PRId32', 'fixed width'],
  },
  {
    id: 'type-intptr-t',
    name: 'intptr_t / uintptr_t',
    cat: 'type',
    group: 'Fixed-width and size types',
    syntax: '#include <stdint.h>\nuintptr_t addr = (uintptr_t)ptr;',
    summary: "Integer types wide enough to hold a converted object pointer and convert back to an equal pointer; 64-bit long / unsigned long on x86-64 Linux.",
    explain: [
      "Converting a `void *` to `uintptr_t` and back yields a pointer that compares equal to the original. That makes `uintptr_t` the right type for **address arithmetic**: checking or forcing alignment, hashing pointers, tagging low bits, or storing an address in a register-like integer. On x86-64 Linux `intptr_t` is `long` and `uintptr_t` is `unsigned long` (8 bytes).",
      "The integer value of a pointer is implementation-defined, but on Linux it is the virtual address. Alignment checks work because a pointer aligned to N has its low log2(N) bits clear: `((uintptr_t)p & (N - 1)) == 0`.",
      "Print with `PRIxPTR` / `PRIuPTR` from `<inttypes.h>` (or print the pointer itself with `%p`). Never store pointers in `int` or `long` in portable code: `int` is 32 bits on x86-64, and `long` is 32 bits on 64-bit Windows.",
    ],
    examples: [
      {
        title: 'Alignment arithmetic with uintptr_t',
        code: c`#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

static uintptr_t align_up(uintptr_t a, uintptr_t n) {
    return (a + n - 1) & ~(n - 1);
}

int main(void) {
    _Alignas(16) char buf[64];
    void *p = buf;
    uintptr_t a = (uintptr_t)p;
    printf("buf 16-byte aligned: %s\n", (a & 15) == 0 ? "yes" : "no");
    printf("round trip equal: %s\n", (void *)a == p ? "yes" : "no");
    printf("align_up(0x1003, 16) = 0x%" PRIxPTR "\n", align_up(0x1003, 16));
    printf("align_up(0x1010, 16) = 0x%" PRIxPTR "\n", align_up(0x1010, 16));
    printf("sizeof(uintptr_t) = %zu\n", sizeof(uintptr_t));
    return 0;
}
`,
        output: "buf 16-byte aligned: yes\nround trip equal: yes\nalign_up(0x1003, 16) = 0x1010\nalign_up(0x1010, 16) = 0x1010\nsizeof(uintptr_t) = 8\n",
      },
      {
        title: 'A pointer survives a round trip',
        code: c`#include <stdint.h>
#include <stdio.h>

int main(void) {
    int port = 179;
    uintptr_t bits = (uintptr_t)&port;
    int *back = (int *)bits;
    printf("same pointer: %d\n", back == &port);
    printf("value: %d\n", *back);
    printf("sizeof(uintptr_t) = %zu\n", sizeof bits);
    return 0;
}
`,
        output: "same pointer: 1\nvalue: 179\nsizeof(uintptr_t) = 8\n",
        note: "The address itself changes from run to run, so it is not printed. Converting a `void *`-compatible pointer to `uintptr_t` and back gives an equal pointer.",
      },
      {
        title: 'Hide a flag in the low bit of an aligned pointer',
        code: c`#include <stdint.h>
#include <stdio.h>

struct entry { int key; };

int main(void) {
    struct entry e = {42};
    uintptr_t raw = (uintptr_t)&e;
    printf("low bits free: %d\n", (raw & (_Alignof(struct entry) - 1)) == 0);
    uintptr_t tagged = raw | 1;
    printf("marked: %d\n", (int)(tagged & 1));
    struct entry *p = (struct entry *)(tagged & ~(uintptr_t)1);
    printf("key: %d\n", p->key);
    return 0;
}
`,
        output: "low bits free: 1\nmarked: 1\nkey: 42\n",
        note: "A 4-byte-aligned address always ends in two zero bits, so lock-free lists and allocators borrow them as flags. The tag must be masked off before the pointer is used.",
      },
    ],
    behavior: [
      "x86-64 Linux: `intptr_t` = `long`, `uintptr_t` = `unsigned long`; size 8; `UINTPTR_MAX` = 2^64-1.",
      "Guaranteed round trip only for `void *` (convert other object pointers to `void *` first); function pointers are not covered by the standard (they do fit on Linux).",
      "Formats: `PRIdPTR`, `PRIuPTR`, `PRIxPTR`; `%p` prints a `void *` directly.",
      "Optional in the standard, but always provided on Linux, macOS and Windows.",
    ],
    mistakes: [
      "Casting a pointer to `int` or `unsigned`: truncates the upper 32 bits on x86-64 (gcc warns). Use `uintptr_t`.",
      "Doing arithmetic on the integer and converting back to a pointer outside the original object, then dereferencing: still undefined. Only produce addresses inside objects you own.",
      "Printing `uintptr_t` with `%lx`: fine on Linux, wrong on Windows. Use `PRIxPTR`.",
    ],
    related: ['type-pointer', 'type-intn-t', 'type-ptrdiff-t', 'type-size-t'],
    lessons: ['m6-stdint', 'm5-align', 'm5-addresses', 'm14-mmio'],
    aliases: ['intptr_t', 'uintptr_t', 'PRIxPTR', 'pointer to integer', 'address arithmetic'],
  },
  {
    id: 'type-intmax-t',
    name: 'intmax_t / uintmax_t',
    cat: 'type',
    group: 'Fixed-width and size types',
    syntax: '#include <stdint.h>\nintmax_t v = (intmax_t)some_value;',
    summary: "The widest signed and unsigned integer types (64 bits, long / unsigned long on x86-64 Linux), printed with %jd and %ju.",
    explain: [
      "`intmax_t` can represent any value of any signed integer type, and `uintmax_t` any value of any unsigned one. On x86-64 Linux both are 64 bits (`long` / `unsigned long`); gcc's `__int128` is an extension and does not count.",
      "Their main use is **printing typedefs of unknown width**: `off_t`, `time_t`, `pid_t`, `uid_t` have no format specifier of their own, so convert to `intmax_t` and print with **`%jd`** (or `uintmax_t` with **`%ju`**). `<inttypes.h>` adds `strtoimax`, `strtoumax`, `imaxabs` and `imaxdiv`.",
      "Preprocessor `#if` arithmetic is also done in `intmax_t` / `uintmax_t`.",
    ],
    examples: [
      {
        title: 'Printing typedefs of unknown width',
        code: c`#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>
#include <time.h>

int main(void) {
    time_t t = 1700000000;
    printf("time_t value: %jd\n", (intmax_t)t);
    printf("INTMAX_MAX  = %jd\n", INTMAX_MAX);
    printf("UINTMAX_MAX = %ju\n", UINTMAX_MAX);
    intmax_t v = strtoimax("-9000000000", NULL, 10);
    printf("parsed %jd, abs %jd\n", v, imaxabs(v));
    imaxdiv_t d = imaxdiv(v, 7);
    printf("quot %jd rem %jd\n", d.quot, d.rem);
    return 0;
}
`,
        output: "time_t value: 1700000000\nINTMAX_MAX  = 9223372036854775807\nUINTMAX_MAX = 18446744073709551615\nparsed -9000000000, abs 9000000000\nquot -1285714285 rem -5\n",
      },
      {
        title: 'The widest integer type',
        code: c`#include <stdint.h>
#include <stdio.h>

int main(void) {
    intmax_t big = INTMAX_MAX;
    uintmax_t ubig = UINTMAX_MAX;
    printf("sizeof(intmax_t) = %zu\n", sizeof big);
    printf("%jd\n%ju\n", big, ubig);
    return 0;
}
`,
        output: "sizeof(intmax_t) = 8\n9223372036854775807\n18446744073709551615\n",
        note: "gcc on x86-64 Linux: `intmax_t` is `long`, 64 bits. `%jd` and `%ju` print it whatever its actual width.",
      },
      {
        title: 'Parse wide, then range-check before narrowing',
        code: c`#include <errno.h>
#include <inttypes.h>
#include <stdint.h>
#include <stdio.h>

int main(void) {
    char buf[32];
    while (scanf("%31s", buf) == 1) {
        char *end;
        errno = 0;
        uintmax_t v = strtoumax(buf, &end, 10);
        if (*end != '\0' || errno == ERANGE || v == 0 || v > UINT16_MAX)
            printf("%s: invalid port\n", buf);
        else
            printf("%s: port %" PRIu16 "\n", buf, (uint16_t)v);
    }
    return 0;
}
`,
        output: "443: port 443\n70000: invalid port\n8o: invalid port\n",
        stdin: "443 70000 8o\n",
        note: "Converting 70000 straight to `uint16_t` would silently give 4464. Parsing into the widest type and checking first catches it.",
      },
    ],
    behavior: [
      "x86-64 Linux: 8 bytes; `INTMAX_MIN`/`INTMAX_MAX` = -2^63/2^63-1, `UINTMAX_MAX` = 2^64-1.",
      "printf/scanf: `%jd`, `%ju`, `%jx` (the `j` length modifier).",
      "`INTMAX_C(x)` / `UINTMAX_C(x)` create constants of these types.",
      "Overflow rules as usual: signed overflow undefined, unsigned wraps.",
    ],
    mistakes: [
      "Printing `off_t` or `time_t` with `%d` or `%ld`: the size varies by platform and build flags. Cast to `intmax_t` and use `%jd`.",
      "Assuming `intmax_t` is 128 bits because `__int128` exists: it is 64 bits on Linux.",
    ],
    related: ['type-intn-t', 'type-long-long', 'type-long'],
    lessons: ['m6-stdint', 'm6-misc-headers', 'm6-format'],
    aliases: ['intmax_t', 'uintmax_t', '%jd', '%ju', 'strtoimax', 'widest integer'],
  },

  // ───────────────────────────── Derived types ─────────────────────────────
  {
    id: 'type-void',
    name: 'void',
    cat: 'type',
    group: 'Derived types',
    syntax: 'void log_msg(const char *m);\nint main(void);\nvoid *p = malloc(n);',
    summary: "The empty type: it marks functions that return nothing, empty parameter lists, discarded values, and (as void *) generic object pointers.",
    explain: [
      "`void` is an **incomplete type with no values**; you cannot declare a `void` variable or take `sizeof(void)` (gcc allows it as an extension and returns 1, with `-Wpointer-arith` warning). It has four uses: a return type for functions that return nothing; `(void)` as a parameter list meaning \"takes no arguments\"; a cast `(void)expr` that discards a value on purpose; and `void *`.",
      "In C17, `int f();` (empty parentheses) is an old-style declaration that says **nothing** about the parameters, so `f(1, 2, 3)` compiles. Write `int f(void);` to declare a function with no parameters (C23 changes `()` to mean `(void)`).",
      "**`void *`** is the generic object pointer: any object pointer converts to and from it implicitly, without a cast. `malloc` returns it and `memcpy`, `qsort` and `pthread_create` take it. You cannot dereference a `void *` or do arithmetic on it in standard C — convert to a typed pointer (often `unsigned char *`) first. It is 8 bytes on x86-64.",
    ],
    examples: [
      {
        title: 'A generic swap through void *',
        code: c`#include <stdio.h>
#include <string.h>

static void swap(void *a, void *b, size_t n) {
    unsigned char tmp[64];
    memcpy(tmp, a, n);
    memcpy(a, b, n);
    memcpy(b, tmp, n);
}

int main(void) {
    int x = 1, y = 2;
    double d = 1.5, e = 2.5;
    swap(&x, &y, sizeof x);
    swap(&d, &e, sizeof d);
    printf("x=%d y=%d d=%.1f e=%.1f\n", x, y, d, e);
    printf("sizeof(void *) = %zu\n", sizeof(void *));
    (void)printf("done\n");
    return 0;
}
`,
        output: "x=2 y=1 d=2.5 e=1.5\nsizeof(void *) = 8\ndone\n",
        note: "int * and double * convert to void * implicitly. (void) in front of printf discards its return value on purpose.",
      },
      {
        title: 'Functions that take or return nothing',
        code: c`#include <stdio.h>

static int counter;

static void tick(void) {
    counter++;
}

int main(void) {
    tick();
    tick();
    (void)printf("ticks: %d\n", counter);
    return 0;
}
`,
        output: "ticks: 2\n",
        note: "`void` as the return type means no value; `(void)` as the parameter list means no arguments. An empty list `()` in C17 means \"unspecified arguments\".",
      },
      {
        title: 'Step through a void * by converting to bytes',
        code: c`#include <stdint.h>
#include <stdio.h>

static unsigned sum_bytes(const void *data, size_t len) {
    const unsigned char *b = data;
    unsigned sum = 0;
    for (size_t i = 0; i < len; i++)
        sum += b[i];
    return sum;
}

int main(void) {
    uint16_t words[] = {0x0102, 0x0304};
    char text[] = "AB";
    printf("%u\n", sum_bytes(words, sizeof words));
    printf("%u\n", sum_bytes(text, 2));
    return 0;
}
`,
        output: "10\n131\n",
        note: "A `void *` has no element size, so it cannot be dereferenced or indexed (gcc allows `void *` arithmetic only as an extension). Convert it to `const unsigned char *` to walk the bytes.",
      },
    ],
    behavior: [
      "`void` has no values and no size in standard C; `sizeof(void)` is a gcc extension (1).",
      "`void *` is 8 bytes, alignment 8 on x86-64; any object pointer converts to it and back unchanged.",
      "A `void *` cannot be dereferenced; arithmetic on it is a gcc extension (byte-sized steps) that `-Wpointer-arith` flags.",
      "Function pointers are not guaranteed to convert to `void *` by ISO C (POSIX `dlsym` requires it to work).",
      "`return;` with no value in a `void` function; returning a value from a `void` function is a constraint violation.",
    ],
    mistakes: [
      "Declaring `int main()` or `void f()` and assuming the compiler checks arguments. In C17 write `(void)` for an empty parameter list.",
      "Doing arithmetic on `void *` (`p + 4`) for portable code. Convert to `unsigned char *` first.",
      "Casting `malloc`'s result in C (`(int *)malloc(...)`) is unnecessary and can hide a missing `#include <stdlib.h>` in old compilers. Write `int *p = malloc(n * sizeof *p);`.",
    ],
    related: ['type-pointer', 'type-function-pointer', 'type-intptr-t'],
    lessons: ['m5-voidnull', 'm3-functions', 'm7-variadic', 'm5-malloc'],
    aliases: ['void *', 'void pointer', 'generic pointer', '(void)', 'no return value'],
  },
  {
    id: 'type-pointer',
    name: 'T *',
    cat: 'type',
    group: 'Derived types',
    syntax: 'int x = 5;\nint *p = &x;\n*p = 6;',
    summary: "A pointer holds the address of an object of a given type; on x86-64 every data pointer is 8 bytes, and arithmetic moves in units of the pointed-to type.",
    explain: [
      "A pointer type `T *` stores a virtual address plus, at compile time, the type `T` it points to. `&x` produces a pointer to `x`; `*p` accesses the object it points to. On x86-64 Linux every object pointer is **8 bytes, 8-byte aligned**, whatever `T` is; only the low 48 (or 57) bits are significant in practice.",
      "**Pointer arithmetic is scaled**: `p + 1` advances by `sizeof(T)` bytes, `p[i]` means `*(p + i)`, and subtracting two pointers into the same array gives a `ptrdiff_t` element count. Arithmetic is only defined inside an array (or one past its end).",
      "`NULL` (from `<stddef.h>`, `<stdio.h>`, ...) is the null pointer constant; dereferencing it is undefined and on Linux usually crashes with SIGSEGV. Read declarations right to left: `const int *p` is a pointer to const int (cannot write through it), `int *const p` is a const pointer to int (cannot be re-pointed). Print a pointer with `%p` after converting to `void *`.",
    ],
    examples: [
      {
        title: 'Address-of, dereference and scaled arithmetic',
        code: c`#include <stdio.h>
#include <stddef.h>

int main(void) {
    int a[4] = {10, 20, 30, 40};
    int *p = a;
    printf("*p = %d\n", *p);
    p += 2;
    printf("after p += 2: *p = %d, index %td\n", *p, p - a);
    printf("bytes moved: %td\n", (char *)p - (char *)a);
    *p = 99;
    printf("a[2] = %d, p[1] = %d\n", a[2], p[1]);
    int *q = NULL;
    printf("q is %s\n", q ? "non-null" : "NULL");
    printf("sizeof(int *) = %zu, sizeof(char *) = %zu\n", sizeof(int *), sizeof(char *));
    return 0;
}
`,
        output: "*p = 10\nafter p += 2: *p = 30, index 2\nbytes moved: 8\na[2] = 99, p[1] = 40\nq is NULL\nsizeof(int *) = 8, sizeof(char *) = 8\n",
      },
      {
        title: 'Output parameters',
        code: c`#include <stdio.h>

static void divmod(int a, int b, int *q, int *r) {
    *q = a / b;
    *r = a % b;
}

int main(void) {
    int q, r;
    divmod(47, 5, &q, &r);
    printf("47 = 5 * %d + %d\n", q, r);
    return 0;
}
`,
        output: "47 = 5 * 9 + 2\n",
        note: "C passes arguments by value; passing addresses lets the function write into the caller's variables.",
      },
      {
        title: 'Pointer to const versus const pointer',
        code: c`#include <stdio.h>

int main(void) {
    int a[] = {1, 2, 3};
    const int *read_only = a;
    int *const fixed = a;
    read_only++;
    fixed[2] = 30;
    printf("%d %d\n", *read_only, a[2]);
    const int *const both = &a[0];
    printf("%d\n", *both);
    return 0;
}
`,
        output: "2 30\n1\n",
        note: "`const int *` may move but not write through (`*read_only = 5` does not compile). `int *const` may write but not move (`fixed++` does not compile). Read `const` right to left from the name.",
      },
    ],
    behavior: [
      "x86-64 Linux: all object pointers are 8 bytes, alignment 8; addresses are virtual.",
      "`p + n` moves `n * sizeof *p` bytes; valid only within an array or one past its end, and the one-past pointer must not be dereferenced.",
      "Dereferencing NULL, an uninitialized pointer, or a pointer to an object whose lifetime ended is undefined.",
      "Accessing an object through a pointer to an incompatible type violates strict aliasing (except through character types); use `memcpy` to reinterpret bytes.",
      "printf `%p` expects `void *` and prints in an implementation-defined form (glibc: `0x7ffd...`, or `(nil)` for null).",
    ],
    mistakes: [
      "`int* a, b;` declares one pointer and one `int`: the `*` binds to the name. Write one declaration per line or `int *a, *b;`.",
      "Returning the address of a local variable: it dangles once the function returns. Return by value, use static storage, or allocate.",
      "Using an uninitialized pointer (`int *p; *p = 1;`). Initialize every pointer, to NULL if nothing else.",
      "Comparing strings with `==` compares addresses. Use `strcmp`.",
    ],
    related: ['type-void', 'type-array', 'type-ptrdiff-t', 'type-intptr-t', 'type-function-pointer'],
    lessons: ['m5-addrof', 'm5-ptrdecl', 'm5-ptrarith', 'm5-voidnull', 'm5-passptr', 'm5-objrep'],
    aliases: ['pointer', 'address', 'dereference', 'NULL', 'int *', '%p', 'pointer arithmetic'],
  },
  {
    id: 'type-array',
    name: 'T [N]',
    cat: 'type',
    group: 'Derived types',
    syntax: 'int a[5] = {1, 2, 3};\nint m[2][3];',
    summary: "A fixed number of elements of one type laid out contiguously; in most expressions an array name decays to a pointer to its first element.",
    explain: [
      "`T a[N]` is N objects of type `T` placed one after another with no gaps: `sizeof a == N * sizeof(T)` and its alignment is that of `T`. Elements are numbered 0..N-1 and **no bounds checking** is done; reading or writing `a[N]` is undefined behavior. A partial initializer zero-fills the rest (`int a[5] = {1, 2, 3}` gives 1 2 3 0 0), and designated initializers (`[4] = 7`) set specific elements.",
      "In almost every expression an array **decays** to a pointer to its first element — the exceptions are `sizeof a`, `&a` and a string literal initializing a char array. So a function parameter written `int a[]` is really `int *a`, and `sizeof` inside the function gives 8, not the array size. Pass the length separately (as a `size_t`).",
      "Multidimensional arrays are arrays of arrays in **row-major** order: `int m[2][3]` is two rows of three ints, 24 bytes, and `m[1][0]` immediately follows `m[0][2]`. Arrays cannot be assigned or compared with `=`/`==`; copy with `memcpy` or wrap them in a struct.",
    ],
    examples: [
      {
        title: 'sizeof, decay and row-major layout',
        code: c`#include <stdio.h>

static void f(int *a) {
    printf("in f: sizeof a = %zu\n", sizeof a);
}

int main(void) {
    int a[5] = {1, 2, 3};
    printf("sizeof a = %zu, count = %zu\n", sizeof a, sizeof a / sizeof a[0]);
    for (size_t i = 0; i < 5; i++)
        printf("%d ", a[i]);
    printf("\n");
    f(a);
    int m[2][3] = {{1, 2, 3}, {4, 5, 6}};
    printf("m[1][0] = %d, sizeof m = %zu, sizeof m[0] = %zu\n", m[1][0], sizeof m, sizeof m[0]);
    return 0;
}
`,
        output: "sizeof a = 20, count = 5\n1 2 3 0 0 \nin f: sizeof a = 8\nm[1][0] = 4, sizeof m = 24, sizeof m[0] = 12\n",
        note: "Inside f the array has decayed to an int *, so sizeof gives the pointer's 8 bytes.",
      },
      {
        title: 'Designated initializers for a lookup table',
        code: c`#include <stdio.h>

enum { PROTO_ICMP = 1, PROTO_TCP = 6, PROTO_UDP = 17 };

int main(void) {
    const char *names[256] = {
        [PROTO_ICMP] = "icmp",
        [PROTO_TCP] = "tcp",
        [PROTO_UDP] = "udp",
    };
    int protos[] = {6, 17, 2, 1};
    for (size_t i = 0; i < sizeof protos / sizeof protos[0]; i++)
        printf("%d -> %s\n", protos[i], names[protos[i]] ? names[protos[i]] : "?");
    return 0;
}
`,
        output: "6 -> tcp\n17 -> udp\n2 -> ?\n1 -> icmp\n",
        note: "Elements without an initializer are zero, i.e. NULL pointers here.",
      },
      {
        title: 'Pass a 2D array with its dimensions',
        code: c`#include <stdio.h>

static int total(int rows, int cols, const int m[rows][cols]) {
    int s = 0;
    for (int r = 0; r < rows; r++)
        for (int c = 0; c < cols; c++)
            s += m[r][c];
    return s;
}

int main(void) {
    int traffic[2][3] = {{10, 20, 30}, {1, 2, 3}};
    printf("total %d\n", total(2, 3, traffic));
    printf("row size %zu bytes\n", sizeof traffic[0]);
    return 0;
}
`,
        output: "total 66\nrow size 12 bytes\n",
        note: "A 2D array decays to a pointer to its first row, `int (*)[3]`, so the callee must know the column count. A variably modified parameter lets the caller pass it.",
      },
    ],
    behavior: [
      "Contiguous layout: `&a[i] == a + i`, `sizeof a == N * sizeof a[0]`, alignment = alignment of the element type.",
      "Out-of-bounds access is undefined (no runtime check); forming `a + N` (one past the end) is allowed, dereferencing it is not.",
      "Arrays decay to `T *` except as the operand of `sizeof`, `&`, or when a string literal initializes a char array.",
      "`&a` has type `T (*)[N]`: same address as `a`, but `&a + 1` skips the whole array.",
      "Variable-length arrays (`int v[n];`) are optional since C11 (gcc supports them); they live on the stack and `sizeof` is computed at run time.",
    ],
    mistakes: [
      "Using `sizeof arr / sizeof arr[0]` on a function parameter: it is a pointer, so the result is 2 for `int`. Pass the count as a separate `size_t` argument.",
      "Off-by-one loops `for (i = 0; i <= N; i++)` write past the end. Use `i < N`.",
      "Assigning arrays (`a = b;`) does not compile. Use `memcpy(a, b, sizeof a)` or put the array in a struct.",
      "Returning a local array from a function: it decays to a dangling pointer. Have the caller pass a buffer, or allocate.",
    ],
    related: ['type-pointer', 'type-string', 'type-size-t', 'type-struct'],
    lessons: ['m3-arrays', 'm5-arrays', 'm5-ptrarith', 'm5-overflow'],
    aliases: ['array', 'array decay', '2D array', 'multidimensional array', 'designated initializer', 'VLA'],
  },
  {
    id: 'type-string',
    name: 'char [] / string literal',
    cat: 'type',
    group: 'Derived types',
    syntax: 'char name[] = "eth0";       /* 5 bytes, writable */\nconst char *msg = "hello";  /* read-only literal */',
    summary: "C has no string type: a string is a sequence of chars terminated by a '\\0' byte, stored in a char array or a string literal.",
    explain: [
      "A **string** in C is a convention: consecutive `char`s ending with the **null character `'\\0'`** (byte value 0). `strlen` counts the bytes before it; `printf(\"%s\")`, `strcpy` and every other string function walk until they find it. The array holding a string must therefore be at least `strlen + 1` bytes.",
      "A **string literal** `\"hello\"` is a static array of `char` with the `'\\0'` appended (`sizeof \"hello\"` is 6), usually placed in the read-only `.rodata` section. Its type is `char[6]`, not `const char[6]`, for historical reasons, but **modifying it is undefined** (on Linux: SIGSEGV). Point to literals with `const char *`.",
      "`char s[] = \"hi\";` instead **copies** the literal into a new writable array of 3 bytes. Adjacent literals are concatenated at compile time (`\"ab\" \"cd\"` is `\"abcd\"`), and a literal may contain embedded `'\\0'`s, after which string functions stop.",
    ],
    examples: [
      {
        title: 'The terminator, sizeof and strlen',
        code: c`#include <stdio.h>
#include <string.h>

int main(void) {
    char s[] = "hi";
    const char *lit = "hello";
    printf("sizeof s = %zu, strlen(s) = %zu\n", sizeof s, strlen(s));
    for (size_t i = 0; i < sizeof s; i++)
        printf("%d ", s[i]);
    printf("\n");
    s[0] = 'H';
    printf("%s %s\n", s, lit);
    char t[] = "ab\0cd";
    printf("sizeof t = %zu, strlen(t) = %zu\n", sizeof t, strlen(t));
    printf("%s\n", "con" "cat" "enated");
    return 0;
}
`,
        output: "sizeof s = 3, strlen(s) = 2\n104 105 0 \nHi hello\nsizeof t = 6, strlen(t) = 2\nconcatenated\n",
        note: "sizeof counts the whole array including the '\\0'; strlen stops at the first '\\0'.",
      },
      {
        title: 'strlen from scratch and a bounded copy',
        code: c`#include <stdio.h>
#include <string.h>

static size_t my_strlen(const char *s) {
    const char *p = s;
    while (*p != '\0')
        p++;
    return (size_t)(p - s);
}

int main(void) {
    const char *src = "Ethernet128";
    char dst[8];
    size_t i = 0;
    for (; i < sizeof dst - 1 && src[i] != '\0'; i++)
        dst[i] = src[i];
    dst[i] = '\0';
    printf("my_strlen(src) = %zu\n", my_strlen(src));
    printf("dst = \"%s\" (%zu chars)\n", dst, strlen(dst));
    return 0;
}
`,
        output: "my_strlen(src) = 11\ndst = \"Etherne\" (7 chars)\n",
        note: "The copy stops one byte short of the buffer size so there is always room for the terminator: 7 chars + '\\0' = 8 bytes.",
      },
      {
        title: "Embedded '\\0' and literal concatenation",
        code: c`#include <stdio.h>
#include <string.h>

int main(void) {
    char s[] = "ab\0cd";
    printf("sizeof %zu, strlen %zu, printed \"%s\"\n", sizeof s, strlen(s), s);
    const char *msg = "interface "
                      "Ethernet"
                      "0";
    printf("%s (%zu chars)\n", msg, strlen(msg));
    return 0;
}
`,
        output: "sizeof 6, strlen 2, printed \"ab\"\ninterface Ethernet0 (19 chars)\n",
        note: "Every string function stops at the first `'\\0'`, so the \"cd\" part is invisible to them. Adjacent literals are joined at compile time into one array.",
      },
    ],
    behavior: [
      "A string of length n needs n + 1 bytes; `sizeof \"abc\"` is 4.",
      "String literals have static storage duration; identical literals may share storage; writing to one is undefined (SIGSEGV on Linux).",
      "`char s[] = \"...\"` makes a writable copy sized to fit; `char s[10] = \"abc\"` zero-fills the remaining bytes.",
      "A `char` array initialized with exactly N characters and no room for `'\\0'` (`char s[3] = \"abc\"`) is legal C but not a string.",
      "printf `%s` (and `%.*s` for a length-limited print); scanf `%s` reads one whitespace-delimited word and needs a width: `%15s` for a 16-byte buffer.",
    ],
    mistakes: [
      "Allocating `strlen(s)` bytes for a copy: no room for the terminator. Allocate `strlen(s) + 1`.",
      "Modifying a literal through `char *p = \"text\"; p[0] = 'T';`. Use `char p[] = \"text\";` for a writable copy and `const char *` for literals.",
      "`scanf(\"%s\", buf)` without a width overflows `buf` on long input. Use `scanf(\"%63s\", buf)` for `char buf[64]`, or `fgets`.",
      "Comparing strings with `==` (compares addresses). Use `strcmp(a, b) == 0`.",
    ],
    related: ['type-char', 'type-array', 'type-pointer'],
    lessons: ['m3-strings', 'm5-strstruct', 'm6-string', 'm6-impl-str', 'm3-literals', 'm5-segments'],
    aliases: ['string', 'null terminator', "'\\0'", 'NUL', 'string literal', 'char array', 'C string'],
  },
  {
    id: 'type-struct',
    name: 'struct',
    cat: 'type',
    group: 'Derived types',
    syntax: 'struct point { int x; int y; };\nstruct point p = { .x = 1, .y = 2 };',
    summary: "A record type grouping named members in declaration order, with padding inserted so each member is correctly aligned.",
    explain: [
      "A `struct` lays out its members **in declaration order**. The first member is at offset 0. Each member is placed at the next offset that is a multiple of its **alignment** (on x86-64: `char` 1, `short` 2, `int`/`float` 4, `long`/`double`/pointers 8, `long double` 16), so the compiler inserts **padding** bytes between members. The struct's alignment is the largest member alignment, and its size is rounded up to a multiple of it so that arrays of the struct stay aligned.",
      "`offsetof(type, member)` from `<stddef.h>` gives a member's byte offset; `sizeof` gives the total including padding. Ordering members from largest to smallest alignment usually minimises padding: `{char; int; short;}` takes 12 bytes, `{int; short; char;}` only 8.",
      "Structs can be assigned, passed and returned **by value** (copied member-wise, padding included), but not compared with `==`. For **wire formats**, gcc's `__attribute__((packed))` removes padding so the layout matches the protocol byte-for-byte — at the cost of unaligned access; multi-byte fields still need `htons`/`ntohl` for byte order.",
    ],
    examples: [
      {
        title: 'Padding, offsetof and member order',
        code: c`#include <stdio.h>
#include <stddef.h>

struct rec  { char tag; int value; short id; };
struct rec2 { int value; short id; char tag; };

int main(void) {
    printf("struct rec:  size %zu, align %zu\n", sizeof(struct rec), _Alignof(struct rec));
    printf("  tag @%zu, value @%zu, id @%zu\n", offsetof(struct rec, tag),
           offsetof(struct rec, value), offsetof(struct rec, id));
    printf("struct rec2: size %zu\n", sizeof(struct rec2));
    printf("  value @%zu, id @%zu, tag @%zu\n", offsetof(struct rec2, value),
           offsetof(struct rec2, id), offsetof(struct rec2, tag));
    return 0;
}
`,
        output: "struct rec:  size 12, align 4\n  tag @0, value @4, id @8\nstruct rec2: size 8\n  value @0, id @4, tag @6\n",
        note: "rec has 3 padding bytes after tag and 2 at the end; reordering leaves only 1 trailing byte.",
      },
      {
        title: 'A packed network header',
        code: c`#include <stdio.h>
#include <stddef.h>
#include <stdint.h>

struct hdr        { uint8_t type; uint32_t seq; uint16_t len; };
struct __attribute__((packed)) phdr { uint8_t type; uint32_t seq; uint16_t len; };

int main(void) {
    printf("normal: size %zu, seq @%zu, len @%zu\n", sizeof(struct hdr),
           offsetof(struct hdr, seq), offsetof(struct hdr, len));
    printf("packed: size %zu, seq @%zu, len @%zu\n", sizeof(struct phdr),
           offsetof(struct phdr, seq), offsetof(struct phdr, len));
    struct phdr h = { .type = 2, .seq = 0x01020304, .len = 7 };
    const unsigned char *b = (const unsigned char *)&h;
    for (size_t i = 0; i < sizeof h; i++)
        printf("%02x ", b[i]);
    printf("\n");
    return 0;
}
`,
        output: "normal: size 12, seq @4, len @8\npacked: size 7, seq @1, len @5\n02 04 03 02 01 07 00 \n",
        note: "Packed removes the padding, but seq is still stored little-endian; a real protocol header would store htonl(seq).",
      },
      {
        title: 'Structs are copied by value',
        code: c`#include <stdio.h>

struct point { int x, y; };

static struct point moved(struct point p, int dx) {
    p.x += dx;
    return p;
}

int main(void) {
    struct point a = { .x = 1, .y = 2 };
    struct point b = moved(a, 10);
    struct point *pp = &b;
    printf("a = (%d, %d), b = (%d, %d), pp->y = %d\n", a.x, a.y, b.x, b.y, pp->y);
    return 0;
}
`,
        output: "a = (1, 2), b = (11, 2), pp->y = 2\n",
      },
    ],
    behavior: [
      "Members are in declaration order; the first is at offset 0, so a pointer to the struct converted to a pointer to its first member is valid.",
      "Alignment of a struct = largest member alignment; size is a multiple of it. Padding bytes have unspecified values (so `memcmp` on structs is unreliable).",
      "Assignment and pass/return by value copy the whole struct; `==` is not defined for structs.",
      "A flexible array member `T data[];` as the last member adds no size and lets the struct head a variable-length allocation.",
      "`__attribute__((packed))` (gcc) sets alignment to 1 and removes padding; taking the address of a packed member and using it as a normal pointer may be misaligned (gcc warns `-Waddress-of-packed-member`).",
    ],
    mistakes: [
      "Assuming `sizeof(struct)` is the sum of member sizes, e.g. writing `fwrite(&s, 7, 1, f)`. Use `sizeof s` and `offsetof`, or serialize field by field.",
      "Overlaying an unpacked struct on received packet bytes: padding shifts the fields. Use a packed struct (and fix byte order with `ntohs`/`ntohl`) or parse with `memcpy`.",
      "Comparing structs with `memcmp`: padding bytes may differ. Compare member by member.",
      "Passing large structs by value in hot paths copies them each call. Pass `const struct big *` instead.",
    ],
    related: ['type-union', 'type-array', 'type-pointer', 'type-enum'],
    lessons: ['m3-struct', 'm5-align', 'm7-structs', 'm7-containerof', 'm11-serialize', 'm5-strstruct'],
    aliases: ['structure', 'padding', 'alignment', 'offsetof', 'packed', '__attribute__((packed))', 'struct layout', 'sizeof struct'],
  },
  {
    id: 'type-union',
    name: 'union',
    cat: 'type',
    group: 'Derived types',
    syntax: 'union value { int i; float f; unsigned char b[4]; };',
    summary: "A type whose members all start at offset 0 and share the same storage; its size is that of the largest member, rounded up to its alignment.",
    explain: [
      "Every member of a `union` lives at **offset 0**, overlapping the others. `sizeof` is the size of the largest member, rounded up to the strictest member alignment. Only one member holds a meaningful value at a time: the one last written.",
      "Reading a **different** member from the one last stored reinterprets the bytes (type punning). C (since C99 TC3) allows this — the bytes are reinterpreted as the new type — and gcc documents it as supported; in C++ it is undefined. It is a common way to see the bits of a `float` or to view an integer as bytes. `memcpy` is the other portable way.",
      "The idiomatic use is a **tagged union**: a struct with an `enum` that records which member is active, and a union of the alternatives. This is how variant values, message types and AST nodes are modelled in C. C11 allows **anonymous** unions inside structs, so members are accessed as `v.i` instead of `v.u.i`.",
    ],
    examples: [
      {
        title: 'Viewing a float as an integer and as bytes',
        code: c`#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

union word {
    uint32_t u;
    float f;
    unsigned char b[4];
};

int main(void) {
    union word w;
    w.f = 1.0f;
    printf("sizeof = %zu\n", sizeof w);
    printf("1.0f as uint32_t: 0x%08" PRIX32 "\n", w.u);
    printf("bytes: %02x %02x %02x %02x\n", w.b[0], w.b[1], w.b[2], w.b[3]);
    w.u = 0x40490FDB;
    printf("0x40490FDB as float: %.6f\n", w.f);
    return 0;
}
`,
        output: "sizeof = 4\n1.0f as uint32_t: 0x3F800000\nbytes: 00 00 80 3f\n0x40490FDB as float: 3.141593\n",
      },
      {
        title: 'A tagged union',
        code: c`#include <stdio.h>

enum kind { K_INT, K_DBL, K_STR };

struct value {
    enum kind kind;
    union { int i; double d; const char *s; };
};

static void print(struct value v) {
    switch (v.kind) {
    case K_INT: printf("int %d\n", v.i); break;
    case K_DBL: printf("double %.2f\n", v.d); break;
    case K_STR: printf("string %s\n", v.s); break;
    }
}

int main(void) {
    struct value vs[] = { {K_INT, .i = 42}, {K_DBL, .d = 2.5}, {K_STR, .s = "up"} };
    for (int i = 0; i < 3; i++)
        print(vs[i]);
    printf("sizeof(struct value) = %zu\n", sizeof(struct value));
    return 0;
}
`,
        output: "int 42\ndouble 2.50\nstring up\nsizeof(struct value) = 16\n",
        note: "4-byte enum + 4 bytes padding + 8-byte union = 16.",
      },
      {
        title: 'Members share the same storage',
        code: c`#include <stdio.h>

union reg {
    unsigned int word;
    unsigned char bytes[4];
};

int main(void) {
    union reg r;
    printf("sizeof = %zu\n", sizeof r);
    r.word = 0;
    r.bytes[0] = 0x2A;
    printf("word = %u\n", r.word);
    r.word = 7;
    printf("bytes[0] = %u\n", r.bytes[0]);
    return 0;
}
`,
        output: "sizeof = 4\nword = 42\nbytes[0] = 7\n",
        note: "Writing one member overwrites the others. The size is that of the largest member. gcc on x86-64 Linux: little-endian, so `bytes[0]` is the low byte of `word`.",
      },
    ],
    behavior: [
      "All members are at offset 0; `sizeof` = largest member rounded up to the union's alignment (the strictest member alignment).",
      "Writing one member and reading another reinterprets the stored bytes (allowed in C, documented by gcc); if the read member is larger, the extra bytes are unspecified.",
      "An initializer without a designator initializes the first member; use `.member =` for others.",
      "Unions can be assigned and passed by value like structs, and cannot be compared with `==`.",
    ],
    mistakes: [
      "Forgetting which member is active and reading the wrong one. Pair the union with an `enum` tag and check it (a tagged union).",
      "Using union punning to read integers out of a byte buffer and expecting network byte order: x86-64 is little-endian. Convert with `ntohl`, or assemble the value from bytes with shifts.",
      "Assuming union punning is fine in code shared with C++: it is undefined there. Use `memcpy` in shared headers.",
    ],
    related: ['type-struct', 'type-enum', 'type-float'],
    lessons: ['m3-union', 'm5-objrep', 'm1-float', 'm1-endian'],
    aliases: ['union', 'tagged union', 'type punning', 'variant', 'anonymous union'],
  },
  {
    id: 'type-enum',
    name: 'enum',
    cat: 'type',
    group: 'Derived types',
    syntax: 'enum state { DOWN, UP, TESTING = 5 };\nenum state s = UP;',
    summary: "A set of named integer constants; the constants have type int and the enum type itself is an integer type (unsigned int or int on gcc x86-64).",
    explain: [
      "An enumeration declares **named constants**. Without initializers they count from 0; a constant with `= value` sets the counter, and the next ones continue from there: `enum { RED, GREEN = 5, BLUE }` gives 0, 5, 6. The constants are of type **`int`** and must fit in `int` (in C17).",
      "The enum **type** is compatible with some integer type chosen by the compiler: gcc on x86-64 uses `unsigned int` when no constant is negative and `int` otherwise, so `sizeof(enum ...)` is 4. (`-fshort-enums` makes it as small as possible; C23 lets you specify the type.) C does **not** check that a variable of enum type holds one of the listed values.",
      "Enums make `switch` statements self-documenting, and gcc's `-Wswitch` (in `-Wall`) warns when a `switch` on an enum without `default` misses a constant. Print them with `%d`; for names, keep a parallel array of strings indexed by the constant.",
    ],
    examples: [
      {
        title: 'Values, size and a name table',
        code: c`#include <stdio.h>

enum color { RED, GREEN = 5, BLUE };
enum oper_state { OPER_DOWN, OPER_UP, OPER_TESTING, OPER_COUNT };

static const char *const state_name[OPER_COUNT] = {
    [OPER_DOWN] = "down", [OPER_UP] = "up", [OPER_TESTING] = "testing",
};

int main(void) {
    printf("RED=%d GREEN=%d BLUE=%d\n", RED, GREEN, BLUE);
    printf("sizeof(enum color) = %zu\n", sizeof(enum color));
    for (enum oper_state s = OPER_DOWN; s < OPER_COUNT; s++)
        printf("%d: %s\n", s, state_name[s]);
    return 0;
}
`,
        output: "RED=0 GREEN=5 BLUE=6\nsizeof(enum color) = 4\n0: down\n1: up\n2: testing\n",
        note: "A trailing COUNT constant gives the number of states for array sizes and loops.",
      },
      {
        title: 'Bit-flag enums',
        code: c`#include <stdio.h>

enum if_flags { IFF_UP = 1 << 0, IFF_BROADCAST = 1 << 1, IFF_LOOPBACK = 1 << 3 };

int main(void) {
    unsigned flags = IFF_UP | IFF_LOOPBACK;
    printf("flags = 0x%x\n", flags);
    printf("up: %s, broadcast: %s\n", (flags & IFF_UP) ? "yes" : "no",
           (flags & IFF_BROADCAST) ? "yes" : "no");
    return 0;
}
`,
        output: "flags = 0x9\nup: yes, broadcast: no\n",
        note: "Combinations of flags are not members of the enum, so store them in an unsigned integer.",
      },
      {
        title: 'An enum variable can hold any int',
        code: c`#include <stdio.h>

enum speed { SPEED_10G, SPEED_25G, SPEED_100G, SPEED_COUNT };

static const char *speed_name(enum speed s) {
    static const char *names[] = {"10G", "25G", "100G"};
    if ((unsigned)s >= SPEED_COUNT)
        return "invalid";
    return names[s];
}

int main(void) {
    enum speed ok = SPEED_25G;
    enum speed bad = (enum speed)7;
    printf("%s %s\n", speed_name(ok), speed_name(bad));
    return 0;
}
`,
        output: "25G invalid\n",
        note: "C does not check that an enum holds one of its constants, so a value read from a file or the network must be range-checked before indexing a table.",
      },
    ],
    behavior: [
      "Enumeration constants have type `int`; their values must be representable as `int` in C17.",
      "gcc x86-64: the enum type is `unsigned int` if all values are non-negative, `int` otherwise; size 4, alignment 4 (unless values exceed 32 bits, a gcc extension).",
      "Values not listed can still be stored in an enum variable; no range check is done.",
      "Constants share the ordinary identifier namespace: two enums in one scope cannot both define `NONE`.",
      "printf `%d` (or `%u`); there is no specifier that prints the name.",
    ],
    mistakes: [
      "Expecting enum constants to be scoped by their type like C++ `enum class`: `RED` is visible to the whole file. Prefix constants (`COLOR_RED`).",
      "Writing a `switch` with a `default:` that hides a newly added constant. Leave `default` out for enums and let `-Wswitch` flag missing cases.",
      "Assuming `sizeof(enum x)` is 1 because the values are small: it is 4 on gcc unless `-fshort-enums` is used. Use `uint8_t` fields in wire formats.",
    ],
    related: ['type-int', 'type-union', 'type-struct'],
    lessons: ['m3-enum', 'm3-switch', 'm7-statemachine'],
    aliases: ['enumeration', 'enum constant', 'named constants', 'flags'],
  },
  {
    id: 'type-function-pointer',
    name: 'R (*)(params)',
    cat: 'type',
    group: 'Derived types',
    syntax: 'int (*op)(int, int) = add;\ntypedef int (*binop)(int, int);',
    summary: "A pointer that stores the address of a function so it can be called indirectly; the basis of callbacks, qsort comparators and dispatch tables.",
    explain: [
      "`int (*op)(int, int)` declares `op` as a pointer to a function taking two `int`s and returning `int`. The parentheses matter: `int *op(int, int)` is a function returning `int *`. A **`typedef`** (`typedef int (*binop)(int, int);`) makes declarations readable.",
      "A function name **decays** to a pointer to the function, so `op = add` and `op = &add` are the same, and `op(2, 3)` and `(*op)(2, 3)` both call it. On x86-64 a function pointer is 8 bytes holding the code address; the call compiles to an indirect `call *%reg`.",
      "Function pointers are how C does **callbacks** (`qsort`, `bsearch`, `atexit`, `signal`, `pthread_create`) and **dispatch tables** (arrays of handlers indexed by an opcode or message type, like the kernel's `struct file_operations`). Calling through a pointer whose type does not match the function's actual type is undefined behavior.",
    ],
    examples: [
      {
        title: 'A dispatch table',
        code: c`#include <stdio.h>

static int add(int a, int b) { return a + b; }
static int sub(int a, int b) { return a - b; }
static int mul(int a, int b) { return a * b; }

typedef int (*binop)(int, int);

int main(void) {
    const binop ops[] = { add, sub, mul };
    const char *names[] = { "add", "sub", "mul" };
    for (int i = 0; i < 3; i++)
        printf("%s(7, 3) = %d\n", names[i], ops[i](7, 3));
    int (*f)(int, int) = &add;
    printf("(*f)(2, 2) = %d, sizeof f = %zu\n", (*f)(2, 2), sizeof f);
    return 0;
}
`,
        output: "add(7, 3) = 10\nsub(7, 3) = 4\nmul(7, 3) = 21\n(*f)(2, 2) = 4, sizeof f = 8\n",
      },
      {
        title: 'A qsort comparator',
        code: c`#include <stdio.h>
#include <stdlib.h>

static int cmp_int(const void *a, const void *b) {
    int x = *(const int *)a, y = *(const int *)b;
    return (x > y) - (x < y);
}

int main(void) {
    int v[] = {42, -7, 19, 0, 3};
    size_t n = sizeof v / sizeof v[0];
    qsort(v, n, sizeof v[0], cmp_int);
    for (size_t i = 0; i < n; i++)
        printf("%d ", v[i]);
    printf("\n");
    return 0;
}
`,
        output: "-7 0 3 19 42 \n",
        note: "(x > y) - (x < y) returns -1, 0 or 1 without the overflow risk of x - y.",
      },
      {
        title: 'Declare, assign and call',
        code: c`#include <stdio.h>

static int twice(int x) { return 2 * x; }
static int square(int x) { return x * x; }

typedef int (*unary_fn)(int);

int main(void) {
    int (*f)(int) = twice;
    printf("%d\n", f(5));
    unary_fn g = &square;
    printf("%d\n", (*g)(5));
    f = g;
    printf("%d\n", f(6));
    return 0;
}
`,
        output: "10\n25\n36\n",
        note: "A function name converts to a pointer by itself, so `twice` and `&square` are equivalent, as are `f(5)` and `(*g)(5)`. A typedef makes the type readable.",
      },
    ],
    behavior: [
      "Size 8 on x86-64 Linux; holds the entry address of the function.",
      "A function designator decays to a function pointer; `f`, `&f` and `*f` all yield the same pointer.",
      "Calling through a pointer of incompatible type is undefined, even if the arguments look compatible (e.g. calling `int f(int *)` through `int (*)(void *)`).",
      "ISO C does not allow converting function pointers to `void *` or object pointers; POSIX requires it to work (for `dlsym`), and gcc allows it.",
      "A null function pointer can be stored and compared; calling it is undefined (SIGSEGV on Linux).",
    ],
    mistakes: [
      "Writing `int *fp(int)` when you meant a pointer: that declares a function. Put the star in parentheses: `int (*fp)(int)`, or use a typedef.",
      "Writing a qsort comparator as `return x - y;`: overflows for large values of opposite sign. Use `(x > y) - (x < y)`.",
      "Casting a function to a mismatched pointer type to silence a warning (e.g. passing `int cmp(int *, int *)` to qsort). Write the function with the exact expected signature and convert inside.",
    ],
    related: ['type-pointer', 'type-void', 'type-struct'],
    lessons: ['m5-funcptr', 'm7-funcptr', 'm6-sort-search', 'm3-typedef'],
    aliases: ['function pointer', 'callback', 'dispatch table', 'typedef function pointer', 'qsort comparator'],
  },

  // ───────────────────────────── Conversions ─────────────────────────────
  {
    id: 'type-integer-promotion',
    name: 'integer promotion and usual arithmetic conversions',
    cat: 'type',
    group: 'Conversions',
    syntax: 'unsigned char a = 200, b = 100;\nint sum = a + b;   /* 300: both promoted to int */',
    summary: "The rules C uses to convert operands before arithmetic: small integer types are promoted to int, then both operands are brought to a common type.",
    explain: [
      "**Integer promotion**: before arithmetic, any operand whose type is narrower than `int` — `char`, `signed char`, `unsigned char`, `short`, `unsigned short`, `_Bool`, bit-fields, enums with small ranges — is converted to **`int`** (or to `unsigned int` if `int` cannot hold all its values, which never happens for these types on x86-64). So `uint8_t` arithmetic is really `int` arithmetic, `~(uint8_t)0x0F` is the `int` -16, and `sizeof(a + b)` is 4. Promotion also applies to arguments of variadic functions such as `printf`, where in addition `float` is promoted to `double`.",
      "**Usual arithmetic conversions** then give both operands of a binary operator a common type:\n```\n1. If either is long double, double or float, convert the other to that floating type\n   (the widest of the two).\n2. Otherwise (both integers, already promoted):\n   - same signedness: convert to the higher-ranked type (int < long < long long);\n   - the unsigned type has rank >= the signed one: convert the signed operand to unsigned;\n   - the signed type can represent every value of the unsigned one: convert to the signed type;\n   - otherwise both become the unsigned version of the signed type.\n```\nOn x86-64: `int` with `unsigned int` → `unsigned int` (so `-1 < 1u` is false); `long` with `unsigned int` → `long` (so `-1L < 1u` is true); `long` with `unsigned long` → `unsigned long`.",
      "**Conversions on assignment and casts** follow fixed rules: to an unsigned type the value is reduced modulo 2^N (defined); to a signed type that cannot hold it, the result is implementation-defined (gcc wraps modulo 2^N); **floating → integer truncates toward zero and is undefined if the result does not fit**; integer → floating is exact if representable and otherwise rounded (to nearest by default) — `int` above 2^24 loses bits in `float`, `long` above 2^53 in `double`; `double` → `float` rounds, and overflows to infinity.",
    ],
    examples: [
      {
        title: 'Promotion of small types',
        code: c`#include <stdio.h>

int main(void) {
    unsigned char a = 200, b = 100;
    int sum = a + b;
    unsigned char wrapped = (unsigned char)(a + b);
    printf("a + b = %d, stored in unsigned char = %d\n", sum, wrapped);
    printf("sizeof(a + b) = %zu, sizeof(a) = %zu\n", sizeof(a + b), sizeof(a));
    unsigned char x = 0x0F;
    printf("~x = %d, (unsigned char)~x = %d\n", ~x, (unsigned char)~x);
    char c = (char)0xFF;
    printf("char 0xFF promotes to %d, as unsigned char to %d\n", c, (unsigned char)c);
    return 0;
}
`,
        output: "a + b = 300, stored in unsigned char = 44\nsizeof(a + b) = 4, sizeof(a) = 1\n~x = -16, (unsigned char)~x = 240\nchar 0xFF promotes to -1, as unsigned char to 255\n",
      },
      {
        title: 'Usual arithmetic conversions',
        code: c`#include <stdio.h>

int main(void) {
    int i = -1;
    unsigned u = 1;
    printf("(unsigned)i = %u, so i < u is %d\n", (unsigned)i, (unsigned)i < u);
    printf("-1L < 1u: %d (long holds every unsigned int)\n", -1L < 1u);
    printf("-1 + 0u = %u\n", i + 0u);
    printf("5 / 2 * 1.0 = %.1f, 5 * 1.0 / 2 = %.1f\n", 5 / 2 * 1.0, 5 * 1.0 / 2);
    return 0;
}
`,
        output: "(unsigned)i = 4294967295, so i < u is 0\n-1L < 1u: 1 (long holds every unsigned int)\n-1 + 0u = 4294967295\n5 / 2 * 1.0 = 2.0, 5 * 1.0 / 2 = 2.5\n",
        note: "Evaluation is left to right: in 5 / 2 * 1.0 the division happens in int before anything becomes double.",
      },
      {
        title: 'Floating <-> integer conversions',
        code: c`#include <stdio.h>

int main(void) {
    double d = 3.99;
    printf("(int)3.99 = %d, (int)-3.99 = %d\n", (int)d, (int)-d);
    int big = 16777217;
    float f = (float)big;
    printf("(float)16777217 = %.1f\n", f);
    long l = 9007199254740993L;
    printf("(double)9007199254740993 = %.1f\n", (double)l);
    printf("(float)0.1 widened back: %.17g\n", (double)(float)0.1);
    return 0;
}
`,
        output: "(int)3.99 = 3, (int)-3.99 = -3\n(float)16777217 = 16777216.0\n(double)9007199254740993 = 9007199254740992.0\n(float)0.1 widened back: 0.10000000149011612\n",
        note: "Casting a double outside int's range (e.g. (int)3e10) would be undefined behavior, so check the range first.",
      },
    ],
    behavior: [
      "Types narrower than `int` (`char`, `short`, their signed/unsigned forms, `_Bool`) are promoted to `int` in arithmetic, unary `+ - ~`, shifts (left operand) and variadic arguments.",
      "Default argument promotions for variadic and unprototyped calls: integer promotions plus `float` → `double`.",
      "x86-64 common types: `int`+`unsigned` → `unsigned`; `int`+`long` → `long`; `unsigned`+`long` → `long`; `long`+`unsigned long` → `unsigned long`; any integer + `double` → `double`.",
      "Shift operators do not use the usual arithmetic conversions: the result has the promoted type of the left operand; a shift count ≥ that width or negative is undefined.",
      "floating → integer: truncate toward zero; undefined if out of range (including NaN/inf). integer → floating: rounded to nearest if not exact.",
      "To unsigned: modulo 2^N. To a signed type that cannot hold the value: implementation-defined (gcc: wraps modulo 2^N).",
    ],
    mistakes: [
      "Comparing `int` with `unsigned` (or `size_t`): the `int` becomes a huge unsigned value when negative. Keep both sides the same type, or check the sign first; `-Wextra` enables `-Wsign-compare` to catch this.",
      "Multiplying two `uint16_t` values: `65535 * 65535` is computed in `int` and overflows (UB). Cast one operand: `(uint32_t)a * b`.",
      "Expecting `~(uint8_t)x` to be a byte: it is a negative `int`. Cast or mask the result: `(uint8_t)~x` or `~x & 0xFF`.",
      "Getting integer division in a floating formula, e.g. `double avg = sum / n;` with `int`s. Convert one operand first: `(double)sum / n`.",
    ],
    related: ['type-int', 'type-unsigned-int', 'type-char', 'type-intn-t', 'type-float', 'type-double'],
    lessons: ['m3-overflow', 'm3-conversions', 'm1-signed', 'm3-ub'],
    aliases: ['integer promotion', 'usual arithmetic conversions', 'implicit conversion', 'type conversion', 'signed unsigned comparison', 'truncation', 'cast', 'promotion rules'],
  },
];
