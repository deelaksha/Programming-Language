import { Lesson } from '../lib/lesson-types';

// Module 4: compilation, linking and executable internals.
// Every tool listing quoted here was captured on x86-64 Ubuntu 24.04 (kernel 7.0.0) with
// gcc 13.3.0 (Ubuntu 13.3.0-6ubuntu2~24.04.2), GNU binutils 2.42 (ld, as, objdump, readelf, nm),
// GNU Make 4.3, gdb 15.1 and glibc 2.39. Addresses and sizes differ with other toolchain versions.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 4, status: 'ready' });
const C = String.raw;

export const module4: Lesson[] = [
  /* ------------------------------------------------------------------ 1 */
  L({
    id: 'm4-tu', title: 'Translation units', level: 'beginner',
    summary: 'The compiler works on one .c file at a time, after its headers have been pasted in. That file is a translation unit.',
    prerequisites: ['m3-first', 'm3-functions', 'm3-linkage'],
    intro: [
      "`gcc main.c util.c -o prog` does not read your whole program at once. It compiles `main.c` alone, then `util.c` alone, and each one becomes an **object file (.o)**. Only at the end does the **linker** join them. The unit the compiler works on is a **translation unit (TU)**: **one source file plus everything its #include lines pulled in**, after the preprocessor has run.",
      "While it compiles a TU, the compiler knows nothing about other files. It only knows what was declared earlier in the same TU. That is why `#include <stdio.h>` must come before a call to `printf`. A header is just a convenient way to paste the same declarations into every TU that needs them.",
      "A **declaration** says that a name exists and what its type is: `int add(int a, int b);`, `extern int counter;`. A **definition** also creates the thing: it gives a function its body or a variable its storage (`int counter = 0;`). A file-scope `int counter;` with no initializer and no `extern` is a **tentative definition**: it becomes a definition, set to 0, if the TU has no other one. Many TUs may declare the same name, but **an external name that is used must be defined exactly once in the whole program**.",
      "**Linkage** decides whether a name in one TU can refer to the same thing in another. Functions and file-scope variables have **external linkage** by default: the linker connects them across files. `static` at file scope gives **internal linkage**: the name is private to its TU, and another file may use it for something else. Local variables have no linkage. TUs are also why big projects rebuild fast: edit one `.c` file and only that TU is recompiled, while the linker reuses the other object files. Make, later in this module, automates exactly that.",
    ],
    terms: [
      { term: 'Translation unit (TU)', meaning: 'One source file plus all the headers it includes, after preprocessing. The compiler translates one TU at a time.' },
      { term: 'Declaration', meaning: 'Gives the compiler a name and its type: int add(int, int); or extern int counter;' },
      { term: 'Definition', meaning: 'A declaration that also creates the object or function: gives it storage or a body.' },
      { term: 'Linkage', meaning: 'Whether the same name in different scopes or TUs means the same object: external, internal (static) or none.' },
      { term: 'External linkage', meaning: 'The name is visible to the linker and usable from other TUs. Default for functions and file-scope variables.' },
      { term: 'Internal linkage', meaning: 'static at file scope: the name is private to its TU.' },
      { term: 'Object file (.o)', meaning: 'The machine code from compiling one TU, still waiting to be linked.' },
      { term: 'Linker', meaning: 'The program (ld) that joins object files and libraries into one executable and connects names across TUs.' },
      { term: 'Tentative definition', meaning: 'A file-scope declaration with no initializer and no extern, such as int x; It becomes a definition (set to 0) if the TU has no other.' },
    ],
    lab: { id: 'm4-cpp', props: { preset: 'guards' }, caption: 'A translation unit is what the compiler sees after #include has pasted the headers in. Step through main.c: watch each #include open another file, and watch the include guard stop point.h from being pasted twice. Remove the guard to see what goes wrong.' },
    program: {
      note: 'This file is one translation unit. Step it and watch next_id (internal linkage, private to this file), created (external linkage) and the static local calls, which keeps its value between calls.',
      code: C`// One translation unit = this file after the preprocessor has run.
#include <stdio.h>

#define START_ID 100           // gone after preprocessing: the compiler sees 100

static int next_id = START_ID; // internal linkage: other .c files cannot see it
int created = 0;               // external linkage: other .c files may say "extern int created;"

int make_id(void);             // a declaration: "this function exists" (defined below)

int main(void) {
    int a = make_id();
    int b = make_id();
    printf("ids %d and %d, created=%d\n", a, b, created);
    return 0;
}

int make_id(void) {            // the definition: the actual code
    static int calls = 0;      // static local: keeps its value between calls
    calls++;
    created = calls;
    return next_id++;
}
`,
    },
    internals: [
      "**Phases.** The C standard describes **eight translation phases**. Phases 1–4 are preprocessing: map the source characters, join lines that end in a backslash, split the text into tokens and remove comments, then run directives (`#include`, `#define`, `#if`) and expand macros. Phases 5–6 handle escape sequences and join adjacent string literals. Phase 7 is the compiler proper: it analyses the tokens as C and translates them. Phase 8 is linking: references to names defined in other TUs are resolved. gcc runs phases 1–7 once per TU (in the programs `cc1` and `as`) and phase 8 once for the whole program (in `ld`).",
      "**Compile alone.** Each TU is compiled alone, so the compiler trusts your declarations. If `main.c` says `int add(int a, int b);` but `util.c` defines `long add(long a, long b)`, neither compile step can notice, and the linker matches only **names**, not types. Such a program has undefined behaviour. The fix is a shared header, included both by the file that defines the function and by the files that call it, so the compiler can check that they agree.",
      "**Link.** Defining the same external variable in two TUs breaks the one-definition rule. With two files that both contain `int counter = 0;`, GNU ld 2.42 says: `/usr/bin/ld: b.o:(.bss+0x0): multiple definition of 'counter'; a.o:(.bss+0x0): first defined here` and `collect2: error: ld returned 1 exit status`. Since gcc 10 the same happens for two tentative definitions `int counter;`, because the default became `-fno-common`. (ld writes an opening backtick before each quoted name; this course shows it as a plain quote.) Make both variables `static` and each file gets its own private counter: the link succeeds, and `nm` shows a lowercase `b` (local) instead of `B` (global).",
      "**Headers.** A header should hold **declarations**: prototypes, `extern` variables, type definitions, macros. It should not define variables or non-inline functions, or every TU that includes it defines them again and the link fails. A header protects itself against being included twice in the same TU with an **include guard** (next lesson).",
    ],
    experiments: [
      'Run the program and predict the two ids before you look. Then change START_ID to 500 and run again.',
      'Remove the line `int make_id(void);` and compile with gcc -Wall. Read the diagnostic: main calls make_id before the compiler has seen any declaration of it.',
      'Make `created` static too. Does this file still compile and run? What would change for another file that wrote `extern int created;`?',
      'In the lab, remove the include guard from point.h and step again. Count how many times struct point is defined in the translation unit.',
    ],
    debug: {
      brief: 'A teammate added a plain `int count;` to a file that already had a private `static int count`. The file no longer compiles. Read the message.',
      realOnly: true,
      code: C`#include <stdio.h>

static int count = 0;          // file A's private counter

void bump(void) { count++; }

int count;                     // added later by a teammate

int main(void) {
    bump();
    printf("count = %d\n", count);
    return 0;
}
`,
      hint: 'The same name is declared twice at file scope in one TU. Do both declarations give it the same linkage?',
      rootCause: "The first declaration gives `count` internal linkage (static). The later `int count;` asks for external linkage for the same name in the same TU, which C forbids. gcc 13 reports: error: non-static declaration of 'count' follows static declaration.",
      fix: 'Decide what the variable is. If it is private to this file, delete the second declaration. If other files must see it, remove static from the first one and put `extern int count;` in a header.',
    },
    quiz: [
      { q: 'gcc main.c util.c -o prog. How many translation units does the compiler translate?', options: ['2', '1', '3: two files plus stdio.h', 'it depends on how many headers there are'], answer: 0, explain: 'One per .c file. Headers are not separate TUs: they are pasted into the TU that includes them.' },
      { q: 'util.c defines `static int helper(void)`. main.c declares `int helper(void);` and calls it. What happens?', options: ['The link fails with an undefined reference to helper', 'It works: static only affects local variables', 'main.c gets a compile error', 'main.c gets its own empty copy of helper'], answer: 0, explain: 'static at file scope gives internal linkage: helper is invisible outside util.c, so the linker finds no external definition for main.c\'s call.' },
      { q: 'Which line belongs in a header that many .c files include?', options: ['extern int counter;', 'int counter = 0;', 'static int counter = 0;', 'int counter;'], answer: 0, explain: 'Only the extern declaration is not a definition. The others would define counter (or, with static, a separate private copy) in every TU that includes the header.' },
    ],
    practical: { task: 'Run the program. What is the value of created that it prints?', accept: ['2', 'two', 'created=2'], hint: 'make_id is called twice, and calls keeps counting.', explain: 'calls is a static local: it survives between calls, so it is 1 after the first call and 2 after the second, and created copies it.' },
    revisitedIn: ['m4-linking', 'm4-make'],
  }),

  /* ------------------------------------------------------------------ 2 */
  L({
    id: 'm4-preproc', title: 'Preprocessing, macros and include guards',
    summary: 'The preprocessor rewrites your source text before compilation: it pastes in headers, replaces macros and drops comments.',
    prerequisites: ['m4-tu'],
    intro: [
      "Before the compiler sees a single line of C, the **preprocessor** rewrites the file. On Linux it is the `cpp` stage of gcc. It obeys the lines that start with `#`, called **directives**, and it works on **tokens** (words, numbers, punctuation), not on C meaning. It knows nothing about types or variables. `gcc -E file.c` shows its output.",
      "`#include <stdio.h>` is replaced by the entire header file. For the small `hello.c` used in this module, `gcc -E` produced 823 lines with gcc's default dialect (gnu17) and 551 lines with `-std=c17`, almost all from stdio.h. Angle brackets search the system directories, such as `/usr/include`. Quotes, as in `#include \"util.h\"`, search the directory of the current file first.",
      "`#define` creates a **macro**, a find-and-replace rule. An **object-like macro** such as `#define PORTS 48` replaces every later `PORTS` token with `48`. A **function-like macro** such as `#define SQUARE(x) ((x) * (x))` takes arguments: `SQUARE(n + 1)` becomes `((n + 1) * (n + 1))`. **The replacement is pure text**, so careful macros put parentheses around every parameter and around the whole body. Two operators work only inside macros: **stringizing (#)** turns an argument into a string literal, and **token pasting (##)** glues two tokens into one. The predefined macros __FILE__, __LINE__ expand to the current file name and line number.",
      "A header included twice in one translation unit, once directly and once through another header, defines its types twice, and the compiler reports a redefinition. An **include guard** prevents that: the header starts with `#ifndef POINT_H` / `#define POINT_H` and ends with `#endif`. The second time, `POINT_H` is already defined, so the whole body is skipped. #pragma once does the same job as a compiler extension. Macros are everywhere in systems code: register offsets and bit masks in drivers, `MIN`/`MAX` helpers, logging wrappers that add the file and line, the kernel's `container_of`.",
    ],
    terms: [
      { term: 'Preprocessor', meaning: 'The first stage of compilation: runs # directives, expands macros, removes comments. gcc -E shows its output.' },
      { term: 'Directive', meaning: 'A line starting with #: #include, #define, #undef, #if, #ifdef, #endif, #error, #pragma.' },
      { term: 'Token', meaning: 'The smallest unit the preprocessor and compiler see: an identifier, number, string literal or punctuator such as + or (.' },
      { term: 'Object-like macro', meaning: '#define NAME replacement: every later NAME token is replaced.' },
      { term: 'Function-like macro', meaning: '#define NAME(params) replacement: NAME(args) is replaced, each parameter by its argument text.' },
      { term: 'Stringizing (#)', meaning: 'Inside a function-like macro, #x turns the argument into a string literal: STR(PORTS) gives "PORTS".' },
      { term: 'Token pasting (##)', meaning: 'Inside a macro, a ## b glues two tokens into one: reg_ ## ctrl gives reg_ctrl.' },
      { term: 'Include guard', meaning: '#ifndef X / #define X ... #endif around a header, so its contents are used once per translation unit.' },
      { term: '#pragma once', meaning: 'A widely supported compiler extension with the same purpose as an include guard. Not part of ISO C.' },
      { term: '__FILE__, __LINE__', meaning: 'Predefined macros: the current file name (a string) and line number (an integer).' },
    ],
    lab: { id: 'm4-cpp', props: { preset: 'macros' }, caption: 'A model of the preprocessor, checked against real gcc -E output. Step line by line: watch each #define enter the macro table and each use get replaced. Compare SQUARE(1+2) with the unparenthesised macro, then edit the source yourself.' },
    program: {
      realOnly: true,
      note: 'Runs with real gcc (the simulator does not support function-like macros). The include guard is shown by pasting the header body twice, as two #include lines would. To see the expanded text on your machine, run gcc -E -P on this file.',
      code: C`#include <stdio.h>

/* ---- what a header "point.h" would contain, pasted twice as two #includes would ---- */
#ifndef POINT_H            /* first time: POINT_H is not defined yet */
#define POINT_H
struct point { int x, y; };
#endif

#ifndef POINT_H            /* second time: POINT_H exists, so everything is skipped */
#define POINT_H
struct point { int x, y; };   /* would be "redefinition of 'struct point'" */
#endif
/* ---------------------------------------------------------------------------------- */

#define PORTS 48                         /* object-like macro: a named constant */
#define SQUARE(x) ((x) * (x))            /* function-like macro, fully parenthesised */
#define STR(x) #x                        /* # turns the argument into a string literal */
#define SHOW(expr) printf("%-18s = %d\n", #expr, (expr))

int main(void) {
    struct point p = { 3, 4 };
    SHOW(PORTS);
    SHOW(SQUARE(p.x + 1));
    SHOW(SQUARE(p.y));
    printf("STR(PORTS) gives \"%s\"\n", STR(PORTS));
    printf("this is %s line %d\n", __FILE__, __LINE__);
    return 0;
}
`,
    },
    internals: [
      "**Scan and rescan.** The preprocessor scans tokens left to right. When it meets the name of an object-like macro it replaces it with the replacement list and **rescans** the result, so macros may use other macros. A macro is never expanded again inside its own expansion, which stops infinite recursion: `#define x x + 1` turns `x` into `x + 1` once and stops.",
      "**Substitute arguments.** A function-like macro's name must be followed by `(`. Each argument is fully macro-expanded first, then substituted for its parameter. The exception is a parameter used with `#` or `##`: it gets the argument's original spelling. That is why `STR(PORTS)` in the program gives the string `\"PORTS\"`, not `\"48\"`. To stringize the value, add a second level: `#define XSTR(x) STR(x)`.",
      "**Two classic bugs.** Textual substitution causes both. **Precedence**: with `#define SQUARE(x) x * x`, `SQUARE(side + 1)` becomes `side + 1 * side + 1`. **Repeated evaluation**: with `#define MAX(a, b) ((a) > (b) ? (a) : (b))`, `MAX(i++, j)` may increment i twice. Parentheses fix the first. Only a real function, such as a `static inline` function, fixes the second, because it evaluates each argument exactly once.",
      "**Include, recursively.** An included header may include others. gcc marks each file change in its output with a **linemarker** such as `# 1 \"/usr/include/stdio.h\" 1 3 4`, so error messages point to the right file and line. `gcc -E -P` leaves them out. `gcc -H` lists every header opened, and `gcc -M` lists them as Make dependencies.",
      "**Guard.** Include guards cost almost nothing: gcc remembers files whose whole content is wrapped in a guard and does not even reopen them the second time. The guard name must be unique across the project, so real headers use names like glibc's `_STDIO_H` or a project prefix such as `MYPROJ_PORTS_H`. Identifiers that begin with an underscore and an uppercase letter are reserved for the implementation, so in your own headers prefer names like `PROJECT_POINT_H`.",
    ],
    experiments: [
      'Remove the parentheses from SQUARE (make it x * x). Predict the value printed for SQUARE(p.x + 1), then run it.',
      'Add `#define XSTR(x) STR(x)` and print XSTR(PORTS). Why does it differ from STR(PORTS)?',
      'Delete the #ifndef/#define/#endif around the second copy of struct point and compile. Read the error.',
      'On your own machine, run `gcc -E -P` on this file and find what the SHOW(...) lines became.',
    ],
    debug: {
      brief: 'A buffer-size calculation and a square are both wrong, but no warning appears. Run it and compare each result with what the author intended.',
      realOnly: true,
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
      rootCause: 'Macros substitute text, not values. gcc -E shows `side + 1 * side + 1` (= 7, not 16) and `2 * 64 + 16` (= 144, not 160). Multiplication binds tighter than addition, so the missing parentheses change the meaning.',
      fix: 'Parenthesise every parameter and the whole body: #define SQUARE(x) ((x) * (x)) and #define BUFFER_BYTES (64 + 16). Better still, use a static inline function for SQUARE and an enum or const for the size.',
    },
    quiz: [
      { q: 'With #define DOUBLE(x) x + x, what is 3 * DOUBLE(2)?', options: ['8', '12', '6', 'a compile error'], answer: 0, explain: 'It expands to 3 * 2 + 2 = 8. With ((x) + (x)) it would be 12.' },
      { q: 'header.h has an include guard. main.c includes it twice. How many times does its content appear in main.c\'s translation unit?', options: ['Once', 'Twice', 'Zero', 'Once per function that uses it'], answer: 0, explain: 'The second #include sees the guard macro already defined and skips the body.' },
      { q: 'An include guard prevents duplicates within one translation unit. Does it stop util.c and main.c from both getting the header?', options: ['No: each TU starts with no macros defined, so each gets one copy', 'Yes: the guard is shared by the whole program', 'Yes, but only with #pragma once', 'Only if the header is in /usr/include'], answer: 0, explain: 'Macros exist only while one TU is being preprocessed. That is why headers must not define variables: every TU would define them.' },
      { q: 'Where does the preprocessor look first for #include "util.h"?', options: ['The directory of the file containing the #include', '/usr/include only', 'The current working directory only', 'The directory of the gcc binary'], answer: 0, explain: 'Quotes search the including file\'s directory first, then the -iquote/-I directories, then the system directories.' },
    ],
    practical: { task: 'Run the program. What value does it print for SQUARE(p.x + 1)?', accept: ['16'], hint: 'p.x is 3, and the macro is fully parenthesised.', explain: '((p.x + 1) * (p.x + 1)) = 4 * 4 = 16.' },
    revisitedIn: ['m4-cond', 'm4-make'],
  }),

  /* ------------------------------------------------------------------ 3 */
  L({
    id: 'm4-cond', title: 'Conditional compilation',
    summary: 'Choose at build time which lines get compiled at all, with #if, #ifdef, #elif and -D.',
    prerequisites: ['m4-preproc'],
    intro: [
      "**Conditional compilation** lets the preprocessor keep or delete whole blocks of source before the compiler sees them. It is an editor with scissors: the cut blocks never reach the compiler. **Code in a false branch is not compiled at all.** It produces no instructions, takes no space in the binary, and need not even be valid C, only valid tokens.",
      "The group #if / #elif / #else / #endif picks one branch. `#if LOG_LEVEL >= 2` keeps its block when the integer expression is non-zero. `#elif` and `#else` add more branches, and every group ends with `#endif`. The pair #ifdef NAME / #ifndef NAME asks only whether a macro is **defined**, whatever its value. Inside `#if`, the operator defined(NAME) gives 1 or 0, so `#if defined(A) && !defined(B)` works. A branch that must never be taken can hold #error, which stops the build with a message.",
      "The macros usually come from the command line. The gcc option -DNAME[=value] defines a macro before the file is read: `gcc -DDEBUG` defines DEBUG as 1, `gcc -DLOG_LEVEL=3` defines it as 3, and `-UNAME` undefines it. The compiler also sets a **predefined macro** for many facts about the target and the language, such as `__x86_64__`, `__linux__`, `__STDC_VERSION__` and `__SIZEOF_LONG__`. A name in `#if` that is not a macro silently counts as 0; -Wundef makes gcc warn about it.",
      "Typical uses: debug-only logging and assertions (`assert` disappears when NDEBUG is defined), code for different CPUs or operating systems, optional features chosen at build time (the Linux kernel's `CONFIG_...` options become macros), and the include guards from the previous lesson.",
    ],
    terms: [
      { term: '#if / #elif / #else / #endif', meaning: 'Keep the first group whose integer condition is non-zero; delete the others.' },
      { term: '#ifdef NAME / #ifndef NAME', meaning: 'Test whether a macro is defined (or not), ignoring its value.' },
      { term: 'defined(NAME)', meaning: 'Operator usable in #if: 1 if NAME is a defined macro, otherwise 0.' },
      { term: '-DNAME[=value]', meaning: 'gcc option that defines a macro before the file is read. -DNAME alone means the value 1.' },
      { term: 'Predefined macro', meaning: 'A macro the compiler defines by itself: __x86_64__, __linux__, __STDC_VERSION__. gcc -dM -E - < /dev/null lists them.' },
      { term: '#error', meaning: 'Stops compilation with a message. Used in branches that must never be taken.' },
      { term: 'NDEBUG', meaning: 'If defined when <assert.h> is included, assert(x) expands to nothing.' },
      { term: '-Wundef', meaning: 'gcc warning for an undefined identifier used in #if, which silently counts as 0.' },
    ],
    lab: { id: 'm4-cpp', props: { preset: 'cond' }, caption: 'Toggle -D options and step through the directives. Each #if pushes a condition onto the stack; lines in a false branch are dropped from the output. Try DEBUG defined as 0 and compare #ifdef with #if.' },
    program: {
      realOnly: true,
      note: 'Real gcc build: the simulator does not evaluate #if. Change LOG_LEVEL to 0, 1 or 3, or uncomment USE_COLOR, and run again: different lines exist in the compiled program.',
      code: C`#include <stdio.h>

#define LOG_LEVEL 2          /* try 0, 1, 2 or 3 (or delete this line and build with -DLOG_LEVEL=3) */
/* #define USE_COLOR */      /* uncomment to take the #ifdef branch */

#ifndef LOG_LEVEL
#define LOG_LEVEL 1          /* default when nobody chose one */
#endif

int main(void) {
#if LOG_LEVEL >= 3
    puts("trace: entering main");
#endif
#if LOG_LEVEL >= 2
    puts("debug: LOG_LEVEL is at least 2");
#elif LOG_LEVEL == 1
    puts("info only");
#else
    /* LOG_LEVEL 0: this branch is empty, so nothing is compiled here */
#endif

#ifdef USE_COLOR
    puts("colour build");
#else
    puts("plain build");
#endif

#if defined(__x86_64__)
    puts("compiled for x86-64");
#elif defined(__aarch64__)
    puts("compiled for 64-bit Arm");
#else
    puts("compiled for some other CPU");
#endif

#if __STDC_VERSION__ >= 201710L
    printf("C standard version macro: %ldL\n", __STDC_VERSION__);
#endif
    return 0;
}
`,
    },
    internals: [
      "**Evaluate.** The preprocessor evaluates `#if` before any C exists. Only integer constants, macros, `defined` and operators are allowed: no variables, no `sizeof`, no casts. **Every identifier still left after macro expansion counts as 0.** So a typo like `#if DEBUGG` is silently false; gcc warns only with `-Wundef` (`warning: \"DEBUGG\" is not defined, evaluates to 0`). Arithmetic is done in the widest integer type (`intmax_t`).",
      "**Stack.** The preprocessor keeps a **stack of conditions**. `#if` pushes, `#elif` and `#else` switch the current group, and `#endif` pops. A group is kept only if every enclosing condition is true. Inside a skipped group, directives are still tracked for nesting but nothing else is evaluated. That is how one file can hold code for compilers that do not even exist on your machine.",
      "**Predefine.** Predefined macros describe the target and the options. On this machine `echo | gcc -dM -E -` prints about 400 of them (401 lines), among them `#define __x86_64__ 1`, `#define __linux__ 1`, `#define __SIZEOF_LONG__ 8`, `#define __BYTE_ORDER__ __ORDER_LITTLE_ENDIAN__` and, with `-std=c17`, `#define __STDC_VERSION__ 201710L`. With `-O2`, Ubuntu's gcc also defines `_FORTIFY_SOURCE 3`. Portable code tests these with `#if`.",
      "**Cost.** Every combination of options is a different program. Code in a branch you never build is never compiled, so it can rot unnoticed. A common alternative for debug logging is a normal `if` on a constant: `if (DEBUG) log(...)`. The compiler still type-checks the call, and the optimiser removes it when DEBUG is 0.",
    ],
    experiments: [
      'Set LOG_LEVEL to 3, then to 0. Which lines appear in the output each time?',
      'Uncomment `#define USE_COLOR`. Then change it to `#define USE_COLOR 0`. Does the output change? Why?',
      'Add `#error "LOG_LEVEL too high"` inside a new `#if LOG_LEVEL > 3` block and set LOG_LEVEL to 4.',
      'In the lab, change the -D LEVEL= value and the -D checkboxes, and watch which #if / #elif group is kept each time.',
    ],
    debug: {
      brief: 'The team "turned debugging off" by setting DEBUG to 0, but the slow table dump still runs in production. Run it.',
      realOnly: true,
      code: C`#include <stdio.h>

#define DEBUG 0            /* "turn debugging off" */

int main(void) {
#ifdef DEBUG
    puts("debug: dumping 4096 table entries...");
#endif
    puts("forwarding started");
    return 0;
}
`,
      hint: '#ifdef does not look at the value of the macro.',
      rootCause: '#ifdef DEBUG only asks whether DEBUG is defined. `#define DEBUG 0` defines it, so the debug block is compiled in and runs.',
      fix: 'Either test the value with #if DEBUG (and define it as 0 or 1 everywhere, compiling with -Wundef to catch typos), or keep #ifdef and remove the #define completely, enabling debugging only with -DDEBUG.',
    },
    quiz: [
      { q: 'No macro named LEVEL exists. What does #if LEVEL == 0 do?', options: ['Takes the branch: LEVEL counts as 0', 'Compile error: LEVEL is undeclared', 'Skips the branch', 'Takes the branch only with -Wundef'], answer: 0, explain: 'Remaining identifiers in #if evaluate to 0, so 0 == 0 is true. -Wundef only adds a warning.' },
      { q: 'gcc -DVERBOSE file.c. What is the value of VERBOSE?', options: ['1', '0', 'empty', 'the string "VERBOSE"'], answer: 0, explain: '-DNAME without =value defines NAME as 1.' },
      { q: 'Code inside a false #if block contains a syntax error. What happens?', options: ['Nothing: the compiler never sees that code', 'A compile error', 'A warning only', 'A link error'], answer: 0, explain: 'The block is removed by the preprocessor. Only its tokens and nested directives must be well formed.' },
    ],
    practical: { task: 'With LOG_LEVEL 2 as given, how many lines does the program print?', accept: ['4', 'four'], hint: 'Count the branches that survive: level checks, colour, CPU, standard version.', explain: 'debug line, plain build, compiled for x86-64, and the standard version line: 4 lines.' },
    revisitedIn: ['m4-cross'],
  }),

  /* ------------------------------------------------------------------ 4 */
  L({
    id: 'm4-compile', title: 'Compilation to assembly',
    summary: 'The compiler proper (cc1) turns one preprocessed translation unit into assembly text for the target CPU.',
    prerequisites: ['m4-preproc', 'm3-callstack'],
    intro: [
      "After preprocessing, the **compiler proper (cc1)**, gcc's program `cc1`, reads the C text, checks it against the rules of the language and translates it into **assembly language**: a text file with one machine instruction per line. It still uses names such as `main` and `printf`, not addresses. `gcc -S file.c` stops after this stage and writes `file.s`. On the way, cc1 holds the program in an **intermediate representation (IR)**, a form halfway between C and assembly.",
      "Assembly is specific to the CPU family, called the **target**. Each instruction starts with a **mnemonic** such as `mov`, `add` or `call`. On x86-64 its operands are **registers** such as `rax`, `rdi` and `rsp` (64-bit) or their lower halves `eax`, `edi` (32-bit), or memory addressed relative to a register: `DWORD PTR -4[rbp]` is the 4 bytes at rbp minus 4, where a local variable lives. A **label** such as `main:` names an address, and an **assembler directive** such as `.text` instructs the assembler instead of producing an instruction.",
      "x86 assembly has two spellings. gcc's default is **AT&T syntax**: `movl %edi, -20(%rbp)`, source first, `%` before registers, size suffix on the mnemonic. `-masm=intel` gives **Intel syntax**: `mov DWORD PTR -20[rbp], edi`, destination first, as in the CPU manuals. This course shows Intel syntax.",
      "Compiling is where C's meaning becomes machine work. Types decide instruction sizes. Expressions become loads, arithmetic and stores. `if` and loops become compares and jumps. Function calls follow the **calling convention** (a later lesson). **At -O0 gcc translates each statement on its own and keeps every variable in memory**, which makes the output easy to read and debug.",
    ],
    terms: [
      { term: 'Compiler proper (cc1)', meaning: 'The part of gcc that translates preprocessed C into assembly. gcc itself is a driver that runs cpp/cc1, as and ld.' },
      { term: 'Assembly language', meaning: 'Machine instructions as readable text: one instruction per line, with symbolic names.' },
      { term: 'Target', meaning: 'The CPU architecture and operating system the code is generated for, e.g. x86_64-linux-gnu.' },
      { term: 'Register', meaning: 'A small storage location inside the CPU. x86-64 has 16 general-purpose 64-bit registers (rax, rbx, rcx, rdx, rsi, rdi, rbp, rsp, r8–r15).' },
      { term: 'Mnemonic', meaning: 'The name of an instruction: mov, add, lea, call, ret.' },
      { term: 'Assembler directive', meaning: 'A line starting with a dot that instructs the assembler instead of producing an instruction: .text, .globl, .string, .size.' },
      { term: 'Label', meaning: 'A name followed by a colon that marks an address: main:, .L3:, .LC0:.' },
      { term: 'Intermediate representation (IR)', meaning: 'The compiler\'s internal form of the program between C and assembly. gcc uses GIMPLE, then RTL.' },
    ],
    lab: { id: 'pipeline', caption: 'Go to stage 3, Compile. Select a line of hello.c and see the real instructions gcc 13.3 emitted for it at -O0. Note which lines produce no instructions at all.' },
    program: {
      note: 'Step through scale. The comments describe the real assembly gcc 13.3 produced for this function at -O0 and -O2 (quoted in the Internals section).',
      code: C`#include <stdio.h>

// Compile this with: gcc -S -O0 -masm=intel scale.c   and compare with -O2.
int scale(int x) {
    int y = x * 4;     // -O0: a shift through a stack slot; -O2: one lea instruction
    return y + 1;
}

int main(void) {
    int total = 0;
    for (int i = 1; i <= 3; i++) {
        total += scale(i);
    }
    printf("scale(1)+scale(2)+scale(3) = %d\n", total);
    return 0;
}
`,
    },
    internals: [
      "**Lower.** Inside cc1 the program passes through several representations. The C is parsed into a tree, then lowered to **GIMPLE**: three-address statements such as `_1 = x * 4;`. GIMPLE is optimised, then lowered to **RTL**, a register-transfer language close to machine instructions, where registers are allocated and instructions selected. Options like `-fdump-tree-gimple` and `-fdump-rtl-expand` show the stages.",
      "**Emit at -O0.** gcc 13.3 with `-S -O0 -masm=intel` (plus `-fno-asynchronous-unwind-tables -fcf-protection=none` to hide unwind directives and the `endbr64` landing pad) turns `scale` into: `push rbp` / `mov rbp, rsp` / `mov DWORD PTR -20[rbp], edi` / `mov eax, DWORD PTR -20[rbp]` / `sal eax, 2` / `mov DWORD PTR -4[rbp], eax` / `mov eax, DWORD PTR -4[rbp]` / `add eax, 1` / `pop rbp` / `ret`. The argument x arrives in `edi` and is stored to the stack. A left shift (`sal eax, 2`) multiplies it by 4, the result is stored as y and reloaded, and 1 is added in `eax`, the return register.",
      "**Optimise at -O2.** The same function becomes two instructions: `lea eax, 1[0+rdi*4]` / `ret`. `lea` (load effective address) computes an address expression without touching memory, and gcc uses it as a fast \"multiply by 4 and add 1\". At -O2 gcc also **inlines** scale into main and computes the loop at compile time: main just does `mov edx, 27` and calls `__printf_chk`. (Ubuntu's gcc enables `_FORTIFY_SOURCE` when optimising, which swaps printf for a checked variant.)",
      "**Wrap in directives.** The rest of the .s file is **directives** for the assembler. `.text` and `.section .rodata` choose the output section. `.globl main` makes the symbol visible to the linker. `.type main, @function` and `.size main, .-main` record the symbol's type and size. `.string \"n = %d\\n\"` emits the bytes of a string literal under a local label like `.LC0`, and `.ident` records the compiler version. Nothing has an address yet: the call to printf is written `call printf@PLT`, a request for the assembler and linker to fill in later.",
    ],
    experiments: [
      'Run the program and check the printed total against 5 + 9 + 13.',
      'Change `x * 4` to `x * 5` and predict how -O0 computes it now that 5 is not a power of two (gcc 13 at -O0 shifts left by 2 and adds x once more: sal eax, 2 then add eax, edx).',
      'In the pipeline lab, find the instruction for `n = n + 5` and explain why it uses memory, not a register, at -O0.',
    ],
    debug: {
      brief: 'This file compiles with warnings and then an error. The function is defined, just later in the file. Why does the compiler complain?',
      realOnly: true,
      code: C`#include <stdio.h>

int main(void) {
    printf("half of 7 is %f\n", half(7));
    return 0;
}

double half(int x) {
    return x / 2.0;
}
`,
      hint: 'The compiler reads a translation unit from top to bottom. What does it know about half at line 4?',
      rootCause: "At the call, half has not been declared. gcc 13 in C17 mode warns 'implicit declaration of function half' and assumes the old C89 rule: a function returning int. At line 8 the real definition returns double, so gcc stops with error: conflicting types for 'half'; have 'double(int)'. If the definition were in another file, nothing would stop it: the caller would read the result from eax while half returns it in xmm0.",
      fix: 'Declare before use: add `double half(int x);` above main (or in a header), or move the definition above main.',
    },
    quiz: [
      { q: 'Which gcc option stops after producing assembly?', options: ['-S', '-E', '-c', '-o'], answer: 0, explain: '-E stops after preprocessing, -S after compiling to assembly, -c after assembling an object file.' },
      { q: 'In Intel syntax, what does mov DWORD PTR -4[rbp], eax do?', options: ['Stores the 4 bytes of eax into memory at rbp−4', 'Loads 4 bytes from rbp−4 into eax', 'Subtracts 4 from rbp', 'Copies rbp into eax'], answer: 0, explain: 'Intel syntax puts the destination first: memory at rbp−4 receives eax.' },
      { q: 'Why does the .s file contain call printf@PLT rather than an address?', options: ['printf\'s address is not known until linking and loading', 'Assembly never contains numbers', 'printf is a macro', 'The PLT is the address of main'], answer: 0, explain: 'Only names exist at this stage. The assembler records a relocation, and the linker and dynamic loader fill in the real target.' },
    ],
    practical: { task: 'Run the program. What total does it print?', accept: ['27'], hint: 'scale(i) = 4*i + 1.', explain: '5 + 9 + 13 = 27. At -O2, gcc computes this 27 at compile time.' },
    revisitedIn: ['m4-opt', 'm4-abi'],
  }),

  /* ------------------------------------------------------------------ 5 */
  L({
    id: 'm4-objfile', title: 'Assembling and object files',
    summary: 'The assembler encodes instructions as bytes and packs them, with a symbol table and relocations, into an ELF relocatable object file.',
    prerequisites: ['m4-compile'],
    intro: [
      "The **assembler (as)**, from GNU binutils, turns assembly text into machine-code bytes. `gcc -c file.c` runs the preprocessor, compiler and assembler, then stops and leaves `file.o`: an **object file**. On Linux it uses the **ELF** format, and its ELF type is **relocatable**: the linker may still place its pieces at any address. `file` describes hello.o as `ELF 64-bit LSB relocatable, x86-64, version 1 (SYSV), not stripped`.",
      "An object file is not a program yet. It is a kit of parts. It holds **sections**: `.text` (machine code), `.data` (initialised global variables), `.bss` (zero-initialised globals, which take no space in the file), `.rodata` (constants and string literals), plus bookkeeping sections. **Every section starts at address 0**, because nobody has decided yet where it will live in memory.",
      "It also holds a **symbol table**. Each **symbol** is a name this file defines, such as `main`, or uses without defining, such as `printf`. `nm` lists them, and the **nm letters** say which is which. In hello.o, `0000000000000000 T main` is defined in .text, and `U printf` is undefined: used here, defined somewhere else.",
      "Where an instruction needs an address that is not known yet, such as printf's or a string's in .rodata, the assembler writes placeholder zeros and adds a **relocation**: a note saying \"at offset 0x1f, put the address of .rodata minus 4, PC-relative\". The linker fills these holes later. **Relocations are what make separate compilation possible.**",
    ],
    terms: [
      { term: 'Assembler (as)', meaning: 'Translates assembly text into machine-code bytes and an object file.' },
      { term: 'Object file', meaning: 'The output for one TU: code and data in sections, a symbol table and relocations. Not runnable on its own.' },
      { term: 'ELF', meaning: 'Executable and Linkable Format: the file format of Linux object files, executables, shared libraries and core dumps.' },
      { term: 'Relocatable', meaning: 'ELF type for .o files: the linker can place its sections at any address.' },
      { term: 'Section', meaning: 'A named block of an ELF file holding one kind of content: .text, .data, .bss, .rodata, .symtab ...' },
      { term: 'Symbol', meaning: 'A name with a value (an offset in a section), or marked undefined. The linker uses symbols to connect files.' },
      { term: 'nm letters', meaning: 'T/t text, D/d data, B/b bss, R/r read-only data, U undefined. Uppercase = global, lowercase = local.' },
      { term: 'Relocation', meaning: 'A record telling the linker which bytes to patch with which symbol\'s address, and how.' },
    ],
    lab: { id: 'm4-elf', props: { file: 'obj' }, caption: 'The real section table of hello.o (readelf -SW, binutils 2.42). Click a section to see its offset, size and flags. Notice that every address is 0, that there are no segments, and that .rela.text holds the relocations for .text.' },
    program: {
      realOnly: true,
      note: 'Each global is commented with the section and the nm letter it gets. The listing in Internals is the real `nm` output for this file compiled with gcc -c.',
      code: C`#include <stdio.h>

int ports = 48;                  // initialised global  -> .data   (nm: D)
int errors;                      // zero global         -> .bss    (nm: B)
const int max_vlan = 4094;       // read-only constant  -> .rodata (nm: R)
static int hidden = 7;           // static: local symbol -> .data  (nm: d)

static int twice(int x) {        // static function: local symbol (nm: t)
    return 2 * x;
}

int vlan_ok(int v) {             // global function     -> .text   (nm: T)
    return v >= 1 && v <= max_vlan;
}

int main(void) {                 // printf is only used here: nm shows U printf
    errors = !vlan_ok(5000);
    printf("ports=%d errors=%d hidden*2=%d\n", ports, errors, twice(hidden));
    return 0;
}
`,
    },
    internals: [
      "**Encode.** `objdump -dr hello.o` shows the machine code with its holes. At offset 0x1c: `48 8d 05 00 00 00 00 lea rax,[rip+0x0]` with the relocation `R_X86_64_PC32 .rodata-0x4`, and at 0x2b: `e8 00 00 00 00 call` with `R_X86_64_PLT32 printf-0x4`. The four zero bytes after each opcode are the 32-bit field the linker will overwrite.",
      "**Sort into sections.** `readelf -SW hello.o` lists 14 sections. Some of them: `.text PROGBITS ... Off 000040 Size 000037 Flg AX` (55 bytes of code, Alloc + eXecute), `.rela.text RELA ... Size 000030 ES 18` (two 24-byte relocation entries), `.bss NOBITS`, `.rodata PROGBITS Size 000008` (the string `n = %d\\n` plus its terminating zero), `.symtab`, `.strtab` (symbol names) and `.shstrtab` (section names). All addresses are 0. `size hello.o` sums them: `text 151, data 0, bss 0`. Its text column counts all read-only allocated sections, not only .text.",
      "**Record symbols.** Real `nm` output for this program's object file (gcc 13.3 -O0 -c): `B errors`, `d hidden` at 0x4, `T main` at 0x3b, `R max_vlan`, `D ports`, `U printf`, `t twice` at 0x0, `T vlan_ok` at 0x12. The numbers are offsets inside each symbol's section, so ports and errors both show 0: each is first in its section (.data and .bss). `objdump -t` adds sizes and binding: `0000000000000012 g F .text 0000000000000029 vlan_ok` means global (g), function (F), 0x29 bytes long.",
      "**Reserve .bss.** `.bss` has type NOBITS: the object file records only its size, and the loader later provides zero-filled memory. So a large zero-initialised array (`static char buf[1 << 20];`) does not make the file 1 MiB bigger. The same array with one non-zero initialiser goes into .data, and it does.",
      "**Add metadata.** Object files also carry a `.comment` section with the compiler version (`GCC: (Ubuntu 13.3.0-6ubuntu2~24.04.2) 13.3.0`), a `.note.GNU-stack` section saying the stack need not be executable, and `.eh_frame` with stack-unwinding tables (used by debuggers, profilers and C++ exceptions). With `-g` they also get many `.debug_*` sections in DWARF format, which map addresses back to source lines.",
    ],
    experiments: [
      'Run the program. Why is errors 1?',
      'Change `int errors;` to `int errors = 0;`. Does it move from .bss to .data? (gcc keeps zero-initialised globals in .bss.)',
      'Make vlan_ok static. Which letter would nm print for it now?',
      'In the lab, find .rela.text and work out how many relocation entries it holds from its size and entry size (ES).',
    ],
    debug: {
      brief: 'This file compiles fine with gcc -c, yet the build fails. Read which program printed the error.',
      realOnly: true,
      code: C`#include <stdio.h>

int scale(int x);   // declared: "it exists somewhere"

int main(void) {
    printf("%d\n", scale(5));
    return 0;
}
`,
      hint: 'A declaration is a promise. Who checks the promise, and when?',
      rootCause: "The compiler is satisfied by the declaration and emits an undefined symbol: nm on the object file shows `T main`, `U printf`, `U scale`. Only the linker discovers that no object file or library defines scale: /usr/bin/ld: ... in function 'main': undefined reference to 'scale', then collect2: error: ld returned 1 exit status.",
      fix: 'Provide the definition: add the file that defines scale to the link command, or write the function in this file.',
    },
    quiz: [
      { q: 'nm prints `U printf` for hello.o. What does it mean?', options: ['printf is used but not defined in this file', 'printf is defined in .text', 'printf is unused', 'printf is a local symbol'], answer: 0, explain: 'U = undefined: a reference the linker must resolve from another object or library.' },
      { q: 'Which section holds `static int table[1000];` (no initialiser)?', options: ['.bss', '.data', '.rodata', '.text'], answer: 0, explain: 'Zero-initialised static storage goes to .bss, which occupies no space in the file.' },
      { q: 'Why are all section addresses 0 in an object file?', options: ['The linker has not placed the sections yet', 'Object files are loaded at address 0', 'ELF does not support addresses', 'Because the file is stripped'], answer: 0, explain: 'A relocatable file only knows offsets inside each section. The linker assigns final addresses.' },
    ],
    practical: { task: 'Run the program. What value of hidden*2 does it print?', accept: ['14'], hint: 'hidden is 7 and twice doubles it.', explain: 'twice(7) = 14.' },
    revisitedIn: ['m4-reloc', 'm4-elfsec'],
  }),

  /* ------------------------------------------------------------------ 6 */
  L({
    id: 'm4-linking', title: 'Static and dynamic linking',
    summary: 'The linker joins object files and libraries into one executable. With dynamic linking, library code stays in shared files that are connected at run time.',
    prerequisites: ['m4-objfile', 'm4-tu'],
    intro: [
      "The **linker (ld)** takes object files and libraries and produces one executable. gcc runs it through a helper called **collect2**. It does three jobs. **Symbol resolution**: each undefined name, such as `U add`, is matched with exactly one definition. **Layout**: all `.text` sections are joined, all `.data` sections, and so on, and each gets a final address. **Relocation**: every hole the assembler left is patched with the now-known address.",
      "Your code is not the only input. For `gcc hello.o -o hello` on this machine, gcc 13.3 (shown with `gcc -###`) passes ld the **crt files**: start-up objects `Scrt1.o`, `crti.o` and `crtbeginS.o` before hello.o, then `-lgcc -lgcc_s -lc -lgcc -lgcc_s`, then `crtendS.o` and `crtn.o`. Scrt1.o contains `_start`, the real entry point, which eventually calls `main`.",
      "**Static linking** copies the library code you use into the executable. **Dynamic linking** records only the library's name (`NEEDED libc.so.6`). The code stays in the shared library file, and the **dynamic loader (ld.so)** maps it into the process when the program starts. By default gcc links the C library dynamically, and on Ubuntu it builds a **PIE**, an executable that can be loaded at any address. With `-static` everything is copied in.",
      "You can see the difference. The same small program linked on this machine: dynamic (`prog_shared`) 16 024 bytes; fully static (`-static`) 785 360 bytes. `file` says `dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2` for the first and `statically linked` for the second, and **ldd** on the static one prints `not a dynamic executable`. Dynamic linking saves disk and memory, because every process shares one copy of libc's code, and a security fix in libc reaches all programs without a rebuild. Static linking gives one self-contained file that does not depend on the target's installed libraries, popular for small containers, rescue tools and embedded systems.",
    ],
    terms: [
      { term: 'Linker (ld)', meaning: 'Joins object files and libraries into an executable or shared library: resolves symbols, lays out sections, applies relocations.' },
      { term: 'collect2', meaning: 'gcc\'s wrapper that calls ld. Link errors end with "collect2: error: ld returned 1 exit status".' },
      { term: 'Symbol resolution', meaning: 'Matching every undefined symbol with exactly one definition from the inputs.' },
      { term: 'Static linking', meaning: 'Library code is copied into the executable at link time.' },
      { term: 'Dynamic linking', meaning: 'The executable only names its shared libraries; they are mapped and connected at load time (or later).' },
      { term: 'Dynamic loader (ld.so)', meaning: '/lib64/ld-linux-x86-64.so.2 on x86-64 Linux: maps shared libraries and resolves symbols when a program starts.' },
      { term: 'crt files', meaning: 'C runtime start-up objects (Scrt1.o, crti.o, crtbeginS.o, crtendS.o, crtn.o) that gcc links into every program.' },
      { term: 'PIE', meaning: 'Position-Independent Executable: can be loaded at any address, which enables address randomisation. Default on Ubuntu.' },
      { term: 'ldd', meaning: 'Lists the shared libraries a dynamic executable needs and where they would be found.' },
    ],
    lab: { id: 'm4-link', caption: 'Real objects main.o and util.o linked by GNU ld 2.42. Step through: read both symbol tables, resolve add and counter to util.o and printf to libc, give every section an address, then patch each relocation hole. Then move a section and watch the patched bytes change.' },
    program: {
      realOnly: true,
      note: 'Prints where things are in a dynamically linked, position-independent process. Your own code (main, global_counter) is in one mapping; printf is in libc.so.6, mapped separately. Addresses change on every run (ASLR).',
      code: C`#define _GNU_SOURCE
#include <stdio.h>
#include <stdint.h>
#include <string.h>

int global_counter = 1;          // lives in this executable's .data

int main(void) {
    // Addresses of things in our executable and in the shared C library.
    printf("main           %p  (our .text)\n", (void *)(uintptr_t)main);
    printf("global_counter %p  (our .data)\n", (void *)&global_counter);
    printf("printf         %p  (libc.so.6, mapped at run time)\n", (void *)(uintptr_t)printf);

    // /proc/self/maps lists every mapping of this process: our file, libc, the loader, stack...
    FILE *f = fopen("/proc/self/maps", "r");
    if (!f) { perror("fopen"); return 1; }
    char line[512];
    while (fgets(line, sizeof line, f)) {
        if (strstr(line, "r-xp") && strchr(line, '/'))      // executable mappings of files
            fputs(line, stdout);
    }
    fclose(f);
    return 0;
}
`,
    },
    internals: [
      "**Resolve.** Example from this machine with two files: util.c defines `int counter` and `int add(int, int)`; main.c declares them and calls `add(2, 3)` and printf. `nm main.o` shows `U add`, `U counter`, `T main`, `U printf`; `nm util.o` shows `T add`, `B counter`. After `gcc main.o util.o -o prog`, `nm prog` shows `0000000000001149 T main`, `000000000000118d T add`, `0000000000004014 B counter` and still `U printf@GLIBC_2.2.5`: printf is left for the dynamic loader.",
      "**Relocate.** Relocation then patches the holes. In main.o the call to add was `e8 00 00 00 00`; in prog it is `e8 29 00 00 00 call 118d <add>`, a jump 0x29 bytes forward from the next instruction (0x1164 + 0x29 = 0x118d). The call to printf became `e8 ca fe ff ff call 1050 <printf@plt>`: a backward jump to a small stub, the **PLT entry**, through which the dynamic loader's answer is used (lesson on GOT and PLT).",
      "**Position.** Ubuntu's gcc passes ld `-pie -z now -z relro` by default (visible with `gcc -v`). So executables are position independent, and every link-time address you see (0x1149 ...) is an offset from a base chosen at run time. `readelf -h` reports `Type: DYN (Position-Independent Executable file)`. `-no-pie` builds a classic executable at a fixed address (typically 0x400000 on x86-64).",
      "**Errors.** You will meet **undefined reference** (a symbol nobody defines, often a missing file or library), **multiple definition** (two objects define the same global) and, with libraries, **order** problems. ld reads its inputs left to right and pulls a member out of a static archive only if it resolves a symbol that is already undefined. On this machine `gcc -O2 -lutil main.c -L. -o bad_order` fails with `main.c:(.text.startup+0x13): undefined reference to 'add'`, while `gcc -O2 main.c -L. -lutil` succeeds. **Rule: libraries go after the objects that use them.**",
      "**Fully static.** A fully static glibc program has no PT_INTERP and no dynamic section: the kernel jumps straight to its `_start`. Some glibc features (name lookup via NSS, `dlopen`, iconv modules) still want shared objects at run time, and the linker warns when you link such functions statically.",
    ],
    experiments: [
      'Run the program twice. Which addresses change? Does the distance between main and global_counter stay the same?',
      'Compare the r-xp line for the program with main\'s address. Is main inside that range?',
      'In the lab, move .bss and watch only the counter relocation change. Why does the call to add not change?',
    ],
    debug: {
      brief: 'On this machine, the build `gcc -O2 -lutil main.c -L. -o prog` (libutil.a in the current directory defines add and counter) fails: `/usr/bin/ld: ... in function \'main\': main.c:(.text.startup+0x13): undefined reference to \'add\'` and `undefined reference to \'counter\'`. The library clearly contains add (`nm -A libutil.a` shows `libutil.a:util.o:0000000000000000 T add`). Why does the link fail?',
      hint: 'ld processes its inputs left to right. When it reads libutil.a, which symbols are undefined so far?',
      rootCause: 'When ld scans libutil.a, no object has been read yet, so nothing is undefined and no archive member is pulled in. Then main.o arrives with U add and U counter, but the archive has already been passed.',
      fix: 'Put libraries after the objects that use them: gcc -O2 main.c -L. -lutil -o prog. For libraries that depend on each other in a cycle, list one twice or use -Wl,--start-group ... -Wl,--end-group.',
    },
    quiz: [
      { q: 'main.o has U add and util.o has T add. After linking, what does nm prog show for add?', options: ['T with a real address, such as 000000000000118d T add', 'Still U add', 'Nothing: symbols are removed', 'U add@GLIBC'], answer: 0, explain: 'add was resolved from util.o and placed in .text at its final (PIE-relative) address.' },
      { q: 'Which is true of a fully static executable?', options: ['ldd says it is not a dynamic executable', 'It needs libc.so.6 at run time', 'It is smaller than the dynamic one', 'It cannot call printf'], answer: 0, explain: 'Library code is copied in, so there is nothing for the loader to map: 785 360 vs 16 024 bytes for the same program here.' },
      { q: 'Why does the printf call in the linked program point to 0x1050 <printf@plt> instead of into libc?', options: ['libc\'s address is only known at run time, so the call goes through a stub', 'printf is copied to 0x1050', '0x1050 is libc\'s real address', 'The linker could not find printf'], answer: 0, explain: 'With dynamic linking, ld creates a PLT stub; at run time the stub jumps to libc\'s printf via the GOT.' },
    ],
    practical: { task: 'Which program file (full path as ldd shows it) is the dynamic loader on x86-64 Linux?', accept: ['/lib64/ld-linux-x86-64.so.2', 'ld-linux-x86-64.so.2'], hint: 'It appears as "interpreter" in the output of file, and in ldd output.', explain: 'PT_INTERP in every dynamic x86-64 executable names /lib64/ld-linux-x86-64.so.2.' },
    revisitedIn: ['m4-libs', 'm4-reloc', 'm4-gotplt'],
  }),

  /* ------------------------------------------------------------------ 7 */
  L({
    id: 'm4-libs', title: 'Static (.a) and shared (.so) libraries',
    summary: 'Libraries package object files for reuse. A static archive is copied in at link time; a shared object is mapped in at run time.',
    prerequisites: ['m4-linking'],
    intro: [
      "A **library** is a package of compiled code that many programs reuse. Linux has two kinds. A **static library (.a)** is an archive: a bundle of `.o` files plus an index, made with **ar**. A **shared library (.so)** is an ELF file built to be loaded into many processes at once.",
      "Both are named on the command line the same way, with **-L / -l**: `-L dir` adds a directory to search, and `-lutil` means \"look for libutil.so or libutil.a\". If both exist, ld prefers the shared one unless you pass `-static`. From a static library the linker copies **only the members it needs**. On this machine libutil.a holds util.o (add, counter) and mul.o (mul). A program that only calls add gets add and counter, and `nm` shows **no mul**.",
      "Shared library code is compiled with **-fPIC** (position-independent code) and linked with `-shared`. The program records `NEEDED libutil.so`, and at run time the dynamic loader must find that file, or the program does not even start: `./prog_shared: error while loading shared libraries: libutil.so: cannot open shared object file: No such file or directory`. The loader looks in an **rpath / runpath** stored in the executable, in **LD_LIBRARY_PATH**, and in the cache that **ldconfig** builds. Real libraries also declare a **SONAME**, such as libc.so.6, and programs record that name.",
      "A program can also load a library while it runs, with **dlopen / dlsym**. This is how plug-in systems work: a network operating system, for example, can load a vendor's switch driver library chosen at start-up.",
    ],
    terms: [
      { term: 'Static library (.a)', meaning: 'An ar archive of object files plus a symbol index. Needed members are copied into the program at link time.' },
      { term: 'ar', meaning: 'The archiver: ar rcs libx.a a.o b.o creates or updates an archive (r insert, c create, s write the index).' },
      { term: 'Shared library (.so)', meaning: 'A shared object: an ELF file mapped into processes at run time and shared between them.' },
      { term: '-fPIC', meaning: 'Generate position-independent code, which works at any load address. Required for code in shared libraries.' },
      { term: '-L / -l', meaning: '-Ldir adds a library search directory; -lname links libname.so or libname.a.' },
      { term: 'SONAME', meaning: 'The name a shared library declares for itself (e.g. libc.so.6). Programs record it in NEEDED.' },
      { term: 'LD_LIBRARY_PATH', meaning: 'Environment variable listing extra directories for the dynamic loader to search.' },
      { term: 'rpath / runpath', meaning: 'Search directories stored inside the executable (-Wl,-rpath,dir).' },
      { term: 'ldconfig', meaning: 'Builds /etc/ld.so.cache, the loader\'s cache of libraries in standard directories.' },
      { term: 'dlopen / dlsym', meaning: 'Load a shared library at run time, then look up a symbol in it by name.' },
    ],
    program: {
      realOnly: true,
      note: 'Loads libm.so.6 while the program is running, looks up sqrt by name and calls it. dladdr then asks the loader which file an address belongs to. (glibc 2.34 and later have dlopen in libc itself, so no -ldl is needed.) This is POSIX, not ISO C: converting the `void *` from dlsym to a function pointer is defined by POSIX, and `gcc -Wpedantic` warns about it because ISO C alone does not allow it.',
      code: C`#define _GNU_SOURCE
#include <stdio.h>
#include <dlfcn.h>

int main(void) {
    // 1. Ask the dynamic loader to map a shared library while the program runs.
    void *lib = dlopen("libm.so.6", RTLD_NOW);
    if (!lib) {
        printf("dlopen failed: %s\n", dlerror());
        return 1;
    }
    // 2. Look a function up by its name in that library's dynamic symbol table.
    double (*my_sqrt)(double) = (double (*)(double))dlsym(lib, "sqrt");
    if (!my_sqrt) {
        printf("dlsym failed: %s\n", dlerror());
        return 1;
    }
    printf("sqrt(2) via dlsym = %.6f\n", my_sqrt(2.0));

    // 3. Which file does an address belong to? dladdr asks the loader.
    Dl_info info;
    if (dladdr((void *)my_sqrt, &info))
        printf("sqrt lives in %s\n", info.dli_fname);
    if (dladdr((void *)printf, &info))
        printf("printf lives in %s\n", info.dli_fname);

    dlclose(lib);
    return 0;
}
`,
    },
    internals: [
      "**Archive.** Captured transcript (gcc 13.3, binutils 2.42), with util.c, mul.c and main.c from the linking lesson: `$ gcc -std=c17 -O2 -c util.c mul.c` · `$ ar rcs libutil.a util.o mul.o` · `$ ar t libutil.a` → `util.o`, `mul.o` · `$ gcc -std=c17 -O2 main.c -L. -lutil -o prog_static_lib` · `$ ./prog_static_lib` → `r=5 counter=1` · `$ nm prog_static_lib | grep -E ' (add|mul|counter)$'` → `0000000000001190 T add`, `0000000000004014 B counter`. mul.o was not used, so it was not copied.",
      "**Share.** The shared version: `$ gcc -std=c17 -O2 -fPIC -shared util.c mul.c -o libutil.so` · `$ gcc -std=c17 -O2 main.c -L. -lutil -o prog_shared` · `$ ./prog_shared` → `error while loading shared libraries: libutil.so: cannot open shared object file` · `$ LD_LIBRARY_PATH=. ./prog_shared` → `r=5 counter=1`. `readelf -d prog_shared` shows two `(NEEDED)` entries, `[libutil.so]` and `[libc.so.6]`, and `nm -D libutil.so` lists the exported dynamic symbols add, counter and mul. **-L only matters at link time; the loader has its own search order.**",
      "**Search.** The loader searches, in order: directories in the executable's DT_RPATH (if there is no DT_RUNPATH), `LD_LIBRARY_PATH`, DT_RUNPATH, the cache `/etc/ld.so.cache` (built by `ldconfig` from `/etc/ld.so.conf`), then the default directories such as `/lib` and `/usr/lib` (on Ubuntu x86-64 the libraries live in `/lib/x86_64-linux-gnu`). Installing a library system-wide therefore means copying it there and running `ldconfig`.",
      "**Version.** Real libraries are versioned. `libc.so.6` is a **SONAME**: the library says \"I am libc.so.6\" (`-Wl,-soname,libc.so.6` when it was built), and programs record that name in NEEDED. An incompatible new version gets a new number (libfoo.so.2), so old programs keep loading the old one. glibc goes further with **symbol versioning**: `nm` shows `printf@GLIBC_2.2.5`, the version of printf the program was linked against. Our test libutil.so has no SONAME, so the program recorded its file name.",
      "**Why -fPIC.** A shared library is mapped at a different address in each process, but its code pages should be identical so they can be shared in physical memory. PIC code never contains absolute addresses. It reaches its own functions and data relative to the instruction pointer, and other libraries' symbols through the **GOT**, a table of addresses in a writable data page that the loader fills in.",
    ],
    experiments: [
      'Change "sqrt" to "sqrtx" and run. What does dlerror() report?',
      'Change "libm.so.6" to "libm.so.99". Which check fails now?',
      'Look up "cos" instead and print cos(0.0).',
    ],
    debug: {
      brief: 'A plug-in loader crashes on machines where the plug-in is not installed. It printed its first line, then died. Run it.',
      realOnly: true,
      code: C`#define _GNU_SOURCE
#include <stdio.h>
#include <dlfcn.h>

int main(void) {
    void *lib = dlopen("libvlan.so", RTLD_NOW);       // not installed on this system
    int (*vlan_ok)(int) = (int (*)(int))dlsym(lib, "vlan_ok");
    printf("checking VLAN 100...\n");
    fflush(stdout);
    printf("vlan_ok(100) = %d\n", vlan_ok(100));
    dlclose(lib);
    return 0;
}
`,
      hint: 'What do dlopen and dlsym return when they fail? What happens when you call a function through that value?',
      rootCause: 'dlopen returns NULL because libvlan.so cannot be found. dlsym then fails too and returns NULL (with glibc, a NULL handle means RTLD_DEFAULT, a search of the global scope, which has no vlan_ok). Calling a null function pointer is undefined behaviour; on x86-64 Linux the jump to address 0 faults and the process is killed by SIGSEGV.',
      fix: 'Check both results and report dlerror(): if (!lib) { fprintf(stderr, "%s\\n", dlerror()); return 1; } and the same after dlsym.',
    },
    quiz: [
      { q: 'libutil.a contains util.o and mul.o. main.c only calls add (in util.o). What is copied into the program?', options: ['util.o only', 'Both members', 'Nothing: archives are loaded at run time', 'Only the add function, not counter'], answer: 0, explain: 'The linker extracts whole members that resolve undefined symbols. util.o comes with everything in it, including counter.' },
      { q: 'A program linked with -L/opt/mylib -lfoo fails at run time with "cannot open shared object file". Why?', options: ['-L only affects the linker, not the run-time loader', '-L was ignored by ld', 'libfoo.so must be renamed', 'Shared libraries need -static'], answer: 0, explain: 'Use an rpath, LD_LIBRARY_PATH, or install the library in a directory the loader searches.' },
      { q: 'Both libfoo.a and libfoo.so are in the search path. What does gcc main.c -lfoo use by default?', options: ['libfoo.so', 'libfoo.a', 'both', 'neither: it is an error'], answer: 0, explain: 'ld prefers the shared library unless -static (or -Bstatic) is given.' },
    ],
    practical: { task: 'Run the program. What value does it print for sqrt(2)?', accept: ['1.414214'], hint: 'It is printed with %.6f.', explain: 'sqrt(2) = 1.41421356..., shown with six decimals.' },
    revisitedIn: ['m4-gotplt'],
  }),

  /* ------------------------------------------------------------------ 8 */
  L({
    id: 'm4-elfsec', title: 'ELF sections and segments',
    summary: 'One file, two views: sections for the linker and tools, segments for the kernel and loader.',
    prerequisites: ['m4-objfile', 'm4-linking'],
    intro: [
      "Every ELF file starts with a 64-byte **ELF header** (on 64-bit systems). Its first four bytes are the magic number `7f 45 4c 46` (\"\\x7fELF\"). It records the class (64-bit), byte order (little-endian), type (relocatable, executable, shared object or core), machine (x86-64), the **entry point** address, and where the two header tables are.",
      "The **section header table** describes **sections**: `.text`, `.rodata`, `.data`, `.bss`, `.symtab`, `.dynamic`, `.got` and so on. Sections are the **linker's and tools' view**: fine-grained, named, with types and flags. The small hello program has 31 sections.",
      "The **program header table** describes **segments**. A segment is a range of the file that the loader maps into memory as one piece, with one set of permissions. The **loader's view** is coarse: hello has four `LOAD` segments (read-only headers, read+execute code, read-only constants, read+write data), plus entries such as `INTERP` (which loader to use), `DYNAMIC`, `GNU_STACK` and `GNU_RELRO`.",
      "The linker groups sections with the same permissions into one segment. `readelf -lW` prints the mapping: segment 03 (R E) holds `.init .plt .plt.got .plt.sec .text .fini`, segment 05 (RW) holds `.init_array .fini_array .dynamic .got .data .bss`. Sections are optional for running a program: `strip` can remove the symbol table and the program still runs, because the kernel and loader only read program headers.",
    ],
    terms: [
      { term: 'ELF header', meaning: 'The first bytes of every ELF file: magic, class, byte order, type, machine, entry point, header table locations.' },
      { term: 'Section header table', meaning: 'List of sections (name, type, flags, address, file offset, size). Used by linkers, debuggers and tools such as objdump.' },
      { term: 'Program header table', meaning: 'List of segments (type, file offset, virtual address, file size, memory size, flags, alignment). Used by the kernel and dynamic loader.' },
      { term: 'Segment', meaning: 'A part of the file mapped into memory as one unit with one set of permissions (R, W, E).' },
      { term: 'PT_LOAD', meaning: 'A segment type meaning "map this range into memory".' },
      { term: 'Entry point', meaning: 'The address where execution starts: _start, not main.' },
      { term: 'FileSiz / MemSiz', meaning: 'Bytes of the segment stored in the file vs bytes it occupies in memory. MemSiz > FileSiz means the rest is zero-filled (.bss).' },
      { term: 'RELRO', meaning: 'Relocation read-only: after the loader has filled the GOT and similar data, it makes them read-only.' },
      { term: 'strip', meaning: 'Removes symbol tables and debug sections from an ELF file to make it smaller.' },
    ],
    lab: { id: 'm4-elf', props: { file: 'exe' }, caption: 'The real layout of the hello executable (readelf, binutils 2.42). See sections inside segments, click any section for details, step through what gets mapped and with which permissions, and convert a file offset into a virtual address.' },
    program: {
      realOnly: true,
      note: 'The program opens its own executable (/proc/self/exe), reads the ELF header and the program headers with the structures from <elf.h>, and prints its LOAD segments. The numbers come from the sandbox\'s gcc build, so they differ a little from the hello listing.',
      code: C`#include <stdio.h>
#include <elf.h>

// Read this program's own ELF header and program headers from /proc/self/exe.
int main(void) {
    FILE *f = fopen("/proc/self/exe", "rb");
    if (!f) { perror("fopen"); return 1; }

    Elf64_Ehdr eh;
    if (fread(&eh, sizeof eh, 1, f) != 1) { fclose(f); return 1; }
    printf("magic: %02x '%c%c%c'\n", eh.e_ident[0], eh.e_ident[1], eh.e_ident[2], eh.e_ident[3]);
    printf("class: %s, type: %s, machine: %s\n",
           eh.e_ident[EI_CLASS] == ELFCLASS64 ? "ELF64" : "other",
           eh.e_type == ET_DYN ? "DYN (PIE)" : eh.e_type == ET_EXEC ? "EXEC" : "other",
           eh.e_machine == EM_X86_64 ? "x86-64" : "other");
    printf("entry point: 0x%lx, %u program headers, %u section headers\n",
           (unsigned long)eh.e_entry, eh.e_phnum, eh.e_shnum);

    puts("LOAD segments (file offset -> virtual address, sizes, permissions):");
    for (int i = 0; i < eh.e_phnum; i++) {
        Elf64_Phdr ph;
        fseek(f, (long)(eh.e_phoff + (Elf64_Off)i * eh.e_phentsize), SEEK_SET);
        if (fread(&ph, sizeof ph, 1, f) != 1) break;
        if (ph.p_type != PT_LOAD) continue;
        printf("  off 0x%06lx -> vaddr 0x%06lx  filesz 0x%05lx memsz 0x%05lx  %c%c%c\n",
               (unsigned long)ph.p_offset, (unsigned long)ph.p_vaddr,
               (unsigned long)ph.p_filesz, (unsigned long)ph.p_memsz,
               ph.p_flags & PF_R ? 'R' : '-', ph.p_flags & PF_W ? 'W' : '-', ph.p_flags & PF_X ? 'X' : '-');
    }
    fclose(f);
    return 0;
}
`,
    },
    internals: [
      "`readelf -hW hello` on this machine: `Class: ELF64`, `Data: 2's complement, little endian`, `Type: DYN (Position-Independent Executable file)`, `Machine: Advanced Micro Devices X86-64`, `Entry point address: 0x1060`, `Start of program headers: 64 (bytes into file)`, `Number of program headers: 13`, `Size of section headers: 64 (bytes)`, `Number of section headers: 31`, `Start of section headers: 13976`. The section header table sits at the end of the file; the program headers follow the ELF header immediately.",
      "The four LOAD segments of hello (`readelf -lW`): `LOAD 0x000000 0x...0000 FileSiz 0x000628 R`, `LOAD 0x001000 0x...1000 0x00018d R E`, `LOAD 0x002000 0x...2000 0x0000ec R`, `LOAD 0x002db8 0x...3db8 FileSiz 0x000258 MemSiz 0x000260 RW`, all with `Align 0x1000`. The last one is 8 bytes bigger in memory than in the file: that is `.bss` (`NOBITS`, size 8). The kernel maps the file part and provides zero-filled memory for the rest.",
      "Mapping works in whole pages (4096 bytes here). For a segment, **virtual address − file offset** must be a multiple of the page size, and the address used at run time is **load base + p_vaddr**. Example: `.data` is at file offset 0x3000 and address 0x4000, inside the RW segment (offset 0x2db8 → vaddr 0x3db8); 0x3db8 + (0x3000 − 0x2db8) = 0x4000. Under gdb (address randomisation disabled) the base of a PIE is typically 0x555555554000, so .data is at 0x555555558000.",
      "Permissions come from the segment flags and are enforced by the MMU: code is readable and executable but not writable, constants are only readable, data is readable and writable but not executable (`GNU_STACK RW` also keeps the stack non-executable). `GNU_RELRO` (0x2db8, size 0x248, covering `.init_array .fini_array .dynamic .got`) tells the loader to make that part read-only after relocation, so an attacker cannot overwrite function pointers there.",
      "Sections that are not part of any LOAD segment, such as `.symtab`, `.strtab`, `.comment` and `.debug_*`, are never mapped: they have address 0 and are only for tools. `strip` removes them. After stripping, gdb and `nm` lose the names, but the program runs exactly as before, and `nm -D` still sees the dynamic symbols in `.dynsym`, which the loader needs.",
    ],
    experiments: [
      'Run the program. Which LOAD segment has memsz bigger than filesz, and what does that difference hold?',
      'In the lab, convert file offset 0x3000 (.data) to a virtual address and check it against the section table.',
      'Print eh.e_shoff and compare it with the file size: where is the section header table?',
    ],
    debug: {
      brief: 'A program crashes when it tries to capitalise a greeting. Run it: the first line prints, then the process dies.',
      realOnly: true,
      code: C`#include <stdio.h>

int main(void) {
    char *greeting = "hello";      // points into .rodata
    printf("before: %s\n", greeting);
    fflush(stdout);
    greeting[0] = 'H';             // write into a read-only page
    printf("after: %s\n", greeting);
    return 0;
}
`,
      hint: 'Where does the linker put string literals, and which permissions does that segment get?',
      rootCause: 'Modifying a string literal is undefined behaviour in C. With gcc on x86-64 Linux the literal is placed in .rodata, which lies in a LOAD segment mapped read-only (flags R). The store causes a page fault, and the kernel kills the process with SIGSEGV. gcc -Wall does not warn about it.',
      fix: 'Use a writable array initialised from the literal: char greeting[] = "hello"; Declaring pointers to literals as const char * makes the compiler reject the write.',
    },
    quiz: [
      { q: 'Which table does the kernel use to load a program?', options: ['The program header table (segments)', 'The section header table', 'The symbol table', '.dynamic only'], answer: 0, explain: 'The kernel only reads program headers. Section headers can even be removed.' },
      { q: 'A LOAD segment has FileSiz 0x258 and MemSiz 0x260. What fills the extra 8 bytes?', options: ['Zeros (.bss)', 'Random leftover memory', 'The next segment', 'The section header table'], answer: 0, explain: '.bss is NOBITS: it occupies memory but not file space, and is zero-filled.' },
      { q: 'Why are .text and .data in different segments?', options: ['They need different permissions (R E vs RW)', 'ELF allows only one section per segment', '.data is never loaded', 'To keep the file sorted alphabetically'], answer: 0, explain: 'A segment has one set of permissions, so code and writable data must be separate.' },
    ],
    practical: { task: 'The hello executable\'s ELF header says Entry point address: ... (give the hex value).', accept: ['0x1060', '1060'], hint: 'It is the address of _start, quoted in Internals.', explain: 'readelf -h hello: Entry point address 0x1060, the address of _start (main is at 0x1149).' },
    revisitedIn: ['m4-start', 'm4-tools'],
  }),

  /* ------------------------------------------------------------------ 9 */
  L({
    id: 'm4-reloc', title: 'Symbol tables and relocation',
    summary: 'The linker matches every name to one definition, then patches every address hole. On x86-64 the patch is S + A − P.',
    prerequisites: ['m4-objfile', 'm4-linking', 'm1-endian'],
    intro: [
      "Each object file carries a **symbol table** (`.symtab`): a phone book of the names it defines and uses. Each entry has a name, a value (an offset in its section, or an address after linking), a size, a type (function, object, section, file), a **binding** (LOCAL, GLOBAL or WEAK) and a section index. An undefined symbol has the index **UND**: used here, defined elsewhere. `readelf -s` and `nm` print the table.",
      "**Symbol resolution** pairs each undefined global symbol with one definition. GNU ld's rules: two strong (normal) global definitions of one name are an error. A strong definition overrides a **weak** one. Local (static) symbols never take part. No definition anywhere gives an undefined-reference error, unless the symbol is weak: then it becomes 0.",
      "A **relocation entry** marks one hole: at this offset, apply this type of calculation with this symbol and this addend. x86-64 uses the **RELA** format, where each entry carries its addend. Code holes live in `.rela.text`. The two types you see most are **R_X86_64_PC32** (\"32-bit distance from here to the symbol\") and **R_X86_64_PLT32** (the same, but to the symbol's PLT entry when it lives in a shared library).",
      "Both use one formula: **S + A − P**. S is the symbol's final address, A is the addend, P is the address of the bytes being patched. The result is stored as a signed 32-bit number, little-endian. The addend is −4 because of **RIP-relative addressing**: the CPU measures from the **end** of the instruction, 4 bytes past the start of the field.",
    ],
    terms: [
      { term: 'Symbol table (.symtab)', meaning: 'Names defined and referenced by a file, with value, size, type, binding and section.' },
      { term: 'Binding', meaning: 'LOCAL (file-private), GLOBAL (visible to other files) or WEAK (global but may be overridden or missing).' },
      { term: 'UND', meaning: 'Section index of an undefined symbol: used here, defined elsewhere.' },
      { term: 'Relocation entry', meaning: 'offset + type + symbol + addend: one hole for the linker (or loader) to fill.' },
      { term: 'RELA', meaning: 'Relocation format whose entries carry an explicit addend (used on x86-64). Each entry is 24 bytes.' },
      { term: 'S, A, P', meaning: 'Symbol address, Addend, Place (address of the field being patched).' },
      { term: 'R_X86_64_PC32', meaning: 'Store S + A − P as a 32-bit signed PC-relative value.' },
      { term: 'R_X86_64_PLT32', meaning: 'Store L + A − P, where L is the PLT entry of the symbol (or the symbol itself if it is local to the output).' },
      { term: 'RIP-relative addressing', meaning: 'x86-64 addressing mode [rip + disp32]: address = address of the next instruction + displacement.' },
    ],
    lab: { id: 'm4-link', caption: 'Same real main.o + util.o link, now focused on the relocation steps. For each hole, read P, S and A, compute S + A − P, and see the four little-endian bytes the linker wrote, exactly as objdump shows them in the final program.' },
    program: {
      note: 'Computes the four relocations of main.o exactly as GNU ld did. S and P are the real final addresses from objdump of the linked program (gcc 13.3, ld 2.42). The printed bytes match the real instruction bytes.',
      code: C`#include <stdio.h>

// The linker's arithmetic for R_X86_64_PC32 / PLT32 relocations: value = S + A - P.
// The numbers are the real ones from linking main.o + util.o with gcc 13.3 / ld 2.42.
void patch(const char *what, long S, long A, long P) {
    long value = S + A - P;                     // a signed 32-bit displacement
    unsigned int u = (unsigned int)value;       // keep the low 32 bits (two's complement)
    printf("%-8s S=0x%lx P=0x%lx -> %ld -> bytes %02x %02x %02x %02x\n", what, S, P, value,
           u & 0xff, (u >> 8) & 0xff, (u >> 16) & 0xff, (u >> 24) & 0xff);
}

int main(void) {
    long text = 0x1149;                // where the linker placed main.o's .text (main)
    patch("add", 0x118d, -4, text + 0x17);       // call add          (field at main+0x17)
    patch("counter", 0x4014, -4, text + 0x20);   // mov edx,[counter] (field at main+0x20)
    patch(".rodata", 0x2004, -4, text + 0x2c);   // lea rax,[format]  (field at main+0x2c)
    patch("printf", 0x1050, -4, text + 0x39);    // call printf@plt   (field at main+0x39)
    return 0;
}
`,
    },
    internals: [
      "**Read the holes.** `readelf -rW main.o` (real): `0000000000000017 ... R_X86_64_PLT32 ... add - 4`, `0000000000000020 ... R_X86_64_PC32 ... counter - 4`, `000000000000002c ... R_X86_64_PC32 ... .rodata - 4`, `0000000000000039 ... R_X86_64_PLT32 ... printf - 4`. The `Info` column packs the symbol index (upper 32 bits) and the type (lower 32 bits: 2 = PC32, 4 = PLT32). The string literal is reached through the **section symbol** `.rodata`, because local labels like `.LC0` are not kept in the symbol table.",
      "**Patch a call.** main lands at 0x1149, so the field at main+0x17 is at P = 0x1160. add lands at S = 0x118d. S + A − P = 0x118d − 4 − 0x1160 = 0x29, stored little-endian as `29 00 00 00`. objdump of the program shows `115f: e8 29 00 00 00 call 118d <add>`. The CPU's side checks out: the next instruction is at 0x1164, and 0x1164 + 0x29 = 0x118d.",
      "**Patch backwards.** The printf call gives a negative value. S is printf's PLT entry at 0x1050 and P = 0x1182, so 0x1050 − 4 − 0x1182 = −310 = 0xfffffeca, stored as `ca fe ff ff`. A signed 32-bit displacement reaches ±2 GiB. That is why the default **code model** (small) needs code and static data to fit within 2 GiB; bigger programs need `-mcmodel=medium` or `large`.",
      "**Leave holes for the loader.** The linked executable still has relocations, now for the dynamic loader. `readelf -r prog` shows `.rela.dyn` with `R_X86_64_RELATIVE` entries (a PIE must add its load base to stored pointers, e.g. in `.init_array`) and `R_X86_64_GLOB_DAT` (fill a GOT slot with a symbol's address, e.g. `__libc_start_main`). `.rela.plt` holds one `R_X86_64_JUMP_SLOT` for `printf@GLIBC_2.2.5` at GOT address 0x3fd0.",
      "**Keep the names.** The linked program keeps a full `.symtab` (unless stripped) and a smaller `.dynsym` for the loader. Weak symbols are common in libraries: the C runtime references `__gmon_start__` weakly (`nm` shows `w __gmon_start__`), so it is simply 0 unless profiling support is linked in.",
    ],
    experiments: [
      'Run the program. Compare each group of four bytes with the real instruction bytes quoted in Internals.',
      'Change text to 0x2000, as if main were placed elsewhere, and predict which values change. All four do: every P moves while S stays.',
      'In the lab, move .text and .rodata by the same amount. Why does the .rodata displacement stay the same?',
    ],
    debug: {
      brief: 'A student writing a tiny linker gets jumps that land 4 bytes too far. Their patch function is below. Run it and compare with the correct bytes 29 00 00 00.',
      code: C`#include <stdio.h>

void patch(const char *what, long S, long A, long P) {
    long value = S - P;                         // "distance from here to the symbol"
    unsigned int u = (unsigned int)value;
    printf("%s -> %ld -> bytes %02x %02x %02x %02x\n", what, value,
           u & 0xff, (u >> 8) & 0xff, (u >> 16) & 0xff, (u >> 24) & 0xff);
    (void)A;
}

int main(void) {
    patch("add", 0x118d, -4, 0x1160);
    return 0;
}
`,
      hint: 'From which address does the CPU measure a call or RIP-relative displacement?',
      rootCause: 'The code ignores the addend A. The CPU adds the displacement to the address of the NEXT instruction, 4 bytes after the start of the 32-bit field. S − P = 0x2d (bytes 2d 00 00 00), so the call would land at 0x1164 + 0x2d = 0x1191, 4 bytes past add.',
      fix: 'Use the relocation formula exactly: value = S + A − P, with A = −4 from the relocation entry.',
    },
    quiz: [
      { q: 'S = 0x2004, A = −4, P = 0x1175. What 32-bit value is stored?', options: ['0xe8b', '0xe8f', '0x2004', '0x1175'], answer: 0, explain: '0x2004 − 4 − 0x1175 = 0xe8b (bytes 8b 0e 00 00).' },
      { q: 'Two object files both define a global (strong) function named init. What does ld do?', options: ['Reports multiple definition of init', 'Uses the first one silently', 'Uses the bigger one', 'Renames one of them'], answer: 0, explain: 'Two strong definitions are an error. Only a weak definition may be overridden silently.' },
      { q: 'Why is the addend −4 for these instructions?', options: ['RIP points to the end of the instruction, 4 bytes after the start of the 32-bit field', 'Because ints are 4 bytes', 'To skip the opcode', 'The ABI requires all addends to be −4'], answer: 0, explain: 'Here the field is the last 4 bytes of the instruction, and RIP-relative math starts from the next instruction.' },
      { q: 'A static function helper appears in main.o\'s symbol table. Which binding does it have?', options: ['LOCAL', 'GLOBAL', 'WEAK', 'UND'], answer: 0, explain: 'static gives internal linkage, which the symbol table records as LOCAL binding.' },
    ],
    practical: { task: 'Run the program. Which four bytes does it print for printf?', accept: ['ca fe ff ff', 'cafeffff', 'ca,fe,ff,ff'], hint: 'Look at the last line of output.', explain: '0x1050 − 4 − 0x1182 = −310 = 0xfffffeca, little-endian ca fe ff ff.' },
    revisitedIn: ['m4-gotplt'],
  }),

  /* ------------------------------------------------------------------ 10 */
  L({
    id: 'm4-gotplt', title: 'Dynamic loader, GOT and PLT', level: 'advanced',
    summary: 'Your call to puts jumps through a PLT stub and a GOT slot. The dynamic loader fills that slot with libc\'s address at run time.',
    prerequisites: ['m4-reloc', 'm4-libs'],
    intro: [
      "A dynamically linked program does not start on its own. The kernel reads its `PT_INTERP` entry and first runs the **dynamic loader** (also called the **dynamic linker**), `/lib64/ld-linux-x86-64.so.2`. The loader maps every library listed in `NEEDED`, recursively. It applies the relocations that need run-time addresses, runs the libraries' initialisers, and finally jumps to the program's `_start`. When it looks up a name, the first definition in its search order wins. That is **symbol interposition**: a function in the executable or an `LD_PRELOAD` library beats the one in libc.",
      "Library addresses change on every run: that is **ASLR**. Code pages must also stay read-only and shareable. So the code never holds libc's addresses directly. It reads them from a table of pointers in a writable data page, the **Global Offset Table (GOT)**. The loader writes the real addresses there, one **R_X86_64_JUMP_SLOT** relocation per function.",
      "Calls to library functions go through small code stubs, the **Procedure Linkage Table (PLT)**. Your `call puts` really calls `puts@plt`, which does `jmp QWORD PTR [GOT slot of puts]`. **Wherever the slot points, execution goes.** With Intel CET on, the stubs your code calls sit in **.plt.sec**.",
      "The slot is filled at one of two times. With **lazy binding** it first points back into the PLT. The first call goes through a resolver in the loader, which looks puts up, writes its address into the slot and continues to puts. Later calls jump straight there. With immediate binding (**BIND_NOW**) the loader fills every slot before `main`. Ubuntu's gcc links with `-z now` by default, so you get immediate binding unless you ask for `-Wl,-z,lazy`. With **Full RELRO** the GOT is then made read-only.",
    ],
    terms: [
      { term: 'Dynamic loader / dynamic linker', meaning: 'ld-linux-x86-64.so.2: maps shared libraries, applies run-time relocations, resolves symbols.' },
      { term: 'GOT', meaning: 'Global Offset Table: a data table of addresses (one 8-byte slot per external function or variable) filled at run time.' },
      { term: 'PLT', meaning: 'Procedure Linkage Table: code stubs that jump through GOT slots. foo@plt is the stub for foo.' },
      { term: '.plt.sec', meaning: 'Second PLT used with Intel CET (-fcf-protection, on by default in Ubuntu): the stubs your code calls, each starting with endbr64.' },
      { term: 'Lazy binding', meaning: 'Resolve a function the first time it is called.' },
      { term: 'BIND_NOW', meaning: 'Resolve all functions at load time, before main (-z now, or LD_BIND_NOW=1).' },
      { term: 'R_X86_64_JUMP_SLOT', meaning: 'Run-time relocation that fills a function\'s GOT slot.' },
      { term: 'Full RELRO', meaning: '-z relro with -z now: after relocation the GOT is made read-only, so it cannot be overwritten by an attacker.' },
      { term: 'ASLR', meaning: 'Address space layout randomisation: the kernel picks different base addresses for the program, libraries and stack on each run.' },
      { term: 'Symbol interposition', meaning: 'A definition found earlier in the loader\'s search order (e.g. in the executable or an LD_PRELOAD library) wins over a library\'s definition.' },
    ],
    lab: { id: 'm4-plt', props: { mode: 'lazy' }, caption: 'Real values from gdb 15.1 on a program built with -Wl,-z,lazy (gcc 13.3). Step the first call to puts through puts@plt, the GOT slot, PLT0 and the resolver, watch the slot get rewritten, then see the second call jump straight to libc. Switch to "now" mode to compare with Ubuntu\'s default.' },
    program: {
      realOnly: true,
      note: 'Lists every object the dynamic loader mapped into this process, with its base address, using dl_iterate_phdr. Addresses change between runs because of ASLR.',
      code: C`#define _GNU_SOURCE
#include <stdio.h>
#include <stdint.h>
#include <link.h>
#include <sys/auxv.h>

// Called once for every object the dynamic loader has mapped into this process.
static int show(struct dl_phdr_info *info, size_t size, void *data) {
    (void)size;
    int *n = data;
    printf("%d. base 0x%012lx  %s\n", (*n)++, (unsigned long)info->dlpi_addr,
           info->dlpi_name[0] ? info->dlpi_name : "(the main program)");
    return 0;                     // 0 = keep iterating
}

int main(void) {
    puts("objects mapped by the dynamic loader:");
    int n = 1;
    dl_iterate_phdr(show, &n);
    printf("AT_BASE (where the loader itself was mapped): 0x%lx\n", getauxval(AT_BASE));
    printf("AT_ENTRY (our _start):                        0x%lx\n", getauxval(AT_ENTRY));
    printf("&puts as seen from main:                      %p\n", (void *)(uintptr_t)puts);
    return 0;
}
`,
    },
    internals: [
      "**Call the stub.** The lab program is `main` calling `puts(\"first call\")` and `puts(\"second call\")`, built with `gcc -O0 -g -Wl,-z,lazy`. `objdump -d` shows both calls as `e8 .. .. .. .. call 1050 <puts@plt>`. The stub is `1050: endbr64` / `1054: jmp QWORD PTR [rip+0x2fa6] # 4000 <puts@GLIBC_2.2.5>`. `readelf -r` shows the matching `R_X86_64_JUMP_SLOT` at offset 0x4000 in `.got.plt`.",
      "**Resolve on first call.** Before the first call (gdb, ASLR off, load base 0x555555554000), `x/gx 0x555555558000` gives `0x0000555555555030`. That is a lazy stub in `.plt`: `1030: endbr64` / `push 0x0` (the relocation index of puts) / `jmp 1020` (PLT0). PLT0 does `push QWORD PTR [GOT+8]` (the loader's `link_map` for this object, 0x7ffff7ffe2e0 at run time) and `jmp QWORD PTR [GOT+16]`, which holds `_dl_runtime_resolve_xsave` in ld-linux-x86-64.so.2. That routine saves registers and calls `_dl_fixup`. It looks the name up in the loaded libraries, writes the result into the slot and jumps there.",
      "**Jump straight on later calls.** Before the second call the same slot holds `0x00007ffff7c879d0`, and gdb's `info symbol` says `puts in section .text of /lib/x86_64-linux-gnu/libc.so.6`. From now on `puts@plt` is one indirect jump. In the default build (`-z now`; `readelf -d` shows `FLAGS BIND_NOW` and `FLAGS_1 NOW PIE`) the slot already holds the libc address at the first line of main. With full RELRO the page holding it is read-only.",
      "**Search order.** Lookups follow the **global scope** order: the executable first, then its NEEDED libraries breadth-first, with `LD_PRELOAD` libraries inserted right after the executable. The first definition found wins. That is how tools like `LD_PRELOAD=libfaketime.so` replace library functions. It is also why a function in your own program with a library name can silently replace it (see Debug).",
      "**Other relocations.** The loader also handles `R_X86_64_RELATIVE` (add the load base: needed for every stored pointer in a PIE), `R_X86_64_GLOB_DAT` (fill a GOT slot for a data symbol or for a function whose address is taken) and copy relocations (`R_X86_64_COPY`), which an executable may use for variables that live in a library, such as `stdout`. Set `LD_DEBUG=bindings` or `LD_DEBUG=libs` before running a program and the loader prints what it does.",
    ],
    experiments: [
      'Run the program twice and compare the bases. Which objects move? (All of them: ASLR.)',
      'Look for linux-vdso.so.1. No such file exists on disk: the kernel maps this small library into every process to speed up calls like clock_gettime.',
      'Compare AT_BASE with the base of ld-linux-x86-64.so.2 in the list.',
      'In the lab, switch between lazy and now mode. In which mode is the first call slower?',
    ],
    debug: {
      brief: 'Someone added a logging helper to the program. Now the greeting has disappeared from the output, although printf is still called. Run it.',
      realOnly: true,
      code: C`#include <stdio.h>

// A logging helper someone added. Its name collides with the C library's puts.
int puts(const char *s) {
    (void)s;
    return 0;   // "TODO: send to the log server"
}

int main(void) {
    printf("hello from main\n");
    printf("value = %d\n", 42);
    return 0;
}
`,
      hint: 'gcc rewrites printf("text\\n") with no format conversions into a cheaper call. Which one? And which definition of that function does the loader find first?',
      rootCause: 'gcc replaces printf("hello from main\\n") with puts("hello from main") (it does this even at -O0). The executable defines its own global puts, which comes first in symbol lookup, so the call goes to the do-nothing function. printf("value = %d\\n", 42) has a conversion, stays a printf call, and prints. Defining a function with the name of a standard library function is undefined behaviour in C (the name is reserved).',
      fix: 'Rename the helper (log_puts) or make it static. To intercept a library function on purpose, use LD_PRELOAD or the linker option --wrap=puts, and know that the compiler may change which function is called.',
    },
    quiz: [
      { q: 'Where does a lazily bound GOT slot for puts point before the first call?', options: ['Back into the PLT (a stub that pushes the relocation index)', 'To puts in libc', 'To address 0', 'To main'], answer: 0, explain: 'The real value was 0x555555555030: the stub at .plt+0x10 that pushes 0 and jumps to PLT0 and the resolver.' },
      { q: 'Why does the code call through the GOT instead of directly to libc?', options: ['libc\'s address is only known at run time and code pages must not be patched', 'Direct calls are not supported on x86-64', 'The GOT is faster than a direct call', 'To save memory in libc'], answer: 0, explain: 'Writable data (GOT) is patched instead of code, so code stays read-only and shared.' },
      { q: 'readelf -d shows FLAGS BIND_NOW. When is puts resolved?', options: ['Before main runs', 'On the first call', 'At link time', 'Never: it is static'], answer: 0, explain: 'BIND_NOW makes the loader process all JUMP_SLOT relocations at start-up.' },
    ],
    practical: { task: 'Which program on x86-64 Linux maps the shared libraries before main runs? Give its file name.', accept: ['ld-linux-x86-64.so.2', '/lib64/ld-linux-x86-64.so.2', 'ld.so', 'the dynamic loader'], hint: 'It is named in PT_INTERP.', explain: 'The kernel runs the interpreter named in PT_INTERP: /lib64/ld-linux-x86-64.so.2.' },
  }),

  /* ------------------------------------------------------------------ 11 */
  L({
    id: 'm4-start', title: '_start, C runtime initialization and main()',
    summary: 'main is neither the first nor the last code to run. The C runtime runs before main and exit() runs after it.',
    prerequisites: ['m4-elfsec', 'm4-gotplt', 'm3-callstack'],
    intro: [
      "**main is not where a C program starts.** On `execve` the kernel loads the program, builds the initial stack and starts at the **entry point** in the ELF header. For a dynamic executable it starts the dynamic loader first, which then jumps to that entry point: **_start**, which gcc linked in from `Scrt1.o`. `_start` is part of the **C runtime (CRT)**, the start-up and shut-down code in every C program.",
      "The kernel leaves the arguments on the stack: `argc`, the `argv` pointers ending with NULL, the environment pointers (**envp**) ending with NULL, then the **auxiliary vector** (auxv). auxv holds key/value pairs such as `AT_PHDR` (where the program headers are), `AT_ENTRY` (the entry point), `AT_BASE` (where the loader is), `AT_PAGESZ` (4096 here) and `AT_RANDOM` (16 random bytes, used for the stack-protector canary).",
      "`_start` is a few instructions of assembly. It clears `rbp` to mark the outermost stack frame, takes argc and argv from the stack, aligns the stack to 16 bytes and calls glibc's **__libc_start_main** with the address of `main`. That function finishes setting up the C library, runs the **constructors** (functions in `.init_array`), then calls `main(argc, argv, envp)`.",
      "When main returns, its return value goes to `exit()`. exit runs the functions registered with **atexit** (last registered first) and the **destructors** in `.fini_array`. It flushes and closes stdio streams, then makes the `exit_group` system call, which ends the process. That is why buffered output survives `return 0`. **exit vs _exit**: `_exit` skips all of these steps and ends the process at once.",
    ],
    terms: [
      { term: '_start', meaning: 'The ELF entry point of a C program, from the C runtime object (Scrt1.o / crt1.o). It calls __libc_start_main.' },
      { term: '__libc_start_main', meaning: 'glibc function that initialises the library, runs constructors, calls main and passes its result to exit.' },
      { term: 'C runtime (CRT)', meaning: 'Start-up and shut-down code linked into every C program: crt1/Scrt1, crti/crtn, crtbegin/crtend.' },
      { term: 'Auxiliary vector (auxv)', meaning: 'Key/value pairs the kernel places after envp on the initial stack: AT_PHDR, AT_ENTRY, AT_BASE, AT_PAGESZ, AT_RANDOM ...' },
      { term: 'Constructor', meaning: 'A function run before main, listed in .init_array; in GNU C, marked __attribute__((constructor)).' },
      { term: 'Destructor', meaning: 'A function run during exit, listed in .fini_array; __attribute__((destructor)).' },
      { term: 'atexit', meaning: 'Registers a function for exit() to call; handlers run in reverse order of registration.' },
      { term: 'exit vs _exit', meaning: 'exit runs handlers and flushes stdio, then ends the process; _exit ends the process immediately.' },
      { term: 'envp', meaning: 'Array of "NAME=value" strings: the environment, passed after argv.' },
    ],
    program: {
      realOnly: true,
      note: 'Constructor, main, atexit handler and destructor print in the order the runtime calls them. (constructor/destructor attributes are GNU C extensions, accepted by gcc even in -std=c17 mode.)',
      code: C`#include <stdio.h>
#include <stdlib.h>

static void before_main(void) __attribute__((constructor));
static void after_main(void) __attribute__((destructor));

static int initialised_global = 5;   // .data: copied from the file by the loader
static int zero_global;              // .bss: zero-filled memory, not stored in the file

static void before_main(void) { puts("1. constructor (from .init_array) runs before main"); }
static void after_main(void)  { puts("5. destructor (from .fini_array) runs last"); }
static void at_exit_handler(void) { puts("4. atexit handler runs when exit() starts"); }

int main(int argc, char **argv, char **envp) {
    int nenv = 0;
    while (envp[nenv]) nenv++;
    atexit(at_exit_handler);
    printf("2. main: argc=%d argv[0]=%s, %d environment strings\n", argc, argv[0], nenv);
    printf("3. globals are ready: initialised_global=%d zero_global=%d\n", initialised_global, zero_global);
    return 0;                         // same as exit(0): the runtime calls exit for us
}
`,
    },
    internals: [
      "**Enter.** The real `_start` of the hello program (objdump, gcc 13.3 / glibc 2.39): `endbr64` · `xor ebp,ebp` · `mov r9,rdx` (rdx holds a function the loader wants called at exit, passed on as rtld_fini) · `pop rsi` (argc) · `mov rdx,rsp` (argv) · `and rsp,0xfffffffffffffff0` (16-byte alignment) · `push rax` · `push rsp` · `xor r8d,r8d` · `xor ecx,ecx` · `lea rdi,[rip+0xca] # 1149 <main>` · `call QWORD PTR [rip+0x2f53] # 3fd8 <__libc_start_main@GLIBC_2.34>` · `hlt`. The `hlt` is never reached: __libc_start_main does not return.",
      "**Call main.** A gdb backtrace from inside main (with `set backtrace past-main on`) shows the chain: `#0 main (argc=1, ...) at crt.c:12`, `#1 __libc_start_call_main (...) at ../sysdeps/nptl/libc_start_call_main.h:58`, `#2 __libc_start_main_impl (main=0x5555555551d7 <main>, argc=1, ...) at ../csu/libc-start.c:360`, `#3 _start ()`. A breakpoint in the constructor shows `#1 call_init (...) at ../csu/libc-start.c:145` instead: constructors are called from __libc_start_main before main.",
      "**Read auxv.** `info auxv` in gdb lists the auxiliary vector for this program, for example `AT_PAGESZ System page size 4096`, `AT_PHDR Program headers for program 0x555555554040`, `AT_PHNUM 13`, `AT_BASE Base address of interpreter 0x7ffff7fc5000`, `AT_ENTRY Entry point of program 0x5555555550a0`, `AT_RANDOM Address of 16 random bytes`, `AT_PLATFORM x86_64`. The loader uses AT_PHDR to find the program's dynamic section and AT_ENTRY to know where to jump when it is done.",
      "**Globals.** Nothing in the C runtime copies .data or clears .bss for a normal Linux program. The kernel (and, for libraries, the loader) maps .data from the file and maps zero-filled pages for .bss. Bare-metal microcontrollers have no loader: there the start-up code does copy .data from flash to RAM and clear .bss before calling main.",
      "**Shut down.** The real output shows `4. atexit handler` before `5. destructor`. atexit handlers and the destructor mechanism share one list, run in reverse order of registration. The loader's own handler, which runs the `.fini_array` destructors, was registered by __libc_start_main before main ran. So main's later atexit registration runs first. Calling `_exit`, or crashing, skips all of it, including the stdio flush.",
    ],
    experiments: [
      'Run the program and count the environment strings. They are the sandbox\'s environment, not yours.',
      'Register a second atexit handler after the first and predict the order.',
      'Replace return 0 with exit(3). What changes for the handlers? (Nothing: returning from main is exit.)',
    ],
    debug: {
      brief: 'A tool prints its result and exits quickly with _exit. In the terminal and in a pipe, the result never appears. Run it.',
      realOnly: true,
      code: C`#include <stdio.h>
#include <unistd.h>

int main(void) {
    printf("result: 42");          // no newline: stays in stdio's buffer
    _exit(0);                      // leaves at once: no flush
}
`,
      hint: 'printf does not write to the file descriptor immediately. Who flushes the buffer, and does _exit call it?',
      rootCause: 'printf stores the text in stdout\'s buffer (line-buffered on a terminal, fully buffered in a pipe; without a newline neither flushes). _exit ends the process with the exit_group system call immediately, without running exit()\'s steps: no atexit handlers, no destructors, no fflush. The buffered bytes are lost.',
      fix: 'Return from main or call exit(0), or call fflush(stdout) before _exit. _exit is meant for child processes after fork, where flushing the parent\'s copied buffers would duplicate output.',
    },
    quiz: [
      { q: 'What is the ELF entry point of a normal C program on Linux?', options: ['_start', 'main', '__libc_start_main', '_init'], answer: 0, explain: 'readelf -h shows the address of _start (0x1060 in hello); main was at 0x1149.' },
      { q: 'Where does main\'s return value go?', options: ['It is passed to exit(), which ends the process with that status', 'Nowhere', 'Into errno', 'Back to _start, which ignores it'], answer: 0, explain: '__libc_start_call_main calls exit(main(argc, argv, envp)).' },
      { q: 'A program registers atexit(a) and then atexit(b). In which order do they run?', options: ['b, then a', 'a, then b', 'Only b', 'In an unspecified order'], answer: 0, explain: 'C requires exit handlers to run in the reverse order of registration.' },
    ],
    practical: { task: 'Run the program. What does the line about the globals print for zero_global?', accept: ['0', 'zero', 'zero_global=0'], hint: 'It is a static variable without an initialiser.', explain: 'Objects with static storage duration and no initialiser start as zero: zero_global is in .bss.' },
  }),

  /* ------------------------------------------------------------------ 12 */
  L({
    id: 'm4-abi', title: 'ABI and calling conventions', level: 'advanced',
    summary: 'The System V AMD64 ABI fixes where arguments and results go and which registers a function must give back unchanged.',
    prerequisites: ['m4-compile', 'm3-callstack', 'm3-functions'],
    intro: [
      "An **API** is a contract in source code: function names, parameter types, headers. An **ABI** is the contract at the machine level: type sizes and alignment, struct layout, how arguments are passed and results returned, which registers a function may destroy, the stack layout, symbol names and the object file format. **Code from different compilers can call each other only if they follow the same ABI.** Windows x64 passes the first four arguments in rcx, rdx, r8, r9 and reserves 32 bytes of stack \"shadow space\"; 32-bit x86 Linux passes all arguments on the stack. So the ABI is part of the target, alongside the CPU.",
      "Linux on x86-64 uses the **System V AMD64 ABI** (psABI). Its **calling convention**: the first six integer or pointer arguments go in **rdi, rsi, rdx, rcx, r8, r9**, in that order. The first eight floating-point arguments go in **xmm0–xmm7**. The rest are pushed on the stack, right to left, in 8-byte slots. An integer result comes back in **rax** (32-bit values in eax), a floating-point result in **xmm0**.",
      "The two register sets are counted separately. For `double mix(int i, double x, long j, double y, char *p)`, gcc puts i in edi, x in xmm0, j in rsi, y in xmm1 and p in rdx. Integers fill the integer registers in order and doubles fill the xmm registers in order, however they are interleaved. A **variadic function** such as printf cannot know its argument types, so the caller also sets al to (an upper bound of) the number of vector registers used.",
      "A **caller-saved register** may be overwritten by any call: rax, rcx, rdx, rsi, rdi, r8–r11, all xmm. A **callee-saved register** must be restored before returning: rbx, rbp, r12–r15, and of course rsp. **Stack alignment**: at every `call` instruction rsp must be a multiple of 16, so functions can use aligned SSE instructions on stack data. The **red zone** is 128 bytes below rsp that a function may use without moving rsp.",
    ],
    terms: [
      { term: 'ABI', meaning: 'Application Binary Interface: machine-level rules (calling convention, type layout, registers, object format) that compiled code must agree on.' },
      { term: 'API', meaning: 'Application Programming Interface: the source-level contract (names, types, headers).' },
      { term: 'Calling convention', meaning: 'The part of the ABI that says where arguments and return values go and who saves which registers.' },
      { term: 'System V AMD64 ABI', meaning: 'The ABI used by Linux, BSD and macOS on x86-64.' },
      { term: 'Caller-saved register', meaning: 'May be overwritten by any call; the caller must save it if it needs the value afterwards.' },
      { term: 'Callee-saved register', meaning: 'A function must preserve it: restore the original value before returning (rbx, rbp, r12–r15).' },
      { term: 'Stack alignment', meaning: 'rsp is a multiple of 16 at each call instruction (so rsp ≡ 8 mod 16 on function entry, after the return address is pushed).' },
      { term: 'Red zone', meaning: '128 bytes below rsp that a function may use without moving rsp; signal handlers will not clobber it. (The Linux kernel is compiled without it.)' },
      { term: 'Variadic function', meaning: 'A function like printf with ... parameters. In this ABI the caller sets al to (an upper bound of) the number of vector registers used.' },
    ],
    lab: { id: 'm4-asm', props: { view: 'abi' }, caption: 'Build an argument list, step through the assignment of each argument to a register or a stack slot, and compare with the real gcc 13.3 -O0 code for sum8 and mix.' },
    program: {
      realOnly: true,
      note: 'Real gcc build (the simulator has no floating point). sum8 needs two stack arguments; mix mixes integer and floating-point arguments. The assembly gcc 13.3 produced for the calls is quoted in Internals.',
      code: C`#include <stdio.h>

// 8 integer arguments: a..f travel in rdi, rsi, rdx, rcx, r8, r9; g and h on the stack.
long sum8(int a, int b, int c, int d, int e, int f, int g, int h) {
    return a + b + c + d + e + f + g + h;
}

// Integer and floating-point arguments are counted separately:
// i -> edi, x -> xmm0, j -> rsi, y -> xmm1, p -> rdx. The double result returns in xmm0.
double mix(int i, double x, long j, double y, const char *p) {
    return i + x + j + y + *p;
}

int main(void) {
    char ch = 1;
    long s = sum8(1, 2, 3, 4, 5, 6, 7, 8);
    double m = mix(10, 1.5, 20, 2.5, &ch);
    printf("sum8 = %ld\n", s);
    printf("mix  = %.1f\n", m);
    return 0;
}
`,
    },
    internals: [
      "**Caller loads.** The call to sum8 at -O0 (gcc 13.3, `-masm=intel -fno-asynchronous-unwind-tables -fcf-protection=none -fno-stack-protector`): `push 8` · `push 7` · `mov r9d, 6` · `mov r8d, 5` · `mov ecx, 4` · `mov edx, 3` · `mov esi, 2` · `mov edi, 1` · `call sum8` · `add rsp, 16`. Stack arguments are pushed last-first, so the 7th ends up at the lower address. The caller removes them afterwards (`add rsp, 16`). 32-bit `int` arguments use the 32-bit register names (edi, r9d); writing a 32-bit register clears the upper half.",
      "**Callee reads.** Inside sum8 the frame is `push rbp` / `mov rbp, rsp`, so the return address is at 8[rbp] and the stack arguments at **16[rbp]** (g) and **24[rbp]** (h). gcc reads them with `mov eax, DWORD PTR 16[rbp]` and `mov eax, DWORD PTR 24[rbp]`. a..f are first copied from the registers to -4[rbp] ... -24[rbp]. sum8 never moves rsp down: it is a leaf function using the red zone below rsp. Because the return type is long, `cdqe` sign-extends the int result in eax into rax.",
      "**Mix the sets.** The call to mix: `lea rdx, -17[rbp]` (p) · `movsd xmm0, QWORD PTR .LC0[rip]` then `movapd xmm1, xmm0` (y = 2.5) · `mov esi, 20` (j) · `movq xmm0, rax` (x = 1.5, loaded via rax) · `mov edi, 10` (i) · `call mix` · `movq rax, xmm0` (the double result). The constants live in .rodata as raw IEEE-754 bit patterns (`.long 0` / `.long 1074003968` is 2.5).",
      "**Variadic calls.** You will often see `mov eax, 0` just before `call printf`. For variadic functions the caller puts in al the number of vector registers used for arguments (an upper bound), so printf's prologue knows whether to save xmm0–7. The callee cannot know the types of variadic arguments. A mismatch between format and arguments is therefore undefined behaviour: printf looks in the wrong register (see Debug).",
      "**Structs.** Structs are classified field by field. Up to 16 bytes of integers travel in one or two integer registers, doubles in xmm registers. Bigger ones are passed in memory (a copy on the stack). A large struct return uses a hidden pointer argument in rdi to memory the caller provides. So changing a struct's fields in a library header changes the ABI, and every program using it must be rebuilt.",
    ],
    experiments: [
      'Run the program and check 36 and 35.0 by hand.',
      'Add a ninth int parameter to sum8 (and an argument 9). Predict where it lands relative to rbp inside sum8: 32[rbp].',
      'In the lab, build (double ×9). Where does the ninth double go? (On the stack: only xmm0–xmm7 are used for arguments.)',
    ],
    debug: {
      brief: 'The price prints as a strange integer. gcc warned, but the build log was not read. Run it.',
      realOnly: true,
      code: C`#include <stdio.h>

int main(void) {
    double price = 2.5;
    printf("price = %d\n", price);   // %d expects an int
    return 0;
}
`,
      hint: 'Which register does the caller put a double argument in? Where does printf look for a %d argument?',
      rootCause: "The format and argument types do not match, which is undefined behaviour. Under the System V ABI the caller passes price in xmm0 (and sets al = 1), but %d makes printf read the next integer argument from esi, which holds whatever value was left there. gcc 13 warns: format '%d' expects argument of type 'int', but argument 2 has type 'double' [-Wformat=]. On this machine one run printed price = 1031944.",
      fix: 'Use %f (or %.2f) for double; build with -Wall -Werror=format so such mismatches stop the build.',
    },
    quiz: [
      { q: 'f(long a, long b, long c) is called. Which register holds c?', options: ['rdx', 'rcx', 'r8', 'the stack'], answer: 0, explain: 'Integer arguments: rdi, rsi, rdx, rcx, r8, r9. The third is rdx.' },
      { q: 'g(double x, int n). Where does n go?', options: ['edi', 'esi', 'xmm1', 'the stack'], answer: 0, explain: 'Integer and SSE registers are counted separately: n is the first integer argument.' },
      { q: 'A function wants to use rbx for its own variable. What must it do?', options: ['Save rbx (e.g. push) and restore it before returning', 'Nothing: rbx is caller-saved', 'Use rbx only for return values', 'Ask the caller to save it'], answer: 0, explain: 'rbx is callee-saved in the System V ABI.' },
      { q: 'Inside sum8 (with push rbp / mov rbp, rsp), where is the 7th argument?', options: ['16[rbp]', '8[rbp]', '-8[rbp]', 'r10'], answer: 0, explain: '0[rbp] is the saved rbp, 8[rbp] the return address, 16[rbp] the first stack argument.' },
    ],
    practical: { task: 'In the System V AMD64 ABI, which register holds the FIRST integer or pointer argument?', accept: ['rdi', 'edi', '%rdi'], hint: 'The order is rdi, rsi, rdx, rcx, r8, r9.', explain: 'rdi (its 32-bit half edi for an int).' },
  }),

  /* ------------------------------------------------------------------ 13 */
  L({
    id: 'm4-opt', title: 'Compiler optimization levels',
    summary: 'Each -O level changes the instructions gcc emits, never the meaning of a correct program. Higher is not automatically faster.',
    prerequisites: ['m4-compile', 'm4-abi', 'm3-ub'],
    intro: [
      "An **optimisation level** tells gcc how hard to work on making the code faster or smaller. **A correct program must behave the same at every level; only the instructions change.** The choices: `-O0` (the default: no optimisation), `-O1`, `-O2`, `-O3`, `-Os` (small code), `-Oz` (even smaller), `-Og` (optimise but keep debugging pleasant) and `-Ofast` (-O3 plus permission to break strict floating-point rules).",
      "At **-O0** gcc translates each statement on its own and keeps every variable in its stack slot, so a debugger can show and change any variable at any line. At **-O1** and **-O2** it keeps values in registers, drops unused computations and simplifies expressions. It does **inlining** of small functions and **constant folding**: results it can compute at compile time. **-O3** goes further, for example with loop **vectorisation**: SIMD instructions that work on 4 ints at once. **-Os** and **-Oz** aim for size, **-Og** for easy debugging.",
      "Each level is a set of individual `-f` options. On this machine `gcc -Q --help=optimizers` lists 52 enabled at -O0, 137 at -O2 and 150 at -O3. Most Debian and Ubuntu packages are built with -O2, and so is the Linux kernel in its default configuration (it also offers -Os).",
      "Optimisation makes **undefined behaviour** visible. The optimiser may assume your program never overflows a signed int, never reads out of bounds and never dereferences NULL, and transform the code on that basis. A bug that \"works\" at -O0 may behave differently at -O2. That is not a compiler bug: the program had no defined meaning to begin with. **-fwrapv** defines signed overflow as wrapping and removes that one source of UB.",
    ],
    terms: [
      { term: '-O0', meaning: 'No optimisation (default). Fast compiles, each variable in memory, easiest to debug.' },
      { term: '-O1 / -O2', meaning: 'Standard optimisation; -O2 is the usual choice for release builds.' },
      { term: '-O3', meaning: 'Adds aggressive optimisations, e.g. loop vectorisation and more inlining; code may grow.' },
      { term: '-Os / -Oz', meaning: 'Optimise for size (-Oz more aggressively).' },
      { term: '-Og', meaning: 'Optimisations that do not interfere with debugging.' },
      { term: 'Inlining', meaning: 'Replacing a call with a copy of the function body, removing call overhead and enabling further simplification.' },
      { term: 'Constant folding', meaning: 'Computing expressions with known values at compile time (13 + 5 becomes 18).' },
      { term: 'Vectorisation (SIMD)', meaning: 'Using instructions that process several values at once, e.g. paddd adds four 32-bit ints.' },
      { term: '-fwrapv', meaning: 'Option that defines signed overflow as wrapping, removing that source of undefined behaviour.' },
    ],
    lab: { id: 'm4-asm', props: { view: 'opt' }, caption: 'The real assembly gcc 13.3 produced for sum_to and square_plus at -O0, -O1, -O2, -O3 and -Os. Choose n, run each version instruction by instruction and compare how many instructions and memory accesses it needs. Real measured timings are included.' },
    program: {
      note: 'The program\'s output is the same at every optimisation level. Step it here; the lab and Internals show the real instructions each level produces.',
      code: C`#include <stdio.h>

int sum_to(int n) {
    int s = 0;
    for (int i = 1; i <= n; i++)
        s += i;
    return s;
}

int square_plus(int x) {
    int y = x * x;
    return y + 1;
}

int main(void) {
    // The result must be the same at every optimisation level; only the code changes.
    printf("sum_to(10) = %d\n", sum_to(10));
    printf("sum_to(100) = %d\n", sum_to(100));
    printf("square_plus(7) = %d\n", square_plus(7));
    return 0;
}
`,
    },
    internals: [
      "**Registers instead of memory.** square_plus at -O0 is 10 instructions: frame setup, x stored to -20[rbp], reloaded, `imul eax, eax`, stored to -4[rbp] as y, reloaded, `add eax, 1`, `pop rbp`, `ret`. At -O1, -O2, -O3 and -Os it is the same 3 instructions: `imul edi, edi` / `lea eax, 1[rdi]` / `ret`. No stack frame, no memory traffic: x stays in the register it arrived in.",
      "**Loops.** sum_to at -O0 keeps s and i in memory, so each iteration does a load, an add to memory and a compare with memory. -O1 keeps both in registers (`add edx, eax` / `add eax, 1` / `cmp eax, edi` / `jne`). -O2 also handles one odd iteration first, then does two iterations per pass with `lea edx, 1[rdx+rax*2]` (s += i + (i+1)). -O3 vectorises: `paddd xmm0, xmm2` adds four partial sums at once, followed by a fully unrolled tail. -Os produces the shortest loop. `size` of the object file (text column): -O0 198 bytes, -O1 147, -O2 187, -O3 363, -Os 131.",
      "**Measure.** On this machine (Intel Xeon E5-2696 v4, sum_to(60000) called 20 000 times, only opt.c compiled at each level, two runs each): -O0 3.93 s / 3.72 s, -O1 0.60 / 0.61, -O2 0.86 / 0.73, -O3 0.23 / 0.22, -Os 0.58 / 0.65. -O2 was slower than -O1 although its loop runs half as many times. A likely reason: on this CPU generation a three-part `lea` takes about 3 cycles and sits on the chain of additions to s, so each pass waits for the previous one. Timings depend on the CPU, the data and the surrounding code. Measure your real workload instead of assuming a higher level is faster.",
      "**Debugging cost.** Optimisation changes what the debugger can show: variables are \"optimized out\", lines run out of order, functions disappear into their callers. That is why the sandbox and gdb sessions in this course use -O0, and why -Og exists. Release builds still keep separate debug information (`-g -O2`) so crash reports can be decoded.",
      "**UB exposed.** The Debug program: `int sum = a + 100; return sum < a;`. At -O0 gcc emits the add and the compare; on x86 the add wraps, so it \"detects\" overflow. At -O1 and above the whole function becomes `xor eax, eax` / `ret`: signed overflow cannot happen in a valid program, so a + 100 < a is always false. With `-fwrapv` overflow is defined as wrapping and -O2 detects it again. Even at -O0, gcc 13 folds the one-expression form `a + 100 < a` to 0.",
    ],
    experiments: [
      'Run the program. Then compute sum_to(100) with the formula n(n+1)/2 and compare.',
      'In the lab, run sum_to with n = 10 at -O0 and -O1. Compare the executed instruction counts and memory accesses.',
      'Find the instruction in the -O3 listing that adds four ints at once.',
    ],
    debug: {
      brief: 'An overflow check works in the debug build (-O0) but never fires in the release build (-O2). Run it here at -O0, then read what -O2 does.',
      realOnly: true,
      code: C`#include <stdio.h>
#include <limits.h>

// Returns 1 if a + 100 would overflow. (It is written the wrong way.)
int will_overflow(int a) {
    int sum = a + 100;          // signed overflow here is undefined behaviour
    return sum < a;
}

int main(void) {
    int big = INT_MAX - 50;
    if (will_overflow(big))
        printf("overflow detected for %d\n", big);
    else
        printf("no overflow for %d\n", big);
    return 0;
}
`,
      hint: 'Does `a + 100` have a defined value when it does not fit in int? What may the optimiser conclude about `sum < a`?',
      rootCause: 'The check computes the overflowing sum first, which is undefined behaviour. At -O0 the x86 add instruction happens to wrap, so this run prints "overflow detected for 2147483597". With gcc 13.3 at -O1, -O2, -O3 and -Os the function compiles to `xor eax, eax; ret` and the program prints "no overflow for 2147483597": the compiler assumed overflow never happens, so sum < a is always false.',
      fix: 'Test before computing, using only defined operations: return a > INT_MAX - 100; or use __builtin_add_overflow(a, 100, &sum). Compile tests with -fsanitize=undefined to catch such cases.',
    },
    quiz: [
      { q: 'Which level is the default if you pass no -O option?', options: ['-O0', '-O2', '-Os', '-Og'], answer: 0, explain: 'gcc does not optimise unless asked.' },
      { q: 'At -O2, what did gcc 13 produce for square_plus?', options: ['imul edi, edi / lea eax, 1[rdi] / ret', 'The same 10 instructions as -O0', 'A call to a library function', 'Nothing: it was removed'], answer: 0, explain: 'Three instructions with no stack frame. (When it is called with a constant, gcc typically inlines and folds it too.)' },
      { q: 'A program prints different results at -O0 and -O2. What is the most likely cause?', options: ['Undefined behaviour in the program', 'A bug in gcc', '-O2 uses a different C standard', 'The CPU runs -O2 code differently'], answer: 0, explain: 'Compiler bugs exist but are rare; UB such as signed overflow, uninitialised reads or out-of-bounds access is the usual reason.' },
    ],
    practical: { task: 'Run the program. What does it print for sum_to(100)?', accept: ['5050'], hint: '1 + 2 + ... + 100.', explain: '100 × 101 / 2 = 5050, at every optimisation level.' },
  }),

  /* ------------------------------------------------------------------ 14 */
  L({
    id: 'm4-cross', title: 'Cross-compilation',
    summary: 'Cross-compilation builds on one machine a program for a different CPU or system, using the target\'s triplet, sysroot and ABI.',
    prerequisites: ['m4-cond', 'm4-abi', 'm1-endian'],
    intro: [
      "**Cross-compilation** means building on one machine for another. In GNU terms (**build / host / target**), the build machine is where you compile, say an x86-64 laptop. The host is where the program will run, say a 64-bit Arm switch control CPU. A **cross compiler** runs on one architecture and emits code for another. Embedded Linux, routers, phones and network switches are almost always built this way: the target is too slow or has no compiler.",
      "Toolchains are named by a **target triplet**: `architecture-vendor-os[-abi]`. `gcc -dumpmachine` on this machine prints `x86_64-linux-gnu`. A cross compiler for 64-bit Arm Linux is typically called `aarch64-linux-gnu-gcc`; for 32-bit Arm with hardware floating point, `arm-linux-gnueabihf-gcc`. None is installed here, so this lesson shows only what runs here. This gcc is a **multilib** compiler, though: `gcc -m32` builds 32-bit x86 code.",
      "A cross toolchain needs more than a compiler. It needs an assembler and linker for the target, and a **sysroot**: a directory tree with the target's headers and libraries (`usr/include`, `lib/libc.so.6` built for that CPU). **Compile against the target's headers and link against the target's libraries, never the build machine's.** To test the result without the device, **QEMU user mode** runs a binary for another CPU on the build machine.",
      "Code written for one target can carry hidden assumptions. The size of `long`: 8 bytes on x86-64 and AArch64 Linux, 4 bytes on 32-bit Linux and on 64-bit Windows. **Endianness**: x86 and most Arm systems are little-endian; some older network CPUs such as PowerPC are big-endian. Alignment rules and the calling convention differ too. The compiler's predefined macros (`__aarch64__`, `__SIZEOF_LONG__`, `__BYTE_ORDER__`) let code adapt.",
    ],
    terms: [
      { term: 'Cross compiler', meaning: 'A compiler that runs on one architecture and generates code for another.' },
      { term: 'Build / host / target', meaning: 'GNU terms: where the tools are built, where the result runs, and (for compilers) what code the result generates.' },
      { term: 'Target triplet', meaning: 'arch-vendor-os[-abi] naming a platform, e.g. x86_64-linux-gnu, aarch64-linux-gnu, arm-linux-gnueabihf.' },
      { term: 'Sysroot', meaning: 'A directory containing the target\'s headers and libraries; gcc --sysroot=DIR uses it instead of /.' },
      { term: 'Multilib', meaning: 'One compiler that can build for several ABIs of the same CPU family, e.g. gcc -m32 on x86-64.' },
      { term: 'QEMU user mode', meaning: 'An emulator (qemu-aarch64) that runs a binary for another CPU on the build machine, useful for testing cross builds.' },
      { term: 'Endianness', meaning: 'The order in which a multi-byte value\'s bytes are stored in memory: little-endian (least significant first) or big-endian.' },
    ],
    lab: { id: 'm4-cpp', props: { preset: 'target' }, caption: 'The same source preprocessed for different targets. Choose a target and the lab sets the predefined macros (__x86_64__, __aarch64__, __SIZEOF_LONG__, __BYTE_ORDER__ ...) as that target\'s compiler would, then watch which branches survive. The x86-64 values are real gcc 13.3 output; the other targets use documented values and are labelled as not captured here.' },
    program: {
      realOnly: true,
      note: 'Prints facts about the target the program was compiled for, using predefined macros and sizeof. Built for another target, the same source would print different values.',
      code: C`#include <stdio.h>
#include <stdint.h>

// The compiler predefines macros that describe the TARGET it generates code for.
int main(void) {
#if defined(__x86_64__)
    const char *arch = "x86-64";
#elif defined(__aarch64__)
    const char *arch = "AArch64 (64-bit Arm)";
#elif defined(__i386__)
    const char *arch = "i386 (32-bit x86)";
#elif defined(__riscv)
    const char *arch = "RISC-V";
#else
    const char *arch = "unknown";
#endif
    printf("target CPU:      %s\n", arch);
    printf("sizeof(long):    %zu bytes\n", sizeof(long));
    printf("sizeof(void *):  %zu bytes\n", sizeof(void *));
#if __BYTE_ORDER__ == __ORDER_LITTLE_ENDIAN__
    puts("byte order:      little-endian");
#else
    puts("byte order:      big-endian");
#endif
    uint32_t x = 0x11223344;
    unsigned char *b = (unsigned char *)&x;
    printf("0x11223344 in memory: %02x %02x %02x %02x\n", b[0], b[1], b[2], b[3]);
    return 0;
}
`,
    },
    internals: [
      "**Switch target.** This machine's gcc is a **multilib** compiler: `gcc -m32` generates 32-bit x86 code, which shows the target effect without a separate toolchain. Real transcript: `$ gcc -m32 -c f.c -o f32.o` · `$ file f64.o f32.o` → `f64.o: ELF 64-bit LSB relocatable, x86-64` and `f32.o: ELF 32-bit LSB relocatable, Intel 80386`. `echo | gcc -m32 -dM -E - | grep ...` gives `#define __i386__ 1` and `#define __SIZEOF_LONG__ 4`; without -m32 it gives `__SIZEOF_LONG__ 8` and `__x86_64__ 1`.",
      "**ABI changes.** `long add_longs(long a, long b)` compiled for x86-64 receives a and b in rdi and rsi; the i386 object reads them from the stack: `mov edx,DWORD PTR [ebp+0x8]` / `mov eax,DWORD PTR [ebp+0xc]`. And `long big = 5000000000;` compiles silently for x86-64 but `gcc -m32 -c` warns: `overflow in conversion from 'long long int' to 'long int' changes value from '5000000000' to '705032704' [-Woverflow]`.",
      "**Link needs a sysroot.** Compiling is not enough: you also need the target's C library. `gcc -m32 t.c -o t32` with `#include <stdio.h>` fails on this machine with `/usr/include/stdio.h:28:10: fatal error: bits/libc-header-start.h: No such file or directory`, because the 32-bit glibc development files (the 32-bit sysroot, package gcc-multilib on Ubuntu) are not installed. A cross toolchain for Arm has the same need, met by its own sysroot.",
      "**Build systems.** Build tools take the target with options such as `./configure --host=aarch64-linux-gnu`, a CMake **toolchain file** that sets `CMAKE_C_COMPILER` and `CMAKE_SYSROOT`, or `make ARCH=arm64 CROSS_COMPILE=aarch64-linux-gnu-` for the Linux kernel. Large projects often build inside containers with the cross toolchain preinstalled; SONiC images, for example, can be built for amd64, arm64 and armhf.",
      "**Test.** Cross-built programs are tested on the target, or on the build machine through **QEMU user-mode emulation** (`qemu-aarch64 -L /usr/aarch64-linux-gnu ./prog`), which translates the target's instructions and system calls. Running a binary for the wrong architecture directly fails in the kernel with `Exec format error`.",
    ],
    experiments: [
      'Run the program. Why do the bytes of 0x11223344 come out reversed?',
      'In the lab, switch the target to an AArch64 example and then to a 32-bit one. Which branches survive in each case?',
      'Replace sizeof(long) with sizeof(long long). Is it the same on every Linux target? (Yes, 8 bytes, unlike long.)',
    ],
    debug: {
      brief: 'Code that parsed IPv4 addresses on an old big-endian PowerPC control CPU was rebuilt for x86-64. The first octet of 192.168.0.1 now comes out wrong. Run it.',
      realOnly: true,
      code: C`#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint32_t ip = 0xC0A80001;                      // 192.168.0.1 as one 32-bit number
    unsigned char *b = (unsigned char *)&ip;
    // Written and tested on a big-endian PowerPC control CPU, now built for x86-64:
    printf("first octet: %u\n", b[0]);             // meant to print 192
    printf("address: %u.%u.%u.%u\n", b[0], b[1], b[2], b[3]);
    return 0;
}
`,
      hint: 'Which byte of the integer is stored at the lowest address on a little-endian CPU?',
      rootCause: 'The code reads the integer\'s bytes through a char pointer and assumes big-endian order. x86-64 is little-endian, so b[0] is the least significant byte, 0x01: it prints "first octet: 1" and "address: 1.0.168.192".',
      fix: 'Do not depend on memory byte order: extract bytes with shifts, (ip >> 24) & 0xff etc., which give the same result on every target. For network data, convert with ntohl/htonl.',
    },
    quiz: [
      { q: 'What does gcc -dumpmachine print on this machine?', options: ['x86_64-linux-gnu', 'aarch64-linux-gnu', 'i686-pc-linux', 'amd64'], answer: 0, explain: 'The target triplet of the native compiler.' },
      { q: 'sizeof(long) on 32-bit Arm Linux (arm-linux-gnueabihf)?', options: ['4', '8', '2', 'depends on -O level'], answer: 0, explain: '32-bit Linux targets use the ILP32 model: int, long and pointers are 4 bytes.' },
      { q: 'What is a sysroot?', options: ['A directory with the target\'s headers and libraries', 'The root filesystem of the build machine', 'A gcc optimisation level', 'The kernel\'s source tree'], answer: 0, explain: 'The cross compiler searches the sysroot instead of the build machine\'s /usr/include and /lib.' },
    ],
    practical: { task: 'Run the program. What does it print for sizeof(long) on this target, in bytes?', accept: ['8', '8 bytes'], hint: 'Look at the second line.', explain: 'x86-64 Linux is LP64: long and pointers are 8 bytes.' },
  }),

  /* ------------------------------------------------------------------ 15 */
  L({
    id: 'm4-make', title: 'Make, Makefiles and CMake',
    summary: 'A Makefile describes the build as targets, prerequisites and recipes. Make then rebuilds only what changed.',
    prerequisites: ['m4-tu', 'm4-linking'],
    intro: [
      "Typing gcc commands by hand stops working after a few files. **Make** reads a **Makefile** that describes the build as **rules**. Each rule has a **target** (a file to produce), its **prerequisites** (the files it is made from) and a **recipe** (the commands that make it). `prog: main.o util.o` says prog depends on two object files.",
      "Make compares **modification times**. **A target is rebuilt if it is missing or if any prerequisite is newer than it.** Each translation unit becomes its own .o file, so editing util.c rebuilds only util.o and relinks prog; main.o is reused. On a large project that turns a 20-minute build into seconds.",
      "The syntax essentials: recipe lines must start with a **tab character**. **Variables** such as `CC = gcc` and `CFLAGS = -Wall -O2` are used as `$(CC)`. **Automatic variables** name parts of the rule: `$@` the target, `$<` the first prerequisite, `$^` all of them. A **pattern rule** `%.o: %.c` says how to make any .o from its .c. **.PHONY** marks targets that are actions, not files (`.PHONY: clean`). gcc can write a **dependency file** (`-MMD`) listing the headers each .c includes, so Make knows those too.",
      "**CMake** works one level up. You describe targets in `CMakeLists.txt` (`add_executable(prog main.c util.c)`), and CMake **generates** the Makefiles (or Ninja files), header dependencies and platform details included. Many C projects use CMake or Meson. The Linux kernel and many older projects use hand-written Makefiles (with the kernel's Kbuild on top).",
    ],
    terms: [
      { term: 'Make', meaning: 'A tool that rebuilds targets whose prerequisites changed, following rules in a Makefile. GNU Make 4.3 on this machine.' },
      { term: 'Target', meaning: 'What a rule produces, usually a file: prog, main.o.' },
      { term: 'Prerequisite', meaning: 'A file the target is built from; if it is newer, the target is out of date.' },
      { term: 'Recipe', meaning: 'The shell commands under a rule; each line must start with a tab.' },
      { term: 'Automatic variables', meaning: '$@ (target), $< (first prerequisite), $^ (all prerequisites).' },
      { term: 'Pattern rule', meaning: 'A generic rule like %.o: %.c that applies to every matching file name.' },
      { term: '.PHONY', meaning: 'Declares targets such as clean or all that are names of actions, not files.' },
      { term: 'Dependency file (-MMD)', meaning: 'gcc -MMD -MP writes a .d file listing the headers a .c file includes, for Make to include.' },
      { term: 'CMake', meaning: 'A build-system generator: reads CMakeLists.txt and writes Makefiles or Ninja files.' },
    ],
    program: {
      note: 'A model of make\'s decision rule in C, with example timestamps. It replays the real session in Internals: first build, touch util.c, touch util.h. Step it and watch needs_rebuild decide.',
      code: C`#include <stdio.h>

// A model of make's core rule: rebuild a target if it is missing
// or if any prerequisite is newer than it. Times are example "modification times".
#define MISSING -1

int needs_rebuild(int target_time, int dep1, int dep2) {
    if (target_time == MISSING) return 1;
    if (dep1 > target_time) return 1;
    if (dep2 > target_time) return 1;
    return 0;
}

int main(void) {
    // files:         main.c util.c util.h
    int main_c = 10, util_c = 10, util_h = 10;
    int main_o = MISSING, util_o = MISSING, prog = MISSING;
    int clock = 20;                       // "now"

    for (int round = 1; round <= 3; round++) {
        if (round == 2) { util_c = clock; clock++; printf("(touch util.c)\n"); }
        if (round == 3) { util_h = clock; clock++; printf("(touch util.h)\n"); }
        printf("make #%d:", round);
        int any = 0;
        if (needs_rebuild(main_o, main_c, util_h)) { main_o = clock++; printf(" main.o"); any = 1; }
        if (needs_rebuild(util_o, util_c, util_h)) { util_o = clock++; printf(" util.o"); any = 1; }
        if (needs_rebuild(prog, main_o, util_o))   { prog = clock++;   printf(" prog");   any = 1; }
        if (!any) printf(" 'prog' is up to date.");
        printf("\n");
    }
    return 0;
}
`,
    },
    internals: [
      "**Describe.** The Makefile used on this machine (recipe lines start with a tab): `CC = gcc` · `CFLAGS = -std=c17 -Wall -Wextra -O2` · `OBJS = main.o util.o` · `prog: $(OBJS)` → `$(CC) $(CFLAGS) -o $@ $(OBJS)` · `%.o: %.c util.h` → `$(CC) $(CFLAGS) -c $< -o $@` · `.PHONY: clean` · `clean:` → `rm -f prog $(OBJS)`. Both .c files include util.h, which declares `extern int counter;` and `int add(int a, int b);` inside an include guard.",
      "**Rebuild.** Real session with GNU Make 4.3: `$ make` → `gcc -std=c17 -Wall -Wextra -O2 -c main.c -o main.o`, `gcc ... -c util.c -o util.o`, `gcc ... -o prog main.o util.o`. `$ make` again → `make: 'prog' is up to date.` `$ touch util.c; make` → only `-c util.c -o util.o` and the link. `$ touch util.h; make` → both objects and the link, because util.h is a prerequisite of every .o. `make -n clean` prints the commands without running them.",
      "**Track headers.** Listing headers by hand does not scale; gcc can compute them. `gcc -MM main.c util.c` prints `main.o: main.c util.h` and `util.o: util.c util.h`. The usual pattern: compile with `-MMD -MP`, which writes main.d next to main.o, and add `-include $(OBJS:.o=.d)` to the Makefile. Header dependencies are then always exact.",
      "**Run in parallel.** `make -j8` runs up to 8 recipes at once when the dependency graph allows it. That is why missing prerequisites cause builds that fail only sometimes. Make runs each recipe line in its own shell and stops at the first command that returns a non-zero exit status (gcc's errors do).",
      "**Generate with CMake.** Not run here (cmake is not installed on this machine): the equivalent CMakeLists.txt would be `cmake_minimum_required(VERSION 3.16)` · `project(demo C)` · `set(CMAKE_C_STANDARD 17)` · `add_executable(prog main.c util.c)` · `target_compile_options(prog PRIVATE -Wall -Wextra)`, built with `cmake -S . -B build && cmake --build build`. CMake finds header dependencies by itself and keeps build files out of the source tree.",
    ],
    experiments: [
      'Run the model and compare its three lines with the real make session in Internals.',
      'Change the model so util.h is no longer a prerequisite of main.o (pass main_c twice). What does round 3 print now, and why is that dangerous?',
      'Add a fourth round that touches main.c. Which targets rebuild?',
    ],
    debug: {
      brief: 'A developer changed a struct in util.h, ran make, and got a program that misbehaves. The Makefile\'s pattern rule is `%.o: %.c` (util.h is not listed). Real output after `touch util.h`: `$ make -f Makefile.nodep` → `make: \'prog\' is up to date.` A second Makefile written with spaces instead of tabs fails with `Makefile.spaces:6: *** missing separator.  Stop.` What is wrong in each case?',
      hint: 'Make only knows the dependencies you tell it about. And how must a recipe line begin?',
      rootCause: 'Without util.h in the prerequisites, Make sees main.o and util.o as newer than main.c and util.c and does nothing: the objects were compiled with the old header and now disagree with the new struct layout. The second Makefile indents recipes with spaces; GNU Make requires a tab, otherwise it cannot tell a recipe from a new rule.',
      fix: 'List headers as prerequisites, or better, generate them with gcc -MMD -MP and -include the .d files. Indent recipe lines with a real tab (or set .RECIPEPREFIX). When in doubt, make clean and rebuild.',
    },
    quiz: [
      { q: 'prog depends on main.o and util.o. Only main.c changed. What does make rebuild?', options: ['main.o, then prog', 'Everything', 'Only prog', 'Nothing'], answer: 0, explain: 'main.o is older than main.c, so it is rebuilt; then prog is older than main.o and is relinked. util.o is reused.' },
      { q: 'In a rule `prog: main.o util.o`, what is $^ in the recipe?', options: ['main.o util.o', 'prog', 'main.o', 'util.o'], answer: 0, explain: '$^ is all prerequisites, $< only the first, $@ the target.' },
      { q: 'Why declare .PHONY: clean?', options: ['So make runs the recipe even if a file named clean exists', 'To make clean run in parallel', 'To delete .PHONY files', 'It is required for every target'], answer: 0, explain: 'Without it, a file called clean would be up to date and the recipe would never run.' },
    ],
    practical: { task: 'Run the model. Which targets does make #2 rebuild after util.c is touched? (Answer like: util.o prog)', accept: ['util.o prog', 'util.o, prog', 'util.o and prog'], hint: 'main.o does not depend on util.c.', explain: 'Only util.o is older than util.c, and then prog is older than the new util.o.' },
  }),

  /* ------------------------------------------------------------------ 16 */
  L({
    id: 'm4-tools', title: 'Lab: gcc -E/-S/-c, objdump, readelf, nm, ldd, file, size',
    summary: 'Take one small program through every build stage by hand, and look inside each result with the standard tools.',
    prerequisites: ['m4-compile', 'm4-objfile', 'm4-elfsec'],
    intro: [
      "This lab ties the module together. You take one file, `hello.c`, through each stage by hand and look inside every result with the standard gcc and GNU binutils tools. **A handful of commands answers most questions about a binary: what is it, what does it need, what does it contain, and where.**",
      "The stages and their files, **.i / .s / .o**: `gcc -E` gives preprocessed C (.i), `gcc -S` assembly (.s), `gcc -c` an object file (.o), and plain `gcc` the linked executable. The inspection tools: **file** (what kind of file is this?), **size** (how big are code, data and bss?), **nm** (which symbols are defined and undefined?), **objdump** (disassembly, section headers, relocations), **readelf** (every ELF structure: headers, sections, segments, dynamic section, symbols), **ldd** (which shared libraries will be loaded?) and **strings** (printable text inside a binary).",
      "These tools work on any ELF file, including programs you did not build. On a network operating system you use them to check which library version a daemon links against, whether a binary has debug information, or which architecture a package is for.",
    ],
    terms: [
      { term: 'file', meaning: 'Identifies a file type from its content (magic numbers), e.g. ELF 64-bit LSB pie executable.' },
      { term: 'size', meaning: 'Prints text, data and bss sizes of object files and executables.' },
      { term: 'nm', meaning: 'Lists symbols with value and type letter; -D shows dynamic symbols.' },
      { term: 'objdump', meaning: '-d disassemble, -r relocations, -h section headers, -s full contents, -M intel Intel syntax.' },
      { term: 'readelf', meaning: '-h ELF header, -S sections, -l segments, -s symbols, -r relocations, -d dynamic section; -W wide output.' },
      { term: 'ldd', meaning: 'Shows the shared libraries a program needs and where they resolve. It runs the loader, so use it only on trusted binaries.' },
      { term: 'strings', meaning: 'Prints sequences of printable characters found in a file.' },
      { term: '.i / .s / .o', meaning: 'Preprocessed C / assembly / object file: the outputs of -E, -S and -c.' },
    ],
    lab: { id: 'pipeline', caption: 'The whole journey of hello.c, with the real output of each stage from gcc 13.3 and binutils 2.42. Use it alongside the transcript in Internals.' },
    program: {
      note: 'This is the hello.c used throughout the module. Step it here; the Internals section shows what each tool reports about its .i, .s, .o and executable on the reference machine.',
      code: C`#include <stdio.h>

#define START 13

int main(void) {
    int n = START;
    n = n + 5;
    printf("n = %d\n", n);
    return 0;
}
`,
    },
    internals: [
      "**Build stage by stage.** Real transcript: `$ gcc -std=c17 -E hello.c -o hello.i` · `$ wc -l hello.i` → `551 hello.i` (823 without -std=c17, because the default gnu17 mode exposes more GNU declarations) · `$ gcc -std=c17 -S hello.c -o hello.s` · `$ wc -l hello.s` → `51 hello.s` · `$ gcc -std=c17 -c hello.c -o hello.o` · `$ gcc hello.o -o hello` · `$ ./hello` → `n = 18`.",
      "**Identify and measure.** What is it? `$ file hello.o hello` → `hello.o: ELF 64-bit LSB relocatable, x86-64, version 1 (SYSV), not stripped` and `hello: ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2, BuildID[sha1]=0913493e..., for GNU/Linux 3.2.0, not stripped`. How big? `$ size hello.o hello` → hello.o: text 151, data 0, bss 0; hello: text 1397, data 600, bss 8. The files themselves are 1520 and 15 960 bytes: most of the executable is headers, symbol tables and alignment padding.",
      "**Symbols and headers.** `$ nm hello.o` → `0000000000000000 T main` and `U printf`. `$ nm hello | grep -E ' (main|_start|printf)'` → `0000000000001149 T main`, `U printf@GLIBC_2.2.5`, `0000000000001060 T _start`. Headers: `$ readelf -h hello | grep -E 'Type|Entry'` → `Type: DYN (Position-Independent Executable file)` and `Entry point address: 0x1060`. `$ objdump -h hello.o` lists `.text` with size 00000037, file offset 00000040 and flags `CONTENTS, ALLOC, LOAD, RELOC, READONLY, CODE`.",
      "**Run-time needs.** `$ ldd hello` → `linux-vdso.so.1 (0x00007fd3ec0db000)`, `libc.so.6 => /lib/x86_64-linux-gnu/libc.so.6 (0x00007fd3ebe00000)`, `/lib64/ld-linux-x86-64.so.2 (0x00007fd3ec0dd000)`; the addresses change on each run. Embedded text: `$ strings hello | grep 'n = '` → `n = %d`, the format string from .rodata.",
      "**Unknown binary.** A quick recipe: `file` (architecture, static or dynamic, stripped?), `readelf -d` (NEEDED libraries, RUNPATH, BIND_NOW), `readelf -lW` (segments and permissions, GNU_STACK), `nm -D` (imported and exported functions), `objdump -d --start-address=...` (code), `strings` (messages, version strings). ldd actually runs the dynamic loader on the file, so for untrusted files use `readelf -d` instead.",
    ],
    experiments: [
      'Run the program, then predict the output if START were 20.',
      'In the pipeline lab, compare the size of hello.o and hello and list what the linker added.',
      'On your own Linux machine, run `file /bin/ls` and `ldd /bin/ls` and compare with the hello results.',
    ],
    debug: {
      brief: 'After `gcc -c hello.c -o hello.o` a student made the object file executable and ran it. Real result: `$ chmod +x hello.o && ./hello.o` → `/bin/bash: line 1: ./hello.o: cannot execute binary file: Exec format error` (exit status 126). Use the tools from this lesson to explain why.',
      hint: 'Ask file what hello.o is, and readelf -l whether it has program headers.',
      rootCause: 'hello.o is an ELF relocatable file (file says "relocatable", readelf -l reports no program headers). The kernel can only execute ELF files of type EXEC or DYN with program headers. hello.o also has no _start, unresolved references (U printf) and unpatched relocation holes.',
      fix: 'Link it first: gcc hello.o -o hello, then run ./hello. The executable has an entry point, LOAD segments and an interpreter.',
    },
    quiz: [
      { q: 'Which tool tells you the shared libraries a program needs and where they will be found?', options: ['ldd', 'size', 'strings', 'nm hello.o'], answer: 0, explain: 'ldd prints each NEEDED library and its resolved path (readelf -d shows just the NEEDED names).' },
      { q: 'Which gcc option produces hello.s?', options: ['-S', '-E', '-c', '-s'], answer: 0, explain: '-S stops after compilation proper. (-s, lowercase, strips the output.)' },
      { q: 'size reports text 1397 for hello, but objdump shows .text is only 0x120 bytes. Why?', options: ['size\'s text column includes all read-only allocated sections (.rodata, .plt, .eh_frame ...)', 'size counts in bits', 'objdump is wrong', '.text is compressed'], answer: 0, explain: 'Berkeley-format size groups sections by flags: text = all allocated non-writable sections.' },
    ],
    practical: { task: 'Run the program. What does it print?', accept: ['n = 18', 'n=18', '18'], hint: 'START is 13, then 5 is added.', explain: '13 + 5 = 18.' },
  }),
];
