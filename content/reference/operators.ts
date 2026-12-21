import type { RefEntry } from './types';

// Every C operator. Example programs are written with String.raw so that C escapes such as \n stay as written.

export const ENTRIES: RefEntry[] = [
  // ───────────────────────────── Arithmetic ─────────────────────────────
  {
    id: 'op-add',
    name: '+',
    cat: 'operator',
    group: 'Arithmetic',
    syntax: 'a + b',
    summary: 'Adds two numbers, or moves a pointer forward by a number of elements.',
    explain: [
      'Binary `+` adds its operands after the **usual arithmetic conversions**: both sides are brought to a common type first. `char` and `short` are promoted to `int`; if one side is `double`, the other becomes `double`; if one side is `unsigned int` and the other `int`, the `int` becomes `unsigned int`.',
      'With a pointer and an integer, `+` does **pointer arithmetic**: `p + n` points `n` elements past `p`, not `n` bytes. The compiler multiplies `n` by `sizeof *p` for you, so `arr + 2` is the address of `arr[2]`.',
      'Signed overflow (`INT_MAX + 1`) is **undefined behavior**. Unsigned addition never overflows: it wraps around modulo 2^N.',
    ],
    examples: [
      {
        title: 'Numbers and pointers',
        code: String.raw`#include <stdio.h>

int main(void) {
    int a = 7, b = 5;
    double x = 2.5;
    int arr[] = {10, 20, 30, 40};
    int *p = arr + 2;
    printf("%d\n", a + b);
    printf("%.1f\n", a + x);
    printf("%d\n", *p);
    printf("%d\n", *(arr + 3));
    return 0;
}
`,
        output: '12\n9.5\n30\n40\n',
        note: '`a + x` converts `a` to `double`. `arr + 2` skips two `int`s (8 bytes), not two bytes.',
      },
      {
        title: 'Small types are promoted to int',
        code: String.raw`#include <stdio.h>

int main(void) {
    char c = 'A';
    unsigned char u = 200;
    printf("%d %c\n", c + 1, c + 1);
    printf("%d\n", u + u);
    return 0;
}
`,
        output: '66 B\n400\n',
        note: '`u + u` is 400, not 144: both operands become `int` before the addition.',
      },
      {
        title: 'Internet checksum: add with end-around carry',
        code: String.raw`#include <stdint.h>
#include <stdio.h>

int main(void) {
    uint16_t w[] = {0x4500, 0x0073, 0x0000, 0x4000, 0x4011,
                    0x0000, 0xc0a8, 0x0001, 0xc0a8, 0x00c7};
    uint32_t sum = 0;
    for (size_t i = 0; i < sizeof w / sizeof w[0]; i++)
        sum += w[i];
    printf("raw sum   = 0x%05X\n", (unsigned)sum);
    while (sum >> 16)
        sum = (sum & 0xFFFF) + (sum >> 16);
    printf("folded    = 0x%04X\n", (unsigned)sum);
    printf("checksum  = 0x%04X\n", (unsigned)(~sum & 0xFFFF));
    return 0;
}
`,
        output: 'raw sum   = 0x2479C\nfolded    = 0x479E\nchecksum  = 0xB861\n',
        note: 'The ten 16-bit words of an IPv4 header are summed in a 32-bit accumulator so no carry is lost, then the carries are added back in. 0xB861 is the value the header carries.',
      },
    ],
    behavior: [
      'Arithmetic operands undergo integer promotion and the usual arithmetic conversions; the result has the common type.',
      'Signed integer overflow is undefined behavior; gcc may assume it never happens when optimizing.',
      'Unsigned addition wraps modulo 2^N (for 32-bit `unsigned int`, `4294967295u + 1` is 0).',
      'Pointer + integer: result is a pointer of the same type, advanced by `n * sizeof *p` bytes. It must stay inside the array or one past its end, or the behavior is undefined.',
      'Left-to-right associative; same precedence as binary `-`, lower than `*` `/` `%`.',
    ],
    mistakes: [
      'Adding two large `int`s and storing into a `long long`: the sum overflows in `int` first. Cast one operand: `(long long)a + b`.',
      'Adding a byte offset to a typed pointer (`int *p; p + 4` to skip 4 bytes). Pointer arithmetic counts elements; use `(char *)p + 4` for bytes.',
      'Adding two pointers. It is not allowed; subtract them instead to get a distance.',
    ],
    related: ['op-subtract', 'op-multiply', 'op-compound-assign', 'op-increment', 'op-subscript'],
    lessons: ['m3-arith', 'm5-ptrarith', 'm3-overflow', 'm1-arith'],
    aliases: ['plus', 'add', 'addition', 'sum', 'pointer arithmetic'],
  },
  {
    id: 'op-subtract',
    name: '-',
    cat: 'operator',
    group: 'Arithmetic',
    syntax: 'a - b',
    summary: 'Subtracts numbers, moves a pointer back, or measures the distance between two pointers in elements.',
    explain: [
      'Binary `-` subtracts after the usual arithmetic conversions, just like `+`. With unsigned types a "negative" result wraps around to a large positive value: `3u - 5u` is `4294967294`.',
      'With a pointer on the left and an integer on the right, `p - n` moves back `n` elements. With **two pointers** into the same array, `q - p` gives the number of **elements** between them, as a signed `ptrdiff_t` (from `<stddef.h>`, printed with `%td`).',
      'A common trick: `c - \'0\'` turns a digit character into its value, because the digits `\'0\'`..`\'9\'` are consecutive in every C character set.',
    ],
    examples: [
      {
        title: 'Numbers, characters and pointer distance',
        code: String.raw`#include <stddef.h>
#include <stdio.h>

int main(void) {
    int arr[] = {1, 2, 3, 4, 5, 6};
    int *first = &arr[1];
    int *last = &arr[5];
    ptrdiff_t n = last - first;
    printf("%d\n", 10 - 3);
    printf("%td\n", n);
    printf("%d\n", '7' - '0');
    return 0;
}
`,
        output: '7\n4\n7\n',
        note: 'The pointers are 16 bytes apart, but the difference is 4 because it counts `int`s.',
      },
      {
        title: 'Unsigned subtraction wraps',
        code: String.raw`#include <stdio.h>

int main(void) {
    unsigned a = 3, b = 5;
    printf("%u\n", a - b);
    printf("%d\n", (int)b - (int)a);
    return 0;
}
`,
        output: '4294967294\n2\n',
      },
      {
        title: 'Elapsed ticks across counter wraparound',
        code: String.raw`#include <inttypes.h>
#include <stdint.h>
#include <stdio.h>

int main(void) {
    uint32_t start = 4294967290u;
    uint32_t now = 6;
    uint32_t elapsed = now - start;
    printf("elapsed = %" PRIu32 " ticks\n", elapsed);
    printf("timeout(10)? %s\n", elapsed >= 10 ? "yes" : "no");
    return 0;
}
`,
        output: 'elapsed = 12 ticks\ntimeout(10)? yes\n',
        note: 'The counter wrapped from 4294967295 to 0 between the two readings. Unsigned subtraction wraps too, so `now - start` is still the true distance, 12.',
      },
    ],
    behavior: [
      'Number - number: usual arithmetic conversions; result has the common type.',
      'Pointer - integer: pointer of the same type moved back `n` elements.',
      'Pointer - pointer: both must point into (or one past) the same array; result is `ptrdiff_t` (a `long` on x86-64), in elements.',
      'Signed overflow (`INT_MIN - 1`) is undefined; unsigned subtraction wraps modulo 2^N.',
      'Left-to-right associative: `10 - 4 - 3` is `(10 - 4) - 3` = 3.',
    ],
    mistakes: [
      'Checking `if (strlen(a) - strlen(b) < 0)`: `size_t` is unsigned so the result is never negative. Compare directly: `strlen(a) < strlen(b)`.',
      'Subtracting pointers into different arrays or objects. It is undefined; only subtract pointers into the same array.',
      'Printing a pointer difference with `%d`. Use `%td` for `ptrdiff_t`.',
    ],
    related: ['op-add', 'op-unary-plus-minus', 'op-decrement', 'op-compound-assign', 'op-subscript'],
    lessons: ['m3-arith', 'm5-ptrarith', 'm3-overflow', 'm1-signed'],
    aliases: ['minus', 'subtract', 'subtraction', 'difference', 'ptrdiff_t', 'pointer difference'],
  },
  {
    id: 'op-multiply',
    name: '*',
    cat: 'operator',
    group: 'Arithmetic',
    syntax: 'a * b',
    summary: 'Multiplies two numbers.',
    explain: [
      'Binary `*` multiplies after the usual arithmetic conversions. The result has the common type, so `int * int` is computed in `int` and can overflow even when you store it into a wider variable.',
      'To get a wide result, widen **an operand**, not the result: `(long long)a * b` multiplies in 64 bits; `(long long)(a * b)` overflows first and converts afterwards.',
      'The same symbol has two other meanings: in a declaration (`int *p`) it makes a pointer type, and as a unary operator (`*p`) it dereferences. See the dereference entry.',
    ],
    examples: [
      {
        title: 'Multiply, and widen before overflow',
        code: String.raw`#include <stdio.h>

int main(void) {
    int w = 12, h = 5;
    int big = 100000;
    long long ok = (long long)big * big;
    printf("%d\n", w * h);
    printf("%.2f\n", 1.5 * 3);
    printf("%lld\n", ok);
    return 0;
}
`,
        output: '60\n4.50\n10000000000\n',
        note: '`big * big` in `int` would overflow (undefined behavior); the cast makes the multiplication 64-bit.',
      },
      {
        title: 'Size a buffer, checking for overflow first',
        code: String.raw`#include <stdint.h>
#include <stdio.h>

static int buf_size(size_t count, size_t elem, size_t *out) {
    if (elem != 0 && count > SIZE_MAX / elem)
        return -1;
    *out = count * elem;
    return 0;
}

int main(void) {
    size_t n;
    if (buf_size(1500, sizeof(uint32_t), &n) == 0)
        printf("1500 words: %zu bytes\n", n);
    if (buf_size(SIZE_MAX / 2, sizeof(uint32_t), &n) != 0)
        printf("SIZE_MAX/2 words: rejected\n");
    return 0;
}
`,
        output: '1500 words: 6000 bytes\nSIZE_MAX/2 words: rejected\n',
        note: 'Unsigned multiplication silently wraps, so test `count > SIZE_MAX / elem` before multiplying, as `calloc` and `reallocarray` do internally.',
      },
      {
        title: 'Multiply before dividing with integers',
        code: String.raw`#include <stdio.h>

int main(void) {
    int link_mbps = 1250;
    printf("%d\n", link_mbps * 75 / 100);
    printf("%d\n", link_mbps / 100 * 75);
    printf("%d\n", 75 / 100 * link_mbps);
    return 0;
}
`,
        output: '937\n900\n0\n',
        note: '75% of 1250 is 937.5. Multiplying first keeps the precision (937); dividing first truncates to 12 and gives 900; `75 / 100` is 0. Multiplying first needs enough range for the intermediate product.',
      },
    ],
    behavior: [
      'Usual arithmetic conversions apply; result type is the common type.',
      'Signed overflow is undefined; unsigned multiplication wraps modulo 2^N.',
      'Same precedence as `/` and `%`, higher than `+` and `-`; left-to-right associative.',
      'gcc turns multiplication by a power of two into a shift, and small constants into `lea` instructions on x86-64.',
    ],
    mistakes: [
      'Writing `long long r = a * b;` with `int` operands. The product overflows before the assignment; write `(long long)a * b`.',
      'Computing an allocation size as `n * sizeof(T)` without checking `n`. A huge `n` wraps `size_t`; check `n <= SIZE_MAX / sizeof(T)` or use `calloc(n, sizeof(T))`.',
    ],
    related: ['op-divide', 'op-add', 'op-dereference', 'op-cast', 'op-compound-assign'],
    lessons: ['m3-arith', 'm3-overflow', 'm1-arith'],
    aliases: ['times', 'multiply', 'multiplication', 'product', 'star', 'asterisk'],
  },
  {
    id: 'op-divide',
    name: '/',
    cat: 'operator',
    group: 'Arithmetic',
    syntax: 'a / b',
    summary: 'Divides two numbers; integer division truncates toward zero.',
    explain: [
      'If both operands are integers, `/` does **integer division** and throws away the fractional part, rounding **toward zero**: `7 / 2` is 3 and `-7 / 2` is -3 (not -4).',
      'If either operand is floating point, the division is done in floating point: `7 / 2.0` is 3.5. To average two `int`s, convert one operand first: `(double)sum / n`. Converting afterwards, `(double)(sum / n)`, is too late.',
      'Integer **division by zero is undefined behavior**; on x86-64 Linux it raises SIGFPE and kills the program. `INT_MIN / -1` is also undefined (the true result does not fit) and also traps on x86-64. Floating-point division by zero is defined by IEEE 754: it gives `inf`, `-inf` or `nan`.',
    ],
    examples: [
      {
        title: 'Integer versus floating-point division',
        code: String.raw`#include <stdio.h>

int main(void) {
    int total = 17, n = 4;
    printf("%d\n", 7 / 2);
    printf("%d\n", -7 / 2);
    printf("%.2f\n", 7 / 2.0);
    printf("%.2f\n", (double)total / n);
    printf("%.2f\n", (double)(total / n));
    return 0;
}
`,
        output: '3\n-3\n3.50\n4.25\n4.00\n',
        note: 'The last line divides in `int` first (17 / 4 = 4) and only then converts.',
      },
      {
        title: 'Floating-point division by zero',
        code: String.raw`#include <stdio.h>

int main(void) {
    double zero = 0.0;
    printf("%f\n", 1.0 / zero);
    printf("%f\n", -1.0 / zero);
    return 0;
}
`,
        output: 'inf\n-inf\n',
        note: 'Defined for `double` by IEEE 754. The same with `int` would crash.',
      },
      {
        title: 'Round up: packets needed for a payload',
        code: String.raw`#include <stdio.h>

static unsigned packets(unsigned len, unsigned mtu) {
    return (len + mtu - 1) / mtu;
}

int main(void) {
    unsigned sizes[] = {0, 1, 1500, 1501, 4000};
    for (int i = 0; i < 5; i++)
        printf("%u bytes -> %u packets\n", sizes[i], packets(sizes[i], 1500));
    return 0;
}
`,
        output: '0 bytes -> 0 packets\n1 bytes -> 1 packets\n1500 bytes -> 1 packets\n1501 bytes -> 2 packets\n4000 bytes -> 3 packets\n',
        note: 'Integer `/` rounds down, so add `mtu - 1` first to round up. The sum must not overflow, which holds for realistic lengths.',
      },
    ],
    behavior: [
      'Integer result is truncated toward zero (C99 and later); `(a / b) * b + a % b == a` always holds.',
      'Integer division by zero is undefined; on x86-64 the `idiv` instruction raises #DE and Linux sends SIGFPE.',
      '`INT_MIN / -1` (and `INT_MIN % -1`) is undefined; on x86-64 it also raises SIGFPE.',
      'Floating-point `x / 0.0` gives `inf` or `-inf`; `0.0 / 0.0` gives `nan`.',
      'gcc compiles division by a constant into a multiply and shift; integer division by a variable is one of the slowest integer instructions (tens of cycles).',
    ],
    mistakes: [
      'Writing `double avg = sum / n;` with `int` operands. It truncates before converting; write `(double)sum / n`.',
      'Assuming `-7 / 2` rounds down to -4. It truncates toward zero; to floor, adjust when the remainder is negative.',
      'Dividing by user input without checking for zero. Check `if (n != 0)` first.',
    ],
    related: ['op-modulo', 'op-multiply', 'op-cast', 'op-compound-assign'],
    lessons: ['m3-arith', 'm3-conversions', 'm3-ub', 'm1-float'],
    aliases: ['division', 'divide', 'slash', 'quotient', 'integer division', 'truncation'],
  },
  {
    id: 'op-modulo',
    name: '%',
    cat: 'operator',
    group: 'Arithmetic',
    syntax: 'a % b',
    summary: 'Gives the remainder of integer division.',
    explain: [
      '`a % b` is the remainder left over by `a / b`. It only works on integer types; for `double` use `fmod` from `<math.h>`.',
      'Because `/` truncates toward zero, the **sign of the result follows the left operand**: `-7 % 3` is -1 and `7 % -3` is 1. It is a remainder, not the mathematical modulus. For a result always in `0..n-1`, write `((x % n) + n) % n`.',
      'Typical uses: even/odd tests (`n % 2 == 0`), wrapping an index around a ring buffer (`(i + 1) % size`), and splitting a number into digits (`n % 10`). `% 0` is undefined behavior, like division by zero.',
    ],
    examples: [
      {
        title: 'Even or odd, and the sign rule',
        code: String.raw`#include <stdio.h>

int main(void) {
    for (int i = 1; i <= 4; i++)
        printf("%d is %s\n", i, i % 2 == 0 ? "even" : "odd");
    printf("%d %d %d\n", 7 % 3, -7 % 3, 7 % -3);
    printf("%d\n", ((-7 % 3) + 3) % 3);
    return 0;
}
`,
        output: '1 is odd\n2 is even\n3 is odd\n4 is even\n1 -1 1\n2\n',
      },
      {
        title: 'Wrap an index and take digits',
        code: String.raw`#include <stdio.h>

int main(void) {
    int slot = 0;
    for (int i = 0; i < 6; i++) {
        printf("%d ", slot);
        slot = (slot + 1) % 4;
    }
    printf("\n");
    for (int n = 1234; n > 0; n /= 10)
        printf("%d ", n % 10);
    printf("\n");
    return 0;
}
`,
        output: '0 1 2 3 0 1 \n4 3 2 1 \n',
      },
      {
        title: 'A remainder that is never negative',
        code: String.raw`#include <stdio.h>

static int wrap(int i, int n) {
    return ((i % n) + n) % n;
}

int main(void) {
    int n = 8;
    printf("%d %d\n", -3 % n, wrap(-3, n));
    printf("%d %d\n", -8 % n, wrap(-8, n));
    for (int step = 0; step > -4; step--)
        printf("slot %d\n", wrap(2 + step * 3, n));
    return 0;
}
`,
        output: '-3 5\n0 0\nslot 2\nslot 7\nslot 4\nslot 1\n',
        note: 'C `%` takes the sign of the left operand, so `-3 % 8` is -3, not a valid index. Adding `n` and taking `%` again maps every value into 0..n-1, which is what a ring buffer stepping backwards needs.',
      },
    ],
    behavior: [
      'Both operands must have integer type; the usual arithmetic conversions apply.',
      'Result satisfies `(a / b) * b + a % b == a`; its sign matches `a` (or it is 0).',
      '`a % 0` is undefined (SIGFPE on x86-64); `INT_MIN % -1` is undefined too.',
      'For unsigned `x` and a power of two `n`, `x % n` equals `x & (n - 1)`; gcc makes that substitution itself.',
      'Same precedence as `*` and `/`; left-to-right.',
    ],
    mistakes: [
      'Testing odd numbers with `n % 2 == 1`. It fails for negative odd numbers (result -1); test `n % 2 != 0`.',
      'Using `%` on `double`. It does not compile; use `fmod(x, y)` and link with `-lm`.',
      'Mixing signed and unsigned: `-1 % 10u` converts -1 to 4294967295 first and gives 5. Keep both operands the same signedness.',
    ],
    related: ['op-divide', 'op-bitwise-and', 'op-compound-assign', 'op-ternary'],
    lessons: ['m3-arith', 'm7-queue', 'm1-arith'],
    aliases: ['modulo', 'modulus', 'mod', 'remainder', 'percent', 'even', 'odd'],
  },
  {
    id: 'op-unary-plus-minus',
    name: '+x  -x',
    cat: 'operator',
    group: 'Arithmetic',
    syntax: '-expr\n+expr',
    summary: 'Unary minus negates a value; unary plus returns it unchanged, after integer promotion.',
    explain: [
      'Unary `-x` is the negative of `x`. Unary `+x` is the value of `x`. Both first apply **integer promotion**, so for a `char`, `short` or `unsigned char` operand the result is an `int`.',
      'For unsigned types negation wraps: `-1u` is `UINT_MAX` (4294967295). That is well defined and is a common way to write "all bits set".',
      'For signed types, `-INT_MIN` is **undefined** because +2147483648 does not fit in `int` (two\'s complement has one more negative value than positive).',
    ],
    examples: [
      {
        title: 'Negation and promotion',
        code: String.raw`#include <stdio.h>

int main(void) {
    int a = 5;
    unsigned char c = 200;
    unsigned u = 1;
    printf("%d %d\n", -a, +a);
    printf("%d\n", -c);
    printf("%u\n", -u);
    printf("%d\n", - -a);
    return 0;
}
`,
        output: '-5 5\n-200\n4294967295\n5\n',
        note: '`-c` is computed in `int`, so it is -200, not a wrapped byte.',
      },
      {
        title: 'Absolute difference of readings',
        code: String.raw`#include <stdio.h>

static int absdiff(int a, int b) {
    int d = a - b;
    return d < 0 ? -d : d;
}

int main(void) {
    int temps[] = {41, 47, 44, 44, 39};
    for (int i = 1; i < 5; i++)
        printf("%d -> %d: change %d\n", temps[i - 1], temps[i], absdiff(temps[i], temps[i - 1]));
    return 0;
}
`,
        output: '41 -> 47: change 6\n47 -> 44: change 3\n44 -> 44: change 0\n44 -> 39: change 5\n',
        note: 'Negating a negative difference gives its magnitude. `-d` is only a problem for `INT_MIN`, whose negation does not fit in `int` (undefined behavior).',
      },
      {
        title: 'Lowest set bit with x & -x',
        code: String.raw`#include <stdio.h>

int main(void) {
    unsigned masks[] = {0x58u, 0x80u, 0x1u, 0x0u};
    for (int i = 0; i < 4; i++) {
        unsigned x = masks[i];
        printf("0x%02X -> lowest bit 0x%02X\n", x, x & -x);
    }
    return 0;
}
`,
        output: '0x58 -> lowest bit 0x08\n0x80 -> lowest bit 0x80\n0x01 -> lowest bit 0x01\n0x00 -> lowest bit 0x00\n',
        note: 'For unsigned `x`, `-x` is 2^32 - x, which is `~x + 1`: every bit above the lowest set bit is flipped, so ANDing leaves only that bit. Use it on unsigned types; for signed `int` the trick breaks on `INT_MIN`.',
      },
    ],
    behavior: [
      'Operand is promoted (`char`/`short` to `int`); result has the promoted type.',
      '`-x` for unsigned `x` is `2^N - x` (0 stays 0).',
      '`-INT_MIN`, `-LONG_MIN` and so on are undefined behavior.',
      'Unary operators bind tighter than all binary ones and group right to left: `-a * b` is `(-a) * b`.',
      'Negating a `double` flips the sign bit: `-0.0` is a distinct value that compares equal to `0.0`.',
    ],
    mistakes: [
      'Writing `x = -x;` to get an absolute value without handling `INT_MIN`. Check for it, or use a wider type.',
      'Writing `a--b` meaning `a - (-b)`. The tokenizer reads `--`; put a space: `a - -b`.',
    ],
    related: ['op-subtract', 'op-add', 'op-bitwise-not', 'op-precedence'],
    lessons: ['m3-arith', 'm1-twos', 'm3-overflow'],
    aliases: ['negate', 'negation', 'unary minus', 'unary plus', 'negative', 'sign'],
  },

  // ───────────────────────── Increment and decrement ─────────────────────────
  {
    id: 'op-increment',
    name: '++',
    cat: 'operator',
    group: 'Increment and decrement',
    syntax: '++x   /* prefix: add 1, value is the new x */\nx++   /* postfix: add 1, value is the old x */',
    summary: 'Adds 1 to a variable; prefix gives the new value, postfix gives the old one.',
    explain: [
      'Both forms add 1 to a modifiable object (an lvalue). The difference is the **value of the expression**: `++i` evaluates to the incremented value; `i++` evaluates to the value **before** the increment. On their own as a statement (`i++;`) they do the same thing.',
      'On a pointer, `++` moves to the next element (`sizeof *p` bytes). `*p++` reads `*p` and then advances `p`, because postfix `++` binds tighter than `*`: it is `*(p++)`.',
      'Modifying the same variable twice without a sequence point between, or reading it for another purpose, is **undefined behavior**: `i = i++`, `i++ + i++`, `a[i] = i++`. gcc warns about many of these with `-Wsequence-point` (part of `-Wall`).',
    ],
    examples: [
      {
        title: 'Prefix versus postfix',
        code: String.raw`#include <stdio.h>

int main(void) {
    int i = 5;
    int a = i++;
    int b = ++i;
    printf("a=%d b=%d i=%d\n", a, b, i);
    return 0;
}
`,
        output: 'a=5 b=7 i=7\n',
        note: '`a` got the old value 5; `i` became 6, then `++i` made it 7 and gave 7.',
      },
      {
        title: 'Walk a string with a pointer',
        code: String.raw`#include <stdio.h>

int main(void) {
    const char *s = "hello";
    int n = 0;
    while (*s++)
        n++;
    printf("%d\n", n);
    return 0;
}
`,
        output: '5\n',
        note: '`*s++` tests the current character, then moves `s` forward.',
      },
      {
        title: 'Append to an array',
        code: String.raw`#include <stdio.h>

int main(void) {
    int buf[8];
    int len = 0;
    for (int v = 10; v <= 40; v += 10)
        buf[len++] = v;
    printf("len=%d last=%d\n", len, buf[len - 1]);
    return 0;
}
`,
        output: 'len=4 last=40\n',
      },
    ],
    behavior: [
      'Operand must be a modifiable lvalue of arithmetic or pointer type; the result is not an lvalue in C.',
      'Postfix `x++` has postfix precedence (highest); prefix `++x` has unary precedence.',
      'Incrementing a signed variable past its maximum is undefined; unsigned wraps to 0.',
      'Incrementing a pointer past one-past-the-end of its array is undefined.',
      '`i = i++;` and `printf("%d %d", i, i++);` are undefined (unsequenced modification and access).',
      'With optimization, `i++` and `++i` as statements compile to the same `add`/`inc` instruction.',
    ],
    mistakes: [
      'Writing `i = i++;` to increment. It is undefined; write `i++;`.',
      'Using `i` twice in one expression with `i++`, such as `a[i] = i++;`. Split it into two statements.',
      'Expecting `*p++ += 1` or `(*p)++` to mean the same thing. `(*p)++` increments the pointed-to value; `*p++` advances the pointer.',
    ],
    related: ['op-decrement', 'op-compound-assign', 'op-dereference', 'op-add', 'op-precedence'],
    lessons: ['m3-incdec', 'm5-ptrarith', 'm3-ub', 'm3-for'],
    aliases: ['increment', 'plus plus', 'prefix', 'postfix', 'pre-increment', 'post-increment', 'i++'],
  },
  {
    id: 'op-decrement',
    name: '--',
    cat: 'operator',
    group: 'Increment and decrement',
    syntax: '--x   /* prefix: subtract 1, value is the new x */\nx--   /* postfix: subtract 1, value is the old x */',
    summary: 'Subtracts 1 from a variable; prefix gives the new value, postfix gives the old one.',
    explain: [
      '`--x` subtracts 1 and evaluates to the new value; `x--` subtracts 1 and evaluates to the old value. Everything said about `++` applies: it needs an lvalue, works on pointers in elements, and must not be combined with another use of the same variable in one expression.',
      'A useful idiom for counting down with an unsigned index is `for (size_t i = n; i-- > 0; )`. The test uses the old value, so the body sees `n-1` down to `0`, and the loop never needs `i >= 0`, which is always true for unsigned types.',
    ],
    examples: [
      {
        title: 'Countdown with postfix',
        code: String.raw`#include <stdio.h>

int main(void) {
    int n = 3;
    while (n-- > 0)
        printf("%d ", n);
    printf("\nafter: %d\n", n);
    int j = 10;
    printf("%d\n", --j);
    return 0;
}
`,
        output: '2 1 0 \nafter: -1\n9\n',
        note: 'The test sees 3, 2, 1, 0; the body sees the already-decremented value.',
      },
      {
        title: 'Reverse loop with an unsigned index',
        code: String.raw`#include <stddef.h>
#include <stdio.h>

int main(void) {
    int a[] = {1, 2, 3, 4};
    size_t n = sizeof a / sizeof a[0];
    for (size_t i = n; i-- > 0; )
        printf("%d ", a[i]);
    printf("\n");
    return 0;
}
`,
        output: '4 3 2 1 \n',
      },
      {
        title: 'Pop from a stack with prefix --',
        code: String.raw`#include <stdio.h>

int main(void) {
    int stack[8];
    int top = 0;
    stack[top++] = 10;
    stack[top++] = 20;
    stack[top++] = 30;
    while (top > 0) {
        int v = stack[--top];
        printf("pop %d (left %d)\n", v, top);
    }
    return 0;
}
`,
        output: 'pop 30 (left 2)\npop 20 (left 1)\npop 10 (left 0)\n',
        note: 'Push uses `top++` (store, then advance); pop uses `--top` (step back, then read). Pop into a variable first: reading `top` again in the same `printf` call as `--top` is undefined.',
      },
    ],
    behavior: [
      'Operand must be a modifiable lvalue of arithmetic or pointer type.',
      'Decrementing a signed variable below its minimum is undefined; unsigned 0 wraps to the maximum.',
      'Decrementing a pointer before the first element of its array is undefined, even if you never dereference it.',
      'Postfix form has postfix precedence; prefix form has unary precedence.',
    ],
    mistakes: [
      'Writing `for (size_t i = n - 1; i >= 0; i--)`. The condition is always true and the loop never ends (gcc `-Wextra` warns). Use `for (size_t i = n; i-- > 0; )`.',
      'Writing `x = x--;`. It is undefined; write `x--;`.',
    ],
    related: ['op-increment', 'op-subtract', 'op-compound-assign', 'op-relational'],
    lessons: ['m3-incdec', 'm3-while', 'm3-for'],
    aliases: ['decrement', 'minus minus', 'prefix', 'postfix', 'countdown', 'i--'],
  },

  // ───────────────────────────── Comparison ─────────────────────────────
  {
    id: 'op-equal',
    name: '==',
    cat: 'operator',
    group: 'Comparison',
    syntax: 'a == b',
    summary: 'Tests whether two values are equal; gives the int 1 or 0.',
    explain: [
      '`a == b` compares two values after the usual arithmetic conversions and yields an `int`: **1** if equal, **0** if not. C has no separate boolean result type for comparisons.',
      'Pointers compare equal when they point to the same object (or are both null). That is why `==` on two strings compares **addresses**, not text: use `strcmp(a, b) == 0` to compare contents.',
      'Floating-point values often are not exactly what they look like: `0.1 + 0.2 == 0.3` is false. Compare with a tolerance instead. `NaN == NaN` is false too.',
    ],
    examples: [
      {
        title: 'Numbers, doubles and strings',
        code: String.raw`#include <stdio.h>
#include <string.h>

int main(void) {
    double x = 0.1 + 0.2;
    double d = x - 0.3;
    char a[] = "cat", b[] = "cat";
    printf("%d %d\n", 5 == 5, 5 == 6);
    printf("%d\n", x == 0.3);
    printf("%d\n", d < 1e-9 && d > -1e-9);
    printf("%d\n", strcmp(a, b) == 0);
    return 0;
}
`,
        output: '1 0\n0\n1\n1\n',
        note: '`a == b` here would compare two different arrays\' addresses and be 0; `strcmp` compares the characters.',
      },
      {
        title: 'Look up a protocol number',
        code: String.raw`#include <stdio.h>

struct proto { int num; const char *name; };

static const char *proto_name(int num) {
    static const struct proto tab[] = {{1, "ICMP"}, {6, "TCP"}, {17, "UDP"}};
    for (int i = 0; i < 3; i++)
        if (tab[i].num == num)
            return tab[i].name;
    return "unknown";
}

int main(void) {
    int seen[] = {6, 17, 47, 1};
    for (int i = 0; i < 4; i++)
        printf("%d: %s\n", seen[i], proto_name(seen[i]));
    return 0;
}
`,
        output: '6: TCP\n17: UDP\n47: unknown\n1: ICMP\n',
      },
      {
        title: 'Structs and arrays have no ==',
        code: String.raw`#include <stdio.h>
#include <string.h>

struct mac { unsigned char b[6]; };

static int mac_eq(const struct mac *x, const struct mac *y) {
    return memcmp(x->b, y->b, sizeof x->b) == 0;
}

int main(void) {
    struct mac a = {{0x00, 0x1b, 0x21, 0x3c, 0x4d, 0x5e}};
    struct mac b = a;
    struct mac c = {{0x00, 0x1b, 0x21, 0x3c, 0x4d, 0x5f}};
    printf("a vs b: %d\n", mac_eq(&a, &b));
    printf("a vs c: %d\n", mac_eq(&a, &c));
    printf("same object: %d\n", &a == &b);
    return 0;
}
`,
        output: 'a vs b: 1\na vs c: 0\nsame object: 0\n',
        note: '`a == b` on structs does not compile. `memcmp` is safe here because the struct is just an array of bytes; for structs with padding, compare member by member instead.',
      },
    ],
    behavior: [
      'Result type is `int`, value 0 or 1.',
      'Operands undergo the usual arithmetic conversions: `-1 == 0xFFFFFFFFu` is 1, because -1 becomes `UINT_MAX`.',
      'Pointers may be compared with `==` with a null pointer constant or another pointer of compatible type or `void *`.',
      'Lower precedence than `<` `>` and higher than `&`; so `x & 1 == 0` parses as `x & (1 == 0)` (gcc warns with `-Wparentheses`).',
      'Structs and arrays cannot be compared with `==`; compare members, or use `memcmp` only for padding-free data.',
    ],
    mistakes: [
      'Writing `if (x = 5)` instead of `if (x == 5)`. It assigns and is always true; gcc warns under `-Wall`. Some write `if (5 == x)` so a typo fails to compile.',
      'Comparing strings with `==`. Use `strcmp(a, b) == 0`.',
      'Comparing computed doubles exactly. Use `fabs(a - b) < eps`.',
    ],
    related: ['op-not-equal', 'op-relational', 'op-assign', 'op-logical-not', 'op-precedence'],
    lessons: ['m3-logic', 'm3-if', 'm1-float'],
    aliases: ['equal', 'equals', 'equality', 'double equals', 'compare', 'is equal'],
  },
  {
    id: 'op-not-equal',
    name: '!=',
    cat: 'operator',
    group: 'Comparison',
    syntax: 'a != b',
    summary: 'Tests whether two values differ; gives the int 1 or 0.',
    explain: [
      '`a != b` is the opposite of `a == b`: it yields `int` **1** when the values differ and **0** when they are equal. The same conversion rules apply.',
      'It is the usual loop test for sentinels: `while ((c = getchar()) != EOF)`, `while (p != NULL)`, `while (*s != \'\\0\')`. The parentheses around the assignment are required because `!=` binds tighter than `=`.',
    ],
    examples: [
      {
        title: 'Read until EOF',
        code: String.raw`#include <stdio.h>

int main(void) {
    int c, n = 0;
    while ((c = getchar()) != EOF)
        if (c != '\n')
            n++;
    printf("%d\n", n);
    return 0;
}
`,
        stdin: 'hi there\n',
        output: '8\n',
        note: '`c` is an `int`, not a `char`, so it can hold every byte value and also `EOF` (-1).',
      },
      {
        title: 'Values are equal or not: the result is 0 or 1',
        code: String.raw`#include <stdio.h>

int main(void) {
    int port = 22;
    char c = 'y';
    printf("%d %d\n", port != 22, port != 80);
    printf("%d\n", c != 'n');
    printf("%d\n", (port != 0) + (c != 0));
    return 0;
}
`,
        output: '0 1\n1\n2\n',
      },
      {
        title: 'NaN is the one value that is != itself',
        code: String.raw`#include <math.h>
#include <stdio.h>

int main(void) {
    double vals[] = {1.5, NAN, 0.0};
    for (int i = 0; i < 3; i++) {
        double x = vals[i];
        printf("%g: x != x is %d, isnan is %d\n", x, x != x, isnan(x) != 0);
    }
    return 0;
}
`,
        output: '1.5: x != x is 0, isnan is 0\nnan: x != x is 1, isnan is 1\n0: x != x is 0, isnan is 0\n',
        note: 'Every comparison with NaN is false except `!=`, so `x != x` detects it. `isnan` says the same thing more readably. gcc on x86-64 Linux prints NaN as `nan`.',
      },
    ],
    behavior: [
      'Result type is `int`, value 0 or 1; `a != b` is always `!(a == b)` for integers and pointers.',
      'For floating point, `x != x` is 1 only when `x` is NaN.',
      'Same precedence as `==`: below the relational operators, above `&`.',
    ],
    mistakes: [
      'Writing `while (c = getchar() != EOF)`. That assigns the comparison result (0 or 1) to `c`; write `while ((c = getchar()) != EOF)`.',
      'Storing `getchar()` in a `char` and comparing with `EOF`. Use an `int`, or a 0xFF byte can look like EOF (or EOF never matches, if `char` is unsigned).',
    ],
    related: ['op-equal', 'op-relational', 'op-assign', 'op-logical-not'],
    lessons: ['m3-logic', 'm3-while'],
    aliases: ['not equal', 'not equals', 'inequality', 'differs', 'bang equals'],
  },
  {
    id: 'op-relational',
    name: '<  >  <=  >=',
    cat: 'operator',
    group: 'Comparison',
    syntax: 'a < b\na > b\na <= b\na >= b',
    summary: 'Order comparisons; each gives the int 1 if true and 0 if false.',
    explain: [
      'The four relational operators compare after the **usual arithmetic conversions** and yield `int` 1 or 0. That conversion is the source of the classic surprise: when an `int` meets an `unsigned int`, the `int` is converted to unsigned. So `-1 < 1u` is **false**, because -1 becomes 4294967295. gcc reports this with `-Wsign-compare` (in `-Wextra`).',
      'Small types are promoted first: `unsigned char` and `unsigned short` become `int`, so comparing them with a negative `int` works as expected. The trap is with `unsigned int`, `unsigned long` and `size_t`.',
      'C does not chain comparisons. `0 < x < 10` parses as `(0 < x) < 10`, which compares 0 or 1 with 10 and is always true. Write `0 < x && x < 10`.',
      'Pointers can be ordered only when they point into the same array (or one past it); the result reflects element order.',
    ],
    examples: [
      {
        title: 'Range checks',
        code: String.raw`#include <stdio.h>

int main(void) {
    int x = 5;
    printf("%d %d %d %d\n", x < 10, x > 10, x <= 5, x >= 6);
    printf("%d\n", 0 <= x && x < 10);
    int arr[4];
    int *p = &arr[1], *q = &arr[3];
    printf("%d\n", p < q);
    return 0;
}
`,
        output: '1 0 1 0\n1\n1\n',
      },
      {
        title: 'Signed meets unsigned',
        code: String.raw`#include <stdio.h>

int main(void) {
    int i = -1;
    unsigned u = 1;
    printf("%d\n", (unsigned)i < u);
    printf("%d\n", i < (int)u);
    return 0;
}
`,
        output: '0\n1\n',
        note: 'The first line is what `i < u` does implicitly: -1 becomes 4294967295. Convert to a common signed type when values can be negative.',
      },
      {
        title: 'Pointer comparison to stop at the end of a buffer',
        code: String.raw`#include <stdio.h>

int main(void) {
    const char pkt[] = "GET /index.html HTTP/1.1";
    const char *p = pkt;
    const char *end = pkt + sizeof pkt - 1;
    while (p < end && *p != ' ')
        p++;
    const char *start = ++p;
    while (p < end && *p != ' ')
        p++;
    printf("path: %.*s\n", (int)(p - start), start);
    printf("bytes left: %td\n", end - p);
    return 0;
}
`,
        output: 'path: /index.html\nbytes left: 9\n',
        note: '`p < end` is valid because both pointers point into the same array (or one past its end). Comparing pointers to unrelated objects with `<` is undefined.',
      },
    ],
    behavior: [
      'Result type is `int`, value 0 or 1.',
      'Usual arithmetic conversions: `int` vs `unsigned int` compares as unsigned; `int` vs `long` (64-bit) compares as `long`, which is safe.',
      'Any comparison involving NaN is false.',
      'Precedence: above `==`/`!=`, below shifts. Left-to-right associative.',
      'Comparing pointers into different objects with `<` is undefined; compare `(uintptr_t)` values if you must.',
    ],
    mistakes: [
      'Comparing an `int` with `sizeof` or `strlen` (both `size_t`): `if (i < strlen(s))` with negative `i` misbehaves. Keep indexes as `size_t`, or check `i >= 0` first.',
      'Writing `a < b < c`. Write `a < b && b < c`.',
      'Ignoring `-Wsign-compare` warnings. Fix the types instead of silencing them.',
    ],
    related: ['op-equal', 'op-not-equal', 'op-logical-and', 'op-ternary', 'op-cast'],
    lessons: ['m3-logic', 'm3-overflow', 'm3-conversions'],
    aliases: ['less than', 'greater than', 'less or equal', 'greater or equal', 'compare', 'signed unsigned comparison', '-Wsign-compare'],
  },

  // ───────────────────────────── Logical ─────────────────────────────
  {
    id: 'op-logical-and',
    name: '&&',
    cat: 'operator',
    group: 'Logical',
    syntax: 'a && b',
    summary: 'Logical AND: 1 if both operands are nonzero, else 0; stops early if the left is zero.',
    explain: [
      '`a && b` treats any nonzero value (or non-null pointer) as true. It yields `int` **1** if both are true, otherwise **0**.',
      'It **short-circuits**: `a` is evaluated first, and if it is false, `b` is not evaluated at all. There is a **sequence point** after `a`, so every side effect of `a` is complete before `b` starts. This makes guards safe: `p != NULL && p->len > 0` never dereferences a null pointer.',
      'Do not confuse it with bitwise `&`, which evaluates both sides and combines bits: `1 & 2` is 0 but `1 && 2` is 1.',
    ],
    examples: [
      {
        title: 'Short-circuit in action',
        code: String.raw`#include <stdio.h>

static int check(const char *name, int v) {
    printf("check %s\n", name);
    return v;
}

int main(void) {
    if (check("a", 0) && check("b", 1))
        printf("both\n");
    printf("%d %d\n", 3 && 7, 3 && 0);
    return 0;
}
`,
        output: 'check a\n1 0\n',
        note: '`check("b", 1)` never runs, because the left side was already false.',
      },
      {
        title: 'Guard before use',
        code: String.raw`#include <stddef.h>
#include <stdio.h>

int main(void) {
    int arr[] = {4, 0, 9};
    int *p = NULL;
    for (size_t i = 0; i < 3 && arr[i] != 0; i++)
        printf("%d\n", arr[i]);
    if (p != NULL && *p > 0)
        printf("positive\n");
    return 0;
}
`,
        output: '4\n',
        note: '`*p` is never evaluated, so the null pointer is never dereferenced.',
      },
      {
        title: 'Truth table: any nonzero value is true',
        code: String.raw`#include <stdio.h>

int main(void) {
    printf("%d %d %d %d\n", 0 && 0, 0 && 1, 1 && 0, 1 && 1);
    printf("%d\n", 5 && -3);
    printf("%d\n", 'a' && 0.0);
    return 0;
}
`,
        output: '0 0 0 1\n1\n0\n',
        note: 'Operands are tested against zero, and the result is always the `int` 0 or 1, never the operand value.',
      },
    ],
    behavior: [
      'Operands are scalars (numbers or pointers); result is `int` 0 or 1.',
      'Left operand is evaluated first; right operand only if the left is nonzero.',
      'Sequence point between the operands.',
      'Precedence: below `|`, above `||`. So `a || b && c` is `a || (b && c)` (gcc suggests parentheses).',
      'gcc compiles `&&` in a condition to conditional jumps, not to a value, unless the result is stored.',
    ],
    mistakes: [
      'Writing `if (x & FLAG && y)` and assuming bitwise grouping. `&` binds tighter than `&&`, so it works here, but add parentheses: `if ((x & FLAG) && y)`.',
      'Putting the guard second: `*p > 0 && p != NULL`. The order matters; test the pointer first.',
      'Using `&` when you mean `&&` with non-0/1 values: `2 & 1` is 0. Use `&&` for logic.',
    ],
    related: ['op-logical-or', 'op-logical-not', 'op-bitwise-and', 'op-relational', 'op-ternary'],
    lessons: ['m3-logic', 'm3-if', 'm3-precedence'],
    aliases: ['and', 'logical and', 'short circuit', 'short-circuit', 'sequence point', 'boolean and'],
  },
  {
    id: 'op-logical-or',
    name: '||',
    cat: 'operator',
    group: 'Logical',
    syntax: 'a || b',
    summary: 'Logical OR: 1 if either operand is nonzero, else 0; stops early if the left is nonzero.',
    explain: [
      '`a || b` yields `int` **1** if either operand is nonzero, otherwise **0**.',
      'It **short-circuits** the other way from `&&`: if `a` is true, `b` is not evaluated. There is a sequence point after `a`. This is used for early exits such as `if (n < 0 || n >= size) return -1;` and fallbacks such as `name = arg || "default"` style logic.',
      'Mixing `&&` and `||` without parentheses works by precedence (`&&` first) but is hard to read; gcc warns under `-Wparentheses`.',
    ],
    examples: [
      {
        title: 'Short-circuit and range rejection',
        code: String.raw`#include <stdio.h>

static int check(const char *name, int v) {
    printf("check %s\n", name);
    return v;
}

int main(void) {
    if (check("a", 1) || check("b", 0))
        printf("yes\n");
    int idx = 7, size = 5;
    if (idx < 0 || idx >= size)
        printf("index %d out of range\n", idx);
    return 0;
}
`,
        output: 'check a\nyes\nindex 7 out of range\n',
      },
      {
        title: 'Classify whitespace with a chain of ||',
        code: String.raw`#include <stdio.h>

static int is_space(int c) {
    return c == ' ' || c == '\t' || c == '\n';
}

int main(void) {
    const char *line = "set  vlan\t100 name lab\n";
    int words = 0, in_word = 0;
    for (const char *p = line; *p; p++) {
        if (is_space(*p))
            in_word = 0;
        else if (!in_word) {
            in_word = 1;
            words++;
        }
    }
    printf("%d words\n", words);
    return 0;
}
`,
        output: '5 words\n',
      },
      {
        title: '|| skips the right side, | does not',
        code: String.raw`#include <stdio.h>

static int calls;

static int check(int v) {
    calls++;
    return v;
}

int main(void) {
    calls = 0;
    int r1 = check(1) || check(0);
    printf("||: result %d, calls %d\n", r1, calls);
    calls = 0;
    int r2 = check(1) | check(0);
    printf("| : result %d, calls %d\n", r2, calls);
    calls = 0;
    int r3 = check(2) | check(1);
    printf("| : result %d, calls %d\n", r3, calls);
    return 0;
}
`,
        output: '||: result 1, calls 1\n| : result 1, calls 2\n| : result 3, calls 2\n',
        note: 'Bitwise `|` always evaluates both sides and combines bits, so `2 | 1` is 3, not 1. Use `||` for conditions.',
      },
    ],
    behavior: [
      'Operands are scalars; result is `int` 0 or 1.',
      'Right operand is evaluated only if the left operand compares equal to 0.',
      'Sequence point between the operands.',
      'Lowest precedence of the logical operators; above `?:` and assignment.',
    ],
    mistakes: [
      'Writing `if (c == \'a\' || \'b\')`. `\'b\'` is nonzero, so it is always true; write `c == \'a\' || c == \'b\'`.',
      'Using bitwise `|` for conditions with side effects. `|` evaluates both sides; use `||`.',
      'Mixing `&&` and `||` without parentheses. Add them so the grouping is obvious.',
    ],
    related: ['op-logical-and', 'op-logical-not', 'op-bitwise-or', 'op-equal'],
    lessons: ['m3-logic', 'm3-if', 'm3-precedence'],
    aliases: ['or', 'logical or', 'short circuit', 'short-circuit', 'boolean or', 'pipe pipe'],
  },
  {
    id: 'op-logical-not',
    name: '!',
    cat: 'operator',
    group: 'Logical',
    syntax: '!expr',
    summary: 'Logical NOT: gives 1 if the operand is zero (or a null pointer), else 0.',
    explain: [
      '`!x` is exactly `x == 0`. It yields `int` **1** for zero or a null pointer and **0** for anything else.',
      '`!!x` turns any value into 0 or 1, which is handy before storing a condition in a bit field or counting true values.',
      '`!` is a unary operator, so it binds tighter than comparison: `!x == 5` means `(!x) == 5`, never what was intended. gcc warns with `-Wlogical-not-parentheses`. Write `!(x == 5)` or `x != 5`.',
    ],
    examples: [
      {
        title: 'Truth values and null checks',
        code: String.raw`#include <stdio.h>

int main(void) {
    int x = 42;
    int *p = NULL;
    printf("%d %d %d\n", !0, !x, !!x);
    if (!p)
        printf("p is NULL\n");
    return 0;
}
`,
        output: '1 0 1\np is NULL\n',
      },
      {
        title: 'Check a call that returns NULL on failure',
        code: String.raw`#include <stdio.h>

int main(void) {
    FILE *fp = fopen("missing.cfg", "r");
    if (!fp) {
        printf("no config, using defaults\n");
        return 0;
    }
    printf("config opened\n");
    fclose(fp);
    return 0;
}
`,
        output: 'no config, using defaults\n',
        note: '`!fp` is the same as `fp == NULL`. The program runs in an empty directory, so `fopen` fails.',
      },
      {
        title: '!! turns any value into 0 or 1',
        code: String.raw`#include <stdio.h>

#define F_UP   0x01u
#define F_LINK 0x40u
#define F_LRO  0x800u

int main(void) {
    unsigned flags = F_UP | F_LRO;
    int up = !!(flags & F_UP);
    int link = !!(flags & F_LINK);
    int lro = !!(flags & F_LRO);
    printf("up=%d link=%d lro=%d\n", up, link, lro);
    printf("flags set: %d\n", up + link + lro);
    printf("raw lro test: %u\n", flags & F_LRO);
    return 0;
}
`,
        output: 'up=1 link=0 lro=1\nflags set: 2\nraw lro test: 2048\n',
        note: '`flags & F_LRO` is 2048, not 1. The double negation normalizes it so flags can be counted or stored in a 1-bit field. Writing `!flags & F_UP` would apply `!` first; parenthesize.',
      },
    ],
    behavior: [
      'Operand must be a scalar (number or pointer); result is `int` 0 or 1.',
      '`!x` equals `x == 0`; for a double, `!0.0` is 1 and `!NAN` is 0.',
      'Unary precedence, right-to-left.',
    ],
    mistakes: [
      'Using `!` to flip bits. `!0x0F` is 0, not 0xF0; use `~` for bitwise complement.',
      'Writing `if (!x == 5)`. Write `if (x != 5)`.',
    ],
    related: ['op-bitwise-not', 'op-equal', 'op-logical-and', 'op-logical-or'],
    lessons: ['m3-logic', 'm3-if'],
    aliases: ['not', 'logical not', 'bang', 'negation', 'double bang', '!!'],
  },

  // ───────────────────────────── Bitwise ─────────────────────────────
  {
    id: 'op-bitwise-and',
    name: '&',
    cat: 'operator',
    group: 'Bitwise',
    syntax: 'a & b',
    summary: 'Bitwise AND: each result bit is 1 only where both operands have a 1.',
    explain: [
      '`&` works on each bit position separately. **12 & 10**: `1100 & 1010 = 1000` = **8**. Only bit 3 is set in both.',
      'It is the operator for **masks**: `x & mask` keeps the bits that are 1 in `mask` and clears the rest. Test a flag with `(flags & FLAG) != 0`, extract the low byte with `x & 0xFF`, and test oddness with `n & 1`. Clear a flag with `flags &= ~FLAG`.',
      'Both operands go through **integer promotion** and the usual arithmetic conversions first. A `char` or `unsigned char` operand becomes `int`; an `int` mixed with `unsigned` becomes `unsigned`. Use unsigned types for bit work: their bits have no sign surprises.',
      'Precedence is **lower than `==`**: `x & 1 == 0` means `x & (1 == 0)`. Always parenthesize: `(x & 1) == 0`. Unary `&` is a different operator (address-of).',
    ],
    examples: [
      {
        title: 'Test flags and mask bytes',
        code: String.raw`#include <stdio.h>

#define FLAG_READ  0x1u
#define FLAG_WRITE 0x2u
#define FLAG_EXEC  0x4u

int main(void) {
    unsigned perms = FLAG_READ | FLAG_EXEC;
    printf("%u\n", 12u & 10u);
    printf("read:  %s\n", (perms & FLAG_READ) ? "yes" : "no");
    printf("write: %s\n", (perms & FLAG_WRITE) ? "yes" : "no");
    printf("low byte: 0x%X\n", 0x1234ABCDu & 0xFFu);
    return 0;
}
`,
        output: '8\nread:  yes\nwrite: no\nlow byte: 0xCD\n',
      },
      {
        title: 'Clear a bit, test odd',
        code: String.raw`#include <stdio.h>

int main(void) {
    unsigned flags = 0x7;
    flags &= ~0x2u;
    printf("0x%X\n", flags);
    for (int n = 3; n <= 6; n++)
        printf("%d %s\n", n, (n & 1) ? "odd" : "even");
    return 0;
}
`,
        output: '0x5\n3 odd\n4 even\n5 odd\n6 even\n',
        note: '`~0x2u` is `...11111101`; AND keeps every bit except bit 1.',
      },
      {
        title: 'x & (x - 1) clears the lowest set bit',
        code: String.raw`#include <stdio.h>

static int popcount(unsigned x) {
    int n = 0;
    for (; x != 0; x &= x - 1)
        n++;
    return n;
}

int main(void) {
    unsigned vals[] = {0xF0u, 64u, 96u, 0u};
    for (int i = 0; i < 4; i++) {
        unsigned x = vals[i];
        int pow2 = x != 0 && (x & (x - 1)) == 0;
        printf("%3u: %d bits set, power of two: %d\n", x, popcount(x), pow2);
    }
    return 0;
}
`,
        output: '240: 4 bits set, power of two: 0\n 64: 1 bits set, power of two: 1\n 96: 2 bits set, power of two: 0\n  0: 0 bits set, power of two: 0\n',
        note: 'Subtracting 1 flips the lowest set bit and every zero below it, so ANDing removes exactly that bit. Note the parentheses around `x & (x - 1)`: `==` binds tighter than `&`.',
      },
    ],
    behavior: [
      'Operands must be integers; integer promotion and usual arithmetic conversions apply; result has the common type.',
      'Truth table per bit: 0&0=0, 0&1=0, 1&0=0, 1&1=1.',
      'Precedence: below `==`/`!=`, above `^`, `|` and `&&`.',
      'On negative `int`s the result depends on two\'s complement representation (mandatory from C23, universal in practice); prefer unsigned.',
      'For unsigned `x` and power-of-two `n`, `x & (n - 1)` equals `x % n`.',
    ],
    mistakes: [
      'Writing `if (x & MASK == MASK)`. Comparison binds first; write `if ((x & MASK) == MASK)`.',
      'Using `&` instead of `&&` in conditions: `if (a & b)` is false for `a = 1, b = 2`. Use `&&` for logic.',
      'Clearing a bit with `flags & ~FLAG` and discarding the result. Assign it: `flags &= ~FLAG`.',
    ],
    related: ['op-bitwise-or', 'op-bitwise-xor', 'op-bitwise-not', 'op-left-shift', 'op-logical-and', 'op-address-of'],
    lessons: ['m3-bitwise', 'm1-bitmask', 'm1-gates', 'm14-regbits', 'm11-ip'],
    aliases: ['and', 'bitwise and', 'mask', 'bitmask', 'test bit', 'clear bit', 'ampersand'],
  },
  {
    id: 'op-bitwise-or',
    name: '|',
    cat: 'operator',
    group: 'Bitwise',
    syntax: 'a | b',
    summary: 'Bitwise OR: each result bit is 1 where either operand has a 1.',
    explain: [
      '`|` combines bits position by position. **12 | 10**: `1100 | 1010 = 1110` = **14**.',
      'It **sets** bits: `flags |= FLAG` turns `FLAG` on and leaves every other bit as it was. It also combines option flags (`O_WRONLY | O_CREAT | O_TRUNC`) and assembles fields that were shifted into place (`(hi << 8) | lo`).',
      'Integer promotion and the usual arithmetic conversions apply, as for `&`. Precedence is below `&` and `^` and below the comparisons, so parenthesize when mixing.',
    ],
    examples: [
      {
        title: 'Set flags and build a value',
        code: String.raw`#include <stdio.h>

#define FLAG_UP      (1u << 0)
#define FLAG_RUNNING (1u << 6)

int main(void) {
    unsigned flags = 0;
    flags |= FLAG_UP;
    flags |= FLAG_RUNNING;
    printf("%u\n", 12u | 10u);
    printf("flags = 0x%X\n", flags);
    unsigned hi = 0x12, lo = 0x34;
    printf("0x%X\n", (hi << 8) | lo);
    return 0;
}
`,
        output: '14\nflags = 0x41\n0x1234\n',
      },
      {
        title: 'Combine open() flags',
        code: String.raw`#define _POSIX_C_SOURCE 200809L
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int flags = O_WRONLY | O_CREAT | O_TRUNC;
    printf("flags = 0%o\n", (unsigned)flags);
    int fd = open("out.log", flags, 0644);
    if (fd < 0) {
        perror("open");
        return 1;
    }
    printf("wrote %zd bytes\n", write(fd, "boot ok\n", 8));
    close(fd);
    return 0;
}
`,
        output: 'flags = 01101\nwrote 8 bytes\n',
        note: 'Each `O_` constant is a separate bit, so OR builds the set. The numeric value is gcc on x86-64 Linux (glibc): 01 | 0100 | 01000.',
      },
      {
        title: '| merges bits, || only answers yes or no',
        code: String.raw`#include <stdio.h>

int main(void) {
    unsigned a = 0x0C, b = 0x0A;
    printf("a | b  = 0x%X\n", a | b);
    printf("a || b = %d\n", a || b);
    unsigned perms = 0;
    perms |= 04;
    perms |= 02;
    perms |= 04;
    printf("perms = %o\n", perms);
    return 0;
}
`,
        output: 'a | b  = 0xE\na || b = 1\nperms = 6\n',
        note: 'OR-ing the same bit twice changes nothing, so `|=` is safe to repeat. `||` would collapse the value to 1.',
      },
    ],
    behavior: [
      'Operands must be integers; promotion and usual arithmetic conversions apply.',
      'Per bit: 0|0=0, otherwise 1.',
      '`x | 0` is `x`; `x | x` is `x`; OR-ing a flag that is already set changes nothing.',
      'Precedence: below `^`, above `&&`. Both sides are always evaluated (no short-circuit).',
    ],
    mistakes: [
      'Combining flags with `+`. It works only while the flags are distinct; adding a flag twice carries into another bit. Use `|`.',
      'Using `|` instead of `||` for conditions. `|` evaluates both sides; use `||` when the right side must be skipped.',
    ],
    related: ['op-bitwise-and', 'op-bitwise-xor', 'op-left-shift', 'op-logical-or', 'op-compound-assign'],
    lessons: ['m3-bitwise', 'm1-bitmask', 'm1-gates', 'm14-regbits'],
    aliases: ['or', 'bitwise or', 'set bit', 'combine flags', 'pipe'],
  },
  {
    id: 'op-bitwise-xor',
    name: '^',
    cat: 'operator',
    group: 'Bitwise',
    syntax: 'a ^ b',
    summary: 'Bitwise exclusive OR: each result bit is 1 where the operands differ.',
    explain: [
      '`^` sets a bit when exactly one operand has it. **12 ^ 10**: `1100 ^ 1010 = 0110` = **6**.',
      'It **toggles** bits: `flags ^= FLAG` flips `FLAG` and leaves the rest. Applying the same XOR twice restores the original value (`x ^ k ^ k == x`), which is the basis of simple checksums, parity, and XOR "encryption".',
      '`^` is **not** exponentiation. `2 ^ 3` is 1. Use `1 << n` for powers of two or `pow()` for general powers.',
    ],
    examples: [
      {
        title: 'Toggle, differ, restore',
        code: String.raw`#include <stdio.h>

int main(void) {
    unsigned led = 0x0;
    printf("%u\n", 12u ^ 10u);
    for (int i = 0; i < 3; i++) {
        led ^= 0x1u;
        printf("led %u\n", led);
    }
    unsigned data = 0xCAFE, key = 0x1234;
    unsigned enc = data ^ key;
    printf("0x%X 0x%X\n", enc, enc ^ key);
    return 0;
}
`,
        output: '6\nled 1\nled 0\nled 1\n0xD8CA 0xCAFE\n',
      },
      {
        title: 'NMEA sentence checksum',
        code: String.raw`#include <stdio.h>

int main(void) {
    const char *s = "GPGLL,4916.45,N,12311.12,W,225444,A";
    unsigned char sum = 0;
    for (const char *p = s; *p; p++)
        sum ^= (unsigned char)*p;
    printf("$%s*%02X\n", s, sum);
    return 0;
}
`,
        output: '$GPGLL,4916.45,N,12311.12,W,225444,A*31\n',
        note: 'GPS receivers append the XOR of all characters between `$` and `*`. XOR is order-independent and cheap, but it cannot detect two equal errors cancelling out.',
      },
      {
        title: 'XOR swap breaks when both sides are the same object',
        code: String.raw`#include <stdio.h>

static void xor_swap(int *a, int *b) {
    *a ^= *b;
    *b ^= *a;
    *a ^= *b;
}

int main(void) {
    int x = 3, y = 9;
    xor_swap(&x, &y);
    printf("%d %d\n", x, y);
    int arr[] = {5, 7};
    xor_swap(&arr[0], &arr[0]);
    printf("%d %d\n", arr[0], arr[1]);
    return 0;
}
`,
        output: '9 3\n0 7\n',
        note: 'When `a` and `b` alias, the first line computes `v ^ v`, which is 0, and the value is lost. A temporary variable has no such trap and is just as fast.',
      },
    ],
    behavior: [
      'Operands must be integers; promotion and usual arithmetic conversions apply.',
      'Per bit: 0^0=0, 1^1=0, 0^1=1, 1^0=1.',
      '`x ^ x` is 0, `x ^ 0` is `x`; XOR is associative and commutative.',
      'Precedence: between `&` and `|`, all below the comparisons.',
    ],
    mistakes: [
      'Using `^` as a power operator. Use `1u << n` or `pow(x, y)`.',
      'Swapping with `a ^= b; b ^= a; a ^= b;` when `a` and `b` may be the same object: it zeroes it. Use a temporary variable; it is also faster.',
    ],
    related: ['op-bitwise-and', 'op-bitwise-or', 'op-bitwise-not', 'op-compound-assign'],
    lessons: ['m3-bitwise', 'm1-bitmask', 'm1-gates'],
    aliases: ['xor', 'exclusive or', 'toggle', 'flip bit', 'caret', 'parity'],
  },
  {
    id: 'op-bitwise-not',
    name: '~',
    cat: 'operator',
    group: 'Bitwise',
    syntax: '~expr',
    summary: 'Bitwise complement: flips every bit of the promoted operand.',
    explain: [
      '`~x` turns every 0 bit into 1 and every 1 into 0. For a 32-bit unsigned value, **~5**: `...00000101` becomes `...11111010` = 4294967290.',
      'The operand is **promoted first**. For `unsigned char b = 0x0F`, `~b` is computed on the `int` 15, giving `0xFFFFFFF0` = -16, not the byte 0xF0. Cast back to get a byte: `(unsigned char)~b` is 0xF0.',
      'On a signed `int`, `~x` equals `-x - 1` in two\'s complement: `~5` is -6. Its main use is building masks: `flags & ~FLAG` clears one bit and `~0u` is all ones.',
    ],
    examples: [
      {
        title: 'Complement and promotion',
        code: String.raw`#include <stdio.h>

int main(void) {
    unsigned char b = 0x0F;
    printf("%u\n", ~5u);
    printf("%d\n", ~5);
    printf("%d\n", ~b);
    printf("0x%X\n", (unsigned char)~b);
    printf("0x%X\n", ~0u);
    return 0;
}
`,
        output: '4294967290\n-6\n-16\n0xF0\n0xFFFFFFFF\n',
      },
      {
        title: 'Wildcard mask and broadcast address',
        code: String.raw`#include <stdint.h>
#include <stdio.h>

static void show(const char *what, uint32_t a) {
    printf("%-9s %u.%u.%u.%u\n", what, (unsigned)(a >> 24), (unsigned)(a >> 16 & 0xFF),
           (unsigned)(a >> 8 & 0xFF), (unsigned)(a & 0xFF));
}

int main(void) {
    uint32_t addr = 0xC0A80A37u;
    uint32_t mask = 0xFFFFFF00u;
    show("wildcard", ~mask);
    show("network", addr & mask);
    show("broadcast", (addr & mask) | ~mask);
    return 0;
}
`,
        output: 'wildcard  0.0.0.255\nnetwork   192.168.10.0\nbroadcast 192.168.10.255\n',
        note: '`~mask` turns the netmask 255.255.255.0 into the host bits 0.0.0.255 (the "wildcard mask" in ACLs).',
      },
      {
        title: '~ on a narrow constant clears the high bits',
        code: String.raw`#include <inttypes.h>
#include <stdint.h>
#include <stdio.h>

int main(void) {
    uint64_t a = 0xFFFFFFFFFFFFFFFFu, b = a;
    a &= ~0x1u;
    b &= ~(uint64_t)0x1;
    printf("0x%016" PRIX64 "\n", a);
    printf("0x%016" PRIX64 "\n", b);
    return 0;
}
`,
        output: '0x00000000FFFFFFFE\n0xFFFFFFFFFFFFFFFE\n',
        note: '`~0x1u` is a 32-bit `0xFFFFFFFE`; converted to 64 bits it becomes `0x00000000FFFFFFFE`, so the AND also wipes the upper half. Complement a value that already has the destination width.',
      },
    ],
    behavior: [
      'Operand must be an integer; it is promoted, and the result has the promoted type.',
      '`~x` on unsigned `x` is `UINT_MAX - x` (for `unsigned int`).',
      'On a signed type the result depends on two\'s complement, which gcc uses on every target: `~x == -x - 1`.',
      'Unary precedence, right-to-left.',
    ],
    mistakes: [
      'Comparing `~b == 0xF0` for an `unsigned char b`. The promoted result is `int` -16; compare `(unsigned char)~b == 0xF0`.',
      'Using `!` to invert bits. `!` gives 0 or 1; use `~`.',
      'Writing `~0` for an all-ones `unsigned long` mask. It works only through sign extension; write `~0UL`.',
    ],
    related: ['op-bitwise-and', 'op-bitwise-or', 'op-bitwise-xor', 'op-logical-not', 'op-unary-plus-minus'],
    lessons: ['m3-bitwise', 'm1-twos', 'm1-bitmask', 'm3-overflow'],
    aliases: ['not', 'bitwise not', 'complement', 'ones complement', 'invert bits', 'tilde'],
  },
  {
    id: 'op-left-shift',
    name: '<<',
    cat: 'operator',
    group: 'Bitwise',
    syntax: 'a << n',
    summary: 'Shifts the bits of a left by n places, filling with zeros on the right.',
    explain: [
      '`a << n` moves every bit `n` places toward the most significant end and fills the vacated low bits with 0. **5 << 2**: `0101` becomes `10100` = **20**. For unsigned values it equals `a * 2^n` modulo 2^N.',
      'The left operand is **promoted**; the result has the promoted type of the **left** operand only (the right operand\'s type does not matter). So `1 << 31` is an `int` shift, and `1 << 40` is undefined even if you assign it to a 64-bit variable. Write `1u << 31` or `1ULL << 40`.',
      '**Undefined behavior**: shifting by a negative count or by a count **≥ the width** of the promoted left operand (32 for `int`), and shifting a 1 into or past the sign bit of a signed value (`1 << 31`, or any negative left operand). On x86-64 the hardware masks the count to 5 or 6 bits, so `x << 32` often returns `x` unchanged, but you cannot rely on that.',
      'Shifts with `|` build packed values, such as an IPv4 address from four octets.',
    ],
    examples: [
      {
        title: 'Pack an IPv4 address',
        code: String.raw`#include <stdint.h>
#include <stdio.h>

int main(void) {
    uint32_t a = 192, b = 168, c = 1, d = 10;
    uint32_t ip = (a << 24) | (b << 16) | (c << 8) | d;
    printf("%u\n", 5u << 2);
    printf("0x%08X\n", (unsigned)ip);
    printf("%u\n", (unsigned)ip);
    return 0;
}
`,
        output: '20\n0xC0A8010A\n3232235786\n',
        note: 'Each octet is shifted to its byte position and the pieces are ORed together.',
      },
      {
        title: 'Bit masks from positions',
        code: String.raw`#include <stdio.h>

int main(void) {
    unsigned reg = 0;
    for (unsigned bit = 0; bit < 8; bit += 3)
        reg |= 1u << bit;
    printf("0x%X\n", reg);
    printf("%llu\n", 1ULL << 40);
    return 0;
}
`,
        output: '0x49\n1099511627776\n',
        note: 'Bits 0, 3 and 6: `01001001`. `1ULL` makes the 40-bit shift legal.',
      },
      {
        title: 'Multiply by powers of two',
        code: String.raw`#include <stdio.h>

int main(void) {
    unsigned x = 5;
    printf("%u %u %u\n", x << 1, x << 3, 1u << 10);
    printf("page size %u, 4 pages %u\n", 1u << 12, 4u << 12);
    return 0;
}
`,
        output: '10 40 1024\npage size 4096, 4 pages 16384\n',
        note: '`x << n` is `x * 2^n` as long as the result fits. Use unsigned operands, and keep `n` below the width of the type: `1u << 32` is undefined.',
      },
    ],
    behavior: [
      'Both operands are integers and are promoted separately; the result type is the promoted left operand. No usual arithmetic conversions between the two.',
      'Count `< 0` or `>= width` of the promoted left operand: undefined.',
      'Signed left operand: defined only if it is non-negative and the result fits; otherwise undefined (C17).',
      'Precedence: below `+` and `-`, above `<` and `>`. `1 << n + 1` is `1 << (n + 1)`.',
      'Compiles to `shl`/`sal`; the CPU masks the count to 5 bits (32-bit) or 6 bits (64-bit).',
    ],
    mistakes: [
      'Writing `1 << 31` or `1 << 35` for a mask. Use `1u << 31` and `1ULL << 35`.',
      'Shifting an `unsigned char` and expecting it to drop bits: `b << 4` is an `int` and keeps them. Cast back with `(uint8_t)(b << 4)`.',
      'Writing `x << 2 + 1` meaning `(x << 2) + 1`. Shifts bind looser than `+`; add parentheses.',
    ],
    related: ['op-right-shift', 'op-bitwise-or', 'op-bitwise-and', 'op-compound-assign', 'op-multiply', 'op-precedence'],
    lessons: ['m1-shifts', 'm3-bitwise', 'm11-ip', 'm1-bitmask', 'm14-regbits'],
    aliases: ['shift left', 'left shift', 'bit shift', 'shl', 'sal', 'multiply by power of two'],
  },
  {
    id: 'op-right-shift',
    name: '>>',
    cat: 'operator',
    group: 'Bitwise',
    syntax: 'a >> n',
    summary: 'Shifts the bits of a right by n places, dropping the low bits.',
    explain: [
      '`a >> n` moves every bit `n` places toward the least significant end; the low `n` bits fall off. **200 >> 2**: `11001000` becomes `00110010` = **50**. For unsigned or non-negative values it equals `a / 2^n` rounded down.',
      'For unsigned values the vacated high bits are filled with 0 (**logical shift**). For a **negative** signed value the result is **implementation-defined**. gcc defines it as an **arithmetic shift**: the sign bit is copied in, so `-16 >> 2` is -4 and `-1 >> 1` is still -1. That rounds toward negative infinity, unlike `/`, which truncates toward zero (`-7 >> 1` is -4, `-7 / 2` is -3).',
      'As with `<<`, a count that is negative or **≥ the width** of the promoted left operand is **undefined**, and the result type is the promoted left operand.',
      'Shift then mask to extract a field: `(ip >> 16) & 0xFF` gives the second octet of an IPv4 address.',
    ],
    examples: [
      {
        title: 'Unpack an IPv4 address',
        code: String.raw`#include <stdint.h>
#include <stdio.h>

int main(void) {
    uint32_t ip = 0xC0A8010A;
    printf("%u\n", 200u >> 2);
    printf("%u.%u.%u.%u\n",
           (unsigned)(ip >> 24) & 0xFF, (unsigned)(ip >> 16) & 0xFF,
           (unsigned)(ip >> 8) & 0xFF, (unsigned)ip & 0xFF);
    return 0;
}
`,
        output: '50\n192.168.1.10\n',
      },
      {
        title: 'Negative values on gcc',
        code: String.raw`#include <stdio.h>

int main(void) {
    int n = -16, m = -7;
    unsigned u = 0xF0000000u;
    printf("%d %d\n", n >> 2, m >> 1);
    printf("%d\n", m / 2);
    printf("%u\n", u >> 28);
    return 0;
}
`,
        output: '-4 -4\n-3\n15\n',
        note: 'gcc copies the sign bit for signed values (implementation-defined); unsigned values get zeros.',
      },
      {
        title: 'Divide by powers of two',
        code: String.raw`#include <stdio.h>

int main(void) {
    unsigned x = 1000;
    printf("%u %u %u\n", x >> 1, x >> 3, x >> 10);
    printf("0x%X\n", 0xF0u >> 4);
    return 0;
}
`,
        output: '500 125 0\n0xF\n',
        note: 'For unsigned values `x >> n` is `x / 2^n` rounded down; bits shifted out on the right are lost.',
      },
    ],
    behavior: [
      'Result type is the promoted left operand; the two operands are not converted to a common type.',
      'Unsigned (or non-negative signed) `a >> n` is `a / 2^n`, rounded down.',
      'Negative signed left operand: implementation-defined; gcc on x86-64 uses `sar` (arithmetic shift).',
      'Count negative or `>=` the promoted width: undefined.',
      'Precedence: same as `<<`, below `+`/`-`, above relational operators.',
    ],
    mistakes: [
      'Using `>>` on a signed value to divide negative numbers. It rounds toward minus infinity; use `/` or shift an unsigned value.',
      'Extracting a field with `x >> 4 & 0xF` and getting the grouping wrong in a longer expression. Write `(x >> 4) & 0xF`.',
      'Right-shifting a `char` that holds 0x80: if `char` is signed (it is on x86-64) the value is -128 and the shift brings in ones. Use `unsigned char` or `uint8_t` for bytes.',
    ],
    related: ['op-left-shift', 'op-bitwise-and', 'op-divide', 'op-compound-assign', 'op-precedence'],
    lessons: ['m1-shifts', 'm3-bitwise', 'm11-ip', 'm1-ethertype', 'm14-regbits'],
    aliases: ['shift right', 'right shift', 'bit shift', 'shr', 'sar', 'arithmetic shift', 'logical shift'],
  },

  // ───────────────────────────── Assignment ─────────────────────────────
  {
    id: 'op-assign',
    name: '=',
    cat: 'operator',
    group: 'Assignment',
    syntax: 'lvalue = expr',
    summary: 'Stores a value into an object; the expression\'s value is the stored value.',
    explain: [
      '`x = e` converts `e` to the type of `x` and stores it. The left side must be a **modifiable lvalue**: a variable, `*p`, `a[i]` or `s.m`, not a constant, an array name or a `const` object.',
      'The conversion can lose information silently: `int i = 3.9;` stores 3 (truncated toward zero), and storing 300 into an `unsigned char` stores 44 (300 mod 256). For variables gcc only warns about these with `-Wconversion`; for constants `-Woverflow` catches some.',
      'Assignment is itself an expression whose value is the stored value, and it groups **right to left**, so `a = b = 0` sets both. That also allows `while ((c = getchar()) != EOF)`.',
      'Structs can be assigned (all members are copied); arrays cannot. Copy arrays with `memcpy` or a loop. `=` in a declaration (`int x = 5;`) is initialization, which follows similar rules but also allows `{...}` lists.',
    ],
    examples: [
      {
        title: 'Chaining, conversion and struct copy',
        code: String.raw`#include <stdio.h>

struct point { int x, y; };

int main(void) {
    int a, b;
    a = b = 7;
    int i = 3.9;
    int big = 300;
    unsigned char c = big;
    struct point p = {1, 2}, q;
    q = p;
    printf("%d %d\n", a, b);
    printf("%d %d\n", i, c);
    printf("%d %d\n", q.x, q.y);
    return 0;
}
`,
        output: '7 7\n3 44\n1 2\n',
        note: '`c = big` compiles without a warning under `-Wall -Wextra`, but 300 is silently reduced to 44 (300 mod 256).',
      },
      {
        title: 'Assign inside a loop condition',
        code: String.raw`#include <stdio.h>

int main(void) {
    char buf[4];
    size_t n, total = 0;
    int chunks = 0;
    while ((n = fread(buf, 1, sizeof buf, stdin)) > 0) {
        total += n;
        chunks++;
    }
    printf("%zu bytes in %d chunks\n", total, chunks);
    return 0;
}
`,
        output: '13 bytes in 4 chunks\n',
        stdin: 'interface up\n',
        note: 'The parentheses around `n = fread(...)` are required: without them `>` binds first and `n` would get 0 or 1.',
      },
      {
        title: 'Arrays cannot be assigned; structs can',
        code: String.raw`#include <stdio.h>
#include <string.h>

struct name { char s[16]; };

int main(void) {
    char a[16] = "eth0", b[16];
    memcpy(b, a, sizeof a);
    struct name x = {"eth1"}, y;
    y = x;
    x.s[3] = '9';
    printf("%s %s %s\n", b, x.s, y.s);
    return 0;
}
`,
        output: 'eth0 eth9 eth1\n',
        note: '`b = a;` does not compile because an array name is not a modifiable lvalue. Copy with `memcpy`, or wrap the array in a struct, whose assignment copies every byte.',
      },
    ],
    behavior: [
      'Right operand is converted to the type of the left operand (as if by assignment conversion).',
      'Result is the value of the left operand after assignment; it is not an lvalue in C.',
      'Right-to-left associativity; lowest precedence except the comma operator.',
      'The order in which the two sides are evaluated is unsequenced (C17); `a[i] = i++` is undefined.',
      'Assigning a pointer of one type to another without a cast (except `void *`) is a constraint violation; gcc warns.',
    ],
    mistakes: [
      'Writing `=` in a condition instead of `==`. gcc warns ("suggest parentheses"); fix it, or if intentional, wrap it in extra parentheses and compare: `(x = f()) != 0`.',
      'Assigning one array to another (`a = b;`). It does not compile; use `memcpy(a, b, sizeof a)`.',
      'Assigning a string literal to a `char` array after declaration (`name = "bob";`). Use `strcpy` or `snprintf`.',
    ],
    related: ['op-compound-assign', 'op-equal', 'op-cast', 'op-increment', 'op-comma'],
    lessons: ['m3-arith', 'm3-vars', 'm3-conversions', 'm3-struct'],
    aliases: ['assign', 'assignment', 'equals sign', 'store', 'set'],
  },
  {
    id: 'op-compound-assign',
    name: '+=  -=  *=  /=  %=  &=  |=  ^=  <<=  >>=',
    cat: 'operator',
    group: 'Assignment',
    syntax: 'x += e   /* x = x + (e) */\nx -= e   x *= e   x /= e   x %= e\nx &= e   x |= e   x ^= e   x <<= e   x >>= e',
    summary: 'Combines an operation with assignment: x op= e behaves like x = x op (e), with x evaluated once.',
    explain: [
      '`x op= e` computes `x op (e)` and stores the result back in `x`. The right side is a single unit: `x *= a + b` is `x = x * (a + b)`.',
      'The left operand is evaluated **only once**. `arr[f()] += 1` calls `f` once, whereas `arr[f()] = arr[f()] + 1` would call it twice.',
      'The arithmetic happens in the promoted, converted type, and the result is then converted back to the type of `x`. So `unsigned char c = 250; c += 10;` computes 260 in `int` and stores 4.',
      'The bitwise forms are the standard flag idioms: `flags |= F` sets, `flags &= ~F` clears, `flags ^= F` toggles, and `x >>= 1` halves an unsigned value.',
    ],
    examples: [
      {
        title: 'Arithmetic forms',
        code: String.raw`#include <stdio.h>

int main(void) {
    int x = 10;
    x += 5;  printf("%d\n", x);
    x -= 3;  printf("%d\n", x);
    x *= 2 + 1;  printf("%d\n", x);
    x /= 4;  printf("%d\n", x);
    x %= 5;  printf("%d\n", x);
    unsigned char c = 250;
    c += 10;
    printf("%d\n", c);
    return 0;
}
`,
        output: '15\n12\n36\n9\n4\n4\n',
        note: '`x *= 2 + 1` multiplies by 3, not by 2 then adds 1.',
      },
      {
        title: 'Set, clear, toggle, test',
        code: String.raw`#include <stdio.h>

#define BIT(n) (1u << (n))

int main(void) {
    unsigned reg = 0;
    reg |= BIT(0) | BIT(4);
    printf("set:    0x%02X\n", reg);
    reg &= ~BIT(0);
    printf("clear:  0x%02X\n", reg);
    reg ^= BIT(7);
    printf("toggle: 0x%02X\n", reg);
    reg <<= 1;
    printf("shift:  0x%03X\n", reg);
    printf("bit 5:  %u\n", (reg >> 5) & 1u);
    return 0;
}
`,
        output: 'set:    0x11\nclear:  0x10\ntoggle: 0x90\nshift:  0x120\nbit 5:  1\n',
      },
      {
        title: 'The left side is evaluated once, then converted back',
        code: String.raw`#include <stdint.h>
#include <stdio.h>

static int calls;

static int next_slot(void) {
    calls++;
    return 1;
}

int main(void) {
    int hits[3] = {0, 0, 0};
    hits[next_slot()] += 10;
    printf("hits[1]=%d, next_slot called %d time(s)\n", hits[1], calls);
    uint8_t ttl = 250;
    ttl += 10;
    printf("ttl=%u\n", ttl);
    return 0;
}
`,
        output: 'hits[1]=10, next_slot called 1 time(s)\nttl=4\n',
        note: '`E1 += E2` evaluates `E1` once, unlike `E1 = E1 + E2`. The sum 260 is computed in `int` and then stored into the `uint8_t`, wrapping to 4.',
      },
    ],
    behavior: [
      '`E1 op= E2` is equivalent to `E1 = E1 op (E2)` except that `E1` is evaluated once.',
      'All the rules of `op` apply: `/= 0` and `%= 0` on integers are undefined; `<<=` by `>=` width is undefined.',
      'The result is converted to the type of `E1`; narrowing is silent without `-Wconversion`.',
      'Assignment precedence (very low), right-to-left associative.',
      'For a pointer `p`, `p += n` and `p -= n` move by `n` elements.',
    ],
    mistakes: [
      'Writing `x =+ 5` instead of `x += 5`. It parses as `x = +5`; spell the operator `+=`.',
      'Expecting `x *= a + b` to be `x * a + b`. The whole right side is computed first.',
      'Clearing a flag with `flags -= FLAG`. If the flag was not set, it borrows from other bits; use `flags &= ~FLAG`.',
    ],
    related: ['op-assign', 'op-add', 'op-bitwise-or', 'op-bitwise-and', 'op-left-shift', 'op-increment'],
    lessons: ['m3-arith', 'm3-bitwise', 'm1-bitmask', 'm14-regbits'],
    aliases: ['compound assignment', 'plus equals', 'minus equals', 'times equals', 'or equals', 'and equals', 'xor equals', 'shift assign', '+=', '|=', '&='],
  },

  // ───────────────────────────── Memory and pointers ─────────────────────────────
  {
    id: 'op-address-of',
    name: '&x',
    cat: 'operator',
    group: 'Memory and pointers',
    syntax: '&lvalue',
    summary: 'Gives the address of an object or function, as a pointer.',
    explain: [
      'Unary `&x` yields a pointer to `x`. If `x` has type `T`, `&x` has type `T *`. The operand must be an lvalue (a variable, `a[i]`, `s.m`, `*p`) or a function; it cannot be a `register` variable or a bit field.',
      'Taking an address lets another function modify your variable: `scanf("%d", &n)` and `swap(&a, &b)` both work this way. `&*p` is just `p`, and `&a[i]` is `a + i`.',
      'For an array `arr`, `&arr` has type "pointer to the whole array" (`int (*)[4]`), which has the same address as `&arr[0]` but a different type: `&arr + 1` skips the whole array.',
      'Addresses are not deterministic between runs (ASLR), so examples print comparisons or values, not raw addresses. Print an address with `%p` and a `(void *)` cast.',
    ],
    examples: [
      {
        title: 'Let a function change your variables',
        code: String.raw`#include <stdio.h>

static void swap(int *a, int *b) {
    int t = *a;
    *a = *b;
    *b = t;
}

int main(void) {
    int x = 1, y = 2;
    int *p = &x;
    swap(&x, &y);
    printf("x=%d y=%d\n", x, y);
    printf("%d %d\n", p == &x, *p);
    return 0;
}
`,
        output: 'x=2 y=1\n1 2\n',
      },
      {
        title: 'Address of an array versus its first element',
        code: String.raw`#include <stdio.h>

int main(void) {
    int arr[4] = {0};
    int *first = &arr[0];
    int (*whole)[4] = &arr;
    printf("%d\n", (void *)first == (void *)whole);
    printf("%td\n", (char *)(whole + 1) - (char *)whole);
    printf("%td\n", (char *)(first + 1) - (char *)first);
    return 0;
}
`,
        output: '1\n16\n4\n',
      },
      {
        title: 'Take an address and use it',
        code: String.raw`#include <stdio.h>

int main(void) {
    int x = 5;
    int *p = &x;
    *p = 9;
    printf("x = %d\n", x);
    printf("p points to x: %d\n", p == &x);
    printf("&*p == p: %d\n", &*p == p);
    return 0;
}
`,
        output: 'x = 9\np points to x: 1\n&*p == p: 1\n',
        note: 'Addresses themselves change between runs, so the example compares them instead of printing them.',
      },
    ],
    behavior: [
      'Result type is pointer-to-operand-type; result is not an lvalue.',
      'Operand: lvalue that is not a bit field and not declared `register`, or a function designator.',
      '`&*p` and `&p[i]` do not access memory; `&*NULL` is not a dereference.',
      'Returning `&local` from a function gives a dangling pointer; gcc warns (`-Wreturn-local-addr`).',
      'Unary precedence; binary `&` is the unrelated bitwise AND.',
    ],
    mistakes: [
      'Forgetting `&` in `scanf("%d", n)`. scanf then writes to a garbage address; pass `&n` (gcc `-Wformat` warns).',
      'Returning the address of a local variable. Return the value, use `static`, or allocate with `malloc`.',
      'Writing `&` before an array name for `scanf("%s", &buf)`. It has the wrong type; pass `buf`.',
    ],
    related: ['op-dereference', 'op-arrow', 'op-subscript', 'op-bitwise-and', 'op-call'],
    lessons: ['m5-addrof', 'm5-ptrdecl', 'm5-passptr', 'm5-arrays'],
    aliases: ['address of', 'address-of', 'ampersand', 'reference', 'get address', 'pointer to'],
  },
  {
    id: 'op-dereference',
    name: '*p',
    cat: 'operator',
    group: 'Memory and pointers',
    syntax: '*pointer',
    summary: 'Accesses the object a pointer points to, for reading or writing.',
    explain: [
      'Unary `*p` is the object at the address in `p`. If `p` has type `T *`, `*p` is an lvalue of type `T`: you can read it (`v = *p`) or write it (`*p = 5`). It is the inverse of `&`: `*&x` is `x`.',
      'Dereferencing a null pointer, an uninitialized pointer, a freed pointer, or a pointer past the end of an array is **undefined behavior**. On Linux a null dereference usually ends in SIGSEGV, but the compiler may also delete code that follows it.',
      '`void *` cannot be dereferenced; convert it to a typed pointer first. Postfix operators bind tighter: `*p++` is `*(p++)` and `*p[i]` is `*(p[i])`. Use `(*p)++` and `(*p)[i]` when you mean the pointed-to object.',
      'In a declaration `*` means "pointer to": `int *p` declares `p` with type `int *`. That is not a dereference.',
    ],
    examples: [
      {
        title: 'Read and write through a pointer',
        code: String.raw`#include <stdio.h>

int main(void) {
    int x = 10;
    int *p = &x;
    *p = 20;
    (*p)++;
    printf("%d %d\n", x, *p);
    int **pp = &p;
    **pp = 99;
    printf("%d\n", x);
    return 0;
}
`,
        output: '21 21\n99\n',
      },
      {
        title: 'Iterate an array with a pointer',
        code: String.raw`#include <stdio.h>

int main(void) {
    int a[] = {3, 1, 4, 1, 5};
    int sum = 0;
    for (const int *p = a; p < a + 5; p++)
        sum += *p;
    printf("sum=%d\n", sum);
    return 0;
}
`,
        output: 'sum=14\n',
      },
      {
        title: 'Double pointer: update the caller\'s pointer',
        code: String.raw`#include <stdio.h>

struct node { int val; struct node *next; };

static void push(struct node **head, struct node *n) {
    n->next = *head;
    *head = n;
}

int main(void) {
    struct node a = {1, NULL}, b = {2, NULL}, c = {3, NULL};
    struct node *head = NULL;
    push(&head, &a);
    push(&head, &b);
    push(&head, &c);
    for (struct node *p = head; p; p = p->next)
        printf("%d ", (*p).val);
    printf("\n");
    return 0;
}
`,
        output: '3 2 1 \n',
        note: '`*head` is the caller\'s `head` variable itself, so assigning to it changes which node the list starts at.',
      },
    ],
    behavior: [
      'Operand must be a pointer; result is an lvalue of the pointed-to type (a function designator for a function pointer).',
      'Invalid pointer (null, dangling, misaligned, out of bounds): undefined behavior.',
      'Reading an object through a pointer to an incompatible type breaks strict aliasing (undefined); `char *` may alias anything.',
      'Unary precedence: lower than postfix `++`, `[]`, `->` and `()`.',
    ],
    mistakes: [
      'Dereferencing before checking for NULL, e.g. the result of `malloc`. Check `if (p == NULL)` first.',
      'Writing `*p++` to increment the value. That advances the pointer; write `(*p)++`.',
      'Dereferencing an uninitialized pointer: `int *p; *p = 1;`. Point it at an object or allocated memory first.',
    ],
    related: ['op-address-of', 'op-arrow', 'op-subscript', 'op-increment', 'op-multiply'],
    lessons: ['m5-addrof', 'm5-ptrdecl', 'm5-voidnull', 'm5-heapbugs', 'm10-coredump'],
    aliases: ['dereference', 'deref', 'indirection', 'star', 'pointer access', 'value at'],
  },
  {
    id: 'op-subscript',
    name: '[]',
    cat: 'operator',
    group: 'Memory and pointers',
    syntax: 'array[index]',
    summary: 'Accesses an element of an array or pointer: a[i] is defined as *(a + i).',
    explain: [
      '`a[i]` is **defined** as `*((a) + (i))`. The array name decays to a pointer to its first element, `i` elements are added, and the result is dereferenced. The result is an lvalue, so it can be read or assigned.',
      'Indexes start at **0**: an array of `n` elements has valid indexes `0` to `n - 1`. C does **no bounds checking**. Reading or writing `a[n]` or `a[-1]` is undefined behavior: it may read a neighbour variable, corrupt the stack, or crash.',
      'Because addition commutes, `i[a]` means the same as `a[i]`. Never write it, but it shows that `[]` is pointer arithmetic. A 2D array `m[r][c]` is an array of arrays: `m[r]` is a row, and `[c]` indexes into it.',
    ],
    examples: [
      {
        title: 'Index, pointer form, 2D',
        code: String.raw`#include <stdio.h>

int main(void) {
    int a[] = {10, 20, 30, 40};
    int *p = a + 1;
    int m[2][3] = {{1, 2, 3}, {4, 5, 6}};
    a[0] = 11;
    printf("%d %d\n", a[0], *(a + 2));
    printf("%d %d\n", p[0], p[2]);
    printf("%d\n", m[1][2]);
    return 0;
}
`,
        output: '11 30\n20 40\n6\n',
        note: '`p[0]` is `a[1]`: the index counts from wherever the pointer points.',
      },
      {
        title: 'Count characters with a computed index',
        code: String.raw`#include <stdio.h>

int main(void) {
    const char *s = "deadbeef";
    int count[16] = {0};
    for (const char *p = s; *p; p++)
        count[*p - 'a' + 10]++;
    for (int i = 10; i < 16; i++)
        if (count[i])
            printf("%c: %d\n", 'a' + i - 10, count[i]);
    return 0;
}
`,
        output: 'a: 1\nb: 1\nd: 2\ne: 3\nf: 1\n',
        note: 'The index is computed from the data, so it must be validated in real code: a character outside `a`..`f` here would write outside `count`.',
      },
      {
        title: 'a[i] is *(a + i), so negative and reversed indexes work',
        code: String.raw`#include <stdio.h>

int main(void) {
    int a[] = {10, 20, 30, 40};
    int *mid = &a[2];
    printf("%d %d\n", a[3], 3[a]);
    printf("%d %d\n", mid[-1], mid[1]);
    printf("%d\n", *(a + 3) == a[3]);
    return 0;
}
`,
        output: '40 40\n20 40\n1\n',
        note: '`3[a]` is legal because addition commutes, but never write it. `mid[-1]` is fine because it stays inside `a`.',
      },
    ],
    behavior: [
      'One operand must be a pointer to a complete object type, the other an integer; result is an lvalue of the element type.',
      'Out-of-range index (other than forming one-past-the-end with `&a[n]`): undefined behavior.',
      'Postfix precedence (highest), left-to-right: `a[i][j]` is `(a[i])[j]`.',
      'gcc may warn about constant out-of-bounds indexes with `-Warray-bounds` (needs optimization); use `-fsanitize=address` to catch them at run time.',
    ],
    mistakes: [
      'Looping `for (i = 0; i <= n; i++)` over an `n`-element array. Use `i < n`.',
      'Using a negative or unchecked index from input. Validate `0 <= i && i < n` first.',
      'Writing `m[r, c]` for a 2D element. That is the comma operator; write `m[r][c]`.',
    ],
    related: ['op-dereference', 'op-add', 'op-address-of', 'op-sizeof', 'op-comma'],
    lessons: ['m3-arrays', 'm5-arrays', 'm5-ptrarith', 'm5-overflow'],
    aliases: ['subscript', 'index', 'array index', 'brackets', 'square brackets', 'element access'],
  },
  {
    id: 'op-member',
    name: '.',
    cat: 'operator',
    group: 'Memory and pointers',
    syntax: 'structure.member',
    summary: 'Accesses a member of a struct or union object.',
    explain: [
      '`s.m` names member `m` of the struct or union `s`. If `s` is an lvalue (a variable, `*p`, `a[i]`), `s.m` is an lvalue too, so you can assign to it.',
      'The left side must be a struct or union, **not a pointer** to one. With a pointer use `p->m`, which is `(*p).m`. The parentheses matter: `*p.m` means `*(p.m)` because `.` binds tighter than `*`.',
      'Members are stored in declaration order, possibly with padding between them for alignment. `.` is resolved at compile time to a fixed offset from the start of the object.',
    ],
    examples: [
      {
        title: 'Read and write members',
        code: String.raw`#include <stdio.h>

struct point { int x, y; };
struct rect { struct point tl, br; };

int main(void) {
    struct rect r = {{0, 0}, {4, 3}};
    r.br.x = 10;
    struct point *p = &r.tl;
    (*p).y = 1;
    printf("%d %d %d %d\n", r.tl.x, r.tl.y, r.br.x, r.br.y);
    printf("area=%d\n", (r.br.x - r.tl.x) * (r.br.y - r.tl.y));
    return 0;
}
`,
        output: '0 1 10 3\narea=20\n',
      },
      {
        title: 'Search an array of structs',
        code: String.raw`#include <stdio.h>
#include <string.h>

struct route { const char *prefix; int metric; };

int main(void) {
    struct route table[] = {
        {"10.0.0.0/8", 20}, {"10.1.0.0/16", 5}, {"0.0.0.0/0", 100},
    };
    int best = 0;
    for (int i = 1; i < 3; i++)
        if (table[i].metric < table[best].metric)
            best = i;
    printf("best: %s metric %d\n", table[best].prefix, table[best].metric);
    printf("prefix length chars: %zu\n", strlen(table[best].prefix));
    return 0;
}
`,
        output: 'best: 10.1.0.0/16 metric 5\nprefix length chars: 11\n',
      },
      {
        title: 'Anonymous union members and a function result',
        code: String.raw`#include <stdio.h>

struct value {
    int is_float;
    union { int i; float f; };
};

static struct value make_float(float f) {
    struct value v = {.is_float = 1, .f = f};
    return v;
}

int main(void) {
    struct value v = {.is_float = 0, .i = 42};
    printf("%d %d\n", v.is_float, v.i);
    printf("%.2f\n", make_float(2.5f).f);
    return 0;
}
`,
        output: '0 42\n2.50\n',
        note: 'C11 anonymous unions let you write `v.i` instead of `v.u.i`. `.` also applies directly to a struct returned by a function.',
      },
    ],
    behavior: [
      'Left operand: struct or union type; right operand: a member name of that type.',
      'Result is an lvalue if the left operand is; it has the member\'s type (with the struct\'s qualifiers added).',
      'Postfix precedence, left-to-right: `a.b.c` is `(a.b).c`.',
      'Reading a union member other than the last one written reinterprets the bytes (allowed in C, unlike C++).',
    ],
    mistakes: [
      'Using `.` on a pointer (`p.x`). gcc reports "is a pointer; did you mean to use \'->\'?"; write `p->x`.',
      'Writing `*p.x` for the member of a pointed-to struct. Write `p->x` or `(*p).x`.',
    ],
    related: ['op-arrow', 'op-dereference', 'op-address-of', 'op-compound-literal'],
    lessons: ['m3-struct', 'm3-union', 'm5-strstruct'],
    aliases: ['dot', 'member access', 'struct member', 'field', 'period'],
  },
  {
    id: 'op-arrow',
    name: '->',
    cat: 'operator',
    group: 'Memory and pointers',
    syntax: 'pointer->member',
    summary: 'Accesses a member of the struct or union a pointer points to; p->m is (*p).m.',
    explain: [
      '`p->m` dereferences the pointer `p` and selects member `m`. It is exactly `(*p).m`, but easier to read and chain: `node->next->value`.',
      'It is the everyday operator for structs passed by pointer to functions and for linked data structures. The pointer must be valid: `p->m` with a NULL `p` is a null dereference (undefined, usually SIGSEGV).',
    ],
    examples: [
      {
        title: 'Walk a linked list',
        code: String.raw`#include <stddef.h>
#include <stdio.h>

struct node { int value; struct node *next; };

int main(void) {
    struct node c = {3, NULL}, b = {2, &c}, a = {1, &b};
    for (struct node *p = &a; p != NULL; p = p->next)
        printf("%d ", p->value);
    printf("\n%d\n", a.next->next->value);
    return 0;
}
`,
        output: '1 2 3 \n3\n',
      },
      {
        title: 'Modify a struct through a function',
        code: String.raw`#include <stdio.h>

struct account { int id; long balance; };

static void deposit(struct account *acc, long amount) {
    acc->balance += amount;
}

int main(void) {
    struct account a = {7, 100};
    deposit(&a, 50);
    printf("id %d: %ld\n", a.id, a.balance);
    return 0;
}
`,
        output: 'id 7: 150\n',
      },
      {
        title: 'Access a struct through a pointer',
        code: String.raw`#include <stdio.h>

struct point { int x, y; };

int main(void) {
    struct point pt = {1, 2};
    struct point *pp = &pt;
    pp->x = 3;
    printf("%d %d\n", pp->x, pp->y);
    (*pp).y = 4;
    printf("%d %d\n", pt.x, pt.y);
    return 0;
}
`,
        output: '3 2\n3 4\n',
        note: '`pp->x` is shorthand for `(*pp).x`; both write into `pt` itself.',
      },
    ],
    behavior: [
      'Left operand: pointer to struct or union; result is an lvalue of the member type.',
      'Postfix precedence, left-to-right; `&p->m` is `&(p->m)` and `*p->m` is `*(p->m)`.',
      'Compiles to a load or store at `p + offsetof(type, m)`.',
      'Invalid `p` (NULL, freed, uninitialized): undefined behavior.',
    ],
    mistakes: [
      'Using `->` on a struct object (`s->x`). Use `s.x`; `->` is only for pointers.',
      'Following `p->next` after `free(p)`. Save `next` before freeing the node.',
    ],
    related: ['op-member', 'op-dereference', 'op-address-of', 'op-call'],
    lessons: ['m5-strstruct', 'm3-struct', 'm7-slist', 'm5-passptr'],
    aliases: ['arrow', 'pointer member', 'member access through pointer', 'dash greater', 'structure pointer'],
  },

  // ───────────────────────────── Other ─────────────────────────────
  {
    id: 'op-sizeof',
    name: 'sizeof',
    cat: 'operator',
    group: 'Other',
    syntax: 'sizeof expr\nsizeof(type)',
    summary: 'Gives the size in bytes of a type or of an expression\'s type, as a size_t.',
    explain: [
      '`sizeof` is an operator, not a function. With a type it needs parentheses (`sizeof(int)`); with an expression it does not (`sizeof x`). The result is a `size_t` constant: print it with **`%zu`**.',
      'The operand expression is **not evaluated** (except for variable-length arrays): `sizeof(i++)` does not change `i`, and `sizeof *p` is fine even if `p` is NULL. Only its type matters.',
      'An array normally decays to a pointer, but **not** as the operand of `sizeof` (or `&`). So `sizeof arr` is the whole array, and `sizeof arr / sizeof arr[0]` is the element count. Once passed to a function, the parameter is a pointer, and `sizeof` gives 8 on x86-64.',
      'On x86-64 Linux: `char` 1, `short` 2, `int` 4, `long` 8, `long long` 8, pointers 8, `float` 4, `double` 8. Struct sizes include padding.',
    ],
    examples: [
      {
        title: 'Types, arrays and element counts',
        code: String.raw`#include <stdio.h>

struct s { char c; int i; };

int main(void) {
    int arr[10];
    int *p = arr;
    printf("%zu %zu %zu\n", sizeof(char), sizeof(int), sizeof(long));
    printf("%zu %zu\n", sizeof arr, sizeof arr / sizeof arr[0]);
    printf("%zu %zu\n", sizeof p, sizeof *p);
    printf("%zu\n", sizeof(struct s));
    return 0;
}
`,
        output: '1 4 8\n40 10\n8 4\n8\n',
        note: '`struct s` is 8, not 5: 3 bytes of padding align `i` to 4.',
      },
      {
        title: 'The operand is not evaluated',
        code: String.raw`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int i = 1;
    size_t n = sizeof(i++);
    printf("%zu %d\n", n, i);
    double *d = malloc(4 * sizeof *d);
    if (d == NULL)
        return 1;
    printf("%zu\n", 4 * sizeof *d);
    free(d);
    return 0;
}
`,
        output: '4 1\n32\n',
        note: '`sizeof *d` takes the size of what `d` points to, so the line stays right if the type of `d` changes.',
      },
      {
        title: 'Size allocations and buffers with sizeof',
        code: String.raw`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char line[32];
    if (!fgets(line, sizeof line, stdin))
        return 1;
    line[strcspn(line, "\n")] = '\0';
    size_t n = 4;
    long *v = malloc(n * sizeof *v);
    if (!v)
        return 1;
    printf("line \"%s\" fits in %zu bytes\n", line, sizeof line);
    printf("allocated %zu bytes for %zu longs\n", n * sizeof *v, n);
    free(v);
    return 0;
}
`,
        output: 'line "vlan 100" fits in 32 bytes\nallocated 32 bytes for 4 longs\n',
        stdin: 'vlan 100\n',
        note: '`sizeof line` works because `line` is an array here; passed to a function it would be a pointer, and `sizeof` would give 8.',
      },
    ],
    behavior: [
      'Result type `size_t` (unsigned long on x86-64), a compile-time constant except for VLAs.',
      'Operand is not evaluated unless it is a variable-length array type.',
      'Not applicable to function types, incomplete types (`void`, undeclared struct) or bit fields.',
      '`sizeof(char)` is 1 by definition; sizes are in units of `char` (bytes).',
      'Unary precedence: `sizeof a + b` is `(sizeof a) + b`.',
    ],
    mistakes: [
      'Using `sizeof` on an array parameter or a pointer to get the element count. Pass the length as a separate argument.',
      'Printing with `%d`. Use `%zu`.',
      'Using `sizeof` on a string pointer for its length. Use `strlen`; `sizeof` gives the pointer size.',
      'Allocating with `malloc(sizeof(p))` instead of `malloc(sizeof *p)`. The first allocates the size of a pointer.',
    ],
    related: ['op-alignof', 'op-subscript', 'op-cast', 'op-dereference'],
    lessons: ['m3-vars', 'm5-arrays', 'm5-align', 'm6-stdint', 'm5-malloc'],
    aliases: ['sizeof', 'size of', 'size_t', '%zu', 'bytes', 'array length', 'element count'],
  },
  {
    id: 'op-alignof',
    name: '_Alignof',
    cat: 'operator',
    group: 'Other',
    syntax: '_Alignof(type)\nalignof(type)   /* with <stdalign.h>, or a keyword in C23 */',
    summary: 'Gives the alignment requirement of a type in bytes, as a size_t.',
    explain: [
      '`_Alignof(T)` (C11) is the number of bytes an object of type `T` must be aligned to: its address must be a multiple of that value. `<stdalign.h>` provides the nicer spelling `alignof`; C23 makes `alignof` a keyword.',
      'On x86-64 Linux, scalar types are aligned to their size: `char` 1, `short` 2, `int` 4, `long`, `double` and pointers 8. A struct takes the largest alignment of its members, and the compiler inserts padding to meet it.',
      'Use it when writing allocators or placing objects inside raw buffers. Pair it with `_Alignas` to request stricter alignment.',
    ],
    examples: [
      {
        title: 'Alignment of common types',
        code: String.raw`#include <stdalign.h>
#include <stdio.h>

struct mixed { char c; double d; };

int main(void) {
    printf("%zu %zu %zu\n", alignof(char), alignof(int), alignof(double));
    printf("%zu %zu\n", alignof(struct mixed), sizeof(struct mixed));
    printf("%zu\n", _Alignof(long double));
    return 0;
}
`,
        output: '1 4 8\n8 16\n16\n',
        note: '`c` is followed by 7 padding bytes so that `d` starts at offset 8.',
      },
      {
        title: 'Round an offset up to an alignment',
        code: String.raw`#include <stdalign.h>
#include <stdio.h>

static size_t align_up(size_t off, size_t a) {
    return (off + a - 1) & ~(a - 1);
}

int main(void) {
    size_t off = 0;
    off += 5;
    off = align_up(off, alignof(double));
    printf("double at offset %zu\n", off);
    off += sizeof(double) + 1;
    off = align_up(off, alignof(int));
    printf("int at offset %zu\n", off);
    return 0;
}
`,
        output: 'double at offset 8\nint at offset 20\n',
        note: 'This is how an arena allocator or a packet builder places mixed values: 5 rounds up to 8, 17 rounds up to 20. The trick needs a power-of-two alignment, which every alignment is.',
      },
      {
        title: 'Raise alignment with alignas',
        code: String.raw`#include <stdalign.h>
#include <stdio.h>

struct counter { alignas(64) long hits; };
struct pair { struct counter a, b; };

int main(void) {
    printf("%zu %zu\n", alignof(struct counter), sizeof(struct counter));
    printf("%zu\n", sizeof(struct pair));
    return 0;
}
`,
        output: '64 64\n128\n',
        note: 'Putting each counter on its own 64-byte cache line (gcc on x86-64 Linux) stops two threads updating `a` and `b` from slowing each other down. The struct is padded to a multiple of its alignment.',
      },
    ],
    behavior: [
      'Result type `size_t`, a compile-time constant and always a power of two.',
      'Standard C17 accepts only a type name; `_Alignof(expr)` is a GNU extension (warns with `-pedantic`).',
      'For an array type, gives the alignment of the element type.',
      'x86-64 System V: `long double` and `max_align_t` are 16-byte aligned.',
    ],
    mistakes: [
      'Assuming alignment equals size for structs. A struct of a `char` and a `double` has alignment 8 and size 16; ask the compiler.',
      'Casting a `char` buffer to `int *` at an arbitrary offset. Misaligned access is undefined; use `memcpy` or align with `alignof`.',
    ],
    related: ['op-sizeof', 'op-cast', 'op-address-of'],
    lessons: ['m5-align', 'm3-struct', 'm6-allocator'],
    aliases: ['alignof', '_Alignof', 'alignment', 'align', 'padding', 'stdalign'],
  },
  {
    id: 'op-ternary',
    name: '?:',
    cat: 'operator',
    group: 'Other',
    syntax: 'condition ? value_if_true : value_if_false',
    summary: 'Conditional operator: evaluates to one of two values depending on a condition.',
    explain: [
      '`c ? a : b` evaluates `c` first. If it is nonzero, the result is `a`; otherwise it is `b`. **Only one** of `a` and `b` is evaluated, and there is a sequence point after `c`.',
      'Unlike `if`, it is an expression, so it fits inside other expressions: `printf("%d item%s\\n", n, n == 1 ? "" : "s")`. It is also the usual way to write `max`, `min` and clamping in one line.',
      'The result type follows the usual arithmetic conversions on `a` and `b`: `flag ? 1 : 2.5` has type `double` even when it picks `1`. With pointers, both sides should have compatible types (or one is NULL).',
      'It groups **right to left**, so chains read like `else if`: `x < lo ? lo : x > hi ? hi : x`.',
    ],
    examples: [
      {
        title: 'Clamp, max and plurals',
        code: String.raw`#include <stdio.h>

static int clamp(int v, int lo, int hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

int main(void) {
    int a = 4, b = 9;
    printf("max=%d\n", a > b ? a : b);
    printf("%d %d %d\n", clamp(-5, 0, 100), clamp(50, 0, 100), clamp(300, 0, 100));
    for (int n = 1; n <= 2; n++)
        printf("%d file%s\n", n, n == 1 ? "" : "s");
    return 0;
}
`,
        output: 'max=9\n0 50 100\n1 file\n2 files\n',
      },
      {
        title: 'The result type is shared',
        code: String.raw`#include <stdio.h>

int main(void) {
    int flag = 1;
    printf("%zu\n", sizeof(flag ? 1 : 2.5));
    printf("%.1f\n", flag ? 1 : 2.5);
    return 0;
}
`,
        output: '8\n1.0\n',
        note: 'The int 1 is converted to `double` because the other branch is a `double`.',
      },
      {
        title: 'Fallback for a missing string',
        code: String.raw`#include <stdio.h>

static void show(const char *ifname, const char *desc) {
    printf("%-6s %s\n", ifname, desc ? desc : "(no description)");
}

int main(void) {
    show("eth0", "uplink to core");
    show("eth1", NULL);
    return 0;
}
`,
        output: 'eth0   uplink to core\neth1   (no description)\n',
        note: 'Passing NULL to `%s` is undefined; the conditional picks a real string first.',
      },
    ],
    behavior: [
      'First operand: scalar. Exactly one of the second and third operands is evaluated.',
      'Arithmetic branches: usual arithmetic conversions give the result type. Pointer branches: composite pointer type; `void *` with another pointer gives `void *`.',
      'Result is not an lvalue in C (`(c ? a : b) = 1` does not compile).',
      'Precedence just above assignment; right-to-left associative.',
      'gcc often compiles it to a branchless `cmov` instruction at `-O1` and above.',
    ],
    mistakes: [
      'Mixing signed and unsigned branches: `c ? -1 : 0u` is `unsigned` and gives 4294967295. Make both branches the same type.',
      'Nesting many `?:` without line breaks. Use `if`/`else` once it no longer fits on a line.',
      'Writing a `MAX(a, b)` macro as `a > b ? a : b` without parentheses. Write `((a) > (b) ? (a) : (b))`, and do not pass arguments with side effects.',
    ],
    related: ['op-logical-and', 'op-relational', 'op-comma', 'op-precedence'],
    lessons: ['m3-if', 'm3-precedence', 'm3-logic'],
    aliases: ['ternary', 'conditional operator', 'question mark', 'inline if', 'max', 'min', 'clamp'],
  },
  {
    id: 'op-comma',
    name: ',',
    cat: 'operator',
    group: 'Other',
    syntax: 'expr1, expr2',
    summary: 'Evaluates the left operand, discards it, then evaluates and yields the right operand.',
    explain: [
      '`a, b` evaluates `a` completely (there is a **sequence point**), throws its value away, then evaluates `b`. The whole expression has the value and type of `b`.',
      'Its main legitimate use is in `for` loops that update two variables: `for (i = 0, j = n - 1; i < j; i++, j--)`.',
      'Not every comma is this operator. The commas in function arguments `f(a, b)`, declarations `int a, b;` and initializers `{1, 2}` are separators, with no sequence point and no "last value" rule. Because the comma operator has the lowest precedence, `x = 1, 2;` assigns 1; use parentheses, `x = (a, b)`, to get the right value.',
    ],
    examples: [
      {
        title: 'Two indexes in one loop',
        code: String.raw`#include <stdio.h>

int main(void) {
    int a[] = {1, 2, 3, 4, 5};
    for (int i = 0, j = 4; i < j; i++, j--) {
        int t = a[i];
        a[i] = a[j];
        a[j] = t;
    }
    for (int i = 0; i < 5; i++)
        printf("%d ", a[i]);
    printf("\n");
    int n = 0;
    int x = (n++, n + 10);
    printf("%d %d\n", n, x);
    return 0;
}
`,
        output: '5 4 3 2 1 \n1 11\n',
        note: '`n++` finishes before `n + 10` is read, so `x` is 11.',
      },
      {
        title: 'Prompt and read in one loop condition',
        code: String.raw`#include <stdio.h>

int main(void) {
    int v, sum = 0;
    while (printf("value? "), scanf("%d", &v) == 1)
        sum += v;
    printf("\nsum = %d\n", sum);
    return 0;
}
`,
        output: 'value? value? value? value? \nsum = 60\n',
        stdin: '10 20 30\n',
        note: 'The prompt is printed before every read, including the last one that hits end of input; only the right operand decides whether the loop continues.',
      },
      {
        title: 'Commas that are not the comma operator',
        code: String.raw`#include <stdio.h>

static int pair(int a, int b) {
    return a * 10 + b;
}

int main(void) {
    int x = 1, y = 2;
    printf("%d\n", pair(x, y));
    printf("%d\n", pair((x++, x), y));
    return 0;
}
`,
        output: '12\n22\n',
        note: 'Commas in declarations and argument lists are separators. Extra parentheses make `(x++, x)` a single argument whose value is 2.',
      },
    ],
    behavior: [
      'Left operand is evaluated as a void expression; sequence point; then the right operand.',
      'Result has the type and value of the right operand; it is not an lvalue in C.',
      'Lowest precedence of all operators; left-to-right.',
      'gcc warns (`-Wunused-value`) when the left operand has no side effect.',
    ],
    mistakes: [
      'Writing `a[i, j]` for a 2D element. It means `a[j]`; write `a[i][j]`.',
      'Writing `x = 1, 2;` expecting 2. Assignment binds tighter; write `x = 2;`.',
      'Assuming the commas between function arguments order their evaluation. They do not; argument evaluation order is unspecified.',
    ],
    related: ['op-assign', 'op-call', 'op-ternary', 'op-precedence'],
    lessons: ['m3-for', 'm3-precedence', 'm3-ub'],
    aliases: ['comma', 'comma operator', 'sequence', 'sequence point'],
  },
  {
    id: 'op-call',
    name: '()',
    cat: 'operator',
    group: 'Other',
    syntax: 'function(arg1, arg2, ...)\nfunction_pointer(args)',
    summary: 'Calls a function, passing copies of the arguments, and yields its return value.',
    explain: [
      '`f(a, b)` evaluates `f` and each argument, converts each argument to the parameter type (as if by assignment), copies them into the parameters, and runs the function. The call expression has the function\'s return type and value.',
      'C passes **by value**: the function gets copies. To let a function change a caller\'s variable, pass its address. Arrays are the exception in appearance only: an array argument decays to a pointer to its first element.',
      'The **order** in which arguments are evaluated is **unspecified**, and there is a sequence point only after all of them and the function designator are evaluated, just before the call. So `f(i++, i)` is undefined.',
      'A function name decays to a function pointer, and `()` works on function pointers directly: `fp(3)` and `(*fp)(3)` are the same call.',
    ],
    examples: [
      {
        title: 'Direct call and call through a pointer',
        code: String.raw`#include <stdio.h>

static int square(int x) { return x * x; }
static int twice(int x) { return 2 * x; }

int main(void) {
    int (*ops[2])(int) = {square, twice};
    printf("%d\n", square(7));
    for (int i = 0; i < 2; i++)
        printf("%d\n", ops[i](5));
    int (*fp)(int) = twice;
    printf("%d\n", (*fp)(21));
    return 0;
}
`,
        output: '49\n25\n10\n42\n',
      },
      {
        title: 'Arguments are copies',
        code: String.raw`#include <stdio.h>

static void bump(int v, int *p) {
    v++;
    (*p)++;
}

int main(void) {
    int a = 1, b = 1;
    bump(a, &b);
    printf("a=%d b=%d\n", a, b);
    return 0;
}
`,
        output: 'a=1 b=2\n',
      },
      {
        title: 'Recursive calls get their own locals',
        code: String.raw`#include <stdio.h>

static unsigned long fact(unsigned n, int depth) {
    printf("%*scall fact(%u)\n", depth * 2, "", n);
    unsigned long r = n <= 1 ? 1 : n * fact(n - 1, depth + 1);
    printf("%*sreturn %lu\n", depth * 2, "", r);
    return r;
}

int main(void) {
    fact(3, 0);
    return 0;
}
`,
        output: 'call fact(3)\n  call fact(2)\n    call fact(1)\n    return 1\n  return 2\nreturn 6\n',
        note: 'Each call has its own `n` and `r` on the stack, so the inner calls do not disturb the outer ones.',
      },
    ],
    behavior: [
      'Postfix precedence (highest), left-to-right: `f(x)(y)` calls the function returned by `f(x)`.',
      'Arguments are converted to parameter types when a prototype is visible; for variadic arguments, `float` becomes `double` and small integers become `int`.',
      'Argument evaluation order is unspecified; gcc on x86-64 often evaluates right to left, but do not depend on it.',
      'x86-64 System V: the first six integer/pointer arguments go in `rdi rsi rdx rcx r8 r9`, the first eight floating ones in `xmm0`-`xmm7`; the result comes back in `rax` or `xmm0`.',
      'Calling through a pointer of an incompatible function type is undefined.',
    ],
    mistakes: [
      'Calling a function before declaring it. C17 compilers reject or warn about implicit declarations; declare a prototype first or include the header.',
      'Writing `f` instead of `f()` in a condition (`if (ready)` where `ready` is a function). It tests the function\'s address, which is always true; gcc warns with `-Waddress`.',
      'Depending on argument order: `printf("%d %d", next(), next())`. Call into variables first, then pass them.',
    ],
    related: ['op-comma', 'op-address-of', 'op-dereference', 'op-arrow', 'op-cast'],
    lessons: ['m3-functions', 'm5-funcptr', 'm7-funcptr', 'm4-abi', 'm3-callstack'],
    aliases: ['function call', 'call', 'parentheses', 'invoke', 'function pointer call'],
  },
  {
    id: 'op-cast',
    name: '(type)',
    cat: 'operator',
    group: 'Other',
    syntax: '(type) expression',
    summary: 'Converts a value to the named type explicitly.',
    explain: [
      'A cast `(T)e` converts the value of `e` to type `T`. Common uses: forcing floating-point division with `(double)a / b`, widening before arithmetic with `(long long)a * b`, and converting `void *` or between pointer types.',
      'Conversion rules: floating to integer **truncates toward zero** (`(int)3.99` is 3, `(int)-3.99` is -3) and is undefined if the value does not fit. Integer to a narrower **unsigned** type keeps the low bits (`(unsigned char)300` is 44). Integer to a narrower **signed** type that cannot hold the value is implementation-defined; gcc keeps the low bits (`(signed char)200` is -56).',
      'A cast binds tighter than any binary operator: `(double)a / b` converts `a` and then divides. `(double)(a / b)` divides as integers first.',
      'A cast silences the compiler but does not make a conversion safe. Casting a pointer to a different object type and dereferencing it can break alignment and strict aliasing rules.',
    ],
    examples: [
      {
        title: 'Numeric casts',
        code: String.raw`#include <stdio.h>

int main(void) {
    int a = 7, b = 2;
    printf("%.1f %.1f\n", (double)a / b, (double)(a / b));
    printf("%d %d\n", (int)3.99, (int)-3.99);
    printf("%d\n", (unsigned char)300);
    printf("%d\n", (signed char)200);
    printf("%u\n", (unsigned)-1);
    return 0;
}
`,
        output: '3.5 3.0\n3 -3\n44\n-56\n4294967295\n',
      },
      {
        title: 'Look at the bytes of an object',
        code: String.raw`#include <stdint.h>
#include <stdio.h>

int main(void) {
    uint32_t v = 0x11223344;
    const unsigned char *bytes = (const unsigned char *)&v;
    for (int i = 0; i < 4; i++)
        printf("%02X ", bytes[i]);
    printf("\n");
    return 0;
}
`,
        output: '44 33 22 11 \n',
        note: 'Little-endian x86-64 stores the low byte first. Reading through `unsigned char *` is always allowed.',
      },
      {
        title: 'Cast to unsigned char before <ctype.h>',
        code: String.raw`#include <ctype.h>
#include <stdio.h>

int main(void) {
    char name[] = "eth0/up";
    for (char *p = name; *p; p++)
        *p = (char)toupper((unsigned char)*p);
    printf("%s\n", name);
    char hi = (char)0xE9;
    printf("%d %d\n", hi, (unsigned char)hi);
    return 0;
}
`,
        output: 'ETH0/UP\n-23 233\n',
        note: 'Plain `char` is signed on gcc x86-64, so byte 0xE9 is -23; passing that to `toupper` is undefined. The cast gives 233, a valid argument.',
      },
    ],
    behavior: [
      'Unary precedence, right-to-left: `(int)x * y` is `((int)x) * y`.',
      'The result is not an lvalue: `(int)x = 5` does not compile.',
      'Floating to integer out of range is undefined; integer to unsigned is modulo 2^N; integer to signed out of range is implementation-defined (gcc: modulo 2^N).',
      'Pointer to integer and back is implementation-defined; use `uintptr_t` (64-bit on x86-64).',
      'Casting away `const` and then writing to a really-const object is undefined.',
    ],
    mistakes: [
      'Writing `(double)(sum / n)` to get a fractional average. Cast an operand: `(double)sum / n`.',
      'Casting the result of `malloc` to hide a missing `#include <stdlib.h>`. In C the cast is unnecessary; include the header.',
      'Casting `float *` to `int *` to read float bits. It breaks strict aliasing; use `memcpy` into an `uint32_t`.',
    ],
    related: ['op-divide', 'op-assign', 'op-compound-literal', 'op-sizeof', 'op-dereference'],
    lessons: ['m3-conversions', 'm5-objrep', 'm1-endian', 'm3-overflow'],
    aliases: ['cast', 'type cast', 'typecast', 'conversion', 'explicit conversion', 'convert'],
  },
  {
    id: 'op-compound-literal',
    name: '(type){...}',
    cat: 'operator',
    group: 'Other',
    syntax: '(type){ initializer-list }',
    summary: 'Creates an unnamed object of the given type from an initializer list.',
    explain: [
      'A compound literal (C99) looks like a cast followed by a brace initializer: `(struct point){1, 2}`. It creates a real, unnamed object, initialized like a variable declaration would be. Members not mentioned are zero.',
      'It is useful for passing a struct or array to a function without declaring a variable (`draw((struct point){3, 4})`), for resetting a struct in one assignment (`p = (struct point){0}`), and with designated initializers (`(struct cfg){.port = 80}`).',
      'The object is an lvalue. Inside a function it has **automatic storage**: it lives until the end of the enclosing block, so a pointer to it must not be used after that. At file scope it has static storage.',
    ],
    examples: [
      {
        title: 'Struct and array literals',
        code: String.raw`#include <stdio.h>

struct point { int x, y; };

static int sum(const int *a, int n) {
    int s = 0;
    for (int i = 0; i < n; i++)
        s += a[i];
    return s;
}

int main(void) {
    struct point p = {5, 5};
    p = (struct point){.y = 9};
    printf("%d %d\n", p.x, p.y);
    printf("%d\n", sum((int[]){1, 2, 3, 4}, 4));
    int *q = (int[3]){7};
    printf("%d %d\n", q[0], q[2]);
    return 0;
}
`,
        output: '0 9\n10\n7 0\n',
        note: '`p.x` becomes 0 because unlisted members are zero-initialized.',
      },
      {
        title: 'Reset a config to defaults in one statement',
        code: String.raw`#include <stdio.h>

struct cfg { int port; int timeout; int verbose; };

int main(void) {
    struct cfg c = {.port = 8080, .timeout = 5, .verbose = 1};
    c = (struct cfg){.port = 80};
    printf("port=%d timeout=%d verbose=%d\n", c.port, c.timeout, c.verbose);
    return 0;
}
`,
        output: 'port=80 timeout=0 verbose=0\n',
        note: 'Members not named in the literal are zero, so this clears `timeout` and `verbose` too.',
      },
      {
        title: 'A compound literal is a modifiable object',
        code: String.raw`#include <stdio.h>

static int sum(const int *v, int n) {
    int s = 0;
    for (int i = 0; i < n; i++)
        s += v[i];
    return s;
}

int main(void) {
    int *p = (int[]){1, 2, 3};
    p[1] = 20;
    printf("%d %d %d\n", p[0], p[1], p[2]);
    printf("%d\n", sum((int[]){4, 5, 6}, 3));
    return 0;
}
`,
        output: '1 20 3\n15\n',
        note: 'Inside a function it lives until the end of the enclosing block, like a local array, so do not return a pointer to it.',
      },
    ],
    behavior: [
      'Result is an lvalue of the named type; you can take its address.',
      'Storage: automatic inside a function (until the end of the block), static at file scope.',
      'Unlisted members and elements are zero-initialized; an array literal with `[]` takes its size from the initializer.',
      'Postfix precedence: `(struct point){1, 2}.x` is 1.',
      'Not a cast: a cast converts an existing value; a compound literal creates a new object.',
    ],
    mistakes: [
      'Returning a pointer to a compound literal from a function. It dies at the end of the block; return the struct by value instead.',
      'Using it in a loop body and keeping a pointer across iterations. Each iteration has a new object; copy the values out.',
    ],
    related: ['op-cast', 'op-member', 'op-assign', 'op-call'],
    lessons: ['m3-struct', 'm3-arrays', 'm3-standards'],
    aliases: ['compound literal', 'anonymous struct', 'struct literal', 'array literal', 'designated initializer'],
  },

  // ───────────────────────────── Precedence ─────────────────────────────
  {
    id: 'op-precedence',
    name: 'Precedence and associativity',
    cat: 'operator',
    group: 'Precedence',
    syntax: 'a + b * c        /* a + (b * c) */\na = b = c        /* a = (b = c) */\n*p++             /* *(p++) */',
    summary: 'The rules that decide how operators group when an expression has no parentheses.',
    explain: [
      '**Precedence** decides which operator grabs its operands first: `*` beats `+`, so `2 + 3 * 4` is 14. **Associativity** decides the grouping among operators of the same level: `10 - 4 - 3` groups left to right as `(10 - 4) - 3`, and `a = b = 0` groups right to left as `a = (b = 0)`. The table lists levels from highest (1) to lowest (15):',
      '```\nLevel  Operators                                        Associativity\n 1     ()  []  .  ->  x++  x--  (type){list}           left to right\n 2     ++x  --x  +x  -x  !  ~  (type)  *p  &x          right to left\n       sizeof  _Alignof\n 3     *  /  %                                          left to right\n 4     +  -                                             left to right\n 5     <<  >>                                           left to right\n 6     <  <=  >  >=                                     left to right\n 7     ==  !=                                           left to right\n 8     &                                                left to right\n 9     ^                                                left to right\n10     |                                                left to right\n11     &&                                               left to right\n12     ||                                               left to right\n13     ?:                                               right to left\n14     =  +=  -=  *=  /=  %=  <<=  >>=  &=  ^=  |=      right to left\n15     ,                                                left to right\n```',
      'Two levels catch everyone. The bitwise operators `&` `^` `|` are **below** `==`, so `x & 1 == 0` is `x & (1 == 0)`. The shifts are **below** `+`, so `1 << n + 1` is `1 << (n + 1)`. gcc `-Wall` (`-Wparentheses`) warns about both. When in doubt, add parentheses.',
      'Precedence is about grouping, **not evaluation order**. In `f() + g() * h()`, the multiplication groups first, but the three calls may run in any order. Only `&&`, `||`, `?:` and `,` guarantee that their left operand is evaluated first.',
    ],
    examples: [
      {
        title: 'Grouping in practice',
        code: String.raw`#include <stdio.h>

int main(void) {
    int a, b;
    int arr[] = {10, 20, 30};
    int *p = arr;
    printf("%d %d\n", 2 + 3 * 4, (2 + 3) * 4);
    printf("%d\n", 10 - 4 - 3);
    a = b = 5;
    printf("%d %d\n", a, b);
    int v = *p++;
    printf("%d %d\n", v, *p);
    printf("%d\n", (6 & 1) == 0);
    printf("%d\n", 1 << (2 + 1));
    return 0;
}
`,
        output: '14 20\n3\n5 5\n10 20\n1\n8\n',
        note: '`*p++` reads `arr[0]` and then moves `p`, because postfix `++` binds tighter than unary `*`.',
      },
      {
        title: 'Decode an IPv4 header byte',
        code: String.raw`#include <stdio.h>

int main(void) {
    unsigned char hdr[] = {0x45, 0x00, 0x05, 0xDC};
    unsigned version = hdr[0] >> 4;
    unsigned ihl = (hdr[0] & 0x0F) * 4;
    unsigned total = (unsigned)(hdr[2] << 8 | hdr[3]);
    printf("version %u, header %u bytes, total %u\n", version, ihl, total);
    printf("options present: %d\n", (hdr[0] & 0x0F) != 5);
    return 0;
}
`,
        output: 'version 4, header 20 bytes, total 1500\noptions present: 0\n',
        note: 'Without parentheses `hdr[0] & 0x0F * 4` would multiply first and `hdr[0] & 0x0F != 5` would compare first. Shifts already bind tighter than `|`.',
      },
      {
        title: '&& binds tighter than ||',
        code: String.raw`#include <stdio.h>

int main(void) {
    int admin = 1, logged_in = 0, local = 0;
    int a = admin || (logged_in && local);
    int b = (admin || logged_in) && local;
    printf("%d %d\n", a, b);
    int x;
    x = admin ? 10 : local ? 20 : 30;
    printf("%d\n", x);
    return 0;
}
`,
        output: '1 0\n10\n',
        note: 'Unparenthesized `admin || logged_in && local` means the first form; gcc -Wall asks for parentheses to make it explicit. `?:` groups right to left, so the chain reads as if/else if/else.',
      },
    ],
    behavior: [
      'Postfix operators bind tightest, then unary operators, then binary operators from multiplicative down to comma.',
      'Unary, conditional and assignment operators group right to left; all others group left to right.',
      'Bitwise `&` `^` `|` sit below equality; shifts sit below additive operators.',
      'Precedence does not fix the order of evaluation of operands; unsequenced side effects on the same object are undefined.',
      'A cast `(type)` is at the unary level; a compound literal `(type){...}` is at the postfix level.',
    ],
    mistakes: [
      'Writing `if (flags & MASK == 0)`. Write `if ((flags & MASK) == 0)`.',
      'Writing `*p++` to increment a value. Write `(*p)++`.',
      'Writing `a || b && c` and reading it left to right. `&&` binds tighter; add parentheses to show the intent.',
      'Relying on precedence to order side effects, as in `i++ * i`. Split it into separate statements.',
    ],
    related: ['op-bitwise-and', 'op-left-shift', 'op-logical-and', 'op-ternary', 'op-assign', 'op-comma', 'op-increment', 'op-dereference'],
    lessons: ['m3-precedence', 'm3-ub', 'm3-bitwise'],
    aliases: ['precedence', 'operator precedence', 'associativity', 'order of operations', 'priority', 'grouping', 'table'],
  },
];
