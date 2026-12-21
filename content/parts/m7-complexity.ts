import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 7, status: 'ready' });

// m7-complexity split into two one-idea lessons: counting the steps an operation takes, then how that
// count grows with n (Big-O). Every count is computed by the program in a variable; nothing is timed.
export const parts: Lesson[] = [
  L({
    id: 'm7-complexity.1', title: 'Count operations',
    summary: 'Measure the cost of an operation by counting its basic steps, such as comparisons, as a function of the input size n.',
    prerequisites: ['m3-arrays', 'm3-for', 'm3-functions'],
    intro: [
      'A **data structure** is a way of arranging data in memory together with the operations you do on it: insert, remove, search, visit everything. An array, a linked list and a tree can all hold the same ten numbers. They differ in how much work each operation costs. To choose between them, we need a way to measure that work.',
      'We do not time programs with a stopwatch: timings change with the CPU, the compiler and whatever else the machine is doing. Instead we **count the basic steps** an operation makes, such as comparisons or element copies, and write the count in terms of **n**, the number of elements. A counter variable that is incremented at the step we care about turns this into something a program can print.',
      'The count often depends on the input, not only on n. Linear search (check a[0], a[1], a[2] … until the key is found) makes 1 comparison when the key is first: the **best case**. When the key is missing it must check all n elements: the **worst case**. Engineers usually quote the worst case, because it is a guarantee.',
    ],
    terms: [
      { term: 'Data structure', meaning: 'A layout of data in memory plus the operations defined on it.' },
      { term: 'n', meaning: 'The size of the input: the number of elements the operation works on.' },
      { term: 'Basic step', meaning: 'The operation we count, such as one comparison with the key or one element copy.' },
      { term: 'Linear search', meaning: 'Check the elements one by one from the start until the key is found.' },
      { term: 'Best / worst case', meaning: 'The cost on the luckiest input and on the unluckiest input of the same size n.' },
    ],
    program: { code: `#include <stdio.h>

// Linear search that adds one to *count for every comparison with the key.
int find(const int a[], int n, int key, int *count) {
    for (int i = 0; i < n; i++) {
        (*count)++;
        if (a[i] == key) return i;
    }
    return -1;
}

int main(void) {
    int a[8] = {4, 9, 2, 7, 5, 1, 8, 3};
    int keys[3] = {4, 5, 6};
    for (int k = 0; k < 3; k++) {
        int count = 0;
        int at = find(a, 8, keys[k], &count);
        printf("key %d: index %d after %d comparisons\\n", keys[k], at, count);
    }
    int steps = 0;
    for (int i = 0; i < 8; i++)
        for (int j = 0; j < 8; j++) steps++;   // the inner line runs 8 * 8 times
    printf("nested loops, n=8: %d steps\\n", steps);
    return 0;
}
`, note: 'find receives the address of count, so each (*count)++ adds one to main\'s counter. Watch count for the three keys: 4 is first (1 comparison, the best case), 5 is in the middle (5), and 6 is missing (8, the worst case: every element was checked). The nested loops count every pair (i, j): 64 steps for n = 8.' },
    internals: [
      'The counter is the measurement: it is incremented at exactly the step we chose to count, so the program reports the same number on every machine and every run. A stopwatch would not.',
      'For a missing key, linear search must compare every element, because any unchecked element might be the key. That is why its worst case is exactly n comparisons.',
      'A loop over n elements runs its body n times. Two nested loops over n run the inner body n × n times. Counting the work in code mostly means counting how many times each loop body runs.',
    ],
    experiments: [
      'Example 1: searching `{4, 9, 2, 7, 5, 1, 8, 3}` for 4 takes 1 comparison: 4 is a[0]. This is the best case of linear search.',
      'Example 2: searching the same array for 6 takes 8 comparisons and returns -1. The key is missing, so every element had to be checked: the worst case, n comparisons.',
      'Example 3: `for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) steps++;` leaves steps at 16. The inner line runs 4 times for each of the 4 values of i.',
      'In the program, change the inner loop to `for (int j = i + 1; j < 8; j++)` and predict steps before running: 7 + 6 + … + 0 = 28.',
    ],
    debug: {
      brief: 'The program should print `comparisons: 8` for the missing key, but it prints `comparisons: 0`.',
      code: `#include <stdio.h>

int find(const int a[], int n, int key, int count) {
    for (int i = 0; i < n; i++) {
        count++;
        if (a[i] == key) return i;
    }
    return -1;
}

int main(void) {
    int a[8] = {4, 9, 2, 7, 5, 1, 8, 3};
    int count = 0;
    find(a, 8, 6, count);
    printf("comparisons: %d\\n", count);
    return 0;
}
`,
      hint: 'find receives count as a plain int. Which variable does count++ change?',
      rootCause: 'C passes arguments by value: find gets its own copy of count, and count++ increments that copy. main\'s count is never touched and stays 0.',
      fix: 'Pass the address and increment through it: `int find(const int a[], int n, int key, int *count)` with `(*count)++;`, called as `find(a, 8, 6, &count);`.',
    },
    quiz: [
      { q: 'Linear search on an unsorted array of 1000 elements, and the key is NOT in the array. How many comparisons with the key?', options: ['10', '500', '1000', '1 000 000'], answer: 2, explain: 'To be sure the key is missing, every element must be checked once: n comparisons. That is the worst case.' },
      { q: 'How many times does steps++ run?', code: `int steps = 0;
for (int i = 0; i < 5; i++)
    for (int j = 0; j < 3; j++)
        steps++;`, options: ['15', '8', '25', '9'], answer: 0, explain: 'The inner loop runs 3 times for each of the 5 values of i: 5 × 3 = 15.' },
      { q: 'How many times does count++ run when n = 8?', code: `int count = 0;
for (int i = 0; i < n; i++)
    for (int j = i + 1; j < n; j++)
        count++;`, options: ['64', '28', '36', '8'], answer: 1, explain: 'For i = 0 the inner loop runs 7 times, then 6, 5, … 0: 7 + 6 + 5 + 4 + 3 + 2 + 1 + 0 = 28 = n(n-1)/2.' },
      { q: 'Why do we count steps instead of measuring time with a clock?', options: ['The count is the same on every machine and every run; a timing is not', 'C has no way to read the time', 'Counting is always faster than the program itself', 'Timings are always zero for small n'], answer: 0, explain: 'A timing depends on the CPU, the compiler and the machine\'s load. A step count depends only on the algorithm and the input.' },
    ],
    practical: { task: 'In the program, change the third key from 6 to 3 and run. How many comparisons does the third line report?', accept: ['8'], hint: '3 is the last element of the array.', explain: '3 is a[7], so linear search compares all 8 elements before finding it. Finding the last element costs as much as a missing key.' },
  }),

  L({
    id: 'm7-complexity.2', title: 'Growth rates',
    summary: 'Big-O keeps only how fast the step count grows with n: O(1), O(log n), O(n), O(n log n) and O(n²).',
    prerequisites: ['m7-complexity.1'],
    intro: [
      'A step count like 3n + 5 depends on details: what you count, how you write the loop. What matters for large inputs is how the count **grows** when n grows. **Big-O notation** keeps only the term that dominates and drops constant factors: 3n + 5 is **O(n)**, n²/2 + n is **O(n²)**.',
      'The common classes, from cheapest to most expensive: **O(1)** constant (the same work for any n, like reading a[i]), **O(log n)** logarithmic (halve the problem at each step), **O(n)** linear (look at each element once), **O(n log n)** (good sorting algorithms) and **O(n²)** quadratic (every element against every other). For n = 1024 these are roughly 1, 10, 1024, 10 240 and 1 048 576 steps.',
      '**Binary search** shows O(log n). On a **sorted** array it compares the key with the middle element and keeps only the half that can still contain it. Each comparison halves the range, so 1024 elements need at most 11 comparisons, where linear search may need 1024. **log₂ n** is the number of times n can be halved before it reaches 1: log₂ 1024 = 10.',
    ],
    terms: [
      { term: 'Big-O, O(f(n))', meaning: 'An upper bound on how the step count grows with n, ignoring constant factors and smaller terms.' },
      { term: 'log₂ n', meaning: 'How many times n can be halved before it reaches 1. log₂ 1024 = 10.' },
      { term: 'Binary search', meaning: 'On sorted data, compare with the middle and keep only the half that can hold the key: O(log n).' },
      { term: 'Dominant term', meaning: 'The part of a step count that grows fastest, such as n² in n² + n.' },
    ],
    program: { code: `#include <stdio.h>

int main(void) {
    printf("n   log  n    n*n\\n");
    for (int n = 4; n <= 16; n *= 2) {
        int halving = 0, linear = 0, nested = 0;
        for (int m = n; m > 1; m /= 2) halving++;   // halve until 1: log2 n
        for (int i = 0; i < n; i++) linear++;        // once per element: n
        for (int i = 0; i < n; i++)
            for (int j = 0; j < n; j++) nested++;    // every pair: n * n
        printf("%-3d %-4d %-4d %d\\n", n, halving, linear, nested);
    }
    return 0;
}
`, note: 'Each row doubles n. Read the three counters down the columns: the halving loop gains just 1 step per row (2, 3, 4), the single loop doubles (4, 8, 16), and the nested loops quadruple (16, 64, 256). That difference in growth is what O(log n), O(n) and O(n²) describe.' },
    internals: [
      'Why binary search is O(log n): after k comparisons at most n / 2ᵏ candidates remain, and the search ends when none remain. So k is about log₂ n: at most 5 comparisons for 16 sorted elements, at most 11 for 1024.',
      'Rules of thumb for reading code: a loop over n elements is O(n); two nested loops over n are O(n²); a loop that halves (or doubles) a variable each time is O(log n); sequential blocks add, and the biggest term wins: O(n) + O(n²) = O(n²).',
      'Big-O hides constants, and constants still matter for small n. A linear scan of 16 ints in an array can beat a cleverer structure, because the elements are contiguous and the CPU reads them quickly. Big-O tells you who wins when n becomes large.',
      'Details (optional): binary search computes the middle as `mid = lo + (hi - lo) / 2`, not `(lo + hi) / 2`. On very large arrays lo + hi can overflow an int, which is undefined behaviour; the subtraction form never exceeds hi.',
    ],
    experiments: [
      'Example 1: 3n + 5 steps is O(n). Doubling n from 1000 to 2000 takes the count from 3005 to 6005: about double, which is what linear growth means. The 3 and the 5 do not change the class.',
      'Example 2: binary search for 55 in the sorted array `{3, 7, 11, 15, 19, 23, 27, 31, 35, 39, 43, 47, 51, 55, 59, 63}` compares with a[7] = 31, a[11] = 47 and a[13] = 55: 3 comparisons. Linear search needs 14 for the same key.',
      'Example 3: a function that loops once over n elements and then runs two nested loops over n makes n + n² steps. For n = 100 that is 100 + 10 000: the n² term dominates, so the function is O(n²).',
      'Before running, predict the row the program would print for n = 32 if the loop went one step further: 5, 32 and 1024.',
    ],
    debug: {
      brief: 'This binary search finds 12, but reports -1 for 56 and for 2, which are both in the array. Step the search for 56 and watch lo and hi.',
      code: `#include <stdio.h>

int binary_search(const int a[], int n, int key) {
    int lo = 0, hi = n - 1;
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        if (a[mid] == key) {
            return mid;
        } else if (a[mid] < key) {
            lo = mid + 1;
        } else {
            hi = mid - 1;
        }
    }
    return -1;
}

int main(void) {
    int a[8] = {2, 5, 8, 12, 16, 23, 38, 56};
    printf("12 -> %d\\n", binary_search(a, 8, 12));
    printf("56 -> %d\\n", binary_search(a, 8, 56));
    printf("2 -> %d\\n", binary_search(a, 8, 2));
    return 0;
}
`,
      hint: 'What happens when lo and hi become equal? Is that last candidate ever compared?',
      rootCause: 'The range [lo, hi] includes both ends, so when lo == hi exactly one candidate is still left. `while (lo < hi)` stops before checking it. For 56 the loop ends with lo = hi = 7 (the very element we want) and returns -1; for 2 it ends with lo = hi = 0.',
      fix: 'Use `while (lo <= hi)` when hi starts at n - 1. (The other common style uses hi = n, the exclusive end, with `while (lo < hi)` and `hi = mid`. Mixing the two styles is the classic binary-search bug.)',
    },
    quiz: [
      { q: 'The binary search in this lesson runs on a sorted array of 1024 ints. What is the maximum number of comparisons it can make?', options: ['10', '11', '512', '1024'], answer: 1, explain: 'Each comparison removes the middle element and half of the rest: 1024 → 512 → … → 1. That takes at most 11 comparisons (⌊log₂ 1024⌋ + 1).' },
      { q: 'A function first loops once over n elements, then runs two nested loops over n. What is its complexity?', options: ['O(n)', 'O(n + n²), which cannot be simplified', 'O(n²)', 'O(n³)'], answer: 2, explain: 'Sequential parts add: n + n². For large n the n² term dominates, so the function is O(n²).' },
      { q: 'How many times does steps++ run when n = 64?', code: `int steps = 0;
for (int m = n; m > 1; m /= 2)
    steps++;`, options: ['6', '64', '32', '7'], answer: 0, explain: 'm takes the values 64, 32, 16, 8, 4, 2 before reaching 1: 6 steps, which is log₂ 64. A loop that halves its variable is O(log n).' },
      { q: 'An O(n²) algorithm takes 100 steps for n = 10. Roughly how many for n = 20?', options: ['200', '400', '120', '10 000'], answer: 1, explain: 'Doubling n multiplies n² by 4: about 400 steps.' },
    ],
    practical: { task: 'Run the program, then continue the pattern without running it: what would the last column show for n = 64?', accept: ['4096'], hint: 'The last column counts n × n, and it quadruples each time n doubles: 16, 64, 256, …', explain: '64 × 64 = 4096, while the halving column would only reach 6. (The simulator stops long programs, so this one is worked out rather than run.)' },
  }),
];
