import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 15, status: 'ready' });

// m15-lab split into two parts: Predict a forwarding decision -> Trace a trap.
// Both parts reuse the m15-switch simulator (components/labs/m15/SwitchSimLab.tsx, prop: preset) and its
// starting configuration (lib/viz/m15sim.ts defaultConfig). Programs are small C MODELS of what the lab shows.
// CoPP group names and numbers checked against upstream sonic-buildimage files/image_config/copp/copp_cfg.j2;
// trap names against sonic-swss orchagent/copporch.cpp and SAI inc/saihostif.h.
export const parts: Lesson[] = [
  L({
    id: 'm15-lab.1', title: 'Predict a forwarding decision',
    summary: 'Read the switch configuration and predict where a packet goes (bridged, flooded, routed or dropped) before you step it through the simulator.',
    prerequisites: ['m15-vlan', 'm15-l3', 'm15-acl', 'm15-copp'],
    intro: [
      "Every packet injected into the lab ends with one **fate**: forwarded to one port, flooded to the other ports of its VLAN, dropped, or sent to the CPU. This part trains one skill: predict the fate from the configuration panel alone, then step the packet to check. Packets that go to the CPU are the subject of the next part.",
      "**Ask four questions, in order.** **1. Which VLAN?** An untagged frame gets the port's **PVID** (the VLAN where the port is an untagged member). A tagged frame uses its tag, and the port must be a tagged member of that VLAN or the frame is dropped. **2. Bridge or route?** If the destination MAC is the **router MAC** 02:00:00:00:00:aa, the packet is routed. Any other destination MAC is bridged inside the VLAN.",
      "**3. Which table entry?** A bridged frame looks up (VLAN, destination MAC) in the FDB: a hit gives one port, a miss means flood. A routed packet needs three lookups. The longest matching route gives a next-hop IP; for a **connected route** (a VLAN interface's own subnet) that is the destination itself. The neighbor table gives that IP's MAC, and the FDB gives the port behind that MAC. **4. Does the ACL allow it?** The highest-priority matching ACL row decides. A deny drops the packet even though the earlier stages found a port.",
      "The starting configuration: VLAN 10 (p1, p2 untagged, p4 tagged, interface 10.0.10.1/24), VLAN 20 (p3 untagged, p4 tagged, interface 10.0.20.1/24), a default route via 10.0.20.254, 192.168.0.0/16 via 10.0.20.13, a **blackhole route** (action drop) for 172.16.0.0/12, and an ACL that denies telnet (TCP port 23) into 10.0.20.0/24.",
    ],
    terms: [
      { term: 'Fate', meaning: 'What finally happens to a packet: forward, flood, drop, or send to the CPU.' },
      { term: 'PVID', meaning: 'Port VLAN ID: the VLAN an untagged frame is put in, the one where the port is an untagged member.' },
      { term: 'Router MAC', meaning: 'The MAC address of the switch\'s own routing interfaces. A frame sent to it is routed instead of bridged.' },
      { term: 'Connected route', meaning: 'The subnet of a VLAN interface (10.0.20.0/24 on Vlan20). Its next hop is the destination address itself.' },
      { term: 'Blackhole route', meaning: 'A route whose action is drop.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'l3' }, caption: 'Before each step, say what you expect. "Routed between VLANs" is loaded: predict the egress port and TTL, then step to Output. Then pick "Known unicast", "Unknown unicast (flood)", "Default route", "Blackhole route" and "ACL deny (telnet)", and predict each fate before pressing step.' },
    program: { code: `#include <stdio.h>

// A model of the lab's decision order for packets entering p1 (VLAN 10).
// rmac: dst MAC is the router MAC. fdb: port of the dst MAC (0 = unknown).
// route: 1 = found a neighbor in VLAN 20, 2 = blackhole. deny: the ACL denies it.
struct pkt { const char *what; int rmac, fdb, route, deny; };

int main(void) {
    struct pkt p[5] = {
        {"to h2 (in the FDB)", 0, 2, 0, 0}, {"to h4 (not in the FDB)", 0, 0, 0, 0},
        {"to 10.0.20.13 tcp 443", 1, 0, 1, 0}, {"to 10.0.20.13 tcp 23", 1, 0, 1, 1},
        {"to 172.16.1.1 tcp 443", 1, 0, 2, 0},
    };
    for (int i = 0; i < 5; i++) {
        printf("%-23s -> ", p[i].what);
        if (!p[i].rmac && p[i].fdb) printf("bridge to p%d\\n", p[i].fdb);
        else if (!p[i].rmac) printf("flood in VLAN 10: p2, p4\\n");
        else if (p[i].route == 2) printf("drop: blackhole route\\n");
        else if (p[i].deny) printf("drop: ACL deny\\n");
        else printf("route to p3 in VLAN 20, TTL 64 -> 63\\n");
    }
    return 0;
}
`, note: 'Each packet is reduced to the answers to the four questions: is the destination MAC the router MAC, which port the FDB gives (0 = unknown), what the route lookup found, and whether the ACL denies it. The if/else chain applies them in the order of the lab\'s stages. Compare each line with the lab presets of the same name.' },
    internals: [
      "**Resolve.** Real chips do not run the stages strictly one after another. The FDB lookup, the router MAC check and the ACL lookups often run in parallel, and a final resolution step combines their results with fixed priorities. An ACL deny overrides a forwarding result; a trap overrides forwarding. The lab applies the same priorities in sequence, which is why question 4 can cancel the port found by question 3.",
      "**State.** A prediction depends on the state of the tables now, not only on the configuration you typed. Learned MAC addresses stay in the FDB between injections: a frame to an unknown MAC is flooded, but once that host has sent a frame, the same packet is forwarded to one port. The ACL policer's tokens also persist between injections.",
      "**Egress.** For a routed packet, the egress VLAN and port come from the neighbor, not from the ingress side. 8.8.8.8 matches only the default route 0.0.0.0/0, so the next hop is 10.0.20.254. Its MAC 02:00:00:00:00:fe is in VLAN 20 behind p4 (a static FDB entry). p4 is a tagged member of VLAN 20, so the packet leaves p4 with tag 20, source MAC = router MAC and TTL 63.",
    ],
    experiments: [
      'Example 1: "Known unicast": an untagged frame on p1 to 02:00:00:00:00:02. It gets VLAN 10 (the PVID of p1). It is not sent to the router MAC, so it is bridged, and the FDB has that MAC in VLAN 10 on p2. Fate: forwarded to p2, untagged, because p2 is an untagged member.',
      'Example 2: "Default route": a frame on p1 to the router MAC, destination 8.8.8.8. Only 0.0.0.0/0 matches: next hop 10.0.20.254, neighbor MAC 02:00:00:00:00:fe, and the FDB says p4. Fate: forwarded to p4 with tag 20 and TTL 63.',
      'Example 3: "Blackhole route": destination 172.16.1.1 matches both 0.0.0.0/0 and 172.16.0.0/12. The longest prefix, /12, wins and its action is drop, so the default route is never used.',
      'Predict, then check: inject a frame on p1 tagged with VLAN 20. p1 is not a tagged member of VLAN 20, so the ingress VLAN stage drops it before any lookup.',
      'Predict, then check: inject "Unknown unicast (flood)", then the reply (in port p4, tag 10, src 02:00:00:00:00:04, dst 02:00:00:00:00:01), then the first packet again. Its fate changes from flood to forward to p4, because the reply taught the FDB where 02:00:00:00:00:04 lives.',
    ],
    debug: {
      brief: 'A pipeline model must drop telnet, and its ACL stage does set the action to DROP. Yet it prints "decision: forward, port 3". Step it.',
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
      hint: 'Look at what the routing stage writes into action after the ACL stage has run.',
      rootCause: 'The routing stage unconditionally sets action = FORWARD after the ACL stage has set DROP, so the later stage overwrites the earlier decision. Real pipelines avoid this with a fixed resolution order: a drop or trap from the ACL takes precedence over the forwarding result.',
      fix: 'Keep separate results (acl_action and the forwarding port) and combine them at the end: if (acl_action == DROP) drop; else forward to out_port. Or let a later stage fill in only fields that are still unset.',
    },
    quiz: [
      { q: 'With the starting configuration, an untagged frame enters p2 addressed to the router MAC, destination IP 192.168.7.7, TCP port 443. What is its fate?', options: ['Forwarded to p3, untagged, with TTL decremented', 'Forwarded to p4 with tag 20, via the default route', 'Flooded in VLAN 10', 'Dropped by the blackhole route'], answer: 0, explain: '192.168.0.0/16 (via 10.0.20.13) is longer than the default route. 10.0.20.13 is 02:00:00:00:00:03, which the FDB places on p3, an untagged member of VLAN 20. The ACL permits TCP 443.' },
      { q: 'A frame tagged with VLAN 10 arrives on p3, which is an untagged member of VLAN 20 only. What is its fate?', options: ['Dropped by the ingress VLAN filter', 'Flooded in VLAN 10', 'Flooded in VLAN 20', 'Sent to the CPU'], answer: 0, explain: 'A tagged frame keeps its tag, and p3 is not a tagged member of VLAN 10, so it is dropped before any lookup.' },
      { q: 'An untagged frame enters p1 addressed to a MAC that is not in the FDB. Where does it go?', options: ['p2 untagged and p4 tagged with VLAN 10', 'p2 only', 'p2, p3 and p4', 'Nowhere: it is dropped'], answer: 0, explain: 'Unknown unicast is flooded to every other member of VLAN 10: p2 (untagged member) and p4 (tagged member, so the copy carries tag 10). p3 is not in VLAN 10.' },
      { q: 'A routed TCP packet to 10.0.20.13, destination port 23, enters p1. The route and the neighbor are both found (p3). What is its fate?', options: ['Dropped by the ACL', 'Forwarded to p3', 'Sent to the CPU', 'Flooded in VLAN 20'], answer: 0, explain: 'The ACL row with priority 30 (deny TCP port 23 to 10.0.20.0/24) beats "permit all" at priority 10, and a deny overrides the forwarding result.' },
    ],
    practical: { task: 'With the starting configuration, which route entry decides the fate of a routed packet to 172.16.1.1? Give it as prefix/length.', accept: ['172.16.0.0/12'], hint: 'Two entries match. Which one is longer?', explain: '172.16.0.0/12 and 0.0.0.0/0 both match; the /12 is longer and its action is drop (blackhole).' },
  }),

  L({
    id: 'm15-lab.2', title: 'Trace a trap',
    summary: 'Follow a packet that the pipeline sends to the CPU: which stage traps it, which trap id it gets, which CoPP group polices it, and which CPU queue it reaches.',
    prerequisites: ['m15-lab.1'],
    intro: [
      "Some packets are not forwarded by the chip at all. Either they are addressed to the switch itself, or the chip cannot finish forwarding them on its own. The pipeline then applies a **trap**: it stops forwarding the packet and sends it to the CPU with a **trap id** that says why. A **copy** is different: the packet is forwarded as usual, and one extra copy goes to the CPU.",
      "In the lab, traps come from different stages. The L3 LPM stage traps a packet whose destination is one of the switch's own addresses (trap id `bgp` for TCP port 179, `ip2me` otherwise) and a packet with TTL 1 or less (`ttl_error`). The Next hop stage traps a routed packet whose next hop has no ARP entry yet (`neighbor_miss`). The L2 stage floods an ARP request and copies it to the CPU (`arp_req`).",
      "**Each trap id belongs to a CoPP group** (control plane policing). The group sets the **CPU queue** and a policer that limits how many packets per second may reach the CPU. The lab's groups follow SONiC's default CoPP configuration (`copp_cfg.j2` in sonic-buildimage): `bgp` is in queue4_group1 (CPU queue 4, 6000 packets per second), `neighbor_miss` in queue1_group3 (CPU queue 1, 200 per second), `ip2me` in queue1_group1 (CPU queue 1, 6000 per second), and `arp_req` in queue4_group2, whose action is copy.",
      "To trace a trap, note four things as you step: the stage that showed ↑, the trap id, the CoPP group with its policer verdict, **green / red** (admitted or dropped), and the CPU queue.",
    ],
    terms: [
      { term: 'Trap', meaning: 'Stop forwarding a packet and send it to the CPU instead.' },
      { term: 'Copy', meaning: 'Forward a packet normally and also send one copy to the CPU.' },
      { term: 'Trap id', meaning: 'The reason a packet went to the CPU, such as bgp or neighbor_miss.' },
      { term: 'CoPP', meaning: 'Control plane policing: a policer per group of trap ids that limits the packets sent to the CPU.' },
      { term: 'CPU queue', meaning: 'The queue a trapped packet waits in on its way to the host CPU; set by its CoPP group.' },
      { term: 'Green / red', meaning: 'A policer\'s verdict: green if a token was available (the packet passes), red if not (the packet is dropped).' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'nbr-miss' }, caption: '"Neighbor miss (trap)" is loaded: step it and watch the Next hop stage show ↑, then the Policer stage open the CoPP table for queue1_group3, then CPU queue 1. Then trace "BGP to the switch (trap)", "TTL 1 (trap)" and "ARP request (flood + copy)", noting for each the stage, the trap id, the group and the CPU queue.' },
    program: { code: `#include <stdio.h>

// A model of the lab's trap path: trap id -> CoPP group -> policer -> CPU queue.
// Groups as in SONiC's default CoPP configuration, except that the
// neighbor_miss bucket starts with 2 tokens so that a red packet appears.
struct group { const char *name; int queue; int tokens; };
static struct group groups[2] = { {"queue4_group1", 4, 6000}, {"queue1_group3", 1, 2} };

static void trap(const char *stage, const char *id, int g) {
    printf("%-8s trap %-13s -> %s: ", stage, id, groups[g].name);
    if (groups[g].tokens > 0) {
        groups[g].tokens--;
        printf("green, CPU queue %d\\n", groups[g].queue);
    } else {
        printf("red, dropped by CoPP\\n");
    }
}

int main(void) {
    trap("L3 LPM", "bgp", 0);                   // TCP port 179 to 10.0.20.1
    for (int i = 0; i < 3; i++) {
        trap("next hop", "neighbor_miss", 1);   // 10.0.20.77 has no ARP entry
    }
    return 0;
}
`, note: 'trap() is the last part of a trace: the group\'s policer either takes a token (green, the packet goes to the group\'s CPU queue) or has none left (red, dropped). The real queue1_group3 bucket holds 200 tokens; the model starts it at 2 so that the third neighbor miss turns red. Step into trap() and watch groups[1].tokens fall to 0.' },
    internals: [
      "**Trap.** A neighbor miss is trapped rather than dropped because the CPU can fix it. The chip knows the next hop's IP address but not its MAC.",
      "**Resolve.** The Linux kernel on the switch sends an ARP request. When the answer arrives, SONiC programs the new neighbor into the chip, and from then on packets to that host are forwarded in hardware without reaching the CPU.",
      "**Police.** The CoPP policer protects the CPU. In copp_cfg.j2 every group uses a packet-based single-rate meter (`meter_type` packets, `mode` sr_tcm) with a committed rate `cir` and a burst `cbs`, and `red_action` drop. A flood of packets with no ARP entry can therefore cost at most 200 packets per second of CPU work. In the lab, use \"1 second passes\" to refill the buckets.",
      "**Map to SAI.** Details (optional): the trap ids are names used in SONiC's CoPP configuration. orchagent (sonic-swss `orchagent/copporch.cpp`) maps each name to a SAI trap type from `saihostif.h`: `bgp` to SAI_HOSTIF_TRAP_TYPE_BGP, `neighbor_miss` to SAI_HOSTIF_TRAP_TYPE_NEIGHBOR_MISS, `ip2me` to SAI_HOSTIF_TRAP_TYPE_IP2ME, `arp_req` to SAI_HOSTIF_TRAP_TYPE_ARP_REQUEST. The `ttl_error` trap in the lab uses the lab's `default` group (CPU queue 0).",
    ],
    experiments: [
      'Example 1: "BGP to the switch (trap)": TCP port 179 to 10.0.20.1 arrives on p4 with tag 20. The longest match is 10.0.20.1/32, the switch\'s own address, so the L3 LPM stage traps it with trap id bgp. Group queue4_group1 has tokens (green), so it reaches CPU queue 4.',
      'Example 2: "Neighbor miss (trap)": 10.0.20.77 is inside the connected subnet 10.0.20.0/24, so the next hop is 10.0.20.77 itself. The neighbor table has no entry for it, so the Next hop stage traps it: trap id neighbor_miss, group queue1_group3, CPU queue 1.',
      'Example 3: "ARP request (flood + copy)": a broadcast on p1. The L2 stage floods it to p2 and p4 (tagged 10). Because it is an ARP request, it also sends a copy with trap id arp_req (group queue4_group2, CPU queue 4). The fate is a flood plus a CPU copy, not a trap.',
      'Trace "TTL 1 (trap)": which stage traps it, and why is no route lookup result used?',
      'Send a packet to the switch: change the destination IP of "Routed between VLANs" to 10.0.10.1 (the switch\'s address on Vlan10) and inject. Which trap id do you get, and which CPU queue?',
    ],
    debug: {
      brief: 'In this pipeline model, ARP requests should reach the other hosts of VLAN 10 and also the CPU. It prints "flooded: no, copy to CPU: yes". Step it.',
      code: `#include <stdio.h>

#define TRAP 0
#define COPY 1

int main(void) {
    int action = COPY;     // arp_req is in queue4_group2, whose action is copy
    int flooded = 1;       // the L2 stage chose: broadcast, flood in VLAN 10
    int to_cpu = 0;

    if (action == TRAP || action == COPY) {
        to_cpu = 1;
        flooded = 0;
    }
    printf("flooded: %s, copy to CPU: %s\\n", flooded ? "yes" : "no", to_cpu ? "yes" : "no");
    return 0;
}
`,
      hint: 'Which of the two actions should cancel forwarding?',
      rootCause: 'The model treats copy like trap: both set to_cpu and clear flooded. Only trap replaces forwarding; copy keeps the forwarding decision and adds a CPU copy. With this bug, hosts in VLAN 10 would never see ARP requests, so they could not answer each other.',
      fix: 'Set to_cpu = 1 for both actions, but clear flooded only when action == TRAP.',
    },
    quiz: [
      { q: 'In the lab, a BGP packet (TCP port 179) addressed to 10.0.20.1 arrives on p4. Which CPU queue does it reach?', options: ['4', '1', '0', 'None: it is forwarded'], answer: 0, explain: 'Trap id bgp belongs to queue4_group1, which uses CPU queue 4 (as in SONiC\'s default CoPP configuration).' },
      { q: 'A routed packet to 10.0.20.77 enters the lab. 10.0.20.77 has no neighbor entry. Which stage traps it, with which trap id?', options: ['Next hop, neighbor_miss', 'L3 LPM, ip2me', 'L2 FDB, arp_req', 'Ingress VLAN, ttl_error'], answer: 0, explain: 'The route lookup succeeds (connected 10.0.20.0/24); only the neighbor lookup fails, so the Next hop stage traps it as neighbor_miss.' },
      { q: 'An ARP request (broadcast) enters p1. What is its fate in the lab?', options: ['Flooded to p2 and p4 (tagged), plus a copy to the CPU on queue 4', 'Trapped to the CPU only', 'Dropped', 'Forwarded to the router MAC only'], answer: 0, explain: 'arp_req is in queue4_group2, whose action is copy: the flood goes ahead and one copy goes to CPU queue 4.' },
      { q: 'In the lesson program, what does the fourth line end with?', options: ['red, dropped by CoPP', 'green, CPU queue 1', 'green, CPU queue 4', 'red, CPU queue 1'], answer: 0, explain: 'The neighbor_miss bucket starts with 2 tokens. The second and third lines take them; the third neighbor miss (fourth line) finds the bucket empty.' },
    ],
    practical: { task: 'Which CoPP group does the trap id neighbor_miss belong to, in the lab and in SONiC\'s default CoPP configuration?', accept: ['queue1_group3'], hint: 'Step "Neighbor miss (trap)" to the Policer stage and read the table.', explain: 'neighbor_miss is in queue1_group3: CPU queue 1, 200 packets per second.' },
  }),
];
