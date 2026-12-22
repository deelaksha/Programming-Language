import { Lesson } from '../../lib/lesson-types';

const C = String.raw;
const T = (s: string) => '```\n' + s + '\n```';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 10, status: 'ready' });

// m10-gdb split into four parts: breakpoints, stepping, watchpoints, backtraces. Every program runs in the
// simulator (the course's stepper is itself a debugger). Every gdb transcript was captured on x86-64 Ubuntu 24.04
// with gcc 13.3 (`gcc -std=c17 -g -O0`) and GNU gdb 15.1 on exactly the program shown, with commands given as
// `gdb -q -ex '<cmd>' … ./prog` in a terminal (gdb -batch hides lines such as "Run till exit" and "Continuing.").
// gdb turns ASLR off, so addresses such as 0x555555555177 repeat on every run here but differ on other machines.
export const parts: Lesson[] = [
  L({
    id: 'm10-gdb.1', title: 'Breakpoint',
    summary: 'A breakpoint freezes the program when execution reaches a chosen function or line, just before that line runs.',
    prerequisites: ['m10-warnings', 'm3-callstack', 'm3-arrays'],
    intro: [
      'printf debugging (add prints, rebuild, rerun) works, but you must guess in advance what to print. A **debugger** is a pause button with a microscope: it freezes a running program so you can look at variables, memory and the call stack. **gdb**, the GNU debugger, is the standard one on Linux. Build with `-g -O0` and start it with `gdb ./g1`. Nothing runs until you type **run**.',
      'Before `run`, set a **breakpoint**: `break scale` (a function), `break g1.c:14` (file and line) or `break 14` (a line in the current file). When execution reaches it, the program freezes and gdb shows **the next line to run: it has not executed yet**. **continue** lets the program run on to the next stop.',
      '`info breakpoints` lists them with their numbers; `delete 1` removes number 1, and `delete` alone removes all. Two variants save time. `break scale if x == 4` is a **conditional breakpoint**: it stops only when the condition is true. **tbreak** sets a temporary breakpoint that deletes itself after the first stop.',
    ],
    terms: [
      { term: 'Debugger', meaning: 'A program that controls another one: stops it, runs it step by step, and reads its memory.' },
      { term: 'Breakpoint', meaning: 'A location where the program stops when execution reaches it.' },
      { term: 'run / continue', meaning: 'run starts the program; continue resumes it until the next stop or the end.' },
      { term: 'Conditional breakpoint', meaning: 'A breakpoint with a condition, e.g. break scale if x == 4. It stops only when the condition is true.' },
      { term: 'tbreak', meaning: 'A temporary breakpoint: deleted after it stops the program once.' },
    ],
    program: {
      note: 'This is g1.c, the program in every transcript below. It prints total = 140 (3+1+4+1+5 = 14, times 10). Set a breakpoint on line 4 in the stepper and run: it stops each time scale is called, before r is computed.',
      code: C`#include <stdio.h>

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
    printf("total = %d\n", total);
    return 0;
}
`,
    },
    internals: [
      '**Session.** A session on g1 (paths shortened; the two thread-debugging lines gdb prints after `run` are left out):\n' + T(C`(gdb) break scale
Breakpoint 1 at 0x1177: file g1.c, line 4.
(gdb) break g1.c:14
Breakpoint 2 at 0x11f6: file g1.c, line 14.
(gdb) run
Starting program: …/g1

Breakpoint 1, scale (x=3, factor=10) at g1.c:4
4           int r = x * factor;
(gdb) continue
Continuing.

Breakpoint 1, scale (x=1, factor=10) at g1.c:4
4           int r = x * factor;
(gdb) info breakpoints
Num     Type           Disp Enb Address            What
1       breakpoint     keep y   0x0000555555555177 in scale at g1.c:4
        breakpoint already hit 2 times
2       breakpoint     keep y   0x00005555555551f6 in main at g1.c:14
(gdb) delete 1
(gdb) continue
Continuing.

Breakpoint 2, main () at g1.c:14
14          printf("total = %d\n", total);
(gdb) print total
$1 = 140`),
      '**Patch.** On x86-64, gdb uses the `ptrace` system call to write the one-byte instruction `int3` (0xCC) over the first byte of the instruction at the breakpoint address. When the CPU executes it, the kernel stops the program with SIGTRAP and wakes gdb. To continue, gdb puts the original byte back, runs that one instruction, and writes 0xCC again. Before `run` gdb printed the address in the file (0x1177); once the program was loaded it showed 0x0000555555555177. g1 is position-independent, and gdb loads it at the same base every time because it turns address randomization off.',
      '**Place.** `break scale` is placed at line 4, not at the `{` of line 3: gdb skips the function\'s **prologue** (the instructions that set up its stack frame), using the line table, so the arguments are already in place. `break main` in g1 stopped on line 8, `int main(void) {`, rather than line 9: Ubuntu\'s gcc adds stack-protector code to functions with arrays, and that code is counted as line 8. Built with -fno-stack-protector, `break main` stopped at line 9.',
    ],
    experiments: [
      'Example 1: `break scale` then `run` prints `Breakpoint 1, scale (x=3, factor=10) at g1.c:4` and the line `int r = x * factor;`. gdb shows the arguments of the call (x is data[0]) and the line about to run.',
      'Example 2: `break scale if x == 4` then `run` stops once, at `scale (x=4, factor=10)`: only data[2] is 4. `info breakpoints` shows the condition under the breakpoint: `stop only if x == 4`, `breakpoint already hit 1 time`. `continue` then runs to the end: `total = 140`.',
      'Example 3: `tbreak scale` prints `Temporary breakpoint 1 at 0x1177: file g1.c, line 4.` After it stops once, `info breakpoints` prints `No breakpoints, watchpoints, tracepoints, or catchpoints.`, and `continue` runs to the end without stopping again.',
      'In the stepper, put a breakpoint on line 14 only and run: the loop runs without stopping and the program pauses with total already 140.',
    ],
    debug: {
      brief: 'A learner sets `break scale`, types `run`, and at the first stop types `print r`. gdb prints `$1 = 0`. They conclude that scale computes 0 and start rewriting it. But the program prints total = 140. What did they misread?',
      hint: 'Which line does gdb show at the stop, and has it run yet?',
      rootCause: 'gdb stopped at line 4 before it ran: `int r = x * factor;` had not executed, so r held whatever was in that stack slot (here 0; it is indeterminate and could be anything). After `next`, gdb showed line 5 and `print r` gave `$2 = 30`.',
      fix: 'Step past the line first (`next`), then print. Remember: the line gdb shows at a stop is the next one to run.',
    },
    quiz: [
      { q: 'gdb stops with "Breakpoint 1, scale (x=3, factor=10) at g1.c:4". Has line 4 run yet?', options: ['No: gdb shows the next line to execute', 'Yes, completely', 'Only the multiplication', 'It depends on -O'], answer: 0, explain: 'gdb always shows the line it is about to execute.' },
      { q: 'With data = {3, 1, 4, 1, 5}, how many times does `break scale if x == 4` stop the program?', options: ['1', '0', '5', '4'], answer: 0, explain: 'scale is called five times, but x is 4 only for data[2].' },
      { q: 'Before run, gdb said "Breakpoint 1 at 0x1177"; after run, info breakpoints shows 0x0000555555555177. Why?', options: ['The program is position-independent and was loaded at a base address; gdb now shows the loaded address', 'gdb moved the breakpoint to a different line', 'The program was recompiled', 'The first number was in decimal'], answer: 0, explain: '0x1177 is the offset in the file. Once loaded (at 0x555555554000 here, because gdb disables ASLR), the instruction is at base + 0x1177.' },
      { q: 'Which instruction does gdb write over the code at a software breakpoint on x86-64?', options: ['int3 (0xCC)', 'nop (0x90)', 'ret (0xC3)', 'hlt (0xF4)'], answer: 0, explain: 'int3 traps into the kernel, which stops the program with SIGTRAP and lets gdb take over.' },
    ],
    practical: { task: 'Type the gdb command that sets a breakpoint at line 14 of g1.c, naming the file.', accept: ['break g1.c:14', 'b g1.c:14'], hint: 'break, then file:line.', explain: '`break g1.c:14`. In the session above it printed "Breakpoint 2 at 0x11f6: file g1.c, line 14."' },
  }),

  L({
    id: 'm10-gdb.2', title: 'Step',
    summary: 'next runs one line, step goes into a called function, finish runs to the end of the current function, and until leaves a loop.',
    prerequisites: ['m10-gdb.1'],
    intro: [
      'From a stop, you move forward in small steps. **next** runs one source line and treats a function call on it as one step. **step** also runs one line, but if that line calls a function with debug information, it stops at the first line inside it. **next walks over a call; step walks into it.**',
      '**finish** runs until the current function returns, stops in the caller, and prints the **return value**. **until**, typed at the end of a loop body, runs on to the first line after the loop instead of going round again line by line. `continue` runs freely to the next breakpoint.',
      'While stopped, `print expr` evaluates any C expression with the current values. Each printed value is numbered $1, $2, …: that is the **value history**, and you can reuse those names in later expressions. `info args` lists the arguments of the current function, `info locals` its local variables.',
    ],
    terms: [
      { term: 'next', meaning: 'Run one source line; a function call on it runs completely as part of that line.' },
      { term: 'step', meaning: 'Run one source line, entering a called function that has debug information.' },
      { term: 'finish', meaning: 'Run until the current function returns, then print the value it returned.' },
      { term: 'until', meaning: 'Like next, but at the end of a loop it does not go back: it runs until a later line is reached.' },
      { term: 'Value history', meaning: 'Every printed value gets a number, $1, $2, …, that can be used later in expressions.' },
    ],
    lab: { id: 'm10-gdb', props: { session: 'basics' }, caption: 'A real gdb session on g1.c captured in the course sandbox (gcc 12.2, gdb 13.1, so addresses differ from the text): a breakpoint in scale, next, finish with its return value, and more. Click a command to jump to it and watch the current line follow.' },
    program: {
      note: 'g1.c again, so you can compare the stepper with the transcripts. Stop on line 12 and use Step into: you land on line 4 with x = 3. Step out returns to line 12 in main, where the returned 30 is added to total.',
      code: C`#include <stdio.h>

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
    printf("total = %d\n", total);
    return 0;
}
`,
    },
    internals: [
      '**Session.** step, next and finish on g1, starting from `break 12` and `run`:\n' + T(C`Breakpoint 1, main () at g1.c:12
12              total += scale(data[i], 10);
(gdb) step
scale (x=3, factor=10) at g1.c:4
4           int r = x * factor;
(gdb) next
5           return r;
(gdb) print r
$1 = 30
(gdb) finish
Run till exit from #0  scale (x=3, factor=10) at g1.c:5
0x00005555555551e9 in main () at g1.c:12
12              total += scale(data[i], 10);
Value returned is $2 = 30
(gdb) next
11          for (int i = 0; i < 5; i++) {`),
      '**Return.** finish stops "in the middle" of line 12, which is why it prints an address: 0x00005555555551e9 is the **return address**, the instruction right after the call. The rest of line 12 (adding 30 to total) has not run yet; the next `next` completes it and goes to line 11, where i++ and the test i < 5 happen. The returned value is in a register; gdb shows it as `Value returned is $2 = 30`.',
      '**Step over.** To step over a call, gdb runs the machine instructions of the line one by one; when one of them enters another function, gdb lets that function run at full speed until it returns, then carries on until a new line begins. step does the same, except it stops at the first line of a called function that has line information. Functions without line information (for example libc, unless its debug package is installed) are stepped over even by step.',
    ],
    experiments: [
      'Example 1: at line 12, `step` prints `scale (x=3, factor=10) at g1.c:4`: it entered the call. At the same place, `next` would have run all of scale and stopped at line 11, with total already 30.',
      'Example 2: inside scale, `finish` prints `Run till exit from #0  scale (x=3, factor=10) at g1.c:5`, then the caller\'s position and `Value returned is $2 = 30`. In main, `finish` only prints `"finish" not meaningful in the outermost frame.`: main has no caller with debug information to return to.',
      'Example 3: with no breakpoints left, `next` from line 12 goes to line 11, and `until` there runs the remaining four iterations and stops at line 14, `printf("total = %d\\n", total);`. `info locals` then shows `total = 140`.',
      'In the stepper, step over line 12 five times and write down total after each: 30, 40, 80, 90, 140.',
    ],
    debug: {
      brief: 'This should print total = 140 but prints total = 64. A learner stops at line 12 and presses `next` again and again, watching total go 13, 24, 38, 49, 64. They never see what is wrong. Use the stepper to find the bug.',
      code: C`#include <stdio.h>

int scale(int x, int factor) {
    int r = x + factor;
    return r;
}

int main(void) {
    int data[5] = {3, 1, 4, 1, 5};
    int total = 0;
    for (int i = 0; i < 5; i++) {
        total += scale(data[i], 10);
    }
    printf("total = %d\n", total);
    return 0;
}
`,
      hint: 'next treats the call on line 12 as one step. Which command goes inside scale?',
      rootCause: 'The bug is inside scale: `r = x + factor` adds instead of multiplying, so each call returns x + 10 and the total is 13+11+14+11+15 = 64. `next` runs the whole call as part of line 12, so the learner only saw the results, never the line that computed them. `step` at line 12 enters scale; one `next` and `print r` then shows 13 where 30 was expected.',
      fix: '`int r = x * factor;`. When a value returned by a function is wrong, step into the function (or `finish` out of it to see what it returned).',
    },
    quiz: [
      { q: 'Stopped at `total += scale(data[i], 10);`, which command stops at the first line inside scale?', options: ['step', 'next', 'finish', 'until'], answer: 0, explain: 'step enters a called function that has debug information; next runs the call as part of the line.' },
      { q: 'You are inside scale, called from main line 12. Which command runs the rest of scale, stops back in main and prints the return value?', options: ['finish', 'next', 'up', 'continue'], answer: 0, explain: 'finish runs until the current function returns and prints "Value returned is …".' },
      { q: 'After `finish`, gdb prints "0x00005555555551e9 in main () at g1.c:12". What is 0x00005555555551e9?', options: ['The return address: the instruction after the call', 'The address of total', 'The start of main', 'The address of scale'], answer: 0, explain: 'The program stopped just after the call returned, partway through line 12; the rest of the line (the +=) still has to run.' },
      { q: 'Typed in main of g1.c, what does `finish` print?', options: ['"finish" not meaningful in the outermost frame.', 'Value returned is $1 = 0', 'Run till exit from #0 main ()', 'The program exits'], answer: 0, explain: 'main is the outermost frame gdb shows, so there is no caller frame to stop in.' },
    ],
    practical: { task: 'You are stopped in scale. Type the one-word gdb command that runs to the end of scale and prints its return value.', accept: ['finish', 'fin'], hint: 'It "finishes" the current function.', explain: '`finish`. In the session above it printed "Value returned is $2 = 30".' },
  }),

  L({
    id: 'm10-gdb.3', title: 'Watchpoint',
    summary: 'A watchpoint stops the program whenever a variable changes, wherever the change happens, and shows the old and new value.',
    prerequisites: ['m10-gdb.2'],
    intro: [
      'A breakpoint needs a place. A **watchpoint** needs only a variable, like a tripwire on it. `watch balance` stops the program whenever balance **changes**, whichever line or function makes the change, and prints `Old value` and `New value`. It answers "who is changing my variable?" when you do not know where to look.',
      'gdb stops just **after** the write, so the line it shows is often the one after the write. `rwatch` stops when the variable is read, `awatch` on any access. Usually the CPU does the checking: a **hardware watchpoint** costs nothing until the write. When gdb cannot use one, it falls back to a **software watchpoint** and checks after every instruction, which is very slow.',
      'A watchpoint on a local variable lives only while its function runs. When the function returns, gdb deletes the watchpoint and says so. To watch a local, first stop inside its function with a breakpoint, then type `watch`.',
    ],
    terms: [
      { term: 'Watchpoint', meaning: 'A stop when an expression\'s value changes (watch), is read (rwatch), or either (awatch).' },
      { term: 'Hardware watchpoint', meaning: 'A watchpoint in the CPU\'s debug registers: full speed until the watched memory is accessed.' },
      { term: 'Software watchpoint', meaning: 'gdb runs the program one instruction at a time and compares the value after each. Correct, but very slow.' },
    ],
    program: {
      note: 'w.c: deposit changes balance through a pointer, so there is no line in main that writes balance after line 8. It prints balance = 165 (100 + 20 + 5 + 40). In the stepper, watch the value of balance change while you are inside deposit, not in main.',
      code: C`#include <stdio.h>

void deposit(int *account, int amount) {
    *account += amount;
}

int main(void) {
    int balance = 100;
    int amounts[3] = {20, 5, 40};
    for (int i = 0; i < 3; i++)
        deposit(&balance, amounts[i]);
    printf("balance = %d\n", balance);
    return 0;
}
`,
    },
    internals: [
      '**Session.** A session on w.c: stop in main after balance is set, watch it, and continue (the address of balance is the one gdb showed on this machine; it will differ elsewhere):\n' + T(C`Breakpoint 1, main () at w.c:10
10          for (int i = 0; i < 3; i++)
(gdb) watch balance
Hardware watchpoint 2: balance
(gdb) continue
Continuing.

Hardware watchpoint 2: balance

Old value = 100
New value = 120
deposit (account=0x7fffffffd914, amount=20) at w.c:5
5       }
(gdb) continue
…   (two more stops: 120 -> 125, then 125 -> 165)
(gdb) continue
Continuing.
balance = 165

Watchpoint 2 deleted because the program has left the block in
which its expression is valid.`),
      '**Report.** The stop is reported at line 5, the closing brace, although the write is on line 4. The CPU reports a data watchpoint after the writing instruction has completed, so the program counter already points at the next instruction, which belongs to line 5. Keep that in mind when a watchpoint seems to stop "one line late".',
      '**Hardware.** Hardware watchpoints use the x86-64 debug registers DR0 to DR3: up to four addresses, each covering up to 8 bytes, checked by the CPU on every access at no cost. If you watch something larger or too many things, gdb falls back to a software watchpoint. After `set can-use-hw-watchpoints 0`, the same `watch balance` printed `Watchpoint 2: balance` (no "Hardware") and stopped at the same place (Old value = 100, New value = 120, w.c:5), by single-stepping every instruction, which can be thousands of times slower.',
    ],
    experiments: [
      'Example 1: `watch balance` set at line 10, then `continue`, stops with `Old value = 100`, `New value = 120`, `deposit (account=0x7fffffffd914, amount=20) at w.c:5`. The write happened in deposit, through the pointer account, and gdb caught it there.',
      'Example 2: `rwatch balance` instead stops on reads: `Hardware read watchpoint 2: balance`, `Value = 100`, `deposit (account=0x7fffffffd914, amount=20) at w.c:4`. `*account += amount` reads balance before it writes it.',
      'Example 3: after the last deposit, `continue` prints `balance = 165` and then `Watchpoint 2 deleted because the program has left the block in which its expression is valid.`: main returned, so its local balance no longer exists.',
      'Setting `watch balance` right after `break main` and `run` (before line 8 has run) gave a first stop with `Old value = 0`, `New value = 100`: the 0 was just whatever was in that memory before the initialization.',
    ],
    debug: {
      brief: 'hits should count the readings above 50 (there are 3), and last should be the final reading (9). The program prints hits = 9, last = 0. Nothing obviously writes 9 into hits. In gdb, `watch hits` and `run` stop at the first change. Step it and watch hits in the Variables panel.',
      code: C`#include <stdio.h>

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
    printf("hits = %d, last = %d\n", hits, last);
    return 0;
}
`,
      hint: 'gdb\'s first stop was `Old value = 0`, `New value = 12`, `record (slot=0x555555558014 <hits>, value=12) at hits.c:8`. Which variable does slot point to?',
      rootCause: '`last_slot` was initialised with `&hits` instead of `&last`. record() writes each reading into hits, overwriting the count; after the loop hits holds the last reading (9) and last is never touched. The watchpoint stopped inside record(), and gdb even labelled the pointer `<hits>`, because the global hits lives at that address.',
      fix: '`int *last_slot = &last;`. The program then prints hits = 3, last = 9.',
    },
    quiz: [
      { q: 'In w.c, `watch balance` stops with "deposit (account=…, amount=20) at w.c:5". What does that tell you?', options: ['deposit changed balance, through its pointer argument', 'main changed balance on line 5', 'balance was read but not changed', 'deposit was called with a wrong address'], answer: 0, explain: 'A watchpoint stops in whatever function made the change. deposit wrote balance through account.' },
      { q: 'The write is `*account += amount;` on line 4, but gdb reports line 5. Why?', options: ['A data watchpoint triggers after the writing instruction completes, so the next instruction is already on line 5', 'gdb always reports one line too many', 'Line 4 was optimized away', 'The watchpoint is a software one'], answer: 0, explain: 'The CPU reports the hit after the write, and the program counter already points at the following instruction.' },
      { q: 'You watch a local variable of main and let the program finish. What does gdb do with the watchpoint?', options: ['Deletes it, saying the program has left the block in which its expression is valid', 'Keeps it for the next run', 'Turns it into a breakpoint', 'Stops with an error'], answer: 0, explain: 'The variable no longer exists once main returns, so gdb removes the watchpoint and prints that message.' },
      { q: 'How many hardware watchpoint addresses do the x86-64 debug registers support at once?', options: ['4', '1', '16', 'Unlimited'], answer: 0, explain: 'DR0 to DR3 hold four addresses. Beyond that, gdb has to use slow software watchpoints.' },
    ],
    practical: { task: 'Type the gdb command that stops the program whenever the value of balance changes.', accept: ['watch balance'], hint: 'One word plus the variable name.', explain: '`watch balance` printed "Hardware watchpoint 2: balance"; continue then ran until balance changed.' },
  }),

  L({
    id: 'm10-gdb.4', title: 'Backtrace',
    summary: 'backtrace lists the chain of active calls, newest first. up, down and frame N choose which call you inspect.',
    prerequisites: ['m10-gdb.3'],
    intro: [
      'When the program stops inside a function, you often need to know how it got there. `backtrace` (short: `bt`, or `where`) lists the active calls, one **frame** per call, newest first: a trail of breadcrumbs back to main. **Frame #0 is the function running now; #1 called it; and so on down to main.**',
      'Each line shows the function, its arguments and the line it is executing. For every frame except #0, that line is a call still in progress. **bt full** also lists each frame\'s local variables.',
      'gdb looks at one **selected frame** at a time, #0 at first. `up` selects the caller, `down` moves back towards #0, `frame 2` jumps to frame 2. `print`, `info locals` and `info args` then show that frame\'s variables. **Selecting a frame runs nothing**: the program stays exactly where it stopped.',
    ],
    terms: [
      { term: 'Backtrace', meaning: 'The list of active calls (stack frames), from the current function down to main.' },
      { term: 'Frame', meaning: 'One active call: its arguments, locals and return address. Frame #0 is the innermost.' },
      { term: 'Selected frame', meaning: 'The frame whose variables print and info locals use. up, down and frame N change it.' },
      { term: 'bt full', meaning: 'A backtrace that also lists the local variables of every frame.' },
    ],
    program: {
      note: 'bt.c: main calls sum_scaled, which calls scale for each element. It prints total = 90 (3+1+4+1 = 9, times 10). Stop in scale when x is 4 and look at the call stack panel: three frames, scale on top, main at the bottom.',
      code: C`#include <stdio.h>

int scale(int x, int factor) {
    int r = x * factor;
    return r;
}

int sum_scaled(const int *a, int n, int factor) {
    int sum = 0;
    for (int i = 0; i < n; i++)
        sum += scale(a[i], factor);
    return sum;
}

int main(void) {
    int data[4] = {3, 1, 4, 1};
    int total = sum_scaled(data, 4, 10);
    printf("total = %d\n", total);
    return 0;
}
`,
    },
    internals: [
      '**Session.** A session on bt.c (path shortened, thread-debugging lines left out; the address of data, 0x7fffffffd910, is the one gdb showed here):\n' + T(C`(gdb) break scale if x == 4
Breakpoint 1 at 0x1177: file bt.c, line 4.
(gdb) run
Starting program: …/bt

Breakpoint 1, scale (x=4, factor=10) at bt.c:4
4           int r = x * factor;
(gdb) backtrace
#0  scale (x=4, factor=10) at bt.c:4
#1  0x00005555555551ce in sum_scaled (a=0x7fffffffd910, n=4, factor=10)
    at bt.c:11
#2  0x000055555555522f in main () at bt.c:17
(gdb) up
#1  0x00005555555551ce in sum_scaled (a=0x7fffffffd910, n=4, factor=10)
    at bt.c:11
11              sum += scale(a[i], factor);
(gdb) info locals
i = 2
sum = 40
(gdb) print a[i]
$1 = 4`),
      '**Unwind.** The addresses in frames #1 and #2 are **return addresses**: where each caller will continue when the call returns. `info frame` in scale said `saved rip = 0x5555555551ce`, the same number as frame #1. gdb builds the backtrace by **unwinding**: from the current registers it uses the call-frame information that gcc stores in the executable (the .eh_frame section) to find where each frame saved its return address and the caller\'s registers, then repeats for the caller.',
      '**Leftovers.** `info locals` in frame #0 printed `r = 10`, although line 4 had not run in this call: it is the value left in that stack slot by the previous call, scale(1, 10). In main, `total = 0` before sum_scaled returns is also just leftover memory. With `up` selected, `finish` finishes the selected frame: it printed `Run till exit from #1 … sum_scaled (…) at bt.c:11` and then `Value returned is $1 = 90`.',
    ],
    experiments: [
      'Example 1: `break scale if x == 4`, `run`, `backtrace` prints three frames: #0 scale (x=4, factor=10) at line 4, #1 sum_scaled at line 11, #2 main at line 17. Read it from the bottom up: main called sum_scaled, which called scale.',
      'Example 2: `up` then `info locals` prints `i = 2` and `sum = 40`: sum_scaled is in its third iteration (3 and 1 already added, times 10). `frame 2` then `info locals` prints main\'s `data = {3, 1, 4, 1}`.',
      'Example 3: `bt full` prints every frame with its locals in one go: `r = 10` under #0, `i = 2` and `sum = 40` under #1, `data = {3, 1, 4, 1}` and `total = 0` under #2. `bt 1` prints only frame #0 and then `(More stack frames follow...)`.',
    ],
    debug: {
      brief: 'The program prints `week: 6` and then crashes. In gdb, `run` reports `Program received signal SIGFPE, Arithmetic exception.` in `average (sum=0, count=0) at avg.c:4`. average is called from report, which is called twice from main. Which call crashed, and why?',
      code: C`#include <stdio.h>

int average(int sum, int count) {
    return sum / count;
}

int report(const int *a, int n) {
    int sum = 0;
    for (int i = 0; i < n; i++)
        sum += a[i];
    return average(sum, n);
}

int main(void) {
    int week[3] = {4, 8, 6};
    int empty[1] = {0};
    printf("week: %d\n", report(week, 3));
    printf("empty: %d\n", report(empty, 0));
    return 0;
}
`,
      hint: 'gdb\'s `bt` printed: #0 average (sum=0, count=0) at avg.c:4, #1 report (a=…, n=0) at avg.c:11, #2 main () at avg.c:18. Which line is 18?',
      rootCause: 'The backtrace shows the crash came from the second call, report(empty, 0) on line 18, which passes n = 0 down to average. Integer division by zero is undefined behaviour in C; on x86-64 Linux the div instruction faults and the kernel sends SIGFPE. Without the backtrace you only know the crash is in average, not which caller sent the zero.',
      fix: 'Do not divide by zero: in average, `if (count == 0) return 0;` (or let report check n before calling it).',
    },
    quiz: [
      { q: 'In a backtrace, which frame is #0?', options: ['The function that is running now (innermost)', 'main', 'The first function the program called', 'The function that crashed last time'], answer: 0, explain: 'Frames are numbered from the innermost call outwards; main is usually the last one listed.' },
      { q: 'You type `up` while stopped in scale. What runs?', options: ['Nothing: it only selects the caller\'s frame for inspection', 'The rest of scale', 'One line of the caller', 'The program until the next breakpoint'], answer: 0, explain: 'up, down and frame N change which frame print and info locals look at. The program stays stopped.' },
      { q: 'Frame #1 shows "0x00005555555551ce in sum_scaled (…) at bt.c:11". What is 0x00005555555551ce?', options: ['The return address: where sum_scaled continues after scale returns', 'The start of sum_scaled', 'The address of sum', 'The address of the array'], answer: 0, explain: 'For every frame except #0, the saved program counter is the return address; info frame in scale showed saved rip = 0x5555555551ce.' },
      { q: 'After `frame 2` (main), what does `info locals` show?', options: ['main\'s local variables', 'scale\'s local variables', 'All local variables of all frames', 'Nothing until you type run'], answer: 0, explain: 'info locals uses the selected frame. bt full is the command that lists the locals of every frame.' },
    ],
    practical: { task: 'Type the gdb command (the short form is fine) that prints the chain of active calls.', accept: ['backtrace', 'bt', 'where'], hint: 'Two letters are enough.', explain: '`bt` (backtrace, also `where`). Add `full` to include each frame\'s local variables.' },
  }),
];
