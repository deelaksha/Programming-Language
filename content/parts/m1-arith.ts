import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 1, status: 'ready' });

// m1-arith split into 2 one-idea lessons. These come before the C course: each part is built around
// the parent's adder lab.
export const parts: Lesson[] = [
  L({
    id: 'm1-arith.1', title: 'Adding bits',
    summary: 'Binary numbers are added column by column from the right. Two bits have only four cases.',
    prerequisites: ['m1-conversions'],
    intro: [
      'Binary addition is school addition with only two digits. Each number being added is an **operand**. Line the two up and add one **column** at a time, starting from the right.',
      'Two bits give only four cases: 0 + 0 = 0, 0 + 1 = 1, 1 + 0 = 1, and 1 + 1 = 2. Two is 10 in binary, which does not fit in one column. The next lesson handles that case.',
      'The bit you write under a column is its **sum bit**. In this lesson every column has at most one 1, so **each sum bit is just the 1 from a or b, or 0**: 0101 + 0010 = 0111 (5 + 2 = 7). Check every answer by converting to decimal.',
    ],
    terms: [
      { term: 'Column', meaning: 'One bit position. Column 0 is the rightmost (worth 1), column 1 is worth 2, and so on.' },
      { term: 'Operand', meaning: 'One of the numbers being added. In a + b, a and b are the operands.' },
      { term: 'Sum bit', meaning: 'The bit written under a column as that column\'s result.' },
    ],
    lab: { id: 'adder', caption: 'Set a = 5 (0000 0101) and b = 2 (0000 0010), then press Next step to add one column at a time from b0 on the right. No column has two 1s, so each sum bit is just the 1 from a or b, and the result is 7.' },
    internals: [
      '**Line up.** The CPU adds a fixed number of bits at once, for example 8, 32 or 64. Short numbers are padded with 0s on the left so the columns line up, exactly as on paper.',
      '**One circuit per column.** Each column is handled by a small circuit that looks at one bit of a and one bit of b. A later module builds that circuit from logic gates.',
      '**Sum bit.** The sum bit is 1 when exactly one of the two bits is 1, and 0 when both are 0. When both are 1 the column sum is 2, which needs a carry: the next lesson.',
    ],
    experiments: [
      'Example 1: 0101 + 0010, column by column: 1+0 = 1, 0+1 = 1, 1+0 = 1, 0+0 = 0 → 0111. In decimal, 5 + 2 = 7.',
      'Example 2: 1010 + 0101. Every column has exactly one 1 → 1111. In decimal, 10 + 5 = 15, the largest 4-bit value.',
      'Example 3: 1000 + 0000 → 1000. Adding 0 leaves the other number unchanged, in binary as in decimal (8 + 0 = 8).',
      'In the lab, try a = 48 (0011 0000) and b = 3 (0000 0011). Predict the result before you step.',
    ],
    debug: { brief: 'A student adds 0100 + 0001 and writes 0101 0001 as the answer. Use the lab to find the mistake.', hint: 'Set a = 4 and b = 1. How many bits does the result have?', rootCause: 'The student wrote the two operands side by side instead of adding them column by column. Each column produces one sum bit: 0+0, 1+0, 0+0, 0+1 → 0101 (4 + 1 = 5).', fix: 'Line the numbers up by column, add each column, and write one sum bit under it.' },
    quiz: [
      { q: 'What is 0101 + 0010 in binary?', options: ['0111', '0101', '1010', '0011'], answer: 0, explain: 'No column has two 1s, so each column is copied down: 0111 = 5 + 2 = 7.' },
      { q: 'Which column do you add first?', options: ['The rightmost column (bit 0)', 'The leftmost column', 'The column with the most 1s', 'Any column; the order never matters'], answer: 0, explain: 'You start at the 1s place, as in decimal. Once carries appear (next lesson), the order matters because each column may pass something to the one on its left.' },
      { q: 'What is 1001 + 0110 in binary?', options: ['1111', '1001', '0110', '1110'], answer: 0, explain: 'Every column has exactly one 1, so every sum bit is 1: 9 + 6 = 15.' },
    ],
    practical: { task: 'Compute 1000 + 0011 in binary (4 digits).', accept: ['1011', '0b1011'], hint: 'No column has two 1s.', explain: '8 + 3 = 11 = 1011.' },
  }),

  L({
    id: 'm1-arith.2', title: 'Carrying a bit',
    summary: 'When a column adds up to 2 or 3, write the low bit and carry 1 into the next column.',
    prerequisites: ['m1-arith.1'],
    intro: [
      'When both bits in a column are 1, the column sum is 2, which is 10 in binary. Write 0 and **carry** 1 into the next column on the left, just as 7 + 5 in decimal writes 2 and carries 1.',
      'With a carry, a column can have three 1s to add: a, b and the **carry in** from the right. 1 + 1 + 1 = 3 = 11 in binary: write 1, carry 1. The full rule set: **sum 0 → write 0; sum 1 → write 1; sum 2 → write 0, carry 1; sum 3 → write 1, carry 1.** The 1 a column passes left is its **carry out**.',
      'A carry can travel through several columns, like a row of falling dominoes: 0111 + 0001 = 1000. If the leftmost column also produces a carry, the result needs one more bit than the operands have. In a fixed-width CPU register that extra bit is lost, and the CPU records it in the **carry flag** (CF).',
    ],
    terms: [
      { term: 'Carry', meaning: 'The 1 passed to the next column when a column sum is 2 or 3.' },
      { term: 'Carry in / carry out', meaning: 'The carry a column receives from the right, and the carry it sends to the left.' },
      { term: 'Carry flag (CF)', meaning: 'A CPU bit set when an addition carries out of the top column: the full result did not fit.' },
    ],
    lab: { id: 'adder', caption: 'Press the "255 + 1" button and step column by column. Watch the carry-out row: every column passes a carry to the left, and the carry out of b7 has no column to go into. The 8-bit result is 0. Then try "200 + 100".' },
    internals: [
      '**Full adder.** Each column in the CPU is a full adder: three inputs (a, b, carry in) and two outputs (sum bit, carry out). The sum bit is 1 when an odd number of inputs are 1. The carry out is 1 when at least two of them are 1.',
      '**Ripple.** Chain 8 full adders, each carry out feeding the next column\'s carry in, and you have an 8-bit adder. The carry has to "ripple" from bit 0 to bit 7, so this design is called a ripple-carry adder.',
      '**Flag.** Details (optional): on x86-64 the add instruction sets the carry flag (CF) when there is a carry out of the top bit. For 8 bits, 255 + 1 gives the 8-bit result 0 with CF = 1, and 200 + 100 gives 44 with CF = 1, because 300 − 256 = 44.',
    ],
    experiments: [
      'Example 1: 0001 + 0001. Column 0: 1 + 1 = 10, write 0, carry 1. Column 1: 0 + 0 + carry 1 = 1. Result 0010 (1 + 1 = 2).',
      'Example 2: 1011 + 0110. Col 0: 1+0 = 1. Col 1: 1+1 = 10, write 0 carry 1. Col 2: 0+1+1 = 10, write 0 carry 1. Col 3: 1+0+1 = 10, write 0 carry 1. The final carry becomes a fifth bit → 10001. In decimal, 11 + 6 = 17.',
      'Example 3: 1111 1111 + 0000 0001. Every column produces 10, so the carry ripples all the way left: 1 0000 0000. Kept to 8 bits the result is 0000 0000, and the carry flag records the lost bit: 255 + 1 = 256 does not fit in 8 bits.',
      'In the lab, add 127 + 1 and count how many columns produce a carry.',
    ],
    debug: { brief: 'A student adds 1011 + 0110 by hand and gets 1101. Use the lab to find the mistake.', hint: 'Set a = 11 and b = 6 and step column by column. Which columns have a carry in?', rootCause: 'The correct answer is 10001 (17). The student wrote 0 for 1 + 1 in column 1 but forgot to carry the 1, and so missed every carry after it.', fix: 'Write the carry above the next column at every step, and include it when adding that column.' },
    quiz: [
      { q: 'What is 0111 + 0011 in binary?', options: ['1010', '1001', '0100', '1110'], answer: 0, explain: '7 + 3 = 10 = 1010. Column 0: 1+1 = 10; column 1: 1+1+1 = 11; column 2: 1+0+1 = 10; column 3: 0+0+1 = 1.' },
      { q: 'What is 0101 + 0011 in binary?', options: ['1000', '0110', '0111', '1110'], answer: 0, explain: '5 + 3 = 8 = 1000: bit 0 gives 1+1 = 10, and the carry ripples through bits 1 and 2. 0110 is what you get if you forget every carry.' },
      { q: 'A column has a = 1, b = 1 and carry in = 1. What does it produce?', options: ['sum bit 1, carry out 1', 'sum bit 0, carry out 1', 'sum bit 1, carry out 0', 'sum bit 3, carry out 0'], answer: 0, explain: '1 + 1 + 1 = 3 = 11 in binary: write 1, carry 1. A column holds only one bit, so "sum bit 3" is impossible.' },
      { q: 'An 8-bit adder computes 1111 1111 + 0000 0001. What are the 8-bit result and the carry out of the top bit?', options: ['0000 0000, carry 1', '1111 1111, carry 0', '0000 0001, carry 1', '1 0000 0000, carry 0'], answer: 0, explain: 'The carry ripples through all 8 columns. The 9th bit has no room in 8 bits, so the result is 0 and the carry out (the CPU\'s carry flag) is 1.' },
    ],
    practical: { task: 'Compute 0110 + 0111 in binary (4 digits).', accept: ['1101', '0b1101'], hint: '6 + 7', explain: 'Column 0: 0+1 = 1; column 1: 1+1 = 10, carry; column 2: 1+1+1 = 11, carry; column 3: 0+0+1 = 1 → 1101 = 13.' },
  }),
];
