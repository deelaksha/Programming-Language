import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 1, status: 'ready' });

// m1-overflow split into 2 one-idea lessons. These come before the C course: part 1 is built around
// the parent's overflow lab, part 2 around the float lab; the programs are only something to run and
// read the output of. No program performs signed overflow (undefined behaviour in C).
export const parts: Lesson[] = [
  L({
    id: 'm1-overflow.1', title: 'Integer overflow',
    summary: 'When an integer result does not fit in its bits, the carry out of the top bit is lost and the value wraps around.',
    prerequisites: ['m1-twos'],
    intro: [
      'A fixed number of bits holds a fixed range. When a result needs more bits, the carry out of the top bit is lost and the value wraps around, like a car odometer going from 999999 to 000000. For 8-bit unsigned numbers, 255 + 1 gives 0.',
      'Going below the minimum wraps the other way: 8-bit unsigned 0 − 1 gives 255. Going above the maximum is **overflow**. Going below the minimum is often called **underflow**. Both are **wrap-around**: **only the low n bits of the true result are kept, which is the true result modulo 2ⁿ.**',
      'Signed numbers wrap at a different place: 8-bit signed 127 + 1 gives the pattern 1000 0000, which is −128. The hardware does this, but in C a signed overflow is **undefined behaviour** (UB): the language makes no promise about the result. Unsigned wrap-around is fully defined in C.',
    ],
    terms: [
      { term: 'Overflow', meaning: 'A result larger than the largest value the type can hold.' },
      { term: 'Underflow (integer)', meaning: 'A result below the smallest value, for example unsigned 0 − 1.' },
      { term: 'Wrap-around', meaning: 'Keeping only the low n bits of a result, so values past one end start again from the other.' },
      { term: 'Undefined behaviour (UB)', meaning: 'Something the C standard places no requirements on: the program may print anything, crash, or be changed by the compiler in surprising ways.' },
    ],
    lab: { id: 'overflow', caption: 'With uint8_t chosen, press "max" (255) and then +1: the wheel wraps to 0, which is well defined. Press −1 to wrap back to 255. Then choose int8_t, press "max" (127) and +1: the bits wrap to −128, and the lab marks it as signed overflow, which C leaves undefined.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    unsigned char u = 250;\n    for (int i = 0; i < 8; i++) {\n        u = u + 1;              // after 255 comes 0\n        printf("%d ", u);\n    }\n    printf("\\n");\n    unsigned char d = 2;\n    for (int i = 0; i < 4; i++) {\n        d = d - 1;              // below 0 comes 255\n        printf("%d ", d);\n    }\n    printf("\\n");\n    return 0;\n}\n`, note: 'You do not need to read the C yet. u and d are 8-bit unsigned numbers. The first line of output counts up from 251: after 255 it wraps to 0. The second counts down from 1: after 0 it wraps to 255. The program uses only unsigned numbers, because a signed overflow in C is undefined behaviour.' },
    internals: [
      '**Drop.** The adder computes the full sum, but the register has only n bits, so the carry out of the top bit is dropped.',
      '**Flag.** The CPU records what happened in flags. On x86-64 the carry flag (CF) is set when an unsigned result did not fit, and the overflow flag (OF) when a signed result got the wrong sign (127 + 1 = −128).',
      '**Modulo.** Unsigned wrap-around is arithmetic modulo 2ⁿ: 250 + 10 = 260, and 260 − 256 = 4. 3 − 5 = −2, and −2 + 256 = 254.',
      '**Optimise.** Details (optional): signed overflow is undefined, so gcc may assume it never happens and optimise on that assumption. A program that relies on signed wrap can then behave differently at -O2. A later module shows how gcc -fsanitize=undefined catches it at run time.',
    ],
    experiments: [
      'Example 1: 8-bit unsigned 250 + 10. The true result is 260 = 1 0000 0100. Keeping 8 bits gives 0000 0100 = 4 (260 − 256).',
      'Example 2: 8-bit unsigned 3 − 5. The true result, −2, is below 0, so it wraps: −2 + 256 = 254 (1111 1110).',
      'Example 3: 8-bit signed 127 + 1. The bits become 1000 0000, which reads as −128. The CPU sets its overflow flag. In C this is undefined behaviour, so no result is guaranteed.',
      'In the lab, choose uint16_t, press "max" and +1. What is the largest uint16_t value, and where does it wrap to?',
    ],
    debug: { brief: 'A counter that is 8-bit unsigned is supposed to count 300 events. After 300 events it shows 44. Use the lab to find out why.', hint: 'In the lab, choose uint8_t and press +10 many times past 250. What happens at 256?', rootCause: 'An 8-bit unsigned counter can hold only 0 … 255. Event 256 wraps it to 0, and the remaining 44 events count up from there: 300 − 256 = 44.', fix: 'Use a wider type (16 bits hold up to 65535) whenever the count can exceed the range.' },
    quiz: [
      { q: 'An 8-bit unsigned number holds 3, and 5 is subtracted. What does it hold?', options: ['254', '−2', '0', 'Undefined behaviour'], answer: 0, explain: 'Unsigned arithmetic wraps modulo 256: 3 − 5 = −2 ≡ 254. Unsigned numbers cannot be −2, and C defines unsigned wrap-around, so it is not undefined.' },
      { q: 'An 8-bit unsigned number holds 254, and 3 is added. What does it hold?', options: ['1', '257', '255', '0'], answer: 0, explain: '254 + 3 = 257, and keeping 8 bits gives 257 − 256 = 1. The value does not stop ("saturate") at 255.' },
      { q: 'In C, a signed int holding its largest value has 1 added. What does the C standard say about the result?', options: ['Nothing: signed overflow is undefined behaviour', 'It becomes the smallest int', 'It becomes 0', 'It stays at the largest value'], answer: 0, explain: 'Only unsigned arithmetic is defined to wrap. The hardware would wrap to the smallest value, but the compiler may assume signed overflow never happens, so no result is guaranteed.' },
      { q: 'Which flag does an x86-64 CPU set when an 8-bit addition 255 + 1 drops a carry out of the top bit?', options: ['The carry flag (CF)', 'The overflow flag (OF)', 'The sign flag (SF)', 'No flag'], answer: 0, explain: 'CF records an unsigned result that did not fit. As signed numbers, 255 is −1 and −1 + 1 = 0 is correct, so OF stays clear.' },
    ],
    practical: { task: 'An 8-bit unsigned number holds 250, and 10 is added. What does it hold?', accept: ['4'], hint: '260 mod 256', explain: '260 − 256 = 4.' },
  }),

  L({
    id: 'm1-overflow.2', title: 'Floating underflow',
    summary: 'A floating-point result too close to zero loses precision as a subnormal number, and finally becomes 0.',
    prerequisites: ['m1-overflow.1'],
    intro: [
      'Floating-point numbers do not wrap. Their problem at the small end is different: a result can be too close to zero for the exponent to describe. This is **floating underflow**.',
      'A **normal number** is stored as 1.fraction × 2^exponent, and a float\'s exponent cannot go below −126. So the smallest normal float is 2⁻¹²⁶, about 1.18 × 10⁻³⁸. Below that, IEEE 754 does not jump straight to 0. It uses a **subnormal number**, which drops the leading 1: 0.fraction × 2⁻¹²⁶. Subnormals reach down to 2⁻¹⁴⁹, about 1.4 × 10⁻⁴⁵, but each step down loses one significant bit. This fading out is **gradual underflow**, like a photo losing detail before it goes black.',
      'A result smaller than half of the smallest subnormal is rounded to **0**. So dividing a float by 1000 again and again goes 10⁻³⁶, 10⁻³⁹ (subnormal), roughly 10⁻⁴² (now visibly inaccurate), about 1.4 × 10⁻⁴⁵, and then 0.',
    ],
    terms: [
      { term: 'Floating underflow', meaning: 'A floating-point result too close to zero to be stored as a normal number.' },
      { term: 'Normal number', meaning: 'A float stored as 1.fraction × 2^exponent with the exponent in its allowed range.' },
      { term: 'Subnormal number', meaning: 'A tiny float with an all-0s exponent field and no leading 1: 0.fraction × 2⁻¹²⁶. It has fewer significant bits than a normal number.' },
      { term: 'Gradual underflow', meaning: 'IEEE 754\'s use of subnormals to lose precision step by step instead of dropping straight to 0.' },
    ],
    lab: { id: 'float', caption: 'Type 1.2e-38 and read the class: normal. Type 1e-40: the class is subnormal, the exponent field is 0, and the stored value is no longer exactly what you typed. Press 1e-45 to see the smallest subnormal (only the last fraction bit is 1). Finally type 1e-46: it is stored as 0.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    float x = 1e-36f;\n    for (int i = 0; i < 6; i++) {\n        printf("%g\\n", x);\n        x = x / 1e3f;\n    }\n    return 0;\n}\n`, note: 'You do not need to read the C yet. x is a float that starts at 10⁻³⁶ and is divided by 1000 six times; each line prints its value with 6 significant digits. 1e-39 is already subnormal, 1.00053e-42 shows the lost precision, 1.4013e-45 is the smallest subnormal, and then the value underflows to 0.' },
    internals: [
      '**Decode.** A subnormal has an exponent field of all 0s. The hardware reads it as 0.fraction × 2⁻¹²⁶ instead of 1.fraction × 2^(0 − 127). The smallest one has only the last of the 23 fraction bits set: 2⁻²³ × 2⁻¹²⁶ = 2⁻¹⁴⁹.',
      '**Round.** Underflow is not undefined behaviour in C: the result is the correctly rounded subnormal or 0. A tiny negative result becomes −0, which compares equal to 0.',
      '**Other end.** The opposite problem is floating **overflow**: a result larger than the largest float (about 3.4 × 10³⁸) becomes infinity, not a wrapped value. For a double, the same limits are about 2.2 × 10⁻³⁰⁸ (smallest normal), 4.9 × 10⁻³²⁴ (smallest subnormal) and 1.8 × 10³⁰⁸ (largest).',
    ],
    experiments: [
      'Example 1: 1.2 × 10⁻³⁸ as a float. It is just above the smallest normal (about 1.18 × 10⁻³⁸), so it is a normal number with its full 24 significant bits.',
      'Example 2: 10⁻⁴⁰ as a float. It is below the smallest normal, so it is stored as a subnormal. Only about 17 significant bits are left, so the stored value is slightly off.',
      'Example 3: 10⁻⁴⁶ as a float. It is less than half of the smallest subnormal (about 1.4 × 10⁻⁴⁵), so it rounds to 0. The value is gone completely.',
      'In the lab, press 1e-45, then click the last fraction bit off: the float becomes 0.',
    ],
    debug: { brief: 'A program multiplies many small probabilities together, each about 0.001, in a float. After 16 multiplications the result is exactly 0, although none of the factors is 0. Use the lab to explain it.', hint: '0.001 multiplied 16 times is 10⁻⁴⁸. Type 1e-45 and 1e-46 in the lab. Where does a float run out?', rootCause: 'The true product sinks below the normal range (about 1.18 × 10⁻³⁸) after 13 factors, loses precision as a subnormal (after 15 factors it is the smallest subnormal, about 1.4 × 10⁻⁴⁵), and the 16th factor takes it below half the smallest subnormal, where it rounds to 0. That is floating underflow.', fix: 'Use a double (its range reaches about 10⁻³⁰⁸), or add up logarithms of the probabilities instead of multiplying the probabilities.' },
    quiz: [
      { q: 'What is a subnormal float?', options: ['A tiny value stored without the leading 1, with fewer significant bits', 'A negative float', 'A float whose exponent field is all 1s', 'A float that has wrapped around'], answer: 0, explain: 'Subnormals fill the gap between the smallest normal float and 0. An all-1s exponent field means infinity or NaN, and floats never wrap.' },
      { q: 'A float result is smaller than half of the smallest subnormal. What is stored?', options: ['0', 'The smallest normal float', 'The largest float', 'It is undefined behaviour'], answer: 0, explain: 'It is rounded to the nearest representable value, which is 0. Floating underflow is well defined.' },
      { q: 'About how small is the smallest positive normal float?', options: ['1.18 × 10⁻³⁸', '1.4 × 10⁻⁴⁵', '10⁻⁷', '2.2 × 10⁻³⁰⁸'], answer: 0, explain: '2⁻¹²⁶ ≈ 1.18 × 10⁻³⁸. 1.4 × 10⁻⁴⁵ is the smallest subnormal, and 2.2 × 10⁻³⁰⁸ is the smallest normal double.' },
      { q: 'How is floating underflow different from 8-bit unsigned 0 − 1?', options: ['The float goes towards 0; the unsigned value wraps to 255', 'Both wrap around to the largest value', 'Both are undefined behaviour', 'The float becomes negative infinity'], answer: 0, explain: 'Integers wrap modulo 2ⁿ. A floating-point value that is too small loses precision and rounds to 0; it never jumps to the other end of the range.' },
    ],
    practical: { task: 'What value does a float store for 1e-46?', accept: ['0', '0.0'], hint: 'The smallest subnormal float is about 1.4e-45.', explain: '1e-46 is less than half of 1.4e-45, so it rounds to 0.' },
  }),
];
