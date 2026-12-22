import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-break split into two one-idea lessons: break (leave a loop early), continue (skip to the next iteration).
export const parts: Lesson[] = [
  L({
    id: 'm3-break.1', title: 'break',
    summary: 'break leaves the loop at once. The rest of the body, the update and the condition are all skipped.',
    prerequisites: ['m3-while'],
    intro: [
      'You met **break** inside a switch, where it leaves the switch. Inside a loop it does the same job: it is the emergency exit. The rest of the body is skipped, the update and the condition do not run again, and execution continues after the loop\'s closing brace.',
      'break gives a loop an **early exit** once it has found what it was looking for: "check numbers from 50 upward and stop at the first multiple of 7". The condition gives the normal end. break gives an early one.',
      '**A break leaves only the nearest enclosing loop or switch.** So a break inside a switch that sits inside a loop leaves only the switch, and the loop keeps going.',
    ],
    terms: [
      { term: 'break', meaning: 'Leaves the nearest enclosing loop or switch immediately.' },
      { term: 'Early exit', meaning: 'Ending a loop before its condition becomes false.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    for (int n = 50; n <= 60; n++) {\n        printf("checking %d\\n", n);\n        if (n % 7 == 0) {\n            printf("found %d\\n", n);\n            break;          // stop at the first multiple of 7\n        }\n    }\n    printf("after the loop\\n");\n    return 0;\n}\n`, note: 'The loop could run up to n = 60, but at n = 56 (8 × 7) the if is true: found 56 is printed and break jumps straight to the line after the loop. n++ does not run again, and 57 to 60 are never checked.' },
    internals: [
      '**One jump.** break compiles to one unconditional jump (`jmp` on x86-64) to the first instruction after the loop. Nothing else happens: no condition test, no update.',
      '**The loop variable is gone.** The loop variable n of a for loop exists only inside the loop, so after break it no longer exists. To keep the value that was found, copy it into a variable declared before the loop.',
    ],
    experiments: [
      'Example 1: `int count = 0; while (1) { count++; if (count == 3) break; }` leaves count at 3. while (1) has a condition that is always true, so break is the only way out.',
      'Example 2: change the 7 in the program to 13. The loop checks 50, 51 and 52, prints `found 52` (4 × 13), and stops.',
      'Example 3: change the 7 to 100. No n from 50 to 60 is a multiple of 100, so break never runs. The loop checks all 11 numbers and ends normally when n <= 60 becomes false.',
    ],
    debug: { brief: 'The program should check numbers until it finds a multiple of 7, but it checks only 50 and prints nothing else. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    for (int n = 50; n <= 60; n++) {\n        printf("checking %d\\n", n);\n        if (n % 7 == 0)\n            printf("found %d\\n", n);\n            break;\n    }\n    return 0;\n}\n`, hint: 'Without braces, how many statements belong to the if?', rootCause: 'Without braces only the printf belongs to the if. break runs on every iteration, including the first, so the loop stops after checking 50. The indentation misleads the reader; gcc -Wall warns "this \'if\' clause does not guard...".', fix: 'Put braces around both statements: if (n % 7 == 0) { printf("found %d\\n", n); break; }' },
    quiz: [
      { q: 'What does this print?', code: `int sum = 0;\nfor (int i = 1; i <= 5; i++) {\n    if (i == 3) break;\n    sum += i;\n}\nprintf("%d\\n", sum);`, options: ['3', '12', '6', '15'], answer: 0, explain: 'break ends the whole loop at i = 3, so only 1 + 2 is added.' },
      { q: 'After break runs inside a loop, where does execution continue?', options: ['At the first statement after the loop', 'At the loop condition', 'At the update (i++)', 'At the first statement of the loop body'], answer: 0, explain: 'break leaves the loop; the condition and the update are not run again.' },
      { q: 'What is count after this runs?', code: `int count = 0;\nwhile (1) {\n    count++;\n    if (count == 4) break;\n}`, options: ['4', '3', '5', 'It never stops'], answer: 0, explain: 'while (1) never ends by itself. count is incremented, and at 4 the break leaves the loop.' },
      { q: 'What does this print?', code: `for (int i = 0; i < 3; i++) {\n    switch (i) {\n    case 1: break;\n    default: printf("%d ", i);\n    }\n}`, options: ['0 2 ', '0 ', '0 1 2 ', 'Nothing'], answer: 0, explain: 'The break is inside the switch, so it leaves only the switch, not the loop. At i = 1 nothing is printed, and the loop goes on to i = 2.' },
    ],
    practical: { task: 'Run the program. How many "checking" lines are printed?', accept: ['7', 'seven'], hint: 'From 50 up to the first multiple of 7.', explain: '50, 51, 52, 53, 54, 55 and 56 are checked; break stops the loop at 56.' },
  }),

  L({
    id: 'm3-break.2', title: 'continue',
    summary: 'continue skips the rest of the current iteration. The loop goes on with the next one.',
    prerequisites: ['m3-break.1'],
    intro: [
      '**continue** skips the rest of this iteration only. The loop does not end; it moves on to the next iteration. Think "skip this one". Use it to pass over values you do not want, without wrapping the rest of the body in an if.',
      'Where it jumps depends on the loop. **In a for loop, continue jumps to the update** (such as `i++`), then the condition is checked. **In a while or do-while loop, it jumps straight to the condition check**: there is no separate update.',
      'That difference matters. In a while loop, an `i++` written after the continue is skipped too, so the loop can get stuck on the same value forever.',
    ],
    terms: [
      { term: 'continue', meaning: 'Skips the rest of the current iteration of the nearest enclosing loop; the loop goes on with the next one.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int total = 0;\n    for (int i = 1; i <= 10; i++) {\n        if (i % 3 == 0) {\n            continue;       // skip multiples of 3\n        }\n        total += i;\n        printf("added %d, total %d\\n", i, total);\n    }\n    printf("total = %d\\n", total);\n    return 0;\n}\n`, note: 'At i = 3, 6 and 9 continue skips the two lines below it, so those numbers are neither added nor printed. Watch the step after continue: it goes to i++, and the loop carries on. 1 + 2 + 4 + 5 + 7 + 8 + 10 = 37.' },
    internals: [
      '**One jump.** continue compiles to one unconditional jump. In a for loop the target is the update code. In a while loop it is the condition test.',
      '**Loops only.** continue affects only the nearest enclosing loop. Unlike break, it means nothing to a switch: a continue inside a switch inside a loop goes on with the loop\'s next iteration.',
    ],
    experiments: [
      'Example 1: `for (int i = 0; i < 5; i++) { if (i == 2) continue; printf("%d ", i); }` prints `0 1 3 4 `. Only the iteration with i = 2 skips its printf.',
      'Example 2: change continue to break in the program. Now it prints the lines for 1 and 2 and then `total = 3`. break ends the loop at i = 3 instead of skipping it.',
      'Example 3: `int i = 0; while (i < 5) { i++; if (i == 2) continue; printf("%d ", i); }` prints `1 3 4 5 `. Here i++ comes before continue, so it still runs and the loop moves forward.',
    ],
    debug: { brief: 'This while loop hangs after the first odd number. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    int i = 0;\n    while (i < 6) {\n        if (i % 2 == 1) {\n            continue;\n        }\n        printf("%d ", i);\n        i++;\n    }\n    printf("\\n");\n    return 0;\n}\n`, hint: 'In a while loop, where does continue jump? Is i++ reached?', rootCause: 'When i is 1, continue jumps back to the condition before i++ runs, so i stays 1 forever. The simulator stops at its step limit.', fix: 'Use a for loop, whose update still runs after continue: for (int i = 0; i < 6; i++) { if (i % 2 == 1) continue; printf("%d ", i); }' },
    quiz: [
      { q: 'What does this print?', code: `for (int i = 0; i < 5; i++) {\n    if (i == 2) continue;\n    if (i == 4) break;\n    printf("%d ", i);\n}`, options: ['0 1 3 ', '0 1 ', '0 1 3 4 ', '0 1 2 3 '], answer: 0, explain: 'At i = 2, continue skips only that iteration\'s printf; the loop goes on with i = 3. At i = 4, break leaves the loop before printing.' },
      { q: 'In a while loop, where does `continue;` jump?', options: ['Straight to the condition check, skipping the rest of the body, including any i++ written there', 'To the i++ at the end of the body, then to the condition', 'Out of the loop', 'Back to the first statement of the body without checking the condition'], answer: 0, explain: 'A while loop has no separate update part, so nothing after continue runs. In a for loop the update would still run.' },
      { q: 'What does this print?', code: `int sum = 0;\nfor (int i = 1; i <= 5; i++) {\n    if (i == 3) continue;\n    sum += i;\n}\nprintf("%d\\n", sum);`, options: ['12', '3', '15', '9'], answer: 0, explain: 'Only i = 3 is skipped: 1 + 2 + 4 + 5 = 12. With break instead of continue the answer would be 3.' },
      { q: 'In a for loop, which part runs right after `continue;`?', options: ['The update, then the condition', 'The condition, without the update', 'The init', 'The first statement after the loop'], answer: 0, explain: 'continue in a for loop jumps to the update, so i++ still runs and the loop moves on.' },
    ],
    practical: { task: 'Change the condition to i % 2 == 0 (skip even numbers) and run. What is the last line?', accept: ['total = 25', 'total=25'], hint: 'Add the odd numbers from 1 to 9.', explain: '1 + 3 + 5 + 7 + 9 = 25.' },
  }),
];
