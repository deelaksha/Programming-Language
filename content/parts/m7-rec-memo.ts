import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

const c = String.raw; // C source below is written exactly as the learner sees it

// m7-rec-memo split into 2 one-idea lessons (CURRICULUM_RESTRUCTURING.md, section 9).
export const parts: Lesson[] = [
  L({
    id: 'm7-rec-memo.1', title: 'Memoization',
    summary: 'Write each answer down the first time you compute it. The Fibonacci call tree collapses to a chain.',
    prerequisites: ['m7-rec-tree', 'm3-arrays'],
    intro: [
      'Plain recursive fib is slow for one reason: it solves the same subproblems over and over. fib(12) computes fib(2) 89 separate times. The fix is a notebook. The first time you compute fib(k), **write the answer down**; the next time, read it instead of recomputing. That is **memoization**, and the notebook is the **memo / cache**.',
      'For small integer inputs, a memo in C is just an array: `memo[k]` holds fib(k), or -1 meaning "not known yet". -1 is never a real Fibonacci number, so it is a safe **sentinel value**. The function checks the memo first; on a miss it computes the answer, stores it, and returns it.',
      'Watch the call tree. fib_memo(n) calls fib_memo(n - 1), which runs all the way down the left edge, filling memo[1], memo[2], ... on the way back. When fib_memo(n) then asks for fib_memo(n - 2), the answer is already there: a **cache hit**, returned with no further calls. The tree collapses to a chain plus one cache hit per level.',
      'This only works for a **pure function**: one whose result depends only on its arguments. **Same argument, same answer, every time**, or the memo returns stale results.',
    ],
    terms: [
      { term: 'Memoization', meaning: 'Store each computed result, so a later call with the same argument returns it immediately.' },
      { term: 'Memo / cache', meaning: 'The table of remembered results, here an array indexed by n.' },
      { term: 'Sentinel value', meaning: 'A special value (here -1) that means "not computed yet" and can never be a real answer.' },
      { term: 'Cache hit', meaning: 'A call whose answer is already in the memo, so it returns without recursing.' },
      { term: 'Pure function', meaning: 'Its result depends only on its arguments, so its results can safely be remembered.' },
    ],
    program: {
      code: c`#include <stdio.h>

int memo[21];                       // memo[n] = fib(n), or -1 if not known yet
int plain_calls = 0, memo_calls = 0;

int fib(int n) {                    // plain tree recursion, no memo
    plain_calls++;
    return n < 2 ? n : fib(n - 1) + fib(n - 2);
}

int fib_memo(int n) {
    memo_calls++;
    if (memo[n] == -1)              // not known yet: compute it once and write it down
        memo[n] = n < 2 ? n : fib_memo(n - 1) + fib_memo(n - 2);
    return memo[n];                 // known: a cache hit, no further calls
}

int main(void) {
    int a = fib(12);
    printf("fib(12) = %d after %d calls\n", a, plain_calls);
    for (int i = 0; i < 21; i++) memo[i] = -1;
    int b = fib_memo(20);
    printf("fib_memo(20) = %d after %d calls\n", b, memo_calls);
    return 0;
}
`,
      note: 'The two counters show the cost instead of a timer. Plain fib(12) makes 465 calls; fib_memo(20), a bigger input, makes only 39 (plain fib(20) would make 21,891, too many to step here). Step into fib_memo and watch memo[] in the Globals panel: it fills from memo[1] and memo[0] upward, and every second call returns at once from the if.',
    },
    internals: [
      '**Count calls.** With an empty memo, fib_memo(n) makes exactly 2n - 1 calls for n >= 1: n calls down the left edge (n, n-1, ..., 1) plus n - 1 cache hits, one for each right child. fib_memo(20) makes 39. Plain fib(n) makes 2·fib(n + 1) - 1 calls, which grows exponentially: 465 for n = 12, 331,160,281 for n = 40.',
      '**Depth.** The depth does not change. fib_memo(20) still has 20 fib_memo frames on the stack at its deepest point, because the first call goes all the way down before anything is cached. **Memoization fixes the time, not the depth.**',
      '**Storage.** The memo must be a global, a static, or passed in as a pointer, so that it outlives each call and is shared by all of them. A local array inside fib_memo would be a fresh, uninitialized copy in every frame and would remember nothing.',
      '**When it applies.** Memoization needs a **pure** function with **overlapping subproblems**: the same argument must always give the same answer, and the same argument must come up more than once. This top-down approach (recursion plus a memo) is the first form of **dynamic programming**.',
    ],
    experiments: [
      'Example 1: fib_memo(5) on an empty memo. The calls go 5, 4, 3, 2, 1 down the left edge (fib_memo(1) stores 1). fib_memo(2) then calls fib_memo(0), which stores 0, and stores memo[2] = 1. Back in fib_memo(3), the call fib_memo(1) is a cache hit. The same happens for fib_memo(2) inside fib_memo(4) and fib_memo(3) inside fib_memo(5). Total: 5 + 4 = 9 calls, 2·5 - 1.',
      'Example 2: call fib_memo(20) a second time, after the first call has filled the memo. memo[20] is no longer -1, so the very first check is a cache hit: 1 call, answer 6765.',
      'Example 3: fill the memo for 0..12 with fib_memo(12) (23 calls), then call fib_memo(20). It walks down from 20 to 13 (8 calls). fib_memo(13) gets two cache hits, for 12 and 11, and each of 14..20 gets one cache hit for its n - 2. Total 8 + 2 + 7 = 17 calls: each new n costs only 2 calls.',
      'In the program, swap the two calls to `fib_memo(n - 2) + fib_memo(n - 1)`. Predict whether the number of calls changes, then run it.',
    ],
    debug: {
      brief: 'This "memoized" Fibonacci gives the right answer, but it makes exactly as many calls as the slow version. Step through it and watch memo[].',
      code: c`#include <stdio.h>

int memo[9];
int calls = 0;

int fib_memo(int n) {
    calls++;
    if (memo[n] != -1) return memo[n];
    int r = n < 2 ? n : fib_memo(n - 1) + fib_memo(n - 2);
    return r;
}

int main(void) {
    for (int i = 0; i < 9; i++) memo[i] = -1;
    int f = fib_memo(8);
    printf("fib(8) = %d after %d calls\n", f, calls);
    return 0;
}
`,
      hint: 'Does any element of memo[] ever change from -1?',
      rootCause: 'The function checks the memo but never writes to it, so every check misses and the whole exponential tree is still computed: 67 calls, which is 2·fib(9) - 1, exactly the plain count.',
      fix: 'Store the result before returning: `memo[n] = r; return r;`. Then fib_memo(8) makes 2 × 8 - 1 = 15 calls.',
    },
    quiz: [
      { q: 'With an empty memo (all -1), how many calls (including the first) does fib_memo(10) make?', code: c`int fib_memo(int n) {
    if (memo[n] == -1)
        memo[n] = n < 2 ? n : fib_memo(n - 1) + fib_memo(n - 2);
    return memo[n];
}`, options: ['19', '177', '10', '11'], answer: 0, explain: '10 calls down the left edge plus 9 cache hits: 2n - 1 = 19. Plain fib(10) makes 177.' },
      { q: 'What is the maximum number of fib_memo frames on the stack during fib_memo(20) on an empty memo?', options: ['20', '2', '39', '1'], answer: 0, explain: 'The first call goes all the way down the left edge, 20, 19, ..., 1, before anything is cached. Memoization reduces the number of calls, not the depth.' },
      { q: 'In the program, main calls fib_memo(20) once more after the first call. How many calls does the second one make?', options: ['1', '39', '20', '0'], answer: 0, explain: 'memo[20] is already filled, so the first check is a cache hit and the function returns at once.' },
      { q: 'Which function can NOT safely be memoized by its argument n?', options: ['int f(int n) { return n + clicks; } where the global clicks keeps changing', 'int sq(int n) { return n * n; }', 'fib(n)', 'fact(n), the factorial'], answer: 0, explain: 'f is not pure: the same n can give different answers as clicks changes, so a remembered answer can be stale. The other three depend only on n.' },
    ],
    practical: { task: 'Without running it: on an empty memo, how many calls does fib_memo(15) make? Then check by changing fib_memo(20) to fib_memo(15) in the program.', accept: ['29', '29 calls'], hint: '2n - 1.', explain: '15 calls down the left edge plus 14 cache hits: 29.' },
  }),

  L({
    id: 'm7-rec-memo.2', title: 'Bottom-up table',
    summary: 'Fill the table with a loop, from the smallest subproblem upward. Same O(n) work, no recursion at all.',
    prerequisites: ['m7-rec-memo.1'],
    intro: [
      '**Dynamic programming (DP)** solves a problem by combining stored answers to smaller, overlapping subproblems. Memoization is the **top-down** form: it starts from the big problem and lets the recursion find the small ones. It still recurses.',
      '**Bottom-up** DP turns this around. You already know which subproblems fib(n) needs: fib(0), fib(1), ..., fib(n - 1). So fill a **DP table** in that order with a loop: `t[0] = 0; t[1] = 1;` then `t[i] = t[i - 1] + t[i - 2]` for i = 2 up to n.',
      'The order is the whole trick: **when the loop reaches t[i], every entry it needs is already filled**. Nothing is computed twice, nothing is read before it exists, and there are no recursive calls, so the stack never grows.',
      'Often you do not even need the whole table. Each Fibonacci entry uses only the two before it, so two variables are enough: keep the last two values and slide them forward on every step.',
    ],
    terms: [
      { term: 'Dynamic programming (DP)', meaning: 'Solve a problem by combining stored answers to smaller, overlapping subproblems.' },
      { term: 'Top-down', meaning: 'Recursion with a memo: subproblems are solved on demand, starting from the big one.' },
      { term: 'Bottom-up', meaning: 'A loop fills the table from the smallest subproblem upward, with no recursion.' },
      { term: 'DP table', meaning: 'The array of subproblem answers; entry i holds the answer for input i.' },
    ],
    program: {
      code: c`#include <stdio.h>

#define N 41

int main(void) {
    int t[N];                           // t[i] will hold fib(i)
    int steps = 0;
    t[0] = 0;                           // the two smallest subproblems
    t[1] = 1;
    for (int i = 2; i < N; i++) {       // each entry from the two before it
        t[i] = t[i - 1] + t[i - 2];
        steps++;
    }
    for (int i = 0; i <= 10; i++) printf("%d ", t[i]);
    printf("\n");
    printf("fib(40) = %d after %d loop steps\n", t[40], steps);
    int a = 0, b = 1;                   // keep only the last two values
    for (int i = 0; i < 40; i++) {
        int next = a + b;
        a = b;
        b = next;
    }
    printf("two variables: fib(40) = %d\n", a);
    return 0;
}
`,
      note: 'Step the first loop and watch t[] fill left to right in the Variables panel: each new entry is the sum of the two to its left. fib(40) costs 39 loop steps, where the memo version made 79 calls and plain recursion 331,160,281. The second loop gets the same answer with only a and b: after i steps, a holds fib(i).',
    },
    internals: [
      '**Stack.** Bottom-up DP does the same O(n) work as the memo version but uses one stack frame instead of n. There is no recursion to overflow the stack, and no call overhead per entry.',
      '**Memory.** The table costs O(n) memory. Because each entry only needs the two before it, the two-variable loop computes the same answer in O(1) memory. Many DP problems allow this saving: keep only the rows or entries the next step still reads.',
      '**Overflow.** fib(46) = 1,836,311,903 is the largest Fibonacci number that fits in a 32-bit int. Computing fib(47) in an int overflows, which is undefined behaviour. Real DP code picks an integer type wide enough for the answer, such as `long long` or `uint64_t`.',
      '**Order.** The hard part of bottom-up DP is finding an order in which every entry\'s inputs are ready before the entry itself. For fib it is simply increasing i; for a 2-D table it is often row by row, left to right.',
    ],
    experiments: [
      'Example 1: fill a table for fib(6). t[0] = 0, t[1] = 1, then t[2] = 1, t[3] = 2, t[4] = 3, t[5] = 5, t[6] = 8. Five loop steps, one per entry from 2 to 6, and every right-hand side reads entries that already exist.',
      'Example 2: the two-variable loop for fib(5). Start with a = 0, b = 1. Each step sets (a, b) to (b, a + b): (1, 1), (1, 2), (2, 3), (3, 5), (5, 8). After 5 steps a = 5 = fib(5).',
      'Example 3: grid paths. The number of routes from the top-left corner to cell (r, c), moving only right or down, is p[r][c] = p[r - 1][c] + p[r][c - 1], with 1 everywhere in row 0 and column 0. Filling a 3 × 3 table row by row gives p[1][1] = 2, p[1][2] = 3, p[2][1] = 3 and p[2][2] = 6.',
      'In the program, change the first print loop to `i <= 15` and check the last number against the memo version from the previous part.',
    ],
    debug: {
      brief: 'This bottom-up Fibonacci should print fib(10) = 55, but it prints a number that cannot be trusted (it can differ between compilers and runs). Step it and look at which entries of t are filled.',
      code: c`#include <stdio.h>

int fib_table(int n) {
    int t[20];
    t[0] = 0;
    t[1] = 1;
    for (int i = 2; i < n; i++) t[i] = t[i - 1] + t[i - 2];
    return t[n];
}

int main(void) {
    printf("fib(10) = %d\n", fib_table(10));
    return 0;
}
`,
      hint: 'What is the last value of i for which the loop body runs?',
      rootCause: 'The loop stops at i = n - 1, so t[n] is never written. t is a local array, so t[10] holds an indeterminate value, and returning it is a bug: the output is whatever bytes were left in that memory.',
      fix: 'Fill up to and including n: `for (int i = 2; i <= n; i++)`. Then t[10] = 55 is computed before it is returned.',
    },
    quiz: [
      { q: 'After the first loop of the program, what does t[6] hold?', options: ['8', '5', '13', '6'], answer: 0, explain: 't[0..6] = 0 1 1 2 3 5 8.' },
      { q: 'How many stack frames does the bottom-up loop need to compute fib(n), however large n is?', options: ['One (the function that runs the loop)', 'n', '2n - 1', 'About log₂(n)'], answer: 0, explain: 'There are no recursive calls: the loop runs inside a single frame.' },
      { q: 'With p[r][c] = p[r - 1][c] + p[r][c - 1] and 1 in row 0 and column 0, what is p[2][2]?', options: ['6', '4', '9', '3'], answer: 0, explain: 'p[1][1] = 2, p[1][2] = p[2][1] = 3, so p[2][2] = 3 + 3 = 6.' },
      { q: 'What does this print?', code: c`int a = 0, b = 1;
for (int i = 0; i < 7; i++) {
    int next = a + b;
    a = b;
    b = next;
}
printf("%d\n", a);`, options: ['13', '8', '21', '7'], answer: 0, explain: 'After i steps a holds fib(i), so after 7 steps a = fib(7) = 13.' },
    ],
    practical: { task: 'Change the first print loop in the program to `i <= 12` and run. What is the last number on the first line of output?', accept: ['144'], hint: 'It is t[12], fib(12).', explain: 't[11] = 89 and t[10] = 55 add up to t[12] = 144.' },
  }),
];
