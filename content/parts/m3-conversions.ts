import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

// m3-conversions split into two one-idea parts.
export const parts: Lesson[] = [
  L({
    id: 'm3-conversions.1', title: 'Implicit conversion',
    summary: 'When values of different types meet, C converts them to a common type without being asked.',
    prerequisites: ['m3-overflow', 'm1-float'],
    intro: [
      'When an operator gets operands of different types, C first converts them to one **common type** and then computes in that type. Nobody writes this conversion: it is **implicit**. In `7 / 2.0` the int 7 is converted to the double 7.0, so the division is done in floating point and gives 3.5.',
      'The rules, simplified (the **usual arithmetic conversions**): if either operand is a double, the other becomes a double. Otherwise, char and short are first widened to int (**integer promotion**), and if one operand is int and the other unsigned int, the int is converted to unsigned int.',
      'Assignment converts too: the value is converted to the type of the variable that receives it. `int n = 3.99;` stores 3, because converting a floating value to an integer drops the fraction. And `double d = 7 / 2;` stores 3.0: both operands are int, so the division is an int division (3), and only its result is converted.',
    ],
    terms: [
      { term: 'Implicit conversion', meaning: 'A type change C makes on its own, without any code asking for it.' },
      { term: 'Common type', meaning: 'The one type both operands are converted to before an operator computes.' },
      { term: 'Usual arithmetic conversions', meaning: 'The rules that pick the common type for arithmetic and comparison operators.' },
      { term: 'Integer promotion', meaning: 'Widening char and short values to int before arithmetic.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    int total = 7, count = 2;
    double a = total / count;      // int / int = 3, then 3 -> 3.0
    double b = total / 2.0;        // total -> double first: 3.5
    int n = 3.99;                  // double -> int: fraction dropped
    char c = 'A';
    int next = c + 1;              // c promoted to int: 65 + 1
    long big = 2147483647;
    long sum = big + 1;            // 1 -> long: no int overflow
    printf("%.1f %.1f %d %d %ld\\n", a, b, n, next, sum);
    return 0;
}
`, note: 'Every line converts something, and none of them says so. Compare a and b: the only difference is 2.0 instead of count, and that decides whether the division is done in int or in double. n shows assignment dropping the fraction. sum is 2147483648 because big is a long (64 bits on x86-64 Linux), so 1 is converted to long and nothing overflows. The program prints 3.0 3.5 3 66 2147483648.' },
    internals: [
      'A conversion between int and double is a real machine instruction on x86-64: cvtsi2sd turns an int into a double, and cvttsd2si turns a double into an int by truncation ("convert with truncation"), which is why the fraction is dropped.',
      'Integer promotion follows how the CPU works: arithmetic is done in full registers, so a char is loaded and widened to 32 bits before the add. char is signed on x86-64 Linux, so it is sign-extended.',
      'Details (optional): when an int meets an unsigned int, the int is converted to unsigned. -1 becomes 4294967295 (UINT_MAX), so -1 < 1u is false. gcc -Wextra warns about such comparisons with -Wsign-compare.',
    ],
    experiments: [
      'Example 1: `7 / 2` is 3, but `7 / 2.0` and `7.0 / 2` are both 3.5. One double operand is enough to make the whole division floating point.',
      'Example 2: `int n = -3.99;` stores -3, not -4. Converting to an integer drops the fraction, which moves the value toward zero.',
      'Example 3: `-1 < 1u` is 0 (false). The int -1 is converted to unsigned int, where it becomes 4294967295, and that is not less than 1. gcc -Wextra warns "comparison of integer expressions of different signedness".',
      'Change both long variables to int (and %ld to %d). big + 1 is now computed in int and overflows: undefined behaviour, as in m3-overflow.',
    ],
    debug: { brief: 'Challenge (compiler warning): balance is -1 and limit is 1, so the program should print `below the limit`. It prints `not below the limit`, and gcc -Wextra warns about the if line.', code: `#include <stdio.h>

int main(void) {
    int balance = -1;
    unsigned int limit = 1;
    if (balance < limit)
        printf("below the limit\\n");
    else
        printf("not below the limit\\n");
    return 0;
}
`, hint: 'What common type do int and unsigned int get?', rootCause: 'The usual arithmetic conversions turn balance into an unsigned int before comparing. -1 becomes 4294967295, which is not less than 1. gcc -Wextra reports "comparison of integer expressions of different signedness: \'int\' and \'unsigned int\' [-Wsign-compare]".', fix: 'Use the same signedness on both sides: int limit = 1;' },
    quiz: [
      { q: '`double r = 7 / 2;` What is r?', options: ['3.0', '3.5', '4.0', 'It does not compile'], answer: 0, explain: '7 / 2 is an int division (3). Only the result is converted to double: 3.0.' },
      { q: '`int n = 9.8;` What is n?', options: ['9', '10', '9.8', 'It does not compile'], answer: 0, explain: 'The double is converted to int on assignment, and the fraction is dropped: 9. There is no rounding.' },
      { q: 'What does this print?', code: 'char c = \'a\';\nprintf("%d\\n", c + 1);', options: ['98', 'b', '97', 'a1'], answer: 0, explain: 'c is promoted to int (97, the code of \'a\'), and 97 + 1 = 98. %d prints it as a number.' },
      { q: 'On x86-64 Linux with gcc, what does this print?', code: 'printf("%d\\n", -1 < 1u);', options: ['0', '1', '-1', 'It does not compile'], answer: 0, explain: '1u is unsigned int, so -1 is converted to unsigned int (4294967295). That is not less than 1, so the result is 0. gcc -Wextra warns about the comparison.' },
    ],
    practical: { task: 'In the program, change total / 2.0 to total / 2 and run it. What is the second number printed?', accept: ['3.0'], hint: 'Are both operands int now?', explain: 'Both operands are int, so the division gives 3, and the assignment converts it to 3.0.' },
  }),

  L({
    id: 'm3-conversions.2', title: 'Cast',
    summary: 'A cast, (type)expression, converts a value on purpose, and where you put it decides when the conversion happens.',
    prerequisites: ['m3-conversions.1'],
    intro: [
      'A **cast** converts a value explicitly: `(double)total` gives the value of total as a double. total itself is not changed; the cast produces a new value of the new type.',
      'A cast is a unary operator, so it binds tighter than `/`. `(double)total / count` converts total first and then divides in floating point: 3.5. `(double)(total / count)` divides two ints first (3) and converts afterwards: 3.0. The position of the cast decides when the conversion happens.',
      'What a cast does to the value: floating to integer **truncates toward zero** (`(int)3.99` is 3, `(int)-3.99` is -3). To an unsigned type that is too small, the value wraps around: `(unsigned char)300` is 300 − 256 = 44. To a signed type that cannot hold the value, the result is **implementation-defined**: gcc wraps it the same way.',
    ],
    terms: [
      { term: 'Cast', meaning: '(type)expression: an explicit conversion written in the code.' },
      { term: 'Truncation toward zero', meaning: 'Dropping the fractional part: 3.99 → 3, -3.99 → -3.' },
      { term: 'Implementation-defined', meaning: 'The standard lets each compiler choose the result, and the compiler must document its choice.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    int total = 7, count = 2;
    double avg1 = (double)(total / count);  // divide first: 3, then 3.0
    double avg2 = (double)total / count;    // convert first: 7.0 / 2 = 3.5
    int t1 = (int)3.99;                     // fraction dropped: 3
    int t2 = (int)-3.99;                    // toward zero: -3
    unsigned char low = (unsigned char)300; // keeps the low 8 bits: 44
    unsigned int u = 3000000000u;
    int s = (int)u;                         // does not fit: gcc wraps it
    printf("%.1f %.1f %d %d %d %d\\n", avg1, avg2, t1, t2, low, s);
    return 0;
}
`, note: 'avg1 and avg2 differ only in where the cast sits. t1 and t2 show truncation toward zero for both signs. low keeps only the lowest 8 bits of 300 (binary 1 0010 1100), which is 44. s is 3000000000 − 2³² = −1294967296, gcc\'s documented choice. The program prints 3.0 3.5 3 -3 44 -1294967296.' },
    internals: [
      'A cast generates the same instructions as the matching implicit conversion. (int)d for a double variable d uses cvttsd2si, which truncates. (unsigned char)300 keeps the low byte; (int)u does not change any bits at all on x86-64: the same 32 bits are simply read as a signed number.',
      'The gcc manual documents its choice for a value that does not fit a signed integer type: the value is reduced modulo 2ᴺ to fit. C never saturates integer conversions to the largest value.',
      'Details (optional): converting a floating value that does not fit the integer type at all, such as (int)1e10, is undefined behaviour, not implementation-defined. A cast also silences some warnings without making the conversion safe.',
    ],
    experiments: [
      'Example 1: `(int)2.5` is 2 and `(int)-2.5` is -2. A cast to int neither rounds to nearest nor rounds down: it drops the fraction.',
      'Example 2: `(double)(7 / 2)` is 3.0, but `(double)7 / 2` is 3.5. In the first, the parentheses make the int division happen before the cast.',
      'Example 3: `(unsigned char)256` is 0 and `(unsigned char)-1` is 255. Conversion to an unsigned type works modulo 256 for an 8-bit type.',
    ],
    debug: { brief: 'A price of 0.29 should become 29 cents, but the program prints `28 cents`.', code: `#include <stdio.h>

int main(void) {
    double price = 0.29;
    int cents = (int)(price * 100);
    printf("%d cents\\n", cents);
    return 0;
}
`, hint: 'Is 0.29 stored exactly in a double? What does the cast do with 28.999…?', rootCause: '0.29 has no exact binary representation, so price * 100 is 28.999999999999996. The cast truncates toward zero and gives 28.', fix: 'Round instead of truncating: (int)(price * 100 + 0.5) for positive values (or lround from <math.h>), or store money as integer cents from the start.' },
    quiz: [
      { q: 'What does this print?', code: 'printf("%d %d\\n", (int)2.5, (int)-2.5);', options: ['2 -2', '3 -3', '2 -3', '3 -2'], answer: 0, explain: 'Conversion to int truncates toward zero: the fraction is simply dropped, for negative values too. "2 -3" is rounding down (floor), and "3 -3" is rounding away from zero; a cast does neither.' },
      { q: 'What does this print?', code: 'int total = 7, count = 2;\ndouble avg = (double)(total / count);\nprintf("%.1f\\n", avg);', options: ['3.0', '3.5', '4.0', '3'], answer: 0, explain: 'The parentheses make the integer division happen first (7 / 2 = 3), and only then is 3 converted to 3.0. Cast an operand instead: (double)total / count gives 3.5.' },
      { q: 'With gcc on x86-64, `unsigned int u = 3000000000u; int s = (int)u;` What happens?', options: ['Implementation-defined result; gcc documents modulo 2³², giving −1294967296', 'Undefined behavior', 's saturates to INT_MAX (2147483647)', 'Compile error'], answer: 0, explain: 'Converting an out-of-range value to a SIGNED integer type is implementation-defined (not undefined), and gcc reduces it modulo 2³²: 3000000000 − 4294967296 = −1294967296. C never saturates integer conversions.' },
      { q: 'What does this print?', code: 'printf("%d\\n", (unsigned char)260);', options: ['4', '260', '255', '0'], answer: 0, explain: 'unsigned char holds 0 to 255, so the value is reduced modulo 256: 260 − 256 = 4.' },
    ],
    practical: { task: 'In the program, change (unsigned char)300 to (unsigned char)513 and run it. What value does low print?', accept: ['1'], hint: '513 modulo 256.', explain: '513 − 2 × 256 = 1: only the low 8 bits are kept.' },
  }),
];
