import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-if split into 4 one-idea lessons: if, else, else if, the conditional expression.
export const parts: Lesson[] = [
  L({
    id: 'm3-if.1', title: 'if',
    summary: 'if (condition) { … } runs its block only when the condition is true (non-zero).',
    prerequisites: ['m3-logic.4'],
    intro: [
      'An **if statement** lets the program decide whether to run some code. `if (temp > 85) { printf("hot\\n"); }` runs the printf only when temp > 85 is true. When it is false, the program skips the block and carries on after it.',
      'The condition goes in parentheses and can be any expression. As in m3-logic, **non-zero means true** and 0 means false: `if (count)` runs its block whenever count is not 0.',
      'The statements to run go in a **block**: braces `{ }`. Always write the braces. Without them, only the ONE statement right after the `if` belongs to it, whatever the indentation suggests.',
    ],
    terms: [
      { term: 'if statement', meaning: 'Runs a block only when its condition is true (non-zero).' },
      { term: 'Condition', meaning: 'The expression in the parentheses after if.' },
      { term: 'Block', meaning: 'Statements grouped by { }. Variables declared inside exist only within it.' },
      { term: 'Branch', meaning: 'One possible path through the code.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int temp = 90;\n    int fan = 0;\n    if (temp > 85) {\n        printf("hot\\n");\n        fan = 1;\n    }\n    if (temp < 0) {\n        printf("frozen\\n");\n    }\n    printf("fan: %d\\n", fan);\n    return 0;\n}\n`, note: 'The printf lines are the output shell. Step it: the first condition is true, so both lines of its block run and fan becomes 1. The second condition is false, so "frozen" is skipped. The last printf is after both blocks, so it always runs.' },
    internals: [
      'gcc turns an if into a compare instruction followed by a conditional jump (such as jle, "jump if less or equal") that jumps over the block when the condition is false.',
      'Execution always continues with the statement after the block, whether the block ran or not.',
    ],
    experiments: [
      'Example 1: `int x = 3;` then `if (x > 0) { printf("positive\\n"); }` prints `positive`. With `x = -3` it prints nothing: the block is skipped.',
      'Example 2: `int count = 4;` then `if (count) { printf("not empty\\n"); }` prints `not empty`. 4 is non-zero, so it counts as true.',
      'Example 3: `int a = 5, b = 0;` then `if (a > 0 && b > 0) { printf("both\\n"); }` prints nothing. The condition can use any of the operators from m3-logic; here b > 0 is false, so && gives 0.',
    ],
    debug: { brief: 'The "port down" message prints even when the port is up. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    int up = 1;\n    if (up == 0)\n        printf("ALARM: ");\n        printf("port down\\n");\n    return 0;\n}\n`, hint: 'Without braces, how many statements belong to the if?', rootCause: 'Only the first printf belongs to the if. The second always runs, despite its indentation. gcc -Wall warns "this \'if\' clause does not guard..." (-Wmisleading-indentation).', fix: 'Put both printf calls inside { }: if (up == 0) { printf("ALARM: "); printf("port down\\n"); }' },
    quiz: [
      { q: 'What does this print?', code: `int x = 0;\nif (x) {\n    printf("A\\n");\n}\nprintf("B\\n");`, options: ['B', 'A, then B', 'A', 'nothing'], answer: 0, explain: 'x is 0, which is false, so the block is skipped. The printf after the block always runs.' },
      { q: 'What does this print?', code: `int x = 5;\nif (x > 10)\n    x = 0;\n    x = x + 1;\nprintf("%d\\n", x);`, options: ['6', '5', '1', '0'], answer: 0, explain: 'Without braces only x = 0; belongs to the if, and it is skipped. x = x + 1; always runs despite its indentation, so x becomes 6.' },
      { q: 'What does this print?', code: `int n = 3;\nif (n = 0) {\n    printf("zero\\n");\n}\nprintf("%d\\n", n);`, options: ['0', 'zero, then 0', 'zero, then 3', '3'], answer: 0, explain: 'n = 0 assigns 0 to n, and the condition is the stored value 0, which is false: "zero" is not printed, and n is now 0. Use == to compare (gcc -Wall warns here).' },
    ],
    practical: { task: 'In the program, change temp to 50 and run. What does the program print? (the whole line)', accept: ['fan: 0', 'fan:0'], hint: 'Is 50 > 85? Is 50 < 0?', explain: 'Both conditions are false, so both blocks are skipped and fan stays 0.' },
  }),

  L({
    id: 'm3-if.2', title: 'else',
    summary: 'else gives an if a second block that runs when the condition is false.',
    prerequisites: ['m3-if.1'],
    intro: [
      'An `if` can have an **else** block: `if (cond) { A } else { B }`. When cond is true, block A runs; when it is false, block B runs. Exactly one of the two runs, never both and never neither.',
      'An `else` always belongs to the nearest `if` above it that does not already have one. With braces on every block, this is easy to see.',
    ],
    terms: [
      { term: 'else', meaning: 'The block that runs when the if condition is false.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int link = 0;\n    if (link == 1) {\n        printf("port up\\n");\n    } else {\n        printf("port down\\n");\n    }\n    int n = 7;\n    if (n % 2 == 0) {\n        printf("%d is even\\n", n);\n    } else {\n        printf("%d is odd\\n", n);\n    }\n    return 0;\n}\n`, note: 'The printf lines are the output shell. Step it: for each if, exactly one of the two blocks runs. link == 1 is false, so the else block prints "port down". 7 % 2 is 1, not 0, so again the else block runs.' },
    internals: [
      'gcc compiles if/else as: test the condition; if false, jump to the else block; at the end of the if block, jump over the else block. Two jumps make sure exactly one block runs.',
    ],
    experiments: [
      'Example 1: `int age = 20;` then `if (age >= 18) { printf("adult\\n"); } else { printf("minor\\n"); }` prints `adult`. With `age = 12` it prints `minor`.',
      'Example 2: `int n = 10;` then `if (n % 2 == 0) { printf("even\\n"); } else { printf("odd\\n"); }` prints `even`: 10 % 2 is 0.',
      'Example 3: `int errors = 0;` then `if (!errors) { printf("ok\\n"); } else { printf("failed\\n"); }` prints `ok`. !0 is 1, so the if block runs and the else block is skipped.',
    ],
    debug: { brief: 'port is 80, so the program should print `other port`. It prints `ssh` instead. Step it and watch port.', code: `#include <stdio.h>\n\nint main(void) {\n    int port = 80;\n    if (port = 22) {\n        printf("ssh\\n");\n    } else {\n        printf("other port\\n");\n    }\n    return 0;\n}\n`, hint: 'Is the condition a comparison or an assignment?', rootCause: 'port = 22 stores 22 into port, and the condition is then 22, which is non-zero and so true: the if block runs every time. gcc -Wall warns "suggest parentheses around assignment used as truth value".', fix: 'if (port == 22)' },
    quiz: [
      { q: 'What does this print?', code: `int x = 0;\nif (x) {\n    printf("A\\n");\n} else {\n    printf("B\\n");\n}`, options: ['B', 'A', 'A, then B', 'nothing'], answer: 0, explain: '0 is false, so the else block runs.' },
      { q: 'With an if and an else, how many of the two blocks run?', options: ['Exactly one', 'Both, if the condition is true', 'None, if the condition is false', 'It depends on the indentation'], answer: 0, explain: 'True runs the if block, false runs the else block. One always runs, never both.' },
      { q: 'What does this print?', code: `int port = 22;\nif (port = 0) {\n    printf("zero\\n");\n} else {\n    printf("nonzero\\n");\n}\nprintf("%d\\n", port);`, options: ['nonzero, then 0', 'zero, then 0', 'nonzero, then 22', 'zero, then 22'], answer: 0, explain: 'port = 0 stores 0 and the condition is 0, which is false, so the else block runs. port has been overwritten with 0.' },
    ],
    practical: { task: 'In the program, change n to 12 and run. What does the second line print?', accept: ['12 is even'], hint: 'What is 12 % 2?', explain: '12 % 2 is 0, so n % 2 == 0 is true and the if block runs.' },
  }),

  L({
    id: 'm3-if.3', title: 'else if',
    summary: 'An else if chain tests conditions from the top and runs only the first block whose condition is true.',
    prerequisites: ['m3-if.2'],
    intro: [
      'To choose among more than two cases, chain them with **else if**: `if (a) { … } else if (b) { … } else { … }`. The conditions are tested from the top, one by one.',
      'Only the **first** true condition\'s block runs; the rest of the chain is skipped, even if later conditions are also true. The final `else` (optional) runs when none of them was true.',
      'So order matters. Put the most specific test first: check `temp > 85` before `temp > 70`, or a temperature of 90 stops at the first test and never reaches the second.',
    ],
    terms: [
      { term: 'else if', meaning: 'An extra condition tested only when every condition above it was false.' },
      { term: 'Chain', meaning: 'An if followed by else if parts and an optional final else; at most one block runs.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int temp = 72;\n    if (temp > 85) {\n        printf("critical\\n");\n    } else if (temp > 70) {\n        printf("warning\\n");\n    } else if (temp < 0) {\n        printf("frozen\\n");\n    } else {\n        printf("normal\\n");\n    }\n    printf("checked %d\\n", temp);\n    return 0;\n}\n`, note: 'The printf lines are the output shell. Step it: temp > 85 is tested and is false, then temp > 70 is true, so "warning" runs. The test temp < 0 is never even evaluated: the chain stops at the first true condition.' },
    internals: [
      'An else if is not new syntax: it is an else whose block is another if statement. if (a) {…} else if (b) {…} is if (a) {…} else { if (b) {…} }.',
      'Each test that is false jumps to the next test; the first true one runs its block and then jumps to the end of the whole chain.',
    ],
    experiments: [
      'Example 1: with `temp = 90` the program prints `critical`. 90 > 70 is also true, but that test is never reached.',
      'Example 2: with `temp = 50` all three tests are false, so the final else prints `normal`.',
      'Example 3: `int score = 75;` then `if (score >= 90) { printf("A\\n"); } else if (score >= 70) { printf("B\\n"); } else { printf("C\\n"); }` prints `B`: the first test fails, the second passes.',
    ],
    debug: { brief: 'temp is 90, so the program should print `critical`. It prints `warning`. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    int temp = 90;\n    if (temp > 70) {\n        printf("warning\\n");\n    } else if (temp > 85) {\n        printf("critical\\n");\n    } else {\n        printf("normal\\n");\n    }\n    return 0;\n}\n`, hint: 'Which condition is tested first, and is it already true for 90?', rootCause: 'The chain stops at the first true condition. 90 > 70 is true, so "warning" runs and temp > 85 is never tested. The critical block can never run: any temp above 85 is also above 70.', fix: 'Test the more specific condition first: if (temp > 85) … else if (temp > 70) …' },
    quiz: [
      { q: 'What does this print?', code: `int t = 90;\nif (t > 70) {\n    printf("warning\\n");\n} else if (t > 85) {\n    printf("critical\\n");\n} else {\n    printf("normal\\n");\n}`, options: ['warning', 'critical', 'warning, then critical', 'normal'], answer: 0, explain: 'Only the first true branch runs. 90 > 70 is true, so the chain stops there.' },
      { q: 'What does this print?', code: `int n = 0;\nif (n > 0) {\n    printf("positive\\n");\n} else if (n < 0) {\n    printf("negative\\n");\n} else {\n    printf("zero\\n");\n}`, options: ['zero', 'positive', 'negative', 'nothing'], answer: 0, explain: 'Both tests are false for 0, so the final else runs.' },
      { q: 'An if / else if chain has no final else, and none of its conditions is true. What runs?', options: ['None of its blocks', 'The last block', 'The first block', 'It does not compile'], answer: 0, explain: 'The final else is optional. Without it, a chain where nothing is true runs no block at all.' },
    ],
    practical: { task: 'In the program, change temp to -5 and run. What does the first line print? (one word)', accept: ['frozen'], hint: 'Test each condition from the top.', explain: '-5 > 85 and -5 > 70 are false; -5 < 0 is true, so "frozen" runs.' },
  }),

  L({
    id: 'm3-if.4', title: 'Conditional expression',
    summary: 'cond ? a : b is an expression that gives a when cond is true and b otherwise.',
    prerequisites: ['m3-if.3'],
    intro: [
      'The **conditional operator** `cond ? a : b` (also called the **ternary operator**) is an expression, not a statement: it produces a value. When cond is true it gives a, otherwise it gives b. `int max = x > y ? x : y;` stores the larger of x and y.',
      'It is the only C operator with three operands. Only the chosen operand is evaluated; the other one is skipped, like the skipped side of `&&` and `||`.',
      'Use it for small choices between two values. When each choice needs several statements, an if / else is clearer.',
    ],
    terms: [
      { term: 'Conditional operator (?:)', meaning: 'cond ? a : b gives a if cond is true (non-zero), otherwise b.' },
      { term: 'Ternary operator', meaning: 'Another name for ?:, the only C operator with three operands.' },
      { term: 'Expression vs statement', meaning: 'An expression produces a value that can be stored or printed; a statement (like if) only does something.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int a = 4, b = 9;\n    int max = a > b ? a : b;\n    int min = a < b ? a : b;\n    printf("max: %d\\n", max);\n    printf("min: %d\\n", min);\n    int items = 1;\n    printf("%d %s\\n", items, items == 1 ? "item" : "items");\n    return 0;\n}\n`, note: 'The printf lines are the output shell; %s (new here) prints a piece of text. The new idea is ?:. a > b is false, so max gets b (9); a < b is true, so min gets a (4). On the last line the conditional chooses which word to print.' },
    internals: [
      'max = a > b ? a : b; behaves like if (a > b) { max = a; } else { max = b; }. gcc may compile it with a cmov ("conditional move") instruction instead of a jump; at -O0 it usually uses jumps.',
      '?: has very low precedence (only assignment and the comma operator are lower), so a > b ? a : b needs no parentheses. Adding them, (a > b) ? a : b, is fine and often clearer.',
    ],
    experiments: [
      'Example 1: `int x = 7;` then `printf("%d\\n", x > 5 ? 100 : 200);` prints `100`. The condition is true, so the first value is chosen.',
      'Example 2: `int n = -4;` then `int size = n < 0 ? -n : n;` stores `4`. n < 0 is true, so -n (which is 4) is chosen.',
      'Example 3: `int up = 0;` then `printf("%s\\n", up ? "up" : "down");` prints `down`. 0 is false, so the second value is chosen.',
    ],
    debug: { brief: 'The program should print `max: 9`, but it prints `max: 4`. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    int a = 4, b = 9;\n    int max = a > b ? b : a;\n    printf("max: %d\\n", max);\n    return 0;\n}\n`, hint: 'When a > b is true, which value should be chosen?', rootCause: 'The two values are in the wrong order. a > b is false here, so ?: gives the value after the colon, which is a (4). This line computes the minimum.', fix: 'int max = a > b ? a : b;' },
    quiz: [
      { q: 'What does this print?', code: `int a = 4, b = 9;\nint m = a < b ? a : b;\nprintf("%d\\n", m);`, options: ['4', '9', '1', '0'], answer: 0, explain: '?: gives the value of the chosen operand, not the result of the test. a < b is true, so m gets a, which is 4.' },
      { q: 'What does this print?', code: `int x = 0;\nprintf("%d\\n", x ? 10 : 20);`, options: ['20', '10', '0', '1'], answer: 0, explain: 'x is 0, which is false, so the value after the colon is chosen.' },
      { q: 'What does this print?', code: `int n = 0;\nint r = 1 ? 5 : ++n;\nprintf("%d %d\\n", r, n);`, options: ['5 0', '5 1', '1 0', '6 1'], answer: 0, explain: 'Only the chosen operand is evaluated. The condition is 1 (true), so r gets 5 and ++n never runs.' },
      { q: 'Which statement about ?: is true?', options: ['It is an expression, so its result can be stored or printed', 'It is a statement that cannot appear inside printf', 'It always evaluates both values', 'It only works with int'], answer: 0, explain: 'cond ? a : b produces a value, so it can be used anywhere a value can, including inside printf. Only one of a and b is evaluated.' },
    ],
    practical: { task: 'In the program, change items to 3 and run. What does the last line print?', accept: ['3 items'], hint: 'Is items == 1 now?', explain: 'items == 1 is false, so the conditional chooses "items".' },
  }),
];
