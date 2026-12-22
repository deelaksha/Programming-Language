import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-copp split into 3 one-idea lessons: the trap, the reason code that comes with a trapped packet, and
// CoPP (per-trap-group policing). Every program is a user-space MODEL and runs in the simulator.
// SONiC CoPP facts were checked against upstream sonic-net/sonic-buildimage
// files/image_config/copp/copp_cfg.j2 (rendered to /etc/sonic/copp_cfg.json by copp-config.sh) and
// sonic-net/sonic-swss (cfgmgr/coppmgr.*, orchagent/copporch.cpp); SAI names against
// opencomputeproject/SAI inc/saihostif.h and inc/saipolicer.h.
export const parts: Lesson[] = [
  L({
    id: 'm15-copp.1', title: 'Trap',
    summary: 'A trap is a pipeline rule that sends matching packets to the switch CPU. The packet goes either instead of being forwarded (trap) or as an extra copy (copy).',
    prerequisites: ['m15-planes', 'm15-acl'],
    intro: [
      "The ASIC forwards **transit traffic**, packets that only pass through, on its own. But some packets must reach the switch's software. First, protocol packets meant for the switch itself: **LACP** and **LLDP** frames, **ARP**, **BGP** sessions, DHCP packets the switch relays, and any IP packet addressed to one of the switch's own addresses (**IP2ME**). Second, exceptions the hardware cannot finish alone: a routed packet whose TTL runs out (the CPU must send an ICMP error), or whose next hop has no known MAC address yet (**neighbor miss**).",
      "Each case is a **trap**: a rule in the ingress pipeline that pulls such packets aside. Some rules match fixed protocol fields (an EtherType, a reserved destination MAC). Some are TCAM entries that software installs (TCP port 179 to one of my addresses). Some are conditions raised by a pipeline stage (TTL check, neighbor miss). Like ACL rules, they have priorities: **when several match, the highest-priority one decides**.",
      "A trap has an action. **Trap** sends the packet to the CPU only; it is not forwarded. **Copy** forwards the packet normally and also sends a copy to the CPU. An ARP request broadcast in a VLAN must still reach the other hosts, and the switch also wants to see it. So SONiC's default configuration copies ARP and traps the other protocols.",
    ],
    terms: [
      { term: 'Trap', meaning: 'A pipeline rule that sends matching packets to the CPU; also the action "send to the CPU only".' },
      { term: 'Copy', meaning: 'The action "forward normally and also send a copy to the CPU".' },
      { term: 'IP2ME', meaning: 'Packets addressed to one of the switch\'s own IP addresses.' },
      { term: 'Neighbor miss', meaning: 'A routed packet whose next hop has no MAC address yet; trapped so the CPU can resolve it.' },
      { term: 'Transit traffic', meaning: 'Packets that only pass through the switch; the ASIC forwards them without the CPU.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space model of an ASIC's trap rules, checked in priority order; the first match decides.
// The trap/copy actions follow SONiC's default CoPP config: ARP is copied, the others trapped.
struct pkt { const char *what; int ethertype, to_me, proto, dport; };

const char *decide(struct pkt p) {
    if (p.ethertype == 0x8809) return "trap (lacp)";
    if (p.ethertype == 0x88cc) return "trap (lldp)";
    if (p.ethertype == 0x0806) return "copy (arp)";
    if (p.to_me && p.proto == 6 && p.dport == 179) return "trap (bgp)";
    if (p.to_me) return "trap (ip2me)";
    return "forward in hardware";
}

int main(void) {
    struct pkt list[6] = {
        {"LACPDU", 0x8809, 0, 0, 0},     {"ARP request", 0x0806, 0, 0, 0},
        {"BGP to switch", 0x0800, 1, 6, 179}, {"ping to switch", 0x0800, 1, 1, 0},
        {"https transit", 0x0800, 0, 6, 443}, {"LLDP frame", 0x88cc, 0, 0, 0},
    };
    for (int i = 0; i < 6; i++)
        printf("%-15s -> %s\\n", list[i].what, decide(list[i]));
    return 0;
}
`, note: 'A MODEL: decide() stands for the trap rules in the ingress pipeline. Watch the ARP request be copied (forwarded and sent to the CPU), BGP hit its own rule before the general IP2ME rule because it is checked first, and the https packet between two other hosts never reach the CPU.' },
    internals: [
      "**Match.** Some traps match well-known values: LACP uses the Slow Protocols EtherType 0x8809 and destination MAC 01:80:c2:00:00:02 (IEEE 802.3), LLDP uses EtherType 0x88CC and 01:80:c2:00:00:0e (IEEE 802.1AB), ARP uses EtherType 0x0806 (RFC 826), BGP runs over TCP port 179 (RFC 4271). A standard bridge never forwards the reserved 01:80:c2:00:00:0x addresses, so trapping them loses nothing.",
      "**SAI.** In SAI a trap is a host interface trap object: SAI_HOSTIF_TRAP_ATTR_TRAP_TYPE (for example SAI_HOSTIF_TRAP_TYPE_LACP, SAI_HOSTIF_TRAP_TYPE_ARP_REQUEST, SAI_HOSTIF_TRAP_TYPE_BGP, SAI_HOSTIF_TRAP_TYPE_IP2ME, SAI_HOSTIF_TRAP_TYPE_TTL_ERROR, SAI_HOSTIF_TRAP_TYPE_NEIGHBOR_MISS), SAI_HOSTIF_TRAP_ATTR_PACKET_ACTION (SAI_PACKET_ACTION_TRAP or SAI_PACKET_ACTION_COPY) and SAI_HOSTIF_TRAP_ATTR_TRAP_PRIORITY, which saihostif.h describes as equivalent to an ACL entry's priority.",
      "**SONiC.** In SONiC the CONFIG_DB table COPP_TRAP lists trap ids such as `bgp,bgpv6`, `lacp`, `arp_req,arp_resp,neigh_discovery`, `lldp` and `ip2me`, and orchagent maps each name to a SAI trap type. The trap action (\"trap\" or \"copy\") is a field of the trap's group, covered in the next two parts.",
    ],
    experiments: [
      'Example 1: an ARP request broadcast in VLAN 10 matches EtherType 0x0806. With the copy action it is flooded to the other ports of VLAN 10 as usual. One copy goes to the CPU, so the switch can learn the sender and answer if the request is for it.',
      'Example 2: a TCP packet to port 179 of the switch\'s own address matches both the BGP rule and the IP2ME rule. The BGP rule has the higher priority (the model checks it first), so the packet is reported as bgp, not ip2me.',
      'Example 3: an https packet between two servers in different subnets is routed by the switch. No trap rule matches: it is not addressed to the switch, its TTL is fine, its next hop is resolved. So it never reaches the CPU, however much of it there is.',
    ],
    debug: {
      brief: 'After a rule change, BGP packets to the switch are reported as ip2me instead of bgp, so they get the wrong treatment on the CPU side. Run the model.',
      code: `#include <stdio.h>

// Trap rules, checked in order; the first match wins.
const char *decide(int to_me, int proto, int dport) {
    if (to_me) return "ip2me";
    if (to_me && proto == 6 && dport == 179) return "bgp";
    return "forward";
}

int main(void) {
    printf("BGP to switch: %s\\n", decide(1, 6, 179));
    printf("ping to switch: %s\\n", decide(1, 1, 0));
    return 0;
}
`,
      hint: 'Which rule does a BGP packet to the switch match first?',
      rootCause: 'The general IP2ME rule is checked before the more specific BGP rule. Every BGP packet to the switch is also IP2ME traffic, so it always matches the IP2ME rule first and the BGP rule can never be reached.',
      fix: 'Check the specific rule first (or, in SAI terms, give the BGP trap a higher SAI_HOSTIF_TRAP_ATTR_TRAP_PRIORITY than IP2ME).',
    },
    quiz: [
      { q: 'An ARP request is broadcast in VLAN 10. With SONiC\'s default "copy" action for ARP, what happens?', options: ['It is flooded in VLAN 10 and one copy goes to the CPU', 'It goes to the CPU only', 'It is flooded and the CPU never sees it', 'It is dropped'], answer: 0, explain: 'Copy = forward normally plus send a copy to the CPU.' },
      { q: 'Which of these is NOT normally trapped to the CPU?', options: ['A TCP packet between two servers routed by the switch', 'An LACP frame', 'An LLDP frame', 'A ping to the switch\'s own IP'], answer: 0, explain: 'Transit traffic is forwarded in hardware.' },
      { q: 'Which EtherType does an LACP frame carry?', options: ['0x8809', '0x0806', '0x88CC', '0x0800'], answer: 0, explain: '0x8809 is the Slow Protocols EtherType used by LACP; 0x0806 is ARP, 0x88CC LLDP, 0x0800 IPv4.' },
      { q: 'Two trap rules match the same packet. Which one applies?', options: ['The one with the higher trap priority', 'Both, so the CPU gets two copies', 'The one installed last', 'Neither: the packet is dropped'], answer: 0, explain: 'Trap priority works like ACL priority: the highest-priority match decides.' },
    ],
    practical: { task: 'Which trap action forwards the packet normally and also sends one to the CPU: trap or copy?', accept: ['copy'], hint: 'ARP uses it in SONiC\'s default configuration.', explain: 'Copy forwards and sends a copy to the CPU; trap sends the packet only to the CPU.' },
  }),

  L({
    id: 'm15-copp.2', title: 'Reason code',
    summary: 'A trapped packet reaches the CPU with metadata in front of it. The metadata includes a reason code that says which trap fired, and the port the packet came in on.',
    prerequisites: ['m15-copp.1'],
    intro: [
      "When a trap fires, the ASIC does not hand over the bare packet. It sends it out of its **CPU port** with a small **metadata header** in front, like a routing slip stapled to a parcel. The slip records what the pipeline already knows: the port the packet came in on, and a **reason code (CPU code, trap ID)** saying which trap sent it.",
      "The reason code lets software **dispatch** the packet without parsing it again: reason lacp goes to LACP handling, reason bgp to the BGP stack, and so on. It also says things the packet bytes cannot show, for example that a routed packet arrived because its TTL expired or its next hop was unknown.",
      "**Header formats and code numbers are vendor-specific.** The vendor's driver reads the header, removes it, and passes the packet up with the metadata turned into a common form. In SAI, the packet comes with the trap that fired and the ingress port.",
    ],
    terms: [
      { term: 'CPU port', meaning: 'The ASIC\'s internal port towards the host CPU; trapped packets leave the pipeline through it.' },
      { term: 'Metadata header', meaning: 'Extra bytes the ASIC puts in front of a packet sent to the CPU, carrying what the pipeline knows about it.' },
      { term: 'Reason code (CPU code, trap ID)', meaning: 'The value in the metadata saying which trap sent the packet to the CPU.' },
      { term: 'Dispatch', meaning: 'Choosing which software handles a packet, here by its reason code.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space model of the metadata an ASIC puts in front of a packet sent to the CPU.
// This 4-byte header format is made up for the model; real formats are vendor-specific.
//   byte 0: reason code   byte 1: ingress port   bytes 2-3: frame length (big-endian)
enum { R_LACP = 1, R_ARP = 2, R_BGP = 3, R_IP2ME = 4 };
const char *reason_name[5] = {"?", "lacp", "arp", "bgp", "ip2me"};

unsigned char rx[3][4] = {                      // three headers as they arrive from the ASIC
    {R_BGP, 12, 0x00, 0x5a}, {R_LACP, 3, 0x00, 0x7c}, {R_ARP, 7, 0x00, 0x3c},
};

int main(void) {
    for (int i = 0; i < 3; i++) {
        unsigned char *h = rx[i];
        int code = h[0], port = h[1], len = h[2] << 8 | h[3];
        printf("reason %d (%s), port %d, %d bytes -> %s handler\\n",
               code, reason_name[code], port, len, reason_name[code]);
    }
    return 0;
}
`, note: 'A MODEL: rx[] holds three metadata headers built by the program. Watch the dispatcher read the reason code from byte 0 and pick the handler from it alone, without looking at the packet\'s own bytes, and the length rebuilt from two big-endian bytes (0x00 0x7c = 124, an LACP frame without its FCS).' },
    internals: [
      "**Receive.** Trapped packets reach the host through the CPU port's queues and a DMA ring, like any NIC receive path. The metadata header travels in the same buffer, in front of the frame.",
      "**Strip.** The driver removes the header. By the time Linux sees the packet, it looks like a normal frame received on the interface of the ingress port.",
      "**SAI.** A packet received through the SAI host interface API comes with attributes such as SAI_HOSTIF_PACKET_ATTR_HOSTIF_TRAP_ID (the trap object that fired) and SAI_HOSTIF_PACKET_ATTR_INGRESS_PORT. The trap types themselves are fixed numbers in saihostif.h, for example SAI_HOSTIF_TRAP_TYPE_LACP = 0x00000001 and SAI_HOSTIF_TRAP_TYPE_ARP_REQUEST = 0x00002000, independent of any vendor's own codes.",
      "**Queue.** The reason also selects a **CPU queue**. Every trap belongs to a trap group, and the group names one of the CPU port's queues (SAI_HOSTIF_TRAP_GROUP_ATTR_QUEUE). In SONiC's default configuration bgp, lacp and arp use CPU queue 4, lldp queue 3, and ip2me queue 1, so the CPU port's scheduler can serve protocol traffic before bulk traffic to the switch.",
    ],
    experiments: [
      'Example 1: the header bytes 03 0c 00 5a mean reason 3 (bgp), ingress port 12 and length 0x005a = 90 bytes. The BGP handler gets the packet, and nothing had to look at the TCP port to decide that.',
      'Example 2: two ARP requests from different ports have the same reason code but different ingress port bytes. The software needs the port to know on which interface (and VLAN) to answer. The ARP packet itself does not say.',
      'Example 3: a routed packet whose TTL runs out and an ordinary packet to the switch can both be IPv4 packets with the same headers. Only the reason code (ttl_error versus ip2me) tells the software that the first needs an ICMP Time Exceeded reply.',
    ],
    debug: {
      brief: 'The dispatcher reports a 90-byte BGP packet as 23040 bytes long and the length check rejects it. Run the model.',
      code: `#include <stdio.h>

// Header: byte 0 reason code, byte 1 ingress port, bytes 2-3 frame length, big-endian.
unsigned char h[4] = {3, 12, 0x00, 0x5a};

int main(void) {
    int len = h[2] | h[3] << 8;
    printf("reason %d, port %d, length %d\\n", h[0], h[1], len);
    if (len > 9216) printf("length too large: packet dropped\\n");
    return 0;
}
`,
      hint: 'Which of the two length bytes is the high byte in big-endian order?',
      rootCause: 'The length is stored big-endian (high byte first, in h[2]), but the code treats h[3] as the high byte. 0x5a << 8 = 23040, so the length is wrong and the packet is rejected.',
      fix: 'Read it as int len = h[2] << 8 | h[3];, which gives 90.',
    },
    quiz: [
      { q: 'What does a CPU reason code tell the software?', options: ['Why the ASIC sent this packet to the CPU', 'The CPU load', 'Which CPU core must process it', 'The packet\'s checksum'], answer: 0, explain: 'It identifies the trap, so the driver and software can dispatch the packet.' },
      { q: 'Why is the ingress port part of the metadata?', options: ['The packet itself does not say which switch port it arrived on', 'The CPU needs it to compute the checksum', 'It replaces the destination MAC', 'It selects the CPU core'], answer: 0, explain: 'A frame carries no field naming the switch port; only the pipeline knows it.' },
      { q: 'Are CPU header formats and reason-code numbers the same on all switch chips?', options: ['No: they are vendor-specific; SAI gives a common form', 'Yes: IEEE 802.1Q defines them', 'Yes: they are the SAI trap type numbers', 'Yes: RFC 4271 defines them'], answer: 0, explain: 'Each vendor has its own format; the driver and SAI translate it.' },
      { q: 'In the model, bytes 2-3 of the header are 0x01 0x00 (big-endian). What length is that?', options: ['256', '1', '16', '65536'], answer: 0, explain: '0x01 << 8 | 0x00 = 256.' },
    ],
    practical: { task: 'In the model\'s header format, the bytes are 04 05 00 40. Which handler gets the packet?', accept: ['ip2me', 'ip2me handler'], hint: 'Byte 0 is the reason code; look it up in reason_name.', explain: 'Reason 4 is ip2me (port 5, 64 bytes).' },
  }),

  L({
    id: 'm15-copp.3', title: 'CoPP',
    summary: 'Control-plane policing puts traps into groups, each with a CPU queue and a token-bucket policer. A flood of one kind of trapped traffic then cannot starve the others.',
    prerequisites: ['m15-copp.2'],
    intro: [
      "The switch CPU is a general-purpose processor and can handle only so many packets per second. An attacker, a loop or a misconfigured host can send far more ARP or IP2ME traffic than that. If every trapped packet reached the CPU, the routing protocols would starve and BGP sessions would time out.",
      "**CoPP**, control-plane policing, is a bouncer at the CPU's door: it limits trapped traffic in the ASIC, before it reaches the CPU. Traps are sorted into groups. Each **trap group** has a CPU queue and a **policer**: a token bucket (as in the m15-acl policer) whose **CIR / CBS** pair sets the rate and the bucket size. The policer's **meter type** says whether it counts packets or bytes. Packets beyond the rate are dropped in hardware.",
      "**Each group has its own bucket, so a flood in one group uses up only that group's tokens.** SONiC's default configuration puts ARP in its own group at 600 packets per second, and BGP and LACP in another at 6000. An ARP flood is cut to 600 per second while BGP loses nothing.",
    ],
    terms: [
      { term: 'CoPP', meaning: 'Control-plane policing: policers on the traffic the ASIC sends to the CPU.' },
      { term: 'Trap group', meaning: 'A set of traps that share a trap action, a CPU queue and a policer.' },
      { term: 'CIR / CBS', meaning: 'Committed information rate (tokens added per second) and committed burst size (bucket capacity).' },
      { term: 'Meter type', meaning: 'Whether the policer counts packets or bytes.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space model of CoPP: one token-bucket policer per trap group, refilled once per second.
// Rates are SONiC defaults in packets per second: group 0 = queue4_group1 (bgp, lacp),
// group 1 = queue4_group2 (arp).
int cir[2] = {6000, 600}, cbs[2] = {6000, 600};
int tokens[2] = {6000, 600};                    // buckets start full

int police(int g, int arrivals) {
    int pass = arrivals < tokens[g] ? arrivals : tokens[g];
    tokens[g] -= pass;
    return pass;
}

int main(void) {
    int bgp[4] = {200, 200, 200, 200}, arp[4] = {50, 20000, 20000, 50};
    for (int s = 0; s < 4; s++) {
        int b = police(0, bgp[s]), a = police(1, arp[s]);
        printf("second %d: bgp %d of %d to CPU, arp %d of %d to CPU\\n", s, b, bgp[s], a, arp[s]);
        for (int g = 0; g < 2; g++) {
            tokens[g] += cir[g];
            if (tokens[g] > cbs[g]) tokens[g] = cbs[g];
        }
    }
    return 0;
}
`, note: 'A MODEL over four seconds with fixed arrivals: in seconds 1 and 2 an attacker sends 20 000 ARP packets per second. Watch the ARP group pass only its 600 tokens in those seconds while every BGP packet still reaches the CPU, because the two groups have separate buckets.' },
    internals: [
      "**Config.** SONiC's default CoPP configuration is the template files/image_config/copp/copp_cfg.j2 in sonic-buildimage, rendered at boot into /etc/sonic/copp_cfg.json. coppmgrd merges it with CONFIG_DB's COPP_GROUP and COPP_TRAP tables. In the upstream template, queue4_group1 (bgp, lacp; action trap) and queue4_group2 (arp; action copy) use CPU queue 4 with 6000 and 600 pps, queue3_group1 (lldp, udld) uses queue 3 at 100 pps, queue4_group3 (dhcp_relay) 100 pps, queue1_group1 (ip2me) queue 1 at 6000 pps, and \"default\" queue 0 at 600 pps. Every group uses \"meter_type\": \"packets\", \"mode\": \"sr_tcm\" and \"red_action\": \"drop\". Values change between releases.",
      "**Program.** coppmgrd writes the merged result to APPL_DB's COPP_TABLE. orchagent's CoppOrch turns each group into a SAI host interface trap group with SAI_HOSTIF_TRAP_GROUP_ATTR_QUEUE and SAI_HOSTIF_TRAP_GROUP_ATTR_POLICER. That points to a SAI policer object with SAI_POLICER_ATTR_METER_TYPE (SAI_METER_TYPE_PACKETS or SAI_METER_TYPE_BYTES), SAI_POLICER_ATTR_MODE (sr_tcm maps to SAI_POLICER_MODE_SR_TCM), SAI_POLICER_ATTR_CIR and SAI_POLICER_ATTR_CBS.",
      "**Tune.** CoPP rates are a trade-off. Too low, and legitimate bursts (BGP updates after a link flap, ARP after a reboot) are dropped and protocols time out. Too high, and the CPU can still be overwhelmed. Details (optional): real policers add tokens continuously (sr_tcm is the single-rate three-color marker of RFC 2697). Refilling once per second, as the model does, gives the same totals per second but not the same behaviour inside a second.",
    ],
    experiments: [
      'Example 1: second 1 of the model. The ARP bucket holds 600 tokens. 20 000 ARP packets arrive: 600 pass and 19 400 are dropped in the ASIC. ARP never touches the BGP bucket, so all 200 BGP packets pass.',
      'Example 2: put ARP in BGP\'s group by calling police(0, arp[s]) before police(0, bgp[s]). In second 1 the 20 000 ARP packets take all 6000 tokens of the shared bucket, and every BGP packet is dropped. Separate groups are what isolate protocols from each other.',
      'Example 3: after the flood, in second 3, the ARP bucket is back at its CBS of 600, so the normal 50 ARP packets pass again. The CBS is the largest burst a group can send at once after being quiet.',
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
    int pkt_len = 90;                     // a small BGP frame, in bytes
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
      { q: 'Why put ARP and BGP in different trap groups?', options: ['So each has its own policer, and an ARP flood cannot use up BGP\'s rate', 'Because they use different CPU cores', 'SAI requires one group per protocol', 'To make ARP faster'], answer: 0, explain: 'Separate policers isolate protocols from each other.' },
      { q: 'A group has CIR 600 pps and CBS 600. ARP arrives at 20 000 packets per second for a minute. About how many per second reach the CPU?', options: ['600', '20 000', '0', '1200'], answer: 0, explain: 'After the first second the bucket only gets 600 tokens per second, so 600 pass and the rest are dropped.' },
      { q: 'Where are the excess packets dropped?', options: ['In the ASIC, before they reach the CPU', 'In the Linux kernel', 'In the BGP daemon', 'In Redis'], answer: 0, explain: 'The policer is in the ASIC; that is what protects the CPU.' },
      { q: 'In SONiC\'s upstream default CoPP template, which group does LLDP use?', options: ['queue3_group1', 'queue4_group1', 'queue4_group2', 'default'], answer: 0, explain: 'COPP_TRAP "lldp" has trap_group queue3_group1 (CPU queue 3, 100 pps by default).' },
    ],
    practical: { task: 'What does CoPP stand for?', accept: ['control plane policing', 'control-plane policing', 'control plane policer'], hint: 'It polices traffic going to the control plane.', explain: 'Control-plane policing: rate limits on traffic sent to the CPU.' },
  }),
];
