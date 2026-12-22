import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 2, status: 'ready' });

// m2-cpu split into five one-idea parts, each built around the parent's 'cpu' lab (three real x86-64
// instructions gcc produced for n = n + 5). The C programs are optional extras: the learner has not met C
// yet, and each note says so.
export const m2CpuParts: Lesson[] = [
  L({
    id: 'm2-cpu.1', title: 'CPU overview',
    summary: 'A CPU does one thing in a loop: fetch the next instruction from memory and carry it out. An ALU, a control unit and a few special registers do the work.',
    prerequisites: ['m2-adders', 'm2-muxdec', 'm2-latches'],
    intro: [
      'A **CPU** (central processing unit, the processor) does one thing over and over: **read the next instruction from memory, then carry it out**. An **instruction** is just a number stored as bytes. A program is a long list of them.',
      'It is built from the circuits of the earlier lessons. The **ALU** (arithmetic logic unit) calculates: adders and gates, with a mux choosing which result to use. **Registers** (rows of flip-flops) hold the values being worked on. The **control unit** reads each instruction and sets every mux select line and enable so the data flows the right way.',
      'Two registers have special jobs. The **program counter** (PC) holds the address of the next instruction, so the CPU knows where to fetch. The **stack pointer** (SP) holds the address of the top of the **stack**, a memory area that remembers where to return to and keeps temporary values. The next four parts look at each block in turn.',
      'The lab runs three real instructions from an **x86-64** processor (the kind in most PCs and servers). Each comes from a line of a C program, shown beside it only as a label: you do not need to read the C.',
    ],
    terms: [
      { term: 'CPU', meaning: 'The processor: fetches instructions from memory and executes them.' },
      { term: 'Instruction', meaning: 'One machine-level command, stored in memory as bytes.' },
      { term: 'ALU', meaning: 'Arithmetic logic unit: computes arithmetic and bitwise results.' },
      { term: 'Control unit', meaning: 'Decodes instructions and generates the control signals for the rest of the CPU.' },
      { term: 'Program counter (PC)', meaning: 'Register holding the address of the next instruction.' },
      { term: 'Stack pointer (SP)', meaning: 'Register holding the address of the top of the stack.' },
      { term: 'x86-64', meaning: 'The 64-bit instruction set of most PC and server processors (Intel and AMD).' },
    ],
    lab: { id: 'cpu', caption: 'Press Next and watch which block lights up at each step: fetch (memory → control unit), decode (control unit), execute (ALU), write back (registers or memory), next (RIP, the x86-64 program counter, moves on).' },
    internals: [
      '**Set up.** The **data path** is everything values flow through: registers, the ALU, buses and muxes. The **control** decides, cycle by cycle, which way they flow. Every instruction follows one pattern: the control unit sets up the data path, and one clock edge later the results are in registers.',
      '**Compute.** The ALU never reads memory itself. Other machinery moves data between memory and registers, and the ALU works on what it is given. In the lab the add instruction reads n from memory, the ALU adds 5, and the result is written back.',
      '**Real cores (optional).** The lab’s steps are a teaching model. Real x86-64 cores split instructions into smaller internal operations and overlap and reorder many instructions at once. The visible result in registers and memory is the same as running them one by one.',
    ],
    experiments: [
      'Example 1: the lab’s second instruction is the 4 bytes 83 45 fc 05. To the CPU these bytes are the instruction. The text add DWORD PTR [rbp-0x4], 0x5 is only a human-readable spelling of them.',
      'Example 2: for that add, the control unit decodes the bytes, the memory value 13 is read, the ALU computes 13 + 5 = 18, and 18 is written back to the same place in memory. Four blocks, one instruction.',
      'Example 3: after each instruction RIP grows by that instruction’s length: 7 bytes, then 4, then 3. The CPU always knows where the next instruction starts.',
      'In the lab, count the steps for each instruction. Why does the first one have fewer steps than the second?',
    ],
    debug: {
      brief: 'A student’s notes say: “the ALU fetches the next instruction from memory and decides what to do with it”. What is wrong?',
      hint: 'Which block works out what an instruction means, and which register says where it is?',
      rootCause: 'The ALU only calculates what it is told. The program counter says where the next instruction is, the instruction bytes are fetched from memory, and the control unit decodes them and tells the ALU which operation to do.',
      fix: '“The CPU fetches the instruction at the address in the program counter; the control unit decodes it and tells the ALU what to compute.”',
    },
    quiz: [
      { q: 'What does a CPU do over and over?', options: ['Fetch the next instruction and carry it out', 'Translate C into machine code', 'Refresh the memory chips', 'Add 1 to every register'], answer: 0, explain: 'Fetch, then execute, then fetch the next one: that loop is all a CPU does.' },
      { q: 'Which block decides which operation the ALU performs?', options: ['The control unit, after decoding the instruction', 'The ALU itself', 'The stack pointer', 'Main memory'], answer: 0, explain: 'The control unit generates the ALU’s operation-select signals.' },
      { q: 'How is a program stored in memory?', options: ['As bytes: each instruction is a short sequence of numbers', 'As text that the CPU reads letter by letter', 'As a circuit diagram', 'Only inside the registers'], answer: 0, explain: 'Instructions are numbers; the lab shows each one’s bytes.' },
    ],
    practical: { task: 'In the lab, how many bytes long is the first instruction (mov DWORD PTR [rbp-0x4], 0xd)? (number)', accept: ['7'], hint: 'Count the bytes shown next to it.', explain: 'c7 45 fc 0d 00 00 00 is 7 bytes, which is why RIP moves from 0x1155 to 0x115c.' },
  }),

  L({
    id: 'm2-cpu.2', title: 'Arithmetic unit',
    summary: 'The ALU computes every arithmetic and logic result at once, keeps the one the operation code asks for, and reports facts about it in flags.',
    prerequisites: ['m2-cpu.1'],
    intro: [
      'The **ALU** (arithmetic logic unit) is the part of the CPU that calculates. It takes two input values, each an **operand**, and an **operation code** that says what to do: add, subtract, AND, OR, XOR, shift or compare.',
      'You can build it from what you already know. An adder computes the sum, a row of AND gates the bitwise AND, and so on, all at the same time. **Every unit computes; the output mux keeps one.** Its select lines are the operation code.',
      'Besides the result, the ALU produces flags. Each **flag** is a single bit that describes the result. The **zero flag** (ZF) is 1 when the result is 0. Others record whether the result is negative and whether it overflowed. The CPU uses flags to make decisions; the registers lesson covers all four main flags.',
    ],
    terms: [
      { term: 'ALU', meaning: 'Arithmetic logic unit: computes arithmetic and bitwise results and sets flags.' },
      { term: 'Operand', meaning: 'An input value of an operation.' },
      { term: 'Operation code', meaning: 'The control input that tells the ALU which operation to perform.' },
      { term: 'Flag', meaning: 'A single bit the ALU sets to describe a result (zero, negative, carry, overflow).' },
      { term: 'Zero flag (ZF)', meaning: 'Set to 1 when the result is 0.' },
    ],
    lab: { id: 'cpu', caption: 'Step to the Execute phase of the add instruction. The control unit tells the ALU to add; the ALU computes 13 + 5 = 18 and sets the flags: in the register table ZF, SF, CF and OF are all 0 for this result.' },
    program: {
      code: `#include <stdio.h>\n\n// An ALU model: compute every result, then a mux picks one by operation number\nint alu(int op, int a, int b) {\n    int results[4] = {(a + b) & 0xFF, (a - b) & 0xFF, a & b, a | b};   // 8-bit results\n    return results[op];\n}\n\nint main(void) {\n    const char *name[4] = {"ADD", "SUB", "AND", "OR"};\n    int a[2] = {12, 6}, b[2] = {10, 6};\n    for (int k = 0; k < 2; k++) {\n        for (int op = 0; op < 4; op++) {\n            int r = alu(op, a[k], b[k]);\n            printf("%s %d, %d -> %d  ZF=%d\\n", name[op], a[k], b[k], r, r == 0);\n        }\n    }\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: it models an 8-bit ALU. All four results are computed, then the operation number picks one, just like a mux. Look at the line SUB 6, 6: the result is 0, so ZF = 1. Every other line has ZF = 0.',
    },
    internals: [
      '**Subtract.** Subtraction reuses the adder: a − b is computed as a + (NOT b) + 1, the two’s complement trick from Module 1. One adder, a row of NOT gates and a carry-in of 1 give both ADD and SUB.',
      '**Compare.** A **compare** is a subtraction whose result is thrown away: only the flags are kept. If a − b sets ZF = 1, the two values were equal.',
      '**Flags on x86-64 (optional).** Arithmetic and logic instructions (add, sub, and, or, xor, cmp) set the flags; mov does not change them. AND, OR and XOR always clear the carry and overflow flags.',
    ],
    experiments: [
      'Example 1: operation ADD, operands 13 and 5. The adder produces 18, the output mux selects it, and ZF = 0 because 18 is not 0. This is the add step in the lab.',
      'Example 2: operation AND, operands 12 (1100) and 10 (1010). Each bit is ANDed: 1000 = 8. The adder also computed 22 at the same moment, but the mux ignores it.',
      'Example 3: operation SUB, operands 6 and 6. The result is 0, so ZF = 1. A compare of 6 with 6 does the same subtraction and keeps only ZF = 1: “equal”.',
      'In the lab, find the one instruction where the ALU does arithmetic on n. Which phase is it?',
    ],
    debug: {
      brief: 'A student draws an ALU with an adder, an AND row and an OR row, all wired straight to the output wire with no mux. The output is often wrong.',
      hint: 'All three circuits produce a result at the same time. What chooses between them?',
      rootCause: 'Without a mux the three results fight over one wire. The ALU must compute them in parallel and then select exactly one, using the operation code as the mux select lines.',
      fix: 'Put a mux after the three circuits and drive its select lines with the operation code from the control unit.',
    },
    quiz: [
      { q: 'In an ALU, what picks which result reaches the output?', options: ['A mux driven by the operation code', 'The program counter', 'The zero flag', 'Whichever circuit finishes first'], answer: 0, explain: 'All results are computed; the operation code selects one.' },
      { q: 'An ALU subtracts 9 − 9. What is the zero flag?', options: ['1', '0', '9', 'Unknown'], answer: 0, explain: 'The result is 0, so ZF = 1.' },
      { q: 'What is a compare (cmp) operation?', options: ['A subtraction that keeps only the flags', 'An addition that keeps only the result', 'A copy from memory to a register', 'A jump to another instruction'], answer: 0, explain: 'The difference is thrown away; the flags say whether it was zero, negative, and so on.' },
    ],
    practical: { task: 'An ALU performs OR on 1100 and 0011 (binary). Type the 4-bit result.', accept: ['1111'], hint: 'Each output bit is 1 if either input bit is 1.', explain: '1100 OR 0011 = 1111 (15).' },
  }),

  L({
    id: 'm2-cpu.3', title: 'Control unit',
    summary: 'The control unit decodes each instruction’s bytes into control signals: mux selects, the ALU operation, and which register or memory location to write.',
    prerequisites: ['m2-cpu.2'],
    intro: [
      'The ALU can do many operations, and muxes can route values many ways. Something has to decide which, for each instruction. That is the **control unit**: the conductor of the CPU.',
      'First it **decodes** the instruction: from its bytes it works out what kind of instruction it is and what its operands are. The part that names the operation is the **opcode**. On x86-64 the lab’s add instruction starts with the opcode byte 83.',
      'Then it produces **control signals**: the select lines of every mux, the ALU operation code, and the write enables that say which register or memory location receives the result. **The data path does the work; the control unit drives it.**',
      'Some CPUs carry out complex instructions with **microcode**: a small internal program that runs the instruction step by step.',
    ],
    terms: [
      { term: 'Decode', meaning: 'Work out from an instruction’s bytes what operation it is and which operands it uses.' },
      { term: 'Opcode', meaning: 'The part of an instruction that says which operation to perform.' },
      { term: 'Control signals', meaning: 'Mux selects, ALU operation code and write enables set by the control unit.' },
      { term: 'Data path', meaning: 'The registers, ALU, buses and muxes that values flow through.' },
      { term: 'Microcode', meaning: 'A small internal program inside some CPUs that carries out a complex instruction step by step.' },
    ],
    lab: { id: 'cpu', caption: 'Stop at each Decode step. Read the note: from the opcode byte (c7, 83 or 8b) and the bytes after it, the control unit works out the operation, the operand size and where the operands are.' },
    internals: [
      '**Decode fields.** Decoding uses decoders in the literal sense: bit fields of the instruction become one-hot signals. A 4-bit register number decodes to 16 lines, exactly one of which enables that register to be written.',
      '**Read operands.** The bytes after the opcode matter too. In 83 45 fc 05, the byte 45 (called ModRM) says the operand is in memory at RBP plus a small offset, and selects ADD among several operations that share opcode 83. fc is the offset −4; 05 is the constant 5.',
      '**Hard-wired or microcode (optional).** Early CPUs implemented control as a hard-wired state machine or as **microcode**. Modern x86-64 cores decode most instructions with hard-wired logic into internal micro-operations and use microcode only for complex instructions.',
    ],
    experiments: [
      'Example 1: opcode c7 with ModRM 45 means “store a 32-bit constant to memory at RBP plus an offset”. The control unit sets up an address calculation and a memory write. The ALU does no arithmetic on data.',
      'Example 2: opcode 83 with ModRM 45 means “operate on a 32-bit memory value with an 8-bit constant”, and ModRM selects ADD. The control unit tells the ALU “add”, then enables a memory read and a memory write.',
      'Example 3: opcode 8b with ModRM 45 means “load a 32-bit value from memory into EAX”. Here the write enable goes to a register, not to memory.',
      'In the lab, which of the three instructions makes the control unit enable a register write instead of a memory write?',
    ],
    debug: {
      brief: 'A student says: “the control unit adds 13 and 5 during the add instruction”. What is wrong?',
      hint: 'Which block computes, and which block only tells it what to compute?',
      rootCause: 'The control unit never does the arithmetic. It decodes the instruction and sends the ALU the operation code for ADD; the ALU computes 13 + 5.',
      fix: '“The control unit decodes the add and tells the ALU to add; the ALU computes 18.”',
    },
    quiz: [
      { q: 'What does the opcode of an instruction tell the CPU?', options: ['Which operation to perform', 'The address of the next instruction', 'The top of the stack', 'The result of the last addition'], answer: 0, explain: 'The opcode names the operation; other bytes give the operands.' },
      { q: 'Which of these is a control signal?', options: ['The select lines of a mux in front of the ALU', 'The value 13 stored in memory', 'The sum 18', 'The bytes of a string'], answer: 0, explain: 'Control signals steer the data path; data values flow through it.' },
      { q: 'In the lab’s add instruction 83 45 fc 05, what does fc give?', options: ['The offset −4 from RBP', 'The constant 5', 'The opcode', 'The length of the instruction'], answer: 0, explain: 'fc as a signed byte is −4: n is at RBP − 4.' },
    ],
    practical: { task: 'In the lab, what is the opcode byte of the add instruction? (hex)', accept: ['83', '0x83'], hint: 'It is the first byte of add DWORD PTR [rbp-0x4], 0x5.', explain: 'The add instruction is 83 45 fc 05; its first byte, 83, is the opcode.' },
  }),

  L({
    id: 'm2-cpu.4', title: 'Program counter',
    summary: 'The program counter holds the address of the next instruction. It normally steps past each instruction; a jump writes a new address into it.',
    prerequisites: ['m2-cpu.3'],
    intro: [
      'The CPU must know where in memory the next instruction is. The **program counter** (PC) is a register that holds that **address**: a bookmark in the program. On x86-64 it is called **RIP** (instruction pointer).',
      'After each fetch the PC moves past the instruction, so it points at the one that follows. x86-64 instructions vary in length (1 to 15 bytes), so **RIP grows by the length of each instruction**: 7, then 4, then 3 in the lab.',
      'A **jump** changes the order: it writes a new address into the PC, so the next fetch happens somewhere else. Every loop and decision in a program is built from jumps.',
    ],
    terms: [
      { term: 'Program counter (PC)', meaning: 'Register holding the address of the next instruction to fetch.' },
      { term: 'RIP', meaning: 'The x86-64 name for the program counter (instruction pointer).' },
      { term: 'Address', meaning: 'A number that names one byte location in memory.' },
      { term: 'Jump', meaning: 'An instruction that writes a new address into the program counter.' },
    ],
    lab: { id: 'cpu', caption: 'Watch RIP in the register table. At every Fetch it supplies the address; at every Next step it grows by the length of the instruction just run: 0x1155 → 0x115c → 0x1160 → 0x1163.' },
    program: {
      code: `#include <stdio.h>\n\n#define ADD  1   // ACC = ACC + operand\n#define JUMP 2   // PC = operand\n#define HALT 3\n\nint main(void) {\n    // A toy machine (not a real instruction set): each instruction is an opcode and an operand\n    const char *name[4] = {"?", "ADD", "JUMP", "HALT"};\n    int mem[10] = {ADD, 5, JUMP, 6, ADD, 100, ADD, 10, HALT, 0};\n    int pc = 0, acc = 0;\n    while (mem[pc] != HALT) {\n        int op = mem[pc], arg = mem[pc + 1];\n        printf("PC=%d  %s %d\\n", pc, name[op], arg);\n        pc = pc + 2;                 // normally: point at the next instruction\n        if (op == ADD) acc = acc + arg;\n        if (op == JUMP) pc = arg;    // a jump overwrites the PC\n    }\n    printf("HALT at PC=%d, ACC=%d\\n", pc, acc);\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: it models a toy machine whose instructions are each 2 numbers long, so pc normally grows by 2. Watch the PC column: 0, 2, then 6. The JUMP at 2 wrote 6 into the PC, so the ADD 100 at address 4 never runs and ACC ends at 5 + 10 = 15.',
    },
    internals: [
      '**Next in line.** In hardware the PC is a register with a mux in front of it. One mux input is PC + instruction length (from a small adder); the other is a jump target. The control unit sets the select: “next in line” for ordinary instructions, “target” for a taken jump.',
      '**Decide.** A **conditional jump** picks between the two using a flag, for example “jump if ZF = 1”. That is how a comparison followed by a jump makes a decision.',
      '**Protected (optional).** On x86-64, RIP is not one of the 16 general-purpose registers and cannot be written with an ordinary mov. Only control-transfer instructions (jumps, calls, returns, system calls) and interrupts load a new address into it. Instructions can read it indirectly through RIP-relative addressing, which is how code finds nearby data.',
    ],
    experiments: [
      'Example 1: RIP = 0x1155 and the instruction there is 7 bytes long. After it, RIP = 0x1155 + 7 = 0x115c.',
      'Example 2: RIP = 0x1160 and the instruction is 3 bytes long. After it, RIP = 0x1163.',
      'Example 3: RIP = 0x2000 and the instruction there is a 2-byte jump to 0x1800. After it, RIP = 0x1800, not 0x2002: the jump wrote a new address.',
      'In the lab, find the step where RIP changes. Is it during Execute or during Next?',
    ],
    debug: {
      brief: 'A student’s model CPU always adds 4 to the PC after each instruction. On x86-64 code it soon starts decoding garbage.',
      hint: 'Are all x86-64 instructions the same length?',
      rootCause: 'x86-64 instructions are 1 to 15 bytes long. Adding a fixed 4 lands in the middle of the next instruction (or past it), so the bytes are decoded wrongly.',
      fix: 'Advance the PC by the length the decoder found for the current instruction: 7, 4 and 3 bytes for the lab’s three instructions.',
    },
    quiz: [
      { q: 'Which register tells the CPU where the next instruction is?', options: ['The program counter (RIP on x86-64)', 'The stack pointer', 'The zero flag', 'RAX'], answer: 0, explain: 'The PC/RIP holds the address of the next instruction.' },
      { q: 'RIP is 0x115c and the instruction there is 4 bytes long, not a jump. What is RIP afterwards?', options: ['0x1160', '0x115d', '0x1164', '0x1158'], answer: 0, explain: '0x115c + 4 = 0x1160.' },
      { q: 'What does a jump instruction do?', options: ['Writes a new address into the program counter', 'Adds 1 to every register', 'Stores the program counter in memory', 'Stops the clock'], answer: 0, explain: 'The next fetch then happens at the new address.' },
    ],
    practical: { task: 'In the lab, the first instruction is at 0x1155 and is 7 bytes long. What does RIP hold after it? (hex)', accept: ['0x115c', '115c'], hint: 'Add 7 to 0x1155 in hexadecimal.', explain: '0x1155 + 7 = 0x115c, the address of the add instruction.' },
  }),

  L({
    id: 'm2-cpu.5', title: 'Stack pointer',
    summary: 'The stack pointer holds the address of the top of the stack. push moves it down and stores; pop loads and moves it up; call and ret use it to remember where to come back to.',
    prerequisites: ['m2-cpu.4'],
    intro: [
      'The **stack** is a memory region used last-in, first-out, like a stack of plates: the last value put on is the first taken off. The **stack pointer** (SP; **RSP** on x86-64) holds the address of the current top.',
      'On x86-64 **the stack grows towards lower addresses**. A **push** subtracts 8 from RSP, then stores an 8-byte value at the new RSP. A **pop** loads the value at RSP, then adds 8. The two are exact mirror images.',
      'Its most important use: a **call** jumps to code elsewhere (a subroutine), but first pushes the **return address**, the address of the instruction after the call. When the subroutine ends, **ret** pops that address back into RIP, and execution continues where it left off.',
    ],
    terms: [
      { term: 'Stack', meaning: 'Last-in first-out memory region for return addresses, saved registers and temporary values.' },
      { term: 'Stack pointer (SP / RSP)', meaning: 'Register holding the address of the top of the stack.' },
      { term: 'Push / pop', meaning: 'Put a value on the top of the stack / take the top value off.' },
      { term: 'Call / return (ret)', meaning: 'Jump to a subroutine after pushing the return address / pop it back into the program counter.' },
      { term: 'Return address', meaning: 'The address of the instruction after a call, where execution resumes.' },
    ],
    lab: { id: 'cpu', caption: 'Step to an Address phase: n lives in the stack area, at RBP − 4, where RBP marks the base of the current stack frame. This short trace has no push, pop or call, so RSP does not change and the lab does not show it.' },
    program: {
      code: `#include <stdio.h>\n\nint stack[4];\nint sp = 4;          // empty stack: sp points just past the top slot\n\nvoid push(int v) { sp = sp - 1; stack[sp] = v; }        // move down, then store\nint pop(void) { int v = stack[sp]; sp = sp + 1; return v; }   // load, then move up\n\nint main(void) {\n    push(7);\n    printf("push 7  -> sp = %d\\n", sp);\n    push(42);\n    printf("push 42 -> sp = %d\\n", sp);\n    int a = pop();\n    printf("pop %d  -> sp = %d\\n", a, sp);\n    int b = pop();\n    printf("pop %d   -> sp = %d\\n", b, sp);\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: it models a 4-slot stack that grows down, with sp counting slots instead of bytes. sp goes 4 → 3 → 2 on the pushes and back 2 → 3 → 4 on the pops, and the values come off in reverse order: 42 first, then 7.',
    },
    internals: [
      '**Call.** call on x86-64 does RSP −= 8, stores the address of the next instruction at [RSP], then writes the target into RIP.',
      '**Return.** ret does the reverse: load [RSP] into RIP, then RSP += 8. Each call pushes its own return address, so calls can nest: the most recent one is always on top.',
      '**Frame.** A subroutine also uses the stack for its own temporary values and for registers it must save, so each call gets a **stack frame** below the caller’s. In the lab, n lives in such a frame, at RBP − 4.',
      '**Risk (optional).** RSP is one of the 16 general-purpose registers, but it is reserved for the stack by convention and by push, pop, call and ret. Return addresses sit in memory next to other data, so a program that writes past the end of its data on the stack can overwrite one. That is the classic stack buffer overflow.',
    ],
    experiments: [
      'Example 1: RSP = 0x7ffe0000. A push makes RSP = 0x7ffdfff8 and stores the 8-byte value there. A pop reads it back and makes RSP = 0x7ffe0000 again.',
      'Example 2: push 7, push 42, pop, pop. The pops return 42, then 7: last in, first out.',
      'Example 3: a 5-byte call at address 0x1200 jumps to 0x1800. It first pushes 0x1205, the address after the call. When the subroutine runs ret, RIP becomes 0x1205.',
      'In the lab, which register is used to find n in memory? Is it the stack pointer?',
    ],
    debug: {
      brief: 'A student’s hand-written stack pushes 7 then 42, but the first pop returns 7. Their pop first moves the stack pointer up by one slot, then reads.',
      hint: 'After the two pushes, which slot holds 42, and which slot does the pop read?',
      rootCause: 'Push is “move down, then store”, so the stack pointer points AT the top value. Pop must therefore be “read, then move up”. Moving first reads the slot above the top, the older value 7, and leaves the pointer one slot off.',
      fix: 'Pop must read the value at the stack pointer first and only then move it up: the mirror image of push, exactly as x86-64 push and pop pair up.',
    },
    quiz: [
      { q: 'On x86-64, what happens to RSP when a value is pushed?', options: ['It decreases by 8', 'It increases by 8', 'It stays the same', 'It is set to 0'], answer: 0, explain: 'The stack grows down: push subtracts 8 and then stores.' },
      { q: 'What does a call instruction push?', options: ['The address of the instruction after the call', 'The address of the call itself', 'The value in RAX', 'The new RSP'], answer: 0, explain: 'The return address is the next instruction, otherwise ret would run the call again forever.' },
      { q: 'Values 1, 2, 3 are pushed in that order. What does the first pop return?', options: ['3', '1', '2', '6'], answer: 0, explain: 'Last in, first out.' },
    ],
    practical: { task: 'RSP is 0x7ffe0000 and the CPU executes one 8-byte push. What is RSP now? (hex)', accept: ['0x7ffdfff8', '7ffdfff8'], hint: 'Subtract 8.', explain: '0x7ffe0000 − 8 = 0x7ffdfff8.' },
  }),
];
