import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 1, status: 'ready' });

// m1-octal-hex split into 2 one-idea lessons, each built around the 'baseconv' lab. The learner knows no C
// yet: the programs only show output, and their notes say so.
export const m1OctalHexParts: Lesson[] = [
  L({
    id: 'm1-octal-hex.1', title: 'Hexadecimal',
    summary: 'Hexadecimal (base 16) writes each group of 4 bits as one digit, 0–9 or A–F.',
    prerequisites: ['m1-binary'],
    intro: [
      'Binary numbers get long: 255 is 1111 1111. **Hexadecimal** ("hex") is base 16. It needs 16 digit symbols, so after 0–9 come the letters **A to F**: A = 10, B = 11, C = 12, D = 13, E = 14, F = 15.',
      'One hex digit has 16 possible values, exactly the 16 patterns of a **nibble** (4 bits). So **hex and binary convert digit by digit**. Replace each hex digit with its 4 bits, or cut the binary into groups of 4 from the right and write one hex digit per group. 1111 1010 is FA; 3C is 0011 1100.',
      'To mark a number as hex, programmers put the **0x prefix** in front: `0xFF` is 255, `0x10` is 16. For the decimal value, use place values as in any base: 0x3C = 3 × 16 + 12 = 60.',
    ],
    terms: [
      { term: 'Hexadecimal (hex)', meaning: 'Base 16: digits 0–9 and A–F (A = 10 … F = 15).' },
      { term: '0x prefix', meaning: 'Marks a number written in hexadecimal: 0xFF == 255.' },
    ],
    lab: { id: 'baseconv', caption: 'Type FF in the Hexadecimal box: the binary is 11111111 and the decimal is 255. Then type 3C. In the "One value, four notations" panel, read the hex row: every hex digit sits over exactly 4 bits. Ignore the octal row for now.' },
    program: {
      code: `#include <stdio.h>\n\nint main(void) {\n    int v = 255;\n    printf("decimal %d\\n", v);\n    printf("hex     %x\\n", v);\n    printf("HEX     %X\\n", v);\n    printf("0x3C =  %d\\n", 0x3C);\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: watch the output. The program stores one number, 255, and prints it in decimal (255) and in hex, in lower case (ff) and upper case (FF). The last line shows that the number written 0x3C in the program is 60.',
    },
    internals: [
      '**Notation only.** Memory never stores hex. Hex is only a way of **writing** bits for people: 0xFF, 255 and 1111 1111 are the same 8 bits. Letter case does not matter: 0xff and 0xFF are equal.',
      '**Two digits per byte.** One byte is always exactly two hex digits (00 to FF). That is why hex is everywhere in systems work: memory addresses, network MAC addresses (such as 02:00:00:00:00:01), register values and byte dumps.',
    ],
    experiments: [
      'Example 1: 0xA7 → A = 1010, 7 = 0111 → 1010 0111. Each hex digit becomes its own 4 bits, in the same order.',
      'Example 2: 1111 1010 → 1111 = F, 1010 = A → 0xFA. In decimal: 15 × 16 + 10 = 250.',
      'Example 3: 101101 has 6 bits. Group from the right and pad the left with 0s: 0010 1101 → 0x2D. Grouping from the left (1011 01) gives a wrong answer.',
    ],
    debug: {
      brief: 'A student converts 0x7A to binary and writes 1010 0111. Converting it back, they get 0xA7. What went wrong?',
      hint: 'Which hex digit should the left group of 4 bits come from?',
      rootCause: 'The two nibbles were swapped. Each hex digit maps to its own group of 4 bits in the same position: 7 = 0111 on the left, A = 1010 on the right.',
      fix: '0x7A = 0111 1010.',
    },
    quiz: [
      { q: 'What is the binary number 1111 1010 in hexadecimal?', options: ['FA', 'AF', '250', 'F10'], answer: 0, explain: '1111 = F and 1010 = A, in the same order: FA. 250 is its decimal value, not hex.' },
      { q: 'What is 0xA7 in binary?', options: ['1010 0111', '0111 1010', '1010 0110', '1001 0111'], answer: 0, explain: 'A = 1010, 7 = 0111. 0111 1010 swaps the two digits, which is a different number (0x7A).' },
      { q: 'Why do programmers write bit patterns in hexadecimal so often?', options: ['Each hex digit is exactly 4 bits, so hex converts to binary digit by digit', 'The CPU stores numbers in hexadecimal', 'Hex numbers take less memory', 'Computers cannot print decimal'], answer: 0, explain: 'Hex is a compact way to write bits: 0x3C is 0011 1100 at a glance. Memory stores binary whatever notation you write.' },
      { q: 'What is the decimal value of the hex digit D?', options: ['13', '12', '14', '4'], answer: 0, explain: 'A = 10, B = 11, C = 12, D = 13.' },
    ],
    practical: { task: 'Convert 0x3C to decimal.', accept: ['60'], hint: '3 × 16 + C, and C = 12.', explain: '3 × 16 + 12 = 60.' },
  }),

  L({
    id: 'm1-octal-hex.2', title: 'Octal',
    summary: 'Octal (base 8) writes each group of 3 bits as one digit, 0–7.',
    prerequisites: ['m1-octal-hex.1'],
    intro: [
      '**Octal** is base 8. It uses only the digits **0 to 7**, and **one octal digit is exactly 3 bits** (2³ = 8 patterns). Converting works like hex, with groups of 3: 111 101 101 is octal 755.',
      'Octal is rarer than hex today, but you will meet it in Unix file permissions. `chmod 755` sets the 9 **permission bits** to rwx r-x r-x. Each digit is 3 bits saying read, write and execute: for the owner, the group and everyone else.',
      'Watch out in C: **a number written with a leading 0 is octal**. `010` is eight, not ten, and `0755` is 7 × 64 + 5 × 8 + 5 = 493.',
    ],
    terms: [
      { term: 'Octal', meaning: 'Base 8: digits 0–7, one digit per 3 bits.' },
      { term: 'Leading 0', meaning: 'In C, marks an octal number: 017 == 15.' },
      { term: 'Permission bits', meaning: 'The 9 bits (rwx for owner, group, others) that say who may read, write or run a Unix file.' },
    ],
    lab: { id: 'baseconv', caption: 'Type 777 in the Octal box. In the "One value, four notations" panel, read the octal row: every octal digit sits over exactly 3 bits, here 111 111 111 (decimal 511). Then type 755 and read its three groups of 3 bits.' },
    program: {
      code: `#include <stdio.h>\n\nint main(void) {\n    int v = 255;\n    printf("decimal %d\\n", v);\n    printf("octal   %o\\n", v);\n    int perm = 0755;\n    printf("0755 =  %d\\n", perm);\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: watch the output. 255 printed in octal is 377 (11 111 111 in groups of 3). The number written 0755 in the program, with a leading 0, is octal, so its decimal value is 493, not 755.',
    },
    internals: [
      '**3 vs 4.** Octal groups bits in 3s and hex in 4s, because 8 = 2³ and 16 = 2⁴. A byte (8 bits) is not a multiple of 3, so a byte takes up to three octal digits (000 to 377). That is one reason hex replaced octal for most work.',
      '**Group from the right.** As with hex: 1 011 → 001 011 → octal 13 (decimal 11).',
      '**History.** Details (optional): the leading-0 rule comes from early Unix, where octal was common. A plain 0 is octal too, but zero is the same in every base.',
    ],
    experiments: [
      'Example 1: Octal 755 → 7 = 111, 5 = 101, 5 = 101 → 111 101 101. As permissions: rwx r-x r-x.',
      'Example 2: Octal 17 → 1 × 8 + 7 = 15 decimal. In binary: 001 111.',
      'Example 3: In C, 010 is octal: 1 × 8 + 0 = 8. Writing 10 gives ten. One extra leading 0 changes the value.',
    ],
    debug: {
      brief: 'You do not need to read the whole program. A program stores phone extensions as numbers, and the line `int ext = 0123;` stores extension "0123". Run it: it prints extension 83. Why?',
      code: `#include <stdio.h>\n\nint main(void) {\n    int ext = 0123;\n    printf("extension %d\\n", ext);\n    return 0;\n}\n`,
      hint: 'What does a leading 0 mean in a C number?',
      rootCause: '0123 is an OCTAL number: 1 × 64 + 2 × 8 + 3 = 83.',
      fix: 'Write 123, or store such codes as text ("0123"), because they are labels, not quantities.',
    },
    quiz: [
      { q: 'Which digits does octal use?', options: ['0 to 7', '1 to 8', '0 to 8', '0 to 9'], answer: 0, explain: 'Base 8 has exactly 8 digits, starting at 0. The number eight is written 10 in octal.' },
      { q: 'What is octal 777 in binary?', options: ['111 111 111', '0111 0111 0111', '111 111', '1 1111 1111 1111'], answer: 0, explain: 'Each octal digit 7 is 3 bits, 111. Three digits make 9 bits.' },
      { q: 'In C, what is the value of the number written 010?', options: ['8', '10', '2', '16'], answer: 0, explain: 'A leading 0 makes it octal: 1 × 8 + 0 = 8. 16 would be 0x10 (hex).' },
      { q: 'How many bits does one octal digit stand for?', options: ['3', '4', '8', '2'], answer: 0, explain: '8 = 2³, so one octal digit is 3 bits. 4 bits is one hex digit.' },
    ],
    practical: { task: 'Convert octal 17 to decimal.', accept: ['15'], hint: '1 × 8 + 7', explain: '1 × 8 + 7 = 15.' },
  }),
];
