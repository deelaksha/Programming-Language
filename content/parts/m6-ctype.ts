import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 6, status: 'ready' });

// m6-ctype split into two one-idea lessons: classifying a byte with the is* functions, then converting case
// with toupper/tolower. Every call passes an unsigned char value or EOF; no program executes undefined behaviour.
export const parts: Lesson[] = [
  L({
    id: 'm6-ctype.1', title: 'Classify a byte',
    summary: 'The is* functions of <ctype.h> test one byte: is it a letter, a digit, white space? The argument must be EOF or an unsigned char value.',
    prerequisites: ['m1-text', 'm3-strings', 'm3-functions'],
    intro: [
      '`<ctype.h>` is a set of yes/no questions about one character. Is it a letter (`isalpha`), a decimal digit (`isdigit`), white space (`isspace`), upper or lower case (`isupper`, `islower`), a letter or digit (`isalnum`), punctuation (`ispunct`), a hex digit (`isxdigit`)? Each question tests one **character class**. Parsers of config files, command lines and protocols ask them all the time.',
      'The answer is an `int`: **nonzero = true, 0 = false**. Nonzero does not mean 1. glibc returns the bit it tested, so with gcc and glibc `isdigit(\'4\')` is 2048. Write `if (isdigit(c))` or `!= 0`, never `== 1`. **White space (isspace)** is six characters: space, tab, newline, vertical tab, form feed and carriage return.',
      'The argument is an `int`, and its value **must be EOF or representable as unsigned char** (0 to 255). Anything else is undefined behaviour. On x86-64 Linux plain `char` is signed, so the byte 0xE9 stored in a char is -23. Cast a char from a string before you ask: `isalpha((unsigned char)s[i])`.',
      'Every program starts in the **"C" locale**. There only the ASCII letters are alphabetic, and bytes 0x80–0xFF belong to no class. The functions see one byte at a time, so they cannot classify a multi-byte UTF-8 character such as é (bytes C3 A9).',
    ],
    terms: [
      { term: 'Character class', meaning: 'A set such as letters, digits or white space. Each is*() function tests one class.' },
      { term: 'EOF', meaning: 'A negative int constant from <stdio.h> (-1 in glibc). Input functions return it at end of file or on error.' },
      { term: 'Representable as unsigned char', meaning: 'A value from 0 to UCHAR_MAX (255 with 8-bit bytes). With EOF, the only legal arguments of the ctype functions.' },
      { term: '"C" locale', meaning: 'The minimal locale every program starts in: ASCII classification, "." as decimal point.' },
      { term: 'White space (isspace)', meaning: "In the C locale: space, '\\t', '\\n', '\\v', '\\f' and '\\r'. isblank is only space and tab." },
    ],
    lab: { id: 'text', caption: 'Type text including non-English letters (é, ß) and look at the bytes. Every byte at 0x80 or above is part of a multi-byte UTF-8 character: in the "C" locale none of those bytes is alphabetic, and a byte-by-byte isalpha cannot classify the character they form.' },
    program: { code: `#include <stdio.h>
#include <ctype.h>
#include <string.h>

int main(void) {
    const char text[] = "Hi 42!\\t\\xE9";         // last byte 0xE9 is not ASCII
    int alpha = 0, digit = 0, space = 0, other = 0;
    for (size_t i = 0; i < strlen(text); i++) {
        unsigned char c = (unsigned char)text[i]; // the required cast
        if (isalpha(c)) alpha++;
        else if (isdigit(c)) digit++;
        else if (isspace(c)) space++;
        else other++;
        printf("byte %zu = 0x%02X  alpha=%d digit=%d space=%d\\n",
               i, c, isalpha(c) != 0, isdigit(c) != 0, isspace(c) != 0);
    }
    printf("alpha=%d digit=%d space=%d other=%d\\n", alpha, digit, space, other);
    return 0;
}
`, note: 'Step the loop and watch c: it holds each byte as an unsigned char value, so 0xE9 is 233, not -23. Each test is printed with != 0, which turns "nonzero" into 1. The space and the tab are white space; \'!\' and the last byte 0xE9 fall into other (0xE9 belongs to no class in the "C" locale).' },
    internals: [
      '**Lookup.** In glibc the classification functions are macros that index a table. isalpha(c) reads entry c of an array of unsigned short bit masks for the current locale, then ANDs it with the _ISalpha bit. One memory read and one AND give the answer. That is why the result is the tested bit (1024 for isalpha, 2048 for isdigit), not 1.',
      '**Argument range.** The functions are built to accept exactly what getchar() returns: a byte as an unsigned char value, or EOF. `int c = getchar(); if (isdigit(c))` needs no cast. A char from a string does.',
      '**Digits are special.** The C standard guarantees that \'0\'…\'9\' are contiguous and increasing in every character set, so `c - \'0\'` is portable. Letters are contiguous in ASCII but not in EBCDIC.',
      '**Details (optional).** glibc\'s table also has entries for -128…-1, so old programs that pass a signed char do not crash. That is a glibc courtesy, not C. Other C libraries read outside their table, and -1 is ambiguous anyway: byte 0xFF and EOF are both -1 once stored in a signed char.',
    ],
    experiments: [
      'Example 1: `isspace(\'\\t\')` is nonzero and `isblank(\'\\n\')` is 0. isspace covers space, tab, newline, vertical tab, form feed and carriage return; isblank covers only space and tab.',
      'Example 2: `isxdigit(\'f\') != 0` is 1 and `isxdigit(\'g\') != 0` is 0. Hex digits are 0–9, a–f and A–F.',
      'Example 3: a char `ch` holding the byte 0xE9 makes `isalpha(ch)` pass -23 on x86-64 Linux: undefined behaviour. `isalpha((unsigned char)ch)` passes 233 and returns 0 in the "C" locale.',
      'Change the string to "Tab\\there". Predict the counts, then run.',
    ],
    debug: {
      brief: 'count_fields should report 3 fields for "vlan\\t10 20", but it reports 2.',
      code: `#include <stdio.h>

// Count fields separated by white space.
int count_fields(const char *s) {
    int n = 0, in_field = 0;
    for (int i = 0; s[i] != '\\0'; i++) {
        if (s[i] == ' ') {
            in_field = 0;
        } else if (!in_field) {
            in_field = 1;
            n++;
        }
    }
    return n;
}

int main(void) {
    printf("fields: %d\\n", count_fields("vlan\\t10 20"));
    return 0;
}
`,
      hint: 'Which separator is between "vlan" and "10"?',
      rootCause: 'The hand-written test s[i] == \' \' recognises only the space character. The tab between "vlan" and "10" is treated as part of a field, so "vlan\\t10" counts as one field.',
      fix: 'Use the library\'s definition of white space: `if (isspace((unsigned char)s[i]))` with #include <ctype.h>. It covers space, tab, newline and the other white-space characters.',
    },
    quiz: [
      { q: 'With gcc and glibc, what does isdigit(\'7\') return?', options: ['Some nonzero int (2048 on glibc)', 'Exactly 1', 'The character \'7\'', 'The number 7'], answer: 0, explain: 'The standard only promises nonzero for true. glibc returns the class bit from its table. Test with if (isdigit(c)), never with == 1.' },
      { q: 'On x86-64 Linux, s points to UTF-8 text containing é. What is wrong with isalpha(s[i])?', options: ['The bytes of é are negative as char, so the call has undefined behaviour', 'Nothing: isalpha handles UTF-8', 'It does not compile', 'isalpha only accepts upper-case letters'], answer: 0, explain: 'é is C3 A9. As a signed char those bytes are -61 and -87, neither EOF nor representable as unsigned char. Cast: isalpha((unsigned char)s[i]). Even then each byte is tested alone, so é is not seen as a letter.' },
      { q: 'In the "C" locale, how many of these are white space for isspace: \' \', \'\\t\', \'\\n\', \'_\'?', options: ['3', '1', '2', '4'], answer: 0, explain: 'Space, tab and newline are white space; the underscore is punctuation.' },
      { q: 'Which ordering does the C standard guarantee for every character set?', options: ['\'0\'…\'9\' are contiguous', '\'a\'…\'z\' are contiguous', '\'A\'…\'Z\' are contiguous', 'All three'], answer: 0, explain: 'Only the decimal digits are required to be contiguous and increasing, so c - \'0\' is portable. Letters are contiguous in ASCII but not in EBCDIC.' },
    ],
    practical: { task: 'Run the program. How many bytes of the string does it count as white space?', accept: ['2', 'two'], hint: 'Look at the last line, or at the byte rows with space=1.', explain: 'The space (0x20) and the tab (0x09) are white space; the last byte 0xE9 is in no class in the "C" locale.' },
  }),

  L({
    id: 'm6-ctype.2', title: 'Change case',
    summary: 'toupper and tolower convert one letter. Every other value comes back unchanged, as an int.',
    prerequisites: ['m6-ctype.1'],
    intro: [
      '`toupper(c)` gives the upper-case letter for a lower-case letter; `tolower(c)` does the reverse. **Every other valid argument comes back unchanged**: `toupper(\'7\')` is \'7\', `toupper(\'-\')` is \'-\', and `toupper(EOF)` is EOF. Together, toupper / tolower are the two case converters of `<ctype.h>`.',
      'The argument rule is the same as for the is* functions: EOF or an unsigned char value. The result is an `int`, and **the argument is not changed**. To change a string, store the result back with a cast to char: `s[i] = (char)toupper((unsigned char)s[i]);`.',
      'Converting both sides to one case is how you compare text in a case-insensitive way. "VLAN", "vlan" and "Vlan" then match as the same keyword.',
    ],
    terms: [
      { term: 'toupper / tolower', meaning: 'Return the other-case letter for a letter that has one; return every other argument unchanged.' },
      { term: 'Case-insensitive', meaning: 'Treats upper and lower case as equal, usually by converting both sides to one case first.' },
    ],
    program: { code: `#include <stdio.h>
#include <ctype.h>

int main(void) {
    char word[] = "switch-01";
    for (size_t i = 0; word[i] != '\\0'; i++)
        word[i] = (char)toupper((unsigned char)word[i]);   // int back to char
    printf("toupper: %s\\n", word);
    printf("toupper('7') = '%c', tolower('Q') = '%c'\\n", toupper('7'), tolower('Q'));
    printf("tolower('q') = '%c'\\n", tolower('q'));

    int c = 'g';
    int up = toupper(c);                  // the result is an int
    printf("'%c' -> '%c' (%d -> %d)\\n", c, up, c, up);
    return 0;
}
`, note: 'Watch word in the Variables panel: each letter is replaced by its upper-case form, while \'-\', \'0\' and \'1\' come back unchanged. The result of toupper is stored back into the array; without that assignment nothing would change. The last line shows the int values: \'g\' is 103 and \'G\' is 71.' },
    internals: [
      '**Lookup.** glibc implements toupper with a second table: an array of int indexed by the argument (int, so that EOF maps to EOF). In the "C" locale it maps \'a\'…\'z\' to \'A\'…\'Z\' and every other entry to itself.',
      '**Why not c - 32.** In ASCII, upper and lower case letters differ only in bit 5 (0x20): \'g\' is 0x67 and \'G\' is 0x47. Code that writes c - 32 or c & ~0x20 relies on ASCII and breaks for non-letters. toupper checks that c is a lower-case letter first.',
      '**Details (optional).** POSIX strcasecmp (in <strings.h>) compares two strings case-insensitively. It is not part of standard C.',
    ],
    experiments: [
      'Example 1: `toupper(\'a\')` is \'A\' (65), and `toupper(\'A\')` is also \'A\'. An upper-case letter comes back unchanged.',
      'Example 2: `char s[] = "Vlan"; for (int i = 0; s[i]; i++) s[i] = (char)tolower((unsigned char)s[i]);` turns s into "vlan".',
      'Example 3: `\'-\' - 32` is 13, a control character, but `toupper(\'-\')` is \'-\'. Hand-written case conversion must check for a letter first; toupper already does.',
      'In the program, change toupper to tolower in the loop and the string to "Ethernet0". Predict the output, then run.',
    ],
    debug: {
      brief: 'The loop should turn "eth0" into "ETH0", but the program prints eth0.',
      code: `#include <stdio.h>
#include <ctype.h>

int main(void) {
    char name[] = "eth0";
    for (int i = 0; name[i] != '\\0'; i++)
        toupper((unsigned char)name[i]);
    printf("%s\\n", name);
    return 0;
}
`,
      hint: 'Where does the upper-case letter go after toupper returns it?',
      rootCause: 'toupper does not modify its argument: it returns the converted value, and here the return value is thrown away. The array is never written, so it still holds "eth0". gcc -Wall gives a clue on that line: "statement with no effect" [-Wunused-value].',
      fix: 'Store the result: `name[i] = (char)toupper((unsigned char)name[i]);`.',
    },
    quiz: [
      { q: 'What is toupper(\'3\')?', options: ['\'3\'', '0', 'EOF', 'Undefined'], answer: 0, explain: 'toupper changes only lower-case letters. Every other valid argument is returned unchanged.' },
      { q: 'What does this print?', code: `char s[] = "Ab-1";
for (int i = 0; s[i] != '\\0'; i++)
    s[i] = (char)tolower((unsigned char)s[i]);
printf("%s\\n", s);`, options: ['ab-1', 'AB-1', 'Ab-1', 'ab'], answer: 0, explain: 'A becomes a; b, - and 1 are returned unchanged.' },
      { q: 'What is the type of toupper\'s return value?', options: ['int', 'char', 'unsigned char', 'bool'], answer: 0, explain: 'toupper returns int so that it can return EOF unchanged. Cast to char when storing into a char array.' },
      { q: 'What does printf("%d\\n", toupper(\'g\') - \'G\'); print?', options: ['0', '32', '-32', '1'], answer: 0, explain: 'toupper(\'g\') is \'G\', so the difference is 0.' },
    ],
    practical: { task: 'In the program, change the string to "port-7a" and run. How many bytes of the string does the loop change?', accept: ['5', 'five'], hint: 'Letters change; \'-\' and \'7\' do not.', explain: 'p, o, r, t and a become upper case; - and 7 are returned unchanged. The line is toupper: PORT-7A.' },
  }),
];
