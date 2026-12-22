import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 4, status: 'ready' });
const C = String.raw;

// m4-elfsec split into its two objectives: sections (the linker's and tools' view) and LOAD segments
// (the kernel's and loader's view). Tool output is from gcc 13.3 / binutils 2.42 on x86-64 Ubuntu 24.04,
// for the module's hello.c (n = 13 + 5, printed with printf).
export const parts: Lesson[] = [
  L({
    id: 'm4-elfsec.1', title: 'ELF sections',
    summary: 'An ELF file is cut into named sections, each with a type and flags. The section header table lists them all.',
    prerequisites: ['m4-objfile', 'm4-linking'],
    intro: [
      'Object files and executables on Linux use the **ELF** format. Every ELF file starts with an **ELF header**, 64 bytes on 64-bit systems. Its first four bytes are the magic number `7f 45 4c 46` ("\\x7fELF"). The header records the class (64-bit), the byte order (little-endian), the file type, the machine (x86-64), the **entry point** address and where the header tables are.',
      'After the header, the file is cut into sections, like a binder with labelled tabs. Each **section** holds one kind of content: `.text` machine code, `.rodata` constants such as string literals, `.data` initialised global and static variables, `.bss` zero-initialised ones, `.symtab` the symbol table. The **section header table** at the end of the file lists every section with its name, type, flags, address, file offset and size. `readelf -S` prints it.',
      'The **section flags** say what a section needs at run time: A (alloc) means it occupies memory, W writable, X executable. **A section without the A flag is never placed in memory.** `.symtab` is one: it exists only for tools like the linker, `nm` and gdb. That is why **strip** can remove it and the program still runs.',
      'A section of type **NOBITS** (`.bss`) takes no bytes in the file. Zeros need no storage, only a size.',
    ],
    terms: [
      { term: 'ELF', meaning: 'Executable and Linkable Format: the file format of object files, executables and shared libraries on Linux.' },
      { term: 'ELF header', meaning: 'The first bytes of every ELF file: magic, class, byte order, type, machine, entry point, table locations.' },
      { term: 'Section', meaning: 'A named part of an ELF file with one kind of content, such as .text (code) or .rodata (constants).' },
      { term: 'Section header table', meaning: 'The list of sections (name, type, flags, address, file offset, size), read by linkers, debuggers, readelf and objdump.' },
      { term: 'Section flags', meaning: 'A = occupies memory at run time (alloc), W = writable, X = executable.' },
      { term: 'NOBITS', meaning: 'The section type of .bss: a size in memory, no bytes in the file.' },
      { term: 'Entry point', meaning: 'The address where execution starts: _start, not main.' },
      { term: 'strip', meaning: 'Removes symbol tables and debug sections from an ELF file to make it smaller.' },
    ],
    lab: { id: 'm4-elf', props: { file: 'exe' }, caption: 'The real sections of the hello executable (readelf, binutils 2.42). Click any section to see its type, flags, file offset and size. Find .bss (NOBITS) and .symtab (no A flag).' },
    program: {
      realOnly: true,
      note: 'The program reads its own executable (/proc/self/exe) into an array and walks the section header table using the structures from <elf.h>. For five sections it prints the type and the flags A (alloc), W (write) and X (execute). The section names are stored as strings in another section (.shstrtab); each header holds only an offset into it. Watch .text (A-X: code), .data and .bss (AW-), .bss being NOBITS, and .symtab with no flags at all.',
      code: C`#include <stdio.h>
#include <string.h>
#include <elf.h>

static unsigned char f[1 << 20];             // room for this program's whole file

int main(void) {
    FILE *fp = fopen("/proc/self/exe", "rb");   // the running program's own ELF file
    if (!fp || fread(f, 1, sizeof f, fp) < sizeof(Elf64_Ehdr)) return 1;
    fclose(fp);
    Elf64_Ehdr eh;
    Elf64_Shdr sh, names;                       // names: the section holding section names
    memcpy(&eh, f, sizeof eh);
    memcpy(&names, f + eh.e_shoff + eh.e_shstrndx * sizeof sh, sizeof sh);
    for (int i = 0; i < eh.e_shnum; i++) {
        memcpy(&sh, f + eh.e_shoff + i * sizeof sh, sizeof sh);
        const char *name = (const char *)f + names.sh_offset + sh.sh_name;
        if (strcmp(name, ".text") && strcmp(name, ".rodata") && strcmp(name, ".data")
            && strcmp(name, ".bss") && strcmp(name, ".symtab")) continue;
        printf("%-8s %-8s %c%c%c\n", name, sh.sh_type == SHT_NOBITS ? "NOBITS" : sh.sh_type == SHT_SYMTAB ? "SYMTAB" : "PROGBITS",
               sh.sh_flags & SHF_ALLOC ? 'A' : '-', sh.sh_flags & SHF_WRITE ? 'W' : '-', sh.sh_flags & SHF_EXECINSTR ? 'X' : '-');
    }
    return 0;
}
`,
    },
    internals: [
      '**Assemble.** The object file hello.o already has sections (`Type: REL (Relocatable file)`, 14 section headers), but every address is 0. In hello.o, `.text` is 0x37 bytes at file offset 0x40. Addresses are chosen only when the linker combines the sections of all input files into the executable\'s sections.',
      '**Header.** `readelf -hW hello` (gcc 13.3 on x86-64 Ubuntu): `Class: ELF64`, `Data: 2\'s complement, little endian`, `Type: DYN (Position-Independent Executable file)`, `Machine: Advanced Micro Devices X86-64`, `Entry point address: 0x1060`, `Start of section headers: 13976 (bytes into file)`, `Size of section headers: 64 (bytes)`, `Number of section headers: 31`. 13976 + 31 × 64 = 15960, exactly the file size: the section header table is the last thing in the file.',
      '**Sections.** `readelf -SW hello` (columns: name, type, address, file offset, size, flags): `.text PROGBITS 1060 001060 000120 AX`, `.rodata PROGBITS 2000 002000 00000c A`, `.data PROGBITS 4000 003000 000010 WA`, `.bss NOBITS 4010 003010 000008 WA`, `.symtab SYMTAB 0 003040 000360` (no flags). .bss and the next section, .comment, both start at file offset 0x3010: .bss uses none of the file. .symtab has address 0 because it is never loaded.',
    ],
    experiments: [
      'Example 1: `readelf -SW hello` shows `.text PROGBITS 0000000000001060 001060 000120 ... AX`. The code is 0x120 = 288 bytes, stored at file offset 0x1060, and will sit at address 0x1060 plus the load base. AX means: occupies memory, executable, not writable.',
      'Example 2: adding `static char buf[1 << 20];` (1 MiB, zero-initialised) grew the file only from 15 960 to 15 992 bytes. buf went into .bss (NOBITS, size 0x100020). `static char buf[1 << 20] = {1};` put it in .data instead, and the file became 1 064 584 bytes: every byte of an initialised array is stored.',
      'Example 3: `strip -o hello_s hello` removes .symtab, .strtab and similar sections. hello_s is 14 472 bytes instead of 15 960, `nm hello_s` says `no symbols`, and `./hello_s` still prints `n = 18`. Running a program does not need those sections.',
      'Run the program and match each line with the readelf -S rows quoted in Internals.',
    ],
    debug: {
      brief: 'A student adds one line, `static char buf[1 << 20] = {1};`, and the executable grows from 15 960 bytes to over 1 MB. Without the `= {1}` it grew by only 32 bytes. Is the compiler broken?',
      hint: 'Run readelf -S on both builds. In which section does buf end up each time, and what is that section\'s type?',
      rootCause: 'With an initialiser that is not all zeros, buf goes into .data (PROGBITS): its contents must be stored in the file, all 1 048 576 bytes, even though only the first is 1. A zero-initialised buf goes into .bss (NOBITS), which records only a size. gcc 13.3 builds confirm it: .data grows to 0x100020 bytes in one case, .bss in the other.',
      fix: 'Leave the array zero-initialised (static char buf[1 << 20];) and set the few non-zero values at run time, for example buf[0] = 1; at the start of main.',
    },
    quiz: [
      { q: 'What are the first four bytes of every ELF file?', options: ['7f 45 4c 46', '45 4c 46 00', 'cf fa ed fe', '4d 5a 90 00'], answer: 0, explain: '0x7f followed by the ASCII letters E, L, F.' },
      { q: 'Which section takes no bytes in the file?', options: ['.bss', '.data', '.rodata', '.text'], answer: 0, explain: '.bss has type NOBITS: zero-initialised data needs only a size, not stored zeros.' },
      { q: 'In `readelf -S hello`, .symtab has address 0 and no flags. What does that mean?', options: ['It is not loaded into memory when the program runs; only tools read it', 'It is loaded at address 0', 'It is empty', 'It is read-only code'], answer: 0, explain: 'Without the A (alloc) flag a section stays only in the file. That is why strip can remove it without breaking the program.' },
      { q: 'Which flags does readelf show for .data in hello?', options: ['WA', 'AX', 'A', 'WAX'], answer: 0, explain: '.data holds writable variables: alloc + write, not execute.' },
    ],
    practical: { task: 'readelf -SW hello shows `.bss NOBITS 0000000000004010 003010 000008 WA`. How many bytes of the file does .bss occupy?', accept: ['0', '0 bytes', 'zero', 'none'], hint: 'Look at the type, not the size column.', explain: 'NOBITS: the 8 bytes exist only in memory, where they are zero-filled. The next section, .comment, starts at the same file offset 0x3010.' },
  }),

  L({
    id: 'm4-elfsec.2', title: 'Load segments',
    summary: 'The loader maps an ELF file into memory as a few LOAD segments. Each segment groups the sections that need the same permissions.',
    prerequisites: ['m4-elfsec.1'],
    intro: [
      'Sections are fine-grained: hello has 31 of them. The kernel does not load them one by one. A second table, the **program header table**, right after the ELF header, describes **segments**. A **segment** is a range of the file mapped into memory as one piece with one set of permissions: R (read), W (write), E or X (execute). If sections are the tabs of a binder, segments are the few boxes the binder is packed into for the move.',
      'Entries of type LOAD, PT_LOAD in `<elf.h>`, say "map this range". hello has four: read-only headers, read+execute code, read-only constants, and read+write data. **The linker puts sections that need the same permissions into the same segment.** `readelf -lW` shows the mapping, for example `.text` inside the R E segment and `.data .bss` inside the RW one.',
      'Each segment has a FileSiz (bytes taken from the file) and a MemSiz (bytes it occupies in memory). When **FileSiz / MemSiz** differ and MemSiz is bigger, the rest is filled with zeros: that is how `.bss` gets its memory. Mapping works in whole pages; a **page** is 4096 bytes on x86-64 Linux. Other entries add information: `INTERP` names the dynamic loader, `GNU_STACK` asks for a non-executable stack, `GNU_RELRO` marks the **RELRO** range, data to make read-only after start-up.',
      'The kernel and the loader read only the program headers. Sections are for linkers and tools, which is why `strip` can remove the symbol table without changing how the program runs.',
    ],
    terms: [
      { term: 'Program header table', meaning: 'The list of segments (type, file offset, virtual address, file size, memory size, flags, alignment), read by the kernel and the dynamic loader.' },
      { term: 'Segment', meaning: 'A part of the file mapped into memory as one unit with one set of permissions (R, W, E).' },
      { term: 'PT_LOAD', meaning: 'The segment type that means "map this range into memory".' },
      { term: 'FileSiz / MemSiz', meaning: 'Bytes stored in the file vs bytes occupied in memory. MemSiz > FileSiz means the rest is zero-filled (.bss).' },
      { term: 'Page', meaning: 'The unit the MMU maps and protects: 4096 bytes on x86-64 Linux.' },
      { term: 'RELRO', meaning: 'Relocation read-only: once the loader has filled tables such as the GOT, it makes them read-only.' },
    ],
    lab: { id: 'm4-elf', props: { file: 'exe' }, caption: 'The real layout of the hello executable (readelf, binutils 2.42). See which sections sit inside which segment, step through what gets mapped and with which permissions, and convert a file offset into a virtual address.' },
    program: {
      realOnly: true,
      note: 'The program reads its own executable (/proc/self/exe), checks the ELF header (magic, class, type) and walks the program header table, printing the permissions of every LOAD segment. The static array zeros lives in .bss, so the RW segment needs more memory than it has bytes in the file. Addresses and sizes are not printed: they depend on the compiler version.',
      code: C`#include <stdio.h>
#include <string.h>
#include <elf.h>

static unsigned char f[1 << 20];             // room for this program's whole file
static int zeros[100];                       // in .bss: needs memory, but no bytes in the file

int main(void) {
    FILE *fp = fopen("/proc/self/exe", "rb");
    if (!fp || fread(f, 1, sizeof f, fp) < sizeof(Elf64_Ehdr)) return 1;
    fclose(fp);
    Elf64_Ehdr eh;
    Elf64_Phdr ph;
    memcpy(&eh, f, sizeof eh);
    printf("magic %02x %c%c%c, class %s, type %s\n", f[0], f[1], f[2], f[3],
           eh.e_ident[EI_CLASS] == ELFCLASS64 ? "ELF64" : "other", eh.e_type == ET_DYN ? "DYN (PIE)" : "other");
    for (int i = 0; i < eh.e_phnum; i++) {      // the program header table: one entry per segment
        memcpy(&ph, f + eh.e_phoff + i * sizeof ph, sizeof ph);
        if (ph.p_type != PT_LOAD) continue;
        printf("LOAD %c%c%c%s\n", ph.p_flags & PF_R ? 'R' : '-', ph.p_flags & PF_W ? 'W' : '-',
               ph.p_flags & PF_X ? 'X' : '-', ph.p_memsz > ph.p_filesz ? "  memsz > filesz: zero-filled .bss" : "");
    }
    return zeros[0];                         // 0: .bss starts zero-filled
}
`,
    },
    internals: [
      '**Group.** The linker packs sections into four LOAD segments (`readelf -lW hello`, gcc 13.3 / binutils 2.42): `LOAD 0x000000 0x...0000 FileSiz 0x000628 R`, `LOAD 0x001000 0x...1000 0x00018d R E`, `LOAD 0x002000 0x...2000 0x0000ec R`, `LOAD 0x002db8 0x...3db8 FileSiz 0x000258 MemSiz 0x000260 RW`, all with `Align 0x1000`. The last one is 8 bytes bigger in memory than in the file: that is `.bss` (size 8). The section-to-segment mapping lists segment 03 (R E) as `.init .plt .plt.got .plt.sec .text .fini` and segment 05 (RW) as `.init_array .fini_array .dynamic .got .data .bss`.',
      '**Map.** The kernel maps each segment in whole pages. For each segment, virtual address − file offset must be a multiple of the page size, and the address used at run time is **load base + p_vaddr**. hello is a PIE (`Type: DYN`), so the kernel chooses the base. Under gdb, which turns address randomisation off, it is typically 0x555555554000.',
      '**Protect.** The MMU enforces the segment flags page by page. Code is readable and executable but not writable, constants are only readable, data is readable and writable but not executable. `GNU_STACK` with flags RW keeps the stack non-executable. `GNU_RELRO` (offset 0x2db8, size 0x248, covering `.init_array .fini_array .dynamic .got`) tells the loader to make that range read-only once it has finished filling it.',
      '**No segments, no run.** Details (optional): an object file has no program headers at all: `readelf -lW hello.o` prints `There are no program headers in this file.` The kernel only runs ELF files of type EXEC or DYN that have them, so hello.o cannot be executed.',
    ],
    experiments: [
      'Example 1: `readelf -lW hello` maps segment 04 (flags R) to `.rodata .eh_frame_hdr .eh_frame`. The format string "n = %d\\n" lives in .rodata, so its page can be read but not written or executed.',
      'Example 2: convert a file offset to an address. `.data` is at file offset 0x3000, inside the RW segment, which starts at offset 0x2db8 and address 0x3db8. Its address is 0x3db8 + (0x3000 − 0x2db8) = 0x4000, matching the `.data` row of `readelf -S` (address 0x4000).',
      'Example 3: the RW segment has FileSiz 0x258 and MemSiz 0x260. The kernel maps 0x258 bytes from the file and adds 8 bytes of zeros: exactly the 8 bytes of .bss.',
      'Run the program. Which LOAD segment has memsz bigger than filesz, and which section causes it?',
    ],
    debug: {
      brief: 'A program crashes when it tries to capitalise a greeting. Run it: the first line prints, then the process dies.',
      code: C`#include <stdio.h>

int main(void) {
    char *greeting = "hello";      // points into .rodata
    printf("before: %s\n", greeting);
    greeting[0] = 'H';             // write into a read-only page
    printf("after: %s\n", greeting);
    return 0;
}
`,
      hint: 'In which section does gcc put string literals, and which permissions does the segment holding that section get?',
      rootCause: 'Modifying a string literal is undefined behaviour in C. With gcc on x86-64 Linux the literal is placed in .rodata, which lies in a LOAD segment mapped read-only (flags R). The store causes a page fault, and the kernel kills the process with SIGSEGV. gcc -Wall does not warn about it.',
      fix: 'Use a writable array initialised from the literal: char greeting[] = "hello"; Declaring pointers to literals as const char * makes the compiler reject the write.',
    },
    quiz: [
      { q: 'Which table does the kernel use to load a program?', options: ['The program header table (segments)', 'The section header table', 'The symbol table', '.dynamic only'], answer: 0, explain: 'The kernel only reads program headers. Section headers can even be removed.' },
      { q: 'A LOAD segment has FileSiz 0x258 and MemSiz 0x260. What fills the extra 8 bytes?', options: ['Zeros (.bss)', 'Leftover bytes from the previous program', 'The start of the next segment', 'The section header table'], answer: 0, explain: '.bss is NOBITS: it occupies memory but not file space, and the loader provides it zero-filled.' },
      { q: 'Why are .text and .data in different segments?', options: ['They need different permissions (R E vs RW)', 'ELF allows only one section per segment', '.data is never loaded', 'To keep the file sorted alphabetically'], answer: 0, explain: 'A segment has one set of permissions, so code and writable data must be separate.' },
      { q: 'A segment starts at file offset 0x2db8 and virtual address 0x3db8. Which virtual address does file offset 0x2f00 map to?', options: ['0x3f00', '0x2f00', '0x6cb8', '0x1148'], answer: 0, explain: 'Inside a segment, address − offset is constant: 0x3db8 − 0x2db8 = 0x1000, so 0x2f00 + 0x1000 = 0x3f00.' },
    ],
    practical: { task: 'The RW segment of hello starts at file offset 0x2db8 and virtual address 0x3db8. .data is at file offset 0x3000. What is its virtual address? (hex)', accept: ['0x4000', '4000'], hint: 'Add the offset of .data inside the segment to the segment\'s address.', explain: '0x3db8 + (0x3000 − 0x2db8) = 0x4000, the address readelf -S shows for .data.' },
  }),
];
