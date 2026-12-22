import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 1, status: 'ready' });

// m1-bitmask split into 4 parts, one operation each. These come before the C course: each part is built
// around the parent's 'bitmask' lab; the C program is only for watching, and its note says so.
export const m1BitmaskParts: Lesson[] = [
  L({
    id: 'm1-bitmask.1', title: 'Test a bit',
    summary: 'A one-bit mask and AND tell you whether a single bit is 1 or 0.',
    prerequisites: ['m1-shifts'],
    intro: [
      'Many values pack several yes/no facts into one number, one fact per bit. To work on one bit you need a **mask**: a number whose 1-bits mark the positions you care about. Think of a stencil laid over the value. A mask for bit k alone is `1 << k`, from the shift lesson. For bit 3 that is 0000 1000.',
      'To **test (check) a bit** means to find out whether it is 1. For bit k of x, AND x with the mask using C\'s bitwise AND operator, &: `x & (1 << k)`. AND with 0 gives 0, so every other bit is wiped out. AND with 1 keeps bit k as it was. **The result is 0 if bit k is 0, and non-zero (equal to the mask) if bit k is 1.**',
      'A second way: shift the bit you want down to position 0 and keep only that bit, `(x >> k) & 1`. This gives exactly 0 or 1.',
    ],
    terms: [
      { term: 'Mask', meaning: 'A bit pattern whose 1-bits select the positions to work on.' },
      { term: 'Test (check) a bit', meaning: 'Find out whether a given bit is 1, without changing the value.' },
      { term: '&', meaning: 'Bitwise AND: an AND gate applied to every bit position of two numbers.' },
    ],
    lab: { id: 'bitmask', caption: 'Choose "check" and pick bit k. Step through: the lab builds the mask 1 << k, then ANDs it with x. Bits 0, 2, 5 and 7 of the starting value are 1; try one of those and then a bit that is 0.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    unsigned int x = 0x0C;                  // binary 1100\n    printf("x & mask3 = %u\\n", x & (1u << 3));\n    printf("x & mask0 = %u\\n", x & (1u << 0));\n    printf("bit 2 = %u\\n", (x >> 2) & 1u);\n    printf("bit 1 = %u\\n", (x >> 1) & 1u);\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just run it and read the output. x is 1100. ANDing with the bit-3 mask 1000 leaves 8 (non-zero: bit 3 is set). ANDing with the bit-0 mask 0001 leaves 0 (bit 0 is clear). The shift-then-AND way gives exactly 1 for bit 2 and 0 for bit 1.' },
    internals: [
      '**One instruction.** Testing a bit is one CPU instruction. x86-64 has TEST, which ANDs two values only to set the flags (the zero flag says whether the result was 0). It throws the result away, so x is not changed.',
      '**Non-zero, not 1.** The result of x & mask is either 0 or the mask itself, never 1 (unless the mask is bit 0). So ask "is it non-zero?", not "is it 1?".',
    ],
    experiments: [
      'Example 1: x = 1010 0101, test bit 2. Mask = 0000 0100. x & mask = 0000 0100 = 4. That is non-zero, so bit 2 is 1.',
      'Example 2: same x, test bit 3. Mask = 0000 1000. x & mask = 0000 0000 = 0, so bit 3 is 0.',
      'Example 3: x = 0101 1010, test bit 4 the other way. x >> 4 = 0000 0101, and 0101 & 1 = 1. So bit 4 is 1.',
      'In the lab, check every bit k from 0 to 7 of the starting value and write down the 8 answers. Read together, they spell the number itself.',
    ],
    debug: { brief: 'Someone tests bit 3 of x = 1100 by asking "is x & (1 << 3) equal to 1?". The answer is "no", even though bit 3 is set. Why?', hint: 'Work out x & 1000. Is the result 1?', rootCause: 'x & 1000 is 1000, which is 8, not 1. The AND keeps the bit in its own position. Comparing with 1 is only right for bit 0.', fix: 'Ask whether x & mask is non-zero, or shift first: (x >> 3) & 1 is exactly 1.' },
    quiz: [
      { q: 'x = 0110. What is x & 0100?', options: ['0100', '0110', '0010', '0000'], answer: 0, explain: 'Only bit 2 is 1 in both, so only bit 2 survives.' },
      { q: 'x = 1001 0000. Is bit 4 set?', options: ['Yes', 'No', 'Only if bit 7 is also set', 'It cannot be tested with a mask'], answer: 0, explain: 'Counting from bit 0 on the right, bits 7 and 4 are 1: x & 0001 0000 = 0001 0000, non-zero.' },
      { q: 'What is (0x5A >> 4) & 1? (0x5A = 0101 1010)', options: ['1', '0', '5', '10'], answer: 0, explain: '0x5A >> 4 = 0101, and its lowest bit is 1. So bit 4 of 0x5A is 1.' },
      { q: 'Which mask tests bit 0?', options: ['0000 0001', '0000 0000', '1000 0000', '1111 1110'], answer: 0, explain: '1 << 0 is 1: only the lowest bit is set.' },
    ],
    practical: { task: 'x = 1010 0101. Is bit 6 set? Type yes or no.', accept: ['no', 'n'], hint: 'Count from bit 0 on the right: bits 7 and 6 are the two leftmost.', explain: 'The two leftmost bits are 1 and 0: bit 7 is 1, bit 6 is 0. x & 0100 0000 = 0.' },
  }),

  L({
    id: 'm1-bitmask.2', title: 'Set a bit',
    summary: 'OR with a one-bit mask forces that bit to 1 and leaves every other bit unchanged.',
    prerequisites: ['m1-bitmask.1'],
    intro: [
      'To **set a bit** means to make it 1, whatever it was before, without touching any other bit. Like flipping a light switch on: if it was already on, it stays on.',
      'OR does this: **anything OR 1 is 1, and anything OR 0 stays what it was.** So OR x with the mask `1 << k`, using C\'s bitwise OR operator, |. Bit k becomes 1; every other bit is ORed with 0 and stays the same. In C: `x = x | (1 << k)`, or with the short form |=, `x |= (1 << k)`.',
      'Setting a bit that is already 1 changes nothing. That makes it safe to repeat.',
    ],
    terms: [
      { term: 'Set a bit', meaning: 'Force a bit to 1 without changing the others.' },
      { term: '|', meaning: 'Bitwise OR: an OR gate applied to every bit position.' },
      { term: '|=', meaning: 'Short form: x |= m means x = x | m.' },
    ],
    lab: { id: 'bitmask', caption: 'Choose "set" and a bit k that is 0 in the starting value (for example bit 3). Step through: the mask 1 << k is ORed with x, and only bit k changes. Then pick a bit that is already 1: nothing changes. (Click the bits of x to start from a different value.)' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    unsigned int flags = 0;           // 0000 0000\n    flags |= 1u << 0;                 // set bit 0\n    printf("flags = 0x%02x\\n", flags);\n    flags |= 1u << 3;                 // set bit 3\n    printf("flags = 0x%02x\\n", flags);\n    flags |= 1u << 3;                 // set bit 3 again\n    printf("flags = 0x%02x\\n", flags);\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just run it and read the output. flags starts at 0. Setting bit 0 gives 0x01; setting bit 3 as well gives 0x09 (0000 1001). Setting bit 3 a second time leaves 0x09: it was already 1.' },
    internals: [
      '**One instruction.** Setting a bit is one OR instruction on x86-64.',
      '**Many at once.** A mask with several 1-bits sets them all in one step: x | 0000 1001 sets bits 0 and 3 together.',
      '**Real flags.** Flags in network protocols and the Linux kernel are set this way. For example, Linux marks a network interface as up by setting its IFF_UP bit.',
    ],
    experiments: [
      'Example 1: x = 1010 0000, set bit 0. 1010 0000 | 0000 0001 = 1010 0001. Only bit 0 changed.',
      'Example 2: x = 1010 0000, set bit 5. Bit 5 is already 1, so 1010 0000 | 0010 0000 = 1010 0000. Nothing changes.',
      'Example 3: x = 0000 0000, set bits 1 and 2 with one mask, 0000 0110. The result is 0000 0110 = 6.',
      'In the lab, set bit 3, then set it again, and compare the two results.',
    ],
    debug: { brief: 'Someone tries to set bit 3 of x = 0000 0101 by ADDING 8, and it works. Later x is 0000 1101 and adding 8 gives 0001 0101. What went wrong?', hint: 'What happens in binary when you add 1000 to a number whose bit 3 is already 1?', rootCause: 'Adding carries: 1101 + 1000 = 1 0101. Bit 3 was already 1, so the addition carried into bit 4 and cleared bit 3. OR never carries.', fix: 'Use OR: x | 1000 sets bit 3 and leaves 0000 1101 unchanged.' },
    quiz: [
      { q: 'x = 0100. What is x after setting bit 0?', options: ['0101', '0100', '0001', '1100'], answer: 0, explain: '0100 | 0001 = 0101.' },
      { q: 'x = 1111 0000. What is x | 0001 0000?', options: ['1111 0000', '1110 0000', '0001 0000', '0000 0000'], answer: 0, explain: 'Bit 4 is already 1, so OR changes nothing.' },
      { q: 'Why does OR with a mask leave the other bits unchanged?', options: ['b OR 0 is always b', 'b OR 1 is always b', 'OR flips bits that are 0', 'OR only works on bit 0'], answer: 0, explain: 'The mask is 0 everywhere except bit k, and OR with 0 keeps the original bit.' },
      { q: 'Which operation sets bit 2 of x?', options: ['x | (1 << 2)', 'x & (1 << 2)', 'x ^ (1 << 2)', 'x >> 2'], answer: 0, explain: 'OR forces the bit to 1. AND would keep only bit 2, and XOR would clear it if it were already 1.' },
    ],
    practical: { task: 'x = 0x00. Set bits 0 and 3. What is x in hex?', accept: ['0x09', '09', '9', '0x9'], hint: 'Bit 0 is 1 and bit 3 is 8.', explain: '1 + 8 = 9 = 0x09 (0000 1001).' },
  }),

  L({
    id: 'm1-bitmask.3', title: 'Clear a bit',
    summary: 'AND with an inverted one-bit mask forces that bit to 0 and leaves every other bit unchanged.',
    prerequisites: ['m1-bitmask.2'],
    intro: [
      'To **clear a bit** means to make it 0, without touching any other bit.',
      'AND does this with the right mask: **anything AND 0 is 0, and anything AND 1 stays what it was.** So the mask must be 0 at bit k and 1 everywhere else: a photo negative of `1 << k`. C\'s bitwise NOT operator, ~, flips every bit, so the mask is `~(1 << k)`. For bit 3 in 8 bits: 1 << 3 = 0000 1000, and ~ of it = 1111 0111.',
      'In C, with the short form &=: `x &= ~(1 << k)`. Clearing a bit that is already 0 changes nothing.',
    ],
    terms: [
      { term: 'Clear a bit', meaning: 'Force a bit to 0 without changing the others.' },
      { term: '~', meaning: 'Bitwise NOT (complement): flips every bit.' },
      { term: '&=', meaning: 'Short form: x &= m means x = x & m.' },
    ],
    lab: { id: 'bitmask', caption: 'Choose "clear" and a bit k that is 1 in the starting value (for example bit 5). Step through: the lab builds 1 << k, inverts it with ~ so only bit k is 0, then ANDs it with x.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    unsigned int reg = 0xFF;              // 1111 1111\n    reg &= ~(1u << 3);                    // clear bit 3\n    printf("reg = 0x%02x\\n", reg & 0xFFu);\n    reg &= ~(1u << 0);                    // clear bit 0\n    printf("reg = 0x%02x\\n", reg & 0xFFu);\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just run it and read the output. reg starts with all 8 bits set. Clearing bit 3 (value 8) gives 0xf7 = 1111 0111. Clearing bit 0 as well gives 0xf6 = 1111 0110.' },
    internals: [
      '**Full width.** The mask ~(1 << k) has the same width as the value. All the upper bits of the mask are 1 too, so AND keeps all the upper bits of x.',
      '**Folded constant.** Clearing is a NOT plus an AND. When k is a fixed number, the compiler computes ~(1 << k) itself, so only one AND instruction runs.',
      '**Read-modify-write.** Changing one bit of a hardware register (read it, change one bit, write it back) is called read-modify-write. Drivers turn hardware features on and off by clearing and setting bits like this.',
    ],
    experiments: [
      'Example 1: x = 1111 1111, clear bit 3. ~0000 1000 = 1111 0111, and 1111 1111 & 1111 0111 = 1111 0111 = 0xF7.',
      'Example 2: x = 1010 0101, clear bit 0. ~0000 0001 = 1111 1110, and the result is 1010 0100. Only bit 0 changed.',
      'Example 3: x = 1010 0101, clear bit 1. Bit 1 is already 0, so the result is 1010 0101 again.',
      'In the lab, compare "clear" with "check" for the same bit. Both use AND, with different masks.',
    ],
    debug: { brief: 'This is meant to CLEAR bit 3 of 1111 1111, but the result is 0000 1000: almost everything was wiped. The code used x & (1 << 3). What is wrong?', hint: 'AND keeps only the bits that are 1 in the mask. Which bits are 1 in 0000 1000?', rootCause: 'The mask 0000 1000 has a 1 only at bit 3, so AND KEEPS bit 3 and clears all the others. That is the test from part 1, not a clear.', fix: 'Invert the mask first: x & ~(1 << 3) = 1111 1111 & 1111 0111 = 1111 0111 (0xF7).' },
    quiz: [
      { q: 'What is ~0000 0100 (8 bits)?', options: ['1111 1011', '0000 0100', '1111 1111', '0000 0011'], answer: 0, explain: 'NOT flips every bit: only bit 2 becomes 0.' },
      { q: 'Which operation clears bit 3 of x and leaves every other bit unchanged?', options: ['x & ~(1 << 3)', 'x & (1 << 3)', 'x | ~(1 << 3)', 'x ^ (1 << 3)'], answer: 0, explain: 'AND with a mask that has a 0 only in bit 3. x & (1 << 3) keeps ONLY bit 3, and x ^ (1 << 3) would set the bit if it was 0.' },
      { q: 'x = 0110 0000. What is x after clearing bit 6?', options: ['0010 0000', '0100 0000', '0110 0000', '0000 0000'], answer: 0, explain: 'Bit 6 is the second 1 from the left; clearing it leaves only bit 5.' },
      { q: 'x = 1000 0001. What is x after clearing bit 4?', options: ['1000 0001', '1001 0001', '0000 0001', '1000 0000'], answer: 0, explain: 'Bit 4 is already 0, so nothing changes.' },
    ],
    practical: { task: 'x = 0xFF; clear bit 2. What is x in hex?', accept: ['fb', '0xfb', '251'], hint: 'Bit 2 has value 4.', explain: '255 − 4 = 251 = 0xFB (1111 1011).' },
  }),

  L({
    id: 'm1-bitmask.4', title: 'Toggle a bit',
    summary: 'XOR with a one-bit mask flips that bit and leaves every other bit unchanged.',
    prerequisites: ['m1-bitmask.3'],
    intro: [
      'To **toggle a bit** means to flip it: 1 becomes 0 and 0 becomes 1. The other bits stay the same. Like a push-button lamp: each press changes it.',
      'XOR does this: **b XOR 1 is the opposite of b, and b XOR 0 is b.** So XOR x with the mask `1 << k`, using C\'s bitwise XOR operator, ^. In C, with the short form ^=: `x ^= (1 << k)`.',
      'Toggle twice and you get the original value back: flipping a bit twice returns it to where it started.',
    ],
    terms: [
      { term: 'Toggle a bit', meaning: 'Flip a bit: 0 becomes 1, 1 becomes 0.' },
      { term: '^', meaning: 'Bitwise XOR: an XOR gate applied to every bit position.' },
      { term: '^=', meaning: 'Short form: x ^= m means x = x ^ m.' },
    ],
    lab: { id: 'bitmask', caption: 'Choose "toggle" and bit 3. Step through, press "Store the result in x", then step through again: bit 3 flips back and x is where it started. Compare toggling a bit that is 1 with one that is 0.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    unsigned int x = 0x0A;          // binary 1010\n    x ^= 1u << 1;                   // toggle bit 1: 1 -> 0\n    printf("x = 0x%02x\\n", x);\n    x ^= 1u << 1;                   // toggle bit 1 again: 0 -> 1\n    printf("x = 0x%02x\\n", x);\n    x ^= 1u << 0;                   // toggle bit 0: 0 -> 1\n    printf("x = 0x%02x\\n", x);\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just run it and read the output. x is 1010. Toggling bit 1 gives 1000 (0x08); toggling it again gives 1010 (0x0a) back. Toggling bit 0, which was 0, gives 1011 (0x0b).' },
    internals: [
      '**One instruction.** Toggling is one XOR instruction on x86-64.',
      '**Mask picks the bits.** XOR with an all-ones mask flips every bit, the same as NOT. XOR with a mask that has several 1-bits flips just those bits.',
      '**Depends on the old bit.** Toggle is the only one of the four operations whose result depends on the old value of the bit. Set always gives 1, clear always gives 0, and test does not change anything.',
    ],
    experiments: [
      'Example 1: x = 1010, toggle bit 1. 1010 ^ 0010 = 1000. Bit 1 was 1 and became 0.',
      'Example 2: x = 1000, toggle bit 1. 1000 ^ 0010 = 1010. Bit 1 was 0 and became 1, so the value is back to the start.',
      'Example 3: x = 1010 0101, toggle bit 7. 1010 0101 ^ 1000 0000 = 0010 0101. Only the top bit flipped.',
      'In the lab, toggle the same bit for several different starting values and compare with "set" on the same values.',
    ],
    debug: { brief: 'A program wants to make sure a "power on" bit is 1. It toggles the bit with XOR. It works when the device is off, but when the device is already on, it turns it off. Why?', hint: 'What does XOR do to a bit that is already 1?', rootCause: 'Toggle flips the bit, so its result depends on the old value: an already-set bit becomes 0. "Make sure it is 1" is a set, not a toggle.', fix: 'Use OR to set the bit: x | mask gives 1 whatever the old value.' },
    quiz: [
      { q: 'x = 1010. What is x after toggling bit 1?', options: ['1000', '1010', '1110', '0010'], answer: 0, explain: 'XOR with 0010 flips bit 1 from 1 to 0.' },
      { q: 'x = 0110. What is x ^ 0110?', options: ['0000', '0110', '1111', '1001'], answer: 0, explain: 'Every 1 in the mask flips a 1 in x to 0. A value XOR itself is always 0.' },
      { q: 'You toggle bit 5 of x twice. What do you get?', options: ['The original x', 'x with bit 5 set', 'x with bit 5 cleared', '0'], answer: 0, explain: 'Each toggle flips the bit; two flips undo each other.' },
      { q: 'Which operation always gives a 1 in bit k, whatever the old value?', options: ['x | (1 << k)', 'x ^ (1 << k)', 'x & ~(1 << k)', 'x & (1 << k)'], answer: 0, explain: 'OR sets. XOR toggles, so it gives 0 when the bit was already 1.' },
    ],
    practical: { task: 'x = 0x0F; toggle bit 0 and bit 7 (one at a time). What is x in hex?', accept: ['8e', '0x8e', '142'], hint: '0x0F = 0000 1111. Flip the rightmost and the leftmost bit.', explain: '0000 1111 becomes 1000 1110 = 0x8E.' },
  }),
];
