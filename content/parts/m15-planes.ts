import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-planes split into 2 one-idea lessons: the control plane, the data plane.
// Programs are user-space C MODELS (a best-route chooser that programs a table; a lookup-only fast path
// with a trap queue) and run in the simulator. SONiC names used (SAI, orchagent, syncd) were checked against
// public upstream sonic-net/sonic-swss, sonic-net/sonic-sairedis and opencomputeproject/SAI.
export const parts: Lesson[] = [
  L({
    id: 'm15-planes.1', title: 'Control plane',
    summary: 'The control plane is software on the switch CPU. It runs protocols and configuration, decides what the forwarding tables should contain, and programs only the results into the ASIC.',
    prerequisites: ['m15-arch'],
    intro: [
      "A switch does two very different jobs. One handles each packet: look up, decide, forward. The other decides **what the tables should contain**. That second job is the **control plane**, the switch's brain. It runs routing protocols such as BGP, learns neighbors' MAC addresses with ARP, takes configuration from the operator, and computes the forwarding state: which prefix goes to which next hop, which VLANs exist, which ACL rules apply.",
      "The control plane is software on the switch's CPU. **It acts once per change, not once per packet** (a new route, a neighbor that moved, a configuration edit), so it can afford to be slow. It has what the ASIC lacks: plenty of memory, timers and arbitrary program logic. It keeps every route it knows in the **RIB**, alternatives included, and picks the best one, for example by the lowest **metric**.",
      "Only the results go **down** into the ASIC. To **program (a table)** is to write entries into the hardware through a driver and the chip vendor's SDK. In SONiC (Module 16) this goes through **SAI**, the Switch Abstraction Interface, an open API published by the Open Compute Project. Operators reach the control plane through the **management plane**: SSH, the CLI, REST or gNMI APIs, SNMP and logging, which also run on the CPU.",
    ],
    terms: [
      { term: 'Control plane', meaning: 'Software that computes the forwarding state (routes, neighbors, MAC entries, ACLs) and writes it into the data plane.' },
      { term: 'Management plane', meaning: 'Operator access and configuration: CLI, SSH, APIs, SNMP, logging.' },
      { term: 'Program (a table)', meaning: 'Write entries into the ASIC\'s tables through the driver/SDK.' },
      { term: 'RIB', meaning: 'Routing information base: every route the software knows, including alternatives that are not used.' },
      { term: 'Metric', meaning: 'A cost attached to a route. When several routes reach the same destination, the lower cost wins (in this model).' },
      { term: 'SAI', meaning: 'Switch Abstraction Interface: a vendor-independent C API for programming switch ASICs, published by the Open Compute Project and used by SONiC.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space model of the control plane: software learns candidate routes, keeps the
// best (lowest metric) per destination, and writes only changed results to the hardware.
#define DESTS 3
int hw_port[DESTS] = {-1, -1, -1};       // the "ASIC" table: destination -> port
int best_metric[DESTS] = {999, 999, 999};
int writes = 0;

void cp_learn(int dest, int port, int metric) {    // a protocol message arrives
    printf("learn: dest %d via port %d metric %d", dest, port, metric);
    if (metric >= best_metric[dest]) { printf(" -> not better, hardware untouched\\n"); return; }
    best_metric[dest] = metric;
    hw_port[dest] = port;                          // program the hardware
    writes++;
    printf(" -> program hw[%d] = port %d\\n", dest, port);
}

int main(void) {
    cp_learn(0, 1, 20); cp_learn(0, 2, 10); cp_learn(0, 3, 30);
    cp_learn(1, 4, 5);  cp_learn(1, 1, 5);
    printf("5 messages, %d hardware writes; hw = %d %d %d\\n",
           writes, hw_port[0], hw_port[1], hw_port[2]);
    return 0;
}
`, note: 'A model, not a routing daemon. best_metric is the software\'s own knowledge; hw_port stands for the ASIC table. Watch writes: only 3 of the 5 messages change the hardware, and destination 2 is never programmed (-1).' },
    internals: [
      "**Decide.** The tables in the ASIC are a **cache of decisions** made by software. A routing daemon may know thousands of routes with attributes and alternatives. The ASIC only gets the result for each prefix: a next hop (or group of next hops), drop, or send to the CPU.",
      "**Pass down.** In SONiC the path down is a chain of processes. The results of the protocol daemons are written into Redis databases, **orchagent** turns them into SAI objects, and **syncd** calls the vendor's SAI library, which writes the chip.",
      "**Write.** Programming is not instant. Writing an entry passes through several software layers and a PCIe transfer, and some tables need other entries moved first (a TCAM keeps rows in priority order). Switches aim to program thousands of entries per second, not millions, and the design lets the data plane keep forwarding with the old entries while new ones are written.",
      "**Variants.** Some designs move part of the control plane elsewhere. In SDN (software-defined networking) a central controller computes tables for many switches; OpenFlow was an early protocol for this. And MAC learning is usually done by the hardware itself, a small piece of control inside the data plane, with notifications to the CPU so software stays in sync.",
    ],
    experiments: [
      'Example 1: destination 0 gets three routes. Metric 20 is programmed, metric 10 replaces it (a second write), and metric 30 is ignored. The ASIC ends up with port 2, the best route, and never sees the others.',
      'Example 2: destination 1 gets two routes with equal metric 5. The second is "not better" (the test is >=), so the hardware keeps port 4 and there is no write. A real router might instead install both as equal-cost paths.',
      'Example 3: add cp_learn(2, 4, 50); before the final printf. Destination 2 had no route (best_metric 999), so it is programmed: writes becomes 4 and hw becomes 2 4 4. (The "5 messages" text is fixed in the printf.)',
      'Change the test to metric > best_metric[dest]. Which message now causes an extra hardware write?',
    ],
    debug: {
      brief: 'The control plane "programs" a route and prints that the table has one entry, but the hardware still shows no entry. Step it and explain.',
      code: `#include <stdio.h>

struct table { int port[4]; int used; };

/* control plane: install a route into the hardware table */
void cp_program(struct table t, int dest, int port) {
    t.port[dest] = port;
    t.used++;
    printf("programmed dest %d -> port %d (table now has %d entries)\\n", dest, port, t.used);
}

int main(void) {
    struct table hw = { {-1, -1, -1, -1}, 0 };
    cp_program(hw, 2, 3);
    printf("hardware: dest 2 -> port %d, %d entries\\n", hw.port[2], hw.used);
    return 0;
}
`,
      hint: 'What does cp_program receive: the table, or a copy of it?',
      rootCause: 'In C a struct argument is passed by value. cp_program fills in a copy that disappears when it returns, so hw in main still has port -1 and 0 entries. Real control planes have the same class of bug when software updates its own copy of the state but never pushes it to the hardware.',
      fix: 'Pass a pointer: void cp_program(struct table *t, int dest, int port) { t->port[dest] = port; t->used++; ... } and call cp_program(&hw, 2, 3).',
    },
    quiz: [
      { q: 'BGP decides that 10.1.0.0/16 should go via 10.0.0.2. Who forwards the packets to 10.1.2.3?', options: ['The ASIC, using the route the control plane installed', 'The BGP daemon, for each packet', 'The CPU kernel, for each packet', 'The management plane'], answer: 0, explain: 'The control plane computes the route once and installs it; the data plane uses it for every packet.' },
      { q: 'In the model, cp_learn(2, 4, 50); is added before the final printf. How many hardware writes are reported?', options: ['4', '3', '6', '5'], answer: 0, explain: 'Destination 2 had no route, so the new one is programmed: 3 + 1 = 4.' },
      { q: 'Why can the control plane run in ordinary software on a modest CPU?', options: ['It acts once per change (route, neighbor, configuration), not once per packet', 'It never runs while packets are flowing', 'It only handles packets larger than 1500 bytes', 'Because the CPU is faster than the ASIC'], answer: 0, explain: 'Routes change thousands of times per second at most; packets arrive hundreds of millions of times per second.' },
      { q: 'An operator logs in with SSH and changes a VLAN. Which plane is the SSH session part of?', options: ['The management plane', 'The data plane', 'The control plane\'s routing protocol', 'The ASIC pipeline'], answer: 0, explain: 'SSH, CLI, APIs and SNMP are the management plane. The configuration change it makes is then turned into table entries by the control plane.' },
    ],
    practical: { task: 'In which plane does a routing protocol such as BGP run: data, control or management?', accept: ['control', 'control plane', 'the control plane'], hint: 'It computes the tables.', explain: 'BGP exchanges routes and computes forwarding state: control plane.' },
  }),

  L({
    id: 'm15-planes.2', title: 'Data plane',
    summary: 'The data plane forwards each packet with table lookups only. What it cannot handle, it traps or copies to the CPU: a narrow, rate-limited slow path.',
    prerequisites: ['m15-planes.1'],
    intro: [
      "The **data plane** (also called the forwarding plane) handles every packet. In a switch it is the ASIC, the switch's muscle. For each packet it does only fast, fixed work: look fields up in the tables the control plane programmed, and apply the stored action: forward to a port, drop, change a field, count.",
      "A packet that finds a matching entry stays entirely in hardware. Some packets need software: a BGP or LLDP message addressed to the switch itself, an ARP request, a packet whose TTL runs out, or a routed packet whose next hop has no MAC address yet. The data plane sends those **up** to the CPU. That split is **fast path / slow path**.",
      "There are two ways up. A **trap** sends the packet to the CPU instead of forwarding it. A **copy (to CPU)** forwards it normally and also sends a copy to the CPU. Sending a packet to the CPU is informally called a **punt**. The CPU is far slower than the ASIC, so **CoPP** (control-plane policing) rate-limits everything sent up.",
      "**The data plane never runs control-plane logic itself.** It hands the packet over and keeps forwarding other packets. The control plane deals with it later, for example by resolving the missing neighbor and programming the hardware, so the next packets for that address stay on the fast path.",
    ],
    terms: [
      { term: 'Data plane', meaning: 'The part that forwards each packet using tables. In a switch: the ASIC. Also called the forwarding plane.' },
      { term: 'Fast path / slow path', meaning: 'Fast path: handled entirely in hardware. Slow path: needs the CPU software, thousands of times slower.' },
      { term: 'Trap', meaning: 'Send a packet to the CPU instead of forwarding it.' },
      { term: 'Copy (to CPU)', meaning: 'Forward a packet normally and also send a copy to the CPU.' },
      { term: 'Punt', meaning: 'Informal word for sending a packet from the data plane to the CPU.' },
      { term: 'CoPP', meaning: 'Control-plane policing: rate limits on the packets trapped or copied to the CPU.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'nbr-miss' }, caption: 'A routed packet whose next hop has no ARP entry: the data plane cannot finish, so it traps the packet to the CPU (neighbor_miss). Then try "Routed between VLANs", where every table is already programmed and nothing reaches the CPU.' },
    program: { code: `#include <stdio.h>

// A user-space model. Data plane: per packet, only a lookup; a miss is trapped to the CPU
// and the address marked pending. Control plane: runs now and then and programs entries.
int hw_port[16], pending[16];             // indexed by the last byte of the IP; 0 = no entry

int dp_forward(int ip) {                  // data plane: lookup only
    if (hw_port[ip] == 0) pending[ip] = 1;    // trap: the CPU will see this packet
    return hw_port[ip];
}
void cp_run(void) {                       // control plane: software on the CPU
    for (int ip = 0; ip < 16; ip++)
        if (pending[ip]) {                // "ARP" says host .N is on port N % 4 + 1
            hw_port[ip] = ip % 4 + 1; pending[ip] = 0;
            printf("  control plane: programmed .%d -> port %d\\n", ip, hw_port[ip]);
        }
}
int main(void) {
    int pkts[8] = {5, 5, 7, 5, 7, 7, 5, 9};
    for (int i = 0; i < 8; i++) {
        if (i == 4) cp_run();
        int port = dp_forward(pkts[i]);
        if (port == 0) printf("packet to .%d: miss, trapped to CPU\\n", pkts[i]);
        else printf("packet to .%d: port %d\\n", pkts[i], port);
    }
    return 0;
}
`, note: 'A model, not a real chip. dp_forward never calls control-plane code: it only reads hw_port and marks a miss. Watch the first four packets miss (the CPU has not run yet), cp_run program .5 and .7 once each, and the later packets hit.' },
    internals: [
      "**Police.** The slow path is narrow on purpose. The CPU port and the CPU software can handle far fewer packets per second than the ASIC forwards, so every trap and copy goes through a **policer**: control-plane policing (CoPP), covered later in this module. Without it, a flood of ARP or TTL-expired packets could keep the CPU so busy that BGP keepalives are lost and routes are withdrawn.",
      "**Burst.** Misses for the same address arrive in bursts, as in the model: four packets to .5 and .7 reach the CPU before it has programmed anything. Real systems handle that window in different ways: drop the extra packets, hold a few while ARP resolves, or install a temporary entry that limits further traps. They never make the data plane wait for the CPU.",
      "**Deliver.** Trapped packets reach the CPU through the CPU port, usually by DMA over PCIe. Metadata says why the packet was sent (a reason code such as neighbor miss or TTL expired) and on which port it arrived. The CPU can also inject packets the other way, for example its own BGP or ARP replies.",
    ],
    experiments: [
      'Example 1: packets 0 to 3 (.5, .5, .7, .5) all miss, because cp_run has not run yet. dp_forward marks .5 and .7 pending; marking .5 again changes nothing.',
      'Example 2: cp_run programs .5 -> port 2 and .7 -> port 4, one write each, although .5 missed three times. Packets 4 to 6 then hit in hardware.',
      'Example 3: packet 7 goes to .9, which was never seen, so it misses and is marked pending. It would be programmed the next time cp_run runs. In total 5 of the 8 packets took the slow path.',
      'In the simulator, add a neighbor line "10.0.20.77 02:00:00:00:00:77 vlan 20" and an FDB line "vlan 20 02:00:00:00:00:77 port 3 static" to the configuration, apply it, and inject the neighbor-miss packet again. Where does it go now?',
    ],
    debug: {
      brief: 'A forwarding model counts its control-plane calls and finds one per packet, even though the table already has every entry. On a real switch this would put the CPU in the path of every packet. Step it.',
      code: `#include <stdio.h>

int hw_port[4] = {-1, 1, 3, -1};   // hardware table, already programmed
int cp_calls = 0;

int cp_best_port(int dest) {       // control plane: recompute the best route
    cp_calls++;                    // (in real life: thousands of instructions)
    return dest == 1 ? 1 : 3;
}

int dp_forward(int dest) {         // data plane: runs for every packet
    hw_port[dest] = cp_best_port(dest);   // "make sure the table is fresh"
    return hw_port[dest];
}

int main(void) {
    int pkts[8] = {1, 2, 1, 1, 2, 2, 1, 2};
    for (int i = 0; i < 8; i++) dp_forward(pkts[i]);
    printf("8 packets forwarded, control-plane calls: %d\\n", cp_calls);
    return 0;
}
`,
      hint: 'Which function should the per-packet path call, and which only when something changes?',
      rootCause: 'dp_forward calls the control-plane function cp_best_port for every packet, so the slow path runs 8 times for 8 packets. The table is already correct; recomputing it per packet only makes the fast path as slow as the software.',
      fix: 'Make dp_forward a pure lookup: return hw_port[dest]; and call the control-plane code only when routes change (or on a miss, through a trap), never per packet.',
    },
    quiz: [
      { q: 'Which of these packets is normally sent up to the switch CPU?', options: ['A BGP message addressed to the switch\'s own IP', 'A web request between two servers in different VLANs', 'A frame between two hosts in the same VLAN', 'A routed packet with TTL 64'], answer: 0, explain: 'Only packets the switch\'s own software must see are trapped. Transit traffic stays in hardware.' },
      { q: 'What is the difference between a trap and a copy?', options: ['A trap sends the packet to the CPU instead of forwarding it; a copy forwards it and also sends one to the CPU', 'A trap drops the packet; a copy forwards it', 'A trap is for IPv6 only', 'There is no difference'], answer: 0, explain: 'A copy keeps normal forwarding (for example a flooded ARP request) while the CPU also sees the packet.' },
      { q: 'In the program, how many of the 8 packets miss and are trapped to the CPU?', options: ['5', '4', '3', '8'], answer: 0, explain: 'The first four miss before cp_run runs, and the last one (.9) misses because it was never seen.' },
      { q: 'Why must the trap path to the CPU be rate-limited?', options: ['The CPU handles far fewer packets per second than the ASIC can send it', 'The PCIe bus cannot carry Ethernet frames', 'Traps are illegal without a policer', 'Because packets to the CPU are encrypted'], answer: 0, explain: 'A flood of trapped packets could starve the control-plane software; CoPP policers protect it.' },
    ],
    practical: { task: 'What informal word means sending a packet from the data plane up to the CPU? (one word)', accept: ['punt', 'punting', 'a punt'], hint: 'A football kick.', explain: 'To punt a packet is to hand it from the hardware to the CPU software.' },
  }),
];
