import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 6, status: 'ready' });

// m6-math split into three one-idea lessons: the functions math.h offers, the IEEE 754 special values and how
// to test them, and why most math functions need -lm. Every program builds without -lm (the course's sandbox
// does not add it): part 1 uses constant arguments that gcc evaluates at compile time, part 3 avoids libm.
export const parts: Lesson[] = [
  L({
    id: 'm6-math.1', title: 'Math functions',
    summary: '<math.h> declares families of floating-point functions. Each comes in a double, a float and a long double version.',
    prerequisites: ['m6-limits', 'm1-float'],
    intro: [
      'The header math.h declares C\'s floating-point math library. The families: **powers and roots** (`sqrt`, `cbrt`, `pow`, `hypot`), **exponentials and logarithms** (`exp`, `log`, `log10`, `log2`), **trigonometry** (`sin`, `cos`, `tan`, `atan2`), **rounding** (`floor`, `ceil`, `round`, `trunc`), **remainders** (fmod) and **manipulation** (`fabs`, `copysign`, `frexp`, `ldexp`).',
      'Each function takes and returns `double`. The **f / l suffix** names its siblings: `sqrtf` for float, `sqrtl` for long double. Passing an int is fine, because the prototype converts it to double. But integer division happens first: `pow(2, 1/2)` computes `1/2` as the int 0.',
      'The rounding functions differ only in direction. `floor` goes down (toward minus infinity), `ceil` goes up, `trunc` goes toward zero, and `round` goes to the nearest integer: **round half away from zero**. All four return a double holding a whole number. fmod(x, y) gives the remainder, with the sign of x.',
    ],
    terms: [
      { term: 'math.h', meaning: 'The header that declares the floating-point math functions and macros.' },
      { term: 'f / l suffix', meaning: 'sqrtf works on float, sqrtl on long double; plain sqrt works on double.' },
      { term: 'Round half away from zero', meaning: 'round(2.5) is 3 and round(-2.5) is -3.' },
      { term: 'fmod', meaning: 'Floating-point remainder: fmod(x, y) has the sign of x and is smaller in size than y.' },
    ],
    program: { code: `#include <stdio.h>
#include <math.h>

int main(void) {
    printf("sqrt(2)      = %g\\n", sqrt(2.0));
    printf("pow(2, 10)   = %g\\n", pow(2.0, 10.0));
    printf("fabs(-3.5)   = %g\\n", fabs(-3.5));
    printf("floor(2.7)   = %g, ceil(2.1) = %g\\n", floor(2.7), ceil(2.1));
    printf("round(-2.5)  = %g, round(2.5) = %g\\n", round(-2.5), round(2.5));
    printf("fmod(7.5, 2) = %g\\n", fmod(7.5, 2.0));
    printf("floor(-2.7)  = %g\\n", floor(-2.7));
    return 0;
}
`, note: 'Each line calls one function and prints the double it returns with %g. Compare floor(2.7) and floor(-2.7): floor always goes down, so -2.7 becomes -3. round sends halves away from zero. The arguments are constants on purpose: gcc computes these calls while compiling, which keeps the program buildable in this course\'s sandbox (m6-math.3 explains why).' },
    internals: [
      '**Compile.** gcc knows these functions as builtins. With constant arguments it evaluates them at compile time, using the MPFR library for correctly rounded results, and puts only the answer into the program.',
      '**Call.** With variable arguments the call goes to the library at run time. IEEE 754 requires correct rounding only for +, -, ×, ÷, sqrt and fma. For sin, exp, pow and the rest, glibc documents a maximum error in ULPs per function, and different libraries (glibc, musl, macOS) can differ in the last bit.',
      '**Convert.** Details (optional): `lround` and `llround` round like round but return a long or long long, which saves a cast when you need an integer.',
    ],
    experiments: [
      'Example 1: `trunc(-2.7)` is -2 and `floor(-2.7)` is -3. trunc drops the fraction (toward zero); floor goes toward minus infinity. For positive numbers they agree.',
      'Example 2: `fmod(-7.0, 3.0)` is -1. The remainder takes the sign of the first argument, like % on ints.',
      'Example 3: `pow(2.0, 0.5)` is 1.41421, the same as sqrt(2.0). But `pow(2.0, 1/2)` is 1: 1/2 is integer division, giving 0, and anything to the power 0 is 1.',
      'In the program, add a line printing `ceil(-2.1)`. Predict the result before you run it.',
    ],
    debug: {
      brief: 'The program should print the square root of 2, but it prints 1.',
      code: `#include <stdio.h>
#include <math.h>

int main(void) {
    printf("root = %g\\n", pow(2.0, 1/2));   // x to the power one half
    return 0;
}
`,
      hint: 'Both 1 and 2 are int constants. What is 1/2 in integer arithmetic?',
      rootCause: '1/2 is evaluated as integer division before pow is called, giving 0. pow(2.0, 0) is 1. The prototype converts the 0 to 0.0, but the fraction was already lost.',
      fix: 'Write the exponent as a double: `pow(2.0, 0.5)` or `pow(2.0, 1.0 / 2)`. For a square root, `sqrt(2.0)` is clearer.',
    },
    quiz: [
      { q: 'What does printf("%g\\n", round(-2.5)); print?', options: ['-3', '-2', '-2.5', '-3.5'], answer: 0, explain: 'round sends halves away from zero, so -2.5 becomes -3.' },
      { q: 'What does printf("%g\\n", floor(-2.7)); print?', options: ['-3', '-2', '-2.7', '3'], answer: 0, explain: 'floor rounds toward minus infinity, so -2.7 goes down to -3. trunc would give -2.' },
      { q: 'Which function is the float version of sqrt?', options: ['sqrtf', 'fsqrt', 'sqrtl', 'sqrt_float'], answer: 0, explain: 'The f suffix marks the float version; sqrtl is the long double one.' },
      { q: 'What does printf("%g\\n", fmod(-7.0, 3.0)); print?', options: ['-1', '2', '1', '-2'], answer: 0, explain: 'fmod\'s result has the sign of the first argument: -7 = -2 × 3 - 1.' },
    ],
    practical: { task: 'In the program, change floor(-2.7) on the last line to ceil(-2.7) (keep the label) and run. What number does the line now print?', accept: ['-2'], hint: 'ceil rounds up, toward plus infinity.', explain: 'Going up from -2.7 reaches -2 first.' },
  }),

  L({
    id: 'm6-math.2', title: 'Special values',
    summary: 'IEEE 754 doubles include infinity, NaN and a negative zero. math.h has a macro to test for each.',
    prerequisites: ['m6-math.1'],
    intro: [
      'IEEE 754 floating point has **special values**. A nonzero number divided by zero, or a result past DBL_MAX, gives **infinity**: INFINITY in math.h. An operation with no meaningful answer, such as infinity minus infinity, 0/0 or the square root of -1, gives **NaN** ("not a number").',
      '**NaN is unequal to everything, itself included.** `x == x` is false for a NaN, and every `<` or `>` with it is false too, so == can never find one. Use a **classification macro** instead: `isnan(x)`, `isinf(x)`, `isfinite(x)`, `signbit(x)` or `fpclassify(x)`.',
      'There is also a **signed zero**: +0.0 and -0.0. They compare equal, but the sign bit differs, and it shows: `1.0 / -0.0` is minus infinity.',
    ],
    terms: [
      { term: 'NaN', meaning: 'Not a Number: the result of an operation with no meaningful value. Unequal to everything, itself included.' },
      { term: 'INFINITY', meaning: 'Positive infinity as a float constant (math.h). It converts to double infinity.' },
      { term: 'Signed zero', meaning: '+0.0 and -0.0: equal when compared, but 1/-0.0 is -infinity and signbit(-0.0) is nonzero.' },
      { term: 'Classification macro', meaning: 'isnan, isinf, isfinite, signbit, fpclassify: tests on a floating value that work for any floating type.' },
    ],
    lab: { id: 'float', caption: 'Set every exponent bit to 1: with a zero fraction you get infinity, with any other fraction a NaN. Then press 0 and flip only the sign bit to make -0.' },
    program: { realOnly: true, code: `#include <stdio.h>
#include <math.h>

int main(void) {
    double zero = 0.0;
    double inf = 1.0 / zero;                 // nonzero / 0 gives infinity
    double nan = inf - inf;                  // no meaningful answer: NaN
    printf("1/0 = %f, -1/0 = %f\\n", inf, -1.0 / zero);
    printf("isinf(inf) %d, inf == INFINITY %d\\n", isinf(inf) != 0, inf == INFINITY);
    printf("nan == nan %d, isnan(nan) %d\\n", nan == nan, isnan(nan) != 0);
    printf("isfinite(1e308) %d, isfinite(inf) %d\\n", isfinite(1e308) != 0, isfinite(inf) != 0);

    double neg0 = -0.0;
    printf("-0.0 == 0.0 %d, signbit(-0.0) %d\\n", neg0 == 0.0, signbit(neg0) != 0);
    printf("1 / -0.0 = %f\\n", 1.0 / neg0);
    printf("1e308 * 10 = %f\\n", 1e308 * 10.0);   // overflow gives infinity
    return 0;
}
`, note: 'Runs for real (gcc + glibc), because the simulator does not provide isnan, isinf, isfinite, signbit or INFINITY. printf shows infinity as inf. The NaN is never printed: nan == nan is 0, and isnan is the reliable test. The macros return a nonzero int, not necessarily 1, so each is compared with != 0 before printing.' },
    internals: [
      '**Encode.** In a double, an exponent field of all ones marks a special value. A zero fraction means infinity (the sign bit picks + or -); any other fraction means NaN. -0.0 has only the sign bit set.',
      '**Classify.** The classification macros read those bits, so they work even where comparisons fail. x != x is also true only for a NaN, but isnan says what you mean. (Under -ffast-math gcc assumes NaNs never occur and may fold both tests to false.)',
      '**Print.** Details (optional): printf shows a NaN as nan or -nan depending on its sign bit. On x86-64 the NaN produced by inf - inf has its sign bit set, so glibc prints -nan, but the C standard leaves the sign of a NaN unspecified. Never compare printed text to detect a NaN.',
    ],
    experiments: [
      'Example 1: `double z = 0.0; double r = -1.0 / z;` gives minus infinity. `isinf(r)` is nonzero, and so is signbit(r).',
      'Example 2: `double n = 0.0 / z;` is a NaN, so `n > 0`, `n < 0` and `n == 0` are all false. Code that sorts values into "positive / negative / zero" with comparisons puts a NaN in none of them.',
      'Example 3: `double m = 1e308 * 10.0;` overflows to infinity: `isinf(m)` is nonzero and `isfinite(m)` is 0. Floating-point overflow is not undefined; it rounds to infinity.',
      'In your own terminal, print `fpclassify(1e-310) == FP_SUBNORMAL`. 1e-310 is below DBL_MIN, so it is subnormal.',
    ],
    debug: {
      brief: 'No samples arrived, so count is 0. The alarm should not be trusted, yet the program says "average ok" as if all were well.',
      code: `#include <stdio.h>

int main(void) {
    double total = 0.0;
    int count = 0;                      // no samples arrived
    double avg = total / count;         // 0.0 / 0
    if (avg > 100.0)
        printf("ALARM: average too high\\n");
    else
        printf("average ok\\n");
    return 0;
}
`,
      hint: 'What is 0.0 / 0 in IEEE 754, and what does any comparison with it return?',
      rootCause: 'total / count converts count to 0.0 and computes 0.0 / 0.0, which is NaN. Every comparison with a NaN is false, so avg > 100.0 is false and the else branch reports "average ok" for a value that is not a number at all.',
      fix: 'Check the input first: `if (count == 0) { printf("no samples\\n"); }`. Where a NaN can still arrive, test for it explicitly with `isnan(avg)` from <math.h> before comparing.',
    },
    quiz: [
      { q: 'double x = NAN; what does printf("%d %d\\n", x == x, isnan(x) != 0); print?', options: ['0 1', '1 1', '1 0', '0 0'], answer: 0, explain: 'A NaN compares unequal to everything, including itself, so x == x is 0. isnan detects it.' },
      { q: 'With double z = 0.0, what is 1.0 / -z?', options: ['Minus infinity', 'Plus infinity', 'NaN', '0'], answer: 0, explain: '-z is -0.0, and dividing a positive number by -0.0 gives minus infinity.' },
      { q: 'What does printf("%d\\n", -0.0 == 0.0); print?', options: ['1', '0', '-1', 'Undefined'], answer: 0, explain: 'The two zeros compare equal. Only signbit (or dividing by them) tells them apart.' },
      { q: 'Which of these is NaN in IEEE 754 arithmetic?', options: ['INFINITY - INFINITY', '1.0 / 0.0', '1e308 * 10', '-0.0'], answer: 0, explain: 'Infinity minus infinity has no meaningful value. 1.0 / 0.0 and 1e308 * 10 are infinity, and -0.0 is a zero.' },
    ],
    practical: { task: 'double n = INFINITY - INFINITY; what does printf("%d\\n", n == n); print?', accept: ['0'], hint: 'What kind of value is infinity minus infinity?', explain: 'n is a NaN, and a NaN is unequal even to itself, so the comparison is 0.' },
  }),

  L({
    id: 'm6-math.3', title: 'Link libm',
    summary: 'Including math.h declares the functions. On Linux most are defined in libm, which gcc links only when you add -lm.',
    prerequisites: ['m6-math.2'],
    intro: [
      'Two build stages matter here. The **compiler** turns each source file into machine code and needs only **declarations**: `#include <math.h>` tells it that sqrt exists and takes a double. Then, at the **link step**, the linker connects each call to the library that **defines** the function.',
      'On Linux most math.h functions live in a separate library, **libm**, and gcc does not link it by default. A program calling `sqrt(x)` on a variable compiles fine, then fails to link: "undefined reference to `sqrt`". **The header declares; -lm links the definitions.** Add it at the end: `gcc prog.c -o prog -lm`.',
      'Not every call reaches libm. With a constant argument gcc computes `sqrt(2.0)` itself, `fabs` becomes one instruction, and a few functions such as frexp, ldexp, modf and copysign are also in the main C library. This lesson\'s program needs no -lm: it computes its square root itself, with **Newton\'s method**.',
    ],
    terms: [
      { term: 'libm', meaning: 'The math library (libm.so.6 in glibc). Most math.h functions are defined there, not in libc.' },
      { term: 'Link step', meaning: 'The last stage of building, where the linker connects calls to the libraries that define the functions.' },
      { term: '-lm', meaning: 'gcc option: search the library named m (libm.so or libm.a) when linking.' },
      { term: 'Newton\'s method', meaning: 'Improve a guess g for the square root of x with g = (g + x/g) / 2. The correct digits roughly double each step.' },
    ],
    program: { code: `#include <stdio.h>
#include <math.h>

// Square root by Newton's method: g = (g + x/g) / 2. Needs no libm.
double my_sqrt(double x) {
    double g = x > 1 ? x / 2 : 1.0;
    for (int i = 0; i < 60; i++) {
        double next = (g + x / g) / 2;
        if (fabs(next - g) <= 1e-15 * g) return next;   // fabs: inlined by gcc
        g = next;
    }
    return g;
}

int main(void) {
    printf("my_sqrt(2)  = %.17g\\n", my_sqrt(2.0));
    printf("my_sqrt(25) = %g\\n", my_sqrt(25.0));
    printf("hypotenuse(3, 4) = %g\\n", my_sqrt(3.0 * 3.0 + 4.0 * 4.0));
    return 0;
}
`, note: 'This program is built without -lm. fabs needs no library (gcc turns it into an instruction that clears the sign bit), and my_sqrt uses only + and /, so the linker never looks for libm. Step my_sqrt and watch g: 1 → 1.5 → 1.41667 → 1.414215… The result for 2 is 1.4142135623730949, one ULP below the correctly rounded 1.4142135623730951.' },
    internals: [
      '**Library.** glibc ships the math functions in libm.so.6, separate from libc.so.6, for historical reasons (glibc 2.34 merged libpthread and libdl into libc, but not libm). frexp, ldexp, modf, copysign and scalbn are also exported by libc, which is why they link without -lm.',
      '**Link order.** The linker reads its inputs left to right and, for each library, takes only the symbols still undefined at that point. Put -lm after the source and object files: `gcc prog.c -lm` works, while a static library placed before the files that need it can leave the symbol unresolved.',
      '**Optimize.** A missing -lm can hide: built with -O2, gcc inlines the debug program below, computes hypotenuse(3, 4) while compiling and needs no libm, while the -O0 build fails. A release build that links proves nothing about the debug build. Newton\'s method in double precision also shows why libraries use a sqrt instruction: each step rounds twice, and for 2 the iteration settles one ULP below the correctly rounded answer.',
    ],
    experiments: [
      'Example 1: `printf("%g\\n", sqrt(2.0));` builds without -lm, because gcc computes the constant call while compiling. `double x = 2.0; printf("%g\\n", sqrt(x));` built at -O0 without -lm fails with "undefined reference to `sqrt`".',
      'Example 2: `gcc prog.c -o prog -lm` links libm; `gcc prog.c -o prog` does not. Same source file; only the link step changes.',
      'Example 3: my_sqrt(25.0) starts at g = 12.5 and reaches exactly 5 in a few steps: 7.25, 5.349…, 5.0114…, 5.0000130…, 5.',
      'In your own terminal, run `nm -D /lib/x86_64-linux-gnu/libc.so.6 | grep -w frexp` and the same for sqrt. frexp is in libc; sqrt is not.',
    ],
    debug: {
      brief: 'Built with plain gcc prog.c (no -lm), this program does not build: the compiler accepts it, but the linker reports "undefined reference to `sqrt`". The header is included. What is missing?',
      code: `#include <stdio.h>
#include <math.h>

double hypotenuse(double a, double b) {
    return sqrt(a * a + b * b);
}

int main(void) {
    printf("hypotenuse(3, 4) = %g\\n", hypotenuse(3.0, 4.0));
    return 0;
}
`,
      hint: 'Including a header declares a function. Which file defines it?',
      rootCause: '#include <math.h> only gives the compiler the declaration of sqrt. Here sqrt gets a variable argument, so at -O0 gcc emits a real call. The definition is in libm, gcc links only libc by default, and the linker reports "undefined reference to `sqrt`" and "collect2: error: ld returned 1 exit status". The simulator has no link step, so it runs this program; real gcc does not build it.',
      fix: 'Link the math library: `gcc prog.c -o prog -lm`, with -lm after the source files. Built that way, it prints hypotenuse(3, 4) = 5.',
    },
    quiz: [
      { q: 'A program calls sqrt(x) and pow(x, y) on variables and is built with `gcc prog.c` at -O0 (no -lm). What happens?', options: ['Link error: undefined reference to sqrt and pow', 'Compile error: implicit declaration', 'It builds and runs normally', 'It builds but crashes at run time'], answer: 0, explain: 'The header declares the functions, so compilation succeeds; the definitions live in libm, which was not linked.' },
      { q: 'What does #include <math.h> provide?', options: ['Declarations of the functions, and macros', 'The machine code of sqrt', 'An instruction to the linker to add libm', 'Nothing unless -lm is given'], answer: 0, explain: 'A header holds declarations and macros. The definitions are in a library chosen at link time.' },
      { q: 'Which of these builds with gcc at -O0 without -lm?', options: ['printf("%g\\n", sqrt(2.0));', 'double x = 2.0; printf("%g\\n", sqrt(x));', 'double x = 8.0; printf("%g\\n", cbrt(x));', 'double x = 1.0; printf("%g\\n", exp(x));'], answer: 0, explain: 'gcc computes sqrt of a constant while compiling, so no call remains. The others call libm at run time.' },
    ],
    practical: { task: 'Which gcc option must you add to link the math library?', accept: ['-lm', 'lm'], hint: 'It is -l followed by the library name without the "lib" prefix.', explain: '-lm tells the linker to search libm. Put it after your source files: gcc prog.c -o prog -lm.' },
  }),
];
