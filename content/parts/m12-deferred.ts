import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 12, status: 'ready' });

// m12-deferred split into 3 one-idea lessons: kernel thread, timer, workqueue. Every program is a deterministic
// user-space MODEL that runs in the simulator (no function pointers: the "kernel" calls the callback directly).
// API names were checked against include/linux/{kthread,timer,workqueue,jiffies}.h in Linux 6.1, 6.2, 6.15,
// 6.16 and the 7.0 headers on the course machine; the timer renames are dated in part 2.
export const parts: Lesson[] = [
  L({
    id: 'm12-deferred.1', title: 'Kernel thread',
    summary: 'A kernel thread is a task that runs only kernel code. kthread_run starts it, its loop checks kthread_should_stop, and kthread_stop ends it and waits.',
    prerequisites: ['m12-context'],
    intro: [
      "Drivers often need something to run in the background: poll a device every second, or drive a device's main state machine. A **kernel thread (kthread)** is a task that runs only kernel code. It is scheduled like any other task and runs in process context, so it may sleep. Every kernel thread is created by **kthreadd**, PID 2.",
      "**kthread_run** (`kthread_run(fn, data, \"name\")`) creates the thread and starts it running `fn(data)`. It returns a `struct task_struct *`, or an error pointer (check it with IS_ERR). The thread function usually loops until it is told to stop. **kthread_should_stop** is how it is told: it becomes true once someone has called `kthread_stop()` on the thread.\nKernel code (not runnable here):\n```\nstatic int poll_thread(void *data)\n{\n\twhile (!kthread_should_stop()) {\n\t\tpoll_device(data);\n\t\tschedule_timeout_interruptible(HZ);   /* sleep about 1 s */\n\t}\n\treturn 0;\n}\n\n/* init: */  task = kthread_run(poll_thread, dev, \"b2h-poll\");\n/* exit: */  kthread_stop(task);\n```",
      "**kthread_stop** (`kthread_stop(task)`) sets the thread's stop flag, wakes it if it is sleeping, and **waits** until the thread function returns. It then returns the function's return value. It does not kill the thread. **The thread must notice the flag and return on its own.** A module must stop its threads in its exit function, because the code they run is about to be unloaded.",
    ],
    terms: [
      { term: 'Kernel thread (kthread)', meaning: 'A task that runs only in kernel mode, created with kthread_create or kthread_run.' },
      { term: 'kthread_run', meaning: 'Creates a kernel thread and wakes it up; returns its task_struct pointer or an ERR_PTR.' },
      { term: 'kthread_should_stop', meaning: 'Returns true once kthread_stop has been called for the current thread.' },
      { term: 'kthread_stop', meaning: 'Sets the stop flag, wakes the thread, and waits until its function returns.' },
      { term: 'kthreadd', meaning: 'PID 2, the kernel thread that creates (and is the parent of) all other kernel threads.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL of a kernel thread and kthread_stop(), replayed step by step.\nint should_stop;                               // what kthread_should_stop() returns\nint polls;\n\nint thread_loop_once(void) {                   // one pass of the thread function's loop\n    if (should_stop) { printf(\"thread: kthread_should_stop() is true, return 0\\n\"); return 0; }\n    polls++;\n    printf(\"thread: poll %d, then sleep\\n\", polls);\n    return 1;\n}\n\nint main(void) {\n    printf(\"init: kthread_run(poll_thread, NULL, \\\"b2h-poll\\\")\\n\");\n    for (int i = 0; i < 3; i++)\n        thread_loop_once();\n    printf(\"exit: kthread_stop()\\n\");\n    should_stop = 1;                           // set the flag and wake the thread...\n    while (thread_loop_once())                 // ...then wait until its function returns\n        ;\n    printf(\"exit: thread gone after %d polls, safe to unload\\n\", polls);\n    return 0;\n}\n", note: 'A MODEL. thread_loop_once is one pass of the thread function\'s while loop, and main replays the steps of module init and exit in a fixed order. Watch kthread_stop set the flag and then wait: the thread notices the flag on its next pass and returns, and only then is it safe to unload.' },
    internals: [
      "**Create.** All kernel threads are created by `kthreadd` (PID 2): kthread_run asks it to fork a new thread, which then runs your function. `ps` shows kernel threads with their names in square brackets, for example `[kthreadd]` and `[ksoftirqd/0]`.",
      "**Stop.** A thread that sleeps must be wakeable for kthread_stop to work promptly. kthread_stop calls wake_up_process on it, which ends an interruptible sleep such as schedule_timeout_interruptible. A thread that sleeps uninterruptibly forever, or loops without ever checking kthread_should_stop, can never be stopped, and rmmod hangs inside the exit function.",
      "**Freeze.** Threads that should pause during system suspend call `set_freezable()` once and `try_to_freeze()` in their loop. A kernel thread has no user-space memory, so copy_to_user and copy_from_user make no sense there.",
    ],
    experiments: [
      "Example 1: the program as given. Three passes print `poll 1` to `poll 3`. Then kthread_stop sets `should_stop`, and the next pass sees it and returns 0. The while loop in main (kthread_stop's wait) ends, and the module can unload after 3 polls.",
      "Example 2: change the loop in main to `i < 0`, so exit runs right after init. The output is the kthread_run line, `exit: kthread_stop()`, the `return 0` line, and `thread gone after 0 polls`. On a real kernel, kthread_stop on a thread that has not yet started running also works. The thread function is then never called at all, and kthread_stop returns -EINTR.",
      "Example 3: the stop flag is checked once per pass, and the thread sleeps between passes. That is why kthread_stop wakes the thread. Otherwise exit would wait for the rest of the sleep (up to 1 s in the kernel code above) before the thread looks at the flag.",
    ],
    debug: {
      brief: "A model of a polling thread written as `while (1) { poll(); schedule_timeout_interruptible(HZ); }`. Loading the module works, but `rmmod` never returns. Run the model of the exit path.",
      code: "#include <stdio.h>\n\n// MODEL: this thread function loops while (1) and never asks kthread_should_stop().\nint should_stop, passes;\n\nint thread_loop_once(void) {\n    passes++;                                  // poll, then sleep; no stop check\n    return 1;                                  // never returns from the function\n}\n\nint main(void) {\n    should_stop = 1;                           // rmmod -> exit -> kthread_stop()\n    while (thread_loop_once())                 // kthread_stop waits for the function to return\n        if (passes == 5) {\n            printf(\"kthread_stop still waiting after %d passes: rmmod hangs\\n\", passes);\n            break;\n        }\n    return 0;\n}\n",
      hint: "kthread_stop waits for the thread function to return. When does this function return?",
      rootCause: "The thread never calls kthread_should_stop(), so it never sees the stop request and never returns. kthread_stop wakes it, it polls and sleeps again, and kthread_stop keeps waiting: the exit function, and with it rmmod, hangs.",
      fix: "Loop on the stop flag: `while (!kthread_should_stop()) { poll(); schedule_timeout_interruptible(HZ); } return 0;`, and call kthread_stop(task) in the module's exit function.",
    },
    quiz: [
      { q: "What does kthread_stop() do?", options: ["Kills the thread immediately", "Sets the stop flag, wakes the thread, and waits until its function returns", "Pauses the thread", "Unloads the module"], answer: 1, explain: "The thread must notice kthread_should_stop() and return; kthread_stop waits for that." },
      { q: "May a kernel thread call msleep?", options: ["Yes: it runs in process context", "No: kernel threads are interrupt context", "Only with a spinlock held", "Only before kthread_run returns"], answer: 0, explain: "A kthread is a task, so it may sleep like any process-context code (when it holds no spinlock)." },
      { q: "Which process is the parent of all kernel threads?", options: ["init (PID 1)", "kthreadd (PID 2)", "ksoftirqd/0", "The module that created them"], answer: 1, explain: "kthreadd creates every kernel thread." },
      { q: "kthread_run fails. What does it return?", options: ["NULL", "An error pointer, checked with IS_ERR()", "0", "-1"], answer: 1, explain: "Like many kernel functions that return pointers, it encodes the error code in the pointer (ERR_PTR); test with IS_ERR and get the code with PTR_ERR." },
    ],
    practical: { task: "Which function does a kernel thread's loop call to find out that kthread_stop() was called?", accept: ['kthread_should_stop', 'kthread_should_stop()'], hint: "It asks whether the thread should stop.", explain: "kthread_should_stop() returns true after kthread_stop(); the thread then returns from its function." },
  }),

  L({
    id: 'm12-deferred.2', title: 'Timer',
    summary: 'A timer_list runs a callback once, when jiffies reaches its expiry time. The callback runs in softirq context, so it must not sleep.',
    prerequisites: ['m12-deferred.1'],
    intro: [
      "Kernel time is counted in **jiffies**: a global counter incremented **HZ** times per second. HZ is a build option. Ubuntu's 7.0 kernel uses `CONFIG_HZ=1000` (one jiffy is 1 ms), but 100, 250 and 300 are common too. **So never write a raw number of jiffies:** convert with `msecs_to_jiffies(ms)`, or write `2 * HZ` for 2 seconds. Compare jiffies values with **time_after_eq** and its relatives, never with `>=`, because the counter wraps around.",
      "A timer is an alarm clock. A **timer_list** (`struct timer_list`) calls a function once, when jiffies reaches its `expires` time. **timer_setup / mod_timer**: `timer_setup(&t, fn, 0)` sets the callback, and `mod_timer(&t, jiffies + msecs_to_jiffies(500))` arms it (or moves an armed timer). To repeat, the callback re-arms the timer itself. **The callback runs in softirq context (the timer softirq), so it must not sleep:** no msleep, no mutex_lock, no GFP_KERNEL.\nKernel code (not runnable here):\n```\nstatic void watchdog_fn(struct timer_list *t)\n{\n\tpr_info(\"watchdog fired\\n\");\n\tmod_timer(&watchdog, jiffies + 2 * HZ);   /* re-arm: every 2 s */\n}\n\n/* init: */  timer_setup(&watchdog, watchdog_fn, 0);\n             mod_timer(&watchdog, jiffies + 2 * HZ);\n```",
      "Before the module unloads or frees the data the callback uses, stop the timer and wait for any running callback. The name of that call changed between versions: **del_timer_sync / timer_delete_sync**. It is `del_timer_sync(&t)` on Linux 6.1 (SONiC's kernel) and `timer_delete_sync(&t)` from 6.2 on (del_timer_sync was removed in 6.15). Since 6.2 there is also `timer_shutdown_sync(&t)`, which also stops a self-re-arming callback from bringing the timer back.",
    ],
    terms: [
      { term: 'jiffies', meaning: 'The kernel\'s tick counter, incremented HZ times per second since boot.' },
      { term: 'HZ', meaning: 'Ticks per second, a build option (1000 on Ubuntu\'s 7.0 kernel; 100, 250 and 300 are also common).' },
      { term: 'timer_list', meaning: 'A low-resolution kernel timer whose callback runs once, in softirq context.' },
      { term: 'timer_setup / mod_timer', meaning: 'Set a timer\'s callback / arm the timer (or change its expiry) to an absolute time in jiffies.' },
      { term: 'del_timer_sync / timer_delete_sync', meaning: 'Deactivate a timer and wait for a running callback to finish (the old and the 6.2+ name).' },
      { term: 'time_after_eq', meaning: 'Macro from linux/jiffies.h that compares jiffies values correctly even when the counter wraps around.' },
    ],
    program: { code: "#include <stdio.h>\n#define HZ 100                                 // a short model; Ubuntu uses CONFIG_HZ=1000\n#define time_after_eq(a, b) ((long)((a) - (b)) >= 0)   // as in linux/jiffies.h\n\n// MODEL of a timer_list: the loop stands in for the tick interrupt.\nunsigned long jiffies, expires;\nint pending, fired;\n\nvoid mod_timer(unsigned long when) { expires = when; pending = 1; }\n\nvoid poll_fn(void) {                           // the callback: softirq context\n    fired++;\n    printf(\"[jiffies %3lu] poll_fn runs in softirq context\\n\", jiffies);\n    mod_timer(jiffies + HZ / 2);               // re-arm: every 500 ms\n}\n\nint main(void) {\n    mod_timer(jiffies + HZ / 2);               // timer_setup(&t, poll_fn, 0) then mod_timer\n    printf(\"armed for jiffies %lu\\n\", expires);\n    for (jiffies = 1; jiffies <= 160; jiffies++)\n        if (pending && time_after_eq(jiffies, expires)) {\n            pending = 0;                       // the timer softirq runs a due timer once\n            poll_fn();\n        }\n    pending = 0;                               // timer_shutdown_sync(&t) at module exit\n    printf(\"stopped after %d callbacks\\n\", fired);\n    return 0;\n}\n", note: 'A MODEL: the for loop stands in for the tick interrupt, one pass per jiffy, and the if statement for the timer softirq running a timer that is due. HZ is 100 here only to keep the loop short. Watch poll_fn run at jiffies 50, 100 and 150, each time re-arming itself 50 jiffies (500 ms) later, until the timer is shut down at exit.' },
    internals: [
      "**Store.** Timers are kept in a **timer wheel**: buckets by expiry time, with coarser buckets for timers far in the future. A timer due in 10 seconds may fire slightly later than requested. The wheel trades precision for speed, because most timers (timeouts) are cancelled before they fire. For precise, sub-millisecond timing there are **hrtimers**.",
      "**Compare.** jiffies is an unsigned long, and code must keep working when the counter wraps around. So compare times with `time_after(a, b)`, `time_after_eq(a, b)` and `time_before(a, b)`, never with `<` or `>=`. These macros subtract and test the sign of the result as a signed long. The program defines time_after_eq the same way.",
      "**Renames.** Details (optional): the callback receives a pointer to the timer and finds the structure that embeds it with `from_timer(ptr, t, member)` (Linux 6.1 to 6.15). That was renamed `timer_container_of` in 6.16; the 7.0 headers on the course machine have only the new name. Likewise del_timer became timer_delete in 6.2, and the old names were removed in 6.15.",
    ],
    experiments: [
      "Example 1: the program as given prints `armed for jiffies 50` and then three callbacks, at jiffies 50, 100 and 150. Each callback arms the next expiry itself. Without the mod_timer call inside poll_fn it would fire only once.",
      "Example 2: change the re-arm in poll_fn to `mod_timer(jiffies + HZ / 4);`. The first expiry stays at 50 (set in main), then the timer fires every 25 jiffies: at 50, 75, 100, 125 and 150, five callbacks in all.",
      "Example 3: wraparound. Take jiffies = 5 just after the counter wrapped, and expires = ULONG_MAX - 4 (10 ticks earlier). `jiffies >= expires` is false, so the timer would never fire. But `(long)(jiffies - expires)` is 10, so time_after_eq(jiffies, expires) is true.",
    ],
    debug: {
      brief: "A model of a driver whose timer callback starts a sensor conversion, waits 20 ms with msleep, and reads the result. The kernel log fills with BUG reports. Run the model.",
      code: "#include <stdio.h>\n\n// MODEL: a timer callback waits for a slow sensor with msleep().\nint in_softirq;                                // set while the timer softirq runs a callback\n\nvoid msleep_model(int ms) {\n    if (in_softirq)\n        printf(\"BUG: scheduling while atomic\\n\");\n    printf(\"slept %d ms\\n\", ms);\n}\n\nvoid sensor_timer_fn(void) {\n    printf(\"timer callback: start sensor conversion\\n\");\n    msleep_model(20);                          // BUG: sleeping in a timer callback\n    printf(\"timer callback: read the result\\n\");\n}\n\nint main(void) {\n    in_softirq = 1;                            // jiffies reached expires: softirq runs it\n    sensor_timer_fn();\n    in_softirq = 0;\n    return 0;\n}\n",
      hint: "In which context does a timer callback run?",
      rootCause: "Timer callbacks run in softirq context. msleep sleeps, and sleeping in atomic context is forbidden: schedule() sees the non-zero preempt_count and prints `BUG: scheduling while atomic`.",
      fix: "Never sleep in a timer callback. Either split the job into two timers (start the conversion, re-arm for 20 ms later, read the result in the next callback), or hand the sleeping part to a work item (next part), which runs in process context.",
    },
    quiz: [
      { q: "In which context does a timer_list callback run?", options: ["Process context", "Softirq context", "NMI context", "User space"], answer: 1, explain: "Timer callbacks run from the timer softirq, so they must not sleep." },
      { q: "With HZ = 1000, how many jiffies is 500 ms?", options: ["5", "50", "500", "500000"], answer: 2, explain: "1000 ticks per second, so 1 tick per ms." },
      { q: "On Linux 6.1, which call stops a timer and waits for a running callback?", options: ["timer_delete_sync", "del_timer_sync", "timer_shutdown_sync", "kthread_stop"], answer: 1, explain: "timer_delete_sync and timer_shutdown_sync were added in 6.2; 6.1 has del_timer_sync." },
      { q: "Why compare jiffies with time_after() instead of `>`?", options: ["It is faster", "It still works when the counter wraps around", "jiffies is a signed value", "> does not compile for unsigned long"], answer: 1, explain: "time_after subtracts and tests the sign of the difference, which stays correct across the wrap." },
    ],
    practical: { task: "With HZ=1000, how many jiffies is 2 seconds?", accept: ['2000'], hint: "HZ ticks per second.", explain: "2 × 1000 = 2000 jiffies; in code write 2 * HZ so it is right for any HZ." },
  }),

  L({
    id: 'm12-deferred.3', title: 'Workqueue',
    summary: 'A work item runs later in a kworker thread, in process context, so it may sleep. cancel_work_sync must run before the data it uses is freed.',
    prerequisites: ['m12-deferred.2'],
    intro: [
      "Interrupt handlers and timer callbacks must not sleep, yet their follow-up work often has to: read a sensor over I2C, allocate with GFP_KERNEL, take a mutex. The standard answer is a **workqueue**, a to-do list for the kernel. You queue a **work item**, and a kernel worker thread, a **kworker**, runs its function later in **process context**, where sleeping is allowed.",
      "A work item is a **work_struct / delayed_work**. A `struct work_struct` is initialised with `INIT_WORK(&w, fn)`, where fn has the signature `void fn(struct work_struct *w)`. **schedule_work** (`schedule_work(&w)`) queues it on the shared system workqueue. It returns false if the item was already pending: **a pending item is not queued twice.** For \"run in N jiffies\" use `struct delayed_work` with `schedule_delayed_work(&dw, delay)`. `alloc_workqueue()` creates a private queue.\nKernel code (not runnable here):\n```\nstatic void sensor_work_fn(struct work_struct *w)\n{\n\tstruct sensor *s = container_of(w, struct sensor, work);\n\n\tmutex_lock(&s->lock);        /* process context: may sleep */\n\ts->value = read_over_i2c(s);\n\tmutex_unlock(&s->lock);\n}\n\n/* in the timer callback or IRQ handler: */  schedule_work(&s->work);\n```",
      "Before freeing the structure that holds the work item, or unloading the module, call **cancel_work_sync** (`cancel_work_sync(&w)`, or `cancel_delayed_work_sync(&dw)`). It removes the item if it is pending and waits if it is running. Order matters: first stop whatever queues the work (the timer, the interrupt), then cancel the work, then free.",
    ],
    terms: [
      { term: 'Workqueue', meaning: 'A queue of work items executed by kworker threads in process context.' },
      { term: 'work_struct / delayed_work', meaning: 'A work item to run as soon as possible / after a delay in jiffies.' },
      { term: 'kworker', meaning: 'A kernel thread from the workqueue pool that executes work items.' },
      { term: 'schedule_work', meaning: 'Queue a work item on the system workqueue; returns false if it was already pending.' },
      { term: 'cancel_work_sync', meaning: 'Remove a pending work item and wait for a running one to finish.' },
    ],
    lab: { id: 'm12-kcode', props: { listings: ['defer', 'context'], title: 'A kthread, a timer and a workqueue in one module', objective: 'Step through defer.c: how each mechanism is created, which context its function runs in, and the order of teardown in exit.' }, caption: 'Kernel code, compile-checked against the Linux 7.0 headers and never loaded. context.c shows a timer handing its sleeping part to a work item.' },
    program: { code: "#include <stdio.h>\n\n// MODEL: a timer callback (softirq) queues a work item; a kworker thread\n// runs it later in process context, where it may sleep.\nint in_softirq, work_pending, samples;\n\nvoid schedule_work(void) {\n    if (work_pending) { printf(\"  already pending: not queued twice\\n\"); return; }\n    work_pending = 1;\n    printf(\"  work queued\\n\");\n}\nvoid sensor_work_fn(void) {                    // runs in a kworker: process context\n    work_pending = 0;\n    samples++;\n    printf(\"kworker: reads the I2C sensor, sleeps 5 ms (allowed), in_softirq=%d\\n\", in_softirq);\n}\n\nint main(void) {\n    for (int tick = 1; tick <= 2; tick++) {\n        in_softirq = 1;\n        printf(\"timer callback %d (softirq): schedule_work\\n\", tick);\n        schedule_work();\n        if (tick == 1) schedule_work();        // called again before the kworker ran\n        in_softirq = 0;\n        sensor_work_fn();                      // later, the kworker gets the CPU\n    }\n    printf(\"samples = %d\\n\", samples);\n    return 0;\n}\n", note: 'A MODEL with the steps replayed in order. The loop body plays one timer callback (in_softirq = 1) followed later by the kworker (in_softirq = 0). Watch the second schedule_work in tick 1 being refused because the item is still pending, and the work function sleeping safely because it runs in process context.' },
    internals: [
      "**Pool.** Workqueues are **concurrency managed**: per-CPU pools of kworker threads grow and shrink with demand, and a work item normally runs on the CPU that queued it. `ps` shows the threads with names like `kworker/0:1H`, where 0 is the CPU and H means the high-priority pool. `WQ_UNBOUND` queues let the scheduler pick any CPU, for long-running work.",
      "**Queue once.** A work item never runs concurrently with itself on the system workqueues, and the pending bit makes queueing idempotent. Ten schedule_work calls before the kworker gets to it still run the function once. So code that must see every event keeps its own counter or list, and lets one run of the work handle all of them.",
      "**Flush.** `flush_work(&w)` waits for a queued item to finish without cancelling it.",
      "**Tear down.** In a module's exit (or a driver's remove): stop the sources that queue work (`timer_shutdown_sync` on 6.2+ or `del_timer_sync` on 6.1, `free_irq`), then `cancel_work_sync`, then `destroy_workqueue` for a private queue, and only then free memory. If a timer could still queue the work after cancel_work_sync, the work would come back and run after its data is gone.",
    ],
    experiments: [
      "Example 1: the program as given. Tick 1 queues the work, and the second call prints `already pending: not queued twice`. The kworker then runs it once. Tick 2 queues it again. samples ends at 2: one run per tick, not per schedule_work call.",
      "Example 2: the work function prints `in_softirq=0`. It runs in the kworker, not in the timer callback that queued it, so its 5 ms sleep is allowed. Moving the sleeping I2C read into the callback would be the bug from the timer part.",
      "Example 3: delete `sensor_work_fn();` from the loop. Tick 2 now prints `already pending` too, because nobody ran the item from tick 1, and samples ends at 0. A pending item stays queued until a kworker runs it or cancel_work_sync removes it.",
    ],
    debug: {
      brief: "A model of a driver whose remove() frees its sensor structure with kfree while the structure's work item is still queued. Later the log shows a KASAN use-after-free report in sensor_work_fn. Our model's kfree fills the memory with 0x6b, as SLUB debugging does. Run it.",
      code: "#include <stdio.h>\n#include <string.h>\n\n// MODEL: remove() frees the device while its work item is still queued.\n// Our \"kfree\" fills memory with 0x6b, as SLUB debugging poisons freed objects.\nstruct sensor { int samples; };\nstruct sensor dev = {3};\nint work_pending = 1;                          // schedule_work() ran just before remove()\n\nvoid sensor_work_fn(struct sensor *s) {        // finds its device with container_of\n    s->samples++;\n    printf(\"kworker: samples = %d (0x%x)\\n\", s->samples, (unsigned)s->samples);\n}\n\nint main(void) {\n    printf(\"remove(): kfree(dev), samples was %d\\n\", dev.samples);\n    memset(&dev, 0x6b, sizeof dev);            // BUG: no cancel_work_sync() first\n    if (work_pending)                          // later the kworker gets the CPU\n        sensor_work_fn(&dev);\n    return 0;\n}\n",
      hint: "When the kworker finally runs sensor_work_fn, what memory does its pointer refer to?",
      rootCause: "The work item lives inside the freed structure and was still pending. When the kworker ran it, sensor_work_fn found its structure with container_of and incremented samples in freed memory: 0x6b6b6b6b + 1 = 1802201964. In the kernel that memory may already belong to another object.",
      fix: "In remove() (or module exit), first stop whatever queues the work, then call `cancel_work_sync(&s->work)`, and only then `kfree(s)`. For a delayed_work use cancel_delayed_work_sync.",
    },
    quiz: [
      { q: "A periodic task must read a sensor over I2C, which sleeps. Which mechanism fits?", options: ["A timer callback doing the I2C transfer", "A delayed work item that re-queues itself", "An interrupt handler", "spin_lock with msleep"], answer: 1, explain: "Work items run in process context and may sleep; delayed_work gives the period." },
      { q: "Inside a work function, what does in_task() return?", options: ["true", "false", "It depends on the CPU", "It is undefined"], answer: 0, explain: "Work items run in kworker threads, which are tasks: process context." },
      { q: "schedule_work(&w) is called three times before a kworker runs it. How many times does the work function run?", options: ["Once", "Three times", "Twice", "Never"], answer: 0, explain: "While the item is pending, schedule_work returns false and does not queue it again." },
      { q: "What must happen before freeing a structure that contains a work_struct?", options: ["Nothing", "cancel_work_sync on its work item (after stopping whatever queues it)", "flush_scheduled_work only", "kthread_stop"], answer: 1, explain: "cancel_work_sync removes a pending item and waits for a running one, so no kworker can touch the memory afterwards." },
    ],
    practical: { task: "Which function removes a pending work item and waits if it is running, so its memory can be freed?", accept: ['cancel_work_sync', 'cancel_work_sync()'], hint: "Cancel, synchronously.", explain: "cancel_work_sync(&w); for a delayed_work, cancel_delayed_work_sync(&dw)." },
  }),
];
