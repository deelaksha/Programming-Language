// Real artifacts of compiling one small program, captured on x86-64 Linux with
// gcc (Ubuntu 13.3.0-6ubuntu2~24.04.2) 13.3.0, GNU ld 2.42, glibc. Commands are listed per stage.
// Regenerate by running the same commands; addresses and sizes differ between toolchain versions.
export const TOOLCHAIN = 'gcc 13.3.0 (Ubuntu 24.04), GNU ld 2.42, x86-64 Linux, -std=c17 -O0';
export const SRC = "#include <stdio.h>\n\n#define START 13\n\nint main(void) {\n    int n = START;\n    n = n + 5;\n    printf(\"n = %d\\n\", n);\n    return 0;\n}\n";
export const PRE_HEAD = "# 0 \"hello.c\"\n# 0 \"<built-in>\"\n# 0 \"<command-line>\"\n# 1 \"/usr/include/stdc-predef.h\" 1 3 4\n# 0 \"<command-line>\" 2\n# 1 \"hello.c\"\n# 1 \"/usr/include/stdio.h\" 1 3 4\n# 28 \"/usr/include/stdio.h\" 3 4\n";
export const PRE_LINES = 823;
export const PRE_PRINTF = 'extern int printf (const char *__restrict __format, ...);';
export const PRE_TAIL = `# 5 "hello.c"
int main(void) {
    int n = 13;
    n = n + 5;
    printf("n = %d\\n", n);
    return 0;
}`;
export const ASM = "\t.file\t\"hello.c\"\n\t.intel_syntax noprefix\n\t.text\n\t.section\t.rodata\n.LC0:\n\t.string\t\"n = %d\\n\"\n\t.text\n\t.globl\tmain\n\t.type\tmain, @function\nmain:\n\tendbr64\n\tpush\trbp\n\tmov\trbp, rsp\n\tsub\trsp, 16\n\tmov\tDWORD PTR -4[rbp], 13\n\tadd\tDWORD PTR -4[rbp], 5\n\tmov\teax, DWORD PTR -4[rbp]\n\tmov\tesi, eax\n\tlea\trax, .LC0[rip]\n\tmov\trdi, rax\n\tmov\teax, 0\n\tcall\tprintf@PLT\n\tmov\teax, 0\n\tleave\n\tret\n\t.size\tmain, .-main\n\t.ident\t\"GCC: (Ubuntu 13.3.0-6ubuntu2~24.04.2) 13.3.0\"\n";
export const OBJDUMP_O = "0000000000000000 <main>:\n   0:\tf3 0f 1e fa          \tendbr64\n   4:\t55                   \tpush   rbp\n   5:\t48 89 e5             \tmov    rbp,rsp\n   8:\t48 83 ec 10          \tsub    rsp,0x10\n   c:\tc7 45 fc 0d 00 00 00 \tmov    DWORD PTR [rbp-0x4],0xd\n  13:\t83 45 fc 05          \tadd    DWORD PTR [rbp-0x4],0x5\n  17:\t8b 45 fc             \tmov    eax,DWORD PTR [rbp-0x4]\n  1a:\t89 c6                \tmov    esi,eax\n  1c:\t48 8d 05 00 00 00 00 \tlea    rax,[rip+0x0]        # 23 <main+0x23>\n  23:\t48 89 c7             \tmov    rdi,rax\n  26:\tb8 00 00 00 00       \tmov    eax,0x0\n  2b:\te8 00 00 00 00       \tcall   30 <main+0x30>\n  30:\tb8 00 00 00 00       \tmov    eax,0x0\n  35:\tc9                   \tleave\n  36:\tc3                   \tret\n";
export const NM_O = '0000000000000000 T main\n                 U printf';
export const RELOCS_O = `OFFSET           TYPE              VALUE
000000000000001f R_X86_64_PC32     .rodata-0x0000000000000004
000000000000002c R_X86_64_PLT32    printf-0x0000000000000004`;
export const OBJ_SIZE = 1520;
export const OBJDUMP_EXE = "0000000000001149 <main>:\n    1149:\tf3 0f 1e fa          \tendbr64\n    114d:\t55                   \tpush   rbp\n    114e:\t48 89 e5             \tmov    rbp,rsp\n    1151:\t48 83 ec 10          \tsub    rsp,0x10\n    1155:\tc7 45 fc 0d 00 00 00 \tmov    DWORD PTR [rbp-0x4],0xd\n    115c:\t83 45 fc 05          \tadd    DWORD PTR [rbp-0x4],0x5\n    1160:\t8b 45 fc             \tmov    eax,DWORD PTR [rbp-0x4]\n    1163:\t89 c6                \tmov    esi,eax\n    1165:\t48 8d 05 98 0e 00 00 \tlea    rax,[rip+0xe98]        # 2004 <_IO_stdin_used+0x4>\n    116c:\t48 89 c7             \tmov    rdi,rax\n    116f:\tb8 00 00 00 00       \tmov    eax,0x0\n    1174:\te8 d7 fe ff ff       \tcall   1050 <printf@plt>\n    1179:\tb8 00 00 00 00       \tmov    eax,0x0\n    117e:\tc9                   \tleave\n    117f:\tc3                   \tret\n\n";
export const EXE_SIZE = 15960;
export const EXE_FACTS = `Type:          DYN (Position-Independent Executable file)
Entry point:   0x1060 (_start)
main:          0x1149
printf:        resolved at run time through printf@plt (0x1050) by the dynamic loader
Needs:         libc.so.6, loaded by /lib64/ld-linux-x86-64.so.2`;
export const SEGMENTS = "  INTERP         0x000318 0x0000000000000318 0x0000000000000318 0x00001c 0x00001c R   0x1\n  LOAD           0x000000 0x0000000000000000 0x0000000000000000 0x000628 0x000628 R   0x1000\n  LOAD           0x001000 0x0000000000001000 0x0000000000001000 0x00018d 0x00018d R E 0x1000\n  LOAD           0x002000 0x0000000000002000 0x0000000000002000 0x0000ec 0x0000ec R   0x1000\n  LOAD           0x002db8 0x0000000000003db8 0x0000000000003db8 0x000258 0x000260 RW  0x1000\n  GNU_STACK      0x000000 0x0000000000000000 0x0000000000000000 0x000000 0x000000 RW  0x10\n";
export const OUTPUT = 'n = 18\n';
/** source line -> assembly lines (in ASM) that gcc emitted for it */
export const LINE_MAP: Record<number, string[]> = {
  5: ['endbr64', 'push\trbp', 'mov\trbp, rsp', 'sub\trsp, 16'],
  6: ['mov\tDWORD PTR -4[rbp], 13'],
  7: ['add\tDWORD PTR -4[rbp], 5'],
  8: ['mov\teax, DWORD PTR -4[rbp]', 'mov\tesi, eax', 'lea\trax, .LC0[rip]', 'mov\trdi, rax', 'mov\teax, 0', 'call\tprintf@PLT'],
  9: ['mov\teax, 0', 'leave', 'ret'],
};
