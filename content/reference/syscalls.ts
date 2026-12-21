import type { RefEntry } from './types';

// Linux system calls on x86-64. Every entry shows the glibc wrapper, the raw syscall number and how the
// call reaches the kernel: number in rax, arguments in rdi rsi rdx r10 r8 r9, the `syscall` instruction,
// result in rax (a value in -4095..-1 is -errno, which glibc turns into -1 and sets errno).

export const ENTRIES: RefEntry[] = [
  // ───────────────────────────── Files and I/O ─────────────────────────────
  {
    id: 'sys-open',
    name: 'open',
    cat: 'syscall',
    group: 'Files and I/O',
    header: '<fcntl.h>',
    syntax: 'int open(const char *path, int flags, ... /* mode_t mode */);\nint openat(int dirfd, const char *path, int flags, ... /* mode_t mode */);',
    summary: 'Opens (and optionally creates) a file and returns the lowest free file descriptor that refers to it.',
    explain: [
      '`open` asks the kernel to look up `path`, check permissions, and create an **open file description** (a `struct file` holding the current offset, the access mode and status flags such as `O_APPEND`). The kernel then stores a pointer to it in the lowest unused slot of the process\'s **file descriptor table** and returns that index: 0, 1 and 2 are normally taken by stdin, stdout and stderr, so the first file a fresh program opens is usually descriptor 3.',
      '`flags` must contain exactly one of `O_RDONLY`, `O_WRONLY` or `O_RDWR`, ORed with options: `O_CREAT` (create if missing; then the third argument `mode`, e.g. `0644`, is required and is masked by the umask), `O_TRUNC` (empty an existing file), `O_EXCL` (with `O_CREAT`: fail with `EEXIST` if it exists — the race-free way to create a lock file), `O_APPEND` (every write goes to the end), `O_NONBLOCK` and `O_CLOEXEC` (close this descriptor automatically on `execve`).',
      'On x86-64 the old `open` system call is number **2**, but modern glibc implements `open()` with **`openat` (257)** and `dirfd = AT_FDCWD`. The wrapper puts the number in `rax`, `dirfd`/`path`/`flags`/`mode` in `rdi`/`rsi`/`rdx`/`r10` and executes `syscall`. `openat` with a real directory descriptor resolves relative paths against that directory instead of the current working directory, which avoids races when the cwd changes.',
      '```\nmov  eax, 257          ; __NR_openat\nmov  edi, -100         ; AT_FDCWD\nlea  rsi, [path]\nmov  edx, 0x241        ; O_WRONLY|O_CREAT|O_TRUNC\nmov  r10d, 0644o\nsyscall                ; rax = fd or -errno\n```',
    ],
    examples: [
      {
        title: 'Create, write, reopen and read a file',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int fd = open("demo.txt", O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
    if (fd == -1) { perror("open"); return 1; }
    ssize_t n = write(fd, "hello\\n", 6);
    close(fd);
    if (n != 6) return 1;

    fd = open("demo.txt", O_RDONLY | O_CLOEXEC);
    if (fd == -1) { perror("open"); return 1; }
    char buf[16];
    n = read(fd, buf, sizeof buf);
    close(fd);
    if (n < 0) return 1;
    printf("read %zd bytes: %.*s", n, (int)n, buf);
    unlink("demo.txt");
    return 0;
}
`,
        output: 'read 6 bytes: hello\n',
        note: 'The mode 0644 only matters when O_CREAT actually creates the file; O_CLOEXEC keeps the descriptor from leaking into programs started with exec.',
      },
      {
        title: 'Errors: ENOENT and EEXIST',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    int fd = open("missing.txt", O_RDONLY);
    if (fd == -1) printf("open missing: %s (ENOENT=%d)\\n", strerror(errno), errno == ENOENT);

    fd = open("lock", O_WRONLY | O_CREAT | O_EXCL, 0600);
    if (fd == -1) return 1;
    int again = open("lock", O_WRONLY | O_CREAT | O_EXCL, 0600);
    if (again == -1 && errno == EEXIST) printf("second O_EXCL create: EEXIST\\n");
    close(fd);
    unlink("lock");
    return 0;
}
`,
        output: 'open missing: No such file or directory (ENOENT=1)\nsecond O_EXCL create: EEXIST\n',
      },
      {
        title: 'O_APPEND: every write goes to the current end',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

static void two_writers(int extra) {
    int a = open("log.txt", O_WRONLY | O_CREAT | O_TRUNC | extra, 0644);
    int b = open("log.txt", O_WRONLY | extra);
    if (a == -1 || b == -1) return;
    if (write(a, "AAAA\\n", 5) != 5 || write(b, "BB\\n", 3) != 3) return;
    close(a);
    close(b);
    char buf[16];
    int fd = open("log.txt", O_RDONLY);
    ssize_t n = fd == -1 ? -1 : read(fd, buf, sizeof buf);
    if (fd != -1) close(fd);
    if (n >= 0) printf("%s:\\n%.*s", extra ? "O_APPEND" : "no O_APPEND", (int)n, buf);
}

int main(void) {
    two_writers(0);
    two_writers(O_APPEND);
    unlink("log.txt");
    return 0;
}
`,
        output: 'no O_APPEND:\nBB\nA\nO_APPEND:\nAAAA\nBB\n',
        note: 'Two descriptors from two open calls have separate offsets. Without O_APPEND the second writer overwrites from offset 0; with it, each write first moves to the end of the file.',
      },
    ],
    behavior: [
      'Returns the lowest-numbered unused descriptor (a non-negative int) on success, -1 with errno set on failure.',
      'Common errno values: ENOENT (a path component does not exist), EACCES (permission denied), EEXIST (O_CREAT|O_EXCL and the file exists), EISDIR (opened a directory for writing), EMFILE (process descriptor limit, see ulimit -n), ENFILE (system-wide limit), EINTR (interrupted while opening a FIFO or slow device).',
      'x86-64: open is syscall 2, openat is 257; glibc\'s open() calls openat(AT_FDCWD, ...). The kernel returns -errno in rax and glibc converts it to -1 plus errno.',
      'The open file description (offset, flags) is shared by descriptors created with dup/dup2 and by the child after fork; two separate open() calls on the same file get independent offsets.',
      'The new descriptor is not close-on-exec unless O_CLOEXEC is given; setting FD_CLOEXEC later with fcntl leaves a window in which another thread can fork and exec.',
    ],
    mistakes: [
      'Using O_CREAT without the mode argument: the kernel reads whatever garbage is in r10 as the permission bits. Always pass a mode such as 0644 when O_CREAT (or O_TMPFILE) is present.',
      'Writing open("f", O_WRONLY | O_CREAT) and expecting the old content to vanish: without O_TRUNC the file keeps its old bytes past what you write. Add O_TRUNC, or O_APPEND to add to the end.',
      'Checking `if (fd)` or `if (fd > 0)` for success: 0 is a valid descriptor (e.g. after close(0)). Test `fd == -1` (or `fd < 0`).',
      'Leaking descriptors on error paths until open fails with EMFILE: close every descriptor you open, and use O_CLOEXEC so children started with exec do not inherit them.',
    ],
    related: ['sys-read', 'sys-write', 'sys-close', 'sys-lseek', 'sys-dup2', 'sys-unlink', 'sys-stat'],
    lessons: ['m9-fileio', 'm8-vfs', 'm8-syscall'],
    aliases: ['openat', 'file descriptor', 'O_CREAT', 'O_CLOEXEC', 'O_TRUNC', 'O_APPEND', 'O_EXCL', 'creat', 'AT_FDCWD', 'syscall'],
  },
  {
    id: 'sys-read',
    name: 'read',
    cat: 'syscall',
    group: 'Files and I/O',
    header: '<unistd.h>',
    syntax: 'ssize_t read(int fd, void *buf, size_t count);',
    summary: 'Copies up to count bytes from the file, pipe, socket or device behind fd into buf and advances the file offset.',
    explain: [
      '`read` is system call **0** on x86-64: `rax = 0`, `rdi = fd`, `rsi = buf`, `rdx = count`, then `syscall`. The kernel looks up `fd` in the descriptor table, calls the file\'s `read` (or `read_iter`) operation and returns the number of bytes copied. For a regular file the data comes from the **page cache**: if the pages are not cached yet the kernel starts disk I/O and sleeps, then copies the bytes to your buffer with `copy_to_user` and advances the offset in the open file description.',
      'A return value smaller than `count` is **not an error**. It is a **short read**: the file had fewer bytes left, a pipe or socket had only that much data available, a terminal delivered one line, or a signal arrived after some data was copied. A return of **0 means end of file** (or, for a pipe/socket, that every writer has closed its end). Code that needs exactly N bytes must loop.',
      'On a descriptor with no data, `read` **blocks** until data arrives, unless the descriptor is non-blocking (`O_NONBLOCK`), in which case it fails with `EAGAIN` (same value as `EWOULDBLOCK`). A blocked read that is interrupted by a signal handler before transferring anything fails with `EINTR`, unless the handler was installed with `SA_RESTART`.',
    ],
    examples: [
      {
        title: 'Short reads and end of file',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int fd = open("ten.txt", O_RDWR | O_CREAT | O_TRUNC, 0644);
    if (fd == -1 || write(fd, "abcdefghij", 10) != 10) return 1;
    lseek(fd, 0, SEEK_SET);

    char buf[4];
    ssize_t n;
    while ((n = read(fd, buf, sizeof buf)) > 0)
        printf("read %zd: %.*s\\n", n, (int)n, buf);
    if (n == 0) printf("EOF\\n");
    close(fd);
    unlink("ten.txt");
    return 0;
}
`,
        output: 'read 4: abcd\nread 4: efgh\nread 2: ij\nEOF\n',
        note: 'The third read asked for 4 bytes and got 2: a short read. Only 0 means end of file.',
      },
      {
        title: 'Read exactly n bytes, retrying on EINTR',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <unistd.h>

static ssize_t read_full(int fd, void *buf, size_t n) {
    size_t done = 0;
    while (done < n) {
        ssize_t r = read(fd, (char *)buf + done, n - done);
        if (r == -1) {
            if (errno == EINTR) continue;
            return -1;
        }
        if (r == 0) break;              /* EOF: return what we have */
        done += (size_t)r;
    }
    return (ssize_t)done;
}

int main(void) {
    int p[2];
    if (pipe(p) == -1) return 1;
    if (write(p[1], "12", 2) != 2 || write(p[1], "345", 3) != 3) return 1;
    close(p[1]);
    char buf[8];
    ssize_t n = read_full(p[0], buf, sizeof buf);
    printf("got %zd bytes: %.*s\\n", n, (int)n, buf);
    return 0;
}
`,
        output: 'got 5 bytes: 12345\n',
      },
      {
        title: 'Count lines on stdin, one chunk at a time',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    char buf[8];
    long lines = 0, bytes = 0;
    for (;;) {
        ssize_t n = read(STDIN_FILENO, buf, sizeof buf);
        if (n == -1 && errno == EINTR) continue;
        if (n == -1) { perror("read"); return 1; }
        if (n == 0) break;                      /* end of input */
        bytes += n;
        for (ssize_t i = 0; i < n; i++) lines += buf[i] == '\\n';
    }
    printf("%ld lines, %ld bytes\\n", lines, bytes);
    return 0;
}
`,
        output: '3 lines, 34 bytes\n',
        stdin: 'first line\nsecond\nthird line here\n',
        note: 'The 8-byte buffer is smaller than a line, so lines span reads and each read may return fewer bytes than asked. read returns 0 only at end of input.',
      },
    ],
    behavior: [
      'Returns the number of bytes read (0 at end of file), or -1 with errno set. The return type ssize_t is signed so that -1 fits.',
      'errno: EINTR (signal before any data), EAGAIN/EWOULDBLOCK (non-blocking and no data), EBADF (fd not open for reading), EFAULT (buf points outside your address space), EISDIR (fd is a directory), EIO (low-level I/O error).',
      'Pipes and sockets return whatever is available, possibly fewer bytes than requested; regular files return short counts only at end of file or on a signal.',
      'Reading from a pipe whose write ends are all closed returns 0 once the buffer is empty; this is how a reader learns the writer is done.',
      'count larger than SSIZE_MAX is implementation-defined; Linux transfers at most 0x7ffff000 bytes per call.',
    ],
    mistakes: [
      'Assuming one read returns a whole message or a whole line from a socket or pipe: TCP is a byte stream. Loop until you have the length you need, or frame messages (length prefix or delimiter).',
      'Treating the buffer as a C string after read: read does not add a terminating \\0. Reserve one byte and write buf[n] = \'\\0\', or print with "%.*s".',
      'Storing the result in an unsigned size_t and testing `< 0`: the -1 becomes SIZE_MAX. Keep it in ssize_t.',
      'Looping `while (read(...) != 0)` without checking -1: an error makes an infinite loop. Handle r == -1 (retry only on EINTR, or wait with poll on EAGAIN).',
    ],
    related: ['sys-write', 'sys-open', 'sys-close', 'sys-lseek', 'sys-pipe', 'sys-recv', 'sys-poll'],
    lessons: ['m9-fileio', 'm8-vfs', 'm9-nonblock', 'm12-uaccess'],
    aliases: ['short read', 'EOF', 'EINTR', 'EAGAIN', 'page cache', 'copy_to_user', 'file descriptor', 'syscall'],
  },
  {
    id: 'sys-write',
    name: 'write',
    cat: 'syscall',
    group: 'Files and I/O',
    header: '<unistd.h>',
    syntax: 'ssize_t write(int fd, const void *buf, size_t count);',
    summary: 'Copies up to count bytes from buf to the file, pipe, socket or device behind fd and returns how many were accepted.',
    explain: [
      '`write` is system call **1**: `rax = 1`, `rdi = fd`, `rsi = buf`, `rdx = count`, `syscall`. For a regular file the kernel copies your bytes into the **page cache** with `copy_from_user`, marks the pages dirty and returns; the data reaches the disk later (writeback) unless you call `fsync` or opened with `O_SYNC`. A successful return therefore means "the kernel has it", not "it is on disk".',
      'Like `read`, `write` may transfer fewer bytes than asked: a **short write** happens on pipes and sockets when the buffer fills on a non-blocking descriptor, when a signal interrupts a large blocking write after some bytes were sent, or when the disk fills. Robust code loops until everything is written.',
      '`write` is unbuffered: each call is a full kernel round trip. `printf` and `fputs` collect output in a user-space `FILE` buffer and call `write` only when the buffer fills, at a newline on a terminal, or on `fflush`. Mixing `write(1, ...)` with `printf` on the same stream can therefore reorder output unless you `fflush(stdout)` first.',
      'With `O_APPEND` the kernel moves the offset to the end of the file and writes in one atomic step, so several processes appending to one log file do not overwrite each other. Writes of at most `PIPE_BUF` (4096 on Linux) bytes to a pipe are atomic: they are never interleaved with other writers.',
    ],
    examples: [
      {
        title: 'A write_all loop',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <string.h>
#include <unistd.h>

static int write_all(int fd, const void *buf, size_t n) {
    const char *p = buf;
    while (n > 0) {
        ssize_t w = write(fd, p, n);
        if (w == -1) {
            if (errno == EINTR) continue;
            return -1;
        }
        p += w;
        n -= (size_t)w;
    }
    return 0;
}

int main(void) {
    const char *msg = "written with write(2)\\n";
    if (write_all(STDOUT_FILENO, msg, strlen(msg)) == -1) return 1;
    return 0;
}
`,
        output: 'written with write(2)\n',
      },
      {
        title: 'Writing to a pipe with no reader: EPIPE',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    signal(SIGPIPE, SIG_IGN);       /* otherwise SIGPIPE kills the process */
    int p[2];
    if (pipe(p) == -1) return 1;
    close(p[0]);                    /* no reader left */
    ssize_t w = write(p[1], "x", 1);
    if (w == -1) printf("write: %s\\n", strerror(errno));
    return 0;
}
`,
        output: 'write: Broken pipe\n',
      },
      {
        title: 'Write straight to standard output',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    const char *msg = "hello from write\\n";
    ssize_t n = write(STDOUT_FILENO, msg, strlen(msg));
    if (n == -1) { perror("write"); return 1; }
    printf("printf after write (%zd bytes)\\n", n);
    fflush(stdout);
    if (write(STDOUT_FILENO, "last\\n", 5) != 5) return 1;
    return 0;
}
`,
        output: 'hello from write\nprintf after write (17 bytes)\nlast\n',
        note: 'write bypasses stdio buffering; mixing it with printf on the same descriptor needs an fflush first or the order changes.',
      },
    ],
    behavior: [
      'Returns the number of bytes written (may be less than count), or -1 with errno set. write with count 0 on a regular file returns 0 and does nothing.',
      'errno: EINTR, EAGAIN (non-blocking and the pipe/socket buffer is full), EBADF, EFAULT, EPIPE (pipe or socket with no reader; SIGPIPE is sent first and kills the process by default), ENOSPC (disk full), EFBIG (file too large), EDQUOT.',
      'Data written to a regular file is visible to other readers immediately (through the page cache) but survives a crash only after fsync/fdatasync.',
      'O_APPEND writes are atomic with respect to the offset; pipe writes of up to PIPE_BUF (4096) bytes are atomic.',
      'glibc declares write with warn_unused_result in fortified builds: ignoring the return value is both a warning and a real bug.',
    ],
    mistakes: [
      'Calling write once and assuming everything was sent: on sockets and pipes it may be short. Loop until all bytes are written, as in write_all.',
      'Writing strlen(s) + 1 bytes and sending the \\0 terminator into a text file or protocol by accident: decide whether the terminator belongs to the data; normally write strlen(s).',
      'Mixing printf and write on stdout and getting the lines in the wrong order: call fflush(stdout) before switching to write, or use only one of them.',
      'Dying silently from SIGPIPE when the peer closes a socket: ignore SIGPIPE (signal(SIGPIPE, SIG_IGN)) or use send(..., MSG_NOSIGNAL) and handle EPIPE.',
    ],
    related: ['sys-read', 'sys-open', 'sys-close', 'sys-send', 'sys-pipe', 'sys-dup2'],
    lessons: ['m9-fileio', 'm8-vfs', 'm9-pipes', 'm12-uaccess'],
    aliases: ['short write', 'write_all', 'EPIPE', 'SIGPIPE', 'fsync', 'O_APPEND', 'PIPE_BUF', 'copy_from_user', 'syscall'],
  },
  {
    id: 'sys-close',
    name: 'close',
    cat: 'syscall',
    group: 'Files and I/O',
    header: '<unistd.h>',
    syntax: 'int close(int fd);',
    summary: 'Removes fd from the descriptor table and releases the open file description when no other descriptor refers to it.',
    explain: [
      '`close` is system call **3** (`rax = 3`, `rdi = fd`). The kernel clears the slot in the process\'s descriptor table and drops one reference to the open file description. Only when the **last** reference disappears (no other descriptor from `dup`, no forked child still holding it) is the file really released: a pipe\'s write side signals EOF to readers, a TCP socket sends FIN, and record locks held by the process on that file are dropped.',
      'The freed number becomes available immediately and the next `open`, `socket` or `pipe` will reuse it (lowest free number wins). That is why closing a descriptor twice is dangerous in a threaded program: the second `close` may close a file that another thread just opened.',
      'Linux always frees the descriptor, even if `close` returns -1. An error from `close` (for example `EIO` on NFS) reports a failure of earlier delayed writes; it must not be followed by a retry. `EINTR` is also possible but the descriptor is already gone.',
    ],
    examples: [
      {
        title: 'Closing twice gives EBADF',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) == -1) return 1;
    printf("first close: %d\\n", close(p[0]));
    if (close(p[0]) == -1) printf("second close: %s\\n", strerror(errno));
    close(p[1]);
    return 0;
}
`,
        output: 'first close: 0\nsecond close: Bad file descriptor\n',
      },
      {
        title: 'Closing the write end gives the reader EOF',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) == -1) return 1;
    if (write(p[1], "hi", 2) != 2) return 1;
    close(p[1]);                 /* last write end: reader will see EOF */
    char buf[8];
    ssize_t a = read(p[0], buf, sizeof buf);
    ssize_t b = read(p[0], buf, sizeof buf);
    printf("first read %zd, second read %zd (EOF)\\n", a, b);
    close(p[0]);
    return 0;
}
`,
        output: 'first read 2, second read 0 (EOF)\n',
      },
      {
        title: 'Closing frees the number for reuse',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int a = open("a.txt", O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (a == -1) return 1;
    if (close(a) == -1) { perror("close"); return 1; }
    printf("close returned 0\\n");
    int b = open("b.txt", O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (b == -1) return 1;
    printf("new open reused the number: %s\\n", b == a ? "yes" : "no");
    close(b);
    unlink("a.txt");
    unlink("b.txt");
    return 0;
}
`,
        output: 'close returned 0\nnew open reused the number: yes\n',
        note: 'open always returns the lowest free descriptor, so after close the next open gets the same number back. Using a closed descriptor in a long-running program can therefore hit an unrelated file.',
      },
    ],
    behavior: [
      'Returns 0 on success, -1 with errno set on failure: EBADF (not an open descriptor), EINTR, EIO, ENOSPC/EDQUOT (NFS reports deferred write errors here).',
      'On Linux the descriptor is released even when close fails; never call close again on the same number.',
      'The underlying file stays open while any other descriptor (dup, fork, SCM_RIGHTS) refers to the same open file description.',
      'All descriptors are closed automatically when the process exits; O_CLOEXEC descriptors are closed on a successful execve.',
      'close does not flush stdio buffers: use fclose for a FILE *, not close(fileno(fp)).',
    ],
    mistakes: [
      'Forgetting to close the unused ends of a pipe after fork: the reader never sees EOF because its own copy of the write end is still open. Close every end a process does not use.',
      'Closing a descriptor twice (e.g. in a cleanup path and again in the caller): the number may already belong to another file. Set the variable to -1 after closing and check before closing.',
      'Retrying close after EINTR: on Linux the descriptor is already freed, so the retry can close an unrelated file. Never retry close.',
    ],
    related: ['sys-open', 'sys-read', 'sys-write', 'sys-dup2', 'sys-pipe', 'sys-fork'],
    lessons: ['m9-fileio', 'm8-vfs', 'm9-pipes'],
    aliases: ['file descriptor', 'EBADF', 'fclose', 'leak', 'close-on-exec', 'syscall'],
  },
  {
    id: 'sys-lseek',
    name: 'lseek',
    cat: 'syscall',
    group: 'Files and I/O',
    header: '<unistd.h>',
    syntax: 'off_t lseek(int fd, off_t offset, int whence);',
    summary: 'Moves the file offset stored in the open file description and returns the new offset from the start of the file.',
    explain: [
      '`lseek` is system call **8** (`rdi = fd`, `rsi = offset`, `rdx = whence`). It does no I/O at all: it only changes the position in the open file description where the next `read` or `write` will start. `whence` is `SEEK_SET` (from the start), `SEEK_CUR` (relative to the current position) or `SEEK_END` (relative to the end), so `lseek(fd, 0, SEEK_END)` returns the file size and `lseek(fd, 0, SEEK_CUR)` returns the current position.',
      'Seeking past the end is allowed. A later `write` there creates a **hole**: the gap reads back as zero bytes but occupies no disk blocks (a sparse file). Linux also supports `SEEK_DATA` and `SEEK_HOLE` to find them.',
      'Because the offset lives in the open file description, it is **shared** by descriptors created with `dup`/`dup2` and by parent and child after `fork`: if one moves it, the other sees the change. Pipes, sockets and terminals have no position and `lseek` fails with `ESPIPE`. For positioned I/O that does not touch the shared offset (safe between threads) use `pread`/`pwrite`.',
    ],
    examples: [
      {
        title: 'File size, random access and the shared offset after dup',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int fd = open("digits.txt", O_RDWR | O_CREAT | O_TRUNC, 0644);
    if (fd == -1 || write(fd, "0123456789", 10) != 10) return 1;
    printf("size: %lld\\n", (long long)lseek(fd, 0, SEEK_END));

    lseek(fd, 3, SEEK_SET);
    char buf[3];
    if (read(fd, buf, 3) != 3) return 1;
    printf("at 3: %.3s\\n", buf);

    int copy = dup(fd);           /* same open file description */
    printf("offset seen through dup: %lld\\n", (long long)lseek(copy, 0, SEEK_CUR));
    close(copy);
    close(fd);
    unlink("digits.txt");
    return 0;
}
`,
        output: 'size: 10\nat 3: 345\noffset seen through dup: 6\n',
      },
      {
        title: 'Pipes cannot seek: ESPIPE',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) == -1) return 1;
    if (lseek(p[0], 0, SEEK_SET) == (off_t)-1) printf("lseek on pipe: %s\\n", strerror(errno));
    close(p[0]);
    close(p[1]);
    return 0;
}
`,
        output: 'lseek on pipe: Illegal seek\n',
      },
      {
        title: 'Seeking past the end leaves a hole of zeros',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int fd = open("sparse.bin", O_RDWR | O_CREAT | O_TRUNC, 0644);
    if (fd == -1) return 1;
    if (lseek(fd, 1000, SEEK_SET) == -1 || write(fd, "X", 1) != 1) return 1;
    off_t size = lseek(fd, 0, SEEK_END);
    char buf[4];
    if (pread(fd, buf, sizeof buf, 500) != (ssize_t)sizeof buf) return 1;
    printf("size: %lld\\n", (long long)size);
    printf("bytes at 500: %d %d %d %d\\n", buf[0], buf[1], buf[2], buf[3]);
    close(fd);
    unlink("sparse.bin");
    return 0;
}
`,
        output: 'size: 1001\nbytes at 500: 0 0 0 0\n',
        note: 'The file size becomes 1001 although only 1 byte was written; reading the gap returns zero bytes that the file system does not have to store.',
      },
    ],
    behavior: [
      'Returns the resulting offset measured in bytes from the start of the file, or (off_t)-1 with errno set.',
      'errno: EBADF, EINVAL (bad whence or the resulting offset would be negative), ESPIPE (pipe, socket or FIFO), EOVERFLOW (offset does not fit in off_t).',
      'off_t is 64-bit on x86-64, so large files need no special handling; on 32-bit builds define _FILE_OFFSET_BITS=64.',
      'Seeking beyond the end and writing creates a sparse hole that reads as zeros.',
      'With O_APPEND every write moves to the end regardless of earlier lseek calls.',
    ],
    mistakes: [
      'Writing a file and then reading it through the same descriptor without seeking back: the offset is at the end, so read returns 0. Call lseek(fd, 0, SEEK_SET) first.',
      'Storing the result in an int: files over 2 GiB overflow. Use off_t (and print it with a cast to long long).',
      'Using lseek + read from several threads on one descriptor: the shared offset races. Use pread/pwrite with an explicit offset.',
    ],
    related: ['sys-read', 'sys-write', 'sys-open', 'sys-stat', 'sys-dup2'],
    lessons: ['m9-fileio', 'm8-vfs'],
    aliases: ['SEEK_SET', 'SEEK_CUR', 'SEEK_END', 'file offset', 'ESPIPE', 'pread', 'pwrite', 'sparse file', 'syscall'],
  },
  {
    id: 'sys-stat',
    name: 'stat',
    cat: 'syscall',
    group: 'Files and I/O',
    header: '<sys/stat.h>',
    syntax: 'int stat(const char *path, struct stat *st);\nint fstat(int fd, struct stat *st);\nint lstat(const char *path, struct stat *st);',
    summary: 'Fills a struct stat with a file\'s metadata (type, permissions, size, owner, link count, timestamps) from its inode.',
    explain: [
      '`stat` looks up a path and copies the inode\'s metadata into your `struct stat`; `fstat` does the same for an already open descriptor and `lstat` does not follow a final symbolic link. The useful fields are `st_mode` (file type and permission bits), `st_size` (bytes), `st_nlink` (hard link count), `st_uid`/`st_gid`, `st_ino`/`st_dev` (identify the file uniquely), `st_blocks` (512-byte units actually allocated) and the timestamps `st_atim`, `st_mtim`, `st_ctim`.',
      'Test the type with the macros `S_ISREG`, `S_ISDIR`, `S_ISLNK`, `S_ISFIFO`, `S_ISSOCK`, `S_ISCHR`, `S_ISBLK` applied to `st_mode`; the permission bits are `st_mode & 07777`.',
      'x86-64 numbers: `stat` **4**, `fstat` **5**, `lstat` **6**, `newfstatat` **262**. Recent glibc implements all three wrappers with `newfstatat` (`fstat(fd)` becomes `newfstatat(fd, "", st, AT_EMPTY_PATH)`), which is what you will see in `strace`. The `statx` syscall (332) returns even more fields, such as the birth time.',
    ],
    examples: [
      {
        title: 'stat a file, fstat a pipe',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <sys/stat.h>
#include <unistd.h>

int main(void) {
    int fd = open("five.txt", O_WRONLY | O_CREAT | O_TRUNC, 0640);
    if (fd == -1 || write(fd, "12345", 5) != 5) return 1;
    close(fd);

    struct stat st;
    if (stat("five.txt", &st) == -1) return 1;
    printf("regular: %d, size: %lld, links: %lu\\n",
           S_ISREG(st.st_mode) != 0, (long long)st.st_size, (unsigned long)st.st_nlink);

    int p[2];
    if (pipe(p) == -1 || fstat(p[0], &st) == -1) return 1;
    printf("pipe is a FIFO: %d\\n", S_ISFIFO(st.st_mode) != 0);
    close(p[0]);
    close(p[1]);
    unlink("five.txt");
    return 0;
}
`,
        output: 'regular: 1, size: 5, links: 1\npipe is a FIFO: 1\n',
      },
      {
        title: 'Is it a file or a directory, and how big?',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/stat.h>
#include <unistd.h>

static void describe(const char *path) {
    struct stat st;
    if (stat(path, &st) == -1) { printf("%-8s missing\\n", path); return; }
    if (S_ISDIR(st.st_mode)) printf("%-8s directory\\n", path);
    else if (S_ISREG(st.st_mode)) printf("%-8s file, %lld bytes\\n", path, (long long)st.st_size);
}

int main(void) {
    FILE *f = fopen("data.txt", "w");
    if (!f || fputs("0123456789", f) == EOF || fclose(f) == EOF) return 1;
    describe("data.txt");
    describe(".");
    describe("nope");
    unlink("data.txt");
    return 0;
}
`,
        output: 'data.txt file, 10 bytes\n.        directory\nnope     missing\n',
        note: 'Check the type with the S_IS* macros before treating a path as a file; st_size is in bytes.',
      },
      {
        title: 'lstat sees the link, stat follows it',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/stat.h>
#include <unistd.h>

int main(void) {
    FILE *f = fopen("target.txt", "w");
    if (!f || fputs("hello", f) == EOF || fclose(f) == EOF) return 1;
    if (symlink("target.txt", "link") == -1) { perror("symlink"); return 1; }
    struct stat s, l;
    if (stat("link", &s) == -1 || lstat("link", &l) == -1) return 1;
    printf("stat : regular=%d size=%lld\\n", S_ISREG(s.st_mode) != 0, (long long)s.st_size);
    printf("lstat: symlink=%d size=%lld\\n", S_ISLNK(l.st_mode) != 0, (long long)l.st_size);
    unlink("link");
    unlink("target.txt");
    return 0;
}
`,
        output: 'stat : regular=1 size=5\nlstat: symlink=1 size=10\n',
        note: 'A symbolic link is a small file holding a path; lstat reports the link itself (its size is the length of "target.txt"), stat reports the file it points to.',
      },
    ],
    behavior: [
      'Returns 0 on success, -1 with errno set: ENOENT, ENOTDIR (a path prefix is not a directory), EACCES (no search permission on a directory in the path), ELOOP (too many symlinks), EBADF (fstat), EFAULT.',
      'You need no permission on the file itself, only search (x) permission on every directory in the path.',
      'st_size is the logical size; st_blocks * 512 is the space actually allocated (smaller for sparse files, 0 for many /proc files whose size reads as 0).',
      'glibc implements stat/fstat/lstat with newfstatat (262) on current versions; the original syscalls 4, 5 and 6 still exist.',
    ],
    mistakes: [
      'Calling stat to check a file exists and then opening it: the file can change in between (TOCTOU race). Open it first and use fstat on the descriptor.',
      'Comparing st_mode == S_IFDIR: st_mode also contains permission bits. Use S_ISDIR(st.st_mode).',
      'Using stat on a symlink when you want the link itself: stat follows it. Use lstat.',
    ],
    related: ['sys-open', 'sys-lseek', 'sys-unlink'],
    lessons: ['m8-vfs', 'm9-fileio', 'm8-perms'],
    aliases: ['fstat', 'lstat', 'statx', 'newfstatat', 'inode', 'st_size', 'st_mode', 'S_ISREG', 'S_ISDIR', 'file size', 'syscall'],
  },
  {
    id: 'sys-dup2',
    name: 'dup2',
    cat: 'syscall',
    group: 'Files and I/O',
    header: '<unistd.h>',
    syntax: 'int dup(int oldfd);\nint dup2(int oldfd, int newfd);\nint dup3(int oldfd, int newfd, int flags);',
    summary: 'Makes a second descriptor that refers to the same open file description; dup2 chooses the number, closing it first if needed.',
    explain: [
      '`dup(oldfd)` (syscall **32**) copies the pointer in slot `oldfd` of the descriptor table into the lowest free slot. `dup2(oldfd, newfd)` (syscall **33**) puts it in slot `newfd`, silently closing whatever was there, as one atomic step. Both descriptors then share **one open file description**: the same offset, the same status flags (`O_APPEND`, `O_NONBLOCK`). Only the close-on-exec flag is per descriptor, and the copy starts with it cleared; `dup3(old, new, O_CLOEXEC)` (292) sets it.',
      'This is how shells implement redirection. For `cmd > out.txt` the shell forks, the child opens `out.txt`, calls `dup2(fd, 1)` so that descriptor 1 now means the file, closes the original `fd`, and calls `execve`. The program just writes to stdout and never knows. For `a | b` the child for `a` does `dup2(pipe_write, 1)` and the child for `b` does `dup2(pipe_read, 0)`.',
      'To redirect temporarily inside one program, save the original first with `saved = dup(1)`, redirect, and restore with `dup2(saved, 1)`. Remember that `printf` buffers in user space: `fflush(stdout)` before each switch, or buffered text will land on the wrong side.',
    ],
    examples: [
      {
        title: 'Redirect stdout to a file and back',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    fflush(stdout);
    int saved = dup(STDOUT_FILENO);
    int fd = open("out.txt", O_RDWR | O_CREAT | O_TRUNC, 0644);
    if (saved == -1 || fd == -1) return 1;

    dup2(fd, STDOUT_FILENO);         /* 1 now refers to out.txt */
    printf("this line goes into the file\\n");
    fflush(stdout);
    dup2(saved, STDOUT_FILENO);      /* restore */
    close(saved);

    char buf[64];
    ssize_t n = pread(fd, buf, sizeof buf, 0);
    close(fd);
    if (n < 0) return 1;
    printf("file contains: %.*s", (int)n, buf);
    unlink("out.txt");
    return 0;
}
`,
        output: 'file contains: this line goes into the file\n',
      },
      {
        title: 'dup shares the offset',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int a = open("shared.txt", O_RDWR | O_CREAT | O_TRUNC, 0644);
    if (a == -1) return 1;
    int b = dup(a);
    if (write(a, "AB", 2) != 2 || write(b, "CD", 2) != 2) return 1;  /* b continues after AB */
    char buf[8];
    ssize_t n = pread(a, buf, sizeof buf, 0);
    printf("%.*s\\n", (int)n, buf);
    close(a);
    close(b);
    unlink("shared.txt");
    return 0;
}
`,
        output: 'ABCD\n',
        note: 'With two separate open() calls the second write would have overwritten AB, giving CD.',
      },
      {
        title: 'Feed a file to code that reads standard input',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int fd = open("input.txt", O_RDWR | O_CREAT | O_TRUNC, 0644);
    if (fd == -1 || write(fd, "42 apples\\n", 10) != 10) return 1;
    if (lseek(fd, 0, SEEK_SET) == -1) return 1;
    if (dup2(fd, STDIN_FILENO) == -1) { perror("dup2"); return 1; }
    close(fd);
    int n;
    char what[16];
    if (scanf("%d %15s", &n, what) == 2)
        printf("read from stdin: %d %s\\n", n, what);
    unlink("input.txt");
    return 0;
}
`,
        output: 'read from stdin: 42 apples\n',
        note: 'After dup2(fd, 0) anything that reads descriptor 0, including stdio\'s stdin, reads the file. The original fd can be closed once it is duplicated.',
      },
    ],
    behavior: [
      'dup and dup2 return the new descriptor, or -1 with errno: EBADF (oldfd not open, or newfd out of range), EMFILE (no free slot for dup), EINTR, EBUSY (rare race inside dup2).',
      'dup2(fd, fd) with a valid fd does nothing and returns fd; dup3 with equal descriptors fails with EINVAL.',
      'If newfd was open, dup2 closes it silently first; errors from that close are lost.',
      'The new descriptor does not have FD_CLOEXEC set unless you use dup3(..., O_CLOEXEC) or fcntl(fd, F_DUPFD_CLOEXEC, 0).',
    ],
    mistakes: [
      'Forgetting to close the original descriptor after dup2(fd, 1) in a child: it leaks into the exec\'d program, and for pipes it keeps the write end open so the reader never sees EOF. Close fd after dup2.',
      'Redirecting stdout with buffered printf output still pending: the old text is flushed into the new target (or lost). fflush(stdout) before dup2.',
      'Expecting a dup\'d descriptor to have its own offset: it shares one. Open the file twice if you need independent positions.',
    ],
    related: ['sys-open', 'sys-close', 'sys-pipe', 'sys-fork', 'sys-execve', 'sys-lseek'],
    lessons: ['m9-dup', 'm9-minishell', 'm8-vfs'],
    aliases: ['dup', 'dup3', 'redirection', 'redirect stdout', 'open file description', 'F_DUPFD', 'shell pipe', 'syscall'],
  },
  {
    id: 'sys-unlink',
    name: 'unlink',
    cat: 'syscall',
    group: 'Files and I/O',
    header: '<unistd.h>',
    syntax: 'int unlink(const char *path);\nint unlinkat(int dirfd, const char *path, int flags);',
    summary: 'Removes a name (directory entry) for a file; the file itself is freed when no names and no open descriptors remain.',
    explain: [
      'A file\'s data lives in an **inode**; directory entries are just names pointing at it, and the inode keeps a link count (`st_nlink`). `unlink` (syscall **87**; glibc may use `unlinkat`, **263**) removes one name and decrements that count. The kernel frees the inode and its blocks only when the link count is zero **and** no process still has the file open.',
      'This gives the classic temporary-file trick: open or create a file, `unlink` it immediately, and keep using the descriptor. Nobody else can find it by name, and it disappears automatically when you close it or the process dies. (`open` with `O_TMPFILE` does the same in one step.)',
      'You need write and search permission on the **directory** containing the name, not on the file. `unlink` cannot remove directories: use `rmdir` or `unlinkat(dirfd, name, AT_REMOVEDIR)`. The C library function `remove` calls `unlink` for files and `rmdir` for directories.',
    ],
    examples: [
      {
        title: 'An unlinked file stays usable while it is open',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <sys/stat.h>
#include <unistd.h>

int main(void) {
    int fd = open("tmp.dat", O_RDWR | O_CREAT | O_TRUNC, 0600);
    if (fd == -1 || write(fd, "data", 4) != 4) return 1;
    if (unlink("tmp.dat") == -1) return 1;

    struct stat st;
    if (stat("tmp.dat", &st) == -1 && errno == ENOENT) printf("name is gone\\n");
    if (fstat(fd, &st) == 0) printf("links now: %lu\\n", (unsigned long)st.st_nlink);

    char buf[4];
    if (pread(fd, buf, 4, 0) == 4) printf("still readable: %.4s\\n", buf);
    close(fd);                         /* now the inode is freed */
    return 0;
}
`,
        output: 'name is gone\nlinks now: 0\nstill readable: data\n',
      },
      {
        title: 'Delete a file',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int fd = open("old.log", O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (fd == -1) return 1;
    close(fd);
    if (unlink("old.log") == -1) { perror("unlink"); return 1; }
    printf("unlink: ok\\n");
    if (open("old.log", O_RDONLY) == -1 && errno == ENOENT)
        printf("open after unlink: ENOENT\\n");
    if (unlink("old.log") == -1 && errno == ENOENT)
        printf("second unlink: ENOENT\\n");
    return 0;
}
`,
        output: 'unlink: ok\nopen after unlink: ENOENT\nsecond unlink: ENOENT\n',
        note: 'After unlink the name is gone, so opening it again fails with ENOENT.',
      },
      {
        title: 'unlink does not remove directories (Linux: EISDIR)',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

int main(void) {
    if (mkdir("dir", 0755) == -1) { perror("mkdir"); return 1; }
    if (unlink("dir") == -1)
        printf("unlink(dir): %s\\n", errno == EISDIR ? "EISDIR" : strerror(errno));
    if (rmdir("dir") == -1) { perror("rmdir"); return 1; }
    printf("rmdir(dir): ok\\n");
    return 0;
}
`,
        output: 'unlink(dir): EISDIR\nrmdir(dir): ok\n',
        note: 'Use rmdir for an empty directory. POSIX allows EPERM here; Linux returns EISDIR.',
      },
    ],
    behavior: [
      'Returns 0 on success, -1 with errno: ENOENT (no such name), EACCES/EPERM (no write permission on the directory, or sticky bit owned by another user), EISDIR (path is a directory), EBUSY, EROFS (read-only filesystem).',
      'The disk space is reclaimed only after the last descriptor closes; deleting a huge log file that a daemon still writes frees nothing until the daemon closes or restarts.',
      'If other hard links exist the file keeps living under those names.',
      'x86-64: unlink is syscall 87, unlinkat is 263 (with AT_REMOVEDIR it acts like rmdir).',
    ],
    mistakes: [
      'Expecting df to show free space right after deleting a file a process still holds open: find the holder (ls -l /proc/*/fd) and close or restart it.',
      'Calling unlink on a directory: it fails with EISDIR. Use rmdir (after emptying it) or remove().',
      'Leaving temporary files behind when the program crashes: unlink right after creating them (or use O_TMPFILE / tmpfile()) so the kernel cleans up.',
    ],
    related: ['sys-open', 'sys-stat', 'sys-close'],
    lessons: ['m8-vfs', 'm9-fileio'],
    aliases: ['unlinkat', 'remove', 'delete file', 'rmdir', 'hard link', 'link count', 'inode', 'O_TMPFILE', 'syscall'],
  },
  // ─────────────────────────────── Processes ───────────────────────────────
  {
    id: 'sys-fork',
    name: 'fork',
    cat: 'syscall',
    group: 'Processes',
    header: '<unistd.h>',
    syntax: 'pid_t fork(void);',
    summary: 'Creates a new child process that is a copy of the caller; it returns twice, the child\'s pid in the parent and 0 in the child.',
    explain: [
      '`fork` duplicates the calling process. The child gets a new PID but a copy of everything else: the address space (code, data, heap, stack), the descriptor table, signal handlers, the current directory and environment. Execution continues in **both** processes from the return of `fork`: the parent receives the child\'s PID, the child receives 0, and -1 means no child was created (`EAGAIN` when the process limit is reached, `ENOMEM`).',
      'Copying all memory would be slow, so the kernel uses **copy-on-write**: it copies only the page tables and marks every writable page read-only in both processes. Parent and child share the same physical pages until one of them writes; the write causes a page fault and the kernel then copies just that 4 KiB page. A `fork` followed quickly by `execve` therefore costs almost nothing in memory.',
      'The descriptor table is copied, but the entries point to the **same open file descriptions**, so parent and child share file offsets: if both write to the same inherited file, their output is appended one after the other rather than overwriting. The stdio buffers in user memory are copied too: anything printed but not yet flushed is printed **twice**, once by each process. Call `fflush(stdout)` (or `fflush(NULL)`) before `fork`.',
      'x86-64 has a `fork` system call (**57**), but glibc\'s `fork()` uses **`clone` (56)** with `SIGCHLD` as the exit signal, which is what `strace` shows. When a child exits it becomes a **zombie** until the parent collects its status with `waitpid`.',
    ],
    examples: [
      {
        title: 'Copy-on-write: the child changes its own copy',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int x = 1;
    fflush(stdout);                    /* nothing buffered gets duplicated */
    pid_t pid = fork();
    if (pid == -1) { perror("fork"); return 1; }
    if (pid == 0) {                    /* child */
        x = 42;
        printf("child: x = %d\\n", x);
        exit(0);                       /* flushes the child's stdout */
    }
    int status;
    waitpid(pid, &status, 0);          /* parent prints only after the child is done */
    printf("parent: x = %d, child exit code %d\\n", x, WEXITSTATUS(status));
    return 0;
}
`,
        output: 'child: x = 42\nparent: x = 1, child exit code 0\n',
      },
      {
        title: 'Why fflush before fork matters',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    printf("printed once?\\n");       /* stdout is a pipe here: fully buffered */
    pid_t pid = fork();                /* the unflushed buffer is copied */
    if (pid == -1) return 1;
    if (pid == 0) return 0;            /* child's return flushes its copy */
    waitpid(pid, NULL, 0);
    return 0;                          /* parent flushes its copy */
}
`,
        output: 'printed once?\nprinted once?\n',
        note: 'When stdout is a pipe or file the line sits in the buffer and both processes print it. On a terminal it is line-buffered and appears once. fflush(stdout) before fork fixes both.',
      },
      {
        title: 'Parent and child share the file offset',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int fd = open("shared.txt", O_RDWR | O_CREAT | O_TRUNC, 0644);
    if (fd == -1) return 1;
    pid_t pid = fork();
    if (pid == -1) return 1;
    if (pid == 0) _exit(write(fd, "child\\n", 6) == 6 ? 0 : 1);
    if (waitpid(pid, NULL, 0) == -1 || write(fd, "parent\\n", 7) != 7) return 1;
    char buf[32];
    ssize_t n = pread(fd, buf, sizeof buf, 0);
    if (n < 0) return 1;
    printf("%.*s", (int)n, buf);
    close(fd);
    unlink("shared.txt");
    return 0;
}
`,
        output: 'child\nparent\n',
        note: 'A descriptor opened before fork refers to one open file description, so the parent\'s write continues after the child\'s instead of overwriting it.',
      },
    ],
    behavior: [
      'Returns the child\'s PID in the parent, 0 in the child, or -1 in the parent with errno EAGAIN (RLIMIT_NPROC or pid limit) or ENOMEM; no child exists on failure.',
      'The child inherits copies of the descriptors (sharing offsets and flags), signal dispositions, signal mask, cwd, umask, environment and resource limits.',
      'Not inherited: the parent\'s PID, pending signals, timers set with alarm/setitimer, record locks (fcntl), and every thread except the one that called fork.',
      'Memory is shared copy-on-write; pages are copied on the first write fault in either process.',
      'In a multithreaded program only async-signal-safe functions may be called in the child before exec (a mutex held by another thread stays locked forever).',
      'glibc implements fork() with clone (56); the dedicated fork syscall is 57.',
    ],
    mistakes: [
      'Not checking for -1 and treating it as "parent": then kill(pid, ...) or waitpid(-1, ...) acts on every process. Handle pid == -1 first.',
      'Letting the child fall through into the parent\'s code (e.g. a loop that forks): the child forks too and the processes multiply. End the child branch with exec or _exit/exit.',
      'Duplicated output because stdio buffers were copied: fflush(stdout) before fork, and use _exit in a child that must not flush the parent\'s buffers.',
      'Never calling waitpid, leaving zombies that fill the process table: wait for every child, or set SIGCHLD to SIG_IGN if you do not need exit codes.',
    ],
    related: ['sys-execve', 'sys-waitpid', 'sys-exit', 'sys-getpid', 'sys-pipe', 'sys-mmap'],
    lessons: ['m9-fork', 'm8-process', 'm8-cow', 'm9-minishell'],
    aliases: ['clone', 'child process', 'copy-on-write', 'COW', 'vfork', 'process creation', 'syscall'],
  },
  {
    id: 'sys-execve',
    name: 'execve',
    cat: 'syscall',
    group: 'Processes',
    header: '<unistd.h>',
    syntax: 'int execve(const char *path, char *const argv[], char *const envp[]);\nint execv(const char *path, char *const argv[]);\nint execvp(const char *file, char *const argv[]);\nint execl(const char *path, const char *arg, ... /* (char *)NULL */);\nint execlp(const char *file, const char *arg, ... /* (char *)NULL */);',
    summary: 'Replaces the program running in the current process with a new executable; on success it never returns.',
    explain: [
      '`execve` (syscall **59**: `rdi = path`, `rsi = argv`, `rdx = envp`) loads a new program into the **current** process. The kernel opens the file, checks it is executable, reads the ELF header (or the `#!` line of a script), throws away the old address space, maps the new program\'s segments, builds a fresh stack holding `argc`, the `argv` and `envp` strings and the auxiliary vector, and starts at the entry point (the dynamic loader for a dynamically linked program). The PID, parent, open descriptors (except `O_CLOEXEC` ones), cwd and ignored signals stay; handlers reset to default because the handler code is gone.',
      'Because the old program no longer exists, a **successful `execve` does not return**. If it returns at all, it failed (always -1), so the line after it is error handling: print the error and `_exit(127)` in a child.',
      'The other names are C library wrappers that end in `execve`: **l** variants take the arguments as a list ending in `(char *)NULL`, **v** variants take an array; **p** variants search `PATH` when the name has no `/`; **e** variants take an explicit environment (the others pass `environ`). `argv[0]` is by convention the program name and the array must end with `NULL`.',
      'The fork + exec pair is how every shell runs a command: fork a child, adjust descriptors in the child (`dup2` for redirection), `execve` the program, and have the parent `waitpid` for it.',
    ],
    examples: [
      {
        title: 'fork, exec /bin/sh, wait',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

extern char **environ;

int main(void) {
    fflush(stdout);
    pid_t pid = fork();
    if (pid == -1) return 1;
    if (pid == 0) {
        char *argv[] = { "sh", "-c", "echo hello from $0; exit 3", NULL };
        execve("/bin/sh", argv, environ);
        perror("execve");              /* only reached if exec failed */
        _exit(127);
    }
    int status;
    waitpid(pid, &status, 0);
    printf("child exited with %d\\n", WEXITSTATUS(status));
    return 0;
}
`,
        output: 'hello from sh\nchild exited with 3\n',
      },
      {
        title: 'A failed exec returns -1',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    char *argv[] = { "nope", NULL };
    execvp("no-such-program-xyz", argv);
    printf("execvp failed: %s\\n", strerror(errno));
    return 0;
}
`,
        output: 'execvp failed: No such file or directory\n',
      },
      {
        title: 'Give the new program its own environment',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    fflush(stdout);
    pid_t pid = fork();
    if (pid == -1) return 1;
    if (pid == 0) {
        char *argv[] = { "sh", "-c", "echo \\"GREETING=$GREETING HOME=\${HOME:-unset}\\"", NULL };
        char *envp[] = { "GREETING=hello", NULL };
        execve("/bin/sh", argv, envp);
        _exit(127);
    }
    int st;
    if (waitpid(pid, &st, 0) == -1) return 1;
    printf("exit status %d\\n", WIFEXITED(st) ? WEXITSTATUS(st) : -1);
    return 0;
}
`,
        output: 'GREETING=hello HOME=unset\nexit status 0\n',
        note: 'execve replaces the environment with exactly envp; the shell sees GREETING and nothing else from the parent.',
      },
    ],
    behavior: [
      'Does not return on success; returns -1 with errno on failure: ENOENT (file or interpreter missing), EACCES (not executable, or noexec mount), ENOEXEC (unrecognised format), E2BIG (argument + environment too large), ETXTBSY, ENOMEM.',
      'Kept across exec: PID, parent PID, descriptors without FD_CLOEXEC, cwd, umask, resource limits, signal mask, pending signals, ignored signals.',
      'Reset: memory mappings, signal handlers (to SIG_DFL), threads (all others are destroyed), stdio buffers (lost without being flushed).',
      'x86-64 syscall 59 (execveat is 322); execl/execlp/execle/execv/execvp/execvpe are glibc wrappers.',
    ],
    mistakes: [
      'Forgetting the NULL at the end of argv (or the (char *)NULL in execl): the kernel reads past the array. Always terminate the list.',
      'Writing code after exec assuming it runs on success: nothing after a successful exec runs. Treat the following lines as the failure path and _exit(127).',
      'Calling exit() instead of _exit() in a forked child after exec fails: it flushes the parent\'s duplicated stdio buffers and runs atexit handlers twice. Use _exit.',
      'Leaking descriptors into the new program: open them with O_CLOEXEC (or close them before exec).',
    ],
    related: ['sys-fork', 'sys-waitpid', 'sys-exit', 'sys-dup2'],
    lessons: ['m9-fork', 'm9-minishell', 'm8-process'],
    aliases: ['exec', 'execl', 'execlp', 'execv', 'execvp', 'execle', 'execvpe', 'run program', 'ELF loader', 'syscall'],
  },
  {
    id: 'sys-waitpid',
    name: 'waitpid',
    cat: 'syscall',
    group: 'Processes',
    header: '<sys/wait.h>',
    syntax: 'pid_t waitpid(pid_t pid, int *status, int options);\npid_t wait(int *status);',
    summary: 'Waits for a child process to change state, collects its exit status and removes the zombie.',
    explain: [
      'When a process exits, the kernel frees its memory and files but keeps a small record (PID, exit status, resource usage) so the parent can find out what happened. Until the parent collects it, the child is a **zombie** (state `Z`, shown as `<defunct>` in `ps`). `waitpid` collects one such status and releases the record. If the parent dies first, the orphans are re-parented to `init` (or a subreaper), which reaps them.',
      '`pid > 0` waits for that child, `-1` for any child, `0` for any child in the caller\'s process group. `options` may be `WNOHANG` (return 0 immediately if no child has exited yet), `WUNTRACED` and `WCONTINUED` (also report stop/continue). `wait(&st)` is `waitpid(-1, &st, 0)`. In glibc both use the **`wait4`** syscall (**61**); `waitid` (247) is the newer, more general interface.',
      'Decode the status with macros, never by hand: `WIFEXITED(s)` then `WEXITSTATUS(s)` (the low 8 bits of the value passed to `exit`), or `WIFSIGNALED(s)` then `WTERMSIG(s)` (the signal that killed it; `WCOREDUMP` tells if a core was written). A shell reports a death by signal N as exit code 128 + N.',
    ],
    examples: [
      {
        title: 'Collect several children',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    pid_t kids[3];
    fflush(stdout);
    for (int i = 0; i < 3; i++) {
        kids[i] = fork();
        if (kids[i] == -1) return 1;
        if (kids[i] == 0) _exit(10 + i);   /* child: exit code 10, 11, 12 */
    }
    for (int i = 0; i < 3; i++) {
        int st;
        if (waitpid(kids[i], &st, 0) == kids[i] && WIFEXITED(st))
            printf("child %d exited with %d\\n", i, WEXITSTATUS(st));
    }
    if (waitpid(-1, NULL, WNOHANG) == -1) printf("no children left\\n");
    return 0;
}
`,
        output: 'child 0 exited with 10\nchild 1 exited with 11\nchild 2 exited with 12\nno children left\n',
      },
      {
        title: 'A child killed by a signal',
        code: `#define _GNU_SOURCE
#include <signal.h>
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    fflush(stdout);
    pid_t pid = fork();
    if (pid == -1) return 1;
    if (pid == 0) {
        raise(SIGTERM);
        _exit(0);                       /* not reached */
    }
    int st;
    waitpid(pid, &st, 0);
    if (WIFSIGNALED(st))
        printf("killed by signal %d (shell would say %d)\\n", WTERMSIG(st), 128 + WTERMSIG(st));
    return 0;
}
`,
        output: 'killed by signal 15 (shell would say 143)\n',
      },
      {
        title: 'WNOHANG: check on a child without blocking',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) == -1) return 1;
    pid_t pid = fork();
    if (pid == -1) return 1;
    if (pid == 0) {
        close(p[1]);
        char c;
        while (read(p[0], &c, 1) > 0) {}      /* runs until the parent closes */
        _exit(7);
    }
    close(p[0]);
    printf("WNOHANG while running: %d\\n", (int)waitpid(pid, NULL, WNOHANG));
    close(p[1]);
    int st;
    if (waitpid(pid, &st, 0) != pid) return 1;
    printf("after close: exited=%d status=%d\\n", WIFEXITED(st) != 0, WEXITSTATUS(st));
    return 0;
}
`,
        output: 'WNOHANG while running: 0\nafter close: exited=1 status=7\n',
        note: 'With WNOHANG, waitpid returns 0 while the child is still running. Closing the pipe lets the child finish, and a blocking waitpid then reaps it.',
      },
    ],
    behavior: [
      'Returns the PID of the child whose status was collected; 0 with WNOHANG if children exist but none has changed state; -1 with errno ECHILD (no such child, or SIGCHLD is ignored so children are reaped automatically), EINTR (signal arrived), EINVAL (bad options).',
      'status may be NULL if you do not care how the child ended.',
      'Only the exit code\'s low 8 bits survive: exit(256) is reported as 0.',
      'A parent is sent SIGCHLD when a child exits; a handler that calls waitpid(-1, &st, WNOHANG) in a loop reaps every finished child without blocking.',
      'glibc implements wait and waitpid with wait4 (syscall 61).',
    ],
    mistakes: [
      'Reading status directly (status == 0, status >> 8): the layout is unspecified. Use WIFEXITED/WEXITSTATUS and WIFSIGNALED/WTERMSIG.',
      'Reaping only once in a SIGCHLD handler: several exits can be merged into one signal. Loop with WNOHANG until it returns 0 or -1.',
      'Forgetting to wait at all in a long-running server: zombies pile up until fork fails with EAGAIN. Reap every child.',
    ],
    related: ['sys-fork', 'sys-exit', 'sys-execve', 'sys-kill', 'sys-sigaction'],
    lessons: ['m9-fork', 'm8-process', 'm9-minishell', 'm9-signals'],
    aliases: ['wait', 'wait4', 'waitid', 'zombie', 'defunct', 'reap', 'WEXITSTATUS', 'WIFEXITED', 'WTERMSIG', 'WNOHANG', 'SIGCHLD', 'syscall'],
  },
  {
    id: 'sys-exit',
    name: '_exit',
    cat: 'syscall',
    group: 'Processes',
    header: '<unistd.h>',
    syntax: 'void _exit(int status);\nvoid exit(int status);   /* <stdlib.h>, library function */',
    summary: 'Terminates the process immediately with the given status, without running atexit handlers or flushing stdio buffers.',
    explain: [
      'There are two layers. **`exit()`** (from `<stdlib.h>`) is the C library function: it runs the functions registered with `atexit`, flushes and closes every `FILE *` stream (so pending `printf` output is written), and then calls `_exit`. **`_exit()`** (or `_Exit`) goes straight to the kernel. Returning from `main` is the same as calling `exit` with the return value.',
      'In the kernel, `exit` (syscall **60**) ends only the calling **thread**; `exit_group` (syscall **231**) ends every thread in the process, and that is what glibc\'s `_exit` uses. The kernel closes all descriptors, unmaps memory, re-parents any children to init, keeps the exit status (low 8 bits) in the zombie entry and sends `SIGCHLD` to the parent, which collects it with `waitpid`.',
      'Use `_exit` in a forked child that did not (or failed to) `exec`: calling `exit` there would flush a copy of the parent\'s stdio buffers (duplicating output) and run the parent\'s `atexit` handlers (e.g. removing a shared temp file).',
      '```\nmov  eax, 231   ; __NR_exit_group\nmov  edi, 0     ; status\nsyscall         ; never returns\n```',
    ],
    examples: [
      {
        title: 'exit flushes stdio, _exit does not',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <unistd.h>

static void run_child(int use_exit) {
    fflush(stdout);
    pid_t pid = fork();
    if (pid == -1) exit(1);
    if (pid == 0) {
        printf(use_exit ? "child used exit()\\n" : "child used _exit()\\n");
        if (use_exit) exit(0);
        _exit(0);                     /* the buffered line is discarded */
    }
    waitpid(pid, NULL, 0);
}

int main(void) {
    run_child(1);
    run_child(0);
    printf("parent done\\n");
    return 0;
}
`,
        output: 'child used exit()\nparent done\n',
        note: 'stdout is a pipe in this test, so it is fully buffered. On a terminal the newline would flush the line and both would appear.',
      },
      {
        title: 'atexit handlers run only with exit',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

static void bye(void) { printf("atexit handler ran\\n"); }

int main(void) {
    atexit(bye);
    printf("main ends with exit(0)\\n");
    exit(0);
}
`,
        output: 'main ends with exit(0)\natexit handler ran\n',
      },
      {
        title: 'Only the low 8 bits of the status survive',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int codes[] = { 1, 255, 256, 300 };
    for (int i = 0; i < 4; i++) {
        fflush(stdout);
        pid_t pid = fork();
        if (pid == -1) return 1;
        if (pid == 0) exit(codes[i]);
        int st;
        if (waitpid(pid, &st, 0) == -1) return 1;
        printf("exit(%d) -> %d\\n", codes[i], WEXITSTATUS(st));
    }
    return 0;
}
`,
        output: 'exit(1) -> 1\nexit(255) -> 255\nexit(256) -> 0\nexit(300) -> 44\n',
        note: 'The parent sees status & 0xFF, so exit(256) looks like success and exit(300) becomes 44. Keep exit codes in 0..255.',
      },
    ],
    behavior: [
      'Never returns. Only status & 0xff is visible to the parent (exit(256) looks like 0; exit(-1) looks like 255).',
      'x86-64: glibc _exit uses exit_group (231), which ends all threads; the raw exit syscall (60) ends only the calling thread.',
      'All descriptors are closed (sockets get FIN, pipe readers see EOF), memory is released, children are re-parented, SIGCHLD goes to the parent.',
      'exit() runs atexit/on_exit handlers in reverse order of registration and flushes stdio; _exit and _Exit skip both.',
      'EXIT_SUCCESS (0) and EXIT_FAILURE (1) are the portable status values.',
    ],
    mistakes: [
      'Calling exit() in a forked child after a failed exec: output buffered by the parent is printed twice and atexit handlers run in both processes. Use _exit(127).',
      'Calling _exit in normal code and losing output that printf buffered: use exit (or return from main), or fflush first.',
      'Calling exit() from a signal handler: it is not async-signal-safe. Call _exit there.',
    ],
    related: ['sys-fork', 'sys-waitpid', 'sys-execve', 'sys-getpid'],
    lessons: ['m9-fork', 'm8-process'],
    aliases: ['exit', 'exit_group', '_Exit', 'atexit', 'exit status', 'terminate process', 'EXIT_SUCCESS', 'syscall'],
  },
  {
    id: 'sys-getpid',
    name: 'getpid',
    cat: 'syscall',
    group: 'Processes',
    header: '<unistd.h>',
    syntax: 'pid_t getpid(void);\npid_t getppid(void);',
    summary: 'Returns the process ID of the caller (getpid) or of its parent (getppid); both always succeed.',
    explain: [
      'Every process has a **PID**, a positive integer the kernel assigns at `fork`/`clone` time from the PID namespace (wrapping around at `/proc/sys/kernel/pid_max`). `getpid` (syscall **39**) returns the caller\'s; `getppid` (syscall **110**) returns the parent\'s. Neither can fail.',
      'In the kernel the "PID" seen by user space is the **thread group ID**: all threads of a process share it, while each thread has its own TID (`gettid`, syscall 186). The main thread\'s TID equals the PID.',
      'If the parent dies, the child is re-parented (to PID 1 or to the nearest "subreaper") and `getppid` changes. Inside a container (a new PID namespace) the first process sees itself as PID 1. PIDs are reused after a process is reaped, so a stored PID only safely identifies a child you have not waited for yet.',
    ],
    examples: [
      {
        title: 'Parent and child IDs',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    pid_t me = getpid();
    fflush(stdout);
    pid_t pid = fork();
    if (pid == -1) return 1;
    if (pid == 0) {
        printf("child: my parent is the original process: %s\\n", getppid() == me ? "yes" : "no");
        printf("child: my pid differs: %s\\n", getpid() != me ? "yes" : "no");
        return 0;
    }
    waitpid(pid, NULL, 0);
    printf("parent: fork returned the child's pid: %s\\n", pid > 0 ? "yes" : "no");
    return 0;
}
`,
        output: 'child: my parent is the original process: yes\nchild: my pid differs: yes\nparent: fork returned the child\'s pid: yes\n',
      },
      {
        title: 'A per-process temporary file name',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    char name[32];
    snprintf(name, sizeof name, "scratch.%ld", (long)getpid());
    int fd = open(name, O_WRONLY | O_CREAT | O_EXCL, 0600);
    if (fd == -1) { perror("open"); return 1; }
    printf("created scratch.<pid>: %s\\n", access(name, F_OK) == 0 ? "yes" : "no");
    printf("getpid is stable: %s\\n", getpid() == getpid() ? "yes" : "no");
    close(fd);
    unlink(name);
    return 0;
}
`,
        output: 'created scratch.<pid>: yes\ngetpid is stable: yes\n',
        note: 'The PID is unique among running processes, which makes it a simple tag for scratch files. The number itself is not printed because it changes every run; real code should prefer mkstemp.',
      },
      {
        title: 'An orphan gets a new parent',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) == -1) return 1;
    pid_t mid = fork();
    if (mid == -1) return 1;
    if (mid == 0) {
        pid_t me = getpid();
        if (fork() != 0) _exit(0);               /* middle process exits at once */
        struct timespec ms = { 0, 1000000 };
        for (int i = 0; i < 5000 && getppid() == me; i++) nanosleep(&ms, NULL);
        _exit(write(p[1], getppid() != me ? "y" : "n", 1) == 1 ? 0 : 1);
    }
    close(p[1]);
    char r = 'n';
    if (waitpid(mid, NULL, 0) == -1 || read(p[0], &r, 1) != 1) return 1;
    printf("grandchild saw its parent change: %s\\n", r == 'y' ? "yes" : "no");
    return 0;
}
`,
        output: 'grandchild saw its parent change: yes\n',
        note: 'When the middle process exits, the grandchild is re-parented to init or to a subreaper, so getppid changes. Code that polls getppid can detect that its parent died. Linux.',
      },
    ],
    behavior: [
      'Always succeeds; there is no error return.',
      'x86-64: getpid is 39, getppid is 110, gettid is 186.',
      'All threads of a process return the same getpid(); use gettid() to tell threads apart.',
      'getppid() changes to the reaper\'s PID (often 1) if the original parent exits.',
      'PIDs are visible under /proc/<pid>/ (status, maps, fd/).',
    ],
    mistakes: [
      'Using a PID as a unique temp file name or random seed: PIDs repeat and are guessable. Use mkstemp and getrandom.',
      'Sending a signal to a stored PID of a process you already reaped: the number may now belong to another process. Signal only children you have not waited for (or use pidfd_open).',
      'Printing PIDs in test output and expecting the same value every run: they differ every time; compare them instead.',
    ],
    related: ['sys-fork', 'sys-kill', 'sys-waitpid', 'sys-exit'],
    lessons: ['m8-process', 'm8-task-struct', 'm9-fork'],
    aliases: ['getppid', 'gettid', 'pid', 'process id', 'parent pid', 'tgid', 'syscall'],
  },
  // ──────────────────────────────── Memory ────────────────────────────────
  {
    id: 'sys-mmap',
    name: 'mmap',
    cat: 'syscall',
    group: 'Memory',
    header: '<sys/mman.h>',
    syntax: 'void *mmap(void *addr, size_t length, int prot, int flags, int fd, off_t offset);',
    summary: 'Maps a file or anonymous zero-filled memory into the process\'s address space and returns the start address.',
    explain: [
      '`mmap` is syscall **9** and uses all six argument registers: `rdi = addr` (a hint, normally `NULL`), `rsi = length`, `rdx = prot`, `r10 = flags`, `r8 = fd`, `r9 = offset`. The kernel does not allocate memory immediately: it creates a **VMA** (virtual memory area, visible as one line of `/proc/self/maps`) describing the range and its permissions. Physical pages are allocated **lazily** — the first access to each page causes a page fault, and the fault handler supplies a zero page (anonymous) or the file\'s page from the page cache.',
      '`prot` is `PROT_READ`, `PROT_WRITE`, `PROT_EXEC` or `PROT_NONE`. `flags` must contain `MAP_PRIVATE` (writes are copy-on-write and never reach the file) or `MAP_SHARED` (writes go to the page cache and are seen by every process mapping the file, and eventually the file itself). `MAP_ANONYMOUS` (fd = -1, offset 0) gives zero-filled memory not backed by a file; `malloc` uses it for allocations of 128 KiB or more. `MAP_FIXED` forces the address and silently replaces any mapping there.',
      'A `MAP_SHARED | MAP_ANONYMOUS` region created before `fork` is shared between parent and child — the simplest form of shared memory. Mapping a file lets you treat it as an array without `read` calls; the offset must be a multiple of the page size (4096).',
      'On failure `mmap` returns **`MAP_FAILED`** (`(void *)-1`), not `NULL`. Release the mapping with `munmap`.',
    ],
    examples: [
      {
        title: 'Anonymous memory shared with a child',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/mman.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int *shared = mmap(NULL, 4096, PROT_READ | PROT_WRITE,
                       MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    if (shared == MAP_FAILED) { perror("mmap"); return 1; }
    printf("fresh anonymous memory is zero: %d\\n", shared[0]);

    fflush(stdout);
    pid_t pid = fork();
    if (pid == -1) return 1;
    if (pid == 0) { shared[0] = 1234; _exit(0); }
    waitpid(pid, NULL, 0);
    printf("parent sees the child's write: %d\\n", shared[0]);
    munmap(shared, 4096);
    return 0;
}
`,
        output: 'fresh anonymous memory is zero: 0\nparent sees the child\'s write: 1234\n',
        note: 'With MAP_PRIVATE the child would get a copy-on-write copy and the parent would still read 0.',
      },
      {
        title: 'Read a file through a mapping',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>

int main(void) {
    int fd = open("map.txt", O_RDWR | O_CREAT | O_TRUNC, 0644);
    if (fd == -1 || write(fd, "mapped file\\n", 12) != 12) return 1;
    struct stat st;
    if (fstat(fd, &st) == -1) return 1;

    char *p = mmap(NULL, (size_t)st.st_size, PROT_READ, MAP_PRIVATE, fd, 0);
    close(fd);                        /* the mapping keeps the file alive */
    if (p == MAP_FAILED) return 1;
    printf("%.*s", (int)st.st_size, p);
    munmap(p, (size_t)st.st_size);
    unlink("map.txt");
    return 0;
}
`,
        output: 'mapped file\n',
      },
      {
        title: 'MAP_PRIVATE changes never reach the file',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <sys/mman.h>
#include <unistd.h>

int main(void) {
    int fd = open("f.txt", O_RDWR | O_CREAT | O_TRUNC, 0644);
    if (fd == -1 || write(fd, "hello", 5) != 5) return 1;
    char *m = mmap(NULL, 5, PROT_READ | PROT_WRITE, MAP_PRIVATE, fd, 0);
    if (m == MAP_FAILED) { perror("mmap"); return 1; }
    m[0] = 'J';
    char buf[6] = "";
    if (pread(fd, buf, 5, 0) != 5) return 1;
    printf("mapping: %.5s\\nfile   : %s\\n", m, buf);
    munmap(m, 5);
    close(fd);
    unlink("f.txt");
    return 0;
}
`,
        output: 'mapping: Jello\nfile   : hello\n',
        note: 'A private mapping is copy-on-write: writing to it copies the page for this process only, so the file still says "hello" when read with read.',
      },
    ],
    behavior: [
      'Returns the start address (page aligned), or MAP_FAILED ((void *)-1) with errno: EINVAL (length 0, unaligned offset, neither MAP_PRIVATE nor MAP_SHARED), EACCES (fd mode does not allow prot, e.g. PROT_WRITE + MAP_SHARED on an O_RDONLY fd), ENOMEM (no address space or over the map count limit), EBADF, ENODEV.',
      'length is rounded up to a whole number of pages; accessing the tail of the last page beyond the file end reads zeros, and touching pages wholly beyond the file end raises SIGBUS.',
      'Pages are faulted in on first access; MAP_POPULATE pre-faults them.',
      'Closing the descriptor does not remove the mapping; munmap does (or process exit).',
      'x86-64: syscall 9, arguments in rdi, rsi, rdx, r10, r8, r9 (the fourth argument uses r10, not rcx, because syscall overwrites rcx).',
    ],
    mistakes: [
      'Checking `if (p == NULL)` for failure: mmap returns MAP_FAILED. Compare with MAP_FAILED.',
      'Forgetting MAP_ANONYMOUS needs _DEFAULT_SOURCE or _GNU_SOURCE under -std=c17: define one before the includes.',
      'Expecting MAP_PRIVATE writes to update the file: they go to private copies. Use MAP_SHARED (and msync if you need it on disk now).',
      'Mapping a zero-length file (EINVAL) or growing the file after mapping and reading past the mapped length: ftruncate to the size you need first, then map.',
    ],
    related: ['sys-munmap', 'sys-mprotect', 'sys-brk', 'sys-fork', 'sys-open'],
    lessons: ['m9-mmap', 'm8-paging', 'm8-cow', 'm9-shm-mq'],
    aliases: ['MAP_ANONYMOUS', 'MAP_SHARED', 'MAP_PRIVATE', 'MAP_FAILED', 'memory map', 'VMA', 'page fault', 'shared memory', 'demand paging', 'syscall'],
  },
  {
    id: 'sys-munmap',
    name: 'munmap',
    cat: 'syscall',
    group: 'Memory',
    header: '<sys/mman.h>',
    syntax: 'int munmap(void *addr, size_t length);',
    summary: 'Removes the mappings for a page-aligned address range, so further access to it raises SIGSEGV.',
    explain: [
      '`munmap` (syscall **11**: `rdi = addr`, `rsi = length`) deletes the page-table entries and VMAs that cover `[addr, addr + length)`, rounded up to whole pages. Anonymous pages are freed; dirty pages of a `MAP_SHARED` file mapping stay in the page cache and are written back later. The TLB entries are flushed on every CPU running the process, which is why unmapping is not free.',
      'You may unmap part of a mapping: unmapping the middle of a VMA splits it in two. Unmapping a range that contains no mappings is not an error. `addr` must be page aligned (`EINVAL` otherwise) but `length` need not be.',
      'After `munmap` the addresses are invalid: touching them gives `SIGSEGV`, unless a later `mmap` happens to reuse the range — in which case the stale pointer silently reads someone else\'s data, which is worse.',
    ],
    examples: [
      {
        title: 'Unmap part of a mapping; unaligned address fails',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <sys/mman.h>
#include <unistd.h>

int main(void) {
    size_t page = (size_t)sysconf(_SC_PAGESIZE);
    char *p = mmap(NULL, 3 * page, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (p == MAP_FAILED) return 1;

    printf("unmap middle page: %d\\n", munmap(p + page, page));   /* splits the VMA */
    if (munmap(p + 1, page) == -1) printf("unaligned: %s\\n", strerror(errno));
    p[0] = 'a';                        /* first page still mapped */
    p[2 * page] = 'c';                 /* third page still mapped */
    printf("still usable: %c %c\\n", p[0], p[2 * page]);
    munmap(p, 3 * page);               /* the hole in the middle is fine */
    return 0;
}
`,
        output: 'unmap middle page: 0\nunaligned: Invalid argument\nstill usable: a c\n',
      },
      {
        title: 'Map, use and unmap a buffer',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <sys/mman.h>

int main(void) {
    size_t len = 1 << 16;
    char *buf = mmap(NULL, len, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (buf == MAP_FAILED) { perror("mmap"); return 1; }
    memset(buf, 'z', len);
    printf("first=%c last=%c\\n", buf[0], buf[len - 1]);
    if (munmap(buf, len) == -1) { perror("munmap"); return 1; }
    printf("munmap: ok\\n");
    buf = NULL;                       /* do not keep a dangling pointer */
    return 0;
}
`,
        output: 'first=z last=z\nmunmap: ok\n',
        note: 'The length passed to munmap should match what was mapped; after it returns, the pages are gone and touching them would raise SIGSEGV.',
      },
      {
        title: 'Unmapping twice is fine, length 0 is not',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <sys/mman.h>
#include <unistd.h>

int main(void) {
    size_t page = (size_t)sysconf(_SC_PAGESIZE);
    void *p = mmap(NULL, page, PROT_READ, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (p == MAP_FAILED) return 1;
    printf("first munmap : %d\\n", munmap(p, page));
    printf("second munmap: %d\\n", munmap(p, page));
    if (munmap(p, 0) == -1 && errno == EINVAL)
        printf("length 0     : EINVAL\\n");
    return 0;
}
`,
        output: 'first munmap : 0\nsecond munmap: 0\nlength 0     : EINVAL\n',
        note: 'munmap on a range with no mappings succeeds silently, so it cannot catch a double unmap; a zero length fails with EINVAL.',
      },
    ],
    behavior: [
      'Returns 0 on success, -1 with errno EINVAL (addr not page aligned, length 0, or range outside the address space) or ENOMEM (splitting would exceed the mapping count limit).',
      'The range need not be fully mapped; unmapped parts are ignored.',
      'Closing a file does not unmap it, and munmap does not close the file.',
      'Process exit and execve unmap everything automatically.',
    ],
    mistakes: [
      'Calling free() on memory from mmap or munmap() on memory from malloc: each allocator owns its memory. Pair mmap with munmap and malloc with free.',
      'Passing a different length than was mapped and leaking the rest: remember the mapped size and pass it back.',
      'Keeping pointers into an unmapped region: set them to NULL after munmap.',
    ],
    related: ['sys-mmap', 'sys-mprotect', 'sys-brk'],
    lessons: ['m9-mmap', 'm8-paging'],
    aliases: ['unmap', 'release mapping', 'TLB shootdown', 'SIGSEGV', 'syscall'],
  },
  {
    id: 'sys-brk',
    name: 'brk',
    cat: 'syscall',
    group: 'Memory',
    header: '<unistd.h>',
    syntax: 'int brk(void *addr);\nvoid *sbrk(intptr_t increment);',
    summary: 'Moves the program break, the end of the heap segment; sbrk is a library wrapper that grows it by an increment and returns the old end.',
    explain: [
      'A classic process layout has a **heap** right after the program\'s data and BSS; its end is the **program break**. The `brk` system call (**12**, `rdi = new end`) moves that end: the kernel extends or shrinks the heap VMA and returns the new break (on Linux the raw syscall returns the current break even on failure; the glibc wrapper turns that into 0 or -1/ENOMEM). As with `mmap`, new heap pages are only allocated when first touched.',
      '`sbrk(n)` is a glibc function on top of `brk`: it remembers the current break, asks for `break + n` and returns the **old** break, i.e. a pointer to the `n` new bytes. `sbrk(0)` returns the current break. These are what early `malloc` implementations used directly.',
      'glibc `malloc` still uses `brk` to grow the main arena for small allocations and `mmap` for large ones (128 KiB and above by default). Calling `brk`/`sbrk` yourself in a program that also uses `malloc` will confuse it; the calls are useful for understanding allocators and for writing your own in a freestanding environment.',
    ],
    examples: [
      {
        title: 'Grow the heap by one page',
        code: `#define _GNU_SOURCE
#include <stdint.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    char *before = sbrk(0);            /* current program break */
    char *block = sbrk(4096);          /* returns the old break */
    char *after = sbrk(0);
    if (block == (void *)-1) return 1;
    block[0] = 'x';                    /* the new page is usable */
    block[4095] = 'y';
    printf("sbrk returned the old break: %s\\n", block == before ? "yes" : "no");
    printf("break moved by %td bytes\\n", after - before);
    return 0;
}
`,
        output: 'sbrk returned the old break: yes\nbreak moved by 4096 bytes\n',
        note: 'All sbrk calls happen before the first printf, because printf may call malloc and move the break itself.',
      },
      {
        title: 'Small malloc grows the break, big malloc does not',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

int main(void) {
    char *b0 = sbrk(0);
    void *small = malloc(100);
    char *b1 = sbrk(0);
    void *big = malloc(1 << 20);
    char *b2 = sbrk(0);
    if (!small || !big || b0 == (void *)-1) return 1;
    printf("malloc(100) moved the break: %s\\n", b1 > b0 ? "yes" : "no");
    printf("malloc(1 MiB) moved it     : %s\\n", b2 > b1 ? "yes" : "no");
    free(big);
    free(small);
    return 0;
}
`,
        output: 'malloc(100) moved the break: yes\nmalloc(1 MiB) moved it     : no\n',
        note: 'glibc serves small requests from the heap it extends with brk, and requests of 128 KiB or more with a separate mmap. Measured before the first printf, which itself allocates. glibc/Linux.',
      },
      {
        title: 'Shrink the heap, and a brk that "succeeds" without doing anything',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <unistd.h>

int main(void) {
    char *start = sbrk(0);
    if (sbrk(8192) == (void *)-1 || sbrk(-8192) == (void *)-1) return 1;
    int back = sbrk(0) == start;
    int rc = brk((void *)4096);                /* far below the heap */
    int same = sbrk(0) == start;
    printf("back to the start: %s\\n", back ? "yes" : "no");
    printf("brk(4096) returned %d\\n", rc);
    printf("break unchanged: %s\\n", same ? "yes" : "no");
    return 0;
}
`,
        output: 'back to the start: yes\nbrk(4096) returned 0\nbreak unchanged: yes\n',
        note: 'A negative increment gives memory back. The kernel ignores an invalid brk and returns the old break; glibc only reports ENOMEM when that is below the request, so brk(4096) returns 0 although nothing changed. Verify with sbrk(0). Measured before the first printf, which allocates. glibc/Linux.',
      },
    ],
    behavior: [
      'brk returns 0 on success, -1 with errno ENOMEM; sbrk returns the previous break, or (void *)-1 with ENOMEM.',
      'x86-64 syscall 12; the raw syscall returns the (possibly unchanged) break address rather than an error code.',
      'The heap start is randomised (ASLR), so break addresses differ between runs.',
      'Not in POSIX any more (removed in 2001); available with _DEFAULT_SOURCE or _GNU_SOURCE.',
    ],
    mistakes: [
      'Mixing sbrk with malloc in the same program: malloc assumes it owns the break. Use mmap for your own allocator, or only one of them.',
      'Assuming malloc always uses brk: large allocations use mmap and are returned to the kernel by free immediately. Check with strace.',
      'Comparing sbrk\'s result with NULL: failure is (void *)-1.',
    ],
    related: ['sys-mmap', 'sys-munmap', 'sys-mprotect'],
    lessons: ['m8-paging', 'm9-mmap'],
    aliases: ['sbrk', 'program break', 'heap', 'malloc', 'arena', 'syscall'],
  },
  {
    id: 'sys-mprotect',
    name: 'mprotect',
    cat: 'syscall',
    group: 'Memory',
    header: '<sys/mman.h>',
    syntax: 'int mprotect(void *addr, size_t len, int prot);',
    summary: 'Changes the access permissions (read, write, execute) of the pages in a page-aligned range.',
    explain: [
      '`mprotect` (syscall **10**: `rdi = addr`, `rsi = len`, `rdx = prot`) updates the VMA flags and the permission bits in the page-table entries for every page in the range, splitting VMAs where the range covers only part of one. Afterwards the MMU enforces the new rights: a write to a read-only page or an instruction fetch from a non-executable page causes a fault that the kernel turns into **`SIGSEGV`** (with `si_code == SEGV_ACCERR`).',
      'Uses: making data read-only after initialisation, guard pages (`PROT_NONE`) below thread stacks to catch overflows, JIT compilers that write code into a buffer and then switch it from `PROT_READ|PROT_WRITE` to `PROT_READ|PROT_EXEC` (W^X: never writable and executable at once), and garbage collectors or debuggers that trap writes on purpose.',
      '`addr` must be page aligned. For a `MAP_SHARED` file mapping you cannot add `PROT_WRITE` if the file was opened read-only (`EACCES`).',
    ],
    examples: [
      {
        title: 'Catch a write to a read-only page',
        code: `#define _GNU_SOURCE
#include <setjmp.h>
#include <signal.h>
#include <stdio.h>
#include <sys/mman.h>

static sigjmp_buf env;
static void on_segv(int sig) { (void)sig; siglongjmp(env, 1); }

int main(void) {
    char *p = mmap(NULL, 4096, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (p == MAP_FAILED) return 1;
    p[0] = 'A';
    if (mprotect(p, 4096, PROT_READ) == -1) return 1;

    struct sigaction sa = { .sa_handler = on_segv };
    sigemptyset(&sa.sa_mask);
    sigaction(SIGSEGV, &sa, NULL);

    if (sigsetjmp(env, 1) == 0) {
        p[0] = 'B';                       /* faults */
        printf("write succeeded?\\n");
    } else {
        printf("SIGSEGV: page is read-only, still holds %c\\n", p[0]);
    }
    munmap(p, 4096);
    return 0;
}
`,
        output: 'SIGSEGV: page is read-only, still holds A\n',
      },
      {
        title: 'Lock a page read-only, then unlock it',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <sys/mman.h>
#include <unistd.h>

int main(void) {
    size_t page = (size_t)sysconf(_SC_PAGESIZE);
    char *p = mmap(NULL, page, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (p == MAP_FAILED) return 1;
    strcpy(p, "config v1");
    if (mprotect(p, page, PROT_READ) == -1) { perror("mprotect"); return 1; }
    printf("read-only, still readable: %s\\n", p);
    if (mprotect(p, page, PROT_READ | PROT_WRITE) == -1) return 1;
    p[8] = '2';
    printf("writable again: %s\\n", p);
    munmap(p, page);
    return 0;
}
`,
        output: 'read-only, still readable: config v1\nwritable again: config v2\n',
        note: 'Reading is still allowed while the page is PROT_READ; restoring PROT_WRITE makes writes legal again.',
      },
      {
        title: 'Errors: unaligned address and unmapped range',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <sys/mman.h>
#include <unistd.h>

int main(void) {
    size_t page = (size_t)sysconf(_SC_PAGESIZE);
    char *p = mmap(NULL, 2 * page, PROT_READ, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (p == MAP_FAILED) return 1;
    if (munmap(p + page, page) == -1) return 1;     /* second page is gone */
    if (mprotect(p + 1, page, PROT_READ) == -1 && errno == EINVAL)
        printf("unaligned addr: EINVAL\\n");
    if (mprotect(p, 2 * page, PROT_READ) == -1 && errno == ENOMEM)
        printf("range with a hole: ENOMEM\\n");
    munmap(p, page);
    return 0;
}
`,
        output: 'unaligned addr: EINVAL\nrange with a hole: ENOMEM\n',
        note: 'addr must be page-aligned (EINVAL), and every page in the range must be mapped (ENOMEM).',
      },
    ],
    behavior: [
      'Returns 0 on success, -1 with errno: EINVAL (addr not page aligned or bad prot bits), ENOMEM (range not fully mapped, or too many VMAs after splitting), EACCES (PROT_WRITE on a shared mapping of a read-only file, or PROT_EXEC on a noexec mount).',
      'Violations deliver SIGSEGV (si_code SEGV_ACCERR); the default action kills the process with a core dump.',
      'On x86-64, PROT_WRITE implies PROT_READ in hardware; PROT_EXEC is enforced with the NX bit.',
      'len is rounded up to whole pages.',
    ],
    mistakes: [
      'Calling mprotect on memory from malloc: it is not page aligned and shares pages with other allocations. Use mmap or aligned_alloc with a page-size alignment and size.',
      'Making a page writable and executable at the same time for JIT code: hardened kernels refuse it and it is a security risk. Write first, then switch to PROT_READ|PROT_EXEC.',
      'Returning normally from a SIGSEGV handler: the faulting instruction runs again and faults forever. Fix the protection in the handler or jump out with siglongjmp.',
    ],
    related: ['sys-mmap', 'sys-munmap', 'sys-sigaction'],
    lessons: ['m9-mmap', 'm8-paging', 'm10-coredump'],
    aliases: ['PROT_READ', 'PROT_WRITE', 'PROT_EXEC', 'PROT_NONE', 'guard page', 'W^X', 'SIGSEGV', 'NX bit', 'syscall'],
  },
  // ──────────────────────────────── Signals ────────────────────────────────
  {
    id: 'sys-kill',
    name: 'kill',
    cat: 'syscall',
    group: 'Signals',
    header: '<signal.h>',
    syntax: 'int kill(pid_t pid, int sig);\nint raise(int sig);',
    summary: 'Sends a signal to a process (or a process group); despite the name it can send any signal, not only deadly ones.',
    explain: [
      '`kill` (syscall **62**: `rdi = pid`, `rsi = sig`) marks the signal as pending on the target and wakes it if it is sleeping interruptibly. The signal is acted upon when the target next returns from the kernel to user space: it runs the handler, ignores it, or performs the default action (terminate, terminate with core dump, stop, continue). `SIGKILL` (9) and `SIGSTOP` (19) cannot be caught, blocked or ignored.',
      '`pid > 0` targets one process; `pid == 0` every process in the caller\'s process group; `pid == -1` every process the caller may signal (except init); `pid < -1` the process group `-pid`. `sig == 0` sends nothing but still performs the existence and permission check, a common "is this process alive?" test (`ESRCH` means no such process). An unprivileged sender needs the same real or effective UID as the target.',
      '`raise(sig)` sends a signal to the calling thread (glibc uses `tgkill`). A process that sends a signal to itself with `kill` has it delivered before `kill` returns if it is not blocked.',
    ],
    examples: [
      {
        title: 'Terminate a child with SIGTERM',
        code: `#define _GNU_SOURCE
#include <signal.h>
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    fflush(stdout);
    pid_t pid = fork();
    if (pid == -1) return 1;
    if (pid == 0) {
        for (;;) pause();              /* wait for a signal */
    }
    printf("child alive: %s\\n", kill(pid, 0) == 0 ? "yes" : "no");
    kill(pid, SIGTERM);
    int st;
    waitpid(pid, &st, 0);
    if (WIFSIGNALED(st)) printf("child terminated by signal %d\\n", WTERMSIG(st));
    return 0;
}
`,
        output: 'child alive: yes\nchild terminated by signal 15\n',
      },
      {
        title: 'No such process: ESRCH',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    pid_t pid = fork();
    if (pid == -1) return 1;
    if (pid == 0) _exit(0);
    waitpid(pid, NULL, 0);             /* reaped: the pid no longer exists */
    if (kill(pid, 0) == -1 && errno == ESRCH) printf("ESRCH: process is gone\\n");
    return 0;
}
`,
        output: 'ESRCH: process is gone\n',
      },
      {
        title: 'Signal yourself',
        code: `#define _GNU_SOURCE
#include <signal.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

static volatile sig_atomic_t got;

static void on_usr1(int sig) { got = sig; }

int main(void) {
    struct sigaction sa;
    memset(&sa, 0, sizeof sa);
    sa.sa_handler = on_usr1;
    if (sigaction(SIGUSR1, &sa, NULL) == -1) return 1;
    if (kill(getpid(), SIGUSR1) == -1) { perror("kill"); return 1; }
    printf("handler ran: %s (signal %d)\\n", got ? "yes" : "no", (int)got);
    return 0;
}
`,
        output: 'handler ran: yes (signal 10)\n',
        note: 'When a process signals itself and the signal is not blocked, it is delivered before kill returns, so the flag is already set on the next line.',
      },
    ],
    behavior: [
      'Returns 0 if at least one signal was sent, -1 with errno: EINVAL (invalid signal number), EPERM (no permission for any target), ESRCH (no such process or group; a zombie still counts as existing until reaped).',
      'Signals are not queued: several sends of the same standard signal while it is pending are delivered once. Real-time signals (SIGRTMIN..SIGRTMAX) are queued.',
      'x86-64: kill is 62, tgkill (used by raise and pthread_kill) is 234.',
      'SIGKILL and SIGSTOP cannot be handled; SIGTERM (15) is the polite request to exit, SIGINT (2) is Ctrl-C.',
    ],
    mistakes: [
      'kill(0, SIG) or kill(-1, SIG) after a failed fork returned -1 into pid: this signals your whole process group or every process you own. Always check fork\'s result.',
      'Using SIGKILL first: the target cannot clean up (temp files, sockets). Send SIGTERM, wait a while, then SIGKILL.',
      'Assuming two kills deliver two signals: standard signals coalesce. Count events another way (a pipe, or real-time signals).',
    ],
    related: ['sys-sigaction', 'sys-waitpid', 'sys-getpid', 'sys-fork'],
    lessons: ['m9-signals', 'm8-process'],
    aliases: ['raise', 'tgkill', 'send signal', 'SIGTERM', 'SIGKILL', 'SIGINT', 'ESRCH', 'kill -9', 'syscall'],
  },
  {
    id: 'sys-sigaction',
    name: 'sigaction',
    cat: 'syscall',
    group: 'Signals',
    header: '<signal.h>',
    syntax: 'int sigaction(int sig, const struct sigaction *act, struct sigaction *oldact);\nsighandler_t signal(int sig, sighandler_t handler);',
    summary: 'Sets what a process does when a signal arrives: run a handler function, ignore it, or take the default action.',
    explain: [
      'Fill a `struct sigaction` with `sa_handler` (a function `void h(int)`, or `SIG_IGN` / `SIG_DFL`), `sa_mask` (extra signals blocked while the handler runs; the signal itself is blocked automatically) and `sa_flags`: `SA_RESTART` (automatically restart slow system calls such as `read` instead of failing with `EINTR`), `SA_SIGINFO` (use `sa_sigaction(int, siginfo_t *, void *)` to get the sender\'s PID, fault address and more), `SA_NOCLDSTOP`, `SA_RESETHAND`.',
      'The kernel call is **`rt_sigaction`** (syscall **13**: `rdi = sig`, `rsi = act`, `rdx = oldact`, `r10 = sizeof(sigset_t)` = 8). glibc also fills `sa_restorer` with a small trampoline that calls `rt_sigreturn` (15): when a signal is delivered the kernel saves the interrupted registers on the user stack, jumps to your handler, and the handler\'s return goes to the trampoline, which asks the kernel to restore the saved context.',
      'A handler can run between any two instructions of your program, so it may only call **async-signal-safe** functions (`write`, `_exit`, `kill`, ... — not `printf` or `malloc`) and should normally just set a `volatile sig_atomic_t` flag that the main loop checks.',
      '`signal()` is the older, simpler interface. glibc gives it BSD semantics (handler stays installed, `SA_RESTART` set), but other systems reset the handler after one delivery; prefer `sigaction` for portable, predictable behaviour.',
    ],
    examples: [
      {
        title: 'A handler that sets a flag',
        code: `#define _GNU_SOURCE
#include <signal.h>
#include <stdio.h>
#include <unistd.h>

static volatile sig_atomic_t got = 0;
static void on_usr1(int sig) { got = sig; }

int main(void) {
    struct sigaction sa = { .sa_handler = on_usr1, .sa_flags = SA_RESTART };
    sigemptyset(&sa.sa_mask);
    if (sigaction(SIGUSR1, &sa, NULL) == -1) { perror("sigaction"); return 1; }

    kill(getpid(), SIGUSR1);           /* delivered before kill returns */
    if (got == SIGUSR1) printf("handler ran for SIGUSR1\\n");
    return 0;
}
`,
        output: 'handler ran for SIGUSR1\n',
      },
      {
        title: 'Without SA_RESTART a blocking read fails with EINTR',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <string.h>
#include <sys/time.h>
#include <unistd.h>

static void on_alarm(int sig) { (void)sig; }

int main(void) {
    struct sigaction sa = { .sa_handler = on_alarm, .sa_flags = 0 };   /* no SA_RESTART */
    sigemptyset(&sa.sa_mask);
    sigaction(SIGALRM, &sa, NULL);

    struct itimerval t = { .it_value = { .tv_sec = 0, .tv_usec = 50000 } };  /* 50 ms */
    setitimer(ITIMER_REAL, &t, NULL);

    int p[2];
    if (pipe(p) == -1) return 1;
    char c;
    ssize_t n = read(p[0], &c, 1);     /* blocks: nobody writes */
    if (n == -1) printf("read: %s\\n", strerror(errno));
    return 0;
}
`,
        output: 'read: Interrupted system call\n',
      },
      {
        title: 'Ignore a signal, then restore the old action',
        code: `#define _GNU_SOURCE
#include <signal.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    struct sigaction ign, old;
    memset(&ign, 0, sizeof ign);
    ign.sa_handler = SIG_IGN;
    if (sigaction(SIGUSR2, &ign, &old) == -1) { perror("sigaction"); return 1; }
    printf("previous action was SIG_DFL: %s\\n", old.sa_handler == SIG_DFL ? "yes" : "no");
    if (raise(SIGUSR2) != 0) return 1;          /* ignored: nothing happens */
    printf("still running after raise\\n");
    if (sigaction(SIGUSR2, &old, NULL) == -1) return 1;
    struct sigaction now;
    if (sigaction(SIGUSR2, NULL, &now) == -1) return 1;
    printf("restored to SIG_DFL: %s\\n", now.sa_handler == SIG_DFL ? "yes" : "no");
    return 0;
}
`,
        output: 'previous action was SIG_DFL: yes\nstill running after raise\nrestored to SIG_DFL: yes\n',
        note: 'Passing a third argument saves the previous action, so a library can change a disposition temporarily and put it back.',
      },
    ],
    behavior: [
      'Returns 0 on success, -1 with errno EINVAL (invalid signal, or an attempt to catch SIGKILL or SIGSTOP) or EFAULT.',
      'oldact (if not NULL) receives the previous disposition, so it can be restored later.',
      'Handlers are inherited by fork and reset to SIG_DFL by execve; SIG_IGN survives execve.',
      'x86-64: rt_sigaction is 13, rt_sigreturn is 15, rt_sigprocmask (sigprocmask) is 14.',
      'Setting SIGCHLD to SIG_IGN makes the kernel reap children automatically (no zombies, waitpid fails with ECHILD).',
    ],
    mistakes: [
      'Calling printf, malloc or exit inside a handler: they take locks and may deadlock or corrupt state. Set a volatile sig_atomic_t flag (or write() a byte to a pipe) and do the work in the main loop.',
      'Leaving sa_mask and sa_flags uninitialised in a stack struct sigaction: zero-initialise it ({0} or memset) and call sigemptyset(&sa.sa_mask).',
      'Not handling EINTR when SA_RESTART is off (or for calls never restarted, such as poll, epoll_wait, nanosleep): loop on errno == EINTR.',
      'Saving errno incorrectly: a handler that calls write can change errno seen by the interrupted code. Save errno at the start of the handler and restore it at the end.',
    ],
    related: ['sys-kill', 'sys-waitpid', 'sys-read', 'sys-mprotect', 'sys-nanosleep'],
    lessons: ['m9-signals', 'm8-syscall'],
    aliases: ['signal', 'signal handler', 'rt_sigaction', 'SA_RESTART', 'SA_SIGINFO', 'sig_atomic_t', 'EINTR', 'SIG_IGN', 'SIG_DFL', 'async-signal-safe', 'syscall'],
  },
  // ─────────────────────── Inter-process communication ───────────────────────
  {
    id: 'sys-pipe',
    name: 'pipe',
    cat: 'syscall',
    group: 'Inter-process communication',
    header: '<unistd.h>',
    syntax: 'int pipe(int fds[2]);\nint pipe2(int fds[2], int flags);',
    summary: 'Creates a one-way kernel byte channel: fds[0] is the read end and fds[1] the write end.',
    explain: [
      '`pipe` (syscall **22**; `pipe2` is **293** and accepts `O_CLOEXEC` and `O_NONBLOCK`) allocates a ring buffer in the kernel — 64 KiB by default on Linux, adjustable with `fcntl(F_SETPIPE_SZ)` — and two descriptors. Bytes written to `fds[1]` are read from `fds[0]` in order. There are no message boundaries: it is a byte stream.',
      'Blocking rules: a reader blocks while the pipe is empty and gets **0 (EOF)** once it is empty **and every write end is closed**; a writer blocks while the buffer is full, and if **no read end** is open it receives `SIGPIPE` (default action: terminate) or, if that is ignored, the error `EPIPE`. Writes of at most `PIPE_BUF` (4096) bytes are atomic.',
      'Pipes connect related processes: create the pipe, `fork`, and each side closes the end it does not use. A shell pipeline `a | b` does exactly that, plus `dup2` so the pipe becomes stdout of `a` and stdin of `b`. Closing unused ends is essential: as long as any copy of the write end is open (even in the reader itself), the reader never sees EOF.',
    ],
    examples: [
      {
        title: 'Parent sends to child',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int fds[2];
    if (pipe(fds) == -1) { perror("pipe"); return 1; }
    fflush(stdout);
    pid_t pid = fork();
    if (pid == -1) return 1;
    if (pid == 0) {                      /* child: reader */
        close(fds[1]);
        char buf[64];
        size_t total = 0;
        ssize_t n;
        while ((n = read(fds[0], buf + total, sizeof buf - 1 - total)) > 0) total += (size_t)n;
        buf[total] = '\\0';
        printf("child read until EOF: %s\\n", buf);
        fflush(stdout);
        _exit(0);
    }
    close(fds[0]);                       /* parent: writer */
    const char *msg = "through the pipe";
    if (write(fds[1], msg, strlen(msg)) == -1) return 1;
    close(fds[1]);                       /* gives the child EOF */
    waitpid(pid, NULL, 0);
    return 0;
}
`,
        output: 'child read until EOF: through the pipe\n',
      },
      {
        title: 'Capture a command\'s output',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) == -1 || fflush(stdout) == EOF) return 1;
    pid_t pid = fork();
    if (pid == -1) return 1;
    if (pid == 0) {
        if (dup2(p[1], STDOUT_FILENO) == -1) _exit(127);
        close(p[0]), close(p[1]);
        execl("/bin/sh", "sh", "-c", "echo one; echo two", (char *)NULL);
        _exit(127);
    }
    close(p[1]);
    char buf[64];
    ssize_t n, total = 0;
    while ((n = read(p[0], buf + total, sizeof buf - 1 - (size_t)total)) > 0) total += n;
    close(p[0]);
    if (waitpid(pid, NULL, 0) == -1) return 1;
    printf("captured %zd bytes:\\n%.*s", total, (int)total, buf);
    return 0;
}
`,
        output: 'captured 8 bytes:\none\ntwo\n',
        note: 'The child points its stdout at the pipe with dup2 before exec. The parent closes its write end, or read would never see end of file.',
      },
      {
        title: 'A full pipe: EAGAIN with O_NONBLOCK (Linux)',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe2(p, O_NONBLOCK) == -1) { perror("pipe2"); return 1; }
    char chunk[1024] = { 0 };
    long total = 0;
    ssize_t n;
    while ((n = write(p[1], chunk, sizeof chunk)) > 0) total += n;
    if (n == -1 && errno == EAGAIN)
        printf("pipe full after %ld bytes: EAGAIN\\n", total);
    printf("F_GETPIPE_SZ = %d\\n", fcntl(p[1], F_GETPIPE_SZ));
    close(p[0]);
    close(p[1]);
    return 0;
}
`,
        output: 'pipe full after 65536 bytes: EAGAIN\nF_GETPIPE_SZ = 65536\n',
        note: 'Nobody reads, so writes succeed until the pipe buffer is full: 65536 bytes by default on Linux. A blocking writer would sleep there; a non-blocking one gets EAGAIN.',
      },
    ],
    behavior: [
      'Returns 0 and fills fds[0] (read end) and fds[1] (write end), or -1 with errno EMFILE/ENFILE (descriptor limits), EFAULT, EINVAL (bad pipe2 flags).',
      'Default capacity is 65536 bytes (16 pages); a write to a full pipe blocks, or fails with EAGAIN with O_NONBLOCK.',
      'read returns 0 only when the pipe is empty and no write end remains open anywhere.',
      'Writing with no reader raises SIGPIPE; with SIGPIPE ignored, write fails with EPIPE.',
      'Pipes cannot seek (lseek gives ESPIPE); named pipes (FIFOs, mkfifo) give the same object a filesystem name for unrelated processes.',
    ],
    mistakes: [
      'Not closing the write end in the reading process (or in other children): read never returns 0 and the program hangs. Close every unused end right after fork.',
      'Writing more than the pipe can hold before anyone reads, in a single-process test: write blocks forever. Keep test data small or read concurrently.',
      'Expecting one read per write: pipes merge writes into a byte stream. Frame your messages or read until EOF.',
    ],
    related: ['sys-socketpair', 'sys-fork', 'sys-dup2', 'sys-read', 'sys-write', 'sys-close'],
    lessons: ['m9-pipes', 'm9-minishell', 'm9-fork'],
    aliases: ['pipe2', 'pipeline', 'FIFO', 'mkfifo', 'EOF', 'SIGPIPE', 'EPIPE', 'PIPE_BUF', 'IPC', 'syscall'],
  },
  {
    id: 'sys-socketpair',
    name: 'socketpair',
    cat: 'syscall',
    group: 'Inter-process communication',
    header: '<sys/socket.h>',
    syntax: 'int socketpair(int domain, int type, int protocol, int sv[2]);',
    summary: 'Creates two connected Unix domain sockets: a bidirectional channel, unlike a one-way pipe.',
    explain: [
      '`socketpair` (syscall **53**: `rdi = domain`, `rsi = type`, `rdx = protocol`, `r10 = sv`) returns two sockets already connected to each other. On Linux the only supported domain is **`AF_UNIX`** (also called `AF_LOCAL`). Whatever is written to `sv[0]` is read from `sv[1]` and vice versa, so one pair replaces two pipes.',
      '`type` chooses the semantics: `SOCK_STREAM` is a byte stream like a pipe or TCP; `SOCK_DGRAM` preserves message boundaries (each `send` is received by exactly one `recv`); `SOCK_SEQPACKET` is connection-oriented and preserves boundaries. OR in `SOCK_CLOEXEC` and `SOCK_NONBLOCK` to set those flags atomically.',
      'Because they are real sockets, a socketpair also supports `send`/`recv` flags, `shutdown`, and passing **file descriptors** between processes with `sendmsg` and `SCM_RIGHTS` ancillary data. The usual pattern is the same as a pipe: create, `fork`, each process closes one end.',
    ],
    examples: [
      {
        title: 'Request and reply between parent and child',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int sv[2];
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, sv) == -1) { perror("socketpair"); return 1; }
    fflush(stdout);
    pid_t pid = fork();
    if (pid == -1) return 1;
    if (pid == 0) {                          /* child uses sv[1] */
        close(sv[0]);
        char buf[16];
        ssize_t n = read(sv[1], buf, sizeof buf);
        if (n == 4 && write(sv[1], "pong", 4) == 4) _exit(0);
        _exit(1);
    }
    close(sv[1]);                            /* parent uses sv[0] */
    char buf[16];
    if (write(sv[0], "ping", 4) != 4) return 1;
    ssize_t n = read(sv[0], buf, sizeof buf);
    waitpid(pid, NULL, 0);
    printf("parent sent ping, got %.*s\\n", (int)n, buf);
    return 0;
}
`,
        output: 'parent sent ping, got pong\n',
      },
      {
        title: 'SOCK_DGRAM keeps message boundaries',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int sv[2];
    if (socketpair(AF_UNIX, SOCK_DGRAM, 0, sv) == -1) return 1;
    if (send(sv[0], "one", 3, 0) != 3 || send(sv[0], "three", 5, 0) != 5) return 1;
    char buf[32];
    for (int i = 0; i < 2; i++) {
        ssize_t n = recv(sv[1], buf, sizeof buf, 0);
        printf("message %d: %zd bytes: %.*s\\n", i + 1, n, (int)n, buf);
    }
    close(sv[0]);
    close(sv[1]);
    return 0;
}
`,
        output: 'message 1: 3 bytes: one\nmessage 2: 5 bytes: three\n',
      },
      {
        title: 'shutdown(SHUT_WR): end of file in one direction only',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int sv[2];
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, sv) == -1) { perror("socketpair"); return 1; }
    if (write(sv[0], "request", 7) != 7) return 1;
    if (shutdown(sv[0], SHUT_WR) == -1) return 1;
    char buf[16];
    ssize_t n = read(sv[1], buf, sizeof buf);
    printf("b got %zd bytes: %.*s\\n", n, (int)(n > 0 ? n : 0), buf);
    printf("b reads again: %zd (EOF)\\n", read(sv[1], buf, sizeof buf));
    if (write(sv[1], "reply", 5) != 5) return 1;
    n = read(sv[0], buf, sizeof buf);
    printf("a still receives: %.*s\\n", (int)(n > 0 ? n : 0), buf);
    close(sv[0]);
    close(sv[1]);
    return 0;
}
`,
        output: 'b got 7 bytes: request\nb reads again: 0 (EOF)\na still receives: reply\n',
        note: 'After shutting down the write side of a, b reads 0 (end of file), but b can still send to a. close would end both directions.',
      },
    ],
    behavior: [
      'Returns 0 and fills sv[0], sv[1]; -1 with errno EAFNOSUPPORT (domain other than AF_UNIX), EPROTONOSUPPORT, EOPNOTSUPP, EMFILE, ENFILE, EFAULT.',
      'Both ends are readable and writable; closing one makes reads on the other return 0 and writes fail with EPIPE (plus SIGPIPE unless MSG_NOSIGNAL).',
      'SOCK_DGRAM and SOCK_SEQPACKET preserve message boundaries; SOCK_STREAM does not.',
      'Descriptors and credentials can be passed over it with sendmsg (SCM_RIGHTS, SCM_CREDENTIALS).',
    ],
    mistakes: [
      'Both processes using the same end: they read their own data. Give one end to each process and close the other after fork.',
      'Expecting socketpair(AF_INET, ...) to work: Linux supports only AF_UNIX. For TCP use socket, bind, listen, connect.',
      'Forgetting _GNU_SOURCE or _DEFAULT_SOURCE with -std=c17 and getting implicit declarations: define it before the includes.',
    ],
    related: ['sys-pipe', 'sys-socket', 'sys-send', 'sys-recv', 'sys-fork'],
    lessons: ['m9-unix-sockets', 'm9-pipes'],
    aliases: ['AF_UNIX', 'AF_LOCAL', 'unix socket', 'bidirectional pipe', 'SCM_RIGHTS', 'SOCK_SEQPACKET', 'IPC', 'syscall'],
  },
  // ──────────────────────────────── Sockets ────────────────────────────────
  {
    id: 'sys-socket',
    name: 'socket',
    cat: 'syscall',
    group: 'Sockets',
    header: '<sys/socket.h>',
    syntax: 'int socket(int domain, int type, int protocol);',
    summary: 'Creates an unconnected communication endpoint (TCP, UDP, Unix, raw, netlink...) and returns a file descriptor for it.',
    explain: [
      '`socket` (syscall **41**: `rdi = domain`, `rsi = type`, `rdx = protocol`) allocates a kernel `struct socket` plus the protocol\'s state (for TCP a `struct sock` with send and receive queues) and wraps it in a file, so the result is an ordinary descriptor: `read`, `write`, `close`, `poll` and `dup` all work on it.',
      '`domain` (address family) picks the protocol family: `AF_INET` (IPv4), `AF_INET6`, `AF_UNIX` (local), `AF_PACKET` (raw Ethernet frames), `AF_NETLINK` (talk to the kernel). `type` picks the semantics: `SOCK_STREAM` (reliable byte stream; TCP for AF_INET), `SOCK_DGRAM` (individual datagrams; UDP), `SOCK_RAW`. `protocol` is usually 0 for "the default for this type". OR `SOCK_NONBLOCK` and `SOCK_CLOEXEC` into `type` to set those flags atomically.',
      'A new socket has no address and no peer. A **server** then calls `bind` → `listen` → `accept`; a **client** calls `connect` (the kernel picks a local port automatically). UDP sockets can skip connect and name the destination on each `sendto`.',
    ],
    examples: [
      {
        title: 'UDP: send a datagram to yourself',
        code: `#define _GNU_SOURCE
