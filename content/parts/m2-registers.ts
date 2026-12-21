import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 2, status: 'ready' });

// m2-registers split into three one-idea parts. The parent lesson has no lab, so each part uses the 'cpu'
// lab from m2-cpu (its register table shows RIP, IR, RBP, RAX and the flags). The C program in part 2 is an
// optional extra: the learner has not met C yet, and its note says so.
export const m2RegistersParts: Lesson[] = [
  L({
    id: 'm2-registers.1', title: 'Data registers',
    summary: 'x86-64 has 16 general-purpose 64-bit registers, rax to r15, whose lower 32, 16 and 8 bits also have their own names.',
    prerequisites: ['m2-cpu', 'm1-overflow'],
    intro: [
      'A **register** is a small storage place inside the CPU, built from flip-flops. Reading or writing one takes a fraction of a clock cycle, far faster than memory, so programs keep the values they use most in registers.',
      '**General-purpose registers** (GPRs) can hold any integer or address. x86-64 has 16 of them, each 64 bits wide: **rax, rbx, rcx, rdx, rsi, rdi, rbp, rsp** and **r8 to r15**. One of them, rsp, is the stack pointer from the previous lesson. The program counter rip is **not** a general-purpose register.',
      'The lower parts of each register have their own names. **eax** is the low 32 bits of rax, **ax** the low 16 bits, **al** the low 8 bits. For r8 to r15 the names are r8d, r8w and r8b. They are not separate registers: writing al changes the low byte of rax.',
      'One rule surprises everyone: writing a 32-bit part (eax) sets the **upper 32 bits of rax to 0**. Writing a 16-bit or 8-bit part (ax, al) leaves the other bits unchanged.',
    ],
    terms: [
      { term: 'Register', meaning: 'A small, very fast storage location inside the CPU.' },
      { term: 'GPR', meaning: 'General-purpose register: usable for any integer or address.' },
      { term: 'rax / eax / ax / al', meaning: 'The 64-, 32-, 16- and 8-bit views of the same x86-64 register.' },
      { term: 'Zero-extend', meaning: 'Fill the upper bits with 0 when a smaller value is placed in a wider register.' },
    ],
    lab: { id: 'cpu', caption: 'Step to the last instruction, mov eax, DWORD PTR [rbp-0x4]. Its Write back puts 18 into eax, the low 32 bits of rax, and the upper 32 bits become 0, so the RAX row shows 18. RBP, another general-purpose register, is used to find n in memory.' },
    internals: [
      'The 16 general-purpose registers together form the CPU’s **register file**: rows of flip-flops with a decoder that picks which register to write and muxes that pick which ones to read. In machine code a register is named by a 4-bit number (0 = rax … 15 = r15).',
      'Why zero-extension? A common explanation: if writing eax kept the old upper half, every 32-bit instruction would depend on the previous value of rax, which would slow down CPUs that run many instructions at once. The 16- and 8-bit forms keep the older behaviour from earlier x86 processors.',
      'Details (optional): on Linux the System V calling convention passes the first six integer arguments of a function in rdi, rsi, rdx, rcx, r8 and r9 and returns the result in rax; rbx, rbp and r12 to r15 must be preserved by a called function. Besides the GPRs, x86-64 also has vector registers (xmm/ymm/zmm) for floating point and SIMD, and control registers that only the kernel can use.',
    ],
    experiments: [
      'Example 1: rax = 0x1122334455667788. After writing 0xff to al, rax = 0x11223344556677ff: only the low byte changed.',
      'Example 2: rax = 0x1122334455667788. After writing 0xffffffff to eax, rax = 0x00000000ffffffff: the 32-bit write cleared the upper half.',
      'Example 3: rax = 0x1122334455667788. After writing 0xffff to ax, rax = 0x112233445566ffff: a 16-bit write leaves the upper 48 bits alone.',
      'In the lab, which two general-purpose registers appear in the register table?',
    ],
    debug: {
      brief: 'A student expects rax to keep its upper half after an instruction writes eax. rax was 0x1122334455667788, eax is written with 5, and they predict rax = 0x1122334400000005. The real value is 5.',
      hint: 'What happens to the upper 32 bits when a 32-bit register is written on x86-64?',
      rootCause: 'On x86-64, every write to a 32-bit register zero-extends into the full 64-bit register. The upper half is cleared, not kept.',
      fix: 'Predict rax = 0x0000000000000005. Only 8- and 16-bit writes (al, ax) keep the rest of the register.',
    },
    quiz: [
      { q: 'A program writes 0xFFFFFFFF to eax. What happens to the upper 32 bits of rax?', options: ['They become 0', 'They keep their old value', 'They become all 1s', 'It depends on the flags'], answer: 0, explain: 'On x86-64, writing a 32-bit register zero-extends into the full 64-bit register.' },
      { q: 'How many general-purpose registers does x86-64 have?', options: ['16', '8', '32', '64'], answer: 0, explain: 'rax, rbx, rcx, rdx, rsi, rdi, rbp, rsp and r8 to r15.' },
      { q: 'Which of these is NOT a general-purpose register on x86-64?', options: ['rip', 'rsp', 'r12', 'rdi'], answer: 0, explain: 'rip is the program counter, a separate register; rsp is a GPR reserved for the stack.' },
      { q: 'rax = 0x1122334455667788. After writing 0x00 to al, what is rax?', options: ['0x1122334455667700', '0x0000000000000000', '0x0022334455667788', '0x0000000055667700'], answer: 0, explain: 'An 8-bit write changes only the low byte.' },
    ],
    practical: { task: 'What is the name of the low 8 bits of rax? (register name)', accept: ['al'], hint: 'The 16-bit part is ax; split it into high and low bytes.', explain: 'al is the low byte of ax, eax and rax.' },
  }),

  L({
    id: 'm2-registers.2', title: 'Flags',
    summary: 'The flags register rflags records facts about the last result: ZF (zero), SF (sign), CF (unsigned carry) and OF (signed overflow).',
    prerequisites: ['m2-registers.1'],
    intro: [
      'The ALU reports facts about each arithmetic result as **flags**, single bits collected in the **flags register**, **rflags** on x86-64. Four matter most.',
      '**ZF** (zero flag) is 1 when the result is 0. **SF** (sign flag) is a copy of the top bit of the result: 1 means negative if you read it as a signed number. **CF** (carry flag) is 1 when there was a carry out of the top bit (or a borrow into it when subtracting): the result is wrong as an **unsigned** number. **OF** (overflow flag) is 1 when the result has the wrong sign: it is wrong as a **signed** number.',
      'The ALU does not know whether you mean the bits as signed or unsigned, so it sets both CF and OF every time. In 8 bits, 200 + 100 gives 44 with CF = 1 (300 does not fit in 0..255) but OF = 0 (as signed, −56 + 100 = 44 is correct).',
      'Decisions use the flags. A compare subtracts two values and keeps only the flags; a conditional jump then tests them. Signed and unsigned comparisons test **different** flags.',
    ],
    terms: [
      { term: 'rflags', meaning: 'The x86-64 flags register. CF is bit 0, ZF bit 6, SF bit 7, OF bit 11.' },
      { term: 'ZF / SF', meaning: 'Zero flag (result is 0) / sign flag (top bit of the result).' },
      { term: 'CF', meaning: 'Carry flag: carry out of, or borrow into, the top bit; unsigned overflow.' },
      { term: 'OF', meaning: 'Overflow flag: the result has the wrong sign; signed overflow.' },
      { term: 'Conditional jump', meaning: 'A jump that happens only if some combination of flags is set.' },
    ],
    lab: { id: 'cpu', caption: 'Step to the Execute phase of the add. 13 + 5 = 18: not zero (ZF = 0), top bit 0 (SF = 0), no carry out (CF = 0), no signed overflow (OF = 0). Then step on: the next instruction, a mov, leaves the flags unchanged.' },
    program: {
      code: `#include <stdio.h>\n#include <stdint.h>\n\n// Compute the four x86-64 status flags for an 8-bit ADD, the way the ALU does\nvoid add8(uint8_t a, uint8_t b) {\n    unsigned wide = a + b;               // 9 bits: room for the carry\n    uint8_t r = wide & 0xFF;             // what the 8-bit register keeps\n    int zf = (r == 0);                   // Zero flag\n    int sf = (r >> 7) & 1;               // Sign flag = top bit of the result\n    int cf = (wide >> 8) & 1;            // Carry flag = carry out of bit 7\n    int of = ((a ^ r) & (b ^ r) & 0x80) != 0;   // both inputs' sign differs from result's\n    printf("%3d + %3d = %3d | ZF=%d SF=%d CF=%d OF=%d | signed: %4d + %4d = %4d\\n",\n           a, b, r, zf, sf, cf, of, (int8_t)a, (int8_t)b, (int8_t)r);\n}\n\nint main(void) {\n    add8(20, 22);\n    add8(200, 100);    // unsigned carry\n    add8(100, 50);     // signed overflow\n    add8(128, 128);    // both\n    add8(255, 1);      // result is zero\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: it models how the ALU sets ZF, SF, CF and OF for an 8-bit ADD. Each line shows the sum as unsigned, the four flags, and the same bytes read as signed numbers. Compare line 2 (CF = 1, OF = 0) with line 3 (CF = 0, OF = 1). (Details: reading bytes above 127 as signed is implementation-defined in C; gcc wraps them modulo 256.)',
    },
    internals: [
      'The OF rule: when two numbers with the same sign are added, signed overflow happened if the result has the other sign. Adding numbers of different signs can never overflow. CF is simply the 9th bit of the 8-bit sum.',
      'Not every instruction changes the flags. Arithmetic and logic instructions (add, sub, cmp, and, or, xor) set them; mov and lea leave them alone. So a mov between a compare and the jump that tests it does not spoil the result.',
      'Details (optional): gcc 13 at -O2 compiles a signed “a < b” to cmp followed by setl, and an unsigned one to cmp followed by setb. setl (“less”) tests SF ≠ OF; setb (“below”) tests CF = 1. That one instruction is the whole difference between signed and unsigned less-than in hardware.',
    ],
    experiments: [
      'Example 1: 8-bit 127 + 1 = 128 (0x80). ZF = 0, SF = 1 (top bit set), CF = 0 (128 fits in 0..255), OF = 1 (as signed, 127 + 1 should be 128 but the result reads as −128).',
      'Example 2: 8-bit 0x80 + 0x80 = 0x100, which keeps 0x00. ZF = 1, SF = 0, CF = 1 (carry out), OF = 1 (−128 + −128 does not fit in a signed byte).',
      'Example 3: 8-bit compare 5 − 7. The result 0xfe is thrown away; CF = 1 (a borrow: 5 is below 7 as unsigned), SF = 1, OF = 0, ZF = 0. Since SF ≠ OF, 5 is also less than 7 as signed.',
      'In the lab, which instruction is the only one that changes the flags?',
    ],
    debug: {
      brief: 'A byte counter (unsigned, 0..255) adds 200 + 100 and checks the OF flag to detect overflow. It reports no overflow, although 300 does not fit in a byte.',
      hint: 'The counter is unsigned. Which flag reports unsigned overflow?',
      rootCause: 'OF reports signed overflow. As signed numbers, −56 + 100 = 44 is correct, so OF = 0. For unsigned numbers the right test is the carry out of the top bit, CF, and 200 + 100 sets CF = 1.',
      fix: 'Test CF for unsigned values and OF for signed values.',
    },
    quiz: [
      { q: '8-bit ADD: 0x80 + 0x80. Which flags are set?', options: ['ZF, CF and OF', 'Only CF', 'Only OF', 'SF and OF'], answer: 0, explain: 'The result is 0x00 (ZF), there is a carry out (CF), and −128 + −128 does not fit in a signed byte (OF).' },
      { q: '8-bit ADD: 100 + 50. Which flags are set?', options: ['SF and OF', 'CF only', 'ZF and CF', 'None'], answer: 0, explain: '150 = 0x96: top bit set (SF), fits unsigned (CF = 0), but two positives gave a negative signed result (OF).' },
      { q: 'An unsigned compare checks “a below b”. Which flag does it test?', options: ['CF', 'SF', 'ZF', 'OF'], answer: 0, explain: '“Below” means the subtraction a − b needed a borrow: CF = 1.' },
      { q: 'Which flag is a copy of the top bit of the result?', options: ['SF', 'ZF', 'CF', 'OF'], answer: 0, explain: 'The sign flag copies the top bit: 1 means negative when read as signed.' },
    ],
    practical: { task: 'An 8-bit ADD computes 255 + 1. Type the flags that are set, separated by spaces, in the order ZF SF CF OF (only the ones that are 1).', accept: ['zf cf', 'cf zf', 'zf, cf', 'zf,cf'], hint: 'The result is 0, there is a carry out, and −1 + 1 = 0 is fine as signed.', explain: 'Result 0 → ZF = 1; carry out of bit 7 → CF = 1; SF = 0; OF = 0.' },
  }),

  L({
    id: 'm2-registers.3', title: 'Instruction register',
    summary: 'The textbook instruction register holds the instruction being decoded; real x86-64 cores have no such register visible to programs.',
    prerequisites: ['m2-registers.2'],
    intro: [
      'In the classic textbook CPU, fetched instruction bytes are placed in an **instruction register** (IR). It holds the instruction currently being decoded, so the control unit has a steady copy of the opcode and operands to decode, whatever the program counter and memory do meanwhile.',
      'The lab uses this model: after each Fetch, the IR row shows the instruction’s bytes, for example 83 45 fc 05 for the add.',
      'A real x86-64 processor differs here. It has **no architecturally visible instruction register**: no instruction can read or write one, and it does not appear among the registers a debugger shows (rax…r15, rip, rflags). Inside, the core fetches instruction bytes in blocks into internal buffers, decodes them into **micro-operations**, and keeps those in internal queues. The IR is a useful model of that job, not a real x86-64 register.',
    ],
    terms: [
      { term: 'Instruction register (IR)', meaning: 'Textbook register holding the instruction being decoded.' },
      { term: 'Architecturally visible', meaning: 'Part of what programs can see and use (registers, flags, memory), as opposed to hidden internal machinery.' },
      { term: 'Micro-operation', meaning: 'A small internal step that a real x86-64 core breaks an instruction into.' },
    ],
    lab: { id: 'cpu', caption: 'Watch the IR row. At the second Fetch step of each instruction it fills with that instruction’s bytes (7, then 4, then 3), and the Decode step reads them. This is the textbook model: real x86-64 cores have no IR that programs can see.' },
    internals: [
      'Why the textbook model has an IR: the instruction must stay steady while it is decoded and executed, even if the program counter moves on and memory is busy with other work. A register of flip-flops loaded at fetch time gives the control unit a stable copy.',
      'Why x86-64 does not fit it neatly: instructions are 1 to 15 bytes long and a modern core decodes several per clock cycle, so there is no single fixed-width register holding “the” instruction. The work is spread across fetch buffers, decoders and micro-operation queues, none of which programs can access.',
      'Details (optional): what programs do see is defined by the instruction set: the 16 general-purpose registers, rip, rflags, and the vector and system registers. Everything else in the core, including all the buffers that play the IR’s role, may differ between processor models without breaking any program.',
    ],
    experiments: [
      'Example 1: in the lab, fetching the instruction at 0x1155 loads IR with c7 45 fc 0d 00 00 00, all 7 bytes. The control unit decodes c7 as the opcode.',
      'Example 2: in the lab, while IR holds the add (83 45 fc 05) during Decode and Execute, RIP still says 0x115c; only at the Next step does it become 0x1160. The IR holds the instruction itself; RIP holds an address.',
      'Example 3: in a debugger on a real x86-64 machine, the register list shows rax…r15, rip and rflags (and more), but no IR. There is nothing there to show.',
      'In the lab, how many bytes does the IR hold for the last instruction?',
    ],
    debug: {
      brief: 'A student writes: “on x86-64 I can read the current instruction from the IR register with a mov, just like rax”. What is wrong?',
      hint: 'Is the instruction register part of what x86-64 programs can see?',
      rootCause: 'x86-64 has no architecturally visible instruction register. The IR is a textbook model; the real core keeps instruction bytes and micro-operations in internal buffers that no instruction can name.',
      fix: 'Treat the IR as a model of how the core holds the instruction it is decoding. To look at instruction bytes, read them from memory at the address in rip, for example with a debugger or disassembler.',
    },
    quiz: [
      { q: 'Which x86-64 instruction reads the instruction register?', options: ['None: x86-64 has no instruction register visible to programs', 'mov', 'push', 'cmp'], answer: 0, explain: 'The IR is a textbook model; real x86-64 cores keep fetched bytes in internal buffers.' },
      { q: 'In the textbook model, what does the IR hold?', options: ['The instruction currently being decoded', 'The address of the next instruction', 'The top of the stack', 'The result of the last addition'], answer: 0, explain: 'The program counter holds an address; the IR holds the instruction itself.' },
      { q: 'In the lab, how many bytes does the IR hold for the add instruction?', options: ['4', '7', '3', '8'], answer: 0, explain: '83 45 fc 05 is 4 bytes.' },
    ],
    practical: { task: 'In the lab, what bytes does the IR hold for the add instruction? (hex bytes separated by spaces)', accept: ['83 45 fc 05', '8345fc05', '0x83 0x45 0xfc 0x05'], hint: 'They are shown next to add DWORD PTR [rbp-0x4], 0x5.', explain: 'The add instruction is the 4 bytes 83 45 fc 05.' },
  }),
];
