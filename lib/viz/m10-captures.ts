// GENERATED from real captures (scratchpad m10/gen.py). Do not edit by hand: every string below is verbatim tool output.
// gdb sessions: Debian 12 sandbox image used by Real mode (gcc 12.2.0, GNU gdb 13.1), run through a pseudo-terminal.
// Core dump: host Ubuntu 24.04 (gcc 13.3.0, GNU gdb 15.1), core written by apport. Reports: sandbox image (gcc 12.2.0).

export interface CapStep { cmd: string | null; out: string; part: number }
export interface CapSession { files: Record<string, string>; parts: string[]; steps: CapStep[] }

export const SESSIONS: Record<string, CapSession> = {
  symbols: {
    files: {"d1.c": "#include <stdio.h>\n\nint square(int x) {\n    return x * x;\n}\n\nint main(void) {\n    int s = square(7);\n    printf(\"%d\\n\", s);\n    return 0;\n}\n"},
    parts: ["Built without -g: gcc -std=c17 -O0 -o d1_nog d1.c", "Built with -g: gcc -std=c17 -g -O0 -o d1_g d1.c"],
    steps: [
      { cmd: null, part: 0, out: "Reading symbols from ./d1_nog...\n(No debugging symbols found in ./d1_nog)" },
      { cmd: "break main", part: 0, out: "Breakpoint 1 at 0x114c" },
      { cmd: "run", part: 0, out: "Starting program: /work/d1_nog \nwarning: Error disabling address space randomization: Operation not permitted\n[Thread debugging using libthread_db enabled]\nUsing host libthread_db library \"/lib/x86_64-linux-gnu/libthread_db.so.1\".\n\nBreakpoint 1, 0x000055cccd11c14c in main ()" },
      { cmd: "list", part: 0, out: "No symbol table is loaded.  Use the \"file\" command." },
      { cmd: "info locals", part: 0, out: "No symbol table info available." },
      { cmd: "next", part: 0, out: "Single stepping until exit from function main,\nwhich has no line number information.\n49\n0x00007f133623824a in ?? () from /lib/x86_64-linux-gnu/libc.so.6" },
      { cmd: "backtrace", part: 0, out: "#0  0x00007f133623824a in ?? () from /lib/x86_64-linux-gnu/libc.so.6\n#1  0x00007f1336238305 in __libc_start_main ()\n   from /lib/x86_64-linux-gnu/libc.so.6\n#2  0x000055cccd11c071 in _start ()" },
      { cmd: null, part: 1, out: "Reading symbols from ./d1_g..." },
      { cmd: "break main", part: 1, out: "Breakpoint 1 at 0x1150: file d1.c, line 8." },
      { cmd: "run", part: 1, out: "Starting program: /work/d1_g \nwarning: Error disabling address space randomization: Operation not permitted\n[Thread debugging using libthread_db enabled]\nUsing host libthread_db library \"/lib/x86_64-linux-gnu/libthread_db.so.1\".\n\nBreakpoint 1, main () at d1.c:8\n8\t    int s = square(7);" },
      { cmd: "list", part: 1, out: "3\tint square(int x) {\n4\t    return x * x;\n5\t}\n6\t\n7\tint main(void) {\n8\t    int s = square(7);\n9\t    printf(\"%d\\n\", s);\n10\t    return 0;\n11\t}" },
      { cmd: "info locals", part: 1, out: "s = 0" },
      { cmd: "next", part: 1, out: "9\t    printf(\"%d\\n\", s);" },
      { cmd: "backtrace", part: 1, out: "#0  main () at d1.c:9" },
    ],
  },
  basics: {
    files: {"g1.c": "#include <stdio.h>\n\nint scale(int x, int factor) {\n    int r = x * factor;\n    return r;\n}\n\nint main(void) {\n    int data[5] = {3, 1, 4, 1, 5};\n    int total = 0;\n    for (int i = 0; i < 5; i++) {\n        total += scale(data[i], 10);\n    }\n    printf(\"total = %d\\n\", total);\n    return 0;\n}\n"},
    parts: ["gcc -std=c17 -g -O0 -Wall -Wextra -o g1 g1.c; gdb -q ./g1"],
    steps: [
      { cmd: null, part: 0, out: "Reading symbols from ./g1..." },
      { cmd: "break scale", part: 0, out: "Breakpoint 1 at 0x1143: file g1.c, line 4." },
      { cmd: "run", part: 0, out: "Starting program: /work/g1 \nwarning: Error disabling address space randomization: Operation not permitted\n[Thread debugging using libthread_db enabled]\nUsing host libthread_db library \"/lib/x86_64-linux-gnu/libthread_db.so.1\".\n\nBreakpoint 1, scale (x=3, factor=10) at g1.c:4\n4\t    int r = x * factor;" },
      { cmd: "backtrace", part: 0, out: "#0  scale (x=3, factor=10) at g1.c:4\n#1  0x000055881b3be1a2 in main () at g1.c:12" },
      { cmd: "info args", part: 0, out: "x = 3\nfactor = 10" },
      { cmd: "next", part: 0, out: "5\t    return r;" },
      { cmd: "print r", part: 0, out: "$1 = 30" },
      { cmd: "finish", part: 0, out: "Run till exit from #0  scale (x=3, factor=10) at g1.c:5\n0x000055881b3be1a2 in main () at g1.c:12\n12\t        total += scale(data[i], 10);\nValue returned is $2 = 30" },
      { cmd: "watch total", part: 0, out: "Hardware watchpoint 2: total" },
      { cmd: "continue", part: 0, out: "Continuing.\n\nHardware watchpoint 2: total\n\nOld value = 0\nNew value = 30\nmain () at g1.c:11\n11\t    for (int i = 0; i < 5; i++) {" },
      { cmd: "continue", part: 0, out: "Continuing.\n\nBreakpoint 1, scale (x=1, factor=10) at g1.c:4\n4\t    int r = x * factor;" },
      { cmd: "info breakpoints", part: 0, out: "Num     Type           Disp Enb Address            What\n1       breakpoint     keep y   0x000055881b3be143 in scale at g1.c:4\n\tbreakpoint already hit 2 times\n2       hw watchpoint  keep y                      total\n\tbreakpoint already hit 1 time" },
      { cmd: "delete 1", part: 0, out: "" },
      { cmd: "up", part: 0, out: "#1  0x000055881b3be1a2 in main () at g1.c:12\n12\t        total += scale(data[i], 10);" },
      { cmd: "print data", part: 0, out: "$3 = {3, 1, 4, 1, 5}" },
      { cmd: "print data[2]@3", part: 0, out: "$4 = {4, 1, 5}" },
      { cmd: "print i", part: 0, out: "$5 = 1" },
      { cmd: "print/x total", part: 0, out: "$6 = 0x1e" },
      { cmd: "continue", part: 0, out: "Continuing.\n\nHardware watchpoint 2: total\n\nOld value = 30\nNew value = 40\nmain () at g1.c:11\n11\t    for (int i = 0; i < 5; i++) {" },
      { cmd: "delete", part: 0, out: "" },
      { cmd: "continue", part: 0, out: "Continuing.\ntotal = 140\n[Inferior 1 (process 32) exited normally]" },
    ],
  },
  regs: {
    files: {"g2.c": "#include <stdio.h>\n#include <stdint.h>\n\nuint32_t mix(uint32_t a, uint32_t b) {\n    uint32_t t = a ^ b;\n    return t + (a << 3);\n}\n\nint main(void) {\n    uint32_t key = 0x11223344;\n    char tag[8] = \"gdb!\";\n    uint32_t v = mix(key, 0xff);\n    printf(\"tag=%s v=0x%08x\\n\", tag, v);\n    return 0;\n}\n"},
    parts: ["gcc -std=c17 -g -O0 -Wall -Wextra -o g2 g2.c; gdb -q ./g2"],
    steps: [
      { cmd: null, part: 0, out: "Reading symbols from ./g2..." },
      { cmd: "set disassembly-flavor intel", part: 0, out: "" },
      { cmd: "break mix", part: 0, out: "Breakpoint 1 at 0x1143: file g2.c, line 5." },
      { cmd: "run", part: 0, out: "Starting program: /work/g2 \nwarning: Error disabling address space randomization: Operation not permitted\n[Thread debugging using libthread_db enabled]\nUsing host libthread_db library \"/lib/x86_64-linux-gnu/libthread_db.so.1\".\n\nBreakpoint 1, mix (a=287454020, b=255) at g2.c:5\n5\t    uint32_t t = a ^ b;" },
      { cmd: "info registers rdi rsi rip rsp rbp", part: 0, out: "rdi            0x11223344          287454020\nrsi            0xff                255\nrip            0x56412cffb143      0x56412cffb143 <mix+10>\nrsp            0x7ffe7424d950      0x7ffe7424d950\nrbp            0x7ffe7424d950      0x7ffe7424d950" },
      { cmd: "disassemble", part: 0, out: "Dump of assembler code for function mix:\n   0x000056412cffb139 <+0>:\tpush   rbp\n   0x000056412cffb13a <+1>:\tmov    rbp,rsp\n   0x000056412cffb13d <+4>:\tmov    DWORD PTR [rbp-0x14],edi\n   0x000056412cffb140 <+7>:\tmov    DWORD PTR [rbp-0x18],esi\n=> 0x000056412cffb143 <+10>:\tmov    eax,DWORD PTR [rbp-0x14]\n   0x000056412cffb146 <+13>:\txor    eax,DWORD PTR [rbp-0x18]\n   0x000056412cffb149 <+16>:\tmov    DWORD PTR [rbp-0x4],eax\n   0x000056412cffb14c <+19>:\tmov    eax,DWORD PTR [rbp-0x14]\n   0x000056412cffb14f <+22>:\tlea    edx,[rax*8+0x0]\n   0x000056412cffb156 <+29>:\tmov    eax,DWORD PTR [rbp-0x4]\n   0x000056412cffb159 <+32>:\tadd    eax,edx\n   0x000056412cffb15b <+34>:\tpop    rbp\n   0x000056412cffb15c <+35>:\tret\nEnd of assembler dump." },
      { cmd: "stepi", part: 0, out: "0x000056412cffb146\t5\t    uint32_t t = a ^ b;" },
      { cmd: "x/i $pc", part: 0, out: "=> 0x56412cffb146 <mix+13>:\txor    eax,DWORD PTR [rbp-0x18]" },
      { cmd: "nexti 4", part: 0, out: "6\t    return t + (a << 3);" },
      { cmd: "print/x $eax", part: 0, out: "$1 = 0x11223344" },
      { cmd: "print/x $edx", part: 0, out: "$2 = 0x89119a20" },
      { cmd: "info registers eflags", part: 0, out: "eflags         0x206               [ PF IF ]" },
      { cmd: "up", part: 0, out: "#1  0x000056412cffb183 in main () at g2.c:12\n12\t    uint32_t v = mix(key, 0xff);" },
      { cmd: "print &key", part: 0, out: "$3 = (uint32_t *) 0x7ffe7424d96c" },
      { cmd: "x/4xb &key", part: 0, out: "0x7ffe7424d96c:\t0x44\t0x33\t0x22\t0x11" },
      { cmd: "x/xw &key", part: 0, out: "0x7ffe7424d96c:\t0x11223344" },
      { cmd: "x/s tag", part: 0, out: "0x7ffe7424d960:\t\"gdb!\"" },
      { cmd: "x/8xb tag", part: 0, out: "0x7ffe7424d960:\t0x67\t0x64\t0x62\t0x21\t0x00\t0x00\t0x00\t0x00" },
      { cmd: "info frame", part: 0, out: "Stack level 1, frame at 0x7ffe7424d980:\n rip = 0x56412cffb183 in main (g2.c:12); saved rip = 0x7feea956624a\n caller of frame at 0x7ffe7424d960\n source language c.\n Arglist at 0x7ffe7424d970, args: \n Locals at 0x7ffe7424d970, Previous frame's sp is 0x7ffe7424d980\n Saved registers:\n  rbp at 0x7ffe7424d970, rip at 0x7ffe7424d978" },
      { cmd: "down", part: 0, out: "#0  mix (a=287454020, b=255) at g2.c:6\n6\t    return t + (a << 3);" },
      { cmd: "finish", part: 0, out: "Run till exit from #0  mix (a=287454020, b=255) at g2.c:6\n0x000056412cffb183 in main () at g2.c:12\n12\t    uint32_t v = mix(key, 0xff);\nValue returned is $4 = 2587086299" },
      { cmd: "print/x $rax", part: 0, out: "$5 = 0x9a33cddb" },
    ],
  },
  multifile: {
    files: {"main.c": "#include <stdio.h>\n#include \"stats.h\"\n\nint main(void) {\n    int t[5] = {21, 23, 22, 25, 24};\n    printf(\"max  = %d\\n\", max_of(t, 5));\n    printf(\"mean = %.2f\\n\", mean(t, 5));\n    return 0;\n}\n", "stats.c": "// stats.c -- note: it does NOT include \"stats.h\"\nint mean(const int *a, int n) {\n    int sum = 0;\n    for (int i = 0; i < n; i++)\n        sum += a[i];\n    return sum / n;\n}\n\nint max_of(const int *a, int n) {\n    int m = a[0];\n    for (int i = 1; i < n; i++)\n        if (a[i] > m)\n            m = a[i];\n    return m;\n}\n", "stats.h": "#ifndef STATS_H\n#define STATS_H\ndouble mean(const int *a, int n);\nint max_of(const int *a, int n);\n#endif\n"},
    parts: ["gcc -c main.c; gcc -c stats.c; gcc -o prog main.o stats.o (all with -std=c17 -g -O0 -Wall -Wextra); gdb -q ./prog"],
    steps: [
      { cmd: null, part: 0, out: "Reading symbols from ./prog..." },
      { cmd: "info line mean", part: 0, out: "Line 2 of \"stats.c\" starts at address 0x11c1 <mean>\n   and ends at 0x11cc <mean+11>." },
      { cmd: "break stats.c:12", part: 0, out: "Breakpoint 1 at 0x1227: file stats.c, line 12." },
      { cmd: "break mean", part: 0, out: "Breakpoint 2 at 0x11cc: file stats.c, line 3." },
      { cmd: "run", part: 0, out: "Starting program: /work/mf/prog \nwarning: Error disabling address space randomization: Operation not permitted\n[Thread debugging using libthread_db enabled]\nUsing host libthread_db library \"/lib/x86_64-linux-gnu/libthread_db.so.1\".\n\nBreakpoint 1, max_of (a=0x7fffda4365e0, n=5) at stats.c:12\n12\t        if (a[i] > m)" },
      { cmd: "backtrace", part: 0, out: "#0  max_of (a=0x7fffda4365e0, n=5) at stats.c:12\n#1  0x000055afe324d175 in main () at main.c:6" },
      { cmd: "info source", part: 0, out: "Current source file is stats.c\nCompilation directory is /work/mf\nLocated in /work/mf/stats.c\nContains 15 lines.\nSource language is c.\nProducer is GNU C17 12.2.0 -mtune=generic -march=x86-64 -g -O0 -std=c17 -fasynchronous-unwind-tables.\nCompiled with DWARF 5 debugging format.\nDoes not include preprocessor macro info." },
      { cmd: "print i", part: 0, out: "$1 = 1" },
      { cmd: "print m", part: 0, out: "$2 = 21" },
      { cmd: "print a[i]", part: 0, out: "$3 = 23" },
      { cmd: "delete 1", part: 0, out: "" },
      { cmd: "continue", part: 0, out: "Continuing.\nmax  = 25\n\nBreakpoint 2, mean (a=0x7fffda4365e0, n=5) at stats.c:3\n3\t    int sum = 0;" },
      { cmd: "backtrace", part: 0, out: "#0  mean (a=0x7fffda4365e0, n=5) at stats.c:3\n#1  0x000055afe324d19c in main () at main.c:7" },
      { cmd: "finish", part: 0, out: "Run till exit from #0  mean (a=0x7fffda4365e0, n=5) at stats.c:3\n0x000055afe324d19c in main () at main.c:7\n7\t    printf(\"mean = %.2f\\n\", mean(t, 5));\nValue returned is $4 = 23" },
      { cmd: "print $rax", part: 0, out: "$5 = 23" },
      { cmd: "print $xmm0.v2_double[0]", part: 0, out: "$6 = 4.6548139143075955e-310" },
      { cmd: "ptype mean", part: 0, out: "type = int (const int *, int)" },
      { cmd: "continue", part: 0, out: "Continuing.\nmean = 0.00\n[Inferior 1 (process 32) exited normally]" },
    ],
  },
};

