import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-nested split into two one-idea lessons: nested loops (rows x columns), drawing a pattern.
export const parts: Lesson[] = [
  L({
    id: 'm3-nested.1', title: 'Nested loops',
    summary: 'A loop inside a loop runs all the way through once for every iteration of the outer loop.',
    prerequisites: ['m3-for'],
    intro: [
      'A loop body can contain another loop. That is a **nested loop**. Its two levels are the **outer loop / inner loop**: the outer one encloses, the inner one sits in its body.',
      'Think of a clock. The minute hand goes all the way round for every single step of the hour hand. In the same way, for every iteration of the outer loop, the inner loop runs completely, from its init until its condition is false. Then the outer loop takes its next step and the inner loop starts again from scratch.',
      '**Outer R times, inner C times each: the inner body runs R × C times.** This is how a program walks a table by **row / column**: the outer loop picks the row, the inner loop walks along the columns of that row.',
    ],
    terms: [
      { term: 'Nested loop', meaning: 'A loop inside the body of another loop.' },
      { term: 'Outer loop / inner loop', meaning: 'The enclosing loop, and the loop written inside its body.' },
      { term: 'Row / column', meaning: 'In a table, the outer loop usually picks the row and the inner loop the column.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    for (int i = 1; i <= 3; i++) {          // outer: rows\n        for (int j = 1; j <= 4; j++) {      // inner: columns\n            printf("%4d", i * j);\n        }\n        printf("\\n");                       // end of the row\n    }\n    return 0;\n}\n`, note: 'A 3-row, 4-column multiplication table. Watch j run 1, 2, 3, 4 while i stays the same, then i++ and j starts again at 1. %4d prints each number right-aligned in 4 characters. The inner printf runs 3 × 4 = 12 times; the newline printf runs once per row.' },
    internals: [
      '**Restart.** The inner for statement is part of the outer loop\'s body. So it runs from the beginning, init included, on every outer iteration. That is what resets j to 1. Nothing else does.',
      '**Cost.** Work grows fast: a 1000 × 1000 nested loop runs its body a million times. When both loops run n times, the work grows with n × n. This is written O(n²).',
    ],
    experiments: [
      'Example 1: `for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) printf("%d%d ", i, j);` prints `00 01 10 11 `. j cycles through all its values for i = 0, then again for i = 1.',
      'Example 2: change `j <= 4` to `j <= 2`. The table becomes 3 rows of 2 numbers. The inner loop sets the width of a row; the outer loop sets the number of rows.',
      'Example 3: `int n = 0; for (int i = 0; i < 4; i++) for (int j = i; j < 4; j++) n++;` leaves n at 10, not 16. The inner loop starts at j = i, so it runs 4, 3, 2 and 1 times.',
    ],
    debug: { brief: 'This should print a 3×3 grid of dots, but prints only one row. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    int col;\n    for (int row = 0; row < 3; row++) {\n        for (col = 0; col < 3; col++) {\n            printf(".");\n        }\n        printf("\\n");\n        col = 0;\n        row = 3;\n    }\n    return 0;\n}\n`, hint: 'Watch row after the first row is printed.', rootCause: 'row = 3; inside the outer body sets row so that, after row++, the condition row < 3 fails, so the loop ends after the first row.', fix: 'Remove row = 3; (the col = 0; line is also unnecessary, because the inner loop\'s init resets col).' },
    quiz: [
      { q: 'The outer loop runs 4 times and the inner loop runs 5 times on each of them. How many times does the inner body run?', options: ['20', '9', '5', '4'], answer: 0, explain: '4 × 5 = 20: the inner loop runs completely, 5 times, for each of the 4 outer iterations.' },
      { q: 'What is n after this runs?', code: `int n = 0;\nfor (int i = 0; i < 4; i++)\n    for (int j = i; j < 4; j++)\n        n++;`, options: ['10', '16', '4', '6'], answer: 0, explain: 'The inner loop starts at j = i, so it runs 4, 3, 2 and 1 times: 10 in total. 16 (4 × 4) would only be right if the inner loop always started at 0.' },
      { q: 'Why does the inner loop `for (int j = 1; ...)` start again at 1 on every row?', options: ['Its init runs each time the inner for statement is reached, which is once per outer iteration', 'C resets all variables to their start values after every loop', 'The outer loop\'s update i++ also resets j', 'It does not: j keeps counting up across rows'], answer: 0, explain: 'The inner for statement is part of the outer body, so it is executed from scratch, init included, on every outer iteration.' },
      { q: 'What does this print?', code: `for (int i = 0; i < 2; i++)\n    for (int j = 0; j < 3; j++)\n        printf("%d", i);`, options: ['000111', '012012', '010101', '0011'], answer: 0, explain: 'For each i, the inner loop prints i three times: 000 for i = 0, then 111 for i = 1.' },
    ],
    practical: { task: 'Run the program. What is the last number on the last row?', accept: ['12'], hint: 'The last row is i = 3, the last column j = 4.', explain: '3 × 4 = 12.' },
  }),

  L({
    id: 'm3-nested.2', title: 'Draw a pattern',
    summary: 'A pattern program uses the outer loop for rows and an inner loop whose limit depends on the row number.',
    prerequisites: ['m3-nested.1'],
    intro: [
      'A **pattern program** prints a shape made of characters, such as a triangle of stars. It shows a nested loop at work: the outer loop prints one row per iteration, and the inner loop prints the characters of that row.',
      'In a rectangle every row has the same width. In a triangle the width changes, so **the inner loop\'s limit uses the outer loop variable**: `for (int col = 1; col <= row; col++)` prints 1 star on row 1, 2 on row 2, and so on.',
      'To design a pattern, write how many characters each row needs as a formula of the row number. Use that formula as the inner loop\'s limit. After the inner loop, print `\\n` to end the row.',
    ],
    terms: [
      { term: 'Pattern program', meaning: 'A program that prints a shape of characters, row by row, with nested loops.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    // right triangle: row r has r stars\n    for (int row = 1; row <= 4; row++) {\n        for (int col = 1; col <= row; col++) {\n            printf("*");\n        }\n        printf("\\n");\n    }\n    // upside-down triangle: row r has 5 - r stars\n    for (int row = 1; row <= 4; row++) {\n        for (int col = 1; col <= 5 - row; col++) {\n            printf("#");\n        }\n        printf("\\n");\n    }\n    return 0;\n}\n`, note: 'The two shapes differ only in the inner loop\'s limit: row for the first, 5 - row for the second. Put a breakpoint on a printf("\\n") line and press Continue to see one row finish at a time.' },
    internals: [
      '**One stream.** The output is a single stream of characters. A "row" exists only because `printf("\\n")` moves the terminal to the next line. Without it, all the stars would appear on one line.',
      '**Count.** The number of characters printed is the sum of the row widths. For the right triangle that is 1 + 2 + 3 + 4 = 10. In general, 1 + 2 + … + n = n × (n + 1) / 2.',
    ],
    experiments: [
      'Example 1: change the first `row <= 4` to `row <= 6`. The triangle grows to 6 rows, with 6 stars on the last one: 21 stars in total.',
      'Example 2: `for (int r = 1; r <= 3; r++) { for (int c = 1; c <= r; c++) printf("%d", c); printf("\\n"); }` prints `1`, `12` and `123`. Printing the column number instead of a star numbers each row.',
      'Example 3: a right-aligned triangle needs spaces first. Inside the outer loop, `for (int s = 1; s <= 4 - row; s++) printf(" ");` before the star loop prints 3, 2, 1 and 0 spaces, pushing the stars to the right edge.',
    ],
    debug: { brief: 'This should print a triangle (1, 2, 3 stars), but it prints a 3×3 square. Step it and watch col\'s limit.', code: `#include <stdio.h>\n\nint main(void) {\n    for (int row = 1; row <= 3; row++) {\n        for (int col = 1; col <= 3; col++) {\n            printf("*");\n        }\n        printf("\\n");\n    }\n    return 0;\n}\n`, hint: 'Does the inner loop\'s limit depend on the row?', rootCause: 'The inner loop always runs to 3, so every row has 3 stars. A triangle needs a width that changes with the row.', fix: 'Use the row as the limit: for (int col = 1; col <= row; col++)' },
    quiz: [
      { q: 'What does this print?', code: `for (int r = 1; r <= 3; r++) {\n    for (int c = 1; c <= r; c++) printf("%d", c);\n    printf("\\n");\n}`, options: ['1, 12, 123 on three lines', '1, 22, 333 on three lines', '123 three times', '111, 22, 3 on three lines'], answer: 0, explain: 'The inner loop prints the column number c, from 1 up to the current row r. Printing r instead of c would give 1, 22, 333.' },
      { q: 'How many stars does the right triangle in the lesson program print in total?', options: ['10', '16', '4', '8'], answer: 0, explain: 'Rows of 1, 2, 3 and 4 stars: 1 + 2 + 3 + 4 = 10.' },
      { q: 'With rows numbered 1 to 4, which inner loop gives 4, 3, 2, 1 stars?', options: ['for (int col = 1; col <= 5 - row; col++)', 'for (int col = 1; col <= row; col++)', 'for (int col = 1; col <= 4; col++)', 'for (int col = row; col <= row; col++)'], answer: 0, explain: '5 - row is 4, 3, 2, 1 for row = 1, 2, 3, 4.' },
      { q: 'What happens if the `printf("\\n");` after the inner loop is removed?', options: ['All the stars are printed on one line', 'Each star is printed on its own line', 'Nothing is printed', 'The program does not compile'], answer: 0, explain: 'Rows exist only because of the newline. Without it the 10 stars are printed one after another on a single line.' },
    ],
    practical: { task: 'Run the program. How many # characters does the upside-down triangle print in total?', accept: ['10'], hint: '4 + 3 + 2 + 1', explain: 'Rows of 4, 3, 2 and 1: 10 characters.' },
  }),
];
