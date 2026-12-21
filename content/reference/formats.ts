import type { RefEntry } from './types';

// printf/scanf format specifiers. Explanations follow lesson m6-format (glibc, x86-64 Linux).

export const ENTRIES: RefEntry[] = [
  // ---------------------------------------------------------------- Integer conversions
  {
    id: 'fmt-d', name: '%d', cat: 'format', group: 'Integer conversions',
    syntax: '%[flags][width][.precision][length]d   %[flags][width][.precision][length]i',
    summary: 'Prints a signed int in decimal; %i is the same in printf but also accepts octal and hex prefixes in scanf.',
    explain: [
      '`%d` takes an `int` argument and prints it in base 10, with a `-` sign when it is negative. Width pads on the left (or the right with the `-` flag), the `0` flag pads with zeros, and `+` or a space forces a sign position. The precision is the **minimum number of digits**: `%.3d` prints `007`.',
      'For other sizes add a length modifier: `%hhd` (signed char), `%hd` (short), `%ld` (long), `%lld` (long long), `%jd` (intmax_t), `%td` (ptrdiff_t). printf cannot see the type of its arguments; it trusts the format. `char` and `short` arguments are promoted to `int` on the way in, so plain `%d` prints them correctly.',
      'In printf, `%i` is identical to `%d`. In **scanf** they differ: `%d` always reads decimal, while `%i` reads the number the way a C constant is written, so `010` is 8 and `0x1f` is 31. That makes `%i` a trap for input such as zero-padded dates.',
    ],
    examples: [
      {
        title: 'Zero-padded IDs, alignment and signs',
        code: `#include <stdio.h>

int main(void) {
    int ids[] = {7, 42, 12345};
    for (int i = 0; i < 3; i++)
        printf("ID-%05d|%5d|%-5d|\\n", ids[i], ids[i], ids[i]);
    printf("%+d %+d % d\\n", 5, -5, 5);
    printf("%d\\n", -2147483647 - 1);
    return 0;
}
`,
        output: 'ID-00007|    7|7    |\nID-00042|   42|42   |\nID-12345|12345|12345|\n+5 -5  5\n-2147483648\n',
        note: 'A value wider than the field (12345 in %05d) is printed whole; the width is only a minimum.',
      },
      {
        title: '%d versus %i in scanf',
        code: `#include <stdio.h>

int main(void) {
    int a, b, c;
    int n = sscanf("010 0x1f 010", "%i %i %d", &a, &b, &c);
    printf("%d items: %d %d %d\\n", n, a, b, c);
    return 0;
}
`,
        output: '3 items: 8 31 10\n',
        note: '%i treats a leading 0 as octal and 0x as hex; %d reads 010 as ten.',
      },
      {
        title: 'Print an int',
        code: `#include <stdio.h>

int main(void) {
    int ports = 48;
    int vlan = -1;
    printf("ports: %d\\n", ports);
    printf("vlan: %d\\n", vlan);
    printf("%d + %d = %d\\n", ports, 4, ports + 4);
    return 0;
}
`,
        output: 'ports: 48\nvlan: -1\n48 + 4 = 52\n',
      },
    ],
    behavior: [
      'Argument type: `int` (after promotion of char and short). With `l`, `ll`, `j`, `z`, `t`, `h`, `hh` the type changes; see the length modifier entry.',
      'Passing a `long`, `size_t` or `double` to `%d` is undefined behavior. On x86-64 a `double` goes in an xmm register, so `%d` reads whatever happens to be in the next integer register (rsi, rdx, ...).',
      '`%.0d` with the value 0 prints nothing at all (zero digits are allowed when the precision is 0).',
      'The `0` flag is ignored when a precision is given or when `-` is also present.',
      'INT_MIN prints as `-2147483648`; printf handles it without overflow.',
    ],
    mistakes: [
      'Printing `sizeof` or `strlen` results with `%d`: they are `size_t`. Use `%zu`.',
      'Reading user dates with `scanf("%i", ...)`: "08" is an invalid octal number and stops at "0". Use `%d` for decimal input.',
      'Printing a `long` or `int64_t` with `%d`: use `%ld`, or `PRId64` from <inttypes.h> for fixed-width types.',
    ],
    related: ['fmt-u', 'fmt-x', 'fmt-flags', 'fmt-width', 'fmt-precision', 'fmt-length', 'fmt-inttypes'],
    lessons: ['m3-printf', 'm6-format'],
    aliases: ['%i', 'decimal', 'integer', 'int', 'printf', 'signed', 'zero padding'],
  },
  {
    id: 'fmt-u', name: '%u', cat: 'format', group: 'Integer conversions',
    syntax: '%[flags][width][.precision][length]u',
    summary: 'Prints an unsigned int in decimal.',
    explain: [
      '`%u` takes an `unsigned int` and prints it in base 10. There is never a sign: the bits are read as an unsigned number, so the bit pattern of -1 prints as `4294967295` (2³² − 1).',
      'Use the length modifiers for wider types: `%lu` for `unsigned long`, `%llu` for `unsigned long long`, `%zu` for `size_t`, `%ju` for `uintmax_t`. For `uint64_t` and friends use `PRIu64` and the other <inttypes.h> macros, because `uint64_t` is `unsigned long` on x86-64 Linux but `unsigned long long` on other platforms.',
      'The `+` and space flags have no effect on unsigned conversions, since there is no sign to show.',
    ],
    examples: [
      {
        title: 'Unsigned values and sizes',
        code: `#include <stdio.h>

int main(void) {
    int n = -1;
    unsigned long big = 4000000000UL;
    size_t len = sizeof(int[10]);
    printf("%u\\n", (unsigned)n);
    printf("%lu\\n", big);
    printf("%zu bytes\\n", len);
    printf("[%8u]\\n", 255u);
    return 0;
}
`,
        output: '4294967295\n4000000000\n40 bytes\n[     255]\n',
      },
      {
        title: 'Interface counters in columns',
        code: `#include <stdio.h>

int main(void) {
    const char *ifname[] = {"eth0", "eth1", "lo"};
    unsigned rx[] = {4000000000u, 1532u, 87u};
    unsigned drops[] = {12u, 0u, 0u};
    printf("%-5s %10s %6s\\n", "IF", "RX", "DROPS");
    for (int i = 0; i < 3; i++)
        printf("%-5s %10u %6u\\n", ifname[i], rx[i], drops[i]);
    return 0;
}
`,
        output: 'IF            RX  DROPS\neth0  4000000000     12\neth1        1532      0\nlo            87      0\n',
        note: '4000000000 does not fit in an `int`; as `unsigned` it does, and `%u` prints it correctly.',
      },
      {
        title: 'A counter delta across wraparound',
        code: `#include <stdio.h>

int main(void) {
    unsigned before = 4294967290u;      /* 32-bit counter near its limit */
    unsigned after = before + 10u;      /* wraps past 4294967295 to 4 */
    printf("before=%u after=%u\\n", before, after);
    printf("delta=%u\\n", after - before);
    printf("as %%d: %d\\n", (int)before);
    return 0;
}
`,
        output: 'before=4294967290 after=4\ndelta=10\nas %d: -6\n',
        note: 'Unsigned arithmetic wraps modulo 2³², so `after - before` is still 10. Converting 4294967290 to `int` gives -6 (implementation-defined; glibc on x86-64 Linux).',
      },
    ],
    behavior: [
      'Argument type: `unsigned int`; `%hhu` and `%hu` convert the promoted int back to unsigned char/short before printing.',
      'Passing a negative `int` to `%u` prints its two\'s complement bit pattern as unsigned; gcc only warns about this with -Wformat-signedness.',
      'In scanf, `%u` accepts an optional minus sign and negates the result in unsigned arithmetic, so "-1" stores 4294967295.',
    ],
    mistakes: [
      'Using `%d` for `size_t`: wrong size on 64-bit systems. Use `%zu`.',
      'Expecting scanf `%u` to reject negative input: it does not. Read into a signed type and check the range, or parse with strtoul and check for a minus sign.',
    ],
    related: ['fmt-d', 'fmt-x', 'fmt-o', 'fmt-length', 'fmt-inttypes'],
    lessons: ['m3-printf', 'm6-format', 'm1-signed'],
    aliases: ['unsigned', 'size_t', '%zu', '%lu', 'printf'],
  },
  {
    id: 'fmt-o', name: '%o', cat: 'format', group: 'Integer conversions',
    syntax: '%[flags][width][.precision][length]o',
    summary: 'Prints an unsigned int in octal (base 8).',
    explain: [
      '`%o` prints an `unsigned int` in base 8, without any prefix. The `#` flag adds a leading `0` so the output reads like a C octal constant (`%#o` of 493 is `0755`); for the value 0 it prints just `0`.',
      'The main real-world use is Unix permission bits: each octal digit is one group of three bits (read, write, execute for owner, group, other), so `mode & 0777` printed with `%o` gives the familiar `644` or `755`.',
    ],
    examples: [
      {
        title: 'File permission bits',
        code: `#include <stdio.h>

int main(void) {
    unsigned modes[] = {0644, 0755, 0600};
    for (int i = 0; i < 3; i++)
        printf("%o %#o %04o\\n", modes[i], modes[i], modes[i] & 07u);
    printf("%o %#o\\n", 8u, 0u);
    return 0;
}
`,
        output: '644 0644 0004\n755 0755 0005\n600 0600 0000\n10 0\n',
      },
      {
        title: 'One number in three bases',
        code: `#include <stdio.h>

int main(void) {
    unsigned n = 64;
    printf("decimal %u\\n", n);
    printf("octal   %o\\n", n);
    printf("hex     %x\\n", n);
    return 0;
}
`,
        output: 'decimal 64\noctal   100\nhex     40\n',
      },
      {
        title: 'Decimal 755 is not mode 0755',
        code: `#include <stdio.h>

int main(void) {
    unsigned wrong = 755, right = 0755, parsed;
    printf("wrong: %o\\n", wrong);
    printf("right: %o (decimal %u)\\n", right, right);
    if (sscanf("644", "%o", &parsed) == 1)
        printf("parsed \\"644\\" with %%o: %u decimal, %o octal\\n", parsed, parsed);
    return 0;
}
`,
        output: 'wrong: 1363\nright: 755 (decimal 493)\nparsed "644" with %o: 420 decimal, 644 octal\n',
        note: 'Without the leading 0 the constant is decimal, and `%o` exposes the mistake. scanf `%o` reads the digits as octal even without a leading 0.',
      },
    ],
    behavior: [
      'Argument type: `unsigned int`; use `%lo`, `%llo`, `%zo` and so on for wider types.',
      '`#` increases the precision just enough to make the first digit a 0; it never adds a second 0.',
      'In scanf, `%o` reads octal digits with or without a leading 0 and stores into an `unsigned int *`.',
    ],
    mistakes: [
      'Writing a permission as decimal 755 in code and printing it with `%o`: you get `1363`. Write the constant as `0755`.',
      'Expecting `%o` to print a negative number with a sign: the bits are read as unsigned. Cast and think in unsigned terms.',
    ],
    related: ['fmt-x', 'fmt-u', 'fmt-flags'],
    lessons: ['m6-format', 'm1-octal-hex'],
    aliases: ['octal', 'base 8', 'permissions', 'chmod', 'printf'],
  },
  {
    id: 'fmt-x', name: '%x', cat: 'format', group: 'Integer conversions',
    syntax: '%[flags][width][.precision][length]x   %[flags][width][.precision][length]X',
    summary: 'Prints an unsigned int in hexadecimal, with lowercase (%x) or uppercase (%X) digits.',
    explain: [
      '`%x` prints an `unsigned int` in base 16 using `0123456789abcdef`; `%X` uses `ABCDEF`. There is no prefix unless you add the `#` flag, which gives `0x` (or `0X`) for any nonzero value.',
      'For hex dumps, combine a width and the `0` flag: `%02x` always prints two digits per byte. Note that `%#010x` counts the `0x` in the width, so it gives `0x` plus 8 digits. Bytes stored in a `char` that may be signed should be cast to `unsigned char` first, otherwise 0xff becomes -1 and prints as `ffffffff`.',
      'Use `%lx`/`%llx` for long and long long, `%hhx` for a byte, and `PRIx64`/`PRIX32` for fixed-width types. In scanf, `%x` accepts an optional `0x` prefix and stores into an `unsigned int *`; `%hhx` stores into an `unsigned char *`, which is the clean way to parse a MAC address.',
    ],
    examples: [
      {
        title: 'Hex dump and prefixes',
        code: `#include <stdio.h>

int main(void) {
    unsigned char buf[] = {0xde, 0xad, 0xbe, 0xef, 0x00, 0x0a};
    for (size_t i = 0; i < sizeof buf; i++)
        printf("%02x ", buf[i]);
    printf("\\n");
    printf("%x %X %#x %#010x %#x\\n", 255u, 255u, 255u, 255u, 0u);
    printf("%x\\n", (unsigned)-1);
    return 0;
}
`,
        output: 'de ad be ef 00 0a \n' + 'ff FF 0xff 0x000000ff 0\n' + 'ffffffff\n',
      },
      {
        title: 'Parse and reprint a MAC address with %hhx',
        code: `#include <stdio.h>

int main(void) {
    unsigned char m[6];
    int n = sscanf("00:1a:2B:3c:4D:5e", "%hhx:%hhx:%hhx:%hhx:%hhx:%hhx",
                   &m[0], &m[1], &m[2], &m[3], &m[4], &m[5]);
    printf("%d fields\\n", n);
    printf("%02X-%02X-%02X-%02X-%02X-%02X\\n", m[0], m[1], m[2], m[3], m[4], m[5]);
    return 0;
}
`,
        output: '6 fields\n00-1A-2B-3C-4D-5E\n',
        note: 'scanf hex input is case-insensitive; the output case is chosen by x or X.',
      },
      {
        title: 'Print a value in hex',
        code: `#include <stdio.h>

int main(void) {
    unsigned flags = 0x2a;
    printf("%x\\n", flags);
    printf("%X\\n", 48879u);
    printf("0x%04x\\n", flags);
    return 0;
}
`,
        output: '2a\nBEEF\n0x002a\n',
      },
    ],
    behavior: [
      'Argument type: `unsigned int`. An `int` argument is accepted by gcc and printed as its unsigned bit pattern.',
      '`#` adds `0x`/`0X` only for nonzero values: `%#x` of 0 prints `0`.',
      'The width includes the `0x` prefix: `%#06x` of 1 is `0x0001`.',
      'scanf `%x` skips whitespace, accepts an optional sign and an optional `0x`/`0X` prefix.',
    ],
    mistakes: [
      'Dumping a plain `char` buffer with `%02x`: bytes ≥ 0x80 are negative and print as `ffffff80`. Use `unsigned char`, or cast each byte.',
      'Parsing a byte with scanf `%x` into an `unsigned char`: `%x` writes 4 bytes and overruns. Use `%hhx`, or `SCNx8` with a `uint8_t`.',
      'Writing `0x%x` and `%#x` interchangeably: they differ for 0 (`0x0` versus `0`). Pick `0x%x` when the prefix must always appear.',
    ],
    related: ['fmt-o', 'fmt-u', 'fmt-flags', 'fmt-width', 'fmt-length', 'fmt-inttypes', 'fmt-p'],
    lessons: ['m3-printf', 'm6-format', 'm1-octal-hex'],
    aliases: ['%X', 'hex', 'hexadecimal', 'hex dump', 'base 16', 'mac address', '%02x', 'printf'],
  },

  // ---------------------------------------------------------------- Floating-point conversions
  {
    id: 'fmt-f', name: '%f', cat: 'format', group: 'Floating-point conversions',
    syntax: '%[flags][width][.precision][L]f   %[flags][width][.precision][L]F',
    summary: 'Prints a double in fixed-point decimal notation, 6 digits after the point by default.',
    explain: [
      '`%f` prints a `double` as `[-]ddd.dddddd`. The precision is the number of digits after the point (default 6); `%.0f` prints no point at all unless the `#` flag is present. `%F` is the same except infinity and NaN print as `INF` and `NAN` instead of `inf` and `nan`.',
      'glibc rounds the **exact stored binary value**, not the decimal you typed. 2.675 is stored as 2.67499999999999982236431605997495353221893310546875, so `%.2f` prints `2.67`. When the stored value is exactly halfway, it rounds **ties to even**: `%.0f` of 0.5, 1.5 and 2.5 prints `0 2 2`.',
      'A `float` argument is promoted to `double` when passed through `...`, so `%f` prints both float and double; there is no separate float conversion in printf. `%lf` is accepted and means the same as `%f` in printf (C99 and later). `long double` needs `%Lf`. scanf is different: there `%f` stores a float and `%lf` a double.',
      'For money, do not rely on rounding floating values; keep amounts as integer cents and print them with `%ld.%02ld`.',
    ],
    examples: [
      {
        title: 'Precision and rounding of the stored value',
        code: `#include <stdio.h>

int main(void) {
    printf("%f\\n", 3.14159265);
    printf("%.2f %.2f\\n", 2.675, 1.005);
    printf("%.0f %.0f %.0f\\n", 0.5, 1.5, 2.5);
    printf("%.20f\\n", 0.1);
    printf("[%8.2f][%-8.2f][%08.2f]\\n", 3.14159, 3.14159, -3.14159);
    float f = 0.1f;
    printf("%f %.10f\\n", f, f);
    return 0;
}
`,
        output: '3.141593\n2.67 1.00\n0 2 2\n0.10000000000000000555\n[    3.14][3.14    ][-0003.14]\n0.100000 0.1000000015\n',
        note: '0.1f is promoted to double, so %.10f shows the float\'s exact value, which is further from 0.1 than the double is.',
      },
      {
        title: 'Money as integer cents',
        code: `#include <stdio.h>

int main(void) {
    long price_cents = 1999;
    int qty = 3;
    long total = price_cents * qty;
    printf("%-8s %10s\\n", "item", "amount");
    printf("%-8s %6ld.%02ld\\n", "widget", total / 100, total % 100);
    printf("%-8s %10.2f\\n", "as float", total / 100.0);
    return 0;
}
`,
        output: 'item         amount\nwidget       59.97\nas float      59.97\n',
      },
      {
        title: 'Default precision is six digits',
        code: `#include <stdio.h>

int main(void) {
    double temp = 21.5;
    printf("%f\\n", temp);
    printf("%.1f C\\n", temp);
    printf("%8.2f|\\n", temp);
    return 0;
}
`,
        output: '21.500000\n21.5 C\n   21.50|\n',
      },
    ],
    behavior: [
      'Argument type: `double` (float is promoted); `long double` with `%Lf`.',
      'Rounding uses the exact binary value and the current rounding mode (round-to-nearest, ties to even, by default).',
      'Infinity prints as `inf`/`INF`, NaN as `nan`/`NAN`, with a `-` if the sign bit is set; the `0` flag does not pad them with zeros.',
      'Large values print every integer digit: `%f` of 1e300 produces a 301-digit integer part.',
      'Passing an `int` to `%f` is undefined behavior: on x86-64 printf reads xmm0, not the integer register, and prints garbage (often 0.000000).',
    ],
    mistakes: [
      'Expecting `%.2f` to round 2.675 up: the stored value is below 2.675. Round integer cents yourself, or accept the binary result.',
      'Printing an integer with `%f` (`printf("%f", 5)`): undefined behavior. Write `5.0` or cast to double.',
      'Using `%f` in scanf to read into a `double`: stores only 4 bytes. Use `%lf` for double in scanf.',
    ],
    related: ['fmt-e', 'fmt-g', 'fmt-a', 'fmt-precision', 'fmt-flags', 'fmt-scanf'],
    lessons: ['m3-printf', 'm6-format', 'm1-float'],
    aliases: ['%F', '%lf', 'float', 'double', 'decimal point', 'rounding', 'money', 'printf'],
  },
  {
    id: 'fmt-e', name: '%e', cat: 'format', group: 'Floating-point conversions',
    syntax: '%[flags][width][.precision][L]e   %[flags][width][.precision][L]E',
    summary: 'Prints a double in scientific notation, d.dddddde±dd.',
    explain: [
      '`%e` prints one nonzero digit before the point (unless the value is 0), then `precision` digits after it (default 6), then `e`, a sign, and at least two exponent digits: `12345.678` becomes `1.234568e+04`. `%E` uses a capital `E` and prints `INF`/`NAN`.',
      'The value is rounded the same way as `%f` (exact stored value, ties to even). `%.0e` drops the point; `#` keeps it (`5.e+00`). Use `%e` when magnitudes vary wildly, such as physical constants or error terms.',
    ],
    examples: [
      {
        title: 'Scientific notation',
        code: `#include <stdio.h>

int main(void) {
    printf("%e\\n", 12345.678);
    printf("%.2e\\n", 0.000123);
    printf("%E\\n", 6.02214076e23);
    printf("%e\\n", 0.0);
    printf("%.0e %#.0e\\n", 5.0, 5.0);
    printf("%e\\n", 1e-300);
    return 0;
}
`,
        output: '1.234568e+04\n1.23e-04\n6.022141E+23\n0.000000e+00\n5e+00 5.e+00\n1.000000e-300\n',
      },
      {
        title: 'Link rates in scientific notation',
        code: `#include <stdio.h>

int main(void) {
    const char *link[] = {"serial", "fast-eth", "10G", "400G"};
    double bps[] = {9600, 1e8, 1e10, 4e11};
    for (int i = 0; i < 4; i++)
        printf("%-9s %.2e bit/s\\n", link[i], bps[i]);
    return 0;
}
`,
        output: 'serial    9.60e+03 bit/s\nfast-eth  1.00e+08 bit/s\n10G       1.00e+10 bit/s\n400G      4.00e+11 bit/s\n',
        note: 'Every value takes the same width, which keeps very different magnitudes aligned.',
      },
      {
        title: 'Rounding can carry into the exponent',
        code: `#include <stdio.h>

int main(void) {
    printf("%.2e\\n", 9.994);
    printf("%.2e\\n", 9.996);
    printf("%e\\n", 1e100);
    printf("%e\\n", 0.0);
    return 0;
}
`,
        output: '9.99e+00\n1.00e+01\n1.000000e+100\n0.000000e+00\n',
        note: '9.996 rounds to 10.0, so the mantissa becomes 1.00 and the exponent goes up by one. The exponent has at least two digits and grows to three when needed.',
      },
    ],
    behavior: [
      'Argument type: `double`; `long double` with `%Le`.',
      'The exponent has at least two digits and grows to three when needed (`e-300`).',
      'Zero prints as `0.000000e+00`; negative zero as `-0.000000e+00`.',
    ],
    mistakes: [
      'Using `%e` to print an integer: undefined behavior, as with `%f`. Convert to double first.',
      'Expecting `%e` to choose the shortest form: that is `%g`.',
    ],
    related: ['fmt-f', 'fmt-g', 'fmt-a', 'fmt-precision'],
    lessons: ['m6-format', 'm1-float'],
    aliases: ['%E', 'scientific', 'exponent', 'exponential', 'printf'],
  },
  {
    id: 'fmt-g', name: '%g', cat: 'format', group: 'Floating-point conversions',
    syntax: '%[flags][width][.precision][L]g   %[flags][width][.precision][L]G',
    summary: 'Prints a double in %f or %e style, whichever suits its magnitude, with trailing zeros removed.',
    explain: [
      'For `%g` the precision P is the number of **significant** digits (default 6; 0 counts as 1). Let X be the exponent that `%e` would print. If **P > X ≥ −4**, the value is printed in `%f` style with precision P − 1 − X; otherwise in `%e` style with precision P − 1. So `100000` prints as `100000`, `1000000` as `1e+06`, `0.0001` as `0.0001` and `0.00001` as `1e-05`.',
      'Then trailing zeros after the point are removed, and the point too if nothing follows it, unless the `#` flag is given. `%G` uses `E`, `INF` and `NAN`. This makes `%g` a good default for showing a number to a human, but not for saving data: 6 significant digits lose information. Use `%.17g` to print a double so it reads back exactly.',
    ],
    examples: [
      {
        title: 'Where %g switches style',
        code: `#include <stdio.h>

int main(void) {
    double v[] = {100000, 1000000, 0.0001, 0.00001, 3.14159265, 2.50};
    for (int i = 0; i < 6; i++)
        printf("%g\\n", v[i]);
    printf("%#g %.3g %G\\n", 2.5, 1234.5, 1e-10);
    printf("%.17g\\n", 0.1);
    return 0;
}
`,
        output: '100000\n1e+06\n0.0001\n1e-05\n3.14159\n2.5\n2.50000 1.23e+03 1E-10\n0.10000000000000001\n',
      },
      {
        title: '%g drops trailing zeros',
        code: `#include <stdio.h>

int main(void) {
    printf("%g\\n", 2.5);
    printf("%g\\n", 100.0);
    printf("%g\\n", 0.125);
    printf("%f\\n", 2.5);
    return 0;
}
`,
        output: '2.5\n100\n0.125\n2.500000\n',
      },
      {
        title: 'Compact sensor log with %.4g',
        code: `#include <stdio.h>

int main(void) {
    const char *name[] = {"temp", "volts", "leak_A", "count"};
    double v[] = {41.25, 3.3, 0.0000123, 1234567.0};
    for (int i = 0; i < 4; i++)
        printf("%s=%.4g\\n", name[i], v[i]);
    return 0;
}
`,
        output: 'temp=41.25\nvolts=3.3\nleak_A=1.23e-05\ncount=1.235e+06\n',
        note: '%.4g keeps four significant digits and picks the shorter style for each value.',
      },
    ],
    behavior: [
      'Argument type: `double`; `long double` with `%Lg`.',
      'Precision is significant digits, not digits after the point.',
      'The `#` flag keeps trailing zeros and the decimal point.',
      '`%.17g` (DBL_DECIMAL_DIG) is enough to round-trip any double through text; `%g` alone is not.',
    ],
    mistakes: [
      'Writing doubles to a file with `%g` and reading them back: values change. Use `%.17g` or `%a`.',
      'Expecting `%.2g` to mean two decimals: it means two significant digits (`%.2g` of 3.14159 is `3.1`). Use `%.2f` for two decimals.',
    ],
    related: ['fmt-f', 'fmt-e', 'fmt-a', 'fmt-precision', 'fmt-flags'],
    lessons: ['m6-format', 'm1-float'],
    aliases: ['%G', 'general', 'significant digits', 'shortest', 'printf'],
  },
  {
    id: 'fmt-a', name: '%a', cat: 'format', group: 'Floating-point conversions',
    syntax: '%[flags][width][.precision][L]a   %[flags][width][.precision][L]A',
    summary: 'Prints the exact binary value of a double as a hexadecimal floating constant, 0x1.hhhhp±d.',
    explain: [
      '`%a` writes a double the way it is stored: a hex mantissa and a binary exponent written in decimal. `1.0` is `0x1p+0` (1 × 2⁰), `0.5` is `0x1p-1`, and `0.1` is `0x1.999999999999ap-4`, which shows the repeating pattern of 1/10 in binary and the final rounded `a`. `%A` uses capital letters and `0X`/`P`.',
      'Without a precision, glibc prints exactly as many hex digits as needed, so the output is **exact** and reads back to the same bits with `strtod` or a C source constant. That makes `%a` the right tool for debugging floating-point surprises such as `0.1 + 0.2 != 0.3`: the last hex digit shows the one-bit difference.',
    ],
    examples: [
      {
        title: 'Exact binary values',
        code: `#include <stdio.h>

int main(void) {
    printf("%a\\n", 0.1);
    printf("%a %a\\n", 1.0, 0.5);
    printf("%A\\n", 255.0);
    printf("%.3a\\n", 1.0 / 3);
    printf("%a\\n%a\\n", 0.1 + 0.2, 0.3);
    return 0;
}
`,
        output: '0x1.999999999999ap-4\n0x1p+0 0x1p-1\n0X1.FEP+7\n0x1.555p-2\n0x1.3333333333334p-2\n0x1.3333333333333p-2\n',
        note: '0.1 + 0.2 and 0.3 differ in the last bit of the mantissa.',
      },
      {
        title: 'Round-trip a double exactly through text',
        code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    double x = 1.0 / 3;
    char buf[64];
    snprintf(buf, sizeof buf, "%a", x);
    double y = strtod(buf, NULL);
    printf("text: %s\\n", buf);
    printf("exact: %s\\n", x == y ? "yes" : "no");
    return 0;
}
`,
        output: 'text: 0x1.5555555555555p-2\nexact: yes\n',
        note: 'Hex float text holds every bit of the mantissa, so strtod gets the same double back. The text form is glibc on x86-64 Linux.',
      },
      {
        title: 'Why 0.1 summed ten times is not 1.0',
        code: `#include <stdio.h>

int main(void) {
    double sum = 0.0;
    for (int i = 0; i < 10; i++)
        sum += 0.1;
    printf("%%.1f: %.1f\\n", sum);
    printf("%%a:   %a\\n", sum);
    printf("1.0:  %a\\n", 1.0);
    printf("equal: %s\\n", sum == 1.0 ? "yes" : "no");
    return 0;
}
`,
        output: '%.1f: 1.0\n%a:   0x1.fffffffffffffp-1\n1.0:  0x1p+0\nequal: no\n',
        note: '%.1f hides the error; %a shows the mantissa one step below 1.0. Hex digit layout is glibc on x86-64 Linux.',
      },
    ],
    behavior: [
      'Argument type: `double`; `long double` with `%La` (on x86-64 glibc prints the 80-bit format with a leading hex digit other than 1: `%La` of 0.1L is `0xc.ccccccccccccccdp-7`).',
      'The leading digit is 1 for normal doubles; subnormals print with `0x0.` and exponent `-1022`.',
      'scanf `%a`, `%e`, `%f` and `%g` all accept hex floats, as does strtod.',
    ],
    mistakes: [
      'Reading the exponent as hex: it is a power of two written in decimal (`p-4` means × 2⁻⁴).',
      'Comparing doubles by printing them with `%f` or `%g`: rounding hides differences. Print with `%a` to see the real bits.',
    ],
    related: ['fmt-f', 'fmt-e', 'fmt-g'],
    lessons: ['m6-format', 'm1-float'],
    aliases: ['%A', 'hex float', 'hexadecimal floating', 'exact', 'ieee 754', 'printf'],
  },

  // ---------------------------------------------------------------- Characters and strings
  {
    id: 'fmt-c', name: '%c', cat: 'format', group: 'Characters and strings',
    syntax: '%[-][width]c',
    summary: 'Prints a single character, given as an int.',
    explain: [
      '`%c` takes an `int` (a `char` is promoted to int) and prints it converted to `unsigned char`, so 65 and `\'A\'` print the same. Only the `-` flag and the width have an effect; precision is not meaningful.',
      'In scanf `%c` behaves very differently: it does **not** skip whitespace, and it reads exactly one character (or exactly `width` characters, with no `\'\\0\'` added). See the scanf %c entry.',
    ],
    examples: [
      {
        title: 'Characters from codes',
        code: `#include <stdio.h>

int main(void) {
    printf("[%c][%3c][%-3c]\\n", 'A', 'B', 'C');
    printf("%c%c%c\\n", 72, 105, 33);
    for (int i = 0; i < 5; i++)
        printf("%c", 'a' + i);
    printf("\\n");
    return 0;
}
`,
        output: '[A][  B][C  ]\nHi!\nabcde\n',
      },
      {
        title: 'Printable bytes, dots for the rest',
        code: `#include <stdio.h>
#include <ctype.h>

int main(void) {
    unsigned char pkt[] = {'G', 'E', 'T', ' ', '/', 0x0d, 0x0a, 0x00, 0x7f, 'o', 'k'};
    for (size_t i = 0; i < sizeof pkt; i++)
        printf("%c", isprint(pkt[i]) ? pkt[i] : '.');
    printf("\\n");
    return 0;
}
`,
        output: 'GET /....ok\n',
        note: 'This is the right-hand column of every hex dump: control bytes become `.` so they cannot disturb the terminal.',
      },
      {
        title: '%c prints one byte of its int',
        code: `#include <stdio.h>

int main(void) {
    int big = 0x141;          /* 321: does not fit in a byte */
    printf("[%c]\\n", big);
    printf("[%c]\\n", 'A' + 25);
    printf("[%d]\\n", 'A');
    return 0;
}
`,
        output: '[A]\n[Z]\n[65]\n',
        note: 'The int argument is converted to `unsigned char`, so 0x141 prints as 0x41, `A`. `%d` on a character shows its code instead.',
      },
    ],
    behavior: [
      'Argument type: `int`, converted to `unsigned char`. `%lc` takes a `wint_t` and prints a wide character.',
      '`%c` with 0 writes a real NUL byte to the output.',
      'One `%c` prints one byte; a UTF-8 character such as é needs `%s` with a string.',
    ],
    mistakes: [
      'Printing a string with `%c` (`printf("%c", "A")`): passes a pointer. Use `\'A\'` (single quotes) or `%s`.',
      'Printing a digit value with `%c` (`printf("%c", 7)`): prints control code 7. Add `\'0\'` (`7 + \'0\'`) or use `%d`.',
    ],
    related: ['fmt-s', 'fmt-scanf-c', 'fmt-escapes'],
    lessons: ['m3-printf', 'm6-format', 'm1-text'],
    aliases: ['char', 'character', 'putchar', 'printf'],
  },
  {
    id: 'fmt-s', name: '%s', cat: 'format', group: 'Characters and strings',
    syntax: '%[-][width][.precision]s',
    summary: 'Prints the characters of a null-terminated string, or at most precision bytes of it.',
    explain: [
      '`%s` takes a `char *` and prints bytes until the `\'\\0\'`. The width pads on the left (right with `-`), which is how aligned text tables are made: `%-10s` left-justifies in a 10-character column.',
      'The precision is the **maximum number of bytes** to print: `%.3s` prints at most 3, and with a precision the array does not even need a terminator as long as it has that many bytes. `%.*s` takes the length from an int argument, which prints a slice of a larger string without copying it.',
      'Passing `NULL` is undefined behavior. glibc prints `(null)` in many cases, but gcc may turn `printf("%s\\n", p)` into `puts(p)`, which crashes on NULL. Never rely on it.',
    ],
    examples: [
      {
        title: 'Width, precision and justification',
        code: `#include <stdio.h>

int main(void) {
    const char *name = "printf";
    printf("[%s]\\n", name);
    printf("[%10s]\\n", name);
    printf("[%-10s]\\n", name);
    printf("[%.3s]\\n", name);
    printf("[%10.3s]\\n", name);
    return 0;
}
`,
        output: '[printf]\n[    printf]\n[printf    ]\n[pri]\n[       pri]\n',
      },
      {
        title: 'An aligned table',
        code: `#include <stdio.h>

int main(void) {
    const char *item[] = {"apple", "watermelon", "fig"};
    double price[] = {0.5, 3.25, 12};
    printf("%-10s %8s\\n", "item", "price");
    for (int i = 0; i < 3; i++)
        printf("%-10s %8.2f\\n", item[i], price[i]);
    return 0;
}
`,
        output: 'item          price\napple          0.50\nwatermelon     3.25\nfig           12.00\n',
      },
      {
        title: 'Measure first with snprintf',
        code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int need = snprintf(NULL, 0, "%s-%05d", "order", 42);
    char *buf = malloc((size_t)need + 1);
    if (!buf) return 1;
    snprintf(buf, (size_t)need + 1, "%s-%05d", "order", 42);
    printf("%d \\"%s\\"\\n", need, buf);
    free(buf);
    return 0;
}
`,
        output: '11 "order-00042"\n',
        note: 'snprintf returns the length the full output needs (excluding the terminator), even when the buffer is too small or NULL.',
      },
    ],
    behavior: [
      'Argument type: `char *` (also `const char *`, `signed/unsigned char *`). `%ls` takes a `wchar_t *`.',
      'Without a precision the string must be null-terminated; with `%.Ns` at most N bytes are read.',
      'Width and precision count bytes, not characters: UTF-8 text with accents misaligns columns.',
      '`NULL` is undefined behavior; glibc prints `(null)` for printf but the call may be rewritten to `puts`, which segfaults.',
    ],
    mistakes: [
      'Passing a `char` to `%s` (`printf("%s", c)`): printf treats the byte as an address and crashes. Use `%c`.',
      'Calling `printf(user_input)`: the input becomes the format, and any `%` in it reads or writes memory. Use `printf("%s", user_input)` or `fputs`.',
      'Truncating with `%10s` expecting at most 10 characters: width never cuts. Use `%.10s` (or `%10.10s` for an exact column).',
    ],
    related: ['fmt-c', 'fmt-width', 'fmt-precision', 'fmt-scanset', 'fmt-scanf', 'fmt-n'],
    lessons: ['m3-printf', 'm6-format', 'm3-strings', 'm6-stdio'],
    aliases: ['string', 'char *', 'table', 'align', 'padding', 'snprintf', 'printf'],
  },

  // ---------------------------------------------------------------- Pointers and counts
  {
    id: 'fmt-p', name: '%p', cat: 'format', group: 'Pointers and counts',
    syntax: '%[-][width]p',
    summary: 'Prints a void * pointer in an implementation-defined form; glibc uses 0x followed by lowercase hex.',
    explain: [
      '`%p` takes a `void *`. The C standard leaves the form to the implementation; glibc prints it like `%#lx` (for example `0x7ffd5a3c` or `0x1000`) and prints `(nil)` for a null pointer. Other C libraries print `0x0`, `00000000` or uppercase digits.',
      'The argument must be a `void *`: cast other object pointers with `(void *)p`. On x86-64 every pointer has the same size, so the cast does not change anything at run time, but without it the call is technically undefined and `-Wpedantic` warns. Function pointers cannot portably be converted to `void *` at all.',
      'Real stack and heap addresses differ on every run because of ASLR, so do not use `%p` output for anything that must be reproducible.',
    ],
    examples: [
      {
        title: '%p in glibc',
        code: `#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>

int main(void) {
    void *p = (void *)(uintptr_t)0x1000;
    printf("%p\\n", p);
    printf("%#lx\\n", (unsigned long)(uintptr_t)p);
    printf("%p\\n", (void *)NULL);
    printf("[%12p]\\n", p);
    printf("%#" PRIxPTR "\\n", (uintptr_t)p);
    return 0;
}
`,
        output: '0x1000\n0x1000\n(nil)\n[      0x1000]\n0x1000\n',
      },
      {
        title: 'A register map at fixed addresses',
        code: `#include <stdio.h>
#include <stdint.h>

int main(void) {
    uintptr_t base = 0x40021000;
    const char *reg[] = {"CTRL", "STATUS", "DATA"};
    for (int i = 0; i < 3; i++) {
        void *addr = (void *)(base + 4u * (uintptr_t)i);
        printf("%-6s %p\\n", reg[i], addr);
    }
    return 0;
}
`,
        output: 'CTRL   0x40021000\nSTATUS 0x40021004\nDATA   0x40021008\n',
        note: 'Turning an integer into a pointer is implementation-defined; glibc on x86-64 Linux prints it as lowercase hex with 0x. Addresses of real objects change between runs, so they are not printed here.',
      },
      {
        title: 'Read a pointer back with scanf %p',
        code: `#include <stdio.h>

int main(void) {
    int x = 5;
    char buf[32];
    void *back = NULL;
    snprintf(buf, sizeof buf, "%p", (void *)&x);
    int n = sscanf(buf, "%p", &back);
    printf("prefix: %.2s\\n", buf);
    printf("items: %d, same pointer: %s\\n", n, back == (void *)&x ? "yes" : "no");
    return 0;
}
`,
        output: 'prefix: 0x\nitems: 1, same pointer: yes\n',
        note: 'The address itself differs on every run (ASLR), so only facts that do not change are printed. scanf `%p` takes a `void **`.',
      },
    ],
    behavior: [
      'Argument type: `void *`.',
      'glibc: `0x` + lowercase hex without leading zeros; NULL prints as `(nil)`.',
      'scanf `%p` reads back what printf `%p` printed, on the same implementation, into a `void **`.',
      'For a portable numeric form, cast to `uintptr_t` and use `PRIxPTR` from <inttypes.h>.',
    ],
    mistakes: [
      'Printing a pointer with `%x` or `%d`: truncates it to 32 bits on x86-64 and is undefined. Use `%p` or `PRIxPTR`.',
      'Passing `int *` without a cast: works on Linux but is undefined by the standard. Write `(void *)ptr`.',
    ],
    related: ['fmt-x', 'fmt-inttypes', 'fmt-n'],
    lessons: ['m6-format', 'm6-stdio'],
    aliases: ['pointer', 'address', 'void *', 'nil', 'printf'],
  },
  {
    id: 'fmt-n', name: '%n', cat: 'format', group: 'Pointers and counts',
    syntax: '%[length]n',
    summary: 'Prints nothing; stores the number of characters output so far (printf) or input consumed so far (scanf) through an int *.',
    explain: [
      '`%n` consumes an `int *` argument and writes the count of characters produced so far by this call into it. With a length modifier the pointer type changes: `%hhn` writes a `signed char`, `%ln` a `long`, `%zn` a `size_t`. It does not count toward scanf\'s return value.',
      'Uses are rare: underlining a heading of unknown length, or in sscanf finding where parsing stopped (`"%d%n"` tells you how many characters the number took). The printf return value usually gives the same information more safely.',
      'It is the classic weapon of **format string attacks**: if an attacker controls the format, `%n` turns printf into a memory write. glibc with `_FORTIFY_SOURCE=2` aborts if `%n` appears in a format string stored in writable memory, gcc\'s `-Wformat-security` warns about `printf(var)`, and Microsoft\'s CRT disables `%n` by default.',
    ],
    examples: [
      {
        title: 'Counting printed characters',
        code: `#include <stdio.h>

int main(void) {
    int n1, n2;
    printf("Name: %s%n, age %d%n\\n", "Ada", &n1, 36, &n2);
    printf("%d %d\\n", n1, n2);
    int w;
    printf("Report for %s%n\\n", "March", &w);
    for (int i = 0; i < w; i++) putchar('-');
    putchar('\\n');
    return 0;
}
`,
        output: 'Name: Ada, age 36\n9 17\nReport for March\n----------------\n',
      },
      {
        title: 'How far did sscanf get?',
        code: `#include <stdio.h>

int main(void) {
    const char *s = "123abc";
    int v, used;
    int n = sscanf(s, "%d%n", &v, &used);
    printf("n=%d v=%d used=%d rest=%s\\n", n, v, used, s + used);
    return 0;
}
`,
        output: 'n=1 v=123 used=3 rest=abc\n',
        note: 'The return value is 1: %n does not count as an assigned item.',
      },
      {
        title: 'Underline a heading of any length',
        code: `#include <stdio.h>

int main(void) {
    const char *host = "switch-07";
    int ports = 48, len = 0;
    printf("%s: %d ports%n\\n", host, ports, &len);
    for (int i = 0; i < len; i++)
        putchar('=');
    putchar('\\n');
    return 0;
}
`,
        output: 'switch-07: 48 ports\n===================\n',
        note: '%n stores how many characters this printf call has produced so far; it prints nothing itself.',
      },
    ],
    behavior: [
      'Argument type: `int *` (or the pointer type selected by the length modifier).',
      'Flags, width and precision are not allowed with `%n`.',
      'In scanf, `%n` does not skip whitespace and is not counted in the return value.',
      'Hardened builds (`_FORTIFY_SOURCE=2`) abort on `%n` in a writable format string.',
    ],
    mistakes: [
      'Passing a user-controlled string as the format (`printf(buf)`): `%n` writes memory, `%x` leaks it. Always write `printf("%s", buf)` and build with `-Wformat -Wformat-security`.',
      'Passing an int (not a pointer) to `%n`: printf writes to that number as an address. Pass `&count`.',
    ],
    related: ['fmt-s', 'fmt-scanf', 'fmt-p', 'fmt-percent'],
    lessons: ['m6-format'],
    aliases: ['count', 'format string attack', 'format string vulnerability', 'security', 'printf', 'scanf'],
  },
  {
    id: 'fmt-percent', name: '%%', cat: 'format', group: 'Pointers and counts',
    syntax: '%%',
    summary: 'Prints a literal percent sign (printf) or matches one in the input (scanf).',
    explain: [
      'Because `%` starts every conversion, a literal percent sign in a format must be written `%%`. It consumes no argument. In scanf, `%%` matches a single `%` character in the input, after skipping whitespace.',
      'A lone `%` at the end of a format, or `%` followed by a character that is not a conversion, is undefined behavior; gcc warns about it with `-Wformat`. Only formats are affected: text printed through `%s` or `puts` needs no doubling.',
    ],
    examples: [
      {
        title: 'Percentages',
        code: `#include <stdio.h>

int main(void) {
    printf("Progress: %d%%\\n", 75);
    printf("[%5.1f%%]\\n", 99.5);
    int pct;
    int n = sscanf("load 42%", "load %d%%", &pct);
    printf("%d %d\\n", n, pct);
    return 0;
}
`,
        output: 'Progress: 75%\n[ 99.5%]\n1 42\n',
      },
      {
        title: 'A literal percent sign',
        code: `#include <stdio.h>

int main(void) {
    int used = 37;
    printf("disk used: %d%%\\n", used);
    printf("100%%\\n");
    return 0;
}
`,
        output: 'disk used: 37%\n100%\n',
      },
      {
        title: 'Build a format with %%',
        code: `#include <stdio.h>

int main(void) {
    char fmt[32];
    int width = 8;
    snprintf(fmt, sizeof fmt, "[%%-%ds] %%d%%%%\\n", width);
    printf("format is: %s", fmt);
    printf(fmt, "cpu", 93);
    printf(fmt, "memory", 41);
    return 0;
}
`,
        output: 'format is: [%-8s] %d%%\n[cpu     ] 93%\n[memory  ] 41%\n',
        note: 'Each layer of formatting turns `%%` into `%`, so a percent that must survive two printf calls is written `%%%%`.',
      },
    ],
    behavior: [
      'Consumes no argument and has no flags, width or precision.',
      'In a string passed to `%s`, a `%` is ordinary text and must not be doubled.',
      'Doubling is a printf/scanf rule, not a C string rule: in `"100%"` passed to `puts`, one `%` is correct.',
    ],
    mistakes: [
      'Writing `printf("100%\\n")`: `%\\n` is an invalid conversion. Write `100%%`.',
      'Doubling `%` in text printed with `%s` or `puts`: prints `%%`. Double only in format strings.',
    ],
    related: ['fmt-escapes', 'fmt-n'],
    lessons: ['m3-printf', 'm6-format'],
    aliases: ['percent', 'percent sign', '%', 'printf'],
  },

  // ---------------------------------------------------------------- Modifiers
  {
    id: 'fmt-flags', name: 'flags', cat: 'format', group: 'Modifiers',
    syntax: '%[- + space # 0][width][.precision][length]conversion',
    summary: 'The characters - + space # 0 right after the %: justification, sign, alternate form and zero padding.',
    explain: [
      'Flags come straight after the `%` (after `n$` if present), in any order, and each may appear once:',
      '```\n-      left-justify within the width (default is right)\n+      always print a sign for signed conversions\nspace  print a space where a + would go (ignored if + is present)\n#      alternate form: 0 prefix for %o, 0x/0X for %x/%X,\n       always print the point for %f %e %a, keep trailing zeros for %g\n0      pad with zeros after the sign/prefix instead of spaces\n```',
      'The `0` flag is ignored when `-` is also given, and for integer conversions it is ignored when a precision is given (`%08.3d` pads with spaces). gcc warns about such ignored flags under `-Wformat`, which is why they appear in no example below.',
    ],
    examples: [
      {
        title: 'Every flag',
        code: `#include <stdio.h>

int main(void) {
    printf("[%-6d][%6d]\\n", 42, 42);
    printf("[%+d][%+d][% d][% d]\\n", 42, -42, 42, -42);
    printf("[%#o][%#x][%#X]\\n", 8u, 255u, 255u);
    printf("[%06d][%06d][%#06x]\\n", 42, -42, 15u);
    printf("[%#.0f][%.0f][%#g]\\n", 3.0, 3.0, 3.0);
    return 0;
}
`,
        output: '[42    ][    42]\n[+42][-42][ 42][-42]\n[010][0xff][0XFF]\n[000042][-00042][0x000f]\n[3.][3][3.00000]\n',
        note: 'Zero padding goes after the sign and after the 0x prefix.',
      },
      {
        title: 'Temperature changes with a forced sign',
        code: `#include <stdio.h>

int main(void) {
    const char *room[] = {"lab", "server", "office"};
    double delta[] = {1.5, -0.25, 0.0};
    for (int i = 0; i < 3; i++)
        printf("%-7s %+6.2f C\\n", room[i], delta[i]);
    return 0;
}
`,
        output: 'lab      +1.50 C\nserver   -0.25 C\noffice   +0.00 C\n',
        note: '`+` shows the sign even on positive values and zero, so the column reads as a change.',
      },
      {
        title: 'When flags are ignored',
        code: `#include <stdio.h>

int main(void) {
    /* formats kept in a table, as a program might choose them at run time */
    const char *fmt[] = {"[%#x]", "[%06.3d]", "[%-06d]", "[%+u]"};
    for (int i = 0; i < 4; i++) {
        printf("%-9s -> ", fmt[i]);
        printf(fmt[i], i == 0 ? 0 : 7);
        printf("\\n");
    }
    return 0;
}
`,
        output: '[%#x]     -> [0]\n[%06.3d]  -> [   007]\n[%-06d]   -> [7     ]\n[%+u]     -> [7]\n',
        note: '`#` adds no 0x to zero; `0` is ignored when a precision or `-` is present; `+` does nothing for unsigned conversions. gcc warns about these combinations when the format is a literal.',
      },
    ],
    behavior: [
      '`-` overrides `0`; `+` overrides space.',
      '`0` is ignored for integer conversions with a precision, and for `%s`, `%c`, `%p` (undefined, gcc warns).',
      '`+` and space have no effect on unsigned conversions (`%u %x %o`).',
      'glibc also supports `\'` (thousands grouping from the locale; no effect in the default "C" locale) and `I` (locale digits).',
    ],
    mistakes: [
      'Writing `%-05d` expecting zeros on the right: `0` is ignored with `-`. Zeros are only ever added on the left.',
      'Using `%#x` to always get a `0x` prefix: it is omitted for 0. Write `0x%x` or `0x%04x`.',
      'Combining `0` with a precision (`%05.3d`): the zeros come from the precision, the rest is spaces. Use one or the other.',
    ],
    related: ['fmt-width', 'fmt-precision', 'fmt-d', 'fmt-x', 'fmt-o', 'fmt-g'],
    lessons: ['m3-printf', 'm6-format'],
    aliases: ['flag', 'left justify', 'zero pad', 'padding', 'plus sign', 'alternate form', '#', 'printf'],
  },
  {
    id: 'fmt-width', name: 'width', cat: 'format', group: 'Modifiers',
    syntax: '%[flags][N | *][.precision][length]conversion',
    summary: 'The minimum number of characters a conversion produces; shorter output is padded, longer output is never cut.',
    explain: [
      'A decimal number after the flags sets the **minimum field width**. Shorter output is padded with spaces on the left (on the right with `-`, or with zeros with `0`). Output longer than the width is printed in full, so a width cannot truncate; for strings use a precision for that.',
      'A `*` takes the width from an `int` argument placed **before** the value. This lets the program compute column widths at run time. A negative `*` width is taken as the `-` flag plus the positive width.',
      'In scanf the width means something else: the **maximum** number of characters to read for that conversion. `%15s` into a `char[16]` is the standard way to prevent overflow, and scanf has no `*` width (there `*` means suppress assignment).',
    ],
    examples: [
      {
        title: 'Fixed and * widths',
        code: `#include <stdio.h>

int main(void) {
    int w = 9;
    printf("[%*s]\\n", w, "right");
    printf("[%-*s]\\n", w, "left");
    printf("[%*s]\\n", -w, "neg");
    printf("[%3d]\\n", 123456);
    return 0;
}
`,
        output: '[    right]\n[left     ]\n[neg      ]\n[123456]\n',
      },
      {
        title: 'Column width from the data',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    const char *key[] = {"cpu", "memory", "disk"};
    int val[] = {93, 4096, 512};
    int w = 0;
    for (int i = 0; i < 3; i++)
        if ((int)strlen(key[i]) > w) w = (int)strlen(key[i]);
    for (int i = 0; i < 3; i++)
        printf("%-*s : %5d\\n", w, key[i], val[i]);
    return 0;
}
`,
        output: 'cpu    :    93\nmemory :  4096\ndisk   :   512\n',
      },
      {
        title: 'Width never truncates',
        code: `#include <stdio.h>

int main(void) {
    const char *name[] = {"ge", "Ethernet48", "lo"};
    for (int i = 0; i < 3; i++)
        printf("[%6s] [%.6s]\\n", name[i], name[i]);
    printf("[%2d]\\n", 2024);
    return 0;
}
`,
        output: '[    ge] [ge]\n[Ethernet48] [Ethern]\n[    lo] [lo]\n[2024]\n',
        note: 'A width is a minimum; a longer value breaks the column. To cut a string, add a precision as in `%.6s`.',
      },
    ],
    behavior: [
      'Width is counted in bytes, including sign, `0x` prefix and decimal point.',
      'The `*` argument must be an `int`: passing `strlen(s)` (a size_t) directly is a type mismatch; cast it.',
      'A width written as `0...` is not possible: a leading 0 is the zero flag (`%05d`).',
      'In scanf the width is a maximum, and `%*d` means read and discard.',
    ],
    mistakes: [
      'Expecting `%5s` to cut "watermelon" to 5 characters: width never truncates. Use `%.5s` or `%5.5s`.',
      'Passing a `size_t` for `*`: `printf("%*s", strlen(s), s)` is undefined and gcc warns. Cast: `(int)strlen(s)`.',
      'Using `%s` in scanf without a width: input longer than the buffer overflows it. Use `%15s` for `char[16]`.',
    ],
    related: ['fmt-precision', 'fmt-flags', 'fmt-s', 'fmt-scanf', 'fmt-positional'],
    lessons: ['m3-printf', 'm6-format'],
    aliases: ['field width', 'padding', 'align', 'columns', '*', 'printf'],
  },
  {
    id: 'fmt-precision', name: 'precision', cat: 'format', group: 'Modifiers',
    syntax: '%[flags][width][.N | .*][length]conversion',
    summary: 'A dot followed by a number or *: its meaning depends on the conversion.',
    explain: [
      'The precision is written as a `.` followed by a decimal number, or `.*` to take it from an `int` argument placed before the value. A lone `.` means precision 0. Its meaning depends on the conversion:',
      '```\n%d %i %u %o %x %X   minimum number of digits (zeros added on the left); default 1\n%f %F %e %E %a %A   digits after the decimal point; default 6 (exact for %a)\n%g %G               significant digits; default 6, 0 counts as 1\n%s                  maximum number of bytes to print\n%c %p %n            not used (undefined)\n```',
      'For `%s`, `%.*s` with a length and a pointer prints a slice of a string, such as one field of a line, without copying it or needing a terminator. A negative `*` precision is treated as if no precision were given.',
    ],
    examples: [
      {
        title: 'One precision, five meanings',
        code: `#include <stdio.h>

int main(void) {
    printf("[%.3d][%8.3d]\\n", 7, 7);
    printf("[%.2f][%.2e][%.3g]\\n", 3.14159, 31415.9, 3.14159);
    printf("[%.3s]\\n", "abcdef");
    printf("[%.0d]\\n", 0);
    printf("[%.*f]\\n", 1, 2.25);
    return 0;
}
`,
        output: '[007][     007]\n[3.14][3.14e+04][3.14]\n[abc]\n[]\n[2.2]\n',
        note: '2.25 is exactly representable, so %.1f is a true tie and rounds to even: 2.2.',
      },
      {
        title: 'Slices with %.*s',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    const char *line = "GET /index.html HTTP/1.1";
    const char *sp1 = strchr(line, ' ');
    const char *sp2 = strchr(sp1 + 1, ' ');
    printf("method=%.*s\\n", (int)(sp1 - line), line);
    printf("path=%.*s\\n", (int)(sp2 - sp1 - 1), sp1 + 1);
    printf("version=%s\\n", sp2 + 1);
    return 0;
}
`,
        output: 'method=GET\npath=/index.html\nversion=HTTP/1.1\n',
      },
      {
        title: 'Two decimal places',
        code: `#include <stdio.h>

int main(void) {
    double price = 4.5;
    printf("%.2f\\n", price);
    printf("%.2f\\n", 19.999);
    printf("%.0f\\n", 2.7);
    return 0;
}
`,
        output: '4.50\n20.00\n3\n',
      },
    ],
    behavior: [
      'For integers, a precision turns off the `0` flag; `%.0d` of 0 prints no digits at all.',
      'For floating conversions, rounding is of the exact stored binary value, ties to even.',
      'For `%s`, at most precision bytes are read, so the array need not be null-terminated.',
      'The `.*` argument must be an `int`; a pointer difference is a `ptrdiff_t` and must be cast.',
    ],
    mistakes: [
      'Reading `%.2g` as two decimals: it is two significant digits. Use `%.2f`.',
      'Passing `sp - line` directly for `.*`: it is a `ptrdiff_t` (long). Cast to `(int)`.',
      'Using `%.3s` on a UTF-8 string and cutting a multibyte character in half: precision counts bytes.',
    ],
    related: ['fmt-width', 'fmt-flags', 'fmt-s', 'fmt-f', 'fmt-g', 'fmt-d'],
    lessons: ['m3-printf', 'm6-format'],
    aliases: ['decimal places', 'digits', 'truncate', '%.*s', 'slice', 'printf'],
  },
  {
    id: 'fmt-length', name: 'length modifiers', cat: 'format', group: 'Modifiers',
    syntax: '%[flags][width][.precision][hh | h | l | ll | j | z | t | L]conversion',
    summary: 'hh h l ll j z t L: tell printf and scanf the size of the argument the conversion reads.',
    explain: [
      'printf has no way to learn the types of its variadic arguments; the length modifier is how the format states them. Which argument type each modifier means:',
      '```\nmodifier  d i              u o x X               n              f e g a\n(none)    int              unsigned int          int *          double\nhh        signed char      unsigned char         signed char *  -\nh         short            unsigned short        short *        -\nl         long             unsigned long         long *         double (no effect)\nll        long long        unsigned long long    long long *    -\nj         intmax_t         uintmax_t             intmax_t *     -\nz         ssize_t          size_t                size_t *       -\nt         ptrdiff_t        unsigned ptrdiff_t    ptrdiff_t *    -\nL         -                -                     -              long double\n```',
      'For `%c` and `%s`, `l` selects wide characters (`wint_t`, `wchar_t *`). In scanf every entry becomes a pointer to that type, and there `l` with `f e g` means `double *` (versus `float *` without it) and `L` means `long double *`.',
      'A wrong modifier is **undefined behavior**, not a formatting choice. On x86-64, integer arguments travel in rdi, rsi, rdx, rcx, r8, r9 and doubles in xmm0–xmm7, so `%d` with a long prints the low 32 bits, `%ld` with an int may print garbage in the upper half, and `%d` with a double reads a different register entirely.',
    ],
    examples: [
      {
        title: 'One argument of each type',
        code: `#include <stdio.h>
#include <stddef.h>
#include <stdint.h>

int main(void) {
    signed char sc = -1; short s = -2; long l = -3; long long ll = -4;
    intmax_t im = -5; size_t z = 6; ptrdiff_t t = -7; long double ld = 8.5L;
    printf("%hhd %hd %ld %lld %jd %zu %td %Lf\\n", sc, s, l, ll, im, z, t, ld);
    printf("%hhx %hx\\n", 0x1234, 0x12345);
    int arr[10];
    printf("%zu %td\\n", sizeof arr, &arr[7] - &arr[2]);
    return 0;
}
`,
        output: '-1 -2 -3 -4 -5 6 -7 8.500000\n34 2345\n40 5\n',
        note: 'hh and h convert the promoted int back to char or short before printing, so only the low byte or half is shown.',
      },
      {
        title: 'Traffic totals past 32 bits',
        code: `#include <stdio.h>
#include <string.h>

int main(void) {
    unsigned long long packets = 3000000, bytes = packets * 1500;
    const char *name = "Ethernet12";
    size_t len = strlen(name);
    printf("%s (%zu chars)\\n", name, len);
    printf("packets=%llu bytes=%llu\\n", packets, bytes);
    printf("as unsigned int: %u\\n", (unsigned)bytes);
    return 0;
}
`,
        output: 'Ethernet12 (10 chars)\npackets=3000000 bytes=4500000000\nas unsigned int: 205032704\n',
        note: 'Cast to 32 bits, 4500000000 wraps modulo 2³²; `%llu` needs an `unsigned long long` argument to print the whole value.',
      },
      {
        title: 'scanf needs the exact size: %hhu',
        code: `#include <stdio.h>

int main(void) {
    unsigned char ttl = 0, hops = 0;
    int n = sscanf("64 17", "%hhu %hhu", &ttl, &hops);
    printf("%d items: ttl=%u hops=%u\\n", n, ttl, hops);
    printf("%hhd\\n", 200);
    return 0;
}
`,
        output: '2 items: ttl=64 hops=17\n-56\n',
        note: 'With plain `%u` scanf would write 4 bytes into each 1-byte variable and overwrite its neighbour. In printf, `%hhd` converts the int 200 to signed char: -56 (glibc on x86-64 Linux).',
      },
    ],
    behavior: [
      'On x86-64 Linux: `long` and `size_t` are 64 bits, `int` is 32, `long double` is the 80-bit x87 format padded to 16 bytes.',
      'In printf, `%lf` equals `%f` (float is promoted to double); in scanf they differ (float * versus double *).',
      '`hh` and `h` exist in printf because the argument arrives as an int; they truncate it before printing.',
      'For `int64_t`, `uint32_t` and the other fixed-width types, use the <inttypes.h> macros rather than guessing `l` or `ll`.',
    ],
    mistakes: [
      'Printing `sizeof x` with `%d` or `%ld`: use `%zu`.',
      'Printing `long double` with `%f`: undefined; use `%Lf`.',
      'Printing `uint64_t` with `%lu`: correct on Linux x86-64, wrong on Windows and 32-bit. Use `PRIu64`.',
      'Ignoring `-Wformat` warnings: they are almost always real bugs. Fix the modifier, or cast the argument to the type the format names.',
    ],
    related: ['fmt-inttypes', 'fmt-d', 'fmt-u', 'fmt-f', 'fmt-scanf', 'fmt-n'],
    lessons: ['m6-format', 'm3-fixedwidth', 'm6-stdint'],
    aliases: ['hh', 'h', 'l', 'll', 'j', 'z', 't', 'L', '%ld', '%lld', '%zu', '%Lf', 'long', 'size_t', 'printf', 'scanf'],
  },
  {
    id: 'fmt-positional', name: '%n$', cat: 'format', group: 'Modifiers',
    syntax: '%N$[flags][width | *M$][.precision | .*M$][length]conversion',
    summary: 'POSIX positional arguments: %2$s uses the second argument, so a format can reorder or reuse them.',
    explain: [
      'POSIX (and glibc) let a conversion name its argument by number: `%1$d` is the first argument after the format, `%2$s` the second. The main use is translation: a localized format string can put words in a different order without changing the code (`"%2$s %1$s"`). An argument can also be printed more than once.',
      'Width and precision can name arguments too: `%1$*2$d` prints argument 1 with the width from argument 2. If any conversion in a format uses `n$`, **all** must (except `%%`), and every argument from 1 to the highest used must be referenced so printf knows their types.',
      'This is not ISO C: `-Wpedantic` warns about it, and MSVC uses a different function (`_printf_p`) for it.',
    ],
    examples: [
      {
        title: 'Reorder and reuse',
        code: `#include <stdio.h>

int main(void) {
    printf("%2$s %1$s\\n", "world", "hello");
    printf("%1$d in hex is %1$x, octal %1$o\\n", 255);
    printf("[%1$*2$d]\\n", 42, 6);
    return 0;
}
`,
        output: 'hello world\n255 in hex is ff, octal 377\n[    42]\n',
      },
      {
        title: 'One argument list, three date orders',
        code: `#include <stdio.h>

int main(void) {
    int y = 2024, m = 3, d = 15;
    const char *iso = "%1$04d-%2$02d-%3$02d\\n";
    const char *us = "%2$02d/%3$02d/%1$04d\\n";
    const char *eu = "%3$02d.%2$02d.%1$04d\\n";
    printf(iso, y, m, d);
    printf(us, y, m, d);
    printf(eu, y, m, d);
    return 0;
}
`,
        output: '2024-03-15\n03/15/2024\n15.03.2024\n',
        note: 'Translations use this: the code passes the arguments in one order and each language\'s format string picks them in its own order.',
      },
      {
        title: 'Reuse a value for width and text',
        code: `#include <stdio.h>

int main(void) {
    const char *col[] = {"name", "port", "status"};
    int w = 8;
    for (int i = 0; i < 3; i++)
        printf("|%1$-*2$s", col[i], w);
    printf("|\\n");
    printf("%1$s is %2$d characters wide, %1$s\\n", "column", w);
    return 0;
}
`,
        output: '|name    |port    |status  |\ncolumn is 8 characters wide, column\n',
        note: 'Once one conversion uses `n$`, every conversion in that format must, including the `*` width (`*2$`).',
      },
    ],
    behavior: [
      'Numbering starts at 1 with the first argument after the format.',
      'Mixing numbered and unnumbered conversions in one format is undefined.',
      'Leaving a gap (using `%1$` and `%3$` but not `%2$`) is undefined: printf cannot know the type of argument 2.',
      'Supported by glibc printf and scanf families; not part of C17.',
    ],
    mistakes: [
      'Mixing `%1$s` with plain `%d` in one format: number every conversion.',
      'Using positional formats in code meant for MSVC: not supported by its printf. Keep them to POSIX targets or gettext catalogs.',
    ],
    related: ['fmt-width', 'fmt-precision', 'fmt-flags'],
    lessons: ['m6-format'],
    aliases: ['positional', 'argument number', 'reorder', '$', 'i18n', 'gettext', 'posix', 'printf'],
  },
  {
    id: 'fmt-inttypes', name: 'PRId64', cat: 'format', group: 'Modifiers',
    header: '<inttypes.h>',
    syntax: '"%" PRId64   "%" PRIu32   "%" PRIx8   "%" SCNu8   "%" PRIdPTR',
    summary: 'Macros from <inttypes.h> that expand to the correct format letters for the fixed-width integer types.',
    explain: [
      '`int64_t` is `long` on x86-64 Linux but `long long` on Windows and 32-bit Linux, so no single `%ld` or `%lld` is right everywhere. <inttypes.h> defines string macros with the right letters: `PRId64` is `"ld"` on x86-64 Linux. Because adjacent string literals are joined, `"%" PRId64 "\\n"` becomes `"%ld\\n"`. The `%`, flags and width stay outside the macro: `"%08" PRIx32`.',
      'The names follow a pattern: `PRI` (printf) or `SCN` (scanf), then the conversion `d i u o x X`, then the type: `8 16 32 64` for `intN_t`/`uintN_t`, `LEAST64`, `FAST32`, `MAX` for intmax_t and `PTR` for intptr_t. The scanf versions matter even more, because scanf writes through the pointer: `SCNu8` is `"hhu"` and stores exactly one byte.',
    ],
    examples: [
      {
        title: 'Printing fixed-width types',
        code: `#include <stdio.h>
#include <inttypes.h>

int main(void) {
    uint64_t bytes = UINT64_MAX;
    int32_t delta = -42;
    uint8_t ttl = 64;
    printf("bytes=%" PRIu64 "\\n", bytes);
    printf("delta=%" PRId32 " ttl=%" PRIu8 "\\n", delta, ttl);
    printf("hex=%016" PRIx64 "\\n", (uint64_t)0xdeadbeef);
    printf("PRId64 is \\"%s\\"\\n", PRId64);
    return 0;
}
`,
        output: 'bytes=18446744073709551615\ndelta=-42 ttl=64\nhex=00000000deadbeef\nPRId64 is "ld"\n',
      },
      {
        title: 'Parsing bytes with SCNx8',
        code: `#include <stdio.h>
#include <inttypes.h>

int main(void) {
    uint8_t ip[4];
    int n = sscanf("192.168.1.254", "%" SCNu8 ".%" SCNu8 ".%" SCNu8 ".%" SCNu8,
                   &ip[0], &ip[1], &ip[2], &ip[3]);
    printf("%d: %02" PRIX8 "%02" PRIX8 "%02" PRIX8 "%02" PRIX8 "\\n",
           n, ip[0], ip[1], ip[2], ip[3]);
    return 0;
}
`,
        output: '4: C0A801FE\n',
      },
      {
        title: 'Packet header fields',
        code: `#include <stdio.h>
#include <inttypes.h>

int main(void) {
    uint16_t sport = 49152, dport = 443;
    uint32_t seq = 3000000000u;
    uint8_t flags = 0x12;
    printf("%" PRIu16 " -> %" PRIu16 "\\n", sport, dport);
    printf("seq=%" PRIu32 " flags=0x%02" PRIx8 "\\n", seq, flags);
    return 0;
}
`,
        output: '49152 -> 443\nseq=3000000000 flags=0x12\n',
      },
    ],
    behavior: [
      'On x86-64 glibc: `PRId64` = "ld", `PRIu32` = "u", `PRIx8` = "hhx" (printf) and `SCNu8` = "hhu".',
      '<inttypes.h> includes <stdint.h>, so one include gives both types and macros.',
      'Also provides `imaxabs`, `strtoimax` and `strtoumax` for intmax_t.',
      'SCN macros do not range-check: "300" read with `SCNu8` silently wraps to 44.',
    ],
    mistakes: [
      'Putting the `%` inside the quotes after the macro (`PRIu64 "%"`): the `%` goes first, `"%" PRIu64`.',
      'Printing `uint64_t` with `%llu`: warns on Linux x86-64 (where it is unsigned long). Use `PRIu64`.',
      'Reading into a `uint8_t` with `%u` or `%d`: scanf writes 4 bytes. Use `SCNu8`.',
    ],
    related: ['fmt-length', 'fmt-d', 'fmt-u', 'fmt-x', 'fmt-scanf'],
    lessons: ['m3-fixedwidth', 'm6-stdint', 'm6-format'],
    aliases: ['inttypes.h', 'PRIu64', 'PRIx64', 'PRId32', 'SCNu8', 'SCNd64', 'PRIxPTR', 'uint64_t', 'int64_t', 'fixed width'],
  },

  // ---------------------------------------------------------------- scanf
  {
    id: 'fmt-scanf', name: 'scanf formats', cat: 'format', group: 'scanf',
    syntax: 'scanf("%[*][width][length]conversion", &var)',
    summary: 'How scanf reads the printf notation the other way round: pointers, %lf, whitespace skipping, maximum widths and its return value.',
    explain: [
      'Every scanf conversion stores into a **pointer**: `&n` for an int, the array name itself for `%s`. The length modifiers name the pointed-to type, so in scanf `%f` stores a `float` and `%lf` a `double` (in printf both print a double, because float is promoted). `%*d` reads a value and discards it.',
      'Most conversions **skip leading whitespace** (spaces, tabs, newlines) first; the exceptions are `%c`, `%[...]` and `%n`. A whitespace character in the format matches any amount of whitespace, including none. Any other character must match exactly, or scanf stops.',
      'The width is a **maximum**: `%15s` reads at most 15 characters, leaving room for the terminator in a `char[16]`. Without it, `%s` and `%[` can overflow the buffer.',
      'The return value is the number of items **assigned**, which can be fewer than requested when the input does not match. It is `EOF` (-1) only if the input ended (or a read error happened) before the first conversion. Always compare it with the count you expected: `while (scanf("%d", &x) == 1)`.',
    ],
    examples: [
      {
        title: 'Pointers, %f versus %lf, and widths',
        code: `#include <stdio.h>

int main(void) {
    int day, month, year;
    int n = sscanf("  21/12/2026", "%d/%d/%d", &day, &month, &year);
    printf("%d: %02d.%02d.%d\\n", n, day, month, year);
    float f; double d;
    n = sscanf("1.5 2.25", "%f %lf", &f, &d);
    printf("%d: %.2f %.2f\\n", n, f, d);
    char name[8];
    sscanf("Bartholomew Smith", "%7s", name);
    printf("%s\\n", name);
    return 0;
}
`,
        output: '3: 21.12.2026\n2: 1.50 2.25\nBarthol\n',
      },
      {
        title: 'Return values',
        code: `#include <stdio.h>

int main(void) {
    int a = 0, b = 0;
    printf("%d\\n", sscanf("12 abc", "%d %d", &a, &b));
    printf("%d\\n", sscanf("abc", "%d", &a));
    printf("%d\\n", sscanf("", "%d", &a));
    printf("%d\\n", sscanf("   ", "%d", &a));
    printf("%d\\n", sscanf("7 x", "%*d %c", (char *)&b));
    return 0;
}
`,
        output: '1\n0\n-1\n-1\n1\n',
        note: '%*d is not counted: only the %c was assigned.',
      },
      {
        title: 'Reading until input ends',
        code: `#include <stdio.h>

int main(void) {
    int x, sum = 0, count = 0;
    while (scanf("%d", &x) == 1) {
        sum += x;
        count++;
    }
    printf("count=%d sum=%d\\n", count, sum);
    return 0;
}
`,
        stdin: '10 20\n30\n',
        output: 'count=3 sum=60\n',
      },
    ],
    behavior: [
      'Returns the number of assigned items; `%n` and `%*` conversions are not counted.',
      'Returns `EOF` only on end of input or a read error before the first conversion; a mismatch returns 0 or a partial count.',
      'On a mismatch, the offending character is pushed back and stays in the stream, so a loop that does not consume it spins forever.',
      'Numeric overflow (reading "99999999999" with `%d`) is undefined behavior; use `strtol` when you need to detect it.',
      'scanf can push back only one character, so input like "1e" for `%f` may consume characters it then cannot return.',
    ],
    mistakes: [
      'Forgetting the `&`: `scanf("%d", n)` writes to the address held in n. Write `&n` (arrays like `char buf[16]` are passed without `&`).',
      'Reading a double with `%f`: stores a float into the first 4 bytes of the double. Use `%lf`.',
      'Using `%s` without a width: overflows on long input. Use `%15s` for `char[16]`, or read lines with `fgets`.',
      'Checking `scanf(...) != EOF` in a loop: on bad input it returns 0 forever. Check `== 1` (the expected count).',
    ],
    related: ['fmt-scanset', 'fmt-scanf-c', 'fmt-n', 'fmt-width', 'fmt-length', 'fmt-inttypes', 'fmt-d', 'fmt-f'],
    lessons: ['m6-format', 'm6-stdio'],
    aliases: ['scanf', 'sscanf', 'fscanf', 'input', '%lf', 'EOF', 'return value', 'read'],
  },
  {
    id: 'fmt-scanset', name: '%[...]', cat: 'format', group: 'scanf',
    syntax: '%[width][set]   %[width][^set]',
    summary: 'scanf conversion that reads the longest run of characters in a set, or with ^ not in a set, into a char array.',
    explain: [
      '`%[abc]` reads characters as long as each is one of a, b or c; `%[^,]` reads until a comma. The result is stored like `%s`: into a `char` array, with a `\'\\0\'` added. Unlike `%s` it does **not** skip leading whitespace, and it can read spaces, which makes `%[^\\n]` a way to read the rest of a line.',
      'A range such as `a-z` or `0-9` is implementation-defined in ISO C but supported by glibc. To include `]` put it first (`%[]x]`, `%[^]x]`); to include `-` put it first or last. Always give a width one less than the buffer size: `%31[^\\n]` for `char[32]`.',
      'If not even one character matches, the conversion **fails** (a matching failure) and nothing is stored, so an empty field such as `,,` in CSV stops the parse.',
    ],
    examples: [
      {
        title: 'key = value lines',
        code: `#include <stdio.h>

int main(void) {
    char key[16], val[32];
    int n = sscanf("timeout = 30 seconds", "%15[^ =] = %31[^\\n]", key, val);
    printf("%d [%s] [%s]\\n", n, key, val);
    return 0;
}
`,
        output: '2 [timeout] [30 seconds]\n',
      },
      {
        title: 'CSV fields and character classes',
        code: `#include <stdio.h>

int main(void) {
    char name[16], city[16], hex[9];
    int age;
    int n = sscanf("Ada,London,36", "%15[^,],%15[^,],%d", name, city, &age);
    printf("%d: %s|%s|%d\\n", n, name, city, age);
    printf("%d ", sscanf("deadBEEF", "%8[0-9a-f]", hex));
    printf("%s\\n", hex);
    printf("%d\\n", sscanf("xyz", "%8[0-9a-f]", hex));
    printf("%d\\n", sscanf(",x", "%15[^,]", name));
    return 0;
}
`,
        output: '3: Ada|London|36\n1 dead\n0\n0\n',
        note: 'A scanset that matches zero characters is a failure, not an empty string.',
      },
      {
        title: 'An empty field stops %[^,]',
        code: `#include <stdio.h>

int main(void) {
    char a[16] = "", b[16] = "", c[16] = "";
    int n = sscanf("alice,,admin", "%15[^,],%15[^,],%15s", a, b, c);
    printf("%d fields: a=\\"%s\\" b=\\"%s\\" c=\\"%s\\"\\n", n, a, b, c);
    n = sscanf("alice,staff,admin", "%15[^,],%15[^,],%15s", a, b, c);
    printf("%d fields: a=\\"%s\\" b=\\"%s\\" c=\\"%s\\"\\n", n, a, b, c);
    return 0;
}
`,
        output: '1 fields: a="alice" b="" c=""\n3 fields: a="alice" b="staff" c="admin"\n',
        note: 'A scanset must match at least one character, so the empty middle field ends the scan with 1. Use strchr or strsep when fields can be empty.',
      },
    ],
    behavior: [
      'Argument type: `char *` pointing to an array big enough for width + 1 bytes.',
      'Does not skip leading whitespace; put a space before it in the format if you want that.',
      'Matching zero characters is a matching failure; the return value stops counting there.',
      'Ranges (`a-z`) are a glibc/common extension; the order and meaning of `-` are implementation-defined.',
    ],
    mistakes: [
      'Omitting the width (`%[^\\n]`): overflows the buffer on long lines. Use `%31[^\\n]` for `char[32]`.',
      'Expecting `%[^,]` to accept an empty field: it fails. Parse CSV with strchr/strsep when fields can be empty.',
      'Writing `%[^\\n]s` with a trailing `s`: the `s` is a literal character to match, not part of the conversion. Drop it.',
    ],
    related: ['fmt-scanf', 'fmt-scanf-c', 'fmt-s', 'fmt-width'],
    lessons: ['m6-format', 'm6-stdio'],
    aliases: ['scanset', '%[^\\n]', '%[^,]', 'character class', 'csv', 'read line', 'scanf', 'sscanf'],
  },
  {
    id: 'fmt-scanf-c', name: '%c (scanf)', cat: 'format', group: 'scanf',
    syntax: '%c   " %c"   %Nc',
    summary: 'scanf %c reads the very next character, whitespace included; " %c" skips whitespace first.',
    explain: [
      'Unlike almost every other scanf conversion, `%c` does **not** skip leading whitespace. After `scanf("%d", &n)` the newline the user typed is still in the input, so a following `scanf("%c", &ch)` reads that `\'\\n\'` immediately instead of waiting for a key.',
      'The fix is a space in the format: `scanf(" %c", &ch)`. Any whitespace in a format matches zero or more whitespace characters, so the space eats the leftover newline and any spaces before the next real character.',
      'With a width, `%3c` reads exactly 3 characters into a `char` array and does **not** add a `\'\\0\'`. The default width is 1, which stores a single `char` (note: `char *`, not `int *`).',
    ],
    examples: [
      {
        title: '%c sees spaces, " %c" skips them',
        code: `#include <stdio.h>

int main(void) {
    char a, b, c;
    int n = sscanf("x y", "%c%c%c", &a, &b, &c);
    printf("%d [%c][%c][%c]\\n", n, a, b, c);
    n = sscanf("x y", "%c %c", &a, &b);
    printf("%d [%c][%c]\\n", n, a, b);
    char code[4] = {0};
    sscanf("ABCDEF", "%3c", code);
    printf("%s\\n", code);
    return 0;
}
`,
        output: '3 [x][ ][y]\n2 [x][y]\nABC\n',
      },
      {
        title: 'The leftover newline',
        code: `#include <stdio.h>

int main(void) {
    int n;
    char ch;
    if (scanf("%d", &n) != 1) return 1;
    if (scanf("%c", &ch) != 1) return 1;
    printf("n=%d, %%c read code %d\\n", n, ch);
    if (scanf(" %c", &ch) != 1) return 1;
    printf("\\" %%c\\" read '%c'\\n", ch);
    return 0;
}
`,
        stdin: '5\ny\n',
        output: 'n=5, %c read code 10\n" %c" read \'y\'\n',
      },
      {
        title: 'A calculator line: number, operator, number',
        code: `#include <stdio.h>

int main(void) {
    int a, b;
    char op;
    while (scanf("%d %c %d", &a, &op, &b) == 3) {
        if (op == '+') printf("%d\\n", a + b);
        else if (op == '*') printf("%d\\n", a * b);
        else printf("unknown operator '%c'\\n", op);
    }
    return 0;
}
`,
        output: '19\n42\nunknown operator \'?\'\n',
        stdin: '12 + 7\n6*7\n3 ? 4\n',
        note: 'The space before `%c` skips blanks, so `6*7` and `12 + 7` both parse.',
      },
    ],
    behavior: [
      'Argument type: `char *`; with width N it must point to at least N chars.',
      'Never skips whitespace; reads exactly width characters (default 1) or fails at end of input.',
      'Does not add a terminating `\'\\0\'`, even with a width.',
      'A space, tab or `\\n` in the format all mean the same thing: skip any amount of whitespace.',
    ],
    mistakes: [
      'Reading a menu choice with `scanf("%c", &ch)` after a number: gets the newline. Use `scanf(" %c", &ch)`.',
      'Putting the space after instead (`"%c "`): it then waits for non-whitespace input after the character. Put it before.',
      'Printing a `%3c` buffer with `%s` without zeroing it: no terminator. Initialize it (`= {0}`) or print with `%.3s`.',
    ],
    related: ['fmt-scanf', 'fmt-c', 'fmt-scanset'],
    lessons: ['m6-format', 'm6-stdio'],
    aliases: ['scanf %c', 'space before %c', 'newline', 'getchar', 'leftover newline', 'scanf'],
  },

  // ---------------------------------------------------------------- Escape sequences
  {
    id: 'fmt-escapes', name: 'escape sequences', cat: 'format', group: 'Escape sequences',
    syntax: '\\n  \\t  \\\\  \\"  \\\'  \\0  \\xhh  \\ooo  \\a \\b \\f \\r \\v \\?',
    summary: 'Backslash sequences in C character and string literals that stand for one character each, such as \\n for newline.',
    explain: [
      'Escape sequences are part of the **C language**, not of printf: the compiler turns `"\\n"` into a single byte (10) before printf ever runs. That is why `%%` is needed for a percent sign (printf\'s rule) but `\\\\` for a backslash (the compiler\'s rule).',
      '```\n\\n   newline (10)          \\t   tab (9)             \\r   carriage return (13)\n\\0   null byte (0)         \\\\   backslash          \\"   double quote\n\\\'   single quote          \\a   bell (7)            \\b   backspace (8)\n\\f   form feed (12)        \\v   vertical tab (11)   \\?   question mark\n\\ooo octal, 1 to 3 digits (\\101 is A)\n\\xhh hex, any number of hex digits (\\x41 is A)\n```',
      'An octal escape stops after 3 digits, but a hex escape keeps going while hex digits follow: `"\\x41BC"` is one (too large) value, not "ABC". Split the literal instead: `"\\x41" "BC"`. `\\0` inside a string ends it as far as `strlen` and `%s` are concerned, although `sizeof` still counts every byte.',
    ],
    examples: [
      {
        title: 'Common escapes',
        code: `#include <stdio.h>

int main(void) {
    printf("tab:\\t|\\n");
    printf("quote: \\"hi\\" backslash: \\\\ apostrophe: \\'\\n");
    printf("hex \\x41, octal \\101, split \\x41" "BC\\n");
    printf("%zu %zu\\n", sizeof "abc", sizeof "a\\0bc");
    printf("%d %d %d\\n", '\\n', '\\t', '\\0');
    return 0;
}
`,
        output: 'tab:\t|\nquote: "hi" backslash: \\ apostrophe: \'\nhex A, octal A, split ABC\n4 5\n10 9 0\n',
      },
      {
        title: 'The bytes behind the escapes',
        code: `#include <stdio.h>

int main(void) {
    const char s[] = "A\\tB\\n\\\\\\"\\x7f\\101";
    for (size_t i = 0; i < sizeof s; i++)
        printf("%02x ", (unsigned char)s[i]);
    printf("\\n");
    return 0;
}
`,
        output: '41 09 42 0a 5c 22 7f 41 00 \n',
        note: 'Each escape is one byte; sizeof includes the final terminator.',
      },
      {
        title: 'Tab-separated and quoted CSV output',
        code: `#include <stdio.h>

int main(void) {
    printf("port\\tspeed\\tdesc\\n");
    printf("eth0\\t10G\\tuplink\\n");
    printf("\\"eth1\\",\\"1G\\",\\"say \\"\\"hi\\"\\"\\"\\n");
    printf("C:\\\\temp\\\\log.txt\\n");
    return 0;
}
`,
        output: 'port\tspeed\tdesc\neth0\t10G\tuplink\n"eth1","1G","say ""hi"""\nC:\\temp\\log.txt\n',
        note: '`\\t` is a single tab byte, `\\"` puts a double quote inside the string and `\\\\` a single backslash. CSV escapes a quote inside a field by doubling it.',
      },
    ],
    behavior: [
      'Escapes are resolved at compile time; at run time `"\\n"` is the single byte 0x0a.',
      'On Linux `\\n` is written as one byte; only text-mode streams on Windows turn it into `\\r\\n`.',
      'Octal escapes take at most 3 digits; hex escapes take all following hex digits (gcc warns if the value is out of range).',
      'An unknown escape such as `\\d` is undefined; gcc warns "unknown escape sequence".',
      '`\\0` followed by a digit continues as octal: `"\\012"` is a newline, not a NUL then "12".',
    ],
    mistakes: [
      'Writing Windows paths as `"C:\\new"`: `\\n` becomes a newline. Write `"C:\\\\new"` or use forward slashes.',
      'Writing `"\\x41BC"` expecting "ABC": the hex escape swallows B and C. Write `"\\x41" "BC"`.',
      'Using `\\%` to print a percent sign: not a valid escape. Use `%%` in printf formats.',
    ],
    related: ['fmt-percent', 'fmt-c', 'fmt-s'],
    lessons: ['m3-printf', 'm3-strings', 'm1-text'],
    aliases: ['escape', 'backslash', '\\n', 'newline', '\\t', 'tab', '\\0', 'null', '\\x', 'octal escape', 'hex escape', 'quote'],
  },
];
