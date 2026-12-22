import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-arrays split into 3 one-idea lessons: create, index safely, traverse.
export const parts: Lesson[] = [
  L({
    id: 'm3-arrays.1', title: 'Create an array',
    summary: 'An array is a row of same-type values side by side in memory. Its length is fixed when you declare it.',
    prerequisites: ['m3-for'],
    intro: [
      'An **array** is a row of numbered boxes, all the same type. `int vlan[5];` reserves 5 ints in one block: 5 × 4 = 20 bytes on x86-64 Linux with gcc. Each box is an **element**. The number in the declaration is the **length**, and it never changes.',
      'The boxes are **contiguous**: each one starts right where the previous one ends. No gaps.',
      'Elements are numbered from 0. The number you write to pick one is the **index**: `vlan[0]` is the first element and `vlan[4]` the last. **The first index is 0, the last is length − 1.**',
      'Braces give starting values: `int vlan[5] = {10, 20, 30};`. **Elements you do not list become 0**, so vlan[3] and vlan[4] are 0. Leave the brackets empty, `int ports[] = {1, 2, 3, 4};`, and the compiler counts the values: length 4. `sizeof vlan` is the size in bytes; `sizeof vlan / sizeof vlan[0]` is the number of elements.',
    ],
    terms: [
      { term: 'Array', meaning: 'A fixed number of values of one type, stored side by side in memory.' },
      { term: 'Element', meaning: 'One value in an array.' },
      { term: 'Index', meaning: 'The position number of an element, starting at 0.' },
      { term: 'Length', meaning: 'The number of elements, fixed when the array is declared.' },
      { term: 'Contiguous', meaning: 'Placed next to each other in memory, with no gaps.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int vlan[5] = {10, 20, 30};   // vlan[3] and vlan[4] become 0\n    int ports[] = {1, 2, 3, 4};   // the compiler counts: length 4\n    printf("vlan[0]=%d vlan[2]=%d vlan[4]=%d\\n", vlan[0], vlan[2], vlan[4]);\n    printf("vlan bytes: %zu\\n", sizeof vlan);\n    printf("ports bytes: %zu\\n", sizeof ports);\n    printf("ports length: %zu\\n", sizeof ports / sizeof ports[0]);\n    return 0;\n}\n`, note: 'Step the first line and open the Memory tab: vlan is one block of 20 bytes, five ints in a row, with 0 in the last two. The printf lines read single elements by index, then measure each array with sizeof (a size_t, printed with %zu).' },
    internals: [
      '**Reserve.** The length must be known when the array is created. The compiler reserves one block of length × element size bytes, and that size never changes. To hold more values you need a new, larger array.',
      '**Lay out.** The elements are contiguous: the address of vlan[i] is the address of vlan plus i × sizeof(int). With 4-byte ints, each element starts 4 bytes after the previous one.',
      '**Initialize.** A local array with no initializer holds leftover bytes in every element, like any local. `= {0}` sets the first element to 0, and the unlisted rest become 0 too.',
    ],
    experiments: [
      'Example 1: `int a[4] = {5};` sets a[0] to 5 and a[1], a[2], a[3] to 0. `printf("%d %d\\n", a[0], a[3]);` prints `5 0`.',
      'Example 2: `double d[3];` then `printf("%zu\\n", sizeof d);` prints `24` on x86-64 Linux with gcc. Three doubles, 8 bytes each.',
      'Example 3: `int b[] = {7, 8, 9};` then `printf("%zu\\n", sizeof b / sizeof b[0]);` prints `3`. The compiler counted the three values.',
    ],
    debug: { brief: 'The program should print `sum: 0`, but the number it prints cannot be trusted. Step it and look at the array before the printf line.', code: `#include <stdio.h>\n\nint main(void) {\n    int scores[3];\n    int sum = scores[0] + scores[1] + scores[2];\n    printf("sum: %d\\n", sum);\n    return 0;\n}\n`, hint: 'What values were ever stored in scores?', rootCause: 'scores is a local array with no initializer, so every element is indeterminate (leftover bytes). The simulator warns that scores is read before it was given a value.', fix: 'int scores[3] = {0};' },
    quiz: [
      { q: 'After `int a[4] = {5};`, what is a[2]?', options: ['0', '5', 'Indeterminate', 'It does not compile'], answer: 0, explain: 'Elements not listed in the initializer are set to 0.' },
      { q: 'What does this print on x86-64 Linux with gcc?', code: `int v[5] = {10, 20, 30};\nprintf("%zu %zu\\n", sizeof v, sizeof v / sizeof v[0]);`, options: ['20 5', '20 3', '3 3', '5 5'], answer: 0, explain: 'The array has 5 ints (the last two are 0), 4 bytes each: 20 bytes and 5 elements. sizeof counts the declared length, not how many values were listed.' },
      { q: 'What is the index of the first element of an array?', options: ['0', '1', '-1', 'It depends on the length'], answer: 0, explain: 'C numbers elements from 0.' },
      { q: 'If &a[0] is 0x1000 and a is an int array, what is &a[3] on x86-64 Linux with gcc?', options: ['0x100c', '0x1003', '0x1006', '0x1030'], answer: 0, explain: '0x1000 + 3 × 4 = 0x100C: each int takes 4 bytes and the elements are side by side.' },
    ],
    practical: { task: 'Change the declaration to int vlan[8] = {10, 20, 30}; and run. What does the vlan bytes line print? (just the number)', accept: ['32'], hint: 'Each int is 4 bytes.', explain: '8 elements × 4 bytes = 32 bytes, however many values are listed.' },
  }),

  L({
    id: 'm3-arrays.2', title: 'Index safely',
    summary: 'Valid indexes run from 0 to length − 1. C never checks them for you.',
    prerequisites: ['m3-arrays.1'],
    intro: [
      'An element works like any variable. `buf[0] = 7;` stores 7 in the first element. `buf[i]` uses whichever element i selects. The index can be any integer expression.',
      'For an array of length n, a **valid index** is 0 to n − 1. **The last element is buf[n - 1], not buf[n].**',
      'C does **not** check indexes. `buf[n]` or a negative index is **out of bounds**: it touches memory outside the array, which is **undefined behaviour**. It may change another variable, crash, or seem to work. Writing past the end is a **buffer overflow**, a classic security bug.',
      'So guard any index that comes from a calculation or from input. A **bounds check** is one test before the access: `idx >= 0 && idx < n`.',
    ],
    terms: [
      { term: 'Valid index', meaning: 'An index from 0 to length − 1.' },
      { term: 'Out of bounds', meaning: 'An index outside 0 … length − 1.' },
      { term: 'Buffer overflow', meaning: 'Writing past the end of an array.' },
      { term: 'Bounds check', meaning: 'A test such as idx >= 0 && idx < n, done before using an index.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int buf[4] = {0};\n    int n = sizeof buf / sizeof buf[0];\n    buf[0] = 7;\n    buf[n - 1] = 9;             // last valid index is n - 1\n    int idx = 6;\n    if (idx >= 0 && idx < n) {\n        buf[idx] = 5;\n    } else {\n        printf("index %d rejected\\n", idx);\n    }\n    printf("%d %d %d %d\\n", buf[0], buf[1], buf[2], buf[3]);\n    return 0;\n}\n`, note: 'buf has 4 elements, so n is 4 and the last valid index is 3: buf[n - 1] = 9 writes the last element. idx is 6, so the bounds check fails and nothing is written outside the array. Change idx to 2 and the check passes.' },
    internals: [
      '**Compute.** buf[i] becomes "the address of buf plus i × the element size". The CPU does that sum without knowing the array\'s length, so index 4 simply lands on the 4 bytes just after the array.',
      '**Land.** What sits there depends on how the compiler laid out memory: another variable, saved data such as the return address, or a guard value called a stack canary. That is why an out-of-bounds write can change an unrelated variable, or crash much later.',
      '**No guard.** The compiled program contains no bounds check, and gcc -Wall usually gives no warning. AddressSanitizer (gcc -fsanitize=address) adds checks that stop the program with "stack-buffer-overflow" at the bad access (Module 10).',
    ],
    experiments: [
      'Example 1: `int a[3] = {1, 2, 3};` then `a[2] = 30;` then `printf("%d\\n", a[2]);` prints `30`. Index 2 is the last valid one for length 3.',
      'Example 2: `int a[3];` then `int i = 1; a[i + 1] = 4;` writes a[2]. The index expression is worked out first.',
      'Example 3: `int a[3] = {0}; a[3] = 1;` compiles, but index 3 is out of bounds. The write lands outside the array: undefined behaviour. The simulator warns at that step.',
    ],
    debug: { brief: 'Writing one element too many changes a different variable! Step and watch the Memory tab.', code: `#include <stdio.h>\n\nint main(void) {\n    int limit = 100;\n    int buf[3] = {0, 0, 0};\n    for (int i = 0; i <= 3; i++) {\n        buf[i] = 7;\n    }\n    printf("limit = %d\\n", limit);\n    return 0;\n}\n`, hint: 'How many times does the loop run, and what is the largest index it uses?', rootCause: 'i <= 3 lets i reach 3, and buf[3] is out of bounds. In the simulated stack layout it lands on limit, which becomes 7. In a real program the victim depends on the compiler\'s layout: another variable, the return address, or a stack canary.', fix: 'Use i < 3, so the largest index is 2.' },
    quiz: [
      { q: 'An array is declared `int a[6];`. What is the last valid index?', options: ['5', '6', '0', '7'], answer: 0, explain: 'Valid indexes are 0 to length − 1: 0 to 5.' },
      { q: 'What happens with `int a[3] = {0}; a[3] = 1;`?', options: ['Undefined behaviour: index 3 is outside the array', 'a[2] becomes 1', 'The array grows to 4 elements', 'gcc always stops with an error'], answer: 0, explain: 'C does not check indexes. Writing a[3] touches memory past the array, which is undefined behaviour.' },
      { q: 'Which test makes `buf[idx]` safe for an array of length n?', options: ['idx >= 0 && idx < n', 'idx <= n', 'idx > 0 && idx <= n', 'idx != n'], answer: 0, explain: 'Only indexes 0 to n − 1 are valid, so idx must be at least 0 and strictly less than n.' },
      { q: 'What does this print?', code: `int a[4] = {1, 2, 3, 4};\nint n = 4;\na[n - 1] = a[0] + 10;\nprintf("%d\\n", a[3]);`, options: ['11', '14', '4', '13'], answer: 0, explain: 'n − 1 is 3, so a[3] receives a[0] + 10 = 11.' },
    ],
    practical: { task: 'Change int idx = 6; to int idx = 2; and run. What does the program print?', accept: ['7 0 5 9', '7,0,5,9'], hint: 'Index 2 passes the bounds check.', explain: 'buf[2] now receives 5, so the elements are 7, 0, 5, 9, and no "rejected" line is printed.' },
  }),

  L({
    id: 'm3-arrays.3', title: 'Traverse an array',
    summary: 'A for loop with i from 0 while i < length visits every element exactly once.',
    prerequisites: ['m3-arrays.2'],
    intro: [
      'To **traverse** an array is to walk along the row and visit every element in order. The loop counter is the index: **for (int i = 0; i < count; i++)**. It starts at 0 and stops before count, so the last index used is count − 1.',
      'Work out count once, with `sizeof vlan / sizeof vlan[0]`, and use it in the condition. If the array\'s length changes later, the loop still visits exactly the right elements.',
      'Inside the loop, `vlan[i]` is the current element. Typical jobs: print each one, keep the largest seen so far, or add each one into a **running total**.',
    ],
    terms: [
      { term: 'Traverse', meaning: 'Visit every element of an array, usually in index order.' },
      { term: 'Running total', meaning: 'A variable that each loop pass adds the current element to.' },
    ],
    program: { code: `#include <stdio.h>\n\nint main(void) {\n    int vlan[5] = {10, 20, 30, 40};  // vlan[4] is 0\n    int count = sizeof vlan / sizeof vlan[0];\n    int total = 0;\n    for (int i = 0; i < count; i++) {\n        printf("vlan[%d] = %d\\n", i, vlan[i]);\n        total += vlan[i];\n    }\n    printf("count=%d total=%d\\n", count, total);\n    return 0;\n}\n`, note: 'count is 5, so i takes the values 0, 1, 2, 3, 4 and every element is visited once. Watch total grow by vlan[i] on each pass: 10, 30, 60, 100, and finally + 0.' },
    internals: [
      '**Count.** sizeof vlan / sizeof vlan[0] is worked out by the compiler, not while the program runs. Here it is simply 5.',
      '**Step.** On each pass the CPU computes the element\'s address as the start of the array plus i × 4. Element after element, the loop walks through memory 4 bytes at a time.',
      '**Stop.** i < count is the safe condition. i <= count would use index count, one past the end: out of bounds (m3-arrays.2).',
    ],
    experiments: [
      'Example 1: `int a[3] = {4, 5, 6}; for (int i = 0; i < 3; i++) printf("%d ", a[i]);` prints `4 5 6 `. i goes 0, 1, 2.',
      'Example 2: `for (int i = count - 1; i >= 0; i--)` walks the row backwards. With {4, 5, 6} it prints `6 5 4 `.',
      'Example 3: to find the largest element, start with `int best = a[0];`. Then, for i from 1, do `if (a[i] > best) best = a[i];`. For {3, 9, 2} best ends as 9.',
    ],
    debug: { brief: 'The program should print the largest temperature, `-2`, but it prints `0`.', code: `#include <stdio.h>\n\nint main(void) {\n    int temp[4] = {-5, -2, -9, -7};\n    int best = 0;\n    for (int i = 0; i < 4; i++) {\n        if (temp[i] > best) {\n            best = temp[i];\n        }\n    }\n    printf("max: %d\\n", best);\n    return 0;\n}\n`, hint: 'Is any element ever greater than the starting value of best?', rootCause: 'best starts at 0, and every temperature is below 0, so the if never fires and best stays 0, a value that is not even in the array.', fix: 'Start from a real element: int best = temp[0]; (the loop can then start at i = 1).' },
    quiz: [
      { q: 'What does this print?', code: `int a[5] = {1, 2, 3, 4, 5};\nint s = 0;\nfor (int i = 1; i < 5; i++) s += a[i];\nprintf("%d\\n", s);`, options: ['14', '15', '10', '9'], answer: 0, explain: 'Starting i at 1 skips a[0] (the value 1), so only 2 + 3 + 4 + 5 = 14 is added.' },
      { q: 'For `int a[8];`, which loop visits every element exactly once?', options: ['for (int i = 0; i < 8; i++)', 'for (int i = 0; i <= 8; i++)', 'for (int i = 1; i <= 8; i++)', 'for (int i = 1; i < 8; i++)'], answer: 0, explain: 'Valid indexes are 0 to 7. i <= 8 uses index 8 (out of bounds); starting at 1 skips a[0].' },
      { q: 'What does this print?', code: `int a[4] = {2, 4, 6, 8};\nfor (int i = 3; i >= 0; i -= 2) printf("%d ", a[i]);\nprintf("\\n");`, options: ['8 4', '8 6 4 2', '2 6', '6 2'], answer: 0, explain: 'i takes 3 then 1, then becomes −1 and the loop stops. a[3] is 8 and a[1] is 4.' },
    ],
    practical: { task: 'Change the initializer to {10, 20, 30, 40, 50} and run. What total is printed?', accept: ['150'], hint: '10 + 20 + 30 + 40 + 50', explain: 'Every element is now set, so the total is 150.' },
  }),
];
