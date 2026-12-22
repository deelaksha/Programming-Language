import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

// m3-ub split into three one-idea lessons: undefined, unspecified and implementation-defined behaviour.
// No program here executes undefined behaviour: it appears only in debug code, and is otherwise described.
export const parts: Lesson[] = [
  L({
    id: 'm3-ub.1', title: 'Undefined behavior',
    summary: 'Undefined behavior means the C standard places no requirements at all on what the program does.',
    prerequisites: ['m3-overflow', 'm3-arrays'],
    intro: [
      'The C standard describes what every correct program must do. For some operations it says nothing at all: their result is **undefined behavior** (UB). You have met two: reading or writing past the end of an array (m3-arrays) and signed integer overflow (m3-overflow). Reading an uninitialized local is a third.',
      'UB is a step off the map. The program may seem to work, print a wrong value, crash, or change behavior with a new compiler version or optimization level. None of that is a compiler bug. **Once a program has UB, the standard promises nothing**, not even about the lines before or after it.',
      'The defence is to make UB impossible. Check an index before using it. Check that an addition cannot overflow before doing it. The program below never executes UB; it refuses the operations instead. A sanitizer can catch the cases you miss.',
    ],
    terms: [
      { term: 'Undefined behavior (UB)', meaning: 'An operation for which the C standard places no requirements on the result.' },
      { term: 'Sanitizer', meaning: 'A compiler option that adds run-time checks and reports UB when it happens, such as gcc -fsanitize=undefined.' },
    ],
    program: { code: `#include <stdio.h>
#include <limits.h>

int main(void) {
    int data[4] = {1, 2, 3, 4};
    int idx = 4;
    if (idx >= 0 && idx < 4) {           // check BEFORE indexing
        printf("data[%d] = %d\\n", idx, data[idx]);
    } else {
        printf("index %d refused: out of bounds\\n", idx);
    }
    int m = INT_MAX;
    if (m < INT_MAX) {                   // check BEFORE adding
        m = m + 1;
        printf("m = %d\\n", m);
    } else {
        printf("m + 1 refused: would overflow\\n");
    }
    return 0;
}
`, note: 'Both checks come before the dangerous operation. data[4] would be one past the end, and INT_MAX + 1 would be signed overflow, so both are refused. Change idx to 3 and the read is allowed. Checking afterwards would be too late: once the UB has happened, nothing is guaranteed.' },
    internals: [
      '**Assume.** Compilers optimize on the assumption that UB never happens.',
      '**Simplify.** Because signed overflow is UB, gcc -O2 compiles `int f(int x) { return x + 1 > x; }` to "return 1". If x + 1 cannot overflow, it is always greater than x.',
      '**Check safely.** So an overflow check must not itself overflow. `if (m + 1 < m)` is meant to detect overflow but performs it, so the optimizer may delete the check. `if (m < INT_MAX)` tests the limit without overflowing.',
      '**Catch.** gcc -fsanitize=undefined (UBSan) adds checks around arithmetic and array indexing. When UB happens it prints a report with the file and line, for example "index 4 out of bounds for type \'int [4]\'". Sanitizers are covered in Module 10.',
    ],
    experiments: [
      'Example 1: `int a[4]; a[4] = 0;` writes one element past the end: UB. It may silently change a neighbouring variable, crash, or appear to work. The fix is an index check or a correct loop bound.',
      'Example 2: `int m = INT_MAX; m = m + 1;` is signed overflow: UB. By contrast `unsigned u = UINT_MAX; u = u + 1;` is well defined. Unsigned arithmetic wraps, and u becomes 0.',
      'Example 3: `if (x + 1 > x)` with int x looks like it could be false when x is INT_MAX. gcc -O2 treats it as always true. The only case where it differs is UB, so the compiler may ignore it.',
    ],
    debug: { brief: 'The sum of four elements should be 10, but the program\'s result cannot be trusted. Step it and watch i on the last pass.', code: `#include <stdio.h>

int main(void) {
    int data[4] = {1, 2, 3, 4};
    int sum = 0;
    for (int i = 0; i <= 4; i++) {
        sum += data[i];
    }
    printf("sum = %d\\n", sum);
    return 0;
}
`, hint: 'Which indexes does an array of 4 have?', rootCause: 'The loop runs with i = 4 and reads data[4], one past the end: undefined behavior. The simulator reports the out-of-bounds read; a real build may add whatever bytes follow the array, or anything else.', fix: 'for (int i = 0; i < 4; i++)' },
    quiz: [
      { q: 'Reading an array one element past its end is…', options: ['undefined behavior', 'implementation-defined', 'unspecified', 'always 0'], answer: 0, explain: 'The standard places no requirements on it at all.' },
      { q: 'What does this print?', code: `int m = INT_MAX;\nm = m + 1;\nprintf("%d\\n", m);`, options: ['Undefined: signed overflow is undefined behavior', 'INT_MIN, always', '0', 'INT_MAX'], answer: 0, explain: 'Signed overflow is UB, so no output is guaranteed. A wrap to INT_MIN is common at -O0 but not promised.' },
      { q: 'gcc -O2 compiles `if (x + 1 > x)` (x is an int) as if it were always true. Why is that allowed?', options: ['Signed overflow is UB, so the compiler may assume x + 1 never overflows', 'It is a gcc bug', 'int arithmetic always saturates at INT_MAX', 'Because x + 1 is computed as unsigned'], answer: 0, explain: 'If overflow cannot happen, x + 1 is always greater than x. When x == INT_MAX the program has UB anyway, so the answer breaks no rule.' },
      { q: 'Which check safely prevents `m + 1` from overflowing?', options: ['if (m < INT_MAX) m = m + 1;', 'm = m + 1; if (m < 0) m = INT_MAX;', 'if (m + 1 > m) m = m + 1;', 'if (m + 1 < m) return;'], answer: 0, explain: 'Only the first tests the limit without doing the overflowing addition. The others perform m + 1 first, which is already UB when m is INT_MAX.' },
    ],
    practical: { task: 'Signed integer overflow is which kind of behavior? (undefined / unspecified / implementation-defined)', accept: ['undefined', 'undefined behavior', 'undefined behaviour', 'ub'], hint: 'The program has no guarantees at all.', explain: 'Signed overflow is undefined behavior; unsigned wrap-around is well defined.' },
  }),

  L({
    id: 'm3-ub.2', title: 'Unspecified choice',
    summary: 'Unspecified behavior lets the compiler pick any one of several allowed outcomes, without saying which.',
    prerequisites: ['m3-ub.1'],
    intro: [
      '**Unspecified behavior** is milder than UB. The standard lists the possible outcomes. The compiler may pick any one of them, each time, without telling you which. It is a coin toss between legal results: the program stays valid, only the choice is open.',
      'The classic case is the **order of evaluation** of function arguments and of the operands of most operators. In `next() - next()` both calls happen, but C does not say which runs first. Each call has a side effect: it changes the same counter. So the result depends on the order.',
      'Another case: the contents of the padding bytes inside a struct (m3-struct.3). **Correct code never depends on an unspecified choice.** Split the expression into separate statements: each statement finishes before the next one starts.',
    ],
    terms: [
      { term: 'Unspecified behavior', meaning: 'The standard allows several outcomes; the compiler may pick any and need not document which.' },
      { term: 'Order of evaluation', meaning: 'The order in which the operands of an expression are worked out. Unspecified for most operators in C.' },
      { term: 'Side effect', meaning: 'A change an expression makes besides producing a value, such as printing or updating a variable.' },
    ],
    program: { code: `#include <stdio.h>

int next(void) {
    static int n = 0;
    n = n + 1;
    return n;                   // 1 on the first call, 2 on the second
}

int main(void) {
    int first = next();         // a separate statement: runs first
    int second = next();        // runs second, guaranteed
    printf("first: %d  second: %d\\n", first, second);
    printf("difference: %d\\n", second - first);
    return 0;
}
`, note: 'next has a side effect: each call increases its static counter. Because the two calls are in separate statements, their order is fixed, and the difference is always 1. Written as next() - next() in one expression, the order of the calls would be unspecified (see the debug challenge).' },
    internals: [
      '**Any order.** Function arguments and the operands of +, -, * and most other operators may be evaluated in any order.',
      '**Fixed order.** The operators that DO fix an order are &&, ||, the comma operator, and ?: (the condition first).',
      '**gcc\'s pick.** gcc on x86-64 happens to call the left operand of next() - next() first, giving 1 - 2 = -1. Another compiler, version or optimization level may choose differently, and none of them is wrong.',
      '**Still bounded.** Unspecified is not undefined. Both calls run, each exactly once, and the result is one of the allowed outcomes (here -1 or 1). Under UB there would be no allowed outcomes at all.',
    ],
    experiments: [
      'Example 1: `int d = printf("A") + printf("B");` sets d to 2 (each call returns 1). Whether AB or BA is printed is unspecified.',
      'Example 2: `int a = next(); int b = next(); int d = a - b;` always gives -1. The first statement finishes before the second starts.',
      'Example 3: `if (n != 0 && 10 / n > 1)` is safe even when n is 0. && fixes the order: the left side runs first, and the right side runs only if the left is true.',
    ],
    debug: { brief: 'The program wants first-call minus second-call, which is -1. With gcc it prints -1, but a reviewer says the result is not guaranteed. Why?', code: `#include <stdio.h>

int next(void) {
    static int n = 0;
    n = n + 1;
    return n;
}

int main(void) {
    int diff = next() - next();
    printf("difference: %d\\n", diff);
    return 0;
}
`, hint: 'Does C say which operand of - is evaluated first?', rootCause: 'The order of evaluation of the two operands of - is unspecified. gcc happens to call the left one first (1 - 2 = -1); a compiler that calls the right one first computes 2 - 1 = 1. Both are allowed.', fix: 'Fix the order with separate statements: int a = next(); int b = next(); int diff = a - b;' },
    quiz: [
      { q: 'What is guaranteed about this line?', code: `int d = printf("A") + printf("B");`, options: ['d is 2, but whether AB or BA is printed is unspecified', 'It always prints AB', 'It is undefined behavior', 'It always prints BA'], answer: 0, explain: 'Each printf returns 1, so the sum is 2. The order of the two calls is an unspecified choice between allowed outcomes, not UB.' },
      { q: 'How does unspecified behavior differ from undefined behavior?', options: ['Unspecified: one of several allowed outcomes. Undefined: no requirements at all', 'They are two names for the same thing', 'Unspecified programs do not compile', 'Undefined behavior must be documented by the compiler'], answer: 0, explain: 'An unspecified choice still produces a valid result from a known set. UB removes every guarantee.' },
      { q: 'Which operator guarantees that its left operand is evaluated first?', options: ['&&', '+', '*', '=='], answer: 0, explain: '&& (like || and the comma operator) evaluates the left side first and may skip the right side. +, * and == leave the order unspecified.' },
      { q: 'With next() returning 1, then 2, then 3…, which statements always give diff == -1?', options: ['int a = next(); int b = next(); int diff = a - b;', 'int diff = next() - next();', 'int diff = -(next() - next());', 'int diff = next() + (-next());'], answer: 0, explain: 'Only separate statements fix the order. In the others the two calls are operands of one expression, so their order is unspecified.' },
    ],
    practical: { task: 'The order of evaluation of the two operands of + is which kind of behavior? (undefined / unspecified / implementation-defined)', accept: ['unspecified', 'unspecified behavior', 'unspecified behaviour'], hint: 'Both calls run; only the order is open, and it need not be documented.', explain: 'It is unspecified: any order is allowed and the compiler does not have to say which it uses.' },
  }),

  L({
    id: 'm3-ub.3', title: 'Implementation-defined choice',
    summary: 'Implementation-defined behavior is a choice each compiler and platform must make and document.',
    prerequisites: ['m3-ub.2'],
    intro: [
      '**Implementation-defined behavior** is a choice the standard leaves to the **implementation**: the compiler, C library and platform together. One condition: **the choice must be documented**. It is a house rule, written down, and the same every time on that platform.',
      'Examples: the size of long (8 bytes with gcc on x86-64 Linux, 4 on 64-bit Windows). Whether plain char is signed (signed on x86-64, unsigned on 64-bit ARM Linux). The result of right-shifting a negative number. The result of converting a value too large for a signed type into it.',
      'Code that relies on such a choice works where it was tested and may give a different answer elsewhere. Portable code avoids the dependency or checks it explicitly, with sizeof or the macros in <limits.h>. CHAR_MIN, for example, is negative exactly when plain char is signed.',
    ],
    terms: [
      { term: 'Implementation', meaning: 'A particular compiler, C library and platform, such as gcc with glibc on x86-64 Linux.' },
      { term: 'Implementation-defined behavior', meaning: 'A choice the implementation must make and document, then apply consistently.' },
      { term: 'CHAR_MIN', meaning: 'Macro in <limits.h>: the smallest value of plain char. Negative if char is signed, 0 if unsigned.' },
    ],
    program: { code: `#include <stdio.h>
#include <limits.h>

int main(void) {
    printf("sizeof(int): %zu\\n", sizeof(int));
    printf("sizeof(long): %zu\\n", sizeof(long));
    printf("char is %s\\n", CHAR_MIN < 0 ? "signed" : "unsigned");
    printf("-7 >> 1 = %d\\n", -7 >> 1);
    return 0;
}
`, note: 'Every line prints a documented choice of gcc on x86-64 Linux: int is 4 bytes, long is 8, plain char is signed, and >> on a negative int shifts in copies of the sign bit (-7 >> 1 is -4). The same program on another platform may print other, equally correct values.' },
    internals: [
      '**Documented.** gcc lists its choices in its manual, in the chapter "C Implementation-Defined Behavior". It states that >> on a negative signed number is an arithmetic shift (the sign bit is copied in), and that converting an out-of-range value to a signed type reduces it modulo 2^N.',
      '**Fixed by the ABI.** Many sizes come from the platform\'s ABI, not the compiler alone. x86-64 Linux uses LP64 (long and pointers are 8 bytes); 64-bit Windows uses LLP64 (long stays 4 bytes).',
      '**Versus defined.** -7 / 2 is -3 on every C99-or-later compiler, because the standard requires division to round toward zero. Only -7 >> 1 is left to the implementation.',
    ],
    experiments: [
      'Example 1: `printf("%zu\\n", sizeof(long));` prints `8` with gcc on x86-64 Linux, but `4` with a compiler for 64-bit Windows. Both follow the standard; each documents its choice.',
      'Example 2: `char c = (char)200; printf("%d\\n", c);` prints `-56` on x86-64 Linux, where char is signed and 200 is reduced modulo 256. On 64-bit ARM Linux, where char is unsigned, it prints `200`.',
      'Example 3: `printf("%d\\n", -7 >> 1);` prints `-4` with gcc on x86-64: the shift copies the sign bit. The standard leaves this result implementation-defined. For a portable result, divide instead (-7 / 2 is -3 everywhere).',
    ],
    debug: { brief: 'A program stores a file size of 3000000000 bytes in an int and prints a negative number on x86-64 Linux.', code: `#include <stdio.h>

int main(void) {
    long big = 3000000000;
    int copy = big;
    printf("copy: %d\\n", copy);
    return 0;
}
`, hint: 'What is the largest value an int can hold on this platform?', rootCause: 'An int holds at most 2147483647. Converting a larger long to int is implementation-defined; gcc documents that it reduces the value modulo 2^32, so 3000000000 becomes -1294967296. Another compiler may document a different result.', fix: 'Keep the value in a type wide enough for it: long copy = big; and print it with %ld.' },
    quiz: [
      { q: 'The size of long is…', options: ['implementation-defined', 'undefined', 'unspecified', 'always 8'], answer: 0, explain: 'Each platform documents it: 8 on x86-64 Linux, 4 on 64-bit Windows.' },
      { q: 'With gcc on x86-64 Linux, what does this print?', code: `printf("%d\\n", -7 >> 1);`, options: ['-4', '-3', '2147483644', 'Undefined'], answer: 0, explain: 'Right-shifting a negative int is implementation-defined; gcc documents an arithmetic shift, which rounds toward minus infinity: -4. -3 is what -7 / 2 gives.' },
      { q: 'What is the key difference between implementation-defined and unspecified behavior?', options: ['Implementation-defined choices must be documented', 'Implementation-defined behavior has no requirements at all', 'Unspecified behavior is always an error', 'There is no difference'], answer: 0, explain: 'Both allow a choice, but an implementation-defined choice must be documented and applied consistently. An unspecified choice need not be documented.' },
      { q: 'With gcc on x86-64 Linux, what does this print?', code: `char c = (char)200;\nprintf("%d\\n", c);`, options: ['-56', '200', '56', 'Undefined'], answer: 0, explain: 'Plain char is signed on x86-64 Linux, and gcc reduces 200 modulo 256 to -56. Where char is unsigned (64-bit ARM Linux) it prints 200.' },
    ],
    practical: { task: 'Whether plain char is signed or unsigned is which kind of behavior? (undefined / unspecified / implementation-defined)', accept: ['implementation-defined', 'implementation defined', 'implementation-defined behavior', 'implementation-defined behaviour'], hint: 'Each platform picks one and documents it.', explain: 'It is implementation-defined: signed on x86-64 Linux with gcc, unsigned on 64-bit ARM Linux.' },
  }),
];