export const CORE_SRC = "#include <stdio.h>\n#include <string.h>\n\nstruct user { const char *name; int age; };\n\n// the table ends with a sentinel entry whose name is NULL\nstatic struct user users[] = { {\"ana\", 31}, {\"bo\", 27}, {NULL, 0} };\n\nstruct user *find(const char *name) {\n    for (size_t i = 0; i < sizeof users / sizeof users[0]; i++)\n        if (strcmp(users[i].name, name) == 0)\n            return &users[i];\n    return NULL;\n}\n\nint age_of(const char *name) {\n    struct user *u = find(name);\n    return u ? u->age : -1;\n}\n\nint main(void) {\n    const char *names[] = {\"ana\", \"bo\", \"cy\"};\n    for (int i = 0; i < 3; i++)\n        printf(\"%s is %d\\n\", names[i], age_of(names[i]));\n    return 0;\n}\n";
export const CORE_FILE_CMD = "core.users: ELF 64-bit LSB core file, x86-64, version 1 (SYSV), SVR4-style, from './users', real uid: 1002, effective uid: 1002, real gid: 1002, effective gid: 1002, execfn: './users', platform: 'x86_64'";
export const CORE_RUN = "$ bash -c 'ulimit -c unlimited; ./users; echo \"exit status: $?\"'\nbash: line 1: 4161672 Segmentation fault      (core dumped) ./users\nexit status: 139";
export const CORE_KERNEL_LINE = "kernel: users[4161672]: segfault at 0 ip 00007fbb66593a6b sp 00007ffc00844a88 error 4 in libc.so.6[193a6b,7fbb66428000+188000] likely on CPU 8 (core 0, socket 8)";
export const CORE_INFO_SYMBOL = "$ gdb -q -batch -ex 'info symbol 0x193a6b' /lib/x86_64-linux-gnu/libc.so.6\n__strcmp_avx2_rtm + 27 in section .text of /usr/lib/x86_64-linux-gnu/libc.so.6";
export const CORE_SESSION: CapStep[] = [
  { cmd: null, part: 0, out: "Reading symbols from ./users...\n[New LWP 4161672]\n[Thread debugging using libthread_db enabled]\nUsing host libthread_db library \"/lib/x86_64-linux-gnu/libthread_db.so.1\".\nCore was generated by `./users'.\nProgram terminated with signal SIGSEGV, Segmentation fault.\n#0  __strcmp_avx2_rtm () at ../sysdeps/x86_64/multiarch/strcmp-avx2.S:283\n\nwarning: 283\t../sysdeps/x86_64/multiarch/strcmp-avx2.S: No such file or directory" },
  { cmd: "backtrace", part: 0, out: "#0  __strcmp_avx2_rtm () at ../sysdeps/x86_64/multiarch/strcmp-avx2.S:283\n#1  0x000055705e43f1c8 in find (name=0x55705e44000b \"cy\") at users.c:11\n#2  0x000055705e43f212 in age_of (name=0x55705e44000b \"cy\") at users.c:17\n#3  0x000055705e43f284 in main () at users.c:24" },
  { cmd: "info registers rdi rsi rip", part: 0, out: "rdi            0x0                 0\nrsi            0x55705e44000b      93941106212875\nrip            0x7fbb66593a6b      0x7fbb66593a6b <__strcmp_avx2_rtm+27>" },
  { cmd: "x/i $pc", part: 0, out: "=> 0x7fbb66593a6b <__strcmp_avx2_rtm+27>:\tvmovdqu (%rdi),%ymm0" },
  { cmd: "frame 1", part: 0, out: "#1  0x000055705e43f1c8 in find (name=0x55705e44000b \"cy\") at users.c:11\n11\t        if (strcmp(users[i].name, name) == 0)" },
  { cmd: "info locals", part: 0, out: "i = 2" },
  { cmd: "print users[i]", part: 0, out: "$1 = {name = 0x0, age = 0}" },
  { cmd: "print users", part: 0, out: "$2 = {{name = 0x55705e440004 \"ana\", age = 31}, {name = 0x55705e440008 \"bo\", \n    age = 27}, {name = 0x0, age = 0}}" },
  { cmd: "frame 2", part: 0, out: "#2  0x000055705e43f212 in age_of (name=0x55705e44000b \"cy\") at users.c:17\n17\t    struct user *u = find(name);" },
  { cmd: "info locals", part: 0, out: "u = 0x55705e442030 <users+16>" },
  { cmd: "frame 3", part: 0, out: "#3  0x000055705e43f284 in main () at users.c:24\n24\t        printf(\"%s is %d\\n\", names[i], age_of(names[i]));" },
  { cmd: "info locals", part: 0, out: "i = 2\nnames = {0x55705e440004 \"ana\", 0x55705e440008 \"bo\", 0x55705e44000b \"cy\"}" },
];

