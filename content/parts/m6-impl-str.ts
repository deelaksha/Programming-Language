import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 6, status: 'ready' });

const c = String.raw; // C source below is written exactly as the learner sees it

// m6-impl-str split into 3 one-idea lessons (CURRICULUM_RESTRUCTURING.md, section 9).
export const parts: Lesson[] = [
  L({
    id: 'm6-impl-str.1', title: 'Implement strlen',
    summary: 'strlen walks a pointer forward until the 0 byte and returns how far it went.',
    prerequisites: ['m3-strings', 'm3-functions', 'm6-string'],
    intro: [
      'A C string is an array of char that ends with a byte of value 0, written `\'\\0\'`: the **terminator (NUL)**. "cat" takes four bytes: `c`, `a`, `t`, `\\0`. No length is stored anywhere. **Every string function finds the end the same way: read byte after byte until the 0.**',
      '**strlen** counts the characters before the terminator. With pointers it is one loop: start `p` at the first byte, move it with `p++` while `*p` is not 0, then return `p - s`. That **pointer difference p - s** is the number of elements between two pointers into the same array: exactly the number of characters.',
      'The walk reads every character once, so it costs O(n) for a string of length n. The result has type size_t, the unsigned type C uses for sizes and lengths; printf prints it with `%zu`. To avoid a clash with the library\'s strlen from `<string.h>`, our version is called `my_strlen`.',
    ],
    terms: [
      { term: 'Terminator (NUL)', meaning: 'The byte with value 0 that ends a C string. Not the character \'0\' (value 48) and not the null pointer NULL.' },
      { term: 'Pointer difference p - s', meaning: 'For two pointers into the same array, the number of elements between them. Its type is ptrdiff_t.' },
      { term: 'size_t', meaning: 'The unsigned type for sizes and lengths, returned by strlen and sizeof. 64 bits on x86-64 Linux; printed with %zu.' },
      { term: 'O(n)', meaning: 'A cost that grows in proportion to the length n. strlen reads every character once, so it is O(n).' },
    ],
    lab: { id: 'm6-strfn', props: { fn: 'strlen' }, caption: 'strlen is selected. Type a string and step it byte by byte: the walk stops only at the highlighted 0 byte. Try a string with a space in the middle; the space (32) is counted like any other character.' },
    program: { code: c`#include <stdio.h>
#include <stddef.h>

size_t my_strlen(char *s) {
    char *p = s;
    while (*p != '\0') {
        p++;                       // walk until the terminator
    }
    return (size_t)(p - s);       // distance = number of characters
}

int main(void) {
    char word[8] = "cat";
    printf("my_strlen(word) = %zu\n", my_strlen(word));
    printf("sizeof word     = %zu\n", sizeof word);
    printf("my_strlen(\"\")   = %zu\n", my_strlen(""));
    printf("my_strlen(\"a b\") = %zu\n", my_strlen("a b"));
    return 0;
}
`, note: 'Step into my_strlen and watch p move forward while s stays on the first byte; the return value is p - s. word is an 8-byte array but holds a 3-character string, so my_strlen gives 3 while sizeof gives 8. The empty string "" is just a terminator: the loop body never runs and the result is 0. (The real prototype is size_t strlen(const char *s); const is left off here because this simulator treats "const char *p" as a constant pointer.)' },
    internals: [
      '**Walk.** The loop reads each byte once and stops at the first 0 byte, so strlen costs O(n). Calling it in a loop condition over the same string, as in `for (i = 0; i < strlen(s); i++)`, can make the whole loop O(n²). Store the length in a variable once.',
      '**No bounds.** strlen does not know how big the array is. If the 0 byte is missing it keeps reading past the end of the array. That is **undefined behaviour**: it may crash, return a wrong number, or appear to work.',
      '**Library.** Details (optional): glibc does not read one byte at a time. On x86-64 it chooses, when the program is loaded, a version that compares 16 or 32 bytes against zero with one vector instruction (this choice mechanism is called IFUNC). The result is the same as this loop.',
    ],
    experiments: [
      'Example 1: `my_strlen("eth0")` returns 4. p moves past \'e\', \'t\', \'h\', \'0\'. The character \'0\' is 48, not the terminator, so it counts. p stops on the 0 byte, 4 elements after s.',
      'Example 2: `char s[10] = "hi\\0there";` then `my_strlen(s)` returns 2, but `sizeof s` is 10. The walk stops at the first 0 byte; sizeof measures the whole array, whatever it holds.',
      'Example 3: `my_strlen("")` returns 0. The literal "" is one byte, the terminator, so `*p != \'\\0\'` is false at once and p - s is 0.',
    ],
    debug: { brief: 'The program should print `length: 3`. It may even do so, but the code is wrong. Look at the size of word.', code: c`#include <stdio.h>
#include <stddef.h>

size_t my_strlen(char *s) {
    char *p = s;
    while (*p != '\0') {
        p++;
    }
    return (size_t)(p - s);
}

int main(void) {
    char word[3] = "cat";
    printf("length: %zu\n", my_strlen(word));
    return 0;
}
`, hint: 'How many bytes does "cat" need, including its terminator?', rootCause: 'In C, `char word[3] = "cat";` is allowed: it fills the three bytes with c, a, t and leaves no room for the terminator. word is not a string. my_strlen walks past index 2 looking for a 0 byte and reads memory outside the array, which is undefined behaviour. gcc gives no warning for this in C.', fix: 'char word[4] = "cat"; or simply char word[] = "cat"; which makes the array exactly 4 bytes.' },
    quiz: [
      { q: 'What does this print?', code: `char s[10] = "hi\\0there";
printf("%zu %zu\\n", strlen(s), sizeof s);`, options: ['2 10', '8 10', '2 3', '9 10'], answer: 0, explain: 'strlen stops at the first 0 byte, after "hi": 2. sizeof gives the size of the whole array, 10 bytes.' },
      { q: 'In my_strlen, p points at the terminator of "lo" and s at its first byte. What is p - s?', options: ['2', '3', '1', 'The address of the terminator'], answer: 0, explain: 'The terminator is element 2 of the array, the first byte is element 0: 2 elements apart, which is the length.' },
      { q: 'How many bytes does the string "switch" occupy in memory?', options: ['7', '6', '8', 'It depends on the array it is stored in'], answer: 0, explain: 'Six characters plus the terminator: 7 bytes. strlen("switch") is 6.' },
      { q: 'An array holds the characters a, b, c and no 0 byte. What does my_strlen return for it?', options: ['Undefined: it reads past the end of the array', '3', '0', '4'], answer: 0, explain: 'Without a terminator the loop keeps reading beyond the array. That is undefined behaviour; no particular number is guaranteed.' },
    ],
    practical: { task: 'What does my_strlen("a b c") return?', accept: ['5'], hint: 'Spaces are ordinary characters.', explain: 'a, space, b, space, c: five bytes before the terminator. Only the 0 byte stops the walk.' },
  }),

  L({
    id: 'm6-impl-str.2', title: 'Copy a string',
    summary: 'strcpy copies bytes from the source until it has copied the terminator too.',
    prerequisites: ['m6-impl-str.1'],
    intro: [
      '**strcpy(dst, src)** copies the string src, terminator included, into the array dst, and returns dst. The **source (src)** is only read. The **destination (dst)** must already exist and be big enough. Our `my_strcpy` copies one byte, tests it, and stops right after copying the 0 byte.',
      'The loop `while ((*d = *src) != \'\\0\')` does both jobs in its condition. The assignment `*d = *src` copies the byte first, then the copied byte is compared with 0. **Copy, then test: so the terminator is always copied.** The loop body, which moves both pointers, does not run for it.',
      'dst needs room for strlen(src) + 1 bytes. strcpy has no size parameter, so it cannot check. If dst is too small it writes past the end of the array: a **buffer overflow**, which is **undefined behaviour**.',
    ],
    terms: [
      { term: 'Destination (dst)', meaning: 'The array the bytes are copied into. It must already exist and be big enough.' },
      { term: 'Source (src)', meaning: 'The string the bytes are copied from. It is only read.' },
      { term: 'Buffer overflow', meaning: 'Writing past the end of an array. Undefined behaviour, and a classic security hole.' },
    ],
    lab: { id: 'm6-strfn', props: { fn: 'strcpy' }, caption: 'strcpy is selected. Step the copy and watch the terminator arrive last. Then type the source "interface", set the destination size to 4, and step until the writes go past index 3: the lab marks the overflow in red.' },
    program: { code: c`#include <stdio.h>

char *my_strcpy(char *dst, char *src) {
    char *d = dst;
    while ((*d = *src) != '\0') {  // copy one byte, then test it
        d++;
        src++;
    }
    return dst;
}

int main(void) {
    char name[8] = "XXXXXXX";      // old contents
    my_strcpy(name, "eth0");
    printf("name = \"%s\"\n", name);
    printf("name[4] = %d (the copied terminator)\n", name[4]);
    printf("name[5] = '%c' (untouched)\n", name[5]);
    return 0;
}
`, note: 'name starts full of X so you can see which bytes change. Step my_strcpy: each test of the loop copies one byte into name, and the fifth copy is the 0 byte, which ends the loop. Bytes after it (name[5], name[6]) still hold X, but printf stops at the terminator, so they are not printed.' },
    internals: [
      '**Copy.** In `(*d = *src) != \'\\0\'` the value of an assignment is the value stored, so the condition tests the byte just copied. The copy happens before the test, so the terminator is always copied.',
      '**Stop.** strcpy writes exactly strlen(src) + 1 bytes and leaves the rest of dst alone. The C standard also says the behaviour is undefined if src and dst overlap.',
      '**Bound.** Details (optional): bounded alternatives exist because strcpy cannot check sizes. `snprintf(dst, sizeof dst, "%s", src)` always terminates and never writes more than the given size. strncpy is a trap: when src is as long as n or longer, it writes no terminator at all.',
    ],
    experiments: [
      'Example 1: `char d[8]; my_strcpy(d, "lo");` writes three bytes: \'l\', \'o\' and 0. d[3] to d[7] are not touched.',
      'Example 2: `my_strcpy(d, "")` copies one byte, the terminator. The first test copies 0 and the loop ends; d is now the empty string.',
      'Example 3: `char d[3]; my_strcpy(d, "cat");` needs 4 bytes but d has 3. The fourth byte, the terminator, lands past the end of d: undefined behaviour. my_strcpy cannot notice, because it never learns the size of d.',
    ],
    debug: { brief: 'This my_strcpy copies "eth0" and prints it correctly, but when the buffer is reused for "lo" it prints `loh0XXXX`. Step the loop and look at what happens when *src becomes \'\\0\'.', code: c`#include <stdio.h>

// Copy src into dst. Looks right... the output says otherwise.
char *my_strcpy(char *dst, char *src) {
    char *d = dst;
    while (*src != '\0') {
        *d++ = *src++;
    }
    return dst;
}

int main(void) {
    char name[9] = "XXXXXXXX";   // a reused buffer that held older data
    my_strcpy(name, "eth0");
    printf("name = \"%s\"\n", name);
    my_strcpy(name, "lo");
    printf("name = \"%s\"\n", name);
    return 0;
}
`, hint: 'Does the loop ever write a 0 byte into dst?', rootCause: 'The loop tests `*src != \'\\0\'` before copying, so it stops without copying the terminator. dst ends only where an older 0 byte happens to be: after the first call name holds "eth0XXXX", and the next copy leaves "loh0XXXX". If the buffer had no 0 at all, printf would read past its end, which is undefined behaviour.', fix: 'Copy first, then test: `while ((*d = *src) != \'\\0\') { d++; src++; }`. Or add `*d = \'\\0\';` after the loop.' },
    quiz: [
      { q: 'How many bytes does strcpy(dst, "switch") write into dst?', options: ['7', '6', '8', 'As many as dst can hold'], answer: 0, explain: 'Six characters plus the terminator: 7 bytes. strcpy does not know how big dst is.' },
      { q: 'What does this print?', code: `char d[8] = "XXXXXXX";
my_strcpy(d, "ab");
printf("%s %c\\n", d, d[4]);`, options: ['ab X', 'abXXXXX X', 'ab 0', 'abX X'], answer: 0, explain: 'my_strcpy writes a, b and the terminator into d[0..2]. printf stops at d[2], and d[4] still holds \'X\'.' },
      { q: 'Why is the terminator copied by `while ((*d = *src) != \'\\0\')`?', options: ['The byte is stored before it is compared with 0', 'The loop body copies it after the loop ends', 'strcpy adds it automatically at the end', 'It is not copied'], answer: 0, explain: 'The assignment happens first and the condition tests the stored byte, so the 0 byte is written, then the loop stops.' },
      { q: 'char d[4]; my_strcpy(d, "port"); What happens?', options: ['Undefined behaviour: the terminator is written past the end of d', 'd holds "por" and a terminator', 'The copy stops at 4 bytes and d is "port" without a terminator, safely', 'It does not compile'], answer: 0, explain: '"port" needs 5 bytes. my_strcpy writes the fifth byte, the 0, past the end of d. That is undefined behaviour; nothing truncates it.' },
    ],
    practical: { task: 'What is the smallest array size that can safely receive my_strcpy(d, "uplink")? Type the number.', accept: ['7'], hint: 'Count the characters, then add one.', explain: '"uplink" has 6 characters, plus 1 for the terminator: char d[7].' },
  }),

  L({
    id: 'm6-impl-str.3', title: 'Compare strings',
    summary: 'strcmp walks two strings together and returns the difference of the first bytes that differ.',
    prerequisites: ['m6-impl-str.2'],
    intro: [
      '**strcmp(a, b)** compares two strings in **lexicographic order**, the order of a dictionary. **Negative: a comes first. 0: equal. Positive: a comes after b.** Our `my_strcmp` moves two pointers forward together while the bytes are equal and a has not ended.',
      'When the loop stops, the result is the difference of the two bytes there. "cat" and "car" first differ at index 2: \'t\' (116) minus \'r\' (114) is 2, positive, so "cat" comes after "car". If one string is a prefix of the other, its terminator (0) meets a real character, so the shorter string comes first.',
      'The comparison must be an **unsigned char comparison**. Plain char is signed on x86-64 Linux, so a byte like 0xE9 would read as -23 and sort before \'a\'. The C standard says strcmp compares bytes as unsigned values, where 0xE9 is 233.',
    ],
    terms: [
      { term: 'Lexicographic order', meaning: 'Dictionary order: compare the first characters; if equal, the next ones. A prefix of a longer string comes first.' },
      { term: 'unsigned char comparison', meaning: 'Comparing bytes as values 0 to 255, as strcmp must, so bytes 128 to 255 count as large.' },
    ],
    lab: { id: 'm6-strfn', props: { fn: 'strcmp' }, caption: 'strcmp is selected. Step it and watch both strings advance together until the first differing byte. Compare "abc" with a longer string that starts with "abc": the shorter one loses because its 0 byte is smaller than any character.' },
    program: { code: c`#include <stdio.h>

int my_strcmp(char *a, char *b) {
    while (*a != '\0' && *a == *b) {
        a++;                       // equal so far: move both
        b++;
    }
    // first differing bytes, compared as unsigned char
    return (unsigned char)*a - (unsigned char)*b;
}

int main(void) {
    printf("cmp(cat, car)  = %d\n", my_strcmp("cat", "car"));
    printf("cmp(car, cart) = %d\n", my_strcmp("car", "cart"));
    printf("cmp(cat, cat)  = %d\n", my_strcmp("cat", "cat"));
    printf("cmp(Cat, cat)  = %d\n", my_strcmp("Cat", "cat"));
    return 0;
}
`, note: 'Step each call and watch a and b advance together. cat/car stops at index 2: 116 - 114 = 2. car/cart stops at index 3, where "car" has its terminator: 0 - 116 = -116. Equal strings run to the terminator of both and give 0. \'C\' is 67 and \'c\' is 99, so capitals sort before lower case: -32.' },
    internals: [
      '**Walk.** The loop only checks that a has not ended: if *a == *b and *a is not 0, then b has not ended either. When the loop stops, either the bytes differ or both are 0.',
      '**Subtract.** The two unsigned char values are converted to int before the subtraction, so the result lies between -255 and 255 and cannot overflow.',
      '**Read the sign.** Only the **sign** of strcmp\'s result is guaranteed. Our my_strcmp returns the byte difference, but the library strcmp may return, for example, -1 and 1 instead. Never write `if (strcmp(a, b) == -1)`; write `< 0`, `== 0` or `> 0`.',
    ],
    experiments: [
      'Example 1: `my_strcmp("apple", "apricot")` returns -2. The first difference is at index 2: \'p\' (112) against \'r\' (114), and 112 - 114 = -2, so "apple" comes first.',
      'Example 2: `my_strcmp("eth1", "eth10")` returns -48. The first four bytes match. At index 4 the first string has its terminator (0) and the second has \'0\' (48). The prefix comes first.',
      'Example 3: `my_strcmp("Zebra", "apple")` is negative: \'Z\' is 90 and \'a\' is 97. strcmp compares byte values, not letters, so every capital sorts before every lower-case letter.',
    ],
    debug: { brief: 'The program should print `cat comes after car`, but it prints the other message.', code: c`#include <stdio.h>

int my_strcmp(char *a, char *b) {
    while (*a != '\0' && *a == *b) {
        a++;
        b++;
    }
    return (unsigned char)*a - (unsigned char)*b;
}

int main(void) {
    if (my_strcmp("cat", "car") == 1) {
        printf("cat comes after car\n");
    } else {
        printf("cat does not come after car?\n");
    }
    return 0;
}
`, hint: 'What number does my_strcmp("cat", "car") actually return?', rootCause: 'my_strcmp returns the byte difference, \'t\' - \'r\' = 2, not 1, so `== 1` is false. The library strcmp promises only the sign of its result too, so testing for an exact value is wrong with either one.', fix: 'Test the sign: if (my_strcmp("cat", "car") > 0)' },
    quiz: [
      { q: 'Which strcmp result is guaranteed by the C standard for strcmp("b", "a")?', options: ['Some positive value', 'Exactly 1', 'Exactly 98 - 97', 'Some non-zero value of either sign'], answer: 0, explain: 'Only the sign is specified. "b" sorts after "a", so the result is greater than 0; its exact value depends on the library.' },
      { q: 'What does this print?', code: `printf("%d\\n", my_strcmp("car", "cart"));`, options: ['-116', '116', '0', '-1'], answer: 0, explain: 'At index 3 "car" has its terminator (0) and "cart" has \'t\' (116): 0 - 116 = -116.' },
      { q: 'Plain char is signed on x86-64 Linux. Why does my_strcmp cast to unsigned char before subtracting?', options: ['So bytes 128 to 255 compare as large values, as the standard requires', 'To avoid overflow in the subtraction', 'Because strings cannot contain negative bytes', 'Only for speed'], answer: 0, explain: 'Without the cast a byte like 0xE9 would be -23 and sort before \'a\'. The standard says strcmp compares bytes as unsigned char values.' },
    ],
    practical: { task: 'Using my_strcmp from the program, what does my_strcmp("eth1", "eth2") return?', accept: ['-1'], hint: 'The first difference is at index 3.', explain: '\'1\' is 49 and \'2\' is 50: 49 - 50 = -1, so "eth1" comes first.' },
    revisitedIn: ['m6-impl-mem', 'm6-impl-atoi'],
  }),
];
