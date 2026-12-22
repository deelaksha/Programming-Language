import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-logic split into 4 one-idea lessons: comparisons, then &&, ||, !.
export const parts: Lesson[] = [
  L({
    id: 'm3-logic.1', title: 'Compare values',
    summary: 'A comparison such as a > b is a yes-or-no question. The answer is an int: 1 for yes, 0 for no.',
    prerequisites: ['m3-arith'],
    intro: [
      'C has six comparison operators: `==` (equal), `!=` (not equal), `<`, `>`, `<=` (less than or equal) and `>=` (greater than or equal). Each **comparison operator** asks a yes-or-no question about two values.',
      'The answer is a plain number. For **true / false**, C uses **1 = true, 0 = false**. So `5 > 3` is the int 1 and `5 < 3` is the int 0. You can store the answer in a variable or print it with `%d`.',
      'Do not mix up `=` and `==`. One `=` is assignment: it stores a value. Two, `==`, is the equality test: it stores nothing and gives 1 or 0.',
    ],
    terms: [
      { term: 'Comparison operator', meaning: 'One of == != < > <= >=. Compares two values and gives 1 (true) or 0 (false).' },
      { term: 'True / false', meaning: 'A comparison gives the int 1 for true and 0 for false.' },
      { term: '==', meaning: 'The equality test. = is assignment, a different operator.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int speed = 100;\n    int mtu = 9100;\n    printf("speed == 100: %d\\n", speed == 100);\n    printf("speed != 100: %d\\n", speed != 100);\n    printf("mtu > 1500: %d\\n", mtu > 1500);\n    printf("mtu <= 1500: %d\\n", mtu <= 1500);\n    int big = mtu >= 9000;      // store the answer\n    printf("big: %d\\n", big);\n    return 0;\n}\n`, note: 'Each printf line is the output shell: a label, then %d replaced by the value of a comparison. Watch the output: every comparison prints 1 or 0, never "true" or "false". The variable big stores the answer of mtu >= 9000, which is 1.' },
    internals: [
      '**Compare.** On x86-64, gcc turns a comparison whose result is kept into a `cmp` instruction. It sets the CPU flags.',
      '**Set.** A `setcc` instruction (such as `setg` for "greater") reads the flags and writes 1 or 0 into a byte.',
      '**Widen.** That byte is widened to an `int`. **Every comparison has type int**, whatever types it compares. That is why `%d` prints it.',
    ],
    experiments: [
      'Example 1: `printf("%d\\n", 7 == 7);` prints `1`, and `printf("%d\\n", 7 == 8);` prints `0`. The comparison is replaced by its answer.',
      'Example 2: `int a = 4, b = 4;` then `printf("%d %d\\n", a < b, a <= b);` prints `0 1`. 4 is not less than 4, but it is less than or equal to 4.',
      'Example 3: `int x = 5;` then `printf("%d\\n", x = 9);` prints `9`, not 0 or 1, and x now holds 9. A single = assigns, and its value is the value stored. `x == 9` would have compared.',
    ],
    debug: { brief: 'port is 22, so the program should print `is admin: 0`. It prints `is admin: 8080`. Step it and watch port.', code: `#include <stdio.h>\n\nint main(void) {\n    int port = 22;\n    int is_admin = (port = 8080);\n    printf("is admin: %d\\n", is_admin);\n    return 0;\n}\n`, hint: 'How many = signs are in the test?', rootCause: 'port = 8080 is an assignment, not a comparison: it overwrites port with 8080, and the value of the assignment is 8080. A comparison would give only 1 or 0.', fix: 'int is_admin = (port == 8080);' },
    quiz: [
      { q: 'What does this print?', code: `printf("%d\\n", 10 > 3);`, options: ['1', '10', 'true', '0'], answer: 0, explain: '10 > 3 is true, and a true comparison is the int 1.' },
      { q: 'What does this print?', code: `int a = 6;\nprintf("%d %d\\n", a >= 6, a > 6);`, options: ['1 0', '1 1', '0 0', '6 6'], answer: 0, explain: '6 >= 6 is true (1); 6 > 6 is false (0).' },
      { q: 'What does this print?', code: `int n = 3;\nprintf("%d\\n", n == 4);\nprintf("%d\\n", n);`, options: ['0, then 3', '1, then 4', '4, then 4', '0, then 4'], answer: 0, explain: '== only compares: 3 is not 4, so it gives 0, and n still holds 3.' },
      { q: 'Which expression tests whether x is NOT equal to 0?', options: ['x != 0', 'x = 0', 'x =! 0', 'x <> 0'], answer: 0, explain: '!= is "not equal". x = 0 assigns, x =! 0 means x = (!0), and <> is not a C operator.' },
    ],
    practical: { task: 'In the program, change mtu to 1500 and run. What does the fourth line print?', accept: ['mtu <= 1500: 1', 'mtu <= 1500:1'], hint: 'Is 1500 less than or equal to 1500?', explain: '1500 <= 1500 is true, so the comparison gives 1.' },
  }),

  L({
    id: 'm3-logic.2', title: 'Logical AND',
    summary: 'a && b is 1 only when both sides are true. If the left side is false, the right side is never evaluated.',
    prerequisites: ['m3-logic.1'],
    intro: [
      'The **logical AND** operator `&&` joins two conditions. `a && b` is 1 when both a and b are true, and 0 otherwise. `age >= 13 && age <= 19` is 1 only for ages 13 to 19.',
      'Each side is an **operand**, and C reads it as a number: **any non-zero value is true, only 0 is false**. So `7 && 2` is 1. The result of `&&` is always 0 or 1, never 7 or 2.',
      '`&&` works left to right and stops early. If the left side is false, the answer is already 0, so the right side is **not evaluated** at all. This is **short-circuit evaluation**. It makes `count != 0 && 100 / count > 5` safe: when count is 0, the division never happens.',
    ],
    terms: [
      { term: '&& (logical AND)', meaning: 'Gives 1 when both operands are non-zero, otherwise 0.' },
      { term: 'Operand', meaning: 'A value an operator works on. In a && b, a and b are the operands.' },
      { term: 'Short-circuit evaluation', meaning: 'The right operand is skipped when the left one already decides the result.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int age = 15;\n    int count = 0;\n    int teen = age >= 13 && age <= 19;\n    printf("teen: %d\\n", teen);\n    printf("7 && 2: %d\\n", 7 && 2);\n    printf("7 && 0: %d\\n", 7 && 0);\n    int high = count != 0 && 100 / count > 5;   // division skipped\n    printf("high: %d\\n", high);\n    return 0;\n}\n`, note: 'The printf lines are the output shell. Watch two things: 7 && 2 prints 1, not 2, because && only gives 0 or 1. And on the high line, count != 0 is false, so 100 / count is never computed: the program does not divide by zero.' },
    internals: [
      '**Group.** Comparisons bind tighter than `&&`, so `age >= 13 && age <= 19` groups as `(age >= 13) && (age <= 19)` with no parentheses needed.',
      '**Test left.** gcc does not turn `&&` into an "and" instruction. It tests the left side first, with a `cmp`.',
      '**Jump or continue.** A conditional jump skips past the right side when the left side is 0. That jump is the short circuit. The C standard guarantees this order: left fully first, right only if the left is non-zero (C17 6.5.13).',
    ],
    experiments: [
      'Example 1: `int t = 25;` then `printf("%d\\n", t > 20 && t < 30);` prints `1`: 25 is above 20 and below 30. With `t = 35` it prints `0`: the second test fails.',
      'Example 2: `printf("%d\\n", 5 && -1);` prints `1`. -1 is non-zero, so it is true. Only 0 is false.',
      'Example 3: `int count = 0;` then `int ok = count > 0 && 10 / count > 1;` stores 0 and does not crash. count > 0 is false, so 10 / count is skipped. Swap the two sides and it divides by zero.',
    ],
    debug: { brief: 'x is 50, so "x is between 0 and 10" should print 0. It prints 1. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    int x = 50;\n    int inside = 0 < x < 10;\n    printf("inside: %d\\n", inside);\n    return 0;\n}\n`, hint: 'C works out 0 < x first. What number does that give, and what is then compared with 10?', rootCause: '0 < x < 10 groups as (0 < x) < 10. 0 < 50 is 1, and 1 < 10 is 1. C does not chain comparisons the way mathematics does. gcc -Wall warns "comparisons like \'X<=Y<=Z\' do not have their mathematical meaning".', fix: 'int inside = 0 < x && x < 10;' },
    quiz: [
      { q: 'What does this print?', code: `int a = 3, b = 0;\nprintf("%d\\n", a > 1 && b > 1);`, options: ['0', '1', '3', '2'], answer: 0, explain: 'a > 1 is true but b > 1 is false; && needs both, so the result is 0.' },
      { q: 'What does `printf("%d\\n", 7 && 2);` print?', options: ['1', '2', '7', '9'], answer: 0, explain: 'Both 7 and 2 are non-zero, so both are true and && gives 1. Logical operators only produce 0 or 1.' },
      { q: 'What does this print?', code: `int n = 0;\nint r = (2 > 5) && (++n > 0);\nprintf("%d %d\\n", r, n);`, options: ['0 0', '0 1', '1 1', '1 0'], answer: 0, explain: '2 > 5 is false, so && skips its right side: ++n never runs and n stays 0. The result is 0.' },
      { q: 'count is 0. Which line is safe (never divides by zero)?', options: ['count != 0 && 100 / count > 5', '100 / count > 5 && count != 0', 'Both are safe', 'Neither is safe'], answer: 0, explain: '&& evaluates left to right and stops when the left side is false. Only the first order puts the check before the division.' },
    ],
    practical: { task: 'In the program, change age to 21 and run. What does the first line print?', accept: ['teen: 0', 'teen:0'], hint: 'Is 21 <= 19?', explain: '21 >= 13 is true but 21 <= 19 is false, so && gives 0.' },
  }),

  L({
    id: 'm3-logic.3', title: 'Logical OR',
    summary: 'a || b is 1 when at least one side is true. If the left side is true, the right side is never evaluated.',
    prerequisites: ['m3-logic.2'],
    intro: [
      'The **logical OR** operator `||` is 1 when at least one side is non-zero. **It is 0 only when both sides are 0.** `day == 6 || day == 7` is 1 for day 6 or day 7.',
      '`||` short-circuits too, the other way round. If the left side is true, the answer is already 1, so the right side is **not evaluated**.',
      'When `&&` and `||` are mixed, **precedence** decides the grouping: `&&` binds tighter, so `a || b && c` means `a || (b && c)`. Write the parentheses yourself. gcc -Wall warns "suggest parentheses around \'&&\' within \'||\'" when you leave them out.',
    ],
    terms: [
      { term: '|| (logical OR)', meaning: 'Gives 1 when at least one operand is non-zero, otherwise 0.' },
      { term: 'Precedence', meaning: 'Which operator groups first when several appear without parentheses.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int day = 7;\n    int weekend = day == 6 || day == 7;\n    printf("weekend: %d\\n", weekend);\n    printf("0 || 0: %d\\n", 0 || 0);\n    printf("0 || 5: %d\\n", 0 || 5);\n    int n = 0;\n    int r = (5 > 3) || (++n > 0);   // right side skipped\n    printf("r: %d n: %d\\n", r, n);\n    return 0;\n}\n`, note: 'The printf lines are the output shell. 0 || 5 prints 1, not 5: || only gives 0 or 1. On the r line, 5 > 3 is already true, so ++n never runs: watch n stay 0 in the Variables panel.' },
    internals: [
      '**Group.** Precedence, highest first, for what you have seen so far: `< > <= >=`, then `== !=`, then `&&`, then `||`. So `x == 1 || x == 2` groups as `(x == 1) || (x == 2)`.',
      '**Test and jump.** Like `&&`, `||` compiles to tests and conditional jumps. As soon as one side is non-zero, the code jumps straight to "result is 1".',
    ],
    experiments: [
      'Example 1: `int c = 3;` then `printf("%d\\n", c < 0 || c > 10);` prints `0`. Both tests are false, so || gives 0. With `c = 12` it prints `1`.',
      'Example 2: `printf("%d\\n", 1 || 0 && 0);` prints `1`. && groups first: 1 || (0 && 0) is 1 || 0, which is 1. Grouped left to right instead, (1 || 0) && 0 would be 0.',
      'Example 3: `int n = 0;` then `int r = (1 < 2) || (++n > 0);` leaves n at 0 and r at 1. The left side is true, so the right side never runs.',
    ],
    debug: { brief: 'x is 5, so "x is 1 or 2" should print 0. It prints 1 whatever x is. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    int x = 5;\n    int one_or_two = x == 1 || 2;\n    printf("one or two: %d\\n", one_or_two);\n    return 0;\n}\n`, hint: 'What are the two operands of ||?', rootCause: 'The line groups as (x == 1) || 2. The right operand is the plain number 2, which is non-zero and therefore always true. Each side of || must be a complete test.', fix: 'int one_or_two = x == 1 || x == 2;' },
    quiz: [
      { q: 'What does `printf("%d\\n", 3 < 2 || 4);` print?', options: ['1', '4', '0', '2'], answer: 0, explain: '3 < 2 is 0, but 4 is non-zero (true), so || gives 1.' },
      { q: 'What does this print?', code: `int n = 0;\nint r = (5 > 3) || (++n > 0);\nprintf("%d %d\\n", r, n);`, options: ['1 0', '1 1', '2 1', '0 1'], answer: 0, explain: 'The left side of || is already true, so the right side is skipped and ++n never runs. || always gives 0 or 1.' },
      { q: 'What does this print?', code: `printf("%d\\n", 0 || 0 && 1);`, options: ['0', '1', '2', 'It does not compile'], answer: 0, explain: '&& groups first: 0 || (0 && 1) is 0 || 0, which is 0.' },
      { q: 'When is `a || b` equal to 0?', options: ['Only when both a and b are 0', 'When either a or b is 0', 'When both are non-zero', 'Never'], answer: 0, explain: '|| is true as soon as one side is non-zero; it is false only when both are 0.' },
    ],
    practical: { task: 'In the program, change day to 3 and run. What does the first line print?', accept: ['weekend: 0', 'weekend:0'], hint: 'Is 3 equal to 6 or to 7?', explain: 'Both tests are false, so || gives 0.' },
  }),

  L({
    id: 'm3-logic.4', title: 'Logical NOT',
    summary: '!x flips truth: any non-zero value becomes 0, and 0 becomes 1.',
    prerequisites: ['m3-logic.3'],
    intro: [
      'The **logical NOT** operator `!` is a switch that flips truth. **NOT of 0 is 1, and NOT of any non-zero value is 0.** So `!5` is 0 and `!(3 > 4)` is 1.',
      '`!` is a **unary operator**: it takes one operand. It binds tighter than every comparison and than `&&` and `||`. So `!x == 5` means `(!x) == 5`, which is almost never what you meant. Wrap the part to negate: `!(x == 5)`, or just write `x != 5`.',
      'Two NOTs turn any value into 0 or 1: `!!7` is `!0`, which is 1. Code uses this to squeeze a value down to a clean true or false.',
    ],
    terms: [
      { term: '! (logical NOT)', meaning: 'Gives 1 if its operand is 0, and 0 if its operand is non-zero.' },
      { term: 'Unary operator', meaning: 'An operator with one operand, such as !.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int up = 1;\n    int errors = 0;\n    printf("!up: %d\\n", !up);\n    printf("!errors: %d\\n", !errors);\n    printf("!7: %d\\n", !7);\n    printf("!!7: %d\\n", !!7);\n    int ok = up && !errors;     // up, and no errors\n    printf("ok: %d\\n", ok);\n    return 0;\n}\n`, note: 'The printf lines are the output shell. ! flips truth: !up is 0 because up is 1, and !errors is 1 because errors is 0. !!7 flips twice and gives 1, not 7. The ok line combines ! with && from m3-logic.2.' },
    internals: [
      '**Same as == 0.** For an int x, `!x` gives the same value as `x == 0`, and gcc compiles it the same way.',
      '**Compare and set.** The CPU compares x with 0, then sets a byte to 1 if they are equal and 0 if not.',
      '**Result.** The result of `!` is **always an int, 0 or 1**, whatever value it was given.',
    ],
    experiments: [
      'Example 1: `printf("%d %d\\n", !0, !1);` prints `1 0`. NOT turns false into true and true into false.',
      'Example 2: `int n = -3;` then `printf("%d\\n", !n);` prints `0`. -3 is non-zero, so it is true, and NOT true is 0.',
      'Example 3: `int a = 4, b = 9;` then `printf("%d\\n", !(a > b));` prints `1`. a > b is 0, and !0 is 1. The parentheses make ! apply to the whole comparison.',
    ],
    debug: { brief: 'count is 3, so "count is not 5" should print 1. It prints 0. Step it.', code: `#include <stdio.h>\n\nint main(void) {\n    int count = 3;\n    int not_five = !count == 5;\n    printf("not five: %d\\n", not_five);\n    return 0;\n}\n`, hint: '! binds tighter than ==. Which part does ! apply to?', rootCause: 'The line groups as (!count) == 5. !3 is 0, and 0 == 5 is 0. gcc -Wall warns "logical not is only applied to the left hand side of comparison".', fix: 'int not_five = !(count == 5); or, simpler, int not_five = count != 5;' },
    quiz: [
      { q: 'What does `printf("%d\\n", !(5 > 2));` print?', options: ['0', '1', '-1', '3'], answer: 0, explain: '5 > 2 is 1, and !1 is 0.' },
      { q: 'What does `printf("%d\\n", !!42);` print?', options: ['1', '42', '0', '-42'], answer: 0, explain: '!42 is 0 (42 is true), and !0 is 1.' },
      { q: 'How does C group `!x == 5`?', options: ['(!x) == 5', '!(x == 5)', 'x != 5', 'It does not compile'], answer: 0, explain: '! binds tighter than ==, so it applies only to x. gcc -Wall warns about this.' },
      { q: 'What does this print?', code: `int up = 1, errors = 2;\nprintf("%d\\n", up && !errors);`, options: ['0', '1', '2', '-1'], answer: 0, explain: 'errors is non-zero, so !errors is 0, and 1 && 0 is 0.' },
    ],
    practical: { task: 'What is the value of !(3 == 3) ?', accept: ['0'], hint: '3 == 3 is 1.', explain: '!1 is 0.' },
  }),
];
