import { Lesson } from '../../lib/lesson-types';

const C = String.raw;

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 4, status: 'ready' });

// m4-tools split into seven parts, one tool each. Each part has one small C program (run it in the
// simulator); the tool output in the text is real output from gcc 13.3, binutils 2.42 and file 5.45 on
// x86-64 Ubuntu 24.04 (glibc 2.39), run on exactly that program. Addresses and BuildIDs differ elsewhere.
export const parts: Lesson[] = [
  L({
    id: 'm4-tools.1', title: 'Stop GCC by stage',
    summary: "gcc -E, -S and -c stop the build after preprocessing, compiling or assembling, so you can look at each stage's output.",
    prerequisites: ['m4-compile', 'm4-objfile', 'm4-elfsec'],
    intro: [
      "This lab takes small programs through the build by hand and looks inside the results with the standard tools. First, the build itself. A plain `gcc hello.c -o hello` runs four stages and keeps only the last result. Three options stop it early, like getting off a train at an earlier station.",
      "**-E** stops after preprocessing and writes preprocessed C (by convention a **.i** file). **-S** stops after compiling and writes assembly (**.s**). **-c** stops after assembling and writes an object file (**.o**). Linking the object, `gcc hello.o -o hello`, gives the executable.",
      "**Each option names the stage gcc stops after.** The output of each stage is the input of the next, so you can hand gcc a .i, a .s or a .o and it carries on from there. To keep every intermediate file from one full build, use **-save-temps**.",
    ],
    terms: [
      { term: '-E', meaning: 'Stop after preprocessing. Output is preprocessed C (.i); without -o it goes to the terminal.' },
      { term: '-S', meaning: 'Stop after compiling. Output is assembly (.s).' },
      { term: '-c', meaning: 'Stop after assembling. Output is an object file (.o), not yet linked.' },
      { term: '-save-temps', meaning: 'Run the whole build but keep every intermediate file (.i, .s, .o).' },
    ],
    lab: { id: 'pipeline', caption: 'The whole journey of hello.c, with the real output of each stage from gcc 13.3 and binutils 2.42. Stop the build at each stage and compare with the examples below.' },
    program: {
      note: 'This is hello.c, the file taken through each stage in the examples. Run it here; the examples show what gcc -E, -S and -c produce from it on x86-64 Ubuntu 24.04 with gcc 13.3. Watch for START: it is in the source, but it is gone after preprocessing.',
      code: C`#include <stdio.h>

#define START 13

int main(void) {
    int n = START;
    n = n + 5;
    printf("n = %d\n", n);
    return 0;
}
`,
    },
    internals: [
      "**Drive.** gcc is a **driver**: it runs other programs. On this machine it runs cc1 (preprocess and compile), as (assemble) and collect2/ld (link). -E, -S and -c tell the driver which of these to skip. `gcc -save-temps hello.c -o h2` runs everything and keeps h2-hello.i, h2-hello.s and h2-hello.o.",
      "**Measure.** The .i is large because #include <stdio.h> pastes in the header. `wc -l hello.i` gives `551 hello.i` with -std=c17, and 823 lines without it (the default gnu17 mode exposes more GNU declarations). The .s is 51 lines. On disk: hello.c 132 bytes, hello.i 14909, hello.s 769, hello.o 1520, hello 15960.",
      "**Restart.** Any stage can be resumed. `gcc -std=c17 -c hello.s -o fromasm.o` assembles the saved assembly, and `cmp fromasm.o hello.o` prints nothing: the two object files are byte for byte the same.",
    ],
    experiments: [
      "Example 1: `gcc -std=c17 -E hello.c -o hello.i` then `tail hello.i` shows main with `int n = 13;`. START was replaced before the compiler proper saw the code, and the #define line itself is gone: `grep -c START hello.i` prints `0`.",
      "Example 2: `gcc -std=c17 -S hello.c -o hello.s` writes assembly. Inside main are `movl $13, -4(%rbp)`, `addl $5, -4(%rbp)` and `call printf@PLT`. n lives at -4(%rbp) in main's stack frame. printf is called but not defined here.",
      "Example 3: `gcc -std=c17 -c hello.c -o hello.o` then `gcc hello.o -o hello` then `./hello` prints `n = 18`. The -c step produced machine code for main only. The second command linked it with the C library's start-up code and printf.",
      "Mistype printf as prinft and build in two steps. `gcc -std=c17 -c typo.c -o typo.o` only warns (implicit declaration of function 'prinft') and exits 0. The link step fails: `undefined reference to 'prinft'`, `collect2: error: ld returned 1 exit status`. Only the linker looks for the definition.",
    ],
    debug: {
      brief: "A student wanted the assembly of hello.c and typed `gcc -std=c17 -s hello.c`. No hello.s appeared. `ls` shows only `a.out  hello.c`. What happened?",
      hint: 'Compare the option letter with the one in the terms list. Case matters.',
      rootCause: "-s (lower case) is not -S. It means \"strip the symbol table from the output\", so gcc ran all four stages and wrote a stripped executable with the default name a.out. `file a.out` ends with \"stripped\".",
      fix: 'gcc -std=c17 -S hello.c (writes hello.s), or -S -o hello.s to name it.',
    },
    quiz: [
      { q: 'Which gcc option stops after compiling and writes assembly (.s)?', options: ['-S', '-E', '-c', '-s'], answer: 0, explain: '-S stops after compilation proper. -E stops earlier (preprocessed C), -c later (object file), and -s strips symbols from a full build.' },
      { q: 'After `gcc -E` on hello.c, what does the line `int n = START;` look like?', options: ['int n = 13;', 'int n = START;', 'movl $13, -4(%rbp)', 'The line is removed'], answer: 0, explain: 'The preprocessor replaces the macro name by its body. The result is still C; assembly only appears after -S.' },
      { q: 'A call to a misspelled function prinft is built with `gcc -std=c17 -c` and then linked. With gcc 13, where does the build fail?', options: ['At the link step: undefined reference to prinft', 'At -c: error, unknown function', 'At -E: the preprocessor rejects it', 'It does not fail; prinft prints nothing'], answer: 0, explain: 'gcc 13 in C17 mode only warns about the implicit declaration and writes the .o with an undefined symbol. ld cannot find a definition and fails.' },
      { q: 'What does `gcc hello.o -o hello` do?', options: ['Links the object file into an executable', 'Compiles hello.o again from source', 'Assembles hello.o', 'Renames hello.o to hello'], answer: 0, explain: 'Given an object file, the driver skips the first three stages and runs only the linker.' },
    ],
    practical: { task: 'Change START to 20 and run the program. What does it print?', accept: ['n = 25', 'n=25', '25'], hint: 'START is pasted in where it appears; then 5 is added.', explain: 'After preprocessing the line is int n = 20;, then 20 + 5 = 25.' },
  }),

  L({
    id: 'm4-tools.2', title: 'Inspect instructions',
    summary: 'objdump -d disassembles the machine code in an object file or executable, one instruction per line.',
    prerequisites: ['m4-tools.1'],
    intro: [
      "`gcc -S` shows the assembly the compiler meant to write. **objdump -d** shows what is actually in a compiled file. It reads the machine-code bytes in the executable sections and translates them back. To **disassemble** is to turn each byte sequence back into an instruction.",
      "Each line has three columns: the address (an offset in a .o, a virtual address in an executable), the instruction's bytes in hex, and the instruction in AT&T syntax (**source first, destination second**). `-M intel` switches to Intel syntax (destination first).",
      "Two variants help most. **objdump -r / -dr** shows relocations, the holes the linker still has to fill. **--disassemble=NAME** limits the listing to one function.",
      "objdump works on any ELF file, including programs you did not build and have no source for.",
    ],
    terms: [
      { term: 'Disassemble', meaning: 'Decode machine-code bytes back into readable instructions.' },
      { term: 'objdump -d', meaning: 'Disassembles the executable sections (.text and friends).' },
      { term: 'objdump -r / -dr', meaning: 'Shows relocations. With -d they appear under the instruction they patch.' },
      { term: '--disassemble=NAME', meaning: 'Disassembles only the function NAME.' },
    ],
    program: {
      note: 'add5 is small enough to read in full in the disassembly. Run it: r = 42. In the examples, look for the 0x25 (37) passed to add5 and the 0x5 it adds.',
      code: C`#include <stdio.h>

int add5(int x) {
    return x + 5;
}

int main(void) {
    int r = add5(37);
    printf("r = %d\n", r);
    return 0;
}
`,
    },
    internals: [
      "**Decode.** objdump decodes bytes from the start of each symbol it knows. x86-64 instructions vary in length (1 to 15 bytes), so it must decode in order. That is why the byte column has different widths: `c3` is ret, `83 c0 05` is add $0x5,%eax.",
      "**Holes.** In a .o the calls to other functions are not filled in yet. The call opcode e8 is followed by four zero bytes, and a relocation tells the linker what to put there.",
      "**Linked.** In the executable those bytes are the real displacement, and objdump prints the target's name.",
      "**Landing pads.** `endbr64` at the start of each function is a CET landing-pad instruction. Ubuntu's gcc adds it by default (-fcf-protection). On CPUs without CET it does nothing.",
    ],
    experiments: [
      "Example 1: `gcc -std=c17 -c add.c -o add.o` then `objdump -d add.o` shows add5 at offset 0: `0: f3 0f 1e fa endbr64`, `4: 55 push %rbp`, `5: 48 89 e5 mov %rsp,%rbp`, `8: 89 7d fc mov %edi,-0x4(%rbp)`, `b: 8b 45 fc mov -0x4(%rbp),%eax`, `e: 83 c0 05 add $0x5,%eax`, `11: 5d pop %rbp`, `12: c3 ret`. The argument arrives in %edi; the result leaves in %eax.",
      "Example 2: `objdump -dr add.o` shows main's calls as holes: `24: e8 00 00 00 00 call 29 <main+0x16>` with `25: R_X86_64_PLT32 add5-0x4` under it, and `40: e8 00 00 00 00 call 45 <main+0x32>` with `41: R_X86_64_PLT32 printf-0x4`. After linking, `objdump -d add` shows `116d: e8 d7 ff ff ff call 1149 <add5>` and `1189: e8 c2 fe ff ff call 1050 <printf@plt>`.",
      "Example 3: build with -O2 and disassemble. add5 shrinks to `lea 0x5(%rdi),%eax` and `ret`. main contains `mov $0x2a,%edx` and no call to add5 at all: gcc computed 37 + 5 = 42 (0x2a) at compile time. It also calls `__printf_chk`, Ubuntu's checked printf, instead of printf.",
      "`objdump -d -M intel add.o` prints the same bytes in Intel syntax: `8b 45 fc` becomes `mov eax,DWORD PTR [rbp-0x4]` instead of `mov -0x4(%rbp),%eax`.",
    ],
    debug: {
      brief: "A student built add.c with `gcc -std=c17 -O2 add.c -o addO2`, ran `objdump -d addO2 | grep 'call.*<add5>'` and got no lines. add5 itself is in the disassembly. They conclude the program never uses add5 and its output must be wrong. It still prints r = 42. Explain.",
      hint: 'Look at main in the -O2 disassembly for the number 0x2a.',
      rootCause: 'At -O2 gcc inlined add5 into main and folded add5(37) to the constant 42 (mov $0x2a,%edx). No call is needed. add5 is still emitted because it has external linkage and another file could call it.',
      fix: 'Nothing is wrong. To see the call, disassemble an -O0 build; to keep add5 from being inlined, mark it __attribute__((noinline)).',
    },
    quiz: [
      { q: 'In the objdump line `e: 83 c0 05   add $0x5,%eax`, what is `83 c0 05`?', options: ['The machine-code bytes of the instruction', 'The address of the instruction', 'The value of %eax', 'A relocation'], answer: 0, explain: 'The second column is the raw bytes; e is the offset and add $0x5,%eax is the decoded instruction.' },
      { q: 'In add.o, the call to add5 is `e8 00 00 00 00`. Why are the four bytes zero?', options: ['The target is filled in at link time using a relocation', 'add5 is at address 0', 'The call is disabled', 'objdump hides addresses in .o files'], answer: 0, explain: 'objdump -dr shows R_X86_64_PLT32 add5-0x4 at offset 0x25: the linker writes the displacement there.' },
      { q: 'In AT&T syntax `mov %edi,-0x4(%rbp)`, where does the value go?', options: ['To memory at rbp-4', 'Into %edi', 'Into %rbp', 'Nowhere; it compares them'], answer: 0, explain: 'AT&T syntax puts the source first and destination second. In Intel syntax the same instruction is mov DWORD PTR [rbp-0x4],edi.' },
      { q: 'Which command disassembles only the function add5?', options: ['objdump -d --disassemble=add5 add', 'objdump -h add5', 'objdump -r add', 'objdump -d -M add5 add'], answer: 0, explain: '--disassemble=NAME limits output to one symbol. -h lists section headers, -r relocations, and -M selects options such as intel.' },
    ],
    practical: { task: 'Change the call to add5(100) and run. What does it print?', accept: ['r = 105', 'r=105', '105'], hint: 'add5 adds 5.', explain: '100 + 5 = 105. In the disassembly the argument would be mov $0x64,%edi.' },
  }),

  L({
    id: 'm4-tools.3', title: 'Read ELF',
    summary: 'readelf prints the ELF structures of a file: its header (-h), sections (-S), segments (-l), symbols (-s) and raw section bytes (-x).',
    prerequisites: ['m4-tools.2'],
    intro: [
      "Object files and executables on Linux are **ELF** files. objdump shows the code; **readelf** shows the structure around it, like a floor plan of the file. Add `-W` for wide lines.",
      "**readelf -h** prints the ELF header (file type, machine, entry point). **readelf -S** prints the section headers. **readelf -l** prints the program headers (segments). `-s` prints the symbol table, and **readelf -x NAME** hex-dumps one section.",
      "The same questions give different answers for an object file and an executable. **An object file (type REL) has sections but no segments and no entry point.** An executable (type EXEC, or DYN for a position-independent executable) has segments that tell the kernel what to map and where to start.",
    ],
    terms: [
      { term: 'readelf -h', meaning: 'Prints the ELF header: class, endianness, type, machine, entry point, header counts.' },
      { term: 'readelf -S', meaning: 'Prints section headers: name, type, address, file offset, size, flags.' },
      { term: 'readelf -l', meaning: 'Prints program headers (segments) and which sections each segment contains.' },
      { term: 'readelf -x NAME', meaning: 'Hex dump of the bytes of section NAME.' },
    ],
    program: {
      note: 'counter is an initialized global, so its starting value 7 is stored in the file, in .data. Run it: counter = 42. The examples find those 4 bytes with readelf.',
      code: C`#include <stdio.h>

int counter = 7;

int main(void) {
    counter = counter * 6;
    printf("counter = %d\n", counter);
    return 0;
}
`,
    },
    internals: [
      "**Parse.** readelf reads only the ELF format and is not built on the BFD library that objdump uses, so it shows the file exactly as the ELF structures describe it. It never runs the file.",
      "**Two views.** Sections are the linker's view: named pieces such as .text, .data, .rodata. Segments are the loader's view: ranges to map with R, W, E permissions. `readelf -lW` ends with a \"Section to Segment mapping\" table that joins the two.",
      "**Bytes.** On x86-64 the bytes in the file are little-endian: the int 7 is stored as 07 00 00 00.",
    ],
    experiments: [
      "Example 1: `readelf -h elf` (the linked executable) shows `Type: DYN (Position-Independent Executable file)`, `Machine: Advanced Micro Devices X86-64`, `Entry point address: 0x1060`, `Number of program headers: 13`. For the object file, `readelf -h elf.o` shows `Type: REL (Relocatable file)`, `Entry point address: 0x0`, `Number of program headers: 0`.",
      "Example 2: `readelf -SW elf.o` lists `[ 3] .data PROGBITS … 000080 000004 00 WA` (4 bytes at file offset 0x80, writable and allocated) and `[ 4] .bss NOBITS … 000000`. `readelf -x .data elf.o` prints `0x00000000 07000000`: counter's initial value, little-endian. `readelf -x .rodata elf.o` shows the format string `counter = %d..`.",
      "Example 3: `readelf -lW elf` shows `INTERP … [Requesting program interpreter: /lib64/ld-linux-x86-64.so.2]` and four LOAD segments with flags `R`, `R E`, `R` and `RW`. The mapping table puts .text in the `R E` segment (03), and .data and .bss in the `RW` one (05). `readelf -sW elf` shows `counter` at `0000000000004010`, size 4, OBJECT, GLOBAL.",
      "`readelf -l elf.o` prints `There are no program headers in this file.`",
    ],
    debug: {
      brief: 'After `gcc -c hello.c -o hello.o` a student made the object file executable and ran it. Real result: `$ chmod +x hello.o && ./hello.o` gives `cannot execute binary file: Exec format error` (exit status 126). Use readelf to explain why.',
      hint: 'Run readelf -h and readelf -l on hello.o.',
      rootCause: 'readelf -h reports Type: REL (Relocatable file) and Entry point address: 0x0, and readelf -l reports no program headers. The kernel only executes ELF files of type EXEC or DYN with program headers to map. hello.o also still has an unresolved printf and unpatched relocations.',
      fix: 'Link it first: gcc hello.o -o hello, then run ./hello. The executable has an entry point, LOAD segments and an interpreter.',
    },
    quiz: [
      { q: 'Which readelf option shows the segments (program headers) the kernel maps?', options: ['-l', '-S', '-h', '-x'], answer: 0, explain: '-l prints program headers. -S prints section headers, -h the ELF header, -x a hex dump of one section.' },
      { q: '`readelf -h` on a .o file built by gcc -c reports which type?', options: ['REL (Relocatable file)', 'DYN (Position-Independent Executable file)', 'EXEC (Executable file)', 'CORE (Core file)'], answer: 0, explain: 'An object file is relocatable. Ubuntu gcc links PIE executables by default, which are DYN.' },
      { q: '`readelf -x .data` on the object file shows `07000000` for `int counter = 7;`. Why is 07 first?', options: ['x86-64 stores multi-byte values little-endian', 'readelf prints bytes in reverse', 'The value is stored as text', 'counter is 0x07000000'], answer: 0, explain: 'The least significant byte comes first in memory and in the file on x86-64.' },
      { q: 'In `readelf -lW` of the executable, which segment flags does the segment containing .text have?', options: ['R E', 'RW', 'R', 'RWE'], answer: 0, explain: 'Code must be readable and executable but not writable. .data and .bss are in the RW segment.' },
    ],
    practical: { task: 'Change the initializer to `int counter = 10;` and run. What does it print?', accept: ['counter = 60', 'counter=60', '60'], hint: 'counter is multiplied by 6.', explain: '10 * 6 = 60. readelf -x .data elf.o would now show 0a000000.' },
  }),

  L({
    id: 'm4-tools.4', title: 'List symbols',
    summary: 'nm lists the symbols in an object file or executable with their value and a type letter such as T, D, B or U.',
    prerequisites: ['m4-tools.3'],
    intro: [
      "**nm** prints one line per symbol: its value (an offset in a .o, an address in an executable), a **type letter**, and its name. Think of it as the file's table of contents. It answers \"is this function defined here, or only used here?\" faster than any other tool.",
      "The common letters: **T** code (.text), **D** initialized data (.data), **B** zero-initialized data (.bss), **R** read-only data, **U** undefined (used here, defined elsewhere). **Upper case means global, visible to other files. Lower case means local**, which is what `static` at file scope gives you. So **T / t** and **D / d, B / b** come in pairs.",
      "Options filter the list: **nm -u / -g / -n / -D** show only undefined symbols, only globals, sort by address, or read the dynamic symbol table.",
    ],
    terms: [
      { term: 'nm', meaning: 'Lists symbols: value, type letter, name.' },
      { term: 'T / t', meaning: 'Symbol in the text (code) section; global / local.' },
      { term: 'D / d, B / b', meaning: 'Initialized data (.data) / zero-initialized data (.bss); upper case global, lower case local.' },
      { term: 'U', meaning: 'Undefined: referenced here; the linker must find it elsewhere.' },
      { term: 'nm -u / -g / -n / -D', meaning: 'Only undefined / only global / sort by address / dynamic symbol table.' },
    ],
    program: {
      note: 'Each declaration produces a different kind of symbol: total (global, initialized), hits (global, no initializer), scale and twice (static, so local), main, and printf (used but not defined). Run it: hits = 60.',
      code: C`#include <stdio.h>

int total = 10;
int hits;
static int scale = 3;

static int twice(int x) {
    return 2 * x;
}

int main(void) {
    hits = twice(total) * scale;
    printf("hits = %d\n", hits);
    return 0;
}
`,
    },
    internals: [
      "**Read.** nm reads the symbol table (.symtab). The type letter comes from the section the symbol is defined in and from its binding, global or local. U symbols have no section, so they have no value.",
      "**Place.** Since gcc 10 the default is -fno-common, so a global with no initializer such as `int hits;` is placed in .bss and shows as B.",
      "**Link.** A local symbol (t, d) is still listed, but the linker will not use it to resolve a reference from another file.",
      "**Strip.** A stripped executable has no .symtab: nm says `no symbols`. `nm -D` reads the dynamic symbol table instead, which holds only what the dynamic loader needs.",
    ],
    experiments: [
      "Example 1: `gcc -std=c17 -c syms.c -o syms.o` then `nm syms.o` prints `0000000000000000 B hits`, `0000000000000012 T main`, `U printf`, `0000000000000004 d scale`, `0000000000000000 D total`, `0000000000000000 t twice`. Values are offsets inside each section, so several symbols sit at 0.",
      "Example 2: `nm -u syms.o` prints only `U printf`. `nm -g syms.o` prints only the globals: `B hits`, `T main`, `U printf`, `D total`. The static scale and twice are left out.",
      "Example 3: after linking, `nm syms` shows real addresses and extra symbols from the C runtime: `000000000000115b T main`, `0000000000004010 D total`, `000000000000401c B hits`, `0000000000001060 T _start`, and `U printf@GLIBC_2.2.5`. printf is still undefined: it is resolved at run time from libc. The version tag says which version of printf was linked against.",
      "`nm -D syms` lists only the dynamic symbols: `U __libc_start_main@GLIBC_2.34`, `U printf@GLIBC_2.2.5`, and weak (w) symbols such as `__gmon_start__`.",
    ],
    debug: {
      brief: "A student wants to call twice() from a second file, other.c, with the declaration `int twice(int x);`. Linking `gcc syms.o other.o` fails with `undefined reference to 'twice'`. `nm syms.o` clearly lists twice. Why can the linker not use it?",
      hint: 'Look at the case of the letter before twice in nm syms.o.',
      rootCause: "nm shows `t twice`: lower case means a local symbol. `static` at file scope gives twice internal linkage, so the linker does not offer it to other object files; for other.o it is undefined.",
      fix: 'Remove static from twice (nm then shows T twice) and declare it in a shared header.',
    },
    quiz: [
      { q: 'In `nm syms.o`, what does `U printf` mean?', options: ['printf is used here but defined elsewhere', 'printf is unused', 'printf is a local function', 'printf is in .bss'], answer: 0, explain: 'U = undefined in this file: the linker must find a definition.' },
      { q: 'Which letter does nm show for `static int scale = 3;` at file scope?', options: ['d', 'D', 'b', 't'], answer: 0, explain: 'It is initialized data (.data), and static makes it local, so the letter is lower case d.' },
      { q: 'With gcc 13 (default -fno-common), which letter does nm show for `int hits;` at file scope?', options: ['B', 'D', 'C', 'U'], answer: 0, explain: 'A global with no initializer is zero-initialized and goes to .bss: B. C (common) was the default before gcc 10.' },
      { q: 'nm on a stripped executable prints `no symbols`. Which command still lists the functions it imports?', options: ['nm -D', 'nm -u', 'nm -g', 'nm -n'], answer: 0, explain: 'Stripping removes .symtab. -D reads .dynsym, which the dynamic loader needs, so strip keeps it.' },
    ],
    practical: { task: 'Change scale to 5 and run. What does it print?', accept: ['hits = 100', 'hits=100', '100'], hint: 'twice(10) is 20.', explain: '20 * 5 = 100. nm would still show d scale; only the stored value changed.' },
  }),

  L({
    id: 'm4-tools.5', title: 'Inspect trusted dependencies',
    summary: 'ldd lists every shared library a program will load, but it may execute code from the program, so use it only on trusted binaries. objdump -p or readelf -d read the NEEDED entries safely.',
    prerequisites: ['m4-tools.4'],
    intro: [
      "A dynamically linked program names the shared libraries it needs in its dynamic section, one **NEEDED** entry per library. **ldd** goes further: it shows the whole tree of libraries that will be loaded and the path each one resolves to.",
      "ldd gets that answer by running the dynamic loader on the program. **Asking ldd means running the file.** The ldd(1) manual page (man-pages on Ubuntu 24.04) warns: \"you should never employ ldd on an untrusted executable, since this may result in the execution of arbitrary code. A safer alternative when dealing with untrusted executables is: `$ objdump -p /path/to/program | grep NEEDED`\".",
      "**objdump -p** and **readelf -d** show the same entries, and they only read the file: like reading a parcel's label instead of opening it.",
      "The cost of the safe way: it shows only the program's direct dependencies. Not the libraries those libraries need, and not where they will be found.",
    ],
    terms: [
      { term: 'NEEDED', meaning: 'A dynamic-section entry naming one shared library the file depends on directly.' },
      { term: 'ldd', meaning: 'Prints the full tree of shared libraries a program will load, with resolved paths. Runs the loader on the program: trusted binaries only.' },
      { term: 'objdump -p', meaning: 'Prints the private headers, including the dynamic section. grep NEEDED for direct dependencies.' },
      { term: 'readelf -d', meaning: 'Prints the dynamic section: NEEDED, RUNPATH, FLAGS such as BIND_NOW, and more.' },
    ],
    program: {
      note: 'A program that needs nothing but the C library. Run it here; the examples show what ldd, objdump -p and readelf -d report for it when built with gcc 13.3 on Ubuntu 24.04.',
      code: C`#include <stdio.h>

int main(void) {
    puts("needs only libc");
    return 0;
}
`,
    },
    internals: [
      "**Trace.** On glibc, ldd is a bash script. It runs the program through the dynamic loader with the environment variable LD_TRACE_LOADED_OBJECTS=1, which makes the loader print each library it maps and exit instead of calling main. `LD_TRACE_LOADED_OBJECTS=1 ./deps` prints the same list as `ldd deps`: the kernel really executed the file.",
      "**Risk.** The file chooses its own interpreter in PT_INTERP. The man page notes that where a program names an interpreter other than ld-linux.so, some versions of ldd may execute the program directly. Code chosen by the file's author then runs with your permissions.",
      "**Read safely.** objdump -p and readelf -d parse the bytes and never execute anything.",
      "**Addresses.** ldd's load addresses come from the randomised memory layout (ASLR), so they change on every run. The library names and paths do not.",
    ],
    experiments: [
      "Example 1 (trusted binary you just built): `ldd deps` prints `linux-vdso.so.1 (0x00007f30d06af000)`, `libc.so.6 => /lib/x86_64-linux-gnu/libc.so.6 (0x00007f30d0400000)`, `/lib64/ld-linux-x86-64.so.2 (0x00007f30d06b1000)`. A second run printed `0x00007f9cd1725000` for the vdso: only the addresses changed. linux-vdso.so.1 is provided by the kernel and has no file.",
      "Example 2 (safe on any file): `objdump -p deps | grep NEEDED` prints one line, `NEEDED libc.so.6`. `readelf -d deps | grep -E 'NEEDED|FLAGS'` prints `(NEEDED) Shared library: [libc.so.6]`, `(FLAGS) BIND_NOW` and `(FLAGS_1) Flags: NOW PIE`. The loader itself is not a NEEDED entry: `readelf -lW deps` shows it as the INTERP segment, /lib64/ld-linux-x86-64.so.2.",
      "Example 3 (walking the tree by hand): ldd listed ld-linux-x86-64.so.2 because libc needs it. `readelf -d /lib/x86_64-linux-gnu/libc.so.6 | grep NEEDED` prints `(NEEDED) Shared library: [ld-linux-x86-64.so.2]`. Repeat readelf -d on each NEEDED library and you get the tree ldd shows, without executing anything.",
      "`ldd hello.o` prints `not a dynamic executable` and exits with status 1. An object file has no dynamic section and cannot be loaded.",
    ],
    debug: {
      brief: 'A colleague found an unknown binary, update-helper, in a download folder and wants to know which libraries it uses. Their plan is `ldd ./update-helper`. What is wrong with the plan, and what should they run instead?',
      hint: 'How does ldd find out what a program loads?',
      rootCause: 'ldd runs the dynamic loader on the file, and in some circumstances (for example a non-standard ELF interpreter) may execute the program itself. The ldd(1) man page says never to use it on an untrusted executable.',
      fix: 'objdump -p ./update-helper | grep NEEDED, or readelf -d ./update-helper. Both only read the file. Repeat on each NEEDED library for indirect dependencies.',
    },
    quiz: [
      { q: 'Which command lists the direct dependencies of an untrusted binary without executing anything?', options: ['objdump -p FILE | grep NEEDED', 'ldd FILE', 'LD_TRACE_LOADED_OBJECTS=1 ./FILE', './FILE --version'], answer: 0, explain: 'objdump -p only parses the file. The other three all execute it in some form; LD_TRACE_LOADED_OBJECTS is the mechanism ldd itself uses.' },
      { q: 'ldd deps lists libc.so.6 and ld-linux-x86-64.so.2, but `objdump -p deps | grep NEEDED` lists only libc.so.6. Why?', options: ['NEEDED shows direct dependencies; ldd shows the whole tree, and the interpreter comes from PT_INTERP', 'objdump is out of date', 'ld-linux is linked statically into deps', 'grep removed the second line'], answer: 0, explain: 'The loader is named in the INTERP segment, and libc itself has NEEDED ld-linux-x86-64.so.2. ldd follows all of them.' },
      { q: 'You run `ldd deps` twice. What changes between the runs?', options: ['The load addresses in parentheses', 'The list of libraries', 'The library paths', 'Nothing at all'], answer: 0, explain: 'Address-space layout randomisation maps libraries at different addresses each run. Names and paths stay the same.' },
      { q: 'What does `ldd hello.o` print for an object file built with gcc -c?', options: ['not a dynamic executable', 'libc.so.6 => /lib/x86_64-linux-gnu/libc.so.6', 'Nothing, exit status 0', 'Segmentation fault'], answer: 0, explain: 'An object file has no dynamic section or interpreter, so there is nothing for the loader to trace; ldd exits with status 1.' },
    ],
    practical: { task: 'Type the exact safe command, from the ldd man page, that lists the NEEDED libraries of a program called ./prog.', accept: ['objdump -p ./prog | grep needed', 'objdump -p ./prog|grep needed', 'objdump -p prog | grep needed'], hint: 'objdump with the private-headers option, piped to grep.', explain: 'objdump -p prints the dynamic section and grep keeps the NEEDED lines. readelf -d ./prog | grep NEEDED is equivalent.' },
  }),

  L({
    id: 'm4-tools.6', title: 'Identify file',
    summary: 'file identifies a file from the bytes it contains. For ELF files it reports class, type, architecture, linking and whether it is stripped.',
    prerequisites: ['m4-tools.5'],
    intro: [
      "**file** answers \"what is this?\" by reading the start of the file, not its name. **The content decides, never the extension.** An ELF file begins with the **magic number** 7f 45 4c 46 (0x7f, then the letters E L F), like a stamp on the first page. file decodes the header that follows.",
      "For an ELF file, one line tells you: 32- or 64-bit, byte order, type (relocatable, executable, pie executable, shared object), architecture, statically or dynamically linked, the interpreter, and whether the symbol table was **stripped**. It is the first command to run on any unknown binary, and it only reads the file.",
      "**file -i** prints a MIME type instead of the description.",
    ],
    terms: [
      { term: 'file', meaning: 'Identifies a file type from its content, using a database of magic numbers.' },
      { term: 'Magic number', meaning: 'Fixed bytes at the start of a file that mark its format. ELF: 7f 45 4c 46.' },
      { term: 'Stripped', meaning: 'The symbol table (.symtab) and debug information were removed, e.g. by strip or gcc -s. The program still runs.' },
      { term: 'file -i', meaning: 'Prints a MIME type instead of a description.' },
    ],
    program: {
      note: 'The program is ordinary; the examples build it several ways (object, executable, stripped, static, with -g) and show how file describes each build.',
      code: C`#include <stdio.h>

int main(void) {
    int sides = 4;
    printf("a square has %d sides\n", sides);
    return 0;
}
`,
    },
    internals: [
      "**Test.** file (version 5.45 here) runs tests in order: file-system tests (empty, directory), then magic tests against the start of the content, then language tests for text. The extension is never consulted, so a renamed file is still identified correctly.",
      "**Decode.** \"pie executable\" means ELF type DYN with an interpreter; Ubuntu's gcc links PIE by default. -static gives type EXEC, \"statically linked\" and no interpreter.",
      "**Fingerprint.** The BuildID is a hash the linker writes into a note section. It is the same for a binary and its stripped copy.",
    ],
    experiments: [
      "Example 1: `file ident.c ident.o` prints `ident.c: C source, ASCII text` and `ident.o: ELF 64-bit LSB relocatable, x86-64, version 1 (SYSV), not stripped`. LSB means little-endian.",
      "Example 2: `file ident` prints `ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2, BuildID[sha1]=445a5fcd…, for GNU/Linux 3.2.0, not stripped`. After `strip` on a copy, the same line ends in `stripped`, and the file shrinks from 15960 to 14472 bytes. It still prints `a square has 4 sides`.",
      "Example 3: `gcc -std=c17 -static ident.c -o ident-static` then `file ident-static` prints `ELF 64-bit LSB executable, x86-64, version 1 (GNU/Linux), statically linked, BuildID[sha1]=3f1ad5f2…, for GNU/Linux 3.2.0, not stripped`. No interpreter, type EXEC, and 785280 bytes, because the C library code is copied in. `ldd ident-static` prints `not a dynamic executable`.",
      "`gcc -g` adds `with debug_info, not stripped` to the line. `file -i ident ident.c` prints `application/x-pie-executable; charset=binary` and `text/x-c; charset=us-ascii`. `head -c 16 ident | od -A x -t x1` shows the magic: `7f 45 4c 46 02 01 01 00 …` (02 = 64-bit, 01 = little-endian).",
    ],
    debug: {
      brief: "A student receives a binary, runs `nm ./tool` and gets `nm: ./tool: no symbols`. They decide the binary is corrupt. It runs fine. What would `file ./tool` have told them?",
      hint: 'Look at the last word of file\'s output for an executable.',
      rootCause: 'The binary is stripped: file ends its line with "stripped" instead of "not stripped". strip removed .symtab, which is what nm reads. The code, segments and dynamic symbols are intact, so it runs.',
      fix: 'Use nm -D ./tool for the dynamic symbols, or get an unstripped or debug build. Run file first on an unknown binary.',
    },
    quiz: [
      { q: 'How does file decide what a file is?', options: ['From its content, e.g. the magic number at the start', 'From its extension', 'By running it', 'From its permissions'], answer: 0, explain: 'file reads the bytes. A .o renamed to .txt is still reported as an ELF relocatable.' },
      { q: 'What does "stripped" in file\'s output mean?', options: ['The symbol table has been removed', 'The program cannot run', 'The file is compressed', 'The code was optimised'], answer: 0, explain: 'strip removes .symtab and debug info. The program runs as before; nm just has nothing to list.' },
      { q: 'Which word does file print for a gcc -static build on x86-64 Ubuntu?', options: ['statically linked', 'dynamically linked', 'relocatable', 'pie executable'], answer: 0, explain: 'A static build has no interpreter and no NEEDED libraries: "ELF 64-bit LSB executable, … statically linked".' },
      { q: 'What are the first four bytes of every ELF file, in hex?', options: ['7f 45 4c 46', '45 4c 46 00', 'ca fe ba be', '4d 5a 90 00'], answer: 0, explain: '0x7f followed by the ASCII codes of E, L, F. (4d 5a is the Windows MZ header; ca fe ba be is Java class / Mach-O fat.)' },
    ],
    practical: { task: 'file reports a binary as "ELF 64-bit LSB pie executable, x86-64, …". Is it linked statically or dynamically? Type one word.', accept: ['dynamically', 'dynamic', 'dynamically linked'], hint: 'A pie executable from gcc has an interpreter.', explain: 'The full line goes on "dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2"; a static build is reported as "executable … statically linked".' },
  }),

  L({
    id: 'm4-tools.7', title: 'Measure sections',
    summary: 'size reports the text, data and bss totals of a file. bss costs memory at run time but no bytes in the file.',
    prerequisites: ['m4-tools.6'],
    intro: [
      "**size** prints how much of a file is code and constants (**text**), initialized writable data (**data**) and zero-initialized data (**bss**), plus the total in decimal (dec) and hex.",
      "**bss only records a length.** It is an IOU for zeros: the loader hands the program that many zero bytes at start-up. So a large zeroed array costs memory when the program runs but almost nothing in the file. An array with a non-zero initializer is different: every byte of its starting value must be stored in .data.",
      "`size -A` (System V format) lists every section separately instead of three totals.",
    ],
    terms: [
      { term: 'size', meaning: 'Prints text, data and bss totals (Berkeley format, the default) or every section (-A).' },
      { term: 'text (in size)', meaning: 'All allocated, read-only sections: .text, .rodata, .eh_frame, notes and more.' },
      { term: 'data / bss (in size)', meaning: 'Allocated writable sections with contents in the file / without contents (NOBITS).' },
    ],
    program: {
      note: 'zeros has no initializer, so it goes to .bss; table has one, so it goes to .data. Run it: zeros[0] is 0 without any code writing it. The examples measure both arrays with size.',
      code: C`#include <stdio.h>

static int zeros[1000];
static int table[4] = {10, 20, 30, 40};

int main(void) {
    zeros[999] = table[3];
    printf("zeros[0] = %d\n", zeros[0]);
    printf("zeros[999] = %d\n", zeros[999]);
    return 0;
}
`,
    },
    internals: [
      "**Group.** Berkeley-format size groups sections by their flags, not their names: text is every allocated non-writable section. For sizes.o, `size -A` lists `.text 83`, `.rodata 32`, `.note.gnu.property 32`, `.eh_frame 56`, and 83 + 32 + 32 + 56 = 203, the text total. `.comment` (46) is not allocated, so it is not counted.",
      "**Compare with disk.** Section sizes are not file sizes. sizes.o is 1872 bytes and the executable 16040 bytes. Headers, symbol and string tables and alignment padding are in none of the three columns. bss is in the columns but not in the file.",
      "**Load.** In the executable, the bss length is the RW segment's MemSiz minus its FileSiz (readelf -l). The loader fills the difference with zeros.",
    ],
    experiments: [
      "Example 1: `size sizes.o sizes` prints `text 203 data 16 bss 4000` for sizes.o and `text 1449 data 616 bss 4032` for the executable. 4000 = 1000 ints of 4 bytes; 16 = table's 4 ints. The linker adds start-up code (text) and runtime data such as .dynamic and .got (data), so the executable's totals are larger.",
      "Example 2: change zeros to 100000 elements and relink. size prints `bss 400032`, but `ls -l` shows the executable is still 16040 bytes: 400 000 extra bytes of memory at run time, zero extra bytes on disk.",
      "Example 3: change the declaration to `static int zeros[1000] = {1};` and compile with -c. size prints `text 203 data 4016 bss 0`, and the object file grows from 1872 to 5832 bytes. One non-zero element puts the whole 4000-byte starting value in .data.",
    ],
    debug: {
      brief: 'A student wanted zeros[0] to start at 1, so they changed the declaration to `static int zeros[1000] = {1};`. The program is still correct, but sizes.o grew from 1872 to 5832 bytes and size now reports data 4016, bss 0. Explain the jump.',
      code: C`#include <stdio.h>

static int zeros[1000] = {1};
static int table[4] = {10, 20, 30, 40};

int main(void) {
    zeros[999] = table[3];
    printf("zeros[0] = %d\n", zeros[0]);
    printf("zeros[999] = %d\n", zeros[999]);
    return 0;
}
`,
      hint: 'Which section holds an array with a non-zero initializer, and does that section have bytes in the file?',
      rootCause: 'An array with any non-zero initializer goes to .data, which stores the full initial image: 1 followed by 999 zeros, 4000 bytes, in the file. Without the initializer it was in .bss, which only records the length.',
      fix: 'Keep zeros in .bss (no initializer) and set zeros[0] = 1; at the start of main if only one element needs a value.',
    },
    quiz: [
      { q: 'Which column of size grows when you enlarge an array that has no initializer?', options: ['bss', 'data', 'text', 'None of them'], answer: 0, explain: 'A static or global array without an initializer is zero-initialized and placed in .bss.' },
      { q: 'zeros grows from 1000 to 100000 ints (no initializer). What happens to the executable file size on disk?', options: ['It stays the same (16040 bytes here)', 'It grows by about 400 000 bytes', 'It grows by about 4 000 bytes', 'It shrinks'], answer: 0, explain: 'bss has no contents in the file; only its length is recorded.' },
      { q: 'size reports text 203 for sizes.o, but .text alone is 83 bytes. Why?', options: ["size's text column includes all allocated read-only sections (.rodata, .eh_frame, notes)", 'size counts in bits', 'size includes the symbol table', '.text is compressed in the file'], answer: 0, explain: '83 + 32 (.rodata) + 32 (.note.gnu.property) + 56 (.eh_frame) = 203.' },
    ],
    practical: { task: 'Change table[3] to 99 and run. What does the second line print?', accept: ['zeros[999] = 99', 'zeros[999]=99', '99'], hint: 'zeros[999] is copied from table[3].', explain: 'zeros[999] = table[3] stores 99; size\'s columns do not change, since the value is the same size.' },
  }),
];
