import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 9, status: 'ready' });

// m9-signals split into two parts: how a signal is delivered (handlers, blocking, pending), then what a handler may safely do.
export const parts: Lesson[] = [
  L({
    id: 'm9-signals.1', title: 'Signal delivery',
    summary: 'A signal is delivered by running its default action or a handler installed with sigaction. A blocked signal waits as pending until it is unblocked.',
    prerequisites: ['m9-fork'],
    intro: [
      'A **signal** is a small notification sent to a process, like a tap on the shoulder: only a number, no data. The kernel sends one when something happens to the process (**SIGSEGV** for a bad memory access, **SIGCHLD** when a child ends), and processes send them to each other with `kill(pid, sig)`. Ctrl+C in a terminal sends **SIGINT**; the `kill` command sends **SIGTERM** by default. `raise(sig)` sends a signal to the calling program itself.',
      'Each signal has a **default action**: terminate the process (SIGTERM, SIGINT, SIGUSR1), terminate and dump core (SIGSEGV), ignore (SIGCHLD), or stop and continue (SIGSTOP, SIGCONT). **sigaction** changes what happens, the signal\'s **disposition**: run a **handler** function, ignore the signal (`SIG_IGN`) or go back to the default (`SIG_DFL`). **SIGKILL and SIGSTOP can never be caught, blocked or ignored.**',
      'A program can also **block** a signal with `sigprocmask`; the set of blocked signals is the **signal mask / blocking** set. A blocked signal is not lost: it stays **pending** and is delivered as soon as it is unblocked. A standard signal is pending or not, nothing more. If it is sent again while already pending, the two sends **merge** into one delivery.',
    ],
    terms: [
      { term: 'Signal', meaning: 'An asynchronous notification identified by a number (SIGINT = 2, SIGKILL = 9, SIGTERM = 15 on Linux).' },
      { term: 'Disposition', meaning: 'What happens when a signal is delivered: the default action, ignore, or run a handler.' },
      { term: 'Handler', meaning: 'A function void f(int sig) that the process runs when the signal is delivered.' },
      { term: 'sigaction', meaning: 'Sets a signal\'s disposition, plus the signals blocked while the handler runs and flags such as SA_RESTART.' },
      { term: 'Signal mask / blocking', meaning: 'The set of signals the thread currently refuses to receive; they stay pending.' },
      { term: 'Pending', meaning: 'Sent but not yet delivered, usually because it is blocked.' },
    ],
    lab: { id: 'm9-signals', props: { preset: 'block' }, caption: 'Pick an example and step through the timeline: a handler versus the default action, a blocked signal waiting as pending, three standard signals merging into one, and signals that cannot be ignored.' },
    program: { realOnly: true, note: 'Watch the count. raise() does not return until the handler has run, so the first line says 1. While SIGUSR1 is blocked, the second raise only makes it pending: the count stays 1. Unblocking delivers it before sigprocmask returns, so the last line says 2. In the System calls tab: rt_sigaction installing the handler, "--- SIGUSR1 ---" followed by rt_sigreturn (the return from the handler), and rt_sigprocmask.', code: String.raw`#define _GNU_SOURCE
#include <signal.h>
#include <stdio.h>

static volatile sig_atomic_t count = 0;
static void on_usr1(int sig) { (void)sig; count++; }   // the handler only records the event

int main(void) {
    struct sigaction sa = {0};
    sa.sa_handler = on_usr1;
    sigemptyset(&sa.sa_mask);
    sigaction(SIGUSR1, &sa, NULL);              // install the handler
    raise(SIGUSR1);                             // send SIGUSR1 to ourselves
    printf("after raise: handler ran %d time(s)\n", (int)count);
    sigset_t set, pending;
    sigemptyset(&set);
    sigaddset(&set, SIGUSR1);
    sigprocmask(SIG_BLOCK, &set, NULL);         // block: the signal will wait
    raise(SIGUSR1);
    sigpending(&pending);
    printf("while blocked: pending %s, count %d\n", sigismember(&pending, SIGUSR1) ? "yes" : "no", (int)count);
    sigprocmask(SIG_UNBLOCK, &set, NULL);       // delivered before this call returns
    printf("after unblocking: count %d\n", (int)count);
    return 0;
}
` },
    internals: [
      '**Deliver.** The kernel delivers a signal when the target thread is about to return to user mode, after a system call or an interrupt.',
      '**Run the handler.** The kernel saves the thread\'s registers on the user stack and sets the instruction pointer to the handler. It makes the handler return into a small piece of code that calls `rt_sigreturn`, which restores the saved registers, and the program continues where it was interrupted. strace shows this as `--- SIGUSR1 {...} ---` followed by `rt_sigreturn`.',
      '**Pending bits.** The pending set of standard signals is one bit per signal, which is why repeated sends merge. Real-time signals (SIGRTMIN to SIGRTMAX, 34 to 64 on Linux) are queued instead: each send is delivered.',
      '**fork and exec.** Across `fork`, the child inherits the dispositions and the mask but starts with no pending signals. Across `exec`, handlers are reset to the default (the handler code is gone), while ignored signals stay ignored and the mask is kept.',
    ],
    experiments: [
      'Example 1: with no handler installed, `raise(SIGTERM);` ends the program at once. The lines after it never run, and the shell reports status 143 (128 + 15). Checked with gcc on x86-64 Linux.',
      'Example 2: in the program, the second `raise(SIGUSR1);` happens while SIGUSR1 is blocked. sigpending shows it as pending and the handler has not run. It runs during `sigprocmask(SIG_UNBLOCK, ...)`.',
      'Example 3: `sigaction(SIGKILL, &sa, NULL)` with `sa.sa_handler = SIG_IGN` returns -1 (errno EINVAL). The kernel refuses to let a program ignore SIGKILL, so an administrator can always end a process.',
      'Call raise(SIGUSR1) three times while SIGUSR1 is blocked. What is the count after unblocking?',
    ],
    debug: {
      brief: 'A program counts finished jobs with a handler: each job sends SIGUSR1, and the handler does `jobs_done++`. Three jobs finish while the program has SIGUSR1 blocked (three raise(SIGUSR1) calls between sigprocmask(SIG_BLOCK) and sigprocmask(SIG_UNBLOCK)). After unblocking it prints `jobs counted: 1` (tested with gcc on x86-64 Linux). Where did the other two go?',
      hint: 'How much can the kernel remember about a pending standard signal?',
      rootCause: 'A standard signal\'s pending state is a single bit. The first send sets it; the second and third find it already set and merge into it. When the signal is unblocked it is delivered once, so the handler runs once. A signal says "this happened at least once", not how many times.',
      fix: 'Do not count events with standard signals. Use the signal as a hint and then check the real state (for children: waitpid(-1, &st, WNOHANG) in a loop until it returns 0), or send one message per event through a pipe.',
    },
    quiz: [
      { q: 'Which signal can a program catch with a handler?', options: ['SIGTERM', 'SIGKILL', 'SIGSTOP', 'None of them'], answer: 0, explain: 'SIGTERM can be caught, ignored or blocked, which is why it is the polite way to ask a process to quit. SIGKILL and SIGSTOP never can.' },
      { q: 'SIGUSR1 has a handler and is blocked. It is sent once. What happens when the program unblocks it?', options: ['The handler runs, before sigprocmask returns', 'Nothing: blocked signals are thrown away', 'The default action runs', 'The process stops'], answer: 0, explain: 'A blocked signal stays pending. Unblocking makes it deliverable, and it is delivered to the calling thread before sigprocmask returns.' },
      { q: 'SIGUSR1 is blocked and sent three times, then unblocked. How many times does its handler run?', options: ['1', '3', '0', '2'], answer: 0, explain: 'A standard signal is pending or not: the three sends merge into one delivery. Checked with gcc on x86-64 Linux.' },
      { q: 'A process with no handler for SIGTERM receives it. What exit status does a shell show?', options: ['143', '15', '0', '-15'], answer: 0, explain: 'The default action terminates the process. Shells show 128 + signal number = 143; a parent\'s waitpid sees WIFSIGNALED with WTERMSIG 15.' },
    ],
    practical: { task: 'Name the call that sends a signal to the calling program itself (just the function name).', accept: ['raise', 'raise()'], hint: 'It is in <signal.h> and takes only the signal number.', explain: 'raise(sig) sends sig to the caller; in a single-threaded program it is like kill(getpid(), sig). If a handler runs, raise returns only after the handler has returned.' },
  }),

  L({
    id: 'm9-signals.2', title: 'Handler safety',
    summary: 'A handler can interrupt the program anywhere. It may only call async-signal-safe functions and should just set a volatile sig_atomic_t flag for the main loop.',
    prerequisites: ['m9-signals.1'],
    intro: [
      'A handler runs between two machine instructions of the program, wherever the program happened to be. That may be in the middle of `printf` or `malloc`, halfway through changing their own internal data (a buffer, a lock, a free list). If the handler calls the same function, it finds that data half-changed. This is the **reentrancy** problem, and the result can be garbled output, a corrupted heap or a deadlock.',
      'So **a handler may only call async-signal-safe functions**. POSIX lists them, and they include `write`, `_exit`, `kill`, `sigaction` and `sigprocmask`. `printf`, `malloc`, `free` and `exit` are **not** on the list. Because `printf` is unsafe, the handler in the program prints with `write`.',
      'The usual design is the **flag pattern**: the handler only sets a global flag, and the main loop checks it and does the real work in normal code, where every function is allowed. The flag has the type **volatile sig_atomic_t**. `sig_atomic_t` is an integer that a signal cannot interrupt halfway through a read or write. `volatile` makes the compiler read it from memory every time instead of keeping a copy in a register.',
    ],
    terms: [
      { term: 'Async-signal-safe', meaning: 'A function that may be called from a signal handler. write and _exit are; printf and malloc are not.' },
      { term: 'volatile sig_atomic_t', meaning: 'The type for a flag shared between a handler and the main program: read and written whole, never cached in a register.' },
      { term: 'Reentrancy', meaning: 'Whether a function still works when it is entered again before the first call has finished, as a handler can do.' },
      { term: 'Flag pattern', meaning: 'The handler only sets a flag; the main loop checks it and does the work.' },
    ],
    program: { realOnly: true, note: 'The handler does two safe things: write() its message and set stop. The main loop sends SIGTERM to itself on step 3; the handler runs before kill returns, so the loop sees stop = 1 at its next check and ends after exactly 3 steps. The final printf runs in normal code, where it is safe. In the System calls tab: kill(..., SIGTERM), "--- SIGTERM ---", the handler\'s write(1, "handler: SIGTERM received\\n", 26) and rt_sigreturn.', code: String.raw`#define _GNU_SOURCE
#include <signal.h>
#include <stdio.h>
#include <unistd.h>

static volatile sig_atomic_t stop = 0;
static void on_term(int sig) {
    (void)sig;
    write(STDOUT_FILENO, "handler: SIGTERM received\n", 26);  // write() is async-signal-safe; printf is not
    stop = 1;                                   // tell the main loop
}

int main(void) {
    struct sigaction sa = {0};
    sa.sa_handler = on_term;
    sigemptyset(&sa.sa_mask);
    sigaction(SIGTERM, &sa, NULL);
    int steps = 0;
    while (!stop) {                             // main loop checks the flag
        steps++;
        if (steps == 3) kill(getpid(), SIGTERM);    // someone asks us to quit
    }
    printf("main: stopped cleanly after %d steps\n", steps);
    return 0;
}
` },
    internals: [
      '**Lock.** printf is unsafe because stdio keeps a buffer and a lock per FILE. If the handler interrupts a printf that holds stdout\'s lock and then calls printf itself, it waits for a lock that will never be released, because the owner is the code it interrupted: a deadlock. malloc has the same problem with its heap lists.',
      '**Compile.** Without `volatile`, the compiler may assume nothing in the loop changes the flag. With `static int stop` and an empty loop `while (!stop) {}`, gcc -O2 on x86-64 reads stop once and loops forever even after the handler sets it (tested with a handler for SIGALRM and alarm(1)). With -O0, or with volatile, the loop ends.',
      '**errno (optional).** A handler can change `errno` (write can fail), so a handler that calls such functions should save errno at the start and restore it before returning.',
      '**Interrupted calls (optional).** If a signal interrupts a slow system call such as read on a pipe, the call fails with EINTR, unless the handler was installed with `SA_RESTART`, which makes the kernel restart most such calls.',
    ],
    experiments: [
      'Example 1: a handler that does `write(STDOUT_FILENO, "got it\\n", 7);` is safe: write is a single system call with no user-space buffer or lock. The same handler with `printf("got it\\n");` usually works too, which is why the bug hides. It fails only when the signal lands inside another stdio call.',
      'Example 2: `static volatile sig_atomic_t stop = 0;` with a handler doing `stop = 1;` and a main loop `while (!stop) { ... }`. The loop runs normal code until it sees the flag, then shuts down cleanly with ordinary functions.',
      'Example 3: a handler that calls `exit(0)` is unsafe: exit runs atexit functions and flushes stdio buffers, which the handler may have interrupted. `_exit(0)` is safe: it ends the process at once without touching user-space state.',
      'In the program, change `steps == 3` to `steps == 10`. What does the last line print?',
    ],
    debug: {
      brief: 'A server logs with printf in its main loop. To report SIGUSR1, a handler was added that also calls `printf("status: ok\\n");`. Mostly it works, but now and then the log has a mangled line, and once the server hung with no CPU use. What is wrong with the handler?',
      hint: 'What was the main loop doing at the moment the signal arrived?',
      rootCause: 'printf is not async-signal-safe. When SIGUSR1 arrives while the main loop is inside printf, the handler re-enters stdio with stdout\'s buffer half-updated (a mangled line) or with stdout\'s lock already held by the interrupted code, so the handler waits for that lock forever (the hang). It depends on timing, so it appears only rarely.',
      fix: 'In the handler, only set a flag: `static volatile sig_atomic_t want_status;` and `want_status = 1;`. In the main loop, `if (want_status) { want_status = 0; printf("status: ok\\n"); }`. If the handler must print, use write().',
    },
    quiz: [
      { q: 'Which of these may a signal handler call?', options: ['write', 'printf', 'malloc', 'exit'], answer: 0, explain: 'write is on the POSIX list of async-signal-safe functions. printf and malloc use internal buffers and locks, and exit flushes stdio and runs atexit handlers.' },
      { q: 'Why is calling printf inside a handler a bug?', options: ['The handler may have interrupted another stdio call that was halfway through changing shared buffers or holding a lock', 'printf is too slow', 'Handlers cannot write to stdout', 'printf blocks all signals'], answer: 0, explain: 'Re-entering stdio from a handler can corrupt the buffer or deadlock on its lock.' },
      { q: 'What does `volatile` do for a flag set by a handler?', options: ['Makes the compiler read the flag from memory on every check instead of using a cached copy', 'Blocks the signal while the flag is read', 'Makes the flag thread-safe for any number of threads', 'Makes the handler run sooner'], answer: 0, explain: 'Without volatile, an optimizing compiler may read the flag once and never see the handler\'s change.' },
    ],
    practical: { task: 'Name the C type a handler should use for a global flag it sets (include the qualifier).', accept: ['volatile sig_atomic_t', 'sig_atomic_t'], hint: 'The type is defined in <signal.h>; the qualifier stops caching in a register.', explain: 'volatile sig_atomic_t can be written by the handler and read by the main program without being split or cached.' },
  }),
];
