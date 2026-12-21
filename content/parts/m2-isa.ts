import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 2, status: 'ready' });

// m2-isa split into x86-64 example → Arm64 comparison. x86-64 bytes are real gcc 13.3 / objdump
// (binutils 2.42) output on x86-64 Ubuntu 24.04. No Arm64 toolchain was available, so the Arm64 part
// states only standard architectural facts: fixed 32-bit instructions, 31 general registers x0–x30,
// load/store architecture. Architecture comes before the C course: the programs are optional models.
export const parts: Lesson[] = [
  L({
    id: 'm2-isa.1', title: 'x86-64 example',
    summary: 'An instruction set architecture is the contract between software and hardware; x86-64, the ISA of most PCs and servers, has variable-length instructions that can work directly on memory.',
    prerequisites: ['m2-asm', 'm1-endian'],
    intro: [
      'An **instruction set architecture** (ISA) is the contract between software and hardware: the registers, the instructions and their encodings, and how memory is addressed. Any processor that implements the ISA runs the same machine code, whoever built it. One particular hardware design that implements it is a **microarchitecture**.',
      '**x86-64** (also called AMD64 or Intel 64) is the 64-bit extension of Intel’s x86 family, designed by AMD and later adopted by Intel. It runs most desktop PCs, laptops and data-centre servers, and everything in this module so far was real x86-64 output.',
      'x86-64 is a **CISC** design (complex instruction set computer). Instructions are 1 to 15 bytes long, many of them can read or write memory directly, and decades of backward compatibility are kept. It has 16 general-purpose 64-bit registers (rax, rbx, rcx, rdx, rsi, rdi, rbp, rsp and r8–r15), the instruction pointer rip (its program counter), and a flags register, rflags.',
    ],
    terms: [
      { term: 'ISA', meaning: 'Instruction set architecture: the programmer-visible contract of a CPU family.' },
      { term: 'Microarchitecture', meaning: 'One particular hardware design that implements an ISA.' },
      { term: 'x86-64 / AMD64', meaning: 'The 64-bit version of the x86 ISA, used by Intel and AMD processors.' },
      { term: 'CISC', meaning: 'Complex instruction set computer: variable-length instructions, many of which can use memory operands.' },
      { term: 'rip', meaning: 'The x86-64 instruction pointer: its name for the program counter.' },
    ],
    program: {
      code: `#include <stdio.h>

// The first six instructions of main in the lab's hello.c, as objdump shows them
// (gcc 13.3 -O0 on x86-64): the text of each and its length in bytes.
const char *text[6] = {"endbr64", "push rbp", "mov rbp,rsp", "sub rsp,0x10",
                       "mov DWORD PTR [rbp-0x4],0xd", "add DWORD PTR [rbp-0x4],0x5"};
int len[6] = {4, 1, 3, 4, 7, 4};

int main(void) {
    int offset = 0;
    for (int i = 0; i < 6; i++) {
        printf("%2x: %-28s length %d\\n", offset, text[i], len[i]);
        offset = offset + len[i];
    }
    printf("6 instructions, %d bytes\\n", offset);
    return 0;
}
`,
      note: 'You do not need to read the C yet: the table at the top is real objdump output, and the program only adds up the lengths. Watch the offsets in the output (in hex): 0, 4, 5, 8, c, 13. They match objdump’s listing exactly, and every instruction has a different length.',
    },
    internals: [
      'Memory operands: `add DWORD PTR [rbp-0x4], 0x5` (bytes `83 45 fc 05`) is one instruction that reads 4 bytes from memory, adds 5 and writes the result back to memory. The CPU splits such an instruction internally into simpler steps, but the program sees one instruction.',
      'Byte order: x86-64 is little-endian, for data in memory and for constants inside instructions. `c7 45 fc 0d 00 00 00` stores 13 as `0d 00 00 00`, lowest byte first, exactly like a 4-byte integer in memory.',
      'Details (optional): writing a 32-bit register such as eax clears the upper 32 bits of the full 64-bit register rax. The 15-byte limit and the many prefixes are why x86-64 cores need complex decoders; internally, modern cores translate instructions into simpler micro-operations.',
    ],
    experiments: [
      'Example 1: the six instructions in the program take 4 + 1 + 3 + 4 + 7 + 4 = 23 bytes (0x17). The 7-byte one, `c7 45 fc 0d 00 00 00`, holds both a displacement (fc = −4) and a 4-byte constant (13).',
      'Example 2: `add DWORD PTR [rbp-0x4], 0x5` reads memory, computes and writes memory in one instruction: the C statement n = n + 5 from the lab became exactly this.',
      'Example 3: `mov eax, 0x5` is `b8 05 00 00 00`: 5 bytes, of which 4 are the constant stored little-endian. `ret` is the single byte `c3`.',
    ],
    debug: {
      brief: 'Someone disassembles hello.o starting at offset 0xd instead of 0xc, one byte into the 7-byte instruction `c7 45 fc 0d 00 00 00`. objdump prints `rex.RB cld`, `or eax,0x83000000` and later `(bad)`. The file is not damaged. What went wrong?',
      hint: 'Where does each x86-64 instruction start, and how would the CPU know?',
      rootCause: 'x86-64 instructions have different lengths, so the only way to find where each one starts is to decode from a known instruction start. Starting one byte late reads the middle of an instruction as if it were an opcode, and every following boundary is wrong too: the same bytes decode into nonsense.',
      fix: 'Decode from a real instruction boundary, such as the start of a function (objdump -d does this for every symbol). Instruction boundaries are a property of the code’s start point, not of the bytes alone.',
    },
    quiz: [
      { q: 'What is an instruction set architecture (ISA)?', options: ['The contract of registers, instructions and encodings that software relies on', 'One particular chip design', 'The operating system', 'The compiler’s optimization settings'], answer: 0, explain: 'The ISA is the contract; a microarchitecture is one hardware implementation of it.' },
      { q: 'How long is an x86-64 instruction?', options: ['1 to 15 bytes', 'Always 4 bytes', 'Always 8 bytes', '2 or 4 bytes'], answer: 0, explain: 'x86-64 is variable-length: c3 is 1 byte, c7 45 fc 0d 00 00 00 is 7.' },
      { q: 'What does `add DWORD PTR [rbp-0x4], 0x5` show about x86-64?', options: ['One instruction can read memory, compute and write memory', 'Only registers can be added', 'Every instruction is 4 bytes', 'Constants are stored big-endian'], answer: 0, explain: 'CISC designs allow memory operands in arithmetic instructions.' },
      { q: 'How many general-purpose 64-bit registers does x86-64 have?', options: ['16', '8', '31', '32'], answer: 0, explain: 'rax, rbx, rcx, rdx, rsi, rdi, rbp, rsp and r8–r15.' },
    ],
    practical: { task: 'Add up the lengths in the program: how many bytes do the six instructions take? (decimal number)', accept: ['23', '0x17'], hint: '4 + 1 + 3 + 4 + 7 + 4.', explain: '23 bytes, 0x17 in hex: the next instruction in objdump’s listing starts at offset 0x17.' },
  }),

  L({
    id: 'm2-isa.2', title: 'Arm64 comparison',
    summary: 'ARM64 (AArch64) is a RISC design: every instruction is exactly 32 bits, there are 31 general-purpose registers x0–x30, and only load and store instructions touch memory.',
    prerequisites: ['m2-isa.1'],
    intro: [
      '**ARM64** (officially **AArch64**) is Arm’s 64-bit architecture. It runs nearly all smartphones, Apple silicon Macs, and many servers and network devices. It is a **RISC** design (reduced instruction set computer), built on different choices from x86-64.',
      '**Fixed length.** Every ARM64 instruction is exactly 4 bytes (32 bits). Instruction k of a function starts at byte 4 × k, so the CPU can find and decode several instructions at once without first working out their lengths.',
      '**More registers, and load/store.** ARM64 has 31 general-purpose 64-bit registers, x0 to x30 (x86-64 has 16). It is a **load/store architecture**: arithmetic works only on registers, and memory is reached only by **load** (memory → register) and **store** (register → memory) instructions. Where x86-64 adds 5 to a value in memory with one instruction, ARM64 needs three: a load, an add on a register, and a store.',
    ],
    terms: [
      { term: 'ARM64 / AArch64', meaning: 'The 64-bit Arm instruction set architecture.' },
      { term: 'RISC', meaning: 'Reduced instruction set computer: fixed-length instructions, arithmetic on registers only.' },
      { term: 'Load / store', meaning: 'An instruction that copies a value from memory into a register / from a register into memory.' },
      { term: 'Load/store architecture', meaning: 'Only load and store instructions access memory; all arithmetic uses registers.' },
      { term: 'x0–x30', meaning: 'The 31 general-purpose 64-bit registers of ARM64.' },
    ],
    program: {
      code: `#include <stdio.h>

// Where does instruction k start?
// x86-64: add up the real lengths of the earlier instructions (from the previous part).
// ARM64: every instruction is 4 bytes, so instruction k starts at 4 * k.
int x86len[6] = {4, 1, 3, 4, 7, 4};

int main(void) {
    int x86 = 0;
    printf("instruction  x86-64 offset  ARM64 offset\\n");
    for (int k = 0; k < 6; k++) {
        printf("%11d  %13d  %12d\\n", k, x86, 4 * k);
        x86 = x86 + x86len[k];
    }
    return 0;
}
`,
      note: 'You do not need to read the C yet: watch the two offset columns. The x86-64 column (the real instructions from the previous part) can only be found by adding up every earlier length; the ARM64 column is simply 0, 4, 8, 12 … for any ARM64 code. The two columns describe different programs: only the rule for finding instruction starts is being compared.',
    },
    internals: [
      'Fixed 32-bit instructions mean the instruction fields sit at known positions and every boundary is known in advance, which makes decoding simpler and lets the CPU decode several instructions side by side. The price is size: a 32-bit instruction has no room for a full 32-bit constant next to its opcode, so a large constant has to be built from several instructions or loaded from memory, while x86-64 can put a 4-byte constant inside a single instruction.',
      'Load/store design moves memory access into separate instructions. x86-64’s `add DWORD PTR [rbp-0x4], 0x5` becomes, on a load/store machine, three steps: load the value into a register, add 5 to the register, store the register back. The work is the same; it is spelled out as separate instructions.',
      'Details (optional): the two ISAs share much in practice. Both are 64-bit, and both are implemented by deeply pipelined cores with caches, and inside an x86-64 core instructions are split into simpler operations much like RISC instructions. A C program written portably compiles for either; the compiler chooses the instructions.',
    ],
    experiments: [
      'Example 1: an ARM64 function of 7 instructions is exactly 7 × 4 = 28 bytes, and its fifth instruction starts at byte 16. An x86-64 function of 7 instructions could be anywhere from 7 to 105 bytes.',
      'Example 2: “add 5 to the 4-byte value at rbp − 4” is one x86-64 instruction, `83 45 fc 05`. ARM64 code does it with three ordinary instructions: load the value into a register, add 5, store it back — 3 × 4 = 12 bytes of instructions.',
      'Example 3: a calculation that works with 20 whole numbers at once can fit them all in ARM64’s 31 general-purpose registers, but not in x86-64’s 16. More registers means fewer trips to memory.',
    ],
    debug: {
      brief: 'A homemade disassembler finds instructions by stepping through the code 4 bytes at a time. On ARM64 code it works perfectly. On x86-64 code it prints nonsense after the first few instructions.',
      hint: 'Is every x86-64 instruction 4 bytes long?',
      rootCause: 'Stepping 4 bytes at a time is correct only for a fixed-length ISA. ARM64 instructions are all 32 bits, so every 4-byte step lands on a boundary. x86-64 instructions are 1 to 15 bytes long: in hello.c’s main the steps to 4, 8 and 12 happen to land on instruction starts, but they silently skip `mov rbp,rsp` at offset 5, and the step to 16 (0x10) lands inside the 7-byte instruction that starts at 0xc. From there everything decodes as garbage.',
      fix: 'For x86-64, decode each instruction to learn its length and move by that length (as objdump does). The 4-byte rule is valid for ARM64 only.',
    },
    quiz: [
      { q: 'How long is every ARM64 (AArch64) instruction?', options: ['4 bytes (32 bits)', '1 to 15 bytes', '8 bytes', '2 or 4 bytes'], answer: 0, explain: 'AArch64 uses a fixed 32-bit encoding.' },
      { q: 'How many general-purpose registers does ARM64 have?', options: ['31 (x0–x30)', '16', '8', '64'], answer: 0, explain: 'x0 to x30: 31 general-purpose 64-bit registers. x86-64 has 16.' },
      { q: 'What does “load/store architecture” mean?', options: ['Only load and store instructions access memory; arithmetic uses registers', 'Every instruction loads and stores memory', 'Instructions are loaded from flash', 'The CPU has no registers'], answer: 0, explain: 'On ARM64, adding to a value in memory takes a load, an add and a store.' },
      { q: 'At which byte offset does instruction number 10 (counting from 0) of an ARM64 function start?', options: ['40', '10', '36', 'It depends on the instructions'], answer: 0, explain: 'Fixed 4-byte instructions: 4 × 10 = 40.' },
    ],
    practical: { task: 'An ARM64 function has 7 instructions. How many bytes of code is it? (number)', accept: ['28', 'twenty-eight'], hint: 'Every instruction is 4 bytes.', explain: '7 × 4 = 28 bytes.' },
  }),
];
