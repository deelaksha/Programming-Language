import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 1, status: 'ready' });

// m1-float split into 3 one-idea lessons. These come before the C course: each part is built around
// the parent's float lab; the programs are only something to run and read the output of.
export const parts: Lesson[] = [
  L({
    id: 'm1-float.1', title: 'Fractional bits',
    summary: 'Bits to the right of a binary point are worth ½, ¼, ⅛ … Only some fractions have an exact binary form.',
    prerequisites: ['m1-twos'],
    intro: [
      'Integers cannot hold 3.5 or 0.1. For fractions, put a **binary point** in the number. Bits to its left keep their usual weights (1, 2, 4 …). Each **fractional bit**, to its right, is worth half the one before: ½, ¼, ⅛, 1/16 and so on.',
      'So binary 0.1 means ½ = 0.5, 0.01 means ¼ = 0.25, and 10.11 means 2 + ½ + ¼ = 2.75. It is decimal with halves where decimal has tenths, hundredths and thousandths.',
      '**A fraction is exact in binary only if it is built from halves, quarters, eighths and so on.** 0.375 = ¼ + ⅛ = 0.011 is exact. Decimal 0.1 is not. In binary it is a **repeating fraction**, 0.000110011001100… with "0011" repeating forever. A computer must cut it off and store a value very close to 0.1, but not equal.',
    ],
    terms: [
      { term: 'Binary point', meaning: 'The binary version of the decimal point: bits to its right are worth ½, ¼, ⅛ …' },
      { term: 'Fractional bit', meaning: 'A bit to the right of the binary point.' },
      { term: 'Repeating fraction', meaning: 'A fraction whose digits cycle forever, like 1/3 = 0.333… in decimal.' },
    ],
    lab: { id: 'float', caption: 'Press 1, then type 0.5, 0.75 and 0.375 in the box: each is built from halves and quarters, so "Stored exactly as" shows the same number. Now press 0.1: the lab warns that the stored value is not exactly 0.1. You can ignore the colored fields for now; the next lesson explains them.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    printf("%.20f\\n", 0.5);\n    printf("%.20f\\n", 0.375);\n    printf("%.20f\\n", 0.1);\n    return 0;\n}\n`, note: 'You do not need to read the C yet. Each line prints a number with 20 digits after the point. 0.5 and 0.375 are sums of halves, quarters and eighths, so they are stored exactly and print as zeros after the last digit. 0.1 prints as 0.10000000000000000555: the computer stored the nearest value it could.' },
    internals: [
      '**Multiply by 2.** To convert a decimal fraction, multiply by 2 repeatedly. The whole-number part (0 or 1) is the next bit; the fraction part carries on. 0.375 × 2 = 0.75 → 0; 0.75 × 2 = 1.5 → 1; 0.5 × 2 = 1.0 → 1. The fraction is now 0, so 0.375 = 0.011.',
      '**Cycle.** For 0.1 the fraction part never reaches 0: 0.1 → 0.2 → 0.4 → 0.8 → 0.6 → 0.2 → … The cycle repeats, so the bits repeat forever.',
      '**The rule.** A fraction in lowest terms has a finite binary form exactly when its denominator is a power of 2. 3/8 is exact. 1/10 and 1/3 are not, because 10 and 3 are not powers of 2.',
    ],
    experiments: [
      'Example 1: 0.101 → ½ + ⅛ = 0.5 + 0.125 = 0.625. Each 1 bit after the point adds its weight, as in an integer.',
      'Example 2: 5.25 → 101 before the point (5) and .01 after it (¼) → 101.01.',
      'Example 3: 0.1. Doubling gives 0.2 (0), 0.4 (0), 0.8 (0), 1.6 (1), 1.2 (1), then 0.4 again → 0.0001100110011… The pattern never ends, so it must be cut off.',
      'In the lab, type 0.2 and 0.3. Are they stored exactly?',
    ],
    debug: { brief: 'A student writes 0.3 in binary as 0.11, "because 3 is 11 in binary". Use the lab or the place values to check.', hint: 'What are the weights of the two bits after the binary point?', rootCause: 'Bits after the point are worth ½ and ¼, so 0.11 = 0.75, not 0.3. Decimal digits after the point cannot be converted one by one as if they were a whole number.', fix: 'Use the multiply-by-2 method: 0.3 → 0.6 (0), 1.2 (1), 0.4 (0), 0.8 (0), 1.6 (1), 1.2 (1) … = 0.0100110011…, which repeats forever.' },
    quiz: [
      { q: 'What is the binary number 0.11 in decimal?', options: ['0.75', '0.11', '3', '0.3'], answer: 0, explain: '½ + ¼ = 0.75. The places after the binary point are halves and quarters, not tenths and hundredths.' },
      { q: 'Which decimal number can be stored exactly in binary?', options: ['0.375', '0.1', '0.2', '0.3'], answer: 0, explain: '0.375 = 3/8 = ¼ + ⅛. 0.1, 0.2 and 0.3 have denominators with a factor of 5, so their binary forms repeat forever.' },
      { q: 'What is 2.5 in binary?', options: ['10.1', '10.5', '1.01', '101'], answer: 0, explain: '2 is 10 and .5 is ½ = .1, so 10.1. There is no digit 5 in binary.' },
      { q: 'Why is 0.1 not stored exactly?', options: ['In binary it is a repeating fraction, and there are only so many bits', 'Computers cannot store numbers smaller than 1', 'The decimal point is lost when it is stored', '0.1 is too small for the hardware'], answer: 0, explain: '0.1 = 0.000110011… repeats forever, so the bits must be cut off at some point and the nearest value is stored. 0.5 and 0.25 are stored exactly, so "smaller than 1" is not the problem.' },
    ],
    practical: { task: 'Write 0.625 in binary (three bits after the point, as 0.xxx).', accept: ['0.101', '.101', '0b0.101'], hint: '0.625 = 0.5 + 0.125', explain: '½ + ⅛ = 0.101.' },
  }),

  L({
    id: 'm1-float.2', title: 'IEEE 754 fields',
    summary: 'A float is 32 bits: 1 sign bit, 8 exponent bits (bias 127) and 23 fraction bits.',
    prerequisites: ['m1-float.1'],
    intro: [
      'A **floating-point** number is scientific notation in base 2: **sign × 1.fraction × 2^exponent**. 6.0 is 110 in binary, which is 1.10 × 2². The binary point "floats" to just after the first 1, and the exponent records how far it moved.',
      'The IEEE 754 standard packs this into fields. A 32-bit **float** has 1 **sign bit** (0 positive, 1 negative), 8 **exponent** bits and 23 **fraction** bits, also called the **mantissa**. Normal numbers always have a 1 before the point, so it is not stored: it is the **hidden bit**.',
      'The exponent field holds exponent + 127. That 127 is the **bias**, and it keeps the field from ever being negative. For 6.0 = 1.1 × 2², the exponent field is 2 + 127 = 129 = 1000 0001, the fraction field is 1000…0, and the sign is 0: 0x40C00000. A 64-bit **double** uses the same layout with 1 + 11 + 52 bits and a bias of 1023.',
      'An exponent field of all 1s is reserved for **infinity** (fraction 0) and **NaN**, "not a number" (any other fraction).',
    ],
    terms: [
      { term: 'Sign bit', meaning: 'The top bit: 0 for positive, 1 for negative. The other fields are the same for x and −x.' },
      { term: 'Exponent field and bias', meaning: 'The power of 2, stored as exponent + 127 in a float (+1023 in a double).' },
      { term: 'Fraction (mantissa)', meaning: 'The bits after the binary point of 1.xxx. The leading 1 itself is not stored.' },
      { term: 'Hidden bit', meaning: 'The implicit leading 1 of a normal floating-point number.' },
      { term: 'Infinity / NaN', meaning: 'Special values with an all-1s exponent field: fraction 0 is infinity, any other fraction is NaN ("not a number").' },
    ],
    lab: { id: 'float', caption: 'Press 1 and step through the fields: sign 0, exponent field 127 (so 2⁰), fraction 0. Then press −2.5 and compare: only the sign bit differs from 2.5. Click bits to change them, and set every exponent bit to 1 with a zero fraction to see infinity.' },
    internals: [
      '**Decode.** The value of a normal float is (−1)^sign × (1 + fraction/2²³) × 2^(exponent field − 127). The CPU applies this formula in hardware. On x86-64, floating-point numbers live in separate registers (XMM) and use separate instructions.',
      '**Reserved fields.** Two exponent field values are reserved. All 1s (255) means infinity or NaN. All 0s means zero or a **subnormal** number: a tiny value with no hidden 1. That is why +0 and −0 both exist in floating point (they compare equal).',
      '**Sign is separate.** The sign is its own bit (sign-magnitude), not two\'s complement. Negating a float flips just the top bit.',
    ],
    experiments: [
      'Example 1: 1.0 = 1.0 × 2⁰ → sign 0, exponent field 0 + 127 = 0111 1111, fraction 0 → 0 01111111 000…0 = 0x3F800000.',
      'Example 2: 2.5 = 10.1 in binary = 1.01 × 2¹ → sign 0, exponent field 128 = 1000 0000, fraction 0100…0 → 0x40200000. −2.5 only sets the sign bit: 0xC0200000.',
      'Example 3: 0.5 = 1.0 × 2⁻¹ → exponent field −1 + 127 = 126 = 0111 1110, fraction 0 → 0x3F000000. The bias turns a negative exponent into a positive field.',
      'In the lab, press Infinity and read the exponent field (255) and the fraction (0).',
    ],
    debug: { brief: 'A student encodes 4.0 as a float with the exponent field 0000 0010, "because 4 = 1.0 × 2²". Use the lab to check what 0000 0010 really means.', hint: 'Type 4 in the lab and read the exponent field. What has to be added to the real exponent?', rootCause: 'The field stores exponent + 127. 0000 0010 means 2 − 127 = −125, a tiny number near 2⁻¹²⁵. 4.0 needs 2 + 127 = 129 = 1000 0001 (0x40800000).', fix: 'Always add the bias (127 for float, 1023 for double) before writing the exponent field.' },
    quiz: [
      { q: 'How many exponent bits does an IEEE 754 float have?', options: ['8', '11', '23', '7'], answer: 0, explain: '1 sign + 8 exponent + 23 fraction = 32 bits. 11 is the exponent size of a double.' },
      { q: 'How does the float encoding of −2.5 differ from that of 2.5?', options: ['Only the sign bit is different', 'Every bit is inverted', 'It is the two\'s complement of the whole pattern', 'Only the exponent is different'], answer: 0, explain: 'IEEE 754 stores the sign as a separate bit. Two\'s complement is for integers; the exponent and fraction of −2.5 are the same as those of 2.5.' },
      { q: 'A float\'s exponent field is 130. What power of 2 does it stand for?', options: ['2³', '2¹³⁰', '2²', '2⁻³'], answer: 0, explain: 'Subtract the bias: 130 − 127 = 3.' },
      { q: 'Why is the leading 1 of a normal float not stored?', options: ['It is always 1, so storing it would waste a bit', 'It is stored in the sign bit', 'It is stored in the exponent field', 'Floats cannot start with 1'], answer: 0, explain: 'After moving the binary point to just after the first 1, every normal number starts with 1., so the hardware adds it back and the 23 stored bits all go to the fraction.' },
    ],
    practical: { task: 'In the float encoding of 1.0, what decimal number is stored in the 8 exponent bits?', accept: ['127'], hint: '1.0 = 1.0 × 2⁰; add the bias.', explain: '0 + 127 = 127 (0111 1111).' },
  }),

  L({
    id: 'm1-float.3', title: 'Rounding',
    summary: 'A value that does not fit the fraction bits is rounded to the nearest float. So == on computed results is unreliable.',
    prerequisites: ['m1-float.2'],
    intro: [
      'A format\'s **precision** is how many significant bits it keeps. A float keeps 24 (23 stored plus the hidden 1), about 7 decimal digits. A double keeps 53, about 15–16 decimal digits. A value that needs more bits goes through **rounding**: it becomes the nearest value the format can hold.',
      'That happens to 0.1, whose bits repeat forever. It happens to large integers too: 16777217 = 2²⁴ + 1 needs 25 significant bits, so a float stores 16777216. Each arithmetic result is rounded again, so each **rounding error** is small, but they can add up.',
      'So **never test computed floating-point values for exact equality**. With doubles, 0.1 + 0.2 gives 0.30000000000000004, while 0.3 is stored as 0.29999999999999999. They are different doubles, so the test says "not equal". Instead, accept values that are close: |a − b| < a small **tolerance**.',
    ],
    terms: [
      { term: 'Rounding', meaning: 'Replacing a value by the nearest value the format can represent.' },
      { term: 'Precision', meaning: 'How many significant bits a format keeps: 24 for float, 53 for double.' },
      { term: 'Rounding error', meaning: 'The difference between the true value and the rounded, stored value.' },
      { term: 'Tolerance', meaning: 'A small allowed difference that decides two floating-point values are "equal enough".' },
    ],
    lab: { id: 'float', caption: 'Press 0.1, 0.2 and 0.3 and read "Stored exactly as" for each: none is exactly the decimal you typed. Then press 16777217 and see that the float stored is 16777216. Type 16777218: it is exact, because floats near 2²⁴ are 2 apart.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    float big = 16777217;       // 2 to the 24th, plus 1\n    printf("%.1f\\n", big);\n    double sum = 0.1 + 0.2;\n    printf("%.17g\\n", sum);\n    printf("%.17g\\n", 0.3);\n    printf("%d\\n", sum == 0.3);\n    return 0;\n}\n`, note: 'You do not need to read the C yet. The first line stores 16777217 in a float and prints 16777216.0: the odd number was rounded. Next, the program adds the doubles 0.1 and 0.2 and prints the result and the stored 0.3 with 17 digits; they differ in the last digits. The last line asks whether they are exactly equal and prints 0, meaning "no".' },
    internals: [
      '**Round.** The default rule is **round to nearest, ties to even**. Pick the nearest representable value. If the true value is exactly halfway between two, pick the one whose last fraction bit is 0. 16777217 is exactly halfway between 16777216 and 16777218, and 16777216 is the "even" one.',
      '**Spacing.** Floats are not evenly spaced. Between 1 and 2, neighbouring floats are 2⁻²³ apart. Between 2²⁴ and 2²⁵ they are 2 apart. The relative error, not the absolute error, stays roughly the same size.',
      '**Luck.** Details (optional): with gcc on x86-64, the float sum 0.1f + 0.2f happens to round to exactly the float nearest 0.3, so that comparison says "equal". That is luck, not correctness: the double version says "not equal". Rely on neither.',
    ],
    experiments: [
      'Example 1: 16777217 as a float. It needs 25 significant bits but a float keeps 24, so it is rounded to 16777216. 16777218 needs only 24 (its lowest bit is 0) and is stored exactly.',
      'Example 2: 0.1 + 0.2 as doubles. Each is rounded when stored, and the sum is rounded again. The result, 0.30000000000000004, is one double above the double nearest 0.3, so an "exactly equal" test fails.',
      'Example 3: money. Store amounts in whole cents (an integer: 1999 for 19.99), not in a float. Integers below 2²⁴ (float) or 2⁵³ (double) need no rounding at all.',
      'In the lab, type 0.1 and count the digits that match in "Stored exactly as".',
    ],
    debug: { brief: 'A program adds 0.1 (as a double) ten times and then checks whether the total is exactly 1.0. The check fails. Use the lab to see why.', hint: 'Press 0.1 and look at the stored value. What happens when that small error is added ten times, with a new rounding after each addition?', rootCause: '0.1 is stored slightly off, and each of the ten additions rounds again. The errors add up, so the total is very close to 1.0 but not exactly 1.0, and an exact comparison fails.', fix: 'Compare with a tolerance (is the difference smaller than 1e-9?), or count in integers (ten steps of 1, then divide by 10 once).' },
    quiz: [
      { q: 'What does an exact comparison of the doubles 0.1 + 0.2 and 0.3 give with gcc on x86-64 Linux?', options: ['Not equal', 'Equal', 'An error', 'It depends on the run'], answer: 0, explain: 'The rounded 0.1 + 0.2 is 0.30000000000000004 and the rounded 0.3 is 0.29999999999999999: two different doubles. The result is the same every run, because the rounding is fully defined.' },
      { q: 'Why can a float not store 16777217 (2²⁴ + 1) exactly?', options: ['A float has only 24 significant bits, and this number needs 25', 'It is larger than the largest float', 'The 8 exponent bits cannot reach 2²⁴', 'Odd numbers can never be stored in a float'], answer: 0, explain: '23 stored fraction bits + the hidden 1 = 24 bits of precision. Floats go up to about 3.4 × 10³⁸, and small odd numbers such as 3 are exact.' },
      { q: 'What is the safest way to check whether two computed doubles a and b are "equal"?', options: ['Check that |a − b| is smaller than a small tolerance', 'Check a == b', 'Round both to integers first', 'Compare their exponent fields'], answer: 0, explain: 'Rounding errors make exact equality unreliable. Rounding to integers loses the fraction entirely, and equal exponents say nothing about the fractions.' },
      { q: 'About how many significant decimal digits does a float keep?', options: ['About 7', 'About 16', 'Exactly 23', 'About 38'], answer: 0, explain: '24 bits ≈ 7.2 decimal digits. About 16 is a double; 23 is the number of stored fraction bits; 38 relates to the largest exponent (10³⁸).' },
    ],
    practical: { task: 'Which value does a float store for 16777219 (2²⁴ + 3)? Type the integer.', accept: ['16777220'], hint: 'Near 2²⁴ the floats are 2 apart: 16777218 and 16777220 are neighbours, and 16777219 is halfway. Ties go to the "even" one: the one whose last fraction bit is 0.', explain: '16777218 = 2²⁴ + 2 has fraction bits ending in 1 (2 ÷ 2 = 1, odd), 16777220 = 2²⁴ + 4 ends in 0 (4 ÷ 2 = 2, even). Ties to even pick 16777220.' },
  }),
];
