import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-pipelines split into 2 one-idea lessons: the ingress pipeline, the egress pipeline.
// Programs are user-space C MODELS (a stage list filling a metadata struct; per-copy egress on a struct
// passed by value) and run in the simulator. Pipeline facts are generic (RMT/PISA-style), vendor-neutral.
export const parts: Lesson[] = [
  L({
    id: 'm15-pipelines.1', title: 'Ingress pipeline',
    summary: 'The ingress pipeline runs on the input side, before the packet is queued, and decides where it goes. VLAN, bridge or route, output port, ACL verdict and queue are all written into metadata.',
    prerequisites: ['m15-arch'],
    intro: [
      "A packet crosses a switch chip in two halves. The first half, the **ingress pipeline**, belongs to the port the packet arrived on and runs **before** the packet is queued. **Ingress decides where the packet goes.**",
      "It is a fixed list of stages, each reading the parsed header fields. First, assign the packet to a **VLAN**: from its tag, or the port's default VLAN if it is untagged. Next, check whether the destination MAC is the **router MAC**, the switch's own MAC. That picks **bridge / route**: bridging is an L2 lookup of the destination MAC, routing is an L3 lookup of the destination IP and its next hop. An unknown destination MAC means a **flood** to the VLAN's other ports. Then apply the ingress **ACL**, which may drop the packet or send it to the CPU. Last, choose an output **queue** (traffic class), often from the packet's **DSCP** or priority bits.",
      "Ingress does not change the packet's bytes. It writes its decisions into **metadata**: information that travels with the packet but is not part of its headers, such as the output port, the output VLAN, a routed flag, a drop flag and the queue. The traffic manager uses the metadata to queue the packet.",
    ],
    terms: [
      { term: 'Ingress pipeline', meaning: 'Processing on the input side, before queuing: classification, lookups, forwarding decision, ingress ACL, queue choice.' },
      { term: 'Metadata', meaning: 'Information about the packet that is not in its headers (input port, chosen output port, queue, flags), carried between stages.' },
      { term: 'Router MAC', meaning: 'The switch\'s own MAC address for routing. A frame sent to it is routed; any other destination MAC is bridged.' },
      { term: 'Bridge / route', meaning: 'Bridge: forward within the VLAN by destination MAC. Route: forward between subnets by destination IP.' },
      { term: 'Flood', meaning: 'Send a frame to every port of its VLAN except the input port; used when the destination MAC is unknown.' },
      { term: 'DSCP', meaning: 'Differentiated Services Code Point: 6 bits in the IP header that mark a packet\'s traffic class.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'l3' }, caption: 'A packet routed from VLAN 10 to VLAN 20. Step the top row (ingress): VLAN assignment, the FDB, the router MAC check, the route and neighbor lookups and the ACL. Watch the metadata on the right fill in until it says "egress port p3".' },
    program: { code: `#include <stdio.h>

// A user-space model of an ingress pipeline: a fixed list of stages, each reading the
// parsed packet fields and adding to the metadata. The packet itself is not changed.
struct pkt  { int in_port, vlan, to_router_mac, dst_host, dport, dscp; };
struct meta { int vlan, out_port, routed, drop, queue; };

struct meta ingress(struct pkt p) {
    struct meta m = {0, 0, 0, 0, 0};
    m.vlan = p.vlan ? p.vlan : 10;                       // 1 VLAN: untagged -> port's VLAN 10
    if (p.to_router_mac) { m.routed = 1; m.vlan = 20; m.out_port = 3; }  // 2 router MAC + L3 lookup
    else m.out_port = p.dst_host == 2 ? 2 : 0;           // 3 L2 FDB: host 2 on port 2, else flood (0)
    if (m.routed && p.dport == 23) m.drop = 1;           // 4 ACL: no telnet into VLAN 20
    m.queue = p.dscp >> 3;                               // 5 queue from the DSCP class
    return m;
}

int main(void) {
    struct pkt in[4] = {{1, 0, 0, 2, 80, 0}, {1, 0, 0, 7, 80, 0}, {1, 0, 1, 13, 443, 46}, {1, 0, 1, 13, 23, 0}};
    for (int i = 0; i < 4; i++) {
        struct meta m = ingress(in[i]);
        printf("packet %d: vlan %d, out port %d, routed %d, drop %d, queue %d\\n",
               i, m.vlan, m.out_port, m.routed, m.drop, m.queue);
    }
    return 0;
}
`, note: 'A model with made-up tables written as if-statements. ingress receives the packet by value and returns only metadata. Watch m fill in stage by stage: packet 1 floods (out port 0), packet 2 is routed into queue 5, packet 3 is routed but dropped by the ACL.' },
    internals: [
      "**Order.** A typical ingress order in public descriptions and the P4 reference designs is: port and VLAN assignment → L2 lookup and MAC learning → router MAC check → L3 lookup → next hop → ingress ACL → policer → choose queue.",
      "**Merge.** Real chips run several lookups in parallel stages and merge the results with priorities: an ACL drop or a trap to the CPU beats a route.",
      "**Hand off.** The metadata is the only thing ingress hands on. In the P4 language it is called standard and user metadata; vendor chips have their own formats. It travels with the packet's descriptor through the traffic manager, which uses the output port and queue to place the packet, and replicates it if the output is a flood or multicast.",
      "**Wait for egress.** Ingress decides **where**, not **how** the packet looks on the wire. The new MAC addresses, the decremented TTL and the outgoing VLAN tag depend on the output port, so those changes wait for the egress half.",
    ],
    experiments: [
      'Example 1: packet 0 is untagged, so stage 1 gives it VLAN 10. Its destination is not the router MAC, so stage 3 does an L2 lookup: host 2 is on port 2. The metadata says vlan 10, out port 2, routed 0.',
      'Example 2: packet 2 is sent to the router MAC, so stage 2 routes it: output VLAN 20, port 3, routed 1. Its DSCP is 46 (often used for voice), and 46 >> 3 = 5 selects queue 5.',
      'Example 3: packet 3 is routed exactly like packet 2, but its TCP destination port is 23 (telnet), so the ACL stage sets drop = 1. The route lookup still found port 3. When the results are merged, the drop wins.',
      'Make packet 1 tagged with VLAN 30 (second field). Which stage changes its result? What should a real switch do with a VLAN tag that the input port is not a member of?',
    ],
    debug: {
      brief: 'An ingress model should drop telnet packets into VLAN 20. The ACL stage says "drop", yet the final result is "forward". Step it.',
      code: `#include <stdio.h>

#define FORWARD 0
#define DROP 1

// Ingress stages for one routed telnet packet (TCP port 23) into VLAN 20.
int main(void) {
    int dport = 23, action = FORWARD, out_port = 0;

    if (dport == 23) action = DROP;          // ACL stage: no telnet into VLAN 20
    printf("after ACL: action %s\\n", action == DROP ? "drop" : "forward");

    out_port = 3;                            // L3 stage: route found, VLAN 20 on port 3
    action = FORWARD;

    printf("result: %s via port %d\\n", action == DROP ? "drop" : "forward", out_port);
    return 0;
}
`,
      hint: 'Which stage writes action last?',
      rootCause: 'The L3 stage runs after the ACL and overwrites the shared action field with FORWARD. Stages that write the same metadata field must follow a priority rule; here the later stage silently wins and the ACL verdict is lost.',
      fix: 'Let the L3 stage write only out_port (the route result), and keep the drop decision: if (dport == 23) action = DROP; is the final word. Or merge explicitly: a drop from the ACL beats a forward from the route.',
    },
    quiz: [
      { q: 'Which decision is made in ingress?', options: ['The output port', 'Whether to add a VLAN tag on the output port', 'The final source MAC on the wire', 'The egress counter update'], answer: 0, explain: 'Ingress decides where; the per-port tagging and rewrites happen in egress.' },
      { q: 'In the program, a packet {1, 0, 0, 9, 80, 0} goes through ingress. What is its out port?', options: ['0 (flood)', '2', '3', '9'], answer: 0, explain: 'It is not sent to the router MAC, so it is bridged; host 9 is not in the model\'s FDB, so out_port is 0, meaning flood.' },
      { q: 'In the program, a packet {1, 0, 1, 13, 22, 48} goes through ingress. Which queue does it get?', options: ['6', '5', '0', '48'], answer: 0, explain: '48 >> 3 = 6. Port 22 is not blocked by the ACL, so drop stays 0.' },
      { q: 'How does ingress pass its decisions to the rest of the chip?', options: ['In metadata that travels with the packet\'s descriptor', 'By rewriting the packet\'s headers', 'Through the CPU', 'By sharing one table with egress'], answer: 0, explain: 'Ingress writes metadata (output port, queue, flags); the traffic manager and egress read it.' },
    ],
    practical: { task: 'In the model, a packet has DSCP 46. Which queue number does stage 5 (queue = dscp >> 3) choose?', accept: ['5', 'queue 5'], hint: '46 / 8, rounded down.', explain: '46 >> 3 = 5.' },
  }),

  L({
    id: 'm15-pipelines.2', title: 'Egress pipeline',
    summary: 'The egress pipeline runs per output port after scheduling, once for each copy of a packet, and decides how it leaves: VLAN tag, MAC and TTL rewrite for routed packets, egress ACL and counters.',
    prerequisites: ['m15-pipelines.1'],
    intro: [
      "The second half, the **egress pipeline**, belongs to the **output** port and runs **after** the traffic manager has scheduled the packet to leave. **Egress decides how the packet leaves.**",
      "Egress reads the metadata ingress wrote and applies the output port's own settings. It adds or removes the VLAN tag, because each port is a **tagged / untagged member** of the VLAN: the same VLAN can be tagged on one port and untagged on another. For routed packets it will **rewrite** the headers: the source MAC becomes the router's MAC, the destination MAC becomes the next hop's MAC, and the **TTL** drops by one. It can also apply an **egress ACL** and update per-port counters.",
      "A flood or a multicast must leave on several ports. The traffic manager makes the copies (**replication**): ingress ran once, but **egress runs once for each copy**, and each copy is changed only for its own port. That is why the per-port changes wait until egress. Before replication, one packet would have to look right on every port at once.",
    ],
    terms: [
      { term: 'Egress pipeline', meaning: 'Processing on the output side, after scheduling: tagging, header rewrite, egress ACL, egress counters.' },
      { term: 'Replication', meaning: 'Making several copies of a packet for flooding or multicast, done by the traffic manager. Each copy then runs egress separately.' },
      { term: 'Rewrite', meaning: 'Changing header fields on the way out: MAC addresses and TTL for routed packets, the VLAN tag.' },
      { term: 'TTL', meaning: 'Time to live: an IPv4 field each router decrements by 1; a packet that would reach 0 is not forwarded.' },
      { term: 'Tagged / untagged member', meaning: 'A port that sends a VLAN\'s frames with an 802.1Q tag (tagged) or without one (untagged).' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'l2-unknown' }, caption: 'Unknown unicast in VLAN 10: one ingress decision (flood), then one egress pass per copy. Step the bottom row and compare the copies: which port gets a tagged frame, and why?' },
    program: { code: `#include <stdio.h>

// A user-space model of the egress pipeline. The traffic manager hands egress one COPY
// of the packet per output port; egress changes only that copy, using that port's settings.
struct pkt { int tag, src_mac, ttl; };               // tag 0 = untagged
#define ROUTER_MAC 0xaa

void egress(struct pkt c, int port, int tagged, int vlan, int routed) {
    if (routed) { c.src_mac = ROUTER_MAC; c.ttl--; }   // routed: rewrite MAC, TTL - 1
    c.tag = tagged ? vlan : 0;                          // this port's VLAN membership
    printf("  port %d: tag %2d, src MAC 0x%02x, TTL %d\\n", port, c.tag, c.src_mac, c.ttl);
}

int main(void) {
    struct pkt p = {0, 0x01, 64};                       // as received, untagged
    printf("flood in VLAN 10 (bridged):\\n");
    int ports[2] = {2, 4}, tagged[2] = {0, 1};
    for (int i = 0; i < 2; i++) egress(p, ports[i], tagged[i], 10, 0);
    printf("routed to VLAN 20:\\n");
    egress(p, 3, 0, 20, 1);
    printf("original: tag %d, src MAC 0x%02x, TTL %d\\n", p.tag, p.src_mac, p.ttl);
    return 0;
}
`, note: 'A model: struct pkt is passed by value, so each call to egress works on its own copy, like a replicated packet. Watch the two flood copies differ only in the tag, the routed copy get the router MAC and TTL 63, and the original stay unchanged.' },
    internals: [
      "**Queue and copy.** The traffic manager holds the packet's descriptor in the queue chosen by ingress, replicates it for flood or multicast, enforces buffer limits and runs the scheduler.",
      "**Read out.** Only when the scheduler picks a copy does that copy's egress processing start. Copies share the same stored bytes in the buffer, and each one's differences are applied as it is read out.",
      "**Rewrite.** Egress rewrites are what make routing visible on the wire: new destination and source MACs, TTL minus one, and an updated IPv4 header checksum (RFC 791). The checksum is usually updated incrementally from the old value and the changed field (RFC 1624) instead of being summed over the whole header again. Bridged packets keep their MACs and TTL; only the tag may change.",
      "**Once only.** A header field must be rewritten in exactly one place. If both ingress and egress decrement the TTL, every routed hop subtracts 2. Mirroring (sending a copy to an analyser port) can be done at ingress or at egress, and the mirrored copy carries metadata saying which.",
    ],
    experiments: [
      'Example 1: the flood copies. Port 2 is an untagged member of VLAN 10, so its copy leaves with tag 0. Port 4 is a tagged member, so its copy gets tag 10. Both keep src MAC 0x01 and TTL 64, because bridging does not rewrite them.',
      'Example 2: the routed copy to port 3. Its src MAC becomes 0xaa (the router MAC) and its TTL becomes 63. Port 3 is an untagged member of VLAN 20, so it leaves untagged.',
      'Example 3: the last line prints the original p: tag 0, src MAC 0x01, TTL 64. Each egress call changed only its own copy, just as replicated copies in the chip do not affect each other.',
      'Change egress to take struct pkt *c (using c->) and pass &p. What does the last line print now, and why would that be wrong for copies of one packet?',
    ],
    debug: {
      brief: 'A frame flooded in VLAN 10 should leave untagged on port 2 (an untagged member) and tagged on port 4 (a trunk). Both copies leave tagged. Step it.',
      code: `#include <stdio.h>

struct pkt { int tag; };                 // 0 = untagged, else the VLAN ID

int main(void) {
    struct pkt p = {0};                  // received untagged on port 1, VLAN 10
    int ports[2] = {2, 4}, tagged[2] = {0, 1};   // port 2: untagged member, port 4: tagged

    p.tag = 10;                          // ingress: port 4 is a trunk, so tag the frame now

    for (int i = 0; i < 2; i++) {        // traffic manager: one copy per port, then egress
        struct pkt c = p;
        if (tagged[i]) c.tag = 10;
        printf("port %d: %s\\n", ports[i], c.tag ? "tagged, VID 10" : "untagged");
    }
    return 0;
}
`,
      hint: 'When is the tag added, before or after the copies are made?',
      rootCause: 'The tag, a per-port rewrite, is applied at ingress before replication, so every copy inherits it. Egress only adds a tag and never removes one, so port 2 also sends a tagged frame, which a host on an access port may not accept.',
      fix: 'Do not touch the tag at ingress. In egress, set it from the output port alone: c.tag = tagged[i] ? 10 : 0;',
    },
    quiz: [
      { q: 'A broadcast frame is flooded to 4 ports. How many times does the egress pipeline run?', options: ['4 times, once per copy', 'Once', '5 times, including the input port', 'Zero: floods skip egress'], answer: 0, explain: 'The traffic manager replicates the packet and each copy goes through egress for its own port.' },
      { q: 'Which of these is done in egress?', options: ['Adding the VLAN tag for the output port', 'Choosing the output port', 'The L3 route lookup', 'Choosing the queue'], answer: 0, explain: 'Tagging depends on the output port\'s membership, so it happens per copy in egress. The other three are ingress decisions.' },
      { q: 'In the egress program, what TTL does the original p have after all three egress calls?', options: ['64', '63', '62', '61'], answer: 0, explain: 'egress receives a copy of the struct, so the decrement changes only the routed copy. p keeps TTL 64.' },
      { q: 'A model decrements the TTL in ingress and again in egress. A packet arrives with TTL 64 and is routed once. What TTL does it leave with?', options: ['62', '63', '64', '0'], answer: 0, explain: 'Two decrements for one hop: 62. The rewrite must happen in exactly one stage, which gives the correct 63.' },
    ],
    practical: { task: 'A packet with TTL 64 is routed by one switch. What TTL does it have when it leaves?', accept: ['63'], hint: 'Each router hop subtracts one.', explain: 'Exactly one decrement per routing hop: 63.' },
  }),
];
