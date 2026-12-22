import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 1, status: 'ready' });

// m1-text split into 3 parts. These come before the C course: each part is built around the parent's
// 'text' lab; a C program, where present, is only for watching, and its note says so.
export const m1TextParts: Lesson[] = [
  L({
    id: 'm1-text.1', title: 'ASCII',
    summary: 'ASCII gives each English letter, digit, punctuation mark and control code a number from 0 to 127.',
    prerequisites: ['m1-octal-hex'],
    intro: [
      'A computer cannot store the letter "A". It can only store numbers. So everyone has to agree which number stands for which character, like a codebook. That agreement is a **character encoding**, and the number for one character is its **character code**.',
      '**ASCII** is the oldest encoding still in daily use. It gives the numbers 0 to 127 to English letters, digits, punctuation and a few invisible commands. Each of those is a **control code**, such as newline. Codes to remember: \'A\' is 65, \'a\' is 97, the digit \'0\' is 48, a space is 32 and a newline is 10.',
      'Letters and digits are in order, so you can work out the rest: \'B\' is 66, \'C\' is 67, and the digit \'7\' is 48 + 7 = 55. **The character 7 is stored as 55, not as the number 7.**',
      '127 is 111 1111 in binary, so every ASCII code fits in 7 bits. Each ASCII character takes one 8-bit byte, and its top bit is always 0.',
    ],
    terms: [
      { term: 'Character encoding', meaning: 'A rule that maps characters to numbers (bytes).' },
      { term: 'ASCII', meaning: 'The American Standard Code for Information Interchange: codes 0 to 127 for English letters, digits, punctuation and control codes.' },
      { term: 'Control code', meaning: 'An ASCII code that is not a visible character: 0 to 31 and 127. Newline (10) and tab (9) are control codes.' },
      { term: 'Character code', meaning: 'The number that stands for a character, such as 65 for \'A\'.' },
    ],
    lab: { id: 'text', caption: 'Delete the text in the box and type "Aa0" and a space. Read the "char" and "decimal" columns: each character is stored as its ASCII number, and the "ASCII?" column says yes for all of them.' },
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    char c = 'A';\n    printf("%c = %d = 0x%x\\n", c, c, c);\n    char lower = c + 32;        // 'a' - 'A' == 32\n    printf("%c = %d\\n", lower, lower);\n    char digit = '7';\n    printf("'%c' = %d\\n", digit, digit);\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just run it and read the output. The first line shows that A is stored as 65 (0x41 in hex). Adding 32 to it gives 97, which is a. The last line shows that the character 7 is stored as 55.' },
    internals: [
      '**Case is one bit.** Upper and lower case letters differ by exactly 32. \'A\' is 0100 0001 and \'a\' is 0110 0001: only bit 5 (value 32) differs. That is why changing the case of an ASCII letter is so cheap.',
      '**Digits in order.** The digits \'0\' to \'9\' are 48 to 57. Subtract 48 (the code of \'0\') from a digit\'s code to get its value: 55 − 48 = 7.',
      '**Control codes.** Codes 0 to 31 and 127 are control codes. Some still matter: 10 is newline (written \\n in C), 9 is tab, 13 is carriage return, and 0 is the byte that marks the end of a string in C.',
    ],
    experiments: [
      'Example 1: "Hi" is stored as two bytes, 72 and 105. \'H\' is 72 (65 + 7, since H is the eighth letter) and \'i\' is 105 (97 + 8).',
      'Example 2: \'a\' − \'A\' = 97 − 65 = 32. Every letter has the same gap: \'z\' is 122 and \'Z\' is 90.',
      'Example 3: the text "42" is not the number 42. It is two bytes, 52 (\'4\') and 50 (\'2\'). To get the value, a program computes (52 − 48) × 10 + (50 − 48) = 42.',
      'Type your name in the lab and predict each decimal code before you look.',
    ],
    debug: { brief: 'Someone tries to turn a character into upper case by subtracting 32 from its code. It works for \'q\', but for the digit \'5\' they get an invisible character. Why?', hint: 'What is the code of \'5\', and what is 32 less than that?', rootCause: '\'5\' is 53, and 53 − 32 = 21, which is a control code, not a visible character. Subtracting 32 only maps \'a\' to \'z\' (97 to 122) onto \'A\' to \'Z\' (65 to 90).', fix: 'Subtract 32 only when the code is between 97 and 122 (a lower-case letter). Leave every other character unchanged.' },
    quiz: [
      { q: 'What is the ASCII code of \'B\'?', options: ['66', '65', '98', '2'], answer: 0, explain: '\'A\' is 65 and the letters are in order, so \'B\' is 66. 98 is lower-case b.' },
      { q: 'What number is stored for the character \'7\'?', options: ['55', '7', '48', '71'], answer: 0, explain: 'The digit characters start at \'0\' = 48, so \'7\' = 48 + 7 = 55.' },
      { q: '\'A\' is 0100 0001 and \'a\' is 0110 0001. Which bit is different?', options: ['Bit 5 (value 32)', 'Bit 0 (value 1)', 'Bit 7 (value 128)', 'Bit 3 (value 8)'], answer: 0, explain: 'Counting from bit 0 on the right, only bit 5 differs, which is why \'a\' − \'A\' = 32. Bit 7 is 0 for every ASCII character.' },
      { q: 'How many bits are needed to hold any ASCII code?', options: ['7', '8', '16', '32'], answer: 0, explain: 'The largest code is 127 = 111 1111, which is 7 bits. ASCII is stored in 8-bit bytes with the top bit 0.' },
    ],
    practical: { task: 'What is the ASCII code of lower-case \'a\' in decimal?', accept: ['97'], hint: '\'A\' is 65 and the case difference is 32.', explain: '65 + 32 = 97.' },
  }),

  L({
    id: 'm1-text.2', title: 'Unicode code points',
    summary: 'Unicode gives every character in every writing system a number, its code point, written U+ and hex digits.',
    prerequisites: ['m1-text.1'],
    intro: [
      'ASCII has only 128 codes. That is enough for English, but not for é, €, 中 or emoji. **Unicode** is one big world-wide table: it gives a number to every character of every writing system, plus symbols and emoji.',
      'A character\'s number in Unicode is its **code point**. It is written **U+** followed by at least four hex digits: \'A\' is U+0041, é is U+00E9, € is U+20AC and 😀 is U+1F600. Code points run from U+0000 to U+10FFFF, about 1.1 million possible values.',
      '**The first 128 code points are exactly ASCII.** U+0041 is 0x41 = 65, the same \'A\'. Everything from the ASCII lesson still holds.',
      'A code point is only a number in a table. It does not say which bytes go into a file. That is the job of an encoding, the next part.',
    ],
    terms: [
      { term: 'Unicode', meaning: 'The standard that gives every character in every writing system a number.' },
      { term: 'Code point', meaning: 'Unicode\'s number for a character, written U+XXXX in hex, from U+0000 to U+10FFFF.' },
      { term: 'U+', meaning: 'The prefix that marks a number as a Unicode code point; the digits after it are hexadecimal.' },
    ],
    lab: { id: 'text', caption: 'Type A, é, € and an emoji. Read the "code point" and "decimal" columns: each character has one code point, and A keeps its ASCII number 65 (U+0041). Ignore the byte columns for now.' },
    internals: [
      '**Number vs bytes.** Unicode separates two questions: which number a character has (the code point), and how that number is stored as bytes (the encoding). UTF-8, UTF-16 and UTF-32 are three encodings of the same code points.',
      '**Sequences.** Some things that look like one character on screen are several code points. An é can be stored as U+00E9, or as e (U+0065) followed by a combining accent (U+0301). Many emoji are also sequences of code points. The lab lists each code point on its own row.',
      '**Limits.** Details (optional): code points U+D800 to U+DFFF are reserved for UTF-16\'s internal use and are not characters. The highest code point is U+10FFFF because that is the largest value UTF-16 can represent.',
    ],
    experiments: [
      'Example 1: \'A\' is U+0041. 0x41 = 4 × 16 + 1 = 65, the same number as in ASCII. Every ASCII character keeps its number in Unicode.',
      'Example 2: € is U+20AC. In decimal that is 2 × 4096 + 0 × 256 + 10 × 16 + 12 = 8364. That is far above 127, so € is not an ASCII character.',
      'Example 3: 😀 is U+1F600 = 128512. It needs five hex digits because it is above U+FFFF.',
      'Type the same letter twice in the lab. Both rows show the same code point: a code point names a character, not a position in the text.',
    ],
    debug: { brief: 'A learner says: "€ is U+20AC, so it is stored as the two bytes 20 AC." Why is that not right?', hint: 'Does a code point say anything about bytes?', rootCause: 'A code point is a number in Unicode\'s table, not a byte sequence. How it is stored depends on the encoding. In UTF-8 (the next part), € is the three bytes E2 82 AC.', fix: 'Keep two separate questions: which code point (U+20AC), and which encoding turns it into bytes.' },
    quiz: [
      { q: 'What is the code point of \'A\'?', options: ['U+0041', 'U+0065', 'U+00A0', 'U+0001'], answer: 0, explain: '\'A\' is 65 = 0x41, and the first 128 code points match ASCII.' },
      { q: 'Which of these characters is NOT in ASCII?', options: ['€', 'A', '7', '?'], answer: 0, explain: '€ is U+20AC = 8364, above 127. The other three have ASCII codes.' },
      { q: 'What is the largest Unicode code point?', options: ['U+10FFFF', 'U+FFFF', 'U+007F', 'U+FFFFFFFF'], answer: 0, explain: 'Code points run from U+0000 to U+10FFFF. U+007F is the last ASCII code, and U+FFFF is only the end of the first 65,536.' },
      { q: 'The digits after U+ are written in which base?', options: ['Hexadecimal (base 16)', 'Decimal (base 10)', 'Binary (base 2)', 'Octal (base 8)'], answer: 0, explain: 'U+20AC means 0x20AC = 8364.' },
    ],
    practical: { task: 'The code point of \'a\' is U+00XX. What are the two hex digits XX? (\'a\' is 97 in decimal.)', accept: ['61', '0x61'], hint: '97 = 6 × 16 + 1.', explain: '97 = 0x61, so \'a\' is U+0061.' },
  }),

  L({
    id: 'm1-text.3', title: 'UTF-8 bytes',
    summary: 'UTF-8 stores each code point as 1 to 4 bytes. The 1-byte form is exactly ASCII.',
    prerequisites: ['m1-text.2'],
    intro: [
      '**UTF-8** turns code points into bytes in almost every file and web page, and it is the default on Linux. It uses **1, 2, 3 or 4 bytes per character**, depending on how big the code point is.',
      'U+0000 to U+007F (ASCII) take 1 byte, and that byte is the ASCII code itself. U+0080 to U+07FF take 2 bytes, U+0800 to U+FFFF take 3, and U+10000 to U+10FFFF take 4. So "A" is 41, é is C3 A9, € is E2 82 AC and 😀 is F0 9F 98 80.',
      'The first byte of a character is the **lead byte**, and it works like a label on a parcel: it says how many bytes the character has. 0xxxxxxx means 1 byte, 110xxxxx starts 2, 1110xxxx starts 3, 11110xxx starts 4. Every following byte looks like 10xxxxxx and is a **continuation byte**. The x bits, read together, are the code point.',
      'So "number of characters" and "number of bytes" are different things. "é€" is 2 characters but 5 bytes.',
    ],
    terms: [
      { term: 'UTF-8', meaning: 'An encoding that stores each Unicode code point as 1 to 4 bytes; ASCII text is already valid UTF-8.' },
      { term: 'Lead byte', meaning: 'The first byte of a UTF-8 character; its top bits say how many bytes follow.' },
      { term: 'Continuation byte', meaning: 'A byte of the form 10xxxxxx that carries more bits of the same character.' },
    ],
    lab: { id: 'text', caption: 'Type "Aé€" and an emoji, then step through. Watch how many bytes each character becomes. The orange bits in the binary column are the UTF-8 marker bits (0, 110, 1110, 11110 and 10); the rest are the code point.' },
    program: { code: `#include <stdio.h>\n#include <string.h>\n\nint main(void) {\n    const char *s = "Aé€";   // A, e-acute, euro sign\n    size_t n = strlen(s);\n    for (size_t i = 0; i < n; i++) {\n        printf("%02x ", (unsigned char)s[i]);\n    }\n    printf("\\n%zu bytes\\n", n);\n    return 0;\n}\n`, note: 'You do not need to read the C yet: just run it and read the output. The source file is saved as UTF-8 (the default on Linux), so the text "Aé€" is stored as UTF-8 bytes. The program prints every byte in hex: 41 for A, c3 a9 for é, e2 82 ac for €. Three characters, 6 bytes.' },
    internals: [
      '**Encode.** é is U+00E9 = 000 1110 1001 in 11 bits. The 2-byte form is 110xxxxx 10xxxxxx. Put the top 5 bits 00011 into the first byte and the low 6 bits 101001 into the second: 1100 0011 1010 1001 = C3 A9.',
      '**Search safely.** A byte below 0x80 is always a whole ASCII character. Every byte of a multi-byte character is 0x80 or more. So a program searching UTF-8 text for \'/\' or a newline can never match half of another character. That is a big reason UTF-8 won.',
      '**Count bytes.** C\'s `strlen()` counts bytes up to the terminating 0 byte, not characters. In a source file saved as UTF-8, `strlen("é")` is 2.',
    ],
    experiments: [
      'Example 1: "A" (U+0041) is below U+0080, so it is 1 byte: 41. ASCII text is unchanged in UTF-8.',
      'Example 2: € is U+20AC, between U+0800 and U+FFFF, so it takes 3 bytes: E2 82 AC. The lead byte E2 = 1110 0010 starts with 1110, which says "3 bytes".',
      'Example 3: 😀 is U+1F600, above U+FFFF, so it takes 4 bytes: F0 9F 98 80. F0 = 1111 0000 starts with 11110, and each of the other three bytes starts with 10.',
      'In the lab, type "héllo" and compare the character count with the byte count at the end of the byte stream.',
    ],
    debug: { brief: 'A form allows names of up to 5 characters and checks this by counting bytes. "Zoë" (3 characters) passes, but "Renée" (5 characters) is rejected. Why?', hint: 'How many bytes is é in UTF-8?', rootCause: 'é is 2 bytes in UTF-8 (C3 A9), so "Renée" is 7 bytes, not 5. Counting bytes is not counting characters once text leaves ASCII.', fix: 'Count characters by counting only the bytes that are NOT continuation bytes (bytes that do not look like 10xxxxxx), or decide that the limit is in bytes and say so.' },
    quiz: [
      { q: 'How many bytes does € (U+20AC) take in UTF-8?', options: ['3', '2', '1', '4'], answer: 0, explain: 'U+0800 to U+FFFF use the 3-byte form: E2 82 AC.' },
      { q: 'This C file is saved as UTF-8 (the default on Linux). What does it print?', code: 'printf("%zu\\n", strlen("é"));', options: ['2', '1', '4', '0'], answer: 0, explain: 'é is U+00E9, which UTF-8 stores as 2 bytes (C3 A9). strlen counts bytes up to the 0 byte, not characters.' },
      { q: 'A UTF-8 byte is 10xxxxxx. What is it?', options: ['A continuation byte of a multi-byte character', 'A complete ASCII character', 'The first byte of a 2-byte character', 'The first byte of a 4-byte character'], answer: 0, explain: 'Only continuation bytes start with 10. ASCII bytes start with 0, lead bytes with 110, 1110 or 11110.' },
      { q: 'How is the text "Hi" stored in UTF-8?', options: ['48 69 (same as ASCII)', '00 48 00 69', 'C3 48 C3 69', 'U+0048 U+0069'], answer: 0, explain: 'Code points below U+0080 take 1 byte equal to their ASCII code, so ASCII text is already valid UTF-8.' },
    ],
    practical: { task: 'How many bytes is the UTF-8 text "aé" (a, then e with an acute accent)?', accept: ['3', 'three'], hint: 'a is ASCII; é is U+00E9.', explain: 'a is 1 byte (61) and é is 2 bytes (C3 A9): 3 bytes in total.' },
  }),
];
