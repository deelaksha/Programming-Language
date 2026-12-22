import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 5, status: 'ready' });

// m5-frames split in two: what a stack frame is and how it is built and released, then the return address
// and the saved-RBP chain. Frame layouts measured with gcc 13.3 -O0 on x86-64 Ubuntu 24.04 (objdump -d).
export const parts: Lesson[] = [
  L({
    id: 'm5-frames.1', title: 'Stack frame',
    summary: 'Each function call gets its own stack frame for its locals, built by the prologue and released by the epilogue.',
    prerequisites: ['m5-segments', 'm3-callstack'],
    intro: [
      'Every function call gets a **stack frame**: a block of stack memory holding that call\'s locals, a few saved register values, and what it needs to get back to its caller. **One call, one frame**: a recursive function called three times has three frames, each with its own copy of every local.',
      'Two registers manage frames on x86-64. **RSP**, the stack pointer, holds the lowest address in use, the top of the stack. **RBP**, the base or frame pointer, points to a fixed place inside the current frame, so locals sit at fixed offsets such as `[rbp-0x4]`. gcc keeps RBP as a frame pointer at -O0.',
      'The **prologue / epilogue** pair builds and releases the frame. The prologue runs `push rbp` (save the caller\'s RBP), `mov rbp, rsp` (this frame\'s base) and `sub rsp, N` (reserve N bytes for locals). The epilogue runs **leave**, which moves RSP back to RBP and pops the caller\'s RBP. Nothing is erased: the bytes stay until a later call reuses the space.',
    ],
    terms: [
      { term: 'Stack frame', meaning: 'The part of the stack used by one function call: locals, saved registers, return information.' },
      { term: 'RSP', meaning: 'Stack pointer register: the address of the top (lowest used address) of the stack.' },
      { term: 'RBP', meaning: 'Base (frame) pointer register: a fixed reference point inside the current frame.' },
      { term: 'Prologue / epilogue', meaning: 'The instructions at the start and end of a function that build and release its frame.' },
      { term: 'leave', meaning: 'x86-64 instruction equal to mov rsp, rbp followed by pop rbp.' },
    ],
    program: { code: `#include <stdio.h>

int depth(int n) {
    int local = n * 10;              // each call gets its own local, in its own frame
    printf("enter depth(%d): local = %d\\n", n, local);
    if (n < 3)
        depth(n + 1);                // a new frame is pushed on top of this one
    printf("leave depth(%d): local = %d\\n", n, local);
    return local;
}

int main(void) {
    int r = depth(1);
    printf("main got %d\\n", r);
    return 0;
}
`, note: 'Step into each call and watch the call stack: depth(1), depth(2) and depth(3) each have their own frame with their own local (10, 20, 30). When depth(3) returns, its frame is gone, and depth(2) finds its local still 20: the deeper call never touched it.' },
    internals: [
      '**Build.** For `void greet(const char *name) { char buf[16]; ... }`, gcc 13.3 at -O0 on Ubuntu emits `push rbp; mov rbp,rsp; sub rsp,0x30`. It stores the parameter name at [rbp-0x28], buf at [rbp-0x20] and a stack-protector canary at [rbp-0x8]. Parameters passed in registers get a slot in the frame too.',
      '**Align.** The System V x86-64 ABI requires RSP to be a multiple of 16 at every call instruction, so frame sizes are rounded up. A **leaf function** (one that calls nothing) may use the 128 bytes below RSP, the **red zone**, without moving RSP at all: gcc -O0 compiles `int add(int a, int b) { int s = a + b; return s; }` with locals at [rbp-0x14], [rbp-0x18] and [rbp-0x4] and no sub rsp.',
      '**Optimize.** Details (optional): optimized code (-O2) usually omits the frame pointer and uses RBP as an ordinary register; locals are then addressed from RSP or kept in registers only. -fno-omit-frame-pointer keeps the RBP frame at any optimization level.',
    ],
    experiments: [
      'Example 1: in the program, depth(1) calls depth(2), which calls depth(3). Three frames are on the stack at once, each with its own local: 10, 20 and 30. The "leave" lines print the same values as the "enter" lines.',
      'Example 2: `void greet(const char *name) { char buf[16]; ... }` gets `sub rsp,0x30` from gcc 13.3 -O0: 48 bytes for buf, the saved parameter and the canary, rounded to a multiple of 16.',
      'Example 3: after `set_pin()` returns, its frame is released by moving RSP back; nothing is cleared. If main then calls `check()`, check\'s frame occupies the same addresses, so its uninitialized locals overlap set_pin\'s leftover bytes (see the debug task).',
    ],
    debug: { brief: 'check() forgets to initialize attempts. Compiled with gcc on x86-64 it typically prints 1234, the PIN from a different function (the simulator shows other leftover bytes). Explain why.', code: `#include <stdio.h>

void set_pin(void) {
    int pin = 1234;                     /* a local in set_pin's frame */
    printf("set_pin: pin = %d\\n", pin);
}

void check(void) {
    int attempts;                       /* forgot "= 0" */
    printf("check: attempts = %d\\n", attempts);
}

int main(void) {
    set_pin();
    check();
    return 0;
}
`, hint: 'Both functions are called from main, one after the other. Where are their frames?', rootCause: 'set_pin and check are called from the same place, so their frames occupy the same stack addresses. At -O0 both put their single int local at the same offset from RBP, so attempts overlaps the bytes pin left behind. Reading an uninitialized local is a bug (its value is indeterminate); 1234 is just what this toolchain typically produces. gcc -Wall warns "\'attempts\' is used uninitialized".', fix: 'Initialize it: int attempts = 0;. Also note the security lesson: data from finished calls stays on the stack until overwritten.' },
    quiz: [
      { q: 'What does a function\'s stack frame hold?', options: ['That call\'s locals, saved registers and return information', 'The function\'s machine code', 'The program\'s global variables', 'Every block the function allocated with malloc'], answer: 0, explain: 'Code is in .text, globals in .data/.bss, malloc blocks on the heap.' },
      { q: 'Which register holds the address of the top (lowest used address) of the stack on x86-64?', options: ['RSP', 'RBP', 'RIP', 'RAX'], answer: 0, explain: 'RSP is the stack pointer; RBP is the frame base.' },
      { q: 'In the prologue `push rbp; mov rbp, rsp; sub rsp, 0x20`, what does `sub rsp, 0x20` do?', options: ['Reserves 32 bytes of stack for the function\'s locals', 'Clears 32 bytes to zero', 'Frees 32 bytes of the caller\'s frame', 'Jumps 32 bytes ahead in the code'], answer: 0, explain: 'Moving RSP down makes room; the stack grows toward lower addresses.' },
      { q: 'In the program, what does the line for leaving depth(2) print?', options: ['leave depth(2): local = 20', 'leave depth(2): local = 30', 'leave depth(2): local = 10', 'leave depth(2): local = 0'], answer: 0, explain: 'depth(2)\'s local lives in its own frame; depth(3) has a separate one.' },
    ],
    practical: { task: 'Run the program. What number does main get back?', accept: ['10', 'main got 10'], hint: 'depth(1) returns its own local.', explain: 'depth(1)\'s local is 10, and the deeper calls never changed it.' },
  }),

  L({
    id: 'm5-frames.2', title: 'Return address',
    summary: 'call pushes the address of the next instruction and ret pops it. With a frame pointer it sits at [rbp+8], above the saved RBP.',
    prerequisites: ['m5-frames.1'],
    intro: [
      'How does a function know where to go back to? `call f` pushes the **return address**, the address of the instruction right after the call, onto the stack, then jumps to f. At the end, `ret` pops that address into **RIP**, the instruction pointer, and the caller carries on.',
      'The prologue runs after the call, so the frame is stacked on top of the return address: `push rbp` puts the caller\'s **saved RBP** just below it. So with a frame pointer, **[rbp] is the saved RBP and [rbp+8] is the return address**, directly above the locals. The gcc builtins __builtin_frame_address(0) and __builtin_return_address(0) give C code the frame base and the return address.',
      'The saved RBPs form a chain like a trail of breadcrumbs: each points at the caller\'s frame base, whose own [rbp] points one frame further up, all the way to main. Debuggers follow this chain to print a **backtrace**, the list of active calls.',
    ],
    terms: [
      { term: 'Return address', meaning: 'The address of the instruction after a call; pushed by call, popped by ret.' },
      { term: 'RIP', meaning: 'Instruction pointer register: the address of the next instruction to execute.' },
      { term: 'Saved RBP', meaning: 'The caller\'s RBP, pushed by the prologue and restored by leave or pop rbp.' },
      { term: 'Backtrace', meaning: 'The list of active calls, found by walking from frame to frame.' },
      { term: '__builtin_frame_address(0)', meaning: 'gcc builtin: the current frame\'s base (the value of RBP when frame pointers are used).' },
      { term: '__builtin_return_address(0)', meaning: 'gcc builtin: the current function\'s return address.' },
    ],
    lab: { id: 'm5-stack', props: { input: 'Ada', protector: false }, caption: 'The real frame gcc builds for a function with a 16-byte local array: buf, then (with the stack protector) a canary, then the saved RBP and the return address above it. Step the strcpy, the leave and the ret, and watch ret take the return address off the stack.' },
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdint.h>

int main(void);
void *main_frame;                    // main's frame base, recorded before the call

void callee(void) {
    void **fp = __builtin_frame_address(0);     // this frame's base: the value in RBP
    void *ret = __builtin_return_address(0);    // where ret will jump back to
    printf("[rbp+8] holds the return address: %s\\n", fp[1] == ret ? "yes" : "no");
    printf("[rbp] holds main's saved rbp:     %s\\n", fp[0] == main_frame ? "yes" : "no");
    printf("return address is after main's first instruction: %s\\n",
           (uintptr_t)ret > (uintptr_t)main ? "yes" : "no");
}

int main(void) {
    main_frame = __builtin_frame_address(0);
    callee();
    printf("back in main\\n");
    return 0;
}
`, note: 'Real mode, compiled at -O0 so RBP is a frame pointer. callee reads two slots of its own frame: fp[1] is [rbp+8] and fp[0] is [rbp]. It prints yes/no comparisons instead of addresses, because addresses change on every run.' },
    internals: [
      '**Call.** In the compiled program (gcc 13.3 -O0), main contains `call 1169 <callee>` at offset 0x123f; the next instruction starts at 0x1244, 23 bytes after main\'s first instruction. That address is what call pushes, so it is what callee finds at [rbp+8].',
      '**Return.** The epilogue undoes the prologue in reverse: `leave` (or `pop rbp` when RSP was never moved) restores the caller\'s RBP, leaving RSP pointing at the return address; `ret` then pops it into RIP.',
      '**Defend.** The return address is plain data in writable stack memory, right above the locals. A bug that writes past the end of a local array can overwrite it, and ret then jumps wherever the bytes say. Stack canaries, a non-executable stack, ASLR and, on recent CPUs and kernels, Intel CET shadow stacks all exist to defend this slot.',
      '**Unwind.** Details (optional): when the frame pointer is omitted (-O2), debuggers and profilers cannot follow the RBP chain; they unwind using the DWARF call-frame tables in the executable\'s .eh_frame section.',
    ],
    experiments: [
      'Example 1: in main, `call 1169 <callee>` is 5 bytes long at 0x123f, so the return address it pushes is 0x1244, the instruction after it. When callee executes ret, execution resumes there and main prints "back in main".',
      'Example 2: inside callee, `void **fp = __builtin_frame_address(0);` points at the frame base. fp[1] (that is, [rbp+8]) equals `__builtin_return_address(0)`, so the program prints yes.',
      'Example 3: fp[0] (that is, [rbp]) equals the frame base main recorded before the call: callee\'s saved RBP points at main\'s frame. In gdb, `bt` follows exactly this chain and prints `#0 callee` and `#1 main`.',
    ],
    debug: { brief: 'greet("Ada") works, but after greet("Alexandria-Rose") the gcc-compiled program aborts with "*** stack smashing detected ***" and never prints done. The simulator stops at the strcpy. Find the bug and say what it was about to overwrite.', code: `#include <stdio.h>
#include <string.h>

void greet(const char *name) {
    char buf[8];
    strcpy(buf, name);
    printf("hello, %s\\n", buf);
}

int main(void) {
    greet("Ada");
    greet("Alexandria-Rose");
    printf("done\\n");
    return 0;
}
`, hint: 'How many bytes does buf have, and how many does strcpy write for the second name?', rootCause: '"Alexandria-Rose" needs 16 bytes with its \'\\0\', but buf has 8. strcpy writes past the end of buf into the bytes above it in greet\'s frame. With gcc 13.3 -O0, buf is at [rbp-0x10] and the stack canary at [rbp-0x8], so the extra 8 bytes land exactly on the canary; a longer name would go on to the saved RBP at [rbp] and the return address at [rbp+8]. Writing out of bounds is undefined behaviour. The stack protector checks the canary before ret and aborts the program; without it, ret could jump to whatever bytes overwrote the return address.', fix: 'Never copy unchecked input into a fixed buffer: snprintf(buf, sizeof buf, "%s", name); truncates safely, or make buf large enough for every possible name.' },
    quiz: [
      { q: 'What does `call f` push onto the stack?', options: ['The address of the instruction after the call (the return address)', 'The caller\'s RBP', 'All the arguments', 'The address of f'], answer: 0, explain: 'call pushes the return address, then jumps to f; the callee\'s prologue pushes RBP.' },
      { q: 'In a frame built with `push rbp; mov rbp, rsp`, what is at [rbp+8]?', options: ['The return address', 'The saved RBP', 'The first local variable', 'The function\'s first argument'], answer: 0, explain: '[rbp] is the saved RBP, pushed after the return address, so the return address is 8 bytes above it.' },
      { q: 'What does `ret` do?', options: ['Pops the return address into RIP, so execution continues in the caller', 'Pops the saved RBP', 'Sets RAX to the return value', 'Frees the function\'s locals with free()'], answer: 0, explain: 'The return value is already in RAX; ret only transfers control.' },
      { q: 'What does `leave` do?', options: ['mov rsp, rbp, then pop rbp', 'Pops the return address into RIP', 'Clears the locals to zero', 'Pushes the caller\'s RBP'], answer: 0, explain: 'It releases the frame and restores the caller\'s RBP; ret then pops the return address.' },
    ],
    practical: { task: 'Which register does ret load the return address into?', accept: ['rip', '%rip', 'the instruction pointer', 'instruction pointer'], hint: 'The register holding the address of the next instruction.', explain: 'ret pops the return address into RIP, the instruction pointer.' },
  }),
];
