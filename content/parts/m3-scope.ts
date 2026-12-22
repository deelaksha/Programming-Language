import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-scope split into 4 one-idea lessons: block scope, file scope, object lifetime, static local.
export const parts: Lesson[] = [
  L({
    id: 'm3-scope.1', title: 'Block scope',
    summary: 'A name declared inside a block can be used only from its declaration down to that block\'s closing brace.',
    prerequisites: ['m3-callstack'],
    intro: [
      'A **block** is the code between a `{` and its matching `}`: a function body, a loop body, the branches of an if, or a bare pair of braces. The **scope** of a name is the part of the program where that name can be used.',
      'A variable declared inside a block has **block scope**. Think of a room: the name works from where it is declared down to the closing `}`, and nowhere outside. A variable declared in a for header, as in `for (int i = 0; ...)`, belongs to the loop and is gone after it.',
      'An inner block can declare a variable with the same name as one outside it. Inside the inner block the new name hides the outer one. That is **shadowing**: two separate variables, one name. Two different functions can also use the same local name without any clash.',
    ],
    terms: [
      { term: 'Block', meaning: 'The statements between a { and its matching }.' },
      { term: 'Scope', meaning: 'The region of code where a name can be used.' },
      { term: 'Block scope', meaning: 'A name declared inside a block can be used up to that block\'s closing }.' },
      { term: 'Shadowing', meaning: 'Inside an inner block, a declaration with the same name hides the outer one.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int total = 0;\n    for (int i = 1; i <= 3; i++) {\n        int doubled = i * 2;    // exists only inside the loop body\n        total += doubled;\n    }\n    // i and doubled cannot be used here\n    printf("total=%d\\n", total);\n    {\n        int total = 100;        // a different variable: shadows the outer total\n        printf("inner total=%d\\n", total);\n    }\n    printf("outer total=%d\\n", total);\n    return 0;\n}\n`, note: 'Step through the loop and watch doubled appear in the Variables panel on each pass and vanish when the body ends. The bare { } block declares its own total: inside it, total means the new variable (100); after the closing brace, total means the outer one again (12).' },
    internals: [
      '**Look up.** Scope is a compile-time idea. When gcc meets a name, it looks for a declaration in the innermost block first, then in each enclosing block in turn. **The first match wins**, which is how shadowing works.',
      '**Names vanish.** Once compiled, names are gone: each variable is just a place in the function\'s stack frame. gcc may reuse the same bytes for variables whose blocks never overlap.',
      '**Warnings.** gcc does not warn about shadowing with -Wall or -Wextra. The extra option -Wshadow does: "declaration of \'total\' shadows a previous local".',
    ],
    experiments: [
      'Example 1: add `printf("%d\\n", i);` below the loop. gcc stops with "\'i\' undeclared": i belongs to the for loop and does not exist after it.',
      'Example 2: `int x = 1; { int x = 2; printf("%d ", x); } printf("%d\\n", x);` prints `2 1`. The inner x shadows the outer x only inside the braces.',
      'Example 3: `void a(void) { int n = 5; printf("%d\\n", n); }` and `void b(void) { int n = 9; printf("%d\\n", n); }` can both exist. Each n has the scope of its own function body, so they never clash.',
    ],
    debug: { brief: 'The loop should add 1 + 2 + 3 and print `sum=6`, but it prints `sum=0`.', code: `#include <stdio.h>\n\nint main(void) {\n    int sum = 0;\n    for (int i = 1; i <= 3; i++) {\n        int sum = 0;\n        sum += i;\n    }\n    printf("sum=%d\\n", sum);\n    return 0;\n}\n`, hint: 'Inside the loop body, which sum does sum += i; change?', rootCause: 'The line int sum = 0; inside the loop declares a NEW variable that shadows the outer sum. Every addition goes into the inner sum, which is re-created on each pass and vanishes at the }, so the outer sum stays 0.', fix: 'Delete int sum = 0; from the loop body so sum += i; refers to the outer sum.' },
    quiz: [
      { q: 'What does this print?', code: `int x = 1;\n{\n    int x = 2;\n    x++;\n}\nprintf("%d\\n", x);`, options: ['1', '2', '3', 'It does not compile'], answer: 0, explain: 'The inner x is a separate variable. It becomes 3 and disappears at the }, and the outer x is still 1.' },
      { q: 'After `for (int i = 0; i < 3; i++) { }`, what happens if the next line uses i?', options: ['gcc stops: i is undeclared there', 'i holds 3', 'i holds 0', 'i holds 2'], answer: 0, explain: 'A variable declared in a for header has the loop\'s scope. Outside the loop the name does not exist.' },
      { q: 'Where can `doubled` be used in the lesson program?', options: ['Only inside the for loop\'s body, below its declaration', 'Anywhere in main', 'Anywhere in the file', 'Only on the line that declares it'], answer: 0, explain: 'doubled is declared in the loop body block, so its scope ends at that block\'s closing }.' },
    ],
    practical: { task: 'Run the program. What does the line starting with outer total print? (just the number)', accept: ['12'], hint: 'The loop adds 2 + 4 + 6; the inner block changes a different variable.', explain: 'The outer total gets 2 + 4 + 6 = 12. The inner total = 100 is a separate variable.' },
  }),

  L({
    id: 'm3-scope.2', title: 'File scope',
    summary: 'A variable declared outside every function has file scope. Every function below it can use it.',
    prerequisites: ['m3-scope.1'],
    intro: [
      'A variable declared outside every function, at the top level of the file, has **file scope**. It is a **global variable**. Every function written below its declaration can read and change it.',
      'A global is a shared whiteboard: functions can share one value without passing it as an argument. It is also a risk. Any function can change it, so when its value is wrong, every function is a suspect. Prefer parameters and return values; use globals sparingly.',
      '**A global with no initializer starts at 0**, unlike a local. A local with the same name as a global shadows it inside that function, just as an inner block shadows an outer one.',
    ],
    terms: [
      { term: 'File scope', meaning: 'A name declared outside every function can be used from its declaration to the end of the file.' },
      { term: 'Global variable', meaning: 'A variable with file scope, shared by every function below it.' },
    ],
    program: { code: `#include <stdio.h>\n\nint calls;                  // file scope, no initializer: starts at 0\nint limit = 3;              // file scope, starts at 3\n\nvoid tick(void) {\n    calls++;                // tick changes the shared global\n}\n\nint main(void) {\n    printf("before: calls=%d\\n", calls);\n    for (int i = 0; i < limit; i++) {\n        tick();\n    }\n    printf("after: calls=%d\\n", calls);\n    return 0;\n}\n`, note: 'calls and limit are declared above both functions, so tick and main can both use them by name. calls has no initializer, yet the first line prints 0. Each tick() call adds 1 to the same variable that main later prints.' },
    internals: [
      '**Look up.** The compiler finds a name by searching the current block, then each enclosing block, then file scope last. That order is why a local with the same name hides the global.',
      '**Starts at the declaration.** The scope of a global starts at its declaration, not at the top of the file. A function written above the declaration cannot use the name.',
      '**One fixed place.** A file-scope variable is not stored in any function\'s stack frame. It has one fixed place in the program\'s memory, shared by all functions. The next lesson, m3-scope.3, looks at how long that memory lasts.',
    ],
    experiments: [
      'Example 1: `int g;` at file level, then `printf("%d\\n", g);` in main prints `0`. A global with no initializer starts at zero.',
      'Example 2: `int level = 1;` at file level, `void up(void) { level++; }`, then in main `up(); up(); printf("%d\\n", level);` prints `3`. up and main share one variable.',
      'Example 3: with a global `int x = 5;`, a main that declares `int x = 9;` and prints x prints `9`. The local x shadows the global inside main. The global still holds 5.',
    ],
    debug: { brief: 'tick() runs three times, but main prints `calls=0`.', code: `#include <stdio.h>\n\nint calls = 0;\n\nvoid tick(void) {\n    calls++;\n}\n\nint main(void) {\n    int calls = 0;\n    tick();\n    tick();\n    tick();\n    printf("calls=%d\\n", calls);\n    return 0;\n}\n`, hint: 'Inside main, which calls does the printf read?', rootCause: 'main declares a local int calls = 0; that shadows the global. tick increments the global, but main\'s printf reads its own local, which is still 0.', fix: 'Delete int calls = 0; from main so the name refers to the global.' },
    quiz: [
      { q: 'What does this print?', code: `int count;\n\nint main(void) {\n    printf("%d\\n", count);\n    return 0;\n}`, options: ['0', 'Indeterminate: it was never given a value', '1', 'It does not compile'], answer: 0, explain: 'count has file scope and no initializer, so it starts at 0. Only locals without an initializer are indeterminate.' },
      { q: 'What does this print?', code: `int x = 5;\n\nvoid set(void) { x = 8; }\n\nint main(void) {\n    set();\n    printf("%d\\n", x);\n    return 0;\n}`, options: ['8', '5', '0', 'It does not compile'], answer: 0, explain: 'x is a global shared by set and main. set stores 8 into it, and main reads 8.' },
      { q: 'What does this print?', code: `int x = 5;\n\nint main(void) {\n    int x = 2;\n    printf("%d\\n", x);\n    return 0;\n}`, options: ['2', '5', '7', 'It does not compile'], answer: 0, explain: 'The local x shadows the global inside main, so x means the local, 2.' },
      { q: 'Why is it wise to use few globals?', options: ['Any function can change them, so a wrong value is hard to trace', 'They are slower than locals in every case', 'They cannot hold int values', 'They are erased after every call'], answer: 0, explain: 'A global is shared by every function below it, so any of them could be the one that changed it.' },
    ],
    practical: { task: 'Change limit to 5 and run. What does the second line print?', accept: ['after: calls=5', 'after:calls=5', 'calls=5'], hint: 'The loop calls tick() limit times.', explain: 'tick runs 5 times and each call adds 1 to calls.' },
  }),

  L({
    id: 'm3-scope.3', title: 'Object lifetime',
    summary: 'A local lives only while its block runs. A global lives for the whole run of the program.',
    prerequisites: ['m3-scope.2'],
    intro: [
      '**Scope is WHERE a name can be used. Lifetime is HOW LONG its memory exists.** C calls lifetime a variable\'s **storage duration**.',
      'A local has **automatic storage**: its memory is created each time execution enters its block and released when the block ends. Like chalk wiped after each lesson, a function\'s local starts over on every call. Nothing is kept from the previous call.',
      'A global has **static storage**: its memory exists for the whole run, from before main starts until the program ends. Its initializer is applied once, before main runs, and the value carries over from call to call. On Linux that memory sits in the .data or .bss area of the program.',
    ],
    terms: [
      { term: 'Lifetime (storage duration)', meaning: 'How long a variable\'s memory exists while the program runs.' },
      { term: 'Automatic storage', meaning: 'Memory created when a block is entered and released when it ends: locals, on the stack.' },
      { term: 'Static storage', meaning: 'Memory that exists for the whole run of the program: globals.' },
      { term: '.data / .bss', meaning: 'Program memory areas for static-storage variables with a non-zero initializer / with zero or no initializer.' },
    ],
    program: { code: `#include <stdio.h>\n\nint total = 0;             // static storage: lives for the whole run\n\nvoid add_point(void) {\n    int fresh = 0;          // automatic: created again on every call\n    fresh++;\n    total++;\n    printf("fresh=%d total=%d\\n", fresh, total);\n}\n\nint main(void) {\n    add_point();\n    add_point();\n    add_point();\n    return 0;\n}\n`, note: 'Step into each call. fresh appears in a new frame, starts at 0 and reaches 1, then disappears when add_point returns, so it prints 1 every time. total sits outside any frame in the Memory tab and keeps counting: 1, 2, 3.' },
    internals: [
      '**Automatic: the stack.** Automatic variables live in the function\'s stack frame. The frame is set up when the call starts and dropped when it returns, so the same bytes may be reused by the next call or by a different function.',
      '**Static: a fixed place.** Static-storage variables get a fixed place chosen when the program is built. On Linux, those with a non-zero initializer go in the .data section, whose values are stored in the executable file.',
      '**Zero-filled .bss.** Those with no initializer or 0 go in .bss, which the system fills with zeros when the program starts. That is why a global with no initializer starts at 0.',
      '**After the end.** Using a local after its block ends is impossible by name: its scope has ended too. Later, with pointers, you will meet ways to reach dead memory by mistake; that is undefined behaviour.',
    ],
    experiments: [
      'Example 1: `void f(void) { int n = 0; n++; printf("%d\\n", n); }` called three times prints `1` three times. n is created and set to 0 on every call.',
      'Example 2: with a global `int g = 0;`, `void f(void) { g++; printf("%d\\n", g); }` called three times prints `1`, `2`, `3`. g lives for the whole run, so each call sees the last value.',
      'Example 3: `void f(void) { int n; printf("%d\\n", n); }` prints a value nobody can predict. A new automatic variable is not set to anything, so it holds leftover bytes. gcc -Wall warns that n is used uninitialized.',
    ],
    debug: { brief: 'The ID generator should return 1, 2, 3, but it prints `1 1 1`. Step it.', code: `#include <stdio.h>\n\nint next_id(void) {\n    int id = 0;\n    id++;\n    return id;\n}\n\nint main(void) {\n    printf("%d ", next_id());\n    printf("%d ", next_id());\n    printf("%d\\n", next_id());\n    return 0;\n}\n`, hint: 'What happens to id when next_id returns, and what is it set to on the next call?', rootCause: 'id has automatic storage: it is created and set to 0 on every call and destroyed on return, so each call returns 1.', fix: 'The counter needs memory that outlives the call. Move it to file scope (int id = 0; above next_id, without the local declaration). The next lesson, m3-scope.4, shows a way to do this while keeping the name private to the function.' },
    quiz: [
      { q: 'f is called three times. What is printed?', code: `int g = 0;\n\nvoid f(void) {\n    int n = 0;\n    n++;\n    g++;\n    printf("%d%d ", n, g);\n}`, options: ['11 12 13', '11 22 33', '11 11 11', '10 20 30'], answer: 0, explain: 'n is automatic, so it is 1 after n++ on every call. g has static storage and keeps counting 1, 2, 3.' },
      { q: 'Where does `int g;` declared outside all functions live on Linux?', options: ['.bss', '.data', 'The stack', 'Inside main\'s frame'], answer: 0, explain: 'It has static storage and no initializer, so it goes in .bss, which starts as all zeros.' },
      { q: 'When is the memory of a local variable released?', options: ['When its block (for example, the function call) ends', 'When the program ends', 'Never', 'When main starts'], answer: 0, explain: 'Locals have automatic storage: they last only while their block runs.' },
      { q: 'What is the difference between scope and lifetime?', options: ['Scope is where the name can be used; lifetime is how long the memory exists', 'They are two words for the same thing', 'Scope is about memory; lifetime is about names', 'Lifetime only applies to globals'], answer: 0, explain: 'Scope is a property of the name in the source code; lifetime is a property of the memory while the program runs.' },
    ],
    practical: { task: 'Run the program. What does the third line print?', accept: ['fresh=1 total=3', 'fresh=1total=3'], hint: 'fresh restarts at 0 each call; total keeps counting.', explain: 'On the third call fresh is again 1, while total has reached 3.' },
  }),

  L({
    id: 'm3-scope.4', title: 'Static local',
    summary: 'A static local is visible only inside its function, but it lives for the whole program and keeps its value between calls.',
    prerequisites: ['m3-scope.3'],
    intro: [
      'Writing **static** in front of a local declaration, as in `static int count = 0;`, **changes its LIFETIME but not its SCOPE**. The name works only inside its block, like any local. The memory lasts for the whole program, like a global.',
      'A **static local** is initialized ONCE, before the program starts, not each time the declaration is reached. Every call of the function sees the value the previous call left behind.',
      'That gives one function its own private notebook: a counter or memory that no other function can name or change. It is safer than a global. Its initializer must be a constant, such as 0 or 10, because it is applied before any code runs.',
    ],
    terms: [
      { term: 'Static local', meaning: 'A local declared with static: function-only scope, whole-program lifetime.' },
      { term: 'static', meaning: 'Before a local declaration: give it static storage, so it keeps its value between calls.' },
    ],
    program: { code: `#include <stdio.h>\n\nvoid counter(void) {\n    static int count = 0;   // initialized once, keeps its value\n    int normal = 0;         // re-created on every call\n    count++;\n    normal++;\n    printf("count=%d normal=%d\\n", count, normal);\n}\n\nint main(void) {\n    for (int i = 0; i < 3; i++) {\n        counter();\n    }\n    return 0;\n}\n`, note: 'Step into counter on each pass. normal appears in the new frame starting at 0 every time. count lives with the globals in the Memory tab, not in the frame: the line static int count = 0; does not reset it, so it shows 1, 2, 3.' },
    internals: [
      '**Placed like a global.** gcc puts a static local in .data or .bss exactly like a global; only the name is restricted to its function.',
      '**Set at load.** Its initial value is set when the program is loaded, so the declaration line does no work at run time.',
      '**One shared copy.** There is only one copy, and every call shares it. A function with a static local can behave differently depending on its earlier calls: its results depend on history.',
      '**At file scope.** `static` written on a file-scope declaration means something different: the name is private to that .c file (internal linkage). Module 4 covers that use.',
    ],
    experiments: [
      'Example 1: remove `static` from count and run. Every line prints `count=1 normal=1`. count is now automatic and starts over on every call.',
      'Example 2: `int f(void) { static int s = 10; return s++; }` called three times returns 10, 11, 12. The initializer 10 is applied once; each call then adds 1.',
      'Example 3: `void f(int n) { static int s = n; }` does not compile. gcc reports "initializer element is not constant": a static local\'s initializer must be known before the program runs.',
    ],
    debug: { brief: 'next_id should return 1, 2, 3 and uses a static local, yet it still prints `1 1 1`.', code: `#include <stdio.h>\n\nint next_id(void) {\n    static int id;\n    id = 0;\n    id++;\n    return id;\n}\n\nint main(void) {\n    printf("%d ", next_id());\n    printf("%d ", next_id());\n    printf("%d\\n", next_id());\n    return 0;\n}\n`, hint: 'Which line runs once, and which line runs on every call?', rootCause: 'id = 0; is an assignment, not an initializer: it is a statement that runs on every call and wipes the saved value. Only an initializer written in the declaration is applied once.', fix: 'static int id = 0; (and delete the line id = 0;).' },
    quiz: [
      { q: 'f is called three times in a row, printing each result. What appears?', code: `int f(void) {\n    static int s = 0;\n    int n = 0;\n    s++;\n    n++;\n    return s * 10 + n;\n}`, options: ['11 21 31', '11 11 11', '11 22 33', '10 20 30'], answer: 0, explain: 's is static, so it counts 1, 2, 3 across calls. n is automatic and is 1 after n++ on every call.' },
      { q: 'counter() has `static int count`. Can main read `count` by name?', options: ['No: its scope is only counter\'s body, even though its memory lasts the whole program', 'Yes, because static variables are global', 'Yes, but only after counter has been called once', 'No, because count is destroyed when counter returns'], answer: 0, explain: 'Scope and lifetime are separate. A static local has function-only scope but whole-program lifetime.' },
      { q: 'How many times is the initializer of a static local applied?', options: ['Once, before the program starts', 'On every call', 'Never', 'Once per block it is in'], answer: 0, explain: 'In C a static local is initialized once, before program start-up; the value is stored in the executable or zero-filled in .bss.' },
      { q: 'What does this print?', code: `int f(void) {\n    static int s = 5;\n    s = s * 2;\n    return s;\n}\n\nint main(void) {\n    f();\n    printf("%d\\n", f());\n    return 0;\n}`, options: ['20', '10', '5', '40'], answer: 0, explain: 'The first call doubles s from 5 to 10; the second doubles it again to 20, which is printed.' },
    ],
    practical: { task: 'Run the program. What is the last count value printed by counter()?', accept: ['3'], hint: 'count keeps its value between calls.', explain: 'count goes 1, 2, 3 while normal stays 1.' },
  }),
];
