import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

const c = String.raw; // C source below is written exactly as the learner sees it

// m3-bitwise split into 5 one-idea lessons (CURRICULUM_RESTRUCTURING.md, section 9).
// Parts 1–4 write masks as hex constants; part 5 introduces 1u << n.
export const parts: Lesson[] = [
  L({
    id: 'm3-bitwise.1', title: 'Bitwise AND',
    summary: 'a & b keeps a bit only where both operands have it. Use it to test a bit or keep a field.',
    prerequisites: ['m1-bitmask', 'm3-functions'],
    intro: [
      'Bitwise operators work on every bit of an integer at once. The first is **bitwise AND**, `&`: **each result bit is 1 only if that bit is 1 in both operands**. It is the AND gate from m1-gates, applied to every bit.',
      'Its main partner is a **mask**: a constant with 1s only in the bits you care about. Think of a stencil. `perms & 0x4` is non-zero exactly when bit 2 of perms is on, so it tests that bit. `x & 0xF` keeps the low 4 bits and clears the rest.',
      'Here perms is a **flag word**: each bit is its own on/off setting. The program prints results with `%x`, which shows an unsigned int in hex.',
      'Do not confuse `&` with `&&`. `&&` (m3-logic) asks whether both sides are non-zero and gives 0 or 1. `6 & 1` is 0 (6 is binary 110, its lowest bit is 0), but `6 && 1` is 1.',
    ],
    terms: [
      { term: 'Bitwise AND (&)', meaning: 'Gives 1 in each bit position where both operands have a 1.' },
      { term: 'Mask', meaning: 'A constant whose 1-bits pick the bits an operation looks at or changes.' },
      { term: 'Flag word', meaning: 'An integer in which each bit is an independent on/off setting.' },
      { term: '%x', meaning: 'The printf specifier that prints an unsigned int in hexadecimal.' },
    ],
    program: { code: c`#include <stdio.h>

int main(void) {
    unsigned int perms = 0x6;                        // binary 110: bits 1 and 2 on
    printf("perms & 0x4 = 0x%x\n", perms & 0x4);     // is bit 2 on?
    printf("perms & 0x1 = 0x%x\n", perms & 0x1);     // is bit 0 on?
    printf("0xAB & 0xF = 0x%x\n", 0xABu & 0xFu);     // keep the low 4 bits
    printf("6 & 1 = %d, 6 && 1 = %d\n", 6 & 1, 6 && 1);
    return 0;
}
`, note: 'perms is a flag word: bit 2 (0x4) and bit 1 (0x2) are on. Testing bit 2 gives 0x4 (non-zero: on); testing bit 0 gives 0 (off). 0xAB & 0xF keeps only the last hex digit, b. The last line shows & and && giving different answers for the same operands.' },
    internals: [
      '**One instruction.** An unsigned int is 32 bits on x86-64 Linux. `&` compiles to one `and` instruction that combines all 32 pairs of bits at once.',
      '**Result is bits, not 0/1.** `x & mask` gives the masked bits themselves. `perms & 0x4` is 4 when the bit is on. In an if, any non-zero value is true, so `if (perms & 0x4)` works. To get exactly 1, write `(perms & 0x4) != 0`.',
      '**Use unsigned.** On unsigned types every bit has a plain value (bit n is worth 2ⁿ), with no sign bit to think about.',
    ],
    experiments: [
      'Example 1: `0xC & 0xA` is `0x8`. In binary 1100 & 1010 = 1000: only bit 3 is on in both.',
      'Example 2: `unsigned int x = 13;` then `printf("%u\\n", x & 1);` prints `1`. Bit 0 is 1 exactly for odd numbers, so x & 1 tests whether x is odd.',
      'Example 3: `unsigned int perms = 0x6;` then `if (perms & 0x4) printf("can read\\n");` prints `can read`. perms & 0x4 is 4, which is non-zero.',
    ],
    debug: { brief: 'perms has bit 2 (0x4) on, but the program prints `no read`. gcc -Wall also warns about the if line.', code: c`#include <stdio.h>

int main(void) {
    unsigned int perms = 0x4;
    if (perms & 0x4 == 0x4) {
        printf("can read\n");
    } else {
        printf("no read\n");
    }
    return 0;
}
`, hint: 'Which operator binds tighter, & or ==?', rootCause: '== has higher precedence than &, so the test is perms & (0x4 == 0x4), which is perms & 1 = 0. gcc -Wall warns: suggest parentheses around comparison in operand of \'&\'.', fix: 'if ((perms & 0x4) == 0x4), or simply if (perms & 0x4).' },
    quiz: [
      { q: 'What is `0xC & 0xA`?', options: ['0x8', '0xE', '0x6', '0x0'], answer: 0, explain: '1100 & 1010 = 1000: only bit 3 is on in both operands.' },
      { q: 'What does `printf("%d %d\\n", 6 & 1, 6 && 1);` print?', options: ['0 1', '1 1', '0 0', '6 1'], answer: 0, explain: '6 is 0b110, so its lowest bit is 0 and 6 & 1 is 0. && only asks whether both sides are non-zero, so it gives 1.' },
      { q: 'What does this print?', code: c`unsigned int x = 13;
printf("%u\n", x & 1);`, options: ['1', '13', '0', '14'], answer: 0, explain: '13 is 1101 in binary; bit 0 is 1, so x & 1 is 1 (13 is odd).' },
    ],
    practical: { task: 'Change perms to 0x5 and run. What does the second line print after the equals sign?', accept: ['0x1', '1'], hint: '0x5 is binary 101.', explain: 'Bit 0 of 0x5 is on, so perms & 0x1 is 0x1.' },
  }),

  L({
    id: 'm3-bitwise.2', title: 'Bitwise OR',
    summary: 'a | b gives 1 where either operand has a 1. Use it to turn flags on without touching the others.',
    prerequisites: ['m3-bitwise.1'],
    intro: [
      '**Bitwise OR**, `|`, gives 1 in each bit position where at least one operand has a 1. So **OR with a mask turns the mask\'s bits on and leaves every other bit alone**. Like flipping on light switches: the ones already on stay on.',
      'To **set a bit** (make it 1), write `perms = perms | 0x2;`, or the short form `perms |= 0x2;`. Setting a bit that is already on changes nothing, so `|=` is safe to repeat.',
      'As with &, keep `|` and `||` apart. `5 | 3` is 7 (101 | 011 = 111). `5 || 3` is just 1: "at least one side is non-zero".',
    ],
    terms: [
      { term: 'Bitwise OR (|)', meaning: 'Gives 1 in each bit position where either operand has a 1.' },
      { term: 'Set a bit', meaning: 'Make a bit 1: x |= mask.' },
      { term: '|=', meaning: 'Compound assignment: x |= m means x = x | m.' },
    ],
    program: { code: c`#include <stdio.h>

int main(void) {
    unsigned int perms = 0x4;           // read only (bit 2)
    printf("start:        0x%x\n", perms);
    perms = perms | 0x2;                // add write (bit 1)
    printf("after | 0x2:  0x%x\n", perms);
    perms |= 0x1;                       // add execute (bit 0)
    printf("after |= 0x1: 0x%x\n", perms);
    perms |= 0x4;                       // already on: no change
    printf("again |= 0x4: 0x%x\n", perms);
    return 0;
}
`, note: 'Each printf shows perms in hex after one step (%x, as in m3-bitwise.1). Watch the bits gather: 0x4 (100), 0x6 (110), 0x7 (111). The last OR sets a bit that is already on, so the value stays 0x7.' },
    internals: [
      '**One instruction.** The `or` instruction combines all 32 bit pairs at once, just like `and`. `perms |= 0x2` compiles to a single `or` of the constant into perms.',
      '**Order does not matter.** OR only adds 1-bits, so the order of the `|=` lines does not matter: `0x4 | 0x2 | 0x1` is 0x7 in any order.',
      '**One bit per flag.** Distinct flags are usually one bit each (0x1, 0x2, 0x4, 0x8 …), so ORing them combines settings without collisions. Linux `open()` flags work the same way: `O_WRONLY | O_CREAT`.',
    ],
    experiments: [
      'Example 1: `0xF0 | 0x0F` is `0xFF`. Each nibble is filled from one side, so every bit of the byte ends up on.',
      'Example 2: `unsigned int perms = 0x4;` then `perms |= 0x4;` leaves perms at `0x4`. The bit was already on.',
      'Example 3: `printf("%d %d\\n", 5 | 3, 5 || 3);` prints `7 1`. Bitwise OR combines the bits (101 | 011 = 111). Logical OR only reports "true".',
    ],
    debug: { brief: 'perms starts with read (0x4) on. After adding write (0x2) it should be 0x6, but it prints `perms = 0x2`.', code: c`#include <stdio.h>

int main(void) {
    unsigned int perms = 0x4;
    perms = 0x2;
    printf("perms = 0x%x\n", perms);
    return 0;
}
`, hint: 'Does = keep the bits that were already in perms?', rootCause: 'Plain assignment replaces the whole value, so the read bit is lost. Adding a flag must combine the new bit with the old ones.', fix: 'perms |= 0x2;' },
    quiz: [
      { q: 'What is `0xF0 | 0x0F`?', options: ['0xFF', '0x00', '0xF0', '0x0F'], answer: 0, explain: 'OR sets every bit that is on in either operand: all 8 bits.' },
      { q: 'What does `printf("%d %d\\n", 5 | 3, 5 || 3);` print?', options: ['7 1', '1 1', '8 1', '7 7'], answer: 0, explain: '101 | 011 = 111 = 7. || only checks whether one side is non-zero and gives 1.' },
      { q: 'perms is 0x4. What is it after `perms |= 0x4;`?', options: ['0x4', '0x8', '0x0', '0xC'], answer: 0, explain: 'Setting a bit that is already on leaves the value unchanged. | is not addition.' },
    ],
    practical: { task: 'Change perms to start at 0x8 and run. What does the last line print after the colon?', accept: ['0xf', 'f'], hint: '0x8 | 0x2 | 0x1 | 0x4', explain: 'All four low bits end up on: 0xf.' },
  }),

  L({
    id: 'm3-bitwise.3', title: 'XOR',
    summary: 'a ^ b gives 1 where the operands differ. Use it to toggle flags and to find differences.',
    prerequisites: ['m3-bitwise.2'],
    intro: [
      '**Bitwise XOR** (exclusive OR), `^`, asks "are these two bits different?" **1 where the bits differ, 0 where they match.**',
      'XOR with a mask is a **toggle**: each mask bit flips, 0 to 1 and 1 to 0, and bits outside the mask stay. Do the same XOR twice and you get the original value back.',
      'Two more facts follow. `a ^ a` is always 0. `a ^ b` has 1s exactly where a and b disagree. And `^` is not "to the power of": in C, `2 ^ 3` is 1.',
    ],
    terms: [
      { term: 'Bitwise XOR (^)', meaning: 'Gives 1 in each bit position where exactly one operand has a 1.' },
      { term: 'Toggle', meaning: 'Flip a bit: 0 becomes 1, 1 becomes 0. x ^= mask.' },
    ],
    program: { code: c`#include <stdio.h>

int main(void) {
    unsigned int led = 0x5;             // binary 0101: lights 0 and 2 on
    led ^= 0x1;                         // toggle light 0: now off
    printf("toggle bit 0: 0x%x\n", led);
    led ^= 0x1;                         // toggle again: back on
    printf("toggle again: 0x%x\n", led);
    unsigned int a = 0xC, b = 0xA;      // 1100 and 1010
    printf("a ^ b = 0x%x\n", a ^ b);    // the bits that differ
    printf("a ^ a = 0x%x\n", a ^ a);
    return 0;
}
`, note: 'led is a row of four lights stored as bits. The first XOR turns light 0 off (0x5 → 0x4) and the second turns it back on (0x4 → 0x5); light 2 is never touched. a ^ b = 0110: bits 1 and 2 are the ones where 1100 and 1010 disagree. Anything XORed with itself is 0.' },
    internals: [
      '**One instruction.** `^` compiles to the `xor` instruction. Compilers often write `xor eax, eax` to set a register to 0: x ^ x is 0 and the instruction is short.',
      '**Its own inverse.** `(x ^ m) ^ m == x` for any m. Simple checksums and parity bits use this: XOR all the bytes together, and a changed bit shows up as a changed result.',
    ],
    experiments: [
      'Example 1: `0xC ^ 0xA` is `0x6`. 1100 ^ 1010 = 0110: bits 1 and 2 differ. Bit 3 (on in both) and bit 0 (off in both) give 0.',
      'Example 2: `unsigned int v = 0x9;` then `v ^= 0x8;` gives 0x1, and a second `v ^= 0x8;` gives 0x9 again. Toggling twice undoes it.',
      'Example 3: `printf("%d\\n", 2 ^ 3);` prints `1`, not 8. 10 ^ 11 = 01. C has no power operator; ^ is XOR.',
    ],
    debug: { brief: 'The program should print `2 cubed = 8`, but it prints `2 cubed = 1`.', code: c`#include <stdio.h>

int main(void) {
    int side = 2;
    int cube = side ^ 3;
    printf("2 cubed = %d\n", cube);
    return 0;
}
`, hint: 'What does ^ mean in C?', rootCause: '^ is bitwise XOR, not a power: 10 ^ 11 in binary is 01, which is 1.', fix: 'int cube = side * side * side;' },
    quiz: [
      { q: 'What is `0xC ^ 0xA`?', options: ['0x6', '0xE', '0x8', '0x2'], answer: 0, explain: '1100 ^ 1010 = 0110: a 1 wherever the bits differ.' },
      { q: 'What does this print?', code: c`unsigned int v = 0x9;
v ^= 0x8;
v ^= 0x8;
printf("0x%x\n", v);`, options: ['0x9', '0x1', '0x11', '0x0'], answer: 0, explain: 'The first XOR clears bit 3 (0x1), the second sets it again: back to 0x9.' },
      { q: 'What does `printf("%d\\n", 2 ^ 3);` print?', options: ['1', '8', '6', '5'], answer: 0, explain: '^ is XOR: 10 ^ 11 = 01 = 1. C has no power operator.' },
      { q: 'For any unsigned int x, what is `x ^ x`?', options: ['0', 'x', 'All bits 1', 'It depends on x'], answer: 0, explain: 'Every bit is the same in both operands, so every result bit is 0.' },
    ],
    practical: { task: 'Change b to 0xF and run. What does the line "a ^ b = …" print after the equals sign?', accept: ['0x3', '3'], hint: '1100 ^ 1111', explain: '1100 ^ 1111 = 0011 = 0x3.' },
  }),

  L({
    id: 'm3-bitwise.4', title: 'Complement',
    summary: '~x flips every bit of x. Combined with &, it clears chosen bits.',
    prerequisites: ['m3-bitwise.3'],
    intro: [
      'The **bitwise complement**, `~x`, is a photo negative: every 0 becomes 1 and every 1 becomes 0. It takes one operand, like the minus in -x.',
      'Its common job is to **clear a bit**. `~0x2u` is a mask with every bit on except bit 1, so `perms &= ~0x2u;` turns bit 1 off and keeps all the others. **Set with |=, toggle with ^=, clear with &= ~.**',
      'Watch two traps. `!` is logical NOT and gives only 0 or 1 (`!0x2` is 0), so `&= !mask` wipes everything. And ~ promotes small types first (m3-overflow.1): for an unsigned char, `~` flips all 32 bits of an int.',
    ],
    terms: [
      { term: 'Bitwise complement (~)', meaning: 'Flips every bit of its operand.' },
      { term: 'Clear a bit', meaning: 'Make a bit 0: x &= ~mask.' },
    ],
    program: { code: c`#include <stdio.h>

int main(void) {
    unsigned int perms = 0x7;               // read, write, execute
    printf("~0x2u = 0x%x\n", ~0x2u);         // every bit except bit 1
    perms &= ~0x2u;                          // clear write, keep the rest
    printf("perms = 0x%x\n", perms);
    unsigned char small = 0x0F;
    printf("~small = %d\n", ~small);         // small is promoted to int first
    printf("(unsigned char)~small = %d\n", (unsigned char)~small);
    return 0;
}
`, note: 'The first line shows the whole 32-bit mask: all 1s except bit 1 (hex d is 1101). ANDing perms with it clears bit 1: 0x7 becomes 0x5. small is promoted to int, so ~small flips all 32 bits and the int is negative, -16. Cast back to unsigned char, only the low 8 bits remain: 0xF0 = 240.' },
    internals: [
      '**One instruction.** `~` compiles to the `not` instruction. For a 32-bit unsigned int, `~x` equals `UINT_MAX - x`, so `~0u` is 4294967295.',
      '**The u suffix.** `0x2u` is an unsigned int constant, so `~0x2u` is an unsigned value with a plain meaning. `~0x2` (no u) is the int -3: the same bits, read as negative.',
      '**Signed values.** In two\'s complement, `~x` equals `-x - 1` for an int x. That is why `~small`, with small = 15 promoted to int, is -16.',
    ],
    experiments: [
      'Example 1: `unsigned int p = 0x6;` then `p &= ~0x2u;` gives `0x4`. ~0x2u has every bit on except bit 1, so only bit 1 is cleared.',
      'Example 2: `printf("%u\\n", ~0u);` prints `4294967295` on x86-64 Linux with gcc: all 32 bits on.',
      'Example 3: `printf("%d 0x%x\\n", !0x2, ~0x2u);` prints `0 0xfffffffd`. ! gives a single true/false answer; ~ flips each bit.',
    ],
    debug: { brief: 'The program should remove only the write bit (0x2) from perms = 0x7 and print `perms = 0x5`, but it prints `perms = 0x0`.', code: c`#include <stdio.h>

int main(void) {
    unsigned int perms = 0x7;
    perms &= !0x2u;
    printf("perms = 0x%x\n", perms);
    return 0;
}
`, hint: 'What value does !0x2u have?', rootCause: '! is logical NOT: 0x2u is non-zero, so !0x2u is 0, and perms & 0 clears every bit.', fix: 'perms &= ~0x2u;' },
    quiz: [
      { q: 'What does this print?', code: c`unsigned int p = 0x6;
p &= ~0x2u;
printf("0x%x\n", p);`, options: ['0x4', '0x6', '0x2', '0x0'], answer: 0, explain: '~0x2u is all ones except bit 1, so the AND clears just that bit: 110 becomes 100. Without the ~ you would keep only bit 1 (0x2).' },
      { q: 'On x86-64 Linux with gcc, what does `printf("%u\\n", ~0u);` print?', options: ['4294967295', '0', '1', '-1'], answer: 0, explain: '~0u flips all 32 bits of 0 to 1: the largest unsigned int.' },
      { q: 'What does this print?', code: c`unsigned char s = 0x0F;
printf("%d\n", ~s);`, options: ['-16', '240', '0', '15'], answer: 0, explain: 's is promoted to the int 15 before ~ flips all 32 bits. ~15 is -16 as an int. Only (unsigned char)~s gives 240.' },
      { q: 'Which statement clears bit 3 of flags and leaves the other bits alone?', options: ['flags &= ~0x8u;', 'flags &= 0x8u;', 'flags |= ~0x8u;', 'flags &= !0x8u;'], answer: 0, explain: '~0x8u keeps every bit except bit 3. &= 0x8u keeps only bit 3, |= ~0x8u sets all other bits, and !0x8u is 0, which clears everything.' },
    ],
    practical: { task: 'Change the mask in perms &= ~0x2u; to ~0x4u and run. What does the second line print after the equals sign?', accept: ['0x3', '3'], hint: 'Clear bit 2 of 111.', explain: '111 with bit 2 cleared is 011 = 0x3.' },
  }),

  L({
    id: 'm3-bitwise.5', title: 'Shifts in C',
    summary: 'x << n and x >> n slide bits left and right. Use them to build masks and pull fields out of a word.',
    prerequisites: ['m3-bitwise.4'],
    intro: [
      'The **shift** operators slide every bit of a value along, like beads on a wire. `x << n` moves the bits n places left and fills with 0s. For unsigned x that is x × 2ⁿ, as long as no 1-bit falls off the top. `x >> n` moves them right and drops the low n bits: for unsigned x, x / 2ⁿ.',
      '`1u << n` is **the mask for bit n**. It is clearer than hex by hand: `perms |= 1u << 1;` sets bit 1. `(x >> n) & 1u` reads bit n.',
      'Shift and mask together pack several small fields into one word and take them apart again. An IPv4 address is four 8-bit numbers in one 32-bit value: `(ip >> 16) & 0xffu` pulls out the second one.',
      'Testing bit 0 and shifting, again and again, counts the 1-bits in a value. That count is its **popcount**, and the program\'s `count_bits` computes it.',
    ],
    terms: [
      { term: 'Left shift (<<)', meaning: 'Moves bits towards the high end. The low positions fill with 0.' },
      { term: 'Right shift (>>)', meaning: 'Moves bits towards the low end. The low bits fall off.' },
      { term: 'popcount', meaning: 'The number of 1-bits in a value.' },
    ],
    program: { code: c`#include <stdio.h>

int count_bits(unsigned int v) {
    int n = 0;
    while (v) {
        n += v & 1;     // look at the lowest bit
        v >>= 1;        // move the next bit down
    }
    return n;
}

int main(void) {
    unsigned int perms = (1u << 2) | (1u << 1);      // bits 2 and 1
    printf("perms=0x%x bits=%d\n", perms, count_bits(perms));
    printf("can write? %u\n", (perms >> 1) & 1u);
    unsigned int ip = (192u << 24) | (168u << 16) | (1u << 8) | 10u;
    printf("%u.%u.%u.%u\n", ip >> 24, (ip >> 16) & 0xffu, (ip >> 8) & 0xffu, ip & 0xffu);
    return 0;
}
`, note: 'Step into count_bits: each loop pass tests the lowest bit with & 1 and shifts the next bit down, until v is 0. The last two lines pack 192.168.1.10 into one 32-bit unsigned int (each octet shifted into its own byte) and unpack it with shift-then-mask.' },
    internals: [
      '**One instruction.** Shifts compile to the `shl` and `shr` instructions. A shift by a constant is one instruction, which is why compilers turn unsigned `x / 8` into `x >> 3`.',
      '**Stay in range.** Shifting by a negative amount, or by the width of the type or more (`1u << 32` for a 32-bit unsigned int), is undefined behavior. So is a left shift that pushes a 1 into or past the sign bit of a signed int. That is one reason to shift unsigned values.',
      '**Signed right shift.** Right-shifting a negative signed value is implementation-defined. gcc copies the sign bit in (an arithmetic shift), so `-8 >> 1` is -4.',
      '**Hardware popcount.** x86-64 has a `popcnt` instruction that does count_bits in one step. gcc exposes it as `__builtin_popcount`.',
    ],
    experiments: [
      'Example 1: `printf("%u\\n", 1u << 3);` prints `8`. The single 1-bit moves from bit 0 to bit 3, which is worth 2³.',
      'Example 2: `printf("%u\\n", 0xF0u >> 4);` prints `15`. 1111 0000 shifted right by 4 is 1111.',
      'Example 3: with `unsigned int ip = 0xC0A8010A;` (192.168.1.10), `(ip >> 8) & 0xffu` is `1`. >> 8 moves the third octet into the lowest byte, and & 0xff drops the bytes above it.',
    ],
    debug: { brief: 'The IP printer should show 192.168.1.10 but shows `192.49320.12625921.3232235786`.', code: c`#include <stdio.h>

int main(void) {
    unsigned int ip = 0xC0A8010A;   // 192.168.1.10
    printf("%u.%u.%u.%u\n", ip >> 24, ip >> 16, ip >> 8, ip);
    return 0;
}
`, hint: 'After shifting, what about the higher bits that remain?', rootCause: 'A right shift brings the wanted octet down to the low byte, but the octets above it come along. ip >> 16 is 0xC0A8 = 49320, not 168. Only ip >> 24 happens to be correct, because nothing is left above it.', fix: 'Mask each field: (ip >> 16) & 0xffu, (ip >> 8) & 0xffu, ip & 0xffu.' },
    quiz: [
      { q: 'What does `printf("%u\\n", 1u << 3);` print?', options: ['8', '3', '4', '13'], answer: 0, explain: 'Shifting 1 left by 3 gives binary 1000, which is 8.' },
      { q: 'What does this print?', code: c`unsigned int ip = 0xC0A8010A;   // 192.168.1.10
printf("%u\n", (ip >> 8) & 0xffu);`, options: ['1', '10', '168', '49320'], answer: 0, explain: '>> 8 moves the third octet (0x01) into the lowest byte, and & 0xff keeps only that byte.' },
      { q: 'What does `printf("%u\\n", 0xF0u >> 4);` print?', options: ['15', '240', '0', '3840'], answer: 0, explain: '0xF0 >> 4 is 0x0F, which is 15. 3840 would be a left shift.' },
      { q: 'x is a 32-bit unsigned int on x86-64 Linux. What is `x << 32`?', options: ['Undefined: the shift count equals the width of the type', '0', 'x', '1'], answer: 0, explain: 'Shifting by the width of the type or more is undefined behavior in C; there is no promised result.' },
    ],
    practical: { task: 'Run the program. How many bits are set in perms when it is first printed?', accept: ['2'], hint: 'Bits 1 and 2.', explain: 'perms = 0x6 = 0110, which has 2 bits set.' },
  }),
];
