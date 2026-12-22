import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 4, status: 'ready' });
const C = String.raw;

// m4-start in three parts: where execution begins, what glibc sets up, and how main is called and left.
// Tool output was captured with gcc 13.3 (Ubuntu 24.04), glibc 2.39, binutils 2.42 and gdb 15.1 on x86-64.
// All three programs need real gcc (getauxval, constructor/destructor attributes, atexit); they print only
// yes/no answers and fixed text, so the output is the same here and in the gcc 12 / glibc 2.36 sandbox.
export const m4StartParts: Lesson[] = [
  L({
    id: 'm4-start.1', title: 'Entry point',
    summary: 'The kernel starts a C program at the ELF entry point, which is _start, not main.',
    prerequisites: ['m4-elfsec', 'm4-gotplt', 'm3-callstack'],
    intro: [
      "`main` is not the first code that runs in a C program. To run a program, the shell calls `execve`. The kernel loads the ELF file and starts the CPU at the **entry point**, an address recorded in the ELF header. `readelf -h` prints it as \"Entry point address\".",
      "**In a C program built with gcc, the entry point is _start, not main.** You never write **_start**. gcc links a small object file, **Scrt1.o**, into every program, and _start lives there. It is part of the **C runtime (CRT)**: the start-up and shut-down code wrapped around your own code, like the opening and closing acts around the main show.",
      "In a dynamically linked program the kernel first starts the dynamic loader (`ld-linux-x86-64.so.2`, from m4-gotplt). The loader maps libc, fills the GOT, then jumps to the program's entry point. Either way, the program's own first instruction is the first instruction of _start.",
      "_start does very little. It picks up the arguments the kernel left on the stack and calls glibc's `__libc_start_main`, handing it the address of `main`. The kernel also tells the process its entry point; the glibc function **getauxval** reads it back, which is how the program below checks. Later parts follow what happens inside that call.",
    ],
    terms: [
      { term: 'Entry point', meaning: 'The address in the ELF header where the program starts executing (e_entry; readelf -h shows it).' },
      { term: '_start', meaning: 'The entry-point function of a C program on Linux. Comes from Scrt1.o and calls __libc_start_main.' },
      { term: 'C runtime (CRT)', meaning: 'Start-up and shut-down object files gcc links into every program: Scrt1.o, crti.o, crtbeginS.o, crtendS.o, crtn.o.' },
      { term: 'Scrt1.o', meaning: 'The CRT file that defines _start for position-independent executables (crt1.o for non-PIE ones).' },
      { term: 'getauxval', meaning: 'glibc function returning one of the values the kernel passed to the process at start-up. AT_ENTRY is the entry-point address.' },
    ],
    program: {
      realOnly: true,
      note: 'The kernel tells every new process where its entry point is; getauxval(AT_ENTRY) returns that address. The program compares it with the address of _start and with the address of main. Both lines print yes/no, so the output is the same on every run even though the addresses themselves change (the executable is loaded at a random base).',
      code: C`#include <stdio.h>
#include <stdint.h>
#include <sys/auxv.h>

extern void _start(void);           // defined in Scrt1.o, linked in by gcc

int main(void) {
    uintptr_t entry = getauxval(AT_ENTRY);  // the entry point the kernel used
    uintptr_t start = (uintptr_t)_start;
    uintptr_t m = (uintptr_t)main;
    printf("entry point is _start: %s\n", entry == start ? "yes" : "no");
    printf("entry point is main:   %s\n", entry == m ? "yes" : "no");
    return 0;
}
`,
    },
    internals: [
      "**Link.** `gcc -v` shows the objects the linker receives around your own .o file: `Scrt1.o`, `crti.o`, `crtbeginS.o`, then your code and the libraries, then `crtendS.o` and `crtn.o`. A link without a `main` fails inside Scrt1.o, because _start refers to main.",
      "**Record.** The program above, built here with gcc 13.3 (glibc 2.39): `readelf -h` prints `Entry point address: 0x1080`, and `nm` lists `0000000000001080 T _start` and `0000000000001169 T main`. The entry point is _start's address. These are link-time addresses: a PIE is loaded at a random base, which is added to all of them.",
      "**Start.** `objdump -d -M intel` shows the whole of _start: `endbr64` · `xor ebp,ebp` · `mov r9,rdx` · `pop rsi` · `mov rdx,rsp` · `and rsp,0xfffffffffffffff0` · `push rax` · `push rsp` · `xor r8d,r8d` · `xor ecx,ecx` · `lea rdi,[rip+0xca] # 1169 <main>` · `call QWORD PTR [rip+0x2f33] # 3fd8 <__libc_start_main@GLIBC_2.34>` · `hlt`.",
      "**Hand off.** _start clears rbp to mark the outermost stack frame, takes argc (`pop rsi`) and argv (`mov rdx,rsp`) from the stack, aligns rsp to 16 bytes, loads main's address into rdi and calls __libc_start_main through the GOT. The `hlt` is never reached: __libc_start_main does not return.",
    ],
    experiments: [
      'Example 1: `readelf -h p1 | grep Entry` printed `Entry point address: 0x1080`, and `nm p1` showed `0000000000001080 T _start` and `0000000000001169 T main`. The ELF header points at _start. main is somewhere else.',
      'Example 2: in `objdump -d -M intel p1`, the line `lea rdi,[rip+0xca] # 1169 <main>` inside _start loads main\'s address into rdi, the first argument register. The next line calls `__libc_start_main`. _start never calls main itself: it hands main\'s address to glibc.',
      'Example 3: `gcc -v hello.c` lists the start-up objects passed to the linker: `Scrt1.o crti.o crtbeginS.o` before your object file and `crtendS.o crtn.o` after it. Every C program gets them, though you never name them.',
    ],
    debug: {
      brief: 'This program does not compile: the link step fails. Read the linker\'s message and explain which file is complaining.',
      code: C`#include <stdio.h>

int Main(void) {
    printf("hello\n");
    return 0;
}
`,
      hint: 'C is case-sensitive. Which object file refers to main, and why?',
      rootCause: 'The function is called Main, so the program has no main. gcc 13.3 reports: `Scrt1.o: in function \'_start\': (.text+0x1b): undefined reference to \'main\'` and `collect2: error: ld returned 1 exit status`. The reference comes from _start in Scrt1.o, which needs main\'s address to pass to __libc_start_main.',
      fix: 'Rename the function to main: int main(void).',
    },
    quiz: [
      { q: 'On x86-64 Linux with gcc and glibc, where does execution of a normal C program begin?', options: ['_start', 'main', '__libc_start_main', 'The first function in the source file'], answer: 0, explain: 'The ELF header\'s entry point is the address of _start; main is called later.' },
      { q: 'Where does _start come from?', options: ['Scrt1.o, which gcc links in automatically', 'Your own source file', 'The kernel, which writes it into memory', 'printf\'s library, libc.so.6'], answer: 0, explain: 'gcc adds the C runtime objects to every link; Scrt1.o defines _start.' },
      { q: '`readelf -h` shows Entry point address 0x1080. `nm` shows `1080 T _start` and `1169 T main`. Which code runs first?', options: ['The code at 0x1080, _start', 'The code at 0x1169, main', 'Both at once', 'Neither: the entry point is unused'], answer: 0, explain: 'The kernel (or the dynamic loader) jumps to the entry point, which here is _start.' },
      { q: 'What does _start pass to __libc_start_main in rdi?', options: ['The address of main', 'argc', 'The exit status', 'The address of _start'], answer: 0, explain: '`lea rdi,[rip+0xca] # 1169 <main>`: the first argument is main\'s address. argc goes in rsi.' },
    ],
    practical: { task: 'Build any C program and run readelf -h on it. Which function\'s address is the "Entry point address"?', accept: ['_start', 'start'], hint: 'Compare the address with the output of nm.', explain: 'The entry point is _start, from Scrt1.o.' },
  }),

  L({
    id: 'm4-start.2', title: 'Runtime startup',
    summary: 'Before main, glibc picks up argc, argv and the environment from the stack and runs the constructors.',
    prerequisites: ['m4-start.1'],
    intro: [
      "The kernel starts a program with a packed suitcase on the new stack. First `argc`. Then the argv pointers, ending with a NULL pointer. Then the environment strings, envp, also ending with NULL. Together these are **argv / envp**. Last comes the **auxiliary vector (auxv)**: key/value pairs such as `AT_ENTRY` (the entry point), `AT_PHDR` (where the program headers are) and `AT_PAGESZ` (4096 here).",
      "_start passes argc and argv to **__libc_start_main**. That glibc function finishes setting up the C library (stdio, the environment, thread-local storage and so on). Then it runs the **constructors**: functions listed in the **.init_array** section. In GNU C you can mark your own function as a **constructor** with `__attribute__((constructor))`.",
      "Global variables need no code at all. The kernel maps `.data` straight from the file, so an initialised global already holds its value. It maps zero-filled pages for `.bss`, so a global without an initialiser starts at 0. **By the time main runs, arguments, library, constructors and globals are all ready.**",
    ],
    terms: [
      { term: '__libc_start_main', meaning: 'The glibc function _start calls. Initialises the library, runs the constructors, then arranges the call to main.' },
      { term: 'argv / envp', meaning: 'Arrays of string pointers for the command-line arguments and the environment ("NAME=value"). Each ends with a NULL pointer.' },
      { term: 'Auxiliary vector (auxv)', meaning: 'Key/value pairs the kernel places after envp on the initial stack: AT_ENTRY, AT_PHDR, AT_BASE, AT_PAGESZ, AT_RANDOM ...' },
      { term: 'Constructor', meaning: 'A function run before main, listed in .init_array. __attribute__((constructor)) is a GNU C extension that gcc accepts even with -std=c17.' },
      { term: '.init_array', meaning: 'A section holding function pointers that the start-up code calls, in order, before main.' },
    ],
    program: {
      realOnly: true,
      note: 'setup is a constructor: it runs before main and sets ready to 1, so main sees ready=1. Line 3 checks two things the kernel guarantees about argv. Line 4 shows the globals already in place: one loaded from .data, one zero from .bss. Compiled with -std=c17 -Wall -Wextra -Wpedantic -Wformat=2 there are no warnings: gcc accepts the attribute in strict mode.',
      code: C`#include <stdio.h>

static int ready = 0;               // set by the constructor
static int initialised_global = 5;  // .data: its value comes from the file
static int zero_global;             // .bss: starts as zero

__attribute__((constructor))
static void setup(void) {
    ready = 1;
    puts("1. constructor runs before main");
}

int main(int argc, char **argv) {
    printf("2. main starts: ready=%d\n", ready);
    printf("3. argv[argc] is NULL: %s, argc >= 1: %s\n",
           argv[argc] == NULL ? "yes" : "no", argc >= 1 ? "yes" : "no");
    printf("4. globals: initialised_global=%d zero_global=%d\n",
           initialised_global, zero_global);
    return 0;
}
`,
    },
    internals: [
      "**Stack.** `info auxv` in gdb lists the auxiliary vector the kernel left, for example `AT_PAGESZ System page size 4096`, `AT_PHDR Program headers for program 0x555555554040`, `AT_BASE Base address of interpreter 0x7ffff7fc5000`, `AT_ENTRY Entry point of program 0x555555555080`, `AT_RANDOM Address of 16 random bytes`. The loader uses AT_PHDR and AT_ENTRY. glibc uses AT_RANDOM for the stack-protector canary.",
      "**Globals.** `readelf -S` lists `.data` as PROGBITS (bytes stored in the file) and `.bss` as NOBITS (no bytes in the file: the kernel provides zero pages).",
      "**Constructors.** `objdump -s -j .init_array p2` shows two 8-byte entries, `0x1160` and `0x1169`. `nm` names them `frame_dummy` (added by crtbeginS.o) and `setup`.",
      "**Call.** A gdb 15.1 breakpoint in the constructor (glibc 2.39) shows who calls it: `#0 setup () at p2.c:9` · `#1 call_init (...) at ../csu/libc-start.c:145` · `#2 __libc_start_main_impl (main=0x55555555518d <main>, argc=1, ...) at ../csu/libc-start.c:347` · `#3 _start ()`. The constructor runs inside __libc_start_main (named __libc_start_main_impl in glibc's source), before main has been called.",
      "**Bare metal.** On microcontrollers there is no kernel or loader. The start-up code itself copies .data from flash to RAM and clears .bss before calling main.",
    ],
    experiments: [
      'Example 1: in gdb, `break setup`, `run`, `bt` printed `call_init (...) at ../csu/libc-start.c:145` under setup and `__libc_start_main_impl` under that. glibc\'s start-up code calls the constructor. main is not in the backtrace yet.',
      'Example 2: run the program as `./p2 red blue`. Now argc is 3: argv[0] is "./p2", argv[1] is "red", argv[2] is "blue", and argv[3] is NULL. The kernel put these pointers on the stack and _start passed them on. Line 3 still prints yes, yes.',
      'Example 3: `readelf -SW p2` showed `.init_array INIT_ARRAY ... 000010` (16 bytes: two function pointers, frame_dummy and setup) and `.bss NOBITS`. Remove `__attribute__((constructor))` and setup leaves .init_array. gcc then warns that the static function setup is unused, and main prints ready=0.',
    ],
    debug: {
      brief: 'A tool prints the length of its first argument with `strlen(argv[1])`. Run as `./tool bob` it prints `argc = 2` and `name length: 3`. Run as plain `./tool` it prints `argc = 1` and then the shell reports `Segmentation fault (core dumped)` (exit status 139). Why?',
      hint: 'What does the kernel put in argv[argc]?',
      rootCause: 'With no arguments argc is 1, so argv[1] is argv[argc], the NULL pointer that ends the array. strlen(NULL) reads address 0, which is undefined behaviour; on Linux it crashes with SIGSEGV. The start-up code passes argv exactly as the kernel built it: there are no empty strings for missing arguments.',
      fix: 'Check argc first: if (argc < 2) { fprintf(stderr, "usage: tool NAME\\n"); return 1; }',
    },
    quiz: [
      { q: 'In which order does this happen when a program with a constructor starts?', options: ['_start, __libc_start_main, constructor, main', 'main, constructor, _start', '_start, main, constructor', 'constructor, _start, main'], answer: 0, explain: '_start calls __libc_start_main, which runs the .init_array functions and only then calls main.' },
      { q: 'A program is run with two arguments: `./p a b`. What is argv[3]?', options: ['A null pointer', '"b"', 'An empty string ""', 'Indeterminate'], answer: 0, explain: 'argc is 3, and argv[argc] is always a null pointer.' },
      { q: 'A global `static int n;` has no initialiser. What is its value when main starts?', options: ['0', 'Indeterminate', '1', 'Whatever the constructor last stored, or else indeterminate'], answer: 0, explain: 'Objects with static storage duration and no initialiser start at zero; on Linux they live in .bss, which the kernel maps as zero pages.' },
      { q: 'Which section lists the functions run before main?', options: ['.init_array', '.fini_array', '.bss', '.rodata'], answer: 0, explain: '.init_array holds constructor pointers; .fini_array holds destructor pointers, run at exit.' },
    ],
    practical: { task: 'Run the program. What number does line 2 print after ready=?', accept: ['1', 'ready=1'], hint: 'Which function runs before main, and what does it store?', explain: 'The constructor setup runs first and stores 1 in ready.' },
  }),

  L({
    id: 'm4-start.3', title: 'Call main',
    summary: 'glibc calls main and passes its return value to exit, which runs the exit handlers and destructors and ends the process.',
    prerequisites: ['m4-start.2'],
    intro: [
      "In glibc 2.34 and later, __libc_start_main calls main through a small helper, **__libc_start_call_main**. It does the same as `exit(main(argc, argv, envp))`. **main's return value becomes the argument of exit.** That is why `return 0;` in main and `exit(0);` end a program the same way.",
      "exit does the clean-up, like closing a shop for the night. It runs the functions registered with **atexit**, last registered first. Then it runs the **destructors**: functions in `.fini_array`, marked `__attribute__((destructor))` in GNU C. It flushes and closes the stdio streams, and finally makes the `exit_group` system call. The status you passed becomes the process's **exit status**, which the shell shows as `$?`.",
      "Think **exit vs _exit**. `_exit` (from `<unistd.h>`) skips all of that clean-up and makes the system call at once. No handlers, no destructors, no stdio flush, so text still waiting in printf's buffer is lost.",
    ],
    terms: [
      { term: '__libc_start_call_main', meaning: 'glibc (2.34 and later) helper that calls main, then calls exit with main\'s return value.' },
      { term: 'atexit', meaning: 'Registers a function for exit() to call. Handlers run in reverse order of registration.' },
      { term: 'Destructor', meaning: 'A function listed in .fini_array, run during exit. __attribute__((destructor)) in GNU C.' },
      { term: 'Exit status', meaning: 'The number passed to exit or returned from main. The shell shows it as $?. Only its low 8 bits are kept.' },
      { term: 'exit vs _exit', meaning: 'exit runs handlers and destructors and flushes stdio, then ends the process. _exit ends the process immediately.' },
    ],
    program: {
      realOnly: true,
      note: 'main registers two handlers and returns. The runtime passes the 0 to exit, which calls the handler registered second first, then the other one, then the destructor. The numbers in the output show the real order of calls.',
      code: C`#include <stdio.h>
#include <stdlib.h>

static void first_registered(void)  { puts("4. handler registered first runs last"); }
static void second_registered(void) { puts("3. handler registered second runs first"); }

__attribute__((destructor))
static void goodbye(void) { puts("5. destructor runs after the handlers"); }

int main(void) {
    atexit(first_registered);
    atexit(second_registered);
    puts("1. main runs");
    puts("2. main returns 0; the runtime calls exit(0)");
    return 0;
}
`,
    },
    internals: [
      "**Call.** gdb 15.1 with glibc 2.39, `set backtrace past-main on`, breakpoint in main: `#0 main () at p3.c:11` · `#1 __libc_start_call_main (main=main@entry=0x5555555551b7 <main>, argc=argc@entry=1, ...) at ../sysdeps/nptl/libc_start_call_main.h:58` · `#2 __libc_start_main_impl (...) at ../csu/libc-start.c:360` · `#3 _start ()`. The full path is _start → __libc_start_main → __libc_start_call_main → main.",
      "**Exit.** A breakpoint in first_registered shows the way out: `#1 __run_exit_handlers (status=0, ...) at ./stdlib/exit.c:108` · `#2 __GI_exit (...) at ./stdlib/exit.c:138` · `#3 __libc_start_call_main (...) at ../sysdeps/nptl/libc_start_call_main.h:74`. Line 74 is the exit call right after main returned.",
      "**Destruct.** In goodbye the backtrace is `_dl_call_fini` · `_dl_fini` · `__run_exit_handlers`. The dynamic loader's own clean-up function, registered during start-up before main ran, calls the .fini_array destructors. Handlers run newest first, so main's handlers, registered later, run before it.",
      "**Versions.** Before glibc 2.34, __libc_start_main called main itself. The sandbox that records the program uses glibc 2.36, this machine 2.39. Both have __libc_start_call_main.",
    ],
    experiments: [
      'Example 1: change `return 0;` to `return 7;`, run it, then type `echo $?`. The shell prints 7: main\'s return value went to exit(7), and exit made it the process\'s exit status. The handlers and the destructor still run.',
      'Example 2: `atexit(a); atexit(b); atexit(c);` then a return from main runs c, then b, then a. exit treats the handlers as a stack: the last one registered is called first.',
      'Example 3: `printf("result: 42");` with no newline, then `return 0;`. The text appears, because exit flushes stdout. Replace the return with `_exit(0);` (include `<unistd.h>`) and nothing is printed, in a terminal or through a pipe. The bytes were still in stdio\'s buffer when the process ended.',
    ],
    debug: {
      brief: 'A tool ends with `printf("result: 42");` (no newline) followed by `_exit(0);`. Run in a terminal or piped into another program, it prints nothing at all, and its exit status is 0. Where did the output go?',
      hint: 'printf does not write to the file descriptor at once. Who flushes stdio\'s buffer, and does _exit call it?',
      rootCause: 'printf stores the text in stdout\'s buffer: line-buffered on a terminal, fully buffered in a pipe, and with no newline neither mode writes it yet. Normally exit flushes the buffer. _exit makes the exit_group system call immediately, skipping atexit handlers, destructors and the flush, so the buffered bytes are lost.',
      fix: 'Return from main or call exit(0), or call fflush(stdout) before _exit. _exit is meant for a child process after fork, where flushing the copied buffers would print the parent\'s output twice.',
    },
    quiz: [
      { q: 'main ends with `return 3;`. What does `echo $?` print right after the program runs?', options: ['3', '0', '1', 'Nothing: the value is discarded'], answer: 0, explain: '__libc_start_call_main passes main\'s return value to exit, and it becomes the exit status.' },
      { q: 'A program calls atexit(a) and then atexit(b), and main returns. In which order do the handlers run?', options: ['b, then a', 'a, then b', 'Only b', 'Neither: return does not call exit'], answer: 0, explain: 'C requires exit handlers to run in reverse order of registration, and returning from main calls exit.' },
      { q: 'Which of these does _exit(0) do?', options: ['Ends the process with status 0 at once', 'Flushes stdout, then ends the process', 'Runs the atexit handlers, then ends the process', 'Runs the destructors, then ends the process'], answer: 0, explain: '_exit skips handlers, destructors and the stdio flush.' },
      { q: 'On x86-64 Linux with glibc 2.39, which function calls main?', options: ['__libc_start_call_main', '_start', 'exit', 'The kernel'], answer: 0, explain: 'gdb shows frame #1 under main as __libc_start_call_main, called from __libc_start_main_impl, called from _start.' },
    ],
    practical: { task: 'Run the program. Which handler\'s message is printed first: first_registered or second_registered?', accept: ['second_registered', 'second'], hint: 'exit calls the handlers in reverse order of registration.', explain: 'second_registered was registered last, so exit calls it first.' },
  }),
];
