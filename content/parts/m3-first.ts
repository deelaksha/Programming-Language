import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-first split into 4 one-idea lessons. Each program is the same small frame (#include, main, return);
// each part explains one piece of it, and the rest is named and left for its own part.
export const parts: Lesson[] = [
  L({
    id: 'm3-first.1', title: 'Print one line',
    summary: 'printf prints the text between its double quotes, and \\n ends the line.',
    prerequisites: ['m1-text'],
    intro: [
      'A C program is a text file, such as `hello.c`, that a **compiler** (gcc) translates into machine instructions the CPU can run. The text you write is the **source code**.',
      'The line that does the work here is `printf("Hello, world!\\n");`. `printf` is a function from the C library that prints text. The text goes between double quotes; together with the quotes it is called a **string**. printf prints the characters exactly as written.',
      '`\\n` inside the string is one character: the **newline**. It moves the output to the start of the next line. Without it, the next output continues on the same line. The `;` at the end finishes the **statement**, one instruction of the program.',
      'The other lines (`#include`, `int main(void)`, the braces and `return 0;`) are the frame every program in this course uses. The next three lessons explain them one at a time; for now, copy them as they are.',
    ],
    terms: [
      { term: 'Source code', meaning: 'The human-readable text of a program.' },
      { term: 'Compiler', meaning: 'A program (gcc, clang) that translates source code into machine code.' },
      { term: 'printf', meaning: 'A C library function that prints text.' },
      { term: 'String', meaning: 'Text in double quotes, such as "Hello".' },
      { term: '\\n (newline)', meaning: 'A character that ends the current line of output.' },
      { term: 'Statement', meaning: 'One instruction in C, usually ending with a semicolon ;' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    printf("Hello, world!\\n");   // the one line that prints\n    return 0;\n}\n`, note: 'The only line to read closely is the printf line; the rest is the frame explained in the next lessons. Step it: when printf runs, Hello, world! appears in the output, and the \\n moves the cursor to the next line.' },
    internals: [
      'Real build: `gcc -Wall -o hello hello.c` creates a program file named hello, and `./hello` runs it. gcc preprocesses, compiles, assembles and links the file in one command (Module 4 shows each step).',
      'The `\\n` you type is two characters in the source, but the compiler stores it as one byte, the newline character (code 10). printf never sees a backslash.',
      'printf does not draw on the screen itself. It copies the text into a buffer inside the C library, which hands the bytes to the kernel with the write() system call (Module 6 traces this).',
    ],
    experiments: [
      'Example 1: `printf("Hi\\n");` prints `Hi` and moves to the next line, so the next output starts on a fresh line.',
      'Example 2: `printf("Hi");` followed by `printf("there\\n");` prints `Hithere` on one line. printf adds no space and no newline of its own.',
      'Example 3: `printf("one\\ntwo\\n");` prints `one` and `two` on two lines. One printf call can print several lines: each \\n ends one.',
      'Delete the ; after the printf call and compile with gcc. It stops with "expected \';\' before \'return\'" and points at the next line, where it noticed the statement had not ended.',
    ],
    debug: { brief: 'The program should print `Hello` and `world` on two lines, but it prints `Helloworld` on one.', code: `#include <stdio.h>\n\nint main(void) {\n    printf("Hello");\n    printf("world\\n");\n    return 0;\n}\n`, hint: 'Which character ends a line of output?', rootCause: 'The first printf has no \\n, so the output stays on the same line and the second printf continues right after Hello. printf never adds a newline by itself.', fix: 'printf("Hello\\n");' },
    quiz: [
      { q: 'What does this print?', code: `printf("Hi");\nprintf("there\\n");`, options: ['`Hithere` on one line', '`Hi` and `there` on separate lines', '`Hi there` on one line', '`"Hi""there"`'], answer: 0, explain: 'printf prints exactly the characters inside the quotes. It adds no space and no newline, so the two calls run together.' },
      { q: 'How many lines does this print?', code: `printf("a\\nb\\nc\\n");`, options: ['3', '1', '6', '0'], answer: 0, explain: 'Each \\n ends one line: a, b and c each get their own line.' },
      { q: 'What ends a statement in C?', options: ['A semicolon ;', 'The end of the line', 'A full stop .', 'A closing quote "'], answer: 0, explain: 'C ignores line breaks between statements; the semicolon is what ends one. Forgetting it is a compile error.' },
    ],
    practical: { task: 'Change the program so it prints I am learning C instead, and run it. What does it print?', accept: ['i am learning c'], hint: 'Edit only the text between the double quotes; keep the \\n.', explain: 'printf prints the characters between the quotes exactly: I am learning C.' },
  }),

  L({
    id: 'm3-first.2', title: 'Start at main',
    summary: 'In a hosted C program, your code starts at main and its statements run from top to bottom.',
    prerequisites: ['m3-first.1'],
    intro: [
      'In a hosted C program (an ordinary program started by the operating system), your code starts at `main`. The C runtime\'s start-up code runs first, prepares the process, and then calls main. Where main appears in the file does not matter.',
      'main is a **function**: a named block of code. `int main(void)` reads "a function named main that takes no inputs (`void`) and gives back an int". The statements between the braces `{` and `}` are its **body**.',
      'The statements in the body run one after another, from top to bottom. A **comment** (`//` to the end of the line, or `/* … */`) is a note for humans; the compiler ignores it.',
    ],
    terms: [
      { term: 'Function', meaning: 'A named block of statements, which may take inputs and give back a value.' },
      { term: 'main', meaning: 'The function where your code starts.' },
      { term: 'Body', meaning: 'The statements between a function\'s braces { }.' },
      { term: 'void', meaning: 'In int main(void): main takes no inputs.' },
      { term: 'Comment', meaning: '// to end of line, or /* … */. Ignored by the compiler; written for humans.' },
    ],
    program: { code: `#include <stdio.h>\n\n// A comment: the compiler ignores this line.\nint main(void)          // your code starts here\n{\n    printf("first\\n");\n    printf("second\\n");\n    printf("third\\n");\n    return 0;\n}\n`, note: 'The printf lines are the output shell from m3-first.1. The new idea is the order: press Next and watch the highlighted line move down main\'s body one statement at a time. The call stack shows main, called by the C runtime.' },
    internals: [
      'main is the first function of YOUR code, not the first code that runs. On Linux with glibc, the program file\'s entry point is _start, which calls __libc_start_main, which calls main. When main returns, the runtime calls exit() with main\'s return value.',
      'Details (optional): the C standard also allows "freestanding" programs, such as an operating system kernel or firmware for a small device, where start-up is defined by the system and need not call main. Every program in this course is hosted.',
      'Comments are removed before compiling, so they never reach the machine code and cost nothing at run time.',
    ],
    experiments: [
      'Example 1: swap the "first" and "second" printf lines and run. The output becomes second, first, third: statements run in the order they are written.',
      'Example 2: put `//` in front of the "second" printf line. That line is now a comment, so the program prints only first and third.',
      'Example 3: a program whose file starts with a long comment and then main prints exactly the same. main is found by its name, not by its position.',
    ],
    debug: { brief: 'The program should print `step 1`, `step 2`, `step 3` in that order, but step 2 comes out first.', code: `#include <stdio.h>\n\nint main(void) {\n    printf("step 2\\n");\n    printf("step 1\\n");\n    printf("step 3\\n");\n    return 0;\n}\n`, hint: 'In what order do statements in main run?', rootCause: 'Statements in a function body run from top to bottom. The step 2 line is written above the step 1 line, so it runs first.', fix: 'Swap lines 4 and 5 so printf("step 1\\n"); comes first.' },
    quiz: [
      { q: 'In a hosted C program, where does your code start?', options: ['main', 'The first function in the file', 'printf', 'The first line of the file'], answer: 0, explain: 'The C runtime calls main, wherever it appears in the file. (The runtime\'s own start-up code runs just before it.)' },
      { q: 'What does this main print?', code: `int main(void) {\n    printf("B\\n");\n    // printf("A\\n");\n    printf("C\\n");\n    return 0;\n}`, options: ['B then C', 'A then B then C', 'B then A then C', 'Nothing: comments stop the program'], answer: 0, explain: 'The A line is a comment, so the compiler ignores it. The other two run top to bottom.' },
      { q: 'What does `void` mean in `int main(void)`?', options: ['main takes no inputs', 'main returns nothing', 'main is empty', 'main is never called'], answer: 0, explain: 'The parentheses list a function\'s inputs; void says there are none. The int before main is what it gives back.' },
      { q: 'Which code runs just before main in a program built with gcc and glibc?', options: ['The C runtime start-up code (_start, then __libc_start_main)', 'Nothing: main is the very first code', 'printf', 'The #include line'], answer: 0, explain: 'The runtime prepares the process and then calls main. That is why we say your code starts at main.' },
    ],
    practical: { task: 'Run the program. What does it print on its second line?', accept: ['second'], hint: 'The statements run top to bottom.', explain: 'The second printf in main\'s body prints second.' },
  }),

  L({
    id: 'm3-first.3', title: 'Include stdio.h',
    summary: '#include <stdio.h> pastes in the declaration of printf, so the compiler knows how to call it.',
    prerequisites: ['m3-first.2'],
    intro: [
      '`#include <stdio.h>` is a **preprocessor directive**: a line starting with `#` that is handled before compiling. It pastes the whole **header file** stdio.h into your source at that point. It takes no semicolon.',
      'A header holds **declarations**: it tells the compiler that a function such as printf exists, what inputs it takes and what it gives back. With that, gcc can check each call. stdio.h ("standard input/output") declares printf and the other input and output functions.',
      'The header does not contain printf\'s machine code. That code lives in the C library, which is joined to your program when it is built.',
    ],
    terms: [
      { term: 'Preprocessor', meaning: 'The step that handles # lines, such as #include, before compiling.' },
      { term: '#include', meaning: 'A directive that pastes a header file into your source.' },
      { term: 'Header file (.h)', meaning: 'A file of declarations, such as stdio.h, which declares printf.' },
      { term: 'Declaration', meaning: 'Tells the compiler a name exists and what type it has, without its code.' },
      { term: 'C library', meaning: 'The compiled code of printf and the other standard functions (glibc on Linux).' },
    ],
    program: { code: `#include <stdio.h>      // declares printf\n\nint main(void) {\n    printf("stdio.h declares printf\\n");\n    printf("the C library holds its code\\n");\n    return 0;\n}\n`, note: 'The printf lines are the usual output shell. The new idea is line 1: because stdio.h is included, gcc knows printf before it meets the first call, and the program compiles with no warnings.' },
    internals: [
      'On Linux the file is /usr/include/stdio.h. `gcc -E hello.c` stops after preprocessing and shows the result: hundreds of lines from stdio.h (and the headers it includes) come before your own code.',
      'Angle brackets `<stdio.h>` search the system include directories. Quotes, as in `#include "mylib.h"`, search the directory of the current file first; that form is for your own headers.',
      'When building, the linker joins your compiled code to the C library (libc.so.6 on Linux), which holds printf\'s machine code. gcc links it automatically.',
    ],
    experiments: [
      'Example 1: with `#include <stdio.h>` at the top, `printf("ok\\n");` compiles cleanly and prints `ok`.',
      'Example 2: delete the #include line. gcc 13 warns "implicit declaration of function \'printf\'"; gcc 14 and later stop with an error. Either way the program is wrong: the compiler had to guess what printf is.',
      'Example 3: `#include <stdio.h>;` with a semicolon makes gcc warn "extra tokens at end of #include directive". Directives end at the end of the line, not with ;.',
    ],
    debug: { brief: 'This program prints Hi in the simulator, but the simulator warns, and gcc 14 refuses to compile it. What is missing?', code: `int main(void) {\n    printf("Hi\\n");\n    return 0;\n}\n`, hint: 'How does the compiler learn what printf is?', rootCause: 'There is no #include <stdio.h>, so printf is never declared. gcc 13 warns "implicit declaration of function \'printf\'"; gcc 14 rejects the implicit declaration as an error.', fix: 'Add #include <stdio.h> as the first line.' },
    quiz: [
      { q: 'What does `#include <stdio.h>` give your program?', options: ['The declaration of printf, so the compiler knows its name and inputs', 'The machine code of printf, pasted into your file', 'Code that runs before main to open the screen', 'Nothing: printf works the same without it'], answer: 0, explain: 'A header holds declarations. printf\'s code lives in the C library and is joined to your program by the linker.' },
      { q: 'When is the #include line handled?', options: ['Before compiling, by the preprocessor', 'When the program runs, before main', 'When printf is called', 'After linking'], answer: 0, explain: 'Lines starting with # are preprocessor directives; they are handled before the compiler proper sees the code.' },
      { q: 'Which line is written correctly?', options: ['#include <stdio.h>', '#include <stdio.h>;', 'include <stdio.h>', '#include stdio'], answer: 0, explain: 'A directive starts with #, takes the header name in < > (or " ") and has no semicolon.' },
    ],
    practical: { task: 'Which header file must be included to use printf?', accept: ['stdio.h', '<stdio.h>', '#include <stdio.h>'], hint: 'Look at the first line of the program.', explain: 'stdio.h declares printf.' },
  }),

  L({
    id: 'm3-first.4', title: 'Return success',
    summary: 'return 0; ends main and reports success to whoever started the program.',
    prerequisites: ['m3-first.3'],
    intro: [
      '`return 0;` ends main. The number after return becomes the program\'s **exit status**, which is reported to whoever started the program, usually the shell.',
      'By convention 0 means success, and any other value means something went wrong. In a Linux shell, `echo $?` shows the exit status of the command that just finished.',
      'return ends main at once: any statement written after it in main never runs. If main reaches its closing brace without a return, C (since C99) treats it as `return 0;`. Writing it out makes the intent clear.',
    ],
    terms: [
      { term: 'return', meaning: 'Ends the current function and gives back a value.' },
      { term: 'Exit status', meaning: 'The number main returns; the shell shows it with echo $?. 0 means success.' },
      { term: 'Shell', meaning: 'The program that reads your commands in a terminal, such as bash.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    printf("checking...\\n");\n    printf("all good\\n");\n    return 0;           // exit status 0 = success\n}\n`, note: 'The printf lines are the output shell. The new idea is the last statement: step to return 0; and read the final step\'s explanation, which shows the exit status the program reports.' },
    internals: [
      'When main returns, the C runtime calls exit() with main\'s value. exit flushes printf\'s buffered output and asks the kernel to end the process; the parent (the shell) collects the status.',
      'On Linux only the low 8 bits of the status reach the parent, so it is 0 to 255: `return 256;` shows as 0 in echo $?.',
      'Details (optional): <stdlib.h> defines EXIT_SUCCESS and EXIT_FAILURE (0 and 1 with glibc). Shells use the status, for example `./hello && echo ok` runs echo only if hello returned 0.',
    ],
    experiments: [
      'Example 1: with `return 0;`, running `./hello` and then `echo $?` prints `0`: success.',
      'Example 2: change it to `return 3;`. The output text is the same, but `echo $?` now prints `3`, which the shell reads as a failure.',
      'Example 3: put `printf("late\\n");` after `return 0;`. It never prints: main has already ended when execution would reach it.',
    ],
    debug: { brief: 'The program should print `saving` and then `done`, but only `saving` appears.', code: `#include <stdio.h>\n\nint main(void) {\n    printf("saving\\n");\n    return 0;\n    printf("done\\n");\n}\n`, hint: 'What does return do to the rest of main?', rootCause: 'return 0; on line 5 ends main, so the printf on line 6 is never reached. gcc compiles this without a warning, even with -Wall -Wextra.', fix: 'Move return 0; below printf("done\\n");, as the last statement of main.' },
    quiz: [
      { q: 'What does this print, and what does `echo $?` show afterwards?', code: `int main(void) {\n    printf("Hi");\n    printf("there\\n");\n    return 3;\n}`, options: ['`Hithere` on one line, then `3`', '`Hi` and `there` on separate lines, then `3`', '`Hithere` on one line, then `0`', '`Hi there` on one line, then `3`'], answer: 0, explain: 'The two printf calls run together on one line. The value main returns becomes the exit status, so it is 3.' },
      { q: 'What does exit status 0 mean by convention?', options: ['Success', 'Failure', 'The program printed nothing', 'The program is still running'], answer: 0, explain: '0 means success; any other value means some kind of failure.' },
      { q: 'What does this print?', code: `int main(void) {\n    printf("a\\n");\n    return 0;\n    printf("b\\n");\n}`, options: ['a', 'a then b', 'b', 'Nothing: it does not compile'], answer: 0, explain: 'return ends main, so the second printf is never reached. It compiles without a warning.' },
      { q: 'In C17, main reaches its closing brace with no return statement. What is the exit status?', options: ['0', 'Indeterminate', '1', 'It does not compile'], answer: 0, explain: 'For main only, reaching the closing } is the same as return 0; (since C99).' },
    ],
    practical: { task: 'Change return 0; to return 7; then run the program and type echo $? in the shell. What does it print?', accept: ['7'], hint: 'echo $? shows the exit status of the last command.', explain: 'main returned 7, so the exit status is 7.' },
  }),
];
