import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-functions split into 5 one-idea lessons: define, call, parameters, return value, prototype.
export const parts: Lesson[] = [
  L({
    id: 'm3-functions.1', title: 'Define a function',
    summary: 'A function definition gives a block of code a name, a return type and a parameter list. It runs only when called.',
    prerequisites: ['m3-for'],
    intro: [
      'A **function** is a named recipe: a block of code you can run by name. You have already written one, `main`. A **definition** has a header and a body: `void say_hello(void) { printf("hello\\n"); }`.',
      'Read the header left to right. `void` before the name is the **return type**: this function gives no value back. `say_hello` is the name. `(void)` is the **parameter list**: here, no inputs. The **body** between `{` and `}` holds the statements.',
      '**A definition on its own does nothing.** Its body runs only when other code **calls** it by name with parentheses: `say_hello();`. The program defines two functions but calls only one, so only one of them prints.',
    ],
    terms: [
      { term: 'Function', meaning: 'A named block of code that runs when it is called.' },
      { term: 'Definition', meaning: 'The header and body of a function: the code it runs.' },
      { term: 'Return type', meaning: 'The type written before the name. void means no value comes back.' },
      { term: 'Parameter list', meaning: 'The part in parentheses after the name. (void) means no inputs.' },
      { term: 'Body', meaning: 'The statements between the function\'s { and }.' },
    ],
    program: { code: `#include <stdio.h>\n\nvoid say_hello(void) {          // definition: runs only when called\n    printf("hello\\n");\n}\n\nvoid say_bye(void) {            // defined, but never called\n    printf("bye\\n");\n}\n\nint main(void) {\n    say_hello();                // run say_hello's body once\n    printf("done\\n");\n    return 0;\n}\n`, note: 'Two functions are defined above main, but the program still starts at main. The line say_hello(); runs say_hello\'s body, which prints hello. say_bye is never called, so bye is never printed: a definition alone does not run anything.' },
    internals: [
      '**Compile.** The compiler turns each function body into a block of machine instructions labelled with the function\'s name. Defining a function costs no time while the program runs; only calling it does.',
      '**Start at main.** Execution always starts at main, wherever main appears in the file. Other functions run only when a call reaches them.',
      '**File level only.** Function definitions sit at file level, outside every other function. Standard C does not allow a function to be defined inside another function\'s body.',
    ],
    experiments: [
      'Example 1: `void beep(void) { printf("beep\\n"); }` defined above main, with no call anywhere, prints nothing. The recipe is written, but nobody asks for it.',
      'Example 2: add `say_bye();` below `say_hello();` in main. The program now prints `hello`, `bye`, `done`: each function runs when its call is reached.',
      'Example 3: `void stars(void) { printf("***\\n"); printf("***\\n"); }` holds two statements in its body. One call, `stars();`, runs both and prints two lines of `***`.',
    ],
    debug: { brief: 'The program should print `hello` and then `done`, but it prints only `done`.', code: `#include <stdio.h>\n\nvoid say_hello(void) {\n    printf("hello\\n");\n}\n\nint main(void) {\n    printf("done\\n");\n    return 0;\n}\n`, hint: 'Where in main does say_hello run?', rootCause: 'say_hello is defined but never called. A definition only describes the code; main must contain the call say_hello(); for the body to run.', fix: 'Add say_hello(); as the first line of main, above printf("done\\n");.' },
    quiz: [
      { q: 'In `void say_hello(void) { printf("hi\\n"); }`, what does the first `void` mean?', options: ['The function gives no value back', 'The function takes no inputs', 'The function is empty', 'The function is never called'], answer: 0, explain: 'The word before the name is the return type. void there means no value is returned. The void inside the parentheses is the one that means "no inputs".' },
      { q: 'What does this program print?', code: `void a(void) { printf("A\\n"); }\nvoid b(void) { printf("B\\n"); }\n\nint main(void) {\n    b();\n    return 0;\n}`, options: ['B', 'A then B', 'A', 'Nothing'], answer: 0, explain: 'Only b is called. a is defined but its body never runs.' },
      { q: 'Where does a C program start running?', options: ['At main, wherever it is in the file', 'At the first function in the file', 'At the last function in the file', 'At every function, in order'], answer: 0, explain: 'Execution starts at main. Other functions run only when called.' },
    ],
    practical: { task: 'In the program, add the call say_bye(); just before printf("done\\n");. What is the second line of output?', accept: ['bye'], hint: 'The calls run in the order they appear in main.', explain: 'say_hello prints hello, then say_bye prints bye, then main prints done.' },
  }),

  L({
    id: 'm3-functions.2', title: 'Call a function',
    summary: 'A call jumps into a function\'s body. When the body ends, execution comes back to just after the call.',
    prerequisites: ['m3-functions.1'],
    intro: [
      'A **call** is the function\'s name, parentheses and a semicolon: `line();`. It is a detour. Execution jumps to the first statement of `line`\'s body. When the body ends, execution comes back to main and carries on right after the call.',
      'The **caller** makes the call (here main). The **callee** is the function being called (here line). **While the callee runs, the caller waits.**',
      'You can call a function as many times as you like, from anywhere below its definition. Each call runs the whole body again. Write the code once, use it many times: that is why functions exist.',
    ],
    terms: [
      { term: 'Call', meaning: 'Runs a function: its name, then parentheses. line();' },
      { term: 'Caller', meaning: 'The function that contains the call.' },
      { term: 'Callee', meaning: 'The function being called.' },
    ],
    program: { code: `#include <stdio.h>\n\nvoid line(void) {\n    printf("--------\\n");\n}\n\nint main(void) {\n    line();                     // jump into line, then come back\n    printf("  MENU\\n");\n    line();\n    printf("1. start\\n");\n    printf("2. quit\\n");\n    line();\n    return 0;\n}\n`, note: 'Use "Step into" on a line(); call: execution moves into line\'s body, prints the dashes, and returns to the next line of main. line is defined once and called three times, so the dashes appear three times.' },
    internals: [
      '**Save the way back.** At the machine level a call saves the address of the next instruction in the caller, the **return address**, then jumps to the callee.',
      '**Fresh room.** Each call gets fresh memory for the callee\'s own variables, released when the call ends. The simulator shows this as a new frame in the Call stack panel; m3-callstack looks at it closely.',
      '**Jump back.** When the callee finishes, it jumps back to the saved return address. That is how execution knows where to come back to.',
      '**Calls inside calls.** A function can call another function. The inner call finishes first, then the outer function carries on after it.',
    ],
    experiments: [
      'Example 1: with `line` from the program, `line(); line();` prints two rows of dashes. Each call runs the whole body once.',
      'Example 2: `for (int i = 0; i < 3; i++) { line(); }` prints three rows of dashes. A call is a statement like any other, so it can sit inside a loop.',
      'Example 3: `void top(void) { printf("top\\n"); line(); printf("end\\n"); }` called once from main prints `top`, the dashes, then `end`. top waits while line runs, then carries on.',
    ],
    debug: { brief: 'The menu should print the title between two dashed lines, but the title comes out below both lines.', code: `#include <stdio.h>\n\nvoid line(void) {\n    printf("--------\\n");\n}\n\nint main(void) {\n    line();\n    line();\n    printf("  MENU\\n");\n    return 0;\n}\n`, hint: 'Output appears in the order the statements in main run.', rootCause: 'Both calls run before the printf of the title. Each call prints at the moment it is reached, so the title is printed last.', fix: 'Move one line(); below printf("  MENU\\n");.' },
    quiz: [
      { q: 'What does this program print?', code: `void hi(void) { printf("hi "); }\n\nint main(void) {\n    printf("a ");\n    hi();\n    printf("b\\n");\n    return 0;\n}`, options: ['a hi b', 'hi a b', 'a b hi', 'a b'], answer: 0, explain: 'main prints a, then the call runs hi\'s body (hi), then execution returns to main, which prints b.' },
      { q: 'How many times is "x" printed?', code: `void x(void) { printf("x\\n"); }\n\nint main(void) {\n    for (int i = 0; i < 4; i++) {\n        x();\n    }\n    return 0;\n}`, options: ['4', '1', '0', '5'], answer: 0, explain: 'The loop body runs 4 times (i = 0, 1, 2, 3) and each run calls x once.' },
      { q: 'After the callee\'s body ends, where does execution continue?', options: ['In the caller, right after the call', 'At the start of main', 'At the next function in the file', 'The program ends'], answer: 0, explain: 'The return address saved by the call points just after the call, so the caller carries on from there.' },
      { q: 'What does this print?', code: `void b(void) { printf("b "); }\nvoid a(void) { printf("a1 "); b(); printf("a2 "); }\n\nint main(void) {\n    a();\n    printf("end\\n");\n    return 0;\n}`, options: ['a1 b a2 end', 'a1 a2 b end', 'b a1 a2 end', 'a1 b end a2'], answer: 0, explain: 'a prints a1, calls b (b), and when b ends a carries on and prints a2. Then main prints end.' },
    ],
    practical: { task: 'Run the program. How many lines of dashes does it print?', accept: ['3', 'three'], hint: 'Count the line(); calls in main.', explain: 'line is called three times, and each call prints one row of dashes.' },
  }),

  L({
    id: 'm3-functions.3', title: 'Parameters',
    summary: 'A parameter is a variable that receives a copy of the argument written in the call.',
    prerequisites: ['m3-functions.2'],
    intro: [
      'A **parameter** is a variable in the function\'s header: in `void show_sum(int a, int b)`, a and b are parameters. They are input slots, so one function can work on different numbers each time.',
      'Each value written in the call is an **argument**. In `show_sum(2, 3)` the arguments are 2 and 3. **Arguments match parameters by position**: the first goes into a (a = 2), the second into b (b = 3). The counts must match.',
      'C uses **pass by value**: each parameter is a new variable holding a COPY of the argument, like a photocopy handed over the counter. If the function changes its parameter, only the copy changes. The caller\'s variable keeps its value.',
    ],
    terms: [
      { term: 'Parameter', meaning: 'A variable in the function header that receives a value from the call.' },
      { term: 'Argument', meaning: 'A value written in the call, such as 2 in show_sum(2, 3).' },
      { term: 'Pass by value', meaning: 'The callee gets a copy of each argument, never the caller\'s variable itself.' },
    ],
    program: { code: `#include <stdio.h>\n\nvoid show_sum(int a, int b) {   // two int parameters\n    printf("%d + %d = %d\\n", a, b, a + b);\n}\n\nvoid try_change(int v) {\n    v = 999;                    // changes only the copy\n    printf("inside: v=%d\\n", v);\n}\n\nint main(void) {\n    int keep = 7;\n    show_sum(2, 3);\n    show_sum(keep, 10);         // the value of keep is copied in\n    try_change(keep);\n    printf("after: keep=%d\\n", keep);\n    return 0;\n}\n`, note: 'Step into show_sum: a and b appear in its frame holding 2 and 3, then 7 and 10 on the second call. Step into try_change: v starts as a copy of keep (7) and becomes 999, but after the call keep in main still holds 7.' },
    internals: [
      '**Evaluate.** An argument can be any expression of the right type: a number, a variable, or a calculation such as `keep + 1`. It is worked out first.',
      '**Pass.** On x86-64 Linux (the System V calling convention), the first six integer arguments travel in the registers rdi, rsi, rdx, rcx, r8 and r9.',
      '**Store.** Without optimization, gcc then stores them into the callee\'s own memory. That is why the simulator shows parameters inside the function\'s frame.',
      '**Live and die.** A parameter is a local variable of the function that starts with the argument\'s value. It is created when the call starts and disappears when the call ends.',
    ],
    experiments: [
      'Example 1: `show_sum(4, 5);` prints `4 + 5 = 9`. a receives 4 and b receives 5, matched by position.',
      'Example 2: `int x = 1;` then `show_sum(x + 1, x * 10);` prints `2 + 10 = 12`. Each argument is worked out first, then its value is copied in.',
      'Example 3: `show_sum(1);` does not compile. gcc reports "too few arguments to function \'show_sum\'": every parameter needs an argument.',
    ],
    debug: { brief: 'Challenge (compiler warning): reset should set the score to 0, but the program prints `score: 42`, and `gcc -Wall -Wextra` prints a warning about reset.', code: `#include <stdio.h>\n\nvoid reset(int count) {\n    count = 0;\n}\n\nint main(void) {\n    int score = 42;\n    reset(score);\n    printf("score: %d\\n", score);\n    return 0;\n}\n`, hint: 'What does count hold when reset starts, and is it the same variable as score?', rootCause: 'count is a copy of score. Setting count to 0 changes only the copy, which disappears when reset returns, so score still holds 42. gcc -Wextra notices that the new value is never used: "parameter \'count\' set but not used [-Wunused-but-set-parameter]".', fix: 'A function cannot change the caller\'s variable through a copy. Set it in main (score = 0;), or let a function hand back a new value with return (the next lesson, m3-functions.4).' },
    quiz: [
      { q: 'What is y after this runs?', code: `void f(int x) { x = 5; }\n\nint main(void) {\n    int y = 1;\n    f(y);\n    return 0;\n}`, options: ['1', '5', 'undefined', '0'], answer: 0, explain: 'x is a copy of y. Changing x does not touch y, which stays 1.' },
      { q: 'In `show_sum(2, 3)`, what are 2 and 3?', options: ['Arguments', 'Parameters', 'Return values', 'Return types'], answer: 0, explain: 'The values in the call are arguments. a and b in the header are the parameters that receive them.' },
      { q: 'What does this print?', code: `void pair(int first, int second) {\n    printf("%d %d\\n", second, first);\n}\n\nint main(void) {\n    pair(8, 3);\n    return 0;\n}`, options: ['3 8', '8 3', '8 8', '3 3'], answer: 0, explain: 'Arguments are matched by position: first = 8, second = 3. printf lists second first, so it prints 3 8.' },
      { q: 'What does gcc do with `show_sum(1, 2, 3);` when show_sum has two parameters?', options: ['Stops with an error: too many arguments', 'Ignores the extra 3', 'Adds all three numbers', 'Compiles and warns only'], answer: 0, explain: 'The compiler knows show_sum takes two ints, so a call with three arguments is rejected: "too many arguments to function".' },
    ],
    practical: { task: 'Change the second call to show_sum(keep, 100); and run. What does the second line print?', accept: ['7 + 100 = 107', '7+100=107'], hint: 'keep holds 7.', explain: 'a receives a copy of keep (7) and b receives 100, so the line is 7 + 100 = 107.' },
  }),

  L({
    id: 'm3-functions.4', title: 'Return value',
    summary: 'return hands one value back to the caller. The call expression then stands for that value.',
    prerequisites: ['m3-functions.3'],
    intro: [
      'A function can give one value back to its caller. The return type says which type: `int add(int a, int b)` returns an int. Inside the body, a **return statement** such as `return result;` ends the function and hands result back.',
      'The **return value** takes the place of the call. In `int s = add(2, 3);`, the call add(2, 3) becomes 5, and s starts at 5. A call can go anywhere a value of that type fits: in a printf, in a calculation, or as an argument of another call.',
      '**Printing is not returning.** A printf inside the function shows text on the screen. Only return hands a value back to the caller. A `void` function returns nothing, so its call cannot be used as a value.',
    ],
    terms: [
      { term: 'Return value', meaning: 'The value a function hands back to its caller with return.' },
      { term: 'return statement', meaning: 'return expr; ends the function and gives expr\'s value to the caller.' },
    ],
    program: { code: `#include <stdio.h>\n\nint add(int a, int b) {\n    int result = a + b;\n    return result;              // hand the sum back\n}\n\nint square(int x) {\n    return x * x;\n}\n\nint main(void) {\n    int s = add(2, 3);          // the call becomes 5\n    int q = square(4);\n    printf("s=%d q=%d\\n", s, q);\n    printf("nested: %d\\n", add(add(1, 2), 3));\n    printf("mixed: %d\\n", square(add(1, 1)) + 1);\n    return 0;\n}\n`, note: 'Step into add: when return runs, the frame disappears and s in main receives 5. On the nested line the inner add(1, 2) runs first and its result 3 becomes the first argument of the outer call. The last line squares 2 and adds 1.' },
    internals: [
      '**Return ends the call.** return ends the function at once: statements after a return that runs are skipped. A function may contain several return statements, for example one in each branch of an if.',
      '**Hand back in a register.** On x86-64 Linux an int return value travels back in the register eax (the low half of rax). The caller reads it from there right after the call.',
      '**Missing return.** If a function with a non-void return type reaches its closing } without a return, and the caller uses the result, the behaviour is undefined. gcc -Wall warns: "control reaches end of non-void function".',
    ],
    experiments: [
      'Example 1: `int d = add(10, 20) * 2;` sets d to 60. The call becomes 30 first, then it is multiplied.',
      'Example 2: `int twice(int x) { printf("%d\\n", x * 2); return x; }` then `int r = twice(5);` prints 10 but r is 5. The printf shows a value; only return hands one back.',
      'Example 3: `int sign(int n) { if (n < 0) return -1; return 1; }` then `printf("%d\\n", sign(-7));` prints `-1`. The first return runs and the function ends. The second is never reached.',
    ],
    debug: { brief: 'Challenge (missing return): max should return the larger value, but for max(3, 3) the result cannot be trusted. Step it with a = 3, b = 3.', code: `#include <stdio.h>\n\nint max(int a, int b) {\n    if (a > b) return a;\n    if (b > a) return b;\n}\n\nint main(void) {\n    int m = max(3, 3);\n    printf("%d\\n", m);\n    return 0;\n}\n`, hint: 'Which return runs when a == b?', rootCause: 'Neither condition is true, so control reaches the end of an int function without a return. Using that missing value is undefined behaviour; the simulator warns, and gcc -Wall reports "control reaches end of non-void function [-Wreturn-type]".', fix: 'Make sure every path returns: if (a > b) return a; return b;' },
    quiz: [
      { q: 'With `int add(int a, int b) { return a + b; }`, what does `printf("%d\\n", add(add(1, 2), 3));` print?', options: ['6', '3', '5', 'It does not compile'], answer: 0, explain: 'The inner call returns 3, which becomes the first argument of the outer call: add(3, 3) = 6.' },
      { q: 'What does this program print?', code: `int twice(int x) {\n    printf("%d\\n", x * 2);\n    return x;\n}\n\nint main(void) {\n    int r = twice(5);\n    printf("%d\\n", r);\n    return 0;\n}`, options: ['`10`, then `5`', '`10`, then `10`', '`5`, then `10`', 'Only `10`'], answer: 0, explain: 'twice prints 10 but returns x, which is 5. r receives the returned value.' },
      { q: 'What does this print?', code: `int f(int n) {\n    return n + 1;\n    printf("never\\n");\n}\n\nint main(void) {\n    printf("%d\\n", f(4));\n    return 0;\n}`, options: ['5', 'never, then 5', '4', '5, then never'], answer: 0, explain: 'return ends the function at once, so the printf after it never runs. f(4) gives 5.' },
      { q: 'Where does an int return value travel back to the caller on x86-64 Linux with gcc?', options: ['In the eax register (the low half of rax)', 'In the rdi register', 'Through printf', 'In a global variable'], answer: 0, explain: 'The System V calling convention returns integers in rax; an int uses its low 32 bits, eax. rdi carries the first argument.' },
    ],
    practical: { task: 'Run the program. What does the line starting with mixed print? (just the number)', accept: ['5'], hint: 'add(1, 1) is 2; square(2) is 4; then + 1.', explain: 'square(add(1, 1)) is square(2) = 4, plus 1 is 5.' },
  }),

  L({
    id: 'm3-functions.5', title: 'Prototype',
    summary: 'A prototype tells the compiler a function\'s name and types, so you can call it above its definition.',
    prerequisites: ['m3-functions.4'],
    intro: [
      'The compiler reads a file once, top to bottom. **When it reaches a call, it must already know the function\'s return type and parameter types**, to check the arguments and use the result. So far every function was defined above main.',
      'A **prototype** (a function **declaration**) is the header alone, ending in a semicolon: `int square(int x);`. It is a promise: "square exists, takes one int and returns an int". The full **definition** can then come later, even after main.',
      'Prototypes let you put main first, so the file reads from the top down. They are also what header files contain: `#include <stdio.h>` brings in the prototype of printf. The prototype and the definition must agree on the return type and the parameter types.',
    ],
    terms: [
      { term: 'Prototype', meaning: 'A declaration of a function\'s name, return type and parameter types, ending in ;' },
      { term: 'Declaration', meaning: 'Tells the compiler a name and its type. For a function: the header, no body.' },
      { term: 'Definition', meaning: 'The declaration plus the body: the code that runs.' },
    ],
    program: { code: `#include <stdio.h>\n\nint square(int x);              // prototype: square is defined below\nint cube(int);                  // parameter names are optional here\n\nint main(void) {\n    printf("square(4) = %d\\n", square(4));\n    printf("cube(3) = %d\\n", cube(3));\n    return 0;\n}\n\nint square(int x) {             // definition\n    return x * x;\n}\n\nint cube(int x) {\n    return x * square(x);\n}\n`, note: 'main comes first and calls square and cube before their definitions. The two prototypes at the top make that legal: when gcc reaches the calls it already knows both take an int and return an int. Step into cube: it calls square too.' },
    internals: [
      '**No code.** A prototype produces no machine code. It only gives the compiler the types it needs to check each call, pass the arguments and read the result. The definition produces the code.',
      '**Names optional.** In a prototype the parameter names only document the meaning: `int cube(int);` and `int cube(int x);` declare the same thing.',
      '**No declaration.** Calling a function with no declaration in sight is not valid C17. gcc 13 compiles it with "warning: implicit declaration of function" and guesses that it returns int; gcc 14 and later reject it with an error. Never rely on the guess.',
    ],
    experiments: [
      'Example 1: delete the line `int square(int x);`. gcc 13 now warns "implicit declaration of function \'square\'" at the call in main: it has not yet seen square when it reaches that line.',
      'Example 2: change the prototype to `int square(int x, int y);` while the definition keeps one parameter. gcc stops with "conflicting types for \'square\'": the declaration and the definition must match.',
      'Example 3: move the definition of square above main. The program compiles with or without the prototype: a definition is also a declaration.',
    ],
    debug: { brief: 'Challenge (compiler warning): this program prints `9`, but `gcc -Wall` warns about the call in main, and gcc 14 refuses to compile it. What is missing?', code: `#include <stdio.h>\n\nint main(void) {\n    printf("%d\\n", square(3));\n    return 0;\n}\n\nint square(int x) {\n    return x * x;\n}\n`, hint: 'When gcc reaches line 4, what does it know about square?', rootCause: 'square is called before any declaration of it. gcc 13 warns "implicit declaration of function \'square\' [-Wimplicit-function-declaration]" and guesses it returns int; gcc 14 and later treat this as an error. It happens to work here only because the guess is right.', fix: 'Add the prototype int square(int x); above main (or move the definition above main).' },
    quiz: [
      { q: 'Why does the program declare `int square(int x);` above main?', options: ['main calls square before its definition, and the compiler must already know its types at the call', 'It reserves memory for square\'s code', 'It makes square run before main', 'It is required for every function, even ones defined above main'], answer: 0, explain: 'The compiler reads top to bottom. The prototype gives square\'s types early; the definition can come later.' },
      { q: 'Which line is a prototype?', options: ['int square(int x);', 'int square(int x) { return x * x; }', 'square(4);', 'int s = square(4);'], answer: 0, explain: 'A prototype is the header followed by a semicolon, with no body.' },
      { q: 'Which header provides the prototype of printf?', options: ['stdio.h', 'stdlib.h', 'printf.h', 'None: printf needs no prototype'], answer: 0, explain: 'printf is declared in <stdio.h>. That is why programs that call printf include it.' },
      { q: 'The prototype says `int area(int w, int h);` but the definition is `int area(int w) { ... }`. What happens?', options: ['gcc stops with "conflicting types for \'area\'"', 'gcc uses the prototype and ignores the definition', 'It compiles; h is set to 0', 'It compiles with a warning only'], answer: 0, explain: 'A declaration and the definition of the same function must agree on return and parameter types.' },
    ],
    practical: { task: 'Run the program. What number does the cube(3) line print?', accept: ['27'], hint: 'cube(3) = 3 * square(3).', explain: 'square(3) is 9, and 3 * 9 = 27.' },
  }),
];
