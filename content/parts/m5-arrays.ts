import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 5, status: 'ready' });

// m5-arrays split into 2 one-idea lessons: array-to-pointer conversion, then array parameters.
export const parts: Lesson[] = [
  L({
    id: 'm5-arrays.1', title: 'Array conversion',
    summary: 'In most expressions an array converts ("decays") to a pointer to its first element, but an array is not a pointer.',
    prerequisites: ['m5-ptrarith', 'm3-arrays'],
    intro: [
      'An array and a pointer are different things. `int a[4]` is 16 bytes of storage holding four ints. A pointer is a separate 8-byte variable that holds an address.',
      'But in almost every expression an array goes through **decay**: **C converts it to a pointer to its first element**. `int *p = a;` means `int *p = &a[0];`. So `a[i]`, `p[i]` and `*(a + i)` all name the same element.',
      'In a few places the array stays whole. `sizeof a` gives the size of all of it (16 bytes, not 8). `&a` gives a pointer to the whole array, of type int (*)[4]. A string literal that initializes a char array is copied into it.',
      'A pointer variable can move (`p++`) or be assigned. An array name cannot: `a++` and `a = p` do not compile. The array is storage, not a variable holding an address, so it is not a modifiable **lvalue**.',
    ],
    terms: [
      { term: 'Decay', meaning: 'The automatic conversion of an array expression to a pointer to its first element.' },
      { term: 'int (*)[4]', meaning: 'Type of &a for int a[4]: pointer to an array of 4 ints. Adding 1 moves 16 bytes.' },
      { term: 'Lvalue', meaning: 'An expression that names an object you can assign to. An array name is not a modifiable lvalue.' },
    ],
    lab: { id: 'm5-ptrarith', props: { type: 'int', n: 4, k: 2 }, caption: 'a[2], *(a + 2) and p[2] are one access. Step it for int a[4] and k = 2, then try k = 4 (one past the end) and k = 5 (undefined).' },
    program: { code: `#include <stdio.h>

int main(void) {
    int a[4] = {5, 10, 15, 20};
    int *p = a;                    // the array decays to &a[0]
    printf("p == &a[0]: %d\\n", p == &a[0]);
    printf("a[2] = %d, p[2] = %d, *(a + 2) = %d\\n", a[2], p[2], *(a + 2));
    printf("sizeof a = %zu, sizeof p = %zu\\n", sizeof a, sizeof p);
    p++;                           // a pointer variable can move
    printf("after p++: *p = %d\\n", *p);
    // a++ would not compile: an array name is not a pointer variable
    return 0;
}
`, note: 'int *p = a; needs no &: a decays to the address of a[0], and the comparison prints 1. The three ways of reading element 2 all give 15. sizeof is the exception: sizeof a is the whole array (16 bytes), sizeof p is one pointer (8 bytes on x86-64). Then p moves to a[1]; a itself never moves.' },
    internals: [
      '**Address.** An array name is not stored anywhere. The compiler knows where the array is (an offset from the frame for a local, a symbol for a global) and uses that address directly. A pointer variable has to be loaded from memory first. That is why p = a is fine and a = p is impossible.',
      '**Index.** The subscript a[i] is defined as *(a + i). Addition works either way round, so i[a] also compiles and means the same thing. Nobody writes it, but it shows that indexing is pointer arithmetic.',
      '**Rows.** A 2-D array int m[3][4] is an array of 3 rows, each an array of 4 ints, stored row after row. m decays to int (*)[4], a pointer to its first row, so m + 1 moves one whole row (16 bytes).',
    ],
    experiments: [
      'Example 1: `int a[4] = {1, 2, 3, 4}; int *p = a + 1;` then `printf("%d %d\\n", p[1], *(a + 3));` prints `3 4`. p[1] is one element after a[1].',
      'Example 2: for `int a[4]`, `sizeof &a` is 8 (a pointer) and `sizeof *&a` is 16 (the whole array) on x86-64 Linux with gcc.',
      'Example 3: `int a[4];` then `a++;` does not compile. gcc says "lvalue required as increment operand": there is no pointer variable named a to change.',
    ],
    debug: { brief: 'This program does not compile. It should sum the array by walking along it. Find the line gcc rejects and fix it.', code: `#include <stdio.h>

int main(void) {
    int a[4] = {5, 10, 15, 20};
    int sum = 0;
    for (int i = 0; i < 4; i++) {
        sum += *a;
        a++;
    }
    printf("sum = %d\\n", sum);
    return 0;
}
`, hint: 'Which of these can move: an array name or a pointer variable?', rootCause: 'a++ tries to change the array name. An array is storage, not a variable holding an address, so it cannot be incremented: gcc reports "lvalue required as increment operand" on line 8.', fix: 'Walk with a pointer: int *p = a; then sum += *p; p++; (or simply sum += a[i];). It prints sum = 50.' },
    quiz: [
      { q: 'int a[10]; in main, sizeof a is…', options: ['40', '8', '10', '4'], answer: 0, explain: 'sizeof is an exception to decay: it measures the whole array, 10 × 4 bytes.' },
      { q: 'int a[4]; int *p = a; Which line does NOT compile?', options: ['a = p;', 'p = a + 1;', 'p++;', 'int x = p[3];'], answer: 0, explain: 'An array cannot be assigned to. The pointer can be assigned, moved and indexed.' },
      { q: 'What does this print?', code: `int a[4] = {1, 2, 3, 4};\nint *p = a + 1;\nprintf("%d %d\\n", p[1], *(a + 3));`, options: ['3 4', '2 4', '2 3', '3 3'], answer: 0, explain: 'p points at a[1], so p[1] is a[2] = 3. *(a + 3) is a[3] = 4.' },
      { q: 'For int a[4], how many bytes apart are &a and &a + 1?', options: ['16', '4', '1', '8'], answer: 0, explain: '&a points to the whole 16-byte array, so + 1 moves past all of it.' },
    ],
    practical: { task: 'Add a second p++; before the "after p++" printf and run. What number does that line print?', accept: ['15'], hint: 'Each p++ moves one int forward from a[0].', explain: 'Two steps from a[0] reach a[2], which holds 15.' },
  }),

  L({
    id: 'm5-arrays.2', title: 'Array parameters',
    summary: 'A parameter written as an array is really a pointer, so the length must be passed separately.',
    prerequisites: ['m5-arrays.1'],
    intro: [
      'Pass an array to a function and it decays like anywhere else: the function receives a pointer to the first element. **The array is not copied.**',
      'Writing the parameter as an array does not change that. The compiler adjusts every **array parameter**: `long sum(int a[], int n)` is exactly `long sum(int *a, int n)`, and even `int a[10]` in a parameter list means `int *a`. Inside the function, a is an 8-byte pointer and the array\'s length is gone.',
      'So C functions take the length as a separate argument. Work out the count where the real array is visible, with the **element count idiom** `sizeof a / sizeof a[0]`, and pass it in. Because no copy is made, a function that writes `a[i] = ...` changes the caller\'s array.',
    ],
    terms: [
      { term: 'Array parameter', meaning: 'A parameter written as T a[]: the compiler adjusts it to T *a.' },
      { term: 'Element count idiom', meaning: 'sizeof a / sizeof a[0]: only valid where a is a real array, not a pointer.' },
    ],
    program: { code: `#include <stdio.h>

// "int a[]" in a parameter list really means "int *a"
long sum(int a[], int n) {
    long s = 0;
    for (int i = 0; i < n; i++) {
        s += a[i];
    }
    return s;
}

// no copy is made: writes go to the caller's array
void scale(int *a, int n, int k) {
    for (int i = 0; i < n; i++) {
        a[i] = a[i] * k;
    }
}

int main(void) {
    int a[4] = {5, 10, 15, 20};
    int n = sizeof a / sizeof a[0];    // count where the real array is visible
    printf("n = %d, sum = %ld\\n", n, sum(a, n));
    scale(a, n, 2);
    printf("after scale: a[0] = %d, sum = %ld\\n", a[0], sum(a, n));
    printf("first two: sum = %ld\\n", sum(a, 2));
    return 0;
}
`, note: 'main counts the elements (4) where a is still a real array, and passes that count. Step into sum: a there is a pointer to main\'s a[0], not a copy. scale writes through the same kind of pointer, so main\'s array doubles. Passing 2 as n makes sum look at only the first two elements: the function trusts the count it is given.' },
    internals: [
      '**Adjust.** The adjustment happens in the declaration: for a parameter, int a[], int a[10] and int *a are the same type. The 10 is ignored, so gcc cannot check it, and sizeof a inside the function is 8 on x86-64. gcc warns about that with -Wsizeof-array-argument (on by default).',
      '**Pass.** Passing a pointer is cheap: 8 bytes in a register (RDI, RSI, ... in the System V ABI), however big the array is.',
      '**Keep the size.** Details (optional): C99 allows int a[static 4] in a parameter, a promise that the caller passes at least 4 elements, which gcc can check at call sites. To keep a fixed size in the type, pass a pointer to the whole array: void f(int (*arr)[4]), called as f(&a).',
    ],
    experiments: [
      'Example 1: change `long sum(int a[], int n)` to `long sum(int *a, int n)`. Nothing else changes: the two declarations mean the same thing.',
      'Example 2: in `void f(int a[10])`, `sizeof a` is 8 on x86-64 Linux with gcc, not 40. The parameter is a pointer, and gcc warns that sizeof "will return size of \'int *\'".',
      'Example 3: `void zero_first(int a[]) { a[0] = 0; }` called as `zero_first(v);` changes v[0] in the caller, because the function received the address of v[0], not a copy.',
    ],
    debug: { brief: 'The average should be over 6 readings (25), but the program says 2 readings with an average of 21.', code: `#include <stdio.h>

int count(int a[]) {
    return sizeof(a) / sizeof(a[0]);     // "number of elements"
}

int main(void) {
    int temps[6] = {20, 22, 24, 26, 28, 30};
    int n = count(temps);
    int sum = 0;
    for (int i = 0; i < n; i++) {
        sum += temps[i];
    }
    printf("average of %d readings = %d\\n", n, sum / n);
    return 0;
}
`, hint: 'What is sizeof(a) when a is a parameter?', rootCause: 'Inside count, a is an int *, so sizeof(a) / sizeof(a[0]) is 8 / 4 = 2 on x86-64 Linux, whatever array was passed. The loop sums only 20 and 22. gcc warns "\'sizeof\' on array function parameter \'a\' will return size of \'int *\'".', fix: 'Count where the real array is visible: int n = sizeof temps / sizeof temps[0]; and pass n to any function that needs it.' },
    quiz: [
      { q: 'void f(int a[10]) { ... sizeof a ... } gives, on x86-64 Linux with gcc…', options: ['8', '40', '10', 'A compile error'], answer: 0, explain: 'The parameter is adjusted to int *, and a pointer is 8 bytes.' },
      { q: 'A function receives an array as int *a and does a[0] = 9;. What happens to the caller\'s array?', options: ['Its first element becomes 9', 'Nothing: the function changed a copy', 'It does not compile', 'Only a[0] of a local copy changes'], answer: 0, explain: 'No copy of the array is made: a points at the caller\'s first element.' },
      { q: 'Why do C functions that take arrays usually take a length too?', options: ['The parameter is a pointer, so the array\'s length is lost', 'C forbids sizeof inside functions', 'Arrays are copied and the copy has no length', 'The length makes the call faster'], answer: 0, explain: 'Only an address arrives in the function; the count must be passed separately.' },
    ],
    practical: { task: 'Change the last call to sum(a, 3) and run. What does the last line print?', accept: ['first two: sum = 60', 'first two: sum=60', '60'], hint: 'After scale the array is {10, 20, 30, 40}.', explain: '10 + 20 + 30 = 60. sum adds exactly as many elements as n says (the label is left over from before).' },
  }),
];
