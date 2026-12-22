import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-while split into two one-idea lessons: the while loop, the do-while loop.
export const parts: Lesson[] = [
  L({
    id: 'm3-while.1', title: 'while',
    summary: 'A while loop checks its condition, runs the body if it is true, and repeats. It stops the first time the check finds the condition false.',
    prerequisites: ['m3-for'],
    intro: [
      'A **while loop** is an if that goes back to the top. `while (condition) { body }` checks the condition FIRST. True: the body runs, then the condition is checked again. False: the loop ends and execution continues after the closing brace.',
      'The check comes before the body, so **a while loop whose condition is false at the start runs its body zero times**. That makes it a **pre-test loop**. The for loop is one too.',
      'Use while when you do not know in advance how many iterations you need: "keep dividing by 10 until nothing is left". Something in the body must eventually make the condition false. If nothing does, you have an **infinite loop**.',
    ],
    terms: [
      { term: 'while loop', meaning: 'while (condition) { body }: repeats the body as long as the condition is true.' },
      { term: 'Pre-test loop', meaning: 'Checks its condition before each iteration, so it can run zero times (while, for).' },
      { term: 'Infinite loop', meaning: 'A loop whose condition never becomes false.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int n = 40960;\n    int digits = 0;\n    while (n > 0) {\n        n = n / 10;         // drop the last digit\n        digits++;\n        printf("n=%d digits=%d\\n", n, digits);\n    }\n    printf("digits = %d\\n", digits);\n    return 0;\n}\n`, note: 'The loop counts the digits of 40960. Watch n lose one digit per iteration: 4096, 409, 40, 4, 0. When n reaches 0 the check n > 0 is false, so the loop ends after 5 iterations.' },
    internals: [
      '**Test and jump back.** A while loop compiles to a condition test and a conditional jump back to the body. **Loops are just jumps.**',
      '**Layout.** Without optimization, gcc places the test after the body and adds one jump to it at the start. Each iteration then costs one test and one jump.',
      '**for is a while.** `for (init; cond; update) body` behaves like `init; while (cond) { body update }`. The one difference appears with continue, met in m3-break.',
      '**Safety limit.** The simulator stops a program after 3000 steps to protect against infinite loops. A real sandbox uses a CPU-time limit for the same reason.',
    ],
    experiments: [
      'Example 1: set `n = 0`. The body never runs: 0 > 0 is false at the first check, so the program prints only `digits = 0`. A pre-test loop can run zero times.',
      'Example 2: `int i = 0; while (i < 3) { printf("%d ", i); i++; }` prints `0 1 2 `. It does the same as `for (int i = 0; i < 3; i++)`, with init and update written outside the header.',
      'Example 3: `int n = 100, steps = 0; while (n > 1) { n = n / 2; steps++; }` leaves steps at 6: n goes 100, 50, 25, 12, 6, 3, 1. The count of iterations is written nowhere. The condition decided it.',
    ],
    debug: { brief: 'This countdown never ends. Step it and watch n.', code: `#include <stdio.h>\n\nint main(void) {\n    int n = 5;\n    while (n > 0) {\n        printf("%d\\n", n);\n    }\n    printf("liftoff\\n");\n    return 0;\n}\n`, hint: 'What changes n inside the body?', rootCause: 'Nothing in the body changes n, so n > 0 stays true forever. The simulator stops at its step limit.', fix: 'Add n--; inside the loop, after the printf.' },
    quiz: [
      { q: 'How many times does x++ run?', code: `int x = 10;\nwhile (x < 5)\n    x++;`, options: ['0', '1', '5', 'It never stops'], answer: 0, explain: '10 < 5 is false at the first check, so the body never runs.' },
      { q: 'What does this print?', code: `int n = 405;\nint d = 0;\nwhile (n > 0) {\n    n = n / 10;\n    d++;\n}\nprintf("%d %d\\n", n, d);`, options: ['0 3', '40 2', '0 4', '4 3'], answer: 0, explain: 'n goes 405 → 40 → 4 → 0, so the body runs 3 times. The loop only stops once n > 0 is false, so n is 0 at the end, not its last non-zero value.' },
      { q: 'What happens when this runs?', code: `int n = 3;\nwhile (n > 0);\n{\n    n--;\n}`, options: ['It never ends: the ; is the whole loop body, so n never changes', 'n-- runs 3 times and the loop ends', 'n-- runs once', 'It does not compile'], answer: 0, explain: 'The semicolon right after while (...) is an empty statement, and that is the body. The block below is not part of the loop, so n stays 3 and the condition stays true forever.' },
      { q: 'What is n after this loop?', code: `int n = 10;\nwhile (n > 0)\n    n -= 3;`, options: ['-2', '1', '0', '-3'], answer: 0, explain: 'n goes 10, 7, 4, 1, -2. At n = 1 the condition is still true, so 3 more is subtracted; -2 > 0 is false and the loop ends.' },
    ],
    practical: { task: 'Change n to 123456 and run. What does the last line print?', accept: ['digits = 6', 'digits=6'], hint: 'One iteration per digit.', explain: 'Six divisions by 10 bring 123456 down to 0, so digits is 6.' },
  }),

  L({
    id: 'm3-while.2', title: 'do while',
    summary: 'A do-while loop runs its body first and checks the condition after. The body always runs at least once.',
    prerequisites: ['m3-while.1'],
    intro: [
      'A **do-while loop** acts first and asks later. `do { body } while (condition);` runs the body FIRST, then checks. True: go round again. False: the loop ends. The semicolon after the closing parenthesis is required.',
      'The check comes after the body, so **the body always runs at least once**, even when the condition is false from the start. This is a **post-test loop**.',
      'Use do-while when the body must happen before there is anything to test: "count at least one digit, even for the number 0", or "show a menu, then ask whether to show it again".',
    ],
    terms: [
      { term: 'do-while loop', meaning: 'do { body } while (condition); runs the body, then repeats while the condition is true.' },
      { term: 'Post-test loop', meaning: 'Checks its condition after each iteration, so its body runs at least once.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int tries = 5;\n    do {\n        printf("attempt %d\\n", tries);\n        tries++;\n    } while (tries < 3);    // false, but only checked after the body\n\n    int n = 0;\n    int digits = 0;\n    do {\n        n = n / 10;\n        digits++;\n    } while (n > 0);\n    printf("digits of 0 = %d\\n", digits);\n    return 0;\n}\n`, note: 'In the first loop, 5 < 3 is false, yet attempt 5 is printed: the condition is checked only after the body. The second loop counts the digits of 0 and gets 1, the right answer; the while version from the previous part gave 0.' },
    internals: [
      '**Body.** The compiled code starts with the body. There is no test before the first iteration, which is exactly what makes it run at least once.',
      '**Test.** After the body comes the condition test. Like while, nothing is special about the loop variable: the condition can test anything the body changes.',
      '**Jump back.** A conditional jump returns to the start of the body while the condition is true.',
    ],
    experiments: [
      'Example 1: set `tries = 1`. The program prints `attempt 1` and `attempt 2`. After the second iteration tries is 3, and 3 < 3 is false.',
      'Example 2: `int x = 10; do { x++; } while (x < 5);` leaves x at 11. The body ran once before the false condition was seen. Written with while, the same loop would leave x at 10.',
      'Example 3: delete the `;` after `while (tries < 3)`. The program no longer compiles. gcc reports "expected \';\'": a do-while statement must end with a semicolon.',
    ],
    debug: { brief: 'With items = 0 the program should print nothing, but it prints `item 0`. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    int items = 0;\n    int i = 0;\n    do {\n        printf("item %d\\n", i);\n        i++;\n    } while (i < items);\n    return 0;\n}\n`, hint: 'When is i < items checked for the first time?', rootCause: 'A do-while runs its body before the first check, so item 0 is printed even though there are no items. Only then is 1 < 0 found false.', fix: 'Use a pre-test loop: while (i < items) { printf("item %d\\n", i); i++; }' },
    quiz: [
      { q: 'Which loop always runs its body at least once?', options: ['do-while', 'while', 'for', 'None of them'], answer: 0, explain: 'do-while checks the condition only after the body.' },
      { q: 'What is x after this runs?', code: `int x = 10;\ndo {\n    x++;\n} while (x < 5);`, options: ['11', '10', '5', 'It never stops'], answer: 0, explain: 'The body runs once (x becomes 11), then 11 < 5 is false and the loop ends.' },
      { q: 'What does this print?', code: `int i = 3;\ndo {\n    printf("%d ", i);\n    i--;\n} while (i > 0);`, options: ['3 2 1 ', '3 2 1 0 ', '2 1 0 ', '3 '], answer: 0, explain: 'The body prints 3, 2 and 1. After printing 1, i becomes 0 and 0 > 0 is false.' },
      { q: 'What happens to `do { n++; } while (n < 3)` written without the final `;`?', options: ['It does not compile: a do-while must end with a semicolon', 'It runs normally', 'The loop runs forever', 'The body never runs'], answer: 0, explain: 'The semicolon is part of the do-while statement. gcc reports "expected \';\'".' },
    ],
    practical: { task: 'Run the program. How many times is "attempt" printed?', accept: ['1', 'once', 'one'], hint: 'do-while runs the body once before checking.', explain: 'The body runs once; then 6 < 3 is false and the loop ends.' },
  }),
];
