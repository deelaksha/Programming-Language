import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 9, status: 'ready' });

// m9-dup split into 2 one-idea lessons: dup (a second fd for the same open file) and dup2 (redirection).
// Both programs are real (system calls are not in the simulator), create their own file in the current
// directory, check every call, close what they open and remove the file. The fd numbers printed are the
// same here and in the sandbox.
export const parts: Lesson[] = [
  L({
    id: 'm9-dup.1', title: 'dup',
    summary: 'dup gives a second file descriptor for the same open file, so both numbers share one offset.',
    prerequisites: ['m9-fileio', 'm9-fork'],
    intro: [
      'Behind every fd is a kernel object created by one `open` call: the **open file description**. It holds the file offset, the access mode and status flags such as O_APPEND. The fd number is only an index in the process\'s fd table that points at it.',
      '`int dup(int fd)` makes a **second fd that points at the same open file description**. It returns the lowest free number (or -1 with errno set, for example EBADF if fd is not open). Since there is only one description, both fds share **one offset**: a write through either moves it for both.',
      'Compare a second `open` of the same file: that creates a **new** description with its own offset starting at 0. Two opens can overwrite each other\'s bytes; an fd and its dup cannot, because each write continues where the last one, through either number, ended.',
      'Closing one of the two fds leaves the other working. The description is freed only when the last fd pointing at it is closed.',
    ],
    terms: [
      { term: 'Open file description', meaning: 'The kernel object behind one open(): offset, access mode and status flags. Shared by dup\'d fds and across fork.' },
      { term: 'dup(fd)', meaning: 'Returns a new fd, the lowest free one, that refers to the same open file description as fd.' },
      { term: 'Reference count', meaning: 'How many fds point at a description. close decrements it; at 0 the description is freed.' },
      { term: 'FD_CLOEXEC', meaning: 'A per-fd flag, "close this fd on exec". It belongs to the fd, not the description, and dup does not copy it.' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'dup' }, caption: 'The "dup vs a second open" example: dup 3 gives fd 4 pointing at the same description, so AAAA and BBBB end up one after the other. The second open gets its own description at offset 0 and overwrites the start. Watch the arrows from the fd table and the two offsets.' },
    program: { realOnly: true, code: "#include <fcntl.h>\n#include <stdio.h>\n#include <unistd.h>\n\nint main(void) {\n    const char *path = \"m9-dup-demo.txt\";\n    int fd = open(path, O_RDWR | O_CREAT | O_TRUNC, 0644);\n    if (fd < 0) { perror(\"open\"); return 1; }\n    int copy = dup(fd);                           // same open file description: one shared offset\n    int other = open(path, O_RDWR);               // a second open: a description with its own offset\n    if (copy < 0 || other < 0) { perror(\"dup/open\"); return 1; }\n    printf(\"fd %d, dup(fd) %d, second open %d\\n\", fd, copy, other);\n\n    if (write(fd, \"AAAA\", 4) != 4 || write(copy, \"BBBB\", 4) != 4) { perror(\"write\"); return 1; }\n    printf(\"offsets: fd %ld, copy %ld, other %ld\\n\", (long)lseek(fd, 0, SEEK_CUR),\n           (long)lseek(copy, 0, SEEK_CUR), (long)lseek(other, 0, SEEK_CUR));\n    if (write(other, \"cc\", 2) != 2) { perror(\"write\"); return 1; }   // other is still at offset 0\n\n    char buf[16];\n    int in = open(path, O_RDONLY);                // a fresh fd shows what reached the file\n    ssize_t n = in < 0 ? -1 : read(in, buf, sizeof buf);\n    if (n < 0 || close(in) != 0 || close(other) != 0 || close(copy) != 0 || close(fd) != 0) { perror(\"read/close\"); return 1; }\n    if (unlink(path) != 0) { perror(\"unlink\"); return 1; }\n    printf(\"file holds \\\"%.*s\\\"\\n\", (int)n, buf);\n    return 0;\n}\n", note: 'Runs for real. fd 3 is the open, dup(3) returns 4, and the second open returns 5. "AAAA" through fd 3 and "BBBB" through the copy land one after the other: both see offset 8. The second open has its own offset, still 0, so its "cc" overwrites the first two bytes. A fresh fd reads the result: "ccAABBBB". In the System calls tab look for dup(3) = 4.' },
    internals: [
      'In the kernel, dup copies a pointer into a free slot of the fd table and increments the reference count of the open file description (Linux: `struct file`). That is why the offset is shared: there is only one. close on either fd removes its slot and decrements the count.',
      'What is shared and what is not: the offset and the **status flags** (O_APPEND, O_NONBLOCK) live in the description, so changing O_NONBLOCK through one fd changes it for every copy. The **descriptor flag** FD_CLOEXEC lives in the fd table slot, and the copy made by dup starts with it cleared.',
      'fork shares descriptions the same way: the child\'s fd table is a copy of the parent\'s, so parent and child share each file\'s offset, exactly like an fd and its dup.',
    ],
    experiments: [
      'Example 1: fd 3 is open at offset 0. `int d = dup(3); write(3, "ab", 2); write(d, "cd", 2);` The file holds "abcd": the second write starts at offset 2, where the first ended.',
      'Example 2: the same with `int d = open(path, O_RDWR);` instead of dup: the second write starts at its own offset 0 and the file holds "cd".',
      'Example 3: fds 0, 1, 2, 3 are open. `close(0); dup(3);` returns 0, the lowest free number: standard input now reads from fd 3\'s file. This is how programs redirected input before dup2 existed.',
      'In the program, after the writes call `lseek(copy, 0, SEEK_SET)` and print lseek(fd, 0, SEEK_CUR): it is 0 too, because the two fds share the offset.',
    ],
    debug: {
      brief: 'A report writer opens report.txt twice with O_WRONLY | O_CREAT | O_TRUNC: one fd for the header, one for the body. It writes the 20-byte header through the first fd, then the body through the second. The finished file has no header: it starts with the body.',
      hint: 'How many open file descriptions are there, and where is each offset when the body is written?',
      rootCause: 'Two opens create two descriptions with separate offsets. The header write moved only the first offset to 20; the body fd was still at 0, so the body overwrote the header.',
      fix: 'Use one description: make the second fd with `dup(first)` so the body continues at offset 20, or simply write both through the same fd.',
    },
    quiz: [
      { q: 'fd 3 is open on a file with offset 0. After `int d = dup(3); write(3, "ab", 2); write(d, "cd", 2);`, what is in the file?', options: ['"cd"', '"abcd"', '"cdab"', '"ab"'], answer: 1, explain: 'Both fds share one offset. The first write puts "ab" at 0 and moves the offset to 2; the second writes "cd" at 2.' },
      { q: 'fds 0 to 4 are open. What does dup(2) return?', options: ['2', '3', '5', '-1'], answer: 2, explain: 'dup returns the lowest free number. 0 to 4 are taken, so it returns 5.' },
      { q: 'fd 3 and d = dup(3) are open. The program calls close(3). What happens to d?', options: ['It still works: the description is freed only when the last fd is closed', 'It is closed too', 'It now fails with EBADF', 'Its offset goes back to 0'], answer: 0, explain: 'close(3) removes one reference. d still points at the description, with the same offset.' },
      { q: 'Which of these does an fd made by dup NOT share with the original?', options: ['The file offset', 'The O_APPEND status flag', 'The FD_CLOEXEC flag', 'The file it refers to'], answer: 2, explain: 'FD_CLOEXEC is a per-fd flag and starts cleared on the copy. The offset, status flags and file belong to the shared description.' },
    ],
    practical: { task: 'fd 3 is a file at offset 0, and d = dup(3). The program writes 10 bytes through fd 3 and then 5 through d. What does lseek(3, 0, SEEK_CUR) return?', accept: ['15'], hint: 'How many offsets are there?', explain: 'One shared offset: 10 + 5 = 15.' },
  }),

  L({
    id: 'm9-dup.2', title: 'dup2',
    summary: 'dup2(old, new) makes fd new refer to the same open file as old; it is how shells redirect standard input and output.',
    prerequisites: ['m9-dup.1'],
    intro: [
      '`int dup2(int oldfd, int newfd)` works like dup but you choose the number: afterwards `newfd` refers to the same open file description as `oldfd`, and dup2 returns `newfd`. If `newfd` was already open, dup2 first closes it, and it does the close and the copy as **one step**.',
      'This is **redirection**. `dup2(fd, STDOUT_FILENO)` (STDOUT_FILENO is 1) makes standard output refer to fd\'s file, so everything written to fd 1, including every printf, goes there, without that code knowing anything about it. A shell runs `ls > out.txt` like this: after fork, the child opens out.txt, calls dup2(fd, 1), closes fd and execs ls; ls simply writes to fd 1.',
      'To redirect only for a while inside one program: save the original with `saved = dup(1)`, redirect with `dup2(fd, 1)`, and later restore with `dup2(saved, 1)` and close saved. printf keeps text in a buffer inside the program before it calls write, so call **`fflush(stdout)` before every switch**; otherwise buffered text can come out on the wrong side of it.',
    ],
    terms: [
      { term: 'dup2(old, new)', meaning: 'Makes fd new refer to the same open file description as old, closing new first if it was open. Returns new.' },
      { term: 'Redirection', meaning: 'Making a standard fd (0, 1 or 2) refer to a file or pipe chosen by someone else, typically the shell.' },
      { term: 'STDIN_FILENO, STDOUT_FILENO, STDERR_FILENO', meaning: 'The constants 0, 1 and 2 from <unistd.h>.' },
      { term: 'fflush(stdout)', meaning: 'Makes stdio pass the text it has buffered for stdout to write() now.' },
      { term: 'dup3', meaning: 'Linux variant of dup2 that can also set O_CLOEXEC on the new fd.' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'redirect' }, caption: 'The "Redirect stdout with dup2" example saves fd 1, points it at a file, writes, and restores it. Watch which description fd 1 points at after each call and where the bytes land. Then try "Shell: ls | wc".' },
    program: { realOnly: true, code: "#include <fcntl.h>\n#include <stdio.h>\n#include <unistd.h>\n\nint main(void) {\n    const char *path = \"m9-dup2-demo.txt\";\n    int fd = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0644);\n    if (fd < 0) { perror(\"open\"); return 1; }\n    printf(\"1. before the redirect\\n\");\n    if (fflush(stdout) != 0) return 1;            // write out line 1 while fd 1 is still the old stdout\n\n    int saved = dup(STDOUT_FILENO);               // keep a second fd for the original stdout\n    if (saved < 0 || dup2(fd, STDOUT_FILENO) != STDOUT_FILENO) { perror(\"dup/dup2\"); return 1; }\n    printf(\"2. this line goes into the file\\n\");  // printf still writes to fd 1, which is now the file\n    if (fflush(stdout) != 0) return 1;\n    if (dup2(saved, STDOUT_FILENO) != STDOUT_FILENO || close(saved) != 0 || close(fd) != 0) { perror(\"restore\"); return 1; }\n    printf(\"3. stdout restored (saved was fd %d)\\n\", saved);\n\n    char buf[64];\n    int in = open(path, O_RDONLY);                // a fresh fd proves what reached the file\n    ssize_t n = in < 0 ? -1 : read(in, buf, sizeof buf);\n    if (n < 0 || close(in) != 0 || unlink(path) != 0) { perror(\"read/cleanup\"); return 1; }\n    printf(\"the file holds: %.*s\", (int)n, buf);\n    return 0;\n}\n", note: 'Runs for real. Line 1 is flushed while fd 1 is still the original stdout. dup(1) saves it as fd 4, dup2(3, 1) points fd 1 at the file, and line 2, printed with an ordinary printf, goes into the file. dup2(4, 1) restores stdout and line 3 appears normally. A fresh fd opened on the file proves line 2 reached it. In the System calls tab, find write(1, "2. this line goes into the file\\n", 32) between the two dup2 calls: the same fd 1, a different file.' },
    internals: [
      'dup2 when newfd is open: the kernel points the slot at the new description and then drops the reference to the old one, all under one lock. Doing `close(1); dup(fd);` by hand also yields fd 1 when 0 is open, but in a multi-threaded program another thread could open a file and take number 1 between the two calls.',
      'Edge cases: if oldfd is not a valid fd, dup2 fails with EBADF and does **not** close newfd. If oldfd equals newfd and is valid, dup2 does nothing and returns newfd.',
      'Why the fflush matters: when stdout is a terminal, stdio flushes at every newline, so the bug hides. When stdout is a pipe or a file (the Output tab, `./prog > out.txt`), stdio waits until its buffer is full or flushed. Text printed before the dup2 but still in the buffer would then be written after it, into the file.',
      'Shell redirections are dup2 calls run left to right. `cmd > file 2>&1` is "fd 1 → file, then fd 2 → copy of fd 1 (the file)": both go to the file. `cmd 2>&1 > file` is "fd 2 → copy of fd 1 (still the terminal), then fd 1 → file": errors still reach the terminal.',
    ],
    experiments: [
      'Example 1: fd 1 is the terminal and fd 3 is out.txt. `dup2(3, 1)` returns 1; `printf("hi\\n"); fflush(stdout);` writes "hi\\n" into out.txt, and nothing appears on the terminal.',
      'Example 2: `dup2(1, 2)` makes stderr a copy of stdout. `fprintf(stderr, "oops\\n")` now goes wherever stdout goes: this is the shell\'s `2>&1`.',
      'Example 3: `dup2(99, 1)` with fd 99 not open returns -1 with errno EBADF, and fd 1 is left unchanged: output still goes to the old stdout.',
      'In the program, remove the first `fflush(stdout)` and run it with output going to a pipe (the Output tab). Line 1 now ends up in the file, before line 2.',
    ],
    debug: {
      brief: 'A program prints "1. report starts", then saves stdout, calls dup2(fd, STDOUT_FILENO), prints "2. this belongs in the log", calls fflush(stdout) and restores stdout. When its output goes to a pipe, the log file contains line 1 as well, and line 1 is missing from the output. On a terminal the bug does not show up.',
      hint: 'When was "1. report starts" actually passed to write()? Where did fd 1 point at that moment?',
      rootCause: 'printf only copies text into stdio\'s buffer. With a pipe or file as stdout the buffer is written out only when full or flushed. Line 1 was still in the buffer when dup2 pointed fd 1 at the log, so the fflush after line 2 wrote both lines into the log. On a terminal stdout is line-buffered: line 1 was written at its newline, before the switch.',
      fix: 'Call `fflush(stdout)` before `dup2(fd, STDOUT_FILENO)` and again before restoring, or use write() directly for the redirected part.',
    },
    quiz: [
      { q: 'fd 1 is the terminal and fd 5 a file. What does dup2(5, 1) return, and where does printf output go afterwards (after fflush)?', options: ['5; the terminal', '1; the file', '0; both', '-1; nowhere'], answer: 1, explain: 'dup2 returns the new fd number, 1. Slot 1 now refers to the file, and stdio writes to fd 1.' },
      { q: 'Which shell command sends both normal output and errors of cmd into out.txt?', options: ['cmd 2>&1 > out.txt', 'cmd > out.txt 2>&1', 'cmd > out.txt 1>&2', 'cmd 2> out.txt'], answer: 1, explain: 'Redirections run left to right: fd 1 → out.txt, then fd 2 → a copy of fd 1, which is out.txt. In the first option fd 2 copies fd 1 while it is still the terminal.' },
      { q: 'Why save stdout with `saved = dup(1)` before `dup2(fd, 1)`?', options: ['dup2 fails unless fd 1 was duplicated first', 'dup2 closes the old fd 1; the saved copy keeps the original open so it can be restored with dup2(saved, 1)', 'To flush the stdio buffer', 'To make the file\'s offset start at 0'], answer: 1, explain: 'dup2 drops fd 1\'s reference to the original output. Without another fd pointing at it there is no way back.' },
      { q: 'dup2(99, 1) is called and fd 99 is not open. What happens?', options: ['Returns -1 with EBADF; fd 1 is unchanged', 'fd 1 is closed, then -1 is returned', 'fd 99 is opened on stdout', 'Returns 1'], answer: 0, explain: 'dup2 checks oldfd first. If it is invalid, nothing is closed and the call fails with EBADF.' },
    ],
    practical: { task: 'A shell runs `cmd 2>&1 > out.txt` from a terminal, and cmd writes one line to stdout and one to stderr. Where does the stderr line go? (terminal or file)', accept: ['terminal', 'the terminal'], hint: 'Apply the two redirections left to right, as two dup2 calls.', explain: '2>&1 runs first, while fd 1 is still the terminal, so fd 2 becomes a copy of the terminal. Then > out.txt changes only fd 1.' },
  }),
];
