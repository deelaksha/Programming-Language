import { Lesson } from '../lib/lesson-types';

// Module 7, recursion in depth: every recursion pattern, traced frame by frame.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

export const module7rec: Lesson[] = [
  L({
    id: 'm7-rec-model', title: 'How a recursive call really works', level: 'beginner',
    summary: 'A recursive call is an ordinary call: each one gets its own stack frame. Calls pile up while winding, return while unwinding, and the leap of faith lets you write them without tracing.',
    prerequisites: ['m3-recursion', 'm3-callstack'],
    intro: [
      'A **recursive function** calls itself. To the CPU, `fact` calling `fact` is the same as `main` calling `printf`. **A call is a call.** Once you see that, recursion stops being mysterious.',
      'Every recursive function has two parts. The **base case** is an input small enough to answer directly, with no further call: `if (n <= 1) return 1;`. The **recursive case** asks the same function about a **smaller** input and does a little work with the answer: `return n * fact(n - 1);`. Each call must move closer to the base case, or the calls never stop.',
      'Every call gets its own **stack frame**: a fresh block of stack memory with its own copy of the parameters, its own locals, and the **return address**, which says where to continue in the caller. While `fact(4)` runs, four variables called `n` can be alive at once, holding 4, 3, 2 and 1. They never interfere: each lives in a different frame.',
      'A recursive computation has two phases. During **winding**, calls pile up: `fact(4)` calls `fact(3)`, which calls `fact(2)`, which calls `fact(1)`. Each caller is now a **suspended call**, stopped in the middle of its expression and waiting for an answer. When the base case returns, **unwinding** begins: each suspended frame resumes where it stopped, finishes its multiplication and returns.',
      'To trace by hand, make a table with one row per call: the arguments, what it waits for, and what it returns. Fill the "returns" column from the bottom up. fact(1) returns 1; then fact(2) returns 2 × 1 = 2, fact(3) returns 3 × 2 = 6, and fact(4) returns 4 × 6 = 24.',
      'Tracing is how you **check** recursion. To **write** it, take the **leap of faith**, which is mathematical induction: assume the call on the smaller input already works. Then ask only two questions. (1) Is the base case right? (2) If `fact(n - 1)` is correct, is `n * fact(n - 1)` correct? Two yeses mean the function is correct for every n.',
    ],
    terms: [
      { term: 'Recursive function', meaning: 'A function that calls itself, directly or through other functions.' },
      { term: 'Base case', meaning: 'An input the function answers directly, without calling itself. It stops the recursion.' },
      { term: 'Recursive case', meaning: 'The branch that calls the function on a smaller input and combines the answer.' },
      { term: 'Stack frame', meaning: 'The stack memory one call uses: its parameters, locals, saved registers and return address.' },
      { term: 'Return address', meaning: 'Where execution continues in the caller after the call returns. On x86-64 the call instruction pushes it.' },
      { term: 'Winding', meaning: 'The phase where calls nest one inside another and frames pile up on the stack.' },
      { term: 'Unwinding', meaning: 'The phase where calls return one by one, frames are popped and results flow back to the callers.' },
      { term: 'Suspended call', meaning: 'A call that has made a recursive call and waits for its result before it can continue.' },
      { term: 'Leap of faith', meaning: 'Trusting that the call on the smaller input is correct (induction) instead of tracing every level.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'fact', scenarios: ['fact', 'sum', 'countdown'] }, caption: 'Step through fact(n). The left side is the call stack: a card is pushed for every call, showing n and what it is waiting for, and popped when it returns. The right side is the call tree. Watch the stack grow during winding and shrink during unwinding.' },
    program: {
      note: 'Step into each call. The Call stack panel shows fact(4), fact(3), fact(2), fact(1), each with its own n. All the "enter" lines print during winding; all the "leave" lines print during unwinding, in reverse order.',
      code: `#include <stdio.h>

int fact(int n) {
    printf("enter fact(%d)\\n", n);          // winding: printed on the way down
    if (n <= 1) {
        printf("  base case: fact(%d) returns 1\\n", n);
        return 1;                           // base case: no further call
    }
    int smaller = fact(n - 1);              // this frame is suspended here
    int result = n * smaller;               // runs only after the inner call returns
    printf("leave fact(%d): %d * %d = %d\\n", n, n, smaller, result);
    return result;                          // unwinding: the value flows back up
}

int main(void) {
    int r = fact(4);
    printf("fact(4) = %d\\n", r);
    return 0;
}
`,
    },
    internals: [
      '**Call.** On x86-64, `call fact` pushes the 8-byte return address and jumps to the start of fact. Every inner call pushes the same return address: the instruction right after the call inside fact, which goes on to do the multiplication.',
      '**Save.** The first integer argument arrives in `edi`/`rdi` (System V ABI, used on Linux). At -O0, gcc copies `n` from the register into the frame at the start of the function. The inner call overwrites the register, not the copy in the outer frame. That is why each frame has its own `n`. Only parameters and ordinary (automatic) locals are per call. Globals and `static` variables are NOT copied: one copy is shared by every frame. Remember this when you debug recursion that uses globals.',
      '**Grow.** The stack grows toward lower addresses: each new frame sits just below its caller. Only the **top** frame runs; every frame below it is suspended at its own return address. The stack depth equals the number of calls that have started but not finished.',
      '**Return.** `ret` pops the return address and jumps back. Recursion uses exactly these two instructions, `call` and `ret`. The stack pointer moves back up; the old frame\'s bytes are not erased, just left for the next call to overwrite.',
    ],
    experiments: [
      'In the lab, choose `fact` and press Next one step at a time. Say what will happen before each step. Watch the "waiting for: fact(...)" line on each suspended card.',
      'In the lab, set n to 6 and press Jump to result. Compare the max depth counter with n. Then press Reset and Play at 0.5× to watch the stack grow and shrink.',
      'In the program, change fact(4) to fact(6). Before running, write the trace table (call, waits for, returns) on paper and predict every printed line.',
      'Move the `printf("enter ...")` line below the recursive call. Predict the new output order, then run it. In which phase does the line print now?',
      'Add a local `int id = n * 10;` before the recursive call and print it in the "leave" line. Step through: each frame keeps its own id, even though deeper calls set one too.',
    ],
    debug: {
      brief: 'fact(4) prints 24 as expected, but fact(5) right after it prints 2880 instead of 120. Step through both calls and watch every variable.',
      code: `#include <stdio.h>

int result = 1;                             // running product

int fact(int n) {
    if (n <= 1) return result;
    result = result * n;
    return fact(n - 1);
}

int main(void) {
    printf("fact(4) = %d\\n", fact(4));
    printf("fact(5) = %d\\n", fact(5));
    return 0;
}
`,
      hint: 'Which variables get a fresh copy for every call, and which one is shared by every call, even across separate calls from main?',
      rootCause: '`result` is a global, so there is only one copy for the whole program. It is not reset between calls: after fact(4) it holds 24, and fact(5) multiplies 24 by 5 × 4 × 3 × 2 = 120, giving 2880. A recursive function that keeps its state in a global only works once.',
      fix: 'Keep the state in the frames: `if (n <= 1) return 1; return n * fact(n - 1);`. If you want a running product, pass it as a parameter (an accumulator, next lessons): `fact_acc(n - 1, acc * n)` with the first call `fact_acc(n, 1)`.',
    },
    quiz: [
      { q: 'What does f(4) return?', code: `int f(int n) {
    if (n == 0) return 0;
    return n + f(n - 1);
}`, options: ['10', '4', '0', '24'], answer: 0, explain: 'f(4) = 4 + f(3) = 4 + 3 + f(2) = 4 + 3 + 2 + 1 + f(0) = 10. The additions happen during unwinding.' },
      { q: 'What does f(3) print?', code: `void f(int n) {
    if (n == 0) return;
    f(n - 1);
    printf("%d ", n);
}`, options: ['1 2 3', '3 2 1', '3', '0 1 2 3'], answer: 0, explain: 'The printf comes after the call, so it runs during unwinding. The deepest call that prints is f(1), and it finishes first: 1, then f(2) prints 2, then f(3) prints 3.' },
      { q: 'While fact(5) runs (with base case n <= 1), how many fact frames are on the stack at the deepest point?', options: ['5', '4', '6', '1'], answer: 0, explain: 'fact(5), fact(4), fact(3), fact(2) and fact(1) are all alive when fact(1) runs. Counting main as well, there are 6 frames.' },
      { q: 'Use the leap of faith: assume g(n − 1) is correct. What is g(5)?', code: `int g(int n) {
    if (n == 0) return 1;
    return g(n - 1) + 2;
}`, options: ['11', '10', '7', '12'], answer: 0, explain: 'g(0) = 1 and each level adds 2, so g(n) = 2n + 1 and g(5) = 11. You do not need to trace five frames once you see the pattern.' },
      { q: 'When fact(1) returns 1 inside fact(4), where does execution continue?', options: ['In fact(2), at the multiplication 2 * (the returned value)', 'In fact(4), at the multiplication', 'In main, at the printf', 'At the first line of fact(2)'], answer: 0, explain: 'A call always returns to its own caller, at the return address just after the call instruction. The caller of fact(1) is fact(2), which then multiplies 2 by 1.' },
    ],
    practical: { task: 'Run the program. What value does fact(3) return (the result shown on its "leave" line)?', accept: ['6'], hint: 'It is 3 times what fact(2) returned.', explain: 'fact(2) returned 2, so fact(3) computes 3 * 2 = 6 and returns it to fact(4).' },
    revisitedIn: ['m7-rec-headtail', 'm7-rec-limits'],
  }),

  L({
    id: 'm7-rec-linear', title: 'Linear recursion on numbers, arrays and strings',
    summary: 'Linear recursion makes one call per call and shrinks the problem by one, or by half: sum, power, reverse and palindrome.',
    prerequisites: ['m7-rec-model', 'm3-arrays', 'm3-strings'],
    intro: [
      '**Linear recursion** means each call makes at most **one** recursive call. The calls form a single chain, not a tree, so the number of calls equals the depth.',
      'The recipe is to **shrink by one**. Ask: if someone hands me the answer for a slightly smaller input, how do I finish the job? The sum of n elements is the sum of the first n − 1, plus the last one: `sum(a, n) = a[n - 1] + sum(a, n - 1)`. The base case is the empty array: `sum(a, 0) = 0`.',
      'The key design choice is the parameters: they say which part of the data is still left. Use a length (`n`: work on a[0..n−1]) or **range parameters** (`i` and `j`: work on s[i..j]). The array never changes size. The parameters are a window that shrinks.',
      'Two-ended problems move two indexes toward each other. **Reversing** a string swaps s[i] and s[j], then reverses s[i+1..j−1]. A **palindrome** check compares s[i] and s[j] and, if they match, checks s[i+1..j−1]. Both stop when `i >= j`: zero or one character left.',
      'Some problems shrink by **half**. **Fast power (exponentiation by squaring)** computes h = power(b, e / 2) once, then returns h × h, times one extra b if e is odd. That needs about log₂(e) calls instead of e: power(2, 10) makes 5 calls (e = 10, 5, 2, 1, 0).',
      '**Make the base case the smallest possible input**: an empty array, an empty range, e = 0. Not the smallest "interesting" one. Then the function also works on empty data.',
    ],
    terms: [
      { term: 'Linear recursion', meaning: 'Each call makes at most one recursive call, so the calls form a single chain.' },
      { term: 'Shrink by one', meaning: 'The recursive call works on an input one element smaller (n − 1, or i + 1).' },
      { term: 'Range parameters', meaning: 'Indexes such as lo/hi or i/j that say which part of an array a call works on.' },
      { term: 'Palindrome', meaning: 'A string that reads the same forwards and backwards, such as "level".' },
      { term: 'Fast power (exponentiation by squaring)', meaning: 'Computing b^e as b^(e/2) squared, so only about log₂(e) multiplications are needed.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'sum', scenarios: ['sum', 'power', 'reverse', 'palindrome'] }, caption: 'Pick sum, power, reverse or palindrome. Each card on the call stack shows the current n or the i/j window, so you can watch the problem shrink with every call. The call tree is a single chain: linear recursion never branches.' },
    program: {
      note: 'Step into each function. In sum the n parameter goes 5, 4, 3, 2, 1, 0; in power e goes 10, 5, 2, 1, 0; in rev and pal the two indexes walk toward each other until i >= j.',
      code: `#include <stdio.h>
#include <string.h>

// sum of a[0..n-1]: the last element plus the sum of the first n-1
int sum(int a[], int n) {
    if (n == 0) return 0;                   // empty array: nothing to add
    return a[n - 1] + sum(a, n - 1);
}

// b to the power e, halving e each time (fast power)
long power(long b, int e) {
    if (e == 0) return 1;                   // b^0 = 1
    long h = power(b, e / 2);               // solve the half-size problem once
    return e % 2 ? h * h * b : h * h;       // odd e needs one extra b
}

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
    int a[] = {3, 1, 4, 1, 5};
    printf("sum = %d\\n", sum(a, 5));
    printf("power(2, 10) = %ld\\n", power(2, 10));
    char w[] = "stack";
    rev(w, 0, (int)strlen(w) - 1);
    printf("reversed: %s\\n", w);
    printf("level: %d, lever: %d\\n", pal("level", 0, 4), pal("lever", 0, 4));
    return 0;
}
`,
    },
    internals: [
      '**Pass.** An array parameter such as `int a[]` is really a pointer (`int *a`). Every frame of sum gets its own 8-byte copy of the pointer, but they all point to the same array in main\'s frame. That is why rev can change the caller\'s string: the characters are shared, only the indexes are per frame.',
      '**Wind.** sum(a, n) makes n + 1 calls and reaches a depth of n + 1 frames: O(n) stack space, where a loop needs O(1). For a few thousand elements that is fine; for millions it can overflow the stack (see the limits lesson).',
      '**Unwind.** In `a[n - 1] + sum(a, n - 1)` the C standard does not fix which operand is evaluated first. It does not matter: the addition can only happen after the call returns, so the adding happens during unwinding, from a[0] upward. pal can even quit after one call: for "lever" the first comparison (l against r) fails and it returns 0. A mismatch found deeper is returned the same way: each caller passes the 0 straight back up.',
      '**Halve.** power halves e, so its depth is about log₂(e) + 2. power(2, 62) needs only 7 calls (e = 62, 31, 15, 7, 3, 1, 0). The naive `b * power(b, e - 1)` needs 63 calls for the same answer.',
    ],
    experiments: [
      'In the lab, choose `sum` and try different arrays. Check that total calls is always the number of elements plus one.',
      'In the lab, choose `power` and compare e = 16 with e = 15. Which makes more calls? Why does the odd exponent need the extra `* b`?',
      'In the lab, choose `palindrome` with a word that fails on the first comparison and one that fails in the middle. Compare the max depth.',
      'In the program, make sum shrink from the front instead: `return a[i] + sum_from(a, i + 1, n);` with base case `i == n`. Does it still print 14?',
      'Write a recursive `int count_char(const char *s, char c)`: base case `*s == \'\\0\'`, smaller problem `s + 1`. Step it in the simulator.',
    ],
    debug: {
      brief: 'This fast power function prints 1 for every input. Trace the calls of power(2, 10) in a table: e, h, and the value returned.',
      code: `#include <stdio.h>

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
`,
      hint: 'What does power(2, 1) return? Halving 1 gives 0.',
      rootCause: 'When e is odd, e / 2 rounds down, so h * h is b^(e−1), one factor of b short. Every exponent eventually halves down to e = 1, which returns 1 * 1 = 1 instead of b, and every level above just squares that 1.',
      fix: '`return e % 2 ? h * h * b : h * h;` — an odd exponent needs one extra multiplication by b.',
    },
    quiz: [
      { q: 'How many times is power called in total (including the first call) for power(2, 10)?', code: `long power(long b, int e) {
    if (e == 0) return 1;
    long h = power(b, e / 2);
    return e % 2 ? h * h * b : h * h;
}`, options: ['5', '11', '10', '4'], answer: 0, explain: 'e goes 10, 5, 2, 1, 0: five calls. Halving makes the chain only about log₂(e) long.' },
      { q: 'What does p("abc") print?', code: `void p(const char *s) {
    if (*s == '\\0') return;
    p(s + 1);
    putchar(*s);
}`, options: ['cba', 'abc', 'a', 'nothing'], answer: 0, explain: 'putchar runs after the call returns, so the last character prints first. This is a recursive string reversal that does not modify the string.' },
      { q: 'How many calls to pal (including the first) does pal("abca", 0, 3) make, and what does it return?', code: `int pal(const char *s, int i, int j) {
    if (i >= j) return 1;
    if (s[i] != s[j]) return 0;
    return pal(s, i + 1, j - 1);
}`, options: ['2 calls, returns 0', '4 calls, returns 0', '2 calls, returns 1', '3 calls, returns 1'], answer: 0, explain: 'pal(0, 3): a == a, so it calls pal(1, 2). There b != c, so it returns 0 without another call.' },
      { q: 'sum(a, 1000) with the base case n == 0: how many sum frames exist at the deepest point?', options: ['1001', '1000', '999', '1'], answer: 0, explain: 'n takes the values 1000, 999, ..., 1, 0: 1001 calls, all alive at once when sum(a, 0) runs.' },
    ],
    practical: { task: 'Run the program. What does the "reversed:" line show?', accept: ['kcats', 'reversed: kcats'], hint: 'rev swaps s[0] with s[4], then s[1] with s[3], then stops.', explain: '"stack" reversed is "kcats". Only two swaps happen; the middle character a stays in place because i == j stops the recursion.' },
    revisitedIn: ['m7-rec-dc'],
  }),

  L({
    id: 'm7-rec-headtail', title: 'Work before and after the call: head, tail and accumulators',
    summary: 'Work before the call runs on the way down; work after it runs on the way back. Tail recursion with an accumulator leaves nothing to do after the call.',
    prerequisites: ['m7-rec-linear'],
    intro: [
      'Where you put work relative to the recursive call decides **when** it runs. **Code before the call runs during winding, biggest input first. Code after the call runs during unwinding, smallest input first.**',
      '`countdown` shows both: it prints n before the call and again after it. countdown(3) prints `3 2 1 1 2 3 `. The first half is the way down, the second half the way back up. If you remember one picture of recursion, make it this one.',
      'In **head recursion** (non-tail recursion), work remains after the call returns: `return n * fact(n - 1);` must still multiply. In **tail recursion**, every recursive call is a **tail call**: the last thing the function does, its result returned unchanged: `return fact_acc(n - 1, acc * n);`.',
      'To turn head recursion into tail recursion, add an **accumulator**: a parameter that carries the partial answer **down** instead of building it **up**. fact_acc(5, 1) → fact_acc(4, 5) → fact_acc(3, 20) → fact_acc(2, 60) → fact_acc(1, 120), which returns 120. The frames above just pass 120 back. The first call starts the accumulator at the **identity value**: 1 for a product, 0 for a sum.',
      'A tail call leaves the caller\'s frame nothing to do, so a compiler can reuse the frame and replace the call with a jump. That is **tail-call optimization (TCO)**. gcc does it at -O2. But **the C standard does not require it**, and at -O0 (used for debugging, and in this app) every call gets a new frame. Never write C that is only correct if tail calls are optimized.',
    ],
    terms: [
      { term: 'Head recursion', meaning: 'Work remains after the recursive call returns, such as the multiplication in n * fact(n − 1).' },
      { term: 'Tail call', meaning: 'A call that is the last action of a function; its result is returned unchanged.' },
      { term: 'Tail recursion', meaning: 'Recursion where every recursive call is a tail call.' },
      { term: 'Accumulator', meaning: 'An extra parameter that carries the partial result down the chain of calls.' },
      { term: 'Tail-call optimization (TCO)', meaning: 'The compiler turns a tail call into a jump that reuses the current frame, so the stack does not grow.' },
      { term: 'Identity value', meaning: 'The starting value that does not change the result: 1 for multiplication, 0 for addition.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'countdown', scenarios: ['countdown', 'facttail', 'fact'] }, caption: 'In countdown, watch the output line: numbers print while the stack grows and again while it shrinks. Then compare facttail with fact: in facttail the answer is already complete in acc at the deepest card, and the unwinding only passes it back.' },
    program: {
      note: 'Step through countdown and watch the output appear in two halves. Then compare fact and fact_acc in the Call stack panel: fact\'s frames multiply on the way back, fact_acc\'s frames carry acc = 1, 5, 20, 60, 120 on the way down.',
      code: `#include <stdio.h>

// work BEFORE and AFTER the recursive call
void countdown(int n) {
    if (n == 0) return;
    printf("%d ", n);                       // before the call: runs on the way down
    countdown(n - 1);
    printf("%d ", n);                       // after the call: runs on the way back up
}

// head-style: the multiplication waits for the inner call
int fact(int n) {
    if (n <= 1) return 1;
    return n * fact(n - 1);                 // still work to do after the call
}

// tail-style: the answer travels down in acc; nothing is left to do after the call
int fact_acc(int n, int acc) {
    if (n <= 1) return acc;
    return fact_acc(n - 1, acc * n);        // tail call: the very last action
}

int main(void) {
    countdown(3);
    printf("\\n");
    printf("fact(5) = %d\\n", fact(5));
    printf("fact_acc(5, 1) = %d\\n", fact_acc(5, 1));
    return 0;
}
`,
    },
    internals: [
      '**-O0.** `gcc -S` shows a real `call fact_acc` inside fact_acc. Each call pushes a return address and builds a new frame, exactly like the non-tail version.',
      '**-O2.** gcc (version 13 on our test machine) compiles fact_acc with no call at all: the tail call becomes a jump back to the top, a loop in one frame. It even turns the plain `n * fact(n - 1)` into a loop, because it can introduce the accumulator itself for simple multiplications and additions. Check with `gcc -O2 -S` and look for `call`.',
      '**Not a rule.** This is a gcc feature, not a C rule. At -O1 gcc 13 keeps the calls; other compilers or more complex functions may keep them too. A tail call also cannot be optimized if the callee might use the address of a local in the caller\'s frame.',
      '**Order.** Code before the call sees the arguments in call order (n, n−1, ..., 1); code after it sees them reversed. That is the trick behind printing a number\'s digits left to right, or walking a linked list backwards. An accumulator flips the direction too: head recursion computes 1 × 2 × 3 × 4 × 5 while unwinding, the accumulator version 5 × 4 × 3 × 2 × 1 while winding. For multiplication the result is the same; where order matters (building a string or a list), the two give reversed results.',
    ],
    experiments: [
      'In the lab, choose `countdown` and press Play at 0.5×. Pause each time a number appears: was the stack growing or shrinking?',
      'In the lab, choose `facttail` and stop at the deepest card. Read acc: the answer is already there before any return happens.',
      'In the program, delete the first printf in countdown. Predict the output, then run it. Then restore it and delete the second one instead.',
      'Write `int sum_acc(int n, int acc)` that returns 1 + 2 + ... + n with tail recursion. What must the first call pass as acc?',
      'Outside the app, run `gcc -O0 -S` and `gcc -O2 -S` on a file containing only fact_acc. Search each .s file for the word call.',
    ],
    debug: {
      brief: 'This tail-recursive factorial prints 0 for every n. Step into factorial(3) and watch acc in each frame.',
      code: `#include <stdio.h>

int fact_acc(int n, int acc) {
    if (n <= 1) return acc;
    return fact_acc(n - 1, acc * n);
}

int factorial(int n) {
    return fact_acc(n, 0);
}

int main(void) {
    for (int n = 1; n <= 5; n++) printf("%d! = %d\\n", n, factorial(n));
    return 0;
}
`,
      hint: 'What is 0 multiplied by anything?',
      rootCause: 'The accumulator starts at 0. Every level multiplies it, and 0 × n is still 0, so the base case returns 0. The starting value of an accumulator must be the identity of the operation; for multiplication that is 1.',
      fix: '`return fact_acc(n, 1);` (and if the accumulator were collecting a sum, it would start at 0).',
    },
    quiz: [
      { q: 'What does countdown(2) print?', code: `void countdown(int n) {
    if (n == 0) return;
    printf("%d ", n);
    countdown(n - 1);
    printf("%d ", n);
}`, options: ['2 1 1 2', '2 1 2 1', '1 2 2 1', '2 1'], answer: 0, explain: '2 is printed on the way down, then 1; countdown(0) returns; then 1 is printed as countdown(1) resumes, and 2 as countdown(2) resumes.' },
      { q: 'Which return statement is a tail call?', options: ['return f(n - 1, acc + n);', 'return n * f(n - 1);', 'return f(n - 1) + 1;', 'return 1 + f(n - 1, acc);'], answer: 0, explain: 'Only the first returns the call\'s result unchanged. The others must still multiply or add after the call returns.' },
      { q: 'During fact_acc(4, 1), what is acc in the frame where n == 1?', code: `int fact_acc(int n, int acc) {
    if (n <= 1) return acc;
    return fact_acc(n - 1, acc * n);
}`, options: ['24', '1', '4', '12'], answer: 0, explain: 'The frames are (4, 1), (3, 4), (2, 12), (1, 24). The answer is complete before any return happens.' },
      { q: 'Compiled with gcc -O0, does fact_acc(100000, 1) use one stack frame or 100000?', options: ['100000: at -O0 every call gets its own frame', 'One: tail calls never use extra frames in C', 'One: the C standard requires tail-call optimization', 'Zero: the compiler computes it at compile time'], answer: 0, explain: 'C does not require tail-call optimization. gcc does it at -O2, but at -O0 each call is a real call with a new frame.' },
    ],
    practical: { task: 'Change countdown(3) to countdown(4) and run. What is the first line of output? (type it exactly, with single spaces)', accept: ['4 3 2 1 1 2 3 4'], hint: 'Down from 4, then back up to 4.', explain: 'The four calls print 4 3 2 1 on the way down and 1 2 3 4 on the way back up.' },
    revisitedIn: ['m7-rec-limits'],
  }),

  L({
    id: 'm7-rec-tree', title: 'Tree recursion: Fibonacci and the call tree',
    summary: 'When each call makes two calls, the calls form a tree: the work explodes exponentially while the depth stays small.',
    prerequisites: ['m7-rec-linear'],
    intro: [
      'When a function makes **two or more** recursive calls, the calls form a tree instead of a chain. This is **tree recursion**. The classic example is Fibonacci: `fib(n) = fib(n - 1) + fib(n - 2)`, with fib(0) = 0 and fib(1) = 1.',
      'Draw the **call tree**: fib(5) at the root, children fib(4) and fib(3); fib(4) has children fib(3) and fib(2); down to leaves fib(1) and fib(0). The program does not run the tree all at once. It walks it in **depth-first order**, left to right: all the way down the leftmost path, finish that subtree completely, only then start the right child.',
      'The tree is full of **overlapping subproblems**: fib(5) computes fib(3) twice, fib(2) three times, fib(1) five times. Nothing remembers earlier answers, so every repeat is computed from scratch. That duplicated work is the whole problem with naive Fibonacci.',
      'Count the calls: C(n) = 1 + C(n − 1) + C(n − 2), with C(0) = C(1) = 1. That works out to **C(n) = 2·fib(n + 1) − 1**. fib(8) makes 67 calls, fib(10) 177, fib(40) 331,160,281. The calls grow like fib itself, about 1.618ⁿ: **exponential time**.',
      'Yet the **recursion depth** is only n. The stack holds just the path from the root to the current node, at most n frames. **Time counts every node of the tree; stack space counts only the longest root-to-leaf path.** Keep those two numbers apart.',
    ],
    terms: [
      { term: 'Tree recursion', meaning: 'A call can make two or more recursive calls, so the calls form a tree.' },
      { term: 'Call tree', meaning: 'A diagram with one node per call, each call linked to the calls it makes.' },
      { term: 'Depth-first order', meaning: 'Finish a whole subtree before starting the next sibling: the order recursion runs a call tree.' },
      { term: 'Overlapping subproblems', meaning: 'The same smaller problem appearing many times in the call tree.' },
      { term: 'Exponential time', meaning: 'Work that multiplies by a constant factor each time n grows by one, about 1.618ⁿ for naive fib.' },
      { term: 'Recursion depth', meaning: 'The longest chain of nested calls: the most frames on the stack at once.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'fib', scenarios: ['fib'] }, caption: 'Step through fib(n). The call tree on the right grows one node per call, depth-first from the left, and each finished node shows its return value. Compare the total calls counter with the max depth counter: one explodes, the other stays at n.' },
    program: {
      note: 'Step into fib(3) and fib(4) to watch the order of calls in the Call stack panel; then let the loop run. The calls column follows 2·fib(n + 1) − 1.',
      code: `#include <stdio.h>

int calls = 0;                              // global: shared by every call

int fib(int n) {
    calls++;                                // count every call, even base cases
    if (n < 2) return n;                    // fib(0) = 0, fib(1) = 1
    return fib(n - 1) + fib(n - 2);         // TWO recursive calls: a tree
}

int main(void) {
    for (int n = 0; n <= 8; n++) {
        calls = 0;
        int f = fib(n);
        printf("fib(%d) = %2d   calls = %3d\\n", n, f, calls);
    }
    return 0;
}
`,
    },
    internals: [
      '**One path at a time.** Only one path of the tree is ever on the stack. When fib(4) returns, its frame is popped and the same stack memory is reused for fib(3), the right child of fib(5). Memory grows with the depth, never with the number of calls.',
      '**Call order.** The order of the two calls in `fib(n - 1) + fib(n - 2)` is unspecified in C: a compiler may call fib(n − 2) first. The result is the same, because the calls do not affect each other, but the tree could be walked in a different order. With gcc at -O0 on x86-64, the left operand is called first.',
      '**Counting.** From C(n) = 1 + C(n−1) + C(n−2), add 1 to both sides: C(n)+1 = (C(n−1)+1) + (C(n−2)+1), the Fibonacci recurrence, with C(0)+1 = C(1)+1 = 2. So C(n) + 1 = 2·fib(n + 1). Going from fib(40) to fib(50) multiplies the calls, and the running time, by about 1.618¹⁰ ≈ 123: from about 331 million calls to about 40 billion.',
      '**Repeats.** In the tree for fib(n), fib(k) (for k ≥ 1) is computed fib(n − k + 1) times. For fib(6), fib(2) is computed fib(5) = 5 times. Memoization removes exactly this repeated work in the next lesson.',
    ],
    experiments: [
      'In the lab, run fib(4) with Next. Before each step, point at the node in the call tree that will be called next. The right child never starts until the left subtree is completely finished.',
      'In the lab, set n to 5, press Jump to result and compare total calls (15) with max depth. Then try n = 6 and n = 7. How fast does each counter grow?',
      'Count how many times fib(2) appears in the lab\'s call tree for n = 5. Check it against the rule fib(n − k + 1) = fib(4) = 3.',
      'In the program, change the loop to run up to n <= 10. Predict the calls for fib(9) and fib(10) with 2·fib(n + 1) − 1 before you run it.',
      'Swap the order to `fib(n - 2) + fib(n - 1)`. The values do not change. What changes in the order the call tree is visited?',
    ],
    debug: {
      brief: 'The Fibonacci sequence should start 0 1 1 2 3 5 8, but this program prints 1 1 2 3 5 8 13. Step into fib(0), fib(1) and fib(2).',
      code: `#include <stdio.h>

int fib(int n) {
    if (n < 2) return 1;
    return fib(n - 1) + fib(n - 2);
}

int main(void) {
    for (int n = 0; n <= 6; n++) printf("%d ", fib(n));
    printf("\\n");
    return 0;
}
`,
      hint: 'Every value in the tree is built only from the values the leaves return. Which leaf value is wrong?',
      rootCause: 'The base case returns 1 for both n = 0 and n = 1, but fib(0) is 0. Every result is a sum of leaf values, so the wrong leaf shifts the whole sequence by one place: this function computes fib(n + 1).',
      fix: '`if (n < 2) return n;` (fib(0) = 0, fib(1) = 1). Base cases deserve the most careful checking, because every answer is built from them.',
    },
    quiz: [
      { q: 'How many calls to fib (including the first) does fib(6) make?', code: `int fib(int n) {
    if (n < 2) return n;
    return fib(n - 1) + fib(n - 2);
}`, options: ['25', '6', '13', '64'], answer: 0, explain: '2·fib(7) − 1 = 2 × 13 − 1 = 25.' },
      { q: 'What is the maximum number of fib frames on the stack at once during fib(6)?', options: ['6', '25', '13', '3'], answer: 0, explain: 'The deepest path is fib(6) → fib(5) → fib(4) → fib(3) → fib(2) → fib(1): 6 frames. Depth grows linearly even though calls grow exponentially.' },
      { q: 'During fib(6), how many times is fib(2) called?', options: ['5', '1', '2', '8'], answer: 0, explain: 'fib(k) is called fib(n − k + 1) times, so fib(2) is called fib(5) = 5 times. Each of those is recomputed from scratch.' },
      { q: 'What does t(3) print?', code: `void t(int n) {
    if (n == 0) return;
    printf("%d ", n);
    t(n - 1);
    t(n - 1);
}`, options: ['3 2 1 1 2 1 1', '3 2 1', '3 2 2 1 1 1 1', '1 1 2 1 1 2 3'], answer: 0, explain: 'Each call prints itself, then fully finishes its first child before its second (depth-first). t(3) makes 2³ − 1 = 7 prints.' },
    ],
    practical: { task: 'Using the formula 2·fib(n + 1) − 1, how many calls does fib(10) make? (fib(11) = 89.) Check it by changing the loop to n <= 10.', accept: ['177'], hint: '2 × 89 − 1.', explain: '177 calls, matching the program\'s output for fib(10).' },
    revisitedIn: ['m7-rec-memo'],
  }),

  L({
    id: 'm7-rec-memo', title: 'Memoization and dynamic programming',
    summary: 'Memoization remembers answers already computed: the call tree collapses to a chain and O(2ⁿ) becomes O(n).',
    prerequisites: ['m7-rec-tree', 'm3-arrays'],
    intro: [
      'Naive fib is slow only because it solves the same subproblems again and again. The fix: the first time you compute fib(k), **write the answer down**; next time, read it instead of recomputing. This is **memoization**. The table of answers is the **memo / cache**.',
      'In C, a memo for small integer inputs is just an array. `memo[k]` holds fib(k), or **−1** for "not known yet". −1 is a **sentinel value**: it can never be a real Fibonacci number, so it is a safe marker. Before recursing, the function checks the memo; after computing, it stores the result before returning.',
      'Watch the call tree. fib_memo(n) calls fib_memo(n − 1), which runs down the left edge and fills memo[0], memo[1], ..., memo[n − 1] on the way back. When fib_memo(n) then asks for fib_memo(n − 2), the answer is already stored: a **cache hit**, returned at once with no further calls. **The tree collapses to a chain plus one cache hit per level.** fib_memo(40) makes 79 calls instead of 331,160,281.',
      'This is **dynamic programming (DP)**, and it comes in two styles: **top-down vs bottom-up**. Top-down is recursion plus a memo, solving only the subproblems actually needed. Bottom-up drops the recursion and fills the table from the smallest subproblem upward with a loop: `t[i] = t[i - 1] + t[i - 2]`. Same table, same O(n) work, no recursion depth.',
      'Memoization works when the problem has **overlapping subproblems** and the function is a **pure function**: its answer depends only on its arguments, not on globals that change. It cannot help when every call is different, as in merge sort or listing all permutations.',
    ],
    terms: [
      { term: 'Memoization', meaning: 'Storing each computed result so a later call with the same arguments returns it at once.' },
      { term: 'Memo / cache', meaning: 'The table of remembered results, here an array indexed by n.' },
      { term: 'Sentinel value', meaning: 'A special value (here −1) that means "not computed yet" and can never be a real answer.' },
      { term: 'Cache hit', meaning: 'A call whose answer is already in the memo, so it returns without recursing.' },
      { term: 'Dynamic programming (DP)', meaning: 'Solving a problem by combining stored answers to overlapping subproblems.' },
      { term: 'Top-down vs bottom-up', meaning: 'Recursion with a memo (subproblems on demand) versus a loop that fills the table from the smallest subproblem up.' },
      { term: 'Pure function', meaning: 'Its result depends only on its arguments, so results can safely be cached.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'fibmemo', scenarios: ['fibmemo', 'fib'] }, caption: 'Run fibmemo and then fib with the same n. In fibmemo the call tree is a chain down the left edge, and each right child is marked as a cache hit that returns at once. Compare the total calls counters of the two scenarios.' },
    program: {
      note: 'Step through the first few calls of fib_memo and watch memo[] in the Globals panel fill from memo[1] and memo[0] upward. The second call is a single cache hit. fib_table needs no recursion at all.',
      code: `#include <stdio.h>

#define N 41
int memo[N];                                // memo[n] = fib(n), or -1 if not known yet
int calls = 0;

int fib_memo(int n) {
    calls++;
    if (memo[n] != -1) return memo[n];      // cache hit: no recursion at all
    int r;
    if (n < 2) r = n;
    else r = fib_memo(n - 1) + fib_memo(n - 2);
    memo[n] = r;                            // remember it before returning
    return r;
}

// bottom-up: fill the table from small to large, no recursion
int fib_table(int n) {
    int t[N];
    t[0] = 0;
    t[1] = 1;
    for (int i = 2; i <= n; i++) t[i] = t[i - 1] + t[i - 2];
    return t[n];
}

int main(void) {
    for (int i = 0; i < N; i++) memo[i] = -1;
    int a = fib_memo(40);
    printf("fib_memo(40) = %d after %d calls\\n", a, calls);
    calls = 0;
    int b = fib_memo(40);                   // everything is cached now
    printf("again: %d after %d call\\n", b, calls);
    printf("fib_table(40) = %d\\n", fib_table(40));
    return 0;
}
`,
    },
    internals: [
      '**Calls.** With the memo checked at the top, fib_memo(n) on an empty memo makes exactly 2n − 1 calls for n ≥ 1: n calls down the left edge (n, n−1, ..., 1), plus n − 1 cache hits for the right children. fib_memo(40) makes 79 calls.',
      '**Depth.** The depth is still n: fib_memo(40) has 40 fib_memo frames on the stack at its deepest. Memoization fixes the time, not the depth. The bottom-up loop fixes both: one frame and O(n) time.',
      '**Memory.** The memo trades memory for time: O(n) extra integers. It must be a global, a static, or passed as a pointer, so it outlives each call and is shared by all of them. A local array inside fib_memo would be a fresh, uninitialized copy in every frame and would remember nothing. For fib you can drop the table and keep only the last two values, O(1) memory, because each entry needs only the two before it.',
      '**Range.** fib(46) = 1,836,311,903 is the largest Fibonacci number that fits in a 32-bit int; fib(47) overflows. Real DP code picks the integer type for the range of the answer (for example `long` or `uint64_t`).',
    ],
    experiments: [
      'In the lab, run fibmemo with n = 6 and count the cache-hit markers. Then run fib with n = 6 (25 calls) and compare the total calls counters.',
      'In the lab, step fibmemo until the first cache hit. Which call is it, and why is its answer already known?',
      'In the program, swap the two calls to `fib_memo(n - 2) + fib_memo(n - 1)`. Does the number of calls change? Step it to see which side gets the cache hits now.',
      'Write a memoized `paths(r, c)` that counts routes through a grid moving only right or down: `paths(r, c) = paths(r - 1, c) + paths(r, c - 1)`, and 1 when r or c is 0. Use a 2-D memo array.',
      'Delete the line `memo[n] = r;` and run with fib_memo(20) instead of 40. Explain the new calls count.',
    ],
    debug: {
      brief: 'This "memoized" Fibonacci gives the right answer, but it makes exactly as many calls as the slow version. Step through it and watch memo[].',
      code: `#include <stdio.h>

int memo[9];
int calls = 0;

int fib_memo(int n) {
    calls++;
    if (memo[n] != -1) return memo[n];
    int r;
    if (n < 2) r = n;
    else r = fib_memo(n - 1) + fib_memo(n - 2);
    return r;
}

int main(void) {
    for (int i = 0; i < 9; i++) memo[i] = -1;
    int f = fib_memo(8);
    printf("fib(8) = %d after %d calls\\n", f, calls);
    return 0;
}
`,
      hint: 'Does any element of memo[] ever change from −1?',
      rootCause: 'The function checks the memo but never writes to it, so every check misses and the whole exponential tree is still computed: 67 calls, which is 2·fib(9) − 1, exactly the naive count.',
      fix: 'Store the result before returning: `memo[n] = r; return r;`. Then fib_memo(8) makes 2 × 8 − 1 = 15 calls.',
    },
    quiz: [
      { q: 'With an empty memo (all −1), how many calls (including the first) does fib_memo(10) make?', code: `int fib_memo(int n) {
    if (memo[n] != -1) return memo[n];
    int r = n < 2 ? n : fib_memo(n - 1) + fib_memo(n - 2);
    memo[n] = r;
    return r;
}`, options: ['19', '177', '10', '11'], answer: 0, explain: '10 calls down the left edge plus 9 cache hits: 2n − 1 = 19. The naive version makes 177.' },
      { q: 'What is the maximum recursion depth (fib_memo frames) of fib_memo(40) on an empty memo?', options: ['40', '2', '79', '1'], answer: 0, explain: 'The first call goes all the way down the left edge, 40, 39, ..., 1, before anything is cached. Memoization reduces calls, not depth.' },
      { q: 'What does paths(2, 2) return?', code: `int paths(int r, int c) {
    if (r == 0 || c == 0) return 1;
    return paths(r - 1, c) + paths(r, c - 1);
}`, options: ['6', '4', '2', '8'], answer: 0, explain: 'paths(1,2) = 3 and paths(2,1) = 3, so 6. It counts the routes through a 2×2 grid; paths(1,1) is computed twice, so a memo would help here too.' },
      { q: 'Which problem does NOT benefit from memoization?', options: ['Merge sort of an array', 'Fibonacci numbers', 'Counting grid paths', 'Binomial coefficients C(n, k)'], answer: 0, explain: 'Merge sort never sorts the same subarray twice, so there are no overlapping subproblems to remember.' },
    ],
    practical: { task: 'Without running it: on an empty memo, how many calls does fib_memo(25) make? Then check by changing the program.', accept: ['49'], hint: '2n − 1.', explain: '25 calls down the left edge plus 24 cache hits: 49.' },
  }),

  L({
    id: 'm7-rec-dc', title: 'Divide and conquer: binary search and merge sort',
    summary: 'Divide and conquer splits the problem in half, solves the halves recursively and combines them: O(log n) search, O(n log n) sorting.',
    prerequisites: ['m7-rec-linear', 'm7-rec-tree'],
    intro: [
      '**Divide and conquer** works in three steps: **divide** the problem into smaller parts (usually halves), **conquer** each part recursively, **combine** the partial answers. The base case is a part so small the answer is obvious, typically 0 or 1 elements.',
      '**Binary search** finds a key in a **sorted** array. Look at the middle element of the **inclusive range** lo..hi. If it is the key, done. If it is smaller, the key can only be in the right half: search mid+1..hi. Otherwise search lo..mid−1. An empty range (`lo > hi`) means "not found". Only one half is searched, so the range halves each call: at most about log₂(n) + 1 calls, which is **O(log n)**. A million elements need at most 21 calls.',
      '**Merge sort** sorts a[lo..hi]. Split at `mid = (lo + hi) / 2`, sort the left half, sort the right half (two calls: tree recursion), then **merge** the two sorted halves by repeatedly taking the smaller front element. A range of 0 or 1 elements is already sorted: the base case.',
      'Why **O(n log n)**? Write the cost as a **recurrence**: T(n) = 2T(n/2) + n, two half-size sorts plus a linear merge. Go level by level: level 0 merges n elements once; level 1 does 2 merges of n/2, still n in total; level 2 does 4 merges of n/4, again n. **Each level does n work, and there are log₂(n) levels.** For 8 elements: 3 levels of merging, each touching all 8.',
      'Unlike Fibonacci, these subproblems never overlap: each element sits in exactly one subarray per level. So the call tree has only 2n − 1 nodes (15 calls for 8 elements), and the depth is about log₂(n) + 1: 21 frames for a million elements. Divide and conquer is fast and stack-safe.',
    ],
    terms: [
      { term: 'Divide and conquer', meaning: 'Split the problem into independent parts, solve them recursively, combine the results.' },
      { term: 'Binary search', meaning: 'Search a sorted array by comparing with the middle element and discarding half the range each step.' },
      { term: 'Merge', meaning: 'Combine two sorted sequences into one by repeatedly taking the smaller front element.' },
      { term: 'Recurrence', meaning: 'An equation giving the cost T(n) in terms of smaller inputs, such as T(n) = 2T(n/2) + n.' },
      { term: 'O(log n)', meaning: 'Work that grows with the number of times n can be halved: about 20 for a million.' },
      { term: 'O(n log n)', meaning: 'n work on each of about log₂(n) levels: the cost of merge sort.' },
      { term: 'Inclusive range', meaning: 'A range lo..hi in which both a[lo] and a[hi] belong; empty when lo > hi.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'mergesort', scenarios: ['mergesort', 'binsearch'] }, caption: 'In mergesort, the call tree is a balanced binary tree: each node is labeled with its lo..hi range and splits into two halves. Watch the depth counter stay small while the calls counter grows. Switch to binsearch to see a single chain where the range halves at every call.' },
    program: {
      note: 'Step through bs for key 23 and key 7 and read lo, mid and hi in each frame. Then step a few levels of msort: the Call stack panel shows the chain of ranges currently being sorted, never more than four deep for 8 elements.',
      code: `#include <stdio.h>

// search the sorted range a[lo..hi] for key: returns its index or -1
int bs(int a[], int lo, int hi, int key) {
    if (lo > hi) return -1;                 // empty range: not found
    int mid = (lo + hi) / 2;
    if (a[mid] == key) return mid;
    if (a[mid] < key) return bs(a, mid + 1, hi, key);   // keep the right half
    return bs(a, lo, mid - 1, key);                     // keep the left half
}

int tmp[8];                                 // scratch space for merging

// merge the sorted runs a[lo..mid] and a[mid+1..hi]
void merge(int a[], int lo, int mid, int hi) {
    int i = lo, j = mid + 1, k = lo;
    while (i <= mid && j <= hi) {
        if (a[i] <= a[j]) tmp[k++] = a[i++];
        else tmp[k++] = a[j++];
    }
    while (i <= mid) tmp[k++] = a[i++];     // leftovers from the left run
    while (j <= hi) tmp[k++] = a[j++];      // leftovers from the right run
    for (k = lo; k <= hi; k++) a[k] = tmp[k];
}

void msort(int a[], int lo, int hi) {
    if (lo >= hi) return;                   // 0 or 1 element: already sorted
    int mid = (lo + hi) / 2;
    msort(a, lo, mid);                      // sort the left half
    msort(a, mid + 1, hi);                  // sort the right half
    merge(a, lo, mid, hi);                  // combine the two sorted halves
}

int main(void) {
    int s[] = {2, 5, 8, 12, 16, 23, 38, 56};
    printf("23 is at index %d\\n", bs(s, 0, 7, 23));
    printf("7 is at index %d\\n", bs(s, 0, 7, 7));
    int a[] = {38, 27, 43, 3, 9, 82, 10, 5};
    msort(a, 0, 7);
    for (int i = 0; i < 8; i++) printf("%d ", a[i]);
    printf("\\n");
    return 0;
}
`,
    },
    internals: [
      '**Search.** Every recursive call in bs is a tail call, so bs rewrites easily as a `while (lo <= hi)` loop. Most production binary searches are written that way; glibc\'s `bsearch` is a loop. For huge arrays, `(lo + hi) / 2` can overflow int when lo + hi exceeds INT_MAX. The safe form is `lo + (hi - lo) / 2`. With 8 elements it does not matter, but this bug lived for years in well-known libraries.',
      '**Split.** `mid = (lo + hi) / 2` rounds down, so the halves must be lo..mid and mid+1..hi. Splitting as lo..mid−1 and mid..hi would turn a 2-element range (mid == lo) into an empty half and the same range again, and the recursion would never end. msort on 8 elements makes 15 calls (8 leaves and 7 internal nodes, each doing one merge), with at most 4 msort frames at once: ranges of size 8, 4, 2, 1. In general the depth is about log₂(n) + 1 and the calls are 2n − 1.',
      '**Merge.** Merge sort needs O(n) extra memory for the merge (the tmp array here). It is **stable**: with `<=` in the comparison, equal elements keep their original order, which matters when sorting records by one field.',
      '**Recurrences.** The level-by-level argument solves recurrences in general. T(n) = 2T(n/2) + 1 (like visiting every node of a balanced tree) gives O(n). T(n) = T(n/2) + 1 (binary search) gives O(log n). T(n) = 2T(n/2) + n gives O(n log n).',
    ],
    experiments: [
      'In the lab, choose `binsearch` and search for a key that is present and one that is not. Read lo and hi on each card and watch the range halve until it is empty.',
      'In the lab, choose `mergesort` and press Jump to result. Check total calls = 2n − 1 and the max depth for n = 8. Then try 5 or 6 elements: the tree is no longer perfectly balanced.',
      'In the lab, stop mergesort at the first merge. Which two ranges are merged, and why are they already sorted?',
      'In the program, add a printf at the start of merge that prints lo, mid and hi. Predict the seven lines before you run it.',
      'Change `a[i] <= a[j]` to `a[i] < a[j]`. The output is still sorted. Which property of the sort did you just lose?',
    ],
    debug: {
      brief: 'This binary search cannot find some elements that are definitely in the array: the output shows -1 for 2, 8, 16 and 38. Step through the search for 2.',
      code: `#include <stdio.h>

// search the sorted range a[lo..hi] for key: returns its index or -1
int bs(int a[], int lo, int hi, int key) {
    if (lo >= hi) return -1;
    int mid = (lo + hi) / 2;
    if (a[mid] == key) return mid;
    if (a[mid] < key) return bs(a, mid + 1, hi, key);
    return bs(a, lo, mid - 1, key);
}

int main(void) {
    int a[] = {2, 5, 8, 12, 16, 23, 38};
    for (int i = 0; i < 7; i++) printf("%d->%d ", a[i], bs(a, 0, 6, a[i]));
    printf("\\n");
    return 0;
}
`,
      hint: 'In an inclusive range lo..hi, how many elements are there when lo == hi?',
      rootCause: 'The range lo..hi includes both ends, so lo == hi is a one-element range, not an empty one. The base case `lo >= hi` gives up before looking at that last element. 2, 8, 16 and 38 are exactly the elements that are only reached once the range has shrunk to one element.',
      fix: '`if (lo > hi) return -1;` — the range is empty only when lo has passed hi. Always decide whether your ranges are inclusive (lo..hi) or half-open (lo..hi−1) and write the base case to match.',
    },
    quiz: [
      { q: 'With s = {2, 5, 8, 12, 16, 23, 38, 56}, how many calls to bs (including the first) does bs(s, 0, 7, 7) make?', code: `int bs(int a[], int lo, int hi, int key) {
    if (lo > hi) return -1;
    int mid = (lo + hi) / 2;
    if (a[mid] == key) return mid;
    if (a[mid] < key) return bs(a, mid + 1, hi, key);
    return bs(a, lo, mid - 1, key);
}`, options: ['4', '3', '8', '1'], answer: 0, explain: '(0,7) mid 3: 12 > 7 → (0,2) mid 1: 5 < 7 → (2,2) mid 2: 8 > 7 → (2,1) empty, returns -1. Four calls.' },
      { q: 'At most how many calls does this recursive binary search make on a sorted array of 1,000,000 elements?', options: ['21', '1000', '500000', '1000000'], answer: 0, explain: 'The range can be halved about 20 times before it has one element (2²⁰ ≈ 1,048,576), plus one final call on the empty range.' },
      { q: 'How many calls to msort (including the first) does msort(a, 0, 7) make on 8 elements?', options: ['15', '8', '7', '24'], answer: 0, explain: '1 + 2 + 4 + 8 = 15: one call per node of the balanced tree. 7 of them are internal and each does one merge.' },
      { q: 'What is the maximum number of msort frames on the stack at once while sorting 8 elements?', options: ['4', '8', '3', '15'], answer: 0, explain: 'Ranges of 8, 4, 2 and then 1 element: four frames deep. In general about log₂(n) + 1.' },
      { q: 'Merge sort satisfies T(n) = 2T(n/2) + n. Why is the total O(n log n)?', options: ['Each of the log₂(n) levels of the call tree merges n elements in total', 'There are n levels each doing log n work', 'Each call makes two calls, so it is O(2ⁿ)', 'Only the top merge costs n; the rest is free'], answer: 0, explain: 'Level k has 2ᵏ merges of n/2ᵏ elements, so n per level, and there are log₂(n) levels of merging.' },
    ],
    practical: { task: 'Run the program. What is the last line of output (the sorted array)?', accept: ['3 5 9 10 27 38 43 82'], hint: 'All eight numbers in ascending order.', explain: 'msort sorts {38, 27, 43, 3, 9, 82, 10, 5} into 3 5 9 10 27 38 43 82.' },
  }),

  L({
    id: 'm7-rec-backtrack', title: 'Backtracking: subsets, permutations and N-Queens', level: 'advanced',
    summary: 'Backtracking walks a decision tree: choose, explore, un-choose, and prune branches that cannot succeed.',
    prerequisites: ['m7-rec-tree', 'm3-strings'],
    intro: [
      '**Backtracking** builds an answer one decision at a time. For each possible choice it follows the same three moves: **choose / explore / un-choose**. Choose: record the choice in a shared **partial answer**. Explore: recurse to make the remaining decisions. Un-choose: undo the record, so the next choice starts clean. When every decision is made you are at a **leaf**: print or count the answer.',
      'The recursion walks a **decision tree**. Each level is one decision, each edge one choice, each root-to-leaf path one complete candidate. The call stack always holds exactly one path: the decisions made so far.',
      '**Subsets** of {1, 2, 3}: decision i is "is items[i] in or out?". Two choices per level, three levels: 2³ = 8 leaves. The program puts items[i] into `chosen[]`, explores, removes it (`count--`), and explores again without it. Trying "in" first prints {1,2,3} first and {} last.',
      'A **permutation** is an ordering of all the items. For "ABC", decision i is "which character goes in position i?". The swap trick: for each k from i to the end, swap s[i] and s[k] (choose), permute the rest from i + 1 (explore), then swap them back (un-choose). 3 × 2 × 1 = 6 leaves: ABC ACB BAC BCA CBA CAB. Forgetting the swap back is the classic bug: the next choice starts from a scrambled string.',
      '**Pruning** makes backtracking practical: **if a partial answer already breaks a rule, stop exploring that branch**, because no leaf below it can be valid. In **N-Queens** you place one queen per row so that no two share a column or diagonal. Before placing a queen at (row, col), check it against the queens in earlier rows and skip the column if it conflicts. A 4×4 board has 4⁴ = 256 ways to put one queen in each row, but only 2 are valid (columns 1 3 0 2 and 2 0 3 1). Pruning means the search never builds most of the other 254.',
    ],
    terms: [
      { term: 'Backtracking', meaning: 'Build a solution step by step and undo the last step when a branch is finished or cannot succeed.' },
      { term: 'Choose / explore / un-choose', meaning: 'The three moves of every backtracking step: make a choice, recurse, undo the choice.' },
      { term: 'Decision tree', meaning: 'The tree of all partial answers: each level is one decision, each leaf a complete candidate.' },
      { term: 'Partial answer', meaning: 'The shared state (an array, a string) holding the decisions on the current path.' },
      { term: 'Pruning', meaning: 'Abandoning a branch as soon as it breaks a rule, without exploring what lies below it.' },
      { term: 'Permutation', meaning: 'An ordering of all the items; n distinct items have n! permutations.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'subsets', scenarios: ['subsets', 'perms', 'nqueens'] }, caption: 'The call tree is the decision tree. In subsets each node branches into "take it" and "skip it", and the output line gains one subset at each leaf. In perms watch the swaps on each card. In nqueens, branches that conflict are abandoned early: that is pruning.' },
    program: {
      note: 'Step through subsets and watch chosen[] and count in the Globals panel: count goes up on "choose" and back down on "un-choose". In perms, watch s change after each swap and return to "ABC" after each swap back.',
      code: `#include <stdio.h>

int items[] = {1, 2, 3};
int chosen[3];                              // the current partial answer
int count = 0;                              // how many items are in it

// decide for items[i], items[i+1], ...: each is either in or out
void subsets(int i) {
    if (i == 3) {                           // a leaf: every item decided
        printf("{");
        for (int k = 0; k < count; k++) printf(k ? ",%d" : "%d", chosen[k]);
        printf("} ");
        return;
    }
    chosen[count++] = items[i];             // choose: put items[i] in
    subsets(i + 1);                         // explore
    count--;                                // un-choose: take it back out
    subsets(i + 1);                         // explore without it
}

// fix position i, then permute the rest
void perms(char s[], int i) {
    if (s[i] == '\\0') {                     // every position fixed
        printf("%s ", s);
        return;
    }
    for (int k = i; s[k] != '\\0'; k++) {
        char t = s[i]; s[i] = s[k]; s[k] = t;     // choose s[k] for position i
        perms(s, i + 1);                          // explore
        t = s[i]; s[i] = s[k]; s[k] = t;          // un-choose: swap back
    }
}

int main(void) {
    subsets(0);
    printf("\\n");
    char s[] = "ABC";
    perms(s, 0);
    printf("\\n");
    return 0;
}
`,
    },
    internals: [
      '**Shared state.** The partial answer (chosen[], count, the string s) is **shared**: every frame reads and writes the same memory. That is why un-choosing is required. Per-frame values (i, k) are restored automatically on return; shared state only if your code restores it. Sometimes the undo is implicit: in N-Queens `col[r] = c` is simply overwritten by the next column tried, and rows below r are never read before they are rewritten. Make sure that is really true before you skip the undo step.',
      '**Cost.** Backtracking is exponential by nature: subsets of n items give 2ⁿ leaves, permutations give n! leaves. The recursion depth is only n + 1. As with Fibonacci, the cost is in the number of nodes, not in stack space.',
      '**Pruning.** Pruning changes the size of the tree, not the correctness. 8-Queens has 8⁸ = 16,777,216 ways to put one queen per row, but a row-by-row search that checks columns and diagonals before placing finds all 92 solutions after testing only 15,720 squares.',
      '**Diagonal test.** In N-Queens the test is `abs(col[p] - c) == r - p`: two squares share a diagonal exactly when their row distance equals their column distance. Rows never conflict, because the program places exactly one queen per row.',
    ],
    experiments: [
      'In the lab, choose `subsets` and step to the first leaf. Read the path from the root: which choices produced {1,2,3}? Predict the next leaf before stepping on.',
      'In the lab, choose `perms` and stop right after a swap back. Check that the string matches what it was before the matching swap.',
      'In the lab, choose `nqueens` and press Play at 0.5×. Find the first row where every column conflicts and the search backs up a row.',
      'In the program, swap the order of the two explore calls in subsets (explore without the item first). Which subset prints first now?',
      'Change the string to "ABCD". How many permutations print? Predict the 7th one before running.',
    ],
    debug: {
      brief: 'This permutation generator should print the 6 permutations of ABC, but it prints ABC and ACB twice and never prints BAC or BCA. Step through it and watch s after each recursive call returns.',
      code: `#include <stdio.h>

void perms(char s[], int i) {
    if (s[i] == '\\0') {
        printf("%s ", s);
        return;
    }
    for (int k = i; s[k] != '\\0'; k++) {
        char t = s[i]; s[i] = s[k]; s[k] = t;
        perms(s, i + 1);
    }
}

int main(void) {
    char s[] = "ABC";
    perms(s, 0);
    printf("\\n");
    return 0;
}
`,
      hint: 'When perms(s, 1) returns, is s the same string it was before the swap that preceded the call?',
      rootCause: 'The un-choose step is missing. The swaps made inside deeper calls are never undone, so when the loop continues, s is not in the state the loop expects, and the next swap picks the wrong character. The output is ABC ACB CAB CBA ABC ACB.',
      fix: 'Swap back right after the recursive call: `t = s[i]; s[i] = s[k]; s[k] = t;`. Every change to shared state made before exploring must be undone after exploring.',
    },
    quiz: [
      { q: 'With the subsets function from the program extended to 4 items, how many subsets are printed?', options: ['16', '8', '4', '24'], answer: 0, explain: 'Each item is in or out: 2⁴ = 16 leaves, including the empty set.' },
      { q: 'In the program, what is the last subset printed?', options: ['{}', '{1,2,3}', '{3}', '{1}'], answer: 0, explain: 'The "out" branch is explored second at every level, so the path that leaves every item out comes last.' },
      { q: 'What is the 4th permutation printed by the swap-based perms on "ABC"?', options: ['BCA', 'BAC', 'CAB', 'CBA'], answer: 0, explain: 'The order is ABC ACB BAC BCA CBA CAB. Note that the swap method does not produce dictionary order: CBA comes before CAB.' },
      { q: 'A 4-Queens search places queens row by row, trying columns 0 to 3 and recording col[row]. What is the first solution it finds?', options: ['1 3 0 2', '2 0 3 1', '0 2 1 3', '0 1 2 3'], answer: 0, explain: 'Every attempt starting with a queen in column 0 of row 0 fails, so the first solution starts at column 1: 1 3 0 2. The other solution, 2 0 3 1, is its mirror image.' },
    ],
    practical: { task: 'Run the program. What is the 4th permutation on the second output line?', accept: ['bca'], hint: 'Count the words on the second line.', explain: 'ABC ACB BAC BCA CBA CAB: the 4th is BCA.' },
  }),

  L({
    id: 'm7-rec-hanoi', title: 'Towers of Hanoi and mutual recursion',
    summary: 'Hanoi shows the leap of faith at work: trust the smaller subproblem and get 2ⁿ − 1 moves in three lines. Mutual recursion is functions calling each other.',
    prerequisites: ['m7-rec-tree'],
    intro: [
      'The **Towers of Hanoi**: n disks of different sizes sit on peg A, biggest at the bottom. Move them all to peg C, one disk at a time, never putting a bigger disk on a smaller one. Peg B is the spare. Planning move by move is confusing. Thinking recursively makes it almost obvious.',
      'Focus on the **biggest** disk, n. It can move only when nothing sits on it and peg C is empty. So: (1) move the n − 1 smaller disks from A to B, using C as the spare; (2) move disk n from A to C; (3) move the n − 1 smaller disks from B to C, using A as the spare. Steps 1 and 3 are the same **subproblem**, one disk smaller with the pegs renamed. **Take the leap of faith**: trust that `hanoi(n - 1, ...)` works, and the solution is three lines.',
      'Count the moves: M(n) = M(n − 1) + 1 + M(n − 1) = 2M(n − 1) + 1, with M(0) = 0. So M(1) = 1, M(2) = 3, M(3) = 7, and in general **M(n) = 2ⁿ − 1**, which is also the minimum. 3 disks need 7 moves, 10 disks 1023, 64 disks about 1.8 × 10¹⁹. The recursion depth is only n + 1.',
      '**Mutual recursion** is recursion through more than one function: f calls g and g calls f. A toy example: `is_even(n)` returns 1 if n is 0, otherwise asks `is_odd(n - 1)`; `is_odd(n)` returns 0 if n is 0, otherwise asks `is_even(n - 1)`. The stack alternates is_even and is_odd frames. In C, one of the two must be declared before it is used, with a **prototype (forward declaration)**, because the compiler reads the file top to bottom.',
      'The real-world use is the **recursive-descent parser**, behind many compilers and calculators. Each **grammar rule** becomes a function. To parse `2 * (3 + 4)`, `expr` parses sums by calling `term`; `term` parses products by calling `factor`; and `factor`, on seeing `(`, calls `expr` again for the inside of the parentheses. The nesting of the input becomes the nesting of the calls.',
    ],
    terms: [
      { term: 'Towers of Hanoi', meaning: 'A puzzle: move a stack of disks between three pegs without ever putting a larger disk on a smaller one.' },
      { term: 'Subproblem', meaning: 'A smaller instance of the same problem, here moving n − 1 disks between two pegs.' },
      { term: 'Mutual recursion', meaning: 'Two or more functions that call each other in a cycle.' },
      { term: 'Prototype (forward declaration)', meaning: 'A declaration such as `int is_odd(int n);` that lets code call a function defined later in the file.' },
      { term: 'Recursive-descent parser', meaning: 'A parser with one function per grammar rule; nested input such as parentheses leads to nested calls.' },
      { term: 'Grammar rule', meaning: 'How a piece of input is built from smaller pieces, such as "a term is factors joined by * or /".' },
    ],
    lab: { id: 'recursion', props: { scenario: 'hanoi', scenarios: ['hanoi', 'evenodd'] }, caption: 'In hanoi each card shows n and the three pegs with their current roles, and the output line collects the moves. Notice that the pegs are renamed at every level. Switch to evenodd: the stack alternates is_even and is_odd cards.' },
    program: {
      note: 'Step into hanoi(3, ...) and compare each frame\'s from, to and via: the roles of the pegs rotate from level to level. Then step through is_even(4) and watch the two functions alternate in the Call stack panel.',
      code: `#include <stdio.h>

int moves = 0;

// move n disks from peg 'from' to peg 'to', using 'via' as the spare
void hanoi(int n, char from, char to, char via) {
    if (n == 0) return;                     // no disks: nothing to do
    hanoi(n - 1, from, via, to);            // 1. clear the n-1 smaller disks onto the spare
    moves++;
    printf("move disk %d from %c to %c\\n", n, from, to);   // 2. move the biggest
    hanoi(n - 1, via, to, from);            // 3. put the smaller ones back on top of it
}

int is_odd(int n);                          // declared first: the two call each other

int is_even(int n) { return n == 0 ? 1 : is_odd(n - 1); }
int is_odd(int n)  { return n == 0 ? 0 : is_even(n - 1); }

int main(void) {
    hanoi(3, 'A', 'C', 'B');
    printf("%d moves\\n", moves);
    printf("is_even(4) = %d, is_odd(4) = %d\\n", is_even(4), is_odd(4));
    return 0;
}
`,
    },
    internals: [
      '**Moves.** hanoi is tree recursion with two calls, like fib, but no memo can help: every move must actually be printed. The 2ⁿ − 1 moves are the answer itself, so no algorithm can be faster. Disk k moves exactly 2ⁿ⁻ᵏ times: the smallest disk on every other move (2ⁿ⁻¹ times), the biggest exactly once. In the 3-disk solution disk 1 moves 4 times, disk 2 twice, disk 3 once.',
      '**Pegs as parameters.** The same function body works at every level because each frame gets its own copy of from, to and via, in a different order. This is the per-frame copy of parameters from the first lesson doing real work.',
      '**Mutual recursion.** is_even(n) makes n + 1 calls and reaches depth n + 1, so is_even(10000000) at -O0 would overflow the stack, while `n % 2 == 0` is instant: this is a teaching tool, not a way to test parity. Both calls are tail calls, so gcc -O2 can turn them into jumps, but do not depend on it. Without the prototype `int is_odd(int n);`, C17 gcc reports an implicit declaration of is_odd: a warning in gcc 12 and 13, an error from gcc 14 on. Every function must be declared before it is called.',
      '**Parser depth.** In a recursive-descent parser the recursion depth equals the nesting depth of the input. Deeply nested input, such as 100,000 opening parentheses, can overflow the parser\'s stack, so real parsers limit the nesting depth.',
    ],
    experiments: [
      'In the lab, choose `hanoi` with 3 disks. Before each "move" appears, predict which disk moves and between which pegs.',
      'In the lab, try 4 disks and check total calls and the number of moves. How do calls and moves relate? Look at which calls are leaves of the call tree and whether they print anything.',
      'In the lab, choose `evenodd` and compare is_even(5) with is_even(4). Which function makes the last call, and what does it return?',
      'In the program, change hanoi(3, ...) to hanoi(4, ...). How many moves print? Which disk moves on move 8?',
      'Add a print of n at the start of is_even and is_odd and run is_odd(3). Write down the chain of calls it shows.',
    ],
    debug: {
      brief: 'This Hanoi solver prints 7 moves, but they break the rules: at one point disk 3 is moved while disk 1 is still sitting on top of it, and the disks do not end on peg C. Follow the pegs move by move.',
      code: `#include <stdio.h>

void hanoi(int n, char from, char to, char via) {
    if (n == 0) return;
    hanoi(n - 1, from, via, to);
    printf("move disk %d from %c to %c\\n", n, from, to);
    hanoi(n - 1, via, from, to);
}

int main(void) {
    hanoi(3, 'A', 'C', 'B');
    return 0;
}
`,
      hint: 'After the biggest disk has moved to its target, where must the smaller disks go: back to the source, or onto the target?',
      rootCause: 'The third step moves the n − 1 smaller disks from the spare back to the SOURCE peg instead of onto the target. So inside hanoi(2, A, B, C), disk 1 goes from C back to A, on top of disk 3, and the next move takes disk 3 out from under it. The parameter order of the second recursive call is wrong.',
      fix: '`hanoi(n - 1, via, to, from);` — the smaller disks go from the spare to the target, using the source as the new spare.',
    },
    quiz: [
      { q: 'How many moves does hanoi print for 5 disks?', options: ['31', '32', '25', '10'], answer: 0, explain: '2⁵ − 1 = 31.' },
      { q: 'For hanoi(3, \'A\', \'C\', \'B\'), what is the 4th move printed?', options: ['move disk 3 from A to C', 'move disk 1 from B to A', 'move disk 2 from A to B', 'move disk 1 from A to C'], answer: 0, explain: 'The first 3 moves clear disks 1 and 2 onto B; the 4th moves the biggest disk. It is always the middle move, number 2ⁿ⁻¹.' },
      { q: 'What does is_odd(3) return, and how many calls in total (is_even and is_odd together) does it make?', code: `int is_odd(int n);
int is_even(int n) { return n == 0 ? 1 : is_odd(n - 1); }
int is_odd(int n)  { return n == 0 ? 0 : is_even(n - 1); }`, options: ['1, after 4 calls', '0, after 4 calls', '1, after 3 calls', '1, after 1 call'], answer: 0, explain: 'is_odd(3) → is_even(2) → is_odd(1) → is_even(0), which returns 1. That 1 is passed back unchanged through all four frames.' },
      { q: 'With 4 disks, how many times does disk 1 (the smallest) move?', options: ['8', '4', '1', '15'], answer: 0, explain: 'Disk k moves 2ⁿ⁻ᵏ times, so disk 1 moves 2³ = 8 times out of 15 moves: every other move.' },
    ],
    practical: { task: 'Change hanoi(3, ...) to hanoi(4, ...) and run. How many moves does it report?', accept: ['15', '15 moves'], hint: '2⁴ − 1.', explain: 'Twice the 3-disk solution (7 + 7) plus one move of disk 4: 15.' },
  }),

  L({
    id: 'm7-rec-limits', title: 'The cost of recursion: stack overflow and converting to loops',
    summary: 'Every active call holds a stack frame, and the stack is limited (8 MiB by default on Linux). Too deep a recursion dies with SIGSEGV; loops and explicit stacks avoid it.',
    prerequisites: ['m7-rec-headtail', 'm7-rec-dc', 'm7-stack'],
    intro: [
      'Recursion is not free. Each call costs time (push a return address, set up a frame, return) and, more importantly, **stack memory**: one frame per active call, for as long as it is active. The stack has a fixed size, so **recursion depth is limited**.',
      'How big is a frame? It depends on the function and the compiler options. A simple `long sum_to(long n)` compiled by gcc at -O0 uses **32 bytes** per call: 8 for the return address, 8 for the saved frame pointer and 16 for its local copy of n (rounded to keep the stack 16-byte aligned). Large local arrays make frames much bigger: a function with a `char buf[4096]` local uses more than 4 KiB per call.',
      'On Linux the main thread\'s stack is limited to 8 MiB by default: **ulimit -s** prints 8192, in KiB. With 32-byte frames that is about 262,000 calls. Our test machine computes sum_to(250000) fine and crashes on sum_to(262000) at -O0. A call that needs stack beyond the limit touches memory that is not mapped, the kernel sends **SIGSEGV**, and the program dies: a **stack overflow**. The unmapped memory below the stack works as a **guard page**: running off the end faults instead of silently overwriting other data. The shell reports "Segmentation fault" and exit status 139 (128 + signal 11).',
      'The usual cause is not too much data but a missing or **unreachable base case**: some input never reaches the stopping condition. Stepping by 2 past 0 (5, 3, 1, −1, ...), a range that stops shrinking (lo = mid instead of mid + 1), or a base case for n == 0 when the first call passes a negative number. Always check: **does every recursive call move strictly toward a base case, for every possible input?**',
      'Any recursion can become a **loop with an explicit stack**: an array you push to and pop from yourself, holding what the frames would have held. Tail recursion is easier still: a plain loop with the accumulator as a variable. The explicit stack lives where you choose (a global, the heap), can be much bigger than 8 MiB, and its overflow can be detected and handled instead of crashing.',
      'So when should you recurse? Use **recursion** when the depth is small and bounded (divide and conquer, balanced trees: depth about log n; nested input with a depth limit), or when the problem is tree-shaped (backtracking, parsing) and a loop would need a hand-made stack anyway. Use a **loop** when the depth grows with the size of the data: walking a long linked list, summing an array, anything one step at a time over a million items.',
    ],
    terms: [
      { term: 'Stack overflow', meaning: 'Using more stack than the limit; on Linux the access hits unmapped memory and the kernel kills the process with SIGSEGV.' },
      { term: 'ulimit -s', meaning: 'The shell command that shows or sets the stack size limit (in KiB) for programs started from that shell.' },
      { term: 'SIGSEGV', meaning: 'Signal 11, segmentation violation: an access to memory the process may not use.' },
      { term: 'Guard page', meaning: 'Unmapped memory below the stack, so running off the end faults instead of silently overwriting other data.' },
      { term: 'Explicit stack', meaning: 'An array (or list) your own code manages to replace the call stack when recursion becomes a loop.' },
      { term: 'Unreachable base case', meaning: 'A base case that exists but some inputs never reach, so the recursion does not stop.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'nobase', scenarios: ['nobase', 'fact', 'fib'] }, caption: 'The nobase scenario has a base case that the arguments step past. Watch the depth counter climb with no unwinding at all. The lab stops at a depth limit and explains that a real program would keep pushing frames until the stack ran out and then crash with SIGSEGV.' },
    program: {
      note: 'Step through digits_rec and see four frames pile up before the first digit prints. Then step through digits_loop: the stack array plays the role of those frames, the do-while loop pushes like the calls, and the while loop pops like the returns.',
      code: `#include <stdio.h>

// recursive: print the digits of n from left to right
void digits_rec(int n) {
    if (n >= 10) digits_rec(n / 10);        // first print everything except the last digit
    putchar('0' + n % 10);                  // then the last digit, on the way back up
}

// the same with an explicit stack: an array we push to and pop from ourselves
void digits_loop(int n) {
    int stack[10];                          // an int has at most 10 decimal digits
    int top = 0;
    do {
        stack[top++] = n % 10;              // push: like making a call
        n /= 10;
    } while (n > 0);
    while (top > 0) putchar('0' + stack[--top]);   // pop: like returning
}

int main(void) {
    digits_rec(4096);
    putchar('\\n');
    digits_loop(4096);
    putchar('\\n');
    return 0;
}
`,
    },
    internals: [
      '**Grow, then fault.** Linux grows the main thread\'s stack automatically, page by page, as deeper addresses are touched, up to the RLIMIT_STACK limit (what `ulimit -s` shows). Below that is a gap of unmapped memory. The first access past the limit faults; the kernel cannot grow the stack further, so it delivers SIGSEGV.',
      '**Raise the limit?** `ulimit -s unlimited`, or a bigger size, only moves the wall. If the depth grows with the input, a large enough input still crashes. Fix the algorithm instead.',
      '**Lost output.** Output can vanish in a crash. When stdout is a pipe or a file (a test harness, the Build & run tab), printf buffers its output and writes it later; if SIGSEGV comes first, the buffered text is lost. `fflush(stdout)` or printing to stderr makes it appear at once.',
      '**Optimization.** Our gcc compiles sum_to at -O2 into a loop: sum_to(1000000) then works, while the same source at -O0 crashes. A bug that "only crashes in the debug build", or only in the release build, is often a recursion depth problem.',
      '**Threads.** Each thread has its own stack, often smaller than deep recursion needs. With glibc a new pthread\'s default stack size follows the same limit as `ulimit -s` on typical systems, and `pthread_attr_setstacksize` can change it. Kernel code is far stricter: a Linux kernel thread has a small fixed stack (16 KiB on x86-64), so recursion is avoided there almost entirely.',
      '**Convert.** To use an explicit stack: push what each call would need (here one digit; in general the arguments and "where to resume"), loop while the stack is not empty, pop and process. Depth-first traversal of a tree or graph is the usual case (Module 7 data-structure lessons).',
    ],
    experiments: [
      'In the lab, run `nobase` with Play and watch the depth counter. Read the arguments on the top cards: which value does the base case expect, and why is it never seen?',
      'In the lab, compare `fact` with n = 10 and `fib` with n = 10: same max depth, very different total calls. Which is limited by stack, and which by time?',
      'In the program, call digits_rec(0) and digits_loop(0). Both print 0. Why does digits_loop need a do-while instead of a while to get this right?',
      'In real mode (or on your own machine), write `long sum_to(long n)` and call it with 100000, 250000 and 1000000 at -O0. Find roughly where it starts to crash, and run `ulimit -s` to compare with the 8 MiB limit.',
      'Compile the same sum_to with -O2 and run it with 1000000. Then look at the `gcc -O2 -S` output: is there still a call instruction?',
    ],
    debug: {
      realOnly: true,
      brief: 'This binary search finds 56 correctly, then crashes instead of returning -1 when asked for 95, which is not in the array. Run it, note how it dies, then find the line that causes it.',
      code: `#include <stdio.h>

// search the sorted range a[lo..hi] for key: returns its index or -1
int bs(const int a[], int lo, int hi, int key) {
    if (lo > hi) return -1;
    int mid = (lo + hi) / 2;
    if (a[mid] == key) return mid;
    if (a[mid] < key) return bs(a, mid, hi, key);
    return bs(a, lo, mid - 1, key);
}

int main(void) {
    int a[] = {2, 5, 8, 12, 16, 23, 38, 56, 72, 91};
    printf("56 is at index %d\\n", bs(a, 0, 9, 56));
    fflush(stdout);                         // show the line above right away
    printf("95 is at index %d\\n", bs(a, 0, 9, 95));
    return 0;
}
`,
      hint: 'Write the trace table for 95: lo, hi and mid for each call. What happens once hi == lo + 1?',
      rootCause: 'When a[mid] < key the code recurses on mid..hi, but a[mid] has already been checked, so the range does not always shrink. With lo = 8 and hi = 9, mid = 8 and the call is bs(a, 8, 9, 95) again, forever. The base case lo > hi becomes unreachable, every call pushes a new frame, and after well over a hundred thousand frames the 8 MiB stack is exhausted and the process is killed by SIGSEGV. (Compiled with -O2, gcc turns this tail call into a jump, and the same bug becomes an endless loop instead of a crash.)',
      fix: '`return bs(a, mid + 1, hi, key);` — exclude the middle element that was just checked, so every call works on a strictly smaller range.',
    },
    quiz: [
      { q: 'Compiled with gcc -O0 on x86-64 Linux with the default 8 MiB stack, what happens when this runs?', code: `long sum_to(long n) {
    if (n == 0) return 0;
    return n + sum_to(n - 1);
}

int main(void) {
    printf("%ld\\n", sum_to(1000000));
    return 0;
}`, options: ['It crashes with a segmentation fault (stack overflow)', 'It prints 500000500000', 'It prints a negative number because of overflow', 'The compiler refuses to compile it'], answer: 0, explain: 'A million frames of 32 bytes need about 32 MB, four times the 8 MiB limit. (At -O2 gcc turns it into a loop and it prints 500000500000, which is why the optimization level matters.)' },
      { q: 'What does count(0) do?', code: `int count(int n) {
    if (n == 10) return 0;
    return 1 + count(n + 3);
}`, options: ['Recurses until the stack overflows: n goes 0, 3, 6, 9, 12, ... and never equals 10', 'Returns 4', 'Returns 3', 'Returns 0'], answer: 0, explain: 'The base case exists but is unreachable from 0. Use a test that cannot be skipped, such as n >= 10.' },
      { q: 'On a typical Linux system, what does `ulimit -s` print?', options: ['8192', '8', '65536', 'unlimited'], answer: 0, explain: 'The stack limit in KiB: 8192 KiB = 8 MiB.' },
      { q: 'Which task is the best fit for a loop rather than recursion?', options: ['Visiting every node of a linked list with a million nodes', 'Merge sort of a million numbers', 'Generating all permutations of 8 letters', 'Parsing an arithmetic expression with nested parentheses'], answer: 0, explain: 'A recursive list walk needs one frame per node: a million frames can overflow the stack. Merge sort is only about 21 frames deep, permutations of 8 letters 9 deep, and parsers have shallow nesting.' },
    ],
    practical: { task: 'In the program, how many digits_rec frames are on the stack at the moment the first digit (4) is printed for digits_rec(4096)?', accept: ['4'], hint: 'n is 4096, 409, 40 and 4.', explain: 'digits_rec(4096) → digits_rec(409) → digits_rec(40) → digits_rec(4). The innermost call prints 4 first; each of the others prints its last digit as it resumes.' },
  }),
];
