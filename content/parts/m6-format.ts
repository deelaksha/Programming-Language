import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 6, status: 'ready' });

// m6-format split into 2 one-idea lessons: what a printf specification promises, and what a scanf one
// promises. The scanf program uses sscanf on string literals, so it needs no stdin and runs the same every time.
export const parts: Lesson[] = [
  L({
    id: 'm6-format.1', title: 'printf contract',
    summary: 'A printf conversion specification is %[flags][width][.precision][length]conversion. The argument must have exactly the type it names.',
    prerequisites: ['m6-stdio'],
    intro: [
      'A **conversion specification** is everything from a `%` to its conversion letter. Its parts always come in this order: `%[flags][width][.precision][length]conversion`. Only the `%` and the conversion are required. `%-08.3lf` reads as: flags `-` and `0`, width 8, precision 3, length modifier `l`, conversion `f`.',
      'The conversion letter says what to print: `d`/`i` a signed int; `u` `o` `x` `X` an unsigned int in decimal, octal and hex; `c` a character; `s` a string; `f` `e` `g` a double; `%%` a percent sign. Each **flag** tweaks the look: `-` left-justifies, `+` always prints a sign, a space puts a space where a `+` would go, `#` adds `0x` or a leading `0`, `0` pads with zeros.',
      'The **field width** is a minimum: shorter output is padded, longer output is never cut. The **precision** means minimum digits for integers (`%.3d` prints `007`), digits after the point for `%f` and `%e`, significant digits for `%g`, and maximum bytes for `%s`. Either can be `*`, taken from an int argument. Floating values round once, to nearest with **ties to even**.',
      'The **length modifier** names the argument\'s size: `hh` char, `h` short, `l` long, `ll` long long, `z` size_t, `L` long double. This is the contract. **printf does not know its arguments\' types, only what the format claims.** `%d` with a long, or `%f` with an int, makes printf read the wrong bytes: undefined behaviour, not a formatting choice.',
    ],
    terms: [
      { term: 'Conversion specification', meaning: 'A % directive: %[flags][width][.precision][length]conversion.' },
      { term: 'Flag', meaning: 'One of - + space # 0 right after the %: justification, sign, alternate form, zero padding.' },
      { term: 'Field width', meaning: 'The minimum number of characters a conversion produces. Shorter output is padded; longer output is not cut.' },
      { term: 'Precision', meaning: 'After a dot: minimum digits (integers), digits after the point (%f %e), significant digits (%g), maximum bytes (%s).' },
      { term: 'Length modifier', meaning: 'hh h l ll j z t L: the size of the argument the conversion reads.' },
      { term: 'Ties to even', meaning: 'The rounding rule: a value exactly halfway between two candidates rounds to the one whose last digit is even.' },
    ],
    lab: { id: 'm6-format', props: {}, caption: 'Step through printf: type a format and arguments, and follow each piece. Literal text is copied; each specification fetches its argument, applies the length modifier, makes the digits, then pads them to the width. "Build a specification" switches the parts on and off so you can watch each one change the output.' },
    program: { code: `#include <stdio.h>

int main(void) {
    // flags, width and precision on integers
    int vlan = 42, delta = -7;
    printf("[%5d] [%-5d] [%05d] [%+d] [% d]\\n", vlan, vlan, delta, vlan, vlan);
    printf("hex %x %X %#x, octal %o %#o, at least 4 digits %.4d\\n", 255, 255, 255, 8, 8, vlan);

    // the length modifier names the argument's type
    long big = 9000000000L;
    printf("%ld %zu\\n", big, sizeof big);

    // floating point: rounds the exact stored value once
    printf("[%8.2f] [%.3e] [%g] [%g]\\n", 2.675, 12345.678, 0.0001, 1e6);

    // strings, with a * width and a .* precision taken from arguments
    const char *ifname = "Ethernet12";
    printf("[%-*s] [%.*s]\\n", 12, ifname, 3, ifname);
    return 0;
}
`, note: 'Each line shows one family. On the first line the same 42 is padded right, padded left, signed and spaced; -7 with %05d keeps the sign in front of the zeros. %#x adds 0x and %#o a leading 0. %ld matches the long and %zu the size_t from sizeof. On the fourth line 2.675 prints as 2.67: the double nearest 2.675 is `2.67499999999999982236431605997495353221893310546875`, just below the halfway point, and printf rounds that exact stored value. The last line takes its width (12) and precision (3) from int arguments.' },
    internals: [
      '**Parse.** glibc\'s `vfprintf` makes one pass over the format. It copies the literal text before each `%` in one block, then reads the specification with a table-driven state machine.',
      '**Fetch.** It takes the next argument with `va_arg`, using the type the specification names. Nothing checks that type. On x86-64 an int arrives in an integer register and a double in an xmm register, so `printf("%d", 2.5)` reads an integer register the caller never set.',
      '**Format.** Integers become digits from the right, by repeated division by the base. The precision then adds leading zeros, `#` adds its prefix, the sign is chosen, and the width decides how many padding characters go where. Floating values are converted exactly: glibc uses multi-precision integer arithmetic to get every decimal digit of the stored binary value, then rounds once at the requested precision, to nearest with ties to even. So `%.0f` prints 0 for 0.5 and 2 for both 1.5 and 2.5.',
      '**Details (optional).** The default argument promotions explain two rules. A float argument is passed as a double, so `%f` serves both float and double. A char or short is passed as an int, and `%hhd` or `%hd` converts it back. gcc\'s `-Wformat` (part of -Wall) checks a literal format against the argument types at compile time. `%n` stores the number of characters printed so far through an int pointer; it is why a user-supplied format is a security hole.',
    ],
    experiments: [
      'Example 1: `printf("[%6.2f]", 3.14159)` prints `[  3.14]`: rounded to 2 decimals (4 characters), padded on the left to width 6. With `%-6.2f` the two spaces move to the right: `[3.14  ]`.',
      'Example 2: `printf("[%5.3d]", 7)` prints `[  007]`. The precision asks for at least 3 digits; the width then pads to 5 with spaces.',
      'Example 3: `printf("%.0f %.0f %.0f", 0.5, 1.5, 2.5)` prints `0 2 2`. All three are exactly halfway and exactly representable, so ties go to the even neighbour.',
      'In the lab, build a specification with conversion f and precision 2, and try 2.675, 2.625 and 2.635. For each, decide from the exact stored value whether it is below, above or exactly half, then check the output.',
    ],
    debug: {
      brief: 'The interface has received 5000000000 bytes, but the program prints `rx 705032704 bytes` (on x86-64 Linux with gcc). Why?',
      code: `#include <stdio.h>

int main(void) {
    long rx_bytes = 5000000000L;
    printf("rx %d bytes\\n", rx_bytes);   // BUG?
    return 0;
}
`,
      hint: 'What type does %d promise, and what type is rx_bytes?',
      rootCause: '%d promises an int (4 bytes), but rx_bytes is a long (8 bytes). The mismatch is undefined behaviour. In practice on x86-64 the long travels in a 64-bit register and %d reads only its low 32 bits: 5000000000 − 4294967296 = 705032704. gcc -Wall warns: "format \'%d\' expects argument of type \'int\', but argument 2 has type \'long int\'".',
      fix: 'Use the length modifier that matches the type: printf("rx %ld bytes\\n", rx_bytes);',
    },
    quiz: [
      { q: 'What does this print?', code: 'printf("[%-6.2f]", 3.14159);', options: ['[3.14  ]', '[  3.14]', '[3.1415]', '[3.14]'], answer: 0, explain: 'Precision .2 rounds to 3.14 (4 characters); width 6 pads to 6; the - flag puts the 2 spaces on the right.' },
      { q: 'What does this print?', code: 'printf("%.0f %.0f %.0f", 0.5, 1.5, 2.5);', options: ['0 2 2', '1 2 3', '0 1 2', '1 2 2'], answer: 0, explain: 'All three are exactly halfway, and exactly representable. Ties go to the even neighbour: 0.5 → 0, 1.5 → 2, 2.5 → 2.' },
      { q: 'What does this print?', code: 'printf("[%5.3d]", 7);', options: ['[  007]', '[    7]', '[00007]', '[007  ]'], answer: 0, explain: 'The precision .3 asks for at least 3 digits (007); the width 5 pads that with 2 spaces on the left.' },
      { q: 'Why does printf("%.2f", 2.675) print 2.67?', options: ['The double nearest 2.675 is slightly below it, so it rounds down', 'printf truncates instead of rounding', 'Ties round to even, and 2.675 is a tie', 'printf converts to float first'], answer: 0, explain: '2.675 has no exact binary representation. The stored value is slightly below it, so it is not a tie, and printf rounds the exact stored value correctly: down.' },
      { q: 'Which specification is correct for a size_t such as sizeof x?', options: ['%zu', '%d', '%ld', '%u'], answer: 0, explain: 'z names size_t and u prints it unsigned. The others name int, long or unsigned int: a mismatch is undefined behaviour.' },
    ],
    practical: { task: 'What exactly does printf("[%08.3f]", -3.14159) print? Type it with the brackets.', accept: ['[-003.142]'], hint: 'Round to 3 decimals first, then pad to 8 characters with zeros placed after the sign.', explain: 'Rounded to 3 decimals the value is -3.142 (6 characters). Width 8 with the 0 flag adds 2 zeros between the sign and the digits: -003.142.' },
  }),

  L({
    id: 'm6-format.2', title: 'scanf contract',
    summary: 'scanf stores through pointers, skips leading whitespace (except for %c and %[), treats the width as a maximum, and returns the number of items assigned.',
    prerequisites: ['m6-format.1'],
    intro: [
      'scanf is printf in reverse, with its own rules. `scanf` reads stdin, `fscanf(f, ...)` a stream, and sscanf a string: `sscanf(text, ...)`. All three follow one contract. **Every argument is a pointer**: scanf stores into your variables, so it needs their addresses (`&vlan`). An array name such as `name` already is a pointer to its first element.',
      'The length modifier matters even more than in printf: `%d` stores an int, `%ld` a long, `%f` a **float** and `%lf` a **double**. Every conversion except `%c`, `%[` and `%n` first skips whitespace, and a whitespace character in the format skips any amount of it, so `" %c"` reads the next non-blank character. A width is a **maximum**: `%11s` stores at most 11 characters plus the `\'\\0\'`, which protects a 12-byte array. `%s` with no width can overflow any array.',
      'Two more forms: a **scanset** such as `%[a-z]` reads the longest run of characters from a set, and **assignment suppression**, `%*d`, reads a value and throws it away.',
      'The **return value** is the number of items **assigned**. scanf stops early for one of two reasons, matching failure / input failure. On a matching failure the input does not fit the format, and the variables after that point keep their old values. On an input failure the input ran out; if that happens before the first conversion, scanf returns **EOF**. Checking the return value is how you know which variables were written.',
    ],
    terms: [
      { term: 'sscanf', meaning: 'scanf that reads from a string instead of stdin.' },
      { term: 'Matching failure / input failure', meaning: 'scanf stops because the input does not fit the format / because the input ended. Only the second can return EOF.' },
      { term: 'Scanset', meaning: 'scanf\'s %[...] conversion: read the longest run of characters in (or, with ^, not in) a set.' },
      { term: 'Assignment suppression', meaning: '%*d: read and check a value, but store it nowhere and do not count it.' },
    ],
    lab: { id: 'm6-format', props: {}, caption: 'Open "Step through scanf": watch the input cursor, the whitespace each directive skips, what each conversion stores, and where a failure stops it. Try the preset that compares %c with " %c".' },
    program: { code: `#include <stdio.h>

int main(void) {
    char name[12] = "none";
    int vlan = 0;
    double util = 0;
    int got = sscanf("Eth1/3 100 0.25", "%11s %d %lf", name, &vlan, &util);  // pointers
    printf("assigned %d items: %s vlan=%d util=%.2f\\n", got, name, vlan, util);

    char c = '?';
    got = sscanf("  x", " %c", &c);     // the space in the format skips the blanks
    printf("then %d item: '%c'\\n", got, c);

    int x = -1;
    got = sscanf("abc", "%d", &x);      // matching failure: "abc" cannot start an int
    printf("then %d items, x is still %d\\n", got, x);
    got = sscanf("", "%d", &x);         // input failure: nothing to read at all
    printf("empty input: %d\\n", got);
    return 0;
}
`, note: 'sscanf follows exactly the scanf contract, but reads from a string, so the program needs no input. The first call converts three items: %11s stops at the space, %d and %lf skip the blanks before their numbers. " %c" skips the two spaces and stores \'x\'. "abc" cannot start an int: a matching failure, 0 items, and x keeps -1. An empty string ends before the first conversion, so the result is EOF, -1 in glibc.' },
    internals: [
      '**Read.** glibc\'s scanf engine reads one character at a time and can push back exactly **one**. When a number turns out to be invalid partway through, the characters already read are gone: with input "1e+x", `%lf` consumes "1e+", sees "x", and pushes back only the "x". Numbers are converted by the same code as strtol and strtod.',
      '**Store.** scanf stores with the size the length modifier names, through a pointer that is not promoted. That is why `%f` and `%lf` differ in scanf but not in printf. printf receives a double value either way; scanf receives a float * or a double * and must write 4 or 8 bytes. An out-of-range number, such as "99999999999" for `%d`, is undefined behaviour.',
      '**Stop.** After a matching failure the offending characters stay unread. With scanf on stdin, a loop that retries `scanf("%d", &x)` on input "abc" fails forever on the same "abc". Reading a whole line with fgets and parsing it with sscanf avoids that.',
    ],
    experiments: [
      'Example 1: `sscanf("42 abc", "%d %d", &a, &b)` returns 1. The first %d assigns 42; the second fails on "abc", so b keeps its old value.',
      'Example 2: `sscanf("5 x", "%d%c", &n, &c)` stores the space in c, not \'x\', because %c does not skip whitespace. With `"%d %c"` it stores \'x\'.',
      'Example 3: `char n3[4]; sscanf("Eth1/3", "%3s", n3)` stores "Eth" and returns 1. The width stops after 3 characters and leaves room for the \'\\0\'.',
      'In the playground, use scanf("%d %d", &a, &b) instead of sscanf, type "12 abc" in the stdin box, and print scanf\'s return value.',
    ],
    debug: {
      brief: 'This program should read a body temperature. sscanf reports 1 item read, yet it prints 0.0. Why?',
      code: `#include <stdio.h>

int main(void) {
    double celsius = 0;
    int n = sscanf("36.6", "%f", &celsius);   // BUG?
    printf("read %d item: %.1f degrees\\n", n, celsius);
    return 0;
}
`,
      hint: 'What does %f store in scanf, and what is celsius?',
      rootCause: 'In scanf, %f stores a float (4 bytes), and %lf stores a double. sscanf wrote the float 36.6 into the low 4 bytes of the 8-byte double; the high 4 bytes stayed 0, so the double holds a tiny number that %.1f prints as 0.0. This is undefined behaviour, and gcc -Wall warns about it. The return value 1 is correct: one item was converted and stored.',
      fix: 'Use %lf for a double in scanf: sscanf("36.6", "%lf", &celsius). In printf, %f and %lf both mean double; in scanf they differ, because scanf receives pointers, and pointers are not promoted.',
    },
    quiz: [
      { q: 'Input is "42 abc". What does `int r = sscanf(input, "%d %d", &a, &b);` store in r?', options: ['1', '2', '0', 'EOF'], answer: 0, explain: 'The first %d assigns 42; the second fails to match "abc", so sscanf stops. One item was assigned and b keeps its old value.' },
      { q: 'The input is "5 x". What does `char c; int n; sscanf(input, "%d%c", &n, &c);` store in c?', options: ["' ' (the space)", "'x'", "'5'", 'Nothing: it returns 1'], answer: 0, explain: '%c is the one conversion (with %[ and %n) that does not skip whitespace, so it reads the space after the 5. Write " %c" to skip it.' },
      { q: 'Which call can overflow the 16-byte array name?', options: ['scanf("%s", name)', 'scanf("%15s", name)', 'snprintf(name, sizeof name, "%s", s)', 'fgets(name, sizeof name, stdin)'], answer: 0, explain: '%s without a width reads any number of non-space characters. %15s stops after 15, leaving room for the \\0; snprintf and fgets are given the size.' },
      { q: 'Which specification reads into a double variable?', options: ['%lf', '%f', '%d', '%Lf'], answer: 0, explain: 'In scanf, %f is for float *, %lf for double * and %Lf for long double *.' },
    ],
    practical: { task: 'In the program, change the first input string to "Eth1/3 100 high" and run. What number does the first line report as assigned?', accept: ['2'], hint: '%lf cannot start on "high".', explain: 'name and vlan are assigned, then %lf hits a matching failure, so sscanf returns 2 and util keeps 0.' },
  }),
];
