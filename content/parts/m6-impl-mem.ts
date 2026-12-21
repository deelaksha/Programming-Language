import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 6, status: 'ready' });

const c = String.raw; // C source below is written exactly as the learner sees it

// m6-impl-mem split into 3 one-idea lessons (CURRICULUM_RESTRUCTURING.md, section 9).
export const parts: Lesson[] = [
  L({
    id: 'm6-impl-mem.1', title: 'Copy disjoint ranges',
    summary: 'memcpy copies exactly n bytes from one memory range to another range that does not overlap it.',
    prerequisites: ['m6-impl-str', 'm3-arrays'],
    intro: [
      'The **mem** functions in `<string.h>` work on raw bytes, not strings. They never look for a terminator; instead they take an explicit **byte count** n. So they can copy ints, structs, or text that contains 0 bytes. **memcpy(dst, src, n)** copies n bytes from src to dst and returns dst.',
      'Its parameters have type `void *`, a pointer to an object of any type. Our `my_memcpy` converts both to `unsigned char *`, the type C lets you use to read and write the bytes of any object, and copies them front to back in a loop.',
      'memcpy is only for **disjoint** ranges: the n bytes read and the n bytes written must not share any byte. The real memcpy\'s parameters are declared `restrict`, which is a promise that they do not overlap. Breaking that promise is undefined behaviour. The next part handles ranges that do overlap.',
    ],
    terms: [
      { term: 'void *', meaning: 'A pointer to an object of unspecified type. In C it converts to and from any object pointer type without a cast.' },
      { term: 'unsigned char *', meaning: 'The pointer type used to access the individual bytes of any object.' },
      { term: 'Byte count n', meaning: 'How many bytes to copy. For an array, use sizeof, not the number of elements.' },
      { term: 'Disjoint', meaning: 'Two byte ranges that share no byte, such as [0, 3) and [6, 9).' },
      { term: 'restrict', meaning: 'A qualifier on a pointer parameter promising that the memory it reaches is not also reached through another pointer argument. memcpy\'s parameters are restrict.' },
    ],
    program: { code: c`#include <stdio.h>
#include <stddef.h>

void *my_memcpy(void *dst, void *src, size_t n) {
    unsigned char *d = dst;        // view both objects as bytes
    unsigned char *s = src;
    for (size_t i = 0; i < n; i++) {
        d[i] = s[i];               // front to back, n bytes
    }
    return dst;
}

int main(void) {
    int from[3] = {10, 20, 30};
    int to[3] = {0, 0, 0};
    my_memcpy(to, from, sizeof from);       // 12 bytes, not 3
    printf("to: %d %d %d\n", to[0], to[1], to[2]);
    char b[11] = "ABCDEFGHIJ";
    my_memcpy(b + 6, b, 3);                 // [0,3) and [6,9): disjoint
    printf("b: %s\n", b);
    return 0;
}
`, note: 'The first call copies an array of ints: sizeof from is 12 bytes (3 ints of 4 bytes), and the loop copies them one byte at a time, so to ends up with the same three numbers. The second call copies bytes 0..2 of b ("ABC") onto bytes 6..8 within the same array. The ranges do not share a byte, so this is a valid memcpy: b becomes ABCDEFABCJ.' },
    internals: [
      'Assigning `void *` to `unsigned char *` needs no cast in C. Through an unsigned char pointer every byte of an object can be read and written, whatever the object\'s type, which is why all the mem functions are written this way.',
      'Because the ranges are disjoint, the copy order does not matter: no byte is written before it has been read. That is the freedom restrict gives the library. It may copy in any order and in large chunks.',
      'Details (optional): glibc on x86-64 does not copy one byte at a time. At load time it chooses a version that moves 16, 32 or 64 bytes per instruction, and for large sizes uses `rep movsb`. With optimization, gcc also replaces a small fixed-size memcpy with a few move instructions, and may turn a hand-written copy loop into a call to memcpy.',
    ],
    experiments: [
      'Example 1: `char dst[4]; my_memcpy(dst, "hi", 3);` copies \'h\', \'i\' and the 0 byte, so dst is the string "hi". memcpy copies the terminator only because n counts it.',
      'Example 2: `char src[4] = {\'a\', 0, \'b\', 0}; char dst[4]; my_memcpy(dst, src, 4);` copies all four bytes, including the 0 in the middle. A string copy would have stopped at index 1.',
      'Example 3: `struct pt { int x, y; } p = {3, 4}, q; my_memcpy(&q, &p, sizeof p);` copies 8 bytes, so q.x is 3 and q.y is 4. memcpy does not care what type the bytes belong to.',
    ],
    debug: { brief: 'The program should print `to: 1 2 3`, but it prints `to: 1 0 0`.', code: c`#include <stdio.h>
#include <stddef.h>

void *my_memcpy(void *dst, void *src, size_t n) {
    unsigned char *d = dst;
    unsigned char *s = src;
    for (size_t i = 0; i < n; i++) {
        d[i] = s[i];
    }
    return dst;
}

int main(void) {
    int from[3] = {1, 2, 3};
    int to[3] = {0, 0, 0};
    my_memcpy(to, from, 3);        // copy the three ints
    printf("to: %d %d %d\n", to[0], to[1], to[2]);
    return 0;
}
`, hint: 'Is the third argument a number of ints or a number of bytes?', rootCause: 'n is a byte count. 3 copies only the first three bytes of from[0]; on x86-64 those bytes are 01 00 00, so to[0] becomes 1 and to[1], to[2] are never written. The three ints are 12 bytes.', fix: 'my_memcpy(to, from, sizeof from);  // or 3 * sizeof from[0]' },
    quiz: [
      { q: 'Which call to the library memcpy is undefined behaviour? (char buf[16])', options: ['memcpy(buf + 4, buf, 8)', 'memcpy(buf + 8, buf, 8)', 'memcpy(buf, buf + 8, 8)', 'memcpy(buf, "abc", 4)'], answer: 0, explain: 'buf + 4 with n = 8 writes bytes 4..11 while reading 0..7: they share bytes 4..7, so the ranges overlap. The other calls use disjoint ranges.' },
      { q: 'int a[5], b[5]; Which call copies all of a into b?', options: ['memcpy(b, a, sizeof a)', 'memcpy(b, a, 5)', 'memcpy(a, b, sizeof a)', 'memcpy(b, a, sizeof a[0])'], answer: 0, explain: 'sizeof a is 20 bytes, the whole array. 5 is only 5 bytes, sizeof a[0] only one int, and the third call copies in the wrong direction.' },
      { q: 'Why does my_memcpy convert its void * arguments to unsigned char *?', options: ['To read and write the objects one byte at a time, whatever their type', 'Because void * cannot be passed to a function', 'To make the copy run backwards', 'So that 0 bytes stop the copy'], answer: 0, explain: 'A void * cannot be dereferenced. unsigned char * is the type that lets code access any object byte by byte.' },
      { q: 'char s[8] = "ab"; char d[8]; memcpy(d, s, 8); How many bytes are copied?', options: ['8', '3', '2', 'It stops at the terminator'], answer: 0, explain: 'memcpy copies exactly n bytes and never looks for a 0 byte. All 8 bytes of s are copied (the unused ones were set to 0 by the initializer).' },
    ],
    practical: { task: 'char b[11] = "ABCDEFGHIJ"; after my_memcpy(b + 5, b, 3), what is b?', accept: ['abcdeabcij', '"abcdeabcij"'], hint: 'Bytes 0..2 ("ABC") are copied onto bytes 5..7.', explain: 'The ranges [0,3) and [5,8) do not overlap. F, G, H are replaced by A, B, C: ABCDEABCIJ.' },
  }),

  L({
    id: 'm6-impl-mem.2', title: 'Move overlapping ranges',
    summary: 'memmove copies correctly even when the ranges overlap, by choosing to copy forwards or backwards.',
    prerequisites: ['m6-impl-mem.1'],
    intro: [
      'Sometimes the source and destination share bytes, for example when you shift text inside one buffer to make room at the front. That is **overlap**, and the library memcpy must not be used for it. **memmove(dst, src, n)** must give the result you would get by copying the n source bytes to a temporary buffer first, and then into dst.',
      'See what a front-to-back loop does with overlap. A buffer holds "ABCDEFGHIJ" and you copy 5 bytes from offset 0 to offset 2. The loop writes byte 2 before it reads byte 2: by then byte 2 has already become \'A\'. The A and B repeat, and the result is "ABABABAHIJ" instead of "ABABCDEHIJ".',
      'memmove avoids this by comparing the addresses. If the destination is above the source, it copies **back to front**, so every byte is read before anything overwrites it. If the destination is below the source, front to back is safe.',
    ],
    terms: [
      { term: 'Overlap', meaning: 'When the source and destination byte ranges share at least one byte.' },
      { term: 'Copy direction', meaning: 'Front to back (increasing addresses) or back to front. memmove picks the one that reads each byte before overwriting it.' },
    ],
    lab: { id: 'm6-memmove', caption: 'Set source 0, destination 2, n 5, choose the forward byte loop and step: watch \'A\' and \'B\' get copied again and again. Switch to memmove with the same numbers and step again. For the real memcpy, overlap is undefined behaviour: the forward loop is only one possible outcome.' },
    program: { code: c`#include <stdio.h>

void *my_memmove(void *dst, void *src, size_t n) {
    unsigned char *d = dst;
    unsigned char *s = src;
    if (d < s) {
        for (size_t i = 0; i < n; i++) {
            d[i] = s[i];           // destination lower: front to back
        }
    } else if (d > s) {
        for (size_t i = n; i > 0; i--) {
            d[i - 1] = s[i - 1];   // destination higher: back to front
        }
    }
    return dst;
}

int main(void) {
    char a[11] = "ABCDEFGHIJ";
    my_memmove(a + 2, a, 5);       // overlap, destination after source
    printf("right: %s\n", a);
    my_memmove(a, a + 3, 4);       // overlap, destination before source
    printf("left:  %s\n", a);
    return 0;
}
`, note: 'In the first call d is 2 bytes above s, so the second loop runs: i counts down from 5, and a[6] is written first from a[4]. Every source byte is read before the loop reaches it. Result: ABABCDEHIJ. The second call moves 4 bytes from offset 3 down to offset 0; d is below s, so the front-to-back loop is the safe one. If d equals s there is nothing to do.' },
    internals: [
      'Why the direction works: when d > s, the bytes that both ranges share are at the high end of the source. Copying back to front reads them first, before the copy reaches them as destination bytes. When d < s it is the mirror image, and front to back reads each shared byte before it is written.',
      'Calling your own byte loop on overlapping ranges, as the program does, is well-defined C. The library memcpy is different: it is undefined for overlap, not "it smears". It may copy in any order and in chunks, and the result has changed between glibc versions and CPUs.',
      'Details (optional): the standard defines `<` between pointers only when both point into the same array, as they do here. A library like glibc can compare any two addresses because x86-64 has one flat address space. On glibc 2.39 for x86-64, memcpy and memmove come from the same source file, so an overlapping memcpy often appears to work; that is luck, not a guarantee. AddressSanitizer (`gcc -fsanitize=address`) reports it as "memcpy-param-overlap".',
    ],
    experiments: [
      'Example 1: `char a[] = "123456";` and a forward byte loop copying 4 bytes from a to a + 1 gives "111116". a[1] = \'1\', then a[2] reads the new a[1], and so on. `memmove(a + 1, a, 4)` gives "112346".',
      'Example 2: `char s[] = "ABCDEFGHIJ"; my_memmove(s, s + 3, 4);` gives "DEFGEFGHIJ". d is below s, so it copies front to back: s[0] = \'D\', s[1] = \'E\', s[2] = \'F\', s[3] = \'G\'. Each source byte is read before it is overwritten.',
      'Example 3: to insert a \'-\' in front of the string in `char buf[32] = "network";`, write `memmove(buf + 1, buf, strlen(buf) + 1); buf[0] = \'-\';`. The ranges overlap in 7 bytes, so memmove is required; memcpy here would be undefined behaviour.',
    ],
    debug: { brief: 'my_memmove should turn "ABCDEFGHIJ" into "ABABCDEHIJ", but the program prints `ABABABAHIJ`.', code: c`#include <stdio.h>

// Shift 5 bytes two places to the right.
void *my_memmove(void *dst, void *src, size_t n) {
    unsigned char *d = dst;
    unsigned char *s = src;
    if (d > s) {
        for (size_t i = 0; i < n; i++) {
            d[i] = s[i];
        }
    } else if (d < s) {
        for (size_t i = n; i > 0; i--) {
            d[i - 1] = s[i - 1];
        }
    }
    return dst;
}

int main(void) {
    char a[11] = "ABCDEFGHIJ";
    my_memmove(a + 2, a, 5);
    printf("%s\n", a);
    return 0;
}
`, hint: 'Here d is above s. Which loop runs, and in which direction does it copy?', rootCause: 'The two conditions are swapped. With d > s the front-to-back loop runs, so a[2] is overwritten with \'A\' before it is read as a source byte, and A and B repeat across the range.', fix: 'Copy front to back when d < s and back to front when d > s: swap the two conditions.' },
    quiz: [
      { q: 'char a[] = "123456"; a forward byte loop copies 4 bytes from a to a + 1. What does a hold afterwards?', options: ['"111116"', '"112346"', '"123456"', '"112345"'], answer: 0, explain: 'Each write overwrites the next byte to be read: a[1] = \'1\', then a[2] = a[1] = \'1\', and so on. memmove would give "112346".' },
      { q: 'memmove is called with dst > src and the ranges overlap. In which order must it copy?', options: ['Last byte to first byte', 'First byte to last byte', 'Either order works', 'It must use a temporary buffer'], answer: 0, explain: 'Back to front: the shared bytes at the high end of the source are read before the copy reaches them. A temporary buffer would also work, but needs extra memory.' },
      { q: 'What does the library memcpy(buf + 1, buf, 8) do when buf is char buf[16]?', options: ['Undefined behaviour: the ranges overlap', 'It always smears the first byte across the range', 'The same as memmove', 'It copies nothing'], answer: 0, explain: 'Bytes 1..7 are both read and written. memcpy\'s parameters are restrict, so overlap is undefined: no particular result is promised.' },
    ],
    practical: { task: 'char s[] = "ABCDEFGHIJ"; after my_memmove(s + 2, s, 5) as in the program, what is s?', accept: ['ababcdehij', '"ababcdehij"'], hint: 'Bytes 2..6 receive A B C D E; the rest stays.', explain: 'memmove copies as if through a temporary buffer: s[2..6] = "ABCDE", s[0..1] and s[7..9] are unchanged: ABABCDEHIJ.' },
  }),

  L({
    id: 'm6-impl-mem.3', title: 'Fill bytes',
    summary: 'memset stores the same byte value into n consecutive bytes.',
    prerequisites: ['m6-impl-mem.2'],
    intro: [
      '**memset(s, c, n)** sets n bytes, starting at s, to the value c, and returns s. Our `my_memset` converts c to unsigned char and stores that one byte n times.',
      'The usual use is clearing memory: `memset(buf, 0, sizeof buf)`. A value made only of 0 bytes is 0 for every integer type, so this sets every element of an int array to 0.',
      'memset writes **bytes**, not elements. `memset(nums, 1, sizeof nums)` on an int array sets every byte to 1, so each 4-byte int becomes 0x01010101 = 16843009, not 1. Only values whose bytes are all the same can be produced this way, such as 0 (all bytes 0x00) and -1 (all bytes 0xFF).',
    ],
    terms: [
      { term: 'Fill', meaning: 'Store the same value into every byte of a range.' },
      { term: '0x01010101', meaning: 'The int whose four bytes are all 1: 16843009 in decimal.' },
    ],
    program: { code: c`#include <stdio.h>
#include <stddef.h>

void *my_memset(void *s, int c, size_t n) {
    unsigned char *p = s;
    for (size_t i = 0; i < n; i++) {
        p[i] = (unsigned char)c;   // only the low 8 bits of c are stored
    }
    return s;
}

int main(void) {
    char line[8];
    my_memset(line, '-', 7);
    line[7] = '\0';
    printf("line: %s\n", line);
    int nums[3] = {5, 6, 7};
    my_memset(nums, 0, sizeof nums);         // every byte 0: every int 0
    printf("zero: %d %d %d\n", nums[0], nums[1], nums[2]);
    my_memset(nums, 0xFF, sizeof nums);      // every byte 0xFF: every int -1
    printf("0xFF: %d %d %d\n", nums[0], nums[1], nums[2]);
    return 0;
}
`, note: 'First, 7 bytes of line are set to \'-\' and the terminator is added by hand: memset knows nothing about strings. Then sizeof nums (12 bytes) are cleared, which makes all three ints 0. Filling with 0xFF makes each int\'s four bytes FF FF FF FF, which is -1 in two\'s complement.' },
    internals: [
      'c is passed as an int but only `(unsigned char)c`, its low 8 bits, is stored. memset(p, 0x141, n) stores 0x41 (\'A\') in each byte.',
      'All-zero bytes form the value 0 for every integer type, and on x86-64 Linux also for floating-point 0.0 and for null pointers, which is why `memset(p, 0, n)` is the common way to clear a struct. (Strictly, the C standard does not promise that a null pointer is all-zero bits.)',
      'Details (optional): with optimization, gcc may delete a memset of a buffer that is never read again. To wipe a password or key, use glibc\'s `explicit_bzero` (or C23\'s `memset_explicit`), which the compiler must not remove.',
    ],
    experiments: [
      'Example 1: `char s[6]; memset(s, \'x\', 5); s[5] = \'\\0\';` makes s the string "xxxxx". memset fills 5 bytes; the terminator is a separate step.',
      'Example 2: `int v[2]; memset(v, 2, sizeof v);` sets all 8 bytes to 2, so v[0] is 0x02020202 = 33686018, not 2.',
      'Example 3: `int v[4] = {9, 9, 9, 9}; memset(v, 0, 2 * sizeof v[0]);` clears only the first two ints: v is now 0 0 9 9. n is a byte count, so it controls exactly how much is cleared.',
    ],
    debug: { brief: 'The counters should all start at 1, but the program prints `count[0] = 16843009`.', code: c`#include <stdio.h>
#include <stddef.h>

void *my_memset(void *s, int c, size_t n) {
    unsigned char *p = s;
    for (size_t i = 0; i < n; i++) {
        p[i] = (unsigned char)c;
    }
    return s;
}

int main(void) {
    int count[3];
    my_memset(count, 1, sizeof count);   // start every counter at 1
    printf("count[0] = %d\n", count[0]);
    return 0;
}
`, hint: 'Does memset store the value 1 into each int, or into each byte?', rootCause: 'memset sets every byte to 1. Each int is 4 bytes, 01 01 01 01, which is 0x01010101 = 16843009. memset can only produce values whose bytes are all equal.', fix: 'Use a loop: for (int i = 0; i < 3; i++) count[i] = 1;  (or int count[3] = {1, 1, 1};)' },
    quiz: [
      { q: 'int v[2]; memset(v, 2, sizeof v); what is v[0] on x86-64 Linux?', options: ['0x02020202 = 33686018', '2', '0x00000202 = 514', 'Undefined'], answer: 0, explain: 'memset sets every byte to 2. The four bytes 02 02 02 02 make the int 0x02020202.' },
      { q: 'int v[3]; Which call sets every element of v to -1?', options: ['memset(v, 0xFF, sizeof v)', 'memset(v, -1, 3)', 'memset(v, 1, sizeof v)', 'memset(v, 0xFFFFFFFF, 3)'], answer: 0, explain: 'All bytes 0xFF make each int -1, and sizeof v covers all 12 bytes. memset(v, -1, sizeof v) would also work; with n = 3 only 3 bytes are set.' },
      { q: 'char s[4]; memset(s, \'A\', 4); printf("%s", s); what happens?', options: ['Undefined behaviour: s has no terminator', 'It prints AAAA', 'It prints AAA', 'It prints nothing'], answer: 0, explain: 'All four bytes are \'A\', so there is no 0 byte inside s and printf reads past its end.' },
    ],
    practical: { task: 'What does memset(p, 0x141, 1) store in the byte p[0]? Type the character.', accept: ['a', '\'a\'', '0x41', '65'], hint: 'Only the low 8 bits of c are used.', explain: '0x141 converted to unsigned char is 0x41, which is \'A\' (65).' },
    revisitedIn: ['m6-allocator'],
  }),
];
