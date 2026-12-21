import type { RefEntry } from './types';

// C source is written with String.raw so that "\n" in the C code stays a backslash-n.
const C = String.raw;

const STDIO = '<stdio.h>';
const STDLIB = '<stdlib.h>';

export const ENTRIES: RefEntry[] = [
  // ───────────────────────────── <stdio.h> ─────────────────────────────
  {
    id: 'fn-printf', name: 'printf', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int printf(const char *restrict format, ...);',
    summary: 'Formats its arguments according to a format string and writes the result to stdout.',
    explain: [
      "`printf` walks the format string, copying ordinary characters and replacing each conversion specification (`%d`, `%s`, `%x`, `%f`, ...) with the text form of the next argument. It returns the **number of characters written**, or a negative value on an output error.",
      "The characters do not go straight to the terminal. They are copied into the `stdout` buffer inside your process. When `stdout` is a terminal it is **line buffered**: the buffer is handed to the kernel with the `write(1, ...)` system call when a `'\\n'` is printed, when the buffer fills, or when input is read from `stdin`. When `stdout` is a pipe or a file it is **fully buffered** (4096 bytes or more), so output appears in large chunks, and only when the buffer fills, `fflush` is called or the program exits normally.",
      "`printf` is variadic: the compiler cannot convert arguments to the types the format expects. Passing an `int` for `%ld`, a `double` for `%d`, or too few arguments is **undefined behavior**. `gcc -Wall` checks the format against the arguments when the format is a string literal, which is a good reason never to pass a user-supplied string as the format (`printf(s)` is a format-string vulnerability; use `printf(\"%s\", s)` or `fputs`).",
    ],
    examples: [
      {
        title: 'Width, precision and the return value',
        code: C`#include <stdio.h>

int main(void) {
    int n = printf("[%5d|%-5d|%05d]\n", 42, 42, 42);
    printf("that line was %d characters\n", n);
    printf("%.2f %x %o %c %s\n", 3.14159, 255, 8, 'A', "text");
    printf("%%d prints a percent sign first\n");
    return 0;
}
`,
        output: '[   42|42   |00042]\nthat line was 20 characters\n3.14 ff 10 A text\n%d prints a percent sign first\n',
        note: 'The returned count includes the newline. `%%` prints a single percent sign.',
      },
      {
        title: 'Print text and variables',
        code: C`#include <stdio.h>

int main(void) {
    const char *host = "leaf-1";
    int uptime_days = 12;
    double load = 0.75;
    printf("host %s up %d days, load %.2f\n", host, uptime_days, load);
    return 0;
}
`,
        output: 'host leaf-1 up 12 days, load 0.75\n',
      },
      {
        title: 'An aligned port status table',
        code: C`#include <stdio.h>

int main(void) {
    const char *port[] = {"Ethernet0", "Ethernet4", "Ethernet120"};
    const char *state[] = {"up", "down", "up"};
    int speed[] = {100000, 40000, 25000};
    printf("%-12s %-5s %8s\n", "PORT", "OPER", "SPEED");
    for (int i = 0; i < 3; i++)
        printf("%-12s %-5s %7dM\n", port[i], state[i], speed[i]);
    return 0;
}
`,
        output: 'PORT         OPER     SPEED\nEthernet0    up     100000M\nEthernet4    down    40000M\nEthernet120  up      25000M\n',
        note: 'The same widths in the header and in the rows keep the columns lined up; `-` left-justifies the text columns.',
      },
    ],
    behavior: [
      'Returns the number of characters written (not counting a terminating NUL, since none is written), or a negative value on error with `errno` set.',
      'Output is buffered in `stdout`: line buffered on a terminal, fully buffered when redirected to a file or pipe. The actual output happens through `write(1, buf, n)`.',
      'Mismatched argument types or too few arguments are undefined behavior; `float` arguments are promoted to `double`, `char` and `short` to `int`.',
      'A program that crashes (e.g. segfault) loses whatever is still in the `stdout` buffer, which is why debug prints sometimes seem to vanish before a crash.',
    ],
    mistakes: [
      'Using `printf(user_input)`: a `%n` or `%s` in the input reads or writes memory. Write `printf("%s", user_input)` or `fputs(user_input, stdout)`.',
      'Printing a `size_t` with `%d` or a `long` with `%d`. Use `%zu` for `size_t`, `%ld` for `long`, `%p` with a `(void *)` cast for pointers.',
      'Debugging a crash with `printf("here")` without a newline: the text sits in the buffer and is lost. Print to `stderr` (unbuffered) or end with `\\n` and call `fflush(stdout)`.',
    ],
    related: ['fn-fprintf', 'fn-sprintf', 'fn-snprintf', 'fn-puts', 'fn-fflush', 'fn-scanf'],
    lessons: ['m6-stdio', 'm6-format', 'm6-trace-printf', 'm6-stdarg'],
    aliases: ['print', 'formatted output', 'stdout', 'format string'],
  },
  {
    id: 'fn-fprintf', name: 'fprintf', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int fprintf(FILE *restrict stream, const char *restrict format, ...);',
    summary: 'Like printf, but writes the formatted text to any open stream, such as stderr or a file.',
    explain: [
      "`fprintf(stream, fmt, ...)` is the general form of `printf`; `printf(fmt, ...)` is exactly `fprintf(stdout, fmt, ...)`. The stream can be `stdout`, `stderr`, or a `FILE *` returned by `fopen`.",
      "The convention on Unix is that **results go to stdout and diagnostics go to stderr**. `stderr` is **unbuffered**, so error messages appear immediately even if the program crashes right afterwards, and they are not mixed into output that is piped into another program (`./prog > out.txt` still shows errors on the terminal).",
      "When writing to a file, `fprintf` fills the `FILE`'s buffer and the data reaches the kernel through `write()` on the file descriptor when the buffer is full, on `fflush`, or on `fclose`. Errors such as a full disk may therefore only be reported by `fflush` or `fclose`.",
    ],
    examples: [
      {
        title: 'Results to stdout, errors to stderr',
        code: C`#include <stdio.h>

int main(void) {
    int values[] = {10, -3, 7};
    for (int i = 0; i < 3; i++) {
        if (values[i] < 0)
            fprintf(stderr, "warning: skipping negative value %d\n", values[i]);
        else
            fprintf(stdout, "value %d\n", values[i]);
    }
    return 0;
}
`,
        output: 'value 10\nvalue 7\n',
        note: 'Only stdout is shown here; the warning went to stderr, which a pipe or `>` redirection does not capture.',
      },
      {
        title: 'Write a text file and read it back',
        code: C`#include <stdio.h>

int main(void) {
    FILE *f = fopen("report.txt", "w");
    if (!f) { perror("fopen"); return 1; }
    for (int i = 1; i <= 3; i++)
        fprintf(f, "line %d: %d squared is %d\n", i, i, i * i);
    if (fclose(f) != 0) { perror("fclose"); return 1; }

    char buf[64];
    f = fopen("report.txt", "r");
    if (!f) { perror("fopen"); return 1; }
    while (fgets(buf, sizeof buf, f))
        fputs(buf, stdout);
    fclose(f);
    remove("report.txt");
    return 0;
}
`,
        output: 'line 1: 1 squared is 1\nline 2: 2 squared is 4\nline 3: 3 squared is 9\n',
      },
      {
        title: 'Writing to a read-only stream fails',
        code: C`#include <stdio.h>

int main(void) {
    FILE *f = fopen("ro.txt", "w");
    if (!f) return 1;
    fclose(f);
    f = fopen("ro.txt", "r");
    if (!f) return 1;
    int n = fprintf(f, "data %d\n", 1);
    printf("fprintf returned %d, ferror=%d\n", n, ferror(f) != 0);
    fclose(f);
    remove("ro.txt");
    return 0;
}
`,
        output: 'fprintf returned -1, ferror=1\n',
        note: 'A negative return value is the only sign of failure, and `ferror` stays set on the stream. Here the buffered write fails at once (glibc on x86-64 Linux).',
      },
    ],
    behavior: [
      'Returns the number of characters written, or a negative value on error.',
      '`stderr` is unbuffered by default; `stdout` is line buffered on a terminal and fully buffered otherwise; streams from `fopen` are fully buffered.',
      'Because `stdout` and `stderr` have separate buffers, their output can appear out of order when both go to the same terminal or file.',
      'A write error on a buffered stream may only show up later, at `fflush` or `fclose` time.',
    ],
    mistakes: [
      'Printing error messages with `printf`, so they end up in the output file or pipe. Use `fprintf(stderr, ...)` or `perror`.',
      'Ignoring the return value of `fclose` after writing a file: a failed final flush (disk full, NFS error) goes unnoticed. Check `fclose(f) != 0`.',
    ],
    related: ['fn-printf', 'fn-fopen', 'fn-fclose', 'fn-perror', 'fn-fputs'],
    lessons: ['m6-stdio', 'm6-format'],
    aliases: ['stderr', 'print to file', 'error message'],
  },
  {
    id: 'fn-sprintf', name: 'sprintf', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int sprintf(char *restrict s, const char *restrict format, ...);',
    summary: 'Formats like printf but stores the result, with a terminating NUL, in a character array.',
    explain: [
      "`sprintf` produces the same text as `printf` but writes it into the array `s` and appends `'\\0'`. It returns the number of characters stored, **not counting** the NUL.",
      "It has **no idea how big `s` is**. If the formatted text is longer than the array, `sprintf` writes past the end, which is undefined behavior and a classic buffer overflow: on the stack it can overwrite other variables, the saved frame pointer or the return address. With `-Wall`, gcc warns when it can prove an overflow (`-Wformat-overflow`), but it cannot see every case, e.g. strings read at run time.",
      "In new code prefer `snprintf`, which takes the buffer size and never writes past it.",
    ],
    examples: [
      {
        title: 'Build a file name',
        code: C`#include <stdio.h>

int main(void) {
    char name[32];
    for (int i = 1; i <= 3; i++) {
        int len = sprintf(name, "log_%03d.txt", i);
        printf("%s (%d chars)\n", name, len);
    }
    return 0;
}
`,
        output: 'log_001.txt (11 chars)\nlog_002.txt (11 chars)\nlog_003.txt (11 chars)\n',
        note: 'Here the longest possible result (`log_` + up to 11 digits + `.txt`) fits in 32 bytes, so `sprintf` is safe.',
      },
      {
        title: 'Turn a number into a string',
        code: C`#include <stdio.h>
#include <string.h>

int main(void) {
    char buf[16];
    int vlan = 100;
    int n = sprintf(buf, "Vlan%d", vlan);
    printf("%s (%d chars, strlen %zu)\n", buf, n, strlen(buf));
    return 0;
}
`,
        output: 'Vlan100 (7 chars, strlen 7)\n',
      },
      {
        title: 'Append with the returned count',
        code: C`#include <stdio.h>

int main(void) {
    unsigned char mac[6] = {0x00, 0x1a, 0x2b, 0x3c, 0x4d, 0x5e};
    char text[18];          /* 6 * "xx:" = 18, the last ':' becomes the NUL */
    char *p = text;
    for (int i = 0; i < 6; i++)
        p += sprintf(p, i < 5 ? "%02x:" : "%02x", mac[i]);
    printf("%s (%d chars)\n", text, (int)(p - text));
    return 0;
}
`,
        output: '00:1a:2b:3c:4d:5e (17 chars)\n',
        note: 'Each call returns how many characters it wrote, so `p` always points at the terminating NUL. The buffer size has to be worked out by hand; snprintf is safer.',
      },
    ],
    behavior: [
      'Returns the number of characters written, excluding the terminating NUL; negative on an encoding error.',
      'Writes past the end of `s` if the result does not fit: undefined behavior, no error is reported.',
      'If `s` overlaps one of the arguments (e.g. `sprintf(buf, "%s!", buf)`), the behavior is undefined.',
    ],
    mistakes: [
      'Formatting user input or unbounded numbers into a fixed buffer with `sprintf`. Use `snprintf(buf, sizeof buf, ...)` and check the return value for truncation.',
      'Appending with `sprintf(buf, "%s more", buf)`: source and destination overlap. Track an offset instead: `off += snprintf(buf + off, sizeof buf - off, ...)`.',
    ],
    related: ['fn-snprintf', 'fn-printf', 'fn-sscanf'],
    lessons: ['m6-stdio', 'm5-overflow'],
    aliases: ['format to string', 'string formatting'],
  },
  {
    id: 'fn-snprintf', name: 'snprintf', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int snprintf(char *restrict s, size_t n, const char *restrict format, ...);',
    summary: 'Formats into a buffer of n bytes, never writing more than n bytes including the terminating NUL.',
    explain: [
      "`snprintf` writes at most `n - 1` characters plus a `'\\0'` into `s` (if `n > 0`). The text is cut off if it does not fit, but the result is always a valid NUL-terminated string.",
      "Its return value is the length the **complete** output would have had, not what was stored. So `ret >= n` means the output was **truncated**, and `ret + 1` is the buffer size you would need. Calling `snprintf(NULL, 0, fmt, ...)` is the standard way to measure the length before allocating with `malloc`.",
      "Truncation is silent unless you check. Whether truncation is acceptable depends on the use: a shortened log message is fine, a shortened file path is a bug that can open the wrong file.",
    ],
    examples: [
      {
        title: 'Detect truncation',
        code: C`#include <stdio.h>

int main(void) {
    const char *names[] = {"io", "sensor"};
    int ids[] = {7, 1234};
    for (int i = 0; i < 2; i++) {
        char buf[8];
        int need = snprintf(buf, sizeof buf, "%s-%d", names[i], ids[i]);
        printf("stored \"%s\", needed %d", buf, need);
        if (need >= (int)sizeof buf)
            printf(" -> truncated, need %d bytes", need + 1);
        printf("\n");
    }
    return 0;
}
`,
        output: 'stored "io-7", needed 4\nstored "sensor-", needed 11 -> truncated, need 12 bytes\n',
      },
      {
        title: 'Measure, allocate, then format',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    const char *user = "ada";
    int id = 1815;
    int len = snprintf(NULL, 0, "user=%s id=%d", user, id);
    char *s = malloc((size_t)len + 1);
    if (!s) return 1;
    snprintf(s, (size_t)len + 1, "user=%s id=%d", user, id);
    printf("%s (%d)\n", s, len);
    free(s);
    return 0;
}
`,
        output: 'user=ada id=1815 (16)\n',
      },
      {
        title: 'Format into a fixed buffer',
        code: C`#include <stdio.h>

int main(void) {
    char line[64];
    int port = 8080;
    snprintf(line, sizeof line, "listen 0.0.0.0:%d", port);
    puts(line);
    return 0;
}
`,
        output: 'listen 0.0.0.0:8080\n',
      },
    ],
    behavior: [
      'Never writes more than `n` bytes; if `n > 0` the result is always NUL-terminated.',
      'Returns the number of characters that would have been written had `n` been large enough (excluding the NUL); negative on an encoding error.',
      '`snprintf(NULL, 0, ...)` is allowed and only computes the length.',
      'Passing `sizeof p` where `p` is a pointer gives 8 on x86-64, not the size of the buffer it points to.',
    ],
    mistakes: [
      'Assuming the return value is the number of characters stored. On truncation it is larger; clamp it before using it as an offset.',
      'Using `sizeof buf` on a `char *` parameter (gives 8). Pass the real buffer size as a separate argument.',
      'Ignoring truncation where it matters (paths, commands). Compare the return value with the buffer size and handle `ret >= n`.',
    ],
    related: ['fn-sprintf', 'fn-printf', 'fn-malloc'],
    lessons: ['m6-stdio', 'm5-overflow'],
    aliases: ['safe sprintf', 'bounded format', 'truncation'],
  },
  {
    id: 'fn-puts', name: 'puts', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int puts(const char *s);',
    summary: 'Writes a string followed by a newline to stdout.',
    explain: [
      "`puts(s)` writes the characters of `s` (up to, not including, the NUL) and then a `'\\n'`. It does no format processing, so `%` signs are printed literally and it is a little faster than `printf`.",
      "gcc often turns `printf(\"hello\\n\")` into `puts(\"hello\")` because the two are equivalent when the format has no conversions and ends in a newline. You can see this in `objdump -d` output.",
    ],
    examples: [
      {
        title: 'puts adds the newline',
        code: C`#include <stdio.h>

int main(void) {
    puts("first line");
    puts("100% literal, no formatting");
    puts("");
    if (puts("last") == EOF) return 1;
    return 0;
}
`,
        output: 'first line\n100% literal, no formatting\n\nlast\n',
        note: '`puts("")` prints an empty line.',
      },
      {
        title: 'A usage message',
        code: C`#include <stdio.h>

int main(void) {
    puts("usage: portctl [options] PORT");
    puts("");
    puts("  -s SPEED   set the port speed");
    puts("  -d         shut the port down");
    puts("  -h         show this help");
    return 0;
}
`,
        output: 'usage: portctl [options] PORT\n\n  -s SPEED   set the port speed\n  -d         shut the port down\n  -h         show this help\n',
        note: '`puts("")` prints just the newline, giving an empty line.',
      },
      {
        title: 'puts, fputs and printf side by side',
        code: C`#include <stdio.h>

int main(void) {
    const char *msg = "50% done";
    puts(msg);
    fputs(msg, stdout);
    fputs("|\n", stdout);
    printf("%s|\n", msg);
    int r = puts("ok");
    printf("puts returned a %s value\n", r >= 0 ? "non-negative" : "negative");
    return 0;
}
`,
        output: '50% done\n50% done|\n50% done|\nok\nputs returned a non-negative value\n',
        note: 'Only `puts` adds a newline. None of them treats `%` specially when the text is passed as data.',
      },
    ],
    behavior: [
      'Returns a non-negative value on success, `EOF` on error.',
      'Always appends `\\n`, unlike `fputs`, which writes the string exactly as is.',
      'Passing `NULL` is undefined behavior (glibc crashes with a segfault).',
    ],
    mistakes: [
      'Writing `puts("done\\n")` and getting a blank line too. `puts` already adds one newline.',
      'Expecting `puts(s)` and `fputs(s, stdout)` to be identical; only `puts` adds a newline.',
    ],
    related: ['fn-fputs', 'fn-putchar', 'fn-printf'],
    lessons: ['m6-stdio'],
    aliases: ['print line', 'write string'],
  },
  {
    id: 'fn-putchar', name: 'putchar', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int putchar(int c);',
    summary: 'Writes one character, converted to unsigned char, to stdout.',
    explain: [
      "`putchar(c)` is `putc(c, stdout)`. It stores one byte in the `stdout` buffer; no system call happens per character, so printing character by character is cheap until the buffer is flushed with one `write()`.",
      "It returns the character written (as an `unsigned char` converted to `int`) or `EOF` on error.",
    ],
    examples: [
      {
        title: 'Print a pattern one character at a time',
        code: C`#include <stdio.h>

int main(void) {
    for (int row = 1; row <= 4; row++) {
        for (int i = 0; i < row; i++)
            putchar('*');
        putchar('\n');
    }
    for (char c = 'a'; c <= 'e'; c++)
        putchar(c - 'a' + 'A');
    putchar('\n');
    return 0;
}
`,
        output: '*\n**\n***\n****\nABCDE\n',
      },
      {
        title: 'Print a word character by character',
        code: C`#include <stdio.h>

int main(void) {
    const char *w = "switch";
    for (int i = 0; w[i] != '\0'; i++) {
        putchar(w[i]);
        putchar(' ');
    }
    putchar('\n');
    return 0;
}
`,
        output: 's w i t c h \n',
      },
      {
        title: 'Print a number without printf',
        code: C`#include <stdio.h>

static void put_uint(unsigned n) {
    if (n >= 10)
        put_uint(n / 10);
    putchar('0' + (int)(n % 10));
}

int main(void) {
    put_uint(0);
    putchar('\n');
    put_uint(4294967295u);
    putchar('\n');
    return 0;
}
`,
        output: '0\n4294967295\n',
        note: 'The recursion prints the high digits first; `\'0\' + d` works because the digit characters are consecutive.',
      },
    ],
    behavior: [
      'Returns the character written, or `EOF` on error.',
      'Characters are buffered; output reaches the kernel through `write()` when the buffer is flushed.',
      'The argument is converted to `unsigned char`, so `putchar(256 + 65)` prints `A`.',
    ],
    mistakes: [
      'Passing a string: `putchar("x")` passes a pointer and prints garbage (gcc warns). Use single quotes, `putchar(\'x\')`, or `puts`/`fputs` for strings.',
      'Expecting output to appear immediately when stdout is a pipe. Call `fflush(stdout)` if timing matters.',
    ],
    related: ['fn-getchar', 'fn-puts', 'fn-fputs'],
    lessons: ['m6-stdio'],
    aliases: ['putc', 'fputc', 'write character'],
  },
  {
    id: 'fn-fputs', name: 'fputs', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int fputs(const char *restrict s, FILE *restrict stream);',
    summary: 'Writes a string to a stream without adding a newline.',
    explain: [
      "`fputs` writes the bytes of `s` up to the NUL, exactly as they are. Because it does no formatting it is the safe way to print a string you did not write yourself: `fputs(line, stdout)` cannot be fooled by `%` characters in `line`.",
      "It pairs naturally with `fgets`: `fgets` keeps the newline it read, and `fputs` writes it back unchanged, so a `while (fgets(...)) fputs(...)` loop copies a stream line by line.",
    ],
    examples: [
      {
        title: 'Copy stdin to stdout, line by line',
        code: C`#include <stdio.h>

int main(void) {
    char line[128];
    int n = 0;
    while (fgets(line, sizeof line, stdin)) {
        fputs("> ", stdout);
        fputs(line, stdout);
        n++;
    }
    printf("%d lines\n", n);
    return 0;
}
`,
        stdin: 'hello\n50% done\n',
        output: '> hello\n> 50% done\n2 lines\n',
      },
      {
        title: 'Write a string with no newline added',
        code: C`#include <stdio.h>

int main(void) {
    fputs("loading", stdout);
    fputs("...", stdout);
    fputs(" done\n", stdout);
    return 0;
}
`,
        output: 'loading... done\n',
      },
      {
        title: 'Text with % is safe in fputs',
        code: C`#include <stdio.h>

int main(void) {
    const char *user = "disk 90% full, 100%d sure";
    fputs(user, stdout);
    fputs("\n", stdout);
    printf("%s\n", user);
    return 0;
}
`,
        output: 'disk 90% full, 100%d sure\ndisk 90% full, 100%d sure\n',
        note: 'Passing `user` as a printf format would treat `%d` and `% f` as conversions with no arguments (undefined behavior). fputs copies the bytes as they are.',
      },
    ],
    behavior: [
      'Returns a non-negative value on success, `EOF` on error.',
      'Does not append a newline (unlike `puts`).',
      'Note the argument order: string first, stream second, the opposite of `fprintf`.',
    ],
    mistakes: [
      'Swapping the arguments, `fputs(stdout, s)`. gcc rejects or warns about this; the string comes first.',
      'Using `printf(line)` to echo input. Use `fputs(line, stdout)` so `%` in the data is not treated as a format.',
    ],
    related: ['fn-puts', 'fn-fgets', 'fn-fprintf'],
    lessons: ['m6-stdio'],
    aliases: ['write string to file'],
  },
  {
    id: 'fn-scanf', name: 'scanf', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int scanf(const char *restrict format, ...);',
    summary: 'Reads text from stdin and converts it according to a format, storing the values through pointer arguments.',
    explain: [
      "`scanf` reads characters from `stdin` and matches them against the format. Each conversion stores into the object a **pointer** argument points to: `scanf(\"%d\", &n)`. It returns the **number of items successfully assigned**, which may be fewer than you asked for, or `EOF` if input ended (or an error occurred) before the first conversion.",
      "Most conversions (`%d`, `%f`, `%s`) skip leading whitespace, including newlines. They stop at the first character that does not fit and **leave it in the buffer**. That is why the `'\\n'` after a number stays unread: a following `getchar()` or `fgets()` sees it immediately and appears to be skipped. `%c` and `%[` do not skip whitespace; write `\" %c\"` with a leading space to skip it.",
      "If a conversion fails (letters where `%d` expected), the bad characters stay in the input and the variable is unchanged. A loop that keeps calling `scanf(\"%d\", ...)` without consuming them spins forever. For robust input, read a whole line with `fgets` and parse it with `sscanf` or `strtol`.",
      "`%s` without a width is as dangerous as `gets`: it writes as many characters as the word has. Always give a width one less than the buffer size: `char w[16]; scanf(\"%15s\", w);`.",
    ],
    examples: [
      {
        title: 'Check how many items were read',
        code: C`#include <stdio.h>

int main(void) {
    int a, b;
    while (1) {
        int r = scanf("%d %d", &a, &b);
        if (r == 2) {
            printf("%d + %d = %d\n", a, b, a + b);
        } else if (r == EOF) {
            break;
        } else {
            printf("bad input, skipping line\n");
            int c;
            while ((c = getchar()) != '\n' && c != EOF) {}
        }
    }
    return 0;
}
`,
        stdin: '1 2\n3 x\n10 20\n',
        output: '1 + 2 = 3\nbad input, skipping line\n10 + 20 = 30\n',
        note: 'On `3 x`, `scanf` assigns one item and returns 1; the rest of the line is discarded by hand.',
      },
      {
        title: 'The newline left behind',
        code: C`#include <stdio.h>

int main(void) {
    int age;
    char c;
    if (scanf("%d", &age) != 1) return 1;
    c = (char)getchar();
    printf("age=%d, next char is %s\n", age, c == '\n' ? "a newline" : "something else");
    if (scanf(" %c", &c) != 1) return 1;
    printf("with \" %%c\": '%c'\n", c);
    return 0;
}
`,
        stdin: '30\nY\n',
        output: 'age=30, next char is a newline\nwith " %c": \'Y\'\n',
      },
      {
        title: 'Sum numbers until input ends',
        code: C`#include <stdio.h>

int main(void) {
    int x, sum = 0, count = 0;
    while (scanf("%d", &x) == 1) {
        sum += x;
        count++;
    }
    printf("%d numbers, sum %d\n", count, sum);
    return 0;
}
`,
        output: '5 numbers, sum 20\n',
        stdin: '3 4 5\n10\n-2\n',
        note: 'scanf skips spaces and newlines before `%d`, so the layout of the input does not matter.',
      },
    ],
    behavior: [
      'Returns the number of input items assigned (0 is possible), or `EOF` if input failure occurs before the first conversion.',
      'Unconsumed characters, including the newline after a number, remain in the `stdin` buffer for the next read.',
      'Integer overflow during `%d` conversion is undefined behavior; `strtol` reports it with `ERANGE` instead.',
      'Reading from `stdin` flushes a line-buffered `stdout` first in glibc, so a prompt without a newline still appears. The underlying system call is `read(0, ...)`.',
    ],
    mistakes: [
      'Forgetting `&`: `scanf("%d", n)` passes the value as an address and crashes. Pass `&n` (arrays like `char buf[]` already decay to a pointer).',
      'Not checking the return value, then using an uninitialized variable. Compare with the expected count: `if (scanf("%d", &n) != 1)`.',
      'Mixing `scanf("%d")` with `fgets` and getting an empty line. Consume the rest of the line first, or read every line with `fgets` and parse with `sscanf`.',
      'Using `%s` without a width. Write `%15s` for a 16-byte buffer.',
    ],
    related: ['fn-sscanf', 'fn-fgets', 'fn-getchar', 'fn-strtol', 'fn-printf'],
    lessons: ['m6-stdio', 'm6-format'],
    aliases: ['read input', 'input', 'fscanf', 'read number'],
  },
  {
    id: 'fn-sscanf', name: 'sscanf', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int sscanf(const char *restrict s, const char *restrict format, ...);',
    summary: 'Parses a string with a scanf format, storing the converted values through pointer arguments.',
    explain: [
      "`sscanf` works like `scanf` but reads from a string instead of `stdin`. Because the string does not change, a failed parse does not leave junk in an input stream; you can simply try another format. Combined with `fgets` it is the usual way to read structured lines.",
      "Scansets are useful for splitting text: `%31[^=]` reads up to 31 characters that are not `=`. `%n` stores how many characters have been consumed so far (it is not counted in the return value), which lets you check that the whole string matched.",
      "Like `scanf`, numeric conversions have undefined behavior on overflow and give no error position. When you need exact error reporting for numbers, use `strtol`/`strtod`.",
    ],
    examples: [
      {
        title: 'Parse key=value lines',
        code: C`#include <stdio.h>

int main(void) {
    const char *lines[] = {"port=8080", "host=example.org", "broken line"};
    for (int i = 0; i < 3; i++) {
        char key[32], value[64];
        if (sscanf(lines[i], "%31[^=]=%63s", key, value) == 2)
            printf("key '%s' -> value '%s'\n", key, value);
        else
            printf("cannot parse: %s\n", lines[i]);
    }
    return 0;
}
`,
        output: "key 'port' -> value '8080'\nkey 'host' -> value 'example.org'\ncannot parse: broken line\n",
      },
      {
        title: 'Check that the whole string matched with %n',
        code: C`#include <stdio.h>

int main(void) {
    const char *inputs[] = {"12:30", "12:30pm", "7"};
    for (int i = 0; i < 3; i++) {
        int h, m, used = 0;
        if (sscanf(inputs[i], "%d:%d%n", &h, &m, &used) == 2 && inputs[i][used] == '\0')
            printf("%s -> %d minutes\n", inputs[i], h * 60 + m);
        else
            printf("%s -> invalid\n", inputs[i]);
    }
    return 0;
}
`,
        output: '12:30 -> 750 minutes\n12:30pm -> invalid\n7 -> invalid\n',
      },
      {
        title: 'Pull numbers out of a date',
        code: C`#include <stdio.h>

int main(void) {
    int y, m, d;
    if (sscanf("2024-03-15", "%d-%d-%d", &y, &m, &d) == 3)
        printf("year %d, month %d, day %d\n", y, m, d);
    return 0;
}
`,
        output: 'year 2024, month 3, day 15\n',
      },
    ],
    behavior: [
      'Returns the number of items assigned, or `EOF` if the string ends before the first conversion.',
      '`%n` stores the count of characters consumed and does not increase the return value.',
      'Trailing characters after the last conversion are ignored unless you check for them.',
      'Numeric overflow in `%d` and friends is undefined behavior.',
    ],
    mistakes: [
      'Accepting `"12abc"` as the number 12 because `sscanf("%d")` returned 1. Use `%n` and check that the next character is `\\0`, or use `strtol` with `endptr`.',
      'Using `%s` or `%[` without a width on a fixed buffer. Always give a width one less than the array size.',
    ],
    related: ['fn-scanf', 'fn-fgets', 'fn-strtol', 'fn-sprintf'],
    lessons: ['m6-stdio', 'm6-format'],
    aliases: ['parse string', 'key value', 'scanset'],
  },
  {
    id: 'fn-getchar', name: 'getchar', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int getchar(void);',
    summary: 'Reads the next character from stdin and returns it as an int, or EOF at end of input or on error.',
    explain: [
      "`getchar()` is `getc(stdin)`. It returns the next byte as an `unsigned char` value converted to `int` (0 to 255), or `EOF` (which is `-1` in glibc) when there is no more input or an error happened. That is why the result **must be stored in an `int`**: a `char` cannot hold all 256 byte values plus `EOF`.",
      "The first call fills the `stdin` buffer with one `read(0, buf, 4096)` system call; later calls just take bytes from the buffer. On a terminal, the kernel delivers input a line at a time (canonical mode), so `getchar` returns nothing until the user presses Enter. Ctrl+D at the start of a line makes `read` return 0, which `getchar` reports as `EOF`.",
      "Use `feof(stdin)` and `ferror(stdin)` after the loop to tell end of file from a read error.",
    ],
    examples: [
      {
        title: 'Count characters, words and lines',
        code: C`#include <stdio.h>
#include <ctype.h>

int main(void) {
    int c, chars = 0, words = 0, lines = 0, in_word = 0;
    while ((c = getchar()) != EOF) {
        chars++;
        if (c == '\n') lines++;
        if (isspace(c)) in_word = 0;
        else if (!in_word) { in_word = 1; words++; }
    }
    printf("%d lines, %d words, %d chars\n", lines, words, chars);
    return 0;
}
`,
        stdin: 'the quick brown\nfox jumps\n',
        output: '2 lines, 5 words, 26 chars\n',
      },
      {
        title: 'Echo input in uppercase',
        code: C`#include <stdio.h>
#include <ctype.h>

int main(void) {
    int c;
    while ((c = getchar()) != EOF)
        putchar(toupper(c));
    return 0;
}
`,
        output: 'SHOW VLAN BRIEF\n',
        stdin: 'show vlan brief\n',
      },
      {
        title: 'Discard the rest of a line after scanf',
        code: C`#include <stdio.h>

int main(void) {
    int n, c;
    while (scanf("%d", &n) == 1) {
        printf("got %d\n", n);
        while ((c = getchar()) != '\n' && c != EOF)
            ;                               /* drop the comment */
    }
    return 0;
}
`,
        output: 'got 10\ngot 20\ngot 30\n',
        stdin: '10 # ten\n20 trailing words\n30\n',
        note: 'Without the inner loop, scanf would stop at `#` forever. `c` must be an `int` so it can hold EOF as well as every byte.',
      },
    ],
    behavior: [
      'Returns the byte read as a value 0..255, or `EOF` (negative, -1 in glibc) on end of file or error.',
      'Input is buffered: one `read()` system call supplies many `getchar` calls.',
      'After `EOF`, the stream\'s end-of-file indicator stays set until `clearerr` is called.',
    ],
    mistakes: [
      'Storing the result in a `char`: if `char` is unsigned (ARM) the loop never ends; if signed, byte 0xFF is mistaken for `EOF`. Declare `int c`.',
      'Forgetting the newline after `scanf("%d")` and reading it as the user\'s answer. Skip it first, or use `" %c"` with `scanf`.',
    ],
    related: ['fn-putchar', 'fn-fgets', 'fn-feof', 'fn-scanf'],
    lessons: ['m6-stdio', 'm6-ctype'],
    aliases: ['getc', 'fgetc', 'read character', 'EOF'],
  },
  {
    id: 'fn-fgets', name: 'fgets', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'char *fgets(char *restrict s, int n, FILE *restrict stream);',
    summary: 'Reads at most n-1 characters from a stream into s, stopping after a newline, and NUL-terminates the result.',
    explain: [
      "`fgets` reads until it has stored `n - 1` characters, seen a newline, or hit end of file. It **keeps the `'\\n'`** in the buffer and always adds `'\\0'`. It returns `s` on success and `NULL` when end of file is reached before any character was read, or on a read error.",
      "If a line is longer than the buffer, `fgets` returns the first part without a newline, and the next call returns the rest. So a missing `'\\n'` at the end of the buffer means either the line was too long or the last line of the file had no newline.",
      "The newline is usually removed with `s[strcspn(s, \"\\n\")] = '\\0';`, which works whether or not the newline is present.",
      "The safe way to read a number from the user is `fgets` followed by `strtol`: the whole line is consumed (no leftover newline as with `scanf`) and every error can be detected.",
    ],
    examples: [
      {
        title: 'Read a number safely: fgets + strtol',
        code: C`#include <stdio.h>
#include <stdlib.h>
#include <errno.h>

int main(void) {
    char line[64];
    while (fgets(line, sizeof line, stdin)) {
        char *end;
        errno = 0;
        long v = strtol(line, &end, 10);
        if (end == line) printf("not a number\n");
        else if (errno == ERANGE) printf("out of range\n");
        else if (*end != '\n' && *end != '\0') printf("trailing junk: %s", end);
        else printf("got %ld\n", v);
    }
    return 0;
}
`,
        stdin: '42\nabc\n99999999999999999999\n7x\n',
        output: 'got 42\nnot a number\nout of range\ntrailing junk: x\n',
      },
      {
        title: 'Strip the newline and handle long lines',
        code: C`#include <stdio.h>
#include <string.h>

int main(void) {
    char buf[8];
    while (fgets(buf, sizeof buf, stdin)) {
        size_t len = strcspn(buf, "\n");
        int complete = buf[len] == '\n';
        buf[len] = '\0';
        printf("[%s]%s\n", buf, complete ? "" : " (continues)");
    }
    return 0;
}
`,
        stdin: 'short\nmuch longer line\n',
        output: '[short]\n[much lo] (continues)\n[nger li] (continues)\n[ne]\n',
        note: 'With an 8-byte buffer `fgets` stores at most 7 characters per call.',
      },
      {
        title: 'Read and number lines',
        code: C`#include <stdio.h>

int main(void) {
    char line[128];
    int n = 0;
    while (fgets(line, sizeof line, stdin))
        printf("%3d: %s", ++n, line);
    return 0;
}
`,
        output: '  1: interface Ethernet0\n  2:  mtu 9100\n  3:  no shutdown\n',
        stdin: 'interface Ethernet0\n mtu 9100\n no shutdown\n',
        note: 'fgets keeps the newline, so the printf format does not add one.',
      },
    ],
    behavior: [
      'Returns `s` on success; `NULL` on end of file with nothing read, or on error (use `feof`/`ferror` to tell them apart).',
      'Keeps the newline; always NUL-terminates when `n >= 1`.',
      'Never writes more than `n` bytes, unlike the removed `gets` function, which had no size limit.',
      'A NUL byte in the input is stored like any other byte, so `strlen` may then report a shorter line.',
    ],
    mistakes: [
      'Comparing the line with `"yes"` and failing because the buffer holds `"yes\\n"`. Strip the newline with `strcspn` first.',
      'Passing `sizeof p` for a `char *p`, which is 8. Pass the real size of the array.',
      'Using `while (!feof(f)) { fgets(...); ... }`, which processes the last line twice. Loop on the return value: `while (fgets(...))`.',
    ],
    related: ['fn-fputs', 'fn-strtol', 'fn-sscanf', 'fn-getchar', 'fn-feof'],
    lessons: ['m6-stdio', 'm5-overflow'],
    aliases: ['read line', 'gets', 'getline', 'input line'],
  },
  {
    id: 'fn-fopen', name: 'fopen', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'FILE *fopen(const char *restrict filename, const char *restrict mode);',
    summary: 'Opens a file and returns a FILE stream for it, or NULL with errno set on failure.',
    explain: [
      "`fopen` calls the `open()` system call (in glibc, `openat`) to get a file descriptor and wraps it in a heap-allocated `FILE` object that holds the descriptor, a buffer, the current position and error/EOF flags.",
      "The **mode** decides how the file is opened:\n```\n\"r\"   read; file must exist\n\"w\"   write; create, or truncate to 0 bytes\n\"a\"   append; create; every write goes to the end\n\"r+\"  read and write; file must exist\n\"w+\"  read and write; create or truncate\n\"a+\"  read and append\n```\nAdd `b` (`\"rb\"`, `\"wb\"`) for binary; on Linux it changes nothing, on Windows it disables newline translation. C11 also allows `x` (`\"wx\"`) to fail if the file already exists.",
      "On failure `fopen` returns `NULL` and sets `errno` (`ENOENT` no such file, `EACCES` permission denied, `EMFILE` too many open files). Always check the result before using it.",
    ],
    examples: [
      {
        title: 'Open, write, append, read',
        code: C`#include <stdio.h>

int main(void) {
    FILE *f = fopen("notes.txt", "w");
    if (!f) { perror("notes.txt"); return 1; }
    fputs("first\n", f);
    fclose(f);

    f = fopen("notes.txt", "a");
    if (!f) { perror("notes.txt"); return 1; }
    fputs("second\n", f);
    fclose(f);

    f = fopen("notes.txt", "r");
    if (!f) { perror("notes.txt"); return 1; }
    char line[32];
    while (fgets(line, sizeof line, f))
        printf("read: %s", line);
    fclose(f);
    remove("notes.txt");

    if (fopen("missing.txt", "r") == NULL)
        printf("missing.txt: fopen returned NULL\n");
    return 0;
}
`,
        output: 'read: first\nread: second\nmissing.txt: fopen returned NULL\n',
      },
      {
        title: 'Check for NULL and say why',
        code: C`#include <stdio.h>
#include <string.h>
#include <errno.h>

int main(void) {
    FILE *f = fopen("config.ini", "r");
    if (f == NULL) {
        printf("cannot open config.ini: %s\n", strerror(errno));
        return 0;
    }
    fclose(f);
    return 0;
}
`,
        output: 'cannot open config.ini: No such file or directory\n',
        note: 'Every fopen can fail; the reason is in `errno`. The message text is glibc on x86-64 Linux.',
      },
      {
        title: '"w" truncates, "r+" does not',
        code: C`#include <stdio.h>

static void show(const char *path) {
    char buf[32] = "";
    FILE *f = fopen(path, "r");
    if (!f) return;
    if (!fgets(buf, sizeof buf, f)) buf[0] = '\0';
    printf("[%s]\n", buf);
    fclose(f);
}

int main(void) {
    FILE *f = fopen("t.txt", "w");  if (!f) return 1;
    fputs("hello world", f);  fclose(f);
    f = fopen("t.txt", "r+");  if (!f) return 1;
    fputs("HELLO", f);  fclose(f);
    show("t.txt");
    f = fopen("t.txt", "w");  if (!f) return 1;
    fclose(f);
    show("t.txt");
    remove("t.txt");
    return 0;
}
`,
        output: '[HELLO world]\n[]\n',
        note: 'Opening with "w" empties the file even if nothing is written. "r+" keeps the content and overwrites from the start.',
      },
    ],
    behavior: [
      'Returns a `FILE *` on success, `NULL` on failure with `errno` set.',
      '`"w"` destroys the existing content immediately, even if you never write anything.',
      'Streams from `fopen` are fully buffered; data reaches the file through `write()` on `fflush`, `fclose`, or when the buffer fills.',
      'With `"r+"`/`"w+"`, you must call `fflush` or `fseek` between a write and a following read (and `fseek` between a read and a following write).',
      'The number of open files is limited (`ulimit -n`, typically 1024); not closing files leaks descriptors.',
    ],
    mistakes: [
      'Using the `FILE *` without checking for `NULL`, crashing in the next `fprintf`. Check and report with `perror(filename)`.',
      'Opening with `"w"` to read or update an existing file, wiping it. Use `"r+"` to modify in place, `"a"` to add to the end.',
      'Forgetting `fclose`, so buffered data is lost if the program ends with `_exit` or a crash, and descriptors leak in long-running programs.',
    ],
    related: ['fn-fclose', 'fn-fread', 'fn-fwrite', 'fn-fprintf', 'fn-perror', 'fn-remove'],
    lessons: ['m6-stdio', 'm9-fileio'],
    aliases: ['open file', 'FILE', 'file mode', 'fdopen'],
  },
  {
    id: 'fn-fclose', name: 'fclose', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int fclose(FILE *stream);',
    summary: 'Flushes any buffered output, closes the underlying file descriptor and frees the FILE.',
    explain: [
      "`fclose` writes any data still in the stream's buffer with `write()`, then calls `close()` on the file descriptor and frees the `FILE` object and its buffer. After `fclose`, the `FILE *` is a dangling pointer, even if `fclose` failed.",
      "It returns `0` on success and `EOF` on error. Because buffered data is written here, `fclose` is often the first place a write error (full disk, quota, network file system) is reported. Programs that write important files should check it.",
      "When a program returns from `main` or calls `exit`, all open streams are flushed and closed automatically, but relying on that hides errors and keeps files open longer than needed.",
    ],
    examples: [
      {
        title: 'Check fclose when writing',
        code: C`#include <stdio.h>

int main(void) {
    FILE *f = fopen("data.txt", "w");
    if (!f) { perror("fopen"); return 1; }
    fprintf(f, "%d\n", 12345);
    if (fclose(f) == EOF) {
        perror("fclose");
        return 1;
    }
    printf("file written and closed\n");
    remove("data.txt");
    return 0;
}
`,
        output: 'file written and closed\n',
      },
      {
        title: 'Close the file on every path',
        code: C`#include <stdio.h>

static int first_char(const char *path) {
    FILE *f = fopen(path, "r");
    if (!f) return -1;
    int c = fgetc(f);
    fclose(f);              /* closed before every return below */
    return c;
}

int main(void) {
    FILE *f = fopen("a.txt", "w");
    if (!f) return 1;
    fputs("abc", f);
    fclose(f);
    printf("%c\n", first_char("a.txt"));
    printf("%d\n", first_char("missing.txt"));
    remove("a.txt");
    return 0;
}
`,
        output: 'a\n-1\n',
      },
      {
        title: 'Nothing reaches the file until the flush',
        code: C`#include <stdio.h>

static long size_of(const char *path) {
    FILE *f = fopen(path, "r");
    if (!f) return -1;
    fseek(f, 0, SEEK_END);
    long n = ftell(f);
    fclose(f);
    return n;
}

int main(void) {
    FILE *f = fopen("log.txt", "w");
    if (!f) return 1;
    fprintf(f, "boot ok\n");
    printf("before fclose: %ld bytes\n", size_of("log.txt"));
    if (fclose(f) != 0) return 1;
    printf("after fclose: %ld bytes\n", size_of("log.txt"));
    remove("log.txt");
    return 0;
}
`,
        output: 'before fclose: 0 bytes\nafter fclose: 8 bytes\n',
        note: 'The 8 bytes wait in the FILE buffer; fclose flushes them with write() and then closes the descriptor.',
      },
    ],
    behavior: [
      'Returns 0 on success, `EOF` on error with `errno` set.',
      'The stream is closed and freed even if the flush failed; never use it again.',
      'Calling `fclose` twice on the same `FILE *` is undefined behavior (it is a double free of the `FILE`).',
      '`fclose(NULL)` is undefined behavior (glibc crashes).',
    ],
    mistakes: [
      'Ignoring the return value when writing. Check `fclose(f) != 0` and report the error.',
      'Calling `fclose(f)` on every error path and then again at the end. Close exactly once, and set `f = NULL` afterwards if the code is complicated.',
    ],
    related: ['fn-fopen', 'fn-fflush', 'fn-exit'],
    lessons: ['m6-stdio', 'm9-fileio'],
    aliases: ['close file'],
  },
  {
    id: 'fn-fread', name: 'fread', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'size_t fread(void *restrict ptr, size_t size, size_t nmemb, FILE *restrict stream);',
    summary: 'Reads up to nmemb objects of size bytes each from a stream into memory and returns how many complete objects were read.',
    explain: [
      "`fread` copies raw bytes from the stream into `ptr`. It returns the number of **complete items** read, which is less than `nmemb` (a **short count**) at end of file or on an error. Use `feof` and `ferror` to find out which. A partially read last item is not counted.",
      "Large reads go almost directly to the `read()` system call; small ones are served from the stream buffer. The bytes are not interpreted, so `fread` is the counterpart to `fwrite` for binary files: what you wrote is what you get back, on the same machine.",
      "Binary files written by dumping structs are **not portable**: they depend on byte order (little-endian on x86-64), type sizes and struct padding. That is fine for a cache file, but a file format shared between systems needs explicit, fixed-size fields.",
    ],
    examples: [
      {
        title: 'Write and read back a binary file',
        code: C`#include <stdio.h>

struct point { int x, y; };

int main(void) {
    struct point out[3] = {{1, 2}, {3, 4}, {5, 6}}, in[3];
    FILE *f = fopen("points.bin", "wb");
    if (!f) return 1;
    size_t w = fwrite(out, sizeof out[0], 3, f);
    fclose(f);

    f = fopen("points.bin", "rb");
    if (!f) return 1;
    size_t r = fread(in, sizeof in[0], 3, f);
    fclose(f);
    remove("points.bin");

    printf("wrote %zu, read %zu points\n", w, r);
    for (size_t i = 0; i < r; i++)
        printf("(%d, %d)\n", in[i].x, in[i].y);
    return 0;
}
`,
        output: 'wrote 3, read 3 points\n(1, 2)\n(3, 4)\n(5, 6)\n',
      },
      {
        title: 'A short count at end of file',
        code: C`#include <stdio.h>

int main(void) {
    FILE *f = fopen("ten.bin", "wb");
    if (!f) return 1;
    for (int i = 0; i < 10; i++) fputc(i, f);
    fclose(f);

    unsigned char buf[4];
    f = fopen("ten.bin", "rb");
    if (!f) return 1;
    size_t n;
    while ((n = fread(buf, 1, sizeof buf, f)) > 0)
        printf("got %zu bytes, first is %d\n", n, buf[0]);
    printf("eof=%d error=%d\n", feof(f) != 0, ferror(f) != 0);
    fclose(f);
    remove("ten.bin");
    return 0;
}
`,
        output: 'got 4 bytes, first is 0\ngot 4 bytes, first is 4\ngot 2 bytes, first is 8\neof=1 error=0\n',
      },
      {
        title: 'Read a file in chunks',
        code: C`#include <stdio.h>

int main(void) {
    FILE *f = fopen("blob.bin", "wb");
    if (!f) return 1;
    for (int i = 0; i < 1000; i++) fputc(i % 256, f);
    fclose(f);

    unsigned char buf[256];
    size_t n, total = 0, chunks = 0;
    f = fopen("blob.bin", "rb");
    if (!f) return 1;
    while ((n = fread(buf, 1, sizeof buf, f)) > 0) {
        total += n;
        chunks++;
    }
    printf("%zu bytes in %zu chunks, last chunk %zu\n", total, chunks, total % sizeof buf);
    fclose(f);
    remove("blob.bin");
    return 0;
}
`,
        output: '1000 bytes in 4 chunks, last chunk 232\n',
        note: 'With size 1, the return value is a byte count, so a short final chunk (232 bytes) is counted exactly.',
      },
    ],
    behavior: [
      'Returns the number of complete items read; a short count means end of file or error.',
      'If `size` or `nmemb` is 0, returns 0 and reads nothing.',
      'Does not add a NUL terminator; the data is raw bytes.',
      'With `size = 1` the return value is a byte count, which makes partial reads easy to handle.',
    ],
    mistakes: [
      'Treating the return value as a byte count when `size > 1`. It counts items; multiply by `size` for bytes.',
      'Reading a file into a `char` buffer and calling `strlen` or `printf("%s")` on it. `fread` does not NUL-terminate; add the terminator yourself and leave room for it.',
      'Reading with `"r"` on Windows and getting altered bytes. Use `"rb"` for binary files.',
    ],
    related: ['fn-fwrite', 'fn-fopen', 'fn-feof', 'fn-fseek'],
    lessons: ['m6-stdio', 'm5-align', 'm9-fileio'],
    aliases: ['binary read', 'read bytes', 'short read'],
  },
  {
    id: 'fn-fwrite', name: 'fwrite', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'size_t fwrite(const void *restrict ptr, size_t size, size_t nmemb, FILE *restrict stream);',
    summary: 'Writes nmemb objects of size bytes each from memory to a stream and returns how many were written.',
    explain: [
      "`fwrite` copies the raw bytes of objects into the stream buffer; they reach the file through `write()` when the buffer is flushed. It returns the number of items written, which is less than `nmemb` only on error.",
      "Because the bytes are copied as they are in memory, a struct is written **including its padding bytes**, and integers in the machine's byte order. Pointers written to a file are meaningless when read back by another process.",
      "`fwrite` can also write text: `fwrite(s, 1, strlen(s), stdout)` writes a string without needing a NUL and without format processing.",
    ],
    examples: [
      {
        title: 'Write records, then check the file size',
        code: C`#include <stdio.h>

struct rec { int id; double score; };

int main(void) {
    struct rec r[2] = {{1, 9.5}, {2, 7.25}};
    FILE *f = fopen("recs.bin", "wb");
    if (!f) return 1;
    if (fwrite(r, sizeof r[0], 2, f) != 2) { perror("fwrite"); return 1; }
    if (fclose(f) != 0) return 1;

    f = fopen("recs.bin", "rb");
    if (!f) return 1;
    fseek(f, 0, SEEK_END);
    printf("sizeof(struct rec) = %zu, file is %ld bytes\n", sizeof r[0], ftell(f));
    fclose(f);
    remove("recs.bin");
    return 0;
}
`,
        output: 'sizeof(struct rec) = 16, file is 32 bytes\n',
        note: 'Each record is 4 bytes of `int`, 4 bytes of padding and 8 bytes of `double` on x86-64.',
      },
      {
        title: 'Write raw bytes to stdout',
        code: C`#include <stdio.h>

int main(void) {
    const char msg[] = "hello\n";
    size_t n = fwrite(msg, 1, sizeof msg - 1, stdout);
    printf("wrote %zu bytes\n", n);
    return 0;
}
`,
        output: 'hello\nwrote 6 bytes\n',
        note: '`sizeof msg - 1` leaves out the terminating NUL, which fwrite would otherwise copy like any other byte.',
      },
      {
        title: 'The return value counts items, not bytes',
        code: C`#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint32_t words[3] = {1, 2, 3};
    FILE *f = fopen("w.bin", "wb");
    if (!f) return 1;
    size_t a = fwrite(words, sizeof words[0], 3, f);
    size_t b = fwrite(words, 1, sizeof words, f);
    printf("items: %zu, bytes: %zu\n", a, b);
    printf("file position: %ld\n", ftell(f));
    fclose(f);
    remove("w.bin");
    return 0;
}
`,
        output: 'items: 3, bytes: 12\nfile position: 24\n',
        note: 'Both calls write 12 bytes, but the first reports 3 items of 4 bytes. Compare the result with the count you asked for.',
      },
    ],
    behavior: [
      'Returns the number of complete items written; less than `nmemb` only on error.',
      'Writes padding bytes and native byte order; the file is tied to the ABI that wrote it.',
      'Data may stay in the buffer; errors may be reported only at `fflush` or `fclose`.',
    ],
    mistakes: [
      'Writing a struct that contains pointers (e.g. a `char *name`) and expecting the string to be saved. Only the address is written; store the characters in a fixed array or write them separately.',
      'Not checking the result and the later `fclose`. Compare with `nmemb` and check `fclose(f) == 0`.',
    ],
    related: ['fn-fread', 'fn-fopen', 'fn-fclose', 'fn-fflush'],
    lessons: ['m6-stdio', 'm5-align', 'm5-objrep'],
    aliases: ['binary write', 'write bytes', 'serialize'],
  },
  {
    id: 'fn-fseek', name: 'fseek', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int fseek(FILE *stream, long offset, int whence);\nlong ftell(FILE *stream);\nvoid rewind(FILE *stream);',
    summary: 'fseek moves a stream\'s file position, ftell reports it, and rewind returns to the start.',
    explain: [
      "`fseek(f, offset, whence)` sets the position for the next read or write: relative to the start (`SEEK_SET`), the current position (`SEEK_CUR`) or the end (`SEEK_END`). It discards any read-ahead in the buffer, flushes pending writes, clears the end-of-file indicator and calls the `lseek()` system call. It returns `0` on success and `-1` on error (e.g. on a pipe, which cannot seek: `ESPIPE`).",
      "`ftell(f)` returns the current position in bytes from the start, or `-1L` with `errno` set. A common idiom finds a file's size with `fseek(f, 0, SEEK_END); long size = ftell(f);` (for binary streams).",
      "`rewind(f)` is `(void)fseek(f, 0, SEEK_SET)` plus clearing the error indicator; it reports no errors. On a text stream in C, only offsets obtained from `ftell` are portable for `fseek`, but on Linux text and binary streams behave the same.",
    ],
    examples: [
      {
        title: 'File size, random access and rewind',
        code: C`#include <stdio.h>

int main(void) {
    FILE *f = fopen("abc.txt", "w+");
    if (!f) return 1;
    fputs("ABCDEFGHIJ", f);

    fseek(f, 0, SEEK_END);
    printf("size: %ld\n", ftell(f));

    fseek(f, 3, SEEK_SET);
    printf("at 3: %c\n", fgetc(f));
    fseek(f, -2, SEEK_END);
    printf("2 before end: %c\n", fgetc(f));

    rewind(f);
    long pos = ftell(f);
    printf("after rewind: %c at %ld\n", fgetc(f), pos);
    fclose(f);
    remove("abc.txt");
    return 0;
}
`,
        output: 'size: 10\nat 3: D\n2 before end: I\nafter rewind: A at 0\n',
      },
      {
        title: 'Skip a fixed-size header',
        code: C`#include <stdio.h>

int main(void) {
    FILE *f = fopen("pkt.txt", "w+");
    if (!f) return 1;
    fputs("HDR:payload", f);
    if (fseek(f, 4, SEEK_SET) != 0) return 1;
    char body[16];
    if (fgets(body, sizeof body, f))
        printf("body: %s\n", body);
    fclose(f);
    remove("pkt.txt");
    return 0;
}
`,
        output: 'body: payload\n',
      },
      {
        title: 'Update one record in place',
        code: C`#include <stdio.h>

struct rec { int id; int count; };

int main(void) {
    struct rec r[3] = {{1, 10}, {2, 20}, {3, 30}}, x;
    FILE *f = fopen("db.bin", "w+b");
    if (!f || fwrite(r, sizeof r[0], 3, f) != 3) return 1;
    fseek(f, 1 * (long)sizeof x, SEEK_SET);         /* record 1 */
    if (fread(&x, sizeof x, 1, f) != 1) return 1;
    x.count++;
    fseek(f, -(long)sizeof x, SEEK_CUR);             /* back over it */
    fwrite(&x, sizeof x, 1, f);
    rewind(f);
    while (fread(&x, sizeof x, 1, f) == 1)
        printf("id %d count %d\n", x.id, x.count);
    fclose(f);
    remove("db.bin");
    return 0;
}
`,
        output: 'id 1 count 10\nid 2 count 21\nid 3 count 30\n',
        note: 'An update stream needs an fseek (or fflush) between a read and a following write; the seek back here provides it.',
      },
    ],
    behavior: [
      '`fseek` returns 0 on success, nonzero on error; `ftell` returns the position or `-1L`.',
      '`fseek` clears the end-of-file indicator and undoes `ungetc`.',
      'Seeking past the end is allowed; a later write creates a gap that reads as zero bytes (a sparse file).',
      'Seeking fails on pipes, terminals and sockets with `ESPIPE`.',
      '`long` is 64-bit on x86-64 Linux, so large files work; on 32-bit systems use `fseeko`/`ftello` with `off_t`.',
    ],
    mistakes: [
      'Switching from writing to reading on a `"w+"`/`"r+"` stream without `fseek`, `rewind` or `fflush` in between, which is undefined behavior. Seek before changing direction.',
      'Using `fseek`/`ftell` on `stdin` to get the input size; it fails when input is a pipe. Read until EOF instead, growing the buffer with `realloc`.',
    ],
    related: ['fn-fopen', 'fn-fread', 'fn-fwrite', 'fn-feof'],
    lessons: ['m6-stdio', 'm9-fileio'],
    aliases: ['ftell', 'rewind', 'seek', 'file position', 'SEEK_SET', 'SEEK_END', 'file size'],
  },
  {
    id: 'fn-feof', name: 'feof', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int feof(FILE *stream);\nint ferror(FILE *stream);\nvoid clearerr(FILE *stream);',
    summary: 'feof tests a stream\'s end-of-file indicator and ferror its error indicator, after a read has failed.',
    explain: [
      "Every `FILE` carries two flags. The **end-of-file indicator** is set when a read tried to go past the end; the **error indicator** is set when an I/O error occurred. `feof` and `ferror` just return these flags (nonzero if set). `clearerr` clears both.",
      "`feof` does not look ahead. It only becomes true **after** a read function has already failed because of end of file. So the right pattern is: loop on the read function's own result (`fgets` != `NULL`, `getchar` != `EOF`, `fread` count), then, after the loop, call `feof`/`ferror` to learn why it stopped.",
      "```c\nwhile (fgets(buf, sizeof buf, f)) { ... }\nif (ferror(f)) perror(\"read\");\n```",
    ],
    examples: [
      {
        title: 'Why it stopped',
        code: C`#include <stdio.h>

int main(void) {
    int c, n = 0;
    printf("before reading: eof=%d\n", feof(stdin) != 0);
    while ((c = getchar()) != EOF)
        n++;
    printf("read %d bytes\n", n);
    if (ferror(stdin)) printf("stopped: read error\n");
    else if (feof(stdin)) printf("stopped: end of file\n");
    clearerr(stdin);
    printf("after clearerr: eof=%d\n", feof(stdin) != 0);
    return 0;
}
`,
        stdin: 'abc',
        output: 'before reading: eof=0\nread 3 bytes\nstopped: end of file\nafter clearerr: eof=0\n',
      },
      {
        title: 'feof is false until a read fails',
        code: C`#include <stdio.h>

int main(void) {
    char buf[8];
    size_t n = fread(buf, 1, 3, stdin);
    printf("read %zu, eof=%d\n", n, feof(stdin) != 0);
    int c = getchar();
    printf("next getchar=%s, eof=%d\n", c == EOF ? "EOF" : "a byte", feof(stdin) != 0);
    return 0;
}
`,
        output: 'read 3, eof=0\nnext getchar=EOF, eof=1\n',
        stdin: 'abc',
        note: 'Reading exactly the last byte does not set the end-of-file flag; only the next, failed, read does.',
      },
      {
        title: 'while (!feof(f)) repeats the last line',
        code: C`#include <stdio.h>

int main(void) {
    char line[32] = "";
    int n = 0;
    while (!feof(stdin)) {            /* wrong: tests before reading */
        if (!fgets(line, sizeof line, stdin) && n == 2)
            printf("fgets failed, but the loop body still runs:\n");
        printf("%d: %s", ++n, line);
    }
    return 0;
}
`,
        output: '1: one\n2: two\nfgets failed, but the loop body still runs:\n3: two\n',
        stdin: 'one\ntwo\n',
        note: 'The third pass starts because EOF has not been seen yet; fgets fails and the old line is used again. Loop on the read itself: `while (fgets(...))`.',
      },
    ],
    behavior: [
      'Both return nonzero if the indicator is set, 0 otherwise; they never fail.',
      'The EOF indicator is set by a read that hit the end (`read()` returned 0), not by reaching the last byte.',
      'Once set, the indicators stay set until `clearerr`, `rewind` or (for EOF) `fseek`.',
    ],
    mistakes: [
      'Writing `while (!feof(f)) { fgets(buf, ...); process(buf); }`: the last line is processed twice because `feof` becomes true only after the failed read. Loop on the read call\'s return value.',
      'Treating every `NULL` from `fgets` as end of file. Check `ferror` to report real I/O errors.',
    ],
    related: ['fn-fgets', 'fn-getchar', 'fn-fread', 'fn-perror'],
    lessons: ['m6-stdio', 'm6-errno-assert'],
    aliases: ['ferror', 'clearerr', 'end of file', 'EOF'],
  },
  {
    id: 'fn-fflush', name: 'fflush', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int fflush(FILE *stream);',
    summary: 'Writes any buffered output of a stream to the kernel immediately.',
    explain: [
      "Output streams collect data in a user-space buffer and hand it to the kernel with one `write()` system call. `fflush(f)` forces that `write()` now. `fflush(NULL)` flushes every open output stream.",
      "Buffering modes: `stdout` is **line buffered** when attached to a terminal and **fully buffered** when it is a pipe or file; `stderr` is **unbuffered**; files from `fopen` are fully buffered. You can change the mode with `setvbuf` before the first output.",
      "Typical reasons to flush: a prompt without a trailing newline, progress output in a program whose stdout is piped (`./prog | tee log`), and before `fork()`, otherwise the child inherits a copy of the unwritten buffer and the text is printed twice.",
      "`fflush` only moves data from your process to the kernel. It does not force it onto the disk; that is what `fsync()` does.",
    ],
    examples: [
      {
        title: 'Prompt without a newline',
        code: C`#include <stdio.h>
#include <string.h>

int main(void) {
    char name[32];
    printf("Name: ");
    fflush(stdout);
    if (!fgets(name, sizeof name, stdin)) return 1;
    name[strcspn(name, "\n")] = '\0';
    printf("Hello, %s\n", name);
    return 0;
}
`,
        stdin: 'Ada\n',
        output: 'Name: Hello, Ada\n',
        note: 'The typed input is not part of stdout, so "Name: " and the greeting appear on one line here.',
      },
      {
        title: 'A second reader sees data only after fflush',
        code: C`#include <stdio.h>

int main(void) {
    char got[32];
    FILE *w = fopen("events.log", "w");
    if (!w) return 1;
    fputs("link up\n", w);
    FILE *r = fopen("events.log", "r");
    if (!r) return 1;
    printf("before fflush: %s", fgets(got, sizeof got, r) ? got : "(nothing)\n");
    clearerr(r);
    fflush(w);
    printf("after fflush:  %s", fgets(got, sizeof got, r) ? got : "(nothing)\n");
    fclose(r);
    fclose(w);
    remove("events.log");
    return 0;
}
`,
        output: 'before fflush: (nothing)\nafter fflush:  link up\n',
        note: 'The line sits in the writer\'s buffer until fflush hands it to the kernel. A log that must survive a crash, or be read by `tail -f`, needs this.',
      },
      {
        title: 'fflush saves output from _Exit',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    printf("flushed line\n");
    fflush(stdout);
    printf("buffered line\n");
    _Exit(0);
}
`,
        output: 'flushed line\n',
        note: 'stdout is a pipe here, so it is fully buffered. Only what was flushed before `_Exit` reaches the output.',
      },
    ],
    behavior: [
      'Returns 0 on success, `EOF` on error with `errno` set (e.g. `ENOSPC`, `EPIPE`).',
      '`fflush(NULL)` flushes all output streams.',
      '`fflush` on an input stream is undefined in ISO C (glibc discards buffered input for seekable files; do not rely on it).',
      'Data is in the kernel page cache afterwards, not necessarily on disk.',
    ],
    mistakes: [
      'Writing `fflush(stdin)` to throw away the rest of a line. It is undefined; read and discard characters up to `\\n` instead.',
      'Calling `fork()` with unflushed `stdout` and getting duplicated output. Call `fflush(stdout)` (or `fflush(NULL)`) before `fork`.',
    ],
    related: ['fn-printf', 'fn-fclose', 'fn-exit', 'fn-fprintf'],
    lessons: ['m6-stdio', 'm6-trace-printf', 'm9-fork'],
    aliases: ['flush', 'buffering', 'setvbuf', 'line buffered'],
  },
  {
    id: 'fn-perror', name: 'perror', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'void perror(const char *s);',
    summary: 'Prints a message to stderr describing the current value of errno, prefixed by s and a colon.',
    explain: [
      "When a library function or system call fails, it usually returns a special value (`NULL`, `-1`, `EOF`) and stores an error code in `errno`. `perror(\"config.txt\")` prints `config.txt: No such file or directory` to `stderr`, using the same text as `strerror(errno)`.",
      "Call it **immediately** after the failing call. Any other library call in between (even `printf`) may change `errno`. And only look at `errno` when the function reported a failure; successful calls may leave junk in it.",
    ],
    examples: [
      {
        title: 'Report why fopen failed',
        code: C`#include <stdio.h>
#include <errno.h>
#include <string.h>

int main(void) {
    FILE *f = fopen("no/such/file.txt", "r");
    if (f == NULL) {
        int saved = errno;
        perror("no/such/file.txt");
        printf("errno is %s\n", saved == ENOENT ? "ENOENT" : "something else");
        printf("message: %s\n", strerror(saved));
        return 0;
    }
    fclose(f);
    return 0;
}
`,
        output: 'errno is ENOENT\nmessage: No such file or directory\n',
        note: 'The perror line goes to stderr and is not shown; `strerror` returns the same text as a string.',
      },
      {
        title: 'perror prints prefix: message',
        code: C`#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <unistd.h>

int main(void) {
    dup2(STDOUT_FILENO, STDERR_FILENO);   /* show stderr in this output */
    FILE *f = fopen("ports.cfg", "r");
    if (f == NULL) {
        perror("ports.cfg");
        return 1;
    }
    fclose(f);
    return 0;
}
`,
        output: 'ports.cfg: No such file or directory\n',
        note: 'stderr is redirected to stdout only so the message is visible here. The message text is glibc on x86-64 Linux.',
      },
      {
        title: 'Call perror before errno changes',
        code: C`#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <errno.h>
#include <unistd.h>

int main(void) {
    dup2(STDOUT_FILENO, STDERR_FILENO);   /* show stderr in this output */
    FILE *f = fopen(".", "w");            /* a directory: fails with EISDIR */
    if (f == NULL) {
        int saved = errno;
        remove("partial.tmp");            /* cleanup fails too: ENOENT */
        perror("too late");
        errno = saved;
        perror("saved");
    }
    return 0;
}
`,
        output: 'too late: No such file or directory\nsaved: Is a directory\n',
        note: 'Any library call in between may overwrite errno, so the first message names the wrong error. Save errno or call perror first. Messages are glibc on x86-64 Linux.',
      },
    ],
    behavior: [
      'Writes `s`, `": "`, the message for `errno` and a newline to `stderr`; if `s` is `NULL` or empty only the message is printed.',
      'Does not change `errno` on success and returns nothing.',
      '`errno` is thread-local, so threads do not overwrite each other\'s error codes.',
    ],
    mistakes: [
      'Calling `printf` (or anything else) before `perror`, which may change `errno`. Save `errno` in a local variable first, or call `perror` right away.',
      'Calling `perror` when nothing failed and printing a stale error. Only use it after a function has returned its failure value.',
    ],
    related: ['fn-fopen', 'fn-fprintf', 'fn-strtol', 'fn-exit'],
    lessons: ['m6-errno-assert', 'm6-stdio'],
    aliases: ['errno', 'strerror', 'error message'],
  },
  {
    id: 'fn-remove', name: 'remove', cat: 'function', group: STDIO, header: STDIO,
    syntax: 'int remove(const char *filename);',
    summary: 'Deletes a file (or an empty directory on POSIX systems) by name.',
    explain: [
      "On Linux `remove` calls the `unlink()` system call for files and `rmdir()` for directories. It returns `0` on success and nonzero with `errno` set on failure (`ENOENT`, `EACCES`, `ENOTEMPTY`).",
      "Unlinking removes the **name**. If a process still has the file open, the data stays on disk and remains readable through that descriptor until it is closed; only then is the space freed. This is how temporary files that clean themselves up work.",
    ],
    examples: [
      {
        title: 'Create a file, delete it, check it is gone',
        code: C`#include <stdio.h>

int main(void) {
    FILE *f = fopen("tmp.txt", "w");
    if (!f) return 1;
    fclose(f);

    printf("first remove: %s\n", remove("tmp.txt") == 0 ? "ok" : "failed");
    printf("second remove: %s\n", remove("tmp.txt") == 0 ? "ok" : "failed");
    f = fopen("tmp.txt", "r");
    printf("file %s\n", f ? "still exists" : "is gone");
    if (f) fclose(f);
    return 0;
}
`,
        output: 'first remove: ok\nsecond remove: failed\nfile is gone\n',
      },
      {
        title: 'Clean up temporary files',
        code: C`#include <stdio.h>

int main(void) {
    const char *tmp[] = {"a.tmp", "b.tmp", "c.tmp"};
    for (int i = 0; i < 3; i += 2) {            /* create a.tmp and c.tmp only */
        FILE *f = fopen(tmp[i], "w");
        if (f) fclose(f);
    }
    int failed = 0;
    for (int i = 0; i < 3; i++)
        if (remove(tmp[i]) != 0) {
            printf("could not remove %s\n", tmp[i]);
            failed++;
        }
    printf("%d of 3 removed\n", 3 - failed);
    return 0;
}
`,
        output: 'could not remove b.tmp\n2 of 3 removed\n',
      },
      {
        title: 'remove also deletes empty directories',
        code: C`#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <sys/stat.h>

int main(void) {
    if (mkdir("d", 0755) != 0) return 1;
    FILE *f = fopen("d/x", "w");
    if (f) fclose(f);
    if (remove("d") != 0)
        printf("remove d: %s\n", strerror(errno));
    remove("d/x");
    printf("after emptying: %s\n", remove("d") == 0 ? "removed" : "failed");
    return 0;
}
`,
        output: 'remove d: Directory not empty\nafter emptying: removed\n',
        note: 'On POSIX systems remove calls unlink for files and rmdir for directories, and rmdir refuses a directory that is not empty. Message text is glibc on x86-64 Linux.',
      },
    ],
    behavior: [
      'Returns 0 on success, nonzero with `errno` set on failure.',
      'An open file that is removed stays usable through existing streams until closed.',
      'Directories must be empty to be removed.',
    ],
    mistakes: [
      'Not checking the result and assuming the file is gone. Check for 0 and report with `perror`.',
      'Building the file name from user input without validation; `remove` will delete whatever path it is given.',
    ],
    related: ['fn-fopen', 'fn-fclose', 'fn-perror'],
    lessons: ['m6-stdio', 'm8-vfs'],
    aliases: ['delete file', 'unlink', 'rename'],
  },

  // ───────────────────────────── <stdlib.h> ─────────────────────────────
  {
    id: 'fn-malloc', name: 'malloc', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'void *malloc(size_t size);',
    summary: 'Allocates size bytes of uninitialized memory on the heap and returns a pointer to it, or NULL on failure.',
    explain: [
      "`malloc(n)` returns a pointer to at least `n` bytes that stay valid until you pass the pointer to `free`. The memory is **not initialized**: it contains whatever was there before. The returned pointer is suitably aligned for any type (16 bytes on x86-64 glibc). If the request cannot be satisfied it returns `NULL` and sets `errno` to `ENOMEM`.",
      "**How glibc does it.** glibc's allocator (ptmalloc) hands out **chunks**. Each chunk has a header just before the address you get; on x86-64 the visible overhead is 8 bytes of size field and chunk sizes are multiples of 16 with a minimum of 32, so `malloc(1)` actually uses 32 bytes and `malloc(24)` fits in 32. The size field's low bits hold flags, such as whether the previous chunk is in use. Freed chunks go into **bins** sorted by size class (per-thread tcache, fastbins, small and large bins) so later requests of similar size are reused quickly.",
      "Small requests come from the **heap** region that glibc extends with the `brk()`/`sbrk()` system call. Requests of **128 KiB or more** (the default `M_MMAP_THRESHOLD`, which adapts upward at run time) are served by a separate anonymous `mmap()` and returned with `munmap()` on `free`. The kernel only provides physical pages when they are first touched (demand paging), so a large `malloc` that is never written costs almost nothing.",
      "Typical use: `int *a = malloc(n * sizeof *a);`. Writing `sizeof *a` instead of `sizeof(int)` keeps the size correct if the type of `a` changes. In C no cast is needed: `void *` converts implicitly.",
    ],
    examples: [
      {
        title: 'Allocate an array whose size is known at run time',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    size_t n = 5;
    int *a = malloc(n * sizeof *a);
    if (a == NULL) {
        perror("malloc");
        return 1;
    }
    for (size_t i = 0; i < n; i++)
        a[i] = (int)(i * i);
    long sum = 0;
    for (size_t i = 0; i < n; i++)
        sum += a[i];
    printf("sum of squares 0..4 = %ld\n", sum);
    free(a);
    return 0;
}
`,
        output: 'sum of squares 0..4 = 30\n',
      },
      {
        title: 'Allocate a struct and a copy of a string',
        code: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct person { char *name; int age; };

struct person *person_new(const char *name, int age) {
    struct person *p = malloc(sizeof *p);
    if (!p) return NULL;
    p->name = malloc(strlen(name) + 1);
    if (!p->name) { free(p); return NULL; }
    strcpy(p->name, name);
    p->age = age;
    return p;
}

int main(void) {
    struct person *p = person_new("Grace", 85);
    if (!p) return 1;
    printf("%s is %d\n", p->name, p->age);
    free(p->name);
    free(p);
    return 0;
}
`,
        output: 'Grace is 85\n',
        note: 'Free inner allocations before the struct that points to them; `+ 1` makes room for the NUL.',
      },
      {
        title: 'A 2D grid in one allocation',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    size_t rows = 3, cols = 4;
    int *grid = malloc(rows * cols * sizeof *grid);
    if (!grid) return 1;
    for (size_t r = 0; r < rows; r++)
        for (size_t c = 0; c < cols; c++)
            grid[r * cols + c] = (int)(r * 10 + c);   /* initialize every cell */
    for (size_t r = 0; r < rows; r++) {
        for (size_t c = 0; c < cols; c++)
            printf("%3d", grid[r * cols + c]);
        printf("\n");
    }
    free(grid);
    return 0;
}
`,
        output: '  0  1  2  3\n 10 11 12 13\n 20 21 22 23\n',
        note: 'One block, indexed as `r * cols + c`, needs one malloc, one check and one free. malloc does not clear memory, so every cell is written before it is read.',
      },
    ],
    behavior: [
      'Returns a pointer aligned to 16 bytes (x86-64 glibc) or `NULL` with `errno = ENOMEM`.',
      'Contents are indeterminate; reading them before writing is a bug (Valgrind reports "uninitialised value").',
      '`malloc(0)` returns either `NULL` or a unique pointer that must not be dereferenced but may be freed; glibc returns a minimum-size chunk.',
      'glibc: 8-byte size header before each chunk, sizes rounded up to multiples of 16, minimum chunk 32 bytes; requests >= 128 KiB use `mmap`, smaller ones come from the `brk` heap.',
      'Writing past the end of the block (even one byte) corrupts the next chunk\'s header; glibc may detect it later and abort with messages like `malloc(): corrupted top size`.',
      'On Linux with overcommit, `malloc` can succeed for memory that is not available; the OOM killer may end the process when pages are touched.',
    ],
    mistakes: [
      'Not checking for `NULL`. Check every allocation and handle the failure.',
      'Computing `n * sizeof(int)` with an `n` that can overflow `size_t`, producing a tiny buffer. Check `n > SIZE_MAX / sizeof *a` first, or use `calloc`, which does the check.',
      'Allocating `strlen(s)` bytes for a copy of `s`, forgetting the NUL. Allocate `strlen(s) + 1`.',
      'Forgetting `free`, leaking memory in long-running programs. Give each allocation an owner that frees it; check with `valgrind --leak-check=full` or `-fsanitize=address`.',
    ],
    related: ['fn-calloc', 'fn-realloc', 'fn-free'],
    lessons: ['m5-malloc', 'm5-allocator', 'm5-heapbugs', 'm5-segments', 'm6-stdlib', 'm6-trace-malloc', 'm6-allocator'],
    aliases: ['heap', 'allocate', 'dynamic memory', 'brk', 'mmap', 'ptmalloc', 'new'],
  },
  {
    id: 'fn-calloc', name: 'calloc', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'void *calloc(size_t nmemb, size_t size);',
    summary: 'Allocates an array of nmemb elements of size bytes each, with every byte set to zero.',
    explain: [
      "`calloc(n, size)` allocates `n * size` bytes like `malloc` and **zeroes** them. All-bits-zero means `0` for integers and, on every platform you are likely to meet, `0.0` for `double` and `NULL` for pointers.",
      "It also **checks the multiplication for overflow**: if `n * size` does not fit in `size_t`, `calloc` returns `NULL` instead of allocating a too-small block. `malloc(n * size)` has no such protection.",
      "glibc avoids unnecessary work: memory that comes fresh from `mmap` (large blocks) is already zero because the kernel hands out zeroed pages, so `calloc` skips the `memset` for it. For reused heap chunks it clears the memory itself.",
    ],
    examples: [
      {
        title: 'A zeroed counting table',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    const char *text = "hello world";
    int *count = calloc(26, sizeof *count);
    if (!count) return 1;
    for (const char *p = text; *p; p++)
        if (*p >= 'a' && *p <= 'z')
            count[*p - 'a']++;
    for (int i = 0; i < 26; i++)
        if (count[i] > 1)
            printf("%c: %d\n", 'a' + i, count[i]);
    free(count);
    return 0;
}
`,
        output: 'l: 3\no: 2\n',
      },
      {
        title: 'Overflow check',
        code: C`#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

int main(void) {
    size_t n = SIZE_MAX / 2;
    void *p = calloc(n, 4);
    printf("calloc(SIZE_MAX/2, 4) %s\n", p ? "succeeded" : "returned NULL");
    free(p);
    return 0;
}
`,
        output: 'calloc(SIZE_MAX/2, 4) returned NULL\n',
        note: 'The product does not fit in `size_t`; `malloc(n * 4)` would have wrapped around to a small size.',
      },
      {
        title: 'Structs start zeroed',
        code: C`#include <stdio.h>
#include <stdlib.h>

struct port { int id; unsigned errors; const char *desc; };

int main(void) {
    size_t n = 4;
    struct port *p = calloc(n, sizeof *p);
    if (!p) return 1;
    p[2].errors = 5;
    for (size_t i = 0; i < n; i++)
        printf("port %zu: errors=%u desc=%s\n", i, p[i].errors, p[i].desc ? p[i].desc : "(none)");
    free(p);
    return 0;
}
`,
        output: 'port 0: errors=0 desc=(none)\nport 1: errors=0 desc=(none)\nport 2: errors=5 desc=(none)\nport 3: errors=0 desc=(none)\n',
        note: 'All-bits-zero gives 0 for integers and a null pointer on x86-64 Linux, so counters and pointers start in a known state.',
      },
    ],
    behavior: [
      'Returns zero-filled memory or `NULL` (with `errno = ENOMEM`) on failure or overflow of `nmemb * size`.',
      'Freed with `free`, like any `malloc` block.',
      'Large blocks come from `mmap` and are zeroed by the kernel, so `calloc` is not slower than `malloc` there.',
    ],
    mistakes: [
      'Writing `malloc(n * size)` followed by `memset(p, 0, n * size)`: longer and loses the overflow check. Use `calloc(n, size)`.',
      'Assuming `malloc` memory is zero because it was in a small test. Only `calloc` guarantees zeroing; reused chunks contain old data.',
    ],
    related: ['fn-malloc', 'fn-realloc', 'fn-free'],
    lessons: ['m5-malloc', 'm6-stdlib'],
    aliases: ['zeroed memory', 'allocate array'],
  },
  {
    id: 'fn-realloc', name: 'realloc', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'void *realloc(void *ptr, size_t size);',
    summary: 'Resizes a heap block, possibly moving it, and returns the pointer to the resized block or NULL on failure.',
    explain: [
      "`realloc(p, n)` changes the size of the block `p` to `n` bytes. The first `min(old, n)` bytes are preserved; new bytes are uninitialized. If the block can grow in place (the next chunk is free or it is the top of the heap) the same pointer comes back; otherwise glibc allocates a new block, copies the data and frees the old one, so **the block may move**. Large `mmap`ed blocks are resized with `mremap()`, which can move pages without copying.",
      "On failure `realloc` returns `NULL` and **the old block is untouched and still yours**. That is why the result must go into a temporary variable:\n```c\nint *tmp = realloc(a, newcap * sizeof *a);\nif (!tmp) { free(a); return -1; }\na = tmp;\n```",
      "`realloc(NULL, n)` is the same as `malloc(n)`. After a successful move, every other pointer into the old block (e.g. a pointer to an element) is dangling.",
      "Growing an array by **doubling** its capacity gives amortized O(1) appends: total copying is at most about twice the final size. Growing by one element each time copies O(n²) bytes.",
    ],
    examples: [
      {
        title: 'A growing array',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *a = NULL;
    size_t len = 0, cap = 0;
    for (int v = 1; v <= 10; v++) {
        if (len == cap) {
            size_t newcap = cap ? cap * 2 : 2;
            int *tmp = realloc(a, newcap * sizeof *a);
            if (!tmp) { free(a); return 1; }
            a = tmp;
            cap = newcap;
            printf("capacity now %zu\n", cap);
        }
        a[len++] = v * v;
    }
    printf("len=%zu last=%d\n", len, a[len - 1]);
    free(a);
    return 0;
}
`,
        output: 'capacity now 2\ncapacity now 4\ncapacity now 8\ncapacity now 16\nlen=10 last=100\n',
      },
      {
        title: 'Read all of stdin into one string',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    size_t len = 0, cap = 16;
    char *buf = malloc(cap);
    if (!buf) return 1;
    int c;
    while ((c = getchar()) != EOF) {
        if (len + 1 == cap) {
            char *tmp = realloc(buf, cap * 2);
            if (!tmp) { free(buf); return 1; }
            buf = tmp;
            cap *= 2;
        }
        buf[len++] = (char)c;
    }
    buf[len] = '\0';
    printf("%zu bytes, capacity %zu\n%s", len, cap, buf);
    free(buf);
    return 0;
}
`,
        stdin: 'one line of input\nand another\n',
        output: '30 bytes, capacity 32\none line of input\nand another\n',
      },
      {
        title: 'realloc(NULL, n) and shrinking keep the contents',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *a = realloc(NULL, 8 * sizeof *a);      /* same as malloc */
    if (!a) return 1;
    for (int i = 0; i < 8; i++) a[i] = i * i;
    int *t = realloc(a, 3 * sizeof *a);         /* shrink to 3 */
    if (!t) { free(a); return 1; }
    a = t;
    for (int i = 0; i < 3; i++) printf("%d ", a[i]);
    printf("\n");
    free(a);
    return 0;
}
`,
        output: '0 1 4 \n',
        note: 'The first elements survive any resize, up to the smaller of the old and new sizes. Always assign through a temporary so the old block is not lost on failure.',
      },
    ],
    behavior: [
      'Returns the (possibly moved) block, or `NULL` on failure, in which case the original block is unchanged.',
      '`realloc(NULL, n)` behaves like `malloc(n)`.',
      '`realloc(p, 0)` is implementation-defined (glibc frees `p` and returns `NULL`); C23 makes it undefined. Call `free` instead.',
      'If the block moves, all pointers into the old block are dangling.',
      'Passing a pointer that did not come from `malloc`/`calloc`/`realloc`, or one already freed, is undefined behavior.',
    ],
    mistakes: [
      'Writing `p = realloc(p, n);`: on failure `p` becomes `NULL` and the old block leaks. Assign to a temporary and check it.',
      'Keeping a pointer to an element (`int *last = &a[i]`) across a `realloc`. Store indexes instead of pointers.',
      'Growing by a constant amount in a loop. Multiply the capacity (x2 or x1.5) for amortized constant time.',
    ],
    related: ['fn-malloc', 'fn-calloc', 'fn-free'],
    lessons: ['m5-malloc', 'm5-heapbugs', 'm6-stdlib', 'm7-complexity'],
    aliases: ['resize', 'grow array', 'dynamic array', 'vector', 'mremap'],
  },
  {
    id: 'fn-free', name: 'free', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'void free(void *ptr);',
    summary: 'Releases a block obtained from malloc, calloc or realloc so its memory can be reused.',
    explain: [
      "`free(p)` gives the block back to the allocator. glibc reads the chunk header just before `p` to find its size, then puts the chunk into a free list (tcache, fastbin or other bin) and may merge it with free neighbours. `free(NULL)` does nothing.",
      "Memory is usually **not returned to the operating system** right away: the chunk stays in the process for reuse, so `top` or `ps` shows no drop. Exceptions: blocks served by `mmap` (128 KiB and up) are released with `munmap()` immediately, and when enough free space accumulates at the top of the heap glibc shrinks it with `brk()` (`malloc_trim` does this on request).",
      "After `free(p)` the pointer value is **dangling**. Reading or writing through it (**use after free**) or freeing it again (**double free**) is undefined behavior. These bugs corrupt the allocator's lists and are a common source of security exploits. glibc catches some cases (`free(): double free detected in tcache 2`), but many go unnoticed until something else breaks. Compile with `-fsanitize=address` or run under Valgrind to find them.",
    ],
    examples: [
      {
        title: 'Free and clear the pointer',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    double *v = malloc(3 * sizeof *v);
    if (!v) return 1;
    v[0] = 1.5; v[1] = 2.5; v[2] = 3.0;
    printf("total %.1f\n", v[0] + v[1] + v[2]);

    free(v);
    v = NULL;
    free(v);
    printf("free(NULL) is a no-op\n");
    if (v == NULL) printf("v no longer points to the block\n");
    return 0;
}
`,
        output: 'total 7.0\nfree(NULL) is a no-op\nv no longer points to the block\n',
        note: 'Setting the pointer to `NULL` turns an accidental second `free` into a harmless no-op and makes use after free crash predictably.',
      },
      {
        title: 'Free a linked list',
        code: C`#include <stdio.h>
#include <stdlib.h>

struct node { int vlan; struct node *next; };

int main(void) {
    struct node *head = NULL;
    for (int v = 30; v >= 10; v -= 10) {
        struct node *n = malloc(sizeof *n);
        if (!n) break;
        n->vlan = v; n->next = head; head = n;
    }
    int freed = 0;
    while (head) {
        struct node *next = head->next;   /* read before freeing */
        printf("freeing vlan %d\n", head->vlan);
        free(head);
        head = next;
        freed++;
    }
    printf("%d nodes freed\n", freed);
    return 0;
}
`,
        output: 'freeing vlan 10\nfreeing vlan 20\nfreeing vlan 30\n3 nodes freed\n',
        note: '`head->next` must be saved first: after `free(head)` the node may not be read.',
      },
      {
        title: 'One cleanup path for several allocations',
        code: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int build(int fail_second) {
    int rc = -1;
    char *name = NULL, *data = NULL;
    name = malloc(16);
    if (!name) goto out;
    data = fail_second ? NULL : malloc(64);    /* simulate a failure */
    if (!data) goto out;
    strcpy(name, "ok");
    printf("built %s\n", name);
    rc = 0;
out:
    free(data);        /* free(NULL) does nothing, so no checks needed */
    free(name);
    return rc;
}

int main(void) {
    printf("rc=%d\n", build(0));
    printf("rc=%d\n", build(1));
    return 0;
}
`,
        output: 'built ok\nrc=0\nrc=-1\n',
      },
    ],
    behavior: [
      '`free(NULL)` is allowed and does nothing.',
      'Double free, freeing a pointer not from the allocator (stack array, string literal, `p + 1`), and use after free are undefined behavior.',
      'glibc keeps freed chunks for reuse; only `mmap`ed blocks (>= 128 KiB by default) and a large free top of heap go back to the kernel.',
      'The freed bytes are overwritten by allocator bookkeeping (free-list pointers), so reading them after `free` often shows garbage rather than old data.',
    ],
    mistakes: [
      'Freeing the same pointer twice through two variables that alias it. Define one owner for each block; set the pointer to `NULL` after freeing.',
      'Using a pointer after `free`, e.g. `free(node); node = node->next;`. Save the next pointer first: `next = node->next; free(node); node = next;`.',
      'Calling `free` on memory not from `malloc` (a local array, `argv`, the middle of a block). Only free exactly the pointer that the allocator returned.',
    ],
    related: ['fn-malloc', 'fn-calloc', 'fn-realloc'],
    lessons: ['m5-malloc', 'm5-heapbugs', 'm5-allocator', 'm5-lifetime', 'm6-trace-malloc'],
    aliases: ['deallocate', 'release memory', 'double free', 'use after free', 'delete'],
  },
  {
    id: 'fn-atoi', name: 'atoi', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'int atoi(const char *nptr);\nlong atol(const char *nptr);\nlong long atoll(const char *nptr);',
    summary: 'Converts the leading part of a string to int with no error reporting.',
    explain: [
      "`atoi` skips leading whitespace, accepts an optional sign and decimal digits, and stops at the first character that is not a digit. It is `(int)strtol(nptr, NULL, 10)` without any way to see errors.",
      "That is its weakness: `atoi(\"abc\")` returns `0`, the same as `atoi(\"0\")`, and `atoi(\"12abc\")` returns `12` silently. If the value does not fit in an `int`, the behavior is **undefined**. Use it only for strings you already know are valid; for user input use `strtol`.",
    ],
    examples: [
      {
        title: 'What atoi returns',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    const char *s[] = {"42", "  -17", "123abc", "abc", "0", "+8"};
    for (int i = 0; i < 6; i++)
        printf("atoi(\"%s\") = %d\n", s[i], atoi(s[i]));
    return 0;
}
`,
        output: 'atoi("42") = 42\natoi("  -17") = -17\natoi("123abc") = 123\natoi("abc") = 0\natoi("0") = 0\natoi("+8") = 8\n',
        note: '"abc" and "0" both give 0: there is no way to tell an error from a real zero.',
      },
      {
        title: 'Numbers from a config line',
        code: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char line[] = "Ethernet8 mtu=9100 speed=100000";
    char *mtu = strstr(line, "mtu=");
    char *speed = strstr(line, "speed=");
    if (!mtu || !speed) return 1;
    printf("mtu %d\n", atoi(mtu + 4));
    printf("speed %d\n", atoi(speed + 6));
    return 0;
}
`,
        output: 'mtu 9100\nspeed 100000\n',
        note: 'atoi stops at the first character that is not a digit, so it reads `9100` and ignores the rest of the line.',
      },
      {
        title: 'atoi cannot report errors; strtol can',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    const char *in[] = {"0", "abc", "12ms"};
    for (int i = 0; i < 3; i++) {
        char *end;
        long v = strtol(in[i], &end, 10);
        printf("%-5s atoi=%d strtol=%ld %s\n", in[i], atoi(in[i]), v,
               end == in[i] ? "no digits" : *end ? "trailing junk" : "ok");
    }
    return 0;
}
`,
        output: '0     atoi=0 strtol=0 ok\nabc   atoi=0 strtol=0 no digits\n12ms  atoi=12 strtol=12 trailing junk\n',
        note: 'atoi gives 0 for both "0" and "abc". The end pointer from strtol tells them apart. atoi on a number too large for int is undefined behavior, which strtol also avoids.',
      },
    ],
    behavior: [
      'Returns the converted value; 0 if no digits were found.',
      'No error reporting: `errno` is not guaranteed to be set, and there is no end pointer.',
      'A result out of `int` range is undefined behavior (glibc in practice truncates the `long` result).',
    ],
    mistakes: [
      'Validating input with `atoi` and treating 0 as an error, which rejects a real `"0"` and accepts `"0abc"`. Use `strtol` with an end pointer and `errno`.',
      'Using `atoi` on numbers that may exceed `INT_MAX`. Use `strtol`/`strtoll` and check `ERANGE`.',
    ],
    related: ['fn-strtol', 'fn-strtod', 'fn-sscanf'],
    lessons: ['m6-stdlib', 'm6-impl-atoi'],
    aliases: ['atol', 'atoll', 'string to int', 'parse int'],
  },
  {
    id: 'fn-strtol', name: 'strtol', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'long strtol(const char *restrict nptr, char **restrict endptr, int base);\nunsigned long strtoul(const char *restrict nptr, char **restrict endptr, int base);',
    summary: 'Converts the leading part of a string to a long in a given base, reporting where parsing stopped and whether the value overflowed.',
    explain: [
      "`strtol` skips whitespace, reads an optional sign and as many digits as are valid in `base` (2 to 36, or 0 to auto-detect `0x` hex and leading-`0` octal), and returns the value. If `endptr` is not `NULL`, it stores a pointer to **the first character it did not use**.",
      "This allows complete error checking:\n```c\nerrno = 0;\nchar *end;\nlong v = strtol(s, &end, 10);\nif (end == s)              /* no digits at all */\nelse if (errno == ERANGE)  /* overflow: v is LONG_MAX or LONG_MIN */\nelse if (*end != '\\0')     /* trailing characters */\n```\nYou must set `errno = 0` yourself before the call, because `strtol` only sets it on error.",
      "`strtoul` is the unsigned version and returns `ULONG_MAX` with `ERANGE` on overflow. Beware: it accepts a minus sign and negates the result, so `strtoul(\"-1\", ...)` returns `ULONG_MAX` without error. To read an `int`, call `strtol` and then check the range against `INT_MIN`/`INT_MAX` yourself.",
    ],
    examples: [
      {
        title: 'A strict integer parser',
        code: C`#include <stdio.h>
#include <stdlib.h>
#include <errno.h>
#include <limits.h>

int parse_int(const char *s, int *out) {
    char *end;
    errno = 0;
    long v = strtol(s, &end, 10);
    if (end == s || *end != '\0') return -1;
    if (errno == ERANGE || v < INT_MIN || v > INT_MAX) return -2;
    *out = (int)v;
    return 0;
}

int main(void) {
    const char *in[] = {"123", "-45", "12x", "", "3000000000"};
    for (int i = 0; i < 5; i++) {
        int v, r = parse_int(in[i], &v);
        if (r == 0) printf("\"%s\" -> %d\n", in[i], v);
        else printf("\"%s\" -> %s\n", in[i], r == -1 ? "not a number" : "out of range");
    }
    return 0;
}
`,
        output: '"123" -> 123\n"-45" -> -45\n"12x" -> not a number\n"" -> not a number\n"3000000000" -> out of range\n',
      },
      {
        title: 'Bases and walking through a list',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    printf("%ld %ld %ld %ld\n", strtol("ff", NULL, 16), strtol("0x1A", NULL, 0),
           strtol("0755", NULL, 0), strtol("1011", NULL, 2));
    const char *p = "10 20 30";
    char *end;
    long sum = 0;
    for (long v = strtol(p, &end, 10); p != end; v = strtol(p, &end, 10)) {
        sum += v;
        p = end;
    }
    printf("sum %ld\n", sum);
    printf("strtoul(\"-1\") = %lu\n", strtoul("-1", NULL, 10));
    return 0;
}
`,
        output: '255 26 493 11\nsum 60\nstrtoul("-1") = 18446744073709551615\n',
      },
      {
        title: 'Convert a decimal string',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    long vlan = strtol("100", NULL, 10);
    long neg = strtol("  -42", NULL, 10);
    printf("%ld %ld\n", vlan, neg);
    return 0;
}
`,
        output: '100 -42\n',
        note: 'Passing NULL for the end pointer is allowed when you do not need to check the input; a real parser should check it.',
      },
    ],
    behavior: [
      'Returns the converted value; 0 if no conversion was possible (then `*endptr == nptr`).',
      'On overflow returns `LONG_MAX` or `LONG_MIN` (`ULONG_MAX` for `strtoul`) and sets `errno = ERANGE`.',
      'Does not clear `errno` on success; set `errno = 0` before calling.',
      'Base 0 accepts decimal, `0x`/`0X` hex and leading-`0` octal; an invalid base sets `EINVAL` in glibc.',
      '`long` is 64-bit on x86-64 Linux, 32-bit on 64-bit Windows; use `strtoll` for a guaranteed 64-bit result.',
    ],
    mistakes: [
      'Checking only `errno` and accepting `"abc"` as 0. Also check `end == s` (no digits) and `*end` (trailing junk).',
      'Forgetting `errno = 0` and reacting to an old `ERANGE` from an earlier call. Reset it before every call.',
      'Using `strtoul` to reject negative input; it silently wraps `"-1"`. Check for a leading `-` yourself or parse with `strtol` and test `v < 0`.',
    ],
    related: ['fn-atoi', 'fn-strtod', 'fn-fgets', 'fn-sscanf'],
    lessons: ['m6-stdlib', 'm6-errno-assert', 'm6-limits', 'm6-impl-atoi'],
    aliases: ['strtoul', 'strtoll', 'strtoull', 'parse integer', 'endptr', 'ERANGE', 'string to number'],
  },
  {
    id: 'fn-strtod', name: 'strtod', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'double strtod(const char *restrict nptr, char **restrict endptr);',
    summary: 'Converts the leading part of a string to a double, reporting where parsing stopped and range errors.',
    explain: [
      "`strtod` accepts decimal numbers with an optional exponent (`1.5e3`), hexadecimal floating constants (`0x1.8p1`), `inf`/`infinity` and `nan`, after optional whitespace and sign. Like `strtol`, it stores the stop position in `*endptr`.",
      "On overflow it returns `±HUGE_VAL` (infinity) and sets `errno = ERANGE`; on underflow it returns a value no larger than the smallest normal number (possibly 0) and may set `ERANGE`. The decimal point depends on the locale (`LC_NUMERIC`); in the default \"C\" locale it is `.`.",
      "Decimal fractions usually cannot be represented exactly in binary, so `strtod(\"0.1\", NULL)` returns the nearest `double`, which prints as `0.1000000000000000055511151231257827` with enough digits.",
    ],
    examples: [
      {
        title: 'Parse several numbers from one string',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    const char *s = "3.14 -2.5e3 0x1p4 oops";
    const char *p = s;
    char *end;
    while (1) {
        double d = strtod(p, &end);
        if (end == p) break;
        printf("%g\n", d);
        p = end;
    }
    printf("stopped at \"%s\"\n", p);
    return 0;
}
`,
        output: '3.14\n-2500\n16\nstopped at " oops"\n',
      },
      {
        title: 'Parse one double',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    double v = strtod("3.75", NULL);
    double e = strtod("2.5e3", NULL);
    printf("%.2f %.1f\n", v, e);
    return 0;
}
`,
        output: '3.75 2500.0\n',
      },
      {
        title: 'Detect bad input and overflow',
        code: C`#include <stdio.h>
#include <stdlib.h>
#include <errno.h>

int main(void) {
    const char *in[] = {"12.5", "volts", "3.3V", "1e999"};
    for (int i = 0; i < 4; i++) {
        char *end;
        errno = 0;
        double v = strtod(in[i], &end);
        if (end == in[i]) printf("%-6s no number\n", in[i]);
        else if (errno == ERANGE) printf("%-6s out of range (got %g)\n", in[i], v);
        else if (*end) printf("%-6s %g then \"%s\"\n", in[i], v, end);
        else printf("%-6s ok %g\n", in[i], v);
    }
    return 0;
}
`,
        output: '12.5   ok 12.5\nvolts  no number\n3.3V   3.3 then "V"\n1e999  out of range (got inf)\n',
        note: 'On overflow strtod returns HUGE_VAL (printed as inf) and sets errno to ERANGE, so errno must be cleared before the call.',
      },
    ],
    behavior: [
      'Returns the converted value; 0 with `*endptr == nptr` if nothing was converted.',
      'Overflow: returns `±HUGE_VAL` and sets `ERANGE`. Underflow: returns a tiny value or 0 and may set `ERANGE`.',
      'Accepts `inf`, `nan` and hex floats, which plain decimal parsers may not expect.',
      'Locale-dependent decimal separator.',
    ],
    mistakes: [
      'Using `atof`, which has no error reporting. Use `strtod` with `endptr` and `errno`.',
      'Comparing parsed values with `==` against decimal constants that are not exactly representable; compare with a tolerance where appropriate.',
    ],
    related: ['fn-strtol', 'fn-atoi', 'fn-sscanf'],
    lessons: ['m6-stdlib', 'm6-math'],
    aliases: ['atof', 'strtof', 'strtold', 'parse double', 'string to float'],
  },
  {
    id: 'fn-qsort', name: 'qsort', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'void qsort(void *base, size_t nmemb, size_t size,\n           int (*compar)(const void *, const void *));',
    summary: 'Sorts an array of any element type in place, using a comparison function you supply.',
    explain: [
      "`qsort` knows nothing about your element type. It gets the array start, the number of elements, the size of one element and a pointer to a **comparator**. It calls the comparator with pointers to two elements; the comparator casts them to the real type and returns **negative** if the first should come first, **zero** if they are equal, **positive** otherwise.",
      "The comparator must be **consistent**: it must define a total order (if a < b and b < c then a < c; comparing the same pair always gives the same answer). An inconsistent comparator is undefined behavior; some implementations then read outside the array.",
      "A classic bug is `return *(int *)a - *(int *)b;`. The subtraction **overflows** for values of opposite sign far apart (e.g. `INT_MIN` and `1`), which is undefined behavior and in practice yields the wrong sign. Use `(x > y) - (x < y)` instead.",
      "Despite the name, the algorithm is unspecified and the sort is **not stable** (equal elements may be reordered). glibc uses a merge sort when it can allocate a temporary buffer and falls back to an in-place sort; newer versions use introsort. Sort by a second key if order of equal elements matters.",
    ],
    examples: [
      {
        title: 'Sort structs by two keys',
        code: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct emp { char name[16]; int age; };

static int by_age_then_name(const void *a, const void *b) {
    const struct emp *x = a, *y = b;
    if (x->age != y->age) return (x->age > y->age) - (x->age < y->age);
    return strcmp(x->name, y->name);
}

int main(void) {
    struct emp e[] = {{"Lin", 34}, {"Ana", 28}, {"Bob", 34}, {"Zoe", 19}};
    size_t n = sizeof e / sizeof e[0];
    qsort(e, n, sizeof e[0], by_age_then_name);
    for (size_t i = 0; i < n; i++)
        printf("%-4s %d\n", e[i].name, e[i].age);
    return 0;
}
`,
        output: 'Zoe  19\nAna  28\nBob  34\nLin  34\n',
      },
      {
        title: 'Why a - b is wrong',
        code: C`#include <stdio.h>
#include <stdlib.h>
#include <limits.h>

static int cmp_int(const void *a, const void *b) {
    int x = *(const int *)a, y = *(const int *)b;
    return (x > y) - (x < y);
}

int main(void) {
    int v[] = {5, INT_MIN, -3, INT_MAX, 0};
    qsort(v, 5, sizeof v[0], cmp_int);
    for (int i = 0; i < 5; i++)
        printf("%d\n", v[i]);
    return 0;
}
`,
        output: '-2147483648\n-3\n0\n5\n2147483647\n',
        note: 'With `return x - y;` the comparison of `INT_MAX` and `-3` overflows and the result is not a valid order.',
      },
      {
        title: 'Sort an int array',
        code: C`#include <stdio.h>
#include <stdlib.h>

static int cmp_int(const void *a, const void *b) {
    int x = *(const int *)a, y = *(const int *)b;
    return (x > y) - (x < y);
}

int main(void) {
    int v[] = {42, 7, 19, 3, 25};
    size_t n = sizeof v / sizeof v[0];
    qsort(v, n, sizeof v[0], cmp_int);
    for (size_t i = 0; i < n; i++) printf("%d ", v[i]);
    printf("\n");
    return 0;
}
`,
        output: '3 7 19 25 42 \n',
      },
    ],
    behavior: [
      'Returns nothing; sorts the array in place.',
      'Not stable: the relative order of equal elements is unspecified.',
      'The comparator receives pointers to elements (for an array of `char *`, it gets `char **`).',
      'An inconsistent comparator, or one that modifies the array, is undefined behavior.',
      'Average O(n log n) comparisons; each comparison is an indirect call, so it is slower than a type-specific sort.',
    ],
    mistakes: [
      'Returning `a - b` for ints: overflows for large differences. Use `(x > y) - (x < y)`.',
      'Sorting an array of strings (`char *names[]`) with `strcmp` directly: the comparator gets `char **`. Write `return strcmp(*(char *const *)a, *(char *const *)b);`.',
      'Passing `sizeof(pointer)` or the wrong element size. Use `sizeof arr[0]`.',
    ],
    related: ['fn-bsearch'],
    lessons: ['m6-sort-search', 'm5-funcptr', 'm6-stdlib'],
    aliases: ['sort', 'comparator', 'compare function', 'quicksort'],
  },
  {
    id: 'fn-bsearch', name: 'bsearch', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'void *bsearch(const void *key, const void *base, size_t nmemb, size_t size,\n              int (*compar)(const void *, const void *));',
    summary: 'Binary-searches a sorted array for an element matching key and returns a pointer to it or NULL.',
    explain: [
      "`bsearch` halves the search range at each step, so it needs O(log n) comparisons; 1,000,000 elements take at most 20. The array **must be sorted** by the same order the comparator defines; otherwise the result is meaningless.",
      "The comparator is called as `compar(key, element)`: the **first argument is always the key**, the second points into the array. The key may have a different type than the elements (for example a `const char *` name searched in an array of structs), as long as the comparator handles it.",
      "It returns a pointer to a matching element, or `NULL` if none is found. If several elements match, any one of them may be returned. Subtract `base` from the result to get the index.",
    ],
    examples: [
      {
        title: 'Look up values in a sorted array',
        code: C`#include <stdio.h>
#include <stdlib.h>

static int cmp_int(const void *a, const void *b) {
    int x = *(const int *)a, y = *(const int *)b;
    return (x > y) - (x < y);
}

int main(void) {
    int primes[] = {2, 3, 5, 7, 11, 13, 17, 19, 23, 29};
    size_t n = sizeof primes / sizeof primes[0];
    int keys[] = {13, 15};
    for (int i = 0; i < 2; i++) {
        int *hit = bsearch(&keys[i], primes, n, sizeof primes[0], cmp_int);
        if (hit) printf("%d found at index %td\n", keys[i], hit - primes);
        else printf("%d not found\n", keys[i]);
    }
    return 0;
}
`,
        output: '13 found at index 5\n15 not found\n',
      },
      {
        title: 'Search structs by a string key',
        code: C`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct code { const char *name; int port; };

static int by_name(const void *key, const void *elem) {
    return strcmp(key, ((const struct code *)elem)->name);
}

int main(void) {
    struct code t[] = {{"dns", 53}, {"http", 80}, {"https", 443}, {"ssh", 22}};
    const struct code *c = bsearch("https", t, 4, sizeof t[0], by_name);
    printf("https -> %d\n", c ? c->port : -1);
    return 0;
}
`,
        output: 'https -> 443\n',
        note: 'The key here is a plain string, not a struct; the comparator knows its first argument is the key.',
      },
      {
        title: 'Duplicates: find the whole run',
        code: C`#include <stdio.h>
#include <stdlib.h>

static int cmp_int(const void *a, const void *b) {
    int x = *(const int *)a, y = *(const int *)b;
    return (x > y) - (x < y);
}

int main(void) {
    int vlan[] = {10, 20, 30, 30, 30, 40};
    size_t n = sizeof vlan / sizeof vlan[0];
    int key = 30;
    int *p = bsearch(&key, vlan, n, sizeof vlan[0], cmp_int);
    if (!p) { printf("not found\n"); return 0; }
    int *first = p, *last = p;
    while (first > vlan && first[-1] == key) first--;
    while (last < vlan + n - 1 && last[1] == key) last++;
    printf("%d appears at %d..%d (%d times)\n", key, (int)(first - vlan),
           (int)(last - vlan), (int)(last - first) + 1);
    return 0;
}
`,
        output: '30 appears at 2..4 (3 times)\n',
        note: 'When several elements compare equal, bsearch may return any of them. Step outwards from the hit to find the whole run.',
      },
    ],
    behavior: [
      'Returns a pointer to a matching element or `NULL`.',
      'The array must be sorted in ascending order according to `compar`.',
      'The comparator is always called with the key as its first argument.',
      'With duplicates, which matching element is returned is unspecified.',
    ],
    mistakes: [
      'Searching an unsorted array. Sort it with `qsort` using the same order first.',
      'Writing the comparator as if both arguments were array elements when the key is a different type. Treat the first argument as the key.',
    ],
    related: ['fn-qsort'],
    lessons: ['m6-sort-search', 'm5-funcptr', 'm7-complexity'],
    aliases: ['binary search', 'lookup', 'search sorted array'],
  },
  {
    id: 'fn-exit', name: 'exit', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: '_Noreturn void exit(int status);\n_Noreturn void _Exit(int status);',
    summary: 'Terminates the program normally: runs atexit handlers, flushes and closes stdio streams, then ends the process with a status.',
    explain: [
      "`exit(status)` does, in order: call functions registered with `atexit` (in reverse order of registration), **flush and close all open stdio streams**, remove `tmpfile` files, and finally ask the kernel to end the process with the `exit_group()` system call. The low 8 bits of `status` become the exit code seen by the parent (`$?` in the shell, `WEXITSTATUS` after `wait`).",
      "Returning from `main` is the same as calling `exit` with the return value. `EXIT_SUCCESS` (0) and `EXIT_FAILURE` (1) are the portable status values.",
      "`_Exit(status)` (and POSIX `_exit`) ends the process **immediately**: no `atexit` handlers and **no flushing**, so data still in stdio buffers is lost. It is used in a child after `fork` fails to `exec`, so the child does not flush the parent's copied buffers a second time. The kernel still closes descriptors and frees all memory of the process, so `free` before `exit` is not strictly needed, though it keeps leak checkers quiet.",
    ],
    examples: [
      {
        title: 'exit runs handlers and flushes buffers',
        code: C`#include <stdio.h>
#include <stdlib.h>

static void cleanup(void) {
    printf("cleanup handler ran\n");
}

static void check(int ok) {
    if (!ok) {
        printf("fatal error, exiting\n");
        exit(EXIT_FAILURE);
    }
}

int main(void) {
    if (atexit(cleanup) != 0) return 1;
    printf("starting\n");
    check(1);
    check(0);
    printf("never printed\n");
    return 0;
}
`,
        output: 'starting\nfatal error, exiting\ncleanup handler ran\n',
        note: 'stdout is a pipe here, so all three lines sit in its buffer until `exit` runs the handler and then flushes.',
      },
      {
        title: '_Exit loses buffered output',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    printf("this sits in the stdout buffer\n");
    _Exit(0);
}
`,
        output: '',
        note: 'stdout is a pipe here, so it is fully buffered and the line is never written. On a terminal the newline would have flushed it.',
      },
      {
        title: 'EXIT_SUCCESS and EXIT_FAILURE',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    printf("EXIT_SUCCESS=%d EXIT_FAILURE=%d\n", EXIT_SUCCESS, EXIT_FAILURE);
    int config_ok = 1;
    if (!config_ok)
        exit(EXIT_FAILURE);
    printf("config ok\n");
    exit(EXIT_SUCCESS);
}
`,
        output: 'EXIT_SUCCESS=0 EXIT_FAILURE=1\nconfig ok\n',
        note: 'The shell sees the status in `$?`. The values 0 and 1 are glibc on x86-64 Linux; use the macros rather than the numbers.',
      },
    ],
    behavior: [
      'Never returns.',
      'Order: `atexit` handlers (reverse order), flush and close streams, then `exit_group()`.',
      'Only `status & 0xFF` reaches the parent; `exit(256)` looks like success.',
      'Calling `exit` from an `atexit` handler, or from multiple threads at once, is undefined behavior.',
      '`_Exit` skips handlers and buffer flushing.',
    ],
    mistakes: [
      'Calling `exit` in a child process after `fork` when the parent had unflushed output, printing it twice. Use `_exit` in the child, or flush before `fork`.',
      'Returning `-1` or large values as exit status; they wrap modulo 256. Use `EXIT_FAILURE` or small positive codes.',
    ],
    related: ['fn-atexit', 'fn-fflush', 'fn-fclose', 'fn-perror'],
    lessons: ['m6-stdlib', 'm9-fork', 'm8-process'],
    aliases: ['_Exit', '_exit', 'quit', 'terminate', 'EXIT_SUCCESS', 'EXIT_FAILURE', 'exit status'],
  },
  {
    id: 'fn-atexit', name: 'atexit', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'int atexit(void (*func)(void));',
    summary: 'Registers a function to be called when the program exits normally.',
    explain: [
      "`atexit` stores a function pointer in a list. When the program calls `exit` or returns from `main`, the registered functions are called in **reverse order of registration** (last registered runs first), before stdio buffers are flushed. At least 32 registrations are guaranteed; glibc allows any number.",
      "Handlers do **not** run if the program ends with `_Exit`/`_exit`, `abort`, a fatal signal (e.g. a segfault), or `quick_exit` (which has its own `at_quick_exit` list).",
    ],
    examples: [
      {
        title: 'Handlers run in reverse order',
        code: C`#include <stdio.h>
#include <stdlib.h>

static void first(void)  { printf("registered first, runs last\n"); }
static void second(void) { printf("registered second, runs first\n"); }

int main(void) {
    if (atexit(first) != 0 || atexit(second) != 0) {
        fprintf(stderr, "atexit failed\n");
        return 1;
    }
    printf("main returns\n");
    return 0;
}
`,
        output: 'main returns\nregistered second, runs first\nregistered first, runs last\n',
      },
      {
        title: 'Print a summary however the program ends',
        code: C`#include <stdio.h>
#include <stdlib.h>

static int processed, errors;

static void summary(void) {
    printf("summary: %d processed, %d errors\n", processed, errors);
}

int main(void) {
    if (atexit(summary) != 0) return 1;
    int input[] = {4, 8, -1, 15};
    for (int i = 0; i < 4; i++) {
        if (input[i] < 0) { errors++; printf("bad record, giving up\n"); exit(EXIT_FAILURE); }
        processed++;
    }
    return 0;
}
`,
        output: 'bad record, giving up\nsummary: 2 processed, 1 errors\n',
        note: 'The handler runs whether main returns or exit is called deep inside the program, so the summary is never forgotten.',
      },
      {
        title: '_Exit and crashes skip the handlers',
        code: C`#include <stdio.h>
#include <stdlib.h>

static void bye(void) { printf("handler ran\n"); }

int main(void) {
    if (atexit(bye) != 0) return 1;
    printf("calling _Exit\n");
    fflush(stdout);
    _Exit(0);
}
`,
        output: 'calling _Exit\n',
        note: 'Only `exit` and returning from main run atexit handlers. `_Exit`, `abort` and signals end the process without them.',
      },
    ],
    behavior: [
      'Returns 0 on success, nonzero if the function could not be registered.',
      'Handlers run in reverse order of registration, on `exit` or return from `main` only.',
      'The same function registered twice runs twice.',
      'Handlers may still use stdio; the streams are flushed after the handlers finish.',
    ],
    mistakes: [
      'Relying on `atexit` to save data when the program crashes. Handlers do not run on signals or `abort`; save important state as you go.',
      'Calling `exit` inside a handler, which is undefined behavior. Just return from the handler.',
    ],
    related: ['fn-exit'],
    lessons: ['m6-stdlib'],
    aliases: ['exit handler', 'cleanup', 'at_quick_exit'],
  },
  {
    id: 'fn-abs', name: 'abs', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'int abs(int j);\nlong labs(long j);\nlong long llabs(long long j);',
    summary: 'Returns the absolute value of an integer.',
    explain: [
      "`abs(j)` returns `j` if it is non-negative and `-j` otherwise; `labs` and `llabs` do the same for `long` and `long long`. For floating-point values use `fabs` from `<math.h>`.",
      "There is one value whose absolute value cannot be represented: in two's complement, `INT_MIN` is -2147483648 but `INT_MAX` is only 2147483647. `abs(INT_MIN)` is therefore **undefined behavior**; on x86-64 it typically returns `INT_MIN` itself, a negative number.",
      "Calling `abs` with a `long` silently truncates it to `int` first. gcc warns about this with `-Wall` (`-Wabsolute-value`), but only when it can see the types.",
    ],
    examples: [
      {
        title: 'abs, labs and distances',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int a = -7, b = 12;
    long big = -5000000000L;
    printf("abs(%d) = %d\n", a, abs(a));
    printf("distance between %d and %d = %d\n", a, b, abs(a - b));
    printf("labs(%ld) = %ld\n", big, labs(big));
    return 0;
}
`,
        output: 'abs(-7) = 7\ndistance between -7 and 12 = 19\nlabs(-5000000000) = 5000000000\n',
      },
      {
        title: 'Flag readings far from the target',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int target = 1500;
    int mtu[] = {1500, 1492, 9000, 1508};
    for (int i = 0; i < 4; i++) {
        int off = abs(mtu[i] - target);
        printf("%5d off by %4d %s\n", mtu[i], off, off > 10 ? "CHECK" : "ok");
    }
    return 0;
}
`,
        output: ' 1500 off by    0 ok\n 1492 off by    8 ok\n 9000 off by 7500 CHECK\n 1508 off by    8 ok\n',
      },
      {
        title: 'abs(INT_MIN) does not fit in an int',
        code: C`#include <stdio.h>
#include <stdlib.h>
#include <limits.h>

int main(void) {
    int vals[] = {-5, INT_MAX, INT_MIN};
    for (int i = 0; i < 3; i++) {
        long long wide = llabs((long long)vals[i]);
        if (vals[i] == INT_MIN)
            printf("%d: abs() would overflow, llabs gives %lld\n", vals[i], wide);
        else
            printf("%d: abs=%d\n", vals[i], abs(vals[i]));
    }
    return 0;
}
`,
        output: '-5: abs=5\n2147483647: abs=2147483647\n-2147483648: abs() would overflow, llabs gives 2147483648\n',
        note: '|INT_MIN| is INT_MAX + 1, so `abs(INT_MIN)` is undefined behavior. Widen to long long first, or check for INT_MIN.',
      },
    ],
    behavior: [
      'Returns |j|.',
      '`abs(INT_MIN)`, `labs(LONG_MIN)`, `llabs(LLONG_MIN)` are undefined behavior.',
      'gcc compiles `abs` to a few instructions (e.g. `neg` + `cmov`), not a function call.',
    ],
    mistakes: [
      'Calling `abs` on a `long` or `double`, which truncates. Use `labs`, `llabs` or `fabs` to match the type.',
      'Assuming `abs(x) >= 0` for every `int`. It fails for `INT_MIN`; check for it or use a wider type.',
    ],
    related: ['fn-rand'],
    lessons: ['m6-stdlib', 'm6-limits'],
    aliases: ['labs', 'llabs', 'absolute value', 'fabs'],
  },
  {
    id: 'fn-rand', name: 'rand', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'int rand(void);\nvoid srand(unsigned int seed);',
    summary: 'rand returns a pseudo-random integer between 0 and RAND_MAX; srand sets the seed that determines the sequence.',
    explain: [
      "`rand` returns values in `[0, RAND_MAX]` (`RAND_MAX` is 2147483647 in glibc). The numbers come from a deterministic algorithm: the **same seed always gives the same sequence**. Without a call to `srand`, the seed is 1, so every run prints the same \"random\" numbers.",
      "Programs usually seed once, at startup, with something that changes, such as `srand((unsigned)time(NULL))`. Seeding again inside a loop with the time restarts the same sequence many times per second.",
      "To get a number in `[0, n)`, `rand() % n` is common but slightly biased when `n` does not divide `RAND_MAX + 1`. `rand` is **not suitable for security** (passwords, tokens, keys): its state can be recovered from outputs. On Linux use `getrandom()` or read `/dev/urandom` for that. `rand` is also not guaranteed to be thread-safe.",
    ],
    examples: [
      {
        title: 'The same seed gives the same sequence',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int a[5], b[5];
    srand(42);
    for (int i = 0; i < 5; i++) a[i] = rand();
    srand(42);
    for (int i = 0; i < 5; i++) b[i] = rand();
    int same = 1;
    for (int i = 0; i < 5; i++)
        if (a[i] != b[i]) same = 0;
    printf("%s\n", same ? "same" : "different");
    return 0;
}
`,
        output: 'same\n',
      },
      {
        title: 'Dice rolls stay in range',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    srand(7);
    int counts[7] = {0}, bad = 0;
    for (int i = 0; i < 6000; i++) {
        int d = rand() % 6 + 1;
        if (d < 1 || d > 6) bad++;
        else counts[d]++;
    }
    int all_seen = 1;
    for (int f = 1; f <= 6; f++)
        if (counts[f] == 0) all_seen = 0;
    printf("out of range: %d, every face seen: %s\n", bad, all_seen ? "yes" : "no");
    return 0;
}
`,
        output: 'out of range: 0, every face seen: yes\n',
      },
      {
        title: 'Shuffle with Fisher-Yates',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int deck[10], seen[10] = {0};
    for (int i = 0; i < 10; i++) deck[i] = i;
    srand(1);
    for (int i = 9; i > 0; i--) {
        int j = rand() % (i + 1);
        int t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    int ok = 1;
    for (int i = 0; i < 10; i++)
        if (seen[deck[i]]++) ok = 0;
    printf("still a permutation of 0..9: %s\n", ok ? "yes" : "no");
    return 0;
}
`,
        output: 'still a permutation of 0..9: yes\n',
        note: 'The order itself depends on the C library\'s generator, so it is not printed; swapping only ever moves values, so the check holds everywhere.',
      },
    ],
    behavior: [
      '`rand` returns an `int` in `[0, RAND_MAX]`; `RAND_MAX` is at least 32767 (2147483647 in glibc).',
      'Without `srand`, the sequence is the same as after `srand(1)`.',
      'The sequence for a given seed is implementation-specific; glibc and other libcs produce different numbers.',
      'Not cryptographically secure and not required to be thread-safe.',
    ],
    mistakes: [
      'Calling `srand(time(NULL))` before every `rand()` call, which repeats the same value within a second. Seed once at program start.',
      'Using `rand` for passwords or tokens. Use `getrandom()` or `/dev/urandom`.',
      'Forgetting to seed and wondering why every run is identical (which is useful for tests, but not for games).',
    ],
    related: ['fn-abs'],
    lessons: ['m6-stdlib'],
    aliases: ['srand', 'random', 'random number', 'RAND_MAX', 'seed'],
  },
  {
    id: 'fn-getenv', name: 'getenv', cat: 'function', group: STDLIB, header: STDLIB,
    syntax: 'char *getenv(const char *name);',
    summary: 'Looks up an environment variable by name and returns its value string, or NULL if it is not set.',
    explain: [
      "Every process receives an **environment**, a list of `NAME=value` strings, from its parent (the shell passes it to `execve`). `getenv(\"HOME\")` searches that list and returns a pointer to the part after `=`, or `NULL` if the variable does not exist.",
      "The returned string belongs to the environment: **do not modify or free it**, and copy it if you need it later, because `setenv`/`putenv` may change or replace it. To set variables use POSIX `setenv(name, value, overwrite)`, which needs `_POSIX_C_SOURCE` when compiling with `-std=c17`. Changes affect only this process and its future children, never the parent shell.",
      "Environment values are input controlled by whoever starts the program; validate them like any other input.",
    ],
    examples: [
      {
        title: 'Read a setting with a default',
        code: C`#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>

static const char *setting(const char *name, const char *fallback) {
    const char *v = getenv(name);
    return (v && *v) ? v : fallback;
}

int main(void) {
    printf("mode: %s\n", setting("B2H_DEMO_MODE", "normal"));
    if (setenv("B2H_DEMO_MODE", "debug", 1) != 0) return 1;
    printf("mode: %s\n", setting("B2H_DEMO_MODE", "normal"));
    return 0;
}
`,
        output: 'mode: normal\nmode: debug\n',
      },
      {
        title: 'A variable that is not set',
        code: C`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    const char *v = getenv("B2H_NO_SUCH_VARIABLE");
    if (v == NULL)
        printf("not set\n");
    else
        printf("value: %s\n", v);
    return 0;
}
`,
        output: 'not set\n',
        note: 'getenv returns NULL for a missing variable; check before using the pointer.',
      },
      {
        title: 'Unset, empty and set are different',
        code: C`#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>

static void show(const char *name) {
    const char *v = getenv(name);
    printf("%s\n", v == NULL ? "NULL (unset)" : *v ? v : "\"\" (empty)");
}

int main(void) {
    const char *k = "B2H_DEMO_LEVEL";
    if (unsetenv(k) != 0) return 1;
    show(k);
    if (setenv(k, "", 1) != 0) return 1;
    show(k);
    if (setenv(k, "3", 1) != 0) return 1;
    show(k);
    return 0;
}
`,
        output: 'NULL (unset)\n"" (empty)\n3\n',
        note: '`LEVEL=` in the shell sets an empty value, which is not the same as no variable. The pointer from getenv may be invalidated by a later setenv, so copy the string if you need it for long.',
      },
    ],
    behavior: [
      'Returns a pointer into the environment, or `NULL` if `name` is not set.',
      'The string must not be modified; it may be overwritten by later `setenv`/`putenv`/`unsetenv` calls.',
      'An empty value (`NAME=`) returns `""`, which is different from `NULL`.',
      'Not thread-safe with concurrent `setenv` calls.',
    ],
    mistakes: [
      'Using the result without checking for `NULL`, e.g. `strlen(getenv("HOME"))`. Check first and use a default.',
      'Keeping the pointer after calling `setenv` on the same variable. Copy the value (`strdup` or into your own buffer) if you need it to last.',
    ],
    related: ['fn-exit'],
    lessons: ['m6-stdlib', 'm8-process'],
    aliases: ['environment variable', 'setenv', 'env', 'PATH', 'HOME'],
  },
];
