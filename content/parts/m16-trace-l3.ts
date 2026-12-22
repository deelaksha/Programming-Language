import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 16, status: 'ready' });

// m16-trace-l3 split into two parts: Assign address -> Trace static route.
// Checked against public upstream SONiC: sonic-utilities config/main.py (interface ip add, route add),
// sonic-swss cfgmgr/intfmgr.cpp, orchagent/intfsorch.cpp, routeorch.cpp, neighorch.cpp, cfgmgr/nbrmgr.cpp,
// fpmsyncd/routesync.cpp, sonic-buildimage src/sonic-bgpcfgd (StaticRouteMgr), sonic-sairedis
// meta/SaiSerialize.cpp, and the OCP SAI headers. Programs are simulated traces; ids are illustrative.
export const parts: Lesson[] = [
  L({
    id: 'm16-trace-l3.1', title: 'Assign address: config interface ip add',
    summary: '`config interface ip add Ethernet4 10.0.0.1/24` makes Ethernet4 a routed port. intfmgrd configures Linux, and IntfsOrch creates a router interface and an "IP to me" route to the CPU.',
    prerequisites: ['m16-trace-vlan'],
    intro: [
      'The VLAN trace stayed in layer 2. This one adds layer 3: `sudo config interface ip add Ethernet4 10.0.0.1/24`. The CLI refuses a port that is a VLAN member or a PortChannel member ("Interface Ethernet4 is a member of vlan"). Otherwise it writes two CONFIG_DB entries: `INTERFACE|Ethernet4` (only if it does not exist yet) and `INTERFACE|Ethernet4|10.0.0.1/24`, both with the placeholder field NULL = NULL.',
      '**intfmgrd** (swss container) adds the address to the Linux netdev: `ip address add 10.0.0.1/24 broadcast 10.0.0.255 dev Ethernet4`. It then produces APPL_DB `INTF_TABLE:Ethernet4` and `INTF_TABLE:Ethernet4:10.0.0.1/24` {scope global, family IPv4}, and marks the address ok in STATE_DB (`INTERFACE_TABLE|Ethernet4|10.0.0.1/24`).',
      '**IntfsOrch** (in orchagent) creates a **router interface** (RIF) for Ethernet4: the port\'s layer-3 identity, with the virtual router (the default **VRF**), the switch MAC as source MAC, type PORT and an MTU. Ethernet4 is now a **routed port**. For the address itself, IntfsOrch creates an "IP to me" route, the **IP2ME route** `10.0.0.1/32`, whose next hop is the CPU port. Packets addressed to the switch are delivered to Linux.',
      'The subnet 10.0.0.0/24 arrives by another road. The kernel creates the **connected route** when the address is added, zebra (FRR, bgp container) learns it, and fpmsyncd writes `ROUTE_TABLE:10.0.0.0/24` with ifname Ethernet4. RouteOrch programs it with the RIF as its next hop.',
    ],
    terms: [
      { term: 'Router interface (RIF)', meaning: 'SAI object that gives a port, LAG or VLAN a layer-3 identity: VRF, source MAC, MTU.' },
      { term: 'Routed port', meaning: 'A port with a RIF (it has IP addresses). It cannot also be a VLAN member.' },
      { term: 'IP2ME route', meaning: 'A /32 (or /128) route for one of the switch\'s own addresses, with the CPU port as next hop.' },
      { term: 'Connected route', meaning: 'The subnet route an interface address implies: 10.0.0.0/24 on Ethernet4.' },
      { term: 'VRF', meaning: 'Virtual routing and forwarding instance: a separate routing table. SAI calls it a virtual router.' },
    ],
    program: { code: String.raw`#include <stdio.h>

// A simulated trace of "config interface ip add Ethernet4 10.0.0.1/24".
// Ids are illustrative: 0x21 = SWITCH, 0x03 = VIRTUAL_ROUTER, 0x06 = ROUTER_INTERFACE.
unsigned long long vid_of(unsigned type, unsigned long long index) {
    return ((unsigned long long)type << 48) | index;
}

int main(void) {
    unsigned long long sw = vid_of(0x21, 0), vr = vid_of(0x03, 2), rif = vid_of(0x06, 4);
    printf("CONFIG_DB  INTERFACE|Ethernet4  NULL=NULL\n");
    printf("CONFIG_DB  INTERFACE|Ethernet4|10.0.0.1/24  NULL=NULL\n");
    printf("intfmgrd   ip address add 10.0.0.1/24 broadcast 10.0.0.255 dev Ethernet4\n");
    printf("APPL_DB    INTF_TABLE:Ethernet4:10.0.0.1/24  scope=global family=IPv4\n");
    printf("orchagent  create_router_interface(TYPE_PORT, Ethernet4) -> oid:0x%llx\n", rif);
    printf("orchagent  create_route_entry(10.0.0.1/32, NEXT_HOP_ID=CPU port)\n");
    printf("ASIC_DB    ASIC_STATE:SAI_OBJECT_TYPE_ROUTE_ENTRY:"
           "{\"dest\":\"10.0.0.1/32\",\"switch_id\":\"oid:0x%llx\",\"vr\":\"oid:0x%llx\"}\n", sw, vr);
    return 0;
}
`, note: 'A simulated trace. Compare the two ASIC objects: the router interface gets an object id (type 0x06), but the route entry does not. Its ASIC_DB key is the route itself, written as JSON: destination prefix, switch id and virtual router id.' },
    internals: [
      '**Create the RIF.** IntfsOrch\'s router interface attributes (upstream intfsorch.cpp, abridged): `SAI_ROUTER_INTERFACE_ATTR_VIRTUAL_ROUTER_ID`, `SAI_ROUTER_INTERFACE_ATTR_SRC_MAC_ADDRESS`, `SAI_ROUTER_INTERFACE_ATTR_TYPE = SAI_ROUTER_INTERFACE_TYPE_PORT`, `SAI_ROUTER_INTERFACE_ATTR_PORT_ID`, `SAI_ROUTER_INTERFACE_ATTR_MTU`.',
      '**Route to me.** addIp2MeRoute sets `SAI_ROUTE_ENTRY_ATTR_PACKET_ACTION = SAI_PACKET_ACTION_FORWARD` and `SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID = cpu_port.m_port_id`. "Forward to the CPU port" is how SONiC says "deliver to me".',
      '**Key the route.** Route entries have no object id. Their ASIC_DB key is the serialized sai_route_entry_t, with the fields in the fixed order dest, switch_id, vr (sai_serialize_route_entry in sonic-sairedis meta/SaiSerialize.cpp), for example `{"dest":"0.0.0.0/0","switch_id":"oid:0x21000000000000","vr":"oid:0x3000000000022"}`. The switch VID has index 0 on the first switch, so there it is always 0x21 followed by zeros.',
      '**Switched or routed.** A port is either switched (it has a bridge port) or routed (it has a RIF), never both. The CLI refuses a port that is in VLAN_MEMBER (or whose mode is trunk or access), and PortsOrch refuses to make a bridge port for a port that has a RIF.',
    ],
    experiments: [
      'Example 1: `sudo config interface ip add Ethernet4 10.0.0.1/24` on an Ethernet4 with no address yet writes two keys, `INTERFACE|Ethernet4` and `INTERFACE|Ethernet4|10.0.0.1/24`. A second address on the same port writes only the second kind of key, because the port entry already exists.',
      'Example 2: intfmgrd computes the broadcast address 10.0.0.255 from the prefix: the address with all host bits (the last 8 for /24) set to 1.',
      'Example 3: a packet to 10.0.0.1 matches the IP2ME route 10.0.0.1/32, whose next hop is the CPU port, so the ASIC sends it to Linux. A packet to 10.0.0.9 matches only 10.0.0.0/24 and goes out of Ethernet4, provided the ASIC knows the MAC of 10.0.0.9 (a neighbor entry, two parts later).',
      'In the program, change the address to 172.16.5.1/16 and update every line, including the broadcast address and the /32 route.',
    ],
    debug: {
      brief: 'A helper that computes the broadcast address for `ip address add … broadcast …` prints 255.255.255.1 for 10.0.0.1/24. Run it.',
      code: String.raw`#include <stdio.h>

// Broadcast address of 10.0.0.1/24: should be 10.0.0.255.
int main(void) {
    unsigned int ip = 0x0A000001u;            // 10.0.0.1
    unsigned int mask = 0xFFFFFF00u;          // /24
    unsigned int bcast = ip | mask;
    printf("broadcast %u.%u.%u.%u\n", (bcast >> 24) & 255, (bcast >> 16) & 255, (bcast >> 8) & 255, bcast & 255);
    return 0;
}
`,
      hint: 'Which bits of the address must be set to 1: the network bits or the host bits?',
      rootCause: 'The broadcast address keeps the network part and sets every host bit to 1. `ip | mask` sets the network bits instead, giving 255.255.255.1. The host bits are the ones that are 0 in the mask, that is `~mask`.',
      fix: '`unsigned int bcast = ip | ~mask;` prints 10.0.0.255.',
    },
    quiz: [
      { q: 'Which daemon runs `ip address add 10.0.0.1/24 … dev Ethernet4`?', options: ['intfmgrd', 'vlanmgrd', 'orchagent', 'fpmsyncd'], answer: 0, explain: 'intfmgrd mirrors interface addresses into Linux, then produces INTF_TABLE entries in APPL_DB.' },
      { q: 'What is the next hop of the "IP to me" route 10.0.0.1/32?', options: ['The CPU port', 'The RIF of Ethernet4', '10.0.0.2', 'None: its action is DROP'], answer: 0, explain: 'addIp2MeRoute sets NEXT_HOP_ID = cpu_port.m_port_id with action FORWARD.' },
      { q: 'Why does a route entry have no oid:0x… in its ASIC_DB key?', options: ['It is keyed by its contents: prefix, switch and virtual router', 'syncd has not processed it yet', 'Routes are stored only in APPL_DB', 'It is a vendor object'], answer: 0, explain: 'Route entries are "entry" objects: the sai_route_entry_t key (dest, switch_id, vr) identifies them, serialized as JSON.' },
      { q: 'Which CONFIG_DB key carries the address itself?', options: ['INTERFACE|Ethernet4|10.0.0.1/24', 'INTERFACE|Ethernet4', 'INTF_TABLE:Ethernet4:10.0.0.1/24', 'ROUTE_TABLE:10.0.0.0/24'], answer: 0, explain: 'INTERFACE|Ethernet4 only marks the port as routed; the address is in the second key. INTF_TABLE is the APPL_DB table.' },
    ],
    practical: { task: 'Write the APPL_DB key intfmgrd produces for the address 192.168.1.1/24 on Ethernet8.', accept: ['intf_table:ethernet8:192.168.1.1/24'], hint: 'INTF_TABLE, then the port, then the prefix, separated by ":".', explain: 'INTF_TABLE:Ethernet8:192.168.1.1/24.' },
  }),

  L({
    id: 'm16-trace-l3.2', title: 'Trace static route: config route add',
    summary: 'A static route goes CONFIG_DB → bgpcfgd → FRR → fpmsyncd → APPL_DB. RouteOrch programs it only once the next hop\'s neighbor is known.',
    prerequisites: ['m16-trace-l3.1'],
    intro: [
      '`sudo config route add prefix 192.168.10.0/24 nexthop 10.0.0.2` writes `STATIC_ROUTE|default|192.168.10.0/24` to CONFIG_DB with nexthop 10.0.0.2. The CLI also fills nexthop-vrf, ifname, distance 0 and blackhole false. The key has the VRF name in the middle: `default` when no VRF is given.',
      '**No swss manager handles it.** Routing belongs to the routing suite in the bgp container (**FRR, zebra, staticd**). There, **bgpcfgd**\'s StaticRouteMgr subscribes to CONFIG_DB STATIC_ROUTE and turns the entry into an FRR `ip route 192.168.10.0/24 10.0.0.2 …` command. staticd and zebra resolve the next hop through the connected subnet 10.0.0.0/24, install the route in the Linux kernel and stream it over **FPM** to **fpmsyncd**. fpmsyncd writes APPL_DB `ROUTE_TABLE:192.168.10.0/24` {nexthop 10.0.0.2, ifname Ethernet4}.',
      '**RouteOrch** needs a SAI **next hop** for 10.0.0.2 on Ethernet4, and **NeighOrch creates next hops only once the neighbor\'s MAC is known**. Until then the route stays pending in RouteOrch. NeighOrch writes `NEIGH_RESOLVE_TABLE:Ethernet4:10.0.0.2` to APPL_DB, and **nbrmgrd** adds an incomplete neighbor to the kernel, which makes Linux send an ARP request.',
      'When the neighbor appears (next lesson), NeighOrch creates the next hop, and RouteOrch\'s retry calls `create_route_entry` for 192.168.10.0/24 with `SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID`. From then on the ASIC forwards packets to 192.168.10.x by itself: **LPM** (longest-prefix match), MAC rewrite, TTL decrement, no CPU.',
    ],
    terms: [
      { term: 'FRR, zebra, staticd', meaning: 'The routing suite in the bgp container. zebra manages the routing table; staticd handles static routes.' },
      { term: 'bgpcfgd', meaning: 'Daemon in the bgp container that turns CONFIG_DB routing entries (BGP neighbors, static routes …) into FRR commands.' },
      { term: 'FPM', meaning: 'Forwarding Plane Manager: the interface over which zebra streams routes to fpmsyncd.' },
      { term: 'Next hop', meaning: 'SAI object meaning "send to this IP via this RIF". Routes point at next hops (or next-hop groups for ECMP).' },
      { term: 'LPM', meaning: 'Longest-prefix match: among all routes containing the destination, the most specific one wins.' },
    ],
    program: { code: String.raw`#include <stdio.h>

// A simulated trace of "config route add prefix 192.168.10.0/24 nexthop 10.0.0.2".
// Pass 1: the neighbor 10.0.0.2 is unknown, so the route waits. Pass 2: it is known.
int main(void) {
    int neighbor_known = 0;
    printf("CONFIG_DB  STATIC_ROUTE|default|192.168.10.0/24  nexthop=10.0.0.2\n");
    printf("bgpcfgd    FRR: ip route 192.168.10.0/24 10.0.0.2\n");
    printf("zebra      next hop 10.0.0.2 is in connected 10.0.0.0/24 on Ethernet4\n");
    printf("fpmsyncd   APPL_DB ROUTE_TABLE:192.168.10.0/24  nexthop=10.0.0.2 ifname=Ethernet4\n");
    for (int pass = 1; pass <= 2; pass++) {
        if (!neighbor_known) {
            printf("pass %d     RouteOrch: no next hop yet, route stays pending\n", pass);
            printf("pass %d     NeighOrch: APPL_DB NEIGH_RESOLVE_TABLE:Ethernet4:10.0.0.2\n", pass);
            neighbor_known = 1;      // nbrmgrd triggers ARP; the reply arrives
        } else {
            printf("pass %d     create_route_entry(192.168.10.0/24, NEXT_HOP_ID=oid:0x%llx)\n",
                   pass, (0x04ULL << 48) | 5);
        }
    }
    return 0;
}
`, note: 'A simulated trace with RouteOrch\'s retry made visible. Step the loop: on pass 1 the route cannot be programmed, so it stays pending and a neighbor resolution is requested; the ARP reply is modelled by neighbor_known = 1; on pass 2 the route is created. 0x04 is SAI_OBJECT_TYPE_NEXT_HOP; the id is illustrative.' },
    internals: [
      '**Configure FRR.** Static routes are configuration of the routing suite, not of swss. So they appear in APPL_DB ROUTE_TABLE next to BGP routes, written by the same fpmsyncd. A static route whose next hop is not reachable never appears in APPL_DB at all: zebra does not install it. The CONFIG_DB key format is `STATIC_ROUTE|<vrf>|<prefix>`; config/main.py builds it as vrf_name + "|" + prefix.',
      '**Resolve the neighbor.** RouteOrch looks the next hop up in NeighOrch. If it is absent, it calls `m_neighOrch->resolveNeighbor(…)`, which writes NEIGH_RESOLVE_TABLE in APPL_DB. nbrmgrd consumes that table and adds a neighbor in state NUD_INCOMPLETE over netlink, which makes the kernel send an ARP request. A route stuck this way shows up as an APPL_DB route with no ASIC_DB counterpart.',
      '**Program the ASIC.** The route becomes an entry in the longest-prefix-match table pointing at a next hop. The next hop points at the RIF and, through the neighbor entry, at the destination MAC. Hardware uses dedicated structures (TCAM or algorithmic tries in SRAM) but must give the same answer as a simple "longest matching prefix wins" search.',
    ],
    experiments: [
      'Example 1: `sudo config route add prefix 172.16.0.0/16 nexthop 10.0.0.2` writes `STATIC_ROUTE|default|172.16.0.0/16`. With `prefix vrf Vrf1 172.16.0.0/16` the middle part becomes Vrf1 (the CLI first checks that Vrf1 exists).',
      'Example 2: take a next hop 10.9.9.9 that is in no connected subnet. The CONFIG_DB entry is written and FRR has the configuration, but zebra cannot resolve it. Nothing reaches ROUTE_TABLE, and orchagent never sees the route.',
      'Example 3: with routes 192.168.10.0/24 and 0.0.0.0/0 installed, a packet to 192.168.10.5 uses the /24 (24 matching bits beat 0), and a packet to 8.8.8.8 uses the /0.',
      'In the program, start with neighbor_known = 1. How many passes print a line now, and what does that correspond to on a switch?',
    ],
    debug: {
      brief: 'A prefix-match helper never selects the default route 0.0.0.0/0: 8.8.8.8 finds no route at all (on this machine, gcc -O0 on x86-64). Read it and find the problem.',
      code: String.raw`#include <stdio.h>

// Longest-prefix match with a default route 0.0.0.0/0 that is never chosen.
unsigned int r_prefix[2] = {0xC0A80A00u, 0x00000000u};
int r_len[2] = {24, 0};

unsigned int mask_of(int len) {
    return 0xFFFFFFFFu << (32 - len);
}

int main(void) {
    unsigned int dst = 0x08080808u;          // 8.8.8.8
    int best = -1;
    for (int i = 0; i < 2; i++) {
        if ((dst & mask_of(r_len[i])) == r_prefix[i]) {
            best = i;
        }
    }
    printf("8.8.8.8 -> route %d\n", best);
    return 0;
}
`,
      hint: 'What is 32 - len for the default route, and what does C say about shifting a 32-bit value by 32?',
      rootCause: 'For len = 0 the shift is `0xFFFFFFFFu << 32`, which is undefined behaviour in C17 (the shift count must be less than the width of the promoted type, §6.5.7). On x86-64 the shl instruction uses only the low 5 bits of the count, so at -O0 gcc computed a shift by 0 and the mask stayed 0xFFFFFFFF; 8.8.8.8 & mask is not 0, so the default route never matched. Another compiler, optimisation level or CPU may give something else: the result is not defined.',
      fix: 'Handle /0 explicitly: `if (len == 0) return 0;` before the shift (or compute in a 64-bit type).',
    },
    quiz: [
      { q: 'Which daemon writes ROUTE_TABLE:192.168.10.0/24 into APPL_DB for a static route?', options: ['fpmsyncd', 'intfmgrd', 'vlanmgrd', 'orchagent'], answer: 0, explain: 'Static routes go through FRR; zebra streams installed routes over FPM to fpmsyncd, which writes ROUTE_TABLE.' },
      { q: 'The neighbor 10.0.0.2 has not answered ARP yet. Where is the static route?', options: ['In APPL_DB, pending in RouteOrch until the next hop exists', 'In ASIC_DB pointing at the CPU', 'Only in CONFIG_DB', 'Deleted'], answer: 0, explain: 'zebra installed it (the next hop is in a connected subnet), so it is in APPL_DB; RouteOrch keeps it pending until NeighOrch has the next hop.' },
      { q: 'Which process turns the CONFIG_DB STATIC_ROUTE entry into FRR configuration in upstream SONiC\'s default setup?', options: ['bgpcfgd (StaticRouteMgr)', 'vlanmgrd', 'syncd', 'neighsyncd'], answer: 0, explain: 'StaticRouteMgr in bgpcfgd subscribes to CONFIG_DB STATIC_ROUTE and pushes ip route commands to FRR.' },
      { q: 'Which APPL_DB table does NeighOrch write to ask for ARP resolution?', options: ['NEIGH_RESOLVE_TABLE', 'NEIGH_TABLE', 'ROUTE_TABLE', 'INTF_TABLE'], answer: 0, explain: 'NEIGH_RESOLVE_TABLE is consumed by nbrmgrd. NEIGH_TABLE is where learned neighbors arrive, written by neighsyncd.' },
    ],
    practical: { task: 'Write the CONFIG_DB key for a static route to 172.16.0.0/16 in the default VRF.', accept: ['static_route|default|172.16.0.0/16'], hint: 'TABLE|vrf|prefix.', explain: 'STATIC_ROUTE|default|172.16.0.0/16: the CLI builds the key as vrf_name + "|" + prefix.' },
  }),
];
