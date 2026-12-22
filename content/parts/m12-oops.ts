import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 12, status: 'ready' });

// m12-oops split into two parts: Oops -> Panic. Programs are user-space models; no kernel code runs.
// Kernel facts checked against mainline source v6.6 (arch/x86/kernel/dumpstack.c, arch/x86/mm/fault.c,
// kernel/panic.c, lib/dump_stack.c, Documentation/admin-guide/tainted-kernels.rst), v6.12 and v7.0 where
// stated, and the Linux 7.0 headers (include/linux/panic.h).
export const parts: Lesson[] = [
  L({
    id: 'm12-oops.1', title: 'Oops: reading the report',
    summary: 'When kernel code faults, the kernel prints an Oops report, kills the running task and carries on. Each line of the report answers one question.',
    prerequisites: ['m12-deferred', 'm3-ub'],
    intro: [
      "A user program that follows a NULL pointer is killed, and everything else carries on. When **kernel** code does the same, there is nobody above it to clean up. The kernel prints an **Oops**: a crash report with the reason, the task, the CPU registers and a backtrace. **The task dies; the kernel keeps running, but can no longer be fully trusted.** Locks the dead task held stay held, and data it was updating may be half-written.",
      "Kernel code can also report trouble on purpose. **WARN_ON** (`WARN_ON(cond)`) prints a warning with a backtrace when cond is true, then **continues**. It marks something that should never happen but can be survived. **BUG() / BUG_ON()** deliberately cause an Oops. An Oops also comes from a fault the kernel cannot handle, such as a bad pointer.",
      "Here is the start of a real Oops, quoted in the kernel's own documentation (Documentation/admin-guide/tainted-kernels.rst, as found in the Linux 6.6 tree). It came from a 4.20 kernel in a KVM virtual machine, where `insmod` loaded a module whose init function wrote through a NULL pointer:\n```\nBUG: unable to handle kernel NULL pointer dereference at 0000000000000000\nOops: 0002 [#1] SMP PTI\nCPU: 0 PID: 4424 Comm: insmod Tainted: P        W  O      4.20.0-0.rc6.fc30 #1\nHardware name: Red Hat KVM, BIOS 0.5.1 01/01/2011\nRIP: 0010:my_oops_init+0x13/0x1000 [kpanic]\n[...]\n```",
      "Read it one line at a time. **BUG:** says why: a NULL pointer, address 0. **Oops: 0002** is the CPU's **page-fault error code**. **[#1]** means this is the first Oops since boot. The words after it (SMP, PTI) are build and boot options. **CPU / PID / Comm** name the CPU and the task that were running (here insmod), followed by the **taint** letters (m12-oops.2). **RIP** is where the CPU was executing: `function+offset/length [module]`. The `[...]` hides the register dump and the **Call Trace**, the chain of calls that led here, newest first.",
    ],
    terms: [
      { term: 'Oops', meaning: 'The kernel\'s report of an error it cannot recover from in the current task. The task is killed; the kernel continues.' },
      { term: 'WARN_ON', meaning: 'Prints a warning and a backtrace if a condition is true, then continues.' },
      { term: 'BUG() / BUG_ON()', meaning: 'Deliberately trigger an Oops on an impossible condition. New code should WARN and recover instead.' },
      { term: 'RIP', meaning: 'The x86-64 instruction pointer: the address of the instruction the CPU was executing.' },
      { term: 'Call Trace', meaning: 'The chain of calls on the kernel stack at the time of the Oops, newest first.' },
      { term: 'Page-fault error code', meaning: 'Bits the CPU reports with a page fault: bit 0 = page present, bit 1 = write, bit 2 = user mode.' },
    ],
    lab: { id: 'm12-kcode', props: { listings: ['buggy'], title: 'A module that crashes the kernel', objective: 'Step through buggy.c and see which line produces a WARNING and which one an Oops, and why.' }, caption: 'Kernel code, compile-checked against the Linux 7.0 headers. Never load it outside a throwaway VM.' },
    program: { code: "#include <stdio.h>\n\n// Split the RIP symbol of a real Oops (quoted in the kernel's\n// Documentation/admin-guide/tainted-kernels.rst) into its parts.\nstatic unsigned hex_at(const char *s, int *i) {\n    unsigned v = 0;\n    *i += 2;                                   // skip \"0x\"\n    while ((s[*i] >= '0' && s[*i] <= '9') || (s[*i] >= 'a' && s[*i] <= 'f')) {\n        char c = s[*i];\n        v = v * 16 + (unsigned)(c <= '9' ? c - '0' : c - 'a' + 10);\n        *i += 1;\n    }\n    return v;\n}\n\nint main(void) {\n    const char *rip = \"my_oops_init+0x13/0x1000\";\n    int i = 0;\n    printf(\"function: \");\n    while (rip[i] != '+')\n        putchar(rip[i++]);\n    i++;                                       // skip '+'\n    unsigned off = hex_at(rip, &i);\n    i++;                                       // skip '/'\n    unsigned len = hex_at(rip, &i);\n    printf(\"\\noffset:   %u bytes from the start\\nlength:   %u bytes\\n\", off, len);\n    return 0;\n}\n", note: 'Takes the RIP symbol from the real Oops above and splits it. Step the loop that copies characters up to the +, then watch hex_at turn "0x13" into 19 and "0x1000" into 4096. The fault was 19 bytes into a function that is 4096 bytes long.' },
    internals: [
      "**Fault.** A NULL dereference in the kernel is a page fault at a kernel instruction. The x86 fault handler first looks the instruction up in the **exception table**, the mechanism that lets copy_to_user recover (m12-uaccess). With no entry, it prints the BUG: line and calls the die path.",
      "**Report.** The die path prints the Oops header, the registers (`show_regs`) and the Call Trace. In Linux 6.6 the header comes from `__die_header()` in arch/x86/kernel/dumpstack.c with the format `\"%s: %04lx [#%d]%s%s%s%s%s\"`: the word Oops, the error code, the Oops counter, then PREEMPT, SMP, DEBUG_PAGEALLOC, KASAN and PTI or NOPTI when they apply.",
      "**Decode.** Error code 0002 has only bit 1 set: a **write**, to a page that was **not present** (bit 0 clear), in **kernel mode** (bit 2 clear). 0000 would be a read. `RIP: 0010:` starts with the code segment selector; 0x10 is the kernel's code segment on x86-64. After the function name come the offset of the faulting instruction inside the function and the function's length.",
      "**Locate.** With the module built with debug info, the kernel tree's `scripts/faddr2line kpanic.ko my_oops_init+0x13` turns that into a file and line. `scripts/decode_stacktrace.sh` decodes a whole trace.",
      "**Versions.** Details (optional): the exact wording depends on the kernel version. In 6.6 (arch/x86/mm/fault.c) the first line is `BUG: kernel NULL pointer dereference, address: 0000000000000000` (or `BUG: unable to handle page fault for address: …` for other addresses), followed by `#PF: supervisor write access in kernel mode` and `#PF: error_code(0x0002) - not-present page`. From 6.12 (also in 7.0) `__die_header()` prefixes the line, so a page fault prints `Oops: Oops: 0002 [#1] …`, and the CPU line becomes `CPU: n UID: u PID: p Comm: …` (lib/dump_stack.c).",
    ],
    experiments: [
      "Example 1: `RIP: 0010:my_oops_init+0x13/0x1000 [kpanic]` reads as: the CPU was in function my_oops_init of module kpanic, 0x13 = 19 bytes from its start. The function is 0x1000 = 4096 bytes long. The offset is a byte position in machine code, not a source line number.",
      "Example 2: `Oops: 0002 [#1]` versus `Oops: 0000 [#1]`. Both are kernel-mode page faults on a page that is not present (bits 0 and 2 clear). 0002 has bit 1 set, so the faulting instruction was a write (`state->irq = 5`). 0000 is a read (`x = state->irq`).",
      "Example 3: buggy.c in the lab runs `WARN_ON(!state);` and then `state->irq = 5;`. With state NULL, the first line prints a WARNING with a backtrace and execution continues. The second line faults and produces the Oops. The WARN is a report; the Oops is a crash of the task.",
      "Change rip in the program to `\"module_put+0x57/0x70\"` (from a WARNING quoted in Documentation/admin-guide/bug-hunting.rst). Predict the offset and length, then run it.",
    ],
    debug: {
      brief: "The user-space twin of buggy.c: a static pointer to a device state struct is never allocated, and setup code writes `s->irq = 5` through it. Run it: in user space the process is killed with SIGSEGV. What would the same line do inside a module's init function?",
      code: "#include <stdio.h>\n\n// The user-space twin of buggy.c: a pointer to the device state is never\n// allocated, and the setup code writes through it.\nstruct dev_state { int irq; char name[16]; };\n\nstatic struct dev_state *state;               // static: starts as NULL\n\nstatic void setup_irq(struct dev_state *s, int irq) {\n    s->irq = irq;\n}\n\nint main(void) {\n    printf(\"setting up the device\\n\");\n    setup_irq(state, 5);\n    printf(\"irq is %d\\n\", state->irq);\n    return 0;\n}\n",
      hint: "What is the value of `state`, and what address does `s->irq` refer to?",
      rootCause: "`state` is a static pointer, so it starts as NULL, and nothing allocates the object. `s->irq` is at address 0 + the offset of irq (0). C calls this undefined behaviour; on x86-64 Linux at -O0 the store reaches the CPU, page 0 is never mapped, and the process gets SIGSEGV. In a module the same write is a kernel page fault: an Oops with `Oops: 0002`, insmod is killed, and the module is left half-initialised.",
      fix: "Allocate before use and check the result. In the kernel: `state = kzalloc(sizeof(*state), GFP_KERNEL); if (!state) return -ENOMEM;`. For a NULL that \"cannot happen\", report it and recover: `if (WARN_ON(!state)) return -EINVAL;`.",
    },
    quiz: [
      { q: "The report says `RIP: 0010:buggy_init+0x15/0x30 [buggy]`. What is 0x15?", options: ["The byte offset of the faulting instruction inside buggy_init", "The source line number", "The length of buggy_init", "The page-fault error code"], answer: 0, explain: "The format is function+offset/length: the fault was 0x15 = 21 bytes into a function that is 0x30 = 48 bytes long." },
      { q: "An Oops header reads `Oops: 0000 [#1] SMP PTI`. What kind of access faulted?", options: ["A read in kernel mode of a page that was not present", "A write in kernel mode", "A read from user mode", "An instruction that does not exist"], answer: 0, explain: "Error code 0: bit 0 clear (not present), bit 1 clear (read), bit 2 clear (kernel mode)." },
      { q: "`WARN_ON(!state)` fires because state is NULL. What happens next?", options: ["A warning and backtrace are printed, and execution continues with the next line", "The task is killed", "The machine panics", "The module is unloaded"], answer: 0, explain: "WARN_ON only reports. Whatever the next line does with state still happens; in buggy.c it is the write that causes the Oops." },
      { q: "In `Oops: 0002 [#1]`, what does [#1] tell you?", options: ["This is the first Oops since boot", "It happened on CPU 1", "The task's PID is 1", "One module is loaded"], answer: 0, explain: "It is the die counter. Later Oopses are often consequences of the first, so read [#1] first." },
    ],
    practical: { task: "Convert the offset in `RIP: 0010:my_oops_init+0x13/0x1000 [kpanic]` to decimal. How many bytes into my_oops_init did the fault happen?", accept: ['19', '19 bytes'], hint: "0x13 = 1 × 16 + 3.", explain: "0x13 = 19: the faulting instruction starts 19 bytes after the start of my_oops_init." },
  }),

  L({
    id: 'm12-oops.2', title: 'Panic',
    summary: 'After an Oops the kernel either kills the task and runs on, tainted, or panics and stops the whole system. Interrupt context and panic_on_oops decide which.',
    prerequisites: ['m12-oops.1'],
    intro: [
      "A **panic** stops the whole system. The kernel prints `Kernel panic - not syncing:` and a reason, stops the other CPUs, then either waits forever or reboots. Nothing is written back to disk first: that is what \"not syncing\" means. How long it waits is the panic timeout, the sysctl **kernel.panic**.",
      "After printing an Oops, the kernel picks one of two outcomes. **In interrupt context there is no task to kill, so it panics**, with `Fatal exception in interrupt`. If the sysctl **panic_on_oops** is 1, it panics with `Fatal exception`. Otherwise it kills the current task and keeps running. Servers often set panic_on_oops=1, so a damaged kernel reboots instead of running on with corrupted state. On the course machine (Ubuntu, Linux 7.0) `/proc/sys/kernel/panic_on_oops` reads 0. With **kdump** set up, a crash boots a second kernel that saves the memory of the first.",
      "Either way, the kernel records what happened in its **taint** mask: one bit per kind of event that makes later bug reports less trustworthy. An Oops sets bit 7, letter **D**. Others include P (proprietary module), W (a WARN fired), O (out-of-tree module) and E (unsigned module). `/proc/sys/kernel/tainted` shows the mask as a number; the `Tainted:` field of an Oops shows it as letters. Taint stays set until the next boot.",
    ],
    terms: [
      { term: 'Panic', meaning: 'A fatal error: the kernel stops the system, and optionally reboots after a timeout.' },
      { term: 'panic_on_oops', meaning: 'A sysctl (/proc/sys/kernel/panic_on_oops): if 1, every Oops becomes a panic.' },
      { term: 'kernel.panic', meaning: 'The panic timeout in seconds (/proc/sys/kernel/panic): 0 waits forever, positive reboots after that many seconds, negative reboots at once.' },
      { term: 'Taint', meaning: 'A bit mask of events that make the kernel\'s state or bug reports less trustworthy, shown as letters in reports.' },
      { term: 'kdump', meaning: 'Boots a second, pre-loaded kernel after a crash to save the crashed kernel\'s memory for analysis.' },
    ],
    program: { code: "#include <stdio.h>\n\n// A user-space model of the decision oops_end() makes once an Oops report\n// is printed (arch/x86/kernel/dumpstack.c, Linux 6.6). Each call is a\n// separate what-if: a real panic never returns.\nstatic unsigned long tainted = 1UL << 12;      // O: an out-of-tree module is loaded\n\nstatic void oops_end(int in_interrupt, int panic_on_oops) {\n    tainted |= 1UL << 7;                       // add_taint(TAINT_DIE): letter D\n    if (in_interrupt)\n        printf(\"Kernel panic - not syncing: Fatal exception in interrupt\\n\");\n    else if (panic_on_oops)\n        printf(\"Kernel panic - not syncing: Fatal exception\\n\");\n    else\n        printf(\"task killed, kernel keeps running\\n\");\n}\n\nint main(void) {\n    oops_end(0, 0);       // a module's init faults, panic_on_oops = 0\n    oops_end(0, 1);       // the same fault with panic_on_oops = 1\n    oops_end(1, 0);       // a fault inside an interrupt handler\n    printf(\"tainted = %lu (bits 7 and 12: D and O)\\n\", tainted);\n    return 0;\n}\n", note: 'A user-space model of oops_end(). Each call is a separate what-if (a real panic never returns). Step each call: the taint mask gains bit 7 (D) every time, and the two parameters decide between killing the task and a panic. The final mask is 4224 = 4096 (O) + 128 (D).' },
    internals: [
      "**Decide.** In Linux 6.6, `oops_end()` in arch/x86/kernel/dumpstack.c runs after the report is printed. It calls `add_taint(TAINT_DIE, …)`, then `if (in_interrupt()) panic(\"Fatal exception in interrupt\");`, then `if (panic_on_oops) panic(\"Fatal exception\");`. Otherwise it rewinds the stack and kills the task (`rewind_stack_and_make_dead`).",
      "**Crash kernel.** If a crash kernel is loaded with kexec (**kdump**), `crash_kexec()` is called first and boots it. The crashed kernel's memory can then be saved and examined with the `crash` tool.",
      "**Panic.** `panic()` in kernel/panic.c prints `Kernel panic - not syncing: <reason>` and stops the other CPUs. Then it reads the panic timeout (the `kernel.panic` sysctl). Above 0 it prints `Rebooting in N seconds..` and restarts after the delay. Below 0 it restarts at once. At 0 it prints `---[ end Kernel panic - not syncing: <reason> ]---` and stays there. The course machine reads 0 in /proc/sys/kernel/panic. A related sysctl, `panic_on_warn`, turns every WARN into a panic; it reads 0 there too.",
      "**Taint letters.** The `Tainted:` field in 6.6 is built by `print_tainted()`: one character per taint bit, in bit order, the letter if the bit is set and otherwise a space (bit 0 prints `G` when clear, for \"only GPL modules\"). So `Tainted: P        W  O` has bits 0, 9 and 12 set: mask 1 + 512 + 4096 = 4609, the example tainted-kernels.rst decodes. In 6.12 the report adds a second line that spells the flags out, such as `Tainted: [W]=WARN, [O]=OOT_MODULE`. The 7.0 headers (include/linux/panic.h) define 20 bits, 0 to 19.",
    ],
    experiments: [
      "Example 1: `oops_end(0, 0)`, with panic_on_oops = 0 in process context (insmod running a module's init), prints `task killed, kernel keeps running`. insmod dies; the system stays up with taint D set.",
      "Example 2: `oops_end(1, 0)` is the same fault inside an interrupt handler. No task owns the fault, so the model prints `Kernel panic - not syncing: Fatal exception in interrupt`, whatever panic_on_oops says.",
      "Example 3: decoding `/proc/sys/kernel/tainted` = 4609. 4609 = 4096 + 512 + 1: bit 12 (O, out-of-tree module), bit 9 (W, a WARN fired) and bit 0 (P, proprietary module). As letters in an Oops: `Tainted: P        W  O`.",
      "Change the start value of tainted in the program to `(1UL << 12) | (1UL << 13)`, an out-of-tree, unsigned module (O and E). Predict the final number, then run it.",
    ],
    debug: {
      brief: "This program should print the taint letters for the mask 512 (expected: `letters: W`), but it prints `letters:` with nothing after it. Run it.",
      code: "#include <stdio.h>\n\n// Should print the taint letters for a mask read from /proc/sys/kernel/tainted.\nint main(void) {\n    const char letters[] = \"PFSRMBUDAWCIOELKXTN\";   // bits 0..18\n    unsigned long tainted = 512;\n    printf(\"letters:\");\n    for (int bit = 0; bit < 19; bit++)\n        if (tainted & bit)\n            printf(\" %c\", letters[bit]);\n    printf(\"\\n\");\n    return 0;\n}\n",
      hint: "What does `tainted & bit` test when bit is 9? Write 9 and 512 in binary.",
      rootCause: "`tainted & bit` ANDs the mask with the bit **number** (0, 1, 2 … 18), not with a mask that has that bit set. 9 is binary 1001, and 512 is 1000000000: they share no 1 bits, and the same is true for every number from 0 to 18, so nothing is printed.",
      fix: "Test the bit itself: `if (tainted & (1UL << bit))`. Then 512 selects bit 9 and the program prints `letters: W`.",
    },
    quiz: [
      { q: "An Oops happens in insmod's init function. panic_on_oops is 0. What happens?", options: ["insmod's task is killed; the kernel keeps running with taint D, possibly with locks still held", "The machine reboots at once", "Nothing: the module is unloaded cleanly", "The kernel panics because modules are special"], answer: 0, explain: "In process context with panic_on_oops = 0, oops_end kills the current task and returns to running the rest of the system." },
      { q: "The same fault happens inside an interrupt handler, with panic_on_oops = 0. What happens?", options: ["Kernel panic: Fatal exception in interrupt", "The interrupted task is killed", "The interrupt is retried", "The kernel prints a WARNING and continues"], answer: 0, explain: "oops_end checks in_interrupt() before panic_on_oops: there is no task to kill, so the only safe choice is a panic." },
      { q: "/proc/sys/kernel/tainted reads 640. Which letters are set?", options: ["D and W", "P and W", "D only", "W and O"], answer: 0, explain: "640 = 512 + 128: bit 9 (W) and bit 7 (D). A WARN fired and an Oops happened." },
      { q: "/proc/sys/kernel/panic reads 10. What happens after a panic?", options: ["The machine reboots after 10 seconds", "The machine waits forever", "10 more Oopses are allowed", "The panic is retried 10 times"], answer: 0, explain: "A positive panic timeout means: print \"Rebooting in 10 seconds..\" and restart. 0 would wait forever; a negative value reboots at once." },
    ],
    practical: { task: "Which taint letter does every Oops set (bit 7)?", accept: ['d'], hint: "It stands for \"die\": TAINT_DIE.", explain: "D: oops_end() calls add_taint(TAINT_DIE, …), bit 7, value 128." },
  }),
];
