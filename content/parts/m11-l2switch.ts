import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 11, status: 'ready' });

// m11-l2switch split into 2 one-idea lessons: learning (source MAC -> port, refresh/move, aging by a
// tick counter), then forwarding (forward / flood / filter by destination MAC). Both programs are
// simulated; MACs are shortened to their last byte (0x0a = 02:00:00:00:00:0a) and 0xff stands for
// broadcast, as in the parent lesson.
export const parts: Lesson[] = [
  L({
    id: 'm11-l2switch.1', title: 'Learn a MAC',
    summary: 'A switch learns each host\'s port from the source MAC of every frame it receives. It refreshes the entry, moves it when the host moves, and ages it out when the host goes quiet.',
    prerequisites: ['m11-ethernet'],
    intro: [
      'An Ethernet **switch** has several ports and sends each frame only where it needs to go. To know where that is, it keeps a **MAC address table** (also called the **FDB**, forwarding database): a list of "MAC address → port" entries.',
      'Nobody types these entries in. The switch fills them by **learning**: **the source MAC of a frame, plus the port it arrived on, says where that host is.** That arrival port is the **ingress port**. A new MAC gets a new entry. A known MAC is **refreshed**. If the port differs (the host was plugged in somewhere else), the entry **moves** to the new port.',
      'A table must also forget. Each entry remembers when its MAC was last seen. **Aging** removes an entry not seen for the **aging time**, which frees space and drops hosts that left. Real switches count seconds (300 s is a common default). The program counts **ticks**, a simple counter that stands for time.',
    ],
    terms: [
      { term: 'Switch (bridge)', meaning: 'A layer-2 device that forwards frames between its ports by MAC address.' },
      { term: 'MAC address table / FDB', meaning: 'The switch\'s table of MAC address → port, built by learning.' },
      { term: 'Learning', meaning: 'Record the source MAC and the ingress port of every received frame.' },
      { term: 'Ingress port', meaning: 'The port a frame arrived on.' },
      { term: 'Aging', meaning: 'Remove a table entry whose MAC has not been seen for the aging time.' },
    ],
    lab: { id: 'm11-switch', props: { mode: 'mac' }, caption: 'Step the example sequence and watch only the MAC table: which frame adds each entry, and which field of the frame does it come from?' },
    program: { code: `#include <stdio.h>

#define MAX_AGE 3                        // forget a MAC not seen for 3 ticks
struct entry { int mac, port, seen; } t[8];
int entries = 0;

void learn(int src, int in_port, int now) {     // src = the frame's SOURCE MAC
    for (int i = 0; i < entries; i++)
        if (t[i].mac == src) { t[i].port = in_port; t[i].seen = now; return; }  // refresh / move
    if (entries < 8) { t[entries].mac = src; t[entries].port = in_port; t[entries].seen = now; entries++; }
}

void age_and_show(int now) {
    int k = 0;
    for (int i = 0; i < entries; i++)
        if (now - t[i].seen < MAX_AGE) t[k++] = t[i];   // keep the fresh entries
    entries = k;
    printf("tick %d:", now);
    for (int i = 0; i < entries; i++) printf("  %02x on port %d", t[i].mac, t[i].port);
    printf("\\n");
}

int main(void) {
    learn(0x0a, 1, 0); learn(0x0b, 2, 0); age_and_show(0);   // A on port 1, B on port 2
    learn(0x0a, 3, 2); age_and_show(2);                      // A moved to port 3
    age_and_show(4);                                         // B last seen at tick 0
    return 0;
}
`, note: 'MACs are shortened to their last byte (0x0a stands for 02:00:00:00:00:0a). At tick 0 frames from A (port 1) and B (port 2) create two entries. At tick 2 a frame from A arrives on port 3: the same entry is moved and refreshed, not duplicated. At tick 4 B has not been seen for 4 ticks, so aging removes it; A (seen at tick 2) stays.' },
    internals: [
      '**Learn.** Learning uses only the source address. A host that only receives and never sends stays unknown to the switch.',
      '**Hardware.** Real switch ASICs learn in hardware at line rate, typically in a hash table keyed by (VLAN, MAC) with tens of thousands of entries or more. They tell the CPU, so software keeps a copy (in SONiC, `show mac` lists it).',
      '**Full table.** When the table is full, new MACs cannot be learned. An attacker can fill it on purpose by sending frames from thousands of fake source MACs (MAC flooding); the next lesson shows why that makes the switch send traffic everywhere. Port security limits how many MACs one port may learn.',
      '**Linux bridge.** Linux has a software switch, the bridge (`ip link add br0 type bridge`). `bridge fdb show` lists its table, and its default ageing time is 300 s. Real tables are kept per VLAN: the same MAC may be learned in two VLANs on different ports.',
    ],
    experiments: [
      'Example 1: the table is empty and a frame from A arrives on port 1, addressed to B. The switch adds "A → port 1". It learns nothing about B: the destination says where the frame is going, not where B is.',
      'Example 2: A is in the table on port 1, and a frame from A arrives on port 3. The entry becomes "A → port 3" with a fresh timestamp. There is still exactly one entry for A.',
      'Example 3: with MAX_AGE 3, an entry last seen at tick 2 survives aging at tick 4 (4 - 2 = 2 < 3) and is removed at tick 5 (5 - 2 = 3).',
      'In the program, add `learn(0x0b, 2, 3);` before `age_and_show(4);`. Predict what the last line prints, then run.',
    ],
    debug: {
      brief: 'Host A moved from port 1 to port 3 and sent a frame from there. The table should hold 2 entries with A on port 3, but the program prints `entries 3, A is on port 1`.',
      code: `#include <stdio.h>

struct entry { int mac, port; } t[8];
int entries = 0;

void learn(int src, int in_port) {
    for (int i = 0; i < entries; i++)
        if (t[i].mac == src && t[i].port == in_port) return;   // already known
    if (entries < 8) { t[entries].mac = src; t[entries].port = in_port; entries++; }
}

int lookup(int mac) {
    for (int i = 0; i < entries; i++) if (t[i].mac == mac) return t[i].port;
    return -1;
}

int main(void) {
    learn(0x0a, 1);
    learn(0x0b, 2);
    learn(0x0a, 3);                       // host A moved to port 3
    printf("entries %d, A is on port %d\\n", entries, lookup(0x0a));
    return 0;
}
`,
      hint: 'What does learn() do when the MAC is in the table but with a different port?',
      rootCause: 'learn() treats (MAC, port) as the key, so A on port 3 does not match A on port 1 and a second entry is added. lookup() returns the first entry it finds, the stale port 1, so frames for A would go to the wrong port until the old entry aged out.',
      fix: 'Search by MAC only and update the port when found: `if (t[i].mac == src) { t[i].port = in_port; return; }`.',
    },
    quiz: [
      { q: 'From which field of a frame does a switch learn?', options: ['Source MAC', 'Destination MAC', 'EtherType', 'Source IP'], answer: 0, explain: 'The source MAC says which host sent the frame, and the ingress port says where that host is.' },
      { q: 'A is in the table on port 2. A frame from A arrives on port 4. What happens to the table?', options: ['A\'s entry moves to port 4', 'A second entry, A → port 4, is added', 'Nothing changes', 'Both entries are deleted'], answer: 0, explain: 'One MAC has one entry; the newest frame shows where the host is now.' },
      { q: 'With MAX_AGE 3, an entry was last seen at tick 1. Is it still in the table after aging at tick 4?', options: ['No: 4 - 1 = 3 is not less than 3', 'Yes: it is removed only after tick 4', 'Yes: entries never age while the switch is on', 'It depends on the port'], answer: 0, explain: 'The program keeps an entry only while now - seen < MAX_AGE.' },
      { q: 'A host only receives frames and never sends any. What does the switch learn about it?', options: ['Nothing', 'Its port, from the frames addressed to it', 'Its IP address', 'Its port, from the aging timer'], answer: 0, explain: 'Learning uses source addresses only, so a silent host never appears in the table.' },
    ],
    practical: { task: 'In the program, B was last seen at tick 0. If age_and_show() were called at every tick (1, 2, 3, ...), at which tick would B first be removed?', accept: ['3'], hint: 'B is kept while now - 0 < 3.', explain: 'At tick 3, 3 - 0 = 3 is not less than MAX_AGE, so B is removed.' },
  }),

  L({
    id: 'm11-l2switch.2', title: 'Forward a frame',
    summary: 'The switch looks up the destination MAC. It forwards to the one known port, floods unknown and broadcast frames to every other port, and filters frames whose destination is on the arrival port.',
    prerequisites: ['m11-l2switch.1'],
    intro: [
      'Part 1 filled the table from source addresses. Now the switch uses it to decide where each frame goes, by looking up the frame\'s **destination** MAC. There are three outcomes.',
      '**Forward**: the destination is in the table on another port, so the frame goes out of that one port. **Flood**: the destination is not in the table (**unknown unicast**), or it is the broadcast address ff:ff:ff:ff:ff:ff, so the frame goes out of every port except the one it came in on. **Filter**: the destination is on the port the frame arrived on. It has already reached its segment, so the switch drops it.',
      'Learning makes flooding temporary. The first frame from A to B is flooded. When B answers, the switch learns B\'s port, and from then on A↔B traffic goes only between their two ports. **Every frame: learn the source, then look up the destination.**',
      'Flooding has a danger. Frames have no TTL, so in a loop a flooded broadcast circulates and multiplies: a **broadcast storm**.',
    ],
    terms: [
      { term: 'Forward', meaning: 'Send a frame out of the one port the table gives for its destination.' },
      { term: 'Flood', meaning: 'Send a frame out of every port except the one it arrived on.' },
      { term: 'Filter', meaning: 'Drop a frame because its destination is on the port it arrived on.' },
      { term: 'Unknown unicast', meaning: 'A frame for one host whose MAC is not in the table yet. It is flooded.' },
      { term: 'Broadcast storm', meaning: 'Broadcast frames circulating and multiplying in a layer-2 loop.' },
    ],
    lab: { id: 'm11-switch', props: { mode: 'mac' }, caption: 'Step the example: flood, learn, forward, then D → E (flooded, E is unknown) and E → D (filtered: both are behind the hub on port 4). Clear it and build your own sequence: how many frames until nothing is flooded any more?' },
    program: { code: `#include <stdio.h>

#define PORTS 4
int mac[8], port[8], entries = 0;

int find(int m) {
    for (int i = 0; i < entries; i++) if (mac[i] == m) return i;
    return -1;
}

void receive(int in_port, int src, int dst) {
    int s = find(src);                                 // 1. learn the source
    if (s >= 0) port[s] = in_port;
    else if (entries < 8) { mac[entries] = src; port[entries] = in_port; entries++; }
    printf("%02x -> %02x on port %d: ", src, dst, in_port);
    int d = dst == 0xff ? -1 : find(dst);             // 2. look up the destination
    if (d < 0) {                                       // unknown or broadcast
        printf("flood to");
        for (int p = 1; p <= PORTS; p++) if (p != in_port) printf(" %d", p);
        printf("\\n");
    } else if (port[d] == in_port) printf("filter\\n");
    else printf("forward to %d\\n", port[d]);
}

int main(void) {   // A=0a port 1, B=0b port 2, C=0c port 3, D=0d and E=0e on a hub on port 4
    receive(1, 0x0a, 0x0b); receive(2, 0x0b, 0x0a); receive(1, 0x0a, 0x0b);
    receive(4, 0x0d, 0x0e); receive(4, 0x0e, 0x0d); receive(3, 0x0c, 0xff);
    return 0;
}
`, note: 'The same frame sequence as the lab. MACs are shortened to their last byte and 0xff stands for the broadcast address ff:ff:ff:ff:ff:ff. Watch the order inside receive(): learn the source first, then decide by the destination. The first A → B is flooded, B → A is forwarded (A was just learned), and the second A → B is forwarded too.' },
    internals: [
      '**Loop.** Ethernet frames have no TTL. In a network with a loop (two paths between the same switches), a flooded broadcast goes round forever and is copied at every switch: a broadcast storm that can take a network down in seconds. The Spanning Tree Protocol (STP) blocks ports so the active topology has no loop. Data centres instead use routed (layer-3) designs.',
      '**Full table.** A full table means unknown destinations, and unknown destinations are flooded. That is why MAC flooding (part 1) turns a switch into something like a hub, letting an attacker see other hosts\' traffic.',
      '**Hardware.** Real switches flood only to ports in the frame\'s VLAN, and keep the table per VLAN. Switch ASICs do the destination lookup in hardware for every frame. The CPU only sees learning events and control traffic.',
    ],
    experiments: [
      'Example 1: the table is empty; A on port 1 sends to B. B is unknown, so the frame is flooded to ports 2, 3 and 4, and the switch learns A → port 1.',
      'Example 2: D and E share port 4 through a hub. D → E is flooded and D is learned on port 4. Then E → D finds D on port 4, the port E\'s frame came in on, so it is filtered: D already received it through the hub.',
      'Example 3: C on port 3 sends a broadcast (0xff in the program). Broadcasts are always flooded, here to ports 1, 2 and 4, even when every host is already in the table.',
      'In the program, add `receive(3, 0x0a, 0x0b);` at the end (A has moved to port 3). Predict its output line, and where a later frame to A would go.',
    ],
    debug: {
      brief: 'This switch filters every frame, even A → B where A is on port 1 and B on port 2. Run it and compare with the program.',
      code: `#include <stdio.h>

int mac_addr[8], mac_port[8], entries = 0;

int find(int mac) {
    for (int i = 0; i < entries; i++) if (mac_addr[i] == mac) return i;
    return -1;
}

void receive(int in_port, int src, int dst) {
    if (find(dst) < 0) {              // learn
        mac_addr[entries] = dst;
        mac_port[entries] = in_port;
        entries++;
    }
    int d = find(dst);
    printf("%02x -> %02x in port %d: ", src, dst, in_port);
    if (mac_port[d] == in_port) printf("filter\\n");
    else printf("forward to %d\\n", mac_port[d]);
}

int main(void) {
    receive(1, 0x0a, 0x0b);           // A on port 1 sends to B (B is on port 2)
    receive(2, 0x0b, 0x0a);           // B answers
    receive(1, 0x0a, 0x0b);
    return 0;
}
`,
      hint: 'Which address does it learn, and from which port?',
      rootCause: 'It learns the destination MAC on the ingress port ("B is on port 1"). The lookup then finds the destination on the port the frame came in on, so every frame is filtered. The rule is: learn the source, look up the destination.',
      fix: 'Learn `src` (not `dst`) with in_port, and flood when the destination is not in the table: `if (d < 0) { /* flood */ }` before comparing ports.',
    },
    quiz: [
      { q: 'The table is empty. A (port 1) sends to B. Which ports does the frame go out of on a 4-port switch?', options: ['Ports 2, 3 and 4', 'Port 2 only', 'All ports including 1', 'None'], answer: 0, explain: 'B is unknown, so the frame is flooded to every port except the ingress port.' },
      { q: 'After A → B and B → A, what happens to the next A → B frame?', options: ['Forwarded only to B\'s port', 'Flooded', 'Filtered', 'Sent to a router'], answer: 0, explain: 'Both MACs have been learned, so the switch knows B\'s port.' },
      { q: 'Every host is in the table. A sends a broadcast. What does the switch do?', options: ['Floods it to every port except A\'s', 'Forwards it to A\'s port', 'Filters it', 'Sends it only to the most recently learned host'], answer: 0, explain: 'Broadcasts are always flooded; the table is not consulted for them.' },
      { q: 'Why can a loop in a switched network bring it down?', options: ['Flooded broadcasts circulate and multiply because frames have no TTL', 'MAC tables become too large', 'Frames get longer at each hop', 'Switches refuse duplicate MACs'], answer: 0, explain: 'Nothing ever removes a looping broadcast, and each switch floods a new copy of it.' },
    ],
    practical: { task: 'A frame arrives on port 2 and its destination MAC is in the table on port 2. Type the switch\'s action: forward, flood or filter.', accept: ['filter', 'filtered', 'drop'], hint: 'Where is the destination relative to where the frame came from?', explain: 'The destination is on the segment the frame came from, so the switch drops it.' },
  }),
];
