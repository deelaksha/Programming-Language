import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 6, status: 'ready' });

// m6-stdio split into 5 one-idea lessons. The simulator has no FILE streams, so the stream and file
// programs run for real (gcc + glibc); each file program creates its own file in the current directory,
// checks every fopen, closes what it opens and removes the file.
export const parts: Lesson[] = [
  L({
    id: 'm6-stdio.1', title: 'Streams',
    summary: 'Every C program starts with three open streams, stdin, stdout and stderr. Output to them is buffered.',
    prerequisites: ['m3-printf', 'm3-strings'],
    intro: [
      '`<stdio.h>` is the **standard input/output** header, and its functions read and write streams. A stream (FILE *) is a pointer to a structure the C library keeps for you. It holds a **file descriptor** (the kernel\'s number for the open file), a **buffer**, and error and end-of-file flags.',
      'Three streams are open before main starts: **stdin / stdout / stderr**. stdin is input (the keyboard, or whatever was piped in), stdout is normal output, stderr is for error messages. `printf(...)` is `fprintf(stdout, ...)`; `getchar()` reads one character from stdin. Errors on stderr still reach the user when stdout is redirected to a file.',
      '**Output is buffered.** printf copies the bytes into the stream\'s buffer inside your process, like letters into an outbox. Later the library hands them to the kernel in one `write()` system call: a **flush**.',
      'When that happens depends on **line / full / no buffering**. Under glibc, stdout is line buffered on a terminal (flushed at each `\\n`), fully buffered to a file or pipe (flushed when the buffer fills, on `fflush`, or at exit), and stderr is unbuffered. That is why redirected output can appear late, or in a surprising order.',
    ],
    terms: [
      { term: 'Stream (FILE *)', meaning: 'The C library\'s handle for an open file or device: a descriptor, a buffer, a position and error/EOF flags.' },
      { term: 'stdin / stdout / stderr', meaning: 'The three streams open when main starts, on file descriptors 0, 1 and 2.' },
      { term: 'File descriptor', meaning: 'A small integer the kernel uses to identify an open file in a process. Streams are built on top of descriptors.' },
      { term: 'Buffer', meaning: 'Memory inside the C library where output collects (or input is read ahead), so the program makes fewer system calls.' },
      { term: 'Flush', meaning: 'Hand the buffered bytes to the kernel with write(). fflush(f) does it explicitly; exit does it automatically.' },
      { term: 'Line / full / no buffering', meaning: 'Flush at each newline / only when the buffer is full (or on fflush or exit) / write immediately.' },
    ],
    program: { realOnly: true, stdin: 'yes\n', code: `#include <stdio.h>

int main(void) {
    printf("1: printf writes to stdout\\n");
    fprintf(stdout, "2: fprintf(stdout, ...) writes to the same stream\\n");
    fprintf(stderr, "3: stderr is a separate stream, for error messages\\n");
    int c = getchar();                       // read one character from stdin
    if (c == EOF)
        printf("4: stdin was empty\\n");
    else
        printf("4: first character on stdin: %c\\n", c);
    return 0;
}
`, note: 'Runs for real (gcc + glibc), with "yes" on stdin. Lines 1 and 2 go to the same stream, stdout; line 3 goes to stderr; getchar reads the "y". When stdout is a file or pipe, as in the sandbox, it is fully buffered, so lines 1, 2 and 4 leave the process in one write() at exit, while line 3 is written at once: run it in a terminal as ./a.out > out.txt and line 3 appears before the others are even in the file.' },
    internals: [
      '**Inherit.** Streams sit on top of file descriptors 0, 1 and 2, which the program inherits from the shell. Redirection (`> file`, `< file`, `| other`) is done by the shell before main starts: the program just writes to descriptor 1 without knowing where it goes. glibc learns what descriptor 1 is (terminal or not) the first time it writes, to choose the buffering mode.',
      '**Buffer.** A `FILE` in glibc is `struct _IO_FILE`. It holds the descriptor (`_fileno`), pointers delimiting the buffer and the current position inside it, and flag bits for EOF and error. printf formats into that buffer; only when a flush is due does glibc call `write(fd, buf, n)`. The buffer is allocated on first use.',
      '**Policy.** Details (optional): the C standard only says that stderr is not fully buffered, and that stdin and stdout are fully buffered exactly when they do not refer to an interactive device. The concrete choices (line buffering on terminals, the buffer size taken from the file\'s block size, `BUFSIZ` = 8192 in glibc\'s stdio.h) are glibc\'s. `setvbuf(stream, buf, mode, size)` overrides them, and must be called before any other operation on the stream.',
    ],
    experiments: [
      'Example 1: `printf("a\\n"); fprintf(stdout, "b\\n");` prints a then b. Both go to the same stream and the same buffer, so their order is always kept.',
      'Example 2: `printf("x\\n"); fprintf(stderr, "y\\n");` run as `./a.out > out.txt` shows y on the terminal and puts only x in out.txt. Redirecting stdout does not move stderr.',
      'Example 3: `printf("working...");` with no newline, on a terminal, shows nothing yet: the text waits in the line buffer. `fflush(stdout);` right after it makes it appear at once.',
      'Run the program with nothing on stdin (an empty stdin box). getchar then returns EOF, and line 4 says so.',
    ],
    debug: {
      brief: 'A program prints a progress message with `printf("working...");`, then runs a loop that takes 10 seconds, then prints `done\\n`. Run in a terminal, "working..." only appears after the 10 seconds, together with "done". Why?',
      hint: 'When does a line-buffered stream hand its bytes to the kernel?',
      rootCause: 'stdout on a terminal is line buffered: bytes are written when a newline arrives (or the buffer fills, or the program exits). "working..." has no newline, so it waits in the buffer during the whole loop and is written together with "done\\n".',
      fix: 'End the message with a newline, `printf("working...\\n");`, or call `fflush(stdout);` right after the printf. For diagnostics, use stderr, which is unbuffered: `fprintf(stderr, "working...\\n");`.',
    },
    quiz: [
      { q: 'Which three streams are open when main starts?', options: ['stdin, stdout and stderr', 'stdin, stdout and stdlog', 'input, output and error', 'only stdout'], answer: 0, explain: 'They are on file descriptors 0, 1 and 2 and need no fopen.' },
      { q: 'With glibc, how is stdout buffered when it is redirected to a file?', options: ['Fully buffered: flushed when the buffer fills, on fflush, or at exit', 'Line buffered: flushed at each newline', 'Unbuffered: every printf calls write()', 'It depends on the length of the format string'], answer: 0, explain: 'stdout is line buffered only on a terminal (an interactive device); to a file or pipe it is fully buffered.' },
      { q: 'Why send error messages to stderr instead of stdout?', options: ['stderr is unbuffered and is not redirected along with stdout, so errors still reach the user', 'stderr is faster to type', 'printf cannot print the word error', 'stdout cannot hold more than one line'], answer: 0, explain: 'With ./prog > out.txt, stdout goes to the file but stderr still goes to the terminal, at once.' },
      { q: 'A program does `printf("working...");` and then runs a long loop. Its stdout is redirected to a file and it is killed by a signal during the loop. What is in the file?', options: ['Nothing: the text was still in the stdio buffer', 'working...', 'working... and a newline', 'Undefined: the file is corrupted'], answer: 0, explain: 'Writing to a file makes stdout fully buffered. The text sits in the process\'s buffer until a flush; a kill by a signal skips exit\'s flushing, so it never reaches write().' },
    ],
    practical: { task: 'Change the stdin box from "yes" to "no" and run. What does line 4 print? Type the whole line.', accept: ['4: first character on stdin: n'], hint: 'getchar reads just one character.', explain: 'getchar returns the first character of the input, \'n\', and %c prints it.' },
  }),

  L({
    id: 'm6-stdio.2', title: 'Formatted output',
    summary: 'printf returns the number of characters it wrote, and snprintf writes into an array without ever overflowing it.',
    prerequisites: ['m6-stdio.1'],
    intro: [
      'Formatted output is a family. `printf` writes to stdout, `fprintf(f, ...)` to any stream, and `snprintf(buf, size, ...)` into a char array. All three take the same **format string** (text plus conversions such as %d) and arguments. All three report what they did through their **return value**.',
      '`printf` returns the number of characters it wrote, newline included, or a negative value on error. `snprintf(buf, size, ...)` writes **at most** `size` bytes, including the terminating `\'\\0\'`, so it never overflows the array. It returns the length it **wanted** to write (without the `\'\\0\'`). **A result >= size means truncation**: the text was cut short.',
      'Two habits keep formatted output safe. Never pass outside text as the format: write `printf("%s", text)`, not `printf(text)`, because any `%` in the text would be read as a conversion. And use snprintf, not sprintf, whenever the result goes into an array: sprintf has no size and writes past the end of a too-small array.',
    ],
    terms: [
      { term: 'Format string', meaning: 'The first argument of printf: literal text plus conversion specifications such as %d or %s.' },
      { term: 'Return value', meaning: 'What a function hands back. For printf and snprintf, a count of characters.' },
      { term: 'Truncation', meaning: 'Cutting output short because it does not fit. snprintf truncates and still terminates the string.' },
    ],
    program: { code: `#include <stdio.h>

// snprintf writes at most size bytes, including the '\\0', and returns
// the length it WANTED to write.
int make_name(char *buf, size_t size, int port) {
    return snprintf(buf, size, "Ethernet%d", port);
}

int main(void) {
    int n = printf("port %d is %s\\n", 7, "up");   // returns the characters written
    printf("that printf produced %d characters\\n", n);

    char small[8];
    int want = make_name(small, sizeof small, 12);
    printf("snprintf wanted %d chars, buffer holds \\"%s\\"\\n", want, small);
    if (want >= (int)sizeof small)
        printf("truncated: %d >= %zu\\n", want, sizeof small);
    return 0;
}
`, note: 'The first printf\'s return value is 13: "port 7 is up" is 12 characters, plus the newline. "Ethernet12" is 10 characters, but small holds only 8 bytes: snprintf stores 7 characters and the \'\\0\', giving "Etherne", and still returns 10. Comparing the result with the size is how a program detects that it lost text. make_name is a separate function so that gcc cannot see the truncation at compile time and warn about it.' },
    internals: [
      '**Format.** snprintf uses the same formatting engine as printf, with your array as the output buffer. After storing size − 1 bytes it stops storing but keeps counting, so it can return the full length. With size 0 it stores nothing, and `snprintf(NULL, 0, fmt, ...)` is a common way to ask "how long would this be?" before allocating.',
      '**Trust.** The arguments after the format are not type-checked by the language: printf trusts the format. `printf("%d", 3.5)` or `printf("%s", 42)` is undefined behaviour. gcc\'s `-Wformat` (part of -Wall) checks literal format strings at compile time, one more reason to keep formats literal.',
      '**Check.** printf\'s return value is rarely checked for stdout, but for a file it matters: a negative result means the write failed (for example, the disk is full).',
    ],
    experiments: [
      'Example 1: `int n = printf("hi\\n");` stores 3 in n: two letters and the newline.',
      'Example 2: `char b[6]; int n = snprintf(b, sizeof b, "%d", 1234567);` leaves "12345" in b and stores 7 in n. 7 >= 6, so the caller knows two digits were lost.',
      'Example 3: `char b[16]; int n = snprintf(b, sizeof b, "Ethernet%d", 12);` stores all of "Ethernet12" and returns 10. 10 < 16: nothing was truncated.',
      'In the program, change small to 16 bytes. Which lines change, and why does the "truncated" line disappear?',
    ],
    debug: {
      brief: 'The program should configure "Ethernet12", but it prints `configuring Etherne`. Nothing crashes. What went wrong, and how could the program have noticed?',
      code: `#include <stdio.h>

int main(void) {
    char name[8];
    snprintf(name, sizeof name, "Ethernet%d", 12);
    printf("configuring %s\\n", name);
    return 0;
}
`,
      hint: 'How many bytes does "Ethernet12" need, including the terminator? What does snprintf return here?',
      rootCause: '"Ethernet12" needs 11 bytes (10 characters and \'\\0\'), but name holds 8. snprintf safely truncates to "Etherne", and returns 10 to say so, but the program ignores the return value. gcc even warns: "\'%d\' directive output truncated" (-Wformat-truncation, part of -Wall).',
      fix: 'Make the array big enough (char name[16];), and check the result: int n = snprintf(name, sizeof name, ...); if (n >= (int)sizeof name) { /* report the error */ }.',
    },
    quiz: [
      { q: 'What does this print?', code: `char b[6];
int n = snprintf(b, sizeof b, "%d", 1234567);
printf("%d %s\\n", n, b);`, options: ['7 12345', '7 1234567', '5 12345', '6 123456'], answer: 0, explain: 'snprintf writes at most 6 bytes including the terminator, so b holds "12345", and returns the 7 characters it wanted to write.' },
      { q: 'What does `printf("ab\\n")` return?', options: ['3', '2', '4', '0'], answer: 0, explain: 'Two letters plus the newline: 3 characters.' },
      { q: 'snprintf(buf, 10, ...) returns 10. What does that mean?', options: ['The output was truncated: 10 characters did not fit with the \'\\0\'', 'Everything fitted exactly', 'An error occurred', 'buf now holds 10 characters and no terminator'], answer: 0, explain: 'A result >= size means truncation: buf holds 9 characters and the \'\\0\'.' },
      { q: 'Why is `printf(text)` dangerous when text comes from the user?', options: ['A % in the text is read as a conversion with no matching argument', 'printf cannot print user text', 'It is slower than puts', 'It adds a newline'], answer: 0, explain: 'The format string is interpreted. "%d%s" in user text makes printf read arguments that were never passed: undefined behaviour. Use printf("%s", text).' },
    ],
    practical: { task: 'In the program, snprintf is given an 8-byte buffer for "Ethernet12". What value does it return?', accept: ['10'], hint: 'Count the characters it wanted to write, without the terminator.', explain: '"Ethernet12" is 10 characters. snprintf returns 10 even though only "Etherne" (7 characters plus \'\\0\') fits in 8 bytes.' },
  }),

  L({
    id: 'm6-stdio.3', title: 'Open a file',
    summary: 'fopen opens a file as a new stream in a chosen mode. It returns NULL when it cannot.',
    prerequisites: ['m6-stdio.2'],
    intro: [
      '**fopen**(path, mode) opens a file and returns a new stream, a `FILE *`. You use it with the same functions as stdout: `fprintf(f, ...)`, `fputs(text, f)`. The **mode** says what you want: `"r"` reads an existing file, `"w"` writes (creates the file, or empties it), `"a"` appends to the end (creating it if needed). A `+` (`"r+"`, `"w+"`) allows reading and writing; a `b` (`"rb"`) asks for binary mode, which makes no difference on Linux.',
      'fopen **fails** when the file does not exist (for `"r"`), when a directory in the path is missing, or when permission is denied. It then returns `NULL`, and on Linux sets **errno** to say why. **Check every fopen before using the stream**: passing NULL to fprintf crashes the program.',
      '**perror**`("fopen")` prints your text, a colon, and the reason for the current errno to stderr. `strerror(errno)` (from `<string.h>`) gives the same reason as a string. A relative path such as `"log.txt"` is looked up in the program\'s **current directory**.',
    ],
    terms: [
      { term: 'fopen', meaning: 'Opens a file and returns a FILE * stream, or NULL on failure.' },
      { term: 'Mode', meaning: 'fopen\'s second argument: "r" read, "w" write (truncate or create), "a" append, with optional + and b.' },
      { term: 'errno', meaning: 'An int set by library functions when they fail, describing why. Only meaningful right after a failure.' },
      { term: 'perror', meaning: 'Prints a message and the text for the current errno to stderr.' },
      { term: 'Current directory', meaning: 'The directory a relative path is resolved from: where the program was started, unless it changes it.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <errno.h>
#include <string.h>

int main(void) {
    FILE *bad = fopen("no_such_dir/x.txt", "r");
    if (bad == NULL)
        printf("fopen failed: errno %d (%s)\\n", errno, strerror(errno));
    else
        fclose(bad);

    FILE *f = fopen("m6_open.txt", "w");       // "w": create, or empty an existing file
    if (f == NULL) { perror("fopen"); return 1; }
    int n = fprintf(f, "vlan 10\\nvlan 20\\n");
    printf("fopen \\"w\\" succeeded; fprintf wrote %d characters\\n", n);
    fclose(f);
    remove("m6_open.txt");
    return 0;
}
`, note: 'Runs for real. The first fopen asks for a file in a directory that does not exist, so it returns NULL and errno is 2, ENOENT, "No such file or directory". The second creates m6_open.txt in the current directory; fprintf to the new stream returns 16, the characters written (two lines of 8). The program closes and removes the file at the end; the next lessons look at reading and closing.' },
    internals: [
      '**Open.** fopen allocates a FILE structure and calls the `open()` system call with flags made from the mode: "r" is O_RDONLY, "w" is O_WRONLY | O_CREAT | O_TRUNC, "a" is O_WRONLY | O_CREAT | O_APPEND. The descriptor the kernel returns is stored in the FILE. A new file gets permission bits 0666, reduced by the process\'s umask (commonly 022, giving rw-r--r--).',
      '**Truncate.** "w" destroys the old contents the moment the file is opened, before anything is written. Opening the wrong path with "w" by mistake empties that file; "a" never truncates.',
      '**Report.** Details (optional): ISO C only says fopen returns NULL on failure; POSIX requires it to set errno, which Linux does. errno is only meaningful right after a call that reported failure: a successful call may leave any value in it. Test the return value first, then read errno.',
    ],
    experiments: [
      'Example 1: `fopen("notes.txt", "r")` when notes.txt does not exist returns NULL, with errno ENOENT (2). The same call with "w" succeeds and creates an empty file.',
      'Example 2: `fopen("notes.txt", "w")` on an existing 500-byte file succeeds, and the file is now 0 bytes long, even if nothing is ever written.',
      'Example 3: open with "a" twice, writing "one\\n" the first time and "two\\n" the second. The file ends up with both lines, because append mode always writes at the end.',
      'In the program, change the second mode from "w" to "r" and run. Why does fopen now fail? (The file was removed at the end of the previous run.)',
    ],
    debug: {
      brief: 'A program does `FILE *f = fopen("/var/log/myapp/run.log", "a");` and then `fprintf(f, "started\\n");`. On one machine it works; on another it is killed by SIGSEGV on the fprintf line. Why?',
      hint: 'What does fopen return when the directory /var/log/myapp does not exist, or the user may not write there?',
      rootCause: 'fopen failed (on the second machine the directory is missing or not writable) and returned NULL. The program never checked, so fprintf received a null pointer, which is undefined behaviour; glibc dereferences it and the process gets SIGSEGV.',
      fix: 'Check every fopen: `if (f == NULL) { perror("fopen /var/log/myapp/run.log"); return 1; }`. perror then explains the reason, for example "No such file or directory" or "Permission denied".',
    },
    quiz: [
      { q: 'What does fopen return when it cannot open the file?', options: ['NULL', 'EOF', '-1', 'A stream with the error flag set'], answer: 0, explain: 'fopen returns a FILE *, so failure is a null pointer. On Linux errno says why.' },
      { q: 'What does mode "w" do to an existing file?', options: ['Empties it (truncates it to 0 bytes) when it is opened', 'Adds new text at the end', 'Fails, because the file exists', 'Opens it read-only'], answer: 0, explain: '"w" means write from the start: the old contents are gone the moment fopen succeeds. Use "a" to append.' },
      { q: 'fopen("data.txt", "r") fails because the file does not exist. What does strerror(errno) give on Linux?', options: ['No such file or directory', 'Permission denied', 'Success', 'Bad file descriptor'], answer: 0, explain: 'The errno value is ENOENT (2), whose text is "No such file or directory".' },
    ],
    practical: { task: 'Run the program. What errno number does the first fopen report?', accept: ['2', 'enoent', 'errno 2'], hint: 'The directory no_such_dir does not exist.', explain: 'A missing directory in the path gives ENOENT, which is 2 on Linux.' },
  }),

  L({
    id: 'm6-stdio.4', title: 'Read a file',
    summary: 'fgets reads a line at a time and keeps the newline. fgetc reads one byte as an int. Both report the end of the file.',
    prerequisites: ['m6-stdio.3'],
    intro: [
      'A stream opened with `"r"` is read with the same functions as stdin. **fgets**`(buf, n, f)` reads one **line**: at most n − 1 characters, stopping after a newline, which it **keeps** in buf. It always adds the `\'\\0\'`. It returns buf, or `NULL` at end of file or on a read error.',
      '**fgetc**`(f)` reads one byte and returns an **int**: the byte\'s value, 0 to 255, or **EOF**, a negative value (−1 in glibc) meaning end of file or error. getchar() is fgetc(stdin). **EOF is not a character in the file; it is the signal that no byte came back.**',
      'The usual loop is `while (fgets(line, sizeof line, f) != NULL) { ... }`. After it ends, **feof / ferror** tell you why: `feof(f)` for end of file, `ferror(f)` for a failed read. They answer only after a read has failed, so they belong after the loop, not in its condition.',
    ],
    terms: [
      { term: 'fgets', meaning: 'Reads one line (at most n − 1 characters), keeps the newline, always terminates; NULL at end of file or on error.' },
      { term: 'fgetc', meaning: 'Reads one byte and returns it as an int 0–255, or EOF.' },
      { term: 'EOF', meaning: 'A negative int macro returned by input functions at end of file or on error. Not a character stored in a file.' },
      { term: 'feof / ferror', meaning: 'Report, after a read has failed, whether the stream hit end of file or an error.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <string.h>

int main(void) {
    FILE *f = fopen("m6_read.txt", "w");
    if (f == NULL) { perror("fopen"); return 1; }
    fputs("vlan 10\\nvlan 20 extra\\n", f);
    fclose(f);

    f = fopen("m6_read.txt", "r");
    if (f == NULL) { perror("fopen"); return 1; }
    char line[32];
    while (fgets(line, sizeof line, f) != NULL) {   // NULL: end of file or error
        size_t len = strlen(line);
        printf("read %zu chars: \\"%.*s\\" + %s\\n", len, (int)strcspn(line, "\\n"), line,
               line[len - 1] == '\\n' ? "a newline" : "no newline");
    }
    if (feof(f)) printf("stopped because of end-of-file\\n");
    fclose(f);
    remove("m6_read.txt");
    return 0;
}
`, note: 'Runs for real. The program first writes a two-line file, then reads it back. Each fgets returns one whole line with its newline: 8 characters for "vlan 10\\n", 14 for "vlan 20 extra\\n". The %.*s prints the line up to, not including, its newline (strcspn counts the characters before the first \'\\n\'). The third fgets finds no more data and returns NULL, ending the loop, and feof confirms why.' },
    internals: [
      '**Fill.** Reading is buffered too. The first fgetc or fgets calls `read()` to fill the stream\'s buffer with up to a block of the file; later calls take bytes from that buffer without a system call. End of file is noticed when read() returns 0 bytes; only then is the EOF flag set.',
      '**Return int.** fgetc must be able to return all 256 byte values and a distinct EOF. Stored in a `char`, the byte 0xFF and EOF become indistinguishable on x86-64 Linux, where char is signed: (char)0xFF is −1, which equals EOF.',
      '**Split lines.** A line longer than n − 1 characters comes back in pieces: the first fgets returns the first n − 1 characters with no newline, and the next continues the same line. Whether the last character is \'\\n\' tells you if you got a whole line. The common way to remove it is `line[strcspn(line, "\\n")] = \'\\0\';`.',
    ],
    experiments: [
      'Example 1: a file holding "ab\\n". `fgets(buf, 10, f)` gives "ab\\n" (3 characters plus \'\\0\'). The next fgets returns NULL, and feof(f) is then true.',
      'Example 2: the same file with `char buf[3]; fgets(buf, sizeof buf, f)`. Only 2 characters fit, so buf is "ab" with no newline. The next fgets returns "\\n".',
      'Example 3: a file holding the 3 bytes \'a\' \'b\' \'c\'. A loop `int c; while ((c = fgetc(f)) != EOF) n++;` counts 3: the fourth call returns EOF.',
      'In the program, change line to 8 bytes. Predict how many times the loop now runs, and which reads end without a newline.',
    ],
    debug: {
      brief: 'This program counts the bytes on stdin. Given a 5-byte input \'a\' \'b\' 0xFF \'c\' \'d\', it reports 2 bytes. Why does it stop early, and what would happen on a platform where char is unsigned?',
      code: `#include <stdio.h>

int main(void) {
    char c;                       // BUG?
    int count = 0;
    while ((c = getchar()) != EOF)
        count++;
    printf("read %d bytes\\n", count);
    return 0;
}
`,
      hint: 'What type does getchar return, and what happens to the byte 0xFF when it is stored in c?',
      rootCause: 'getchar returns an int: 0xFF arrives as 255. Storing it in a char (signed on x86-64) turns it into −1, and the comparison with EOF (−1) is true, so the loop stops after "ab". Where char is unsigned (for example ARM64 Linux), EOF stored in c becomes 255, never equal to EOF, and the loop never ends.',
      fix: 'Declare `int c;`, compare the int with EOF, and only then treat it as a byte. The fixed program reports 5 bytes.',
    },
    quiz: [
      { q: 'A file holds "vlan 10\\n". After `fgets(line, 32, f)`, what is strlen(line)?', options: ['8', '7', '9', '32'], answer: 0, explain: 'fgets keeps the newline: 7 visible characters plus \'\\n\'.' },
      { q: 'What does fgets return at the end of the file?', options: ['NULL', 'EOF', 'An empty string ""', '0'], answer: 0, explain: 'fgets returns a char *: buf on success, NULL when nothing could be read.' },
      { q: 'Why must the result of fgetc be stored in an int, not a char?', options: ['So that all 256 byte values and EOF stay distinct', 'Because char cannot hold letters', 'Because fgetc reads 4 bytes at a time', 'An int is faster to compare'], answer: 0, explain: 'EOF is a value outside 0–255. In a char, 0xFF and EOF collide (or EOF is lost).' },
      { q: 'Where should feof(f) be tested?', options: ['After the read loop, to learn why it stopped', 'In the while condition, before each read', 'Before the first read, to see if the file is empty', 'Never: it always returns 0'], answer: 0, explain: 'The EOF flag is only set after a read has already failed. As a loop condition it lets one failed read through, which usually processes the last line twice.' },
    ],
    practical: { task: 'Run the program. How many characters does the second fgets return?', accept: ['14'], hint: 'Count "vlan 20 extra" and the newline that fgets keeps.', explain: '"vlan 20 extra" is 13 characters; fgets keeps the \'\\n\', so 14.' },
  }),

  L({
    id: 'm6-stdio.5', title: 'Close a file',
    summary: 'fclose flushes the stream\'s buffer to the file, releases the descriptor, and reports whether that worked.',
    prerequisites: ['m6-stdio.4'],
    intro: [
      'Writing to a file stream is buffered, like stdout. `fprintf(f, ...)` usually only copies bytes into the stream\'s buffer in your process. The bytes reach the file when the buffer is **flushed**: when it fills, when you call **fflush**`(f)`, or when the stream is closed.',
      '**fclose**`(f)` flushes any buffered output, closes the file descriptor, and frees the FILE. It returns 0 on success and EOF on failure, for example when the final write did not fit on the disk. **For a file you wrote, that return value is your last chance to learn that data was lost.**',
      'After fclose, f is a **dangling pointer**: using it again, even to close it a second time, is undefined behaviour. A process can have only a limited number of files open, so every fopen needs its fclose. Returning from main or calling exit closes streams still open, but an explicit fclose lets you check the result.',
    ],
    terms: [
      { term: 'fclose', meaning: 'Flushes a stream, closes its descriptor and frees it. Returns 0, or EOF on failure.' },
      { term: 'fflush', meaning: 'Hands a stream\'s buffered output to the kernel now, without closing it.' },
      { term: 'Dangling pointer', meaning: 'A pointer to something that no longer exists, here a FILE after fclose.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>

static long bytes_in(const char *path) {      // count the bytes with a second stream
    FILE *r = fopen(path, "r");
    if (r == NULL) return -1;
    long n = 0;
    while (fgetc(r) != EOF) n++;
    fclose(r);
    return n;
}

int main(void) {
    FILE *f = fopen("m6_close.txt", "w");
    if (f == NULL) { perror("fopen"); return 1; }
    fprintf(f, "hello, file\\n");                 // 12 bytes, so far only in f's buffer
    printf("before fclose: %ld bytes in the file\\n", bytes_in("m6_close.txt"));
    if (fclose(f) != 0) { perror("fclose"); return 1; }   // flush, then close
    printf("after fclose:  %ld bytes in the file\\n", bytes_in("m6_close.txt"));
    remove("m6_close.txt");
    return 0;
}
`, note: 'Runs for real. After fprintf, the 12 bytes are only in f\'s buffer, so a second stream that reads the file finds 0 bytes. fclose flushes them with write() and closes the descriptor; the same check now finds 12. bytes_in opens, reads and closes its own stream each time.' },
    internals: [
      '**Buffer.** The buffer for a file is allocated on first use. Its size in glibc comes from the file system\'s block size (4096 bytes on a typical Linux file system), so writes smaller than that stay in the process until a flush.',
      '**Close.** fclose does three things in order: if the stream has unwritten output, it calls `write()` with it; it calls the `close()` system call on the descriptor; it frees the buffer and the FILE structure. If the write or the close fails, fclose returns EOF and sets errno, but the stream is closed either way.',
      '**Limit.** Details (optional): on Linux the default soft limit on open descriptors per process is commonly 1024 (`ulimit -n`). A program that opens files in a loop and never closes them runs out: fopen then returns NULL with errno EMFILE, "Too many open files".',
    ],
    experiments: [
      'Example 1: `fprintf(f, "x\\n"); fflush(f);` writes the 2 bytes to the file at once, while f stays open for more writing.',
      'Example 2: `fclose(f); fclose(f);` closes the same stream twice. The second call uses a freed FILE: undefined behaviour, and glibc may abort with a heap error. Set f = NULL after closing if the pointer stays in scope.',
      'Example 3: a program writes a report with fprintf, then calls abort() before fclose. The report file is empty: abort ends the process without flushing stdio buffers.',
      'In the program, add fflush(f); right after the fprintf. What does the "before fclose" line print now?',
    ],
    debug: {
      brief: 'A tool opens a log file for each of 2000 ports, writes one line with fprintf, and moves on to the next port. After about a thousand ports, fopen starts returning NULL and perror prints "Too many open files". Why?',
      hint: 'What happens to each stream after its line is written?',
      rootCause: 'The program never calls fclose, so every stream keeps its file descriptor. Each process has a limit on open descriptors (commonly 1024 on Linux, of which 3 are stdin, stdout and stderr). Once it is reached, open() fails with EMFILE. The unclosed streams\' buffers are also only written at exit.',
      fix: 'Call fclose(f) once the line is written, and check its result: `if (fclose(f) != 0) perror("fclose");`.',
    },
    quiz: [
      { q: 'A program calls fprintf(f, "hi\\n") on a file stream and, before closing f, another stream reads the file. With glibc, how many bytes does it find (assuming the file was empty)?', options: ['0: the bytes are still in f\'s buffer', '3', '2', 'Undefined: two streams cannot open one file'], answer: 0, explain: 'A file stream is fully buffered; 3 bytes are far below the buffer size, so nothing has been written yet.' },
      { q: 'What does fclose return on success?', options: ['0', 'EOF', 'The number of bytes flushed', 'NULL'], answer: 0, explain: '0 on success, EOF if flushing or closing failed.' },
      { q: 'Which call makes buffered output reach the file but keeps the stream open?', options: ['fflush(f)', 'fclose(f)', 'feof(f)', 'remove(path)'], answer: 0, explain: 'fflush writes the buffer now; fclose also writes it, but then closes the stream.' },
    ],
    practical: { task: 'Run the program. How many bytes does the "after fclose" line report?', accept: ['12', '12 bytes'], hint: 'Count "hello, file" and its newline.', explain: 'fclose flushed the 11 characters and the newline: 12 bytes.' },
  }),
];
