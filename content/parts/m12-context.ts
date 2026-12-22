import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 12, status: 'ready' });

// m12-context split into 2 one-idea lessons: process context, interrupt context. Every program is a
// user-space MODEL of preempt_count that runs in the simulator. The bit layout and the in_task()/in_interrupt()
// definitions were checked against include/linux/preempt.h in Linux 6.1 (unchanged in the 7.0 headers).
export const parts: Lesson[] = [
  L({
    id: 'm12-context.1', title: 'Process context',
    summary: 'Kernel code running on behalf of a task, such as a system call or a kernel thread, is in process context. There it may sleep, as long as it holds no spinlock.',
    prerequisites: ['m12-locking', 'm1-bitmask'],
    intro: [
      "When a program calls `read()`, the kernel runs the driver's read function **on behalf of that program**. This is **process context**. The code runs on the calling task's kernel stack, and the kernel pointer **current** points to that task's `struct task_struct`. Kernel threads run in process context too.",
      "Process context has one key property: the code may **sleep**. Sleeping is like a waiter stepping aside: when the code has to wait (for a mutex, a disk, memory to be reclaimed), the scheduler marks the task as sleeping, runs other tasks on the CPU, and resumes the task later at the same point. Functions that may sleep include `mutex_lock`, `msleep`, `kmalloc(size, GFP_KERNEL)`, and `copy_to_user` / `copy_from_user` (they may take a page fault that has to read the user's page from disk).",
      "There is one exception, which you met with spinlocks. While code holds a spinlock, preemption is off and it must not sleep, even in process context. The kernel tracks this in **preempt_count**, a per-CPU counter: spin_lock adds 1, spin_unlock subtracts 1. **Code may sleep only when preempt_count is 0.** Code where sleeping is forbidden is in **atomic context**.",
    ],
    terms: [
      { term: 'Process context', meaning: 'Kernel code running on behalf of a task: system calls, kernel threads. May sleep if no spinlock is held.' },
      { term: 'current', meaning: 'Pointer to the task_struct of the task running on this CPU; meaningful only in process context.' },
      { term: 'Sleep', meaning: 'Give up the CPU until something wakes the task; the scheduler runs other tasks meanwhile.' },
      { term: 'preempt_count', meaning: 'Per-CPU counter the kernel checks before sleeping; spinlocks raise it, and it must be 0 to sleep.' },
      { term: 'Atomic context', meaning: 'Any situation where sleeping is forbidden, such as holding a spinlock.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL of process context: a system call runs for the task that made it\n// (\"current\") and may sleep, unless preemption is off (preempt_count != 0).\nunsigned preempt_count = 0;\nconst char *current = \"cat\";                   // the task that called read()\n\nvoid may_sleep(const char *what) {\n    if (preempt_count != 0)\n        printf(\"  %-22s BUG: scheduling while atomic (preempt_count=%u)\\n\", what, preempt_count);\n    else\n        printf(\"  %-22s allowed: %s may sleep here\\n\", what, current);\n}\n\nint main(void) {\n    printf(\"read() system call made by %s:\\n\", current);\n    may_sleep(\"mutex_lock\");\n    may_sleep(\"copy_to_user\");\n    preempt_count += 1;                        // spin_lock(): preemption off\n    may_sleep(\"msleep under spinlock\");\n    preempt_count -= 1;                        // spin_unlock()\n    may_sleep(\"kmalloc(GFP_KERNEL)\");\n    return 0;\n}\n", note: 'A MODEL of a read() system call. `current` names the calling task and preempt_count starts at 0. Each call to may_sleep stands for a kernel function that may sleep: watch them all be allowed, except the one made while the spinlock raised preempt_count to 1.' },
    internals: [
      "**Keep the stack.** Each task has its own kernel stack (16 KiB on x86-64 without KASAN). When a task in process context sleeps, its kernel stack keeps the half-finished function calls, so the scheduler can resume it later exactly where it stopped. That is what makes sleeping possible: there is a task to put to sleep and a stack to keep its state.",
      "**Check.** schedule() checks preempt_count before switching away from a task. If a task tries to sleep while it is non-zero, the kernel prints `BUG: scheduling while atomic` with a backtrace. A stricter check, `might_sleep()`, sits at the top of functions that can sleep. With CONFIG_DEBUG_ATOMIC_SLEEP (not set on Ubuntu's 7.0 kernel) it reports the bug even when this particular call did not have to wait.",
      "**Use current.** Only in process context does `current` belong to the code that is running. So copy_to_user and copy_from_user, which access the current task's memory, are allowed only in process context.",
    ],
    experiments: [
      "Example 1: the program as given. mutex_lock, copy_to_user and kmalloc(GFP_KERNEL) all print `allowed`, because preempt_count is 0 in the system call. Only `msleep under spinlock` prints the BUG, with preempt_count=1.",
      "Example 2: add a second `preempt_count += 1;` before the msleep line (two spinlocks held, nested) and a matching `preempt_count -= 1;` after it. The BUG line now shows preempt_count=2. The counter counts nesting, and sleeping is allowed again only when it is back to 0.",
      "Example 3: move `may_sleep(\"kmalloc(GFP_KERNEL)\");` up between the spin_lock and spin_unlock lines. It now prints the BUG too. Inside a spinlock, allocate with GFP_ATOMIC (which never sleeps, but fails more easily), or allocate before taking the lock.",
    ],
    debug: {
      brief: "A model of a driver's write(): it takes buf_lock (a spinlock) and then copies the user's data with copy_from_user. It worked in every test, but on a busy machine the log shows `BUG: scheduling while atomic`. Run the model, where the user's buffer has been swapped out.",
      code: "#include <stdio.h>\n\n// MODEL of a driver's write(): it copies the user's data while holding a spinlock.\n// copy_from_user may sleep if the user page is not in memory (a page fault).\nunsigned preempt_count;\nint page_in_memory = 0;                        // the user's buffer was swapped out\n\nvoid copy_from_user_model(void) {\n    if (!page_in_memory) {                     // page fault: read the page back from disk\n        if (preempt_count != 0)\n            printf(\"BUG: scheduling while atomic (preempt_count=%u)\\n\", preempt_count);\n        printf(\"copy_from_user: slept while the page was read in\\n\");\n    }\n    printf(\"copy_from_user: 16 bytes copied\\n\");\n}\n\nint main(void) {\n    preempt_count++;                           // spin_lock(&buf_lock)\n    copy_from_user_model();\n    preempt_count--;                           // spin_unlock(&buf_lock)\n    return 0;\n}\n",
      hint: "What may copy_from_user have to do when the user's page is not in memory, and what is preempt_count at that moment?",
      rootCause: "copy_from_user may take a page fault and sleep while the page is read back from disk. The call is made while holding a spinlock, so preempt_count is 1 and schedule() reports the bug. In tests the page was always in memory, so the copy never slept and the bug stayed hidden.",
      fix: "Copy into a local or preallocated buffer before taking the spinlock, then take the lock only to move the data into the shared structure. Alternatively protect the data with a mutex, under which sleeping is allowed.",
    },
    quiz: [
      { q: "A driver's read() function runs because a program called read(). Which context is it in?", options: ["Process context", "Hard interrupt context", "Softirq context", "NMI context"], answer: 0, explain: "It runs on behalf of the calling task; current points to that task." },
      { q: "In process context with no lock held, may the code call mutex_lock?", options: ["Yes", "No, never", "Only with interrupts off", "Only in kernel threads"], answer: 0, explain: "Process context with preempt_count 0 may sleep, so sleeping locks are fine." },
      { q: "Process context, holding one spinlock: what is preempt_count, and may the code sleep?", options: ["0, yes", "1, no", "1, yes", "0x100, no"], answer: 1, explain: "spin_lock adds 1 to preempt_count (non-RT kernels); sleeping needs it to be 0." },
      { q: "Why may copy_from_user sleep?", options: ["It always calls msleep", "It may take a page fault that has to read the user page in", "It takes a mutex", "It never sleeps"], answer: 1, explain: "If the user's page is not in memory, the fault handler reads it from disk or swap, which sleeps." },
    ],
    practical: { task: "In the program, the spinlock is taken twice (nested) before msleep. What preempt_count does the BUG line print?", accept: ['2'], hint: "Each spin_lock adds 1.", explain: "Two nested spinlocks: 1 + 1 = 2. It must drop back to 0 before sleeping is allowed." },
  }),

  L({
    id: 'm12-context.2', title: 'Interrupt context',
    summary: 'Interrupt handlers (hardirq) and softirqs run in interrupt context. There is no task to put to sleep, so no mutex_lock, no GFP_KERNEL, no copy_from_user.',
    prerequisites: ['m12-context.1'],
    intro: [
      "When a device raises an interrupt, the CPU stops whatever it was running and executes the driver's **interrupt handler**. This is **hardirq context**, the **top half**. The handler does not run for any task. It borrows the CPU from whatever it interrupted, so there is no task of its own to put to sleep. It must be short: acknowledge the device, grab the data, leave the rest for later. The split is called **top half / bottom half**.",
      "That deferred rest, the **bottom half**, often runs as a **softirq**. Network receive processing (NET_RX), timer callbacks and RCU callbacks run as softirqs, with interrupts enabled but still not on behalf of any task. Hardirq and softirq together are **interrupt context**. **In interrupt context you may not sleep.** So no `mutex_lock`, no `msleep`, no `kmalloc(size, GFP_KERNEL)` (use **GFP_ATOMIC**), and no `copy_from_user` / `copy_to_user` (`current` is just whatever task happened to be interrupted). Spinlocks are fine, because they never sleep.",
      "The kernel knows where it is from preempt_count, which has separate bit fields (include/linux/preempt.h): bits 0–7 count disabled preemption (spinlocks), bits 8–15 softirq, bits 16–19 hardirq, bits 20–23 **NMI** (non-maskable interrupt). Entering a hardirq adds 0x10000; running softirqs adds 0x100. `in_task()` is true when no NMI, hardirq or softirq is being served. `in_hardirq()` and `in_serving_softirq()` test one field each. `in_interrupt()` is true if any of the NMI, hardirq or softirq fields is non-zero.",
    ],
    terms: [
      { term: 'Hardirq context', meaning: 'Running an interrupt handler (top half), triggered by hardware. Must not sleep.' },
      { term: 'Softirq', meaning: 'Deferred interrupt work (network RX, timers, RCU callbacks) run with interrupts enabled, still in interrupt context.' },
      { term: 'Interrupt context', meaning: 'Hardirq or softirq context: no task of its own, sleeping forbidden.' },
      { term: 'Top half / bottom half', meaning: 'The quick part of interrupt handling done in the handler / the deferred rest.' },
      { term: 'GFP_ATOMIC', meaning: 'Allocation flag that never sleeps; for atomic context. It can fail when memory is short.' },
      { term: 'NMI', meaning: 'Non-maskable interrupt: cannot be disabled; used for watchdogs and profiling.' },
    ],
    lab: { id: 'm12-ctxrules', props: { first: 'rules', listing: 'context' }, caption: 'Choose where the code runs and what it holds. Every common kernel call is marked allowed or not, with the reason.' },
    program: { code: "#include <stdio.h>\n\n// MODEL of preempt_count with the layout of include/linux/preempt.h (Linux 6.1):\n// bits 0-7 preemption off, 8-15 softirq, 16-19 hardirq, 20-23 NMI.\n#define SOFTIRQ_OFFSET 0x100u\n#define HARDIRQ_OFFSET 0x10000u\n#define SOFTIRQ_MASK   0xff00u\n#define HARDIRQ_MASK   0xf0000u\n#define NMI_MASK       0xf00000u\nunsigned pc;                                   // preempt_count of this CPU\n\nint in_interrupt(void) { return (pc & (NMI_MASK | HARDIRQ_MASK | SOFTIRQ_MASK)) != 0; }\nint in_task(void) { return (pc & (NMI_MASK | HARDIRQ_MASK | SOFTIRQ_OFFSET)) == 0; }\nvoid show(const char *where) {\n    printf(\"%-18s preempt_count=0x%05x in_task=%d in_interrupt=%d\\n\", where, pc, in_task(), in_interrupt());\n}\n\nint main(void) {\n    show(\"system call\");\n    pc += HARDIRQ_OFFSET; show(\"hardirq handler\");    // irq_enter()\n    pc += 1;              show(\"  + spin_lock\");\n    pc -= 1;\n    pc -= HARDIRQ_OFFSET;                             // irq_exit()\n    pc += SOFTIRQ_OFFSET; show(\"softirq NET_RX\");\n    pc -= SOFTIRQ_OFFSET; show(\"back in the task\");\n    return 0;\n}\n", note: 'A MODEL of preempt_count with the real bit layout and the 6.1 definitions of in_task() and in_interrupt(). Watch the counter as the CPU enters a hard interrupt, takes a spinlock inside it, and later runs a softirq, and see that in_task() is 1 only in the system call.' },
    internals: [
      "**Stacks.** On x86-64, hard interrupts run on a separate per-CPU interrupt stack, not on the interrupted task's stack.",
      "**Softirqs.** They run either right after a hard interrupt returns, or in a per-CPU kernel thread called `ksoftirqd/N` when there is too much work. Even when run by ksoftirqd they are softirq context: in_serving_softirq() is true and they must not sleep.",
      "**Which test.** Details (optional): in the 6.1 source, in_interrupt() is also true when softirqs are merely disabled with local_bh_disable() (that adds 0x200 to the softirq field). The header marks in_interrupt(), in_irq() and in_softirq() as deprecated for new code. Use in_task(), in_hardirq() or in_serving_softirq(), which say precisely what they test.",
      "**Threaded handlers.** **Threaded interrupt handlers** (`request_threaded_irq`) split a handler in two. A short primary handler in hardirq context silences the device. A thread function then runs in a kernel thread, in process context, where it may sleep (for example to talk to a device over I2C). Most drivers should not need in_interrupt() at all: they know statically which context each function runs in.",
    ],
    experiments: [
      "Example 1: the program as given. In the hardirq handler preempt_count is 0x10000 (one hardirq level) and in_task is 0. Taking a spinlock inside it adds 1, giving 0x10001.",
      "Example 2: the softirq line shows 0x00100. Bit 8 is set, so in_task() is 0 and in_interrupt() is 1, even though interrupts are enabled while softirqs run. A timer callback sees exactly this value.",
      "Example 3: add `pc += 0x200; show(\"bh disabled\"); pc -= 0x200;` before the last show (0x200 is what local_bh_disable adds). It prints `in_task=1 in_interrupt=1`. The code is a task that has only disabled softirqs, which in_interrupt() counts but in_task() does not. That is why the kernel prefers in_task() and in_serving_softirq().",
    ],
    debug: {
      brief: "A model of a NIC interrupt handler that protects its statistics with a mutex. On a debug kernel every interrupt logs a BUG report. Run the model.",
      code: "#include <stdio.h>\n\n// MODEL of a NIC interrupt handler that updates statistics under a mutex.\n#define HARDIRQ_OFFSET 0x10000u\nunsigned preempt_count;\n\nvoid mutex_lock_model(void) {\n    if (preempt_count != 0)                    // might_sleep() at the top of mutex_lock\n        printf(\"BUG: sleeping function called from invalid context (preempt_count=0x%x)\\n\", preempt_count);\n    printf(\"stats mutex taken\\n\");\n}\n\nvoid nic_irq(void) {\n    mutex_lock_model();                        // BUG: mutex_lock in hardirq context\n    printf(\"rx counter updated\\n\");\n}\n\nint main(void) {\n    preempt_count += HARDIRQ_OFFSET;           // the CPU enters the interrupt handler\n    nic_irq();\n    preempt_count -= HARDIRQ_OFFSET;\n    return 0;\n}\n",
      hint: "What is preempt_count while the handler runs, and what does mutex_lock check first?",
      rootCause: "The handler runs in hardirq context (preempt_count 0x10000). mutex_lock may sleep, and might_sleep() at its top reports `sleeping function called from invalid context`. If the mutex were held, the handler would try to sleep with no task of its own: `scheduling while atomic`.",
      fix: "Protect data shared with an interrupt handler with a spinlock: plain spin_lock in the handler, spin_lock_irqsave in process-context code. If the handler really needs to sleep, use a threaded interrupt handler and do that part in its thread function.",
    },
    quiz: [
      { q: "preempt_count is 0x100. Where is the code running?", options: ["Process context, one spinlock held", "Softirq context", "Hard interrupt handler", "NMI"], answer: 1, explain: "0x100 is the softirq offset (bit 8); no spinlock is held." },
      { q: "Which of these may an interrupt handler call?", options: ["mutex_lock", "kmalloc(64, GFP_ATOMIC)", "copy_from_user", "msleep(1)"], answer: 1, explain: "GFP_ATOMIC never sleeps. The other three may sleep (or, for copy_from_user, act on whatever task was interrupted)." },
      { q: "Is sleeping allowed in the thread function of a threaded IRQ handler?", options: ["No, it is still an interrupt", "Yes: it runs in a kernel thread, process context", "Only for less than 1 ms", "Only with spin_lock_irqsave"], answer: 1, explain: "That is the purpose of threaded handlers." },
      { q: "What does in_task() return inside a hard interrupt handler?", options: ["true", "false", "It depends on the CPU", "It is undefined"], answer: 1, explain: "The hardirq field of preempt_count is non-zero, so in_task() is false." },
    ],
    practical: { task: "What is preempt_count (hex) in a softirq that holds one spinlock?", accept: ['0x101', '101', '0x00101'], hint: "Softirq offset 0x100, plus 1 per spinlock.", explain: "0x100 + 0x1 = 0x101." },
  }),
];
