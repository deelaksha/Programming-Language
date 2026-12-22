import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

const c = String.raw; // C source below is written exactly as the learner sees it

// m7-rec-hanoi split into 2 one-idea lessons (CURRICULUM_RESTRUCTURING.md, section 9).
export const parts: Lesson[] = [
  L({
    id: 'm7-rec-hanoi.1', title: 'Towers of Hanoi',
    summary: 'Move n - 1 disks out of the way, move the biggest, move the n - 1 back on top: 2ⁿ - 1 moves.',
    prerequisites: ['m7-rec-tree'],
    intro: [
      'The **Towers of Hanoi**: n disks of different sizes sit on peg A, biggest at the bottom. Move them all to peg C, one disk at a time, never putting a bigger disk on a smaller one. Peg B is the **spare peg**. Planning this move by move is confusing. Thinking recursively makes it almost obvious.',
      'Look only at the **biggest** disk, n. It can move only when everything above it is gone and peg C is empty. So: (1) move the n - 1 smaller disks from A to B, using C as the spare; (2) move disk n from A to C; (3) move the n - 1 smaller disks from B to C, using A as the spare. Steps 1 and 3 are the same problem with one disk fewer and the pegs renamed: a **subproblem**. Take the leap of faith, trust that `hanoi(n - 1, ...)` works, and the whole solution is three lines.',
      'Count the moves: M(n) = M(n - 1) + 1 + M(n - 1) = 2M(n - 1) + 1, with M(0) = 0. So M(1) = 1, M(2) = 3, M(3) = 7, and in general **M(n) = 2ⁿ - 1**, which is also the minimum possible. 10 disks need 1023 moves; 64 disks need about 1.8 × 10¹⁹.',
    ],
    terms: [
      { term: 'Towers of Hanoi', meaning: 'A puzzle: move a stack of disks between three pegs without ever putting a larger disk on a smaller one.' },
      { term: 'Subproblem', meaning: 'A smaller instance of the same problem: here, moving n - 1 disks between two pegs.' },
      { term: 'Spare peg', meaning: 'The peg that is neither source nor target of the current call. Its role changes from call to call.' },
    ],
    program: {
      code: c`#include <stdio.h>

int moves = 0;

// move n disks from peg 'from' to peg 'to', using 'via' as the spare
void hanoi(int n, char from, char to, char via) {
    if (n == 0) return;                     // no disks: nothing to do
    hanoi(n - 1, from, via, to);            // 1. clear the n-1 smaller disks onto the spare
    moves++;
    printf("move %d: disk %d from %c to %c\n", moves, n, from, to);   // 2. move the biggest
    hanoi(n - 1, via, to, from);            // 3. put the smaller ones back on top of it
}

int main(void) {
    hanoi(3, 'A', 'C', 'B');
    printf("%d moves\n", moves);
    return 0;
}
`,
      note: 'Step into hanoi(3, ...) and compare each frame\'s from, to and via in the Call stack panel: the roles of the pegs rotate from level to level. moves counts the moves as they are printed; move 4 is disk 3, the biggest, going from A to C, exactly in the middle.',
    },
    internals: [
      '**Pass the pegs.** The pegs are just parameters. The same function body works at every level because each frame gets its own copy of from, to and via, passed in a different order.',
      '**Branch twice.** hanoi is tree recursion with two calls, like fib, but a memo cannot help: every move must actually be printed. The 2ⁿ - 1 moves are the answer itself, so no algorithm can be faster. The recursion depth, though, is only n + 1 (hanoi(n) down to hanoi(0)).',
      '**Count disk moves.** Disk k moves exactly 2ⁿ⁻ᵏ times: the smallest disk moves on every other move (2ⁿ⁻¹ times) and the biggest exactly once. In the 3-disk solution disk 1 moves 4 times, disk 2 twice, disk 3 once.',
      '**Count calls.** hanoi(n) makes 2ⁿ⁺¹ - 1 calls in total: one per move plus 2ⁿ calls with n == 0 that do nothing. For 3 disks that is 15 calls for 7 moves.',
    ],
    experiments: [
      'Example 1: hanoi(1, A, C, B). hanoi(0, ...) does nothing, disk 1 moves from A to C, hanoi(0, ...) does nothing. One move.',
      'Example 2: hanoi(2, A, C, B). Step 1 is hanoi(1, A, B, C): disk 1 from A to B. Step 2: disk 2 from A to C. Step 3 is hanoi(1, B, C, A): disk 1 from B to C. Three moves, and disk 1 never sits under disk 2.',
      'Example 3: hanoi(3, A, C, B). Step 1 is the 2-disk solution with C and B swapped (A to C, A to B, C to B): 3 moves leave disks 1 and 2 on B. Move 4 is disk 3 from A to C. Step 3 is the 2-disk solution from B to C with A as the spare: 3 more. Total 3 + 1 + 3 = 7.',
      'In the program, change hanoi(3, ...) to hanoi(4, ...). Before you run it, predict which disk moves on move 8.',
    ],
    debug: {
      brief: 'This Hanoi solver prints 7 moves, but they break the rules: at one point disk 3 is moved while disk 1 is still sitting on top of it, and the disks do not end on peg C. Follow the pegs move by move.',
      code: c`#include <stdio.h>

void hanoi(int n, char from, char to, char via) {
    if (n == 0) return;
    hanoi(n - 1, from, via, to);
    printf("move disk %d from %c to %c\n", n, from, to);
    hanoi(n - 1, via, from, to);
}

int main(void) {
    hanoi(3, 'A', 'C', 'B');
    return 0;
}
`,
      hint: 'After the biggest disk has moved to its target, where must the smaller disks go: back to the source, or onto the target?',
      rootCause: 'The third step moves the n - 1 smaller disks from the spare back to the SOURCE peg instead of onto the target. So inside hanoi(2, A, B, C), disk 1 goes from C back to A, on top of disk 3, and the next move takes disk 3 out from under it. The argument order of the second recursive call is wrong.',
      fix: '`hanoi(n - 1, via, to, from);`: the smaller disks go from the spare to the target, using the source as the new spare.',
    },
    quiz: [
      { q: 'How many moves does hanoi print for 5 disks?', options: ['31', '32', '25', '10'], answer: 0, explain: '2⁵ - 1 = 31.' },
      { q: 'For hanoi(3, \'A\', \'C\', \'B\'), what is the 4th move printed?', options: ['disk 3 from A to C', 'disk 1 from B to A', 'disk 2 from A to B', 'disk 1 from A to C'], answer: 0, explain: 'The first 3 moves clear disks 1 and 2 onto B; the 4th moves the biggest disk. It is always the middle move, number 2ⁿ⁻¹.' },
      { q: 'With 4 disks, how many times does disk 1 (the smallest) move?', options: ['8', '4', '1', '15'], answer: 0, explain: 'Disk k moves 2ⁿ⁻ᵏ times, so disk 1 moves 2³ = 8 times out of 15 moves: every other move.' },
      { q: 'What is the maximum number of hanoi frames on the stack at once during hanoi(3, ...)?', options: ['4', '3', '7', '15'], answer: 0, explain: 'hanoi(3), hanoi(2), hanoi(1) and hanoi(0): n + 1 frames.' },
    ],
    practical: { task: 'Change hanoi(3, ...) to hanoi(4, ...) and run. How many moves does it report?', accept: ['15', '15 moves'], hint: '2⁴ - 1.', explain: 'Twice the 3-disk solution (7 + 7) plus one move of disk 4: 15.' },
  }),

  L({
    id: 'm7-rec-hanoi.2', title: 'Mutual recursion',
    summary: 'Two functions that call each other. A prototype declares the second one so the first can call it.',
    prerequisites: ['m7-rec-hanoi.1'],
    intro: [
      '**Mutual recursion** is recursion through more than one function: f calls g, and g calls f. Each call is still an ordinary call with its own stack frame. The stack simply alternates between the two functions.',
      'A toy example: `is_even(n)` returns 1 if n is 0, and otherwise asks `is_odd(n - 1)`. `is_odd(n)` returns 0 if n is 0, and otherwise asks `is_even(n - 1)`. Each call moves n one step closer to the base case, n == 0, which is where the answer comes from. Every frame above passes it back unchanged.',
      'C reads a file from top to bottom, and **a function must be declared before it is called**. is_even calls is_odd, which is defined below it, so the file declares is_odd first with a **prototype**, a forward declaration: `int is_odd(int n);`. The prototype gives the name, return type and parameter types; the body comes later.',
      'The real-world home of mutual recursion is the **recursive-descent parser**: one function per grammar rule, calling each other as the input nests.',
    ],
    terms: [
      { term: 'Mutual recursion', meaning: 'Two or more functions that call each other in a cycle.' },
      { term: 'Prototype (forward declaration)', meaning: 'A declaration such as `int is_odd(int n);` that lets code call a function defined later in the file.' },
      { term: 'Recursive-descent parser', meaning: 'A parser with one function per grammar rule. Nested input such as parentheses leads to nested calls.' },
    ],
    program: {
      code: c`#include <stdio.h>

int calls = 0;
int is_odd(int n);                  // prototype: is_odd is defined below but used first

int is_even(int n) {
    calls++;
    return n == 0 ? 1 : is_odd(n - 1);      // n is even exactly when n - 1 is odd
}

int is_odd(int n) {
    calls++;
    return n == 0 ? 0 : is_even(n - 1);     // n is odd exactly when n - 1 is even
}

int main(void) {
    for (int n = 3; n <= 4; n++) {
        calls = 0;
        int e = is_even(n);
        printf("is_even(%d) = %d after %d calls\n", n, e, calls);
    }
    int o = is_odd(7);
    printf("is_odd(7) = %d\n", o);
    return 0;
}
`,
      note: 'Step through is_even(4) and watch the Call stack panel: is_even, is_odd, is_even, is_odd, is_even, five frames that alternate. The base case is reached in is_even(0), which returns 1, and that 1 is passed back unchanged through every frame. calls shows n + 1 calls for is_even(n).',
    },
    internals: [
      '**Declare.** Without the prototype, gcc in C17 mode reports an implicit declaration of is_odd: a warning in gcc 12 and 13, an error from gcc 14 on. Every function must be declared before it is called.',
      '**Recurse.** is_even(n) makes n + 1 calls and reaches depth n + 1, so is_even(10000000) compiled with -O0 would overflow the stack, while `n % 2 == 0` is instant. Mutual recursion is a teaching tool here, not a good way to test parity. Both calls are tail calls, so gcc -O2 can turn them into jumps, but you should not depend on that.',
      '**Parse.** The real-world use of mutual recursion is the **recursive-descent parser**, behind many compilers and calculators. To parse `2 * (3 + 4)`, a function expr parses sums by calling term; term parses products by calling factor; and factor, on seeing `(`, calls expr again for the inside of the parentheses. The recursion depth equals the nesting depth of the input, so real parsers limit how deeply input may nest.',
    ],
    experiments: [
      'Example 1: is_odd(3). is_odd(3) → is_even(2) → is_odd(1) → is_even(0), which returns 1. Four calls, and the 1 travels back through all four frames: 3 is odd.',
      'Example 2: is_even(5). is_even(5) → is_odd(4) → is_even(3) → is_odd(2) → is_even(1) → is_odd(0), which returns 0. Six calls; the last one is an is_odd call, and 5 is not even.',
      'Example 3: is_even(0) returns 1 straight away, in 1 call, without ever calling is_odd. The prototype is still needed: the compiler checks the call to is_odd inside is_even whether or not it runs.',
      'In the program, add a printf of n at the start of is_even and is_odd, and run is_odd(7). Write down the chain of calls it shows.',
    ],
    debug: {
      brief: 'This parity checker says every number is both even and odd: it prints `even 1, odd 1` on every line. Trace is_odd(1) by hand.',
      code: c`#include <stdio.h>

int is_odd(int n);

int is_even(int n) { return n == 0 ? 1 : is_odd(n - 1); }
int is_odd(int n)  { return n == 0 ? 1 : is_even(n - 1); }

int main(void) {
    for (int n = 0; n < 5; n++)
        printf("%d: even %d, odd %d\n", n, is_even(n), is_odd(n));
    return 0;
}
`,
      hint: 'Every chain of calls ends at a call with n == 0. What does each function return there?',
      rootCause: 'is_odd\'s base case returns 1: it claims that 0 is odd. Every chain ends in is_even(0) or is_odd(0), and both now return 1, which is passed back unchanged, so every call returns 1.',
      fix: '`int is_odd(int n)  { return n == 0 ? 0 : is_even(n - 1); }`: 0 is not odd.',
    },
    quiz: [
      { q: 'What does is_odd(3) return, and how many calls in total (is_even and is_odd together) does it make?', code: c`int is_odd(int n);
int is_even(int n) { return n == 0 ? 1 : is_odd(n - 1); }
int is_odd(int n)  { return n == 0 ? 0 : is_even(n - 1); }`, options: ['1, after 4 calls', '0, after 4 calls', '1, after 3 calls', '1, after 1 call'], answer: 0, explain: 'is_odd(3) → is_even(2) → is_odd(1) → is_even(0), which returns 1. That 1 is passed back unchanged through all four frames.' },
      { q: 'Why does the program declare `int is_odd(int n);` before is_even?', options: ['is_even calls is_odd, and a function must be declared before it is called', 'Without it is_odd would run twice', 'Prototypes make functions faster', 'is_odd is a library function'], answer: 0, explain: 'The compiler reads top to bottom. The prototype tells it is_odd\'s return and parameter types before the call in is_even.' },
      { q: 'For is_even(5), which function makes the last call, and what does that call return?', options: ['is_odd(0), returning 0', 'is_even(0), returning 1', 'is_odd(1), returning 1', 'is_even(1), returning 0'], answer: 0, explain: 'is_even(5) → is_odd(4) → is_even(3) → is_odd(2) → is_even(1) → is_odd(0), which returns 0.' },
      { q: 'How many is_even and is_odd frames are on the stack at the deepest point of is_even(n)?', options: ['n + 1', 'n / 2', '2', '2n'], answer: 0, explain: 'n drops by 1 per call, from n down to 0: n + 1 frames.' },
    ],
    practical: { task: 'Change the loop in main to run for n = 10 only (n = 10; n <= 10). How many calls does the output report?', accept: ['11', '11 calls'], hint: 'n + 1.', explain: 'is_even(10) calls down through 9, 8, ..., 0: 11 calls.' },
  }),
];
