import { Lesson } from '../lib/lesson-types';

// Module 3, part C: literals and escape sequences in depth (after the existing module 3 lessons).
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

export const module3c: Lesson[] = [
  L({
    id: 'm3-literals', title: 'Escape sequences and literals in depth',
    summary: 'How the compiler turns 0x1F, 10UL, \'A\', "\\x41" and "a" "b" into a type and bytes, and the pitfalls hiding in octal and hex escapes.',
    prerequisites: ['m3-printf', 'm3-strings', 'm3-fixedwidth'],
    intro: [
      'A **literal** is a value written directly in the source code: `42`, `0x2A`, `\'*\'`, `"eth0"`. The C standard calls numbers and characters **constants** and text in double quotes **string literals**. Every literal has a **type**, just like a variable, and the compiler decides it from how you spelled it. That type decides how many bytes the value takes and how arithmetic with it behaves, so `1 << 31` and `1u << 31` are not the same thing.',
      '**Integer constants** can be written in decimal (`255`), **octal** with a leading zero (`0377`) or **hexadecimal** with `0x` (`0xFF`): all three are the same number. A **suffix** asks for a bigger or unsigned type: `u` for unsigned, `l` for long, `ll` for long long, combined as `ul` or `ull` in any case. Without a suffix, the compiler picks the first type from a list that can hold the value: `2147483647` is an `int`, but `2147483648` does not fit in a 32-bit int and becomes a `long`.',
      'A **character constant** such as `\'A\'` is just a small number: 65 in ASCII. In C its type is **int**, not char, so `sizeof \'A\'` is 4 on x86-64 Linux (C++ differs: there it is a char of size 1). **String literals** such as `"eth0"` are arrays of char with an extra **null terminator** `\\0` added at the end: `"eth0"` is 5 bytes. Two string literals written next to each other are joined into one: `"eth" "0"` is the same as `"eth0"`.',
      '**Escape sequences** write bytes you cannot type directly. A backslash starts one: `\\n` newline, `\\t` tab, `\\\\` backslash, `\\"` and `\\\'` quotes, `\\0` the zero byte. Two forms take numbers: an **octal escape** `\\101` (up to three octal digits) and a **hex escape** `\\x41` (any number of hex digits). However long it is written, every escape becomes **exactly one** char. The traps are in where an escape ends: `"\\0123"` is two characters, and `"\\x41BAD"` is a single, out-of-range one.',
      'Where you meet this: building binary data such as packet bytes (`"\\x01\\x80\\xc2"`), terminal colour codes (`"\\x1b[31m"`), bit masks that must be unsigned (`0x80000000u`, `1ULL << 40`), and format strings split over several lines. The lab below decodes any literal byte by byte, exactly as gcc does on x86-64 Linux.',
    ],
    terms: [
      { term: 'Literal', meaning: 'A value written directly in the source: 42, \'A\', "text". The standard calls the numeric and character ones constants.' },
      { term: 'Integer constant', meaning: 'A whole number literal: decimal, octal (leading 0) or hexadecimal (0x), with an optional suffix.' },
      { term: 'Octal', meaning: 'Base 8, digits 0-7. In C a leading 0 alone makes a number octal: 010 is eight.' },
      { term: 'Hexadecimal', meaning: 'Base 16, digits 0-9 and a-f. Written with a 0x or 0X prefix.' },
      { term: 'Suffix (u, l, ll)', meaning: 'Letters after an integer constant that request an unsigned and/or wider type, for example 10UL.' },
      { term: 'Type of a literal', meaning: 'The type the compiler gives the literal from its spelling and value; it decides its size and how operations on it behave.' },
      { term: 'Character constant', meaning: 'One character in single quotes, such as \'A\'. Its type in C is int.' },
      { term: 'Multi-character constant', meaning: 'More than one character in single quotes, such as \'ab\'. Its value is implementation-defined; gcc warns.' },
      { term: 'String literal', meaning: 'Text in double quotes. An array of char, with a \\0 appended, stored in memory the program must not modify.' },
      { term: 'Null terminator (\\0)', meaning: 'The byte with value 0 that marks the end of a C string.' },
      { term: 'Escape sequence', meaning: 'A backslash followed by characters that together stand for one character, such as \\n or \\x41.' },
      { term: 'Octal / hex escape', meaning: '\\ooo with 1-3 octal digits, or \\x followed by any number of hex digits. Each produces a single char.' },
      { term: 'String literal concatenation', meaning: 'Adjacent string literals, separated only by whitespace or comments, are joined into one array at compile time.' },
      { term: 'Compound literal', meaning: 'A C99 unnamed object written as (type){ initializers }, for example (int[]){1, 2, 3}.' },
      { term: 'Implementation-defined', meaning: 'Behaviour the standard leaves to the compiler, which must document its choice (for example whether char is signed).' },
    ],
    lab: { id: 'm3-literal', caption: 'Type any C literal, or pick an example, and step through it. Each step highlights the characters the compiler reads and shows the byte or bytes they produce. Compare "\\x41" "BAD" with "\\x41BAD", and "\\0123" with "a\\0b". For integer and character constants the last step shows the chosen type, sizeof and the little-endian bytes of the value.' },
    program: { note: 'Step through and compare each printed number with the literal that produced it. The loop prints every byte of s, including the final 00 the compiler added.', code: `#include <stdio.h>

int main(void) {
    // One value, three spellings: decimal, octal (leading 0), hexadecimal (0x)
    int dec = 255, oct = 0377, hx = 0xFF;
    printf("%d %d %d\\n", dec, oct, hx);

    // The type of a literal: sizeof shows how many bytes its type takes
    printf("sizeof 10=%zu 10L=%zu 10LL=%zu 10U=%zu\\n", sizeof 10, sizeof 10L, sizeof 10LL, sizeof 10U);
    printf("sizeof 2147483647=%zu 2147483648=%zu\\n", sizeof 2147483647, sizeof 2147483648);

    // A character constant has type int in C
    printf("'A'=%d sizeof 'A'=%zu sizeof(char)=%zu\\n", 'A', sizeof 'A', sizeof(char));

    // Escapes: each one becomes ONE byte. Adjacent literals are joined.
    char s[] = "A\\x42\\103" "D\\t\\\\\\n";
    for (int i = 0; i < (int)sizeof s; i++) {
        printf("%02x ", (unsigned char)s[i]);
    }
    printf("| sizeof s=%zu\\n", sizeof s);

    // An octal escape reads at most 3 digits: "\\0123" is \\012 then '3'
    char t[] = "\\0123";
    printf("t[0]=%d t[1]=%d sizeof t=%zu\\n", t[0], t[1], sizeof t);
    return 0;
}
` },
    internals: [
      '**How the type of an integer constant is chosen** (C17 6.4.4.1). The compiler walks a list and takes the first type that can represent the value. Decimal without suffix: int, long, long long. Octal or hex without suffix: int, unsigned int, long, unsigned long, long long, unsigned long long. With `u`: only unsigned types; with `l` or `ll`: start at long or long long. On x86-64 Linux (the LP64 model) int is 4 bytes and long and long long are 8, so `2147483648` is a long but `0x80000000` is an unsigned int. A decimal constant too big for long long has no standard type: gcc warns "integer constant is so large that it is unsigned" and gives it its 16-byte extended type `__int128`.',
      '**There are no negative literals.** `-2147483648` is the unary minus operator applied to the constant `2147483648`, which is a long on x86-64 Linux, so the whole expression is a long, not an int. That is why `<limits.h>` defines INT_MIN as `(-INT_MAX - 1)`. Similarly `1 << 31` shifts a signed int into its sign bit, which is undefined behaviour in C17, while `1u << 31` is a well-defined unsigned value; use `1ULL << n` for shifts of 32 or more.',
      '**Character constants.** \'A\' has type int and value 65. With one char inside, the value is that char converted to int, so the signedness of char matters: char is signed on x86-64 Linux (implementation-defined; it is unsigned on ARM64 Linux), and `\'\\xff\'` is -1 there. A constant with several chars, such as `\'ab\'`, has an implementation-defined value; gcc packs the bytes with the first one highest (24930 = 0x6162) and warns "multi-character character constant".',
      '**Escape sequences are decoded before literals are joined.** The standard describes translation in phases: phase 5 converts escapes to bytes, phase 6 concatenates adjacent string literals, and only then is the single \\0 appended. So in `"\\x41" "BAD"` the hex escape ends at the closing quote and you get 0x41 \'B\' \'A\' \'D\' \\0. A hex escape takes **every** hex digit that follows: in `"\\x41BAD"` the value is 0x41BAD, too big for a char. C17 makes that a constraint violation; gcc warns "hex escape sequence out of range" and keeps the low 8 bits (0xad). An octal escape stops after at most three digits, so `"\\0123"` is \\012 (newline, 10) followed by \'3\'. An escape the standard does not define, like `\\q`, is undefined behaviour; gcc warns and uses \'q\'. `\\e` (ESC) is a gcc extension, not standard C.',
      '**String literals are not modifiable.** A string literal is an array with static storage duration: it exists for the whole run. Its type is char[N] (not const char[N], for historical reasons), but modifying it is undefined behaviour. In practice gcc puts it in the read-only `.rodata` section; on this machine (gcc 13.3, x86-64 Linux) `char *p = "hello"; p[0] = \'H\';` compiles without a warning and the program is killed by SIGSEGV. Write `const char *p = "hello";` so the compiler rejects the write, or `char a[] = "hello";` to get your own writable copy on the stack. Identical literals may share storage, so even comparing their addresses tells you nothing reliable.',
      '**Compound literals** (C99) create an unnamed object of a given type in place: `(int[]){10, 20, 30}` is an int array of 3, `(struct point){ .x = 1, .y = 2 }` a struct. Unlike string literals they are modifiable (unless declared const), and inside a function they have automatic storage: they live until the end of the enclosing block, like a local variable. They are handy for passing a temporary array or struct to a function without naming it.',
    ],
    experiments: [
      'In the lab, step through "\\x41BAD", then "\\x41" "BAD". Count the bytes in each. Then try "\\x41\\x42AD" to see a third way to write what was intended.',
      'Step through \'\\xff\' and then 255. Both are int constants. Why is one -1 and the other 255?',
      'Try 0x80000000 and 2147483648 in the lab: the same number, two different types. Then add a u suffix to the decimal one.',
      'In the program, add printf("%zu\\n", sizeof "eth0"); before running, predict the answer (remember the \\0).',
      'Change t to "\\0129". The 9 is not an octal digit: how many bytes does t have now? Then try "\\08".',
    ],
    debug: {
      brief: 'This program wants the byte 0x41 followed by the text "BAD" (4 bytes). It prints "1 byte(s): ad" and gcc prints a warning. Read the warning and find out where the escape ends.',
      realOnly: true,
      code: `#include <stdio.h>
#include <string.h>

int main(void) {
    // Intended: the byte 0x41 ('A') followed by the text "BAD"
    const char msg[] = "\\x41BAD";
    printf("%zu byte(s):", strlen(msg));
    for (size_t i = 0; i < strlen(msg); i++) {
        printf(" %02x", (unsigned char)msg[i]);
    }
    printf("\\n");
    return 0;
}
`,
      hint: 'Which characters of BAD are hex digits?',
      rootCause: 'A hex escape continues as long as hex digits follow, and B, A and D are all hex digits. "\\x41BAD" is therefore ONE escape with value 0x41BAD, which does not fit in a char. gcc reports "hex escape sequence out of range" and keeps the low byte 0xad, so the string is 1 byte long.',
      fix: 'End the escape with the closing quote and let concatenation join the parts: "\\x41" "BAD". Writing all four bytes as escapes ("\\x41\\x42\\x41\\x44") or using an octal escape with three digits ("\\101BAD") also works.',
    },
    quiz: [
      { q: 'What does this print on x86-64 Linux?', code: 'printf("%zu %zu\\n", sizeof \'A\', sizeof "A");', options: ['1 1', '4 2', '1 2', '4 1'], answer: 1, explain: 'A character constant has type int in C (4 bytes). "A" is a char[2]: the letter and the \\0.' },
      { q: 'How many bytes does sizeof report for this array?', code: 'char s[] = "\\0123" "4";', options: ['3', '4', '6', '7'], answer: 1, explain: '\\012 is one byte (an octal escape reads at most 3 digits), then \'3\', then \'4\' from the second literal, then one \\0: 4 bytes.' },
      { q: 'What is the type of 0x80000000 on x86-64 Linux (int is 32 bits)?', options: ['int', 'unsigned int', 'long', 'unsigned long'], answer: 1, explain: 'It does not fit in int (max 0x7FFFFFFF). Hex constants may use unsigned int, the next candidate, which holds it. The decimal 2147483648 would become long instead.' },
      { q: 'char *p = "hello"; p[0] = \'H\'; — what does C17 say?', options: ['It prints Hello', 'It is a compile error', 'It is undefined behaviour', 'It changes every "hello" in the program'], answer: 2, explain: 'Modifying a string literal is undefined behaviour. gcc compiles it without a warning; on x86-64 Linux the literal is in read-only memory and the program typically dies with SIGSEGV. Use char p[] = "hello" for a writable copy.' },
    ],
    practical: {
      task: 'Write a single hex escape for the ESC character (decimal 27), as it would appear inside a string, for example in "\\x1b[0m".',
      accept: ['\\x1b', '\\033', '\\x01b'],
      hint: '27 = 16 + 11.',
      explain: '27 is 0x1b, so the escape is \\x1b (\\033 in octal). Terminal colour codes start with it. Beware: "\\x1bad" would swallow the a and d.',
    },
  }),
];
