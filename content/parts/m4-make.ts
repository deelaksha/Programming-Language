import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 4, status: 'ready' });
const C = String.raw;

// m4-make in three parts. A C program cannot run make, so parts 1 and 2 model make's decision rule in C,
// and part 3's program is the C side of the example project. All make output quoted here is real
// (GNU Make 4.3, gcc 13.3, x86-64 Ubuntu 24.04). cmake is not installed on this machine, so no CMake
// output is quoted; the CMake commands shown are the standard documented ones.
export const m4MakeParts: Lesson[] = [
  L({
    id: 'm4-make.1', title: 'Make target',
    summary: 'A Makefile rule names a target, its prerequisites and a recipe. make runs the recipe only when the target is missing or older than a prerequisite.',
    prerequisites: ['m4-tu', 'm4-linking'],
    intro: [
      "Typing every gcc command by hand stops working after a few files. **Make** reads a file called `Makefile` that describes the build as **rules**. Each rule is a small recipe card: a **target** (the file to produce), its **prerequisites** (the files it is made from) and a **recipe** (the shell commands that make it).",
      "`util.o: util.c` goes on one line. `gcc -c util.c -o util.o` goes on the next, indented with a **tab character**. The tab is required: it is how make tells a recipe line from a new rule.",
      "Make decides by **modification time**, the time each file was last written. **A target is rebuilt if it is missing or if any prerequisite is newer than it.** Otherwise make reports it up to date and runs nothing. `make` alone builds the first target in the file; `make util.o` builds just that one.",
      "Some targets are actions, not files. Declare them **.PHONY**, as with `clean`, and make always runs their recipe. Inside a recipe, **automatic variables** name parts of the rule: `$@` the target, `$<` the first prerequisite, `$^` all prerequisites.",
    ],
    terms: [
      { term: 'Make', meaning: 'Runs the recipes of out-of-date targets, following the rules in a Makefile. GNU Make 4.3 here.' },
      { term: 'Target', meaning: 'What a rule produces, usually a file: prog, util.o.' },
      { term: 'Prerequisite', meaning: 'A file the target is made from. If it is newer than the target, the target is out of date.' },
      { term: 'Recipe', meaning: 'The shell commands under a rule. Each line must start with a tab.' },
      { term: 'Modification time', meaning: 'When a file\'s contents last changed. ls -l shows it; touch sets it to now.' },
      { term: '.PHONY', meaning: 'Marks targets such as clean or all as action names, not files.' },
      { term: 'Automatic variables', meaning: '$@ is the target, $< the first prerequisite, $^ all prerequisites.' },
    ],
    program: {
      note: 'A C program cannot run make, so this one models the rule make applies to every target, with small numbers standing in for modification times. Step it and watch needs_rebuild: 1 means "run the recipe", 0 means "up to date". The four lines are the four cases make meets: no target, target newer, source edited, equal times (not newer, so no rebuild).',
      code: C`#include <stdio.h>

// make's rule for one target with one prerequisite:
// rebuild if the target is missing or the prerequisite is newer.
#define MISSING -1

int needs_rebuild(int target_time, int prereq_time) {
    if (target_time == MISSING) return 1;
    return prereq_time > target_time;
}

int main(void) {
    // modification times of util.o and util.c, as small numbers
    printf("util.o missing:            %d\n", needs_rebuild(MISSING, 10));
    printf("util.o (20) newer than .c: %d\n", needs_rebuild(20, 10));
    printf("util.c edited at 30:       %d\n", needs_rebuild(20, 30));
    printf("equal times (20 and 20):   %d\n", needs_rebuild(20, 20));
    return 0;
}
`,
    },
    internals: [
      "**Read.** The Makefile used here (recipe lines start with a tab): `CC = gcc` · `CFLAGS = -std=c17 -Wall -Wextra -O2` · `OBJS = main.o util.o` · `prog: $(OBJS)` → `$(CC) $(CFLAGS) -o $@ $^` · `%.o: %.c util.h` → `$(CC) $(CFLAGS) -c $< -o $@` · `.PHONY: clean` · `clean:` → `rm -f prog $(OBJS)`. `%.o: %.c` is a **pattern rule**: one rule for every .o made from the .c of the same name. `$(CC)` expands the variable CC.",
      "**Run.** Real session (GNU Make 4.3): `$ make` → `gcc -std=c17 -Wall -Wextra -O2 -c main.c -o main.o`, `gcc ... -c util.c -o util.o`, `gcc ... -o prog main.o util.o`. `$ make` again → `make: 'prog' is up to date.` Make prints each recipe line, runs it in its own shell, and stops at the first command that fails (exit status not 0).",
      "**Preview.** GNU Make on Linux compares timestamps with sub-second precision. `make -n` prints the commands it would run without running them: `make -n clean` printed `rm -f prog main.o util.o`.",
    ],
    experiments: [
      'Example 1: after a full build, `touch main.o` then `make` printed only `gcc -std=c17 -Wall -Wextra -O2 -o prog main.o util.o`. main.o is now newer than prog, so the link runs again. main.o is also newer than main.c, so it is not recompiled.',
      'Example 2: in a clean directory, `make util.o` printed only `gcc -std=c17 -Wall -Wextra -O2 -c util.c -o util.o`. Naming a target builds that target and what it needs. Nothing else.',
      'Example 3: with `.PHONY: clean` removed and a file called clean in the directory, `make clean` printed `make: \'clean\' is up to date.` and deleted nothing. The target exists and has no prerequisites, so it can never be out of date. With .PHONY restored it printed `rm -f prog main.o util.o`.',
    ],
    debug: {
      brief: 'A Makefile was copied from a web page. Running make prints `Makefile.spaces:6: *** missing separator (did you mean TAB instead of 8 spaces?).  Stop.` and exits with status 2. Line 6 is the recipe `    $(CC) $(CFLAGS) -o $@ $^`, indented like the others. What is wrong?',
      hint: 'How must a recipe line begin? What does copying text from a web page often do to tabs?',
      rootCause: 'The recipe is indented with 8 spaces. GNU Make recognises a recipe line only by its leading tab; a line with spaces is read as a new rule or assignment, and without a colon or = it is a syntax error. (With 4 spaces, Make 4.3 prints just `missing separator.  Stop.`)',
      fix: 'Indent every recipe line with one real tab character (cat -A shows tabs as ^I). GNU Make also lets you choose another prefix with .RECIPEPREFIX.',
    },
    quiz: [
      { q: 'A rule is `util.o: util.c`. util.o exists and is newer than util.c. What does `make util.o` do?', options: ['Nothing: it prints that util.o is up to date', 'Recompiles util.c', 'Deletes util.o', 'Reports an error'], answer: 0, explain: 'The target exists and no prerequisite is newer, so the recipe does not run.' },
      { q: 'In a rule `prog: main.o util.o`, what is $^ in the recipe?', options: ['main.o util.o', 'prog', 'main.o', 'util.o'], answer: 0, explain: '$^ is all prerequisites, $< the first one, $@ the target.' },
      { q: 'Why declare `.PHONY: clean`?', options: ['So make runs the recipe even if a file named clean exists', 'To make clean run in parallel', 'To delete files called .PHONY', 'Every target needs it'], answer: 0, explain: 'Without it, a file called clean would be up to date and the recipe would never run.' },
      { q: 'What does `make` with no target name build?', options: ['The first target in the Makefile', 'Every target in the Makefile', 'A target called all, which must exist', 'Nothing'], answer: 0, explain: 'The first target (here prog) is the default goal; many Makefiles put an all target first for this reason.' },
    ],
    practical: { task: 'In the model, what does needs_rebuild return when the target and the prerequisite have the same time (20 and 20)?', accept: ['0'], hint: 'The prerequisite must be newer, not equally new.', explain: '20 > 20 is false, so the target counts as up to date: 0.' },
  }),

  L({
    id: 'm4-make.2', title: 'Dependencies',
    summary: 'Targets depend on each other in a graph, so a change rebuilds exactly the targets downstream of it. Header dependencies must be listed or generated.',
    prerequisites: ['m4-make.1'],
    intro: [
      "Prerequisites can be targets too. `prog: main.o util.o` and `%.o: %.c util.h` form a **dependency graph**: prog depends on two object files, and each object file depends on its .c file and on util.h. Make walks the graph bottom up. It brings each prerequisite up to date first, then decides about the target.",
      "So one edit ripples upward like a row of dominoes. Touch util.c and util.o is out of date. Once util.o is rebuilt it is newer than prog, so prog is relinked. main.o is untouched and reused. On a large project that is the difference between rebuilding one file and rebuilding everything.",
      "**Make knows only the dependencies you write down.** Headers are the usual gap. This is the **header dependency** problem: if main.c includes util.h but the rule does not list it, editing util.h rebuilds nothing. gcc can compute the list with **-MM**: `gcc -MM main.c` prints `main.o: main.c util.h`. With **-MMD -MP**, gcc writes it to a `.d` file during each compile so the Makefile can include it.",
      "A correct graph also enables a **parallel build (-j)**: make runs independent recipes at the same time.",
    ],
    terms: [
      { term: 'Dependency graph', meaning: 'Targets and prerequisites as nodes, with an edge from each target to what it is made from. Make rebuilds in an order that respects it.' },
      { term: 'Header dependency', meaning: 'An object file depends on every header its .c file includes, not only on the .c file.' },
      { term: '-MM', meaning: 'gcc option: print a make rule listing the non-system headers a .c file includes, instead of compiling.' },
      { term: '-MMD -MP', meaning: 'gcc options: while compiling, also write the rule to a .d file (-MMD), plus an empty rule per header so a deleted header does not stop make (-MP).' },
      { term: 'Parallel build (-j)', meaning: 'make -j N runs up to N recipes at once, when the graph allows it.' },
    ],
    program: {
      note: 'This model applies the rule from m4-make.1 to the whole graph: main.o and util.o each depend on their .c file and util.h, and prog depends on both objects. It replays the real session in Internals: a first build, touch util.c, touch util.h. Watch the timestamps: every rebuild gets the current clock value, which then makes the targets above it out of date.',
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
      "**Walk.** The real session behind the model (GNU Make 4.3, Makefile from m4-make.1 with `%.o: %.c util.h`): `$ touch util.c; make` → `gcc -std=c17 -Wall -Wextra -O2 -c util.c -o util.o` and `gcc ... -o prog main.o util.o`. `$ touch util.h; make` → both compiles and the link, because util.h is a prerequisite of every .o. `$ touch main.c; make` → `-c main.c -o main.o` and the link.",
      "**Generate.** With `CFLAGS += -MMD -MP`, the pattern rule reduced to `%.o: %.c`, and the line `-include $(OBJS:.o=.d)` in the Makefile, the first build also wrote main.d containing `main.o: main.c util.h` and `util.h:`. After `touch util.h`, make rebuilt both objects and prog, with no header listed by hand. The leading `-` in `-include` keeps make quiet on the very first build, when no .d files exist yet.",
      "**Schedule.** `make -j8` runs independent recipes at the same time: main.o and util.o can compile together, but prog must wait for both. A Makefile that forgets a prerequisite may work with plain make, because the rules happen to run in file order, and fail only sometimes with -j, when the order changes.",
    ],
    experiments: [
      'Example 1: after `touch util.c`, the real `make` printed two commands: the compile of util.c and the link. main.o was reused because it does not depend on util.c. prog was relinked because the new util.o is newer than prog.',
      'Example 2: `gcc -MM main.c util.c` printed `main.o: main.c util.h` and `util.o: util.c util.h`. gcc read the #include lines and wrote the rules that belong in the Makefile. -MM leaves out system headers such as stdio.h (-M would include them).',
      'Example 3: in the model, pass main_c twice in the main.o line, as if util.h were not listed. Round 3 then prints ` util.o prog` instead of ` main.o util.o prog`. main.o is not rebuilt after the header changed, so it stays compiled against the old util.h.',
    ],
    debug: {
      brief: 'A developer changed a struct in util.h and ran make. The Makefile\'s pattern rule is `%.o: %.c`, with no header listed. Real output after `touch util.h`: `$ make -f Makefile.nodep` → `make: \'prog\' is up to date.` The program then misbehaves. Why did make do nothing, and why is that dangerous?',
      hint: 'Make only knows the dependencies it is told about.',
      rootCause: 'Neither rule lists util.h, so make compares main.o with main.c and util.o with util.c, finds both objects newer, and does nothing. The objects were compiled with the old header, so main.o and util.o can disagree about the struct\'s size and member offsets, and nothing at link time checks that.',
      fix: 'List the headers as prerequisites, or better, compile with -MMD -MP and add -include $(OBJS:.o=.d) so the header lists are always exact. When in doubt, make clean and rebuild.',
    },
    quiz: [
      { q: 'prog depends on main.o and util.o; each .o depends on its .c and on util.h. Only main.c changed. What does make rebuild?', options: ['main.o, then prog', 'Everything', 'Only prog', 'Nothing'], answer: 0, explain: 'main.o is older than main.c, so it is recompiled; prog is then older than main.o and is relinked. util.o is reused.' },
      { q: 'Same Makefile. Only util.h changed. What does make rebuild?', options: ['main.o, util.o and prog', 'Only util.o and prog', 'Only prog', 'Nothing'], answer: 0, explain: 'util.h is a prerequisite of both object files, so both are recompiled and prog is relinked.' },
      { q: 'What does `gcc -MM main.c` print when main.c includes <stdio.h> and "util.h"?', options: ['main.o: main.c util.h', 'main.o: main.c', 'main.o: main.c stdio.h util.h', 'An object file called main.o'], answer: 0, explain: '-MM lists the source file and non-system headers as a make rule, and does not compile.' },
      { q: 'Why can a missing prerequisite cause a build that fails only with make -j?', options: ['With -j, make may run a recipe before the file it really needs is built', 'make -j ignores the Makefile', '-j turns off timestamp checks', '-j runs only the first target'], answer: 0, explain: 'Without the edge in the graph, make is free to schedule the two recipes in either order or at once.' },
    ],
    practical: { task: 'Run the model. Which targets does make #2 rebuild after util.c is touched? (Answer like: util.o prog)', accept: ['util.o prog', 'util.o, prog', 'util.o and prog'], hint: 'main.o does not depend on util.c.', explain: 'Only util.o is older than util.c, and then prog is older than the new util.o.' },
  }),

  L({
    id: 'm4-make.3', title: 'CMake configuration',
    summary: 'CMake reads CMakeLists.txt. A configure step turns it into Makefiles that carry the compiler options and definitions you chose.',
    prerequisites: ['m4-make.2'],
    intro: [
      "A hand-written Makefile must list every flag, every header dependency and every platform difference. **CMake** works one level higher. You describe targets in a file called **CMakeLists.txt**, for example `add_executable(prog main.c util.c)`, and CMake generates the build files for you: Makefiles by default on Linux, or Ninja files. Header dependencies are included. Think of CMake as the architect and make as the builder.",
      "Using CMake takes two steps. The **configure step**, `cmake -S . -B build`, reads CMakeLists.txt, finds the compiler and writes the generated files into a separate **build directory**, here `build`. The build step, `cmake --build build`, runs make (or Ninja) there. Settings chosen at configure time are stored in `build/CMakeCache.txt` and reused by later builds.",
      "**Configuration reaches your C code through the compiler command line.** `set(CMAKE_C_STANDARD 17)` selects the C standard. `target_compile_definitions(prog PRIVATE APP_VERSION=3)` adds `-DAPP_VERSION=3`, a **-D (gcc)** macro definition. `-DCMAKE_BUILD_TYPE=Release` on the configure command line sets **CMAKE_BUILD_TYPE**, which selects optimisation and adds `-DNDEBUG`. The C file uses `#ifdef` and macros to see what was chosen.",
    ],
    terms: [
      { term: 'CMake', meaning: 'A build-system generator: reads CMakeLists.txt, writes Makefiles or Ninja files.' },
      { term: 'CMakeLists.txt', meaning: 'Describes a CMake project: its targets, sources, options and dependencies.' },
      { term: 'Configure step', meaning: 'cmake -S <source dir> -B <build dir>: reads CMakeLists.txt and generates the build files.' },
      { term: 'Build directory', meaning: 'Holds generated files, objects and the program, apart from the sources (an out-of-source build).' },
      { term: 'CMAKE_BUILD_TYPE', meaning: 'Selects a configuration: Debug (-g), Release (-O3 -DNDEBUG with gcc), RelWithDebInfo, MinSizeRel.' },
      { term: '-D (gcc)', meaning: 'Defines a macro on the command line: -DAPP_VERSION=3 acts like #define APP_VERSION 3 at the top of the file.' },
    ],
    program: {
      note: 'This is the C side of the example project, with util.c\'s add folded in so it is one file. Run as it is, nothing was configured: APP_VERSION falls back to 0 and NDEBUG is not defined. Built from CMake with APP_VERSION=3 in a Release configuration, gcc receives -DAPP_VERSION=3 -DNDEBUG and the first two lines change. The #ifndef around the default is what lets the command line win.',
      code: C`#include <stdio.h>

// The C side of the CMake example (main.c). CMake hands settings to the
// compiler as -D options; these defaults apply when none are given.
#ifndef APP_VERSION
#define APP_VERSION 0              // 0 means "not configured"
#endif

int add(int a, int b) { return a + b; }    // util.c in the real project

int main(void) {
    printf("version: %d\n", APP_VERSION);
#ifdef NDEBUG
    printf("build: release (NDEBUG is defined)\n");
#else
    printf("build: debug (NDEBUG is not defined)\n");
#endif
    printf("2 + 3 = %d\n", add(2, 3));
    return 0;
}
`,
    },
    internals: [
      "**Describe.** A CMakeLists.txt for the two-file project: `cmake_minimum_required(VERSION 3.16)` · `project(demo C)` · `set(CMAKE_C_STANDARD 17)` · `add_executable(prog main.c util.c)` · `target_compile_options(prog PRIVATE -Wall -Wextra)` · `target_compile_definitions(prog PRIVATE APP_VERSION=3)`. Each line describes the target. None is a compiler command. CMake is not installed on this machine, so no CMake output is quoted here.",
      "**Compile.** The definitions end up as gcc options, which can be checked with gcc directly. `gcc -O3 -DNDEBUG -DAPP_VERSION=3 main.c` (what a Release configuration with that definition passes) built a program that printed `version: 3` and `build: release (NDEBUG is defined)`. NDEBUG also turns assert into nothing, which is why Release builds skip assertions.",
      "**Rebuild.** The generated Makefiles in build/ are ordinary GNU Make files; `cmake --build build -- -j8` passes -j8 on to make. CMake records each object\'s header dependencies itself, so the problem from m4-make.2 does not arise. To change a setting, re-run the configure step (for example `cmake -S . -B build -DCMAKE_BUILD_TYPE=Release`). Deleting the build directory starts from scratch without touching the sources.",
    ],
    experiments: [
      'Example 1: built with plain `gcc main.c`, the program prints `version: 0` and `build: debug (NDEBUG is not defined)`. Nothing defined APP_VERSION, so the #ifndef supplied the default.',
      'Example 2: `gcc -O3 -DNDEBUG -DAPP_VERSION=3 main.c` gave `version: 3` and `build: release (NDEBUG is defined)`. These are the options CMake adds for `target_compile_definitions(prog PRIVATE APP_VERSION=3)` in a Release build. The C source did not change.',
      'Example 3: `cmake -S . -B build -DCMAKE_BUILD_TYPE=Debug` and `cmake -S . -B build-rel -DCMAKE_BUILD_TYPE=Release` make two build directories from the same sources: one compiled with -g, one with -O3 -DNDEBUG. Each keeps its own CMakeCache.txt, so each rebuilds independently.',
    ],
    debug: {
      brief: 'CMakeLists.txt passes APP_VERSION=3 (gcc receives -DAPP_VERSION=3), yet the program prints `version: 0`. The build log shows a warning that everybody ignored. Run it in the simulator (which has no command-line definitions) and find the line that wins.',
      code: C`#include <stdio.h>

#define APP_VERSION 0

int main(void) {
    printf("version: %d\n", APP_VERSION);
    return 0;
}
`,
      hint: 'Which comes later for the preprocessor: the -D option or the #define in the file?',
      rootCause: 'A -D option acts like a #define placed before the first line of the file. The unconditional #define APP_VERSION 0 comes after it and replaces it. gcc 13.3 warns: `warning: "APP_VERSION" redefined`, with a note pointing at `<command-line>` as the previous definition.',
      fix: 'Wrap the default in #ifndef APP_VERSION ... #endif, as in the lesson program, so a definition from the build system takes precedence.',
    },
    quiz: [
      { q: 'What does `cmake -S . -B build` do?', options: ['Reads CMakeLists.txt and generates build files in build/', 'Compiles every source file', 'Runs the program in build/', 'Deletes the build directory'], answer: 0, explain: 'That is the configure step. `cmake --build build` then runs the generated build.' },
      { q: 'A file has `#ifndef LEVEL` / `#define LEVEL 1` / `#endif` and prints LEVEL with %d. It is compiled with `gcc -DLEVEL=4`. What is printed?', options: ['4', '1', '5', 'It does not compile: LEVEL is defined twice'], answer: 0, explain: 'LEVEL is already defined by -D, so the #ifndef skips the default.' },
      { q: 'With gcc, what does a CMake Release build add that a Debug build does not?', options: ['-O3 -DNDEBUG', '-g', '-Wall', '-std=c17'], answer: 0, explain: 'Release uses -O3 -DNDEBUG; Debug uses -g. Warnings and the standard come from your own settings.' },
      { q: 'Why does CMake build in a separate directory?', options: ['Generated files and objects stay out of the source tree, and several configurations can coexist', 'make cannot run in a source directory', 'gcc refuses to write object files next to .c files', 'CMakeLists.txt must not be in the build directory'], answer: 0, explain: 'An out-of-source build keeps sources clean; deleting build/ removes every generated file.' },
    ],
    practical: { task: 'Compile the lesson program with gcc -DAPP_VERSION=7 and run it. What is the first line of output?', accept: ['version: 7', 'version:7'], hint: '-D defines the macro before the first line, so the #ifndef default is skipped.', explain: 'APP_VERSION is 7 from the command line, so printf prints version: 7.' },
  }),
];
