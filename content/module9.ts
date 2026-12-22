import { Lesson } from '../lib/lesson-types';

// Module 9: Linux system programming. Every program is real C (gcc + gdb in the sandbox); the
// "System calls" tab shows the strace -f output of the run. Outputs quoted in the text were
// produced on x86-64 Linux (kernel 7.0, glibc 2.36 in the sandbox and 2.39 on the host).
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 9, status: 'ready' });

export const module9: Lesson[] = [
  /* ------------------------------------------------------------------ 1 */
  L({
    id: 'm9-fileio', title: 'open, read, write, close and file offsets', level: 'beginner',
    summary: 'Four system calls do all file I/O: open, read, write and close. A file descriptor names the open file, and the file offset marks where the next transfer starts.',
    prerequisites: ['m3-functions', 'm3-strings', 'm3-arrays'],
    intro: [
      'Every byte a Linux program reads or writes passes through the kernel. `printf` and `fgets` are conveniences on top. Underneath, each comes down to a **system call**: a request to the kernel. Four of them do all file I/O. `open` asks for access to a file, `read` copies bytes from it into your buffer, `write` copies bytes from your buffer into it, and `close` gives the access back. They are POSIX functions from `<fcntl.h>` and `<unistd.h>`, and they work the same on files, pipes, terminals, sockets and devices.',
      '`open` returns a **file descriptor** (fd): a small non-negative integer, an index into a per-process table the kernel keeps for you. A process normally starts with three fds open: **0 = stdin (standard input), 1 = stdout (standard output), 2 = stderr (standard error)**. POSIX guarantees that `open` returns the **lowest free** number, so the first file you open is typically fd 3. Flags choose how: **O_CREAT** creates the file if missing, **O_TRUNC** empties it, **O_RDWR** opens it for reading and writing. On failure the calls return -1 and set **errno** to say why: `ENOENT` (no such file), `EACCES` (permission denied), `EBADF` (not an open fd).',
      'The kernel keeps a **file offset** for each opened file: where the next `read` or `write` starts. Each transfer moves it forward by the number of bytes moved. So a `read` right after a `write` returns 0: the offset already sits at the end of the data. **lseek** moves it explicitly. In `lseek(fd, offset, whence)`, `SEEK_SET` counts from the start, `SEEK_CUR` from the current position, `SEEK_END` from the end.',
      '`read` and `write` are **byte-oriented** and may move **fewer** bytes than you asked for: a **short read** or short write. `read` returns the number of bytes it copied, **0 at end of file**, or -1 on error. It never adds a `\\0` terminator, so the buffer is not a C string. **Always loop, and always use the return value.** Shells, servers and the SONiC daemons all read sockets and pipes with exactly this loop.',
    ],
    terms: [
      { term: 'System call', meaning: 'A request from a program to the kernel, such as open or read. The CPU switches into kernel mode and back.' },
      { term: 'File descriptor (fd)', meaning: 'A small integer naming an open file, pipe, socket or device in one process: an index into its fd table.' },
      { term: 'stdin / stdout / stderr', meaning: 'fds 0, 1 and 2, opened for every process by whoever started it (usually the shell).' },
      { term: 'File offset', meaning: 'Where the next read or write starts. read and write advance it.' },
      { term: 'lseek', meaning: 'Moves the file offset without transferring data. Returns the new offset.' },
      { term: 'O_CREAT, O_TRUNC, O_RDWR', meaning: 'open flags: create the file if missing, empty it, open for reading and writing. The third argument (0644) sets a new file\'s permissions.' },
      { term: 'errno', meaning: 'Set by a failing call to a code such as ENOENT or EBADF. strerror(errno) turns it into text.' },
      { term: 'Short read / short write', meaning: 'Fewer bytes transferred than requested. Normal, not an error: the caller loops.' },
      { term: 'End of file (EOF)', meaning: 'read returns 0: there is nothing more to read at this offset.' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'offsets' }, caption: 'Step through open, write, read, lseek and close. Watch the fd appear in the process\'s table, the offset in the kernel\'s open file description move with every call, and the bytes of the file with the offset marked under them. Try the other examples, or edit the script.' },
    program: { realOnly: true, note: 'Open the "System calls" tab after running: every printf line corresponds to real openat, write, read, lseek and close calls. Notice that glibc\'s open() is the openat system call, and that printf itself ends in a write(1, ...).', code: String.raw`#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    const char *path = "/tmp/m9-offsets.txt";

    // open: create the file if needed, empty it, open it for reading and writing
    int fd = open(path, O_RDWR | O_CREAT | O_TRUNC, 0644);
    if (fd < 0) { perror("open"); return 1; }
    printf("open returned fd %d\n", fd);          // 0, 1, 2 are taken: the lowest free number is 3

    // write: copies bytes from our buffer into the file at the current offset
    const char *msg = "hello, file\n";
    ssize_t n = write(fd, msg, strlen(msg));
    printf("write returned %zd, offset is now %ld\n", n, (long)lseek(fd, 0, SEEK_CUR));

    // read now starts at the end of the data: there is nothing left to read
    char buf[32];
    n = read(fd, buf, sizeof buf);
    printf("read at the end returned %zd (end of file)\n", n);

    // move the offset back to byte 7 and read again
    off_t pos = lseek(fd, 7, SEEK_SET);
    n = read(fd, buf, 4);                          // asks for 4 bytes; read does not add a '\0'
    printf("lseek to %ld, read returned %zd: \"%.*s\"\n", (long)pos, n, (int)n, buf);
    printf("offset is now %ld\n", (long)lseek(fd, 0, SEEK_CUR));

    // a loop that reads the whole file in small pieces, the way real code must
    lseek(fd, 0, SEEK_SET);
    size_t total = 0;
    while ((n = read(fd, buf, 5)) > 0) {
        printf("  chunk of %zd bytes\n", n);
        total += (size_t)n;
    }
    printf("total %zu bytes, last read returned %zd\n", total, n);

    // close releases the descriptor; the number can be reused by the next open
    printf("close returned %d\n", close(fd));
    n = read(fd, buf, 1);
    printf("read on a closed fd returned %zd: %s\n", n, strerror(errno));
    unlink(path);
    return 0;
}
` },
    internals: [
      '**Three levels.** Each process has an **fd table**, an array indexed by fd. Each slot points to an **open file description** (Linux: `struct file`), which holds the **offset**, the access mode and status flags such as `O_APPEND`. That points to the file itself, its **inode**. One `open` call creates one new open file description. The lab shows all three levels.',
      '**Open.** Under strace (the System calls tab) you see `openat(AT_FDCWD, "/tmp/m9-offsets.txt", O_RDWR|O_CREAT|O_TRUNC, 0644) = 3`. glibc implements `open` with the `openat` system call; `AT_FDCWD` means "relative to the current directory". The process **umask** (commonly 022) reduces the mode 0644, so you cannot accidentally create a world-writable file.',
      '**Transfer.** A system call is not free. The CPU switches to kernel mode, the kernel checks the arguments, copies the data and switches back. Reading one byte per `read` makes one system call per byte. That is why stdio (`fread`, `printf`, `fgets`) keeps a buffer in user space, typically a few KiB, and calls `read`/`write` only when it is empty or full.',
      '**Short transfers.** Reads of a regular file are short only at the end of the file (or when a signal interrupts them). Reads of pipes, terminals and sockets are short whenever less data is available, which is common. `write` to a regular file normally writes everything, but on a full disk, a pipe or a socket it can be partial too. The standard pattern loops until all bytes are done, retrying on `EINTR`.',
      '**Close.** After `close(fd)` the number is free, and the next `open` may reuse it. Using an fd after closing it is a classic bug: if another part of the program has meanwhile opened something that got the same number, your `write` silently lands in the wrong file. `close` drops one reference. The open file description is freed only when the last fd referring to it is closed.',
    ],
    experiments: [
      'In the program, change the second `read(fd, buf, 4)` to read 20 bytes. How many bytes does it return, and why?',
      'Change `lseek(fd, 7, SEEK_SET)` to `lseek(fd, -5, SEEK_END)`. Predict what is read.',
      'Remove `O_TRUNC` and run twice. The program still prints the same values. What would change if the second run wrote a shorter message?',
      'In the lab, run the "dup vs a second open" example. Two opens of one file have two offsets; a dup shares one.',
      'Open a file that does not exist, without `O_CREAT`, and print `strerror(errno)`.',
    ],
    debug: {
      brief: 'This copy function copies a 12-byte file through an 8-byte buffer, but the copy is 16 bytes long.',
      code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <sys/stat.h>
#include <unistd.h>

// Copy src to dst through an 8-byte buffer.
static void copy(const char *src, const char *dst) {
    int in = open(src, O_RDONLY);
    int out = open(dst, O_WRONLY | O_CREAT | O_TRUNC, 0644);
    char buf[8];
    while (read(in, buf, sizeof buf) > 0) {
        write(out, buf, sizeof buf);          // BUG: writes 8 bytes even when read returned fewer
    }
    close(in);
    close(out);
}

static long size_of(const char *path) {
    struct stat st;
    stat(path, &st);
    return (long)st.st_size;
}

int main(void) {
    int fd = open("/tmp/m9-src.txt", O_WRONLY | O_CREAT | O_TRUNC, 0644);
    write(fd, "hello, file\n", 12);
    close(fd);

    copy("/tmp/m9-src.txt", "/tmp/m9-dst.txt");
    printf("source: %ld bytes, copy: %ld bytes\n", size_of("/tmp/m9-src.txt"), size_of("/tmp/m9-dst.txt"));
    unlink("/tmp/m9-src.txt");
    unlink("/tmp/m9-dst.txt");
    return 0;
}
`, realOnly: true,
      hint: 'What does read return the second time round? How many bytes does write then write?',
      rootCause: 'The first read returns 8, the second returns 4 (only 4 bytes remain). The loop ignores the return value and always writes `sizeof buf` = 8 bytes, so the second write sends the 4 new bytes plus 4 stale bytes left in the buffer from the first read: 8 + 8 = 16.',
      fix: 'Keep the count: `ssize_t n; while ((n = read(in, buf, sizeof buf)) > 0) write(out, buf, (size_t)n);` Robust code also checks for n < 0 and loops over partial writes.',
    },
    quiz: [
      { q: 'A process has only fds 0, 1 and 2 open. It opens a.txt, opens b.txt, closes the fd of a.txt, then opens c.txt. Which fd does c.txt get?', options: ['3', '4', '5', '2'], answer: 0, explain: 'a.txt got 3, b.txt got 4. After close(3), the lowest free number is 3 again, and POSIX requires open to return the lowest free fd.' },
      { q: 'A file holds "hello world\\n" (12 bytes). The program opens it, then calls read(fd, buf, 100). What does read return?', options: ['100', '12', '0', '-1'], answer: 1, explain: 'read returns the number of bytes actually copied. Only 12 exist, so it returns 12 — a short read, not an error. The next call returns 0 (end of file).' },
      { q: 'After `write(fd, "abcdef", 6)` on a freshly truncated file, the program immediately calls `read(fd, buf, 6)`. What does read return?', options: ['6, "abcdef"', '0', '-1 with EBADF', 'It blocks'], answer: 1, explain: 'The write moved the shared offset to 6, the end of the file. read starts there and finds nothing: it returns 0. lseek(fd, 0, SEEK_SET) first would read the data back.' },
      { q: 'What does read put after the bytes it copies into buf?', options: ['A \\0 terminator', 'A newline', 'Nothing: only the bytes it read', 'The value of EOF (-1)'], answer: 2, explain: 'read is byte-oriented; it knows nothing about C strings. Print the data with printf("%.*s", (int)n, buf) or add the terminator yourself.' },
    ],
    practical: { task: 'An fd\'s offset is 10 in a 50-byte file. You call lseek(fd, -4, SEEK_END). What does lseek return?', accept: ['46'], hint: 'SEEK_END counts from the end of the file.', explain: 'The new offset is size + (-4) = 50 - 4 = 46, and lseek returns the new offset. The old offset (10) does not matter for SEEK_END.' },
  }),

  /* ------------------------------------------------------------------ 2 */
  L({
    id: 'm9-fork', title: 'fork, exec, wait and exit', level: 'beginner',
    summary: 'Linux starts a program in two steps: fork copies the caller, exec replaces its program. exit ends a process, and wait collects its exit status.',
    prerequisites: ['m9-fileio'],
    intro: [
      'Linux has no single "run this program" system call. It takes two steps. **fork** makes a new process that is an almost exact copy of the caller: same code, same memory contents, same open files, same position in the code. **exec** (the `execve` system call and wrappers such as `execv` and `execvp`) then **replaces** the program running in a **process** with a new one. Every shell command you type is a fork followed by an exec.',
      'After `fork`, two processes return from the same call, and the **return value** tells them apart: **the parent gets the child\'s PID, the child gets 0**, and -1 means fork failed. A **PID** (process ID) is a positive number. So the code always looks like `pid_t pid = fork(); if (pid == 0) { /* child */ } else { /* parent */ }`.',
      'A process ends by returning from `main` or by calling **exit**, as in `exit(status)`. The low 8 bits of status (0–255) are its exit status; 0 means success. The kernel keeps the PID and exit status until the parent collects them with **wait** or **waitpid**. Until then the finished process is a **zombie**. When a child ends, the kernel sends the parent **SIGCHLD**. A child whose parent ended first is an **orphan**: PID 1 adopts and reaps it. Macros decode the status: `WIFEXITED(status)` and `WEXITSTATUS(status)` for a normal exit, `WIFSIGNALED` and `WTERMSIG` for a process killed by a signal.',
      'exec does **not** create a process. The PID stays the same, open file descriptors stay open, and only the code and memory are replaced. **On success exec never returns.** If it returns, it failed (for example `ENOENT`, no such file), and the child must exit, usually with status 127 as shells do. This split lets a shell adjust the child between fork and exec: redirect its output, change its directory.',
    ],
    terms: [
      { term: 'Process', meaning: 'A running program: its memory, registers, open files and a PID.' },
      { term: 'PID / PPID', meaning: 'Process ID, and the PID of its parent: getpid(), getppid().' },
      { term: 'fork', meaning: 'Creates a child that is a copy of the caller. Returns the child\'s PID to the parent and 0 to the child.' },
      { term: 'exec (execve, execv, execvp...)', meaning: 'Replaces the calling process\'s program. Same PID; no return on success. The p versions search PATH.' },
      { term: 'exit / _exit', meaning: 'End the process with a status. exit() first flushes stdio buffers and runs atexit handlers; _exit() goes straight to the kernel.' },
      { term: 'wait / waitpid', meaning: 'Sleeps until a child ends and collects its exit status.' },
      { term: 'Zombie', meaning: 'An ended process whose parent has not called wait yet. Only its PID and status remain.' },
      { term: 'Orphan', meaning: 'A process whose parent ended first. PID 1 (or a "subreaper") adopts and reaps it.' },
      { term: 'SIGCHLD', meaning: 'The signal the kernel sends a parent when a child stops or ends.' },
    ],
    lab: { id: 'm9-proctree', props: { scenario: 'forkwait' }, caption: 'Pick a scenario and step through it: fork returning two values, a child becoming a zombie when it exits, wait reaping it, exec keeping the PID, an orphan adopted by PID 1, and what a fork loop without exit does. Change the number of children and the exit codes.' },
    program: { realOnly: true, note: 'The System calls tab shows fork as clone(...), the child\'s execve("/bin/echo", ...), and the parent\'s wait4 calls. Lines from different processes are prefixed with their PIDs.', code: String.raw`#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    // stdout is a pipe or file here, so printf would buffer whole blocks. Line buffering
    // flushes at every '\n', so no unwritten text is copied into the children by fork.
    setvbuf(stdout, NULL, _IOLBF, 0);
    printf("parent: I am the only process so far\n");

    // child 1: keeps running our program, then exits with status 7
    pid_t a = fork();
    if (a < 0) { perror("fork"); return 1; }
    if (a == 0) {
        printf("child 1: fork returned 0 to me; my parent is the original process\n");
        exit(7);                                     // the status goes to the parent's wait
    }
    int status;
    pid_t done = waitpid(a, &status, 0);             // sleep until child 1 has exited
    if (done == a && WIFEXITED(status))
        printf("parent: child 1 exited with status %d\n", WEXITSTATUS(status));

    // child 2: replaces its program with /bin/echo using execv
    pid_t b = fork();
    if (b == 0) {
        char *argv[] = {"echo", "child 2: now running /bin/echo, same PID", NULL};
        execv("/bin/echo", argv);
        perror("execv");                             // only reached if exec failed
        _exit(127);
    }
    waitpid(b, &status, 0);
    printf("parent: child 2 exited with status %d\n", WEXITSTATUS(status));

    // child 3: exec fails because the program does not exist
    pid_t c = fork();
    if (c == 0) {
        char *argv[] = {"nosuchprog", NULL};
        execv("/bin/nosuchprog", argv);
        printf("child 3: execv failed, so this line still runs\n");
        _exit(127);
    }
    waitpid(c, &status, 0);
    printf("parent: child 3 exited with status %d\n", WEXITSTATUS(status));

    // no children are left: wait fails with ECHILD
    printf("parent: wait now returns %d\n", (int)wait(NULL));
    return 0;
}
` },
    internals: [
      '**Fork.** On Linux, glibc\'s `fork()` uses the `clone` system call. The child gets a copy of the parent\'s address space, but the kernel copies no memory up front. Both processes share the physical pages, marked read-only, and a page is copied only when one of them writes to it: **copy-on-write**. So fork is fast even for large processes, and an exec right after fork wastes almost nothing.',
      '**Inherit.** The child inherits memory contents, open file descriptors (pointing at the **same** open file descriptions, so offsets are shared), current directory, environment, signal dispositions and mask, and user and group IDs. What differs: its PID and PPID, the return value of fork, pending signals (cleared) and timers. Only the thread that called fork exists in the child.',
      '**Buffers.** stdio buffers live in process memory, so fork copies them too. Unflushed `printf` output in the parent is printed twice: once by each process when it exits. That is why the program calls `setvbuf(stdout, NULL, _IOLBF, 0)` (flush at every newline). On a terminal stdout is line-buffered already; to a pipe or file it is **fully buffered**, so the bug appears only when output is redirected. Children that must not flush the parent\'s buffer use `_exit` instead of `exit`.',
      '**Exec.** exec loads the new program\'s ELF file, builds a fresh stack with `argv` and the environment, and starts it at its entry point. fds stay open unless marked close-on-exec. Signals with handlers reset to their default (the handler code no longer exists); ignored signals stay ignored. The kernel reports a missing program as `ENOENT` and a file without execute permission as `EACCES`.',
      '**Wait.** The status word holds more than the exit code. `waitpid` fills in an int whose bits encode "exited with code N" or "killed by signal S" (or stopped). Shells show death by signal S as status 128 + S, so 137 means SIGKILL (9) and 139 means SIGSEGV (11). `waitpid(-1, &st, WNOHANG)` checks for any finished child without sleeping; that is how servers reap children from their main loop.',
    ],
    experiments: [
      'Remove the `setvbuf` line and run. Which lines appear twice, and why only those?',
      'Change `exit(7)` to `exit(300)`. What status does the parent print? (Only 8 bits survive: 300 mod 256 = 44.)',
      'In child 1, replace `exit(7)` with `abort()` and print WIFSIGNALED / WTERMSIG in the parent.',
      'In the lab, choose "Parent forgets to wait" with 3 children and count the zombies. Then choose "Parent exits first" to see an orphan adopted by PID 1.',
      'Use execvp("ls", argv) instead of execv. The p version searches the directories in PATH, so you do not need "/bin/".',
    ],
    debug: {
      brief: 'The plan was to start exactly 2 worker children. Instead the program prints "worker" 3 times and "process finished" 4 times.',
      code: String.raw`#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

// Intended: start exactly 2 worker children, then the parent waits for them.
int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);
    for (int i = 0; i < 2; i++) {
        pid_t pid = fork();
        if (pid == 0) {
            printf("worker %d running\n", i);
            // BUG: the child does its work and falls back into the loop
        }
    }
    while (wait(NULL) > 0) {
        // reap every child this process created
    }
    printf("process finished\n");
    return 0;
}
`, realOnly: true,
      hint: 'After the child prints its line, where does it continue? Draw the processes after i = 0 and after i = 1.',
      rootCause: 'The child does not exit, so it continues the loop. At i = 0 the parent creates worker 0. At i = 1 BOTH the parent and worker 0 call fork, creating two "worker 1" processes. That is 4 processes in total (2 to the power of the number of iterations), 3 of which printed a worker line, and all 4 reach the end.',
      fix: 'End the child\'s branch with `_exit(0)` (or `exit(0)`), so only the original parent goes round the loop. The lab\'s "fork in a loop without exit" scenario shows the doubling.',
    },
    quiz: [
      { q: 'What does fork() return in the child process?', options: ['The child\'s PID', 'The parent\'s PID', '0', '-1'], answer: 2, explain: 'fork returns 0 in the child and the child\'s PID in the parent. The child can learn its own PID with getpid() and its parent\'s with getppid().' },
      { q: 'A child calls execv("/bin/echo", argv) and it succeeds. What is true afterwards?', options: ['echo runs in a new process with a new PID', 'echo runs with the same PID; the code after execv never runs', 'execv returns 0 and the child continues', 'The parent is replaced by echo'], answer: 1, explain: 'exec replaces the program inside the same process. On success it does not return, so the lines after it run only if exec failed.' },
      { q: 'A child has exited but its parent is still running and has not called wait. What is the child?', options: ['An orphan', 'A zombie', 'A daemon', 'Gone completely'], answer: 1, explain: 'Its memory is freed, but its PID and exit status are kept until the parent waits for it. ps shows it as <defunct> (state Z).' },
      { q: 'How many processes in total exist after this loop if no fork fails and no child exits early?', code: `for (int i = 0; i < 3; i++)
    fork();`, options: ['3', '4', '6', '8'], answer: 3, explain: 'Every existing process forks once per iteration, so the count doubles: 1 → 2 → 4 → 8.' },
    ],
    practical: { task: 'A shell reports that a command ended with exit status 139. Which signal killed it? Give the signal name.', accept: ['sigsegv', 'segv', '11', 'signal 11'], hint: 'Shells report 128 + the signal number.', explain: '139 - 128 = 11, which is SIGSEGV on Linux: the program made an invalid memory access.' },
  }),

  /* ------------------------------------------------------------------ 3 */
  L({
    id: 'm9-dup', title: 'dup and dup2',
    summary: 'dup copies a file descriptor, so two numbers share one open file. dup2 picks the new number, and that is how shells redirect standard input and output.',
    prerequisites: ['m9-fileio', 'm9-fork'],
    intro: [
      '**dup(fd)** creates a **second file descriptor for the same open file**. It returns the lowest free number. Both numbers now point at one **open file description**, so they share **one offset** and one set of status flags. A write through either moves the offset for both.',
      '`dup2(oldfd, newfd)` does the same but lets you choose the new number. If `newfd` is already open, dup2 closes it first, and it does both steps **atomically**. This is the key to **redirection**: `dup2(fd, 1)` makes standard output refer to `fd`. Everything the program writes to stdout, every `printf` included, now goes there, and that code knows nothing about it. **dup3** is the Linux variant that can also set `O_CLOEXEC` on the new fd.',
      'A shell does exactly this for `ls > out.txt`. After fork, the child opens out.txt, calls `dup2(fd, STDOUT_FILENO)`, closes the original fd and execs `ls`. **STDOUT_FILENO** is just 1, and `ls` simply writes to fd 1. The same trick connects pipes (`dup2(pipe_write_end, 1)`), sends errors where output goes (`2>&1` is `dup2(1, 2)`), and points a daemon\'s stdout at a log file or at /dev/null.',
      'To redirect for a while inside one program, save the original with `saved = dup(1)`, redirect with `dup2`, and restore with `dup2(saved, 1)`. stdio buffers output in user space, so **call fflush(stdout) before every switch**. Otherwise buffered text can come out on the wrong side of it.',
    ],
    terms: [
      { term: 'dup(fd)', meaning: 'Returns a new fd, the lowest free one, referring to the same open file description as fd.' },
      { term: 'dup2(old, new)', meaning: 'Makes fd new refer to the same open file as old, closing new first if needed. Returns new.' },
      { term: 'dup3', meaning: 'Linux variant of dup2 that can also set O_CLOEXEC on the new fd.' },
      { term: 'Open file description', meaning: 'The kernel object behind one open(): offset, access mode and status flags. Shared by dup\'d fds and across fork.' },
      { term: 'Redirection', meaning: 'Making fd 0, 1 or 2 refer to a file or pipe chosen by someone else, typically the shell.' },
      { term: 'STDOUT_FILENO', meaning: 'The constant 1 from <unistd.h> (STDIN_FILENO = 0, STDERR_FILENO = 2).' },
      { term: 'fflush', meaning: 'Pushes the bytes stdio has buffered in user space out with write().' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'redirect' }, caption: 'The "Redirect stdout with dup2" example saves fd 1, points it at a file, writes, and restores it. Watch which description fd 1 points at after each call and where the bytes land. Then try "dup vs a second open" and "Shell: ls | wc".' },
    program: { realOnly: true, note: 'In the System calls tab look for dup(3) = 4, dup(1), dup2(3, 1) and the write(1, "this line goes into the file\\n", ...) that the terminal never shows.', code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    const char *path = "/tmp/m9-dup.txt";
    int fd = open(path, O_RDWR | O_CREAT | O_TRUNC, 0644);

    // dup: a second number for the SAME open file description (same offset)
    int copy = dup(fd);
    printf("fd = %d, dup(fd) = %d\n", fd, copy);
    write(fd, "AAAA", 4);
    write(copy, "BBBB", 4);                 // continues at offset 4: they share one offset
    printf("offset seen through fd: %ld, through copy: %ld\n",
           (long)lseek(fd, 0, SEEK_CUR), (long)lseek(copy, 0, SEEK_CUR));
    close(copy);

    // dup2: make fd 1 (standard output) refer to the file, after saving the terminal
    fflush(stdout);                         // push out what printf has buffered so far
    int saved = dup(STDOUT_FILENO);
    dup2(fd, STDOUT_FILENO);                // closes the old fd 1, then makes 1 a copy of fd
    printf("this line goes into the file\n");
    fflush(stdout);
    dup2(saved, STDOUT_FILENO);             // put the original standard output back
    close(saved);
    printf("stdout restored\n");

    // read the whole file back
    char buf[64];
    ssize_t n = pread(fd, buf, sizeof buf, 0);
    printf("file holds %zd bytes: %.*s", n, (int)n, buf);
    close(fd);
    unlink(path);
    return 0;
}
` },
    internals: [
      '**Copy the slot.** In the kernel, `dup` copies a pointer in the fd table and increments the reference count of the open file description. There is only one offset, so the two fds share it. Two separate `open` calls on the same file create two descriptions with independent offsets; writes through them overwrite each other unless `O_APPEND` is used.',
      '**Replace atomically.** When new is open, `dup2(old, new)` replaces the table slot and then releases the old description, all under one lock. Doing `close(1); dup(fd);` by hand races in multi-threaded programs: another thread could open a file and grab number 1 between the two calls. If old is not a valid fd, dup2 fails with EBADF and does **not** close new. If old equals new, it does nothing.',
      '**Flags.** Descriptor flags and status flags live in different places. `FD_CLOEXEC` (close on exec) belongs to the fd table slot, so `dup` and `dup2` clear it on the copy. `O_APPEND` and `O_NONBLOCK` belong to the shared description: setting `O_NONBLOCK` on one fd affects every copy, even in another process after fork.',
      '**Shell order.** Redirections run left to right, one dup2 call each. `cmd > file 2>&1` means "fd 1 → file, then fd 2 → whatever fd 1 is now (the file)". `cmd 2>&1 > file` means "fd 2 → the current fd 1 (the terminal), then fd 1 → file", so errors still go to the terminal.',
    ],
    experiments: [
      'Remove the first `fflush(stdout)` and run with output going to the Output tab (a pipe). Where does "fd = 3, dup(fd) = 4" end up?',
      'Replace `dup(fd)` with a second `open(path, O_RDWR)`. Now "BBBB" overwrites "AAAA": the two fds have independent offsets.',
      'Call `dup2(fd, STDERR_FILENO)`, then `fprintf(stderr, ...)`. Errors go to the file too.',
      'In the lab, run "Shell: ls | wc". Follow how dup2 connects ls\'s fd 1 and wc\'s fd 0 to the two ends of one pipe.',
    ],
    debug: {
      brief: 'The log file should contain only line 2. It contains line 1 as well, and line 1 is missing from the output. On a terminal the bug does not show up.',
      code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

// Log one line to a file by temporarily pointing stdout at it.
int main(void) {
    printf("1. report starts\n");

    int fd = open("/tmp/m9-log.txt", O_RDWR | O_CREAT | O_TRUNC, 0644);
    int saved = dup(STDOUT_FILENO);
    dup2(fd, STDOUT_FILENO);                    // BUG: no fflush(stdout) before switching
    printf("2. this line belongs in the log file\n");
    fflush(stdout);
    dup2(saved, STDOUT_FILENO);
    close(saved);

    printf("3. report ends\n");
    char buf[128];
    ssize_t n = pread(fd, buf, sizeof buf, 0);
    printf("log file contains:\n%.*s", (int)n, buf);
    close(fd);
    unlink("/tmp/m9-log.txt");
    return 0;
}
`, realOnly: true,
      hint: 'When was "1. report starts" actually written with write()? Where did fd 1 point at that moment?',
      rootCause: 'printf only copies text into stdio\'s buffer. When stdout is a pipe or file the buffer is flushed only when it is full or the program flushes it. Line 1 was still in the buffer when dup2 pointed fd 1 at the log file, so the fflush after line 2 wrote both lines into the file. On a terminal stdout is line-buffered, so line 1 was written immediately and the bug hides.',
      fix: 'Call `fflush(stdout)` before `dup2(fd, STDOUT_FILENO)` (and before restoring). Or bypass stdio for the redirected part and use write() directly.',
    },
    quiz: [
      { q: 'fd 3 is open on a file with offset 0. After `int d = dup(3); write(3, "ab", 2); write(d, "cd", 2);`, what is in the file?', options: ['"cd"', '"abcd"', '"cdab"', '"ab"'], answer: 1, explain: 'Both fds share one offset. The first write puts "ab" at 0 and moves the offset to 2; the second writes "cd" at 2.' },
      { q: 'fd 1 is the terminal and fd 5 a file. What does dup2(5, 1) return, and where does printf output go afterwards (after fflush)?', options: ['5; the terminal', '1; the file', '0; both', '-1; nowhere'], answer: 1, explain: 'dup2 returns the new fd number, 1. Slot 1 now refers to the file, and stdio writes to fd 1.' },
      { q: 'Which shell command sends both normal output and errors of cmd into out.txt?', options: ['cmd 2>&1 > out.txt', 'cmd > out.txt 2>&1', 'cmd > out.txt 1>&2', 'cmd 2> out.txt'], answer: 1, explain: 'Redirections are applied left to right: first fd 1 → out.txt, then fd 2 → a copy of fd 1, which is out.txt. In the first option fd 2 copies fd 1 while it is still the terminal.' },
    ],
    practical: { task: 'A process has fds 0, 1, 2 and 3 open (nothing else). It calls close(0) and then dup(3). Which fd number does dup return?', accept: ['0'], hint: 'dup returns the lowest free number.', explain: 'Slot 0 is free after close(0), and it is the lowest free slot, so dup(3) returns 0. Old programs redirected stdin exactly this way, before dup2 existed.' },
  }),

  /* ------------------------------------------------------------------ 4 */
  L({
    id: 'm9-pipes', title: 'Pipes and named pipes',
    summary: 'A pipe is a one-way byte channel inside the kernel; a FIFO is a pipe with a name in the file system. Reads block while a writer may still send, and return end of file once none can.',
    prerequisites: ['m9-fork', 'm9-dup'],
    intro: [
      'A **pipe** is a small buffer inside the kernel with two ends. `pipe(p)` creates it and returns two fds: **p[0] is the read end, p[1] the write end**. Bytes written to p[1] come out of p[0] in the same order, first in, first out. A pipe is one-way; two-way traffic needs two pipes or a socket.',
      'Pipes connect **related** processes. Call `pipe` first, then `fork`: both processes inherit both ends, and each closes the end it does not use. That is how the shell builds `ls | wc -l`: with `dup2`, ls\'s stdout becomes the write end and wc\'s stdin the read end. A **named pipe**, or **FIFO**, created with `mkfifo`, is the same kernel object with a name in the file system, so unrelated processes can `open` it.',
      '`read` on an empty pipe is **blocking**: the process sleeps as long as some write end is still open somewhere. **EOF on a pipe** comes only when **every** write end is closed and the buffer is empty: then `read` returns **0**. A `write` to a pipe whose read ends are all closed fails with `EPIPE`, and the kernel also sends the writer **SIGPIPE**, which kills it by default. That is why `yes | head -1` terminates: head exits, and yes dies of SIGPIPE.',
      'Capacity is limited: **64 KiB by default** on Linux (the program in the "Blocking and non-blocking I/O" lesson measures it). When the pipe is full, `write` blocks until the reader makes room. This flow control slows a fast producer to the consumer\'s speed with no extra code. Writes of up to **PIPE_BUF** bytes (4096 on Linux) are atomic: they never interleave with other writers\' data.',
    ],
    terms: [
      { term: 'Pipe', meaning: 'A one-way, in-kernel byte buffer with a read end and a write end, created by pipe().' },
      { term: 'p[0] / p[1]', meaning: 'The read end and the write end from pipe(p). Mnemonic: 0 is like stdin (read), 1 like stdout (write).' },
      { term: 'FIFO (named pipe)', meaning: 'A pipe with a file name (created by mkfifo), so unrelated processes can open it.' },
      { term: 'Blocking', meaning: 'A call that cannot complete yet puts the process to sleep until it can.' },
      { term: 'EOF on a pipe', meaning: 'read returns 0 only when the pipe is empty AND no write end is open anywhere.' },
      { term: 'SIGPIPE / EPIPE', meaning: 'Writing to a pipe with no reader: the writer gets SIGPIPE (default: terminate), or the error EPIPE if it ignores that signal.' },
      { term: 'PIPE_BUF', meaning: 'Writes of up to PIPE_BUF bytes (4096 on Linux) are atomic: never interleaved with other writers\' data.' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'pipe' }, caption: 'The "Pipe: EOF when the writers close" example: pipe, fork, each side closes the end it does not use, then data flows and the final read returns 0. Compare with "Pipe: forgotten write end", where the last read blocks forever, and "Pipe full, non-blocking". The readers/writers counters are what decide EOF.' },
    program: { realOnly: true, note: 'In the System calls tab: pipe2([3, 4]), the child\'s three write(4, ...) calls, the parent\'s reads, the last one returning 0, and mknodat(AT_FDCWD, "/tmp/m9-fifo", S_IFIFO|0600) for mkfifo.', code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);

    // 1. An anonymous pipe: p[0] is the read end, p[1] the write end.
    int p[2];
    pipe(p);
    printf("pipe: read end fd %d, write end fd %d\n", p[0], p[1]);

    pid_t pid = fork();
    if (pid == 0) {                       // child = writer
        close(p[0]);                      // the child never reads
        const char *msgs[] = {"first ", "second ", "third"};
        for (int i = 0; i < 3; i++)
            write(p[1], msgs[i], strlen(msgs[i]));
        close(p[1]);                      // last write end closed: the reader will see EOF
        _exit(0);
    }
    close(p[1]);                          // the parent never writes: close its copy too
    char buf[64];
    ssize_t n;
    size_t total = 0;
    while ((n = read(p[0], buf, sizeof buf)) > 0)   // blocks until data or EOF
        total += (size_t)n;
    printf("parent read %zu bytes; read returned %zd = end of file\n", total, n);
    close(p[0]);
    waitpid(pid, NULL, 0);

    // 2. A named pipe (FIFO): a file system name that unrelated processes can open.
    const char *path = "/tmp/m9-fifo";
    unlink(path);
    if (mkfifo(path, 0600) < 0) { perror("mkfifo"); return 1; }
    struct stat st;
    stat(path, &st);
    printf("%s is a FIFO: %s, size %ld\n", path, S_ISFIFO(st.st_mode) ? "yes" : "no", (long)st.st_size);

    pid = fork();
    if (pid == 0) {
        int w = open(path, O_WRONLY);     // blocks until someone opens it for reading
        write(w, "via the FIFO", 12);
        close(w);
        _exit(0);
    }
    int r = open(path, O_RDONLY);         // blocks until a writer opens it
    n = read(r, buf, sizeof buf);
    printf("reader got %zd bytes: %.*s\n", n, (int)n, buf);
    close(r);
    waitpid(pid, NULL, 0);
    unlink(path);
    return 0;
}
` },
    internals: [
      '**Buffer.** In Linux a pipe is a ring of page-sized buffers: 16 pages by default, so 16 × 4 KiB = 64 KiB. A special in-memory inode in the "pipefs" file system owns it. Each end is a separate open file description. The kernel counts readers and writers; `read` checks the writer count to choose between sleeping and returning 0.',
      '**Fork.** The most common pipe bug is a forgotten write end. After `fork` both processes hold both ends. If the reader does not close its own copy of `p[1]`, the writer count never reaches zero. The reader never sees EOF and waits forever, in effect for itself. **Close every pipe end you do not use, in every process, right after fork.**',
      '**Write.** Writes of at most `PIPE_BUF` bytes (4096 on Linux) are **atomic**: when several processes write small messages to one pipe, each message stays in one piece. Larger writes may interleave with other writers\' data, and a non-blocking write of more than PIPE_BUF bytes may be partial.',
      '**FIFO.** A FIFO\'s name is only a meeting point. The data never touches the disk, and `stat` reports size 0. Opening a FIFO for reading blocks until someone opens it for writing, and vice versa (unless `O_NONBLOCK` is used). Command line: `mkfifo /tmp/f; cat /tmp/f & echo hi > /tmp/f`.',
      '**stdio.** A program writing to a pipe through `printf` is fully buffered (typically 4 KiB or more). The reader sees nothing until the buffer fills, `fflush` is called or the writer exits. Interactive pipelines therefore use `fflush`, `setvbuf`, or tools like `stdbuf -oL`.',
    ],
    experiments: [
      'In the program, delete `close(p[1])` in the parent. The program now hangs in the read loop (the sandbox stops it after 5 seconds). Why?',
      'Make the child write 3 messages with a 100 ms usleep between them. Print how many bytes each read returned.',
      'Close the read end in the parent before the child writes. Check the child\'s exit status with WIFSIGNALED / WTERMSIG: SIGPIPE (13) killed it.',
      'In the lab, edit the "Pipe: EOF" script: move `close 4` to after the read. What happens to the last read?',
    ],
    debug: {
      brief: 'The child writes "ping" and exits, but the parent never prints "parent saw end of file". A 1-second alarm finally kills it.',
      code: String.raw`#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);
    alarm(1);                    // safety net: SIGALRM ends the program after 1 second

    int p[2];
    pipe(p);
    if (fork() == 0) {           // child: write a message, close its write end, exit
        close(p[0]);
        write(p[1], "ping", 4);
        close(p[1]);
        _exit(0);
    }
    // BUG: the parent keeps its own copy of the write end p[1] open
    char buf[16];
    ssize_t n;
    while ((n = read(p[0], buf, sizeof buf)) > 0)
        printf("parent got %zd bytes\n", n);
    printf("parent saw end of file\n");
    wait(NULL);
    return 0;
}
`, realOnly: true,
      hint: 'read returns 0 only when no write end is open. Count the processes holding p[1] after the child exits.',
      rootCause: 'fork gave the parent its own copy of p[1], and the parent never closed it. When the child exits, one write end is still open — in the reader itself — so the kernel cannot report EOF and read sleeps until SIGALRM terminates the process.',
      fix: 'Add `close(p[1]);` in the parent right after fork, before the read loop (and `close(p[0])` in the child, which it already does).',
    },
    quiz: [
      { q: 'The pipe is empty. The writer process has closed p[1], but the reader still has its own copy of p[1] open. What does read(p[0], ...) do?', options: ['Returns 0 (EOF)', 'Returns -1 with EPIPE', 'Blocks', 'Returns the last byte again'], answer: 2, explain: 'One write end is still open (the reader\'s), so more data could still come in theory. read sleeps. This is the forgotten-close bug.' },
      { q: 'What happens to a process that writes to a pipe whose read ends are all closed, if it has not changed the SIGPIPE disposition?', options: ['write returns 0', 'write blocks', 'It is killed by SIGPIPE', 'The data is stored until a reader appears'], answer: 2, explain: 'The kernel sends SIGPIPE, whose default action terminates the process. Servers usually ignore SIGPIPE and handle the EPIPE error instead.' },
      { q: 'Two processes each write 100-byte messages to the same pipe. Can the reader see half of one message followed by part of the other?', options: ['Yes, always', 'No: writes of up to PIPE_BUF (4096) bytes are atomic', 'Only on 32-bit systems', 'Only if the pipe is non-blocking'], answer: 1, explain: 'POSIX guarantees that writes of at most PIPE_BUF bytes are not interleaved. Note that a reader can still receive two messages in one read: a pipe is a byte stream with no message boundaries.' },
    ],
    practical: { task: 'In pipe(p), which index is the read end: 0 or 1?', accept: ['0', 'p[0]', 'zero'], hint: 'Think of stdin (0) and stdout (1).', explain: 'p[0] is the read end and p[1] the write end, matching fd 0 = input and fd 1 = output.' },
  }),

  /* ------------------------------------------------------------------ 5 */
  L({
    id: 'm9-shm-mq', title: 'Shared memory and message queues',
    summary: 'POSIX shared memory lets processes use the same RAM. Message queues let them exchange whole, prioritized messages through the kernel.',
    prerequisites: ['m9-fork', 'm9-pipes', 'm3-struct'],
    intro: [
      'A pipe copies every byte twice: from the writer into the kernel, and from the kernel into the reader. **Shared memory** removes the copies. Two processes map the **same physical pages** into their address spaces, so a store by one is visible to a load by the other. It is the fastest form of **IPC** (inter-process communication), used for large buffers, databases and packet counters.',
      'The POSIX API takes three steps. **shm_open** creates or opens a named object and returns an fd: `shm_open("/name", O_CREAT | O_RDWR, 0600)`. On Linux it is a file in the memory file system `/dev/shm`. **ftruncate** gives it a size with `ftruncate(fd, size)`; a new object has size 0. `mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0)` maps it and returns a pointer; **MAP_SHARED** makes the stores reach every process that maps it. `shm_unlink` removes the name when you are done.',
      '**Shared memory gives no synchronization at all.** The kernel does not know when the data is "ready". Processes coordinate themselves, for example with a **process-shared semaphore** inside the shared region (`sem_init(&sem, 1, 0)`, where 1 means "shared between processes") or a process-shared mutex. Without one, the reader can see half-written data.',
      'A POSIX **message queue** (`mq_open`, `mq_send`, `mq_receive`) is the opposite trade-off. The kernel stores **whole messages**, each with a **priority**, and `mq_receive` always returns the oldest message of the highest priority. Message boundaries are kept, unlike in a pipe, and the kernel does the synchronization: `mq_receive` blocks when the queue is empty, `mq_send` when it is full. The older **System V IPC** (`shmget`, `msgget`, `semget`) offers the same ideas with a different API; you will still meet it in legacy code.',
    ],
    terms: [
      { term: 'IPC', meaning: 'Inter-process communication: pipes, sockets, shared memory, message queues, signals...' },
      { term: 'shm_open / shm_unlink', meaning: 'Create or open / remove a named POSIX shared memory object (a file under /dev/shm on Linux).' },
      { term: 'ftruncate', meaning: 'Sets the size of a file or shared memory object.' },
      { term: 'MAP_SHARED', meaning: 'mmap flag: stores go to the shared object, and every process that maps it sees them.' },
      { term: 'Process-shared semaphore', meaning: 'A sem_t initialized with pshared = 1 and stored in shared memory, so several processes can wait on and post it.' },
      { term: 'Message queue', meaning: 'A kernel queue of separate messages with priorities: mq_open, mq_send, mq_receive.' },
      { term: 'System V IPC', meaning: 'The older shmget/msgget/semget family, identified by numeric keys; listed by the ipcs command.' },
    ],
    program: { realOnly: true, note: 'In the System calls tab: openat of "/dev/shm/m9-demo-shm" (that is what shm_open does on Linux), ftruncate, mmap with MAP_SHARED, the futex calls behind sem_wait/sem_post, and mq_open, mq_timedsend and mq_timedreceive.', code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <mqueue.h>
#include <semaphore.h>
#include <stdio.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/wait.h>
#include <unistd.h>

// The layout both processes agree on for the shared memory object.
struct shared {
    sem_t ready;          // a process-shared semaphore: 0 = not yet, 1 = data written
    int values[4];
};

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);

    // 1. POSIX shared memory: a named object in /dev/shm, sized with ftruncate, mapped with mmap
    const char *name = "/m9-demo-shm";
    int fd = shm_open(name, O_CREAT | O_RDWR, 0600);
    if (fd < 0) { perror("shm_open"); return 1; }
    ftruncate(fd, sizeof(struct shared));
    struct shared *sh = mmap(NULL, sizeof *sh, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    close(fd);                               // the mapping stays valid after close
    sem_init(&sh->ready, 1, 0);              // 1 = shared between processes

    if (fork() == 0) {                       // child: fill the shared array
        for (int i = 0; i < 4; i++) sh->values[i] = (i + 1) * 10;
        sem_post(&sh->ready);                // tell the parent the data is complete
        _exit(0);
    }
    sem_wait(&sh->ready);                    // sleep until the child posts
    printf("shared memory: parent sees %d %d %d %d (written by the child)\n",
           sh->values[0], sh->values[1], sh->values[2], sh->values[3]);
    wait(NULL);
    sem_destroy(&sh->ready);
    munmap(sh, sizeof *sh);
    shm_unlink(name);                        // remove the name; memory is freed when unmapped

    // 2. POSIX message queue: the kernel keeps whole messages, highest priority first
    const char *qname = "/m9-demo-mq";
    struct mq_attr attr = {.mq_maxmsg = 4, .mq_msgsize = 32};
    mq_unlink(qname);
    mqd_t q = mq_open(qname, O_CREAT | O_RDWR, 0600, &attr);
    if (q == (mqd_t)-1) { perror("mq_open"); return 1; }

    if (fork() == 0) {                       // child: send three messages, then exit
        mq_send(q, "low", 4, 1);
        mq_send(q, "high", 5, 9);
        mq_send(q, "medium", 7, 5);
        _exit(0);
    }
    wait(NULL);                              // all three are queued now
    mq_getattr(q, &attr);
    printf("message queue holds %ld messages\n", attr.mq_curmsgs);
    char buf[32];
    unsigned prio;
    for (int i = 0; i < 3; i++) {
        ssize_t n = mq_receive(q, buf, sizeof buf, &prio);
        printf("received \"%s\" (%zd bytes, priority %u)\n", buf, n, prio);
    }
    mq_close(q);
    mq_unlink(qname);
    return 0;
}
` },
    internals: [
      '**Create.** On Linux `shm_open` is a library function: it opens a file in `/dev/shm`, a RAM-backed tmpfs. While the program runs, `ls -l /dev/shm` would show it. Because the object is a file, its size, permissions and lifetime follow file rules: it survives until `shm_unlink` (or a reboot), even after every process has exited.',
      '**Map.** Both processes map the same pages, but usually at **different virtual addresses**. So never store raw pointers inside shared memory; store offsets or indexes. The program\'s `struct shared` holds only plain values and a `sem_t`, so it works at any address.',
      '**Synchronize.** A process-shared semaphore is built on the futex system call. `sem_post` increments a counter in the shared page and wakes a sleeper only if one exists. `sem_wait` decrements it, and sleeps in the kernel (`futex(FUTEX_WAIT)`) only when it is 0. In the uncontended case no system call happens at all.',
      '**Queue.** POSIX message queues are real kernel objects, visible under `/dev/mqueue` when that file system is mounted. Their limits come from `/proc/sys/fs/mqueue`: on the machine used for this course `msg_max` (most messages per queue for unprivileged users) is 10 and `msgsize_max` is 8192 bytes. `mq_receive` fails with `EMSGSIZE` if your buffer is smaller than the queue\'s `mq_msgsize`. glibc 2.34 and later include these functions in libc itself; older systems needed `-lrt`.',
      '**Choose.** Pipes and sockets are simplest and give blocking and EOF for free. Message queues add priorities and message boundaries. Shared memory is fastest for large or often-updated data, but you design the synchronization yourself. It is often paired with a semaphore, an eventfd or a socket used only for "data ready" notifications.',
    ],
    experiments: [
      'Remove `sem_wait` and `sem_post`. The parent may now print zeros or partial data, depending on timing. The program is no longer correct, even if a run happens to print 10 20 30 40.',
      'From the parent, send 5 messages to the queue whose mq_maxmsg is 4, with nobody receiving. Where does the program stop?',
      'Give two messages the same priority. In which order are they received?',
      'Use MAP_PRIVATE instead of MAP_SHARED for the shared memory. The parent no longer sees the child\'s writes.',
    ],
    debug: {
      brief: 'shm_open and mmap both succeed, yet the first store to *counter kills the program with "Bus error".',
      code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <sys/mman.h>
#include <unistd.h>

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);
    const char *name = "/m9-counter";
    shm_unlink(name);                         // start from a fresh object
    int fd = shm_open(name, O_CREAT | O_RDWR, 0600);
    // BUG: no ftruncate(fd, sizeof(int)): a new shared memory object is 0 bytes long
    int *counter = mmap(NULL, sizeof(int), PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    close(fd);
    shm_unlink(name);                         // remove the name now; the mapping stays
    printf("mmap returned %s\n", counter == MAP_FAILED ? "MAP_FAILED" : "a valid address");
    *counter = 1;                             // touch the page
    printf("counter = %d\n", *counter);
    return 0;
}
`, realOnly: true,
      hint: 'How big is a shared memory object right after shm_open creates it?',
      rootCause: 'A new shared memory object has size 0. mmap still creates the mapping (sizes are not checked against the object), but the page has no backing data. Touching a page that lies beyond the end of the underlying object raises SIGBUS, whose default action terminates the process ("Bus error").',
      fix: 'Call `ftruncate(fd, sizeof(int))` (or the size of your struct) after shm_open and before using the mapping, and check the return values of shm_open, ftruncate and mmap.',
    },
    quiz: [
      { q: 'Two processes map the same shared memory object. Process A stores 42 at offset 0. When can process B see it?', options: ['Only after A calls msync', 'As soon as the store happens (it is the same physical memory), but without synchronization B cannot know when that is', 'Only after B re-maps the object', 'Never; each process has a private copy'], answer: 1, explain: 'MAP_SHARED maps the same pages. Visibility is immediate, but knowing that the data is complete requires a semaphore, mutex or another signal.' },
      { q: 'A message queue holds "low" (priority 1) and then "high" (priority 9). What does mq_receive return first?', options: ['"low", because it was sent first', '"high", because the priority is higher', 'Whichever is shorter', 'Both concatenated'], answer: 1, explain: 'Messages are ordered by priority first, then by age within the same priority.' },
      { q: 'Why should you store offsets rather than pointers inside a shared memory region?', options: ['Pointers are 8 bytes, offsets 4', 'The region can be mapped at a different virtual address in each process', 'mmap forbids pointers', 'Offsets are faster to dereference'], answer: 1, explain: 'A pointer is only meaningful in the address space that created it. An offset from the start of the region works in every process.' },
    ],
    practical: { task: 'Which function must you call after shm_open and before mmap to give a new shared memory object a size?', accept: ['ftruncate', 'ftruncate()'], hint: 'It is the same call that shortens or extends a file.', explain: 'ftruncate(fd, size) sets the object\'s size. Without it the object is 0 bytes long and touching the mapping raises SIGBUS.' },
  }),

  /* ------------------------------------------------------------------ 6 */
  L({
    id: 'm9-signals', title: 'Signals and signal handlers',
    summary: 'Signals are asynchronous notifications from the kernel or other processes. Default actions, handlers with sigaction, blocking, pending signals, and what a handler may safely do.',
    prerequisites: ['m9-fork'],
    intro: [
      'A **signal** is a small asynchronous notification to a process: just a number, no data. The kernel sends one when something happens to the process: **SIGSEGV** for an invalid memory access, **SIGPIPE** for a write to a pipe with no reader, **SIGCHLD** when a child ends. Processes send them to each other with `kill(pid, sig)`. Ctrl+C in a terminal sends **SIGINT**; the `kill` command sends **SIGTERM** by default.',
      'A signal\'s **disposition** says what happens on delivery, and it starts as the **default action**: terminate the process (SIGTERM, SIGINT, SIGUSR1...), terminate and dump core (SIGSEGV, SIGQUIT), ignore (SIGCHLD), stop (SIGSTOP, SIGTSTP) or continue (SIGCONT). **sigaction** changes it: install a **handler** function, ignore the signal (`SIG_IGN`) or restore the default (`SIG_DFL`). **SIGKILL (9) and SIGSTOP can never be caught, blocked or ignored**, so an administrator can always stop a process.',
      'A process can also **block** signals with `sigprocmask` (in threads: `pthread_sigmask`). The blocked set is its **signal mask**. A blocked signal is not lost: it stays **pending** and is delivered as soon as it is unblocked. Programs block signals around code that must not be interrupted. But a standard signal is a single bit: if it arrives again while already pending, the two **merge** into one delivery. **Real-time signals** queue instead.',
      'A handler can run between any two machine instructions of the program, even in the middle of `printf` or `malloc`. So it may only call **async-signal-safe** functions: `write`, `_exit`, `kill`... but **not** `printf` or `malloc`. It should talk to the program only through a **volatile sig_atomic_t** flag. The usual design: the handler sets a flag, and the main loop checks it.',
    ],
    terms: [
      { term: 'Signal', meaning: 'An asynchronous notification identified by a number (SIGINT = 2, SIGKILL = 9, SIGTERM = 15 on Linux).' },
      { term: 'Disposition', meaning: 'What happens when a signal is delivered: the default action, ignore, or run a handler.' },
      { term: 'sigaction', meaning: 'The system call that sets a signal\'s disposition, the mask during the handler, and flags such as SA_RESTART.' },
      { term: 'Handler', meaning: 'A function void f(int sig) that the kernel makes the process run when the signal is delivered.' },
      { term: 'Signal mask / blocking', meaning: 'The set of signals the process (thread) currently refuses to receive. They stay pending.' },
      { term: 'Pending', meaning: 'Generated but not yet delivered, usually because it is blocked.' },
      { term: 'Async-signal-safe', meaning: 'Callable from a signal handler. POSIX lists them: write and _exit are, printf and malloc are not.' },
      { term: 'volatile sig_atomic_t', meaning: 'An integer type read and written atomically with respect to signals: the safe way for a handler to set a flag.' },
      { term: 'Real-time signals', meaning: 'SIGRTMIN..SIGRTMAX: instances queue instead of merging and can carry a value.' },
    ],
    lab: { id: 'm9-signals', props: { preset: 'block' }, caption: 'Pick an example and step through the timeline: a handler versus the default action, a blocked signal waiting as pending, three standard signals merging into one while real-time ones queue, signals that cannot be ignored, and a stopped process. Edit the script to try your own sequence.' },
    program: { realOnly: true, note: 'In the System calls tab: rt_sigaction installing the handler, kill(getpid, SIGUSR1) followed by "--- SIGUSR1 ---" and rt_sigreturn (the return from the handler), rt_sigprocmask, and the child\'s "+++ killed by SIGTERM +++".', code: String.raw`#define _GNU_SOURCE
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

static volatile sig_atomic_t usr1_count = 0;

// A handler may only do async-signal-safe work: here it just records the event.
static void on_usr1(int sig) {
    (void)sig;
    usr1_count++;
}

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);

    // 1. install a handler with sigaction
    struct sigaction sa;
    memset(&sa, 0, sizeof sa);
    sa.sa_handler = on_usr1;
    sigemptyset(&sa.sa_mask);
    sa.sa_flags = SA_RESTART;               // restart slow system calls interrupted by it
    sigaction(SIGUSR1, &sa, NULL);

    kill(getpid(), SIGUSR1);                // send SIGUSR1 to ourselves
    printf("after kill: handler ran %d time(s)\n", (int)usr1_count);

    // 2. block it: the signal stays pending until we unblock
    sigset_t set, old;
    sigemptyset(&set);
    sigaddset(&set, SIGUSR1);
    sigprocmask(SIG_BLOCK, &set, &old);
    kill(getpid(), SIGUSR1);
    sigset_t pending;
    sigpending(&pending);
    printf("while blocked: SIGUSR1 pending = %d, handler count = %d\n",
           sigismember(&pending, SIGUSR1), (int)usr1_count);
    sigprocmask(SIG_SETMASK, &old, NULL);   // unblock: delivered before sigprocmask returns
    printf("after unblocking: handler count = %d\n", (int)usr1_count);

    // 3. ignore SIGINT: the default action (terminate) no longer happens
    signal(SIGINT, SIG_IGN);
    raise(SIGINT);
    printf("SIGINT was ignored, still running\n");

    // 4. a child killed by a signal: the parent learns the signal number from wait
    pid_t pid = fork();
    if (pid == 0) {
        pause();                            // sleep until any signal arrives
        _exit(0);
    }
    kill(pid, SIGTERM);                     // default action of SIGTERM: terminate
    int status;
    waitpid(pid, &status, 0);
    if (WIFSIGNALED(status))
        printf("child was killed by signal %d (%s)\n", WTERMSIG(status), strsignal(WTERMSIG(status)));
    return 0;
}
` },
    internals: [
      '**Deliver.** The kernel delivers a signal when the target thread is about to return to user mode (after a system call, an interrupt or a time slice). To run a handler, it saves the thread\'s registers on the user stack and sets the instruction pointer to the handler. The handler returns into a small trampoline that calls `rt_sigreturn`, which restores the saved registers. strace shows this as `--- SIGUSR1 {...} ---` followed by `rt_sigreturn`.',
      '**Interrupt.** A signal that arrives while the process is blocked in a slow system call (read on a pipe, wait, accept) interrupts the call. With `SA_RESTART` the kernel restarts most such calls automatically; without it they fail with `EINTR`, and the caller must retry. Some calls are never restarted (for example `select`/`poll` and calls with timeouts), so robust code checks for EINTR anyway.',
      '**Merge or queue.** Standard signals are one bit each in a pending set, so several instances merge into one. Real-time signals (`SIGRTMIN` = 34 on Linux to `SIGRTMAX` = 64) are queued and delivered lowest number first, and `sigqueue` can attach an integer or pointer value. With several standard signals pending, Linux generally delivers the lowest-numbered one first, but POSIX promises no order.',
      '**Fork and exec.** Across `fork`, the child inherits dispositions and the mask but starts with no pending signals. Across `exec`, handlers reset to the default (the handler code is gone), while ignored signals stay ignored and the mask is kept. That is how `nohup` works: it ignores SIGHUP, then execs your command.',
      '**signalfd.** Modern Linux programs often avoid asynchronous handlers. They block the signals and read them as data from a **signalfd** (or wait with `sigwaitinfo`). A signalfd is a file descriptor that becomes readable when a signal is pending, so it fits naturally into an epoll event loop, as used by systemd and many daemons.',
    ],
    experiments: [
      'Remove `signal(SIGINT, SIG_IGN)`. Which line is now the last one printed, and what status does the shell report?',
      'Send SIGUSR1 to yourself 3 times while it is blocked and count the handler runs (the debug program does this).',
      'Install a handler for SIGTERM in the child before pause(). The parent now sees a normal exit instead of WIFSIGNALED.',
      'In the lab, try `ignore KILL` and `block STOP`. Both are refused. Why must that be so?',
      'In the lab, stop the process with TSTP, send USR1 twice, then CONT. How many times does the handler run?',
    ],
    debug: {
      brief: 'Three jobs finish while SIGUSR1 is blocked, each sending SIGUSR1, but the handler counts only one job.',
      code: String.raw`#define _GNU_SOURCE
#include <signal.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

static volatile sig_atomic_t jobs_done = 0;

static void on_job_done(int sig) {
    (void)sig;
    jobs_done++;                       // count one finished job per signal
}

int main(void) {
    struct sigaction sa;
    memset(&sa, 0, sizeof sa);
    sa.sa_handler = on_job_done;
    sigemptyset(&sa.sa_mask);
    sigaction(SIGUSR1, &sa, NULL);

    sigset_t set;
    sigemptyset(&set);
    sigaddset(&set, SIGUSR1);
    sigprocmask(SIG_BLOCK, &set, NULL);    // busy in a critical section: block the signal

    for (int i = 0; i < 3; i++)
        kill(getpid(), SIGUSR1);           // three jobs finish meanwhile

    sigprocmask(SIG_UNBLOCK, &set, NULL);
    printf("jobs finished: 3, jobs counted by the handler: %d\n", (int)jobs_done);
    return 0;
}
`, realOnly: true,
      hint: 'Where does the kernel record that SIGUSR1 is pending? How many instances can it remember?',
      rootCause: 'A standard signal\'s pending state is a single bit. The first kill sets it; the second and third find it already set and merge. When the signal is unblocked, it is delivered once. Signals are notifications that "something happened", not counters.',
      fix: 'Do not count events with standard signals. Use the signal only as a hint and then check the real state (for children: call waitpid(-1, &st, WNOHANG) in a loop until it returns 0). For queued events use real-time signals, or better a pipe, eventfd or socket that carries one message per event.',
    },
    quiz: [
      { q: 'Which signal can a program catch with a handler?', options: ['SIGKILL', 'SIGSTOP', 'SIGTERM', 'None of them'], answer: 2, explain: 'SIGTERM can be caught, ignored or blocked; that is why it is the polite way to ask a process to quit. SIGKILL and SIGSTOP never can.' },
      { q: 'SIGUSR1 is blocked and has a handler. It is sent once. What happens when the program unblocks it?', options: ['Nothing: blocked signals are discarded', 'The handler runs, before sigprocmask returns', 'The default action runs', 'The process is stopped'], answer: 1, explain: 'A blocked signal stays pending. Unblocking it makes it deliverable, and for the calling thread it is delivered before sigprocmask returns.' },
      { q: 'Why is calling printf inside a signal handler a bug?', options: ['printf is too slow', 'The handler may have interrupted another printf or malloc that was halfway through updating shared data structures', 'Handlers cannot write to stdout', 'printf blocks all signals'], answer: 1, explain: 'printf is not async-signal-safe: it uses a buffer and locks. If the interrupted code was inside printf, the handler can corrupt the buffer or deadlock. Use write() or set a flag.' },
      { q: 'A process is killed by SIGTERM (15). What exit status does a shell show for it?', options: ['15', '0', '143', '-15'], answer: 2, explain: 'Shells show 128 + signal number = 143. The parent\'s waitpid sees WIFSIGNALED with WTERMSIG = 15.' },
    ],
    practical: { task: 'Name the C type a handler should use for a global flag it sets (include the qualifier).', accept: ['volatile sig_atomic_t', 'sig_atomic_t'], hint: 'Defined in <signal.h>.', explain: 'volatile sig_atomic_t can be written by the handler and read by the main program without tearing, and volatile stops the compiler from caching it in a register.' },
  }),

  /* ------------------------------------------------------------------ 7 */
  L({
    id: 'm9-mmap', title: 'mmap and munmap',
    summary: 'mmap maps a file or anonymous memory into the address space. It gives file I/O without read and write, shared or private mappings, and copy-on-write.',
    prerequisites: ['m9-fileio', 'm9-fork'],
    intro: [
      '`mmap` makes a range of your **virtual address space** refer to something: the contents of a file, or fresh zero-filled memory. That range is a **mapping**. Afterwards you use ordinary pointers: `p[0]` reads the first byte of the file, `p[0] = \'H\'` changes it. `munmap(p, length)` removes the mapping again.',
      'The call is `mmap(addr, length, prot, flags, fd, offset)`. `addr` is usually NULL: let the kernel choose. `prot` is the permission: `PROT_READ`, `PROT_WRITE`, `PROT_EXEC`. `flags` must hold exactly one of **MAP_SHARED** (stores go to the file, and other processes that map it see them) or **MAP_PRIVATE** (stores go into a private copy nobody else sees: **copy-on-write**). Add **MAP_ANONYMOUS** (with fd -1) for memory backed by no file. **On failure mmap returns MAP_FAILED, not NULL.**',
      'Mappings work in whole pages: 4096 bytes on x86-64 (`sysconf(_SC_PAGESIZE)` tells you). The offset must be a multiple of the page size, and the kernel rounds the length up to whole pages. Nothing is loaded at mmap time. The first access to each page causes a **page fault**, and the kernel then reads that page of the file or supplies a zero page. This is **demand paging**. For a shared file mapping, **msync** forces changed pages back to the file.',
      'mmap is everywhere. The dynamic loader maps every shared library, glibc\'s `malloc` uses anonymous mmap for large blocks, databases map their files, and drivers let programs map device memory or DMA buffers. In networking, AF_PACKET and AF_XDP sockets share packet rings with the kernel through mmap.',
    ],
    terms: [
      { term: 'Mapping', meaning: 'A range of virtual addresses that refers to a file or to anonymous memory.' },
      { term: 'Page', meaning: 'The unit of mapping and protection: 4096 bytes on x86-64 Linux. Larger "huge pages" also exist.' },
      { term: 'MAP_SHARED / MAP_PRIVATE', meaning: 'Shared: stores reach the file and other mappers. Private: copy-on-write; stores stay in this process.' },
      { term: 'MAP_ANONYMOUS', meaning: 'Memory backed by no file; it starts as zeros.' },
      { term: 'MAP_FAILED', meaning: '(void *)-1, the error return of mmap.' },
      { term: 'Page fault', meaning: 'The CPU trap on the first access to a page that is not yet present. The kernel fills it and resumes the program.' },
      { term: 'Copy-on-write (COW)', meaning: 'Pages are shared read-only until someone writes. Then the writer gets its own copy.' },
      { term: 'msync', meaning: 'Forces dirty pages of a shared file mapping to be written back to the file.' },
    ],
    program: { realOnly: true, note: 'In the System calls tab: mmap(NULL, 11, PROT_READ|PROT_WRITE, MAP_SHARED, 3, 0), msync, munmap, the anonymous mappings (fd -1) and the clone of the child. Page faults are not system calls, so they do not appear there.', code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    long page = sysconf(_SC_PAGESIZE);
    printf("page size: %ld bytes\n", page);

    // 1. map a file: its bytes appear in memory, no read() needed
    const char *path = "/tmp/m9-map.txt";
    int fd = open(path, O_RDWR | O_CREAT | O_TRUNC, 0644);
    write(fd, "hello mmap\n", 11);
    char *p = mmap(NULL, 11, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    if (p == MAP_FAILED) { perror("mmap"); return 1; }
    close(fd);                                   // the mapping keeps the file open
    printf("first byte through the mapping: '%c'\n", p[0]);

    p[0] = 'H';                                  // a plain store changes the file (MAP_SHARED)
    msync(p, 11, MS_SYNC);                       // write the dirty page back now
    munmap(p, 11);

    char buf[16];
    fd = open(path, O_RDONLY);
    ssize_t n = read(fd, buf, sizeof buf);
    close(fd);
    printf("read() now sees: %.*s", (int)n, buf);

    // 2. anonymous memory: zero-filled pages not backed by any file
    int *a = mmap(NULL, (size_t)page, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    printf("anonymous page starts as zero: a[0] = %d, a[1023] = %d\n", a[0], a[1023]);

    // 3. MAP_PRIVATE is copy-on-write after fork; MAP_SHARED is seen by both processes
    int *shared = mmap(NULL, sizeof(int), PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    a[0] = 1;
    *shared = 1;
    if (fork() == 0) {
        a[0] = 99;                               // the child gets its own copy of this page
        *shared = 99;                            // this page is the same physical memory
        _exit(0);
    }
    wait(NULL);
    printf("after the child wrote 99: private a[0] = %d, shared = %d\n", a[0], *shared);

    munmap(a, (size_t)page);
    munmap(shared, sizeof(int));
    unlink(path);
    return 0;
}
` },
    internals: [
      '**Record.** The kernel records each mapping as a **VMA** (virtual memory area): start, end, permissions, flags and the backing file. `cat /proc/<pid>/maps` lists them. mmap only creates the VMA; the page fault handler fills in page table entries lazily. A file mapping and a `read()` of the same file use the same **page cache** pages. That is why the program\'s read() sees the byte changed through the mapping.',
      '**Copy on write.** With `MAP_PRIVATE`, the pages start shared with the page cache (or the zero page) and are marked read-only in the page tables. The first write traps, the kernel copies the page, and the copy becomes writable for this process only. After `fork`, all private writable memory is copy-on-write the same way. The program shows it: the child\'s write to a private page is invisible to the parent, while its write to the shared page is visible.',
      '**Fault.** Touching a mapped address beyond the end of the file (in a page that lies entirely past EOF) raises **SIGBUS**, not SIGSEGV: the address is mapped, but no data lies behind it. Touching an address that is not mapped at all, or writing to a read-only mapping, raises **SIGSEGV**. `mprotect` changes the permissions of existing pages.',
      '**Write back.** The kernel eventually writes dirty pages of a shared file mapping back to the file; `msync(MS_SYNC)` forces it now. `munmap` (and process exit) also schedule write-back. Closing the fd does not end the mapping: the mapping holds its own reference to the file.',
      '**malloc.** glibc\'s malloc serves small requests from its heap and switches to a private anonymous mmap for large ones. The threshold starts at 128 KiB and is adjustable with mallopt. `free` of such a block calls `munmap`, returning the memory to the kernel immediately.',
    ],
    experiments: [
      'Change MAP_SHARED to MAP_PRIVATE for the file mapping. Does read() still see "Hello mmap"?',
      'Map the file with only PROT_READ and keep the store `p[0] = \'H\'`. Which signal kills the program?',
      'Print the pointer returned by mmap with %p. Compare it with the address of a local variable and of a global.',
      'Map 3 × page bytes of anonymous memory and write one byte in each page. Each first touch is a page fault (perf stat -e page-faults would count them on a real machine).',
    ],
    debug: {
      brief: 'make_greeting returns a pointer that is not NULL and printing "got a pointer back" works, but printing the greeting crashes with a segmentation fault.',
      code: String.raw`#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <sys/mman.h>

// Returns a buffer holding a greeting. The caller only reads it.
static char *make_greeting(void) {
    char *buf = mmap(NULL, 4096, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    strcpy(buf, "hello");
    munmap(buf, 4096);              // BUG: "cleaning up" before the caller has used it
    return buf;
}

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);
    char *g = make_greeting();
    printf("got a pointer back\n");
    printf("greeting: %s\n", g);
    return 0;
}
`, realOnly: true,
      hint: 'What does munmap do to the address range? Is the pointer value itself still meaningful?',
      rootCause: 'munmap removed the mapping before the caller used it. The pointer still holds the old address, but no memory is mapped there any more, so the read inside printf faults and the process is killed by SIGSEGV. This is a use-after-free, only with pages instead of heap blocks.',
      fix: 'Unmap only when the data is no longer needed: return the buffer and let the caller call munmap(g, 4096) after printing (and document who owns the mapping).',
    },
    quiz: [
      { q: 'What does mmap return when it fails?', options: ['NULL', 'MAP_FAILED, which is (void *)-1', '0', 'It never fails'], answer: 1, explain: 'mmap returns MAP_FAILED on error and sets errno. Comparing with NULL misses the error.' },
      { q: 'A process maps a file with MAP_PRIVATE and writes to it. What does another process reading the file with read() see?', options: ['The new bytes', 'The original bytes', 'Zeros', 'An error'], answer: 1, explain: 'MAP_PRIVATE is copy-on-write: the writer gets a private copy of the page and the file is not modified.' },
      { q: 'On x86-64 Linux, mmap(NULL, 100, ...) of anonymous memory succeeds. How many bytes are actually mapped?', options: ['100', '128', '4096', '65536'], answer: 2, explain: 'Mappings are whole pages: the length is rounded up to 4096 bytes, the page size on x86-64.' },
      { q: 'Which signal results from touching a mapped page that lies entirely beyond the end of the mapped file?', options: ['SIGSEGV', 'SIGBUS', 'SIGPIPE', 'SIGILL'], answer: 1, explain: 'The address is part of a mapping, but there is no file data behind it: the kernel raises SIGBUS.' },
    ],
    practical: { task: 'Which mmap flag makes stores visible to other processes that map the same file?', accept: ['map_shared', 'shared'], hint: 'The opposite of MAP_PRIVATE.', explain: 'MAP_SHARED: the pages belong to the page cache of the file (or to the shared memory object), so every mapper sees the same bytes.' },
  }),

  /* ------------------------------------------------------------------ 8 */
  L({
    id: 'm9-ioctl-fcntl', title: 'ioctl and fcntl',
    summary: 'fcntl changes how an open file behaves: non-blocking, close-on-exec, locks. ioctl is the escape hatch for device-specific commands.',
    prerequisites: ['m9-dup', 'm9-pipes'],
    intro: [
      'Once a file is open, **fcntl** ("file control") reads and changes its properties: `fcntl(fd, cmd, ...)`. `F_GETFL`/`F_SETFL` get and set the **file status flags** (`O_NONBLOCK`, `O_APPEND`...). `F_GETFD`/`F_SETFD` get and set the descriptor flag **FD_CLOEXEC**, which closes the fd on exec; **O_CLOEXEC** sets it already when the fd is created. `F_DUPFD` duplicates like dup, but with a minimum number. `F_SETLK`/`F_SETLKW` take record locks on parts of a file.',
      'Change flags with a **read-modify-write**: `flags = fcntl(fd, F_GETFL); fcntl(fd, F_SETFL, flags | O_NONBLOCK);`. **F_SETFL replaces all the changeable flags at once.** Passing only `O_NONBLOCK` silently clears `O_APPEND` and the others.',
      '**ioctl** ("I/O control") sends a device-specific command that does not fit read and write: `ioctl(fd, request, arg)`. Each driver defines its own requests, and each **request code** names one. `TIOCGWINSZ` asks a terminal for its size in rows and columns. **FIONREAD** asks how many bytes are waiting to be read. `SIOCGIFFLAGS` asks a socket about a network interface\'s flags, and `ethtool` talks to network drivers through `SIOCETHTOOL`. If the fd does not support a request, ioctl fails with **ENOTTY** ("inappropriate ioctl for device").',
      'The difference in one sentence: **fcntl works the same on every kind of fd, because it changes the kernel\'s generic file bookkeeping; ioctl is passed to the specific driver or subsystem behind the fd.** When you write a Linux driver later, its `unlocked_ioctl` function is what receives these requests.',
    ],
    terms: [
      { term: 'fcntl', meaning: 'File control: get or set fd flags, status flags, locks, pipe size and more on an open fd.' },
      { term: 'File status flags', meaning: 'O_APPEND, O_NONBLOCK, O_ASYNC... Stored in the open file description, so dup\'d and inherited fds share them.' },
      { term: 'FD_CLOEXEC', meaning: 'Descriptor flag: close this fd automatically on a successful exec. Stored per fd.' },
      { term: 'O_CLOEXEC', meaning: 'Flag for open and socket that sets FD_CLOEXEC atomically at creation.' },
      { term: 'ioctl', meaning: 'Device- or subsystem-specific control call: ioctl(fd, request, argument).' },
      { term: 'Request code', meaning: 'The number naming an ioctl command. It encodes direction, size and a driver-chosen number (_IOR, _IOW macros).' },
      { term: 'ENOTTY', meaning: 'ioctl error: this fd does not understand that request. The name is historical.' },
      { term: 'FIONREAD', meaning: 'ioctl that returns how many bytes can be read right now.' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'cloexec' }, caption: 'The "Close-on-exec" example marks fd 3 with FD_CLOEXEC, forks, and execs a worker: fd 3 disappears from the child, fd 4 survives. Then open "Pipe full, non-blocking" to see O_NONBLOCK, a status flag shared through the open file description.' },
    program: { realOnly: true, note: 'In the System calls tab: pipe2([3, 4], 0), fcntl(3, F_GETFL) = 0 (flags O_RDONLY), fcntl(3, F_SETFL, O_RDONLY|O_NONBLOCK), the read returning -1 EAGAIN, fcntl(4, F_SETFD, FD_CLOEXEC), ioctl(3, FIONREAD, [5]) = 0, ioctl(3, TIOCGWINSZ, ...) = -1 ENOTTY and fcntl(3, F_GETPIPE_SZ) = 65536.', code: String.raw`#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <sys/ioctl.h>
#include <unistd.h>

int main(void) {
    int p[2];
    pipe(p);

    // fcntl F_GETFL / F_SETFL: file status flags of the open file description
    int fl = fcntl(p[0], F_GETFL);
    printf("read end: O_NONBLOCK is %s\n", (fl & O_NONBLOCK) ? "on" : "off");
    fcntl(p[0], F_SETFL, fl | O_NONBLOCK);       // add one flag, keep the others
    char c;
    ssize_t n = read(p[0], &c, 1);               // empty pipe: returns at once instead of sleeping
    printf("read on empty non-blocking pipe: %zd, errno = %s\n", n, strerrorname_np(errno));

    // fcntl F_GETFD / F_SETFD: the descriptor flag FD_CLOEXEC (close on exec)
    printf("FD_CLOEXEC before: %d\n", fcntl(p[1], F_GETFD) & FD_CLOEXEC);
    fcntl(p[1], F_SETFD, FD_CLOEXEC);
    printf("FD_CLOEXEC after:  %d\n", fcntl(p[1], F_GETFD) & FD_CLOEXEC);

    // fcntl F_DUPFD: like dup, but the new number is at least 10
    int d = fcntl(p[1], F_DUPFD, 10);
    printf("F_DUPFD with minimum 10 gave fd %d\n", d);
    close(d);

    // ioctl FIONREAD: how many bytes are waiting in the pipe
    write(p[1], "12345", 5);
    int avail = 0;
    ioctl(p[0], FIONREAD, &avail);
    printf("ioctl FIONREAD: %d bytes waiting\n", avail);

    // ioctl TIOCGWINSZ asks a terminal for its size; a pipe is not a terminal
    struct winsize ws;
    int r = ioctl(p[0], TIOCGWINSZ, &ws);
    printf("TIOCGWINSZ on a pipe: %d, errno = %s (%s)\n", r, strerrorname_np(errno), strerror(errno));

    // F_GETPIPE_SZ (Linux only): the pipe's capacity
    printf("pipe capacity: %d bytes\n", fcntl(p[0], F_GETPIPE_SZ));
    close(p[0]);
    close(p[1]);
    return 0;
}
` },
    internals: [
      '**Two kinds of flags.** They live in different places. **Descriptor flags** (only `FD_CLOEXEC`) sit in the process\'s fd table slot, so dup\'d copies do not share them. **Status flags** (`O_APPEND`, `O_NONBLOCK`, `O_ASYNC`, `O_DIRECT`) sit in the shared open file description: setting `O_NONBLOCK` on a socket in one process also affects the other process that inherited it. The access mode (O_RDONLY/O_WRONLY/O_RDWR) is stored there too, but F_SETFL cannot change it.',
      '**Close-on-exec.** It matters for security and correctness. Without it, every fd a program has open leaks into every program it execs: a child could read a private key file, or keep a pipe\'s write end open so the reader never sees EOF. Setting it with a separate `fcntl(F_SETFD)` call after `open` leaves a window in which another thread can fork and exec. That is why `O_CLOEXEC` (and `SOCK_CLOEXEC`, `pipe2(O_CLOEXEC)`) exist.',
      '**Request codes.** Macros from `<asm/ioctl.h>` build them: `_IO(type, nr)`, `_IOR(type, nr, datatype)` (driver writes to user memory), `_IOW` (driver reads it), `_IOWR`. The size and direction bits let the kernel and tools like strace understand the argument. In the kernel the call ends in the driver\'s `unlocked_ioctl` (or in a subsystem handler for sockets and terminals), which must copy data with `copy_from_user`/`copy_to_user`.',
      '**Linux extras.** Linux adds fcntl commands beyond POSIX: `F_GETPIPE_SZ`/`F_SETPIPE_SZ` (the program prints a pipe\'s capacity, 65536 bytes), `F_SETSIG`, `F_OFD_SETLK` (locks owned by the open file description rather than the process), and `F_ADD_SEALS` for memfd sealing.',
    ],
    experiments: [
      'Print fcntl(1, F_GETFL) & O_ACCMODE. Is your stdout opened O_WRONLY or O_RDWR? (A terminal is usually opened O_RDWR.)',
      'Call fcntl(p[0], F_SETPIPE_SZ, 4096), then print F_GETPIPE_SZ again.',
      'Remove the FIONREAD write and call ioctl FIONREAD on the empty pipe. What does it report?',
      'In the lab, edit the "Close-on-exec" script: remove `cloexec 3` and watch the worker read the secret file\'s fd.',
    ],
    debug: {
      brief: 'The log was opened with O_APPEND so that every write goes to the end. After switching it to non-blocking mode, "LINE 2" overwrites "line 1" instead of being appended.',
      code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

// A log file opened in append mode, later switched to non-blocking.
int main(void) {
    const char *path = "/tmp/m9-append.log";
    int fd = open(path, O_WRONLY | O_CREAT | O_TRUNC | O_APPEND, 0644);
    write(fd, "line 1\n", 7);

    fcntl(fd, F_SETFL, O_NONBLOCK);            // BUG: replaces ALL status flags
    printf("O_APPEND is now %s\n", (fcntl(fd, F_GETFL) & O_APPEND) ? "on" : "off");

    lseek(fd, 0, SEEK_SET);                    // some other code moved the offset
    write(fd, "LINE 2\n", 7);                  // with O_APPEND this would still go to the end
    close(fd);

    char buf[64];
    fd = open(path, O_RDONLY);
    ssize_t n = read(fd, buf, sizeof buf);
    close(fd);
    printf("file contains:\n%.*s", (int)n, buf);
    unlink(path);
    return 0;
}
`, realOnly: true,
      hint: 'What does F_SETFL do with the flags that you do not pass?',
      rootCause: '`fcntl(fd, F_SETFL, O_NONBLOCK)` sets the changeable status flags to exactly O_NONBLOCK, which clears O_APPEND. Without O_APPEND the write goes to the current offset, which the lseek moved to 0, so "LINE 2" overwrote the first line.',
      fix: 'Read, modify, write: `int fl = fcntl(fd, F_GETFL); fcntl(fd, F_SETFL, fl | O_NONBLOCK);` (and check both return values).',
    },
    quiz: [
      { q: 'Where is O_NONBLOCK stored?', options: ['In the process\'s fd table slot', 'In the open file description, shared by all fds that refer to it', 'In the inode on disk', 'In the C library'], answer: 1, explain: 'It is a file status flag. dup\'d fds and fds inherited across fork share it.' },
      { q: 'What does ioctl(fd, TIOCGWINSZ, &ws) return when fd is a pipe?', options: ['0 and ws = 0 rows', '-1 with errno ENOTTY', '-1 with EBADF', 'It blocks'], answer: 1, explain: 'A pipe has no terminal size. The request is not supported for this kind of file, so ioctl fails with ENOTTY.' },
      { q: 'Why is open(path, O_RDONLY | O_CLOEXEC) better than open followed by fcntl(fd, F_SETFD, FD_CLOEXEC) in a multithreaded program?', options: ['It is faster', 'Another thread could fork and exec between the two calls and leak the fd', 'fcntl cannot set FD_CLOEXEC', 'There is no difference'], answer: 1, explain: 'O_CLOEXEC sets the flag atomically when the fd is created, closing the race window.' },
    ],
    practical: { task: 'Write the fcntl command constant used to read the file status flags (such as O_NONBLOCK) of an fd.', accept: ['f_getfl'], hint: 'GET + FL(ags).', explain: 'F_GETFL returns the access mode and status flags; F_SETFL changes the status flags. F_GETFD/F_SETFD are for the descriptor flag FD_CLOEXEC.' },
  }),

  /* ------------------------------------------------------------------ 9 */
  L({
    id: 'm9-pthreads', title: 'POSIX threads',
    summary: 'One process can run several threads. pthread_create starts one and pthread_join waits for it; threads share memory and files, but each has its own registers and stack.',
    prerequisites: ['m9-fork', 'm3-struct'],
    intro: [
      'A **thread** is one flow of execution: its own registers (including the instruction pointer) and its own **stack**. A process starts with one thread running `main`. All threads of a process **share** the same memory (globals, heap, even each other\'s stacks if you pass pointers), the same open files and the same PID. Communication is trivial, just use a variable, and so are mistakes.',
      '**pthread_create** starts a new thread: `pthread_create(&tid, NULL, fn, arg)` runs `fn(arg)` and stores the thread\'s **pthread_t** handle in `tid`. The function has type `void *fn(void *)`. Data goes in through the `void *` argument (usually a pointer to a struct), and a `void *` result can come back. **pthread_join** waits for the thread to finish and collects that result, as `pthread_join(tid, &ret)`, much like `waitpid` for processes. A **detached thread** is one nobody joins: it frees itself when it ends.',
      'Threads keep several CPU cores busy (split an array into slices, as the program does) and let a program wait on several things at once. They are cheaper than processes to create and switch, and they share data directly. The price: **every shared variable written by one thread and read by another needs synchronization** (the next lessons). The kernel gives each thread its own ID, the **TID**, and `errno` lives in **thread-local storage**, one copy per thread.',
      'pthread functions do **not** set `errno`. They return 0 on success or an error number directly (`EAGAIN` if a thread cannot be created, for instance). Since glibc 2.34 the pthread functions are part of libc itself, so no `-lpthread` is needed (adding it is harmless). On older systems, compile threaded code with `-pthread`.',
    ],
    terms: [
      { term: 'Thread', meaning: 'An independent flow of execution inside a process. Own registers and stack; memory and fds shared with the other threads.' },
      { term: 'pthread_create', meaning: 'Starts a new thread running fn(arg). Returns 0 or an error number.' },
      { term: 'pthread_join', meaning: 'Waits for a thread to finish and receives its return value.' },
      { term: 'pthread_t', meaning: 'Opaque thread handle used by the pthread functions.' },
      { term: 'TID', meaning: 'The kernel\'s ID of a thread (gettid()). In the main thread, TID = PID.' },
      { term: 'Detached thread', meaning: 'A thread nobody will join (pthread_detach). Its resources are freed automatically when it ends.' },
      { term: 'Thread-local storage', meaning: 'Variables with one copy per thread (_Thread_local in C11). errno is one.' },
    ],
    lab: { id: 'm9-threads', props: { scenario: 'race', only: ['race', 'mutex'] }, caption: 'A preview of why threads need care. You are the scheduler: choose which thread runs each machine-level step of count++. With the example schedule both threads read 0 and one increment is lost. Then switch to the mutex version.' },
    program: { realOnly: true, note: 'In the System calls tab each pthread_create shows up as clone3(...) or clone(...) with CLONE_VM|CLONE_FS|CLONE_FILES|CLONE_SIGHAND|CLONE_THREAD...: a thread is a task that shares everything. The step view follows the main thread only.', code: String.raw`#define _GNU_SOURCE
#include <pthread.h>
#include <stdio.h>
#include <unistd.h>

#define N 120
#define THREADS 3

static int data[N];                 // global: every thread of the process can see it

// What each thread is given, and where it leaves its answer.
struct job {
    int id;
    int from, to;                   // the slice [from, to) this thread adds up
    long sum;                       // result, written by the thread
    pid_t pid, tid;                 // process id and kernel thread id seen by the thread
};

static void *worker(void *arg) {
    struct job *j = arg;            // the void * passed to pthread_create
    long s = 0;                     // locals live on this thread's own stack
    for (int i = j->from; i < j->to; i++)
        s += data[i];
    j->sum = s;
    j->pid = getpid();
    j->tid = gettid();
    return j;                       // the return value is collected by pthread_join
}

int main(void) {
    for (int i = 0; i < N; i++) data[i] = i + 1;   // 1 + 2 + ... + 120

    pthread_t tid[THREADS];
    struct job jobs[THREADS];
    for (int t = 0; t < THREADS; t++) {
        jobs[t] = (struct job){.id = t, .from = t * N / THREADS, .to = (t + 1) * N / THREADS};
        int err = pthread_create(&tid[t], NULL, worker, &jobs[t]);
        if (err != 0) { printf("pthread_create failed: %d\n", err); return 1; }
    }

    long total = 0;
    for (int t = 0; t < THREADS; t++) {
        void *ret;
        pthread_join(tid[t], &ret);                // wait for thread t to finish
        struct job *j = ret;
        printf("thread %d summed [%d, %d): %ld\n", j->id, j->from, j->to, j->sum);
        total += j->sum;
    }
    printf("total = %ld (expected %d)\n", total, N * (N + 1) / 2);
    printf("same PID as main in every thread: %s\n",
           jobs[0].pid == getpid() && jobs[1].pid == getpid() && jobs[2].pid == getpid() ? "yes" : "no");
    printf("three different thread ids: %s\n",
           jobs[0].tid != jobs[1].tid && jobs[1].tid != jobs[2].tid && jobs[0].tid != jobs[2].tid ? "yes" : "no");
    return 0;
}
` },
    internals: [
      '**Create.** Linux implements threads as **tasks** that share an address space. glibc\'s NPTL calls `clone` (or `clone3`) with `CLONE_VM` (same memory), `CLONE_FILES` (same fd table), `CLONE_SIGHAND` (same signal handlers) and `CLONE_THREAD` (same thread group, so the same PID). Each task has its own TID, kernel stack and scheduling state, so the scheduler runs threads independently on different cores.',
      '**Stack.** Each thread needs its own user stack, which glibc allocates with mmap. Its default size comes from the stack size limit (`ulimit -s`, commonly 8 MiB); `pthread_attr_setstacksize` changes it. Separate stacks keep local variables private to the thread that declares them. A pointer to a local can still be passed to another thread, and it is dangerous once that function returns.',
      '**Pass data.** Give each thread its **own** argument object, as the program does with `jobs[t]`. Passing `&i` of a loop variable to several threads is a classic bug: the loop changes i while the threads are starting, so several may see the same value. Results come back through the argument struct or the `void *` return value. Never return the address of a local variable of the thread function.',
      '**End.** A thread ends by returning from its function or calling `pthread_exit`. Returning from `main` (or calling `exit`) ends the **whole process**, killing all other threads immediately. A thread that is never joined and not detached keeps a little memory, like a zombie process, until the process ends.',
      '**Shared state.** Threads share most process-wide state: current directory, umask, signal dispositions, file locks. Each has its own signal mask (`pthread_sigmask`), its own `errno` (thread-local) and its own scheduling priority. A process-directed signal is delivered to any one thread that does not block it.',
    ],
    experiments: [
      'Change THREADS to 4 (keep N = 120, divisible by 4). Do the slices still cover [0, 120) exactly?',
      'Pass `&t` (the loop variable) instead of `&jobs[t]` and print j->id inside the thread. Depending on timing, some ids may repeat or be skipped.',
      'Return early from main without joining. What happens to the threads\' output?',
      'In the lab, run the race with the schedule "1 1 1 2 2 2", then "1 2 1 2 1 2". Same program, two results.',
    ],
    debug: {
      brief: 'The worker thread should print "worker: report saved", but only main\'s line appears and the program exits with status 0.',
      code: String.raw`#define _GNU_SOURCE
#include <pthread.h>
#include <stdio.h>
#include <unistd.h>

static void *save_report(void *arg) {
    (void)arg;
    usleep(200 * 1000);                      // pretend the work takes 200 ms
    printf("worker: report saved\n");
    return NULL;
}

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);
    pthread_t t;
    pthread_create(&t, NULL, save_report, NULL);
    printf("main: worker started, returning from main\n");
    return 0;                                // BUG: no pthread_join(t, NULL)
}
`, realOnly: true,
      hint: 'What does returning from main do to the other threads of the process?',
      rootCause: 'Returning from main calls exit(), which ends the whole process, including the worker thread that is still sleeping. The worker never reaches its printf.',
      fix: 'Call `pthread_join(t, NULL);` before returning from main (or end main with `pthread_exit(NULL)`, which ends only the main thread and lets the process live until the last thread ends).',
    },
    quiz: [
      { q: 'Which of these is NOT shared between the threads of one process?', options: ['Global variables', 'Open file descriptors', 'The stack of each thread (its local variables, as a separate region)', 'The PID'], answer: 2, explain: 'Each thread has its own stack and registers. Everything else in the list is shared (although a pointer into another thread\'s stack still works, the stack itself belongs to one thread).' },
      { q: 'pthread_create fails because of a resource limit. How does it report the error?', options: ['Returns -1 and sets errno', 'Returns an error number such as EAGAIN', 'Raises SIGSEGV', 'Returns NULL'], answer: 1, explain: 'pthread functions return the error number directly and do not set errno.' },
      { q: 'main creates a thread and then calls exit(0) immediately. What happens to the thread?', options: ['It keeps running', 'It is terminated together with the process', 'It becomes a zombie', 'It becomes a new process'], answer: 1, explain: 'exit ends the process, and every thread of it.' },
    ],
    practical: { task: 'Which pthread function waits for a thread to finish and collects its return value?', accept: ['pthread_join', 'pthread_join()'], hint: 'The thread equivalent of waitpid.', explain: 'pthread_join(tid, &ret) sleeps until the thread ends and stores its return value in ret.' },
  }),

  /* ------------------------------------------------------------------ 10 */
  L({
    id: 'm9-sync', title: 'Mutexes, semaphores and condition variables',
    summary: 'Three classic tools coordinate threads: a mutex for mutual exclusion, a condition variable for waiting until something is true, and a semaphore for counting.',
    prerequisites: ['m9-pthreads'],
    intro: [
      'A **mutex** (mutual exclusion lock) lets only one thread at a time run the code between `pthread_mutex_lock(&m)` and `pthread_mutex_unlock(&m)`: the **critical section**. A thread that tries to lock a mutex held by another thread **blocks** until it is released. **Give every shared variable one mutex, and hold it for every access, reads included.**',
      'A **condition variable** lets a thread sleep until a condition on shared data becomes true, without burning CPU in a loop. The pattern is fixed: lock the mutex, then `while (!condition) pthread_cond_wait(&cv, &m);`. **pthread_cond_wait** unlocks the mutex and goes to sleep in one **atomic** step, and re-locks the mutex before returning. The thread that changes the data calls `pthread_cond_signal` (wake one waiter) or `pthread_cond_broadcast` (wake all).',
      'Re-check the condition in a **while** loop, not an `if`. POSIX allows a **spurious wake-up**, and another thread may consume the item between the signal and the moment the waiter re-locks the mutex. A condition variable has no memory: a signal sent when nobody waits is lost. **The shared data, not the signal, is the truth.**',
      'A **semaphore** is a counter with two atomic operations. `sem_wait` decrements it, sleeping while it is 0; `sem_post` increments it and wakes a sleeper. Set to N, it lets at most N threads into a region (a pool of N connections, for example). Set to 0, it is a "something is ready" signal that, unlike a condition variable, remembers posts made before anyone waited. The program\'s **bounded buffer**, a producer and a consumer sharing a queue, is the classic exercise for all three. On Linux, glibc builds these locks on the **futex**.',
    ],
    terms: [
      { term: 'Critical section', meaning: 'Code that accesses shared data and must not be run by two threads at once.' },
      { term: 'Mutex', meaning: 'A lock with an owner. lock blocks while another thread holds it; only the owner unlocks it.' },
      { term: 'Condition variable', meaning: 'A queue of sleeping threads waiting for a condition on data protected by a mutex.' },
      { term: 'pthread_cond_wait', meaning: 'Atomically releases the mutex and sleeps; re-acquires the mutex before returning.' },
      { term: 'Spurious wake-up', meaning: 'A return from cond_wait although nobody signalled. POSIX allows it, so always loop.' },
      { term: 'Semaphore', meaning: 'A non-negative counter. sem_wait takes one (sleeping at 0); sem_post gives one back.' },
      { term: 'Bounded buffer', meaning: 'A fixed-size queue between producer and consumer threads. The producer waits when it is full, the consumer when it is empty.' },
      { term: 'Futex', meaning: 'Linux "fast user-space mutex": locks are taken with atomic instructions, and the futex system call is used only to sleep or wake.' },
    ],
    lab: { id: 'm9-threads', props: { scenario: 'condvar', only: ['mutex', 'condvar'] }, caption: 'Condition variable hand-off: the consumer locks, finds ready == 0 and sleeps (releasing the mutex in the same step); the producer writes data, sets ready, signals, unlocks; the consumer re-locks and reads 42. Try the "other order" where the producer runs first: the consumer never waits at all.' },
    program: { realOnly: true, note: 'In the System calls tab, contended lock/wait/post operations appear as futex(..., FUTEX_WAIT_PRIVATE, ...) and FUTEX_WAKE_PRIVATE calls. Uncontended locks need no system call, so they do not appear.', code: String.raw`#define _GNU_SOURCE
#include <pthread.h>
#include <semaphore.h>
#include <stdio.h>
#include <unistd.h>

// A bounded buffer (a queue with 2 slots) shared by a producer and a consumer.
#define SLOTS 2
#define ITEMS 5
static int buf[SLOTS];
static int count = 0, in = 0, out = 0;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t not_full = PTHREAD_COND_INITIALIZER;
static pthread_cond_t not_empty = PTHREAD_COND_INITIALIZER;

static void *producer(void *arg) {
    (void)arg;
    for (int i = 1; i <= ITEMS; i++) {
        pthread_mutex_lock(&lock);
        while (count == SLOTS)                   // re-check the condition after every wake-up
            pthread_cond_wait(&not_full, &lock); // unlocks, sleeps, re-locks before returning
        buf[in] = i * 100;
        in = (in + 1) % SLOTS;
        count++;
        pthread_cond_signal(&not_empty);         // wake the consumer if it sleeps
        pthread_mutex_unlock(&lock);
    }
    return NULL;
}

static void *consumer(void *arg) {
    (void)arg;
    for (int i = 0; i < ITEMS; i++) {
        pthread_mutex_lock(&lock);
        while (count == 0)
            pthread_cond_wait(&not_empty, &lock);
        int v = buf[out];
        out = (out + 1) % SLOTS;
        count--;
        pthread_cond_signal(&not_full);
        pthread_mutex_unlock(&lock);
        printf("consumer got %d\n", v);          // only this thread prints: order is fixed
    }
    return NULL;
}

// A counting semaphore that starts at 2: at most two threads inside at a time.
static sem_t slots;
static int inside = 0, max_inside = 0;
static pthread_mutex_t stats = PTHREAD_MUTEX_INITIALIZER;

static void *visitor(void *arg) {
    (void)arg;
    sem_wait(&slots);                            // take a slot (sleeps while the count is 0)
    pthread_mutex_lock(&stats);
    if (++inside > max_inside) max_inside = inside;
    pthread_mutex_unlock(&stats);
    usleep(1000);                                // stay inside for 1 ms
    pthread_mutex_lock(&stats);
    inside--;
    pthread_mutex_unlock(&stats);
    sem_post(&slots);                            // give the slot back
    return NULL;
}

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);
    pthread_t p, c;
    pthread_create(&c, NULL, consumer, NULL);
    pthread_create(&p, NULL, producer, NULL);
    pthread_join(p, NULL);
    pthread_join(c, NULL);
    printf("buffer empty at the end: count = %d\n", count);

    sem_init(&slots, 0, 2);
    pthread_t v[5];
    for (int i = 0; i < 5; i++) pthread_create(&v[i], NULL, visitor, NULL);
    for (int i = 0; i < 5; i++) pthread_join(v[i], NULL);
    printf("5 visitors, semaphore of 2: never more than 2 inside: %s\n", max_inside <= 2 ? "yes" : "no");
    sem_destroy(&slots);
    return 0;
}
` },
    internals: [
      '**Lock.** glibc\'s mutex is a 32-bit word in user memory. Locking an unlocked mutex is one atomic compare-and-swap, with no system call. Only if the mutex is held does the thread mark it "contended" and call `futex(FUTEX_WAIT)` to sleep in the kernel. Unlocking a contended mutex calls `futex(FUTEX_WAKE)`. That is why the System calls tab shows futex only sometimes.',
      '**Wait.** `pthread_cond_wait` must release the mutex and start sleeping as one atomic step. If it unlocked first and slept second, the producer could set ready and signal in between, and the waiter would sleep forever, having missed the signal. The lab\'s condvar scenario shows the release and the sleep in one step.',
      '**Mutex types.** The default (glibc: `PTHREAD_MUTEX_NORMAL`-like) does no checks. Locking it twice in the same thread deadlocks; POSIX leaves relocking a default mutex undefined. `PTHREAD_MUTEX_ERRORCHECK` returns EDEADLK instead, and `PTHREAD_MUTEX_RECURSIVE` lets the owner lock it again (it must unlock as often). Process-shared mutexes (`PTHREAD_PROCESS_SHARED`) can be placed in shared memory.',
      '**Semaphores.** Unnamed semaphores (`sem_init`) live in memory you provide. Named ones (`sem_open("/name")`) live in /dev/shm, and unrelated processes can open them. A signal handler can interrupt `sem_wait`, which then fails with EINTR, so production code loops on it.',
      '**Hold briefly.** Do I/O, printing and expensive computation outside the critical section, as the program\'s consumer does: it prints after unlocking. Long critical sections serialize the threads and waste the cores you created them for.',
    ],
    experiments: [
      'Change SLOTS to 1 and ITEMS to 10. The producer and consumer now alternate strictly. Does the output change?',
      'Replace `while (count == 0)` with `if (count == 0)` and add a second consumer thread. Why can a consumer now read an empty slot?',
      'Initialize the semaphore to 1: it is now a lock. What is the maximum of max_inside?',
      'In the lab, write your own schedule for the condvar scenario in which the producer signals before the consumer waits. Does the consumer still read 42?',
    ],
    debug: {
      brief: 'The first withdraw is refused correctly (-1), but the second call never returns. A 1-second alarm kills the program.',
      code: String.raw`#define _GNU_SOURCE
#include <pthread.h>
#include <stdio.h>
#include <unistd.h>

static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static int balance = 100;

// Take money out of the shared account. Returns 0 on success, -1 if it is too much.
static int withdraw(int amount) {
    pthread_mutex_lock(&lock);
    if (amount > balance)
        return -1;                       // BUG: returns while still holding the lock
    balance -= amount;
    pthread_mutex_unlock(&lock);
    return 0;
}

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);
    alarm(1);                            // safety net: SIGALRM ends the program after 1 second
    printf("withdraw 500: %d\n", withdraw(500));
    printf("withdraw 30: %d\n", withdraw(30));
    printf("balance = %d\n", balance);
    return 0;
}
`, realOnly: true,
      hint: 'Follow every path through withdraw. Does each one that locks also unlock?',
      rootCause: 'The early `return -1` leaves the function with the mutex still locked. The second call locks it again from the same thread. POSIX leaves relocking a default mutex undefined; glibc\'s default mutex simply blocks forever, waiting for itself.',
      fix: 'Unlock on every path: `if (amount > balance) { pthread_mutex_unlock(&lock); return -1; }`, or use a single exit point (`int r = -1; lock; if (...) { ...; r = 0; } unlock; return r;`). An ERRORCHECK mutex would have turned the hang into an EDEADLK error.',
    },
    quiz: [
      { q: 'Why must the waiter use `while (!ready)` rather than `if (!ready)` around pthread_cond_wait?', options: ['while is faster', 'Spurious wake-ups are allowed, and another thread may consume the item before the waiter re-locks the mutex', 'if does not compile with pthread_cond_wait', 'To release the mutex twice'], answer: 1, explain: 'Returning from cond_wait only means "maybe something changed". The condition must be re-checked with the mutex held.' },
      { q: 'A thread calls pthread_cond_signal when no thread is waiting on that condition variable. What happens?', options: ['The next waiter returns immediately', 'The signal is lost', 'The call blocks', 'It is an error'], answer: 1, explain: 'Condition variables have no memory. That is why the waiter checks a shared variable (ready) under the mutex instead of relying on the signal.' },
      { q: 'A semaphore is initialized to 3. Five threads call sem_wait and none has called sem_post yet. How many threads are sleeping?', options: ['0', '2', '3', '5'], answer: 1, explain: 'The first three decrement the count to 0 and continue; the other two sleep until someone posts.' },
      { q: 'What does pthread_cond_wait do with the mutex?', options: ['Nothing', 'Releases it while sleeping and re-acquires it before returning', 'Destroys it', 'Locks it a second time'], answer: 1, explain: 'It unlocks atomically with going to sleep, so the signalling thread can take the mutex, and locks it again before the waiter continues.' },
    ],
    practical: { task: 'Which pthread function wakes all threads waiting on a condition variable?', accept: ['pthread_cond_broadcast', 'pthread_cond_broadcast()'], hint: 'signal wakes one; the other wakes everyone.', explain: 'pthread_cond_broadcast wakes every waiter; each re-locks the mutex in turn and re-checks its condition.' },
  }),

  /* ------------------------------------------------------------------ 11 */
  L({
    id: 'm9-atomics', title: 'Spinlocks and atomics', level: 'advanced',
    summary: 'C11 atomic operations make a read-modify-write one indivisible step. A spinlock is a lock built from them that busy-waits instead of sleeping.',
    prerequisites: ['m9-sync'],
    intro: [
      '`count++` looks like one operation, but the CPU does it in three: **load** the value into a register, **add** 1, **store** it back. This is a **read-modify-write (RMW)**. If two threads interleave those steps, one increment is lost. Unsynchronized access like this is a **data race**.',
      'An **atomic operation** does the whole read-modify-write as **one indivisible step**: no other thread can see or change the variable in the middle. C11 provides them in `<stdatomic.h>`: types such as `atomic_int` and `atomic_long`, and functions such as **atomic_fetch_add**, `atomic_load`, `atomic_store` and `atomic_compare_exchange_strong`. Most are **lock-free**: real atomic instructions, not a hidden lock.',
      '**Compare-and-swap (CAS)** is the most general atomic: "if the variable still holds the value I expect, replace it with my new value; otherwise tell me what it holds now". Lock-free stacks, queues and counters are built from CAS loops. `atomic_compare_exchange_strong(&v, &expected, desired)` returns true on success. On failure it writes the current value into `expected`, as the program shows.',
      'A **spinlock** is the simplest lock built on atomics: a flag that is 0 when free. To lock, atomically set it to 1 and look at the old value with `atomic_flag_test_and_set` (an **atomic_flag** operation). Repeat (**spin**) while the old value was 1. Unlock by clearing it. Spinning burns CPU, so **a spinlock only pays off when the critical section is a few instructions long and the holder runs on another core**. The Linux kernel uses spinlocks heavily, for example in interrupt handlers, which cannot sleep. User programs usually prefer mutexes, which sleep.',
    ],
    terms: [
      { term: 'Atomic operation', meaning: 'An operation no other thread can see half-done. In C11: operations on _Atomic types.' },
      { term: 'Read-modify-write (RMW)', meaning: 'Read a value, compute, write it back. Not atomic unless done with an atomic instruction.' },
      { term: 'atomic_fetch_add', meaning: 'Atomically adds to a variable and returns the old value.' },
      { term: 'Compare-and-swap (CAS)', meaning: 'Atomically: if *p == expected then *p = desired. Reports success, or the actual value.' },
      { term: 'Spinlock', meaning: 'A lock that busy-waits (loops) until it is free, instead of sleeping.' },
      { term: 'atomic_flag', meaning: 'The one C11 type guaranteed to be lock-free. Supports test_and_set and clear.' },
      { term: 'Lock-free', meaning: 'Implemented with atomic instructions, not a hidden lock. atomic_is_lock_free tells you.' },
      { term: 'Data race', meaning: 'Two threads access the same non-atomic object, at least one writes, without synchronization. Undefined behaviour in C11.' },
    ],
    lab: { id: 'm9-threads', props: { scenario: 'atomic', only: ['race', 'atomic', 'mutex'] }, caption: 'Compare three versions of "count++ in two threads": plain load/add/store (try to lose an update), the mutex version, and atomic_fetch_add — a single step that no schedule can split.' },
    program: { realOnly: true, note: 'Four threads each add 20 000 times through an atomic and through a spinlock. Both totals are exact on every run. The step view follows main, which only creates and joins the threads.', code: String.raw`#define _GNU_SOURCE
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>

