import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 4, status: 'ready' });
const C = String.raw;

// m4-reloc split into its two objectives: the symbol table (names, binding, resolution) and relocation
// (S + A - P). The example is the module's two-file program: main.c calls add() and reads counter, both
// defined in util.c, then calls printf. Tool output: gcc 13.3 / binutils 2.42 on x86-64 Ubuntu 24.04.
export const parts: Lesson[] = [
  L({
    id: 'm4-reloc.1', title: 'Symbol table',
    summary: 'The symbol table lists every name a file defines or uses. The linker matches each used name with exactly one definition.',
    prerequisites: ['m4-objfile', 'm4-linking', 'm1-endian'],
    intro: [
      'Each object file has a **symbol table (.symtab)**, the file\'s directory: the names it provides and the names it needs. Every entry describes one **symbol**: its **value** (an offset inside its section in a .o file, an address after linking), its **size**, its **type** (FUNC for a function, OBJECT for a variable, plus SECTION and FILE entries), its **binding** and its **section index** (Ndx). `readelf -s` prints the table. `nm` prints a shorter form using the **nm letters**: T for code, B for .bss, D for .data, U for undefined, upper case for global and lower case for local.',
      'The binding says who can see the name. **GLOBAL** names are visible to other files. **LOCAL** names are private to the file: a `static` function or variable gets LOCAL binding. **WEAK** names are global, but a normal definition may override them, or they may be missing.',
      'A name the file uses but does not define has section index **UND** (undefined). In main.o, `add`, `counter` and `printf` are UND.',
      '**Symbol resolution** is the linker\'s job of matching each undefined global name with one definition. Two normal (strong) global definitions of the same name are an error ("multiple definition"). A strong definition wins over a weak one. If no file or library defines the name, the link fails with "undefined reference", unless the reference is weak: then the name gets the value 0.',
    ],
    terms: [
      { term: 'Symbol table (.symtab)', meaning: 'The names a file defines and references, with value, size, type, binding and section.' },
      { term: 'Symbol', meaning: 'One named entry in the symbol table: a function, a variable, a section or a file name.' },
      { term: 'Binding', meaning: 'LOCAL (file-private), GLOBAL (visible to other files) or WEAK (global, but may be overridden or missing).' },
      { term: 'UND', meaning: 'The section index of an undefined symbol: used here, defined elsewhere.' },
      { term: 'Symbol resolution', meaning: 'The linker matching every undefined global symbol with exactly one definition.' },
      { term: 'nm letters', meaning: 'T/t: code (upper case = global, lower case = local), B/b: .bss, D/d: .data, U: undefined, w: weak undefined.' },
    ],
    program: {
      realOnly: true,
      note: 'The program reads its own executable (/proc/self/exe), finds the section of type SYMTAB and looks up five names in it. Watch the binding column: helper is LOCAL because it is static; main and counter are GLOBAL and defined; printf is still UND in the finished program (the C library defines it, at run time); __gmon_start__ is WEAK and UND, and the program links anyway. The linker records the library version in the name: printf@GLIBC_2.2.5.',
      code: C`#include <stdio.h>
#include <string.h>
#include <elf.h>

static unsigned char f[1 << 20];          // room for this program's whole file
int counter = 1;                          // a global variable, defined here
static int helper(void) { return 0; }     // static: private to this file

int main(void) {
    const char *want[] = { "main", "counter", "helper", "printf@GLIBC_2.2.5", "__gmon_start__" };
    FILE *fp = fopen("/proc/self/exe", "rb");
    if (!fp || fread(f, 1, sizeof f, fp) < sizeof(Elf64_Ehdr)) return 1;
    fclose(fp);
    Elf64_Ehdr eh;  Elf64_Shdr sh = {0}, str;  Elf64_Sym s;
    memcpy(&eh, f, sizeof eh);
    for (int i = 0; i < eh.e_shnum && sh.sh_type != SHT_SYMTAB; i++)   // find .symtab
        memcpy(&sh, f + eh.e_shoff + i * sizeof sh, sizeof sh);
    memcpy(&str, f + eh.e_shoff + sh.sh_link * sizeof str, sizeof str);   // its string table
    for (int w = 0; w < 5; w++)
        for (size_t k = 1; k < sh.sh_size / sizeof s; k++) {
            memcpy(&s, f + sh.sh_offset + k * sizeof s, sizeof s);
            if (strcmp((const char *)f + str.sh_offset + s.st_name, want[w])) continue;
            int t = ELF64_ST_TYPE(s.st_info), b = ELF64_ST_BIND(s.st_info), und = s.st_shndx == SHN_UNDEF;
            printf("%-19s %-6s %-6s %s\n", want[w], t == STT_FUNC ? "FUNC" : t == STT_OBJECT ? "OBJECT" : "NOTYPE",
                   b == STB_LOCAL ? "LOCAL" : b == STB_WEAK ? "WEAK" : "GLOBAL", und ? "UND" : "defined");
        }
    return helper() + counter - 1;
}
`,
    },
    internals: [
      '**Compile.** `readelf -sW main.o` (real): `1: FILE LOCAL ABS main.c`, `2: SECTION LOCAL 1 .text`, `3: SECTION LOCAL 5 .rodata`, `4: 0000000000000000 68 FUNC GLOBAL DEFAULT 1 main`, `5: NOTYPE GLOBAL DEFAULT UND add`, `6: NOTYPE GLOBAL DEFAULT UND counter`, `7: NOTYPE GLOBAL DEFAULT UND printf`. main\'s value is 0: it sits at offset 0 of .text, because nothing has been placed yet. The undefined names have type NOTYPE: main.o does not know what they are.',
      '**Resolve.** `readelf -sW util.o` gives `3: 0000000000000000 4 OBJECT GLOBAL DEFAULT 4 counter` and `4: 0000000000000000 39 FUNC GLOBAL DEFAULT 1 add`. The linker matches main.o\'s UND add and UND counter with these. After linking, `nm prog` shows real addresses: `000000000000118d T add`, `0000000000004014 B counter`, `0000000000001149 T main`, `U printf@GLIBC_2.2.5`. printf stays undefined: the C library is a shared library, found when the program starts.',
      '**Section symbols.** The string literal in main.c has no symbol of its own (gcc\'s local label .LC0 is not kept in the table). main.o refers to it through the **section symbol** `.rodata` (entry 3), plus an offset. A linked program also has a second, smaller table, `.dynsym`, holding only the names the dynamic loader needs. `strip` removes `.symtab` but keeps `.dynsym`.',
      '**Common symbols.** Details (optional): since gcc 10 the default is -fno-common, so a tentative definition `int counter;` written in two files is also a multiple-definition error (`(.bss+0x0): multiple definition of \'counter\'`). With -fcommon the old behaviour returns and the two are merged.',
    ],
    experiments: [
      'Example 1: `nm main.o` prints `U add`, `U counter`, `0000000000000000 T main`, `U printf`. main.o defines one global name (T: code) and uses three it does not define (U). Linking with util.o resolves add and counter.',
      'Example 2: two files both contain `void init(void) {}`. Linking them gives `b.c:(.text+0x0): multiple definition of \'init\'; ...a.c:(.text+0x0): first defined here`. Mark one of them `__attribute__((weak))` and the link succeeds: the strong definition wins.',
      'Example 3: `static int helper(void) { return 1; }` appears in `nm` as `t helper` (lower case) and in `readelf -s` as `FUNC LOCAL`. If another file declares `int helper(void);` and calls it, the link fails with `undefined reference to \'helper\'`. A LOCAL symbol never takes part in resolution.',
      'A weak reference that nothing defines gets the value 0. With `extern int maybe __attribute__((weak));`, the expression `&maybe == 0` is 1 in a program that does not define maybe. The C runtime uses this trick for `__gmon_start__` (`nm` shows `w __gmon_start__`).',
    ],
    debug: {
      brief: 'A program is split into main.c and util.c. util.c contains `static int helper(void) { return 1; }`; main.c declares `int helper(void);` and calls it. Both files compile, but `gcc main.c util.c` fails with `main.c:(.text+0x9): undefined reference to \'helper\'`. The function is clearly there. Why?',
      hint: 'Run nm on util.o. Is helper written with a capital T or a small t?',
      rootCause: 'static gives helper internal linkage, so util.o\'s symbol table lists it with LOCAL binding (nm: t helper). The linker only matches undefined names with GLOBAL or WEAK definitions, so main.o\'s UND helper has no match.',
      fix: 'Remove static from helper in util.c (and declare it in a shared header), or, if helper is meant to stay private, call a non-static function of util.c from main.c instead.',
    },
    quiz: [
      { q: 'A static function helper appears in main.o\'s symbol table. Which binding does it have?', options: ['LOCAL', 'GLOBAL', 'WEAK', 'UND'], answer: 0, explain: 'static gives internal linkage, which the symbol table records as LOCAL binding.' },
      { q: 'Two object files both define a global (strong) function named init. What does ld do?', options: ['Reports multiple definition of init', 'Uses the first one silently', 'Uses the bigger one', 'Renames one of them'], answer: 0, explain: 'Two strong definitions are an error. Only a weak definition may be overridden silently.' },
      { q: 'In `nm main.o`, what does `U counter` mean?', options: ['main.o uses counter but does not define it', 'counter is unsigned', 'counter is an unused variable', 'counter is in .bss'], answer: 0, explain: 'U = undefined here: the linker must find the definition in another file (util.o defines it, as B: .bss).' },
      { q: 'A program uses a weak reference that no file defines. What happens at link time?', options: ['It links, and the symbol\'s address is 0', 'undefined reference error', 'multiple definition error', 'The linker creates an empty function'], answer: 0, explain: 'An undefined weak symbol resolves to 0. Code tests its address before using it.' },
    ],
    practical: { task: 'In `readelf -sW main.o`, what does the Ndx column show for add?', accept: ['und', 'undef', 'undefined'], hint: 'main.o calls add but does not define it.', explain: 'UND: main.o only references add. The linker finds the definition in util.o (Ndx 1, its .text).' },
  }),

  L({
    id: 'm4-reloc.2', title: 'Relocation',
    summary: 'A relocation entry marks a hole in the code. The linker fills it with S + A − P, stored little-endian.',
    prerequisites: ['m4-reloc.1'],
    intro: [
      'When gcc compiles main.c, it does not know where add, counter or the format string will end up. It emits the instructions anyway, with a 4-byte field of zeros where the address or distance belongs: a blank on a form. For each blank it records a **relocation entry** in `.rela.text`: at this **offset**, apply this **type** of calculation with this **symbol** and this **addend**. x86-64 uses the **RELA** format, where every entry carries its addend explicitly.',
      'On x86-64 the two types you see most are **R_X86_64_PC32**, which stores the 32-bit distance from here to the symbol, and **R_X86_64_PLT32**, the same for calls. If a called function lives in a shared library, the PLT32 distance goes to a small stub instead, its PLT entry.',
      'The formula for both is **S + A − P**. The letters **S, A, P** stand for the symbol\'s final address, the addend stored in the entry, and the address of the 4 bytes being patched (the place). The result is stored as a signed 32-bit number in little-endian order.',
      'Calls and **RIP-relative addressing** both measure from the **end** of the instruction, the address of the next one. Here that is 4 bytes after the start of the field, which is why the addend is −4.',
    ],
    terms: [
      { term: 'Relocation entry', meaning: 'offset + type + symbol + addend: one hole for the linker (or the loader) to fill.' },
      { term: 'RELA', meaning: 'The relocation format whose entries carry an explicit addend (used on x86-64). Each entry is 24 bytes.' },
      { term: 'S, A, P', meaning: 'Symbol address, Addend, Place (address of the field being patched).' },
      { term: 'R_X86_64_PC32', meaning: 'Store S + A − P as a 32-bit signed PC-relative value.' },
      { term: 'R_X86_64_PLT32', meaning: 'Store L + A − P, where L is the symbol\'s PLT entry (or the symbol itself if it is defined in the output file).' },
      { term: 'RIP-relative addressing', meaning: 'x86-64 addressing mode [rip + disp32]: address = address of the next instruction + displacement.' },
    ],
    lab: { id: 'm4-link', caption: 'The real main.o + util.o link, focused on the relocation steps. For each hole, read P, S and A, compute S + A − P, and see the four little-endian bytes the linker wrote, exactly as objdump shows them in the final program.' },
    program: {
      note: 'Computes the four relocations of main.o exactly as GNU ld did. S and P are the real final addresses from objdump of the linked program (gcc 13.3, ld 2.42); each P is main\'s address 0x1149 plus the offset from readelf -r. Watch the printf line: its value is negative, and in two\'s complement the four bytes become ca fe ff ff.',
      code: C`#include <stdio.h>

// The linker's arithmetic for R_X86_64_PC32 / PLT32 relocations: value = S + A - P.
// The numbers are the real ones from linking main.o + util.o with gcc 13.3 / ld 2.42.
void patch(const char *what, long S, long A, long P) {
    long value = S + A - P;                     // a signed 32-bit displacement
    unsigned int u = (unsigned int)value;       // keep the low 32 bits (two's complement)
    printf("%-8s S=0x%lx P=0x%lx -> %ld -> bytes %02x %02x %02x %02x\n", what, S, P, value,
           u & 0xff, (u >> 8) & 0xff, (u >> 16) & 0xff, (u >> 24) & 0xff);
}

int main(void) {
    long text = 0x1149;                // where the linker placed main.o's .text (main)
    patch("add", 0x118d, -4, text + 0x17);       // call add          (field at main+0x17)
    patch("counter", 0x4014, -4, text + 0x20);   // mov edx,[counter] (field at main+0x20)
    patch(".rodata", 0x2004, -4, text + 0x2c);   // lea rax,[format]  (field at main+0x2c)
    patch("printf", 0x1050, -4, text + 0x39);    // call printf@plt   (field at main+0x39)
    return 0;
}
`,
    },
    internals: [
      '**Record.** `readelf -rW main.o` (real): `0000000000000017 0000000500000004 R_X86_64_PLT32 ... add - 4`, `0000000000000020 0000000600000002 R_X86_64_PC32 ... counter - 4`, `000000000000002c 0000000300000002 R_X86_64_PC32 ... .rodata - 4`, `0000000000000039 0000000700000004 R_X86_64_PLT32 ... printf - 4`. The Info column packs the symbol index (upper 32 bits: 5 = add in the symbol table) and the type (lower 32 bits: 2 = PC32, 4 = PLT32). gcc uses PLT32 for every call to a function defined elsewhere, even add: at compile time it cannot know whether add will come from another .o file or from a shared library.',
      '**Patch.** The call to add, worked through. main lands at 0x1149, so the field at main+0x17 is at P = 0x1160. add lands at S = 0x118d. S + A − P = 0x118d − 4 − 0x1160 = 0x29, stored little-endian as `29 00 00 00`. `objdump -d prog` shows `115f: e8 29 00 00 00 call 118d <add>`. Check from the CPU\'s side: the next instruction is at 0x1164, and 0x1164 + 0x29 = 0x118d. Because add ended up in the same program, the call goes straight to it.',
      '**Go backwards.** The printf call gives a negative value. S is printf\'s PLT entry at 0x1050 and P = 0x1182, so 0x1050 − 4 − 0x1182 = −310 = 0xfffffeca, stored as `ca fe ff ff` (`1181: e8 ca fe ff ff call 1050 <printf@plt>`). A signed 32-bit displacement reaches ±2 GiB. That is why the default **code model** (small) requires code and static data to fit within 2 GiB; bigger programs need `-mcmodel=medium` or `large`.',
      '**Hand over.** The linked program still contains relocations, but they are for the dynamic loader at run time, not for ld. `readelf -rW prog` shows `.rela.dyn` with `R_X86_64_RELATIVE` and `R_X86_64_GLOB_DAT` entries and `.rela.plt` with one `R_X86_64_JUMP_SLOT` for `printf@GLIBC_2.2.5`. The next lesson follows them.',
    ],
    experiments: [
      'Example 1: the counter read. The field is at main+0x20, so P = 0x1149 + 0x20 = 0x1169, and counter is at S = 0x4014. 0x4014 − 4 − 0x1169 = 0x2ea7, bytes `a7 2e 00 00`. objdump shows `1167: 8b 15 a7 2e 00 00 mov edx,DWORD PTR [rip+0x2ea7] # 4014 <counter>`.',
      'Example 2: the format string. P = 0x1149 + 0x2c = 0x1175, S = 0x2004 (the format string inside .rodata). 0x2004 − 4 − 0x1175 = 0xe8b, bytes `8b 0e 00 00`, matching `1172: 48 8d 05 8b 0e 00 00 lea rax,[rip+0xe8b]`. Here the field is not at the start of the instruction. The opcode bytes 48 8d 05 come first, and the field is the instruction\'s last 4 bytes.',
      'Example 3: the printf call. P = 0x1182, S = 0x1050 (printf@plt, before the code). 0x1050 − 4 − 0x1182 = −310, which as a 32-bit two\'s complement number is 0xfffffeca, stored little-endian as `ca fe ff ff`.',
      'Change text to 0x2000 in the program (as if main were placed elsewhere) and predict which values change: all four, because every P moves while S stays.',
      'In the lab, move .text and .rodata by the same amount. Why does the .rodata displacement stay the same?',
    ],
    debug: {
      brief: 'A student writing a tiny linker gets calls that land 4 bytes too far. Their patch function is below. Run it and compare with the correct bytes 29 00 00 00.',
      code: C`#include <stdio.h>

void patch(const char *what, long S, long A, long P) {
    long value = S - P;                         // "distance from here to the symbol"
    unsigned int u = (unsigned int)value;
    printf("%s -> %ld -> bytes %02x %02x %02x %02x\n", what, value,
           u & 0xff, (u >> 8) & 0xff, (u >> 16) & 0xff, (u >> 24) & 0xff);
    (void)A;
}

int main(void) {
    patch("add", 0x118d, -4, 0x1160);
    return 0;
}
`,
      hint: 'From which address does the CPU measure a call or RIP-relative displacement?',
      rootCause: 'The code ignores the addend A. The CPU adds the displacement to the address of the NEXT instruction, 4 bytes after the start of the 32-bit field. S − P = 0x2d (bytes 2d 00 00 00), so the call would land at 0x1164 + 0x2d = 0x1191, 4 bytes past add.',
      fix: 'Use the relocation formula exactly: value = S + A − P, with A = −4 from the relocation entry.',
    },
    quiz: [
      { q: 'S = 0x2004, A = −4, P = 0x1175. What 32-bit value is stored?', options: ['0xe8b', '0xe8f', '0x2004', '0x1175'], answer: 0, explain: '0x2004 − 4 − 0x1175 = 0xe8b (bytes 8b 0e 00 00).' },
      { q: 'Why is the addend −4 for these instructions?', options: ['RIP points to the end of the instruction, 4 bytes after the start of the 32-bit field', 'Because ints are 4 bytes', 'To skip the opcode', 'The ABI requires all addends to be −4'], answer: 0, explain: 'Here the field is the last 4 bytes of the instruction, and RIP-relative math starts from the next instruction.' },
      { q: 'With gcc 13.3 on x86-64 Linux, which relocation type does main.o use for `call add`, where add is defined in util.o?', options: ['R_X86_64_PLT32', 'R_X86_64_PC32', 'R_X86_64_64', 'R_X86_64_JUMP_SLOT'], answer: 0, explain: 'readelf -r main.o shows R_X86_64_PLT32 for add, the same as for printf. When the linker finds add in the program itself, it resolves the call directly to add.' },
      { q: 'A computed value S + A − P is −310. Which four bytes are stored?', options: ['ca fe ff ff', 'ff ff fe ca', '36 01 00 00', 'ca fe 00 00'], answer: 0, explain: '−310 in 32-bit two\'s complement is 0xfffffeca; little-endian puts the lowest byte first.' },
    ],
    practical: { task: 'Run the program. Which four bytes does it print for printf?', accept: ['ca fe ff ff', 'cafeffff', 'ca,fe,ff,ff'], hint: 'Look at the last line of output.', explain: '0x1050 − 4 − 0x1182 = −310 = 0xfffffeca, little-endian ca fe ff ff.' },
  }),
];
