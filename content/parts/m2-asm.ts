import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 2, status: 'ready' });

// m2-asm split into Machine encoding → Assembly notation, built around the parent's compilation-pipeline lab.
// Every encoding and listing below is real output of gcc 13.3 / GNU as and objdump (binutils 2.42) on
// x86-64 Ubuntu 24.04, checked on the authoring machine. Architecture comes before the C course: the one
// program is optional and says so.
export const parts: Lesson[] = [
  L({
    id: 'm2-asm.1', title: 'Machine encoding',
    summary: 'Machine code is instructions stored as bytes: an opcode byte, then fields for registers, memory locations and constants. On x86-64 that is 1 to 15 bytes per instruction.',
    prerequisites: ['m2-fde'],
    intro: [
      '**Machine code** is what the CPU actually fetches and decodes: instructions stored as bytes. A real processor’s format is richer than the toy 1-byte one, but the idea is the same. **Some bits say what to do; the rest say what to do it with.**',
      'An x86-64 instruction starts with an **opcode byte** (sometimes two or more). Depending on the opcode, more bytes may follow: a byte that names registers or a memory location, a **displacement** (a small offset added to a register to form an address), and an **immediate** (a constant stored inside the instruction itself).',
      'So instructions vary in length. Real bytes from gcc on x86-64: `c3` (1 byte) returns from a function; `01 f7` (2 bytes) adds two registers; `b8 05 00 00 00` (5 bytes) puts the constant 5 into register eax. A multi-byte immediate is stored **little-endian**, lowest byte first: in `b8 05 00 00 00` the last four bytes are the 32-bit value 5.',
      'Registers have names such as eax, ecx and edx (their 32-bit forms). Inside the bytes, each is just a small number.',
    ],
    terms: [
      { term: 'Machine code', meaning: 'Instructions as the raw bytes the CPU executes.' },
      { term: 'Opcode byte', meaning: 'The byte (or bytes) at the start of an x86-64 instruction that select the operation.' },
      { term: 'Immediate', meaning: 'A constant encoded inside the instruction itself.' },
      { term: 'Displacement', meaning: 'A constant offset in the instruction, added to a register to form a memory address.' },
      { term: 'Little-endian', meaning: 'Multi-byte values stored lowest byte first; x86-64 uses it for immediates and for data in memory.' },
      { term: 'eax, ecx, edx …', meaning: 'Names of x86-64 registers (their 32-bit forms).' },
    ],
    lab: { id: 'pipeline', caption: 'Open stage 4 (Assemble). The objdump listing shows each instruction’s bytes on the left and its meaning on the right. Find `c7 45 fc 0d 00 00 00`: its last four bytes, 0d 00 00 00, are the constant 13 stored lowest byte first.' },
    internals: [
      '**Register in the opcode.** Some opcodes carry a register number in their low bits. Assembled on this machine: `b8 01 00 00 00` is mov eax, 1, `b9 01 00 00 00` is mov ecx, 1 and `ba 01 00 00 00` is mov edx, 1. Only the opcode byte changes: 0xb8 + the register number (eax = 0, ecx = 1, edx = 2).',
      '**Operand byte.** Other instructions use a separate byte to name their operands. In `83 45 fc 05` = add DWORD PTR [rbp-0x4], 0x5, the byte 0x45 says “memory at rbp plus an 8-bit displacement”, fc is that displacement (−4) and 05 is the immediate. Change the location to [rbp-0x8] and only the displacement byte changes: `83 45 f8 05`.',
      '**Prefix (optional).** A prefix byte can modify an instruction. `48 83 45 f8 05` is the same add on an 8-byte (QWORD) operand: the 0x48 prefix selects 64-bit operand size. With prefixes, an x86-64 instruction can be up to 15 bytes long.',
    ],
    experiments: [
      'Example 1: `b8 05 00 00 00` is mov eax, 0x5 and `b8 78 56 34 12` is mov eax, 0x12345678. The opcode byte b8 stays the same. The four immediate bytes are the constant, lowest byte (0x78) first.',
      'Example 2: in the lab’s stage 4, `83 45 fc 05` (4 bytes) is add DWORD PTR [rbp-0x4], 0x5: the C statement n = n + 5. The last byte, 05, is the 5 from the source.',
      'Example 3: gcc -O2 compiles a function that adds three numbers to `01 f7`, `8d 04 17`, `c3`: 2 + 3 + 1 = 6 bytes for three instructions. Their lengths differ, so the CPU must decode each one to find where the next begins.',
    ],
    debug: {
      brief: 'A student reads the bytes `b8 78 56 34 12` from objdump and concludes the instruction puts 0x78563412 into eax. objdump says mov eax, 0x12345678. Who is right?',
      hint: 'In which order does x86-64 store the bytes of a multi-byte constant?',
      rootCause: 'The immediate is stored little-endian: lowest byte first. Reading the bytes 78 56 34 12 from the highest-value end gives 0x12345678. The student read them in the wrong order, as if the value were big-endian.',
      fix: 'Read multi-byte immediates and displacements in x86-64 machine code from the last byte to the first: 12 34 56 78 → 0x12345678.',
    },
    quiz: [
      { q: 'What does objdump show as the single byte for `ret` on x86-64?', options: ['c3', '90', '55', 'b8'], answer: 0, explain: 'The near return instruction is encoded as 0xc3. (0x90 is nop, 0x55 is push rbp, 0xb8 starts mov eax, imm32.)' },
      { q: 'In `b8 05 00 00 00` (mov eax, 0x5), which bytes are the constant?', options: ['The last four: 05 00 00 00', 'Only the first byte, b8', 'Only 05', 'None: the constant is in a register'], answer: 0, explain: 'b8 is the opcode; the next four bytes are the 32-bit immediate, stored little-endian.' },
      { q: '`b8 01 00 00 00` is mov eax, 1 and `b9 01 00 00 00` is mov ecx, 1. What does the difference show?', options: ['The register is encoded in the opcode byte', 'ecx is one byte longer than eax', 'The constant is different', 'The two instructions do different operations'], answer: 0, explain: 'Opcodes b8–bf mean “mov 32-bit constant into register”, with the register number in the low 3 bits.' },
      { q: 'How long is every x86-64 instruction?', options: ['It varies: 1 to 15 bytes', 'Always 4 bytes', 'Always 1 byte', 'Always 8 bytes'], answer: 0, explain: 'x86-64 uses variable-length encoding: c3 is 1 byte, c7 45 fc 0d 00 00 00 is 7.' },
    ],
    practical: { task: 'What does objdump -d show as the single byte for `ret` on x86-64? (two hex digits)', accept: ['c3', '0xc3'], hint: 'It ends every function in the lab’s listings.', explain: 'The near return instruction is encoded as 0xc3.' },
  }),

  L({
    id: 'm2-asm.2', title: 'Assembly notation',
    summary: 'Assembly language spells each machine instruction as a mnemonic plus operands, one line per instruction. On Linux it comes in two notations, AT&T and Intel.',
    prerequisites: ['m2-asm.1'],
    intro: [
      'Bytes like `01 f7` are hard to read. **Assembly language** is a text form of machine code, one line per instruction: `add edi, esi`. **One line of assembly = one machine instruction.** An **assembler** turns the text into bytes; a **disassembler** (such as `objdump -d`) turns bytes back into text.',
      'A line has a **mnemonic**, the name of the operation (`add`, `mov`, `cmp`, `jle`, `ret`), and operands: registers (`eax`), immediates (constants such as `5`) and a **memory operand** such as `DWORD PTR [rbp-0x4]` (the 4 bytes at address rbp − 4). A **label** such as `.L4` names an address so a jump can refer to it.',
      'On Linux, x86-64 assembly has two notations. gcc and objdump default to **AT&T syntax**: `addl %esi, %edi`, with the source first, `%` before registers and a size letter on the mnemonic. With `-masm=intel` (gcc) or `-M intel` (objdump) you get **Intel syntax**: `add edi, esi`, with the destination first. This module uses Intel syntax.',
    ],
    terms: [
      { term: 'Assembly language', meaning: 'A human-readable text form of machine code, one instruction per line.' },
      { term: 'Assembler / disassembler', meaning: 'Tool that turns assembly into machine code (as) / machine code back into assembly (objdump -d).' },
      { term: 'Mnemonic', meaning: 'The name of an instruction: add, mov, jmp, ret …' },
      { term: 'Memory operand', meaning: 'An operand in memory, written like DWORD PTR [rbp-0x4] (DWORD = 4 bytes).' },
      { term: 'Label', meaning: 'A name for an address in assembly, used as a jump target (.L4).' },
      { term: 'AT&T / Intel syntax', meaning: 'Two notations for x86 assembly: source first with % on registers / destination first.' },
    ],
    lab: { id: 'pipeline', caption: 'Open stage 3 (Compile) and click line 7, n = n + 5: gcc produced one instruction, add DWORD PTR -4[rbp], 5. Click line 8: printf needs six. Stage 4 shows the same instructions as bytes, with objdump spelling the memory operand [rbp-0x4].' },
    program: {
      code: `#include <stdio.h>

// gcc 13.3 -O2 on x86-64, Intel syntax (the endbr64 marker is left out):
//   add3:  add  edi, esi          ; a arrives in edi, b in esi: edi = a + b
//          lea  eax, [rdi+rdx]    ; eax = edi + edx (c arrives in edx)
//          ret                    ; return; the result is in eax
int add3(int a, int b, int c) {
    return a + b + c;
}
//   max:   cmp    edi, esi        ; compare a with b
//          mov    eax, esi        ; result = b
//          cmovge eax, edi        ; if a >= b (signed), result = a
//          ret
int max(int a, int b) {
    if (a > b) return a;
    return b;
}

int main(void) {
    printf("add3(1, 2, 3) = %d\\n", add3(1, 2, 3));
    printf("max(7, -2) = %d\\n", max(7, -2));
    return 0;
}
`,
      note: 'You do not need to read the C yet: the comments are the point. They show the real assembly gcc 13.3 -O2 produces for the two small functions add3 and max, and the output shows what they compute: 6 and 7.',
    },
    internals: [
      '**-O0.** Without optimization gcc keeps every variable in memory so a debugger can see it. Real `gcc -O0 -masm=intel` output for add3 is 12 instructions after the endbr64 marker: push rbp, mov rbp, rsp, three stores of the inputs (mov DWORD PTR -4[rbp], edi …), loads back into edx and eax, add edx, eax, another load, add eax, edx, pop rbp, ret.',
      '**-O2.** It is the 3 instructions in the program: the inputs are already in registers, so nothing touches memory. `lea` (load effective address) computes an address expression such as rdi + rdx without accessing memory; compilers use it as a free three-operand add.',
      '**Branches.** For max, -O0 uses a compare and a jump to a label (`cmp eax, DWORD PTR -8[rbp]` / `jle .L4`); -O2 removes the jump and uses `cmovge`, a conditional move. Assembly shows what the hardware does, not what the source intended.',
      '**Two spellings (optional).** gcc -S writes `DWORD PTR -4[rbp]`; objdump -M intel writes `DWORD PTR [rbp-0x4]`. Both mean the 4 bytes at rbp − 4. In AT&T syntax gcc writes `addl %esi, %edi`, and objdump drops the size letter: `add %esi,%edi`.',
    ],
    experiments: [
      'Example 1: `add edi, esi` (Intel) means edi = edi + esi. The same instruction in AT&T syntax is `addl %esi, %edi`. Both are the bytes `01 f7`.',
      'Example 2: `mov eax, DWORD PTR [rbp-0x8]` copies the 4 bytes at address rbp − 8 into eax. Square brackets mean “the memory at this address”, not the address itself.',
      'Example 3: gcc -O2 compiles a function that doubles its input to `lea eax, [rdi+rdi]` / `ret`: no multiply instruction at all. The compiler picks whatever instructions compute the same result.',
    ],
    debug: {
      brief: 'A colleague reads `addl %esi, %edi` in gcc -S output and concludes the sum is stored in esi. The program’s later instructions use edi as if it held the sum. Who is right?',
      hint: 'Which notation is this, and where does it put the destination?',
      rootCause: 'The `%` signs and the size letter l show AT&T syntax, which puts the source first and the destination last. `addl %esi, %edi` means edi = edi + esi. In Intel syntax the same instruction is `add edi, esi`.',
      fix: 'Check the notation before reading operands, or ask for one consistently: gcc -S -masm=intel and objdump -d -M intel both print Intel syntax, destination first.',
    },
    quiz: [
      { q: 'In Intel syntax, what does `add edi, esi` do?', options: ['edi = edi + esi', 'esi = esi + edi', 'Adds the memory at edi and esi', 'Compares edi and esi'], answer: 0, explain: 'Intel syntax puts the destination first.' },
      { q: 'Real gcc -O2 output for a function. What does it compute?', code: 'add  edi, esi\nlea  eax, [rdi+rdx]\nret', options: ['a + b + c, for inputs in edi, esi, edx', 'The address of an array element', 'a * b + c', 'It loads a value from memory'], answer: 0, explain: 'edi = a + b, then eax = edi + edx = a + b + c. lea does not access memory.' },
      { q: '`cmovge eax, edi` after `cmp edi, esi` means:', options: ['if edi >= esi (signed) then eax = edi', 'jump if greater or equal', 'eax = 1 if edi >= esi, else 0', 'always copy edi to eax'], answer: 0, explain: 'A conditional move copies only when the condition holds; no jump is involved.' },
      { q: 'In AT&T syntax, which register receives the result of `addl %esi, %edi`?', options: ['edi', 'esi', 'Both', 'Neither: it only sets flags'], answer: 0, explain: 'AT&T puts the destination last.' },
    ],
    practical: { task: 'In Intel syntax, which register receives the result of `add edx, eax`? (register name)', accept: ['edx'], hint: 'Intel syntax: destination first.', explain: 'add edx, eax means edx = edx + eax.' },
  }),
];
