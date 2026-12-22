import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 15, status: 'ready' });

// m15-chips split into 3 one-idea lessons: CPU versus ASIC, FPGA, NPU.
// All hardware facts are generic and vendor-neutral. Every program is a user-space C MODEL (a pipeline
// shift register, a lookup-table cell, a core dispatcher) and runs in the simulator.
export const parts: Lesson[] = [
  L({
    id: 'm15-chips.1', title: 'CPU versus ASIC',
    summary: 'At line rate a switch has a few nanoseconds per packet. So it uses an ASIC, whose fixed pipeline accepts a new packet every clock cycle, instead of a CPU that runs one packet\'s steps after another.',
    prerequisites: ['m1-ethertype', 'm7-complexity'],
    intro: [
      "A switch repeats one job for every packet: read the headers, decide where the packet goes, send it out. A general-purpose **CPU** can make that decision in software, and Linux does exactly that on a server. The problem is the rate. The decision must be made for every packet, as fast as packets arrive, on every port at once. That rate is **line rate**.",
      "The worst case is a stream of the smallest Ethernet frames, 64 bytes. On the wire each frame also needs 8 bytes of preamble and start delimiter and a 12-byte gap before the next frame, so it occupies 84 bytes = 672 bits. A 100 Gb/s port can deliver about 148.8 million **packets per second (pps)**: one every 6.72 ns. A 3 GHz CPU core gets about 20 clock cycles per packet, less than the cost of one cache miss.",
      "An **ASIC** (application-specific integrated circuit) is a chip designed for one job. In a switch ASIC, each processing step (parse, look up, check the ACL, choose a queue) is its own block of circuits, and the blocks are chained into a **pipeline**, like an assembly line. A CPU core finishes all steps of one packet before it starts the next. A pipeline works on several packets at once, one per stage, so **a new packet can enter every clock cycle**.",
      "Two numbers describe speed, **throughput / latency**: how many packets finish per second, and how long one packet takes. A pipeline improves the first, not the second.",
    ],
    terms: [
      { term: 'Line rate', meaning: 'The maximum rate a port can carry. Forwarding at line rate means no packet waits because the decision is too slow.' },
      { term: 'Packets per second (pps)', meaning: 'How many forwarding decisions per second are needed. Smaller packets mean more packets for the same bit rate.' },
      { term: 'CPU', meaning: 'A general-purpose processor: runs any program, one instruction stream per core.' },
      { term: 'ASIC', meaning: 'Application-specific integrated circuit: a chip whose logic is fixed at manufacture for one purpose.' },
      { term: 'Pipeline', meaning: 'Hardware split into stages so that several packets are in flight at once, each in a different stage.' },
      { term: 'Throughput / latency', meaning: 'Throughput: how many packets finish per second. Latency: how long one packet takes from start to finish.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space model: every packet needs the same 4 steps (parse, lookup, ACL, queue),
// one clock cycle each. A CPU core does all 4 steps of a packet, then the next packet.
// A 4-stage pipeline has one circuit per step, so 4 packets are in flight at once.
#define STEPS 4
#define CYCLES 12

int main(void) {
    int stage[STEPS] = {0, 0, 0, 0};       // packet number in each stage, 0 = empty
    int next = 1, done = 0;
    for (int c = 1; c <= CYCLES; c++) {
        for (int s = STEPS - 1; s > 0; s--) stage[s] = stage[s - 1];   // all move on
        stage[0] = next++;                  // a new packet enters every cycle
        if (stage[STEPS - 1]) done++;       // the packet in the last stage completes
        printf("cycle %2d: stages %2d %2d %2d %2d, finished %d\\n",
               c, stage[0], stage[1], stage[2], stage[3], done);
    }
    printf("after %d cycles: CPU loop finished %d, pipeline finished %d\\n",
           CYCLES, CYCLES / STEPS, done);
    return 0;
}
`, note: 'A model, not a real chip. Watch the stage array: from cycle 4 on, all four stages are busy with different packets and one packet finishes every cycle. The CPU loop needs 4 cycles for each packet, so it finishes 3 in the same 12 cycles.' },
    internals: [
      "**Fill.** A pipeline does not make one packet faster: packet 1 still needs 4 cycles (its latency). It raises throughput, because each stage starts on the next packet as soon as it hands the current one on.",
      "**Steady state.** After the pipeline fills, it finishes one packet per cycle. After C cycles a K-stage pipeline has finished C - K + 1 packets; a CPU core doing K steps per packet has finished only C / K. A real switch pipeline has many more stages, and at about 1 GHz one pipeline can accept roughly one packet per nanosecond. Many switch chips have several pipelines, each serving a group of ports.",
      "**Cost.** The price is flexibility. The steps an ASIC performs, its table formats and its actions are fixed when the chip is designed, and designing a chip is expensive and takes years. A CPU can run a new program tomorrow. CPUs still forward packets well with batching, polling and kernel-bypass frameworks on servers. But tens of cycles per packet leave no room for cache or branch misses, so they reach line rate for large packets or a few ports, not for 32 ports of minimum-size packets.",
      "**Split.** So a data-center switch has both: a switch ASIC for the per-packet work, and a normal CPU next to it for the flexible, low-rate work (routing protocols, management, and writing the ASIC's tables).",
    ],
    experiments: [
      'Example 1: take the 64-byte frame on a 10 Gb/s port. It occupies 64 + 20 = 84 bytes = 672 bits on the wire, so the port carries at most 10 000 000 000 / 672 ≈ 14 880 952 frames per second, one every 67.2 ns.',
      'Example 2: in the program, packet 1 enters in cycle 1 and completes in cycle 4, and packet 9 completes in cycle 12. Each packet still takes 4 cycles. What changed is that 4 packets are being worked on in every cycle.',
      'Example 3: change CYCLES to 100. The CPU loop finishes 100 / 4 = 25 packets and the pipeline 100 - 4 + 1 = 97. The longer it runs, the closer the pipeline gets to one packet per cycle, 4 times the CPU loop.',
      'Change STEPS to 8 (and print stage[0] to stage[7]). Does the pipeline\'s rate per cycle change once it is full? Does the CPU loop\'s?',
    ],
    debug: {
      brief: 'A capacity planning program says a 100 Gb/s port carries 195 million minimum-size packets per second. The datasheet says about 148.8 million. Step it and find the mistake.',
      code: `#include <stdio.h>
#include <stdint.h>

// How many minimum-size packets per second must a 100 Gb/s port handle?
int main(void) {
    uint64_t bps = 100000000000ULL;
    uint64_t bits = 64 * 8;                     // a 64-byte frame
    printf("100 Gb/s: %llu packets/s\\n", (unsigned long long)(bps / bits));
    return 0;
}
`,
      hint: 'What does a frame occupy on the wire, besides its 64 bytes?',
      rootCause: 'The program counts only the 64 frame bytes. Every frame also needs 8 bytes of preamble and start delimiter and a 12-byte inter-frame gap, so it uses 84 bytes = 672 bits of wire time, not 512.',
      fix: 'Use (64 + 20) * 8 bits per frame: 100 000 000 000 / 672 = 148 809 523 packets per second.',
    },
    quiz: [
      { q: 'A port runs at 10 Gb/s. How many 64-byte frames per second can it carry at most?', options: ['About 14.88 million', 'About 19.5 million', 'About 156 million', 'About 1.25 billion'], answer: 0, explain: '10 000 000 000 / 672 bits ≈ 14 880 952. Without the 20 bytes of preamble and gap you would get 19.5 million, which is wrong.' },
      { q: 'A pipeline has 20 stages of one clock cycle each, at 1 GHz. How often can it accept a new packet?', options: ['Every cycle (1 ns)', 'Every 20 cycles (20 ns)', 'Every 400 cycles', 'Only when the previous packet has left'], answer: 0, explain: 'Each stage works on a different packet, so a new one can enter every cycle. One packet takes 20 cycles (latency), but one finishes per cycle (throughput).' },
      { q: 'In the model with STEPS = 5, how many packets has the pipeline finished after 100 cycles?', options: ['96', '20', '100', '95'], answer: 0, explain: 'The first packet completes in cycle 5, then one per cycle: 100 - 5 + 1 = 96. The CPU loop finishes 100 / 5 = 20.' },
      { q: 'What does a switch ASIC give up in exchange for its speed?', options: ['Flexibility: its steps and table formats are fixed when the chip is designed', 'Correctness: it drops packets at random', 'Memory: it has no tables at all', 'Nothing: it is better than a CPU at everything'], answer: 0, explain: 'The ASIC is fast because its logic is built for one job; changing that job needs a new chip. That is why a CPU sits next to it for the flexible work.' },
    ],
    practical: { task: 'How many bytes does one minimum-size (64-byte) Ethernet frame occupy on the wire, including preamble, start delimiter and inter-frame gap?', accept: ['84', '84 bytes', '84b'], hint: '64 + 8 + 12.', explain: '64 frame bytes + 7 preamble + 1 start delimiter + 12 gap = 84 bytes = 672 bits.' },
  }),

  L({
    id: 'm15-chips.2', title: 'FPGA',
    summary: 'An FPGA is a chip of small lookup tables and programmable wiring. Its function is set by loading a bitstream, so its logic can change after the chip is built.',
    prerequisites: ['m15-chips.1'],
    intro: [
      "An ASIC's circuits are fixed when it is made. An **FPGA** (field-programmable gate array) is a chip whose circuits can be **configured after manufacture**, in the field, by loading a file called a **bitstream**. Load another bitstream and the same chip becomes a different circuit.",
      "The trick is the **LUT (lookup table)**: a tiny memory that stands in for logic. A 4-input LUT stores 16 bits, one for each combination of the inputs. The inputs form an index, and the stored bit at that index is the output. So the 16 bits are the function's **truth table**, and **any function of 4 inputs is just a different set of 16 bits**: AND, OR, XOR, or something odd.",
      "An FPGA holds many thousands of LUTs, each paired with a **flip-flop** that stores a value between clock cycles, and programmable wiring that connects them. The bitstream fills in every LUT bit and wiring switch.",
      "For networking, an FPGA can run a pipeline like an ASIC's, but one you can change: a new protocol, a special header, a prototype. The cost: the same function usually needs more silicon area and more power, and runs at a lower clock speed, than in an ASIC built for it.",
    ],
    terms: [
      { term: 'FPGA', meaning: 'Field-programmable gate array: a chip of configurable logic blocks and wiring whose function is set after manufacture.' },
      { term: 'LUT (lookup table)', meaning: 'A small memory used as logic: the inputs form an index, the stored bit at that index is the output. A 4-input LUT stores 16 bits.' },
      { term: 'Bitstream', meaning: 'The configuration file loaded into an FPGA: the contents of every LUT and the state of every wiring switch.' },
      { term: 'Flip-flop', meaning: 'A one-bit storage element that keeps its value until the next clock edge; used to build registers and pipeline stages.' },
      { term: 'Truth table', meaning: 'A list of a logic function\'s output for every combination of its inputs.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space model of one FPGA logic cell: a 4-input lookup table (LUT).
// The "hardware" never changes: it uses the 4 inputs as an index into 16 stored bits.
// The 16 bits come from the bitstream; loading other bits gives another function.
int lut4(unsigned config, int a, int b, int c, int d) {
    unsigned idx = (unsigned)(a | b << 1 | c << 2 | d << 3);   // 0..15
    return (config >> idx) & 1u;
}

int main(void) {
    unsigned bitstream[3] = {0x8000, 0xFFFE, 0x6996};
    const char *name[3] = {"AND", "OR ", "XOR"};
    for (int k = 0; k < 3; k++) {
        printf("config 0x%04X (%s):", bitstream[k], name[k]);
        for (int in = 0; in < 16; in = in * 2 + 1)       // inputs 0000, 0001, 0011, 0111, 1111
            printf("  %d%d%d%d->%d", in >> 3 & 1, in >> 2 & 1, in >> 1 & 1, in & 1,
                   lut4(bitstream[k], in & 1, in >> 1 & 1, in >> 2 & 1, in >> 3 & 1));
        printf("\\n");
    }
    return 0;
}
`, note: 'A model of one LUT. lut4 is the same code for all three rows; only the 16 configuration bits change. Watch idx: it picks one bit out of config, and that bit is the output.' },
    internals: [
      "**Power-up.** The LUT bits and wiring switches of most FPGAs are held in on-chip SRAM cells. SRAM forgets its contents when power is removed, so such an FPGA loads its bitstream at every power-up, usually from a flash memory chip on the board. Changing the design means writing a new bitstream there. Some boards can also reload the FPGA while running.",
      "**Hard blocks.** Besides LUTs and flip-flops, FPGAs contain fixed **hard blocks** for jobs that would be wasteful to build from LUTs: block RAMs, arithmetic (DSP) blocks, and high-speed serial transceivers. A network design on an FPGA uses the transceivers for its ports, block RAM for tables, and LUTs for the parsing and decision logic.",
      "**Where.** FPGAs show up around switches as prototypes of new chips, in low-volume products, in smart NICs in servers, and as small helper chips on a switch board for glue logic. Large data-center switches use an ASIC for forwarding, because at high volume the ASIC's lower power and cost per port win.",
    ],
    experiments: [
      'Example 1: config 0x8000 has only bit 15 set. Index 15 is inputs 1111, so the output is 1 only when all four inputs are 1: an AND gate. The model prints 1 only in the last column.',
      'Example 2: 0xFFFE has every bit set except bit 0. Only inputs 0000 (index 0) give 0: an OR gate.',
      'Example 3: 0x6996 sets the bits whose index has an odd number of 1 bits (1, 2, 4, 7, 8, 11, 13, 14). The output is the parity of the inputs: a 4-input XOR. The printed outputs alternate 0 1 0 1 0 as one more input becomes 1.',
      'Find the configuration for "at least two inputs are 1" and add it to bitstream[] and name[]. (Set every bit whose index has two or more 1 bits.)',
    ],
    debug: {
      brief: 'A tool builds a 2-input LUT for f = a AND NOT b. The LUT answers 0 for a=1, b=0 and 1 for a=0, b=1: the exact opposite. Step it.',
      code: `#include <stdio.h>

// Build a 2-input LUT for f = a AND NOT b, then evaluate it.
unsigned build(void) {
    unsigned config = 0;
    for (unsigned idx = 0; idx < 4; idx++) {
        int a = idx & 1, b = (idx >> 1) & 1;     // bit 0 = a, bit 1 = b
        if (a && !b) config |= 1u << idx;
    }
    return config;
}

int lut2(unsigned config, int a, int b) {
    unsigned idx = (unsigned)(a << 1 | b);       // evaluate the table
    return (config >> idx) & 1u;
}

int main(void) {
    unsigned cfg = build();
    printf("config 0x%X\\n", cfg);
    printf("a=1 b=0 -> %d (expected 1)\\n", lut2(cfg, 1, 0));
    printf("a=0 b=1 -> %d (expected 0)\\n", lut2(cfg, 0, 1));
    return 0;
}
`,
      hint: 'Which bit of the index stands for a when the table is built, and which when it is read?',
      rootCause: 'build() puts a in index bit 0 and b in bit 1, so config is 0x2 (index 1 = a=1, b=0). lut2() puts a in bit 1 and b in bit 0, so a=1, b=0 reads index 2, which is 0. The table and the circuit that reads it disagree about which input wire is which.',
      fix: 'Use the same order in both places: unsigned idx = (unsigned)(a | b << 1); in lut2.',
    },
    quiz: [
      { q: 'How many configuration bits does a 4-input LUT store?', options: ['16', '4', '8', '256'], answer: 0, explain: 'One output bit for each of the 2^4 = 16 input combinations.' },
      { q: 'In the model, which config makes lut4 output 1 only when all four inputs are 0?', options: ['0x0001', '0x8000', '0xFFFF', '0x0000'], answer: 0, explain: 'Inputs 0000 are index 0, so only bit 0 is set: 0x0001 (a 4-input NOR).' },
      { q: 'What changes when a new bitstream is loaded into an FPGA?', options: ['The contents of its LUTs and wiring switches, so the circuit it implements', 'The transistors on the chip', 'Only the software running on its CPU core', 'Nothing until the chip is replaced'], answer: 0, explain: 'The silicon stays the same; the configuration that defines what each LUT computes and how they connect is replaced.' },
      { q: 'Compared with an ASIC that does the same job, an FPGA usually needs…', options: ['more area and power, and runs at a lower clock', 'less power and a higher clock', 'no clock at all', 'exactly the same resources'], answer: 0, explain: 'Generic LUTs and programmable wiring cost area, power and speed compared with circuits built for one job. The gain is that it can be changed.' },
    ],
    practical: { task: 'What is the file that configures an FPGA\'s LUTs and wiring called? (one word)', accept: ['bitstream', 'a bitstream', 'bit stream'], hint: 'A stream of configuration bits.', explain: 'The bitstream sets every LUT bit and wiring switch.' },
  }),

  L({
    id: 'm15-chips.3', title: 'NPU',
    summary: 'An NPU runs packet-processing software on many small cores, either run-to-completion (one core per packet) or as a pipeline of cores. It trades some throughput for flexibility.',
    prerequisites: ['m15-chips.2'],
    intro: [
      "An **NPU** (network processing unit) sits between a CPU and an ASIC. Like a CPU, it has **many small cores** that run software. Unlike a CPU, it is built for packets: hardware moves packets into and out of memory, and helpers handle common jobs such as table lookups, hashing and checksums. The per-packet logic is a program, so an NPU can learn new protocols with a software update.",
      "One packet on one core is still slow, so an NPU gets its rate from **parallelism**. In the **run-to-completion** model, each core takes a whole packet and runs the full program on it, start to finish: with 100 cores, 100 packets are processed at once. In the **pipeline (of cores)** model, each core or group of cores does one step and passes the packet on, like the stages of an ASIC pipeline built from programmable cores.",
      "Run-to-completion is simple to program (one ordinary program per packet) and copes with packets that need different amounts of work. Its cost is **reordering**: a packet that needs more work is overtaken by later, simpler ones. **Packets of the same flow must leave in the order they arrived**, so NPUs need a way to put them back in order.",
    ],
    terms: [
      { term: 'NPU', meaning: 'Network processing unit: a chip with many small cores and packet hardware that runs packet-processing software.' },
      { term: 'Run-to-completion', meaning: 'Each core processes one packet from start to finish before taking the next.' },
      { term: 'Pipeline (of cores)', meaning: 'Each core does one step of the processing and hands the packet to the next core.' },
      { term: 'Reordering', meaning: 'Packets leaving in a different order from the one they arrived in.' },
      { term: 'Flow', meaning: 'Packets that belong together, for example one TCP connection (same addresses, ports and protocol).' },
    ],
    program: { code: `#include <stdio.h>

// A user-space model of a run-to-completion NPU: 3 cores, each runs the whole
// program for one packet. A new packet goes to the core that is free first.
// Packet 2 needs more work (say, an IP option to handle).
#define CORES 3
#define PKTS 6

int main(void) {
    int work[PKTS] = {4, 4, 12, 4, 4, 4};      // cycles each packet needs
    int free_at[CORES] = {0, 0, 0}, done[PKTS];
    for (int p = 0; p < PKTS; p++) {
        int best = 0;
        for (int c = 1; c < CORES; c++)
            if (free_at[c] < free_at[best]) best = c;
        int start = free_at[best];
        free_at[best] = done[p] = start + work[p];
        printf("packet %d: core %d, cycles %2d..%2d, done at %2d\\n", p, best, start, done[p] - 1, done[p]);
    }
    int overtook = 0;
    for (int p = 3; p < PKTS; p++)
        if (done[p] < done[2]) overtook++;
    printf("packets that arrived after packet 2 but finished before it: %d\\n", overtook);
    return 0;
}
`, note: 'A model, not a real NPU. Watch free_at: core 2 is busy with packet 2 until cycle 12, while cores 0 and 1 handle packets 3, 4 and 5. Packets 3 and 4 finish at cycle 8, before packet 2.' },
    internals: [
      "**Wait.** A core waiting for a table in external memory would sit idle for many cycles. So many NPUs give each core several **hardware threads**: when one thread waits for memory, the core switches to another packet's thread at once. The program stays simple and the core stays busy.",
      "**Reorder.** To restore order, NPUs track the arrival order of packets (often per flow) and hold a finished packet until all earlier packets of its flow have left. In the model, packets 3 and 4 would wait for packet 2 if they belonged to the same flow.",
      "**Budget.** An NPU spends a budget of instructions per packet. A heavier program means fewer packets per second per core, and more cores mean more power. A fixed pipeline does the same work every cycle regardless. NPUs suit routers that need deep, changing features at moderate rates. Switch ASICs suit very high rates with a fixed feature set. Programmable ASIC pipelines sit in between.",
    ],
    experiments: [
      'Example 1: packets 0, 1 and 2 start at cycle 0 on cores 0, 1 and 2. Packet 3 goes to core 0 because free_at[0] = 4 is the smallest (core 1 also has 4; the loop keeps the first).',
      'Example 2: packet 2 takes 12 cycles and finishes at cycle 12. Packets 3 and 4 start at cycle 4 and finish at cycle 8, so two later packets overtake it: the program prints 2.',
      'Example 3: the cost per core. One core at 1 GHz running a 250-cycle program handles 1 000 000 000 / 250 = 4 million packets per second. One 100 Gb/s port of minimum-size packets (about 148.8 million per second) would need 38 such cores.',
      'Change work[2] to 4. Do any packets still finish out of order? Then set CORES to 1: what happens to the finishing times?',
    ],
    debug: {
      brief: 'A sizing program says 31 NPU cores are enough for one 100 Gb/s port of minimum-size packets, but its own check prints a capacity below the 148 809 523 packets per second needed. Step it.',
      code: `#include <stdio.h>
#include <stdint.h>

// How many NPU cores does one 100 Gb/s port of minimum-size packets need?
int main(void) {
    uint64_t pps = 100000000000ULL / 672;       // 148 809 523 packets per second
    uint64_t cycles_per_pkt = 250;              // measured cost of our packet program
    uint64_t core_hz = 1200000000ULL;           // 1.2 GHz cores
    uint64_t cores = pps * cycles_per_pkt / core_hz;
    printf("cores needed: %llu\\n", (unsigned long long)cores);
    printf("capacity: %llu packets/s\\n", (unsigned long long)(cores * core_hz / cycles_per_pkt));
    return 0;
}
`,
      hint: 'pps * 250 / 1 200 000 000 is about 31.002. What does integer division do with the .002?',
      rootCause: 'Integer division truncates: 37 202 380 750 / 1 200 000 000 is 31.0019..., which becomes 31. 31 cores give 31 * 1 200 000 000 / 250 = 148 800 000 packets per second, about 9 500 short. A count of cores (or cells, or buffers) must be rounded up.',
      fix: 'Round up: uint64_t cores = (pps * cycles_per_pkt + core_hz - 1) / core_hz; which gives 32.',
    },
    quiz: [
      { q: 'In the run-to-completion model, what does one core do?', options: ['Runs the whole packet program for one packet, then takes the next packet', 'Runs one step for every packet, then passes them on', 'Only computes checksums', 'Configures LUTs'], answer: 0, explain: 'Run-to-completion: one core, one packet, start to finish. The pipeline model gives each core one step instead.' },
      { q: 'In the model, set work to {4, 4, 4, 4, 4, 4}. How many packets finish before an earlier-arriving packet?', options: ['0', '1', '2', '3'], answer: 0, explain: 'With equal work every packet finishes in arrival order: 0, 1, 2 at cycle 4, then 3, 4, 5 at cycle 8.' },
      { q: 'Why must an NPU care about packets finishing out of order?', options: ['Packets of one flow must leave in the order they arrived', 'Ethernet forbids two packets on the same port', 'Out-of-order packets have bad checksums', 'It does not need to care'], answer: 0, explain: 'Reordering within a flow hurts protocols such as TCP, so NPUs restore the order per flow.' },
      { q: 'What do hardware threads on an NPU core hide?', options: ['The time a packet waits for memory', 'The bitstream', 'The packet\'s headers', 'The inter-frame gap'], answer: 0, explain: 'While one thread waits for a memory access, the core runs another packet\'s thread.' },
    ],
    practical: { task: 'A 1 GHz NPU core runs a 500-cycle program per packet. How many million packets per second can one core handle?', accept: ['2', '2 million', '2m', '2000000', '2 mpps'], hint: '1 000 000 000 / 500.', explain: '1 000 000 000 cycles per second / 500 cycles per packet = 2 000 000 packets per second.' },
  }),
];
