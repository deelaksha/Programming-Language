import { Lesson } from '../lib/lesson-types';

// Module 10: debugging and performance engineering.
// Every tool transcript quoted here was captured on the course machine (x86-64, Ubuntu 24.04, kernel 7.0.0-43-generic,
// gcc 13.3, GNU gdb 15.1, strace 6.8, binutils 2.42) or in the Debian 12 sandbox that Real mode uses (gcc 12.2, gdb 13.1,
// strace 6.1, glibc 2.36). Tools that are missing here or need root (Valgrind, ltrace, perf, ftrace, bpftrace) are
// described, never quoted; any output format shown for them is marked "illustrative format, not captured".
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 10, status: 'ready' });

export const module10: Lesson[] = [
  /* ------------------------------------------------------------------ 1 */
  L({
    id: 'm10-warnings', title: 'Compiler warnings and debug symbols', level: 'beginner',
    summary: 'Let gcc find bugs before anything runs (-Wall -Wextra). Give the debugger a map from machine code back to your source (-g, DWARF).',
    prerequisites: ['m3-first', 'm3-functions', 'm3-printf'],
    intro: [
      'The cheapest bug is the one the compiler reports before the program runs. A **warning** means: this is legal C, but it is probably not what you meant. An **error** stops compilation. A warning does not: **a program with ten warnings still builds and runs, bugs included**.',
      'gcc turns on only a few warnings by default. `-Wall` enables a large set of common ones (despite the name, not all of them). `-Wextra` adds more. Real projects build with at least `-Wall -Wextra`, and many add `-Werror`, which turns every warning into an error so nobody can ignore them. This course compiles everything with `-std=c17 -Wall -Wextra`.',
      'The second half is **debug symbols**. A compiled program is machine code and addresses. Variable names, types, and which line made which instruction are all gone. `-g` tells the compiler to also write **debug information** into the executable, in a standard format called **DWARF**. gdb reads it to answer "which line is this address?" and "where on the stack is s?". Inside DWARF, the **line table** maps addresses to lines. Function names also live in the ELF **symbol table**, a separate list.',
      'Debug information costs no speed. It sits in extra sections that are never loaded for execution, and **-g does not change the generated machine code**. It does make the file bigger, so release builds often **strip** it or move it to a separate file. Optimization (`-O2`) is different: it moves, merges and deletes code, so the debugger shows odd jumps and "optimized out" variables. Debug at `-O0` or **-Og**. Later lessons rely on both tools: warnings at compile time, and debug symbols so gdb, sanitizers, core dumps and profilers can name **your source lines**.',
    ],
    terms: [
      { term: 'Warning', meaning: 'A diagnostic about legal but suspicious code. Compilation continues.' },
      { term: 'Error', meaning: 'A diagnostic about invalid code. No object file is produced.' },
      { term: '-Wall / -Wextra', meaning: 'gcc options that turn on large groups of useful warnings. Neither means "every warning".' },
      { term: '-Werror', meaning: 'Turns every warning into an error, so the build fails.' },
      { term: 'Debug information (-g)', meaning: 'Extra data in the executable that maps machine code back to files, lines, functions, variables and types.' },
      { term: 'DWARF', meaning: 'The standard debug-information format on Linux, stored in ELF sections named .debug_*.' },
      { term: 'Line table', meaning: 'The DWARF part (.debug_line) that maps each address range to a source line.' },
      { term: 'Symbol table', meaning: 'The ELF list of function and global names with their addresses. Separate from DWARF; `nm` prints it.' },
      { term: 'strip', meaning: 'A tool that removes symbols and debug information from a binary.' },
      { term: '-Og', meaning: 'Light optimization that keeps the program debuggable and drops the worst -O0 waste.' },
    ],
    lab: { id: 'm10-gdb', props: { session: 'symbols' }, caption: 'The same small program in gdb twice: first built without -g, then with -g. Step through both halves and compare what gdb can tell you: addresses only, versus files, lines and variables.' },
    program: { note: 'This is the corrected version of the Debug program below; each comment names the warning that found a bug. It runs in the simulator; switch to Real mode to compile it with gcc: the Build & run tab then shows that gcc printed no warnings.', code: `#include <stdio.h>

// The fixed version of this lesson's Debug program.
// Each comment names the warning that pointed at the original bug.
int count_positive(const int *a, unsigned n) {
    int count = 0;                       // -Wuninitialized (seen at -O2): count had no start value
    for (unsigned i = 0; i < n; i++)     // -Wsign-compare: i is now unsigned, like n
        if (a[i] > 0)                    // -Wparentheses: the original said if (a[i] = 0)
            count++;
    return count;
}

int main(void) {
    int data[4] = {5, -2, 7, 0};
    long total = count_positive(data, 4);
    printf("positive: %ld\\n", total);    // -Wformat: %ld prints a long
    printf("data[0] is still %d\\n", data[0]);
    return 0;
}
` },
    internals: [
      '**Compile.** What gcc 13.3 printed for the buggy version of this program (the Debug section), with no options and then with `-Wall -Wextra`:\n```\n$ gcc w1.c -o w1\nw1.c: In function ‘main’:\nw1.c:14:24: warning: format ‘%d’ expects argument of type ‘int’, but argument 2 has type ‘long int’ [-Wformat=]\n   14 |     printf("positive: %d\\n", total);\n      |                       ~^     ~~~~~\n      |                        |     |\n      |                        int   long int\n      |                       %ld\n$ gcc -Wall -Wextra w1.c -o w1\nw1.c: In function ‘count_positive’:\nw1.c:5:23: warning: comparison of integer expressions of different signedness: ‘int’ and ‘unsigned int’ [-Wsign-compare]\n    5 |     for (int i = 0; i < n; i++)\n      |                       ^\nw1.c:6:13: warning: suggest parentheses around assignment used as truth value [-Wparentheses]\n    6 |         if (a[i] = 0)\n      |             ^\n(… the same -Wformat warning again …)\n```\nEach message has the same shape: `file:line:column: warning: text [-Wname]`. The name in brackets is the option that controls it, so you can look it up in the gcc manual or turn it off on purpose with `-Wno-name`.',
      '**Optimize.** Some warnings need the optimizer\'s data-flow analysis. In the buggy file, `count` is never initialised. At `-O0` gcc 13.3 said nothing. With `-O2 -Wall -Wextra` it added `w1.c:8:12: warning: ‘count’ is used uninitialized [-Wuninitialized]`. Building once with optimization, even if you debug at -O0, catches more bugs.',
      '**Store.** Where debug information lives. For the two-function program in the lab, `readelf -S -W d1_g | grep debug` (binutils 2.42) listed six sections: `.debug_aranges` (address ranges per compilation unit), `.debug_info` (functions, variables, types: 0xed bytes here), `.debug_abbrev` (the encoding schemes used by .debug_info), `.debug_line` (the line table), `.debug_str` and `.debug_line_str` (strings). The same program built without -g had none. Sizes on this machine: 15 992 bytes without -g, 17 336 with -g, 14 472 after `strip`; `nm` on the stripped file printed `no symbols`.',
      '**Look up.** The line table, decoded with `objdump --dwarf=decodedline d1_g`:\n```\nFile name                        Line number    Starting address    View    Stmt\nd1.c                                       3              0x1149               x\nd1.c                                       4              0x1154               x\nd1.c                                       5              0x115a               x\nd1.c                                       7              0x115c               x\nd1.c                                       8              0x1168               x\n…\n```\nWhen gdb is stopped at an address, it finds the row whose range contains it: that is how "main () at d1.c:8" is printed. `break d1.c:8` uses the table the other way round. .debug_info adds entries such as `DW_TAG_subprogram` with `DW_AT_name: square`, `DW_AT_decl_line: 3`, `DW_AT_low_pc: 0x1149`, which give each function its source position and address range, and each variable its type and stack location.',
      '**Ship.** Useful variants: `-g3` also records macro definitions (so gdb can expand `#define`s); `-ggdb` uses gdb-specific extensions; `-Og` optimizes lightly while keeping variables visible. Distributions ship stripped binaries plus separate debug files (Ubuntu: `-dbgsym` packages, or a debuginfod server that gdb can download from). `objcopy --only-keep-debug` and `--add-gnu-debuglink` do the same for your own programs.',
      '**Analyze.** Static analysis goes further than warnings. `gcc -fanalyzer` (GCC 10 and later) follows paths through the program to find leaks, double frees and NULL dereferences at compile time. It is slower and can report false positives, but it costs nothing to try.',
    ],
    experiments: [
      'In the lab, compare step 3 of both halves, the stop at main: an address "in main ()" versus "main () at d1.c:8" plus the source line.',
      'Load the Debug program below in Real mode. Open the Warnings tab (or Build & run) and read gcc\'s message. Change `=` to `>` and the warning disappears.',
      'In the program, change `%ld` to `%d` and run it in Real mode. The -Wformat warning names both the expected and the actual type.',
      'Change `int count = 0;` to `int count;` and run in Real mode. At -O0 (the course default) no warning appears. That is the case for a separate -O2 build.',
    ],
    debug: {
      brief: 'This should count the positive numbers in data (answer: 2). It prints "positive: 0", and afterwards every element of data is 0. Compile it in Real mode and read the warnings before you read the code.',
      realOnly: true,
      code: `#include <stdio.h>

int count_positive(int *a, int n) {
    int count = 0;
    for (int i = 0; i < n; i++)
        if (a[i] = 0)
            count++;
    return count;
}

int main(void) {
    int data[4] = {5, -2, 7, 0};
    printf("positive: %d\\n", count_positive(data, 4));
    printf("data: %d %d %d %d\\n", data[0], data[1], data[2], data[3]);
    return 0;
}
`,
      hint: 'gcc says: suggest parentheses around assignment used as truth value. Which line, and what does that line really do?',
      rootCause: '`if (a[i] = 0)` is an assignment, not a comparison. It stores 0 into a[i], and the value of the whole expression is the value stored (0), so the condition is always false: count never increases and every element is overwritten. gcc warns because an assignment used as a condition is almost always a typo for ==.',
      fix: 'Write the comparison you meant: `if (a[i] > 0)`. If you ever do want an assignment in a condition, wrap it in an extra pair of parentheses, `if ((x = next()))`, which tells both gcc and the reader that it is deliberate.',
    },
    quiz: [
      { q: 'A program compiles with 3 warnings and no errors. What happens?', options: ['No executable is produced', 'An executable is produced and runs, with whatever bugs the warnings point at', 'The warnings are fixed automatically', 'It runs only under a debugger'], answer: 1, explain: 'Warnings do not stop compilation (unless -Werror is used). The suspicious code is compiled exactly as written.' },
      { q: 'What does -g change in the program\'s machine code?', options: ['It adds checks around every memory access', 'Nothing: it adds .debug_* sections that the debugger reads', 'It disables optimization', 'It makes every variable volatile'], answer: 1, explain: 'GCC is designed so that -g does not change code generation. The debug sections are not loaded for execution. (Optimization level is a separate option.)' },
      { q: 'gdb prints "(No debugging symbols found in ./prog)" but `break main` still works. Why?', options: ['gdb guesses', 'main is in the ELF symbol table, which is separate from DWARF debug info', 'gdb recompiles the program', 'It cannot work'], answer: 1, explain: 'Function names are in the ELF symbol table (what nm shows) unless the binary is stripped. Without DWARF, gdb knows where main starts but not its source lines or variables.' },
      { q: 'Which warning catches `printf("%d\\n", some_long);`?', options: ['-Wparentheses', '-Wformat', '-Wsign-compare', '-Wuninitialized'], answer: 1, explain: '-Wformat checks printf/scanf arguments against the format string. gcc 13.3 enables it by default and suggests %ld.' },
    ],
    practical: { task: 'Which gcc option turns every warning into an error, so the build fails until all warnings are fixed?', accept: ['-werror', 'werror'], hint: 'It starts with -W.', explain: '-Werror. Many projects use it in continuous integration so warnings cannot pile up.' },
    revisitedIn: ['m10-gdb', 'm10-multifile'],
  }),

  /* ------------------------------------------------------------------ 2 */
  L({
    id: 'm10-gdb', title: 'GDB: breakpoints, watchpoints, stepping and backtraces',
    summary: 'Stop a running program where you choose, run it line by line, catch the moment a variable changes, and read the call stack.',
    prerequisites: ['m10-warnings', 'm3-callstack', 'm3-arrays'],
    intro: [
      'printf debugging works, but it is slow and you must guess in advance what to print. A **debugger** is a pause button with a microscope: freeze the program anywhere and look at variables, memory, the call stack and registers. **gdb**, the GNU debugger, is the standard debugger on Linux.',
      'Start it with `gdb ./prog`. Nothing runs until you type `run`. First set a **breakpoint**: `break scale` (a function), `break g1.c:12` (file and line) or `break 12` (a line in the current file). At a breakpoint the program freezes and gdb shows **the next line to run: it has not executed yet**. A **conditional breakpoint** such as `break scale if x == 4` stops only when its condition is true.',
      'Then move forward in small steps. **next** runs one line and treats a call as one step; **step** runs one line but goes **into** the call. **finish** runs until the current function returns and prints the return value. **continue** runs freely to the next stop. `print expr` evaluates any C expression; `info locals` and `info args` list variables.',
      'A **watchpoint** stops the program when a value **changes**, wherever that happens: `watch total`. It answers "who is overwriting my variable?" without knowing where to break. A **hardware watchpoint** costs nothing until the write. A **backtrace** (`bt`) lists the active calls, newest first: how the program got here. Each call is a **frame**; `up`, `down` and `frame N` choose which one you inspect. The lab is a real gdb session, captured command by command. Real mode uses the same engine: it compiles with `-g -O0` and steps with gdb.',
    ],
    terms: [
      { term: 'Debugger', meaning: 'A program that controls another one: stops it, steps it, and reads or changes its memory and registers.' },
      { term: 'Breakpoint', meaning: 'A location where the program stops when execution reaches it.' },
      { term: 'Watchpoint', meaning: 'A stop when an expression\'s value changes (watch), is read (rwatch) or either (awatch).' },
      { term: 'next / step', meaning: 'Run one source line. next treats a call as one line; step goes into it.' },
      { term: 'finish', meaning: 'Run until the current function returns, then print the return value.' },
      { term: 'continue', meaning: 'Resume until the next breakpoint, watchpoint, signal or exit.' },
      { term: 'Backtrace', meaning: 'The list of active calls (stack frames), from the current function down to main.' },
      { term: 'Frame', meaning: 'One active call: its arguments, locals and return address. Frame #0 is the innermost.' },
      { term: 'Hardware watchpoint', meaning: 'A watchpoint in the CPU\'s debug registers: full speed until the watched memory is written.' },
      { term: 'Conditional breakpoint', meaning: 'A breakpoint with a condition, e.g. `break scale if x == 4`. It stops only when the condition is true.' },
    ],
    lab: { id: 'm10-gdb', props: { session: 'basics' }, caption: 'A real gdb session on the program below: a breakpoint in scale, next, finish, a watchpoint on total, up, print with @ and /x, delete, and the end of the run. Click any command to jump to it, and watch the current line and the breakpoint list follow gdb\'s output.' },
    program: { realOnly: true, note: 'The program from the lab session. Step it in Real mode and compare with the lab: the stepper stops at the same lines gdb did. total should end at 140.', code: `#include <stdio.h>

int scale(int x, int factor) {
    int r = x * factor;
    return r;
}

int main(void) {
    int data[5] = {3, 1, 4, 1, 5};
    int total = 0;
    for (int i = 0; i < 5; i++) {
        total += scale(data[i], 10);
    }
    printf("total = %d\\n", total);
    return 0;
}
` },
    internals: [
      '**Patch.** How a breakpoint works on x86-64: gdb uses the `ptrace` system call to write the one-byte instruction `int3` (0xCC) over the first byte of the instruction at the breakpoint address. When the CPU executes it, the kernel stops the program with SIGTRAP and wakes gdb. To continue, gdb puts the original byte back, single-steps that one instruction, and writes 0xCC again. Breakpoint addresses in the file (0x1143 in the lab) become real addresses only after the program is loaded; with ASLR they change on every run.',
      '**Place.** Why a breakpoint on `scale` lands at line 4, not at the `{` on line 3: gdb skips the function\'s **prologue** (the instructions that set up the stack frame) using the line table, so that arguments are already in place when the program stops.',
      '**Watch.** Hardware watchpoints use the x86 debug registers DR0 to DR3: up to four addresses, each watching up to 8 bytes, checked by the CPU on every access at no cost. If you watch something bigger or too many things, gdb falls back to a **software watchpoint**: it single-steps the whole program and compares the value after every instruction, which can be thousands of times slower. A watchpoint on a local variable is deleted automatically when its function returns ("Watchpoint … deleted because the program has left the block").',
      '**Report.** The watchpoint in the lab reported the stop at line 11, the loop header, although `total +=` is on line 12. The CPU reports a data watchpoint **after** the writing instruction has completed, so the program counter already points at the next statement. Keep that in mind when a watchpoint seems to stop "one line late".',
      '**Unwind.** A backtrace is built by **unwinding** the stack: from the current registers, gdb uses the call-frame information (`.eh_frame`, or DWARF `.debug_frame`) to find where each frame saved its return address and the caller\'s registers, then repeats for the caller. Frame #1\'s address in the lab (…1a2) is the return address, the instruction right after the call, which is why gdb says "in main () … at g1.c:12" while the call is still in progress.',
      '**More commands.** `tbreak` (a one-time breakpoint), `until` (finish the current loop), `display expr` (print it at every stop), `info frame`, `set var x = 5` (change a variable), `condition N expr` and `ignore N count` (make breakpoint N conditional or skip it), `run < input.txt` (redirect stdin), and `start` (break at main and run).',
    ],
    experiments: [
      'In the lab, go to step 9, the first watchpoint stop. Read the Old value / New value lines, then predict what the next `continue` reports. (Answer: the breakpoint in scale is hit first.)',
      'Run the program in Real mode and step until total changes from 30 to 40. What is i at that moment?',
      'Imagine typing `break scale if x == 4`. How many times does it stop? (Once: only data[2] is 4.)',
      'In the program, change the factor to 0. Predict the final total, then check.',
    ],
    debug: {
      brief: 'hits should count the readings above 50 (there are 3), and last should be the final reading (9). The program prints hits = 9, last = 0. Nothing obviously writes 9 into hits. In gdb you would type `watch hits` and `continue` until you find the line that writes the unexpected value. Step it in Real mode and watch hits in the variables panel.',
      realOnly: true,
      code: `#include <stdio.h>

static int hits = 0;          // how many readings were above 50
static int last = 0;          // the most recent reading

void record(int *slot, int value) {
    *slot = value;
}

int main(void) {
    int readings[6] = {12, 55, 7, 61, 70, 9};
    int *last_slot = &hits;   // meant to point at last
    for (int i = 0; i < 6; i++) {
        if (readings[i] > 50)
            hits++;
        record(last_slot, readings[i]);
    }
    printf("hits = %d, last = %d\\n", hits, last);
    return 0;
}
`,
      hint: 'A watchpoint on hits would stop inside record(), at *slot = value. Which variable does slot point to?',
      rootCause: '`last_slot` was initialised with `&hits` instead of `&last`. record() writes each reading into hits, overwriting the count; after the loop, hits holds the last reading (9) and last is never touched. A watchpoint finds this immediately because it stops at the write, inside record(), however indirect the pointer path is.',
      fix: '`int *last_slot = &last;`. A pointer bug like this one is exactly what watchpoints are for: the wrong value is visible, but the line that writes it is not.',
    },
    quiz: [
      { q: 'gdb stops at "Breakpoint 1, scale (x=3, factor=10) at g1.c:4". Has line 4 run yet?', options: ['Yes', 'No: gdb shows the next line to execute', 'Only half of it', 'It depends on -O'], answer: 1, explain: 'gdb always shows the line it is about to execute. In the lab, `info locals` at that point would show r before it is assigned.' },
      { q: 'You are stopped in scale, called from main line 12. Which command runs the rest of scale and stops back in main, printing the return value?', options: ['next', 'step', 'finish', 'up'], answer: 2, explain: 'finish runs until the selected frame returns. up only changes which frame you look at; it runs nothing.' },
      { q: 'A variable gets a wrong value somewhere in a 5 000-line program. Which tool finds the line that writes it fastest?', options: ['A breakpoint on main', 'A watchpoint on the variable', 'next, 5 000 times', 'backtrace'], answer: 1, explain: 'A watchpoint stops at every change, wherever it happens. With a hardware watchpoint the program runs at full speed between changes.' },
      { q: 'In a backtrace, frame #1 shows the address 0x…1a2 in main. What is that address?', options: ['The start of main', 'The return address: the instruction after the call', 'The address of total', 'A random value'], answer: 1, explain: 'For every frame except #0, the saved program counter is the return address, the instruction the caller will execute when the callee returns.' },
    ],
    practical: { task: 'Which gdb command stops the program whenever the value of total changes? Type the full command.', accept: ['watch total'], hint: 'One word plus the variable name.', explain: '`watch total` creates a (hardware, when possible) watchpoint; continue then runs until total changes and prints the old and new values.' },
    revisitedIn: ['m10-gdb-regs', 'm10-coredump', 'm10-multifile'],
  }),

  /* ------------------------------------------------------------------ 3 */
  L({
    id: 'm10-gdb-regs', title: 'Registers, memory and disassembly in GDB',
    summary: 'Look below the C: CPU registers, raw memory bytes with x/, and the machine instructions with disassemble, stepi and nexti.',
    prerequisites: ['m10-gdb', 'm1-endian'],
    intro: [
      'Sometimes the source view is not enough. An optimised build skips lines, a crash lands in a library with no source, or you need the exact bytes in memory. gdb then drops one floor down and shows the machine itself: the CPU **registers**, the **bytes** at any address, and the **instructions** the compiler generated.',
      '`info registers` prints register values (`info registers rdi rsi` for a few), and `print $rax` uses one in an expression. The **calling convention** of x86-64 Linux fixes where values travel: **arguments arrive in rdi, rsi, rdx, rcx, r8, r9; an integer result leaves in rax**. `rip` holds the address of the next instruction, `rsp` is the stack pointer and `rbp` often the frame pointer. **eflags** holds the condition flags that arithmetic sets and jumps test.',
      '`x` ("examine") reads memory. `x/4xb &key` means 4 units, in hex, each one byte. The letters are a **count**, a **format** (x hex, d decimal, u unsigned, t binary, c char, s string, i instruction) and a **unit size** (b 1 byte, h 2, w 4, g 8). `x/s tag` reads a C string; `x/i $pc` decodes the instruction at the program counter. x86-64 is **little-endian**, so the lowest byte of a number comes first in a byte dump.',
      '`disassemble` prints the **disassembly** of the current function, with `=>` at the next instruction. `stepi` runs exactly **one machine instruction**; `nexti` does the same but steps over calls. One C line is often several instructions, so you watch a calculation one register at a time. A function that calls nothing may even keep its locals in the **red zone** below rsp. The lab replays a real session on a small function, mix(a, b); Real mode shows the same data in its Registers / Asm tab.',
    ],
    terms: [
      { term: 'Register', meaning: 'A small, fast storage cell inside the CPU (rax, rdi, rsp…), 64 bits on x86-64.' },
      { term: 'rip / $pc', meaning: 'The instruction pointer: the address of the next instruction to execute.' },
      { term: 'rsp, rbp', meaning: 'Stack pointer (top of the stack) and frame pointer (fixed base of the current frame at -O0).' },
      { term: 'eflags', meaning: 'The flags register: ZF, SF, CF, OF, PF… set by arithmetic, tested by conditional jumps.' },
      { term: 'Calling convention (System V AMD64 ABI)', meaning: 'Where arguments and results go: rdi, rsi, rdx, rcx, r8, r9 in; rax out (xmm0 for floating point).' },
      { term: 'x/NFU', meaning: 'gdb\'s examine command: N units, format F, unit size U, starting at an address.' },
      { term: 'stepi / nexti', meaning: 'Run one machine instruction; nexti steps over call instructions.' },
      { term: 'Disassembly', meaning: 'Machine code turned back into readable assembly instructions.' },
      { term: 'Red zone', meaning: 'The 128 bytes below rsp that a function calling nothing may use without moving rsp (System V ABI).' },
      { term: 'Little-endian', meaning: 'The least significant byte of a multi-byte value sits at the lowest address (x86-64).' },
    ],
    lab: { id: 'm10-gdb', props: { session: 'regs' }, caption: 'A real session at the machine level: arguments in rdi and rsi, the disassembly of mix, stepi and nexti through the instructions, eax and edx after the shift, the bytes of key and tag with x/, info frame, and the return value in rax.' },
    program: { realOnly: true, note: 'Run it in Real mode and open Registers / Asm. At the first line of mix, find 0x11223344 in rdi and 0xff in rsi. Step and watch eax change. The program prints v = 0x9a33cddb.', code: `#include <stdio.h>
#include <stdint.h>

uint32_t mix(uint32_t a, uint32_t b) {
    uint32_t t = a ^ b;
    return t + (a << 3);
}

int main(void) {
    uint32_t key = 0x11223344;
    char tag[8] = "gdb!";
    uint32_t v = mix(key, 0xff);
    printf("tag=%s v=0x%08x\\n", tag, v);
    return 0;
}
` },
    internals: [
      '**Compile.** Reading the disassembly of mix from the lab (gcc 12.2, -O0, Intel syntax). `push rbp; mov rbp,rsp` is the prologue. `mov DWORD PTR [rbp-0x14],edi` and `[rbp-0x18],esi` spill the two arguments to the stack, because at -O0 every variable lives in memory. `mov eax,[rbp-0x14]; xor eax,[rbp-0x18]; mov [rbp-0x4],eax` is `t = a ^ b`. `lea edx,[rax*8+0x0]` computes `a << 3` (lea does address arithmetic, which is a cheap multiply by 8), and `add eax,edx` adds t. `pop rbp; ret` returns with the result in eax.',
      '**Stack.** Why rsp equalled rbp inside mix: mix calls no other function, so gcc did not move rsp to reserve space; its locals at [rbp-0x4] … [rbp-0x18] sit in the **red zone** below rsp, which the System V ABI guarantees will not be overwritten by signal handlers. A function that makes calls must subtract from rsp first.',
      '**Memory.** Endianness in the memory dump: key = 0x11223344 appeared as `0x44 0x33 0x22 0x11` with `x/4xb`, but as `0x11223344` with `x/xw`. The bytes in memory are the same; x/xw reads four of them as one little-endian word. If you examine memory with the wrong unit size you see the bytes in an order that looks reversed.',
      '**Flags.** After the xor, `info registers eflags` showed `0x206 [ PF IF ]`. IF (interrupts enabled) is always set in user programs. PF is set because the low byte of the xor result, 0xbb = 1011 1011, has an even number of 1 bits (six). ZF and SF are clear: the result was not zero and its top bit was 0. lea and mov do not change flags, so they still describe the xor.',
      '**Return.** `info frame` in main reported "saved rip = 0x7feea956624a": the address in libc that main returns to (glibc\'s start-up code calls main). It also listed where the caller\'s rbp and rip are saved on the stack, which is exactly what a stack-smashing bug overwrites.',
      '**Settings.** Two settings make machine-level work easier: `set disassembly-flavor intel` (gdb defaults to AT&T syntax, where the destination comes last and registers have a % prefix), and `layout asm` / `layout split` in gdb\'s text UI, which keeps the source and disassembly on screen while you stepi. `display/i $pc` prints the next instruction after every step.',
    ],
    experiments: [
      'In the lab at step 5, find the instruction marked =>. How many instructions does line 5 (t = a ^ b) need?',
      'At step 14, explain why the first byte printed is 0x44. What would a big-endian CPU print?',
      'Change key to 0x00000001 in the program. Work out mix\'s result by hand (t = 0xfe, a << 3 = 8), then check in Real mode.',
      'In Real mode, step into mix and watch the Registers / Asm tab: which registers change on each step?',
    ],
    debug: {
      brief: 'This program prints the bytes of v. It should print 84 33 22 11, but the first line says ffffff84. Step it in Real mode; in gdb, `x/4xb &v` would show the bytes really are 84 33 22 11.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdint.h>

// Print the 4 bytes of v, lowest address first.
int main(void) {
    uint32_t v = 0x11223384;
    char *p = (char *)&v;
    for (int i = 0; i < 4; i++)
        printf("byte %d: %02x\\n", i, p[i]);
    return 0;
}
`,
      hint: 'What is the type of p[i]? What happens to a char whose value is 0x84 when it is passed to printf?',
      rootCause: 'char is signed on x86-64 Linux (the C standard lets each platform choose). The byte 0x84 read as a signed char is -124. Passed to printf, it is promoted to int -124, which is 0xffffff84, and %x prints all of it. Memory was always correct: the bug is in how the byte is read.',
      fix: 'Read bytes through `unsigned char *p` (or `uint8_t *`), which gives 0..255. gdb\'s x/xb shows the true bytes, which is how you know the problem is the conversion and not the data.',
    },
    quiz: [
      { q: 'gdb stops at the start of f(10, 20) on x86-64 Linux. Where is the value 20?', options: ['rdi', 'rsi', 'rax', 'on the stack, always'], answer: 1, explain: 'The second integer argument is passed in rsi (the first in rdi), per the System V AMD64 ABI.' },
      { q: 'int x = 0x0A0B0C0D at address A. What does `x/4xb &x` print on x86-64?', options: ['0x0a 0x0b 0x0c 0x0d', '0x0d 0x0c 0x0b 0x0a', '0x0a0b0c0d', '0xd 0xc 0xb 0xa in decimal'], answer: 1, explain: 'Little-endian: the least significant byte (0x0d) is at the lowest address.' },
      { q: 'What is the difference between stepi and next?', options: ['None', 'stepi executes one machine instruction; next executes one source line', 'stepi enters functions, next does not', 'stepi only works without -g'], answer: 1, explain: 'stepi/nexti work at instruction level; step/next at source-line level. nexti and next both step over calls.' },
      { q: 'After `finish` from a function returning uint32_t, where is the value?', options: ['eax (the low half of rax)', 'rdi', 'xmm0', 'rsp'], answer: 0, explain: 'Integer return values are in rax; a 32-bit value is in eax. In the lab, print/x $rax showed 0x9a33cddb.' },
    ],
    practical: { task: 'Write the gdb command that shows 8 bytes, in hex, starting at the address of the variable tag.', accept: ['x/8xb tag', 'x/8xb &tag', 'x/8bx tag', 'x/8bx &tag'], hint: 'x / count format unit, then the address. An array name is already an address.', explain: '`x/8xb tag`: 8 units, hex format, byte size. In the lab it printed 0x67 0x64 0x62 0x21 0x00 0x00 0x00 0x00, which is "gdb!" plus zero padding.' },
    revisitedIn: ['m10-coredump'],
  }),

  /* ------------------------------------------------------------------ 4 */
  L({
    id: 'm10-coredump', title: 'Core dumps and segmentation faults',
    summary: 'What a segmentation fault is, how the kernel reports it, how to save a core dump, and how to rebuild the crash from one in gdb.',
    prerequisites: ['m10-gdb', 'm10-gdb-regs', 'm3-struct'],
    intro: [
      'A **segmentation fault** is an access to memory the program may not touch. Either nothing is mapped at the address (NULL, a freed and unmapped region, a wild pointer), or a mapped page is used the wrong way (writing read-only memory, executing data). A **NULL pointer dereference** is the classic case. The CPU raises a **page fault**, the kernel finds the access invalid, and it sends the signal **SIGSEGV**. Unless the program handles it, the process dies.',
      'The shell prints `Segmentation fault (core dumped)`. **The exit status is 128 + the signal number**: 128 + 11 = **139**. Other crash signals follow the same rule: **SIGABRT (6)** from abort() (a failed assert, or glibc detecting heap corruption), SIGBUS (7), SIGFPE (8, integer division by zero), SIGILL (4).',
      'A **core dump** is a photograph of the dying process: its memory and registers at the moment it died. Open it with `gdb ./prog core` and `backtrace`, `print` and `x` work as if the program were stopped at the crash, long afterwards and on another machine. That is how crashes from production, test servers and customers get debugged. **gcore** writes the same snapshot of a live process without killing it.',
      'Two settings decide whether a core is written. The core size limit, **ulimit -c**, is per process and inherited; 0 means "no core files". The kernel setting `/proc/sys/kernel/core_pattern` (**core_pattern**) says where the core goes: a file name pattern, or, if it starts with `|`, a program that reads the core on stdin. On this Ubuntu machine that is **apport** (`|/usr/share/apport/apport …`); other systems use **systemd-coredump** (read with `coredumpctl`). Containers like the course sandbox usually disable core dumps. The lab walks a real core dump from this machine, from gdb\'s first line to the root cause.',
    ],
    terms: [
      { term: 'Segmentation fault (SIGSEGV, 11)', meaning: 'The signal sent for an invalid memory access.' },
      { term: 'Page fault', meaning: 'A CPU exception when an access fails with the current page tables. The kernel fixes it (loads the page) or signals the process.' },
      { term: 'Core dump', meaning: 'A file (ELF type "core") holding a dead process\'s memory and registers.' },
      { term: 'ulimit -c', meaning: 'Shows or sets the core file size limit (RLIMIT_CORE). 0 means no core.' },
      { term: 'core_pattern', meaning: 'Kernel setting for where core dumps go: a file pattern or a pipe to a program.' },
      { term: 'apport / systemd-coredump', meaning: 'Crash handlers that receive core dumps through core_pattern and store them.' },
      { term: 'Exit status 128 + N', meaning: 'How a shell reports a process killed by signal N (139 = SIGSEGV, 134 = SIGABRT).' },
      { term: 'SIGABRT (6)', meaning: 'Sent by abort(): a failed assert(), or glibc detecting heap corruption such as a double free.' },
      { term: 'gcore / generate-core-file', meaning: 'Writes a core file of a live process without killing it.' },
      { term: 'NULL pointer dereference', meaning: 'Accessing memory through a pointer whose value is 0. Address 0 is never mapped on Linux, so it faults.' },
    ],
    lab: { id: 'm10-core', caption: 'A real crash from this machine: the shell message, the kernel\'s log line (decode its page-fault error code), and the core file opened in gdb. Step through the frames from the libc crash site down to main and collect the evidence. Change the error code to see what each bit means.' },
    program: { realOnly: true, note: 'The parent forks a child that writes through a NULL pointer, then decodes how the child died. Check the System calls tab: strace shows the SIGSEGV with si_addr=NULL and "+++ killed by SIGSEGV". What the core lines print depends on the machine running it.', code: `#define _GNU_SOURCE
#include <signal.h>
#include <stdio.h>
#include <string.h>
#include <sys/resource.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    struct rlimit rl;
    getrlimit(RLIMIT_CORE, &rl);
    if (rl.rlim_cur == RLIM_INFINITY)
        printf("core file size limit: unlimited\\n");
    else
        printf("core file size limit: %llu bytes\\n", (unsigned long long)rl.rlim_cur);
    fflush(stdout);                      // empty the buffer before fork() copies it

    pid_t pid = fork();
    if (pid == 0) {                      // child: crash on purpose
        volatile int *p = NULL;
        *p = 42;                         // write to address 0
        _exit(0);                        // never reached
    }

    int status;
    waitpid(pid, &status, 0);
    if (WIFSIGNALED(status)) {
        int sig = WTERMSIG(status);
        printf("child was killed by signal %d (%s)\\n", sig, strsignal(sig));
        printf("core dumped: %s\\n", WCOREDUMP(status) ? "yes" : "no");
        printf("a shell would report exit status %d (128 + %d)\\n", 128 + sig, sig);
    }
    return 0;
}
` },
    internals: [
      '**Fault.** The crash in the lab, as the shell printed it (bash, after `ulimit -c unlimited`):\n```\nbash: line 1: 4161672 Segmentation fault      (core dumped) ./users\nexit status: 139\n```\nand the kernel\'s log line (from /var/log/kern.log; timestamp and host name removed):\n```\nusers[4161672]: segfault at 0 ip 00007fbb66593a6b sp 00007ffc00844a88 error 4 in libc.so.6[193a6b,7fbb66428000+188000]\n```\n`segfault at 0` is the address accessed; `ip` the faulting instruction; `error 4` the x86 page-fault error code (bit 2 set: user mode; bits 0 and 1 clear: a read of a page that is not present). `libc.so.6[193a6b,…]` gives the offset in the file, so `gdb -batch -ex "info symbol 0x193a6b" /lib/x86_64-linux-gnu/libc.so.6` printed `__strcmp_avx2_rtm + 27 in section .text`, without needing the core at all.',
      '**Open.** `gdb ./users core.users` (gdb 15.1) printed `Core was generated by ./users`, `Program terminated with signal SIGSEGV, Segmentation fault.` and frame #0 `__strcmp_avx2_rtm () at ../sysdeps/x86_64/multiarch/strcmp-avx2.S:283`. Then `info registers rdi` showed 0x0 and `x/i $pc` showed `vmovdqu (%rdi),%ymm0`: strcmp\'s first argument was NULL. `frame 1` and `print users[i]` showed `{name = 0x0, age = 0}`, the sentinel at the end of the table. The executable must be the exact build that crashed (gdb warns "core file may not match specified executable file" otherwise), with -g if you want source lines.',
      '**Read.** Rules for reading a crash backtrace. (1) Frame #0 is where the CPU faulted, often inside libc (strcmp, memcpy, free); the bug is almost always in the caller that passed the bad pointer, so find the newest frame in your own code. (2) Locals of frames whose calls have not returned can be stale: in the lab, `u` in age_of still held a value from an earlier call. (3) The faulting address tells a lot: 0 or a small number is a NULL (plus a field offset), addresses like 0x4141414141414141 are user data used as a pointer, an address just below a stack region is a stack overflow.',
      '**Save.** How core dumps were saved on this machine. With `ulimit -c` at 0, the shell still said "(core dumped)", but no core file was kept; with `ulimit -c unlimited`, apport saved it as `/var/lib/apport/coredump/core.<path>.<uid>.<boot-id>.<pid>.<time>`. When core_pattern is a pipe, the kernel hands the dump to the handler program and the handler decides what to keep, so "(core dumped)" alone does not prove that a file exists. On systemd-based systems, `coredumpctl list` and `coredumpctl gdb <pid>` do the same job.',
      '**Abort.** Some crashes are detected by a library, not the MMU. In the Debug program, glibc\'s free() notices that a chunk is already in its free list (tcache) and calls abort(), which raises SIGABRT. The backtrace (host gdb 15.1) then shows the detector, not the bug: `__pthread_kill_implementation` → `raise` → `abort` → `__libc_message_impl` → `malloc_printerr (str="free(): double free detected in tcache 2")` → `_int_free` → `free` → `conn_close (c=…) at df.c:8` → `main () at df.c:19`. Read past the libc frames to the first frame in your code, and then ask which earlier call freed the same pointer.',
      '**Snapshot.** You can also write a core file without a crash: `gcore PID` from a shell, or `generate-core-file` inside gdb. That snapshot is useful for a program that hangs: dump it, kill it, and inspect the stacks of all its threads at leisure with `thread apply all bt`.',
    ],
    experiments: [
      'In the lab, set the error code to 6, then to 7. Which bit separates read from write? Which one says the page existed?',
      'Run the program in Real mode and open the System calls tab. Find the child\'s SIGSEGV line and the parent\'s wait4 result.',
      'Change `*p = 42;` to `int x = *p; (void)x;`, a read. Does the signal change? (No: both are invalid accesses to an unmapped page.)',
      'Replace the NULL write with `abort();` in the child. Predict the signal number and the shell exit status (6 and 134).',
    ],
    debug: {
      brief: 'This program closes a connection twice by mistake. It prints "closing uplink0" and then dies; in a shell it ends with "free(): double free detected in tcache 2" and "Aborted (core dumped)", exit status 134. Run it in Real mode and look at the signal, then explain the backtrace quoted in the internals section.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct conn { char *name; };

void conn_close(struct conn *c) {
    free(c->name);                  // frees the buffer, but c->name still points at it
}

int main(void) {
    struct conn c;
    c.name = malloc(16);
    if (c.name == NULL) return 1;
    strcpy(c.name, "uplink0");
    printf("closing %s\\n", c.name);
    conn_close(&c);
    // ... much later, an error path closes the same connection again
    conn_close(&c);
    printf("done\\n");
    return 0;
}
`,
      hint: 'conn_close frees c->name but does not change c->name. What does the second call pass to free()?',
      rootCause: 'After the first conn_close, c.name is a **dangling pointer**: it still holds the address of a freed block. The second conn_close passes the same address to free() again. A double free is undefined behaviour; glibc 2.29 and later usually detect this case (the chunk is already in the tcache free list) and call abort(), so the process dies with SIGABRT inside free, two frames above the real mistake.',
      fix: 'Set the pointer to NULL after freeing it: `free(c->name); c->name = NULL;`. free(NULL) does nothing, so closing twice becomes harmless. AddressSanitizer reports the double free with both stacks: where it was freed first and where it is freed again.',
    },
    quiz: [
      { q: 'A program dies and the shell\'s $? is 139. What happened?', options: ['It returned 139 from main', 'It was killed by signal 11 (SIGSEGV)', 'It was killed by signal 139', 'It ran out of memory'], answer: 1, explain: '139 = 128 + 11. A shell reports death by signal N as 128 + N.' },
      { q: 'The kernel logs "segfault at 0 … error 6". What kind of access was it?', options: ['A user-mode read of an unmapped page', 'A user-mode write of an unmapped page', 'A kernel write', 'An instruction fetch'], answer: 1, explain: '6 = binary 110: bit 1 (write) and bit 2 (user mode) set; bit 0 clear, so the page was not present. Address 0 means a NULL pointer write.' },
      { q: 'A backtrace from a core shows #0 memcpy (libc), #1 parse_header (your code), #2 main. Where do you look first?', options: ['memcpy: it crashed there', 'parse_header: the arguments it passed to memcpy', 'main', 'The kernel'], answer: 1, explain: 'Library functions crash when given bad arguments. Select frame 1 and check the pointers and sizes passed to memcpy.' },
      { q: 'Why is `ulimit -c` often 0 by default?', options: ['Core files cannot exist on Linux', 'Core files can be large and can contain secrets from memory, so they are opt-in', 'gdb cannot read them', 'They slow the program down'], answer: 1, explain: 'A core is a copy of the process\'s memory: it can be as large as the process and may contain passwords or keys. Systems enable them deliberately, often through a crash handler.' },
    ],
    practical: { task: 'gdb ./prog core shows frame #0 in strlen (libc) and frame #1 in your function load_name. Which gdb command selects load_name\'s frame so you can print its variables?', accept: ['frame 1', 'f 1', 'up', 'up 1'], hint: 'Frames are numbered from 0.', explain: '`frame 1` (or `up` from frame 0) selects the caller. `print` and `info locals` then use load_name\'s variables.' },
    revisitedIn: ['m10-sanitizers'],
  }),

  /* ------------------------------------------------------------------ 5 */
  L({
    id: 'm10-valgrind', title: 'Valgrind: memory errors and leaks without recompiling',
    summary: 'Valgrind\'s Memcheck runs your program on a simulated CPU and reports invalid accesses, uninitialised values and leaks. Here is how it works, and what to use when it is missing.',
    prerequisites: ['m10-coredump', 'm3-strings'],
    intro: [
      '**Valgrind** is a framework of tools that watch a program run. Its best-known tool, **Memcheck**, finds memory bugs: reads or writes outside a heap block, use after free(), use of an **uninitialised value**, double free, and **leaks**. **No recompilation is needed**: run `valgrind --leak-check=full ./prog` on the normal executable. A `-g` build adds file and line numbers to the reports.',
      'Valgrind never runs your code directly on the CPU. It translates the machine code, a small block at a time, into its own form, adds checking code, and runs the result on a simulated CPU. This **dynamic binary instrumentation** is why no rebuild is needed, and also why it is slow: the Valgrind quick-start guide says programs run 20 to 30 times slower under Memcheck.',
      '**Valgrind is not installed on this machine, nor in the course sandbox.** So this lesson shows no captured Valgrind output. It describes what Memcheck does, shows the shape of its reports (marked as an illustration), and captures the same leak with a tool that is available here: **LeakSanitizer (LSan)**, part of AddressSanitizer (next lesson).',
      'A **memory leak** is allocated memory that no pointer refers to any more, so it can never be freed. In a short program it is harmless: the operating system frees everything at exit. In a daemon that runs for months, such as a network service on a switch, a few bytes per request eventually exhaust memory. Leak checkers run at exit and list every block still allocated, with the stack that allocated it, sorted into **definitely lost**, indirectly lost, possibly lost and still reachable. For uninitialised reads, **--track-origins=yes** also says where the bad value came from.',
    ],
    terms: [
      { term: 'Valgrind', meaning: 'A dynamic binary instrumentation framework: runs a program on a simulated CPU with added checks.' },
      { term: 'Memcheck', meaning: 'Valgrind\'s default tool: invalid accesses, uninitialised values, bad frees, leaks.' },
      { term: 'Memory leak', meaning: 'Allocated memory that is never freed. "Definitely lost": no pointer to it remains.' },
      { term: 'Uninitialised value', meaning: 'A variable or heap byte read before anything was stored in it. Its content is unspecified.' },
      { term: 'Definitely / indirectly / possibly lost, still reachable', meaning: 'Memcheck\'s leak categories: no pointer at all; only reachable from another leaked block; only an interior pointer; a pointer still exists at exit.' },
      { term: 'Dynamic binary instrumentation', meaning: 'Adding analysis code to a program\'s machine code while it runs, without recompiling it.' },
      { term: 'LeakSanitizer (LSan)', meaning: 'A leak detector built into AddressSanitizer. It scans memory for pointers at exit.' },
      { term: '--track-origins=yes', meaning: 'Memcheck option that also reports where an uninitialised value came from (slower).' },
    ],
    lab: { id: 'm10-sanitizer', props: { report: 'lsan' }, caption: 'A real LeakSanitizer report for this lesson\'s program, captured in the course sandbox with leak detection turned on. Step through it: what leaked, how many bytes, and the allocation stack. The other tabs hold the reports used in the next lesson.' },
    program: { realOnly: true, note: 'The plain run prints "LEAK OK" and exits with status 0: leaks are invisible from outside. The workspace\'s ASan + UBSan run turns leak detection off (detect_leaks=0), so the leak report in the lab was captured separately with it on.', code: `#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// returns a new upper-case copy of s; the caller must free() it
char *dup_upper(const char *s) {
    size_t n = strlen(s);
    char *p = malloc(n + 1);
    if (p == NULL) exit(1);
    for (size_t i = 0; i < n; i++)
        p[i] = (char)toupper((unsigned char)s[i]);
    p[n] = '\\0';
    return p;
}

int main(void) {
    char *a = dup_upper("leak");    // never freed
    char *b = dup_upper("ok");
    printf("%s %s\\n", a, b);
    free(b);
    return 0;
}
` },
    internals: [
      '**Shadow.** Memcheck keeps **shadow state** for every byte of the program: an "A bit" (is this byte addressable?) and 8 "V bits" (is each bit of the value defined?). malloc marks a new block addressable but undefined; writes make bytes defined; free marks the block unaddressable and keeps it in a queue for a while, so use-after-free is caught. Uninitialised values may be copied freely (that is legal C, for example copying a struct with padding); Memcheck only reports when an undefined value **affects behaviour**: a conditional jump, an address, or a system call argument. That is why its message reads "Conditional jump or move depends on uninitialised value(s)".',
      '**Report.** The shape of a Memcheck leak report for this lesson\'s program (illustrative format, not captured: Valgrind is not installed here; PID, addresses and the summary counts are placeholders):\n```\n==PID== HEAP SUMMARY:\n==PID==     in use at exit: 5 bytes in 1 blocks\n==PID==   total heap usage: N allocs, N-1 frees, … bytes allocated\n==PID==\n==PID== 5 bytes in 1 blocks are definitely lost in loss record 1 of 1\n==PID==    at 0x…: malloc (vg_replace_malloc.c:…)\n==PID==    by 0x…: dup_upper (v1.c:9)\n==PID==    by 0x…: main (v1.c:18)\n==PID==\n==PID== LEAK SUMMARY:\n==PID==    definitely lost: 5 bytes in 1 blocks\n```\nEvery line starts with the process id between == signs, so Valgrind\'s output can be separated from the program\'s.',
      '**Capture.** What was really captured: the same leak, found by LeakSanitizer (gcc 12.2, `-fsanitize=address`, in the course sandbox):\n```\n==18==ERROR: LeakSanitizer: detected memory leaks\n\nDirect leak of 5 byte(s) in 1 object(s) allocated from:\n    #0 0x7f1af52f99cf in __interceptor_malloc ../../../../src/libsanitizer/asan/asan_malloc_linux.cpp:69\n    #1 0x557d75251224 in dup_upper /work/v1.c:9\n    #2 0x557d75251351 in main /work/v1.c:18\n    #3 0x7f1af5087249  (/lib/x86_64-linux-gnu/libc.so.6+0x27249)\n\nSUMMARY: AddressSanitizer: 5 byte(s) leaked in 1 allocation(s).\n```\nThe exit status became 1. Note that "LEAK OK" did not appear in that captured output: stdout was a pipe, so it was fully buffered, and LeakSanitizer ends the process before the buffer is flushed. In a terminal (line-buffered) the line appears.',
      '**Compare.** Valgrind: no recompilation, works on any binary including libraries you cannot rebuild, finds uninitialised reads; but 20–30× slower, x86/ARM Linux and a few other platforms only, and it cannot see overflows between two stack or global variables (it only knows heap block boundaries). Sanitizers: need a rebuild, about 2× slower for ASan, catch stack and global overflows too, but ASan does not detect uninitialised reads (that is MemorySanitizer, available in clang, not gcc). Many teams run both in their test suites.',
      '**Other tools.** Other Valgrind tools use the same engine: **Cachegrind** simulates caches and counts misses per source line, **Callgrind** builds call graphs with instruction counts (view with KCachegrind), **Massif** profiles heap usage over time, and **Helgrind** and **DRD** find data races and lock-order problems. Useful Memcheck options: `--leak-check=full --show-leak-kinds=all`, `--track-origins=yes`, `--error-exitcode=1` (fail a test run on any error), and `--gen-suppressions=yes` to silence known library noise.',
    ],
    experiments: [
      'In the lab, find the line that says how many bytes leaked. Check it against the code: why 5 for "leak"?',
      'Add `free(a);` before `return 0;` in the program. Which line of the report disappears?',
      'Change `dup_upper("leak")` to `dup_upper("a much longer leaking string")`. Predict the leak size LeakSanitizer would report (strlen + 1).',
      'On a machine with Valgrind, run `valgrind --leak-check=full ./prog` on this program. Compare with the illustrative report above.',
    ],
    debug: {
      brief: 'find_max should return the largest temperature, -3. The program prints max = 0 (on our runs; the value is not guaranteed). gcc -Wall -Wextra at -O0 prints no warning at all. Memcheck would report "Conditional jump or move depends on uninitialised value(s)" at line 6.',
      realOnly: true,
      code: `#include <stdio.h>

int find_max(const int *a, int n) {
    int best;                       // never initialised
    for (int i = 0; i < n; i++)
        if (a[i] > best)
            best = a[i];
    return best;
}

int main(void) {
    int temps[4] = {-7, -3, -12, -5};
    printf("max = %d\\n", find_max(temps, 4));
    return 0;
}
`,
      hint: 'What is the value of best when the first comparison a[0] > best runs?',
      rootCause: '`best` is never initialised. In C17, reading an automatic variable that was never assigned and whose address is never taken is undefined behaviour (6.3.2.1p2). In practice at -O0 it holds whatever was left in that stack slot; here it happened to be 0, which is larger than every negative temperature, so it was never replaced. gcc 12.2 and 13.3 warn about this only when optimising (`-O2` printed "‘best’ may be used uninitialized").',
      fix: 'Start from a real element: `int best = a[0];` and loop from i = 1 (for n > 0). Initialise every variable when you declare it; build once with -O2 -Wall to get the extra flow-based warnings; run tests under Memcheck (or clang\'s MemorySanitizer) to catch the ones that remain.',
    },
    quiz: [
      { q: 'Why does a program run 20–30× slower under Memcheck?', options: ['It recompiles the program with -O0', 'It translates the machine code and runs it on a simulated CPU with checks added', 'It writes every access to disk', 'It runs it in a virtual machine with a different kernel'], answer: 1, explain: 'Valgrind is a dynamic binary translator: every block of code is translated and instrumented before it runs, and every memory access also updates shadow state.' },
      { q: 'A leak report says "definitely lost". What does that mean?', options: ['The block was freed twice', 'No pointer anywhere in memory refers to the block any more', 'The block is still in use', 'The program crashed'], answer: 1, explain: 'Definitely lost: the program can never free it again. "Still reachable" means a pointer still exists at exit (often harmless, e.g. a global buffer).' },
      { q: 'Memcheck copies an uninitialised int into another variable without using it. Does it report an error?', options: ['Yes, immediately', 'No: it reports only when the undefined value affects control flow, an address or a system call', 'Only with -g', 'Only for heap memory'], answer: 1, explain: 'Copying undefined bytes is common and legal (struct padding). Memcheck tracks definedness and reports at the point where it matters.' },
      { q: 'Which can Memcheck find that gcc\'s AddressSanitizer cannot?', options: ['Heap buffer overflow', 'Use after free', 'Use of uninitialised values', 'Double free'], answer: 2, explain: 'ASan tracks addressability, not definedness. Uninitialised reads need Memcheck or MemorySanitizer (clang only).' },
    ],
    practical: { task: 'Which Valgrind command-line option makes Memcheck list each leaked block with the stack that allocated it? Type the option.', accept: ['--leak-check=full', 'leak-check=full'], hint: '--leak-check=…', explain: '`valgrind --leak-check=full ./prog`. Add --show-leak-kinds=all to include "still reachable" blocks too.' },
    revisitedIn: ['m10-sanitizers'],
  }),

  /* ------------------------------------------------------------------ 6 */
  L({
    id: 'm10-sanitizers', title: 'AddressSanitizer, UBSan and ThreadSanitizer',
    summary: 'The compiler inserts checks that stop the program at the first invalid access (ASan), undefined operation (UBSan) or data race (TSan), with an exact report.',
    prerequisites: ['m10-valgrind', 'm3-ub', 'm3-arrays'],
    intro: [
      'Memory bugs in C are hard because **the program usually does not crash where the bug is**. One element past the end of an array may change nothing, silently corrupt another variable, or crash much later inside malloc. A classic source is an **off-by-one** loop. A **sanitizer** is a smoke detector: the compiler inserts checks so the program stops at the first bad operation and prints the file, line and stack.',
      '**AddressSanitizer (ASan)**, `-fsanitize=address`, checks every load and store: heap, stack and global overflows, use after free, use after return, double free. It records which bytes are valid in **shadow memory**, surrounds every block with a poisoned **red zone**, and holds freed blocks in **quarantine**. **UBSan**, `-fsanitize=undefined`, checks what C leaves undefined: signed overflow, shifts by too many bits, misaligned pointers, NULL dereferences, out-of-bounds indexes into arrays of known size. **ThreadSanitizer (TSan)**, `-fsanitize=thread`, finds a **data race** between threads.',
      'Sanitizers are part of gcc and clang: rebuild with the flag, plus `-g` for line numbers. ASan typically slows a program about 2×, TSan 5–15×, so they belong in debug builds and tests, not production. **ASan and TSan cannot be combined in one build.**',
      'In Real mode the workspace has an **ASan + UBSan** checkbox. When it is on, your program is built a second time with `-fsanitize=address,undefined` and run; the report appears in the **Build & run** tab. This lesson\'s program has an off-by-one write that the normal build does not notice at all.',
    ],
    terms: [
      { term: 'Sanitizer', meaning: 'Run-time checking code inserted by the compiler (-fsanitize=…).' },
      { term: 'AddressSanitizer (ASan)', meaning: 'Detects invalid memory accesses using shadow memory and red zones.' },
      { term: 'Shadow memory', meaning: 'A separate memory area where ASan records, for every 8 bytes of program memory, how many are addressable.' },
      { term: 'Red zone', meaning: 'Poisoned bytes around each heap block, stack array and global, where overflows land.' },
      { term: 'Quarantine', meaning: 'ASan keeps freed blocks unusable for a while, so a use-after-free hits poisoned memory.' },
      { term: 'UBSan', meaning: 'Detects undefined behaviour such as signed overflow and invalid shifts.' },
      { term: 'ThreadSanitizer (TSan)', meaning: 'Detects data races by tracking which accesses are ordered by locks, atomics and thread start/join.' },
      { term: 'Data race', meaning: 'Two threads access the same memory, at least one writes, and nothing orders the accesses. Undefined behaviour in C11/C17.' },
      { term: 'Off-by-one', meaning: 'A loop or index that goes one element too far (or stops one too early), e.g. i <= n instead of i < n.' },
    ],
    lab: { id: 'm10-sanitizer', props: { report: 'asan' }, caption: 'Real sanitizer reports, annotated line by line: the ASan report for this lesson\'s program, UBSan reports for signed overflow and a too-large shift, a TSan data-race report and a leak report. Under the ASan report, change the block size and the index to see how the shadow byte decides whether a write is allowed.' },
    program: { realOnly: true, note: 'Run it in Real mode: it prints the right sum and exits with status 0. Now tick "ASan + UBSan" and run again: the Build & run tab shows heap-buffer-overflow at prog.c line 9, the same report as the lab.', code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int n = 9;
    int *sq = malloc(n * sizeof *sq);      // room for sq[0] .. sq[8]
    if (sq == NULL) return 1;
    for (int i = 0; i <= n; i++)           // bug: i == n writes sq[9]
        sq[i] = i * i;
    long sum = 0;
    for (int i = 0; i < n; i++)
        sum += sq[i];
    printf("sum of squares 0..%d = %ld\\n", n - 1, sum);
    free(sq);
    return 0;
}
` },
    internals: [
      '**Check.** Every 8 bytes of memory have one **shadow byte**: 0 means all 8 are addressable, k (1–7) means only the first k are, and negative values (shown as fa, fd, f1…) mark red zones, freed memory and so on. The compiler adds a check before each access, roughly: `s = *(addr >> 3 + offset); if (s != 0 && ((addr & 7) + size - 1) >= s) report();`. malloc(36) gives 4 full granules (00 00 00 00) and one with 4 valid bytes (04); the write to sq[9] covers bytes 36–39, in the granule marked 04 at offsets 4–7, so it fails. The real report printed exactly that row: `fa fa 00 00 00 00[04]fa fa …`.',
      '**Padding.** Why the normal build did not notice: malloc(36) really returns a chunk with room for 40 bytes (glibc rounds chunk sizes to multiples of 16, minus 8 bytes of header), so sq[9] landed in padding. This is still undefined behaviour, and the result depends on the allocator. With n = 10 (malloc(40), no padding left), the plain build in the sandbox died with `Fatal glibc error: malloc assertion failure in sysmalloc: …` and `Aborted`: the write had overwritten the size field of the next chunk, and malloc only noticed later, inside printf. ASan reported both versions at the line of the write.',
      '**UBSan.** UBSan reports are one line per problem, captured in the sandbox for a small program: `prog.c:5:15: runtime error: signed integer overflow: 2147483646 + 10 cannot be represented in type \'int\'` and `prog.c:12:34: runtime error: shift exponent 32 is too large for 32-bit type \'int\'`. Without the sanitizer the same program printed `average = -1073741820` and `1 << bits = 1`, without a warning. By default UBSan prints and continues; `-fno-sanitize-recover=all` makes it stop at the first error, which is what you want in tests.',
      '**TSan.** ThreadSanitizer keeps, for each thread, a **vector clock**: a counter per thread that records which events of other threads it has "seen" through locks, atomics, pthread_create and pthread_join. Each 8-byte word of memory remembers its last few accesses. If two accesses to the same word, one of them a write, are not ordered by that happens-before relation, TSan reports a race even if, on this run, the threads did not actually overlap. In the captured report the TSan run printed the correct total (200000) and still reported the race, with exit status 66. TSan is not available in the workspace (only ASan + UBSan); the report in the lab was captured in the same sandbox image.',
      '**Settings.** `ASAN_OPTIONS=detect_leaks=1:abort_on_error=1:halt_on_error=1`, `UBSAN_OPTIONS=print_stacktrace=1`, `TSAN_OPTIONS=second_deadlock_stack=1`. Keep `-fno-omit-frame-pointer` for fast, reliable stacks. Build the whole program, including your libraries, with the same sanitizer. Run the test suite under ASan + UBSan in continuous integration: a sanitizer only reports bugs on the paths that actually execute.',
    ],
    experiments: [
      'In the lab\'s shadow model, set the index to 8 (the last valid int), then 9, then 10. Read the shadow byte and the verdict each time.',
      'In the model, set the malloc size to 40 and the index to 10. Which shadow value is checked now? (fa: the whole granule is red zone.)',
      'In the program, fix the loop to `i < n` and run with ASan + UBSan. The report disappears and the exit status is 0.',
      'Add `int big = 2147483647; big++;` to the program and run with ASan + UBSan. Read the UBSan line in Build & run.',
    ],
    debug: {
      brief: 'Two threads each add 1 to a shared counter 100 000 times, so the program should print 200000. Plain runs printed 129760, 121590 and 108880 in the sandbox, a different value each time. ThreadSanitizer (not available in the workspace) reported a data race; its full report is in the lab\'s TSan tab. Run it in Real mode a few times and compare.',
      realOnly: true,
      code: `#define _GNU_SOURCE
#include <pthread.h>
#include <stdio.h>

static long counter = 0;                // shared, no lock

static void *work(void *arg) {
    (void)arg;
    for (int i = 0; i < 100000; i++)
        counter++;                      // read-modify-write race
    return NULL;
}

int main(void) {
    pthread_t a, b;
    pthread_create(&a, NULL, work, NULL);
    pthread_create(&b, NULL, work, NULL);
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    printf("counter = %ld (expected 200000)\\n", counter);
    return 0;
}
`,
      hint: 'counter++ is three steps: load, add, store. What happens if both threads load the same value before either stores?',
      rootCause: 'counter++ on a shared variable is a read-modify-write with no synchronisation. Two threads can both read 5000, both add 1 and both store 5001: one increment is lost. Because nothing orders the accesses, this is a data race, which C11/C17 define as undefined behaviour (5.1.2.4p35), so even the "lost updates" explanation is only what typically happens.',
      fix: 'Make the increment atomic (`#include <stdatomic.h>`, `static atomic_long counter;` then `counter++` or `atomic_fetch_add(&counter, 1)`), or protect it with a pthread_mutex. Better for performance: let each thread count in a local variable and add it to the total once, under the lock, at the end.',
    },
    quiz: [
      { q: 'ASan reports "heap-buffer-overflow … 0 bytes to the right of 40-byte region". What happened?', options: ['A read 40 bytes before the block', 'An access to the first byte just after the end of a 40-byte block', 'A double free', 'A leak of 40 bytes'], answer: 1, explain: '"0 bytes to the right" means the access starts exactly at the end of the block: the classic one-element-too-far.' },
      { q: 'A program passes all tests normally but ASan reports an error. What is the right conclusion?', options: ['ASan is wrong: the tests pass', 'The program has a real bug that the normal build did not show on these runs', 'The bug is in libc', 'The tests need -O2'], answer: 1, explain: 'Undefined behaviour can look fine for years. ASan checks every access, so its report is almost always a true positive.' },
      { q: 'Which sanitizer finds `int x = INT_MAX; x + 1`?', options: ['ASan', 'UBSan', 'TSan', 'LeakSanitizer'], answer: 1, explain: 'Signed overflow is undefined behaviour, not a memory error. UBSan prints "signed integer overflow".' },
      { q: 'A TSan run happened to print the correct total, but TSan still reported a data race. Why?', options: ['TSan is wrong', 'TSan reports accesses that are not ordered by synchronisation, whether or not they overlapped on this run', 'The program was too fast', 'TSan always reports something'], answer: 1, explain: 'TSan reasons about happens-before, not about timing, so it finds races that only rarely cause wrong results.' },
    ],
    practical: { task: 'Which gcc option builds a program with AddressSanitizer?', accept: ['-fsanitize=address', 'fsanitize=address'], hint: '-fsanitize=…', explain: '`-fsanitize=address` (add `-g` for line numbers and `-fno-omit-frame-pointer` for good stacks). The workspace uses `-fsanitize=address,undefined`.' },
  }),

  /* ------------------------------------------------------------------ 7 */
  L({
    id: 'm10-strace', title: 'strace and ltrace: watching system calls and library calls',
    summary: 'strace shows every request a program makes to the kernel. ltrace shows its library calls; when ltrace is missing, other tools fill in.',
    prerequisites: ['m10-gdb', 'm3-strings'],
    intro: [
      'Every request a program makes to the outside world is a **system call**: opening and reading files, writing to the terminal, creating processes, sending packets. **strace** is a wiretap on that line: it prints each system call with its arguments and result while the program runs. It needs no source code and no -g: `strace ./prog`. It works through **ptrace**, the same mechanism gdb uses.',
      'That makes strace the fastest answer to: which config file does this program really open? Why "Permission denied"? Where does it hang? A line reads `openat(AT_FDCWD, "/tmp/st1-demo.txt", O_RDONLY) = 3`: the name, the decoded arguments (**AT_FDCWD** means "relative to the current directory"), and after `=` the result, here **file descriptor** 3. **A failure shows -1 plus the errno name and text**: `= -1 ENOENT (No such file or directory)`. That **errno** is what your C code sees.',
      'Useful options: `-f` follows child processes and threads; `-e trace=openat,read` shows only some calls (`-e trace=%file` and `%network` pick groups); `-T` adds the time spent in each call; `-tt` adds timestamps; `-c` prints a summary table instead; `-o file` writes to a file; `-p PID` attaches to a running process; `-s 200` shows longer strings. The first lines of every trace come from the **dynamic loader (ld.so)**, which maps libc before main runs.',
      '**ltrace** does the same for calls into shared libraries (malloc, strlen, printf…). **ltrace is not installed on this machine or in the sandbox**, so its output is not shown; the internals give real alternatives. Real mode runs every program under `strace -f`, and its **System calls** tab shows the result for this lesson\'s program.',
    ],
    terms: [
      { term: 'System call', meaning: 'A request from a program to the kernel (open, read, write, mmap, clone…), made with the syscall instruction.' },
      { term: 'strace', meaning: 'A tool that prints the system calls of a process, using ptrace.' },
      { term: 'ltrace', meaning: 'A tool that prints calls from a program into shared libraries.' },
      { term: 'errno', meaning: 'The error number of a failed system call (ENOENT, EACCES…). The C library stores it in the variable errno.' },
      { term: 'File descriptor', meaning: 'A small integer that refers to an open file in a process (0 stdin, 1 stdout, 2 stderr, then 3, 4…).' },
      { term: 'ptrace', meaning: 'The system call that lets one process stop, inspect and control another: used by strace and gdb.' },
      { term: 'AT_FDCWD', meaning: 'An openat argument meaning "relative paths start at the current working directory".' },
      { term: 'Dynamic loader (ld.so)', meaning: 'The program that runs first, maps shared libraries such as libc.so.6 and resolves their symbols.' },
    ],
    program: { realOnly: true, note: 'Run it in Real mode and open the System calls tab. Find the two openat calls for /tmp/st1-demo.txt, the write and read of 13 bytes, the failed openat with ENOENT, and the single write(1, …) that prints both lines at the end.', code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    const char *path = "/tmp/st1-demo.txt";
    const char *msg = "hello strace\\n";
    int fd = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (fd < 0) { perror("open"); return 1; }
    write(fd, msg, strlen(msg));
    close(fd);

    char buf[64] = {0};
    fd = open(path, O_RDONLY);
    ssize_t n = read(fd, buf, sizeof buf - 1);
    close(fd);
    unlink(path);

    int missing = open("/tmp/st1-no-such-file", O_RDONLY);
    printf("read %zd bytes: %s", n, buf);
    printf("open of a missing file returned %d\\n", missing);
    return 0;
}
` },
    internals: [
      '**Trace.** The trace of this program (strace 6.1 in the sandbox, `strace -o st1.trace ./st1`), after the start-up part:\n```\nopenat(AT_FDCWD, "/tmp/st1-demo.txt", O_WRONLY|O_CREAT|O_TRUNC, 0644) = 3\nwrite(3, "hello strace\\n", 13)          = 13\nclose(3)                                = 0\nopenat(AT_FDCWD, "/tmp/st1-demo.txt", O_RDONLY) = 3\nread(3, "hello strace\\n", 63)           = 13\nclose(3)                                = 0\nunlink("/tmp/st1-demo.txt")             = 0\nopenat(AT_FDCWD, "/tmp/st1-no-such-file", O_RDONLY) = -1 ENOENT (No such file or directory)\nnewfstatat(1, "", {st_mode=S_IFREG|0644, st_size=0, ...}, AT_EMPTY_PATH) = 0\ngetrandom("\\x30\\x60\\xe9\\xa6\\x4a\\x33\\x60\\xc4", 8, GRND_NONBLOCK) = 8\nbrk(NULL)                               = 0x55e3559ba000\nbrk(0x55e3559db000)                     = 0x55e3559db000\nwrite(1, "read 13 bytes: hello strace\\nopen"..., 63) = 63\nexit_group(0)                           = ?\n+++ exited with 0 +++\n```\nThe C function open() became the system call openat. Both printf calls produced a single write at the end: stdout was a file, so stdio buffered the output. The newfstatat(1, …) is stdio checking what stdout is, and brk grows the heap for stdio\'s buffer.',
      '**Load.** The trace showed about 28 calls made by the **dynamic loader**: `execve("./st1", …)`, a check of `/etc/ld.so.preload`, opening `/etc/ld.so.cache` and `/lib/x86_64-linux-gnu/libc.so.6`, reading its ELF header, several `mmap` calls that map libc\'s segments with PROT_READ, PROT_READ|PROT_EXEC and PROT_READ|PROT_WRITE, `arch_prctl(ARCH_SET_FS, …)` for thread-local storage, and `mprotect` calls that make relocated data read-only (RELRO). Every dynamically linked program starts this way.',
      '**Summarise.** `strace -c` summarised the same run (43 calls in total, 3 errors): execve, openat (5 calls, 1 error), mmap (8), close (4), write (2), read (2) and so on, with the time per call. On a slow program, `strace -c` shows at a glance whether time goes into the kernel and which calls dominate; `-T` shows the time of each call, e.g. `openat(…) = 3 <0.000186>`.',
      '**Cost.** It uses ptrace(PTRACE_SYSCALL), so the kernel stops the traced process at the entry and exit of every system call and wakes strace, which reads the registers and memory to decode the arguments. Two context switches per call make heavily system-calling programs much slower under strace. Attaching with `-p PID` needs permission: on this machine `/proc/sys/kernel/yama/ptrace_scope` is 1, which lets an ordinary user trace only their own child processes, so attaching to an already running process needs root (or CAP_SYS_PTRACE).',
      '**Library calls.** ltrace intercepts calls through the PLT (the stubs that jump into shared libraries) by placing breakpoints on them. It is not installed here. Two real alternatives: `LD_DEBUG=bindings ./prog` makes the dynamic loader print every symbol it binds; for this program on the host it printed one line per library function (open, write, read, close, unlink, strlen, printf and perror), for example:\n```\nbinding file ./st1h [0] to /lib/x86_64-linux-gnu/libc.so.6 [0]: normal symbol `open\' [GLIBC_2.2.5]\n```\n Ubuntu\'s gcc links with BIND_NOW (`readelf -d` shows `FLAGS BIND_NOW` and `FLAGS_1 NOW PIE`), so all of them are bound at start-up, not at first call. For call-by-call tracing, gdb breakpoints on library functions (`break strlen`, with `commands … continue end`) or uprobes with bpftrace (lesson m10-ebpf) do the job.',
    ],
    experiments: [
      'In the System calls tab, count the openat calls made before main runs (by the loader) and after it.',
      'Change the program to print with `fprintf(stderr, …)` instead of printf. Predict the write calls (stderr is unbuffered: one write per call, to fd 2).',
      'Change `sizeof buf - 1` in read() to 5. How many bytes does read return now, and what is printed?',
      'Make the first open use the path "/proc/no-write" with O_WRONLY|O_CREAT. Which errno appears in the trace?',
    ],
    debug: {
      brief: 'A service loads its settings at start-up. On the developer\'s machine it reports 12 settings; on the server it says "loaded 0 settings" and runs with defaults, with no error message. In the workspace it prints "loaded 0 settings" too. Look at the System calls tab before you read the code.',
      realOnly: true,
      code: `#include <stdio.h>

int main(void) {
    int settings = 0;
    FILE *f = fopen("settings.conf", "r");   // relative path: looked up in the current directory
    if (f != NULL) {
        char line[128];
        while (fgets(line, sizeof line, f) != NULL)
            settings++;
        fclose(f);
    }
    printf("loaded %d settings\\n", settings);   // prints 0 when the file is missing: no error at all
    return 0;
}
`,
      hint: 'Find the openat call for settings.conf. What path does it really use, and what did it return?',
      rootCause: 'The trace shows `openat(AT_FDCWD, "settings.conf", O_RDONLY) = -1 ENOENT (No such file or directory)`. The path is relative, so it is looked up in the **current working directory**, which differs between a developer shell and a service manager. The program also treats a failed fopen as "no settings" instead of an error, so nothing was reported.',
      fix: 'Use an absolute path (or one built from a configured directory), and report failures: `if (f == NULL) { perror("settings.conf"); return 1; }`. When a program "silently ignores" a file, `strace -e trace=%file ./prog` shows every path it tried in seconds.',
    },
    quiz: [
      { q: 'A trace line reads `openat(AT_FDCWD, "/etc/app.conf", O_RDONLY) = -1 EACCES (Permission denied)`. What happened?', options: ['The file does not exist', 'The file exists but the process may not read it', 'The disk is full', 'strace blocked the call'], answer: 1, explain: 'EACCES is a permission error. A missing file would be ENOENT.' },
      { q: 'A program calls printf 3 times and its stdout is redirected to a file. How many write system calls do you typically see?', options: ['3', '1 (at exit or when the buffer fills)', '0', '6'], answer: 1, explain: 'When stdout is not a terminal, stdio fully buffers it; the buffer is written in one call. On a terminal it is line-buffered: one write per line.' },
      { q: 'Which strace option also traces child processes created by fork?', options: ['-c', '-f', '-T', '-s'], answer: 1, explain: '-f follows forks and threads. Each line is then prefixed with the PID.' },
      { q: 'Why can strace make a program much slower?', options: ['It recompiles it', 'The kernel stops the program at every system call entry and exit to let strace read it', 'It disables caches', 'It runs it in a VM'], answer: 1, explain: 'ptrace-based tracing costs two stops and context switches per system call.' },
    ],
    practical: { task: 'Which strace option prints a summary table (count, errors and time per system call) instead of every call?', accept: ['-c', 'c', 'strace -c'], hint: 'Think "count".', explain: '`strace -c ./prog`. Combine with -f to include child processes.' },
    revisitedIn: ['m10-ebpf'],
  }),

  /* ------------------------------------------------------------------ 8 */
  L({
    id: 'm10-perf', title: 'perf, ftrace and tracepoints', level: 'advanced',
    summary: 'Sampling profilers find where CPU time goes; hardware counters say why; ftrace and tracepoints show what the kernel does. Plus a real profile, made with gprof because perf is locked down here.',
    prerequisites: ['m10-strace', 'm7-complexity'],
    intro: [
      'When a program is slow, guessing where the time goes is usually wrong. A **profiler** measures it. The common kind uses **sampling**: many times per second it interrupts the program and notes where it is (the program counter, often the whole call stack). **A function in 30% of the samples uses about 30% of the time.** Overhead is small and the program is not modified. The other approach, **instrumentation**, adds code that records every call: exact counts, higher cost.',
      '**perf** is the Linux profiler. `perf stat ./prog` counts events over a whole run with the CPU\'s **hardware performance counter (PMU)** registers: cycles, instructions, cache misses, branch mispredictions. `perf record -g ./prog` samples the program with its call stacks; `perf report` lists the hottest functions by **self time / total time**: samples in the function\'s own code, versus in it plus everything it called. `perf top` does it live for the whole system. A **flame graph** draws the stacks: each box is a function, its width its share of samples, the boxes on top the functions it called.',
      'perf also reads tracepoints. A **tracepoint** is a fixed, named hook compiled into the kernel, such as `sched:sched_switch` (the scheduler switched tasks) or `syscalls:sys_enter_openat`. **ftrace** is the kernel\'s built-in tracer, driven through files in `/sys/kernel/tracing`. It can record every kernel function called (function tracer), the call graph with durations (function_graph), and tracepoint events. `trace-cmd` is its command-line front end.',
      'On this machine **perf cannot profile** as an ordinary user: **perf_event_paranoid** (`/proc/sys/kernel/perf_event_paranoid`) is 4, an Ubuntu setting, and `/sys/kernel/tracing` is readable only by root, so ftrace and tracepoints are out too. The lesson quotes the real error messages, describes the tools, and makes a real profile with **gprof** instead. The lab builds its flame graph from that profile.',
    ],
    terms: [
      { term: 'Profiler', meaning: 'A tool that measures where a program spends time (or memory).' },
      { term: 'Sampling', meaning: 'Interrupting the program periodically and noting where it is. Cheap and statistical.' },
      { term: 'Instrumentation', meaning: 'Added code (by the compiler or at run time) that records every call. Exact counts, higher overhead.' },
      { term: 'Hardware performance counter (PMU)', meaning: 'A CPU register that counts events such as cycles, instructions retired or cache misses.' },
      { term: 'perf', meaning: 'The Linux profiling and tracing tool built on the perf_event_open system call.' },
      { term: 'Flame graph', meaning: 'A visualisation of sampled call stacks: width = time, stacking = calls.' },
      { term: 'Self time / total time', meaning: 'Time in a function\'s own code / time in it plus everything it calls (total is also called inclusive time).' },
      { term: 'Tracepoint', meaning: 'A static, named instrumentation point compiled into the kernel (or a program) that tools can enable.' },
      { term: 'ftrace', meaning: 'The Linux kernel\'s internal tracer, controlled through /sys/kernel/tracing.' },
      { term: 'gprof', meaning: 'The GNU profiler: -pg adds call counting, and the program counter is sampled every 10 ms.' },
      { term: 'perf_event_paranoid', meaning: 'Kernel setting that restricts which perf events unprivileged users may use.' },
    ],
    lab: { id: 'm10-flame', caption: 'A flame graph built from a real gprof profile of the program below (run with a larger workload). Step through the boxes: main at the bottom, report has zero self time, insertion_sort is the widest plateau, load_data spends half its time in next_rand. The real gprof output is under the graph.' },
    program: { realOnly: true, note: 'A small workload with four phases. With the default sizes it finishes instantly; the lab\'s profile used gcc -O0 -g -pg -DN=16000 -DREPS=40 on the host. The step view stops at its step limit long before the end; the output comes from the full run.', code: `#include <stdio.h>

// Workload size. The profile in the lesson used: gcc -O0 -g -pg -DN=16000 -DREPS=40
#ifndef N
#define N 600
#endif
#ifndef REPS
#define REPS 1
#endif

static unsigned data[N];

static unsigned next_rand(unsigned *s) {          // small LCG: deterministic data
    *s = *s * 1103515245u + 12345u;
    return *s >> 8;
}

static void load_data(void) {
    unsigned s = 1;
    for (int r = 0; r < 40 * REPS; r++)            // regenerate several times: some work
        for (int i = 0; i < N; i++)
            data[i] = next_rand(&s) % 100000;
}

static void insertion_sort(unsigned *a, int n) {   // O(n^2)
    for (int i = 1; i < n; i++) {
        unsigned v = a[i];
        int j = i - 1;
        while (j >= 0 && a[j] > v) { a[j + 1] = a[j]; j--; }
        a[j + 1] = v;
    }
}

static unsigned checksum(const unsigned *a, int n) {
    unsigned h = 2166136261u;
    for (int r = 0; r < 60 * REPS; r++)
        for (int i = 0; i < n; i++)
            h = (h ^ a[i]) * 16777619u;            // FNV-1a style mixing
    return h;
}

static int count_distinct(const unsigned *a, int n) {   // a is sorted
    int c = n > 0;
    for (int i = 1; i < n; i++)
        c += a[i] != a[i - 1];
    return c;
}

static void report(void) {
    printf("checksum = %u\\n", checksum(data, N));
    printf("distinct = %d\\n", count_distinct(data, N));
}

int main(void) {
    load_data();
    insertion_sort(data, N);
    report();
    printf("min = %u, max = %u\\n", data[0], data[N - 1]);
    return 0;
}
` },
    internals: [
      '**Refused.** What perf printed here (perf version 7.0.14, kernel 7.0.0-43-generic), for `perf stat -e task-clock true`:\n```\nError:\nNo supported events found.\nAccess to performance monitoring and observability operations is limited.\nConsider adjusting /proc/sys/kernel/perf_event_paranoid setting to open\naccess to performance monitoring and observability operations for processes\nwithout CAP_PERFMON, CAP_SYS_PTRACE or CAP_SYS_ADMIN Linux capability.\n…\nperf_event_paranoid setting is 4:\n  -1: Allow use of (almost) all events by all users\n      Ignore mlock limit after perf_event_mlock_kb without CAP_IPC_LOCK\n>= 0: Disallow raw and ftrace function tracepoint access\n>= 1: Disallow CPU event access\n>= 2: Disallow kernel profiling\n```\nThe upstream kernel documents levels -1 to 2; Ubuntu\'s kernel accepts higher values, and at 4 (as here) perf_event_open is refused for unprivileged users, as the error shows. An administrator can lower it (`sysctl kernel.perf_event_paranoid=1`) or grant CAP_PERFMON. `ls -ld /sys/kernel/tracing` showed `drwx------ root root`, and `trace-cmd list -e` failed with "Permission denied", so ftrace needs root here as well.',
      '**Profile.** The real gprof profile behind the lab (gcc 13.3, `-O0 -g -pg -DN=16000 -DREPS=40`, run took 1.04 s wall time): flat profile `46.34% insertion_sort, 29.27% checksum, 12.20% next_rand (25600000 calls), 12.20% load_data, 0.00% count_distinct, 0.00% report`, from 41 samples of 10 ms that landed in the program\'s own functions. gprof works differently from perf: `-pg` makes the compiler insert a call to `mcount` at the entry of every function, which records **exact call counts** and caller→callee arcs, while a timer samples the program counter. Time is then split among callers in proportion to call counts, which is exact only when each function has one caller (true here). Time spent in libc and in mcount itself is not in these numbers.',
      '**Workflow.** What a perf workflow looks like on a machine where it is allowed (commands only; their output is not shown because it could not be captured here): `perf stat -e cycles,instructions,cache-misses,branch-misses ./prog` prints each counter and derived values such as instructions per cycle (IPC); `perf record -F 999 -g ./prog` samples at about 999 Hz with call stacks into perf.data; `perf report` opens an interactive table sorted by overhead; `perf annotate func` shows the hottest instructions; `perf script | stackcollapse-perf.pl | flamegraph.pl > out.svg` (Brendan Gregg\'s FlameGraph scripts) draws a flame graph. Build with `-g -fno-omit-frame-pointer` (or use `--call-graph dwarf`) for complete stacks.',
      '**Sample.** How sampling works in hardware: perf programs a performance counter (say, cycles) to overflow after N events. The overflow raises an interrupt; the kernel records the instruction pointer, and optionally the stack, into a ring buffer shared with perf, then re-arms the counter. Because samples are taken where the CPU happens to be, a function that runs 30% of the time collects about 30% of the samples, with statistical noise that shrinks as the number of samples grows. With only 41 samples, the lab\'s percentages are rough: a few samples more or less would change them by several points.',
      '**Trace.** ftrace on a machine where you are root, for reference: `echo function_graph > /sys/kernel/tracing/current_tracer`, `echo vfs_read > /sys/kernel/tracing/set_graph_function`, then `cat /sys/kernel/tracing/trace` shows the kernel call tree of vfs_read with durations. Tracepoints are listed under `/sys/kernel/tracing/events/` (for example `events/syscalls/sys_enter_openat/`) and enabled by writing 1 to their `enable` file; `perf list tracepoint` and `trace-cmd record -e sched_switch` use the same points. Tracepoints have a stable format, unlike arbitrary kernel functions, which is why tools prefer them.',
    ],
    experiments: [
      'In the lab, find the box with zero self time. Why is it there at all? (report only calls checksum and count_distinct.)',
      'Predict: if insertion_sort became an O(n log n) sort, which box would be the widest? (checksum.)',
      'In the program, double N to 1200 and run in Real mode. The output changes, but which phase\'s work grows four times and which only twice?',
      'Read the gprof call graph in the lab. Find the line `25600000/25600000 next_rand` and check it: 40 × REPS rounds × N calls = 40 × 40 × 16000.',
    ],
    debug: {
      brief: 'count_spaces is correct but becomes very slow on long strings. On this machine, `time` reported about 0.05 s for 40 000 characters, 0.15–0.17 s for 80 000 and 0.55–0.64 s for 160 000: doubling the input makes it about 3.5× slower. A profile would show nearly all the time in strlen, called from count_spaces.',
      realOnly: true,
      code: `#include <stdio.h>
#include <string.h>

#define LEN 20000

static char text[LEN + 1];

int count_spaces(const char *s) {
    int n = 0;
    for (size_t i = 0; i < strlen(s); i++)   // strlen walks the whole string on EVERY iteration
        if (s[i] == ' ')
            n++;
    return n;
}

int main(void) {
    for (int i = 0; i < LEN; i++)
        text[i] = (i % 8 == 7) ? ' ' : 'x';
    printf("spaces: %d\\n", count_spaces(text));
    return 0;
}
`,
      hint: 'How many times is the loop condition evaluated, and how much work does strlen do each time?',
      rootCause: 'The condition `i < strlen(s)` is evaluated before every iteration, and strlen scans the whole string each time: n iterations × n characters = O(n²). gcc at -O0 does not move the call out of the loop (at -O2 it can, if it can prove the string does not change inside the loop, but you should not rely on that). In gprof the time would be invisible, because gprof only sees the program\'s own functions and strlen is in libc; perf, which samples everything, would show strlen at the top.',
      fix: 'Compute the length once: `size_t len = strlen(s); for (size_t i = 0; i < len; i++)`, or loop until `s[i] != \'\\0\'`. With the length hoisted, the 160 000-character run took 0.00 s (below /usr/bin/time\'s resolution).',
    },
    quiz: [
      { q: 'In a flame graph, what does the width of a box mean?', options: ['How many times the function was called', 'The share of samples in which the function was on the stack', 'The size of the function\'s code', 'The time order of calls'], answer: 1, explain: 'Width is time (samples). Left-to-right order is usually alphabetical, not time order, and call counts are not shown.' },
      { q: 'A function has 40% total time and 0% self time. What does that tell you?', options: ['It is the bottleneck', 'All of its time is in the functions it calls', 'It was never called', 'The profile is broken'], answer: 1, explain: 'Self time is the function\'s own code. Look at the boxes above it to find where the work really happens.' },
      { q: 'perf prints "Access to performance monitoring … is limited" and "perf_event_paranoid setting is 4". What is the cause?', options: ['perf is not installed', 'The kernel setting forbids perf events for unprivileged users', 'The CPU has no counters', 'The program needs -g'], answer: 1, explain: 'Ubuntu\'s level 4 blocks perf_event_open for normal users. An admin can lower it or grant CAP_PERFMON.' },
      { q: 'Why do tools prefer tracepoints over tracing arbitrary kernel functions?', options: ['They are faster to type', 'They are stable, documented event points whose format does not change with every kernel version', 'They work without a kernel', 'They need no permissions'], answer: 1, explain: 'Internal kernel functions are renamed, inlined or removed between versions; tracepoints are maintained interfaces.' },
    ],
    practical: { task: 'Which perf subcommand counts hardware events (cycles, instructions, cache misses) for a whole run of a program? Type just the subcommand.', accept: ['stat', 'perf stat'], hint: 'Short for statistics.', explain: '`perf stat ./prog`. `perf record` + `perf report` are for sampling where the time goes.' },
    revisitedIn: ['m10-ebpf', 'm10-profiling'],
  }),

  /* ------------------------------------------------------------------ 9 */
  L({
    id: 'm10-ebpf', title: 'eBPF and bpftrace', level: 'advanced',
    summary: 'Run small, verified programs inside the kernel at almost any event, count in kernel maps, and read the results with one-line bpftrace scripts.',
    prerequisites: ['m10-perf', 'm10-strace'],
    intro: [
      'strace stops the program at every system call, and ftrace writes every event to a buffer. Both get expensive when events are frequent. **eBPF** turns this around: instead of shipping every event out, you send a **small program into the kernel**. Attach it to an event (a system call, a kernel function, a **tracepoint**, a function in a user program, a network packet) and it runs **inside the kernel** each time. It counts, measures and filters on the spot, keeping results in kernel structures called **maps**. **User space reads only the summary.**',
      'Code running in the kernel must be safe. Before loading, the **verifier** checks every possible path: every memory access provably in bounds, every loop bounded, every pointer checked for NULL, and only approved **helper functions** called. **A program that cannot be proved safe is rejected.** Accepted programs are compiled by a **JIT** into native machine code. **BTF** type information lets one compiled program run on many kernel versions.',
      '**bpftrace** is a high-level language for eBPF tracing, in the spirit of awk. `bpftrace -e \'tracepoint:syscalls:sys_enter_openat { printf("%s %s\\n", comm, str(args.filename)); }\'` prints every file opened on the system. `bpftrace -e \'tracepoint:syscalls:sys_exit_read /args.ret > 0/ { @bytes = hist(args.ret); }\'` builds a power-of-two histogram of read sizes in a kernel map and prints it at Ctrl-C. Besides tracepoints, a **kprobe** attaches to almost any kernel function and a **uprobe** to a function in a user program. The **BCC** tools (opensnoop, execsnoop, biolatency…) are ready-made programs built the same way.',
      'On this machine **bpftrace v0.20.2 is installed but refuses to run** without root. It printed `ERROR: bpftrace currently only supports running as the root user.`, so no eBPF output is quoted here. The kernel does support it (CONFIG_BPF_SYSCALL=y, CONFIG_BPF_JIT=y, CONFIG_KPROBES=y, CONFIG_UPROBES=y, CONFIG_DEBUG_INFO_BTF=y). The program below is a **user-space model** of the histogram one-liner, so you can step through what the in-kernel program and the map do.',
    ],
    terms: [
      { term: 'eBPF', meaning: 'A virtual instruction set and runtime in the Linux kernel for small, verified programs attached to events.' },
      { term: 'Verifier', meaning: 'The kernel part that proves an eBPF program safe (bounded loops, checked memory accesses) before loading it.' },
      { term: 'JIT', meaning: 'Just-in-time compiler that turns verified eBPF bytecode into native machine code.' },
      { term: 'Map', meaning: 'A kernel data structure (hash, array, histogram, ring buffer…) shared between eBPF programs and user space.' },
      { term: 'kprobe / kretprobe', meaning: 'Dynamic attach points at the entry / return of almost any kernel function.' },
      { term: 'uprobe', meaning: 'A dynamic attach point in a user-space program or library function.' },
      { term: 'Tracepoint', meaning: 'A stable, static attach point in the kernel (see m10-perf).' },
      { term: 'bpftrace', meaning: 'A high-level tracing language and tool that compiles one-liners to eBPF.' },
      { term: 'BTF / CO-RE', meaning: 'BPF Type Format: compact kernel type information that lets one compiled eBPF program run on many kernel versions (Compile Once, Run Everywhere).' },
      { term: 'Helper function', meaning: 'A kernel function an eBPF program may call, e.g. to read memory safely or get the current time.' },
    ],
    program: { note: 'A model, not eBPF: on_read_return plays the in-kernel program, hist[] plays the map, and the printing loop plays bpftrace at Ctrl-C. Step through it and watch hist change; the bars use bpftrace\'s idea (one @ per event) but not its exact layout.', code: `#include <stdio.h>

// A user-space MODEL of what this bpftrace one-liner does inside the kernel:
//   bpftrace -e 'tracepoint:syscalls:sys_exit_read /args.ret > 0/ { @bytes = hist(args.ret); }'
// In the kernel, a small BPF program runs every time read() returns and updates a map.
// bpftrace reads the map when you press Ctrl-C and prints it as a histogram.

#define BUCKETS 20

int hist[BUCKETS];                 // the "map": one counter per power-of-two bucket

// bucket k counts values in [2^k, 2^(k+1)), like bpftrace's hist()
int log2_bucket(long v) {
    int k = 0;
    while (v > 1 && k < BUCKETS - 1) {   // bounded loop: the verifier insists on it
        v = v >> 1;
        k++;
    }
    return k;
}

// the "BPF program": runs once per event, short and bounded
void on_read_return(long ret) {
    if (ret <= 0)                  // the filter /args.ret > 0/ (0 = end of file, negative = error)
        return;
    hist[log2_bucket(ret)]++;
}

int main(void) {
    // example events: return values of read() calls (made up for the model)
    long events[15] = {1, 3, 4, 7, 64, 100, 128, 512, 832, 4096, 4096, 4096, 65536, 0, -11};
    for (int i = 0; i < 15; i++)
        on_read_return(events[i]);

    printf("@bytes:\\n");
    for (int k = 0; k < BUCKETS; k++) {
        if (hist[k] == 0)
            continue;
        printf("[%ld, %ld) %d |", 1L << k, 1L << (k + 1), hist[k]);
        for (int j = 0; j < hist[k]; j++)
            printf("@");
        printf("|\\n");
    }
    return 0;
}
` },
    internals: [
      '**Load.** What happens when you run that histogram one-liner as root (described, not captured): bpftrace parses the script, generates eBPF bytecode through LLVM, creates a map for @bytes, and calls the bpf() system call to load the program. The verifier walks every path; the JIT compiles it; then bpftrace attaches it to the `syscalls:sys_exit_read` tracepoint. Each time any process returns from read(), the program runs in that process\'s context, applies the filter `/args.ret > 0/`, computes the log2 bucket and increments the counter in the map, typically in well under a microsecond. Nothing is copied to user space until bpftrace reads the map at the end.',
      '**Verify.** The verifier\'s rules explain how eBPF programs are written. The program has a limited stack (512 bytes), cannot call arbitrary kernel functions, and every pointer it gets from a map lookup may be NULL and must be checked before use. Every array index must be provably in range: `hist[k]` is only accepted if the verifier can see that k < BUCKETS on every path, which is why the model\'s loop has the explicit bound `k < BUCKETS - 1`. Loops must have a bound the verifier can prove (since Linux 5.3 bounded loops are allowed; before that they had to be unrolled).',
      '**Attach.** **kprobes** can be placed on almost any kernel function, but those functions change between versions; **tracepoints** are stable; **uprobes** attach to functions in user programs and libraries (`bpftrace -e \'uprobe:/lib/x86_64-linux-gnu/libc.so.6:malloc { @[comm] = count(); }\'` counts malloc calls per program, which is ltrace\'s job done in the kernel); **USDT** probes are static tracepoints inside applications; **perf events** let eBPF run on timer samples, which is how eBPF-based profilers build flame graphs with in-kernel stack aggregation.',
      '**Privilege.** An eBPF tracing program can read kernel memory and the memory of every process, so loading one requires CAP_BPF plus CAP_PERFMON (or root). On this machine `/proc/sys/kernel/unprivileged_bpf_disabled` is 2, meaning unprivileged users cannot use the bpf() system call at all (an administrator could change it, but 1 and 2 are the safe settings). `/sys/kernel/debug` and `/sys/kernel/tracing` are owned by root with mode 700.',
      '**Beyond tracing.** eBPF is not only for tracing. The same machinery runs **XDP** programs that process network packets in the driver before the kernel networking stack (used for DDoS filtering and load balancers), **tc** programs for traffic control, socket filters (the original BPF, used by tcpdump), and security policies (seccomp filters, LSM hooks). On switches running SONiC, eBPF and XDP appear in packet sampling and telemetry tools.',
    ],
    experiments: [
      'Step the model program and stop after the 0 and -11 events. Why does hist not change? (The filter, like /args.ret > 0/.)',
      'Add the event 1000000 to the events array (and raise the 15 to 16). Which bucket does it land in?',
      'Change BUCKETS to 8 and run. What happens to the 65536 event? Why does the bound in log2_bucket matter?',
      'On paper, write the bpftrace one-liner that counts openat calls per program name: `tracepoint:syscalls:sys_enter_openat { @[comm] = count(); }`. What are the map\'s keys?',
    ],
    debug: {
      brief: 'A model of an eBPF histogram with only 8 buckets. The bucket function has no upper bound, so 4096 gives bucket 12 and the program writes hist[12] in an array of 8. The BPF verifier would refuse to load a program like this; in user-space C nothing stops it. Try it in the simulator.',
      code: `#include <stdio.h>

#define BUCKETS 8

int hist[BUCKETS];

int log2_bucket(long v) {
    int k = 0;
    while (v > 1) {                // no upper bound on k
        v = v >> 1;
        k++;
    }
    return k;
}

int main(void) {
    long events[4] = {2, 40, 200, 4096};
    for (int i = 0; i < 4; i++) {
        int k = log2_bucket(events[i]);
        printf("value %ld -> bucket %d\\n", events[i], k);
        hist[k]++;                 // no check: k can be 8 or more
    }
    return 0;
}
`,
      hint: 'Which values of k can log2_bucket return? Which indexes does hist have?',
      rootCause: 'log2_bucket returns any k up to 63 for large values, and `hist[k]++` is written without a check, so 4096 writes hist[12]: outside the array, undefined behaviour in C (it may corrupt whatever is stored after hist). The kernel\'s verifier tracks the possible range of k and rejects the program because it cannot prove 0 <= k < 8. That is the main reason eBPF programs cannot crash or corrupt the kernel.',
      fix: 'Bound the result where it is computed (`while (v > 1 && k < BUCKETS - 1)`) or check before the access (`if (k < BUCKETS) hist[k]++;`). Both are what the verifier wants to see: an explicit bound on every path.',
    },
    quiz: [
      { q: 'Why is an eBPF histogram cheaper than strace for counting read() sizes across the whole system?', options: ['eBPF uses a faster CPU', 'The counting happens in the kernel at each event; only the final map is copied to user space', 'eBPF samples only 1% of events', 'strace is single-threaded'], answer: 1, explain: 'strace stops the traced process and context-switches twice per call. eBPF runs a few instructions in place and aggregates in a map.' },
      { q: 'What does the eBPF verifier do?', options: ['Checks the user\'s password', 'Proves, before loading, that the program cannot loop forever or access memory out of bounds', 'Compiles C to eBPF', 'Encrypts the program'], answer: 1, explain: 'Unsafe or unprovable programs are rejected at load time, so they never run in the kernel.' },
      { q: 'You want to trace calls to malloc in one application without restarting it. Which attach point?', options: ['tracepoint', 'kprobe', 'uprobe on libc\'s malloc', 'XDP'], answer: 2, explain: 'uprobes attach to user-space functions; malloc lives in libc.' },
      { q: 'bpftrace prints "ERROR: bpftrace currently only supports running as the root user." What is the fix?', options: ['Install it again', 'Run it with root privileges (e.g. sudo), on a kernel with BPF support', 'Add -g', 'Use a newer CPU'], answer: 1, explain: 'Loading tracing BPF programs needs privileges (root, or CAP_BPF + CAP_PERFMON).' },
    ],
    practical: { task: 'What is the name of the kernel component that checks an eBPF program and refuses to load it if it might access memory out of bounds?', accept: ['verifier', 'the verifier', 'bpf verifier', 'ebpf verifier'], hint: 'It verifies.', explain: 'The verifier. It simulates every path, tracking the possible ranges of registers, before the program may run.' },
  }),

  /* ------------------------------------------------------------------ 10 */
  L({
    id: 'm10-profiling', title: 'CPU, memory and cache profiling',
    summary: 'Measure the right thing: CPU time vs wall time, memory footprint, and how the order in which you touch memory decides how often the cache helps.',
    prerequisites: ['m10-perf', 'm7-complexity', 'm3-arrays'],
    intro: [
      'Performance work starts with **measurement**, and with knowing what you measure. **Wall-clock time** is what a stopwatch shows. **CPU time** is what a CPU actually spent on your code: **user** time (your code and libraries) plus **system** time (the kernel working for you). A program waiting on disk or network has far more wall time than CPU time. `/usr/bin/time -v ./prog` prints all of them, plus peak memory.',
      '**Memory profiling** asks how much memory a program uses and who allocates it. The key number from the operating system is the **resident set size (RSS)**: the physical memory the process occupies. The first write to each page of fresh memory is a minor **page fault**: the kernel must supply a zeroed page. Heap profilers (Valgrind\'s Massif, heaptrack) record every allocation with its call stack, so you see which code holds the memory.',
      '**Cache profiling** asks how well the program uses the CPU caches. Main memory is slow next to the CPU: a load that misses every cache can cost a hundred cycles or more, an L1 hit a few. **The CPU never fetches one byte; it fetches a whole cache line**, 64 bytes on x86-64 (this machine reports a 32 KiB, 8-way L1 data cache with 64-byte lines). A **cache hit** on a line already loaded is almost free. Using the rest of a line is **spatial locality**; reusing the same data soon is **temporal locality**. A **hardware prefetcher** spots regular patterns and loads lines early.',
      'C stores a 2-D array **row by row**: this is **row-major order**. `grid[r][c]` and `grid[r][c+1]` are neighbours; `grid[r+1][c]` is a whole row away. Summing row by row uses every byte of each line loaded. Summing column by column jumps a full row each step, a large **stride**, and touches a new line every time. Both loops do the same additions and get the same sum; only the access order differs. The program and the lab show the effect.',
    ],
    terms: [
      { term: 'Wall-clock time', meaning: 'Real elapsed time, including waiting.' },
      { term: 'CPU time (user / system)', meaning: 'Time the CPU spent running the program\'s own code / kernel code on its behalf.' },
      { term: 'RSS (resident set size)', meaning: 'The physical memory a process is using right now.' },
      { term: 'Cache line', meaning: 'The unit of transfer between memory and caches: 64 bytes on x86-64.' },
      { term: 'Cache hit / miss', meaning: 'The data is / is not already in the cache.' },
      { term: 'Spatial locality', meaning: 'Accessing addresses close to recent ones (the rest of the same line).' },
      { term: 'Temporal locality', meaning: 'Accessing the same data again soon, while it is still cached.' },
      { term: 'Row-major order', meaning: 'C\'s layout for multi-dimensional arrays: the last index changes fastest in memory.' },
      { term: 'Stride', meaning: 'The distance in bytes between consecutive accesses.' },
      { term: 'Hardware prefetcher', meaning: 'CPU logic that detects regular access patterns and loads lines before they are requested.' },
      { term: 'Page fault (minor)', meaning: 'The first touch of a page of fresh memory: the kernel must supply a zeroed physical page.' },
    ],
    lab: { id: 'm10-cache', caption: 'A model cache in front of a small int grid. Start with "column by column", 8×8 ints, 16-byte lines and 4 cache lines: every access misses. Switch to "row by row" and compare, then give the cache 8 lines and watch column order recover.' },
    program: { realOnly: true, note: 'Both loops print the same sum. The times are real measurements and change from run to run: compare the two lines. On this machine (5 runs) row-major took 15–19 ms and column-major 30–52 ms for a 16 MiB array. The step view stops at its step limit; the output comes from the full run.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <time.h>

#define ROWS 2048
#define COLS 2048

static int grid[ROWS][COLS];               // 2048 * 2048 * 4 bytes = 16 MiB

static double now_ms(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec * 1e3 + t.tv_nsec / 1e6;
}

static long sum_rows(void) {               // row-major: walks memory in order
    long s = 0;
    for (int r = 0; r < ROWS; r++)
        for (int c = 0; c < COLS; c++)
            s += grid[r][c];
    return s;
}

static long sum_cols(void) {               // column-major: jumps COLS * 4 bytes each step
    long s = 0;
    for (int c = 0; c < COLS; c++)
        for (int r = 0; r < ROWS; r++)
            s += grid[r][c];
    return s;
}

int main(void) {
    for (int r = 0; r < ROWS; r++)
        for (int c = 0; c < COLS; c++)
            grid[r][c] = (r + c) % 7;

    double t0 = now_ms();
    long a = sum_rows();
    double t1 = now_ms();
    long b = sum_cols();
    double t2 = now_ms();

    printf("row-major sum    = %ld\\n", a);
    printf("column-major sum = %ld\\n", b);
    printf("same result: %s\\n", a == b ? "yes" : "no");
    printf("time (varies from run to run):\\n");
    printf("  row-major    %.1f ms\\n", t1 - t0);
    printf("  column-major %.1f ms\\n", t2 - t1);
    return 0;
}
` },
    internals: [
      '**Stride.** Why column order costs about 2× here and not 16×: the grid is 2048 × 2048 ints, so one column step jumps 8 KiB. Each line loaded brings 16 ints but column order uses only 1 of them before moving on; the line is reused only 2048 accesses later, in the next column. In theory that is up to 16× more memory traffic. In practice, modern CPUs hide part of it: hardware prefetchers recognise the constant 8 KiB stride, several misses are handled in parallel, and the lower cache levels keep some lines. The measured difference (15–19 ms vs 30–52 ms, gcc 13.3 -O0 on this Xeon E5-2696 v4) depends on the CPU, and would be larger with -O2, where the row loop is vectorised.',
      '**Measure.** What /usr/bin/time -v reported for that program (host, one run): `User time (seconds): 0.09`, `System time (seconds): 0.01`, `Elapsed (wall clock) time: 0:00.10`, `Maximum resident set size (kbytes): 17964`, `Minor (reclaiming a frame) page faults: 4174`. The RSS matches the 16 MiB array plus the program and libc; the 4174 minor faults are mostly the 4096 pages of the array (16 MiB / 4 KiB), each faulted in when first written.',
      '**Model.** The cache model in the lab is deliberately small (an 8×8 grid, 16-byte lines, a few lines of cache, true LRU) so that every access can be shown. With 4 lines, column order misses all 64 times: by the time it returns to a line in the next column, 7 other rows have pushed it out. With at least 8 lines, column order also misses only on the 16 first touches. Real caches are bigger but so are real arrays; the rule is the same: an access pattern is cache-friendly if it reuses each line while the line is still cached.',
      '**Count.** `perf stat -e cache-references,cache-misses,L1-dcache-load-misses ./prog` reads the hardware counters (not possible on this machine, see m10-perf); `valgrind --tool=cachegrind ./prog` simulates the caches and reports misses per source line (works without privileges, but Valgrind is not installed here). Both point at the same fix: change the loop order, the data layout (structure of arrays instead of array of structures), or process data in blocks (tiling) that fit in the cache.',
      '**Benchmark.** Run several times and look at the spread, not one number. Warm up first: the first pass over fresh memory pays for page faults (see the Debug section). Make sure the compiler cannot delete the work (use the result, e.g. print the sum, as this program does). Compare at the optimisation level you ship. Keep the machine otherwise idle. Report the median and the range, as this lesson does.',
    ],
    experiments: [
      'In the lab, keep "column by column" and raise the cache from 4 to 8 lines. Why does the miss count drop from 64 to 16 at exactly 8?',
      'In the lab, set the line size to 64 bytes (16 ints). How many misses does row order have now for 8×8 ints?',
      'Run the program in Real mode three times and note both times each run. How big is the run-to-run spread compared with the gap between the loops?',
      'Swap the inner and outer loops in sum_cols so it becomes row-major. Predict the new times.',
    ],
    debug: {
      brief: 'A benchmark compares a plain loop with memset for filling 16 MiB. It reports the loop as roughly 15–40× slower (on this machine: loop 25.6–55.5 ms, memset 1.2–1.7 ms). Someone concludes that loops are terrible. When the order of the two calls was swapped, memset took 23.6–43.1 ms. Run it in Real mode and look at the code.',
      realOnly: true,
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <time.h>

#define N (4 * 1024 * 1024)
static int a[N];                       // 16 MiB of zero-initialised static storage

static double now_ms(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec * 1e3 + t.tv_nsec / 1e6;
}

static void fill_loop(void) {
    for (int i = 0; i < N; i++)
        a[i] = 7;
}

static void fill_memset(void) {
    memset(a, 7, sizeof a);
}

int main(void) {
    double t0 = now_ms();
    fill_loop();                       // measured first
    double t1 = now_ms();
    fill_memset();                     // measured second
    double t2 = now_ms();
    printf("benchmark: fill 16 MiB two ways (times vary from run to run)\\n");
    printf("  loop   %.1f ms\\n", t1 - t0);
    printf("  memset %.1f ms\\n", t2 - t1);
    return 0;
}
`,
      hint: 'The array is static and zero-initialised. When does the kernel give it physical memory?',
      rootCause: 'Zero-initialised static storage (.bss) is not given physical pages when the program starts. The first write to each 4 KiB page causes a page fault, and the kernel supplies a zeroed page: about 4096 faults for 16 MiB. Whichever function runs first pays for all of them, so the benchmark mostly measured "first touch", not the loop. (A plain loop at -O0 is still slower than memset, but by much less than the first result suggested.)',
      fix: 'Warm up before timing: touch the memory once (or run each variant once untimed), then measure each variant several times, alternating the order, and compare medians. In general: never measure something the first time it runs unless the first time is what you care about.',
    },
    quiz: [
      { q: 'int g[1000][1000]. Which loop is faster, usually?', code: `/* A */ for (r...) for (c...) s += g[r][c];
/* B */ for (c...) for (r...) s += g[r][c];`, options: ['A: it walks memory in order', 'B: it walks memory in order', 'They are the same: same number of additions', 'It depends only on the compiler flags'], answer: 0, explain: 'C arrays are row-major, so A uses consecutive addresses and every byte of each cache line. B jumps 4000 bytes per step.' },
      { q: 'A program reports user 0.1 s, system 0.0 s, wall 5.0 s. What is it mostly doing?', options: ['Computing', 'Waiting (I/O, sleep, locks)', 'Running kernel code', 'Swapping'], answer: 1, explain: 'Only 0.1 s of CPU time in 5 s of wall time: the rest is time not running on any CPU.' },
      { q: 'How many ints fit in one 64-byte cache line?', options: ['4', '8', '16', '64'], answer: 2, explain: '64 / 4 = 16. A row-major loop gets 15 of every 16 accesses from a line that is already loaded.' },
      { q: 'Why did the first function in the Debug benchmark look slow?', options: ['It was compiled differently', 'It paid for the page faults of the first touch of the 16 MiB array', 'memset uses the GPU', 'The timer was wrong'], answer: 1, explain: 'Fresh zero pages are mapped on first write. Whatever runs first pays for about 4096 page faults.' },
    ],
    practical: { task: 'How many bytes is a cache line on x86-64? Type the number.', accept: ['64', '64 bytes'], hint: 'getconf LEVEL1_DCACHE_LINESIZE printed it on this machine.', explain: '64 bytes, i.e. 16 ints. getconf LEVEL1_DCACHE_LINESIZE printed 64 on the course machine.' },
  }),

  /* ------------------------------------------------------------------ 11 */
  L({
    id: 'm10-multifile', title: 'Lab: debugging multi-file programs',
    summary: 'Build a program from several .c files with debug info, break by file and line, follow calls across files, and catch the bug no single file shows: a header that does not match the definition.',
    prerequisites: ['m10-gdb', 'm10-gdb-regs', 'm3-linkage'],
    intro: [
      'Real programs are split into many files. Each .c file, with its #includes pasted in, is a **translation unit**, compiled on its own into an **object file (.o)**. The **linker** joins the object files into one executable. Declarations several files share (prototypes, struct definitions) go in a **header file (.h)** that each file includes. A **Makefile** records the commands so only changed files are rebuilt.',
      'gdb handles this well as long as **every file is compiled with -g**. Each object file carries its own debug information, naming its source file and build directory, so gdb knows max_of is in stats.c and main in main.c. Use **break file:line** (`break stats.c:12`), `list stats.c:1`, and read a backtrace in which each frame shows its own file and line.',
      'Multi-file programs have their own class of bug: each file is correct alone, but **the files disagree with each other**. The compiler sees one file at a time, and **the linker matches names, not types**. Say stats.h tells main.c that mean returns a double, but stats.c defines mean as returning int and does not include stats.h. Each file compiles without a warning, the linker joins "mean" to "mean", and the program silently computes garbage. That is an **ABI mismatch**: caller and callee look for the result in different registers. **LTO** (`-flto`) can catch it.',
      'The lab replays a real gdb session on exactly that bug, built from three real files. The program below shows the corrected layout in one file (the workspace compiles a single prog.c), with comments marking where each file begins.',
    ],
    terms: [
      { term: 'Translation unit', meaning: 'One .c file after preprocessing (all #includes pasted in): what the compiler sees in one run.' },
      { term: 'Object file (.o)', meaning: 'The compiled code of one translation unit, with unresolved references to other files.' },
      { term: 'Header file (.h)', meaning: 'Declarations shared between files, included with #include.' },
      { term: 'Linker', meaning: 'Combines object files, resolving each referenced name to its definition. It matches names, not types.' },
      { term: 'Makefile', meaning: 'Rules for building targets from their dependencies; make rebuilds only what changed.' },
      { term: 'break file:line', meaning: 'gdb breakpoint on a line of a specific source file.' },
      { term: 'LTO (-flto)', meaning: 'Link-time optimisation: the compiler sees all files together at link time and can check them against each other.' },
      { term: 'ABI mismatch', meaning: 'Caller and callee disagree about types or calling convention, e.g. which register holds the return value.' },
    ],
    lab: { id: 'm10-gdb', props: { session: 'multifile' }, caption: 'A real session on a program built from main.c, stats.c and stats.h. Breakpoints by function and by file:line, a backtrace that crosses files, info source, then finish from mean: gdb says it returned 23, while main reads 0 from xmm0. The source pane switches files as the program moves.' },
    program: { realOnly: true, note: 'The corrected program: stats.h and the definitions agree, so the mean is 23.00. Set a breakpoint on mean in Real mode (step into it) and compare the return value with the lab, where the mismatched build printed 0.00.', code: `#include <stdio.h>

/* One file standing in for three, because the workspace compiles a single prog.c.
   In a real project each part below is its own file, built with
   gcc -std=c17 -g -O0 -Wall -Wextra -c main.c ; gcc ... -c stats.c ; gcc -o prog main.o stats.o */

/* ===== stats.h: the shared declarations ===== */
double mean(const int *a, int n);
int max_of(const int *a, int n);

/* ===== stats.c: #include "stats.h" lets the compiler check these definitions ===== */
double mean(const int *a, int n) {
    int sum = 0;
    for (int i = 0; i < n; i++)
        sum += a[i];
    return (double)sum / n;
}

int max_of(const int *a, int n) {
    int m = a[0];
    for (int i = 1; i < n; i++)
        if (a[i] > m)
            m = a[i];
    return m;
}

/* ===== main.c: #include "stats.h" ===== */
int main(void) {
    int t[5] = {21, 23, 22, 25, 24};
    printf("max  = %d\\n", max_of(t, 5));
    printf("mean = %.2f\\n", mean(t, 5));
    return 0;
}
` },
    internals: [
      '**Build.** The broken project, built with the Makefile on the host (gcc 13.3): `cc -std=c17 -g -O0 -Wall -Wextra -c -o main.o main.c`, then the same for stats.c, then `cc … -o prog main.o stats.o`. Not a single warning. The program printed `max  = 25` and `mean = 0.00`. stats.c defines `int mean(const int *a, int n)`; stats.h, included only by main.c, says `double mean(const int *a, int n);`. When the same header was included in stats.c, gcc stopped at once:\n```\nstats_fixed.c:3:5: error: conflicting types for ‘mean’; have ‘int(const int *, int)’\nstats.h:3:8: note: previous declaration of ‘mean’ with type ‘double(const int *, int)’\n```\nRule: every .c file includes its own header, so the compiler checks the definitions against the declarations everyone else uses.',
      '**Return.** Why the value is garbage, at the machine level (objdump of main.o, Intel syntax): main does `call mean` and then `movq rax,xmm0`: it takes the result from **xmm0**, where the System V ABI returns a double. mean, compiled as returning int, ends with `mov eax,DWORD PTR [rbp-0x4]; cdq; idiv …; ret`: it leaves 23 in **eax**. In the lab, after `finish`, `print $rax` gave 23 and `print $xmm0.v2_double[0]` gave 4.6548139143075955e-310, an unrelated leftover that printf formats as 0.00. In C terms, calling a function through a declaration with an incompatible type is undefined behaviour (C17 6.5.2.2p9).',
      '**Link.** Link-time optimisation can catch it: `gcc -std=c17 -g -O2 -Wall -Wextra -flto main.c stats.c -o prog_lto` printed `stats.h:3:8: warning: type of ‘mean’ does not match original declaration [-Wlto-type-mismatch]` with notes `return value type mismatch` and `type ‘int’ should match type ‘double’`. With -flto the compiler sees every file at once during linking.',
      '**Navigate.** gdb commands for multi-file work, all from the captured session: `info line mean` (Line 2 of "stats.c" starts at address 0x11c1 <mean>), `break stats.c:12`, `break mean`, `info source` (Current source file is stats.c, Compilation directory is /work/mf, Producer is GNU C17 12.2.0 … -g -O0 -std=c17, Compiled with DWARF 5), `ptype mean` (type = int (const int *, int), taken from stats.c\'s debug info). Also useful: `info functions regex`, `info sources`, `list file.c:func`, and `directory path` when sources have moved since the build.',
      '**Prevent.** Build hygiene that prevents these bugs: one header per module, included first by its own .c file; `static` for every function and global that is not used by other files (so names cannot collide between files); compile everything with the same flags and `-g`; let the Makefile list headers as dependencies (`main.o: main.c stats.h`) so a changed header rebuilds every file that uses it; and build once with `-flto` or a static analyser in CI. In this broken project the Makefile even listed `stats.o: stats.c` without stats.h, which was a hint that stats.c did not include it.',
    ],
    experiments: [
      'In the lab at step 13 (finish), compare "Value returned is $4 = 23" with what main printed. Why does gdb print 23? (It uses stats.c\'s debug info, which says int.)',
      'In the program, change `return (double)sum / n;` to `return sum / n;`. Predict the output (23.00: the integer division happens first, then the conversion to double).',
      'Add a third "file" section with a function `int min_of(const int *a, int n)`. Declare it in the "stats.h" section and call it from main.',
      'Make max_of `static`. What would happen in a real multi-file project if main.c still called it? (A link error: undefined reference to max_of.)',
    ],
    debug: {
      brief: 'In this one-file version the declaration from "stats.h" and the definition from "stats.c" are in the same translation unit. Compile it in Real mode: unlike the three-file build, gcc refuses.',
      realOnly: true,
      code: `#include <stdio.h>

/* ---- what main.c sees, from stats.h ---- */
double mean(const int *a, int n);

/* ---- stats.c ---- */
int mean(const int *a, int n) {
    int sum = 0;
    for (int i = 0; i < n; i++)
        sum += a[i];
    return sum / n;
}

/* ---- main.c ---- */
int main(void) {
    int t[5] = {21, 23, 22, 25, 24};
    printf("mean = %.2f\\n", mean(t, 5));
    return 0;
}
`,
      hint: 'Read the error: which two lines does gcc compare?',
      rootCause: 'The declaration says mean returns double; the definition says int. In one translation unit gcc sees both and reports "conflicting types for ‘mean’" (an error, not a warning). Split across files, with stats.c not including stats.h, the compiler never sees both at once and the linker does not compare types, so the mismatch becomes silent undefined behaviour.',
      fix: 'Make the definition match the header (`double mean(…) { … return (double)sum / n; }`) and include stats.h in stats.c so the compiler checks it from now on.',
    },
    quiz: [
      { q: 'main.c and stats.c are compiled separately; their declarations of mean disagree. Who reports it by default?', options: ['The compiler, for main.c', 'The compiler, for stats.c', 'The linker', 'Nobody: it builds and misbehaves'], answer: 3, explain: 'Each compilation sees only one file and the linker matches names, not types. Including the header in stats.c, or -flto, turns it into a diagnostic.' },
      { q: 'Which gdb command sets a breakpoint at line 12 of stats.c?', options: ['break 12', 'break stats.c:12', 'break stats:12', 'watch stats.c:12'], answer: 1, explain: 'file:line picks the file explicitly; plain `break 12` uses the current default file.' },
      { q: 'One file of a project was compiled without -g. What happens in gdb when the program stops in a function from that file?', options: ['gdb refuses to start', 'gdb shows the function name (from the symbol table) but no source lines or local variables for it', 'Nothing changes', 'The program crashes'], answer: 1, explain: 'Debug info is per object file. The other files still have full source-level debugging.' },
      { q: 'A function returning int is called through a prototype that says double. On x86-64, where does the caller look for the result?', options: ['eax', 'xmm0', 'the stack', 'rdi'], answer: 1, explain: 'A double is returned in xmm0. The callee put its int in eax, so the caller reads an unrelated value.' },
    ],
    practical: { task: 'Which gcc option makes the compiler see all files together at link time, so it could warn that mean\'s type did not match its declaration?', accept: ['-flto', 'flto'], hint: 'Link-time optimisation.', explain: '-flto. gcc 13.3 printed -Wlto-type-mismatch for this project. Including stats.h in stats.c catches it even earlier, as a compile error.' },
  }),
];
