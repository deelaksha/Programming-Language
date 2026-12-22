import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-precedence split into two one-idea parts.
export const parts: Lesson[] = [
  L({
    id: 'm3-precedence.1', title: 'Precedence',
    summary: 'Precedence decides which operator takes its operands first: a + b * c means a + (b * c).',
    prerequisites: ['m3-logic', 'm1-bitmask'],
    intro: [
      'When one expression mixes operators, C needs a rule for which one grabs its operands first. That rule is **precedence**. An operator with higher precedence **binds tighter**: it takes the operand next to it before a looser operator can. `2 + 3 * 4` means `2 + (3 * 4)`, which is 14, not 20.',
      'From tightest to loosest, for the operators met so far: unary `! ~ -` → `* / %` → `+ -` → `<< >>` → `< <= > >=` → `== !=` → `&` → `^` → `|` → `&&` → `||` → `?:` → `=` and the compound assignments. So `a < b && b < c` does both comparisons first, then combines them with `&&`.',
      'Two rows of that table surprise people. `==` binds tighter than `&`, so `flags & 4 == 4` means `flags & (4 == 4)`. `+` binds tighter than `<<`, so `1 << 2 + 1` means `1 << 3`. **Parentheses always win**: when bit operators meet comparisons or arithmetic, write them.',
    ],
    terms: [
      { term: 'Precedence', meaning: 'The priority of an operator: higher precedence takes its operands first.' },
      { term: 'Operand', meaning: 'A value an operator works on. In b * c the operands are b and c.' },
      { term: 'Binds tighter', meaning: 'Has higher precedence, so it is grouped with its operands first.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    int a = 2, b = 3, c = 4;
    int r1 = a + b * c;            // * first: 2 + (3 * 4)
    int r2 = (a + b) * c;          // parentheses first: (2 + 3) * 4
    int r3 = a < b && b < c;       // both < first, then &&
    int flags = 6;                 // binary 110
    int r4 = (flags & 4) == 4;     // is bit 2 set? these parentheses are needed
    int r5 = 1 << (2 + 1);         // + binds first anyway; the parentheses say so
    printf("%d %d %d %d %d\\n", r1, r2, r3, r4, r5);
    return 0;
}
`, note: 'Step each line and compare the value with the grouping in its comment. r1 and r2 differ only by parentheses: 14 against 20. r4 tests bit 2 of 6 and gives 1, but only because of the parentheses; without them it would be 0 (see the debug challenge). The program prints 14 20 1 1 8.' },
    internals: [
      '**Parse.** Precedence is part of the C grammar. While parsing, the compiler builds a tree from the expression: for a + b * c, the multiplication is a branch under the addition.',
      '**Generate.** Machine code is generated from that tree. Parentheses change the shape of the tree, not the speed of the program.',
      '**Evaluate.** Details (optional): precedence is not the order of evaluation. In f() + g() * h() the grouping is f() + (g() * h()), but C does not say which of the three calls runs first.',
    ],
    experiments: [
      'Example 1: `10 - 2 * 3` is `10 - (2 * 3)`, which is 4. The * binds tighter than -, so it takes 2 and 3 before the subtraction sees them.',
      'Example 2: `7 % 3 + 1` is `(7 % 3) + 1`, which is 2. % sits on the same level as * and /, above +.',
      'Example 3: `x & 1 == 0` is `x & (1 == 0)`, which is `x & 0`: always 0, whatever x is. gcc -Wall warns "suggest parentheses around comparison in operand of \'&\'". To test whether x is even, write `(x & 1) == 0`.',
      'Remove the parentheses from r5 so it reads 1 << 2 + 1. It still prints 8, but gcc -Wall now warns "suggest parentheses around \'+\' inside \'<<\'".',
    ],
    debug: { brief: 'Challenge (compiler warning): flags is 6 (binary 110), so bit 2 is set, but the program prints `bit 2 clear`. gcc -Wall also warns about the if line.', code: `#include <stdio.h>

int main(void) {
    int flags = 6;                 // binary 110: bit 2 is set
    if (flags & 4 == 4)
        printf("bit 2 set\\n");
    else
        printf("bit 2 clear\\n");
    return 0;
}
`, hint: 'Which binds tighter, & or ==?', rootCause: '== has higher precedence than &, so the condition is flags & (4 == 4). 4 == 4 is 1, and 6 & 1 is 0, so the else branch runs. gcc -Wall reports "suggest parentheses around comparison in operand of \'&\' [-Wparentheses]".', fix: 'if ((flags & 4) == 4), or simply if (flags & 4)' },
    quiz: [
      { q: 'What is the value of `2 + 3 * 4`?', options: ['14', '20', '24', '9'], answer: 0, explain: '* binds tighter than +, so it is 2 + (3 * 4) = 2 + 12.' },
      { q: 'What is the value of `1 << 2 + 1`?', options: ['8', '5', '6', '3'], answer: 0, explain: '+ binds tighter than <<, so it is 1 << 3 = 8. (1 << 2) + 1 would be 5.' },
      { q: 'How does C group `x & 1 == 0`?', options: ['x & (1 == 0), which is always 0', '(x & 1) == 0, true when x is even', '(x & 1) == 0, true when x is odd', 'It is a syntax error'], answer: 0, explain: '== binds tighter than &, so 1 == 0 is computed first (0) and x & 0 is always 0. gcc -Wall warns "suggest parentheses around comparison in operand of &". Write (x & 1) == 0.' },
      { q: 'What is the value of r?', code: 'int r = 10 - 4 > 3;', options: ['1', '9', '0', '6'], answer: 0, explain: '- binds tighter than >, so it is (10 - 4) > 3, which is 6 > 3: true, 1. Grouping it as 10 - (4 > 3) would give 9.' },
    ],
    practical: { task: 'Remove the parentheses from r2 so the line reads int r2 = a + b * c; and run it. What value does r2 print?', accept: ['14'], hint: 'Without parentheses, which operator goes first?', explain: '* binds tighter, so r2 is now 2 + (3 * 4) = 14, the same as r1.' },
  }),

  L({
    id: 'm3-precedence.2', title: 'Associativity',
    summary: 'When operators of equal precedence meet, associativity decides the grouping. Most go left to right; assignment goes right to left.',
    prerequisites: ['m3-precedence.1'],
    intro: [
      'Precedence cannot choose between two operators on the same level, such as the two minus signs in `20 - 6 - 4`. **Associativity** decides. The arithmetic, shift, comparison, bitwise and logical operators group **left to right**: `20 - 6 - 4` is `(20 - 6) - 4`, which is 10. Grouped as `20 - (6 - 4)` it would be 18.',
      'Operators on the same level count as equals, even when they differ. `*`, `/` and `%` share a level, so `100 / 10 * 5` is `(100 / 10) * 5` = 50, not `100 / (10 * 5)` = 2. **On one level, the leftmost operator goes first.**',
      'Assignment groups **right to left**. An assignment has a value, the value it stored, so `x = y = 7` means `x = (y = 7)`: y gets 7 first, then x gets that 7. The conditional operator also groups right to left: `a ? b : c ? d : e` is `a ? b : (c ? d : e)`.',
    ],
    terms: [
      { term: 'Associativity', meaning: 'The grouping direction for operators of equal precedence.' },
      { term: 'Left to right', meaning: 'The leftmost operator is grouped first: a - b - c is (a - b) - c.' },
      { term: 'Right to left', meaning: 'The rightmost operator is grouped first: x = y = 7 is x = (y = 7).' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    int r1 = 20 - 6 - 4;           // (20 - 6) - 4
    int r2 = 100 / 10 / 5;         // (100 / 10) / 5
    int r3 = 100 / 10 * 5;         // same level: (100 / 10) * 5
    int r4 = 2 * 7 % 4;            // same level: (2 * 7) % 4
    int x, y;
    x = y = 7;                     // right to left: x = (y = 7)
    printf("%d %d %d %d %d %d\\n", r1, r2, r3, r4, x, y);
    return 0;
}
`, note: 'Each comment shows the grouping C uses. r1 to r4 group left to right; check r3 especially: the division happens before the multiplication because it is further left. On the x = y = 7 line, watch y receive 7 and then x. The program prints 10 2 50 2 7 7.' },
    internals: [
      '**Parse.** Associativity, like precedence, is part of the grammar. For left-to-right operators the parser builds a tree that leans left, so in 20 - 6 - 4 the first subtraction is the inner branch.',
      '**Fold.** For a constant expression like this one, gcc computes the result (10) while compiling and stores only that.',
      '**Store.** x = y = 7 compiles to two stores: 7 into y, then the same value into x. The value of the inner assignment is the value stored in y, converted to the type of x.',
      '**Evaluate.** Details (optional): associativity is not the order of evaluation either. In f() - g() - h() the grouping is (f() - g()) - h(), but the three calls may run in any order.',
    ],
    experiments: [
      'Example 1: `20 - 6 - 4` is 10, because the left subtraction is grouped first. `20 - (6 - 4)` changes the grouping and gives 18.',
      'Example 2: with `int seconds = 7200;`, `seconds / 60 / 60` is `(7200 / 60) / 60` = 2 hours. But `seconds / 60 * 60` is `(7200 / 60) * 60` = 7200: the multiplication undoes the division.',
      'Example 3: `int a, b, c;` then `a = b = c = 0;` sets all three to 0. It groups as `a = (b = (c = 0))`: c is stored first, then b, then a.',
    ],
    debug: { brief: 'The program should convert 7200 seconds to hours and print `hours: 2`, but it prints `hours: 7200`.', code: `#include <stdio.h>

int main(void) {
    int seconds = 7200;
    int hours = seconds / 60 * 60;
    printf("hours: %d\\n", hours);
    return 0;
}
`, hint: '/ and * are on the same level. Which one is grouped first?', rootCause: '/ and * have equal precedence and group left to right, so the expression is (seconds / 60) * 60 = 120 * 60 = 7200. The intent was to divide by 60 * 60. gcc gives no warning: the code is valid, it just means something else.', fix: 'int hours = seconds / (60 * 60); or seconds / 3600;' },
    quiz: [
      { q: 'What is the value of `20 - 6 - 4`?', options: ['10', '18', '2', '22'], answer: 0, explain: '- groups left to right: (20 - 6) - 4 = 14 - 4 = 10.' },
      { q: 'How is `x = y = 7` grouped?', options: ['x = (y = 7): y gets 7, then x gets 7', '(x = y) = 7: x gets the old value of y first', 'Only y gets 7; x is unchanged', 'It does not compile'], answer: 0, explain: 'Assignment groups right to left, and an assignment has the value it stored, so x receives the 7 that was stored in y.' },
      { q: 'What does this print?', code: 'printf("%d\\n", 100 / 10 * 5);', options: ['50', '2', '20', '10'], answer: 0, explain: '/ and * share a level and group left to right: (100 / 10) * 5 = 10 * 5 = 50.' },
      { q: 'What is r?', code: 'int a = 8;\nint r = a / 2 / 2;', options: ['2', '8', '4', '1'], answer: 0, explain: '(8 / 2) / 2 = 4 / 2 = 2. Grouping it as 8 / (2 / 2) would give 8.' },
    ],
    practical: { task: 'Change the r1 line to int r1 = 20 - (6 - 4); and run it. What value does r1 print?', accept: ['18'], hint: 'The parentheses now make the right subtraction happen first.', explain: '6 - 4 = 2 is computed first, then 20 - 2 = 18.' },
  }),
];
