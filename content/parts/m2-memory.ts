import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 2, status: 'ready' });

// m2-memory split into RAM → ROM → SRAM versus DRAM. Architecture comes before the C course, so every
// program is an optional model: its note says the learner does not need to read the C yet.
export const parts: Lesson[] = [
  L({
    id: 'm2-memory.1', title: 'RAM',
    summary: 'RAM is memory that can be read and written at any address, in any order, and that forgets everything when power is removed.',
    prerequisites: ['m2-latches'],
    intro: [
      'A latch stores one bit. A computer needs billions of them, organised so that the processor can find any one byte quickly. That is what **memory** is: a long row of bytes, each with its own number, called its **address**.',
      '**RAM** (random-access memory) lets the processor **read** (fetch the value stored at an address) or **write** (store a new value at an address) at any address, in any order. “Random access” means that address 5000 can be reached as directly as address 0: there is no need to go past the addresses in between, as there is on a tape.',
      'A write replaces the old value at that address; reading does not change it. RAM is **volatile**: when power is removed, its contents are lost. Your computer’s RAM holds the programs that are running and their data, which is why unsaved work is lost in a power cut.',
    ],
    terms: [
      { term: 'Memory', meaning: 'A row of storage cells, usually one byte each, numbered by address.' },
      { term: 'Address', meaning: 'The number that identifies one byte of memory.' },
      { term: 'Read / write', meaning: 'Fetch the value stored at an address / store a new value at an address.' },
      { term: 'RAM', meaning: 'Random-access memory: read and write at any address in any order.' },
      { term: 'Volatile', meaning: 'Loses its contents when power is removed.' },
    ],
    program: {
      code: `#include <stdio.h>

// A model of a tiny RAM chip: 8 addresses, one byte each.
unsigned char ram[8];

int main(void) {
    ram[5] = 9;                         // write 9 at address 5
    ram[2] = 4;                         // then address 2: any order works
    ram[5] = 7;                         // a new write replaces the 9
    printf("read address 2: %d\\n", ram[2]);
    printf("read address 5: %d\\n", ram[5]);
    printf("read address 5 again: %d\\n", ram[5]);
    for (int a = 0; a < 8; a++)
        ram[a] = 0;                     // model a power cut
    printf("after power off, address 5: %d\\n", ram[5]);
    return 0;
}
`,
      note: 'You do not need to read the C yet: this is a model of RAM, and the comments say what each line does. Watch the output. Address 5 was written twice, so it holds the last value, 7, and reading it twice gives 7 both times. The power cut is modelled by setting every byte to 0; real RAM is simply left with no reliable data.',
    },
    internals: [
      'Inside a RAM chip, the address goes into a **decoder** (the circuit from the earlier lesson) that selects exactly one row of storage cells. The selected cells are connected to the chip’s data pins, either to report their bits (read) or to take new ones (write). Because selection is done by logic, every address takes the same time to reach.',
      'Volatile means the cells need power to hold their state. A latch keeps its value only while its transistors are powered; the RAM used for main memory even needs regular attention while powered (the SRAM versus DRAM part explains why).',
      'Details (optional): main memory is usually measured in GiB (2³⁰ bytes). A PC with 16 GiB of RAM has about 17 billion byte addresses for it.',
    ],
    experiments: [
      'Example 1: write 9 at address 5, then read address 5: the result is 9. Read it again: still 9. Reading copies the value out; it does not remove it.',
      'Example 2: write 9 at address 5, then write 7 at address 5, then read address 5: the result is 7. A write overwrites; nothing remembers the 9.',
      'Example 3: write 4 at address 2 and 9 at address 5, then remove power and switch it back on. Neither value can be trusted any more: RAM is volatile. Anything that must survive has to be saved somewhere non-volatile first.',
    ],
    debug: {
      brief: 'A small network device keeps its configuration (its name and its port settings) only in RAM. After a power cut it starts with a blank configuration. Nothing in the device is broken. Why?',
      hint: 'What happens to the contents of RAM when the power goes away?',
      rootCause: 'RAM is volatile. The configuration was never stored anywhere that keeps its contents without power, so the power cut erased it.',
      fix: 'Save the configuration to non-volatile memory (for example flash, the topic of the next part) and copy it back into RAM when the device starts.',
    },
    quiz: [
      { q: 'What does “random access” mean for RAM?', options: ['Any address can be reached directly, in any order', 'Values are stored at random addresses', 'The contents change randomly', 'Addresses must be read in order from 0'], answer: 0, explain: 'Random access is the opposite of sequential access (like a tape): every address can be selected directly.' },
      { q: 'A program writes 3 at address 10, then 8 at address 10. What does a read of address 10 return?', options: ['8', '3', '11', 'Both 3 and 8'], answer: 0, explain: 'Each address holds one value. The second write replaced the first.' },
      { q: 'What happens to the contents of RAM when power is removed?', options: ['They are lost', 'They are kept until the next write', 'They are copied to the CPU', 'They become read-only'], answer: 0, explain: 'RAM is volatile: it needs power to hold its contents.' },
    ],
    practical: { task: 'A RAM with addresses 0 to 7 starts at power-on. Write 6 at address 3, write 2 at address 4, write 5 at address 3. What does a read of address 3 return? (number)', accept: ['5', 'five'], hint: 'Only the last write to an address counts.', explain: 'Address 3 was written twice; the second write (5) replaced the first (6). Address 4 is separate.' },
  }),

  L({
    id: 'm2-memory.2', title: 'ROM',
    summary: 'ROM keeps its contents without power but is read-only; today’s rewritable form, flash, holds firmware and is changed only slowly, in whole blocks.',
    prerequisites: ['m2-memory.1'],
    intro: [
      'RAM forgets everything at power-off. But when a computer is switched on, the processor must find its very first instructions somewhere. They live in **ROM** (read-only memory): memory whose contents are kept without power. It is **non-volatile**.',
      'Classic ROM is written once, when the chip is made, and can then only be read. That suits data that never changes, such as start-up code or a table of font shapes.',
      'Most “ROM” in a modern computer is **flash** memory. Flash is non-volatile too, but it can be rewritten: slowly, and only by erasing and rewriting a whole **block** at a time, not single bytes like RAM. Your PC’s start-up program, the **firmware** (UEFI), lives in a flash chip on the motherboard; SSDs and USB sticks are also flash.',
    ],
    terms: [
      { term: 'ROM', meaning: 'Read-only memory: non-volatile, with fixed or rarely changed contents.' },
      { term: 'Non-volatile', meaning: 'Keeps its contents when power is removed.' },
      { term: 'Flash', meaning: 'Non-volatile memory that can be erased and rewritten, but only in whole blocks and slowly.' },
      { term: 'Block (flash)', meaning: 'The unit flash erases at once: many bytes, never a single one.' },
      { term: 'Firmware', meaning: 'The program stored in non-volatile memory that runs when a device starts (UEFI on a PC).' },
    ],
    program: {
      code: `#include <stdio.h>

// A model of a ROM chip whose contents were fixed when it was made.
// "const" marks the bytes read-only: they can be read but never changed.
const char rom[6] = "Hello";

int main(void) {
    for (int a = 0; a < 6; a++)
        printf("ROM address %d holds 0x%02X\\n", a, rom[a]);
    printf("read as text: %s\\n", rom);
    return 0;
}
`,
      note: 'You do not need to read the C yet: this is a model of a ROM that holds the five characters of “Hello” and a 0 byte that marks the end. Watch the output: each address holds one byte, and the bytes are the ASCII codes 0x48 0x65 0x6C 0x6C 0x6F. The program only reads them.',
    },
    internals: [
      'In a classic mask ROM, each bit is fixed by the chip’s wiring: a connection is present or absent at each cell, so there is nothing that power could keep or lose.',
      'A flash cell stores a bit as electric charge trapped on an insulated part of a transistor. The insulation keeps the charge for years without power. Changing it takes a much higher voltage than reading, which is why erasing works on large blocks and is far slower than a RAM write. Each block also survives only a limited number of erase cycles.',
      'At power-on, the processor starts running code from a fixed address where the firmware flash chip is mapped. The firmware checks the hardware, then loads the operating system from disk into RAM, and the processor continues from there.',
    ],
    experiments: [
      'Example 1: read address 1 of the ROM in the program twice: both reads give 0x65 (the letter e). Reading a ROM, like reading RAM, does not change it.',
      'Example 2: switch the computer off and on. The ROM still holds “Hello”, while the RAM from the previous part was emptied. Non-volatile memory keeps its contents without power.',
      'Example 3: a firmware update changes the UEFI firmware. The updater erases whole blocks of the flash chip and rewrites them; for a few seconds the chip holds neither the old nor the new firmware, which is why updaters warn you not to switch off during an update.',
    ],
    debug: {
      brief: 'An old game console stores the player’s high score by writing it into the cartridge ROM. After every restart the high-score table shows the original scores again.',
      hint: 'Which kind of memory can the console actually change?',
      rootCause: 'ROM is read-only: its contents were fixed when the chip was made, so the write changed nothing. The new score only ever existed in RAM, which is volatile and lost at power-off.',
      fix: 'Keep the score in RAM while the game runs, and to keep it across restarts store it in rewritable non-volatile memory such as flash.',
    },
    quiz: [
      { q: 'Your PC loses power. Which memory still holds its contents?', options: ['The flash chip with the UEFI firmware', 'The main memory RAM', 'The registers inside the CPU', 'A latch in the CPU'], answer: 0, explain: 'Flash is non-volatile. RAM, registers and latches all need power.' },
      { q: 'How is flash memory rewritten?', options: ['By erasing and rewriting whole blocks, slowly', 'One byte at a time, as fast as RAM', 'It can never be rewritten', 'Only by replacing the chip'], answer: 0, explain: 'Flash can be rewritten, but erasing works on large blocks and takes much longer than a RAM write.' },
      { q: 'Why does a computer need ROM or flash at all?', options: ['At power-on, RAM is empty, so the first instructions must come from non-volatile memory', 'ROM is faster than RAM', 'RAM cannot hold instructions', 'ROM stores the variables of running programs'], answer: 0, explain: 'The start-up code (firmware) must survive power-off, so it lives in non-volatile memory.' },
    ],
    practical: { task: 'What is the name of the start-up firmware stored in flash on a modern PC? (one word)', accept: ['uefi'], hint: 'It replaced the older BIOS.', explain: 'UEFI firmware lives in a flash chip on the motherboard and runs first at power-on.' },
  }),

  L({
    id: 'm2-memory.3', title: 'SRAM versus DRAM',
    summary: 'SRAM stores each bit in a latch (fast, large, no refresh) and is used for caches; DRAM stores it as leaking charge in a capacitor (dense, cheap, must be refreshed) and is used for main memory.',
    prerequisites: ['m2-memory.2'],
    intro: [
      'There are two main kinds of RAM, and they trade **speed** against **density** (bits per area of silicon) and cost.',
      '**SRAM** (static RAM) stores each bit in a latch made of typically **6 transistors**. It keeps its value as long as power is on, and it is fast. But 6 transistors per bit make it large and expensive, so it is used where speed matters most and only a little is needed: the CPU’s **caches** (small, fast memories inside the processor that keep copies of recently used data).',
      '**DRAM** (dynamic RAM) stores each bit as electric charge in a tiny **capacitor** (a component that holds charge), with **1 transistor** to connect it. That is far denser and cheaper, so main memory (your “16 GB of RAM”) is DRAM. The catch: the charge leaks away, so every cell must be **refreshed** — read and written back at full strength — regularly. DDR4 memory must refresh every row within 64 ms at normal temperatures (DDR5: 32 ms).',
    ],
    terms: [
      { term: 'SRAM', meaning: 'Static RAM: a latch per bit (typically 6 transistors). Fast, no refresh, low density.' },
      { term: 'DRAM', meaning: 'Dynamic RAM: a capacitor plus one transistor per bit. Dense and cheap, needs refresh.' },
      { term: 'Capacitor', meaning: 'A component that stores electric charge.' },
      { term: 'Refresh', meaning: 'Periodically reading DRAM cells and writing them back before their charge leaks away.' },
      { term: 'Cache', meaning: 'A small, fast memory (SRAM) inside the CPU holding copies of recently used data.' },
      { term: 'DDR', meaning: 'Double data rate SDRAM: the DRAM standard of PCs and servers (DDR4, DDR5).' },
    ],
    program: {
      code: `#include <stdio.h>

// A model of 4 DRAM cells. Each bit is a charge (0-100) that leaks 15 per time unit.
// A cell reads as 1 while its charge is at least 50. Illustrative numbers only.
int charge[4];

void write_bits(int bits) { for (int i = 0; i < 4; i++) charge[i] = ((bits >> i) & 1) ? 100 : 0; }
int read_bits(void) {
    int v = 0;
    for (int i = 0; i < 4; i++) if (charge[i] >= 50) v |= 1 << i;
    return v;
}

int main(void) {
    for (int every = 3; every <= 5; every += 2) {
        write_bits(11);                                         // store 1011
        for (int t = 1; t <= 6; t++) {
            for (int i = 0; i < 4; i++) if (charge[i] > 0) charge[i] -= 15;   // leak
            if (t % every == 0) write_bits(read_bits());                    // refresh
        }
        printf("refresh every %d units: stored 11, read back %d\\n", every, read_bits());
    }
    return 0;
}
`,
      note: 'You do not need to read the C yet: this is a model, not real device behaviour. Each DRAM cell is a number that drops by 15 every time unit, and refresh reads the cells and writes them back at full strength. Watch the two output lines: refreshing every 3 units keeps 11; every 5 units is too late and the data reads back as 0. Step it and watch charge[] in the variables panel.',
    },
    internals: [
      'An SRAM cell is two inverters connected in a loop (the latch from the earlier lessons, 4 transistors) plus 2 access transistors that connect it to the data lines when its row is selected: 6 in total. No capacitor, so no leak and no refresh.',
      'A DRAM chip is a grid of cells. An access first opens a whole **row**: the tiny charges of the row are amplified by **sense amplifiers** into a row buffer. Then a **column** within it is selected. Opening a row is the slow part, and it drains the cells, so the row is written back after every read. The memory controller also schedules refresh commands so every row is refreshed within the required window.',
      'Rough orders of magnitude (they vary a lot between products): a read from the CPU’s fastest SRAM cache takes about 1 ns; a read from DRAM main memory that misses all caches takes on the order of 50–100 ns. That gap is why computers have SRAM caches in front of DRAM.',
    ],
    experiments: [
      'Example 1: in the model, a full DRAM cell goes 100 → 85 → 70 → 55 → 40. After 3 time units it still reads as 1 (55 ≥ 50); after 4 it reads as 0. So refresh must come at least every 3 units.',
      'Example 2: refresh every 3 units. At t = 3 the charge is 55, still a 1, so refresh writes back 100 and the cycle starts again: the stored 11 survives forever. The first output line shows it.',
      'Example 3: refresh every 5 units. By t = 5 the charge is 25, which already reads as 0, so refresh faithfully writes back 0. Refresh can only restore what is still readable: the second output line reads back 0.',
    ],
    debug: {
      brief: 'In the model, a memory controller stores 11 in four DRAM cells (charge 100, leak 15 per unit, a 1 needs at least 50) and refreshes every 5 units. After 6 units it reads back 0. The refresh code runs. What is wrong?',
      hint: 'How many leaks can a full cell take before it drops below 50? Compare with the refresh interval.',
      rootCause: 'A full cell drops below 50 after 4 leaks (100 → 85 → 70 → 55 → 40), so data must be refreshed at least every 3 units. Refreshing every 5 is too late: every cell already reads 0, and refresh rewrites the zeros.',
      fix: 'Refresh at least every 3 units. Real DRAM controllers schedule refresh so that every row is refreshed within the specified window (64 ms for DDR4 at normal temperature).',
    },
    quiz: [
      { q: 'Which memory type is used for CPU caches?', options: ['SRAM', 'DRAM', 'Flash', 'ROM'], answer: 0, explain: 'SRAM is fast and needs no refresh, at the cost of density.' },
      { q: 'Why does DRAM need refresh?', options: ['Each bit is charge in a capacitor that leaks away', 'Its transistors wear out', 'It is non-volatile', 'The CPU clock stops'], answer: 0, explain: 'The charge leaks, so cells are periodically read and written back.' },
      { q: 'Why is main memory DRAM rather than SRAM?', options: ['One transistor and a capacitor per bit is much denser and cheaper than six transistors', 'DRAM is faster than SRAM', 'DRAM keeps its contents without power', 'SRAM cannot be written'], answer: 0, explain: 'DRAM wins on density and cost; SRAM wins on speed.' },
      { q: 'In the model (charge 100, leak 15 per unit, threshold 50), what is the longest refresh interval that keeps the data?', options: ['3 units', '4 units', '5 units', '6 units'], answer: 0, explain: 'After 3 leaks the charge is 55 (still 1); after 4 it is 40 (already 0).' },
    ],
    practical: { task: 'Typically how many transistors store one bit in an SRAM cell? (number)', accept: ['6', 'six'], hint: 'Two inverters in a loop plus two access transistors.', explain: '4 transistors for the two inverters + 2 access transistors = 6 (the common 6T cell).' },
  }),
];
