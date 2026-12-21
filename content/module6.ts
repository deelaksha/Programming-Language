import { Lesson } from '../lib/lesson-types';

// Module 6: the C standard library, header by header, then from-scratch implementations and
// traces of printf and malloc down to their system calls.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 6, status: 'ready' });

export const module6: Lesson[] = [
  L({
    id: 'm6-stdio', title: 'stdio.h: streams, formatted I/O and files', level: 'beginner',
    summary: 'FILE streams, printf/snprintf/scanf/fgets/fgetc and their exact return values, buffering, and the classic misuses (gets, unchecked scanf, char c = getchar()).',
    prerequisites: ['m3-printf', 'm3-strings'],
    intro: [
      '`<stdio.h>` is the **standard input/output** header. It gives every C program three ready-made **streams**: `stdin` (keyboard or whatever was piped in), `stdout` (normal output) and `stderr` (error messages). A stream is a `FILE *`: a pointer to a structure the C library keeps for you, holding a **file descriptor** (the kernel\'s number for the open file), a **buffer**, and error/end-of-file flags. You open more streams with `fopen(path, mode)` and close them with `fclose`.',
      'Most functions come in families. **Formatted output**: `printf` (to stdout), `fprintf` (to any stream), `snprintf` (into a char array). **Formatted input**: `scanf`, `fscanf`, `sscanf` (from a string). **Line and character I/O**: `fgets`, `fputs`, `puts`, `fgetc`, `getchar`, `putchar`. **Binary I/O**: `fread`, `fwrite`. Every one of them reports success or failure through its **return value**, and reading that value is the difference between robust and fragile code.',
      'The contracts worth memorising: `printf` returns the number of characters written (negative on error). `snprintf(buf, size, ...)` writes at most `size` bytes including the terminating `\'\\0\'`, and returns the length it **wanted** to write, so a result `>= size` means truncation. `scanf` returns how many items it **assigned**, or `EOF` if input ended before the first conversion. `fgets(buf, n, f)` reads at most n − 1 characters, **keeps the newline**, always terminates, and returns NULL at end of file or on error. `fgetc`/`getchar` return an **int**: a byte value 0–255, or `EOF` (a negative value, −1 in glibc).',
      'Output is **buffered**: `printf` usually copies bytes into a buffer in your process, and the library hands them to the kernel with the `write()` system call later. Under glibc, stdout is **line buffered** when it is a terminal (flushed at each `\\n`), **fully buffered** when it is a file or pipe (flushed when the buffer fills, on `fflush`, or at `exit`), and stderr is **unbuffered**. That is why output can appear "late" or in a surprising order when you redirect a program to a file.',
      'Two functions are traps. `gets` read a line with no size limit, so any long line overflowed the buffer; it was **removed from the language in C11**: use `fgets`. And `scanf("%s", buf)` has the same problem unless you give a width, as in `%31s` for a 32-byte buffer. This lesson\'s program exercises each contract; the lab takes a format string apart so you can see exactly how printf reads it.',
    ],
    terms: [
      { term: 'Stream (FILE *)', meaning: 'The C library\'s handle for an open file or device: a descriptor, a buffer, a position and error/EOF flags.' },
      { term: 'stdin / stdout / stderr', meaning: 'The three streams open when main starts, on file descriptors 0, 1 and 2.' },
      { term: 'File descriptor', meaning: 'A small integer the kernel uses to identify an open file in a process. Streams are built on top of descriptors.' },
      { term: 'Buffer', meaning: 'Memory inside the C library where output collects (or input is read ahead) so the program makes fewer system calls.' },
      { term: 'Flush', meaning: 'Hand the buffered bytes to the kernel with write(). fflush(f) does it explicitly; fclose and exit do it automatically.' },
      { term: 'Line / full / no buffering', meaning: 'Flush at each newline / only when the buffer is full (or on fflush/exit) / write immediately.' },
      { term: 'Format string', meaning: 'The first argument of printf/scanf: literal text plus conversion specifications such as %d, %-8s, %.2f.' },
      { term: 'Conversion specification', meaning: 'A % directive: optional flags, width, precision and length modifier, then a conversion letter (d, u, x, s, f, ...).' },
      { term: 'EOF', meaning: 'A negative int macro returned by input functions at end of file or on error. Not a character that is stored in a file.' },
      { term: 'errno', meaning: 'An int set by library functions when they fail, describing why. Only meaningful right after a failure.' },
    ],
    lab: { id: 'm6-printf', props: { fmt: 'port %-6s|%5d|%#x|%.3s|%%', args: '"eth0", 42, 255, "abcdef"' }, caption: 'Type a format string and its arguments. The lab splits the format into literal text and conversion specifications, shows the flags, width, precision, length modifier and conversion of each, then steps through printf\'s work: copy literal bytes, fetch the next argument, format it, pad it. A specification whose argument has the wrong type is flagged as undefined behaviour.' },
    program: { realOnly: true, note: 'Runs for real (gcc + glibc). Check each printed return value against the contracts in the intro: printf\'s count includes the newline, snprintf reports 10 even though only 7 characters fit, sscanf reports how many items it assigned. In the sandbox the program\'s stdout goes to a file, so the System calls tab shows the output leaving in a single write() at exit: full buffering.', code: `#include <stdio.h>
#include <errno.h>
#include <string.h>

// snprintf never writes more than size bytes, always ends with '\\0'
// (when size > 0), and returns the length it WANTED to write.
int make_name(char *buf, size_t size, int port) {
    return snprintf(buf, size, "Ethernet%d", port);
}

int main(void) {
    // 1. printf returns the number of characters it produced
    int n = printf("port %d is %s\\n", 7, "up");
    printf("that printf produced %d characters\\n", n);

    // 2. snprintf into a buffer that is too small: truncated, still terminated
    char small[8];
    int want = make_name(small, sizeof small, 12);
    printf("snprintf wanted %d chars, buffer holds \\"%s\\"\\n", want, small);

    // 3. fopen returns NULL on failure and sets errno
    FILE *bad = fopen("/no/such/dir/x.txt", "r");
    if (bad == NULL) {
        printf("fopen failed: errno %d (%s)\\n", errno, strerror(errno));
    }

    // 4. write a file, then read it back line by line with fgets
    FILE *f = fopen("/tmp/m6_stdio.txt", "w");
    if (f == NULL) { perror("fopen"); return 1; }
    fprintf(f, "vlan 10\\nvlan 20 extra\\n");
    fclose(f);                         // flushes the buffer and closes the fd

    f = fopen("/tmp/m6_stdio.txt", "r");
    if (f == NULL) { perror("fopen"); return 1; }
    char line[32];
    while (fgets(line, sizeof line, f) != NULL) {   // keeps the '\\n'
        int id = 0;
        char word[8];
        int got = sscanf(line, "vlan %d %7s", &id, word);
        printf("line=\\"%.*s\\" sscanf matched %d item(s), id=%d\\n",
               (int)strcspn(line, "\\n"), line, got, id);
    }
    if (feof(f)) printf("stopped because of end-of-file\\n");
    fclose(f);
    remove("/tmp/m6_stdio.txt");
    return 0;
}
` },
    internals: [
      'A `FILE` in glibc is `struct _IO_FILE`: it holds the descriptor (`_fileno`), pointers delimiting the buffer (`_IO_buf_base`, `_IO_buf_end`) and the current read/write positions inside it, plus flag bits for EOF and error. `printf` formats into that buffer; only when a flush is due does glibc call `write(fd, buf, n)`. The buffer is allocated lazily on first use. With strace on this machine (glibc 2.39) you can see the first output to stdout preceded by an `fstat(1, ...)` call: glibc checks what fd 1 is to choose the buffering mode and size.',
      'The C standard only says that stderr is not fully buffered and that stdin/stdout are fully buffered exactly when they do not refer to an interactive device. The concrete choices (line buffering on terminals, buffer size from the file\'s block size, `BUFSIZ` = 8192 in glibc\'s stdio.h) are glibc\'s. `setvbuf(stream, buf, mode, size)` overrides them; it must be called before any other operation on the stream.',
      'Return values tell you what happened. `scanf("%d %d", &a, &b)` can return 2 (both assigned), 1 (the second did not match: b is untouched), 0 (first did not match) or EOF (input ended before anything was converted). Code that ignores this uses stale or uninitialized values. After a loop ends, `feof(f)` and `ferror(f)` tell you whether it was end of file or a read error; they are not meant to control the loop beforehand, because the EOF flag is only set after a read has already failed.',
      'Why `fgetc` returns int: it must be able to return all 256 byte values **and** a distinct EOF. If you store the result in a `char`, the byte 0xFF and EOF become indistinguishable on platforms where char is signed (x86-64 Linux): (char)0xFF is −1, which compares equal to EOF. Where char is unsigned (for example ARM64 Linux), the comparison `c != EOF` is then always true and the loop never ends. Either way the bug is in the type.',
      '`fopen` returns NULL on failure. POSIX (not ISO C) requires it to set errno, so on Linux `strerror(errno)` or `perror` explains why: "No such file or directory" is errno 2, ENOENT. errno is only meaningful immediately after a call that reported failure; a successful call may leave any value in it.',
      'Formatted output has its own undefined behaviour: the arguments after the format string are not type-checked by the language (they travel through `...`, see m6-stdarg later in this module). `printf("%d", 3.5)` or `printf("%s", 42)` is undefined. gcc\'s `-Wformat` (part of -Wall) checks literal format strings at compile time, which is a good reason never to pass user text as the format: use `printf("%s", text)`, not `printf(text)`.',
    ],
    experiments: [
      'In the lab, change `%5d` to `%-5d` and then to `%05d`. Watch which flag changes the padding side and which changes the padding character.',
      'In the program, change the buffer `small` to 16 bytes. snprintf now returns 10 and the whole "Ethernet12" fits: return value < size means no truncation.',
      'Change the first data line to `vlan ten` and predict what sscanf returns (0: the %d did not match) and what id prints (0, the value it was initialized with).',
      'Add `fprintf(stderr, "to stderr\\n");` between two printf calls and run the program in the sandbox. Compare the order of output with the System calls tab: stderr is written immediately, stdout at exit.',
    ],
    debug: {
      brief: 'This program writes a 5-byte file and counts its bytes with fgetc. It reports 2 bytes. Why does it stop early, and what would happen on a platform where char is unsigned?',
      realOnly: true,
      code: `#include <stdio.h>

int main(void) {
    // A 5-byte binary file: 'a' 'b' 0xFF 'c' 'd'
    FILE *f = fopen("/tmp/m6_bytes.bin", "wb");
    if (f == NULL) { perror("fopen"); return 1; }
    fputs("ab\\xff" "cd", f);
    fclose(f);

    f = fopen("/tmp/m6_bytes.bin", "rb");
    if (f == NULL) { perror("fopen"); return 1; }
    char c;                       // BUG?
    int count = 0;
    while ((c = fgetc(f)) != EOF) {
        count++;
    }
    printf("read %d bytes\\n", count);
    fclose(f);
    remove("/tmp/m6_bytes.bin");
    return 0;
}
`,
      hint: 'What type does fgetc return, and what happens to the byte 0xFF when it is stored in c?',
      rootCause: 'fgetc returns an int: 0xFF arrives as 255. Storing it in a char (signed on x86-64) turns it into −1, and the comparison with EOF (−1) is true, so the loop stops after "ab". With an unsigned char the converted EOF would become 255, never equal to EOF, and the loop would never end.',
      fix: 'Declare `int c;`. Compare the int with EOF first, and only then treat it as a byte: `while ((c = fgetc(f)) != EOF) { ... (unsigned char)c ... }`. The fixed program reports 5 bytes.',
    },
    quiz: [
      { q: 'What does this print?', code: `char b[6];
int n = snprintf(b, sizeof b, "%d", 1234567);
printf("%d %s\\n", n, b);`, options: ['7 1234567', '7 12345', '5 12345', '6 123456'], answer: 1, explain: 'snprintf writes at most 6 bytes including the terminator, so b holds "12345", and returns the 7 characters it wanted to write. n >= sizeof b signals truncation.' },
      { q: 'Input is "42 abc". What does `int r = scanf("%d %d", &a, &b);` store in r?', options: ['2', '1', '0', 'EOF'], answer: 1, explain: 'The first %d assigns 42; the second fails to match "abc", so scanf stops. One item was assigned. b keeps its old value and "abc" stays unread in the input.' },
      { q: 'A program does `printf("working...");` and then runs a long loop. Its stdout is redirected to a file and it is killed by a signal during the loop. What is in the file?', options: ['working...', 'Nothing: the text was still in the stdio buffer', 'working... and a newline', 'Undefined: the file is corrupted'], answer: 1, explain: 'Writing to a file makes stdout fully buffered. The text sits in the process\'s buffer until a flush; a kill by a signal skips exit\'s flushing, so it never reaches write(). On a terminal it would not have appeared either: there is no newline.' },
      { q: 'Why was gets() removed in C11?', options: ['It was slow', 'It cannot be told the buffer size, so any long input line overflows the buffer', 'It did not return the newline', 'It only worked on stdin'], answer: 1, explain: 'gets(buf) has no size parameter, so it is impossible to use safely. fgets(buf, sizeof buf, stdin) takes the size.' },
    ],
    practical: { task: 'In the program, snprintf is given an 8-byte buffer for "Ethernet12". What value does it return?', accept: ['10'], hint: 'Count the characters it wanted to write, without the terminator.', explain: '"Ethernet12" is 10 characters. snprintf returns 10 even though only "Etherne" (7 characters plus \'\\0\') fits in 8 bytes.' },
    revisitedIn: ['m6-stdarg', 'm6-impl-atoi', 'm6-trace-printf'],
  }),

  L({
    id: 'm6-format', title: 'printf and scanf format specifiers: the complete reference',
    summary: 'Every printf and scanf conversion, flag, width and precision form and length modifier, and how glibc carries them out: va_arg and the x86-64 registers, digit generation, exact rounding of floating values, %a, %n, and scanf\'s one-character pushback.',
    prerequisites: ['m6-stdio'],
    intro: [
      'A **conversion specification** is everything from a `%` to its conversion letter. Its parts always come in this order: `%[n$][flags][width][.precision][length]conversion`. Only the `%` and the conversion are required. `%-08.3lf` reads as: flags `-` and `0`, width 8, precision 3, length modifier `l`, conversion `f`. Each part changes one stage of the work, and printf has no other information: it does not know the types of its arguments, only what the format claims they are.',
      '**Conversions** (the letter) say what to print. `d`/`i` print a signed int in decimal. `u`, `o`, `x`, `X` print an unsigned int in decimal, octal and hexadecimal. `c` prints one character, `s` a string up to its `\'\\0\'`. `p` prints an address. `f`/`F` print a double in decimal with 6 digits after the point by default. `e`/`E` use scientific notation `d.dddddde±dd`. `g`/`G` choose between the two. `a`/`A` print the exact binary value in hexadecimal. `n` prints nothing and stores the count of characters printed so far. `%%` prints a percent sign.',
      '**Flags** come right after the `%`, in any order. `-` left-justifies within the width. `+` always prints a sign. A **space** puts a space where a `+` would go. `#` selects the alternate form: a `0` prefix for `%o`, `0x` for `%x`, a decimal point that is always printed for `%f`/`%e`, and trailing zeros that are kept for `%g`. `0` pads with zeros instead of spaces. That is ignored together with `-`, and also for an integer conversion that has a precision.',
      'The **width** is a minimum number of characters. Shorter output is padded; longer output is **never** cut. The **precision** means something different for each conversion: the minimum number of digits for integers (`%.3d` prints `007`), the digits after the point for `%f`/`%e`, the significant digits for `%g`, and the maximum number of bytes for `%s` (`%.3s`). Either can be `*`: the value then comes from an `int` argument placed before the value itself. A negative `*` width means `-`, and a negative `*` precision means none.',
      'The **length modifier** names the size of the argument. `hh` is char, `h` short, `l` long, `ll` long long, `j` intmax_t, `z` size_t, `t` ptrdiff_t, and `L` long double. Getting it wrong is undefined behaviour, not a formatting choice: `%d` with a `long`, `%ld` with an `int`, `%f` with an `int` and `%d` with a `double` all make printf read the wrong bytes, or even the wrong register. Use `%zu` for `sizeof` and `strlen`, and the `<inttypes.h>` macros for fixed-width types: `printf("%" PRIu64 "\\n", x)`.',
      '**scanf** reads the same notation the other way round, with different rules. Every argument is a **pointer**. `%f` stores a float and `%lf` a double. Conversions skip leading whitespace except `%c`, `%[` and `%n`. The width is a **maximum**: `%15s` protects a 16-byte array. `%*d` reads a value and discards it. `%[a-z]` reads a set of characters. The return value counts the items **assigned**, or is `EOF` if the input ended first. The lab steps printf and scanf through any format you type. Its reference tab lists every specifier, with outputs computed by the same engine the Simulated playground uses, which is checked against real glibc.',
    ],
    terms: [
      { term: 'Conversion specification', meaning: 'A % directive: %[n$][flags][width][.precision][length]conversion.' },
      { term: 'Flag', meaning: 'One of - + space # 0 right after the %: justification, sign, alternate form, zero padding.' },
      { term: 'Field width', meaning: 'The minimum number of characters a conversion produces; shorter output is padded, longer output is not cut.' },
      { term: 'Precision', meaning: 'After a dot: minimum digits (integers), digits after the point (%f %e), significant digits (%g), maximum bytes (%s).' },
      { term: 'Length modifier', meaning: 'hh h l ll j z t L: the size of the argument the conversion reads.' },
      { term: 'Default argument promotions', meaning: 'What happens to arguments passed through ...: char and short become int, float becomes double.' },
      { term: 'va_list', meaning: 'The cursor a variadic function uses to fetch its arguments one at a time with va_arg, in order, by type.' },
      { term: 'Register save area', meaning: 'Where a variadic function\'s prologue stores the argument registers on x86-64, so va_arg can read them from memory.' },
      { term: 'Ties to even', meaning: 'The rounding rule: a value exactly halfway between two candidates rounds to the one whose last digit is even.' },
      { term: 'Hexadecimal floating constant', meaning: 'A value written as 0x1.8p+1 (1.5 × 2¹): what %a prints, exact because it shows the binary digits.' },
      { term: 'Scanset', meaning: 'scanf\'s %[...] conversion: read the longest run of characters in (or, with ^, not in) a set.' },
      { term: 'Matching failure / input failure', meaning: 'scanf stops because the input does not fit the format / because the input ended. Only the second can return EOF.' },
      { term: 'Format string vulnerability', meaning: 'Passing user text as the format: %x then reads values from the registers and stack, and %n writes to memory.' },
    ],
    lab: { id: 'm6-format', props: {}, caption: 'Four views of one engine. Step through printf: type a format and C-constant arguments, then follow each piece. Literal text is copied; each specification fetches its argument (the table shows the register or stack slot it travels in), applies the length modifier, generates digits by repeated division or rounds the exact stored value, then assembles the sign, prefix, zeros and digits and pads them to the width. Build a specification: switch the parts on and off and watch the output change. Reference: every conversion, flag, width/precision form and length modifier, with examples you can click to step through. Step through scanf: watch the input cursor, the whitespace each directive skips, what each conversion stores, and where a failure stops it.' },
    program: { code: `#include <stdio.h>
#include <inttypes.h>
#include <string.h>

// One interface's counters, printed and parsed with every family of conversion.
struct port { char name[12]; unsigned char mac[6]; uint64_t rx_bytes; double util; };

int main(void) {
    // 1. integers: width, flags, precision and base
    int vlan = 42, delta = -7;
    printf("[%5d] [%-5d] [%05d] [%+d] [% d]\\n", vlan, vlan, delta, vlan, vlan);
    printf("hex %x %X %#x, octal %o %#o, at least 4 digits %.4d\\n", 255, 255, 255, 8, 8, vlan);

    // 2. the length modifier names the argument's type
    unsigned char hh = 200;
    short h = -2;
    long l = 9000000000L;
    size_t z = sizeof(struct port);
    printf("%hhu %hd %ld %zu\\n", hh, h, l, z);

    // 3. floating point: one rounding of the exact stored value
    double util = 0.6789, price = 2.675;
    printf("%.1f%% %.2f %e %g %g %a\\n", util * 100, price, 12345.678, 0.0001, 1e6, 0.1);

    // 4. strings and characters, with a * width and a .* precision
    const char *ifname = "Ethernet12";
    int w = 12;
    printf("[%-*s] [%.*s] [%c%c]\\n", w, ifname, 3, ifname, 'u', 'p');

    // 5. parsing with sscanf: the return value says how many items were assigned
    struct port p;
    int got = sscanf("Eth1/3 aa:bb:0c:dd:ee:ff 18446744073709551615 0.25",
                     "%11s %hhx:%hhx:%hhx:%hhx:%hhx:%hhx %" SCNu64 " %lf",
                     p.name, &p.mac[0], &p.mac[1], &p.mac[2], &p.mac[3], &p.mac[4], &p.mac[5],
                     &p.rx_bytes, &p.util);
    printf("sscanf assigned %d items: %s %02x:%02x:%02x:%02x:%02x:%02x rx=%" PRIu64 " util=%.0f%%\\n",
           got, p.name, p.mac[0], p.mac[1], p.mac[2], p.mac[3], p.mac[4], p.mac[5], p.rx_bytes, p.util * 100);

    // 6. snprintf never overflows; its return value tells you whether it truncated
    char buf[8];
    int need = snprintf(buf, sizeof buf, "%s:%d", ifname, vlan);
    printf("snprintf needed %d, kept \\"%s\\"%s\\n", need, buf, need >= (int)sizeof buf ? " (truncated)" : "");

    // 7. %n stores how many characters have been printed so far
    int col = 0;
    printf("%s%n is up\\n", ifname, &col);
    printf("%*s^ column %d\\n", col, "", col);
    return 0;
}
`, note: 'Runs in the Simulated mode, whose output matches gcc + glibc line by line. On any printf or sscanf line, the playground\'s printf / scanf view shows the same diagram as the lab, for the real call: each argument, the register it arrived in, and how its characters were made. The fourth output line prints 2.675 as 2.67: the double nearest 2.675 is 2.67499999999999982236431605997495353221893310546875. The %n line stores 10, the length of "Ethernet12", which the next line uses as a width.' },
    internals: [
      '**Parsing.** glibc\'s `vfprintf` makes one pass over the format. It finds the next `%` and copies the literal run before it in one block. It then reads the specification with a table-driven state machine: each character is looked up in a jump table for the current state (flags, width, precision, length, conversion), and the entry jumps to the code that handles it. A format that uses positional arguments (`%2$s`) takes a slower path, because `va_arg` can only move forward. That path first scans the whole format to learn the type of every argument, fetches all of them in order, and only then formats. Mixing numbered and unnumbered conversions is undefined.',
      '**Fetching arguments on x86-64.** The caller puts the first six integer or pointer arguments in rdi, rsi, rdx, rcx, r8 and r9, the first eight doubles in xmm0–xmm7, and the rest on the stack; a `long double` always goes on the stack, 16-byte aligned. Because printf is variadic, the caller also sets `al` to the number of xmm registers used. printf\'s prologue stores the six integer registers, and the xmm registers if `al` is not 0, into a **register save area**. `va_list` is a structure with `gp_offset`, `fp_offset`, `overflow_arg_area` and `reg_save_area`. `va_arg(ap, int)` reads at `gp_offset` and adds 8; once all six are used, it reads `overflow_arg_area` and advances it. `va_arg(ap, double)` uses `fp_offset` and adds 16. Nothing checks the type. So `printf("%d", 2.5)` reads an integer register the caller never set (the 2.5 is in xmm0), and `printf("%f", 3)` reads xmm0, which holds whatever was there before. The default argument promotions explain two rules: `%f` serves both float and double, because a float arrives as a double, and `%hhd` converts an int that arrived in a full register back to a char.',
      '**Integers.** `_itoa_word` produces digits from the right. It divides by the base, writes the remainder\'s digit (from the table "0123456789abcdef", or its upper-case version) at the end of a buffer, and repeats with the quotient. For base 10 the compiler replaces the division with a multiplication by a reciprocal; for bases 8 and 16 it is a shift and a mask. Then the precision adds leading zeros, `#` adds `0x` (for a non-zero value) or a leading `0`, the sign or space is chosen, and the width decides how many padding characters to write and where: blanks on the left, blanks on the right with `-`, or zeros between the sign or prefix and the digits with `0`. The lab\'s division table is that loop, step by step.',
      '**Floating point.** A double holds an exact binary fraction, m × 2ᵉ. `__printf_fp` converts that exact value to decimal using multi-precision integer arithmetic (the low-level `mpn` functions from GMP), with no floating-point arithmetic, so every digit it produces is exact. It then rounds once, at the requested precision, using the current rounding mode: to nearest, ties to even. That is why `%.2f` of 2.675 gives 2.67 (the value stored is slightly below 2.675), why `%.0f` gives 0 for 0.5 and 2 for 1.5 and 2.5, and why printf never shows "accumulated" error that is not in the stored value. `%e` finds the decimal exponent of the leading digit. `%g` with precision P and that exponent X uses `%f` style when P > X ≥ −4 and `%e` style otherwise, then removes trailing zeros unless `#` is given. `%a` (`__printf_fphex`) prints the significand\'s bits 4 at a time with no decimal conversion at all, so it is the one floating format that is always exact and reads back unchanged with `strtod`. For an x87 `long double`, glibc shows the 64-bit significand as one leading hex digit and 15 more: `printf("%La", 1.0L)` prints `0x8p-3`.',
      '**Output and %n.** All of this text goes into the stream\'s buffer (see stdio.h earlier in this module). `sprintf` and `snprintf` use a stream whose buffer is your array: `snprintf` stops storing at size − 1 bytes, adds the `\'\\0\'`, and keeps counting, so it can return the length it needed. printf returns the number of bytes it produced. `%n` writes the running count through an `int *` (or `signed char *`, `long *`, …, given by its length modifier). Together with `%x`, which reads the next argument slot even when the caller passed nothing, that is the **format string vulnerability**. In `printf(user_text)`, an attacker can read the stack with `%x` and write memory with `%n`. Never pass outside text as the format: write `printf("%s", user_text)`. gcc\'s `-Wformat-security` warns about non-literal formats, and with `-D_FORTIFY_SOURCE=2` glibc aborts on `%n` in a writable format.',
      '**scanf.** `__vfscanf_internal` reads one character at a time from the stream and can push back exactly **one** (`ungetc`). When an item turns out to be invalid partway through, the characters already read are gone. With input "1e+x", `%lf` consumes "1e+", sees "x", and pushes back only the "x". glibc then converts the valid prefix "1" and reports success, while ISO C calls this a matching failure; "0x" with no hex digit after it reads as 0 the same way. Numbers are converted by the same code as `strtol`/`strtod`, with their overflow rule (saturate to LONG_MAX and set ERANGE). The result is then stored with the size the length modifier names, so `%d` on "99999999999" stores its low 32 bits: out-of-range input is undefined behaviour. Every conversion except `%c`, `%[` and `%n` first skips whitespace (`isspace`), and a whitespace character in the format skips any amount. The return value counts assignments. It is how you know which variables were actually written.',
      '**Compile-time checking.** gcc\'s `-Wformat` (part of `-Wall`) parses a **literal** format string at compile time with these same rules and checks each argument\'s type against it. Your own wrappers get the same check with `__attribute__((format(printf, 1, 2)))` on a function like `void log_msg(const char *fmt, ...)`. When the format is not a literal, no check is possible: one more reason to keep formats as string literals.',
    ],
    experiments: [
      'In the lab, open "Build a specification". Choose conversion f, precision 2, and try the values 2.675, 2.625 and 2.635. Before each one, predict the result from the exact stored value the diagram prints, then check which rounding case it was: below, above, or exactly half.',
      'Step through the preset "a mistake" (%d with 2.5). Open the table of how the arguments reach printf: the 2.5 is in xmm0, but %d reads the integer register rsi. Then change %d to %f.',
      'In "Step through scanf", run the preset labelled %c vs " %c". Change the format to "%d %c" and watch the space in the format skip the blank before x.',
      'In the program, change %11s to %3s and predict what sscanf returns and what p.name holds. (The rest of "Eth1/3" no longer matches the space that follows %3s.)',
      'In the program, make buf 16 bytes. snprintf still returns 13, which is now less than the size, so nothing was truncated.',
      'In the playground, run a program that calls scanf("%d %d", &a, &b) and type "12 abc" in the stdin box. The printf / scanf view shows the matching failure and the unread "abc"; check scanf\'s return value.',
    ],
    debug: {
      brief: 'This program should read a body temperature. sscanf reports 1 item read, yet it prints 0.0. Why?',
      code: `#include <stdio.h>

int main(void) {
    double celsius = 0;
    int n = sscanf("36.6", "%f", &celsius);   // BUG?
    printf("read %d item: %.1f degrees\\n", n, celsius);
    return 0;
}
`,
      hint: 'What does %f store in scanf, and what is celsius?',
      rootCause: 'In scanf, %f stores a float (4 bytes), and %lf stores a double. sscanf wrote the float 36.6 (bytes 66 66 12 42) into the low 4 bytes of the 8-byte double. The high 4 bytes stayed 0, so the double holds the bit pattern 0x0000000042126666, a tiny subnormal number about 5.5 × 10⁻³¹⁵, which %.1f prints as 0.0. The return value 1 is correct: one item was converted and stored.',
      fix: 'Use %lf for a double in scanf: sscanf("36.6", "%lf", &celsius). In printf, %f and %lf both mean double, because a float argument is promoted to double; in scanf they differ, because scanf receives pointers, and pointers are not promoted.',
    },
    quiz: [
      { q: 'What does this print?', code: 'printf("[%-6.2f]", 3.14159);', options: ['[3.14  ]', '[  3.14]', '[3.1415]', '[3.14]'], answer: 0, explain: 'Precision .2 rounds to 3.14 (4 characters); width 6 pads to 6; the - flag puts the 2 spaces on the right.' },
      { q: 'What does this print?', code: 'printf("%.0f %.0f %.0f", 0.5, 1.5, 2.5);', options: ['1 2 3', '0 2 2', '0 1 2', '1 2 2'], answer: 1, explain: 'All three are exactly halfway, and exactly representable. Ties go to the even neighbour: 0.5 → 0, 1.5 → 2, 2.5 → 2.' },
      { q: 'What does this print?', code: 'printf("[%5.3d]", 7);', options: ['[    7]', '[00007]', '[  007]', '[007  ]'], answer: 2, explain: 'The precision .3 asks for at least 3 digits (007); the width 5 pads that with 2 spaces on the left.' },
      { q: 'Why does printf("%.2f", 2.675) print 2.67?', options: ['printf truncates instead of rounding', 'The double nearest 2.675 is 2.67499999999999982236…, which rounds to 2.67', 'Ties round to even, and 2.675 is a tie', 'A float is used internally'], answer: 1, explain: '2.675 has no exact binary representation. The stored value is slightly below it, so it is not a tie: it is below half, and printf rounds the exact stored value correctly, down.' },
      { q: 'The input is "5 x". What does `char c; int n; sscanf(input, "%d%c", &n, &c);` store in c?', options: ["'x'", "' ' (the space)", "'5'", 'Nothing: it returns 1'], answer: 1, explain: '%c is the one conversion (with %[ and %n) that does not skip whitespace, so it reads the space after the 5. Write " %c" to skip it.' },
      { q: 'What does printf("%x %u", -1, -1) print on x86-64?', options: ['-1 -1', 'ffffffff 4294967295', 'ffffffffffffffff 18446744073709551615', 'undefined: it may crash'], answer: 1, explain: 'An int -1 is passed; %x and %u read it as an unsigned int with the same 32 bits, all ones. (The standard only guarantees this for values representable in both types; every mainstream ABI does it.)' },
      { q: 'Which call can overflow the 16-byte array name?', options: ['scanf("%15s", name)', 'snprintf(name, sizeof name, "%s", s)', 'scanf("%s", name)', 'fgets(name, sizeof name, stdin)'], answer: 2, explain: '%s without a width reads any number of non-space characters. %15s stops after 15, leaving room for the \\0; snprintf and fgets are given the size.' },
    ],
    practical: { task: 'What exactly does printf("[%08.3f]", -3.14159) print? Type it with the brackets.', accept: ['[-003.142]'], hint: 'Round to 3 decimals first, then pad to 8 characters with zeros placed after the sign.', explain: 'Rounded to 3 decimals the value is -3.142 (6 characters). Width 8 with the 0 flag adds 2 zeros between the sign and the digits: -003.142.' },
  }),

  L({
    id: 'm6-stdlib', title: 'stdlib.h: conversion, memory, process control and utilities', level: 'beginner',
    summary: 'strtol vs atoi, malloc/calloc/realloc/free and their failure contracts, exit/atexit/abort, getenv, abs/div, rand, and where qsort/bsearch fit.',
    prerequisites: ['m6-stdio'],
    intro: [
      '`<stdlib.h>` is the **general utilities** header: a mixed bag of things almost every program needs. It has **number conversion** (`atoi`, `strtol`, `strtoul`, `strtod`), **dynamic memory** (`malloc`, `calloc`, `realloc`, `free`), **process control** (`exit`, `atexit`, `abort`, `getenv`, `system`), **integer arithmetic** (`abs`, `labs`, `div`), **pseudo-random numbers** (`rand`, `srand`) and **sorting and searching** (`qsort`, `bsearch`, covered later in this module).',
      'Converting text to numbers is where beginners lose the most robustness. `atoi("12abc")` returns 12 and `atoi("abc")` returns 0, and it has **no way to report an error**; on a number too large for int its behaviour is **undefined**. `strtol(s, &end, base)` instead tells you where it stopped (`end`), reports out-of-range values by returning `LONG_MAX`/`LONG_MIN` and setting `errno` to `ERANGE`, and accepts any base from 2 to 36 (0 means "detect from the prefix": `0x` is hex, a leading `0` is octal).',
      'The allocation functions have precise contracts. `malloc(n)` returns a pointer to n bytes of **uninitialized** memory, or NULL. `calloc(count, size)` returns **zeroed** memory for count × size bytes and returns NULL if that multiplication would overflow. `realloc(p, n)` resizes a block, possibly moving it; on failure it returns NULL and **leaves the old block untouched**, so `p = realloc(p, n)` leaks it. `free(p)` releases a block; `free(NULL)` does nothing; freeing anything else twice, or a pointer not obtained from these functions, is undefined behaviour.',
      '`exit(status)` ends the program properly: it calls the functions registered with `atexit` (in reverse order of registration), flushes and closes all stdio streams, and returns the status to the parent process. Returning from main does the same. `abort()` ends it abnormally with the SIGABRT signal and does not run atexit handlers. `EXIT_SUCCESS` and `EXIT_FAILURE` are the portable status values.',
      'The program below tries each contract: strtol with all four outcomes, calloc\'s zeroing, the safe realloc idiom, div, getenv returning NULL, and an atexit handler running after main returns.',
    ],
    terms: [
      { term: 'atoi / strtol', meaning: 'Text to integer. atoi cannot report errors; strtol reports where parsing stopped and range errors.' },
      { term: 'endptr', meaning: 'strtol\'s second argument: it receives a pointer to the first character that was not part of the number.' },
      { term: 'ERANGE', meaning: 'The errno value meaning "result out of range", set by strtol when the number does not fit in a long.' },
      { term: 'malloc / calloc / realloc / free', meaning: 'Allocate uninitialized memory / allocate zeroed memory / resize (maybe move) a block / release a block.' },
      { term: 'atexit', meaning: 'Registers a function to be called by exit(), in reverse order of registration. At least 32 registrations are guaranteed.' },
      { term: 'abort', meaning: 'Ends the process abnormally by raising SIGABRT; atexit handlers do not run.' },
      { term: 'Environment variable', meaning: 'A NAME=value string handed to a process by its parent. getenv("NAME") returns the value or NULL.' },
      { term: 'div_t', meaning: 'A struct with quot and rem fields, returned by div(a, b).' },
      { term: 'RAND_MAX', meaning: 'The largest value rand() returns: at least 32767 by the standard; 2147483647 in glibc.' },
    ],
    program: { realOnly: true, note: 'Runs for real. Compare strtol\'s return codes with atoi\'s answers for the same strings: "12abc" and "abc" look like valid numbers to atoi. The last line comes from the atexit handler, which runs after main returns.', code: `#include <stdio.h>
#include <stdlib.h>
#include <errno.h>

// Parse a decimal number safely: strtol tells us where it stopped and
// whether the value was out of range. atoi can tell us neither.
int parse_long(const char *s, long *out) {
    char *end;
    errno = 0;                         // strtol only SETS errno on error
    long v = strtol(s, &end, 10);
    if (end == s) return -1;           // no digits at all
    if (errno == ERANGE) return -2;    // too big or too small for long
    if (*end != '\\0') return -3;       // trailing junk
    *out = v;
    return 0;
}

static void bye(void) { printf("atexit handler ran\\n"); }

int main(void) {
    atexit(bye);                        // runs when main returns or exit() is called

    const char *inputs[] = { "4094", "12abc", "abc", "99999999999999999999" };
    for (int i = 0; i < 4; i++) {
        long v = 0;
        int rc = parse_long(inputs[i], &v);
        printf("strtol(\\"%s\\") -> rc %d, value %ld\\n", inputs[i], rc, v);
        if (i < 3)   // atoi on an out-of-range number is undefined behaviour: skip it
            printf("    atoi gives %d (no way to tell success from failure)\\n", atoi(inputs[i]));
    }

    // malloc: uninitialized memory. calloc: zeroed, and checks n*size overflow.
    int *a = calloc(4, sizeof *a);
    if (a == NULL) return 1;
    printf("calloc'd: %d %d %d %d\\n", a[0], a[1], a[2], a[3]);

    // The safe realloc idiom: keep the old pointer until the new one is known good
    int *tmp = realloc(a, 8 * sizeof *a);
    if (tmp == NULL) { free(a); return 1; }
    a = tmp;
    for (int i = 0; i < 8; i++) a[i] = i * i;
    printf("after realloc: a[7] = %d\\n", a[7]);
    free(a);
    a = NULL;                            // free(NULL) is a harmless no-op
    free(a);

    div_t q = div(17, 5);
    printf("div(17, 5) = quotient %d, remainder %d; abs(-3) = %d\\n", q.quot, q.rem, abs(-3));

    const char *home = getenv("M6_NOT_SET");
    printf("getenv returns %s for a missing variable\\n", home ? home : "NULL");
    return 0;                            // same as exit(0): flushes stdio, runs atexit
}
` },
    internals: [
      'strtol skips leading white space, accepts an optional sign, an optional base prefix, then as many digits as are valid in the base. If no digits were found it returns 0 and sets `*end = s` (the start), which is how you detect "no number". It never sets errno to 0 on success, so you must clear errno yourself before the call if you want to test it afterwards, exactly as `parse_long` does.',
      'calloc exists for two reasons: zeroed memory, and an overflow check. `malloc(count * size)` silently wraps around if the product does not fit in size_t, allocating a tiny block; calloc must return NULL instead. In glibc, large calloc requests are served straight from fresh mmap\'d pages that the kernel already zeroed, so calloc can avoid the memset (m6-trace-malloc shows where big blocks come from).',
      '`realloc(p, 0)` is a portability trap: in C17 the behaviour is implementation-defined (it may free p and return NULL, or return a unique pointer) and C23 makes it undefined. Use `free(p)` when you mean free. `realloc(NULL, n)` is exactly `malloc(n)`.',
      'Integer helpers: `abs(INT_MIN)` is undefined because +2147483648 does not fit in int. `div(a, b)` returns quotient and remainder together; since C99 integer division truncates toward zero, so div(−7, 2) is { −3, −1 }.',
      '`rand()` is a pseudo-random generator with unspecified quality, seeded with `srand`; the same seed always gives the same sequence. It is fine for simulations and games, never for keys or tokens: use the operating system\'s generator (for example `getrandom()` on Linux).',
      'Termination paths differ in what they clean up: `return` from main and `exit()` run atexit handlers and flush stdio; `_Exit()` (stdlib.h) and POSIX `_exit()` skip both and end immediately; `abort()` raises SIGABRT. This matters for buffered output: data still in a stdio buffer is lost by `_exit` and `abort`.',
    ],
    experiments: [
      'Add "0x1F" to the inputs (and loop over 5) and call strtol with base 0 instead of 10. What value comes back?',
      'Add a second atexit handler that prints a different message, registered after bye. Which one prints first?',
      'Replace `return 0;` at the end of main with `_Exit(0);` and run it in the sandbox. Does the atexit line still print? (Look at both the output and the System calls tab: is there a write() at the end?)',
      'Replace calloc with malloc and look at the four cells in the Memory tab before printing: they show `?`. Fresh memory from the kernel happens to be zeroed, but memory reused from an earlier free is not, and nothing guarantees either — reading the cells before storing a value is a bug. Add a loop that stores every element, then print.',
    ],
    debug: {
      brief: 'The buffer needs to grow, so the code calls realloc and stores the result back in p. The request is too large and realloc fails. The program then crashes (killed by SIGSEGV). What two things went wrong?',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    size_t n = 4;
    int *p = malloc(n * sizeof *p);
    if (p == NULL) return 1;
    for (size_t i = 0; i < n; i++) p[i] = (int)i + 1;

    // Grow the buffer to a size the allocator cannot provide
    size_t huge = (size_t)-1 / 2;
    p = realloc(p, huge);                 // BUG?
    fprintf(stderr, "realloc returned %p\\n", (void *)p);
    printf("first element: %d\\n", p[0]);
    free(p);
    return 0;
}
`,
      hint: 'What does realloc return when it fails, and what happens to the old block?',
      rootCause: 'On failure realloc returns NULL and does NOT free the old block. Assigning the result straight to p overwrites the only pointer to the old block (a leak, and the data is lost), and the next line dereferences NULL, which is undefined behaviour; on Linux it is killed by SIGSEGV. The stderr line shows `(nil)`, glibc\'s way of printing a null pointer with %p.',
      fix: 'Use a temporary: `int *tmp = realloc(p, huge); if (tmp == NULL) { /* p is still valid: report, free(p) or keep using it */ } else { p = tmp; }`.',
    },
    quiz: [
      { q: 'What do `atoi("abc")` and `atoi("0")` return?', options: ['-1 and 0', '0 and 0', 'Undefined and 0', '0 and -1'], answer: 1, explain: 'Both return 0, which is why atoi cannot tell a parse failure from a real zero. strtol\'s endptr can: for "abc", end == s.' },
      { q: 'strtol("99999999999999999999", &end, 10) on x86-64 Linux returns what?', options: ['0', 'LONG_MAX, with errno set to ERANGE', 'A wrapped-around value', 'Undefined behaviour'], answer: 1, explain: 'The value is out of range for long, so strtol returns LONG_MAX (9223372036854775807) and sets errno = ERANGE. Unlike atoi, strtol\'s behaviour is fully defined.' },
      { q: 'realloc(p, n) fails. What is the state of the block p points to?', options: ['Freed', 'Unchanged and still allocated', 'Truncated to n bytes', 'Undefined'], answer: 1, explain: 'On failure realloc returns NULL and the original block is untouched. That is why you must keep p until you know the call succeeded.' },
      { q: 'A program registers atexit(a) then atexit(b), then calls exit(0). In what order do they run?', options: ['a then b', 'b then a', 'Unspecified', 'Neither: exit skips them'], answer: 1, explain: 'atexit handlers run in reverse order of registration, like a stack.' },
    ],
    practical: { task: 'What does strtol("12abc", &end, 10) return, and what character does end point to? Answer as: value, character (e.g. 7, x).', accept: ['12, a', '12,a', '12 a', "12, 'a'", '12 and a'], hint: 'It converts digits until the first character that is not a decimal digit.', explain: 'It converts "12" and stops at the first non-digit: end points to \'a\'. parse_long in the program rejects this because *end is not \'\\0\'.' },
    revisitedIn: ['m6-sort-search', 'm6-allocator', 'm6-trace-malloc'],
  }),

  L({
    id: 'm6-string', title: 'string.h: str* and mem* functions and their contracts', level: 'beginner',
    summary: 'strlen, strcpy, strncpy, strcat, strcmp, strchr, strstr, strtok and the mem* functions: what each assumes, what it returns, and where each one bites.',
    prerequisites: ['m3-strings', 'm3-arrays'],
    intro: [
      'A C **string** is not a type: it is a char array whose characters are followed by a **null terminator**, the byte `\'\\0\'` (value 0). Every `str*` function in `<string.h>` relies on that terminator to find the end, and none of them knows how big your array is. If the terminator is missing, or the destination is too small, they read or write past the end of the array, which is **undefined behaviour**.',
      'The core functions: `strlen(s)` counts characters before the terminator (it is not `sizeof`). `strcpy(dst, src)` copies src including its terminator; dst must be big enough. `strcat(dst, src)` appends src at dst\'s terminator. `strcmp(a, b)` compares byte by byte and returns **a negative value, zero or a positive value**; only the sign is specified. `strchr(s, c)` and `strstr(s, sub)` return a pointer to the first match or NULL.',
      'The "n" versions take a limit, but they are not simply safe versions. `strncmp(a, b, n)` compares at most n characters, which is what you want. `strncpy(dst, src, n)` writes exactly n bytes: if src is shorter it pads with zeros, and if src has n or more characters **it does not write a terminator at all**. It was designed for fixed-width fields in old file formats, not for safe string copying.',
      'The `mem*` functions work on raw bytes and ignore terminators entirely: `memcpy(dst, src, n)` copies n bytes (the regions must not overlap), `memmove` copies n bytes and handles overlap, `memset(p, value, n)` fills n bytes, `memcmp(a, b, n)` compares n bytes, `memchr` searches. Use them for binary data such as MAC addresses, packet headers and structs.',
      '`strtok(s, delims)` splits a string into tokens, but it **modifies** s (writing `\'\\0\'` over each delimiter) and remembers its position in hidden static state, so it cannot be used on string literals or on two strings at once. POSIX `strtok_r` takes the state as an argument instead. The lab steps the basic functions byte by byte; the program runs all of them for real.',
    ],
    terms: [
      { term: 'Null terminator', meaning: 'The byte \'\\0\' (value 0) that marks the end of a C string.' },
      { term: 'String literal', meaning: 'Text in double quotes in the source. It is a char array with a terminator, stored in read-only memory on Linux; modifying it is undefined.' },
      { term: 'strlen vs sizeof', meaning: 'strlen counts characters up to the terminator at run time; sizeof gives the size in bytes of an array object at compile time.' },
      { term: 'Lexicographic comparison', meaning: 'Dictionary order: compare the first differing character; strcmp compares them as unsigned char values.' },
      { term: 'Padding (strncpy)', meaning: 'When src is shorter than n, strncpy fills the rest of the n bytes with \'\\0\'.' },
      { term: 'Overlap', meaning: 'Two memory regions sharing some bytes. memcpy with overlapping regions is undefined; memmove handles it.' },
      { term: 'Token', meaning: 'A piece of a string between delimiters, as produced by strtok.' },
    ],
    lab: { id: 'm6-strfn', props: { fn: 'strncpy' }, caption: 'Pick a function (strlen, strcpy, strncpy, strcmp) and step it byte by byte. The terminator cell is highlighted. Try strncpy with a source as long as n: no terminator is written. Make the strcpy destination smaller than the source: the writes past its end are marked as undefined behaviour. For strcmp, the result shown is the difference of the first differing bytes as unsigned char; the standard only promises its sign.' },
    program: { realOnly: true, note: 'Runs for real. strncpy fills `four` with \'E\',\'t\',\'h\',\'e\' and no terminator; the next line writes one by hand, keeping "Eth". Watch `cmd` in the Variables tab while strtok runs: the commas become \'\\0\' one by one.', code: `#include <stdio.h>
#include <string.h>

int main(void) {
    char name[16] = "eth";
    printf("strlen=%zu sizeof=%zu\\n", strlen(name), sizeof name);

    strcat(name, "0");                     // append: needs room for "0" and '\\0'
    printf("after strcat: \\"%s\\" (len %zu)\\n", name, strlen(name));

    // strncpy pads with '\\0' if src is short, but does NOT terminate if src is too long
    char four[4];
    strncpy(four, "Ethernet", sizeof four);  // copies 'E','t','h','e' and no '\\0'
    four[sizeof four - 1] = '\\0';             // so terminate it yourself
    printf("strncpy + manual terminator: \\"%s\\"\\n", four);

    // strcmp: only the SIGN of the result is defined
    printf("strcmp(\\"abc\\",\\"abd\\") < 0 ? %d\\n", strcmp("abc", "abd") < 0);
    printf("strcmp(\\"abc\\",\\"abc\\") == 0 ? %d\\n", strcmp("abc", "abc") == 0);
    printf("strncmp(\\"vlan10\\",\\"vlan20\\",4) = %d\\n", strncmp("vlan10", "vlan20", 4));

    // searching
    const char *line = "Ethernet4 is up";
    const char *sp = strchr(line, ' ');
    printf("first space at index %td\\n", sp - line);
    printf("strstr found \\"%s\\"\\n", strstr(line, "up"));
    printf("strstr for \\"down\\" returns %s\\n", strstr(line, "down") ? "a pointer" : "NULL");

    // mem* functions work on bytes and ignore '\\0'
    unsigned char mac[6];
    memset(mac, 0xff, sizeof mac);
    unsigned char bcast[6] = {0xff, 0xff, 0xff, 0xff, 0xff, 0xff};
    printf("memcmp(mac, bcast) == 0 ? %d\\n", memcmp(mac, bcast, 6) == 0);

    // strtok MODIFIES its argument: it writes '\\0' over each delimiter
    char cmd[] = "vlan,10,20";
    for (char *tok = strtok(cmd, ","); tok != NULL; tok = strtok(NULL, ","))
        printf("token \\"%s\\"\\n", tok);
    printf("cmd is now \\"%s\\"\\n", cmd);
    return 0;
}
` },
    internals: [
      'glibc implements these functions in hand-written assembly per CPU family and picks the best version at load time (IFUNC). On x86-64, strlen uses SIMD instructions that test 16, 32 or 64 bytes at a time for a zero byte, reading in aligned blocks so it never crosses into a page it may not touch. The result is the same as the simple loop shown in m6-impl-str, just faster.',
      'strcmp compares bytes as `unsigned char`, so "\\xff" sorts after "a" even where char is signed. Returning the difference of those two bytes is common (glibc on this x86-64 machine returned −23 for "abc" vs "abz") but not guaranteed: other implementations may return −1 and 1, or any other values of the right sign. Always test `< 0`, `== 0`, `> 0`, never `== -1`.',
      'strcat has to find the end of dst first, so building a string with repeated strcat calls is O(n²) ("Schlemiel the painter"). Keeping track of the end yourself, or using `snprintf` with an offset, avoids it. POSIX `stpcpy` returns a pointer to the new terminator for exactly this reason.',
      'Bounded copying in standard C: `snprintf(dst, size, "%s", src)` always terminates and reports truncation through its return value. BSD/glibc 2.38+ also offer `strlcpy`, and C11 Annex K\'s `strcpy_s` is optional and not provided by glibc. Whatever you use, decide what truncation means for your data: a truncated interface name is a different interface name.',
      'gcc knows these functions as builtins. With a constant string it may compute `strlen("abc")` at compile time, and its warnings (-Wstringop-overflow, -Wstringop-truncation in -Wall) catch some misuses when sizes are known, as the debug program shows. They cannot catch sizes that are only known at run time.',
    ],
    experiments: [
      'In the lab, choose strncpy with source "eth0" and n = 4. Step it: four bytes copied, no terminator. Then try n = 6 and watch the padding zeros.',
      'In the lab, run strcmp on "abc" and "abd", then on "abc" and "ab". Which byte decides the second comparison?',
      'In the program, remove the line `four[sizeof four - 1] = \'\\0\';`. gcc may now warn, and printing `four` reads beyond the array: undefined behaviour.',
      'Change the strtok delimiter string to ",0" and predict the tokens before running.',
    ],
    debug: {
      brief: 'The interface name "eth0" is copied into a 4-byte field with strncpy, which looks safe. Printing it shows "eth0UP". gcc also printed a warning. Explain both.',
      realOnly: true,
      code: `#include <stdio.h>
#include <string.h>

struct port {
    char name[4];       // room for 3 characters + '\\0'
    char state[8];
};

int main(void) {
    struct port p;
    strcpy(p.state, "UP");
    strncpy(p.name, "eth0", sizeof p.name);    // "safe" copy?
    printf("name = %s\\n", p.name);
    return 0;
}
`,
      hint: 'How many bytes does strncpy write when strlen(src) equals n, and is one of them \'\\0\'?',
      rootCause: '"eth0" has 4 characters and n is 4, so strncpy writes \'e\',\'t\',\'h\',\'0\' and no terminator. printf("%s") keeps reading past p.name until it finds a zero byte; the next bytes in the struct are p.state, "UP\\0". Reading beyond the array is undefined behaviour: here (gcc, x86-64) it printed eth0UP, but it could print anything or crash. gcc warns: "strncpy output truncated before terminating nul" (-Wstringop-truncation).',
      fix: 'Make the field big enough for the terminator (`char name[8];`), and copy with something that always terminates: `snprintf(p.name, sizeof p.name, "%s", "eth0")`, checking the return value for truncation. If you must use strncpy, write the terminator: `p.name[sizeof p.name - 1] = \'\\0\';`.',
    },
    quiz: [
      { q: 'What does this print?', code: `char s[20] = "vlan";
printf("%zu %zu\\n", strlen(s), sizeof s);`, options: ['4 4', '4 20', '5 20', '20 20'], answer: 1, explain: 'strlen counts the 4 characters before the terminator; sizeof gives the array\'s size, 20 bytes.' },
      { q: 'After `char d[4]; strncpy(d, "abcdef", 4);`, what does d contain?', options: ['"abc" and a terminator', 'a, b, c, d and no terminator', '"abcdef" (overflow)', 'a, b, c, d, \\0'], answer: 1, explain: 'strncpy writes exactly 4 bytes, the first four characters of src. Because src is longer than n, no terminator is written. d is not a string.' },
      { q: 'Which of these is a correct test that s equals "up"?', options: ['s == "up"', 'strcmp(s, "up") == 0', 'strcmp(s, "up") == 1', 'strcmp(s, "up")'], answer: 1, explain: 's == "up" compares addresses. strcmp returns 0 for equal strings, so a bare `if (strcmp(...))` is true when they differ.' },
      { q: 'memcpy(buf + 1, buf, 5) copies within the same array. What does the C standard say?', options: ['It shifts the bytes right by one', 'Undefined behaviour: the regions overlap; use memmove', 'It is fine because memcpy copies backwards', 'It is a compile error'], answer: 1, explain: 'memcpy requires non-overlapping regions. The result depends on how the implementation copies and is not guaranteed. memmove is specified to work as if through a temporary buffer.' },
    ],
    practical: { task: 'char cmd[] = "a,b,c"; after the strtok loop on "," finishes, what does printf("%s", cmd) print?', accept: ['a'], hint: 'strtok wrote \'\\0\' over the first comma.', explain: 'strtok replaced each comma with \'\\0\', so the string starting at cmd now ends after "a".' },
    revisitedIn: ['m6-impl-str', 'm6-impl-mem'],
  }),

  L({
    id: 'm6-stdint', title: 'stdint.h, stddef.h and stdbool.h: types with exact meanings',
    summary: 'Exact-width, least and fast integer types; size_t, ptrdiff_t, NULL and offsetof; bool. Which sizes are guaranteed and which are only typical.',
    prerequisites: ['m3-fixedwidth', 'm3-struct'],
    intro: [
      'C\'s basic types have only **minimum** sizes: int is at least 16 bits, long at least 32. On x86-64 Linux int is 32 bits and long is 64, but on 64-bit Windows long is 32 bits. Code that talks to hardware, files or networks needs exact sizes, so C99 added three small headers that give types precise meanings.',
      '`<stdint.h>` defines **exact-width** integers: `int8_t`, `int16_t`, `int32_t`, `int64_t` and the unsigned `uint8_t` … `uint64_t`. They have exactly that many bits, no padding, and (for the signed ones) two\'s complement representation. It also defines `int_leastN_t` (the smallest type with at least N bits), `int_fastN_t` (the type with at least N bits that is fastest on this platform), `intmax_t`, `intptr_t`/`uintptr_t` (integers that can hold a pointer), and limits such as `INT32_MAX` and `UINT16_MAX`.',
      '`<stddef.h>` defines the types the language itself produces: `size_t` (the unsigned type of `sizeof` and of object sizes), `ptrdiff_t` (the signed type of the difference of two pointers), `NULL` (the null pointer constant), `offsetof(type, member)` (the byte offset of a member inside a struct) and, since C11, `max_align_t`.',
      '`<stdbool.h>` defines `bool`, `true` and `false`. `bool` is a macro for the built-in type `_Bool`, which can hold only 0 and 1: converting **any nonzero value** to bool gives 1. (C23 makes bool, true and false keywords.)',
      'These types are everywhere in systems code: a packet header is a struct of `uint8_t`/`uint16_t`/`uint32_t` fields, buffer lengths are `size_t`, and the Linux kernel\'s `u8`/`u16`/`u32` are the same idea. The program prints the sizes and offsets on x86-64 and shows unsigned wrap-around in a uint8_t.',
    ],
    terms: [
      { term: 'Exact-width type (intN_t)', meaning: 'An integer type with exactly N bits and no padding. Optional in the standard, but provided on every mainstream platform.' },
      { term: 'int_leastN_t / int_fastN_t', meaning: 'The smallest type with at least N bits / the fastest type with at least N bits. Always provided for N = 8, 16, 32, 64.' },
      { term: 'size_t', meaning: 'Unsigned type of sizeof and of sizes of objects. 64 bits on x86-64. Printed with %zu.' },
      { term: 'ptrdiff_t', meaning: 'Signed type of the difference between two pointers into the same array. Printed with %td.' },
      { term: 'intptr_t / uintptr_t', meaning: 'Integer types that can hold a pointer converted to an integer and back. Optional, but present on Linux.' },
      { term: 'offsetof', meaning: 'Macro giving the byte offset of a struct member from the start of the struct, as a size_t.' },
      { term: '_Bool / bool', meaning: 'The boolean type: holds 0 or 1. Any nonzero value converts to 1.' },
      { term: 'Wrap-around (unsigned)', meaning: 'Unsigned arithmetic is done modulo 2^N, so 255 + 1 stored in a uint8_t gives 0. Signed overflow is undefined instead.' },
    ],
    lab: { id: 'signedunsigned', caption: 'The same bits read as unsigned and as signed. Set a width of 8, 16 or 32 bits (the widths of uint8_t/int8_t, uint16_t/int16_t, uint32_t/int32_t) and flip bits: the range table shows the exact limits that stdint.h names INT8_MIN, UINT16_MAX and so on.' },
    program: { realOnly: true, note: 'Runs for real on x86-64. The sizes of the exact-width types are the same everywhere; int_fast16_t (8 bytes in glibc on x86-64) and the size of size_t are platform choices. PRId32 is a macro from <inttypes.h> that expands to the right printf conversion for int32_t.', code: `#include <stdio.h>
#include <stdint.h>
#include <stddef.h>
#include <stdbool.h>
#include <inttypes.h>

struct eth_hdr {            // a 14-byte Ethernet header, field by field
    uint8_t  dst[6];
    uint8_t  src[6];
    uint16_t ethertype;
};

int main(void) {
    // exact-width types: the same size on every platform that provides them
    printf("int8_t %zu, int16_t %zu, int32_t %zu, int64_t %zu bytes\\n",
           sizeof(int8_t), sizeof(int16_t), sizeof(int32_t), sizeof(int64_t));
    printf("INT32_MAX = %" PRId32 ", UINT16_MAX = %u\\n", INT32_MAX, UINT16_MAX);

    uint8_t ttl = 255;
    ttl++;                                   // unsigned: wraps modulo 256
    printf("uint8_t 255 + 1 stored back = %u\\n", ttl);

    // least / fast types: at least N bits, may be bigger
    printf("int_least16_t %zu, int_fast16_t %zu bytes (x86-64 glibc)\\n",
           sizeof(int_least16_t), sizeof(int_fast16_t));

    // pointer-sized integers
    int arr[10];
    ptrdiff_t gap = &arr[7] - &arr[2];       // difference of two pointers
    uintptr_t addr = (uintptr_t)(void *)arr; // a pointer as an integer
    printf("ptrdiff_t gap = %td, size_t %zu, uintptr_t %zu bytes, aligned to 4: %d\\n",
           gap, sizeof(size_t), sizeof addr, (int)(addr % 4 == 0));

    // offsetof: byte offset of a member inside a struct
    printf("offsetof(src) = %zu, offsetof(ethertype) = %zu, sizeof = %zu\\n",
           offsetof(struct eth_hdr, src), offsetof(struct eth_hdr, ethertype),
           sizeof(struct eth_hdr));

    // bool: any nonzero value converts to true (1)
    bool up = 42;
    bool down = 0;
    printf("bool from 42 = %d, from 0 = %d, sizeof(bool) = %zu\\n", up, down, sizeof(bool));
    printf("NULL == (void *)0 ? %d\\n", NULL == (void *)0);
    return 0;
}
` },
    internals: [
      'These headers contain only typedefs and macros: no code. On x86-64 glibc, `int32_t` is `int`, `int64_t` is `long`, `size_t` is `unsigned long` and `int_fast16_t` is `long` (glibc chose 64-bit fast types on 64-bit platforms; other C libraries such as musl use int). That is why `printf("%d", some_int64)` is wrong even when it seems to work: use `PRId64` from `<inttypes.h>` or cast.',
      'Small unsigned types are **promoted** to int before arithmetic. `uint8_t a = 200, b = 100; a + b` is the int 300; only storing it back into a uint8_t wraps it to 44. Comparisons too: `vid < 300` with a uint8_t vid is always true, because vid (0…255) is promoted to int and compared with 300.',
      'offsetof is usually implemented with a compiler builtin (`__builtin_offsetof` in gcc). The offsets include any **padding** the compiler inserts for alignment: the Ethernet header in the program has no padding (6 + 6 + 2 = 14 bytes, and the uint16_t lands on an even offset), but swapping in a uint32_t field would change that. Network code that maps structs onto packets must check offsets and sizes, for example with `_Static_assert(sizeof(struct eth_hdr) == 14, "...")`.',
      'size_t is unsigned, which makes "count down to zero" loops a trap: `for (size_t i = n - 1; i >= 0; i--)` never ends, because `i >= 0` is always true and i wraps from 0 to SIZE_MAX. Write `for (size_t i = n; i-- > 0; )` instead. gcc\'s -Wextra (-Wtype-limits) reports "comparison is always true" for such conditions.',
      'NULL is defined in glibc\'s stddef.h as `((void *)0)` in C. A null pointer is not guaranteed to have all bits zero by the standard, though it does on every platform you are likely to use; `calloc` or `memset(&p, 0, ...)` producing a null pointer is therefore a platform assumption, not a language guarantee.',
    ],
    experiments: [
      'Change `uint8_t ttl = 255; ttl++;` to `int8_t ttl = 127; ttl++;` and its %u to %d. gcc compiles it, and on x86-64 it prints -128: the int8_t is promoted to int, 128 is computed, and converting 128 back to int8_t is implementation-defined (gcc wraps). Compare with plain int overflow, which is undefined.',
      'Add a `uint32_t seq;` member between src and ethertype and predict the new offsetof(ethertype) and sizeof before running.',
      'Print `sizeof(long)` and `sizeof(long long)`. Both are 8 here; on 64-bit Windows long is 4. That is the reason exact-width types exist.',
      'In the lab, set 8 bits, all ones. Read it as unsigned (255, UINT8_MAX) and signed (−1).',
    ],
    debug: {
      brief: 'The loop should fill 300 VLAN entries, but it never stops: a watchdog counter breaks out after 1000 iterations. gcc printed a warning that explains everything.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdint.h>

int main(void) {
    // Fill a 300-entry VLAN table... using an 8-bit loop counter
    int filled = 0;
    for (uint8_t vid = 0; vid < 300; vid++) {
        filled++;
        if (filled == 1000) {            // watchdog so the demo terminates
            printf("watchdog: still looping after %d iterations, vid = %u\\n", filled, vid);
            break;
        }
    }
    printf("filled = %d\\n", filled);
    return 0;
}
`,
      hint: 'What is the largest value a uint8_t can hold?',
      rootCause: 'vid is a uint8_t, so it holds 0…255. After 255, vid++ wraps to 0, and `vid < 300` is always true. gcc (with -Wextra) says so: "comparison is always true due to limited range of data type" [-Wtype-limits]. After 1000 iterations vid is 999 mod 256 = 231.',
      fix: 'Use a counter type wide enough for the bound: `for (int vid = 0; vid < 300; vid++)` or `uint16_t vid`. Keep the narrow type for storage (for example a 12-bit VLAN ID field), not for loop counters.',
    },
    quiz: [
      { q: 'Which of these sizes is guaranteed by the C standard on every platform that provides the type?', options: ['sizeof(long) == 8', 'sizeof(int32_t) == 4 (with 8-bit bytes)', 'sizeof(int_fast16_t) == 2', 'sizeof(size_t) == 8'], answer: 1, explain: 'int32_t has exactly 32 bits, so with CHAR_BIT 8 it is 4 bytes. The others are platform choices: long is 4 bytes on 64-bit Windows, int_fast16_t is 8 in glibc on x86-64 but 4 in musl, and size_t is 4 bytes on 32-bit systems.' },
      { q: 'What does this print?', code: `#include <stdbool.h>
bool b = 0.5;
printf("%d\\n", b);`, options: ['0', '1', '0.5', 'Undefined'], answer: 1, explain: 'Converting any nonzero value to _Bool gives 1, and 0.5 is nonzero. (Converting 0.5 to int would give 0: bool is not an ordinary integer type.)' },
      { q: 'int a[10]; what is the type and value of &a[7] - &a[2]?', options: ['size_t, 20', 'ptrdiff_t, 5', 'int, 20', 'ptrdiff_t, 20'], answer: 1, explain: 'Pointer subtraction gives the difference in elements, not bytes, as a ptrdiff_t: 5.' },
      { q: 'uint8_t x = 250; x += 10; What is x?', options: ['260', '4', '255', 'Undefined'], answer: 1, explain: 'x + 10 is computed as int 260, then stored in a uint8_t: 260 mod 256 = 4. Unsigned conversion is fully defined.' },
    ],
    practical: { task: 'struct h { uint8_t a[6]; uint8_t b[6]; uint16_t t; }; What is offsetof(struct h, t) on x86-64?', accept: ['12'], hint: 'Add up the sizes of the members before t, and check that 12 is a multiple of t\'s alignment (2).', explain: '6 + 6 = 12 bytes come before t, and 12 is already 2-byte aligned, so no padding: the offset is 12 and the struct is 14 bytes.' },
    revisitedIn: ['m6-misc-headers'],
  }),

  L({
    id: 'm6-limits', title: 'limits.h and float.h: the ranges of the types',
    summary: 'CHAR_BIT, INT_MAX, LONG_MAX and friends; FLT_EPSILON, DBL_DIG, DBL_MAX, DBL_MIN; checking for overflow before it happens and comparing floating-point values sensibly.',
    prerequisites: ['m6-stdint', 'm1-float', 'm3-overflow'],
    intro: [
      'Every arithmetic type has a range, and the range depends on the platform. `<limits.h>` names the ranges of the integer types: `CHAR_BIT` (bits per byte, 8 on all mainstream systems), `SCHAR_MIN`/`SCHAR_MAX`, `CHAR_MIN`/`CHAR_MAX`, `SHRT_MAX`, `INT_MIN`/`INT_MAX`, `UINT_MAX`, `LONG_MAX`, `LLONG_MAX` and so on. Use these names instead of magic numbers such as 2147483647.',
      'You need the limits mostly to **check before you compute**. Signed overflow is undefined behaviour, so testing the result afterwards (`if (a + b < a)`) is too late: the compiler may assume overflow never happens and delete the test. The correct check compares against the limit first: for b > 0, `a + b` overflows exactly when `a > INT_MAX - b`.',
      '`<float.h>` describes floating-point types (on x86-64 Linux, float and double are IEEE 754 binary32 and binary64). Important names: `FLT_MANT_DIG`/`DBL_MANT_DIG`, the significand precision in bits (24 and 53); `FLT_DIG`/`DBL_DIG`, decimal digits guaranteed to survive a round trip (6 and 15); `FLT_EPSILON`/`DBL_EPSILON`, the gap between 1.0 and the next representable value; `FLT_MAX`/`DBL_MAX`, the largest finite value; and `FLT_MIN`/`DBL_MIN`, the smallest **normal** positive value (subnormals go lower).',
      'Epsilon tells you how coarse the number line is near 1.0: about 1.19 × 10⁻⁷ for float and 2.22 × 10⁻¹⁶ for double. The gap grows with the magnitude: at 2²⁴ = 16 777 216 the gap between floats is 2, so adding 1.0 to such a float changes nothing. That is why a float must never be used as a counter, as the debug program shows.',
      'The program prints the limits on x86-64 Linux and demonstrates the overflow check, epsilon, and the famous 0.1 + 0.2 ≠ 0.3. The lab lets you push integer types over their limits.',
    ],
    terms: [
      { term: 'CHAR_BIT', meaning: 'Number of bits in a byte (a char). At least 8; exactly 8 on POSIX systems.' },
      { term: 'INT_MAX / INT_MIN', meaning: 'Largest and smallest int: 2147483647 and −2147483648 on platforms with 32-bit int.' },
      { term: 'CHAR_MIN', meaning: '0 if plain char is unsigned, SCHAR_MIN (−128) if it is signed. Signed on x86-64 Linux, unsigned on ARM64 Linux.' },
      { term: 'Significand (mantissa) precision', meaning: 'How many binary digits a floating-point value carries: 24 for float, 53 for double (including the implicit leading 1).' },
      { term: 'Epsilon', meaning: 'The difference between 1.0 and the next larger representable value of the type.' },
      { term: 'Normal / subnormal', meaning: 'Normal values have full precision; subnormals fill the gap between 0 and the smallest normal value with reduced precision.' },
      { term: 'DBL_DIG', meaning: 'Any decimal number with this many significant digits survives conversion to double and back: 15.' },
      { term: 'ULP', meaning: 'Unit in the last place: the gap between a floating-point value and its neighbour. Epsilon is the ULP of 1.0.' },
    ],
    lab: { id: 'overflow', caption: 'Pick an integer type and press +1 / −1 near its limits. The limits you hit are exactly INT_MAX, UINT_MAX and friends from limits.h. Unsigned types wrap (defined); for signed types the lab shows what the hardware does, but in C signed overflow is undefined behaviour.' },
    program: { realOnly: true, note: 'Runs for real on x86-64 Linux (gcc, glibc). The integer limits shown are the LP64 values; the float.h values are those of IEEE 754 binary32/binary64. %.17g prints enough digits to show the exact double that 0.1 + 0.2 produced.', code: `#include <stdio.h>
#include <limits.h>
#include <float.h>

int main(void) {
    printf("CHAR_BIT  = %d\\n", CHAR_BIT);
    printf("CHAR_MIN  = %d, CHAR_MAX = %d  (plain char is signed here)\\n", CHAR_MIN, CHAR_MAX);
    printf("INT_MIN   = %d\\nINT_MAX   = %d\\n", INT_MIN, INT_MAX);
    printf("UINT_MAX  = %u\\n", UINT_MAX);
    printf("LONG_MAX  = %ld\\n", LONG_MAX);
    printf("LLONG_MAX = %lld\\n", LLONG_MAX);

    // Checking for overflow BEFORE it happens (a + b with b > 0)
    int a = INT_MAX - 5, b = 10;
    if (b > 0 && a > INT_MAX - b) printf("a + b would overflow: refused\\n");

    printf("\\nFLT_DIG = %d, DBL_DIG = %d (decimal digits that survive a round trip)\\n", FLT_DIG, DBL_DIG);
    printf("FLT_MANT_DIG = %d, DBL_MANT_DIG = %d (bits of significand)\\n", FLT_MANT_DIG, DBL_MANT_DIG);
    printf("FLT_EPSILON = %g\\nDBL_EPSILON = %g\\n", FLT_EPSILON, DBL_EPSILON);
    printf("FLT_MAX = %g, DBL_MAX = %g\\n", FLT_MAX, DBL_MAX);
    printf("DBL_MIN = %g (smallest NORMAL double; subnormals go lower)\\n", DBL_MIN);

    // epsilon is the gap between 1.0 and the next representable value
    double one = 1.0;
    printf("1 + DBL_EPSILON   > 1 ? %d\\n", one + DBL_EPSILON > one);
    printf("1 + DBL_EPSILON/4 > 1 ? %d\\n", one + DBL_EPSILON / 4 > one);

    double x = 0.1 + 0.2;
    printf("0.1 + 0.2 == 0.3 ? %d   (printed with 17 digits: %.17g)\\n", x == 0.3, x);
    return 0;
}
` },
    internals: [
      'The integer limits are fixed by the data model. Linux on x86-64 and ARM64 uses **LP64**: int 32 bits, long and pointers 64 bits. 64-bit Windows uses **LLP64**: long stays 32 bits. The standard only promises minimums (INT_MAX ≥ 32767, LONG_MAX ≥ 2147483647). Since C23, signed integers must use two\'s complement, so INT_MIN is −INT_MAX − 1; in C17 that was already universal in practice.',
      'Overflow checks without undefined behaviour: for addition, `(b > 0 && a > INT_MAX - b) || (b < 0 && a < INT_MIN - b)`. For multiplication, divide instead: `a > INT_MAX / b` (for positive a and b). gcc and clang also provide `__builtin_add_overflow(a, b, &r)`, which returns true on overflow and compiles to an add plus a check of the overflow flag; C23 standardizes it as `ckd_add` in `<stdckdint.h>`.',
      'Why epsilon is not a universal tolerance: it is the gap **at 1.0**. Near 1000 the gap between doubles is about 1.1 × 10⁻¹³; near 10⁻⁶ it is about 2 × 10⁻²². A comparison like `fabs(a - b) <= DBL_EPSILON` is too strict for large values and too loose for tiny ones. Use a relative tolerance, `fabs(a - b) <= rel * fmax(fabs(a), fabs(b))`, with rel chosen for your problem.',
      '0.1, 0.2 and 0.3 have no exact binary representation. The doubles nearest to 0.1 and 0.2 add up (after rounding) to 0.30000000000000004440892098500626…, which is one ULP above the double nearest to 0.3. `%.17g` always shows enough digits to tell two doubles apart, which is why the program uses it.',
      '`FLT_EVAL_METHOD` (float.h) says whether intermediate results are computed in a wider type. It is 0 on x86-64 (SSE arithmetic in the declared type), but it was 2 on 32-bit x86 with the x87 unit, where results could differ depending on whether a value was kept in a register. `DBL_DECIMAL_DIG` (C11, 17) gives the digits needed to print any double so that it reads back exactly.',
    ],
    experiments: [
      'In the lab, choose signed 8-bit and press +1 at 127. Then choose unsigned 8-bit and press +1 at 255. Which one does C define?',
      'In the program, change `int a = INT_MAX - 5, b = 10;` to b = 5 and run: the check now lets the addition through, and a + b is exactly INT_MAX.',
      'Print `FLT_MIN` and `FLT_TRUE_MIN` (C11) with %g. The second is the smallest subnormal float.',
      'Replace `x == 0.3` with `fabs(x - 0.3) < 1e-9` (add #include <math.h>; fabs is in libc, so it links without -lm).',
    ],
    debug: {
      brief: 'A packet counter stored in a float starts at 16 777 200 and 100 packets arrive, but it reports 16 777 216 instead of 16 777 300. No warning, no crash. Where did 84 packets go?',
      realOnly: true,
      code: `#include <stdio.h>

int main(void) {
    float packets = 16777200.0f;          // a packet counter... stored in a float
    for (int i = 0; i < 100; i++) {       // 100 more packets arrive
        packets += 1.0f;
    }
    printf("counted %.0f packets, expected 16777300\\n", packets);
    return 0;
}
`,
      hint: 'FLT_MANT_DIG is 24. What is the gap between neighbouring floats at 2²⁴?',
      rootCause: 'A float has a 24-bit significand, so every integer up to 2²⁴ = 16 777 216 is exact, but above it the gap between floats is 2. 16 777 216 + 1 = 16 777 217 is exactly halfway between two floats and rounds to even, back to 16 777 216. Every later increment is lost the same way, so the counter is stuck. This is defined IEEE 754 rounding, not undefined behaviour.',
      fix: 'Count with an integer type sized for the maximum: `uint64_t packets`. If a floating-point accumulator is unavoidable, use double (exact integers up to 2⁵³), and never add tiny values one by one to a huge sum.',
    },
    quiz: [
      { q: 'On x86-64 Linux, what is CHAR_MIN?', options: ['0', '-128', '-127', '-32768'], answer: 1, explain: 'Plain char is signed on x86-64 Linux, so CHAR_MIN equals SCHAR_MIN = −128. On ARM64 Linux, where char is unsigned, CHAR_MIN is 0.' },
      { q: 'Which check correctly detects that a + b would overflow, for int a and positive int b?', options: ['if (a + b < a)', 'if (a > INT_MAX - b)', 'if (a + b > INT_MAX)', 'if ((long)a + b < 0)'], answer: 1, explain: 'The first and third compute a + b first, which is already undefined if it overflows; the third is also always false for an int. INT_MAX − b cannot overflow when b > 0.' },
      { q: 'What does `printf("%d\\n", 1.0 + DBL_EPSILON / 4 > 1.0);` print?', options: ['1', '0', 'Undefined', 'It depends on the compiler'], answer: 1, explain: 'DBL_EPSILON is the gap above 1.0. Adding a quarter of it rounds back to exactly 1.0 (round to nearest), so the comparison is false. The program prints this line.' },
      { q: 'FLT_DIG is 6. Which statement is right?', options: ['A float stores exactly 6 decimal digits', 'Any decimal with 6 significant digits converts to float and back unchanged', 'A float is accurate to 10⁻⁶', 'printf shows 6 digits by default because of FLT_DIG'], answer: 1, explain: 'FLT_DIG is a round-trip guarantee from decimal to float to decimal. A float holds 24 binary digits, not decimal ones; its absolute accuracy depends on the magnitude. (%f\'s default of 6 decimals is unrelated.)' },
    ],
    practical: { task: 'What is the largest integer N such that every integer from 0 to N is exactly representable in a float? (Write it in decimal.)', accept: ['16777216', '16 777 216', '2^24', '16,777,216'], hint: 'FLT_MANT_DIG is 24.', explain: 'With 24 significand bits, all integers up to 2²⁴ = 16 777 216 are exact. 16 777 217 is the first one that is not.' },
    revisitedIn: ['m6-math'],
  }),

  L({
    id: 'm6-math', title: 'math.h: functions, special values and linking with -lm',
    summary: 'What math.h offers, how domain and range errors are reported, NaN/infinity/signed zero and the classification macros, why sqrt needs -lm, and a square root built by Newton\'s method.',
    prerequisites: ['m6-limits', 'm1-float'],
    intro: [
      '`<math.h>` declares the floating-point mathematics library: **powers and roots** (`sqrt`, `cbrt`, `pow`, `hypot`), **exponentials and logarithms** (`exp`, `log`, `log10`, `log2`), **trigonometry** (`sin`, `cos`, `tan`, `atan2`, …), **rounding** (`floor`, `ceil`, `round`, `trunc`, `lround`), **remainders** (`fmod`, `remainder`), **manipulation** (`fabs`, `copysign`, `frexp`, `ldexp`, `modf`) and **classification** macros (`isnan`, `isinf`, `isfinite`, `fpclassify`, `signbit`). Each function exists in three versions: `sqrt` for double, `sqrtf` for float and `sqrtl` for long double.',
      'On Linux, most of these functions live in a separate library, **libm**, which gcc does not link by default. A program that calls `sqrt(x)` compiles fine but fails at the **link** step with "undefined reference to `sqrt`" unless you add `-lm` at the end of the gcc command. That is what this lesson\'s debug section shows, and it is why the program below computes its square root itself.',
      'IEEE 754 arithmetic has **special values**. Dividing a nonzero number by zero, or overflowing, gives **infinity** (`INFINITY`). An operation without a meaningful answer, such as ∞ − ∞, 0/0 or `sqrt(-1)`, gives **NaN**, "not a number". NaN is unequal to everything, including itself, so `x == x` is false for a NaN: always test with `isnan(x)`. There are also two zeros, +0.0 and −0.0, which compare equal but differ in their sign bit.',
      'Errors are reported in two ways. A **domain error** (an argument outside the function\'s domain, like `log(-1)`) returns NaN; a **range error** (a result too big, like `exp(1000)`) returns `HUGE_VAL` (infinity). Depending on `math_errhandling`, the library also sets `errno` (EDOM or ERANGE) and/or raises floating-point exception flags that you can test with `<fenv.h>`. glibc does both.',
      'Under the hood, these functions are carefully engineered approximations. The program implements square root with **Newton\'s method** and compares the result with the correctly rounded value, then uses the functions that do not need libm (fabs, copysign, frexp, ldexp, modf and the classification macros) to look inside doubles.',
    ],
    terms: [
      { term: 'libm', meaning: 'The math library (libm.so.6 in glibc). Linked with -lm; most math.h functions are defined there, not in libc.' },
      { term: 'Link step', meaning: 'The last stage of building, where the linker connects calls to the libraries that define the functions.' },
      { term: 'NaN', meaning: 'Not a Number: the result of operations with no meaningful value. Compares unequal to everything, itself included.' },
      { term: 'INFINITY / HUGE_VAL', meaning: 'Positive infinity as a float constant / the value returned on overflow (infinity under IEEE 754).' },
      { term: 'Domain error / range error', meaning: 'Argument outside where the function is defined / result too large (or too small) to represent.' },
      { term: 'Signed zero', meaning: '+0.0 and −0.0: equal when compared, but 1/−0.0 is −∞ and signbit(−0.0) is nonzero.' },
      { term: 'Newton\'s method', meaning: 'Improve a guess g for √x with g = (g + x/g) / 2. The number of correct digits roughly doubles each step.' },
      { term: 'Correctly rounded', meaning: 'The result is the representable value nearest to the exact mathematical answer. IEEE 754 requires this for sqrt.' },
    ],
    lab: { id: 'float', caption: 'Type a value or click bits to see sign, exponent and significand. Try 48 (frexp gives 0.75 × 2⁶), then set all exponent bits to 1: with a zero significand you get infinity, with any other significand a NaN. Flip only the sign bit of 0 to make −0.' },
    program: { realOnly: true, note: 'Runs for real. It is built without -lm, like every program here, so it only uses math.h functions that glibc keeps in libc itself (fabs, copysign, frexp, ldexp, modf) plus the classification macros. Compare newton_sqrt(2) with the correctly rounded √2, 1.4142135623730951.', code: `#include <stdio.h>
#include <math.h>

// Square root by Newton's method: improve a guess g with g = (g + x/g) / 2.
// (Many libms use a hardware instruction instead: sqrtsd on x86-64.)
double newton_sqrt(double x) {
    if (x < 0) return NAN;               // sqrt of a negative number: domain error
    if (x == 0 || isinf(x)) return x;
    double g = x > 1 ? x / 2 : 1.0;
    for (int i = 0; i < 60; i++) {
        double next = (g + x / g) / 2;
        if (fabs(next - g) <= 1e-15 * g) { g = next; break; }
        g = next;
    }
    return g;
}

int main(void) {
    printf("newton_sqrt(2)   = %.17g\\n", newton_sqrt(2.0));
    printf("newton_sqrt(1e6) = %.17g\\n", newton_sqrt(1e6));
    printf("newton_sqrt(-1)  = %f, isnan: %d\\n", newton_sqrt(-1.0), isnan(newton_sqrt(-1.0)));

    // fabs and copysign work on the sign bit
    printf("fabs(-3.5) = %.1f, copysign(2, -0.0) = %.1f\\n", fabs(-3.5), copysign(2.0, -0.0));

    // frexp splits x into fraction * 2^exp with 0.5 <= fraction < 1; ldexp undoes it
    int e;
    double frac = frexp(48.0, &e);
    printf("48 = %g * 2^%d, ldexp gives back %g\\n", frac, e, ldexp(frac, e));

    // modf splits into integer and fractional parts (both keep the sign)
    double ip;
    double fp = modf(-2.75, &ip);
    printf("modf(-2.75): int part %g, frac part %g\\n", ip, fp);

    // special values
    double inf = INFINITY;
    double nan = inf - inf;
    printf("INFINITY = %f, inf - inf = %f\\n", inf, nan);
    printf("nan == nan ? %d   isnan(nan) ? %d   isinf(inf) ? %d\\n", nan == nan, isnan(nan) != 0, isinf(inf) != 0);
    printf("fpclassify(1e-310) == FP_SUBNORMAL ? %d\\n", fpclassify(1e-310) == FP_SUBNORMAL);
    printf("signbit(-0.0) ? %d   -0.0 == 0.0 ? %d\\n", signbit(-0.0) != 0, -0.0 == 0.0);
    return 0;
}
` },
    internals: [
      'Why -lm: glibc ships the math functions in libm.so.6, separate from libc.so.6, for historical reasons (glibc 2.34 merged libpthread and libdl into libc, but not libm). A handful of functions that printf and friends need internally, such as frexp, ldexp, modf, copysign and scalbn, are also exported by libc, which is why they link without -lm. Calls with constant arguments may never reach the library at all: gcc evaluates `sqrt(2.0)` at compile time.',
      'gcc treats many math functions as builtins. At -O0, `sqrt(x)` with a variable argument is an ordinary call into libm. With optimisation, gcc can use the x86-64 `sqrtsd` instruction instead, keeping a library call only for arguments that might be negative (so errno can be set to EDOM); `-fno-math-errno` (part of -ffast-math) drops that call. On this machine, gcc 13 at -O2 inlined the whole debug program below and it linked without -lm, while the -O0 build failed: a missing -lm can hide in release builds and appear only in debug builds.',
      'Newton\'s method for √x converges quadratically: from the guess 1.0 for √2 the iterates are 1.5, 1.4166…, 1.414215…, 1.41421356237469…, gaining about twice as many correct digits each step. Run on this machine, the iteration settles on 1.4142135623730949, one ULP (2.2 × 10⁻¹⁶) below the correctly rounded 1.4142135623730951, and stays there: with g = 1.4142135623730949, the rounded result of (g + 2/g) / 2 is g again. Each step rounds twice (the division and the addition), so plain Newton in double precision cannot promise the correctly rounded answer. A real libm uses the hardware instruction or a final correction step.',
      'Only some functions are required by IEEE 754 to be correctly rounded: +, −, ×, ÷, sqrt and fma. For sin, exp, pow and the rest, glibc documents its accuracy as a maximum error in ULPs per function and per architecture; different libraries (glibc, musl, the macOS libm) can return results that differ in the last bit. Do not expect bit-identical transcendental results across platforms.',
      'NaN payload and sign: the program prints `inf - inf` as `-nan`. On x86-64 the hardware\'s default NaN has its sign bit set, and glibc\'s printf shows that sign. The C standard leaves the sign of a NaN unspecified, so another platform may print `nan`. isnan is the only reliable test.',
    ],
    experiments: [
      'Change the tolerance in newton_sqrt from `1e-15 * g` to `0` (stop only when the guess stops changing) and add a printf of `next` with %.17g inside the loop. Does more iterating reach 1.4142135623730951? (On this machine it does not: the iterates settle on …949.)',
      'Print `1.0 / 0.0`-style results using variables (`double z = 0.0; printf("%f %f\\n", 1.0 / z, -1.0 / z);`). Then print `1.0 / -0.0` with a variable holding -0.0.',
      'Call `frexp(0.1, &e)` and print the fraction with %.17g and the exponent. Use the float lab to check the exponent.',
      'In your own terminal, compile the debug program with and without `-lm` and read the linker message; then run `nm -D /lib/x86_64-linux-gnu/libc.so.6 | grep -w frexp` and the same for sqrt.',
    ],
    debug: {
      brief: 'This tiny program will not build: the compiler is happy, but the linker reports "undefined reference to `sqrt`". The header is included. What is missing?',
      realOnly: true,
      code: `#include <stdio.h>
#include <math.h>

double hypotenuse(double a, double b) {
    return sqrt(a * a + b * b);
}

int main(void) {
    printf("hypotenuse(3, 4) = %g\\n", hypotenuse(3.0, 4.0));
    return 0;
}
`,
      hint: 'Including a header declares a function. Which file defines it?',
      rootCause: '`#include <math.h>` only gives the compiler the declaration of sqrt. The definition is in libm, and gcc links only libc by default, so the linker (ld, via collect2) cannot find the symbol: "undefined reference to `sqrt`". On this machine (gcc 13.3, binutils 2.42) the linker named the source line, math_dbg.c:5, the undefined symbol sqrt, and ended with `collect2: error: ld returned 1 exit status`.',
      fix: 'Link the math library: `gcc prog.c -o prog -lm`. Put -lm after the source and object files, because the linker resolves symbols from left to right. Built that way, it prints hypotenuse(3, 4) = 5. (The sandbox used by this course does not add -lm, so here the error is the expected outcome.)',
    },
    quiz: [
      { q: 'double x = NAN; what does `printf("%d %d\\n", x == x, isnan(x) != 0);` print?', options: ['1 1', '0 1', '1 0', '0 0'], answer: 1, explain: 'A NaN compares unequal to everything, including itself, so x == x is 0. isnan detects it.' },
      { q: 'A program uses sqrt(x) and pow(x, y) on variables and is built with `gcc prog.c` (no -lm). What happens?', options: ['Compile error: implicit declaration', 'Link error: undefined reference to sqrt and pow', 'It builds and runs normally', 'It builds but crashes at run time'], answer: 1, explain: 'The header declares the functions, so compilation succeeds; the definitions live in libm, which was not linked.' },
      { q: 'What does frexp(48.0, &e) return, and what is stored in e?', options: ['48 and 0', '0.75 and 6', '1.5 and 5', '3 and 4'], answer: 1, explain: 'frexp returns a fraction in [0.5, 1) and an exponent with x = fraction × 2^e: 48 = 0.75 × 64 = 0.75 × 2⁶. The program prints this.' },
      { q: 'log(-1.0) in glibc returns what?', options: ['0', 'A NaN, and errno is set to EDOM', '-infinity', 'It crashes'], answer: 1, explain: 'A negative argument is a domain error: the result is NaN; glibc also sets errno to EDOM and raises the invalid floating-point exception. (log(0.0) is different: a pole error giving −∞ and ERANGE.)' },
    ],
    practical: { task: 'Which gcc option must you add to link the math library?', accept: ['-lm', 'lm'], hint: 'It is -l followed by the library name without the "lib" prefix.', explain: '-lm tells the linker to search libm (libm.so / libm.a). Put it after your source files: gcc prog.c -o prog -lm.' },
  }),

  L({
    id: 'm6-ctype', title: 'ctype.h: classifying and converting characters', level: 'beginner',
    summary: 'isalpha, isdigit, isspace, toupper and friends: what they return, why their argument must be EOF or an unsigned char value, and how the locale changes the answer.',
    prerequisites: ['m1-text', 'm3-strings', 'm3-functions'],
    intro: [
      '`<ctype.h>` declares small functions that answer one question about a character: is it a letter (`isalpha`), a decimal digit (`isdigit`), white space (`isspace`), upper or lower case (`isupper`, `islower`), a letter or digit (`isalnum`), punctuation (`ispunct`), a hex digit (`isxdigit`), a control character (`iscntrl`), printable (`isprint`, `isgraph`) or a space/tab (`isblank`). Two more convert: `toupper` and `tolower`. Tokenizers, config-file readers, command-line parsers and protocol parsers (HTTP headers, CLI keywords) all use them.',
      'Every test returns an `int` that is **nonzero for true and 0 for false**. Nonzero does not mean 1: glibc returns the bit it tested, so `isalpha(\'a\')` is 1024 on this machine. Always test with `if (isdigit(c))` or `!= 0`, never with `== 1`.',
      'The parameter is an `int`, and the standard puts a strict rule on its value: it must be **EOF or a value representable as unsigned char** (0 to 255 with 8-bit bytes). Anything else is **undefined behaviour**. This matters because on x86-64 Linux plain `char` is **signed**: the byte 0xE9 (é in Latin-1) stored in a `char` has the value -23. Passing that `char` straight to `isalpha` breaks the rule. The fix is a cast: `isalpha((unsigned char)s[i])`.',
      'Why such an odd rule? The functions are designed to accept exactly what `getchar()` and `getc()` return: a byte as an unsigned char value, or **EOF** (a negative int, -1 in glibc) at end of input. That lets you write `int c = getchar(); if (isdigit(c)) …` with no conversion. Implementations exploit the narrow range by using the value as an **index into a table**, which is why an out-of-range value is dangerous.',
      'The answers depend on the **locale** (the `LC_CTYPE` category, see the locale lesson later in this module). Every C program starts in the **"C" locale**, where only the 26 + 26 ASCII letters are alphabetic and bytes 0x80–0xFF belong to no class. The functions work on single bytes, so they cannot classify a multi-byte UTF-8 character such as é (two bytes, C3 A9); for that you convert to wide characters and use `iswalpha` from `<wctype.h>`.',
    ],
    terms: [
      { term: 'Character class', meaning: 'A set such as letters, digits or white space. Each is*() function tests membership in one class.' },
      { term: 'EOF', meaning: 'A negative int constant from <stdio.h> (-1 in glibc) returned by input functions at end of file or on error.' },
      { term: 'Representable as unsigned char', meaning: 'A value from 0 to UCHAR_MAX (255 with 8-bit bytes). Together with EOF, the only legal arguments of the ctype functions.' },
      { term: 'Plain char signedness', meaning: 'Whether char behaves like signed char or unsigned char is implementation-defined. It is signed on x86-64 Linux and unsigned on ARM64 Linux.' },
      { term: 'Locale', meaning: 'Language and region settings that change library behaviour: character classes, decimal point, date formats, sorting order.' },
      { term: '"C" locale', meaning: 'The minimal locale every program starts in: ASCII classification, "." as decimal point.' },
      { term: 'White space (isspace)', meaning: "In the C locale: space, '\\t', '\\n', '\\v', '\\f' and '\\r'. isblank is only space and tab." },
      { term: 'Lookup table', meaning: 'An array indexed by the character value that holds precomputed answers; glibc stores one bit per class for each value.' },
    ],
    lab: { id: 'text', caption: 'Type text including non-English letters (é, ß) or emoji and look at the bytes. Every byte at 0x80 or above is part of a multi-byte UTF-8 character: in the "C" locale none of those bytes is alphabetic, and a byte-by-byte isalpha cannot classify the character they form.' },
    program: { realOnly: true, note: 'Runs for real (gcc + glibc in the sandbox). Step through the loop and watch c: it holds the byte as an unsigned char value, so 0xE9 is 233, not -23. The last byte belongs to no class in the "C" locale, so it is counted as other.', code: `#include <stdio.h>
#include <ctype.h>
#include <string.h>

// Classify every byte of a string. The cast to unsigned char is required:
// ctype functions accept only EOF or a value representable as unsigned char.
int main(void) {
    const char text[] = "Hi 42!\\t\\xE9";        // last byte 0xE9 is not ASCII
    size_t n = strlen(text);
    int alpha = 0, digit = 0, space = 0, punct = 0, other = 0;
    for (size_t i = 0; i < n; i++) {
        unsigned char c = (unsigned char)text[i];
        if (isalpha(c)) alpha++;
        else if (isdigit(c)) digit++;
        else if (isspace(c)) space++;
        else if (ispunct(c)) punct++;
        else other++;
        printf("byte %zu = 0x%02X  isalpha=%d isdigit=%d isspace=%d\\n",
               i, c, isalpha(c) != 0, isdigit(c) != 0, isspace(c) != 0);
    }
    printf("alpha=%d digit=%d space=%d punct=%d other=%d\\n", alpha, digit, space, punct, other);

    char word[] = "switch-01";
    for (size_t i = 0; word[i] != '\\0'; i++)
        word[i] = (char)toupper((unsigned char)word[i]);
    printf("toupper: %s\\n", word);
    printf("toupper('7') = '%c', tolower('Q') = '%c'\\n", toupper('7'), tolower('Q'));
    printf("isxdigit('f') != 0: %d, isxdigit('g') != 0: %d\\n", isxdigit('f') != 0, isxdigit('g') != 0);
    printf("EOF = %d, isalpha(EOF) = %d\\n", EOF, isalpha(EOF));
    return 0;
}
` },
    internals: [
      'In glibc the classification functions are macros (for C) that index a table: `isalpha(c)` expands to `((*__ctype_b_loc ())[(int) (c)] & (unsigned short int) _ISalpha)`. `__ctype_b_loc()` returns a pointer, per thread, to an array of `unsigned short` bit masks for the current locale. One memory read and one AND answer the question, which is why the return value is the tested bit (1024 for _ISalpha) rather than 1.',
      'The glibc header comment says the table has 384 entries so that it can be indexed by any unsigned char value, by EOF, and "by any signed char value [-128,-1)" to tolerate broken old programs. So on glibc, `isalpha` of a negative char usually does not crash. That is a glibc courtesy, not C: the standard says it is undefined, other C libraries index a 257-entry table and read outside it, and value -1 is ambiguous anyway (byte 0xFF ÿ and EOF are both -1 once stored in a signed char).',
      '`toupper(c)` returns the corresponding upper-case letter if c is a lower-case letter that has one, and otherwise returns c **unchanged**: `toupper(\'7\')` is \'7\', `toupper(EOF)` is EOF. glibc implements it with a second table of `int` (int, so that EOF maps to EOF). The result is an `int`; cast it back when storing into a char array, as the program does with `(char)toupper(…)`.',
      'Writing your own ASCII versions is easy (`c >= \'0\' && c <= \'9\'`), and the standard guarantees that the digits \'0\'…\'9\' are **contiguous**, so `c - \'0\'` gives the digit value on every system. It does **not** guarantee that letters are contiguous (EBCDIC mainframes have gaps between i and j), and hand-written tests ignore the locale. Use the library functions when you mean "a letter in the current locale", and explicit ranges when a protocol defines ASCII exactly (HTTP, SONiC config keys).',
      'Because the functions take `int`, the classic signed-char trap also appears one step earlier: reading input into a `char` instead of an `int`. `getchar()` returns 255 for the byte 0xFF; stored in a signed char that becomes -1, which compares equal to EOF, and the read loop stops early (m6-stdio\'s debug exercise shows exactly that).',
    ],
    experiments: [
      'Change the string to "Tab\\there" and predict the counts before running. \'\\t\' is white space.',
      'Remove the `(unsigned char)` cast in the first loop (use `text[i]` directly) and compile. gcc gives no warning, yet for the last byte the call now receives -23: undefined behaviour that glibc happens to tolerate. Explain why the compiler cannot catch it.',
      'Print `isalpha(\'a\')` and `isdigit(\'7\')` with %d. Compare with the values printed by the program (which used `!= 0`) and explain the difference.',
      'Add `#include <locale.h>` and call `setlocale(LC_ALL, "C.UTF-8")` at the start of main. Does byte 0xE9 become alphabetic? (In a UTF-8 locale a lone 0xE9 byte is still not a character, so it should stay unclassified.)',
    ],
    debug: {
      brief: 'count_digits should report 5 for "Ethernet48 vlan 100" (4, 8, 1, 0, 0), but it reports 0. The cast to unsigned char is even there. Step into the loop and look at what isdigit actually returns.',
      realOnly: true,
      code: `#include <stdio.h>
#include <ctype.h>

// Count the digits in a port description such as "Ethernet48 vlan 100".
int count_digits(const char *s) {
    int n = 0;
    for (size_t i = 0; s[i] != '\\0'; i++) {
        if (isdigit((unsigned char)s[i]) == 1) {   // BUG?
            n++;
        }
    }
    return n;
}

int main(void) {
    const char *desc = "Ethernet48 vlan 100";
    printf("digits in \\"%s\\": %d\\n", desc, count_digits(desc));
    return 0;
}
`,
      hint: 'The standard says the is* functions return "nonzero" for true. Does nonzero mean 1?',
      rootCause: 'C17 7.4.1 only promises a nonzero value when the test is true, not 1. glibc returns the bit that the character has in its classification table: on this machine (glibc 2.39) isdigit(\'4\') returned 2048. 2048 == 1 is false for every digit, so the count stays 0. Other C libraries may return 1, 4 or anything else, so the bug can even appear on one platform and not another.',
      fix: 'Test the truth value, never a specific number: `if (isdigit((unsigned char)s[i]))`. If you need a 0/1 int, write `!!isdigit(...)` or `isdigit(...) != 0`.',
    },
    quiz: [
      { q: 'On glibc, what does isdigit(\'7\') return?', options: ['Exactly 1', 'Some nonzero int (2048 on this machine)', 'The character \'7\'', 'The number 7'], answer: 1, explain: 'The standard only promises nonzero for true. glibc returns the class bit from its table; we measured 2048 for isdigit and 1024 for isalpha. Test with if (isdigit(c)), never with == 1.' },
      { q: 'On x86-64 Linux, s points to UTF-8 text containing é. What is wrong with isalpha(s[i])?', options: ['Nothing: isalpha handles UTF-8', 'The bytes of é are negative as char, so the call has undefined behaviour', 'It does not compile', 'isalpha only accepts upper-case letters'], answer: 1, explain: 'é is C3 A9. As a signed char those bytes are -61 and -87, which are neither EOF nor representable as unsigned char. Cast: isalpha((unsigned char)s[i]). Even then each byte is tested alone, so é is not seen as a letter.' },
      { q: 'What is toupper(\'3\')?', options: ['\'3\'', '0', 'EOF', 'Undefined'], answer: 0, explain: 'toupper changes only lower-case letters. Every other valid argument is returned unchanged.' },
      { q: 'Which ordering does the C standard guarantee for every character set?', options: ['\'a\'…\'z\' are contiguous', '\'A\'…\'Z\' are contiguous', '\'0\'…\'9\' are contiguous', 'All three'], answer: 2, explain: 'Only the decimal digits are required to be contiguous and increasing, so c - \'0\' is portable. Letters are contiguous in ASCII but not in EBCDIC.' },
    ],
    practical: { task: 'Run the program. How many bytes of the string does it count as white space?', accept: ['2', 'two'], hint: 'Look at the line starting with alpha= and the byte rows with isspace=1.', explain: 'The space (0x20) and the tab (0x09) are white space; the last byte 0xE9 is in no class in the "C" locale.' },
  }),

  L({
    id: 'm6-errno-assert', title: 'errno.h and assert.h: reporting errors and checking assumptions',
    summary: 'How library functions report failure (return value first, errno second), why errno is only meaningful after a reported failure, and what assert and static_assert do.',
    prerequisites: ['m3-functions', 'm3-if', 'm3-ub'],
    intro: [
      'A C library function cannot throw an exception. It reports failure in its **return value**: `fopen` returns NULL, `malloc` returns NULL, `printf` returns a negative number, `strtol` returns `LONG_MAX` or `LONG_MIN` on overflow. Many of them also store a **reason code** in `errno`, declared by `<errno.h>`. The rule is always: first check the return value for the documented failure indication, **then** look at errno to learn why.',
      '`errno` behaves like a global `int` variable, but each thread has its own copy. The C standard defines only three codes: **EDOM** (argument outside a math function\'s domain), **ERANGE** (result out of range) and **EILSEQ** (invalid multibyte sequence). POSIX adds many more, such as `ENOENT` (no such file or directory) and `EACCES` (permission denied), which `fopen` and the system calls use on Linux. `strerror(errnum)` turns a code into text; `perror("msg")` prints "msg: text" to stderr.',
      'The subtle part: **no library function ever sets errno to 0**, and a function **may set errno to a nonzero value even when it succeeds**, unless its description says otherwise. So errno is only meaningful right after a call that reported failure. For functions like `strtol`, whose return value cannot signal an error by itself (LONG_MAX is also a valid result), the protocol is: set `errno = 0` yourself, call, then check errno.',
      '`<assert.h>` provides `assert(expression)`: a check of something that must be true if **your program** is correct, such as an index being in range. If the expression is false, assert prints the expression, file, line and function to stderr and calls `abort()`, which kills the program with SIGABRT. Compiling with `-DNDEBUG` removes every assert, so asserts are for catching bugs during development, never for handling bad input or failed I/O.',
      'C11 added `static_assert(condition, "message")` (C11 spells the keyword `_Static_assert`; `<assert.h>` defines the `static_assert` macro). It is checked by the **compiler**, so it costs nothing at run time: `static_assert(sizeof(long) == 8, "needs LP64");` stops the build on a platform where the assumption fails.',
    ],
    terms: [
      { term: 'errno', meaning: 'A modifiable int lvalue (one per thread) where library functions store an error code. Declared in <errno.h>.' },
      { term: 'Failure indication', meaning: 'The documented return value that means a call failed: NULL, EOF, -1, a negative count, HUGE_VAL…' },
      { term: 'EDOM / ERANGE / EILSEQ', meaning: 'The three error codes defined by ISO C: domain error, range error, illegal byte sequence.' },
      { term: 'ENOENT, EACCES, …', meaning: 'Error codes defined by POSIX, used by system calls and functions such as fopen on Linux.' },
      { term: 'strerror / perror', meaning: 'strerror returns a message string for a code; perror prints a prefix and the message for the current errno to stderr.' },
      { term: 'assert', meaning: 'A macro that aborts with a diagnostic if its expression is false; removed entirely when NDEBUG is defined.' },
      { term: 'NDEBUG', meaning: 'A macro name; if defined when <assert.h> is included, assert(e) becomes ((void)0) and e is not evaluated.' },
      { term: 'abort / SIGABRT', meaning: 'abort() ends the program abnormally by raising the signal SIGABRT, without running atexit handlers.' },
      { term: 'static_assert', meaning: 'A compile-time check: the build fails with your message if the constant condition is false.' },
    ],
    program: { realOnly: true, note: 'Runs for real. errno is a macro, not a plain variable, so it does not appear in the Variables tab; the program prints it instead. Note the order in every check: return value first, errno second. strerror texts are glibc\'s English messages.', code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <limits.h>
#include <assert.h>

// Parse a decimal long. Returns 0 on success, -1 on failure.
// strtol reports range errors ONLY through errno, so errno is set to 0 first.
int parse_long(const char *s, long *out) {
    char *end;
    errno = 0;
    long v = strtol(s, &end, 10);
    if (end == s) { printf("  \\"%s\\": no digits at all\\n", s); return -1; }
    if (errno == ERANGE) { printf("  \\"%s\\": out of range, strtol returned %ld (%s)\\n", s, v, strerror(errno)); return -1; }
    if (*end != '\\0') { printf("  \\"%s\\": trailing junk \\"%s\\"\\n", s, end); return -1; }
    *out = v;
    return 0;
}

int main(void) {
    long v;
    const char *inputs[] = {"1500", "99999999999999999999", "12abc", "xyz"};
    for (int i = 0; i < 4; i++) {
        if (parse_long(inputs[i], &v) == 0) printf("  \\"%s\\": ok, %ld\\n", inputs[i], v);
    }

    // fopen reports failure with its return value (NULL); errno says why.
    FILE *f = fopen("/no/such/dir/file.txt", "r");
    if (f == NULL) {
        int saved = errno;                       // save before calling anything else
        printf("fopen failed: errno = %d (%s)\\n", saved, strerror(saved));
        printf("ENOENT is %d on this system\\n", ENOENT);
    }

    // A successful call does not reset errno to 0: the old ENOENT is still there.
    errno = ENOENT;
    char *p = malloc(16);
    if (p != NULL) printf("malloc succeeded, yet errno = %d\\n", errno);
    free(p);

    // assert checks a condition that must be true if the program is correct.
    int table[4] = {10, 20, 30, 40};
    int idx = 3;
    assert(idx >= 0 && idx < 4);
    printf("table[%d] = %d; LONG_MAX = %ld\\n", idx, table[idx], LONG_MAX);
    return 0;
}
` },
    internals: [
      'In glibc, `errno` is a macro: `# define errno (*__errno_location ())`. `__errno_location()` returns the address of a **thread-local** int, so two threads never see each other\'s codes. That is why you cannot take errno\'s value in a debugger\'s variable list like a normal global, and why `extern int errno;` written by hand is wrong.',
      'At the system-call level Linux reports errors by returning a small negative number (for example -2 for ENOENT) in rax. The glibc wrapper sees a value in the range -4095..-1, stores its negation in errno and returns -1 to you. So "returns -1 and sets errno" in a man page is literally what the wrapper does.',
      'C17 7.5 says errno is 0 at program start, is never set to 0 by a library function, and "may be set to nonzero by a library function call whether or not there is an error" unless that function\'s description says otherwise. The program shows the consequence: after `errno = ENOENT` and a successful malloc, errno still says ENOENT. Reading errno without a failed call tells you about some earlier event, possibly inside printf.',
      'Save errno immediately (`int saved = errno;`) if you will call anything else before using it: even printf or strerror may change it. strtol is the textbook case of the "clear first" protocol: on overflow it returns LONG_MAX or LONG_MIN and sets ERANGE; if no digits are found it returns 0 and sets `*endptr = s`; trailing junk is reported only through endptr. A complete check looks at all three, as `parse_long` does.',
      'A failing assert on this machine (glibc 2.39) prints a line of the form "prog: file.c:LINE: function: Assertion ... failed." (the real text quotes the expression; see the quiz) and then aborts; the shell reports exit status 134 = 128 + 6, where 6 is SIGABRT. Because `-DNDEBUG` deletes the whole expression, never put side effects inside: `assert(fclose(f) == 0)` would stop closing the file in a release build.',
      'Large projects often build release binaries with NDEBUG, so they keep two mechanisms: assert for internal invariants that "cannot" fail, and explicit `if` checks with error returns for everything that depends on the outside world (files, user input, network data, memory allocation).',
    ],
    experiments: [
      'Add "-123" and "  77" (leading spaces) to the inputs array (and change the loop bound). strtol skips leading white space and accepts a sign; predict both results.',
      'Change the fopen path to "/etc/shadow" (exists, but not readable by the unprivileged sandbox user). Which errno and message appear? (EACCES, "Permission denied".)',
      'Change idx to 7 and run: the assert fails, the program is killed by SIGABRT and nothing after it runs. Then add `#define NDEBUG` as the very first line and run again: the assert disappears and table[7] is read out of bounds (undefined behaviour).',
      'Add `static_assert(sizeof(int) == 2, "16-bit int expected");` after the includes and compile. The build fails before anything runs.',
    ],
    debug: {
      brief: 'read_port("8080") is perfectly valid, yet the program prints "bad port \\"8080\\": No such file or directory" and uses port -1. Nothing in read_port opens a file.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>

// Reads a port number. Intended: report an error only if strtol failed.
long read_port(const char *s) {
    long v = strtol(s, NULL, 10);
    if (errno != 0) {                       // BUG: errno may hold an old value
        printf("bad port \\"%s\\": %s\\n", s, strerror(errno));
        return -1;
    }
    return v;
}

int main(void) {
    FILE *cfg = fopen("/no/such/config", "r");   // fails, sets errno = ENOENT
    if (cfg == NULL) printf("no config file, using defaults\\n");
    long port = read_port("8080");
    printf("port = %ld\\n", port);
    return 0;
}
`,
      hint: 'Who set errno to ENOENT, and does a successful strtol reset it?',
      rootCause: 'The failed fopen in main set errno = ENOENT. strtol("8080") succeeded and, like every library function, did not set errno back to 0. read_port then tested errno without any failure indication of its own and saw the stale ENOENT.',
      fix: 'Set `errno = 0;` immediately before strtol, and treat errno as meaningful only together with strtol\'s documented signals (a return of LONG_MAX/LONG_MIN with ERANGE, or endptr == s for "no digits"). In general: check the return value first; read errno only after a reported failure.',
    },
    quiz: [
      { q: 'A function succeeds. What do you know about errno afterwards?', options: ['It is 0', 'It is unchanged', 'Nothing reliable: it may be unchanged or set to some nonzero value', 'It is set to the success code ESUCCESS'], answer: 2, explain: 'C17 allows a successful call to set errno to nonzero (unless documented otherwise) and no library function ever clears it. Only a reported failure makes errno meaningful.' },
      { q: 'This program was compiled with gcc 13.3 and run on glibc 2.39. What happens?', code: `#include <assert.h>
int main(void) {
    int idx = 7;
    assert(idx >= 0 && idx < 4);
    return 0;
}
/* real output of ./as:
as: as.c:4: main: Assertion \`idx >= 0 && idx < 4' failed.
Aborted (core dumped)   <- printed by the shell, exit status 134 */`, options: ['It returns 0', 'assert prints the failed expression and abort() kills it with SIGABRT', 'It prints a warning and continues', 'Compilation fails'], answer: 1, explain: 'The condition is false, so assert writes the diagnostic to stderr and calls abort(). 134 = 128 + 6 (SIGABRT). Compiled with -DNDEBUG the same program returns 0.' },
      { q: 'Which errno codes does ISO C itself define?', options: ['ENOENT, EACCES, EINTR', 'EDOM, ERANGE, EILSEQ', 'Only ERANGE', 'All codes listed in errno(3)'], answer: 1, explain: 'ISO C defines EDOM, ERANGE and EILSEQ. The rest (ENOENT, EACCES, EINTR, …) come from POSIX.' },
      { q: 'Why is assert(fclose(f) == 0) a bug?', options: ['fclose cannot be used in an expression', 'With NDEBUG defined, the whole expression is removed, so the file is never closed', 'assert only accepts constants', 'fclose returns a pointer'], answer: 1, explain: 'assert(e) expands to ((void)0) under NDEBUG; e is not evaluated. Never put required side effects inside an assert.' },
    ],
    practical: { task: 'In the program\'s output, what errno number does fopen leave for a missing file on Linux?', accept: ['2', 'enoent', 'errno 2', 'errno = 2'], hint: 'Look at the line starting with "fopen failed".', explain: 'ENOENT is 2 on Linux ("No such file or directory"). The number is defined by the OS, not by ISO C; always compare with the name ENOENT, not with 2.' },
  }),

  L({
    id: 'm6-stdarg', title: 'stdarg.h: functions with a variable number of arguments',
    summary: 'How printf-style functions read "..." arguments with va_list, va_start, va_arg, va_copy and va_end, the default argument promotions, and what the x86-64 ABI does underneath.',
    prerequisites: ['m3-functions', 'm3-printf', 'm3-ub'],
    intro: [
      'A **variadic function** accepts a variable number of arguments, written as `...` after at least one named parameter: `int printf(const char *format, ...);`. printf, scanf, fprintf, snprintf and most logging functions you will meet (syslog, printk in the kernel, the functions behind SONiC\'s SWSS_LOG_ERROR macro) are variadic.',
      '`<stdarg.h>` gives the callee a way to walk the extra arguments: declare a `va_list`, call `va_start(ap, last_named_param)`, fetch each argument with `va_arg(ap, type)`, and finish with `va_end(ap)`. `va_copy(dest, src)` (C99) duplicates a position so you can walk the list twice.',
      'The callee **cannot find out** how many arguments were passed or what their types are. It must be told: printf learns both from the conversion specifiers in its format string, `sum(3, …)` takes an explicit count, and `show_words(…, NULL)` uses a **sentinel** value to mark the end. Asking for more arguments than were passed, or for the wrong type, is undefined behaviour, and the compiler usually cannot detect it.',
      'Arguments that match `...` undergo the **default argument promotions** before the call: `char` and `short` become `int` (unsigned variants that do not fit become `unsigned int`), and `float` becomes `double`. So inside the callee you must write `va_arg(ap, int)` for a char and `va_arg(ap, double)` for a float. That is also why printf has no separate specifier for float: `%f` always receives a double.',
      'To forward "the rest of the arguments" to another function, you pass the `va_list` to a **v-function**: `vprintf`, `vfprintf`, `vsnprintf`. That is how a logger like `logmsg` in the program adds a prefix and then lets printf do the formatting. GCC\'s `__attribute__((format(printf, 2, 3)))` (an extension, not ISO C) tells the compiler to type-check calls to your function just like printf calls.',
    ],
    terms: [
      { term: 'Variadic function', meaning: 'A function declared with ... that accepts extra arguments of unspecified number and type.' },
      { term: 'va_list', meaning: 'An object type holding the position in the variable argument list.' },
      { term: 'va_start / va_end', meaning: 'Initialize a va_list after the last named parameter / finish with it. Every va_start needs a matching va_end in the same function.' },
      { term: 'va_arg(ap, type)', meaning: 'Return the next argument as type and advance. The type must match the promoted type of the argument actually passed.' },
      { term: 'va_copy', meaning: 'Make a second va_list at the same position, so the list can be walked again.' },
      { term: 'Default argument promotions', meaning: 'char/short → int (or unsigned int), float → double, applied to arguments passed through ... .' },
      { term: 'Sentinel', meaning: 'A special final argument (often a null pointer) that marks the end of the list.' },
      { term: 'v-functions', meaning: 'vprintf, vfprintf, vsnprintf, vsscanf…: versions that take a va_list instead of ... .' },
      { term: 'Register save area', meaning: 'On x86-64, a block in the callee\'s frame where va_start stores the argument registers so va_arg can read them like memory.' },
    ],
    lab: { id: 'm6-printf', props: { fmt: 'c=%c s=%d f=%.2f', args: "'A', -5, 1.5" }, caption: 'This is the logmsg call from the program. Step through the format string: each conversion specifier makes printf fetch the next argument, in order, with the type the specifier names (int for %c and %d, double for %f), exactly like va_arg. Then change args so a string is passed where %d expects an int, and see the mismatch flagged as undefined behaviour.' },
    program: { realOnly: true, note: 'Runs for real. Step into sum and watch v take each argument in turn. In logmsg, c (a char) and f (a float) arrive as an int and a double because of the default argument promotions. show_words walks the same list twice using va_copy.', code: `#include <stdio.h>
#include <stdarg.h>

// Sum \`count\` int arguments. The callee cannot discover how many arguments
// were passed or their types: the fixed parameter \`count\` tells it.
int sum(int count, ...) {
    va_list ap;
    va_start(ap, count);             // start after the last named parameter
    int total = 0;
    for (int i = 0; i < count; i++) {
        int v = va_arg(ap, int);     // fetch the next argument as an int
        printf("  arg %d = %d\\n", i, v);
        total += v;
    }
    va_end(ap);
    return total;
}

// A printf-like logger: forwards its variable arguments to vfprintf.
// The format attribute (a GCC extension) lets -Wall check the call sites.
__attribute__((format(printf, 2, 3)))
void logmsg(const char *level, const char *fmt, ...) {
    va_list ap;
    va_start(ap, fmt);
    printf("[%s] ", level);
    vprintf(fmt, ap);                // the v-version takes a va_list
    va_end(ap);
    putchar('\\n');
}

// Walk the same arguments twice with va_copy: count them, then print them.
void show_words(const char *first, ...) {
    va_list ap, ap2;
    va_start(ap, first);
    va_copy(ap2, ap);
    int n = 1;
    while (va_arg(ap, char *) != NULL) n++;     // NULL ends the list
    va_end(ap);
    printf("%d words:", n);
    printf(" %s", first);
    for (char *w = va_arg(ap2, char *); w != NULL; w = va_arg(ap2, char *))
        printf(" %s", w);
    va_end(ap2);
    putchar('\\n');
}

int main(void) {
    printf("sum = %d\\n", sum(3, 10, 20, 12));
    char c = 'A';
    short s = -5;
    float f = 1.5f;
    // c and s are promoted to int, f to double, before the call
    logmsg("info", "c=%c s=%d f=%.2f", c, s, f);
    logmsg("warn", "%s has %d ports", "Ethernet0", 48);
    show_words("vlan", "acl", "route", (char *)NULL);
    return 0;
}
` },
    internals: [
      'On x86-64 Linux (System V ABI) variadic arguments are passed exactly like normal ones: the first six integer/pointer arguments in rdi, rsi, rdx, rcx, r8, r9 and the first eight floating-point ones in xmm0–xmm7, the rest on the stack. The one extra rule: the caller puts in al the number of vector registers used, so the callee knows whether it must save xmm registers.',
      'The callee\'s prologue copies all six integer registers (and, if al is nonzero, the xmm registers) into a **register save area** in its stack frame. `va_list` is an array of one struct: `gp_offset` and `fp_offset` (how far into the save area the next integer and floating-point arguments are), `overflow_arg_area` (the next stack argument) and `reg_save_area`. va_start fills it in; in the debug program\'s disassembly (gcc 13.3) you can see `mov DWORD PTR [rbp-0xcc],0x30`, which sets fp_offset to 48, the start of the xmm part. va_arg(ap, int) reads at gp_offset and adds 8, or switches to the stack area once 48 bytes are used.',
      'This is why a type mismatch gives garbage rather than a clean error: `va_arg(ap, double)` for an argument passed as int reads an xmm slot the caller never filled, and `va_arg(ap, char *)` for an int argument reinterprets whatever is in that integer slot as a pointer. printf("%s", 42) typically crashes this way.',
      'C17 7.16.1.1 makes va_arg undefined if there is no next argument or if the requested type is not compatible with the promoted type of the actual argument. There are two exceptions: a signed and the corresponding unsigned integer type (if the value fits both), and `void *` versus a pointer to a character type. A bare `NULL` as a sentinel is a trap on some systems because NULL may be the int 0; cast it, `(char *)NULL`, as the program does.',
      'Passing a `va_list` to `vprintf` consumes it: after the call the value of ap is indeterminate, so you may only `va_end` it. To use the same arguments twice (for example vsnprintf once to measure the length, then again to write), `va_copy` first. Each va_start and va_copy must be matched by va_end in the same function.',
      'When the type named in va_arg can never match (char, short, float), gcc knows the behaviour is undefined: it warns "\'char\' is promoted to \'int\' when passed through \'...\'" and, as the note says, "if this code is reached, the program will abort". gcc 13.3 really replaces the fetch with a `ud2` instruction, which raises SIGILL. The debug exercise shows it.',
    ],
    experiments: [
      'Call `sum(5, 1, 2, 3)` (count larger than the arguments passed). The extra va_arg calls read leftover register or stack contents: undefined behaviour. Note that gcc gives no warning.',
      'Call `logmsg("info", "%d", "oops")`. Thanks to the format attribute, -Wall now reports a format warning on your own function. Remove the attribute line and compile again: the warning disappears, the bug does not.',
      'Write `double avg(int n, ...)` that reads n doubles. Call it as `avg(3, 1, 2, 3)` and explain the wrong result (ints were passed, doubles were read), then fix the call with 1.0, 2.0, 3.0.',
      'In the lab, set fmt to "%s=%d" and args to `"vlan", 10, 20`. The extra argument is ignored (allowed by the standard). Then remove the 10 and see the missing-argument case.',
    ],
    debug: {
      brief: 'print_chars should print abc. Compilation gives a warning, and the program is killed by SIGILL (illegal instruction) right after "printing 3 characters:". Read the warning and the note under it.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdarg.h>

// Print \`count\` characters passed as variable arguments.
void print_chars(int count, ...) {
    va_list ap;
    va_start(ap, count);
    for (int i = 0; i < count; i++) {
        char c = va_arg(ap, char);       // BUG: a char argument arrives as an int
        putchar(c);
    }
    va_end(ap);
    putchar('\\n');
}

int main(void) {
    printf("printing 3 characters:\\n");
    fflush(stdout);
    print_chars(3, 'a', 'b', 'c');
    return 0;
}
`,
      hint: 'What type does a char argument have after it passes through ... ?',
      rootCause: "The default argument promotions convert each char argument to int before the call, so the type requested by va_arg(ap, char) is never compatible with what was passed: undefined behaviour. gcc 13.3 detects this, warns ('char' is promoted to 'int' when passed through '...'; if this code is reached, the program will abort) and compiles the va_arg into a ud2 trap instruction, so the program dies with SIGILL.",
      fix: 'Fetch the promoted type and convert: `char c = (char)va_arg(ap, int);`. The same applies to short (read int) and float (read double).',
    },
    quiz: [
      { q: 'A float variable f is passed to printf("%f", f). What does printf receive?', options: ['A float', 'A double: the default argument promotions convert it', 'An int', 'A pointer to f'], answer: 1, explain: 'Arguments matching ... are promoted: float → double, char/short → int. That is why %f serves both float and double in printf (scanf is different: it receives pointers).' },
      { q: 'How does a variadic function know how many arguments it received?', options: ['va_start counts them', 'From va_arg returning NULL at the end', 'It cannot: the caller must say so, via a count, a format string or a sentinel', 'From the hidden register al'], answer: 2, explain: 'Nothing in the call tells the callee the count. al on x86-64 only says how many vector registers carry arguments, an ABI detail for va_start.' },
      { q: 'After vprintf(fmt, ap) returns, what may you do with ap?', options: ['Call va_arg to continue', 'Pass it to vprintf again', 'Only va_end it (use va_copy beforehand to keep a copy)', 'Nothing, not even va_end'], answer: 2, explain: 'The v-function consumed the list; ap is indeterminate. Take a va_copy before the call if you need the arguments again, and va_end both.' },
      { q: 'Which va_arg call is correct for an argument passed as a short?', options: ['va_arg(ap, short)', 'va_arg(ap, int)', 'va_arg(ap, long)', 'va_arg(ap, short *)'], answer: 1, explain: 'short is promoted to int. va_arg(ap, short) is undefined behaviour (gcc turns it into a trap).' },
    ],
    practical: { task: 'Change the call to sum(4, 10, 20, 12, 8). What total is printed?', accept: ['50', 'sum = 50'], hint: 'The count says four arguments follow.', explain: '10 + 20 + 12 + 8 = 50. The count is the only way sum knows to read four values.' },
  }),

  L({
    id: 'm6-time-signal', title: 'time.h and signal.h: calendar time, processor time and signals',
    summary: 'time_t, struct tm, gmtime/localtime/mktime/strftime and clock; then signals: signal, sigaction, raise, and exactly what a signal handler may safely do.',
    prerequisites: ['m3-functions', 'm3-struct', 'm3-ub'],
    intro: [
      '`<time.h>` deals with two different clocks. **Calendar time** is the date and time of day: `time(NULL)` returns it as a `time_t`, which on Linux is a 64-bit count of seconds since 1970-01-01 00:00:00 UTC (the **Unix epoch**). **Processor time** is how much CPU time your program has used: `clock()` returns it in units of `CLOCKS_PER_SEC`. Logs, timestamps on routes and counters, timeouts and benchmarks all use them.',
      'A `time_t` is easy to store and subtract but hard to read, so the library converts it to a **broken-down time**, `struct tm`, with fields for year, month, day, hour, minute, second, weekday and day of the year. `gmtime` converts to UTC, `localtime` to the local time zone, `mktime` converts a local `struct tm` back to `time_t`, and `strftime` formats a `struct tm` as text using codes such as `%Y-%m-%d`. The field conventions are a classic source of bugs: `tm_year` counts from **1900** and `tm_mon` runs from **0** (January) to 11.',
      'A **signal** is an asynchronous notification delivered to a process: Ctrl-C sends SIGINT, a bad pointer access raises SIGSEGV, `kill` sends SIGTERM, `abort()` raises SIGABRT. `<signal.h>` lets you choose what happens: the default action (often terminate), ignore it (`SIG_IGN`), or run a **handler** function you supply. ISO C provides `signal(sig, handler)` and `raise(sig)`; POSIX adds `sigaction`, which specifies the behaviour precisely and is what real programs should use.',
      'A handler can run **between any two instructions** of your program, even in the middle of `printf` or `malloc` updating their internal data. So the standard allows a handler to do almost nothing: assign to a variable of type **volatile sig_atomic_t** (or use a lock-free atomic), and call a handful of functions. POSIX widens this to a list of **async-signal-safe** functions such as `write` and `_exit`; `printf`, `malloc` and `exit` are not on it. The safe pattern is the one in the program: the handler sets a flag, and the main code checks the flag and does the real work.',
    ],
    terms: [
      { term: 'Calendar time / time_t', meaning: 'The current date and time; on Linux a signed 64-bit count of seconds since the Unix epoch (ISO C only says "a real type").' },
      { term: 'Unix epoch', meaning: '1970-01-01 00:00:00 UTC, time_t value 0 on POSIX systems.' },
      { term: 'Broken-down time (struct tm)', meaning: 'Separate fields: tm_year (since 1900), tm_mon (0–11), tm_mday (1–31), tm_hour, tm_min, tm_sec, tm_wday (0 = Sunday), tm_yday (0–365), tm_isdst.' },
      { term: 'UTC vs local time', meaning: 'gmtime gives Coordinated Universal Time; localtime applies the time zone (TZ) and daylight saving rules.' },
      { term: 'Processor time / clock()', meaning: 'CPU time used by the program, in CLOCKS_PER_SEC units (POSIX fixes CLOCKS_PER_SEC at 1 000 000). Not wall-clock time.' },
      { term: 'Signal', meaning: 'An asynchronous notification (SIGINT, SIGTERM, SIGSEGV, …) that interrupts the normal flow of a process.' },
      { term: 'Signal handler', meaning: 'A function void h(int signo) that runs when the signal is delivered.' },
      { term: 'volatile sig_atomic_t', meaning: 'An integer type that can be read and written atomically with respect to signals; the one object type a handler may portably assign.' },
      { term: 'Async-signal-safe', meaning: 'Safe to call from a signal handler: the function cannot be broken by being interrupted and re-entered. POSIX lists them; printf and malloc are not.' },
      { term: 'sigaction', meaning: 'The POSIX call that installs a handler with explicit flags and a mask of signals blocked while it runs.' },
    ],
    program: { realOnly: true, note: 'Runs for real. The date conversions use a fixed timestamp, so their output is the same every run; time(NULL) differs each run, so the program only reports that it succeeded. Step over raise(SIGUSR1): the handler runs inside that call (raise is synchronous) and sets got_signal. mktime uses the local time zone (the sandbox sets no TZ, so normally UTC); the 30-day difference is the same in any zone because both values are taken with tm_isdst = 0.', code: `#define _POSIX_C_SOURCE 200809L      // for sigaction (POSIX, not ISO C)
#include <stdio.h>
#include <time.h>
#include <signal.h>
#include <string.h>

// The only object a handler may portably write: volatile sig_atomic_t.
static volatile sig_atomic_t got_signal = 0;

static void on_signal(int signo) {
    got_signal = signo;              // record it; do the real work outside the handler
}

int main(void) {
    // ---- time.h ----
    time_t fixed = 1700000000;       // a fixed moment: seconds since 1970-01-01 00:00 UTC
    struct tm tmv;
    struct tm *g = gmtime(&fixed);   // broken-down UTC time (points to a static object)
    tmv = *g;                        // copy it before the next gmtime/localtime call
    char buf[64];
    size_t n = strftime(buf, sizeof buf, "%Y-%m-%d %H:%M:%S UTC (%A)", &tmv);
    printf("%lld -> %s [%zu chars]\\n", (long long)fixed, buf, n);
    printf("tm_year=%d (years since 1900), tm_mon=%d (0 = January), tm_yday=%d\\n",
           tmv.tm_year, tmv.tm_mon, tmv.tm_yday);

    tmv.tm_isdst = 0;
    time_t base = mktime(&tmv);      // note: mktime reads tmv as LOCAL time
    tmv.tm_mday += 30;               // day 44 of November is out of range...
    time_t later = mktime(&tmv);     // ...mktime normalizes it and fixes tmv
    strftime(buf, sizeof buf, "%Y-%m-%d", &tmv);
    printf("30 days later: %s, difftime = %.0f s\\n", buf, difftime(later, base));

    time_t now = time(NULL);         // the current calendar time
    clock_t used = clock();          // processor time used by this program so far
    printf("time(NULL) succeeded: %s; clock() succeeded: %s\\n",
           now != (time_t)-1 ? "yes" : "no", used != (clock_t)-1 ? "yes" : "no");

    // ---- signal.h ----
    struct sigaction sa;
    memset(&sa, 0, sizeof sa);
    sa.sa_handler = on_signal;
    sigemptyset(&sa.sa_mask);
    sigaction(SIGUSR1, &sa, NULL);
    printf("raising SIGUSR1 (%d)...\\n", SIGUSR1);
    raise(SIGUSR1);                  // deliver a signal to ourselves
    if (got_signal) printf("handler ran: got_signal = %d\\n", (int)got_signal);

    signal(SIGINT, SIG_IGN);         // ignore Ctrl-C (the ISO C interface)
    raise(SIGINT);
    printf("SIGINT was ignored, still running\\n");
    return 0;
}
` },
    internals: [
      '`gmtime` and `localtime` return a pointer to a **static** `struct tm` that the next call (of either function) may overwrite; glibc uses one shared object. The program copies the result (`tmv = *g`) before anything else; the debug exercise shows what happens if you do not. POSIX provides re-entrant versions, `gmtime_r` and `localtime_r`, that write into a struct you supply, and C23 adopted them; prefer them in threaded code.',
      '`mktime` reads the struct as **local time**, ignores tm_wday and tm_yday, and **normalizes** out-of-range fields: day 44 of November becomes 14 December, and it rewrites the struct with the corrected fields. This makes date arithmetic easy (add to tm_mday, call mktime). It returns (time_t)-1 if the time cannot be represented. `difftime(t1, t0)` returns the difference in seconds as a double, which is the portable way to subtract time_t values.',
      '`strftime(buf, size, fmt, tm)` returns the number of characters written **not counting** the terminating NUL, or **0 if the result did not fit**, in which case the buffer contents are indeterminate. The program\'s "[33 chars]" is that return value. A 32-bit signed time_t overflows on 2038-01-19 03:14:07 UTC (the "Y2038" problem); x86-64 Linux has always used a 64-bit time_t.',
      'With `sigaction`, you fill a `struct sigaction`: `sa_handler` (the function, or SIG_IGN/SIG_DFL), `sa_mask` (signals blocked while the handler runs) and `sa_flags` (for example SA_RESTART, which makes interrupted system calls such as read restart instead of failing with EINTR). The older `signal()` leaves those choices to the implementation: historically System V reset the handler to SIG_DFL after one delivery, while BSD kept it installed. glibc gives BSD semantics by default, but System V semantics when compiled in a strict mode (such as -std=c17, or with only _POSIX_C_SOURCE defined as in this program) where _DEFAULT_SOURCE is not defined. That ambiguity is why POSIX code uses sigaction.',
      'C17 7.14.1.1 is strict: if a signal arrives other than through abort or raise, the behaviour is undefined if the handler refers to any object with static or thread storage duration other than by **assigning** to a `volatile sig_atomic_t` (or using a lock-free atomic object), or calls any standard library function except abort, _Exit, quick_exit and signal for the same signal. The reason is re-entrancy: if the signal interrupts malloc while it holds its internal lock, and the handler calls printf, which calls malloc, the process can deadlock or corrupt the heap.',
      '`volatile` forces every read of the flag to go to memory, so a loop such as `while (!got_signal) pause();` sees the handler\'s write. `sig_atomic_t` (an int on Linux) guarantees the write cannot be seen half-done. Returning from a handler for a computational exception (SIGFPE, SIGILL, SIGSEGV) is undefined; such handlers usually log with write() and call _exit.',
    ],
    experiments: [
      'Change the strftime format to "%d/%m/%Y %H:%M" and to "%j" (day of the year, 001–366). Compare %j with tm_yday printed by the program (tm_yday counts from 0).',
      'Make the strftime buffer `char buf[10]` and print n. strftime returns 0 because the text does not fit; do not print buf in that case.',
      'Comment out the sigaction call and run again. raise(SIGUSR1) now takes the default action for SIGUSR1, which terminates the process: the last lines are never printed.',
      'Inside on_signal add `write(1, "in handler\\n", 11);` (include <unistd.h>). write is async-signal-safe; printf would not be.',
    ],
    debug: {
      brief: 'The program should print 2023 as the start year and 2025 as the end year, but it prints 2025 twice. The arithmetic (days apart) is correct.',
      realOnly: true,
      code: `#include <stdio.h>
#include <time.h>

// Print how many days lie between two timestamps, and both dates.
int main(void) {
    time_t start = 1700000000;           // 2023-11-14 UTC
    time_t end = 1735689600;             // 2025-01-01 UTC
    struct tm *a = gmtime(&start);
    struct tm *b = gmtime(&end);         // BUG: reuses the same static struct tm
    printf("start year: %d\\n", a->tm_year + 1900);
    printf("end year:   %d\\n", b->tm_year + 1900);
    printf("same object? %s\\n", a == b ? "yes" : "no");
    printf("days apart: %.0f\\n", difftime(end, start) / 86400);
    return 0;
}
`,
      hint: 'Compare the two pointers a and b. Where does gmtime put its result?',
      rootCause: 'gmtime returns a pointer to one static struct tm. The second call overwrote it with the 2025 date, and a and b point to the same object (the program prints "same object? yes"). difftime works on the time_t values, which were never shared.',
      fix: 'Copy the struct right after each call (`struct tm ta = *gmtime(&start);`) or use POSIX `gmtime_r(&start, &ta)`, which fills your own struct and is also thread-safe.',
    },
    quiz: [
      { q: 'For 2023-11-14, what are tm_year and tm_mon?', options: ['2023 and 11', '123 and 10', '23 and 11', '123 and 11'], answer: 1, explain: 'tm_year counts years since 1900 (2023 - 1900 = 123) and tm_mon counts from 0, so November is 10. The program prints exactly these values.' },
      { q: 'A SIGINT handler calls printf("bye\\n"). Why is that wrong?', options: ['printf cannot print in a handler', 'The signal may arrive while the program is inside printf or malloc, and re-entering them can deadlock or corrupt state', 'Handlers cannot have arguments', 'SIGINT cannot be caught'], answer: 1, explain: 'printf is not async-signal-safe. Set a volatile sig_atomic_t flag in the handler, or call write(), which is on the POSIX async-signal-safe list.' },
      { q: 'What does clock() measure?', options: ['Wall-clock time since 1970', 'Wall-clock time since the program started', 'Processor time used by the program', 'Time until the next signal'], answer: 2, explain: 'clock() returns processor (CPU) time in CLOCKS_PER_SEC units. A program that sleeps uses almost no processor time. For wall-clock intervals use time(), or POSIX clock_gettime(CLOCK_MONOTONIC, …).' },
      { q: 'strftime returns 0. What do you know?', options: ['The time was 1970-01-01', 'The output did not fit in the buffer (or was empty) and the buffer contents are indeterminate', 'The format was valid and printed nothing important', 'errno is set to ERANGE'], answer: 1, explain: 'strftime returns the length without the NUL, or 0 when the result does not fit. (A format that legitimately produces an empty string also returns 0.)' },
    ],
    practical: { task: 'Run the program. On which day of the week was the fixed timestamp 1700000000?', accept: ['tuesday', 'tue'], hint: 'Look at the %A part of the first line.', explain: '1700000000 is 2023-11-14 22:13:20 UTC, a Tuesday; strftime\'s %A prints the full weekday name in the C locale.' },
  }),

  L({
    id: 'm6-stdatomic', title: 'stdatomic.h: atomic operations without locks',
    summary: 'atomic_int, atomic_fetch_add, compare-and-exchange and atomic_flag; what a data race is, why atomic load + atomic store is still not an atomic increment, and the x86-64 instructions behind it.',
    level: 'advanced',
    prerequisites: ['m3-functions', 'm3-ub'],
    intro: [
      'When two threads update the same variable, `counter++` is not one step. The CPU **reads** the value, **adds** 1 in a register and **writes** it back. If the other thread writes in between, one of the increments is lost. Worse, in C this is a **data race**, and a data race on a non-atomic object is **undefined behaviour**, not merely a wrong count.',
      '`<stdatomic.h>` (C11) provides **atomic types** whose operations are **indivisible**: no other thread can observe or interleave with half of one. `atomic_int counter;` (or `_Atomic int counter;`) declares one; `atomic_fetch_add(&counter, 1)` performs the whole read-add-write as one operation and returns the old value. `atomic_load` and `atomic_store` read and write; `++` and `+=` on an atomic object are also atomic read-modify-writes.',
      'The most powerful primitive is **compare-and-exchange** (CAS): `atomic_compare_exchange_strong(&x, &expected, desired)` stores `desired` only if x still equals `expected`, and returns true. If x had changed, it returns false and copies the current value into `expected`, so you can retry. Lock-free stacks, reference counts and sequence counters are built on CAS loops.',
      '`atomic_flag` is the simplest atomic type, the only one the standard guarantees to be **lock-free**. `atomic_flag_test_and_set` sets it and returns the old value, which is enough to build a **spinlock**, as the program does. Atomics are used for counters (packet and byte statistics in network daemons), flags between threads, and in kernels and drivers, which have their own equivalents (`atomic_t`, `READ_ONCE`).',
      'Each operation also has a **memory order**. The default, `memory_order_seq_cst`, is the strongest and the easiest to reason about. The `_explicit` variants accept weaker orders (`relaxed`, `acquire`, `release`, `acq_rel`) that can be faster but need careful reasoning; the Linux system programming module covers memory ordering in depth.',
    ],
    terms: [
      { term: 'Atomic operation', meaning: 'An operation that other threads see either completely done or not started, never half-done.' },
      { term: 'Data race', meaning: 'Two threads access the same non-atomic object, at least one writes, and nothing orders the accesses. Undefined behaviour in C11 and later.' },
      { term: 'Read-modify-write (RMW)', meaning: 'An operation that reads a value, computes a new one and writes it, such as fetch_add or CAS. Atomic only if done as one operation.' },
      { term: '_Atomic / atomic_int', meaning: 'The type qualifier/specifier for atomic objects; atomic_int is a typedef for _Atomic int.' },
      { term: 'atomic_fetch_add', meaning: 'Atomically add to an atomic object and return its previous value.' },
      { term: 'Compare-and-exchange (CAS)', meaning: 'Atomically: if obj == expected, store desired and return true; else load obj into expected and return false. The weak form may fail spuriously.' },
      { term: 'atomic_flag', meaning: 'A boolean atomic type with test_and_set and clear; always lock-free.' },
      { term: 'Lock-free', meaning: 'Implemented with atomic CPU instructions rather than a hidden lock. atomic_is_lock_free reports it.' },
      { term: 'Spinlock', meaning: 'A lock acquired by repeatedly trying an atomic test-and-set until it succeeds.' },
      { term: 'Memory order', meaning: 'How an atomic operation orders surrounding ordinary memory accesses. Default: memory_order_seq_cst.' },
      { term: '<threads.h>', meaning: 'C11 threads: thrd_create, thrd_join, mtx_lock… In glibc since 2.28; since 2.34 no -pthread flag is needed to link.' },
    ],
    program: { realOnly: true, note: 'Runs for real with two C11 threads. The step view follows main: step over thrd_create/thrd_join and the workers run 100 000 iterations each in the background. Both counters must equal 200000; the atomic operations guarantee it on any machine.', code: `#include <stdio.h>
#include <stdatomic.h>
#include <threads.h>

#define N 100000

atomic_int hits = 0;                 // _Atomic int: every operation on it is atomic
atomic_flag lock = ATOMIC_FLAG_INIT; // the one type guaranteed lock-free
long guarded = 0;                    // protected by the spinlock below

int worker(void *arg) {
    (void)arg;
    for (int i = 0; i < N; i++) {
        atomic_fetch_add(&hits, 1);              // one indivisible read-modify-write
        while (atomic_flag_test_and_set(&lock))  // spin until we own the lock
            ;
        guarded++;                               // only one thread at a time here
        atomic_flag_clear(&lock);                // release
    }
    return 0;
}

int main(void) {
    // Single-threaded tour of the operations
    atomic_int x = 5;
    int old = atomic_fetch_add(&x, 3);           // returns the OLD value
    printf("fetch_add: old=%d new=%d\\n", old, atomic_load(&x));
    int expected = 8;
    _Bool ok = atomic_compare_exchange_strong(&x, &expected, 100);
    printf("CAS(expect 8 -> 100): %s, x=%d\\n", ok ? "succeeded" : "failed", atomic_load(&x));
    expected = 8;
    ok = atomic_compare_exchange_strong(&x, &expected, 7);
    printf("CAS(expect 8 -> 7): %s, x=%d, expected now=%d\\n", ok ? "succeeded" : "failed", atomic_load(&x), expected);
    printf("atomic_int lock-free: %s\\n", atomic_is_lock_free(&x) ? "yes" : "no");

    // Two threads, each adding N
    thrd_t t1, t2;
    thrd_create(&t1, worker, NULL);
    thrd_create(&t2, worker, NULL);
    thrd_join(t1, NULL);
    thrd_join(t2, NULL);
    printf("atomic counter:  %d (expected %d)\\n", atomic_load(&hits), 2 * N);
    printf("spinlock counter: %ld (expected %d)\\n", guarded, 2 * N);
    return 0;
}
` },
    internals: [
      'On x86-64 the atomic operations map to single instructions with a `lock` prefix, which makes the CPU hold the cache line exclusively for the whole read-modify-write. In this program, compiled by gcc 13.3 at -O0: `atomic_fetch_add(&hits, 1)` whose result is unused became `lock add DWORD PTR [rip+…],0x1`; the fetch_add whose old value is used became `lock xadd`; compare-exchange became `lock cmpxchg`; and atomic_flag_test_and_set became `xchg` on a byte (xchg with memory is implicitly locked).',
      'A plain `atomic_load` on x86-64 is an ordinary `mov`: aligned loads are already atomic on this architecture, and its strong memory model keeps them ordered. A sequentially consistent `atomic_store` is compiled to `xchg` (in the debug program\'s worker, `xchg DWORD PTR [rax],edx`), because x86 may otherwise let a later load pass an earlier store. On ARM64 the same C code becomes `ldadd`/`ldaxr`/`stlxr` instructions: the source is portable, the instructions are not.',
      'Atomicity is per operation. `v = atomic_load(&c); atomic_store(&c, v + 1);` is two atomic operations with a gap between them, and another thread can increment c inside that gap; both threads then store the same v + 1 and one increment is lost. There is no data race (no UB), just a logic race. Use one RMW operation (fetch_add, CAS loop) for read-modify-write.',
      'CAS writes back to `expected` on failure, which makes the retry loop short: `int old = atomic_load(&x); while (!atomic_compare_exchange_weak(&x, &old, old * 2)) { }` recomputes from the fresh old value on each failure. The weak form may fail even when the values are equal (on load-linked/store-conditional machines like ARM), which is fine inside a loop and can be cheaper.',
      'Atomics are an optional C11 feature: an implementation that lacks them defines `__STDC_NO_ATOMICS__`. GCC on Linux supports them; `atomic_is_lock_free` reports true for int-sized objects on x86-64. Large atomic types (say a 64-byte struct) are implemented with a hidden lock in libatomic and are not lock-free.',
      'A spinlock built on atomic_flag, as in the program, burns CPU while waiting and is only appropriate for very short critical sections. User-space programs usually prefer a mutex (`mtx_lock` or `pthread_mutex_lock`), which makes a waiting thread sleep in the kernel. Kernels use spinlocks where sleeping is not allowed (interrupt handlers).',
    ],
    experiments: [
      'Replace `atomic_fetch_add(&hits, 1);` with `hits++;`. The result stays 200000: ++ on an _Atomic object is an atomic read-modify-write.',
      'Change `atomic_int hits` to plain `int hits` and use `hits++`. Run several times: the result is usually below 200000 on a multi-core machine and varies between runs. That is a data race, which is undefined behaviour even when the number happens to look right.',
      'Remove the spinlock (the while loop and atomic_flag_clear) around `guarded++` and compare the guarded counter with the atomic one.',
      'Write a CAS loop that atomically doubles x: load old, then `while (!atomic_compare_exchange_weak(&x, &old, old * 2)) { }`. Print x before and after.',
    ],
    debug: {
      brief: 'Every access to counter is atomic, yet with two threads the final value is usually below 200000, and different on each run (this machine, 24 CPUs: 107843, 142574, 162666 in three runs). Pinned to one CPU it printed 200000. The test only checks that it runs: the exact number depends on scheduling.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdatomic.h>
#include <threads.h>

#define N 100000

atomic_int counter = 0;

// Each thread adds 1, N times. Every single load and store is atomic...
int worker(void *arg) {
    (void)arg;
    for (int i = 0; i < N; i++) {
        int v = atomic_load(&counter);       // read
        atomic_store(&counter, v + 1);       // BUG: another thread may have written in between
    }
    return 0;
}

int main(void) {
    thrd_t t1, t2;
    thrd_create(&t1, worker, NULL);
    thrd_create(&t2, worker, NULL);
    thrd_join(t1, NULL);
    thrd_join(t2, NULL);
    printf("counter = %d (expected %d)\\n", atomic_load(&counter), 2 * N);
    return 0;
}
`,
      hint: 'Count the atomic operations per increment. What can another thread do between them?',
      rootCause: 'Each increment is an atomic load followed by an atomic store: two indivisible operations, not one. Between them the other thread can load the same old value; both then store old + 1, and one increment disappears. On one CPU a thread switch rarely lands in that two-instruction gap, which is why the bug hides on single-core machines and in light testing.',
      fix: 'Use a single read-modify-write: `atomic_fetch_add(&counter, 1);` (or `counter++` on the atomic_int). For updates that cannot be expressed as one built-in operation, use a compare-exchange loop or a mutex.',
    },
    quiz: [
      { q: 'x is an atomic_int holding 5. What does atomic_fetch_add(&x, 3) return, and what is x afterwards?', options: ['8 and 8', '5 and 8', '3 and 8', '5 and 5'], answer: 1, explain: 'fetch_add returns the OLD value (5) and atomically stores 5 + 3. The program prints fetch_add: old=5 new=8.' },
      { q: 'x is 100, expected is 8. atomic_compare_exchange_strong(&x, &expected, 7) returns false. What are x and expected now?', options: ['x = 7, expected = 8', 'x = 100, expected = 100', 'x = 100, expected = 8', 'x = 7, expected = 100'], answer: 1, explain: 'The comparison failed, so x is unchanged and the current value 100 is written into expected, ready for a retry. The program shows the same.' },
      { q: 'Two threads each run plain_int++ 1000 times on a shared non-atomic int. What does C say about the result?', options: ['It is exactly 2000', 'It is between 1000 and 2000', 'The behaviour is undefined (a data race)', 'It is 1000'], answer: 2, explain: 'Unsynchronized concurrent accesses with a write to a non-atomic object are a data race: undefined behaviour. In practice you usually see lost updates, but the standard promises nothing.' },
      { q: 'Which instruction did gcc 13.3 generate for atomic_fetch_add on x86-64 when the old value is used?', options: ['mov', 'lock xadd', 'add', 'mfence'], answer: 1, explain: 'lock xadd exchanges and adds atomically, leaving the old value in the register. When the result is unused gcc emits lock add instead.' },
    ],
    practical: { task: 'In the program, after the failed CAS (expect 8 -> 7), what value does expected hold?', accept: ['100'], hint: 'On failure CAS copies the current value of x into expected.', explain: 'x was 100 after the first successful CAS, so the second CAS fails and loads 100 into expected.' },
  }),

  L({
    id: 'm6-misc-headers', title: 'inttypes.h, wchar.h, locale.h and setjmp.h',
    summary: 'Printing fixed-width integers portably with PRId64, wide characters and multibyte strings, what locales change, and non-local jumps with setjmp/longjmp and their restrictions.',
    prerequisites: ['m3-fixedwidth', 'm3-printf', 'm3-strings', 'm1-text'],
    intro: [
      '**inttypes.h** solves a printing problem. `int64_t` is `long` on x86-64 Linux but `long long` on 32-bit Linux and on Windows, so no single `%ld` or `%lld` is right everywhere. The header defines string macros with the right length modifier for each fixed-width type: `PRId64`, `PRIu32`, `PRIx64` for printf and `SCNd64` and friends for scanf. You use them with **string literal concatenation**: `"rx = %" PRId64 "\\n"`. It also gives `intmax_t` helpers: `strtoimax`, `imaxabs`, and the `%jd` specifier.',
      '**wchar.h** handles text as **wide characters**. A `wchar_t` holds one whole character code: 4 bytes (UTF-32) on Linux, 2 bytes (UTF-16) on Windows. A **multibyte string** is ordinary `char` text in which one character may take several bytes, such as UTF-8, where é is C3 A9. Functions like `mbstowcs` (in `<stdlib.h>`) and `mbrtowc` convert multibyte to wide, `wcslen` counts wide characters, and `L"…"` writes a wide string literal.',
      '**locale.h** selects the **locale**: the rules for character classes, the multibyte encoding, the decimal point, currency, date names and sorting. Every program starts in the "C" locale. `setlocale(LC_ALL, "")` adopts the user\'s environment (LANG, LC_ALL); `setlocale(LC_ALL, "C.UTF-8")` asks for a specific one and returns NULL if it is not installed. Multibyte conversion of UTF-8 only works in a UTF-8 locale.',
      '**setjmp.h** provides a non-local jump. `setjmp(env)` saves the current execution context and returns 0. Later, possibly deep inside nested calls, `longjmp(env, val)` restores that context, so setjmp appears to **return a second time**, now with val (never 0). It is C\'s closest thing to throwing an exception, used for error recovery in parsers, interpreters (Lua) and libraries such as libpng.',
    ],
    terms: [
      { term: 'PRId64, PRIx32, SCNd64…', meaning: 'Macros from <inttypes.h> that expand to the printf/scanf conversion text for a fixed-width type, e.g. PRId64 is "ld" on x86-64 Linux.' },
      { term: 'String literal concatenation', meaning: 'Adjacent string literals are joined at compile time: "%" "ld" becomes "%ld".' },
      { term: 'intmax_t / %jd', meaning: 'The widest signed integer type, printed with the j length modifier.' },
      { term: 'wchar_t', meaning: 'An integer type that can hold any character code of the supported locales; 32 bits on Linux.' },
      { term: 'Multibyte string', meaning: 'char text where one character may occupy several bytes (UTF-8).' },
      { term: 'Wide string, L"…"', meaning: 'An array of wchar_t, one element per character, ending with L\'\\0\'.' },
      { term: 'Locale category', meaning: 'Part of the locale: LC_CTYPE (characters), LC_NUMERIC (decimal point), LC_TIME, LC_COLLATE, LC_MONETARY; LC_ALL means all.' },
      { term: 'jmp_buf', meaning: 'An array type holding a saved execution context (200 bytes on x86-64 glibc).' },
      { term: 'setjmp / longjmp', meaning: 'Save the context / jump back to it, making setjmp return again with a nonzero value.' },
      { term: 'Non-local jump', meaning: 'A transfer of control across function calls, skipping the normal returns of all the functions in between.' },
    ],
    lab: { id: 'm6-printf', props: { fmt: 'big = %ld, mask = 0x%08x', args: '-9000000000, 4294967040u' }, caption: 'This is the format string the program builds after the preprocessor expands PRId64 to "ld" and PRIx32 to "x" (their values on x86-64 Linux, printed by the program). Step through it: the l length modifier makes printf fetch a long, plain %x an unsigned int. On 32-bit Linux PRId64 would expand to "lld" instead.' },
    program: { realOnly: true, note: 'Runs for real. The first lines print what the PRI macros expand to on this platform. setlocale("C.UTF-8") succeeds in the sandbox (glibc has C.UTF-8 built in since 2.35); if it returned NULL, mbstowcs would fail and the program prints only the sizes. Step into parse_number("12x4") and watch longjmp return control straight to the setjmp line in main.', code: `#include <stdio.h>
#include <stdint.h>
#include <inttypes.h>
#include <wchar.h>
#include <locale.h>
#include <setjmp.h>
#include <stdlib.h>
#include <string.h>

static jmp_buf on_error;             // where to jump back to when parsing fails
static char bad_char;                // which character caused the failure

// Deep inside a parser: on bad input, jump straight back to the setjmp point.
static int parse_digit(char c) {
    if (c < '0' || c > '9') { bad_char = c; longjmp(on_error, 1); }   // never returns
    return c - '0';
}

static int parse_number(const char *s) {
    int v = 0;
    for (; *s != '\\0'; s++) v = v * 10 + parse_digit(*s);
    return v;
}

int main(void) {
    // ---- inttypes.h: printf/scanf macros for the fixed-width types ----
    int64_t big = -9000000000;
    uint32_t mask = 0xFFFFFF00u;
    printf("PRId64 expands to \\"%s\\", PRIx32 to \\"%s\\"\\n", PRId64, PRIx32);
    printf("big = %" PRId64 ", mask = 0x%08" PRIx32 "\\n", big, mask);
    int64_t parsed;
    int got = sscanf("123456789012", "%" SCNd64, &parsed);
    printf("sscanf matched %d item: %" PRId64 "\\n", got, parsed);
    intmax_t im = strtoimax("-42", NULL, 10);
    printf("strtoimax: %jd, INTMAX_MAX = %jd\\n", im, INTMAX_MAX);

    // ---- locale.h: every program starts in the "C" locale ----
    printf("startup locale: %s\\n", setlocale(LC_ALL, NULL));
    const char *loc = setlocale(LC_ALL, "C.UTF-8");
    printf("setlocale(LC_ALL, \\"C.UTF-8\\") -> %s\\n", loc ? loc : "NULL (not available)");
    printf("decimal point: \\"%s\\"\\n", localeconv()->decimal_point);

    // ---- wchar.h: multibyte (UTF-8 bytes) vs wide characters ----
    const char *utf8 = "caf\\xC3\\xA9";          // "café": é is 2 bytes in UTF-8
    wchar_t wide[16];
    size_t nw = mbstowcs(wide, utf8, 16);       // needs a UTF-8 locale
    printf("sizeof(wchar_t) = %zu, bytes = %zu, wide chars = %zu\\n",
           sizeof(wchar_t), strlen(utf8), nw);
    if (nw != (size_t)-1) printf("wide[3] = U+%04X, wcslen = %zu\\n", (unsigned)wide[3], wcslen(wide));

    // ---- setjmp.h: non-local jump for error recovery ----
    const char *inputs[] = {"2024", "12x4"};
    for (int i = 0; i < 2; i++) {
        if (setjmp(on_error) == 0) {            // 0 the first time; 1 when longjmp lands here
            printf("parse(\\"%s\\") = %d\\n", inputs[i], parse_number(inputs[i]));
        } else {
            printf("parse(\\"%s\\") failed at '%c': longjmp came back here\\n", inputs[i], bad_char);
        }
    }
    return 0;
}
` },
    internals: [
      'The PRI macros are plain string literals chosen by the C library for the platform\'s type definitions. On x86-64 glibc `int64_t` is `long`, so PRId64 is "ld"; on 32-bit x86 it is `long long` and the macro is "lld". Using the wrong one is undefined behaviour even where the sizes happen to match, and -Wall (-Wformat) reports it, as the debug exercise shows.',
      'Wide and byte output must not be mixed on one stream: a FILE gets an **orientation** with its first I/O operation, and after printf has made stdout byte-oriented, calling wprintf on it is undefined (on this machine glibc 2.39 printed nothing and wprintf returned -1). Most Linux programs simply keep UTF-8 in char strings and convert only where they must count or classify characters. In the program, "café" is 5 bytes but 4 wide characters, and wide[3] is U+00E9.',
      '`setlocale` changes global state for the whole process. A changed LC_NUMERIC affects printf, scanf and strtod: in a German locale `printf("%.1f", 1.5)` prints "1,5", which breaks configuration files and network protocols that expect ".". Libraries therefore must not call setlocale themselves, and programs that need locale-independent numbers keep LC_NUMERIC at "C". Which named locales exist depends on the system; a minimal container may have only C, POSIX and C.UTF-8.',
      'On x86-64, setjmp stores the callee-saved registers (rbx, rbp, r12–r15), the stack pointer and the return address into the jmp_buf; glibc additionally scrambles the saved stack and instruction pointers ("pointer mangling") to make a corrupted jmp_buf harder to exploit. longjmp reloads them and returns into setjmp\'s caller. Nothing between is unwound: functions skipped by the jump never return, their cleanup code never runs, and memory they allocated leaks unless you track it.',
      'C17 7.13 restricts setjmp to a few contexts: the whole controlling expression of an if/switch/loop, one operand of a comparison with an integer constant in such an expression, the operand of `!`, or a whole expression statement. `int r = setjmp(env);` is therefore not allowed, which is why the program stores the bad character in a global and tests `if (setjmp(on_error) == 0)`. Two more rules: longjmp to a function that has already returned is undefined, and a non-volatile local variable of the function containing setjmp that is changed between setjmp and longjmp has an indeterminate value afterwards (it may have been in a register); declare such variables volatile.',
    ],
    experiments: [
      'Add `uint64_t total = 18446744073709551615u;` and print it with `"%" PRIu64`. Then print it with "%" PRId64 and explain the -1 (and the -Wformat warning).',
      'Change the setlocale argument to "de_DE.UTF-8". A minimal container such as the sandbox most likely does not have it installed; then setlocale returns NULL, the program stays in the C locale and mbstowcs returns (size_t)-1 for the é bytes.',
      'Change the input "12x4" to "1234" so no error occurs and see that setjmp returns only once (with 0).',
      'Make parse_number print a line before each digit. Then use bad input: the lines stop at the bad character and no "return" from parse_number ever happens.',
    ],
    debug: {
      brief: 'The counters print correctly on this x86-64 machine, but gcc -Wall reports two warnings, and the same code prints wrong values on some other platforms. Read the warnings.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdint.h>

int main(void) {
    int64_t rx_bytes = 5000000000;           // more than 32 bits
    uint64_t tx_bytes = 7000000000u;
    printf("rx=%lld tx=%llu\\n", rx_bytes, tx_bytes);   // BUG: wrong length modifier for int64_t
    return 0;
}
`,
      hint: 'What type is int64_t on x86-64 Linux, and what type does %lld expect?',
      rootCause: "int64_t is long on x86-64 Linux, but %lld expects long long and %llu expects unsigned long long. gcc 13.3 warns: format '%lld' expects argument of type 'long long int', but argument 2 has type 'int64_t' {aka 'long int'}. The mismatch is undefined behaviour; it prints the right numbers here only because long and long long are both 64-bit on this ABI. Changing to %ld would just move the bug to 32-bit systems, where int64_t is long long.",
      fix: 'Use the inttypes.h macros: `printf("rx=%" PRId64 " tx=%" PRIu64 "\\n", rx_bytes, tx_bytes);` (and #include <inttypes.h>). They expand to the correct modifier on every platform.',
    },
    quiz: [
      { q: 'What does "%" PRId64 "\\n" become on x86-64 Linux with glibc?', options: ['"%lld\\n"', '"%ld\\n"', '"%d\\n"', '"%I64d\\n"'], answer: 1, explain: 'int64_t is long there, so PRId64 is "ld" (the program prints it), and the literals are concatenated at compile time.' },
      { q: 'How many wide characters does mbstowcs produce for the UTF-8 bytes 63 61 66 C3 A9 ("café") in a UTF-8 locale?', options: ['5', '4', '2', '8'], answer: 1, explain: 'c, a, f and é: four characters. C3 A9 together encode é (U+00E9). The program prints wide chars = 4.' },
      { q: 'longjmp(env, 0) is called. What does the matching setjmp return?', options: ['0', '1', '-1', 'It never returns'], answer: 1, explain: 'setjmp returning 0 means "first time", so longjmp with 0 is turned into 1. Any nonzero value is passed through unchanged.' },
      { q: 'A program starts. Which locale is in effect before it calls setlocale?', options: ['The one in the LANG environment variable', '"C"', '"C.UTF-8"', 'None: locale functions fail until setlocale is called'], answer: 1, explain: 'C17 7.11.1.1: at program startup the equivalent of setlocale(LC_ALL, "C") is executed. Only setlocale(LC_ALL, "") adopts the environment.' },
    ],
    practical: { task: 'What is sizeof(wchar_t) in bytes on x86-64 Linux, as printed by the program?', accept: ['4', 'four'], hint: 'See the line starting with sizeof(wchar_t).', explain: 'glibc uses 32-bit wchar_t holding UTF-32 code points. On Windows it is 2 bytes (UTF-16), another reason wide-character code is hard to make portable.' },
  }),

  L({
    id: 'm6-impl-str', title: 'Implementing strlen, strcpy and strcmp',
    summary: 'Write the three core string functions yourself with pointers, and see why each one depends entirely on the \\0 terminator.',
    prerequisites: ['m3-strings', 'm3-functions', 'm6-string'],
    intro: [
      'A C string is not a type of its own. It is just an **array of char that ends with a byte of value 0**, written `\'\\0\'` and called the **terminator** (or NUL). The string "cat" occupies four bytes: `c`, `a`, `t`, `\\0`. Nothing stores the length anywhere. Every string function in `<string.h>` finds the end of a string the same way: by walking byte after byte until it meets the 0.',
      'In this lesson you write the three most used ones. **strlen** counts the characters before the terminator. **strcpy** copies a string, terminator included, into a destination array. **strcmp** compares two strings in dictionary order and returns a negative number, zero or a positive number. Each is only a few lines long, and writing them yourself is the best way to understand both their speed and their dangers.',
      'All three are written with **pointers**: a `char *` holds the address of one byte, `*p` reads that byte, and `p++` moves to the next byte. `p - s`, the difference of two pointers into the same array, is the number of elements between them. That is exactly the length strlen must return.',
      'None of these functions knows how big your arrays are. strlen keeps reading until it finds a 0, and strcpy keeps writing until it has copied one. If the terminator is missing, or the destination is too small, they run past the end of the array. That is **undefined behaviour**: the program may crash, print garbage, or silently overwrite other variables. Bounded versions (`strncpy`, `snprintf`) and careful size checks exist because of this.',
      'Real C libraries implement the same contracts much faster. glibc on x86-64 picks an SSE2/AVX2 version at program start that checks 16 or 32 bytes per instruction. The rules they obey are the same ones you implement here.',
    ],
    terms: [
      { term: 'Terminator, NUL, \'\\0\'', meaning: 'The byte with value 0 that marks the end of a C string. Not the same as the character \'0\' (value 48) or the null pointer NULL.' },
      { term: 'Pointer difference p - s', meaning: 'For two pointers into the same array, the number of elements between them. Its type is ptrdiff_t.' },
      { term: 'size_t', meaning: 'The unsigned type for sizes and lengths, returned by strlen and sizeof. 64 bits on x86-64 Linux. Printed with %zu.' },
      { term: 'Lexicographic order', meaning: 'Dictionary order: compare the first characters; if equal, compare the next ones; a shorter string that is a prefix of a longer one comes first.' },
      { term: 'unsigned char comparison', meaning: 'The C standard says strcmp compares bytes as unsigned char, so a byte like 0xE9 counts as 233, not -23.' },
      { term: 'O(n)', meaning: 'Cost that grows in proportion to the length n. strlen, strcpy and strcmp are all O(n).' },
      { term: 'IFUNC', meaning: 'A glibc mechanism that chooses one of several implementations of a function (for example an AVX2 strlen) when the program is loaded, depending on the CPU.' },
    ],
    lab: { id: 'm6-strfn', props: { fn: 'strcpy' }, caption: 'Step strlen, strcpy, strncpy and strcmp byte by byte. The \\0 terminator is highlighted in every string. Make the destination smaller than the source and strcpy writes past the end (undefined behaviour, marked in red); give strncpy an n no bigger than the source length and no terminator is written; compare two strings and see strcmp stop at the first differing byte.' },
    program: {
      note: 'Runs in the simulator. Step into my_strlen and watch p walk forward while s stays put; the return value is p - s. In my_strcpy, the terminator is copied by the last iteration before the loop stops. In my_strcmp, watch a and b advance together until the bytes differ.',
      code: `#include <stdio.h>
#include <stddef.h>

// Real prototypes: size_t strlen(const char *s);
//   char *strcpy(char *dst, const char *src);  int strcmp(const char *a, const char *b);
// (const is left off the pointers we move, because this simulator stage
//  treats "const char *p" as a constant pointer.)

size_t my_strlen(char *s) {
    char *p = s;
    while (*p != '\\0') {
        p++;                      // walk until the terminator
    }
    return (size_t)(p - s);      // distance = number of characters
}

char *my_strcpy(char *dst, char *src) {
    char *d = dst;
    while ((*d = *src) != '\\0') { // copy one byte, stop after copying '\\0'
        d++;
        src++;
    }
    return dst;
}

int my_strcmp(char *a, char *b) {
    while (*a != '\\0' && *a == *b) {
        a++;
        b++;
    }
    // compare the first differing bytes as unsigned char
    return (unsigned char)*a - (unsigned char)*b;
}

int main(void) {
    char word[8];
    my_strcpy(word, "cat");
    printf("word = \\"%s\\", length %zu\\n", word, my_strlen(word));
    printf("word[3] = %d (the terminator)\\n", word[3]);
    printf("cmp(cat, car) = %d\\n", my_strcmp("cat", "car"));
    printf("cmp(car, cart) = %d\\n", my_strcmp("car", "cart"));
    printf("cmp(cat, cat) = %d\\n", my_strcmp("cat", word));
    return 0;
}
`,
    },
    internals: [
      '**strlen** is a single loop: `while (*p != \'\\0\') p++; return p - s;`. It reads every byte once, so it costs O(n). Calling strlen in the condition of a loop over the same string, as in `for (i = 0; i < strlen(s); i++)`, makes the whole loop O(n²) unless the compiler can prove the string does not change. Store the length in a variable once.',
      '**strcpy** copies the terminator too: in `while ((*d = *src) != \'\\0\')` the assignment happens first, then the copied byte is tested. That is why the destination needs strlen(src) + 1 bytes. strcpy has no size parameter at all, so it cannot detect a destination that is too small. The C standard also says the behaviour is undefined if source and destination overlap.',
      '**strcmp** stops at the first position where the bytes differ, or where the first string ends. It returns a value with the same sign as `(unsigned char)a[i] - (unsigned char)b[i]` at that position. Only the **sign** is guaranteed: glibc on this machine happens to return 2 for strcmp("cat", "car") (\'t\' is 116, \'r\' is 114) and -116 for strcmp("car", "cart") (\'\\0\' minus \'t\'), but another library may return -1 and 1. Never write `if (strcmp(a, b) == -1)`.',
      'Why `unsigned char`? Plain `char` is signed on x86-64 Linux, so a byte like 0xE9 (é in Latin-1) would read as -23 and sort before \'a\'. The standard requires byte values to be compared as unsigned, which puts it after \'z\' as 233.',
      'The real glibc versions avoid one-byte-at-a-time loops. They load 16 or 32 bytes into a vector register and compare all of them against zero with one instruction (for example `pcmpeqb` on SSE2), then use the resulting bit mask to find the first 0 byte. They take care to never read across a page boundary they are not allowed to touch. On this machine `nm -D` on libc.so.6 (glibc 2.39) lists `strlen` and `strcpy` with type `i`: they are IFUNC symbols, resolved to a CPU-specific version at load time.',
    ],
    experiments: [
      'In the lab, pick strlen and type a string with a space in the middle. The space (32) is counted; only the 0 byte stops the walk.',
      'In the lab, pick strcpy, type the source "interface" and set the destination size to 4. Step until the writes go beyond index 3 and read the warning.',
      'In the program, change `char word[8]` to `char word[3]` and think about what my_strcpy(word, "cat") would do before running it. (It needs 4 bytes.)',
      'Predict my_strcmp("apple", "apricot") before running it: the first difference is \'p\' vs \'r\' at index 2, so the result is 112 - 114 = -2.',
      'In the lab, compare "abc" with "abc" followed by extra characters. The shorter string loses because its \'\\0\' (0) is smaller than any other byte.',
    ],
    debug: {
      brief: 'This my_strcpy copies "eth0" correctly the first time, but when the buffer is reused for "lo" it prints "loh0XXXX". Step the loop and look at what happens when *src becomes \'\\0\'.',
      code: `#include <stdio.h>

// Copy src into dst. Looks right... the output says otherwise.
char *my_strcpy(char *dst, char *src) {
    char *d = dst;
    while (*src != '\\0') {
        *d++ = *src++;
    }
    return dst;
}

int main(void) {
    char name[9] = "XXXXXXXX";   // a reused buffer that held older data
    my_strcpy(name, "eth0");
    printf("name = \\"%s\\"\\n", name);
    my_strcpy(name, "lo");
    printf("name = \\"%s\\"\\n", name);
    return 0;
}
`,
      hint: 'Does the loop ever write a 0 byte into dst?',
      rootCause: 'The loop tests `*src != \'\\0\'` before copying, so it stops without copying the terminator. dst only ends where some older 0 byte happens to be: after the first call name holds "eth0XXXX" and the next copy leaves "loh0XXXX". If the buffer had no 0 at all, printf would read past its end, which is undefined behaviour.',
      fix: 'Copy first, then test, so the terminator is copied too: `while ((*d++ = *src++) != \'\\0\') { }`. Or add `*d = \'\\0\';` after the loop.',
    },
    quiz: [
      { q: 'What does this print?', code: `char s[10] = "hi\\0there";
printf("%zu %zu", strlen(s), sizeof s);`, options: ['8 10', '2 10', '2 3', '9 10'], answer: 1, explain: 'strlen stops at the first 0 byte, after "hi": 2. sizeof gives the size of the whole array, 10 bytes, no matter what it contains.' },
      { q: 'How many bytes does strcpy(dst, "switch") write into dst?', options: ['6', '7', '8', 'As many as dst can hold'], answer: 1, explain: 'Six characters plus the terminator: 7 bytes. strcpy does not know how big dst is.' },
      { q: 'Which strcmp result is guaranteed by the C standard for strcmp("b", "a")?', options: ['Exactly 1', 'Exactly 98 - 97 = 1', 'Some positive value', 'Some non-zero value'], answer: 2, explain: 'Only the sign is specified. "b" sorts after "a", so the result is greater than 0. Its exact value depends on the library.' },
      { q: 'Plain char is signed on x86-64 Linux. Why must my_strcmp cast to unsigned char before subtracting?', options: ['To avoid overflow in the subtraction', 'So bytes 128-255 compare as large values, as the standard requires', 'Because strings cannot contain negative bytes', 'It is only for speed'], answer: 1, explain: 'Without the cast a byte like 0xE9 would be -23 and sort before \'a\'. The standard says strcmp compares the bytes as unsigned char values.' },
    ],
    practical: { task: 'Using the rule in my_strcmp, what does my_strcmp("eth1", "eth10") return? (\'0\' has the value 48.)', accept: ['-48'], hint: 'The first difference is at index 4: the terminator of "eth1" against \'0\'.', explain: 'The first four bytes match. At index 4 the first string has \'\\0\' (0) and the second has \'0\' (48): 0 - 48 = -48. "eth1" sorts before "eth10".' },
    revisitedIn: ['m6-impl-mem', 'm6-impl-atoi'],
  }),

  L({
    id: 'm6-impl-mem', title: 'Implementing memcpy, memmove and memset',
    summary: 'Byte-copy and byte-fill functions written from scratch, why memmove must choose a copy direction, and why memcpy on overlapping memory is undefined.',
    prerequisites: ['m6-impl-str', 'm3-arrays'],
    intro: [
      'The **mem** functions in `<string.h>` work on raw bytes instead of strings. They take a `void *` (an address of any type of object) and an explicit byte count `n`. They never look for a terminator, so they can copy ints, structs, packet headers or strings that contain 0 bytes. **memcpy(dst, src, n)** copies n bytes. **memmove(dst, src, n)** does the same but is also correct when the two regions overlap. **memset(s, c, n)** sets n bytes to the value c.',
      'Inside, each one converts its `void *` arguments to `unsigned char *`, because `unsigned char` is the type the standard lets you use to read and write the bytes of any object. Then it is a simple loop over n bytes.',
      'The interesting part is **overlap**. Suppose a buffer holds "ABCDEFGHIJ" and you copy 5 bytes from offset 0 to offset 2, to make room at the front. A front-to-back loop writes byte 2 before reading it: by the time it reads source byte 2, it has already been overwritten with \'A\'. The result smears into "ABABABAHIJ" instead of "ABABCDEHIJ". **memmove** avoids this by checking the addresses: if the destination is above the source, it copies from the back to the front, so every byte is read before it is overwritten.',
      'The C standard declares memcpy\'s parameters `restrict`: you promise the regions do not overlap. If they do, the behaviour is **undefined**: not "it smears", but anything at all. Real memcpy implementations copy in large chunks, in an order they choose, and that order changes between library versions and CPUs. Use memcpy when you know there is no overlap, and memmove when there might be.',
      'memset is the usual way to clear a buffer: `memset(buf, 0, sizeof buf)`. It writes **bytes**, not elements. `memset(ints, 1, sizeof ints)` sets every byte to 1, so each 4-byte int becomes 0x01010101 = 16843009, not 1.',
    ],
    terms: [
      { term: 'void *', meaning: 'A pointer to an object of unspecified type. It can be converted to and from any object pointer type without a cast in C.' },
      { term: 'unsigned char *', meaning: 'The pointer type used to access the individual bytes of any object.' },
      { term: 'Overlap', meaning: 'When the source and destination byte ranges share at least one byte.' },
      { term: 'restrict', meaning: 'A qualifier on a pointer parameter that promises no other pointer used by the function accesses the same memory. memcpy\'s parameters are restrict; memmove\'s are not.' },
      { term: 'Copy direction', meaning: 'Front to back (increasing addresses) or back to front. memmove picks the direction that reads each byte before overwriting it.' },
      { term: 'AddressSanitizer (ASan)', meaning: 'A gcc/clang instrumentation (-fsanitize=address) that checks memory accesses at run time, including memcpy on overlapping regions.' },
      { term: '-Wrestrict', meaning: 'A gcc warning, enabled by -Wall, for calls where gcc can see at compile time that restrict arguments overlap.' },
    ],
    lab: { id: 'm6-memmove', caption: 'A 12-byte example buffer. Choose the source offset, destination offset, byte count and method, then step the copy one byte at a time. With the destination after the source and overlapping regions, the forward byte loop reads bytes it already overwrote; the backward loop and memmove do not. Remember that for the real memcpy, overlap is undefined behaviour: the forward loop is only one possible outcome.' },
    program: {
      note: 'Runs in the simulator. Watch a[] while my_memmove copies backwards (i counts down from n), then watch c[] while my_memcpy copies the same overlapping range forwards and smears "AB" across it. Calling your own byte loop like this is well-defined C; only the library memcpy has the no-overlap rule. Finally see memset fill bytes, not ints.',
      code: `#include <stdio.h>
#include <stddef.h>

// Real prototypes: void *memcpy(void *restrict dst, const void *restrict src, size_t n);
//   void *memmove(void *dst, const void *src, size_t n);  void *memset(void *s, int c, size_t n);

void *my_memcpy(void *dst, void *src, size_t n) {
    unsigned char *d = dst;
    unsigned char *s = src;
    for (size_t i = 0; i < n; i++) {
        d[i] = s[i];                 // front to back
    }
    return dst;
}

void *my_memmove(void *dst, void *src, size_t n) {
    unsigned char *d = dst;
    unsigned char *s = src;
    if (d < s) {
        for (size_t i = 0; i < n; i++) {
            d[i] = s[i];             // destination is lower: copy front to back
        }
    } else if (d > s) {
        for (size_t i = n; i > 0; i--) {
            d[i - 1] = s[i - 1];     // destination is higher: copy back to front
        }
    }
    return dst;
}

void *my_memset(void *s, int c, size_t n) {
    unsigned char *p = s;
    for (size_t i = 0; i < n; i++) {
        p[i] = (unsigned char)c;     // only the low 8 bits of c are stored
    }
    return s;
}

int main(void) {
    char a[11] = "ABCDEFGHIJ";
    char b[11] = "ABCDEFGHIJ";
    char c[11] = "ABCDEFGHIJ";
    my_memmove(a + 2, a, 5);         // overlapping, destination after source
    printf("memmove: %s\\n", a);
    my_memcpy(c + 2, c, 5);          // same overlap with the front-to-back loop
    printf("forward: %s\\n", c);
    my_memcpy(b + 6, b, 3);          // no overlap: [0,3) and [6,9)
    printf("memcpy:  %s\\n", b);

    int nums[3] = {1, 2, 3};
    my_memset(nums, 0, sizeof nums); // all bytes 0, so every int is 0
    printf("after memset 0: %d %d %d\\n", nums[0], nums[1], nums[2]);
    my_memset(nums, 1, sizeof nums); // every BYTE is 1, not every int
    printf("after memset 1: %d (0x%x)\\n", nums[0], nums[0]);
    return 0;
}
`,
    },
    internals: [
      'The direction rule for memmove: if `dst < src`, copy front to back; each write lands on a byte that has already been read (or is outside the source). If `dst > src`, copy back to front, for the mirror-image reason. If they are equal there is nothing to do. Comparing two pointers with `<` is only defined by the standard when both point into the same array; a library like glibc can rely on the flat address space of the target CPU, which portable C code cannot.',
      'glibc does not copy one byte at a time. On x86-64 it selects at load time (IFUNC) a version using 16-, 32- or 64-byte vector registers, and for large sizes `rep movsb`, which modern Intel and AMD CPUs execute very quickly (the "ERMS" feature). On this machine (glibc 2.39, Xeon E5-2696 v4) gdb shows memcpy resolving to `__memcpy_avx_unaligned_erms_rtm` from the source file `memmove-vec-unaligned-erms.S`: the same code file implements both memmove and memcpy.',
      'That shared code is why an overlapping memcpy often "works" on modern glibc, and why that is a trap. The standard still says the behaviour is undefined; another library, another CPU, a different size or the compiler (which may inline a small memcpy as a few loads and stores) can give a different result. History shows this: around 2010 a glibc change made memcpy copy in a different order on some CPUs, and programs that called memcpy on overlapping buffers (Adobe\'s Flash plugin was a famous case) started producing corrupted sound. glibc still exports an old `memcpy@GLIBC_2.2.5` symbol for binaries linked before glibc 2.14.',
      'memset converts c to `unsigned char` and stores that byte n times. Because 0 bytes form the value 0 for every integer type, and for floating-point zero and null pointers on all mainstream platforms, `memset(p, 0, n)` is the common way to clear memory. (Strictly, the C standard does not promise that a null pointer is all-zero bits; on Linux it is.)',
      'Compilers know these functions. With optimization, gcc replaces a small fixed-size memcpy with a couple of move instructions, turns a hand-written copy loop into a call to memcpy, and may delete a memset of a buffer that is never read again. For wiping secrets, use `explicit_bzero` (glibc) or C23\'s `memset_explicit`, which the compiler must not remove.',
    ],
    experiments: [
      'In the lab, set src = 0, dst = 2, n = 5 with the forward loop and step it: watch the \'A\' and \'B\' get copied again and again. Switch to memmove with the same numbers.',
      'In the lab, set src = 2, dst = 0 (destination before source). Now the forward loop gives the right result. Why does the direction matter only one way round?',
      'In the program, change the last memset value from 1 to 0xFF and predict nums[0] before running. (Every byte 0xFF is the int -1.)',
      'In the program, call my_memmove(a, a + 3, 4) instead and predict a before running: "DEFGEFGHIJ".',
      'Compile the debug program with `gcc -fsanitize=address` on your own machine and read the report.',
    ],
    debug: {
      brief: 'insert_dash shifts a string one place to the right with memcpy, then puts a \'-\' in front. On our test machine it prints "-network", exactly as intended, and has passed every test. A reviewer still rejects it. Why?',
      code: `#include <stdio.h>
#include <string.h>

// Remove the first character of a string by shifting the rest left... and insert
// a dash at the front by shifting it right.
void insert_dash(char *s) {
    size_t n = strlen(s);
    memcpy(s + 1, s, n + 1);   // shift the string, including its '\\0', one place right
    s[0] = '-';
}

int main(void) {
    char buf[32] = "network";
    insert_dash(buf);
    printf("%s\\n", buf);
    return 0;
}
`,
      realOnly: true,
      hint: 'Which bytes does the source range s[0..n] share with the destination range s[1..n+1]?',
      rootCause: 'Source and destination overlap in n bytes, and memcpy\'s parameters are restrict: overlapping memcpy is undefined behaviour. It printed "-network" on this machine only because glibc 2.39\'s memcpy shares its code with memmove. AddressSanitizer (gcc 13.3, -fsanitize=address) catches it at run time: "ERROR: AddressSanitizer: memcpy-param-overlap: memory ranges [...] overlap". When the overlap is visible at compile time, for example `memcpy(buf + 1, buf, 8)` in main, gcc -Wall already warns: "\'memcpy\' accessing 8 bytes at offsets 1 and 0 overlaps 7 bytes at offset 1 [-Wrestrict]". Here the call is inside a function, so gcc cannot see it.',
      fix: 'Use `memmove(s + 1, s, n + 1);`. memmove is defined for overlapping regions and chooses the copy direction itself.',
    },
    quiz: [
      { q: 'char a[] = "123456"; you call your own forward byte loop to copy 4 bytes from a to a + 1. What does a hold afterwards?', options: ['"112346"', '"111116"', '"123456"', '"112345"'], answer: 1, explain: 'Each write overwrites the next byte to be read: a[1] = \'1\', then a[2] = a[1] = \'1\', and so on: "111116". memmove would give "112346".' },
      { q: 'Which call is undefined behaviour?', options: ['memmove(buf + 4, buf, 8)', 'memcpy(buf + 8, buf, 8)', 'memcpy(buf + 4, buf, 8)', 'memset(buf, 0, 16) on char buf[16]'], answer: 2, explain: 'Bytes 4..11 are both read and written: the regions overlap, so memcpy is undefined. buf+8 with n = 8 touches 0..7 and 8..15, which do not overlap.' },
      { q: 'int v[2]; memset(v, 2, sizeof v); what is v[0] on x86-64?', options: ['2', '0x02020202 = 33686018', '0x00000202', 'Undefined'], answer: 1, explain: 'memset sets every byte to 2. The four bytes 02 02 02 02 make the int 0x02020202.' },
      { q: 'memmove is called with dst > src and the regions overlap. In which order must it copy?', options: ['First byte to last byte', 'Last byte to first byte', 'Either order works', 'It must use a temporary buffer'], answer: 1, explain: 'Back to front: the high end of the source is read before the copy reaches the bytes that overlap with it. A temporary buffer would also work, but needs extra memory.' },
    ],
    practical: { task: 'char s[] = "ABCDEFGHIJ"; after my_memmove(s + 2, s, 5) as in the program, what is s?', accept: ['ababcdehij', '"ababcdehij"'], hint: 'Bytes 2..6 receive A B C D E; the rest stays.', explain: 'memmove copies as if through a temporary buffer: s[2..6] = "ABCDE", s[0..1] and s[7..9] are unchanged: "ABABCDEHIJ".' },
    revisitedIn: ['m6-allocator'],
  }),

  L({
    id: 'm6-impl-atoi', title: 'Implementing atoi and basic formatted output',
    summary: 'Turn text into an int (and see why atoi cannot report errors), then turn an int back into text with only putchar, including INT_MIN and hexadecimal.',
    prerequisites: ['m6-impl-str', 'm3-printf', 'm1-twos'],
    intro: [
      'Programs constantly convert between **numbers** and **text**. A config file contains the characters `\'8\' \'0\' \'8\' \'0\'`, not the number 8080; a CPU register contains 8080 in binary, not the characters you want on the screen. **Parsing** turns text into a number; **formatting** turns a number into text. `atoi` and `strtol` parse; `printf` formats.',
      'Parsing a decimal number is one idea repeated: digits come in from the left, so each new digit multiplies what you have by 10 and adds itself. "742" is ((0·10 + 7)·10 + 4)·10 + 2. The digit value of a character is `c - \'0\'`, because the C standard guarantees the codes for \'0\' to \'9\' are consecutive. atoi also skips leading white space and accepts one optional sign, and it stops at the first character that is not a digit.',
      '**atoi has no way to report an error.** atoi("abc") returns 0, the same as atoi("0"). atoi("8o80") returns 8 and ignores the rest. And if the number does not fit in an int, the behaviour is **undefined**. `strtol` fixes all three: it returns where it stopped through an `end` pointer and sets `errno` to ERANGE on overflow. Use strtol for any input you do not control.',
      'Formatting goes the other way: `v % 10` gives the **last** digit and `v / 10` removes it. The digits come out backwards, so you collect them in a small buffer and print it in reverse. The same loop with 16 instead of 10, and a table "0123456789abcdef", prints hexadecimal. This is the heart of what printf does for %d, %u and %x.',
      'One value needs care: **INT_MIN**, -2147483648 for a 32-bit int. Its negation, 2147483648, does not fit in an int, so `v = -v` overflows, which is undefined behaviour. The fix is to do the arithmetic in `unsigned`, where wrap-around is defined: `0u - (unsigned)v` is exactly 2147483648.',
    ],
    terms: [
      { term: 'Parse', meaning: 'Read text and convert it into a value, for example "42" into the int 42.' },
      { term: 'Format', meaning: 'Convert a value into text, for example 255 into "ff".' },
      { term: 'atoi', meaning: '`int atoi(const char *s)` from <stdlib.h>: parses a decimal int. No error reporting; overflow is undefined behaviour.' },
      { term: 'strtol', meaning: '`long strtol(const char *s, char **end, int base)`: like atoi, but reports where it stopped (end) and overflow (returns LONG_MAX/LONG_MIN and sets errno = ERANGE).' },
      { term: 'errno', meaning: 'A global (per-thread) error code set by library functions on failure. Only meaningful right after a call that reported failure; set it to 0 before strtol to detect ERANGE.' },
      { term: 'INT_MIN', meaning: 'The most negative int, -2147483648 with 32-bit two\'s complement ints. It has no positive counterpart in int.' },
      { term: 'Digit table', meaning: 'A string such as "0123456789abcdef" indexed by a digit value to get the character for it.' },
    ],
    lab: { id: 'm6-printf', props: { fmt: '[%5d] [%-5d] [%05d] [%x] [%#X]', args: '42, 42, -42, 255, 255' }, caption: 'Step through a printf format string: literal text is copied, and each % specification is split into flags, width, precision, length and conversion, then the next argument is fetched and formatted. Change the format or the arguments and predict the output first.' },
    program: {
      note: 'Runs in the simulator. In my_atoi, watch value grow digit by digit (0, 4, 42) and the loop stop at \'a\'. In print_int, watch buf fill with the digits in reverse order, then the second loop print them the right way round. The INT_MIN call takes the unsigned path.',
      code: `#include <stdio.h>

// A simplified atoi: optional spaces, optional sign, then decimal digits.
// (The real atoi has no way to report errors, and overflow is undefined behaviour.)
int my_atoi(char *s) {
    while (*s == ' ' || *s == '\\t' || *s == '\\n') {
        s++;                              // 1. skip leading white space
    }
    int sign = 1;
    if (*s == '-' || *s == '+') {         // 2. optional sign
        if (*s == '-') {
            sign = -1;
        }
        s++;
    }
    int value = 0;
    while (*s >= '0' && *s <= '9') {      // 3. digits until the first non-digit
        value = value * 10 + (*s - '0');  // '7' - '0' == 7
        s++;
    }
    return sign * value;
}

// Print v in base 10 or 16 using only putchar.
void print_int(int v, unsigned base) {
    char digits[] = "0123456789abcdef";
    char buf[33];                         // 32 binary digits + room for '-'
    int i = 0;
    unsigned u = (unsigned)v;             // work in unsigned: -INT_MIN does not fit in int
    if (v < 0 && base == 10) {
        putchar('-');
        u = 0u - u;                       // well defined: unsigned arithmetic wraps
    }
    do {
        buf[i] = digits[u % base];        // lowest digit first
        i++;
        u = u / base;
    } while (u != 0);
    while (i > 0) {                       // digits came out backwards: print in reverse
        i--;
        putchar(buf[i]);
    }
}

int main(void) {
    printf("%d\\n", my_atoi("  -42abc"));
    printf("%d\\n", my_atoi("+17"));
    printf("%d\\n", my_atoi("x9"));
    print_int(1234, 10);
    putchar('\\n');
    print_int(-2147483647 - 1, 10);       // INT_MIN
    putchar('\\n');
    print_int(255, 16);
    putchar('\\n');
    return 0;
}
`,
    },
    internals: [
      'The real atoi in glibc is a one-liner: `return (int) strtol(nptr, NULL, 10);`. The C standard describes atoi exactly this way, except that atoi need not handle errors. strtol does more than this lesson\'s version: it accepts any white space that isspace() accepts, bases 2 to 36, a "0x" prefix in base 16, base 0 meaning "detect from the prefix", and it detects overflow instead of letting it happen.',
      'Safe use of strtol takes four checks: `errno = 0; long v = strtol(s, &end, 10);` then `end == s` means no digits at all, `*end != \'\\0\'` means trailing junk, `errno == ERANGE` means overflow, and finally your own range check (for example 1..65535 for a port) before converting to a smaller type.',
      'Overflow in my_atoi: `value * 10 + digit` on a too-long input overflows a signed int, which is undefined behaviour. A careful parser checks before multiplying: `if (value > (INT_MAX - digit) / 10)` it would overflow. strtol does an equivalent check, for long.',
      'Why print_int works for INT_MIN: converting -2147483648 to unsigned gives 2147483648 (conversion to unsigned is defined as modulo 2³²), and `0u - u` gives 2147483648 again, which is the magnitude we want. For base 16 the program does not print a sign at all: (unsigned)-1 prints as ffffffff, which is what printf("%x", -1) shows too, since %x takes an unsigned int.',
      'printf in glibc (`vfprintf`) is the same digit loop plus a parser for the format: for each % it reads flags (`-`, `+`, space, `#`, `0`), a width, a precision after `.`, a length modifier (`hh`, `h`, `l`, `ll`, `z`, `j`, `t`), then the conversion letter. The length tells it which type to fetch with va_arg; the conversion tells it how to format. Then it pads to the width. The characters go into the stdout buffer, not straight to the screen.',
    ],
    experiments: [
      'Change the first call to my_atoi("  -42abc") into my_atoi("-  42") and predict the result. (After the sign comes a space, which is not a digit: 0.)',
      'Add `print_int(-1, 16);` and predict the output before running: ffffffff.',
      'Change the digit table to upper case and print 48879 in base 16.',
      'In the lab, use the format "%08.3d|%-8x|%+d" with arguments 7, 255, 5 and predict each field before stepping.',
      'Write the overflow check `if (value > (2147483647 - d) / 10)` into my_atoi and test it with "2147483648".',
    ],
    debug: {
      brief: 'A server reads its ports from a config file with atoi and rejects anything outside 1..65535. The entry "8o80" (a typo: letter o instead of zero) should be rejected, but the server starts listening on port 8. Run it and look at what atoi returned for each entry.',
      code: `#include <stdio.h>
#include <stdlib.h>

// Reads port numbers from a config file. A port must be 1..65535.
int parse_port(const char *text) {
    int port = atoi(text);
    if (port < 1 || port > 65535) {
        printf("bad port '%s'\\n", text);
        return -1;
    }
    return port;
}

int main(void) {
    const char *config[] = { "8080", "8o80", "443 ", "http" };
    for (int i = 0; i < 4; i++) {
        int p = parse_port(config[i]);
        if (p > 0) {
            printf("listening on port %d (from '%s')\\n", p, config[i]);
        }
    }
    return 0;
}
`,
      realOnly: true,
      hint: 'Where does atoi stop reading "8o80"? Is there any way for parse_port to find out?',
      rootCause: 'atoi stops at the first non-digit and returns what it has: "8o80" becomes 8, which passes the range check. "443 " is accepted with a trailing space, and "http" becomes 0, indistinguishable from a real "0". atoi cannot report trailing junk, missing digits or overflow (overflow is even undefined behaviour). The output is "listening on port 8 (from \'8o80\')".',
      fix: 'Use strtol and check everything: `char *end; errno = 0; long v = strtol(text, &end, 10); if (end == text || *end != \'\\0\' || errno == ERANGE || v < 1 || v > 65535) { reject }`. With that version "8o80", "443 ", "http" and "99999999999999999999" are all rejected and "8080" is accepted.',
    },
    quiz: [
      { q: 'What does atoi("  +12x34") return?', options: ['0', '12', '1234', 'It is undefined'], answer: 1, explain: 'Leading spaces are skipped, \'+\' is accepted, then 1 and 2 are digits and \'x\' stops the conversion: 12.' },
      { q: 'Why does print_int convert v to unsigned before negating?', options: ['Unsigned division is faster', '-INT_MIN overflows int, which is undefined; unsigned arithmetic wraps in a defined way', 'putchar needs unsigned values', 'To print hexadecimal'], answer: 1, explain: '-(-2147483648) is 2147483648, which does not fit in a 32-bit int. In unsigned arithmetic 0u - 2147483648u is exactly 2147483648u.' },
      { q: 'Formatting 507 in base 10 with the % 10 / 10 loop: in which order are the digits produced?', options: ['5, 0, 7', '7, 0, 5', '0, 5, 7', 'It depends on the CPU'], answer: 1, explain: '507 % 10 = 7, then 50 % 10 = 0, then 5. The digits come out lowest first, so they are stored and printed in reverse.' },
      { q: 'After `errno = 0; long v = strtol("123abc", &end, 10);`, which is true?', options: ['v == 0 and errno == EINVAL', 'v == 123 and *end == \'a\'', 'v == 123 and end points to the terminator', 'The behaviour is undefined'], answer: 1, explain: 'strtol converts the longest valid prefix, 123, and sets end to the first unused character, \'a\'. It is not an overflow, so errno stays 0.' },
    ],
    practical: { task: 'What does print_int(-16, 16) print with the program\'s code? (Hint: no sign is printed in base 16.)', accept: ['fffffff0', '0xfffffff0'], hint: 'Convert -16 to a 32-bit unsigned value.', explain: '(unsigned)-16 = 2³² - 16 = 0xFFFFFFF0, and the digit table is lower case: fffffff0.' },
    revisitedIn: ['m6-trace-printf'],
  }),

  L({
    id: 'm6-sort-search', title: 'Sorting and searching: qsort, bsearch and comparators',
    summary: 'Use the generic qsort and bsearch with correct comparators, understand the void * interface, and avoid the overflowing a - b comparator.',
    prerequisites: ['m6-impl-mem', 'm6-stdlib'],
    intro: [
      '`<stdlib.h>` has one sort and one search, and both are **generic**: they work on arrays of any element type. `qsort(base, n, size, cmp)` sorts n elements of `size` bytes each, starting at base. `bsearch(&key, base, n, size, cmp)` finds an element in a **sorted** array and returns a pointer to it, or NULL.',
      'How can one function sort ints, strings and structs? It never looks inside the elements. It only knows their addresses (base + i·size) and moves bytes around. To decide the order it calls **your comparator**, a function you pass by its address: `int cmp(const void *a, const void *b)`. Each argument points to one element. Return a negative number if a should come first, 0 if they are equal, a positive number if b should come first.',
      'Inside the comparator you convert the `const void *` back to a pointer to your element type and read the values. For an array of ints: `int x = *(const int *)a;`. For an array of strings (`const char *names[]`), each element is a pointer, so the argument is a pointer to a pointer: `*(const char *const *)a`, then strcmp.',
      'Do not write `return x - y;`. When x is large and y is very negative, the subtraction overflows an int, which is undefined behaviour, and in practice it wraps around and gives the wrong sign. The safe idiom is `return (x > y) - (x < y);`, which is always -1, 0 or 1.',
      'The C standard does not say which algorithm qsort uses, how fast it is, or whether it is **stable** (keeps equal elements in their original order). The name comes from quicksort, but glibc\'s qsort is a merge sort with a temporary buffer. bsearch is a binary search, O(log n). Its array must be sorted with the same comparator you search with.',
    ],
    terms: [
      { term: 'Generic function', meaning: 'A function that works on any element type by taking addresses and sizes instead of typed values.' },
      { term: 'Comparator', meaning: 'A function int cmp(const void *, const void *) that returns <0, 0 or >0 to say how two elements are ordered.' },
      { term: 'Function pointer', meaning: 'The address of a function, which can be passed as an argument and called later. qsort receives cmp this way.' },
      { term: 'Callback', meaning: 'A function you pass to a library so that the library calls it back, as qsort calls your comparator.' },
      { term: 'Stable sort', meaning: 'A sort that keeps elements that compare equal in their original relative order. qsort is not required to be stable.' },
      { term: 'Strict weak ordering', meaning: 'The consistency a comparator must have: if a<b and b<c then a<c, and its answers must not change during the sort. Breaking it makes the result unspecified.' },
      { term: '%td', meaning: 'printf conversion for ptrdiff_t, the type of a difference of two pointers.' },
    ],
    lab: { id: 'm6-qsort', props: { mode: 'qsort' }, caption: 'A model sort (insertion sort, not glibc\'s algorithm) that calls a comparator for every decision. Watch each cmp(a, b) call and its return value. Switch to the overflowing a - b comparator with the large example values and see a wrong sign produce a wrong order. Then switch to bsearch mode and watch the search halve the range using the comparator\'s answers.' },
    program: {
      realOnly: true,
      note: 'Runs for real with glibc\'s qsort and bsearch. Step into qsort: gdb shows glibc calling back into cmp_int again and again, each time with pointers to two elements. The number and order of comparator calls depend on the glibc version (the sandbox uses glibc 2.36).',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// qsort calls this with pointers to two ELEMENTS. Return <0, 0 or >0.
int cmp_int(const void *pa, const void *pb) {
    int a = *(const int *)pa;
    int b = *(const int *)pb;
    return (a > b) - (a < b);          // never overflows, unlike a - b
}

int cmp_int_desc(const void *pa, const void *pb) {
    return cmp_int(pb, pa);            // swap the arguments to reverse the order
}

// The elements are char pointers, so each argument points to a char *.
int cmp_str(const void *pa, const void *pb) {
    const char *a = *(const char *const *)pa;
    const char *b = *(const char *const *)pb;
    return strcmp(a, b);
}

void show(const char *label, const int *a, size_t n) {
    printf("%s:", label);
    for (size_t i = 0; i < n; i++) {
        printf(" %d", a[i]);
    }
    printf("\\n");
}

int main(void) {
    int v[] = {42, -7, 19, 0, 42, 3};
    size_t n = sizeof v / sizeof v[0];

    qsort(v, n, sizeof v[0], cmp_int);
    show("ascending", v, n);

    int key = 19;
    int *hit = bsearch(&key, v, n, sizeof v[0], cmp_int);
    if (hit != NULL) {
        printf("bsearch 19: found at index %td\\n", hit - v);
    }
    key = 5;
    hit = bsearch(&key, v, n, sizeof v[0], cmp_int);
    printf("bsearch 5: %s\\n", hit ? "found" : "not found (NULL)");

    qsort(v, n, sizeof v[0], cmp_int_desc);
    show("descending", v, n);

    const char *names[] = {"eth2", "lo", "eth10", "bond0"};
    qsort(names, 4, sizeof names[0], cmp_str);
    printf("names:");
    for (int i = 0; i < 4; i++) {
        printf(" %s", names[i]);
    }
    printf("\\n");
    return 0;
}
`,
    },
    internals: [
      'qsort moves elements as raw bytes, `size` at a time, much like memcpy. It cannot use `=` on elements of unknown type. This is why the comparator gets pointers: qsort does not know how to pass a value of an unknown type, but it can always pass its address.',
      'glibc 2.39 (this machine) implements qsort as a merge sort that allocates a temporary buffer as large as the array, and falls back to an in-place algorithm if that allocation fails. We checked with strace 6.8: sorting 1 000 000 ints made glibc call `mmap(NULL, 4001792, PROT_READ|PROT_WRITE, MAP_PRIVATE|MAP_ANONYMOUS, -1, 0)` and later `munmap` it, a 4 MB scratch buffer. Small arrays use a buffer on the stack. Other C libraries (musl, BSD libcs) use different algorithms; portable code must not depend on stability or on how many comparisons are made.',
      'bsearch keeps a range [lo, hi) and compares the key with the middle element: negative means "look left", positive "look right", 0 "found". It takes at most about log₂ n + 1 comparisons. If several elements compare equal to the key, it may return any one of them. The key is always passed as the **first** argument of the comparator, which lets the key have a different type from the elements, for example a string key searched in an array of structs.',
      'A comparator that is not consistent (returns random answers, or wrong signs as with an overflowing a - b) breaks qsort\'s assumptions. The C standard only says the result is then unspecified; some implementations can even read outside the array. The UBSan sanitizer (-fsanitize=undefined) reports the overflow itself: with gcc 13.3 the debug program below prints "runtime error: signed integer overflow: 2000000000 - -2000000000 cannot be represented in type \'int\'".',
      'Calling through a function pointer costs an indirect call for every comparison, and the compiler cannot inline it. That is why C++\'s std::sort, which is a template that inlines the comparison, is often noticeably faster than qsort on simple types. In C, a hand-written sort for a specific type can do the same.',
    ],
    experiments: [
      'In the program, change cmp_int_desc to call cmp_int(pa, pb) and see that the second sort becomes ascending again.',
      'Search for a key that appears twice (42). The C standard allows bsearch to return either one; print the index you get.',
      'Search for 19 after the descending sort, still using cmp_int. The array is no longer sorted for that comparator, so the result is not meaningful even if it happens to look right.',
      'In the lab, sort the example values with the a - b comparator and find the first comparison that returns the wrong sign.',
      'Add "Eth1" to names and predict where it lands. strcmp compares byte values: \'E\' (69) is smaller than every lower-case letter.',
    ],
    debug: {
      brief: 'Interface counters are sorted in ascending order with qsort, but the output is not in order: on our machine (gcc 13.3, glibc 2.39, x86-64) it printed -1, 5, 2000000000, -2000000000. The comparator looks like the textbook one.',
      code: `#include <stdio.h>
#include <stdlib.h>

// Sort interface counters (they can be large) in ascending order.
int cmp(const void *pa, const void *pb) {
    int a = *(const int *)pa;
    int b = *(const int *)pb;
    return a - b;
}

int main(void) {
    int v[] = {2000000000, -2000000000, 5, -1};
    qsort(v, 4, sizeof v[0], cmp);
    for (int i = 0; i < 4; i++) {
        printf("%d\\n", v[i]);
    }
    return 0;
}
`,
      realOnly: true,
      hint: 'What is 2000000000 - (-2000000000), and does it fit in an int?',
      rootCause: '`a - b` overflows when the values have opposite signs and large magnitudes: 2000000000 - (-2000000000) = 4000000000, more than INT_MAX (2147483647). Signed overflow is undefined behaviour; on x86-64 at -O0 the subtraction typically wraps to a negative number, so the comparator says 2000000000 is smaller than -2000000000. With wrong answers qsort produces a wrong order. gcc -fsanitize=undefined reports "signed integer overflow: 2000000000 - -2000000000 cannot be represented in type \'int\'".',
      fix: 'Compare instead of subtracting: `return (a > b) - (a < b);`. It returns -1, 0 or 1 and cannot overflow.',
    },
    quiz: [
      { q: 'You sort `const char *names[4]` with qsort. What does each comparator argument point to?', options: ['The first character of a name', 'An element of names, which is itself a char pointer', 'The whole array', 'A copy of the string'], answer: 1, explain: 'qsort passes pointers to elements. The elements are char pointers, so the argument is a pointer to a pointer: dereference once to get the string.' },
      { q: 'Which comparator is correct for all int values?', options: ['return a - b;', 'return a < b;', 'return (a > b) - (a < b);', 'return a > b ? 1 : -1;'], answer: 2, explain: 'a - b can overflow. a < b never returns a negative value. The last one never returns 0 for equal values. (a > b) - (a < b) gives -1, 0 or 1.' },
      { q: 'bsearch on an array of 1000 sorted ints: about how many comparator calls at most?', options: ['10 to 11', '500', '1000', 'It depends on qsort'], answer: 0, explain: 'Binary search halves the range each time: about log₂ 1000 ≈ 10, so at most 10 or 11 comparisons.' },
      { q: 'Does the C standard guarantee that qsort keeps two equal elements in their original order?', options: ['Yes, qsort is stable', 'No, stability is not specified', 'Only for ints', 'Only when the array is already sorted'], answer: 1, explain: 'The standard specifies neither the algorithm nor stability. If you need a stable order, add a tie-breaker (for example the original index) to the comparator.' },
    ],
    practical: { task: 'In the program, what index does bsearch return for key 42 in the ascending array -7 0 3 19 42 42? Give the answer the standard guarantees: which indexes are possible? Type them as "4 or 5".', accept: ['4 or 5', '5 or 4', '4,5', '4, 5', '4 and 5'], hint: 'Two elements compare equal to the key.', explain: 'Both v[4] and v[5] are 42. The standard says bsearch may return any matching element, so either index 4 or 5 is correct.' },
  }),

  L({
    id: 'm6-allocator', title: 'A simplified memory allocator', level: 'advanced',
    summary: 'Build malloc and free yourself: a first-fit free list over a fixed arena, with headers, 16-byte alignment, splitting and coalescing, then compare it with glibc.',
    prerequisites: ['m6-stdlib', 'm3-struct'],
    intro: [
      '`malloc(n)` looks like magic: you ask for n bytes and get a pointer. Underneath, an **allocator** is ordinary C code that manages one big region of memory and hands out pieces of it. In this lesson we write one in about 60 lines, so that `malloc` and `free` stop being black boxes.',
      'Our allocator owns an **arena**: a fixed array of 512 bytes. It cuts the arena into **blocks**. Every block starts with a small **header** that records the block\'s size, whether it is **free** or **in use**, and where the next block is. The headers form a **free list** (here: a list of all blocks, in address order). The pointer returned to the caller points just **after** the header, at the **payload**, the bytes the caller may use.',
      '`my_malloc(n)` rounds n up to a multiple of 16 (the **alignment**, so any type can be stored there) and walks the list looking for the **first** free block that is big enough: this is the **first-fit** policy. If that block is much bigger than needed, it **splits** it: the front part becomes the caller\'s block and the rest becomes a new free block with its own header.',
      '`my_free(p)` steps back from the payload to the header (p minus the header size), marks the block free, and **coalesces**: neighbouring free blocks are merged into one bigger block. Without coalescing, the arena would end up as many small free pieces and a large request could fail even though enough bytes are free in total. That problem is called **fragmentation**.',
      'The real `malloc` in glibc (often called **ptmalloc**) uses the same ideas — headers, splitting, coalescing — plus many speed tricks: several lists sorted by size (**bins**), per-thread caches, and separate memory pools (**arenas**) for threads. The program is our own teaching model; the internals section explains where glibc differs.',
    ],
    terms: [
      { term: 'Allocator', meaning: 'The code that implements malloc/free: it hands out pieces of a larger memory region and takes them back.' },
      { term: 'Arena', meaning: 'The region of memory an allocator manages. Here a 512-byte static array; in glibc, a heap obtained from the kernel.' },
      { term: 'Block / chunk', meaning: 'One piece of the arena: a header followed by the payload. glibc calls it a chunk.' },
      { term: 'Header', meaning: 'Bookkeeping stored just before the payload: size, free flag, link to the next block.' },
      { term: 'Payload', meaning: 'The bytes the caller may use. malloc returns a pointer to its first byte.' },
      { term: 'Free list', meaning: 'A linked list the allocator searches for a free block.' },
      { term: 'First fit', meaning: 'Take the first free block that is large enough. Best fit would take the smallest one that is large enough.' },
      { term: 'Alignment', meaning: 'Payload addresses are multiples of 16, so any object type can be stored there (glibc uses 16 on x86-64).' },
      { term: 'Splitting', meaning: 'Cutting a free block into a used part and a smaller free remainder.' },
      { term: 'Coalescing', meaning: 'Merging neighbouring free blocks into one larger free block.' },
      { term: 'Internal fragmentation', meaning: 'Bytes wasted inside a block: rounding 40 up to 48, plus the header.' },
      { term: 'External fragmentation', meaning: 'Free memory split into pieces too small for a request, although the total would be enough.' },
    ],
    program: {
      realOnly: true,
      note: 'Runs for real with gcc. Every dump line lists the blocks in address order as [offset: state payload-size]. Offsets are counted from the start of the arena, so they are the same on every run. Step into my_malloc and watch b walk the list and rest being created; step into my_free and watch the while loop merge blocks.',
      code: `#include <stdio.h>
#include <stddef.h>

// A tiny first-fit allocator over a fixed 512-byte arena (a teaching model, not glibc).
#define ARENA_SIZE 512
#define ALIGN 16

struct header {
    size_t size;            // payload bytes in this block (a multiple of ALIGN)
    int free;               // 1 = available, 0 = in use
    struct header *next;    // next block in address order, NULL at the end
};

// header size rounded up to ALIGN, so every payload starts 16-byte aligned
#define HDR ((sizeof(struct header) + ALIGN - 1) / ALIGN * ALIGN)

static _Alignas(ALIGN) unsigned char arena[ARENA_SIZE];
static struct header *head = NULL;

static size_t round_up(size_t n) {
    return (n + ALIGN - 1) / ALIGN * ALIGN;
}

static void my_init(void) {
    head = (struct header *)arena;
    head->size = ARENA_SIZE - HDR;
    head->free = 1;
    head->next = NULL;
}

void *my_malloc(size_t n) {
    if (n == 0) {
        return NULL;
    }
    n = round_up(n);
    for (struct header *b = head; b != NULL; b = b->next) {
        if (b->free && b->size >= n) {                 // first fit
            if (b->size >= n + HDR + ALIGN) {          // big enough to split
                struct header *rest = (struct header *)((unsigned char *)b + HDR + n);
                rest->size = b->size - n - HDR;
                rest->free = 1;
                rest->next = b->next;
                b->size = n;
                b->next = rest;
            }
            b->free = 0;
            return (unsigned char *)b + HDR;           // payload starts after the header
        }
    }
    return NULL;                                       // no free block is big enough
}

void my_free(void *p) {
    if (p == NULL) {
        return;
    }
    struct header *h = (struct header *)((unsigned char *)p - HDR);
    h->free = 1;
    // coalesce: merge every pair of neighbouring free blocks
    for (struct header *b = head; b != NULL; b = b->next) {
        while (b->free && b->next != NULL && b->next->free) {
            b->size += HDR + b->next->size;
            b->next = b->next->next;
        }
    }
}

static void dump(const char *what) {
    printf("%-16s", what);
    for (struct header *b = head; b != NULL; b = b->next) {
        size_t off = (size_t)((unsigned char *)b - arena);
        printf(" [%3zu: %s %3zu]", off, b->free ? "free" : "USED", b->size);
    }
    printf("\\n");
}

int main(void) {
    printf("header = %zu bytes, arena = %d bytes\\n", HDR, ARENA_SIZE);
    my_init();
    dump("start");
    char *a = my_malloc(40);       // rounded up to 48
    char *b = my_malloc(100);      // rounded up to 112
    char *c = my_malloc(20);       // rounded up to 32
    dump("a, b, c");
    my_free(b);
    dump("free(b)");
    char *d = my_malloc(64);       // first fit: reuses b's hole and splits it
    dump("d = 64");
    my_free(a);
    my_free(d);
    dump("free(a), free(d)");
    char *e = my_malloc(1000);
    printf("malloc(1000) -> %s\\n", e == NULL ? "NULL (no block is big enough)" : "a block");
    my_free(c);
    dump("free(c)");
    return 0;
}
`,
    },
    internals: [
      'Layout: `struct header` is 24 bytes on x86-64 (8-byte size_t, 4-byte int, 4 bytes of padding, 8-byte pointer), and HDR rounds it up to 32 so that the payload after it stays 16-byte aligned. The arena is declared `_Alignas(16)`, so offset 0 is aligned and every block offset is a multiple of 16. `my_malloc(40)` therefore takes 32 + 48 = 80 bytes of the arena.',
      'Splitting rule: a block is split only if the leftover can hold a header plus at least 16 payload bytes (`b->size >= n + HDR + ALIGN`). Otherwise the caller simply gets a slightly larger block. In the run, `d = 64` reuses the 112-byte hole left by b: 64 bytes for d, 32 for the new header, 16 left as a tiny free block at offset 176.',
      'Coalescing makes `free(a), free(d)` produce [0: free 192]: a (48), the header of d\'s block (32), d (64), the header of the 16-byte block (32) and that block (16) merge: 48 + 32 + 64 + 32 + 16 = 192. Still, `my_malloc(300)` would fail at that point: 384 bytes are free, but in two pieces separated by c. That is external fragmentation, and no allocator can fix it without moving c, which C cannot do because the program holds pointers into it.',
      'Strictness note: storing `struct header` objects inside an `unsigned char` array is not fully covered by C17\'s effective-type rules (C17 6.5p7), so this model relies on gcc\'s behaviour at -O0. Real allocators get their memory from the kernel (brk or mmap), which has no declared type, and are built with care for these rules (many projects compile their allocator with `-fno-strict-aliasing`).',
      'glibc\'s malloc, for comparison: each chunk has an 8-byte size field just before the payload on x86-64, and its low bits are flags (for example PREV_INUSE and IS_MMAPPED). A used chunk costs only those 8 bytes of overhead, rounded up to 16. We measured this on this machine (glibc 2.39): two consecutive `malloc(100)` calls returned pointers 112 bytes apart (100 + 8, rounded up to 112). Free chunks are kept in **bins** by size (tcache per-thread caches since glibc 2.26, fastbins, small, large and unsorted bins), so a request finds a fitting chunk without walking every block.',
      'glibc also has **arenas**: the main arena lives in the heap grown with brk(), and other threads may get their own arenas in mmap()ed memory, so threads do not all wait on one lock. Very large requests skip the bins entirely and get their own mmap(). The lesson "Tracing malloc down to brk()/mmap()" shows these system calls on a real run.',
    ],
    experiments: [
      'Change ARENA_SIZE to 1024 and predict the start line and whether malloc(1000) still fails (payload of the single free block: 1024 - 32 = 992).',
      'Replace first fit by best fit: remember the smallest free block that is big enough and use it after the loop. Which block does d = 64 take now?',
      'Remove the coalescing loop from my_free. What does the last dump line look like, and can a following my_malloc(400) succeed?',
      'Change ALIGN to 8 (and keep _Alignas(ALIGN)). Predict HDR and the payload sizes of a, b and c.',
      'Call my_free(a) twice. Nothing in this allocator notices; glibc usually aborts with "free(): double free detected in tcache 2". Why is detecting this hard for a simple allocator?',
    ],
    debug: {
      brief: 'This version of my_malloc seems to work: the first dump looks fine. But as soon as the caller fills the 40 bytes it asked for, walking the list crashes. Compare the offset of the new free block with the payload range of the first block.',
      realOnly: true,
      code: `#include <stdio.h>
#include <string.h>
#include <stddef.h>

#define ARENA_SIZE 256
#define ALIGN 16

struct header {
    size_t size;
    int free;
    struct header *next;
};
#define HDR ((sizeof(struct header) + ALIGN - 1) / ALIGN * ALIGN)

static _Alignas(ALIGN) unsigned char arena[ARENA_SIZE];
static struct header *head;

void *my_malloc(size_t n) {
    n = (n + ALIGN - 1) / ALIGN * ALIGN;
    for (struct header *b = head; b != NULL; b = b->next) {
        if (b->free && b->size >= n) {
            if (b->size >= n + HDR + ALIGN) {
                struct header *rest = (struct header *)((unsigned char *)b + n);
                rest->size = b->size - n - HDR;
                rest->free = 1;
                rest->next = b->next;
                b->size = n;
                b->next = rest;
            }
            b->free = 0;
            return (unsigned char *)b + HDR;
        }
    }
    return NULL;
}

static void dump(const char *what) {
    printf("%-12s", what);
    for (struct header *b = head; b != NULL; b = b->next) {
        printf(" [%td: %s %zu]", (unsigned char *)b - arena, b->free ? "free" : "USED", b->size);
    }
    printf("\\n");
    fflush(stdout);                  // so the line survives a crash
}

int main(void) {
    head = (struct header *)arena;
    head->size = ARENA_SIZE - HDR;
    head->free = 1;
    head->next = NULL;

    char *name = my_malloc(40);
    dump("malloc(40)");
    memset(name, 'A', 40);           // the caller uses all 40 bytes it asked for
    dump("after use");
    return 0;
}
`,
      hint: 'The first block\'s payload starts at offset 32 (after the header) and is 48 bytes long. Where does the remainder\'s header start?',
      rootCause: 'The split places the remainder at `b + n`, forgetting the header: the new header lands at offset 48, inside the caller\'s payload (bytes 32 to 79). memset(name, \'A\', 40) writes over bytes 32..71 and overwrites the remainder\'s size, free flag and next pointer with 0x41 bytes. dump() then follows next = 0x4141414141414141 and the program is killed by SIGSEGV. This is exactly the kind of heap metadata corruption that a buffer overflow causes in a real allocator.',
      fix: 'Place the remainder after the header and the payload: `rest = (struct header *)((unsigned char *)b + HDR + n);`. Drawing the block layout (header | payload | next header) before writing pointer arithmetic avoids this class of bug.',
    },
    quiz: [
      { q: 'With HDR = 32 and ALIGN = 16, what payload size does my_malloc(20) give the caller?', options: ['20', '24', '32', '52'], answer: 2, explain: '20 is rounded up to the next multiple of 16: 32. The block also costs a 32-byte header.' },
      { q: 'At the line "free(a), free(d)" the arena is [0: free 192] [224: USED 32] [288: free 192]. Does my_malloc(300) succeed?', options: ['Yes, 384 bytes are free', 'No: no single free block holds 300 bytes', 'Yes, after coalescing', 'Only with best fit'], answer: 1, explain: 'The free memory is in two pieces separated by the used block c. Coalescing only merges neighbours, so neither 192-byte block fits 304 bytes. This is external fragmentation.' },
      { q: 'Why does d = 64 leave a free block of exactly 16 bytes?', options: ['ALIGN is 16', '112 - 64 - 32 = 16: the old hole minus d\'s payload minus the new header', 'The arena is 512 bytes', 'my_free added 16 bytes'], answer: 1, explain: 'b\'s hole had 112 payload bytes. d takes 64, the remainder needs a 32-byte header, so 16 payload bytes remain. 112 >= 64 + 32 + 16, so the split was allowed.' },
      { q: 'On this machine (glibc 2.39), two consecutive malloc(100) calls returned pointers 112 bytes apart. What explains the 12 extra bytes?', options: ['A 32-byte header like ours', 'An 8-byte size field before each chunk, then rounding up to a multiple of 16', 'Random padding for security', 'malloc always returns 112 bytes'], answer: 1, explain: '100 + 8 = 108, rounded up to 16 gives a 112-byte chunk. glibc\'s used chunks carry only the size field as overhead.' },
    ],
    practical: { task: 'How many bytes of the 512-byte arena does my_malloc(40) consume in total, header included?', accept: ['80', '80 bytes'], hint: 'Round 40 up to a multiple of 16, then add HDR.', explain: '40 rounds up to 48 payload bytes, plus a 32-byte header: 80. The next block starts at offset 80, as the dump shows.' },
    revisitedIn: ['m6-trace-malloc'],
  }),

  L({
    id: 'm6-trace-printf', title: 'Tracing printf down to write()', level: 'advanced',
    summary: 'Follow printf through stdio\'s buffer to the write() system call, with real strace and gdb output, and see why output appears when it does.',
    prerequisites: ['m6-stdio', 'm3-printf'],
    intro: [
      '`printf` does not talk to the screen. It formats text into a **buffer** in your process\'s memory, which belongs to the `FILE` object `stdout`. Only when that buffer is **flushed** does the C library make a **system call**, `write(1, buffer, length)`, asking the kernel to deliver the bytes to file descriptor 1. The kernel then passes them to a terminal, a file or a pipe.',
      'Why buffer? A system call switches from your program into the kernel and back, which costs far more than copying a few bytes in memory. Collecting many small printf calls into one write() makes output much cheaper. The cost is that output is **delayed**, and that is the source of many puzzles: messages that appear in the wrong order, or never appear because the program crashed first.',
      'When stdio flushes depends on the stream\'s **buffering mode**. On first use, glibc checks what file descriptor 1 is. If it is a **terminal**, stdout is **line buffered**: it flushes at every newline. If it is a **file or a pipe**, stdout is **fully buffered**: it flushes when the buffer is full (4096 bytes in our measurements here), on `fflush`, and at `exit`. `stderr` is **unbuffered**: every call writes immediately. `setvbuf` changes the mode.',
      'We trace this with two tools. **strace** runs a program and prints every system call it makes. **gdb** can stop the program at the moment `write` is called and print the chain of functions that led there (a **backtrace**). The output quoted below was captured on this machine: x86-64 Ubuntu 24.04, kernel 7.0.0-43-generic, glibc 2.39 (`ldd --version`), gcc 13.3, strace 6.8, GNU gdb 15.1. **ltrace** (which traces library calls) is not installed here, so library calls are shown with gdb instead.',
      'The program runs for real, and its **System calls** tab shows the strace output of that run. In that run stdout is redirected to a file, so it is fully buffered, exactly like the file case below.',
    ],
    terms: [
      { term: 'System call', meaning: 'A request from a program to the kernel, such as write(), read() or mmap(). It crosses from user space into the kernel.' },
      { term: 'write(fd, buf, n)', meaning: 'The system call that hands n bytes at buf to the kernel for file descriptor fd. Returns the number of bytes accepted.' },
      { term: 'File descriptor', meaning: 'A small integer naming an open file in a process. 0 = stdin, 1 = stdout, 2 = stderr.' },
      { term: 'FILE / stream', meaning: 'stdio\'s user-space object around a file descriptor: it holds the buffer, its position and the buffering mode.' },
      { term: 'Buffer', meaning: 'Memory where stdio collects output before one write() sends it all.' },
      { term: 'Flush', meaning: 'Hand the buffered bytes to the kernel with write() and empty the buffer.' },
      { term: 'Line / fully / unbuffered', meaning: 'Flush at each newline / when the buffer is full (or on fflush or exit) / on every call.' },
      { term: 'strace', meaning: 'A Linux tool that runs a program and logs each system call with its arguments and return value.' },
      { term: 'Backtrace', meaning: 'The list of active function calls at a moment, innermost first (gdb command bt).' },
      { term: 'Pseudo-terminal (pty)', meaning: 'A software terminal device. Terminal windows and the script command use one; isatty() is true for it.' },
    ],
    lab: { id: 'm6-stdiobuf', props: { mode: 'full' }, caption: 'Step a sequence of printf, fflush and exit operations through a model of stdout\'s buffer. Switch between line buffered (terminal), fully buffered (pipe or file) and unbuffered (stderr) and watch exactly when write() is issued. The real strace captures from this machine are shown alongside the model.' },
    program: {
      realOnly: true,
      note: 'Open the System calls tab: that run had stdout redirected to a file, so the writes are "one two\\n", "direct\\n", the stderr line, then "three\\n" at exit. The step view itself makes stdout unbuffered so it can show text at the step that printed it, so the order you see there is not the buffered order.',
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <unistd.h>

int main(void) {
    printf("one ");                 // copied into stdout's buffer: no system call yet
    printf("two\\n");                // still buffered if stdout is a file or a pipe
    fflush(stdout);                 // now: write(1, "one two\\n", 8)
    printf("three\\n");              // buffered again
    write(1, "direct\\n", 7);        // a system call right now, bypassing the buffer
    fprintf(stderr, "to stderr\\n"); // stderr is unbuffered: write(2, ...) at once
    return 0;                       // exit() flushes the rest: write(1, "three\\n", 6)
}
`,
    },
    internals: [
      'Real strace output for this program on this machine (strace 6.8, glibc 2.39). With stdout redirected to a file: `write(1, "one two\\n", 8) = 8`, `write(1, "direct\\n", 7) = 7`, `write(2, "to stderr\\n", 10) = 10`, `write(1, "three\\n", 6) = 6`, so the file contains "one two", "direct", "three": direct overtook three, which was still waiting in the buffer. On a pseudo-terminal (run under `script -qc`): `write(1, "one two\\n", 8)`, `write(1, "three\\n", 6)`, `write(1, "direct\\n", 7)`, `write(2, …)`: line buffering flushed three at its newline.',
      'How stdio decides: in a full `strace ./pf > out.txt` of a one-line printf program, the first output does `fstat(1, {st_mode=S_IFREG|0664, …})` (on the terminal it reported `S_IFCHR`, a character device), then `brk(NULL)` and `brk(…)` as malloc sets up the heap for the stdout buffer, then a single `write(1, "n = 42\\n", 7) = 7` and `exit_group(0)`. The buffer is allocated on first use, and its size comes from the file\'s preferred block size (st_blksize). Writing 10000 bytes with 1000 printf calls into a file produced exactly three writes: 4096, 4096 and 1808 bytes.',
      'The library call chain, captured with `gdb -batch -ex "break write" -ex run -ex bt ./pf` on a terminal (addresses, arguments and some inlined frames removed; full text in the capture): `#0 __GI___libc_write (fd=1, buf=…, nbytes=7)` ← `#1 _IO_new_file_write` ← `#2 new_do_write` ← `#3 _IO_new_do_write` ← `#4 _IO_new_file_overflow (f=<_IO_2_1_stdout_>, ch=10)` ← `#5 _IO_default_xsputn` ← `#7 _IO_new_file_xsputn` ← `#9 __printf_buffer_flush_to_file` ← `#11 __vfprintf_internal (format="n = %d\\n")` ← `#12 __printf` ← `#13 main () at pf.c:4`. ch=10 is the newline that triggered the line-buffered flush. With stdout redirected to a file, the same breakpoint is hit later, from `_IO_flush_all` ← `_IO_cleanup` ← `__run_exit_handlers` ← `exit` ← `__libc_start_call_main`: the flush happens at exit, after main returned. These internal names are glibc 2.39\'s and change between versions; the structure (format → buffer → flush → write) does not.',
      'Below write() is the kernel: `__GI___libc_write` puts the system call number for write (1 on x86-64) in rax, the arguments in rdi, rsi and rdx, and executes the `syscall` instruction. The kernel copies the bytes out of your buffer into the file\'s page cache, a pipe buffer or the terminal driver, and returns the count. A short count or -1 with errno is possible, and stdio handles that for you.',
      'gcc rewrites some calls: `printf("two\\n")` with no conversions becomes `puts("two")` (objdump of the test program shows `call printf@plt` once, then `call puts@plt`). It shows up in an unbuffered trace: with `setvbuf(stdout, NULL, _IONBF, 0)`, `printf("world\\n")` produced two system calls, `write(1, "world", 5)` and `write(1, "\\n", 1)`, because puts writes the string and the newline separately.',
      'Other things that flush or lose buffered output: reading from stdin, on a line-buffered terminal, first flushes stdout (that is why a prompt without a newline still appears). `fork()` copies the unflushed buffer into the child, so text can be printed twice. `_exit()`, `abort()` or a crash such as SIGSEGV skip the flush, so the buffered text is lost.',
    ],
    experiments: [
      'In the lab, pick fully buffered and step printf("one "), printf("two\\n"), exit. How many write() calls happen, and when? Then switch to line buffered.',
      'Delete the fflush(stdout) line, run, and look at the System calls tab: how many write(1, …) calls remain, and in what order?',
      'Add `setvbuf(stdout, NULL, _IONBF, 0);` as the first line of main. Predict the number of write(1, …) calls (remember that printf("two\\n") becomes puts).',
      'Add `setvbuf(stdout, NULL, _IOLBF, 0);` instead. The run now behaves like a terminal even though stdout is a file: check the order in the System calls tab.',
      'Print 5000 characters with a loop of putchar and count the write calls in the System calls tab (fully buffered, 4096-byte buffer here, so the prediction is 2).',
    ],
    debug: {
      brief: 'A tool prints progress messages and they show up on the terminal. When it is run from a script with its output redirected (`./tool > log.txt` or `./tool | cat`), the log is empty, although the exit status is 0.',
      realOnly: true,
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <unistd.h>

int main(void) {
    printf("saving settings...\\n");
    // ... the real work would happen here ...
    printf("settings saved\\n");
    _exit(0);    // leave at once: skips exit(), so stdio buffers are never flushed
}
`,
      hint: 'On a terminal, when was each line written? And when stdout is a pipe or file? Which function normally writes the remaining buffer at the end?',
      rootCause: 'On a terminal stdout is line buffered, so each line is written at its newline and everything looks fine. Redirected, stdout is fully buffered and both lines wait in the buffer. `_exit(0)` ends the process immediately without running exit()\'s cleanup, so stdio never flushes and the bytes are lost. We captured it: `./lost | cat` prints nothing, and `strace -e trace=write,exit_group ./lost > out.txt` shows no write at all, only `exit_group(0)`.',
      fix: 'Return from main or call exit(0), which flushes all streams. If you really need _exit (for example in a child after fork), call fflush(stdout) first. A crash loses the buffer in the same way, so debug prints should go to stderr, or be followed by fflush.',
    },
    quiz: [
      { q: 'The lesson program runs with stdout redirected to a file. Which lines does the file contain, in order?', options: ['one two, three, direct', 'one two, direct, three', 'direct, one two, three', 'one, two, three, direct'], answer: 1, explain: 'fflush writes "one two\\n". "three\\n" waits in the buffer; write(1, "direct\\n") goes straight to the kernel; exit flushes "three\\n" last. strace on this machine showed exactly this order.' },
      { q: 'On a terminal: printf("a"); printf("b\\n"); How many write() system calls do these two lines cause?', options: ['0', '1', '2', '3'], answer: 1, explain: 'Line buffering collects "a", then the newline of the second call flushes "ab\\n" with one write. Our pty capture showed write(1, "one two\\n", 8) for printf("one ") + printf("two\\n").' },
      { q: '1000 calls of printf("0123456789") with stdout redirected to a file on this machine. How many write() calls did strace show?', options: ['1000', '1', '3', '10'], answer: 2, explain: 'The 4096-byte buffer filled twice (4096 + 4096), and exit flushed the remaining 1808 bytes: 3 writes for 10000 bytes.' },
      { q: 'In the terminal backtrace, _IO_new_file_overflow was called with ch=10. What does that mean?', options: ['The buffer overflowed and corrupted memory', 'Character 10 is the newline that made the line-buffered stream flush', 'printf was called 10 times', 'fd 10 was used'], answer: 1, explain: '10 is \'\\n\' in ASCII. "Overflow" is stdio\'s name for "the buffer needs emptying", not a memory error.' },
    ],
    practical: { task: 'With stdout redirected to a file, how many bytes does the last write() system call of the lesson program send?', accept: ['6', '6 bytes'], hint: 'Which text is still in the buffer when main returns?', explain: '"three\\n" is 6 bytes, written by exit\'s flush: write(1, "three\\n", 6) = 6.' },
    revisitedIn: ['m6-trace-malloc'],
  }),

  L({
    id: 'm6-trace-malloc', title: 'Tracing malloc down to brk()/mmap()', level: 'advanced',
    summary: 'See with strace when glibc\'s malloc asks the kernel for memory: brk() to grow the heap for small blocks, mmap() for large ones, and the dynamic mmap threshold.',
    prerequisites: ['m6-allocator', 'm6-trace-printf'],
    intro: [
      'malloc is not a system call. It is library code (in glibc) that manages memory it has already obtained from the kernel, like our arena allocator. Only when it runs out does it ask the kernel for more, with one of two system calls: **brk()** or **mmap()**.',
      '**brk** moves the **program break**, the end of the process\'s **heap** segment, which sits after the program\'s data. Moving it up makes more addresses usable. glibc\'s **main arena** lives there: small requests are carved out of it, and freed blocks go back into glibc\'s lists for reuse, usually not back to the kernel.',
      '**mmap** asks the kernel for a fresh, separate region of pages anywhere in the address space. glibc uses it for **large** requests: a block bigger than the **mmap threshold** gets its own mapping, and `free` gives it straight back with **munmap**. That way one huge temporary buffer does not leave a hole in the heap.',
      'The threshold (**M_MMAP_THRESHOLD**) starts at **128 KiB** but is **dynamic** in glibc: when you free an mmap()ed block larger than the current threshold, glibc raises the threshold to that block\'s size (up to a maximum of 32 MiB on 64-bit systems), assuming that blocks of that size will be needed again and are cheaper to keep in the heap. Setting the threshold yourself with `mallopt(M_MMAP_THRESHOLD, n)` turns this adjustment off.',
      'All output below was captured on this machine (x86-64, kernel 7.0.0-43-generic, glibc 2.39, strace 6.8). The program runs for real, and its **System calls** tab shows the brk and mmap calls of that run (the sandbox uses glibc 2.36, which follows the same rules).',
    ],
    terms: [
      { term: 'Program break', meaning: 'The end of the heap segment. brk() moves it; addresses below it (down to the heap start) are usable.' },
      { term: 'brk() / sbrk()', meaning: 'System call / library wrapper that moves the program break. brk(NULL) in strace just asks where it is now.' },
      { term: 'mmap() / munmap()', meaning: 'System calls that create / remove a mapping of pages. MAP_ANONYMOUS means memory not backed by a file, filled with zeros.' },
      { term: 'Main arena', meaning: 'glibc\'s allocator state for the brk heap, used by the main thread.' },
      { term: 'M_MMAP_THRESHOLD', meaning: 'Request size above which glibc uses a separate mmap() for the block. 128 KiB at start, adjusted dynamically unless set with mallopt.' },
      { term: 'mallopt()', meaning: 'glibc function (declared in <malloc.h>) that sets allocator parameters such as M_MMAP_THRESHOLD.' },
      { term: 'Page', meaning: 'The unit the kernel maps memory in: 4096 bytes on x86-64 Linux by default.' },
      { term: 'ENOMEM', meaning: 'The errno value "Cannot allocate memory": the kernel refused to provide the memory.' },
    ],
    program: {
      realOnly: true,
      note: 'Look at the System calls tab: brk calls for the first small malloc, mmap/munmap pairs for the first 200 KiB block and the 1 MiB block, then a brk (not an mmap) for the second 200 KiB block. The results are printed at the end so the printf calls do not mix with the allocations in the trace.',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>

// Addresses as plain numbers (subtracting pointers to different objects is undefined in C).
static long addr_diff(void *a, void *b) {
    return (long)((intptr_t)a - (intptr_t)b);
}

// Within 16 MiB of the first heap block? Then it came from the brk heap, not a separate mmap.
static const char *where(void *p, void *heap) {
    long d = addr_diff(p, heap);
    return (d > -16L * 1024 * 1024 && d < 16L * 1024 * 1024) ? "heap (brk)" : "own mapping (mmap)";
}

int main(void) {
    // 1. Small requests come from the heap. The first malloc makes glibc set it up with brk().
    char *s1 = malloc(100);
    char *s2 = malloc(100);
    if (s1 == NULL || s2 == NULL) {
        return 1;
    }
    long gap = addr_diff(s2, s1);

    // 2. 200 KiB is above the initial 128 KiB mmap threshold: mmap() now, munmap() on free.
    char *m1 = malloc(200 * 1024);
    const char *w1 = m1 ? where(m1, s1) : "failed";
    free(m1);                        // freeing an mmap()ed chunk also raises the threshold

    // 3. 1 MiB: still above the (raised) threshold, so mmap() again.
    char *big = malloc(1024 * 1024);
    if (big == NULL) {
        return 1;
    }
    memset(big, 'x', 1024 * 1024);   // touching the pages makes the kernel back them with RAM
    const char *wb = where(big, s1);
    free(big);                       // munmap(); the threshold rises to about 1 MiB

    // 4. The same 200 KiB request now comes from the heap: brk() grows it.
    char *m2 = malloc(200 * 1024);
    const char *w2 = m2 ? where(m2, s1) : "failed";
    free(m2);
    free(s2);
    free(s1);

    printf("s2 - s1 = %ld bytes for a 100-byte request\\n", gap);
    printf("first 200 KiB block:  %s\\n", w1);
    printf("1 MiB block:          %s\\n", wb);
    printf("second 200 KiB block: %s\\n", w2);
    return 0;
}
`,
    },
    internals: [
      'Real strace output of this program on this machine (`strace -e trace=brk,mmap,munmap,write ./tm > out.txt`, addresses vary with ASLR): `brk(NULL) = 0x56362cc62000`, `brk(0x56362cc83000) = 0x56362cc83000` (first malloc sets up the heap: 0x21000 = 135168 bytes, 132 KiB, more than asked so later requests need no system call), `mmap(NULL, 208896, PROT_READ|PROT_WRITE, MAP_PRIVATE|MAP_ANONYMOUS, -1, 0)` and `munmap(…, 208896)` (first 200 KiB block), `mmap(NULL, 1052672, …)` and `munmap(…, 1052672)` (1 MiB block), then `brk(0x56362ccb5000)` (second 200 KiB block, from the heap), and finally the one `write(1, …, 158)`.',
      'Sizes: 208896 = 204800 + 4096 and 1052672 = 1048576 + 4096. The request plus glibc\'s small chunk header is rounded up to whole pages, so each mmap()ed block wastes most of one page. This is one reason not to use mmap for small blocks: a 100-byte request would cost a 4096-byte page and two system calls.',
      'The dynamic threshold, verified: a loop that does malloc(200 KiB) then free three times printed the first block at a 0x7f… address (mmap) and the second and third at the same heap address (0x55…), with strace showing one mmap/munmap pair followed by a single brk. Freeing the mmap()ed 200 KiB block raised the threshold above 200 KiB. With `mallopt(M_MMAP_THRESHOLD, 128 * 1024)` first, all three rounds did mmap and munmap. The threshold can also be set without recompiling: `GLIBC_TUNABLES=glibc.malloc.mmap_threshold=1048576 ./thr` made all three blocks come from the heap.',
      'free() on a heap block normally does not call brk: the memory stays in glibc\'s bins for the next malloc. Only when the free space at the top of the heap exceeds the trim threshold (M_TRIM_THRESHOLD, 128 KiB by default, and twice the mmap threshold once that has been adjusted dynamically) does glibc shrink the heap with brk. That is why a process\'s memory use often does not drop after it frees many small blocks.',
      'Threads: we ran a program whose new thread calls malloc(32). strace -f showed the thread doing `mmap(NULL, 134217728, PROT_NONE, …)`, `munmap(…, 67108864)` and `mprotect(…, 135168, PROT_READ|PROT_WRITE)`: glibc reserved address space for a separate arena for that thread, kept an aligned 64 MiB of it, and made only the first 132 KiB usable. The thread\'s pointer was 0x7fc664000b70, far from the main heap at 0x555c2b6af2a0.',
      'mmap()ed anonymous memory is zero-filled by the kernel, and pages get physical RAM only when first touched (demand paging). That is why calloc can skip clearing a fresh mmap()ed block, and why malloc of a huge size can succeed while using little RAM until memset touches it. Linux\'s overcommit policy (vm.overcommit_memory, 0 = heuristic on this machine) decides whether a too-large request is refused up front with ENOMEM.',
    ],
    experiments: [
      'Change the 1 MiB request to 100 KiB (below 128 KiB) and predict whether the System calls tab still shows an mmap for it.',
      'Add `#include <malloc.h>` and `mallopt(M_MMAP_THRESHOLD, 128 * 1024);` as the first line of main. Which line of the output changes, and why?',
      'Swap steps 2 and 3 (allocate and free the 1 MiB block first). Is the first 200 KiB block still an mmap?',
      'Allocate 1000 blocks of 100 bytes in a loop without freeing them. How many brk calls appear? Roughly how much does the heap grow per brk?',
      'Remove the memset of big. The trace does not change: mmap reserves the pages, and RAM is used only when a page is first touched.',
    ],
    debug: {
      brief: 'A program grows a buffer to the size given by a file header. The header is damaged, the size is huge, and the program crashes with a segmentation fault instead of reporting an error. The message printed before the crash shows the size.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    size_t cap = 64;
    char *buf = malloc(cap);
    if (buf == NULL) {
        return 1;
    }
    strcpy(buf, "header");

    // The record count comes from a damaged file header: 0x00FFFFFF instead of 12.
    unsigned int records = 0x00FFFFFF;
    size_t need = (size_t)records * 65536;        // about 1 TiB
    printf("growing buffer to %zu bytes\\n", need);
    fflush(stdout);

    buf = realloc(buf, need);    // BUG: on failure the old block is lost and buf becomes NULL
    memset(buf, 0, need);
    printf("buffer ready\\n");
    free(buf);
    return 0;
}
`,
      hint: 'What does realloc return when the kernel refuses the memory? What happens to buf, and to the old 64-byte block?',
      rootCause: 'About 1 TiB cannot be provided. On this machine strace showed `brk(…)` failing (the break did not move), then `mmap(NULL, 1099511697408, …) = -1 ENOMEM (Cannot allocate memory)`, so realloc returned NULL. `buf = realloc(buf, need)` overwrote the only pointer to the old block with NULL (a leak), and memset(NULL, …) was killed by SIGSEGV with si_addr=NULL. The result can differ on systems configured to overcommit memory without limit, but the code is wrong either way.',
      fix: 'Validate sizes read from files before using them, and use the safe idiom: `char *tmp = realloc(buf, need); if (tmp == NULL) { free(buf); report the error; } else buf = tmp;`. Also check `(size_t)records * 65536` against a sensible maximum.',
    },
    quiz: [
      { q: 'A program\'s first call is malloc(16). Which system calls does glibc make for it on this machine?', options: ['mmap of 16 bytes', 'brk(NULL) then brk to grow the heap by about 132 KiB', 'None: malloc never calls the kernel', 'sbrk(16)'], answer: 1, explain: 'The first malloc sets up the main arena: brk(NULL) finds the current break, then brk grows it by 0x21000 bytes in our trace, much more than 16 so later small mallocs need no system call.' },
      { q: 'In a fresh program, malloc(1024 * 1024) then free. What does strace show?', options: ['brk up, then brk down', 'mmap(NULL, 1052672, …) then munmap(…, 1052672)', 'Nothing', 'mmap, and no munmap until exit'], answer: 1, explain: '1 MiB is above the 128 KiB threshold, so it gets its own mapping (request + header rounded up to pages), and free returns it with munmap.' },
      { q: 'malloc(200 KiB); free; malloc(200 KiB) again. Where does the second block come from (glibc defaults)?', options: ['A new mmap, like the first', 'The heap: freeing the first mmap()ed block raised the threshold above 200 KiB', 'The same mapping, kept after free', 'The stack'], answer: 1, explain: 'Verified on this machine: the second block came from the heap (brk), because glibc raised M_MMAP_THRESHOLD to the size of the freed mmap()ed chunk.' },
      { q: 'A program frees 10 000 small blocks. Will its heap shrink immediately?', options: ['Yes, free always calls brk', 'Not necessarily: freed chunks go to glibc\'s bins; brk shrinks only when the free top of the heap exceeds the trim threshold', 'Yes, via munmap', 'Only if the program calls exit'], answer: 1, explain: 'Freed heap memory is kept for reuse. Only free space at the very top of the heap, above M_TRIM_THRESHOLD, is returned with brk.' },
    ],
    practical: { task: 'How many bytes did the mmap() for the 1 MiB block request on this machine (the number in the strace line)?', accept: ['1052672', '1052672 bytes', '1 mib + 4096', '1048576 + 4096'], hint: '1 MiB plus one page.', explain: '1048576 bytes requested plus glibc\'s chunk header, rounded up to whole 4096-byte pages: 1052672.' },
  }),
];
