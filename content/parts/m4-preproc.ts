import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 4, status: 'ready' });
const C = String.raw;

// m4-preproc split into three one-idea parts. Tool output quoted here was captured on x86-64 Ubuntu 24.04
// with gcc 13.3.0 (Ubuntu 13.3.0-6ubuntu2~24.04.2) and glibc 2.39; line counts differ with other versions.
export const parts: Lesson[] = [
  L({
    id: 'm4-preproc.1', title: 'Include expansion',
    summary: '#include is replaced by the whole text of the named header before the compiler sees the file.',
    prerequisites: ['m4-tu'],
    intro: [
      "Before the compiler reads a single line of C, the **preprocessor** rewrites the file. It obeys the lines that start with `#`, called **directives**. It works on text, not on C meaning: it knows nothing about types or variables. **gcc -E** stops after this stage and prints the result.",
      "**#include is copy-paste.** `#include <stdio.h>` is replaced by the entire contents of the **header** stdio.h. That is how the declaration of printf reaches your program. Headers may include other headers, and those are pasted in too, so one line can become hundreds.",
      "Angle brackets search the system directories, such as `/usr/include`. Quotes, as in `#include \"util.h\"`, search the directory of the including file first, then the system directories. If the file is found nowhere, gcc stops with `fatal error: util.h: No such file or directory`.",
      "In gcc -E output, a **linemarker** line records which file and line the following text came from.",
    ],
    terms: [
      { term: 'Preprocessor', meaning: 'The first stage of compilation. Executes # directives and produces plain C text (gcc -E shows it).' },
      { term: 'Directive', meaning: 'A line starting with #, such as #include or #define.' },
      { term: 'Header', meaning: 'A file of declarations and macros meant to be pasted in with #include, usually ending in .h.' },
      { term: 'gcc -E', meaning: 'Runs only the preprocessor and prints its output. Add -P to leave out the linemarkers.' },
      { term: 'Linemarker', meaning: 'A line such as # 1 "/usr/include/stdio.h" 1 3 4 in gcc -E output: which file and line the following text came from.' },
    ],
    program: {
      code: C`#include <stdio.h>     /* declares printf */
#include <limits.h>    /* defines CHAR_BIT, INT_MAX and other limits */

int main(void) {
    printf("CHAR_BIT = %d\n", CHAR_BIT);
    printf("INT_MAX  = %d\n", INT_MAX);
    return 0;
}
`,
      note: 'Neither CHAR_BIT nor INT_MAX is written anywhere in this file: both arrive with the text that #include <limits.h> pastes in. printf\'s declaration arrives the same way from stdio.h. Delete the limits.h line and the program no longer compiles (see the debug exercise).',
    },
    internals: [
      "**Paste.** The preprocessor replaces the `#include` line with the header's text and keeps going, so the directives inside the header run too. With gcc 13.3 on x86-64 Ubuntu, `gcc -H -fsyntax-only` on this program lists 35 header openings: stdio.h pulls in features.h, stddef.h, stdarg.h, bits/types.h and many more.",
      "**Mark.** gcc -E marks every change of file with a **linemarker**, for example `# 1 \"/usr/include/stdc-predef.h\" 1 3 4`. An error inside a header can then be reported with the header's own name and line. `gcc -E -P` leaves the linemarkers out.",
      "**Hand over.** At the end of the -E output this program's main reads `printf(\"INT_MAX  = %d\\n\", 0x7fffffff);`. By then INT_MAX has also been replaced (the next part explains how). This text is all the compiler receives.",
      "**Language mode.** The size of the pasted text depends on it. For a two-line hello.c (only `#include <stdio.h>` and a main that calls printf), gcc 13.3 printed 543 lines with `-std=c17` and 815 with the default gnu17, because stdio.h declares extra GNU functions in GNU mode. `gcc -M` prints the headers as Make dependencies.",
    ],
    experiments: [
      'Example 1: a file whose first line is `#include <stdio.h>` and that calls `printf("hi\\n");`. After `gcc -std=c17 -E -P` the output is 217 lines (gcc 13.3, glibc 2.39). First come 216 lines of declarations from stdio.h and the headers it includes, such as `extern int printf (const char *__restrict __format, ...);`. Then your main, one line, unchanged.',
      'Example 2: `#include "mine.h"` when no mine.h exists. gcc stops at once: `fatal error: mine.h: No such file or directory`. Nothing is compiled: the preprocessor runs first and cannot finish.',
      'Example 3: this program with `gcc -std=c17 -E -P`. The last lines are main with `CHAR_BIT` replaced by `8` and `INT_MAX` by `0x7fffffff`. The compiler never sees the names, only the numbers the header supplied.',
      'Run `gcc -H -fsyntax-only` on the program and count the dots. Each extra dot is a header included by the header above it.',
    ],
    debug: {
      brief: 'This program does not compile. gcc reports `error: \'INT_MAX\' undeclared (first use in this function)`. Why, when every Linux system has INT_MAX?',
      code: C`#include <stdio.h>

int main(void) {
    printf("largest int: %d\n", INT_MAX);
    return 0;
}
`,
      hint: 'Which header defines INT_MAX? Is it pasted into this file?',
      rootCause: 'INT_MAX is defined in <limits.h>, and this file only includes <stdio.h>. A name is known only if its definition is in the text the compiler receives. gcc 13.3 even adds a note: "\'INT_MAX\' is defined in header \'<limits.h>\'; did you forget to \'#include <limits.h>\'?"',
      fix: 'Add #include <limits.h> at the top of the file.',
    },
    quiz: [
      { q: 'What does the preprocessor do with the line `#include <stdio.h>`?', options: ['Replaces it with the whole text of stdio.h', 'Links the program with the C library', 'Loads stdio.h when the program starts', 'Checks that printf is called correctly'], answer: 0, explain: 'Including is text pasting. Linking with the C library is a separate, later step.' },
      { q: 'Where does gcc look first for `#include "util.h"`?', options: ['The directory of the file that contains the #include', '/usr/include only', 'The directory of the gcc program', 'The home directory'], answer: 0, explain: 'Quotes search the including file\'s directory first, then any -iquote/-I directories, then the system directories.' },
      { q: 'What does `gcc -E prog.c` produce?', options: ['The preprocessed C text, printed to the terminal', 'An object file prog.o', 'Assembly language', 'A running program'], answer: 0, explain: '-E stops after the preprocessor. -S would stop after compiling to assembly, -c after assembling.' },
      { q: 'With gcc 13.3 on x86-64 Linux, what does `INT_MAX` in this lesson\'s program look like in the `gcc -E -P` output?', options: ['0x7fffffff', 'INT_MAX', '#include <limits.h>', 'limits.INT_MAX'], answer: 0, explain: 'The header defines INT_MAX in terms of gcc\'s own __INT_MAX__, which expands to 0x7fffffff (2147483647).' },
    ],
    practical: { task: 'Run the program. What value does it print for CHAR_BIT?', accept: ['8', 'char_bit = 8', 'char_bit=8'], hint: 'CHAR_BIT is the number of bits in a byte.', explain: 'On x86-64 Linux (and practically every modern system) a byte has 8 bits; limits.h says so with #define CHAR_BIT 8.' },
  }),

  L({
    id: 'm4-preproc.2', title: 'Macros',
    summary: '#define makes a macro: later uses of its name are replaced by its text, purely as text.',
    prerequisites: ['m4-preproc.1'],
    intro: [
      "`#define` creates a **macro**: a find-and-replace rule. An **object-like macro** such as `#define PORTS 48` makes the preprocessor replace every later token `PORTS` with `48`. A **token** is one word, number or symbol, so `PORTSX` is a different token and is left alone.",
      "A **function-like macro** takes arguments. With `#define SQUARE(x) ((x) * (x))`, the text `SQUARE(side + 1)` becomes `((side + 1) * (side + 1))`. **The argument is pasted in as text, not computed first.** So careful macros put parentheses around every parameter and around the whole body. The debug exercise shows what goes wrong without them.",
      "Because the text is pasted wherever the parameter appears, an argument can run more than once. With `#define MAX(a, b) ((a) > (b) ? (a) : (b))`, `MAX(next_id(), 5)` contains `next_id()` twice. If the first comparison is true, the function is called a second time. A real function evaluates each argument exactly once.",
      "One operator works only inside macros: **stringizing (#)**. `#x` turns the argument into a string literal.",
    ],
    terms: [
      { term: 'Macro', meaning: 'A name defined with #define. The preprocessor replaces its uses with the macro\'s text.' },
      { term: 'Object-like macro', meaning: '#define NAME replacement: every later NAME token is replaced.' },
      { term: 'Function-like macro', meaning: '#define NAME(params) replacement: NAME(args) is replaced, each parameter by its argument\'s text.' },
      { term: 'Token', meaning: 'The smallest unit the preprocessor sees: an identifier, a number, a string literal or a symbol such as + or (.' },
      { term: 'Stringizing (#)', meaning: 'Inside a function-like macro, #x turns the argument into a string literal: with #define STR(x) #x, STR(PORTS) gives "PORTS".' },
    ],
    lab: { id: 'm4-cpp', props: { preset: 'macros' }, caption: 'A model of the preprocessor, checked against real gcc -E output. Step line by line: watch each #define enter the macro table and each use get replaced. Compare SQUARE(1+2) with the unparenthesised macro, then edit the source yourself.' },
    program: {
      code: C`#include <stdio.h>

#define PORTS 48                        /* object-like: a named constant */
#define SQUARE(x) ((x) * (x))           /* function-like, fully parenthesised */
#define MAX(a, b) ((a) > (b) ? (a) : (b))

static int calls = 0;
static int next_id(void) { calls++; return calls * 10; }

int main(void) {
    int side = 3;
    printf("PORTS = %d\n", PORTS);
    printf("SQUARE(side + 1) = %d\n", SQUARE(side + 1));
    int m = MAX(next_id(), 5);          /* next_id() is pasted in twice */
    printf("m = %d, next_id called %d times\n", m, calls);
    return 0;
}
`,
      note: 'Watch the MAX line. After expansion it reads ((next_id()) > (5) ? (next_id()) : (5)). The first call returns 10, which is greater than 5, so the second copy runs too and returns 20. m is 20, not 10, and calls is 2. This is well defined (the ?: operator finishes its test before it picks a branch), but it is rarely what the author meant.',
    },
    internals: [
      "**Replace.** `gcc -std=c17 -E -P` on this program shows what the compiler really receives: `printf(\"PORTS = %d\\n\", 48);`, `printf(\"SQUARE(side + 1) = %d\\n\", ((side + 1) * (side + 1)));` and `int m = ((next_id()) > (5) ? (next_id()) : (5));`. The macro names are gone. Text inside string literals is never replaced, so the label \"PORTS = \" stays as written.",
      "**Rescan.** After a replacement the preprocessor **rescans** the result, so a macro may use other macros. A macro is not expanded again inside its own expansion, which stops infinite loops: `#define x x + 1` turns `x` into `x + 1` once and stops.",
      "**Expand arguments.** Each argument of a function-like macro is fully macro-expanded before it is substituted. The exception is a parameter used with `#` (stringizing) or `##` (token pasting): those see the argument's original spelling. So with `#define STR(x) #x`, `STR(PORTS)` gives `\"PORTS\"`, not `\"48\"`.",
      "**Avoid the traps.** Where you can, use a `static inline` function for computations and an `enum` or `const` object for constants.",
    ],
    experiments: [
      'Example 1: `#define PORTS 48` then `int n = PORTS * 2;` becomes `int n = 48 * 2;`, so n is 96. A variable named `PORTSX` is untouched: it is a different token.',
      'Example 2: with `#define DOUBLE(x) x + x`, the expression `3 * DOUBLE(2)` becomes `3 * 2 + 2`: 8, not 12. With the body `((x) + (x))` it becomes `3 * ((2) + (2))`: 12.',
      'Example 3: with `#define MAX(a, b) ((a) > (b) ? (a) : (b))` and `static int tick(void) { return ++n; }` (n starts at 0), `int m = MAX(tick(), 0);` gives m = 2 and n = 2. tick() runs once in the test (returns 1, greater than 0) and again in the chosen branch (returns 2).',
      'In the program, change MAX(next_id(), 5) to MAX(next_id(), 50). Predict both numbers before you run it.',
    ],
    debug: {
      brief: 'A square and a buffer size are both wrong, but no warning appears. Run it and compare each result with what the author meant: 16 for SQUARE(side + 1) and 160 for 2 * BUFFER_BYTES.',
      code: C`#include <stdio.h>

#define SQUARE(x) x * x            /* looks fine... */
#define BUFFER_BYTES 64 + 16       /* payload + header */

int main(void) {
    int side = 3;
    printf("SQUARE(side)     = %d\n", SQUARE(side));
    printf("SQUARE(side + 1) = %d\n", SQUARE(side + 1));
    printf("2 * BUFFER_BYTES = %d\n", 2 * BUFFER_BYTES);
    return 0;
}
`,
      hint: 'Expand each macro by hand, exactly as text, then apply C precedence. gcc -E -P shows the expanded lines.',
      rootCause: 'Macros substitute text, not values. gcc -E -P shows `side + 1 * side + 1` (3 + 3 + 1 = 7, not 16) and `2 * 64 + 16` (144, not 160). Multiplication binds tighter than addition, so the missing parentheses change the meaning.',
      fix: 'Parenthesise every parameter and the whole body: #define SQUARE(x) ((x) * (x)) and #define BUFFER_BYTES (64 + 16).',
    },
    quiz: [
      { q: 'With `#define DOUBLE(x) x + x`, what is `3 * DOUBLE(2)`?', options: ['8', '12', '6', 'It does not compile'], answer: 0, explain: 'It expands to 3 * 2 + 2 = 8. With ((x) + (x)) it would be 12.' },
      { q: 'What does this print?', code: C`#define MAX(a, b) ((a) > (b) ? (a) : (b))
static int n = 0;
static int tick(void) { return ++n; }
/* in main: */
int m = MAX(tick(), 0);
printf("%d %d\n", m, n);`, options: ['2 2', '1 1', '1 2', '2 1'], answer: 0, explain: 'The expansion contains tick() twice. The test calls it (1 > 0 is true), then the chosen branch calls it again and returns 2. n has been incremented twice.' },
      { q: 'With `#define PORTS 48` and `#define STR(x) #x`, what string does `STR(PORTS)` give?', options: ['"PORTS"', '"48"', '48', 'PORTS'], answer: 0, explain: 'An argument used with # is not macro-expanded first: its original spelling is turned into a string literal.' },
      { q: 'After `#define PORTS 48`, what happens to the line `int PORTSX = 1;`?', options: ['Nothing: PORTSX is a different token', 'It becomes int 48X = 1;', 'It does not compile', 'PORTSX becomes 48'], answer: 0, explain: 'The preprocessor replaces whole tokens. PORTSX is one identifier, not PORTS followed by X.' },
    ],
    practical: { task: 'In the program, change MAX(next_id(), 5) to MAX(next_id(), 50) and run. How many times is next_id called now?', accept: ['1', 'once', 'one', '1 times'], hint: 'The first call returns 10. Is 10 greater than 50?', explain: 'The test is false, so the ?: picks (50) and the second copy of next_id() never runs: m = 50 and calls = 1.' },
  }),

  L({
    id: 'm4-preproc.3', title: 'Header guards',
    summary: 'An include guard makes a header\'s contents count only once, however many times it is included.',
    prerequisites: ['m4-preproc.2'],
    intro: [
      "A header often gets included twice in one translation unit by accident. main.c includes point.h and also shape.h, and shape.h includes point.h itself. Both copies are pasted in, and a struct defined twice is an error in C17: `error: redefinition of 'struct point'`.",
      "An **include guard** prevents this. It works like a \"visited\" stamp. The header starts with `#ifndef POINT_H` (\"if POINT_H is not defined\") and `#define POINT_H`, and ends with `#endif`. The first time, POINT_H is not defined, so the body is kept and POINT_H gets defined. The second time, POINT_H exists, so everything up to `#endif` is skipped. **The guard macro is the stamp: once defined, the body is skipped for the rest of the translation unit.**",
      "The pair **#ifndef / #endif** keeps its lines only when a macro is not defined; **#ifdef** is the opposite test. Many compilers, gcc included, also accept **#pragma once** at the top of a header for the same purpose, but it is not ISO C.",
      "This lesson's program is a single file, so it cannot include a real second file. Instead it writes the header's text out twice, guard and all, exactly as two `#include \"point.h\"` lines would paste it. The preprocessor treats both cases the same way.",
    ],
    terms: [
      { term: 'Include guard', meaning: '#ifndef X / #define X ... #endif around a header\'s contents, so they are used only once per translation unit.' },
      { term: '#ifndef / #endif', meaning: 'Keeps the lines in between only if the macro is not defined.' },
      { term: '#ifdef', meaning: 'Keeps the lines up to #endif only if the macro is defined.' },
      { term: '#pragma once', meaning: 'A widely supported compiler extension (gcc has it) with the same purpose as an include guard. Not part of ISO C.' },
    ],
    program: {
      code: C`#include <stdio.h>

/* One file, so the header text is written out twice, as two #include lines would paste it. */
/* ---- point.h, first copy ---- */
#ifndef POINT_H
#define POINT_H
struct point { int x, y; };
#endif

/* ---- point.h, second copy: POINT_H is already defined, so all of it is skipped ---- */
#ifndef POINT_H
#define POINT_H
struct point { int x, y; };
#endif

int main(void) {
    struct point p = { 3, 4 };
    printf("p = (%d, %d)\n", p.x, p.y);
#ifdef POINT_H
    printf("POINT_H is defined\n");
#endif
    return 0;
}
`,
      note: 'The two guarded blocks are the same text. The first defines POINT_H and struct point; the second is skipped completely, so the compiler sees struct point once and the program compiles. The #ifdef in main shows the guard macro is still defined below the header.',
    },
    internals: [
      "**First pass.** Macros live for the whole translation unit. Once `#define POINT_H` has run, every later `#ifndef POINT_H` in the same .c file, and in everything it includes, is false. `gcc -std=c17 -E -P` on this program contains `struct point { int x, y; };` exactly once.",
      "**Next file.** Guards do not work across translation units. Each .c file is preprocessed separately and starts with no macros of its own, so main.c and util.c each get one copy of point.h. That is fine for declarations and type definitions. It is also why a header must not define variables: every .c file including it would define them, and the link would fail.",
      "**Naming.** The guard name must be unique across the project, so real headers use names like glibc's `_STDIO_H` or a project prefix such as `MYPROJ_POINT_H`. Names beginning with an underscore and a capital letter are reserved for the implementation, so in your own headers prefer `PROJECT_POINT_H`.",
      "**Shortcut.** gcc remembers headers whose whole text is inside a guard and does not even reopen them the second time.",
    ],
    experiments: [
      'Example 1: real files, gcc 13.3. point.h holds only `struct point { int x, y; };`, shape.h starts with `#include "point.h"`, and main.c includes point.h and then shape.h. `gcc -std=c17 -c main.c` fails with `point.h:1:8: error: redefinition of \'struct point\'`. Before it comes `In file included from shape.h:1, from main.c:3:`; after it, a note that it was originally defined there through main.c:2.',
      'Example 2: the same files with point.h wrapped in `#ifndef POINT_H` / `#define POINT_H` / `#endif`. main.c compiles, and its `gcc -E -P` output contains `struct point {` once.',
      'Example 3: point.h starting with `#pragma once` instead of a guard. gcc 13.3 compiles main.c too, with no warning even under -Wpedantic. Same effect, but an extension, not ISO C.',
      'In the program, delete the #ifndef/#define/#endif lines around the second copy only and compile. The first copy\'s guard cannot protect an unguarded second copy.',
    ],
    debug: {
      brief: 'This program does not compile: gcc reports `error: redefinition of \'struct point\'` on line 10, although both copies have a guard. Find the typo.',
      code: C`#include <stdio.h>

#ifndef POINT_H
#define PIONT_H
struct point { int x, y; };
#endif

#ifndef POINT_H
#define PIONT_H
struct point { int x, y; };
#endif

int main(void) {
    struct point p = { 3, 4 };
    printf("%d %d\n", p.x, p.y);
    return 0;
}
`,
      hint: 'Compare the name tested by #ifndef with the name created by #define.',
      rootCause: 'The guard tests POINT_H but defines PIONT_H. POINT_H is never defined, so the second #ifndef POINT_H is still true and struct point is defined a second time.',
      fix: 'Use the same name on both lines: #ifndef POINT_H / #define POINT_H.',
    },
    quiz: [
      { q: 'point.h has an include guard. main.c includes it twice. How many times does its content appear in main.c\'s translation unit?', options: ['Once', 'Twice', 'Zero', 'Once for every function that uses it'], answer: 0, explain: 'The second #include sees the guard macro already defined and skips the body.' },
      { q: 'util.c and main.c both include point.h, which has an include guard. Which is true?', options: ['Each file gets one copy: macros do not carry over from one translation unit to another', 'Only the first file compiled gets the header', 'Neither gets it: the guard blocks both', 'The guard makes the linker merge the copies'], answer: 0, explain: 'Every .c file is preprocessed on its own, starting with no project macros defined.' },
      { q: 'A guard reads `#ifndef NET_H` / `#define NET_H_` / ... / `#endif`. What happens when the header is included twice and defines a struct?', options: ['error: redefinition of the struct, because NET_H is never defined', 'It works: the trailing _ is ignored', 'The second copy is skipped', 'The preprocessor reports a missing #endif'], answer: 0, explain: 'The #define creates a different name, so the test #ifndef NET_H stays true every time.' },
      { q: 'Which statement about `#pragma once` is true?', options: ['gcc supports it, but it is not part of ISO C', 'It is required by C17', 'It only works for system headers', 'It makes a header be included in every .c file'], answer: 0, explain: 'It is a common compiler extension. Include guards are the portable, standard method.' },
    ],
    practical: { task: 'How many definitions of struct point does the compiler see after preprocessing this program?', accept: ['1', 'one', 'once'], hint: 'The second copy is inside a false #ifndef.', explain: 'Only the first copy survives preprocessing; gcc -E -P on the program contains struct point { exactly once.' },
  }),
];
