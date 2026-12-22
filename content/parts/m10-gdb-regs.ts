import { Lesson } from '../../lib/lesson-types';

const C = String.raw;
const T = (s: string) => '```\n' + s + '\n```';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 10, status: 'ready' });

// m10-gdb-regs split into three parts: registers, memory bytes, disassembly. Every program runs in the simulator.
// Every gdb transcript was captured on x86-64 Ubuntu 24.04 with gcc 13.3 (`gcc -std=c17 -g -O0`) and GNU gdb 15.1
// on exactly the program shown, with commands given as `gdb -q -ex '<cmd>' … ./prog` in a terminal.
// gdb turns ASLR off, so the addresses repeat on every run here, but they differ on other machines and builds.
export const parts: Lesson[] = [
  L({
    id: 'm10-gdb-regs.1', title: 'Inspect registers',
    summary: 'info registers and print $reg show the CPU registers. Arguments arrive in rdi and rsi, results leave in rax, and rip points at the next instruction.',
    prerequisites: ['m10-gdb', 'm1-endian'],
    intro: [
      'Below the C variables sit the CPU\'s **registers**: a handful of small, fast storage cells inside the processor, 64 bits each on x86-64. gdb shows them by name. `info registers` lists them all, `info registers rdi rsi` just those, and `print $rax` (or `print/x $rax` for hex) uses one in an expression.',
      'The **calling convention** (the System V AMD64 ABI) fixes where values travel: **arguments arrive in rdi, rsi, rdx, rcx, r8, r9, in that order; an integer result leaves in rax**. A 32-bit value uses the low half of the register: **eax, edi, esi** are the low 32 bits of rax, rdi, rsi.',
      'Three registers say where the program is. **rip** (also `$pc` in gdb) holds the address of the next instruction. **rsp** points at the top of the stack. **rbp**, at -O0, marks the base of the current function\'s frame.',
    ],
    terms: [
      { term: 'Register', meaning: 'A small, fast storage cell inside the CPU (rax, rdi, rsp…), 64 bits on x86-64.' },
      { term: 'eax, edi, esi', meaning: 'The low 32 bits of rax, rdi, rsi.' },
      { term: 'rip / $pc', meaning: 'The instruction pointer: the address of the next instruction to execute.' },
      { term: 'rsp, rbp', meaning: 'Stack pointer (top of the stack) and frame pointer (base of the current frame at -O0).' },
      { term: 'Calling convention', meaning: 'Where arguments and results go. System V AMD64: rdi, rsi, rdx, rcx, r8, r9 in; rax out.' },
    ],
    program: {
      note: 'g2.c, the program in the transcripts. mix(0x11223344, 0xff) computes (a ^ b) + (a << 3), and the program prints v = 0x9a33cddb. The stepper shows a and b as variables; in gdb, at the stop in mix, the same two values are also in the registers rdi and rsi.',
      code: C`#include <stdio.h>
#include <stdint.h>

uint32_t mix(uint32_t a, uint32_t b) {
    uint32_t t = a ^ b;
    return t + (a << 3);
}

int main(void) {
    uint32_t key = 0x11223344;
    uint32_t v = mix(key, 0xff);
    printf("v = 0x%08x\n", v);
    return 0;
}
`,
    },
    internals: [
      '**Session.** Registers at the breakpoint in mix and after finish (thread-debugging lines left out):\n' + T(C`(gdb) break mix
Breakpoint 1 at 0x1157: file g2.c, line 5.
(gdb) run
Breakpoint 1, mix (a=287454020, b=255) at g2.c:5
5           uint32_t t = a ^ b;
(gdb) info registers rdi rsi
rdi            0x11223344          287454020
rsi            0xff                255
(gdb) info registers rip
rip            0x555555555157      0x555555555157 <mix+14>
(gdb) info registers rsp rbp
rsp            0x7fffffffd900      0x7fffffffd900
rbp            0x7fffffffd900      0x7fffffffd900
(gdb) finish
Run till exit from #0  mix (a=287454020, b=255) at g2.c:6
0x0000555555555193 in main () at g2.c:11
11          uint32_t v = mix(key, 0xff);
Value returned is $5 = 2587086299
(gdb) print/x $rax
$6 = 0x9a33cddb`),
      '**Read.** Each line of `info registers` gives the name, the value in hex, and a second column: the value in decimal for ordinary registers, or a symbolic form for addresses (`<mix+14>`: 14 bytes into mix). rip was 0x555555555157 because the breakpoint is at offset 0x1157 in the file, and gdb loaded the program at 0x555555554000. gdb prints values as decimal by default; `/x` asks for hex, which is why `print/x $rax` matches the program\'s own output.',
      '**Stack.** rsp equalled rbp inside mix. mix calls no other function, so gcc did not move rsp to reserve space for its locals; they sit just below rsp in the 128-byte **red zone**, which the System V ABI lets such a function use. When an instruction writes a 32-bit register such as eax, the CPU sets the upper 32 bits of rax to zero, so rax and eax showed the same value, 0x9a33cddb.',
    ],
    experiments: [
      'Example 1: at `break mix`, `info registers rdi rsi` shows `0x11223344` and `0xff`: the first argument (key) in rdi, the second (0xff) in rsi. gdb\'s own stop line shows them in decimal: `mix (a=287454020, b=255)`.',
      'Example 2: `print $rdi` prints `$1 = 287454020`, and `print/x $rsi` prints `$2 = 0xff`. A register name with a $ can be used in any expression, for example `print $rdi + 1`.',
      'Example 3: after `finish`, gdb says `Value returned is $5 = 2587086299`, and `print/x $rax` gives `$6 = 0x9a33cddb`: the return value is in rax, the same number the program prints with %08x.',
    ],
    debug: {
      brief: 'A learner stops in mix, types `finish`, and then `print/x $rdi` to see the result. gdb prints `0x11223344`, not the 0x9a33cddb the program prints. They decide gdb is wrong. What did they misunderstand?',
      hint: 'Which register carries arguments in, and which carries the result out?',
      rootCause: 'rdi is the first-argument register. The return value comes back in rax (eax for a 32-bit value), and `print/x $rax` after finish showed 0x9a33cddb. rdi still held the first argument, 0x11223344, because mix never overwrote it; the ABI does not promise anything about rdi after a call returns.',
      fix: 'After finish, read the result from `$rax` (or the "Value returned" line). Use rdi, rsi, rdx, rcx, r8, r9 for arguments at the very start of a call.',
    },
    quiz: [
      { q: 'gdb stops at the start of f(10, 20) on x86-64 Linux. Where is the value 20?', options: ['rsi', 'rdi', 'rax', 'rip'], answer: 0, explain: 'The second integer argument is passed in rsi; the first in rdi.' },
      { q: 'After `finish` from a function returning uint32_t, where is the value?', options: ['eax, the low half of rax', 'rdi', 'rsp', 'rip'], answer: 0, explain: 'Integer return values are in rax; a 32-bit value is in eax. Here print/x $rax showed 0x9a33cddb.' },
      { q: 'What does rip hold?', options: ['The address of the next instruction to execute', 'The return value', 'The top of the stack', 'The first argument'], answer: 0, explain: 'rip is the instruction pointer; gdb also calls it $pc.' },
      { q: 'What does `print $rsi` print at the stop in mix?', options: ['255, in decimal', '0xff, in hex', '287454020', 'An error: registers cannot be printed'], answer: 0, explain: 'rsi holds the second argument, 0xff. print shows decimal unless you add /x; print/x $rsi gave 0xff. 287454020 is the first argument, in rdi.' },
    ],
    practical: { task: 'Type the gdb command that shows only the registers rdi and rsi.', accept: ['info registers rdi rsi', 'info reg rdi rsi', 'i r rdi rsi', 'info registers rsi rdi', 'i r rsi rdi'], hint: 'info registers, followed by the names.', explain: '`info registers rdi rsi`. In mix it showed 0x11223344 and 0xff.' },
  }),

  L({
    id: 'm10-gdb-regs.2', title: 'Inspect bytes',
    summary: 'x/NFU reads raw memory: a count, a format and a unit size. It shows the exact bytes of a variable.',
    prerequisites: ['m10-gdb-regs.1'],
    intro: [
      '`print` shows a variable the way its type says. The examine command `x` shows raw memory, whatever it holds. `x/4xb &key` means: starting at the address of key, show **4** units, in **hex**, each one **byte** long.',
      'The letters after the slash, **x/NFU**, are a **count**, a **format** (x hex, d decimal, u unsigned, t binary, c character, s string, i instruction) and a **unit size** (b 1 byte, h 2, w 4, g 8). The address comes last: `&key` for a variable, or just `tag` for an array, since an array name is already an address.',
      'x86-64 is **little-endian**: **the least significant byte sits at the lowest address**. Read one byte at a time, 0x11223344 comes out as 44 33 22 11. Read as one 4-byte unit, it comes out as 0x11223344 again.',
    ],
    terms: [
      { term: 'x/NFU', meaning: 'gdb\'s examine command: N units, format F, unit size U, starting at an address.' },
      { term: 'Unit size', meaning: 'b (byte), h (halfword, 2 bytes), w (word, 4 bytes), g (giant, 8 bytes).' },
      { term: 'Little-endian', meaning: 'The least significant byte of a multi-byte value is stored at the lowest address (x86-64).' },
    ],
    program: {
      note: 'g3.c, the program in the transcripts. It prints the four bytes of key from the lowest address up, the same thing x/4xb &key shows: key bytes: 44 33 22 11, then tag = gdb!. It reads the bytes through an unsigned char pointer, so each one is a value from 0 to 255.',
      code: C`#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint32_t key = 0x11223344;
    char tag[8] = "gdb!";
    const unsigned char *p = (const unsigned char *)&key;
    printf("key bytes:");
    for (int i = 0; i < 4; i++)
        printf(" %02x", p[i]);
    printf("\ntag = %s\n", tag);
    return 0;
}
`,
    },
    internals: [
      '**Session.** Examining key and tag at `break 8` (the stack addresses are the ones gdb used here):\n' + T(C`(gdb) x/4xb &key
0x7fffffffd900: 0x44    0x33    0x22    0x11
(gdb) x/xw &key
0x7fffffffd900: 0x11223344
(gdb) x/2xh &key
0x7fffffffd900: 0x3344  0x1122
(gdb) x/4db &key
0x7fffffffd900: 68      51      34      17
(gdb) x/8xb tag
0x7fffffffd910: 0x67    0x64    0x62    0x21    0x00    0x00    0x00    0x00
(gdb) x/s tag
0x7fffffffd910: "gdb!"
(gdb) x/8c tag
0x7fffffffd910: 103 'g' 100 'd' 98 'b'  33 '!'  0 '\000'        0 '\000'        0 '\000'        0 '\000'`),
      '**Group.** The bytes in memory never change between these commands; only the way gdb groups them does. Read as bytes, key is 44 33 22 11. Read as one word (w), gdb puts the four bytes together little-endian and shows 0x11223344. Read as two halfwords (h), each 2-byte group is put together the same way: 0x3344, then 0x1122. If memory ever looks "reversed", check the unit size.',
      '**Strings.** tag has 8 bytes because it was declared `char tag[8]`: "gdb!" fills four, and the initialization sets the rest to zero. `x/s` reads up to the first zero byte. `print tag` shows the whole array: `$3 = "gdb!\\000\\000\\000"`. gdb remembers the last format and size, so a later `x` without letters continues with the same kind of unit.',
    ],
    experiments: [
      'Example 1: `x/4xb &key` prints `0x44 0x33 0x22 0x11`. The lowest address holds 0x44, the least significant byte of 0x11223344: x86-64 is little-endian.',
      'Example 2: `x/xw &key` prints `0x11223344`, one 4-byte word built from the same four bytes. `x/4db &key` prints them in decimal: `68 51 34 17` (0x44 is 68).',
      'Example 3: `x/8xb tag` prints `0x67 0x64 0x62 0x21 0x00 0x00 0x00 0x00`: the ASCII codes of g, d, b, ! and four zero bytes. `x/s tag` prints `"gdb!"`, stopping at the first zero.',
      'Change key to 0x00000001 in the program and run it: key bytes: 01 00 00 00. A big-endian CPU would store 00 00 00 01.',
    ],
    debug: {
      brief: 'This program prints the bytes of v, lowest address first. It should print 84 33 22 11, but the first line says `byte 0: ffffff84`. In gdb, `x/4xb &v` shows `0x84 0x33 0x22 0x11`, so memory is right. Where does ffffff84 come from?',
      code: C`#include <stdio.h>
#include <stdint.h>

// Print the 4 bytes of v, lowest address first.
int main(void) {
    uint32_t v = 0x11223384;
    char *p = (char *)&v;
    for (int i = 0; i < 4; i++)
        printf("byte %d: %02x\n", i, p[i]);
    return 0;
}
`,
      hint: 'In gdb, `print p[0]` printed `-124 \'\\204\'`. What is the type of p[i]?',
      rootCause: 'char is signed on x86-64 Linux (the C standard lets each platform choose). The byte 0x84 read as a signed char is -124. Passed to printf it is promoted to the int -124, which is 0xffffff84, and %x prints all four bytes of it. The memory was always correct, as x/xb showed; the bug is in how the byte is read.',
      fix: 'Read bytes through `unsigned char *p` (or `uint8_t *`), which gives 0..255, as the lesson program does. The output is then 84 33 22 11.',
    },
    quiz: [
      { q: 'int x = 0x0A0B0C0D. What does `x/4xb &x` print on x86-64 Linux?', options: ['0x0d 0x0c 0x0b 0x0a', '0x0a 0x0b 0x0c 0x0d', '0x0a0b0c0d', '0x0d0c0b0a'], answer: 0, explain: 'Little-endian: the least significant byte, 0x0d, is at the lowest address and is printed first.' },
      { q: 'In `x/8xb tag`, what do 8, x and b mean?', options: ['8 units, hex format, 1-byte units', '8 bytes, examine, binary', '8 words, hex, big-endian', '8 characters, hex, backwards'], answer: 0, explain: 'Count, format, unit size: eight 1-byte units shown in hex.' },
      { q: 'key = 0x11223344. What does `x/xw &key` print?', options: ['0x11223344', '0x44332211', '0x44 0x33 0x22 0x11', '0x3344 0x1122'], answer: 0, explain: 'A 4-byte word is assembled from the bytes in little-endian order, which gives back the number as written.' },
      { q: 'What does `x/s tag` print for char tag[8] = "gdb!"?', options: ['"gdb!"', '"gdb!\\000\\000\\000"', '0x67 0x64 0x62 0x21', '4'], answer: 0, explain: 'x/s reads a C string up to the first zero byte. print tag shows the whole 8-byte array instead.' },
    ],
    practical: { task: 'Write the gdb command that shows 8 bytes, in hex, starting at the array tag.', accept: ['x/8xb tag', 'x/8xb &tag', 'x/8bx tag', 'x/8bx &tag'], hint: 'x / count format unit, then the address. An array name is already an address.', explain: '`x/8xb tag` printed 0x67 0x64 0x62 0x21 0x00 0x00 0x00 0x00: "gdb!" and its zero padding.' },
  }),

  L({
    id: 'm10-gdb-regs.3', title: 'Disassemble',
    summary: 'disassemble shows the machine instructions of a function. stepi and nexti execute them one at a time.',
    prerequisites: ['m10-gdb-regs.2'],
    intro: [
      '`disassemble` shows the **disassembly** of the current function: its machine code as assembly, with `=>` at the next instruction. gdb uses **AT&T syntax** by default (registers start with %, destination last). After `set disassembly-flavor intel` it uses **Intel syntax** (destination first), as this lesson does. The first instructions of a function form its **prologue**, which sets up the stack frame.',
      'One C line often becomes several instructions. `stepi` (`si`) runs exactly **one machine instruction**; `nexti` (`ni`) does the same but runs a `call` as one step, as next does for a line. **stepi / nexti** are next and step for instructions. `x/i $pc` decodes the instruction at the program counter, and `display/i $pc` prints it again after every step.',
      'Add `info registers` from the earlier parts, including **eflags** (the condition flags), and you can watch a calculation happen one register at a time.',
    ],
    terms: [
      { term: 'Disassembly', meaning: 'Machine code turned back into readable assembly instructions.' },
      { term: 'stepi / nexti', meaning: 'Run one machine instruction; nexti steps over call instructions.' },
      { term: 'AT&T / Intel syntax', meaning: 'Two ways to write x86 assembly. AT&T: mov %rsp,%rbp (destination last). Intel: mov rbp,rsp (destination first).' },
      { term: 'Prologue', meaning: 'The instructions at the start of a function that set up its stack frame (push rbp; mov rbp,rsp).' },
      { term: 'eflags', meaning: 'The flags register (ZF, SF, CF, PF…), set by arithmetic, tested by conditional jumps.' },
    ],
    lab: { id: 'm10-gdb', props: { session: 'regs' }, caption: 'A real machine-level session captured in the course sandbox (gcc 12.2, gdb 13.1) on a version of this program with a tag string added: the disassembly of mix, stepi and nexti, eax and edx after the shift, and the return value in rax. Addresses differ from the text.' },
    program: {
      note: 'g2.c again: mix is the function disassembled in the transcripts. It prints v = 0x9a33cddb. Line 5 becomes three instructions and line 6 four; the stepper runs whole lines, gdb\'s stepi runs one instruction at a time.',
      code: C`#include <stdio.h>
#include <stdint.h>

uint32_t mix(uint32_t a, uint32_t b) {
    uint32_t t = a ^ b;
    return t + (a << 3);
}

int main(void) {
    uint32_t key = 0x11223344;
    uint32_t v = mix(key, 0xff);
    printf("v = 0x%08x\n", v);
    return 0;
}
`,
    },
    internals: [
      '**Disassemble.** mix, stopped at `break mix`, after `set disassembly-flavor intel` (gcc 13.3, -O0):\n' + T(C`(gdb) disassemble
Dump of assembler code for function mix:
   0x0000555555555149 <+0>:     endbr64
   0x000055555555514d <+4>:     push   rbp
   0x000055555555514e <+5>:     mov    rbp,rsp
   0x0000555555555151 <+8>:     mov    DWORD PTR [rbp-0x14],edi
   0x0000555555555154 <+11>:    mov    DWORD PTR [rbp-0x18],esi
=> 0x0000555555555157 <+14>:    mov    eax,DWORD PTR [rbp-0x14]
   0x000055555555515a <+17>:    xor    eax,DWORD PTR [rbp-0x18]
   0x000055555555515d <+20>:    mov    DWORD PTR [rbp-0x4],eax
   0x0000555555555160 <+23>:    mov    eax,DWORD PTR [rbp-0x14]
   0x0000555555555163 <+26>:    lea    edx,[rax*8+0x0]
   0x000055555555516a <+33>:    mov    eax,DWORD PTR [rbp-0x4]
   0x000055555555516d <+36>:    add    eax,edx
   0x000055555555516f <+38>:    pop    rbp
   0x0000555555555170 <+39>:    ret
End of assembler dump.`),
      '**Read.** `endbr64` marks a valid jump target (Ubuntu\'s gcc enables this control-flow protection by default). `push rbp; mov rbp,rsp` is the prologue. The two `mov DWORD PTR [rbp-…]` store the arguments from edi and esi into the stack frame, because at -O0 every variable lives in memory; the breakpoint was placed after them, at <+14>. `mov eax,[rbp-0x14]; xor eax,[rbp-0x18]; mov [rbp-0x4],eax` is line 5, `t = a ^ b`. `lea edx,[rax*8+0x0]` computes a * 8, which is a << 3 (lea does address arithmetic and is a cheap way to multiply by 8), `add eax,edx` adds t, and `pop rbp; ret` returns with the result in eax.',
      '**Step.** stepi through line 5 printed `0x000055555555515a	5	    uint32_t t = a ^ b;` and so on: an address in front of the line means "partway through line 5". After the xor, `info registers eax` showed `0x112233bb`, and `info registers eflags` showed `0x206 [ PF IF ]`: IF (interrupts enabled) is always set in user programs, and PF is set because the low byte 0xbb (1011 1011) has an even number of 1 bits. Just before `add`, edx held 0x89119a20, which is 0x11223344 << 3 cut to 32 bits.',
    ],
    experiments: [
      'Example 1: at `break mix`, `disassemble` shows 14 instructions with `=>` at <+14>, `mov eax,DWORD PTR [rbp-0x14]`. Line 5 is the three instructions from <+14> to <+20>.',
      'Example 2: `stepi` once, then `x/i $pc` prints `=> 0x55555555515a <mix+17>:	xor    eax,DWORD PTR [rbp-0x18]`. One more `stepi` executes the xor, and `info registers eax` shows `0x112233bb`, which is 0x11223344 ^ 0xff.',
      'Example 3: in main at line 11, `nexti` three times reaches `call 0x555555555149 <mix>`. A fourth `nexti` runs the whole call and stops at 0x0000555555555193, the next instruction in main; `print/x $eax` then gives `0x9a33cddb`. `stepi` at the call instead enters mix and stops at its first instruction, line 4.',
      'Built with `gcc -g -O2`, mix is just `endbr64; xor esi,edi; lea eax,[rsi+rdi*8]; ret`, and main does not even call it: objdump shows `mov edx,0x9a33cddb` (the answer computed at compile time). `break mix` is set but never stops, and the program just prints v = 0x9a33cddb.',
    ],
    debug: {
      brief: 'A learner in main uses `stepi` until the `call` instruction, then one more `stepi`. gdb prints `mix (a=0, b=0) at g2.c:4`, and `print a` gives `$1 = 0`. They decide main passes zeros. But `info registers rdi rsi` at the same moment shows 0x11223344 and 0xff. Who is right?',
      hint: 'Where does gdb read a and b from, and have the instructions that put them there run yet?',
      rootCause: 'The registers are right. After the call, the program is at the very first instruction of mix, before the prologue. The debug information says a lives at [rbp-0x14] and b at [rbp-0x18], but rbp still belongs to main and the two `mov DWORD PTR [rbp-…],edi/esi` instructions have not run, so gdb reads unrelated memory, which here held 0. At the first instruction of a function, the arguments are only in rdi and rsi. (x/xg $rsp at that point showed 0x0000555555555193, the return address that call pushed.)',
      fix: 'Read arguments from rdi/rsi at the first instruction, or let the prologue run: `break mix` stops after it (at <+14>), where a and b print correctly as 287454020 and 255.',
    },
    quiz: [
      { q: 'What is the difference between stepi and next?', options: ['stepi executes one machine instruction; next executes one source line', 'None', 'stepi enters functions, next does not', 'stepi only works without -g'], answer: 0, explain: 'stepi/nexti work at instruction level, step/next at source-line level. nexti and next both step over calls.' },
      { q: 'In the disassembly of mix, how many instructions does line 5 (t = a ^ b) become at -O0?', options: ['3', '1', '2', '14'], answer: 0, explain: 'mov eax,[rbp-0x14]; xor eax,[rbp-0x18]; mov [rbp-0x4],eax: load a, xor with b, store t.' },
      { q: 'What does `lea edx,[rax*8+0x0]` compute in mix?', options: ['a * 8, which is a << 3', 'The address of a', 'a + 8', 'It loads 8 bytes from memory'], answer: 0, explain: 'lea computes an address expression without reading memory, so it is a cheap multiply by 8.' },
      { q: 'Which assembly syntax does gdb use unless told otherwise?', options: ['AT&T (mov %rsp,%rbp)', 'Intel (mov rbp,rsp)', 'ARM', 'It picks one at random'], answer: 0, explain: 'gdb defaults to AT&T syntax; set disassembly-flavor intel switches to Intel.' },
    ],
    practical: { task: 'Type the gdb command that executes exactly one machine instruction, entering a call if it is one.', accept: ['stepi', 'si'], hint: 'step, plus the letter i for instruction.', explain: '`stepi` (`si`). `nexti` (`ni`) is the version that runs a call as one step.' },
  }),
];
