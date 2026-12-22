import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

const c = String.raw; // C source below is written exactly as the learner sees it

// m3-overflow split into 3 one-idea lessons (CURRICULUM_RESTRUCTURING.md, section 9).
export const parts: Lesson[] = [
  L({
    id: 'm3-overflow.1', title: 'Promotions',
    summary: 'Before arithmetic, char and short values are widened to int. The sum of two small values does not wrap.',
    prerequisites: ['m1-overflow', 'm3-arith'],
    intro: [
      'C does no arithmetic on types smaller than int. Before `+`, `-`, `*` and the other operators, a `char`, **unsigned char** or `short` operand is first widened to `int`. This is **integer promotion**: **small types become int before any arithmetic.**',
      'Take `unsigned char a = 200, b = 100;`. The expression `a + b` is an int holding 300, even though 300 does not fit in one byte. `sizeof(a + b)` is 4, the size of an int, not 1.',
      'The value only has to fit again when you store it. `int wide = a + b;` keeps 300. `unsigned char narrow = a + b;` must squeeze 300 into one byte. An unsigned type keeps the value **modulo 256**, so narrow becomes 44.',
    ],
    terms: [
      { term: 'Integer promotion', meaning: 'Converting char, unsigned char and short operands to int before arithmetic.' },
      { term: 'unsigned char', meaning: 'A one-byte type holding 0 to 255.' },
      { term: 'Modulo 256', meaning: 'The remainder after dividing by 256: 300 modulo 256 is 44.' },
    ],
    program: { code: c`#include <stdio.h>

int main(void) {
    unsigned char a = 200, b = 100;     // each fits in one byte
    int wide = a + b;                   // a and b become int first: 300
    unsigned char narrow = a + b;       // 300 stored back into one byte
    printf("sizeof a = %zu, sizeof (a + b) = %zu\n", sizeof a, sizeof(a + b));
    printf("wide = %d\n", wide);
    printf("narrow = %d\n", narrow);
    char c = 'A';
    printf("c + 1 = %d\n", c + 1);      // char is promoted too
    return 0;
}
`, note: 'The first line compares the size of a (1 byte) with the size of a + b (4 bytes: it is an int). wide keeps the full sum, 300. narrow is the same sum stored into one byte: 300 − 256 = 44. The last line shows that a char is promoted too: \'A\' (65) plus 1 is the int 66.' },
    internals: [
      '**Load.** On x86-64 the CPU loads each unsigned char into a 32-bit register. movzx fills the upper bits with zeros.',
      '**Add.** The add happens in that 32-bit register, so 200 + 100 really is computed as 300.',
      '**Store.** Storing an int into an unsigned char keeps only the low 8 bits. 300 is 0x12C; its low byte is 0x2C, which is 44.',
      'Details (optional): promotion goes to int whenever int can hold every value of the small type, which is true for char, unsigned char, short and unsigned short on x86-64 Linux. Values of type int and wider are not promoted.',
    ],
    experiments: [
      'Example 1: `unsigned char x = 255;` then `int y = x + 1;` gives y = 256. x is promoted to int before the addition, so nothing wraps.',
      'Example 2: `unsigned char a = 200, b = 100;` then `printf("%zu\\n", sizeof(a + b));` prints `4` on x86-64 Linux with gcc. a + b has type int.',
      'Example 3: `unsigned char a = 200, b = 100;` then `unsigned char r = a + b;` gives r = 44. The sum is the int 300; the store keeps 300 modulo 256.',
      'Change narrow\'s type to unsigned short and run. It now prints 300, because unsigned short holds up to 65535.',
    ],
    debug: { brief: 'The average of 200 and 100 should be 150, but the program prints `average: 22`.', code: c`#include <stdio.h>

int main(void) {
    unsigned char a = 200, b = 100;
    unsigned char sum = a + b;
    int avg = sum / 2;
    printf("average: %d\n", avg);
    return 0;
}
`, hint: 'What value does sum hold after its declaration?', rootCause: 'a + b is 300 as an int, but storing it into the one-byte sum keeps 300 modulo 256 = 44, and 44 / 2 = 22. The promotion would have kept 300; the store into a small type threw it away.', fix: 'int sum = a + b; (or compute (a + b) / 2 directly: the whole expression is int).' },
    quiz: [
      { q: 'What value does y hold?', code: c`unsigned char x = 255;
int y = x + 1;`, options: ['256', '0', '255', 'Undefined'], answer: 0, explain: 'x is promoted to int before the addition, so 255 + 1 is 256 and it fits in y.' },
      { q: 'On x86-64 Linux with gcc, what does this print?', code: c`unsigned char a = 200, b = 100;
printf("%zu\n", sizeof(a + b));`, options: ['4', '1', '2', '300'], answer: 0, explain: 'a + b has type int after promotion, and an int is 4 bytes.' },
      { q: 'What does this print?', code: c`char c = 'a';
printf("%d\n", c + 1);`, options: ['98', 'b', '97', '1'], answer: 0, explain: '\'a\' is 97; promoted to int and plus 1 gives 98. %d prints it as a number.' },
      { q: 'What does this print?', code: c`unsigned char a = 200, b = 100;
unsigned char r = a + b;
printf("%d\n", r);`, options: ['44', '300', '255', '0'], answer: 0, explain: 'The sum is the int 300; storing it into one unsigned byte keeps 300 modulo 256 = 44.' },
    ],
    practical: { task: 'Run the program. What value does narrow print?', accept: ['44', 'narrow = 44'], hint: '300 − 256', explain: '300 modulo 256 = 44.' },
  }),

  L({
    id: 'm3-overflow.2', title: 'Mixed signs',
    summary: 'When an int meets an unsigned int, the int is converted to unsigned. -1 becomes 4294967295.',
    prerequisites: ['m3-overflow.1'],
    intro: [
      'When the two operands of an operator have different types, C first converts both to one common type. The rules are the **usual arithmetic conversions**. **int meets unsigned int: unsigned wins.**',
      'The sign does not survive. -1 becomes 4294967295: 2³² − 1 on x86-64 Linux, where unsigned int is 32 bits. So with `int s = -1; unsigned int u = 1;` the comparison `s < u` is really `4294967295 < 1`. That is false.',
      'gcc warns about such comparisons (`-Wsign-compare`, part of -Wextra). The fix: decide which meaning you want and write it as a **cast**. `(int)u` keeps the comparison signed.',
    ],
    terms: [
      { term: 'Usual arithmetic conversions', meaning: 'The rules that convert both operands of an operator to one common type.' },
      { term: 'Cast', meaning: '(type)expr: an explicit conversion, such as (unsigned int)s.' },
      { term: '%u', meaning: 'The printf specifier for an unsigned int.' },
    ],
    program: { code: c`#include <stdio.h>

int main(void) {
    int s = -1;
    unsigned int u = 1;
    // When an int meets an unsigned int, the int is converted to unsigned.
    printf("s as unsigned = %u\n", (unsigned int)s);
    printf("s + u = %u\n", s + u);
    printf("s < u gives %d\n", (unsigned int)s < u);  // what s < u really compares
    printf("s < (int)u gives %d\n", s < (int)u);      // both signed
    return 0;
}
`, note: 'The program writes the conversion out with casts, so you can see it and gcc has nothing to warn about. -1 as unsigned is 4294967295. s + u is unsigned too: 4294967295 + 1 wraps to 0. The third line is exactly what a plain s < u compares, and gives 0 (false). Casting u to int instead gives the answer you expected, 1.' },
    internals: [
      '**Convert.** Converting an int to unsigned int keeps the same 32 bits. In two\'s complement (m1-twos) -1 is all ones, 0xFFFFFFFF, which read as unsigned is 4294967295. No instruction changes the bits; only the meaning changes.',
      '**Compare.** The compare instruction is what differs. gcc uses an unsigned compare (setb/jb on x86-64) when the common type is unsigned, and a signed one (setl/jl) when it is int.',
      'Details (optional): (int)u is safe here because u is 1. Converting an unsigned value larger than INT_MAX to int gives an implementation-defined result (gcc keeps the bits), so check the range before such a cast.',
    ],
    experiments: [
      'Example 1: `printf("%u\\n", (unsigned int)-1);` prints `4294967295`. The bits of -1, read as unsigned.',
      'Example 2: `int s = -2; unsigned int u = 1;` then `printf("%u\\n", s + u);` prints `4294967295`. s becomes 4294967294, and adding 1 gives 4294967295.',
      'Example 3: `int s = -1; unsigned int u = 1;` then `printf("%d\\n", s < u);` prints `0`. gcc -Wextra warns "comparison of integer expressions of different signedness". -1 was converted to 4294967295 before the compare.',
    ],
    debug: { brief: 'The length check says a negative length is "too long". Run it, and read gcc -Wextra\'s warning.', code: c`#include <stdio.h>

int main(void) {
    int len = -5;
    unsigned int max = 100;
    if (len > max) {
        printf("too long\n");
    } else {
        printf("ok\n");
    }
    return 0;
}
`, hint: 'Which type wins in len > max?', rootCause: 'len is converted to unsigned int, 4294967291, which is greater than 100. gcc -Wextra warns: comparison of integer expressions of different signedness: \'int\' and \'unsigned int\'.', fix: 'Reject negatives first: if (len < 0 || (unsigned int)len > max). Or keep both values signed.' },
    quiz: [
      { q: 'What does this print?', code: c`int s = -1;
unsigned int u = 1;
printf("%d\n", s < u);`, options: ['0', '1', '-1', 'It does not compile'], answer: 0, explain: 's is converted to unsigned and becomes 4294967295, which is not less than 1. gcc -Wextra warns, but compiles it.' },
      { q: 'On x86-64 Linux with gcc, what does `printf("%u\\n", (unsigned int)-1);` print?', options: ['4294967295', '-1', '1', '0'], answer: 0, explain: '-1 is all ones in 32 bits; read as unsigned that is 2³² − 1.' },
      { q: 'What does this print?', code: c`int s = -2;
unsigned int u = 1;
printf("%u\n", s + u);`, options: ['4294967295', '-1', '4294967294', '0'], answer: 0, explain: 's + u is computed as unsigned: 4294967294 + 1 = 4294967295.' },
      { q: 'What is the type of `s + u` when s is an int and u an unsigned int?', options: ['unsigned int', 'int', 'long', 'It depends on the values'], answer: 0, explain: 'The usual arithmetic conversions pick unsigned int as the common type; the values do not matter.' },
    ],
    practical: { task: 'Run the program. What does the line "s + u = …" print after the equals sign?', accept: ['0'], hint: '4294967295 + 1 in 32 bits.', explain: 's becomes 4294967295; adding 1 wraps the unsigned sum to 0.' },
  }),

  L({
    id: 'm3-overflow.3', title: 'Integer overflow',
    summary: 'Unsigned arithmetic wraps around by rule. Signed overflow is undefined behavior, so check before you add.',
    prerequisites: ['m3-overflow.2'],
    intro: [
      '**Overflow** happens when the true result does not fit in its type. C treats the two kinds of integer very differently. **Unsigned wraps; signed overflow is a bug.**',
      'Unsigned types behave like a car odometer. After the maximum comes 0: this **wrap-around** is the true result modulo 2ᴺ for an N-bit type. `UINT_MAX + 1` is 0, and `0u - 1` is UINT_MAX. It is well defined and the same on every compiler.',
      'For signed types, overflow is **undefined behavior**. The standard gives no result at all, and the compiler may assume it never happens. `INT_MAX + 1` is not "-2147483648"; it is a bug.',
      'So test before the operation, using the limits from `<limits.h>`: INT_MAX, UINT_MAX. When b is positive, `a + b` overflows exactly when `a > INT_MAX - b`.',
    ],
    terms: [
      { term: 'Overflow', meaning: 'An arithmetic result too large or too small for its type.' },
      { term: 'Wrap-around', meaning: 'Unsigned overflow: the result is reduced modulo 2ᴺ, so after the maximum comes 0.' },
      { term: 'Undefined behavior', meaning: 'An operation the C standard gives no meaning to. Anything may happen, including results that change with optimization.' },
      { term: 'INT_MAX, UINT_MAX', meaning: 'The largest int and unsigned int, from <limits.h> (m3-fixedwidth looks at this header in detail).' },
    ],
    program: { code: c`#include <stdio.h>
#include <limits.h>

int main(void) {
    unsigned int u = UINT_MAX;
    u = u + 1;                          // unsigned: wraps to 0, by rule
    printf("UINT_MAX + 1 = %u\n", u);
    unsigned char c = 250;
    c += 10;                            // 260 kept in 8 bits: 4
    printf("250 + 10 in unsigned char = %d\n", c);
    int a = INT_MAX, b = 1;
    if (a > INT_MAX - b) {              // check BEFORE adding (b is positive)
        printf("a + b would overflow: not computed\n");
    } else {
        printf("a + b = %d\n", a + b);
    }
    return 0;
}
`, note: 'The first two results wrap, which unsigned types are allowed to do. For the signed sum the program never computes a + b: INT_MAX - b cannot overflow, so the test is safe, and it shows that a + b would not fit. Step it and watch the else branch being skipped.' },
    internals: [
      '**Add.** The x86-64 add instruction produces the same bits for signed and unsigned operands; it just sets flags. The difference is in the language: C defines the unsigned result and leaves the signed one undefined.',
      '**Optimize.** Because signed overflow "cannot happen", gcc may simplify x + 1 > x to true for an int x, and may remove overflow checks written after the addition. That is why the check must come before the add.',
      'Details (optional): -fsanitize=undefined makes gcc report signed overflow at run time, and -fwrapv makes signed arithmetic wrap like unsigned. gcc also offers __builtin_add_overflow(a, b, &r), which adds and reports overflow in one step.',
    ],
    experiments: [
      'Example 1: `unsigned int u = 0;` then `u = u - 1;` then `printf("%u\\n", u);` prints `4294967295`. Going below 0 wraps to the maximum.',
      'Example 2: `unsigned char c = 250;` then `c += 10;` then `printf("%d\\n", c);` prints `4`. The int 260 is stored back into 8 bits: 260 − 256.',
      'Example 3: `int a = 2000000000, b = 500000000;` then `if (a > INT_MAX - b)` is true: INT_MAX - b is 1647483647. The code knows a + b would overflow without ever computing it.',
    ],
    debug: { brief: 'The hit counter is meant to keep counting past 2147483647. gcc prints `hits: -2147483648` here, and the simulator warns. What is wrong?', code: c`#include <stdio.h>
#include <limits.h>

int main(void) {
    int hits = INT_MAX;
    hits++;
    printf("hits: %d\n", hits);
    return 0;
}
`, hint: 'Can a signed int hold INT_MAX + 1?', rootCause: 'hits++ overflows a signed int: undefined behavior. The -2147483648 seen here is what the hardware happened to produce, not a result C promises; with optimization the compiler may produce something else.', fix: 'Check first: if (hits < INT_MAX) hits++; or use a wider or unsigned type (unsigned int, or long long) when the count can grow that large.' },
    quiz: [
      { q: 'What does this print?', code: c`unsigned char c = 250;
c += 10;
printf("%d\n", c);`, options: ['4', '260', '255', 'Undefined behavior'], answer: 0, explain: 'The sum 260 is computed as int, then stored back into an 8-bit unsigned char: 260 − 256 = 4. Unsigned wrap-around is well defined, and it does not stop at 255.' },
      { q: 'After `int m = INT_MAX; m++;`, what is m?', options: ['Undefined: signed overflow is undefined behavior', 'Always INT_MIN (-2147483648)', '0', '2147483648'], answer: 0, explain: 'Signed overflow has no defined result. A typical build happens to print INT_MIN, but the compiler may assume it never happens.' },
      { q: 'On x86-64 Linux with gcc, what does this print?', code: c`unsigned int u = 0;
u = u - 1;
printf("%u\n", u);`, options: ['4294967295', '-1', '0', 'Undefined behavior'], answer: 0, explain: 'Unsigned arithmetic wraps: 0 − 1 is 2³² − 1.' },
      { q: 'b is a positive int. Which test tells, without overflowing, whether a + b would overflow?', options: ['a > INT_MAX - b', 'a + b > INT_MAX', 'a + b < 0', 'a + b < a'], answer: 0, explain: 'INT_MAX - b cannot overflow when b is positive. The other three compute a + b first, which is already undefined if it overflows.' },
    ],
    practical: { task: 'Run the program. What does the second line print after the equals sign?', accept: ['4'], hint: '260 − 256', explain: '250 + 10 = 260 does not fit in 8 bits; 260 modulo 256 = 4.' },
  }),
];
