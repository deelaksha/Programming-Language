import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-fdb split into three parts: learn the source, look up the destination, age entries out.
// Programs are user-space C models of a switch FDB (the simulator runs them).
// SAI facts checked against opencomputeproject/SAI master (saifdb.h, saibridge.h, saiswitch.h);
// SONiC facts against sonic-net/sonic-swss master (orchagent/fdborch.cpp, switchorch.cpp) and
// sonic-net/sonic-buildimage master (dockers/docker-orchagent/switch.json.j2).
export const parts: Lesson[] = [
  L({
    id: 'm15-fdb.1', title: 'Learn source',
    summary: 'For every received frame, a switch records "source MAC, in this VLAN, is behind this input port" in its FDB.',
    prerequisites: ['m15-tables', 'm7-hash-probe'],
    intro: [
      "An Ethernet switch sends a frame to the port where its destination MAC lives. It finds that out without configuration, by **learning**, like a receptionist noting who came in through which door. Whenever a frame arrives, the switch records \"source MAC S, in VLAN V, is behind input port P\". The table of these facts is the **FDB** (forwarding database), also called the MAC table.",
      "**The key is (VLAN, MAC), not the MAC alone.** Each VLAN is a separate broadcast domain, and the same MAC can legitimately appear in two VLANs on different ports: a router or a virtual-machine host often uses one MAC in several VLANs. Keying by MAC alone would let one VLAN overwrite the other's entry.",
      "Three outcomes are possible. If the source is already in the FDB on the same port, nothing changes. If it is known on a different port, the host (or its cable) has moved: a **station move**, and the entry is updated to the new port. A new source gets a new entry. In the switch chip the FDB is the exact-match SRAM hash table of the previous lesson; the program uses a small array to keep the learning logic in view.",
      "Who writes the entry differs. With **hardware learning**, the chip inserts new entries itself at line rate and tells software afterwards. With **software learning**, the chip only reports the unknown source (or traps the frame), and CPU software decides and writes the entry.",
    ],
    terms: [
      { term: 'FDB', meaning: 'Forwarding database: (VLAN, MAC) → port. The table an L2 switch forwards with; also called the MAC table.' },
      { term: 'Learning', meaning: 'Adding or updating an FDB entry from the source MAC, VLAN and input port of a received frame.' },
      { term: 'Station move', meaning: 'A known MAC appears on a different port in the same VLAN; the entry is updated to the new port.' },
      { term: 'Hardware learning', meaning: 'The switch chip inserts new FDB entries itself at line rate and tells software afterwards.' },
      { term: 'Software learning', meaning: 'The chip only reports the unknown source (or traps the frame); CPU software decides and writes the entry.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// A user-space model of FDB learning: every frame teaches (source MAC, VLAN) -> input port.
// (A small array searched in order; a real FDB is an exact-match hash table.)
#define N 8
struct fdb { uint64_t mac; int vid, port, used; } t[N];

int find(int vid, uint64_t mac) {
    for (int i = 0; i < N; i++)
        if (t[i].used && t[i].vid == vid && t[i].mac == mac) return i;   // key: VLAN and MAC
    return -1;
}

void learn(int port, int vid, uint64_t src) {
    int i = find(vid, src);
    printf("frame from %012llx, vlan %d, port %d: ", (unsigned long long)src, vid, port);
    if (i >= 0 && t[i].port == port) { printf("already known\\n"); return; }
    if (i >= 0) { printf("move from port %d\\n", t[i].port); t[i].port = port; return; }
    for (i = 0; i < N && t[i].used; i++) {}
    if (i == N) { printf("table full, not learned\\n"); return; }
    t[i].mac = src; t[i].vid = vid; t[i].port = port; t[i].used = 1;
    printf("learned in entry %d\\n", i);
}

int main(void) {
    uint64_t A = 0x020000000001ULL, B = 0x020000000002ULL;
    learn(1, 10, A); learn(2, 10, B); learn(1, 10, A); learn(4, 20, A); learn(3, 10, A);
    for (int i = 0; i < N; i++)
        if (t[i].used) printf("entry %d: vlan %d %012llx -> port %d\\n", i, t[i].vid, (unsigned long long)t[i].mac, t[i].port);
    return 0;
}
`, note: 'A user-space model of FDB learning. learn looks up (VLAN, source MAC): a hit on the same port is a refresh, a hit on another port is a station move, a miss takes the first free entry. Watch MAC ...01 get two entries, one in VLAN 10 and one in VLAN 20, and then move from port 1 to port 3 in VLAN 10 only.' },
    internals: [
      "**Lookup.** With hardware learning, the ingress pipeline looks up the source as well as the destination for every frame.",
      "**Learn.** With hardware learning, a source miss makes the chip insert the entry itself (or queue a learn event in a FIFO that its own logic or firmware drains; designs differ), and software is told afterwards. With software learning, the chip does not insert: it reports the unknown source or traps the frame to the CPU, and software decides whether to add the entry. That allows policy (limits per port, security checks) at the cost of speed.",
      "**SAI.** SAI sets this per bridge port with SAI_BRIDGE_PORT_ATTR_FDB_LEARNING_MODE. Its values include SAI_BRIDGE_PORT_FDB_LEARNING_MODE_HW (the default: learn in hardware), _DISABLE (do not learn, still forward), _DROP, _CPU_TRAP, _CPU_LOG and _FDB_NOTIFICATION (do not learn in hardware, send one learn notification per unknown source). The SAI FDB entry key is (switch_id, mac_address, bv_id), where bv_id is the VLAN for an 802.1Q bridge: the VLAN is part of the key.",
      "**Notify.** Learned, moved and aged entries reach software through the FDB event callback registered with SAI_SWITCH_ATTR_FDB_EVENT_NOTIFY, with events such as SAI_FDB_EVENT_LEARNED and SAI_FDB_EVENT_MOVE. In public SONiC, orchagent's FdbOrch handles these events and records each entry in STATE_DB's FDB_TABLE under a key of the form Vlan<vid>:<mac>, with fields port and type (checked against sonic-swss master).",
    ],
    experiments: [
      'Example 1: the first frame comes from ...01 in VLAN 10 on port 1. find returns -1, so it takes entry 0: "learned in entry 0". The third frame is identical. It finds entry 0 with port 1 and prints "already known": a refresh, no new entry.',
      'Example 2: the fourth frame comes from the same MAC ...01 but in VLAN 20, on port 4. find compares the VLAN too, misses, and creates entry 2. Both entries now exist side by side, one per VLAN.',
      'Example 3: the fifth frame comes from ...01 in VLAN 10 on port 3. find hits entry 0, whose port is 1, so the program prints "move from port 1" and stores port 3. The VLAN 20 entry still says port 4.',
    ],
    debug: {
      brief: 'A router uses the same MAC address in VLAN 10 (behind port 1) and VLAN 20 (behind port 3). Traffic to it in VLAN 10 is sent to port 3. Step it.',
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
      rootCause: 'The table is keyed by MAC alone, so learning the VLAN 20 entry overwrites the VLAN 10 one. Both lookups return port 3. In a VLAN-aware switch each VLAN has its own MAC space.',
      fix: 'Use (VLAN, MAC) as the key: store the vid in the entry, include it in the hash, and compare it in lookup (f_vid[s] == vid && f_mac[s] == mac).',
    },
    quiz: [
      { q: 'MAC A was learned on port 1 in VLAN 10. A frame from A in VLAN 10 now arrives on port 5. What happens to the entry?', options: ['It moves to port 5 (station move), unless it is static', 'It keeps port 1 and the frame is dropped', 'A second entry for port 5 is added in VLAN 10', 'It is deleted'], answer: 0, explain: 'For dynamic entries the newest information wins.' },
      { q: 'Which key does an FDB use?', options: ['VLAN and MAC address', 'MAC address only', 'IP address', 'Input port'], answer: 0, explain: 'The same MAC may exist in different VLANs, behind different ports.' },
      { q: 'How many entries does the program\'s FDB hold at the end?', options: ['3', '2', '4', '5'], answer: 0, explain: '...01 in VLAN 10, ...02 in VLAN 10, ...01 in VLAN 20. The refresh and the move change entries but add none.' },
      { q: 'With hardware learning, who writes a new FDB entry?', options: ['The switch chip itself, which then notifies software', 'The CPU, after every frame is trapped to it', 'The sending host', 'Nobody until an operator configures it'], answer: 0, explain: 'That is the difference from software learning, where the chip only reports or traps and software writes the entry.' },
    ],
    practical: { task: 'After the program\'s five frames, behind which port is MAC 02:00:00:00:00:01 in VLAN 10? Type the port number.', accept: ['3', 'port 3'], hint: 'Look at the last frame.', explain: 'The fifth frame moved it from port 1 to port 3. In VLAN 20 it is still behind port 4.' },
  }),

  L({
    id: 'm15-fdb.2', title: 'Look up destination',
    summary: 'The switch looks up (VLAN, destination MAC). A hit forwards to one port; a miss or a broadcast floods to every other port of the VLAN.',
    prerequisites: ['m15-fdb.1'],
    intro: [
      "To forward, the switch looks up (VLAN, destination MAC) in the FDB. A **hit** gives the output port, and the frame goes out of that port only.",
      "A **miss** is an **unknown unicast**: the switch has not yet heard from that MAC in this VLAN. So it shouts into every room: it will **flood** the frame, one copy to every port of the VLAN except the input port. When the destination answers, its reply is learned (part 1), and later frames go to one port only. The **broadcast** address ff:ff:ff:ff:ff:ff is always flooded the same way, and so are most multicast frames unless the switch has multicast state for them.",
      "One more case: the FDB says the destination is behind the very port the frame came in on. Sending it back would only duplicate it on that segment, so the switch applies a **filter**: it discards the frame.",
      "**Hit → one port. Miss or broadcast → flood. Destination on the input port → filter.**",
    ],
    terms: [
      { term: 'Unknown unicast', meaning: 'A frame to a single MAC that is not in the FDB for its VLAN. It is flooded.' },
      { term: 'Flood', meaning: 'Send a copy to every port of the VLAN except the input port.' },
      { term: 'Broadcast', meaning: 'A frame to ff:ff:ff:ff:ff:ff, meant for every host in the VLAN; always flooded.' },
      { term: 'Filter', meaning: 'Discard a frame whose destination is behind its own input port.' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'l2-unknown' }, caption: 'Step the unknown-unicast packet: the L2 FDB stage learns h1 on p1 (+) and floods because h4 is unknown. Then set in port p4, VLAN tag 10, src MAC 02:00:00:00:00:04, dst MAC 02:00:00:00:00:01 and inject again: h4 is learned on p4 and the reply goes only to p1.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// A user-space model of the destination lookup. The FDB below was already learned.
// Ports 1-4 are all members of VLAN 10.
#define BCAST 0xffffffffffffULL
struct fdb { uint64_t mac; int vid, port; } t[2] = { {0x020000000001ULL, 10, 1}, {0x020000000002ULL, 10, 2} };

int lookup(int vid, uint64_t mac) {
    for (int i = 0; i < 2; i++)
        if (t[i].vid == vid && t[i].mac == mac) return t[i].port;
    return -1;                                          // miss: unknown unicast
}

void forward(int in, int vid, uint64_t dst) {
    int out = dst == BCAST ? -1 : lookup(vid, dst);
    printf("in port %d, vlan %d, to %012llx: ", in, vid, (unsigned long long)dst);
    if (out == in) printf("filter (destination is behind the input port)\\n");
    else if (out >= 0) printf("forward to port %d\\n", out);
    else {
        printf("flood to ports");
        for (int p = 1; p <= 4; p++) if (p != in) printf(" %d", p);
        printf("\\n");
    }
}

int main(void) {
    forward(1, 10, 0x020000000002ULL);   // known
    forward(2, 10, 0x020000000009ULL);   // unknown unicast
    forward(3, 10, BCAST);               // broadcast
    forward(2, 10, 0x020000000002ULL);   // destination on the input port
    return 0;
}
`, note: 'A user-space model of the destination lookup; the two FDB entries were learned earlier. forward checks for broadcast, then looks up (VLAN, dst MAC). Watch the three outcomes: forward to one port, flood to every member except the input port, and filter when the destination is behind the input port.' },
    internals: [
      "**Lookup.** In the chip, the destination lookup runs in the same L2 stage as the source lookup, on the same exact-match table. It writes either an output port or a flood decision into the packet's metadata.",
      "**Replicate.** Flooding is done by the traffic manager, which replicates the packet once per member port of the VLAN's flood group. Each copy then goes through egress on its own port.",
      "**Cost.** Flooding is how a switch works without configuration, but it costs bandwidth: every unknown-unicast frame is seen by every port of the VLAN. If the FDB is full (or a hash bucket is), new MACs cannot be learned, and traffic to them is flooded for as long as that lasts. A MAC flooding attack exploits this by sending frames from huge numbers of random source MACs; port security features limit how many MACs a port may learn.",
      "**Loops.** Flooding also needs a loop-free topology: two switches connected twice will flood the same broadcast round and round. Spanning Tree Protocol (STP) and its variants block redundant links; data centers more often avoid L2 loops by routing between racks. A MAC that keeps moving between two ports is a classic sign of a loop.",
    ],
    experiments: [
      'Example 1: a frame from port 1 to ...02 in VLAN 10. lookup finds port 2, which is not the input port, so the program prints "forward to port 2": one copy only.',
      'Example 2: a frame from port 2 to ...09. lookup returns -1 (unknown unicast), so the program floods to ports 1, 3 and 4: every member of VLAN 10 except port 2.',
      'Example 3: a frame from port 2 to ...02. lookup returns port 2, the same as the input port, so the program prints "filter": the destination already received it on that segment.',
    ],
    debug: {
      brief: 'An unknown-unicast frame arrives on port 2 of VLAN 10 (ports 1–4), but port 2 also receives a copy. Step it.',
      code: `#include <stdio.h>

// Unknown unicast arriving on port 2 of VLAN 10 (members: ports 1-4).
// Expected: one copy each to ports 1, 3 and 4.
int members[4] = {1, 2, 3, 4};

void flood(int in_port) {
    printf("flood from port %d to:", in_port);
    for (int i = 0; i < 4; i++)
        printf(" %d", members[i]);
    printf("\\n");
}

int main(void) {
    flood(2);
    return 0;
}
`,
      hint: 'Which port should the flood loop skip?',
      rootCause: 'flood sends to every VLAN member, including in_port. The sender gets its own frame back; with two switches connected this way, the copies can bounce back and forth.',
      fix: 'Skip the input port: if (members[i] != in_port) printf(" %d", members[i]);',
    },
    quiz: [
      { q: 'A frame arrives on port 2 from MAC A to MAC B, and B is not in the FDB for this VLAN. What happens?', options: ['A is learned on port 2 and the frame is flooded to the VLAN except port 2', 'The frame is dropped', 'B is learned on port 2', 'The frame is sent to the CPU to find B'], answer: 0, explain: 'Learn the source, flood the unknown destination.' },
      { q: 'An unknown-unicast frame arrives on one port of a VLAN with 6 member ports. How many copies are sent?', options: ['5', '6', '1', '0'], answer: 0, explain: 'Every member except the input port.' },
      { q: 'The FDB says the destination is behind the frame\'s own input port. What does the switch do?', options: ['Filters (discards) it', 'Sends it back out of the input port', 'Floods it', 'Traps it to the CPU'], answer: 0, explain: 'The destination is on the segment the frame came from, so it has already seen it.' },
      { q: 'How is a frame to ff:ff:ff:ff:ff:ff forwarded?', options: ['Flooded to every port of the VLAN except the input port', 'Sent to the CPU only', 'Dropped', 'Forwarded to the port where ff:ff:ff:ff:ff:ff was learned'], answer: 0, explain: 'Broadcast is never a source address, so it is never learned; it is always flooded.' },
    ],
    practical: { task: 'A VLAN has 8 member ports. An unknown-unicast frame arrives on one of them. How many copies leave the switch?', accept: ['7', '7 copies'], hint: 'All members except one.', explain: '8 − 1 = 7: every member except the input port.' },
    revisitedIn: ['m15-vlan', 'm15-lab'],
  }),

  L({
    id: 'm15-fdb.3', title: 'Age entries',
    summary: 'Dynamic FDB entries carry an age that frames from the MAC reset. A background sweep removes entries that stay silent longer than the aging time.',
    prerequisites: ['m15-fdb.2'],
    intro: [
      "Learned entries cannot stay forever. Hosts are unplugged, move, or stop sending, and the table is finite. So each **dynamic entry** (a learned one) has an age, like a guest-list name that is crossed off when the guest is not seen for a while. A frame **from** that MAC resets the age to 0. A background sweep raises it by one on each **tick**.",
      "**Aging** removes an entry that has seen no frames for the **aging time**. IEEE 802.1D's default aging time is 300 seconds; operators can change it.",
      "After an entry ages out, the next frame to that MAC is unknown unicast again and is flooded, until the host sends something and is learned again. That is why aging is harmless for active hosts and self-correcting for ones that moved.",
      "A **static entry** is configured, not learned. It never ages and is not moved by learning, so a static entry for a gateway's MAC stays even if the gateway is silent.",
    ],
    terms: [
      { term: 'Aging', meaning: 'Removing a dynamic entry that has seen no frames from its MAC for the aging time.' },
      { term: 'Aging time', meaning: 'How long a dynamic entry may stay silent before removal; 300 s is the IEEE 802.1D default.' },
      { term: 'Dynamic entry', meaning: 'An FDB entry created by learning; it ages and can move.' },
      { term: 'Static entry', meaning: 'A configured FDB entry that does not age or move.' },
      { term: 'Tick', meaning: 'One pass of the aging sweep; in the model the age counts ticks.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// A user-space model of FDB aging. Each tick of the sweep adds 1 to every dynamic entry's age;
// a frame from the MAC sets it back to 0. An entry older than AGE_LIMIT ticks is removed.
#define N 3
#define AGE_LIMIT 3
struct fdb { uint64_t mac; int vid, port, age, is_static, used; } t[N] = {
    {0x020000000001ULL, 10, 1, 0, 0, 1},       // A, dynamic (learned)
    {0x020000000002ULL, 10, 2, 0, 0, 1},       // B, dynamic (learned)
    {0x0200000000feULL, 10, 4, 0, 1, 1},       // gateway, static (configured)
};

void tick(int now) {
    for (int i = 0; i < N; i++)
        if (t[i].used && !t[i].is_static && ++t[i].age > AGE_LIMIT) {
            t[i].used = 0;
            printf("tick %d: aged out %012llx\\n", now, (unsigned long long)t[i].mac);
        }
}

void seen(uint64_t src) {                       // a frame arrived from src: refresh its entry
    for (int i = 0; i < N; i++)
        if (t[i].used && t[i].mac == src) t[i].age = 0;
}

int main(void) {
    for (int now = 1; now <= 5; now++) {
        if (now == 3) seen(0x020000000001ULL);  // A sends a frame at tick 3, B stays silent
        tick(now);
    }
    for (int i = 0; i < N; i++)
        printf("%012llx: %s\\n", (unsigned long long)t[i].mac, t[i].used ? "present" : "gone (flood until relearned)");
    return 0;
}
`, note: 'A user-space model of FDB aging with a tick counter. Each tick adds 1 to the age of every dynamic entry and removes it when the age exceeds AGE_LIMIT; seen() resets the age when a frame arrives from that MAC. Watch B age out at tick 4, A survive because it sent a frame at tick 3, and the static gateway entry never age.' },
    internals: [
      "**Mark.** Hardware usually keeps a hit bit or a small age counter per entry. A source lookup that hits sets the bit or clears the counter. In the program, the source hit is seen.",
      "**Sweep.** A background sweep walks the table, clears bits or increments counters, and removes entries that stayed unused for the configured time. In the program, the sweep is tick.",
      "**SAI.** SAI sets the aging time with SAI_SWITCH_ATTR_FDB_AGING_TIME, in seconds, where 0 disables aging. Removed entries are reported through the FDB event callback as SAI_FDB_EVENT_AGED. Entry types are SAI_FDB_ENTRY_TYPE_DYNAMIC and SAI_FDB_ENTRY_TYPE_STATIC.",
      "**SONiC.** In public SONiC, orchagent maps the switch setting fdb_aging_time to SAI_SWITCH_ATTR_FDB_AGING_TIME, and the orchagent container's switch.json template sets it to 600 seconds by default (checked against sonic-swss and sonic-buildimage master). SONiC's default is not the 802.1D value.",
    ],
    experiments: [
      'Example 1: B is learned at age 0 and never sends again. Ticks 1, 2, 3 raise its age to 1, 2, 3. Tick 4 raises it to 4, which is more than AGE_LIMIT 3, so the program prints "tick 4: aged out 020000000002".',
      'Example 2: A sends a frame just before tick 3, so seen sets its age back to 0. Ticks 3, 4, 5 bring it to 3, not more than 3, so A is still present at the end. Every frame from a host restarts its clock.',
      'Example 3: the gateway entry has is_static = 1, so tick skips it: its age stays 0 and it is present at the end. Change it to is_static = 0 and it ages out at tick 4 together with B.',
    ],
    debug: {
      brief: 'After 5 quiet ticks the learned host should be gone and the gateway, configured as static, should remain. Both are aged out. Step it.',
      code: `#include <stdio.h>

// FDB aging sweep, AGE_LIMIT 3 ticks. Entry 1 is the gateway's MAC, configured as static.
// After 5 quiet ticks the learned entry should be gone and the gateway should remain.
#define AGE_LIMIT 3
int age[2] = {0, 0}, is_static[2] = {0, 1}, used[2] = {1, 1};
const char *name[2] = {"learned host", "gateway (static)"};

void tick(void) {
    for (int i = 0; i < 2; i++)
        if (used[i] && ++age[i] > AGE_LIMIT) used[i] = 0;
}

int main(void) {
    for (int t = 0; t < 5; t++) tick();
    for (int i = 0; i < 2; i++)
        printf("%s: %s\\n", name[i], used[i] ? "present" : "aged out");
    return 0;
}
`,
      hint: 'Which entries does the sweep look at?',
      rootCause: 'tick ages every used entry and never reads is_static, so the configured gateway entry is removed like a learned one. Traffic to the gateway is then flooded until it is relearned, and the configuration no longer holds.',
      fix: 'Skip static entries in the sweep: if (used[i] && !is_static[i] && ++age[i] > AGE_LIMIT) used[i] = 0;',
    },
    quiz: [
      { q: 'What resets a dynamic entry\'s age?', options: ['A frame whose source MAC is that entry\'s MAC', 'Any frame in the VLAN', 'A lookup by the CPU', 'The aging sweep'], answer: 0, explain: 'Learning refreshes the entry; the sweep only makes it older.' },
      { q: 'In the program, at which tick is B removed?', options: ['4', '3', '5', 'Never'], answer: 0, explain: 'Its age reaches 4 at tick 4, the first value greater than AGE_LIMIT 3.' },
      { q: 'What happens to a static FDB entry when its MAC sends nothing for a long time?', options: ['Nothing: static entries never age', 'It is removed after the aging time', 'It becomes dynamic', 'It moves to the CPU port'], answer: 0, explain: 'Static entries are configured and stay until they are removed by configuration.' },
      { q: 'SAI_SWITCH_ATTR_FDB_AGING_TIME is set to 0. What does that mean?', options: ['Aging is disabled', 'Entries age out immediately', 'Learning is disabled', 'The default of 300 s is used'], answer: 0, explain: 'saiswitch.h: "Zero means aging is disabled."' },
    ],
    practical: { task: 'What is the default FDB aging time recommended by IEEE 802.1D, in seconds?', accept: ['300', '300 s', '300 seconds'], hint: 'Five minutes.', explain: '802.1D recommends 300 s; switches let you change it (upstream SONiC configures 600 s).' },
    revisitedIn: ['m15-vlan', 'm15-lab'],
  }),
];
