import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 13, status: 'ready' });

// m13-bridge split into two one-idea parts: Linux bridge -> FDB.
// Programs are user-space MODELS that the simulator runs. Kernel names were checked against Linux 6.12
// source (net/bridge/br_input.c, br_forward.c, include/uapi/linux/if_bridge.h) and the Linux 7.0 headers
// (include/linux/if_bridge.h: BR_DEFAULT_AGEING_TIME is 300 * HZ). Command output is from iproute2 6.1.0
// on the course machine (Ubuntu, Linux 7.0) and differs per machine.
export const parts: Lesson[] = [
  L({
    id: 'm13-bridge.1', title: 'The Linux bridge: a software switch',
    summary: 'A Linux bridge is a software Ethernet switch. For each frame it does one of three things: forward to one port, flood to all other forwarding ports, or filter (drop).',
    prerequisites: ['m13-napi', 'm7-hash'],
    intro: [
      'A **Linux bridge** is an Ethernet switch made of software inside the kernel. You create a **bridge** with `ip link add br0 type bridge` and attach interfaces to it as **ports** with `ip link set eth1 master br0`. Docker\'s `docker0` is a bridge: its ports are the host ends of the containers\' veth pairs.',
      'Attaching a **port** registers an **rx_handler** on that interface: a function that receives every frame from the device before IP sees it. For the bridge it is `br_handle_frame()`. From then on, frames arriving on the port belong to the bridge, which decides where they go by **destination MAC address**.',
      'The bridge looks the destination up in a table of MAC → port (the next part explains how it is filled). There are three outcomes: **forward / flood / filter**. **Forward**: the destination is known and behind another port, so the frame goes out of that port only. **Filter**: the destination is behind the port the frame arrived on, so the frame is dropped; that station already received it on its own segment. **Flood**: the destination is unknown, or it is broadcast or multicast, so a copy goes out of every other port.',
      'Each port also has a **port state**. **Only a port in the forwarding state sends and receives frames.** When the Spanning Tree Protocol (**STP**) is enabled, it puts ports that would close a loop into **blocking**, so a flooded frame cannot circle forever. `bridge link show` on the course machine printed `state forwarding` for each docker0 port. docker0 has STP off (`stp_state 0`), so its ports simply forward.',
    ],
    terms: [
      { term: 'Bridge', meaning: 'A software L2 switch (net/bridge): a net_device with ports that switches frames by MAC address.' },
      { term: 'Port', meaning: 'An interface attached to a bridge (`ip link set eth1 master br0`).' },
      { term: 'rx_handler', meaning: 'A per-device function that receives every frame from that device before protocol delivery. The bridge, bonding and macvlan use it.' },
      { term: 'Forward / flood / filter', meaning: 'Send out one port / copy to every other forwarding port / drop.' },
      { term: 'Port state', meaning: 'disabled, listening, learning, forwarding or blocking (BR_STATE_* 0–4). Only forwarding ports pass frames.' },
      { term: 'STP', meaning: 'Spanning Tree Protocol: blocks redundant ports so the switched network has no loops.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space MODEL of a bridge's per-frame decision with a fixed FDB.
// Stations are named by the last byte of their MAC; 0xff = broadcast.
enum { DISABLED, LISTENING, LEARNING, FORWARDING, BLOCKING };   // BR_STATE_* values
int state[5] = { 0, FORWARDING, FORWARDING, FORWARDING, BLOCKING };   // ports 1-4
int fdb_mac[3] = { 0xaa, 0xbb, 0xcc }, fdb_port[3] = { 1, 2, 2 };

void bridge_rx(int in, int dst) {
    int out = 0;                             // 0 = not in the FDB
    for (int i = 0; i < 3; i++)
        if (dst != 0xff && fdb_mac[i] == dst) out = fdb_port[i];
    printf("port %d -> %02x: ", in, dst);
    if (out == in) printf("filter (drop)");
    else if (out) printf("forward to port %d", out);
    else {
        printf("flood to");
        for (int p = 1; p <= 4; p++)
            if (p != in && state[p] == FORWARDING) printf(" %d", p);
    }
    printf("\\n");
}

int main(void) {
    bridge_rx(1, 0xbb);                      // known, on another port
    bridge_rx(2, 0xcc);                      // known, on the ingress port
    bridge_rx(3, 0xdd);                      // unknown unicast
    bridge_rx(1, 0xff);                      // broadcast
    return 0;
}
`, note: 'A user-space MODEL: the FDB is filled in advance (aa on port 1, bb and cc on port 2) and port 4 is BLOCKING. Step each bridge_rx call and watch which branch runs: bb is forwarded to port 2 only, cc is filtered because it is on the ingress port, and the unknown dd and the broadcast ff are flooded to every forwarding port except the one they came in on. Port 4 never appears.' },
    internals: [
      '**Receive.** In `net/bridge/br_input.c` (Linux 6.12, not runnable here) `br_handle_frame()` first takes link-local control frames such as STP BPDUs aside. It then drops frames on ports that are not in the learning or forwarding state.',
      '**Look up.** `br_handle_frame_finish()` classifies the frame as unicast, multicast or broadcast. For unicast it looks the destination up with `br_fdb_find_rcu(br, eth_hdr(skb)->h_dest, vid)`. A hit calls `br_forward()`; a miss calls `br_flood()`.',
      '**Deliver.** Both end in `should_deliver()` in `br_forward.c`. It allows a port only if it is not the port the frame came in on (unless the port is in hairpin mode) and its state is BR_STATE_FORWARDING. That one check produces both "filter" (the only candidate is the ingress port) and "skip blocking ports when flooding". Broadcasts are also passed up to the bridge device itself, so the host\'s own stack sees ARP requests sent across the bridge.',
      '**States and hardware (optional).** The port-state values are in `include/uapi/linux/if_bridge.h`: BR_STATE_DISABLED 0, LISTENING 1, LEARNING 2, FORWARDING 3, BLOCKING 4. A port in LEARNING records source addresses but forwards nothing. On switches running Linux (SONiC or a switchdev driver) the switch ASIC makes the same decision in hardware; the kernel sees only frames the ASIC sends to the CPU.',
    ],
    experiments: [
      'Example 1: `bridge_rx(1, 0xbb)` prints `forward to port 2`. bb is in the FDB on port 2, which is not the ingress port, so exactly one copy leaves, on port 2.',
      'Example 2: `bridge_rx(2, 0xcc)` prints `filter (drop)`. cc is on port 2, the same port the frame arrived on. cc is on that segment and has already received the frame, so sending it back would only duplicate it.',
      'Example 3: `bridge_rx(1, 0xff)` prints `flood to 2 3`. A broadcast is never looked up. It goes to every port except the ingress port 1 and except port 4, which is BLOCKING.',
      'Change port 4\'s state to FORWARDING and predict the output of the third and fourth lines.',
      'On a Linux host with Docker, run `bridge link show` to see each port\'s master and state.',
    ],
    debug: {
      brief: 'Port 4 was put in BLOCKING by STP because it closes a loop, yet every broadcast storms around the network. Run the flood function and look at its output.',
      code: `#include <stdio.h>

// MODEL of bridge flooding (see the lesson program). Port 4 is BLOCKING:
// STP turned it off because it closes a loop back to port 1's switch.
#define NPORTS 4
enum { DISABLED, LISTENING, LEARNING, FORWARDING, BLOCKING };
int state[NPORTS + 1] = { 0, FORWARDING, FORWARDING, FORWARDING, BLOCKING };

void flood(int in) {
    printf("flood from port %d to", in);
    for (int p = 1; p <= NPORTS; p++)
        if (p != in) printf(" %d", p);
    printf("\\n");
}

int main(void) {
    flood(1);
    flood(3);
    return 0;
}
`,
      hint: 'Which ports may a bridge send a flooded frame to?',
      rootCause: 'flood() skips only the ingress port. It ignores the port state, so it sends to port 4 although STP blocked it. The copy comes back on port 1 through the loop and is flooded again, for ever: a broadcast storm.',
      fix: 'Send only to forwarding ports: `if (p != in && state[p] == FORWARDING) printf(" %d", p);`. The kernel\'s should_deliver() checks exactly this.',
    },
    quiz: [
      { q: 'A frame arrives on port 2 with an unknown unicast destination. What does the bridge do?', options: ['Floods it to every other forwarding port', 'Drops it', 'Sends it back out of port 2', 'Passes it to the host\'s IP stack only'], answer: 0, explain: 'An unknown destination could be behind any other port, so the bridge sends a copy to each of them.' },
      { q: 'The destination MAC is in the FDB on the same port the frame arrived on. What happens?', options: ['The frame is filtered (dropped)', 'The frame is flooded', 'The frame is forwarded back out of the same port', 'The FDB entry is deleted'], answer: 0, explain: 'The destination is on the ingress segment and has the frame already; should_deliver() refuses the ingress port.' },
      { q: 'How does the bridge receive the frames that arrive on its ports?', options: ['It registers an rx_handler (br_handle_frame) on each port', 'It polls each port with a timer', 'Through a netfilter hook', 'Through a packet_type for each EtherType'], answer: 0, explain: 'Adding a port calls netdev_rx_handler_register() with br_handle_frame, so __netif_receive_skb_core() gives the bridge every frame from that port.' },
      { q: 'A port is in the BLOCKING state. Is it used when the bridge floods a broadcast?', options: ['No: only ports in the forwarding state receive flooded frames', 'Yes: broadcasts go to every port', 'Only if it is port 1', 'Only after the FDB is full'], answer: 0, explain: 'should_deliver() requires BR_STATE_FORWARDING. Blocking ports exist precisely to stop floods from looping.' },
    ],
    practical: { task: 'A bridge receives a broadcast frame on port 3 of 5 ports, all forwarding. How many copies does it send out of its ports?', accept: ['4', 'four', '4 copies'], hint: 'Every port except one.', explain: 'Broadcasts are flooded to every forwarding port except the ingress port: 5 − 1 = 4.' },
  }),

  L({
    id: 'm13-bridge.2', title: 'The forwarding database (FDB): learning and ageing',
    summary: 'The bridge fills its FDB by learning each frame\'s source MAC on its ingress port. It removes learned entries that are not refreshed for ageing_time (300 s by default).',
    prerequisites: ['m13-bridge.1'],
    intro: [
      'In the previous part the MAC → port table was filled in advance. A real bridge fills it by itself. The table is the **forwarding database (FDB)**: entries of {MAC address, VLAN} → port.',
      '**Learning** works from the source address. For every frame that arrives, the bridge records that the frame\'s **source** MAC lives behind the port it arrived on, or refreshes the entry\'s timestamp if it is already there. **Only the source proves where a station is**: a station that sent a frame on port 2 is reachable through port 2. If a station shows up on a different port (it was moved, or a VM migrated), the entry simply moves to the new port. Broadcast and multicast addresses are never learned as sources.',
      '**Ageing** cleans up. A learned entry that is not refreshed for **ageing_time** is removed, so a station that disappears or moves silently stops attracting traffic to the wrong port. The kernel default is 300 seconds. `ip -d link show docker0` printed `ageing_time 30000` on the course machine: iproute2 prints bridge timers in hundredths of a second, so that is 300.00 s. Entries added by hand (`bridge fdb add`) and the bridge\'s own addresses are **permanent** and never age: each is a **permanent entry**.',
    ],
    terms: [
      { term: 'FDB', meaning: 'Forwarding database: {MAC, VLAN} → port entries, learned or static.' },
      { term: 'Learning', meaning: 'Recording the source MAC of each received frame against its ingress port.' },
      { term: 'Ageing', meaning: 'Removing learned entries not refreshed for ageing_time (300 s by default).' },
      { term: 'Permanent entry', meaning: 'An FDB entry that never ages: added by hand, or the bridge\'s and its ports\' own MACs.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space MODEL of FDB learning and ageing. MACs are named by their last byte.
#define FDB_MAX 4
#define AGEING 300                           // seconds: the default ageing_time
int mac[FDB_MAX], port[FDB_MAX], updated[FDB_MAX], used[FDB_MAX];

int fdb_find(int m, int now) {
    for (int i = 0; i < FDB_MAX; i++)
        if (used[i] && mac[i] == m) {
            if (now - updated[i] > AGEING) { used[i] = 0; return -1; }   // aged out
            return i;
        }
    return -1;
}

void learn(int src, int in, int now) {
    int i = fdb_find(src, now);
    for (int k = 0; k < FDB_MAX && i < 0; k++)
        if (!used[k]) i = k;
    if (i < 0) return;                       // table full: not learned
    if (used[i] && port[i] != in) printf("    %02x moved: port %d -> %d\\n", src, port[i], in);
    mac[i] = src; port[i] = in; updated[i] = now; used[i] = 1;
}

void rx(int now, int in, int src, int dst) {
    printf("t=%3d port %d %02x -> %02x\\n", now, in, src, dst);
    learn(src, in, now);                     // 1. learn the SOURCE
    int i = fdb_find(dst, now);              // 2. look up the destination
    if (i < 0) printf("    %02x unknown: flood\\n", dst);
    else printf("    %02x known on port %d\\n", dst, port[i]);
}

int main(void) {
    rx(0, 1, 0xaa, 0xbb);                    // nothing known yet
    rx(1, 2, 0xbb, 0xaa);                    // aa was learned at t=0
    rx(2, 3, 0xaa, 0xbb);                    // aa now appears on port 3
    rx(400, 2, 0xbb, 0xaa);                  // aa last seen at t=2: aged out
    return 0;
}
`, note: 'A user-space MODEL of learning and ageing with a 4-entry table (the kernel uses a hash table). Each rx() prints the frame, learns the source, then looks up the destination. Watch the arrays: aa is learned on port 1, bb on port 2; at t=2 aa appears on port 3 and its entry moves; at t=400 aa was last refreshed 398 s ago, so it has aged out and the frame is flooded.' },
    internals: [
      '**Learn.** In Linux 6.12 `br_handle_frame_finish()` calls `br_fdb_update(br, p, eth_hdr(skb)->h_source, vid, 0)` for every frame on a port in the learning or forwarding state. It creates an entry if there is none, refreshes `updated` if there is, and moves it if it is on another port.',
      '**Store.** The entries live in an rhashtable keyed by `struct net_bridge_fdb_key` (MAC address and VLAN id). Readers search it under RCU without taking a lock.',
      '**Age.** A periodic work item, `br_fdb_cleanup()`, removes non-permanent entries whose `updated` time is older than ageing_time. The default, `BR_DEFAULT_AGEING_TIME`, is `300 * HZ` in `include/linux/if_bridge.h` (300 seconds). Lookups also treat an expired entry as missing, which is what the model does.',
      '**Inspect (optional).** `bridge fdb show br docker0` (iproute2 6.1.0) on the course machine printed only permanent entries while no container was talking, such as `b6:0c:74:1f:8a:4d dev docker0 vlan 1 master docker0 permanent` (the bridge\'s own MAC) and multicast entries like `01:00:5e:00:00:01 dev docker0 self permanent`. Learned entries appear without "permanent" and vanish 300 s after their last frame. With `vlan_filtering 1` each VLAN is a separate address space, so the same MAC may be on different ports in different VLANs. `bridge link set dev X learning off` stops learning on a port.',
    ],
    experiments: [
      'Example 1: at t=0 a frame from aa arrives on port 1. The FDB is empty, so aa is learned on port 1, and the destination bb is unknown: flood. At t=1 bb replies from port 2. bb is learned on port 2, and aa is now known on port 1, so the reply goes to port 1 only.',
      'Example 2: at t=2 aa sends from port 3. Its entry exists on port 1, so learn() moves it to port 3 and prints `aa moved: port 1 -> 3`. Traffic for aa now goes to port 3.',
      'Example 3: at t=400 bb sends to aa. aa was last refreshed at t=2, and 400 − 2 = 398 > 300, so fdb_find() removes it and returns "not found". The frame is flooded, and the next frame from aa will be learned again.',
      'Change AGEING to 600 and predict the last line of output.',
      'Make FDB_MAX 1 and run. Which station is never learned, and what happens to frames sent to it?',
    ],
    debug: {
      brief: 'A home-made switch built on the same idea never delivers anything between aa (port 1) and bb (port 2): every frame is "filter (same port)". Run it.',
      code: `#include <stdio.h>

// MODEL of bridge learning (see the lesson program), in a home-made switch.
#define FDB_MAX 4
int mac[FDB_MAX], port[FDB_MAX], used[FDB_MAX];

int fdb_find(int m) {
    for (int i = 0; i < FDB_MAX; i++)
        if (used[i] && mac[i] == m) return i;
    return -1;
}
void learn(int m, int in) {
    int i = fdb_find(m);
    for (int k = 0; k < FDB_MAX && i < 0; k++) if (!used[k]) i = k;
    mac[i] = m; port[i] = in; used[i] = 1;
}
void rx(int in, int src, int dst) {
    learn(dst, in);                          // remember where this MAC lives
    int i = fdb_find(dst);
    if (i < 0) printf("port %d: %02x -> %02x: flood\\n", in, src, dst);
    else if (port[i] == in) printf("port %d: %02x -> %02x: filter (same port)\\n", in, src, dst);
    else printf("port %d: %02x -> %02x: forward to port %d\\n", in, src, dst, port[i]);
}

int main(void) {
    rx(1, 0xaa, 0xbb);                       // aa (port 1) sends to bb (port 2)
    rx(2, 0xbb, 0xaa);                       // bb replies
    rx(1, 0xaa, 0xbb);
    return 0;
}
`,
      hint: 'Which address of a received frame tells the switch where a station is?',
      rootCause: 'rx() learns the **destination** on the ingress port. The first frame records bb on port 1, where aa is; the lookup then finds bb "on my own port" and filters. A frame\'s destination says nothing about where that station is.',
      fix: 'Learn the source: `learn(src, in);`. Only the source of a received frame proves which port a station is behind.',
    },
    quiz: [
      { q: 'Which address of a received frame does the bridge learn into its FDB?', options: ['The source MAC, against the ingress port', 'The destination MAC, against the ingress port', 'The destination IP address', 'The bridge\'s own MAC'], answer: 0, explain: 'A frame from X arriving on port p proves X is reachable through p.' },
      { q: '`ip -d link show br0` prints `ageing_time 30000`. How long until an idle learned entry is removed?', options: ['300 seconds', '30 000 seconds', '30 seconds', 'Never'], answer: 0, explain: 'iproute2 prints bridge timers in hundredths of a second: 30000 is 300.00 s, the default.' },
      { q: 'A station learned on port 1 sends a frame that arrives on port 3. What does the FDB do?', options: ['Moves the entry to port 3 and refreshes it', 'Keeps port 1 until the entry ages out', 'Creates a second entry, so the MAC is on both ports', 'Drops the frame'], answer: 0, explain: 'br_fdb_update() moves a learned entry to the port the station was last seen on.' },
      { q: 'Which FDB entries never age out?', options: ['Permanent entries, such as those added with bridge fdb add and the bridge\'s own MAC', 'Entries for broadcast sources', 'Entries learned in the last 300 s', 'None: every entry ages'], answer: 0, explain: '`bridge fdb show` marks them "permanent"; only learned entries are aged.' },
    ],
    practical: { task: 'What is the Linux bridge\'s default ageing_time, in seconds?', accept: ['300', '300 s', '300s', '300 seconds'], hint: 'iproute2 prints it as 30000 hundredths of a second.', explain: 'BR_DEFAULT_AGEING_TIME is 300 * HZ: 300 seconds.' },
    revisitedIn: ['m13-vlan'],
  }),
];