export const REPORTS: Record<string, { file: string; src: string; text: string }> = {
  asan: { file: "prog.c", src: "#include <stdio.h>\n#include <stdlib.h>\n\nint main(void) {\n    int n = 9;\n    int *sq = malloc(n * sizeof *sq);      // room for sq[0] .. sq[8]\n    if (sq == NULL) return 1;\n    for (int i = 0; i <= n; i++)           // bug: i == n writes sq[9]\n        sq[i] = i * i;\n    long sum = 0;\n    for (int i = 0; i < n; i++)\n        sum += sq[i];\n    printf(\"sum of squares 0..%d = %ld\\n\", n - 1, sum);\n    free(sq);\n    return 0;\n}\n", text: "=================================================================\n==12==ERROR: AddressSanitizer: heap-buffer-overflow on address 0x604000000034 at pc 0x555f08b5831f bp 0x7ffe3823a7c0 sp 0x7ffe3823a7b8\nWRITE of size 4 at 0x604000000034 thread T0\n    #0 0x555f08b5831e in main /work/prog.c:9\n    #1 0x7f022e735249  (/lib/x86_64-linux-gnu/libc.so.6+0x27249)\n    #2 0x7f022e735304 in __libc_start_main (/lib/x86_64-linux-gnu/libc.so.6+0x27304)\n    #3 0x555f08b58140 in _start (/work/prog_san+0x1140)\n\n0x604000000034 is located 0 bytes to the right of 36-byte region [0x604000000010,0x604000000034)\nallocated by thread T0 here:\n    #0 0x7f022efd99cf in __interceptor_malloc ../../../../src/libsanitizer/asan/asan_malloc_linux.cpp:69\n    #1 0x555f08b5822b in main /work/prog.c:6\n    #2 0x7f022e735249  (/lib/x86_64-linux-gnu/libc.so.6+0x27249)\n\nSUMMARY: AddressSanitizer: heap-buffer-overflow /work/prog.c:9 in main\nShadow bytes around the buggy address:\n  0x0c087fff7fb0: 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00\n  0x0c087fff7fc0: 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00\n  0x0c087fff7fd0: 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00\n  0x0c087fff7fe0: 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00\n  0x0c087fff7ff0: 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00\n=>0x0c087fff8000: fa fa 00 00 00 00[04]fa fa fa fa fa fa fa fa fa\n  0x0c087fff8010: fa fa fa fa fa fa fa fa fa fa fa fa fa fa fa fa\n  0x0c087fff8020: fa fa fa fa fa fa fa fa fa fa fa fa fa fa fa fa\n  0x0c087fff8030: fa fa fa fa fa fa fa fa fa fa fa fa fa fa fa fa\n  0x0c087fff8040: fa fa fa fa fa fa fa fa fa fa fa fa fa fa fa fa\n  0x0c087fff8050: fa fa fa fa fa fa fa fa fa fa fa fa fa fa fa fa\nShadow byte legend (one shadow byte represents 8 application bytes):\n  Addressable:           00\n  Partially addressable: 01 02 03 04 05 06 07 \n  Heap left redzone:       fa\n  Freed heap region:       fd\n  Stack left redzone:      f1\n  Stack mid redzone:       f2\n  Stack right redzone:     f3\n  Stack after return:      f5\n  Stack use after scope:   f8\n  Global redzone:          f9\n  Global init order:       f6\n  Poisoned by user:        f7\n  Container overflow:      fc\n  Array cookie:            ac\n  Intra object redzone:    bb\n  ASan internal:           fe\n  Left alloca redzone:     ca\n  Right alloca redzone:    cb\n==12==ABORTING" },
  ubsan: { file: "prog.c", src: "#include <stdio.h>\n#include <limits.h>\n\nint average(int a, int b) {\n    return (a + b) / 2;                 // a + b can overflow\n}\n\nint main(void) {\n    int big = INT_MAX - 1;\n    printf(\"average = %d\\n\", average(big, 10));\n    int bits = 32;\n    printf(\"1 << bits = %d\\n\", 1 << bits);   // shift by the full width\n    return 0;\n}\n", text: "prog.c:5:15: runtime error: signed integer overflow: 2147483646 + 10 cannot be represented in type 'int'\n    #0 0x55d1001871d0 in average /work/prog.c:5\n    #1 0x55d100187200 in main /work/prog.c:10\n    #2 0x7f6adbce9249  (/lib/x86_64-linux-gnu/libc.so.6+0x27249)\n    #3 0x7f6adbce9304 in __libc_start_main (/lib/x86_64-linux-gnu/libc.so.6+0x27304)\n    #4 0x55d1001870d0 in _start (/work/prog_san+0x10d0)\n\nprog.c:12:34: runtime error: shift exponent 32 is too large for 32-bit type 'int'\n    #0 0x55d100187262 in main /work/prog.c:12\n    #1 0x7f6adbce9249  (/lib/x86_64-linux-gnu/libc.so.6+0x27249)\n    #2 0x7f6adbce9304 in __libc_start_main (/lib/x86_64-linux-gnu/libc.so.6+0x27304)\n    #3 0x55d1001870d0 in _start (/work/prog_san+0x10d0)" },
  tsan: { file: "t1.c", src: "#define _GNU_SOURCE\n#include <pthread.h>\n#include <stdio.h>\n\nstatic long counter = 0;                // shared, no lock\n\nstatic void *work(void *arg) {\n    (void)arg;\n    for (int i = 0; i < 100000; i++)\n        counter++;                      // read-modify-write race\n    return NULL;\n}\n\nint main(void) {\n    pthread_t a, b;\n    pthread_create(&a, NULL, work, NULL);\n    pthread_create(&b, NULL, work, NULL);\n    pthread_join(a, NULL);\n    pthread_join(b, NULL);\n    printf(\"counter = %ld (expected 200000)\\n\", counter);\n    return 0;\n}\n", text: "==================\nWARNING: ThreadSanitizer: data race (pid=12)\n  Read of size 8 at 0x5567a0b81058 by thread T2:\n    #0 work /work/t1.c:10 (t1tsan+0x11d9)\n\n  Previous write of size 8 at 0x5567a0b81058 by thread T1:\n    #0 work /work/t1.c:10 (t1tsan+0x11f3)\n\n  Location is global 'counter' of size 8 at 0x5567a0b81058 (t1tsan+0x4058)\n\n  Thread T2 (tid=15, running) created by main thread at:\n    #0 pthread_create ../../../../src/libsanitizer/tsan/tsan_interceptors_posix.cpp:1001 (libtsan.so.2+0x5e686)\n    #1 main /work/t1.c:17 (t1tsan+0x1269)\n\n  Thread T1 (tid=14, finished) created by main thread at:\n    #0 pthread_create ../../../../src/libsanitizer/tsan/tsan_interceptors_posix.cpp:1001 (libtsan.so.2+0x5e686)\n    #1 main /work/t1.c:16 (t1tsan+0x124c)\n\nSUMMARY: ThreadSanitizer: data race /work/t1.c:10 in work\n==================\nThreadSanitizer: reported 1 warnings" },
  lsan: { file: "v1.c", src: "#include <ctype.h>\n#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n\n// returns a new upper-case copy of s; the caller must free() it\nchar *dup_upper(const char *s) {\n    size_t n = strlen(s);\n    char *p = malloc(n + 1);\n    if (p == NULL) exit(1);\n    for (size_t i = 0; i < n; i++)\n        p[i] = (char)toupper((unsigned char)s[i]);\n    p[n] = '\\0';\n    return p;\n}\n\nint main(void) {\n    char *a = dup_upper(\"leak\");    // never freed\n    char *b = dup_upper(\"ok\");\n    printf(\"%s %s\\n\", a, b);\n    free(b);\n    return 0;\n}\n", text: "=================================================================\n==18==ERROR: LeakSanitizer: detected memory leaks\n\nDirect leak of 5 byte(s) in 1 object(s) allocated from:\n    #0 0x7f1af52f99cf in __interceptor_malloc ../../../../src/libsanitizer/asan/asan_malloc_linux.cpp:69\n    #1 0x557d75251224 in dup_upper /work/v1.c:9\n    #2 0x557d75251351 in main /work/v1.c:18\n    #3 0x7f1af5087249  (/lib/x86_64-linux-gnu/libc.so.6+0x27249)\n\nSUMMARY: AddressSanitizer: 5 byte(s) leaked in 1 allocation(s)." },
};

