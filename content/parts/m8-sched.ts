import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 8, status: 'ready' });

// m8-sched split into 2 one-idea lessons: the scheduler (policy) and the context switch (mechanism).
// Both programs are simulated models: real scheduling output depends on timing and nice values.
export const parts: Lesson[] = [
  L({
    id: 'm8-sched.1', title: 'Scheduler',
    summary: 'The scheduler decides which runnable task gets a CPU next, and for how long. Policies range from simple round-robin to Linux\'s weighted fair scheduler.',
    prerequisites: ['m8-task-struct'],
    intro: [
      'A machine usually has many more runnable tasks than CPUs. The **scheduler** is the kernel code that decides which runnable task runs on each CPU next, and for how long. Each CPU has a **run queue** of the tasks waiting for it. The scheduler runs when a task blocks (for example waiting for input), when a sleeping task wakes up, and on regular **timer interrupts**, so a task stuck in a loop cannot keep a CPU forever. Taking the CPU away from a running task that did not give it up is **preemption**.',
      'The simplest fair policy is **round-robin**, like children taking turns on a swing. Runnable tasks wait in a queue; each runs for at most a fixed **time slice**, then goes to the back. A task that needs less than a slice runs only as long as it needs. Every task gets the same share.',
      'Tasks are not equally important, so Unix gives each a **nice value** from -20 (most favoured) to 19 (least). Linux turns each nice value into a **weight**: nice 0 is 1024, nice 5 is 335, nice -5 is 3121. **Busy tasks on one CPU share it in proportion to their weights.** Linux\'s normal scheduler, **EEVDF** since Linux 6.6 (before that **CFS**), does this by tracking each task\'s **vruntime**: its CPU time scaled by 1024 / weight.',
    ],
    terms: [
      { term: 'Scheduler', meaning: 'Kernel code that chooses which runnable task runs next on each CPU.' },
      { term: 'Run queue', meaning: 'The per-CPU set of runnable tasks waiting for that CPU.' },
      { term: 'Time slice', meaning: 'How long a task may run before the scheduler reconsiders.' },
      { term: 'Preemption', meaning: 'Taking the CPU away from a running task that did not give it up itself, usually at a timer interrupt.' },
      { term: 'Round-robin', meaning: 'Run each task in queue order for at most one slice, then move it to the back.' },
      { term: 'nice value', meaning: '-20 … 19: how much CPU a task deserves relative to others. Higher = "nicer" = less CPU.' },
      { term: 'Weight', meaning: 'The number the fair scheduler uses for a nice value: 1024 for nice 0, about 1.25× more per step down.' },
      { term: 'vruntime', meaning: 'Virtual runtime: CPU time used × 1024 / weight. The fair schedulers try to keep it equal across tasks.' },
    ],
    lab: { id: 'm8-sched', props: { mode: 'timeline' }, caption: 'Three CPU-bound tasks share one CPU. Step through the decisions of round-robin, a CFS-like and an EEVDF-like scheduler, change nice values and the slice, and watch CPU time follow the weights.' },
    program: { code: "#include <stdio.h>\n\nint main(void) {\n    const char name[3] = {'A', 'B', 'C'};\n    int left[3] = {5, 2, 4};            // ms of CPU work each task still needs\n    const int slice = 2;                // the time slice, in ms\n    int clock = 0, done = 0;\n    while (done < 3) {\n        for (int i = 0; i < 3; i++) {   // walk the run queue in order\n            if (left[i] == 0) continue; // finished tasks are no longer runnable\n            int run = left[i] < slice ? left[i] : slice;\n            printf(\"t=%2d: run %c for %d ms\\n\", clock, name[i], run);\n            clock += run;\n            left[i] -= run;\n            if (left[i] == 0) {\n                printf(\"t=%2d: %c finished\\n\", clock, name[i]);\n                done++;\n            }\n        }\n    }\n    return 0;\n}\n", note: 'A model of a round-robin scheduler on one CPU, with a static task table: A needs 5 ms of CPU, B 2 ms, C 4 ms, and the slice is 2 ms. Step it and watch left[] and clock in the Variables panel. B finishes first because it needs only one slice; A, which needs the most, finishes last at t=11, after all 11 ms of work are done. A real kernel makes the same kind of decision at every timer interrupt and every time a task blocks.' },
    internals: [
      '**CFS: smallest vruntime first.** CFS (2007–2023) gave each task a **vruntime**, its CPU time scaled by 1024/weight, kept runnable tasks in a red-black tree sorted by vruntime and always ran the one with the smallest.',
      '**EEVDF: earliest eligible deadline first.** EEVDF (Earliest Eligible Virtual Deadline First), merged in Linux 6.6, keeps vruntime but runs a task only while it is **eligible** (it has not received more than its fair share), and among eligible tasks picks the one whose **virtual deadline** (vruntime + slice × 1024 / weight) comes first. A task asking for shorter slices gets earlier deadlines, so it is served sooner without getting more total CPU.',
      '**Weights.** Weights come from a fixed kernel table, sched_prio_to_weight[], built so that each nice step changes a task\'s CPU share by about 10% when it competes with another task: consecutive weights differ by a factor of about 1.25 (1024, 820, 655 … for nice 0, 1, 2). `/proc/<pid>/sched` shows a task\'s weight (se.load.weight, with 10 extra bits of fixed-point precision on 64-bit kernels: 1048576 = 1024 × 1024 at nice 0).',
      '**Other classes (optional).** Not every task uses the fair class. SCHED_DEADLINE and the real-time policies SCHED_FIFO and SCHED_RR always run before normal tasks; SCHED_OTHER (the default), SCHED_BATCH and SCHED_IDLE use the fair class. Raising a task\'s priority (a nice value below its current one, or a real-time policy) needs the CAP_SYS_NICE capability or a suitable RLIMIT_NICE; making a task nicer is always allowed.',
    ],
    experiments: [
      'Example 1: in the program, set the slice to 5. Each task now runs to completion in one turn. A finishes at t=5, B at t=7, C at t=11. Round-robin with a huge slice becomes "first come, first served".',
      'Example 2: set the slice to 1. B finishes at t=5, C at t=10, A at t=11. Short slices let short tasks finish early, at the cost of more switches.',
      'Example 3: two busy tasks, A at nice 0 (weight 1024) and B at nice 5 (weight 335), share one CPU. A gets 1024 / (1024 + 335) ≈ 75% of it, B about 25%.',
      'Add a fourth task with nice -5 (weight 3121) against three nice-0 tasks and predict its share: 3121 / (3121 + 3 × 1024) ≈ 50%.',
      'In the lab, keep the default tasks (B has nice 5) and compare round-robin with EEVDF. Who finishes first in each, and why?',
    ],
    debug: {
      brief: 'The three tasks need 5 + 2 + 4 = 11 ms of CPU in total, and the CPU is never idle, yet this scheduler reports that A finished at t=12.',
      code: "#include <stdio.h>\n\nint main(void) {\n    const char name[3] = {'A', 'B', 'C'};\n    int left[3] = {5, 2, 4};            // ms of CPU work each task still needs\n    const int slice = 2;                // the time slice, in ms\n    int clock = 0, done = 0;\n    while (done < 3) {\n        for (int i = 0; i < 3; i++) {   // walk the run queue in order\n            if (left[i] == 0) continue; // finished tasks are no longer runnable\n            int run = left[i] < slice ? left[i] : slice;\n            printf(\"t=%2d: run %c for %d ms\\n\", clock, name[i], run);\n            clock += slice;\n            left[i] -= run;\n            if (left[i] == 0) {\n                printf(\"t=%2d: %c finished\\n\", clock, name[i]);\n                done++;\n            }\n        }\n    }\n    return 0;\n}\n",
      hint: 'Step the last turn of A: how long does it run, and how much does the clock advance?',
      rootCause: 'The clock is advanced by the full slice (clock += slice) instead of by the time the task actually ran. In A\'s last turn it needs only 1 ms, runs for 1 ms, but the clock moves 2 ms. A scheduler that charges a task for time it did not use gets its accounting wrong, which is exactly what vruntime must avoid.',
      fix: 'clock += run;',
    },
    quiz: [
      { q: 'Two CPU-bound tasks share one CPU under a fair scheduler: A has nice 0 (weight 1024), B nice 5 (weight 335). About what share does A get?', options: ['50%', '75%', '90%', '100%'], answer: 1, explain: '1024 / (1024 + 335) ≈ 0.75.' },
      { q: 'Which scheduler runs normal (SCHED_OTHER) tasks on Linux 6.6 and later?', options: ['O(1) scheduler', 'CFS', 'EEVDF', 'Round-robin'], answer: 2, explain: 'EEVDF replaced CFS in Linux 6.6 (2023).' },
      { q: 'In the program, change the slice to 3. Which task finishes last?', options: ['C', 'A', 'B', 'All at the same time'], answer: 0, explain: 'A 3, B 2 (B done at 5), C 3, A 2 (A done at 10), C 1 (C done at 11).' },
      { q: 'What lets the scheduler take the CPU away from a task stuck in an endless loop that makes no system calls?', options: ['The timer interrupt', 'The task calling sleep()', 'The nice value', 'Nothing: it runs until it exits'], answer: 0, explain: 'The periodic timer interrupt enters the kernel, which can then preempt the task.' },
    ],
    practical: { task: 'Weight for nice 10 is 110. A nice-0 task (weight 1024) and a nice-10 task share one CPU. About what percentage does the nice-0 task get? (whole number)', accept: ['90', '90%', '91', '91%'], hint: '1024 / (1024 + 110).', explain: '1024 / 1134 ≈ 0.903: about 90%.' },
  }),

  L({
    id: 'm8-sched.2', title: 'Context switch',
    summary: 'A context switch saves the registers of the task leaving the CPU and loads those of the task taking over. Each task continues exactly where it stopped.',
    prerequisites: ['m8-sched.1'],
    intro: [
      'When the scheduler picks a different task, the CPU must stop running one and start running the other. Everything the running task needs to continue is in the CPU\'s registers: the instruction pointer (where it is in the code), the stack pointer and the general-purpose registers. Together these are its **context**, like a bookmark plus the notes on the desk.',
      'A **context switch** saves the outgoing task\'s context into memory the kernel keeps for it, then loads the incoming task\'s saved context into the CPU. **Save the old registers first, then load the new ones.** When the first task is chosen again, its context is loaded back and it continues as if it had never stopped. The task cannot tell it was paused, except that time has passed.',
      'The user registers are saved on the task\'s **kernel stack** when it enters the kernel. If the next task belongs to a different process, the kernel also loads **CR3** with that process\'s page tables. A switch because the task blocked or slept itself is **voluntary**; one because the scheduler preempted it is an **involuntary switch**. The kernel counts both for every task.',
    ],
    terms: [
      { term: 'Context', meaning: 'The CPU state a task needs to continue: instruction pointer, stack pointer, general registers, flags.' },
      { term: 'Context switch', meaning: 'Saving one task\'s CPU state and restoring another\'s so it continues where it stopped.' },
      { term: 'Voluntary / involuntary switch', meaning: 'The task blocked or slept itself / the scheduler preempted it.' },
      { term: 'Kernel stack', meaning: 'A small stack each task has for running kernel code; the user registers are saved on it when the task enters the kernel.' },
      { term: 'CR3', meaning: 'The x86-64 register that points to the current process\'s page tables.' },
    ],
    lab: { id: 'm8-sched', props: { mode: 'timeline' }, caption: 'Below the timeline, step through one context switch register by register: what is saved, where, and what is loaded.' },
    program: { code: "#include <stdio.h>\n\nstruct context { int pc; int acc; };     // the registers of a toy CPU\n\nstruct context cpu;                      // what the CPU holds right now\nstruct context saved[2] = {{0, 100}, {0, 200}};   // each task's saved registers\n\nstatic void switch_to(int from, int to) {\n    saved[from] = cpu;                   // 1. save the outgoing task's registers\n    cpu = saved[to];                     // 2. load the incoming task's registers\n}\n\nint main(void) {\n    int current = 0;\n    cpu = saved[0];                      // task 0 starts\n    for (int tick = 0; tick < 6; tick++) {\n        cpu.pc += 1;                     // the task executes one instruction\n        cpu.acc += 1;\n        printf(\"tick %d: task %d  pc=%d acc=%d\\n\", tick, current, cpu.pc, cpu.acc);\n        if (tick % 2 == 1) {             // every 2nd tick: timer interrupt, switch task\n            switch_to(current, 1 - current);\n            current = 1 - current;\n        }\n    }\n    return 0;\n}\n", note: 'A model with a toy CPU of two registers. cpu is what the CPU holds; saved[] is the memory where each task\'s context is kept while it is not running. Every second tick a "timer interrupt" calls switch_to(), which saves cpu into the outgoing task\'s slot and loads the incoming task\'s slot into cpu. Watch tick 4: task 0 continues at pc=3, acc=103, exactly where it stopped at tick 1.' },
    internals: [
      '**Enter.** A real context switch on Linux x86-64 starts when the task enters the kernel (system call, interrupt): its user registers are pushed on its kernel stack. Then schedule() picks the next task.',
      '**Switch memory.** context_switch() calls switch_mm(), which loads the next process\'s page-table root into CR3. This is skipped between threads of the same process, which share their memory.',
      '**Switch registers.** switch_to() saves the callee-saved registers and the kernel stack pointer of the old task and loads the new task\'s. The new task returns from schedule() on its own kernel stack, and eventually to user mode with its own saved user registers.',
      '**Cost.** The direct cost of a switch is typically around a microsecond on current hardware. The indirect cost can be larger, because the new task finds the caches and the TLB filled with the old task\'s data. PCID tags let the TLB keep entries of several processes at once, so a CR3 load does not have to flush it.',
      '**Count (optional).** `getrusage(RUSAGE_SELF, &ru)` reports the counters as ru.ru_nvcsw (voluntary) and ru.ru_nivcsw (involuntary); `/proc/<pid>/status` shows them as voluntary_ctxt_switches and nonvoluntary_ctxt_switches. Each usleep() normally adds at least one voluntary switch. The exact numbers depend on timing and load, so they make a poor program output.',
    ],
    experiments: [
      'Example 1: task 0 runs with pc=2, acc=102 when the timer fires. switch_to(0, 1) stores {2, 102} in saved[0] and loads saved[1] = {0, 200}. The CPU now runs task 1 from its start.',
      'Example 2: change the switch test to `tick % 3 == 2` and run 9 ticks. Each task now runs three ticks per turn, and task 0 resumes at tick 6 with pc=4, acc=104: fewer switches, longer turns.',
      'Example 3: a task calls usleep(1000). It blocks, so the kernel switches to another task. That is a voluntary switch. A task in an endless loop is switched out only by preemption at a timer interrupt: an involuntary switch.',
      'In a shell, run `grep ctxt /proc/self/status` several times. The counters belong to the grep process itself and change from run to run.',
    ],
    debug: {
      brief: 'After the first switch back, task 0 forgets its progress: at tick 4 it shows pc=1, acc=101 again instead of pc=3, acc=103.',
      code: "#include <stdio.h>\n\nstruct context { int pc; int acc; };     // the registers of a toy CPU\n\nstruct context cpu;                      // what the CPU holds right now\nstruct context saved[2] = {{0, 100}, {0, 200}};   // each task's saved registers\n\nstatic void switch_to(int from, int to) {\n    cpu = saved[to];                     // load the incoming task's registers\n}\n\nint main(void) {\n    int current = 0;\n    cpu = saved[0];                      // task 0 starts\n    for (int tick = 0; tick < 6; tick++) {\n        cpu.pc += 1;                     // the task executes one instruction\n        cpu.acc += 1;\n        printf(\"tick %d: task %d  pc=%d acc=%d\\n\", tick, current, cpu.pc, cpu.acc);\n        if (tick % 2 == 1) {             // every 2nd tick: timer interrupt, switch task\n            switch_to(current, 1 - current);\n            current = 1 - current;\n        }\n    }\n    return 0;\n}\n",
      hint: 'Look at switch_to(). What happens to the registers of the task that is leaving the CPU? gcc -Wall -Wextra also gives a clue.',
      rootCause: 'switch_to() only loads the incoming task\'s context; it never saves the outgoing one. saved[0] still holds task 0\'s starting context {0, 100}, so when task 0 is loaded again it restarts from the beginning. gcc -Wextra warns "unused parameter \'from\'": the function never uses the slot it was supposed to save into.',
      fix: 'Save before loading: saved[from] = cpu; then cpu = saved[to];',
    },
    quiz: [
      { q: 'What must a context switch save for the outgoing task?', options: ['Its registers, including the instruction pointer and stack pointer', 'Its whole memory, copied to disk', 'Only its PID', 'Nothing: the task restarts from main'], answer: 0, explain: 'The registers are the only state the task has in the CPU; its memory stays where it is.' },
      { q: 'In a context switch between two threads of the SAME process, which step is skipped?', options: ['Saving the registers', 'Switching kernel stacks', 'Loading a new page-table root into CR3', 'Calling the scheduler'], answer: 2, explain: 'Threads share the memory and its page tables, so the address space stays the same.' },
      { q: 'A task calls usleep(1000) five times. Which counter increases by (at least) 5?', options: ['ru_nivcsw (involuntary)', 'ru_nvcsw (voluntary)', 'ru_minflt', 'None'], answer: 1, explain: 'Sleeping gives up the CPU voluntarily.' },
      { q: 'In the program, what does tick 2 print?', options: ['tick 2: task 1  pc=1 acc=201', 'tick 2: task 0  pc=3 acc=103', 'tick 2: task 1  pc=3 acc=203', 'tick 2: task 1  pc=0 acc=200'], answer: 0, explain: 'Task 1 starts from its saved context {0, 200} and executes one step: pc=1, acc=201.' },
    ],
    practical: { task: 'In the program, change the loop to run 8 ticks (tick < 8). What does the last line print?', accept: ['tick 7: task 1  pc=4 acc=204', 'tick 7: task 1 pc=4 acc=204'], hint: 'Ticks 6 and 7 belong to task 1, which stopped at pc=2, acc=202.', explain: 'Task 1 resumes at tick 6 (pc=3, acc=203) and at tick 7 shows pc=4 acc=204.' },
    revisitedIn: ['m8-affinity'],
  }),
];
