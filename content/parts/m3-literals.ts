import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 3, status: 'ready' });

// m3-literals split into 2 parts: the forms a literal can take (and the type each one gets),
// then octal and hex escapes and where they end.
export const m3LiteralsParts: Lesson[] = [
  L({
    id: 'm3-literals.1', title: 'Literal forms',
    summary: 'How you spell a literal, 255, 0377, 0xFF, 10UL, \'A\' or "eth0", decides its type and its size.',
    prerequisites: ['m3-printf', 'm3-strings', 'm3-fixedwidth'],
    intro: [
      'A **literal** is a value written directly in the source code: `42`, `0x2A`, `\'*\'`, `"eth0"`. The C standard calls the numbers and characters **constants** and text in double quotes **string literals**. Every literal has a **type**, just like a variable, and the compiler decides it from how you spelled it.',
      '**Integer constants** can be written in decimal (`255`), **octal** with a leading zero (`0377`) or **hexadecimal** with `0x` (`0xFF`): all three are the same number. A **suffix** asks for a wider or unsigned type: `u` for unsigned, `l` for long, `ll` for long long, combined as `ul` or `ull` in either case. Without a suffix the compiler picks the first type that can hold the value: `2147483647` is an int, but `2147483648` does not fit in a 32-bit int and becomes a long.',
      'A **character constant** such as `\'A\'` is just a small number, 65 in ASCII, and in C its type is **int**: `sizeof \'A\'` is 4 on x86-64 Linux. A **string literal** such as `"eth0"` is an array of char with a `\\0` added at the end, so it takes 5 bytes. Two string literals written next to each other are joined into one: `"eth" "0"` is the same as `"eth0"`.',
    ],
    terms: [
      { term: 'Literal', meaning: 'A value written directly in the source: 42, \'A\', "text". The standard calls the numeric and character ones constants.' },
      { term: 'Octal', meaning: 'Base 8, digits 0-7. In C a leading 0 alone makes a number octal: 010 is eight.' },
      { term: 'Hexadecimal', meaning: 'Base 16, digits 0-9 and a-f. Written with a 0x or 0X prefix.' },
      { term: 'Suffix (u, l, ll)', meaning: 'Letters after an integer constant that request an unsigned and/or wider type, for example 10UL.' },
      { term: 'Character constant', meaning: 'One character in single quotes, such as \'A\'. Its type in C is int.' },
      { term: 'String literal concatenation', meaning: 'Adjacent string literals, separated only by whitespace or comments, are joined into one array at compile time.' },
    ],
    program: { note: 'Compare each printed number with the literal that produced it. The first line shows one value spelled three ways. The sizeof lines show the type each spelling gets: 4 bytes for int and unsigned int, 8 for long and long long on x86-64 Linux. The last line counts the \\0 at the end of each string.', code: `#include <stdio.h>

int main(void) {
    // One value, three spellings: decimal, octal (leading 0), hexadecimal (0x)
    int dec = 255, oct = 0377, hx = 0xFF;
    printf("%d %d %d\\n", dec, oct, hx);

    // A suffix or a large value changes the type, and so the size
    printf("sizeof 10=%zu 10L=%zu 10LL=%zu 10U=%zu\\n", sizeof 10, sizeof 10L, sizeof 10LL, sizeof 10U);
    printf("sizeof 2147483647=%zu 2147483648=%zu\\n", sizeof 2147483647, sizeof 2147483648);

    // A character constant is an int; a string literal is a char array plus '\\0'
    printf("'A'=%d sizeof 'A'=%zu\\n", 'A', sizeof 'A');
    printf("sizeof \\"eth0\\"=%zu sizeof \\"eth\\" \\"0\\"=%zu\\n", sizeof "eth0", sizeof "eth" "0");
    return 0;
}
` },
    internals: [
      '**How the type of an integer constant is chosen** (C17 6.4.4.1). The compiler walks a list and takes the first type that can hold the value. Decimal without suffix: int, long, long long. Octal or hex without suffix: int, unsigned int, long, unsigned long, long long, unsigned long long. With `u`: only the unsigned types; with `l` or `ll`: start at long or long long. On x86-64 Linux int is 4 bytes and long is 8, so `2147483648` is a long but `0x80000000` is an unsigned int.',
      '**There are no negative literals.** `-2147483648` is the minus operator applied to the constant `2147483648`, which is a long, so the whole expression is a long, not an int. That is why `<limits.h>` defines INT_MIN as `(-INT_MAX - 1)`. Likewise `1 << 31` shifts into the sign bit of an int, which is undefined behaviour in C17, while `1u << 31` is a well-defined unsigned value; use `1ULL << n` for shifts of 32 or more.',
      '**String literals are read-only.** A string literal exists for the whole run, and modifying it is undefined behaviour; gcc puts it in the read-only `.rodata` section, so `char *p = "hello"; p[0] = \'H\';` compiles without a warning and is killed by SIGSEGV on x86-64 Linux. Write `const char *p = "hello";` so the compiler rejects the write, or `char a[] = "hello";` to get your own writable copy.',
    ],
    experiments: [
      'Example 1: `printf("%d\\n", 010 + 0x10);` prints `24`. The leading 0 makes 010 octal (eight), and 0x10 is sixteen.',
      'Example 2: `0x80000000` and `2147483648` are the same number with different types on x86-64 Linux: the hex one is an unsigned int (4 bytes), the decimal one a long (8 bytes), because decimal constants never become unsigned without a `u`. `2147483648u` is an unsigned int again.',
      'Example 3: `printf("%zu %zu\\n", sizeof \'A\', sizeof "A");` prints `4 2`. \'A\' is an int; "A" is a char array holding \'A\' and the terminating \\0.',
    ],
    debug: { brief: 'A timer should print `45:10` (45 minutes, 10 seconds). It prints `37:8`.', code: `#include <stdio.h>

int main(void) {
    int minutes = 045;
    int seconds = 010;
    printf("%d:%d\\n", minutes, seconds);
    return 0;
}
`, hint: 'What does a leading 0 mean on an integer constant?', rootCause: 'The leading zeros, added to line the numbers up, make both constants octal: 045 is 4*8 + 5 = 37 and 010 is 8. The compiler gives no warning because both are valid octal. (A digit 8 or 9 after a leading 0, as in 09, is a compile error: "invalid digit in octal constant".)', fix: 'int minutes = 45; int seconds = 10; and use %02d in printf if two digits are wanted.' },
    quiz: [
      { q: 'What does this print on x86-64 Linux?', code: 'printf("%zu %zu\\n", sizeof \'A\', sizeof "A");', options: ['1 1', '4 2', '1 2', '4 1'], answer: 1, explain: 'A character constant has type int in C (4 bytes). "A" is a char[2]: the letter and the \\0.' },
      { q: 'What is the type of 0x80000000 on x86-64 Linux with gcc (int is 32 bits)?', options: ['int', 'unsigned int', 'long', 'unsigned long'], answer: 1, explain: 'It does not fit in int (max 0x7FFFFFFF). Hex constants may use unsigned int, the next candidate, which holds it. The decimal 2147483648 would become long instead.' },
      { q: 'What does this print?', code: 'printf("%d\\n", 010 + 0x10);', options: ['24', '20', '26', '1010'], answer: 0, explain: '010 is octal, eight; 0x10 is hexadecimal, sixteen. 8 + 16 = 24.' },
      { q: 'What does sizeof report for this string literal?', code: 'sizeof "eth" "0"', options: ['5', '4', '6', '8'], answer: 0, explain: 'The two literals are joined into "eth0" before the \\0 is added: 4 characters plus one terminator, 5 bytes.' },
    ],
    practical: { task: 'What does printf("%d\\n", 0x1F); print?', accept: ['31'], hint: '0x1F is 1 sixteen plus 15.', explain: '0x1F = 16 + 15 = 31.' },
  }),

  L({
    id: 'm3-literals.2', title: 'Advanced escapes',
    summary: 'Octal and hex escapes write any byte, each becomes exactly one char, and the traps are in where they end.',
    prerequisites: ['m3-literals.1'],
    intro: [
      'An **escape sequence** writes a character you cannot type directly. You already know the simple ones: `\\n` newline, `\\t` tab, `\\\\` backslash, `\\"` and `\\\'` quotes, `\\0` the zero byte. Two more forms take a number, so they can write any byte: an **octal escape** `\\101` (one to three octal digits) and a **hex escape** `\\x41` (`\\x` and hex digits). Both of these are \'A\'.',
      'However it is written, every escape becomes **exactly one** char. `"A\\x42\\103D"` is 4 characters plus the \\0.',
      'The traps are in where an escape ends. An octal escape stops after at most three digits, so `"\\0123"` is `\\012` (a newline) followed by `\'3\'`. A hex escape takes **every** hex digit that follows, so `"\\x41BAD"` is one escape with the value 0x41BAD, not \'A\' then "BAD". Close the literal to stop it: `"\\x41" "BAD"`.',
    ],
    terms: [
      { term: 'Escape sequence', meaning: 'A backslash followed by characters that together stand for one character, such as \\n or \\x41.' },
      { term: 'Octal escape', meaning: '\\ followed by 1-3 octal digits, for example \\101 or \\0. Produces one char.' },
      { term: 'Hex escape', meaning: '\\x followed by any number of hex digits, for example \\x1b. Produces one char.' },
    ],
    program: { note: 'The loop prints every byte of s in hex, including the final 00 the compiler added: A, B (\\x42), C (\\103), D, tab, backslash, newline, \\0. t shows an octal escape stopping after three digits. u shows the safe way to put text straight after a hex escape: end the literal and start a new one.', code: `#include <stdio.h>

int main(void) {
    // Each escape becomes ONE byte. Adjacent literals are joined.
    char s[] = "A\\x42\\103" "D\\t\\\\\\n";
    for (int i = 0; i < (int)sizeof s; i++) {
        printf("%02x ", (unsigned char)s[i]);
    }
    printf("| sizeof s=%zu\\n", sizeof s);

    // An octal escape reads at most 3 digits: "\\0123" is \\012 then '3'
    char t[] = "\\0123";
    printf("t[0]=%d t[1]=%d sizeof t=%zu\\n", t[0], t[1], sizeof t);

    // A hex escape ends at the first non-hex character, or at the closing quote
    char u[] = "\\x41" "BAD";
    printf("%s sizeof u=%zu\\n", u, sizeof u);
    return 0;
}
` },
    internals: [
      '**Escapes are decoded before literals are joined.** The standard describes translation in phases: phase 5 converts escapes to bytes, phase 6 joins adjacent string literals, and only then is the single \\0 appended. So in `"\\x41" "BAD"` the hex escape ends at the closing quote and you get 0x41 \'B\' \'A\' \'D\' \\0.',
      '**Out-of-range escapes.** In `"\\x41BAD"` the value 0x41BAD does not fit in a char. C17 makes that a constraint violation; gcc warns "hex escape sequence out of range" and keeps the low 8 bits (0xad). An escape the standard does not define, like `\\q`, is undefined behaviour; gcc warns and uses \'q\'. `\\e` (ESC) is a gcc extension, not standard C: write `\\x1b` or `\\033`.',
      '**Escapes in character constants.** `\'\\101\'` is 65, like \'A\'. The value of a one-char constant is that char converted to int, so the signedness of char matters: char is signed on x86-64 Linux (implementation-defined; it is unsigned on ARM64 Linux), and `\'\\xff\'` is -1 there.',
    ],
    experiments: [
      'Example 1: `char s[] = "\\0123" "4";` gives `sizeof s` = 4: \\012 (one byte, newline), \'3\', \'4\' from the second literal, then the \\0.',
      'Example 2: `printf("%zu %zu\\n", strlen("a\\0b"), sizeof "a\\0b");` prints `1 4`. The \\0 escape is a real zero byte inside the array, so strlen stops at it, while sizeof counts all four bytes: a, \\0, b and the terminator.',
      'Example 3: `printf("%d\\n", \'\\xff\');` prints `-1` on x86-64 Linux with gcc: the byte 0xff stored in a signed char is -1, and the constant has that value as an int.',
    ],
    debug: {
      brief: 'This program wants the byte 0x41 followed by the text "BAD" (4 bytes). It prints "1 byte(s): ad" and gcc prints a warning. Read the warning and find out where the escape ends.',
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
      { q: 'How many bytes does sizeof report for this array?', code: 'char s[] = "\\0123" "4";', options: ['3', '4', '6', '7'], answer: 1, explain: '\\012 is one byte (an octal escape reads at most 3 digits), then \'3\', then \'4\' from the second literal, then one \\0: 4 bytes.' },
      { q: 'What does this print on x86-64 Linux with gcc?', code: 'printf("%d\\n", \'\\xff\');', options: ['255', '-1', '0', '-255'], answer: 1, explain: 'char is signed on x86-64 Linux, so the byte 0xff as a char is -1, and the character constant has that value.' },
      { q: 'How many chars does the escape sequence in "\\x41BAD" produce?', options: ['One, with gcc warning "hex escape sequence out of range"', 'Four: A, B, A, D', 'Two: A and BAD', 'None: it is a compile error under gcc'], answer: 0, explain: 'The hex escape swallows B, A and D. Every escape becomes one char; the value 0x41BAD is too big, so gcc warns and keeps 0xad.' },
      { q: 'What does this print?', code: 'printf("%zu %zu\\n", strlen("a\\0b"), sizeof "a\\0b");', options: ['1 4', '3 4', '1 3', '3 3'], answer: 0, explain: 'strlen stops at the \\0 escape after a, so 1. sizeof counts a, \\0, b and the terminating \\0: 4.' },
    ],
    practical: {
      task: 'Write a single hex escape for the ESC character (decimal 27), as it would appear inside a string, for example in "\\x1b[0m".',
      accept: ['\\x1b', '\\033', '\\x01b'],
      hint: '27 = 16 + 11.',
      explain: '27 is 0x1b, so the escape is \\x1b (\\033 in octal). Terminal colour codes start with it. Beware: "\\x1bad" would swallow the a and d.',
    },
  }),
];
