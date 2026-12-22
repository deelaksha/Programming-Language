import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 9, status: 'ready' });

// m9-ioctl-fcntl split into two parts: ioctl (device-specific requests), then fcntl (generic fd flags).
export const parts: Lesson[] = [
  L({
    id: 'm9-ioctl-fcntl.1', title: 'ioctl',
    summary: 'ioctl sends a device-specific request to whatever is behind an fd. It fails with ENOTTY when that kind of file does not understand the request.',
    prerequisites: ['m9-dup', 'm9-pipes'],
    intro: [
      'Some operations do not fit read and write: "how big is this terminal window?", "how many bytes are waiting in this pipe?", "what are this network interface\'s flags?". For these, Linux has **ioctl** ("I/O control"), called as `ioctl(fd, request, arg)`. It is a side door to the driver. The **request code** is a number that names the command, and `arg` usually points to a variable the kernel fills in or reads.',
      'Each kind of file defines its own requests. **FIONREAD** asks how many bytes can be read right now; pipes, sockets and terminals support it. **TIOCGWINSZ** asks a terminal for its size in rows and columns and fills a `struct winsize`. Network tools such as `ethtool` talk to drivers through ioctls on a socket.',
      'If the file behind the fd does not support a request, ioctl returns -1 with errno **ENOTTY**, "inappropriate ioctl for device". The name is historical: the first ioctls were all for terminals (TTYs). **Always check the return value**: when ioctl fails, the variable you passed was not filled in.',
    ],
    terms: [
      { term: 'ioctl', meaning: 'A device- or subsystem-specific control call: ioctl(fd, request, arg).' },
      { term: 'Request code', meaning: 'The number naming an ioctl command, such as FIONREAD or TIOCGWINSZ.' },
      { term: 'FIONREAD', meaning: 'ioctl request: how many bytes can be read right now. The answer is stored in an int.' },
      { term: 'TIOCGWINSZ', meaning: 'Terminal ioctl request: get the window size (rows and columns) into a struct winsize.' },
      { term: 'ENOTTY', meaning: 'ioctl error: this kind of file does not understand that request.' },
    ],
    program: { realOnly: true, note: 'FIONREAD follows the pipe\'s contents: 0 when empty, 5 after writing "12345", 3 after reading 2 bytes. TIOCGWINSZ is a terminal request, and a pipe is not a terminal, so ioctl returns -1 with ENOTTY. In the System calls tab: ioctl(3, FIONREAD, [0]), ioctl(3, FIONREAD, [5]), ioctl(3, FIONREAD, [3]) and ioctl(3, TIOCGWINSZ, ...) = -1 ENOTTY. There is also an ioctl(1, TCGETS, ...) = -1 ENOTTY that the program did not write: stdio asks whether stdout is a terminal to choose its buffering, and in the sandbox it is a pipe.', code: String.raw`#include <errno.h>
#include <stdio.h>
#include <sys/ioctl.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) != 0) { perror("pipe"); return 1; }
    int avail = -1;
    ioctl(p[0], FIONREAD, &avail);              // bytes waiting in the pipe
    printf("empty pipe: FIONREAD says %d\n", avail);
    write(p[1], "12345", 5);
    ioctl(p[0], FIONREAD, &avail);
    printf("after writing 5: FIONREAD says %d\n", avail);
    char buf[2];
    read(p[0], buf, 2);
    ioctl(p[0], FIONREAD, &avail);
    printf("after reading 2: FIONREAD says %d\n", avail);
    struct winsize ws;
    int r = ioctl(p[0], TIOCGWINSZ, &ws);       // a terminal request on a pipe
    printf("TIOCGWINSZ on a pipe: %d, %s\n", r, errno == ENOTTY ? "ENOTTY" : "other");
    close(p[0]);
    close(p[1]);
    return 0;
}
` },
    internals: [
      '**Dispatch.** ioctl is one system call for thousands of commands. The kernel looks at the file behind the fd and passes the request to the code for that kind of file: the pipe code, the terminal layer, the socket layer, or a device driver\'s `unlocked_ioctl` function.',
      '**Handle.** That code checks the request number and copies data to or from the user\'s `arg` with copy_to_user and copy_from_user.',
      '**Encode.** Request codes are built with macros from <asm/ioctl.h>: `_IO`, `_IOR` (the kernel writes into user memory), `_IOW` (the kernel reads it) and `_IOWR`. They pack the direction, the argument size and a driver-chosen number into one integer, which lets tools such as strace decode the argument.',
      '**No type check (optional).** ioctl arguments are just pointers, so the compiler cannot check that you passed the right type. FIONREAD expects an `int *`; a pointer to a smaller variable lets the kernel write past it.',
    ],
    experiments: [
      'Example 1: `int n; ioctl(p[0], FIONREAD, &n);` on a pipe holding "hello" sets n to 5. Nothing is read: the 5 bytes are still in the pipe for the next read().',
      'Example 2: `ioctl(STDOUT_FILENO, TIOCGWINSZ, &ws)` returns 0 and fills ws.ws_row and ws.ws_col when stdout is a terminal. Run the same program as `./prog | cat` and it returns -1 with ENOTTY, because stdout is now a pipe.',
      'Example 3: `ioctl(99, FIONREAD, &n)` on an fd number that is not open returns -1 with errno EBADF, not ENOTTY. There is no file at all to ask.',
      'In the program, write "12345" twice before the second FIONREAD. What does it print?',
    ],
    debug: {
      brief: 'A tool sizes its output to the terminal: `struct winsize ws; ioctl(STDOUT_FILENO, TIOCGWINSZ, &ws); int width = ws.ws_col;`. In a terminal it works. Run as `./tool | less` or with output redirected to a file, it prints lines of a random width, different from run to run. Why?',
      hint: 'What is stdout when the output goes into a pipe or a file? What does ioctl return then?',
      rootCause: 'When stdout is a pipe or a file, TIOCGWINSZ is not supported: ioctl returns -1 with ENOTTY and does not fill ws. The program ignores the return value and reads ws.ws_col, which was never initialized, so the width is indeterminate.',
      fix: 'Check the result and use a default: `int width = 80; if (ioctl(STDOUT_FILENO, TIOCGWINSZ, &ws) == 0 && ws.ws_col > 0) width = ws.ws_col;`.',
    },
    quiz: [
      { q: 'What does ioctl(fd, TIOCGWINSZ, &ws) return when fd is a pipe?', options: ['-1 with errno ENOTTY', '0, with 0 rows and 0 columns', '-1 with errno EBADF', 'It blocks'], answer: 0, explain: 'A pipe has no window size. The request is not supported for that kind of file, so ioctl fails with ENOTTY.' },
      { q: 'A pipe holds 5 bytes. The program calls ioctl(p[0], FIONREAD, &n) twice in a row. What is n after the second call?', options: ['5', '0', '10', '-1'], answer: 0, explain: 'FIONREAD only reports how much is waiting; it does not consume anything.' },
      { q: 'Which part of the kernel handles an ioctl request on a device file?', options: ['The device\'s driver (its unlocked_ioctl function)', 'The C library', 'The scheduler', 'The page cache'], answer: 0, explain: 'The kernel passes the request to the code for that kind of file; for a device, that is its driver.' },
    ],
    practical: { task: 'Which errno value does ioctl set when the file does not understand the request?', accept: ['enotty'], hint: 'Its message is "Inappropriate ioctl for device".', explain: 'ENOTTY: historically, "this is not a terminal". Today it means the request is not supported for this kind of file.' },
  }),

  L({
    id: 'm9-ioctl-fcntl.2', title: 'fcntl',
    summary: 'fcntl reads and changes an open fd\'s flags: status flags such as O_NONBLOCK with F_GETFL/F_SETFL, and the close-on-exec flag with F_GETFD/F_SETFD.',
    prerequisites: ['m9-ioctl-fcntl.1'],
    intro: [
      '**fcntl** ("file control"), called as `fcntl(fd, cmd, ...)`, reads and changes the properties of an fd that is already open. Unlike ioctl, it works the same on every kind of file. It changes the kernel\'s general bookkeeping instead of asking a driver.',
      '`F_GETFL` returns the **file status flags**, and `F_SETFL` sets them. One of them is **O_NONBLOCK**: with it, a read that would have to wait, for example on an empty pipe, returns -1 at once with errno EAGAIN. F_SETFL replaces all the changeable flags at once, so **always change status flags with a read-modify-write**: `int fl = fcntl(fd, F_GETFL); fcntl(fd, F_SETFL, fl | O_NONBLOCK);`.',
      '`F_GETFD` and `F_SETFD` handle the descriptor flag **FD_CLOEXEC** ("close on exec"). An fd marked with it is closed automatically when the process calls exec, so the new program does not inherit it.',
    ],
    terms: [
      { term: 'fcntl', meaning: 'File control: read or change the flags (and more) of an open fd.' },
      { term: 'File status flags', meaning: 'O_APPEND, O_NONBLOCK and others, read with F_GETFL and set with F_SETFL. Stored in the open file description.' },
      { term: 'O_NONBLOCK', meaning: 'Status flag: a call that would have to wait fails at once with EAGAIN.' },
      { term: 'FD_CLOEXEC', meaning: 'Descriptor flag: close this fd on a successful exec. Read with F_GETFD, set with F_SETFD.' },
      { term: 'Read-modify-write', meaning: 'Get the current flags, change one bit, and set them all back, so the other flags survive.' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'cloexec' }, caption: 'The "Close-on-exec" example marks fd 3 with FD_CLOEXEC, forks, and execs a worker: fd 3 disappears from the child, fd 4 survives. Then open "Pipe full, non-blocking" to see O_NONBLOCK, a status flag kept in the open file description.' },
    program: { realOnly: true, note: 'F_GETFL shows O_NONBLOCK off; after the read-modify-write it is on, and read on the empty pipe returns -1 with EAGAIN instead of waiting forever. FD_CLOEXEC is 0 on a new pipe fd and 1 after F_SETFD. In the System calls tab: fcntl(3, F_GETFL) = 0 (flags O_RDONLY), fcntl(3, F_SETFL, O_RDONLY|O_NONBLOCK), read(3, ...) = -1 EAGAIN and fcntl(4, F_SETFD, FD_CLOEXEC).', code: String.raw`#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    int p[2];
    if (pipe(p) != 0) { perror("pipe"); return 1; }
    int fl = fcntl(p[0], F_GETFL);              // status flags
    printf("O_NONBLOCK before: %s\n", (fl & O_NONBLOCK) ? "on" : "off");
    fcntl(p[0], F_SETFL, fl | O_NONBLOCK);      // read-modify-write: add one flag
    printf("O_NONBLOCK after:  %s\n", (fcntl(p[0], F_GETFL) & O_NONBLOCK) ? "on" : "off");
    char c;
    ssize_t n = read(p[0], &c, 1);              // empty pipe: no waiting
    printf("read on the empty pipe: %zd, %s\n", n, strerrorname_np(errno));

    printf("FD_CLOEXEC before: %d\n", fcntl(p[1], F_GETFD) & FD_CLOEXEC);
    fcntl(p[1], F_SETFD, FD_CLOEXEC);           // descriptor flag: close on exec
    printf("FD_CLOEXEC after:  %d\n", fcntl(p[1], F_GETFD) & FD_CLOEXEC);
    close(p[0]);
    close(p[1]);
    return 0;
}
` },
    internals: [
      '**Descriptor flag.** FD_CLOEXEC is stored in the process\'s fd table slot, so a dup\'d copy of the fd does not share it.',
      '**Status flags.** O_APPEND and O_NONBLOCK are stored in the **open file description**, which dup\'d fds and fds inherited across fork share. Setting O_NONBLOCK through one fd makes the other non-blocking too. The access mode (O_RDONLY, O_WRONLY, O_RDWR) is stored there as well, but F_SETFL cannot change it.',
      '**Atomic close-on-exec.** Setting FD_CLOEXEC with a separate fcntl after open leaves a short window in which another thread can fork and exec, leaking the fd. `O_CLOEXEC` passed to open (and `pipe2(p, O_CLOEXEC)`, `SOCK_CLOEXEC`) sets the flag atomically when the fd is created.',
      '**More commands (optional).** `F_DUPFD` duplicates an fd like dup but with a minimum number. `F_SETLK`/`F_SETLKW` lock parts of a file. On Linux, `F_GETPIPE_SZ`/`F_SETPIPE_SZ` read and change a pipe\'s capacity (65536 bytes by default).',
    ],
    experiments: [
      'Example 1: `fcntl(fd, F_SETFL, O_NONBLOCK);` on a file opened with O_APPEND turns O_APPEND off: F_SETFL sets the flags to exactly what you pass. The read-modify-write form keeps it. Checked with gcc on x86-64 Linux.',
      'Example 2: `int d = dup(p[0]);`, then O_NONBLOCK is set on p[0]. `fcntl(d, F_GETFL) & O_NONBLOCK` is non-zero too: both fds share one open file description. Setting FD_CLOEXEC on p[0], though, leaves `fcntl(d, F_GETFD)` at 0.',
      'Example 3: `fcntl(p[1], F_GETFL) & O_ACCMODE` equals O_WRONLY (1) for a pipe\'s write end, and 0 (O_RDONLY) for the read end.',
      'Remove the F_SETFL line from the program. What happens at the read? (The sandbox stops the program after a few seconds.)',
    ],
    debug: {
      brief: 'A log file is opened with O_WRONLY | O_CREAT | O_TRUNC | O_APPEND so every write goes to the end. Later the code calls `fcntl(fd, F_SETFL, O_NONBLOCK);`, and after some other code does `lseek(fd, 0, SEEK_SET)`, the next write("LINE 2\\n") overwrites "line 1" instead of being appended. Why?',
      hint: 'What does F_SETFL do with the flags you do not pass?',
      rootCause: 'F_SETFL sets the changeable status flags to exactly the value given, so passing only O_NONBLOCK clears O_APPEND (checked: F_GETFL & O_APPEND is 0 afterwards). Without O_APPEND, write goes to the current offset, which lseek moved to 0.',
      fix: 'Read, modify, write: `int fl = fcntl(fd, F_GETFL); fcntl(fd, F_SETFL, fl | O_NONBLOCK);` (and check both return values).',
    },
    quiz: [
      { q: 'Where is O_NONBLOCK stored?', options: ['In the open file description, shared by dup\'d and inherited fds', 'In the process\'s fd table slot', 'In the inode on disk', 'In the C library'], answer: 0, explain: 'It is a file status flag. Every fd that refers to the same open file description sees it.' },
      { q: 'Which pair of commands reads and changes FD_CLOEXEC?', options: ['F_GETFD / F_SETFD', 'F_GETFL / F_SETFL', 'F_DUPFD / F_SETLK', 'FIONREAD / TIOCGWINSZ'], answer: 0, explain: 'FD_CLOEXEC is the descriptor flag, handled by F_GETFD/F_SETFD. F_GETFL/F_SETFL handle status flags.' },
      { q: 'Why is open(path, O_RDONLY | O_CLOEXEC) better than open followed by fcntl(fd, F_SETFD, FD_CLOEXEC) in a multithreaded program?', options: ['Another thread could fork and exec between the two calls and leak the fd', 'It is faster', 'fcntl cannot set FD_CLOEXEC', 'There is no difference'], answer: 0, explain: 'O_CLOEXEC sets the flag atomically when the fd is created, closing the window.' },
      { q: 'What does read return on an empty pipe whose read end has O_NONBLOCK, while the write end is still open?', options: ['-1 with errno EAGAIN', '0', 'It waits for data', '-1 with errno ENOTTY'], answer: 0, explain: 'Without O_NONBLOCK it would wait; with it, the call fails at once with EAGAIN. The program shows this.' },
    ],
    practical: { task: 'Write the fcntl command constant that reads the file status flags (such as O_NONBLOCK) of an fd.', accept: ['f_getfl'], hint: 'GET + FL(ags).', explain: 'F_GETFL returns the access mode and status flags; F_SETFL changes the status flags. F_GETFD/F_SETFD are for FD_CLOEXEC.' },
  }),
];