#define THREADS 4
#define ROUNDS 20000

static atomic_long hits = 0;               // updated with atomic read-modify-write instructions

static atomic_flag spin = ATOMIC_FLAG_INIT;  // a tiny spinlock: clear = free, set = taken
static long protected_total = 0;           // a plain variable, only touched while holding spin

static void spin_lock(void) {
    // test_and_set sets the flag and returns its OLD value in one atomic step.
    // Old value true = someone else holds it: keep trying (spinning).
    while (atomic_flag_test_and_set_explicit(&spin, memory_order_acquire))
        ;
}

static void spin_unlock(void) {
    atomic_flag_clear_explicit(&spin, memory_order_release);
}

static void *worker(void *arg) {
    (void)arg;
    for (int i = 0; i < ROUNDS; i++) {
        atomic_fetch_add(&hits, 1);         // one indivisible "hits = hits + 1"
        spin_lock();
        protected_total += 2;               // critical section: one thread at a time
        spin_unlock();
    }
    return NULL;
}

int main(void) {
    printf("atomic_long is lock-free here: %s\n", atomic_is_lock_free(&hits) ? "yes" : "no");

    pthread_t t[THREADS];
    for (int i = 0; i < THREADS; i++) pthread_create(&t[i], NULL, worker, NULL);
    for (int i = 0; i < THREADS; i++) pthread_join(t[i], NULL);
    printf("hits = %ld (expected %d)\n", atomic_load(&hits), THREADS * ROUNDS);
    printf("protected_total = %ld (expected %d)\n", protected_total, 2 * THREADS * ROUNDS);

    // compare-and-swap: change the value only if it still holds what we expect
    atomic_int state = 0;
    int expected = 0;
    _Bool ok = atomic_compare_exchange_strong(&state, &expected, 1);
    printf("CAS 0 -> 1: %s, state = %d\n", ok ? "succeeded" : "failed", atomic_load(&state));
    expected = 0;
    ok = atomic_compare_exchange_strong(&state, &expected, 2);
    printf("CAS 0 -> 2: %s, state = %d, expected was updated to %d\n",
           ok ? "succeeded" : "failed", atomic_load(&state), expected);
    return 0;
}
` },
    internals: [
      '**Compile.** On x86-64 these atomics become instructions with a `lock` prefix: `lock add` or `lock xadd` for `atomic_fetch_add` (gcc 13 at -O2 uses `lock add` when the old value is not needed) and `lock cmpxchg` for CAS. ARM64 uses load-exclusive/store-exclusive pairs or, on newer cores, single atomic instructions (LSE).',
      '**Lock the cache line.** An instruction with the `lock` prefix gets its cache line in the **Modified/Exclusive** state of the cache-coherence protocol and keeps it until the instruction completes. Other cores that want the line must wait. This is also why heavily shared atomics are slow: the line ping-pongs between cores ("cache-line bouncing"), costing tens to hundreds of cycles per operation.',
      '**Order.** The C11 functions take an optional **memory order** (`memory_order_relaxed`, `acquire`, `release`, `seq_cst`). The default, `seq_cst`, is the strongest. A spinlock needs acquire on lock and release on unlock, so the data written inside the critical section is visible to the next holder. The program uses exactly those (the next lesson explains them).',
      '**Language rule.** In C11 a data race is **undefined behaviour**, not just "a wrong number". The compiler may assume no data races exist: it may keep values in registers, merge or reorder accesses. Atomics and locks are the only portable ways to share mutable data between threads. `volatile` is not one of them.',
      '**Better spinlocks.** A good spinlock spins on a plain load first and only tries the expensive atomic when the lock looks free ("test and test-and-set"). On x86 it puts a `pause` instruction in the loop to save power and help the other hyper-thread. glibc offers `pthread_spin_lock`. If the scheduler preempts the holder, every waiter spins for a whole time slice. That is why user space rarely uses pure spinlocks, and why the kernel disables preemption while holding one.',
      '**Limits.** Atomics cover single variables. To update two fields consistently (a balance and a transaction count, a pointer and a length) you need a lock, a CAS on a combined value, or a more elaborate lock-free design. Lock-free code is hard to get right: reach for a mutex first and measure.',
    ],
    experiments: [
      'Replace `atomic_fetch_add(&hits, 1)` with `hits = hits + 1` (still on the atomic variable). Is that one atomic step or two? Run it several times.',
      'Remove spin_lock/spin_unlock around protected_total += 2 and run it several times.',
      'Change ROUNDS to 200000 and compare the run time of the atomic loop with the spinlock loop.',
      'In the lab, find a schedule for the plain race that gives count = 2, and one that gives 1. Can any schedule give 0 or 3?',
    ],
    debug: {
      brief: 'This hand-made lock should protect total, but four threads × 20 000 increments end with fewer than 80 000. The exact number changes from run to run.',
      code: String.raw`#define _GNU_SOURCE
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>

