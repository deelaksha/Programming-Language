import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-rec-linear split into three parts: recursion over numbers, over arrays, and over strings.
export const parts: Lesson[] = [
  L({
    id: 'm7-rec-linear.1', title: 'Recurse over numbers',
    summary: 'Shrink a number by one (or by half) on each call until it reaches the smallest input.',
    prerequisites: ['m7-rec-model', 'm3-arrays', 'm3-strings'],
    intro: [
      '**Linear recursion** means each call makes at most **one** recursive call. The calls form a single chain, not a tree, so the number of calls equals the depth.',
      'The recipe is **shrink by one**. Ask: if someone hands me the answer for a slightly smaller input, how do I build the answer for the whole input? For 1 + 2 + … + n, it is the sum up to n − 1, plus n. So `sum_to(n) = n + sum_to(n - 1)`, and the base case is `sum_to(0) = 0`.',
      '**The base case is the smallest possible input** (n = 0, e = 0), not the smallest "interesting" one. Then the function also works when it is called with that smallest input.',
      'Sometimes you can shrink by **half** instead. That is **fast power (exponentiation by squaring)**: `power(b, e)` computes h = power(b, e / 2) once, then returns h × h, times one extra b if e is odd. It needs only about log₂(e) calls instead of e.',
    ],
    terms: [
      { term: 'Linear recursion', meaning: 'Each call makes at most one recursive call, so the calls form a single chain.' },
      { term: 'Shrink by one', meaning: 'The recursive call works on an input one smaller (n − 1).' },
      { term: 'Fast power (exponentiation by squaring)', meaning: 'Compute b^e from b^(e/2) squared, so only about log₂(e) multiplications are needed.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'power', scenarios: ['power'] }, caption: 'Step power. Each card on the call stack shows its e: 10, 5, 2, 1, 0. Watch the chain stay short because e halves, then watch the results come back up: 1, 2, 4, 32, 1024.' },
    program: { note: 'Step into sum_to(5): the n parameter goes 5, 4, 3, 2, 1, 0, and the additions happen on the way back up. Then step into power(2, 10): e goes 10, 5, 2, 1, 0, only five calls. Odd values of e take the branch with the extra * b.', code: `#include <stdio.h>

// 1 + 2 + ... + n: shrink n by one each call
int sum_to(int n) {
    if (n == 0) return 0;                   // smallest input: nothing to add
    return n + sum_to(n - 1);
}

// b to the power e: halve e each call (fast power)
long power(long b, int e) {
    if (e == 0) return 1;                   // b^0 = 1
    long h = power(b, e / 2);               // solve the half-size problem once
    return e % 2 ? h * h * b : h * h;       // odd e needs one extra b
}

int main(void) {
    printf("sum_to(5) = %d\\n", sum_to(5));
    printf("power(2, 10) = %ld\\n", power(2, 10));
    printf("power(3, 5) = %ld\\n", power(3, 5));
    return 0;
}
` },
    internals: [
      '**Wind.** sum_to(n) makes n + 1 calls and reaches a depth of n + 1 frames, each holding its own n.',
      '**Cost.** Linear recursion uses O(n) stack space where a loop would use O(1). For small n that does not matter; for millions it can overflow the stack.',
      '**Halve.** power halves e, so its depth is about log₂(e) + 2. power(2, 62) needs only 7 calls (e = 62, 31, 15, 7, 3, 1, 0). The naive `b * power(b, e - 1)` needs 63 calls for the same answer.',
      '**Reuse.** In power the result of the recursive call is stored in h and used twice. Writing `power(b, e / 2) * power(b, e / 2)` would make two calls per level, turn the chain into a tree, and lose the whole speed-up.',
    ],
    experiments: [
      'Example 1: sum_to(3) = 3 + sum_to(2) = 3 + 2 + sum_to(1) = 3 + 2 + 1 + sum_to(0) = 6. Four calls: n = 3, 2, 1, 0.',
      'Example 2: power(2, 10) calls power(2, 5), power(2, 2), power(2, 1), power(2, 0). On the way back: power(2, 0) = 1; power(2, 1) = 1 × 1 × 2 = 2; power(2, 2) = 2 × 2 = 4; power(2, 5) = 4 × 4 × 2 = 32; power(2, 10) = 32 × 32 = 1024.',
      'Example 3: counting digits shrinks n by dividing it by 10: `int digits(int n) { if (n < 10) return 1; return 1 + digits(n / 10); }`. digits(507) = 1 + digits(50) = 1 + 1 + digits(5) = 3.',
      'In the lab, compare e = 16 with e = 15. Which one makes more calls, and why does the odd exponent need the extra * b?',
    ],
    debug: { brief: 'This fast power function prints 1 for every input. Trace the calls of power(2, 10) in a table: e, h, and the value returned.', code: `#include <stdio.h>

// b to the power e, halving e each time
long power(long b, int e) {
    if (e == 0) return 1;
    long h = power(b, e / 2);
    return h * h;
}

int main(void) {
    printf("power(2, 10) = %ld\\n", power(2, 10));
    printf("power(3, 4) = %ld\\n", power(3, 4));
    return 0;
}
`, hint: 'What does power(2, 1) return? Halving 1 gives 0.', rootCause: 'When e is odd, e / 2 rounds down, so h * h is b^(e−1), one factor of b short. Every exponent eventually halves down to e = 1, which returns 1 * 1 = 1 instead of b, and every level above just squares that 1.', fix: '`return e % 2 ? h * h * b : h * h;`: an odd exponent needs one extra multiplication by b.' },
    quiz: [
      { q: 'How many times is power called in total (including the first call) for power(2, 10)?', code: `long power(long b, int e) {
    if (e == 0) return 1;
    long h = power(b, e / 2);
    return e % 2 ? h * h * b : h * h;
}`, options: ['5', '11', '10', '4'], answer: 0, explain: 'e goes 10, 5, 2, 1, 0: five calls. Halving makes the chain only about log₂(e) long.' },
      { q: 'What does sum_to(4) return, and how many calls does it make?', code: `int sum_to(int n) {
    if (n == 0) return 0;
    return n + sum_to(n - 1);
}`, options: ['10, in 5 calls', '10, in 4 calls', '4, in 5 calls', '24, in 4 calls'], answer: 0, explain: '4 + 3 + 2 + 1 + 0 = 10, with n = 4, 3, 2, 1, 0: five calls.' },
      { q: 'What does digits(4096) return?', code: `int digits(int n) {
    if (n < 10) return 1;
    return 1 + digits(n / 10);
}`, options: ['4', '3', '5', '4096'], answer: 0, explain: '4096 → 409 → 40 → 4: three divisions, then the base case returns 1, so 1 + 1 + 1 + 1 = 4.' },
      { q: 'sum_to(100) with the base case n == 0: how many sum_to frames exist at the deepest point?', options: ['101', '100', '99', '1'], answer: 0, explain: 'n takes the values 100, 99, …, 1, 0: 101 calls, all alive at once when sum_to(0) runs.' },
    ],
    practical: { task: 'Change sum_to(5) to sum_to(10) and run. What number does the first line print?', accept: ['55', 'sum_to(10) = 55'], hint: '1 + 2 + … + 10.', explain: 'The chain is n = 10, 9, …, 0, and the sum built on the way back is 55.' },
  }),

  L({
    id: 'm7-rec-linear.2', title: 'Recurse over arrays',
    summary: 'A length parameter marks the part of the array still to process. Each call shrinks it by one.',
    prerequisites: ['m7-rec-linear.1'],
    intro: [
      'An array cannot shrink, but the part a call works on can. So the key design decision is the **parameters**: they tell the function which part of the array is still left. The usual choices are a **length parameter** n (work on a[0..n−1]) or **range parameters**, a pair of indexes (work on a[i..j]).',
      'With a length, "shrink by one" means: handle the last element, then recurse on the first n − 1. The sum of an array is `sum(a, n) = a[n - 1] + sum(a, n - 1)`, and the base case is the empty array: `sum(a, 0) = 0`.',
      'Some problems have no answer for an empty array. The largest element only exists when n ≥ 1, so max_of uses `n == 1` as its base case: one element is its own maximum. **Then the caller must never pass 0.**',
    ],
    terms: [
      { term: 'Length parameter', meaning: 'An n that says the call works on a[0..n−1].' },
      { term: 'Range parameters', meaning: 'Indexes such as i and j that mark which part of an array a call works on.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'sum', scenarios: ['sum'] }, caption: 'Step sum. Each card on the call stack shows its n, so you can watch the part still to process shrink by one with every call. Check that the total number of calls is the number of elements plus one.' },
    program: { note: 'Step into sum(a, 5): n goes 5, 4, 3, 2, 1, 0, and the additions happen on the way back, starting from a[0]. All the frames share the one array in main; only n is different in each. max_of stops at n == 1 instead of n == 0.', code: `#include <stdio.h>

// sum of a[0..n-1]: the last element plus the sum of the first n-1
int sum(const int a[], int n) {
    if (n == 0) return 0;                   // empty array: nothing to add
    return a[n - 1] + sum(a, n - 1);
}

// largest of a[0..n-1] (n >= 1): compare the last element with the max of the rest
int max_of(const int a[], int n) {
    if (n == 1) return a[0];                // one element: it is the largest
    int m = max_of(a, n - 1);
    return a[n - 1] > m ? a[n - 1] : m;
}

int main(void) {
    int a[] = {3, 1, 4, 1, 5};
    printf("sum = %d\\n", sum(a, 5));
    printf("max = %d\\n", max_of(a, 5));
    printf("sum of first 3 = %d\\n", sum(a, 3));
    return 0;
}
` },
    internals: [
      '**Pass.** An array parameter such as `const int a[]` is really a pointer (`const int *a`). Every frame of sum gets its own copy of that 8-byte pointer, but they all point to the same array in main\'s frame. Only n differs from frame to frame.',
      '**Evaluate.** In `a[n - 1] + sum(a, n - 1)` the C standard does not say which operand is evaluated first. It does not matter here: the addition can only happen after the call returns, so the adding is done on the way back, from a[0] upward.',
      '**Cost.** sum(a, n) makes n + 1 calls and reaches a depth of n + 1 frames: O(n) stack space, where a loop would use O(1).',
    ],
    experiments: [
      'Example 1: for a = {3, 1, 4}, sum(a, 3) = 4 + sum(a, 2) = 4 + 1 + sum(a, 1) = 4 + 1 + 3 + sum(a, 0) = 8. The last element is handled first, but the adding happens on the way back.',
      'Example 2: to shrink from the front, use an index instead: `int sum_from(const int a[], int i, int n) { if (i == n) return 0; return a[i] + sum_from(a, i + 1, n); }`. sum_from(a, 0, 5) on {3, 1, 4, 1, 5} is also 14.',
      'Example 3: counting the even elements: `if (n == 0) return 0; return (a[n - 1] % 2 == 0) + count_even(a, n - 1);`. A comparison gives 1 or 0, so for {2, 5, 8} the result is 1 + 0 + 1 = 2.',
    ],
    debug: { brief: 'sum should print 14 for {3, 1, 4, 1, 5}, but it prints 17. Step it and look at what the deepest call returns.', code: `#include <stdio.h>

// sum of a[0..n-1]
int sum(const int a[], int n) {
    if (n == 0) return a[0];
    return a[n - 1] + sum(a, n - 1);
}

int main(void) {
    int a[] = {3, 1, 4, 1, 5};
    printf("sum = %d\\n", sum(a, 5));
    return 0;
}
`, hint: 'sum(a, 0) is the sum of no elements at all. What should it be?', rootCause: 'The base case returns a[0] for the empty range. a[0] is already added by the sum(a, 1) call (as a[1 − 1]), so it is counted twice: 14 + 3 = 17. A base case must give the answer for its own input; the sum of zero elements is 0.', fix: '`if (n == 0) return 0;`' },
    quiz: [
      { q: 'With int a[] = {3, 1, 4, 1, 5}, which call adds up only 3, 1 and 4?', options: ['sum(a, 3)', 'sum(a, 2)', 'sum(a + 3, 3)', 'sum(a, 4)'], answer: 0, explain: 'sum(a, n) works on a[0..n−1], so n = 3 covers a[0], a[1], a[2].' },
      { q: 'What does f(a, 4) return?', code: `int f(const int a[], int n) {
    if (n == 0) return 0;
    return (a[n - 1] > 0) + f(a, n - 1);
}
int a[] = {3, -1, 0, 7};`, options: ['2', '3', '9', '1'], answer: 0, explain: 'It counts the positive elements: 3 and 7. 0 is not greater than 0.' },
      { q: 'sum(a, 1000) with the base case n == 0: how many sum frames exist at the deepest point?', options: ['1001', '1000', '999', '1'], answer: 0, explain: 'n takes the values 1000, 999, …, 1, 0: 1001 calls, all alive at once when sum(a, 0) runs.' },
      { q: 'Each frame of sum has a parameter a. What does it hold?', options: ['A copy of the whole array', 'A pointer to the same array in main', 'Only the element a[n − 1]', 'Nothing: a is a global'], answer: 1, explain: 'An array parameter is a pointer. Every frame has its own copy of the pointer, but all of them point to main\'s array.' },
    ],
    practical: { task: 'Change sum(a, 3) in the last printf to sum(a, 4) and run. What number does the last line print?', accept: ['9'], hint: 'a[0] + a[1] + a[2] + a[3].', explain: '3 + 1 + 4 + 1 = 9. (The label still says "first 3": only the number changed.)' },
  }),

  L({
    id: 'm7-rec-linear.3', title: 'Recurse over strings',
    summary: 'Two indexes walk toward each other to reverse a string or check a palindrome.',
    prerequisites: ['m7-rec-linear.2'],
    intro: [
      'A string is a char array, so the same ideas apply. But many string problems are **two-ended**: they look at the first and the last character together. Two indexes i and j mark the part still to process, s[i..j], and each call moves both inward.',
      '**Reversing** swaps s[i] and s[j], then reverses s[i + 1..j − 1]. A **palindrome** check compares s[i] and s[j] and, if they match, checks s[i + 1..j − 1]. **Both stop when i >= j**: zero or one character left, which is already reversed and already a palindrome.',
      'A one-ended string recursion can use the terminating `\'\\0\'` as its base case and s + 1 (the rest of the string) as the smaller problem: `len(s) = 1 + len(s + 1)`, with `len("") = 0`.',
    ],
    terms: [
      { term: 'Palindrome', meaning: 'A string that reads the same forwards and backwards, such as "level".' },
      { term: 's + 1', meaning: 'A pointer to the second character: the string without its first character.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'reverse', scenarios: ['reverse', 'palindrome'] }, caption: 'Pick reverse or palindrome. Each card shows its i/j window, so you can watch the two ends move toward each other until i >= j. Try a palindrome check that fails on the first comparison and one that fails in the middle, and compare the depth.' },
    program: { note: 'Step into rev: the indexes go (0, 4), (1, 3), (2, 2), and the third call stops because i >= j. The middle character a is never moved. In pal, "level" needs three calls; "lever" fails on the very first comparison (l against r) and returns 0 at once.', code: `#include <stdio.h>
#include <string.h>

// reverse s[i..j] in place: swap the ends, then reverse the middle
void rev(char s[], int i, int j) {
    if (i >= j) return;                     // 0 or 1 characters left
    char t = s[i];
    s[i] = s[j];
    s[j] = t;
    rev(s, i + 1, j - 1);
}

// 1 if s[i..j] reads the same both ways
int pal(const char *s, int i, int j) {
    if (i >= j) return 1;                   // met in the middle: no mismatch found
    if (s[i] != s[j]) return 0;             // ends differ: stop early
    return pal(s, i + 1, j - 1);
}

int main(void) {
    char w[] = "stack";
    rev(w, 0, (int)strlen(w) - 1);
    printf("reversed: %s\\n", w);
    printf("level: %d, lever: %d\\n", pal("level", 0, 4), pal("lever", 0, 4));
    return 0;
}
` },
    internals: [
      '**Share.** rev can change the caller\'s string because s points to main\'s array w. The characters are shared by every frame; only i and j are per frame. That is also why w must be an array (`char w[] = "stack"`) and not a pointer to a string literal, which must not be modified.',
      '**Meet.** A string of length L needs about L / 2 calls to reverse, because each call handles two characters. The `i >= j` test covers odd lengths (the indexes meet, i == j) and even lengths (they cross, i > j).',
      '**Stop early.** pal can quit at the first mismatch: it returns 0, and every caller passes that 0 straight back up with no further work.',
    ],
    experiments: [
      'Example 1: rev on "stack" swaps s[0] with s[4], giving "ktacs", then s[1] with s[3], giving "kcats". The next call has i = 2, j = 2 and stops.',
      'Example 2: pal("level", 0, 4) compares l/l, then e/e, then reaches (2, 2) and returns 1: three calls. pal("lever", 0, 4) compares l with r, finds a mismatch and returns 0 after one call.',
      'Example 3: `int len(const char *s) { if (*s == \'\\0\') return 0; return 1 + len(s + 1); }`. len("abc") calls len("bc"), len("c") and len(""), which returns 0. The result is 3, in four calls.',
    ],
    debug: { brief: 'rev should turn "abcd" into "dcba", but the program prints `reversed: dabc`. Step rev and write down i and j for every call.', code: `#include <stdio.h>
#include <string.h>

// reverse s[i..j] in place
void rev(char s[], int i, int j) {
    if (i >= j) return;
    char t = s[i];
    s[i] = s[j];
    s[j] = t;
    rev(s, i + 1, j);
}

int main(void) {
    char w[] = "abcd";
    rev(w, 0, (int)strlen(w) - 1);
    printf("reversed: %s\\n", w);
    return 0;
}
`, hint: 'After the first swap, which part of the string is still unreversed?', rootCause: 'The recursive call moves only i. j stays at 3, so the last character is swapped again in every call: the calls are (0, 3), (1, 3), (2, 3), (3, 3), and the result is a rotation, not a reversal. After swapping the ends, BOTH ends are done.', fix: '`rev(s, i + 1, j - 1);`' },
    quiz: [
      { q: 'What does p("abc") print?', code: `void p(const char *s) {
    if (*s == '\\0') return;
    p(s + 1);
    putchar(*s);
}`, options: ['cba', 'abc', 'a', 'nothing'], answer: 0, explain: 'putchar runs after the call returns, so the last character prints first. This prints the string reversed without changing it.' },
      { q: 'How many calls to pal (including the first) does pal("abca", 0, 3) make, and what does it return?', code: `int pal(const char *s, int i, int j) {
    if (i >= j) return 1;
    if (s[i] != s[j]) return 0;
    return pal(s, i + 1, j - 1);
}`, options: ['2 calls, returns 0', '4 calls, returns 0', '2 calls, returns 1', '3 calls, returns 1'], answer: 0, explain: 'pal(0, 3): a == a, so it calls pal(1, 2). There b != c, so it returns 0 without another call.' },
      { q: 'What does count_char("banana", \'a\') return?', code: `int count_char(const char *s, char c) {
    if (*s == '\\0') return 0;
    return (*s == c) + count_char(s + 1, c);
}`, options: ['3', '2', '6', '1'], answer: 0, explain: 'Each call adds 1 if its first character is c. b-a-n-a-n-a has three a.' },
      { q: 'Why does rev stop at i >= j rather than at i == j?', options: ['For even lengths the indexes cross without ever being equal', 'i == j does not compile', 'To make it faster', 'Because j can become negative for odd lengths'], answer: 0, explain: 'For "abcd" the calls are (0, 3), (1, 2), (2, 1): i and j cross. i == j would never be true and the calls would run off the ends.' },
    ],
    practical: { task: 'Run the program. What does the "reversed:" line show?', accept: ['kcats', 'reversed: kcats'], hint: 'rev swaps s[0] with s[4], then s[1] with s[3], then stops.', explain: '"stack" reversed is "kcats". Only two swaps happen; the middle character a stays in place because i == j stops the recursion.' },
  }),
];
