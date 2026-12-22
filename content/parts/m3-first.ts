import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-first split into 4 one-idea lessons. Each program is the same small frame (#include, main, return);
// each part explains one piece of it, and the rest is named and left for its own part.
export const parts: Lesson[] = [
  L({
    id: 'm3-first.1', title: 'Print one line',
    summary: 'printf prints the text between its double quotes, exactly as written. \\n ends the line.',
    prerequisites: ['m1-text'],
    intro: [
      'A C program starts as a text file, such as `hello.c`. That text is the source code. A compiler (gcc) translates it into machine instructions the CPU can run.',
      'The line that does the work is `printf("Hello, world!\\n");`. printf is a C library function that prints text. The text between the double quotes is a string. **printf prints exactly the characters you wrote: no extra space, no extra newline.**',
      '`\\n` looks like two characters but is one: the **newline**. It moves the output to the start of the next line. Leave it out and the next output carries on in the same line. The `;` ends the statement, one instruction of the program.',
      'The other lines (`#include`, `int main(void)`, the braces and `return 0;`) are the frame every program in this course uses. The next three lessons explain them one at a time. For now, copy them as they are.',
    ],
    terms: [
      { term: 'Source code', meaning: 'The text of a program, written by and for humans.' },
      { term: 'Compiler', meaning: 'A program (gcc, clang) that translates source code into machine code.' },
      { term: 'printf', meaning: 'A C library function that prints text exactly as written.' },
      { term: 'String', meaning: 'Text in double quotes, such as "Hello".' },
      { term: '\\n (newline)', meaning: 'One character that ends the current line of output.' },
      { term: 'Statement', meaning: 'One instruction in C, usually ending with a semicolon ;' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    printf("Hello, world!\\n");   // the one line that prints\n    return 0;\n}\n`, note: 'The only line to read closely is the printf line; the rest is the frame explained in the next lessons. Step it: when printf runs, Hello, world! appears in the output, and the \\n moves the cursor to the next line.' },
    internals: [
      '**Build.** `gcc -Wall -o hello hello.c` creates a program file named hello. In that one command gcc preprocesses, compiles, assembles and links (Module 4 shows each step).',
      '**Encode.** The `\\n` you type is two characters in the source. The compiler stores it as one byte: the newline character, code 10. printf never sees a backslash.',
      '**Run.** `./hello` starts the program. printf does not draw on the screen. It copies the text into a buffer inside the C library.',
      '**Write.** The library hands the buffered bytes to the kernel with the write() system call, and the kernel delivers them to the terminal (Module 6 traces this).',
    ],
    experiments: [
      'Example 1: `printf("Hi\\n");` prints `Hi` and moves to the next line. The next output starts on a fresh line.',
      'Example 2: `printf("Hi");` then `printf("there\\n");` prints `Hithere` on one line. printf adds no space and no newline of its own.',
      'Example 3: `printf("one\\ntwo\\n");` prints `one` and `two` on two lines. Each \\n ends one line, so one call can print several.',
      'Delete the ; after the printf call and compile with gcc. It stops with "expected \';\' before \'return\'" and points at the next line: that is where it noticed the statement had not ended.',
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
    summary: 'Your code starts at main. Its statements run one at a time, from top to bottom.',
    prerequisites: ['m3-first.1'],
    intro: [
      'main is the front door of your program. In a hosted C program (an ordinary program started by the operating system), the C runtime\'s start-up code runs first, prepares the process, then calls main. **Where main sits in the file does not matter: it is found by its name.**',
      'main is a function: a named block of code. `int main(void)` reads "a function named main that takes no inputs (void) and gives back an int". The statements between `{` and `}` are its body.',
      'The body runs **top to bottom, one statement at a time**. A comment (`//` to the end of the line, or `/* … */`) is a note for humans. The compiler ignores it.',
    ],
    terms: [
      { term: 'Function', meaning: 'A named block of statements. It may take inputs and give back a value.' },
      { term: 'main', meaning: 'The function where your code starts.' },
      { term: 'Body', meaning: 'The statements between a function\'s braces { }.' },
      { term: 'void', meaning: 'In int main(void): main takes no inputs.' },
      { term: 'Comment', meaning: '// to end of line, or /* … */. The compiler ignores it.' },
    ],
    program: { code: `#include <stdio.h>\n\n// A comment: the compiler ignores this line.\nint main(void)          // your code starts here\n{\n    printf("first\\n");\n    printf("second\\n");\n    printf("third\\n");\n    return 0;\n}\n`, note: 'The printf lines are the output shell from m3-first.1. The new idea is the order: press Next and watch the highlighted line move down main\'s body one statement at a time. The call stack shows main, called by the C runtime.' },
    internals: [
      '**Strip.** Comments are removed before compiling. They never reach the machine code and cost nothing at run time.',
      '**Start.** main is the first function of YOUR code, not the first code that runs. On Linux with glibc, the program file\'s entry point is _start. _start calls __libc_start_main, which calls main.',
      '**Return.** When main returns, the runtime calls exit() with main\'s return value.',
      '**Freestanding (optional).** The C standard also allows "freestanding" programs, such as an operating system kernel or firmware for a small device. There, start-up is defined by the system and need not call main. Every program in this course is hosted.',
    ],
    experiments: [
      'Example 1: swap the "first" and "second" printf lines and run. The output becomes second, first, third. Statements run in the order they are written.',
      'Example 2: put `//` in front of the "second" printf line. That line is now a comment, so the program prints only first and third.',
      'Example 3: start the file with a long comment, then main. It prints exactly the same. main is found by its name, not by its position.',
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
      '`#include <stdio.h>` is a directive for the preprocessor: a line starting with `#`, handled before compiling. It pastes the whole header file stdio.h into your source at that point. **A directive takes no semicolon.**',
      'A header is a menu, not the kitchen. Each declaration in it tells the compiler that a function such as printf exists, what inputs it takes and what it gives back. With that, gcc can check every call. stdio.h ("standard input/output") declares printf and the other input and output functions.',
      'The header does not contain printf\'s machine code. That code lives in the C library, which is joined to your program when it is built.',
    ],
    terms: [
      { term: 'Preprocessor', meaning: 'The step that handles # lines, such as #include, before compiling.' },
      { term: '#include', meaning: 'A directive that pastes a header file into your source.' },
      { term: 'Header file (.h)', meaning: 'A file of declarations. stdio.h declares printf.' },
      { term: 'Declaration', meaning: 'Tells the compiler a name exists and what type it has, without its code.' },
      { term: 'C library', meaning: 'The compiled code of printf and the other standard functions (glibc on Linux).' },
    ],
    program: { code: `#include <stdio.h>      // declares printf\n\nint main(void) {\n    printf("stdio.h declares printf\\n");\n    printf("the C library holds its code\\n");\n    return 0;\n}\n`, note: 'The printf lines are the usual output shell. The new idea is line 1: because stdio.h is included, gcc knows printf before it meets the first call, and the program compiles with no warnings.' },
    internals: [
      '**Search.** Angle brackets `<stdio.h>` search the system include directories; on Linux the file is /usr/include/stdio.h. Quotes, as in `#include "mylib.h"`, search the directory of the current file first. Use that form for your own headers.',
      '**Paste.** The preprocessor replaces the #include line with the file\'s text. `gcc -E hello.c` stops here and shows the result: hundreds of lines from stdio.h (and the headers it includes) come before your own code.',
      '**Check.** The compiler now knows printf\'s declaration and checks each call against it.',
      '**Link.** The linker joins your compiled code to the C library (libc.so.6 on Linux), which holds printf\'s machine code. gcc links it automatically.',
    ],
    experiments: [
      'Example 1: with `#include <stdio.h>` at the top, `printf("ok\\n");` compiles cleanly and prints `ok`.',
      'Example 2: delete the #include line. gcc 13 warns "implicit declaration of function \'printf\'"; gcc 14 and later stop with an error. Either way the program is wrong: the compiler had to guess what printf is.',
      'Example 3: write `#include <stdio.h>;` with a semicolon. gcc warns "extra tokens at end of #include directive". A directive ends at the end of the line, not with ;.',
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
      '`return 0;` ends main. The number after return becomes the program\'s exit status: a one-number report card handed to whoever started the program, usually the shell.',
      '**0 = success, any other value = something went wrong.** That is a convention, and shells and scripts rely on it. In a Linux shell, `echo $?` shows the exit status of the command that just finished.',
      'return ends main at once. Any statement written after it in main never runs. If main reaches its closing brace without a return, C (since C99) treats it as `return 0;`. Writing it out makes the intent clear.',
    ],
    terms: [
      { term: 'return', meaning: 'Ends the current function at once and gives back a value.' },
      { term: 'Exit status', meaning: 'The number main returns; the shell shows it with echo $?. 0 means success.' },
      { term: 'Shell', meaning: 'The program that reads your commands in a terminal, such as bash.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    printf("checking...\\n");\n    printf("all good\\n");\n    return 0;           // exit status 0 = success\n}\n`, note: 'The printf lines are the output shell. The new idea is the last statement: step to return 0; and read the final step\'s explanation, which shows the exit status the program reports.' },
    internals: [
      '**Exit.** When main returns, the C runtime calls exit() with main\'s value.',
      '**Flush.** exit flushes printf\'s buffered output, then asks the kernel to end the process.',
      '**Collect.** The parent (the shell) collects the status. On Linux only the low 8 bits reach it, so the status is 0 to 255: `return 256;` shows as 0 in echo $?.',
      '**Use (optional).** <stdlib.h> defines EXIT_SUCCESS and EXIT_FAILURE (0 and 1 with glibc). Shells act on the status: `./hello && echo ok` runs echo only if hello returned 0.',
    ],
    experiments: [
      'Example 1: with `return 0;`, run `./hello` and then `echo $?`. It prints `0`: success.',
      'Example 2: change it to `return 3;`. The output text is the same, but `echo $?` now prints `3`, which the shell reads as a failure.',
      'Example 3: put `printf("late\\n");` after `return 0;`. It never prints: main has already ended before execution would reach it.',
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
