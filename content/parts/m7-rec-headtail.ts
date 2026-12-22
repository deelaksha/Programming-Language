import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-rec-headtail split into three parts: head recursion, tail recursion, and the accumulator that turns one into the other.
export const parts: Lesson[] = [
  L({
    id: 'm7-rec-headtail.1', title: 'Head recursion',
    summary: 'Code after the recursive call runs on the way back up, in reverse order. That is head recursion.',
    prerequisites: ['m7-rec-linear'],
    intro: [
      'Where the work sits relative to the recursive call decides **when** it runs. A recursion has two phases, **winding / unwinding**: the calls pile up, then return one by one. **Code before the call runs while winding; code after the call runs while unwinding, in reverse order.**',
      'Winding goes in the order the calls are made, biggest input first. Unwinding goes the other way, smallest input first. The `countdown` function shows both: it prints n before the call and again after it, so countdown(3) prints `3 2 1 1 2 3 `. The first half is the trip down, the second half the trip back up.',
      'In **head recursion** (also called non-tail recursion), work remains after the recursive call returns. `return n * fact(n - 1);` still has to multiply when the inner call comes back. So every fact frame stays alive, waiting, until the base case is reached.',
    ],
    terms: [
      { term: 'Head recursion', meaning: 'Work remains after the recursive call returns, like the multiplication in n * fact(n − 1).' },
      { term: 'Winding / unwinding', meaning: 'Winding: the calls pile up. Unwinding: they return one by one, in reverse order.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'countdown', scenarios: ['countdown', 'fact'] }, caption: 'In countdown, watch the output line: numbers print while the stack grows and again while it shrinks. Pause each time a number appears and check whether the stack was growing or shrinking. Then switch to fact and watch each multiplication wait for the card above it to return.' },
    program: { note: 'Step through countdown(3) and watch the output appear in two halves: 3 2 1 while frames are added, 1 2 3 while they are removed. Then step fact(5): all five fact frames are on the Call stack before the first multiplication happens.', code: `#include <stdio.h>

// work BEFORE and AFTER the recursive call
void countdown(int n) {
    if (n == 0) return;
    printf("%d ", n);                       // before the call: runs on the way down
    countdown(n - 1);
    printf("%d ", n);                       // after the call: runs on the way back up
}

// head recursion: the multiplication waits for the inner call
int fact(int n) {
    if (n <= 1) return 1;
    return n * fact(n - 1);                 // still work to do after the call
}

int main(void) {
    countdown(3);
    printf("\\n");
    printf("fact(5) = %d\\n", fact(5));
    return 0;
}
` },
    internals: [
      '**Suspend.** Each waiting frame keeps its own n on the stack. When the inner call returns, execution resumes just after the call instruction in that frame.',
      '**Resume.** The code after the call reads that frame\'s own n. That is why the second half of countdown prints 1, 2, 3.',
      '**Combine.** fact(5) computes 1 × 2 × 3 × 4 × 5 during unwinding: fact(2) does the first multiplication (2 × 1), fact(5) the last (5 × 24).',
      '**Reverse.** Code after the call is how recursion visits things backwards: printing a number\'s digits left to right (the last digit is the easiest to get, but must print last), or printing a singly linked list from the end.',
    ],
    experiments: [
      'Example 1: keep only the second printf, `void up(int n) { if (n == 0) return; up(n - 1); printf("%d ", n); }`. up(3) prints `1 2 3 `. The deepest call, up(1), is the first to reach its printf.',
      'Example 2: keep only the first printf, and countdown(3) prints `3 2 1 `. Each printf runs before its frame makes the next call.',
      'Example 3: fact(4) winds down as fact(4) → fact(3) → fact(2) → fact(1). fact(1) returns 1. Then fact(2) returns 2 × 1 = 2, fact(3) returns 3 × 2 = 6, and fact(4) returns 4 × 6 = 24. Every multiplication happens on the way back.',
    ],
    debug: { brief: 'print_digits(1234) should print `1234`, but it prints `4321`. Step it and note when each digit is printed.', code: `#include <stdio.h>

// print the digits of n from left to right
void print_digits(int n) {
    if (n == 0) return;
    printf("%d", n % 10);                   // the last digit
    print_digits(n / 10);                   // the digits in front of it
}

int main(void) {
    print_digits(1234);
    printf("\\n");
    return 0;
}
`, hint: 'n % 10 is the LAST digit. Should it print before or after the digits in front of it?', rootCause: 'The printf runs before the recursive call, so each digit prints on the way down: 4 first (from 1234), then 3, 2, 1. The last digit must print after all the digits in front of it, which means after the call returns.', fix: 'Swap the two lines: `print_digits(n / 10);` then `printf("%d", n % 10);`. Now the digits print during unwinding: 1, 2, 3, 4.' },
    quiz: [
      { q: 'What does countdown(2) print?', code: `void countdown(int n) {
    if (n == 0) return;
    printf("%d ", n);
    countdown(n - 1);
    printf("%d ", n);
}`, options: ['2 1 1 2', '2 1 2 1', '1 2 2 1', '2 1'], answer: 0, explain: '2 is printed on the way down, then 1; countdown(0) returns; then 1 is printed as countdown(1) resumes, and 2 as countdown(2) resumes.' },
      { q: 'What does up(3) print?', code: `void up(int n) {
    if (n == 0) return;
    up(n - 1);
    printf("%d ", n);
}`, options: ['1 2 3', '3 2 1', '3', '0 1 2 3'], answer: 0, explain: 'The printf comes after the call, so it runs during unwinding. up(1) is the first to finish, then up(2), then up(3).' },
      { q: 'Which return statement leaves work to do after the recursive call returns?', options: ['return n * f(n - 1);', 'return f(n - 1);', 'return 0;', 'return n;'], answer: 0, explain: 'The multiplication by n can only happen once f(n − 1) has returned. That is head recursion.' },
      { q: 'While fact(5) runs (base case n <= 1), how many fact frames are on the stack at the deepest point?', options: ['5', '4', '6', '1'], answer: 0, explain: 'fact(5), fact(4), fact(3), fact(2) and fact(1) are all alive when fact(1) runs, each waiting to multiply.' },
    ],
    practical: { task: 'Change countdown(3) to countdown(4) and run. What is the first line of output? (type it exactly, with single spaces)', accept: ['4 3 2 1 1 2 3 4'], hint: 'Down from 4, then back up to 4.', explain: 'The four calls print 4 3 2 1 on the way down and 1 2 3 4 on the way back up.' },
  }),

  L({
    id: 'm7-rec-headtail.2', title: 'Tail recursion',
    summary: 'When the recursive call is the last action, its result is returned unchanged. A compiler may then turn the call into a jump.',
    prerequisites: ['m7-rec-headtail.1'],
    intro: [
      'A **tail call** is the very last thing a function does: its result (if any) is returned unchanged. In **tail recursion** every recursive call is a tail call. Euclid\'s greatest common divisor is naturally tail recursive: `return gcd(b, a % b);`.',
      'Compare that with `return n * fact(n - 1);`. When gcd\'s inner call returns, the caller only passes the value on. A frame with nothing left to do does not need to stay alive.',
      'So a compiler may reuse the current frame and replace the call with a jump back to the top of the function. That is **tail-call optimization (TCO)**. gcc does it when optimizing (-O2). But **the C standard does not require it**. At -O0 (the debugging setting, used in this app) every call gets a new frame, tail call or not. Never write C that is only correct if tail calls are optimized.',
    ],
    terms: [
      { term: 'Tail call', meaning: 'A call that is the last action of a function; its result is returned unchanged.' },
      { term: 'Tail recursion', meaning: 'Recursion in which every recursive call is a tail call.' },
      { term: 'Tail-call optimization (TCO)', meaning: 'The compiler turns a tail call into a jump that reuses the current frame, so the stack does not grow.' },
    ],
    program: { note: 'Step gcd(48, 18): the frames are (48, 18), (18, 12), (12, 6), (6, 0), and 6 is passed straight back through every frame with no further work. count_down prints before its call and does nothing after it, so it is tail recursive too. In this simulator every call still gets its own frame.', code: `#include <stdio.h>

// greatest common divisor (Euclid): the recursive call is the last action
int gcd(int a, int b) {
    if (b == 0) return a;
    return gcd(b, a % b);                   // tail call: its result is returned unchanged
}

// tail recursion in a void function: nothing happens after the call
void count_down(int n) {
    if (n == 0) { printf("go\\n"); return; }
    printf("%d ", n);
    count_down(n - 1);                      // the very last thing count_down does
}

int main(void) {
    printf("gcd(48, 18) = %d\\n", gcd(48, 18));
    count_down(3);
    return 0;
}
` },
    internals: [
      '**Compile at -O0.** Checked on x86-64 Linux with gcc 13.3: `gcc -std=c17 -O0 -S` on this program produces a `call gcd` instruction inside gcd and a `call count_down` inside count_down. Each recursive call pushes a return address and builds a new frame. `-O1` keeps both calls.',
      '**Compile at -O2.** With `gcc -std=c17 -O2 -S`, neither gcd nor count_down calls itself any more. The tail calls became jumps, so each runs as a loop in a single frame. gcc even copies the gcd loop into main (inlining), so main does not call gcd at all.',
      '**Run.** This is a gcc optimization, not a C rule. Another compiler, another optimization level, or a function that passes the address of one of its locals to the callee may keep a real call. The C source alone decides correctness; the optimization only saves stack.',
    ],
    experiments: [
      'Example 1: gcd(48, 18) → gcd(18, 12) → gcd(12, 6) → gcd(6, 0), which returns 6. Each frame above returns that 6 unchanged: the answer is complete at the deepest call.',
      'Example 2: `return f(n - 1) + 1;` looks like it ends with the call, but it is not a tail call. The + 1 happens after f returns. The same is true of `return n * fact(n - 1);`.',
      'Example 3: compile a file holding only gcd with `gcc -std=c17 -O0 -S g.c`, then with `gcc -std=c17 -O2 -S g.c`, and search g.s for `call`. The -O0 output has `call gcd`; with gcc 13.3 on x86-64 the -O2 output has no call instruction.',
    ],
    debug: { brief: 'gcd should print 6 and 7, but it prints 0 for every input. Step gcd(7, 21) and look at the arguments of the deepest call.', code: `#include <stdio.h>

// greatest common divisor (Euclid)
int gcd(int a, int b) {
    if (b == 0) return b;
    return gcd(b, a % b);
}

int main(void) {
    printf("gcd(48, 18) = %d\\n", gcd(48, 18));
    printf("gcd(7, 21) = %d\\n", gcd(7, 21));
    return 0;
}
`, hint: 'When b reaches 0, which parameter holds the answer?', rootCause: 'The base case is reached exactly when b == 0, so returning b always returns 0. The divisor is in a: gcd(7, 21) → gcd(21, 7) → gcd(7, 0), and the answer is a = 7. Because every recursive call is a tail call, that wrong 0 is passed back unchanged.', fix: '`if (b == 0) return a;`' },
    quiz: [
      { q: 'Which return statement is a tail call?', options: ['return f(n - 1, acc + n);', 'return n * f(n - 1);', 'return f(n - 1) + 1;', 'return 1 + f(n - 1, acc);'], answer: 0, explain: 'Only the first returns the call\'s result unchanged. The others must still multiply or add after the call returns.' },
      { q: 'How many calls to gcd (including the first) does gcd(48, 18) make?', code: `int gcd(int a, int b) {
    if (b == 0) return a;
    return gcd(b, a % b);
}`, options: ['4', '3', '6', '18'], answer: 0, explain: '(48, 18), (18, 12), (12, 6), (6, 0): four calls.' },
      { q: 'Compiled with gcc -O0, how many count_down frames exist at the deepest point of count_down(1000)?', options: ['1001: at -O0 every call gets its own frame', 'One: tail calls never use extra frames in C', 'One: the C standard requires tail-call optimization', 'Zero: the compiler computes it at compile time'], answer: 0, explain: 'C does not require tail-call optimization. gcc does it at -O2, but at -O0 each call (n = 1000 down to 0) is a real call with a new frame.' },
      { q: 'Is `void count_down(int n) { ...; printf("%d ", n); count_down(n - 1); }` tail recursive?', options: ['Yes: nothing runs after the recursive call', 'No: void functions cannot be tail recursive', 'No: the printf comes first', 'Only if it returns an int'], answer: 0, explain: 'The recursive call is the last action; work before the call does not matter.' },
    ],
    practical: { task: 'Change gcd(48, 18) to gcd(21, 14) and run. What number does the first line print?', accept: ['7', 'gcd(21, 14) = 7'], hint: '(21, 14) → (14, 7) → (7, 0).', explain: 'When b reaches 0, a holds 7, and every frame passes it back unchanged.' },
  }),

  L({
    id: 'm7-rec-headtail.3', title: 'Accumulator',
    summary: 'An extra parameter carries the partial answer down the calls. That turns head recursion into tail recursion.',
    prerequisites: ['m7-rec-headtail.2'],
    intro: [
      'fact is head recursive because the multiplication waits for the inner call. The fix is an **accumulator**: an extra parameter that carries the partial answer **down** the calls instead of building it **up** on the way back.',
      'fact_acc(5, 1) → fact_acc(4, 5) → fact_acc(3, 20) → fact_acc(2, 60) → fact_acc(1, 120), which returns 120. The answer is complete at the deepest call. Every frame above just passes it back, so `return fact_acc(n - 1, acc * n);` is a tail call.',
      'The first call must start the accumulator at the **identity value** of the operation, the value that changes nothing: **1 for a product, 0 for a sum**. A small **wrapper** such as `int factorial(int n) { return fact_acc(n, 1); }` hides that detail from callers.',
    ],
    terms: [
      { term: 'Accumulator', meaning: 'An extra parameter that carries the partial result down the chain of calls.' },
      { term: 'Identity value', meaning: 'The start value that leaves the result unchanged: 1 for multiplication, 0 for addition.' },
      { term: 'Wrapper', meaning: 'A small function that calls the real one with the right starting arguments.' },
    ],
    lab: { id: 'recursion', props: { scenario: 'facttail', scenarios: ['facttail', 'fact'] }, caption: 'Compare facttail with fact. In facttail stop at the deepest card and read acc: the answer is already there before any return happens. In fact the deepest card knows only 1, and the product is built while the cards return.' },
    program: { note: 'Compare fact and fact_acc in the Call stack panel. fact\'s frames multiply on the way back up; fact_acc\'s frames carry acc = 1, 5, 20, 60, 120 on the way down, and the returns only pass 120 back. factorial is a wrapper that supplies the starting value 1.', code: `#include <stdio.h>

// head recursion: the product is built on the way back up
int fact(int n) {
    if (n <= 1) return 1;
    return n * fact(n - 1);
}

// accumulator: the partial product travels down in acc
int fact_acc(int n, int acc) {
    if (n <= 1) return acc;                 // the answer is already complete
    return fact_acc(n - 1, acc * n);        // tail call
}

// a wrapper hides the starting value of the accumulator
int factorial(int n) { return fact_acc(n, 1); }

int main(void) {
    printf("fact(5) = %d\\n", fact(5));
    printf("fact_acc(5, 1) = %d\\n", fact_acc(5, 1));
    printf("factorial(6) = %d\\n", factorial(6));
    return 0;
}
` },
    internals: [
      '**Direction.** An accumulator moves the work from unwinding to winding. fact computes 1 × 2 × 3 × 4 × 5 on the way back; fact_acc computes 5 × 4 × 3 × 2 × 1 on the way down. For multiplication the result is the same. When order matters (building a number digit by digit, or a list), the two versions give reversed results.',
      '**Compile.** Checked on x86-64 Linux with gcc 13.3: with `-O0 -S`, fact_acc contains `call fact_acc`; with `-O2 -S` it contains no call, and neither does plain fact. At -O2 gcc can introduce an accumulator itself for a simple multiplication or addition.',
      '**Run.** Writing the accumulator yourself makes the function a tail call in the source. Its stack use still depends on the compiler and its flags.',
    ],
    experiments: [
      'Example 1: fact_acc(4, 1) runs the frames (4, 1), (3, 4), (2, 12), (1, 24). The base case returns acc, 24, and the three frames above pass it back unchanged.',
      'Example 2: a tail-recursive sum: `int sum_acc(int n, int acc) { if (n == 0) return acc; return sum_acc(n - 1, acc + n); }`. sum_acc(4, 0) runs (4, 0), (3, 4), (2, 7), (1, 9), (0, 10) and returns 10. A sum starts at 0, its identity.',
      'Example 3: order matters when building a number: `int rev_num(int n, int acc) { if (n == 0) return acc; return rev_num(n / 10, acc * 10 + n % 10); }`. rev_num(123, 0) runs (123, 0), (12, 3), (1, 32), (0, 321) and returns 321. The accumulator collects the digits last digit first.',
    ],
    debug: { brief: 'This tail-recursive factorial prints 0 for every n. Step into factorial(3) and watch acc in each frame.', code: `#include <stdio.h>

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
`, hint: 'What is 0 multiplied by anything?', rootCause: 'The accumulator starts at 0. Every level multiplies it, and 0 × n is still 0, so the base case returns 0. The starting value of an accumulator must be the identity of the operation; for multiplication that is 1.', fix: '`return fact_acc(n, 1);` (an accumulator collecting a sum would start at 0).' },
    quiz: [
      { q: 'During fact_acc(4, 1), what is acc in the frame where n == 1?', code: `int fact_acc(int n, int acc) {
    if (n <= 1) return acc;
    return fact_acc(n - 1, acc * n);
}`, options: ['24', '1', '4', '12'], answer: 0, explain: 'The frames are (4, 1), (3, 4), (2, 12), (1, 24). The answer is complete before any return happens.' },
      { q: 'sum_acc(n, acc) returns 1 + 2 + … + n using an accumulator. What should the first call pass as acc?', options: ['0', '1', 'n', '-1'], answer: 0, explain: '0 is the identity of addition: adding it changes nothing.' },
      { q: 'What does rev_num(123, 0) return?', code: `int rev_num(int n, int acc) {
    if (n == 0) return acc;
    return rev_num(n / 10, acc * 10 + n % 10);
}`, options: ['321', '123', '6', '0'], answer: 0, explain: 'The frames are (123, 0), (12, 3), (1, 32), (0, 321). The accumulator collects the last digit first, so the order is reversed.' },
      { q: 'Which line turns `return n + sum(n - 1);` into a tail call using an accumulator acc?', options: ['return sum_acc(n - 1, acc + n);', 'return n + sum_acc(n - 1, acc);', 'return sum_acc(n, acc) + n;', 'return acc + sum(n - 1);'], answer: 0, explain: 'The addition moves into the argument, so nothing is left to do after the call returns.' },
    ],
    practical: { task: 'Change factorial(6) to factorial(7) and run. What number does the last line print?', accept: ['5040', 'factorial(7) = 5040'], hint: '7 × 720.', explain: 'fact_acc(7, 1) carries acc = 7, 42, 210, 840, 2520, 5040 down to n == 1, which returns 5040.' },
  }),
];
