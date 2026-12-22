import { Lesson } from '../lib/lesson-types';

// Module 15: ASIC and network switch hardware.
// Everything here teaches the generic, publicly documented model of a switch chip (parser -> match-action
// stages -> traffic manager -> egress -> deparser, as in the RMT paper and P4/PISA). Vendor chips differ and
// many details are under NDA; programs are user-space C MODELS, labs are simulations.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

export const module15: Lesson[] = [
  // ------------------------------------------------------------------ 1
  L({
    id: 'm15-chips', title: 'CPU vs ASIC vs FPGA vs NPU', level: 'beginner',
    summary: 'Switches forward with special chips because every packet must be decided at line rate. This lesson works out that per-packet time budget and compares CPUs, ASICs, FPGAs and NPUs.',
    prerequisites: ['m1-ethertype', 'm7-complexity'],
    intro: [
      "A switch does one job billions of times a second: take a packet in, decide where it goes, send it out. A **general-purpose CPU** can make that decision in software; Linux does it on every server. The problem is speed. The decision is needed for **every** packet, as fast as packets arrive, on every port at once. That speed is the **line rate**.",
      "Plan for the worst case: a stream of 64-byte frames, the smallest Ethernet allows. Each frame also uses 20 more bytes on the wire, its **preamble and inter-frame gap**: 8 bytes of preamble and start delimiter, then 12 bytes of idle gap. So one frame occupies 84 bytes = 672 bits. A 100 Gb/s port then carries about **148.8 million packets per second (pps)**, one every 6.72 nanoseconds. A 3 GHz CPU core gets about 20 clock cycles per packet, less than one cache miss. A 32-port switch needs almost 4.8 billion decisions per second.",
      "Four kinds of chip answer this in different ways. A **CPU** runs any program, one instruction at a time. An **ASIC** (application-specific integrated circuit) is built for one job. In a switch ASIC the packet steps are wired into silicon as a **pipeline**, so a new packet can enter every clock cycle. An **FPGA** (field-programmable gate array) can be rewired after manufacture: more flexible than an ASIC, but slower and more power-hungry for the same job. An **NPU** (network processing unit) has many small cores plus packet hardware. It runs software per packet: more flexible than a fixed pipeline, usually with lower **throughput** per watt.",
      "So data-center and enterprise switches split the work. A **switch ASIC** forwards the packets. A normal CPU beside it does everything that needs flexibility: routing protocols, management, and configuring the ASIC. This split runs through the whole module. In Module 16, SONiC is the software on that CPU, and the ASIC is what it programs.",
    ],
    terms: [
      { term: 'Line rate', meaning: 'The maximum rate a port can carry. "Forwarding at line rate" means no packet waits because the decision is too slow.' },
      { term: 'Packets per second (pps)', meaning: 'The number of forwarding decisions needed each second. Smaller packets mean more packets for the same bit rate.' },
      { term: 'Preamble and inter-frame gap', meaning: 'Wire bytes every Ethernet frame uses besides the frame itself: 8 bytes of preamble/start delimiter and a 12-byte idle gap.' },
      { term: 'CPU', meaning: 'A general-purpose processor: runs any program, one instruction stream per core.' },
      { term: 'ASIC', meaning: 'Application-specific integrated circuit: a chip whose logic is fixed at manufacture for one purpose.' },
      { term: 'FPGA', meaning: 'Field-programmable gate array: configurable logic blocks, rewired by loading a new configuration (bitstream).' },
      { term: 'NPU', meaning: 'Network processing unit: many small cores plus packet hardware, running packet-processing software.' },
      { term: 'Pipeline', meaning: 'Hardware split into stages, so several packets are in flight at once, each in a different stage.' },
      { term: 'Throughput', meaning: 'Work finished per second (packets or bits). Latency, by contrast, is how long one item takes.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// Smallest Ethernet frame (64 bytes) plus what every frame also uses on the wire:
// 7-byte preamble + 1-byte start delimiter + 12-byte inter-frame gap = 20 bytes.
#define MIN_FRAME 64
#define WIRE_EXTRA 20

int main(void) {
    uint64_t speeds_gbps[4] = {10, 25, 100, 400};
    uint64_t bits = (MIN_FRAME + WIRE_EXTRA) * 8;          // 672 bits per minimum frame
    for (int i = 0; i < 4; i++) {
        uint64_t bps = speeds_gbps[i] * 1000000000ULL;
        uint64_t pps = bps / bits;                          // packets per second, worst case
        uint64_t ps = bits * 1000 / speeds_gbps[i];         // picoseconds per packet
        printf("%3llu Gb/s: %10llu packets/s, one every %llu ps\\n",
               (unsigned long long)speeds_gbps[i], (unsigned long long)pps, (unsigned long long)ps);
    }
    // A software router: one 3 GHz core handling one 100 Gb/s port
    uint64_t pps100 = 100000000000ULL / bits;
    uint64_t cycles_x100 = 300000000000ULL / pps100;        // cycles per packet, times 100
    printf("3 GHz core at 100 Gb/s: %llu.%02llu cycles per packet\\n",
           (unsigned long long)(cycles_x100 / 100), (unsigned long long)(cycles_x100 % 100));
    // A switch with 32 ports of 100 Gb/s must handle all of them at once
    printf("32 x 100 Gb/s switch: %llu packets/s in total\\n", (unsigned long long)(32 * pps100));
    return 0;
}
`, note: 'Pure arithmetic, so it runs in the simulator. Watch bits = 672 and how the time per packet shrinks as the port speed grows. The cycle count is for one core handling one port.' },
    internals: [
      "**Pipeline.** A pipelined chip does not make one decision faster; it makes many at once. Say a lookup takes 20 stages of one clock cycle each. One packet needs 20 cycles, but a new packet enters every cycle, because each stage works on a different packet. At about 1 GHz that is roughly one packet per nanosecond per pipeline. Many switch chips have several pipelines, each serving a group of ports, sharing a central packet buffer (how many, and how they connect, varies by chip).",
      "**ASIC trade-off.** An ASIC pays in flexibility. Its parser, table formats and actions are fixed at design time (programmable ASICs relax this, see the parser lesson), and a design costs a lot and takes years. An FPGA can change after deployment, which suits prototypes, special protocols and small volumes. But the same function usually needs more silicon area and power than in an ASIC.",
      "**CPU forwarding.** A CPU can still forward fast with tricks: batching, polling instead of interrupts, and kernel-bypass frameworks that move packets straight to user space. Software routers and virtual switches on servers work this way. But tens of cycles per packet leave no room for cache or branch-predictor misses. So CPUs reach line rate for big packets or a few ports, not for 32 ports of minimum-size packets.",
      "**Real systems.** Real boxes mix all four. A switch has an ASIC for forwarding and a CPU (often x86 or ARM) for the control plane. The board may carry an FPGA or a CPLD for glue logic such as LEDs, resets and transceiver control. Smart NICs in servers may use FPGAs or NPU-like cores. Which chip does what is a cost, power and flexibility decision, not a rule.",
    ],
    experiments: [
      'Change MIN_FRAME to 1500 and compare the packets per second at 100 Gb/s with the 64-byte case. Why is the 64-byte case the one designers must plan for?',
      'Change WIRE_EXTRA to 0 and see how much the packet rate is overestimated (this is the bug in the debug section).',
      'Compute the cycles per packet for a 400 Gb/s port. How many cycles would one L3 cache miss of about 50 ns cost at 3 GHz?',
    ],
    debug: {
      brief: 'A capacity planning script says a 100 Gb/s port carries 195 million minimum-size packets per second. The datasheet says about 148.8 million. Step it and find the mistake.',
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
      rootCause: 'The script counts only the 64 frame bytes. Every frame also needs 8 bytes of preamble and start delimiter and a 12-byte inter-frame gap, so it uses 84 bytes = 672 bits of wire time, not 512.',
      fix: 'Use (64 + 20) * 8 bits per frame: 100 000 000 000 / 672 = 148 809 523 packets per second.',
    },
    quiz: [
      { q: 'A port runs at 10 Gb/s. How many 64-byte frames per second can it carry at most?', options: ['About 14.88 million', 'About 19.5 million', 'About 156 million', 'About 1.25 billion'], answer: 0, explain: '10 000 000 000 / 672 bits ≈ 14 880 952. Without the 20 bytes of preamble and gap you would get 19.5 million, which is wrong.' },
      { q: 'A pipeline has 20 stages of one clock cycle each, at 1 GHz. How often can it accept a new packet?', options: ['Every cycle (1 ns)', 'Every 20 cycles (20 ns)', 'Every 400 cycles', 'Only when the previous packet has left'], answer: 0, explain: 'Each stage works on a different packet, so a new one can enter every cycle. The latency of one packet is 20 cycles, but the throughput is one per cycle.' },
      { q: 'Which chip can have its logic rewired after it is installed in a product?', options: ['FPGA', 'ASIC', 'Neither: all chips are fixed', 'Only a CPU'], answer: 0, explain: 'An FPGA loads a configuration (bitstream) that defines its logic. An ASIC is fixed at manufacture; a CPU runs new software but its circuits do not change.' },
      { q: 'Why does a switch still have a normal CPU if the ASIC forwards the packets?', options: ['To run routing protocols, management and to program the ASIC tables', 'To forward the packets the ASIC is too slow for', 'To compute checksums', 'It does not need one'], answer: 0, explain: 'The ASIC does the per-packet work; the CPU runs the flexible, low-rate work (BGP, LLDP, CLI, configuration) and writes the results into the ASIC.' },
    ],
    practical: { task: 'How many bytes does one minimum-size (64-byte) Ethernet frame occupy on the wire, including preamble, start delimiter and inter-frame gap?', accept: ['84', '84 bytes', '84b'], hint: '64 + 8 + 12.', explain: '64 frame bytes + 7 preamble + 1 start delimiter + 12 gap = 84 bytes = 672 bits.' },
    revisitedIn: ['m15-arch'],
  }),

  // ------------------------------------------------------------------ 2
  L({
    id: 'm15-arch', title: 'Switch ASIC architecture',
    summary: 'The blocks inside a switch chip, in the order a packet meets them: SerDes and MACs, parser, match-action pipeline, packet buffer and traffic manager, egress pipeline, deparser, and the CPU port.',
    prerequisites: ['m15-chips'],
    intro: [
      "Open a data-center switch and you find one large **switch ASIC** on the main board. High-speed lanes run from it to the front-panel ports, and a small computer (CPU, RAM, storage) talks to it over **PCIe**. This lesson draws the inside of that ASIC as a **generic model**. Real vendor designs differ and are often under NDA. The public descriptions (the RMT paper from SIGCOMM 2013, and the PISA model behind the P4 language) share the same parts.",
      "Bits arrive through **SerDes** lanes: serializer/deserializer circuits that turn a fast serial signal into parallel data. The Ethernet media access control block, the **MAC (block)**, finds frame boundaries and checks the frame checksum. Next comes the **parser**. It reads the headers and copies the useful fields (MAC addresses, VLAN, IP addresses, ports) into a fixed-format record, the **header vector (PHV)** or packet metadata.",
      "The header vector flows through the ingress match-action pipeline. Each **match-action stage** looks up some fields in a table (VLAN, MAC, routes, ACLs) and applies an action: set the output port, drop, change a field, count. Meanwhile the packet's bytes wait in the **packet buffer and cells**: a large shared memory cut into fixed-size cells. Once ingress has decided, the **traffic manager (TM)** puts a small **descriptor** for the packet into an output queue of the chosen port. A **scheduler** decides when each queue may send.",
      "When the packet's turn comes, the **egress pipeline** does the per-output-port work: VLAN tagging, MAC rewrites, egress ACLs. The **deparser** writes the possibly modified headers back in front of the payload, and the MAC and SerDes send it. One special port, the **CPU port**, links the pipeline to the switch's CPU. Packets the CPU must see go there, and the CPU can inject packets back. In the simulator, the boxes are these blocks.",
    ],
    terms: [
      { term: 'SerDes', meaning: 'Serializer/deserializer: converts between the fast serial signal on a lane and parallel data inside the chip.' },
      { term: 'MAC (block)', meaning: 'Media access control: the Ethernet layer that frames packets and checks/generates the frame check sequence (CRC). Not a MAC address.' },
      { term: 'Parser', meaning: 'Reads the packet headers and extracts fields into the header vector.' },
      { term: 'Header vector (PHV)', meaning: 'The fixed-format record of extracted header fields and metadata that travels through the pipeline. P4/PISA calls it the packet header vector.' },
      { term: 'Match-action stage', meaning: 'A pipeline stage that looks up fields in a table (match) and runs the action stored with the matching entry.' },
      { term: 'Packet buffer and cells', meaning: 'Shared on-chip memory for packet bytes, cut into fixed-size cells; a packet takes as many cells as it needs.' },
      { term: 'Traffic manager (TM)', meaning: 'The block between ingress and egress: buffer accounting, output queues and scheduling.' },
      { term: 'Descriptor', meaning: 'A small record (buffer location, length, port, queue) that is queued in place of the packet itself.' },
      { term: 'Deparser', meaning: 'Writes the (possibly modified) headers back in front of the payload before transmission.' },
      { term: 'CPU port', meaning: 'An internal port connecting the ASIC to the host CPU, usually through PCIe and DMA.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'l2-known' }, caption: 'The simulator draws the pipeline as boxes. Step through one known-unicast packet: the parser turns bytes into fields, each later box consults one table, and the packet metadata (right) grows as decisions are made. The bytes never move until the output stage.' },
    program: { code: `#include <stdio.h>

// Model of how a switch chip handles one packet (a teaching model, not a real chip):
// the bytes go into fixed-size buffer cells; only a small header vector and a
// descriptor travel through the pipeline and the queues.
#define CELL_SIZE 256          // example cell size; real chips use their own
#define NUM_CELLS 16

int free_list[NUM_CELLS];      // indices of free cells (a stack)
int free_top = 0;

int alloc_cell(void) {
    return free_list[--free_top];
}

void free_cell(int c) {
    free_list[free_top++] = c;
}

int main(void) {
    for (int c = NUM_CELLS - 1; c >= 0; c--) free_cell(c);

    int pkt_len = 700;                                   // bytes received on the port
    int ncells = (pkt_len + CELL_SIZE - 1) / CELL_SIZE;  // round up: 3 cells
    int cells[4];
    for (int i = 0; i < ncells; i++) cells[i] = alloc_cell();
    printf("ingress: %d bytes stored in %d cells:", pkt_len, ncells);
    for (int i = 0; i < ncells; i++) printf(" %d", cells[i]);
    printf("  (%d cells free)\\n", free_top);

    // Parser output: a few fields, not the whole packet
    int hv_vlan = 10, hv_dst_port = 3, hv_queue = 5;
    printf("header vector: vlan=%d -> pipeline decides out port %d, queue %d\\n",
           hv_vlan, hv_dst_port, hv_queue);

    // Descriptor: what sits in the egress queue (first cell, length, port, queue)
    int desc_first = cells[0], desc_len = pkt_len;
    printf("descriptor in queue %d of port %d: first cell %d, length %d\\n",
           hv_queue, hv_dst_port, desc_first, desc_len);

    // Egress: read the cells out to the port, then return them to the free list
    for (int i = 0; i < ncells; i++) free_cell(cells[i]);
    printf("egress: sent, %d cells free again\\n", free_top);
    return 0;
}
`, note: 'A model of the buffer and descriptor idea: the 700-byte packet takes 3 cells, but only the small header vector and the descriptor move through the "pipeline" and the "queue". Watch free_top fall and rise.' },
    internals: [
      "**Split.** Headers and payload part ways at the parser. The payload can be kilobytes long; the decision needs perhaps a few hundred bits of header. Only the header vector moves through the stages, which keeps the pipeline narrow and fast. The bytes are written once into the buffer and read once on the way out.",
      "**Buffer.** The buffer is usually **shared**: one memory for all ports, with per-port and per-queue limits so one congested port cannot take everything. Cells avoid fragmentation, because every allocation has the same size. Many data-center switch chips have a few to a few tens of megabytes. That is small next to the port bandwidth: at 100 Gb/s, 1 MB lasts about 80 microseconds. Sizes vary by chip.",
      "**Forwarding mode.** A **store-and-forward** switch receives the whole frame, checks its CRC, then sends. A **cut-through** switch starts sending as soon as the header is parsed and the output port is free. Cut-through lowers latency but forwards a frame before its CRC is known. A corrupt frame is then usually marked bad by stomping its CRC on the way out. Many chips support both, chosen per port or by speed.",
      "**Pipelines and ports.** Most chips have several pipelines, each owning a group of ports, plus one shared traffic manager. A pipeline has a maximum packet rate, and the ports mapped to it share that rate. That is why port numbering, the mapping of front-panel ports to pipelines, and oversubscription matter on real hardware.",
      "**PISA.** Programmable chips follow the **PISA** model. The parser is a programmable state machine, and each stage has generic match units (exact and ternary) and action units (ALUs). A P4 program decides which headers exist, which tables there are and what the actions do. Fixed-function chips build the same blocks with hard-wired table types. Either way the shape holds: parser → stages → TM → stages → deparser.",
    ],
    experiments: [
      'In the simulator, pick "Routed between VLANs" and count how many boxes consult a table. Which stages only change metadata?',
      'In the program, change pkt_len to 64 and to 9000. How many cells does each use? What if NUM_CELLS were 16 and a 9000-byte packet arrived?',
      'Change CELL_SIZE to 128. What happens to the number of cells for a 700-byte packet, and to the wasted bytes in the last cell?',
    ],
    debug: {
      brief: 'A buffer model stores a 700-byte packet but the frame that comes out is truncated. Step it.',
      code: `#include <stdio.h>

#define CELL_SIZE 256

int main(void) {
    int pkt_len = 700;
    int ncells = pkt_len / CELL_SIZE;            // cells needed to store the packet
    int stored = ncells * CELL_SIZE;
    printf("%d bytes -> %d cells -> %d bytes stored\\n", pkt_len, ncells, stored);
    if (stored < pkt_len) printf("lost %d bytes: the tail of the packet is cut off\\n", pkt_len - stored);
    return 0;
}
`,
      hint: 'What does integer division do with 700 / 256?',
      rootCause: 'In C, 700 / 256 is 2: integer division truncates toward zero. Two cells hold only 512 bytes, so the last 188 bytes have no cell.',
      fix: 'Round up: ncells = (pkt_len + CELL_SIZE - 1) / CELL_SIZE, which gives 3.',
    },
    quiz: [
      { q: 'Which part decides WHEN a queued packet may leave the output port?', options: ['The scheduler in the traffic manager', 'The parser', 'The deparser', 'The SerDes'], answer: 0, explain: 'Ingress decides where; the traffic manager queues the descriptor and its scheduler decides when.' },
      { q: 'What travels through the match-action stages of a typical switch pipeline?', options: ['The header vector (extracted fields and metadata)', 'The whole packet, byte by byte', 'Only the payload', 'Nothing: lookups happen in the CPU'], answer: 0, explain: 'The bytes stay in the buffer; the pipeline works on the extracted fields.' },
      { q: 'With 256-byte cells, how many cells does a 1000-byte packet need?', options: ['4', '3', '5', '1'], answer: 0, explain: '1000 / 256 = 3.9, rounded up to 4. The last cell has 232 bytes in use.' },
      { q: 'What is the CPU port?', options: ['An internal port that connects the switch pipeline to the host CPU', 'The management Ethernet port on the front panel', 'A PCIe slot for a second CPU', 'A port reserved for console cables'], answer: 0, explain: 'Packets to and from the switch\'s own software go through the CPU port, usually DMA over PCIe.' },
    ],
    practical: { task: 'Which block writes the modified headers back in front of the payload before the packet is transmitted? (one word)', accept: ['deparser', 'the deparser'], hint: 'The opposite of the parser.', explain: 'The deparser serialises the header vector back into bytes.' },
    revisitedIn: ['m15-pipelines', 'm15-parser', 'm15-lab'],
  }),

  // ------------------------------------------------------------------ 3
  L({
    id: 'm15-planes', title: 'Control plane vs data plane',
    summary: 'The data plane forwards every packet in hardware, using tables. The control plane is software on the CPU that computes and writes those tables. This lesson covers how the two talk and what crosses between them.',
    prerequisites: ['m15-arch'],
    intro: [
      "A router or switch does two kinds of work. The **data plane** handles each packet: look up, decide, forward. It must be fast and simple; in a switch it is the ASIC. The **control plane** decides what the tables should hold. It runs routing protocols such as BGP, learns neighbors with ARP, takes the operator's configuration, and writes the results into the data plane's tables. It is software on the switch CPU, and it may be slow, because it acts once per route or neighbor, not once per packet.",
      "The two talk in both directions. **Down**: the control plane must **program (a table)**: write entries into the ASIC through a driver and SDK (in SONiC, through SAI): create this VLAN, add this route, install this ACL. **Up**: the data plane sends certain packets to the CPU, informally a **punt**. A **trap** sends the packet to the CPU instead of forwarding it. A **copy (to CPU)** forwards it and also sends a copy up. BGP messages addressed to the switch, LLDP, LACP, ARP and packets with TTL 1 all go up.",
      "A third, often separate, part is the **management plane**: SSH, the CLI, REST or gNMI APIs, SNMP and logging, used by operators. It also runs on the CPU. It changes the configuration, which the control plane then turns into table entries.",
      "Why split them? The ASIC can only do table lookups and fixed actions, while protocols need memory, timers and arbitrary logic. The split also creates a **fast path / slow path** divide: **once the control plane has installed an entry, matching packets never touch the CPU**. In the simulator, pick \"Neighbor miss (trap)\". The data plane has a route but no MAC for the next hop, so it hands the packet to the control plane, which will resolve it and program the hardware.",
    ],
    terms: [
      { term: 'Data plane', meaning: 'Forwards each packet using tables. In a switch: the ASIC. Also called the forwarding plane.' },
      { term: 'Control plane', meaning: 'Software that computes the forwarding state (routes, neighbors, MAC entries, ACLs) and writes it into the data plane.' },
      { term: 'Management plane', meaning: 'Operator access and configuration: CLI, SSH, APIs, SNMP, logging.' },
      { term: 'Program (a table)', meaning: 'Write entries into the ASIC\'s tables through the driver/SDK.' },
      { term: 'Trap', meaning: 'Send a packet to the CPU instead of forwarding it.' },
      { term: 'Copy (to CPU)', meaning: 'Forward a packet normally and also send a copy to the CPU.' },
      { term: 'Fast path / slow path', meaning: 'Fast path: handled entirely in hardware. Slow path: needs the CPU software, thousands of times slower.' },
      { term: 'Punt', meaning: 'Informal word for sending a packet from the data plane up to the CPU.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'nbr-miss' }, caption: 'A routed packet whose next hop has no ARP entry: the data plane cannot finish, so it traps the packet to the CPU (neighbor_miss). Then try "Routed between VLANs", where every table is already programmed and nothing reaches the CPU.' },
    program: { code: `#include <stdio.h>

// Model: the control plane (CPU software) writes table entries; the data plane
// (the ASIC) only reads them for every packet. A miss is punted to the CPU,
// which resolves it and programs the hardware so later packets stay in hardware.
#define TABLE_SIZE 4

int hw_ip[TABLE_SIZE];      // "hardware" table: last byte of a host IP ...
int hw_port[TABLE_SIZE];    // ... and the port it is reached on
int hw_used = 0;
int fast = 0, slow = 0;

// control plane: runs on the CPU, slow but flexible
void cp_program(int ip, int port) {
    hw_ip[hw_used] = ip;
    hw_port[hw_used] = port;
    hw_used++;
    printf("  control plane: programmed .%d -> port %d\\n", ip, port);
}

int cp_resolve(int ip) {           // pretend ARP: host .N lives on port N % 4
    return ip % 4;
}

// data plane: a fixed lookup for every packet
int dp_forward(int ip) {
    for (int i = 0; i < hw_used; i++) {
        if (hw_ip[i] == ip) {
            fast++;
            return hw_port[i];
        }
    }
    slow++;
    printf("  data plane: miss for .%d, trap to CPU\\n", ip);
    int port = cp_resolve(ip);
    cp_program(ip, port);
    return port;
}

int main(void) {
    int packets[8] = {5, 5, 7, 5, 7, 7, 5, 9};
    for (int i = 0; i < 8; i++) {
        int port = dp_forward(packets[i]);
        printf("packet to .%d -> port %d\\n", packets[i], port);
    }
    printf("fast path %d, slow path %d\\n", fast, slow);
    return 0;
}
`, note: 'A model, simplified so it fits one program: the "CPU" resolves the miss immediately. Watch hw_used grow in cp_program and the counters fast and slow: after the first miss for an address, its packets never reach the control plane again.' },
    internals: [
      "**Cache.** The ASIC's tables are a **cache of decisions** made by software. The routing daemon may know thousands of routes, with attributes and alternatives. The ASIC gets only the result per prefix: next hop or group, drop, or send to CPU. In SONiC (Module 16) the chain is: daemons → Redis databases → orchagent → syncd → SAI → vendor SDK → ASIC tables.",
      "**Program.** Writing an entry is not instant. A route passes through software layers and a PCIe transfer, and sometimes other entries must move (a TCAM may need to shift rows to keep priority order). So switches aim for thousands of entries per second, not millions. Protocols are designed so the data plane keeps forwarding with the old state while the new state is written.",
      "**Punt.** The upward path is narrow on purpose. The CPU port and the CPU handle far fewer packets per second than the ASIC forwards. So every trap goes through a **policer** (control-plane policing, CoPP, later in this module). Without it, a flood of ARP or TTL-expired packets could keep the CPU so busy that BGP keepalives are lost and routes are withdrawn.",
      "**Variations.** Some designs move part of the control plane elsewhere. In SDN (software-defined networking), a central controller computes tables for many switches; OpenFlow was an early protocol for this. MAC learning usually happens in the hardware itself: a small piece of \"control\" inside the data plane, with notifications to the CPU so software stays in sync.",
    ],
    experiments: [
      'In the program, add a packet to .11 at the end of the packets array. How many slow-path events happen now?',
      'Make TABLE_SIZE 2 and send packets to three different addresses. What would a real switch have to do when its table is full?',
      'In the simulator, add a neighbor line "10.0.20.77 02:00:00:00:00:77 vlan 20" and an FDB line "vlan 20 02:00:00:00:00:77 port 3 static" to the configuration, apply it, and inject the same packet. Where does it go now?',
    ],
    debug: {
      brief: 'The control plane "programs" a route, prints that the table has one entry, and yet every packet still misses. This one uses a struct, so it runs with gcc. Run it and explain the output.',
      code: `#include <stdio.h>

struct table { int ip[4]; int port[4]; int used; };

/* control plane: install an entry into the hardware table */
void cp_program(struct table t, int ip, int port) {
    t.ip[t.used] = ip;
    t.port[t.used] = port;
    t.used++;
    printf("programmed .%d -> port %d (table now has %d entries)\\n", ip, port, t.used);
}

/* data plane: look the address up */
int dp_lookup(const struct table *t, int ip) {
    for (int i = 0; i < t->used; i++)
        if (t->ip[i] == ip) return t->port[i];
    return -1;
}

int main(void) {
    struct table hw = { {0}, {0}, 0 };
    for (int pkt = 0; pkt < 3; pkt++) {
        int port = dp_lookup(&hw, 5);
        if (port < 0) {
            printf("packet %d: miss, punt to CPU\\n", pkt);
            cp_program(hw, 5, 1);
        } else {
            printf("packet %d: hit, port %d\\n", pkt, port);
        }
    }
    return 0;
}
`,
      realOnly: true,
      hint: 'What does cp_program receive: the table, or a copy of it?',
      rootCause: 'In C, a struct argument is passed by value. cp_program fills in a copy that disappears when it returns; hw in main is never changed, so the data plane keeps missing and the control plane keeps reprogramming. Real systems have the same class of bug when software updates its own shadow copy but never pushes it to the hardware.',
      fix: 'Pass a pointer: void cp_program(struct table *t, int ip, int port) and use t->ip[t->used] = ip; ... then call cp_program(&hw, 5, 1).',
    },
    quiz: [
      { q: 'BGP decides that 10.1.0.0/16 should go via 10.0.0.2. Who forwards the packets to 10.1.2.3?', options: ['The ASIC, using the route the control plane installed', 'The BGP daemon, for each packet', 'The CPU kernel, for each packet', 'The management plane'], answer: 0, explain: 'The control plane computes the route once and installs it; the data plane uses it for every packet.' },
      { q: 'Which of these packets is normally sent up to the switch CPU?', options: ['A BGP message addressed to the switch\'s own IP', 'A web request between two servers in different VLANs', 'A frame between two hosts in the same VLAN', 'A routed packet with TTL 64'], answer: 0, explain: 'Only packets the switch\'s own software must see are trapped. Transit traffic stays in hardware.' },
      { q: 'Why must the trap path to the CPU be rate-limited?', options: ['The CPU handles far fewer packets per second than the ASIC can send it', 'The PCIe bus cannot carry Ethernet frames', 'Traps are illegal without a policer', 'Because packets to the CPU are encrypted'], answer: 0, explain: 'A flood of trapped packets could starve the control-plane software; CoPP policers protect it.' },
    ],
    practical: { task: 'In which plane does a routing protocol such as BGP run: data, control or management?', accept: ['control', 'control plane', 'the control plane'], hint: 'It computes the tables.', explain: 'BGP exchanges routes and computes forwarding state: control plane.' },
    revisitedIn: ['m15-copp', 'm15-sai'],
  }),

  // ------------------------------------------------------------------ 4
  L({
    id: 'm15-pipelines', title: 'Ingress and egress pipelines',
    summary: 'Ingress decides where a packet goes (VLAN, L2/L3 lookups, ACL, output port and queue). Egress decides how it leaves (tagging, rewrites, egress ACL). Metadata carries the decision from one to the other.',
    prerequisites: ['m15-arch'],
    intro: [
      "A packet crosses a switch chip in two halves. The **ingress pipeline** belongs to the input port and runs before the packet is queued. It decides **where** the packet goes: which VLAN it belongs to, bridge or route, which output port (or ports) and which queue, and whether an ACL drops it or a trap sends it to the CPU.",
      "The **egress pipeline** belongs to the output port and runs after the traffic manager has scheduled the packet. It decides **how** the packet leaves: add or remove the VLAN tag for this port, **rewrite** the MAC addresses and decremented **TTL** of routed packets, apply egress ACLs, update egress counters. Flood a packet to five ports and ingress runs once, egress five times: **replication** makes one copy per port, and each copy runs egress.",
      "The two halves never see each other's tables. Ingress attaches **metadata** to the packet: output port, queue, VLAN, a \"routed\" flag, next-hop index, ingress port. The metadata travels with the descriptor through the traffic manager, and egress reads it. P4 calls this standard and user metadata; vendor chips have their own formats.",
      "Why split at the queue? Much about the output is unknown until the packet actually leaves: whether it is one copy of many (multicast), whether the port is tagged in that VLAN, whether egress is congested. The split also lets each port's hardware do only its own work. In the simulator, the top row of boxes is ingress; the bottom row is the traffic manager and egress.",
    ],
    terms: [
      { term: 'Ingress pipeline', meaning: 'Processing on the input side, before queuing: classification, lookups, forwarding decision, ingress ACL.' },
      { term: 'Egress pipeline', meaning: 'Processing on the output side, after scheduling: tagging, header rewrite, egress ACL, egress counters.' },
      { term: 'Metadata', meaning: 'Information about the packet that is not in its headers (input port, chosen output port, queue, flags), carried between stages.' },
      { term: 'Replication', meaning: 'Making several copies of a packet for flooding or multicast; done by the traffic manager, each copy then runs egress separately.' },
      { term: 'Rewrite', meaning: 'Changing header fields on the way out: MAC addresses and TTL for routed packets, VLAN tag.' },
      { term: 'TTL', meaning: 'Time to live: an IPv4 field each router decrements by 1; a packet that would reach 0 is not forwarded.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'l3' }, caption: 'A packet routed from VLAN 10 to VLAN 20. Ingress (top row) finds the route and the neighbor and writes "egress port p3" into the metadata; egress (bottom row) removes nothing, adds no tag (p3 is untagged) and the result shows the MAC/TTL rewrite.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// Model of the split between the ingress and the egress pipeline.
// Ingress (on the port the packet came in on) decides WHERE it goes.
// Egress (on the port it leaves from) decides HOW it leaves: tag, MACs, TTL.
uint32_t md_out_port, md_queue, md_out_vlan, md_routed;   // metadata carried between them

void ingress(int in_port, int dst_is_router_mac, int dscp) {
    if (dst_is_router_mac) {           // pretend the route lookup said: port 3, VLAN 20
        md_routed = 1;
        md_out_port = 3;
        md_out_vlan = 20;
    } else {                           // pretend the FDB said: port 2, same VLAN 10
        md_routed = 0;
        md_out_port = 2;
        md_out_vlan = 10;
    }
    md_queue = dscp >> 3;
    printf("ingress p%d: out port %u, vlan %u, queue %u, routed %u\\n",
           in_port, md_out_port, md_out_vlan, md_queue, md_routed);
}

void egress(int *ttl, int port_tagged) {
    if (md_routed) {
        *ttl = *ttl - 1;               // only routing changes the TTL, and only once
        printf("egress  p%u: new src MAC = router MAC, TTL now %d\\n", md_out_port, *ttl);
    }
    if (port_tagged)
        printf("egress  p%u: add 802.1Q tag, VID %u\\n", md_out_port, md_out_vlan);
    else
        printf("egress  p%u: send untagged\\n", md_out_port);
}

int main(void) {
    int ttl = 64;
    ingress(1, 0, 0);
    egress(&ttl, 0);
    ingress(1, 1, 46);
    egress(&ttl, 1);
    return 0;
}
`, note: 'A model where the md_* globals are the metadata. Ingress fills them in; egress only reads them and changes the TTL once. Step into egress to see the routed and bridged cases differ.' },
    internals: [
      "**Ingress.** A typical order in documentation and the P4 reference designs: port and VLAN assignment → L2 (MAC) lookup and learning → router MAC check → L3 lookup → next hop → ingress ACL → policer → choose queue. Real chips run several lookups in parallel stages and merge the results by priority (for example, an ACL drop beats a route).",
      "**Traffic manager.** The TM sits between the halves. It holds the descriptor in the queue of the output port and class that ingress chose, replicates it for multicast or flooding, enforces buffer limits and runs the scheduler. Egress processing starts only when the scheduler picks the packet.",
      "**Egress rewrite.** Rewrites make routing visible on the wire. The destination MAC becomes the next hop's MAC, the source MAC becomes the router's MAC, TTL drops by one, and the IPv4 checksum is updated incrementally (without summing the whole header). Bridged packets keep their MACs and TTL; only the tag may change.",
      "**Per-port state.** Egress needs per-port state: a VLAN can be tagged on one port and untagged on another, and an egress ACL can drop traffic leaving towards one port. Mirroring (sending a copy to an analyser port) can happen at ingress or egress, and the copy carries metadata saying which.",
    ],
    experiments: [
      'In the simulator, pick "Default route": which egress port and tag does it get, and why? Compare with "Routed between VLANs".',
      'Change the program so the second packet uses port_tagged = 0. Which line of output changes, and which stage made that decision?',
      'Inject "Unknown unicast (flood)" in the simulator: one ingress decision, two egress copies. Which copy is tagged?',
    ],
    debug: {
      brief: 'After crossing one router, a packet arrives with TTL 62 instead of 63. Step through the pipeline model.',
      code: `#include <stdio.h>

int ttl;

void ingress(int routed) {
    if (routed) ttl = ttl - 1;           // "the router decrements TTL"
}

void egress(int routed) {
    if (routed) ttl = ttl - 1;           // rewrite stage: new MACs, TTL
}

int main(void) {
    ttl = 64;
    ingress(1);
    egress(1);
    printf("TTL after one hop: %d\\n", ttl);
    return 0;
}
`,
      hint: 'How many stages change the TTL?',
      rootCause: 'Both the ingress and the egress function decrement TTL, so a single routing hop subtracts 2. In a real pipeline, a field rewrite must happen in exactly one place (wherever the design puts it).',
      fix: 'Decrement in one stage only (this model: egress), and let ingress only set the routed flag in the metadata.',
    },
    quiz: [
      { q: 'A broadcast frame is flooded to 4 ports. How many times does the egress pipeline run?', options: ['4 times, once per copy', 'Once', '5 times, including the input port', 'Zero: floods skip egress'], answer: 0, explain: 'The traffic manager replicates the packet and each copy goes through egress for its own port.' },
      { q: 'Which decision is made in ingress?', options: ['The output port', 'Whether to add a VLAN tag on the output port', 'The final source MAC on the wire', 'The egress counter update'], answer: 0, explain: 'Ingress decides where; the per-port tagging and rewrites happen in egress.' },
      { q: 'How do ingress and egress exchange information?', options: ['Through metadata that travels with the packet descriptor', 'Through the CPU', 'Through the packet payload', 'They share one table'], answer: 0, explain: 'Ingress writes metadata (output port, queue, flags) that egress reads.' },
    ],
    practical: { task: 'A packet with TTL 64 is routed by one switch. What TTL does it have when it leaves?', accept: ['63'], hint: 'Each router hop subtracts one.', explain: 'Exactly one decrement per routing hop: 63.' },
    revisitedIn: ['m15-vlan', 'm15-l3', 'm15-lab'],
  }),

  // ------------------------------------------------------------------ 5
  L({
    id: 'm15-parser', title: 'Packet parser and match-action',
    summary: 'A hardware parser walks the headers as a state machine and fills the header vector. Match-action tables then use those fields: key, match kind, action and default action.',
    prerequisites: ['m15-arch', 'm1-ethertype'],
    intro: [
      "A packet is just bytes. To read them, the switch finds the headers one after another: Ethernet, maybe a VLAN tag, then IPv4, IPv6 or ARP, then TCP or UDP. Each header says what comes next: the **EtherType** after the MACs, the **protocol** field in IPv4. So the parser is a **state machine**. In each state it reads one header and uses one of its fields to choose the next state. The states and transitions form the **parse graph**.",
      "In each state the parser will **extract** fields into the **header vector**: a fixed set of slots such as dst MAC, src MAC, VLAN ID, EtherType, IPv4 src/dst, protocol, TTL, L4 ports. A **valid bit** per header says whether that header was found. Some lengths come from the packet itself: IPv4's **IHL** field gives its header length, so the parser learns where TCP starts. Later stages never look at the raw bytes again; they use the slots. In the simulator, the first step colours the bytes by header and lists the parser states it went through.",
      "After the parser come the **match-action tables**. Each table has a **key** (some header-vector fields), a **match kind** (exact, longest-prefix or ternary), a set of actions (forward to port, set VLAN, drop, send to CPU, count) and a **default action** for when nothing matches. An entry reads: \"if the key matches this, run that **action** with these parameters\".",
      "**P4** is a language for exactly these pieces: a parser (states and transitions), tables (keys, match kinds, actions) and a control flow that applies tables in order. A programmable chip (PISA style) compiles a P4 program into its parser and stage resources. A fixed-function chip has the same structure, with the parser graph and tables designed in. The listing below, not runnable here, is what a P4-16 parser state looks like:\n```\nstate parse_ethernet {\n    packet.extract(hdr.ethernet);\n    transition select(hdr.ethernet.etherType) {\n        0x8100: parse_vlan;\n        0x0800: parse_ipv4;\n        default: accept;\n    }\n}\n```",
    ],
    terms: [
      { term: 'Parse graph', meaning: 'The states of a parser and the transitions between them, chosen by header fields (EtherType, IP protocol...).' },
      { term: 'Extract', meaning: 'Copy a header\'s fields from the packet bytes into the header vector.' },
      { term: 'Valid bit', meaning: 'A flag in the header vector saying a header was present (for example, "IPv4 valid").' },
      { term: 'Key', meaning: 'The fields a table looks up, such as (VLAN, dst MAC) or dst IP.' },
      { term: 'Match kind', meaning: 'How a key is compared: exact (all bits equal), LPM (longest prefix), ternary (value/mask with priority).' },
      { term: 'Action', meaning: 'What the matching entry does: set the output port, drop, send to CPU, modify a field, count. It can take parameters stored in the entry.' },
      { term: 'Default action', meaning: 'The action a table runs when no entry matches (a miss).' },
      { term: 'IHL', meaning: 'Internet header length: IPv4\'s low 4 bits of the first byte, the header length in 32-bit words (5 = 20 bytes, more with options).' },
      { term: 'P4', meaning: 'A language for programming packet parsers and match-action pipelines (P4-16 is the current version).' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'bgp' }, caption: 'A VLAN-tagged BGP packet. At the Parser step, look at the bytes: Ethernet (blue), the 802.1Q tag (orange), IPv4 (teal) and the TCP ports (purple), and the parser states parse_ethernet → parse_vlan → parse_ipv4 → parse_tcp. Then watch the L3 stage match the switch\'s own address.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// A packet parser as a state machine over a byte array (a model of a hardware parser),
// followed by one match-action table on the TCP/UDP destination port.
#define ST_ETH    0
#define ST_VLAN   1
#define ST_IPV4   2
#define ST_L4     3
#define ST_ACCEPT 4

uint8_t pkt[48] = {
    0x02,0x00,0x00,0x00,0x00,0xaa,  0x02,0x00,0x00,0x00,0x00,0x01,   // dst MAC, src MAC
    0x81,0x00, 0x60,0x14,                                         // 802.1Q: PCP 3, VID 20
    0x08,0x00,                                                    // EtherType IPv4
    0x45,0x00,0x00,0x28, 0x00,0x00,0x40,0x00, 0x40,0x06,0x00,0x00, // IPv4: IHL 5, TTL 64, TCP
    0x0a,0x00,0x14,0xfe, 0x0a,0x00,0x14,0x01,                     // 10.0.20.254 -> 10.0.20.1
    0xc0,0x00, 0x00,0xb3,                                         // ports 49152 -> 179
    0,0,0,0,0,0
};

// match-action table: exact match on the destination port
int ma_key[3]    = {179, 22, 53};
int ma_action[3] = {1, 1, 2};           // 1 = send to CPU, 2 = count and forward

int main(void) {
    int off = 0, state = ST_ETH;
    int vid = -1, proto = -1, dport = -1, ttl = -1;
    uint16_t etype = 0;
    while (state != ST_ACCEPT) {
        if (state == ST_ETH) {
            etype = (pkt[12] << 8) | pkt[13];
            off = 14;
            state = etype == 0x8100 ? ST_VLAN : etype == 0x0800 ? ST_IPV4 : ST_ACCEPT;
        } else if (state == ST_VLAN) {
            vid = ((pkt[off] << 8) | pkt[off + 1]) & 0x0fff;
            etype = (pkt[off + 2] << 8) | pkt[off + 3];
            off += 4;
            state = etype == 0x0800 ? ST_IPV4 : ST_ACCEPT;
        } else if (state == ST_IPV4) {
            int ihl = pkt[off] & 0x0f;          // header length in 32-bit words
            ttl = pkt[off + 8];
            proto = pkt[off + 9];
            off += ihl * 4;
            state = (proto == 6 || proto == 17) ? ST_L4 : ST_ACCEPT;
        } else {
            dport = (pkt[off + 2] << 8) | pkt[off + 3];
            state = ST_ACCEPT;
        }
        printf("next state %d, offset now %d\\n", state, off);
    }
    printf("header vector: vid=%d etype=0x%04x ttl=%d proto=%d dport=%d\\n", vid, etype, ttl, proto, dport);

    int action = 0;                         // default action: forward normally
    for (int i = 0; i < 3; i++)
        if (ma_key[i] == dport) action = ma_action[i];
    printf("match-action on dport %d -> action %d\\n", dport, action);
    return 0;
}
`, note: 'A parser state machine over a byte array (a model of the hardware). Step through the loop: each iteration is one parser state, and off moves past each header. The last lines are a one-entry-per-port exact match-action table.' },
    internals: [
      "**Parse.** Hardware parsers are usually a **TCAM-driven state machine**. The current state plus a few bytes at the current offset form a lookup key. The matching entry says which fields to extract, how far to advance and which state is next. Several bytes are processed per clock. The parser has limits: a maximum depth (how far into the packet it can look), a maximum number of headers, and only the header types it was built or programmed for.",
      "**Variable lengths.** IPv4's header is IHL × 4 bytes (20 to 60), so the parser must read IHL before it knows where TCP starts. Tunnels (VXLAN, GRE, MPLS) add headers, and IPv6 extension headers can be chained. A packet the parser cannot fully understand is forwarded using what was parsed, sent to the CPU, or dropped; which one depends on the chip and its configuration.",
      "**Match.** Match kinds map to memories: **exact** match uses hash tables in SRAM, **LPM** uses special algorithmic structures or TCAM, **ternary** uses TCAM. The next lesson looks at these memories. An entry's action data (port number, new MAC, next-hop index) sits in SRAM next to the match memory, addressed by the index of the matching entry.",
      "**Deparse.** After egress processing, the **deparser** writes the valid headers from the header vector back in order, in front of the unchanged payload. It adds a VLAN tag if egress set one and removes it if not. Checksums such as the IPv4 header checksum are updated on the way.",
    ],
    experiments: [
      'In the program, change byte 13 (pkt[13]) from 0x00 to 0x06 so the first EtherType becomes 0x8106. Which states run now, and what are vid and dport?',
      'Change the TCP destination port bytes to 0x00,0x16 (22). Which match-action entry is hit?',
      'In the simulator, change the VLAN tag field to empty (untagged) and re-inject. How do the byte offsets of the IPv4 header change?',
    ],
    debug: {
      brief: 'A trap rule for BGP (TCP port 179) works for most packets but misses packets that carry the IPv4 Router Alert option. Step it.',
      code: `#include <stdio.h>
#include <stdint.h>

// An IPv4 packet WITH 4 bytes of options (IHL = 6), then TCP ports 49152 -> 179.
uint8_t ip[28] = {
    0x46,0x00,0x00,0x30, 0x00,0x00,0x40,0x00, 0x40,0x06,0x00,0x00,
    0x0a,0x00,0x14,0xfe, 0x0a,0x00,0x14,0x01,
    0x94,0x04,0x00,0x00,                    // option: Router Alert
    0xc0,0x00, 0x00,0xb3                    // TCP source and destination ports
};

int main(void) {
    int l4 = 20;                            // "the IPv4 header is 20 bytes"
    int dport = (ip[l4 + 2] << 8) | ip[l4 + 3];
    printf("IHL field: %d words, dport read as %d\\n", ip[0] & 0x0f, dport);
    printf("BGP trap %s\\n", dport == 179 ? "matches" : "does not match");
    return 0;
}
`,
      hint: 'Where does the TCP header start when the IPv4 header has options?',
      rootCause: 'The code assumes the IPv4 header is always 20 bytes. This packet has IHL = 6 (24 bytes), so bytes 22–23 are the end of the option, not the TCP destination port, and the port reads as 0.',
      fix: 'Compute the offset from the packet: int l4 = (ip[0] & 0x0f) * 4; then read dport at l4 + 2. Hardware parsers do the same, using IHL to choose how far to advance.',
    },
    quiz: [
      { q: 'An Ethernet frame has EtherType 0x8100. What does the parser do next?', options: ['Parse a 4-byte VLAN tag, then read the real EtherType', 'Parse an IPv4 header', 'Parse an ARP header', 'Stop: 0x8100 is invalid'], answer: 0, explain: '0x8100 is the 802.1Q TPID: a 2-byte TCI follows, then the inner EtherType.' },
      { q: 'An IPv4 header starts with byte 0x45. Where does the TCP header start, counted from the start of the IPv4 header?', options: ['At byte 20', 'At byte 5', 'At byte 4', 'At byte 45'], answer: 0, explain: 'IHL is the low nibble, 5 words × 4 = 20 bytes.' },
      { q: 'A table has no entry for the key. What runs?', options: ['The table\'s default action', 'Nothing: the packet is always dropped', 'The first entry', 'The CPU computes a new entry before continuing'], answer: 0, explain: 'Every table has a default (miss) action, which may be "do nothing", drop or send to CPU.' },
      { q: 'Which match kind fits a MAC address table?', options: ['Exact', 'Ternary', 'Longest prefix', 'Range'], answer: 0, explain: 'A MAC address either equals the key or it does not: exact match, usually a hash table in SRAM.' },
    ],
    practical: { task: 'An IPv4 header has IHL = 7. How many bytes long is it?', accept: ['28', '28 bytes'], hint: 'IHL counts 32-bit words.', explain: '7 × 4 = 28 bytes: 20 bytes of fixed header plus 8 bytes of options.' },
    revisitedIn: ['m15-tables', 'm15-lab'],
  }),

  // ------------------------------------------------------------------ 6
  L({
    id: 'm15-tables', title: 'SRAM and TCAM lookup tables',
    summary: 'Exact-match tables live in SRAM and use hashing. Ternary tables live in TCAM: value, mask, priority, and every row compared at once. Switches need both.',
    prerequisites: ['m15-parser', 'm7-hash'],
    intro: [
      "Every match-action table lives in on-chip memory, and switch chips use two kinds. **SRAM** (static RAM) is ordinary fast memory: give it an address, it returns the word stored there. To find a key such as (VLAN, MAC) in SRAM, the chip **hashes** the key into an address and compares the stored key with the wanted one. That is an **exact-match** table: the hash tables of Module 7, built in hardware. Two keys can hash to the same place, a **hash collision**, and the hardware must handle it.",
      "Exact match cannot say \"any destination starting with 10.0.20\" or \"TCP to port 23 from anywhere\". For that the chip uses **TCAM**, ternary content-addressable memory. Each row stores a **value / mask** pair. A mask bit of 1 means \"compare this bit\"; a 0 means **don't care (x)**. Give the TCAM a key and every row compares itself to it **at the same time**. The result is the list of matching rows.",
      "Several rows can match. A **priority encoder** picks **the lowest-numbered matching row**, so software stores entries in priority order: the most specific or most important rule first. The winning row number is then an address into SRAM, where the **action data** sits: the action and its parameters. ACLs, traps, parser rules and often routes use TCAM.",
      "TCAM is powerful and expensive. Each bit needs more transistors than an SRAM bit (commonly cited as 16 vs 6), and every search activates every row. So it costs far more power and area per entry. That is why chips carry a lot of SRAM and comparatively little TCAM, and why entries that can use exact match do. In the lab you write ternary patterns and watch the comparison and the priority encoder.",
    ],
    terms: [
      { term: 'SRAM', meaning: 'Static random-access memory: fast on-chip memory read by address. Holds hash tables, counters and action data.' },
      { term: 'Exact match', meaning: 'The stored key must equal the search key in every bit. Implemented with hashing in SRAM.' },
      { term: 'TCAM', meaning: 'Ternary content-addressable memory: searched by content; every row compares to the key in parallel; bits can be 0, 1 or don\'t care.' },
      { term: 'Value / mask', meaning: 'The two words of a ternary entry. Key matches if (key & mask) == (value & mask).' },
      { term: "Don't care (x)", meaning: 'A bit whose mask bit is 0: it matches both 0 and 1.' },
      { term: 'Priority encoder', meaning: 'Circuit that outputs the index of the first (lowest-numbered) active match line.' },
      { term: 'Action data', meaning: 'The parameters of an entry\'s action (port, MAC, next-hop index), stored in SRAM at the address given by the match.' },
      { term: 'Hash collision', meaning: 'Two keys hashing to the same location; hardware tables handle it with several ways per bucket or small overflow TCAMs.' },
    ],
    lab: { id: 'm15-tcam', caption: 'Flip bits of the key and edit the patterns. Each step compares the key with one TCAM row (in hardware all rows compare in the same cycle). Red ✕ marks a cared-about bit that differs. The last step shows the priority encoder choosing the lowest matching row. The last column shows how many exact-match entries one ternary row replaces.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// Two kinds of lookup table, modelled in software.
// 1) Exact match (SRAM + hash): the key must be equal in every bit.
// 2) Ternary match (TCAM): each entry has a value, a mask (1 = compare this bit) and a priority.
#define BUCKETS 8

uint32_t ex_key[BUCKETS];
int ex_val[BUCKETS], ex_used[BUCKETS];

int hash(uint32_t k) { return (k * 2654435761u) >> 29; }   // top 3 bits -> 0..7

void ex_insert(uint32_t k, int v) {
    int b = hash(k);
    while (ex_used[b]) b = (b + 1) % BUCKETS;               // linear probing on collision
    ex_key[b] = k; ex_val[b] = v; ex_used[b] = 1;
}

int ex_lookup(uint32_t k) {
    for (int b = hash(k), n = 0; n < BUCKETS && ex_used[b]; b = (b + 1) % BUCKETS, n++)
        if (ex_key[b] == k) return ex_val[b];
    return -1;
}

#define T_ENTRIES 3
uint8_t t_value[T_ENTRIES] = {0xA0, 0xAC, 0x80};   // 1010xxxx, 10101100, 1xxxxxxx
uint8_t t_mask[T_ENTRIES]  = {0xF0, 0xFF, 0x80};
int t_prio[T_ENTRIES]      = {10, 30, 5};

int tcam_lookup(uint8_t key) {
    int best = -1;
    for (int i = 0; i < T_ENTRIES; i++)              // hardware compares all rows at once
        if ((key & t_mask[i]) == (t_value[i] & t_mask[i]))
            if (best < 0 || t_prio[i] > t_prio[best]) best = i;
    return best;
}

int main(void) {
    ex_insert(0x0a000a0c, 2);
    ex_insert(0x0a00140d, 3);
    printf("exact 10.0.10.12 -> %d\\n", ex_lookup(0x0a000a0c));
    printf("exact 10.0.10.13 -> %d (miss)\\n", ex_lookup(0x0a000a0d));

    uint8_t keys[3] = {0xAC, 0xA1, 0x81};
    for (int i = 0; i < 3; i++)
        printf("tcam key 0x%02x -> entry %d\\n", keys[i], tcam_lookup(keys[i]));
    return 0;
}
`, note: 'Both lookups as software models. The exact-match table hashes the 32-bit key into one of 8 buckets and probes. The TCAM loop checks every entry and keeps the highest priority; in hardware the comparisons are simultaneous and order replaces the prio array.' },
    internals: [
      "**Compare.** A TCAM cell stores two bits (value and mask, or an encoding of 0/1/x) plus comparison transistors. All cells in a row share a **match line** that stays charged only if every cell agrees. A search precharges all match lines and lets the mismatching ones discharge. That parallel discharge is why search takes one cycle, and why it costs power in proportion to the table size.",
      "**Update.** Priority by position makes updates costly. Inserting a high-priority entry into a full region may mean moving other entries down, one write each, while the table stays correct for traffic in the meantime. SDKs keep free gaps between priority groups to make this cheap. SAI and SONiC expose a numeric priority (higher number = higher priority for SONiC ACL rules) and leave the placement to the vendor software.",
      "**Hash.** Hardware exact-match tables usually have several **ways** per bucket (a bucket holds 2, 4 or more entries) and often use more than one hash function (cuckoo-style), so a new key has several candidate places. A table can still fail an insert before it is 100% full; datasheets quote capacities that assume typical key distributions. Tables for MAC addresses, host routes (/32) and neighbors are usually exact match.",
      "**LPM.** Longest prefix match for routes can be done in TCAM (prefixes sorted by length, longest first, so the priority encoder returns the longest match) or algorithmically in SRAM (tries, or one hash table per prefix length). Many chips combine both. Table space is shared: chips often offer a **profile** that trades, for example, more routes for fewer ACL entries. Exact numbers vary by chip and are listed in vendor datasheets.",
    ],
    experiments: [
      'In the lab, set the key to 10101100. Rows with prio 30, 10, 5 and 0 all match. Change the prio of 10101100 to 1 and step again: which row wins now, and why?',
      'Write a pattern that matches only even keys. How many exact-match entries would replace it?',
      'In the program, add a fourth TCAM entry value 0x00, mask 0x00, prio 0, and look up key 0x01. What is the default-entry idea for?',
    ],
    debug: {
      brief: 'A TCAM entry meant to match every key 1010xxxx never matches anything, not even 0xAC, the sample key its value was copied from. Step it.',
      code: `#include <stdio.h>
#include <stdint.h>

// TCAM entry meant to match every key 1010xxxx. The value was written as 0xAC
// (copied from a sample key) and the mask as 0xF0.
uint8_t value = 0xAC, mask = 0xF0;

int main(void) {
    uint8_t keys[3] = {0xA0, 0xAC, 0xA5};
    for (int i = 0; i < 3; i++) {
        int hit = (keys[i] & mask) == value;
        printf("key 0x%02x: %s\\n", keys[i], hit ? "match" : "no match");
    }
    return 0;
}
`,
      hint: 'Compare (key & mask) with what, exactly?',
      rootCause: 'The comparison masks the key but not the value: (0xAC & 0xF0) = 0xA0, which is never equal to 0xAC. The low bits of value are don\'t-care bits, but they were still compared.',
      fix: 'Mask both sides: (key & mask) == (value & mask). Hardware and SDKs also normalise entries by clearing value bits where the mask is 0.',
    },
    quiz: [
      { q: 'TCAM entry value 1100xxxx. Which key matches?', options: ['11001111', '11011111', '10001111', '01001111'], answer: 0, explain: 'The top four bits must be 1100; the low four are don\'t care.' },
      { q: 'Rows 2, 5 and 7 of a TCAM match the key. Which result does the TCAM return?', options: ['Row 2', 'Row 7', 'All three, and the CPU picks', 'Row 5, the middle'], answer: 0, explain: 'The priority encoder returns the lowest matching index; software placed the highest-priority entry there.' },
      { q: 'Why are MAC tables usually SRAM hash tables rather than TCAM?', options: ['MAC lookups are exact, and SRAM is much cheaper per entry in area and power', 'TCAM cannot store 48-bit keys', 'SRAM is searched in parallel', 'Hashing gives priorities'], answer: 0, explain: 'No wildcards are needed, so exact match in SRAM gives far more entries for the same silicon.' },
      { q: 'How many exact entries does the ternary pattern 1x0x1xxx stand for?', options: ['16', '4', '8', '32'], answer: 0, explain: 'Four don\'t-care bits: 2⁴ = 16 combinations.' },
    ],
    practical: { task: 'Write the 8-bit ternary pattern (0, 1, x) that matches exactly the keys whose top bit is 0.', accept: ['0xxxxxxx'], hint: 'Only bit 7 is compared.', explain: 'Mask 0x80, value 0x00: 0xxxxxxx.' },
    revisitedIn: ['m15-acl', 'm15-l3'],
  }),

  // ------------------------------------------------------------------ 7
  L({
    id: 'm15-fdb', title: 'MAC learning and FDB',
    summary: 'A switch learns which port each MAC address is behind, looks up destinations in the FDB (exact match on VLAN + MAC), floods unknown unicast, and ages old entries out.',
    prerequisites: ['m15-tables', 'm7-hash-probe'],
    intro: [
      "An Ethernet switch delivers a frame to the port where its destination MAC lives. It finds that port with no configuration, by **learning**. Each arriving frame tells it: \"source MAC S, in VLAN V, is behind port P\". These facts form the **FDB** (forwarding database), also called the MAC table.",
      "To forward, the switch looks up (VLAN, destination MAC) in the FDB. A **hit** gives the output port. A miss is an **unknown unicast**: the switch has not heard from that MAC yet. So it must **flood** the frame to every port in the VLAN except the one it came in on. The destination's reply teaches the switch where it is, and later frames go to one port only. Broadcast (ff:ff:ff:ff:ff:ff) and most multicast frames are flooded too.",
      "The key includes the VLAN because each VLAN is a separate broadcast domain: the same MAC can legitimately exist in two VLANs on different ports. Dynamic entries are learned and removed by **aging**: after the aging time without traffic (300 seconds by the IEEE 802.1D default; operators may change it), the entry goes. A **static entry** is configured and is never aged or moved. When a known MAC shows up on a different port, its dynamic entry is updated: a **station move**.",
      "In the ASIC the FDB is an exact-match hash table in SRAM, where each bucket holds a few entries, one per **way**. Learning usually happens in hardware at line rate, and the chip also notifies the CPU so software (SONiC's FDB tables, the Linux bridge view) knows. In the lab, inject the unknown-unicast packet, then send the reply from the destination and watch the flood turn into a single forward.",
    ],
    terms: [
      { term: 'FDB', meaning: 'Forwarding database: (VLAN, MAC) → port. The table an L2 switch forwards with.' },
      { term: 'Learning', meaning: 'Adding or updating an FDB entry from the source MAC and input port of a received frame.' },
      { term: 'Unknown unicast', meaning: 'A frame to a single MAC that is not in the FDB. It is flooded.' },
      { term: 'Flood', meaning: 'Send a copy to every port of the VLAN except the input port.' },
      { term: 'Aging', meaning: 'Removing a dynamic entry that has seen no traffic for the aging time.' },
      { term: 'Station move', meaning: 'A known MAC appears on a different port; the entry is updated to the new port.' },
      { term: 'Static entry', meaning: 'A configured FDB entry that does not age or move.' },
      { term: 'Way', meaning: 'One slot in a hash bucket that can hold several entries.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'l2-unknown' }, caption: 'Step the unknown-unicast packet: the L2 FDB stage learns h1 on p1 (+) and floods because h4 is unknown. Then set in port p4, VLAN tag 10, src MAC 02:00:00:00:00:04, dst MAC 02:00:00:00:00:01 and inject again: h4 is learned on p4 and the reply goes only to p1.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// Model of a switch FDB: exact match on (VLAN, MAC) -> port, with learning and aging.
// Hash buckets with 2 "ways" each, as many hardware hash tables do (sizes here are tiny examples).
#define BUCKETS 4
#define WAYS 2
#define AGE_LIMIT 3            // ticks without traffic before an entry is removed

uint64_t f_mac[BUCKETS][WAYS];
int f_vid[BUCKETS][WAYS], f_port[BUCKETS][WAYS], f_age[BUCKETS][WAYS], f_used[BUCKETS][WAYS];

int bucket(int vid, uint64_t mac) { return (int)((mac ^ (uint64_t)vid) % BUCKETS); }

int lookup(int vid, uint64_t mac) {
    int b = bucket(vid, mac);
    for (int w = 0; w < WAYS; w++)
        if (f_used[b][w] && f_vid[b][w] == vid && f_mac[b][w] == mac) return w;
    return -1;
}

void learn(int vid, uint64_t mac, int port) {
    int b = bucket(vid, mac), w = lookup(vid, mac);
    if (w >= 0) {                           // known: refresh, and move if the port changed
        if (f_port[b][w] != port) printf("  move %012llx to port %d\\n", (unsigned long long)mac, port);
        f_port[b][w] = port; f_age[b][w] = 0;
        return;
    }
    for (w = 0; w < WAYS; w++)
        if (!f_used[b][w]) {
            f_used[b][w] = 1; f_vid[b][w] = vid; f_mac[b][w] = mac; f_port[b][w] = port; f_age[b][w] = 0;
            printf("  learn vlan %d %012llx on port %d (bucket %d way %d)\\n", vid, (unsigned long long)mac, port, b, w);
            return;
        }
    printf("  bucket %d full: cannot learn %012llx\\n", b, (unsigned long long)mac);
}

void frame(int in_port, int vid, uint64_t src, uint64_t dst) {
    printf("frame vlan %d %012llx -> %012llx on port %d\\n", vid, (unsigned long long)src, (unsigned long long)dst, in_port);
    learn(vid, src, in_port);
    int w = lookup(vid, dst);
    if (w < 0) printf("  dst unknown: flood VLAN %d\\n", vid);
    else printf("  dst known: forward to port %d\\n", f_port[bucket(vid, dst)][w]);
}

void age_tick(void) {
    for (int b = 0; b < BUCKETS; b++)
        for (int w = 0; w < WAYS; w++)
            if (f_used[b][w] && ++f_age[b][w] > AGE_LIMIT) {
                f_used[b][w] = 0;
                printf("  aged out %012llx\\n", (unsigned long long)f_mac[b][w]);
            }
}

int main(void) {
    uint64_t A = 0x020000000001ULL, B = 0x020000000002ULL;
    frame(1, 10, A, B);        // B unknown: flood, learn A
    frame(2, 10, B, A);        // A known now, learn B
    frame(1, 10, A, B);        // both known
    frame(3, 10, A, B);        // A moved to port 3
    for (int t = 0; t < 4; t++) age_tick();
    frame(2, 10, B, A);        // A aged out: flood again
    return 0;
}
`, note: 'A model of a hardware FDB: 4 buckets × 2 ways, learning on every frame, station move, and aging by ticks. Watch the f_* arrays as entries are learned, moved and aged out.' },
    internals: [
      "**Two lookups.** Hardware learning means the ingress pipeline does two FDB lookups per frame: the source (to learn or refresh) and the destination (to forward). For a new source, the chip either inserts it directly or puts a **learn event** in a FIFO that software drains; vendor chips and modes differ. SAI reports learned, aged and moved entries to software with an FDB event notification.",
      "**Age.** Each entry has a hit bit or a small age counter. Lookups set it, a background sweep clears or decrements it, and entries unused for the aging time are removed. In the program the sweep is age_tick.",
      "**Full bucket.** When all ways of a bucket are full, a new MAC cannot be learned, and frames to it are flooded for ever. That is why FDB capacity and hash quality matter. An attacker sending frames from millions of random source MACs (a MAC flooding attack) can turn a switch into a hub. Port security features limit how many MACs a port may learn.",
      "**Loops.** Flooding must be stopped on loops: two switches connected twice will flood the same broadcast round and round. Spanning Tree Protocol (STP) and its variants block redundant links; data centers more often avoid L2 loops entirely by routing between racks. A station move that flaps rapidly between two ports is a classic sign of a loop.",
    ],
    experiments: [
      'In the program, add a third MAC C = 0x020000000005 and send a frame from it. Which bucket does it go to? Add more MACs until a bucket is full.',
      'Change AGE_LIMIT to 10. Does the last frame still flood?',
      'In the simulator, press "Clear learned MACs" between injections. What changes in the FDB table shown at the L2 stage?',
    ],
    debug: {
      brief: 'A router uses the same MAC address in VLAN 10 (behind port 1) and VLAN 20 (behind port 3). Traffic in VLAN 10 is sent to port 3. Step it.',
      code: `#include <stdio.h>
#include <stdint.h>

// FDB keyed by MAC only. A router (or a virtual machine host) uses the SAME MAC
// in VLAN 10 on port 1 and in VLAN 20 on port 3.
uint64_t f_mac[8];
int f_port[8], f_used[8];

int slot(uint64_t mac) { return (int)(mac % 8); }

void learn(int vid, uint64_t mac, int port) {
    (void)vid;
    int s = slot(mac);
    f_mac[s] = mac; f_port[s] = port; f_used[s] = 1;
}

int lookup(int vid, uint64_t mac) {
    (void)vid;
    int s = slot(mac);
    return f_used[s] && f_mac[s] == mac ? f_port[s] : -1;
}

int main(void) {
    uint64_t r = 0x0200000000feULL;
    learn(10, r, 1);
    learn(20, r, 3);
    printf("VLAN 10 frame to the router goes to port %d\\n", lookup(10, r));
    printf("VLAN 20 frame to the router goes to port %d\\n", lookup(20, r));
    return 0;
}
`,
      hint: 'What is the key of this FDB?',
      rootCause: 'The table is keyed by MAC alone, so the VLAN 20 entry overwrites the VLAN 10 one. Both lookups return port 3. In a VLAN-aware switch each VLAN has its own MAC space.',
      fix: 'Use (VLAN, MAC) as the key: include vid in the hash and in the comparison (f_vid[s] == vid && f_mac[s] == mac).',
    },
    quiz: [
      { q: 'A frame arrives on port 2 from MAC A to MAC B, and B is not in the FDB. What happens?', options: ['A is learned on port 2 and the frame is flooded in the VLAN except port 2', 'The frame is dropped', 'B is learned on port 2', 'The frame is sent to the CPU to find B'], answer: 0, explain: 'Learn the source, flood the unknown destination.' },
      { q: 'MAC A was learned on port 1. A frame from A now arrives on port 5. What does the switch do with the entry?', options: ['Moves it to port 5 (station move), unless it is static', 'Keeps port 1 and drops the frame', 'Creates a second entry for port 5', 'Deletes it'], answer: 0, explain: 'The newest information wins for dynamic entries.' },
      { q: 'Which key is used for an FDB lookup?', options: ['VLAN and MAC address', 'MAC address only', 'IP address', 'Port number'], answer: 0, explain: 'The same MAC may exist in different VLANs.' },
    ],
    practical: { task: 'What is the default FDB aging time recommended by IEEE 802.1D, in seconds?', accept: ['300', '300 s', '300 seconds'], hint: 'Five minutes.', explain: '802.1D recommends 300 s; switches let you change it.' },
    revisitedIn: ['m15-vlan', 'm15-lab'],
  }),

  // ------------------------------------------------------------------ 8
  L({
    id: 'm15-vlan', title: 'VLAN membership and tagging',
    summary: 'A switch puts each frame in a VLAN (from its tag or the PVID), drops it if the input port is not a member, and adds or removes 802.1Q tags on the way out.',
    prerequisites: ['m15-fdb', 'm1-ethertype'],
    intro: [
      "A **VLAN** (virtual LAN) splits one switch into separate broadcast domains. Hosts in VLAN 10 and VLAN 20 can share a switch, but frames are bridged only within a VLAN; getting from one to the other needs routing. Each VLAN has a 12-bit **VLAN ID** (VID). 0 and 4095 are reserved, so 1–4094 are usable.",
      "A frame can carry its VLAN in an **802.1Q tag**: 4 bytes inserted after the source MAC, made of the TPID 0x8100 and the **TCI** (3-bit priority **PCP**, 1-bit DEI, 12-bit VID). A port whose frames normally carry a tag is a **tagged** member; it usually faces another switch and carries many VLANs. A port facing a normal host, which sends frames without tags, is an **untagged** member. Its frames belong to the port's native VLAN, the **PVID**. So each port is a **tagged / untagged member** of a VLAN; the informal names are **trunk / access port**.",
      "On ingress the switch picks the frame's VLAN: **the tag's VID if tagged, else the PVID**. **Ingress filtering** then checks that the port is a member of that VLAN; if not, the frame is dropped. On egress, each output port follows the VLAN's membership: an untagged member gets the frame without a tag, a tagged member gets it with a tag carrying the VID.",
      "In the simulator's example, VLAN 10 has p1 and p2 untagged and p4 tagged; VLAN 20 has p3 untagged and p4 tagged. p4 is a trunk to another switch. Inject \"Wrong VLAN tag (filtered)\": a frame tagged VLAN 20 arrives on p1, which is not in VLAN 20, and is dropped at the second box.",
    ],
    terms: [
      { term: 'VLAN', meaning: 'Virtual LAN: a separate broadcast domain on shared switches, identified by a VLAN ID.' },
      { term: 'VID', meaning: 'VLAN identifier, 12 bits: 1–4094 usable (0 = priority tag only, 4095 reserved).' },
      { term: '802.1Q tag', meaning: '4 bytes after the source MAC: TPID 0x8100 + TCI.' },
      { term: 'TCI', meaning: 'Tag control information: PCP (3 bits) | DEI (1 bit) | VID (12 bits).' },
      { term: 'PCP', meaning: 'Priority code point: 3-bit class of service in the tag, used for queuing.' },
      { term: 'Tagged / untagged member', meaning: 'Whether frames of this VLAN leave the port with or without an 802.1Q tag.' },
      { term: 'PVID', meaning: 'Port VLAN ID: the VLAN given to untagged frames arriving on the port.' },
      { term: 'Ingress filtering', meaning: 'Dropping frames whose VLAN the input port is not a member of.' },
      { term: 'Trunk / access port', meaning: 'Informal names: a trunk carries several VLANs tagged; an access port carries one VLAN untagged.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'vlan-drop' }, caption: 'The filtered frame first. Then pick "Tagged frame on the trunk" (VID 20 on p4, delivered untagged on p3) and "Unknown unicast (flood)" (one copy untagged on p2, one tagged on p4). Edit the VLAN lines in the configuration, for example make p2 a tagged member, and compare.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// Model of VLAN membership as bitmaps, the way switch chips commonly store it:
// one bit per port for "member" and one for "send untagged".
#define NPORTS 4
#define MAX_VID 64             // model; a real VLAN table is typically indexed by the 12-bit VID
uint32_t member[MAX_VID], untagged[MAX_VID];
int pvid[NPORTS + 1];

void vlan_add(int vid, int port, int tagged) {
    member[vid] |= 1u << port;
    if (!tagged) { untagged[vid] |= 1u << port; pvid[port] = vid; }
}

// returns the VLAN the frame belongs to, or -1 if the ingress filter drops it
int ingress_vlan(int port, int tag_vid) {
    int vid = tag_vid > 0 ? tag_vid : pvid[port];     // no tag (or VID 0): use the PVID
    if (vid <= 0 || vid >= MAX_VID || !(member[vid] & (1u << port))) return -1;
    return vid;
}

void egress(int vid, int in_port) {
    for (int p = 1; p <= NPORTS; p++) {
        if (p == in_port || !(member[vid] & (1u << p))) continue;
        if (untagged[vid] & (1u << p)) printf("  port %d: untagged\\n", p);
        else printf("  port %d: tagged, VID %d\\n", p, vid);
    }
}

int main(void) {
    vlan_add(10, 1, 0); vlan_add(10, 2, 0); vlan_add(10, 4, 1);
    vlan_add(20, 3, 0); vlan_add(20, 4, 1);

    uint16_t tci = 0x6014;                            // PCP 3, DEI 0, VID 20
    printf("TCI 0x%04x: PCP %d DEI %d VID %d\\n", tci, tci >> 13, (tci >> 12) & 1, tci & 0x0fff);

    int tests[4][2] = {{1, 0}, {4, 20}, {1, 20}, {4, 30}};  // {in port, tag VID (0 = untagged)}
    for (int i = 0; i < 4; i++) {
        int vid = ingress_vlan(tests[i][0], tests[i][1]);
        printf("in port %d tag %d -> ", tests[i][0], tests[i][1]);
        if (vid < 0) { printf("dropped by ingress filter\\n"); continue; }
        printf("VLAN %d, flood:\\n", vid);
        egress(vid, tests[i][0]);
    }
    return 0;
}
`, note: 'A model of membership bitmaps: one bit per port for "member" and one for "untagged". Watch member[vid] and untagged[vid] as VLANs are created, then follow the four test frames through ingress_vlan and egress.' },
    internals: [
      "**VLAN table.** Hardware commonly keeps a **VLAN table** indexed directly by the 12-bit VID. Each row holds a port bitmap for membership, another for untagged egress, and per-VLAN settings (learning on/off, flood control, which router interface, if any). Indexed by VID, it needs no hashing: one direct SRAM read.",
      "**Tag and untag.** The deparser adds and removes tags in egress, based on the egress port's membership. Inside, the pipeline always knows the VLAN, from the tag or the PVID. So a frame that arrives untagged and leaves on a trunk gains a tag, and one that arrives tagged and leaves on an access port loses it.",
      "**Special tags.** VID 0 is a **priority tag**: a tag that carries only PCP. The frame is treated as untagged (it gets the PVID) but keeps its priority. Some setups also use **QinQ** (802.1ad): a second, outer tag with TPID 0x88A8, so a provider can carry customers' VLANs inside its own.",
      "**SAI.** In SAI, a VLAN is an object created with its ID, and each membership is a **VLAN member** object: SAI_VLAN_MEMBER_ATTR_VLAN_ID, SAI_VLAN_MEMBER_ATTR_BRIDGE_PORT_ID and SAI_VLAN_MEMBER_ATTR_VLAN_TAGGING_MODE (SAI_VLAN_TAGGING_MODE_TAGGED or SAI_VLAN_TAGGING_MODE_UNTAGGED). The PVID is a port attribute, SAI_PORT_ATTR_PORT_VLAN_ID. Module 16 traces how a SONiC `config vlan member add` command becomes these objects.",
    ],
    experiments: [
      'In the program, decode TCI 0xa064 by hand, then change tci and check your answer.',
      'Add vlan_add(20, 1, 1) (p1 tagged in VLAN 20) and rerun: what happens to the third test frame now?',
      'In the simulator, set the VLAN tag field to 0 (a priority tag) on a frame from p1 and inject. Which VLAN does it get?',
    ],
    debug: {
      brief: 'A switch reads VLAN 300 from the wire as VLAN 44. Step the tag decoding.',
      code: `#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint8_t tag[2] = {0x01, 0x2c};                 // TCI on the wire: PCP 0, DEI 0, VID 300
    uint16_t tci = (tag[0] << 8) | tag[1];
    int vid = tci & 0xff;                          // extract the VLAN ID
    printf("TCI 0x%04x -> VLAN %d\\n", tci, vid);
    return 0;
}
`,
      hint: 'How many bits wide is the VID, and how many bits does 0xff keep?',
      rootCause: 'The VID is 12 bits, but tci & 0xff keeps only 8: 300 = 0x12c, and 0x12c & 0xff = 0x2c = 44. VLANs 1–255 would look fine, which is why such bugs survive simple tests.',
      fix: 'Use tci & 0x0fff. PCP is (tci >> 13) & 7 and DEI is (tci >> 12) & 1.',
    },
    quiz: [
      { q: 'An untagged frame arrives on a port whose PVID is 10. Which VLAN does it belong to?', options: ['10', 'None: it is dropped', '1', '0'], answer: 0, explain: 'Untagged frames get the port\'s PVID.' },
      { q: 'A frame of VLAN 20 leaves through a port that is an untagged member of VLAN 20. How does it leave?', options: ['Without a tag', 'With a tag, VID 20', 'With a tag, VID 0', 'It is not sent'], answer: 0, explain: 'Untagged membership means the tag is removed on that port.' },
      { q: 'TCI = 0x6014. What are PCP and VID?', options: ['PCP 3, VID 20', 'PCP 6, VID 20', 'PCP 3, VID 14', 'PCP 0, VID 6014'], answer: 0, explain: '0x6014 = 0110 0000 0001 0100: top 3 bits 011 = 3, DEI 0, low 12 bits 0x014 = 20.' },
      { q: 'A frame tagged VLAN 30 arrives on a port that is not a member of VLAN 30. With ingress filtering on, what happens?', options: ['It is dropped', 'It is flooded in VLAN 30', 'It gets the PVID', 'The tag is removed and it is bridged'], answer: 0, explain: 'Ingress filtering drops frames for VLANs the port is not in.' },
    ],
    practical: { task: 'What TPID value (in hex) marks an 802.1Q VLAN tag?', accept: ['0x8100', '8100'], hint: 'It sits where the EtherType would be.', explain: '0x8100 tells the parser a 4-byte VLAN tag follows.' },
    revisitedIn: ['m15-lab'],
  }),

  // ------------------------------------------------------------------ 9
  L({
    id: 'm15-l3', title: 'L3 route and next-hop tables',
    summary: 'How a switch routes: router MAC check, longest prefix match, next hops and ECMP groups, neighbor (ARP) entries, and finally the MAC/TTL rewrite.',
    prerequisites: ['m15-vlan', 'm7-trie'],
    intro: [
      "Between VLANs or subnets, a switch acts as a **router**. A host sends a packet for another subnet to its default gateway, so the frame's destination MAC is the switch's own **router MAC**. That is how the pipeline knows to route rather than bridge. The **router MAC check** (SAI calls these \"my MAC\" entries) matches the destination MAC and the VLAN's **router interface (RIF)**.",
      "The routing table maps **prefixes** to actions. A prefix /len fixes the first len bits: 10.0.20.0/24 means the first 24 bits are 10.0.20. A destination may match several prefixes, and **the most specific wins**: **longest prefix match** (LPM). 192.168.1.5 matches 0.0.0.0/0, 192.168.0.0/16 and 192.168.1.0/24, and uses the /24. Routes come from the control plane: connected subnets of the switch's interfaces, static routes, and protocols such as BGP.",
      "A route points to one of four things. A **next hop**: the IP address of a neighbor router, plus the interface to reach it. A next-hop group for **ECMP**: several equal-cost next hops, where a hash of the packet's flow fields picks one, so each flow stays on one path. The CPU, for the switch's own addresses (**IP2ME**). Or drop: a **blackhole route**. For a directly connected subnet, the next hop is the destination host itself.",
      "Last, the next hop's MAC comes from the **neighbor table**, filled by ARP for IPv4 and Neighbor Discovery for IPv6. Egress then rewrites the frame: destination MAC = next hop's MAC, source MAC = router MAC, TTL − 1, checksum updated. No neighbor entry yet? The packet is trapped to the CPU, whose kernel sends an ARP request; once it is answered, the neighbor is programmed. In the lab, try the default route, blackhole and neighbor-miss presets.",
    ],
    terms: [
      { term: 'Router MAC', meaning: 'The switch\'s own MAC address on its routed interfaces. Frames sent to it are routed.' },
      { term: 'Router interface (RIF)', meaning: 'An L3 interface: a port, or a VLAN (an SVI, like Vlan10), with an IP address.' },
      { term: 'Prefix /len', meaning: 'An address block: the first len bits are fixed. /32 is one host, /0 matches everything (default route).' },
      { term: 'LPM', meaning: 'Longest prefix match: among matching routes, choose the one with the longest prefix.' },
      { term: 'Next hop', meaning: 'The neighbor the packet is handed to: its IP, plus the router interface to reach it.' },
      { term: 'ECMP', meaning: 'Equal-cost multi-path: a route with several next hops; a flow hash picks one per flow.' },
      { term: 'Neighbor table', meaning: 'IP → MAC for directly connected hosts and routers, learned by ARP / IPv6 ND.' },
      { term: 'IP2ME', meaning: 'Traffic addressed to the switch itself; its /32 routes point to the CPU.' },
      { term: 'Blackhole route', meaning: 'A route whose action is drop.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'default' }, caption: 'A routed packet to 8.8.8.8. At the L3 LPM step, the route table highlights the match (only /0 covers it); at Next hop, the neighbor 10.0.20.254 and its port p4 are found; egress adds tag 20 because p4 is a tagged member. Try the "Blackhole route", "Neighbor miss" and "TTL 1" presets too.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// Model of the L3 tables: routes (prefix/length) -> next hop or next-hop group (ECMP),
// next hop -> neighbor MAC and port. The lookup is a longest prefix match (LPM).

uint32_t r_prefix[5] = {0x00000000, 0x0a001400, 0xc0a80000, 0xc0a80100, 0x0a001401};
int      r_len[5]    = {0,          24,         16,         24,         32};
int      r_nh[5]     = {100,        1,          2,          1,          -1};   // -1 = to CPU, 100 = ECMP group

// next-hop table: neighbor MAC (last byte) and egress port
int nh_mac[3]  = {0, 0x03, 0xfe};
int nh_port[3] = {0, 3, 4};
// ECMP group 100: two next hops, chosen by a hash of the flow
int ecmp_members[2] = {1, 2};

uint32_t mask(int len) { return len == 0 ? 0 : 0xffffffffu << (32 - len); }

int lpm(uint32_t dst) {
    int best = -1;
    for (int i = 0; i < 5; i++)
        if ((dst & mask(r_len[i])) == r_prefix[i] && (best < 0 || r_len[i] > r_len[best]))
            best = i;
    return best;
}

void route(uint32_t dst, int sport) {
    int r = lpm(dst);
    printf("%u.%u.%u.%u -> %08x/%d", dst >> 24, (dst >> 16) & 255, (dst >> 8) & 255, dst & 255,
           r_prefix[r], r_len[r]);
    int nh = r_nh[r];
    if (nh < 0) { printf(" -> to CPU (the switch's own address)\\n"); return; }
    if (nh == 100) {
        int h = (int)((dst ^ (uint32_t)sport) % 2);          // flow hash picks one member
        nh = ecmp_members[h];
        printf(" -> ECMP member %d", h);
    }
    printf(" -> next hop %d: dst MAC ..:%02x, port %d\\n", nh, nh_mac[nh], nh_port[nh]);
}

int main(void) {
    route(0x0a00140d, 1000);   // 10.0.20.13
    route(0xc0a80105, 1000);   // 192.168.1.5: /24 beats /16
    route(0xc0a80205, 1000);   // 192.168.2.5: only /16 and /0 match
    route(0x08080808, 1000);   // 8.8.8.8: default route, ECMP
    route(0x08080808, 1001);   // another flow may take the other path
    route(0x0a001401, 1000);   // 10.0.20.1: the switch itself
    return 0;
}
`, note: 'Routes, next hops and an ECMP group as arrays. lpm scans every route and keeps the longest match (a TCAM would do it in one step). Two flows to 8.8.8.8 with different source ports hash to different ECMP members.' },
    internals: [
      "**Route tables.** Chips split the route table by type. Host routes (/32, and /128 for IPv6) and neighbors are full addresses, so they usually go into an exact-match hash table. Shorter prefixes go into an LPM structure: TCAM sorted by prefix length (so the first match is the longest), an algorithmic trie or set of hash tables in SRAM, or a mix. Capacities depend on the chip and the chosen profile.",
      "**Next hops.** Next hops are separate objects so that many routes can share one. When a neighbor's MAC changes, software updates one next-hop entry instead of thousands of routes. Next-hop groups work the same way for ECMP, with an indirection table of members. A member that fails is removed from the group, and its flows are rehashed.",
      "**ECMP hash.** The ECMP hash usually covers source and destination IP, protocol and L4 ports (the 5-tuple), sometimes with a seed. Hashing by flow, not by packet, keeps all packets of one TCP connection on one path, so they are not reordered.",
      "**SAI.** In SAI, a route is a route entry keyed by `sai_route_entry_t` (switch_id, vr_id, destination prefix) created with `create_route_entry`, with attributes such as SAI_ROUTE_ENTRY_ATTR_PACKET_ACTION and SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID. The SAI header documents that a NULL next hop means drop, that a directly connected route points to the router interface, and that an IP2ME route points to the CPU port. Next hops (SAI_NEXT_HOP_ATTR_IP, SAI_NEXT_HOP_ATTR_ROUTER_INTERFACE_ID) and neighbors (SAI_NEIGHBOR_ENTRY_ATTR_DST_MAC_ADDRESS) are separate objects.",
    ],
    experiments: [
      'In the program, add a /32 route for 192.168.1.5 pointing to next hop 2. Which route does 192.168.1.5 use now?',
      'Try more source ports for 8.8.8.8 (1002, 1003, ...). Does the ECMP choice look balanced?',
      'In the simulator configuration, add the route "8.8.8.0/24 drop" and inject the default-route packet again. Which stage drops it now?',
    ],
    debug: {
      brief: 'Traffic to 192.168.1.5 should leave through port 3 (the /24) but leaves through port 4. Step the lookup.',
      code: `#include <stdio.h>
#include <stdint.h>

// Routes in the order they were configured: default first.
uint32_t prefix[3] = {0x00000000, 0xc0a80000, 0xc0a80100};
int      len[3]    = {0, 16, 24};
int      port[3]   = {4, 2, 3};

uint32_t mask(int l) { return l == 0 ? 0 : 0xffffffffu << (32 - l); }

int lookup(uint32_t dst) {
    for (int i = 0; i < 3; i++)
        if ((dst & mask(len[i])) == prefix[i]) return i;   // first match
    return -1;
}

int main(void) {
    int r = lookup(0xc0a80105);                    // 192.168.1.5
    printf("192.168.1.5 -> /%d via port %d\\n", len[r], port[r]);
    return 0;
}
`,
      hint: 'The routes are in configuration order. Which matching route does the loop return?',
      rootCause: 'The loop returns the first matching route. The default route 0.0.0.0/0 is first in the array and matches every address, so it always wins.',
      fix: 'Keep scanning and remember the match with the largest len, or keep the table sorted by prefix length, longest first, which is exactly how a TCAM implements LPM.',
    },
    quiz: [
      { q: 'Routes: 10.0.0.0/8 → A, 10.1.0.0/16 → B, 10.1.2.0/24 → C. Where does 10.1.3.4 go?', options: ['B', 'A', 'C', 'Nowhere'], answer: 0, explain: '10.1.3.4 matches /8 and /16 but not 10.1.2.0/24; the longest match is /16.' },
      { q: 'How does the switch know a frame should be routed rather than bridged?', options: ['Its destination MAC is the router MAC', 'Its destination IP is in another subnet', 'It has a VLAN tag', 'Its TTL is above 1'], answer: 0, explain: 'Hosts send off-subnet traffic to the gateway\'s MAC; the router MAC check triggers routing.' },
      { q: 'A route\'s next hop has no ARP entry. What does a typical switch do with the packet?', options: ['Trap it to the CPU so the kernel can resolve the neighbor', 'Flood it in every VLAN', 'Forward it with destination MAC ff:ff:ff:ff:ff:ff', 'Send it back to the source'], answer: 0, explain: 'The CPU sends ARP; once the neighbor is learned, it is programmed into the ASIC.' },
      { q: 'Why does ECMP hash by flow instead of sending packets round-robin?', options: ['To keep each flow on one path so its packets are not reordered', 'Because hashing is cheaper than counting', 'To make paths unequal', 'Because routers cannot count'], answer: 0, explain: 'Different paths can have different delays; per-packet spreading would reorder TCP segments.' },
    ],
    practical: { task: 'Which prefix does 192.168.1.5 use if the table has 0.0.0.0/0, 192.168.0.0/16 and 192.168.1.0/24? Answer with the prefix length, like /16.', accept: ['/24', '24', '192.168.1.0/24'], hint: 'All three match. Longest wins.', explain: 'The /24 is the most specific match.' },
    revisitedIn: ['m15-sai', 'm15-lab'],
  }),

  // ------------------------------------------------------------------ 10
  L({
    id: 'm15-acl', title: 'ACLs and policers',
    summary: 'An ACL is a TCAM table of prioritized rules with actions (permit, deny, trap, police). A policer is a token bucket that holds traffic to a committed rate and burst.',
    prerequisites: ['m15-tables'],
    intro: [
      "An **ACL** (access control list) is an ordered list of rules, such as \"deny TCP to port 23 into 10.0.20.0/24\" or \"permit everything from 10.0.10.0/24\". Each rule has **match fields** (source and destination IP with masks, protocol, L4 ports, VLAN, DSCP, TCP flags, input port...), a **priority** and an **action**. **The highest-priority matching rule decides.** In the ASIC an ACL is a TCAM table: the match fields become one wide value/mask entry, and the TCAM's priority encoder does the ordering. In the **ACL table / entry** split, the table fixes the match fields and the binding; the entries are the rules.",
      "Typical actions: **permit / deny** (forward / drop), **trap** or copy to the CPU, **mirror** (copy to an analyser), set a field such as DSCP or the queue, count, and **police**. An ACL can be bound at **ingress** or **egress**, to a port, a VLAN, a router interface or the whole switch.",
      "A **policer** limits how fast traffic may go. The classic design is a **token bucket**. Tokens are added at the **CIR** (committed information rate) up to a cap, the **CBS** (committed burst size). The **meter type** says whether the bucket counts bytes or packets. A packet that finds enough tokens takes them and is **green** (conforming). One that does not is **red** (exceeding), and is usually dropped, or marked. Bursts up to CBS pass at once; long-term traffic is held to CIR.",
      "Single-rate three-color (srTCM, RFC 2697) and two-rate three-color (trTCM, RFC 2698) markers add a second bucket and a **yellow** color. In the lab, the ACL rule \"limit UDP from VLAN 10\" polices to 2 packets per second with a burst of 3. Inject the \"Policed UDP\" packet four times quickly and the fourth is red. Press \"1 second passes\" and two more tokens arrive. Each color, **green / yellow / red**, has its own configured action.",
    ],
    terms: [
      { term: 'ACL', meaning: 'Access control list: prioritized match rules with actions, applied to packets.' },
      { term: 'ACL table / entry', meaning: 'A table defines which fields can be matched and where it is bound; its entries are the rules.' },
      { term: 'Permit / deny', meaning: 'Forward / drop.' },
      { term: 'Policer', meaning: 'A meter that checks traffic against a rate, and marks or drops what exceeds it.' },
      { term: 'Token bucket', meaning: 'A counter that fills at a fixed rate up to a cap; each packet spends tokens.' },
      { term: 'CIR', meaning: 'Committed information rate: the refill rate of the bucket (bytes or packets per second).' },
      { term: 'CBS', meaning: 'Committed burst size: the bucket capacity, the largest burst allowed at once.' },
      { term: 'Green / yellow / red', meaning: 'Conforming / exceeding the first limit / violating; actions are configured per color.' },
      { term: 'Meter type', meaning: 'Whether a policer counts bytes or packets.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'police' }, caption: 'Inject "Policed UDP" repeatedly: the ACL TCAM matches the prio-20 rule, and the policer\'s token count drops 3 → 2 → 1 → 0, then the packet turns red and is dropped. Press "1 second passes" to refill. Then pick "ACL deny (telnet)": the prio-30 rule beats the prio-10 permit.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// Model of an ingress ACL (ternary match, highest priority wins) with a policer.
// The policer is a single-rate token bucket counted in packets: tokens refill at CIR
// per second up to CBS; a packet that finds a token is green, otherwise red (dropped).
#define N 3
uint32_t a_dst[N]  = {0x0a001400, 0x00000000, 0x00000000};
uint32_t a_dmsk[N] = {0xffffff00, 0x00000000, 0x00000000};
int a_proto[N]     = {6, 17, -1};          // -1 = any
int a_dport[N]     = {23, -1, -1};
int a_prio[N]      = {30, 20, 10};
int a_action[N]    = {0, 2, 1};            // 0 deny, 1 permit, 2 police

int cir = 2, cbs = 3;                      // 2 packets/s, bursts of up to 3
int tokens = 3, last_ms = 0;

int acl(uint32_t dst, int proto, int dport) {
    int best = -1;
    for (int i = 0; i < N; i++) {
        if ((dst & a_dmsk[i]) != a_dst[i]) continue;
        if (a_proto[i] != -1 && a_proto[i] != proto) continue;
        if (a_dport[i] != -1 && a_dport[i] != dport) continue;
        if (best < 0 || a_prio[i] > a_prio[best]) best = i;
    }
    return best;
}

int police(int now_ms) {
    tokens += (now_ms - last_ms) * cir / 1000;     // refill for the time that passed
    if (tokens > cbs) tokens = cbs;                // the bucket holds at most CBS
    if ((now_ms - last_ms) * cir / 1000 > 0) last_ms = now_ms;
    if (tokens >= 1) { tokens--; return 1; }
    return 0;
}

int main(void) {
    printf("telnet to 10.0.20.13: entry %d\\n", acl(0x0a00140d, 6, 23));
    printf("https to 10.0.20.13: entry %d\\n", acl(0x0a00140d, 6, 443));
    int times[8] = {0, 10, 20, 30, 40, 600, 1100, 1110};
    for (int i = 0; i < 8; i++) {
        int e = acl(0x0a00140d, 17, 53);
        int green = a_action[e] == 2 ? police(times[i]) : 1;
        printf("t=%4d ms UDP: entry %d, %s (tokens left %d)\\n", times[i], e, green ? "green, forward" : "red, drop", tokens);
    }
    return 0;
}
`, note: 'An ACL lookup (first two lines) and a packet-based token bucket fed with timestamps in milliseconds. Watch tokens: 3 green packets use the burst, then red until time passes and new tokens accumulate at CIR.' },
    internals: [
      "**Key.** An ACL key is wide. Source and destination IPv4 alone are 64 bits, IPv6 addresses 256, plus ports, protocol and flags. Chips offer a few key widths and let a table choose a **field set**; wider keys take more TCAM per entry. L4 port **ranges** (1024–65535) do not fit a single value/mask. They are either expanded into several entries or handled by dedicated range checkers that produce a small code included in the key.",
      "**Lookup.** Several ACL lookups can happen in one pass. For example, an ingress ACL table group runs tables in parallel, each producing an action, merged by priority or table order. Counters are attached per entry; that is how `show acl counters` style commands report hits.",
      "**Police.** Policers live in SRAM as small records (rates, bucket levels, last update time) updated per packet in hardware. Many packets of different flows can share one policer when they match the same ACL entry. In SAI, a policer is an object with SAI_POLICER_ATTR_METER_TYPE (SAI_METER_TYPE_PACKETS or SAI_METER_TYPE_BYTES), SAI_POLICER_ATTR_MODE (SAI_POLICER_MODE_SR_TCM, SAI_POLICER_MODE_TR_TCM, ...), SAI_POLICER_ATTR_CIR, SAI_POLICER_ATTR_CBS and SAI_POLICER_ATTR_RED_PACKET_ACTION; an ACL entry points to it with SAI_ACL_ENTRY_ATTR_ACTION_SET_POLICER.",
      "**Shaper vs policer.** A **shaper** is not a policer. A shaper delays excess packets in a queue to smooth the output to a rate. A policer decides immediately, and drops or marks. Policing is cheap and used at ingress; shaping needs buffer and happens at egress queues.",
    ],
    experiments: [
      'In the program, change the times array so all 8 packets come 600 ms apart. How many are green?',
      'Set cbs = 1 and rerun. What does a burst of 3 packets look like now?',
      'In the simulator, change the policer line to "police 100/100" and inject repeatedly. Apply a deny rule with priority 25 for UDP to 10.0.20.0/24: which rule wins for the UDP packet?',
    ],
    debug: {
      brief: 'A policer with CIR 2 packets/s and CBS 3 lets a 50-packet burst through after the flow has been idle for a minute. Step it.',
      code: `#include <stdio.h>

// Token-bucket policer: CIR 2 packets/s, CBS 3.
int cir = 2, cbs = 3;
int tokens = 3, last_s = 0;

int police(int now_s) {
    tokens += (now_s - last_s) * cir;      // refill for the seconds that passed
    last_s = now_s;
    if (tokens >= 1) { tokens--; return 1; }
    return 0;
}

int main(void) {
    int green = 0;
    // the flow is idle for 60 s, then sends 50 packets at once
    for (int i = 0; i < 50; i++) green += police(60);
    printf("burst of 50 after 60 s idle: %d green (CBS is %d)\\n", green, cbs);
    return 0;
}
`,
      hint: 'What is the largest number of tokens the bucket may hold?',
      rootCause: 'The refill adds 60 × 2 = 120 tokens and never caps them at CBS, so the bucket holds 123 tokens and the whole burst is green. CBS exists exactly to bound bursts after idle periods.',
      fix: 'After refilling: if (tokens > cbs) tokens = cbs; then only 3 packets of the burst are green.',
    },
    quiz: [
      { q: 'A policer has CIR 1000 packets/s, CBS 100, and its bucket is full. 300 packets arrive at the same instant. How many are green?', options: ['100', '300', '1000', '0'], answer: 0, explain: 'Only the tokens in the bucket (CBS = 100) are available at that instant.' },
      { q: 'An ACL has: prio 50 "deny any to port 22", prio 10 "permit any". A packet goes to port 22. Result?', options: ['Dropped', 'Forwarded', 'Sent to the CPU', 'Both rules apply'], answer: 0, explain: 'Both match; the higher priority (50) wins.' },
      { q: 'What is the difference between a policer and a shaper?', options: ['A policer drops or marks excess traffic at once; a shaper queues it to send later', 'A shaper drops, a policer queues', 'They are the same', 'A policer only works on egress'], answer: 0, explain: 'Policing needs no buffer; shaping delays packets in a queue.' },
    ],
    practical: { task: 'In a token-bucket policer, which parameter limits the largest burst that passes at once: CIR or CBS?', accept: ['cbs', 'committed burst size'], hint: 'It is the bucket\'s size.', explain: 'CBS is the bucket capacity; CIR is the refill rate.' },
    revisitedIn: ['m15-copp', 'm15-lab'],
  }),

  // ------------------------------------------------------------------ 11
  L({
    id: 'm15-qos', title: 'Buffers, queues, scheduling and QoS',
    summary: 'Traffic classes pick egress queues. Shared buffers fill up and tail-drop, ECN and PFC soften that, and a scheduler shares the port: strict priority, WRR or DWRR.',
    prerequisites: ['m15-pipelines', 'm7-queue'],
    intro: [
      "When two input ports send to one output port at full speed, the output can carry only half; the rest must wait. **Buffers** hold the waiting packets, and **queues** decide the order they leave in. Each output port has several queues (8 is common). Ingress puts each packet into one by its **traffic class (TC)**, derived through a configurable map from the IP **DSCP** field or the VLAN tag's **PCP**.",
      "Buffers are finite. When a queue reaches its limit, new arrivals are dropped: **tail drop**. Smarter options exist. With **WRED / ECN**, the switch drops (or, with ECN, marks) some packets early as the queue grows, telling TCP to slow down before the queue is full. **PFC** (priority flow control, 802.1Qbb) pauses the sender for one priority instead of dropping, for loss-sensitive traffic such as RDMA. Which of these is enabled is a QoS configuration choice.",
      "The **scheduler** picks which queue sends next. **Strict priority** (SP) always serves the highest-priority non-empty queue: good for small, urgent traffic, but lower queues can suffer **starvation**. **Weighted round robin** (WRR) visits queues in turn and lets each send up to its weight in packets per round: fair in packets, unfair in bytes when sizes differ. **Deficit weighted round robin** (DWRR) gives each queue a byte credit (quantum × weight) per round and sends while the head packet fits: fair in bytes.",
      "Real ports combine them: for example one or two strict-priority queues for control traffic and voice, DWRR among the rest, plus **shapers** that cap a queue's or a port's rate. The lab models one output port with four queues: fill them with different packet sizes and compare the three schedulers.",
    ],
    terms: [
      { term: 'Traffic class (TC)', meaning: 'Internal class chosen at ingress (often from DSCP or PCP) that selects the egress queue.' },
      { term: 'DSCP', meaning: 'Differentiated services code point: 6 bits in the IP header marking the packet\'s class (46 = EF, expedited forwarding).' },
      { term: 'Tail drop', meaning: 'Dropping arriving packets when the queue is full.' },
      { term: 'WRED / ECN', meaning: 'Random early drop or congestion marking as a queue fills, so TCP slows down before the queue overflows.' },
      { term: 'PFC', meaning: 'Priority flow control: per-priority pause frames so a class is paused instead of dropped.' },
      { term: 'Strict priority', meaning: 'Always serve the highest non-empty queue.' },
      { term: 'WRR', meaning: 'Weighted round robin: each queue sends up to weight packets per round.' },
      { term: 'DWRR', meaning: 'Deficit weighted round robin: each queue earns quantum × weight bytes per round, sends while the head packet fits, carries the rest over.' },
      { term: 'Starvation', meaning: 'A queue that never gets served because higher-priority traffic never stops.' },
    ],
    lab: { id: 'm15-qos', caption: 'Four queues, q3 the highest priority. The example puts 1500-byte packets in q0, 64-byte packets in q1 and 512-byte packets in q3. Step DWRR and watch the deficit counters; switch to WRR and compare the byte shares; switch to strict priority and watch q0 wait until q3 and q1 are empty.' },
    program: { code: `#include <stdio.h>

// Model of a DWRR (deficit weighted round robin) scheduler for one output port.
// Each visit adds quantum * weight bytes of credit; a queue sends while its head packet fits.
#define NQ 2
#define MAXP 10
int q[NQ][MAXP] = {{1500, 1500, 1500, 1500}, {300, 300, 300, 300, 300, 300, 300, 300, 300, 300}};
int head[NQ] = {0, 0}, len[NQ] = {4, 10};
int weight[NQ] = {1, 1};
int deficit[NQ] = {0, 0};
int sent[NQ] = {0, 0};
#define QUANTUM 1500

int main(void) {
    int round = 0;
    while (head[0] < len[0] || head[1] < len[1]) {
        round++;
        for (int i = 0; i < NQ; i++) {
            if (head[i] == len[i]) continue;          // empty queue: skipped
            deficit[i] += QUANTUM * weight[i];
            while (head[i] < len[i] && q[i][head[i]] <= deficit[i]) {
                deficit[i] -= q[i][head[i]];
                sent[i] += q[i][head[i]];
                printf("round %d: q%d sends %d bytes (deficit now %d)\\n", round, i, q[i][head[i]], deficit[i]);
                head[i]++;
            }
            if (head[i] == len[i]) deficit[i] = 0;    // emptied: no saved credit
        }
        if (round == 2) printf("after 2 rounds: q0 %d bytes, q1 %d bytes\\n", sent[0], sent[1]);
    }
    printf("total: q0 %d bytes, q1 %d bytes\\n", sent[0], sent[1]);
    return 0;
}
`, note: 'A DWRR model with two queues and equal weights: q0 has 1500-byte packets, q1 300-byte ones. After two rounds both have sent 3000 bytes, a fair share in bytes even though q1 sent five times as many packets.' },
    internals: [
      "**Buffer.** Switch buffers are small next to the traffic: a few to a few tens of MB shared by all ports on many data-center chips, varying by chip. So they are carefully partitioned: reserved space per port and queue, a shared pool, and **dynamic thresholds** that let a queue use more of the free shared buffer when few queues are busy. In SAI these are buffer pools, buffer profiles and priority groups; SONiC configures them from its buffer and QoS tables.",
      "**Scheduler tree.** Schedulers in hardware are usually **hierarchical**: queues feed scheduler groups, which feed the port. Each node can be strict or weighted and can have a shaper (min and max rate). In SAI, a scheduler has SAI_SCHEDULER_ATTR_SCHEDULING_TYPE (SAI_SCHEDULING_TYPE_STRICT, SAI_SCHEDULING_TYPE_WRR or SAI_SCHEDULING_TYPE_DWRR) and SAI_SCHEDULER_ATTR_SCHEDULING_WEIGHT.",
      "**Deficit.** DWRR's deficit counter is the key to its fairness. A queue whose head packet is bigger than its credit keeps the credit for the next round, so large packets are delayed, not starved. A queue that becomes empty loses its credit, so it cannot save up a burst while idle.",
      "**Latency.** Queuing adds delay: a full 1 MB queue on a 100 Gb/s port holds about 80 µs of traffic. Data centers therefore prefer short queues with ECN marking over deep buffers. Queue depth and drop counters (watermarks) are among the most useful telemetry a switch exposes.",
    ],
    experiments: [
      'In the lab, set every weight to 1 and use DWRR. Which queue gets the most bytes? Now switch to WRR. Why does q0 win in bytes?',
      'Set the queue limit to 4. Which packets are tail-dropped at arrival?',
      'In the program, set weight = {1, 2}. How many bytes has each queue sent after two rounds?',
    ],
    debug: {
      brief: 'In a DWRR model, a queue that was idle for a while suddenly sends 16 500 bytes in one round while the other queue sends 1 500. Step it.',
      code: `#include <stdio.h>

// DWRR with two queues, quantum 1500, equal weights. q1 is sometimes empty.
int deficit[2];

int serve(int i, int *queue_bytes, int pkt) {
    int sent = 0;
    deficit[i] += 1500;
    while (*queue_bytes >= pkt && deficit[i] >= pkt) {
        deficit[i] -= pkt; *queue_bytes -= pkt; sent += pkt;
    }
    return sent;                     // note: deficit is kept even if the queue is now empty
}

int main(void) {
    int q0 = 1000000, q1 = 0;
    for (int round = 1; round <= 10; round++) {   // q1 idle: it still collects credit
        serve(0, &q0, 1500);
        serve(1, &q1, 100);
    }
    q1 = 100000;                                    // q1 wakes up with a lot of traffic
    int s0 = serve(0, &q0, 1500);
    int s1 = serve(1, &q1, 100);
    printf("next round: q0 sent %d bytes, q1 sent %d bytes\\n", s0, s1);
    return 0;
}
`,
      hint: 'What happens to an empty queue\'s deficit counter every round?',
      rootCause: 'serve() adds the quantum even when the queue is empty and never resets the deficit, so the idle queue collects 10 rounds of credit (15 000 bytes) and spends it all at once when traffic arrives. That burst breaks the fairness DWRR is meant to give.',
      fix: 'Skip empty queues and set deficit[i] = 0 when a queue becomes empty, as standard DWRR does.',
    },
    quiz: [
      { q: 'Strict priority, queues 3 (high) and 0 (low). Queue 3 always has packets. What does queue 0 get?', options: ['Nothing: it starves', 'Half of the port', 'One packet per round', 'Whatever is left after its weight'], answer: 0, explain: 'SP serves the highest non-empty queue; a busy high queue starves the low ones. Shapers or DWRR prevent this.' },
      { q: 'WRR with equal weights: q0 has 1500-byte packets, q1 has 100-byte packets, both always busy. What byte share does q1 get?', options: ['About 6%', 'About 50%', 'About 94%', '0%'], answer: 0, explain: 'One packet each per round: 100 / 1600 ≈ 6% of the bytes. DWRR fixes this.' },
      { q: 'DWRR, quantum 1500. A queue\'s deficit is 1000 and its head packet is 1500 bytes. What happens this turn?', options: ['It adds 1500 → 2500, sends the packet, keeps 1000', 'It cannot send and loses its credit', 'It sends half the packet', 'It sends and the deficit goes negative'], answer: 0, explain: 'Credit accumulates while the queue is non-empty; 2500 ≥ 1500, so it sends and 1000 remains.' },
      { q: 'Which mechanism pauses a sender instead of dropping packets?', options: ['PFC', 'Tail drop', 'WRED', 'Strict priority'], answer: 0, explain: 'Priority flow control sends per-priority pause frames.' },
    ],
    practical: { task: 'With DSCP 46 and the map "traffic class = DSCP >> 3", which queue does the packet use?', accept: ['5', 'queue 5', 'q5'], hint: '46 / 8, rounded down.', explain: '46 >> 3 = 5. (Real DSCP-to-TC maps are configured; this is the example map used in the simulator.)' },
    revisitedIn: ['m15-lab'],
  }),

  // ------------------------------------------------------------------ 12
  L({
    id: 'm15-copp', title: 'CPU traps, CPU codes and CoPP',
    summary: 'Which packets the ASIC sends to the CPU, and why. Trap IDs, CPU reason codes, trap groups and CPU queues sort them, and control-plane policing keeps the CPU alive under attack.',
    prerequisites: ['m15-planes', 'm15-acl'],
    intro: [
      "The ASIC forwards transit traffic on its own, but some packets must reach the switch's software. First, protocol packets for the switch itself: **BGP**, **LACP**, **LLDP**, ARP, DHCP for relay, and IP packets to the switch's own addresses (**IP2ME**). Second, exceptions the hardware cannot finish: TTL expired (the CPU sends ICMP Time Exceeded), next hop MAC unknown (**neighbor miss**), packets an ACL traps, and sampled packets for sFlow.",
      "Each case is a **trap**: a rule in the pipeline (often in a TCAM) that matches the packet. It either **traps** it (sends it to the CPU only) or **copies** it (forwards it normally and sends a copy). Each kind of trap has a **trap ID / trap type**. The packet reaches the CPU with a header carrying metadata, including the input port and a **CPU code (reason code)** saying which trap fired. Software can then dispatch it without parsing it again.",
      "Every trap belongs to a **trap group**. Each group has a **CPU queue** (which of the CPU port's queues it uses, and so its priority) and a **policer**. That policer is **CoPP**, control-plane policing: **it limits each group to a rate the CPU can handle**. If an attacker floods the switch with ARP, the ARP policer drops the excess in hardware. BGP, in another group or protected by its own rate, keeps getting through.",
      "SONiC's default CoPP configuration (files/image_config/copp/copp_cfg.j2 in the source tree used here) is a good real example. ARP is in group queue4_group2 with action **copy**, CPU queue 4, 600 packets per second. BGP and LACP are in queue4_group1 at 6000 pps; LLDP in queue4_group3 at 100 pps; IP2ME in queue1_group1. A group named \"default\" uses 600 pps on queue 0. Values change between releases and platforms. The lab uses these numbers.",
    ],
    terms: [
      { term: 'Trap', meaning: 'A pipeline rule that sends matching packets to the CPU instead of forwarding them.' },
      { term: 'Trap ID / trap type', meaning: 'Which kind of trap: in SAI, for example SAI_HOSTIF_TRAP_TYPE_ARP_REQUEST, SAI_HOSTIF_TRAP_TYPE_BGP, SAI_HOSTIF_TRAP_TYPE_LACP.' },
      { term: 'CPU code (reason code)', meaning: 'A value attached to a packet sent to the CPU saying why it was sent. Formats are vendor-specific.' },
      { term: 'Trap group', meaning: 'A set of traps that share a CPU queue and a policer.' },
      { term: 'CPU queue', meaning: 'One of the queues of the CPU port; scheduling between them sets the priority of protocol traffic.' },
      { term: 'CoPP', meaning: 'Control-plane policing: policers on the traffic sent to the CPU.' },
      { term: 'IP2ME', meaning: 'Packets addressed to one of the switch\'s own IP addresses.' },
      { term: 'Neighbor miss', meaning: 'A routed packet whose next hop has no MAC yet; trapped so the CPU can resolve it.' },
    ],
    lab: { id: 'm15-copp', caption: 'The table shows which trap each packet hits, its CoPP group, CPU queue and rate. Then step through ten seconds: from second 3 to 7 an attacker sends 20 000 ARP packets per second. With CoPP on, the ARP policer drops the excess in the ASIC and BGP loses nothing. Switch CoPP off and step again.' },
    program: { code: `#include <stdio.h>

// Model of trap classification and control-plane policing (CoPP).
// Each trap has a CPU reason code and a trap group; each group has a CPU queue and a
// packets-per-second policer. Codes, groups and rates are examples.
#define T_LACP  0
#define T_ARP   1
#define T_BGP   2
#define T_IP2ME 3
const char *trap_name[4] = {"lacp", "arp_req", "bgp", "ip2me"};
int trap_group[4] = {0, 1, 0, 2};

int g_queue[3]  = {4, 4, 1};
int g_tokens[3] = {6000, 600, 6000};     // one second's worth: CIR x 1 s (bucket starts full)
int sent[4], passed[4];

// the ASIC's trap rules: which packets the CPU must see
int classify(int ethertype, int dst_is_me, int proto, int dport) {
    if (ethertype == 0x8809) return T_LACP;
    if (ethertype == 0x0806) return T_ARP;
    if (dst_is_me && proto == 6 && dport == 179) return T_BGP;
    if (dst_is_me) return T_IP2ME;
    return -1;                            // not trapped: forwarded in hardware
}

// count packets of one kind arriving during one second, and police them
void arrive(int count, int ethertype, int dst_is_me, int proto, int dport) {
    int t = classify(ethertype, dst_is_me, proto, dport);
    if (t < 0) { printf("%d packets not trapped: forwarded in hardware\\n", count); return; }
    int g = trap_group[t];
    int ok = count < g_tokens[g] ? count : g_tokens[g];
    g_tokens[g] -= ok;
    sent[t] += count;
    passed[t] += ok;
}

int main(void) {
    arrive(5000, 0x0806, 0, 0, 0);       // ARP flood
    arrive(100, 0x0800, 1, 6, 179);      // BGP to the switch
    arrive(1, 0x8809, 0, 0, 0);          // LACP
    arrive(20, 0x0800, 1, 1, 0);         // ping to the switch
    arrive(90000, 0x0800, 0, 6, 443);    // https through the switch
    for (int k = 0; k < 4; k++)
        printf("%-8s code %d group %d queue %d: sent %4d, to CPU %4d, policed %4d\\n",
               trap_name[k], k, trap_group[k], g_queue[trap_group[k]], sent[k], passed[k], sent[k] - passed[k]);
    return 0;
}
`, note: 'A model of trap classification (classify) and per-group policing over one second. Transit https traffic is not trapped at all. The ARP flood is cut to 600 in the ASIC; BGP and LACP pass.' },
    internals: [
      "**Match.** Trap rules are evaluated in the ingress pipeline alongside forwarding. Some are fixed protocol matches (reserved multicast MACs 01:80:c2:00:00:0x for LACP, LLDP and STP; EtherType 0x0806 for ARP). Some are TCAM entries that software adds (BGP: TCP port 179 to my IP). Some are exception conditions raised by a stage (TTL check, neighbor miss, MTU exceeded). Their relative priority decides which reason a packet gets when several apply.",
      "**SAI objects.** In SAI, a trap is a hostif trap object: SAI_HOSTIF_TRAP_ATTR_TRAP_TYPE, SAI_HOSTIF_TRAP_ATTR_PACKET_ACTION (trap or copy), SAI_HOSTIF_TRAP_ATTR_TRAP_PRIORITY and SAI_HOSTIF_TRAP_ATTR_TRAP_GROUP. A trap group has SAI_HOSTIF_TRAP_GROUP_ATTR_QUEUE and SAI_HOSTIF_TRAP_GROUP_ATTR_POLICER, which points to a policer object. In SONiC, coppmgrd and orchagent's CoPP handling build these from the COPP_GROUP and COPP_TRAP tables.",
      "**Deliver.** The trapped packet crosses PCIe by DMA into a ring of buffers in host memory, with the metadata header in front. The vendor driver strips the header and delivers the packet to the right Linux network interface (next lessons). There the normal kernel stack and daemons (bgpd, lldpd, teamd for LACP) receive it.",
      "**Tuning.** CoPP rates are a trade-off. Too low, and legitimate bursts (BGP convergence after a link flap, ARP after a reboot) are dropped and protocols time out. Too high, and the CPU can be overwhelmed. Separate groups isolate protocols from each other, and the CPU queues add priority on top: even within the limit, important traffic is served first.",
    ],
    experiments: [
      'In the lab, raise the ARP CIR to 5000 with CoPP on. What happens to BGP during the attack, and why?',
      'Lower "CPU handles" to 500 pps with CoPP on. Is the policer enough by itself?',
      'In the simulator (m15-switch), inject "BGP to the switch (trap)", "TTL 1 (trap)" and "LLDP frame (trap)". Which CPU queue does each use?',
    ],
    debug: {
      brief: 'After a CoPP change, BGP sessions keep timing out although the BGP group is set to "600". Only a few BGP packets per second reach the CPU. Step it.',
      code: `#include <stdio.h>

// CoPP policer for the BGP trap group. The operator meant "600 packets per second",
// but the meter type was left as BYTES.
#define METER_PACKETS 0
#define METER_BYTES   1
int meter_type = METER_BYTES;
int cir = 600;

int main(void) {
    int pkt_len = 90;                     // a typical small BGP keepalive frame, in bytes
    int offered = 100;                    // BGP packets per second towards the CPU
    int budget = cir;                     // tokens for one second
    int passed = 0;
    for (int i = 0; i < offered; i++) {
        int cost = meter_type == METER_BYTES ? pkt_len : 1;
        if (budget >= cost) { budget -= cost; passed++; }
    }
    printf("BGP: %d offered, %d reach the CPU per second\\n", offered, passed);
    return 0;
}
`,
      hint: '600 of what?',
      rootCause: 'The policer is metering bytes, not packets. 600 bytes per second at 90 bytes per packet admits only 6 packets per second, far below what BGP needs, so keepalives and updates are policed away. In SAI terms, SAI_POLICER_ATTR_METER_TYPE was SAI_METER_TYPE_BYTES while the rate was chosen in packets.',
      fix: 'Set meter_type = METER_PACKETS (SONiC: "meter_type": "packets"), or express the CIR in bytes per second large enough for the traffic.',
    },
    quiz: [
      { q: 'An ARP request is broadcast in VLAN 10. With SONiC\'s default "copy" action, what happens?', options: ['It is flooded in VLAN 10 and one copy goes to the CPU', 'It goes to the CPU only', 'It is flooded and the CPU never sees it', 'It is dropped'], answer: 0, explain: 'Copy = forward normally plus send a copy to the CPU.' },
      { q: 'Which of these is NOT normally trapped to the CPU?', options: ['A TCP packet between two servers routed by the switch', 'An LACP frame', 'A packet with TTL 1 that must be routed', 'A ping to the switch\'s own IP'], answer: 0, explain: 'Transit traffic is forwarded in hardware.' },
      { q: 'What does a CPU reason code tell the software?', options: ['Why the ASIC sent this packet to the CPU', 'The CPU load', 'Which CPU core must process it', 'The packet\'s checksum'], answer: 0, explain: 'It identifies the trap, so the driver and software can dispatch the packet.' },
      { q: 'Why put ARP and BGP in different trap groups?', options: ['So each has its own policer, and an ARP flood cannot use up BGP\'s rate', 'Because they use different CPU cores', 'SAI requires one group per protocol', 'To make ARP faster'], answer: 0, explain: 'Separate policers isolate protocols from each other.' },
    ],
    practical: { task: 'What does CoPP stand for?', accept: ['control plane policing', 'control-plane policing', 'control plane policer'], hint: 'It polices traffic going to the control plane.', explain: 'Control-plane policing: rate limits on traffic sent to the CPU.' },
    revisitedIn: ['m15-hostif', 'm15-lab'],
  }),

  // ------------------------------------------------------------------ 13
  L({
    id: 'm15-sflow', title: 'Packet sampling, sFlow and counters',
    summary: 'A switch reports its traffic without copying it all: 1-in-N packet sampling in hardware, sFlow export, and 64-bit counters for ports, queues and ACLs.',
    prerequisites: ['m15-copp'],
    intro: [
      "Operators need to know what flows through a switch: which hosts talk most, which applications, where traffic comes from. Copying every packet to the CPU is impossible; the previous lesson showed how little the CPU can take. The answer is **sampling (1-in-N)**. The ASIC picks about one packet in N at random and sends just that one to the CPU, usually only its first bytes plus metadata such as input and output port. N is the **sampling rate**.",
      "**sFlow** is a widely used standard built on this. The switch samples 1-in-N on each port and also reads interface **counters** periodically. An sFlow agent on the switch CPU packs samples and counters into UDP datagrams and sends them to a **collector** (UDP port 6343 by default). The collector multiplies by N to estimate the full traffic. With random sampling the estimate is unbiased, and its error shrinks as samples accumulate. In SONiC the samples reach the agent through the Linux **psample** module.",
      "Counters are the other half of visibility. Every port counts packets and octets in and out, by unicast/multicast/broadcast, plus errors and discards. Queues count packets, drops and the buffer **watermark**. ACL entries count hits. **Counters are read, not pushed**: with **counter polling**, software reads them every few seconds and computes rates from the difference between two reads.",
      "Counter width matters at today's speeds, because of **wrap (counter)**: a counter that passes its maximum restarts from 0. A 32-bit octet counter wraps after 4 294 967 296 bytes, which a 100 Gb/s port (12.5 GB/s) transfers in about 0.34 seconds. That is why interface MIBs define 64-bit \"high-capacity\" counters (ifHCInOctets in RFC 2863), and why hardware counters are wide, or are accumulated into 64-bit software counters often enough.",
    ],
    terms: [
      { term: 'Sampling (1-in-N)', meaning: 'Selecting each packet with probability 1/N, independently, for reporting.' },
      { term: 'sFlow', meaning: 'A standard for sampled packet headers plus counter polling, exported over UDP to a collector.' },
      { term: 'Collector', meaning: 'The server that receives sFlow datagrams and builds traffic statistics.' },
      { term: 'Sampling rate', meaning: 'N in 1-in-N. Higher N means fewer samples and less CPU load, but noisier estimates.' },
      { term: 'Counter polling', meaning: 'Reading counters at intervals and computing rates from differences.' },
      { term: 'Wrap (counter)', meaning: 'An unsigned counter that passes its maximum and restarts from 0.' },
      { term: 'Watermark', meaning: 'The highest value a level (such as queue depth) reached since it was last cleared.' },
      { term: 'psample', meaning: 'A Linux kernel module providing a generic netlink channel for sampled packets; SONiC uses it to deliver sFlow samples from the ASIC driver to hsflowd.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// Model of packet sampling (as sFlow uses it) plus 64-bit port counters.
// Sampling: each packet is picked with probability 1/N, using a random number per packet,
// so the samples are unbiased. Counters: every packet adds to packets and octets.
#define RATE 8                      // sample 1 in 8 here; real deployments use much larger N

uint32_t seed = 12345;
uint32_t rnd(void) {                // a small linear congruential generator (deterministic demo)
    seed = seed * 1103515245u + 12345u;
    return seed >> 16;
}

uint64_t in_pkts, in_octets, samples;
uint64_t sampled_big, big_total;

int main(void) {
    for (int i = 0; i < 200; i++) {
        int len = (i % 4 == 0) ? 1500 : 64;     // 1 in 4 packets is a big one
        in_pkts++;
        in_octets += len;
        if (len == 1500) big_total++;
        if (rnd() % RATE == 0) {                 // the sampling decision, in hardware
            samples++;
            if (len == 1500) sampled_big++;
        }
    }
    printf("counters: %llu packets, %llu octets\\n", (unsigned long long)in_pkts, (unsigned long long)in_octets);
    printf("samples: %llu (expected about %d)\\n", (unsigned long long)samples, 200 / RATE);
    printf("estimate of big packets: %llu x %d = %llu (true %llu)\\n", (unsigned long long)sampled_big, RATE,
           (unsigned long long)(sampled_big * RATE), (unsigned long long)big_total);
    return 0;
}
`, note: 'A model of hardware sampling with a deterministic pseudo-random generator, so the run is repeatable. Watch samples grow by about 1 in 8 and compare the estimate (samples × 8) with the true number of big packets.' },
    internals: [
      "**Sample.** In the ASIC, sampling is a small block per port (ingress, sometimes egress) that compares a hardware random number with a threshold derived from N. A sampled packet is still forwarded normally; a truncated copy is sent to the CPU with metadata through the trap path, as the sample_packet trap. In SONiC's default CoPP configuration this trap is in group queue2_group1, which delivers the samples through the psample generic netlink family to the sFlow daemon (hsflowd).",
      "**SAI.** In SAI, a samplepacket object (SAI_OBJECT_TYPE_SAMPLEPACKET) carries SAI_SAMPLEPACKET_ATTR_SAMPLE_RATE, and a port enables it with SAI_PORT_ATTR_INGRESS_SAMPLEPACKET_ENABLE. Host interfaces of type SAI_HOSTIF_TYPE_GENETLINK with SAI_HOSTIF_ATTR_GENETLINK_MCGRP_NAME connect it to the netlink channel. On this machine the module is present: modinfo psample reports \"netlink channel for packet sampling\" (kernel 7.0.0-43-generic).",
      "**Collect.** Counters are kept in on-chip SRAM, often with a narrow fast part that the chip periodically folds into a wider memory, or that software collects in bulk by DMA (reading thousands of counters one register at a time over PCIe would be too slow). SAI reads them with get_*_stats calls, for example SAI_PORT_STAT_IF_IN_OCTETS and SAI_PORT_STAT_IF_IN_UCAST_PKTS; SONiC's flex counter process polls them into the COUNTERS_DB.",
      "**Compute.** Rates from counters need care. rate = (new − old) / interval is right only if the counter wrapped at most once (unsigned subtraction handles exactly one wrap) and the interval is measured, not assumed. Sampling has its own limit: rare flows may get no samples at all. So sFlow is good for big-picture traffic matrices, not for catching a single packet.",
    ],
    experiments: [
      'Change RATE to 4 and to 32. How does the number of samples change, and how far is the estimate from the true value?',
      'Change the seed. Does the estimate stay near 50? What does this say about one short measurement?',
      'Compute how long a 32-bit octet counter lasts on a 10 Gb/s port at full speed.',
    ],
    debug: {
      brief: 'A monitoring script polls a 32-bit octet counter every second on a fully loaded 100 Gb/s port and reports about 31 Gb/s. Step it.',
      code: `#include <stdio.h>
#include <stdint.h>

// A 32-bit octet counter polled once per second on a 100 Gb/s port at full load.
uint32_t hw_octets = 0;                       // the counter register is 32 bits wide

int main(void) {
    uint64_t per_second = 12500000000ULL;     // 100 Gb/s = 12.5 GB/s
    uint32_t prev = hw_octets;
    hw_octets += (uint32_t)per_second;        // one second of traffic (wraps modulo 2^32)
    uint32_t delta = hw_octets - prev;
    printf("true bytes: %llu\\n", (unsigned long long)per_second);
    printf("counter delta: %u -> rate %u Mb/s\\n", delta, (uint32_t)(delta / 125000u));
    return 0;
}
`,
      hint: 'How many times does a 32-bit counter wrap in one second at 12.5 GB/s?',
      rootCause: '2^32 bytes is about 4.29 GB, so in one second the counter wraps twice and lands on 12 500 000 000 mod 2^32 = 3 910 065 408. Unsigned subtraction recovers one wrap, not two, so the delta is 3.9 GB instead of 12.5 GB.',
      fix: 'Use 64-bit counters (uint64_t, ifHCInOctets / SAI 64-bit stats), or poll faster than the wrap time (under 0.34 s here).',
    },
    quiz: [
      { q: 'A port samples 1 in 1000 packets. The collector receives 50 samples of DNS packets in one minute. Estimated DNS packets in that minute?', options: ['About 50 000', '50', 'About 1000', 'About 50 000 000'], answer: 0, explain: 'Each sample stands for about N = 1000 packets.' },
      { q: 'Is a sampled packet still forwarded to its destination?', options: ['Yes: only a copy (usually truncated) goes to the CPU', 'No: it goes to the collector instead', 'Only if the CPU allows it', 'Only if N is small'], answer: 0, explain: 'Sampling copies; forwarding is unchanged.' },
      { q: 'About how long does a 32-bit octet counter take to wrap on a 100 Gb/s port at full load?', options: ['About 0.34 s', 'About 34 s', 'About 1 hour', 'It never wraps'], answer: 0, explain: '4 294 967 296 bytes / 12.5 GB/s ≈ 0.34 s.' },
    ],
    practical: { task: 'Which UDP port do sFlow collectors listen on by default?', accept: ['6343', 'udp 6343', 'udp/6343'], hint: 'A four-digit port starting with 63.', explain: 'sFlow uses UDP port 6343 by default.' },
  }),

  // ------------------------------------------------------------------ 14
  L({
    id: 'm15-sai', title: 'ASIC SDK, HAL and SAI',
    summary: 'Three software layers program a switch chip: the vendor SDK, a hardware abstraction layer, and SAI, the open vendor-neutral C API that SONiC uses. SAI is built from objects, attributes and API tables.',
    prerequisites: ['m15-planes', 'm15-l3', 'm3-struct'],
    intro: [
      "Every switch ASIC comes with a vendor **SDK** (software development kit). It is a large library, often closed source and under NDA, that knows the chip's registers, table formats and quirks, and offers functions such as \"add L3 route\" or \"create VLAN\". Each vendor's SDK is different, so network operating systems used to need a separate port for every chip.",
      "A **HAL** (hardware abstraction layer) solves this inside one product: the rest of the software calls the HAL, and only the HAL calls the SDK. **SAI**, the **Switch Abstraction Interface**, is an open HAL that many vendors implement. It is an Open Compute Project specification, published at github.com/opencomputeproject/SAI. The vendor ships a library that implements SAI on top of its SDK; the network OS (SONiC, and others) calls only SAI. In SONiC, the process that links that library is **syncd** (Module 16).",
      "SAI is a C API built from a few ideas. **Everything is an object** with a type (SAI_OBJECT_TYPE_ROUTE_ENTRY, SAI_OBJECT_TYPE_FDB_ENTRY, SAI_OBJECT_TYPE_HOSTIF_TRAP, ...). Most objects are named by a 64-bit **object ID (OID)** returned at creation. A few, such as routes, neighbors and FDB entries, are named by a key struct instead. Objects are created, removed, set and read with **attribute lists**: arrays of (attribute id, value union), one **attribute** per property.",
      "The functions come in API tables, one per area. Each **API table** is a struct with one **function pointer** per operation. The application initializes SAI, asks for the route API table (a `sai_route_api_t *`), and calls through it. Listing, not runnable here (there is no ASIC and no vendor library); the program below is a small runnable model of the same pattern:\n```\nsai_route_api_t *route_api;\nsai_api_initialize(0, &services);\nsai_api_query(SAI_API_ROUTE, (void **)&route_api);\nroute_api->create_route_entry(&route_entry, attr_count, attr_list);\n```",
    ],
    terms: [
      { term: 'SDK', meaning: 'The vendor\'s software library for a specific chip: registers, tables, initialization.' },
      { term: 'HAL', meaning: 'Hardware abstraction layer: a stable interface that hides hardware differences from the rest of the software.' },
      { term: 'SAI', meaning: 'Switch Abstraction Interface: an open, vendor-neutral C API for programming switch ASICs.' },
      { term: 'Object ID (OID)', meaning: 'A 64-bit handle (sai_object_id_t) naming a SAI object such as a port, next hop or policer.' },
      { term: 'Attribute', meaning: 'A (sai_attr_id_t, sai_attribute_value_t) pair describing one property of an object.' },
      { term: 'API table', meaning: 'A struct of function pointers (for example sai_route_api_t) obtained with sai_api_query.' },
      { term: 'Function pointer', meaning: 'A C variable holding the address of a function; calling through it runs whichever implementation was stored.' },
      { term: 'syncd', meaning: 'The SONiC process that links the vendor SAI library and applies ASIC_DB changes through SAI (Module 16).' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>

/* A user-space MODEL of the SAI pattern (not the real SAI headers, which are not installed
 * here). Like SAI it has: object IDs, attribute lists (id + value union), and a table of
 * function pointers per API that the application gets from an api_query() call.
 * Layers: application (like SONiC's syncd) -> "vendor SAI" -> "vendor SDK" -> hardware table. */

typedef uint64_t oid_t;
enum { ST_SUCCESS = 0, ST_INVALID = -1 };
enum { ROUTE_ATTR_PACKET_ACTION, ROUTE_ATTR_NEXT_HOP_ID };
enum { ACTION_DROP, ACTION_FORWARD, ACTION_TRAP };
enum { API_ROUTE = 6 };

typedef struct { uint32_t id; union { oid_t oid; int32_t s32; } value; } attr_t;
typedef struct { oid_t vr_id; uint32_t ip4; uint32_t mask; } route_entry_t;
typedef struct {
    int (*create_route_entry)(const route_entry_t *e, uint32_t attr_count, const attr_t *attr_list);
    int (*remove_route_entry)(const route_entry_t *e);
} route_api_t;

/* ---- "hardware": the LPM table rows the SDK writes ---- */
struct hw_row { uint32_t prefix, mask; int action; int egress; int used; } hw[8];

/* ---- vendor SDK: knows the chip's table formats ---- */
static int sdk_route_add(uint32_t prefix, uint32_t mask, int action, int egress) {
    for (int i = 0; i < 8; i++)
        if (!hw[i].used) {
            hw[i] = (struct hw_row){prefix, mask, action, egress, 1};
            printf("    SDK: write LPM row %d: %08x/%08x action %d egress %d\\n", i, prefix, mask, action, egress);
            return 0;
        }
    return -1;   /* table full */
}

/* ---- vendor SAI: translates generic objects into SDK calls ---- */
static int my_create_route_entry(const route_entry_t *e, uint32_t attr_count, const attr_t *attr_list) {
    int action = ACTION_FORWARD;          /* defaults, as an attribute spec would define them */
    oid_t nh = 0;
    for (uint32_t i = 0; i < attr_count; i++) {
        if (attr_list[i].id == ROUTE_ATTR_PACKET_ACTION) action = attr_list[i].value.s32;
        else if (attr_list[i].id == ROUTE_ATTR_NEXT_HOP_ID) nh = attr_list[i].value.oid;
        else return ST_INVALID;
    }
    printf("  SAI: create_route_entry %08x/%08x action %d next hop oid 0x%llx\\n",
           e->ip4, e->mask, action, (unsigned long long)nh);
    if (action == ACTION_FORWARD && nh == 0) action = ACTION_DROP;   /* nowhere to send it */
    int egress = (int)(nh & 0xffff);      /* this model's OIDs carry the SDK egress id in the low bits */
    return sdk_route_add(e->ip4, e->mask, action, egress) == 0 ? ST_SUCCESS : ST_INVALID;
}
static int my_remove_route_entry(const route_entry_t *e) { (void)e; return ST_SUCCESS; }
static route_api_t my_route_api = { my_create_route_entry, my_remove_route_entry };

int api_query(int api, void **table) {
    if (api == API_ROUTE) { *table = &my_route_api; return ST_SUCCESS; }
    return ST_INVALID;
}

/* ---- application: speaks only the generic API ---- */
int main(void) {
    route_api_t *route_api = NULL;
    if (api_query(API_ROUTE, (void **)&route_api) != ST_SUCCESS) return 1;

    oid_t vr = 0x3000000000001ULL, nexthop = 0x4000000000007ULL;   /* example object IDs */
    route_entry_t r = { vr, 0xc0a80000, 0xffff0000 };              /* 192.168.0.0/16 */
    attr_t attrs[2];
    memset(attrs, 0, sizeof attrs);
    attrs[0].id = ROUTE_ATTR_PACKET_ACTION; attrs[0].value.s32 = ACTION_FORWARD;
    attrs[1].id = ROUTE_ATTR_NEXT_HOP_ID;   attrs[1].value.oid = nexthop;
    printf("app: add route 192.168.0.0/16 via next hop 0x%llx\\n", (unsigned long long)nexthop);
    int st = route_api->create_route_entry(&r, 2, attrs);
    printf("app: status %d\\n", st);

    route_entry_t me = { vr, 0x0a001401, 0xffffffff };             /* 10.0.20.1/32: the switch itself */
    attr_t trap = { .id = ROUTE_ATTR_PACKET_ACTION, .value.s32 = ACTION_TRAP };
    printf("app: add route 10.0.20.1/32 -> trap to CPU\\n");
    printf("app: status %d\\n", route_api->create_route_entry(&me, 1, &trap));
    return 0;
}
`, note: 'A model of the SAI pattern with structs, a union and function pointers, so it runs with gcc. Step from main into create_route_entry through the function pointer and watch each layer print: app → "SAI" → "SDK" → the hardware row.' },
    internals: [
      "**Declarations.** The real declarations, from the SAI headers in this SONiC source tree (sairoute.h; not runnable here, annotations such as _In_ omitted):\n```\ntypedef sai_status_t (*sai_create_route_entry_fn)(\n        const sai_route_entry_t *route_entry,\n        uint32_t attr_count,\n        const sai_attribute_t *attr_list);\n\ntypedef struct _sai_route_api_t\n{\n    sai_create_route_entry_fn          create_route_entry;\n    sai_remove_route_entry_fn          remove_route_entry;\n    sai_set_route_entry_attribute_fn   set_route_entry_attribute;\n    sai_get_route_entry_attribute_fn   get_route_entry_attribute;\n    /* bulk versions follow */\n} sai_route_api_t;\n```\nThe key struct `sai_route_entry_t` has switch_id, vr_id and destination (a sai_ip_prefix_t).",
      "**Defaults.** Attributes have documented types, flags and defaults. SAI_ROUTE_ENTRY_ATTR_PACKET_ACTION defaults to SAI_PACKET_ACTION_FORWARD and SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID defaults to SAI_NULL_OBJECT_ID, which the header says means the packet is dropped. That is why forgetting the next-hop attribute creates a route that silently drops, the bug in this lesson. The program\'s model reproduces exactly that rule.",
      "**Same shape.** Other examples of the same shape: an FDB entry is keyed by `sai_fdb_entry_t` (switch_id, mac_address, bv_id) with SAI_FDB_ENTRY_ATTR_TYPE (SAI_FDB_ENTRY_TYPE_STATIC or _DYNAMIC) and SAI_FDB_ENTRY_ATTR_BRIDGE_PORT_ID; a trap is created with SAI_HOSTIF_TRAP_ATTR_TRAP_TYPE = SAI_HOSTIF_TRAP_TYPE_ARP_REQUEST and a packet action. Bulk calls (create_route_entries) program many objects in one call, which matters when a router installs hundreds of thousands of routes.",
      "**Below SAI.** The vendor library translates objects into SDK calls, and SDK calls into register and table writes over PCIe, often through DMA for large tables. It also handles the reverse direction: events such as FDB learn/age, port up/down and packet reception reach the application through notification callbacks registered at initialization.",
      "**What vs how.** SAI separates **what** from **how**. SONiC says \"route 192.168.0.0/16 via next hop X\", and only the vendor code knows whether that becomes a TCAM row, an algorithmic LPM entry or both. The cost: a chip-specific feature must first be added to the SAI specification (or as a vendor extension) before a SAI-based OS can use it.",
    ],
    experiments: [
      'In the program, add a third route 10.0.20.0/24 with action forward and next hop 0x4000000000003. Which SDK row and egress id does it get?',
      'Pass an attribute id that does not exist (for example 7). What status comes back, and which layer rejected it?',
      'Remove the api_query call and use my_route_api directly. Why does real SAI not let applications do that?',
    ],
    debug: {
      brief: 'An application adds 192.168.0.0/16 via a next hop, gets status 0 (success), but traffic to 192.168.0.0/16 is dropped. Run the model and read the SAI and SDK lines.',
      code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>

/* A user-space MODEL of the SAI pattern (not the real SAI headers, which are not installed
 * here). Like SAI it has: object IDs, attribute lists (id + value union), and a table of
 * function pointers per API that the application gets from an api_query() call.
 * Layers: application (like SONiC's syncd) -> "vendor SAI" -> "vendor SDK" -> hardware table. */

typedef uint64_t oid_t;
enum { ST_SUCCESS = 0, ST_INVALID = -1 };
enum { ROUTE_ATTR_PACKET_ACTION, ROUTE_ATTR_NEXT_HOP_ID };
enum { ACTION_DROP, ACTION_FORWARD, ACTION_TRAP };
enum { API_ROUTE = 6 };

typedef struct { uint32_t id; union { oid_t oid; int32_t s32; } value; } attr_t;
typedef struct { oid_t vr_id; uint32_t ip4; uint32_t mask; } route_entry_t;
typedef struct {
    int (*create_route_entry)(const route_entry_t *e, uint32_t attr_count, const attr_t *attr_list);
    int (*remove_route_entry)(const route_entry_t *e);
} route_api_t;

/* ---- "hardware": the LPM table rows the SDK writes ---- */
struct hw_row { uint32_t prefix, mask; int action; int egress; int used; } hw[8];

/* ---- vendor SDK: knows the chip's table formats ---- */
static int sdk_route_add(uint32_t prefix, uint32_t mask, int action, int egress) {
    for (int i = 0; i < 8; i++)
        if (!hw[i].used) {
            hw[i] = (struct hw_row){prefix, mask, action, egress, 1};
            printf("    SDK: write LPM row %d: %08x/%08x action %d egress %d\\n", i, prefix, mask, action, egress);
            return 0;
        }
    return -1;   /* table full */
}

/* ---- vendor SAI: translates generic objects into SDK calls ---- */
static int my_create_route_entry(const route_entry_t *e, uint32_t attr_count, const attr_t *attr_list) {
    int action = ACTION_FORWARD;          /* defaults, as an attribute spec would define them */
    oid_t nh = 0;
    for (uint32_t i = 0; i < attr_count; i++) {
        if (attr_list[i].id == ROUTE_ATTR_PACKET_ACTION) action = attr_list[i].value.s32;
        else if (attr_list[i].id == ROUTE_ATTR_NEXT_HOP_ID) nh = attr_list[i].value.oid;
        else return ST_INVALID;
    }
    printf("  SAI: create_route_entry %08x/%08x action %d next hop oid 0x%llx\\n",
           e->ip4, e->mask, action, (unsigned long long)nh);
    if (action == ACTION_FORWARD && nh == 0) action = ACTION_DROP;   /* nowhere to send it */
    int egress = (int)(nh & 0xffff);      /* this model's OIDs carry the SDK egress id in the low bits */
    return sdk_route_add(e->ip4, e->mask, action, egress) == 0 ? ST_SUCCESS : ST_INVALID;
}
static int my_remove_route_entry(const route_entry_t *e) { (void)e; return ST_SUCCESS; }
static route_api_t my_route_api = { my_create_route_entry, my_remove_route_entry };

int api_query(int api, void **table) {
    if (api == API_ROUTE) { *table = &my_route_api; return ST_SUCCESS; }
    return ST_INVALID;
}

/* ---- application: speaks only the generic API ---- */
int main(void) {
    route_api_t *route_api = NULL;
    if (api_query(API_ROUTE, (void **)&route_api) != ST_SUCCESS) return 1;

    oid_t vr = 0x3000000000001ULL, nexthop = 0x4000000000007ULL;   /* example object IDs */
    route_entry_t r = { vr, 0xc0a80000, 0xffff0000 };              /* 192.168.0.0/16 */
    attr_t attrs[2];
    memset(attrs, 0, sizeof attrs);
    attrs[0].id = ROUTE_ATTR_PACKET_ACTION; attrs[0].value.s32 = ACTION_FORWARD;
    attrs[1].id = ROUTE_ATTR_NEXT_HOP_ID;   attrs[1].value.oid = nexthop;
    printf("app: add route 192.168.0.0/16 via next hop 0x%llx\\n", (unsigned long long)nexthop);
    int st = route_api->create_route_entry(&r, 1, attrs);     /* attr_count: written when there was one attribute */
    printf("app: status %d\\n", st);

    route_entry_t me = { vr, 0x0a001401, 0xffffffff };             /* 10.0.20.1/32: the switch itself */
    attr_t trap = { .id = ROUTE_ATTR_PACKET_ACTION, .value.s32 = ACTION_TRAP };
    printf("app: add route 10.0.20.1/32 -> trap to CPU\\n");
    printf("app: status %d\\n", route_api->create_route_entry(&me, 1, &trap));
    return 0;
}
`,
      realOnly: true,
      hint: 'How many attributes did the SAI layer actually see?',
      rootCause: 'attr_count is 1, so the SAI layer reads only attrs[0] (packet action) and never sees the next-hop attribute. The next hop keeps its default, NULL, and a forward route with a NULL next hop drops, exactly as the real SAI header documents for SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID. The call still succeeds, so nothing reports an error.',
      fix: 'Pass the real count: create_route_entry(&r, sizeof attrs / sizeof attrs[0], attrs), and verify state by reading attributes back (get_route_entry_attribute) or the hardware table.',
    },
    quiz: [
      { q: 'How does a SONiC process get the function create_route_entry of the vendor SAI library?', options: ['sai_api_query(SAI_API_ROUTE, ...) fills in a pointer to a sai_route_api_t', 'It calls the vendor SDK directly', 'It reads it from Redis', 'It is a macro in the SAI headers'], answer: 0, explain: 'API tables are structs of function pointers returned by sai_api_query.' },
      { q: 'A route is created with packet action FORWARD and no next-hop attribute. According to the SAI header, what happens to matching packets?', options: ['They are dropped (NULL next hop)', 'They go to the CPU', 'They are flooded', 'Creation fails with an error'], answer: 0, explain: 'SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID defaults to SAI_NULL_OBJECT_ID, documented as "packet will be dropped".' },
      { q: 'Which objects are named by a key struct instead of an object ID?', options: ['Route entries, neighbor entries and FDB entries', 'Ports and VLANs', 'Policers', 'All SAI objects'], answer: 0, explain: 'sai_route_entry_t, sai_neighbor_entry_t and sai_fdb_entry_t are keys; most other objects get an OID.' },
      { q: 'Who implements SAI for a given chip?', options: ['The chip vendor, on top of its SDK', 'The SONiC project', 'The Linux kernel', 'The operator'], answer: 0, explain: 'The vendor ships a SAI library (used by syncd) that calls its own SDK.' },
    ],
    practical: { task: 'What does SAI stand for?', accept: ['switch abstraction interface', 'the switch abstraction interface'], hint: 'Switch ... Interface.', explain: 'Switch Abstraction Interface, an OCP specification.' },
    revisitedIn: ['m15-hostif'],
  }),

  // ------------------------------------------------------------------ 15
  L({
    id: 'm15-hostif', title: 'Host interfaces and ASIC kernel modules',
    summary: 'How the switch CPU exchanges packets with the ASIC: PCIe, DMA rings, vendor kernel modules, and the Linux netdevs (Ethernet0, Ethernet4, ...) that make front-panel ports look like normal interfaces.',
    prerequisites: ['m15-copp', 'm15-sai'],
    intro: [
      "On the switch CPU, Linux should see the front-panel ports as normal network interfaces, so ordinary software works: `ip link`, `tcpdump`, the BGP daemon opening a TCP socket, lldpd sending LLDP out of a specific port. But the ports belong to the ASIC, not to a NIC driver. **Host interface (hostif)** objects bridge the gap. For each front-panel port the vendor driver creates a Linux **netdev** (in SONiC: Ethernet0, Ethernet4, ...), and packets are carried between it and the ASIC's CPU port. A platform **port map** says which ASIC port each name stands for.",
      "Receive: the ASIC traps a packet, and DMA writes it into a **DMA ring** of buffers in host memory, with a metadata header that includes the source port and the CPU code. The vendor kernel module reads the ring, removes the header, finds the netdev for that source port, and passes the packet to the Linux network stack as if it had arrived on that interface. Transmit works in reverse: a packet sent on Ethernet4 gets a header saying \"send out of ASIC port N\" (bypassing the forwarding tables), and is DMA'd to the ASIC.",
      "These drivers are kernel modules shipped by the vendor. In this SONiC source tree the Broadcom ones are loaded by platform/broadcom/saibcm-modules/debian/opennsl-modules.init: for example `modprobe linux-kernel-bde`, `modprobe linux-user-bde`, `modprobe linux-bcm-knet` and `modprobe linux-knet-cb` for older chip families, or `linux_ngbde` and `linux_ngknet` for newer ones, plus `psample`. Roughly, the **BDE (Broadcom)** modules give the user-space SDK access to the **PCIe** device and DMA memory, and **KNET (Broadcom)** creates the netdevs and moves packets. Other vendors have their own. The upstream Linux kernel also has **switchdev** switch drivers, such as mlxsw (Mellanox/NVIDIA Spectrum) and prestera (Marvell).",
      "In SAI, a host interface is an object: SAI_HOSTIF_ATTR_TYPE = SAI_HOSTIF_TYPE_NETDEV, SAI_HOSTIF_ATTR_OBJ_ID = the port's OID and SAI_HOSTIF_ATTR_NAME = \"Ethernet0\". Other types exist: SAI_HOSTIF_TYPE_FD (a file descriptor) and SAI_HOSTIF_TYPE_GENETLINK (a generic netlink channel, used with psample for sFlow). None of this can run here (no ASIC, no vendor modules); the program is a model of the RX ring and the port-to-netdev mapping.",
    ],
    terms: [
      { term: 'Host interface (hostif)', meaning: 'A channel for packets between the ASIC and host software, usually a Linux netdev per port.' },
      { term: 'netdev', meaning: 'A Linux network interface (struct net_device) as seen by ip link and sockets.' },
      { term: 'PCIe', meaning: 'The bus between the switch CPU and the ASIC: register access and DMA.' },
      { term: 'DMA ring', meaning: 'A circular array of descriptors pointing to host-memory buffers that the device fills (RX) or reads (TX) on its own.' },
      { term: 'BDE (Broadcom)', meaning: 'Broadcom device enumerator modules: PCIe and DMA memory access for the SDK (linux-kernel-bde, linux-user-bde).' },
      { term: 'KNET (Broadcom)', meaning: 'The Broadcom kernel network module (linux-bcm-knet) that creates netdevs and moves packets between them and the ASIC.' },
      { term: 'Port map', meaning: 'The platform file that maps ASIC ports and lanes to front-panel names like Ethernet0.' },
      { term: 'switchdev', meaning: 'The upstream Linux model where a switch\'s ports are netdevs and kernel state (bridges, routes) is offloaded to the ASIC; used by drivers such as mlxsw and prestera.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// Model of the CPU port path between a switch ASIC and Linux.
// The ASIC DMA-writes each trapped packet into an RX ring together with metadata
// (source port, trap reason). The vendor kernel driver reads the ring and hands each
// packet to the network interface (netdev) that represents that front-panel port.
#define RING 4
int ring_port[RING], ring_reason[RING], ring_len[RING], ring_full[RING];
int head = 0, tail = 0;
const char *netdev[5] = {"", "Ethernet0", "Ethernet4", "Ethernet8", "Ethernet12"};   // index = ASIC port
const char *reason[3] = {"lldp", "arp_req", "bgp"};
int rx_count[5];

int asic_rx(int port, int why, int len) {        // "hardware" side: fill a descriptor
    if (ring_full[head]) return 0;               // ring full: the packet is lost
    ring_port[head] = port; ring_reason[head] = why; ring_len[head] = len;
    ring_full[head] = 1;
    head = (head + 1) % RING;
    return 1;
}

void driver_poll(void) {                         // driver side: drain the ring
    while (ring_full[tail]) {
        int p = ring_port[tail];
        rx_count[p]++;
        printf("rx %-10s %4d bytes, reason %s\\n", netdev[p], ring_len[tail], reason[ring_reason[tail]]);
        ring_full[tail] = 0;                     // give the descriptor back to the ASIC
        tail = (tail + 1) % RING;
    }
}

void driver_tx(int port, int len) {              // CPU sends out of a specific port
    printf("tx %-10s %4d bytes: driver adds a header \\"send to ASIC port %d\\"\\n", netdev[port], len, port);
}

int main(void) {
    asic_rx(4, 0, 120);
    asic_rx(1, 1, 60);
    asic_rx(4, 2, 85);
    driver_poll();
    int lost = 0;
    for (int i = 0; i < 6; i++) lost += !asic_rx(2, 1, 60);   // a burst bigger than the ring
    printf("burst: %d lost because the ring was full\\n", lost);
    driver_poll();
    driver_tx(4, 90);
    return 0;
}
`, note: 'A model: asic_rx plays the hardware filling the RX ring, driver_poll plays the kernel module draining it. Watch head and tail move around the ring, and the burst that overflows a 4-entry ring.' },
    internals: [
      "**Port map.** The port-to-netdev mapping comes from platform configuration. In SONiC, port_config.ini or platform.json lists each name (Ethernet0), its lanes and speed. orchagent, through syncd, creates a SAI port per entry and a NETDEV host interface per port with that name. The step of 4 in names like Ethernet4 is a naming convention tied to lane numbering on many platforms, not a hardware rule.",
      "**RX path.** The RX path is a classic NIC-style driver: DMA descriptor rings, interrupts or polling (NAPI), skb allocation, then netif_receive_skb into the stack (Modules 13 and 14). The CPU port has several queues (the CoPP CPU queues), and the driver can map them to separate rings so high-priority traffic is processed first.",
      "**Other channels.** Not every trapped packet needs a netdev. Sampled packets for sFlow go to the psample generic netlink family instead (SAI_HOSTIF_TYPE_GENETLINK), and some traps can be delivered to user space through a file descriptor. SAI host interface table entries (SAI_OBJECT_TYPE_HOSTIF_TABLE_ENTRY) choose the channel per trap.",
      "**Two models.** Two models exist side by side. In SONiC, the netdevs are mainly packet I/O: daemons read routes and neighbors from the kernel and program them through SAI. In switchdev (upstream Linux), the kernel itself is the control plane: adding a route or a bridge port on the netdev makes the driver program the ASIC. Both give the operator \"Linux interfaces\", with different paths to the hardware.",
    ],
    experiments: [
      'In the program, make RING 8. How many packets of the burst are lost now?',
      'Call driver_poll() inside the burst loop after every asic_rx. What does that show about polling frequency and ring size?',
      'Add a fourth reason "ttl_error" to the reason array and deliver one packet with it from port 3. Which netdev receives it?',
    ],
    debug: {
      brief: 'After a driver change, LLDP shows the wrong neighbors on every port: what is plugged into Ethernet0 appears on Ethernet4. Step the delivery code.',
      code: `#include <stdio.h>

// ASIC ports are numbered from 1; netdev names come from the port map (Ethernet0 = port 1).
const char *netdev[4] = {"Ethernet0", "Ethernet4", "Ethernet8", "Ethernet12"};

void deliver(int asic_port, const char *what) {
    printf("%s from ASIC port %d -> %s\\n", what, asic_port, netdev[asic_port % 4]);
}

int main(void) {
    deliver(1, "LLDP");
    deliver(2, "LLDP");
    deliver(4, "LLDP");
    return 0;
}
`,
      hint: 'ASIC ports are numbered from 1, the netdev array from 0.',
      rootCause: 'netdev[asic_port % 4] maps port 1 to index 1 (Ethernet4), port 2 to Ethernet8 and port 4 to index 0 (Ethernet0): an off-by-one between 1-based ASIC port numbers and the 0-based array. Every packet is delivered to the neighbor\'s interface.',
      fix: 'Index with netdev[asic_port - 1], or better, keep an explicit table from ASIC port to netdev built from the port map, so numbering conventions do not leak into the code.',
    },
    quiz: [
      { q: 'tcpdump on Ethernet0 on a hardware switch shows ARP and LLDP but not the bulk of the traffic routed through that port. Why?', options: ['Only packets trapped or copied to the CPU reach the netdev; transit traffic stays in the ASIC', 'tcpdump is broken on switches', 'Routed traffic is encrypted', 'The netdev is down'], answer: 0, explain: 'The netdev carries the CPU\'s packets; forwarding happens in hardware.' },
      { q: 'What does the metadata header on a packet from the ASIC to the CPU carry, at minimum?', options: ['The source port and the reason (CPU code)', 'The destination IP', 'The CPU core number', 'The FDB table'], answer: 0, explain: 'The driver needs the source port to pick the netdev, and the reason to dispatch.' },
      { q: 'Which SAI host interface type is used to create Ethernet0-style interfaces?', options: ['SAI_HOSTIF_TYPE_NETDEV', 'SAI_HOSTIF_TYPE_FD', 'SAI_HOSTIF_TYPE_GENETLINK', 'SAI_HOSTIF_TYPE_PORT'], answer: 0, explain: 'NETDEV creates a kernel network interface, named with SAI_HOSTIF_ATTR_NAME.' },
    ],
    practical: { task: 'Which kernel module name does the Broadcom init script in this source tree load for packet I/O with netdevs on older chips (the one with "knet" in its name, not the callback one)?', accept: ['linux-bcm-knet', 'linux_bcm_knet'], hint: 'linux-...-knet.', explain: 'linux-bcm-knet creates the netdevs and moves packets between them and the ASIC; linux-knet-cb is a separate callback module that hooks into KNET.' },
    revisitedIn: ['m15-lab'],
  }),

  // ------------------------------------------------------------------ 16
  L({
    id: 'm15-lab', title: 'Lab: interactive switch ASIC simulator', level: 'advanced',
    summary: 'Configure VLANs, FDB entries, routes, neighbors and ACLs, inject any packet, and follow it through every stage of a switch pipeline to its fate: forwarded, flooded, dropped or trapped to the CPU.',
    prerequisites: ['m15-vlan', 'm15-l3', 'm15-acl', 'm15-copp'],
    intro: [
      "This lab puts the whole module together. The simulator models a 4-port switch ASIC with this module's generic pipeline: **parser → ingress VLAN → L2 FDB → router MAC → L3 LPM → next hop → ACL TCAM → policer → queue → egress VLAN → output**. Each box is one **pipeline stage**. It is a teaching model, not any vendor's chip. Real chips run lookups in parallel and differ in order, but every decision here is one a real switch makes.",
      "The starting configuration: VLAN 10 (p1, p2 untagged, p4 tagged, interface 10.0.10.1/24) and VLAN 20 (p3 untagged, p4 tagged, interface 10.0.20.1/24); each VLAN interface is an **SVI**. Router MAC 02:00:00:00:00:aa. A default route via 10.0.20.254 (behind trunk p4), 192.168.0.0/16 via 10.0.20.13, and a **blackhole** for 172.16.0.0/12. An ACL that denies telnet into VLAN 20 and polices UDP from VLAN 10. All of it is editable in the configuration panel, in a CLI-like text form.",
      "Step each injected packet through the stages. The active box is highlighted, and a symbol shows the stage's result (✓ hit, + learned, ? miss, ⇉ flood, ✕ drop, ↑ to CPU, – skipped). The tables that stage consulted are shown, with the matched row marked ▶, and the metadata panel shows what the pipeline knows so far. The last step states the packet's **fate** and the reason, including the CoPP group and CPU queue for trapped packets. A routed packet also gets the egress **rewrite** of its MACs and TTL.",
      "Work through the presets first, then write your own: a frame from a MAC that does not exist yet, a routed packet with TTL 2, a telnet that a new ACL rule permits, a VLAN that only exists on the trunk. Learned MACs and policer tokens persist between injections, just like the state in a real chip.",
    ],
    terms: [
      { term: 'Pipeline stage', meaning: 'One box in the simulator: a lookup in one table, or one decision.' },
      { term: 'Fate', meaning: 'What finally happens to the packet: forward, flood, drop or trap/copy to the CPU.' },
      { term: 'SVI', meaning: 'Switch virtual interface: a VLAN with an IP address (Vlan10), used for routing between VLANs.' },
      { term: 'Blackhole', meaning: 'A route whose action is drop.' },
      { term: 'Rewrite', meaning: 'The MAC and TTL changes applied to routed packets on egress.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'l2-unknown' }, caption: 'The full simulator. Pick a preset or edit the packet fields, press Inject, then step. Open "Switch configuration" to change VLANs, FDB, routes, neighbors and ACL rules (Apply), and use "1 second passes" to refill policers.' },
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>

/* A compact MODEL of a switch pipeline in C, mirroring the simulator lab:
 * ingress VLAN -> FDB (learn + lookup) -> router MAC -> LPM -> neighbor -> ACL -> egress tagging.
 * Example tables; real ASICs do these lookups in hardware stages, several in parallel. */

#define ROUTER_MAC 0x0200000000aaULL
struct pkt { int in_port, tag_vid; uint64_t dst, src; uint32_t dst_ip; int proto, dport, ttl; };
struct fdb { int vid; uint64_t mac; int port; } fdb[16] = {
    {10, 0x020000000002ULL, 2}, {20, 0x020000000003ULL, 3}, {20, 0x0200000000feULL, 4} };
int fdb_n = 3;
struct vlan { int vid; uint32_t member, untagged; } vlans[2] = {
    {10, 1u << 1 | 1u << 2 | 1u << 4, 1u << 1 | 1u << 2},
    {20, 1u << 3 | 1u << 4, 1u << 3} };
struct route { uint32_t prefix; int len; uint32_t nh; } routes[3] = {
    {0x0a000a00, 24, 0}, {0x0a001400, 24, 0}, {0x00000000, 0, 0x0a0014fe} };   /* nh 0 = connected */
struct nbr { uint32_t ip; uint64_t mac; int vid; } nbrs[2] = {
    {0x0a00140d, 0x020000000003ULL, 20}, {0x0a0014fe, 0x0200000000feULL, 20} };
struct acl { int prio; int proto, dport; int deny; } acls[1] = { {30, 6, 23, 1} };

static struct vlan *find_vlan(int vid) {
    for (int i = 0; i < 2; i++) if (vlans[i].vid == vid) return &vlans[i];
    return NULL;
}
static int fdb_find(int vid, uint64_t mac) {
    for (int i = 0; i < fdb_n; i++) if (fdb[i].vid == vid && fdb[i].mac == mac) return i;
    return -1;
}
static uint32_t mask(int len) { return len ? 0xffffffffu << (32 - len) : 0; }

static void out(int port, int vid) {
    struct vlan *v = find_vlan(vid);
    printf(" p%d%s", port, (v->untagged >> port) & 1 ? "(untagged)" : "(tagged)");
}

static void process(const struct pkt *p) {
    printf("in p%d: ", p->in_port);
    int vid = p->tag_vid;
    if (vid == 0)                                   /* untagged: PVID = the VLAN where the port is untagged */
        for (int i = 0; i < 2; i++) if ((vlans[i].untagged >> p->in_port) & 1) vid = vlans[i].vid;
    struct vlan *v = find_vlan(vid);
    if (!v || !((v->member >> p->in_port) & 1)) { printf("DROP ingress VLAN filter\\n"); return; }
    if (fdb_find(vid, p->src) < 0) { fdb[fdb_n++] = (struct fdb){vid, p->src, p->in_port}; printf("learn; "); }

    if (p->dst != ROUTER_MAC) {                     /* bridge */
        int f = fdb_find(vid, p->dst);
        if (f >= 0) { printf("bridge VLAN %d ->", vid); out(fdb[f].port, vid); printf("\\n"); return; }
        printf("flood VLAN %d ->", vid);
        for (int port = 1; port <= 4; port++)
            if (port != p->in_port && ((v->member >> port) & 1)) out(port, vid);
        printf("\\n");
        return;
    }
    if (p->ttl <= 1) { printf("TRAP ttl_error\\n"); return; }
    int best = -1;                                  /* longest prefix match */
    for (int i = 0; i < 3; i++)
        if ((p->dst_ip & mask(routes[i].len)) == routes[i].prefix && (best < 0 || routes[i].len > routes[best].len)) best = i;
    uint32_t nh = routes[best].nh ? routes[best].nh : p->dst_ip;
    int n = -1;
    for (int i = 0; i < 2; i++) if (nbrs[i].ip == nh) n = i;
    if (n < 0) { printf("TRAP neighbor_miss for %08x\\n", nh); return; }
    for (int i = 0; i < 1; i++)
        if (acls[i].proto == p->proto && acls[i].dport == p->dport && acls[i].deny) { printf("DROP by ACL (prio %d)\\n", acls[i].prio); return; }
    int f = fdb_find(nbrs[n].vid, nbrs[n].mac);
    printf("route /%d via %08x, TTL %d -> %d, VLAN %d ->", routes[best].len, nh, p->ttl, p->ttl - 1, nbrs[n].vid);
    out(fdb[f].port, nbrs[n].vid);
    printf("\\n");
}

int main(void) {
    struct pkt pk[6] = {
        {1, 0, 0x020000000004ULL, 0x020000000001ULL, 0x0a000a0e, 1, 0, 64},    /* unknown unicast */
        {1, 0, 0x020000000002ULL, 0x020000000001ULL, 0x0a000a0c, 1, 0, 64},    /* known unicast */
        {1, 20, 0x020000000002ULL, 0x020000000001ULL, 0x0a000a0c, 1, 0, 64},   /* wrong VLAN tag */
        {1, 0, ROUTER_MAC, 0x020000000001ULL, 0x0a00140d, 6, 443, 64},          /* routed */
        {1, 0, ROUTER_MAC, 0x020000000001ULL, 0x08080808, 6, 23, 64},           /* telnet: ACL */
        {1, 0, ROUTER_MAC, 0x020000000001ULL, 0x0a001463, 1, 0, 64},            /* neighbor miss */
    };
    for (int i = 0; i < 6; i++) process(&pk[i]);
    printf("FDB now has %d entries\\n", fdb_n);
    return 0;
}
`, note: 'The same pipeline as a compact C model with structs, compiled by gcc. Step into process() for each of the six packets and compare each line of output with what the simulator shows for the matching preset.' },
    internals: [
      "**Tables.** Each stage in the simulator corresponds to a real table type from this module: VLAN membership is a direct-indexed table (lesson 8), the FDB an exact-match hash table (lesson 7), router MAC an exact or ternary match (lesson 9), routes LPM, neighbors exact match, the ACL a TCAM (lessons 6 and 10), the policer and CoPP buckets SRAM records (lessons 10 and 12), queues in the traffic manager (lesson 11).",
      "**Order.** The order is one plausible design. In real chips the FDB lookup, router MAC check and some ACL lookups run in parallel, and a final resolution step combines their results with fixed priorities. For example: an ACL deny overrides a route, a trap overrides forwarding, a copy adds a CPU copy without changing forwarding. The simulator applies these same priorities sequentially.",
      "**Simplifications.** Several simplifications are deliberate: IPv4 only; one ingress ACL; packet-based policers; a DSCP >> 3 queue map; no STP, LAG, multicast routing, tunnels or IPv6; and a neighbor whose MAC is missing from the FDB is simply dropped (chips differ here). Each of these is a real feature you will meet in SONiC (Module 16).",
      "**SONiC view.** The SONiC view of the same configuration: VLAN and VLAN_MEMBER tables for the VLAN lines, VLAN_INTERFACE for the SVI addresses, ROUTE_TABLE entries from BGP or static routes, NEIGH_TABLE from the kernel's ARP, ACL_TABLE and ACL_RULE for the ACL, COPP_GROUP and COPP_TRAP for the traps, each turned by orchagent and syncd into the SAI objects named in the earlier lessons.",
    ],
    experiments: [
      'Inject "Unknown unicast (flood)", then make the reply (in port p4, tag 10, src 02:00:00:00:00:04, dst 02:00:00:00:00:01). Then inject the first packet again: what changed at the L2 stage, and why?',
      'Change "TTL 1 (trap)" to TTL 2 and inject. Where does it go, and what TTL does it leave with?',
      'Add the ACL line "prio 40 permit src 10.0.10.11/32 dst any proto tcp dport 23 # admin telnet", apply, and inject "ACL deny (telnet)". Which rule matches now?',
      'Make VLAN 30 exist only on the trunk ("vlan 30: 4t"), then inject a frame tagged 30 on p4 to an unknown MAC. Where is it flooded?',
    ],
    debug: {
      brief: 'In a pipeline model, the ACL correctly detects telnet and sets the action to DROP, but the packet is forwarded anyway. Step it.',
      code: `#include <stdio.h>

#define FORWARD 0
#define DROP    1

int main(void) {
    int dport = 23;                    // telnet, which the ACL must block
    int action = FORWARD, out_port = -1;

    // ACL stage
    if (dport == 23) action = DROP;

    // routing stage: found a route and a neighbor
    out_port = 3;
    action = FORWARD;

    printf("decision: %s, port %d\\n", action == DROP ? "drop" : "forward", out_port);
    return 0;
}
`,
      hint: 'Look at what the routing stage does to action after the ACL stage.',
      rootCause: 'The routing stage unconditionally writes action = FORWARD after the ACL stage has set DROP, so the later stage overwrites the earlier decision. Real pipelines avoid this with a defined resolution order: a drop or trap from an ACL takes precedence over the forwarding result.',
      fix: 'Keep separate results (acl_action, fwd_port) and resolve them at the end: if (acl_action == DROP) drop; else forward to fwd_port. Or let later stages only fill in fields that are still unset.',
    },
    quiz: [
      { q: 'In the simulator, an untagged frame enters p2 with destination MAC 02:00:00:00:00:aa and destination IP 10.0.20.13. Which stages consult a table before egress?', options: ['VLAN, FDB (learning), router MAC, LPM, next hop/neighbor, ACL', 'Only the FDB', 'VLAN and FDB only', 'Only LPM'], answer: 0, explain: 'It is routed: VLAN (PVID 10), source learning, router MAC hit, route lookup, neighbor lookup, ACL.' },
      { q: 'A frame tagged VLAN 10 arrives on p3 (an untagged member of VLAN 20 only). What is its fate?', options: ['Dropped by the ingress VLAN filter', 'Flooded in VLAN 10', 'Flooded in VLAN 20', 'Trapped to the CPU'], answer: 0, explain: 'p3 is not a tagged member of VLAN 10.' },
      { q: 'An ARP request (broadcast) enters p1. What does the simulator show as its fate?', options: ['Flooded to p2 and p4 (tagged) plus a copy to the CPU on queue 4', 'Trapped to the CPU only', 'Dropped', 'Forwarded to the router MAC'], answer: 0, explain: 'ARP requests are flooded and copied (queue4_group2, action copy).' },
    ],
    practical: { task: 'In the simulator, which CPU queue does a BGP packet addressed to the switch use? (a number)', accept: ['4', 'queue 4', 'q4'], hint: 'Its trap group is queue4_group1.', explain: 'BGP is in queue4_group1, which uses CPU queue 4 (SONiC default CoPP configuration).' },
  }),
];
