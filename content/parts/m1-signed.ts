import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 1, status: 'ready' });

// m1-signed split into 2 one-idea lessons. These come before the C course: each part is built around
// the parent's signedunsigned lab, and the programs are only something to run and read the output of.
export const parts: Lesson[] = [
  L({
    id: 'm1-signed.1', title: 'Unsigned range',
    summary: 'An n-bit unsigned number holds every whole number from 0 to 2ⁿ − 1.',
    prerequisites: ['m1-arith'],
    intro: [
      'A computer stores a number in a fixed number of bits, such as 8, 16, 32 or 64. An **unsigned** number spends all of those bits on the size of the value, so it is never negative.',
      'n bits give 2ⁿ different patterns. The smallest is all 0s, which is 0. The largest is all 1s, which is 2ⁿ − 1. **An n-bit unsigned number holds 0 … 2ⁿ − 1**: 8 bits hold 0 … 255, 16 bits hold 0 … 65535, and 32 bits hold 0 … 4294967295.',
      'That set of values is the type\'s **range**. A value outside it cannot be stored in that many bits. 256 needs a 9th bit, which an 8-bit unsigned number does not have. In C these fixed-width types are named uint8_t, uint16_t, uint32_t and uint64_t.',
    ],
    terms: [
      { term: 'Unsigned', meaning: 'A number whose bits all count towards its size, so it is never negative.' },
      { term: 'Range', meaning: 'The smallest and largest values a number of a given width can hold.' },
      { term: 'uint8_t, uint16_t …', meaning: 'The names C gives to unsigned integer types of exactly 8, 16, 32 or 64 bits. The lab uses them as labels.' },
    ],
    lab: { id: 'signedunsigned', caption: 'Press "all 1s" and read the "as uint8_t (unsigned)" value: 255, the largest 8-bit unsigned number. Click bits off one by one and watch it shrink to 0. Switch to 16 bits and press "all 1s" again. The table lists the unsigned range for every width; ignore the signed column for now.' },
    program: { code: `#include <stdio.h>\n#include <limits.h>\n\nint main(void) {\n    printf("8 bits:  0 ... %d\\n", UCHAR_MAX);\n    printf("16 bits: 0 ... %d\\n", USHRT_MAX);\n    printf("32 bits: 0 ... %u\\n", UINT_MAX);\n    return 0;\n}\n`, note: 'You do not need to read the C yet. The program asks the compiler for the largest value of its 8-, 16- and 32-bit unsigned types and prints them: 255, 65535 and 4294967295. Each is 2ⁿ − 1 for its width.' },
    internals: [
      '**Why 2ⁿ − 1.** All n bits set is 1 + 2 + 4 + … + 2ⁿ⁻¹. Adding 1 to that pattern carries through every column and gives 1 followed by n zeros, which is 2ⁿ. So the all-ones pattern is one less: 2ⁿ − 1.',
      '**Doubling.** Each extra bit doubles the number of patterns. 8 bits give 256 values, 16 bits 65 536, 32 bits about 4.3 billion and 64 bits about 1.8 × 10¹⁹.',
      '**C types.** Details (optional): on x86-64 Linux with gcc, C\'s unsigned char is 8 bits, unsigned short 16, unsigned int 32 and unsigned long 64. Their limits are named UCHAR_MAX, USHRT_MAX, UINT_MAX and ULONG_MAX in the header limits.h.',
    ],
    experiments: [
      'Example 1: 4 bits → 2⁴ = 16 patterns, from 0000 (0) to 1111 (15). 15 = 2⁴ − 1.',
      'Example 2: 8 bits → 1111 1111 = 128 + 64 + 32 + 16 + 8 + 4 + 2 + 1 = 255 = 2⁸ − 1. Adding 1 needs a 9th bit: 1 0000 0000 = 256.',
      'Example 3: 16 bits → 0 … 65535. A count of 70 000 people does not fit in 16 unsigned bits. It needs at least 17 bits (2¹⁷ − 1 = 131071).',
      'In the lab, set 16 bits and press "all 1s": the value is 65535 and the hex is 0xFFFF.',
    ],
    debug: { brief: 'A student says an 8-bit unsigned number can hold 0 … 256, "because there are 256 values". Use the lab to check the top of the range.', hint: 'Press "all 1s" in 8-bit mode. What is the largest value?', rootCause: 'There are 256 values, but one of them is 0, so they are 0 … 255. 256 is 1 0000 0000 and needs 9 bits.', fix: 'The range is 0 … 2ⁿ − 1: count of patterns minus one, because the count starts at 0.' },
    quiz: [
      { q: 'What is the largest value an 8-bit unsigned number can hold?', options: ['255', '256', '127', '128'], answer: 0, explain: 'All 8 bits set: 2⁸ − 1 = 255. 256 would need a 9th bit, and 127 is the top of the SIGNED 8-bit range (next lesson).' },
      { q: 'How many different values can 10 bits hold?', options: ['1024', '1023', '100', '20'], answer: 0, explain: 'Each bit doubles the count: 2¹⁰ = 1024 patterns, which as unsigned are 0 … 1023.' },
      { q: 'What is the smallest value of any unsigned number?', options: ['0', '−1', '1', 'It depends on the number of bits'], answer: 0, explain: 'All bits 0 means 0, and unsigned numbers have no negative values, whatever the width.' },
      { q: 'What is the range of a 16-bit unsigned number?', options: ['0 … 65535', '0 … 65536', '−32768 … 32767', '0 … 32767'], answer: 0, explain: '2¹⁶ − 1 = 65535. −32768 … 32767 is the signed 16-bit range.' },
    ],
    practical: { task: 'What is the largest value a 12-bit unsigned number can hold?', accept: ['4095', '0xfff'], hint: '2¹² − 1', explain: '2¹² = 4096, so the largest value is 4095 (0xFFF).' },
  }),

  L({
    id: 'm1-signed.2', title: 'Signed range',
    summary: 'In a signed number the top bit has a negative weight. So n bits hold −2ⁿ⁻¹ … 2ⁿ⁻¹ − 1.',
    prerequisites: ['m1-signed.1'],
    intro: [
      'A **signed** number can also be negative. It uses the same n bits, but **the top bit, the MSB (most significant bit), has a negative weight**. For 8 bits the place values are −128, 64, 32, 16, 8, 4, 2, 1.',
      'So 0111 1111 is still 127, the largest signed 8-bit value. 1000 0000 is −128, the smallest. 1111 1111 is −128 + 127 = −1. Any pattern with the top bit set is negative. This encoding is **two\'s complement**; the next lesson shows how to negate a number in it. C names its fixed-width signed types int8_t, int16_t, int32_t and int64_t.',
      'The bits do not say which reading is meant. 1111 1111 is 255 as unsigned and −1 as signed. A program must know the **type** of a value to know how to read its bits.',
    ],
    terms: [
      { term: 'Signed', meaning: 'A number that can be negative: its top bit has a negative weight.' },
      { term: 'MSB', meaning: 'Most significant bit: the leftmost bit, with the largest weight.' },
      { term: 'Two\'s complement', meaning: 'The signed encoding every modern CPU uses: the MSB has weight −2ⁿ⁻¹.' },
      { term: 'int8_t, int16_t …', meaning: 'The names C gives to signed integer types of exactly 8, 16, 32 or 64 bits.' },
    ],
    lab: { id: 'signedunsigned', caption: 'Press "only MSB" and read both values: 128 as unsigned, −128 as signed. Press "max signed" (127) and "all 1s" (−1 signed, 255 unsigned). Press Next step to add the signed weights one 1-bit at a time. The table shows the signed range for each width.' },
    program: { code: `#include <stdio.h>\n#include <limits.h>\n\nint main(void) {\n    printf("8 bits:  %d ... %d\\n", SCHAR_MIN, SCHAR_MAX);\n    printf("16 bits: %d ... %d\\n", SHRT_MIN, SHRT_MAX);\n    printf("32 bits: %d ... %d\\n", INT_MIN, INT_MAX);\n    return 0;\n}\n`, note: 'You do not need to read the C yet. The program asks the compiler for the smallest and largest values of its 8-, 16- and 32-bit signed types. Each range has one more negative value than positive: −128 … 127, −32768 … 32767, −2147483648 … 2147483647.' },
    internals: [
      '**Range.** The smallest value is only the MSB set, −2ⁿ⁻¹. The largest is every bit except the MSB, 2ⁿ⁻¹ − 1. Half of the 2ⁿ patterns are negative (MSB 1) and half are 0 or positive (MSB 0). 0 takes one of the non-negative ones, so there is one more negative value than positive.',
      '**Two readings.** Signed and unsigned of the same width agree on every pattern whose MSB is 0. They differ only when the MSB is 1, and then by exactly 2ⁿ: 255 − 256 = −1, 128 − 256 = −128.',
      '**Standard.** Details (optional): C17 also allowed two older signed encodings (the next lesson shows one of them). gcc on x86-64 uses two\'s complement, and C23 requires it.',
    ],
    experiments: [
      'Example 1: 1000 0000 → only the MSB is set: −128. As unsigned the same bits are 128.',
      'Example 2: 1111 1110 → −128 + 64 + 32 + 16 + 8 + 4 + 2 = −2. As unsigned: 254. The two readings differ by 256.',
      'Example 3: 0000 0101 → the MSB is 0, so signed and unsigned agree: 5.',
      'In the lab, set 16 bits and press "only MSB": the signed value is −32768.',
    ],
    debug: { brief: 'A student reads the signed byte 1000 0011 as −3, "because the top bit is the minus sign". Use the lab to check.', hint: 'Set the bits 1000 0011 and step through the signed weights.', rootCause: 'The top bit is not a minus sign; it has the weight −128. −128 + 2 + 1 = −125. Reading it as "minus 3" is sign-magnitude, which modern CPUs do not use.', fix: 'Add the weights: the MSB counts −128 (for 8 bits) and every other bit counts its usual positive weight.' },
    quiz: [
      { q: 'The byte 1000 0000 is read as a signed 8-bit number. What value is it?', options: ['−128', '128', '−0', '0'], answer: 0, explain: 'The MSB has weight −128 and no other bits are set.' },
      { q: 'The byte 1111 1110 is read first as unsigned, then as signed. What are the two values?', options: ['254 and −2', '254 and −126', '−2 and 254', '126 and −126'], answer: 0, explain: 'Unsigned: 128 + 64 + 32 + 16 + 8 + 4 + 2 = 254. Signed: the MSB weighs −128, so −128 + 126 = −2. −126 comes from treating the top bit as a plain minus sign, which two\'s complement does not do.' },
      { q: 'What is the range of a signed 16-bit number?', options: ['−32768 … 32767', '−32767 … 32767', '0 … 65535', '−32768 … 32768'], answer: 0, explain: '−2¹⁵ … 2¹⁵ − 1. There is one more negative value than positive because zero uses one of the non-negative patterns. 0 … 65535 is the unsigned range.' },
      { q: 'Which 8-bit pattern is the largest signed value?', options: ['0111 1111', '1111 1111', '1000 0000', '0000 0001'], answer: 0, explain: 'The MSB must be 0 (otherwise the number is negative), and every other bit 1: 127. 1111 1111 is −1 when read as signed.' },
    ],
    practical: { task: 'What is the smallest value a signed 8-bit number can hold?', accept: ['-128', '−128'], hint: 'Only the MSB set.', explain: '1000 0000 = −128 = −2⁷.' },
  }),
];
