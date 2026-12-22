import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 6, status: 'ready' });

// m6-limits split into two one-idea lessons: the integer ranges of limits.h (and checking before you compute),
// then the floating-point limits of float.h. No program executes undefined behaviour.
export const parts: Lesson[] = [
  L({
    id: 'm6-limits.1', title: 'Integer limits',
    summary: '<limits.h> names the range of every integer type. Check against the limit before an operation can overflow.',
    prerequisites: ['m6-stdint', 'm1-float', 'm3-overflow'],
    intro: [
      'Every integer type has a range, and the range depends on the platform. `<limits.h>` gives each edge a name: CHAR_BIT (bits per byte, 8 on all mainstream systems), `SCHAR_MIN`/`SCHAR_MAX`, CHAR_MIN/`CHAR_MAX`, `SHRT_MAX`, **INT_MAX / INT_MIN**, `UINT_MAX`, `LONG_MAX`, `LLONG_MAX` and so on. Use these names, not magic numbers such as 2147483647.',
      'The sizes come from the platform\'s **data model (LP64)** on Linux x86-64: int is 32 bits, long and pointers 64 bits. Other platforms differ, which is exactly why the names exist.',
      'You need the limits mostly to **check before you compute**. Signed overflow is undefined behaviour, so testing the result afterwards (`if (a + b < a)`) is too late: the compiler may assume overflow never happens and delete the test. Compare against the limit first. For b > 0, `a + b` overflows exactly when `a > INT_MAX - b`, and `INT_MAX - b` itself cannot overflow.',
      'Check against the limit of the type that will hold the result. A short counter needs `SHRT_MAX`, not `INT_MAX`.',
    ],
    terms: [
      { term: 'CHAR_BIT', meaning: 'Number of bits in a byte (a char). At least 8; exactly 8 on POSIX systems.' },
      { term: 'INT_MAX / INT_MIN', meaning: 'Largest and smallest int: 2147483647 and -2147483648 where int is 32 bits.' },
      { term: 'CHAR_MIN', meaning: '0 if plain char is unsigned, SCHAR_MIN (-128) if it is signed. Signed on x86-64 Linux, unsigned on ARM64 Linux.' },
      { term: 'Data model (LP64)', meaning: 'The sizes a platform gives int, long and pointers. LP64 (Linux on x86-64): int 32 bits, long and pointers 64 bits.' },
    ],
    lab: { id: 'overflow', caption: 'Pick an integer type and press +1 / -1 near its limits. The limits you hit are exactly INT_MAX, UINT_MAX and friends from limits.h. Unsigned types wrap (defined); for signed types the lab shows what the hardware does, but in C signed overflow is undefined behaviour.' },
    program: { code: `#include <stdio.h>
#include <limits.h>

int main(void) {
    printf("CHAR_BIT = %d\\n", CHAR_BIT);
    printf("CHAR_MIN = %d, CHAR_MAX = %d\\n", CHAR_MIN, CHAR_MAX);
    printf("INT_MIN = %d, INT_MAX = %d\\n", INT_MIN, INT_MAX);
    printf("UINT_MAX = %u\\n", UINT_MAX);
    printf("LONG_MAX = %ld\\n", LONG_MAX);

    int a = INT_MAX - 5, b = 10;
    if (b > 0 && a > INT_MAX - b)          // check BEFORE adding
        printf("a + b would overflow: refused\\n");
    else
        printf("a + b = %d\\n", a + b);
    return 0;
}
`, note: 'The values are those of x86-64 Linux (LP64): plain char is signed, so CHAR_MIN is -128. Watch the if: a + b is never computed, because the check compares a with INT_MAX - b, which is safe to compute. Change b to 5 and the addition is allowed and gives exactly INT_MAX.' },
    internals: [
      '**Platform.** The integer limits come from the data model. Linux on x86-64 and ARM64 uses LP64: int 32 bits, long and pointers 64 bits. 64-bit Windows uses LLP64, where long stays 32 bits. The standard promises only minimums: INT_MAX at least 32767, LONG_MAX at least 2147483647.',
      '**Check.** Tests without undefined behaviour: for addition, `(b > 0 && a > INT_MAX - b) || (b < 0 && a < INT_MIN - b)`; for multiplication of positive values, `a > INT_MAX / b`. gcc also provides `__builtin_add_overflow(a, b, &r)`, which returns true on overflow and compiles to an add plus a test of the CPU\'s overflow flag.',
      '**Standard.** Details (optional): C23 standardizes these as ckd_add, ckd_sub and ckd_mul in <stdckdint.h>, and requires two\'s complement, so INT_MIN is always -INT_MAX - 1.',
    ],
    experiments: [
      'Example 1: with `int a = 2147483000, b = 1000;`, the test `a > INT_MAX - b` compares 2147483000 with 2147482647. It is true, so the addition is refused before it can overflow.',
      'Example 2: `printf("%u\\n", UINT_MAX);` prints 4294967295, and `UINT_MAX + 1u` is 0. Unsigned arithmetic wraps, so a check is needed only to avoid a wrong answer, not undefined behaviour.',
      'Example 3: `printf("%d\\n", SHRT_MAX);` prints 32767. Check a short counter against SHRT_MAX: comparing it with INT_MAX is always true.',
      'In the lab, choose signed 8-bit and press +1 at 127. Then choose unsigned 8-bit and press +1 at 255. Which of the two does C define?',
    ],
    debug: {
      brief: 'A port counter stored in a short has a guard before every increment, yet it goes from 32767 to -32768. gcc -Wextra prints a warning about the guard.',
      code: `#include <stdio.h>
#include <limits.h>

int main(void) {
    short count = SHRT_MAX;          // a counter stored in a short
    if (count < INT_MAX)             // guard: is there room for one more?
        count = count + 1;
    printf("count = %d\\n", count);
    return 0;
}
`,
      hint: 'Which type holds the result, and which limit does the guard use?',
      rootCause: 'The guard uses the limit of int, but the result is stored in a short. A short is at most 32767, so count < INT_MAX is always true; gcc says "comparison is always true due to limited range of data type" [-Wtype-limits]. count + 1 is computed as the int 32768 (no overflow), and converting 32768 to short is implementation-defined: gcc keeps the low 16 bits, giving -32768.',
      fix: 'Compare with the limit of the destination type: `if (count < SHRT_MAX) count = count + 1;`.',
    },
    quiz: [
      { q: 'On x86-64 Linux, what is CHAR_MIN?', options: ['-128', '0', '-127', '-32768'], answer: 0, explain: 'Plain char is signed on x86-64 Linux, so CHAR_MIN equals SCHAR_MIN = -128. On ARM64 Linux, where char is unsigned, it is 0.' },
      { q: 'Which check correctly detects that a + b would overflow, for int a and positive int b?', options: ['if (a > INT_MAX - b)', 'if (a + b < a)', 'if (a + b > INT_MAX)', 'if ((long)a + b < 0)'], answer: 0, explain: 'The second and third compute a + b first, which is already undefined if it overflows; the third is also always false for an int. INT_MAX - b cannot overflow when b > 0.' },
      { q: 'What does this print with gcc on x86-64 Linux?', code: `printf("%ld\\n", LONG_MAX);`, options: ['9223372036854775807', '2147483647', '4294967295', '18446744073709551615'], answer: 0, explain: 'x86-64 Linux is LP64: long is 64 bits, so LONG_MAX is 2^63 - 1. On 64-bit Windows it would be 2147483647.' },
    ],
    practical: { task: 'In the program, change b = 10 to b = 5 and run. What does the last line print?', accept: ['a + b = 2147483647', 'a+b=2147483647', '2147483647'], hint: 'a is INT_MAX - 5.', explain: 'a > INT_MAX - 5 is false, so the addition runs and gives exactly INT_MAX, 2147483647.' },
  }),

  L({
    id: 'm6-limits.2', title: 'Float limits',
    summary: '<float.h> describes the precision and range of float and double: digits, epsilon, and the largest and smallest normal values.',
    prerequisites: ['m6-limits.1'],
    intro: [
      '`<float.h>` describes the floating-point types. On x86-64 Linux, float and double are IEEE 754 binary32 and binary64. `FLT_MANT_DIG`/`DBL_MANT_DIG` give the **significand (mantissa) precision** in bits: 24 and 53. `FLT_DIG`/`DBL_DIG` give the decimal digits guaranteed to survive a round trip: 6 and 15.',
      '`FLT_MAX`/`DBL_MAX` are the largest finite values. `FLT_MIN`/`DBL_MIN` are the smallest positive values of full precision: **normal / subnormal** is that line. Below it, subnormals reach toward 0 with fewer bits.',
      '**Epsilon** (`FLT_EPSILON`/`DBL_EPSILON`) is the gap between 1.0 and the next representable value: about 1.19e-07 for float and 2.22e-16 for double. It is the ULP, the unit in the last place, at 1.0. Think of a ruler whose marks get further apart as the numbers grow.',
      '**The gap grows with the magnitude.** At 2^24 = 16777216 floats are 2 apart, so adding 1.0f there changes nothing. And many decimal fractions are not representable at all, which is why `0.1 + 0.2 == 0.3` is false.',
    ],
    terms: [
      { term: 'Significand (mantissa) precision', meaning: 'How many binary digits a floating-point value carries: 24 for float, 53 for double (including the implicit leading 1).' },
      { term: 'Epsilon', meaning: 'The difference between 1.0 and the next larger representable value of the type.' },
      { term: 'Normal / subnormal', meaning: 'Normal values have full precision. Subnormals fill the gap between 0 and the smallest normal value, with reduced precision.' },
      { term: 'ULP', meaning: 'Unit in the last place: the gap between a floating-point value and its neighbour. Epsilon is the ULP of 1.0.' },
    ],
    lab: { id: 'float', caption: 'Press 1 and read the fraction field: all zeros. Click the last fraction bit: the value becomes 1.00000011920928955, which is 1 + FLT_EPSILON, the next float after 1. Then press 16777217 and see that the float stored is 16777216: near 2^24, floats are 2 apart.' },
    program: { code: `#include <stdio.h>
#include <float.h>

int main(void) {
    printf("FLT_DIG = %d, DBL_DIG = %d\\n", FLT_DIG, DBL_DIG);
    printf("FLT_MANT_DIG = %d, DBL_MANT_DIG = %d\\n", FLT_MANT_DIG, DBL_MANT_DIG);
    printf("FLT_EPSILON = %g, DBL_EPSILON = %g\\n", FLT_EPSILON, DBL_EPSILON);
    printf("DBL_MAX = %g, DBL_MIN = %g\\n", DBL_MAX, DBL_MIN);

    double one = 1.0;
    printf("1 + DBL_EPSILON   > 1 ? %d\\n", one + DBL_EPSILON > one);
    printf("1 + DBL_EPSILON/4 > 1 ? %d\\n", one + DBL_EPSILON / 4 > one);

    double x = 0.1 + 0.2;
    printf("0.1 + 0.2 == 0.3 ? %d (%.17g)\\n", x == 0.3, x);
    float big = 16777216.0f;
    printf("16777216.0f + 1 == itself ? %d\\n", big + 1.0f == big);
    return 0;
}
`, note: 'The float.h values are those of IEEE 754 binary32/binary64. Adding DBL_EPSILON to 1.0 reaches the next double, but a quarter of it rounds back to 1.0. %.17g prints enough digits to show the exact double that 0.1 + 0.2 produced, 0.30000000000000004. At 2^24 a float cannot hold the next integer, so adding 1 changes nothing.' },
    internals: [
      '**Scale.** Epsilon is the gap at 1.0 only. Near 1000 the gap between doubles is about 1.1e-13; near 1e-6 it is about 2e-22. So `fabs(a - b) <= DBL_EPSILON` is too strict for large values and too loose for tiny ones. Compare with a relative tolerance, `fabs(a - b) <= rel * fmax(fabs(a), fabs(b))`, with rel chosen for your problem.',
      '**Round.** 0.1, 0.2 and 0.3 have no exact binary representation. The doubles nearest to 0.1 and 0.2 add up (after rounding) to 0.30000000000000004440892098500626…, one ULP above the double nearest to 0.3. %.17g always shows enough digits to tell two doubles apart.',
      '**Evaluate.** Details (optional): FLT_EVAL_METHOD says whether intermediate results are computed in a wider type. It is 0 on x86-64 (SSE arithmetic in the declared type). DBL_DECIMAL_DIG (C11) is 17: the digits needed to print any double so that it reads back exactly.',
    ],
    experiments: [
      'Example 1: `double x = 0.1 + 0.2; printf("%d\\n", x == 0.3);` prints 0, yet `printf("%g\\n", x);` prints 0.3. %g shows only 6 significant digits and hides the difference.',
      'Example 2: `float f = 16777217.0f;` stores 16777216. 16777217 lies exactly halfway between the floats 16777216 and 16777218, and round-to-even picks 16777216.',
      'Example 3: `printf("%g\\n", DBL_MIN / 2);` prints 1.11254e-308: a subnormal, smaller than DBL_MIN but not zero.',
      'Print FLT_MAX with %g (3.40282e+38) and compare it with DBL_MAX. The extra exponent bits of double give a far wider range.',
    ],
    debug: {
      brief: 'A packet counter stored in a float starts at 16777200 and 100 packets arrive, but it reports 16777216 instead of 16777300. No warning, no crash. Where did 84 packets go?',
      code: `#include <stdio.h>

int main(void) {
    float packets = 16777200.0f;          // a packet counter... stored in a float
    for (int i = 0; i < 100; i++) {       // 100 more packets arrive
        packets += 1.0f;
    }
    printf("counted %.0f packets, expected 16777300\\n", packets);
    return 0;
}
`,
      hint: 'FLT_MANT_DIG is 24. What is the gap between neighbouring floats at 2^24?',
      rootCause: 'A float has a 24-bit significand, so every integer up to 2^24 = 16777216 is exact, but above it the gap between floats is 2. 16777216 + 1 is exactly halfway between two floats and rounds to even, back to 16777216. Every later increment is lost the same way. This is defined IEEE 754 rounding, not undefined behaviour.',
      fix: 'Count with an integer type sized for the maximum, such as `uint64_t packets`. If a floating-point accumulator is unavoidable, use double (exact integers up to 2^53).',
    },
    quiz: [
      { q: 'What does `printf("%d\\n", 1.0 + DBL_EPSILON / 4 > 1.0);` print?', options: ['0', '1', 'Undefined', 'It depends on the compiler'], answer: 0, explain: 'DBL_EPSILON is the gap above 1.0. Adding a quarter of it rounds back to exactly 1.0, so the comparison is false.' },
      { q: 'FLT_DIG is 6. Which statement is right?', options: ['Any decimal with 6 significant digits converts to float and back unchanged', 'A float stores exactly 6 decimal digits', 'A float is accurate to 1e-6', 'printf shows 6 digits by default because of FLT_DIG'], answer: 0, explain: 'FLT_DIG is a round-trip guarantee from decimal to float to decimal. A float holds 24 binary digits, and its absolute accuracy depends on the magnitude. %f\'s default of 6 decimals is unrelated.' },
      { q: 'What is DBL_MIN?', options: ['The smallest positive normal double', 'The most negative double', 'The smallest positive double of all', 'Zero'], answer: 0, explain: 'DBL_MIN (about 2.2e-308) is the smallest normal value. Subnormals go lower, and the most negative double is -DBL_MAX.' },
      { q: 'What does this print?', code: `double x = 0.1 + 0.2;
printf("%d\\n", x == 0.3);`, options: ['0', '1', '0.3', 'Undefined'], answer: 0, explain: 'The sum is 0.30000000000000004…, one ULP above the double nearest to 0.3, so == is false.' },
    ],
    practical: { task: 'What is the largest integer N such that every integer from 0 to N is exactly representable in a float? (Write it in decimal.)', accept: ['16777216', '16 777 216', '2^24', '16,777,216'], hint: 'FLT_MANT_DIG is 24.', explain: 'With 24 significand bits, all integers up to 2^24 = 16777216 are exact. 16777217 is the first one that is not.' },
  }),
];
