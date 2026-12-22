import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 6, status: 'ready' });

const c = String.raw; // C source below is written exactly as the learner sees it

// m6-impl-atoi split into 2 one-idea lessons (CURRICULUM_RESTRUCTURING.md, section 9).
export const parts: Lesson[] = [
  L({
    id: 'm6-impl-atoi.1', title: 'Parse digits',
    summary: 'Turn decimal text into an int one digit at a time, and check for overflow before it can happen.',
    prerequisites: ['m6-impl-str', 'm3-printf', 'm1-twos'],
    intro: [
      'A config file holds the characters `\'8\' \'0\' \'8\' \'0\'`, not the number 8080. To **parse** text is to turn it into a value. The library function atoi from `<stdlib.h>` does it for decimal ints. Here you write your own, `my_atoi`.',
      'Digits arrive from the left, so **each new digit multiplies what you have by 10 and adds itself**: "742" is ((0·10 + 7)·10 + 4)·10 + 2. The value of a digit character is `c - \'0\'`, because the C standard guarantees that the codes for \'0\' to \'9\' are consecutive. Like atoi, my_atoi first skips leading spaces, accepts one optional sign, and stops at the first character that is not a digit.',
      'Too many digits push `value * 10 + d` past INT_MAX (2147483647). That is **signed overflow**: undefined behaviour. So the check must come before the multiplication: if `value > (INT_MAX - d) / 10`, the next step would overflow. my_atoi then reports failure through `*ok` instead of computing it. The library function strtol does the same kind of check and can report the error; atoi cannot.',
    ],
    terms: [
      { term: 'Parse', meaning: 'Read text and convert it into a value, for example "42" into the int 42.' },
      { term: 'atoi', meaning: 'int atoi(const char *s) from <stdlib.h>: parses a decimal int. It cannot report errors, and overflow is undefined behaviour.' },
      { term: 'INT_MAX', meaning: 'The largest int, 2147483647 for 32-bit ints, from <limits.h>.' },
      { term: 'Signed overflow', meaning: 'An int calculation whose true result does not fit in int. Undefined behaviour in C.' },
      { term: 'strtol', meaning: 'long strtol(const char *s, char **end, int base): like atoi, but reports where it stopped and sets errno to ERANGE on overflow.' },
    ],
    program: { code: c`#include <stdio.h>
#include <limits.h>

int my_atoi(char *s, int *ok) {          // *ok = 0: no digits, or too big
    while (*s == ' ') s++;               // 1. skip leading spaces
    int sign = 1;
    if (*s == '-' || *s == '+') sign = (*s++ == '-') ? -1 : 1;  // 2. optional sign
    int value = 0;
    *ok = (*s >= '0' && *s <= '9');
    while (*s >= '0' && *s <= '9') {     // 3. digits until the first non-digit
        int d = *s++ - '0';              // '7' - '0' == 7
        if (value > (INT_MAX - d) / 10) { *ok = 0; return 0; }  // check BEFORE it overflows
        value = value * 10 + d;
    }
    return sign * value;
}

int main(void) {
    char *tests[] = {"742", "  -42abc", "x9", "2147483647", "2147483648"};
    for (int i = 0; i < 5; i++) {
        int ok, v = my_atoi(tests[i], &ok);
        printf("\"%s\" -> %d (ok=%d)\n", tests[i], v, ok);
    }
    return 0;
}
`, note: 'Step "742" and watch value grow 0, 7, 74, 742. For "  -42abc" the spaces are skipped, the sign is recorded, and the loop stops at \'a\'. "x9" has no digit where one is expected, so ok is 0. "2147483647" is exactly INT_MAX and passes the check every time; for "2147483648" the check sees that 214748364 · 10 + 8 would exceed INT_MAX and stops without computing it.' },
    internals: [
      '**Check.** `value * 10 + d <= INT_MAX` is the same as `value <= (INT_MAX - d) / 10` for these non-negative numbers (the division rounds down). The right side uses only values that always fit, so the check itself can never overflow. strtol performs an equivalent check, for long.',
      '**Sign.** This my_atoi works with the magnitude and applies the sign at the end. So it rejects "-2147483648" (INT_MIN) even though that value fits: its magnitude does not. A parser that wants INT_MIN can accumulate a negative value instead, or parse into a wider type.',
      '**Library.** The real atoi has no `ok` output at all. atoi("abc") returns 0, exactly like atoi("0"); atoi("8o80") returns 8; a number too big for int is undefined behaviour. glibc implements it as `(int) strtol(s, NULL, 10)`. For input you do not control, use strtol: `errno = 0; long v = strtol(s, &end, 10);` Then `end == s` means no digits, `*end != \'\\0\'` means trailing junk, and `errno == ERANGE` means overflow.',
    ],
    experiments: [
      'Example 1: "305" is parsed as value = 0·10 + 3 = 3, then 3·10 + 0 = 30, then 30·10 + 5 = 305. Each step uses `*s - \'0\'`: \'3\' (51) - \'0\' (48) = 3.',
      'Example 2: `atoi("  +12x34")` returns 12. The spaces are skipped, \'+\' is accepted, 1 and 2 are digits, and \'x\' ends the conversion. The "34" after it is never read.',
      'Example 3: for "2147483648", after "214748364" value is 214748364 and the next digit is 8. (INT_MAX - 8) / 10 is 214748363, and 214748364 > 214748363, so the next step would overflow: my_atoi stops with ok = 0. With the digit 7 the check passes and value becomes exactly 2147483647.',
    ],
    debug: { brief: 'parse_digits("42a") should return 42, but the program prints `469`.', code: c`#include <stdio.h>

// Bug hunt: "42a" should give 42.
int parse_digits(char *s) {
    int value = 0;
    while (*s >= '0') {
        value = value * 10 + (*s - '0');
        s++;
    }
    return value;
}

int main(void) {
    printf("%d\n", parse_digits("42a"));
    return 0;
}
`, hint: 'Is \'a\' greater than or equal to \'0\'?', rootCause: 'The loop checks only the lower bound. \'a\' is 97, which is >= \'0\' (48), so it is treated as the digit 97 - 48 = 49: 42 · 10 + 49 = 469. The loop stops only at the terminator.', fix: 'while (*s >= \'0\' && *s <= \'9\')' },
    quiz: [
      { q: 'What does atoi("  +12x34") return?', options: ['12', '0', '1234', 'It is undefined'], answer: 0, explain: 'Leading spaces are skipped, \'+\' is accepted, then 1 and 2 are digits and \'x\' stops the conversion: 12.' },
      { q: 'atoi("abc") returns 0. What does that tell the caller?', options: ['Nothing certain: atoi("0") also returns 0', 'That the text was "0"', 'That the text had no digits', 'That an overflow happened'], answer: 0, explain: 'atoi has no way to report an error, so a 0 result cannot be told apart from a real "0". strtol\'s end pointer can.' },
      { q: 'Which test, done before `value = value * 10 + d`, prevents signed overflow? (value >= 0, 0 <= d <= 9)', options: ['if (value > (INT_MAX - d) / 10)', 'if (value * 10 + d > INT_MAX)', 'if (value * 10 + d < 0)', 'if (value > INT_MAX)'], answer: 0, explain: 'The other tests compute value * 10 + d first, which is the overflow itself (undefined behaviour), or test something that can never be true. (INT_MAX - d) / 10 always fits in an int.' },
      { q: 'After `errno = 0; long v = strtol("123abc", &end, 10);`, which is true?', options: ['v == 123 and *end == \'a\'', 'v == 0 and errno == EINVAL', 'v == 123 and end points to the terminator', 'The behaviour is undefined'], answer: 0, explain: 'strtol converts the longest valid prefix, 123, and sets end to the first unused character, \'a\'. It is not an overflow, so errno stays 0.' },
    ],
    practical: { task: 'What does my_atoi("-  42", &ok) from the program return?', accept: ['0'], hint: 'After the sign comes a space. Is that a digit?', explain: 'The sign is read, then a space follows. A space is not a digit, so the digit loop never runs: value is 0 and ok is 0.' },
  }),

  L({
    id: 'm6-impl-atoi.2', title: 'Format an integer',
    summary: 'Turn an int into text with % and /, reverse the digits, and handle INT_MIN without overflow.',
    prerequisites: ['m6-impl-atoi.1'],
    intro: [
      'To **format** a value is to parse in reverse: the value becomes the characters that show it. `v % 10` gives the **last** decimal digit and `v / 10` removes it. 1234 gives 4, then 3, 2, 1. **The digits come out backwards**, so collect them in a small buffer and print the buffer in reverse, one character at a time with putchar.',
      'The same loop with 16 instead of 10 prints hexadecimal. A **digit table** `"0123456789abcdef"` turns a digit value into its character: `digits[11]` is \'b\'. This loop is the heart of what printf does for %d, %u and %x.',
      'A negative number prints a \'-\' and then the digits of its magnitude. One value needs care: INT_MIN, -2147483648. Its negation does not fit in an int, so `v = -v` would be signed overflow. The fix is to work in `unsigned`, where arithmetic wraps in a defined way: `0u - (unsigned)v` is exactly 2147483648.',
    ],
    terms: [
      { term: 'Format', meaning: 'Convert a value into text, for example 255 into "ff".' },
      { term: 'Digit table', meaning: 'A string such as "0123456789abcdef", indexed by a digit value to get its character.' },
      { term: 'INT_MIN', meaning: 'The most negative int, -2147483648 with 32-bit two\'s complement ints. It has no positive counterpart in int.' },
      { term: 'putchar', meaning: 'int putchar(int c) from <stdio.h>: writes one character to standard output.' },
    ],
    lab: { id: 'm6-printf', props: { fmt: '[%5d] [%-5d] [%05d] [%x] [%#X]', args: '42, 42, -42, 255, 255' }, caption: 'Step through a printf format string: literal text is copied, and each % specification is split into flags, width, precision, length and conversion, then the next argument is fetched and formatted. The digits themselves come from the loop in this part.' },
    program: { code: c`#include <stdio.h>

void print_int(int v, unsigned base) {    // base 10 or 16, using only putchar
    char digits[] = "0123456789abcdef";
    char buf[32];                         // 32 binary digits at most
    int i = 0;
    unsigned u = (unsigned)v;             // work in unsigned: -INT_MIN does not fit in int
    if (v < 0 && base == 10) { putchar('-'); u = 0u - u; }  // unsigned wraps: defined
    do {
        buf[i++] = digits[u % base];      // lowest digit first
        u = u / base;
    } while (u != 0);
    while (i > 0) putchar(buf[--i]);      // print them in reverse
    putchar('\n');
}

int main(void) {
    print_int(1234, 10);
    print_int(0, 10);
    print_int(-2147483647 - 1, 10);       // INT_MIN
    print_int(255, 16);
    print_int(-1, 16);                    // no sign in base 16
    return 0;
}
`, note: 'For 1234, watch buf fill with \'4\', \'3\', \'2\', \'1\', then the second loop print them from the end. The do-while runs at least once, so 0 prints "0". INT_MIN is written -2147483647 - 1 because the literal 2147483648 does not fit in int; the unsigned path turns it into the magnitude 2147483648. In base 16 no sign is printed: (unsigned)-1 is 0xffffffff, which matches printf("%x", -1u).' },
    internals: [
      '**Convert.** Converting a negative int to unsigned is defined as adding 2³² (on x86-64 Linux, unsigned is 32 bits): -2147483648 becomes 2147483648 and -1 becomes 4294967295. `0u - u` is then computed modulo 2³², which gives the magnitude for every negative v, INT_MIN included.',
      '**Buffer.** The longest case, base 2 of a 32-bit value, needs 32 characters. Base 10 needs at most 10 digits and base 16 at most 8. The sign is printed directly, so it needs no room in buf.',
      '**Details (optional).** glibc\'s printf (`vfprintf`) uses the same digit loop plus a parser for the format. For each % it reads flags, width, precision, a length modifier and the conversion letter, fetches the argument, formats it and pads it to the width. The characters go into the stdout buffer, not straight to the screen.',
    ],
    experiments: [
      'Example 1: formatting 507 in base 10: 507 % 10 = 7, 507 / 10 = 50; 50 % 10 = 0, 50 / 10 = 5; 5 % 10 = 5, 5 / 10 = 0. buf holds \'7\' \'0\' \'5\', and printing it in reverse gives "507".',
      'Example 2: `print_int(48879, 16)`: 48879 % 16 = 15 (\'f\'), then 3054 % 16 = 14 (\'e\'), 190 % 16 = 14 (\'e\'), 11 % 16 = 11 (\'b\'). Reversed: "beef".',
      'Example 3: `print_int(-16, 16)` prints "fffffff0". (unsigned)-16 is 2³² - 16 = 0xFFFFFFF0, and the base-16 path prints no sign.',
    ],
    debug: { brief: 'print_uint(507) prints `507`, but print_uint(0) prints an empty line instead of `0`.', code: c`#include <stdio.h>

// Bug hunt: print_uint(0) prints an empty line.
void print_uint(unsigned u) {
    char buf[10];
    int i = 0;
    while (u != 0) {
        buf[i++] = (char)('0' + u % 10);
        u = u / 10;
    }
    while (i > 0) putchar(buf[--i]);
    putchar('\n');
}

int main(void) {
    print_uint(507);
    print_uint(0);
    return 0;
}
`, hint: 'How many times does the first loop run when u is 0?', rootCause: 'A while loop tests its condition first. For u = 0 the condition is false immediately, no digit is stored, and nothing is printed. 0 still needs one digit.', fix: 'Use a do-while loop, which runs at least once: do { buf[i++] = (char)(\'0\' + u % 10); u = u / 10; } while (u != 0);' },
    quiz: [
      { q: 'Formatting 507 in base 10 with the % 10 / 10 loop: in which order are the digits produced?', options: ['7, 0, 5', '5, 0, 7', '0, 5, 7', 'It depends on the CPU'], answer: 0, explain: '507 % 10 = 7, then 50 % 10 = 0, then 5. The digits come out lowest first, so they are stored and printed in reverse.' },
      { q: 'Why does print_int convert v to unsigned before negating?', options: ['-INT_MIN overflows int, which is undefined; unsigned arithmetic wraps in a defined way', 'Unsigned division is faster', 'putchar needs unsigned values', 'To print hexadecimal'], answer: 0, explain: '-(-2147483648) is 2147483648, which does not fit in a 32-bit int. In unsigned arithmetic 0u - 2147483648u is exactly 2147483648u.' },
      { q: 'With the digit table "0123456789abcdef", what does print_int(255, 16) print?', options: ['ff', '255', 'FF', 'f'], answer: 0, explain: '255 % 16 = 15 (\'f\'), 15 % 16 = 15 (\'f\'), then u is 0: "ff".' },
    ],
    practical: { task: 'What does print_int(-16, 16) print with the program\'s code?', accept: ['fffffff0', '0xfffffff0'], hint: 'No sign is printed in base 16. Convert -16 to a 32-bit unsigned value.', explain: '(unsigned)-16 = 2³² - 16 = 0xFFFFFFF0, and the digit table is lower case: fffffff0.' },
    revisitedIn: ['m6-trace-printf'],
  }),
];
