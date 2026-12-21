import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 1, status: 'ready' });

// m1-conversions split into 2 one-idea lessons. These come before the C course: each part is built
// around the parent's baseconv lab; a C program, where present, is only something to run and watch.
export const parts: Lesson[] = [
  L({
    id: 'm1-conversions.1', title: 'Decimal to binary',
    summary: 'Repeated division by 2 turns a decimal number into binary, one remainder per bit.',
    prerequisites: ['m1-octal-hex'],
    intro: [
      'You already know how to go from binary to decimal: add up the place values of the 1 bits. This lesson goes the other way, from a decimal number such as 13 to its bits.',
      'The method is **repeated division**: divide the number by 2 and write down the **remainder** (0 or 1). Then divide the **quotient** by 2 again, and keep going until the quotient is 0. Each remainder is one bit.',
      'The first remainder is the lowest bit (the 1s place), so you read the remainders from the **last** one back to the first. For 13: 13 ÷ 2 = 6 r 1, 6 ÷ 2 = 3 r 0, 3 ÷ 2 = 1 r 1, 1 ÷ 2 = 0 r 1. Read upwards: 1101.',
    ],
    terms: [
      { term: 'Quotient', meaning: 'The whole-number result of a division: 13 ÷ 2 has quotient 6.' },
      { term: 'Remainder', meaning: 'What is left over after the division: 13 ÷ 2 has remainder 1.' },
      { term: 'Repeated division', meaning: 'Dividing by the base again and again, keeping each remainder as one digit, until the quotient is 0.' },
    ],
    lab: { id: 'baseconv', props: { showTrace: true }, caption: 'Type 13 in the Decimal box, choose "base 2" under Repeated division, and press Next step. Each step divides by 2 and drops one remainder into its place. When the quotient reaches 0, read the remainders from the last division back to the first.' },
    program: { code: `#include <stdio.h>\n\n// Print n in binary using repeated division (prints digits in reverse order)\nint main(void) {\n    int n = 13;\n    printf("remainders (LSB first): ");\n    while (n > 0) {\n        printf("%d", n % 2);\n        n = n / 2;\n    }\n    printf("\\n");\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just step it and watch the value of n. Each time round, the program prints the remainder of n ÷ 2 and then replaces n with the quotient, exactly like the lab. It prints 1011: the remainders in the order they were found, which is 13 (1101) written backwards.' },
    internals: [
      'Why it works: dividing by 2 splits a number into "pairs" (the quotient) and "one left over or not" (the remainder). The leftover is exactly the 1s bit. The quotient is the same number with that bit removed and every other bit moved one place right, so dividing it again gives the next bit up.',
      'The same method works for any base: divide by 8 for octal digits or by 16 for hex digits. A remainder from 10 to 15 becomes the hex digit A to F.',
      'A second way that works well for small numbers: subtract the largest power of 2 that fits, and mark a 1 in that place. 200 − 128 = 72, 72 − 64 = 8, 8 − 8 = 0, so 200 = 128 + 64 + 8 = 1100 1000.',
    ],
    experiments: [
      'Example 1: 6 → 6 ÷ 2 = 3 r 0, 3 ÷ 2 = 1 r 1, 1 ÷ 2 = 0 r 1. Reading the remainders last to first gives 110, and 4 + 2 = 6 checks it.',
      'Example 2: 10 → 10 ÷ 2 = 5 r 0, 5 ÷ 2 = 2 r 1, 2 ÷ 2 = 1 r 0, 1 ÷ 2 = 0 r 1. Read upwards: 1010 (8 + 2 = 10). Reading downwards would give 0101 = 5, the classic mistake.',
      'Example 3: 25 in octal → 25 ÷ 8 = 3 r 1, 3 ÷ 8 = 0 r 3. Read upwards: 31₈, and 3 × 8 + 1 = 25. The method is the same; only the divisor changed.',
      'In the lab, type 200 and step the division to base 2, then switch to base 16 and compare the number of steps.',
    ],
    debug: { brief: 'A student converts 12 to binary. The divisions are right (12 ÷ 2 = 6 r 0, 6 ÷ 2 = 3 r 0, 3 ÷ 2 = 1 r 1, 1 ÷ 2 = 0 r 1), but the answer written is 0011. Use the lab to find the mistake.', hint: 'Enter 12 and step to the end. Which remainder is the lowest bit?', rootCause: 'The remainders were read from first to last. The first remainder is the 1s bit, so it must be written on the right: the answer is 1100 (8 + 4 = 12). 0011 is 3.', fix: 'Read the remainders from the last division back to the first, then check by adding the place values.' },
    quiz: [
      { q: 'Repeated division of 6 by 2 gives the remainders 0, 1, 1 (in that order). What is 6 in binary?', options: ['110', '011', '101', '1001'], answer: 0, explain: 'Read the remainders last to first: 110 = 4 + 2 = 6.' },
      { q: 'When does repeated division stop?', options: ['When the quotient is 0', 'When the remainder is 0', 'After 8 divisions', 'When the quotient is 1'], answer: 0, explain: 'A remainder of 0 is just a 0 bit, and the number of bits depends on the size of the number. You stop when there is nothing left to divide.' },
      { q: 'Dividing 25 by 8 repeatedly gives the remainders 1 then 3. What is 25 in octal?', options: ['31', '13', '25', '41'], answer: 0, explain: 'Read the remainders last to first: 31₈ = 3 × 8 + 1 = 25. Reading them in the order they appeared (13) gives 1 × 8 + 3 = 11.' },
      { q: 'What is decimal 37 in binary?', options: ['100101', '101001', '100111', '110101'], answer: 0, explain: '37 = 32 + 4 + 1, so bits 5, 2 and 0 are 1: 100101. 101001 is the same bits read in the wrong order (41).' },
    ],
    practical: { task: 'Convert decimal 200 to binary (8 digits).', accept: ['11001000', '1100 1000', '0b11001000'], hint: '128 + 64 + 8 = 200', explain: '200 = 128 + 64 + 8 → 1100 1000.' },
  }),

  L({
    id: 'm1-conversions.2', title: 'Binary to hex',
    summary: 'Group the bits in fours from the right, and each group becomes one hex digit.',
    prerequisites: ['m1-conversions.1'],
    intro: [
      'Converting binary to hexadecimal needs no division at all. One hex digit stands for exactly 4 bits, because 16 = 2⁴. So you split the bits into groups of 4 and replace each group with its hex digit.',
      'Always start grouping from the **right** (the lowest bit). If the leftmost group has fewer than 4 bits, add 0s on its left: 101101 → 10 1101 → 0010 1101 → 0x2D.',
      'The reverse is just as easy: replace each hex digit with its 4 bits. 0xA7 → A = 1010, 7 = 0111 → 1010 0111. To go from decimal to hex, you can convert to binary first and then group, or divide by 16 directly.',
    ],
    terms: [
      { term: 'Group of 4 bits (nibble)', meaning: 'Four bits; one hex digit describes exactly one nibble.' },
      { term: '0x', meaning: 'The prefix that marks a number as hexadecimal, as in 0x2D.' },
      { term: 'Padding', meaning: 'Adding 0s on the left of a number. It does not change its value: 0010 is still 2.' },
    ],
    lab: { id: 'baseconv', props: { showTrace: true }, caption: 'Type a binary number in the Binary box (try 101101). Under "One value, four notations", the hex row groups the same bits in fours from the right, and each group shows its hex digit. Change one bit and watch only one hex digit change.' },
    internals: [
      'Grouping works because the place values line up: the 4 bits of the lowest group are worth 1, 2, 4 and 8, which is exactly the 16⁰ place, and the next group of 4 bits is worth 16 times as much, which is exactly the 16¹ place.',
      'Octal works the same way with groups of 3 bits, because 8 = 2³: 101101 → 101 101 → 55₈. Decimal has no such shortcut, because 10 is not a power of 2: to reach decimal you must add up place values.',
      'Nothing in the computer changes when you convert. The bits in memory are the same; hex is just a shorter way for people to write and read them.',
    ],
    experiments: [
      'Example 1: 1111 0000 → F and 0 → 0xF0. Each group of 4 is one digit, so 8 bits are always exactly 2 hex digits.',
      'Example 2: 101101 → group from the right: 10 | 1101 → pad to 0010 | 1101 → 0x2D (2 × 16 + 13 = 45). Grouping from the left (1011 | 01) gives the wrong answer 0xB1.',
      'Example 3: 0x3C → 3 = 0011, C = 1100 → 0011 1100. Going from hex to binary is one table lookup per digit.',
      'In the lab, type FF in the Hexadecimal box and read the binary row: eight 1 bits.',
    ],
    debug: { brief: 'A student converts 1 1010 1111 to hex and writes 0xD78. Use the lab to find the mistake.', hint: 'Type 110101111 in the Binary box and look at the hex row. Where does the first group start?', rootCause: 'The groups were made from the left (1101 | 0111 | 1), and the lone 1 was padded on the right. Grouping must start from the right: 1 | 1010 | 1111 → 0001 1010 1111 → 0x1AF (431).', fix: 'Start at the rightmost bit, take groups of 4, and pad only the leftmost group with 0s on its left.' },
    quiz: [
      { q: 'Convert the binary number 101101 to hexadecimal.', options: ['0x2D', '0xB1', '0x5A', '0x2B'], answer: 0, explain: 'Group in 4s starting from the RIGHT: 10 1101 → 0010 1101 → 0x2D (45). Grouping from the left (1011 01) gives the wrong answer 0xB1.' },
      { q: 'What is 0xA7 in binary?', options: ['1010 0111', '0111 1010', '1010 0110', '1011 0111'], answer: 0, explain: 'A = 1010 and 7 = 0111; write them in the same order as the hex digits.' },
      { q: 'How many hex digits does a 16-bit value need?', options: ['4', '2', '8', '16'], answer: 0, explain: 'Each hex digit covers 4 bits, and 16 ÷ 4 = 4.' },
      { q: 'Why can binary be converted to hex by grouping bits, but not to decimal?', options: ['16 is a power of 2 (2⁴), and 10 is not', 'Decimal numbers are stored differently in memory', 'Hex digits are smaller than decimal digits', 'Decimal needs more bits'], answer: 0, explain: 'A group of 4 bits fills exactly one hex place. No whole number of bits fills exactly one decimal place, so decimal needs the place-value sum.' },
    ],
    practical: { task: 'Convert 1110 0101 to hexadecimal.', accept: ['0xe5', 'e5'], hint: '1110 is 14 and 0101 is 5.', explain: '1110 = E and 0101 = 5, so the value is 0xE5 (229).' },
  }),
];
