import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 1, status: 'ready' });

// m1-bits split into 4 one-idea lessons, each built around the 'bits' lab. The learner knows no C yet.
export const m1BitsParts: Lesson[] = [
  L({
    id: 'm1-bits.1', title: 'Bits',
    summary: 'One bit has 2 values. Every extra bit doubles the number of patterns: n bits give 2ⁿ.',
    prerequisites: ['m1-signals'],
    intro: [
      'One **bit** says only 0 or 1. To represent more than two things, put bits side by side. Each different arrangement of 0s and 1s is a **pattern**.',
      'Two bits give four patterns: 00, 01, 10, 11. Three bits give eight. Each extra bit doubles the count: every old pattern appears once with the new bit 0 and once with it 1. **n bits give 2ⁿ patterns** (2 multiplied by itself n times).',
      'Bit positions are numbered from **0 at the right**. The rightmost bit is the **LSB** (least significant bit). The leftmost is the **MSB** (most significant bit).',
    ],
    terms: [
      { term: 'Bit', meaning: 'Binary digit: a single 0 or 1.' },
      { term: 'Pattern', meaning: 'One arrangement of 0s and 1s in a group of bits.' },
      { term: '2ⁿ', meaning: '2 multiplied by itself n times: 2³ = 2 × 2 × 2 = 8.' },
      { term: 'LSB / MSB', meaning: 'Least / Most Significant Bit: the rightmost (position 0) and the leftmost bit.' },
    ],
    lab: { id: 'bits', props: { width: 8 }, caption: 'Click "4 bits" and click any bit to flip it. Read "Patterns with 4 bits": 2^4 = 16. Now click "8 bits" and "16 bits": each width shows how many patterns that many bits can make. Ignore the other rows for now.' },
    internals: [
      '**Store.** Inside the chip, each bit is one wire or one tiny storage cell, either HIGH or LOW.',
      '**Group.** A group of n bits is n of them side by side, read together as one pattern.',
      '**Grow.** Patterns grow fast: 8 bits give 256, 16 bits give 65,536, 32 bits give 4,294,967,296. Doubling at every step is why a few more bits buy a lot more room.',
    ],
    experiments: [
      'Example 1: Two bits make exactly four patterns: 00, 01, 10, 11. That is 2² = 4.',
      'Example 2: Three bits make eight. Take the four 2-bit patterns with a 0 in front (000, 001, 010, 011), then the same four with a 1 in front (100, 101, 110, 111). 2³ = 8.',
      'Example 3: In the lab, switch from 4 bits to 8 bits. "Patterns" goes from 16 to 256. Four extra bits double the count four times: 16 × 2 × 2 × 2 × 2 = 256.',
    ],
    debug: {
      brief: 'A student needs to give each of 20 rooms its own bit pattern and picks 4 bits, "because 4 × 5 = 20". Two rooms end up sharing a pattern. Why?',
      hint: 'How many different patterns do 4 bits have?',
      rootCause: '4 bits have only 2⁴ = 16 patterns, fewer than 20 rooms. The count of patterns is 2ⁿ, not a multiple of n.',
      fix: 'Use 5 bits: 2⁵ = 32 patterns, enough for 20 rooms.',
    },
    quiz: [
      { q: 'How many different patterns can 12 bits make?', options: ['4096', '12', '144', '2048'], answer: 0, explain: '2¹² = 4096. 2048 is 2¹¹, one bit fewer.' },
      { q: 'How many different patterns can 3 bits make?', options: ['8', '3', '6', '9'], answer: 0, explain: '2³ = 8: 000, 001, 010, 011, 100, 101, 110, 111.' },
      { q: 'You add one more bit to a group. What happens to the number of patterns?', options: ['It doubles', 'It goes up by one', 'It goes up by two', 'It stays the same'], answer: 0, explain: 'Every old pattern appears twice, once with the new bit 0 and once with it 1.' },
      { q: 'In a group of bits, which position is bit 0?', options: ['The rightmost bit', 'The leftmost bit', 'The middle bit', 'Whichever bit is 0'], answer: 0, explain: 'Positions are numbered from 0 at the right. Bit 0 is the LSB.' },
    ],
    practical: { task: 'How many different patterns can 5 bits make? (type a number)', accept: ['32'], hint: '2 multiplied by itself 5 times.', explain: '2⁵ = 2 × 2 × 2 × 2 × 2 = 32.' },
  }),

  L({
    id: 'm1-bits.2', title: 'Bytes',
    summary: 'A byte is 8 bits and 256 patterns. It is the smallest piece of memory with its own address.',
    prerequisites: ['m1-bits.1'],
    intro: [
      'A **byte** is a group of **8 bits**. It has 2⁸ = **256** patterns. Read as a count, they are the values 0 to 255: 256 values, because counting starts at 0.',
      'Memory is a long street of bytes. Each byte has its own **address**, a number that says where it is, like a house number. A value bigger than one byte takes several bytes at consecutive addresses. Bits have no addresses: **the byte is the smallest piece of memory you can point to**.',
      'Read as a number, each bit position has a **place value**. Bit 0 (the LSB) is worth 1, and each position to the left is worth twice as much: bit k is worth 2ᵏ. Bit 7, the MSB, is worth 128.',
    ],
    terms: [
      { term: 'Byte', meaning: '8 bits. The smallest individually addressable unit of memory on modern computers.' },
      { term: 'Address', meaning: 'A number that identifies one byte of memory.' },
      { term: 'Place value', meaning: 'What a bit position is worth when the bits are read as a number: bit k is worth 2ᵏ.' },
    ],
    lab: { id: 'bits', props: { width: 8 }, caption: 'Keep the width at 8 bits (a byte). Press "clear", then "all 1s": the unsigned decimal goes from 0 to 255. Each bit shows its place value under it (1, 2, 4 … 128); click one bit at a time to see its value alone. Ignore the hex, octal and signed rows for now.' },
    internals: [
      '**Address.** Memory is a numbered row of boxes, one byte each. A 4-byte value stored at address 1000 occupies addresses 1000, 1001, 1002 and 1003.',
      '**Read-modify-write.** The CPU reads and writes memory in whole bytes (often several at once). To change one bit, it reads the byte, changes the bit and writes the byte back.',
      '**Size.** Details (optional): the C standard says a byte has at least 8 bits. On every common computer today, including x86-64 Linux, it has exactly 8.',
    ],
    experiments: [
      'Example 1: Press "all 1s" with width 8. The value is 255: 128 + 64 + 32 + 16 + 8 + 4 + 2 + 1. It is the largest of the 256 values, since the first one is 0.',
      'Example 2: Press "clear", then click only bit 6 (second from the left). The value is 64 = 2⁶.',
      'Example 3: A value that needs 2 bytes is stored at address 500. It occupies addresses 500 and 501: one address per byte.',
    ],
    debug: {
      brief: 'A student says "a 4-byte value starting at address 1000 ends at address 1031, because it has 32 bits". What is wrong?',
      hint: 'What gets an address: a bit or a byte?',
      rootCause: 'Addresses count bytes, not bits. 4 bytes take 4 addresses: 1000 to 1003. 1000 to 1031 would give every bit its own address.',
      fix: 'Divide the bit count by 8 to get the number of bytes, and so the number of addresses: 32 bits = 4 bytes = 4 addresses.',
    },
    quiz: [
      { q: 'How many bits are in a byte?', options: ['8', '4', '16', '10'], answer: 0, explain: 'A byte is 8 bits. 4 bits is a nibble (next part).' },
      { q: 'What is the largest value a byte can hold, counting from 0?', options: ['255', '256', '128', '8'], answer: 0, explain: 'There are 256 patterns, and the first one is 0, so the largest is 255.' },
      { q: 'A 4-byte value starts at address 1000. Which addresses does it occupy?', options: ['1000, 1001, 1002, 1003', '1000 only', '1000, 1004, 1008, 1012', '1000 to 1031'], answer: 0, explain: 'Every byte has its own address, so 4 bytes take 4 consecutive addresses. Bits do not have addresses.' },
      { q: 'Bit 6 of a byte is 1 and all the others are 0. What is the value?', options: ['64', '6', '32', '128'], answer: 0, explain: 'Bit k is worth 2ᵏ, and 2⁶ = 64. 128 is bit 7.' },
    ],
    practical: { task: 'How many different values can one byte hold? (type a number)', accept: ['256'], hint: '2 to the power of the number of bits.', explain: '2⁸ = 256 values, from 0 to 255.' },
  }),

  L({
    id: 'm1-bits.3', title: 'Nibbles',
    summary: 'A nibble is 4 bits: half a byte, with 16 patterns.',
    prerequisites: ['m1-bits.2'],
    intro: [
      'A **nibble** is **4 bits**: half a byte, a small bite. It has 2⁴ = **16** patterns, the values 0 to 15.',
      'Every byte splits into two nibbles. The **high nibble** is bits 7 to 4, the left half. The **low nibble** is bits 3 to 0, the right half. Byte 1010 0101 has high nibble 1010 and low nibble 0101.',
      'Bit patterns are usually written with a space between the nibbles. Four digits are much easier to read than eight in a row.',
    ],
    terms: [
      { term: 'Nibble', meaning: '4 bits: half a byte, 16 patterns.' },
      { term: 'High / low nibble', meaning: 'The left (bits 7–4) and right (bits 3–0) halves of a byte.' },
    ],
    lab: { id: 'bits', props: { width: 8 }, caption: 'Click "4 bits (nibble)" and press "all 1s": the value is 15 and "Patterns" is 16. Switch back to 8 bits: the Binary row prints the byte as two groups of 4, the high nibble on the left and the low nibble on the right.' },
    internals: [
      '**Just a name.** Hardware does not store nibbles separately. Memory is addressed in bytes, and a nibble is a name for half of one.',
      '**One symbol each.** Nibbles matter to people. One nibble has exactly 16 patterns, so each can get a single symbol. A byte is then two symbols instead of eight 0s and 1s.',
      '**Nibble carry.** Details (optional): x86 CPUs keep an "auxiliary carry" flag that records a carry out of the low nibble during addition. Old decimal-arithmetic instructions use it.',
    ],
    experiments: [
      'Example 1: Width 4, "all 1s": 1111 = 8 + 4 + 2 + 1 = 15, the largest nibble. 16 patterns, counting from 0.',
      'Example 2: The byte 1100 0011 has high nibble 1100 and low nibble 0011. Read separately, they are 12 and 3.',
      'Example 3: 4 bytes are 32 bits, which is 8 nibbles. Each byte holds exactly two.',
    ],
    debug: {
      brief: 'A student copies the byte 10100101 by hand and writes 1010010 1, splitting it as "seven and one". Reading it back later, they cannot tell which half is which. What convention would have helped?',
      hint: 'How many bits are in each half of a byte?',
      rootCause: 'The groups were split at the wrong place. A byte is two nibbles of 4 bits each, and writing them as two groups of 4 makes the halves obvious.',
      fix: 'Write 1010 0101: high nibble 1010, low nibble 0101.',
    },
    quiz: [
      { q: 'How many patterns does a nibble have?', options: ['16', '4', '8', '256'], answer: 0, explain: '2⁴ = 16. 256 is a whole byte.' },
      { q: 'What is the largest value a nibble can hold?', options: ['15', '16', '4', '255'], answer: 0, explain: '16 patterns, starting at 0, so the largest is 1111 = 15.' },
      { q: 'What is the high nibble of the byte 0110 1001?', options: ['0110', '1001', '01', '1001 0110'], answer: 0, explain: 'The high nibble is the left half, bits 7 to 4: 0110.' },
      { q: 'How many nibbles are in one byte?', options: ['2', '4', '8', '16'], answer: 0, explain: '8 bits ÷ 4 bits = 2 nibbles.' },
    ],
    practical: { task: 'How many nibbles are in 4 bytes? (type a number)', accept: ['8'], hint: 'Each byte holds two nibbles.', explain: '4 bytes × 2 nibbles = 8 nibbles (32 bits ÷ 4).' },
  }),

  L({
    id: 'm1-bits.4', title: 'Machine words',
    summary: 'A word is the natural chunk of bits a CPU works with. Its size depends on the CPU.',
    prerequisites: ['m1-bits.3'],
    intro: [
      'A **word** is the natural chunk of data a CPU handles in one step: its handful. **Its size depends on the architecture** (the CPU design). Common word sizes are 16, 32 and 64 bits.',
      'Your PC is very likely **x86-64**. Each general-purpose **register**, one of the CPU\'s own small storage slots for the values it is working on, holds 64 bits (8 bytes). A 64-bit CPU adds, compares and moves 64 bits at once.',
      'The word "word" is used loosely. For historical reasons, Intel\'s x86 manuals still call 16 bits a "word", 32 bits a "doubleword" and 64 bits a "quadword". So always ask: word on which CPU, in whose documents?',
    ],
    terms: [
      { term: 'Word', meaning: 'An architecture-dependent unit of data, commonly 16, 32 or 64 bits.' },
      { term: 'Architecture', meaning: 'A CPU design and its instruction set, such as x86-64 or ARM64.' },
      { term: 'Register', meaning: 'A small, very fast storage slot inside the CPU. On x86-64 the general-purpose registers hold 64 bits.' },
    ],
    lab: { id: 'bits', props: { width: 8 }, caption: 'Click "16 bits", then "32 bits", and press "all 1s" each time. Read "Patterns" and "Bytes": 16 bits are 2 bytes, 32 bits are 4 bytes. A 64-bit x86-64 register is twice as wide again (8 bytes); the lab stops at 32.' },
    program: {
      code: `#include <stdio.h>\n\nint main(void) {\n    // sizes in bytes on x86-64 Linux\n    printf("char  : %zu byte\\n", sizeof(char));\n    printf("short : %zu bytes\\n", sizeof(short));\n    printf("int   : %zu bytes\\n", sizeof(int));\n    printf("long  : %zu bytes\\n", sizeof(long));\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: watch the output. The program asks the compiler how many bytes each of four C number types takes on x86-64 Linux: 1, 2, 4 and 8. The 8-byte one (long) is exactly one 64-bit register.',
    },
    internals: [
      '**Load.** A CPU moves data between memory and its registers. One instruction can fill a 64-bit register with 8 bytes from 8 consecutive addresses.',
      '**Type sizes.** A language\'s number types follow the platform. On x86-64 Linux, C\'s long is 8 bytes. On 64-bit Windows the same C type is 4 bytes. Same CPU, different conventions.',
      '**Data models.** Details (optional): the C standard only guarantees minimum sizes. Linux on x86-64 uses the "LP64" model (long and addresses are 64 bits). 64-bit Windows uses "LLP64" (long stays 32 bits).',
    ],
    experiments: [
      'Example 1: Run the program. It prints char 1, short 2, int 4 and long 8 bytes: 8, 16, 32 and 64 bits.',
      'Example 2: In the lab, 32 bits shows "Bytes: 4" and 2^32 = 4,294,967,296 patterns. A 64-bit word has 2^64 patterns: more than 18 billion billion.',
      'Example 3: An Intel manual says an instruction moves a "word". In that manual a word is 16 bits (2 bytes), even on a 64-bit CPU.',
    ],
    debug: {
      brief: 'One document says "a word is 16 bits". A friend says "a word is 64 bits on my x86-64 PC". They argue about who is right. Who is?',
      hint: 'Does "word" have one fixed size?',
      rootCause: 'Both, in their own context. Intel\'s manuals use "word" for 16 bits for historical reasons; in the sense of "the CPU\'s natural chunk", an x86-64 CPU works with 64-bit registers.',
      fix: 'Say the size in bits or bytes ("a 64-bit value", "2 bytes") instead of "word" when it matters.',
    },
    quiz: [
      { q: 'How wide are the general-purpose registers of an x86-64 CPU?', options: ['64 bits (8 bytes)', '32 bits (4 bytes)', '16 bits (2 bytes)', '8 bits (1 byte)'], answer: 0, explain: 'The "64" in x86-64 is the register width: 64 bits = 8 bytes.' },
      { q: 'Is the size of a "word" the same on every computer?', options: ['No, it depends on the architecture', 'Yes, always 16 bits', 'Yes, always 32 bits', 'Yes, always 8 bits'], answer: 0, explain: 'A word is architecture-dependent: commonly 16, 32 or 64 bits.' },
      { q: 'In Intel\'s x86 manuals, how many bits is a "word"?', options: ['16', '64', '32', '8'], answer: 0, explain: 'For historical reasons Intel keeps "word" = 16 bits; 32 bits is a doubleword and 64 bits a quadword.' },
      { q: 'The program prints that long takes 8 bytes on x86-64 Linux. How many bits is that?', options: ['64', '8', '32', '16'], answer: 0, explain: '8 bytes × 8 bits = 64 bits, one full x86-64 register.' },
    ],
    practical: { task: 'How many bytes is a 64-bit word? (type a number)', accept: ['8'], hint: 'Divide the bits by 8.', explain: '64 bits ÷ 8 = 8 bytes.' },
  }),
];