#include <arpa/inet.h>
#include <netinet/in.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int s = socket(AF_INET, SOCK_DGRAM | SOCK_CLOEXEC, 0);
    if (s == -1) { perror("socket"); return 1; }
    struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons(0) };
    a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    socklen_t len = sizeof a;
    if (bind(s, (struct sockaddr *)&a, sizeof a) == -1 ||
        getsockname(s, (struct sockaddr *)&a, &len) == -1) return 1;   /* learn the port */

    if (sendto(s, "hi", 2, 0, (struct sockaddr *)&a, sizeof a) != 2) return 1;
    char buf[16], ip[INET_ADDRSTRLEN];
    struct sockaddr_in from;
    socklen_t flen = sizeof from;
    ssize_t n = recvfrom(s, buf, sizeof buf, 0, (struct sockaddr *)&from, &flen);
    printf("got %zd bytes \\"%.*s\\" from %s\\n", n, (int)n, buf,
           inet_ntop(AF_INET, &from.sin_addr, ip, sizeof ip));
    close(s);
    return 0;
}
`,
        output: 'got 2 bytes "hi" from 127.0.0.1\n',
      },
      {
        title: 'Unsupported family: EAFNOSUPPORT',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int tcp = socket(AF_INET, SOCK_STREAM, 0);
    printf("TCP socket: %s\\n", tcp >= 0 ? "ok" : "failed");
    if (tcp >= 0) close(tcp);
    if (socket(12345, SOCK_STREAM, 0) == -1) printf("bad family: %s\\n", strerror(errno));
    return 0;
}
`,
        output: 'TCP socket: ok\nbad family: Address family not supported by protocol\n',
      },
      {
        title: 'Flags in the type argument (Linux)',
        code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int plain = socket(AF_INET, SOCK_STREAM, 0);
    int flagged = socket(AF_INET, SOCK_STREAM | SOCK_NONBLOCK | SOCK_CLOEXEC, 0);
    if (plain == -1 || flagged == -1) { perror("socket"); return 1; }
    int s[2] = { plain, flagged };
    for (int i = 0; i < 2; i++) {
        int fl = fcntl(s[i], F_GETFL), fd = fcntl(s[i], F_GETFD);
        if (fl == -1 || fd == -1) return 1;
        printf("%-8s nonblock=%d cloexec=%d\\n", i ? "flagged" : "plain",
               (fl & O_NONBLOCK) != 0, (fd & FD_CLOEXEC) != 0);
        close(s[i]);
    }
    return 0;
}
`,
        output: 'plain    nonblock=0 cloexec=0\nflagged  nonblock=1 cloexec=1\n',
        note: 'SOCK_NONBLOCK and SOCK_CLOEXEC set both flags atomically at creation, saving two fcntl calls and closing the race with a concurrent fork and exec.',
      },
    ],
    behavior: [
      'Returns a new descriptor (lowest free number), or -1 with errno: EAFNOSUPPORT, EPROTONOSUPPORT, EINVAL (unknown type or flags), EACCES/EPERM (e.g. SOCK_RAW without CAP_NET_RAW), EMFILE, ENFILE, ENOBUFS/ENOMEM.',
      'x86-64 syscall 41; the socket API calls are 41 socket, 42 connect, 43 accept, 44 sendto, 45 recvfrom, 49 bind, 50 listen, 53 socketpair, 54 setsockopt, 288 accept4.',
      'The socket is blocking unless SOCK_NONBLOCK (or fcntl O_NONBLOCK) is set.',
      'close() on a TCP socket starts the FIN handshake; the connection may linger in TIME_WAIT afterwards.',
    ],
    mistakes: [
      'Mixing families: AF_INET socket with a struct sockaddr_in6, or sizeof(struct sockaddr) for an IPv6 address. Use the struct that matches the family and pass its exact size.',
      'Leaving fields of sockaddr_in uninitialised (sin_zero, or garbage in sin_addr): initialise with = { .sin_family = AF_INET, ... } or memset to 0.',
      'Assuming SOCK_STREAM keeps message boundaries: it does not. Use framing, or SOCK_DGRAM/SOCK_SEQPACKET if you need messages.',
    ],
    related: ['sys-bind', 'sys-listen', 'sys-accept', 'sys-connect', 'sys-send', 'sys-recv', 'sys-setsockopt', 'sys-htons', 'sys-socketpair'],
    lessons: ['m11-sockets', 'm11-tcpudp', 'm11-l4'],
    aliases: ['AF_INET', 'AF_INET6', 'SOCK_STREAM', 'SOCK_DGRAM', 'SOCK_RAW', 'tcp', 'udp', 'network socket', 'BSD sockets', 'syscall'],
  },
  {
    id: 'sys-bind',
    name: 'bind',
    cat: 'syscall',
    group: 'Sockets',
    header: '<sys/socket.h>',
    syntax: 'int bind(int sockfd, const struct sockaddr *addr, socklen_t addrlen);',
    summary: 'Assigns a local address (IP address and port, or a Unix socket path) to a socket.',
    explain: [
      '`bind` (syscall **49**: `rdi = fd`, `rsi = addr`, `rdx = addrlen`) gives the socket its local name. A server binds to a well-known port so clients can find it; clients usually skip `bind` and let `connect` choose an ephemeral port. Because one function serves every family, it takes a generic `struct sockaddr *`: fill the specific structure (`struct sockaddr_in` for IPv4, `sockaddr_in6`, `sockaddr_un`) and cast its address, passing its real size.',
      'Port and address must be in **network byte order**: `sin_port = htons(8080)`, `sin_addr.s_addr = htonl(INADDR_ANY)` (all local interfaces) or `htonl(INADDR_LOOPBACK)` (127.0.0.1 only). Port **0** asks the kernel to pick a free port; read it back with `getsockname`.',
      'A port can normally be bound by only one socket: a second bind fails with **`EADDRINUSE`**. After a server closes, its old connections sit in TIME_WAIT for about a minute and also block a new bind of that port, which is why servers set `SO_REUSEADDR` before `bind`. Ports below 1024 need `CAP_NET_BIND_SERVICE` (`EACCES`).',
    ],
    examples: [
      {
        title: 'Port 0, getsockname and EADDRINUSE',
        code: `#define _GNU_SOURCE
