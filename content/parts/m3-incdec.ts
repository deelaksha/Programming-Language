import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-incdec split into 3 one-idea lessons: ++, --, then prefix versus postfix.
export const parts: Lesson[] = [
  L({
    id: 'm3-incdec.1', title: 'Increment',
    summary: '++ adds 1 to a variable. i++; does the same as i = i + 1;.',
    prerequisites: ['m3-arith'],
    intro: [
      'Adding 1 to a counter is so common that C has an operator for it. To **increment** is to add 1, and the operator is `++`. `count++;` does the same as `count = count + 1;` and `count += 1;`.',
      'The `++` can also go in front: `++count;`. **As a statement on its own, either form does exactly the same thing.** m3-incdec.3 shows where they differ.',
      '`++` changes the variable itself, so it needs a variable to work on. `count++` is fine. `5++` does not compile: 5 is a value, not a box that can change.',
    ],
    terms: [
      { term: 'Increment', meaning: 'Add 1 to a variable.' },
      { term: '++', meaning: 'The increment operator: count++; adds 1 to count.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int count = 0;\n    count++;                    // 0 -> 1\n    printf("count: %d\\n", count);\n    count++;                    // 1 -> 2\n    ++count;                    // 2 -> 3, same effect\n    printf("count: %d\\n", count);\n    count = count + 1;          // the long way: 3 -> 4\n    printf("count: %d\\n", count);\n    return 0;\n}\n`, note: 'The printf lines are the output shell. The new idea is ++: step each count++ and ++count line and watch count in the Variables panel go up by exactly 1. The long form count = count + 1 does the same job.' },
    internals: [
      '**Compile.** When the value of the expression is not used, count++; and ++count; compile to the same machine code: with optimization, a single `add` (or `inc`) instruction.',
      '**Store.** Like = and +=, ++ writes to the variable. Its operand must be something that can be stored into, a modifiable lvalue: a variable, not a number or a sum.',
    ],
    experiments: [
      'Example 1: `int n = 9;` then `n++;` then `printf("%d\\n", n);` prints `10`.',
      'Example 2: `int a = 0;` then `a++; a++; a++;` then `printf("%d\\n", a);` prints `3`. Each ++ adds exactly 1.',
      'Example 3: `int k = 4;` then `++k;` then `printf("%d\\n", k);` prints `5`. On its own line, ++k does the same as k++.',
    ],
    debug: { brief: 'The program should print `visits: 1`, but it prints `visits: 0`. Step it and watch visits.', code: `#include <stdio.h>\n\nint main(void) {\n    int visits = 0;\n    visits + 1;\n    printf("visits: %d\\n", visits);\n    return 0;\n}\n`, hint: 'Does the line visits + 1; store anything?', rootCause: 'visits + 1 computes 1 and then throws the result away: nothing is stored back into visits. gcc -Wall warns "statement with no effect".', fix: 'visits++; (or visits = visits + 1;)' },
    quiz: [
      { q: 'What does this print?', code: `int n = 7;\nn++;\nprintf("%d\\n", n);`, options: ['8', '7', '9', '1'], answer: 0, explain: 'n++; adds 1 to n.' },
      { q: 'After `int k = 2; k++;` and `int m = 2; ++m;` as separate statements, what are k and m?', options: ['3 and 3', '2 and 3', '3 and 2', '2 and 2'], answer: 0, explain: 'Both forms add 1. As statements on their own, there is no difference.' },
      { q: 'Which statement does NOT add 1 to x?', options: ['x + 1;', 'x++;', 'x += 1;', 'x = x + 1;'], answer: 0, explain: 'x + 1; computes a value and discards it; x is unchanged. The other three all store x + 1 into x.' },
    ],
    practical: { task: 'In the program, change int count = 0; to int count = 10; and run. What does the last line print?', accept: ['count: 14', 'count:14'], hint: 'There are four increments in total.', explain: '10 plus four increments is 14.' },
  }),

  L({
    id: 'm3-incdec.2', title: 'Decrement',
    summary: '-- subtracts 1 from a variable. i--; does the same as i = i - 1;.',
    prerequisites: ['m3-incdec.1'],
    intro: [
      'The **decrement** operator `--` is the mirror of `++`. `lives--;` subtracts 1 from lives, the same as `lives = lives - 1;` and `lives -= 1;`.',
      'It can go before or after the name: `--lives;` or `lives--;`. As a statement on its own, both do the same thing.',
      'An `int` can go below zero: 0 minus 1 is -1. An `unsigned int` cannot hold negative numbers, so 0 minus 1 makes it **wrap around** to the largest value: 4294967295 on x86-64 Linux. Picture a car odometer rolling back past zero.',
    ],
    terms: [
      { term: 'Decrement', meaning: 'Subtract 1 from a variable.' },
      { term: '--', meaning: 'The decrement operator: lives--; subtracts 1 from lives.' },
      { term: 'Wrap around', meaning: 'An unsigned value that goes below 0 continues from the largest value of its type.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int lives = 3;\n    lives--;                    // 3 -> 2\n    printf("lives: %d\\n", lives);\n    --lives;                    // 2 -> 1, same effect\n    lives--;                    // 1 -> 0\n    printf("lives: %d\\n", lives);\n    lives--;                    // 0 -> -1\n    printf("lives: %d\\n", lives);\n    return 0;\n}\n`, note: 'The printf lines are the output shell. The new idea is --: step each line and watch lives go down by 1 in the Variables panel. lives is an int, so the last decrement takes it from 0 to -1.' },
    internals: [
      '**Compile.** With optimization, lives--; compiles to a single subtract (or `dec`) instruction, the mirror of ++.',
      '**Wrap.** Details (optional): C defines unsigned arithmetic to wrap modulo 2 to the power of the number of bits. unsigned int is 32 bits on x86-64 Linux with gcc, so 0 minus 1 is 2³² − 1 = 4294967295.',
    ],
    experiments: [
      'Example 1: `int n = 10;` then `n--;` then `printf("%d\\n", n);` prints `9`.',
      'Example 2: `int t = 1;` then `t--; t--;` then `printf("%d\\n", t);` prints `-1`. An int goes below zero without trouble.',
      'Example 3: `unsigned int u = 0;` then `u--;` then `printf("%u\\n", u);` prints `4294967295`. An unsigned int has no negative values, so it wraps around to its largest value.',
    ],
    debug: { brief: 'Challenge: the stock counter should never show a huge number, but after the last sale it prints `stock: 4294967295`. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    unsigned int stock = 1;\n    stock--;\n    stock--;\n    printf("stock: %u\\n", stock);\n    return 0;\n}\n`, hint: 'What is stock after the first decrement? What can an unsigned int not hold?', rootCause: 'The first decrement takes stock to 0. The second takes an unsigned int below 0, which wraps around to the largest unsigned int, 4294967295.', fix: 'Only decrement when there is stock left (with an if from m3-if), or use an int if negative values make sense.' },
    quiz: [
      { q: 'What does this print?', code: `int n = 5;\nn--;\nn--;\nprintf("%d\\n", n);`, options: ['3', '4', '5', '7'], answer: 0, explain: 'Each -- subtracts 1: 5 to 4 to 3.' },
      { q: 'What does this print?', code: `int z = 0;\n--z;\nprintf("%d\\n", z);`, options: ['-1', '0', '1', '4294967295'], answer: 0, explain: 'z is an int, which can hold negative numbers: 0 minus 1 is -1.' },
      { q: 'On x86-64 Linux with gcc, what does this print?', code: `unsigned int u = 0;\nu--;\nprintf("%u\\n", u);`, options: ['4294967295', '-1', '0', 'It does not compile'], answer: 0, explain: 'An unsigned int cannot be negative. 0 minus 1 wraps around to the largest value of a 32-bit unsigned int.' },
    ],
    practical: { task: 'In the program, change int lives = 3; to int lives = 10; and run. What does the last line print?', accept: ['lives: 6', 'lives:6'], hint: 'There are four decrements in total.', explain: '10 minus four decrements is 6.' },
  }),

  L({
    id: 'm3-incdec.3', title: 'Prefix versus postfix',
    summary: 'Both add 1. Postfix i++ gives the old value; prefix ++i gives the new value.',
    prerequisites: ['m3-incdec.2'],
    intro: [
      '`i++` and `++i` both add 1 to i. They differ only in the **value of the expression**, which matters when that value is used, as in `a = i++;`. **Postfix** `i++` gives the OLD value. **Prefix** `++i` gives the NEW value. Read it left to right: postfix uses i, then adds; prefix adds, then uses i.',
      'So with i at 5, `a = i++;` stores 5 in a, and i becomes 6. With i at 5, `b = ++i;` makes i 6 and stores 6 in b. `i--` and `--i` work the same way.',
      'Changing a variable is a **side effect** of the expression. Never put two side effects on the same variable in one expression, as in `i++ + i++`. Never read a variable in the expression that changes it, as in `i + i++`. C does not fix the order of these, so the result is **undefined behaviour**: any result, or none, is possible.',
    ],
    terms: [
      { term: 'Prefix', meaning: '++i or --i: change the variable, then use the new value.' },
      { term: 'Postfix', meaning: 'i++ or i--: use the old value, then change the variable.' },
      { term: 'Side effect', meaning: 'A change of state, such as modifying a variable, that happens while an expression is evaluated.' },
      { term: 'Undefined behaviour', meaning: 'Code for which the C standard sets no rules: the result cannot be relied on.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int i = 5;\n    int a = i++;   // a gets 5, then i becomes 6\n    printf("i=%d a=%d\\n", i, a);\n    int b = ++i;   // i becomes 7, then b gets 7\n    printf("i=%d b=%d\\n", i, b);\n    int c = i--;   // c gets 7, then i becomes 6\n    printf("i=%d c=%d\\n", i, c);\n    return 0;\n}\n`, note: 'The printf lines are the output shell. Watch the pairs: after a = i++, a holds the OLD value 5 while i is already 6. After b = ++i, both are 7. i-- works like i++: c gets the old value 7.' },
    internals: [
      '**Postfix.** For a = i++; gcc reads i into a register, stores that old value into a, and stores i + 1 back into i.',
      '**Prefix.** For b = ++i; it adds first and stores the new value in both places.',
      '**Order.** The order in which the parts of one expression are evaluated is mostly unspecified in C. Modifying a variable while also reading or modifying it elsewhere in the same expression, without a sequence point, is undefined (C17 6.5p2). gcc -Wall warns "operation on \'i\' may be undefined".',
    ],
    experiments: [
      'Example 1: `int i = 5;` then `int x = i++;` then `printf("%d %d\\n", x, i);` prints `5 6`. x got the old value.',
      'Example 2: `int i = 5;` then `int y = ++i;` then `printf("%d %d\\n", y, i);` prints `6 6`. y got the new value.',
      'Example 3: `int x = 3;` then `int y = x++ * 2;` stores 6 in y and leaves x at 4. x++ hands the old value, 3, to the multiplication.',
    ],
    debug: { brief: 'The ticket number should be 101 (the next number after 100), but the program prints `ticket: 100`. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    int last = 100;\n    int ticket = last++;\n    printf("ticket: %d\\n", ticket);\n    printf("last: %d\\n", last);\n    return 0;\n}\n`, hint: 'Which value does postfix ++ hand to ticket: the old or the new one?', rootCause: 'last++ gives the OLD value of last (100) to ticket, and only then makes last 101.', fix: 'int ticket = ++last; (prefix gives the new value, 101)' },
    quiz: [
      { q: 'What does this print?', code: `int x = 3;\nint y = x++ * 2;\nprintf("%d %d\\n", x, y);`, options: ['4 6', '4 8', '3 6', '3 8'], answer: 0, explain: 'x++ gives 3, so y = 3 * 2 = 6, and x becomes 4.' },
      { q: 'What does this print?', code: `int i = 5;\nint a = ++i;\nint b = i--;\nprintf("%d %d %d\\n", i, a, b);`, options: ['5 6 6', '5 6 5', '6 6 6', '4 6 5'], answer: 0, explain: '++i makes i 6 and gives 6 to a. i-- gives the old value 6 to b and then makes i 5.' },
      { q: 'What does this store in x?', code: `int i = 1;\nint x = i++ + i++;`, options: ['Nothing defined: modifying i twice in one expression is undefined behaviour', '3', '2', '4'], answer: 0, explain: 'C does not say when each increment happens relative to the other, so the whole expression is undefined (gcc -Wall warns "operation on \'i\' may be undefined"). A compiler may print some number, but no number is the right answer.' },
      { q: 'What does this print?', code: `int n = 9;\nint m = n--;\nprintf("%d %d\\n", m, n);`, options: ['9 8', '8 8', '8 9', '9 9'], answer: 0, explain: 'Postfix -- gives the old value 9 to m, then n becomes 8.' },
    ],
    practical: { task: 'int n = 9; int m = ++n; What is m?', accept: ['10'], hint: 'Prefix gives the new value.', explain: 'n becomes 10 first, and m gets 10.' },
  }),
];
