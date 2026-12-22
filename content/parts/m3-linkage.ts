import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

// m3-linkage split into three one-idea parts. Each program is one file; what a second .c file would
// contain is explained in the note and the examples (multi-file builds come in Module 4).
export const parts: Lesson[] = [
  L({
    id: 'm3-linkage.1', title: 'External linkage',
    summary: 'A global variable or function without static is shared by every file of the program. Other files reach it through a declaration.',
    prerequisites: ['m3-scope'],
    intro: [
      'A larger program is split into several .c files. gcc compiles each one on its own. Then the **linker** joins the pieces into one program. **Linkage** decides whether the same name in two files means the same thing.',
      'A function or global variable without `static` has **external linkage**. It is a public name: every file of the program can use it. A file that uses it needs a **declaration** first. For a function that is the prototype, `int bump(void);`. For a variable it uses the keyword extern: `extern int counter;`.',
      'A declaration is a promise: "this name exists and has this type". A **definition** keeps the promise. `int counter = 10;` reserves the memory, and a function with its body `{ … }` is a definition. **Declare as often as you like; define once.**',
      'This lesson keeps everything in one file with the definitions at the bottom. The declarations at the top do the same job they would do in a second file.',
    ],
    terms: [
      { term: 'Linkage', meaning: 'Decides whether the same name in different files is the same variable or function.' },
      { term: 'External linkage', meaning: 'The name can be used from every file of the program.' },
      { term: 'Declaration', meaning: 'Announces a name and its type: extern int counter; or int bump(void);' },
      { term: 'Definition', meaning: 'Creates the thing: int counter = 10; or a function with its body.' },
      { term: 'extern', meaning: 'Declares a variable without defining it. The definition is somewhere else.' },
    ],
    program: { code: `#include <stdio.h>

extern int counter;            // declaration: counter exists somewhere
int bump(void);                // declaration of a function (a prototype)

int main(void) {
    bump();
    bump();
    printf("counter = %d\\n", counter);
    return 0;
}

int counter = 10;              // definition: creates counter

int bump(void) {               // definition: the function with its body
    counter++;
    return counter;
}
`, note: 'main uses counter and bump before their definitions appear: the two declarations at the top make that legal. In a two-file program, the bottom part would be its own counter.c and the top part main.c, with exactly the same declarations. Each bump adds 1 to the one shared counter, so it prints counter = 12.' },
    internals: [
      '**Compile.** gcc compiles main.c, which only declares counter. It cannot know the address yet, so it leaves a reference to the name in the object file.',
      '**Record.** nm shows what each object file holds. In main.o: `U counter` and `U bump` (undefined here). In counter.o: `D counter` (initialized data) and `T bump` (code).',
      '**Link.** The linker matches each `U` to the one file that defines the name and fills in its address.',
      '**Defaults.** Functions have external linkage by default, so `extern int bump(void);` means the same as `int bump(void);`. For variables the extern matters: without it, `int counter;` at file scope is a definition, not just a declaration.',
    ],
    experiments: [
      'Example 1: put the top part (with main) in main.c and the bottom part in counter.c. Build with `gcc main.c counter.c -o app`. Running ./app prints `counter = 12`, same as the one-file version.',
      'Example 2: delete the line `extern int counter;`. gcc stops at the printf line with "\'counter\' undeclared (first use in this function)". The definition comes later in the file, too late.',
      'Example 3: `extern int counter = 10;` at file scope is not just a declaration. The initializer makes it a definition. gcc compiles it but warns "\'counter\' initialized and declared \'extern\'".',
    ],
    debug: { brief: 'This file declares total and uses it, but the program cannot be built: the link fails.', code: `#include <stdio.h>

extern int total;

int main(void) {
    total = total + 5;
    printf("total = %d\\n", total);
    return 0;
}
`, hint: 'extern says total is defined somewhere else. Where?', rootCause: 'extern int total; only declares the variable. No file defines it, so the file compiles but the linker cannot find total: "undefined reference to `total\'".', fix: 'Add exactly one definition, in this file or another one: int total = 0;' },
    quiz: [
      { q: 'What does `extern int counter;` at file scope do?', options: ['Declares counter without creating storage; one definition must exist somewhere', 'Creates counter and sets it to 0', 'Makes counter private to this file', 'Gives every file its own copy of counter'], answer: 0, explain: 'extern only announces the name and type. If no file defines counter, the link fails with "undefined reference".' },
      { q: 'Which of these lines is a definition?', options: ['int counter = 10;', 'extern int counter;', 'int bump(void);', 'extern int bump(void);'], answer: 0, explain: 'Only int counter = 10; creates something (and gives it a value). The other three only announce a name and its type.' },
      { q: 'main.c declares `extern int counter;` and uses it, but no file defines counter. What happens?', options: ['main.c compiles, but linking fails with an undefined reference to counter', 'counter is created automatically with the value 0', 'gcc reports an error while compiling main.c', 'Each file silently gets its own counter'], answer: 0, explain: 'A declaration is enough to compile a file. The missing definition is found only when the linker joins the files.' },
    ],
    practical: { task: 'Add a third bump(); call in main and run the program. What does it print?', accept: ['counter = 13', 'counter=13', '13'], hint: 'Each call adds 1 to the shared counter.', explain: '10 + 1 + 1 + 1 = 13.' },
  }),

  L({
    id: 'm3-linkage.2', title: 'Internal linkage',
    summary: 'static at file scope makes a function or global variable private to its own file.',
    prerequisites: ['m3-linkage.1'],
    intro: [
      'Not every function in a file is meant for other files. `static` in front of a function or global variable gives it **internal linkage**. The name works anywhere in its own file. No other file can reach it, not even with extern. **static at file scope = private to this file.**',
      'Think of it as a private room. Two files can each have their own `static int count;` with no clash: two separate variables that share a name. Make helpers static, and keep external linkage only for the functions other files need.',
      'This is a different job from the static local in m3-scope. Inside a function, static changes how long a variable lives. At **file scope**, outside every function, it changes who can see the name. A local variable has **no linkage** at all: nothing outside its block can name it.',
    ],
    terms: [
      { term: 'Internal linkage', meaning: 'The name can be used only within its own file: static at file scope.' },
      { term: 'No linkage', meaning: 'The name can be used only inside its own block: local variables.' },
      { term: 'File scope', meaning: 'Outside every function: visible from that point to the end of the file.' },
    ],
    program: { code: `#include <stdio.h>

static int calls = 0;          // internal linkage: private to this file

static int twice(int x) {      // internal linkage: a private helper
    return x * 2;
}

int next_even(void) {          // external linkage: other files may call it
    calls++;
    return twice(calls);
}

int main(void) {
    printf("%d\\n", next_even());
    printf("%d\\n", next_even());
    printf("calls = %d\\n", calls);
    return 0;
}
`, note: 'Inside this file, static changes nothing you can see: main, next_even and twice all use calls freely. The difference is for other files: they could call next_even, but not twice, and could not reach calls. Each next_even call adds 1 to calls and returns twice that value, so the program prints 2, 4 and calls = 2.' },
    internals: [
      '**Compile.** The object file still contains the static names, but marked as local symbols.',
      '**Record.** nm shows the difference by letter case: `T next_even` (global code) against `t twice` (local code), and `b calls` (local, zero-initialized data in .bss).',
      '**Link.** The linker never matches a local symbol against other files. Lowercase names stay in their own file.',
      '**Warn.** gcc -Wall warns "defined but not used" for a static function its file never calls. It cannot warn for a non-static one: another file might call it.',
    ],
    experiments: [
      'Example 1: another file writes `extern int calls;` and uses it. The link fails with "undefined reference to `calls\'". The only definition is static, so the linker does not offer it to other files.',
      'Example 2: a.c has `static int count = 1;` and b.c has `static int count = 2;`. The program links fine. Each file sees its own count: 1 in a.c, 2 in b.c.',
      'Example 3: remove `static` from twice. The program prints the same. But now other files can call twice, and another file with its own function named twice would clash at link time.',
    ],
    debug: { brief: 'This file is linked with helpers.c, which contains `static int calls = 0;` and the functions that update it. The link fails with "undefined reference to `calls\'".', code: `#include <stdio.h>

extern int calls;              // helpers.c has: static int calls = 0;

int main(void) {
    calls++;
    printf("calls = %d\\n", calls);
    return 0;
}
`, hint: 'Who can see a static variable?', rootCause: 'static gives calls internal linkage, so it is private to helpers.c. The extern declaration here asks for a calls with external linkage, and no file provides one.', fix: 'Either remove static from the definition in helpers.c, or (better) keep it private and give helpers.c a function that returns it, such as int get_calls(void);' },
    quiz: [
      { q: 'A function declared static at file scope can be called from…', options: ['only its own .c file', 'any .c file', 'only main', 'only the file that includes its header'], answer: 0, explain: 'static at file scope gives internal linkage: the name is private to the file that defines it.' },
      { q: 'Which of these has NO linkage?', options: ['A local variable declared inside a function', 'A global int at file scope', 'A static global variable', 'A function without static'], answer: 0, explain: 'Locals cannot be referred to from anywhere else, so they have no linkage. A static global still has internal linkage (visible throughout its file); a plain global or function has external linkage.' },
      { q: 'a.c and b.c each contain `static int count = 0;` at file scope and are linked together. What happens?', options: ['It links: they are two separate variables, one per file', 'The linker reports a multiple definition of count', 'Both files share one count', 'The compiler reports a redefinition'], answer: 0, explain: 'Each static count is private to its file, so the linker never compares them. There is no clash.' },
      { q: 'a.c defines `static int calls = 0;`. b.c declares `extern int calls;` and uses it. What happens?', options: ['The link fails: undefined reference to calls', 'b.c uses a.c\'s calls', 'b.c gets its own calls, set to 0', 'b.c fails to compile'], answer: 0, explain: 'b.c compiles, because it has a declaration. But the only calls is private to a.c, so the linker finds no definition for b.c.' },
    ],
    practical: { task: 'Add a third printf("%d\\n", next_even()); line before the calls line and run it. What does the last line print?', accept: ['calls = 3', 'calls=3', '3'], hint: 'Count the calls to next_even.', explain: 'next_even now runs three times, and each run adds 1 to calls.' },
  }),

  L({
    id: 'm3-linkage.3', title: 'One definition',
    summary: 'A name with external linkage may be declared many times. It must be defined exactly once in the whole program.',
    prerequisites: ['m3-linkage.2'],
    intro: [
      'A name with external linkage can be declared as often as needed, usually once in each file that uses it. All the declarations must agree on the type. But the whole program holds **exactly one definition**. This is the **one-definition rule**.',
      'Break it and you get one of three errors. Zero definitions: the linker says "undefined reference". Two in one file: the compiler says "redefinition". Two in different files: each file compiles, then the linker sees both and reports "**multiple definition**".',
      'The usual layout follows from the rule. The definition `int limit = 20;` sits in one .c file. The declaration `extern int limit;` goes in a **header file** (.h) that every user of limit pulls in with `#include`.',
    ],
    terms: [
      { term: 'One-definition rule', meaning: 'Each variable or function with external linkage is defined exactly once in the whole program.' },
      { term: 'Header file', meaning: 'A .h file of declarations, included by every .c file that needs them.' },
      { term: 'Multiple definition', meaning: 'The linker error when two files define the same external name.' },
    ],
    program: { code: `#include <stdio.h>

extern int limit;              // a declaration, as a header would give it
extern int limit;              // repeated: allowed, same name and type
void report(void);
void report(void);

int main(void) {
    report();
    limit = 30;
    report();
    return 0;
}

int limit = 20;                // the one definition of limit

void report(void) {            // the one definition of report
    printf("limit = %d\\n", limit);
}
`, note: 'Every name is declared twice and defined once, and gcc accepts it without a warning. All the declarations and the definition refer to the same single limit, so the change made in main is what report prints the second time: limit = 20, then limit = 30.' },
    internals: [
      '**Collect.** The linker builds a table of every external name each object file defines.',
      '**Check.** A second definition of a name already in the table is "multiple definition". A reference with no entry is "undefined reference".',
      '**Names only.** The linker matches names, not types. If one file declares `extern long limit;` but limit is defined as an int, the program links, and using it is undefined behaviour. A shared header keeps declarations and definition in agreement.',
      '**Tentative definitions.** `int limit;` with no initializer at file scope is a **tentative definition**. Within one file, several can repeat (even next to `int limit = 20;`) and they merge into one definition. Across files, gcc 10 and later (default -fno-common) reports a multiple definition for them.',
    ],
    experiments: [
      'Example 1: add a second line `int limit = 50;` below `int limit = 20;`. gcc stops with "redefinition of \'limit\'". One file, two definitions.',
      'Example 2: a.c and b.c both contain `int limit = 10;`. Each file compiles, but `gcc a.c b.c` fails at the link: "multiple definition of `limit\'". The fix: `extern int limit;` in one of them.',
      'Example 3: `int limit;` followed by `int limit = 20;` in one file compiles cleanly. The first line is a tentative definition. It merges with the real one into a single limit, which holds 20.',
    ],
    debug: { brief: 'gcc refuses this file and reports an error on the last line. Run it and read the error.', code: `#include <stdio.h>

int limit = 10;

int main(void) {
    printf("limit = %d\\n", limit);
    return 0;
}

int limit = 20;
`, hint: 'How many definitions of limit are there?', rootCause: 'limit is defined twice with initializers in the same file: "redefinition of \'limit\'". Across two files the same mistake is reported by the linker instead: "multiple definition of `limit\'".', fix: 'Keep one definition; use extern int limit; everywhere else (normally in a header).' },
    quiz: [
      { q: 'a.c and b.c both contain `int limit = 10;` at file scope and are linked into one program. What happens?', options: ['The linker reports a multiple definition of limit', 'Each file silently gets its own limit', 'The definition in the later file wins', 'The compiler merges them because the values are equal'], answer: 0, explain: 'Both are definitions with external linkage, which breaks the one-definition rule: ld says "multiple definition of `limit\'". Use extern in one file, or static in both if they really should be separate.' },
      { q: 'How many times may `extern int limit;` appear in a program?', options: ['As often as needed, as long as all declarations agree on the type', 'Exactly once', 'Once per file, and never in the file that defines limit', 'Never more than twice'], answer: 0, explain: 'Declarations create nothing, so repeating them is harmless. Only the definition is limited to one.' },
      { q: 'On x86-64 Linux with gcc 13, a.c and b.c both contain `int count;` (no initializer) at file scope. What does linking them do?', options: ['Fails with a multiple definition of count', 'Links, and both files share one count', 'Links, and each file has its own count', 'Fails with an undefined reference to count'], answer: 0, explain: 'Each int count; is a tentative definition, which becomes a real definition of its file. Since gcc 10 the default is -fno-common, so the linker reports both definitions.' },
      { q: 'Where does the `extern int limit;` declaration usually go?', options: ['In a header file that every .c file using limit includes', 'In the .c file that defines limit, and nowhere else', 'Inside main', 'Nowhere: extern is never needed'], answer: 0, explain: 'One header keeps every file\'s declaration identical, and the single definition lives in one .c file.' },
    ],
    practical: { task: 'How many definitions of limit does the lesson program contain?', accept: ['1', 'one'], hint: 'Count the lines that create limit, not the ones that announce it.', explain: 'The two extern lines are declarations; int limit = 20; is the only definition.' },
  }),
];
