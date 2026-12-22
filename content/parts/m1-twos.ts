import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 1, status: 'ready' });

// m1-twos split into 2 one-idea lessons. These come before the C course: each part is built around
// the parent's twos lab; the program is only something to run and read the output of.
export const parts: Lesson[] = [
  L({
    id: 'm1-twos.1', title: 'Two\'s complement',
    summary: 'To negate a two\'s complement number, invert every bit and add 1.',
    prerequisites: ['m1-signed'],
    intro: [
      'The previous lesson showed how to READ a signed number: the top bit weighs −128 (for 8 bits). This lesson shows how to WRITE a negative number. **Negation**, computing −x from x, is two steps: **invert every bit, then add 1**.',
      'For −5, start from 5 = 0000 0101. Invert every bit (flip 0 to 1 and 1 to 0): 1111 1010. Add 1: 1111 1011, which is −128 + 64 + 32 + 16 + 8 + 2 + 1 = −5. That pattern is the two\'s complement of x. The same two steps turn −5 back into 5.',
      'The payoff: the ordinary binary adder adds a number and its negative to 0. 0000 0101 + 1111 1011 = 1 0000 0000, and the 9th bit is dropped. So the CPU needs only one adder for signed and unsigned numbers.',
    ],
    terms: [
      { term: 'Invert (flip)', meaning: 'Turn every 0 into 1 and every 1 into 0.' },
      { term: 'Negation', meaning: 'Computing −x from x. In two\'s complement: invert the bits of x, then add 1.' },
      { term: 'Two\'s complement of x', meaning: 'The bit pattern you get by inverting x and adding 1. It is the encoding of −x.' },
    ],
    lab: { id: 'twos', caption: 'Choose x = 5 and press Next step: first every bit of x is inverted, then 1 is added, giving the bits of −5. The last step adds x and −x and shows that, keeping 8 bits, the result is 0. Then try 1, 0, 127 and −128.' },
    program: { code: `#include <stdio.h>\n#include <stdint.h>\n\nint main(void) {\n    int8_t x = 5;\n    int8_t ones = ~x;          // flip all bits\n    int8_t twos = ~x + 1;      // invert and add 1\n    printf("x=%d ~x=%d ~x+1=%d -x=%d\\n", x, ones, twos, -x);\n    printf("bits of -5: %x\\n", (uint8_t)twos);\n    return 0;\n}\n`, note: 'You do not need to read the C yet. x is an 8-bit signed number holding 5, and ~ is C\'s "invert every bit" operator. Watch the output: inverting gives −6, inverting and adding 1 gives −5, the same as −x. The last line prints the bits of −5 in hex: fb = 1111 1011.' },
    internals: [
      '**Why it works.** x plus its inverted bits is all 1s (every column is 1 + 0 or 0 + 1), and all 1s is 2ⁿ − 1. So inverted + 1 = 2ⁿ − x. Dropping the carry bit (working modulo 2ⁿ) makes 2ⁿ − x behave exactly like −x in addition.',
      '**Shortcut.** By hand, copy the bits from the right up to and including the first 1, then invert everything to its left. 0001 0100 (20) → keep "100", invert the rest → 1110 1100 (−20).',
      '**No partner.** The most negative value has no positive partner. Inverting 1000 0000 (−128) gives 0111 1111, and adding 1 gives 1000 0000 again: +128 does not fit in 8 signed bits. In C, negating the most negative int is undefined behaviour (a later lesson explains the term).',
    ],
    experiments: [
      'Example 1: −1 → 1 = 0000 0001, inverted 1111 1110, plus 1 = 1111 1111. All 1s is −1 in every width.',
      'Example 2: −20 → 20 = 0001 0100, inverted 1110 1011 (0xEB), plus 1 = 1110 1100 = 0xEC. Check: −128 + 64 + 32 + 8 + 4 = −20.',
      'Example 3: negate 0 → inverted 1111 1111, plus 1 = 1 0000 0000. Keeping 8 bits gives 0000 0000. There is only one zero.',
      'In the lab, negate a value twice (for example 6, then −6). You get the original back every time, except for −128.',
    ],
    debug: { brief: 'A student computes −6 in 8 bits as 1000 0110 (set the top bit, keep the magnitude). Use the lab to check.', hint: 'Enter 6 and step to −6. Then read 1000 0110 with the signed weights.', rootCause: 'Setting the top bit is sign-magnitude encoding, not two\'s complement. 1000 0110 is −128 + 6 = −122. Two\'s complement −6 is 1111 1010 (0xFA).', fix: 'Invert all bits of 6 (1111 1001), then add 1: 1111 1010.' },
    quiz: [
      { q: 'What is −20 as an 8-bit two\'s complement value?', options: ['0xEC', '0x94', '0xEB', '0x14'], answer: 0, explain: '20 = 0001 0100; invert → 1110 1011 (0xEB); add 1 → 1110 1100 = 0xEC. 0xEB forgets the +1, and 0x94 (1001 0100) just sets the top bit (sign-magnitude).' },
      { q: 'In 8 bits, take the two\'s complement (invert, add 1) of −128 (1000 0000). What do you get?', options: ['−128 again (1000 0000)', '+128', '0', '127'], answer: 0, explain: 'Invert → 0111 1111, add 1 → 1000 0000, which is −128 again. +128 does not fit in a signed byte (the maximum is 127).' },
      { q: 'An 8-bit adder adds 0000 0101 (5) and 1111 1011 (−5). What 8-bit result does it keep?', options: ['0000 0000', '1 0000 0000', '1111 1111', '0000 1010'], answer: 0, explain: 'The sum is 1 0000 0000, and the 9th bit does not fit in 8 bits, so the kept result is 0: x + (−x) = 0.' },
      { q: 'Why do modern CPUs use two\'s complement for negative numbers?', options: ['It has only one zero, and the same adder works for signed and unsigned numbers', 'It uses fewer bits per number', 'It can store larger positive numbers', 'It makes every number positive'], answer: 0, explain: 'An n-bit number uses n bits in any encoding. Two\'s complement wins because 0 has one pattern and ordinary binary addition gives the right signed answer.' },
    ],
    practical: { task: 'Write −6 as an 8-bit two\'s complement value in hex (two digits).', accept: ['fa', '0xfa'], hint: '6 = 0000 0110. Invert, then add 1.', explain: 'Inverted 6 is 1111 1001; adding 1 gives 1111 1010 = 0xFA.' },
  }),

  L({
    id: 'm1-twos.2', title: 'Historical one\'s complement',
    summary: 'One\'s complement negates by inverting the bits only. It has two zeros, which is why it fell out of use.',
    prerequisites: ['m1-twos.1'],
    intro: [
      '**One\'s complement** is an older way to encode negative numbers: **−x is x with every bit inverted**, with no "add 1". So −5 is 1111 1010, where two\'s complement has 1111 1011.',
      'Its problem is **two zeros**. 0000 0000 is +0, and its inversion 1111 1111 is **negative zero**, −0. Both mean zero, so every "is this zero?" test must check two patterns, and 8 bits hold only −127 … 127.',
      'Addition also needs an extra step. When a sum carries out of the top bit, that carry must be added back into the bottom bit: an **end-around carry**. Some computers of the 1960s, such as the CDC 6600 and the UNIVAC 1100 series, worked this way. Two\'s complement avoids both problems, and every CPU you will program today uses it.',
    ],
    terms: [
      { term: 'One\'s complement', meaning: 'A signed encoding in which −x is x with every bit inverted.' },
      { term: 'Negative zero (−0)', meaning: 'In one\'s complement, the all-1s pattern: a second way to write 0.' },
      { term: 'End-around carry', meaning: 'In one\'s complement addition, a carry out of the top bit is added back into bit 0.' },
    ],
    lab: { id: 'twos', caption: 'The lab computes two\'s complement, but its "~x" row (step 1) is exactly the one\'s complement of x. Choose 5 and compare the ~x row (one\'s complement −5) with the ~x + 1 row (two\'s complement −5). Then choose 0: the ~x row shows 1111 1111, which one\'s complement uses as −0. The numbers the lab prints are two\'s complement readings.' },
    internals: [
      '**Weights.** In one\'s complement the top bit is worth −(2ⁿ⁻¹ − 1) instead of −2ⁿ⁻¹: for 8 bits, −127. That is why 1111 1111 = −127 + 127 = −0, and why the range is symmetric, −127 … 127.',
      '**End-around carry.** Inverting x gives (2ⁿ − 1) − x, one less than the two\'s complement value 2ⁿ − x. When a sum overflows past 2ⁿ, adding the dropped carry back in corrects that "one less".',
      '**Today.** Details (optional): the one\'s complement sum is still used in the Internet checksum of IPv4, TCP and UDP headers. The C17 standard allowed signed integers to use one\'s complement or sign-magnitude as well as two\'s complement. C23 removed both, and gcc on x86-64 has always used two\'s complement.',
    ],
    experiments: [
      'Example 1: −5 in 8-bit one\'s complement → invert 0000 0101 → 1111 1010. In two\'s complement 1111 1010 would be −6. The two encodings disagree by 1 for every negative number.',
      'Example 2: −2 + 5 in 4-bit one\'s complement → 1101 + 0101 = 1 0010. Drop the carry and add it back in: 0010 + 1 = 0011 = 3, which is correct.',
      'Example 3: −1 + 1 in 4-bit one\'s complement → 1110 + 0001 = 1111, which is −0. The answer is zero, but in the second zero pattern. A test against 0000 would miss it.',
      'In the lab, choose 127 and compare its ~x row (1000 0000, one\'s complement −127) with the ~x + 1 row (1000 0001, two\'s complement −127).',
    ],
    debug: { brief: 'A student adds −3 + 5 in 4-bit one\'s complement: 1100 + 0101 = 1 0001, drops the carry, and answers 0001 (1). Use the end-around rule to find the mistake.', hint: 'In one\'s complement, what happens to a carry out of the top bit?', rootCause: 'The carry out of the top bit must be added back into bit 0, not thrown away. 0001 + 1 = 0010 = 2, which is −3 + 5.', fix: 'Apply the end-around carry: whenever the sum carries out of the top bit, add 1 to the kept result.' },
    quiz: [
      { q: 'What is −5 in 8-bit one\'s complement?', options: ['1111 1010', '1111 1011', '1000 0101', '0000 0101'], answer: 0, explain: 'One\'s complement only inverts: 0000 0101 → 1111 1010. 1111 1011 is the two\'s complement (invert, then add 1), and 1000 0101 is sign-magnitude.' },
      { q: 'In 8-bit one\'s complement, which pattern is −0?', options: ['1111 1111', '1000 0000', '0000 0000', '0111 1111'], answer: 0, explain: 'Inverting +0 (0000 0000) gives 1111 1111. In two\'s complement that pattern is −1 instead.' },
      { q: 'What is the range of an 8-bit one\'s complement number?', options: ['−127 … 127', '−128 … 127', '0 … 255', '−128 … 128'], answer: 0, explain: 'Two patterns are spent on zero, so there are only 255 distinct values, symmetric around 0. −128 … 127 is two\'s complement.' },
      { q: 'Which is NOT a reason two\'s complement replaced one\'s complement?', options: ['Two\'s complement uses fewer bits per number', 'Two\'s complement has only one zero', 'Two\'s complement addition needs no end-around carry', 'Testing for zero needs to check only one pattern'], answer: 0, explain: 'Both encodings use the same number of bits. The real advantages are one zero and plain binary addition.' },
    ],
    practical: { task: 'Write −6 as an 8-bit ONE\'S complement value in hex (two digits).', accept: ['f9', '0xf9'], hint: '6 = 0000 0110. Invert only.', explain: 'Inverting 0000 0110 gives 1111 1001 = 0xF9 (in two\'s complement, −6 is 0xFA).' },
  }),
];
