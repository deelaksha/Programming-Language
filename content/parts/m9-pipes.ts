import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 9, status: 'ready' });

// m9-pipes split into 2 one-idea lessons: the anonymous pipe and the named pipe (FIFO).
// Both programs are real. Output order is forced: only the reading parent prints, after the data has
// arrived; the FIFO is created in the current directory and unlinked at the end.
export const parts: Lesson[] = [
  L({
    id: 'm9-pipes.1', title: 'Anonymous pipe',
    summary: 'pipe() makes a one-way byte channel in the kernel. read returns 0 (end of file) only when every write end is closed.',
    prerequisites: ['m9-fork', 'm9-dup'],
    intro: [
      'A **pipe** is a small buffer inside the kernel with two ends, like a tube: bytes go in one end and come out the other in the same order. `pipe(p)` creates it and fills in two file descriptors, **p[0] / p[1]**: **p[0] is the read end, p[1] the write end**. A pipe is one-way; two-way traffic needs two pipes.',
      'A pipe has no name, so it connects **related** processes. Call `pipe` first, then `fork`, and both processes inherit both ends. Each one then closes the end it does not use. The shell builds `ls | wc -l` this way, with dup2 putting the ends on ls\'s stdout and wc\'s stdin.',
      'The rules. `read` on an empty pipe is **blocking**: it sleeps as long as some write end is still open, anywhere. That gives **EOF on a pipe**: when **every** write end is closed and the pipe is empty, `read` returns **0, end of file**. Writing to a pipe whose read ends are all closed raises **SIGPIPE / EPIPE**: the kernel sends the writer SIGPIPE, which ends it by default, and write fails with EPIPE. That is why `yes | head -1` stops: head exits, and yes dies of SIGPIPE. Writes of up to **PIPE_BUF** bytes stay in one piece.',
    ],
    terms: [
      { term: 'Pipe', meaning: 'A one-way, in-kernel byte buffer with a read end and a write end, created by pipe().' },
      { term: 'p[0] / p[1]', meaning: 'The read end and the write end from pipe(p). Like fd 0 (input) and fd 1 (output).' },
      { term: 'Blocking', meaning: 'A call that cannot complete yet puts the process to sleep until it can.' },
      { term: 'EOF on a pipe', meaning: 'read returns 0 only when the pipe is empty and no write end is open anywhere.' },
      { term: 'SIGPIPE / EPIPE', meaning: 'Writing to a pipe with no reader: the writer gets SIGPIPE (default: it ends) or, if it ignores that signal, the error EPIPE.' },
      { term: 'PIPE_BUF', meaning: 'Writes of up to PIPE_BUF bytes (4096 on Linux) are atomic: never mixed with other writers\' data.' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'pipe' }, caption: 'The "Pipe: EOF when the writers close" example: pipe, fork, each side closes the end it does not use, the data flows, and the last read returns 0. Then try "Pipe: forgotten write end", where the last read blocks forever. The readers/writers counters decide EOF.' },
    program: { realOnly: true, code: String.raw`#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) < 0) { perror("pipe"); return 1; }   // p[0] = read end, p[1] = write end
    pid_t pid = fork();
    if (pid == 0) {                       // child = writer
        close(p[0]);                      // the child never reads
        write(p[1], "first ", 6);
        write(p[1], "second", 6);
        close(p[1]);                      // last write end closed: the reader will see EOF
        _exit(0);
    }
    close(p[1]);                          // the parent never writes: close its copy too
    char buf[64];
    size_t total = 0;
    ssize_t n;
    while ((n = read(p[0], buf + total, sizeof buf - total)) > 0)   // sleeps until data or EOF
        total += (size_t)n;
    printf("parent read \"%.*s\" (%zu bytes); the last read returned %zd = EOF\n", (int)total, buf, total, n);
    close(p[0]);
    waitpid(pid, NULL, 0);
    return 0;
}
`, note: 'Runs for real. Only the parent prints, after its read loop has ended, so the output is always the same even though the two reads may return the bytes in one piece or two. The loop ends when read returns 0: that happens only because both write ends are closed, the child\'s (close, then _exit) and the parent\'s own copy (closed right after fork). In the System calls tab: pipe2, the child\'s two writes and the parent\'s reads.' },
    internals: [
      '**Buffer.** In Linux a pipe is a ring of page-sized buffers (16 pages by default, so 64 KiB) owned by an in-memory inode in the "pipefs" file system. Each end is a separate open file description.',
      '**Count.** The kernel counts readers and writers. read checks the writer count to decide between sleeping and returning 0. When the pipe is full, write sleeps until the reader makes room, which slows a fast writer down to the reader\'s speed.',
      '**Stream.** A pipe is a **byte stream**: it keeps the order of the bytes but not the boundaries between writes. Two writes of 6 bytes may come out as one read of 12. Writes of at most PIPE_BUF bytes (4096 on Linux) are **atomic**: if several processes write small messages to one pipe, each message stays in one piece, though a reader may receive two of them in one read.',
      '**stdio.** stdio adds its own layer. A program writing to a pipe with printf is fully buffered, so the reader sees nothing until the buffer fills, fflush is called or the writer exits. Details (optional): glibc\'s pipe() uses the pipe2 system call, and the two new descriptors are the lowest free numbers, usually 3 and 4 in a fresh program.',
    ],
    experiments: [
      'Example 1: `int p[2]; pipe(p); write(p[1], "hi", 2); char b[8]; ssize_t n = read(p[0], b, sizeof b);` in one process gives n = 2, and b holds "hi". The bytes went into the kernel and came back out, in order.',
      'Example 2: the writer calls `write(p[1], "ab", 2)` and then `write(p[1], "cd", 2)`. If both happen before the reader calls `read(p[0], b, 64)`, that one read returns 4 bytes, "abcd". A pipe does not keep the boundaries between writes.',
      'Example 3: `yes | head -1` prints one `y` and stops. head exits after one line, closing the only read end. yes\'s next write raises SIGPIPE, which ends yes.',
      'In the program, delete `close(p[1]);` in the parent. Why does the program now hang in the read loop?',
    ],
    debug: {
      brief: 'The child writes "ping", closes its write end and exits, but the parent never prints "parent saw end of file": it hangs in the loop.\n```\nint p[2];\npipe(p);\nif (fork() == 0) {\n    close(p[0]);\n    write(p[1], "ping", 4);\n    close(p[1]);\n    _exit(0);\n}\nchar buf[16];\nssize_t n;\nwhile ((n = read(p[0], buf, sizeof buf)) > 0)\n    printf("parent got %zd bytes\\n", n);\nprintf("parent saw end of file\\n");\n```',
      hint: 'read returns 0 only when no write end is open. Count the processes that still hold p[1] after the child exits.',
      rootCause: 'fork gave the parent its own copy of p[1], and the parent never closed it. When the child exits, one write end is still open, in the reader itself, so the kernel cannot report end of file and read sleeps forever.',
      fix: 'Add `close(p[1]);` in the parent right after fork, before the read loop.',
    },
    quiz: [
      { q: 'In pipe(p), which descriptor is the write end?', options: ['p[1]', 'p[0]', 'Both: a pipe is two-way', 'Neither: write uses the pipe\'s name'], answer: 0, explain: 'p[0] is the read end and p[1] the write end, like fd 0 for input and fd 1 for output.' },
      { q: 'The pipe is empty. The writer has closed its p[1], but the reader still has its own copy of p[1] open. What does read(p[0], ...) do?', options: ['Blocks', 'Returns 0 (end of file)', 'Returns -1 with EPIPE', 'Returns the last byte again'], answer: 0, explain: 'One write end is still open (the reader\'s), so more data could still arrive. read sleeps: the forgotten-close bug.' },
      { q: 'What happens to a process that writes to a pipe whose read ends are all closed, if it has not changed how SIGPIPE is handled?', options: ['It is ended by SIGPIPE', 'write returns 0', 'write blocks', 'The data is kept until a reader appears'], answer: 0, explain: 'The kernel sends SIGPIPE, whose default action ends the process. A process that ignores SIGPIPE gets -1 with errno EPIPE instead.' },
      { q: 'A writer calls write(p[1], "ab", 2) and then write(p[1], "cd", 2) before the reader runs. The reader calls read(p[0], buf, 64). What can it return?', options: ['4 bytes, "abcd"', 'Only "ab": one read per write', 'Only "cd": the newest data first', '-1, because two writes are waiting'], answer: 0, explain: 'A pipe is a byte stream with no message boundaries, so one read can take the bytes of both writes.' },
    ],
    practical: { task: 'In pipe(p), which index is the read end: 0 or 1?', accept: ['0', 'p[0]', 'zero'], hint: 'Think of stdin (0) and stdout (1).', explain: 'p[0] is the read end and p[1] the write end.' },
  }),

  L({
    id: 'm9-pipes.2', title: 'Named pipe',
    summary: 'mkfifo gives a pipe a name in the file system, so processes that did not share a pipe() call can open it.',
    prerequisites: ['m9-pipes.1'],
    intro: [
      'An anonymous pipe exists only as two file descriptors, so only processes that inherit them can use it. A **FIFO (named pipe)** is the same kind of kernel pipe with a **name in the file system**, created by **mkfifo(path, mode)**. Any process allowed to open the name can use it with the ordinary `open`, `read`, `write` and `close`.',
      'The name is only a meeting point, like a post box address. The data still goes through the kernel\'s pipe buffer and never touches the disk. `stat` reports size 0, **S_ISFIFO(mode)** is true for its mode, and `ls -l` shows the file type `p`. When nobody needs it any more, **unlink(path)** removes the name, like deleting a file.',
      'Opening a FIFO **waits for the other side**. `open(path, O_RDONLY)` sleeps until some process opens it for writing, and `open(path, O_WRONLY)` sleeps until a reader appears. After that it behaves like the pipe in m9-pipes.1: the reader gets end of file when every writer has closed it.',
    ],
    terms: [
      { term: 'FIFO (named pipe)', meaning: 'A pipe with a name in the file system, so unrelated processes can open it.' },
      { term: 'mkfifo(path, mode)', meaning: 'Creates a FIFO with the given name and permissions. On the command line: mkfifo name.' },
      { term: 'unlink(path)', meaning: 'Removes a name from the file system; for a FIFO, that deletes the meeting point.' },
      { term: 'S_ISFIFO(mode)', meaning: 'A macro that is true when a stat result describes a FIFO.' },
    ],
    program: { realOnly: true, code: String.raw`#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    const char *path = "m9-fifo";         // a name in the current directory
    unlink(path);                         // remove a leftover from an earlier run
    if (mkfifo(path, 0600) < 0) { perror("mkfifo"); return 1; }
    struct stat st; stat(path, &st);
    printf("%s is a FIFO: %s, size %ld\n", path, S_ISFIFO(st.st_mode) ? "yes" : "no", (long)st.st_size);
    fflush(stdout);                       // empty the stdio buffer before fork copies it
    pid_t pid = fork();
    if (pid == 0) {                       // child: the writer
        int w = open(path, O_WRONLY);     // sleeps until a reader opens the FIFO
        write(w, "hello via the FIFO", 18);
        close(w);
        _exit(0);
    }
    int r = open(path, O_RDONLY);         // sleeps until a writer opens the FIFO
    char buf[64];
    ssize_t n = read(r, buf, sizeof buf);
    printf("reader got %zd bytes: %.*s\n", n, (int)n, buf);
    close(r);
    waitpid(pid, NULL, 0);
    unlink(path);                         // remove the name; the FIFO is gone
    return 0;
}
`, note: 'Runs for real. The FIFO is created in the current directory and removed at the end. stat confirms it is a FIFO with size 0. The child and the parent never share a pipe() call: they meet through the name. Each open sleeps until the other side opens too, then the child writes and the parent reads. Only the parent prints, so the order is fixed. In the System calls tab, mkfifo appears as mknodat(..., S_IFIFO|0600).' },
    internals: [
      '**Create.** mkfifo creates a special inode in the directory, like a file but with type FIFO; glibc uses the mknodat system call with S_IFIFO.',
      '**Attach.** When the first process opens it, the kernel attaches the same kind of pipe buffer pipe() uses. That buffer exists only while the FIFO is open; the name stays until unlink.',
      '**Non-blocking open.** Opening for reading with `O_RDONLY | O_NONBLOCK` succeeds at once even without a writer. Opening for writing with `O_WRONLY | O_NONBLOCK` when there is no reader fails with `ENXIO` ("No such device or address").',
      '**Shell.** On the command line: `mkfifo f`, then `cat f &` in one shell and `echo hi > f` in another (or the same one). cat prints `hi` and ends, because echo\'s close was the last write end. `rm f` removes the name.',
    ],
    experiments: [
      'Example 1: `mkfifo("f", 0600);` then `stat("f", &st);` gives `S_ISFIFO(st.st_mode)` true and `st.st_size` 0. No data is stored in the file system.',
      'Example 2: `ls -l f` shows a line starting with `prw-------`. The first letter, p, is the file type: a named pipe.',
      'Example 3: `open("f", O_WRONLY | O_NONBLOCK)` with no reader returns -1 with errno ENXIO. `open("f", O_RDONLY | O_NONBLOCK)` returns a descriptor at once.',
      'In a terminal: `mkfifo f; cat f & echo hi > f; rm f`. Which command prints hi, and why does cat then end?',
    ],
    debug: {
      brief: 'A program creates a FIFO and wants to start a writer child, but it hangs before fork is ever reached.\n```\nmkfifo("m9-fifo", 0600);\nint r = open("m9-fifo", O_RDONLY);\nif (fork() == 0) {\n    int w = open("m9-fifo", O_WRONLY);\n    write(w, "hi", 2);\n    _exit(0);\n}\n```',
      hint: 'What does open(..., O_RDONLY) on a FIFO wait for?',
      rootCause: 'Opening a FIFO for reading sleeps until some process opens it for writing. The only writer would be the child, but the child is created after the open, so the open never returns.',
      fix: 'Fork first, then open in each process (as the program does), or open the read end with O_RDONLY | O_NONBLOCK.',
    },
    quiz: [
      { q: 'What can a named pipe do that an anonymous pipe cannot?', options: ['Connect processes that did not inherit it from a common pipe() call', 'Carry data in both directions', 'Keep the data on disk after a reboot', 'Keep the boundaries between writes'], answer: 0, explain: 'The name lets any process with permission open it. Like an anonymous pipe it is one-way, stores nothing on disk and is a byte stream.' },
      { q: 'A process calls open("f", O_RDONLY) on a FIFO that nobody has open. What happens?', options: ['open sleeps until a writer opens the FIFO', 'open returns at once and read returns 0', 'open fails with ENOENT', 'open creates a regular file'], answer: 0, explain: 'Opening a FIFO waits for the other side, unless O_NONBLOCK is given.' },
      { q: 'A writer has written 18 bytes into a FIFO that is still open. What size does stat report for the FIFO?', options: ['0', '18', '4096', '65536'], answer: 0, explain: 'The data is in the kernel\'s pipe buffer, not in the file. A FIFO\'s size is always 0.' },
      { q: 'Which call removes a FIFO\'s name when you are done?', options: ['unlink', 'close', 'rmfifo', 'shutdown'], answer: 0, explain: 'unlink removes a name from the file system, as for any file. close only closes one descriptor.' },
    ],
    practical: { task: 'In the output of ls -l, which letter starts the line for a named pipe?', accept: ['p'], hint: 'd is a directory, - a regular file.', explain: 'p marks a FIFO (named pipe), for example prw------- for mode 0600.' },
  }),
];
