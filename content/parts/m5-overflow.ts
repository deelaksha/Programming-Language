import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 5, status: 'ready' });

// m5-overflow split into two one-idea lessons: writing past an array's bounds, and running out of stack.
// Both programs stay in bounds and recurse to a fixed depth; the overflows appear only in debug code and prose.
export const parts: Lesson[] = [
  L({
    id: 'm5-overflow.1', title: 'Array bounds',
    summary: 'C does not check array bounds. A write past the end lands on whatever lies next, up to the saved RBP and the return address on the stack.',
    prerequisites: ['m5-frames', 'm5-heapbugs'],
    intro: [
      'An array of n elements has valid indexes 0 to n − 1. **C does not check bounds.** `buf[16] = x` on a 16-element array simply writes the next byte in memory. Writing past the end, or before the start, is a **buffer overflow**. The standard calls it undefined behaviour. In practice it overwrites whatever object lies next.',
      'The usual causes are **off-by-one** mistakes (`i <= n` instead of `i < n`, or no room for a string\'s \'\\0\') and copies that never check the length. strcpy, strcat, sprintf and gets (removed in C11) all write as much as the source holds.',
      'On the stack, above a local array sit other locals, then (on some builds) the **stack canary**, the saved RBP and the function\'s return address. An overflow that reaches the return address controls where `ret` jumps. That is **stack smashing**, the classic attack.',
      'The defence: **bound every write.** Loops use `<`. Copies are told the destination size, such as snprintf. When the text does not fit, snprintf cuts it to size and returns the full length. That is **truncation**: data is lost, but no byte lands outside the buffer.',
    ],
    terms: [
      { term: 'Buffer overflow', meaning: 'A write beyond the bounds of an array (buffer).' },
      { term: 'Off-by-one', meaning: 'A loop or size that is one element too large, often <= instead of <, or no room for the \\0.' },
      { term: 'Stack smashing', meaning: 'Overflowing a stack buffer far enough to overwrite the saved RBP and the return address.' },
      { term: 'Stack canary', meaning: 'A secret value placed before the saved RBP and checked when the function returns (-fstack-protector).' },
      { term: 'Truncation', meaning: 'Cutting a string to fit a buffer; snprintf does it and reports how long the full result would have been.' },
    ],
    lab: { id: 'm5-stack', props: { input: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', protector: true }, caption: 'Type a name and step strcpy byte by byte through greet\'s real frame layout: buf, unused padding, the canary, the saved RBP, the return address. Toggle the stack protector. Try exactly 15, 16, 24 and 25 characters: the outcomes match runs of the real binaries.' },
    program: { code: `#include <stdio.h>

// Bounded copy: writes at most cap bytes, always ending with '\\0'.
void safe_copy(char *dst, size_t cap, const char *src) {
    int need = snprintf(dst, cap, "%s", src);
    if (need >= 0 && (size_t)need >= cap)
        printf("truncated: needed %d bytes + '\\\\0', had %zu\\n", need, cap);
}

int main(void) {
    int a[4];
    for (int i = 0; i < 4; i++)         // i < 4: the valid indexes are 0..3
        a[i] = i * i;
    printf("a[3] = %d\\n", a[3]);

    char name[8];
    safe_copy(name, sizeof name, "Eth0");
    printf("name = %s\\n", name);
    safe_copy(name, sizeof name, "Ethernet100");
    printf("name = %s\\n", name);
    return 0;
}
`, note: 'The loop stops at i = 3, the last valid index. safe_copy is told the size of name, so snprintf never writes more than 8 bytes: "Eth0" fits, while "Ethernet100" (11 characters) is cut to 7 characters plus the \'\\0\', and the program says so.' },
    internals: [
      '**Bounded copy.** snprintf(dst, cap, ...) writes at most cap bytes including the \'\\0\', and returns the length the full result would have had. A return value of cap or more therefore means the output was truncated.',
      '**Canary check.** The stack protector (gcc -fstack-protector-strong, on by default in Ubuntu\'s gcc) puts a random canary between the locals and the saved RBP, and checks it before returning. If it changed, glibc prints "*** stack smashing detected ***: terminated" and aborts, so the corrupted return address is never used. The canary\'s lowest byte is always 0x00, so a string copy cannot write past it while reproducing it.',
      '**Measured.** With the lab\'s greet() (char buf[16]; strcpy(buf, name)) at -O0 with Ubuntu gcc 13.3, names up to 24 characters return normally: the \'\\0\' of a 24-character name lands on the canary\'s zero byte. 25 or more abort with "stack smashing detected".',
      '**Blind spots.** Overflows inside a struct or between neighbouring locals are not caught by the canary at all, as the debug task shows. AddressSanitizer reports stack-buffer-overflow at the exact write.',
    ],
    experiments: [
      'Example 1: `int a[4]; for (int i = 0; i <= 4; i++) a[i] = 0;` writes a[4], one element past the end. That is undefined behaviour, and it overwrites whatever lies after a. With `i < 4` the loop stops at the last valid index, 3.',
      'Example 2: `char buf[16]; strcpy(buf, s);` is safe only if s has at most 15 characters: 15 characters plus the \'\\0\' fill 16 bytes. strcpy cannot know the size of buf.',
      'Example 3: `char name[8]; snprintf(name, sizeof name, "%s", "Ethernet100");` stores "Etherne" (7 characters and the \'\\0\') and returns 11, the length it needed.',
    ],
    debug: {
      brief: 'After copying the 8-character name, the port\'s VLAN changes from 100 to 0. No crash, and gcc -Wall says nothing.',
      code: `#include <stdio.h>

struct port {
    char name[8];
    int  vlan;
};

int main(void) {
    struct port p = { "", 100 };
    const char *src = "Ethernet";          /* 8 characters */
    int i;
    for (i = 0; i <= 8; i++)                /* copies 9 bytes: 8 chars + '\\0' */
        p.name[i] = (i < 8) ? src[i] : '\\0';
    printf("name=%.8s vlan=%d\\n", p.name, p.vlan);
    return 0;
}
`,
      hint: 'How many bytes does the loop write into name[8]? What lies right after name in the struct?',
      rootCause: 'The loop runs for i = 0..8: 9 writes into an 8-byte array. name[8] is out of bounds (undefined behaviour); in this struct the byte after name is the first byte of vlan, the least significant one on x86-64. Writing \'\\0\' there turns 100 (0x64) into 0. The stack protector does not notice, because the canary is outside the struct; -fsanitize=undefined reports "index 8 out of bounds for type \'char [8]\'".',
      fix: 'Leave room for the terminator: char name[9];, or keep name[8] and use snprintf(p.name, sizeof p.name, "%s", src), which truncates safely.',
    },
    quiz: [
      { q: 'char buf[16]; strcpy(buf, s); How long may s be (in characters) without overflowing?', options: ['15', '16', '17', '8'], answer: 0, explain: '15 characters plus the \\0 fill 16 bytes.' },
      { q: 'What does the stack protector check, and when?', options: ['That the canary is unchanged, just before the function returns', 'Every array write, as it happens', 'The heap, at free', 'The return address, at call time'], answer: 0, explain: 'The check is in the epilogue, so the overflow itself is not prevented, only its use.' },
      { q: 'Why does the canary\'s lowest byte contain 0x00 in glibc?', options: ['A string copy stops at a zero byte, so it cannot write past the canary while reproducing it', 'For alignment', 'Because it is not random', 'To mark the end of the frame'], answer: 0, explain: 'strcpy cannot copy a \\0 and keep going.' },
      { q: 'What does this print?', code: `char t[6];\nint n = snprintf(t, sizeof t, "%s", "abcdefgh");\nprintf("%s %d\\n", t, n);`, options: ['abcde 8', 'abcdef 8', 'abcdefgh 8', 'abcde 5'], answer: 0, explain: 'snprintf writes 5 characters and the \\0, and returns the full length, 8.' },
    ],
    practical: { task: 'Run the program. What does the second "name =" line print?', accept: ['name = etherne', 'etherne'], hint: 'cap is 8: 7 characters plus the \\0.', explain: 'snprintf truncates "Ethernet100" to 7 characters and terminates it.' },
  }),

  L({
    id: 'm5-overflow.2', title: 'Stack exhaustion',
    summary: 'Every call takes stack space. Recursion that goes too deep runs past the stack\'s size limit, and the process gets SIGSEGV.',
    prerequisites: ['m5-overflow.1'],
    intro: [
      'A **stack overflow** is not a buffer overflow: here the stack itself runs out. Every call pushes a frame (return address, saved RBP, locals), and the frame is popped only when the call returns. Recursion that is too deep, or never stops, keeps pushing until it hits the stack\'s limit.',
      'The main thread\'s stack has a size limit, **RLIMIT_STACK**, typically 8 MiB on Linux (`ulimit -s` shows it in KiB). Below the stack the kernel keeps a **guard gap** of unmapped memory. Running past the limit raises **SIGSEGV** instead of silently overwriting other data.',
      'Big local arrays use up the stack fast too. `char buf[10000000];` inside a function needs 10 MB in one frame, more than the whole default stack.',
      'Prevention: **every recursion needs a base case that is surely reached.** The **base case** is the input that returns without calling again. Deep or unbounded work belongs in a loop, and big buffers belong on the heap.',
    ],
    terms: [
      { term: 'Stack overflow', meaning: 'Exhausting the stack\'s size limit, for example by deep or endless recursion.' },
      { term: 'Base case', meaning: 'The input for which a recursive function returns without calling itself again.' },
      { term: 'RLIMIT_STACK', meaning: 'The per-process limit on the main thread\'s stack size; ulimit -s shows it.' },
      { term: 'Guard gap', meaning: 'Unmapped pages below the stack, so running past it faults instead of hitting other memory.' },
    ],
    program: { code: `#include <stdio.h>

// Recursive: every call adds one stack frame until n reaches 0.
unsigned long sum_rec(unsigned long n) {
    if (n == 0) return 0;                  // base case: the calls stop here
    return n + sum_rec(n - 1);
}

// Iterative: one frame, however large n is.
unsigned long sum_loop(unsigned long n) {
    unsigned long s = 0;
    for (unsigned long i = 1; i <= n; i++) s += i;
    return s;
}

int main(void) {
    printf("recursive: %lu\\n", sum_rec(40));   // 41 frames deep at most
    printf("loop:      %lu\\n", sum_loop(40));  // 1 frame
    return 0;
}
`, note: 'Step into sum_rec and watch the call stack grow to 41 frames of sum_rec before the base case returns 0 and they unwind one by one. sum_loop computes the same 820 in a single frame. The simulator allows only about 120 nested calls; a real 8 MiB stack allows tens of thousands.' },
    internals: [
      '**Grow.** Each call moves the stack pointer down by one frame. Measured on x86-64 Linux at -O0, a recursive function with a 256-byte local array used about 300 bytes of stack per call, so an 8 MiB stack held roughly 27 000 levels. A function with only a few int locals needs far less, so depth limits vary widely with the frame size.',
      '**Fault.** When the stack pointer moves into the guard gap, the first access there causes a page fault the kernel cannot satisfy, and it sends SIGSEGV. The stack itself is exhausted, so a normal signal handler cannot run on it; sigaltstack provides a separate stack for that case.',
      '**Other stacks.** Threads get their own stacks. glibc sizes them from RLIMIT_STACK too (8 MiB by default), and pthread_attr_setstacksize changes it. Linux kernel stacks are only 16 KiB on x86-64 in a typical build, which is why kernel code avoids recursion and big locals.',
    ],
    experiments: [
      'Example 1: `sum_rec(40)` needs 41 frames: 40 calls with n > 0, and one with n == 0 that returns at once. sum_rec(100000) would need 100 001 frames. With a small frame that may still fit in 8 MiB; with a bigger one it would not.',
      'Example 2: `unsigned long f(unsigned long n) { return n + f(n - 1); }` has no base case. It recurses until the stack runs out. gcc 13 -Wall warns "infinite recursion detected", and a real run ends with SIGSEGV.',
      'Example 3: `void g(void) { char big[16 * 1024 * 1024]; big[0] = 1; }` needs 16 MiB in one frame, twice the default limit, so the first access below the limit faults. Allocate it with malloc instead: the heap is not limited by RLIMIT_STACK.',
    ],
    debug: {
      brief: 'sum_rec(10) should print 55. A real run dies with "Segmentation fault", and the simulator stops with a stack overflow. gcc -Wall even warns.',
      code: `#include <stdio.h>

unsigned long sum_rec(unsigned long n) {
    return n + sum_rec(n - 1);
}

int main(void) {
    printf("%lu\\n", sum_rec(10));
    return 0;
}
`,
      hint: 'When does sum_rec stop calling itself?',
      rootCause: 'There is no base case, so every call makes another call: 10, 9, ..., 0, then n − 1 wraps around to a huge unsigned value and the calls never stop. Each call pushes a frame until the stack passes its limit and hits the guard gap: SIGSEGV. gcc 13 -Wall warns "infinite recursion detected" (-Winfinite-recursion), and -fsanitize=address reports "stack-overflow".',
      fix: 'Add the base case as the first line: if (n == 0) return 0;',
    },
    quiz: [
      { q: 'Infinite recursion on x86-64 Linux typically ends with…', options: ['SIGSEGV when the stack limit is exceeded', 'an infinite loop that never ends', 'malloc returning NULL', '"stack smashing detected"'], answer: 0, explain: 'The stack hits its guard gap; that is a stack overflow, not a buffer overflow.' },
      { q: 'How many frames of f are on the stack at the deepest point of f(5)?', code: `int f(int n) {\n    if (n == 0) return 0;\n    return 1 + f(n - 1);\n}`, options: ['6', '5', '1', '0'], answer: 0, explain: 'f(5), f(4), f(3), f(2), f(1) and f(0) are all active when f(0) runs.' },
      { q: 'What is the usual default stack size limit for the main thread on Linux?', options: ['8 MiB', '64 KiB', '1 GiB', 'unlimited'], answer: 0, explain: 'RLIMIT_STACK is typically 8 MiB; ulimit -s prints 8192 (KiB).' },
      { q: 'Which change removes the risk of stack exhaustion for very large n?', options: ['Compute with a loop instead of recursion', 'Add more local variables', 'Make the function static', 'Use int instead of unsigned long'], answer: 0, explain: 'A loop uses one frame however large n is.' },
    ],
    practical: { task: 'Change both calls to use 10 instead of 40 and run. What does the "recursive:" line print?', accept: ['recursive: 55', 'recursive:55', '55'], hint: '1 + 2 + ... + 10.', explain: 'The sum of 1 to 10 is 55, computed with 11 frames.' },
  }),
];
