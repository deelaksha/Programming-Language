import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-rec-limits split into two one-idea lessons: how deep recursion may go before the stack runs out, and how to
// replace recursion with a loop. No program ever overflows the stack: the overflow appears only in prose and in the
// debug exercise. Frame sizes were measured with gcc 13.3 (Ubuntu 24.04) at -O0 on x86-64 Linux.
export const parts: Lesson[] = [
  L({
    id: 'm7-rec-limits.1', title: 'The depth bound: how deep recursion can go',
    summary: 'Every active call holds a stack frame, and the stack is limited to 8 MiB. So recursion depth has a hard limit.',
    prerequisites: ['m7-rec-headtail', 'm7-rec-dc', 'm7-stack'],
    intro: [
      'Every call that has started and not yet returned keeps its **stack frame**: the return address, saved registers and its local variables. The number of calls active at once is the **recursion depth**. **Stack used = depth × frame size**, and it stays used until the calls return.',
      'The stack is a box of fixed size. On Linux the main thread gets **8 MiB** by default: the shell command ulimit -s prints `8192` (KiB). A call that needs stack past the limit touches unmapped memory, the kernel sends **SIGSEGV**, and the process dies. That is a **stack overflow**. The shell prints "Segmentation fault" and the exit status is 139 (128 + signal 11).',
      'So ask of every recursive function: how does its depth grow with the input? `sum_to(n)`, one call per number, is n + 1 deep. A function that halves its range on each call is only about log₂ n deep. A depth that grows with the size of the data is a warning sign; a depth of log n is almost always safe.',
      'The most common overflow is not big data but an **unreachable base case**: the arguments step past it, or stop moving toward it. Then the depth has no bound at all.',
    ],
    terms: [
      { term: 'Recursion depth', meaning: 'How many calls of the function are active (started, not yet returned) at the same moment.' },
      { term: 'Stack overflow', meaning: 'Using more stack than the limit. On Linux the access hits unmapped memory and the kernel kills the process with SIGSEGV.' },
      { term: 'ulimit -s', meaning: 'Shell command that shows or sets the stack size limit, in KiB, for programs started from that shell.' },
      { term: 'SIGSEGV', meaning: 'Signal 11, segmentation violation: an access to memory the process may not use.' },
      { term: 'Unreachable base case', meaning: 'A base case that exists but that some inputs never reach, so the recursion never stops.' },
    ],
    program: {
      note: 'Both functions add up 1 to 64 and both print 2080. The global depth counter goes up on entry and down on return, and max_depth keeps the highest value it reached. sum_to needs 65 frames at once (n = 64 down to 0); sum_range needs only 7, because each call halves its range (64, 32, 16, 8, 4, 2, 1). Step it and compare the call stack panel during the two calls.',
      code: `#include <stdio.h>

int depth = 0, max_depth = 0;            // how many calls are active right now, and the most ever

long sum_to(long n) {                    // one call per number: depth grows with n
    if (++depth > max_depth) max_depth = depth;
    long r = (n == 0) ? 0 : n + sum_to(n - 1);
    depth--;
    return r;
}

long sum_range(long lo, long hi) {       // split the range in half: depth grows with log n
    if (++depth > max_depth) max_depth = depth;
    long r = (lo == hi) ? lo : sum_range(lo, (lo + hi) / 2) + sum_range((lo + hi) / 2 + 1, hi);
    depth--;
    return r;
}

int main(void) {
    long s = sum_to(64);
    printf("sum_to(64)       = %ld, max depth %d\\n", s, max_depth);
    max_depth = 0;
    s = sum_range(1, 64);
    printf("sum_range(1, 64) = %ld, max depth %d\\n", s, max_depth);
    return 0;
}
`,
    },
    internals: [
      '**Frame.** How big is one frame? For `long sum_to(long n) { if (n == 0) return 0; return n + sum_to(n - 1); }`, gcc 13.3 at -O0 on x86-64 uses 32 bytes per call: 8 for the return address, 8 for the saved frame pointer (`pushq %rbp`) and 16 reserved for the local copy of n (`subq $16, %rsp`; the stack stays 16-byte aligned).',
      '**Limit.** 8 MiB / 32 bytes is about 262,000 calls. Measured on our test machine: sum_to(250000) works, sum_to(262000) crashes with SIGSEGV. Large locals make frames large: a function with a local `char buf[4096]` measured 4160 bytes per call with the same compiler and -O0, and crashed at about 2,050 nested calls.',
      '**Fault.** Linux grows the main stack page by page as deeper addresses are touched, up to the limit. Below it lies unmapped memory, so running past the limit faults instead of silently overwriting other data.',
      '**Optimize.** Optimization changes the picture. With gcc -O2, sum_to is compiled into a loop (the generated code contains no call instruction) and sum_to(1000000) prints 500000500000, while the same source at -O0 crashes. A bug that crashes only in the debug build is often a recursion depth problem. Raising the limit (`ulimit -s unlimited`) only moves the wall: if the depth grows with the input, a big enough input still crashes.',
    ],
    experiments: [
      'Example 1: sum_to(64) above is 65 calls deep. At 32 bytes per frame (gcc -O0) that is 2080 bytes of stack: nothing. sum_to(1000000) is 1,000,001 calls deep, about 32 MB. That is four times the 8 MiB limit, so at -O0 it dies with SIGSEGV.',
      'Example 2: sum_range(1, 1000000) halves its range on every call, so its depth is about log₂ 1,000,000 + 1 ≈ 21. It handles a million numbers with a few hundred bytes of stack. The work is the same as sum_to\'s; the depth is not.',
      'Example 3: `int count(int n) { if (n == 10) return 0; return 1 + count(n + 3); }` called as count(0) sees n = 0, 3, 6, 9, 12, … and never 10. The base case is unreachable, the depth has no bound, and the stack eventually overflows. Writing the test as `n >= 10` makes it impossible to skip.',
      'Change sum_to(64) to sum_to(32) in the program. Predict the max depth first (33), then run it.',
    ],
    debug: {
      brief: 'This binary search finds 56, then fails instead of returning -1 when asked for 95, which is not in the array. In the simulator it stops at the call-depth limit; compiled with gcc -O0 it prints the first line and then dies with "Segmentation fault". Find the line that causes it.',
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
    printf("95 is at index %d\\n", bs(a, 0, 9, 95));
    return 0;
}
`,
      hint: 'Write the trace table for 95: lo, hi and mid for each call. What happens once hi == lo + 1?',
      rootCause: 'When a[mid] < key the code recurses on mid..hi, but a[mid] has already been checked, so the range does not always shrink. With lo = 8 and hi = 9, mid = 8 and the call is bs(a, 8, 9, 95) again, forever. The base case lo > hi becomes unreachable, every call pushes a new frame, and the 8 MiB stack runs out: SIGSEGV. (At -O2 gcc turns this tail call into a jump, and the same bug becomes an endless loop instead of a crash.)',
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
}`, options: ['Recurses until the stack overflows: n goes 0, 3, 6, 9, 12, … and never equals 10', 'Returns 4', 'Returns 3', 'Returns 0'], answer: 0, explain: 'The base case exists but is unreachable from 0. Use a test that cannot be skipped, such as n >= 10.' },
      { q: 'On a typical Linux system, what does `ulimit -s` print?', options: ['8192', '8', '65536', 'unlimited'], answer: 0, explain: 'The stack limit in KiB: 8192 KiB = 8 MiB.' },
      { q: 'Which recursion is safe for a million items with the default stack?', options: ['Merge sort, which halves the range on every call', 'Walking a linked list one node per call', 'sum_to(n) calling sum_to(n - 1)', 'Counting down from n by 1 until 0'], answer: 0, explain: 'Halving gives a depth of about log₂ 1,000,000 ≈ 20. The other three are about a million calls deep.' },
    ],
    practical: { task: 'In the program, change sum_range(1, 64) to sum_range(1, 128) and run. What max depth does the second line print?', accept: ['8', 'max depth 8'], hint: 'Ranges of 128, 64, 32, 16, 8, 4, 2, 1 elements.', explain: 'Doubling the input adds one level: 8 frames at most. sum_to(128) would need 129.' },
  }),

  L({
    id: 'm7-rec-limits.2', title: 'Replace recursion with iteration',
    summary: 'Tail recursion becomes a plain loop. Any other recursion becomes a loop with an explicit stack you manage yourself.',
    prerequisites: ['m7-rec-limits.1'],
    intro: [
      'When the depth of a recursion grows with the data, replace it with a loop. There are two recipes.',
      '**Recipe 1:** tail recursion becomes a plain loop. A **tail call** is the last thing a function does, so nothing waits for it. The base-case test becomes the loop condition, and the arguments of the recursive call become assignments to the variables. `sum(n, acc)` calling `sum(n - 1, acc + n)` turns into `while (n != 0) { acc += n; n--; }`. Nothing piles up.',
      '**Recipe 2:** any other recursion becomes a loop with an **explicit stack**: an array your code pushes to and pops from, holding what the frames would have held. Each **push / pop** mirrors the recursion: push where the function would call, pop where it would return. The array lives where you choose (a local array, a global, the heap), can be much larger than 8 MiB, and when it is full your code can report an error instead of crashing.',
      'Keep recursion when the depth is small and bounded (divide and conquer, balanced trees, nesting with a depth limit), or when the problem is tree-shaped and a loop would need a hand-made stack anyway. Use a loop when the depth grows with the number of items, such as walking a long linked list one node per call.',
    ],
    terms: [
      { term: 'Tail call', meaning: 'A call that is the last action of a function; its result is returned unchanged.' },
      { term: 'Explicit stack', meaning: 'An array (or list) your own code manages, replacing the call stack when recursion becomes a loop.' },
      { term: 'Push / pop', meaning: 'Push adds an item on top of the stack; pop removes the top item.' },
    ],
    program: {
      note: 'Step through digits_rec and see four frames pile up before the first digit prints. Then step through digits_loop: the stack array plays the role of those frames, the do-while loop pushes like the calls, and the while loop pops like the returns. Both print 4096.',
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
      '**Frame.** In digits_rec, each frame holds one n and the place to resume (the putchar).',
      '**Push.** digits_loop stores only what is still needed after the "call": the digit n % 10. In general, converting means pushing the arguments and, if a call can return to several places, a marker for where to resume.',
      '**Size.** The explicit stack here is a local array of 10 ints (40 bytes) whatever n is, because an int has at most 10 decimal digits. For data whose depth is not bounded, put the stack on the heap and grow it, or check `top` against the capacity and report an error.',
      '**Optimize.** gcc at -O2 often turns tail calls into jumps by itself (sum_to from the previous part compiled to a loop at -O2). But C does not guarantee it, and at -O0 it does not happen. Writing the loop yourself makes the program correct at every optimization level.',
    ],
    experiments: [
      'Example 1: digits_rec(4096) calls digits_rec(409), digits_rec(40) and digits_rec(4): four frames at once. The innermost prints 4, and each of the others prints its own last digit (0, 9, 6) as it resumes. Output: 4096.',
      'Example 2: tail recursion to loop. `long sum(long n, long acc) { if (n == 0) return acc; return sum(n - 1, acc + n); }` becomes `while (n != 0) { acc = acc + n; n = n - 1; } return acc;`. sum(100, 0) and the loop with n = 100, acc = 0 both give 5050. The loop uses one frame however large n is.',
      'Example 3: digits_loop(0). The do-while body runs once before the test, so 0 is pushed and then printed: output 0. A while (n > 0) loop would test first, push nothing and print nothing.',
      'Replace digits_loop(4096) with digits_loop(2147483647), the largest int on x86-64 Linux with gcc. It pushes 10 digits, exactly filling the array.',
    ],
    debug: {
      brief: 'digits_loop prints 4096 correctly, but for 0 it prints nothing between the brackets. Step through digits_loop(0).',
      code: `#include <stdio.h>

void digits_loop(int n) {
    int stack[10];
    int top = 0;
    while (n > 0) {
        stack[top++] = n % 10;
        n /= 10;
    }
    while (top > 0) putchar('0' + stack[--top]);
}

int main(void) {
    printf("[");
    digits_loop(4096);
    printf("] [");
    digits_loop(0);
    printf("]\\n");
    return 0;
}
`,
      hint: 'How many times does the first loop body run when n starts at 0?',
      rootCause: 'The first loop tests n > 0 before its first pass, so for n = 0 nothing is pushed, top stays 0, and nothing is printed. The recursive version always prints at least one digit, because putchar runs in every call; the loop must do the same.',
      fix: 'Use a do-while: do { stack[top++] = n % 10; n /= 10; } while (n > 0); so the body runs at least once.',
    },
    quiz: [
      { q: 'Which task is the best fit for a loop rather than recursion?', options: ['Visiting every node of a linked list with a million nodes', 'Merge sort of a million numbers', 'Generating all permutations of 8 letters', 'Parsing an arithmetic expression with nested parentheses'], answer: 0, explain: 'A recursive list walk needs one frame per node: a million frames can overflow the stack. Merge sort is only about 21 frames deep, permutations of 8 letters 9 deep, and parsers have shallow nesting.' },
      { q: 'Converting this tail-recursive function to a loop, what does the recursive call become?', code: `long sum(long n, long acc) {
    if (n == 0) return acc;
    return sum(n - 1, acc + n);
}`, options: ['The assignments acc = acc + n; n = n - 1; inside a while (n != 0) loop', 'A push onto an explicit stack', 'A return statement', 'A call to a helper function'], answer: 0, explain: 'Nothing waits for a tail call to return, so its new argument values simply replace the old ones. No stack is needed.' },
      { q: 'In digits_loop, what plays the role of returning from a recursive call?', options: ['Popping: putchar(\'0\' + stack[--top])', 'Pushing: stack[top++] = n % 10', 'n /= 10', 'The test n > 0'], answer: 0, explain: 'The recursive version prints as each call returns; the loop prints as each digit is popped, in reverse order of pushing.' },
      { q: 'A program overflows the stack on large inputs because its recursion depth equals the input size. What is the real fix?', options: ['Rewrite it as a loop (with an explicit stack if needed)', 'Run ulimit -s unlimited before starting it', 'Compile with -O0', 'Add more local variables to each frame'], answer: 0, explain: 'Raising the limit only moves the wall: a larger input still crashes. -O0 and bigger frames make it worse.' },
    ],
    practical: { task: 'How many digits does digits_loop(4096) push onto its stack array?', accept: ['4', 'four'], hint: 'One push per pass of the do-while: 4096, 409, 40, 4.', explain: 'One digit per pass until n becomes 0: 6, 9, 0, 4 are pushed, then popped as 4, 0, 9, 6.' },
  }),
];
