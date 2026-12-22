import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 6, status: 'ready' });

// m6-time-signal split into three one-idea lessons: calendar time, CPU time, signals.
export const parts: Lesson[] = [
  L({
    id: 'm6-time-signal.1', title: 'Calendar time: time_t, struct tm and strftime',
    summary: 'time_t counts seconds since 1970. gmtime breaks it into date fields, strftime formats them, and mktime turns fields back into a time_t.',
    prerequisites: ['m3-functions', 'm3-struct', 'm3-ub'],
    intro: [
      '**Calendar time / time_t**: the date and time of day, as one number. `time(NULL)` from `<time.h>` returns it; on Linux a time_t is a 64-bit count of seconds since 1970-01-01 00:00:00 UTC, the **Unix epoch**. Logs, timestamps and timeouts all use it.',
      'A time_t is easy to store and subtract but hard to read. So the library converts it to a **broken-down time (struct tm)**, with fields for year, month, day, hour, minute, second, weekday and day of the year. Mind **UTC vs local time**: `gmtime` converts to UTC, `localtime` to the local time zone. `strftime` formats a struct tm as text with codes such as `%Y-%m-%d`.',
      'The field conventions are a classic source of bugs: **tm_year counts from 1900, and tm_mon runs from 0 (January) to 11.**',
      '`mktime` goes the other way: it reads a struct tm as **local time** and returns the time_t. It also will **normalize** out-of-range fields, so adding 30 to tm_mday and calling mktime gives the correct date 30 days later. `difftime(t1, t0)` returns the difference between two time_t values in seconds, as a double.',
    ],
    terms: [
      { term: 'Calendar time / time_t', meaning: 'The date and time; on Linux a signed 64-bit count of seconds since the Unix epoch (ISO C only says "a real type").' },
      { term: 'Unix epoch', meaning: '1970-01-01 00:00:00 UTC, time_t value 0 on POSIX systems.' },
      { term: 'Broken-down time (struct tm)', meaning: 'Separate fields: tm_year (since 1900), tm_mon (0–11), tm_mday (1–31), tm_hour, tm_min, tm_sec, tm_wday (0 = Sunday), tm_yday (0–365), tm_isdst.' },
      { term: 'UTC vs local time', meaning: 'gmtime gives Coordinated Universal Time; localtime applies the time zone (TZ) and daylight saving rules.' },
      { term: 'Normalize', meaning: 'What mktime does to out-of-range fields: day 44 of November becomes 14 December.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <time.h>

int main(void) {
    time_t fixed = 1700000000;       // seconds since 1970-01-01 00:00:00 UTC
    struct tm tmv = *gmtime(&fixed); // copy the broken-down UTC time
    char buf[64];
    size_t n = strftime(buf, sizeof buf, "%Y-%m-%d %H:%M:%S UTC (%A)", &tmv);
    printf("%lld -> %s [%zu chars]\\n", (long long)fixed, buf, n);
    printf("tm_year=%d tm_mon=%d tm_mday=%d tm_yday=%d tm_wday=%d\\n",
           tmv.tm_year, tmv.tm_mon, tmv.tm_mday, tmv.tm_yday, tmv.tm_wday);

    tmv.tm_hour = 12;                // midday, far from any date boundary
    tmv.tm_isdst = 0;
    time_t base = mktime(&tmv);      // mktime reads tmv as LOCAL time
    tmv.tm_mday += 30;               // day 44 of November is out of range...
    time_t later = mktime(&tmv);     // ...mktime normalizes it and fixes tmv
    strftime(buf, sizeof buf, "%Y-%m-%d", &tmv);
    printf("30 days later: %s, difftime = %.0f s\\n", buf, difftime(later, base));

    time_t now = time(NULL);         // the current time: differs on every run
    printf("time(NULL) succeeded: %s\\n", now != (time_t)-1 ? "yes" : "no");
    return 0;
}
`, note: 'Runs for real (the simulator has no <time.h>). The conversions use a fixed timestamp, so their output is the same on every run; time(NULL) differs on every run, so the program only reports that it succeeded. gmtime returns a pointer to a shared object, so the program copies the struct at once. mktime reads tmv as local time; setting midday and tm_isdst = 0 first makes the date and the 30-day difference come out the same in any time zone.' },
    internals: [
      '**Break down.** `gmtime` and `localtime` return a pointer to a **static** `struct tm` that the next call (of either function) may overwrite; glibc uses one shared object. The program copies the result (`*gmtime(&fixed)`) straight away; the debug exercise shows what happens if you do not. POSIX provides re-entrant versions, `gmtime_r` and `localtime_r`, that write into a struct you supply. Prefer them in threaded code.',
      '**Rebuild.** `mktime` ignores tm_wday and tm_yday on input, normalizes the other fields and rewrites the whole struct with corrected values, including the weekday. It returns (time_t)-1 if the time cannot be represented.',
      '**Format.** `strftime(buf, size, fmt, tm)` returns the number of characters written **not counting** the terminating NUL, or **0 if the result did not fit**, and then the buffer contents are indeterminate. The program\'s "[33 chars]" is that return value.',
      '**Range.** Details (optional): a 32-bit signed time_t overflows on 2038-01-19 03:14:07 UTC (the "Y2038" problem). x86-64 Linux has always used a 64-bit time_t.',
    ],
    experiments: [
      'Example 1: `time_t z = 0;` formatted with `strftime(buf, 64, "%Y-%m-%d %H:%M:%S %A", gmtime(&z))` gives "1970-01-01 00:00:00 Thursday": the epoch itself, which was a Thursday.',
      'Example 2: the fixed time 1700000000 is 2023-11-14. Adding 30 to tm_mday gives day 44 of November. mktime normalizes it to 2023-12-14, and difftime of the two results is 2592000 s = 30 × 86400.',
      'Example 3: for 2023-11-14, `strftime(buf, 64, "%j", &tmv)` gives "318", while tm_yday is 317. %j numbers the days of the year from 001; tm_yday counts from 0.',
      'Make the buffer `char buf[10]` and format "%d/%m/%Y". "14/11/2023" needs 10 characters plus the NUL, so strftime returns 0. Do not print buf in that case.',
    ],
    debug: {
      brief: 'A program sets `time_t start = 1700000000;` (in 2023) and `time_t end = 1735689600;` (2025-01-01 UTC), then runs `struct tm *a = gmtime(&start);` and `struct tm *b = gmtime(&end);` and prints a->tm_year + 1900 and b->tm_year + 1900. Both lines print 2025. difftime(end, start) / 86400 correctly prints 413 days.',
      hint: 'Compare the two pointers a and b. Where does gmtime put its result?',
      rootCause: 'gmtime returns a pointer to one static struct tm. The second call overwrote it with the 2025 date, so a and b point to the same object (a == b is true). difftime works on the time_t values, which were never shared.',
      fix: 'Copy the struct right after each call (`struct tm ta = *gmtime(&start);`) or use POSIX `gmtime_r(&start, &ta)`, which fills your own struct and is also thread-safe.',
    },
    quiz: [
      { q: 'For 2023-11-14, what are tm_year and tm_mon?', options: ['2023 and 11', '123 and 10', '23 and 11', '123 and 11'], answer: 1, explain: 'tm_year counts years since 1900 (2023 - 1900 = 123) and tm_mon counts from 0, so November is 10. The program prints exactly these values.' },
      { q: 'On Linux, which moment does the time_t value 0 stand for?', options: ['1970-01-01 00:00:00 UTC', '1900-01-01 00:00:00 UTC', 'The moment the program started', 'The moment the computer booted'], answer: 0, explain: 'time_t counts seconds since the Unix epoch, 1970-01-01 00:00:00 UTC. (1900 is only the base of the tm_year field.)' },
      { q: 'strftime returns 0. What do you know?', options: ['The time was 1970-01-01', 'The output did not fit in the buffer (or was empty) and the buffer contents are indeterminate', 'The format was valid and printed nothing important', 'errno is set to ERANGE'], answer: 1, explain: 'strftime returns the length without the NUL, or 0 when the result does not fit. (A format that legitimately produces an empty string also returns 0.)' },
      { q: 'With glibc, after `a = gmtime(&t1); b = gmtime(&t2);` what is true?', options: ['a and b point to the same struct tm, which now holds t2\'s date', 'a holds t1\'s date and b holds t2\'s date', 'a is now NULL', 'The second call fails until the first struct is freed'], answer: 0, explain: 'gmtime returns a pointer to one static object, so the second call overwrites the first result. Copy the struct or use gmtime_r.' },
    ],
    practical: { task: 'Run the program. On which day of the week was the fixed timestamp 1700000000?', accept: ['tuesday', 'tue'], hint: 'Look at the %A part of the first line.', explain: '1700000000 is 2023-11-14 22:13:20 UTC, a Tuesday; strftime\'s %A prints the full weekday name in the C locale (tm_wday is 2).' },
  }),

  L({
    id: 'm6-time-signal.2', title: 'CPU time: clock()',
    summary: 'clock() measures the processor time a program has used. That is not the time that passes on the wall clock.',
    prerequisites: ['m6-time-signal.1'],
    intro: [
      '**Processor time / CPU time** is how long the processor has spent running your program. `clock()` returns it as a `clock_t`. **clock_t / CLOCKS_PER_SEC**: divide by that constant to get seconds. To time some code, call clock() before and after and convert the difference to double: `(double)(c1 - c0) / CLOCKS_PER_SEC`. **Only the difference means anything**; a single clock() value tells you little.',
      'Processor time is **not** **wall-clock time**, the time a clock on the wall shows. A program that is in **sleep**, or waits for input, is not running, so it uses almost no CPU time. For elapsed wall-clock time in whole seconds use `time()` and `difftime` from the previous part.',
      'POSIX fixes CLOCKS_PER_SEC at 1 000 000, so on Linux one clock() unit is a microsecond. clock() returns `(clock_t)-1` if processor time is not available.',
    ],
    terms: [
      { term: 'Processor time / CPU time', meaning: 'Time the processor has spent executing the program.' },
      { term: 'Wall-clock time', meaning: 'Real elapsed time, as a clock on the wall would show it, including time spent waiting.' },
      { term: 'clock_t / CLOCKS_PER_SEC', meaning: 'The type clock() returns, and the number of its units in one second (1 000 000 on POSIX systems).' },
      { term: 'sleep', meaning: 'POSIX function (<unistd.h>) that suspends the program for a number of seconds without using the CPU.' },
    ],
    program: { realOnly: true, code: `#define _POSIX_C_SOURCE 200809L      // for sleep (POSIX, not ISO C)
#include <stdio.h>
#include <time.h>
#include <unistd.h>

int main(void) {
    printf("CLOCKS_PER_SEC = %ld\\n", (long)CLOCKS_PER_SEC);

    clock_t c0 = clock();            // processor time used so far
    time_t w0 = time(NULL);          // calendar (wall-clock) time
    sleep(1);                        // wait 1 s without using the CPU
    clock_t c1 = clock();
    time_t w1 = time(NULL);

    double cpu = (double)(c1 - c0) / CLOCKS_PER_SEC;
    double wall = difftime(w1, w0);
    printf("wall-clock seconds passed >= 1: %s\\n", wall >= 1.0 ? "yes" : "no");
    printf("CPU seconds used < 0.1:         %s\\n", cpu < 0.1 ? "yes" : "no");
    return 0;
}
`, note: 'Runs for real. It never prints the measured times, because they differ a little on every run; it prints comparisons that hold on every run. During sleep(1) at least one second passes on the wall clock, while the CPU time used stays near zero because the process is not running.' },
    internals: [
      '**Kernel count.** glibc implements clock() with `clock_gettime(CLOCK_PROCESS_CPUTIME_ID)`, the kernel\'s count of CPU time used by all threads of the process, and converts it to microseconds. A program with several busy threads can therefore use more CPU seconds than wall-clock seconds.',
      '**Divide.** CLOCKS_PER_SEC has an integer type in glibc, so `(c1 - c0) / CLOCKS_PER_SEC` is an integer division that drops the fraction: 750000 ticks give 0, not 0.75. Convert to double before dividing.',
      '**Other clocks.** Details (optional): clock_t is long (64 bits) on x86-64 Linux. For precise wall-clock intervals, programs use POSIX `clock_gettime(CLOCK_MONOTONIC, …)`, which is not affected by changes to the system date.',
    ],
    experiments: [
      'Example 1: `clock_t c0 = clock();` … busy loop … `clock_t c1 = clock();` If c1 - c0 is 250000, then `(double)(c1 - c0) / CLOCKS_PER_SEC` is 250000 / 1000000 = 0.25 s of CPU time.',
      'Example 2: with `sleep(1)` between the two calls, as in the program, time() and difftime show at least 1 s of wall-clock time, while the CPU time stays below 0.1 s. A sleeping program is not running.',
      'Example 3: `clock_t ticks = 750000; long s = ticks / CLOCKS_PER_SEC;` gives s = 0. Both operands are integers, so the fraction is dropped. `(double)ticks / CLOCKS_PER_SEC` gives 0.75.',
      'Replace sleep(1) with a loop that adds up the numbers from 0 to 300 000 000 in a volatile variable. Now the CPU-time line says "no": the loop keeps the processor busy.',
    ],
    debug: {
      brief: 'A benchmark wraps a loop that takes about a quarter of a second with `clock_t start = clock();` and `clock_t end = clock();`, then prints `long secs = (end - start) / CLOCKS_PER_SEC;`. It always reports 0 seconds.',
      hint: 'What are the types of end - start and CLOCKS_PER_SEC, and what does integer division do with 0.25?',
      rootCause: 'Both operands are integers, so the division is integer division: about 250000 / 1000000 is 0, and the fraction is thrown away before it is stored in secs.',
      fix: '`double secs = (double)(end - start) / CLOCKS_PER_SEC;` and print it with %f.',
    },
    quiz: [
      { q: 'What does clock() measure?', options: ['Wall-clock time since 1970', 'Wall-clock time since the program started', 'Processor time used by the program', 'Time until the next signal'], answer: 2, explain: 'clock() returns processor (CPU) time in CLOCKS_PER_SEC units. A program that sleeps uses almost no processor time.' },
      { q: 'A program calls sleep(2) between two clock() calls c0 and c1. About how much is (double)(c1 - c0) / CLOCKS_PER_SEC?', options: ['Close to 0', 'About 2', 'Exactly 2000000', 'About 2000'], answer: 0, explain: 'While sleeping the process does not run, so almost no CPU time is used. The wall clock advances by 2 s; clock() does not.' },
      { q: 'What is CLOCKS_PER_SEC on Linux?', options: ['1000000', '1000', '100', 'It depends on the CPU speed'], answer: 0, explain: 'POSIX requires CLOCKS_PER_SEC to be 1 000 000, whatever the real resolution. The program prints it.' },
      { q: 'What does this print on x86-64 Linux with glibc?', code: `clock_t ticks = 750000;\nprintf("%ld\\n", (long)(ticks / CLOCKS_PER_SEC));`, options: ['0', '0.75', '1', '750000'], answer: 0, explain: 'ticks and CLOCKS_PER_SEC are integers, so 750000 / 1000000 is 0 by integer division. Convert to double first to keep the fraction.' },
    ],
    practical: { task: 'What value of CLOCKS_PER_SEC does the program print?', accept: ['1000000', '1 000 000', '1,000,000', '1e6', '10^6'], hint: 'It is the first line of output.', explain: 'POSIX fixes CLOCKS_PER_SEC at one million, so one clock() unit is a microsecond on Linux.' },
  }),

  L({
    id: 'm6-time-signal.3', title: 'Signals: handlers and raise',
    summary: 'A signal interrupts a process. A handler installed with sigaction runs when it arrives, and may safely do little more than set a volatile sig_atomic_t flag.',
    prerequisites: ['m6-time-signal.2'],
    intro: [
      'A **signal** is an asynchronous notification to a process, like a tap on the shoulder. Ctrl-C sends SIGINT, a bad pointer access raises SIGSEGV, `kill` sends SIGTERM, `abort()` raises SIGABRT. **Asynchronous** means it can arrive at any moment, not only where your code chose. `<signal.h>` lets you pick what happens: the **default action / SIG_IGN** (usually terminate, or ignore it), or a **signal handler**, a function `void h(int signo)` you supply.',
      'ISO C provides `signal(sig, handler)` to install a handler and `raise(sig)` to send a signal to your own program. POSIX adds **sigaction**, which specifies the behaviour precisely and is what real programs should use. raise is **synchronous**: with a handler installed, raise does not return until the handler has finished.',
      'A handler can run **between any two instructions** of your program, even while `printf` or `malloc` is halfway through updating its internal data. So the standard lets a handler do almost nothing: assign to a variable of type **volatile sig_atomic_t**, and call a handful of functions. POSIX widens this to a list of **async-signal-safe** functions such as `write` and `_exit`; `printf`, `malloc` and `exit` are not on it.',
      '**The safe pattern: the handler sets a flag; the main code checks the flag and does the real work.** That is what the program does.',
    ],
    terms: [
      { term: 'Signal', meaning: 'An asynchronous notification (SIGINT, SIGTERM, SIGSEGV, …) that interrupts the normal flow of a process.' },
      { term: 'Default action / SIG_IGN', meaning: 'What happens with no handler installed (often: terminate), and the setting that makes a signal be ignored.' },
      { term: 'Signal handler', meaning: 'A function void h(int signo) that runs when the signal is delivered.' },
      { term: 'volatile sig_atomic_t', meaning: 'An integer type read and written atomically with respect to signals; the one object type a handler may portably assign.' },
      { term: 'Async-signal-safe', meaning: 'Safe to call from a signal handler: interruption and re-entry cannot break it. POSIX lists them; printf and malloc are not.' },
      { term: 'sigaction', meaning: 'The POSIX call that installs a handler with explicit flags and a mask of signals blocked while it runs.' },
    ],
    program: { realOnly: true, code: `#define _POSIX_C_SOURCE 200809L      // for sigaction (POSIX, not ISO C)
#include <stdio.h>
#include <signal.h>

static volatile sig_atomic_t got_signal = 0;   // the one type a handler may portably write

static void on_signal(int signo) {
    got_signal = signo;              // record it; do the real work outside
}

int main(void) {
    struct sigaction sa = {0};
    sa.sa_handler = on_signal;
    sigemptyset(&sa.sa_mask);
    sigaction(SIGUSR1, &sa, NULL);
    printf("raising SIGUSR1 (%d)...\\n", SIGUSR1);
    raise(SIGUSR1);                  // the handler runs inside this call
    if (got_signal) printf("handler ran: got_signal = %d\\n", (int)got_signal);

    signal(SIGINT, SIG_IGN);         // ignore Ctrl-C (the ISO C interface)
    raise(SIGINT);
    printf("SIGINT was ignored, still running\\n");
    return 0;
}
`, note: 'Runs for real (the simulator has no signals). Step over raise(SIGUSR1): the handler runs inside that call and sets got_signal, so the next line sees it. SIGUSR1 is 10 on x86-64 Linux. After signal(SIGINT, SIG_IGN), raise(SIGINT) does nothing and the program carries on.' },
    internals: [
      '**Install.** With `sigaction`, you fill a `struct sigaction`: `sa_handler` (the function, or SIG_IGN/SIG_DFL), `sa_mask` (signals blocked while the handler runs) and `sa_flags` (for example SA_RESTART, which makes interrupted system calls such as read restart instead of failing with EINTR).',
      '**Legacy signal().** The older `signal()` leaves those choices to the implementation: System V reset the handler to SIG_DFL after one delivery, BSD kept it installed. glibc gives BSD semantics by default, but System V semantics under a strict mode such as -std=c17: there, a second raise of the same signal kills the program. That ambiguity is why POSIX code uses sigaction.',
      '**Interrupt.** C17 7.14.1.1: if a signal arrives other than through abort or raise, the behaviour is undefined if the handler refers to any object with static or thread storage duration other than by **assigning** to a `volatile sig_atomic_t` (or using a lock-free atomic object), or calls any standard library function except abort, _Exit, quick_exit and signal for the same signal. The reason is re-entrancy: if the signal interrupts malloc while it holds its internal lock, and the handler calls printf, which calls malloc, the process can deadlock or corrupt the heap.',
      '**Flag.** `volatile` forces every read of the flag to go to memory, so a loop such as `while (!got_signal) pause();` sees the handler\'s write. `sig_atomic_t` (an int on Linux) guarantees the write cannot be seen half-done. Returning from a handler for a computational exception (SIGFPE, SIGILL, SIGSEGV) is undefined; such handlers usually report with write() and call _exit.',
    ],
    experiments: [
      'Example 1: with on_signal installed for SIGUSR1, `raise(SIGUSR1);` runs on_signal(10) before raise returns. got_signal becomes 10, and the next line prints "handler ran: got_signal = 10".',
      'Example 2: remove the sigaction call. raise(SIGUSR1) now takes the default action, which terminates the process. Nothing after it is printed, and the shell reports "User defined signal 1" with exit status 138 = 128 + 10.',
      'Example 3: `signal(SIGINT, SIG_IGN); raise(SIGINT);` The signal is delivered and ignored, so the program prints "SIGINT was ignored, still running". Without the signal call, SIGINT\'s default action would end it.',
      'Install a handler with `signal(SIGUSR1, h)` instead of sigaction and raise SIGUSR1 twice. Compiled with -std=c17 the second raise kills the program (System V semantics: the handler was reset after the first delivery). With -std=gnu17 both raises run the handler.',
      'Inside on_signal add `write(1, "in handler\\n", 11);` (include <unistd.h>). write is async-signal-safe; printf is not.',
    ],
    debug: {
      brief: 'A server installs `void on_int(int s) { printf("bye, cleaning up\\n"); free(cache); exit(1); }` as its SIGINT handler. It works in every test, but once in production pressing Ctrl-C made the server hang forever instead of exiting.',
      hint: 'What was the main program doing at the moment the signal arrived? Which of the handler\'s calls are async-signal-safe?',
      rootCause: 'printf, free and exit are not async-signal-safe. If SIGINT arrives while the main code is inside malloc or printf holding an internal lock, the handler\'s printf or free tries to take the same lock and waits forever (or corrupts the heap). Tests rarely hit that moment, which is why the bug is intermittent.',
      fix: 'Make the handler only set a flag: `static volatile sig_atomic_t stop = 0; void on_int(int s) { (void)s; stop = 1; }`. The main loop checks stop, then frees, prints and exits normally. If a handler must end the process itself, use write() and _exit().',
    },
    quiz: [
      { q: 'A SIGINT handler calls printf("bye\\n"). Why is that wrong?', options: ['printf cannot print in a handler', 'The signal may arrive while the program is inside printf or malloc, and re-entering them can deadlock or corrupt state', 'Handlers cannot have arguments', 'SIGINT cannot be caught'], answer: 1, explain: 'printf is not async-signal-safe. Set a volatile sig_atomic_t flag in the handler, or call write(), which is on the POSIX async-signal-safe list.' },
      { q: 'Which object may a handler portably assign to, according to ISO C?', options: ['A static volatile sig_atomic_t', 'Any global int', 'A local array in main', 'A FILE * such as stdout'], answer: 0, explain: 'Assigning to a volatile sig_atomic_t (or using a lock-free atomic object) is the only portable way for a handler to touch static data.' },
      { q: 'A handler for SIGUSR1 is installed with sigaction. When raise(SIGUSR1) returns, has the handler run?', options: ['Yes: raise does not return until the handler has finished', 'No: it runs at the next printf', 'Only if the program calls pause()', 'Never: raise only works for SIGINT'], answer: 0, explain: 'C17 7.14.2.1: if a handler is called, raise does not return until after the handler does. That is why the program can test got_signal on the next line.' },
      { q: 'What does signal(SIGINT, SIG_IGN) do?', options: ['Makes the process ignore SIGINT, so Ctrl-C no longer stops it', 'Sends SIGINT to the process', 'Restores the default action for SIGINT', 'Blocks SIGINT until the handler returns'], answer: 0, explain: 'SIG_IGN means ignore. SIG_DFL would restore the default action; raise or kill sends a signal.' },
    ],
    practical: { task: 'Which number does the program print for SIGUSR1 on x86-64 Linux?', accept: ['10'], hint: 'Look at the "raising SIGUSR1" line.', explain: 'SIGUSR1 is signal 10 on x86-64 Linux. The number differs on some other architectures, so code always uses the name.' },
  }),
];