#define THREADS 4
#define ROUNDS 20000

static atomic_int locked = 0;       // 0 = free, 1 = taken
static long total = 0;

static void bad_lock(void) {
    while (atomic_load(&locked) == 1)   // step 1: wait until it looks free
        ;
    atomic_store(&locked, 1);           // step 2: take it. BUG: two steps, not one
}

static void bad_unlock(void) {
    atomic_store(&locked, 0);
}

static void *worker(void *arg) {
    (void)arg;
    for (int i = 0; i < ROUNDS; i++) {
        bad_lock();
        total++;                        // meant to be protected by the lock
        bad_unlock();
    }
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    for (int i = 0; i < THREADS; i++) pthread_create(&t[i], NULL, worker, NULL);
    for (int i = 0; i < THREADS; i++) pthread_join(t[i], NULL);
    printf("total = %ld, expected %d; correct: %s\n", total, THREADS * ROUNDS,
           total == THREADS * ROUNDS ? "yes" : "no (updates were lost)");
    return 0;
}
`, realOnly: true,
      hint: 'Between "it looks free" and "I take it", can another thread do the same?',
      rootCause: 'bad_lock checks and sets in two separate atomic steps. Two threads can both see locked == 0, both store 1 and both enter the critical section, so increments of total are lost (and total++ races, which is undefined behaviour). Each step is atomic, but the combination is not.',
      fix: 'Take the lock with one atomic read-modify-write: `while (atomic_exchange(&locked, 1) == 1) ;` or use atomic_flag_test_and_set as in the lesson program, or simply a pthread mutex.',
    },
    quiz: [
      { q: 'Two threads each run `count++` once on a plain `int count = 0`, with no lock. Which final values can you observe on x86-64 in practice?', options: ['Only 2', '1 or 2', '0, 1 or 2', 'Any value'], answer: 1, explain: 'In practice the race loses at most one of the two increments here. Strictly, it is a data race and therefore undefined behaviour in C, so the language promises nothing.' },
      { q: 'atomic_compare_exchange_strong(&v, &exp, 5) is called with v = 3 and exp = 4. What happens?', options: ['v becomes 5', 'v stays 3, exp becomes 3, the call returns false', 'v becomes 4', 'The call blocks until v == 4'], answer: 1, explain: 'The comparison fails, so nothing is stored; the current value is written back into exp so the caller can retry.' },
      { q: 'When is a spinlock a reasonable choice over a mutex?', options: ['When the critical section is long', 'When the critical section is very short and the code must not sleep (e.g. kernel interrupt context)', 'Always: it is faster', 'When there is only one CPU'], answer: 1, explain: 'Spinning wastes CPU. It pays off only for tiny critical sections, or where sleeping is impossible. On a single CPU a spinning thread just burns its time slice while the holder cannot run.' },
    ],
    practical: { task: 'Which C11 function atomically adds a value to an atomic variable and returns the old value?', accept: ['atomic_fetch_add', 'atomic_fetch_add()', 'atomic_fetch_add_explicit'], hint: 'fetch first, then add.', explain: 'atomic_fetch_add(&v, n) returns the value before the addition. On x86-64 it is a lock xadd (or lock add if the result is unused).' },
  }),

  /* ------------------------------------------------------------------ 12 */
  L({
    id: 'm9-races', title: 'Race conditions and deadlocks',
    summary: 'Timing-dependent bugs, why they are hard to reproduce, and the four conditions behind every deadlock. Lock ordering is the cure.',
    prerequisites: ['m9-sync', 'm9-atomics'],
    intro: [
      'A **race condition** is a bug whose result depends on timing: who runs first, or how the steps of threads interleave. The textbook case is the **lost update** of `count++`. Another is **check-then-act**: test that a file does not exist, then create it, while another process creates it in between. Races are nasty because the program usually works. The bad interleaving may happen once in a million runs, on another machine, or only under load.',
      'A **deadlock** is the opposite failure: threads wait for each other forever. The classic case uses two locks. Thread 1 holds A and waits for B; thread 2 holds B and waits for A. Neither can continue. The program does not crash. It just stops, using no CPU, so a deadlock looks like a hang.',
      'A deadlock needs all four **Coffman conditions** (1971) at once: **mutual exclusion** (a lock has one owner), **hold and wait** (a thread holds one lock while waiting for another), **no preemption** (nobody can take a lock away) and **circular wait** (a cycle of threads, each waiting for the next). Break any one and deadlock is impossible. **Lock ordering** breaks circular wait: **always take locks in one global order**, for example by address or by a documented rank.',
      'A thread can also back off. `pthread_mutex_trylock` gives up at once and `pthread_mutex_timedlock` gives up after a timeout (**trylock / timedlock**). The program uses a timeout to detect the deadlock instead of hanging. **ThreadSanitizer (TSan)** (`-fsanitize=thread`) finds data races at run time, and Helgrind (Valgrind) also checks lock order. A **livelock** is the cousin of deadlock: threads keep reacting to each other (both back off, both retry, forever) without progress.',
    ],
    terms: [
      { term: 'Race condition', meaning: 'A bug whose outcome depends on the relative timing of concurrent threads or processes.' },
      { term: 'Lost update', meaning: 'Two read-modify-writes overlap and one result overwrites the other.' },
      { term: 'Check-then-act', meaning: 'Testing a condition and acting on it in two steps, while someone else can change it in between.' },
      { term: 'Deadlock', meaning: 'Threads that each wait for a resource held by another in the set. None can proceed.' },
      { term: 'Coffman conditions', meaning: 'Mutual exclusion, hold and wait, no preemption, circular wait. Deadlock needs all four.' },
      { term: 'Lock ordering', meaning: 'All code takes locks in the same global order, so circular wait is impossible.' },
      { term: 'trylock / timedlock', meaning: 'Lock attempts that fail (EBUSY) or time out (ETIMEDOUT) instead of waiting forever.' },
      { term: 'ThreadSanitizer (TSan)', meaning: 'Compiler instrumentation (-fsanitize=thread) that reports data races as they happen at run time.' },
    ],
    lab: { id: 'm9-threads', props: { scenario: 'deadlock', only: ['race', 'deadlock', 'order'] }, caption: 'With schedule "1 2 1 2" each thread gets its first lock and then waits for the other: the lab reports the deadlock. Try the "other order" (one thread first) — it works, which is why deadlocks hide in testing. Then switch to "same lock order": find a schedule that deadlocks. You cannot.' },
    program: { realOnly: true, note: 'A barrier forces the worst timing so the deadlock happens on every run; pthread_mutex_timedlock turns the hang into a visible ETIMEDOUT after 200 ms. The second run takes the locks in the same order and always succeeds.', code: String.raw`#define _GNU_SOURCE
