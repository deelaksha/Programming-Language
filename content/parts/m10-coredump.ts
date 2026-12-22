import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 10, status: 'ready' });

// m10-coredump split into 2 one-idea lessons: the segmentation fault (how a crash is reported) and the
// core dump (how to keep it and read it in gdb). Both programs are real (fork, signals, resource limits).
// The crashing code is in the debug exercises; the programs only make a child crash and report it.
// Transcripts: gcc 13.3, GNU gdb 15.1, glibc 2.39 on x86-64 Ubuntu 24.04 (this machine).
export const parts: Lesson[] = [
  L({
    id: 'm10-coredump.1', title: 'Segmentation fault',
    summary: 'An invalid memory access makes the CPU fault, and the kernel kills the process with SIGSEGV. A shell reports that as exit status 139.',
    prerequisites: ['m10-gdb', 'm10-gdb-regs', 'm3-struct'],
    intro: [
      'A **segmentation fault** is an access to memory the program may not touch. Either nothing is mapped at the address (NULL, a wild pointer, unmapped memory), or a mapped page is used the wrong way (writing read-only memory). A **NULL pointer dereference** is the classic case. The CPU raises a **page fault**, the kernel finds the access invalid, and it sends the signal **SIGSEGV** (number 11). Unless the program handles it, the process dies.',
      'A shell reports the death as `Segmentation fault (core dumped)`. The exit status `$?` is **128 + the signal number**: 128 + 11 = **139**. Other crash signals follow the same rule. **SIGABRT (6)**, sent by abort() when for example glibc detects heap corruption, gives 134. SIGFPE (8, integer division by zero) gives 136.',
      'The program crashes two child processes on purpose: one writes through a NULL pointer, one calls abort(). The parent reports how each died. The crashes happen in the children, so the program as a whole runs to the end.',
    ],
    terms: [
      { term: 'Segmentation fault (SIGSEGV, 11)', meaning: 'The signal sent for an invalid memory access.' },
      { term: 'Page fault', meaning: 'A CPU exception when an access fails with the current page tables. The kernel fixes it (for example loads the page) or signals the process.' },
      { term: 'NULL pointer dereference', meaning: 'Accessing memory through a pointer whose value is 0. Address 0 is never mapped for user programs on Linux, so it faults.' },
      { term: 'SIGABRT (6)', meaning: 'Sent by abort(): a failed assert(), or glibc detecting heap corruption such as a double free.' },
      { term: 'Exit status 128 + N', meaning: 'How a shell reports a process killed by signal N (139 = SIGSEGV, 134 = SIGABRT).' },
    ],
    program: { realOnly: true, note: 'Each child crashes; the parent collects its status with waitpid() and decodes it with WIFSIGNALED and WTERMSIG. In the System calls tab, find the child\'s "--- SIGSEGV {si_signo=SIGSEGV, si_code=SEGV_MAPERR, si_addr=NULL} ---" and "+++ killed by SIGSEGV". fflush(stdout) empties the buffer before the next fork(), so the child never gets a copy of text that is waiting to be printed.', code: `#define _POSIX_C_SOURCE 200809L
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

// Start a child, let it crash in a chosen way, and report how it died.
static void crash_child(int how) {
    pid_t pid = fork();
    if (pid == 0) {
        if (how == 1) {
            volatile int *p = NULL;
            *p = 42;                     // write to address 0: SIGSEGV
        } else {
            abort();                     // what assert() and glibc call: SIGABRT
        }
        _exit(0);                        // never reached
    }
    int status;
    waitpid(pid, &status, 0);
    if (WIFSIGNALED(status)) {
        int sig = WTERMSIG(status);
        printf("killed by signal %d (%s); a shell reports exit status %d\\n",
               sig, strsignal(sig), 128 + sig);
        fflush(stdout);                  // empty the buffer before the next fork() copies it
    }
}

int main(void) {
    crash_child(1);
    crash_child(2);
    return 0;
}
` },
    internals: [
      '**Log.** The kernel also logs each segmentation fault. For the debug program below, this machine\'s /var/log/kern.log got (timestamp and host name removed):\n```\ncrash[527056]: segfault at 0 ip 00007fe1a2993a6b sp 00007ffd63d9f558 error 4 in libc.so.6[193a6b,7fe1a2828000+188000] likely on CPU 19 (core 0, socket 19)\n```\n`segfault at 0` is the address that was accessed, `ip` the instruction that faulted, and `error 4` the x86 page-fault error code: bit 2 set means user mode; bits 0 and 1 clear mean a read of a page that is not present. `libc.so.6[193a6b,…]` is the offset of the faulting instruction inside libc, so the crash happened inside a library function.',
      '**Clue.** The faulting address is the first clue. 0 or a small number is a NULL pointer (plus a field offset); an address like 0x4141414141414141 is user data being used as a pointer; an address just below a stack region suggests a stack overflow.',
      '**Abort.** Some crashes are detected by a library instead of the MMU. glibc\'s free() checks its own data structures; when it finds a block that is already free, it prints a message such as `free(): double free detected in tcache 2` and calls abort(), so the process dies with SIGABRT, not SIGSEGV. The exact checks depend on the glibc version.',
    ],
    experiments: [
      'Example 1: `int *p = NULL; *p = 42;` writes to address 0. Nothing is mapped there, so the CPU faults, the kernel sends SIGSEGV, and the shell prints `Segmentation fault (core dumped)` with `$?` = 139.',
      'Example 2: `abort();` raises SIGABRT (6). A shell prints `Aborted (core dumped)` and `$?` is 128 + 6 = 134. The program\'s first line of output shows how the same rule gives 139 for signal 11.',
      'Example 3: the kernel log line `segfault at 0 … error 6` decodes as 6 = binary 110: bit 1 (a write) and bit 2 (user mode) are set, bit 0 is clear (the page was not present). That is a NULL pointer write, exactly what crash_child(1) does.',
      'Change `*p = 42;` into `int x = *p; (void)x;` (a read). The signal stays SIGSEGV: reading an unmapped page is just as invalid as writing it. Only the error code in the kernel log changes (4 instead of 6).',
    ],
    debug: {
      brief: 'age_of() looks a name up in a small table. In a terminal the program prints `bo is 27`, and then the shell reports `Segmentation fault (core dumped)` with exit status 139. Why does looking up "cy" crash instead of returning -1?',
      code: `#include <stdio.h>
#include <string.h>

struct user { const char *name; int age; };

static struct user users[] = { {"ana", 31}, {"bo", 27}, {NULL, 0} };

int age_of(const char *name) {
    for (int i = 0; i < 3; i++)
        if (strcmp(users[i].name, name) == 0)
            return users[i].age;
    return -1;
}

int main(void) {
    printf("bo is %d\\n", age_of("bo"));
    printf("cy is %d\\n", age_of("cy"));
    return 0;
}
`,
      hint: 'How many entries does the loop visit when the name is not found? What is in the last one?',
      rootCause: 'The table ends with a sentinel `{NULL, 0}`, but the loop visits all 3 entries. For "bo" it returns before reaching the sentinel; for "cy" it calls strcmp(NULL, "cy"), and strcmp reads address 0. The kernel log line above (`segfault at 0 … error 4 in libc.so.6`) is this crash: a read of address 0, inside libc. The bug is in age_of, the caller that passed the NULL.',
      fix: 'Stop at the sentinel: `for (int i = 0; users[i].name != NULL; i++)`. Then "cy" is not found and age_of returns -1.',
    },
    quiz: [
      { q: 'A program dies and the shell\'s $? is 139. What happened?', options: ['It returned 139 from main', 'It was killed by signal 11 (SIGSEGV)', 'It was killed by signal 139', 'It ran out of memory'], answer: 1, explain: '139 = 128 + 11. A shell reports death by signal N as 128 + N.' },
      { q: 'The kernel logs "segfault at 0 … error 6". What kind of access was it?', options: ['A user-mode read of a page that is not present', 'A user-mode write of a page that is not present', 'A kernel-mode write', 'An instruction fetch'], answer: 1, explain: '6 = binary 110: bit 1 (write) and bit 2 (user mode) set; bit 0 clear, so the page was not present. Address 0 means a NULL pointer write.' },
      { q: 'glibc prints "free(): double free detected in tcache 2". Which signal ends the process?', options: ['SIGSEGV (11)', 'SIGABRT (6)', 'SIGFPE (8)', 'None: the program continues'], answer: 1, explain: 'glibc detects the problem itself and calls abort(), which raises SIGABRT. The shell reports exit status 134.' },
      { q: 'What does the program print on its second line?', options: ['killed by signal 6 (Aborted); a shell reports exit status 134', 'killed by signal 11 (Segmentation fault); a shell reports exit status 139', 'killed by signal 6 (Aborted); a shell reports exit status 6', 'Nothing: the parent crashes too'], answer: 0, explain: 'The second child calls abort(): signal 6, and 128 + 6 = 134. The crash stays in the child; the parent carries on.' },
    ],
    practical: { task: 'A program is killed by SIGFPE (signal 8, for example an integer division by zero). What exit status does the shell report?', accept: ['136'], hint: '128 + the signal number.', explain: '128 + 8 = 136. The shell prints "Floating point exception (core dumped)".' },
  }),

  L({
    id: 'm10-coredump.2', title: 'Core dump',
    summary: 'A core dump saves a dead process\'s memory and registers in a file, so gdb can show the crash long after the process is gone.',
    prerequisites: ['m10-coredump.1'],
    intro: [
      'A **core dump** is a photograph of a process at the moment it died: its memory and registers, saved in a file. Open it with `gdb ./prog core` and `backtrace`, `print` and `x` work as if the program were stopped at the crash, long afterwards and even on another machine. That is how crashes from test servers and customer systems get debugged. **generate-core-file / gcore** take the same photograph of a live process without killing it.',
      'Two settings decide whether a core is written. The core file size limit, **ulimit -c** in the shell (RLIMIT_CORE in C), belongs to each process and is inherited by its children; **0 means "no core files"**. Each limit is a **soft and hard limit** pair: the process may move the soft one freely up to the hard one. The kernel setting **core_pattern** (`/proc/sys/kernel/core_pattern`) says where a core goes: a file name pattern, or, if it starts with `|`, a program such as **apport / systemd-coredump** that reads the core on stdin.',
      'The program sets its own core limit to 0, as `ulimit -c 0` would, and shows that a child process inherits the new limit.',
    ],
    terms: [
      { term: 'Core dump', meaning: 'A file (ELF type "core") holding a dead process\'s memory and registers.' },
      { term: 'ulimit -c', meaning: 'Shows or sets the core file size limit (RLIMIT_CORE). `ulimit -c unlimited` removes the limit.' },
      { term: 'Soft and hard limit', meaning: 'A process may move its soft limit freely up to the hard limit; only a privileged process may raise the hard limit.' },
      { term: 'core_pattern', meaning: 'Kernel setting for where core dumps go: a file pattern or a pipe to a program.' },
      { term: 'apport / systemd-coredump', meaning: 'Crash handlers that receive core dumps through core_pattern and store them.' },
      { term: 'generate-core-file / gcore', meaning: 'Writes a core file of a process without killing it: a gdb command, and a shell command.' },
    ],
    lab: { id: 'm10-core', caption: 'A real crash and its core file, opened in gdb. Step through the frames from the libc crash site down to main and collect the evidence; change the page-fault error code to see what each bit means.' },
    program: { realOnly: true, note: 'setrlimit() lowers the soft limit to 0 (a process may always lower its own limits). The child created by fork() reads its limit and finds 0 too: limits are inherited. That is why `ulimit -c unlimited` must be typed in the shell that starts the program, before it runs.', code: `#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <sys/resource.h>
#include <sys/wait.h>
#include <unistd.h>

static void show(const char *who) {
    struct rlimit rl;
    getrlimit(RLIMIT_CORE, &rl);
    printf("%s: core file size limit = %llu bytes\\n", who, (unsigned long long)rl.rlim_cur);
    fflush(stdout);
}

int main(void) {
    struct rlimit rl;
    getrlimit(RLIMIT_CORE, &rl);
    rl.rlim_cur = 0;                     // what \`ulimit -c 0\` does in a shell
    if (setrlimit(RLIMIT_CORE, &rl) != 0) { perror("setrlimit"); return 1; }
    show("parent");

    pid_t pid = fork();
    if (pid == 0) { show("child"); _exit(0); }   // the child inherits the limit
    waitpid(pid, NULL, 0);
    return 0;
}
` },
    internals: [
      '**Save.** How a core was kept on this machine (Ubuntu 24.04). core_pattern is `|/usr/share/apport/apport -p%p -s%s -c%c -d%d -P%P -u%u -g%g -F%F -- %E`: a pipe to apport, and `coredumpctl` is not installed. With `ulimit -c` at 0 the shell still printed "(core dumped)", but apport kept no file. After `ulimit -c unlimited` the same crash was saved as `/var/lib/apport/coredump/core.<path>.<uid>.<boot-id>.<pid>.<time>`. So when core_pattern is a pipe, "(core dumped)" only means the kernel handed the dump to the handler; the handler decides what to keep. On systems that use systemd-coredump, `coredumpctl list` and `coredumpctl gdb <pid>` find the core. Inside containers, such as the course sandbox, core dumps are usually not available.',
      '**Open.** A core can also be made without any crash handler: run the program under gdb, and when it stops at the signal type `generate-core-file core.gdb`. For the debug program of the previous part, gdb printed `Saved corefile core.gdb`, and `gdb ./crash core.gdb` then showed:\n```\n#0  __strcmp_avx2_rtm () at ../sysdeps/x86_64/multiarch/strcmp-avx2.S:283\n#1  0x00005555555551a8 in age_of (name=0x555555556015 "cy") at crash.c:10\n#2  0x0000555555555211 in main () at crash.c:17\n```\nThe core kept by apport gave the same three frames, plus `Core was generated by ./crash` and `Program terminated with signal SIGSEGV, Segmentation fault.`. In it, `frame 1` then `print users[i]` printed `{name = 0x0, age = 0}`, `print i` printed 2, and `info registers rdi` showed 0x0: strcmp\'s first argument was NULL. (gdb 15.1, gcc 13.3 with -g -O0.)',
      '**Read.** Frame #0 is where the CPU faulted, often inside libc (strcmp, memcpy, free); the bug is almost always in the caller that passed the bad pointer, so select the newest frame in your own code. The executable must be the exact build that crashed (gdb warns "core file may not match specified executable file" otherwise), with -g if you want source lines. `gcore PID` writes a core of a running process without stopping it for long, which helps with a program that hangs: dump it, then inspect every thread with `thread apply all bt`.',
    ],
    experiments: [
      'Example 1: `ulimit -c unlimited` and then `./crash` in the same shell: on this machine apport stored the core in /var/lib/apport/coredump. `ulimit -c 0` first: the shell still says "(core dumped)", but no file is kept.',
      'Example 2: in gdb, `run` until the program stops with SIGSEGV, then `generate-core-file core.gdb`. `file core.gdb` describes it as "ELF 64-bit LSB core file, x86-64", and `gdb ./crash core.gdb` shows the crash again without running anything.',
      'Example 3: the backtrace shows #0 `__strcmp_avx2_rtm` (libc), #1 `age_of (name=… "cy")`, #2 `main`. `frame 1` selects age_of, and `print users[i]` shows `{name = 0x0, age = 0}`: the NULL that was passed to strcmp.',
      'In the lab, set the error code to 6 and then to 7. Which bit tells read from write? Which one says the page existed?',
    ],
    debug: {
      brief: 'A connection is closed twice by mistake. In a terminal the program prints "closing uplink0", then "free(): double free detected in tcache 2" and "Aborted (core dumped)", exit status 134. Running it under gdb (or opening its core) gives this backtrace: #0–#2 `pthread_kill`, #3 `raise`, #4 `abort`, #5 `__libc_message_impl`, #6 `malloc_printerr (str=… "free(): double free detected in tcache 2")`, #7 `_int_free`, #8 `__GI___libc_free`, #9 `conn_close (c=…) at df.c:8`, #10 `main () at df.c:19`. Which frame shows the mistake?',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct conn { char *name; };

void conn_close(struct conn *c) {
    free(c->name);                  // frees the buffer, but c->name still points at it
}

int main(void) {
    struct conn c;
    c.name = malloc(16);
    if (c.name == NULL) return 1;
    strcpy(c.name, "uplink0");
    printf("closing %s\\n", c.name);
    conn_close(&c);
    // ... much later, an error path closes the same connection again
    conn_close(&c);
    printf("done\\n");
    return 0;
}
`,
      hint: 'Skip the libc frames. Frame 10 is main at line 19: which call is that, and what did the earlier call already do?',
      rootCause: 'Frames #0–#8 are glibc detecting the problem, not causing it. The first frame in your code is conn_close called from main at line 19, the second conn_close. After the first call, c.name is a **dangling pointer**: it still holds the address of a freed block, and the second call frees it again. A double free is undefined behaviour; glibc found the block already in its free list (the tcache) and called abort().',
      fix: 'Set the pointer to NULL after freeing it: `free(c->name); c->name = NULL;`. free(NULL) does nothing, so closing twice becomes harmless.',
    },
    quiz: [
      { q: 'Why is `ulimit -c` often 0 by default?', options: ['Core files cannot exist on Linux', 'Core files can be large and can contain secrets from memory, so they are opt-in', 'gdb cannot read them', 'They slow the program down while it runs'], answer: 1, explain: 'A core is a copy of the process\'s memory: it can be as large as the process and may contain passwords or keys.' },
      { q: 'A backtrace from a core shows #0 memcpy (libc), #1 parse_header (your code), #2 main. Where do you look first?', options: ['memcpy: it crashed there', 'parse_header: the arguments it passed to memcpy', 'main', 'The kernel'], answer: 1, explain: 'Library functions crash when given bad arguments. Select frame 1 and check the pointers and sizes passed to memcpy.' },
      { q: 'A program calls setrlimit to set its RLIMIT_CORE soft limit to 0 and then forks. What limit does the child have?', options: ['0: the child inherits the parent\'s limits', 'unlimited: limits are reset by fork', 'The hard limit', 'It depends on core_pattern'], answer: 0, explain: 'Resource limits are copied to the child by fork() and kept across exec. The program prints 0 for both.' },
      { q: 'core_pattern starts with `|`. What does that mean?', options: ['Core dumps are disabled', 'The core is piped to the program named after |, which decides what to keep', 'The core is written to a file called |', 'Only root processes dump core'], answer: 1, explain: 'A leading | makes the kernel run the handler (apport on Ubuntu, systemd-coredump elsewhere) and feed it the core on standard input.' },
    ],
    practical: { task: 'gdb ./prog core shows frame #0 in strlen (libc) and frame #1 in your function load_name. Which gdb command selects load_name\'s frame so you can print its variables?', accept: ['frame 1', 'f 1', 'up', 'up 1'], hint: 'Frames are numbered from 0.', explain: '`frame 1` (or `up` from frame 0) selects the caller. `print` and `info locals` then use load_name\'s variables.' },
    revisitedIn: ['m10-sanitizers'],
  }),
];
