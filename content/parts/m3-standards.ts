import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

// m3-standards split into 2 parts: choosing a standard with -std and checking it with __STDC_VERSION__,
// then reading the table of what each standard added.
export const m3StandardsParts: Lesson[] = [
  L({
    id: 'm3-standards.1', title: 'Select a language version',
    summary: 'gcc compiles against one C standard, chosen with -std=. Code can check which one with __STDC_VERSION__.',
    prerequisites: ['m3-ub'],
    intro: [
      'C has been revised several times. Each revision is a **standard** named after its year: C89, C99, C11, C17 and C23. A compiler always compiles against one of them. The same source file can be accepted under one standard and rejected under another.',
      'With gcc you pick the standard with the **-std=** option. This course uses `-std=c17`: strict ISO C17. `-std=gnu17` is the **GNU dialect**: C17 plus GCC\'s own extensions. **With no -std option, gcc 13 uses gnu17.**',
      'Code can ask which standard it is compiled under. The predefined macro __STDC_VERSION__ holds the year and month of the standard as a long constant: `201710L` for C17. It is the date stamp on the rulebook.',
      'The preprocessor lines `#if`, `#elif`, `#else` and `#endif` compare that number and keep only the lines that match.',
    ],
    terms: [
      { term: 'Standard', meaning: 'The official definition of the C language, published by ISO. Named by year: C89, C99, C11, C17, C23.' },
      { term: '-std=c17', meaning: 'The gcc option that selects the language standard. Change it with the toolbar menu in Real mode.' },
      { term: 'GNU dialect', meaning: 'A standard plus GCC extensions, selected with -std=gnu99, gnu11, gnu17 and so on.' },
      { term: '__STDC_VERSION__', meaning: 'A predefined long constant: 199901L (C99), 201112L (C11), 201710L (C17), 202311L (C23).' },
      { term: '#if / #elif / #else / #endif', meaning: 'Preprocessor lines that keep or drop the lines between them, decided at compile time.' },
    ],
    program: { realOnly: true, note: 'Under -std=c17 the program prints 201710L and then C17. Use the standard selector in the toolbar (c99, c11, c17, c2x) and re-run: the number changes, and so does the one #if branch that was compiled in. With gcc 13, -std=c2x is the draft of C23 and reports the provisional value 202000L.', code: `#include <stdio.h>

int main(void) {
    printf("__STDC_VERSION__ = %ldL\\n", (long)__STDC_VERSION__);
#if __STDC_VERSION__ > 201710L
    printf("newer than C17 (C23 or a draft of it)\\n");
#elif __STDC_VERSION__ == 201710L
    printf("C17\\n");
#elif __STDC_VERSION__ == 201112L
    printf("C11\\n");
#elif __STDC_VERSION__ == 199901L
    printf("C99\\n");
#else
    printf("older than C99\\n");
#endif
    return 0;
}
` },
    internals: [
      '**Set.** The -std option fixes the value of `__STDC_VERSION__` before any line is read.',
      '**Preprocess.** The preprocessor runs before the compiler proper. It evaluates each `#if` with that value and passes on only the lines of the branch that matched. The other branches are dropped and never compiled.',
      '**Compile.** The finished program contains one printf for the version, not five.',
      '**Silent zero.** In an `#if`, a name that is not a defined macro counts as 0, silently. A misspelt macro name does not stop the build; it just picks the wrong branch. `-Wundef` makes gcc warn about it.',
      '**Edge cases.** C89 did not define `__STDC_VERSION__` at all, so under -std=c89 using it in ordinary code is an error, and in `#if` it counts as 0. `-std=c18` is another name for c17 (same value, 201710L). The GNU dialects report the same `__STDC_VERSION__` as their ISO standard: gnu17 also gives 201710L. The Linux kernel moved from gnu89 to gnu11 in Linux 5.18 (2022).',
    ],
    experiments: [
      'Example 1: select c99 and re-run. The program prints `__STDC_VERSION__ = 199901L` and then `C99`. The #elif that compares with 199901L is now the branch that is kept.',
      'Example 2: compile with -std=gnu17 instead of -std=c17. The output is the same, `201710L` and `C17`. The dialect adds GCC extensions, but the standard underneath, and so the number, is C17.',
      'Example 3: compile with -std=c89. gcc stops with "\'__STDC_VERSION__\' undeclared": C89 does not define it, so the printf line fails. Code that must also build as C89 wraps such a line in `#ifdef __STDC_VERSION__` … `#endif`.',
    ],
    debug: { brief: 'Compiled with -std=c17, this program should print `C11 or later`. It prints `before C11`, and gcc -Wall -Wextra says nothing.', code: `#include <stdio.h>

int main(void) {
#if __STDC_VERSION >= 201112L
    printf("C11 or later\\n");
#else
    printf("before C11\\n");
#endif
    return 0;
}
`, hint: 'Compare the macro name, character by character, with __STDC_VERSION__.', rootCause: 'The name is missing its two trailing underscores. __STDC_VERSION is not a defined macro, and in #if an unknown name counts as 0, so 0 >= 201112L is false and the #else branch is compiled. gcc -Wundef reports "\\"__STDC_VERSION\\" is not defined, evaluates to 0".', fix: '#if __STDC_VERSION__ >= 201112L' },
    quiz: [
      { q: 'With gcc -std=c17, what value does __STDC_VERSION__ have?', options: ['201710L', '201112L', '201700L', '17L'], answer: 0, explain: 'The value is the year and month of the standard: C17 is 201710L. 201112L is C11.' },
      { q: 'Which gcc option selects strict ISO C17, without GCC extensions?', options: ['-std=c17', '-std=gnu17', '-c17', '-O17'], answer: 0, explain: '-std=c17 selects ISO C17. -std=gnu17 is C17 plus GCC extensions; -c and -O are unrelated options.' },
      { q: 'gcc 13 is run with no -std option. Which language does it compile?', options: ['gnu17: C17 plus GCC extensions', 'Strict ISO C17', 'C89', 'C23'], answer: 0, explain: 'gcc 13\'s default is -std=gnu17, so __STDC_VERSION__ is 201710L but GCC extensions are accepted.' },
      { q: 'A line reads `#if STDC_VERSION >= 201112L` (no underscores) and no such macro exists. What does gcc do?', options: ['Treats the name as 0, so the condition is false, with no warning unless -Wundef is on', 'Stops with "undeclared" error', 'Treats the condition as true', 'Uses the value of __STDC_VERSION__ anyway'], answer: 0, explain: 'In #if an identifier that is not a macro is replaced by 0. The build succeeds and the #else branch is used; -Wundef reports it.' },
    ],
    practical: { task: 'Select c11 in the toolbar and re-run. What number does __STDC_VERSION__ show (without the L)?', accept: ['201112', '201112l'], hint: 'C11 was published in December 2011.', explain: '201112L: the year and month of the standard. The program then prints C11.' },
  }),

  L({
    id: 'm3-standards.2', title: 'Read a version table',
    summary: 'Each C standard adds features. A version table says which standard a feature needs.',
    prerequisites: ['m3-standards.1'],
    intro: [
      'A **version table** lists what each standard added. Read it like a timeline. **A feature works under its own standard and every later one.** The rows that matter in practice:',
      '**C89/C90**: the first standard (ANSI 1989, adopted by ISO in 1990). It has no `__STDC_VERSION__`. **C99** (199901L): `//` comments, declarations anywhere in a block (including in `for`), `long long`, `<stdint.h>` (int32_t, uint8_t…), `bool` via `<stdbool.h>`, the designated initializer (`.id = 20`), variable-length arrays. **C11** (201112L): _Static_assert (with a `static_assert` macro in `<assert.h>`), `_Alignas`/`_Alignof`, anonymous structs and unions, `_Generic`, `<threads.h>` and `<stdatomic.h>`.',
      '**C17** (201710L): a bug-fix release of C11 with no new features. It is the standard this course uses. **C23** (202311L): `bool`, `true`, `false`, `nullptr` and `static_assert` become keywords (no header needed). It adds binary constants `0b1010`, `typeof`, attributes such as `[[nodiscard]]`, and requires two\'s complement for signed integers.',
      'To read the table, find the feature\'s row and compare it with your -std. Under -std=c17, everything in the C99 and C11 rows is available; nothing in the C23 row is.',
    ],
    terms: [
      { term: 'Version table', meaning: 'A list of standards with the features each one added.' },
      { term: 'Designated initializer', meaning: 'C99: an initializer that names the member it sets, such as { .id = 20 }.' },
      { term: '<stdbool.h>', meaning: 'C99 header that defines bool, true and false as macros. In C23 they are keywords.' },
      { term: '_Static_assert', meaning: 'C11: a check done at compile time; the build fails with your message if the condition is false.' },
    ],
    program: { note: 'Each line carries a comment naming the table row its feature comes from. All of them are in the C99 or C11 rows, so the program compiles cleanly under -std=c17. The bool member up prints as 1 with %d because true is the value 1.', code: `#include <stdio.h>
#include <stdbool.h>
#include <stdint.h>

struct vlan { int id; bool up; };

int main(void) {
    // C99: a // comment, like this one
    bool ok = true;                          // C99: bool from <stdbool.h>
    int32_t vid = 100;                       // C99: exact-width types from <stdint.h>
    struct vlan v = { .id = 20, .up = true };   // C99: designated initializer
    long long big = 1LL << 40;               // C99: long long
    for (int i = 0; i < 2; i++)              // C99: declaration in for
        printf("i = %d\\n", i);
    printf("ok = %d, vid = %d, big = %lld\\n", ok, (int)vid, big);
    printf("vlan %d up = %d\\n", v.id, v.up);
    printf("_Alignof(double) = %zu\\n", _Alignof(double)); // C11
    return 0;
}
` },
    internals: [
      '**Reserved names.** New standards try not to break old programs. So C99 and C11 named their new keywords with an underscore and a capital letter (`_Bool`, `_Static_assert`, `_Alignof`). Such names were already reserved, so no existing program could be using them.',
      '**Friendly macros.** The lowercase names (`bool`, `static_assert`, `alignof`) came as macros from headers. C23, decades later, made the lowercase names keywords.',
      '**Optional rows.** A row is not always permanent. C11 made variable-length arrays optional (a compiler without them defines `__STDC_NO_VLA__`). gcc supports them.',
      '**Pedantic warnings.** gcc accepts many later features in earlier modes as GCC extensions. With -Wpedantic it warns instead of staying silent: `int m = 0b1010;` under -std=c17 -Wpedantic gives "binary constants are a C2X feature or GCC extension". That is why this course compiles with -Wpedantic: the warning tells you a line needs a later row of the table.',
    ],
    experiments: [
      'Example 1: `for (int i = 0; i < 2; i++)` is in the C99 row. Under -std=c17 it compiles. Under -std=c89 gcc stops with "\'for\' loop initial declarations are only allowed in C99 or C11 mode".',
      'Example 2: `bool` is in two rows. In C99 to C17 it comes from `<stdbool.h>`: remove the #include and gcc -std=c17 reports "unknown type name \'bool\'". In C23 it is a keyword, so the same file compiles with -std=c2x without the header.',
      'Example 3: `int m = 0b1010;` is in the C23 row. Under -std=c17 -Wpedantic gcc warns "binary constants are a C2X feature or GCC extension". In C17, write the value as `0xA` or `10`.',
    ],
    debug: { brief: 'Compiled with gcc -std=c17, this program fails with "unknown type name \'bool\'" and "\'true\' undeclared". (The simulator accepts it; use Real gcc to see the errors.)', code: `#include <stdio.h>

int main(void) {
    bool ok = true;
    printf("ok = %d\\n", ok);
    return 0;
}
`, hint: 'Look up bool in the version table: which row, and how does that row provide it?', rootCause: 'In C17, bool, true and false are not keywords: they are macros defined in <stdbool.h> (C99 row). Without the header gcc does not know the names. They only became keywords in C23.', fix: 'Add #include <stdbool.h> at the top.' },
    quiz: [
      { q: 'Which standard introduced <stdint.h>?', options: ['C99', 'C89', 'C11', 'C23'], answer: 0, explain: 'C99 added the exact-width types such as int32_t and uint8_t.' },
      { q: 'Under -std=c17, where does the name static_assert come from?', options: ['A macro in <assert.h>, provided since C11', 'It is a keyword', 'A macro in <stdbool.h>', 'It does not exist before C23'], answer: 0, explain: 'C11 added _Static_assert and provided static_assert as a macro in <assert.h>. C23 made static_assert a keyword, so no header is needed there.' },
      { q: 'What new language features did C17 add over C11?', options: ['None: it is a bug-fix release of C11', 'bool as a keyword', 'Binary constants 0b…', '// comments'], answer: 0, explain: 'C17 corrected defects in C11 without adding features. bool keyword and 0b constants are C23; // comments are C99.' },
      { q: 'A header uses _Alignof only when the compiler supports it. Which test is right?', options: ['#if __STDC_VERSION__ >= 201112L', '#if __STDC_VERSION__ >= 199901L', '#if __STDC_VERSION__ >= 202311L', '#if __STDC_VERSION__ == 201710L'], answer: 0, explain: '_Alignof is in the C11 row, so any standard from 201112L on has it. == 201710L would wrongly exclude C11 and C23; >= 199901L would wrongly include C99.' },
    ],
    practical: { task: 'Which standard (C89, C99, C11, C17 or C23) first allowed a declaration inside for, as in for (int i = 0; …)?', accept: ['c99', 'c 99', '99'], hint: 'Try it with -std=c89 and read the error.', explain: 'C99. gcc -std=c89 reports "\'for\' loop initial declarations are only allowed in C99 or C11 mode".' },
  }),
];
