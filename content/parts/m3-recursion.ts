import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-recursion split into three one-idea lessons: the base case, the recursive step, stack depth.
export const parts: Lesson[] = [
  L({
    id: 'm3-recursion.1', title: 'Base case',
    summary: 'A recursive function calls itself. Its base case is the input where it stops.',
    prerequisites: ['m3-callstack', 'm3-if'],
    intro: [
      'A function may call itself. That is **recursion**, and a function that does it is a **recursive function**. Each call is an ordinary nested call: the caller pauses, the new call gets its own frame, and the caller resumes when it returns.',
      'A recursive function must have a **base case**: an input for which it returns WITHOUT calling itself. It is the bottom step of the stairs, where the chain of calls stops. Write it first, as an if at the top of the function.',
      '**Every other call must move closer to the base case**, for example by calling itself with n - 1. If the base case is never reached, the calls never stop. The next parts show how each step works and what happens to the stack.',
    ],
    terms: [
      { term: 'Recursion', meaning: 'A function calling itself.' },
      { term: 'Recursive function', meaning: 'A function that contains a call to itself.' },
      { term: 'Base case', meaning: 'The input for which a recursive function returns without calling itself.' },
    ],
    program: { code: `#include <stdio.h>\n\nvoid countdown(int n) {\n    if (n == 0) {\n        printf("liftoff\\n");  // base case: no further call\n        return;\n    }\n    printf("%d\\n", n);\n    countdown(n - 1);           // call itself with a smaller n\n}\n\nint main(void) {\n    countdown(3);\n    return 0;\n}\n`, note: 'Step into each call. countdown(3) prints 3 and calls countdown(2), which prints 2, and so on. countdown(0) hits the base case: it prints liftoff and returns without calling itself, and then every paused call returns in turn.' },
    internals: [
      '**An ordinary call.** To the CPU a recursive call is like any other call: the return address is saved and a new frame is made. Nothing special marks a function as recursive.',
      '**Test every time.** The base-case test runs at the start of every call. In countdown(3) it is checked four times (n = 3, 2, 1, 0) and is true only the last time.',
    ],
    experiments: [
      'Example 1: call `countdown(0)` from main. The program prints only `liftoff`: the first call is already the base case, so no recursive call is made.',
      'Example 2: change the base case to `if (n == 1)`. countdown(3) now prints 3, 2 and liftoff. The base case decides where the counting stops.',
      'Example 3: `int sum_to(int n) { if (n == 0) return 0; return n + sum_to(n - 1); }`. sum_to(3) calls sum_to(2), sum_to(1) and sum_to(0). sum_to(0) is the base case and returns 0, so the result is 3 + 2 + 1 + 0 = 6.',
    ],
    debug: { brief: 'This sum function never stops. Step it and watch the call stack.', code: `#include <stdio.h>\n\nint sum_to(int n) {\n    if (n == 0) return 0;\n    return n + sum_to(n - 2);\n}\n\nint main(void) {\n    printf("%d\\n", sum_to(5));\n    return 0;\n}\n`, hint: 'Which values does n take? Does it ever equal 0?', rootCause: 'n goes 5, 3, 1, -1, -3 … and skips 0, so the base case is never reached. The calls go on until the simulator stops at its depth limit.', fix: 'Use if (n <= 0) return 0; so every value at or below zero stops, or recurse with n - 1.' },
    quiz: [
      { q: 'What is a base case?', options: ['An input for which the function returns without calling itself', 'The first call made from main', 'The largest input the function accepts', 'The line where the function calls itself'], answer: 0, explain: 'The base case is what stops the recursion.' },
      { q: 'With the lesson program, what does `countdown(1);` print?', options: ['1, then liftoff', 'Only liftoff', 'Only 1', '1, then 0, then liftoff'], answer: 0, explain: 'countdown(1) prints 1 and calls countdown(0), which is the base case and prints liftoff.' },
      { q: 'This factorial function is called as factorial(4). Which call stops the recursion?', code: `int factorial(int n) {\n    if (n <= 1) return 1;\n    return n * factorial(n - 1);\n}`, options: ['factorial(1): n <= 1 is true, so it returns 1 without calling itself', 'factorial(0), when n reaches zero', 'factorial(4), the first call', 'None: it stops when the stack runs out'], answer: 0, explain: 'The base case is checked first in every call. At n = 1 the test n <= 1 is true, so no factorial(0) call is ever made.' },
      { q: 'sum_to has the base case `if (n == 0) return 0;` and calls sum_to(n - 2). For which starting value does it stop?', options: ['4', '5', '3', '1'], answer: 0, explain: 'From 4 the values are 4, 2, 0, which reaches the base case. Odd starting values skip 0 and never stop.' },
    ],
    practical: { task: 'Change main to call countdown(5). How many lines are printed?', accept: ['6', 'six'], hint: 'Five numbers, then the base case.', explain: '5, 4, 3, 2, 1 and liftoff: six lines.' },
  }),

  L({
    id: 'm3-recursion.2', title: 'Recursive step',
    summary: 'The recursive step hands a smaller version of the problem to an inner call, then combines its answer on the way back.',
    prerequisites: ['m3-recursion.1'],
    intro: [
      'The **recursive step** is the part of the function that calls itself. It hands a smaller version of the same problem to the inner call, then uses the answer. **Factorial** is the classic example: `factorial(n) = n × factorial(n − 1)`, with the base case factorial(1) = 1.',
      'In `return n * factorial(n - 1);` the multiplication cannot happen yet: it needs the value of factorial(n - 1). So the current call pauses, keeps its own n in its frame, and waits for the inner call to return.',
      '**The work runs in two directions.** On the way down, the calls are made with smaller and smaller n until the base case. On the way back up, each paused call gets a result, combines it with its own n, and returns the answer to its caller.',
    ],
    terms: [
      { term: 'Recursive step', meaning: 'The part of a recursive function that calls itself on a smaller input and uses the result.' },
      { term: 'Factorial', meaning: 'n! = n × (n − 1) × … × 1; for example 4! = 24.' },
    ],
    program: { code: `#include <stdio.h>\n\nint factorial(int n) {\n    if (n <= 1) {\n        return 1;                       // base case\n    }\n    int below = factorial(n - 1);       // recursive step: smaller problem\n    printf("factorial(%d) = %d * %d = %d\\n", n, n, below, n * below);\n    return n * below;\n}\n\nint main(void) {\n    printf("4! = %d\\n", factorial(4));\n    return 0;\n}\n`, note: 'Nothing is printed on the way down: each call stops at the line int below = ... and waits. The printf lines appear on the way back up, smallest first: factorial(2), then 3, then 4, each multiplying its own n by the result from below.' },
    internals: [
      '**Down.** Each call gets its own frame, and each paused call\'s n lives there. That is why factorial(4) still has n = 4 when factorial(3) finally returns 6.',
      '**Back up.** The saved return address brings execution back into the middle of the statement, to finish the assignment to below.',
      '**Limits.** An int on x86-64 Linux holds values up to 2147483647. 12! = 479001600 fits, but 13! = 6227020800 does not. Signed overflow is undefined behaviour, so factorial(13) gives no reliable answer.',
    ],
    experiments: [
      'Example 1: call `factorial(3)`. The program prints `factorial(2) = 2 * 1 = 2`, then `factorial(3) = 3 * 2 = 6`, then `4! = 6`. The label in main is fixed text; only the value changed.',
      'Example 2: `int f(int n) { if (n == 0) return 1; return 2 * f(n - 1); }`. f(3) returns 8: f(0) = 1, f(1) = 2, f(2) = 4, f(3) = 8. Each level doubles what the level below returned.',
      'Example 3: `void up(int n) { if (n == 0) return; up(n - 1); printf("%d ", n); }`. up(3) prints `1 2 3 `. The printf comes after the recursive call, so it runs on the way back up, deepest call first.',
    ],
    debug: { brief: 'This factorial never finishes. Step it and watch n in each new frame.', code: `#include <stdio.h>\n\nint factorial(int n) {\n    if (n <= 1) {\n        return 1;\n    }\n    return n * factorial(n);\n}\n\nint main(void) {\n    printf("%d\\n", factorial(4));\n    return 0;\n}\n`, hint: 'Is the inner call given a smaller problem?', rootCause: 'The recursive step calls factorial(n) with the same n, so every call is exactly like the one before and the base case n <= 1 is never reached. The calls go on until the simulator stops at its depth limit.', fix: 'Make the problem smaller: return n * factorial(n - 1);' },
    quiz: [
      { q: 'factorial(3) reaches `return n * factorial(n - 1);`. What happens next?', options: ['factorial(2) is called in a new frame; the multiplication by 3 waits until that call returns', '3 * 2 is computed immediately and returned', 'factorial(3) returns 3 to its caller', 'factorial(4) resumes'], answer: 0, explain: 'The multiplication needs the value of factorial(2), so that call must run (and finish) first. factorial(3) stays paused on the stack meanwhile.' },
      { q: 'What does f(3) return?', code: `int f(int n) {\n    if (n == 0) return 1;\n    return 2 * f(n - 1);\n}`, options: ['8', '6', '4', '16'], answer: 0, explain: 'f(0) = 1, f(1) = 2, f(2) = 4, f(3) = 8: each level doubles what the call below it returned. 6 is 3 × 2 × 1, which would be multiplying by n instead of 2.' },
      { q: 'What does up(3) print?', code: `void up(int n) {\n    if (n == 0) return;\n    up(n - 1);\n    printf("%d ", n);\n}`, options: ['1 2 3 ', '3 2 1 ', '0 1 2 3 ', 'Nothing'], answer: 0, explain: 'Each call makes its recursive call before printing, so the prints happen on the way back up: up(1) prints first, up(3) last.' },
      { q: 'In the lesson program, which line is printed first?', options: ['factorial(2) = 2 * 1 = 2', 'factorial(4) = 4 * 6 = 24', '4! = 24', 'factorial(1) = 1 * 1 = 1'], answer: 0, explain: 'factorial(1) is the base case and prints nothing. factorial(2) is the first call to receive a result, so it prints first.' },
    ],
    practical: { task: 'Run the program. What does factorial(3) print as its result (the last number on its line)?', accept: ['6'], hint: '3 * factorial(2)', explain: 'factorial(2) returns 2, and 3 * 2 = 6.' },
  }),

  L({
    id: 'm3-recursion.3', title: 'Stack depth',
    summary: 'Every active recursive call holds a frame, so the stack grows with the depth of the recursion. Too deep, and the program crashes.',
    prerequisites: ['m3-recursion.2'],
    intro: [
      'While a recursion goes down, none of its calls has returned yet, so all their frames sit on the call stack at once. The number of active calls is the **recursion depth**. For sum_to(n) with the base case n == 0, the deepest point has n + 1 sum_to frames, plus main.',
      'Each frame takes memory, and **the stack is limited**. On x86-64 Linux the main thread\'s stack is typically 8 MiB (the shell command `ulimit -s` shows 8192, in KiB). A recursion that is very deep, or never reaches its base case, uses it all up. That is a **stack overflow**: the pile of plates hits the ceiling.',
      'A stack overflow gives no tidy error message. The program touches memory beyond the stack, Linux sends it the signal **SIGSEGV**, and the program is killed. The shell reports "Segmentation fault".',
    ],
    terms: [
      { term: 'Recursion depth', meaning: 'How many calls of the recursion are active at the same time.' },
      { term: 'Stack overflow', meaning: 'Running out of stack space, usually from runaway recursion.' },
      { term: 'SIGSEGV', meaning: 'The signal Linux sends a program that touches memory it may not use. By default it kills the program.' },
    ],
    program: { code: `#include <stdio.h>\n\nint sum_to(int n, int depth) {\n    for (int i = 0; i < depth; i++) {\n        printf("  ");               // indent by depth\n    }\n    printf("sum_to(%d) at depth %d\\n", n, depth);\n    if (n == 0) {\n        return 0;\n    }\n    return n + sum_to(n - 1, depth + 1);\n}\n\nint main(void) {\n    printf("total = %d\\n", sum_to(3, 1));\n    return 0;\n}\n`, note: 'The depth parameter counts the calls: each line is indented one step further. At sum_to(0) the Call stack panel shows main plus four sum_to frames, each with its own n and depth. Then they return one by one, and main prints 6.' },
    internals: [
      '**Frame size.** Each frame holds the return address, the saved frame pointer and the function\'s parameters and locals. The exact size depends on the function and the compiler options. Without optimization a small function like sum_to uses a few dozen bytes per call, so the 8 MiB stack allows a few hundred thousand calls before it is full.',
      '**Grow.** The kernel grows the stack on demand, up to its limit.',
      '**Fault.** A frame that would reach past the limit touches an address that is not mapped. The access faults and the kernel sends SIGSEGV. The simulator is much stricter: it stops a program at a depth of 120 frames.',
      '**Tail calls.** With optimization (-O2) gcc can turn some recursion into a loop, for example a call that is the very last action of the function (a tail call). That code then uses no extra stack per level, but the C standard does not promise it.',
    ],
    experiments: [
      'Example 1: call `sum_to(5, 1)`. The deepest line is `sum_to(0) at depth 6`: six sum_to frames, plus main, at the deepest point. The result is 15.',
      'Example 2: factorial(4) with the base case n <= 1 is 4 levels deep: factorial(4), (3), (2) and (1). The base case at 1 saves one level compared with stopping at 0.',
      'Example 3: `int factorial(int n) { return n * factorial(n - 1); }` has no base case. gcc -Wall warns "infinite recursion detected". Run it anyway, without optimization on x86-64 Linux, and it crashes with "Segmentation fault" once the stack is used up.',
    ],
    debug: { brief: 'This factorial has no base case. Step it and watch the Call stack panel fill up.', code: `#include <stdio.h>\n\nint factorial(int n) {\n    return n * factorial(n - 1);\n}\n\nint main(void) {\n    printf("%d\\n", factorial(4));\n    return 0;\n}\n`, hint: 'Which call returns without calling factorial again?', rootCause: 'None does: there is no base case, so every call makes another and no frame is ever removed. The simulator stops at its depth limit of 120 frames; a real program on Linux runs out of stack and is killed by SIGSEGV. gcc -Wall warns "infinite recursion detected".', fix: 'Add the base case before the recursive step: if (n <= 1) return 1;' },
    quiz: [
      { q: 'How many factorial frames exist at the deepest point of factorial(4), with the base case n <= 1?', options: ['4', '1', '5', '3'], answer: 0, explain: 'factorial(4), (3), (2) and (1) are all active when the base case is reached.' },
      { q: 'sum_to(100) has the base case n == 0 and calls sum_to(n - 1). How many sum_to frames exist at the deepest point?', options: ['101', '100', '1', '50'], answer: 0, explain: 'n goes 100, 99, … 0: that is 101 calls, all active when sum_to(0) runs.' },
      { q: 'A recursion with no base case runs on x86-64 Linux. What happens?', options: ['The stack runs out and the program is killed by SIGSEGV (Segmentation fault)', 'It runs forever without using more memory', 'The compiler refuses to compile it', 'The function returns 0 when the stack is full'], answer: 0, explain: 'Each call adds a frame. When the frames reach the end of the stack, the next access faults and Linux sends SIGSEGV. gcc only warns.' },
      { q: 'What is the usual main-thread stack size on x86-64 Linux?', options: ['8 MiB', '8 KiB', '1 GiB', 'Unlimited'], answer: 0, explain: 'The default limit is typically 8 MiB; ulimit -s shows 8192 (KiB).' },
    ],
    practical: { task: 'Run the program. What depth does the deepest line show?', accept: ['4', 'four', 'depth 4'], hint: 'sum_to(3) starts at depth 1.', explain: 'sum_to(3), (2), (1) and (0) are at depths 1 to 4.' },
  }),
];
