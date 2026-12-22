import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 3, status: 'ready' });

// m3-callstack split into two one-idea lessons: nested calls (the order things run in), the call stack (frames).
export const parts: Lesson[] = [
  L({
    id: 'm3-callstack.1', title: 'Nested calls',
    summary: 'When a function calls another, the caller pauses. Once the callee returns, the caller resumes right after the call.',
    prerequisites: ['m3-functions'],
    intro: [
      'A function can call another function, which can call a third: main calls sum_of_squares, and sum_of_squares calls square. Each one is a **nested call**.',
      'Think of a bookmark. When a function makes a call, it **pauses** at that point. The called function, the **callee**, runs to its return. Then the calling function, the **caller**, **resumes** exactly where it left off, with the returned value in hand.',
      '**A return always goes back one level**, to the function that made the call, never straight to main. So square returns to sum_of_squares, and only sum_of_squares returns to main.',
    ],
    terms: [
      { term: 'Nested call', meaning: 'A call made from inside a function that was itself called.' },
      { term: 'Caller', meaning: 'The function that makes a call.' },
      { term: 'Callee', meaning: 'The function being called.' },
    ],
    program: { code: `#include <stdio.h>\n\nint square(int x) {\n    printf("    square(%d)\\n", x);\n    return x * x;\n}\n\nint sum_of_squares(int a, int b) {\n    printf("  sum_of_squares starts\\n");\n    int sa = square(a);\n    int sb = square(b);\n    printf("  sum_of_squares returns %d\\n", sa + sb);\n    return sa + sb;\n}\n\nint main(void) {\n    int r = sum_of_squares(3, 4);\n    printf("main got %d\\n", r);\n    return 0;\n}\n`, note: 'Use Step into at each call. The output shows the order: sum_of_squares starts, pauses while square(3) runs, resumes to store 9 in sa, pauses again for square(4), then finishes and returns 25 to main. The indentation in the text is only there to show the call level.' },
    internals: [
      '**Call.** The `call` instruction on x86-64 saves the **return address**, the address of the instruction right after the call, then jumps to the callee.',
      '**Return.** The callee\'s `ret` instruction jumps back to that saved address. That is how the caller resumes at exactly the right place.',
      '**Unwind.** Each call saves its own return address, so a chain of calls always unwinds one level at a time, in reverse order. The next part shows where these addresses are kept.',
    ],
    experiments: [
      'Example 1: in main, call `sum_of_squares(1, 2)` instead. The calls have the same shape. main now gets 1 + 4 = 5.',
      'Example 2: `void b(void) { printf("b "); }` and `void a(void) { printf("a1 "); b(); printf("a2 "); }`. Calling a() prints `a1 b a2 `: a pauses while b runs, then resumes and prints a2.',
      'Example 3: `printf("%d\\n", square(square(2)));` prints `16`. The inner call returns 4 first, and that value becomes the argument of the outer call, square(4).',
    ],
    debug: { brief: 'sum_of_squares(3, 4) should return 25, but main prints 0. Step into the calls to square.', code: `#include <stdio.h>\n\nint square(int x) {\n    return x * x;\n}\n\nint sum_of_squares(int a, int b) {\n    int total = 0;\n    square(a);\n    square(b);\n    return total;\n}\n\nint main(void) {\n    printf("%d\\n", sum_of_squares(3, 4));\n    return 0;\n}\n`, hint: 'square returns 9 and then 16. Where do those values go?', rootCause: 'Each call to square returns a value, but the caller throws it away: square(a); is used as a statement, and nothing stores the result. total is never changed, so 0 is returned.', fix: 'Use the returned values: total = square(a) + square(b);' },
    quiz: [
      { q: 'What does this program print?', code: `void b(void) { printf("b "); }\nvoid a(void) { printf("a1 "); b(); printf("a2 "); }\n\nint main(void) {\n    a();\n    printf("main\\n");\n    return 0;\n}`, options: ['a1 b a2 main', 'a1 a2 b main', 'b a1 a2 main', 'a1 b main a2'], answer: 0, explain: 'When a calls b, a pauses; when b returns, a resumes exactly after the call and prints a2. Only when a returns does main continue.' },
      { q: 'In the lesson program, square(3) has just executed `return x * x;`. What happens next?', options: ['sum_of_squares resumes where it left off and stores 9 in sa', 'Execution goes back to main with the value 9', 'square runs again with 4', 'The program restarts from main'], answer: 0, explain: 'A return goes back to the caller, sum_of_squares, not to main.' },
      { q: 'With `int square(int x) { return x * x; }`, what does `printf("%d\\n", square(square(2)));` print?', options: ['16', '4', '8', 'It does not compile'], answer: 0, explain: 'square(2) runs first and returns 4; that value is the argument of the outer call, square(4) = 16.' },
      { q: 'How does the CPU know where to continue in the caller after a function returns?', options: ['The call saved a return address, and the return jumps back to it', 'It always continues at the start of main', 'It searches for the call in the source code', 'The callee tells it with its return value'], answer: 0, explain: 'The call instruction saves the address of the next instruction; ret jumps back there.' },
    ],
    practical: { task: 'Run the program. What does the last line print?', accept: ['main got 25'], hint: '9 + 16', explain: 'sum_of_squares returns 3² + 4² = 25 to main.' },
  }),

  L({
    id: 'm3-callstack.2', title: 'Call stack',
    summary: 'Every active call has its own stack frame. The frames pile up like a stack of plates, newest on top.',
    prerequisites: ['m3-callstack.1'],
    intro: [
      'While square runs, sum_of_squares and main are still active, both paused. The **call stack** records the active calls in order: main at the bottom, square at the top. **Only the function at the top is running.**',
      'Each active call has its own **stack frame**: memory for its parameters, its local variables and its **return address**. A call puts a new frame on top, like a plate on a pile. A return removes the top frame, and execution continues in the frame below. The last call made is the first to finish.',
      'Every call has its own frame. So two functions can each have a variable called x without affecting each other, and a function called twice gets a fresh frame each time.',
      'A debugger can print the whole pile. That printout is a **backtrace**: gdb\'s `bt` lists the frames from the top down.',
    ],
    terms: [
      { term: 'Call stack', meaning: 'The list of active function calls, newest on top.' },
      { term: 'Stack frame', meaning: 'Memory for one call: its parameters, local variables and return address.' },
      { term: 'Return address', meaning: 'Where execution resumes in the caller after the call.' },
      { term: 'Backtrace', meaning: 'A printout of the call stack, from the top frame down (gdb command bt).' },
    ],
    program: { code: `#include <stdio.h>\n\nint square(int x) {\n    int result = x * x;\n    return result;\n}\n\nint sum_of_squares(int a, int b) {\n    int sa = square(a);\n    int sb = square(b);\n    return sa + sb;\n}\n\nint main(void) {\n    int r = sum_of_squares(3, 4);\n    printf("3^2 + 4^2 = %d\\n", r);\n    return 0;\n}\n`, note: 'Step into each call and watch the Call stack panel. At the deepest point it holds main → sum_of_squares → square, each frame with its own variables. When square returns, its frame disappears, and a new one is made for square(4). Use Step out to finish the current function.' },
    internals: [
      '**Push.** On x86-64 Linux the stack grows toward LOWER addresses: each new frame sits below its caller\'s frame. The rsp register (stack pointer) marks the current top. A call moves it down.',
      '**Pop.** A return moves rsp back up. Removing a frame does not clear its memory; the next call simply reuses the space. That is why square(4) can get the very same memory square(3) used.',
      '**Inspect.** A real debugger shows the same pile. Stopped inside square, gdb\'s bt prints #0 square, #1 sum_of_squares, #2 main. Frame #0 is the top of the stack.',
    ],
    experiments: [
      'Example 1: stop inside square(3). The stack holds 3 frames: main, sum_of_squares (a = 3, b = 4, sb not yet set) and square (x = 3). That is the deepest this program goes.',
      'Example 2: stop inside square(4). There are again 3 frames. square(3)\'s frame was removed when it returned, so there is never more than one square frame at a time.',
      'Example 3: `void reset(int count) { count = 0; }` called as `reset(n);` with n = 5 leaves n at 5. reset\'s count is a separate variable in reset\'s own frame, and that frame is removed on return.',
    ],
    debug: { brief: 'reset() should set count back to 0, but main still prints 5. Step into reset and compare the two frames.', code: `#include <stdio.h>\n\nvoid reset(void) {\n    int count = 0;\n}\n\nint main(void) {\n    int count = 5;\n    reset();\n    printf("%d\\n", count);\n    return 0;\n}\n`, hint: 'How many variables called count exist while reset runs?', rootCause: 'reset declares its own count in its own stack frame. It is a different variable from main\'s count, which lives in main\'s frame and is never changed; reset\'s count disappears when reset returns. gcc -Wall warns "unused variable \'count\'" in reset.', fix: 'Return the new value and assign it in the caller: int reset(void) { return 0; } and count = reset();' },
    quiz: [
      { q: 'main calls a, and a calls b. While b runs, which function is at the top of the call stack?', options: ['b', 'a', 'main', 'printf'], answer: 0, explain: 'The most recently called, still-active function is on top.' },
      { q: 'sum_of_squares calls square twice. At most how many square frames exist at the same time?', options: ['1', '2', '0', '3'], answer: 0, explain: 'The first call returns, and its frame is removed, before the second call starts. Frames pile up only when a call is made while another is still active.' },
      { q: 'On x86-64 Linux, where does a new stack frame go relative to its caller\'s frame?', options: ['At a lower address: the stack grows down', 'At a higher address: the stack grows up', 'At a random address', 'In the same place as the caller\'s frame'], answer: 0, explain: 'On x86-64 the stack grows toward lower addresses, so each new frame sits below the one before it.' },
      { q: 'Stopped inside square, gdb\'s `bt` prints three lines. Which function is frame #0?', options: ['square', 'main', 'sum_of_squares', 'printf'], answer: 0, explain: 'A backtrace starts at the top of the stack, the function that is running now.' },
    ],
    practical: { task: 'What is the maximum number of frames on the call stack while this program runs (count main)?', accept: ['3', 'three'], hint: 'main → sum_of_squares → square', explain: 'Three frames at the deepest point (printf is outside the simulator\'s frames).' },
  }),
];
