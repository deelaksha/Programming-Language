import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-l3 split into 2 one-idea lessons: the route table (LPM to a next-hop ID or a special action), then
// resolving the next hop (ECMP choice, neighbor MAC and port, unresolved -> trap, MAC/TTL rewrite).
// Programs are user-space C models and run in the simulator. SAI names (SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID,
// SAI_ROUTE_ENTRY_ATTR_PACKET_ACTION, SAI_NEXT_HOP_ATTR_IP, SAI_NEXT_HOP_ATTR_ROUTER_INTERFACE_ID,
// SAI_NEIGHBOR_ENTRY_ATTR_DST_MAC_ADDRESS, SAI_NEXT_HOP_GROUP_MEMBER_ATTR_*, SAI_HOSTIF_TRAP_TYPE_NEIGHBOR_MISS)
// were checked in opencomputeproject/SAI inc/sairoute.h, sainexthop.h, saineighbor.h, sainexthopgroup.h, saihostif.h.
export const parts: Lesson[] = [
  L({
    id: 'm15-l3.1', title: 'Route',
    summary: 'A routed packet\'s destination IP is looked up in the route table by longest prefix match. The result is a next-hop ID, a next-hop group, "to CPU" or "drop".',
    prerequisites: ['m15-vlan', 'm7-trie'],
    intro: [
      "Between VLANs (subnets) a switch acts as a **router**. A host sends a packet for another subnet to its default gateway, so the frame's destination MAC is the switch's own **router MAC**. That is how the pipeline knows to route rather than bridge: **a frame to the router MAC goes to the route lookup; any other frame is bridged in its VLAN.**",
      "The **route table** maps prefixes to results. A **prefix /len** is an address block whose first len bits are fixed: 192.168.1.0/24 means \"every address whose first 24 bits are 192.168.1\". A destination can match several prefixes, and the most specific wins: **longest prefix match** (**LPM**). 192.168.1.5 matches 0.0.0.0/0, 192.168.0.0/16 and 192.168.1.0/24, and uses the /24.",
      "The result of a route is not a port. It is a **next-hop ID** (a number naming a neighbor to hand the packet to), a **next-hop group** (several next hops for ECMP), **to CPU** (the switch's own addresses, often called **IP2ME**), or **drop** (a **blackhole route**). The next part turns a next-hop ID into a MAC address and a port.",
    ],
    terms: [
      { term: 'Router MAC', meaning: 'The switch\'s own MAC address on its routed interfaces. Frames sent to it are routed.' },
      { term: 'Prefix /len', meaning: 'An address block: the first len bits are fixed. /32 is one host, /0 matches everything (the default route).' },
      { term: 'LPM', meaning: 'Longest prefix match: among the routes that match, choose the one with the longest prefix.' },
      { term: 'Next-hop ID', meaning: 'A number naming the neighbor a route hands its packets to; many routes can share one.' },
      { term: 'IP2ME', meaning: 'Traffic addressed to the switch itself; its /32 routes point to the CPU.' },
      { term: 'Blackhole route', meaning: 'A route whose action is drop.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'default' }, caption: 'A packet to 8.8.8.8, sent to the router MAC. At the Router MAC stage it is chosen for routing; at L3 LPM, only 0.0.0.0/0 covers it. Then pick "Blackhole route" (172.16.1.1 matches the /12 drop route) and "BGP to the switch (trap)" (10.0.20.1 matches the switch\'s own /32).' },
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\n// A user-space model of a route table: each route gives a next-hop ID or a special action.\n#define TO_CPU -1\n#define DROP   -2\nstruct route { uint32_t prefix; int len; int nh; } rt[5] = {\n    {0x00000000, 0, 100},       // 0.0.0.0/0      -> next-hop group 100 (ECMP)\n    {0xc0a80000, 16, 2},        // 192.168.0.0/16 -> next hop 2\n    {0xc0a80100, 24, 1},        // 192.168.1.0/24 -> next hop 1\n    {0xac100000, 12, DROP},     // 172.16.0.0/12  -> drop (blackhole)\n    {0x0a001401, 32, TO_CPU},   // 10.0.20.1/32   -> the switch's own address (IP2ME)\n};\nuint32_t mask(int len) { return len == 0 ? 0 : 0xffffffffu << (32 - len); }\n\nint lpm(uint32_t dst) {         // scan every route, keep the longest match\n    int best = -1;\n    for (int i = 0; i < 5; i++)\n        if ((dst & mask(rt[i].len)) == rt[i].prefix && (best < 0 || rt[i].len > rt[best].len))\n            best = i;\n    return best;\n}\nint main(void) {\n    uint32_t dst[5] = {0xc0a80105, 0xc0a80205, 0x08080808, 0xac100101, 0x0a001401};\n    for (int i = 0; i < 5; i++) {\n        struct route r = rt[lpm(dst[i])];\n        printf(\"%u.%u.%u.%u matches /%d: \", dst[i] >> 24, (dst[i] >> 16) & 255, (dst[i] >> 8) & 255, dst[i] & 255, r.len);\n        if (r.nh == TO_CPU) printf(\"to CPU\\n\");\n        else if (r.nh == DROP) printf(\"drop\\n\");\n        else if (r.nh >= 100) printf(\"next-hop group %d\\n\", r.nh);\n        else printf(\"next-hop ID %d\\n\", r.nh);\n    }\n    return 0;\n}\n", note: 'A user-space model: rt[] holds five routes. lpm() scans all of them and keeps the longest match. Watch the result for each destination: an ID, a group (100), drop, or to CPU. No port appears yet.' },
    internals: [
      "**Lookup.** A real chip does not scan. Host routes (/32) usually go into an exact-match hash table, and shorter prefixes into an LPM structure: a TCAM sorted by prefix length (so the first match is the longest), or an algorithmic trie or a set of hash tables in SRAM, like the tries of m7-trie. Capacities depend on the chip.",
      "**Share.** Routes point to a next-hop ID instead of a MAC and port so that many routes can share one next hop. A full Internet table has hundreds of thousands of prefixes but only a handful of neighbors. When a neighbor's MAC changes, software updates one next-hop entry, not every route.",
      "**SAI.** Details (optional): in SAI a route is a route entry keyed by switch, virtual router and destination prefix, with SAI_ROUTE_ENTRY_ATTR_PACKET_ACTION and SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID. sairoute.h documents that the next-hop ID can name a next hop, a next-hop group, a router interface (a directly connected subnet) or the CPU port (an IP2ME route), and that SAI_NULL_OBJECT_ID means drop.",
    ],
    experiments: [
      'Example 1: 192.168.1.5 matches /0, /16 and /24. lpm() keeps the /24 because 24 > 16 > 0, so the result is next-hop ID 1.',
      'Example 2: 192.168.2.5 does not match 192.168.1.0/24 (its third byte is 2), so the longest match is 192.168.0.0/16: next-hop ID 2.',
      'Example 3: 10.0.20.1 matches both 0.0.0.0/0 and the /32 for 10.0.20.1. The /32 wins, and its action is to CPU: the packet is for the switch itself, for example a routing protocol message.',
      'In the program, add a /32 route for 192.168.1.5 with next-hop ID 2 (make rt[] 6 entries and loop to 6). Which ID does 192.168.1.5 get now?',
    ],
    debug: {
      brief: 'Traffic to 192.168.1.5 should use the /24 route (next-hop ID 1), but it uses the default route. Step the lookup.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\n// Routes in the order they were configured: default first.\nuint32_t prefix[3] = {0x00000000, 0xc0a80000, 0xc0a80100};\nint      len[3]    = {0, 16, 24};\nint      nh[3]     = {100, 2, 1};\n\nuint32_t mask(int l) { return l == 0 ? 0 : 0xffffffffu << (32 - l); }\n\nint lookup(uint32_t dst) {\n    for (int i = 0; i < 3; i++)\n        if ((dst & mask(len[i])) == prefix[i]) return i;   // first match\n    return -1;\n}\n\nint main(void) {\n    int r = lookup(0xc0a80105);                    // 192.168.1.5\n    printf(\"192.168.1.5 -> /%d, next-hop ID %d\\n\", len[r], nh[r]);\n    return 0;\n}\n",
      hint: 'The routes are in configuration order. Which matching route does the loop return?',
      rootCause: 'The loop returns the first matching route. The default route 0.0.0.0/0 is first in the array and matches every address, so it always wins.',
      fix: 'Keep scanning and remember the match with the largest len, or keep the table sorted by prefix length, longest first, which is how a TCAM implements LPM.',
    },
    quiz: [
      { q: 'Routes: 10.0.0.0/8 → A, 10.1.0.0/16 → B, 10.1.2.0/24 → C. Where does 10.1.3.4 go?', options: ['B', 'A', 'C', 'Nowhere'], answer: 0, explain: '10.1.3.4 matches /8 and /16 but not 10.1.2.0/24; the longest match is /16.' },
      { q: 'How does the switch know a frame should be routed rather than bridged?', options: ['Its destination MAC is the router MAC', 'Its destination IP is in another subnet', 'It has a VLAN tag', 'Its TTL is above 1'], answer: 0, explain: 'Hosts send off-subnet traffic to the gateway\'s MAC; a frame addressed to the router MAC is routed.' },
      { q: 'Why does a route point to a next-hop ID instead of holding the neighbor\'s MAC and port itself?', options: ['Many routes share one next hop, so a MAC change updates one entry', 'MAC addresses do not fit in a route entry', 'Ports change on every packet', 'LPM cannot return a MAC'], answer: 0, explain: 'The indirection lets thousands of routes share one next-hop entry.' },
      { q: 'Which prefix matches every IPv4 address?', options: ['0.0.0.0/0', '255.255.255.255/32', '0.0.0.0/32', '10.0.0.0/8'], answer: 0, explain: 'A /0 fixes no bits, so every address matches: it is the default route.' },
    ],
    practical: { task: 'Which prefix does 192.168.1.5 use if the table has 0.0.0.0/0, 192.168.0.0/16 and 192.168.1.0/24? Answer with the prefix length, like /16.', accept: ['/24', '24', '192.168.1.0/24'], hint: 'All three match. Longest wins.', explain: 'The /24 is the most specific match.' },
  }),

  L({
    id: 'm15-l3.2', title: 'Resolve next hop',
    summary: 'A next-hop ID is resolved to a neighbor MAC and an egress port, and the packet is rewritten. An ECMP group first picks one member by a flow hash. With no neighbor MAC yet, the packet is trapped to the CPU.',
    prerequisites: ['m15-l3.1'],
    intro: [
      "The route gave a next-hop ID. The **next-hop table** turns it into what egress needs: the neighbor's MAC address and the egress port or router interface. The MAC comes from a **neighbor entry** (IP → MAC), learned by ARP for IPv4.",
      "Then comes the **rewrite**, a fresh address label on the parcel: destination MAC = the neighbor's MAC, source MAC = the router MAC, and the IP TTL is decremented by 1 (with the header checksum updated).",
      "A **next-hop group** is used for **ECMP** (equal-cost multi-path), when several next hops are equally good. The switch computes a **hash** over the packet's **5-tuple** (source IP, destination IP, protocol, source port, destination port) and uses it to pick one member. **The same flow always gives the same hash**, so all its packets take one path and are not reordered, while different flows spread over the members.",
      "Sometimes the next hop has no MAC yet: no ARP reply has been seen for it. The switch cannot build the frame, so it applies a **trap**: the packet goes to the CPU. The CPU's kernel sends an ARP request. When the reply comes, the neighbor's MAC is programmed, and later packets are forwarded in hardware.",
    ],
    terms: [
      { term: 'Next-hop table', meaning: 'Next-hop ID → neighbor IP, MAC and egress port / router interface.' },
      { term: 'Neighbor entry', meaning: 'IP → MAC for a directly connected host or router, learned by ARP (IPv4) or Neighbor Discovery (IPv6).' },
      { term: 'ECMP', meaning: 'Equal-cost multi-path: a route with several next hops; a flow hash picks one per flow.' },
      { term: '5-tuple', meaning: 'Source IP, destination IP, protocol, source port, destination port: what identifies a flow.' },
      { term: 'Rewrite', meaning: 'Setting destination MAC = neighbor MAC, source MAC = router MAC, and TTL − 1 before the frame leaves.' },
      { term: 'Trap', meaning: 'Sending a packet to the switch CPU instead of forwarding it.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'nbr-miss' }, caption: '10.0.20.77 is inside the connected subnet 10.0.20.0/24 but has no neighbor (ARP) entry, so the Next hop stage traps it to the CPU. Then pick "Routed between VLANs": 10.0.20.13 has a neighbor entry, and the rewrite shows the new MACs and TTL 64 → 63. Try "TTL 1 (trap)" too. (The lab has no ECMP group; the program models one.)' },
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\n// A user-space model of next-hop resolution. Next-hop ID -> neighbor MAC (last byte), port, resolved?\nstruct nh { int mac, port, resolved; } nht[4] = {{0, 0, 0}, {0x03, 3, 1}, {0xfe, 4, 1}, {0x00, 2, 0}};\nint group100[2] = {1, 2};                       // ECMP group 100: next hops 1 and 2\n\nint ecmp(uint32_t sip, uint32_t dip, uint32_t proto, uint32_t sport, uint32_t dport) {\n    uint32_t h = sip ^ dip ^ proto ^ (sport << 16 | dport);   // a fixed hash of the 5-tuple\n    h ^= h >> 16;\n    return group100[h % 2];\n}\nvoid forward(int id, int ttl) {\n    struct nh n = nht[id];\n    if (!n.resolved) { printf(\"next hop %d: no neighbor MAC yet -> trap to CPU\\n\", id); return; }\n    printf(\"next hop %d: dst MAC ..:%02x, src MAC = router MAC, TTL %d -> %d, port %d\\n\",\n           id, n.mac, ttl, ttl - 1, n.port);\n}\nint main(void) {\n    forward(1, 64);\n    forward(3, 64);\n    for (uint32_t sport = 1000; sport < 1004; sport++) {     // four flows to 8.8.8.8, UDP port 53\n        int id = ecmp(0x0a000a0b, 0x08080808, 17, sport, 53);\n        printf(\"sport %u -> \", sport);\n        forward(id, 64);\n    }\n    return 0;\n}\n", note: 'A user-space model: nht[] is the next-hop table, group100[] an ECMP group. Watch next hop 3 (no MAC) go to the CPU, and the four flows to 8.8.8.8 spread over next hops 1 and 2. Rerun: each flow always picks the same member.' },
    internals: [
      "**Hash.** Real chips hash with CRC-style functions over configurable fields, often with a seed, and the group is an indirection table of members. This model uses XOR folding and `h % 2` so the result is easy to follow; the principle is the same: a fixed function of the flow's fields. When a member fails, it is removed from the group and the flows that used it are rehashed.",
      "**TTL check.** The TTL check happens before forwarding: a router must not forward a packet whose TTL would reach 0 (RFC 1812, section 5.3.1). Such packets are trapped so the CPU can send an ICMP Time Exceeded message, which is how traceroute works. The IPv4 header checksum can be updated incrementally instead of recomputed (RFC 1624).",
      "**SAI.** Details (optional): in SAI a next hop has SAI_NEXT_HOP_ATTR_IP and SAI_NEXT_HOP_ATTR_ROUTER_INTERFACE_ID; the MAC lives in a separate neighbor entry, SAI_NEIGHBOR_ENTRY_ATTR_DST_MAC_ADDRESS. A group member links a group to a next hop (SAI_NEXT_HOP_GROUP_MEMBER_ATTR_NEXT_HOP_GROUP_ID, SAI_NEXT_HOP_GROUP_MEMBER_ATTR_NEXT_HOP_ID). saihostif.h defines SAI_HOSTIF_TRAP_TYPE_NEIGHBOR_MISS for subnet routes with no neighbor entry yet.",
    ],
    experiments: [
      'Example 1: next hop 1 is resolved (MAC ..:03, port 3). A packet arriving with TTL 64 leaves on port 3 with destination MAC ..:03, source MAC = the router MAC, and TTL 63.',
      'Example 2: next hop 3 has resolved = 0: no ARP reply yet. The model prints "trap to CPU". The kernel would send an ARP request for it, and once resolved = 1 the same packet would be forwarded.',
      'Example 3: flows from 10.0.10.11 to 8.8.8.8 (UDP, port 53) with source ports 1000 and 1001 differ only in the source port. Their hashes differ in the low bit, so 1000 goes to next hop 2 and 1001 to next hop 1. Every packet of the 1000 flow repeats the same choice.',
      'In the program, set nht[3].resolved to 1 (and give it a MAC): what does the second line print now?',
    ],
    debug: {
      brief: 'A packet that arrives with TTL 1 should be trapped (TTL expired), but this model forwards it with TTL 0. Step route_ttl().',
      code: "#include <stdio.h>\n\n// Returns the TTL the packet leaves with, or -1 if it is trapped to the CPU.\nint route_ttl(int ttl) {\n    ttl = ttl - 1;                       // every router decrements TTL\n    if (ttl < 0) return -1;              // expired: trap (the CPU sends ICMP Time Exceeded)\n    return ttl;\n}\n\nint main(void) {\n    for (int ttl = 3; ttl >= 1; ttl--)\n        printf(\"TTL %d in -> %d\\n\", ttl, route_ttl(ttl));\n    return 0;\n}\n",
      hint: 'After the decrement, which values of ttl reach the "expired" test?',
      rootCause: 'The test is ttl < 0 after decrementing, so TTL 1 becomes 0 and is still forwarded. RFC 1812 says a packet whose TTL is reduced to 0 must not be forwarded.',
      fix: 'Test before decrementing: if (ttl <= 1) return -1; then return ttl - 1. (Or test ttl <= 0 after the decrement.)',
    },
    quiz: [
      { q: 'A route\'s next hop has no neighbor (ARP) entry yet. What does a typical switch do with the packet?', options: ['Trap it to the CPU so the kernel can resolve the neighbor', 'Flood it in every VLAN', 'Forward it with destination MAC ff:ff:ff:ff:ff:ff', 'Send it back to the source'], answer: 0, explain: 'The CPU sends ARP; once the neighbor is learned, it is programmed into the ASIC.' },
      { q: 'Why does ECMP hash by flow instead of sending packets round-robin?', options: ['To keep each flow on one path so its packets are not reordered', 'Because hashing is cheaper than counting', 'To make paths unequal', 'Because routers cannot count'], answer: 0, explain: 'Different paths can have different delays; per-packet spreading would reorder TCP segments.' },
      { q: 'After routing, what is the source MAC of the frame that leaves the switch?', options: ['The switch\'s router MAC', 'The original sender\'s MAC', 'The next hop\'s MAC', 'ff:ff:ff:ff:ff:ff'], answer: 0, explain: 'Destination MAC becomes the neighbor\'s, source MAC becomes the router MAC.' },
      { q: 'Which fields form the 5-tuple used by the ECMP hash?', options: ['Source IP, destination IP, protocol, source port, destination port', 'Source MAC, destination MAC, VLAN, PCP, TTL', 'Destination IP, TTL, checksum, length, DSCP', 'Input port, VLAN, source MAC, EtherType, protocol'], answer: 0, explain: 'These five fields identify one transport flow.' },
    ],
    practical: { task: 'A packet leaves its sender with TTL 64 and is routed by two switches. What is its TTL when it leaves the second switch?', accept: ['62', 'ttl 62'], hint: 'Each router decrements TTL by 1.', explain: '64 − 1 − 1 = 62.' },
    revisitedIn: ['m15-sai', 'm15-lab'],
  }),
];
