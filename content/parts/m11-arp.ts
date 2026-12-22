import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 11, status: 'ready' });

// m11-arp split into 2 one-idea lessons: ARP (IPv4) and Neighbor Discovery (IPv6). Both programs build
// the message bytes in arrays, so they run in the simulator; no raw sockets are needed.
export const parts: Lesson[] = [
  L({
    id: 'm11-arp.1', title: 'ARP',
    summary: 'ARP turns the next hop\'s IPv4 address into a MAC address: a broadcast request, a unicast reply, and a cache to remember the answer.',
    prerequisites: ['m11-ethernet', 'm11-ip'],
    intro: [
      'IP decides **which machine** gets the packet next: the destination itself, or a router. That machine is the **next hop**. But Ethernet can only deliver a frame to a **MAC address**. Something has to translate "next hop 10.0.0.2" into "02:00:00:00:00:0b". For IPv4 that is **ARP**, the Address Resolution Protocol (RFC 826).',
      'ARP is a question shouted to the room and a direct answer: an **ARP request / reply** pair. Host A broadcasts the request to ff:ff:ff:ff:ff:ff: "who has 10.0.0.2? tell 10.0.0.1". Every host on the link receives it. Only the owner of 10.0.0.2 answers, with a unicast reply: "10.0.0.2 is at 02:00:00:00:00:0b". ARP messages travel directly inside Ethernet frames with EtherType 0x0806. They are not IP packets.',
      'Asking before every packet would be slow, so each host keeps an **ARP cache / neighbour table** (`ip neigh` shows it) that maps IP to MAC. It forgets entries after a while, so it notices when a machine changes. A host can also announce its own mapping unasked, with a **gratuitous ARP**, so others update their caches.',
      '**ARP resolves the next hop, not the final destination.** To reach 198.51.100.7 on another network, A asks for the **gateway\'s** MAC. The frame goes to the router, while the IP header still says 198.51.100.7.',
    ],
    terms: [
      { term: 'ARP', meaning: 'Address Resolution Protocol (RFC 826): maps an IPv4 address on the local link to a MAC address.' },
      { term: 'ARP request / reply', meaning: 'Opcode 1, broadcast: "who has IP X?" / opcode 2, unicast: "X is at MAC Y".' },
      { term: 'ARP cache / neighbour table', meaning: 'The host\'s table of recently resolved IP → MAC mappings (`ip neigh`).' },
      { term: 'Next hop', meaning: 'The IP address the packet is handed to on this link: the destination itself or a router.' },
      { term: 'Gratuitous ARP', meaning: 'An ARP announcement of one\'s own address, sent unasked (after boot or failover) so others update their caches.' },
    ],
    lab: { id: 'm11-switch', props: { mode: 'arp' }, caption: 'Host A sends one IP packet. Try 10.0.0.2 (same subnet), 198.51.100.7 (another network: watch A resolve the router instead) and 10.0.0.9 (nobody answers). Each step shows the frame on the wire, both ARP caches and the switch\'s MAC table.' },
    program: { note: 'The program fills in the 28 bytes of an ARP request field by field and prints them in three rows: the 8 fixed bytes, then the sender\'s MAC and IP, then the target\'s MAC and IP. The target MAC is all zeros: that is the question being asked. The last line reads the opcode and the two IP addresses back out of the bytes.', code: String.raw`#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint8_t my_mac[6] = {0x02, 0x00, 0x00, 0x00, 0x00, 0x0a};
    uint8_t my_ip[4] = {10, 0, 0, 1};
    uint8_t target_ip[4] = {10, 0, 0, 2};
    // fixed part: hardware type 1 (Ethernet), protocol type 0x0800 (IPv4),
    // address lengths 6 and 4, opcode 1 (request)
    uint8_t a[28] = {0x00, 0x01, 0x08, 0x00, 6, 4, 0x00, 0x01};
    for (int i = 0; i < 6; i++) a[8 + i] = my_mac[i];       // sender MAC
    for (int i = 0; i < 4; i++) a[14 + i] = my_ip[i];       // sender IP
    for (int i = 0; i < 6; i++) a[18 + i] = 0;              // target MAC: unknown
    for (int i = 0; i < 4; i++) a[24 + i] = target_ip[i];   // target IP
    for (int i = 0; i < 28; i++)
        printf("%02x%s", a[i], (i == 7 || i == 17 || i == 27) ? "\n" : " ");
    printf("opcode %d: who has %d.%d.%d.%d? tell %d.%d.%d.%d\n", a[6] << 8 | a[7],
           a[24], a[25], a[26], a[27], a[14], a[15], a[16], a[17]);
    return 0;
}` },
    internals: [
      '**Build.** The 28-byte ARP payload for IPv4 over Ethernet: hardware type 1 (Ethernet), protocol type 0x0800 (IPv4), address lengths 6 and 4, the opcode, then sender MAC, sender IP, target MAC, target IP (8 + 2 × (6 + 4) = 28). With the 14-byte Ethernet header the frame is 42 bytes, so the network card pads it to the 60-byte minimum before adding the 4-byte FCS.',
      '**Learn.** A host that receives a request for its own address also learns the sender\'s mapping from it, so the reply never needs a second ARP in the other direction.',
      '**Trust.** ARP has no authentication: any host can claim any IP. That makes **gratuitous ARP** useful for IP failover, and also makes **ARP spoofing** possible. Switches defend against it with features such as dynamic ARP inspection.',
      '**Cache states (optional).** Linux neighbour entries move through states: INCOMPLETE (request sent), REACHABLE (confirmed recently), STALE (not confirmed lately; checked again when next used), DELAY and PROBE (re-checking with unicast requests), FAILED. The REACHABLE time is randomized around `base_reachable_time` (30 s by default, so roughly 15–45 s). While a request is outstanding, the kernel queues the packets waiting for the answer. An address that never answers ends with "Destination Host Unreachable".',
    ],
    experiments: [
      'Example 1: A (10.0.0.1/24) sends to 10.0.0.2. 10.0.0.2 is on A\'s subnet, so the next hop is 10.0.0.2 itself. A broadcasts "who has 10.0.0.2?", B replies "10.0.0.2 is at 02:00:00:00:00:0b", and A caches that and sends the IP packet to B\'s MAC.',
      'Example 2: A sends to 198.51.100.7, which is not on its subnet. The next hop is the gateway 10.0.0.254, so A asks "who has 10.0.0.254?". The finished frame has the router\'s MAC as Ethernet destination and 198.51.100.7 as IP destination.',
      'Example 3: change `a[7]` to 2 in the program and put a real MAC into bytes 18–23. The bytes now form an ARP **reply**: opcode 2, and the target fields name the host that asked.',
      'In the lab, send to 10.0.0.2 and step to the reply. Why does the switch send the reply out of only one port, while the request went out of three?',
    ],
    debug: {
      brief: 'A host with address 10.0.0.1 sends to 10.0.1.2 (a machine on another subnet, behind router 10.0.0.254). Its ARP requests go unanswered and the packet never leaves. Run the decision code.',
      code: String.raw`#include <stdio.h>
#include <stdint.h>

uint32_t my_ip = 0x0a000001;        // 10.0.0.1
uint32_t my_mask = 0xffff0000;      // 255.255.0.0, but the link is really a /24
uint32_t gateway = 0x0a0000fe;      // 10.0.0.254

void print_ip(uint32_t a) { printf("%u.%u.%u.%u", a >> 24, (a >> 16) & 255, (a >> 8) & 255, a & 255); }

void send_to(uint32_t dst) {
    uint32_t next_hop = ((dst & my_mask) == (my_ip & my_mask)) ? dst : gateway;
    printf("to "); print_ip(dst); printf(": ARP for "); print_ip(next_hop); printf("\n");
}

int main(void) {
    send_to(0x0a000002);            // 10.0.0.2, on the link
    send_to(0x0a000102);            // 10.0.1.2, on another subnet behind the router
    send_to(0xc6336407);            // 198.51.100.7, far away
    return 0;
}`,
      hint: 'Compute 10.0.1.2 AND my_mask and compare it with 10.0.0.1 AND my_mask.',
      rootCause: 'The configured mask is /16 (255.255.0.0) but the link is really a /24. With /16, 10.0.1.2 looks local, so the host ARPs for 10.0.1.2 itself. That machine is not on this link, so nobody answers. 198.51.100.7 still works because it is outside 10.0/16 too.',
      fix: 'Configure the correct prefix length (255.255.255.0). The host then sees 10.0.1.2 as remote and ARPs for the gateway 10.0.0.254. (Some routers answer such requests anyway with **proxy ARP**, which can hide this misconfiguration.)',
    },
    quiz: [
      { q: 'What is the destination MAC of an ARP request?', options: ['The target\'s MAC', 'ff:ff:ff:ff:ff:ff', '00:00:00:00:00:00', 'The router\'s MAC, always'], answer: 1, explain: 'The requester does not know the target\'s MAC yet, so it broadcasts. The target MAC field inside the ARP payload is all zeros.' },
      { q: 'Host A (10.0.0.1/24, gateway 10.0.0.254) sends a packet to 203.0.113.9. Whose MAC does it ARP for?', options: ['203.0.113.9', '10.0.0.254', '10.0.0.255', 'Nobody: remote hosts need no ARP'], answer: 1, explain: 'Only the next hop must be on the link; for a remote destination that is the gateway.' },
      { q: 'Which EtherType carries ARP?', options: ['0x0800', '0x0806', '0x86DD', '0x8100'], answer: 1, explain: 'ARP is carried directly in Ethernet with EtherType 0x0806, not inside IP.' },
      { q: 'Which opcode does an ARP reply carry?', options: ['0', '1', '2', '0x0806'], answer: 2, explain: 'RFC 826: opcode 1 is a request, 2 is a reply.' },
    ],
    practical: { task: 'How many bytes is the ARP payload (without the Ethernet header) for IPv4 over Ethernet?', accept: ['28', '28 bytes'], hint: '8 bytes of fixed fields, then two MAC + IP pairs.', explain: '8 + (6 + 4) × 2 = 28 bytes.' },
  }),

  L({
    id: 'm11-arp.2', title: 'Neighbor discovery',
    summary: 'IPv6 resolves addresses with ICMPv6 Neighbor Solicitation and Advertisement. The question goes to a solicited-node multicast group, not a broadcast.',
    prerequisites: ['m11-arp.1'],
    intro: [
      'IPv6 has the same problem as IPv4: the next hop\'s IPv6 address must become a MAC address. It does not use ARP. It uses **NDP**, Neighbor Discovery (RFC 4861), whose messages are ICMPv6 packets inside IPv6.',
      'The question is a **Neighbor Solicitation (NS)**, ICMPv6 type 135: "who has 2001:db8::10:2a3b:4c5d?". The owner answers with a **Neighbor Advertisement (NA)**, type 136, that carries its MAC address. The asker stores the answer in the same neighbour table ARP uses (`ip -6 neigh` shows it).',
      'IPv6 has no broadcast. It uses **multicast** instead: a group address that only hosts who joined the group receive. The solicitation goes to a **solicited-node multicast** address built from the target: `ff02::1:ff` followed by **the last 24 bits of the target address**. Only hosts whose addresses end in those 24 bits join that group, so almost nobody else has to look at the question.',
      'NDP does more than ARP. **Router Solicitation** (133) and **Router Advertisement** (134) let hosts find routers and the prefix to build their addresses from. **Redirect** (137) tells a host about a better first hop.',
    ],
    terms: [
      { term: 'NDP', meaning: 'IPv6 Neighbor Discovery (RFC 4861): ICMPv6 messages for address resolution, router discovery and redirects.' },
      { term: 'Neighbor Solicitation (NS)', meaning: 'ICMPv6 type 135: "who has this IPv6 address?" (also used to re-check a neighbour).' },
      { term: 'Neighbor Advertisement (NA)', meaning: 'ICMPv6 type 136: "this address is at this MAC".' },
      { term: 'Solicited-node multicast', meaning: 'ff02::1:ffXX:XXXX, where XX:XXXX is the last 24 bits of an IPv6 address. NS messages are sent there.' },
      { term: 'Multicast', meaning: 'Sending to a group address: only hosts that joined the group receive it, unlike a broadcast, which reaches every host.' },
    ],
    program: { note: 'The two target addresses differ except in their last 24 bits (3b 4c 5d), so they share one solicited-node group and one Ethernet multicast MAC. The group is ff02::1:ff followed by those 3 bytes; the MAC is 33:33 followed by the last 4 bytes of the group address.', code: String.raw`#include <stdio.h>
#include <stdint.h>

// ff02::1:ffXX:XXXX - the solicited-node multicast group of an IPv6 address
void show(const uint8_t *a) {
    printf("target ...%02x%02x:%02x%02x -> group ff02::1:ff%02x:%02x%02x", a[12], a[13], a[14],
           a[15], a[13], a[14], a[15]);
    printf("  MAC 33:33:ff:%02x:%02x:%02x\n", a[13], a[14], a[15]);
}

int main(void) {
    // 2001:db8::10:2a3b:4c5d and 2001:db8::99:7f3b:4c5d (same last 24 bits)
    uint8_t x[16] = {0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 0, 0, 0, 0, 0x10, 0x2a, 0x3b, 0x4c, 0x5d};
    uint8_t y[16] = {0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 0, 0, 0, 0, 0x99, 0x7f, 0x3b, 0x4c, 0x5d};
    show(x);
    show(y);
    int ns = 135, na = 136;                       // ICMPv6 types (RFC 4861)
    printf("question: Neighbor Solicitation, type %d\n", ns);
    printf("answer:   Neighbor Advertisement, type %d\n", na);
    return 0;
}` },
    internals: [
      '**Address.** An NS for 2001:db8::10:2a3b:4c5d is an IPv6 packet to ff02::1:ff3b:4c5d (RFC 4291 defines the ff02::1:ff00:0/104 prefix). On Ethernet, an IPv6 multicast address maps to the MAC 33:33 followed by its last 32 bits (RFC 2464), here 33:33:ff:3b:4c:5d. The network card is told to accept that MAC, so other hosts\' cards drop the frame without bothering their CPU.',
      '**Answer.** The NS carries the asker\'s MAC in a Source Link-Layer Address option, so the target learns it from the question, as in ARP. The NA carries a Target Link-Layer Address option and three flags: R (sender is a router), S (this answers a solicitation) and O (override an existing cache entry). An unsolicited NA plays the role of gratuitous ARP.',
      '**Guard.** NDP messages are sent with IPv6 hop limit 255, and receivers drop any that arrive with less. A router decrements the hop limit, so a packet with 255 must come from the same link: this blocks spoofed NDP from other networks.',
      '**Check for duplicates.** Before using a new address, a host sends an NS for it from the unspecified address :: (Duplicate Address Detection, RFC 4862). An answer means someone already has it.',
    ],
    experiments: [
      'Example 1: target 2001:db8::10:2a3b:4c5d. Its last 24 bits are 3b 4c 5d, so the NS goes to ff02::1:ff3b:4c5d and, on Ethernet, to MAC 33:33:ff:3b:4c:5d.',
      'Example 2: target fe80::1. Its last 24 bits are 00 00 01, so the group is ff02::1:ff00:1 (leading zeros dropped). Every address that ends in the same 24 bits, such as 2001:db8::1, shares that group.',
      'Example 3: host 2001:db8::99:7f3b:4c5d also joins ff02::1:ff3b:4c5d, so it receives the NS for ...10:2a3b:4c5d too. It reads the target field, sees it is not its own address, and ignores the message. A shared group costs a little work, not a wrong answer.',
    ],
    debug: {
      brief: 'The program should send the Neighbor Solicitation for 2001:db8::10:2a3b:4c5d to ff02::1:ff3b:4c5d, but it prints ff02::1:ff2a:3b4c. The target never sees the question.',
      code: String.raw`#include <stdio.h>
#include <stdint.h>

int main(void) {
    // target 2001:db8::10:2a3b:4c5d
    uint8_t a[16] = {0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 0, 0, 0, 0, 0x10, 0x2a, 0x3b, 0x4c, 0x5d};
    uint8_t g[16] = {0xff, 0x02, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x01, 0xff, 0, 0, 0};
    for (int i = 0; i < 3; i++) g[13 + i] = a[12 + i];    // copy the low 24 bits
    printf("send the solicitation to ff02::1:ff%02x:%02x%02x\n", g[13], g[14], g[15]);
    return 0;
}`,
      hint: 'A 16-byte address has bytes 0 to 15. Which three are the last 24 bits?',
      rootCause: 'The loop copies a[12], a[13], a[14]: bytes 12 to 14, which is off by one. The last 24 bits are bytes 13, 14 and 15. The solicitation goes to a group the target never joined, so it never answers.',
      fix: 'Copy a[13 + i]: g[13 + i] = a[13 + i];',
    },
    quiz: [
      { q: 'Which ICMPv6 type is a Neighbor Solicitation?', options: ['133', '134', '135', '136'], answer: 2, explain: '133 = Router Solicitation, 134 = Router Advertisement, 135 = Neighbor Solicitation, 136 = Neighbor Advertisement (RFC 4861).' },
      { q: 'What is the solicited-node multicast address of 2001:db8::abcd:1234:5678?', options: ['ff02::1:ff34:5678', 'ff02::1:ffcd:1234', 'ff02::1', 'ff02::1:ff12:3456'], answer: 0, explain: 'ff02::1:ff followed by the last 24 bits: 34 56 78, written ff34:5678.' },
      { q: 'Why does NDP use a solicited-node multicast group instead of sending to all hosts?', options: ['IPv6 has no broadcast, and only hosts ending in the same 24 bits need to look at the question', 'Multicast is encrypted', 'Routers forward multicast to other networks', 'Because ICMPv6 cannot be broadcast but UDP can'], answer: 0, explain: 'IPv6 has no broadcast address. The group selects the few hosts that could own the target.' },
      { q: 'An NDP message arrives with hop limit 254. What does the receiver do?', options: ['Drops it: NDP must arrive with hop limit 255', 'Accepts it', 'Answers with an ICMPv6 error', 'Forwards it to the router'], answer: 0, explain: 'RFC 4861 requires hop limit 255. A lower value means a router forwarded it, so it did not come from the link.' },
    ],
    practical: { task: 'Type the Ethernet destination MAC of a Neighbor Solicitation sent to ff02::1:ff3b:4c5d (colon-separated, lower case).', accept: ['33:33:ff:3b:4c:5d'], hint: '33:33 followed by the last 32 bits of the multicast address.', explain: 'The last 32 bits of ff02::1:ff3b:4c5d are ff 3b 4c 5d, so the MAC is 33:33:ff:3b:4c:5d (RFC 2464).' },
  }),
];