#include <arpa/inet.h>
#include <errno.h>
#include <netinet/in.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int a = socket(AF_INET, SOCK_STREAM, 0);
    struct sockaddr_in addr = { .sin_family = AF_INET, .sin_port = htons(0) };
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    if (a == -1 || bind(a, (struct sockaddr *)&addr, sizeof addr) == -1 || listen(a, 4) == -1) return 1;

    socklen_t len = sizeof addr;
    getsockname(a, (struct sockaddr *)&addr, &len);
    printf("kernel chose a port: %s\\n", ntohs(addr.sin_port) != 0 ? "yes" : "no");

    int b = socket(AF_INET, SOCK_STREAM, 0);
    if (bind(b, (struct sockaddr *)&addr, sizeof addr) == -1)
        printf("second bind: %s (EADDRINUSE=%d)\\n", strerror(errno), errno == EADDRINUSE);
    close(b);
    close(a);
    return 0;
}
`,
        output: 'kernel chose a port: yes\nsecond bind: Address already in use (EADDRINUSE=1)\n',
      },
      {
        title: 'Bind a UNIX domain socket to a path',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <unistd.h>

int main(void) {
    struct sockaddr_un a = { .sun_family = AF_UNIX };
    strcpy(a.sun_path, "app.sock");
    int s = socket(AF_UNIX, SOCK_STREAM, 0), t = socket(AF_UNIX, SOCK_STREAM, 0);
    if (s == -1 || t == -1) return 1;
    if (bind(s, (struct sockaddr *)&a, sizeof a) == -1) { perror("bind"); return 1; }
    struct stat st;
    printf("socket file created: %d\\n", stat("app.sock", &st) == 0 && S_ISSOCK(st.st_mode));
    close(s);
    if (bind(t, (struct sockaddr *)&a, sizeof a) == -1 && errno == EADDRINUSE)
        printf("path still exists after close: EADDRINUSE\\n");
    close(t);
    unlink("app.sock");
    return 0;
}
`,
        output: 'socket file created: 1\npath still exists after close: EADDRINUSE\n',
        note: 'Binding an AF_UNIX socket creates a socket file; the name stays after close, so unlink it, or the next bind fails with EADDRINUSE.',
      },
      {
        title: 'An address this host does not have: EADDRNOTAVAIL',
        code: `#define _GNU_SOURCE
#include <arpa/inet.h>
#include <errno.h>
#include <netinet/in.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

static void try_bind(const char *ip) {
    int s = socket(AF_INET, SOCK_DGRAM, 0);
    if (s == -1) return;
    struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = 0 };
    if (inet_pton(AF_INET, ip, &a.sin_addr) != 1) { close(s); return; }
    int rc = bind(s, (struct sockaddr *)&a, sizeof a);
    printf("%-10s %s\\n", ip, rc == 0 ? "ok" : errno == EADDRNOTAVAIL ? "EADDRNOTAVAIL" : "other error");
    close(s);
}

int main(void) {
    try_bind("127.0.0.1");
    try_bind("192.0.2.1");
    return 0;
}
`,
        output: '127.0.0.1  ok\n192.0.2.1  EADDRNOTAVAIL\n',
        note: '192.0.2.1 is reserved for documentation and is not configured on the machine, so the kernel refuses to bind to it. 127.0.0.1 always works.',
      },
    ],
    behavior: [
      'Returns 0 on success, -1 with errno: EADDRINUSE (address/port taken, including by TIME_WAIT connections without SO_REUSEADDR), EADDRNOTAVAIL (IP not assigned to any local interface), EACCES (port < 1024 without privilege, or Unix path not writable), EINVAL (socket already bound, or bad addrlen), EBADF, ENOTSOCK.',
      'A socket can be bound only once.',
      'For AF_UNIX, bind creates a socket file at the path; it must not exist yet (EADDRINUSE) and must be unlinked when done.',
      'Port 0 means "any free ephemeral port" (range in /proc/sys/net/ipv4/ip_local_port_range).',
    ],
    mistakes: [
      'Writing sin_port = 8080 without htons: on x86-64 the server listens on port 36895 (0x901F). Always convert with htons/htonl.',
      'Restarting a server and getting EADDRINUSE for a minute: set SO_REUSEADDR with setsockopt before bind.',
      'Passing sizeof(struct sockaddr) for a sockaddr_in6 or sockaddr_un: pass sizeof the actual structure.',
    ],
    related: ['sys-socket', 'sys-listen', 'sys-setsockopt', 'sys-htons', 'sys-connect'],
    lessons: ['m11-sockets', 'm11-tcpudp', 'm11-byteorder'],
    aliases: ['EADDRINUSE', 'getsockname', 'INADDR_ANY', 'INADDR_LOOPBACK', 'sockaddr_in', 'port', 'tcp server', 'syscall'],
  },
  {
    id: 'sys-listen',
    name: 'listen',
    cat: 'syscall',
    group: 'Sockets',
    header: '<sys/socket.h>',
    syntax: 'int listen(int sockfd, int backlog);',
    summary: 'Turns a bound TCP (or Unix stream) socket into a passive listening socket that the kernel completes connections for.',
    explain: [
      '`listen` (syscall **50**: `rdi = fd`, `rsi = backlog`) moves a TCP socket into the LISTEN state. From then on the **kernel** answers incoming SYNs and performs the three-way handshake by itself, without your program running. Fully established connections wait in the **accept queue** until `accept` takes them out.',
      '`backlog` limits the length of that accept queue. It is silently capped at `/proc/sys/net/core/somaxconn` (4096 on recent kernels); passing `SOMAXCONN` asks for the maximum. When the queue is full, Linux drops new SYNs (the client retries) rather than refusing them. Half-open connections (SYN received, handshake not done) are tracked separately (SYN queue, `tcp_max_syn_backlog`, SYN cookies).',
      'A listening socket never carries data itself; it only produces new connected sockets via `accept`. If you call `listen` on an unbound socket the kernel binds it to a random port first.',
    ],
    examples: [
      {
        title: 'Connections complete before accept is called',
        code: `#define _GNU_SOURCE
#include <arpa/inet.h>
#include <netinet/in.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int srv = socket(AF_INET, SOCK_STREAM, 0);
    struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = 0 };
    a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    socklen_t len = sizeof a;
    if (srv == -1 || bind(srv, (struct sockaddr *)&a, sizeof a) == -1 ||
        listen(srv, SOMAXCONN) == -1 || getsockname(srv, (struct sockaddr *)&a, &len) == -1) return 1;

    int c1 = socket(AF_INET, SOCK_STREAM, 0), c2 = socket(AF_INET, SOCK_STREAM, 0);
    int ok = connect(c1, (struct sockaddr *)&a, sizeof a) == 0 &&
             connect(c2, (struct sockaddr *)&a, sizeof a) == 0;
    printf("both connects finished before any accept: %s\\n", ok ? "yes" : "no");

    int n = 0;
    for (int i = 0; i < 2; i++) {
        int conn = accept(srv, NULL, NULL);    /* taken from the accept queue */
        if (conn >= 0) { n++; close(conn); }
    }
    printf("accepted %d queued connections\\n", n);
    close(c1); close(c2); close(srv);
    return 0;
}
`,
        output: 'both connects finished before any accept: yes\naccepted 2 queued connections\n',
      },
      {
        title: 'socket, bind, listen: a minimal server socket',
        code: `#define _GNU_SOURCE
#include <netinet/in.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    struct sockaddr_in a = { .sin_family = AF_INET, .sin_addr.s_addr = htonl(INADDR_LOOPBACK) };
    socklen_t len = sizeof a;
    int srv = socket(AF_INET, SOCK_STREAM, 0);
    if (srv == -1 || bind(srv, (struct sockaddr *)&a, sizeof a) == -1) return 1;
    if (listen(srv, 16) == -1) { perror("listen"); return 1; }
    if (getsockname(srv, (struct sockaddr *)&a, &len) == -1) return 1;
    printf("listening on 127.0.0.1, port chosen: %s\\n", a.sin_port != 0 ? "yes" : "no");
    int c = socket(AF_INET, SOCK_STREAM, 0);
    if (c == -1) return 1;
    printf("client connect: %s\\n", connect(c, (struct sockaddr *)&a, sizeof a) == 0 ? "ok" : "failed");
    close(c);
    close(srv);
    return 0;
}
`,
        output: 'listening on 127.0.0.1, port chosen: yes\nclient connect: ok\n',
        note: 'After listen the kernel accepts connections on its own; a client connecting before accept is called already succeeds.',
      },
      {
        title: 'listen needs a connection-oriented socket',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <netinet/in.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int u = socket(AF_INET, SOCK_DGRAM, 0);
    if (u == -1) return 1;
    if (listen(u, 1) == -1 && errno == EOPNOTSUPP) printf("listen on UDP: EOPNOTSUPP\\n");
    close(u);

    struct sockaddr_in a = { .sin_family = AF_INET, .sin_addr.s_addr = htonl(INADDR_LOOPBACK) };
    socklen_t len = sizeof a;
    int srv = socket(AF_INET, SOCK_STREAM, 0), c = socket(AF_INET, SOCK_STREAM, 0);
    if (srv == -1 || c == -1 || bind(srv, (struct sockaddr *)&a, sizeof a) == -1) return 1;
    if (getsockname(srv, (struct sockaddr *)&a, &len) == -1) return 1;
    if (connect(c, (struct sockaddr *)&a, sizeof a) == -1 && errno == ECONNREFUSED)
        printf("bound but not listening: ECONNREFUSED\\n");
    close(c);
    close(srv);
    return 0;
}
`,
        output: 'listen on UDP: EOPNOTSUPP\nbound but not listening: ECONNREFUSED\n',
        note: 'UDP has no connections to queue, so listen fails with EOPNOTSUPP. Forgetting listen before connecting gives the client ECONNREFUSED.',
      },
    ],
    behavior: [
      'Returns 0 on success, -1 with errno: EADDRINUSE (another socket already listens on the port), EBADF, ENOTSOCK, EOPNOTSUPP (socket type does not support listen, e.g. SOCK_DGRAM).',
      'backlog is capped at net.core.somaxconn; values <= 0 are treated as a small minimum.',
      'The handshake is completed by the kernel; a client\'s connect succeeds as soon as its connection is queued, even if the server never calls accept.',
      'Calling listen again on a listening socket just updates the backlog.',
    ],
    mistakes: [
      'Calling listen on a UDP socket: datagram sockets have no connections (EOPNOTSUPP). Use recvfrom directly.',
      'Using backlog 1 on a busy server and seeing clients stall for seconds (SYN retries): use SOMAXCONN or a larger value and accept quickly (e.g. in an epoll loop).',
      'Forgetting listen before accept: accept fails with EINVAL.',
    ],
    related: ['sys-bind', 'sys-accept', 'sys-socket', 'sys-connect', 'sys-epoll'],
    lessons: ['m11-tcpudp', 'm11-sockets', 'm9-evserver'],
    aliases: ['backlog', 'SOMAXCONN', 'accept queue', 'SYN queue', 'three-way handshake', 'tcp server', 'syscall'],
  },
  {
    id: 'sys-accept',
    name: 'accept',
    cat: 'syscall',
    group: 'Sockets',
    header: '<sys/socket.h>',
    syntax: 'int accept(int sockfd, struct sockaddr *addr, socklen_t *addrlen);\nint accept4(int sockfd, struct sockaddr *addr, socklen_t *addrlen, int flags);',
    summary: 'Takes the next established connection off a listening socket\'s queue and returns a new socket descriptor for it.',
    explain: [
      '`accept` (syscall **43**; `accept4` is **288** and glibc may use it for both) removes one completed connection from the accept queue and creates a **new socket** for it. The listening socket stays as it was, ready for more clients; the new descriptor is the one you `recv`/`send` on and `close` when the conversation ends. Each connection is identified by the 4-tuple (local IP, local port, remote IP, remote port), so all accepted sockets share the server\'s port.',
      'If `addr` is not NULL the kernel writes the client\'s address there; `*addrlen` must be initialised to the buffer size and is updated to the real size. `accept4` can set `SOCK_NONBLOCK` and `SOCK_CLOEXEC` on the new socket atomically — the new socket does **not** inherit `O_NONBLOCK` from the listener.',
      'With an empty queue `accept` blocks. On a non-blocking listener it fails with `EAGAIN`, which is how event loops work: `epoll` reports the listener readable when a connection is waiting, and the loop accepts until `EAGAIN`.',
    ],
    examples: [
      {
        title: 'A tiny TCP echo in one process',
        code: `#define _GNU_SOURCE
#include <arpa/inet.h>
#include <ctype.h>
#include <netinet/in.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int srv = socket(AF_INET, SOCK_STREAM, 0);
    struct sockaddr_in a = { .sin_family = AF_INET };
    a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    socklen_t len = sizeof a;
    if (bind(srv, (struct sockaddr *)&a, sizeof a) || listen(srv, 8) ||
        getsockname(srv, (struct sockaddr *)&a, &len)) return 1;

    int cli = socket(AF_INET, SOCK_STREAM, 0);
    if (connect(cli, (struct sockaddr *)&a, sizeof a) == -1) return 1;

    struct sockaddr_in peer;
    socklen_t plen = sizeof peer;
    int conn = accept4(srv, (struct sockaddr *)&peer, &plen, SOCK_CLOEXEC);
    char ip[INET_ADDRSTRLEN];
    printf("accepted a new socket from %s\\n", inet_ntop(AF_INET, &peer.sin_addr, ip, sizeof ip));

    char buf[16];
    if (send(cli, "hello", 5, 0) != 5) return 1;
    ssize_t n = recv(conn, buf, sizeof buf, 0);
    for (ssize_t i = 0; i < n; i++) buf[i] = (char)toupper((unsigned char)buf[i]);
    if (send(conn, buf, (size_t)n, 0) != n) return 1;
    n = recv(cli, buf, sizeof buf, 0);
    printf("client got back: %.*s\\n", (int)n, buf);
    close(conn); close(cli); close(srv);
    return 0;
}
`,
        output: 'accepted a new socket from 127.0.0.1\nclient got back: HELLO\n',
      },
      {
        title: 'Who connected? The peer address',
        code: `#define _GNU_SOURCE
#include <arpa/inet.h>
#include <netinet/in.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    struct sockaddr_in a = { .sin_family = AF_INET, .sin_addr.s_addr = htonl(INADDR_LOOPBACK) }, peer;
    socklen_t len = sizeof a, plen = sizeof peer;
    int srv = socket(AF_INET, SOCK_STREAM, 0), c = socket(AF_INET, SOCK_STREAM, 0);
    if (srv == -1 || c == -1 || bind(srv, (struct sockaddr *)&a, sizeof a) == -1) return 1;
    if (listen(srv, 1) == -1 || getsockname(srv, (struct sockaddr *)&a, &len) == -1) return 1;
    if (connect(c, (struct sockaddr *)&a, sizeof a) == -1) return 1;
    int conn = accept(srv, (struct sockaddr *)&peer, &plen);
    if (conn == -1) { perror("accept"); return 1; }
    char ip[INET_ADDRSTRLEN];
    printf("accepted a client from %s\\n", inet_ntop(AF_INET, &peer.sin_addr, ip, sizeof ip));
    printf("new descriptor differs from the listener: %s\\n", conn != srv ? "yes" : "no");
    close(conn);
    close(c);
    close(srv);
    return 0;
}
`,
        output: 'accepted a client from 127.0.0.1\nnew descriptor differs from the listener: yes\n',
        note: 'accept fills in the client\'s address. The client\'s port is chosen by the kernel and changes each run, so only the IP is printed.',
      },
      {
        title: 'Non-blocking accept: EAGAIN when nobody is waiting',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <netinet/in.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    struct sockaddr_in a = { .sin_family = AF_INET, .sin_addr.s_addr = htonl(INADDR_LOOPBACK) };
    socklen_t len = sizeof a;
    int srv = socket(AF_INET, SOCK_STREAM | SOCK_NONBLOCK, 0);
    if (srv == -1 || bind(srv, (struct sockaddr *)&a, sizeof a) == -1) return 1;
    if (listen(srv, 1) == -1 || getsockname(srv, (struct sockaddr *)&a, &len) == -1) return 1;
    if (accept4(srv, NULL, NULL, SOCK_NONBLOCK) == -1 && errno == EAGAIN)
        printf("no client yet: EAGAIN\\n");
    int c = socket(AF_INET, SOCK_STREAM, 0);
    if (c == -1 || connect(c, (struct sockaddr *)&a, sizeof a) == -1) return 1;
    int conn = accept4(srv, NULL, NULL, SOCK_NONBLOCK);
    printf("after connect: %s\\n", conn >= 0 ? "accepted" : "failed");
    if (conn >= 0) close(conn);
    close(c);
    close(srv);
    return 0;
}
`,
        output: 'no client yet: EAGAIN\nafter connect: accepted\n',
        note: 'accept4 with SOCK_NONBLOCK (Linux) returns at once. With no pending connection it fails with EAGAIN; once a client connects it succeeds.',
      },
    ],
    behavior: [
      'Returns a new non-negative descriptor, or -1 with errno: EAGAIN/EWOULDBLOCK (non-blocking and queue empty), EINTR, EINVAL (socket not listening), EMFILE/ENFILE (descriptor limits — the connection stays queued), ECONNABORTED (client reset before accept), EBADF, ENOTSOCK.',
      'The new socket inherits most socket options of the listener but not O_NONBLOCK or FD_CLOEXEC; use accept4 flags for those.',
      'addrlen is value-result: set it to sizeof the buffer before every call.',
      'Linux may pass pending network errors of the new connection (ENETDOWN, EHOSTUNREACH...) to accept; treat them like EAGAIN and retry.',
    ],
    mistakes: [
      'Reading and writing on the listening socket instead of the returned one: recv on a listener fails (ENOTCONN). Use the descriptor accept returns.',
      'Leaving addrlen uninitialised: the kernel uses it as the buffer size. Set socklen_t len = sizeof addr before calling.',
      'Exiting the server on EMFILE: the client stays queued and the loop spins. Log it, back off, and raise the descriptor limit; close finished connections promptly.',
    ],
    related: ['sys-listen', 'sys-bind', 'sys-connect', 'sys-send', 'sys-recv', 'sys-epoll'],
    lessons: ['m11-tcpudp', 'm9-evserver', 'm11-sockets'],
    aliases: ['accept4', 'tcp server', 'new connection', 'connected socket', 'getpeername', 'SOCK_NONBLOCK', 'syscall'],
  },
  {
    id: 'sys-connect',
    name: 'connect',
    cat: 'syscall',
    group: 'Sockets',
    header: '<sys/socket.h>',
    syntax: 'int connect(int sockfd, const struct sockaddr *addr, socklen_t addrlen);',
    summary: 'Connects a socket to a remote address; for TCP it performs the three-way handshake.',
    explain: [
      '`connect` (syscall **42**: `rdi = fd`, `rsi = addr`, `rdx = addrlen`) for a TCP socket chooses a local ephemeral port if the socket is unbound, sends a SYN and waits for the SYN-ACK; when the handshake completes it returns 0 and the socket is ready for `send`/`recv`. If nothing listens on the port, the remote host answers with RST and `connect` fails with **`ECONNREFUSED`**; if nothing answers at all it retries SYNs and eventually fails with `ETIMEDOUT` (about two minutes by default).',
      'On a **non-blocking** socket `connect` returns -1 with `EINPROGRESS` immediately. Wait with `poll`/`epoll` for the socket to become **writable**, then read the outcome with `getsockopt(fd, SOL_SOCKET, SO_ERROR, ...)`. This is how you implement a connect timeout.',
      'For a UDP socket `connect` sends nothing: it only records the default destination, so you can use `send`/`recv` instead of `sendto`/`recvfrom`, datagrams from other addresses are filtered out, and ICMP "port unreachable" errors are reported back as `ECONNREFUSED`.',
    ],
    examples: [
      {
        title: 'Nobody listening: ECONNREFUSED',
        code: `#define _GNU_SOURCE
#include <arpa/inet.h>
#include <errno.h>
#include <netinet/in.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    /* Reserve a free port by binding (but not listening), so nobody accepts on it. */
    int holder = socket(AF_INET, SOCK_STREAM, 0);
    struct sockaddr_in a = { .sin_family = AF_INET };
    a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    socklen_t len = sizeof a;
    if (bind(holder, (struct sockaddr *)&a, sizeof a) || getsockname(holder, (struct sockaddr *)&a, &len))
        return 1;

    int s = socket(AF_INET, SOCK_STREAM, 0);
    if (connect(s, (struct sockaddr *)&a, sizeof a) == -1)
        printf("connect: %s (ECONNREFUSED=%d)\\n", strerror(errno), errno == ECONNREFUSED);
    close(s);
    close(holder);
    return 0;
}
`,
        output: 'connect: Connection refused (ECONNREFUSED=1)\n',
      },
      {
        title: 'Connect to a local server and exchange a message',
        code: `#define _GNU_SOURCE
#include <netinet/in.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    struct sockaddr_in a = { .sin_family = AF_INET, .sin_addr.s_addr = htonl(INADDR_LOOPBACK) };
    socklen_t len = sizeof a;
    int srv = socket(AF_INET, SOCK_STREAM, 0), c = socket(AF_INET, SOCK_STREAM, 0);
    if (srv == -1 || c == -1 || bind(srv, (struct sockaddr *)&a, sizeof a) == -1) return 1;
    if (listen(srv, 1) == -1 || getsockname(srv, (struct sockaddr *)&a, &len) == -1) return 1;
    if (connect(c, (struct sockaddr *)&a, sizeof a) == -1) { perror("connect"); return 1; }
    int conn = accept(srv, NULL, NULL);
    if (conn == -1 || write(c, "ping", 4) != 4) return 1;
    char buf[8];
    ssize_t n = read(conn, buf, sizeof buf);
    printf("connected; server read: %.*s\\n", (int)(n > 0 ? n : 0), buf);
    close(conn);
    close(c);
    close(srv);
    return 0;
}
`,
        output: 'connected; server read: ping\n',
        note: 'connect on a TCP socket completes the handshake; afterwards plain write and read work on the connected socket.',
      },
      {
        title: 'A connected UDP socket learns about a closed port',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <netinet/in.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    struct sockaddr_in a = { .sin_family = AF_INET, .sin_addr.s_addr = htonl(INADDR_LOOPBACK) };
    socklen_t len = sizeof a;
    int tmp = socket(AF_INET, SOCK_DGRAM, 0);         /* find a free port, then free it */
    if (tmp == -1 || bind(tmp, (struct sockaddr *)&a, sizeof a) == -1) return 1;
    if (getsockname(tmp, (struct sockaddr *)&a, &len) == -1) return 1;
    close(tmp);
    int s = socket(AF_INET, SOCK_DGRAM, 0);
    if (s == -1 || connect(s, (struct sockaddr *)&a, sizeof a) == -1) return 1;
    printf("UDP connect: ok (nothing sent yet)\\n");
    if (send(s, "hi", 2, 0) != 2) return 1;
    char buf[4];
    if (recv(s, buf, sizeof buf, 0) == -1 && errno == ECONNREFUSED)
        printf("recv: ECONNREFUSED\\n");
    close(s);
    return 0;
}
`,
        output: 'UDP connect: ok (nothing sent yet)\nrecv: ECONNREFUSED\n',
        note: 'connect on UDP only records the default peer. The ICMP "port unreachable" reply is then reported on the next recv as ECONNREFUSED; an unconnected UDP socket never sees it.',
      },
    ],
    behavior: [
      'Returns 0 on success, -1 with errno: ECONNREFUSED (RST: no listener), ETIMEDOUT (no answer), ENETUNREACH/EHOSTUNREACH (no route), EINPROGRESS (non-blocking, still connecting), EALREADY (a non-blocking connect is already in progress), EISCONN (already connected), EADDRNOTAVAIL (no free ephemeral port), EINTR (handshake continues in the background), EAFNOSUPPORT.',
      'A TCP socket can be connected only once; after a failed connect, close it and create a new one before retrying.',
      'For UDP, connect only sets the default peer and can be called again to change it (AF_UNSPEC disconnects).',
      'x86-64 syscall 42.',
    ],
    mistakes: [
      'Retrying connect on the same socket after a failure: the socket state is unspecified. Close it and open a new socket for each attempt.',
      'Treating EINPROGRESS (or EINTR) as failure on a non-blocking socket: wait for writability with poll, then check SO_ERROR.',
      'Forgetting htons on the port, so the client connects to the wrong port: always htons(port).',
    ],
    related: ['sys-socket', 'sys-accept', 'sys-listen', 'sys-send', 'sys-recv', 'sys-poll'],
    lessons: ['m11-tcpudp', 'm11-sockets', 'm11-l4'],
    aliases: ['ECONNREFUSED', 'ETIMEDOUT', 'EINPROGRESS', 'SO_ERROR', 'tcp client', 'three-way handshake', 'SYN', 'syscall'],
  },
  {
    id: 'sys-send',
    name: 'send',
    cat: 'syscall',
    group: 'Sockets',
    header: '<sys/socket.h>',
    syntax: 'ssize_t send(int sockfd, const void *buf, size_t len, int flags);\nssize_t sendto(int sockfd, const void *buf, size_t len, int flags,\n               const struct sockaddr *dest, socklen_t destlen);',
    summary: 'Queues bytes for transmission on a socket; sendto also names the destination for datagram sockets.',
    explain: [
      'On x86-64 there is no separate `send` syscall: glibc implements `send(fd, buf, len, flags)` as **`sendto` (44)** with a NULL address (`rdi = fd`, `rsi = buf`, `rdx = len`, `r10 = flags`, `r8 = dest`, `r9 = destlen`). With flags 0, `send` on a connected socket is the same as `write`.',
      'For TCP, a successful `send` only means the kernel **copied the bytes into the socket send buffer**; the TCP stack transmits them later and retransmits if needed. If the buffer is full a blocking `send` waits and may return a **short count** when interrupted; a non-blocking one returns what fitted or fails with `EAGAIN`. Loop until everything is sent.',
      'Useful flags: **`MSG_NOSIGNAL`** (if the peer has closed, return `EPIPE` instead of raising `SIGPIPE`), `MSG_DONTWAIT` (non-blocking for this call only), `MSG_MORE` (more data follows, delay sending a partial segment). For UDP each `sendto` is one datagram; it is sent whole or not at all (`EMSGSIZE` if too big).',
    ],
    examples: [
      {
        title: 'send_all over a stream socket',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

static int send_all(int fd, const char *p, size_t n) {
    while (n > 0) {
        ssize_t w = send(fd, p, n, MSG_NOSIGNAL);
        if (w == -1) {
            if (errno == EINTR) continue;
            return -1;
        }
        p += w;
        n -= (size_t)w;
    }
    return 0;
}

int main(void) {
    int sv[2];
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, sv) == -1) return 1;
    const char *msg = "all bytes delivered";
    if (send_all(sv[0], msg, strlen(msg)) == -1) return 1;
    char buf[64];
    ssize_t n = recv(sv[1], buf, sizeof buf, 0);
    printf("%.*s\\n", (int)n, buf);
    close(sv[0]);
    close(sv[1]);
    return 0;
}
`,
        output: 'all bytes delivered\n',
      },
      {
        title: 'Peer closed: EPIPE instead of SIGPIPE',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int sv[2];
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, sv) == -1) return 1;
    close(sv[1]);                                   /* the peer goes away */
    if (send(sv[0], "x", 1, MSG_NOSIGNAL) == -1)    /* without the flag: killed by SIGPIPE */
        printf("send: %s\\n", strerror(errno));
    close(sv[0]);
    return 0;
}
`,
        output: 'send: Broken pipe\n',
      },
      {
        title: 'send and recv a message',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int sv[2];
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, sv) == -1) { perror("socketpair"); return 1; }
    const char *msg = "show version";
    ssize_t n = send(sv[0], msg, strlen(msg), 0);
    if (n == -1) { perror("send"); return 1; }
    char buf[32];
    ssize_t r = recv(sv[1], buf, sizeof buf, 0);
    if (r == -1) return 1;
    printf("sent %zd, received %zd: %.*s\\n", n, r, (int)r, buf);
    close(sv[0]);
    close(sv[1]);
    return 0;
}
`,
        output: 'sent 12, received 12: show version\n',
        note: 'For a connected socket send(fd, buf, n, 0) is the same as write; the flags argument is what makes it different.',
      },
    ],
    behavior: [
      'Returns the number of bytes queued (may be less than len for stream sockets), or -1 with errno: EAGAIN/EWOULDBLOCK, EINTR, EPIPE (connection closed for writing; SIGPIPE too unless MSG_NOSIGNAL), ECONNRESET (peer sent RST), ENOTCONN, EMSGSIZE (datagram too large), EDESTADDRREQ (unconnected datagram socket without a destination), ENOBUFS.',
      'x86-64: send is implemented with sendto (44); sendmsg (46) and sendmmsg (307) send scatter/gather data and ancillary data.',
      'Success means the data is in the local send buffer, not that the peer received it.',
      'On a connected socket with flags 0, send behaves like write.',
    ],
    mistakes: [
      'Ignoring short sends on TCP and losing the tail of a message: loop as in send_all.',
      'A server dying from SIGPIPE when a client disconnects: pass MSG_NOSIGNAL or ignore SIGPIPE once at start-up, and handle EPIPE/ECONNRESET.',
      'Sending structs directly (padding, endianness, int sizes differ between machines): serialise fields explicitly in network byte order.',
    ],
    related: ['sys-recv', 'sys-write', 'sys-socket', 'sys-connect', 'sys-htons'],
    lessons: ['m11-tcpudp', 'm11-serialize', 'm9-nonblock'],
    aliases: ['sendto', 'sendmsg', 'MSG_NOSIGNAL', 'MSG_DONTWAIT', 'SIGPIPE', 'EPIPE', 'short write', 'udp', 'tcp', 'syscall'],
  },
  {
    id: 'sys-recv',
    name: 'recv',
    cat: 'syscall',
    group: 'Sockets',
    header: '<sys/socket.h>',
    syntax: 'ssize_t recv(int sockfd, void *buf, size_t len, int flags);\nssize_t recvfrom(int sockfd, void *buf, size_t len, int flags,\n                 struct sockaddr *src, socklen_t *srclen);',
    summary: 'Receives data from a socket; returns 0 when a stream peer has closed, and recvfrom also reports the sender\'s address.',
    explain: [
      'glibc implements `recv` with **`recvfrom` (45)** and NULL address arguments (`rdi = fd`, `rsi = buf`, `rdx = len`, `r10 = flags`, `r8 = src`, `r9 = srclen`). The kernel copies data from the socket\'s receive queue into your buffer; if the queue is empty it blocks (or fails with `EAGAIN` when non-blocking or with `MSG_DONTWAIT`).',
      'For **TCP** (stream) sockets the result is whatever is in the queue, up to `len`: one `send` of 1000 bytes may arrive as several `recv` results and two sends may be merged into one. A return of **0** means the peer performed an orderly shutdown (FIN) — end of stream. For **UDP** each call returns exactly one datagram; if the buffer is too small, the rest of that datagram is **discarded** (`MSG_TRUNC` reports the real length).',
      'Flags: `MSG_PEEK` (look at data without removing it), `MSG_WAITALL` (block until `len` bytes arrive, unless a signal, error or EOF intervenes), `MSG_DONTWAIT`. `recvfrom` fills `src` with the sender\'s address — necessary for a UDP server to reply.',
    ],
    examples: [
      {
        title: 'Peek, drain, EAGAIN, then EOF',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int sv[2];
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, sv) == -1) return 1;
    if (send(sv[0], "abc", 3, 0) != 3) return 1;

    char buf[8];
    ssize_t n = recv(sv[1], buf, sizeof buf, MSG_PEEK);
    printf("peek: %zd bytes\\n", n);
    n = recv(sv[1], buf, sizeof buf, 0);
    printf("recv: %.*s\\n", (int)n, buf);

    n = recv(sv[1], buf, sizeof buf, MSG_DONTWAIT);
    if (n == -1 && (errno == EAGAIN || errno == EWOULDBLOCK)) printf("empty: EAGAIN\\n");

    shutdown(sv[0], SHUT_WR);                 /* or close: the peer sees EOF */
    n = recv(sv[1], buf, sizeof buf, 0);
    printf("after shutdown: %zd (end of stream)\\n", n);
    close(sv[0]);
    close(sv[1]);
    return 0;
}
`,
        output: 'peek: 3 bytes\nrecv: abc\nempty: EAGAIN\nafter shutdown: 0 (end of stream)\n',
      },
      {
        title: 'Receive what is available',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int sv[2];
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, sv) == -1) return 1;
    if (send(sv[0], "hello", 5, 0) != 5) return 1;
    char buf[64];
    ssize_t n = recv(sv[1], buf, sizeof buf, 0);
    if (n == -1) { perror("recv"); return 1; }
    printf("asked for %zu, got %zd: %.*s\\n", sizeof buf, n, (int)n, buf);
    close(sv[0]);
    close(sv[1]);
    return 0;
}
`,
        output: 'asked for 64, got 5: hello\n',
        note: 'recv returns the number of bytes copied, which can be less than the buffer size; the data is not \'\\0\'-terminated, so print it with a length.',
      },
      {
        title: 'Length-prefixed messages with MSG_WAITALL',
        code: `#define _GNU_SOURCE
#include <arpa/inet.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

static int send_msg(int fd, const char *s) {
    uint32_t len = htonl((uint32_t)strlen(s));
    return send(fd, &len, 4, 0) == 4 && send(fd, s, strlen(s), 0) == (ssize_t)strlen(s);
}

int main(void) {
    int sv[2];
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, sv) == -1 ||
        !send_msg(sv[0], "first") || !send_msg(sv[0], "second message")) return 1;
    for (int i = 0; i < 2; i++) {
        uint32_t len; char buf[64];
        if (recv(sv[1], &len, 4, MSG_WAITALL) != 4 || (len = ntohl(len)) > sizeof buf) return 1;
        if (recv(sv[1], buf, len, MSG_WAITALL) != (ssize_t)len) return 1;
        printf("message %d (%u bytes): %.*s\\n", i + 1, (unsigned)len, (int)len, buf);
    }
    close(sv[0]), close(sv[1]);
    return 0;
}
`,
        output: 'message 1 (5 bytes): first\nmessage 2 (14 bytes): second message\n',
        note: 'A stream has no message boundaries. Reading a fixed 4-byte length and then exactly that many bytes with MSG_WAITALL splits the stream back into messages.',
      },
    ],
    behavior: [
      'Returns the number of bytes received, 0 on orderly shutdown of a stream peer (or a zero-length datagram), or -1 with errno: EAGAIN/EWOULDBLOCK, EINTR, ECONNRESET (peer sent RST), ENOTCONN, ECONNREFUSED (connected UDP socket got ICMP port unreachable), EBADF, EFAULT.',
      'x86-64: recv is implemented with recvfrom (45); recvmsg (47) receives scatter/gather and ancillary data (e.g. SCM_RIGHTS).',
      'Stream sockets have no message boundaries; datagram sockets return one datagram per call and truncate it to len.',
      'With SO_RCVTIMEO set, a blocking recv fails with EAGAIN after the timeout.',
    ],
    mistakes: [
      'Treating 0 as "no data yet" and looping forever: 0 means the peer closed. Close your side and stop reading.',
      'Assuming one recv returns one application message on TCP: buffer the bytes and parse complete messages (length prefix or delimiter).',
      'Passing the received buffer to string functions without terminating it: recv adds no \\0. Use the returned length.',
    ],
    related: ['sys-send', 'sys-read', 'sys-socket', 'sys-accept', 'sys-poll', 'sys-socketpair'],
    lessons: ['m11-tcpudp', 'm11-serialize', 'm9-nonblock', 'm9-unix-sockets'],
    aliases: ['recvfrom', 'recvmsg', 'MSG_PEEK', 'MSG_WAITALL', 'MSG_DONTWAIT', 'EOF', 'ECONNRESET', 'udp', 'tcp', 'syscall'],
  },
  {
    id: 'sys-setsockopt',
    name: 'setsockopt',
    cat: 'syscall',
    group: 'Sockets',
    header: '<sys/socket.h>',
    syntax: 'int setsockopt(int sockfd, int level, int optname, const void *optval, socklen_t optlen);\nint getsockopt(int sockfd, int level, int optname, void *optval, socklen_t *optlen);',
    summary: 'Sets (or with getsockopt reads) a socket option such as SO_REUSEADDR, SO_RCVBUF or TCP_NODELAY.',
    explain: [
      '`setsockopt` (syscall **54**; `getsockopt` is **55**) passes `rdi = fd`, `rsi = level`, `rdx = optname`, `r10 = optval`, `r8 = optlen`. `level` says which layer the option belongs to: `SOL_SOCKET` for generic socket options, `IPPROTO_TCP` for TCP, `IPPROTO_IP`/`IPPROTO_IPV6` for IP. Most options take an `int` (0 = off, non-zero = on), passed by pointer with its size.',
      'Common options: **`SO_REUSEADDR`** (let a server bind its port again while old connections are in TIME_WAIT; set it before `bind`), `SO_REUSEPORT` (several sockets share one port with kernel load balancing), `SO_RCVBUF`/`SO_SNDBUF` (buffer sizes; Linux **doubles** the value you set to account for bookkeeping, and caps it at `rmem_max`/`wmem_max`), `SO_KEEPALIVE`, `SO_RCVTIMEO`/`SO_SNDTIMEO` (take a `struct timeval`), `SO_ERROR` (read-only: pending error, used after a non-blocking connect), `TCP_NODELAY` (disable Nagle\'s algorithm for latency-sensitive small writes), `SO_BINDTODEVICE`.',
    ],
    examples: [
      {
        title: 'Set and read back options',
        code: `#define _GNU_SOURCE
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int s = socket(AF_INET, SOCK_STREAM, 0);
    if (s == -1) return 1;
    int one = 1, val = 0;
    socklen_t len = sizeof val;

    if (setsockopt(s, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one) == -1) return 1;
    getsockopt(s, SOL_SOCKET, SO_REUSEADDR, &val, &len);
    printf("SO_REUSEADDR: %d\\n", val);

    setsockopt(s, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one);
    getsockopt(s, IPPROTO_TCP, TCP_NODELAY, &val, &len);
    printf("TCP_NODELAY: %d\\n", val != 0);

    int want = 8192;
    setsockopt(s, SOL_SOCKET, SO_RCVBUF, &want, sizeof want);
    getsockopt(s, SOL_SOCKET, SO_RCVBUF, &val, &len);
    printf("SO_RCVBUF set %d, kernel reports %d\\n", want, val);
    close(s);
    return 0;
}
`,
        output: 'SO_REUSEADDR: 1\nTCP_NODELAY: 1\nSO_RCVBUF set 8192, kernel reports 16384\n',
        note: 'The kernel doubles SO_RCVBUF to leave room for its own per-packet bookkeeping.',
      },
      {
        title: 'SO_RCVTIMEO: give up waiting after a timeout',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <unistd.h>

int main(void) {
    int sv[2];
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, sv) == -1) return 1;
    struct timeval tv = { .tv_sec = 0, .tv_usec = 100000 };     /* 100 ms */
    if (setsockopt(sv[1], SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv) == -1) {
        perror("setsockopt");
        return 1;
    }
    char buf[8];
    if (recv(sv[1], buf, sizeof buf, 0) == -1 && (errno == EAGAIN || errno == EWOULDBLOCK))
        printf("no data within 100 ms: EAGAIN\\n");
    close(sv[0]);
    close(sv[1]);
    return 0;
}
`,
        output: 'no data within 100 ms: EAGAIN\n',
        note: 'With a receive timeout, a recv that gets no data fails with EAGAIN instead of blocking forever, which is how a client stops waiting for a silent server.',
      },
      {
        title: 'Wrong level or bad length',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int u = socket(AF_INET, SOCK_DGRAM, 0);
    if (u == -1) return 1;
    int one = 1;
    if (setsockopt(u, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one) == -1 && errno == ENOPROTOOPT)
        printf("TCP_NODELAY on UDP: ENOPROTOOPT\\n");
    if (setsockopt(u, SOL_SOCKET, SO_REUSEADDR, &one, 1) == -1 && errno == EINVAL)
        printf("optlen 1 for an int: EINVAL\\n");
    close(u);
    return 0;
}
`,
        output: 'TCP_NODELAY on UDP: ENOPROTOOPT\noptlen 1 for an int: EINVAL\n',
        note: 'An option name only means something at its level: SO_* at SOL_SOCKET, TCP_* at IPPROTO_TCP. A TCP option on a UDP socket gives ENOPROTOOPT, and an optlen too small for an int gives EINVAL.',
      },
    ],
    behavior: [
      'Returns 0 on success, -1 with errno: ENOPROTOOPT (unknown option at that level), EINVAL (bad optlen or value), EBADF, ENOTSOCK, EFAULT, EPERM (e.g. SO_BINDTODEVICE without privilege on old kernels).',
      'getsockopt\'s optlen is value-result: initialise it to the buffer size.',
      'SO_RCVBUF/SO_SNDBUF values are doubled by Linux and clamped to net.core.rmem_max/wmem_max (privileged processes can use SO_RCVBUFFORCE).',
      'Options are per socket; accepted sockets inherit most options of the listener.',
    ],
    mistakes: [
      'Setting SO_REUSEADDR after bind: it has no effect then. Set it between socket and bind.',
      'Passing a char or bool for an int option, or sizeof(pointer) as optlen: pass an int and sizeof(int).',
      'Expecting getsockopt(SO_RCVBUF) to return the value you set: Linux reports double. Do not compare them for equality.',
    ],
    related: ['sys-socket', 'sys-bind', 'sys-connect', 'sys-recv'],
    lessons: ['m11-tcpudp', 'm11-sockets'],
    aliases: ['getsockopt', 'SO_REUSEADDR', 'SO_REUSEPORT', 'SO_RCVBUF', 'SO_SNDBUF', 'TCP_NODELAY', 'SO_KEEPALIVE', 'SO_ERROR', 'SO_RCVTIMEO', 'Nagle', 'syscall'],
  },
  {
    id: 'sys-htons',
    name: 'htons',
    cat: 'syscall',
    group: 'Sockets',
    header: '<arpa/inet.h>',
    syntax: 'uint16_t htons(uint16_t host16);\nuint16_t ntohs(uint16_t net16);\nuint32_t htonl(uint32_t host32);\nuint32_t ntohl(uint32_t net32);',
    summary: 'Library functions (not system calls) that convert 16- and 32-bit integers between host byte order and big-endian network byte order.',
    explain: [
      'Network protocols send multi-byte numbers **big-endian** (most significant byte first), called **network byte order**. x86-64 is **little-endian**, so a port or address in a CPU register must have its bytes swapped before it goes into a `struct sockaddr_in` or a packet header, and swapped back after it is read from one. The names read as "host to network short/long" (short = 16 bits, long = 32 bits here, even though `long` is 64 bits on x86-64).',
      'These are not system calls: glibc implements them as inline functions or macros that compile to a single `rol ax, 8` (16-bit) or `bswap eax` (32-bit) instruction on x86-64. On a big-endian CPU they do nothing. Converting twice returns the original value, so `htons` and `ntohs` do the same operation; use the one that documents the direction.',
      'Use them for `sin_port`, `sin_addr.s_addr` (`htonl(INADDR_LOOPBACK)`), and every multi-byte field you serialise into a packet. There is no standard 64-bit version in `<arpa/inet.h>`; use `htobe64`/`be64toh` from `<endian.h>`.',
    ],
    examples: [
      {
        title: 'What the bytes look like',
        code: `#define _GNU_SOURCE
#include <arpa/inet.h>
#include <stdint.h>
#include <stdio.h>

static void dump(const char *label, const void *p, size_t n) {
    const unsigned char *b = p;
    printf("%-18s", label);
    for (size_t i = 0; i < n; i++) printf(" %02x", b[i]);
    printf("\\n");
}

int main(void) {
    uint16_t port = 8080;                  /* 0x1f90 */
    uint16_t net_port = htons(port);
    dump("host 8080:", &port, 2);
    dump("htons(8080):", &net_port, 2);
    uint32_t addr = htonl(0x7f000001);     /* 127.0.0.1 */
    dump("htonl(127.0.0.1):", &addr, 4);
    printf("ntohs(htons(8080)) = %u\\n", (unsigned)ntohs(net_port));
    return 0;
}
`,
        output: 'host 8080:         90 1f\nhtons(8080):       1f 90\nhtonl(127.0.0.1):  7f 00 00 01\nntohs(htons(8080)) = 8080\n',
      },
      {
        title: 'Parse big-endian fields from a packet',
        code: `#define _GNU_SOURCE
#include <arpa/inet.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    /* UDP header: src port 53, dst port 40000, length 12, checksum 0 */
    const unsigned char hdr[8] = { 0x00, 0x35, 0x9c, 0x40, 0x00, 0x0c, 0x00, 0x00 };
    uint16_t src, dst, len;
    memcpy(&src, hdr, 2);
    memcpy(&dst, hdr + 2, 2);
    memcpy(&len, hdr + 4, 2);
    printf("raw src as host order: %u\\n", (unsigned)src);
    printf("src=%u dst=%u len=%u\\n", (unsigned)ntohs(src), (unsigned)ntohs(dst), (unsigned)ntohs(len));
    return 0;
}
`,
        output: 'raw src as host order: 13568\nsrc=53 dst=40000 len=12\n',
        note: 'Network headers are big-endian. Copy the field out with memcpy (it may be unaligned), then convert with ntohs/ntohl.',
      },
      {
        title: 'Converting twice undoes the conversion',
        code: `#define _GNU_SOURCE
#include <arpa/inet.h>
#include <netinet/in.h>
#include <stdio.h>

static uint16_t port_for(const char *svc) { return htons(svc[0] == 'h' ? 80 : 22); }

int main(void) {
    struct sockaddr_in good = { .sin_family = AF_INET }, bad = good;
    good.sin_port = port_for("http");
    bad.sin_port = htons(port_for("http"));          /* converted again */
    printf("good: wire bytes %02x %02x -> port %u\\n", ((unsigned char *)&good.sin_port)[0],
           ((unsigned char *)&good.sin_port)[1], (unsigned)ntohs(good.sin_port));
    printf("bad : wire bytes %02x %02x -> port %u\\n", ((unsigned char *)&bad.sin_port)[0],
           ((unsigned char *)&bad.sin_port)[1], (unsigned)ntohs(bad.sin_port));
    return 0;
}
`,
        output: 'good: wire bytes 00 50 -> port 80\nbad : wire bytes 50 00 -> port 20480\n',
        note: 'htons is its own inverse on a little-endian machine, so calling it twice (once in a helper, once at the call site) silently puts the host order back into sin_port.',
      },
    ],
    behavior: [
      'Pure functions: they cannot fail and do not set errno.',
      'On little-endian x86-64 they reverse the byte order; on big-endian machines they return the argument unchanged.',
      'They are library functions or macros (no kernel entry, no syscall number); with optimisation they compile to bswap/rol instructions.',
      'The "l" variants are always 32-bit (uint32_t) despite the name; use htobe64/be64toh from <endian.h> for 64-bit values.',
    ],
    mistakes: [
      'Storing a port without htons: sin_port = 80 makes the kernel use port 20480. Write sin_port = htons(80).',
      'Converting twice (htons on a value that is already in network order, e.g. a field copied from a packet): it swaps back. Convert exactly once at the boundary.',
      'Using htonl on a 16-bit port, or htons on an IPv4 address: the value is truncated or misplaced. Match the width: htons for 16-bit, htonl for 32-bit.',
    ],
    related: ['sys-bind', 'sys-connect', 'sys-socket', 'sys-send'],
    lessons: ['m11-byteorder', 'm1-endian', 'm11-serialize'],
    aliases: ['ntohs', 'htonl', 'ntohl', 'byte order', 'network byte order', 'endianness', 'big-endian', 'little-endian', 'bswap', 'htobe64'],
  },
  // ─────────────────────────── Waiting and time ───────────────────────────
  {
    id: 'sys-poll',
    name: 'poll',
    cat: 'syscall',
    group: 'Waiting and time',
    header: '<poll.h>',
    syntax: 'int poll(struct pollfd *fds, nfds_t nfds, int timeout_ms);\nint select(int nfds, fd_set *readfds, fd_set *writefds, fd_set *exceptfds, struct timeval *timeout);',
    summary: 'Waits until at least one of several descriptors is ready for reading or writing, or a timeout expires.',
    explain: [
      'A single thread that serves many sockets cannot block in `read` on one of them. `poll` (syscall **7**: `rdi = fds`, `rsi = nfds`, `rdx = timeout`) takes an array of `struct pollfd { int fd; short events; short revents; }`. Set `events` to what you want to know (`POLLIN`: data to read or EOF; `POLLOUT`: room to write), and the kernel fills `revents` with what is true, plus `POLLHUP` (peer hung up), `POLLERR` and `POLLNVAL` (fd not open), which are reported even if not requested.',
      '`timeout` is in milliseconds: -1 waits forever, 0 checks and returns immediately. The return value is the number of entries with non-zero `revents`, 0 on timeout. Internally the kernel calls each file\'s `poll` method, which registers the caller on the file\'s wait queue, then sleeps until one of them wakes it.',
      '`select` (syscall **23**; recent glibc implements it with `pselect6`, 270) is the older interface using bit sets (`FD_SET`, `FD_ISSET`). It cannot watch descriptors ≥ `FD_SETSIZE` (1024) — writing past that is a buffer overflow — and the sets are modified in place, so they must be rebuilt before each call. Both `poll` and `select` cost O(number of descriptors) per call; for thousands of connections use `epoll`.',
      'Readiness is a hint, not a guarantee: always combine `poll` with **non-blocking** descriptors and handle `EAGAIN`.',
    ],
    examples: [
      {
        title: 'Readiness of a pipe',
        code: `#define _GNU_SOURCE
#include <poll.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) == -1) return 1;
    struct pollfd pfd = { .fd = p[0], .events = POLLIN };

    printf("empty pipe, timeout 0: %d ready\\n", poll(&pfd, 1, 0));

    if (write(p[1], "x", 1) != 1) return 1;
    int n = poll(&pfd, 1, 1000);
    printf("after write: %d ready, POLLIN=%d\\n", n, (pfd.revents & POLLIN) != 0);

    close(p[1]);
    poll(&pfd, 1, 1000);
    printf("writer closed: POLLHUP=%d\\n", (pfd.revents & POLLHUP) != 0);
    close(p[0]);
    return 0;
}
`,
        output: 'empty pipe, timeout 0: 0 ready\nafter write: 1 ready, POLLIN=1\nwriter closed: POLLHUP=1\n',
      },
      {
        title: 'The same check with select',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/select.h>
#include <unistd.h>

int main(void) {
    int a[2], b[2];
    if (pipe(a) == -1 || pipe(b) == -1) return 1;
    if (write(b[1], "data", 4) != 4) return 1;

    fd_set rd;
    FD_ZERO(&rd);
    FD_SET(a[0], &rd);
    FD_SET(b[0], &rd);
    int maxfd = a[0] > b[0] ? a[0] : b[0];
    struct timeval tv = { .tv_sec = 1, .tv_usec = 0 };
    int n = select(maxfd + 1, &rd, NULL, NULL, &tv);
    printf("%d ready: a=%d b=%d\\n", n, FD_ISSET(a[0], &rd) != 0, FD_ISSET(b[0], &rd) != 0);
    return 0;
}
`,
        output: '1 ready: a=0 b=1\n',
      },
      {
        title: 'POLLHUP when the writer goes away, and a zero timeout',
        code: `#define _GNU_SOURCE
#include <poll.h>
#include <stdio.h>
#include <unistd.h>

static void check(struct pollfd *p, const char *when) {
    int n = poll(p, 1, 0);
    if (n == -1) { perror("poll"); return; }
    printf("%-14s ready=%d POLLIN=%d POLLHUP=%d\\n", when, n,
           (p->revents & POLLIN) != 0, (p->revents & POLLHUP) != 0);
}

int main(void) {
    int fds[2];
    if (pipe(fds) == -1) return 1;
    struct pollfd p = { .fd = fds[0], .events = POLLIN };
    check(&p, "empty:");
    close(fds[1]);
    check(&p, "writer closed:");
    char c;
    printf("read returns %zd\\n", read(fds[0], &c, 1));
    close(fds[0]);
    return 0;
}
`,
        output: 'empty:         ready=0 POLLIN=0 POLLHUP=0\nwriter closed: ready=1 POLLIN=0 POLLHUP=1\nread returns 0\n',
        note: 'Timeout 0 makes poll a non-blocking check. After the last writer closes, an empty pipe reports only POLLHUP on Linux, not POLLIN, so a loop that waits for POLLIN alone never sees the end; read then returns 0.',
      },
    ],
    behavior: [
      'poll returns the number of ready entries, 0 on timeout, or -1 with errno: EINTR (signal; poll is never restarted by SA_RESTART), EFAULT, EINVAL (nfds over RLIMIT_NOFILE), ENOMEM.',
      'POLLHUP, POLLERR and POLLNVAL are always reported in revents; a negative fd is ignored (revents = 0).',
      'select: nfds is the highest descriptor + 1; the fd_sets and (on Linux) the timeout are modified on return; descriptors >= FD_SETSIZE (1024) are not allowed.',
      'x86-64: poll is 7, select is 23, ppoll is 271, pselect6 is 270.',
      'For a pipe whose writers are gone, POLLIN and POLLHUP may both be set while buffered data remains: read until 0.',
    ],
    mistakes: [
      'Polling blocking descriptors and then blocking anyway in read/accept (readiness can disappear, e.g. another process took the data): make the descriptors O_NONBLOCK and handle EAGAIN.',
      'Reusing fd_sets across select calls without rebuilding them: select clears the bits that were not ready. Rebuild (or copy) the sets every time.',
      'Ignoring POLLHUP/POLLERR and spinning at 100% CPU because poll returns immediately forever: close or remove the descriptor when they appear.',
    ],
    related: ['sys-epoll', 'sys-read', 'sys-accept', 'sys-pipe', 'sys-connect'],
    lessons: ['m9-epoll', 'm9-nonblock', 'm9-evserver'],
    aliases: ['select', 'ppoll', 'pselect', 'POLLIN', 'POLLOUT', 'POLLHUP', 'fd_set', 'FD_SET', 'I/O multiplexing', 'event loop', 'syscall'],
  },
  {
    id: 'sys-epoll',
    name: 'epoll',
    cat: 'syscall',
    group: 'Waiting and time',
    header: '<sys/epoll.h>',
    syntax: 'int epoll_create1(int flags);\nint epoll_ctl(int epfd, int op, int fd, struct epoll_event *ev);\nint epoll_wait(int epfd, struct epoll_event *events, int maxevents, int timeout_ms);',
    summary: 'Linux\'s scalable readiness API: register descriptors once in an epoll instance, then wait for events in O(ready) time.',
    explain: [
      '`epoll_create1(EPOLL_CLOEXEC)` (syscall **291**) creates an epoll instance and returns a descriptor for it. `epoll_ctl(epfd, op, fd, &ev)` (**233**) adds (`EPOLL_CTL_ADD`), changes (`EPOLL_CTL_MOD`) or removes (`EPOLL_CTL_DEL`) a descriptor in its **interest list**; `ev.events` is a mask such as `EPOLLIN | EPOLLOUT` and `ev.data` is a union (`fd`, `u32`, `u64`, `ptr`) that the kernel hands back untouched, typically a pointer to your connection object.',
      '`epoll_wait` (**232**; newer glibc may use `epoll_pwait`, 281) sleeps until something is ready and fills an array with up to `maxevents` ready entries. Unlike `poll`, nothing is copied in on each call: the kernel keeps the interest list, and each watched file\'s wait-queue callback appends it to a **ready list** when its state changes, so the cost depends on the number of ready descriptors, not the number watched. This is what lets one thread handle tens of thousands of connections (nginx, Redis, Node.js).',
      'By default epoll is **level-triggered**: a descriptor keeps being reported as long as it is readable. With **`EPOLLET`** (edge-triggered) it is reported only when new data arrives, so you must read until `EAGAIN` each time or you will never hear about the leftover data. `EPOLLONESHOT` disables the entry after one event (re-arm with `EPOLL_CTL_MOD`), which is useful with worker threads.',
    ],
    examples: [
      {
        title: 'Which of two pipes has data?',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/epoll.h>
#include <unistd.h>

int main(void) {
    int a[2], b[2];
    if (pipe(a) == -1 || pipe(b) == -1) return 1;
    int ep = epoll_create1(EPOLL_CLOEXEC);
    if (ep == -1) { perror("epoll_create1"); return 1; }

    struct epoll_event ev = { .events = EPOLLIN, .data.u32 = 1 };
    epoll_ctl(ep, EPOLL_CTL_ADD, a[0], &ev);
    ev.data.u32 = 2;
    epoll_ctl(ep, EPOLL_CTL_ADD, b[0], &ev);

    if (write(b[1], "hello", 5) != 5) return 1;

    struct epoll_event ready[8];
    int n = epoll_wait(ep, ready, 8, 1000);
    for (int i = 0; i < n; i++) {
        char buf[16];
        int fd = ready[i].data.u32 == 1 ? a[0] : b[0];
        ssize_t r = read(fd, buf, sizeof buf);
        printf("pipe %u ready: %.*s\\n", ready[i].data.u32, (int)r, buf);
    }
    printf("now: %d ready (timeout 0)\\n", epoll_wait(ep, ready, 8, 0));
    close(ep);
    return 0;
}
`,
        output: 'pipe 2 ready: hello\nnow: 0 ready (timeout 0)\n',
      },
      {
        title: 'Wait for one descriptor, with a timeout',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/epoll.h>
#include <unistd.h>

int main(void) {
    int p[2];
    int ep = epoll_create1(EPOLL_CLOEXEC);
    if (ep == -1 || pipe(p) == -1) return 1;
    struct epoll_event ev = { .events = EPOLLIN, .data.fd = p[0] }, out;
    if (epoll_ctl(ep, EPOLL_CTL_ADD, p[0], &ev) == -1) { perror("epoll_ctl"); return 1; }
    printf("before write: %d ready\\n", epoll_wait(ep, &out, 1, 50));
    if (write(p[1], "x", 1) != 1) return 1;
    int n = epoll_wait(ep, &out, 1, 50);
    printf("after write : %d ready, is the pipe: %s\\n", n, n == 1 && out.data.fd == p[0] ? "yes" : "no");
    close(p[0]), close(p[1]), close(ep);
    return 0;
}
`,
        output: 'before write: 0 ready\nafter write : 1 ready, is the pipe: yes\n',
        note: 'epoll_wait returns 0 when the timeout expires with nothing ready, and the number of ready descriptors otherwise; data.fd tells you which.',
      },
      {
        title: 'Edge-triggered: one wake-up per new arrival',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/epoll.h>
#include <unistd.h>

static int ready(int ep) { struct epoll_event e; return epoll_wait(ep, &e, 1, 0); }

int main(void) {
    int p[2], lt = epoll_create1(0), et = epoll_create1(0);
    if (lt == -1 || et == -1 || pipe(p) == -1) return 1;
    struct epoll_event a = { .events = EPOLLIN }, b = { .events = EPOLLIN | EPOLLET };
    if (epoll_ctl(lt, EPOLL_CTL_ADD, p[0], &a) == -1 || epoll_ctl(et, EPOLL_CTL_ADD, p[0], &b) == -1)
        return 1;
    if (write(p[1], "abc", 3) != 3) return 1;
    int l1 = ready(lt), l2 = ready(lt), e1 = ready(et), e2 = ready(et);
    printf("level: %d then %d\\nedge : %d then %d\\n", l1, l2, e1, e2);
    if (write(p[1], "d", 1) != 1) return 1;
    printf("edge after new data: %d\\n", ready(et));
    close(p[0]), close(p[1]), close(lt), close(et);
    return 0;
}
`,
        output: 'level: 1 then 1\nedge : 1 then 0\nedge after new data: 1\n',
        note: 'With EPOLLET, data that is left unread does not wake you again; only new data does. Edge-triggered loops must read until EAGAIN. Level-triggered (the default) reports it every time.',
      },
    ],
    behavior: [
      'epoll_create1 returns a new descriptor or -1 (EINVAL, EMFILE, ENOMEM). epoll_ctl returns 0 or -1 with EEXIST (already added), ENOENT (not registered), EPERM (fd does not support polling, e.g. a regular file), EBADF, EINVAL.',
      'epoll_wait returns the number of ready events (0 on timeout) or -1 with EINTR (never restarted) or EFAULT/EINVAL.',
      'x86-64: epoll_create1 is 291, epoll_ctl 233, epoll_wait 232, epoll_pwait 281.',
      'EPOLLERR and EPOLLHUP are always reported; EPOLLRDHUP reports a peer that shut down its writing side.',
      'Registrations belong to the open file description: closing an fd removes it only if no dup\'d copy still refers to the same file.',
    ],
    mistakes: [
      'Using EPOLLET and reading only once per event: the rest of the data sits unnoticed. With edge-triggered mode use non-blocking fds and read/accept until EAGAIN.',
      'Registering regular files: epoll_ctl fails with EPERM because files are always "ready". Read files directly (or use io_uring).',
      'Closing a descriptor that was dup\'d (or inherited by a child) and still receiving events for it: remove it with EPOLL_CTL_DEL before closing.',
    ],
    related: ['sys-poll', 'sys-accept', 'sys-listen', 'sys-read', 'sys-pipe'],
    lessons: ['m9-epoll', 'm9-evserver', 'm9-nonblock'],
    aliases: ['epoll_create1', 'epoll_create', 'epoll_ctl', 'epoll_wait', 'EPOLLIN', 'EPOLLET', 'edge-triggered', 'level-triggered', 'event loop', 'C10K', 'syscall'],
  },
  {
    id: 'sys-clock-gettime',
    name: 'clock_gettime',
    cat: 'syscall',
    group: 'Waiting and time',
    header: '<time.h>',
    syntax: 'int clock_gettime(clockid_t clk, struct timespec *ts);',
    summary: 'Reads a clock (wall-clock, monotonic, CPU time...) into a struct timespec with nanosecond resolution.',
    explain: [
      '`clock_gettime` fills `struct timespec { time_t tv_sec; long tv_nsec; }`. The clock matters: **`CLOCK_REALTIME`** is wall-clock time since 1970-01-01 UTC and can jump when the administrator or NTP sets the clock; **`CLOCK_MONOTONIC`** counts from an arbitrary point (boot) and never goes backwards, so it is the right clock for measuring durations and timeouts; `CLOCK_BOOTTIME` also counts time spent suspended; `CLOCK_PROCESS_CPUTIME_ID` and `CLOCK_THREAD_CPUTIME_ID` measure CPU time consumed.',
      'It is syscall **228**, but usually it never enters the kernel: the kernel maps a small shared library, the **vDSO**, into every process, and glibc calls its `__vdso_clock_gettime`, which reads the time from a data page the kernel keeps updated plus the CPU\'s TSC counter — a few nanoseconds instead of a full syscall. That is why `strace` usually does not show it.',
      'To subtract two timespecs, convert to a single integer (`sec * 1000000000LL + nsec`) or borrow from `tv_sec` when `tv_nsec` goes negative.',
    ],
    examples: [
      {
        title: 'Measure elapsed time with CLOCK_MONOTONIC',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <time.h>

static long long ns(struct timespec t) { return t.tv_sec * 1000000000LL + t.tv_nsec; }

int main(void) {
    struct timespec start, end, wall;
    clock_gettime(CLOCK_MONOTONIC, &start);
    struct timespec d = { .tv_sec = 0, .tv_nsec = 20 * 1000000L };   /* 20 ms */
    nanosleep(&d, NULL);
    clock_gettime(CLOCK_MONOTONIC, &end);

    long long ms = (ns(end) - ns(start)) / 1000000;
    printf("slept at least 20 ms: %s\\n", ms >= 20 ? "yes" : "no");

    clock_gettime(CLOCK_REALTIME, &wall);
    printf("wall clock is after 2020: %s\\n", wall.tv_sec > 1577836800 ? "yes" : "no");
    return 0;
}
`,
        output: 'slept at least 20 ms: yes\nwall clock is after 2020: yes\n',
      },
      {
        title: 'Wait until a deadline',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <time.h>

static int before(struct timespec a, struct timespec b) {
    return a.tv_sec < b.tv_sec || (a.tv_sec == b.tv_sec && a.tv_nsec < b.tv_nsec);
}

int main(void) {
    struct timespec now, deadline;
    if (clock_gettime(CLOCK_MONOTONIC, &deadline) == -1) { perror("clock_gettime"); return 1; }
    deadline.tv_nsec += 20000000;                    /* + 20 ms */
    if (deadline.tv_nsec >= 1000000000) { deadline.tv_sec++; deadline.tv_nsec -= 1000000000; }
    struct timespec nap = { 0, 5000000 };
    do {
        nanosleep(&nap, NULL);
        if (clock_gettime(CLOCK_MONOTONIC, &now) == -1) return 1;
    } while (before(now, deadline));
    printf("deadline reached\\n");
    return 0;
}
`,
        output: 'deadline reached\n',
        note: 'Compute the deadline once from CLOCK_MONOTONIC, then compare against it; adding to tv_nsec needs a carry into tv_sec.',
      },
      {
        title: 'Subtract timespecs with a borrow',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <time.h>

static struct timespec diff(struct timespec end, struct timespec start) {
    struct timespec d = { end.tv_sec - start.tv_sec, end.tv_nsec - start.tv_nsec };
    if (d.tv_nsec < 0) { d.tv_sec--; d.tv_nsec += 1000000000; }
    return d;
}

int main(void) {
    struct timespec a = { 3, 900000000 }, b = { 5, 100000000 };
    struct timespec d = diff(b, a);
    printf("5.100000000 - 3.900000000 = %lld.%09ld\\n", (long long)d.tv_sec, d.tv_nsec);
    struct timespec t0, t1;
    if (clock_gettime(CLOCK_MONOTONIC, &t0) == -1 || clock_gettime(CLOCK_MONOTONIC, &t1) == -1)
        return 1;
    d = diff(t1, t0);
    printf("monotonic never goes back: %s\\n", d.tv_sec >= 0 ? "yes" : "no");
    return 0;
}
`,
        output: '5.100000000 - 3.900000000 = 1.200000000\nmonotonic never goes back: yes\n',
        note: 'When the later tv_nsec is smaller, borrow one second. Getting this wrong gives negative nanoseconds or durations off by a whole second.',
      },
    ],
    behavior: [
      'Returns 0 on success, -1 with errno EINVAL (unknown or unsupported clock id) or EFAULT.',
      'x86-64 syscall 228, normally served by the vDSO without entering the kernel.',
      'tv_nsec is always in 0..999999999.',
      'CLOCK_REALTIME can jump forwards or backwards; CLOCK_MONOTONIC is unaffected by settimeofday but is slewed by NTP adjustments (CLOCK_MONOTONIC_RAW is not).',
      'clock_getres reports the resolution (1 ns for the high-resolution clocks on modern hardware).',
    ],
    mistakes: [
      'Measuring durations with CLOCK_REALTIME or time(): a clock change produces negative or huge intervals. Use CLOCK_MONOTONIC.',
      'Subtracting tv_nsec fields directly and getting a negative value: convert to total nanoseconds, or borrow one second.',
      'Under -std=c17 without a feature macro, clock_gettime/CLOCK_MONOTONIC are undeclared: define _POSIX_C_SOURCE 200809L (or _GNU_SOURCE) before the includes.',
    ],
    related: ['sys-nanosleep', 'sys-poll', 'sys-epoll'],
    lessons: ['m8-syscall', 'm10-profiling'],
    aliases: ['CLOCK_MONOTONIC', 'CLOCK_REALTIME', 'timespec', 'vDSO', 'gettimeofday', 'time', 'timer', 'elapsed time', 'syscall'],
  },
  {
    id: 'sys-nanosleep',
    name: 'nanosleep',
    cat: 'syscall',
    group: 'Waiting and time',
    header: '<time.h>',
    syntax: 'int nanosleep(const struct timespec *req, struct timespec *rem);\nint clock_nanosleep(clockid_t clk, int flags, const struct timespec *req, struct timespec *rem);',
    summary: 'Suspends the calling thread for at least the requested time; if a signal interrupts it, reports the time left.',
    explain: [
      '`nanosleep` (syscall **35**; current glibc implements it with **`clock_nanosleep`**, 230, and a relative timeout) puts the thread to sleep on a high-resolution timer; the scheduler runs something else until the timer fires. The thread sleeps **at least** the requested time: timer slack (50 µs by default for normal threads) and scheduling delays make it a little longer, never shorter.',
      'If a signal handler runs during the sleep, `nanosleep` returns -1 with `EINTR` (even with `SA_RESTART`) and, if `rem` is not NULL, stores the unslept time there so you can sleep again. Looping with `rem` accumulates drift; for a precise periodic loop use `clock_nanosleep(CLOCK_MONOTONIC, TIMER_ABSTIME, &deadline, NULL)` with an absolute deadline.',
      '`sleep(seconds)` and `usleep(microseconds)` are library wrappers around the same call.',
    ],
    examples: [
      {
        title: 'Sleep, resuming after interruptions',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <time.h>

static int sleep_ms(long ms) {
    struct timespec req = { .tv_sec = ms / 1000, .tv_nsec = (ms % 1000) * 1000000L }, rem;
    while (nanosleep(&req, &rem) == -1) {
        if (errno != EINTR) return -1;
        req = rem;                   /* continue with what was left */
    }
    return 0;
}

int main(void) {
    printf("sleep 30 ms: %d\\n", sleep_ms(30));
    struct timespec bad = { .tv_sec = 0, .tv_nsec = 1000000000L };   /* must be < 1e9 */
    if (nanosleep(&bad, NULL) == -1 && errno == EINVAL) printf("tv_nsec out of range: EINVAL\\n");
    return 0;
}
`,
        output: 'sleep 30 ms: 0\ntv_nsec out of range: EINVAL\n',
      },
      {
        title: 'Sleep for 50 milliseconds',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <time.h>

int main(void) {
    struct timespec t0, t1, req = { .tv_sec = 0, .tv_nsec = 50 * 1000000L };
    if (clock_gettime(CLOCK_MONOTONIC, &t0) == -1) return 1;
    if (nanosleep(&req, NULL) == -1) { perror("nanosleep"); return 1; }
    if (clock_gettime(CLOCK_MONOTONIC, &t1) == -1) return 1;
    long long ns = (t1.tv_sec - t0.tv_sec) * 1000000000LL + (t1.tv_nsec - t0.tv_nsec);
    printf("slept at least 50 ms: %s\\n", ns >= 50000000 ? "yes" : "no");
    return 0;
}
`,
        output: 'slept at least 50 ms: yes\n',
        note: 'The sleep lasts at least as long as requested, usually slightly longer; the elapsed time is checked, not printed, because it varies.',
      },
      {
        title: 'tv_nsec must be below one second: EINVAL',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <time.h>

int main(void) {
    struct timespec bad = { 0, 1500000000 }, neg = { -1, 0 }, ok = { 0, 1000000 };
    if (nanosleep(&bad, NULL) == -1 && errno == EINVAL) printf("tv_nsec = 1.5e9: EINVAL\\n");
    if (nanosleep(&neg, NULL) == -1 && errno == EINVAL) printf("tv_sec = -1    : EINVAL\\n");
    if (nanosleep(&ok, NULL) == 0) printf("1 ms           : ok\\n");
    return 0;
}
`,
        output: 'tv_nsec = 1.5e9: EINVAL\ntv_sec = -1    : EINVAL\n1 ms           : ok\n',
        note: '1.5 s must be written as { 1, 500000000 }, not { 0, 1500000000 }; an out-of-range tv_nsec or a negative value fails at once with EINVAL.',
      },
    ],
    behavior: [
      'Returns 0 after sleeping the full time, or -1 with errno EINTR (interrupted by a signal handler; rem holds the remaining time), EINVAL (tv_nsec outside 0..999999999 or negative tv_sec), EFAULT.',
      'x86-64: nanosleep is 35, clock_nanosleep is 230 (glibc\'s nanosleep calls clock_nanosleep).',
      'Never restarted automatically after a signal handler, regardless of SA_RESTART.',
      'The actual sleep is rounded up by timer slack and scheduler latency.',
    ],
    mistakes: [
      'Setting tv_nsec to 1000000000 or more for "one second": it fails with EINVAL. Put whole seconds in tv_sec.',
      'Ignoring EINTR and sleeping less than intended when signals arrive: loop with rem, or use clock_nanosleep with TIMER_ABSTIME.',
      'Using sleep() in a loop to wait for a condition: it wastes latency and CPU wake-ups. Wait on the event itself with poll/epoll or a condition variable.',
    ],
    related: ['sys-clock-gettime', 'sys-sigaction', 'sys-poll'],
    lessons: ['m8-sched', 'm9-signals'],
    aliases: ['sleep', 'usleep', 'clock_nanosleep', 'TIMER_ABSTIME', 'timespec', 'EINTR', 'delay', 'syscall'],
  },
  // ──────────────────────────────── Devices ────────────────────────────────
  {
    id: 'sys-ioctl',
    name: 'ioctl',
    cat: 'syscall',
    group: 'Devices',
    header: '<sys/ioctl.h>',
    syntax: 'int ioctl(int fd, unsigned long request, ... /* void *argp */);',
    summary: 'Sends a device- or file-specific control command to the driver behind a descriptor; the catch-all for operations that are not read or write.',
    explain: [
      '`ioctl` (syscall **16**: `rdi = fd`, `rsi = request`, `rdx = arg`) passes a request code and usually a pointer straight to the driver\'s `unlocked_ioctl` handler (the `file_operations` of a character device, a socket, a tty...). The driver decodes the request, uses `copy_from_user`/`copy_to_user` on the pointer, and returns. Each subsystem defines its own requests: terminal size (`TIOCGWINSZ`), bytes waiting to be read (`FIONREAD`), network interface configuration (`SIOCGIFADDR`, `SIOCGIFFLAGS`), block device size (`BLKGETSIZE64`), and anything a driver author needs.',
      'Request codes are built with the `_IO`, `_IOR`, `_IOW`, `_IOWR` macros, which pack a direction (read/write), a type letter, a command number and the argument size into 32 bits, so the kernel and tools can tell how much memory the argument covers.',
      'If the driver does not understand a request, `ioctl` fails with **`ENOTTY`** ("Inappropriate ioctl for device") — a historical name from when ioctl was mainly for terminals. Because the argument is untyped (`...`), the compiler cannot check it: passing the wrong type is a silent bug.',
    ],
    examples: [
      {
        title: 'FIONREAD on a pipe, ENOTTY for a terminal request',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <sys/ioctl.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) == -1) return 1;
    if (write(p[1], "hello", 5) != 5) return 1;

    int avail = 0;
    if (ioctl(p[0], FIONREAD, &avail) == -1) { perror("ioctl"); return 1; }
    printf("bytes waiting in the pipe: %d\\n", avail);

    struct winsize ws;
    if (ioctl(p[0], TIOCGWINSZ, &ws) == -1)          /* a pipe is not a terminal */
        printf("TIOCGWINSZ on a pipe: %s\\n", strerror(errno));
    close(p[0]);
    close(p[1]);
    return 0;
}
`,
        output: 'bytes waiting in the pipe: 5\nTIOCGWINSZ on a pipe: Inappropriate ioctl for device\n',
      },
      {
        title: 'FIONBIO: switch a descriptor to non-blocking',
        code: `#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <sys/ioctl.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) == -1) return 1;
    int on = 1;
    if (ioctl(p[0], FIONBIO, &on) == -1) { perror("ioctl"); return 1; }
    printf("O_NONBLOCK now set: %d\\n", (fcntl(p[0], F_GETFL) & O_NONBLOCK) != 0);
    char c;
    if (read(p[0], &c, 1) == -1 && errno == EAGAIN) printf("read on empty pipe: EAGAIN\\n");
    close(p[0]);
    close(p[1]);
    return 0;
}
`,
        output: 'O_NONBLOCK now set: 1\nread on empty pipe: EAGAIN\n',
        note: 'FIONBIO with a non-zero int sets O_NONBLOCK, the same flag fcntl(F_SETFL) sets, so a read on the empty pipe fails with EAGAIN instead of blocking.',
      },
      {
        title: 'FIONREAD on UDP: size of the next datagram (Linux)',
        code: `#define _GNU_SOURCE
