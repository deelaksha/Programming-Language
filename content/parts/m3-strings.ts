import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

const c = String.raw; // C source below is written exactly as the learner sees it

// m3-strings split into 3 one-idea lessons (CURRICULUM_RESTRUCTURING.md, section 9).
export const parts: Lesson[] = [
  L({
    id: 'm3-strings.1', title: 'Character array',
    summary: 'C stores text in an array of char, one character code per element.',
    prerequisites: ['m3-arrays', 'm1-text'],
    intro: [
      'C has no special type for text. Text lives in a **character array**: an array of **char**, one character per box. `char name[4] = {\'e\', \'t\', \'h\', \'0\'};` makes four boxes side by side holding e, t, h and 0.',
      'Each box holds a small number, the character\'s code (m1-text). A **character constant** in single quotes is that number: `\'e\'` is 101 and the digit `\'0\'` is 48. **A char is a number; the letter is only how printf shows it.** `%c` shows the byte as a letter, `%d` as a number.',
      'Otherwise it is an ordinary array. Elements are numbered from 0, `name[i]` reads or changes one, and a for loop visits them in turn.',
    ],
    terms: [
      { term: 'char', meaning: 'The C type for one byte, used to hold one character code.' },
      { term: 'Character array', meaning: 'An array of char, such as char name[4], holding text one character per element.' },
      { term: 'Character constant', meaning: 'One character in single quotes, such as \'e\'. Its value is the character\'s code (101).' },
      { term: '%c', meaning: 'The printf specifier that prints a value as a character.' },
    ],
    program: { code: c`#include <stdio.h>

int main(void) {
    char name[4] = {'e', 't', 'h', '0'};   // four characters, one per element
    for (int i = 0; i < 4; i++) {
        printf("name[%d] = '%c' (code %d)\n", i, name[i], name[i]);
    }
    name[0] = 'E';                          // elements can be changed
    printf("name[0] is now '%c'\n", name[0]);
    return 0;
}
`, note: 'The printf inside the loop prints each element twice: %c shows it as a character and %d shows the number actually stored. Step the loop and watch i move through 0 to 3. The digit \'0\' is stored as 48, not 0. The last line shows that an element can be replaced like any array element.' },
    internals: [
      '**Compile.** A character constant such as \'e\' has type int in C. Storing it into a char keeps its code, 101.',
      '**Store.** A char is exactly one byte, so char name[4] is 4 bytes in a row in main\'s stack frame. name[0] is the first byte, name[3] the last. Nothing records that a byte "is a letter".',
      '**Print.** %c and %d are two ways printf can show the same number.',
      'Details (optional): gcc on x86-64 Linux treats plain char as signed (-128 to 127). Plain ASCII text uses only 0 to 127, so this makes no difference here.',
    ],
    experiments: [
      'Example 1: `char v[3] = {\'a\', \'b\', \'c\'};` then `printf("%c\\n", v[1]);` prints `b`. Index 1 is the second element.',
      'Example 2: `char ch = \'A\';` then `printf("%c %d\\n", ch, ch);` prints `A 65`. One byte, shown as a character and as its code.',
      'Example 3: `char d = \'7\';` then `printf("%d\\n", d - \'0\');` prints `7`. The digits \'0\' to \'9\' have consecutive codes (48 to 57), so subtracting \'0\' gives the digit\'s value.',
      'Change the loop to print only `%c` with no newline, then print one `\\n` after the loop. The four characters appear together: eth0.',
    ],
    debug: { brief: 'The program should print `cat`, but it prints `9997116`.', code: c`#include <stdio.h>

int main(void) {
    char word[3] = {'c', 'a', 't'};
    for (int i = 0; i < 3; i++) {
        printf("%d", word[i]);
    }
    printf("\n");
    return 0;
}
`, hint: 'Which specifier shows a byte as a character?', rootCause: '%d prints the number stored in each element: 99, 97 and 116 are the codes of c, a and t, printed side by side.', fix: 'printf("%c", word[i]);' },
    quiz: [
      { q: 'What does this print?', code: c`char v[3] = {'a', 'b', 'c'};
printf("%c\n", v[1]);`, options: ['b', 'a', 'c', '98'], answer: 0, explain: 'Indexes start at 0, so v[1] is the second element, b. %c prints it as a character, not as its code 98.' },
      { q: 'What does this print?', code: c`char ch = 'A';
printf("%d\n", ch);`, options: ['65', 'A', '\'A\'', '0'], answer: 0, explain: '%d prints the number stored in the byte, the code of A, which is 65.' },
      { q: 'What is the last valid index of `char w[5]`?', options: ['4', '5', '0', '6'], answer: 0, explain: 'Five elements are numbered 0 to 4.' },
    ],
    practical: { task: 'Change name[0] = \'E\'; to name[0] = \'X\'; and run. What does the last line print? (exactly as shown)', accept: ['name[0] is now \'x\''], hint: 'Only the stored character changes; the rest of the line is the label.', explain: 'name[0] now holds X, so %c prints X between the quotes: name[0] is now \'X\'.' },
  }),

  L({
    id: 'm3-strings.2', title: 'Null terminator',
    summary: 'A C string is a char array whose text ends with the byte 0, the null terminator.',
    prerequisites: ['m3-strings.1'],
    intro: [
      'An array does not record how much of it is text. C marks the end with a stop sign: `\'\\0\'`, the byte with value 0, called the **null terminator**. **A string is characters followed by \\0.**',
      'A **string literal** in double quotes adds the terminator for you. `char ifname[] = "eth0";` makes a 5-byte array: e, t, h, 0 and \\0. With empty brackets the compiler counts the bytes, so `sizeof ifname` is 5.',
      '`printf("%s", ifname)` prints one character after another until it reaches \\0. Store \\0 earlier and the string ends there. The array keeps its size.',
    ],
    terms: [
      { term: 'Null terminator', meaning: 'The byte 0, written \'\\0\', that marks the end of a C string.' },
      { term: 'String', meaning: 'A sequence of characters ending with \\0, stored in a char array.' },
      { term: 'String literal', meaning: 'Text in double quotes, such as "eth0". The compiler adds the \\0 at its end.' },
      { term: '%s', meaning: 'The printf specifier that prints characters up to (not including) the \\0.' },
    ],
    program: { code: c`#include <stdio.h>

int main(void) {
    char ifname[] = "eth0";             // 5 bytes: e t h 0 \0
    printf("%s uses %zu bytes\n", ifname, sizeof ifname);
    printf("ifname[4] = %d\n", ifname[4]);
    ifname[3] = '1';                    // change one character
    printf("%s\n", ifname);
    ifname[2] = '\0';                   // end the string early
    printf("%s (array still %zu bytes)\n", ifname, sizeof ifname);
    return 0;
}
`, note: '%s prints the text up to the terminator; %zu prints a sizeof result (m3-vars.12). Watch the Memory panel: ifname has 5 bytes and the last one is 0. After ifname[2] = \'\\0\' the string reads "et", but sizeof still says 5.' },
    internals: [
      '**Compile.** The compiler sizes the array from the literal, terminator included, and sizeof is fixed then. Writing a \\0 later changes the contents, never the size.',
      '**Store.** \'\\0\' is the byte with value 0. It is not the digit \'0\', whose code is 48.',
      '**Print.** printf("%s") does not know how big the array is. It reads bytes until it meets a 0, and ignores everything after it: after ifname[2] = \'\\0\', the bytes \'1\' and \\0 are still in the array, unseen. With no terminator at all, it reads past the end: undefined behavior.',
    ],
    experiments: [
      'Example 1: `char s[] = "abc";` then `printf("%zu\\n", sizeof s);` prints `4`. Three letters plus the terminator.',
      'Example 2: `char s[] = "eth0";` then `s[3] = \'\\0\';` then `printf("%s\\n", s);` prints `eth`. The terminator now sits where the 0 was.',
      'Example 3: `printf("%d %d\\n", \'\\0\', \'0\');` prints `0 48`. The terminator is the value 0; the digit character 0 has code 48.',
      'Declare `char s[10] = "hi";` and print `sizeof s`: 10. The bytes after the initializer are filled with 0, so s is still a valid string.',
    ],
    debug: { brief: 'This prints `eth0` on one machine, but the program is wrong: printf may print extra junk, and the simulator warns. Why?', code: c`#include <stdio.h>

int main(void) {
    char tight[4] = "eth0";
    printf("%s\n", tight);
    return 0;
}
`, hint: 'Count the bytes "eth0" needs, terminator included.', rootCause: '"eth0" needs 5 bytes, but tight has room for 4. C allows the initializer to fill the array exactly and silently drops the \\0. tight is then not a string, and %s reads past the end of the array looking for a 0: undefined behavior. gcc 13 with -Wall -Wextra does not warn about this.', fix: 'char tight[] = "eth0"; (or char tight[5] = "eth0";) so there is room for the terminator.' },
    quiz: [
      { q: 'What does this print?', code: c`char s[] = "abc";
printf("%zu\n", sizeof s);`, options: ['4', '3', '8', '1'], answer: 0, explain: 'Three characters plus the \\0 the literal adds: 4 bytes.' },
      { q: 'What does this print?', code: c`char s[] = "eth0";
s[3] = '\0';
printf("%s\n", s);`, options: ['eth', 'eth0', 'et', 'eth\\0'], answer: 0, explain: 'The terminator now sits at index 3, so %s stops after e, t, h.' },
      { q: 'What does `printf("%d %d\\n", \'\\0\', \'0\');` print?', options: ['0 48', '0 0', '48 0', '48 48'], answer: 0, explain: '\'\\0\' is the byte 0. \'0\' is the digit character, code 48.' },
      { q: 'After `char tight[4] = "eth0";`, what does tight hold?', options: ['The 4 letters and no terminator, so printing it with %s is undefined behavior', '"eth" followed by \\0', 'Five bytes: eth0 and \\0', 'Nothing: C rejects it at compile time'], answer: 0, explain: 'C allows the initializer to fill the array exactly, silently dropping the \\0 (C++ rejects it). Without a terminator, %s keeps reading past the array.' },
    ],
    practical: { task: 'Run the program. What does the last line print? (exactly as shown)', accept: ['et (array still 5 bytes)'], hint: 'ifname[2] became \\0; sizeof does not change.', explain: 'The string now ends after "et", but the array is still 5 bytes.' },
  }),

  L({
    id: 'm3-strings.3', title: 'Measure length',
    summary: 'A string\'s length is found by counting characters up to the \\0. That is what strlen does.',
    prerequisites: ['m3-strings.2'],
    intro: [
      'The **length** of a string is the number of characters before the \\0. Nothing stores it. You find it by walking the array from index 0 and counting until you hit the terminator.',
      'You can write that walk yourself. `int my_strlen(const char s[])` takes the array; `const` promises the function will not change it. It starts n at 0 and adds 1 while `s[n] != \'\\0\'`. When the loop stops, n is the length.',
      'The standard library already has it: **strlen**, from `<string.h>`. It returns a `size_t`, printed with `%zu`. **Length is not size:** strlen("eth0") is 4, but the array holding it is 5 bytes.',
    ],
    terms: [
      { term: 'Length', meaning: 'The number of characters before the \\0. The terminator is not counted.' },
      { term: 'strlen', meaning: 'A <string.h> function that counts the characters before the \\0 and returns a size_t.' },
      { term: 'const (parameter)', meaning: 'const char s[] promises the function only reads the array, never writes to it.' },
    ],
    program: { code: c`#include <stdio.h>
#include <string.h>

// count the characters before the terminator
int my_strlen(const char s[]) {
    int n = 0;
    while (s[n] != '\0') {
        n++;
    }
    return n;
}

int main(void) {
    char ifname[] = "eth0";
    printf("my_strlen: %d\n", my_strlen(ifname));
    printf("strlen:    %zu\n", strlen(ifname));
    printf("sizeof:    %zu\n", sizeof ifname);
    ifname[2] = '\0';
    printf("%s (%d)\n", ifname, my_strlen(ifname));
    return 0;
}
`, note: 'Step into my_strlen and watch n count up while s[n] is compared with \'\\0\'. my_strlen and strlen agree (4); sizeof says 5 because it counts the terminator\'s byte too. After ifname[2] = \'\\0\' the length drops to 2.' },
    internals: [
      '**Pass.** An array passed to a function is not copied: s refers to the caller\'s own ifname. That is why the second call sees the \\0 that main stored at index 2.',
      '**Walk.** strlen must look at every byte up to the terminator, so its time grows with the string\'s length. Calling strlen inside a loop over the same string repeats that walk every pass.',
      'Details (optional): glibc\'s strlen gives the same answer as my_strlen, but on x86-64 it is hand-written assembly that tests 16 or more bytes per step with SIMD instructions. The generic C version is string/strlen.c in the glibc source.',
    ],
    experiments: [
      'Example 1: `char s[] = "ab\\0cd";` then `printf("%zu %zu\\n", strlen(s), sizeof s);` prints `2 6`. strlen stops at the first \\0. sizeof counts all 5 characters plus the terminator the literal adds.',
      'Example 2: `char s[] = "";` then `printf("%zu %zu\\n", strlen(s), sizeof s);` prints `0 1`. An empty string is just the terminator.',
      'Example 3: for "eth0", my_strlen compares 5 times. s[0] to s[3] are letters (n goes 1, 2, 3, 4); s[4] is \\0 and ends the loop with n = 4.',
    ],
    debug: { brief: 'my_strlen("eth0") should return 4, but it returns 3.', code: c`#include <stdio.h>

int my_strlen(const char s[]) {
    int n = 0;
    while (s[n] != '0') {
        n++;
    }
    return n;
}

int main(void) {
    char ifname[] = "eth0";
    printf("%d\n", my_strlen(ifname));
    return 0;
}
`, hint: 'Compare \'0\' and \'\\0\'.', rootCause: 'The loop compares with \'0\', the digit character (code 48), not \'\\0\' (the byte 0). It stops at the digit 0 in "eth0", index 3. A string without a digit 0 would make the loop run past the terminator.', fix: 'while (s[n] != \'\\0\')' },
    quiz: [
      { q: 'What does this print?', code: c`char s[] = "ab\0cd";
printf("%zu %zu\n", strlen(s), sizeof s);`, options: ['2 6', '5 6', '2 3', '5 5'], answer: 0, explain: 'strlen stops at the first \\0, after "ab". The array holds a, b, \\0, c, d and the final \\0: 6 bytes.' },
      { q: 'What does this print?', code: c`char s[] = "eth0";
s[3] = '\0';
printf("%s %zu %zu\n", s, strlen(s), sizeof s);`, options: ['eth 3 5', 'eth 3 4', 'eth0 4 5', 'eth 4 5'], answer: 0, explain: 'Writing \\0 at index 3 ends the string after "eth", so strlen gives 3. sizeof is the size of the array, fixed at 5 when it was declared.' },
      { q: 'What is strlen of an empty string, `""`?', options: ['0', '1', '-1', 'Undefined'], answer: 0, explain: 'There are no characters before the \\0, so the length is 0 (the array is 1 byte).' },
      { q: 'Which header declares strlen?', options: ['<string.h>', '<stdio.h>', '<stdlib.h>', '<ctype.h>'], answer: 0, explain: 'The string functions, strlen among them, are declared in <string.h>.' },
    ],
    practical: { task: 'Run the program. What does the last line print? (exactly as shown)', accept: ['et (2)'], hint: 'ifname[2] became \\0.', explain: 'The string now ends after "et", so my_strlen counts 2.' },
  }),
];
