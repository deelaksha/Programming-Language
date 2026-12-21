import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 10, status: 'ready' });

// m10-profiling split into three parts: CPU profile, memory profile, cache profile. Every program counts or simulates instead of timing, so its output is the same on every run; real timings and tool output are quoted in the prose, measured on the course machine.
export const parts: Lesson[] = [
  L({
    "id": "m10-profiling.1",
    "title": "CPU profile",
    "summary": "A CPU profile starts by separating wall-clock time from CPU time, then shows which functions use that CPU time, by their own code (self) and including their callees (total).",
    "prerequisites": [
      "m10-perf",
      "m7-complexity",
      "m3-arrays"
    ],
    "intro": [
      "Before asking which function is slow, check what kind of time you are looking at. **Wall-clock time** is what a stopwatch shows. **CPU time** is the time a CPU actually spent running the program, split into **user** time (the program's own code and its libraries) and **system** time (the kernel working for it, inside system calls). `/usr/bin/time -v ./prog` prints all three. If the wall time is much larger than user + system, the program is mostly waiting (for disk, network, a lock or a sleep), and a CPU profile will not explain the delay.",
      "If the time is CPU time, a **CPU profile** says where it goes. It lists functions with two numbers: **self** time, spent in the function's own code, and **total** time, spent in it or in anything it called. A function with a large total and a small self time is not slow itself; it calls something that is. The functions with the largest self time are where changes pay off.",
      "Spend effort where the profile points, and think about growth: an O(n²) function that takes 1% of the time with small test input can take nearly all of it with real input. And always profile code compiled the way you ship it, because the optimiser changes what is slow, and can even remove work whose result is never used."
    ],
    "terms": [
      {
        "term": "Wall-clock time",
        "meaning": "Real elapsed time, including time spent waiting."
      },
      {
        "term": "CPU time (user / system)",
        "meaning": "Time a CPU spent running the program's own code and libraries (user) / kernel code on its behalf (system)."
      },
      {
        "term": "CPU profile",
        "meaning": "A breakdown of CPU time by function (or line), from sampling or instrumentation."
      },
      {
        "term": "Self time / total time",
        "meaning": "Time in a function's own code / time in it plus everything it calls."
      },
      {
        "term": "Hot spot",
        "meaning": "A function or loop that takes a large share of the CPU time."
      }
    ],
    "program": {
      "code": "#include <stdio.h>\n\n#define N 20\nstatic int a[N];\nstatic long w_fill, w_pairs;             // units of work done in each function's own loop\n\nstatic void fill(void) { for (int i = 0; i < N; i++) { a[i] = (i * 37) % 101; w_fill++; } }\n\nstatic long pair_sum(void) {             // O(n^2): every pair i < j\n    long s = 0;\n    for (int i = 0; i < N; i++)\n        for (int j = i + 1; j < N; j++) { s += a[i] * a[j] % 7; w_pairs++; }\n    return s;\n}\n\nstatic void report(void) {               // no loop of its own: self work 0\n    printf(\"pair sum %ld\\n\", pair_sum());\n}\n\nint main(void) {\n    fill();\n    report();\n    long all = w_fill + w_pairs;\n    printf(\"self: fill %ld, pair_sum %ld, report 0 (all: %ld)\\n\", w_fill, w_pairs, all);\n    printf(\"report's total share: %ld%%\\n\", 100 * w_pairs / all);\n    return 0;\n}\n",
      "note": "An exact profile by counting instead of timing: each loop adds one \"unit of work\" to its own function's counter, so the counters are self work and never vary between runs. report has no loop, so its self work is 0, but its total is everything pair_sum does: 190 of 210 units, 90%. Change N and watch the O(n²) function take an even larger share."
    },
    "internals": [
      "What /usr/bin/time -v printed on the course machine (gcc 13.3 on x86-64 Ubuntu) for the four-phase workload of m10-perf.1, built with `-O0 -g -pg -DN=16000 -DREPS=40`: `User time (seconds): 0.94`, `System time (seconds): 0.00`, `Elapsed (wall clock) time (h:mm:ss or m:ss): 0:01.33`. Almost no system time: the program computes and makes very few system calls. The wall time is a bit larger than user + system, because the program shared the machine with other work.",
      "gprof's flat profile of that run (`gprof -b -p ./work gmon.out`):\n```\nEach sample counts as 0.01 seconds.\n  %   cumulative   self              self     total\n time   seconds   seconds    calls  ms/call  ms/call  name\n 46.81      0.22     0.22        1   220.00   220.00  insertion_sort\n 25.53      0.34     0.12        1   120.00   120.00  checksum\n 15.96      0.41     0.07 25600000     0.00     0.00  next_rand\n 11.70      0.47     0.06        1    55.00   130.00  load_data\n  0.00      0.47     0.00        1     0.00     0.00  count_distinct\n  0.00      0.47     0.00        1     0.00   120.00  report\n```\nThe \"self seconds\" column is self time and \"total ms/call\" includes callees: report has 0 self but 120 ms total (all of checksum), and load_data has 55 ms self but 130 ms total (it calls next_rand). The samples add up to 0.47 s of the 0.94 s user time: gprof counts only samples that land in the program's own functions, so time in libc, including the mcount profiling hook that -pg calls at every function entry, is left out.",
      "Details (optional): gprof's \"total\" for a function with several callers is estimated by splitting its time in proportion to the call counts, which is only exact when every call costs the same. Sampling profilers such as perf record full call stacks instead, so their total times need no such estimate."
    ],
    "experiments": [
      "Example 1: `/usr/bin/time -v` reports user 0.10 s, system 0.00 s, wall 5.00 s. The CPU ran the program for only a tenth of a second; for the other 4.9 s it was waiting. A CPU profile of it would be nearly empty: look at I/O, sleeps or locks instead.",
      "Example 2: in the program, report's self work is 0 and its total is 190 + 0 = 190 units, because the only function it calls is pair_sum (printf is not counted). Making report itself faster cannot help; making pair_sum faster can.",
      "Example 3: with N = 20, fill does 20 units and pair_sum 20 × 19 / 2 = 190. With N = 40 (change the #define), fill does 40 and pair_sum 780: doubling N doubles fill's work but multiplies pair_sum's by about 4, and report's share rises from 90% to 95%.",
      "In the gprof output, check that next_rand's 25600000 calls equal 40 × REPS × N = 40 × 40 × 16000."
    ],
    "debug": {
      "brief": "A benchmark runs work() five times. Built with gcc -O0 (and N = 100000000), /usr/bin/time reported 1.82 s of user time on the course machine. Built with -O2 it reported 0.00 s. Someone concludes that -O2 made work() over a thousand times faster.",
      "code": "#include <stdio.h>\n\n#define N 1000L                  // the timings in the brief used 100000000L\n\nstatic long work(void) {\n    long s = 0;\n    for (long i = 0; i < N; i++)\n        s += i % 7;\n    return s;\n}\n\nint main(void) {\n    for (int r = 0; r < 5; r++)\n        work();                    // the result is thrown away\n    printf(\"done: 5 runs of work()\\n\");\n    return 0;\n}\n",
      "hint": "What does main do with the value work() returns? Is there anything the optimiser must keep?",
      "rootCause": "The result of work() is thrown away, and work() has no other effect: it touches no global, prints nothing and calls nothing. At -O2 gcc proves the loop is useless and removes it. In the -O2 assembly (`gcc -O2 -S`), main only calls printf; there is no loop and no division left. The benchmark measured nothing.",
      "fix": "Use the result so the work must happen, e.g. `long total = 0; for (…) total += work(); printf(\"%ld\\n\", total);`, and check the generated code (`gcc -O2 -S`) or the profile to confirm the measured code is still there."
    },
    "quiz": [
      {
        "q": "A program reports user 0.1 s, system 0.0 s, wall 5.0 s. What is it mostly doing?",
        "options": [
          "Waiting (I/O, sleep, locks)",
          "Computing",
          "Running kernel code",
          "Using several CPUs"
        ],
        "answer": 0,
        "explain": "Only 0.1 s of CPU time in 5 s of wall time: for the rest it was not running on any CPU."
      },
      {
        "q": "In gprof's flat profile, report has self 0.00 s and total 120 ms per call. Where is that time spent?",
        "options": [
          "In the functions report calls",
          "In report's own loop",
          "In the kernel",
          "Nowhere: the profile is wrong"
        ],
        "answer": 0,
        "explain": "Self time is report's own code (none); total includes its callees, here checksum."
      },
      {
        "q": "What does `gcc -pg` add to a program?",
        "options": [
          "A call to a profiling hook (mcount) at the start of every function, plus a timer that samples the program counter for gprof",
          "Debug information for gdb",
          "Hardware counter support",
          "Optimisations for speed"
        ],
        "answer": 0,
        "explain": "The hook records exact call counts and caller→callee arcs; the samples give the times. The data is written to gmon.out when the program exits."
      },
      {
        "q": "Function A is O(n) and B is O(n²). With n = 50, A does 50 units of work and B does 1225. With n = 100, roughly how much does B do?",
        "options": [
          "About 4900",
          "About 2450",
          "About 1225",
          "About 100"
        ],
        "answer": 0,
        "explain": "Doubling n multiplies n² work by 4: 100 × 99 / 2 = 4950 for the program's pair_sum."
      }
    ],
    "practical": {
      "task": "Which gcc option makes a program collect profiling data for gprof (written to gmon.out when it exits)?",
      "accept": [
        "-pg",
        "pg"
      ],
      "hint": "Two letters after the dash: p for profile, g for gprof.",
      "explain": "-pg. Run the program, then `gprof ./prog gmon.out`."
    }
  }),
  L({
    "id": "m10-profiling.2",
    "title": "Memory profile",
    "summary": "A memory profile measures how much physical memory a process occupies (RSS, and its peak) and, with a heap profiler, which allocations hold it and which are never freed.",
    "prerequisites": [
      "m10-profiling.1"
    ],
    "intro": [
      "Memory has two questions of its own: how much does the program use, and who allocated it? The operating system's main number is the **resident set size (RSS)**: how much physical memory the process occupies right now. `/usr/bin/time -v` reports the **maximum** RSS of the run, often called the peak.",
      "RSS is not the same as what the program asked for. When a program allocates memory, the kernel only reserves addresses; a physical page is supplied the first time the program **touches** it, through a **page fault** (a minor one, because no disk access is needed). So a program that mallocs 64 MiB and never writes it has a small RSS, and RSS grows as pages are written for the first time.",
      "A **heap profiler** records every malloc and free with the call stack that made it. From that it can report the **peak** amount of live heap memory, which code allocated it, how many allocations there were, and which blocks were never freed (**leaks**). Valgrind's Massif and heaptrack are such tools; they are not installed on the course machine, so the program below counts its own allocations in the same way."
    ],
    "terms": [
      {
        "term": "RSS (resident set size)",
        "meaning": "Physical memory currently occupied by a process."
      },
      {
        "term": "Maximum RSS (peak)",
        "meaning": "The largest RSS during the run, as /usr/bin/time -v reports it."
      },
      {
        "term": "Minor page fault",
        "meaning": "A page fault the kernel handles without disk I/O, e.g. supplying a zeroed page at the first touch of fresh memory."
      },
      {
        "term": "Live heap memory",
        "meaning": "Bytes allocated and not yet freed at a given moment."
      },
      {
        "term": "Heap profiler",
        "meaning": "A tool that records every allocation with its call stack (Massif, heaptrack)."
      },
      {
        "term": "Leak",
        "meaning": "Memory that is still allocated but no longer reachable or needed, typically never freed."
      }
    ],
    "program": {
      "code": "#include <stdio.h>\n#include <stdlib.h>\n\nstatic long live, peak, total, count;    // what a heap profiler tracks\n\nstatic void *counted_malloc(size_t n) {\n    void *p = malloc(n);\n    if (p != NULL) {\n        live += (long)n; total += (long)n; count++;\n        if (live > peak) peak = live;\n    }\n    return p;\n}\n\nstatic void counted_free(void *p, size_t n) { if (p != NULL) { free(p); live -= (long)n; } }\n\nint main(void) {\n    int *rows[4] = {NULL, NULL, NULL, NULL};\n    for (int i = 0; i < 4; i++) rows[i] = counted_malloc(1000 * sizeof(int));   // phase 1\n    for (int i = 0; i < 4; i++) counted_free(rows[i], 1000 * sizeof(int));\n    char *buf = counted_malloc(10000);                                         // phase 2\n    counted_free(buf, 10000);\n    printf(\"allocations %ld, bytes allocated %ld\\n\", count, total);\n    printf(\"peak live %ld, live at exit %ld\\n\", peak, live);\n    return 0;\n}\n",
      "note": "counted_malloc and counted_free keep the numbers a heap profiler reports. Phase 1 holds four 4000-byte rows at once (16000 bytes live), then frees them; phase 2 allocates one 10000-byte buffer. The peak (16000) is reached in phase 1 and is larger than any single allocation; the total allocated (26000) is larger than the peak, because memory freed in phase 1 is reused in phase 2. Live at exit is 0: no leaks."
    },
    "internals": [
      "First touch on the course machine (gcc 13.3 on x86-64 Ubuntu), measured with `/usr/bin/time -f '%M kB, %R minor faults'` on a program that mallocs 64 MiB. Without writing to the block: maximum RSS 1444 kB and 75 minor faults, the same as a program that allocates nothing. After `memset` over the whole block: maximum RSS 66920 kB and 16459 minor faults. 64 MiB is 16384 pages of 4 KiB, and each was faulted in at its first write.",
      "Where malloc's memory comes from, in glibc: small requests are carved out of the heap, which grows with brk; requests of 128 KiB or more (the default threshold, which glibc adjusts at run time) get their own mmap mapping and are returned to the kernel by free. That is why freeing a large block lowers RSS, while freeing many small ones often does not: the heap keeps the pages for later reuse.",
      "Details (optional): `valgrind --tool=massif ./prog` followed by `ms_print massif.out.<pid>` draws live heap over time and lists the allocation stacks at the peak; `heaptrack ./prog` does the same with lower overhead. For leaks, AddressSanitizer's leak checker (`gcc -g -fsanitize=address`) prints every unfreed block at exit with the stack that allocated it. Neither Valgrind nor heaptrack is installed on the course machine."
    ],
    "experiments": [
      "Example 1: `char *p = malloc(64u << 20);` followed by nothing that writes to p barely moves the RSS; `memset(p, 1, 64u << 20);` raises it by about 64 MiB. On the course machine the maximum RSS went from 1444 kB to 66920 kB.",
      "Example 2: in the program, free the rows only after the 10000-byte buffer is allocated. Now all five blocks are live at once: the peak becomes 16000 + 10000 = 26000, while the total allocated stays 26000 and live at exit stays 0.",
      "Example 3: delete the line that frees the rows. allocations and bytes allocated do not change, but live at exit becomes 16000: four 4000-byte blocks never freed. A heap profiler would report them as leaked, with the line that allocated them.",
      "Change phase 2 to allocate 20000 bytes and predict the peak before running."
    ],
    "debug": {
      "brief": "The program prints three lines and frees its buffer, yet reports `live at exit: 200 bytes`. AddressSanitizer (`gcc -g -fsanitize=address`) agreed on the course machine: `Direct leak of 200 byte(s) in 2 object(s)`.",
      "code": "#include <stdio.h>\n#include <stdlib.h>\n\nstatic long live;                             // bytes currently allocated\n\nstatic void *counted_malloc(size_t n) {\n    void *p = malloc(n);\n    if (p != NULL) live += (long)n;\n    return p;\n}\n\nstatic void counted_free(void *p, size_t n) { if (p != NULL) { free(p); live -= (long)n; } }\n\nint main(void) {\n    char *buf = NULL;\n    for (int i = 0; i < 3; i++) {\n        buf = counted_malloc(100);            // a fresh buffer for each line\n        if (buf == NULL) return 1;\n        buf[0] = (char)('a' + i);\n        buf[1] = '\\0';\n        printf(\"line %s\\n\", buf);\n    }\n    counted_free(buf, 100);\n    printf(\"live at exit: %ld bytes\\n\", live);\n    return 0;\n}\n",
      "hint": "How many buffers are allocated, and how many does the single counted_free release?",
      "rootCause": "Each loop iteration allocates a new 100-byte buffer and stores it in buf, overwriting the only pointer to the previous one. After the loop, counted_free releases the last buffer only; the first two can never be freed, because nothing points to them any more. That is a leak: 2 × 100 bytes.",
      "fix": "Free each buffer when its line is done (call counted_free inside the loop, after printf), or allocate one buffer before the loop and reuse it."
    },
    "quiz": [
      {
        "q": "What does RSS measure?",
        "options": [
          "Physical memory the process occupies right now",
          "All the addresses the process has reserved",
          "The size of the executable file",
          "The number of malloc calls"
        ],
        "answer": 0,
        "explain": "Resident set size: pages actually in RAM. Reserved but untouched memory is not counted."
      },
      {
        "q": "A program mallocs 64 MiB and never writes to it. By about how much does its RSS grow?",
        "options": [
          "Hardly at all",
          "About 64 MiB",
          "About 128 MiB",
          "It depends on the stack size"
        ],
        "answer": 0,
        "explain": "Pages are supplied at first touch. Measured on the course machine: 1444 kB maximum RSS untouched, 66920 kB after memset."
      },
      {
        "q": "A program allocates 4000 bytes four times, frees all four, then allocates 10000 bytes and frees it. What is its peak live heap?",
        "options": [
          "16000 bytes",
          "26000 bytes",
          "10000 bytes",
          "4000 bytes"
        ],
        "answer": 0,
        "explain": "The four 4000-byte blocks are live together (16000) and are freed before the 10000-byte one, so 16000 is the most live at once. 26000 is the total allocated."
      },
      {
        "q": "Which tool reports, at exit, each block that was never freed together with the stack that allocated it?",
        "options": [
          "AddressSanitizer's leak checker (-fsanitize=address)",
          "perf stat",
          "/usr/bin/time -v",
          "gprof"
        ],
        "answer": 0,
        "explain": "LeakSanitizer, part of ASan, runs at exit. Massif and heaptrack also attribute memory to allocation stacks."
      }
    ],
    "practical": {
      "task": "A program mallocs 64 MiB and never writes to it. Does its maximum RSS grow by about 64 MiB? Answer yes or no.",
      "accept": [
        "no"
      ],
      "hint": "When does the kernel supply a physical page?",
      "explain": "No. Physical pages are supplied at first touch; untouched memory is only reserved addresses."
    }
  }),
  L({
    "id": "m10-profiling.3",
    "title": "Cache profile",
    "summary": "A cache profile counts how often loads find their data already in a cache line; the order in which a loop walks memory decides that count.",
    "prerequisites": [
      "m10-profiling.2"
    ],
    "intro": [
      "Main memory is slow compared with the CPU: a load that misses every cache can cost on the order of a hundred cycles or more, while a load that finds its data in the L1 cache costs a few. A **cache profile** counts **hits** (the data was already in the cache) and **misses** (it had to be fetched).",
      "The CPU never fetches a single byte: it fetches a whole **cache line**, 64 bytes on x86-64, which is 16 ints. On the course machine the L1 data cache is 32 KiB, 8-way set associative, with 64-byte lines. Once one int of a line has been loaded, the other 15 are nearly free, as long as the line is still in the cache when you use them. That is **spatial locality**; using the same data again soon is **temporal locality**.",
      "C stores a 2-D array **row by row** (row-major): `grid[r][c]` and `grid[r][c+1]` are neighbours in memory, while `grid[r+1][c]` is a whole row further on. A loop that walks along rows uses every int of each line it loads. A loop that walks down columns jumps a full row at each step and touches a different line every time; by the time it comes back for the neighbouring int, the line may have been evicted.",
      "Where a line may be stored also matters. In a **direct-mapped** cache each memory line has exactly one cache line it may use, so two memory lines that map to the same place keep evicting each other even if the rest of the cache is empty. Real L1 caches are **set associative**: each memory line may go into any of a few places (8 here), which avoids most of these conflicts."
    ],
    "terms": [
      {
        "term": "Cache line",
        "meaning": "The unit of transfer between memory and caches: 64 bytes on x86-64."
      },
      {
        "term": "Cache hit / miss",
        "meaning": "The data is / is not already in the cache."
      },
      {
        "term": "Spatial locality",
        "meaning": "Using addresses close to recently used ones (the rest of the same line)."
      },
      {
        "term": "Temporal locality",
        "meaning": "Using the same data again soon, while it is still cached."
      },
      {
        "term": "Row-major order",
        "meaning": "C's layout for multi-dimensional arrays: the last index changes fastest in memory."
      },
      {
        "term": "Direct-mapped cache",
        "meaning": "A cache in which each memory line can be stored in exactly one cache line (line number modulo the number of cache lines)."
      },
      {
        "term": "Set associative cache",
        "meaning": "A cache in which each memory line can go into any of N places (an N-way set)."
      },
      {
        "term": "Conflict miss",
        "meaning": "A miss caused by two memory lines competing for the same place, though other cache lines are free."
      }
    ],
    "lab": {
      "id": "m10-cache",
      "caption": "A model cache (fully associative, least recently used) in front of a small int grid. Start with \"column by column\", 8×8 ints, 16-byte lines and 4 cache lines: every access misses. Switch to \"row by row\" and compare, then give the cache 8 lines and watch column order recover. The program below models a direct-mapped cache, where 8 lines are not enough."
    },
    "program": {
      "code": "#include <stdio.h>\n\n#define N 8                     // an 8x8 grid of 4-byte ints: 256 bytes\n#define LINE 16                 // bytes per cache line: 4 ints\n#define SETS 4                  // a direct-mapped cache with 4 lines\nstatic long tag[SETS];          // which memory line each cache line holds (-1: empty)\nstatic int hits, misses;\n\nstatic void touch(int r, int c) {\n    long line = (long)(r * N + c) * 4 / LINE;   // memory line holding grid[r][c]\n    int set = (int)(line % SETS);               // the one cache line it may use\n    if (tag[set] == line) hits++; else { misses++; tag[set] = line; }\n}\n\nstatic void run(int by_rows) {\n    for (int s = 0; s < SETS; s++) tag[s] = -1;\n    hits = misses = 0;\n    for (int i = 0; i < N; i++)\n        for (int j = 0; j < N; j++) {\n            if (by_rows) touch(i, j);           // grid[i][j]: along a row\n            else touch(j, i);                   // grid[j][i]: down a column\n        }\n    printf(\"%s: hits %d, misses %d\\n\", by_rows ? \"row by row\" : \"column by column\", hits, misses);\n}\n\nint main(void) { run(1); run(0); return 0; }\n",
      "note": "An exact cache simulation, so the counts never vary. The 8×8 grid of ints is 256 bytes = 16 lines of 16 bytes; the cache holds 4 lines, direct-mapped. Row order misses once per line (16) and hits the other 3 ints of each line (48). Column order misses all 64 times: each step lands on a different line, and before the loop returns to a line for the next column, another row has taken its place."
    },
    "internals": [
      "Why column order misses every time with 8 lines too (try SETS 8): grid[r][c] is in memory line 2r + c/4, and with 8 sets rows r and r + 4 map to the same set. Walking down a column, row r + 4 evicts the line row r loaded, so when the next column needs that line again it is gone: 64 conflict misses with half the cache never used. With SETS 16 the whole 256-byte grid fits and both orders miss only 16 times. The lab's fully associative cache has no conflict misses, which is why 8 lines are already enough there.",
      "The real effect, measured on the course machine (Xeon E5-2696 v4, gcc 13.3 -O0, a 2048 × 2048 int array of 16 MiB, five runs): summing row by row took 16–18 ms, column by column 27–40 ms. Not 16× slower, although column order uses 1 int of each line it loads: the hardware prefetcher recognises the constant 8 KiB stride and fetches lines early, several misses are in flight at once, and the larger L2 and L3 caches keep some lines. The gap depends on the CPU, and grows at -O2, where the row loop is vectorised.",
      "Measuring real cache behaviour: `perf stat -e cache-references,cache-misses,L1-dcache-load-misses ./prog` reads the hardware counters (blocked for ordinary users on the course machine, see m10-perf.1), and `valgrind --tool=cachegrind ./prog` simulates the caches and reports misses per source line (works without privileges; Valgrind is not installed here). The fixes they point to are the same: change the loop order, change the data layout so data used together sits together, or process the data in blocks that fit in the cache (tiling)."
    ],
    "experiments": [
      "Example 1: row order with 16-byte lines (4 ints): grid[0][0] misses and loads the line holding grid[0][0..3], so the next three accesses hit. 64 accesses / 4 per line = 16 misses and 48 hits, whatever the cache size, because each line is used completely before moving on.",
      "Example 2: change SETS to 8. Row order still gives 16 misses; column order still gives 64. Rows r and r + 4 compete for the same cache line (conflict misses), so doubling a direct-mapped cache did not help this access pattern at all.",
      "Example 3: change SETS to 16. Now the cache can hold all 16 memory lines of the grid, and column order drops to 16 misses and 48 hits, the same as row order: after its first pass down column 0, every line is still cached.",
      "Set LINE to 32 (8 ints per line, SETS back to 4) and predict row order's misses before running. (8: one per 8 ints.)"
    ],
    "debug": {
      "brief": "sum_all is meant to walk the grid row by row, and its result is correct. But with N = 2048 (a 16 MiB grid) it took 27–40 ms on the course machine, about twice as long as a row-by-row loop over the same grid (16–18 ms at -O0, five runs each).",
      "code": "#include <stdio.h>\n\n#define N 64                              // the timings in the brief used N 2048 (16 MiB)\nstatic int grid[N][N];\n\nstatic long sum_all(void) {\n    long s = 0;\n    for (int r = 0; r < N; r++)\n        for (int c = 0; c < N; c++)\n            s += grid[c][r];              // meant to be row by row\n    return s;\n}\n\nint main(void) {\n    for (int r = 0; r < N; r++)\n        for (int c = 0; c < N; c++)\n            grid[r][c] = (r + c) % 7;\n    printf(\"sum = %ld\\n\", sum_all());\n    return 0;\n}\n",
      "hint": "Look at the index order inside the loop body, not at the loop headers.",
      "rootCause": "The loops are written row-first (r outside, c inside), but the body reads grid[c][r]: the inner loop changes the first index, so consecutive accesses are N ints (8 KiB for N = 2048) apart. It walks the array column by column and uses one int of each cache line it loads. The sum is still right, because addition does not care about the order.",
      "fix": "Make the inner loop change the last index: `s += grid[r][c];`. The rule: the innermost loop should run over the rightmost index."
    },
    "quiz": [
      {
        "q": "int g[1000][1000]. Which loop is usually faster?",
        "code": "/* A */ for (r...) for (c...) s += g[r][c];\n/* B */ for (c...) for (r...) s += g[r][c];",
        "options": [
          "A: it walks memory in order",
          "B: it walks memory in order",
          "They are the same: same number of additions",
          "It depends only on the compiler flags"
        ],
        "answer": 0,
        "explain": "C arrays are row-major, so A uses consecutive addresses and every int of each cache line. B jumps 4000 bytes at each step."
      },
      {
        "q": "How many ints fit in one 64-byte cache line?",
        "options": [
          "16",
          "4",
          "8",
          "64"
        ],
        "answer": 0,
        "explain": "64 / 4 = 16. A row-order loop over ints misses at most once per 16 accesses."
      },
      {
        "q": "In the program's direct-mapped model (8×8 ints, 16-byte lines), the cache is raised from 4 to 8 lines. How many misses does column order have now?",
        "options": [
          "64",
          "16",
          "32",
          "0"
        ],
        "answer": 0,
        "explain": "Rows r and r + 4 map to the same cache line and keep evicting each other: still 64 conflict misses. With 16 lines it drops to 16."
      },
      {
        "q": "What is a conflict miss?",
        "options": [
          "A miss caused by two memory lines competing for the same place in the cache, though other places are free",
          "The first access to a line",
          "A miss because the data is larger than the whole cache",
          "Two CPUs writing the same variable"
        ],
        "answer": 0,
        "explain": "First accesses are compulsory misses and too-large working sets cause capacity misses; conflict misses come from the mapping, which associativity reduces."
      }
    ],
    "practical": {
      "task": "How many bytes is a cache line on x86-64? Type the number.",
      "accept": [
        "64",
        "64 bytes"
      ],
      "hint": "`getconf LEVEL1_DCACHE_LINESIZE` prints it.",
      "explain": "64 bytes, i.e. 16 ints. getconf LEVEL1_DCACHE_LINESIZE printed 64 on the course machine."
    }
  }),
];
