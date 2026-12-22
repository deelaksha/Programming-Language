import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 1, status: 'ready' });

// m1-shifts split into 2 parts. These come before the C course: each part is built around the parent's
// 'shift' lab; the C program is only for watching, and its note says so.
export const m1ShiftsParts: Lesson[] = [
  L({
    id: 'm1-shifts.1', title: 'Left shift',
    summary: 'A left shift moves every bit n places left and fills with zeros. Each place multiplies by 2.',
    prerequisites: ['m1-gates', 'm1-signed'],
    intro: [
      'A **shift** slides all the bits of a number sideways, like beads on a wire. A **left shift** by n moves every bit n places to the left. The n empty places on the right fill with 0, and bits pushed past the top end are lost. In C, and in this course, it is written `x << n`; the n is the **shift count**.',
      'Moving decimal digits one place left (appending a 0) multiplies by 10. Moving binary digits one place left doubles the number. So `x << 1` is x × 2, `x << 3` is x × 8, and **x << n is x × 2ⁿ, as long as no 1-bit falls off the top**.',
      'A very common use: `1 << k` is a number with only bit k set. `1 << 0` is 1, `1 << 3` is 8 (binary 1000), `1 << 5` is 32. The next lesson uses this to pick out single bits.',
    ],
    terms: [
      { term: 'Shift', meaning: 'Moving every bit of a value the same number of places left or right.' },
      { term: '<<', meaning: 'The left-shift operator: x << n moves the bits of x n places to the left.' },
      { term: 'Shift count', meaning: 'The n in x << n: how many places the bits move.' },
    ],
    lab: { id: 'shift', caption: 'Keep the direction on v << n. Press "v = 1" and pick n from 1 to 7: the single 1 moves to bit n and the value doubles each step. Then try the starting value 1001 0110 and watch which bits fall off the left end.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    unsigned int x = 5;               // binary 101\n    printf("5 << 1 = %u\\n", x << 1);  // 1010\n    printf("5 << 3 = %u\\n", x << 3);  // 101000\n    printf("1 << 5 = %u\\n", 1u << 5); // 100000\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just run it and read the output. 5 is 101 in binary. Shifting it left by 1 gives 1010 = 10, by 3 gives 101000 = 40 (5 × 8). 1 shifted left by 5 is 32, a number with only bit 5 set.' },
    internals: [
      '**One instruction.** x86-64 has a left-shift instruction, SHL, which takes one step. A shift is cheap, so compilers often turn x * 8 into x << 3.',
      '**Fall off.** In an 8-bit value the top bit is bit 7. Shifting 1001 0110 (150) left by 1 pushes the top 1 out and gives 0010 1100 (44), not 300: the true answer does not fit in 8 bits. The bit that leaves is kept for one moment in the CPU\'s carry flag.',
      '**C limits.** Details (optional): in C, shifting by a count greater than or equal to the width of the type (for example by 32 or more on a 32-bit int) is undefined behaviour: the language gives no result at all. Shifting a 1 into the sign bit of a signed int (1 << 31 on a 32-bit int) is also undefined. Programmers write 1u << 31, with an unsigned 1, instead.',
    ],
    experiments: [
      'Example 1: 3 is 0000 0011. 3 << 2 is 0000 1100 = 12, which is 3 × 4. Both 1-bits moved two places left, and two zeros came in on the right.',
      'Example 2: 1 << 4 is 0001 0000 = 16. Starting from 1 gives a value with exactly one bit set, at position 4.',
      'Example 3: in 8 bits, 1100 0000 (192) << 1 is 1000 0000 (128). The top 1 fell off, so the result is not 384. Doubling works only while nothing falls off.',
      'In the lab, start from v = 1 and shift left by 7. Then toggle one more bit in the starting value and predict the result.',
    ],
    debug: { brief: 'Someone uses an 8-bit value to double prices with a left shift. 100 << 1 gives 200 as expected, but 200 << 1 gives 144. Why?', hint: 'Write 200 in 8-bit binary. What happens to its top bit?', rootCause: '200 is 1100 1000. Shifting left by 1 pushes the top 1 out of the 8 bits and leaves 1001 0000 = 144. The true answer, 400, needs 9 bits.', fix: 'Use a wider value (16 or 32 bits) so that no 1-bit falls off the top.' },
    quiz: [
      { q: 'What is 0011 << 2 (4-bit binary)?', options: ['1100', '0000', '0110', '1111'], answer: 0, explain: 'Both 1-bits move two places left, and zeros fill the two places on the right.' },
      { q: 'What is 5 << 3?', options: ['40', '15', '8', '53'], answer: 0, explain: '<< 3 multiplies by 2³ = 8: 5 × 8 = 40. It does not multiply by 3.' },
      { q: 'Which value has only bit 6 set?', options: ['1 << 6', '6 << 1', '1 << 7', '6'], answer: 0, explain: '1 << 6 = 64 = 0100 0000. 6 << 1 is 12, which has two bits set.' },
      { q: 'In an 8-bit value, what is 1000 0001 << 1?', options: ['0000 0010', '1000 0010', '0100 0000', '1 0000 0010'], answer: 0, explain: 'The top 1 falls off and a 0 comes in on the right. 9 bits do not fit in an 8-bit value.' },
    ],
    practical: { task: 'What is the decimal value of 1 << 5?', accept: ['32'], hint: '2⁵', explain: '1 shifted left 5 places is 2⁵ = 32.' },
  }),

  L({
    id: 'm1-shifts.2', title: 'Right shift',
    summary: 'A right shift moves bits to the right: each place divides by 2 and rounds down. For negative signed values the fill bit depends on the compiler.',
    prerequisites: ['m1-shifts.1'],
    intro: [
      'A **right shift** by n, written `x >> n`, moves every bit n places to the right. The n lowest bits fall off the right end and are lost.',
      'For an unsigned value the empty places on the left fill with 0. This is a **logical shift**. **Each place divides by 2 and throws away the remainder**: 13 >> 1 is 6, and 40 >> 3 is 5 (40 ÷ 8).',
      'For a negative signed value, the C standard leaves the fill to the compiler: the result is **implementation-defined**. gcc on x86-64 copies the sign bit into the empty places. This is an **arithmetic shift**, and it keeps the number negative: −16 >> 2 is −4.',
    ],
    terms: [
      { term: '>>', meaning: 'The right-shift operator: x >> n moves the bits of x n places to the right.' },
      { term: 'Logical shift', meaning: 'A right shift that fills the empty places with 0.' },
      { term: 'Arithmetic shift', meaning: 'A right shift that fills the empty places with copies of the sign bit.' },
      { term: 'Implementation-defined', meaning: 'The C standard lets the compiler choose the behaviour, but the compiler must document its choice. (Unlike undefined behaviour, there is always a result.)' },
    ],
    lab: { id: 'shift', caption: 'Choose v >> n and press "v = 0xF0". With uint8_t, zeros come in from the left. Switch to int8_t (0xF0 now reads as −16): copies of the sign bit 1 come in instead, and −16 >> 2 gives −4.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    unsigned int x = 13;                 // binary 1101\n    printf("13 >> 1 = %u\\n", x >> 1);    // 110\n    printf("40 >> 3 = %u\\n", 40u >> 3);  // 101\n    int neg = -16;\n    printf("-16 >> 2 = %d\\n", neg >> 2); // implementation-defined: gcc gives -4\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just run it and read the output. 13 >> 1 is 6: the low 1-bit falls off, so the remainder is lost. 40 >> 3 is 5, which is 40 ÷ 8. The last line shifts a negative number; with gcc on x86-64 the sign bit is copied in, so the result is −4.' },
    internals: [
      '**Two instructions.** x86-64 has two right-shift instructions: SHR (logical, fills with 0) and SAR (arithmetic, copies the sign bit). gcc uses SHR for unsigned values and SAR for signed ones.',
      '**Round down.** Shifting right by n divides by 2ⁿ and rounds down. For negative numbers an arithmetic shift also rounds down, towards minus infinity: −7 >> 1 is −4 with gcc, while −7 / 2 in C is −3 (division rounds towards zero).',
      '**Portable code.** Details (optional): right-shifting a negative signed value is implementation-defined, so portable code shifts unsigned values when it works with bits. Shifting by a count greater than or equal to the width of the type is undefined behaviour for right shifts too.',
    ],
    experiments: [
      'Example 1: 1101 (13) >> 1 is 0110 (6). The lowest 1 fell off the right and a 0 came in on the left: 13 ÷ 2 = 6, remainder thrown away.',
      'Example 2: 1111 0000 as an unsigned 8-bit value is 240. A logical shift by 2 gives 0011 1100 = 60, which is 240 ÷ 4.',
      'Example 3: the same bits 1111 0000 as a signed 8-bit value are −16. An arithmetic shift by 2 (what gcc does) copies the sign bit and gives 1111 1100 = −4, which is −16 ÷ 4.',
      'In the lab, compare uint8_t and int8_t for a value whose top bit is 0, for example 0110 0000. Is there any difference?',
    ],
    debug: { brief: 'A program expects −16 >> 2 to be 1073741820 (a huge positive number), because "a right shift fills with zeros". With gcc it gets −4. Which belief is wrong?', hint: 'Is −16 signed or unsigned? What does gcc put in the empty places for a negative signed value?', rootCause: 'Zero-filling (a logical shift) is what happens to unsigned values. For a negative signed value the result is implementation-defined, and gcc on x86-64 does an arithmetic shift that copies the sign bit, giving −4. 1073741820 is what a logical shift of the 32-bit pattern of −16 would give.', fix: 'Shift an unsigned value when you want zeros to come in, and do not rely on the fill for negative signed values in portable code.' },
    quiz: [
      { q: 'What is 13 >> 1 (unsigned)?', options: ['6', '6.5', '7', '26'], answer: 0, explain: '1101 >> 1 = 110 = 6. The remainder bit falls off; shifts never produce fractions.' },
      { q: 'With gcc on x86-64 Linux, what is −16 >> 2 for a 32-bit int?', options: ['−4', '4', '1073741820', 'Undefined behaviour'], answer: 0, explain: 'Right-shifting a negative signed value is implementation-defined, and gcc documents an arithmetic shift that copies the sign bit: −16 ÷ 4 = −4. 1073741820 is the logical-shift result.' },
      { q: 'What fills the empty places when an unsigned value is shifted right?', options: ['0', '1', 'A copy of the top bit', 'The bits that fell off the right'], answer: 0, explain: 'Unsigned right shifts are logical: zeros come in from the left.' },
      { q: 'Which word describes the result of right-shifting a negative signed value in C17?', options: ['Implementation-defined', 'Undefined', 'Always 0', 'Always positive'], answer: 0, explain: 'The compiler chooses and documents it; gcc copies the sign bit. It is not undefined behaviour.' },
    ],
    practical: { task: 'What is 40 >> 3 (unsigned)? Type the decimal value.', accept: ['5'], hint: '>> 3 divides by 2³ = 8.', explain: '40 = 101000; shifting right by 3 leaves 101 = 5.' },
  }),
];
