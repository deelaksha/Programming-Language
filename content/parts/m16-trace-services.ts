import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 16, status: 'ready' });

// m16-trace-services split into four parts: Trace neighbor -> Trace ACL -> Trace sample -> Trace CoPP.
// Checked against public upstream SONiC: sonic-swss neighsyncd/neighsync.cpp, orchagent/neighorch.cpp,
// aclorch.cpp, sfloworch.cpp, copporch.cpp, orchdaemon.cpp, cfgmgr/sflowmgr.cpp and coppmgr.cpp/.h;
// sonic-utilities config/main.py and acl_loader/main.py; sonic-buildimage files/image_config/copp
// (copp_cfg.j2, copp-config.sh) and dockers/docker-sflow; sonic-sairedis meta/SaiSerialize.cpp; and the
// OCP SAI headers (saihostif.h, saipolicer.h, saisamplepacket.h, saiacl.h, saiswitch.h).
// Programs are simulated traces; the object ids they print are illustrative.
export const parts: Lesson[] = [
  L({
    id: 'm16-trace-services.1', title: 'Trace neighbor: an ARP reply becomes a next hop',
    summary: 'A learned neighbor starts in the Linux kernel, not in the CLI. neighsyncd copies it to APPL_DB, and NeighOrch creates a neighbor entry and a next hop, which unblocks waiting routes.',
    prerequisites: ['m16-trace-l3'],
    intro: [
      'The static route of the last lesson was waiting for 10.0.0.2. Its ARP reply is trapped to the CPU (ARP is one of the CoPP traps, part 4) and reaches the Linux netdev Ethernet4. The kernel adds a neighbor: `10.0.0.2 dev Ethernet4 lladdr 00:11:22:33:44:55`. **Neighbors are learned, not configured**: there is no CLI command and no CONFIG_DB entry.',
      '**neighsyncd** (swss container) listens to the kernel\'s neighbor table over **netlink**. It writes APPL_DB `NEIGH_TABLE:Ethernet4:10.0.0.2` {neigh 00:11:22:33:44:55, family IPv4}. From here on the path is the familiar one.',
      '**NeighOrch** (orchagent) creates two SAI objects. The first is a **neighbor entry**, keyed by (IP, router interface), with `SAI_NEIGHBOR_ENTRY_ATTR_DST_MAC_ADDRESS`: the MAC the ASIC writes into frames sent to 10.0.0.2. The second is a **next hop** {`SAI_NEXT_HOP_ATTR_TYPE = SAI_NEXT_HOP_TYPE_IP`, `SAI_NEXT_HOP_ATTR_IP = 10.0.0.2`, `SAI_NEXT_HOP_ATTR_ROUTER_INTERFACE_ID` = Ethernet4\'s RIF}.',
      'RouteOrch\'s next pass finds the next hop. It creates the pending route 192.168.10.0/24 with `SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID` = that next hop. The neighbor is the missing piece that turns a configured route into a working one.',
    ],
    terms: [
      { term: 'Neighbor entry', meaning: 'SAI object keyed by (IP, RIF); holds the destination MAC written into frames sent to that IP.' },
      { term: 'neighsyncd', meaning: 'swss daemon that mirrors kernel ARP/ND entries into APPL_DB NEIGH_TABLE.' },
      { term: 'netlink', meaning: 'Linux socket interface for reading and changing kernel tables (links, addresses, routes, neighbors).' },
    ],
    program: { code: String.raw`#include <stdio.h>

// A simulated trace of a learned neighbor: ARP reply from 10.0.0.2 on Ethernet4.
// Ids are illustrative: 0x21 = SWITCH, 0x06 = ROUTER_INTERFACE, 0x04 = NEXT_HOP.
unsigned long long vid_of(unsigned type, unsigned long long index) {
    return ((unsigned long long)type << 48) | index;
}

int main(void) {
    unsigned long long sw = vid_of(0x21, 0), rif = vid_of(0x06, 4), nh = vid_of(0x04, 5);
    const char *mac = "00:11:22:33:44:55";
    printf("kernel      10.0.0.2 dev Ethernet4 lladdr %s\n", mac);
    printf("neighsyncd  APPL_DB NEIGH_TABLE:Ethernet4:10.0.0.2  neigh=%s family=IPv4\n", mac);
    printf("orchagent   create_neighbor_entry(DST_MAC_ADDRESS=%s)\n", mac);
    printf("ASIC_DB     ASIC_STATE:SAI_OBJECT_TYPE_NEIGHBOR_ENTRY:"
           "{\"ip\":\"10.0.0.2\",\"rif\":\"oid:0x%llx\",\"switch_id\":\"oid:0x%llx\"}\n", rif, sw);
    printf("orchagent   create_next_hop(TYPE_IP, IP=10.0.0.2, RIF=oid:0x%llx) -> oid:0x%llx\n", rif, nh);
    printf("orchagent   RouteOrch retry: 192.168.10.0/24 NEXT_HOP_ID=oid:0x%llx\n", nh);
    return 0;
}
`, note: 'A simulated trace. The first line is the kernel, not a CLI: that is the shape of every learned entry. Notice the neighbor entry has no object id (its key is the IP plus the RIF it belongs to), while the next hop does (type 0x04), and the route points at the next hop by that id.' },
    internals: [
      '**Resolve.** The resolution loop closes here. In the last lesson RouteOrch asked NeighOrch to resolve 10.0.0.2 (APPL_DB NEIGH_RESOLVE_TABLE), and nbrmgrd made the kernel send an ARP request. The reply created the kernel neighbor, and neighsyncd brought it back up into APPL_DB.',
      '**Split.** Why two objects: the neighbor entry is what the ASIC uses to rewrite the destination MAC (host route behaviour); the next hop is what routes point at. Many routes can share one next hop, so when the MAC changes only the neighbor entry is updated.',
      '**Serialize.** The ASIC_DB key of a neighbor entry is JSON with the keys in alphabetical order: ip, rif, switch_id (sai_serialize_neighbor_entry in sonic-sairedis). For example `{"ip":"10.0.0.2","rif":"oid:0x6000000000004","switch_id":"oid:0x21000000000000"}`. sai_serialize_mac prints MAC values in ASIC_DB upper-case, so the attribute reads 00:11:22:33:44:55 here only because it has no letters.',
      '**Age out.** When a neighbor ages out of the kernel, neighsyncd deletes the NEIGH_TABLE key and NeighOrch removes the objects. Routes using the next hop must first move away.',
    ],
    experiments: [
      'Example 1: a host 10.0.0.9 on the same subnet sends an ARP request to the switch. The kernel learns 10.0.0.9 too. A second key, `NEIGH_TABLE:Ethernet4:10.0.0.9`, appears without anyone configuring it.',
      'Example 2: the neighbor\'s MAC changes (a new server behind the same IP). neighsyncd rewrites the neigh field, and NeighOrch updates SAI_NEIGHBOR_ENTRY_ATTR_DST_MAC_ADDRESS. The next hop and all routes using it keep their ids.',
      'Example 3: on a switch, `redis-cli -n 0 KEYS "NEIGH_TABLE:*"` lists the learned neighbors as APPL_DB keys, and `ip neigh show dev Ethernet4` lists the same neighbors from the kernel. The two should agree. That comparison is the first check when a route is stuck.',
      'In the program, change the MAC to "00:aa:bb:cc:dd:ee". Decide how the ASIC_DB attribute would print it.',
    ],
    debug: {
      brief: 'A simplified route handler loses routes whose next hop is learned a moment later: the route to 192.168.10.0/24 is never programmed although the neighbor answers. Run it.',
      code: String.raw`#include <stdio.h>

// Two passes of a route handler. The ARP reply arrives between them.
int main(void) {
    int neighbor_known = 0;
    int pending = 1;                         // the route 192.168.10.0/24
    for (int pass = 1; pass <= 2; pass++) {
        if (pending) {
            if (neighbor_known) {
                printf("pass %d: route programmed\n", pass);
                pending = 0;
            } else {
                printf("pass %d: no next hop, giving up\n", pass);
                pending = 0;
            }
        }
        neighbor_known = 1;                  // the ARP reply arrives
    }
    printf("route pending at the end: %d\n", pending);
    return 0;
}
`,
      hint: 'What should happen to a route whose next hop does not exist yet?',
      rootCause: 'The "no next hop" branch clears pending, so the route is dropped instead of retried. RouteOrch does the opposite: an entry that cannot be programmed stays in m_toSync (it++ instead of erase), and the next pass, after the neighbor exists, programs it.',
      fix: 'Keep the route pending in that branch (delete `pending = 0;` there). Pass 2 then prints "route programmed".',
    },
    quiz: [
      { q: 'Which is the first Redis database to receive anything when a neighbor is learned by ARP?', options: ['APPL_DB (NEIGH_TABLE)', 'CONFIG_DB', 'ASIC_DB', 'COUNTERS_DB'], answer: 0, explain: 'There is no configuration: neighsyncd writes APPL_DB from the kernel neighbor table.' },
      { q: 'Which SAI attribute holds the neighbor\'s MAC?', options: ['SAI_NEIGHBOR_ENTRY_ATTR_DST_MAC_ADDRESS', 'SAI_NEXT_HOP_ATTR_IP', 'SAI_ROUTER_INTERFACE_ATTR_SRC_MAC_ADDRESS', 'SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID'], answer: 0, explain: 'The neighbor entry stores the destination MAC; SRC_MAC_ADDRESS on the RIF is the switch\'s own MAC.' },
      { q: 'Which object does a route point at?', options: ['The next hop, by its object id', 'The neighbor entry, by its JSON key', 'The ARP table in Linux', 'The port directly'], answer: 0, explain: 'SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID holds the next hop\'s id; the next hop refers to the RIF and IP, and the neighbor entry supplies the MAC.' },
    ],
    practical: { task: 'Write the APPL_DB key neighsyncd produces for neighbor 10.0.0.9 learned on Ethernet4.', accept: ['neigh_table:ethernet4:10.0.0.9'], hint: 'NEIGH_TABLE, the interface, the IP, separated by ":".', explain: 'NEIGH_TABLE:Ethernet4:10.0.0.9.' },
  }),

  L({
    id: 'm16-trace-services.2', title: 'Trace ACL: CONFIG_DB straight to orchagent',
    summary: 'The CLI and acl-loader write an ACL table and its rules to CONFIG_DB. AclOrch reads them directly, with no manager daemon and no APPL_DB, and turns them into TCAM entries.',
    prerequisites: ['m16-trace-services.1'],
    intro: [
      'Goal: drop SSH from 10.0.0.0/24 arriving on Ethernet4. Step one creates the **ACL** table: `sudo config acl add table BLOCK_SSH L3 -p Ethernet4` writes `ACL_TABLE|BLOCK_SSH` {type L3, stage ingress (the default), ports@ Ethernet4, policy_desc BLOCK_SSH}.',
      'Step two loads rules with **acl-loader**, the sonic-utilities tool behind `sudo config acl update full rules.json`. It reads rules in the OpenConfig ACL JSON format and writes one CONFIG_DB entry per rule. A rule with sequence id 10 becomes `ACL_RULE|BLOCK_SSH|RULE_10` with PRIORITY 9990 (acl-loader uses 10000 − sequence id), PACKET_ACTION DROP, SRC_IP 10.0.0.0/24, IP_PROTOCOL 6, L4_DST_PORT 22. For an ingress L3 table acl-loader also adds `ACL_RULE|BLOCK_SSH|DEFAULT_RULE` {PRIORITY 1, PACKET_ACTION DROP, ETHER_TYPE 2048}: everything not permitted is dropped.',
      '**AclOrch reads CONFIG_DB directly.** There is no aclmgrd and no APPL_DB step. ACLs need nothing on the Linux side, so a manager would only copy data. AclOrch creates an ACL table (stage ingress) and binds it to Ethernet4 through an **ACL table group**. For each rule it creates an ACL counter and an ACL entry whose match fields are value/mask pairs.',
      'In hardware an ACL entry is typically a **TCAM** entry. The packet\'s fields are compared with every entry at once, and **the highest-priority match decides the action**. That is why the sequence order of the rules has to be turned into priorities.',
    ],
    terms: [
      { term: 'ACL', meaning: 'Access control list: ordered match rules with actions (forward, drop, mirror …).' },
      { term: 'acl-loader', meaning: 'sonic-utilities tool that turns OpenConfig ACL JSON into CONFIG_DB ACL_RULE entries.' },
      { term: 'TCAM', meaning: 'Ternary content-addressable memory: compares a key with every stored value/mask entry in parallel; used for ACLs.' },
      { term: 'ACL table group', meaning: 'SAI object bound to a port (SAI_PORT_ATTR_INGRESS_ACL); holds the ACL tables applied there.' },
    ],
    program: { code: String.raw`#include <stdio.h>

// A simulated trace of an ACL that drops SSH from 10.0.0.0/24 on Ethernet4.
// acl-loader: PRIORITY = 10000 - sequence id. 0x07 = SAI_OBJECT_TYPE_ACL_TABLE.
int main(void) {
    int max_priority = 10000, seq = 10;
    int prio = max_priority - seq;
    printf("CONFIG_DB  ACL_TABLE|BLOCK_SSH  type=L3 stage=ingress ports@=Ethernet4\n");
    printf("CONFIG_DB  ACL_RULE|BLOCK_SSH|RULE_%d  PRIORITY=%d PACKET_ACTION=DROP\n", seq, prio);
    printf("           SRC_IP=10.0.0.0/24 IP_PROTOCOL=6 L4_DST_PORT=22\n");
    printf("CONFIG_DB  ACL_RULE|BLOCK_SSH|DEFAULT_RULE  PRIORITY=1 PACKET_ACTION=DROP\n");
    printf("APPL_DB    (nothing: AclOrch reads CONFIG_DB directly)\n");
    printf("orchagent  create_acl_table(stage INGRESS) -> oid:0x%llx\n", (0x07ULL << 48) | 6);
    printf("orchagent  bind the table to Ethernet4 through an ACL table group\n");
    printf("orchagent  create_acl_counter, then create_acl_entry:\n");
    printf("           PRIORITY=%d FIELD_SRC_IP=10.0.0.0&mask:255.255.255.0\n", prio);
    printf("           FIELD_IP_PROTOCOL=6 FIELD_L4_DST_PORT=22 PACKET_ACTION=DROP\n");
    return 0;
}
`, note: 'A simulated trace. The APPL_DB line is the point: this path skips it. Watch the priority: it is computed, not configured. Change seq to 5 and see the priority rise to 9995, ahead of rule 10. In ASIC_DB the match fields are written as value&mask, the form a TCAM stores.' },
    internals: [
      '**Write.** acl-loader\'s DEFAULT_RULE is added only for ingress L3, L3V6 and L3V4V6 tables. Rules written into CONFIG_DB by other means (a JSON file loaded with `config load`, a script) get no DEFAULT_RULE. So the same rules can behave differently depending on the path: one more reason to know which path a command takes.',
      '**Subscribe.** In upstream orchdaemon.cpp AclOrch is built with `TableConnector confDbAclTable(m_configDb, CFG_ACL_TABLE_TABLE_NAME)` and `confDbAclRuleTable(m_configDb, CFG_ACL_RULE_TABLE_NAME)`: an orch that subscribes to CONFIG_DB itself.',
      '**Create.** The entry attributes are `SAI_ACL_ENTRY_ATTR_TABLE_ID`, `SAI_ACL_ENTRY_ATTR_PRIORITY`, match fields such as `SAI_ACL_ENTRY_ATTR_FIELD_SRC_IP`, `…_FIELD_IP_PROTOCOL`, `…_FIELD_L4_DST_PORT`, and actions `SAI_ACL_ENTRY_ATTR_ACTION_PACKET_ACTION` and `SAI_ACL_ENTRY_ATTR_ACTION_COUNTER`. sairedis serializes an IPv4 match as `10.0.0.0&mask:255.255.255.0`.',
      '**Bind.** PortsOrch creates an ACL table group for the port\'s ingress stage and sets `SAI_PORT_ATTR_INGRESS_ACL` to it. AclOrch then adds the table to the group with an ACL table group member (`SAI_ACL_TABLE_GROUP_MEMBER_ATTR_ACL_TABLE_GROUP_ID`, `…_ACL_TABLE_ID`). The rule counters are polled into COUNTERS_DB, which is what the `aclshow` script reads.',
    ],
    experiments: [
      'Example 1: rules with sequence ids 5 and 10 get PRIORITY 9995 and 9990. A packet matching both is handled by sequence 5, the higher priority. That is the same result as reading the list top-down.',
      'Example 2: HTTPS (TCP port 443) from 10.0.0.7 matches no numbered rule, only DEFAULT_RULE (PRIORITY 1, all IPv4 packets). It is dropped, although no rule mentions port 443.',
      'Example 3: UDP to port 22 from 10.0.0.7. RULE_10 requires IP_PROTOCOL 6 (TCP), so only DEFAULT_RULE matches, and the packet is dropped too.',
      'Add a permit rule for the admin host 10.0.0.100 with sequence 5. Write its CONFIG_DB key and PRIORITY, and say which rule wins for SSH from 10.0.0.100.',
    ],
    debug: {
      brief: 'An ACL compiler maps sequence numbers to TCAM priorities. The operator put a permit for the admin host at seq 5 above a subnet-wide deny at seq 10, but the admin\'s SSH is dropped. Run it.',
      code: String.raw`#include <stdio.h>

// An ACL compiler that turns sequence numbers into TCAM priorities.
// seq 5 permits the admin host's SSH, seq 10 denies SSH from the whole subnet.
int seq[2] = {5, 10};
int permit[2] = {1, 0};
unsigned int sip_v[2] = {0x0A000064u, 0x0A000000u};
unsigned int sip_m[2] = {0xFFFFFFFFu, 0xFFFFFF00u};

int priority_of(int s) {
    return s;
}

int main(void) {
    unsigned int sip = 0x0A000064u;           // 10.0.0.100, the admin host
    int best = -1;
    for (int e = 0; e < 2; e++) {
        if ((sip & sip_m[e]) == sip_v[e] && (best < 0 || priority_of(seq[e]) > priority_of(seq[best]))) {
            best = e;
        }
    }
    printf("admin SSH hits seq %d -> %s\n", seq[best], permit[best] ? "FORWARD" : "DROP");
    return 0;
}
`,
      hint: 'In SAI, does a higher or a lower priority number win? Which sequence number should win?',
      rootCause: 'priority_of returns the sequence number unchanged, so seq 10 gets priority 10 and beats seq 5 (priority 5): the later, broader deny wins over the earlier, specific permit. ACL lists are read top-down (lowest sequence first), while SAI ACL priority is "higher number wins".',
      fix: 'Invert the order as acl-loader does: `return 10000 - s;`. Then seq 5 → 9995 beats seq 10 → 9990.',
    },
    quiz: [
      { q: 'Which process consumes ACL_RULE|BLOCK_SSH|RULE_10?', options: ['orchagent (AclOrch), directly from CONFIG_DB', 'aclmgrd, which writes APPL_DB', 'vlanmgrd', 'syncd'], answer: 0, explain: 'AclOrch subscribes to the CONFIG_DB ACL tables; there is no ACL manager daemon in between.' },
      { q: 'acl-loader gives a rule with sequence id 20 which PRIORITY?', options: ['9980', '20', '65516', '10020'], answer: 0, explain: 'PRIORITY = max_priority − sequence id = 10000 − 20.' },
      { q: 'An ingress L3 table loaded with acl-loader has one rule, which drops SSH. What happens to HTTPS from the same subnet?', options: ['Dropped by DEFAULT_RULE', 'Forwarded: no rule matches', 'Trapped to the CPU', 'Counted but forwarded'], answer: 0, explain: 'acl-loader adds DEFAULT_RULE {PRIORITY 1, DROP, ETHER_TYPE 2048}, which matches every IPv4 packet no other rule matched.' },
      { q: 'Why can the same rule match many source addresses in one TCAM entry?', options: ['Each field is stored as a value and a mask; masked-out bits match anything', 'The TCAM loops over the addresses', 'orchagent creates one entry per address', 'syncd expands it'], answer: 0, explain: 'SRC_IP 10.0.0.0/24 is stored as 10.0.0.0&mask:255.255.255.0; the low 8 bits are "don\'t care".' },
    ],
    practical: { task: 'Write the CONFIG_DB key acl-loader writes for a rule with sequence id 30 in table BLOCK_SSH.', accept: ['acl_rule|block_ssh|rule_30'], hint: 'ACL_RULE|<table>|RULE_<seq>.', explain: 'ACL_RULE|BLOCK_SSH|RULE_30, with PRIORITY 9970.' },
  }),

  L({
    id: 'm16-trace-services.3', title: 'Trace sample: sFlow sends data back up',
    summary: 'Enabling sFlow flows down to a SAI samplepacket object on the port. From then on the ASIC sends sampled packets up to the CPU, where the kernel psample module and hsflowd export them.',
    prerequisites: ['m16-trace-services.2'],
    intro: [
      '**sFlow** monitors traffic by sampling, like a poll that asks every Nth voter. The switch copies 1 packet in N to a collector, with enough header to classify it. `sudo config sflow enable` writes `SFLOW|global` {admin_state up} and starts the sflow container. `sudo config sflow interface enable Ethernet4` writes `SFLOW_SESSION|Ethernet4` {admin_state up}.',
      '**sflowmgrd** runs in the sflow container and decides the **sampling rate N**: a rate configured for the interface, or by default **the port speed in Mb/s**. So a 100G port (speed 100000) samples 1 in 100 000 packets. sflowmgrd writes APPL_DB `SFLOW_SESSION_TABLE:Ethernet4` {admin_state up, sample_rate 100000, sample_direction rx}.',
      '**SflowOrch** (orchagent) creates a **samplepacket** object, `SAI_SAMPLEPACKET_ATTR_SAMPLE_RATE = 100000`, and sets the port\'s `SAI_PORT_ATTR_INGRESS_SAMPLEPACKET_ENABLE` to it. Ports with the same rate share one samplepacket object.',
      'Now data flows **up**, the reverse of every trace so far. The ASIC copies sampled packets to the CPU through a trap (SAI_HOSTIF_TRAP_TYPE_SAMPLEPACKET). The driver hands them to the Linux **psample** module over generic netlink. **hsflowd** in the sflow container reads them and sends sFlow datagrams to the collectors.',
    ],
    terms: [
      { term: 'sFlow', meaning: 'A sampling-based traffic monitoring standard: export the headers of 1 in N packets, plus counters, to a collector.' },
      { term: 'Sampling rate N', meaning: 'On average one packet in N is sampled; a larger N means fewer samples.' },
      { term: 'psample', meaning: 'Linux kernel module that delivers sampled packets to user space over generic netlink.' },
      { term: 'hsflowd', meaning: 'The host sFlow daemon (host-sflow) in the sflow container; exports samples to collectors.' },
    ],
    program: { code: String.raw`#include <stdio.h>

// A simulated trace of sFlow on Ethernet4, a 100G port. Default rate: the port
// speed in Mb/s. 0x0f = SAI_OBJECT_TYPE_SAMPLEPACKET (the id is illustrative).
int main(void) {
    int speed_mbps = 100000;                    // PORT|Ethernet4 speed=100000
    int rate = speed_mbps;                      // sflowmgrd's default
    unsigned long long sp = (0x0fULL << 48) | 7;
    printf("CONFIG_DB  SFLOW|global  admin_state=up\n");
    printf("CONFIG_DB  SFLOW_SESSION|Ethernet4  admin_state=up\n");
    printf("sflowmgrd  APPL_DB SFLOW_SESSION_TABLE:Ethernet4  sample_rate=%d sample_direction=rx\n", rate);
    printf("orchagent  create_samplepacket(SAMPLE_RATE=%d) -> oid:0x%llx\n", rate, sp);
    printf("orchagent  set Ethernet4 INGRESS_SAMPLEPACKET_ENABLE=oid:0x%llx\n", sp);
    printf("ASIC       1 in %d received packets copied to the CPU\n", rate);
    printf("upward     trap SAMPLEPACKET -> driver -> psample -> hsflowd -> collector\n");
    return 0;
}
`, note: 'A simulated trace in two directions: the configuration goes down to the ASIC (CONFIG_DB → sflowmgrd → APPL_DB → orchagent), then the last line goes back up. Change speed_mbps to 25000 (a 25G port) and see the default rate follow.' },
    internals: [
      '**Rate.** From upstream sflowmgr.cpp: findSamplingRate returns the port\'s operational speed from STATE_DB if known, else the configured speed from CONFIG_DB PORT. A sample_rate set in SFLOW_SESSION for the interface overrides it. The default direction is rx, which is why SflowOrch sets the INGRESS_SAMPLEPACKET_ENABLE attribute (EGRESS is used when the direction includes tx).',
      '**Why the speed.** With the rate equal to the speed in Mb/s, the expected number of samples per second stays roughly constant across port speeds. A fully loaded 100G port with 1500-byte packets carries about 8.1 million packets/s (each takes 1538 bytes on the wire with preamble, FCS and inter-frame gap). 1 in 100 000 gives about 81 samples/s.',
      '**Trap up.** CoPP (next part) protects the upward path. Upstream copp_cfg.j2 puts the sample_packet trap in its own group, queue2_group1, with a 1000 packets/s policer and the genetlink fields genetlink_name psample and genetlink_mcgrp_name packets.',
      '**Deliver.** CoppOrch creates a genetlink host interface for that group. That is how samples reach the psample module instead of a netdev.',
    ],
    experiments: [
      'Example 1: a 25G port (speed 25000) with no rate configured gets sample_rate 25000: 1 in 25 000 packets.',
      'Example 2: `sudo config sflow interface sample-rate Ethernet4 4096` writes sample_rate 4096 to `SFLOW_SESSION|Ethernet4`. sflowmgrd uses it instead of the speed, and SflowOrch moves the port to a samplepacket object with rate 4096.',
      'Example 3: two 100G ports with the default rate share one samplepacket object (rate 100000). SflowOrch counts its users and removes it when the last port stops sampling.',
      'In the program, compute how many samples per second a fully loaded 25G port with 1500-byte packets sends at its default rate.',
    ],
    debug: {
      brief: 'A rewrite of the default-rate logic samples "one packet per gigabit". On a busy 100G port the sFlow collector receives far fewer samples than the ASIC sends, and the CPU queue for samples overflows. Run it.',
      code: String.raw`#include <stdio.h>

// Default sFlow rate for a port, and the sample load at full speed
// with 1500-byte packets (1538 bytes on the wire).
int main(void) {
    long long speed_mbps = 100000;
    long long rate = speed_mbps / 1000;                   // "one per Gb/s"
    long long pps = speed_mbps * 1000000 / (1538 * 8);
    printf("rate 1 in %lld, line rate %lld pps\n", rate, pps);
    printf("samples per second: %lld (CoPP limit for samples: 1000)\n", pps / rate);
    return 0;
}
`,
      hint: 'What does sflowmgrd use as the default rate, and how many samples per second can the sample trap group pass?',
      rootCause: 'Dividing by 1000 gives 1 in 100 instead of 1 in 100 000: about 81 000 samples/s at full load. The CoPP policer of the sample trap group passes 1000 packets/s, so most samples are dropped before they reach hsflowd, and the statistics the collector computes are wrong.',
      fix: 'Use the speed in Mb/s as the rate, as sflowmgrd does: `long long rate = speed_mbps;` gives about 81 samples/s.',
    },
    quiz: [
      { q: 'A 100G port has sFlow enabled and no rate configured. What sampling rate does sflowmgrd choose?', options: ['1 in 100 000', '1 in 4096', '1 in 1000', '1 in 100'], answer: 0, explain: 'findSamplingRate returns the port speed in Mb/s: 100000.' },
      { q: 'Which SAI object does SflowOrch create for the rate?', options: ['A samplepacket object (SAI_OBJECT_TYPE_SAMPLEPACKET)', 'A policer', 'An ACL entry', 'A mirror session'], answer: 0, explain: 'create_samplepacket with SAI_SAMPLEPACKET_ATTR_SAMPLE_RATE; the port then refers to it.' },
      { q: 'Which way does sampled data travel?', options: ['ASIC → CPU trap → psample → hsflowd → collector', 'hsflowd → APPL_DB → orchagent → ASIC', 'CONFIG_DB → collector', 'syncd → COUNTERS_DB → hsflowd'], answer: 0, explain: 'Configuration flows down; samples flow up through a trap and the kernel psample module.' },
      { q: 'Which container runs sflowmgrd?', options: ['sflow', 'swss', 'bgp', 'syncd'], answer: 0, explain: 'Upstream docker-sflow runs sflowmgrd next to hsflowd.' },
    ],
    practical: { task: 'Write the APPL_DB key sflowmgrd produces for sFlow on Ethernet8.', accept: ['sflow_session_table:ethernet8'], hint: 'SFLOW_SESSION_TABLE, then ":", then the port.', explain: 'SFLOW_SESSION_TABLE:Ethernet8.' },
  }),

  L({
    id: 'm16-trace-services.4', title: 'Trace CoPP: protecting the CPU',
    summary: 'Control Plane Policing starts from a boot-time file, not a command. coppmgrd merges it with CONFIG_DB into APPL_DB COPP_TABLE, and CoppOrch creates a trap group, a policer and one trap per protocol.',
    prerequisites: ['m16-trace-services.3'],
    intro: [
      'Every trace so far relied on packets reaching the CPU: ARP replies, BGP, sampled packets. **Control Plane Policing (CoPP)** is the bouncer at the CPU\'s door. It decides which packet types are trapped, to which CPU queue, and how fast. Without it, a flood of ARP or BGP packets could starve the CPU.',
      '**Nobody types the default policy.** At boot, copp-config.sh renders the template `copp_cfg.j2` into `/etc/sonic/copp_cfg.json`. One of its groups is `queue4_group1` {trap_action trap, trap_priority 4, queue 4, meter_type packets, mode sr_tcm, cir 6000, cbs 6000, red_action drop}. Traps such as `bgp` {trap_ids bgp,bgpv6, trap_group queue4_group1} and `lacp` point at it.',
      '**coppmgrd** (swss container) reads that file as the defaults and applies any overrides in CONFIG_DB `COPP_GROUP` and `COPP_TRAP`. It skips traps whose feature is disabled. Then it writes APPL_DB `COPP_TABLE:queue4_group1` with the group\'s fields plus trap_ids = bgp,bgpv6,lacp.',
      '**CoppOrch** creates three kinds of object. A **trap group** bound to CPU queue 4. A **policer (sr_tcm)** attached to the group: packets mode, **CIR / CBS** of 6000 packets/s and 6000 packets, red packets dropped. And one host-interface **trap** per trap id, with action TRAP and priority 4. The ASIC now sends BGP packets to the CPU, at most about 6000 per second.',
    ],
    terms: [
      { term: 'CoPP', meaning: 'Control Plane Policing: trap rules plus policers that limit the traffic sent to the CPU.' },
      { term: 'Trap', meaning: 'A rule in the ASIC that sends (trap) or copies (copy) packets of one type to the CPU.' },
      { term: 'Trap group', meaning: 'SAI object grouping traps that share a CPU queue and a policer.' },
      { term: 'Policer (sr_tcm)', meaning: 'A token-bucket rate limiter: single-rate three-colour marker with CIR (rate) and CBS (burst size).' },
      { term: 'CIR / CBS', meaning: 'Committed information rate (here packets per second) and committed burst size (packets the bucket can hold).' },
    ],
    program: { code: String.raw`#include <stdio.h>

// A simulated trace of the CoPP group queue4_group1. Ids are illustrative:
// 0x11 = HOSTIF_TRAP_GROUP, 0x12 = POLICER, 0x22 = HOSTIF_TRAP.
int main(void) {
    const char *traps[3] = {"BGP", "BGPV6", "LACP"};
    unsigned long long group = (0x11ULL << 48) | 1, policer = (0x12ULL << 48) | 2;
    printf("boot       copp_cfg.j2 -> /etc/sonic/copp_cfg.json\n");
    printf("coppmgrd   file defaults + CONFIG_DB COPP_GROUP / COPP_TRAP overrides\n");
    printf("APPL_DB    COPP_TABLE:queue4_group1  queue=4 trap_action=trap trap_priority=4\n");
    printf("           meter_type=packets mode=sr_tcm cir=6000 cbs=6000 red_action=drop\n");
    printf("           trap_ids=bgp,bgpv6,lacp\n");
    printf("orchagent  create_hostif_trap_group(QUEUE=4) -> oid:0x%llx\n", group);
    printf("orchagent  create_policer(PACKETS, SR_TCM, CIR=6000, CBS=6000) -> oid:0x%llx\n", policer);
    printf("orchagent  set group POLICER=oid:0x%llx\n", policer);
    for (int i = 0; i < 3; i++) {
        printf("orchagent  create_hostif_trap(SAI_HOSTIF_TRAP_TYPE_%s, TRAP) -> oid:0x%llx\n",
               traps[i], (0x22ULL << 48) | (unsigned long long)(3 + i));
    }
    return 0;
}
`, note: 'A simulated trace. The first line is a boot step, not a command: CoPP is policy that exists before any user configuration. Count the SAI objects: one group and one policer shared by three traps, so BGP, BGPv6 and LACP together share the 6000 packets/s budget of queue 4.' },
    internals: [
      '**Gate.** coppmgrd checks CONFIG_DB FEATURE for each trap. A trap marked always_enabled in copp_cfg.j2 (lacp, arp, ip2me, udld, neighbor_miss) is always installed. Others, such as bgp, are installed only while their feature is enabled. trap_ids is built in sorted order, and eapol (the macsec trap) joins queue4_group1 when the macsec feature is enabled.',
      '**Create.** CoppOrch\'s attributes (upstream copporch.cpp). The trap group gets `SAI_HOSTIF_TRAP_GROUP_ATTR_QUEUE` and later `SAI_HOSTIF_TRAP_GROUP_ATTR_POLICER`. The policer gets `SAI_POLICER_ATTR_METER_TYPE` (SAI_METER_TYPE_PACKETS), `SAI_POLICER_ATTR_MODE` (SAI_POLICER_MODE_SR_TCM), `SAI_POLICER_ATTR_CIR`, `SAI_POLICER_ATTR_CBS`, `SAI_POLICER_ATTR_RED_PACKET_ACTION` (SAI_PACKET_ACTION_DROP). Each trap gets `SAI_HOSTIF_TRAP_ATTR_TRAP_TYPE` (e.g. SAI_HOSTIF_TRAP_TYPE_BGP), `SAI_HOSTIF_TRAP_ATTR_PACKET_ACTION` (SAI_PACKET_ACTION_TRAP, or COPY for groups with trap_action copy), `SAI_HOSTIF_TRAP_ATTR_TRAP_PRIORITY` and `SAI_HOSTIF_TRAP_ATTR_TRAP_GROUP`.',
      '**Police.** A policer is a token bucket. Tokens are added at CIR, up to CBS. A packet that finds a token passes and takes it. A packet that finds none is red and, with red_action drop, is dropped. With CIR 6000 and CBS 6000, a burst of up to 6000 packets passes at once after an idle period; then traffic is held to 6000 packets/s on average.',
    ],
    experiments: [
      'Example 1: ARP uses queue4_group2 with trap_action copy and cir 600. ARP packets are copied to the CPU at up to 600 packets/s, and the ASIC still forwards or floods the original.',
      'Example 2: an attacker sends 50 000 BGP packets/s to the switch. The policer of queue4_group1 passes about 6000 per second to CPU queue 4 and drops the rest in the ASIC. bgpd sees at most that rate, shared with legitimate BGP and LACP.',
      'Example 3: the bgp feature is disabled in CONFIG_DB FEATURE. coppmgrd leaves bgp and bgpv6 out of trap_ids, so only lacp remains in COPP_TABLE:queue4_group1, and CoppOrch removes the BGP traps.',
      'In the program, add "EAPOL" to the trap list (as if macsec were enabled). Predict the new trap ids and object count.',
    ],
    debug: {
      brief: 'A token-bucket policer model for queue4_group1 (CIR 6000 packets/s, CBS 6000) lets a whole 20 000-packet burst through after one idle second. Run it.',
      code: String.raw`#include <stdio.h>

// sr_tcm policer, one tick = 100 ms: CIR 6000 pps adds 600 tokens per tick.
// The bucket starts full. After one idle second, a burst of 20000 packets arrives.
int main(void) {
    long cbs = 6000;
    long tokens = cbs;
    for (int tick = 0; tick < 10; tick++) {
        tokens += 600;
    }
    long burst = 20000;
    long passed = burst < tokens ? burst : tokens;
    printf("bucket %ld (cbs %ld): %ld of %ld packets passed\n", tokens, cbs, passed, burst);
    return 0;
}
`,
      hint: 'How many tokens can the bucket hold at most?',
      rootCause: 'The refill never caps the bucket at CBS, so idle time keeps adding tokens: after one second the bucket holds 12 000 and passes 12 000 packets of the burst. A real policer\'s bucket holds at most CBS tokens, which is exactly what bounds the burst the CPU can receive.',
      fix: 'Cap after each refill: `tokens += 600; if (tokens > cbs) tokens = cbs;`. Then 6000 of the 20 000 packets pass.',
    },
    quiz: [
      { q: 'Where does the default CoPP policy come from?', options: ['copp_cfg.j2, rendered at boot into /etc/sonic/copp_cfg.json', 'A CLI command run by the operator', 'The vendor SAI', 'orchagent\'s source code'], answer: 0, explain: 'copp-config.sh renders the template; coppmgrd reads the JSON file as defaults and merges CONFIG_DB overrides.' },
      { q: 'Which APPL_DB key carries the BGP trap configuration?', options: ['COPP_TABLE:queue4_group1', 'COPP_TRAP|bgp', 'COPP_GROUP|queue4_group1', 'COPP_TABLE:bgp'], answer: 0, explain: 'APPL_DB COPP_TABLE is keyed by trap group; its trap_ids field lists the traps. COPP_TRAP|bgp is the CONFIG_DB form.' },
      { q: 'With CIR 6000 and CBS 6000, about how many BGP packets per second reach the CPU during a long flood of 50 000 per second?', options: ['About 6000', '50 000', '12 000', '600'], answer: 0, explain: 'The bucket refills at CIR; after the first burst of at most CBS packets, the average is held to the CIR.' },
      { q: 'Which SAI object holds the CPU queue number?', options: ['The host-interface trap group', 'The policer', 'Each host-interface trap', 'The CPU port'], answer: 0, explain: 'SAI_HOSTIF_TRAP_GROUP_ATTR_QUEUE; traps refer to the group.' },
    ],
    practical: { task: 'Which CoPP trap group does BGP use in upstream copp_cfg.j2?', accept: ['queue4_group1'], hint: 'The bgp entry of COPP_TRAP, field trap_group.', explain: 'queue4_group1: trap action trap, CPU queue 4, packets-mode sr_tcm policer at 6000 packets/s.' },
  }),
];
