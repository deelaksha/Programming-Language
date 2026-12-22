import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 2, status: 'ready' });

// m2-adders split into 2 parts. These come before the C course: each part is built around the parent's
// 'adder' lab; the C program models the gate equations and is only for watching, and its note says so.
export const m2AddersParts: Lesson[] = [
  L({
    id: 'm2-adders.1', title: 'Half adder',
    summary: 'A half adder adds two bits. The sum is A XOR B; the carry is A AND B.',
    prerequisites: ['m2-transistors', 'm1-arith'],
    intro: [
      'In Module 1 you added binary numbers column by column, carrying as you went. Hardware does the same, with one small circuit per column. The simplest one adds just two bits.',
      'Two bits A and B add up to 0, 1 or 2. That needs two output bits: a **sum bit** that stays in this column and a **carry** for the next column. 0 + 0 = 00, 0 + 1 = 01, 1 + 0 = 01, 1 + 1 = 10 (sum 0, carry 1).',
      'Read the two output columns. The sum is 1 when the inputs differ: that is XOR. The carry is 1 only when both are 1: that is AND. So **a half adder is one XOR gate (sum) and one AND gate (carry)**.',
      'It is "half" because it has no input for a carry from the column to its right. That makes it fit the lowest column only.',
    ],
    terms: [
      { term: 'Half adder', meaning: 'A circuit that adds two bits: sum = A XOR B, carry = A AND B.' },
      { term: 'Sum bit', meaning: 'The result bit that stays in this column.' },
      { term: 'Carry', meaning: 'The bit passed to the column on the left when a column adds up to 2 or more.' },
    ],
    lab: { id: 'adder', caption: 'Set a = 1 and b = 1, then step one column. Column 0 never receives a carry, so it works as a half adder: 1 + 1 gives sum 0 and carry 1. Try a = 0, b = 1 and a = 0, b = 0 too, and read only column 0.' },
    program: { code: `#include <stdio.h>\n\n// A half adder: two input bits -> sum and carry\nint ha_sum(int a, int b)   { return a ^ b; }   // XOR gate\nint ha_carry(int a, int b) { return a & b; }   // AND gate\n\nint main(void) {\n    printf("a b | carry sum\\n");\n    for (int a = 0; a <= 1; a++) {\n        for (int b = 0; b <= 1; b++) {\n            printf("%d %d |   %d    %d\\n", a, b, ha_carry(a, b), ha_sum(a, b));\n        }\n    }\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just run it and read the table. Each row is one input pair. Read "carry sum" together as a 2-bit binary number: it is a + b. Only the last row, 1 + 1, produces a carry.' },
    internals: [
      '**Gates.** In CMOS, AND is a NAND plus an inverter (6 transistors). XOR is larger; one common way builds it from 4 NAND gates. A half adder is a few dozen transistors at most.',
      '**In parallel.** The XOR and AND outputs are computed at the same time, side by side. Neither waits for the other.',
      '**Next.** The half adder is a building block: the next part makes a full adder from two half adders and an OR gate.',
    ],
    experiments: [
      'Example 1: A = 0, B = 1. Sum = 0 XOR 1 = 1, carry = 0 AND 1 = 0. 0 + 1 = 01.',
      'Example 2: A = 1, B = 1. Sum = 1 XOR 1 = 0, carry = 1 AND 1 = 1. 1 + 1 = 10 in binary, which is 2.',
      'Example 3: add the lowest bits of 3 (11) and 1 (01). Both are 1, so the half adder gives sum 0 and carry 1. That carry must enter the next column, which needs a circuit with a carry input.',
      'In the lab, try a = 1, b = 1, then a = 3, b = 1. Compare column 0 in both.',
    ],
    debug: { brief: 'Someone builds a half adder with an OR gate for the sum instead of XOR. Three rows of the table are right; one is wrong. Which one, and why?', hint: 'Where do OR and XOR differ?', rootCause: 'OR and XOR differ only when both inputs are 1: 1 OR 1 = 1, but 1 XOR 1 = 0. So 1 + 1 gives sum 1 and carry 1, which is 11 = 3, not 10 = 2.', fix: 'Use XOR for the sum: it is 1 only when exactly one input is 1.' },
    quiz: [
      { q: 'A half adder gets A = 1, B = 1. What are sum and carry?', options: ['sum 0, carry 1', 'sum 1, carry 1', 'sum 1, carry 0', 'sum 0, carry 0'], answer: 0, explain: '1 + 1 = 10₂: sum = 1 XOR 1 = 0, carry = 1 AND 1 = 1.' },
      { q: 'Which gate produces the half adder\'s carry?', options: ['AND', 'OR', 'XOR', 'NOT'], answer: 0, explain: 'The carry is 1 only when both inputs are 1.' },
      { q: 'Which gate produces the half adder\'s sum?', options: ['XOR', 'AND', 'OR', 'NAND'], answer: 0, explain: 'The sum is 1 when exactly one input is 1, which is XOR.' },
      { q: 'Why is it called a HALF adder?', options: ['It has no input for a carry from the column to its right', 'It adds only half of a byte', 'It produces only the sum, not the carry', 'It uses half as many gates as a NAND'], answer: 0, explain: 'A full adder also takes a carry-in; the half adder cannot.' },
    ],
    practical: { task: 'Half adder with A = 0, B = 1. Type the carry and the sum as two digits (carry first).', accept: ['01', '0 1', '0,1'], hint: '0 + 1 = 1.', explain: 'carry = 0 AND 1 = 0, sum = 0 XOR 1 = 1: 01.' },
  }),

  L({
    id: 'm2-adders.2', title: 'Full adder',
    summary: 'A full adder adds two bits plus a carry-in. Chain one per bit and you get a ripple-carry adder.',
    prerequisites: ['m2-adders.1'],
    intro: [
      'Every column except the lowest can receive a carry from its right. A **full adder** adds three bits: A, B and the **carry-in** (Cin). The total is 0 to 3, so two output bits still hold it: **sum** and **carry-out** (Cout).',
      'Two rules cover the whole truth table. **Sum is 1 when an odd number of inputs are 1; carry-out is 1 when at least two are 1.** As gates: sum = A XOR B XOR Cin, Cout = (A AND B) OR (Cin AND (A XOR B)).',
      'It is two half adders. The first adds A and B; the second adds that sum to Cin. If either one produces a carry, an OR gate passes it on as Cout.',
      'To add two 8-bit numbers, line up 8 full adders, one per column, and wire each carry-out to the next column\'s carry-in. That is a **ripple-carry adder**: the carry ripples from bit 0 up to the top bit. Faster designs use **carry-lookahead** instead.',
    ],
    terms: [
      { term: 'Full adder', meaning: 'Adds two bits plus a carry-in, giving a sum bit and a carry-out.' },
      { term: 'Carry-in / carry-out', meaning: 'The carry arriving from the column to the right / passed to the column to the left.' },
      { term: 'Ripple-carry adder', meaning: 'N full adders chained through their carries to add N-bit numbers.' },
      { term: 'Carry-lookahead', meaning: 'A faster adder design that works out the carries in parallel instead of waiting for them to ripple.' },
    ],
    lab: { id: 'adder', caption: 'Each column of this 8-bit adder is one full adder. Step it and watch the carry-out of each column become the carry-in of the next. Press "255 + 1" to see a carry ripple through all 8 columns.' },
    program: { code: `#include <stdio.h>\n\n// Full adder: two bits plus a carry-in -> sum and carry-out\nint fa_sum(int a, int b, int cin)   { return a ^ b ^ cin; }\nint fa_carry(int a, int b, int cin) { return (a & b) | (cin & (a ^ b)); }\n\nint main(void) {\n    int a = 11, b = 6;              // 1011 + 0110, one full adder per bit\n    int carry = 0, result = 0;\n    for (int i = 0; i < 4; i++) {\n        int ai = (a >> i) & 1, bi = (b >> i) & 1;\n        int s = fa_sum(ai, bi, carry);\n        int cout = fa_carry(ai, bi, carry);\n        printf("bit %d: a=%d b=%d cin=%d -> sum=%d cout=%d\\n", i, ai, bi, carry, s, cout);\n        result |= s << i;\n        carry = cout;               // this column's carry-out feeds the next column\n    }\n    printf("4-bit result = %d, carry out = %d, so %d + %d = %d\\n",\n           result, carry, a, b, result + (carry << 4));\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just run it and read the output. Each line is one full adder, from bit 0 upwards. Look at cin on each line: it is the cout of the line above. The 4-bit result is 0001 with a carry out of 1, which together make 10001 = 17.' },
    internals: [
      '**One column.** The sum is the parity of the three inputs (odd count → 1). The carry-out is the **majority** function: 1 when at least two inputs are 1.',
      '**Ripple.** Bit 63 of a 64-bit ripple adder cannot settle until the carry has passed through the 63 full adders below it, so the delay grows with the width. Real processors use **carry-lookahead** or similar designs that work out the carries in parallel; the delay then grows roughly with log₂ of the width.',
      '**Flags and subtraction.** The carry-out of the top bit becomes the CPU\'s **carry flag**: 1 when an unsigned addition did not fit. Subtraction reuses the same adder: A − B = A + (NOT B) + 1 in two\'s complement, so the hardware inverts B and sets the first carry-in to 1.',
    ],
    experiments: [
      'Example 1: A = 1, B = 0, Cin = 1. Two inputs are 1, so 1 + 0 + 1 = 2 = 10: sum 0, carry-out 1.',
      'Example 2: A = 1, B = 1, Cin = 1. 1 + 1 + 1 = 3 = 11: sum 1, carry-out 1. Three inputs are 1 (odd), so the sum is 1; at least two are 1, so there is a carry.',
      'Example 3: 4-bit 15 + 1 (1111 + 0001). Column 0 gives sum 0, carry 1. Every next column gets 1 + 0 + carry 1 and again gives sum 0, carry 1. Result 0000 with carry-out 1: 10000 = 16. The carry rippled through every column.',
      'In the lab, add 255 + 1 and count the columns that produce a carry. This is the worst case for a ripple adder.',
    ],
    debug: { brief: 'A 4-bit adder built from full adders gives 11 + 6 = 9 instead of 17. Its carry-out was wired as A AND B only. Find the column where this first goes wrong.', hint: 'Work through 1011 + 0110 from bit 0. At bit 2, a = 0, b = 1 and the carry-in is 1. What should the carry-out be?', rootCause: 'A AND B is the half-adder carry: it ignores the carry-in. At bit 2, 0 + 1 + 1 = 2 needs carry-out 1, but 0 AND 1 = 0, so the carry is lost and bit 3 and the final carry come out wrong.', fix: 'Use the full-adder carry: (A AND B) OR (Cin AND (A XOR B)).' },
    quiz: [
      { q: 'A full adder gets A = 1, B = 0, Cin = 1. What are sum and carry-out?', options: ['sum 0, carry 1', 'sum 1, carry 0', 'sum 1, carry 1', 'sum 0, carry 0'], answer: 0, explain: '1 + 0 + 1 = 2 = 10₂.' },
      { q: 'How many inputs does a full adder have?', options: ['3', '2', '4', '8'], answer: 0, explain: 'A, B and the carry-in.' },
      { q: 'Why is a 64-bit ripple-carry adder slow?', options: ['The top bit must wait for a carry that may pass through all 63 lower full adders', 'Each full adder needs its own clock cycle', 'XOR gates are slower than AND gates', 'It must convert to decimal first'], answer: 0, explain: 'The delay grows with the number of bits. Carry-lookahead designs fix this.' },
      { q: 'In a ripple-carry adder, where does each column\'s carry-in come from?', options: ['The carry-out of the column to its right', 'The carry-out of the column to its left', 'It is always 0', 'The sum bit of the same column'], answer: 0, explain: 'Carries move from the low bits to the high bits, just like in written addition.' },
    ],
    practical: { task: 'Full adder with A = 1, B = 1, Cin = 1. Type the sum bit and the carry-out as two digits (sum first).', accept: ['11', '1 1', '1,1'], hint: '1 + 1 + 1 = 3.', explain: '3 = 11₂: sum = 1, carry-out = 1.' },
  }),
];