#include <stdio.h>
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <unistd.h>

int main(void) {
    int sv[2];
    if (socketpair(AF_UNIX, SOCK_DGRAM, 0, sv) == -1) return 1;
    if (send(sv[0], "hello", 5, 0) != 5 || send(sv[0], "hi", 2, 0) != 2) return 1;
    char buf[16];
    for (int i = 0; i < 2; i++) {
        int avail;
        if (ioctl(sv[1], FIONREAD, &avail) == -1) { perror("ioctl"); return 1; }
        ssize_t n = recv(sv[1], buf, sizeof buf, 0);
        printf("FIONREAD %d, recv %zd: %.*s\\n", avail, n, (int)(n > 0 ? n : 0), buf);
    }
    close(sv[0]);
    close(sv[1]);
    return 0;
}
`,
        output: 'FIONREAD 5, recv 5: hello\nFIONREAD 2, recv 2: hi\n',
        note: 'On a datagram socket Linux reports only the size of the first queued datagram, not the total, because one recv returns one datagram. Use it to size the buffer.',
      },
    ],
    behavior: [
      'Usually returns 0 on success (some requests return a non-negative value), -1 with errno: ENOTTY (request not supported by this kind of file), EBADF, EFAULT (bad argument pointer), EINVAL (bad request or argument), EPERM/EACCES (privileged request).',
      'x86-64 syscall 16; 32-bit programs on a 64-bit kernel go through compat_ioctl translation.',
      'Request numbers encode direction and argument size (_IOR/_IOW/_IOWR); the same number can mean different things for different drivers.',
      'isatty(fd) is implemented with an ioctl (TCGETS) and reports ENOTTY for non-terminals.',
    ],
    mistakes: [
      'Passing the value instead of a pointer (ioctl(fd, FIONREAD, avail)): the driver writes to a random address. Pass &avail of the documented type.',
      'Using an int where the request expects a different type (e.g. a long or struct): check the request\'s documentation or header (_IOR size) and use exactly that type.',
      'Adding a new ioctl to your own driver for something that fits read/write, sysfs or netlink: prefer those interfaces; ioctls are hard to evolve and to audit.',
    ],
    related: ['sys-open', 'sys-read', 'sys-pipe', 'sys-setsockopt'],
    lessons: ['m9-ioctl-fcntl', 'm8-devfiles', 'm12-chardev'],
    aliases: ['FIONREAD', 'TIOCGWINSZ', 'ENOTTY', '_IOR', '_IOW', 'device control', 'driver', 'unlocked_ioctl', 'SIOCGIFADDR', 'syscall'],
  },
];
