import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 13, status: 'ready' });

// m13-fib split into two one-idea parts: FIB lookup -> Neighbour lookup.
// Programs are user-space MODELS that the simulator runs. Kernel behaviour was checked against Linux 6.12
// source (net/core/neighbour.c: neigh_timer_handler, __neigh_event_send, neigh_max_probes) and the Linux 7.0
// UAPI headers (linux/neighbour.h NUD_* values, linux/rtnetlink.h RT_TABLE_* values). Command output and
// sysctl values were captured on the course machine (iproute2 6.1.0, Linux 7.0) and differ per machine.
export const parts: Lesson[] = [
  L({
    id: 'm13-fib.1', title: 'FIB lookup: rules, tables and the longest prefix',
    summary: 'Linux picks a route by walking the policy rules to choose a routing table, then taking the longest matching prefix in it. The lowest metric breaks ties.',
    prerequisites: ['m13-napi', 'm7-trie', 'm3-bitwise'],
    intro: [
      'Every IPv4 packet the host sends or forwards needs a route: an output device and a **next hop**. The next hop is either a gateway (`via 192.168.1.1`) or, on a directly connected network, the destination itself. The kernel finds the route in the **FIB** (Forwarding Information Base), its set of **routing tables**.',
      'A table holds prefixes such as `10.0.0.0/8`. Each **prefix** is an address plus a prefix length: the number of leading bits that must match. A destination can match several, like a letter that fits "Europe", "France" and "Paris". **The longest prefix match wins**, because it is the most specific. `0.0.0.0/0` matches everything and is the **default route**. If two routes have the same prefix, **the lower metric wins** (`ip route` shows it as `metric 100`).',
      'There is more than one table. **Policy rules** decide which tables to search, and in which order. Each **policy rule** names a table: `ip rule` on the course machine printed `0: from all lookup local`, `32766: from all lookup main` and `32767: from all lookup default`. The **local** table (number 255) is searched first and holds the host\'s own addresses, such as `local 127.0.0.1 dev lo proto kernel scope host src 127.0.0.1`; a match there means "deliver to this host". The **main** table (254) is the one `ip route` shows. **The first table that has a match gives the answer.**',
    ],
    terms: [
      { term: 'FIB', meaning: 'Forwarding Information Base: the kernel\'s routing tables, used for every routing decision.' },
      { term: 'Prefix / prefix length', meaning: 'A network such as 10.0.0.0/8: the first 8 bits must equal those of 10.0.0.0.' },
      { term: 'Longest prefix match', meaning: 'Among matching routes, pick the one with the longest prefix length.' },
      { term: 'Default route', meaning: '0.0.0.0/0: matches every address. Used when nothing more specific does.' },
      { term: 'Metric', meaning: 'A route\'s priority among routes with the same prefix. Lower wins.' },
      { term: 'Policy rule', meaning: 'An `ip rule` entry that selects which routing table to search. Rules are tried in priority order.' },
      { term: 'local / main table', meaning: 'Table 255 (the host\'s own addresses, searched first) and table 254 (normal routes, shown by `ip route`).' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// A user-space MODEL of an IPv4 FIB lookup: rules pick the table, longest prefix wins,
// a lower metric breaks a tie. Tables and routes are examples.
#define IP(a, b, c, d) ((uint32_t)(a) << 24 | (uint32_t)(b) << 16 | (uint32_t)(c) << 8 | (uint32_t)(d))
struct route { int table; uint32_t prefix; int plen, metric; const char *to; };
struct route fib[] = {
    { 255, IP(192, 168, 1, 5), 32, 0,  "local: deliver to this host" },
    { 254, IP(0, 0, 0, 0),      0, 600, "default via 10.9.0.1 dev wlan0" },
    { 254, IP(0, 0, 0, 0),      0, 100, "default via 192.168.1.1 dev eth0" },
    { 254, IP(10, 0, 0, 0),     8, 0,  "10.0.0.0/8 via 192.168.1.254" },
    { 254, IP(10, 1, 2, 0),    24, 0,  "10.1.2.0/24 dev eth1" },
};
int rules[2] = { 255, 254 };                 // ip rule: 0 lookup local, 32766 lookup main

const char *fib_lookup(uint32_t dst) {
    for (int r = 0; r < 2; r++) {
        struct route *best = NULL;
        for (int i = 0; i < 5; i++) {
            struct route *e = &fib[i];
            uint32_t mask = e->plen ? 0xffffffffu << (32 - e->plen) : 0;
            if (e->table != rules[r] || (dst & mask) != e->prefix) continue;
            if (!best || e->plen > best->plen || (e->plen == best->plen && e->metric < best->metric))
                best = e;
        }
        if (best) return best->to;           // the first table with a match wins
    }
    return "unreachable";
}

int main(void) {
    printf("192.168.1.5 -> %s\\n", fib_lookup(IP(192, 168, 1, 5)));
    printf("10.1.2.7    -> %s\\n", fib_lookup(IP(10, 1, 2, 7)));
    printf("10.9.9.9    -> %s\\n", fib_lookup(IP(10, 9, 9, 9)));
    printf("8.8.8.8     -> %s\\n", fib_lookup(IP(8, 8, 8, 8)));
    return 0;
}
`, note: 'A user-space MODEL with a linear scan instead of the kernel\'s trie. Step fib_lookup for 10.1.2.7: the local table has no match, then in main four routes match (both defaults, the /8 and the /24), and best ends on the /24. For 8.8.8.8 only the two default routes match; they have the same length, so the metric decides: 100 beats 600.' },
    internals: [
      '**Match.** For each route the test is `(dst & mask) == prefix`, where the mask has `plen` one bits at the top. For plen 0 the mask must be 0. Writing `0xffffffffu << 32` instead is undefined behaviour in C (the shift count must be less than the width of the type), which is why the program tests `e->plen ?` first.',
      '**Walk the trie.** Linux does not scan. Each table is an **LC-trie** (`net/ipv4/fib_trie.c`): a compressed binary trie whose nodes may branch on several bits at once. Lookup walks down the bits of the destination to a leaf, then backs up to shorter prefixes if needed, so it takes a few memory reads even with a million routes. `/proc/net/fib_trie` prints the trie and `/proc/net/fib_triestat` its statistics.',
      '**Break ties.** Routes with the same prefix hang off one leaf as a list ordered by priority (the metric), and the first usable one is taken.',
      '**Return (optional).** `fib_lookup()` walks the rules and calls `fib_table_lookup()` on each table. The result (`struct fib_result`) gives the route type (RTN_LOCAL: deliver here; RTN_UNICAST: send on; RTN_UNREACHABLE, RTN_BLACKHOLE…) and the next hop. The table ids are in `include/uapi/linux/rtnetlink.h`: RT_TABLE_DEFAULT 253, RT_TABLE_MAIN 254, RT_TABLE_LOCAL 255. `ip route get 8.8.8.8` asks the kernel for the result of a real lookup.',
    ],
    experiments: [
      'Example 1: 10.1.2.7 matches `0.0.0.0/0` (twice), `10.0.0.0/8` and `10.1.2.0/24`. The longest is /24, so the answer is `10.1.2.0/24 dev eth1`. That is a directly connected network, so the next hop is 10.1.2.7 itself.',
      'Example 2: 8.8.8.8 matches only the two default routes. Both are /0, so the metric breaks the tie: `default via 192.168.1.1 dev eth0` (metric 100) wins over the wlan0 route (metric 600).',
      'Example 3: 192.168.1.5 matches the /32 in the local table. Rule 0 searches local before main, so the answer is "deliver to this host", even though the main table\'s default route would also match.',
      'Add a host route `{ 254, IP(10, 1, 2, 7), 32, 0, "10.1.2.7/32 dev eth2" }` (and make the loop bound 6). Which route does 10.1.2.7 use now?',
      'On a Linux machine run `ip rule`, `ip route show table local` and `ip route get 8.8.8.8`.',
    ],
    debug: {
      brief: 'This FIB lookup finds the /8 and the /24 but says "no route" for 8.8.8.8, although there is a default route. gcc -Wall gives no warning. Run it in the simulator and read its warning.',
      code: `#include <stdio.h>
#include <stdint.h>

// MODEL of a FIB longest-prefix match (see the lesson program).
struct route { uint32_t prefix; int plen; const char *to; };
struct route fib[] = {
    { 0x00000000,  0, "default via 192.168.1.1" },
    { 0x0a000000,  8, "10.0.0.0/8 via 192.168.1.254" },
    { 0xc0a80100, 24, "192.168.1.0/24 dev eth0" },
};

uint32_t mask(int plen) { return 0xffffffffu << (32 - plen); }

const char *lookup(uint32_t dst) {
    struct route *best = NULL;
    for (int i = 0; i < 3; i++)
        if ((dst & mask(fib[i].plen)) == fib[i].prefix && (!best || fib[i].plen > best->plen))
            best = &fib[i];
    return best ? best->to : "no route (ENETUNREACH)";
}

int main(void) {
    printf("10.1.2.3    -> %s\\n", lookup(0x0a010203));
    printf("192.168.1.9 -> %s\\n", lookup(0xc0a80109));
    printf("8.8.8.8     -> %s\\n", lookup(0x08080808));
    return 0;
}
`,
      hint: 'Work out mask(0) by hand. By how many bits does it shift a 32-bit value?',
      rootCause: 'For the default route plen is 0, so `0xffffffffu << 32` shifts by the full width of the type. In C17 that is undefined behaviour (6.5.7: the count must be less than the width). gcc -O0 on x86-64 emits a `shl`, which uses only the low 5 bits of the count, so it shifts by 0: the mask is 0xffffffff and the default route matches only 0.0.0.0. Another compiler or optimisation level may do anything else.',
      fix: 'Handle 0 separately: `return plen == 0 ? 0 : 0xffffffffu << (32 - plen);`',
    },
    quiz: [
      { q: 'Routes: 0.0.0.0/0 via A, 10.0.0.0/8 via B, 10.1.0.0/16 via C. Which next hop is used for 10.1.9.9?', options: ['C', 'A', 'B', 'All three, in turn'], answer: 0, explain: 'All three match; /16 is the longest prefix, so it wins.' },
      { q: 'Two routes for 0.0.0.0/0 exist, one with metric 100 and one with metric 600. Which is used?', options: ['The one with metric 100', 'The one with metric 600', 'The one added last', 'Packets alternate between them'], answer: 0, explain: 'Among routes with the same prefix, the lower metric (priority) wins.' },
      { q: 'With the default rules, which routing table is searched first?', options: ['local', 'main', 'default', 'There is only one table'], answer: 0, explain: '`ip rule` priority 0 is `from all lookup local`; main is 32766 and default is 32767.' },
      { q: 'What is the next hop for a destination on a directly connected network (a route without "via")?', options: ['The destination address itself', 'The default gateway', 'The broadcast address', 'The host\'s own address'], answer: 0, explain: 'On-link: the packet is handed straight to the destination, so the next step resolves the destination\'s own MAC.' },
    ],
    practical: { task: 'Which command lists the policy routing rules (the "0: from all lookup local" lines)?', accept: ['ip rule', 'ip rule show', 'ip rule list', 'ip ru'], hint: 'ip <object>, where the object is a rule.', explain: '`ip rule` (short for `ip rule show`) lists each rule with its priority and the table it looks up.' },
  }),

  L({
    id: 'm13-fib.2', title: 'Neighbour lookup: from next hop to MAC address',
    summary: 'The neighbour subsystem maps the next hop\'s IP address to a MAC address with ARP. Each entry moves through NUD states (INCOMPLETE, REACHABLE, STALE, DELAY, PROBE, FAILED) as replies and timers arrive.',
    prerequisites: ['m13-fib.1'],
    intro: [
      'The FIB answered "send to next hop 192.168.1.1 on eth0". An Ethernet frame needs a destination **MAC** address, so the kernel must still map that IP address to a MAC. That is the job of the **neighbour subsystem** (`net/core/neighbour.c`), the kernel\'s address book; for IPv4 it uses **ARP** (`net/ipv4/arp.c`). It keeps one **struct neighbour** per next hop: the IP address, the MAC once known, and a **NUD state** (Neighbour Unreachability Detection).',
      'A new entry starts **INCOMPLETE**. The kernel broadcasts an ARP request and **queues** the packet on the entry instead of dropping it. The ARP reply makes the entry **REACHABLE**: the MAC is stored and the queued packets are sent. If no reply comes after 3 requests (1 s apart by default), the entry becomes **FAILED** and the queued packets are dropped.',
      '**Reachability is not trusted for ever.** After `reachable_time` without **confirmation** the entry becomes **STALE**: the MAC is kept and still used. The next packet sent to a STALE entry goes out at once, and the entry moves to **DELAY**, giving upper layers 5 s to confirm it (a TCP ACK counts). Without a confirmation it moves to **PROBE** and sends unicast ARP requests. A reply makes it REACHABLE again; 3 unanswered probes make it FAILED. `ip neigh` shows each entry\'s state.',
    ],
    terms: [
      { term: 'Neighbour subsystem', meaning: 'The kernel table that maps next-hop IP addresses to link-layer addresses.' },
      { term: 'ARP', meaning: 'Address Resolution Protocol (RFC 826): asks "who has this IPv4 address?" on the local network.' },
      { term: 'struct neighbour', meaning: 'One entry: IP, MAC, NUD state, and a queue of packets waiting for resolution.' },
      { term: 'NUD state', meaning: 'INCOMPLETE 0x01, REACHABLE 0x02, STALE 0x04, DELAY 0x08, PROBE 0x10, FAILED 0x20 (plus NOARP 0x40, PERMANENT 0x80, NONE 0x00).' },
      { term: 'Confirmation', meaning: 'Proof the neighbour is alive: an ARP reply, or a hint from TCP that data was acknowledged.' },
    ],
    program: { code: `#include <stdio.h>

// A user-space MODEL of the neighbour (ARP) state machine for one entry,
// driven by a fixed list of events. State values are from <linux/neighbour.h>.
enum { NONE = 0x00, INCOMPLETE = 0x01, REACHABLE = 0x02, STALE = 0x04,
       DELAY = 0x08, PROBE = 0x10, FAILED = 0x20 };
enum { SEND, REPLY, TIMER };
const char *name(int s) {
    switch (s) {
    case INCOMPLETE: return "INCOMPLETE"; case REACHABLE: return "REACHABLE";
    case STALE: return "STALE"; case DELAY: return "DELAY";
    case PROBE: return "PROBE"; case FAILED: return "FAILED";
    }
    return "NONE";
}

int step(int s, int ev, int *tries) {
    if (ev == SEND && s == NONE) { *tries = 1; return INCOMPLETE; }  // broadcast ARP request
    if (ev == SEND && s == STALE) return DELAY;          // send with the old MAC, re-check soon
    if (ev == REPLY && (s == INCOMPLETE || s == PROBE)) return REACHABLE;
    if (ev == TIMER && s == REACHABLE) return STALE;     // no confirmation for reachable_time
    if (ev == TIMER && s == DELAY) { *tries = 1; return PROBE; }     // unicast ARP request
    if (ev == TIMER && (s == INCOMPLETE || s == PROBE))
        return ++*tries > 3 ? FAILED : s;                // retry, give up after 3
    return s;
}

int main(void) {
    const char *evname[] = { "send", "reply", "timer" };
    int events[] = { SEND, REPLY, TIMER, SEND, TIMER, REPLY, TIMER, SEND, TIMER, TIMER, TIMER, TIMER };
    int s = NONE, tries = 0;
    for (int i = 0; i < 12; i++) {
        int next = step(s, events[i], &tries);
        printf("%-10s + %-5s -> %s\\n", name(s), evname[events[i]], name(next));
        s = next;
    }
    return 0;
}
`, note: 'A user-space MODEL of one neighbour entry. step() is the state machine; main feeds it a fixed list of events and prints each transition. Watch the full cycle INCOMPLETE → REACHABLE → STALE → DELAY → PROBE → REACHABLE, then a second round in which the neighbour stops answering: three timer events in PROBE use up the tries and the entry becomes FAILED.' },
    internals: [
      '**State bits.** The states are bits (`include/uapi/linux/neighbour.h`), so the kernel can test groups at once. NUD_VALID is any state with a usable MAC (PERMANENT, NOARP, REACHABLE, PROBE, STALE, DELAY). NUD_IN_TIMER is the states that run a timer (INCOMPLETE, REACHABLE, DELAY, PROBE).',
      '**Timers.** The timer function `neigh_timer_handler()` (Linux 6.12) does the timed moves. REACHABLE → STALE after reachable_time, or straight to DELAY if the entry was used in the last delay_first_probe_time. DELAY → REACHABLE if a confirmation arrived, else → PROBE. INCOMPLETE or PROBE → FAILED once the number of probes reaches `neigh_max_probes()`.',
      '**Send.** Sending goes through `__neigh_event_send()`. On an entry with no state it starts resolution (INCOMPLETE); on STALE it moves to DELAY. While INCOMPLETE, packets are queued on the entry up to `unres_qlen_bytes`, and the oldest are dropped beyond that. Once the entry is valid, `neigh_output()` copies a cached Ethernet header in front of the packet: no lookup at all.',
      '**Defaults (optional).** On the course machine, `/proc/sys/net/ipv4/neigh/default/` holds: `base_reachable_time_ms` 30000 (each entry uses a random reachable_time between 15 and 45 s), `delay_first_probe_time` 5, `retrans_time_ms` 1000, `mcast_solicit` 3 (broadcast requests while INCOMPLETE), `ucast_solicit` 3 (unicast probes in PROBE), `app_solicit` 0. The model counts "3 tries" for both, which is what these defaults give.',
    ],
    experiments: [
      'Example 1: the first `send` finds no entry. It creates one in INCOMPLETE, and a broadcast ARP request goes out; the packet waits on the entry. The `reply` then moves it to REACHABLE, and the waiting packet is sent.',
      'Example 2: REACHABLE + `timer` → STALE: reachable_time passed with no confirmation. The next `send` is not delayed. It uses the old MAC at once and the entry goes to DELAY, so the kernel will check soon.',
      'Example 3: in the second round nobody answers. DELAY + `timer` → PROBE (first unicast request). Two more timers send the second and third, and the fourth timer finds all 3 tries used: FAILED.',
      'Remove the last TIMER from the events array (and make the loop bound 11). Which state does the entry end in?',
      'On a Linux machine run `ip neigh` and find the entry of your default gateway. Run it again a minute later and compare the state.',
    ],
    debug: {
      brief: 'A model of neighbour output loses packets: two packets are sent before the ARP reply and only one of three arrives. Run it.',
      code: `#include <stdio.h>

// MODEL of neighbour resolution (see the lesson program). Packets for a next hop
// whose entry is INCOMPLETE must wait until the ARP reply arrives.
enum { INCOMPLETE = 0x01, REACHABLE = 0x02 };
int state = INCOMPLETE, queued = 0, sent = 0;

void neigh_output(int pkt) {
    if (state == REACHABLE) { printf("packet %d sent\\n", pkt); sent++; return; }
    printf("packet %d: no MAC yet, dropped\\n", pkt);
}

void arp_reply(void) {
    state = REACHABLE;
    printf("ARP reply: REACHABLE, %d queued packet(s) to send\\n", queued);
}

int main(void) {
    neigh_output(1);
    neigh_output(2);
    arp_reply();
    neigh_output(3);
    printf("sent %d of 3\\n", sent);
    return 0;
}
`,
      hint: 'What should happen to a packet whose next hop is still INCOMPLETE?',
      rootCause: 'neigh_output() drops packets while the entry is INCOMPLETE. Linux queues them on the entry instead and sends them when the reply makes the entry REACHABLE, so the first packets of a new connection are not lost to ARP.',
      fix: 'Queue instead of dropping: `queued++; printf("packet %d queued\\n", pkt);`, and in arp_reply() send the queued packets (`sent += queued; queued = 0;`).',
    },
    quiz: [
      { q: 'A packet must go to a next hop whose entry is INCOMPLETE. What happens to the packet?', options: ['It is queued on the entry until ARP resolves or fails', 'It is dropped at once', 'It is sent to the broadcast MAC', 'It is sent with an all-zero MAC'], answer: 0, explain: 'The packet waits (up to unres_qlen_bytes per entry); the ARP reply flushes the queue.' },
      { q: 'A packet is sent to a neighbour in STALE. What does Linux do?', options: ['Sends it at once with the stored MAC and moves the entry to DELAY', 'Queues it and broadcasts an ARP request', 'Drops it and marks the entry FAILED', 'Deletes the entry and starts again from INCOMPLETE'], answer: 0, explain: 'STALE still has a usable MAC. __neigh_event_send() moves it to DELAY so it is re-checked a few seconds later.' },
      { q: 'What is the numeric value of NUD_REACHABLE?', options: ['0x02', '0x01', '0x04', '0x20'], answer: 0, explain: 'include/uapi/linux/neighbour.h: INCOMPLETE 0x01, REACHABLE 0x02, STALE 0x04, DELAY 0x08, PROBE 0x10, FAILED 0x20.' },
      { q: 'With the default settings, how many unanswered unicast probes does an entry in PROBE get before it becomes FAILED?', options: ['3', '1', '5', 'Unlimited'], answer: 0, explain: 'ucast_solicit is 3 (and app_solicit 0, mcast_reprobes 0), so neigh_max_probes() is 3 in PROBE.' },
    ],
    practical: { task: 'Which command (iproute2) shows the neighbour table with entry states such as REACHABLE and STALE?', accept: ['ip neigh', 'ip neighbor', 'ip neighbour', 'ip neigh show', 'ip n', 'ip neighbor show', 'ip neighbour show'], hint: 'ip <object>, where the object is the neighbour table.', explain: '`ip neigh` (or `ip neighbour show`) lists IP, device, MAC and NUD state for each entry.' },
  }),
];