#include <errno.h>
#include <pthread.h>
#include <stdio.h>
#include <time.h>

// Two accounts, each with its own lock. A transfer needs both locks.
static pthread_mutex_t lock_a = PTHREAD_MUTEX_INITIALIZER;
static pthread_mutex_t lock_b = PTHREAD_MUTEX_INITIALIZER;
static pthread_barrier_t both_hold_one;
static int result[2];               // 0 = got both locks, ETIMEDOUT = gave up

// Lock m, but give up after 200 ms instead of waiting forever.
static int lock_with_timeout(pthread_mutex_t *m) {
    struct timespec ts;
    clock_gettime(CLOCK_REALTIME, &ts);
    ts.tv_nsec += 200 * 1000000L;
    if (ts.tv_nsec >= 1000000000L) { ts.tv_sec++; ts.tv_nsec -= 1000000000L; }
    return pthread_mutex_timedlock(m, &ts);
}

struct order { int id; pthread_mutex_t *first, *second; int use_barrier; };

static void *transfer(void *arg) {
    struct order *o = arg;
    pthread_mutex_lock(o->first);
    if (o->use_barrier)
        pthread_barrier_wait(&both_hold_one);  // force the bad timing: both now hold one lock
    result[o->id] = lock_with_timeout(o->second);
    if (o->use_barrier)
        pthread_barrier_wait(&both_hold_one);  // nobody lets go until both attempts are over
    if (result[o->id] == 0) pthread_mutex_unlock(o->second);
    pthread_mutex_unlock(o->first);
    return NULL;
}

