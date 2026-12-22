import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 2, status: 'ready' });

// m2-fde split into Fetch → Decode → Execute, each built around the parent's pipeline lab (pipelining off).
// Architecture comes before the C course: every program is an optional model of a toy CPU and says so.
const LAB = 'm2-pipe' as const;
const PIPE = { program: 'independent', pipelined: false };

export const parts: Lesson[] = [
  L({
    id: 'm2-fde.1', title: 'Fetch',
    summary: 'Fetch reads the instruction at the address in PC into the instruction register, then moves PC on to the next instruction.',
    prerequisites: ['m2-cpu', 'm2-registers'],
    intro: [
      'A program is a list of instructions stored in memory as bytes. Each **instruction** is one basic command. Everything a CPU does comes down to one loop, repeated billions of times per second: **fetch, decode, execute**. This part is the first step.',
      'The **program counter** (PC) holds the address of the next instruction. **Fetch** sends that address to memory, reads the instruction’s bytes and copies them into the **instruction register** (IR), where the rest of the CPU can work on them. In the classic five-stage model this stage is called **IF**.',
      'Fetch also moves PC past the instruction, by adding its length. If every instruction is 1 byte, PC goes up by 1; with longer instructions, by their length. **Unless something changes PC, instructions run one after another, in the order they are stored.**',
    ],
    terms: [
      { term: 'Instruction', meaning: 'One basic command for the CPU, stored in memory as one or more bytes.' },
      { term: 'Program counter (PC)', meaning: 'The register holding the address of the next instruction.' },
      { term: 'Instruction register (IR)', meaning: 'The register that holds the instruction just fetched.' },
      { term: 'Fetch', meaning: 'Read the instruction at the address in PC into IR, and advance PC.' },
      { term: 'IF', meaning: 'Instruction fetch: the name of the fetch stage in the classic five-stage model.' },
    ],
    lab: { id: LAB, props: PIPE, caption: 'Pipelining is off. Step cycle by cycle and watch the IF cells: each instruction starts with a fetch, and the second instruction is fetched only in cycle 6, after the first has finished all five stages.' },
    program: {
      code: `#include <stdio.h>

// A toy computer's memory (a model): 5 instructions, one byte each.
unsigned char mem[5] = {0x13, 0x40, 0x31, 0x51, 0x00};

int main(void) {
    int pc = 0, ir = 0;
    for (int step = 1; step <= 5; step++) {
        ir = mem[pc];                  // FETCH: copy the instruction at PC into IR
        printf("step %d: fetch from address %d, IR = 0x%02X\\n", step, pc, ir);
        pc = pc + 1;                   // and advance PC to the next instruction
    }
    printf("PC now holds %d\\n", pc);
    return 0;
}
`,
      note: 'You do not need to read the C yet: this is a model of fetch only. Watch pc and ir in the variables panel. Each step copies the byte at address pc into ir, then adds 1 to pc, because every instruction of this toy computer is 1 byte long. The output lists the five instruction bytes in memory order.',
    },
    internals: [
      '**Read.** Fetch is a memory read: PC goes on the address lines, the memory returns the instruction bytes, and they are latched into IR.',
      '**Advance.** At the same time an adder computes PC + length, and that value is written into PC on the next clock edge. x86-64 instructions are 1 to 15 bytes long, so the CPU must work out each one’s length before it knows where the next starts. In real gcc output for a small `main`, the instruction at offset 0x13 is 4 bytes long (`83 45 fc 05`), so the next one starts at 0x17.',
      '**Real CPUs (optional).** They fetch a whole block of bytes at a time (16 or more) from a fast instruction cache and find the instruction boundaries inside it, rather than reading one instruction per memory access.',
    ],
    experiments: [
      'Example 1: PC = 0. Fetch reads mem[0] = 0x13 into IR and sets PC to 1. The next fetch reads mem[1] = 0x40.',
      'Example 2: on a CPU with variable-length instructions, PC = 0x13 and the instruction there is 4 bytes long. After the fetch PC = 0x17, not 0x14.',
      'Example 3: in the lab with pipelining off, instruction 1 is fetched in cycle 1, instruction 2 in cycle 6, instruction 3 in cycle 11. Each fetch waits until the previous instruction has finished all five steps.',
    ],
    debug: {
      brief: 'A toy CPU has a 2-byte instruction LDI (opcode byte 0x10, then the value to load) and a 1-byte OUT (0x40). Memory holds 0x10 0x42 0x40 0x00. The program should print the value once, but OUT runs twice. Fetch always adds 1 to PC.',
      hint: 'After LDI at address 0, which byte is fetched next? What does 0x42 look like as an instruction?',
      rootCause: 'LDI is 2 bytes long, but PC only advanced by 1, so the next fetch read the data byte 0x42 as if it were an instruction. Its high 4 bits are 4, the code for OUT, so OUT ran an extra time. When fetch loses track of where instructions start, the CPU executes garbage.',
      fix: 'Advance PC by the length of each instruction: 2 after LDI, 1 after the others. Real CPUs compute each instruction’s length while decoding.',
    },
    quiz: [
      { q: 'What does PC hold?', options: ['The address of the next instruction', 'The instruction being executed', 'The result of the last calculation', 'The number of instructions run so far'], answer: 0, explain: 'PC is a pointer into memory: where the next fetch will read.' },
      { q: 'At which step does PC normally advance to the next instruction?', options: ['During fetch', 'Only after the result is written back', 'Only on jumps', 'During the memory stage'], answer: 0, explain: 'PC is advanced as part of fetch; a jump may overwrite it later.' },
      { q: 'PC = 0x13 and the instruction there is 4 bytes long. What is PC after the fetch?', options: ['0x17', '0x14', '0x13', '0x23'], answer: 0, explain: '0x13 + 4 = 0x17. PC advances by the instruction’s length.' },
    ],
    practical: { task: 'Every instruction is 1 byte. PC holds 6. What does PC hold after the next fetch? (number)', accept: ['7', 'seven'], hint: 'Add the length of the fetched instruction.', explain: '6 + 1 = 7.' },
  }),

  L({
    id: 'm2-fde.2', title: 'Decode',
    summary: 'Decode splits the fetched instruction into fields, the opcode (what to do) and the operands (what to do it with), and turns them into control signals.',
    prerequisites: ['m2-fde.1'],
    intro: [
      'After fetch, IR holds a pattern of bits. **Decode** works out what it means. Every instruction set defines an **instruction encoding**: which bits hold which **field**, like the boxes on a form.',
      'The key field is the **opcode**: the number that says which operation to perform (load, add, subtract, jump …). Each other field is an **operand**: a register to use, a constant, or an address. **Opcode = what to do; operands = what to do it with.**',
      'This lesson’s toy computer uses 1-byte instructions: the high 4 bits are the opcode, the low 4 bits the operand. So 0x13 is opcode 1 (LDI, “load immediate”: put a constant in register A) with operand 3. The **control unit** turns the opcode into **control signals**: which register to read, what the ALU should do, whether memory is involved.',
      'Instruction sets come in **fixed / variable length**. ARM64 instructions are all 4 bytes; x86-64 instructions are 1 to 15 bytes.',
    ],
    terms: [
      { term: 'Decode', meaning: 'Split an instruction into opcode and operands and derive the control signals.' },
      { term: 'Instruction encoding', meaning: 'How the fields of an instruction are packed into its bits.' },
      { term: 'Field', meaning: 'A group of bits inside an instruction with one meaning.' },
      { term: 'Opcode', meaning: 'The field that says which operation to perform.' },
      { term: 'Operand', meaning: 'A field that says what to operate on: a register, a constant or an address.' },
      { term: 'Fixed / variable length', meaning: 'All instructions the same size (ARM64: 4 bytes) / different sizes (x86-64: 1–15 bytes).' },
    ],
    lab: { id: LAB, props: PIPE, caption: 'Watch the ID cells (cycles 2, 7, 12, 17 and 22). In ID the instruction, for example li r1, 1, is split into its operation (li), its destination register (r1) and its constant (1), and the registers it needs are read.' },
    program: {
      code: `#include <stdio.h>

// The toy format (a model): high 4 bits = opcode, low 4 bits = operand.
unsigned char mem[5] = {0x13, 0x40, 0x31, 0x51, 0x00};
const char *name[6] = {"HALT", "LDI", "ADDI", "SUBI", "OUT", "JNZ"};

int main(void) {
    for (int pc = 0; pc < 5; pc++) {
        int ir = mem[pc];
        int op = ir >> 4;          // DECODE: the high 4 bits
        int n = ir & 0xF;          //         the low 4 bits
        printf("0x%02X -> opcode %d (%s), operand %d\\n", ir, op, name[op], n);
    }
    return 0;
}
`,
      note: 'You do not need to read the C yet: this is a model of decode only. Watch the output: each instruction byte is split into its high hex digit (the opcode) and its low hex digit (the operand). 0x13 becomes LDI 3 and 0x51 becomes JNZ 1 (“jump to address 1 if A is not zero”).',
    },
    internals: [
      '**Route.** Splitting fields is done with wires. The 4 high bits of IR are wired to the opcode decoder in the control unit; the 4 low bits go to the ALU input as a constant. Nothing is computed; the bits are simply routed.',
      '**Find boundaries.** Fixed-length formats make this easy. In ARM64 every instruction is exactly 32 bits, so the CPU always knows where each one starts. x86-64 is much harder: an instruction is 1 to 15 bytes, so the decoder must partly decode one instruction just to learn where the next begins.',
      '**Read fields.** A real x86-64 example from gcc: `83 45 fc 05` is add DWORD PTR [rbp-0x4], 0x5. Opcode byte 0x83 means “arithmetic with an 8-bit constant”. The next byte, 0x45 = 01 000 101 in binary, holds three fields: 01 = a memory operand with an 8-bit displacement, 000 = the ADD operation, 101 = register rbp. Then fc is the displacement −4 and 05 is the constant 5.',
    ],
    experiments: [
      'Example 1: 0x37 in binary is 0011 0111. Opcode 3 (SUBI), operand 7: “A = A − 7”.',
      'Example 2: 0x40 decodes as opcode 4 (OUT) with operand 0. OUT does not use its operand, so the low 4 bits are ignored.',
      'Example 3: real x86-64 bytes `83 45 f8 05` differ from `83 45 fc 05` in one byte, the displacement: −8 instead of −4. Same operation, same register, different memory location.',
    ],
    debug: {
      brief: 'A student’s toy CPU runs the program 0x13 0x40 0x31 0x51 0x00, but its first instruction subtracts instead of loading. The decoder takes the opcode from the low 4 bits and the operand from the high 4 bits.',
      hint: 'Decode 0x13 both ways round.',
      rootCause: 'The fields are swapped. In this format the opcode is the high 4 bits (1 = LDI) and the operand the low 4 bits (3). Taking them the other way round turns 0x13 into opcode 3 (SUBI) with operand 1.',
      fix: 'Take the opcode from bits 7–4 and the operand from bits 3–0, exactly as the encoding defines them.',
    },
    quiz: [
      { q: 'In the toy format, what does 0x37 decode to?', options: ['SUBI 7', 'LDI 3', 'OUT', 'JNZ 7'], answer: 0, explain: 'High 4 bits 3 = SUBI, low 4 bits 7 = operand.' },
      { q: 'What does the opcode field say?', options: ['Which operation to perform', 'Where the next instruction is', 'The value of register A', 'How long the program is'], answer: 0, explain: 'The opcode selects the operation; the operands say what to use.' },
      { q: 'Why is x86-64 harder to decode than ARM64?', options: ['Its instructions are 1 to 15 bytes long, so boundaries are not known in advance', 'It has no opcodes', 'Its instructions are all 4 bytes', 'It cannot read registers'], answer: 0, explain: 'ARM64 instructions are all 32 bits; x86-64 instructions vary in length.' },
    ],
    practical: { task: 'In the toy instruction format, write the byte (hex) for “LDI 9”.', accept: ['0x19', '19', '19h'], hint: 'Opcode in the high 4 bits, operand in the low 4 bits. LDI is opcode 1.', explain: 'LDI = 1, operand 9 → 0x19.' },
  }),

  L({
    id: 'm2-fde.3', title: 'Execute',
    summary: 'Execute carries out the decoded instruction: compute in the ALU, access memory, write a register, or write a new address into PC for a jump. Then the cycle repeats.',
    prerequisites: ['m2-fde.2'],
    intro: [
      '**Execute** carries out what decode worked out. Depending on the instruction, the ALU computes a result, a memory address is read or written, or a new value goes into PC. Then the CPU goes back to fetch, and the cycle repeats.',
      'Textbooks often divide the cycle into five steps, one per piece of hardware: **IF** (fetch), **ID** (decode and read registers), **EX** (execute in the ALU), **MEM** (read or write data memory, for loads and stores) and **WB** (write the result back into a register). Fetch and decode are the first two; execute covers the last three.',
      'Jumps are not special. **A jump is an instruction whose execute step writes PC**, so the next fetch comes from somewhere else. A **conditional jump** writes PC only when a condition holds, for example “if A is not zero”. That is all a loop needs: a conditional jump backwards.',
      'Running one instruction at a time leaves most hardware idle. **Pipelining** overlaps the steps of several instructions so a new one can start every cycle.',
    ],
    terms: [
      { term: 'Execute', meaning: 'Perform the operation: compute, access memory, or change PC.' },
      { term: 'EX / MEM / WB', meaning: 'Execute in the ALU / access data memory / write the result back to a register.' },
      { term: 'Jump', meaning: 'An instruction that writes a new address into PC.' },
      { term: 'Conditional jump', meaning: 'A jump that happens only when a condition holds; otherwise execution continues in order.' },
      { term: 'Pipelining', meaning: 'Overlapping the steps of several instructions so that a new one can start every cycle.' },
    ],
    lab: { id: LAB, props: PIPE, caption: 'Watch EX, MEM and WB for each instruction: without pipelining, 5 instructions take 5 × 5 = 25 cycles. Then switch pipelining on to preview the next big idea: the same 5 instructions finish in 9 cycles.' },
    program: {
      code: `#include <stdio.h>

// Toy CPU (a model): high 4 bits = opcode, low 4 bits = operand n.
// 1 LDI: A = n   3 SUBI: A = A - n   4 OUT: print A   5 JNZ: if A != 0, PC = n   0 HALT
unsigned char mem[5] = {0x13, 0x40, 0x31, 0x51, 0x00};

int main(void) {
    int pc = 0, a = 0;
    while (1) {
        int ir = mem[pc];                    // fetch
        pc = pc + 1;
        int op = ir >> 4, n = ir & 0xF;      // decode
        if (op == 0) break;                  // execute
        if (op == 1) a = n;
        if (op == 3) a = a - n;
        if (op == 4) printf("OUT %d\\n", a);
        if (op == 5 && a != 0) pc = n;       // a taken jump writes PC
    }
    printf("HALT, A = %d\\n", a);
    return 0;
}
`,
      note: 'You do not need to read the C yet: this is a whole toy CPU, fetch, decode and execute in a loop. The program in mem is LDI 3, OUT, SUBI 1, JNZ 1, HALT. Watch pc in the variables panel: when JNZ runs and A is not zero, pc jumps back to 1, so OUT runs again. The output counts down 3, 2, 1.',
    },
    internals: [
      '**Compute.** LDI or SUBI is an ALU operation followed by a write-back into register A. OUT sends a value to an output device.',
      '**Jump.** JNZ checks a condition and, if it holds, writes its operand into PC. In the toy CPU the jump overwrites the PC value that fetch already advanced. If the condition is false, PC keeps that value and execution simply continues.',
      '**Idle hardware.** Only loads and stores need the MEM step; for other instructions it does nothing. A one-at-a-time CPU wastes time: every step’s hardware is idle 4 cycles out of 5. That is why real CPUs overlap the steps of several instructions (pipelining).',
      '**The contract.** Real CPUs overlap these steps, execute several instructions per cycle and even run them out of order. The visible result must still be as if each instruction ran completely, in program order: that is the contract the instruction set defines.',
    ],
    experiments: [
      'Example 1: change mem[0] to 0x15 (LDI 5). OUT now runs 5 times, printing 5, 4, 3, 2, 1, because the loop runs until A reaches 0.',
      'Example 2: JNZ 1 with A = 2 writes 1 into PC, so the next fetch reads address 1 (OUT). With A = 0 it writes nothing, PC stays at 4, and the next fetch reads HALT.',
      'Example 3: change mem[0] to 0x14 (LDI 4) and mem[2] to 0x32 (SUBI 2). A goes 4 → 2 → 0, so OUT prints 4 and 2. With LDI 3 and SUBI 2, A would go 3 → 1 → −1 → −3 … and never be exactly 0: the loop would not stop.',
    ],
    debug: {
      brief: 'A toy CPU runs LDI 3, OUT, SUBI 1, JNZ 1, HALT. It should print 3, 2 and 1, but it prints only 3 and halts. In this CPU, PC is advanced by 1 after the execute step instead of during fetch.',
      hint: 'JNZ 1 writes 1 into PC. What happens to PC right after that?',
      rootCause: 'The jump writes 1 into PC, and then the late “PC + 1” turns it into 2. Every jump lands one instruction too far: it skips OUT and goes straight back to SUBI, so the countdown continues silently until A is 0 and the CPU halts.',
      fix: 'Advance PC during fetch, before execute. Then a jump’s write to PC is the last word, and the next fetch reads exactly the jump target.',
    },
    quiz: [
      { q: 'What does a jump instruction do in its execute step?', options: ['Writes a new address into PC', 'Adds two registers', 'Reads data memory', 'Stops the clock'], answer: 0, explain: 'A jump changes where the next fetch reads from.' },
      { q: 'Without pipelining, each instruction takes 5 cycles. How many cycles do 5 instructions take?', options: ['25', '9', '5', '10'], answer: 0, explain: '5 × 5 = 25. Pipelining overlaps them (9 cycles).' },
      { q: 'Which of the five steps reads or writes data memory?', options: ['MEM', 'IF', 'ID', 'WB'], answer: 0, explain: 'MEM is the data-memory step, used by loads and stores. IF reads instruction memory.' },
      { q: 'The toy program LDI 3, OUT, SUBI 1, JNZ 1, HALT runs. How many times does OUT run?', options: ['3', '1', '4', 'Forever'], answer: 0, explain: 'A is 3, 2 and 1 at the OUT; when A becomes 0 the jump is not taken and HALT runs.' },
    ],
    practical: { task: 'In the program, change mem[0] to 0x15 and run it. How many OUT lines are printed? (number)', accept: ['5', 'five'], hint: 'LDI 5 starts the countdown at 5.', explain: 'OUT prints 5, 4, 3, 2 and 1; then A is 0 and the jump is not taken.' },
  }),
];
