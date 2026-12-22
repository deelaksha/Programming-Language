import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 10, status: 'ready' });

// m10-strace split into 2 one-idea lessons: strace (system calls) and ltrace (library calls).
// ltrace is NOT installed on the course machine or in the sandbox: no ltrace output is shown. The library-call
// traces quoted come from gdb dprintf and LD_DEBUG=bindings. All transcripts: strace 6.8, GNU gdb 15.1,
// gcc 13.3, glibc 2.39 on x86-64 Ubuntu 24.04 (this machine).
export const parts: Lesson[] = [
  L({
    id: 'm10-strace.1', title: 'strace',
    summary: 'strace prints every system call a program makes, with decoded arguments and result, without source code or recompiling.',
    prerequisites: ['m10-gdb', 'm3-strings'],
    intro: [
      'Every request a program makes to the outside world is a **system call**: opening and reading files, writing to the terminal, creating processes, sending packets. **strace** is a wiretap on that line. It prints each system call with its arguments and result while the program runs, using **ptrace**, the same mechanism gdb uses. It needs no source code and no -g: `strace ./prog`.',
      'A line reads `openat(AT_FDCWD, "/tmp/st1-demo.txt", O_RDONLY) = 3`: the call\'s name, its decoded arguments (**AT_FDCWD** means "relative to the current directory"), and after `=` the result, here the new **file descriptor** 3. **A failure shows -1 plus the errno name and text**: `= -1 ENOENT (No such file or directory)`. That **errno** is what your C code sees. So strace is the fastest answer to "which file does this program really open?" and "why does it fail?".',
      'Useful options: `-f` follows child processes and threads; `-e trace=openat,read` shows only some calls (`-e trace=%file` picks every call that takes a file name); `-T` adds the time spent in each call; `-c` prints a summary table instead; `-o file` writes to a file; `-p PID` attaches to a running process. The program creates, reads and deletes a small file, then tries to open one that does not exist. Real mode runs it under `strace -f` and shows the result in the System calls tab.',
    ],
    terms: [
      { term: 'System call', meaning: 'A request from a program to the kernel (openat, read, write, mmap, clone…), made with the syscall instruction.' },
      { term: 'strace', meaning: 'A tool that prints the system calls of a process, using ptrace.' },
      { term: 'errno', meaning: 'The error number of a failed system call (ENOENT, EACCES…). The C library stores it in the variable errno.' },
      { term: 'File descriptor', meaning: 'A small integer that refers to an open file in a process (0 stdin, 1 stdout, 2 stderr, then 3, 4…).' },
      { term: 'ptrace', meaning: 'The system call that lets one process stop, inspect and control another: used by strace and gdb.' },
      { term: 'AT_FDCWD', meaning: 'An openat argument meaning "relative paths start at the current working directory".' },
    ],
    program: { realOnly: true, note: 'In the System calls tab, find the two openat calls for /tmp/st1-demo.txt, the write and the read of 13 bytes, the failed openat with ENOENT, and the single write(1, …) near the end that prints both lines. The C function open() appears as the system call openat.', code: `#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    const char *path = "/tmp/st1-demo.txt";
    const char *msg = "hello strace\\n";
    int fd = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (fd < 0) { perror("open"); return 1; }
    write(fd, msg, strlen(msg));
    close(fd);

    char buf[64] = {0};
    fd = open(path, O_RDONLY);
    ssize_t n = read(fd, buf, sizeof buf - 1);
    close(fd);
    unlink(path);

    int missing = open("/tmp/st1-no-such-file", O_RDONLY);
    printf("read %zd bytes: %s", n, buf);
    printf("open of a missing file returned %d\\n", missing);
    return 0;
}
` },
    internals: [
      '**Trace.** The trace of this program on this machine (`strace -o st1.trace ./st1 > /dev/null`), trimmed with …:\n```\nexecve("./st1", ["./st1"], 0x7ffe1c063fd0 /* 47 vars */) = 0\n…\nopenat(AT_FDCWD, "/etc/ld.so.cache", O_RDONLY|O_CLOEXEC) = 3\n…\nopenat(AT_FDCWD, "/lib/x86_64-linux-gnu/libc.so.6", O_RDONLY|O_CLOEXEC) = 3\n…\nopenat(AT_FDCWD, "/tmp/st1-demo.txt", O_WRONLY|O_CREAT|O_TRUNC, 0644) = 3\nwrite(3, "hello strace\\n", 13)          = 13\nclose(3)                                = 0\nopenat(AT_FDCWD, "/tmp/st1-demo.txt", O_RDONLY) = 3\nread(3, "hello strace\\n", 63)           = 13\nclose(3)                                = 0\nunlink("/tmp/st1-demo.txt")             = 0\nopenat(AT_FDCWD, "/tmp/st1-no-such-file", O_RDONLY) = -1 ENOENT (No such file or directory)\nfstat(1, {st_mode=S_IFCHR|0666, st_rdev=makedev(0x1, 0x3), ...}) = 0\nioctl(1, TCGETS, 0x7ffd37e45170)        = -1 ENOTTY (Inappropriate ioctl for device)\n…\nwrite(1, "read 13 bytes: hello strace\\nopen"..., 63) = 63\nexit_group(0)                           = ?\n+++ exited with 0 +++\n```\nBoth printf calls became one write at the end: stdout was not a terminal, so stdio buffered the output. The fstat and ioctl(TCGETS) on fd 1 are stdio checking what stdout is; ENOTTY means "not a terminal".',
      '**Load.** The first part of the trace (about 30 calls before main) is the **dynamic loader** mapping libc: execve, opening ld.so.cache and libc.so.6, reading libc\'s ELF header, several mmap calls, arch_prctl, mprotect. Those start-up calls differ between glibc versions and distributions (the sandbox\'s glibc 2.36 makes a slightly different list), so compare traces from the line where your own code starts.',
      '**Cost.** `strace -c ./st1` summarised the same run: 43 calls in total, 3 of them errors (access, openat, ioctl), with the time spent per call. `-T` appends each call\'s duration, for example `openat(AT_FDCWD, "/tmp/st1-demo.txt", O_RDONLY) = 3 <0.000048>`. How it works: strace uses ptrace, so the kernel stops the traced process at the entry and exit of every system call and lets strace read its registers and memory. Those two stops per call make programs that make many system calls much slower. On this machine `/proc/sys/kernel/yama/ptrace_scope` is 1, so an ordinary user can trace programs it starts, but attaching with `-p PID` to an already running process needs root (or CAP_SYS_PTRACE).',
    ],
    experiments: [
      'Example 1: `open("/tmp/st1-demo.txt", O_RDONLY)` appears in the trace as `openat(AT_FDCWD, "/tmp/st1-demo.txt", O_RDONLY) = 3`. glibc\'s open() is implemented with the openat system call; 3 is the lowest free file descriptor, because 0, 1 and 2 are already open.',
      'Example 2: `open("/tmp/st1-no-such-file", O_RDONLY)` shows `= -1 ENOENT (No such file or directory)`. The program sees only -1 (it prints "returned -1"); strace also shows the reason.',
      'Example 3: `strace -e trace=openat,read,write,close ./st1` hides everything else. With -T added, each line ends with the seconds spent in the kernel, such as `<0.000091>` for the 13-byte write.',
      'Change `sizeof buf - 1` in read() to 5. How many bytes does read return now, and what does the program print?',
    ],
    debug: {
      brief: 'A service loads its settings with `fopen("settings.conf", "r")`, counts the lines, and prints "loaded N settings". On the developer\'s machine it reports 12 settings; on the server it says "loaded 0 settings" and runs with defaults, without any error message. `strace -e trace=%file ./service` on the server ends with `openat(AT_FDCWD, "settings.conf", O_RDONLY) = -1 ENOENT (No such file or directory)`. What is wrong?',
      hint: 'Is the path absolute or relative? Relative to what? And what does the program do when fopen returns NULL?',
      rootCause: 'The path is relative, so it is looked up in the **current working directory** (that is what AT_FDCWD means), and a service manager starts the program in a different directory from the developer\'s shell. The program also treats a failed fopen as "no settings" instead of an error, so nothing was reported.',
      fix: 'Use an absolute path (or one built from a configured directory), and report failures: `if (f == NULL) { perror("settings.conf"); return 1; }`. When a program silently ignores a file, `strace -e trace=%file` shows every path it tried in seconds.',
    },
    quiz: [
      { q: 'A trace line reads `openat(AT_FDCWD, "/etc/app.conf", O_RDONLY) = -1 EACCES (Permission denied)`. What happened?', options: ['The file does not exist', 'The file exists but the process may not read it', 'The disk is full', 'strace blocked the call'], answer: 1, explain: 'EACCES is a permission error. A missing file would be ENOENT.' },
      { q: 'A program calls printf 3 times and its stdout is redirected to a file. How many write system calls do you typically see for them?', options: ['3', '1 (at exit or when the buffer fills)', '0', '6'], answer: 1, explain: 'When stdout is not a terminal, stdio fully buffers it and writes the buffer in one call. On a terminal it is line-buffered: one write per line.' },
      { q: 'Which strace option also traces child processes created by fork?', options: ['-c', '-f', '-T', '-s'], answer: 1, explain: '-f follows forks and threads. Each line is then prefixed with the PID.' },
      { q: 'Why can strace make a program much slower?', options: ['It recompiles it', 'The kernel stops the program at every system call entry and exit to let strace read it', 'It disables caches', 'It runs it in a VM'], answer: 1, explain: 'ptrace-based tracing costs two stops and context switches per system call.' },
    ],
    practical: { task: 'Which strace option prints a summary table (count, errors and time per system call) instead of every call?', accept: ['-c', 'c', 'strace -c'], hint: 'Think "count".', explain: '`strace -c ./prog`. Combine with -f to include child processes.' },
  }),

  L({
    id: 'm10-strace.2', title: 'ltrace',
    summary: 'ltrace prints a program\'s calls into shared libraries such as strlen and malloc. When it is missing, gdb dprintf and LD_DEBUG show the same calls.',
    prerequisites: ['m10-strace.1'],
    intro: [
      'strace shows only what reaches the kernel. Most of a C program\'s work happens before that, in calls to **shared libraries**: strlen, malloc, strcat and printf all run inside libc.so.6, and many never make a system call. **ltrace** prints each **library call** with its arguments and return value, the way strace prints system calls: `ltrace ./prog`.',
      'It works because calls into a shared library go through small jump stubs in the **PLT** (procedure linkage table). ltrace finds the stubs in the executable and puts a breakpoint on each, so it stops at every library call, prints it, and lets the program continue. The **dynamic loader (ld.so)** connects each stub to the real function.',
      '**ltrace is not installed on this machine or in the course sandbox**, so no ltrace output is shown. Two available tools give the same information: gdb\'s **dprintf** command, a breakpoint that prints and continues, and the loader\'s **LD_DEBUG** variable (`LD_DEBUG=bindings`). The program builds a string with a few library calls whose arguments are easy to spot in a trace.',
    ],
    terms: [
      { term: 'ltrace', meaning: 'A tool that prints calls from a program into shared libraries, with arguments and return values.' },
      { term: 'Library call', meaning: 'A call to a function in a shared library (libc.so.6), such as strlen or malloc. It may or may not lead to a system call.' },
      { term: 'PLT', meaning: 'Procedure linkage table: small stubs through which a program calls functions in shared libraries.' },
      { term: 'dprintf (gdb)', meaning: 'A breakpoint that prints a formatted message and continues automatically.' },
      { term: 'LD_DEBUG', meaning: 'An environment variable that makes the dynamic loader report its work; LD_DEBUG=bindings lists each symbol it binds.' },
      { term: 'Dynamic loader (ld.so)', meaning: 'The program that runs first, maps shared libraries such as libc.so.6 and resolves their symbols.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    const char *words[] = {"switch", "port", "vlan"};
    size_t total = 0;
    for (int i = 0; i < 3; i++)
        total += strlen(words[i]);       // a call into libc.so.6
    char *buf = malloc(total + 1);
    if (buf == NULL) return 1;
    buf[0] = '\\0';
    for (int i = 0; i < 3; i++)
        strcat(buf, words[i]);
    printf("%s has %zu letters\\n", buf, strlen(buf));
    free(buf);
    return 0;
}
`, note: 'Count the library calls before you run it: three strlen, one malloc(15), three strcat, then strlen, printf and free. strlen and strcat never need the kernel, so strace shows only the heap being set up and the final write; a library-call trace shows every call.' },
    internals: [
      '**Trace.** A call-by-call trace with gdb (GNU gdb 15.1; the program built with gcc 13.3, -g, output to a pipe):\n```\n$ gdb -q -batch -ex start \\\n    -ex \'dprintf strlen,"strlen(\\"%s\\")\\n",(char *)$rdi\' \\\n    -ex \'dprintf malloc,"malloc(%lu)\\n",$rdi\' \\\n    -ex \'dprintf strcat,"strcat(\\"%s\\", \\"%s\\")\\n",(char *)$rdi,(char *)$rsi\' \\\n    -ex continue ./lt\n…\nstrlen("switch")\nstrlen("port")\nstrlen("vlan")\nmalloc(15)\nstrcat("", "switch")\nstrcat("switch", "port")\nstrcat("switchport", "vlan")\nstrlen("switchportvlan")\nstrlen("switchportvlan")\nmalloc(4096)\nswitchportvlan has 14 letters\n```\nThe first argument of a function is in RDI and the second in RSI (the x86-64 calling convention), which is why the dprintf commands print $rdi and $rsi. The second strlen("switchportvlan") comes from inside printf (formatting %s), and malloc(4096) is stdio allocating stdout\'s buffer: library calls made by the library itself. ltrace by default shows only the calls the program itself makes through its PLT.',
      '**Bind.** `LD_DEBUG=bindings ./lt` makes the dynamic loader report each symbol it binds for the program (trimmed; each line starts with the PID):\n```\nbinding file ./lt [0] to /lib/x86_64-linux-gnu/libc.so.6 [0]: normal symbol `free\' [GLIBC_2.2.5]\nbinding file ./lt [0] to /lib/x86_64-linux-gnu/libc.so.6 [0]: normal symbol `strlen\' [GLIBC_2.2.5]\n…\nbinding file ./lt [0] to /lib/x86_64-linux-gnu/libc.so.6 [0]: normal symbol `printf\' [GLIBC_2.2.5]\nbinding file ./lt [0] to /lib/x86_64-linux-gnu/libc.so.6 [0]: normal symbol `malloc\' [GLIBC_2.2.5]\nbinding file ./lt [0] to /lib/x86_64-linux-gnu/libc.so.6 [0]: normal symbol `strcat\' [GLIBC_2.2.5]\n```\nThat lists which library functions the program uses and where each one was found, once each, not every call. Ubuntu\'s gcc links with BIND_NOW (`readelf -d lt` shows `FLAGS BIND_NOW` and `FLAGS_1 NOW PIE`), so all of them are bound at start-up, before main.',
      '**Limits.** ltrace\'s usual options mirror strace\'s: `-c` for a summary, `-f` to follow children, `-e malloc+free` to select calls, `-S` to show system calls as well. Because it relies on PLT breakpoints, it cannot see calls the compiler replaced with inline code (gcc often turns `strlen("abc")` into the constant 3) or calls inside the same library. Uprobes with bpftrace (m10-ebpf) do a similar job with less overhead.',
    ],
    experiments: [
      'Example 1: `strlen(words[i])` in a loop over {"switch", "port", "vlan"} gives three library calls, `strlen("switch")`, `strlen("port")`, `strlen("vlan")`, returning 6, 4 and 4. None of them enters the kernel, so strace shows nothing for them.',
      'Example 2: `malloc(total + 1)` with total = 14 shows up as `malloc(15)`. In strace on this machine, that first malloc appears only as a getrandom and two brk calls that create the heap (132 KiB); the later malloc(4096) inside printf makes no system call at all, because the heap already has room.',
      'Example 3: `printf("%s has %zu letters\\n", buf, strlen(buf))` is one library call from the program, but the gdb trace shows a second `strlen("switchportvlan")` and a `malloc(4096)` made inside printf. A library-call trace shows the library\'s own internal calls only if the tool follows them (gdb\'s breakpoints do).',
      'In gdb, add `dprintf free,"free(%p)\\n",$rdi` and run again: one free of the buffer appears before the program exits.',
    ],
    debug: {
      brief: 'count_spaces() is correct (it prints 4) but slow on long strings. A gdb dprintf on strlen, as in the internals section, shows strlen("set vlan 10 name red") called 21 times for one call of count_spaces (an -O0 build). Why so many?',
      code: `#include <stdio.h>
#include <string.h>

int count_spaces(const char *s) {
    int n = 0;
    for (size_t i = 0; i < strlen(s); i++)
        if (s[i] == ' ')
            n++;
    return n;
}

int main(void) {
    printf("%d\\n", count_spaces("set vlan 10 name red"));
    return 0;
}
`,
      hint: 'How often is a for loop\'s condition evaluated? What does strlen do each time?',
      rootCause: 'The condition `i < strlen(s)` is evaluated before every pass and once more at the end: 20 characters, so 21 times. Each strlen walks the whole string, so the loop does about n² work instead of n. A library-call trace makes this visible immediately; the output alone does not.',
      fix: 'Compute the length once: `size_t len = strlen(s); for (size_t i = 0; i < len; i++)`, or loop until the terminator: `for (size_t i = 0; s[i] != \'\\0\'; i++)`.',
    },
    quiz: [
      { q: 'Which tool shows a program\'s calls to strlen and malloc?', options: ['strace', 'ltrace', 'ulimit', 'readelf'], answer: 1, explain: 'strlen and malloc are library functions; strace only sees system calls, and strlen never makes one.' },
      { q: 'How does ltrace stop at each library call?', options: ['It recompiles the program', 'It puts breakpoints on the PLT stubs through which the program calls shared libraries', 'It reads the kernel log', 'It replaces libc with its own copy'], answer: 1, explain: 'Every call into a shared library goes through a PLT stub, so a breakpoint there catches each call.' },
      { q: 'In gdb on x86-64 Linux, which register holds the first argument when a breakpoint on strlen is hit?', options: ['RAX', 'RDI', 'RSP', 'RIP'], answer: 1, explain: 'The System V calling convention passes the first integer or pointer arguments in RDI, RSI, RDX, RCX, R8, R9.' },
      { q: 'What does `LD_DEBUG=bindings ./prog` print?', options: ['Every call to every library function', 'One line for each symbol the dynamic loader binds, and which library it came from', 'The system calls of the program', 'The program\'s source lines'], answer: 1, explain: 'It reports bindings, once per symbol; with BIND_NOW they all happen at start-up. For each call, use ltrace or gdb dprintf.' },
    ],
    practical: { task: 'Which gdb command sets a breakpoint that prints a message and continues automatically, without stopping?', accept: ['dprintf'], hint: 'A "dynamic printf".', explain: '`dprintf location,"format",args…`: gdb prints the message each time location is reached and continues.' },
    revisitedIn: ['m10-ebpf'],
  }),
];
