import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 4, status: 'ready' });
const C = String.raw;

// m4-gotplt split into three objectives: the dynamic loader, the GOT, the PLT. Tool output and gdb values are
// from gcc 13.3 / binutils 2.42 / glibc 2.39 / gdb 15.1 on x86-64 Ubuntu 24.04. Ubuntu links with -z now
// (readelf -d: FLAGS BIND_NOW, FLAGS_1 NOW PIE) and compiles with -fcf-protection (endbr64, .plt.sec), so
// lazy binding is shown only for programs built with -Wl,-z,lazy.
export const parts: Lesson[] = [
  L({
    id: 'm4-gotplt.1', title: 'Dynamic loader',
    summary: 'Before main runs, the dynamic loader maps the shared libraries a program needs. Then it fills in the library addresses the program uses.',
    prerequisites: ['m4-reloc', 'm4-libs'],
    intro: [
      'A dynamically linked program cannot run on its own: printf and puts live in libc.so.6, a separate file. Its program header table has a PT_INTERP entry (`INTERP` in readelf) naming a helper, the **dynamic loader (dynamic linker)** `/lib64/ld-linux-x86-64.so.2`. The kernel maps the program and the loader into memory, then starts the loader, not the program. The loader is the stage crew: it sets everything up, then hands the stage to `_start`.',
      'The loader reads the program\'s `.dynamic` section. Each **NEEDED** entry there names a library (for hello: libc.so.6). The loader finds and maps each one, and the libraries those need in turn. Then it applies each **run-time relocation** (the `.rela.dyn` and `.rela.plt` entries the linker left behind), runs the libraries\' initialisation code, and finally jumps to the program\'s entry point, `_start`.',
      'The addresses are not fixed. With **ASLR** (address space layout randomisation), the kernel and the loader pick different base addresses for the program and every library on each run. **So the linker cannot write libc\'s addresses into the program; the loader fills them in at start-up.** The kernel also maps one library that has no file on disk, the **vDSO** (linux-vdso.so.1).',
      'When two objects define the same name, the one found first in the loader\'s search order wins. This **symbol interposition** lets an LD_PRELOAD library replace a library function, and it also lets the executable\'s own definitions win.',
    ],
    terms: [
      { term: 'Dynamic loader (dynamic linker)', meaning: 'ld-linux-x86-64.so.2: maps shared libraries, applies run-time relocations and resolves symbols before main.' },
      { term: 'PT_INTERP', meaning: 'The program header naming the dynamic loader the kernel must start for this program.' },
      { term: 'NEEDED', meaning: 'A .dynamic entry naming a shared library the program needs (readelf -d).' },
      { term: 'Run-time relocation', meaning: 'A relocation in .rela.dyn or .rela.plt that the loader applies when the program starts.' },
      { term: 'ASLR', meaning: 'Address space layout randomisation: new base addresses for the program, libraries and stack on each run.' },
      { term: 'vDSO', meaning: 'linux-vdso.so.1: a tiny library the kernel maps into every process; no such file exists on disk.' },
      { term: 'Symbol interposition', meaning: 'A definition found earlier in the loader\'s search order (the executable, or an LD_PRELOAD library) wins over a library\'s.' },
    ],
    program: {
      realOnly: true,
      note: 'dl_iterate_phdr asks the loader for every object it has mapped into this process and calls show once for each. The program prints their names in order (the main program has an empty name), and checks that the loader\'s own base address equals AT_BASE, the value the kernel passed when it started the loader. Base addresses themselves are not printed: ASLR changes them on every run.',
      code: C`#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <link.h>
#include <sys/auxv.h>

// Called once for every object the dynamic loader has mapped into this process.
static int show(struct dl_phdr_info *info, size_t size, void *data) {
    (void)size;
    const char *slash = strrchr(info->dlpi_name, '/');
    printf("%d. %s\n", ++*(int *)data,
           info->dlpi_name[0] == '\0' ? "(the program itself)" : slash ? slash + 1 : info->dlpi_name);
    if (strstr(info->dlpi_name, "ld-linux"))
        printf("   its base equals AT_BASE from the kernel: %s\n", info->dlpi_addr == getauxval(AT_BASE) ? "yes" : "no");
    return 0;                        // 0 = keep going
}

int main(void) {
    int n = 0;
    puts("objects the dynamic loader has mapped into this process:");
    dl_iterate_phdr(show, &n);
    return 0;
}
`,
    },
    internals: [
      '**Start.** `readelf -lW hello` shows `INTERP 0x000318 ...` followed by `[Requesting program interpreter: /lib64/ld-linux-x86-64.so.2]`, and `readelf -dW hello` shows `(NEEDED) Shared library: [libc.so.6]`. `ldd hello` lists `linux-vdso.so.1`, `libc.so.6 => /lib/x86_64-linux-gnu/libc.so.6` and `/lib64/ld-linux-x86-64.so.2`, each with an address that changes from run to run.',
      '**Map and hand over.** `LD_DEBUG=libs` makes the loader describe its work on stderr: `find library=libc.so.6 [0]; searching`, `search cache=/etc/ld.so.cache`, `trying file=/lib/x86_64-linux-gnu/libc.so.6`, then `calling init: /lib/x86_64-linux-gnu/libc.so.6`, `initialize program: ./prog` and `transferring control: ./prog`. `LD_DEBUG=bindings` shows each name it resolves, for example `binding file ./prog [0] to /lib/x86_64-linux-gnu/libc.so.6 [0]: normal symbol \'puts\' [GLIBC_2.2.5]`.',
      '**Look up.** Names are searched in the **global scope** order: the executable first, then its NEEDED libraries breadth-first, with `LD_PRELOAD` libraries inserted right after the executable. The first definition found wins. That is how a preloaded library can replace a library function, and why a program that defines a function with a library function\'s name silently replaces it (see Debug).',
      '**Rebase.** Details (optional): the loader also handles `R_X86_64_RELATIVE` relocations, which add the load base to pointers stored in a PIE (for example in `.init_array`). `readelf -rW` on the module\'s two-file program lists three of them in `.rela.dyn`.',
    ],
    experiments: [
      'Example 1: `readelf -lW hello | grep interpreter` prints `[Requesting program interpreter: /lib64/ld-linux-x86-64.so.2]`. The kernel starts that file first. The loader then maps hello\'s libraries and jumps to hello\'s `_start`.',
      'Example 2: `readelf -dW hello` lists one `NEEDED` entry, `[libc.so.6]`. It names a library, not a path. The loader finds the file through its cache, /etc/ld.so.cache (`LD_DEBUG=libs` shows `trying file=/lib/x86_64-linux-gnu/libc.so.6`).',
      'Example 3: run `ldd hello` twice. The three addresses differ each time: ASLR. `linux-vdso.so.1` has no `=>` path because no such file exists. The kernel maps it into every process to make calls such as clock_gettime faster.',
      'Run the program. The loader itself appears last in the list, after libc, although the kernel mapped it before any library.',
    ],
    debug: {
      brief: 'Someone adds a logging helper to a program: `int puts(const char *s) { (void)s; return 0; }`, meant to "send text to a log server later". main still calls `printf("hello from main\\n");` and `printf("value = %d\\n", 42);`. Built with gcc 13.3, the program now prints only `value = 42`. Where did the greeting go?',
      hint: 'gcc rewrites printf("text\\n") with no conversions into a cheaper call. Which one? And which definition of that function is found first?',
      rootCause: 'gcc replaces printf("hello from main\\n") with puts("hello from main"), even at -O0. The executable defines its own global puts, and the executable comes first in symbol lookup, so the call goes to the do-nothing function. printf("value = %d\\n", 42) has a conversion, stays a printf call, and prints. Defining a function with the name of a standard library function is undefined behaviour in C (the name is reserved).',
      fix: 'Rename the helper (log_puts) or make it static. To intercept a library function on purpose, use LD_PRELOAD or the linker option --wrap=puts, and remember that the compiler may change which function is called.',
    },
    quiz: [
      { q: 'Which program maps a dynamically linked executable\'s shared libraries before main runs?', options: ['The dynamic loader named in PT_INTERP', 'The kernel, by reading NEEDED itself', 'gcc, when the program is built', 'main, on its first call to printf'], answer: 0, explain: 'The kernel maps only the program and its interpreter, /lib64/ld-linux-x86-64.so.2; the loader maps the libraries.' },
      { q: 'Where does the loader find the list of libraries a program needs?', options: ['NEEDED entries in the .dynamic section', 'The section header table', '.symtab', 'The PATH environment variable'], answer: 0, explain: 'readelf -d shows them, for example (NEEDED) Shared library: [libc.so.6].' },
      { q: 'Why could the linker not write libc\'s addresses into the program?', options: ['libc is loaded at a different address on each run (ASLR)', 'The linker does not know libc exists', 'Addresses must be stored in big-endian order', 'libc has no symbol table'], answer: 0, explain: 'The address is chosen when the program starts, so only the loader can fill it in.' },
      { q: 'An executable and libc both define a global function puts. Which one does a call from the executable reach?', options: ['The executable\'s own puts', 'libc\'s puts', 'Whichever is smaller', 'Neither: the link fails'], answer: 0, explain: 'The executable is first in the global lookup order, so its definition interposes on libc\'s.' },
    ],
    practical: { task: 'Which program on x86-64 Linux maps the shared libraries before main runs? Give its file name.', accept: ['ld-linux-x86-64.so.2', '/lib64/ld-linux-x86-64.so.2', 'ld.so', 'the dynamic loader'], hint: 'It is named in PT_INTERP.', explain: 'The kernel runs the interpreter named in PT_INTERP: /lib64/ld-linux-x86-64.so.2.' },
  }),

  L({
    id: 'm4-gotplt.2', title: 'GOT',
    summary: 'The Global Offset Table is a table of addresses in a data page. The loader fills it, and the code reads library addresses from it.',
    prerequisites: ['m4-gotplt.1'],
    intro: [
      'Code pages are mapped read-only and executable, and every process using a library shares the same physical pages of its code. **So the loader never patches addresses into code.** The program reads each library address from a table of 8-byte pointers in a writable data page instead: the **Global Offset Table (GOT)**. Think of an address book on the fridge: the code never changes, it just looks up the current number.',
      'The linker reserves one **GOT slot** per external name and leaves a run-time relocation for it: **R_X86_64_GLOB_DAT** for a variable or a function whose address is taken, **R_X86_64_JUMP_SLOT** for a function that is called. At start-up the loader looks each name up and writes the address into the slot. The code reaches the slot with a RIP-relative instruction. The linker can compute that distance, because the GOT is part of the same file as the code.',
      'Once filled, the slots never need writing again. With **full RELRO** (Ubuntu\'s default, because it links with `-z relro -z now`), the loader makes the GOT read-only before main runs, so a bug cannot overwrite it to redirect calls.',
      'The glibc function **dladdr** reports which loaded file contains an address. The program uses it to show where the GOT slot for puts points.',
    ],
    terms: [
      { term: 'GOT', meaning: 'Global Offset Table: a data table of addresses, one 8-byte slot per external function or variable, filled at run time.' },
      { term: 'GOT slot', meaning: 'One 8-byte entry of the GOT, holding the address of one symbol.' },
      { term: 'R_X86_64_GLOB_DAT', meaning: 'Run-time relocation: write the address of a symbol into a GOT slot.' },
      { term: 'R_X86_64_JUMP_SLOT', meaning: 'Run-time relocation that fills the GOT slot used to call a function.' },
      { term: 'Full RELRO', meaning: '-z relro with -z now: every slot is filled before main, then the GOT is made read-only.' },
      { term: 'dladdr', meaning: 'glibc function that tells which loaded file (and which symbol) contains a given address.' },
    ],
    program: {
      realOnly: true,
      note: 'The expression (uintptr_t)puts compiles to a load from a GOT slot (objdump: mov rax,QWORD PTR [rip+...] # <puts@GLIBC_2.2.5>), which the loader filled through an R_X86_64_GLOB_DAT relocation. dladdr reports which file contains that address, and dlsym asks the loader to look puts up by name. Watch the last line: the value read from the GOT is exactly the loader\'s answer. No address is printed, because ASLR changes it on every run.',
      code: C`#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <stdint.h>
#include <dlfcn.h>

int main(void) {
    uintptr_t p = (uintptr_t)puts;          // the address of puts: the code loads it from a GOT slot
    uintptr_t q = (uintptr_t)dlsym(RTLD_DEFAULT, "puts");   // ask the loader to look puts up by name
    Dl_info lib, self;
    if (!dladdr((void *)p, &lib) || !dladdr((void *)(uintptr_t)main, &self)) return 1;
    const char *slash = strrchr(lib.dli_fname, '/');
    printf("puts is in: %s\n", slash ? slash + 1 : lib.dli_fname);
    printf("same file as main: %s\n", lib.dli_fbase == self.dli_fbase ? "yes" : "no");
    printf("GOT value equals the loader's lookup by name: %s\n", p == q ? "yes" : "no");
    return 0;
}
`,
    },
    internals: [
      '**Link.** In the module\'s two-file program, `.rela.dyn` lists `R_X86_64_GLOB_DAT` slots for `__libc_start_main`, `__gmon_start__`, `__cxa_finalize` and two `_ITM_` names, and `.rela.plt` lists `0000000000003fd0 ... R_X86_64_JUMP_SLOT ... printf@GLIBC_2.2.5 + 0`. All these slots are in `.got` (address 0x3fb8, 0x48 bytes, flags WA).',
      '**Read.** For the program above, `objdump -d -M intel` shows main reading the slot: `11e4: 48 8b 05 f5 2d 00 00 mov rax,QWORD PTR [rip+0x2df5] # 3fe0 <puts@GLIBC_2.2.5>`, and `readelf -rW` shows the matching entry: `0000000000003fe0 ... R_X86_64_GLOB_DAT ... puts@GLIBC_2.2.5 + 0`. The instruction loads the 8 bytes stored at 0x3fe0, not the address 0x3fe0 itself.',
      '**Fill, then lock.** With Ubuntu\'s default `-z now`, `readelf -dW` shows `(FLAGS) BIND_NOW` and `(FLAGS_1) Flags: NOW PIE`: the loader fills every slot before main. gdb (ASLR off, base 0x555555554000) confirms it for a program that calls puts: at the first line of main, `x/gx 0x555555557fd0` already shows `0x00007ffff7c879d0`, and `info symbol` says `puts in section .text of /lib/x86_64-linux-gnu/libc.so.6`. The `GNU_RELRO` segment covers the whole `.got`, so the loader then makes it read-only. A test program that wrote to its puts slot was killed with SIGSEGV.',
      '**Lazy layout.** Details (optional): built with `-Wl,-z,lazy`, the same program has no BIND_NOW flag, and the linker splits the table: `.got` (inside GNU_RELRO) for GLOB_DAT slots and `.got.plt` (outside it, still writable) for JUMP_SLOT slots, starting with three reserved entries. The next lesson shows why those slots stay writable.',
    ],
    experiments: [
      'Example 1: `readelf -rW` on a program that calls puts (default build) shows `.rela.plt` with one entry, `0000000000003fd0 0000000300000007 R_X86_64_JUMP_SLOT ... puts@GLIBC_2.2.5 + 0`. Read it as "write the address of puts into the slot at 0x3fd0". Type 7 is JUMP_SLOT; 3 is the index of puts in .dynsym.',
      'Example 2: `readelf -SW` on the default build lists `.got PROGBITS 0000000000003fb8 002fb8 000048 08 WA`. 0x48 = 72 bytes = nine 8-byte slots (ES 08) of writable data. The slot 0x3fd0 is the fourth (0x3fd0 − 0x3fb8 = 0x18 = 3 × 8).',
      'Example 3: under gdb, at the first line of main of the default build, `x/gx 0x555555557fd0` gives `0x00007ffff7c879d0`, an address in libc. The program has not called puts yet, but the slot is already filled: BIND_NOW.',
      'Run the program. Why is "same file as main" no, although the address came from a slot inside the program\'s own GOT?',
    ],
    debug: {
      brief: 'A student reads `0000000000003fd0 ... R_X86_64_JUMP_SLOT ... puts` in readelf -r, and writes a test that stores a new value at load base + 0x3fd0 to redirect puts. On Ubuntu the store kills the program with SIGSEGV. Rebuilt with -Wl,-z,lazy (where readelf gives the slot as 0x4000), the same kind of store succeeds. What protects the slot in the default build?',
      hint: 'Compare the GNU_RELRO program header with the address of the slot, and look for BIND_NOW in readelf -d.',
      rootCause: 'Ubuntu links with -z relro -z now (full RELRO). Every GOT slot, including JUMP_SLOT ones, lies inside the GNU_RELRO range (0x3db8 to 0x4000), and because all slots are filled before main, the loader makes that range read-only. With -z lazy the JUMP_SLOT slots move to .got.plt, outside GNU_RELRO, because they must stay writable for lazy binding.',
      fix: 'Nothing to fix in the program: this is the protection working. To redirect a library function on purpose, use LD_PRELOAD or the linker option --wrap, not writes into the GOT.',
    },
    quiz: [
      { q: 'Why does code read library addresses from the GOT instead of having them patched into the instructions?', options: ['Code pages stay read-only and shared; only the data page holding the GOT is written', 'Direct calls are not supported on x86-64', 'The GOT is faster than a direct call', 'To save memory in libc'], answer: 0, explain: 'The loader writes addresses into data, so the code itself never changes.' },
      { q: 'readelf -d shows FLAGS BIND_NOW. When is the GOT slot for puts filled?', options: ['Before main runs', 'On the first call to puts', 'At link time', 'Never: puts is linked statically'], answer: 0, explain: 'BIND_NOW makes the loader process all JUMP_SLOT relocations at start-up.' },
      { q: 'Which run-time relocation type fills the slot read by `(uintptr_t)puts` in a PIE?', options: ['R_X86_64_GLOB_DAT', 'R_X86_64_PC32', 'R_X86_64_PLT32', 'R_X86_64_RELATIVE'], answer: 0, explain: 'readelf -r showed R_X86_64_GLOB_DAT for puts at 0x3fe0. PC32 and PLT32 are applied by ld, not by the loader; RELATIVE only adds the load base.' },
      { q: 'With full RELRO, what happens if the program writes to a GOT slot after start-up?', options: ['It is killed with SIGSEGV: the page is read-only', 'The write succeeds and redirects the call', 'The loader restores the old value', 'The write is silently ignored'], answer: 0, explain: 'The loader made the GNU_RELRO range read-only after filling it, so the MMU rejects the store.' },
    ],
    practical: { task: 'readelf -SW shows `.got PROGBITS 0000000000003fb8 002fb8 000048 08 WA`. How many 8-byte slots does this GOT have?', accept: ['9', 'nine'], hint: 'The size column is in hex.', explain: '0x48 = 72 bytes, and 72 / 8 = 9 slots.' },
  }),

  L({
    id: 'm4-gotplt.3', title: 'PLT',
    summary: 'A call to a library function goes to a small stub, the PLT entry. The stub jumps to whatever address the function\'s GOT slot holds.',
    prerequisites: ['m4-gotplt.2'],
    intro: [
      'A `call` instruction holds a fixed 32-bit distance, written by the linker. The linker cannot know the distance to puts in libc, so it points the call at a small stub inside the program: the **PLT** (Procedure Linkage Table) entry `puts@plt`. The stub is one jump: `jmp QWORD PTR [GOT slot of puts]`. **Wherever the slot points, execution goes.** The stub is a signpost; the GOT slot is the arrow painted on it.',
      'Ubuntu\'s gcc compiles with `-fcf-protection` (Intel CET), so every place an indirect jump may land starts with an **endbr64** instruction. The linker then puts the stubs your code calls in a section named .plt.sec: each one is `endbr64`, then `jmp QWORD PTR [rip+...]`. A separate `.plt` section holds the extra code used only by lazy binding. Its first entry, **PLT0**, leads into the loader.',
      'The slot can be filled at two times. With immediate binding (**BIND_NOW**, Ubuntu\'s default), the loader fills it before main, so the stub jumps straight to puts. With **lazy binding** (only if you link with `-Wl,-z,lazy`), the slot first points back into `.plt`. The first call then passes through a **resolver** in the loader, which looks puts up, writes its address into the slot and continues to puts. Every later call takes the direct path.',
    ],
    terms: [
      { term: 'PLT', meaning: 'Procedure Linkage Table: code stubs that jump through GOT slots. foo@plt is the stub for foo.' },
      { term: '.plt.sec', meaning: 'The second PLT used with -fcf-protection (default in Ubuntu\'s gcc): the stubs your code calls, each starting with endbr64.' },
      { term: 'endbr64', meaning: 'CET instruction marking a valid target of an indirect jump or call. On CPUs without CET it does nothing.' },
      { term: 'Lazy binding', meaning: 'Resolve a function the first time it is called (link with -Wl,-z,lazy).' },
      { term: 'BIND_NOW', meaning: 'Resolve all functions at load time, before main (-z now, Ubuntu\'s default; or LD_BIND_NOW=1 at run time).' },
      { term: 'PLT0', meaning: 'The first entry of .plt: pushes GOT[1] and jumps to GOT[2], the loader\'s resolver.' },
      { term: 'Resolver', meaning: '_dl_runtime_resolve in ld-linux-x86-64.so.2: finds a symbol on its first call and writes it into the GOT slot.' },
    ],
    lab: { id: 'm4-plt', props: { mode: 'lazy' }, caption: 'Real values from gdb 15.1 on a program built with -Wl,-z,lazy (gcc 13.3). Step the first call to puts through puts@plt, the GOT slot, PLT0 and the resolver, watch the slot get rewritten, then see the second call jump straight to libc. Switch to "now" mode for Ubuntu\'s default.' },
    program: {
      note: 'A model of lazy binding in plain C, using the real addresses gdb showed for a program built with -Wl,-z,lazy (load base 0x555555554000, ASLR off). got_puts plays the GOT slot, puts_plt the stub, resolver the loader\'s _dl_fixup. Step it: the first call finds the slot still pointing into .plt and goes through the resolver, which rewrites the slot; the second call jumps straight to libc.',
      code: C`#include <stdio.h>

// A model of lazy binding with the real addresses gdb showed (gcc -Wl,-z,lazy, ASLR off).
unsigned long got_puts = 0x555555555030;        // GOT slot: first points back into .plt

void resolver(void) {                           // the loader's _dl_fixup, in one line
    got_puts = 0x7ffff7c879d0;                  // puts in libc.so.6
    printf("  resolver: slot := 0x%lx\n", got_puts);
}

void puts_plt(const char *s) {                  // puts@plt: jmp [got_puts]
    printf("  puts@plt jumps to 0x%lx\n", got_puts);
    if (got_puts == 0x555555555030)             // landed in .plt: push 0, jmp PLT0
        resolver();
    printf("%s\n", s);                          // puts itself runs
}

int main(void) {
    puts_plt("first call");
    puts_plt("second call");
    return 0;
}
`,
    },
    internals: [
      '**Call the stub.** The real program is `puts("first call"); puts("second call");`. `objdump -d -M intel` of the default build shows both calls as `e8 .. .. .. .. call 1050 <puts@plt>`, and the stub in .plt.sec: `1050: f3 0f 1e fa endbr64` / `1054: ff 25 76 2f 00 00 jmp QWORD PTR [rip+0x2f76] # 3fd0 <puts@GLIBC_2.2.5>`. The slot 0x3fd0 is the JUMP_SLOT from the previous lesson, already filled by the loader (BIND_NOW).',
      '**Lazy entry.** The .plt section (in the default build too) holds PLT0 and one lazy entry: `1020: push QWORD PTR [rip+0x2f9a] # 3fc0 <_GLOBAL_OFFSET_TABLE_+0x8>`, `1026: jmp QWORD PTR [rip+0x2f9c] # 3fc8 <_GLOBAL_OFFSET_TABLE_+0x10>`, then `1030: endbr64`, `1034: push 0x0`, `1039: jmp 1020`. With BIND_NOW they are never used. Built with `-Wl,-z,lazy`, the stub jumps through `[rip+0x2fa6] # 4000` in .got.plt instead, and gdb shows that slot holding `0x0000555555555030` (the lazy entry at .plt+0x10) at the start of main.',
      '**Resolve.** On the lazy path the entry pushes 0 (the index of puts in .rela.plt) and jumps to PLT0. PLT0 pushes GOT[1] (the loader\'s record for this program, its link_map) and jumps to GOT[2], `_dl_runtime_resolve_xsave` in ld-linux-x86-64.so.2. That saves registers and calls `_dl_fixup`, which looks puts up, writes the result into the slot and jumps to it. Before the second call gdb shows the slot holding `0x00007ffff7c879d0`, puts in libc.so.6.',
      '**Other stubs.** Details (optional): `.plt.got` holds stubs for functions that also have a GLOB_DAT slot, such as `__cxa_finalize@plt` (`jmp QWORD PTR [rip+0x2fae] # 3ff8`). Setting `LD_BIND_NOW=1` makes the loader bind everything at start-up, even in a lazily linked program.',
    ],
    experiments: [
      'Example 1: `115b: e8 f0 fe ff ff call 1050 <puts@plt>`. The displacement f0 fe ff ff is 0xfffffef0 = −0x110. The next instruction is at 0x1160, and 0x1160 − 0x110 = 0x1050: the call reaches the stub, not puts.',
      'Example 2: `1054: ff 25 76 2f 00 00 jmp QWORD PTR [rip+0x2f76]`. The next instruction is at 0x105a, and 0x105a + 0x2f76 = 0x3fd0, the GOT slot of puts. The jump reads 8 bytes from there and goes to that address.',
      'Example 3: in the lazy build, gdb at the first line of main shows the slot at 0x555555558000 holding `0x0000555555555030`; before the second call it holds `0x00007ffff7c879d0`. In the default build the slot already holds `0x00007ffff7c879d0` at the first line of main.',
      'In the lab, switch between lazy and now mode. In which mode is the first call slower?',
    ],
    debug: {
      brief: 'A student extends the lazy-binding model, but now the resolver line is printed before every call, not just the first. Run it and compare with the program above.',
      code: C`#include <stdio.h>

unsigned long got_puts = 0x555555555030;        // GOT slot: first points back into .plt

void resolver(void) {
    unsigned long got_puts = 0x7ffff7c879d0;    // look up puts and "store" it
    printf("  resolver: slot := 0x%lx\n", got_puts);
}

void puts_plt(const char *s) {
    if (got_puts == 0x555555555030)
        resolver();
    printf("%s\n", s);
}

int main(void) {
    puts_plt("first call");
    puts_plt("second call");
    puts_plt("third call");
    return 0;
}
`,
      hint: 'Which variable does the assignment in resolver change? Look at the Variables panel after the first call.',
      rootCause: 'resolver declares a new local variable named got_puts that hides the global slot. The address is stored in the local, which disappears when resolver returns, so the real slot keeps pointing into .plt and every call takes the slow path again. The real resolver must write into the program\'s GOT slot, which is why that slot must be writable under lazy binding.',
      fix: 'Assign to the global: got_puts = 0x7ffff7c879d0; (remove unsigned long in resolver).',
    },
    quiz: [
      { q: 'With Ubuntu\'s gcc 13.3 (-fcf-protection on by default), what is the first instruction of each stub in .plt.sec?', options: ['endbr64', 'push 0x0', 'jmp QWORD PTR [rip+...]', 'ret'], answer: 0, explain: 'objdump shows 1050: endbr64, then 1054: jmp QWORD PTR [rip+0x2f76].' },
      { q: 'With lazy binding (-Wl,-z,lazy), where does the GOT slot of puts point before the first call?', options: ['Back into the PLT (a stub that pushes the relocation index)', 'To puts in libc', 'To address 0', 'To main'], answer: 0, explain: 'gdb showed 0x555555555030: the entry at .plt+0x10 that pushes 0 and jumps to PLT0 and the resolver.' },
      { q: 'A default Ubuntu build (BIND_NOW) calls puts twice. How many times does the loader\'s resolver run for puts during these calls?', options: ['0: the slot was filled before main', '1: on the first call', '2: on every call', 'It depends on ASLR'], answer: 0, explain: 'With BIND_NOW the loader resolved puts at start-up; both calls go stub → libc directly.' },
      { q: 'Why does `call puts` in main go to puts@plt rather than straight to libc?', options: ['A call holds a fixed distance written at link time, and libc\'s address is only known at run time', 'puts is a macro', 'x86-64 cannot call code in another file', 'The PLT is faster than a direct call'], answer: 0, explain: 'The linker can compute the distance to a stub inside the program; the stub then jumps through the GOT slot that the loader fills.' },
    ],
    practical: { task: 'In the model, change the initial value of got_puts to 0x7ffff7c879d0, as BIND_NOW does. How many resolver lines are printed now?', accept: ['0', 'zero', 'none'], hint: 'puts_plt calls resolver only while the slot still points into .plt.', explain: 'The slot already holds the libc address, so both calls jump straight to puts: no resolver lines, like Ubuntu\'s default build.' },
  }),
];
