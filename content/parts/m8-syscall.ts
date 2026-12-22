import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 8, status: 'ready' });

// m8-syscall split into 4 one-idea lessons: system call, interrupt, exception, trap terminology.
// The system call, exception and trap programs are real (inline asm, fork, signals); the interrupt
// program is a simulated model, because a user program cannot observe hardware interrupts directly.
export const parts: Lesson[] = [
  L({
    id: 'm8-syscall.1', title: 'System call',
    summary: 'A system call is a program\'s deliberate request to the kernel: a number in RAX, arguments in registers, then the syscall instruction.',
    prerequisites: ['m8-privilege'],
    intro: [
      'User code runs at CPL 3 and cannot touch devices or other processes\' memory. To get anything done ("write these bytes", "open this file", "create a process") it asks the kernel with a **system call**. It is a deliberate jump into the kernel through one entry point the kernel set up at boot, like a service counter with a single window. User code can never pick where in the kernel it lands.',
      'On x86-64 Linux the program puts the **system call number** in RAX (1 = write, 39 = getpid, 60 = exit) and up to six arguments in RDI, RSI, RDX, R10, R8, R9. Then it executes the **syscall instruction**. The CPU switches to CPL 0 and jumps to the kernel\'s entry point. The kernel does the work, puts the result in RAX and returns to the instruction after syscall.',
      '**A result between -4095 and -1 means an error**: -9 is -EBADF, "bad file descriptor". Each libc **wrapper function** (write, open…) hides this: it returns -1 and stores the positive code in **errno**. The program writes one line in three ways, from the wrapper down to the bare instruction, and makes one call fail on purpose. A few calls never reach the kernel at all: the **vDSO** answers them in user space.',
    ],
    terms: [
      { term: 'System call', meaning: 'A request from a program to the kernel, made with a special instruction (syscall on x86-64, svc on ARM64, ecall on RISC-V).' },
      { term: 'System call number', meaning: 'Which kernel service is requested. Architecture-specific: write is 1 on x86-64 but 64 on ARM64. Names in <sys/syscall.h>: SYS_write.' },
      { term: 'syscall instruction', meaning: 'x86-64 instruction that enters the kernel at the address stored in the IA32_LSTAR register, saving the return address in RCX and RFLAGS in R11.' },
      { term: 'Wrapper function', meaning: 'A libc function such as write() that puts its arguments in the right registers, executes syscall and converts an error result into -1 and errno.' },
      { term: 'errno', meaning: 'A thread-local integer where libc stores the error code of the last failed call. Only meaningful right after a call reported failure.' },
      { term: 'vDSO', meaning: 'A small library the kernel maps into every process so a few calls (clock_gettime, getcpu) run without entering the kernel.' },
    ],
    lab: { id: 'm8-trap', props: { scenario: 'syscall', choices: ['syscall'] }, caption: 'Step through a system call: which registers the program fills, what the syscall instruction saves in RCX and R11, where the CPU enters the kernel, and how sysret returns.' },
    program: { realOnly: true, code: "#define _GNU_SOURCE\n#include <errno.h>\n#include <stdio.h>\n#include <unistd.h>\n#include <sys/syscall.h>\n\n// write(fd, buf, len) by hand: number in RAX, arguments in RDI, RSI, RDX, then `syscall`.\nstatic long raw_write(int fd, const void *buf, unsigned long len) {\n    long ret;\n    __asm__ volatile(\"syscall\" : \"=a\"(ret)\n                     : \"a\"(SYS_write), \"D\"(fd), \"S\"(buf), \"d\"(len)\n                     : \"rcx\", \"r11\", \"memory\");   // the CPU overwrites RCX and R11\n    return ret;\n}\n\nint main(void) {\n    write(1, \"1 via write()\\n\", 14);                       // the libc wrapper\n    syscall(SYS_write, 1, \"2 via syscall(SYS_write)\\n\", 25);  // libc's generic helper\n    long n = raw_write(1, \"3 via the syscall instruction\\n\", 30);\n    long bad = raw_write(99, \"x\", 1);                      // fd 99 is not open\n    printf(\"raw_write returned %ld, then %ld for fd 99 (-EBADF = %d)\\n\", n, bad, -EBADF);\n    printf(\"SYS_write = %d, SYS_getpid = %d\\n\", SYS_write, SYS_getpid);\n    printf(\"syscall(SYS_getpid) == getpid(): %s\\n\", syscall(SYS_getpid) == getpid() ? \"yes\" : \"no\");\n    return 0;\n}\n", note: 'Runs for real. The three writes produce three lines, and in the System calls tab three identical write(1, …) calls: the kernel only ever sees the syscall instruction, however the program got there. raw_write() returns what the kernel put in RAX: 30 bytes written, then -9 (-EBADF) for fd 99, which is not open. The raw writes all come before the first printf, so the order is the same whether stdout is a terminal or a pipe.' },
    internals: [
      '**Trace.** strace on gcc 13.3, x86-64 Ubuntu shows `write(1, "1 via write()\\n", 14) = 14`, `write(1, "2 via syscall(SYS_write)\\n", 25) = 25`, `write(1, "3 via the syscall instruction\\n", 30) = 30` and `write(99, "x", 1) = -1 EBADF (Bad file descriptor)`.',
      '**Enter and return.** Why R10 instead of RCX for the 4th argument? The syscall instruction overwrites RCX (with the return address) and R11 (with RFLAGS), so they cannot carry arguments. That is also why the inline assembly lists "rcx" and "r11" as clobbered. On return, sysret reloads RIP from RCX and RFLAGS from R11 and drops to CPL 3.',
      '**Dispatch (optional).** Inside the kernel, entry_SYSCALL_64 saves the user registers as a struct pt_regs on the task\'s kernel stack, and do_syscall_64 checks the number and dispatches. Since Linux 6.9 the x86-64 dispatch is a switch statement in x64_sys_call() rather than an indirect call through sys_call_table, a hardening against Spectre-style attacks. Before returning, the kernel checks for pending work: signals to deliver, or a need to reschedule.',
    ],
    experiments: [
      'Example 1: `write(1, "hi\\n", 3)` puts 1 in RAX, 1 in RDI, the address of "hi\\n" in RSI and 3 in RDX, then executes syscall. The kernel returns 3 in RAX: three bytes written.',
      'Example 2: `write(99, "x", 1)` with fd 99 not open. The kernel returns -9. The wrapper turns this into the return value -1 and sets errno to 9 (EBADF).',
      'Example 3: `syscall(SYS_getpid)` and `getpid()` return the same number. Both end in system call 39. The program checks this and prints "yes".',
      'Change fd 99 to 2 (stderr) in the raw_write() call. The text now appears on the terminal, and raw_write() returns 1.',
      'Call clock_gettime(CLOCK_MONOTONIC, &ts) and look for it in the System calls tab. It is missing. The vDSO answered it in user space.',
    ],
    debug: {
      brief: 'A program tries to open an optional config file with fopen() (it does not exist, which is fine), then calls `write(1, "saving results...\\n", 18);` and checks `if (errno != 0)`. The line clearly appears, yet the program reports "write failed: No such file or directory". Why?',
      hint: 'When does errno change? Does a successful call set it back to 0?',
      rootCause: 'errno is only set when a call fails; successful calls may leave it unchanged. The failed fopen() set errno to ENOENT. The write then succeeded (it returned 18), but the program tested errno instead of write\'s return value and found the stale ENOENT.',
      fix: 'Decide success or failure from the return value, and read errno only when it reports failure: `ssize_t n = write(1, msg, 18); if (n < 0) perror("write");`.',
    },
    quiz: [
      { q: 'On x86-64 Linux, which register carries the system call number?', options: ['RDI', 'RAX', 'RCX', 'RSP'], answer: 1, explain: 'RAX holds the number on entry and the result on return.' },
      { q: 'A raw syscall returns -9 in RAX. What happened?', options: ['It wrote 9 bytes fewer than asked', 'It failed with error 9 (EBADF); libc would return -1 and set errno = 9', 'The kernel crashed', 'The syscall number was 9'], answer: 1, explain: 'Values from -4095 to -1 are negated error codes.' },
      { q: 'Why does raw_write() list "rcx" and "r11" as clobbered?', options: ['The syscall instruction overwrites them with the return address and RFLAGS', 'They hold the 5th and 6th arguments', 'The kernel stores errno in them', 'gcc requires every asm to list them'], answer: 0, explain: 'The CPU saves the return address in RCX and RFLAGS in R11, so their old values are lost.' },
      { q: 'What does the program print as SYS_write and SYS_getpid on x86-64 Linux?', options: ['1 and 39', '4 and 20', '64 and 172', '0 and 1'], answer: 0, explain: 'x86-64 numbers: write = 1, getpid = 39. (4 and 20 are the 32-bit x86 numbers; 64 and 172 are ARM64\'s.)' },
    ],
    practical: { task: 'On x86-64 Linux, which register carries the 4th argument of a system call? (register name)', accept: ['r10', '%r10'], hint: 'The function-call convention would use RCX, but the syscall instruction overwrites it.', explain: 'Arguments go in RDI, RSI, RDX, R10, R8, R9.' },
  }),

  L({
    id: 'm8-syscall.2', title: 'Interrupt',
    summary: 'An interrupt is a signal from hardware. The CPU pauses the running code between two instructions and runs a kernel handler.',
    prerequisites: ['m8-syscall.1'],
    intro: [
      'A system call happens because the program asked. An **interrupt** happens because a device needs attention: the timer ticked, a network packet arrived, a disk finished reading. It is a doorbell. The device raises an **interrupt request** (**IRQ**). Between two instructions of whatever it is running, the CPU saves where it was, switches to CPL 0 and jumps to the kernel\'s **interrupt handler** for that device. The handler must **acknowledge** the interrupt so it is not delivered again. Then the interrupted code continues as if nothing happened.',
      'Interrupts are **asynchronous**: the running instruction did not cause them, and they can arrive at any moment. A system call is **synchronous**: it happens at the same instruction on every run. **The CPU finishes the current instruction first, so an interrupt never splits an instruction in half.**',
      'The CPU finds the handler in the **IDT** (Interrupt Descriptor Table): 256 entries indexed by a **vector** number. The kernel fills it at boot. Vectors 0–31 are reserved for CPU exceptions (next lesson); device interrupts use the others. The timer interrupt is how the kernel gets the CPU back from a program that never makes a system call.',
    ],
    terms: [
      { term: 'Interrupt, IRQ', meaning: 'An asynchronous signal from a device to the CPU. IRQ = interrupt request line or number.' },
      { term: 'Interrupt handler', meaning: 'Kernel code that runs in response to an interrupt. It must be short; longer work is deferred.' },
      { term: 'Asynchronous / synchronous', meaning: 'Unrelated to the running instruction, at an unpredictable moment / caused by a specific instruction, at the same point every run.' },
      { term: 'IDT, vector', meaning: 'Interrupt Descriptor Table: 256 entries, one handler address per vector number.' },
      { term: 'Acknowledge', meaning: 'Tell the device or interrupt controller that the interrupt was seen, so it is not delivered again.' },
    ],
    lab: { id: 'm8-trap', props: { scenario: 'irq', choices: ['irq', 'syscall'] }, caption: 'Step through a timer interrupt arriving during user code, then compare it with a system call: what triggers each, where the saved instruction pointer points, and how control returns.' },
    program: { code: "#include <stdio.h>\n\nint main(void) {\n    const int fires_during[2] = {1, 3};  // the timer raises its line while these run\n    int pending = 0, next = 0, ticks = 0;\n    for (int ip = 0; ip < 5; ip++) {\n        printf(\"execute instruction %d\\n\", ip);\n        if (next < 2 && fires_during[next] == ip) {\n            pending = 1;                 // the device raised its interrupt line\n            next++;\n        }\n        if (pending) {                   // the CPU checks only BETWEEN instructions\n            pending = 0;\n            ticks++;\n            printf(\"  interrupt: save ip=%d, run timer handler (tick %d), resume\\n\", ip + 1, ticks);\n        }\n    }\n    return 0;\n}\n", note: 'A model of a CPU taking interrupts; a user program cannot see real ones. The "timer" raises its line while instructions 1 and 3 run. The CPU checks for a pending interrupt only after finishing an instruction, saves the address of the next instruction, runs the handler and resumes there. Step it and watch pending: the handler clears it (acknowledges the interrupt) before doing its work.' },
    internals: [
      '**Top half.** Interrupt handling on Linux is split in two. The **top half** (the handler itself) runs immediately with that interrupt line masked and does the minimum: acknowledge the device, grab the data, schedule the rest.',
      '**Bottom half.** The **bottom half** runs soon after with interrupts enabled: softirqs (network receive, timers), tasklets, threaded interrupt handlers, or workqueue items in kernel threads.',
      '**Timer.** Each CPU core has a local APIC timer that interrupts it periodically or at a programmed time. On that interrupt the kernel updates time accounting and asks the scheduler whether the running task should be preempted (lesson m8-sched.1). `/proc/interrupts` counts interrupts per CPU per source; the LOC line is the local timer.',
      '**Masking (optional).** The kernel can block maskable interrupts on the current CPU for short critical sections (cli/sti on x86, local_irq_disable() in kernel code). A non-maskable interrupt (NMI, vector 2) cannot be blocked that way; it is used for hardware errors and watchdogs.',
    ],
    experiments: [
      'Example 1: a program runs `for (;;) {}` and never makes a system call. The timer interrupt still arrives every few milliseconds, so the kernel regains the CPU and can run other tasks.',
      'Example 2: in the program, change fires_during to {0, 1}. The handler runs after instruction 0 (saved ip=1) and after instruction 1 (saved ip=2): two interrupts in a row, each between two instructions.',
      'Example 3: a network card receives a packet while the CPU is in the middle of a multiplication. The multiplication completes first; only then does the CPU save the next instruction\'s address and jump to the network handler.',
      'In a shell, run `grep LOC /proc/interrupts` twice, a second apart. The counts of every CPU have grown.',
    ],
    debug: {
      brief: 'The timer fired twice, but the handler ran four times, after every instruction from 1 on.',
      code: "#include <stdio.h>\n\nint main(void) {\n    const int fires_during[2] = {1, 3};  // the timer raises its line while these run\n    int pending = 0, next = 0, ticks = 0;\n    for (int ip = 0; ip < 5; ip++) {\n        printf(\"execute instruction %d\\n\", ip);\n        if (next < 2 && fires_during[next] == ip) {\n            pending = 1;                 // the device raised its interrupt line\n            next++;\n        }\n        if (pending) {                   // the CPU checks only BETWEEN instructions\n            ticks++;\n            printf(\"  interrupt: save ip=%d, run timer handler (tick %d), resume\\n\", ip + 1, ticks);\n        }\n    }\n    return 0;\n}\n",
      hint: 'Once the handler has run, is the interrupt still pending?',
      rootCause: 'The handler never clears pending, so after every later instruction the CPU sees an interrupt still waiting and runs the handler again. Real handlers must acknowledge the device or interrupt controller; a line that stays raised keeps interrupting (an "interrupt storm"), and the machine does nothing else.',
      fix: 'Acknowledge it first thing in the handler: pending = 0;',
    },
    quiz: [
      { q: 'A timer interrupt arrives while user code is in a tight loop. Which statement is true?', options: ['It is synchronous with the loop', 'The CPU finishes the current instruction, saves state and runs the kernel\'s timer handler', 'It can only arrive during a system call', 'It kills the program'], answer: 1, explain: 'Interrupts are asynchronous and are accepted between instructions.' },
      { q: 'Which of these is asynchronous?', options: ['A keyboard interrupt', 'A write() system call', 'A page fault', 'The int3 instruction'], answer: 0, explain: 'Only the device interrupt is unrelated to the instruction running; the others are caused by a specific instruction.' },
      { q: 'What does the CPU use to find the handler for vector 32?', options: ['The IDT', 'The page tables', 'RAX', 'The system call number'], answer: 0, explain: 'The Interrupt Descriptor Table holds one handler address per vector.' },
      { q: 'In the program, what does the line after "execute instruction 3" print?', options: ['  interrupt: save ip=4, run timer handler (tick 2), resume', '  interrupt: save ip=3, run timer handler (tick 2), resume', 'execute instruction 4', '  interrupt: save ip=4, run timer handler (tick 1), resume'], answer: 0, explain: 'The second interrupt is raised during instruction 3, so the saved address is the next instruction, 4, and it is tick 2.' },
    ],
    practical: { task: 'In the program, change the loop to `ip < 8` and fires_during to {1, 6}. What does the last line print?', accept: ['execute instruction 7'], hint: 'The second interrupt is handled after instruction 6.', explain: 'After instruction 6 the handler runs (save ip=7), then instruction 7 executes: the last line is execute instruction 7.' },
  }),

  L({
    id: 'm8-syscall.3', title: 'Exception',
    summary: 'The CPU raises an exception when the current instruction cannot complete. The kernel fixes the cause or turns it into a signal.',
    prerequisites: ['m8-syscall.2'],
    intro: [
      'The CPU itself raises an **exception** when the instruction it is executing cannot complete normally. The instruction touches a page that is not mapped, divides by zero, or is not a valid instruction at all. Like a system call, it is **synchronous**: the same instruction raises it on every run. The CPU saves its state and jumps to the kernel through the IDT, using one of the vectors 0–31: 0 divide error, 3 breakpoint, 6 **invalid opcode**, 13 general protection, 14 page fault.',
      'The kernel then decides. **Fixable: fix it and run the instruction again. Not fixable: send a signal.** A **page fault** on memory the program may use but that is not in RAM yet is normal: the kernel loads or allocates the page, and the instruction runs again. If user code caused the exception and it cannot be fixed, the kernel sends the process a **signal**, and by default the process dies.',
      'The program makes a child execute `ud2`, an instruction defined to be invalid. gcc emits it for __builtin_trap(), so this is a deliberate, well-defined way to raise an exception from C. The CPU raises vector 6, the kernel sends SIGILL, and the parent sees how its child died.',
    ],
    terms: [
      { term: 'Exception', meaning: 'A CPU event caused by the current instruction: it cannot complete normally.' },
      { term: 'Page fault', meaning: 'Exception 14: the instruction accessed a virtual address with no valid mapping or without permission.' },
      { term: 'Invalid opcode', meaning: 'Exception 6 (#UD): the bytes are not a valid instruction. ud2 always raises it.' },
      { term: 'Signal', meaning: 'A notification the kernel delivers to a process (SIGSEGV, SIGILL, SIGFPE…). Default action for these: terminate with a core dump.' },
      { term: '__builtin_trap()', meaning: 'A gcc built-in that emits an instruction that always traps (ud2 on x86-64) and never returns.' },
    ],
    lab: { id: 'm8-trap', props: { scenario: 'fault', choices: ['fault', 'syscall', 'irq'] }, caption: 'Step through a page fault: the instruction cannot complete, the kernel maps the page, and the same instruction runs again. Compare with a system call and an interrupt.' },
    program: { realOnly: true, code: "#define _GNU_SOURCE\n#include <stdio.h>\n#include <string.h>\n#include <signal.h>\n#include <unistd.h>\n#include <sys/prctl.h>\n#include <sys/wait.h>\n\nint main(void) {\n    pid_t child = fork();\n    if (child == 0) {\n        prctl(PR_SET_DUMPABLE, 0);       // no core dump when it is killed (keeps it fast)\n        __builtin_trap();                // gcc emits ud2: an instruction the CPU refuses\n    }\n    int status;\n    waitpid(child, &status, 0);\n    printf(\"child killed by a signal: %s\\n\", WIFSIGNALED(status) ? \"yes\" : \"no\");\n    printf(\"which one: %s\\n\", strsignal(WTERMSIG(status)));\n    printf(\"is it SIGILL: %s\\n\", WTERMSIG(status) == SIGILL ? \"yes\" : \"no\");\n    return 0;\n}\n", note: 'Runs for real. The child executes ud2 and never gets past it. waitpid() then tells the parent the child was killed by a signal, and which one: SIGILL, "Illegal instruction". The child turns off core dumps first with prctl() so that dying is fast. Doing it in a child lets the parent survive and report.' },
    internals: [
      '**Map to a signal.** Exceptions become signals according to a fixed mapping: divide error (vector 0) → SIGFPE; invalid opcode (6) → SIGILL; general protection (13) → SIGSEGV; page fault (14) that the kernel cannot resolve → SIGSEGV with si_code SEGV_MAPERR (nothing mapped there) or SEGV_ACCERR (mapped, but not with that permission), or SIGBUS for some file-mapping errors; breakpoint (3) → SIGTRAP.',
      '**Deliver.** strace on gcc 13.3, x86-64 Ubuntu shows the child\'s death as `--- SIGILL {si_signo=SIGILL, si_code=ILL_ILLOPN, si_addr=…} ---` and `+++ killed by SIGILL +++`; si_addr is the address of the ud2 instruction. objdump -d shows the instruction as the two bytes `0f 0b`.',
      '**Undefined behaviour (optional).** Integer division by zero raises vector 0 on x86-64, but in C it is undefined behaviour, so a program cannot rely on getting SIGFPE (the compiler may remove or move the division). Dereferencing a null pointer is also undefined in C; __builtin_trap() is the well-defined way to stop at an exception.',
    ],
    experiments: [
      'Example 1: a program writes into memory it got from malloc() for the first time. The page is not in RAM yet, so the CPU raises a page fault. The kernel allocates a page and the write runs again. The program never notices: the exception is fixed silently.',
      'Example 2: `*(volatile int *)16 = 1;` on x86-64 Linux. Nothing is mapped at address 16, so the page fault cannot be fixed, and the kernel sends SIGSEGV with si_code SEGV_MAPERR. (Undefined behaviour in C: shown here only to name the exception.)',
      'Example 3: `__builtin_trap();` compiles to ud2. The CPU raises invalid opcode (vector 6) and the kernel sends SIGILL. In a shell, the process ends with "Illegal instruction".',
      'Remove the prctl() line and run the program in a shell with `ulimit -c unlimited`. The child may leave a core dump, depending on the system\'s core_pattern.',
    ],
    debug: {
      brief: 'A student wants to show the divide-error exception and writes `int zero = 0; printf("%d\\n", 10 / zero);`. Built with gcc 13.3 -O0 it dies with "Floating point exception"; built with -O2 it dies with "Illegal instruction" instead. Is this a good demonstration?',
      hint: 'What does the C standard say about integer division by zero?',
      rootCause: 'Integer division by zero is undefined behaviour in C. At -O0 gcc emits an idiv instruction, which raises vector 0 and the kernel sends SIGFPE. At -O2 gcc sees that the division by zero is certain and replaces the whole of main with ud2 (objdump -d shows `0f 0b`), so the CPU raises invalid opcode and the kernel sends SIGILL. Both are allowed: the behaviour is undefined, not "SIGFPE".',
      fix: 'Raise an exception in a well-defined way: __builtin_trap() (SIGILL) or the int3 instruction (SIGTRAP), and explain the divide error in prose.',
    },
    quiz: [
      { q: 'Which exception lets the program continue as if nothing happened, after the kernel has done its work?', options: ['A page fault on memory the program may use but that is not in RAM yet', 'Invalid opcode from ud2', 'General protection fault from a bad instruction', 'A machine-check abort'], answer: 0, explain: 'The kernel brings in the page and the instruction runs again; the others become signals or worse.' },
      { q: 'What does the program print on its second line?', options: ['which one: Illegal instruction', 'which one: Segmentation fault', 'which one: Floating point exception', 'which one: Trace/breakpoint trap'], answer: 0, explain: 'ud2 raises invalid opcode, which becomes SIGILL, whose description is "Illegal instruction".' },
      { q: 'Why is an exception called synchronous?', options: ['It is caused by a specific instruction and happens at the same point every run', 'It always happens at the same time of day', 'It waits for the timer', 'It runs in parallel with the program'], answer: 0, explain: 'Unlike an interrupt, it is tied to the instruction being executed.' },
      { q: 'An unfixable page fault in user code becomes which signal?', options: ['SIGSEGV', 'SIGILL', 'SIGTRAP', 'SIGCHLD'], answer: 0, explain: 'Page fault (vector 14) → SIGSEGV with SEGV_MAPERR or SEGV_ACCERR.' },
    ],
    practical: { task: 'Which exception vector number does x86-64 use for a page fault? (a number)', accept: ['14'], hint: 'Vectors 0–31 are exceptions: 0 divide error, 3 breakpoint, 6 invalid opcode, 13 general protection…', explain: 'Page fault is vector 14 (#PF).' },
  }),

  L({
    id: 'm8-syscall.4', title: 'Trap terminology',
    summary: 'Faults, traps and aborts differ in where the saved instruction pointer points afterwards. "Trap" is also used loosely for any entry into the kernel.',
    prerequisites: ['m8-syscall.3'],
    intro: [
      'x86 sorts exceptions into three kinds by the **saved RIP**: the instruction pointer the CPU will return to. **Fault: saved RIP = the instruction itself. Trap: saved RIP = the next instruction.** A **fault** saves the address OF the instruction that caused it, so once the kernel has fixed the cause, that instruction runs again. A page fault works this way. A **trap** is reported AFTER the instruction completed. The breakpoint instruction **int3** works this way. An **abort** is a serious error, such as a machine check, after which the program cannot continue at all.',
      'The word "trap" is also used loosely. Many books say a program "traps into the kernel" for any synchronous entry, including system calls, and Linux keeps most of its x86 exception handlers in a file called traps.c. When you read "trap", check which meaning is meant. The precise one is "reported after the instruction".',
      'The program checks the precise meaning on real hardware. A child process installs a handler for SIGTRAP and records the two addresses around an int3 instruction. It executes the int3 and reads the saved RIP that the kernel hands to the signal handler.',
    ],
    terms: [
      { term: 'Fault', meaning: 'Exception whose saved RIP points at the faulting instruction, so it can be retried (page fault, general protection).' },
      { term: 'Trap', meaning: 'Exception reported after the instruction, saved RIP = next instruction (int3 breakpoint). Loosely: any deliberate entry into the kernel.' },
      { term: 'Abort', meaning: 'Unrecoverable exception (machine check, double fault): the program cannot continue.' },
      { term: 'int3', meaning: 'The one-byte (0xCC) x86 breakpoint instruction. It raises exception 3, which becomes SIGTRAP.' },
      { term: 'Saved RIP', meaning: 'The instruction address the CPU will return to; a signal handler can read it from its ucontext_t argument.' },
    ],
    lab: { id: 'm8-trap', props: { scenario: 'trap', choices: ['trap', 'fault', 'syscall', 'irq'] }, caption: 'Compare the saved RIP of the int3 trap (next instruction) with the page fault (same instruction, retried), then with a system call and a timer interrupt.' },
    program: { realOnly: true, code: "#define _GNU_SOURCE\n#include <signal.h>\n#include <stdio.h>\n#include <ucontext.h>\n#include <unistd.h>\n#include <sys/wait.h>\n\nstatic long saved_rip;                   // where the CPU will resume after the handler\n\nstatic void on_trap(int sig, siginfo_t *si, void *ctx) {\n    (void)sig; (void)si;\n    saved_rip = ((ucontext_t *)ctx)->uc_mcontext.gregs[REG_RIP];\n}\n\nint main(void) {\n    pid_t child = fork();\n    if (child == 0) {                    // the child runs the breakpoint instruction\n        struct sigaction sa = { .sa_sigaction = on_trap, .sa_flags = SA_SIGINFO };\n        sigaction(SIGTRAP, &sa, NULL);\n        long at, after;\n        __asm__ volatile(\"lea 1f(%%rip), %0\\n\\tlea 2f(%%rip), %1\\n1:\\tint3\\n2:\" : \"=r\"(at), \"=r\"(after));\n        _exit(saved_rip == after ? 1 : saved_rip == at ? 2 : 3);\n    }\n    int status;\n    waitpid(child, &status, 0);\n    printf(\"saved RIP points after int3 (a trap): %s\\n\", WEXITSTATUS(status) == 1 ? \"yes\" : \"no\");\n    printf(\"saved RIP points at int3 itself: %s\\n\", WEXITSTATUS(status) == 2 ? \"yes\" : \"no\");\n    return 0;\n}\n", note: 'Runs for real. The asm statement stores the address of the int3 in at and the address just after it in after, then executes int3. The kernel turns exception 3 into SIGTRAP and runs on_trap(), which copies the saved RIP from the signal context. The child reports the comparison through its exit status, because only the parent prints. Result: the saved RIP is the address after int3, as a trap requires.' },
    internals: [
      '**Trap.** strace on gcc 13.3, x86-64 Ubuntu shows `--- SIGTRAP {si_signo=SIGTRAP, si_code=SI_KERNEL, si_addr=NULL} ---` for the child, and then a normal exit with status 1. The handler returned, and execution continued at the saved RIP, after int3. objdump -d shows the instruction as the single byte `cc`.',
      '**Breakpoint.** This is how debuggers set breakpoints. gdb writes 0xCC over the first byte of an instruction; when the CPU reaches it, the trap stops the program and the saved RIP is one byte too far. gdb subtracts 1, puts the original byte back, and lets the instruction run when you continue. Because the program is traced, gdb is notified through ptrace instead of the program receiving SIGTRAP.',
      '**Retry (optional).** A fault is retried, so a handler that returns without fixing the cause gets the same exception again. A SIGSEGV or SIGILL handler that simply returns would loop forever on the same instruction. This is the practical difference between the two kinds.',
    ],
    experiments: [
      'Example 1: a page fault on a not-yet-loaded page is a fault. The saved RIP points at the load or store instruction; the kernel maps the page and the instruction runs again.',
      'Example 2: int3 at address X is a trap. The saved RIP is X + 1, the instruction after it, because int3 is one byte long.',
      'Example 3: a machine check (hardware error) is an abort. There is no reliable instruction to return to, and Linux usually kills the affected process or panics.',
      'Remove the sigaction() call. The child is now killed by SIGTRAP, its exit status is not 1, and both lines print "no".',
    ],
    debug: {
      brief: 'A student installs a SIGSEGV handler that only prints "caught" and returns, then dereferences a pointer to an unmapped address. "caught" is printed again and again, forever.',
      hint: 'Is a page fault a fault or a trap? Where does execution continue when the handler returns?',
      rootCause: 'A page fault is a fault: the saved RIP points at the faulting instruction. When the handler returns, the same instruction runs again, faults again, and the handler runs again. (Dereferencing such a pointer is also undefined behaviour in C.)',
      fix: 'Do not return to the faulting instruction: end the process in the handler with _exit(), or jump out with siglongjmp() to a point set earlier, or fix the cause (for example map the page with mmap()) before returning.',
    },
    quiz: [
      { q: 'After the int3 instruction raises exception 3, where does the saved instruction pointer point?', options: ['At the int3 instruction', 'At the instruction after int3', 'At address 0', 'At the kernel entry point'], answer: 1, explain: 'int3 is a trap: reported after the instruction.' },
      { q: 'After a page fault, where does the saved instruction pointer point?', options: ['At the faulting instruction, so it can be retried', 'At the next instruction', 'At the page table', 'Nowhere: the process always dies'], answer: 0, explain: 'A page fault is a fault: once the page is mapped, the same instruction runs again.' },
      { q: 'Which kind of exception is a machine check?', options: ['Abort', 'Fault', 'Trap', 'Interrupt'], answer: 0, explain: 'An abort: the program cannot continue reliably.' },
      { q: 'What does the program print?', options: ['after int3 (a trap): yes, and at int3 itself: no', 'after int3 (a trap): no, and at int3 itself: yes', 'yes and yes', 'no and no'], answer: 0, explain: 'The saved RIP equals the address after int3, not the address of int3.' },
    ],
    practical: { task: 'gdb put a breakpoint (0xCC) on the instruction at address 0x1000. When it hits, what address is the saved RIP? (hex)', accept: ['0x1001', '1001'], hint: 'int3 is a trap and is one byte long.', explain: 'The saved RIP points after the one-byte int3: 0x1001. gdb subtracts 1 to find the breakpoint.' },
    revisitedIn: ['m8-paging', 'm8-vm'],
  }),
];
