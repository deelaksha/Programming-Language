import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 8, status: 'ready' });

// m8-process split into 3 one-idea lessons: PIDs and fork, process states, threads.
// All three programs are real (fork, /proc, pthreads) and print only yes/no relations, never PIDs or TIDs.
export const parts: Lesson[] = [
  L({
    id: 'm8-process.1', title: 'Process ID',
    summary: 'Every process has a number, its PID. fork() makes a child process, and its return value tells parent and child apart.',
    prerequisites: ['m8-privilege', 'm3-functions'],
    intro: [
      'A **program** is a file on disk, like a recipe. A **process** is that program running, like one cook following it: the kernel has given it its own memory, its own open files and its own CPU registers. Run the same program twice and you get two processes. The kernel names each process with a number, its **PID** (process ID), stored in the integer type **pid_t**. `getpid()` returns your own PID. `getppid()` returns the PID of your **parent**, the process that created you: your **PPID**.',
      'On Linux, a new process is made by **fork()**. It copies the calling process: same program, same variables, same open files. After the call two processes run the same code, and fork() returns in both. **fork() returns 0 in the child, the child\'s PID (> 0) in the parent, and -1 if no process could be made.** Testing that return value is how the code knows which process it is.',
      'PIDs are different on every run, so a program should never print them as results. Compare them instead: the child\'s getppid() is the parent\'s getpid(). The parent waits for its child with **waitpid(pid, …)**, which returns that same PID once the child has finished.',
    ],
    terms: [
      { term: 'Program vs process', meaning: 'A program is an executable file; a process is one running instance of it, with its own memory and resources.' },
      { term: 'PID, PPID', meaning: 'Process ID, and the PID of the parent that created the process. getpid() and getppid() return them.' },
      { term: 'fork()', meaning: 'Creates a child process that is a copy of the caller. Returns 0 in the child, the child\'s PID in the parent, or -1 on error.' },
      { term: 'Parent, child', meaning: 'The process that called fork(), and the new process it created.' },
      { term: 'waitpid()', meaning: 'Blocks until the given child has finished, then returns its PID.' },
      { term: 'pid_t', meaning: 'The integer type used for process IDs (int on Linux).' },
    ],
    program: { realOnly: true, code: "#define _GNU_SOURCE\n#include <stdio.h>\n#include <unistd.h>\n#include <sys/wait.h>\n\nint main(void) {\n    pid_t parent = getpid();             // remember our own PID before forking\n    pid_t child = fork();                // one process becomes two\n    if (child == 0) {                    // fork() returned 0: this is the child\n        printf(\"child:  fork() returned 0 here\\n\");\n        printf(\"child:  my getppid() == parent's getpid(): %s\\n\", getppid() == parent ? \"yes\" : \"no\");\n        printf(\"child:  my getpid() == parent's getpid(): %s\\n\", getpid() == parent ? \"yes\" : \"no\");\n        fflush(stdout);\n        _exit(0);\n    }\n    pid_t reaped = waitpid(child, NULL, 0);   // wait until the child has finished\n    printf(\"parent: fork() returned a number > 0: %s\\n\", child > 0 ? \"yes\" : \"no\");\n    printf(\"parent: waitpid() returned that same number: %s\\n\", reaped == child ? \"yes\" : \"no\");\n    return 0;\n}\n", note: 'Runs for real. Watch the two branches: the lines starting "child:" come from the copy where fork() returned 0, the "parent:" lines from the original. The child saw that its parent is the process that saved its PID before fork, and that its own PID is different. The parent prints only after waitpid(), so the order never changes; the child calls fflush and leaves with _exit() so its output is written exactly once.' },
    internals: [
      '**Clone.** fork() is a thin wrapper around the clone system call. strace shows it on gcc 13.3, x86-64 Ubuntu as `clone(child_stack=NULL, flags=CLONE_CHILD_CLEARTID|CLONE_CHILD_SETTID|SIGCHLD, …)`. No flag asks to share memory or files, so the child gets copies; SIGCHLD means the parent is notified when the child ends. Copying is cheap: the kernel copies its bookkeeping and page tables, and the memory pages themselves are shared until one side writes (copy-on-write, lesson m8-cow).',
      '**Number.** The kernel hands out PIDs in increasing order up to the limit in `/proc/sys/kernel/pid_max`, then wraps around and reuses numbers that are no longer in use. So a PID identifies a process only while it exists.',
      '**Buffers and exec (optional).** stdout is fully buffered when it is a pipe or a file. Text still in the buffer at fork() is copied into the child and would be printed twice. That is why the program prints nothing before fork(), and why the child flushes and leaves with _exit(), which does not flush stdio buffers again. To run a different program, a child calls one of the **exec** functions (execve, execvp…). They replace the program inside the process but keep its PID.',
    ],
    experiments: [
      'Example 1: `pid_t r = fork();` then `if (r == 0) { /* child */ } else { /* parent */ }`. The same line of code runs in two processes and gets two different return values: 0 in the child, the child\'s PID in the parent. That is the only difference between them.',
      'Example 2: `fork(); fork();` gives 4 processes. The first fork makes 2. Each of them runs the second fork, so each makes one more.',
      'Example 3: in a shell, `echo $$` prints the shell\'s PID, and running `sh -c \'echo $PPID\'` from it prints the same number. The new shell\'s parent is the shell you typed into.',
    ],
    debug: {
      brief: 'A program should start 3 workers: `for (int i = 0; i < 3; i++) { pid_t pid = fork(); if (pid == 0) { printf("worker %d\\n", i); fflush(stdout); } }` followed by `while (wait(NULL) > 0) {}`. Run for real, it prints 7 "worker" lines. Why?',
      hint: 'After the child prints its line, where does it go next? Follow the loop in the child.',
      rootCause: 'The child does not leave after its work: it falls out of the if, continues the for loop and calls fork() itself. In iteration 0 one child is made; in iteration 1 both processes fork; in iteration 2 all four do. 1 + 2 + 4 = 7 children and 7 worker lines. With n iterations you get 2ⁿ − 1 children: this is how accidental fork bombs happen.',
      fix: 'End the child\'s branch with `_exit(0);`. Then only the original parent loops, and exactly 3 children exist.',
    },
    quiz: [
      { q: 'How many processes exist in total after this code (counting the original)?', code: 'fork();\nfork();', options: ['2', '3', '4', '8'], answer: 2, explain: 'The first fork makes 2 processes; each of them runs the second fork: 4.' },
      { q: 'What does fork() return in the child process?', options: ['0', 'The child\'s own PID', 'The parent\'s PID', '-1'], answer: 0, explain: 'The child gets 0; the parent gets the child\'s PID; -1 means fork failed and there is no child.' },
      { q: 'In the child, what is getppid() equal to?', options: ['The value the parent\'s getpid() returns', 'The value fork() returned in the child', 'The child\'s own getpid()', 'Always 1'], answer: 0, explain: 'The PPID is the PID of the process that called fork(). (If the parent has already exited, the child is adopted and getppid() changes, lesson m8-process.2.)' },
      { q: 'Why should a teaching program not print its PID?', options: ['It is different on every run, so the output cannot be checked', 'Printing a PID needs root', 'getpid() fails inside a child', 'PIDs are secret'], answer: 0, explain: 'PIDs depend on what else is running. Comparing them (yes/no) gives the same output every time.' },
    ],
    practical: { task: 'In the buggy worker loop (no _exit in the child), how many "worker" lines are printed if the loop runs 4 times instead of 3?', accept: ['15'], hint: 'The number of processes doubles in every iteration.', explain: '2⁴ − 1 = 15 children are created, and each prints one line.' },
  }),

  L({
    id: 'm8-process.2', title: 'Process states',
    summary: 'A process is running, sleeping, stopped or a zombie. /proc/<pid>/stat shows its state as one letter.',
    prerequisites: ['m8-process.1'],
    intro: [
      'A process is not always running. Its **process state** says what it is doing. **Runnable**, state **R**: it could use a CPU, either on one now or waiting its turn. **Sleeping**, state **S**: it waits for something (input, a timer, a signal, a child) and runs no code at all. **Stopped**, state **T**: it got the signal SIGSTOP (or Ctrl-Z in a shell) and stays frozen until SIGCONT lets it continue.',
      'When a process ends, the kernel frees its memory and closes its files. It keeps only a small record with the **exit status** until the parent collects it with waitpid(). In between, the dead process is a **zombie**, state **Z**. To **reap** a child is to collect that status. **A dead child stays a zombie until its parent reaps it.** After that, the process is gone completely and its PID can be reused. A child whose parent exits first is an **orphan**: PID 1 adopts it and reaps it.',
      'Linux shows the state of every process as one letter in `/proc/<pid>/stat`: the third field, after the PID and the program name in parentheses. `ps` reads the same letter. The program below reads it for itself, and for a child at three moments it controls exactly.',
    ],
    terms: [
      { term: 'Process state', meaning: 'R runnable, S interruptible sleep, D uninterruptible sleep (usually disk I/O), T stopped, t stopped by a tracer, Z zombie, I idle kernel thread.' },
      { term: 'Zombie', meaning: 'A process that has exited but whose parent has not yet collected its exit status.' },
      { term: 'Reap', meaning: 'Collect a dead child\'s exit status with wait()/waitpid(); this removes the zombie.' },
      { term: 'Exit status', meaning: 'The small number a process passes to exit() (0 = success). The parent reads it with waitpid() and WEXITSTATUS.' },
      { term: 'SIGSTOP, SIGCONT', meaning: 'Signals that stop a process (it cannot ignore SIGSTOP) and let it continue.' },
      { term: 'Orphan', meaning: 'A process whose parent exited first. It is adopted by PID 1 (or a "subreaper"), which reaps it.' },
    ],
    lab: { id: 'm8-sched', props: { mode: 'states' }, caption: 'Play a typical life (fork, run, get preempted, block on I/O, wake, exit, be reaped), then branch off with your own events. Only events that are legal in the current state are enabled.' },
    program: { realOnly: true, code: "#define _GNU_SOURCE\n#include <stdio.h>\n#include <signal.h>\n#include <unistd.h>\n#include <sys/wait.h>\n\nstatic char state_of(pid_t pid) {        // field 3 of /proc/<pid>/stat; '-' = no such process\n    char path[64], st = '-';\n    snprintf(path, sizeof path, \"/proc/%d/stat\", (int)pid);\n    FILE *f = fopen(path, \"r\");\n    if (f != NULL) { if (fscanf(f, \"%*d (%*[^)]) %c\", &st) != 1) st = '?'; fclose(f); }\n    return st;\n}\n\nint main(void) {\n    printf(\"me, while I run:        %c\\n\", state_of(getpid()));\n    pid_t child = fork();\n    if (child == 0) { pause(); _exit(0); }     // the child waits for a signal\n    kill(child, SIGSTOP);\n    waitpid(child, NULL, WUNTRACED);            // returns once the child has stopped\n    char s = state_of(child);                   // 'T', or 't' when a tracer such as strace watches it\n    printf(\"child after SIGSTOP:    %s\\n\", s == 'T' || s == 't' ? \"T (stopped)\" : \"?\");\n    kill(child, SIGKILL);\n    siginfo_t si;\n    waitid(P_PID, (id_t)child, &si, WEXITED | WNOWAIT);   // wait for its death, but do not reap\n    printf(\"child dead, not reaped: %c\\n\", state_of(child));\n    waitpid(child, NULL, 0);                    // reap: collect its exit status\n    printf(\"child after waitpid:    %c\\n\", state_of(child));\n    return 0;\n}\n", note: 'Runs for real. Each line is read only after the program knows the state: it reads its own state while it is running (R); waitpid() with WUNTRACED returns only once the child has stopped (T); waitid() with WNOWAIT returns once the child is dead but leaves it unreaped (Z); after waitpid() reaps it, /proc has no entry for it any more (printed as -). Under a tracer such as strace the stopped child shows t instead of T, which is why that line accepts both.' },
    internals: [
      '**Exit.** A zombie holds no memory and no open files, only its PID and a small descriptor with the exit status and resource usage. A few are harmless; thousands mean a parent that never calls wait(), and they can exhaust the PID space. `ps` marks them `<defunct>`.',
      '**Re-parent.** When a parent dies first, its children are re-parented to PID 1 (or to the nearest ancestor that declared itself a "child subreaper"), and that process reaps them.',
      '**Read the letter.** The full list: R (running or runnable), S (sleeping, can be woken by signals), D (sleeping, cannot be interrupted: usually waiting for disk or a driver), T (stopped by a signal), t (stopped by a debugger or tracer), Z (zombie), X (dead, practically never seen), I (idle kernel thread). A process in D is why some processes "cannot be killed": the signal waits until the operation finishes.',
      '**Parse and synchronise (optional).** The program reads field 3 with `fscanf(f, "%*d (%*[^)]) %c", …)`. A program name may contain spaces, so it is enclosed in parentheses. strace shows the synchronisation: `wait4(…, WSTOPPED, …)` (WUNTRACED is another name for WSTOPPED), then `waitid(P_PID, …, WEXITED|WNOWAIT, …)`, and finally `wait4(…, NULL, 0, NULL)`, which reaps.',
    ],
    experiments: [
      'Example 1: a child is inside `sleep(1)`. Its state is S: it waits for a timer and runs no code until the timer fires.',
      'Example 2: a child calls `_exit(7);` and the parent has not called waitpid() yet. The child is a zombie, Z. When the parent calls `waitpid(child, &status, 0)`, `WEXITSTATUS(status)` is 7 and the zombie disappears.',
      'Example 3: `_exit(300);` gives `WEXITSTATUS(status) == 44`. Only the low 8 bits of the exit status survive: 300 & 255 = 44.',
      'In the lab, try to send "exit" while the task is sleeping. Why is it not allowed? (A sleeping task runs no code, so it cannot call exit; a signal would first have to wake it.)',
      'In a shell, run `sleep 100 &`, then `kill -STOP $!` and `ps -o stat= -p $!`: the state starts with T (ps may add more letters, such as N for a positive nice value). `kill -CONT $!` lets it continue.',
    ],
    debug: {
      brief: 'A server forks a child for every request with `if (fork() == 0) { handle(); _exit(0); }` and never calls wait(). After a day, `ps` lists thousands of entries marked `<defunct>` and fork() starts failing. Why?',
      hint: 'What does the kernel keep for a child that has exited, and until when?',
      rootCause: 'Every finished child stays a zombie until its parent reaps it. The children use no memory, but each still holds a PID and a small descriptor, and the per-user process limit or the PID space runs out, so fork() returns -1.',
      fix: 'Reap the children: call `while (waitpid(-1, NULL, WNOHANG) > 0) {}` regularly (for example in the main loop or a SIGCHLD handler), or set SIGCHLD to SIG_IGN so the kernel discards children automatically.',
    },
    quiz: [
      { q: 'A child process is inside sleep(1). Which state letter does /proc/<pid>/stat show for it?', options: ['R', 'S', 'D', 'Z'], answer: 1, explain: 'sleep() is an interruptible wait: S.' },
      { q: 'The child has called _exit(7) and the parent has not called waitpid() yet. What is the child?', options: ['Gone: its PID is free', 'A zombie: Z', 'Still running', 'Stopped: T'], answer: 1, explain: 'Its memory is freed, but its exit status (7) is kept until the parent collects it.' },
      { q: 'What does the program print for the child after it received SIGSTOP and waitpid(…, WUNTRACED) returned?', options: ['T (stopped)', 'Z', 'S', '-'], answer: 0, explain: 'SIGSTOP stops the process; WUNTRACED makes waitpid return exactly when it has stopped.' },
      { q: 'What does waitid() with WNOWAIT do that waitpid() does not?', options: ['Waits for the child to die but leaves it a zombie', 'Kills the child', 'Returns immediately without waiting', 'Restarts a stopped child'], answer: 0, explain: 'WNOWAIT leaves the child waitable, so its state is still Z; a later waitpid() reaps it.' },
    ],
    practical: { task: 'A child calls _exit(258). What does WEXITSTATUS(status) give in the parent? (a number)', accept: ['2'], hint: 'Only the low 8 bits survive.', explain: '258 & 255 = 2.' },
  }),

  L({
    id: 'm8-process.3', title: 'Threads',
    summary: 'A thread is another line of execution inside the same process. It shares the memory and the PID, and has its own thread ID.',
    prerequisites: ['m8-process.2'],
    intro: [
      'A **thread** is a line of execution: a position in the code, its own CPU registers and its own stack. Every process starts with one thread. **pthread_create()** starts another one in the same process, running the function you pass it. **pthread_join()** waits until that thread has returned, the way waitpid() waits for a child process.',
      'The difference from fork() is what is shared. **A child process changes its own copy; a thread changes the one variable every thread sees.** Threads share the process\'s memory and open files, like cooks in one kitchen, while a forked child gets a kitchen of its own. So threads that update the same data at the same time need synchronisation (mutexes, atomics). Joining before reading, as the program does, is the simplest form.',
      'In Linux every thread has its own **thread ID** (**TID**), returned by `gettid()`. All threads of a process form a **thread group**. The PID is really the ID of the process\'s first thread, the **thread group ID** (TGID): `getpid()` returns the same number in every thread of a process.',
    ],
    terms: [
      { term: 'Thread', meaning: 'An execution context inside a process, with its own registers and stack, sharing the process\'s memory and files.' },
      { term: 'pthread_create()', meaning: 'Starts a new thread that runs the given function with the given argument.' },
      { term: 'pthread_join()', meaning: 'Waits until the given thread has returned.' },
      { term: 'TID', meaning: 'Thread ID: the kernel\'s ID of one thread. gettid() returns it.' },
      { term: 'Thread group, TGID', meaning: 'All threads of one process. Its ID equals the first thread\'s TID and is what getpid() returns.' },
    ],
    program: { realOnly: true, code: "#define _GNU_SOURCE\n#include <stdio.h>\n#include <unistd.h>\n#include <pthread.h>\n#include <sys/wait.h>\n\nstatic int counter = 0;\nstatic pid_t thread_pid, thread_tid;\n\nstatic void *worker(void *arg) {\n    (void)arg;\n    thread_pid = getpid();\n    thread_tid = gettid();\n    counter += 10;                       // the same variable main() sees\n    return NULL;\n}\n\nint main(void) {\n    pid_t child = fork();\n    if (child == 0) { counter += 10; _exit(0); }   // the child changes its own copy\n    waitpid(child, NULL, 0);\n    printf(\"after the child process added 10: counter = %d\\n\", counter);\n    pthread_t t;\n    pthread_create(&t, NULL, worker, NULL);\n    pthread_join(t, NULL);               // wait until the thread has finished\n    printf(\"after the thread added 10:        counter = %d\\n\", counter);\n    printf(\"thread's getpid() == main's getpid(): %s\\n\", thread_pid == getpid() ? \"yes\" : \"no\");\n    printf(\"thread's gettid() == main's gettid(): %s\\n\", thread_tid == gettid() ? \"yes\" : \"no\");\n    printf(\"main's gettid() == getpid():          %s\\n\", gettid() == getpid() ? \"yes\" : \"no\");\n    return 0;\n}\n", note: 'Runs for real. The child process adds 10 to its own copy of counter, so the parent still sees 0. The thread adds 10 to the one shared counter, so main sees 10. The thread saw the same getpid() as main but a different gettid(), and in main (the first thread) the TID equals the PID. Everything is printed after pthread_join(), so the output never depends on which thread the scheduler runs first.' },
    internals: [
      '**Clone.** fork() and pthread_create() both end in the clone system call family and differ only in what is shared. For a thread, glibc calls `clone3({flags=CLONE_VM|CLONE_FS|CLONE_FILES|CLONE_SIGHAND|CLONE_THREAD|CLONE_SYSVSEM|CLONE_SETTLS|…})`: share the memory (VM), the filesystem information, the file table and the signal handlers, and join the same thread group.',
      '**Run and crash.** Threads of one process appear as directories under `/proc/<pid>/task/<tid>/`, each with its own state letter. A crash in one thread (for example SIGSEGV) kills the whole process, because the default action of the signal applies to the thread group.',
      '**Libraries (optional).** gettid() has a glibc wrapper since glibc 2.30, and since glibc 2.34 the pthread functions are part of libc itself, so no -pthread link option is needed for this program on current systems (it is still the portable habit).',
    ],
    experiments: [
      'Example 1: `int x = 1;` then a thread runs `x = 2;` and main calls pthread_join(). main now reads 2. There is only one x.',
      'Example 2: `int x = 1;` then `if (fork() == 0) { x = 2; _exit(0); }` and the parent calls waitpid(). The parent still reads 1. The child changed its own copy.',
      'Example 3: two threads each call gettid(). The two TIDs differ, and both differ from main\'s. getpid() returns the same number in all three.',
      'Remove the pthread_join() call and read counter right after pthread_create(). The value printed now depends on whether the new thread has run yet, so it can differ between runs. That is a race.',
    ],
    debug: {
      brief: 'Two threads each run `for (int i = 0; i < 1000000; i++) count++;` on a shared `int count = 0;`, and main joins both. Compiled with gcc -O0, it prints a different number below 2000000 on most runs. Why?',
      hint: 'count++ is a read, an add and a write. What if both threads read before either writes?',
      rootCause: 'The threads share count, and count++ is not one indivisible step. When both read the same value, add 1 and write back, one increment is lost. This is a data race, which is undefined behaviour in C11 and later, so the result cannot be relied on.',
      fix: 'Protect the update with a mutex (pthread_mutex_lock/unlock around count++), or make count an atomic (`_Atomic int count`, then count++ is an atomic read-modify-write), or let each thread count in its own variable and add them after joining.',
    },
    quiz: [
      { q: 'A thread calls getpid(). What does it get?', options: ['Its own TID', 'The PID of the process it belongs to (the thread group ID)', '0', 'The PID of its creator\'s parent'], answer: 1, explain: 'getpid() returns the TGID, the same in all threads. gettid() returns the thread\'s own ID.' },
      { q: 'A global `int n = 0;`. A thread sets n = 5 and main joins it; separately, a forked child sets n = 7 and the parent waits for it. What does the parent then read?', options: ['5', '7', '0', '12'], answer: 0, explain: 'The thread shares memory with main, so n became 5. The child changed only its own copy.' },
      { q: 'What does each thread have of its own?', options: ['Registers and stack', 'Global variables', 'Open file descriptors', 'The PID'], answer: 0, explain: 'Globals, the heap and open files are shared by all threads; each thread has its own registers, stack and TID.' },
      { q: 'One thread of a process dereferences a bad pointer and gets SIGSEGV (no handler). What happens?', options: ['The whole process is killed', 'Only that thread ends', 'The other threads get a copy of the signal and continue', 'Nothing'], answer: 0, explain: 'The default action of a fatal signal applies to the whole thread group.' },
    ],
    practical: { task: 'In worker(), change counter += 10; to counter += 25; and run. What value of counter does the second line print? (a number)', accept: ['25'], hint: 'The child process changed only its own copy, so counter is still 0 before the thread runs.', explain: '0 + 25 = 25: the thread changed the shared counter.' },
    revisitedIn: ['m8-task-struct', 'm8-cow'],
  }),
];