export const GPROF_FLAT = "Flat profile:\n\nEach sample counts as 0.01 seconds.\n  %   cumulative   self              self     total           \n time   seconds   seconds    calls  ms/call  ms/call  name    \n 46.34      0.19     0.19        1   190.00   190.00  insertion_sort\n 29.27      0.31     0.12        1   120.00   120.00  checksum\n 12.20      0.36     0.05 25600000     0.00     0.00  next_rand\n 12.20      0.41     0.05        1    50.00   100.00  load_data\n  0.00      0.41     0.00        1     0.00     0.00  count_distinct\n  0.00      0.41     0.00        1     0.00   120.00  report";
export const GPROF_GRAPH = "\t\t\tCall graph\n\n\ngranularity: each sample hit covers 4 byte(s) for 2.44% of 0.41 seconds\n\nindex % time    self  children    called     name\n                                                 <spontaneous>\n[1]    100.0    0.00    0.41                 main [1]\n                0.19    0.00       1/1           insertion_sort [2]\n                0.00    0.12       1/1           report [4]\n                0.05    0.05       1/1           load_data [5]\n-----------------------------------------------\n                0.19    0.00       1/1           main [1]\n[2]     46.3    0.19    0.00       1         insertion_sort [2]\n-----------------------------------------------\n                0.12    0.00       1/1           report [4]\n[3]     29.3    0.12    0.00       1         checksum [3]\n-----------------------------------------------\n                0.00    0.12       1/1           main [1]\n[4]     29.3    0.00    0.12       1         report [4]\n                0.12    0.00       1/1           checksum [3]\n                0.00    0.00       1/1           count_distinct [7]\n-----------------------------------------------\n                0.05    0.05       1/1           main [1]\n[5]     24.4    0.05    0.05       1         load_data [5]\n                0.05    0.00 25600000/25600000     next_rand [6]\n-----------------------------------------------\n                0.05    0.00 25600000/25600000     load_data [5]\n[6]     12.2    0.05    0.00 25600000         next_rand [6]\n-----------------------------------------------\n                0.00    0.00       1/1           report [4]\n[7]      0.0    0.00    0.00       1         count_distinct [7]\n-----------------------------------------------";
export const PROFILE_SRC = "#include <stdio.h>\n\n// Workload size. The profile in the lesson used: gcc -O0 -g -pg -DN=16000 -DREPS=40\n#ifndef N\n#define N 600\n#endif\n#ifndef REPS\n#define REPS 1\n#endif\n\nstatic unsigned data[N];\n\nstatic unsigned next_rand(unsigned *s) {          // small LCG: deterministic data\n    *s = *s * 1103515245u + 12345u;\n    return *s >> 8;\n}\n\nstatic void load_data(void) {\n    unsigned s = 1;\n    for (int r = 0; r < 40 * REPS; r++)            // regenerate several times: some work\n        for (int i = 0; i < N; i++)\n            data[i] = next_rand(&s) % 100000;\n}\n\nstatic void insertion_sort(unsigned *a, int n) {   // O(n^2)\n    for (int i = 1; i < n; i++) {\n        unsigned v = a[i];\n        int j = i - 1;\n        while (j >= 0 && a[j] > v) { a[j + 1] = a[j]; j--; }\n        a[j + 1] = v;\n    }\n}\n\nstatic unsigned checksum(const unsigned *a, int n) {\n    unsigned h = 2166136261u;\n    for (int r = 0; r < 60 * REPS; r++)\n        for (int i = 0; i < n; i++)\n            h = (h ^ a[i]) * 16777619u;            // FNV-1a style mixing\n    return h;\n}\n\nstatic int count_distinct(const unsigned *a, int n) {   // a is sorted\n    int c = n > 0;\n    for (int i = 1; i < n; i++)\n        c += a[i] != a[i - 1];\n    return c;\n}\n\nstatic void report(void) {\n    printf(\"checksum = %u\\n\", checksum(data, N));\n    printf(\"distinct = %d\\n\", count_distinct(data, N));\n}\n\nint main(void) {\n    load_data();\n    insertion_sort(data, N);\n    report();\n    printf(\"min = %u, max = %u\\n\", data[0], data[N - 1]);\n    return 0;\n}\n";
