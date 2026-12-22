import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-arith split into 6 one-idea lessons. Part 1 is taught straight after m3-vars.4, so every part uses
// only int variables and the printf("label: %d\n", value) output shell.
export const parts: Lesson[] = [
  L({
    id: 'm3-arith.1', title: 'Addition',
    summary: '+ adds two values. The sum can be printed or stored in a variable.',
    prerequisites: ['m3-vars.4'],
    intro: [
      'An **operator** is a symbol that computes a value. Each value it works on is an **operand**. In `apples + pears`, the `+` is the operator, apples and pears are its operands, and the result is their sum.',
      'A sum is an **expression**: something C works out to a value. It can go anywhere a value can. Store it with `int fruit = apples + pears;`, or pass it straight to printf: `printf("%d\\n", fruit + 3);`.',
      '**Computing a sum never changes the operands.** `fruit + 3` leaves fruit as it was. Only an assignment, such as `fruit = fruit + 10;`, stores a new value.',
    ],
    terms: [
      { term: 'Operator', meaning: 'A symbol that computes a value from its operands, such as +.' },
      { term: 'Operand', meaning: 'A value an operator works on: in a + b, the operands are a and b.' },
      { term: 'Expression', meaning: 'Anything C works out to a value: 12, apples, apples + pears.' },
    ],
    lab: { id: 'cpu', caption: 'What does the processor do for n = n + 5? Step through the machine instructions gcc produced, one micro-step at a time.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int apples = 12;\n    int pears = 5;\n    int fruit = apples + pears;       // 17\n    printf("fruit: %d\\n", fruit);\n    printf("plus 3: %d\\n", fruit + 3);\n    fruit = fruit + 10;               // read 17, add 10, store 27\n    printf("fruit: %d\\n", fruit);\n    return 0;\n}\n`, note: 'The printf lines are the output shell from m3-vars. The new idea is +: step and watch fruit in the Variables panel. The second printf prints fruit + 3 (20) without changing fruit, which is still 17 until the assignment stores 27.' },
    internals: [
      '**Compile.** On x86-64 the CPU adds with the `add` instruction. Without optimization, gcc compiles `n = n + 5;` for an int n in main\'s stack frame to a single instruction: `add DWORD PTR -4[rbp], 5`.',
      '**Read, add, write.** That one instruction reads n from memory, adds 5 and writes the result back to the same place.',
      '**Limit.** An int holds at most 2147483647 on x86-64 Linux with gcc. A sum past that is signed overflow, which is undefined behaviour (m3-overflow covers it). Everyday sums are far from the limit.',
    ],
    experiments: [
      'Example 1: `printf("%d\\n", 3 + 4);` prints `7`. The sum is worked out first, so printf receives the value 7.',
      'Example 2: `int a = 2;` then `int b = a + a + a;` gives b the value 6. Several + in a row add from left to right.',
      'Example 3: `printf("1 + 1\\n");` prints `1 + 1`, not 2. Inside the quotes it is only text. Arithmetic happens in the arguments, never in the format string.',
      'Change pears to 8 and run. Which output lines change?',
    ],
    debug: { brief: 'The program should print `total: 15`, but it prints `total: 10`. gcc -Wall also warns about line 5.', code: `#include <stdio.h>\n\nint main(void) {\n    int total = 10;\n    total + 5;\n    printf("total: %d\\n", total);\n    return 0;\n}\n`, hint: 'Where does the result of total + 5 go?', rootCause: 'total + 5 computes 15, but nothing stores it, so the result is thrown away and total stays 10. gcc -Wall warns "statement with no effect [-Wunused-value]".', fix: 'total = total + 5;' },
    quiz: [
      { q: 'What does this print?', code: `int a = 2;\na + 5;\nprintf("%d\\n", a);`, options: ['2', '7', '5', 'It does not compile'], answer: 0, explain: 'a + 5 is computed and thrown away; only an assignment changes a. (gcc -Wall warns "statement with no effect".)' },
      { q: 'What does this print?', code: `int x = 4;\nx = x + x;\nprintf("%d\\n", x);`, options: ['8', '4', '16', '44'], answer: 0, explain: 'The right side uses the current x twice: 4 + 4 = 8, which is then stored into x.' },
      { q: 'What does this print?', code: `printf("2 + 2 = %d\\n", 2 + 2);`, options: ['2 + 2 = 4', '4 = 4', '2 + 2 = 2 + 2', '2 + 2 = %d'], answer: 0, explain: 'The text inside the quotes is printed as written; the argument 2 + 2 is computed to 4 and replaces %d.' },
    ],
    practical: { task: 'Change pears to 8 and run. What does the first line print?', accept: ['fruit: 20', 'fruit:20'], hint: 'fruit = apples + pears, with apples still 12.', explain: '12 + 8 = 20.' },
  }),

  L({
    id: 'm3-arith.2', title: 'Subtraction',
    summary: '- subtracts, and the result can be negative. A chain of - is worked out from left to right.',
    prerequisites: ['m3-arith.1'],
    intro: [
      '`-` subtracts the right operand from the left: `stock - sold`. An int can be negative, so `sold - stock` is negative when sold is the smaller one.',
      'A chain of `-` groups **from left to right**. `20 - 5 - 3` is `(20 - 5) - 3`, which is 12. It is not `20 - (5 - 3)`. This grouping direction is called **associativity**. Write **parentheses** when you want the other grouping.',
      'A `-` with only one operand, as in `-temp`, is **unary minus**. It flips the sign.',
    ],
    terms: [
      { term: 'Associativity', meaning: 'The grouping direction for operators of the same kind: a - b - c is (a - b) - c.' },
      { term: 'Unary minus', meaning: '- with one operand: -x is x with its sign flipped.' },
      { term: 'Parentheses', meaning: '( ) around part of an expression: that part is worked out first.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int stock = 20;\n    int sold = 7;\n    printf("left: %d\\n", stock - sold);        // 13\n    printf("short: %d\\n", sold - stock);       // -13\n    printf("chain: %d\\n", 20 - 5 - 3);         // (20 - 5) - 3\n    printf("grouped: %d\\n", 20 - (5 - 3));     // 20 - 2\n    int temp = -4;\n    printf("flipped: %d\\n", -temp);            // unary minus\n    return 0;\n}\n`, note: 'The printf lines are the output shell; the new idea is -. Compare the chain and grouped lines: the same numbers give 12 and 18, because parentheses change which subtraction happens first.' },
    internals: [
      '**Compile.** On x86-64, subtraction is the `sub` instruction and unary minus is `neg`.',
      '**Store.** A negative int is stored in two\'s complement form (m1-twos). That is why one `sub` instruction handles positive and negative values alike.',
      '**Limit.** A difference below −2147483648, the smallest int on x86-64 Linux with gcc, is signed overflow: undefined behaviour, just as for a sum.',
    ],
    experiments: [
      'Example 1: `printf("%d\\n", 3 - 8);` prints `-5`. An int result can be negative.',
      'Example 2: `printf("%d\\n", 10 - 4 - 3);` prints `3`: (10 − 4) − 3. With parentheses, `10 - (4 - 3)` prints `9`.',
      'Example 3: `printf("%d\\n", 0 - -2);` prints `2`. The second - is unary minus on 2, and subtracting −2 is the same as adding 2.',
      'Swap the values of stock and sold and run. Which lines change sign?',
    ],
    debug: { brief: 'A box holds 10 items. 3 are taken out, but 2 of those are put back, so 9 should remain. The program prints `left: 5`.', code: `#include <stdio.h>\n\nint main(void) {\n    int start = 10, taken = 3, returned = 2;\n    int left = start - taken - returned;\n    printf("left: %d\\n", left);\n    return 0;\n}\n`, hint: 'Should returned be added or subtracted? Work out the chain from left to right.', rootCause: 'start - taken - returned is (10 − 3) − 2 = 5: it subtracts the returned items instead of adding them back. The intended grouping is start − (taken − returned).', fix: 'int left = start - (taken - returned); (or start - taken + returned), which gives 9.' },
    quiz: [
      { q: 'What does this print?', code: `printf("%d\\n", 10 - 4 - 3);`, options: ['3', '9', '-3', '17'], answer: 0, explain: '- groups from left to right: (10 − 4) − 3 = 3.' },
      { q: 'What does this print?', code: `int a = 3, b = 8;\nprintf("%d\\n", a - b);`, options: ['-5', '5', '11', '0'], answer: 0, explain: '3 − 8 = −5; int values can be negative.' },
      { q: 'What does this print?', code: `int x = 5;\nx = -x;\nprintf("%d\\n", x);`, options: ['-5', '5', '0', '-10'], answer: 0, explain: 'Unary minus flips the sign of 5, and the result is stored back into x.' },
    ],
    practical: { task: 'What is 7 - 10 in C (int)?', accept: ['-3'], hint: 'The result is below zero.', explain: '7 − 10 = −3.' },
  }),

  L({
    id: 'm3-arith.3', title: 'Multiplication',
    summary: '* multiplies. It is worked out before + and - unless parentheses say otherwise.',
    prerequisites: ['m3-arith.2'],
    intro: [
      '`*` multiplies: `boxes * per_box`. C uses `*`, not × or x.',
      '`*` has higher **precedence** than `+` and `-`, so in a mixed expression the multiplications happen first. `2 + 3 * 4` is `2 + 12`, which is 14. It is the same rule as school arithmetic.',
      '**Parentheses beat precedence**: `(2 + 3) * 4` is 20. When you mix operators and are not sure, add parentheses. They cost nothing.',
    ],
    terms: [
      { term: 'Precedence', meaning: 'Which operators are worked out first in a mixed expression. * comes before + and -.' },
      { term: '*', meaning: 'The multiplication operator.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int boxes = 4;\n    int per_box = 6;\n    printf("items: %d\\n", boxes * per_box);    // 24\n    printf("a: %d\\n", 2 + 3 * 4);               // 2 + 12\n    printf("b: %d\\n", (2 + 3) * 4);             // 5 * 4\n    printf("c: %d\\n", 10 - 2 * 3);              // 10 - 6\n    return 0;\n}\n`, note: 'The printf lines are the output shell; the new idea is * and its precedence. Lines a and b use the same numbers and give 14 and 20: only the parentheses differ.' },
    internals: [
      '**Compile.** On x86-64, int multiplication uses the `imul` instruction.',
      '**Shortcut.** Multiplying by a power of two, such as 8, is often compiled to a shift instead, which is cheaper.',
      '**Limit.** Products grow fast: 100000 * 100000 does not fit in an int on x86-64 Linux with gcc. That is signed overflow, undefined behaviour. With constants, gcc warns "integer overflow in expression of type \'int\'".',
    ],
    experiments: [
      'Example 1: `printf("%d\\n", 2 * 3 + 4 * 5);` prints `26`. Both products come first: 6 + 20.',
      'Example 2: `printf("%d\\n", 1 + 2 * 3);` prints `7`. `printf("%d\\n", (1 + 2) * 3);` prints `9`.',
      'Example 3: `int side = 5;` then `printf("%d\\n", side * side);` prints `25`. Both operands can be the same variable.',
      'Remove the parentheses from line b and run. Which value does it print now?',
    ],
    debug: { brief: '3 gifts cost 4 each, plus 2 each for wrapping. The total should be 18, but the program prints `cost: 14`.', code: `#include <stdio.h>\n\nint main(void) {\n    int gifts = 3, price = 4, wrap = 2;\n    int cost = gifts * price + wrap;\n    printf("cost: %d\\n", cost);\n    return 0;\n}\n`, hint: 'Which operation happens first?', rootCause: '* is worked out before +, so the expression is (3 × 4) + 2 = 14: the wrapping is counted once, not once per gift.', fix: 'int cost = gifts * (price + wrap); which gives 3 × 6 = 18.' },
    quiz: [
      { q: 'What does this print?', code: `printf("%d\\n", 2 + 3 * 4);`, options: ['14', '20', '24', '9'], answer: 0, explain: '* has higher precedence: 2 + 12 = 14.' },
      { q: 'What does this print?', code: `printf("%d\\n", (2 + 3) * 4);`, options: ['20', '14', '24', '9'], answer: 0, explain: 'Parentheses are worked out first: 5 × 4 = 20.' },
      { q: 'What does this print?', code: `printf("%d\\n", 10 - 2 * 3);`, options: ['4', '24', '6', '-4'], answer: 0, explain: '2 × 3 = 6 first, then 10 − 6 = 4.' },
      { q: 'What does this print?', code: `printf("%d\\n", 2 * 3 + 4 * 5);`, options: ['26', '50', '70', '46'], answer: 0, explain: 'Both products first: 6 + 20 = 26.' },
    ],
    practical: { task: 'What is 1 + 2 * 3 in C?', accept: ['7'], hint: 'Multiplication first.', explain: '2 × 3 = 6, then 1 + 6 = 7.' },
  }),

  L({
    id: 'm3-arith.4', title: 'Integer division',
    summary: '/ on two ints drops the fraction, cutting toward zero: 7 / 2 is 3 and -7 / 2 is -3.',
    prerequisites: ['m3-arith.3'],
    intro: [
      '`/` divides, and its result is the **quotient**. When both operands are integers, the quotient is an integer too and the fraction is thrown away. This is **integer division**. `17 / 5` is 3, and `1 / 2` is 0.',
      'The rule is **truncation toward zero**: the fraction is cut off, never rounded. `7 / 2` is 3, not 4. `-7 / 2` is −3, not −4.',
      '`/` has the same precedence as `*`, and a chain of them goes from left to right. So `9 / 4 * 4` is `(9 / 4) * 4` = 2 × 4 = 8, not 9. **Multiply first to keep precision**: `30 * 100 / 120` is 25, but `30 / 120 * 100` is 0.',
      'Dividing by zero is an error in C: the result is undefined.',
    ],
    terms: [
      { term: 'Integer division', meaning: 'Division of two integers: the result keeps the whole-number part and drops the fraction.' },
      { term: 'Quotient', meaning: 'The result of a division.' },
      { term: 'Truncation toward zero', meaning: 'Dropping the fractional part: 3.4 becomes 3, and −3.4 becomes −3.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int cookies = 17;\n    int kids = 5;\n    printf("each: %d\\n", cookies / kids);       // 3, not 3.4\n    printf("7 / 2 = %d\\n", 7 / 2);              // 3\n    printf("-7 / 2 = %d\\n", -7 / 2);            // -3, toward zero\n    printf("9 / 4 * 4 = %d\\n", 9 / 4 * 4);      // (9 / 4) * 4\n    printf("percent: %d\\n", 30 * 100 / 120);    // multiply first\n    return 0;\n}\n`, note: 'The printf lines are the output shell; the new idea is /. Every result is a whole number: 17 / 5 is 3, and the 2 cookies left over are lost (m3-arith.5 shows how to get them).' },
    internals: [
      '**Divide.** On x86-64, signed int division uses the `idiv` instruction. One `idiv` produces the quotient and the remainder together.',
      '**Fault.** Dividing by zero is undefined behaviour in C. On x86-64 Linux, `idiv` raises a divide-error exception, and the kernel sends the process the signal SIGFPE, which kills it. The shell prints "Floating point exception", even though no floating point is involved.',
      '**Optimize.** Details (optional): compilers replace division by a constant with a faster multiply-and-shift sequence, visible with gcc -O2 -S (Module 4).',
    ],
    experiments: [
      'Example 1: `printf("%d\\n", 1 / 2);` prints `0`. One half has no whole part.',
      'Example 2: `printf("%d %d\\n", 7 / 2, -7 / 2);` prints `3 -3`. Both are cut toward zero.',
      'Example 3: `int a = 3, b = 4;` then `printf("%d\\n", (a + b) / 2);` prints `3`. The average is 3.5, and integer division drops the .5.',
      'Set kids to 0 and step. What happens at the division?',
    ],
    debug: { brief: '30 of 120 MB are used, which is 25%. The program prints `used: 0%`.', code: `#include <stdio.h>\n\nint main(void) {\n    int used = 30, total = 120;\n    int percent = used / total * 100;\n    printf("used: %d%%\\n", percent);\n    return 0;\n}\n`, hint: 'Work out used / total first, with integers.', rootCause: '/ and * group from left to right, so used / total runs first: 30 / 120 is 0 in integer division, and 0 * 100 is 0.', fix: 'Multiply first: int percent = used * 100 / total; gives 3000 / 120 = 25.' },
    quiz: [
      { q: 'What is 9 / 4 * 4 in C (int)?', options: ['8', '9', '9.0', '4'], answer: 0, explain: '9 / 4 = 2 (fraction dropped), then 2 × 4 = 8.' },
      { q: 'What does this print?', code: `int a = 7, b = 2;\nprintf("%d %d\\n", a / b, -a / b);`, options: ['3 -3', '3.5 -3.5', '3 -4', '4 -3'], answer: 0, explain: 'Integer division truncates toward zero: 3.5 becomes 3 and −3.5 becomes −3. It does not round down to −4.' },
      { q: 'What does this print?', code: `printf("%d\\n", 1 / 2);`, options: ['0', '0.5', '1', '2'], answer: 0, explain: 'Both operands are ints, so the result is the whole part of 0.5: 0.' },
      { q: 'What happens here?', code: `int a = 7, b = 0;\nprintf("%d\\n", a / b);`, options: ['Undefined behaviour; on x86-64 Linux the program is killed by SIGFPE', 'It prints 0', 'It prints 7', 'It does not compile'], answer: 0, explain: 'Division by zero is undefined. It compiles, but on x86-64 Linux the idiv instruction faults and the kernel sends SIGFPE.' },
    ],
    practical: { task: 'What is 23 / 7 in C (int)?', accept: ['3'], hint: '7 × 3 = 21.', explain: '23 / 7 is 3.28…, and integer division keeps only 3.' },
  }),

  L({
    id: 'm3-arith.5', title: 'Remainder',
    summary: '% gives what is left over after integer division: 17 % 5 is 2.',
    prerequisites: ['m3-arith.4'],
    intro: [
      'The **remainder** operator `%` gives what is left after integer division. `17 % 5` is 2, because 17 = 3 × 5 + 2. `/` answers "how many whole times?" and `%` answers "what is left?".',
      'Common uses: `n % 2` is 0 when n is even and 1 when a positive n is odd: the standard even / odd test. `n % 10` is the last decimal digit of a positive n. `seconds % 60` is the seconds left after the whole minutes.',
      '**The result takes the sign of the left operand**: `-7 % 2` is −1 and `7 % -2` is 1. % works only on integers and has the same precedence as * and /. `x % 0` is undefined, like division by zero.',
      'In a printf format string, `%` starts a specifier. To print the % character itself, write `%%`: `printf("17 %% 5 = %d\\n", 17 % 5);`.',
    ],
    terms: [
      { term: 'Remainder (%)', meaning: 'What is left after integer division: a % b.' },
      { term: 'Even / odd', meaning: 'n is even when n % 2 is 0, odd otherwise.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int cookies = 17;\n    int kids = 5;\n    printf("each: %d\\n", cookies / kids);         // 3\n    printf("left over: %d\\n", cookies % kids);    // 2\n    printf("last digit: %d\\n", 1234 % 10);        // 4\n    printf("-7 %% 2 = %d\\n", -7 % 2);             // sign of the left operand\n    printf("7 %% -2 = %d\\n", 7 % -2);\n    return 0;\n}\n`, note: 'The printf lines are the output shell; %% in them prints a % sign. The new idea is the % operator: the cookies example from m3-arith.4 now also shows the 2 cookies that were left over.' },
    internals: [
      '**Rule.** C defines % so that (a / b) * b + a % b equals a. Because / truncates toward zero, the remainder takes the sign of a: (−7 / 2) * 2 + (−7 % 2) = −6 + −1 = −7.',
      '**Divide once.** On x86-64 the same `idiv` instruction that gives the quotient also gives the remainder. So a / b and a % b side by side can share one division.',
      '**Type check.** Using % on a double is a compile error: "invalid operands to binary %". fmod from <math.h> does that job.',
    ],
    experiments: [
      'Example 1: `printf("%d\\n", 23 % 7);` prints `2`, because 23 = 3 × 7 + 2.',
      'Example 2: `printf("%d %d\\n", 10 % 2, 7 % 2);` prints `0 1`: 10 is even, 7 is odd.',
      'Example 3: `printf("%d\\n", 4 % 7);` prints `4`. 7 goes into 4 zero times, so all of the 4 is left over.',
      'Print 1234 % 100 and 1234 / 10 % 10. Which digits do you get?',
    ],
    debug: { brief: '135 seconds is 2 min 15 s, but the program prints `2 min 2 s`.', code: `#include <stdio.h>\n\nint main(void) {\n    int total = 135;\n    int mins = total / 60;\n    int secs = total / 60;\n    printf("%d min %d s\\n", mins, secs);\n    return 0;\n}\n`, hint: 'Which operator gives what is left after the whole minutes?', rootCause: 'secs is computed with / instead of %, so it repeats the number of whole minutes, 2. The seconds left over are 135 % 60 = 15.', fix: 'int secs = total % 60;' },
    quiz: [
      { q: 'What is 23 % 7?', options: ['2', '3', '21', '0'], answer: 0, explain: '23 = 3 × 7 + 2; % gives the 2. (3 is 23 / 7.)' },
      { q: 'What does this print?', code: `printf("%d\\n", -7 % 3);`, options: ['-1', '2', '1', '-2'], answer: 0, explain: '−7 / 3 is −2 (toward zero), and −7 − (−2 × 3) = −1. The remainder takes the sign of the left operand.' },
      { q: 'What does this print?', code: `printf("%d\\n", 4 % 7);`, options: ['4', '0', '7', '3'], answer: 0, explain: '4 / 7 is 0, so the whole 4 is left over.' },
      { q: 'For a positive int n, which expression gives its last decimal digit?', options: ['n % 10', 'n / 10', 'n * 10', 'n - 10'], answer: 0, explain: 'n % 10 is what is left after removing whole tens. n / 10 removes the last digit instead.' },
    ],
    practical: { task: 'What is 29 % 6 ?', accept: ['5'], hint: '6 × 4 = 24.', explain: '29 − 24 = 5.' },
  }),

  L({
    id: 'm3-arith.6', title: 'Compound assignment',
    summary: 'x += 5 is short for x = x + 5. The same goes for -=, *=, /= and %=.',
    prerequisites: ['m3-arith.5'],
    intro: [
      'Updating a variable from its own value is so common that C has a short form. **Compound assignment** puts an operator in front of `=`: `total += 5;` means `total = total + 5;`.',
      'It works for every operator so far: `-=`, `*=`, `/=` and `%=`. The bitwise operators, met later, get the same forms.',
      '**The whole right side is worked out first.** `x *= 2 + 1;` means `x = x * (2 + 1)`, not `x = x * 2 + 1`.',
      'The operator goes before the `=`, with no space between them. `x =+ 5;` is a different statement: `x = +5;`, which stores 5. That `+` is **unary plus**, which leaves a value as it is.',
    ],
    terms: [
      { term: 'Compound assignment', meaning: 'An operator combined with =, such as +=: x += 5 means x = x + 5.' },
      { term: 'Unary plus', meaning: '+ with one operand: +5 is just 5.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int total = 10;\n    total += 5;                     // 15\n    printf("total: %d\\n", total);\n    total *= 2;                     // 30\n    printf("total: %d\\n", total);\n    total -= 3;                     // 27\n    printf("total: %d\\n", total);\n    total /= 4;                     // 6\n    printf("total: %d\\n", total);\n    total %= 4;                     // 2\n    printf("total: %d\\n", total);\n    return 0;\n}\n`, note: 'The printf lines are the output shell, the same line repeated. The new idea is the five compound assignments: step them and watch total in the Variables panel go 10, 15, 30, 27, 6, 2.' },
    internals: [
      '**Same code.** For a plain variable, x += 5 and x = x + 5 do the same thing, and gcc produces the same machine code for both.',
      '**One evaluation.** The one difference in C: the left side of a compound assignment is evaluated only once. For a simple variable that changes nothing. It matters when the left side does work of its own, as with arrays later.',
    ],
    experiments: [
      'Example 1: `int x = 10;` then `x -= 4;` then `printf("%d\\n", x);` prints `6`.',
      'Example 2: `int x = 20;` then `x /= 3;` then `printf("%d\\n", x);` prints `6`. /= uses integer division, so the fraction is dropped.',
      'Example 3: `int x = 3;` then `x *= 2 + 1;` makes x 9. The right side, 2 + 1 = 3, is worked out first.',
      'Change total += 5; to total =+ 5; and step. What is total after that line?',
    ],
    debug: { brief: 'The score starts at 10 and should go up by 5 to `score: 15`, but the program prints `score: 5`. gcc gives no warning.', code: `#include <stdio.h>\n\nint main(void) {\n    int score = 10;\n    score =+ 5;\n    printf("score: %d\\n", score);\n    return 0;\n}\n`, hint: 'Read line 5 as = followed by +5.', rootCause: '=+ is not an operator. C reads score =+ 5; as score = +5;, an ordinary assignment of the value +5, so the 10 is overwritten. It is valid code, so gcc compiles it without a warning.', fix: 'score += 5; (the operator comes before the =).' },
    quiz: [
      { q: 'What is x afterwards?', code: `int x = 10;\nx %= 4;`, options: ['2', '2.5', '0', '4'], answer: 0, explain: 'x = x % 4 = 10 % 4 = 2.' },
      { q: 'What is x afterwards?', code: `int x = 3;\nx *= 2 + 1;`, options: ['9', '7', '6', '3'], answer: 0, explain: 'The right side is worked out first: x = 3 * (2 + 1) = 9.' },
      { q: 'What is x afterwards?', code: `int x = 10;\nx =+ 5;`, options: ['5', '15', '10', 'It does not compile'], answer: 0, explain: 'x =+ 5 is x = +5, a plain assignment of 5.' },
      { q: 'Which statement means `n = n - 2;`?', options: ['n -= 2;', 'n =- 2;', 'n - 2;', 'n == n - 2;'], answer: 0, explain: '-= subtracts and stores. n =- 2; stores −2, and n - 2; computes a value and throws it away.' },
    ],
    practical: { task: 'Run the program. What does the last line print?', accept: ['total: 2', 'total:2'], hint: 'total is 6 just before total %= 4;.', explain: '6 % 4 = 2.' },
  }),
];