static void run(const char *title, struct order *o1, struct order *o2) {
    pthread_t t1, t2;
    pthread_create(&t1, NULL, transfer, o1);
    pthread_create(&t2, NULL, transfer, o2);
    pthread_join(t1, NULL);
    pthread_join(t2, NULL);
    printf("%s\n", title);
    for (int i = 0; i < 2; i++)
        printf("  thread %d: %s\n", i + 1, result[i] == 0 ? "got both locks"
               : result[i] == ETIMEDOUT ? "waited 200 ms for its second lock: deadlock" : "error");
}

int main(void) {
    pthread_barrier_init(&both_hold_one, NULL, 2);

    // Opposite order: thread 1 takes A then B, thread 2 takes B then A.
    struct order t1 = {0, &lock_a, &lock_b, 1}, t2 = {1, &lock_b, &lock_a, 1};
    run("opposite lock order (A,B) and (B,A):", &t1, &t2);

    // The fix: every thread takes the locks in the same global order, A before B.
    // No barrier here: a thread holding A while waiting at a barrier would block the other.
    struct order f1 = {0, &lock_a, &lock_b, 0}, f2 = {1, &lock_a, &lock_b, 0};
    run("same lock order (A,B) and (A,B):", &f1, &f2);

    pthread_barrier_destroy(&both_hold_one);
    return 0;
}
` },
    internals: [
      '**The window.** A time slice is milliseconds; the window between a load and a store is a few nanoseconds. On one core the bad interleaving needs a preemption exactly inside that window. On several cores both threads really run at once, so the window is hit far more often: the debug program loses tens of thousands of increments. Adding a printf to debug a race often shifts the timing enough to hide it (a "Heisenbug").',
      '**Language rule.** In C a data race on a non-atomic object is undefined behaviour. So even "harmless" races, such as one thread reading a flag another writes, are bugs: the compiler may keep the value in a register and never see the update (the memory ordering lesson shows this at -O2). Higher-level races, such as check-then-act on files, are not UB but are logic errors. The fix there is an atomic operation the kernel provides, like `open(path, O_CREAT | O_EXCL)`.',
      '**Prevention.** In big code bases: document a lock hierarchy. To lock two objects of the same kind, order them by address (`if (a < b) lock(a), lock(b); else lock(b), lock(a);`). Never call unknown code (callbacks) while holding a lock. Keep critical sections small. The Linux kernel\'s **lockdep** checks every lock acquisition at run time against the order seen so far and warns about possible cycles before they deadlock.',
      '**Other deadlocks.** No two mutexes are needed: locking a non-recursive mutex twice in the same thread (previous lesson); a thread joining itself; two processes each waiting to write to a full pipe the other should read; a signal handler that takes a lock the interrupted code already holds.',
      '**Diagnosis.** For a hang, attach gdb (`gdb -p PID`, then `thread apply all bt`) and see what each thread waits for. A cycle of threads in `__lll_lock_wait` / `pthread_mutex_lock` is a deadlock. `cat /proc/PID/task/*/stack` (as root) shows the kernel side.',
    ],
    experiments: [
      'Remove the two barrier waits in transfer. Run it several times: the opposite-order version now usually succeeds. Has the bug gone?',
      'Change the timeout to 2 seconds. The run time grows, but the result is the same. Why?',
      'Compile the debug program with `-fsanitize=thread` on your own machine: TSan reports the data race with both stack traces.',
      'In the lab, edit the deadlock scenario\'s schedule to find all the schedules of length 4 that deadlock.',
    ],
    debug: {
      brief: 'Two threads each add 1 to count 100 000 times. The result is usually far below 200 000 and different on every run. (The sandbox has limited CPU, so occasionally a run can even come out exact — which is exactly what makes races dangerous.)',
      code: String.raw`#define _GNU_SOURCE
#include <pthread.h>
#include <stdio.h>

static long count = 0;              // shared, and NOT protected

static void *add(void *arg) {
    (void)arg;
    for (int i = 0; i < 100000; i++)
        count++;                    // load, add 1, store: three steps another thread can split
    return NULL;
}

int main(void) {
    pthread_t a, b;
    pthread_create(&a, NULL, add, NULL);
    pthread_create(&b, NULL, add, NULL);
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    printf("count = %ld (expected 200000)\n", count);
    printf("final count is <= 200000: %s\n", count <= 200000 ? "yes" : "no");
    return 0;
}
`, realOnly: true,
      hint: 'count++ is three steps. What happens if both threads load the same value?',
      rootCause: 'count++ compiles to load, add, store. When both threads load the same old value, both store old + 1, and one increment is lost. Formally the unsynchronized access is a data race, which is undefined behaviour in C11; in practice on x86-64 the visible effect is lost updates, so the final count is at most 200 000.',
      fix: 'Protect the increment with a mutex, or make count an `atomic_long` and use `atomic_fetch_add(&count, 1)`. Better still for performance: let each thread count in a local variable and add it to the shared total once at the end.',
    },
    quiz: [
      { q: 'Thread 1 locks A then B. Thread 2 locks B then A. Which change makes deadlock impossible?', options: ['Make thread 2 also lock A before B', 'Add a sleep before the second lock', 'Use recursive mutexes', 'Run the threads on different cores'], answer: 0, explain: 'With one global order (A before B) there can be no cycle. A sleep only changes the probability; recursive mutexes do not help with two different locks.' },
      { q: 'Which Coffman condition does lock ordering break?', options: ['Mutual exclusion', 'Hold and wait', 'No preemption', 'Circular wait'], answer: 3, explain: 'If every thread takes locks in the same order, no thread can hold a later lock while waiting for an earlier one, so no cycle can form.' },
      { q: 'A race in a test fails once in 10 000 runs. A developer adds printf statements and it never fails again. What is the most likely explanation?', options: ['printf fixed the bug', 'printf changed the timing (and takes a lock inside stdio), hiding the race', 'The compiler optimized the race away', 'The test is wrong'], answer: 1, explain: 'A Heisenbug: observing changes the timing. The race is still there. Use a tool like ThreadSanitizer instead.' },
    ],
    practical: { task: 'Which pthread function tries to lock a mutex but returns an error immediately (instead of waiting) if it is already locked?', accept: ['pthread_mutex_trylock', 'pthread_mutex_trylock()'], hint: 'try...', explain: 'pthread_mutex_trylock returns 0 if it got the lock and EBUSY if not, so the caller can back off, release what it holds and retry.' },
  }),

  /* ------------------------------------------------------------------ 13 */
  L({
    id: 'm9-ordering', title: 'Memory ordering and barriers', level: 'advanced',
    summary: 'Compilers and CPUs reorder memory accesses. Acquire/release and fences say which orders other threads may see.',
    prerequisites: ['m9-atomics'],
    intro: [
      'You write `data = 42; ready = 1;` and expect a thread that sees `ready == 1` to also see `data == 42`. Without the right instructions, **neither the compiler nor the CPU promises that**. **Memory ordering** is the set of rules for when one thread\'s writes become visible to others. The compiler may reorder independent stores or keep values in registers. The CPU may let a later load overtake an earlier store. Inside one thread no **reordering** is visible, because each one preserves single-threaded behaviour. Another thread can see it.',
      'C11 lets you state the order you need through the **memory order** argument of atomic operations. A **release** store (`atomic_store_explicit(&ready, 1, memory_order_release)`) makes every earlier write visible no later than the store itself. An **acquire** load that reads that value sees all those writes. Together, **acquire / release** implement message passing: **write the data, release-store the flag; acquire-load the flag, then read the data.** The program\'s first part does exactly that. **memory_order_relaxed** keeps the operation atomic but promises no order. **seq_cst**, the default, is the strongest.',
      'x86-64 is fairly strong. Its model is called **TSO** (total store order): loads are not reordered with loads, stores not with stores. Its one reordering is **store → load**. Each core puts its stores into a private **store buffer**, and later loads may read memory before the buffer drains. The "store buffering" test shows it: both threads store 1, then load the other\'s variable, and both can read 0. ARM64 and POWER are weaker and reorder other combinations too.',
      'A **fence / barrier** forbids reordering across it. `atomic_thread_fence(memory_order_seq_cst)` is a full fence. On x86-64 it is `mfence` or a locked instruction (gcc 13 emits `lock or QWORD PTR [rsp],0x0`), which waits for the store buffer to empty before later loads run. Most code never needs explicit fences: mutexes, condition variables and default (`seq_cst`) atomics already include the ordering. Explicit memory orders matter in lock-free code, and in the kernel and drivers, where `smp_mb()`, `smp_wmb()` and DMA barriers play the same role.',
    ],
    terms: [
      { term: 'Memory ordering', meaning: 'The rules for the order in which one thread\'s memory accesses become visible to other threads.' },
      { term: 'Reordering', meaning: 'Executing or making visible memory accesses in a different order than the program text. Done by compilers and CPUs.' },
      { term: 'Store buffer', meaning: 'A per-core queue of stores waiting to reach the cache. Later loads of the same core may run before it drains.' },
      { term: 'Acquire / release', meaning: 'A release store publishes all earlier writes; an acquire load that reads it sees them. The pair synchronizes two threads.' },
      { term: 'memory_order_relaxed', meaning: 'Atomic, but no ordering guarantee relative to other memory accesses.' },
      { term: 'seq_cst', meaning: 'Sequentially consistent: all such operations appear in one total order every thread agrees on. The C11 default.' },
      { term: 'Fence / barrier', meaning: 'An instruction (or C11 atomic_thread_fence) that prevents certain reorderings across it.' },
      { term: 'TSO', meaning: 'Total store order, the x86 memory model: only store→load reordering is visible.' },
    ],
    lab: { id: 'm9-threads', props: { scenario: 'sb', only: ['sb', 'fence'] }, caption: 'Each CPU has a store buffer. With the example schedule both stores wait in the buffers while both loads read memory: r1 = r2 = 0, a result no one-at-a-time ordering of the four statements can produce. Add drains (d1, d2) at different points, then switch to the fence version.' },
    program: { realOnly: true, note: 'The relaxed count varies widely between runs (on the course machine from about 1 000 to over 19 000 of 20 000 rounds) and can be 0 on a busy single CPU. The fenced count is 0 on every run: that is guaranteed.', code: String.raw`#define _GNU_SOURCE
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>

/* Part 1: message passing. The writer fills in data, then raises a flag with a
   RELEASE store. The reader waits for the flag with an ACQUIRE load. Acquire/release
   guarantees: if the reader sees ready == 1, it also sees everything written before it. */
static int data = 0;                       // plain variable, published through the flag
static atomic_int ready = 0;

static void *writer(void *arg) {
    (void)arg;
    data = 42;                                              // 1. write the payload
    atomic_store_explicit(&ready, 1, memory_order_release); // 2. publish it
    return NULL;
}

static void *reader(void *arg) {
    int *seen = arg;
    while (atomic_load_explicit(&ready, memory_order_acquire) == 0)
        ;                                                   // wait for the flag
    *seen = data;                                           // guaranteed to read 42
    return NULL;
}

/* Part 2: the "store buffering" test. Each thread stores 1 to its own variable, then
   loads the other one. Can BOTH loads return 0? With relaxed atomics: yes, it is allowed,
   and x86-64 CPUs really do it (each store waits in a store buffer while the load runs).
   A seq_cst fence between the store and the load forbids that outcome. */
#define ROUNDS 20000
static atomic_int x, y, go, done_count;
static int r1, r2;
static int use_fence;

static void *t1(void *arg) {
    (void)arg;
    for (int round = 1; round <= ROUNDS; round++) {
        while (atomic_load(&go) != round) ;                 // wait for the round to start
        atomic_store_explicit(&x, 1, memory_order_relaxed);
        if (use_fence) atomic_thread_fence(memory_order_seq_cst);
        r1 = atomic_load_explicit(&y, memory_order_relaxed);
        atomic_fetch_add(&done_count, 1);
    }
    return NULL;
}

static void *t2(void *arg) {
    (void)arg;
    for (int round = 1; round <= ROUNDS; round++) {
        while (atomic_load(&go) != round) ;
        atomic_store_explicit(&y, 1, memory_order_relaxed);
        if (use_fence) atomic_thread_fence(memory_order_seq_cst);
        r2 = atomic_load_explicit(&x, memory_order_relaxed);
        atomic_fetch_add(&done_count, 1);
    }
    return NULL;
}

// The referee runs the rounds in its own thread (so main stays short to step through).
static void *referee(void *arg) {
    int *both_zero = arg;
    pthread_t a, b;
    atomic_store(&go, 0);
    pthread_create(&a, NULL, t1, NULL);
    pthread_create(&b, NULL, t2, NULL);
    for (int round = 1; round <= ROUNDS; round++) {
        atomic_store(&x, 0);
        atomic_store(&y, 0);
        atomic_store(&done_count, 0);
        atomic_store(&go, round);                          // start the round
        while (atomic_load(&done_count) != 2) ;             // wait until both finished it
        if (r1 == 0 && r2 == 0) (*both_zero)++;
    }
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    return NULL;
}

static int store_buffering(int fence) {
    int both_zero = 0;
    use_fence = fence;
    pthread_t ref;
    pthread_create(&ref, NULL, referee, &both_zero);
    pthread_join(ref, NULL);
    return both_zero;
}

int main(void) {
    pthread_t w, r;
    int seen = -1;
    pthread_create(&r, NULL, reader, &seen);
    pthread_create(&w, NULL, writer, NULL);
    pthread_join(w, NULL);
    pthread_join(r, NULL);
    printf("message passing: reader saw data = %d\n", seen);

    int relaxed = store_buffering(0);
    int fenced = store_buffering(1);
    printf("store buffering, relaxed: both loads read 0 in %d of %d rounds\n", relaxed, ROUNDS);
    printf("store buffering, with seq_cst fences: %d of %d rounds (must be 0)\n", fenced, ROUNDS);
    return 0;
}
` },
    internals: [
      '**Two layers.** The **compiler** reorders and caches according to the C abstract machine, which promises only single-thread behaviour unless you use atomics or locks. The **CPU** executes out of order and buffers stores. A C11 memory order constrains both: gcc emits the needed instructions and does not move accesses across them.',
      '**Emit.** What gcc 13 emits on x86-64 (checked with objdump at -O2): `atomic_store_explicit(..., release)` and `atomic_load_explicit(..., acquire)` are plain `mov` instructions. TSO already gives that ordering, so release/acquire only restrict the compiler. A `seq_cst` store becomes `xchg` (an implicitly locked instruction), and a `seq_cst` fence becomes `lock or QWORD PTR [rsp],0x0`. On ARM64 the same C code gives `stlr` (store-release), `ldar` (load-acquire) and `dmb` barriers.',
      '**Pairwise, not global.** Acquire/release orders accesses only between the thread that released and the thread that acquired **that value**. It creates no global order. The store-buffering test needs a global order (each thread must see the other\'s store or be seen), which only seq_cst operations or fences provide.',
      '**Not volatile.** `volatile` is not a synchronization tool in C. It forces the compiler to perform each access, which can make a busy-wait loop "work" at -O2. It gives no atomicity and no ordering with other variables or other cores. Linux kernel code uses `READ_ONCE`/`WRITE_ONCE` plus explicit barriers (`smp_load_acquire`, `smp_store_release`, `smp_mb`) instead.',
      '**Devices.** Drivers face the same problem with hardware. A driver writes a DMA descriptor in memory, then writes a "doorbell" register to tell the network card. The card must see the descriptor before the doorbell, so drivers put a write barrier (`wmb()`, or `dma_wmb()`) between the two. Same idea; the observer is a device instead of a thread.',
    ],
    experiments: [
      'Change the writer\'s store to memory_order_relaxed and the reader\'s load to relaxed. On x86-64 the result is still 42 on every run. Is the program now correct? (No: it is allowed to fail, and it can on ARM64.)',
      'Increase ROUNDS to 100000 and run the program several times. Note how the relaxed count varies.',
      'Replace the fences with seq_cst stores and loads (the default atomic_store/atomic_load) and check that the both-zero count stays 0.',
      'In the lab, find every schedule of the store-buffer scenario that gives r1 = r2 = 0. What do they have in common?',
    ],
    debug: {
      brief: 'Compiled at -O0 (as in the sandbox) this program prints "data = 42". Compiled at -O2 it never finishes: the main thread spins forever even though the writer set ready = 1.',
      code: String.raw`#define _GNU_SOURCE
#include <pthread.h>
#include <stdio.h>
#include <unistd.h>

static int data = 0;
static int ready = 0;                  // BUG: a plain int used as a flag between threads

static void *writer(void *arg) {
    (void)arg;
    usleep(10 * 1000);
    data = 42;
    ready = 1;
    return NULL;
}

int main(void) {
    pthread_t w;
    pthread_create(&w, NULL, writer, NULL);
    while (ready == 0)                 // spin until the writer raises the flag
        ;
    printf("data = %d\n", data);
    pthread_join(w, NULL);
    return 0;
}
`, realOnly: true,
      hint: 'At -O2, how often does the loop actually read ready from memory?',
      rootCause: 'ready is a plain int accessed by two threads without synchronization: a data race, which is undefined behaviour. At -O2 gcc assumes no other thread changes it, reads it once, and turns the loop into an infinite jump. objdump of gcc 13.3 -O2 output (AT&T syntax) shows the loop:\n```\n110b:  mov    0x2f03(%rip),%eax   # load ready once\n1111:  test   %eax,%eax\n1113:  jne    1120 <main+0x40>\n1115:  jmp    1115 <main+0x35>    # jumps to itself forever\n```\nAt -O0 every iteration reloads ready, so it happens to work.',
      fix: 'Declare `static atomic_int ready;`, write it with `atomic_store_explicit(&ready, 1, memory_order_release)` and spin on `atomic_load_explicit(&ready, memory_order_acquire)`. That fixes both the compiler issue and the ordering of data. Better still, wait on a condition variable instead of spinning.',
    },
    quiz: [
      { q: 'On x86-64, which reordering of a single thread\'s accesses can other cores observe?', options: ['Load followed by load', 'Store followed by store', 'Store followed by a load of a different address', 'None at all'], answer: 2, explain: 'TSO allows only store→load reordering, because of the store buffer. That is exactly what the store-buffering test exposes.' },
      { q: 'Writer: data = 42; then release-store ready = 1. Reader: acquire-load ready and sees 1, then reads data. What can it read?', options: ['0 or 42', 'Only 42', 'Any value', 'It cannot read data'], answer: 1, explain: 'The acquire load that reads the value written by the release store synchronizes with it, so all writes before the release are visible: data is 42.' },
      { q: 'What does gcc emit on x86-64 for atomic_load_explicit(&f, memory_order_acquire)?', options: ['mfence; mov', 'A plain mov', 'lock xadd', 'xchg'], answer: 1, explain: 'x86 loads already have acquire semantics, so a plain mov suffices; the memory order only stops the compiler from moving later accesses before it.' },
    ],
    practical: { task: 'Name the C11 memory order you use for the store that publishes data to another thread (the partner of acquire).', accept: ['memory_order_release', 'release'], hint: 'acquire on the loading side, ... on the storing side.', explain: 'A release store pairs with an acquire load that reads its value: everything written before the release is visible after the acquire.' },
  }),

  /* ------------------------------------------------------------------ 14 */
  L({
    id: 'm9-nonblock', title: 'Blocking and non-blocking I/O',
    summary: 'By default read and write sleep until they can make progress. O_NONBLOCK makes them return EAGAIN instead: the basis of event-driven programs.',
    prerequisites: ['m9-pipes', 'm9-ioctl-fcntl'],
    intro: [
      'Most fds start in **blocking** mode. A **blocking call** sleeps until it can make progress: `read` on an empty pipe or socket waits for data, `write` to a full pipe waits for room, `accept` waits for a client. For a program that does one thing at a time this is simple and efficient: the sleeping thread uses no CPU.',
      'The trouble starts when one thread must serve several fds. Blocked in `read` on client A, it cannot notice that client B sent a request or that the user pressed a key. One fix is a thread per connection: simple, but costly with thousands of clients. The other is **non-blocking I/O** plus a readiness API (select/poll/epoll, next lesson). **Readiness** means an fd can be read or written right now without blocking.',
      'Set **O_NONBLOCK** with `fcntl(fd, F_SETFL, flags | O_NONBLOCK)`, or pass it to `open`, `pipe2` or `socket` (`SOCK_NONBLOCK`). Then a call that would wait **fails at once with EAGAIN**. **EAGAIN / EWOULDBLOCK** are the same value on Linux. It is not an error: it means "nothing to do now, try later". A non-blocking write may also be a **partial write**: it returns how many bytes it accepted, and the caller keeps the rest. Calling a non-blocking operation over and over is **busy-waiting (polling in a loop)**, which wastes CPU.',
      'The program shows both modes on a pipe. A blocking read waits for a child that writes 300 ms later. A non-blocking read returns EAGAIN at once. A non-blocking writer fills the pipe until EAGAIN, revealing its real capacity on Linux: 65536 bytes.',
    ],
    terms: [
      { term: 'Blocking call', meaning: 'A call that sleeps until it can make progress (data available, space available, connection arrived).' },
      { term: 'O_NONBLOCK', meaning: 'Status flag: calls that would sleep fail with EAGAIN instead.' },
      { term: 'EAGAIN / EWOULDBLOCK', meaning: '"Resource temporarily unavailable": the operation would block. The same value on Linux.' },
      { term: 'Partial write', meaning: 'A non-blocking write that accepted only part of the data. The return value says how much.' },
      { term: 'Busy-waiting (polling in a loop)', meaning: 'Calling a non-blocking operation over and over. Wastes CPU; use a readiness API instead.' },
      { term: 'Readiness', meaning: 'Whether an fd can be read or written right now without blocking.' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'nonblock' }, caption: 'The "Pipe full, non-blocking" example: the model pipe holds 16 bytes. Watch a full write, a partial write, EAGAIN on a full pipe, EAGAIN on an empty pipe, and finally EPIPE + SIGPIPE when the reader is gone. Compare with "Pipe: forgotten write end", where a blocking read sleeps.' },
    program: { realOnly: true, note: 'In the System calls tab: the read that waits (strace shows it start and finish with "<unfinished ...>" / "<... read resumed>" when other processes interleave), then read(3, ...) = -1 EAGAIN, 16 writes of 4096 bytes and a 17th returning -1 EAGAIN.', code: String.raw`#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

static long ms_since(const struct timespec *t0) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (t.tv_sec - t0->tv_sec) * 1000 + (t.tv_nsec - t0->tv_nsec) / 1000000;
}

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);
    int p[2];
    pipe(p);

    // 1. Blocking read: the process sleeps until a child writes 300 ms later.
    if (fork() == 0) {
        usleep(300 * 1000);
        write(p[1], "late", 4);
        _exit(0);
    }
    struct timespec t0;
    clock_gettime(CLOCK_MONOTONIC, &t0);
    char buf[16];
    ssize_t n = read(p[0], buf, sizeof buf);          // blocks here
    long waited = ms_since(&t0);
    printf("blocking read returned %zd bytes after at least 250 ms: %s\n", n, waited >= 250 ? "yes" : "no");
    wait(NULL);

    // 2. Non-blocking read: returns immediately with EAGAIN when there is nothing to read.
    fcntl(p[0], F_SETFL, fcntl(p[0], F_GETFL) | O_NONBLOCK);
    clock_gettime(CLOCK_MONOTONIC, &t0);
    n = read(p[0], buf, sizeof buf);
    printf("non-blocking read returned %zd, errno %s, within 50 ms: %s\n",
           n, strerrorname_np(errno), ms_since(&t0) < 50 ? "yes" : "no");

    // 3. Non-blocking write: fill the pipe until the kernel says EAGAIN.
    fcntl(p[1], F_SETFL, fcntl(p[1], F_GETFL) | O_NONBLOCK);
    char block[4096];
    memset(block, 'x', sizeof block);
    long total = 0;
    for (;;) {
        n = write(p[1], block, sizeof block);
        if (n < 0) {
            if (errno == EAGAIN) break;               // full: a blocking write would sleep here
            perror("write");
            return 1;
        }
        total += n;
    }
    printf("the pipe accepted %ld bytes, then write failed with EAGAIN\n", total);

    // 4. Read some of it: space frees up, and writing works again.
    n = read(p[0], block, sizeof block);
    printf("after reading %zd bytes, write returns %zd\n", n, write(p[1], "y", 1));
    close(p[0]);
    close(p[1]);
    return 0;
}
` },
    internals: [
      '**Sleep.** A blocking read on an empty pipe adds the task to the pipe\'s **wait queue** and calls the scheduler. The task is not runnable and uses no CPU. When a writer adds data, it wakes the tasks on the wait queue.',
      '**Return early.** With O_NONBLOCK the kernel skips the sleep and returns -EAGAIN. glibc turns that into -1 with errno = EAGAIN.',
      '**Shared flag.** O_NONBLOCK lives in the open file description, so every dup\'d or inherited copy of the fd shares it. Making stdin non-blocking in your program also makes it non-blocking for the shell that shares that terminal file description, which can confuse the shell after your program exits. Some programs therefore restore the flags on exit.',
      '**Regular files.** For regular files on disk O_NONBLOCK has no effect. A file read always counts as "ready", even if the data must come from a slow disk. Asynchronous file I/O on Linux uses io_uring or thread pools instead.',
      '**Robust pattern.** Blocking calls can also be interrupted by signals (EINTR) and limited with timeouts: `SO_RCVTIMEO` on sockets, or a poll with a timeout before the read. The robust non-blocking pattern: wait for readiness, read in a loop until EAGAIN, and keep any partial data in a per-connection buffer.',
    ],
    experiments: [
      'Remove the fcntl that sets O_NONBLOCK on p[1]. Where does the program now get stuck (the sandbox stops it after 5 s)?',
      'Use fcntl(p[1], F_SETPIPE_SZ, 4096) before filling the pipe. How many bytes does it accept now?',
      'Write 3000-byte blocks instead of 4096. Does the total stay 65536? Look at how many writes succeed.',
      'In the lab, add `nonblock 3` to the "Pipe: forgotten write end" script before the last read. What is returned instead of BLOCKS?',
    ],
    debug: {
      brief: 'The program made its pipe non-blocking "so the UI never freezes". Now it fails immediately with "read failed: Resource temporarily unavailable" and exit status 1, although the data arrives 100 ms later.',
      code: String.raw`#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);
    int p[2];
    pipe(p);
    if (fork() == 0) {                         // the "network": data arrives after 100 ms
        usleep(100 * 1000);
        write(p[1], "reply", 5);
        _exit(0);
    }
    close(p[1]);
    fcntl(p[0], F_SETFL, fcntl(p[0], F_GETFL) | O_NONBLOCK);  // so the UI never freezes

    char buf[16];
    ssize_t n = read(p[0], buf, sizeof buf);
    if (n < 0) {                               // BUG: every error is treated as fatal
        printf("read failed: %s\n", strerror(errno));
        return 1;
    }
    printf("got %zd bytes\n", n);
    wait(NULL);
    return 0;
}
`, realOnly: true,
      hint: 'Which errno values mean "error" and which mean "not yet"?',
      rootCause: 'With O_NONBLOCK, a read of an empty pipe returns -1 with errno EAGAIN. That is the normal "no data yet" answer, but the code treats every negative return as fatal and exits.',
      fix: 'Handle EAGAIN (and EINTR) separately: wait for readiness with poll/epoll (or, in a simple tool, just leave the fd blocking) and read again. Only other errno values are real errors.',
    },
    quiz: [
      { q: 'A non-blocking socket has no data. What does read return?', options: ['0', '-1 with errno EAGAIN', 'It blocks anyway', '-1 with errno EPIPE'], answer: 1, explain: 'EAGAIN means "would block". 0 would mean end of file (the peer closed the connection), which is different.' },
      { q: 'A non-blocking write of 10 000 bytes to a pipe with 4 000 bytes free returns what?', options: ['10000', '4000 (a partial write)', '-1 with EAGAIN', '0'], answer: 1, explain: 'A non-blocking write transfers what fits and returns the count. (Writes of at most PIPE_BUF bytes are all-or-nothing instead.) The caller must keep the remaining 6 000 bytes.' },
      { q: 'What is the default capacity of a pipe on Linux?', options: ['4 KiB', '16 KiB', '64 KiB', '1 MiB'], answer: 2, explain: '16 pages of 4 KiB = 65 536 bytes, as the program measures. F_SETPIPE_SZ can change it up to /proc/sys/fs/pipe-max-size (1 MiB by default).' },
    ],
    practical: { task: 'Which errno value does a non-blocking read return when there is no data yet? (Either name is fine.)', accept: ['eagain', 'ewouldblock'], hint: 'Try ... again.', explain: 'EAGAIN (= EWOULDBLOCK on Linux): the operation would block. Wait for readiness and retry.' },
  }),

  /* ------------------------------------------------------------------ 15 */
  L({
    id: 'm9-epoll', title: 'select, poll and epoll', level: 'advanced',
    summary: 'Wait for many file descriptors at once. select and poll scan the whole list on every call; epoll keeps an interest list in the kernel and returns only the ready fds.',
    prerequisites: ['m9-nonblock'],
    intro: [
      'An event-driven program asks the kernel one question: "which of these fds can I read or write without blocking? Sleep until at least one can." That is **I/O multiplexing**: one thread waits on many fds and handles whichever becomes ready. Linux offers three generations of the call. **select** takes bit sets of fds (an **fd_set**) for reading, writing and exceptions, and overwrites them with the ready ones. It only handles fd numbers below **FD_SETSIZE** (1024 in glibc), and you must rebuild the sets before every call.',
      '**poll** takes an array of **struct pollfd** `{ int fd; short events; short revents; }`. You set `events` (POLLIN, POLLOUT) and the kernel fills in `revents`. There is no fd-number limit. But like select, each call passes the whole list into the kernel, which checks every fd. The cost grows with the number of watched fds, even if only one is ready.',
      '**epoll** (Linux) splits the job in two. `epoll_create1(0)` creates an **epoll instance**. `epoll_ctl(ep, EPOLL_CTL_ADD, fd, &ev)` registers an fd **once** in its **interest list**. From then on the fd itself notifies the instance when it becomes ready, and the kernel keeps a **ready list**. `epoll_wait(ep, events, max, timeout)` just hands out the ready entries. **epoll\'s cost depends on the number of ready fds, not the number watched.** With 10 000 mostly idle connections, that difference is everything.',
      'epoll has two modes. **Level-triggered (LT)**, the default, works like poll: an fd is reported as long as it is readable. **Edge-triggered (ET, EPOLLET)** reports an fd only when its state changes, for example when new data arrives. ET wakes the program less often, but **after every ET event you must read until EAGAIN**, or the remaining data waits unnoticed (the debug program shows this). Hang-ups arrive as **EPOLLHUP / EPOLLRDHUP**. nginx, Redis, Node.js (libuv) and many SONiC daemons are built on epoll loops.',
    ],
    terms: [
      { term: 'I/O multiplexing', meaning: 'One thread waiting on many fds at once and handling whichever becomes ready.' },
      { term: 'select / fd_set / FD_SETSIZE', meaning: 'The oldest API: bit sets of fd numbers, limited to fds below FD_SETSIZE (1024).' },
      { term: 'poll / struct pollfd', meaning: 'An array of {fd, events, revents}. No fd-number limit, but the whole array is checked on every call.' },
      { term: 'epoll instance', meaning: 'A kernel object (itself an fd) holding an interest list and a ready list.' },
      { term: 'Interest list', meaning: 'The fds registered with epoll_ctl, with the events wanted for each.' },
      { term: 'Ready list', meaning: 'The registered fds that are ready right now. epoll_wait returns them.' },
      { term: 'Level-triggered (LT)', meaning: 'Reports the fd as long as the condition holds (data waiting).' },
      { term: 'Edge-triggered (ET, EPOLLET)', meaning: 'Reports the fd only when its state changes. You must drain it until EAGAIN.' },
      { term: 'EPOLLHUP / EPOLLRDHUP', meaning: 'Hang-up events: the other side has closed (all writers of a pipe, or the peer of a socket).' },
    ],
    lab: { id: 'm9-epoll', props: { preset: 'level' }, caption: 'Register fds, let connections and data arrive, and call wait. The panels show the interest list, the kernel\'s ready list and what epoll_wait returned, plus how many fds poll() would have to check (raise "extra idle connections"). Try the "Edge-triggered trap" and "Forgot to close on EOF" examples.' },
    program: { realOnly: true, note: 'In the System calls tab: select appears as pselect6(8, [3 5 7], ...) = 2 (in [3 7]), then one poll call with three entries, epoll_create1, three epoll_ctl(EPOLL_CTL_ADD) calls, and each epoll_wait returning only the ready entries.', code: String.raw`#define _GNU_SOURCE
#include <poll.h>
#include <stdio.h>
#include <sys/epoll.h>
#include <sys/select.h>
#include <unistd.h>

#define NPIPES 3

int main(void) {
    int p[NPIPES][2];
    for (int i = 0; i < NPIPES; i++) pipe(p[i]);
    write(p[0][1], "a", 1);                 // data waiting in pipe 0 and pipe 2 only
    write(p[2][1], "cc", 2);

    // 1. select: fill a bit set with the fds; select overwrites it with the ready ones
    fd_set rset;
    FD_ZERO(&rset);
    int maxfd = -1;
    for (int i = 0; i < NPIPES; i++) {
        FD_SET(p[i][0], &rset);
        if (p[i][0] > maxfd) maxfd = p[i][0];
    }
    struct timeval tv = {0, 0};             // timeout 0: just check, do not sleep
    int n = select(maxfd + 1, &rset, NULL, NULL, &tv);
    printf("select: %d ready:", n);
    for (int i = 0; i < NPIPES; i++)
        if (FD_ISSET(p[i][0], &rset)) printf(" pipe %d (fd %d)", i, p[i][0]);
    printf("\n");

    // 2. poll: an array of {fd, events wanted}; the kernel fills in revents
    struct pollfd pfd[NPIPES];
    for (int i = 0; i < NPIPES; i++) pfd[i] = (struct pollfd){.fd = p[i][0], .events = POLLIN};
    n = poll(pfd, NPIPES, 0);
    printf("poll:   %d ready:", n);
    for (int i = 0; i < NPIPES; i++)
        if (pfd[i].revents & POLLIN) printf(" pipe %d (fd %d)", i, pfd[i].fd);
    printf("\n");

    // 3. epoll: register each fd once; epoll_wait returns only the ready ones
    int ep = epoll_create1(0);
    for (int i = 0; i < NPIPES; i++) {
        struct epoll_event ev = {.events = EPOLLIN, .data.u32 = (unsigned)i};
        epoll_ctl(ep, EPOLL_CTL_ADD, p[i][0], &ev);
    }
    struct epoll_event ready[NPIPES];
    n = epoll_wait(ep, ready, NPIPES, 0);
    printf("epoll:  %d ready:", n);
    for (int i = 0; i < n; i++) printf(" pipe %u", ready[i].data.u32);
    printf("\n");

    // drain pipe 0: it is no longer ready (level-triggered: readiness follows the data)
    char buf[8];
    read(p[0][0], buf, sizeof buf);
    n = epoll_wait(ep, ready, NPIPES, 0);
    printf("after draining pipe 0, epoll reports %d ready: pipe %u\n", n, ready[0].data.u32);

    // close the write end of pipe 1: for a pipe, "no writers left" is reported as EPOLLHUP
    close(p[1][1]);
    n = epoll_wait(ep, ready, NPIPES, 0);
    printf("after closing pipe 1's writer, epoll reports %d ready\n", n);
    for (int i = 0; i < n; i++)
        printf("  pipe %u:%s%s\n", ready[i].data.u32,
               ready[i].events & EPOLLIN ? " EPOLLIN" : "", ready[i].events & EPOLLHUP ? " EPOLLHUP" : "");
    close(ep);
    return 0;
}
` },
    internals: [
      '**Register.** When you add an fd, the kernel calls the file\'s `poll` method once and hooks a callback (`ep_poll_callback`) into the file\'s wait queue.',
      '**Notify.** When a packet arrives on a socket, the socket wakes its wait queue. The callback adds the item to the epoll ready list and wakes epoll_wait.',
      '**Collect.** epoll_wait walks only the ready list, re-checking each entry. select and poll instead call every file\'s poll method on every call.',
      '**Read.** Readiness is a hint, not a promise. Between epoll_wait and your read, another thread or process may consume the data, so always use non-blocking fds and handle EAGAIN. End of file shows up differently. For a pipe whose writers are gone the program sees only EPOLLHUP (no EPOLLIN, because there is no data). For a socket whose peer closed you get EPOLLIN (and EPOLLRDHUP if requested), and read returns 0.',
      '**Close.** With level-triggered epoll an fd stays on the ready list as long as it is readable. A closed connection that you never close() yourself is reported on every call, turning the loop into a busy loop (the event-driven server lesson\'s debug program). Closing an fd removes it from all epoll interest lists automatically, but only when the last fd referring to that open file description is closed. A dup\'d copy keeps it registered.',
      '**Extra flags.** `EPOLLONESHOT` disables the fd after one event until you re-arm it with EPOLL_CTL_MOD, useful when several threads share one epoll instance. `EPOLLEXCLUSIVE` avoids waking every thread when many wait on the same listening socket. The `data` field of `struct epoll_event` is yours: store the fd, an index or a pointer to a per-connection struct, as the program does with `data.u32`.',
      '**Other designs.** BSD and macOS have kqueue, similar to epoll. Linux\'s newer io_uring submits and completes I/O operations through shared rings and can avoid system calls entirely. Timers and signals can join an epoll loop as fds too: timerfd, signalfd and eventfd.',
    ],
    experiments: [
      'Write to pipe 1 as well before the select call. How do the three outputs change?',
      'Add EPOLLET to the epoll registration and drain only one byte of pipe 2 between two epoll_wait calls.',
      'Set the epoll_wait timeout to 1000 after draining all pipes. How long does the program wait?',
      'In the lab, set "extra idle connections" to 100 000 and step the "Echo server loop": compare the poll and epoll bars at each wait.',
    ],
    debug: {
      brief: 'An edge-triggered epoll loop reports one event, reads 4 of the 10 bytes, and then epoll_wait times out twice although 6 bytes are still in the pipe.',
      code: String.raw`#define _GNU_SOURCE
#include <stdio.h>
#include <sys/epoll.h>
#include <unistd.h>

int main(void) {
    int p[2];
    pipe(p);
    int ep = epoll_create1(0);
    struct epoll_event ev = {.events = EPOLLIN | EPOLLET, .data.fd = p[0]};  // edge-triggered
    epoll_ctl(ep, EPOLL_CTL_ADD, p[0], &ev);

    write(p[1], "0123456789", 10);              // one message of 10 bytes arrives

    char buf[4];
    struct epoll_event out;
    for (int round = 1; round <= 3; round++) {
        int n = epoll_wait(ep, &out, 1, 100);   // wait up to 100 ms
        if (n == 0) {
            printf("round %d: epoll_wait timed out\n", round);
            continue;
        }
        ssize_t got = read(p[0], buf, sizeof buf);   // BUG: reads only one chunk per event
        printf("round %d: event, read %zd bytes\n", round, got);
    }
    char rest[16];
    ssize_t left = read(p[0], rest, sizeof rest);
    printf("bytes still in the pipe: %zd\n", left);
    return 0;
}
`, realOnly: true,
      hint: 'In edge-triggered mode, what makes epoll report the fd again?',
      rootCause: 'EPOLLET reports a change of state, here the arrival of the 10 bytes. The handler read only one 4-byte chunk. No new data arrived afterwards, so there is no new edge, and epoll stays silent while 6 bytes sit in the pipe. In a server this looks like a client whose request is "stuck" until it sends something else.',
      fix: 'With EPOLLET, make the fd non-blocking and read in a loop until read returns -1 with EAGAIN (or 0 for EOF) after every event. Or drop EPOLLET and use level-triggered mode, which reports the fd again while data remains.',
    },
    quiz: [
      { q: 'A program watches 10 000 sockets, and 3 have data. Roughly how many sockets does the kernel examine for one poll() call and for one epoll_wait() call?', options: ['10 000 and 10 000', '10 000 and about 3', '3 and 3', '3 and 10 000'], answer: 1, explain: 'poll checks every entry of the array it is given. epoll_wait hands out the ready list, which the sockets\' callbacks have already filled.' },
      { q: 'What is the largest fd number select can watch with glibc\'s default fd_set?', options: ['255', '1023', '65535', 'No limit'], answer: 1, explain: 'FD_SETSIZE is 1024, so fds 0..1023. Using FD_SET with a larger fd overflows the bit set. poll and epoll do not have this limit.' },
      { q: 'An fd is registered level-triggered and has 100 bytes waiting. The program reads 10 bytes and calls epoll_wait again. What happens?', options: ['The fd is reported again', 'epoll_wait sleeps until new data arrives', 'epoll_wait returns an error', 'The 90 bytes are discarded'], answer: 0, explain: 'Level-triggered reports the fd while data remains. Edge-triggered would not report it until more data arrived.' },
    ],
    practical: { task: 'Which flag do you add to the events of epoll_ctl to make a registration edge-triggered?', accept: ['epollet'], hint: 'EPOLL + E + T.', explain: 'EPOLLET. Remember the rule that comes with it: drain the fd until EAGAIN on every event.' },
  }),

  /* ------------------------------------------------------------------ 16 */
  L({
    id: 'm9-unix-sockets', title: 'Unix domain sockets',
    summary: 'Sockets between processes on the same machine: the full socket API, a file-system name or a socketpair, message boundaries, peer credentials and passing open fds.',
    prerequisites: ['m9-pipes', 'm9-fork'],
    intro: [
      'A **Unix domain socket** (address family **AF_UNIX**, also called `AF_LOCAL`) is a two-way channel between processes on the **same machine**. It uses the same API as network sockets: `socket`, `bind`, `listen`, `accept`, `connect`, `read`/`write` or `send`/`recv`. But **the address is a path in the file system** (like `/run/dbus/system_bus_socket`) instead of an IP address and port, and the data never goes through the network stack.',
      'The server side is **bind / listen / accept**. `socket(AF_UNIX, SOCK_STREAM, 0)` creates the socket. **bind** attaches it to a path, which creates a socket file. **listen** starts accepting connections, and each **accept** returns a **new** connected socket for one client. The client creates its own socket and calls **connect** with the same path. **socketpair** skips all that: `socketpair(AF_UNIX, type, 0, sv)` returns two already-connected sockets, like a two-way pipe for a parent and child. On Linux an **abstract socket** has a name that starts with a NUL byte and no file at all.',
      'There are three socket types, **SOCK_STREAM / SOCK_DGRAM / SOCK_SEQPACKET**. SOCK_STREAM is a reliable byte stream, like TCP. SOCK_DGRAM sends separate messages whose **boundaries are kept**; on AF_UNIX they are also reliable and in order. SOCK_SEQPACKET is connected, with message boundaries. Two features no network socket has: the receiver can ask the kernel **who** connected (**SO_PEERCRED** gives the peer\'s PID, UID and GID, which servers use for access control), and a process can **send an open file descriptor** to another process (**SCM_RIGHTS**).',
      'They are everywhere on Linux: D-Bus, systemd and journald, the Docker API (`/var/run/docker.sock`), X11 and Wayland displays, and databases. In SONiC, for example, the Redis server that holds CONFIG_DB and APPL_DB is commonly reached through a Unix socket such as `/var/run/redis/redis.sock`.',
    ],
    terms: [
      { term: 'AF_UNIX', meaning: 'The local socket address family. Addresses are struct sockaddr_un with a path (at most 108 bytes on Linux, including the terminating NUL).' },
      { term: 'bind / listen / accept', meaning: 'Server side: give the socket an address, start accepting connections, take one connection (returns a new fd).' },
      { term: 'connect', meaning: 'Client side: connect a socket to the server\'s address.' },
      { term: 'socketpair', meaning: 'Creates two connected AF_UNIX sockets at once. No name needed.' },
      { term: 'SOCK_STREAM / SOCK_DGRAM / SOCK_SEQPACKET', meaning: 'Byte stream / datagrams / connected messages. DGRAM and SEQPACKET keep message boundaries.' },
      { term: 'SO_PEERCRED', meaning: 'Socket option that returns the connected peer\'s PID, UID and GID, verified by the kernel.' },
      { term: 'SCM_RIGHTS', meaning: 'Ancillary data in sendmsg/recvmsg that transfers open file descriptors to the receiving process.' },
      { term: 'Abstract socket', meaning: 'Linux-only: a sun_path starting with a NUL byte names a socket with no file in the file system.' },
    ],
    program: { realOnly: true, note: 'In the System calls tab: socket(AF_UNIX, SOCK_STREAM, 0), bind with {sun_family=AF_UNIX, sun_path="/tmp/m9-demo.sock"}, listen, the client\'s connect, accept, getsockopt(SO_PEERCRED), and sendmsg/recvmsg carrying cmsg_type=SCM_RIGHTS, cmsg_data=[...].', code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <sys/wait.h>
#include <unistd.h>

#define PATH "/tmp/m9-demo.sock"

// Send one open file descriptor over a Unix socket (SCM_RIGHTS ancillary data).
static void send_fd(int sock, int fd) {
    char byte = 'F';
    struct iovec iov = {.iov_base = &byte, .iov_len = 1};
    union { struct cmsghdr h; char space[CMSG_SPACE(sizeof(int))]; } ctl;
    memset(&ctl, 0, sizeof ctl);
    struct msghdr msg = {.msg_iov = &iov, .msg_iovlen = 1, .msg_control = ctl.space, .msg_controllen = sizeof ctl.space};
    struct cmsghdr *c = CMSG_FIRSTHDR(&msg);
    c->cmsg_level = SOL_SOCKET;
    c->cmsg_type = SCM_RIGHTS;
    c->cmsg_len = CMSG_LEN(sizeof(int));
    memcpy(CMSG_DATA(c), &fd, sizeof(int));
    sendmsg(sock, &msg, 0);
}

static int recv_fd(int sock) {
    char byte;
    struct iovec iov = {.iov_base = &byte, .iov_len = 1};
    union { struct cmsghdr h; char space[CMSG_SPACE(sizeof(int))]; } ctl;
    struct msghdr msg = {.msg_iov = &iov, .msg_iovlen = 1, .msg_control = ctl.space, .msg_controllen = sizeof ctl.space};
    if (recvmsg(sock, &msg, 0) <= 0) return -1;
    int fd;
    memcpy(&fd, CMSG_DATA(CMSG_FIRSTHDR(&msg)), sizeof(int));
    return fd;
}

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);

    // server: socket -> bind to a path -> listen
    int srv = socket(AF_UNIX, SOCK_STREAM, 0);
    struct sockaddr_un addr = {.sun_family = AF_UNIX};
    strcpy(addr.sun_path, PATH);
    unlink(PATH);                                   // remove a socket file left by an old run
    if (bind(srv, (struct sockaddr *)&addr, sizeof addr) < 0) { perror("bind"); return 1; }
    listen(srv, 4);
    printf("server listening on %s\n", PATH);

    if (fork() == 0) {                              // client: socket -> connect -> talk
        int c = socket(AF_UNIX, SOCK_STREAM, 0);
        connect(c, (struct sockaddr *)&addr, sizeof addr);
        write(c, "hello server", 12);
        char buf[32];
        // read exactly the 12-byte reply: on a stream socket a bigger read could also swallow the
        // next byte, which carries the file descriptor, and the kernel would discard the descriptor
        ssize_t n = read(c, buf, 12);
        printf("client got reply: %.*s\n", (int)n, buf);
        int fd = recv_fd(c);                        // a NEW descriptor number in this process
        n = read(fd, buf, sizeof buf);
        printf("client read through the received fd: %.*s", (int)n, buf);
        _exit(0);
    }

    int conn = accept(srv, NULL, NULL);             // a new socket for this one client
    struct ucred cred;
    socklen_t len = sizeof cred;
    getsockopt(conn, SOL_SOCKET, SO_PEERCRED, &cred, &len);  // the kernel tells us who connected
    printf("server accepted a client; peer uid matches ours: %s\n", cred.uid == getuid() ? "yes" : "no");
    char buf[32];
    ssize_t n = read(conn, buf, sizeof buf);
    printf("server got: %.*s\n", (int)n, buf);
    write(conn, "hello client", 12);

    // pass an open file to the client
    int f = open("/tmp/m9-secret.txt", O_RDWR | O_CREAT | O_TRUNC, 0600);
    write(f, "file opened by the server\n", 26);
    lseek(f, 0, SEEK_SET);
    send_fd(conn, f);
    wait(NULL);
    close(f);
    close(conn);
    close(srv);
    unlink(PATH);
    unlink("/tmp/m9-secret.txt");

    // socketpair: two already-connected sockets, no file name needed
    int sv[2];
    socketpair(AF_UNIX, SOCK_DGRAM, 0, sv);
    send(sv[0], "one", 3, 0);
    send(sv[0], "two", 3, 0);
    n = recv(sv[1], buf, sizeof buf, 0);
    printf("socketpair datagram 1: %.*s\n", (int)n, buf);
    n = recv(sv[1], buf, sizeof buf, 0);
    printf("socketpair datagram 2: %.*s (message boundaries are kept)\n", (int)n, buf);
    return 0;
}
` },
    internals: [
      '**Copy.** Data on a Unix socket is copied from the sender\'s buffer straight into socket buffers attached to the receiving socket. There are no IP headers, checksums, routing or TCP state machine. That makes them noticeably faster than TCP over the loopback interface, which is why local services prefer them.',
      '**Name.** The socket file created by `bind` is only a name. Closing the socket or exiting does not remove it, and binding to an existing path fails with `EADDRINUSE`. Servers therefore `unlink` the path before `bind` (as the program does) and when they shut down. The file\'s permissions control access to the socket, which is why sockets like Docker\'s are "root or docker group only".',
      '**Pass an fd.** With `SCM_RIGHTS` the kernel installs a new fd in the **receiving** process that refers to the **same open file description**: like dup, but across processes. The number may differ; the offset is shared. A privileged process can open a file or device and hand it to an unprivileged one. Some services hand over listening sockets this way during upgrades.',
      '**Credentials.** `SO_PEERCRED` reports the credentials the peer had when it called connect (or socketpair). The peer cannot forge them. Together with file permissions, it is the basis of access control for D-Bus and systemd. Linux also supports `SCM_CREDENTIALS` messages to send credentials explicitly.',
      '**Boundaries.** A stream socket, like TCP, has no message boundaries: two writes of 3 bytes may arrive as one read of 6. Protocols over SOCK_STREAM therefore use length prefixes or delimiters. SOCK_DGRAM on a socketpair keeps each send as one message, as the last part of the program shows.',
    ],
    experiments: [
      'Remove the `unlink(PATH)` before bind, run the program twice in a row on your own machine, and read the error.',
      'Change the socketpair type from SOCK_DGRAM to SOCK_STREAM and receive with one recv of 32 bytes. How many bytes arrive?',
      'Print cred.pid in the server and getpid() in the client: they match.',
      'Make the client write into the received fd instead of reading it, then let the server read the file afterwards.',
    ],
    debug: {
      brief: 'A daemon is restarted: the first start works, but the second bind fails with "Address already in use", although the first socket was closed.',
      code: String.raw`#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>

// Start the server, stop it, start it again: as if the daemon were restarted.
static int start_server(const char *path) {
    int s = socket(AF_UNIX, SOCK_STREAM, 0);
    struct sockaddr_un addr = {.sun_family = AF_UNIX};
    strncpy(addr.sun_path, path, sizeof addr.sun_path - 1);
    if (bind(s, (struct sockaddr *)&addr, sizeof addr) < 0) {
        printf("bind failed: %s\n", strerror(errno));
        close(s);
        return -1;
    }
    listen(s, 4);
    printf("server started\n");
    return s;
}

int main(void) {
    const char *path = "/tmp/m9-restart.sock";
    int s = start_server(path);
    close(s);                         // BUG: the socket file stays in /tmp after close
    s = start_server(path);           // the restarted daemon
    unlink(path);
    return 0;
}
`, realOnly: true,
      hint: 'What does bind create in /tmp, and what removes it?',
      rootCause: 'bind on an AF_UNIX path creates a socket file. close() does not remove that file, so it still exists when the restarted daemon binds the same path, and bind fails with EADDRINUSE.',
      fix: 'unlink(path) before bind (ignoring ENOENT), and again on clean shutdown. If you must not steal the path from a still-running instance, first try to connect to it: if the connect is refused, the file is stale and can be removed. Or use an abstract socket name (Linux), which disappears when the last socket closes.',
    },
    quiz: [
      { q: 'A server accepts two clients on one listening AF_UNIX socket. How many socket fds does the server have open?', options: ['1', '2', '3', '4'], answer: 2, explain: 'The listening socket plus one new connected socket per accept: 1 + 2 = 3.' },
      { q: 'Process A sends its fd 5 to process B with SCM_RIGHTS. In B, the received fd...', options: ['is always 5', 'is a new number in B that refers to the same open file description (shared offset)', 'is a copy of the file', 'is only readable'], answer: 1, explain: 'The kernel installs a new fd in B, usually the lowest free number, pointing at the same open file description, just like dup.' },
      { q: 'Which socket option tells an AF_UNIX server the PID, UID and GID of the connected client?', options: ['SO_REUSEADDR', 'SO_PEERCRED', 'SO_RCVBUF', 'SCM_RIGHTS'], answer: 1, explain: 'getsockopt(fd, SOL_SOCKET, SO_PEERCRED, &cred, &len) fills a struct ucred with values recorded by the kernel.' },
    ],
    practical: { task: 'Which function creates two already-connected Unix domain sockets without any file name?', accept: ['socketpair', 'socketpair()'], hint: 'A pair of sockets.', explain: 'socketpair(AF_UNIX, SOCK_STREAM or SOCK_DGRAM, 0, sv) gives sv[0] and sv[1], connected to each other. Typically used between a parent and a child after fork.' },
  }),

  /* ------------------------------------------------------------------ 17 */
  L({
    id: 'm9-netlink-dbus', title: 'Netlink and D-Bus', level: 'advanced',
    summary: 'Netlink is a socket family for talking to the kernel: it is how ip link and routing daemons work. D-Bus is a message bus for talking between user-space services.',
    prerequisites: ['m9-unix-sockets'],
    intro: [
      '**Netlink** is a socket family (`AF_NETLINK`) whose other end is the **kernel**. Instead of hundreds of special ioctls, a program sends request messages and receives replies and **notifications**. **rtnetlink (NETLINK_ROUTE)** manages network interfaces, addresses, routes and neighbours: `ip link`, `ip addr` and `ip route` (iproute2) all talk rtnetlink. Other families include **generic netlink** (`NETLINK_GENERIC`, used by Wi-Fi via nl80211, by team/bond drivers and by psample for packet sampling) and `NETLINK_KOBJECT_UEVENT` (device hot-plug events for udev).',
      'Every netlink message starts with an **nlmsghdr** header (`struct nlmsghdr`): total length, message **type** (such as `RTM_GETLINK`), **flags** (`NLM_F_REQUEST`, `NLM_F_DUMP`...), a sequence number and a port ID. Next comes a family-specific header (for links, `struct ifinfomsg`), then a list of attributes. Each **attribute** (rtattr / nlattr) is a small (length, type, value) record, such as `IFLA_IFNAME` = "lo" or `IFLA_MTU` = 65536. The `NLMSG_*` and `RTA_*` macros walk these structures. In real projects, libraries such as libnl and libmnl do it for you.',
      'A dump request (flag **NLM_F_DUMP**) is answered with a series of messages, one per object, ending with NLMSG_DONE. A program can also bind to a **multicast group** (for example `RTMGRP_LINK`). Then it receives a message whenever the kernel\'s state changes: an interface going up or down, a route added, a neighbour resolved. **This is how network daemons stay in sync with the kernel.** In SONiC, daemons in the swss container (such as portsyncd, neighsyncd and fdbsyncd) listen to netlink events and copy kernel state into Redis.',
      '**D-Bus** solves a different problem: **user-space services** calling each other. A bus daemon (dbus-daemon or dbus-broker) listens on a Unix socket (the system bus is `/run/dbus/system_bus_socket` on this course\'s machine) and routes messages between connected programs. Services export **objects** (paths like `/org/freedesktop/hostname1`) with **interfaces** that have **methods**, **properties** and **signals** (broadcast notifications). systemd, NetworkManager, logind and udisks are all controlled over D-Bus. The **busctl** tool (part of systemd) can list and call them.',
    ],
    terms: [
      { term: 'Netlink', meaning: 'AF_NETLINK sockets: a message-based interface between user space and kernel subsystems.' },
      { term: 'rtnetlink (NETLINK_ROUTE)', meaning: 'The netlink family for links, addresses, routes, neighbours and traffic control.' },
      { term: 'nlmsghdr', meaning: 'The 16-byte header of every netlink message: length, type, flags, sequence, port ID.' },
      { term: 'NLM_F_DUMP', meaning: 'Request flag: return all objects of this kind, as a multi-part reply ending in NLMSG_DONE.' },
      { term: 'Attribute (rtattr / nlattr)', meaning: 'A (length, type, value) record inside a netlink message, such as IFLA_IFNAME.' },
      { term: 'Multicast group', meaning: 'A netlink channel (e.g. RTMGRP_LINK) on which the kernel broadcasts change notifications.' },
      { term: 'Generic netlink', meaning: 'A netlink family that hosts many smaller protocols identified by name (nl80211, psample, team...).' },
      { term: 'D-Bus', meaning: 'A user-space message bus. Services expose objects with methods, properties and signals; a daemon routes messages over a Unix socket.' },
      { term: 'busctl', meaning: 'systemd\'s command-line D-Bus client: list services, introspect objects, call methods, read properties.' },
    ],
    program: { realOnly: true, note: 'The sandbox has no network, but it still has the loopback interface, so the dump lists one link: "link 1: lo mtu 65536 UP LOOPBACK RUNNING". On a normal machine you would see every interface. The System calls tab shows the request as sendto(3, [{nlmsg_len=32, nlmsg_type=0x12 ...}]) — strace 6.1 does not name it, but 0x12 is RTM_GETLINK and the flag bits 0x300 are NLM_F_DUMP — and the replies as recvfrom(...) with nlmsg_type=RTM_NEWLINK and NLM_F_MULTI.', code: String.raw`#define _GNU_SOURCE
#include <linux/netlink.h>
#include <linux/rtnetlink.h>
#include <net/if.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    // A netlink socket talks to the kernel, not to another host. NETLINK_ROUTE is the
    // family that "ip link" and "ip route" use.
    int fd = socket(AF_NETLINK, SOCK_RAW | SOCK_CLOEXEC, NETLINK_ROUTE);
    if (fd < 0) { perror("socket"); return 1; }

    // Request: "dump all links". A netlink header followed by the family-specific header.
    struct {
        struct nlmsghdr nh;
        struct ifinfomsg ifi;
    } req;
    memset(&req, 0, sizeof req);
    req.nh.nlmsg_len = sizeof req;
    req.nh.nlmsg_type = RTM_GETLINK;
    req.nh.nlmsg_flags = NLM_F_REQUEST | NLM_F_DUMP;
    req.nh.nlmsg_seq = 1;
    req.ifi.ifi_family = AF_UNSPEC;
    send(fd, &req, sizeof req, 0);

    // The reply is a stream of messages, one per interface, ending with NLMSG_DONE.
    char buf[16384];
    int done = 0, messages = 0;
    while (!done) {
        ssize_t len = recv(fd, buf, sizeof buf, 0);
        if (len <= 0) break;
        for (struct nlmsghdr *h = (struct nlmsghdr *)buf; NLMSG_OK(h, (unsigned)len); h = NLMSG_NEXT(h, len)) {
            if (h->nlmsg_type == NLMSG_DONE) { done = 1; break; }
            if (h->nlmsg_type == NLMSG_ERROR) { printf("netlink error\n"); return 1; }
            messages++;
            struct ifinfomsg *ifi = NLMSG_DATA(h);
            // after the fixed header come attributes: (length, type, value) records
            int alen = (int)(h->nlmsg_len - NLMSG_LENGTH(sizeof *ifi));
            const char *name = "?";
            unsigned mtu = 0;
            for (struct rtattr *a = IFLA_RTA(ifi); RTA_OK(a, alen); a = RTA_NEXT(a, alen)) {
                if (a->rta_type == IFLA_IFNAME) name = RTA_DATA(a);
                if (a->rta_type == IFLA_MTU) memcpy(&mtu, RTA_DATA(a), sizeof mtu);
            }
            printf("link %d: %-8s mtu %-6u%s%s%s\n", ifi->ifi_index, name, mtu,
                   ifi->ifi_flags & IFF_UP ? " UP" : "",
                   ifi->ifi_flags & IFF_LOOPBACK ? " LOOPBACK" : "",
                   ifi->ifi_flags & IFF_RUNNING ? " RUNNING" : "");
        }
    }
    printf("%d link message(s), then NLMSG_DONE\n", messages);
    close(fd);
    return 0;
}
` },
    internals: [
      '**Parse.** Netlink messages are aligned to 4 bytes (`NLMSG_ALIGN`), and so are attributes (`RTA_ALIGN`). The macros `NLMSG_OK`/`NLMSG_NEXT` and `RTA_OK`/`RTA_NEXT` check that each length field fits in the remaining buffer before you dereference it. That matters because the lengths come from the other side. One `recv` may hold several messages, and a dump may need several `recv` calls: the program loops until NLMSG_DONE.',
      '**Errors.** Errors and acknowledgements come back as `NLMSG_ERROR` messages carrying a negative errno (0 means "ACK"). Netlink is a datagram protocol. If a program does not read notifications fast enough, the socket buffer overflows and recv fails with `ENOBUFS`. Daemons then have to re-dump the whole state to resynchronize, a real concern for routing daemons with large tables.',
      '**Addressing.** The kernel is port 0. A user socket gets a unique port ID (by default its PID for the first socket). Requests are addressed with `struct sockaddr_nl`; plain `send` on an unbound socket goes to the kernel. Changing state (RTM_NEWLINK, RTM_NEWROUTE...) requires the `CAP_NET_ADMIN` capability. Reading does not, which is why the unprivileged sandbox can list links.',
      '**D-Bus on the wire.** A D-Bus message is a binary-encoded header (destination, object path, interface, member, signature) plus a body, sent over the Unix socket. The bus daemon checks policies and forwards it. The kernel is not involved beyond the socket. In short: **netlink is how user space talks to the kernel\'s networking; D-Bus is how user-space services talk to each other.**',
      '**Real output.** On the course machine (systemd 255), `busctl get-property org.freedesktop.hostname1 /org/freedesktop/hostname1 org.freedesktop.hostname1 KernelName` prints `s "Linux"`. The "s" is the D-Bus type signature of a string. `busctl list` shows each connection with its unique name (such as `:1.0`), PID and unit. D-Bus is not available in the sandbox.',
    ],
    experiments: [
      'Remove NLM_F_DUMP from the request (the debug program does). What does the kernel answer?',
      'Print the IFLA_ADDRESS attribute (the MAC address, 6 bytes for Ethernet; lo\'s is all zeros).',
      'Change RTM_GETLINK to RTM_GETADDR and the header to struct ifaddrmsg to list addresses; look for 127.0.0.1 in IFA_ADDRESS.',
      'On your own Linux machine, run `ip -d monitor link` in one terminal and bring an interface up/down in another: each line is a netlink notification.',
      'On a machine with systemd, run `busctl tree org.freedesktop.hostname1` and `busctl introspect org.freedesktop.hostname1 /org/freedesktop/hostname1`.',
    ],
    debug: {
      brief: 'The program asks for the list of interfaces but gets a single 52-byte message of type 2 back, decoded as an error.',
      code: String.raw`#define _GNU_SOURCE
