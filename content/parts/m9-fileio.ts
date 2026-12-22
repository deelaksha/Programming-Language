import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 9, status: 'ready' });

// m9-fileio split into 5 one-idea lessons: open, read, write, the file offset, close. Every program is real
// (system calls are not in the simulator), creates its own file in the current directory, checks every call,
// closes what it opens and removes the file. The fd numbers printed are the same here and in the sandbox.
export const parts: Lesson[] = [
  L({
    id: 'm9-fileio.1', title: 'Open',
    summary: 'open asks the kernel for access to a file. It returns a file descriptor, the lowest free small number, or -1 with errno set.',
    prerequisites: ['m3-functions', 'm3-strings', 'm3-arrays'],
    intro: [
      'Every byte a Linux program reads or writes goes through the kernel. `printf` and `fgets` are C library conveniences. Underneath, file I/O uses four calls: `open`, `read`, `write` and `close`. Each is a **system call**, a request from a program to the kernel. They are POSIX functions from `<fcntl.h>` and `<unistd.h>`, not standard C. This lesson covers the first one.',
      '`open(path, flags)` asks for access to the file at `path`. On success it returns a **file descriptor (fd)**: a small non-negative integer, like a ticket number, that names the open file in all later calls. Every process starts with three already open, **stdin / stdout / stderr**: **0 = standard input, 1 = standard output, 2 = standard error**. `open` always returns the **lowest free** number, so a program\'s first file is usually fd 3 and the next fd 4.',
      'The flags say what you want, combined with `|`. Exactly one of **O_RDONLY, O_WRONLY, O_RDWR** gives the access mode. `O_CREAT` creates the file if it is missing, and a third argument such as `0644` gives the new file\'s permissions. **O_CREAT, O_EXCL** together mean "create it, and fail if it already exists".',
      'On failure `open` returns **-1** and stores a reason code in **errno** (from `<errno.h>`): `ENOENT` (no such file), `EEXIST` (O_EXCL and the file exists), `EACCES` (permission denied). **perror** prints that reason as text. Always check for -1 before using the result.',
    ],
    terms: [
      { term: 'System call', meaning: 'A request from a program to the kernel, such as open or read.' },
      { term: 'File descriptor (fd)', meaning: 'A small integer that names an open file, pipe, socket or device inside one process.' },
      { term: 'stdin / stdout / stderr', meaning: 'fds 0, 1 and 2, opened for every process by whoever started it (usually the shell).' },
      { term: 'O_RDONLY, O_WRONLY, O_RDWR', meaning: 'open\'s access mode: read only, write only, read and write. Exactly one is required.' },
      { term: 'O_CREAT, O_EXCL', meaning: 'Create the file if missing; with O_EXCL added, fail with EEXIST if it already exists.' },
      { term: 'errno', meaning: 'Set by a failing call to a code such as ENOENT. Meaningful only right after a call returned -1.' },
      { term: 'perror', meaning: 'Prints your message, a colon and the text for the current errno to stderr.' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'offsets' }, caption: 'Step the first line, the open: watch fd 3 appear in the process\'s fd table, pointing at a new entry in the kernel. The later steps belong to the next parts of this lesson.' },
    program: { realOnly: true, code: "#include <errno.h>\n#include <fcntl.h>\n#include <stdio.h>\n#include <unistd.h>\n\nint main(void) {\n    const char *path = \"m9-open-demo.txt\";\n    int fd = open(path, O_RDONLY);                        // no O_CREAT: the file must exist\n    if (fd >= 0 || errno != ENOENT) { printf(\"unexpected: the file exists\\n\"); return 1; }\n    printf(\"open without O_CREAT: -1, errno ENOENT\\n\");\n\n    fd = open(path, O_WRONLY | O_CREAT | O_EXCL, 0644);   // create it; fail if it already exists\n    if (fd < 0) { perror(\"open\"); return 1; }\n    printf(\"O_CREAT | O_EXCL created it: fd %d\\n\", fd);\n\n    int again = open(path, O_WRONLY | O_CREAT | O_EXCL, 0644);\n    if (again >= 0 || errno != EEXIST) { printf(\"unexpected result\\n\"); return 1; }\n    printf(\"O_CREAT | O_EXCL again: -1, errno EEXIST\\n\");\n\n    int rd = open(path, O_RDONLY);                        // the file exists now\n    if (rd < 0) { perror(\"open\"); return 1; }\n    printf(\"open for reading: fd %d\\n\", rd);\n\n    if (close(rd) != 0 || close(fd) != 0 || unlink(path) != 0) { perror(\"cleanup\"); return 1; }\n    return 0;\n}\n", note: 'Runs for real. The first open fails because the file does not exist yet and O_CREAT was not given. O_CREAT | O_EXCL then creates it and returns fd 3, the lowest free number. The same call a second time fails with EEXIST. Opening the existing file again gives a new fd, 4. The program checks errno only after a call returned -1, and prints the symbolic names, not the numbers. In the System calls tab every open() appears as openat(AT_FDCWD, "m9-open-demo.txt", ...).' },
    internals: [
      '**Lookup.** glibc implements `open` with the `openat` system call. strace shows `openat(AT_FDCWD, "m9-open-demo.txt", O_WRONLY|O_CREAT|O_EXCL, 0644) = 3`. `AT_FDCWD` means "relative to the current directory". The kernel looks the path up and checks permissions.',
      '**Allocate.** The kernel creates a new object that records the open file. It stores a pointer to it in the lowest free slot of the process\'s **fd table**. That slot number is the fd returned.',
      '**Permissions.** The mode argument is reduced by the process\'s **umask**, often 022, which clears the write bits for group and others. So 0644 stays 0644, but 0666 becomes 0644. The mode is used only when the file is created; opening an existing file ignores it.',
      '**Atomic create.** `O_CREAT | O_EXCL` checks and creates in one step inside the kernel. Testing "does it exist?" first and creating it afterwards leaves a gap in which another process could create the file between the two calls.',
    ],
    experiments: [
      'Example 1: with fds 0, 1 and 2 open, `int fd = open("notes.txt", O_RDONLY);` returns 3 if notes.txt exists. If it does not, it returns -1 with errno ENOENT. No file is created, because O_CREAT was not given.',
      'Example 2: `open("new.txt", O_WRONLY | O_CREAT, 0644)` creates new.txt if needed and returns the lowest free fd. Run it twice: both runs succeed, and the second just opens the existing file.',
      'Example 3: `open("new.txt", O_WRONLY | O_CREAT | O_EXCL, 0644)` succeeds the first time. If new.txt already exists it returns -1 with errno EEXIST. Lock files use this: only one process can be the one that created it.',
      'Open `"nodir/x.txt"`, in a directory that does not exist, with O_CREAT. It fails with ENOENT: O_CREAT creates the file, not the directories above it.',
    ],
    debug: {
      brief: 'A program does `int fd = open("data.txt", O_RDONLY); if (fd == 0) { perror("open"); return 1; }` and then reads from fd. When data.txt is missing it does not print an error; the first read fails instead with "Bad file descriptor".',
      hint: 'What value does open return on failure? Is 0 a possible fd?',
      rootCause: 'open reports failure with -1, not 0. The check never fires, so the program goes on with fd = -1, and read(-1, ...) fails with EBADF. 0 is a valid fd (standard input).',
      fix: 'Test `if (fd < 0) { perror("open"); return 1; }` (or `fd == -1`).',
    },
    quiz: [
      { q: 'A process has only fds 0, 1 and 2 open. It opens a.txt and then b.txt successfully. Which fd does b.txt get?', options: ['3', '4', '2', '5'], answer: 1, explain: 'a.txt gets the lowest free number, 3; b.txt gets the next lowest free, 4.' },
      { q: 'missing.txt does not exist. What does `open("missing.txt", O_RDONLY)` do?', options: ['Creates an empty missing.txt and returns 3', 'Returns -1 and sets errno to ENOENT', 'Returns 0', 'Crashes the program'], answer: 1, explain: 'Without O_CREAT, open never creates a file. It reports failure with -1, and errno says why: ENOENT, "No such file or directory".' },
      { q: 'old.txt exists. What does `open("old.txt", O_WRONLY | O_CREAT | O_EXCL, 0644)` return?', options: ['-1, with errno EEXIST', 'A new fd; the file is emptied', 'A new fd; the file is unchanged', '0'], answer: 0, explain: 'O_EXCL with O_CREAT insists on creating a new file. If the path already exists the call fails with EEXIST and the file is not touched.' },
      { q: 'In `open("log.txt", O_WRONLY | O_CREAT, 0644)`, what is 0644 for?', options: ['The permissions given to the file if open creates it', 'The offset where writing starts', 'The maximum file size', 'The fd number to use'], answer: 0, explain: 'The third argument is the permission mode of a newly created file (reduced by the umask). It is ignored when the file already exists.' },
    ],
    practical: { task: 'A process has fds 0, 1, 2 and 3 open. It calls open on an existing file and the call succeeds. What does open return?', accept: ['4'], hint: 'open returns the lowest free number.', explain: '0 to 3 are taken, so the lowest free number is 4.' },
  }),

  L({
    id: 'm9-fileio.2', title: 'Read',
    summary: 'read copies up to n bytes from an open file into your buffer and returns how many it copied. 0 means end of file.',
    prerequisites: ['m9-fileio.1'],
    intro: [
      '**read(fd, buf, count)** copies **up to** `count` bytes from the open file into `buf` and returns how many it actually copied. The full prototype is `ssize_t read(int fd, void *buf, size_t count)`. **ssize_t** is a signed integer type, so it can also hold -1.',
      'There are three kinds of result. **More than 0**: that many bytes are now in buf. **0**: **end of file (EOF)**, nothing more to read. **-1**: an error, with errno set (for example EBADF if fd is not open for reading).',
      'A read may return **fewer** bytes than asked: a **short read**. A regular file does this at the end, when fewer bytes are left. A terminal, pipe or socket does it whenever less data has arrived. It is not an error. Correct code reads in a **loop** until read returns 0 and uses the returned count every time.',
      'read moves bytes and knows nothing about C strings: it **never adds a terminating zero byte** (`\\0`). Print the data with the `%.*s` conversion, `printf("%.*s", (int)n, buf)`, which prints exactly n bytes.',
    ],
    terms: [
      { term: 'read(fd, buf, count)', meaning: 'Copies up to count bytes from fd into buf. Returns the number copied, 0 at end of file, -1 on error.' },
      { term: 'ssize_t', meaning: 'A signed integer type for byte counts that can also be -1. Printed with %zd.' },
      { term: 'End of file (EOF)', meaning: 'read returning 0: there are no more bytes to read.' },
      { term: 'Short read', meaning: 'A read that returns fewer bytes than requested. Normal; the caller loops.' },
      { term: '%.*s', meaning: 'Prints exactly the given number of characters from a char array; no \\0 needed.' },
    ],
    program: { realOnly: true, code: "#include <fcntl.h>\n#include <stdio.h>\n#include <unistd.h>\n\nint main(void) {\n    const char *path = \"m9-read-demo.txt\";\n    int fd = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0644);      // setup: a 12-byte file\n    if (fd < 0 || write(fd, \"hello, file!\", 12) != 12 || close(fd) != 0) { perror(\"setup\"); return 1; }\n\n    fd = open(path, O_RDONLY);\n    if (fd < 0) { perror(\"open\"); return 1; }\n    char buf[5];                                  // deliberately small: the file needs 3 reads\n    ssize_t n;\n    size_t total = 0;\n    while ((n = read(fd, buf, sizeof buf)) > 0) { // >0: bytes copied, 0: end of file, -1: error\n        printf(\"read returned %zd: \\\"%.*s\\\"\\n\", n, (int)n, buf);   // no '\\0' in buf: print n bytes\n        total += (size_t)n;\n    }\n    if (n < 0) { perror(\"read\"); return 1; }\n    printf(\"read returned 0: end of file after %zu bytes\\n\", total);\n\n    if (close(fd) != 0 || unlink(path) != 0) { perror(\"cleanup\"); return 1; }\n    return 0;\n}\n", note: 'Runs for real. The setup lines create a 12-byte file (write and close are the next parts). The 5-byte buffer forces three reads: 5, 5 and a short read of 2. The fourth read returns 0, which ends the loop. Each chunk is printed with %.*s and the count read returned, because buf has no \\0. The System calls tab shows the four read(3, ...) calls and their results.' },
    internals: [
      '**Copy.** Each `read` is one system call. The CPU switches to the kernel, which copies bytes from its cached copy of the file into your buffer, then switches back.',
      '**Buffer.** Reading one byte per call costs one system call per byte. That is why stdio functions such as `fgets` and `fread` keep a buffer of a few KiB in the program and call `read` only when it is empty.',
      '**Short reads.** A regular file gives a short read only at the end of the file, or if a signal handler interrupts it. A terminal returns one line at a time, when you press Enter. A pipe or socket returns whatever has arrived so far. The same loop handles all of them.',
      '**Interrupt (optional).** If a signal handler runs while read is waiting, read can fail with errno EINTR before copying anything. Robust code that installs signal handlers retries in that case.',
    ],
    experiments: [
      'Example 1: a file holds the 12 bytes "hello, file!". `read(fd, buf, 100)` returns 12: a short read, not an error. The next read returns 0.',
      'Example 2: read the same file with a 5-byte buffer. The calls return 5, 5, 2, then 0. The loop `while ((n = read(fd, buf, sizeof buf)) > 0)` handles every case.',
      'Example 3: `read(fd, buf, 4)` on a file holding "abcdef" puts \'a\', \'b\', \'c\', \'d\' in buf[0..3] and returns 4. buf[4] keeps whatever was there before. Printing buf with %s would run past the data looking for a \\0.',
      'In the program, change `char buf[5]` to `char buf[64]`. Now one read returns all 12 bytes and the next returns 0.',
    ],
    debug: {
      brief: 'A program reads a 5-byte file "hello" with `char buf[16]; ssize_t n = read(fd, buf, sizeof buf); printf("%s\\n", buf);`. Sometimes it prints "hello" followed by garbage characters.',
      hint: 'What does read put after the 5 bytes? What does %s need?',
      rootCause: 'read copied 5 bytes and added nothing after them. buf is uninitialised, so buf[5] onwards holds leftover values. %s prints until it finds a \\0 byte, so it prints whatever happens to follow, which is undefined behaviour.',
      fix: 'Use the count: `printf("%.*s\\n", (int)n, buf);`. Or, if a C string is really needed, read at most sizeof buf - 1 bytes and then set `buf[n] = \'\\0\'` (after checking n >= 0).',
    },
    quiz: [
      { q: 'A file holds "hello world\\n" (12 bytes). The program opens it, then calls read(fd, buf, 100). What does read return?', options: ['100', '12', '0', '-1'], answer: 1, explain: 'read returns the number of bytes actually copied. Only 12 exist, so it returns 12: a short read. The next call returns 0.' },
      { q: 'What does it mean when read returns 0?', options: ['An error occurred', 'End of file: nothing more to read', 'The buffer was too small', 'It read one \\0 byte'], answer: 1, explain: '0 is end of file. Errors are -1. A \\0 byte in the file would count as 1 byte read.' },
      { q: 'What does read put after the bytes it copies into buf?', options: ['A \\0 terminator', 'A newline', 'Nothing: only the bytes it read', 'The value -1'], answer: 2, explain: 'read is byte-oriented; it knows nothing about C strings. Use the return value to know how many bytes are valid.' },
      { q: 'A loop reads a 10-byte file with a 4-byte buffer. Which sequence of return values does it see?', options: ['4, 4, 2, 0', '4, 4, 4, 0', '4, 4, 2, -1', '10, 0'], answer: 0, explain: 'Two full reads, a short read of the last 2 bytes, then 0 for end of file. -1 would be an error, and end of file is not an error.' },
    ],
    practical: { task: 'A 23-byte file is read in a loop with an 8-byte buffer. How many times is read called in total, counting the call that returns 0?', accept: ['4', 'four'], hint: 'Count the full reads, the short read, and the end-of-file read.', explain: '8 + 8 + 7 = 23 bytes in three calls, then a fourth call returns 0.' },
  }),

  L({
    id: 'm9-fileio.3', title: 'Write',
    summary: 'write copies bytes from your buffer into an open file and returns how many it wrote. O_TRUNC and O_APPEND decide what happens to the old contents.',
    prerequisites: ['m9-fileio.2'],
    intro: [
      '**write(fd, buf, count)** copies up to `count` bytes from `buf` into the file and returns how many it wrote, or -1 with errno set. The full prototype is `ssize_t write(int fd, const void *buf, size_t count)`. The fd must be open for writing (O_WRONLY or O_RDWR); otherwise write fails with EBADF.',
      'Like read, write can move **fewer** bytes than asked: a **short write**. A regular file normally takes everything. A full disk, a pipe, a socket or an interrupting signal can stop it part way. So correct code loops: write what is left, advance the pointer by the number written, repeat until nothing is left. The program\'s `write_all` does exactly that.',
      'Two open flags decide the fate of the old contents. **O_TRUNC** empties the file at open, so you start from 0 bytes. **O_APPEND** sends every write to the current end, so nothing is overwritten. With neither, writing starts at byte 0 and **overwrites** old bytes one for one; bytes after them stay.',
    ],
    terms: [
      { term: 'write(fd, buf, count)', meaning: 'Copies up to count bytes from buf into fd. Returns the number written, or -1 on error.' },
      { term: 'Short write', meaning: 'A write that returns fewer bytes than requested. The caller writes the rest in another call.' },
      { term: 'O_TRUNC', meaning: 'open flag: if the file exists and is opened for writing, cut it to 0 bytes.' },
      { term: 'O_APPEND', meaning: 'open flag: move to the end of the file before every write, so writes always add to the end.' },
    ],
    program: { realOnly: true, code: "#include <fcntl.h>\n#include <stdio.h>\n#include <string.h>\n#include <unistd.h>\n\nstatic int write_all(int fd, const char *s) {     // write may copy fewer bytes than asked: loop\n    size_t left = strlen(s);\n    while (left > 0) {\n        ssize_t n = write(fd, s, left);\n        if (n < 0) return -1;\n        s += n;                                   // skip what was written, retry the rest\n        left -= (size_t)n;\n    }\n    return 0;\n}\n\nint main(void) {\n    const char *path = \"m9-write-demo.txt\";\n    int fd = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0644);     // O_TRUNC: start empty\n    if (fd < 0 || write_all(fd, \"first\\n\") != 0 || close(fd) != 0) { perror(\"create\"); return 1; }\n    fd = open(path, O_WRONLY | O_APPEND);                        // every write goes to the end\n    if (fd < 0 || write_all(fd, \"second\\n\") != 0 || close(fd) != 0) { perror(\"append\"); return 1; }\n    fd = open(path, O_WRONLY);                                   // neither: writes start at byte 0\n    if (fd < 0 || write_all(fd, \"FIRST\") != 0 || close(fd) != 0) { perror(\"overwrite\"); return 1; }\n\n    char buf[64];\n    fd = open(path, O_RDONLY);\n    ssize_t n = fd < 0 ? -1 : read(fd, buf, sizeof buf);\n    if (n < 0 || close(fd) != 0 || unlink(path) != 0) { perror(\"check\"); return 1; }\n    printf(\"the file holds %zd bytes:\\n%.*s\", n, (int)n, buf);\n    return 0;\n}\n", note: 'Runs for real. Three opens of the same file, each followed by one write_all and a close: O_TRUNC creates "first\\n", O_APPEND adds "second\\n" at the end, and the third open, with neither flag, writes "FIRST" over the first 5 bytes. The newline and "second" are untouched, so the file holds 13 bytes. A fresh open and one read show the result (a single read of a small regular file returns all of it).' },
    internals: [
      '**Cache.** write normally returns as soon as the bytes are in the kernel\'s **page cache**, its in-memory copy of the file. Other processes reading the file see the new bytes at once.',
      '**Disk.** The kernel writes the cached bytes to the disk a little later. A program that must be sure the data is on disk calls `fsync(fd)`.',
      '**Append.** With O_APPEND, moving to the end and writing happen as one step inside the kernel. Several processes appending to one log file never overwrite each other\'s lines. Seeking to the end yourself before each write leaves a gap in which another process could write first.',
      '**Loop.** `write_all` advances `s` by the number of bytes written and decreases `left`. After a short write, the next call sends only the missing part. Without the loop, a short write would silently lose the end of the data.',
    ],
    experiments: [
      'Example 1: on a file opened with O_WRONLY | O_CREAT | O_TRUNC, `write(fd, "abc", 3)` returns 3. The file holds exactly "abc", whatever it held before.',
      'Example 2: the file holds "abc". Open it with O_WRONLY | O_APPEND; `write(fd, "de", 2)` returns 2 and the file holds "abcde".',
      'Example 3: the file holds "abcdef". Open it with O_WRONLY only; `write(fd, "XY", 2)` gives "XYcdef". Two bytes are overwritten, the rest is unchanged, and the size stays 6.',
      'In the program, add O_TRUNC to the third open. The file then holds only the 5 bytes "FIRST", and the program prints them without a final newline.',
    ],
    debug: {
      brief: 'A copy function copies a 12-byte file through an 8-byte buffer with `while (read(in, buf, sizeof buf) > 0) write(out, buf, sizeof buf);`. The copy is 16 bytes long instead of 12.',
      hint: 'What does read return the second time round? How many bytes does write then write?',
      rootCause: 'The first read returns 8, the second only 4. The loop ignores the return value and always writes sizeof buf = 8 bytes, so the second write sends the 4 new bytes plus 4 stale bytes left in buf from the first read: 8 + 8 = 16.',
      fix: 'Keep the count and write only that many bytes: `ssize_t n; while ((n = read(in, buf, sizeof buf)) > 0) write(out, buf, (size_t)n);`. Robust code also loops over short writes, as write_all does, and checks for n < 0 after the loop.',
    },
    quiz: [
      { q: 'A file holds "hello". It is opened with O_WRONLY | O_TRUNC and the program writes "hi". What does the file hold?', options: ['"hi"', '"hillo"', '"hellohi"', '"hihello"'], answer: 0, explain: 'O_TRUNC emptied the file at open, so the file holds only the 2 new bytes.' },
      { q: 'A file holds "hello". It is opened with O_WRONLY (no other flags) and the program writes "hi". What does the file hold?', options: ['"hi"', '"hillo"', '"hellohi"', '"hihello"'], answer: 1, explain: 'Writing starts at byte 0 and overwrites two bytes; the other three are untouched.' },
      { q: 'A file holds "hello". It is opened with O_WRONLY | O_APPEND and the program writes "hi". What does the file hold?', options: ['"hi"', '"hillo"', '"hellohi"', '"hihello"'], answer: 2, explain: 'O_APPEND moves to the end of the file before every write.' },
      { q: 'write(fd, buf, 100) returns 60. What should the program do?', options: ['Report an error and stop', 'Call write again with buf + 60 and 40 bytes', 'Call write again with buf and 100 bytes', 'Nothing: the other 40 bytes are written later automatically'], answer: 1, explain: 'A short write is not an error. The first 60 bytes are written; the program must send the remaining 40, starting at buf + 60.' },
    ],
    practical: { task: 'A file opened with O_WRONLY | O_CREAT | O_TRUNC gets write(fd, "abcdef", 6) and then write(fd, "gh", 2), both complete. How many bytes does the file hold?', accept: ['8', 'eight'], hint: 'Each write continues where the previous one ended.', explain: 'The file starts empty; the first write adds 6 bytes, the second 2 more after them: 8 bytes, "abcdefgh".' },
  }),

  L({
    id: 'm9-fileio.4', title: 'Offset',
    summary: 'The kernel keeps a file offset for each open file. read and write start there and move it forward; lseek moves it explicitly.',
    prerequisites: ['m9-fileio.3'],
    intro: [
      'Why did each read in the loop continue where the last one stopped? The kernel keeps a **file offset** for every opened file, like a bookmark: the byte position where the next read or write starts. Each read or write moves it forward by the bytes transferred. A fresh open starts at offset 0.',
      'There is **one offset per open, shared by reads and writes**. Right after writing 12 bytes to a new file the offset is 12, the end of the data, so a read returns 0. To read back what you wrote, move the offset first.',
      '**lseek(fd, offset, whence)** moves it without transferring data and returns the **new offset**, an **off_t**. The prototype is `off_t lseek(int fd, off_t offset, int whence)`. `whence` is one of **SEEK_SET, SEEK_CUR, SEEK_END**: count from the start of the file, from the current offset, or from the end. Two idioms follow: `lseek(fd, 0, SEEK_CUR)` returns the current offset, and `lseek(fd, 0, SEEK_END)` returns the file\'s size (and moves there).',
    ],
    terms: [
      { term: 'File offset', meaning: 'The byte position where the next read or write on this open file starts.' },
      { term: 'lseek(fd, offset, whence)', meaning: 'Sets the file offset and returns the new value, or -1 on error.' },
      { term: 'SEEK_SET, SEEK_CUR, SEEK_END', meaning: 'Count the new offset from the start, from the current offset, or from the end of the file.' },
      { term: 'off_t', meaning: 'The signed integer type for file offsets and sizes (64-bit on x86-64 Linux).' },
    ],
    lab: { id: 'm9-fds', props: { preset: 'offsets' }, caption: 'Step through open, write, read, lseek and close. Watch the offset in the kernel\'s open file entry move with every call, and the bytes of the file with the offset marked under them. Edit the script to try SEEK_END.' },
    program: { realOnly: true, code: "#include <fcntl.h>\n#include <stdio.h>\n#include <unistd.h>\n\nint main(void) {\n    const char *path = \"m9-offset-demo.txt\";\n    char buf[16];\n    int fd = open(path, O_RDWR | O_CREAT | O_TRUNC, 0644);\n    if (fd < 0 || write(fd, \"hello, file!\", 12) != 12) { perror(\"open/write\"); return 1; }\n    off_t cur = lseek(fd, 0, SEEK_CUR);              // move by 0 = ask where the offset is\n    ssize_t n = read(fd, buf, sizeof buf);\n    printf(\"after write: offset %ld, read returned %zd\\n\", (long)cur, n);\n\n    off_t pos = lseek(fd, 7, SEEK_SET);              // byte 7, counted from the start\n    ssize_t got = read(fd, buf, 4);\n    cur = lseek(fd, 0, SEEK_CUR);\n    if (cur < 0 || n < 0 || pos < 0 || got < 0) { perror(\"lseek/read\"); return 1; }\n    printf(\"lseek(fd, 7, SEEK_SET) = %ld, read %zd: \\\"%.*s\\\", offset now %ld\\n\",\n           (long)pos, got, (int)got, buf, (long)cur);\n\n    off_t size = lseek(fd, 0, SEEK_END);             // the end: returns the file size\n    off_t back = lseek(fd, -5, SEEK_END);            // 5 bytes before the end\n    got = read(fd, buf, sizeof buf);\n    if (size < 0 || back < 0 || got < 0) { perror(\"lseek/read\"); return 1; }\n    printf(\"size %ld; lseek(fd, -5, SEEK_END) = %ld, read %zd: \\\"%.*s\\\"\\n\", (long)size, (long)back, got, (int)got, buf);\n\n    if (close(fd) != 0 || unlink(path) != 0) { perror(\"cleanup\"); return 1; }\n    return 0;\n}\n", note: 'Runs for real. After writing 12 bytes the offset is 12, so the read returns 0. lseek to 7 and a 4-byte read give "file" and leave the offset at 11. lseek(fd, 0, SEEK_END) returns the size, 12, and lseek(fd, -5, SEEK_END) lands on byte 7 again; the read asks for 16 bytes and gets the 5 that are left. The System calls tab shows every lseek with the offset it returned.' },
    internals: [
      '**Where it lives.** The offset is not in the file and not in your fd number. It lives in the kernel object that one `open` call created: Linux calls it `struct file`, POSIX the **open file description**. Opening the same file twice creates two such objects, each with its own offset, so reading through one does not move the other.',
      '**Seek.** lseek only changes a number in that kernel object; it does not touch the disk. Moving before byte 0 fails with EINVAL. Moving past the end is allowed: a write there extends the file, and the gap reads back as zero bytes (a "hole").',
      '**Append.** O_APPEND overrides the offset for writes only. Every write goes to the end wherever lseek put the offset; reads still start at the offset.',
      '**Positioned I/O (optional).** `pread(fd, buf, n, pos)` and `pwrite` read or write at an explicit position without using or changing the offset.',
    ],
    experiments: [
      'Example 1: a 50-byte file with the offset at 10. `lseek(fd, -4, SEEK_END)` returns 46. SEEK_END counts from the size, so the old offset does not matter.',
      'Example 2: with the offset at 7, `lseek(fd, 3, SEEK_CUR)` returns 10. `lseek(fd, 0, SEEK_CUR)` then returns 10 again and moves nothing.',
      'Example 3: on a new empty file, `lseek(fd, 100, SEEK_SET)` returns 100, then `write(fd, "x", 1)` makes the file 101 bytes long. Bytes 0 to 99 read back as 0.',
      'In the program, change the second read to ask for 20 bytes instead of 4. It returns 5 ("file!"): only 5 bytes follow offset 7.',
      'Call `lseek(fd, -1, SEEK_SET)`. It returns -1 and errno is EINVAL.',
    ],
    debug: {
      brief: 'A program keeps a log file opened with O_WRONLY | O_APPEND. To update a header it calls `lseek(fd, 0, SEEK_SET)` and then `write(fd, "HDR", 3)`. The header at the start of the file never changes; "HDR" appears at the end instead.',
      hint: 'What does O_APPEND do before every write?',
      rootCause: 'With O_APPEND the kernel moves the offset to the end of the file as part of every write, so the lseek to 0 has no effect on where the bytes go.',
      fix: 'Open the file without O_APPEND for the update (a second open with O_WRONLY), or use `pwrite(fd, "HDR", 3, 0)` on an fd without O_APPEND. (On Linux pwrite on an O_APPEND fd also appends.)',
    },
    quiz: [
      { q: 'After `write(fd, "abcdef", 6)` on a freshly truncated file, the program immediately calls `read(fd, buf, 6)`. What does read return?', options: ['6, with "abcdef" in buf', '0', '-1 with EBADF', 'It waits forever'], answer: 1, explain: 'The write moved the offset to 6, the end of the file. read starts there and finds nothing: 0. lseek(fd, 0, SEEK_SET) first would read the data back.' },
      { q: 'What does `lseek(fd, 0, SEEK_END)` return on a 300-byte file?', options: ['0', '299', '300', '-1'], answer: 2, explain: 'It moves the offset to the end, 300 bytes from the start, and returns the new offset. That is why it is used to get a file\'s size.' },
      { q: 'A file holds "abcdef". The program calls lseek(fd, 2, SEEK_SET) and then write(fd, "XY", 2). What does the file hold?', options: ['"XYcdef"', '"abXYef"', '"abXYcdef"', '"abcdefXY"'], answer: 1, explain: 'The write starts at offset 2 and overwrites bytes 2 and 3.' },
      { q: 'Where is the file offset kept?', options: ['In the file on disk', 'In the int fd variable', 'In the kernel object created by open', 'In the C library\'s stdio buffer'], answer: 2, explain: 'The fd is only a number; the offset belongs to the kernel\'s record of that open, so two opens of the same file have two offsets.' },
    ],
    practical: { task: 'The offset of an fd is 10 in a 50-byte file. You call lseek(fd, 5, SEEK_CUR). What does lseek return?', accept: ['15'], hint: 'SEEK_CUR counts from the current offset.', explain: '10 + 5 = 15, and lseek returns the new offset.' },
  }),

  L({
    id: 'm9-fileio.5', title: 'Close',
    summary: 'close gives a file descriptor back to the kernel. The number becomes free for the next open, and using it afterwards is a bug.',
    prerequisites: ['m9-fileio.4'],
    intro: [
      '**close(fd)** tells the kernel the program is finished with this fd. It returns 0 on success, or -1 with errno set: **EBADF** if fd was not open. Afterwards the number is **free**. open always returns the lowest free number, so the very next open may get the same number back.',
      'That makes **use after close** a dangerous bug. read or write on a closed fd fails with EBADF, and that is the lucky case. If other code has meanwhile opened a file and received the same number, the old variable now names that other file. A stray write silently lands in the wrong place.',
      'A process can hold only a limited number of fds at once, often 1024 by default. A long-running program that forgets to close files eventually gets **EMFILE** ("too many open files") from open. When a process exits, the kernel closes every fd it still holds; well-written programs still close what they open.',
    ],
    terms: [
      { term: 'close(fd)', meaning: 'Releases the fd. Returns 0, or -1 with errno set (EBADF if fd was not open).' },
      { term: 'EBADF', meaning: '"Bad file descriptor": the fd is not open, or not open for this kind of access.' },
      { term: 'Use after close', meaning: 'Using an fd number after closing it. It may fail with EBADF or reach a file opened later with the same number.' },
      { term: 'EMFILE', meaning: 'open fails because the process already has its maximum number of fds open.' },
    ],
    program: { realOnly: true, code: "#include <errno.h>\n#include <fcntl.h>\n#include <stdio.h>\n#include <unistd.h>\n\nint main(void) {\n    int a = open(\"m9-close-a.txt\", O_WRONLY | O_CREAT | O_TRUNC, 0644);\n    int b = open(\"m9-close-b.txt\", O_WRONLY | O_CREAT | O_TRUNC, 0644);\n    if (a < 0 || b < 0) { perror(\"open\"); return 1; }\n    printf(\"a is fd %d, b is fd %d\\n\", a, b);\n\n    if (close(a) != 0) { perror(\"close\"); return 1; }\n    if (write(a, \"x\", 1) < 0 && errno == EBADF) printf(\"write on a after close: -1, errno EBADF\\n\");\n\n    int c = open(\"m9-close-b.txt\", O_RDONLY);         // the lowest free number is a's old one\n    if (c < 0) { perror(\"open\"); return 1; }\n    printf(\"next open returned fd %d: the number a held now names b's file\\n\", c);\n\n    if (close(c) != 0 || close(b) != 0) { perror(\"close\"); return 1; }\n    if (close(b) < 0 && errno == EBADF) printf(\"closing b a second time: -1, errno EBADF\\n\");\n\n    if (unlink(\"m9-close-a.txt\") != 0 || unlink(\"m9-close-b.txt\") != 0) { perror(\"unlink\"); return 1; }\n    return 0;\n}\n", note: 'Runs for real. a and b get fds 3 and 4. After close(a), a write through a fails with EBADF. The next open returns 3 again, the lowest free number, so the variable a now holds the number of an fd that refers to b\'s file. Closing b twice: the second close fails with EBADF. The System calls tab shows close(3) = 0 followed by openat(...) = 3.' },
    internals: [
      '**Release.** close removes the entry from the process\'s fd table. The kernel object behind it, the one holding the offset, is freed only when nothing refers to it any more.',
      '**Unlinked files.** If the file was deleted with unlink while still open, its data stays readable through the open fd. It is freed only at the last close.',
      '**No flush to disk.** close does not wait for the data to reach the disk; it only releases the fd (use fsync for durability). Some filesystems, network filesystems in particular, report an earlier write error only at close. That is why careful code checks close\'s return value.',
      '**Errors (optional).** On Linux the fd is released even when close returns -1 (for example with EINTR). Do not call close again on the same number: it may already belong to a file another thread just opened.',
    ],
    experiments: [
      'Example 1: fds 0 to 4 are open. `close(3)` returns 0. The next `open` returns 3, not 5, because 3 is now the lowest free number.',
      'Example 2: `close(3); close(3);`. The first returns 0. The second returns -1 with errno EBADF, because fd 3 is no longer open.',
      'Example 3: `close(fd); ... int log = open("log.txt", O_WRONLY); write(fd, "x", 1);` If log got the same number as the old fd, the write succeeds and puts "x" into log.txt. No error, wrong file.',
      'Open a file, unlink it, then read from the fd. The read still works: the open fd keeps the data alive until close.',
    ],
    debug: {
      brief: 'A program closes its debug log with `close(logfd)` but keeps the variable. Later it opens results.txt for writing and still calls `write(logfd, "debug...\\n", 9)` in one place. results.txt ends up containing debug lines.',
      hint: 'Which number did open give results.txt? Which number is still stored in logfd?',
      rootCause: 'After close(logfd) the number was free, and open returned the lowest free number: the same one. logfd and the results fd are now the same number, so the stray debug writes go into results.txt.',
      fix: 'Do not use an fd after closing it. Set the variable to -1 right after close (`close(logfd); logfd = -1;`) so a stray use fails with EBADF instead of hitting another file.',
    },
    quiz: [
      { q: 'A process has only fds 0, 1 and 2 open. It opens a.txt, opens b.txt, closes the fd of a.txt, then opens c.txt. Which fd does c.txt get?', options: ['3', '4', '5', '2'], answer: 0, explain: 'a.txt got 3 and b.txt got 4. After close(3), the lowest free number is 3 again.' },
      { q: 'What does close(fd) return when fd is not open?', options: ['0', '-1, with errno EBADF', '-1, with errno ENOENT', 'It crashes the program'], answer: 1, explain: 'Closing an fd that is not open is an error, reported as -1 with EBADF.' },
      { q: 'Why is writing to an fd after closing it worse than a simple error?', options: ['It always crashes', 'The number may have been reused, so the write can succeed into a different file', 'It deletes the file', 'It reopens the old file automatically'], answer: 1, explain: 'If nothing reused the number, write fails with EBADF. If a later open got the same number, the write succeeds and lands in the wrong file.' },
    ],
    practical: { task: 'A process has fds 0 to 5 open. It closes 4, then closes 3, then calls open once. Which fd does open return?', accept: ['3'], hint: 'Lowest free number, not the most recently closed.', explain: '3 and 4 are free; the lowest is 3.' },
  }),
];
