import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 4, status: 'ready' });
const C = String.raw;

// m4-linking split into two parts. Every tool listing and byte size quoted here was captured on x86-64
// Ubuntu 24.04 with gcc 13.3.0 (Ubuntu 13.3.0-6ubuntu2~24.04.2), GNU binutils 2.42 and glibc 2.39, compiling
// with -std=c17 and no optimisation. Addresses and sizes differ with other versions and options.
// The two-file example: util.c is `int counter = 0;` and `int add(int a, int b) { counter++; return a + b; }`;
// main.c declares `extern int counter;` and `int add(int a, int b);` and prints add(2, 3) and counter.
export const parts: Lesson[] = [
  L({
    id: 'm4-linking.1', title: 'Static link',
    summary: 'The linker matches every undefined name with one definition, places all sections and patches the addresses. With -static it also copies library code in.',
    prerequisites: ['m4-objfile', 'm4-tu'],
    intro: [
      "The **linker (ld)** joins object files and libraries into one executable. gcc does not call ld directly: it runs it through a helper called **collect2**. Think of a bookbinder: it gathers loose chapters into one book, numbers every page, then fills in every \"see page ___\" reference.",
      "The linker does three jobs. **Symbol resolution**: each undefined name in one object, such as `U add` in main.o, is matched with exactly one definition, such as `T add` in util.o. **Layout**: all `.text` sections go together, all `.data` sections together, and each gets its final address. **Relocation**: every hole the assembler left for an address is filled in.",
      "Your files are not the only input: gcc also passes the start-up **crt files**. For `gcc main.o util.o -o prog`, gcc 13.3 on Ubuntu (shown with `gcc -###`) gives ld `Scrt1.o`, `crti.o` and `crtbeginS.o` first, then main.o and util.o, then `-lgcc -lgcc_s -lc -lgcc -lgcc_s`, then `crtendS.o` and `crtn.o`. Scrt1.o contains `_start`, the real entry point, which sets things up and calls `main`.",
      "**Static linking** goes one step further: the library code the program uses is copied into the executable. With `gcc -static`, printf and everything it needs from the C library end up inside your file. **A static executable runs without any library files on the target machine.**",
    ],
    terms: [
      { term: 'Linker (ld)', meaning: 'Joins object files and libraries into an executable: resolves symbols, lays out sections, applies relocations.' },
      { term: 'collect2', meaning: 'gcc\'s wrapper that runs ld; link errors end with "collect2: error: ld returned 1 exit status".' },
      { term: 'Symbol resolution', meaning: 'Matching every undefined symbol with exactly one definition from the inputs.' },
      { term: 'Relocation', meaning: 'Patching a placeholder in the machine code with an address known only at link time.' },
      { term: 'crt files', meaning: 'C runtime start-up objects (Scrt1.o, crti.o, crtbeginS.o, crtendS.o, crtn.o) that gcc links into every program.' },
      { term: 'Static linking', meaning: 'Library code is copied into the executable at link time (gcc -static for everything).' },
    ],
    lab: { id: 'm4-link', caption: 'Real objects main.o and util.o linked by GNU ld 2.42. Step through: read both symbol tables, resolve add and counter to util.o and printf to libc, give every section an address, then patch each relocation hole. Then move a section and watch the patched bytes change.' },
    program: {
      code: C`#include <stdio.h>

/* main.c's view: declarations only. The linker must find the definitions. */
extern int counter;
int add(int a, int b);

int main(void) {
    int r = add(2, 3);
    printf("r=%d counter=%d\n", r, counter);
    return 0;
}

/* util.c's part: the definitions. In the two-file build they live in util.o. */
int counter = 0;
int add(int a, int b) { counter++; return a + b; }
`,
      note: 'One file here, but read it as two: the top half is main.c, which only declares counter and add, and the bottom half is util.c, which defines them. Compiled separately, main.o says "I need add and counter" and util.o says "I have them"; the linker connects the two. Either way the program prints r=5 counter=1.',
    },
    internals: [
      "**Resolve.** On this machine `nm main.o` shows `U add`, `U counter`, `T main`, `U printf`, and `nm util.o` shows `T add`, `B counter`. After `gcc main.o util.o -o prog`, `nm prog` shows `0000000000001149 T main`, `000000000000118d T add`, `0000000000004014 B counter`, and still `U printf@GLIBC_2.2.5`: printf is left for later (the next part).",
      "**Relocate.** In main.o the call to add is `e8 00 00 00 00`, a call with a zero placeholder. In prog it is `e8 29 00 00 00 call 118d <add>`: a jump 0x29 bytes forward from the next instruction (0x1164 + 0x29 = 0x118d). These addresses are offsets from wherever the program is loaded, because Ubuntu's gcc builds position-independent executables (PIE) by default.",
      "**Copy (static).** Linked with `-static`, the same objects gave a 785 368-byte file instead of 16 056 bytes (gcc 13.3, glibc 2.39). `nm` on the static file lists 1 865 symbols, including `T printf` with a real address, against 32 for the dynamic one. `file` calls it `statically linked`, `readelf -h` says `Type: EXEC` (gcc -static here does not make a PIE), and `readelf -d` says `There is no dynamic section in this file.`",
    ],
    experiments: [
      'Example 1: `gcc main.o -o prog` without util.o. ld cannot resolve two names: `main.c:(.text+0x17): undefined reference to \'add\'` and `main.c:(.text+0x20): undefined reference to \'counter\'`, ending with `collect2: error: ld returned 1 exit status`. Compiling main.c alone worked; only linking needs the definitions.',
      'Example 2: add dup.c containing `int counter = 5;` and link `gcc main.o util.o dup.o -o x`. ld refuses: `dup.o:(.data+0x0): multiple definition of \'counter\'; util.o:(.bss+0x0): first defined here`. Resolution needs exactly one definition: not zero, not two.',
      'Example 3: `gcc main.o util.o -o prog_static -static`. It prints r=5 counter=1 like prog, but `ls -l` shows 785 368 bytes against 16 056 for prog (gcc 13.3, glibc 2.39), and `ldd prog_static` prints `not a dynamic executable`.',
      'In the lab, move .bss and watch only the counter relocation change. Why does the call to add not change?',
    ],
    debug: {
      brief: 'A project has net.c and main.c. Both start with `int packets = 0;` (main.c wanted to "declare" packets so it could print it). Each file compiles, but the link fails: `/usr/bin/ld: net.o:(.bss+0x0): multiple definition of \'packets\'; main.o:(.bss+0x0): first defined here`. Why, and how should main.c refer to packets?',
      hint: 'Which of the two lines is a declaration only, and which creates the variable?',
      rootCause: 'int packets = 0; at file scope is a definition: it creates the variable. Two object files both define packets, and the linker needs exactly one definition of each global. (gcc 10 and later also reject two definitions without initialisers, because -fno-common is the default.)',
      fix: 'Keep int packets = 0; in net.c only, and write extern int packets; in main.c (best in a header both files include).',
    },
    quiz: [
      { q: 'main.o has `U add` and util.o has `T add`. After linking, what does `nm prog` show for add?', options: ['T with a final address, such as 000000000000118d T add', 'Still U add', 'Nothing: the linker removes symbols', 'U add@GLIBC'], answer: 0, explain: 'add was resolved from util.o and placed in .text at its final address (an offset from the load address in a PIE).' },
      { q: 'Which program reports `undefined reference to \'add\'`?', options: ['The linker, when no input defines add', 'The preprocessor, when a header is missing', 'The compiler, when add has no prototype', 'The dynamic loader, when the program starts'], answer: 0, explain: 'Each .c file compiles on its own with only a declaration. Only the linker sees all inputs and notices that no one defines add.' },
      { q: 'Which is true of an executable linked with `gcc -static`?', options: ['ldd says it is not a dynamic executable', 'It needs libc.so.6 at run time', 'It is smaller than the dynamically linked one', 'It cannot call printf'], answer: 0, explain: 'The library code is copied in, so there is nothing for a loader to map: 785 368 vs 16 056 bytes for the same program with gcc 13.3 here.' },
      { q: 'Two object files both contain `int total = 0;` at file scope. What happens when they are linked together?', options: ['A multiple definition error', 'The linker keeps the first one silently', 'They share one variable without error', 'The program links, but total is indeterminate'], answer: 0, explain: 'Each is a definition, and a global must be defined exactly once. The other files should use extern int total;.' },
    ],
    practical: { task: 'In `nm util.o`, which one-letter symbol type is shown for add (a function defined in that file\'s code)?', accept: ['t', 't add'], hint: 'nm uses a letter for the section: code is "text".', explain: 'T means defined in the .text section and global. util.o shows T add and B counter (counter is zero-initialised, in .bss).' },
    revisitedIn: ['m4-reloc'],
  }),

  L({
    id: 'm4-linking.2', title: 'Dynamic link',
    summary: 'A dynamically linked program only names its shared libraries. The dynamic loader maps them and connects the calls when the program starts.',
    prerequisites: ['m4-linking.1'],
    intro: [
      "By default gcc uses **dynamic linking** for the C library. The executable does not contain printf. It records only the library's name in a **NEEDED** entry (NEEDED libc.so.6) and leaves printf undefined (`U printf@GLIBC_2.2.5` in `nm prog`). The code stays in the **shared library (.so)** file libc.so.6. A static program carries its own copy; a dynamic one carries a reference.",
      "When the program starts, the kernel first runs the **dynamic loader (ld.so)** named in the executable, `/lib64/ld-linux-x86-64.so.2` on x86-64 Linux. The loader maps libc.so.6 into the process, finds printf in it, and connects the program's calls to it. **Only then does main run.** The tool **ldd** lists which libraries a program needs and where the loader would find them.",
      "The linker cannot write libc's address into the call, so the call goes to a small stub in the executable, a **PLT entry**, which jumps on to libc.",
      "Dynamic linking saves disk and memory: one copy of libc's code in memory is shared by every process. A security fix in libc reaches every program without rebuilding them. Static linking gives one self-contained file that does not depend on the libraries installed on the target, which is popular for small containers, rescue tools and embedded systems.",
    ],
    terms: [
      { term: 'Dynamic linking', meaning: 'The executable only names its shared libraries; they are mapped and connected when it is loaded.' },
      { term: 'Shared library (.so)', meaning: 'A library file that is mapped into processes at run time and shared between them, such as libc.so.6.' },
      { term: 'Dynamic loader (ld.so)', meaning: '/lib64/ld-linux-x86-64.so.2 on x86-64 Linux: maps shared libraries and resolves their symbols when a program starts.' },
      { term: 'NEEDED', meaning: 'An entry in an executable\'s dynamic section naming a shared library it requires (readelf -d shows it).' },
      { term: 'PLT entry', meaning: 'A small stub in the executable that calls go through to reach a function in a shared library.' },
      { term: 'ldd', meaning: 'Lists the shared libraries a dynamic executable needs and where they would be found.' },
    ],
    program: {
      realOnly: true,
      code: C`#include <stdio.h>
#include <string.h>

int main(void) {
    // /proc/self/maps lists every file mapped into this process.
    FILE *f = fopen("/proc/self/maps", "r");
    if (!f) { perror("fopen"); return 1; }
    int libc = 0, loader = 0;
    char line[512];
    while (fgets(line, sizeof line, f)) {
        if (strstr(line, "/libc.so.6")) libc = 1;
        if (strstr(line, "/ld-linux-x86-64.so.2")) loader = 1;
    }
    fclose(f);
    printf("libc.so.6 mapped:            %s\n", libc ? "yes" : "no");
    printf("ld-linux-x86-64.so.2 mapped: %s\n", loader ? "yes" : "no");
    return 0;
}
`,
      note: 'Runs with real gcc (the simulator has no files or /proc). The program reads its own list of memory mappings and reports whether the C library and the dynamic loader are in it. Built the normal, dynamic way, both are: yes, yes. Built with gcc -static on this machine it prints no, no, because the library code was copied into the executable and no loader was needed.',
    },
    internals: [
      "**Link.** Because libc's address is not known at link time, the linker cannot patch the call to printf with its final address. In prog the call became `e8 ca fe ff ff call 1050 <printf@plt>`: a backward jump to a small stub, the PLT entry, which jumps on to libc's printf through an address the loader fills in (lesson on GOT and PLT).",
      "**Load.** The executable names its loader in a PT_INTERP entry: `readelf -p .interp prog` prints `/lib64/ld-linux-x86-64.so.2`, and `readelf -d prog` shows `(NEEDED) Shared library: [libc.so.6]`. The kernel maps the program and the loader. The loader reads NEEDED, maps each library, resolves the symbols, and finally jumps to the program's `_start`.",
      "**Inspect.** `ldd prog` on this machine lists `linux-vdso.so.1`, `libc.so.6 => /lib/x86_64-linux-gnu/libc.so.6` and `/lib64/ld-linux-x86-64.so.2`, each with a load address that changes from run to run. linux-vdso.so.1 is a tiny library the kernel itself places in every process. Details (optional): Ubuntu's gcc passes ld `-pie -z now -z relro` (visible with `gcc -###`); `-z now` makes the loader resolve every function when the program starts instead of on first call.",
    ],
    experiments: [
      'Example 1: `file prog` says `ELF 64-bit LSB pie executable, x86-64 ... dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2`. `file prog_static` says `statically linked` and names no interpreter.',
      'Example 2: `nm prog` still shows `U printf@GLIBC_2.2.5` after linking. The U means printf is not in the file. @GLIBC_2.2.5 records which version of glibc\'s printf the program was linked against, so the loader can find a compatible one.',
      'Example 3: link the same objects with `-Wl,--dynamic-linker=/lib64/ld-missing.so.2`, a loader that does not exist. The file is there and executable, but bash 5.2 reports `./prog_badinterp: cannot execute: required file not found` (exit status 127). The kernel cannot start the program because its loader is missing.',
      'If you have gcc locally, build the program again with -static and run it: both answers become no.',
    ],
    debug: {
      brief: 'A program built on a developer machine is copied into a minimal container image that holds only the program file (no /lib64, no libc). Running it fails with `cannot execute: required file not found`, though `ls -l` shows the file is there and executable. What is missing?',
      hint: 'What does `file` say after "interpreter"? Is that path inside the container?',
      rootCause: 'The program is dynamically linked. The kernel must first start its dynamic loader, /lib64/ld-linux-x86-64.so.2, and the loader then needs libc.so.6. Neither exists in the image, so the program cannot start; the error is about the missing loader, not the program file.',
      fix: 'Either copy the loader and every library ldd lists into the image, or link the program with gcc -static so it needs no shared libraries at all.',
    },
    quiz: [
      { q: 'What does a dynamically linked executable contain about libc?', options: ['Only its name, in a NEEDED entry', 'A full copy of printf and the rest of libc', 'The address of libc in memory', 'Nothing: the kernel finds libc on its own'], answer: 0, explain: 'readelf -d shows NEEDED libc.so.6. The loader finds and maps the file at start-up.' },
      { q: 'Why does the linked program call `1050 <printf@plt>` instead of an address inside libc?', options: ['libc\'s address is only known at run time, so the call goes through a stub', 'printf is copied to address 0x1050', '0x1050 is libc\'s real address', 'The linker could not find printf'], answer: 0, explain: 'With dynamic linking ld creates a PLT stub; at run time the stub jumps to libc\'s printf through an address the loader fills in.' },
      { q: 'This lesson\'s program, linked with `gcc -static`, prints what on x86-64 Linux with gcc 13.3?', options: ['no, no', 'yes, yes', 'yes, no', 'Nothing: static programs cannot open files'], answer: 0, explain: 'A static executable has the library code inside it and no interpreter, so neither libc.so.6 nor the loader is mapped.' },
      { q: 'Which is an advantage of dynamic linking?', options: ['A fixed libc reaches all programs without rebuilding them', 'The program runs where no libraries are installed', 'The executable contains every function it calls', 'No loader is needed at start-up'], answer: 0, explain: 'The other three describe static linking (or are false for dynamic programs).' },
    ],
    practical: { task: 'Which file (full path, as ldd shows it) is the dynamic loader on x86-64 Linux?', accept: ['/lib64/ld-linux-x86-64.so.2', 'ld-linux-x86-64.so.2'], hint: 'It appears after "interpreter" in the output of file.', explain: 'PT_INTERP in every dynamic x86-64 executable names /lib64/ld-linux-x86-64.so.2.' },
    revisitedIn: ['m4-libs', 'm4-gotplt'],
  }),
];
