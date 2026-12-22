import { Lesson } from '../../lib/lesson-types';

const C = String.raw;
const T = (s: string) => '```\n' + s + '\n```';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 10, status: 'ready' });

// m10-warnings split into two parts: warnings, then debug symbols. Both programs run in the simulator.
// Every gcc message, tool output and gdb transcript below was captured on x86-64 Ubuntu 24.04 with gcc 13.3,
// binutils 2.42, file 5.45 and GNU gdb 15.1, on exactly the program shown. Addresses differ on other machines.
export const parts: Lesson[] = [
  L({
    id: 'm10-warnings.1', title: 'Warnings',
    summary: 'A gcc warning points at legal but suspicious code. -Wall -Wextra turn on the useful ones; -Werror makes them stop the build.',
    prerequisites: ['m3-first', 'm3-functions', 'm3-printf'],
    intro: [
      'The cheapest bug is the one the compiler reports before the program runs. Any message gcc prints about your code is a **diagnostic**, and there are two kinds. An **error** means invalid C: compilation stops. A **warning** means legal C that is probably not what you meant: compilation continues. **A program with ten warnings still builds and runs, bugs included.**',
      'gcc turns on only a few warnings by default. **-Wall** enables a large set of common ones (despite the name, not all of them), and **-Wextra** adds more. Real projects build with at least `-Wall -Wextra`. Many add **-Werror**, which turns every warning into an error so nobody can ignore it.',
      'Every warning has the same shape: `file:line:column: warning: text [-Wname]`. The name in brackets is the option that controls it. Look it up in the gcc manual, or switch that one warning off on purpose with `-Wno-name`.',
    ],
    terms: [
      { term: 'Diagnostic', meaning: 'Any message the compiler prints about your code: a warning or an error.' },
      { term: 'Warning', meaning: 'A diagnostic about legal but suspicious code. Compilation continues.' },
      { term: 'Error', meaning: 'A diagnostic about invalid code. No output file is produced.' },
      { term: '-Wall / -Wextra', meaning: 'gcc options that turn on large groups of useful warnings. Neither means "every warning".' },
      { term: '-Werror', meaning: 'Turns every warning into an error: the build fails until it is fixed.' },
    ],
    program: {
      note: 'This is the fixed version of a buggy program (the buggy one is in Debug and in the examples). Each comment names the warning that pointed at one bug. It counts the positive numbers in data: 5 and 7, so it prints positive: 2, and data[0] is still 5 because nothing overwrites the array any more. Built with -Wall -Wextra it gives no warnings at all.',
      code: C`#include <stdio.h>

// The fixed version: each comment names the warning that found a bug.
int count_positive(const int *a, unsigned n) {
    int count = 0;                       // -Wuninitialized (at -O2)
    for (unsigned i = 0; i < n; i++)     // -Wsign-compare
        if (a[i] > 0)                    // -Wparentheses: was a[i] = 0
            count++;
    return count;
}

int main(void) {
    int data[4] = {5, -2, 7, 0};
    long total = count_positive(data, 4);
    printf("positive: %ld\n", total);    // -Wformat: %ld prints a long
    printf("data[0] is still %d\n", data[0]);
    return 0;
}
`,
    },
    internals: [
      '**Compile.** The buggy original, w1.c, had `unsigned n` but `int i`, `if (a[i] = 0)`, `int count;` with no start value, and `printf("positive: %d\\n", total)` with a long. With no options, gcc 13.3 printed one warning; with `-Wall -Wextra` it printed three (the carets under each line are left out here):\n' + T(C`$ gcc w1.c -o w1
w1.c: In function ‘main’:
w1.c:14:24: warning: format ‘%d’ expects argument of type ‘int’, but argument 2 has type ‘long int’ [-Wformat=]
$ gcc -Wall -Wextra w1.c -o w1
w1.c: In function ‘count_positive’:
w1.c:5:23: warning: comparison of integer expressions of different signedness: ‘int’ and ‘unsigned int’ [-Wsign-compare]
w1.c:6:13: warning: suggest parentheses around assignment used as truth value [-Wparentheses]
w1.c: In function ‘main’:
w1.c:14:24: warning: format ‘%d’ expects argument of type ‘int’, but argument 2 has type ‘long int’ [-Wformat=]`) + '\nIn C, -Wsign-compare comes with -Wextra: `gcc -Wall w1.c` alone did not print it.',
      '**Optimize.** Some warnings need the optimizer\'s analysis of how values flow through the code. At -O0, even with -Wall -Wextra, gcc said nothing about `count`. With `gcc -O2 -Wall -Wextra` it added `w1.c:8:12: warning: ‘count’ is used uninitialized [-Wuninitialized]`. Building once with -O2, even if you debug at -O0, catches more bugs.',
      '**Fail.** With `-Werror` the same file gave `error: suggest parentheses around assignment used as truth value [-Werror=parentheses]`, then `cc1: all warnings being treated as errors`; gcc exited with status 1 and wrote no executable.',
    ],
    experiments: [
      'Example 1: `if (a[i] = 0)` compiles, but `-Wall` reports "suggest parentheses around assignment used as truth value [-Wparentheses]". A single = stores 0 into a[i]; the value of the assignment is 0, so the condition is always false. If an assignment in a condition is really wanted, an extra pair of parentheses, `if ((x = next()))`, silences the warning and tells the reader it is deliberate.',
      'Example 2: `long total = 2;` then `printf("%d\\n", total);` is warned about even with no options: "format ‘%d’ expects argument of type ‘int’, but argument 2 has type ‘long int’ [-Wformat=]", and gcc suggests `%ld`. printf cannot know the real type of its arguments, so the format string must say it.',
      'Example 3: `int count;` and then `count++` in a loop. At -O0, gcc 13.3 printed nothing about it, even with -Wall -Wextra. At -O2 it printed "‘count’ is used uninitialized [-Wuninitialized]". The fix is `int count = 0;`.',
      'Turn a warning off on purpose: `gcc -Wall -Wno-parentheses w1.c` no longer prints the -Wparentheses warning; the bug is still there.',
    ],
    debug: {
      brief: 'This should count the positive numbers in data (answer: 2). It prints `positive: 0`, and afterwards every element of data is 0. Compiled with gcc 13.3 and -Wall, the only message is: `dbg.c:6:13: warning: suggest parentheses around assignment used as truth value [-Wparentheses]`. Read the warning, then find the bug.',
      code: C`#include <stdio.h>

int count_positive(int *a, int n) {
    int count = 0;
    for (int i = 0; i < n; i++)
        if (a[i] = 0)
            count++;
    return count;
}

int main(void) {
    int data[4] = {5, -2, 7, 0};
    printf("positive: %d\n", count_positive(data, 4));
    printf("data: %d %d %d %d\n", data[0], data[1], data[2], data[3]);
    return 0;
}
`,
      hint: 'Line 6, column 13 is the start of `a[i] = 0`. Is that a comparison?',
      rootCause: '`if (a[i] = 0)` is an assignment, not a comparison. It stores 0 into a[i], and the value of the whole expression is the value stored (0), so the condition is always false: count never increases and every element is overwritten. gcc warns because an assignment used as a condition is almost always a typo.',
      fix: 'Write the comparison you meant: `if (a[i] > 0)`. The program then prints positive: 2 and data: 5 -2 7 0.',
    },
    quiz: [
      { q: 'A program compiles with 3 warnings and no errors (no -Werror). What happens?', options: ['An executable is produced and runs, with whatever bugs the warnings point at', 'No executable is produced', 'gcc fixes the three lines automatically', 'It runs only under a debugger'], answer: 0, explain: 'Warnings do not stop compilation. The suspicious code is compiled exactly as written.' },
      { q: 'Which warning catches `printf("%d\\n", some_long);`?', options: ['-Wformat', '-Wparentheses', '-Wsign-compare', '-Wuninitialized'], answer: 0, explain: '-Wformat checks printf and scanf arguments against the format string. gcc 13.3 reports it even with no options and suggests %ld.' },
      { q: 'What does this print?', code: `int x = 5;\nif ((x = 0))\n    puts("yes");\nelse\n    puts("no");\nprintf("%d\\n", x);`, options: ['no, then 0', 'yes, then 0', 'no, then 5', 'yes, then 5'], answer: 0, explain: 'x = 0 stores 0 into x and has the value 0, so the else branch runs. x is now 0. The double parentheses only silence the warning.' },
      { q: 'With gcc 13.3, a variable is used without ever being given a value. When is the -Wuninitialized warning most likely to appear?', options: ['When building with optimization, such as -O2 -Wall', 'Only without -Wall', 'Never: gcc cannot detect it', 'Only with -Werror'], answer: 0, explain: 'The analysis that finds it runs as part of optimization. In this lesson\'s program, -O0 -Wall -Wextra printed nothing and -O2 -Wall -Wextra printed the warning.' },
    ],
    practical: { task: 'Which gcc option turns every warning into an error, so the build fails until all warnings are fixed?', accept: ['-werror', 'werror'], hint: 'It starts with -W.', explain: '-Werror. Many projects use it in continuous integration so warnings cannot pile up.' },
  }),

  L({
    id: 'm10-warnings.2', title: 'Debug symbols',
    summary: '-g writes DWARF debug information into the executable. The debugger uses it to map machine code back to your files, lines and variables.',
    prerequisites: ['m10-warnings.1'],
    intro: [
      'A compiled program is machine code and addresses. Variable names, types, and which line made which instruction are all gone. `-g` tells gcc to also write **debug information** into the executable: a map from machine code back to the source, in a standard format called **DWARF**. gdb reads it to answer "which line is this address?" and "where is the variable s?". The **line table** is the part that maps addresses to lines.',
      'Debug information sits in extra sections named `.debug_*`, which are not loaded into memory when the program runs. **-g does not change the generated machine code**: the program runs the same; the file is just bigger. Function names live separately, in the ELF **symbol table**. **strip** removes both the debug information and the symbol table.',
      'Optimization is a separate choice. `-O2` moves, merges and deletes code, so the debugger shows odd jumps and variables that are "optimized out". Debug with `-g -O0`, or with **-Og**, which optimizes lightly but keeps the program debuggable.',
    ],
    terms: [
      { term: 'Debug information (-g)', meaning: 'Extra data in the executable that maps machine code back to files, lines, functions, variables and types.' },
      { term: 'DWARF', meaning: 'The standard debug-information format on Linux, stored in ELF sections named .debug_*.' },
      { term: 'Line table', meaning: 'The DWARF part (.debug_line) that maps each address range to a source line.' },
      { term: 'Symbol table', meaning: 'The ELF list of function and global names with their addresses. Separate from DWARF; `nm` prints it.' },
      { term: 'strip', meaning: 'A tool that removes the symbol table and debug information from a binary.' },
      { term: '-Og', meaning: 'Light optimization that keeps the program debuggable and drops the worst -O0 waste.' },
    ],
    lab: { id: 'm10-gdb', props: { session: 'symbols' }, caption: 'The program below in gdb twice, first built without -g, then with -g (captured in the course sandbox, gcc 12.2 and gdb 13.1, so addresses differ from the examples). Compare what gdb can tell you in each half: addresses only, versus files, lines and variables.' },
    program: {
      note: 'This is d1.c, the program in every example below. It prints 49. The program itself does not change with -g: the examples build it three ways (without -g, with -g, and stripped) and compare what the tools can see.',
      code: C`#include <stdio.h>

int square(int x) {
    return x * x;
}

int main(void) {
    int s = square(7);
    printf("%d\n", s);
    return 0;
}
`,
    },
    internals: [
      '**Build.** Three builds of d1.c on x86-64 Ubuntu 24.04 (gcc 13.3, binutils 2.42): `gcc -std=c17 -O0 -o d1_nog d1.c`, `gcc -std=c17 -g -O0 -o d1_g d1.c`, and a copy of d1_g run through `strip`. `file` ends with "not stripped" for d1_nog, "with debug_info, not stripped" for d1_g and "stripped" for the stripped copy. Sizes: 15 992, 17 336 and 14 472 bytes. `size` printed the same text, data and bss (1454, 600, 8) for d1_nog and d1_g: the parts that are loaded to run are unchanged, and `objdump -d` gave identical .text for both.',
      '**Store.** `readelf -S -W d1_g | grep debug` listed six sections; d1_nog had none.\n' + T(C`  [28] .debug_aranges    PROGBITS        0000000000000000 00303d 000030 00      0   0  1
  [29] .debug_info       PROGBITS        0000000000000000 00306d 0000ed 00      0   0  1
  [30] .debug_abbrev     PROGBITS        0000000000000000 00315a 0000b7 00      0   0  1
  [31] .debug_line       PROGBITS        0000000000000000 003211 000068 00      0   0  1
  [32] .debug_str        PROGBITS        0000000000000000 003279 0000f4 01  MS  0   0  1
  [33] .debug_line_str   PROGBITS        0000000000000000 00336d 000042 01  MS  0   0  1`) + '\n.debug_info describes functions, variables and types; .debug_abbrev holds the encodings it uses; .debug_line is the line table; .debug_aranges lists address ranges; the two _str sections hold names. `objdump --dwarf=decodedline d1_g` decodes the line table: line 3 starts at 0x1149, line 4 at 0x1154, line 8 at 0x1168, line 9 at 0x1175. When gdb is stopped at an address, it finds the row whose range contains it; `break d1.c:8` uses the table the other way round.',
      '**Details.** The symbol table is not DWARF. Without -g, `nm d1_nog` still lists `000000000000115c T main` and `0000000000001149 T square`, which is why gdb can still break on main. After strip, `nm` printed `nm: d1_strip: no symbols`. Variants: `-g3` also records macro definitions; distributions ship stripped binaries plus separate debug files (Ubuntu: -dbgsym packages or the debuginfod server), and `objcopy --only-keep-debug` with `--add-gnu-debuglink` does the same for your own programs.',
    ],
    experiments: [
      'Example 1: gdb on d1_nog (no -g) prints `(No debugging symbols found in ./d1_nog)`. `break main` and `run` still stop, but only at an address: `Breakpoint 1, 0x0000555555555164 in main ()`. `info locals` prints `No symbol table info available.` gdb knows where main starts from the symbol table, and nothing else.',
      'Example 2: the same commands on d1_g give `Breakpoint 1, main () at d1.c:8` followed by the source line `8	    int s = square(7);`, and `info locals` prints `s = 32767`. Line 8 has not run yet, so s holds a leftover value (indeterminate); after `next`, gdb shows line 9 and s is 49.',
      'Example 3: `info functions ^square` on d1_nog lists `Non-debugging symbols: 0x0000000000001149  square`, and `ptype square` gives `type = <unknown return type> ()`. On d1_g it lists `File d1.c: 3: int square(int);` and `ptype square` gives `type = int (int)`. The type information comes only from DWARF.',
      'On the stripped copy, `break main` prints `Function "main" not defined.`: with both the symbol table and DWARF gone, gdb has no name for any address in the program.',
    ],
    debug: {
      brief: 'A student builds d1.c with `gcc -std=c17 -O0 d1.c -o d1`, starts `gdb ./d1` and types `list`. gdb prints `No symbol table is loaded.  Use the "file" command.` and later `info locals` prints `No symbol table info available.` The source file is right there in the folder. Why can gdb not show it?',
      hint: 'Look at the gcc command line. What does gdb read to connect addresses to lines?',
      rootCause: 'The program was built without -g, so it has no .debug_* sections: no line table and no variable information. gdb does not read the .c file to work this out; it needs the DWARF data that maps addresses to lines. At startup gdb already said "(No debugging symbols found in ./d1)".',
      fix: 'Rebuild with debug information: `gcc -std=c17 -g -O0 d1.c -o d1`. Then `break main` reports "file d1.c, line 8" and list shows the source.',
    },
    quiz: [
      { q: 'What does -g change in the program\'s machine code?', options: ['Nothing: it adds .debug_* sections that the debugger reads', 'It adds checks around every memory access', 'It turns off optimization', 'It makes every variable volatile'], answer: 0, explain: 'GCC is designed so that -g does not change code generation. In this lesson, size and objdump -d showed the same code for d1_nog and d1_g.' },
      { q: 'gdb prints "(No debugging symbols found in ./prog)" but `break main` still works. Why?', options: ['main is in the ELF symbol table, which is separate from DWARF', 'gdb guesses where main is', 'gdb recompiles the program with -g', 'It cannot work: break main fails'], answer: 0, explain: 'Function names are in the symbol table (what nm shows) unless the binary is stripped. Without DWARF, gdb knows where main starts but not its lines or variables.' },
      { q: 'Which section holds the table that maps addresses to source lines?', options: ['.debug_line', '.debug_str', '.text', '.symtab'], answer: 0, explain: '.debug_line is the line table. .debug_str holds strings, .text the machine code, .symtab the symbol table.' },
      { q: 'What does `nm` print for a binary after `strip`?', options: ['no symbols', 'The same list as before', 'Only main', 'The line table'], answer: 0, explain: 'strip removed the symbol table, so nm printed "nm: d1_strip: no symbols".' },
    ],
    practical: { task: 'Type the gcc option that adds DWARF debug information to the output file.', accept: ['-g', 'g'], hint: 'One letter.', explain: '-g. Together with -O0 (or -Og) it gives the best debugging experience.' },
  }),
];
