import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 9, status: 'ready' });

// m9-fork split into 4 one-idea lessons: fork, exec, exit, wait. All programs are real (system calls).
// Output order is forced: the parent always waits for the child before it prints, and every program
// flushes stdout before fork, so it prints the same on a terminal, into a pipe and in the sandbox.
export const parts: Lesson[] = [
  L({
    id: 'm9-fork.1', title: 'Fork',
    summary: 'fork() copies the calling process. Its return value tells the parent and the child apart.',
    prerequisites: ['m9-fileio'],
    intro: [
      'Linux has no single "run this program" system call. Starting a program takes steps, and the first is **fork()**. It makes a new **process**, the **child**, an almost exact copy of the caller, the **parent**: same code, same memory contents, same open file descriptors, same position in the code. Think of a cell dividing. **Parent, child**: the names say who made whom.',
      'After the call there are two processes, and fork returns in **both**. The return value tells them apart: **the child gets 0, the parent gets the child\'s PID** (a number greater than 0), and -1 means no child could be made. The PID has type **pid_t**. So the code always looks like `pid_t pid = fork(); if (pid == 0) { /* child */ } else { /* parent */ }`.',
      'The child\'s memory is a **copy**. When the child changes a variable, it changes its own copy, and the parent\'s keeps its value; the program shows this with `x`. That copy includes the **stdio buffer**, where printf collects text before writing it, which is why the program calls `fflush(stdout)` before fork. To keep the output in a fixed order, the parent calls `waitpid(pid, NULL, 0)` (met in m8-process.1), which sleeps until the child has finished.',
    ],
    terms: [
      { term: 'Process', meaning: 'A running program: its memory, registers, open files and a PID.' },
      { term: 'fork()', meaning: 'Creates a child that is a copy of the caller. Returns 0 in the child, the child\'s PID in the parent, -1 on failure.' },
      { term: 'Parent, child', meaning: 'The process that called fork(), and the new process it made.' },
      { term: 'pid_t', meaning: 'The integer type for process IDs (int on Linux).' },
      { term: 'stdio buffer', meaning: 'Memory inside the process where printf collects text before writing it to the file descriptor.' },
    ],
    lab: { id: 'm9-proctree', props: { scenario: 'forkwait' }, caption: 'Step through "fork, exit, wait": watch fork return twice, once in each process, with a different value. Change the number of children and step again.' },
    program: { realOnly: true, code: String.raw`#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int x = 1;
    printf("before fork: x = %d\n", x);
    fflush(stdout);                       // empty the stdio buffer before the copy
    pid_t pid = fork();                   // from here on, two processes run this code
    if (pid < 0) { perror("fork"); return 1; }
    if (pid == 0) {                       // child: fork returned 0
        x = 2;                            // changes the child's copy only
        printf("child:  fork returned 0, I set x = %d\n", x);
        fflush(stdout);
        _exit(0);
    }
    waitpid(pid, NULL, 0);                // parent: wait until the child has finished
    printf("parent: fork returned a PID > 0: %s\n", pid > 0 ? "yes" : "no");
    printf("parent: my x is still %d\n", x);
    return 0;
}
`, note: 'Runs for real. The "child:" line comes from the copy where fork returned 0; the "parent:" lines from the original, which printed only after waitpid, so the order never changes. The child set x to 2 in its own memory; the parent\'s x is still 1. The fflush before fork empties the stdio buffer so no text is copied into the child (see the debug challenge).' },
    internals: [
      '**Clone.** On Linux, glibc\'s `fork()` uses the `clone` system call. The child gets its own copy of the parent\'s address space.',
      '**Copy on write.** The kernel does not copy the memory up front. Both processes share the physical pages, marked read-only, and a page is copied only when one of them writes to it (**copy-on-write**, lesson m8-cow). That is why fork is fast even for a large process.',
      '**Inherit.** The child inherits memory contents, open file descriptors (pointing at the same open file descriptions, so file offsets are shared), current directory, environment, and user and group IDs. What differs: its PID and parent PID, the return value of fork, and pending signals (cleared). Only the thread that called fork exists in the child.',
      '**Buffers.** stdio buffers live in the process\'s memory, so fork copies them too. Text printf has collected but not yet written goes into the child as well, and both processes write it out later. A terminal stdout is line-buffered (written at every newline), so the buffer is usually empty at fork. A pipe or file stdout is **fully buffered**, so the duplicate appears only when output is redirected. `fflush(stdout)` before fork avoids it.',
    ],
    experiments: [
      'Example 1: `pid_t r = fork(); if (r == 0) puts("child"); else puts("parent");` runs the same if statement in two processes. In the child r is 0; in the parent it is the child\'s PID. Each process takes a different branch, so both lines are printed.',
      'Example 2: `fork(); fork();` gives 4 processes. The first fork makes 2, and each of them runs the second fork and makes one more.',
      'Example 3: `int n = 5;`, then fork. The child does `n++` and prints 6; the parent, after waitpid, prints 5. Each process has its own copy of n.',
      'Remove the first `fflush(stdout)` and run the program with its output piped (`./a.out | cat`). Which line now appears twice?',
    ],
    debug: {
      brief: 'This program prints `start` and then `end` on a terminal. Run as `./a.out | cat` or `./a.out > out.txt`, it prints `start` twice. Why?\n```\nprintf("start\\n");\npid_t pid = fork();\nif (pid == 0) return 0;      // the child just leaves main\nwaitpid(pid, NULL, 0);\nprintf("end\\n");\n```',
      hint: 'Where is the text "start\\n" at the moment fork runs, when stdout is a pipe?',
      rootCause: 'With stdout redirected, printf only puts "start\\n" into the stdio buffer; nothing has been written yet. fork copies the buffer into the child. The child returns from main, which flushes its copy ("start"); the parent later flushes its own copy plus "end". On a terminal, stdout is line-buffered, so "start\\n" was already written before fork and nothing is duplicated.',
      fix: 'Call `fflush(stdout);` right before fork.',
    },
    quiz: [
      { q: 'What does fork() return in the child process?', options: ['0', 'The child\'s own PID', 'The parent\'s PID', '-1'], answer: 0, explain: 'The child gets 0; the parent gets the child\'s PID; -1 means fork failed and there is no child.' },
      { q: 'After fork, the child sets `x = 2`. The parent had `x = 1` and prints x after waitpid. What does it print?', options: ['1', '2', '3', 'It depends on which process runs first'], answer: 0, explain: 'The child changes its own copy of the memory. The parent\'s x is a different variable in a different process and still holds 1.' },
      { q: 'How many processes exist in total after this loop, counting the original?', code: `for (int i = 0; i < 3; i++)
    fork();`, options: ['3', '4', '6', '8'], answer: 3, explain: 'Every existing process forks once per iteration, so the count doubles: 1 → 2 → 4 → 8.' },
      { q: 'Why does an unflushed printf before fork show up twice only when output is redirected?', options: ['A pipe or file makes stdout fully buffered, so the text is still in the buffer that fork copies', 'Pipes duplicate their data', 'The terminal removes duplicate lines', 'fork writes the buffer once for each process only on a pipe'], answer: 0, explain: 'On a terminal stdout is line-buffered and the newline already wrote the text. Redirected, it is fully buffered: the text is still in memory, and both processes flush their copy.' },
    ],
    practical: { task: 'How many processes exist in total (counting the original) after the three statements fork(); fork(); fork(); ?', accept: ['8', 'eight'], hint: 'Each fork doubles the number of processes.', explain: '1 → 2 → 4 → 8.' },
  }),

  L({
    id: 'm9-fork.2', title: 'Exec',
    summary: 'exec replaces the program running in a process with a new one. The PID stays the same.',
    prerequisites: ['m9-fork.1'],
    intro: [
      'fork gives you a second copy of the **same** program. To run a **different** one, the child calls an **exec** function. exec **replaces** the program inside the process, like swapping the cartridge in a console: the old code and memory are thrown away, and the new program starts from its own `main`. Every command you type in a shell is a fork followed by an exec in the child.',
      'exec does not create a process. **The PID stays the same and open file descriptors stay open**; only the program changes. The program proves it: the child passes its own PID, as text, to `/bin/sh`, and the shell compares it with its own PID (`$$`).',
      'If exec succeeds it **never returns**: the code after it is gone. If it returns, it failed (for example the file does not exist), so the next lines report the error and end the child, usually with `_exit(127)`: **exit status 127** is what shells use for "command not found". The variants differ in how arguments are passed. `execv(path, argv)` takes a full path and an **argv** array of strings ending in NULL. `execvp(file, argv)` searches the directories in **PATH**, so `"ls"` is enough. `execve` is the system call underneath, which also takes the environment.',
    ],
    terms: [
      { term: 'exec', meaning: 'A family of functions (execv, execvp, execl, execve...) that replace the calling process\'s program with a new one.' },
      { term: 'argv', meaning: 'The argument array for the new program: argv[0] is its name by convention, and the array ends with NULL.' },
      { term: 'PATH', meaning: 'An environment variable listing the directories where execvp and the shell look for a program.' },
      { term: 'Exit status 127', meaning: 'The shell\'s status for "command not found"; a child whose exec failed exits with it by convention.' },
    ],
    lab: { id: 'm9-proctree', props: { scenario: 'exec' }, caption: 'Step through "fork + exec": the child keeps its PID while its program changes. Compare the boxes before and after the exec step.' },
    program: { realOnly: true, code: String.raw`#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    printf("parent: starting a child that runs /bin/sh\n");
    fflush(stdout);
    pid_t pid = fork();
    if (pid == 0) {
        char me[32];
        snprintf(me, sizeof me, "%d", (int)getpid());   // the child's PID, as text
        // sh compares its own PID ($$) with the number we pass it ($1)
        char *argv[] = {"sh", "-c", "[ $$ = $1 ] && echo 'sh: same PID as before exec'",
                        "sh", me, NULL};
        execv("/bin/sh", argv);           // on success, this never returns
        perror("execv");                  // only reached if exec failed
        _exit(127);
    }
    waitpid(pid, NULL, 0);
    printf("parent: the child has finished\n");
    return 0;
}
`, note: 'Runs for real. The middle line is printed by /bin/sh, not by our program: after execv the child runs the shell. The shell prints it only if its PID ($$) equals the PID the child had before exec, so the line proves the PID did not change. perror and _exit(127) never run, because execv succeeded. In the System calls tab, look for execve("/bin/sh", ...) in the child.' },
    internals: [
      '**Load.** exec loads the new program\'s ELF file, builds a fresh stack holding argv and the environment, and starts it at its entry point.',
      '**Discard.** Everything in the old program\'s memory is thrown away, including the stdio buffers. Text that printf had collected but not written is lost (see the debug challenge).',
      '**Keep.** File descriptors stay open unless marked close-on-exec. The current directory and user IDs stay. Signals with handlers are reset to their default action, since the handler code no longer exists; ignored signals stay ignored. This is what lets a shell set up a child\'s open files, for example send its output to a file, between fork and exec.',
      '**Fail.** When exec fails it returns -1 and sets errno: `ENOENT` when the file does not exist, `EACCES` when it is not executable. Details (optional): `sh -c "text" name arg` runs the text as a command; the word after the text becomes `$0` and the next one `$1`.',
    ],
    experiments: [
      'Example 1: `char *argv[] = {"echo", "hi", NULL}; execv("/bin/echo", argv);` makes the process print `hi` and end. A printf after execv never runs.',
      'Example 2: `execv("/bin/nosuchprog", argv);` returns -1 with errno ENOENT. `perror("execv")` prints `execv: No such file or directory`, and the code after it runs.',
      'Example 3: `execvp("echo", argv)` finds `/usr/bin/echo` or `/bin/echo` by searching the directories in PATH. `execv("echo", argv)` would look only for a file named echo in the current directory.',
      'In the program, change "/bin/sh" to "/bin/nosuchsh". Which lines are printed now, and which exit status would the parent see?',
    ],
    debug: {
      brief: 'A program does `printf("running ls\\n");` and then `execvp("ls", argv);`. On a terminal it prints "running ls" followed by the listing. Run as `./a.out > out.txt`, the file contains only the listing. Where did the line go?',
      hint: 'Where is "running ls\\n" when stdout is a file, and what happens to the process\'s memory during exec?',
      rootCause: 'When stdout is a file it is fully buffered, so printf only stored the line in the stdio buffer in the process\'s memory. exec replaced that memory with the new program, and the buffer was thrown away unwritten. On a terminal the newline had already written it.',
      fix: 'Call `fflush(stdout);` before exec.',
    },
    quiz: [
      { q: 'A child calls execv("/bin/echo", argv) and it succeeds. What is true afterwards?', options: ['echo runs with the same PID; the code after execv never runs', 'echo runs in a new process with a new PID', 'execv returns 0 and the child continues', 'The parent is replaced by echo'], answer: 0, explain: 'exec replaces the program inside the same process. On success it does not return.' },
      { q: 'What must the last element of the argv array passed to execv be?', options: ['NULL', 'An empty string ""', 'The program\'s path', '"\\0"'], answer: 0, explain: 'exec reads strings until it finds a NULL pointer; that is how it knows how many arguments there are.' },
      { q: 'What is the difference between execv and execvp?', options: ['execvp searches the directories in PATH for the program; execv needs a path', 'execvp creates a new process; execv does not', 'execv returns on success; execvp does not', 'execvp takes the arguments as a list instead of an array'], answer: 0, explain: 'The p stands for PATH. Neither creates a process, and neither returns on success.' },
      { q: 'What happens to a file descriptor that was open before exec (and not marked close-on-exec)?', options: ['It stays open in the new program, with the same number', 'It is closed', 'It is renumbered from 0', 'It becomes read-only'], answer: 0, explain: 'exec keeps the process\'s file descriptor table. That is how the new program receives a redirected stdin or stdout.' },
    ],
    practical: { task: 'execv returned -1 because the file does not exist. Which errno name does it set?', accept: ['enoent'], hint: 'perror prints it as "No such file or directory".', explain: 'ENOENT means "no such file or directory".' },
  }),

  L({
    id: 'm9-fork.3', title: 'Exit',
    summary: 'A process ends with exit(status), which flushes stdio first, or with _exit(status), which goes straight to the kernel.',
    prerequisites: ['m9-fork.2'],
    intro: [
      'A process ends by returning from `main` or by calling **exit(status)**. Returning a value from main is the same as calling exit with it. The **exit status** is a small number for whoever started the process: **0 means success, anything else means failure**. Only the low 8 bits are kept, so it is 0–255. In a shell, `echo $?` shows the status of the last command.',
      '`exit()` is a library function that tidies up first. It runs the functions registered with **atexit**, **flushes the stdio buffers** (writes out text printf has collected) and closes the streams, then asks the kernel to end the process. **_exit(status)** is the system call alone: no flushing, no atexit handlers.',
      'A forked child usually ends with `_exit`. It holds a copy of the parent\'s stdio buffers, and flushing them could print the parent\'s text a second time. The program shows the difference: each child prints text with no newline, so it is still in the buffer when the child ends.',
    ],
    terms: [
      { term: 'exit(status)', meaning: 'Ends the process after running atexit handlers and flushing stdio buffers.' },
      { term: '_exit(status)', meaning: 'Ends the process at once with the system call; stdio buffers are not flushed.' },
      { term: 'Exit status', meaning: 'A number from 0 to 255 that a process leaves for whoever started it; 0 means success.' },
      { term: 'atexit', meaning: 'Registers a function that exit() calls before the process ends.' },
    ],
    lab: { id: 'm9-proctree', props: { scenario: 'forkloop' }, caption: 'Step through "fork in a loop without exit": a child that does not exit continues the loop and forks too. Count the processes after each iteration.' },
    program: { realOnly: true, code: String.raw`#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    printf("parent: two children, each prints text with no newline\n");
    fflush(stdout);                       // nothing of ours is left in the buffer
    pid_t a = fork();
    if (a == 0) {
        printf("[child 1 ends with exit]");   // waits in child 1's stdio buffer
        exit(0);                              // exit flushes the buffer: the text appears
    }
    waitpid(a, NULL, 0);
    pid_t b = fork();
    if (b == 0) {
        printf("[child 2 ends with _exit]");  // waits in child 2's stdio buffer
        _exit(0);                             // _exit skips stdio: the text is lost
    }
    waitpid(b, NULL, 0);
    printf("\nparent: only child 1's text was printed\n");
    return 0;
}
`, note: 'Runs for real. Both children call printf with text that has no newline, so the text waits in the child\'s stdio buffer. Child 1 calls exit, which flushes the buffer: its text appears. Child 2 calls _exit, which ends the process without flushing: its text is never written. The parent waits for each child before going on, so the order is fixed.' },
    internals: [
      '**End.** glibc\'s `exit()` finishes with the `exit_group` system call, which ends every thread of the process. `_exit()` calls `exit_group` directly.',
      '**Clean up.** The kernel closes all file descriptors and frees the memory. It keeps only a small record with the exit status for the parent (m9-fork.4).',
      '**Truncate.** Only the low 8 bits of the status survive: `exit(300)` leaves 300 & 255 = 44, and `exit(-1)` leaves 255. Use small numbers, or `EXIT_SUCCESS` (0) and `EXIT_FAILURE` (1) from stdlib.h.',
      '**Runaway child.** A child that never ends is a common bug. It falls out of its `if (pid == 0)` branch and runs the parent\'s code too, including any loop that forks. Ending the child\'s branch with `_exit(0)` keeps it out.',
    ],
    experiments: [
      'Example 1: `int main(void) { return 3; }` then, in the shell, `echo $?` prints `3`. Returning from main is the same as exit(3).',
      'Example 2: `int main(void) { return 300; }` then `echo $?` prints `44`. Only the low 8 bits of 300 are kept.',
      'Example 3: `printf("bye"); _exit(0);` prints nothing. "bye" has no newline, so it is still in the stdio buffer, and _exit does not flush it. With `exit(0)` instead, "bye" is printed.',
      'Register a function with `atexit` in the program before the forks. How many times does it run, and from which processes?',
    ],
    debug: {
      brief: 'This loop is meant to start exactly 2 worker children. It prints "worker" 3 times and "process finished" 4 times.\n```\nfor (int i = 0; i < 2; i++) {\n    pid_t pid = fork();\n    if (pid == 0) {\n        printf("worker %d running\\n", i);\n        fflush(stdout);\n    }\n}\nwhile (wait(NULL) > 0) { }\nprintf("process finished\\n");\n```',
      hint: 'After the child prints its line, where does it continue? Draw the processes after i = 0 and after i = 1.',
      rootCause: 'The child does not exit, so it continues the loop. At i = 0 the parent creates worker 0. At i = 1 both the parent and worker 0 call fork, creating two "worker 1" processes. That is 4 processes in total, 3 of which printed a worker line, and all 4 reach the last printf.',
      fix: 'End the child\'s branch with `_exit(0);` after its work, so only the original parent goes round the loop.',
    },
    quiz: [
      { q: 'What is the difference between exit(0) and _exit(0)?', options: ['exit flushes stdio buffers and runs atexit handlers first; _exit ends the process at once', '_exit flushes stdio buffers; exit does not', 'exit ends only the current function', 'There is none: they are two names for the same function'], answer: 0, explain: 'exit is the library function that tidies up, then calls the kernel; _exit is the system call alone.' },
      { q: 'A program ends with exit(300). What does the shell show for `echo $?`?', options: ['44', '300', '255', '0'], answer: 0, explain: 'Only the low 8 bits are kept: 300 - 256 = 44.' },
      { q: 'What does this child print?', code: `if (fork() == 0) {
    printf("bye");
    _exit(0);
}`, options: ['Nothing', 'bye', 'bye twice', 'It does not compile'], answer: 0, explain: '"bye" has no newline, so it waits in the stdio buffer, and _exit ends the process without flushing it.' },
      { q: 'Which exit status means success?', options: ['0', '1', '255', 'Any positive number'], answer: 0, explain: '0 (EXIT_SUCCESS) means success; any other value means some kind of failure.' },
    ],
    practical: { task: 'A program\'s main ends with return 258;. What number does `echo $?` print afterwards?', accept: ['2'], hint: 'Keep only the low 8 bits: subtract 256.', explain: '258 & 255 = 2.' },
  }),

  L({
    id: 'm9-fork.4', title: 'Wait',
    summary: 'waitpid sleeps until a child ends, then fills in a status that says whether it exited or was killed by a signal.',
    prerequisites: ['m9-fork.3'],
    intro: [
      'When a child ends, the kernel frees its memory but keeps its PID and exit status until the parent collects them with **wait / waitpid**. A finished child whose status nobody has collected is a **zombie**. To **reap** it is to collect that status; after that the child is gone completely. A child whose parent ends first is an **orphan**, and PID 1 adopts and reaps it.',
      '`waitpid(pid, &status, 0)` sleeps until that child ends, then returns its PID and fills in `status`. The int packs several facts, so macros decode it. **WIFEXITED(status)** is true when the child ended normally; then **WEXITSTATUS(status)** is its exit code. **WIFSIGNALED(status)** is true when a **signal** killed it; then **WTERMSIG(status)** is the signal number. `wait(&status)` waits for any one child.',
      'With no children left, wait returns -1 and sets errno to `ECHILD`. That gives the usual loop for reaping every child: `while (wait(NULL) > 0) { }`. The program ends one child normally with status 7. It ends the other with SIGTERM (number 15), sent with **kill(pid, sig)**.',
    ],
    terms: [
      { term: 'wait / waitpid', meaning: 'Sleep until a child ends (any child / a given one) and collect its status.' },
      { term: 'Zombie', meaning: 'A process that has ended but whose parent has not collected its status yet. ps shows it as <defunct>, state Z.' },
      { term: 'Reap', meaning: 'Collect a dead child\'s status with wait or waitpid; this removes the zombie.' },
      { term: 'Signal', meaning: 'A small numbered notification the kernel delivers to a process; many end the process by default.' },
      { term: 'kill(pid, sig)', meaning: 'Sends signal sig to process pid. SIGTERM (15) asks a process to end; its default action ends it.' },
      { term: 'Orphan', meaning: 'A process whose parent ended first. PID 1 (or a "subreaper") adopts and reaps it.' },
    ],
    lab: { id: 'm9-proctree', props: { scenario: 'nowait' }, caption: 'Step through "Parent forgets to wait": each child that exits stays as a zombie. Then pick "Parent exits first" to see an orphan adopted by PID 1.' },
    program: { realOnly: true, code: String.raw`#define _GNU_SOURCE
#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int status;
    pid_t a = fork();
    if (a == 0) exit(7);                  // child 1: a normal exit with status 7
    pid_t b = fork();
    if (b == 0) { pause(); _exit(0); }    // child 2: sleeps until a signal arrives
    kill(b, SIGTERM);                     // SIGTERM's default action ends child 2
    waitpid(a, &status, 0);
    if (WIFEXITED(status))
        printf("child 1 exited normally, status %d\n", WEXITSTATUS(status));
    waitpid(b, &status, 0);
    if (WIFSIGNALED(status))
        printf("child 2 was killed by signal %d\n", WTERMSIG(status));
    pid_t r = wait(NULL);                 // no children are left
    printf("wait now returns %d, errno is ECHILD: %s\n", (int)r, errno == ECHILD ? "yes" : "no");
    return 0;
}
`, note: 'Runs for real. Only the parent prints, and only after each waitpid has returned, so the order is fixed. waitpid(a, ...) reports a normal exit with code 7; waitpid(b, ...) reports death by signal 15 (SIGTERM), so WIFEXITED is false for it. The last wait finds no children and fails with ECHILD. In the System calls tab the waits appear as wait4.' },
    internals: [
      '**Zombie.** A zombie holds no memory and no open files, only its PID and a small record with the exit status and resource usage. A few are harmless. Thousands mean a parent that never waits, and they can use up the PID space.',
      '**Re-parent.** When a parent ends first, its children are re-parented to PID 1, or to the nearest ancestor marked as a "child subreaper", which reaps them.',
      '**Notify.** When a child ends, the kernel sends the parent the signal **SIGCHLD**. A server that forks many children reaps them without sleeping: `waitpid(-1, &status, WNOHANG)` in a loop. -1 means any child, and WNOHANG makes waitpid return 0 at once when no child has finished yet.',
      '**Report.** Shells report a death by signal S as status 128 + S. So 143 means SIGTERM (15), 137 SIGKILL (9) and 139 SIGSEGV (11).',
    ],
    experiments: [
      'Example 1: a child calls `exit(3)`. After `waitpid(pid, &st, 0)`, `WIFEXITED(st)` is true and `WEXITSTATUS(st)` is 3.',
      'Example 2: a child is killed with `kill(pid, SIGKILL)`. `WIFSIGNALED(st)` is true, `WTERMSIG(st)` is 9, and `WIFEXITED(st)` is false.',
      'Example 3: a parent with no children calls `wait(NULL)`. It returns -1 at once with errno ECHILD instead of sleeping.',
      'In the program, change SIGTERM to SIGKILL. What does the second line print now?',
    ],
    debug: {
      brief: 'A server forks one child per request, and each child ends with _exit(0) when its work is done. The server never calls wait. After a day, `ps` lists hundreds of its children marked <defunct>, and fork starts failing. What are they, and how do you fix it?',
      hint: 'What does the kernel keep after a child ends, and who removes it?',
      rootCause: 'Each finished child stays a zombie until its parent collects its status. The server never waits, so the zombies pile up, each holding a PID, until the user\'s process limit or the PID space runs out and fork fails.',
      fix: 'Reap finished children regularly, for example in the main loop: `while (waitpid(-1, NULL, WNOHANG) > 0) { }`.',
    },
    quiz: [
      { q: 'A child has ended, but its parent is still running and has not called wait. What is the child?', options: ['A zombie', 'An orphan', 'A daemon', 'Gone completely'], answer: 0, explain: 'Its memory is freed, but its PID and exit status are kept until the parent waits for it.' },
      { q: 'A child calls exit(7). After waitpid(pid, &st, 0), what is WEXITSTATUS(st)?', options: ['7', '0', '1792', '-1'], answer: 0, explain: 'WEXITSTATUS extracts the exit code from the packed status (the raw int is 7 << 8 = 1792, which is why you use the macro).' },
      { q: 'A process has no children and calls wait(NULL). What happens?', options: ['It returns -1 with errno ECHILD', 'It sleeps forever', 'It returns 0', 'It waits for its own parent'], answer: 0, explain: 'There is nothing to wait for, so wait fails at once with ECHILD.' },
      { q: 'A shell reports that a command ended with status 137. What happened?', options: ['It was killed by signal 9 (SIGKILL)', 'It returned 37 from main', 'It was stopped with Ctrl-Z', 'It ran out of stack'], answer: 0, explain: 'Shells report 128 + the signal number: 137 - 128 = 9, SIGKILL. (A program could also call exit(137), but the usual meaning is the signal.)' },
    ],
    practical: { task: 'A shell reports that a command ended with exit status 139. Which signal killed it? Give the signal name.', accept: ['sigsegv', 'segv', '11', 'signal 11'], hint: 'Shells report 128 + the signal number.', explain: '139 - 128 = 11, which is SIGSEGV on Linux: the program made an invalid memory access.' },
  }),
];
