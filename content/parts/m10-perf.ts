import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 10, status: 'ready' });

// m10-perf split into three parts: perf (counting and sampling), tracepoints, ftrace. perf, tracefs and trace-cmd need privileges on the course machine: their outputs are quoted only where captured (error messages), otherwise described.
export const parts: Lesson[] = [
  L({
    "id": "m10-perf.1",
    "title": "perf: counting and sampling",
    "summary": "perf measures a program in two ways: perf stat counts events such as cycles and instructions over a whole run, and perf record samples where the program is, so perf report can show which functions use the time.",
    "prerequisites": [
      "m10-strace",
      "m7-complexity"
    ],
    "intro": [
      "When a program is slow, guessing where the time goes is usually wrong. A **profiler** measures it. There are two basic ways to measure. You can **count** events over the whole run (how many instructions ran, how many cache misses happened), or you can **sample**: many times per second, stop the program for an instant and note where it is. A function that shows up in 30% of the samples is using about 30% of the time.",
      "**perf** is the Linux tool for both. `perf stat ./prog` runs the program and prints totals from the CPU's **hardware performance counters**: special registers that count cycles, instructions, cache misses and branch mispredictions while the program runs. Dividing instructions by cycles gives **IPC** (instructions per cycle), a quick sign of whether the CPU is busy or mostly waiting for memory.",
      "`perf record -g ./prog` takes the samples, each with the **call stack** (which function called which), and saves them in a file named perf.data. `perf report` then lists the functions by their share of the samples. Two numbers matter for each function: **self** time (samples in its own code) and **total** time (samples in it or in anything it called). A **flame graph** draws the same samples as boxes: each box is a function, its width is its total share, and the boxes on top of it are the functions it called.",
      "On the course machine perf cannot measure anything for an ordinary user: the kernel setting `/proc/sys/kernel/perf_event_paranoid` is 4 (an Ubuntu setting that blocks perf for unprivileged users). So the lab shows a flame graph built from a real profile made with **gprof**, an older profiler that works without privileges, and the perf commands are described, not quoted."
    ],
    "terms": [
      {
        "term": "Profiler",
        "meaning": "A tool that measures where a program spends its time (or memory)."
      },
      {
        "term": "Hardware performance counter (PMU)",
        "meaning": "A CPU register that counts an event, such as cycles, instructions retired or cache misses. The PMU (performance monitoring unit) is the part of the CPU that holds them."
      },
      {
        "term": "Sampling",
        "meaning": "Interrupting the program periodically and recording where it is. Cheap, and statistical: more samples, smaller error."
      },
      {
        "term": "IPC",
        "meaning": "Instructions per cycle: instructions counted divided by cycles counted."
      },
      {
        "term": "Self time / total time",
        "meaning": "Time in a function's own code / time in it plus everything it calls (also called inclusive time)."
      },
      {
        "term": "Flame graph",
        "meaning": "A picture of sampled call stacks: width = share of samples, a box on top of another = called by it."
      },
      {
        "term": "perf_event_paranoid",
        "meaning": "Kernel setting (a file in /proc/sys/kernel) that restricts which perf events unprivileged users may use."
      },
      {
        "term": "gprof",
        "meaning": "The GNU profiler. Building with -pg adds exact call counting, and the program counter is sampled every 10 ms."
      }
    ],
    "lab": {
      "id": "m10-flame",
      "caption": "A flame graph built from a real gprof profile of a four-phase workload (load_data, insertion_sort, checksum, count_distinct). Step through the boxes: main at the bottom, report has zero self time, insertion_sort is the widest plateau, load_data spends about half its time in next_rand. The real gprof output is under the graph."
    },
    "program": {
      "code": "#include <stdio.h>\n\n#define N 40\nstatic unsigned data[N];\nstatic long rand_calls, shifts;          // two event counters, like perf stat's\n\nstatic unsigned next_rand(unsigned *s) {\n    rand_calls++;                        // count one event per call\n    *s = *s * 1103515245u + 12345u;\n    return *s >> 8;\n}\n\nint main(void) {\n    unsigned s = 1;\n    for (int i = 0; i < N; i++) data[i] = next_rand(&s) % 1000;\n    for (int i = 1; i < N; i++) {        // insertion sort: O(n^2)\n        unsigned v = data[i];\n        int j = i - 1;\n        while (j >= 0 && data[j] > v) { data[j + 1] = data[j]; j--; shifts++; }\n        data[j + 1] = v;\n    }\n    printf(\"min %u, max %u\\n\", data[0], data[N - 1]);\n    printf(\"next_rand calls: %ld, shifts: %ld\\n\", rand_calls, shifts);\n    return 0;\n}\n",
      "note": "The program keeps its own two event counters: one counts calls to next_rand, the other counts how many elements the insertion sort moved. That is what a counter is: a number that goes up by one at every event, read once at the end, like perf stat. Unlike cycles or cache misses, these events do not depend on the machine, so the output is the same on every run: 40 calls and 378 shifts."
    },
    "internals": [
      "What perf printed on the course machine (perf 7.0.14, kernel 7.0.0-43-generic, gcc 13.3 on x86-64 Ubuntu). `perf stat true` ran the program but could count nothing:\n```\n Performance counter stats for 'true':\n\n   <not supported>      cpu-cycles:u\n```\nfollowed only by the elapsed, user and sys times. Asking for an event explicitly, `perf stat -e task-clock true`, failed:\n```\nError:\nNo supported events found.\nAccess to performance monitoring and observability operations is limited.\nConsider adjusting /proc/sys/kernel/perf_event_paranoid setting to open\naccess to performance monitoring and observability operations for processes\nwithout CAP_PERFMON, CAP_SYS_PTRACE or CAP_SYS_ADMIN Linux capability.\n```\nAn administrator can lower the setting (`sysctl kernel.perf_event_paranoid=1`) or give the user the CAP_PERFMON capability.",
      "How sampling works in hardware: perf asks the kernel (through the perf_event_open system call) to program a counter, say cycles, to overflow after N events. The overflow raises an interrupt; the kernel records the instruction pointer, and optionally the call stack, into a ring buffer shared with perf, then re-arms the counter. Because samples land wherever the CPU happens to be, a function that runs 30% of the time collects about 30% of the samples, with an error that shrinks as the number of samples grows.",
      "Details (optional): on a machine where perf is allowed, a typical session is `perf stat -e cycles,instructions,cache-misses,branch-misses ./prog`, then `perf record -F 999 -g ./prog` (about 999 samples per second, with stacks), `perf report` (interactive table sorted by overhead) and `perf annotate func` (the hottest instructions). Build with `-g -fno-omit-frame-pointer` (or record with `--call-graph dwarf`) to get complete stacks. gprof, used for the lab, works differently: `-pg` makes gcc insert a call to `mcount` at the start of every function, which records exact call counts and caller→callee arcs, while a timer samples the program counter every 10 ms. gprof sees only the program's own functions, not libc."
    ],
    "experiments": [
      "Example 1: perf stat reports 2,000,000 instructions and 1,000,000 cycles for a run (round numbers for the arithmetic). IPC = 2,000,000 / 1,000,000 = 2.0: on average two instructions finished per cycle. If the same work showed IPC 0.3, the CPU would be spending most cycles waiting, very often for memory.",
      "Example 2: perf record samples at 999 Hz and the run takes 2 seconds, so there are about 2000 samples. If 500 of them are in insertion_sort's own code, its self time is about 25%. With only 40 samples instead, one sample more or less changes a percentage by 2.5 points: few samples, rough numbers.",
      "Example 3: in the lab's flame graph, report sits on main and calls checksum and count_distinct. report's box is as wide as both of them together, but nothing sits on top of report where it has no child: its self time is 0. The plateaus (boxes with nothing on top) are where the CPU actually spent time.",
      "gprof on the course machine (gcc 13.3, `-O0 -g -pg -DN=16000 -DREPS=40` on that workload) printed this flat profile, from 0.47 s of samples:\n```\n  %   cumulative   self              self     total\n time   seconds   seconds    calls  ms/call  ms/call  name\n 46.81      0.22     0.22        1   220.00   220.00  insertion_sort\n 25.53      0.34     0.12        1   120.00   120.00  checksum\n 15.96      0.41     0.07 25600000     0.00     0.00  next_rand\n 11.70      0.47     0.06        1    55.00   130.00  load_data\n  0.00      0.47     0.00        1     0.00     0.00  count_distinct\n  0.00      0.47     0.00        1     0.00   120.00  report\n```\nThe percentages differ by a few points from the lab's (an earlier run): that is sampling noise. The call count 25600000 is exact.",
      "In the program, double N to 80 and run it again. next_rand calls double (80); predict roughly how much the shift count grows for an O(n²) sort, then check."
    ],
    "debug": {
      "brief": "count_spaces gives the right answer but is very slow on long strings. On the course machine, `time` reported about 0.05 s for 40 000 characters, 0.15–0.17 s for 80 000 and 0.55–0.64 s for 160 000: doubling the input makes it about 3.5× slower. A sampling profile (perf record) would show nearly all the time in strlen, called from count_spaces.",
      "code": "#include <stdio.h>\n#include <string.h>\n\n#define LEN 200            // the timings in the brief used 40 000 to 160 000\n\nstatic char text[LEN + 1];\n\nint count_spaces(const char *s) {\n    int n = 0;\n    for (size_t i = 0; i < strlen(s); i++)   // strlen walks the whole string on EVERY iteration\n        if (s[i] == ' ')\n            n++;\n    return n;\n}\n\nint main(void) {\n    for (int i = 0; i < LEN; i++)\n        text[i] = (i % 8 == 7) ? ' ' : 'x';\n    printf(\"spaces: %d\\n\", count_spaces(text));\n    return 0;\n}\n",
      "hint": "How many times is the loop condition evaluated, and how much work does strlen do each time?",
      "rootCause": "The condition `i < strlen(s)` is evaluated before every iteration, and strlen scans the whole string each time: n iterations × n characters = O(n²). gcc at -O0 does not move the call out of the loop. gprof would not even show the problem clearly, because it measures only the program's own functions and strlen is in libc; perf samples everything, so strlen would be at the top of perf report.",
      "fix": "Compute the length once: `size_t len = strlen(s); for (size_t i = 0; i < len; i++)`, or loop until `s[i] == '\\0'`. The work becomes O(n)."
    },
    "quiz": [
      {
        "q": "In a flame graph, what does the width of a box mean?",
        "options": [
          "How many times the function was called",
          "The share of samples in which the function was on the stack",
          "The size of the function's machine code",
          "The order in which the functions ran"
        ],
        "answer": 1,
        "explain": "Width is the function's total share of the samples. Left-to-right order is usually alphabetical, not time order, and call counts are not shown."
      },
      {
        "q": "A function has 40% total time and 0% self time. What does that tell you?",
        "options": [
          "It is the bottleneck",
          "All of its time is spent in the functions it calls",
          "It was never called",
          "The profile is broken"
        ],
        "answer": 1,
        "explain": "Self time is the function's own code. Look at the boxes on top of it to find where the work really happens."
      },
      {
        "q": "perf stat reports 3,000,000 instructions in 6,000,000 cycles. What is the IPC?",
        "options": [
          "0.5",
          "2",
          "3",
          "9"
        ],
        "answer": 0,
        "explain": "IPC = instructions / cycles = 3,000,000 / 6,000,000 = 0.5: on average one instruction finished every two cycles."
      },
      {
        "q": "perf prints \"Access to performance monitoring and observability operations is limited\" and mentions perf_event_paranoid. What is the cause?",
        "options": [
          "perf is not installed",
          "A kernel setting forbids perf events for unprivileged users",
          "The program was compiled without -g",
          "The program finished too quickly"
        ],
        "answer": 1,
        "explain": "The kernel refuses perf_event_open for this user. An administrator can lower perf_event_paranoid or grant CAP_PERFMON."
      }
    ],
    "practical": {
      "task": "Which perf subcommand counts hardware events (cycles, instructions, cache misses) over a whole run of a program? Type just the subcommand.",
      "accept": [
        "stat",
        "perf stat"
      ],
      "hint": "Short for statistics.",
      "explain": "`perf stat ./prog`. For finding where the time goes, use `perf record` and then `perf report`."
    }
  }),
  L({
    "id": "m10-perf.2",
    "title": "Tracepoints",
    "summary": "A tracepoint is a fixed, named event point compiled into the kernel: it costs almost nothing while switched off and records the event's fields when a tool switches it on.",
    "prerequisites": [
      "m10-perf.1"
    ],
    "intro": [
      "Profiling answers \"where does the CPU time go?\". **Tracing** answers a different question: \"what happened, and in what order?\". A tracer writes a record for each event of interest: this process opened this file, the scheduler switched from this task to that one.",
      "The kernel has hundreds of fixed places built for this, called **tracepoints**. Each has a name of the form `subsystem:event`, for example `sched:sched_switch` (the scheduler switched tasks), `syscalls:sys_enter_openat` (a process entered the openat system call) or `syscalls:sys_exit_read` (read returned). Each tracepoint also has a **format**: the list of named fields it records, such as the file name and flags for openat, or the previous and next task for sched_switch.",
      "A tracepoint is **off** by default. While it is off, the kernel passes over it at almost no cost. When a tool **enables** it, every time the kernel reaches that point it writes a record with the event's fields into a buffer, and the tool reads the records. perf can count tracepoints (`perf stat -e syscalls:sys_enter_openat ./prog`) or record them (`perf record -e sched:sched_switch`); the ftrace interface in the next part and bpftrace later use the same tracepoints.",
      "Tracepoints are **stable**: kernel developers keep their names and fields from version to version, so scripts that use them keep working. That is why tools prefer them over tracing arbitrary internal kernel functions, which can be renamed, inlined or removed in any release."
    ],
    "terms": [
      {
        "term": "Tracing",
        "meaning": "Recording individual events (with their details and order), rather than totals or samples."
      },
      {
        "term": "Tracepoint",
        "meaning": "A static, named instrumentation point compiled into the kernel (subsystem:event) that tools can switch on."
      },
      {
        "term": "Event format",
        "meaning": "The list of named fields a tracepoint records, for example prev_comm and next_comm for sched:sched_switch."
      },
      {
        "term": "Static instrumentation",
        "meaning": "Trace points written into the source code by its developers, as opposed to probes inserted at run time."
      },
      {
        "term": "kprobe",
        "meaning": "A dynamic probe that can be placed at almost any kernel function at run time. Flexible, but not stable across kernel versions."
      }
    ],
    "program": {
      "code": "#include <stdio.h>\n\nstatic int tp_enabled;          // plays events/.../sys_enter_openat/enable\nstatic int recorded;            // events written to the trace\n\nstatic void trace_open(const char *path, int flags) {   // the tracepoint\n    if (!tp_enabled) return;    // switched off: one test, then back to work\n    recorded++;\n    printf(\"trace: open filename=%s flags=%d\\n\", path, flags);\n}\n\nstatic int do_open(const char *path, int flags) {\n    trace_open(path, flags);    // a fixed point, compiled into the code\n    return 3;                   // pretend file descriptor\n}\n\nint main(void) {\n    do_open(\"a.txt\", 0);        // tracing off: nothing recorded\n    tp_enabled = 1;             // like: echo 1 > enable\n    do_open(\"b.txt\", 0);\n    do_open(\"c.txt\", 1);\n    tp_enabled = 0;             // like: echo 0 > enable\n    do_open(\"d.txt\", 0);\n    printf(\"opens: 4, events recorded: %d\\n\", recorded);\n    return 0;\n}\n",
      "note": "A user-space model of a tracepoint. trace_open is the fixed point inside do_open; tp_enabled plays the tracepoint's enable switch. Step it: the first open passes the point with one test and records nothing; after tp_enabled = 1 the next two opens are recorded with their fields; after switching off, the last open is not. 4 opens, 2 events."
    },
    "internals": [
      "Why a switched-off tracepoint is almost free: in the kernel, the code at a tracepoint is guarded by a **static key** (also called a jump label). While the tracepoint is off, the guard is a no-op instruction in the machine code, so the CPU runs straight past it, with no test and no load of a flag. Enabling the tracepoint patches that instruction into a jump to the code that fills in the record. The model's `if (!tp_enabled)` is the simple version of the same idea.",
      "Where they live: tracepoints are declared in kernel headers with the TRACE_EVENT() macro, which generates both the code that fills in the record and the format description. With tracefs mounted, each one appears as a directory such as `/sys/kernel/tracing/events/syscalls/sys_enter_openat/`, holding an `enable` file (write 1 to switch it on), a `format` file (its fields) and a `filter` file. The syscalls subsystem is generated automatically: one sys_enter_ and one sys_exit_ tracepoint per system call.",
      "On the course machine (perf 7.0.14, kernel 7.0.0-43-generic) all of this needs root. `ls -ld /sys/kernel/tracing` showed `drwx------ 10 root root`, `perf list tracepoint` printed nothing, and `perf stat -e 'syscalls:sys_enter_openat' true` failed with:\n```\nevent syntax error: 'syscalls:sys_enter_openat'\n                     \\___ can't access trace events\n\nError:\tNo permissions to read /sys/kernel/tracing//events/syscalls/sys_enter_openat\n```"
    ],
    "experiments": [
      "Example 1: as root, `perf stat -e syscalls:sys_enter_openat ./prog` prints one number: how many times the program entered openat. It is an exact count of events, not a sample, so it is the same on every run of a program that opens the same files (output not captured here: no permission).",
      "Example 2: in the program, move `tp_enabled = 1;` to the first line of main. Now a.txt, b.txt and c.txt are recorded and only d.txt (after the switch-off) is not: `events recorded: 3`. A tracepoint records only while it is on; there is no history of earlier events.",
      "Example 3: `perf record -e sched:sched_switch -a sleep 1` (root) records every task switch on all CPUs for one second; `perf script` then prints one line per switch with the tracepoint's fields, among them prev_comm and prev_pid (the task leaving the CPU) and next_comm and next_pid (the task taking it). Not captured here.",
      "Add a second tracepoint to the model, trace_close, with its own enable flag, and switch on only one of the two."
    ],
    "debug": {
      "brief": "The program should record the two opens, but it prints `events recorded: 0`.",
      "code": "#include <stdio.h>\n\nstatic int tp_enabled, recorded;\n\nstatic void trace_open(const char *path) {      // the tracepoint\n    if (!tp_enabled) return;\n    recorded++;\n    printf(\"trace: open %s\\n\", path);\n}\n\nstatic void do_open(const char *path) { trace_open(path); }\n\nint main(void) {\n    do_open(\"config.txt\");\n    do_open(\"data.txt\");\n    tp_enabled = 1;                             // start tracing\n    printf(\"events recorded: %d\\n\", recorded);\n    return 0;\n}\n",
      "hint": "When is the tracepoint switched on, compared with the events?",
      "rootCause": "tracing is enabled after both opens have already happened. A tracepoint records events only while it is enabled; events before that point are not stored anywhere. The same happens with real tools if you start tracing after the workload has run.",
      "fix": "Enable the tracepoint before the work: move `tp_enabled = 1;` above the first do_open. With real tools, start the tracer first, or let it start the program (`perf record -e … ./prog`, `trace-cmd record -e … ./prog`)."
    },
    "quiz": [
      {
        "q": "What is a tracepoint?",
        "options": [
          "A fixed, named event point compiled into the kernel that tools can switch on",
          "A breakpoint that stops the kernel",
          "A sample of the program counter",
          "A file that lists every kernel function"
        ],
        "answer": 0,
        "explain": "Tracepoints are static instrumentation: written into the kernel source, off by default, switched on by a tool."
      },
      {
        "q": "Why do tools prefer tracepoints over probing arbitrary kernel functions?",
        "options": [
          "They are faster to type",
          "Their names and fields are kept stable across kernel versions",
          "They need no permissions",
          "They work without a kernel"
        ],
        "answer": 1,
        "explain": "Internal functions can be renamed, inlined or removed in any release; tracepoints are a maintained interface."
      },
      {
        "q": "What does a switched-off kernel tracepoint cost?",
        "options": [
          "Almost nothing: a no-op instruction the CPU runs past",
          "One system call per event",
          "A full record written and then discarded",
          "A context switch"
        ],
        "answer": 0,
        "explain": "A static key leaves a no-op in the code until the tracepoint is enabled; enabling patches it into a jump."
      },
      {
        "q": "In `syscalls:sys_enter_openat`, what is `syscalls`?",
        "options": [
          "The subsystem the tracepoint belongs to",
          "The name of the process",
          "A perf subcommand",
          "The file that was opened"
        ],
        "answer": 0,
        "explain": "Tracepoint names are subsystem:event. Here the subsystem is syscalls and the event is sys_enter_openat."
      }
    ],
    "practical": {
      "task": "Type the name (subsystem:event) of the tracepoint that fires when the scheduler switches from one task to another.",
      "accept": [
        "sched:sched_switch",
        "sched_switch"
      ],
      "hint": "The subsystem is sched.",
      "explain": "sched:sched_switch. Its fields include prev_comm/prev_pid and next_comm/next_pid."
    }
  }),
  L({
    "id": "m10-perf.3",
    "title": "ftrace",
    "summary": "ftrace is the tracer built into the Linux kernel: you choose what to trace by writing to files in /sys/kernel/tracing and read the result from the trace file.",
    "prerequisites": [
      "m10-perf.2"
    ],
    "intro": [
      "**ftrace** is the kernel's own tracer. It needs no extra program: it is controlled entirely through files in a special filesystem, **tracefs**, mounted at `/sys/kernel/tracing`. You write to files to configure it (with `echo`) and read the result from files (with `cat`).",
      "ftrace offers several **tracers**, listed in `available_tracers`; you pick one by writing its name into `current_tracer`. `function` records every kernel function call with the function that called it. `function_graph` records each function's entry and exit, so the output is an indented **call tree**, with how long each call took. `nop` traces no functions, which is the setting to use when you only want tracepoint events (part 2): those are switched on through `events/<subsystem>/<event>/enable`.",
      "Tracing every kernel function produces an enormous amount of output, so you narrow it: `set_ftrace_filter` limits the function tracer to the functions you name, `set_graph_function` makes function_graph start its tree only at the named function, and `tracing_on` (1 or 0) starts and stops recording. The result is read from `trace` (a snapshot of the buffer) or `trace_pipe` (a stream that waits for new records). **trace-cmd** is a command-line front end that does the same writes for you.",
      "On the course machine, tracefs is readable only by root, so the commands are described and the program below models the shape of function_graph's output."
    ],
    "terms": [
      {
        "term": "ftrace",
        "meaning": "The Linux kernel's built-in tracer, controlled through files in /sys/kernel/tracing."
      },
      {
        "term": "tracefs",
        "meaning": "The special filesystem (mounted at /sys/kernel/tracing) whose files configure ftrace and hold its output."
      },
      {
        "term": "function tracer",
        "meaning": "Records each kernel function call and its caller."
      },
      {
        "term": "function_graph tracer",
        "meaning": "Records function entries and exits, printed as an indented call tree with durations."
      },
      {
        "term": "trace-cmd",
        "meaning": "A command-line front end for ftrace (trace-cmd record, trace-cmd report)."
      },
      {
        "term": "Ring buffer",
        "meaning": "A fixed-size buffer that overwrites its oldest records when full; ftrace keeps one per CPU."
      }
    ],
    "program": {
      "code": "#include <stdio.h>\n\nstatic int depth;               // how deep in the call tree we are\n\nstatic void indent(void) { for (int i = 0; i < depth; i++) printf(\"  \"); }\nstatic void enter(const char *f) { indent(); printf(\"%s() {\\n\", f); depth++; }\nstatic void leave(void) { depth--; indent(); printf(\"}\\n\"); }\nstatic void leaf(const char *f) { indent(); printf(\"%s();\\n\", f); }\n\nstatic void copy_out(void) { enter(\"copy_out\"); leaf(\"memcpy\"); leave(); }\n\nstatic void my_read(void) {     // calls a leaf, then copy_out\n    enter(\"my_read\");\n    leaf(\"check_perm\");\n    copy_out();\n    leave();\n}\n\nint main(void) {\n    my_read();\n    leaf(\"my_close\");\n    return 0;\n}\n",
      "note": "A model of function_graph's layout, not a real trace. enter() prints `name() {` and indents, leave() prints the closing brace, and a function that calls nothing is printed on one line as `name();`, as function_graph does. The real tracer also prints the CPU and each call's duration in columns on the left; those vary from run to run, so the model leaves them out."
    },
    "internals": [
      "How ftrace can hook every kernel function: the kernel is compiled so that every traceable function starts with a call to a tiny hook (`__fentry__` on x86-64, from gcc's -pg -mfentry). At boot those calls are replaced by no-op instructions, so the kernel runs at full speed. Choosing the function tracer patches them back into calls to ftrace's handler, only for the functions selected. function_graph also needs the exit: on entry it replaces the function's return address with its own handler, which records the exit time and then returns to the real caller.",
      "A function_graph session as root, for reference (commands only, output not captured here): `cd /sys/kernel/tracing`, `echo vfs_read > set_graph_function`, `echo function_graph > current_tracer`, `echo 1 > tracing_on`, run something that reads a file, `echo 0 > tracing_on`, `cat trace`. The result shows each CPU's vfs_read calls as indented trees with a duration per line. Reset with `echo nop > current_tracer` and an empty write to set_graph_function. trace-cmd does the same in one command: `trace-cmd record -p function_graph -g vfs_read ls` then `trace-cmd report`.",
      "On the course machine: `ls -ld /sys/kernel/tracing` showed `drwx------ 10 root root`, and `trace-cmd list -e` failed with `trace-cmd: Permission denied` / `reading /sys/kernel/tracing/available_events`. The kernel itself has the support (its configuration has CONFIG_FTRACE=y and CONFIG_FUNCTION_GRAPH_TRACER=y)."
    ],
    "experiments": [
      "Example 1: `echo function > current_tracer` and `echo vfs_read > set_ftrace_filter` (as root) limit the function tracer to one function. Each line of `trace` then names the task, its PID, the CPU, a timestamp, and `vfs_read <-` followed by the function that called it. Without the filter, the same few seconds produce a very large number of lines, which is why filters come first.",
      "Example 2: in the program, add `leaf(\"update_atime\");` inside my_read after copy_out(). It appears at the same depth as check_perm, two spaces in, before my_read's closing brace: siblings are printed at the same indentation, children one level deeper.",
      "Example 3: `echo 1 > events/sched/sched_switch/enable` with `current_tracer` set to nop, then `cat trace_pipe`: each scheduler switch arrives as one line with the sched_switch fields. This is the same tracepoint perf used in part 2, read through ftrace's files instead.",
      "Make copy_out call a new function with two leaves of its own, and predict the indentation before running."
    ],
    "debug": {
      "brief": "This model of function_graph output should show check_perm inside my_open and my_close at the top level, closing my_open's brace. It prints a closing brace under check_perm, then `my_close();` indented, and my_open's brace is never closed.",
      "code": "#include <stdio.h>\n\nstatic int depth;\n\nstatic void indent(void) { for (int i = 0; i < depth; i++) printf(\"  \"); }\nstatic void enter(const char *f) { indent(); printf(\"%s() {\\n\", f); depth++; }\nstatic void leave(void) { depth--; indent(); printf(\"}\\n\"); }\nstatic void leaf(const char *f) { indent(); printf(\"%s();\\n\", f); }\n\nstatic int check_perm(int ok) {\n    enter(\"check_perm\");\n    if (!ok)\n        return -1;              // early return\n    leaf(\"audit_log\");\n    leave();\n    return 0;\n}\n\nint main(void) {\n    enter(\"my_open\");\n    check_perm(0);\n    leave();\n    leaf(\"my_close\");\n    return 0;\n}\n",
      "hint": "Follow depth through check_perm(0). Which path skips leave()?",
      "rootCause": "check_perm returns early when ok is 0, so its leave() never runs and depth stays one too high. Every later line is printed one level too deep, and the brace main prints with leave() closes check_perm instead of my_open. Hand-written enter/exit instrumentation must cover every return path. The real function_graph tracer does not have this problem because it catches the exit through the return address, whatever path the function takes.",
      "fix": "Call leave() before the early return (`if (!ok) { leave(); return -1; }`), or restructure the function so it has a single exit."
    },
    "quiz": [
      {
        "q": "How do you choose which ftrace tracer runs?",
        "options": [
          "Write its name into /sys/kernel/tracing/current_tracer",
          "Pass it as an option to gcc",
          "Run perf stat with -e",
          "Edit /etc/ftrace.conf"
        ],
        "answer": 0,
        "explain": "ftrace is configured through tracefs files: available_tracers lists them, current_tracer selects one."
      },
      {
        "q": "Which tracer shows an indented call tree with the duration of each call?",
        "options": [
          "nop",
          "function",
          "function_graph",
          "sched_switch"
        ],
        "answer": 2,
        "explain": "function_graph records entries and exits. The function tracer records only calls (with the caller); nop traces no functions; sched_switch is a tracepoint, not a tracer."
      },
      {
        "q": "Why does the kernel run at full speed while the function tracer is off?",
        "options": [
          "The hook at the start of each function is patched to a no-op until tracing is enabled",
          "The tracer only runs at night",
          "Function calls are not compiled into the kernel",
          "Tracing uses a second CPU"
        ],
        "answer": 0,
        "explain": "The __fentry__ calls are replaced by no-ops at boot and patched back only for the functions being traced."
      },
      {
        "q": "Which file streams new trace records as they arrive?",
        "options": [
          "trace",
          "trace_pipe",
          "current_tracer",
          "available_tracers"
        ],
        "answer": 1,
        "explain": "trace_pipe waits for new records and consumes them as you read; trace shows a snapshot of the buffer."
      }
    ],
    "practical": {
      "task": "Which file in /sys/kernel/tracing do you write `function_graph` into to select that tracer? Type the file name.",
      "accept": [
        "current_tracer",
        "/sys/kernel/tracing/current_tracer"
      ],
      "hint": "It holds the tracer that is currently in use.",
      "explain": "`echo function_graph > current_tracer`. `available_tracers` lists the choices."
    }
  }),
];
