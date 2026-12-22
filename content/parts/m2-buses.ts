import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 2, status: 'ready' });

// m2-buses split into Addressing → Address bus → Data bus → Control bus, each built around the parent's
// decoder lab. Architecture comes before the C course: the one program is optional and says so.
const LAB = 'm2-logic' as const;
const DEC = { mode: 'dec' };

export const parts: Lesson[] = [
  L({
    id: 'm2-buses.1', title: 'Addressing',
    summary: 'Every byte of memory has a number, its address. n address bits name 2ⁿ bytes, and a memory map says which chip owns which addresses.',
    prerequisites: ['m2-muxdec', 'm2-memory'],
    intro: [
      'Memory is a long row of bytes, and each byte has a number: its **address**. To read or write a byte, the processor names it by that number.',
      'An address is a binary number, so its width limits how many bytes can be named. **n address bits name 2ⁿ bytes**: 16 bits → 65 536 bytes (64 KiB), 20 bits → 1 MiB, 32 bits → 4 GiB. The whole range is the **address space**.',
      'Memory is usually several chips, and the address space is shared out between them. The table of which range belongs to which chip is the **memory map**. With aligned, power-of-two blocks the split is simple, like a street address: the **high** bits choose the block (the chip), and the **low** bits choose the byte inside it, its **offset**.',
    ],
    terms: [
      { term: 'Address', meaning: 'A number that identifies one byte of memory.' },
      { term: 'Address space', meaning: 'The range of addresses a system can name: 2ⁿ for n address bits.' },
      { term: 'Memory map', meaning: 'The table of address ranges and what is behind each one (RAM, ROM, devices).' },
      { term: 'Offset', meaning: 'The position of a byte inside its block: the low bits of the address.' },
      { term: 'KiB / MiB / GiB', meaning: '2¹⁰ = 1024, 2²⁰ = 1 048 576 and 2³⁰ bytes.' },
    ],
    lab: { id: LAB, props: DEC, caption: 'Read A1 A0 as the two highest bits of a 16-bit address. Each output Y0–Y3 stands for one 16 KiB quarter of the address space. Set A1 A0 = 01: Y1 is selected, the quarter 0x4000–0x7FFF.' },
    program: {
      code: `#include <stdio.h>

// An example memory map for a small 16-bit computer (a model):
//   0x0000-0x3FFF  ROM   (16 KiB)
//   0x4000-0x7FFF  RAM   (16 KiB)
//   0x8000-0x80FF  I/O registers (256 bytes)
const char *select_chip(unsigned addr) {
    unsigned top2 = (addr >> 14) & 3;          // address bits 15..14
    if (top2 == 0) return "ROM";
    if (top2 == 1) return "RAM";
    if ((addr >> 8) == 0x80) return "I/O";     // bits 15..8 must be 1000 0000
    return "nothing (bus error)";
}

int main(void) {
    unsigned addrs[5] = {0x0010, 0x4000, 0x7FFF, 0x8004, 0xC000};
    for (int i = 0; i < 5; i++) {
        unsigned a = addrs[i];
        printf("address 0x%04X -> %-20s offset in chip 0x%04X\\n",
               a, select_chip(a), a & 0x3FFF);
    }
    return 0;
}
`,
      note: 'You do not need to read the C yet: the comments at the top are the memory map, and the output is what matters. Each line shows an address, the chip that owns it (chosen from the high bits) and the offset inside that chip (the low 14 bits). 0x4000 is offset 0 of the RAM; 0xC000 is not in the map at all.',
    },
    internals: [
      '**Split.** A 16 KiB block has 2¹⁴ = 16 384 bytes, so it needs exactly 14 bits for the offset. In a 16-bit address that leaves the top 2 bits, with four values: four 16 KiB blocks fill the 64 KiB space exactly. Each block starts at a multiple of 0x4000 (it is **aligned**), so splitting an address needs no arithmetic: the wires are just divided into two groups.',
      '**Read in hex.** 0x4000–0x7FFF all start with the bits 01, and the last 14 bits run from all-zeros to all-ones.',
      '**Real widths (optional).** x86-64 programs use 64-bit addresses, but processors implement fewer bits. This machine’s `lscpu` reports “46 bits physical, 48 bits virtual”: up to 2⁴⁶ bytes = 64 TiB of memory can be named directly. (Virtual addresses come in a later lesson.)',
    ],
    experiments: [
      'Example 1: address 0x7FFF in binary is 0111 1111 1111 1111. The top two bits are 01, so it is in the RAM block. The low 14 bits are all 1, so it is the last byte of the RAM, offset 0x3FFF.',
      'Example 2: a 1 MiB memory needs 20 address bits, because 2²⁰ = 1 048 576. With 19 bits only half of it (512 KiB) could be named.',
      'Example 3: address 0xC000 has top bits 11. The memory map has nothing there, so the program reports “nothing (bus error)”. Not every address in the address space must have memory behind it.',
    ],
    debug: {
      brief: 'A designer puts a 32 KiB RAM chip into the map at 0x4000–0xBFFF of a 16-bit computer, and plans to find the chip by looking at the top 2 address bits. It does not work. Why?',
      hint: 'Write 0x4000 and 0xBFFF in binary. Do all addresses of the range share the same top bits?',
      rootCause: 'A 32 KiB block needs a 15-bit offset and must start at a multiple of 0x8000 to be aligned. 0x4000–0xBFFF straddles two halves of the space: its addresses start with 01 or 10, so no single pattern of high bits identifies it, and splitting the address into “chip bits” and “offset bits” no longer works.',
      fix: 'Place the 32 KiB chip at an aligned base, 0x0000–0x7FFF or 0x8000–0xFFFF. Then the top bit alone selects it and the low 15 bits are the offset.',
    },
    quiz: [
      { q: 'How many bytes can 20 address bits name?', options: ['1 048 576 (1 MiB)', '20', '65 536', '1 000 000'], answer: 0, explain: '2²⁰ = 1 048 576.' },
      { q: 'A 16 KiB chip needs how many bits for the offset inside it?', options: ['14', '16', '4', '10'], answer: 0, explain: '2¹⁴ = 16 384 = 16 KiB.' },
      { q: 'Four 16 KiB chips fill a 64 KiB space. Which address bits choose the chip?', options: ['Bits 15 and 14', 'Bits 1 and 0', 'Bits 13 to 0', 'All 16 bits'], answer: 0, explain: 'The low 14 bits are the offset; the top 2 bits pick one of 4 chips.' },
      { q: 'What is the highest address in a 16-bit address space?', options: ['0xFFFF', '0x10000', '0xFFFFFFFF', '0x8000'], answer: 0, explain: '16 bits give addresses 0 to 2¹⁶ − 1 = 65 535 = 0xFFFF.' },
    ],
    practical: { task: 'In the program’s memory map, which device answers address 0x5A00? (ROM, RAM or I/O)', accept: ['ram'], hint: 'Bits 15..14 of 0x5A00 are 01.', explain: '0x5A00 is in 0x4000–0x7FFF, the RAM block.' },
  }),

  L({
    id: 'm2-buses.2', title: 'Address bus',
    summary: 'The address bus is the set of wires that carries the address the CPU wants. A decoder on the high wires selects one chip; the low wires go to every chip.',
    prerequisites: ['m2-buses.1'],
    intro: [
      'The processor and the memory chips are connected by groups of wires. Each group is a **bus**: like a city bus line, one shared route serves many stops.',
      'The **address bus** carries the address. It has one wire per address bit, so a 16-bit address bus has 16 wires, A15 down to A0. Its width sets the size of the address space. The processor drives these wires; the memory chips only listen.',
      'The address splits as the previous part described. The **low** wires go to every chip and choose the byte inside it. The **high** wires go to an **address decoder** (the decoder from the earlier lesson), which turns them into exactly one active output. Each output is wired to one chip’s **chip select** input. **Only the selected chip responds; all others stay silent.**',
      'If the decoder ignores some high bits, a chip answers at more than one address range. Each extra copy is an **alias**.',
    ],
    terms: [
      { term: 'Bus', meaning: 'A shared group of wires carrying related signals between components.' },
      { term: 'Address bus', meaning: 'The wires that carry the address from the CPU to memory and devices.' },
      { term: 'Address decoder', meaning: 'Logic that turns the high address bits into one chip-select signal.' },
      { term: 'Chip select', meaning: 'An input that enables one particular chip to respond.' },
      { term: 'Alias', meaning: 'A chip that appears at more than one address range because some address bits are not decoded.' },
    ],
    lab: { id: LAB, props: DEC, caption: 'This decoder is wired to address lines A15 and A14 (the lab calls them A1 and A0). Try all four combinations: exactly one output, one chip select, is 1 each time. Address 0x8004 starts with bits 10, so it selects Y2.' },
    internals: [
      '**Low bits.** A 16 KiB chip has 14 address pins (A13–A0), all connected to the same 14 bus wires. If four such chips share the bus, all four see the same low bits on every access. Only the one whose chip select is active uses them.',
      '**High bits.** Decoding only some of the high bits (**partial decoding**) needs less logic, but the undecoded bits are ignored, so the chip answers at several address ranges: it is **aliased**. Small systems sometimes accept this to save gates.',
      '**Modern PCs (optional).** There is no single shared address bus. The CPU reaches main memory over dedicated memory channels through a memory controller built into the processor, and devices over PCI Express links. The address still travels with every request, but as part of a message on fewer wires.',
    ],
    experiments: [
      'Example 1: the CPU reads address 0x4003 (0100 0000 0000 0011). Wires A15 A14 carry 01, so the decoder activates Y1, the RAM chip’s select. Wires A13–A0 carry 0x0003, so the RAM delivers its byte 3.',
      'Example 2: a 20-bit address bus has 20 wires, A19–A0, and names 2²⁰ = 1 MiB. One more wire doubles the address space.',
      'Example 3: if the RAM decoder looked only at A14 and ignored A15, then 0x4003 (01…) and 0xC003 (11…) would both select the RAM. The RAM would appear twice, at 0x4000–0x7FFF and again at 0xC000–0xFFFF.',
    ],
    debug: {
      brief: 'A tiny system writes 11 to RAM address 0x4003, then 99 to the empty address 0xC003. Reading RAM address 0x4003 now gives 99. The RAM decoder checks only address bit 14.',
      hint: 'Write 0x4003 and 0xC003 in binary. Look at bits 15 and 14.',
      rootCause: 'The decoder tests only bit 14. 0x4003 (01…) and 0xC003 (11…) both have bit 14 = 1, so the RAM is selected for both and the second write lands in the same cell: the RAM is aliased at 0xC000–0xFFFF.',
      fix: 'Decode both high bits: select the RAM only when bits 15..14 are exactly 01.',
    },
    quiz: [
      { q: 'Which component drives the address bus during a memory read?', options: ['The CPU', 'The memory chip', 'The address decoder', 'Every chip at once'], answer: 0, explain: 'The CPU chooses the address; memory and decoders only listen to these wires.' },
      { q: 'What does the address decoder produce?', options: ['One chip-select signal for the chip that owns the address', 'The data stored at the address', 'The low address bits', 'A copy of the address bus'], answer: 0, explain: 'It turns the high address bits into exactly one active chip select.' },
      { q: 'A chip answers at 0x4000–0x7FFF and also at 0xC000–0xFFFF. What is the most likely cause?', options: ['Partial decoding: address bit 15 is ignored', 'The chip is broken', 'The data bus is too narrow', 'The address bus has too many wires'], answer: 0, explain: 'Those ranges differ only in bit 15. If the decoder ignores it, the chip is aliased.' },
    ],
    practical: { task: 'How many address wires does a memory of 1 MiB need? (number)', accept: ['20', 'twenty'], hint: '1 MiB = 2 to the power of what?', explain: '2²⁰ = 1 048 576 bytes, so 20 wires.' },
  }),

  L({
    id: 'm2-buses.3', title: 'Data bus',
    summary: 'The data bus carries the value being read or written, several bits at once, in either direction. Only one component may drive it at a time.',
    prerequisites: ['m2-buses.2'],
    intro: [
      'The address says **where**. The **data bus** carries **what**: the value being read or written. The **bus width** is how many bits move in one transfer: 8, 16, 32 or 64 wires, D7–D0 on an 8-bit bus.',
      'Unlike the address bus, the data bus works in both directions. On a **read**, the selected memory chip drives the data wires and the CPU takes the value. On a **write**, the CPU drives them and the selected chip stores the value. To **drive** a wire is to put a 0 or 1 onto it.',
      'Every chip sits on the same data wires, so **only one component may drive the bus at a time**. The chip select from the previous part ensures this: a chip that is not selected disconnects its outputs. If two drove the same wires at once, one pushing 1 and the other 0, the result would be garbage and a short circuit: **bus contention**.',
      'Values also sit best at addresses that fit the bus. **Alignment** means a value of n bytes starts at a multiple of n.',
    ],
    terms: [
      { term: 'Data bus', meaning: 'The wires that carry the value being read or written.' },
      { term: 'Bus width', meaning: 'How many bits the bus moves in one transfer.' },
      { term: 'Drive (a wire)', meaning: 'Put a 0 or 1 onto it. Only one component may drive a wire at a time.' },
      { term: 'Bus contention', meaning: 'Two components driving the same bus wires at the same time: a hardware fault.' },
      { term: 'Alignment', meaning: 'A value of n bytes is aligned when its address is a multiple of n.' },
    ],
    lab: { id: LAB, props: DEC, caption: 'The decoder decides which chip may drive the data bus. With EN = 1 exactly one output is 1, so exactly one chip puts its byte on the data wires. Turn EN off: no output is 1, and no chip drives the bus.' },
    internals: [
      '**Let go.** Chip outputs on a shared bus can switch to a third state besides 0 and 1: **disconnected** (high impedance, often written Z). A chip whose select is off puts its data outputs in this state, so it neither pushes the wires up nor pulls them down.',
      '**Transfer.** Width decides how many transfers a value needs. 8 bytes take 8 transfers on an 8-bit bus but 1 on a 64-bit bus. A DDR4 memory module has a 64-bit data bus (72 bits on modules with error-correcting code); a DDR5 module splits it into two independent 32-bit halves.',
      '**Align.** The bus moves several bytes at once, so memory is organised in aligned chunks. A 4-byte value whose address is a multiple of 4 fits in one chunk; one that crosses a chunk boundary needs two accesses. x86-64 accepts such misaligned accesses (sometimes more slowly); some other processors refuse some of them. Compilers place data at aligned addresses to avoid the problem.',
    ],
    experiments: [
      'Example 1: the CPU reads address 0x4003, where the RAM holds 0x2A. The RAM drives D7–D0 with 0010 1010 and the CPU copies those 8 bits into a register.',
      'Example 2: moving a 4-byte value takes 4 transfers on an 8-bit data bus, 2 on a 16-bit bus, and 1 on a 32-bit bus.',
      'Example 3: a 4-byte value at address 0x1000 is aligned (0x1000 is a multiple of 4). At 0x1002 it is not: on a 32-bit bus it spans two aligned chunks, 0x1000–0x1003 and 0x1004–0x1007.',
    ],
    debug: {
      brief: 'A hobby computer reads garbage whenever it reads the RAM. The ROM’s chip select is wired permanently to “on”, so the ROM never has to wait for the decoder.',
      hint: 'When the CPU reads the RAM, which chips drive the data bus?',
      rootCause: 'With its select always on, the ROM drives the data bus on every access, including accesses meant for the RAM. Whenever another chip also drives the bus, the two fight over the same wires: bus contention. The values read are garbage and the fighting outputs carry far more current than they are designed for.',
      fix: 'Connect the ROM’s chip select to its decoder output, so the ROM drives the data bus only when its own addresses are accessed.',
    },
    quiz: [
      { q: 'Which bus carries the value read from memory?', options: ['The data bus', 'The address bus', 'The control bus', 'The clock'], answer: 0, explain: 'Address = where, data = what.' },
      { q: 'Who drives the data bus during a write?', options: ['The CPU', 'The selected memory chip', 'Every memory chip', 'The address decoder'], answer: 0, explain: 'On a write the CPU supplies the value; on a read the selected chip does.' },
      { q: 'Two chips drive the same data wires at once. What is this called?', options: ['Bus contention', 'Aliasing', 'Refresh', 'Alignment'], answer: 0, explain: 'Only one component may drive a shared bus at a time.' },
    ],
    practical: { task: 'How many transfers does it take to move 8 bytes over a 16-bit data bus? (number)', accept: ['4', 'four'], hint: 'A 16-bit bus moves 2 bytes per transfer.', explain: '8 bytes ÷ 2 bytes per transfer = 4 transfers.' },
  }),

  L({
    id: 'm2-buses.4', title: 'Control bus',
    summary: 'The control bus carries the signals that say what happens and when: read or write, chip select, and the clock. With the other two buses they complete a read or write cycle.',
    prerequisites: ['m2-buses.3'],
    intro: [
      'An address and a value are not enough. Memory must also know **what** to do and **when**. Those signals travel on the **control bus**.',
      'Typical control signals are **READ** (the CPU wants a value), **WRITE** (the CPU is storing a value), the chip selects from the address decoder, and the **clock** that times each step. Some systems also have a signal saying the address on the bus is valid. The decoder itself has an **enable** input: with EN = 0 it selects no chip.',
      'The three buses together make a **bus cycle**. A **read**: the CPU puts the address on the address bus and activates READ; the decoder selects one chip; that chip drives the data bus; the CPU takes the value. A **write**: the CPU puts the address on the address bus and the value on the data bus, then activates WRITE; the selected chip stores the value. **Address and data first, command last.**',
    ],
    terms: [
      { term: 'Control bus', meaning: 'The wires for signals like READ, WRITE, chip select and the clock.' },
      { term: 'READ / WRITE', meaning: 'Control signals saying the CPU is loading a value from, or storing a value to, the addressed location.' },
      { term: 'Bus cycle', meaning: 'One complete read or write: address, control signals and data, in order.' },
      { term: 'Enable (EN)', meaning: 'An input that switches a circuit on; with EN = 0 it produces no active output.' },
    ],
    lab: { id: LAB, props: DEC, caption: 'EN works like the control signal “a memory access is in progress”. With EN = 0 no chip is selected, whatever the address; set EN = 1 and the chip for A1 A0 is selected. Gating the decoder this way stops chips from responding to an address that is still changing.' },
    internals: [
      '**Set up.** The address and the value must be stable on their wires before WRITE is activated, and stay stable until it ends. If WRITE came first, the chip could store the value into the wrong address while the address wires were still changing.',
      '**Clock.** Each step of a bus cycle happens on a clock edge, so the CPU and the memory agree on when the wires hold valid values. A slower chip can make the CPU wait extra clock cycles.',
      '**Modern links (optional).** Modern PCs replace the shared bus with point-to-point links (DDR memory channels, PCI Express, and on-chip networks between cores). They send packets instead of setting wires, but each request still carries the same three kinds of information: an address, data, and a command saying what to do.',
    ],
    experiments: [
      'Example 1: a read of 0x4003. Address bus: 0x4003. Control: READ active, decoder output for RAM active. Data bus: the RAM drives the byte stored at offset 3, and the CPU latches it.',
      'Example 2: a write of 0x2A to 0x4003. Address bus: 0x4003. Data bus: 0x2A, driven by the CPU. Control: WRITE active, RAM selected. The RAM stores 0x2A at offset 3. Nothing comes back.',
      'Example 3: the CPU is doing internal work and activates neither READ nor WRITE. With the decoder disabled (EN = 0), no chip is selected and none drives the data bus, whatever the address wires happen to show.',
    ],
    debug: {
      brief: 'A homemade computer sometimes stores values at the wrong address. The circuit activates WRITE at the same moment it starts changing the address wires, and the RAM records whatever is on the wires while WRITE is active.',
      hint: 'What is on the address wires while they are still changing?',
      rootCause: 'While the address wires change, they briefly show a mixture of the old and new address. Because WRITE is already active, the RAM stores the value at whatever address it sees during that moment.',
      fix: 'Put the address (and the data) on the bus first, wait until they are stable, and only then activate WRITE; release WRITE before changing them again.',
    },
    quiz: [
      { q: 'Which signal tells memory to store the value on the data bus?', options: ['WRITE', 'READ', 'The address', 'The data itself'], answer: 0, explain: 'WRITE is the control signal for storing.' },
      { q: 'In a read cycle, what does the CPU do first?', options: ['Put the address on the address bus and activate READ', 'Drive the data bus', 'Activate WRITE', 'Wait for the memory to send an address'], answer: 0, explain: 'The CPU supplies the address and the command; then the selected chip answers on the data bus.' },
      { q: 'Address = where, data = what. What does the control bus say?', options: ['What kind of transfer, and when', 'Which byte inside a chip', 'The value being written', 'How wide the data bus is'], answer: 0, explain: 'Control signals give the command (read or write), the chip selects and the timing.' },
    ],
    practical: { task: 'The CPU stores a value in RAM. Which control signal does it activate? (one word)', accept: ['write', 'wr'], hint: 'Storing, not loading.', explain: 'A store is a write cycle: the CPU drives the address and data buses and activates WRITE.' },
  }),
];