#include <linux/netlink.h>
#include <linux/rtnetlink.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

// Ask the kernel for the list of network interfaces.
int main(void) {
    int fd = socket(AF_NETLINK, SOCK_RAW, NETLINK_ROUTE);
    struct {
        struct nlmsghdr nh;
        struct ifinfomsg ifi;
    } req;
    memset(&req, 0, sizeof req);
    req.nh.nlmsg_len = sizeof req;
    req.nh.nlmsg_type = RTM_GETLINK;
    req.nh.nlmsg_flags = NLM_F_REQUEST;          // BUG: no NLM_F_DUMP
    req.ifi.ifi_family = AF_UNSPEC;
    send(fd, &req, sizeof req, 0);

    char buf[8192];
    ssize_t len = recv(fd, buf, sizeof buf, 0);
    struct nlmsghdr *h = (struct nlmsghdr *)buf;
    printf("received %zd bytes, message type %d\n", len, h->nlmsg_type);
    if (h->nlmsg_type == NLMSG_ERROR) {
        struct nlmsgerr *e = NLMSG_DATA(h);
        printf("NLMSG_ERROR: error = %d (%s)\n", e->error, strerror(-e->error));
    }
    close(fd);
    return 0;
}
`, realOnly: true,
      hint: 'Without NLM_F_DUMP, which interface is the request asking about? Look at ifi_index.',
      rootCause: 'Without NLM_F_DUMP, RTM_GETLINK is a request for ONE interface, identified by ifi_index or a name attribute. The request names neither (index 0), so the kernel answers with NLMSG_ERROR (type 2). On the Linux 7.0 kernel used for this course the error is -22 (EINVAL). The program also forgot to check that recv and the message length are valid before using them.',
      fix: 'Set `NLM_F_REQUEST | NLM_F_DUMP` to list all links (and loop until NLMSG_DONE), or put the wanted interface index in req.ifi.ifi_index to get just that one. Always handle NLMSG_ERROR.',
    },
    quiz: [
      { q: 'Which command-line tool uses rtnetlink to show and change network interfaces?', options: ['ifconfig only', 'ip (iproute2)', 'busctl', 'netstat'], answer: 1, explain: 'iproute2\'s ip talks NETLINK_ROUTE. (Old ifconfig uses ioctls such as SIOCGIFFLAGS.)' },
      { q: 'How does a netlink dump reply tell you it is complete?', options: ['The socket is closed', 'A message of type NLMSG_DONE', 'recv returns 0', 'A message with length 0'], answer: 1, explain: 'A dump is a sequence of messages terminated by NLMSG_DONE, possibly across several recv calls.' },
      { q: 'What is D-Bus mainly used for?', options: ['Transferring packets between network namespaces', 'Calling methods and receiving signals between user-space services through a bus daemon', 'Talking to the kernel\'s routing table', 'Replacing pipes in shell pipelines'], answer: 1, explain: 'D-Bus is a user-space IPC bus (systemd, NetworkManager, logind...). Kernel networking state is netlink\'s job.' },
    ],
    practical: { task: 'Which netlink protocol constant do you pass to socket() to manage links, addresses and routes?', accept: ['netlink_route'], hint: 'socket(AF_NETLINK, SOCK_RAW, ...).', explain: 'NETLINK_ROUTE (rtnetlink). Message types such as RTM_GETLINK, RTM_NEWROUTE and RTM_GETNEIGH belong to it.' },
  }),

  /* ------------------------------------------------------------------ 18 */
  L({
    id: 'm9-minishell', title: 'Lab: mini shell',
    summary: 'fork, exec, wait, pipe and dup2 together: a small shell that runs commands, pipelines and redirections.',
    prerequisites: ['m9-fork', 'm9-dup', 'm9-pipes'],
    intro: [
      'A shell is a **REPL** (read–eval–print loop): print a prompt, read a line, **tokenize** it into words, run it, wait, repeat. Every step of running a command you have already met: **fork** a child, set up its file descriptors with **dup2**, **exec** the program, and **waitpid** for it. This lab builds `msh`, a mini shell of about 120 lines, and feeds it a short script on standard input.',
      'msh understands simple commands (`echo hello`) and each **pipeline** (`a | b | c`: one pipe between each pair, one child per command). It handles **redirection** (`> file` and `< file`, done with open + dup2 in the child) and two of its own commands, each a **builtin**. `cd` must be a builtin: a child that changed its directory and exited would leave the shell\'s own directory unchanged. `exit` ends the loop. Everything else is found in the PATH by **execvp**. The **exit status of a pipeline** is the status of its last command.',
      'For a pipeline of n commands the shell creates n - 1 pipes and n children. Each child connects its stdin to the previous pipe\'s read end and its stdout to the next pipe\'s write end. The most important line is the boring one: **the shell closes its own copies of the pipe ends**. Otherwise the last command never sees end of file and the shell waits forever (the debug program shows exactly that hang).',
      'Real shells add much more: quoting, variables, globbing, job control with process groups and the terminal (tcsetpgrp), signals, `&&` and `||`. But the core is what you see here. The course\'s capstone "Linux shell with pipes and redirection" starts from this program.',
    ],
    terms: [
      { term: 'REPL', meaning: 'Read–eval–print loop: the structure of a shell.' },
      { term: 'Tokenize', meaning: 'Split the input line into words (here with strtok on spaces and tabs).' },
      { term: 'Builtin', meaning: 'A command the shell runs itself instead of in a child: cd, exit, export...' },
      { term: 'execvp', meaning: 'exec variant that searches the directories in PATH and takes an argv array.' },
      { term: 'Pipeline', meaning: 'Commands joined by |. Each one\'s stdout feeds the next one\'s stdin.' },
      { term: 'Exit status of a pipeline', meaning: 'By convention, the status of the last command.' },
    ],
    lab: { id: 'm9-proctree', props: { scenario: 'pipeline' }, caption: 'Step through what the shell does for "ls | wc -l": pipe, two forks, dup2 + exec in each child, the shell closing its pipe ends, then reaping both children. Change the two commands. The fd-level view of the same pipeline is the "Shell: ls | wc" example of the file descriptor lab.' },
    program: { realOnly: true, stdin: 'echo hello from the mini shell\nprintf %s\\n cherry apple banana | sort\nprintf %s\\n cherry apple banana | sort | head -n 1\necho saved > /tmp/m9-shell.txt\ncat < /tmp/m9-shell.txt\nrm /tmp/m9-shell.txt\ncd /tmp\npwd\nnosuchcommand\nexit\n', note: 'The program reads its commands from standard input (shown in the stdin box): change them and run again. The System calls tab shows every pipe2, clone, dup2, execve and wait4. The "command not found" message goes to stderr.', code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

#define MAXARGS 16
#define MAXCMDS 4

// One command of a pipeline: its argv and optional < and > files.
struct cmd {
    char *argv[MAXARGS];
    char *in, *out;
};

// Split "a b | c > f" into commands. Returns how many commands were found.
static int parse(char *line, struct cmd cmds[]) {
    int n = 0, argc = 0;
    memset(&cmds[0], 0, sizeof cmds[0]);
    for (char *tok = strtok(line, " \t\n"); tok; tok = strtok(NULL, " \t\n")) {
        if (strcmp(tok, "|") == 0) {                 // start the next command
            cmds[n].argv[argc] = NULL;
            if (++n == MAXCMDS) return -1;
            argc = 0;
            memset(&cmds[n], 0, sizeof cmds[n]);
        } else if (strcmp(tok, "<") == 0) {
            cmds[n].in = strtok(NULL, " \t\n");
        } else if (strcmp(tok, ">") == 0) {
            cmds[n].out = strtok(NULL, " \t\n");
        } else if (argc < MAXARGS - 1) {
            cmds[n].argv[argc++] = tok;
        }
    }
    cmds[n].argv[argc] = NULL;
    return cmds[0].argv[0] ? n + 1 : 0;
}

// Run a pipeline of n commands: n children, n - 1 pipes.
static int run(struct cmd cmds[], int n) {
    pid_t pids[MAXCMDS];
    int prev_read = -1;                              // read end of the previous pipe
    for (int i = 0; i < n; i++) {
        int p[2] = {-1, -1};
        if (i < n - 1) pipe(p);                      // a pipe to the next command
        pids[i] = fork();
        if (pids[i] == 0) {                          // ---- child i ----
            if (prev_read != -1) { dup2(prev_read, STDIN_FILENO); close(prev_read); }
            if (p[1] != -1) { dup2(p[1], STDOUT_FILENO); close(p[1]); close(p[0]); }
            if (cmds[i].in) {
                int fd = open(cmds[i].in, O_RDONLY);
                if (fd < 0) { perror(cmds[i].in); _exit(1); }
                dup2(fd, STDIN_FILENO); close(fd);
            }
            if (cmds[i].out) {
                int fd = open(cmds[i].out, O_WRONLY | O_CREAT | O_TRUNC, 0644);
                if (fd < 0) { perror(cmds[i].out); _exit(1); }
                dup2(fd, STDOUT_FILENO); close(fd);
            }
            execvp(cmds[i].argv[0], cmds[i].argv);   // only returns on failure
            fprintf(stderr, "msh: %s: command not found\n", cmds[i].argv[0]);
            _exit(127);
        }
        // ---- parent: close what the children now own ----
        if (prev_read != -1) close(prev_read);
        if (p[1] != -1) close(p[1]);
        prev_read = p[0];
    }
    int status = 0;
    for (int i = 0; i < n; i++)
        waitpid(pids[i], &status, 0);                // the last one sets the pipeline status
    return WIFEXITED(status) ? WEXITSTATUS(status) : 128 + WTERMSIG(status);
}

int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);
    char line[256];
    struct cmd cmds[MAXCMDS];
    int last = 0;
    while (printf("msh> "), fgets(line, sizeof line, stdin)) {
        printf("%s", line);                          // echo the command (input is not a terminal)
        int n = parse(line, cmds);
        if (n <= 0) continue;
        if (strcmp(cmds[0].argv[0], "exit") == 0) break;          // builtin
        if (strcmp(cmds[0].argv[0], "cd") == 0) {                 // builtin: must run in the shell itself
            if (chdir(cmds[0].argv[1] ? cmds[0].argv[1] : "/") < 0) perror("cd");
            continue;
        }
        last = run(cmds, n);
        if (last != 0) printf("[exit status %d]\n", last);
    }
    printf("bye\n");
    return 0;
}
` },
    internals: [
      '**Child setup.** Each child dup2s the pipe ends onto 0/1, closes the original pipe fds, then applies `<`/`>` redirections (so `cmd > f` in the middle of a pipeline wins over the pipe), then execs.',
      '**Parent cleanup.** The parent closes `prev_read` and the current write end after each fork. At any time it holds at most one pipe end, and after the loop none.',
      '**Buffers.** `fflush`/line buffering matters here too. The shell prints its prompt and echo with stdio. Bytes still buffered at fork time would be inherited, and later flushed, by every child. The program sets stdout to line-buffered, and children leave through `_exit` (not exit) when exec fails, so they never flush the shell\'s buffer.',
      '**Exit codes.** execvp failure gives 127 and "permission denied" gives 126. These are POSIX shell conventions, so scripts can tell "command not found" from errors the command itself reports. A death by signal is reported as 128 + signal number.',
      '**Job control.** What this shell skips: a real shell puts each pipeline in its own **process group** (setpgid) and gives it the terminal, so Ctrl+C sends SIGINT to the job and not to the shell. The shell itself ignores SIGINT/SIGTSTP while waiting. It also reaps background jobs with waitpid(-1, ..., WNOHANG) on SIGCHLD.',
      '**Security.** Never build a command line from untrusted input and pass it to `system()` or `sh -c`: a `;` or `$(...)` in the input runs extra commands. Building an argv array and calling execvp, as msh does, passes each argument as-is, with no re-parsing.',
    ],
    experiments: [
      'Add a line `printf %s\\n c b a | sort | head -n 2 > /tmp/top.txt` followed by `cat /tmp/top.txt` to the stdin box.',
      'Remove the parent\'s `if (p[1] != -1) close(p[1]);` and run the sort pipeline. What happens, and why does the sandbox stop it?',
      'Implement `>>` (append): open with O_APPEND instead of O_TRUNC.',
      'Make cd without an argument go to getenv("HOME") instead of "/".',
      'Print the pipeline\'s exit status for `ls /nonexistent | wc -l`: it is the status of wc, the last command (bash\'s `set -o pipefail` changes that).',
    ],
    debug: {
      brief: 'This shell code runs `printf ... | sort`. printf finishes, but the shell never prints "sort finished"; it is killed by its 1-second alarm. Strangely, sort\'s output appears right after the shell dies.',
      code: String.raw`#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

// The shell runs:  printf %s\n cherry apple banana | sort
int main(void) {
    setvbuf(stdout, NULL, _IOLBF, 0);
    alarm(1);                                  // safety net: SIGALRM ends the program after 1 second
    int p[2];
    pipe(p);

    pid_t left = fork();
    if (left == 0) {                           // printf: stdout -> pipe
        dup2(p[1], STDOUT_FILENO);
        close(p[0]);
        close(p[1]);
        execlp("printf", "printf", "%s\\n", "cherry", "apple", "banana", (char *)NULL);
        _exit(127);
    }
    pid_t right = fork();
    if (right == 0) {                          // sort: stdin <- pipe
        dup2(p[0], STDIN_FILENO);
        close(p[0]);
        close(p[1]);
        execlp("sort", "sort", (char *)NULL);
        _exit(127);
    }
    // BUG: the shell keeps both ends of the pipe open
    waitpid(left, NULL, 0);
    printf("printf finished\n");
    waitpid(right, NULL, 0);
    printf("sort finished\n");
    return 0;
}
`, realOnly: true,
      hint: 'sort prints only after reading EOF on its stdin. Which processes still hold the pipe\'s write end after printf exits?',
      rootCause: 'The shell never closes its own p[0] and p[1]. After printf exits, the shell still holds a write end, so sort waits for more input forever, and the shell waits for sort: a deadlock between parent and child. When SIGALRM kills the shell, its fds are closed, sort finally sees EOF and prints its sorted lines — too late.',
      fix: 'In the shell, close(p[0]) and close(p[1]) right after the second fork, before waitpid. Rule: after fork, every process closes every pipe end it does not use.',
    },
    quiz: [
      { q: 'Why must cd be a builtin rather than an external program?', options: ['For speed', 'A child process changing its own directory does not change the shell\'s directory', 'chdir is not allowed in children', 'Because of PATH'], answer: 1, explain: 'The current directory is per-process state. Only the shell process itself can change its own.' },
      { q: 'For the pipeline a | b | c | d, how many pipes and how many child processes does the shell create?', options: ['4 pipes, 4 children', '3 pipes, 4 children', '3 pipes, 3 children', '1 pipe, 4 children'], answer: 1, explain: 'One pipe between each adjacent pair (n - 1 = 3) and one child per command (n = 4).' },
      { q: 'In the child for "cmd > out.txt", which call makes cmd\'s printf output go to the file?', options: ['open alone', 'dup2(fd, STDOUT_FILENO)', 'execvp with "> out.txt" as an argument', 'fflush'], answer: 1, explain: 'The child opens the file and makes fd 1 refer to it with dup2, then execs. ">" and the file name are consumed by the shell and never reach cmd\'s argv.' },
    ],
    practical: { task: 'Which exit status does a POSIX shell report when a command cannot be found?', accept: ['127'], hint: 'msh uses the same convention.', explain: '127 means "command not found" (126 means found but not executable). msh\'s child calls _exit(127) when execvp fails.' },
  }),

  /* ------------------------------------------------------------------ 19 */
  L({
    id: 'm9-evserver', title: 'Lab: event-driven server', level: 'advanced',
    summary: 'One thread, one epoll loop, many clients: a non-blocking TCP echo server on the loopback interface, with clients in child processes.',
    prerequisites: ['m9-epoll', 'm9-nonblock', 'm9-fork'],
    intro: [
      'An **event-driven server** handles many connections in one thread. It registers every socket with epoll and runs one **event loop**: **wait** for events, then for each ready fd do a little non-blocking work (accept new connections, read what arrived, write replies), and wait again. **No handler ever sleeps on one client while others wait.** This is the architecture of nginx, Redis, Node.js and many control-plane daemons, including several in SONiC. It is the classic answer to the **C10K problem**: serving ten thousand connections at once.',
      'This lab\'s server is an **echo server**: it sends back whatever it receives. It listens on **loopback (127.0.0.1)**, which works even in the network-less sandbox. The port is an **ephemeral port** chosen by the kernel: bind with `sin_port = 0`, then `getsockname` tells us which one. The server then forks **three client processes**. Each connects, sends one line, waits for the echo and exits with status 0 only if it got exactly its own line back.',
      'The loop handles two kinds of events. When the **listening socket** is readable, connections are waiting: the server calls `accept` in a loop until **EAGAIN**, makes each new socket non-blocking and adds it to epoll. When a **client socket** is readable, it reads until EAGAIN and writes back what it read. When read returns **0** the client has closed, so the server removes and closes the socket. The loop ends when all three clients are served, and the parent reaps the children.',
      'Three clients run at the same time, so the order of events changes from run to run: sometimes two connections are accepted in one wake-up, sometimes one. The program therefore prints only facts that hold for every run (connections, bytes, which clients got their echo), plus the number of epoll wake-ups, which varies. The System calls tab shows the actual interleaving of that run. A real server must also handle **backpressure**, covered below.',
    ],
    terms: [
      { term: 'Event loop', meaning: 'The main loop: wait for events, dispatch each to a small non-blocking handler, repeat.' },
      { term: 'Listening socket', meaning: 'A socket in listen state. Readable means connections are waiting to be accepted.' },
      { term: 'Loopback (127.0.0.1)', meaning: 'A virtual interface whose packets go back to the same machine. Available even with no network.' },
      { term: 'Ephemeral port', meaning: 'A port the kernel chooses when you bind to port 0. getsockname reveals it.' },
      { term: 'Echo server', meaning: 'A server that sends back whatever it receives: the "hello world" of servers.' },
      { term: 'Backpressure', meaning: 'What to do when a client sends faster than you can write back: buffer, and watch for EPOLLOUT.' },
      { term: 'C10K problem', meaning: 'Serving ten thousand connections at once: the motivation for epoll-style event loops.' },
    ],
    lab: { id: 'm9-epoll', props: { preset: 'server' }, caption: 'The "Echo server loop" example follows the same steps as the program: two clients connect, one wait reports the listening socket, accept until EAGAIN, register both connections, data arrives, read until EAGAIN, a client hangs up, read returns 0, close. Raise "extra idle connections" to see why a poll()-based loop would scale worse.' },
    program: { realOnly: true, note: 'The System calls tab shows the real interleaving for this run: socket, bind, listen, three clones (the clients), epoll_ctl(EPOLL_CTL_ADD), epoll_wait returning 1 or more events, accept4/accept returning -1 EAGAIN, read/write pairs, and the final wait4 calls.', code: String.raw`#define _GNU_SOURCE
#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <netinet/in.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/epoll.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <unistd.h>

#define CLIENTS 3

static void set_nonblocking(int fd) {
    fcntl(fd, F_SETFL, fcntl(fd, F_GETFL) | O_NONBLOCK);
}

// A client process: connect, send one line, read the echo, exit 0 if it matches.
static void client(int id, struct sockaddr_in addr) {
    int s = socket(AF_INET, SOCK_STREAM, 0);
    if (connect(s, (struct sockaddr *)&addr, sizeof addr) < 0) _exit(2);
    char msg[32], back[32];
    int len = snprintf(msg, sizeof msg, "client %d says hi\n", id);
    write(s, msg, (size_t)len);
    ssize_t got = 0;
    while (got < len) {                                  // TCP is a byte stream: loop
        ssize_t n = read(s, back + got, sizeof back - (size_t)got);
        if (n <= 0) break;
        got += n;
    }
    close(s);
    _exit(got == len && memcmp(msg, back, (size_t)len) == 0 ? 0 : 1);
}

int main(void) {
    // 1. listening socket on the loopback interface, port chosen by the kernel
    int lsock = socket(AF_INET, SOCK_STREAM, 0);
    struct sockaddr_in addr = {.sin_family = AF_INET, .sin_port = 0};
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);      // 127.0.0.1
    bind(lsock, (struct sockaddr *)&addr, sizeof addr);
    socklen_t alen = sizeof addr;
    getsockname(lsock, (struct sockaddr *)&addr, &alen);    // learn the port we got
    listen(lsock, 16);
    set_nonblocking(lsock);

    for (int i = 1; i <= CLIENTS; i++)
        if (fork() == 0) client(i, addr);

    // 2. one epoll instance watches the listening socket and every client connection
    int ep = epoll_create1(0);
    struct epoll_event ev = {.events = EPOLLIN, .data.fd = lsock};
    epoll_ctl(ep, EPOLL_CTL_ADD, lsock, &ev);

    int accepted = 0, closed = 0, wakeups = 0;
    long echoed = 0;
    struct epoll_event events[8];
    while (closed < CLIENTS) {                           // 3. the event loop
        int n = epoll_wait(ep, events, 8, 2000);
        if (n <= 0) { printf("timeout\n"); break; }
        wakeups++;
        for (int k = 0; k < n; k++) {
            int fd = events[k].data.fd;
            if (fd == lsock) {                           // new connections are waiting
                int c;
                while ((c = accept(lsock, NULL, NULL)) >= 0) {
                    set_nonblocking(c);
                    struct epoll_event cev = {.events = EPOLLIN, .data.fd = c};
                    epoll_ctl(ep, EPOLL_CTL_ADD, c, &cev);
                    accepted++;
                }                                        // stops with EAGAIN: none left
            } else {                                     // a client sent data or hung up
                char buf[256];
                ssize_t r;
                while ((r = read(fd, buf, sizeof buf)) > 0) {
                    write(fd, buf, (size_t)r);           // echo it back (small: fits the socket buffer)
                    echoed += r;
                }
                if (r == 0 || (r < 0 && errno != EAGAIN)) {   // EOF or error: forget this client
                    epoll_ctl(ep, EPOLL_CTL_DEL, fd, NULL);
                    close(fd);
                    closed++;
                }
            }
        }
    }

    int ok = 0, status;
    while (wait(&status) > 0)
        if (WIFEXITED(status) && WEXITSTATUS(status) == 0) ok++;
    printf("accepted %d connections, closed %d\n", accepted, closed);
    printf("echoed %ld bytes in total\n", echoed);
    printf("clients that got their own line back: %d of %d\n", ok, CLIENTS);
    printf("one thread served all of them; epoll_wait woke it %d times (this number varies)\n", wakeups);
    close(ep);
    close(lsock);
    return 0;
}
` },
    internals: [
      '**Keep handlers short.** Every handler must be **non-blocking and short**. One slow operation (a blocking read, a DNS lookup, a large computation) stalls every client. Servers move such work to a thread pool and get the result back through an eventfd or pipe that is itself registered with epoll.',
      '**Write and backpressure.** The program writes the echo directly, assuming the reply fits in the socket\'s send buffer, which is true for a short line. A real server keeps a per-connection output buffer. If `write` returns less than requested (or EAGAIN), it stores the rest, registers the socket for **EPOLLOUT**, and continues when epoll says the socket is writable. Then it removes EPOLLOUT again, or the level-triggered loop would spin. That is **backpressure**.',
      '**Framing.** TCP is a byte stream. A client\'s 18-byte line may arrive in two reads, or two requests in one. Each connection therefore needs an input buffer and a framing rule (a newline, a length prefix) to find complete requests. The client in the program loops until it has the whole echo.',
      '**Accept until EAGAIN.** Several connections can complete between two wake-ups. Level-triggered epoll would report the listening socket again anyway, but draining saves wake-ups (and with EPOLLET it is required). The `listen` backlog (16 here) limits how many completed connections the kernel queues before accept.',
      '**Scale out.** Run one event loop per CPU core, each with its own epoll instance and listening socket (`SO_REUSEPORT` lets the kernel spread connections), or share one listening socket with `EPOLLEXCLUSIVE`. io_uring goes beyond readiness: it submits the reads and writes themselves and reports completions.',
    ],
    experiments: [
      'Change CLIENTS to 10. Do all clients still get their line back? Watch the number of wake-ups.',
      'Make each client send its line in two writes with a usleep(10000) between them. Does the echo still arrive complete? Why?',
      'Remove set_nonblocking for the client sockets. Which call could now block the whole server?',
      'Register client sockets with EPOLLIN | EPOLLET. The read-until-EAGAIN loop is already there: does the server still work?',
      'In the lab, run "Forgot to close on EOF" and count how often wait returns the same dead connection.',
    ],
    debug: {
      brief: 'The client has hung up. The loop notices EOF, yet epoll_wait keeps returning the same fd: 1000 wake-ups, 999 of them for the same end of file.',
      code: String.raw`#define _GNU_SOURCE
#include <stdio.h>
#include <sys/epoll.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int sv[2];
    socketpair(AF_UNIX, SOCK_STREAM, 0, sv);     // sv[0] = server side, sv[1] = client side
    int ep = epoll_create1(0);
    struct epoll_event ev = {.events = EPOLLIN, .data.fd = sv[0]};
    epoll_ctl(ep, EPOLL_CTL_ADD, sv[0], &ev);

    write(sv[1], "bye", 3);
    close(sv[1]);                                // the client hangs up

    int wakeups = 0, eofs = 0;
    char buf[64];
    struct epoll_event out;
    while (wakeups < 1000 && epoll_wait(ep, &out, 1, 100) == 1) {
        wakeups++;
        ssize_t n = read(out.data.fd, buf, sizeof buf);
        if (n == 0) {
            eofs++;                              // BUG: EOF noticed, but the fd is neither closed nor removed
        }
    }
    printf("epoll_wait returned %d times; %d of them were the same end-of-file\n", wakeups, eofs);
    return 0;
}
`, realOnly: true,
      hint: 'In level-triggered mode, is a socket whose peer has closed still "readable"? What has to happen to stop epoll from reporting it?',
      rootCause: 'After the peer closes, read on the socket returns 0 every time, so the socket stays readable forever. In level-triggered mode epoll reports it on every call. The code counts the EOF but neither closes the fd nor removes it from the interest list, so the loop spins at full CPU speed (a busy loop).',
      fix: 'On read() == 0 (or a real error): `epoll_ctl(ep, EPOLL_CTL_DEL, fd, NULL); close(fd);` and free the connection\'s state. Closing the last fd to the socket removes it from epoll automatically, but removing it explicitly is clearer.',
    },
    quiz: [
      { q: 'The listening socket is reported readable. What should the handler do?', options: ['read() from it', 'accept() in a loop until EAGAIN, registering each new socket', 'close it', 'Call epoll_wait again immediately'], answer: 1, explain: 'Readable on a listening socket means connections are waiting. Each accept returns a new connected socket that must be made non-blocking and added to epoll.' },
      { q: 'A client socket\'s read returns 0. What does it mean, and what should the server do?', options: ['No data yet; try later', 'The client closed the connection; remove and close the socket', 'An error; restart the server', 'The buffer is full'], answer: 1, explain: '0 is end of file. "No data yet" is -1 with EAGAIN. Forgetting to close gives the busy loop of the debug program.' },
      { q: 'Why is a blocking call inside an event-loop handler a serious bug even if it only blocks for a short time?', options: ['It leaks memory', 'The single thread cannot serve any other client while it blocks', 'epoll removes the fd', 'It changes the port'], answer: 1, explain: 'All clients share the one thread. While it sleeps in one handler, every other ready event waits.' },
    ],
    practical: { task: 'Which epoll event flag does a server register to be told when a socket can accept more output after a partial write?', accept: ['epollout'], hint: 'IN is for reading...', explain: 'EPOLLOUT reports that the socket\'s send buffer has room. Register it only while you have pending output, and remove it when the buffer is drained.' },
  }),
];
