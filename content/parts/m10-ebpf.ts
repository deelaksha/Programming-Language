import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 10, status: 'ready' });

// m10-ebpf split into two parts: eBPF (programs, maps, the verifier) and bpftrace. bpftrace needs root on the course machine: only its refusal message is quoted; the programs are user-space models.
export const parts: Lesson[] = [
  L({
    "id": "m10-ebpf.1",
    "title": "eBPF",
    "summary": "eBPF loads a small program into the kernel, attaches it to an event, and keeps results in kernel maps. The verifier proves the program safe before it may run.",
    "prerequisites": [
      "m10-perf",
      "m10-strace"
    ],
    "intro": [
      "strace stops the traced program at every system call, and a tracer that copies every event out to user space gets expensive when events are frequent. **eBPF** turns this around: instead of shipping events out, you send a **small program into the kernel**. Attach it to an event, such as a tracepoint, the entry of a kernel function or an arriving network packet, and it runs **inside the kernel** each time. It counts, measures and filters on the spot. **Only the summary goes to user space.**",
      "eBPF is a small instruction set with eleven 64-bit registers, r0 to r10. Programs are usually written in a restricted C, compiled by clang into eBPF bytecode, and loaded with the **bpf() system call**. They cannot call arbitrary kernel functions, only a fixed set of **helper functions**, for example to read the current time or look up a value in a map. Attach points include a **kprobe** (almost any kernel function) and a **uprobe** (a function in a user program).",
      "Results live in **maps**: key/value stores in the kernel that both the eBPF program and user-space programs can read and write. An **array map** has a fixed number of slots indexed 0, 1, 2…; a **hash map** has arbitrary keys. **A lookup returns a pointer to the value, or NULL if there is no such entry.**",
      "Before a program is accepted, the kernel's **verifier** walks every possible path through it. Every memory access must be provably in bounds, every pointer that may be NULL must be checked, and the program must provably finish. **A program the verifier cannot prove safe is refused.** Accepted programs are translated by a **JIT** compiler into native machine code."
    ],
    "terms": [
      {
        "term": "eBPF",
        "meaning": "A small instruction set and runtime inside the Linux kernel for verified programs attached to events."
      },
      {
        "term": "bpf() system call",
        "meaning": "The system call used to load eBPF programs, create maps and read or update them."
      },
      {
        "term": "Helper function",
        "meaning": "A kernel function an eBPF program is allowed to call, such as bpf_map_lookup_elem or bpf_ktime_get_ns."
      },
      {
        "term": "Map",
        "meaning": "A kernel key/value store (array, hash, per-CPU, ring buffer…) shared by eBPF programs and user space."
      },
      {
        "term": "Verifier",
        "meaning": "The kernel part that proves an eBPF program safe (in-bounds accesses, checked pointers, guaranteed to finish) before loading it."
      },
      {
        "term": "JIT",
        "meaning": "Just-in-time compiler that turns verified eBPF bytecode into native machine code."
      },
      {
        "term": "kprobe / uprobe",
        "meaning": "Dynamic attach points at almost any kernel function (kprobe) or at a function in a user program or library (uprobe)."
      }
    ],
    "program": {
      "code": "#include <stdio.h>\n\n#define MAX_ENTRIES 4\nstatic long map_values[MAX_ENTRIES];     // an \"array map\": 4 slots holding a long\n\n// like bpf_map_lookup_elem() on an array map: NULL when the key is out of range\nstatic long *map_lookup(int key) {\n    if (key < 0 || key >= MAX_ENTRIES)\n        return NULL;\n    return &map_values[key];\n}\n\nstatic void on_event(int key) {          // the \"BPF program\": runs once per event\n    long *v = map_lookup(key);\n    if (v != NULL)                       // the verifier insists on this check\n        *v += 1;\n}\n\nint main(void) {\n    int events[8] = {0, 1, 1, 3, 2, 1, 9, 0};   // 9: no such slot\n    for (int i = 0; i < 8; i++)\n        on_event(events[i]);\n    for (int k = 0; k < MAX_ENTRIES; k++)        // \"user space\" reads the map\n        printf(\"key %d: %ld\\n\", k, map_values[k]);\n    return 0;\n}\n",
      "note": "A user-space model, not eBPF. map_values is an array map with 4 slots, map_lookup behaves like bpf_map_lookup_elem on an array map (NULL for a key out of range), on_event is the eBPF program run once per event, and the printing loop is the user-space tool reading the map. Step it: the event with key 9 gets NULL and is skipped, so the counts are 2, 3, 1, 1."
    },
    "internals": [
      "**Verify.** The eBPF stack is limited to **512 bytes** per program, so large buffers live in maps instead (a per-CPU array map is the usual scratch space). Loops are allowed only if the verifier can prove they end: **bounded loops have been accepted since Linux 5.3**; before that, every loop had to be unrolled by the compiler. Since Linux 5.17 the bpf_loop() helper runs a callback a given number of times, for loops the verifier cannot follow. Every pointer returned by a map lookup has the type \"value or NULL\" until the program checks it; dereferencing it unchecked makes the verifier refuse the program. Since Linux 5.2 the verifier gives up on programs whose analysis exceeds 1 million instructions.",
      "**Maps.** Besides array and hash maps there are per-CPU variants (each CPU updates its own copy, so no locking is needed; user space adds them up) and, since Linux 5.8, a ring buffer map for streaming events to user space. Several CPUs can run the same program at once, so real programs update shared counters atomically (`__sync_fetch_and_add(v, 1)`) or use per-CPU maps. Loading tracing programs needs privileges: CAP_BPF together with CAP_PERFMON (capabilities added in Linux 5.8; before that, CAP_SYS_ADMIN).",
      "**Config.** On the course machine (kernel 7.0.0-43-generic): the kernel configuration has CONFIG_BPF_SYSCALL=y, CONFIG_BPF_JIT=y, CONFIG_BPF_JIT_ALWAYS_ON=y (the bytecode interpreter is left out; every program is JIT-compiled), CONFIG_KPROBES=y, CONFIG_UPROBES=y and CONFIG_DEBUG_INFO_BTF=y. `/proc/sys/kernel/unprivileged_bpf_disabled` is 2, so an ordinary user cannot use the bpf() system call at all.",
      "**Beyond tracing.** EBPF is not only for tracing. XDP programs process network packets in the driver before the kernel's networking stack (used for DDoS filtering and load balancers), tc programs do traffic control, and BPF LSM programs implement security policies. Socket filters, as used by tcpdump, and seccomp filters are written in classic BPF, the older and smaller instruction set that eBPF grew from; the kernel translates classic BPF into eBPF internally."
    ],
    "experiments": [
      "Example 1: in the model, the event with key 9 asks for slot 9 of a 4-slot map. map_lookup returns NULL, on_event checks it and does nothing. bpf_map_lookup_elem on a real array map behaves the same way: a key at or above max_entries gives NULL.",
      "Example 2: remove the `if (v != NULL)` test so on_event writes `*v += 1;` directly. In the simulator the key-9 event dereferences a null pointer. In the kernel it never gets that far: the verifier sees a \"value or NULL\" pointer being dereferenced on some path and refuses to load the program.",
      "Example 3: an eBPF program declares a local buffer `char buf[1024];`. It is refused, because the stack limit is 512 bytes. The usual fix is a per-CPU array map with one 1024-byte value, looked up at the start of the program and used as scratch space.",
      "Add a fifth slot (MAX_ENTRIES 5) and predict the output; then change the event 9 to 4 and run again."
    ],
    "debug": {
      "brief": "A model of an eBPF histogram with only 8 buckets. log2_bucket has no upper bound, so 4096 gives bucket 12 and the program writes hist[12] in an array of 8. The kernel's verifier would refuse to load a program like this; in user-space C nothing stops it. Step it and watch the last write.",
      "code": "#include <stdio.h>\n\n#define BUCKETS 8\n\nint hist[BUCKETS];\n\nint log2_bucket(long v) {\n    int k = 0;\n    while (v > 1) {                // no upper bound on k\n        v = v >> 1;\n        k++;\n    }\n    return k;\n}\n\nint main(void) {\n    long events[4] = {2, 40, 200, 4096};\n    for (int i = 0; i < 4; i++) {\n        int k = log2_bucket(events[i]);\n        printf(\"value %ld -> bucket %d\\n\", events[i], k);\n        hist[k]++;                 // no check: k can be 8 or more\n    }\n    return 0;\n}\n",
      "hint": "Which values of k can log2_bucket return? Which indexes does hist have?",
      "rootCause": "log2_bucket returns any k up to 63 for large values, and `hist[k]++` is written without a check, so 4096 writes hist[12]: outside the array, undefined behaviour in C (it may overwrite whatever is stored after hist). The verifier tracks the possible range of every register and refuses the program because it cannot prove 0 <= k < 8 at that access. That is the main reason an eBPF program cannot corrupt kernel memory.",
      "fix": "Bound the result where it is computed (`while (v > 1 && k < BUCKETS - 1)`) or check before the access (`if (k < BUCKETS) hist[k]++;`). Both give the verifier what it needs: an explicit bound on every path."
    },
    "quiz": [
      {
        "q": "Why is counting events with eBPF cheaper than with strace?",
        "options": [
          "The counting happens in the kernel at each event; only the final map is read by user space",
          "eBPF samples only 1% of events",
          "eBPF uses a faster CPU",
          "strace is written in Python"
        ],
        "answer": 0,
        "explain": "strace stops the traced process and switches to the tracer at every call. eBPF runs a few instructions in place and aggregates in a map."
      },
      {
        "q": "What does the verifier do?",
        "options": [
          "Proves, before loading, that the program finishes and accesses memory only in bounds",
          "Checks the user's password",
          "Compiles C into eBPF bytecode",
          "Encrypts the program"
        ],
        "answer": 0,
        "explain": "Programs it cannot prove safe are refused at load time, so they never run. clang does the compiling; the JIT turns accepted bytecode into machine code."
      },
      {
        "q": "An eBPF program uses the pointer returned by a map lookup without checking it. What happens?",
        "options": [
          "The verifier refuses to load the program",
          "It runs and crashes the kernel when the key is missing",
          "The kernel inserts the check automatically",
          "The lookup never returns NULL, so nothing"
        ],
        "answer": 0,
        "explain": "A lookup result is \"value or NULL\" to the verifier until it is checked. Dereferencing it unchecked is rejected."
      },
      {
        "q": "How large may an eBPF program's stack be?",
        "options": [
          "512 bytes",
          "4 KiB",
          "8 MiB",
          "Unlimited"
        ],
        "answer": 0,
        "explain": "512 bytes. Larger working space comes from maps, for example a per-CPU array."
      }
    ],
    "practical": {
      "task": "Since which Linux version does the verifier accept bounded loops (loops it can prove will end)? Type the version number.",
      "accept": [
        "5.3",
        "linux 5.3",
        "v5.3"
      ],
      "hint": "A 5.x kernel from 2019.",
      "explain": "Linux 5.3. Before that, loops had to be unrolled by the compiler; since 5.17 bpf_loop() covers loops the verifier cannot follow."
    }
  }),
  L({
    "id": "m10-ebpf.2",
    "title": "bpftrace",
    "summary": "bpftrace turns one-line scripts of the form probe /filter/ { action } into eBPF programs, and prints the maps they fill when tracing stops.",
    "prerequisites": [
      "m10-ebpf.1"
    ],
    "intro": [
      "Writing an eBPF program in C, plus the user-space program that loads it and reads its maps, is real work. **bpftrace** does all of it from a short script, in the spirit of awk: it compiles the script to eBPF, loads it, attaches it, and prints the results.",
      "A script is a list of blocks: **probe /predicate/ { action }**. The **probe** names the event: `tracepoint:syscalls:sys_enter_openat`, `kprobe:vfs_read` (a kernel function), `uprobe:/lib/x86_64-linux-gnu/libc.so.6:malloc` (a library function), `profile:hz:99` (99 times per second on every CPU), or the special `BEGIN` and `END`. The optional **predicate** is a filter: the action runs only when it is true. The **action** is a few statements in braces.",
      "Inside an action, built-in variables describe the event: `comm` is the running program's name, `pid` its process id, `args` the tracepoint's fields (in bpftrace 0.20 `args.filename`; older versions wrote `args->filename`), `retval` a function's return value. A variable whose name starts with `@` is an **@map**, kept in an eBPF map. Maps are usually filled by an **aggregation function**: `@ = count()` counts events, `@[comm] = count()` counts them per program name, and `@bytes = hist(args.ret)` builds a power-of-two histogram with **hist()**. **When you stop bpftrace with Ctrl-C, it prints every map.**",
      "On the course machine bpftrace v0.20.2 is installed but refused to run without root, printing `ERROR: bpftrace currently only supports running as the root user.` The program below is a user-space model of one bpftrace one-liner."
    ],
    "terms": [
      {
        "term": "bpftrace",
        "meaning": "A high-level tracing language and tool that compiles short scripts to eBPF."
      },
      {
        "term": "Probe",
        "meaning": "The event a bpftrace block is attached to, e.g. tracepoint:syscalls:sys_exit_read."
      },
      {
        "term": "Predicate",
        "meaning": "The optional /condition/ between probe and action; the action runs only when it is true."
      },
      {
        "term": "Action",
        "meaning": "The statements in { } that run each time the probe fires and the predicate holds."
      },
      {
        "term": "@map",
        "meaning": "A bpftrace variable kept in an eBPF map; @name[key] makes it keyed. Printed when bpftrace exits."
      },
      {
        "term": "Aggregation function",
        "meaning": "count(), sum(), avg(), min(), max(), hist(), lhist(): they summarise events inside the kernel."
      },
      {
        "term": "hist()",
        "meaning": "A power-of-two histogram: the value goes into the bucket [2^k, 2^(k+1)) that contains it."
      }
    ],
    "program": {
      "code": "#include <stdio.h>\n\n#define BUCKETS 20\nstatic int hist[BUCKETS];                  // @bytes: one counter per power-of-two bucket\n\nstatic int log2_bucket(long v) {           // bucket k holds [2^k, 2^(k+1))\n    int k = 0;\n    while (v > 1 && k < BUCKETS - 1) { v >>= 1; k++; }\n    return k;\n}\n\nstatic void on_read_return(long ret) {     // the action block\n    if (ret > 0)                           // the predicate /args.ret > 0/\n        hist[log2_bucket(ret)]++;          // @bytes = hist(args.ret)\n}\n\nint main(void) {\n    long events[10] = {1, 3, 4, 7, 100, 128, 4096, 4096, 0, -11};\n    for (int i = 0; i < 10; i++)\n        on_read_return(events[i]);\n    printf(\"@bytes:\\n\");                   // what bpftrace prints at Ctrl-C\n    for (int k = 0; k < BUCKETS; k++)\n        if (hist[k] > 0)\n            printf(\"[%ld, %ld) %d\\n\", 1L << k, 1L << (k + 1), hist[k]);\n    return 0;\n}\n",
      "note": "A model of `bpftrace -e 'tracepoint:syscalls:sys_exit_read /args.ret > 0/ { @bytes = hist(args.ret); }'`. on_read_return is the action block, the `if (ret > 0)` is the predicate, hist[] is the @bytes map, and the printing loop is what bpftrace does at Ctrl-C. The return values are invented for the model. 0 (end of file) and -11 (an error) fail the predicate and are not counted. Real bpftrace also draws a bar of @ signs for each bucket and writes large bounds as 4K, 1M."
    },
    "internals": [
      "**Load.** What happens when you run that one-liner as root (described, not captured here): bpftrace parses the script, generates eBPF bytecode through LLVM, creates a map for @bytes, and loads the program with the bpf() system call. The verifier checks it and the JIT compiles it; then bpftrace attaches it to the syscalls:sys_exit_read tracepoint. Each time any process returns from read(), the program runs in that process's context, tests the predicate, computes the bucket and increments a counter in the map. Nothing is copied to user space until bpftrace reads the map at the end.",
      "**Aggregate.** From the bpftrace 0.20.2 manual installed on the course machine: count() uses a per-CPU map, so CPUs never contend for one counter (bpftrace adds the copies up when it prints); hist(n) makes power-of-two buckets and lhist(n, min, max, step) linear ones; BEGIN fires before all other probes are attached and END after they are detached; non-empty maps are printed at exit even if an END block exists, unless END clears them.",
      "**Tools.** The BCC collection provides ready-made tools built the same way (opensnoop, execsnoop, biolatency and others), and bpftrace ships similar scripts. A uprobe one-liner such as `bpftrace -e 'uprobe:/lib/x86_64-linux-gnu/libc.so.6:malloc { @[comm] = count(); }'` counts malloc calls per program, with the counting done in the kernel instead of by stopping each program as ltrace does."
    ],
    "experiments": [
      "Example 1: `bpftrace -e 'tracepoint:syscalls:sys_enter_openat { @[comm] = count(); }'` counts openat calls per program name. At Ctrl-C it prints one line per key, `@[name]: N`, one for each program that opened files while it ran. The map's keys are program names and its values are counts (not captured here: no root).",
      "Example 2: a predicate narrows the events: `/pid == 1234/` keeps only one process, `/comm == \"bash\"/` only programs named bash. In the model, `if (ret > 0)` drops the 0 and the -11, so 8 of the 10 events reach the histogram.",
      "Example 3: in the model, 4096 is counted twice in the bucket [4096, 8192), because 4096 is 2 to the power 12. 7 is in [4, 8) together with 4, and 100 is in [64, 128). bpftrace's real output writes that first bucket as [4K, 8K).",
      "Add 100000 to the events (raise 10 to 11 in both places). Which bucket does it land in? (2^16 = 65536 and 2^17 = 131072.)"
    ],
    "debug": {
      "brief": "This model should count only successful reads that returned data, like the predicate /args.ret > 0/. The input has one 1-byte read, three reads at end of file (0) and one error, but the histogram shows 4 events in [1, 2).",
      "code": "#include <stdio.h>\n\n#define BUCKETS 20\nstatic int hist[BUCKETS];\n\nstatic int log2_bucket(long v) {\n    int k = 0;\n    while (v > 1 && k < BUCKETS - 1) { v >>= 1; k++; }\n    return k;\n}\n\nstatic void on_read_return(long ret) {\n    if (ret < 0)                 // meant to skip end-of-file and errors\n        return;\n    hist[log2_bucket(ret)]++;\n}\n\nint main(void) {\n    long events[6] = {1, 0, 0, 0, 512, -11};\n    for (int i = 0; i < 6; i++)\n        on_read_return(events[i]);\n    printf(\"@bytes:\\n\");\n    for (int k = 0; k < BUCKETS; k++)\n        if (hist[k] > 0)\n            printf(\"[%ld, %ld) %d\\n\", 1L << k, 1L << (k + 1), hist[k]);\n    return 0;\n}\n",
      "hint": "What does the filter let through, and which bucket does log2_bucket give a 0?",
      "rootCause": "The filter is `ret < 0`, so it skips errors but lets the three 0 returns through. log2_bucket(0) returns 0 (the loop does not run), so each end-of-file is counted in [1, 2) as if it were a 1-byte read. The histogram looks plausible, which is what makes a wrong predicate dangerous.",
      "fix": "Skip anything that is not a positive byte count: `if (ret <= 0) return;`, the C equivalent of /args.ret > 0/. Then [1, 2) holds 1 and [512, 1024) holds 1."
    },
    "quiz": [
      {
        "q": "What is the structure of a bpftrace block?",
        "options": [
          "probe /predicate/ { action }",
          "{ action } probe",
          "predicate: probe -> action",
          "probe = action ? predicate"
        ],
        "answer": 0,
        "explain": "The probe names the event, the optional predicate filters it, and the action runs for matching events."
      },
      {
        "q": "You want to count calls to malloc in running programs. Which probe type?",
        "options": [
          "uprobe on libc's malloc",
          "tracepoint:syscalls:sys_enter_malloc",
          "kprobe:malloc",
          "profile:hz:99"
        ],
        "answer": 0,
        "explain": "malloc is a library function in user space, so it needs a uprobe. There is no malloc system call, and kprobes are for kernel functions."
      },
      {
        "q": "When does bpftrace print the contents of `@bytes = hist(args.ret)`?",
        "options": [
          "When bpftrace exits, for example on Ctrl-C",
          "Once per event",
          "Never: you must read the map yourself",
          "Every second"
        ],
        "answer": 0,
        "explain": "Non-empty maps are printed at exit. To print earlier, add an interval probe that calls print(@bytes)."
      },
      {
        "q": "What does `@[comm] = count();` produce?",
        "options": [
          "A count of events per program name",
          "The total number of programs running",
          "The name of the last program",
          "A histogram of process ids"
        ],
        "answer": 0,
        "explain": "comm (the program name) is the map key, and count() adds one for each event with that key."
      }
    ],
    "practical": {
      "task": "Complete the bpftrace action so it counts events per program name: `@[comm] = ____;`. Type what goes in the blank.",
      "accept": [
        "count()",
        "count();",
        "count"
      ],
      "hint": "An aggregation function with no arguments.",
      "explain": "`@[comm] = count();` adds one to the counter for the current program name each time the probe fires."
    }
  }),
];
