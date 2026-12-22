import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 6, status: 'ready' });

// m6-string split into two one-idea lessons: the contracts of the str* functions, then the mem* functions
// that work on byte ranges. No program here executes undefined behaviour.
export const parts: Lesson[] = [
  L({
    id: 'm6-string.1', title: 'String contracts',
    summary: 'Every str* function finds the end of a string by its \'\\0\' terminator, and trusts you to give it enough room.',
    prerequisites: ['m3-strings', 'm3-arrays'],
    intro: [
      'A C string is a char array whose characters are followed by the **null terminator** `\'\\0\'` (value 0). Every `str*` function in `<string.h>` finds the end by looking for that byte, and none of them knows how big your array is. That is the **contract**: **you promise a terminated source and a big enough destination.** Break the promise and the function reads or writes past the array: undefined behaviour.',
      '`strlen(s)` counts the characters before the terminator. Mind **strlen vs sizeof**: sizeof gives the size of the whole array. `strcpy(dst, src)` copies src including its terminator. `strcat(dst, src)` appends src at dst\'s terminator. `strchr(s, c)` and `strstr(s, sub)` return a pointer to the first match, or NULL.',
      '`strcmp(a, b)` is a **lexicographic comparison**, dictionary order: the first differing character decides. It returns a negative value, zero or a positive value, and **only the sign** is promised.',
      'The "n" versions take a limit, but they are not simply safe versions. `strncmp(a, b, n)` compares at most n characters. `strncpy(dst, src, n)` writes exactly n bytes. If src is short it adds **padding (strncpy)**: `\'\\0\'` bytes up to n. If src has n or more characters, **it writes no terminator at all**.',
    ],
    terms: [
      { term: 'Null terminator', meaning: 'The byte \'\\0\' (value 0) that marks the end of a C string.' },
      { term: 'Contract', meaning: 'What a function requires from its caller, and what it promises in return.' },
      { term: 'strlen vs sizeof', meaning: 'strlen counts characters up to the terminator at run time; sizeof gives an array\'s size in bytes at compile time.' },
      { term: 'Lexicographic comparison', meaning: 'Dictionary order: the first differing character decides. strcmp compares bytes as unsigned char values.' },
      { term: 'Padding (strncpy)', meaning: 'When src is shorter than n, strncpy fills the rest of the n bytes with \'\\0\'.' },
    ],
    lab: { id: 'm6-strfn', props: { fn: 'strncpy' }, caption: 'Pick strlen, strcpy, strncpy or strcmp and step it byte by byte; the terminator cell is highlighted. Try strncpy with a source as long as n: no terminator is written. Make the strcpy destination smaller than the source: the writes past its end are marked as undefined behaviour.' },
    program: { code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char name[16] = "eth";
    printf("strlen=%zu sizeof=%zu\\n", strlen(name), sizeof name);
    strcat(name, "0");                       // needs room for '0' and '\\0'
    printf("after strcat: %s (len %zu)\\n", name, strlen(name));

    char four[4];
    strncpy(four, "Ethernet", sizeof four);  // 'E','t','h','e' and no '\\0'
    four[sizeof four - 1] = '\\0';            // terminate it yourself
    printf("strncpy + terminator: %s\\n", four);

    printf("abc vs abd: %d\\n", strcmp("abc", "abd") < 0);
    printf("abc vs abc: %d\\n", strcmp("abc", "abc") == 0);
    printf("strncmp vlan10/vlan20, 4: %d\\n", strncmp("vlan10", "vlan20", 4));
    return 0;
}
`, note: 'Watch name: strlen is 3 but sizeof is 16, and strcat writes \'0\' over the old terminator and a new \'\\0\' after it. strncpy fills all four bytes of four with E, t, h, e and no terminator, so the next line overwrites the last byte with \'\\0\', leaving "Eth". The strcmp lines print the result of a sign test (1 for true), never the raw value.' },
    internals: [
      '**Scan.** glibc implements these functions in hand-written assembly per CPU and picks the best version when the program loads. On x86-64, strlen tests 16, 32 or 64 bytes at a time for a zero byte, reading in aligned blocks so that it never touches a page it may not read. The result is the same as a simple loop, just faster.',
      '**Compare.** strcmp compares bytes as unsigned char, so "\\xff" sorts after "a" even though plain char is signed on x86-64. glibc often returns the difference of the first differing bytes, but other libraries may return -1 and 1. Always test `< 0`, `== 0` or `> 0`, never `== -1`.',
      '**Tokenize and bound.** Details (optional): `strtok(s, delims)` splits a string into tokens by writing `\'\\0\'` over each delimiter and keeping its position in hidden static state. So it cannot be used on a string literal or on two strings at once (POSIX `strtok_r` takes the state as an argument). For bounded copying, `snprintf(dst, size, "%s", src)` always terminates and its return value reveals truncation.',
    ],
    experiments: [
      'Example 1: `char s[20] = "vlan";` then `printf("%zu %zu\\n", strlen(s), sizeof s);` prints `4 20`. strlen stops at the terminator after 4 characters; sizeof is the whole array.',
      'Example 2: `char d[8]; strncpy(d, "up", sizeof d);` writes \'u\', \'p\' and six \'\\0\' bytes. src was shorter than n, so the rest is padded and d is a valid string. With `char d[2]` instead, only \'u\', \'p\' are written and d has no terminator.',
      'Example 3: `strcmp("abc", "ab")` is positive. The first two bytes match; at index 2 the first string has \'c\' (99) and the second its terminator (0), and 99 > 0.',
      'In the lab, run strcmp on "abc" and "abd", then on "abc" and "ab". Which byte decides each comparison?',
      'In the program, change `sizeof four` in the strncpy line to 2 and run. Only \'E\' and \'t\' are copied, and the manual terminator at index 3 still ends the string, but index 2 was never written. Why is that a problem?',
    ],
    debug: {
      brief: 'The interface name "eth0" is copied into a 4-byte field with strncpy, which looks safe, yet printing it shows more than "eth0" (with gcc on x86-64 it printed "eth0UP"). Explain why.',
      code: `#include <stdio.h>
#include <string.h>

struct port {
    char name[4];       // room for 3 characters + '\\0'
    char state[8];
};

int main(void) {
    struct port p;
    strcpy(p.state, "UP");
    strncpy(p.name, "eth0", sizeof p.name);    // "safe" copy?
    printf("name = %s\\n", p.name);
    return 0;
}
`,
      hint: 'How many bytes does strncpy write when strlen(src) equals n, and is one of them \'\\0\'?',
      rootCause: '"eth0" has 4 characters and n is 4, so strncpy writes \'e\', \'t\', \'h\', \'0\' and no terminator. printf("%s") keeps reading past p.name until it finds a zero byte, here the bytes of p.state, "UP". Reading beyond the array is undefined behaviour: it printed eth0UP with gcc on x86-64, but it could print anything. gcc can warn about this ("output truncated before terminating nul", -Wstringop-truncation) when it can see the sizes.',
      fix: 'Make the field big enough for the terminator (`char name[8];`) and copy with something that always terminates, such as `snprintf(p.name, sizeof p.name, "%s", "eth0")`. If you keep strncpy, write the terminator yourself: `p.name[sizeof p.name - 1] = \'\\0\';`.',
    },
    quiz: [
      { q: 'What does this print?', code: `char s[20] = "vlan";
printf("%zu %zu\\n", strlen(s), sizeof s);`, options: ['4 20', '4 4', '5 20', '20 20'], answer: 0, explain: 'strlen counts the 4 characters before the terminator; sizeof gives the array\'s size, 20 bytes.' },
      { q: 'After `char d[4]; strncpy(d, "abcdef", 4);`, what does d contain?', options: ['a, b, c, d and no terminator', '"abc" and a terminator', '"abcdef" (written past the end)', 'a, b, c, d, \\0'], answer: 0, explain: 'strncpy writes exactly 4 bytes, the first four characters of src. Because src is longer than n, no terminator is written: d is not a string.' },
      { q: 'Which is a correct test that s equals "up"?', options: ['strcmp(s, "up") == 0', 's == "up"', 'strcmp(s, "up") == 1', 'strcmp(s, "up")'], answer: 0, explain: 's == "up" compares addresses. strcmp returns 0 for equal strings, so a bare if (strcmp(...)) is true when they differ, and == 1 relies on a value the standard does not promise.' },
      { q: 'What does strchr("eth0", \'x\') return?', options: ['NULL', '0, the index where it stopped', '-1', 'A pointer to the terminator'], answer: 0, explain: 'strchr returns a pointer to the first match, or NULL when the character does not occur. (Searching for \'\\0\' itself would return a pointer to the terminator.)' },
    ],
    practical: { task: 'In the program, change the array to char name[16] = "vlan"; and run. What does the first line print?', accept: ['strlen=4 sizeof=16', 'strlen=4, sizeof=16'], hint: 'Only strlen depends on the text; sizeof depends on the array.', explain: '"vlan" has 4 characters before its terminator, and the array is still 16 bytes.' },
  }),

  L({
    id: 'm6-string.2', title: 'Byte ranges',
    summary: 'The mem* functions take a pointer and a byte count, ignore \'\\0\' completely, and are the tools for binary data.',
    prerequisites: ['m6-string.1'],
    intro: [
      'The `mem*` functions in `<string.h>` work on a **byte range**: a pointer plus a **byte count** n. They treat memory as raw bytes and ignore terminators entirely; a 0 byte is just another byte. That makes them the right tools for **binary data** such as MAC addresses, packet headers and structs, where 0 bytes are normal.',
      '`memset(p, value, n)` fills n bytes with one byte value. `memcpy(dst, src, n)` copies n bytes, and **the two regions must not overlap**. `memmove(dst, src, n)` copies n bytes and stays correct under **overlap**. `memcmp(a, b, n)` compares n bytes and, like strcmp, promises only the sign. `memchr(p, c, n)` finds the first byte equal to c, or returns NULL.',
      '**The contract is now the count, not the terminator.** You promise that n bytes are readable at the source and writable at the destination. `sizeof` on an array gives exactly that count.',
    ],
    terms: [
      { term: 'Byte range', meaning: 'A start address plus a length in bytes.' },
      { term: 'Overlap', meaning: 'Two memory regions sharing some bytes. memcpy with overlapping regions is undefined; memmove handles it.' },
      { term: 'Binary data', meaning: 'Bytes that are not text, where any value, including 0, may appear.' },
    ],
    program: { code: `#include <stdio.h>
#include <string.h>

int main(void) {
    unsigned char mac[6];
    unsigned char bcast[6] = {0xff, 0xff, 0xff, 0xff, 0xff, 0xff};
    memset(mac, 0xff, sizeof mac);               // fill 6 bytes with 0xff
    printf("mac is broadcast: %d\\n", memcmp(mac, bcast, 6) == 0);

    unsigned char hdr[4] = {0x12, 0x00, 0x34, 0x56};
    unsigned char copy[4];
    memcpy(copy, hdr, sizeof hdr);               // the 0x00 byte is copied too
    printf("copy: %02x %02x %02x %02x\\n", copy[0], copy[1], copy[2], copy[3]);

    char buf[8] = "abcdef";
    memmove(buf + 1, buf, 5);                    // overlapping: memmove, not memcpy
    printf("after memmove: %s\\n", buf);
    return 0;
}
`, note: 'Watch the byte arrays in the Variables panel. memset turns all six bytes of mac into 0xff, so memcmp finds them equal to bcast. memcpy copies all four bytes of hdr, including the 0x00 that strcpy would have stopped at. memmove shifts "abcde" one place right inside the same array, giving "aabcde".' },
    internals: [
      '**Compile.** gcc treats these functions as builtins: a memcpy or memset with a small constant size often becomes a few move instructions with no call at all.',
      '**Copy.** memcpy may copy in any order and in any chunk size, which is why overlap is undefined. glibc\'s x86-64 memcpy copies in large vector blocks, and on some CPUs it copies backwards, so an overlapping memcpy can give different results on different machines.',
      '**Move.** memmove behaves as if the bytes were first copied into a temporary buffer. Real implementations avoid the buffer: when dst is above src they copy from the end backwards, otherwise from the start forwards, so no byte is overwritten before it is read.',
    ],
    experiments: [
      'Example 1: `unsigned char b[4]; memset(b, 0, sizeof b);` sets all four bytes to 0. The count is in bytes, and sizeof b is 4.',
      'Example 2: `memcmp("ab\\0x", "ab\\0y", 4)` is negative, while `strcmp` on the same two strings returns 0. strcmp stops at the terminator after "ab"; memcmp keeps going and finds \'x\' < \'y\' at index 3.',
      'Example 3: with `char buf[8] = "abcdef";`, `memmove(buf, buf + 1, 5);` shifts left and buf becomes "bcdeff". The five bytes "bcdef" move down one place; the last f and the terminator stay where they were.',
      'In the program, change the memmove to shift by two: `memmove(buf + 2, buf, 4);`. Predict buf before running.',
    ],
    debug: {
      brief: 'The program should set every port speed to 1, but it prints 16843009. memset was given the right byte count.',
      code: `#include <stdio.h>
#include <string.h>

int main(void) {
    int speed[4];
    memset(speed, 1, sizeof speed);     // set every speed to 1?
    printf("speed[0] = %d\\n", speed[0]);
    return 0;
}
`,
      hint: 'memset fills bytes. How many bytes does one int have, and what does each of them now hold?',
      rootCause: 'memset writes the value 1 into every byte, not every int. Each 4-byte int becomes the bytes 01 01 01 01, which is 0x01010101 = 16843009. memset is only useful for ints when the value is 0 (all bytes 0) or -1 (all bytes 0xff).',
      fix: 'Use a loop for element values: `for (int i = 0; i < 4; i++) speed[i] = 1;`. Keep memset for zeroing or for byte arrays.',
    },
    quiz: [
      { q: 'memcpy(buf + 1, buf, 5) copies within the same array. What does the C standard say?', options: ['Undefined behaviour: the regions overlap; use memmove', 'It shifts the bytes right by one', 'It is fine because memcpy copies backwards', 'It is a compile error'], answer: 0, explain: 'memcpy requires non-overlapping regions. memmove is specified to work as if through a temporary buffer.' },
      { q: 'What does this print?', code: `unsigned char a[3] = {1, 0, 7};
unsigned char b[3];
memcpy(b, a, sizeof a);
printf("%d\\n", b[2]);`, options: ['7', '0', '1', 'Indeterminate: memcpy stops at the 0 byte'], answer: 0, explain: 'memcpy copies exactly sizeof a = 3 bytes and ignores zeros, so b[2] is 7.' },
      { q: 'What does this print?', code: `char buf[8] = "abcdef";
memmove(buf + 1, buf, 5);
printf("%s\\n", buf);`, options: ['aabcde', 'abcdef', 'aaaaaa', 'bcdeff'], answer: 0, explain: 'The five bytes "abcde" are copied one place to the right; buf[0] keeps its \'a\', and the terminator at index 6 is untouched.' },
      { q: 'Which function compares two 6-byte MAC addresses correctly?', options: ['memcmp(a, b, 6)', 'strcmp(a, b)', 'strncmp(a, b, 6)', 'a == b'], answer: 0, explain: 'A MAC address may contain 0 bytes, where strcmp and strncmp stop. a == b compares addresses, not contents.' },
    ],
    practical: { task: 'int v[2]; memset(v, 0xff, sizeof v); What is v[0] printed with %d on x86-64 Linux?', accept: ['-1'], hint: 'All four bytes of the int are 0xff.', explain: 'Every bit is 1, and an int with all bits set is -1 in two\'s complement.' },
  }),
];
