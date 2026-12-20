import { Lesson } from '../lib/lesson-types';

// Module 11: networking fundamentals and C socket programming.
// Example addresses come from the documentation ranges (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24,
// 2001:db8::/32, AS 64496–64511) or private ranges, and locally administered MACs (02:…).
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 11, status: 'ready' });

export const module11: Lesson[] = [
  /* ------------------------------------------------------------------ 1 */
  L({
    id: 'm11-layers', title: 'The OSI and TCP/IP models: layers and encapsulation', level: 'beginner',
    summary: 'Why networking is split into layers, what each layer adds, and how headers are wrapped around data on the way out and removed on the way in.',
    prerequisites: ['m1-ethertype'],
    intro: [
      'Sending a message from one program to another program on a different computer involves many separate problems: turning bits into signals on a cable, getting a frame to the next box on the same cable, finding a path across many networks, delivering the bytes to the right program, and making sure nothing is lost. Networking splits these problems into **layers**. Each layer solves one problem and relies on the layer below it for everything else.',
      'The **OSI model** names seven layers: 1 Physical (signals), 2 Data link (frames on one link, MAC addresses), 3 Network (packets across networks, IP addresses), 4 Transport (connections between programs, ports), 5 Session, 6 Presentation, 7 Application. The Internet actually runs on the simpler **TCP/IP model**: link, internet (IP), transport (TCP/UDP), application. Sessions and data formats (OSI 5 and 6) are handled inside the application. Engineers still use the OSI numbers as names: a "layer-2 switch" forwards by MAC address, a "layer-3 switch" routes by IP address.',
      'The key mechanism is **encapsulation**. When a program calls `send()` with 5 bytes, the transport layer puts a header in front (UDP: 8 bytes, with the port numbers). The network layer puts an IPv4 header in front of that (20 bytes, with the IP addresses). The link layer puts an Ethernet header in front (14 bytes, with MAC addresses) and the network card appends a 4-byte checksum. Each layer treats everything it was given as opaque **payload**.',
      'The receiver does the reverse, **decapsulation**: each layer checks its own header, removes it, and uses one field to pick the next layer up. Ethernet\'s **EtherType** (0x0800 = IPv4) selects IP, IP\'s **protocol** field (17 = UDP) selects UDP, and UDP\'s **destination port** selects the socket and therefore the program. One header, one job, one "what comes next" field: this pattern repeats in every protocol in this module.',
      'The names of the units change with the layer: the application has a **message**, TCP produces a **segment** (UDP a **datagram**), IP a **packet**, Ethernet a **frame**, and the physical layer sends **bits**. The lab follows one message down the sender\'s stack, across the wire and up the receiver\'s stack.',
    ],
    terms: [
      { term: 'Layer', meaning: 'One part of the network stack that solves one problem and offers a service to the layer above.' },
      { term: 'OSI model', meaning: 'A 7-layer reference model (physical, data link, network, transport, session, presentation, application).' },
      { term: 'TCP/IP model', meaning: 'The 4-layer model the Internet uses: link, internet, transport, application.' },
      { term: 'Header', meaning: 'Control information a layer puts in front of the data it carries (addresses, lengths, type fields).' },
      { term: 'Payload', meaning: 'The data a layer carries for the layer above; it does not interpret it.' },
      { term: 'Encapsulation / decapsulation', meaning: 'Adding a header on the way down the stack / checking and removing it on the way up.' },
      { term: 'Frame, packet, segment, datagram', meaning: 'The data unit at layer 2 (frame), layer 3 (packet), layer 4 TCP (segment) and UDP (datagram).' },
      { term: 'Headroom', meaning: 'Free space reserved in front of the data in a buffer so headers can be prepended without copying.' },
      { term: 'Protocol', meaning: 'An agreed format and set of rules two sides follow, for example IPv4 or TCP.' },
    ],
    lab: { id: 'm11-encap', props: { mode: 'tcpip' }, caption: 'Choose the data size and UDP or TCP, then step. The stack of boxes is the unit at each layer: watch each layer add its header on the sender and remove it on the receiver, and see the padding appear for tiny frames.' },
    program: { note: 'A buffer with headroom: the data is placed at the end and each push() writes a header just in front of it, the way network stacks build packets without copying the payload. Then the receiver pulls the headers off again, reading each "next protocol" field. (The checksum fields are left at 0 here; see the Checksums lesson.)', code: `#include <stdio.h>
#include <stdint.h>

#define BUF 64

uint8_t buf[BUF];
int head;                 // index of the first byte of the current unit
int tail;                 // index one past its last byte

// Encapsulation = prepend a header in front of what is already there.
void push(const uint8_t *hdr, int n, const char *layer) {
    head = head - n;
    for (int i = 0; i < n; i++) {
        buf[head + i] = hdr[i];
    }
    printf("%-9s adds %2d bytes -> unit is %2d bytes (head at %d)\\n", layer, n, tail - head, head);
}

// Decapsulation = move head forward past a header.
void pull(int n, const char *layer) {
    head = head + n;
    printf("%-9s strips %2d bytes -> %2d bytes left\\n", layer, n, tail - head);
}

int main(void) {
    // application data at the end of the buffer, leaving room (headroom) in front
    const char *msg = "hello";
    head = BUF - 5;
    tail = BUF;
    for (int i = 0; i < 5; i++) {
        buf[head + i] = (uint8_t)msg[i];
    }
    printf("app data  %d bytes\\n", tail - head);

    uint8_t udp[8] = {0xc3, 0x50, 0x27, 0x0f, 0x00, 0x0d, 0x00, 0x00};
    uint8_t ip[20] = {0x45, 0, 0, 33, 0x1c, 0x46, 0x40, 0, 64, 17, 0, 0,
                      192, 0, 2, 1, 198, 51, 100, 7};
    uint8_t eth[14] = {2, 0, 0, 0, 0, 2, 2, 0, 0, 0, 0, 1, 0x08, 0x00};
    push(udp, 8, "UDP");
    push(ip, 20, "IPv4");
    push(eth, 14, "Ethernet");

    printf("frame:");
    for (int i = head; i < tail; i++) {
        printf(" %02x", buf[i]);
    }
    printf("\\n");

    // the receiver reads each header's "next protocol" field, then strips it
    int type = buf[head + 12] << 8 | buf[head + 13];
    pull(14, "Ethernet");
    printf("  EtherType 0x%04x says: IPv4 comes next\\n", type);
    int proto = buf[head + 9];
    pull(20, "IPv4");
    printf("  protocol %d says: UDP comes next\\n", proto);
    int port = buf[head + 2] << 8 | buf[head + 3];
    pull(8, "UDP");
    printf("  port %d selects the socket; data: %c%c%c%c%c\\n", port,
           buf[head], buf[head + 1], buf[head + 2], buf[head + 3], buf[head + 4]);
    return 0;
}
` },
    internals: [
      'Layering is a contract, not a law of nature. Each layer only needs to understand its own header and the "next protocol" field. That is why IP runs over Ethernet, Wi-Fi or a VPN tunnel unchanged, and why a new transport protocol (such as QUIC, which runs over UDP) can be deployed without changing routers.',
      'Linux builds outgoing packets exactly like the program: the socket layer allocates a buffer (an `sk_buff`) with headroom for the largest expected headers, copies the data in, and each layer calls `skb_push()` to move the start pointer back and write its header. On receive, `skb_pull()` moves the start pointer forward past each header. The bytes of the payload are never moved.',
      'Routers and switches only look as deep as their layer needs. A layer-2 switch reads the Ethernet header; a router reads the IP header, decrements TTL and builds a **new** Ethernet header for the next link, but leaves the TCP/UDP header and data alone. The MAC addresses therefore change at every hop, while the IP addresses normally stay the same end to end (NAT is the common exception).',
      'Overhead matters for small messages. A 5-byte UDP message becomes a 33-byte IP packet and is padded to the minimum Ethernet frame of 64 bytes; on the wire it also costs an 8-byte preamble and a 12-byte idle gap, 84 byte times for 5 bytes of data. With full-size 1460-byte TCP segments, the same overheads cost less than 5%.',
      'The model has rough edges. TLS encryption sits between TCP and the application; ARP is used by IP but carried directly in Ethernet frames; tunnels such as VXLAN put a whole Ethernet frame inside UDP, so "layer 2" appears twice in one packet. Use the layers as a map, not as a strict rulebook.',
    ],
    experiments: [
      'In the lab, set the data size to 5 bytes with UDP and step to the data-link layer. How much padding is added, and why? Then try 17 and 18 bytes: which is the smallest size that needs no padding?',
      'Set 1460 bytes with TCP. How big is the IP packet and the frame? Then try 1461 bytes and read the warning.',
      'In the program, change BUF to 40. Where would the Ethernet header have to start, and why must a real stack reserve enough headroom before it builds a packet?',
      'Change the EtherType bytes in eth[] to 0x86, 0xdd. The receiver now reads "IPv6 comes next", although the header after it is IPv4: layers trust the type field they are given.',
    ],
    debug: {
      brief: 'This push() is meant to put an 8-byte UDP header in front of "hello". The result is 13 bytes, but it starts with eight zeros and "hello" has gone. Step through push().',
      code: `#include <stdio.h>
#include <stdint.h>

uint8_t buf[32];
int head = 27, tail = 32;            // "hello" sits in buf[27..31]

void push(const uint8_t *hdr, int n) {
    for (int i = 0; i < n; i++) {
        buf[head + i] = hdr[i];      // copy the header in...
    }
    head = head - n;                 // ...then make room for it
}

int main(void) {
    const char *msg = "hello";
    for (int i = 0; i < 5; i++) buf[head + i] = (uint8_t)msg[i];
    uint8_t udp[8] = {0xc3, 0x50, 0x27, 0x0f, 0x00, 0x0d, 0x00, 0x00};
    push(udp, 8);
    printf("unit: %d bytes:", tail - head);
    for (int i = head; i < tail; i++) printf(" %02x", buf[i]);
    printf("\\n");
    return 0;
}
`,
      hint: 'Where does the first header byte land, relative to the first byte of "hello"?',
      rootCause: 'The header is copied to buf[head] before head is moved, so it overwrites the payload that starts at buf[head]. Then head moves back over 8 bytes that were never written (zeros). The program prints 00 × 8, then the UDP header bytes c3 50 27 0f 00, which replaced "hello".',
      fix: 'Move head first, then copy: `head = head - n; for (...) buf[head + i] = hdr[i];`. This is the order skb_push() uses: it returns the new, earlier start pointer and the caller writes the header there.',
    },
    quiz: [
      { q: 'A host sends a UDP datagram to a server three routers away. Which header fields are normally rewritten at every hop?', options: ['The UDP ports', 'The source and destination IP addresses', 'The Ethernet MAC addresses (and the IP TTL and checksum)', 'Nothing: the packet is forwarded unchanged'], answer: 2, explain: 'Each router decapsulates the frame, decrements TTL (so the IP checksum changes) and builds a new Ethernet header for the next link. IP addresses stay the same unless NAT is involved; ports are never looked at by a plain router.' },
      { q: 'On the receiver, which field tells the IPv4 layer to hand the payload to UDP?', options: ['The EtherType', 'The IPv4 protocol field (17)', 'The UDP destination port', 'The TTL'], answer: 1, explain: 'EtherType 0x0800 selects IPv4; inside IPv4, protocol 17 selects UDP (6 = TCP, 1 = ICMP); the UDP port then selects the socket.' },
      { q: 'An application sends 100 bytes over TCP/IPv4/Ethernet with no options. How big is the Ethernet frame, including the FCS?', options: ['100', '140', '154', '158'], answer: 3, explain: '100 + 20 (TCP) + 20 (IPv4) = 140-byte IP packet; + 14 (Ethernet header) + 4 (FCS) = 158 bytes. It is above the 64-byte minimum, so there is no padding.' },
      { q: 'Which OSI layers have no separate layer in the TCP/IP model?', options: ['Physical and data link', 'Session and presentation', 'Network and transport', 'Transport and application'], answer: 1, explain: 'In TCP/IP, sessions and data representation are the application\'s job (for example HTTP, TLS, JSON). The link layer covers OSI 1 and 2.' },
    ],
    practical: { task: 'A UDP datagram carries 20 bytes of data over IPv4 and Ethernet. How many bytes is the IP packet (IP header + UDP header + data)?', accept: ['48', '48 bytes'], hint: 'UDP header 8, IPv4 header 20.', explain: '20 + 8 + 20 = 48 bytes. The Ethernet frame is 14 + 48 + 4 = 66 bytes, no padding needed.' },
    revisitedIn: ['m11-vxlan-sflow'],
  }),

  /* ------------------------------------------------------------------ 2 */
  L({
    id: 'm11-ethernet', title: 'Ethernet frames, MAC addresses and EtherType', level: 'beginner',
    summary: 'The layer-2 frame: 48-bit MAC addresses, unicast/multicast/broadcast, the EtherType field, size limits and the CRC.',
    prerequisites: ['m11-layers', 'm1-ethertype', 'm1-bitmask'],
    intro: [
      '**Ethernet** moves frames between devices on the same link: computers, switches and routers connected by cables (or bridged Wi-Fi). Every network interface has a **MAC address** (media access control address), 48 bits written as six hex bytes, for example `02:00:00:00:00:0a`. A frame starts with the **destination MAC**, then the **source MAC**, then a 2-byte **EtherType**, then the payload, and ends with a 4-byte **FCS** (frame check sequence).',
      'Two bits of the first byte have meaning. Bit 0 (value 0x01) set means a **group** address: the frame is **multicast**, for every interface that joined that group. The all-ones address `ff:ff:ff:ff:ff:ff` is **broadcast**: every device on the link accepts it. Bit 1 (value 0x02) set means **locally administered**: the address was assigned by software (virtual machines and containers use these) instead of being burnt in by the manufacturer, whose first three bytes are the vendor\'s **OUI** (organizationally unique identifier).',
      'The **EtherType** says what the payload is: 0x0800 IPv4, 0x0806 ARP, 0x86DD IPv6, 0x8100 a VLAN tag. It is stored **big-endian** (network byte order), so the value is `(b[12] << 8) | b[13]`. Values of 1500 and below are not types at all: in old IEEE 802.3 frames that field is a **length**. Every type value is at least 0x0600 (1536), so a receiver can tell the two apart.',
      'Sizes are fixed by the standard. The payload is 46 to 1500 bytes (1500 is the usual **MTU**, maximum transmission unit); shorter payloads are padded with zeros. With the 14-byte header and 4-byte FCS a frame is 64 to 1518 bytes (1522 with a VLAN tag). On the wire, every frame is preceded by a 7-byte **preamble** and a 1-byte start delimiter and followed by a gap of at least 12 byte times.',
      'The lab is the Module 1 EtherType decoder: paste the bytes of a frame and decode it field by field. The program classifies MAC addresses with the two bits above and reads the EtherType the portable way.',
    ],
    terms: [
      { term: 'MAC address', meaning: 'A 48-bit layer-2 address of a network interface, written as six hex bytes.' },
      { term: 'Unicast / multicast / broadcast', meaning: 'Sent to one interface / to every member of a group (bit 0 of byte 0 set) / to every interface on the link (all ones).' },
      { term: 'OUI', meaning: 'The first 3 bytes of a universally administered MAC, assigned to a vendor by the IEEE.' },
      { term: 'Locally administered', meaning: 'A MAC assigned by software; bit 1 of the first byte is 1.' },
      { term: 'EtherType', meaning: 'The 16-bit field after the MAC addresses that names the payload protocol (≥ 0x0600).' },
      { term: 'FCS', meaning: 'Frame check sequence: a CRC-32 over the frame, appended and checked by the network card.' },
      { term: 'MTU', meaning: 'Maximum transmission unit: the largest payload a link carries, 1500 bytes on standard Ethernet.' },
      { term: 'Preamble / SFD', meaning: 'A 7-byte alternating bit pattern plus a 1-byte start frame delimiter sent before each frame so the receiver can synchronize.' },
    ],
    lab: { id: 'ethertype', caption: 'Pick a preset or paste frame bytes, then step through the header. Change byte 0 of the destination MAC to 01 or ff and see the address type change; change bytes 12–13 to 86 dd or 08 06.' },
    program: { note: 'Bit tests on the first MAC byte decide unicast/multicast and universal/local. 01:00:5e:00:00:fb is the multicast MAC that IPv4 group 224.0.0.251 (mDNS) maps to; the other addresses are examples.', code: `#include <stdio.h>
#include <stdint.h>

void print_mac(const uint8_t *m) {
    printf("%02x:%02x:%02x:%02x:%02x:%02x", m[0], m[1], m[2], m[3], m[4], m[5]);
}

// Bit 0 of the first byte: group (multicast) address. Bit 1: locally administered.
void classify(const uint8_t *m) {
    int all_ff = 1;
    for (int i = 0; i < 6; i++) {
        if (m[i] != 0xff) all_ff = 0;
    }
    print_mac(m);
    if (all_ff) {
        printf("  broadcast\\n");
        return;
    }
    printf("  %s", (m[0] & 0x01) ? "multicast" : "unicast");
    printf(", %s\\n", (m[0] & 0x02) ? "locally administered" : "universally administered (OUI)");
}

int main(void) {
    // the first 14 bytes of an example frame: dst MAC, src MAC, EtherType
    uint8_t frame[14] = {0x01, 0x00, 0x5e, 0x00, 0x00, 0xfb,
                         0x00, 0x1b, 0x21, 0x3a, 0x4f, 0x10,
                         0x08, 0x00};
    printf("dst: "); classify(frame);
    printf("src: "); classify(frame + 6);
    uint8_t bcast[6] = {0xff, 0xff, 0xff, 0xff, 0xff, 0xff};
    uint8_t local[6] = {0x02, 0x42, 0xac, 0x11, 0x00, 0x02};
    printf("     "); classify(bcast);
    printf("     "); classify(local);

    int type = frame[12] << 8 | frame[13];      // big-endian: high byte first
    printf("EtherType 0x%04x: ", type);
    if (type == 0x0800) printf("IPv4\\n");
    else if (type == 0x0806) printf("ARP\\n");
    else if (type == 0x86dd) printf("IPv6\\n");
    else if (type == 0x8100) printf("802.1Q VLAN tag\\n");
    else if (type < 0x0600) printf("a length (802.3 frame), not a type\\n");
    else printf("other\\n");
    return 0;
}
` },
    internals: [
      'The network card does the cheap filtering in hardware: it accepts frames whose destination is its own MAC, broadcast, or a multicast group it was told to join, and drops the rest before the CPU sees them. **Promiscuous mode** turns this filter off; packet capture tools use it.',
      'The FCS is a CRC-32 computed by the sending card over destination MAC through the end of the payload, and checked by the receiving card. A frame with a bad FCS is dropped and only counted (`ip -s link` shows it under RX errors); the operating system normally never sees the FCS at all. CRC-32 detects all burst errors up to 32 bits long, far stronger than the 16-bit Internet checksum used by IP.',
      'Why a minimum frame size? Classic shared Ethernet used CSMA/CD: a sender had to still be transmitting when a collision from the far end of a maximum-length cable came back, which took 512 bit times = 64 bytes. Full-duplex switched Ethernet has no collisions, but the minimum stayed for compatibility.',
      '**Jumbo frames** (MTUs up to about 9000 bytes) are common in data centres and must be configured on every device along the path; they are not part of the original standard. Inside a switch ASIC the parser reads exactly these fields at line rate to choose a forwarding table (Module 15).',
      'In C, never read the EtherType by casting the buffer to `uint16_t *`: on a little-endian CPU the bytes come out swapped, the pointer may be misaligned, and the cast breaks C\'s effective-type rules. Build the value from bytes, or `memcpy` into a `uint16_t` and call `ntohs()` (lesson m11-byteorder).',
    ],
    experiments: [
      'In the program, change the source MAC to start with 0x03. What two properties does it now have, and why should a real interface never use such a source address?',
      'Add a check for EtherType 0x88cc (LLDP, used by switches to announce themselves) to the program.',
      'In the lab, enter a frame whose bytes 12–13 are 05 dc (1500). What does the decoder say, and why is that not an EtherType?',
      'Compute the smallest IPv4/UDP payload that needs no Ethernet padding: 46 − 20 − 8 = ? Check it with the encapsulation lab of the previous lesson.',
    ],
    debug: {
      brief: 'A tiny frame classifier drops every ARP frame as "unknown EtherType 0x0608". The bytes on the wire are 08 06. Find the bug.',
      code: `#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint8_t frame[14] = {0x02, 0, 0, 0, 0, 0x02, 0x02, 0, 0, 0, 0, 0x01, 0x08, 0x06};
    int type = frame[12] | frame[13] << 8;
    if (type == 0x0806) printf("ARP\\n");
    else printf("unknown EtherType 0x%04x: dropped\\n", type);
    return 0;
}
`,
      hint: 'Which byte of the EtherType is the most significant one on the wire?',
      rootCause: 'Network byte order is big-endian: byte 12 is the high byte. The code shifts byte 13 up instead and builds 0x0608, the little-endian interpretation, so no EtherType ever matches.',
      fix: 'Use `frame[12] << 8 | frame[13]`. This works on every CPU, whatever its own endianness.',
    },
    quiz: [
      { q: 'What kind of address is 33:33:00:00:00:01?', options: ['Unicast, universally administered', 'Multicast (bit 0 of 0x33 is 1)', 'Broadcast', 'Invalid'], answer: 1, explain: '0x33 = 0011 0011: bit 0 is 1, so it is a group address. 33:33:… is the prefix IPv6 multicast maps to on Ethernet.' },
      { q: 'Bytes 12–13 of a frame are 0x00 0x2e. What does that field mean?', options: ['EtherType 0x002e', 'A length of 46 bytes (802.3 frame)', 'A VLAN tag', 'IPv6'], answer: 1, explain: 'Values ≤ 1500 are lengths, not types. 0x002e = 46.' },
      { q: 'What is the largest untagged Ethernet frame on a standard 1500-byte MTU link, counting header and FCS?', options: ['1500', '1514', '1518', '1522'], answer: 2, explain: '14 + 1500 + 4 = 1518. With an 802.1Q tag: 1522. (Capture tools usually show 1514, because the card strips the FCS.)' },
      { q: 'A frame arrives with a corrupted FCS. What normally happens?', options: ['The OS asks the sender to retransmit', 'The NIC drops it and increments an error counter', 'IP repairs it using its own checksum', 'The switch corrects it'], answer: 1, explain: 'Ethernet has no retransmission. A bad frame is just dropped; TCP will notice the missing data later and resend it.' },
    ],
    practical: { task: 'Is 02:42:ac:11:00:02 locally administered? Answer yes or no.', accept: ['yes', 'y'], hint: 'Look at bit 1 (value 0x02) of the first byte.', explain: '0x02 has bit 1 set, so it is locally administered (and bit 0 is clear, so unicast). Docker, for example, assigns such addresses to containers.' },
    revisitedIn: ['m11-vlan', 'm11-l2switch'],
  }),

  /* ------------------------------------------------------------------ 3 */
  L({
    id: 'm11-ip', title: 'IPv4, IPv6 and subnet masks', level: 'beginner',
    summary: 'IP addresses, prefixes and masks, how a host decides "local or via the router", and what changes in IPv6.',
    prerequisites: ['m11-layers', 'm3-bitwise'],
    intro: [
      'An **IPv4 address** is a 32-bit number, written as four decimal bytes: 192.168.10.77 is 0xC0A80A4D. Unlike a MAC address it is **hierarchical**: the first part says which network, the rest which host on that network. Where the split happens is given by the **prefix length**, written after a slash: in 192.168.10.77/26 the first 26 bits are the **network part** and the last 6 bits the **host part**.',
      'The same split as a 32-bit value is the **subnet mask**: 26 one-bits followed by 6 zero-bits, 255.255.255.192. Bitwise AND with the mask gives the **network address** (192.168.10.64); setting all host bits gives the **broadcast address** (192.168.10.127). Addresses in between are usable by hosts: 2⁶ − 2 = 62 of them.',
      'Every host uses this to decide where to send a packet. If `(destination & mask) == (my_address & mask)`, the destination is on the same link and the host sends the frame straight to it. Otherwise it sends the frame to its **default gateway** (a router), which forwards it onward. A wrong mask makes a host try to reach a remote machine directly, or send local traffic to the router.',
      'Some ranges are special: 10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16 are **private** (used inside homes and companies, not routed on the Internet); 127.0.0.0/8 is **loopback** (this machine); 192.0.2.0/24, 198.51.100.0/24 and 203.0.113.0/24 are for **documentation**, which is why this module uses them in examples.',
      '**IPv6** exists because 2³² ≈ 4.3 billion IPv4 addresses ran out. An IPv6 address is 128 bits, written as eight groups of four hex digits with `::` replacing one run of zero groups: `2001:db8:0:1::25`. Subnets are almost always **/64**: the first 64 bits name the network, the last 64 the interface. The IPv6 header is a fixed 40 bytes with no header checksum and no broadcast (multicast replaces it).',
    ],
    terms: [
      { term: 'IPv4 address', meaning: 'A 32-bit layer-3 address, written as four decimal bytes (dotted quad).' },
      { term: 'Prefix length (/n)', meaning: 'How many leading bits of the address are the network part.' },
      { term: 'Subnet mask', meaning: 'The prefix as a 32-bit value: n one-bits then zero-bits, e.g. /24 = 255.255.255.0.' },
      { term: 'Network / broadcast address', meaning: 'The address with all host bits 0 / all host bits 1. Neither is given to a host (except on /31 and /32).' },
      { term: 'CIDR', meaning: 'Classless inter-domain routing: any prefix length, written address/length.' },
      { term: 'Default gateway', meaning: 'The router a host sends packets to when the destination is not on its own subnet.' },
      { term: 'Private address', meaning: 'An address from 10/8, 172.16/12 or 192.168/16, used inside organizations and not routed on the Internet.' },
      { term: 'IPv6', meaning: 'Internet Protocol version 6: 128-bit addresses, 40-byte fixed header, no header checksum.' },
      { term: 'TTL / hop limit', meaning: 'A counter each router decrements; at 0 the packet is dropped. Prevents loops from living forever.' },
    ],
    lab: { id: 'm11-route', props: { mode: 'subnet' }, caption: 'Type an address/prefix or pick an example and step: the mask, network address, wildcard and broadcast are each one bitwise operation. Try /31 and /32 at the end.' },
    program: { note: 'The subnet calculation with uint32_t and the bitwise operators, then a "same subnet?" test, then a /64 comparison of two IPv6 addresses kept as 16-byte arrays.', code: `#include <stdio.h>
#include <stdint.h>

uint32_t ip4(int a, int b, int c, int d) {
    return (uint32_t)a << 24 | (uint32_t)b << 16 | (uint32_t)c << 8 | (uint32_t)d;
}

void print_ip(const char *label, uint32_t a) {
    printf("%-10s %u.%u.%u.%u\\n", label, a >> 24, (a >> 16) & 255, (a >> 8) & 255, a & 255);
}

uint32_t make_mask(int len) {
    if (len == 0) return 0;                 // shifting a 32-bit value by 32 is undefined
    return 0xFFFFFFFFu << (32 - len);
}

int main(void) {
    uint32_t addr = ip4(192, 168, 10, 77);
    int len = 26;
    uint32_t mask = make_mask(len);
    uint32_t net = addr & mask;             // keep the network bits
    uint32_t bcast = net | ~mask;           // set all host bits
    print_ip("address", addr);
    print_ip("mask", mask);
    print_ip("network", net);
    print_ip("broadcast", bcast);
    print_ip("first host", net + 1);
    print_ip("last host", bcast - 1);
    printf("usable hosts: %u\\n", (1u << (32 - len)) - 2);

    // Same subnet? Compare the network parts.
    uint32_t other = ip4(192, 168, 10, 130);
    printf("192.168.10.130 is %s\\n", (other & mask) == net ? "on the same subnet" : "on another subnet: send it to the router");

    // IPv6: 128 bits, too wide for one integer, so keep it as 16 bytes.
    // 2001:db8:0:1::25/64 and 2001:db8:0:2::7/64 (documentation prefix 2001:db8::/32)
    uint8_t a6[16] = {0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0x25};
    uint8_t b6[16] = {0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0x07};
    int same = 1;
    for (int i = 0; i < 8; i++) {           // a /64 prefix is exactly the first 8 bytes
        if (a6[i] != b6[i]) same = 0;
    }
    printf("IPv6 /64 prefixes %s\\n", same ? "match" : "differ");
    return 0;
}
` },
    internals: [
      'The IPv4 header is at least 20 bytes: version and header length (IHL, in 32-bit words), DSCP/ECN (priority), total length, identification + flags + fragment offset (for fragmentation), **TTL**, **protocol**, header checksum, source and destination address, then optional options. The packet builder lab in lesson m11-l4 lets you edit every field.',
      'If a packet is bigger than the next link\'s MTU, an IPv4 router may **fragment** it (split it into pieces the destination reassembles using the identification field) unless the DF ("don\'t fragment") bit is set; then it drops the packet and returns an ICMP "fragmentation needed" message. Modern hosts set DF and discover the path MTU instead. IPv6 routers never fragment.',
      'Linux stores IPv4 addresses in `struct in_addr` as a 32-bit value **in network byte order**, so 192.168.10.77 is the bytes c0 a8 0a 4d in memory, whatever the CPU. `inet_pton()` converts text to that form and `inet_ntop()` back. This program keeps addresses in host order instead so that it can use the shift and AND operators directly; that is fine as long as you convert at the boundary.',
      '`0xFFFFFFFFu << (32 - len)` is undefined for len = 0: C17 6.5.7 says shifting by the width of the type or more is undefined behaviour. That is why make_mask() treats /0 separately. A /31 (RFC 3021) has two usable addresses and no broadcast, used on point-to-point router links; a /32 names exactly one host.',
      'IPv6 hosts usually configure themselves: a router announces the /64 prefix (Router Advertisement), and the host picks the last 64 bits itself (SLAAC), often randomly for privacy. `fe80::/10` link-local addresses exist on every IPv6 interface and are used by neighbor discovery and routing protocols.',
    ],
    experiments: [
      'In the lab, enter 10.20.30.40/8, then /16, then /24. Which address bits move from the host part to the network part each time?',
      'In the program, change len to 30 and predict the number of usable hosts before running (2² − 2 = 2).',
      'Change `other` to 192.168.10.100. Is it on the same subnet now? What is the largest last byte that is still on the /26?',
      'Change b6[7] to 1 so both IPv6 addresses share the 2001:db8:0:1::/64 prefix.',
    ],
    debug: {
      brief: 'This mask function works for /24 and /8 but returns 255.255.255.255 for the default route /0, which should be 0.0.0.0 (that is what gcc 13.3 -O0 on x86-64 Ubuntu 24.04 and gcc 12.2 in the sandbox both printed).',
      code: `#include <stdio.h>
#include <stdint.h>

// mask for a prefix length: len one-bits followed by zero-bits
uint32_t make_mask(int len) {
    return 0xFFFFFFFFu << (32 - len);
}

void print_ip(const char *label, uint32_t a) {
    printf("%s %u.%u.%u.%u\\n", label, a >> 24, (a >> 16) & 255, (a >> 8) & 255, a & 255);
}

int main(void) {
    int lens[3] = {24, 8, 0};               // /0 is the default route 0.0.0.0/0
    for (int i = 0; i < 3; i++) {
        printf("/%d:", lens[i]);
        print_ip(" mask", make_mask(lens[i]));
    }
    return 0;
}
`,
      realOnly: true,
      hint: 'What is 32 − len when len is 0, and what does C say about shifting a 32-bit value by 32?',
      rootCause: 'For len = 0 the shift count is 32, equal to the width of unsigned int: C17 6.5.7 makes that undefined behaviour, so no result is guaranteed. Here x86\'s shift instruction uses only the low 5 bits of the count (32 & 31 = 0), so the value was shifted by 0 and stayed 0xFFFFFFFF. Compiled with -fsanitize=undefined, the same program reports "shift exponent 32 is too large for 32-bit type \'unsigned int\'". Another compiler or optimization level could produce anything.',
      fix: 'Handle len == 0 separately (`return len ? 0xFFFFFFFFu << (32 - len) : 0;`), or shift a 64-bit value: `(uint32_t)(0xFFFFFFFFull << (32 - len))`, which is defined for 0 ≤ len ≤ 32.',
    },
    quiz: [
      { q: 'What is the network address of 172.16.5.1/20?', options: ['172.16.0.0', '172.16.5.0', '172.16.4.0', '172.0.0.0'], answer: 0, explain: '/20 keeps 4 bits of the third byte: 5 = 0000 0101, AND 1111 0000 = 0. So 172.16.0.0/20 (which spans 172.16.0.0–172.16.15.255).' },
      { q: 'How many usable host addresses does a /27 have?', options: ['32', '30', '27', '14'], answer: 1, explain: '32 − 27 = 5 host bits: 2⁵ = 32 addresses, minus network and broadcast = 30.' },
      { q: 'Host 10.0.0.1/24 sends to 10.0.1.5. Where does it send the frame?', options: ['Directly to 10.0.1.5', 'To its default gateway', 'To the broadcast address', 'Nowhere: it is a private address'], answer: 1, explain: '10.0.1.5 AND 255.255.255.0 = 10.0.1.0, not 10.0.0.0: a different subnet, so the router handles it.' },
      { q: 'Which statement about the IPv6 header is true?', options: ['It has a header checksum like IPv4', 'It is a fixed 40 bytes and has no header checksum', 'Its addresses are 64 bits', 'Routers fragment large IPv6 packets'], answer: 1, explain: 'IPv6 dropped the header checksum (link CRCs and transport checksums cover it) and fragmentation by routers; addresses are 128 bits.' },
    ],
    practical: { task: 'Write the subnet mask for /22 in dotted decimal.', accept: ['255.255.252.0'], hint: '22 = 8 + 8 + 6: the third byte has 6 one-bits.', explain: '1111 1100 = 252, so 255.255.252.0.' },
    revisitedIn: ['m11-lpm'],
  }),

  /* ------------------------------------------------------------------ 4 */
  L({
    id: 'm11-arp', title: 'ARP and IPv6 neighbor discovery', level: 'beginner',
    summary: 'How a host turns the next hop\'s IP address into a MAC address: broadcast request, unicast reply, and a cache.',
    prerequisites: ['m11-ethernet', 'm11-ip'],
    intro: [
      'IP decides **which machine** gets the packet next (the destination itself, or the gateway). But Ethernet can only deliver a frame to a **MAC address**. Something has to translate "next hop 10.0.0.2" into "02:00:00:00:00:0b". For IPv4 that is **ARP**, the Address Resolution Protocol (RFC 826); for IPv6 it is **NDP**, Neighbor Discovery.',
      'ARP is a question and an answer. Host A broadcasts an **ARP request** to ff:ff:ff:ff:ff:ff: "who has 10.0.0.2? tell 10.0.0.1 (at 02:…:0a)". Every host on the link receives it; only the owner of 10.0.0.2 answers with a unicast **ARP reply**: "10.0.0.2 is at 02:…:0b". ARP messages travel directly inside Ethernet frames with EtherType 0x0806; they are not IP packets.',
      'Asking for every packet would be slow, so each host keeps an **ARP cache** (the Linux **neighbour table**, shown by `ip neigh`) mapping IP to MAC, and forgets entries after a while so it notices when a machine changes. While a request is outstanding, the kernel queues the packets that are waiting for the answer.',
      'Remember what is resolved: the **next hop**, not the final destination. To reach 198.51.100.7 on another network, A resolves the **gateway\'s** MAC; the frame goes to the router, while the IP header still says 198.51.100.7. The lab shows both cases.',
      'IPv6 uses ICMPv6 messages instead: a **Neighbor Solicitation** sent to a special multicast group derived from the target address (only hosts whose address ends in the same 24 bits listen), answered by a **Neighbor Advertisement**. NDP also carries Router Solicitations and Advertisements, which IPv6 hosts use to configure their addresses.',
    ],
    terms: [
      { term: 'ARP', meaning: 'Address Resolution Protocol: maps an IPv4 address on the local link to a MAC address.' },
      { term: 'ARP request / reply', meaning: 'Opcode 1, broadcast: "who has IP X?" / opcode 2, unicast: "X is at MAC Y".' },
      { term: 'ARP cache / neighbour table', meaning: 'The host\'s table of recently resolved IP → MAC mappings (`ip neigh`).' },
      { term: 'Next hop', meaning: 'The IP address the packet is handed to on this link: the destination itself or a router.' },
      { term: 'Gratuitous ARP', meaning: 'An ARP announcement of one\'s own address, sent unasked (after boot or failover) so others update their caches.' },
      { term: 'NDP', meaning: 'IPv6 Neighbor Discovery: ICMPv6 Neighbor Solicitation (135) / Advertisement (136), plus router messages (133, 134).' },
      { term: 'Solicited-node multicast', meaning: 'ff02::1:ffXX:XXXX, built from the last 24 bits of an IPv6 address; NDP sends its question there instead of broadcasting.' },
    ],
    lab: { id: 'm11-switch', props: { mode: 'arp' }, caption: 'Host A sends one IP packet. Try 10.0.0.2 (same subnet), 198.51.100.7 (another network: watch A resolve the router instead) and 10.0.0.9 (nobody answers). Each step shows the frame on the wire, both ARP caches and the switch\'s MAC table.' },
    program: { note: 'A 4-entry ARP cache and the 42 bytes of an ARP request frame (14 Ethernet + 28 ARP), built field by field. Compare the second output line with the frame table in the lab.', code: `#include <stdio.h>
#include <stdint.h>

#define CACHE 4

// A tiny ARP cache: IPv4 address -> MAC address
uint32_t cache_ip[CACHE];
uint8_t cache_mac[CACHE][6];
int cache_n = 0;

int lookup(uint32_t ip) {
    for (int i = 0; i < cache_n; i++) {
        if (cache_ip[i] == ip) return i;
    }
    return -1;
}

void put16(uint8_t *p, int v) { p[0] = (uint8_t)(v >> 8); p[1] = (uint8_t)v; }

// Build an Ethernet frame carrying an ARP request "who has target? tell me".
int arp_request(uint8_t *f, const uint8_t *my_mac, uint32_t my_ip, uint32_t target) {
    for (int i = 0; i < 6; i++) {
        f[i] = 0xff;                  // Ethernet destination: broadcast
        f[6 + i] = my_mac[i];         // Ethernet source: me
    }
    put16(f + 12, 0x0806);            // EtherType: ARP
    uint8_t *a = f + 14;
    put16(a, 1);                      // hardware type: Ethernet
    put16(a + 2, 0x0800);             // protocol type: IPv4
    a[4] = 6;                         // hardware address length
    a[5] = 4;                         // protocol address length
    put16(a + 6, 1);                  // opcode 1 = request (2 = reply)
    for (int i = 0; i < 6; i++) {
        a[8 + i] = my_mac[i];         // sender MAC
        a[18 + i] = 0;                // target MAC: unknown, that is the question
    }
    for (int i = 0; i < 4; i++) {
        a[14 + i] = (uint8_t)(my_ip >> (24 - 8 * i));    // sender IP
        a[24 + i] = (uint8_t)(target >> (24 - 8 * i));   // target IP
    }
    return 14 + 28;
}

int main(void) {
    uint8_t my_mac[6] = {0x02, 0, 0, 0, 0, 0x0a};
    uint32_t my_ip = 0x0a000001;                  // 10.0.0.1
    uint32_t next_hop = 0x0a000002;               // 10.0.0.2

    if (lookup(next_hop) < 0) {
        printf("cache miss for 10.0.0.2: send an ARP request\\n");
        uint8_t f[42];
        int n = arp_request(f, my_mac, my_ip, next_hop);
        for (int i = 0; i < n; i++) {
            printf("%02x%s", f[i], (i == 13 || i == n - 1) ? "\\n" : " ");
        }
    }
    // the reply arrives: "10.0.0.2 is at 02:00:00:00:00:0b"
    uint8_t reply_mac[6] = {0x02, 0, 0, 0, 0, 0x0b};
    cache_ip[cache_n] = next_hop;
    for (int i = 0; i < 6; i++) cache_mac[cache_n][i] = reply_mac[i];
    cache_n++;

    int k = lookup(next_hop);
    printf("cache hit: 10.0.0.2 is at %02x:%02x:%02x:%02x:%02x:%02x\\n", cache_mac[k][0], cache_mac[k][1],
           cache_mac[k][2], cache_mac[k][3], cache_mac[k][4], cache_mac[k][5]);
    return 0;
}
` },
    internals: [
      'The 28-byte ARP payload for IPv4 over Ethernet: hardware type 1 (Ethernet), protocol type 0x0800, address lengths 6 and 4, opcode, then sender MAC, sender IP, target MAC, target IP. The frame is 42 bytes, so the card pads it to the 60-byte minimum before adding the FCS.',
      'Linux neighbour entries move through states: INCOMPLETE (request sent), REACHABLE (confirmed recently), STALE (not confirmed, used but re-checked when next needed), DELAY and PROBE (re-checking with unicast requests), FAILED. The REACHABLE time is randomized around `base_reachable_time` (30 s by default, so roughly 15–45 s), and an unanswered address gets 3 broadcast probes 1 s apart by default before the waiting packets fail with "Destination Host Unreachable".',
      'A host that receives a request for its own address also learns the sender\'s mapping, so the reply never needs a second ARP in the other direction. Many systems also update an existing entry from any ARP packet they see, which is what makes **gratuitous ARP** work for IP failover, and also what makes **ARP spoofing** possible: ARP has no authentication, so any host can claim any IP. Switches defend against it with features such as dynamic ARP inspection.',
      'Switches and routers do the same thing at scale. A router keeps a neighbour table per interface; in SONiC the kernel\'s neighbour table is synchronized into the switch ASIC (via neighsyncd and orchagent, Module 16) so the hardware can rewrite destination MACs without the CPU.',
    ],
    experiments: [
      'In the lab, send to 10.0.0.2 and step to the reply. Why does the switch send the reply out of only one port, while the request went out of three?',
      'Send to 198.51.100.7. What is the Ethernet destination of the final packet, and what is its IP destination?',
      'In the program, change the opcode byte to 2 and the target MAC to a real address. What message would that be?',
      'Add a second lookup for 10.0.0.3 to the program and print whether it is a hit or a miss.',
    ],
    debug: {
      brief: 'A host with address 10.0.0.1 sends to 10.0.1.2 (a machine on another subnet, behind router 10.0.0.254). Its ARP requests go unanswered and the packet never leaves. Run the decision code.',
      code: `#include <stdio.h>
#include <stdint.h>

uint32_t my_ip = 0x0a000001;        // 10.0.0.1
uint32_t my_mask = 0xffff0000;      // 255.255.0.0, but the link is really a /24
uint32_t gateway = 0x0a0000fe;      // 10.0.0.254

void print_ip(uint32_t a) { printf("%u.%u.%u.%u", a >> 24, (a >> 16) & 255, (a >> 8) & 255, a & 255); }

void send_to(uint32_t dst) {
    uint32_t next_hop = ((dst & my_mask) == (my_ip & my_mask)) ? dst : gateway;
    printf("to "); print_ip(dst); printf(": ARP for "); print_ip(next_hop); printf("\\n");
}

int main(void) {
    send_to(0x0a000002);            // 10.0.0.2, on the link
    send_to(0x0a000102);            // 10.0.1.2, on another subnet behind the router
    send_to(0xc6336407);            // 198.51.100.7, far away
    return 0;
}
`,
      hint: 'Compute 10.0.1.2 AND my_mask and compare it with 10.0.0.1 AND my_mask.',
      rootCause: 'The configured mask is /16 (255.255.0.0) but the link is really a /24. With /16, 10.0.1.2 looks local, so the host ARPs for 10.0.1.2 itself. That machine is not on this link, so nobody answers. 198.51.100.7 still works because it is outside 10.0/16 too.',
      fix: 'Configure the correct prefix length (255.255.255.0). The host then sees 10.0.1.2 as remote and ARPs for the gateway 10.0.0.254. (Some routers answer such requests anyway with **proxy ARP**, which can hide this misconfiguration.)',
    },
    quiz: [
      { q: 'What is the destination MAC of an ARP request?', options: ['The target\'s MAC', 'ff:ff:ff:ff:ff:ff', '00:00:00:00:00:00', 'The router\'s MAC'], answer: 1, explain: 'The requester does not know the target\'s MAC yet, so it broadcasts. The target MAC field inside the ARP payload is all zeros.' },
      { q: 'Host A (10.0.0.1/24, gateway 10.0.0.254) sends a packet to 203.0.113.9. Whose MAC does it ARP for?', options: ['203.0.113.9', '10.0.0.254', '10.0.0.255', 'Nobody: remote hosts need no ARP'], answer: 1, explain: 'Only the next hop must be on the link; for a remote destination that is the gateway.' },
      { q: 'Which EtherType carries ARP?', options: ['0x0800', '0x0806', '0x86DD', '0x8100'], answer: 1, explain: 'ARP is carried directly in Ethernet with EtherType 0x0806, not inside IP.' },
      { q: 'What does IPv6 use instead of the ARP broadcast?', options: ['DHCPv6', 'An ICMPv6 Neighbor Solicitation sent to the solicited-node multicast address', 'A broadcast to ff:ff:ff:ff:ff:ff', 'DNS'], answer: 1, explain: 'IPv6 has no broadcast. The solicitation goes to ff02::1:ff + the last 24 bits of the target address, so only a few hosts process it.' },
    ],
    practical: { task: 'How many bytes is the ARP payload (without the Ethernet header) for IPv4 over Ethernet?', accept: ['28', '28 bytes'], hint: '8 bytes of fixed fields, then two MAC + IP pairs.', explain: '8 + (6 + 4) × 2 = 28 bytes.' },
  }),

  /* ------------------------------------------------------------------ 5 */
  L({
    id: 'm11-l4', title: 'ICMP, TCP and UDP', level: 'intermediate',
    summary: 'The three protocols carried in IP: ICMP for errors and ping, UDP for simple datagrams, TCP for reliable byte streams. Build their headers byte by byte.',
    prerequisites: ['m11-ip'],
    intro: [
      'IP delivers packets **best effort**: they can be lost, duplicated or reordered, and IP does not tell anyone. On top of IP sit protocols with very different promises. Three matter most, selected by the IP protocol field: **ICMP** (1), **TCP** (6) and **UDP** (17).',
      '**ICMP**, the Internet Control Message Protocol, carries error reports and diagnostics about IP itself. A router that drops a packet because TTL reached 0 sends back ICMP type 11 "time exceeded"; a host with no program on a UDP port answers type 3 code 3 "port unreachable". `ping` sends type 8 "echo request" and expects type 0 "echo reply". `traceroute` sends packets with TTL 1, 2, 3, … and lists the routers that send back "time exceeded".',
      '**UDP**, the User Datagram Protocol, adds only an 8-byte header: source port, destination port, length and checksum. Each `sendto()` becomes one datagram; there are no connections, no acknowledgments and no retransmissions. It is used where speed or simplicity matters more than guaranteed delivery, or where the application handles loss itself: DNS queries, DHCP, VoIP and video, VXLAN tunnels, and QUIC (HTTP/3).',
      '**TCP**, the Transmission Control Protocol, gives the application a reliable, ordered **byte stream** over unreliable IP. Its header (20 bytes without options) adds a **sequence number** (which bytes these are), an **acknowledgment number** (which bytes have arrived), **flags** (SYN, ACK, FIN, RST, PSH …) and a **window** (how much more the receiver can take). Lost data is resent, duplicates are discarded, and the sender slows down when the network is congested.',
      'The packet builder below serializes a whole Ethernet + IPv4 + UDP/TCP/ICMP packet. Switch the protocol, set TCP flags, and step through the fields to see where each one lives in the bytes.',
    ],
    terms: [
      { term: 'Best effort', meaning: 'IP\'s service: it tries to deliver but promises nothing about loss, order or duplication.' },
      { term: 'ICMP', meaning: 'Internet Control Message Protocol (IP protocol 1): errors and diagnostics such as echo, unreachable, time exceeded.' },
      { term: 'UDP', meaning: 'User Datagram Protocol (17): ports + length + checksum, one datagram per send, no reliability.' },
      { term: 'TCP', meaning: 'Transmission Control Protocol (6): connection-oriented, reliable, ordered byte stream with flow and congestion control.' },
      { term: 'Sequence / acknowledgment number', meaning: 'TCP\'s byte numbering: seq = number of the first byte in this segment; ack = next byte expected from the other side.' },
      { term: 'TCP flags', meaning: 'Bits in byte 13 of the TCP header: SYN (open), ACK (ack field valid), FIN (no more data), RST (abort), PSH (push to the app), URG, ECE, CWR.' },
      { term: 'Data offset', meaning: 'The upper 4 bits of TCP byte 12: header length in 32-bit words (5 = 20 bytes, up to 15 = 60 bytes with options).' },
      { term: 'Window', meaning: 'How many bytes beyond the acknowledged ones the receiver is ready to accept (flow control).' },
    ],
    lab: { id: 'm11-packet', props: { proto: 'tcp' }, caption: 'Switch between UDP, TCP and ICMP and step through the fields. For TCP, tick SYN only, then SYN+ACK, and watch byte 13 change. For ICMP, set type 8 (echo request) and then 0 (echo reply). The checksums are recomputed on every change.' },
    program: { note: 'Decoding example headers from bytes: the TCP data offset is the upper nibble of byte 12, the flags are bits of byte 13, multi-byte fields are big-endian.', code: `#include <stdio.h>
#include <stdint.h>

int get16(const uint8_t *p) { return p[0] << 8 | p[1]; }
uint32_t get32(const uint8_t *p) {
    return (uint32_t)p[0] << 24 | (uint32_t)p[1] << 16 | (uint32_t)p[2] << 8 | p[3];
}

void tcp(const uint8_t *t) {
    int hlen = (t[12] >> 4) * 4;        // data offset: upper 4 bits, in 32-bit words
    int f = t[13];
    printf("TCP %d -> %d seq %u ack %u hdr %d bytes flags", get16(t), get16(t + 2), get32(t + 4), get32(t + 8), hlen);
    if (f & 0x02) printf(" SYN");
    if (f & 0x10) printf(" ACK");
    if (f & 0x08) printf(" PSH");
    if (f & 0x01) printf(" FIN");
    if (f & 0x04) printf(" RST");
    printf(" window %d\\n", get16(t + 14));
}

void udp(const uint8_t *u) {
    printf("UDP %d -> %d length %d (8 header + %d data)\\n", get16(u), get16(u + 2), get16(u + 4), get16(u + 4) - 8);
}

void icmp(const uint8_t *c) {
    const char *what = c[0] == 8 ? "echo request" : c[0] == 0 ? "echo reply" : c[0] == 3 ? "destination unreachable" : c[0] == 11 ? "time exceeded" : "other";
    printf("ICMP type %d code %d (%s)\\n", c[0], c[1], what);
}

int main(void) {
    // example headers (checksums left as 0 here)
    uint8_t syn[20] = {0xc3, 0x50, 0x00, 0x50, 0x00, 0x00, 0x03, 0xe8, 0, 0, 0, 0,
                       0x50, 0x02, 0xfa, 0xf0, 0, 0, 0, 0};
    uint8_t synack[20] = {0x00, 0x50, 0xc3, 0x50, 0x00, 0x00, 0x13, 0x88, 0x00, 0x00, 0x03, 0xe9,
                          0x50, 0x12, 0xfa, 0xf0, 0, 0, 0, 0};
    uint8_t dns[8] = {0xc3, 0x51, 0x00, 0x35, 0x00, 0x28, 0, 0};
    uint8_t ttl[8] = {11, 0, 0, 0, 0, 0, 0, 0};
    uint8_t unreach[8] = {3, 3, 0, 0, 0, 0, 0, 0};
    tcp(syn);
    tcp(synack);
    udp(dns);
    icmp(ttl);
    icmp(unreach);
    return 0;
}
` },
    internals: [
      'UDP\'s length field covers header + data, so it is at least 8. Its checksum covers a **pseudo-header** (source and destination IP, protocol, length), the UDP header and the data; over IPv4 the value 0 means "no checksum", over IPv6 the checksum is mandatory. TCP uses the same pseudo-header scheme, always. Lesson m11-checksum computes both.',
      'TCP numbers bytes, not segments. If a segment has seq = 1001 and carries 5 bytes, the receiver\'s next ACK says 1006: "I have everything before byte 1006". SYN and FIN each consume one sequence number even though they carry no data, so after a handshake that started at seq 1000 the first data byte is 1001 (lesson m11-sockets shows the whole exchange).',
      'TCP\'s options (in the extra header bytes the data offset allows) are negotiated in the SYN: **MSS** (largest segment the side wants to receive, typically 1460 on Ethernet), **window scale** (multiplies the 16-bit window so it can exceed 64 KB), **SACK permitted** (acknowledge non-contiguous blocks) and **timestamps**. A Linux SYN usually carries 20 bytes of options (MSS, SACK permitted, timestamps, window scale), so its TCP header is 40 bytes, not 20.',
      'ICMP error messages carry the IP header and at least the first 8 bytes of the packet that caused them, so the sender can match the error to a socket by its ports. That is how `connect()` on UDP sockets can return ECONNREFUSED and how Path MTU Discovery learns the MTU from "fragmentation needed" (type 3 code 4) messages; firewalls that drop all ICMP break PMTUD.',
      'Choosing between them: TCP if every byte must arrive in order (web pages, files, SSH, BGP); UDP if late data is useless (voice, games), if requests fit in one datagram (DNS), or if you build your own reliability (QUIC). Raw ICMP needs special privileges (lesson m11-raw).',
    ],
    experiments: [
      'In the lab, choose TCP and tick only SYN. Read byte 13 in hex (0x02). Add ACK: what is the byte now and why?',
      'Change the TCP data so it is empty, then 1 byte, then 2 bytes. Watch the IPv4 total length and the TCP checksum change.',
      'In the program, make the third header a DNS response: swap the ports (53 → 50001).',
      'Write a 24-byte TCP header with data offset 6 in the program. What value must byte 12 have?',
    ],
    debug: {
      brief: 'A packet parser computes the payload of a TCP SYN as 32 bytes, although the SYN carries no data at all. The header has 12 bytes of options. Fix the header-length calculation.',
      code: `#include <stdio.h>
#include <stdint.h>

int main(void) {
    // a TCP SYN with 12 bytes of options (MSS, SACK permitted, window scale) and no data
    uint8_t t[32] = {0xc3, 0x50, 0x00, 0x50, 0, 0, 0x03, 0xe8, 0, 0, 0, 0, 0x80, 0x02, 0xfa, 0xf0, 0, 0, 0, 0,
                     0x02, 0x04, 0x05, 0xb4, 0x04, 0x02, 0x01, 0x03, 0x03, 0x07, 0x01, 0x01};
    int seg_len = 32;
    int hlen = (t[12] & 0x0f) * 4;
    printf("header %d bytes, payload %d bytes\\n", hlen, seg_len - hlen);
    return 0;
}
`,
      hint: 'Byte 12 is 0x80. Which 4 bits hold the data offset?',
      rootCause: 'The data offset is in the **upper** nibble of byte 12: 0x80 >> 4 = 8 words = 32 bytes. The code takes the lower nibble (reserved bits, 0), computes a 0-byte header and treats the whole header and its options as payload.',
      fix: '`int hlen = (t[12] >> 4) * 4;` and reject hlen < 20 or hlen > segment length as malformed before using it.',
    },
    quiz: [
      { q: 'A TCP segment has seq = 5000 and carries 100 bytes. What ack does the receiver send if it got everything?', options: ['5000', '5099', '5100', '5101'], answer: 2, explain: 'The bytes are numbered 5000–5099; the ack names the next byte expected: 5100.' },
      { q: 'Byte 13 of a TCP header is 0x12. Which flags are set?', options: ['SYN only', 'SYN and ACK', 'ACK and PSH', 'FIN and ACK'], answer: 1, explain: '0x12 = 0x10 (ACK) + 0x02 (SYN): the second segment of the handshake.' },
      { q: 'You send a UDP datagram to a port where no program listens on a reachable host. What usually comes back?', options: ['A TCP RST', 'Nothing ever', 'ICMP destination unreachable, code 3 (port unreachable)', 'ICMP time exceeded'], answer: 2, explain: 'UDP has no RST; the host reports the problem with ICMP type 3 code 3 (unless a firewall suppresses it).' },
      { q: 'How long is a UDP header?', options: ['4 bytes', '8 bytes', '20 bytes', 'Variable'], answer: 1, explain: 'Four 16-bit fields: source port, destination port, length, checksum.' },
    ],
    practical: { task: 'Which IP protocol number does UDP use? Type the number.', accept: ['17'], hint: 'ICMP is 1, TCP is 6.', explain: 'UDP is protocol 17. It is the value in byte 9 of the IPv4 header.' },
  }),

  /* ------------------------------------------------------------------ 6 */
  L({
    id: 'm11-sockets', title: 'Ports and sockets', level: 'intermediate',
    summary: 'How a 16-bit port picks a program, what a socket is, and how the 4-tuple keeps many connections to one server port apart.',
    prerequisites: ['m11-l4'],
    intro: [
      'An IP address gets a packet to a machine; a **port** gets it to a program. Ports are 16-bit numbers (0–65535) in the TCP and UDP headers. A server **listens** on a fixed, agreed port (HTTP 80, HTTPS 443, SSH 22, DNS 53, BGP 179). A client usually lets the kernel pick a temporary **ephemeral port** for its side of the conversation.',
      'A **socket** is the program\'s handle to a network endpoint. In C, `socket()` returns an ordinary **file descriptor**, so `read`, `write` and `close` work on it like on a file. A server calls `socket()`, `bind()` (choose local address and port), `listen()` and then `accept()`; a client calls `socket()` and `connect()`.',
      'One listening TCP socket can serve thousands of clients, because the kernel identifies each **connection** by its **4-tuple**: local IP, local port, remote IP, remote port (plus the protocol: the 5-tuple). Every `accept()` returns a **new** socket for one connection; the listening socket keeps waiting for more. The program shows two clients connected to the same server port with different 4-tuples.',
      'Before any data flows, TCP opens the connection with the **three-way handshake**: the client sends SYN, the server answers SYN|ACK, the client sends ACK. Closing uses FIN from each side. The lab steps through a whole connection and shows the state of each side after every segment, the same states `ss -tan` lists on a real machine.',
      'IANA divides ports into **well-known** (0–1023), **registered** (1024–49151) and **dynamic** (49152–65535). On Linux, binding to a port below 1024 requires a privilege (CAP_NET_BIND_SERVICE) by default, and the ephemeral range is set by `net.ipv4.ip_local_port_range`, which is 32768–60999 on this Ubuntu 24.04 machine (the Linux default).',
    ],
    terms: [
      { term: 'Port', meaning: 'A 16-bit number in the TCP/UDP header that selects the socket (program) on a host.' },
      { term: 'Socket', meaning: 'A kernel object for one network endpoint, used through a file descriptor.' },
      { term: 'Ephemeral port', meaning: 'A temporary port the kernel picks for the client side of a connection.' },
      { term: '4-tuple / 5-tuple', meaning: '(local IP, local port, remote IP, remote port) [+ protocol]: what uniquely identifies a connection.' },
      { term: 'bind / listen / accept / connect', meaning: 'Choose the local address / mark a socket as accepting connections / take one completed connection / open a connection to a server.' },
      { term: 'Three-way handshake', meaning: 'SYN, SYN|ACK, ACK: how TCP opens a connection and exchanges initial sequence numbers.' },
      { term: 'TIME_WAIT', meaning: 'The state the side that closes first stays in (60 s on Linux) so old segments cannot confuse a new connection.' },
      { term: 'SO_REUSEADDR', meaning: 'A socket option that lets a server bind its port again while old connections on it are still in TIME_WAIT.' },
    ],
    lab: { id: 'm11-tcp', caption: 'Step through a TCP connection: the sequence diagram shows each segment with seq/ack numbers, the lists on the right show the state of client and server. Change the initial sequence numbers or the data size and predict each ack before you step. Try the "first SYN lost" and "refused" scenarios.' },
    program: { realOnly: true, note: 'Runs on the real Linux kernel in the sandbox (loopback only). Two clients connect to one listening socket; getsockname/getpeername print each socket\'s 4-tuple. The ephemeral ports change from run to run. If port 8080 is busy, the program falls back to a kernel-chosen port.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <unistd.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>

// Print the local and remote address of a connected TCP socket: its 4-tuple.
static void show(const char *who, int fd) {
    struct sockaddr_in me, peer;
    socklen_t a = sizeof me, b = sizeof peer;
    getsockname(fd, (struct sockaddr *)&me, &a);
    getpeername(fd, (struct sockaddr *)&peer, &b);
    char m[16], p[16];
    inet_ntop(AF_INET, &me.sin_addr, m, sizeof m);
    inet_ntop(AF_INET, &peer.sin_addr, p, sizeof p);
    printf("%-9s fd %d: local %s:%u  remote %s:%u\\n", who, fd, m, ntohs(me.sin_port), p, ntohs(peer.sin_port));
}

int main(void) {
    int ls = socket(AF_INET, SOCK_STREAM, 0);         // a socket is a file descriptor
    int one = 1;                                      // allow rebinding while old connections
    setsockopt(ls, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one); // to 8080 are in TIME_WAIT
    struct sockaddr_in addr = {0};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = htons(8080);                      // a well-known-style fixed port
    if (bind(ls, (struct sockaddr *)&addr, sizeof addr) < 0) {
        perror("bind 8080");                          // another program already owns 8080
        addr.sin_port = htons(0);                     // fall back: let the kernel choose
        bind(ls, (struct sockaddr *)&addr, sizeof addr);
    }
    listen(ls, 8);
    socklen_t len = sizeof addr;
    getsockname(ls, (struct sockaddr *)&addr, &len);
    printf("listening socket: fd %d on 127.0.0.1:%u\\n", ls, ntohs(addr.sin_port));

    // two clients connect to the same server port
    int c1 = socket(AF_INET, SOCK_STREAM, 0);
    int c2 = socket(AF_INET, SOCK_STREAM, 0);
    connect(c1, (struct sockaddr *)&addr, sizeof addr); // no bind: the kernel picks
    connect(c2, (struct sockaddr *)&addr, sizeof addr); // an ephemeral source port
    int s1 = accept(ls, NULL, NULL);                    // one new socket per connection
    int s2 = accept(ls, NULL, NULL);
    show("client 1", c1);
    show("client 2", c2);
    show("server 1", s1);
    show("server 2", s2);

    int fds[] = {c1, c2, s1, s2, ls};                 // clients close first
    for (int i = 0; i < 5; i++) close(fds[i]);
    return 0;
}
` },
    internals: [
      'On a run in the sandbox this printed (ephemeral ports vary): `listening socket: fd 3 on 127.0.0.1:8080`, `client 1  fd 4: local 127.0.0.1:53244  remote 127.0.0.1:8080`, `server 1  fd 6: local 127.0.0.1:8080  remote 127.0.0.1:53244`. The client\'s local port is the server socket\'s remote port, and both server sockets share local port 8080: only the remote port tells them apart.',
      'The kernel completes the handshake by itself. `listen(fd, backlog)` creates a queue; SYNs are answered and finished connections wait in the **accept queue** until the program calls `accept()`. That is why both `connect()` calls in the program succeed before any `accept()` runs. If the queue is full, new SYNs are dropped and clients retry.',
      'Demultiplexing incoming segments: the kernel hashes the 4-tuple to find an established socket; if none exists it looks for a listening socket on the destination port (and address). For UDP there are no connections, so normally only the local address and port are used, which is why one UDP socket can receive from many senders.',
      'The **TIME_WAIT** state belongs to whoever closes first. In the program the clients close first, so their ephemeral ports sit in TIME_WAIT for 60 s and the server can rebind 8080 immediately. `SO_REUSEADDR` is set anyway, because a server that is restarted after closing connections itself would otherwise fail with EADDRINUSE until its TIME_WAIT entries expire. (While this lesson was being written, an earlier version that closed the server sockets first and did not set the option failed exactly that way on its second run.)',
      'The state names in the lab (LISTEN, SYN_SENT, SYN_RECEIVED, ESTABLISHED, FIN_WAIT_1/2, CLOSE_WAIT, LAST_ACK, TIME_WAIT) come from RFC 793/9293. `ss -tan` shows them for every socket on a machine; a pile of CLOSE_WAIT usually means a program forgot to `close()` sockets whose peer has already closed.',
    ],
    experiments: [
      'In the lab, set the client ISN to 4294967295 (2³² − 1) and step. What happens to the sequence numbers? (They wrap around modulo 2³².)',
      'Choose "No listener (refused)". Which side sends the RST, and what does connect() return?',
      'In the program, connect a third client. Which fd numbers do the new client socket and the new accepted socket get?',
      'Remove the setsockopt line and run the program twice within a minute after changing the close order so the server sockets close first. Does bind fail?',
    ],
    debug: {
      brief: 'A developer starts the same server twice by mistake. The second start fails. Run it and read the error.',
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <unistd.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>

int main(void) {
    struct sockaddr_in addr = {0};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = htons(0);

    // first server: the kernel gives it a free port
    int a = socket(AF_INET, SOCK_STREAM, 0);
    bind(a, (struct sockaddr *)&addr, sizeof addr);
    listen(a, 8);
    socklen_t len = sizeof addr;
    getsockname(a, (struct sockaddr *)&addr, &len);
    printf("server A listens on port %u\\n", ntohs(addr.sin_port));

    // second server: started again on the same port
    int b = socket(AF_INET, SOCK_STREAM, 0);
    if (bind(b, (struct sockaddr *)&addr, sizeof addr) < 0)
        printf("server B bind to port %u: %s\\n", ntohs(addr.sin_port), strerror(errno));
    else
        printf("server B bound too\\n");
    close(b);
    close(a);
    return 0;
}
`,
      realOnly: true,
      hint: 'Two listening sockets cannot own the same address and port.',
      rootCause: 'Server A owns 127.0.0.1:<port>. bind() on a second socket with the same address and port fails with errno EADDRINUSE, "Address already in use". SO_REUSEADDR would not help: it only relaxes the rule for connections in TIME_WAIT, not for an active listener.',
      fix: 'Stop the old server first, or use another port. (Linux has `SO_REUSEPORT` for the deliberate case where several processes should share one port and the kernel load-balances connections among them; every socket must set it.)',
    },
    quiz: [
      { q: 'Two browser tabs connect to the same web server on port 443. How does the server\'s kernel keep the connections apart?', options: ['By the server port', 'By the client IP alone', 'By the 4-tuple: the client\'s ephemeral ports differ', 'It cannot; the second connection replaces the first'], answer: 2, explain: 'Same server IP and port, same client IP, but different client ports, so the 4-tuples differ.' },
      { q: 'What does accept() return?', options: ['The listening socket again', 'A new file descriptor for one connection', 'The client\'s port number', '0 on success'], answer: 1, explain: 'Each accepted connection gets its own socket; the listening socket keeps listening.' },
      { q: 'Handshake: client SYN seq = 700, server SYN|ACK seq = 300. What are seq and ack in the client\'s final ACK?', options: ['seq 700, ack 300', 'seq 701, ack 301', 'seq 701, ack 300', 'seq 300, ack 701'], answer: 1, explain: 'The SYNs each consume one sequence number: the client\'s next byte is 701 and it expects 301 next from the server.' },
      { q: 'Which side of a TCP connection ends up in TIME_WAIT?', options: ['Always the server', 'Always the client', 'The side that sends the first FIN (closes first)', 'Both sides'], answer: 2, explain: 'The active closer waits in TIME_WAIT; the other side goes CLOSE_WAIT → LAST_ACK → CLOSED.' },
    ],
    practical: { task: 'Which TCP state is a server socket in after listen() and before any client connects?', accept: ['listen'], hint: 'The state has the same name as the system call.', explain: 'LISTEN. Every accepted connection then gets its own socket that goes through SYN_RECEIVED to ESTABLISHED.' },
    revisitedIn: ['m11-tcpudp'],
  }),

  /* ------------------------------------------------------------------ 7 */
  L({
    id: 'm11-byteorder', title: 'Network byte order: htons, htonl, ntohs, ntohl', level: 'intermediate',
    summary: 'Every multi-byte header field travels big-endian. How to convert on little-endian CPUs, and the bugs that happen when you forget.',
    prerequisites: ['m1-endian', 'm11-sockets'],
    intro: [
      'A 16-bit port or a 32-bit address is stored in several bytes, and CPUs disagree about their order (Module 1, m1-endian). x86-64 and most ARM systems are **little-endian**: the lowest byte first. Network protocols fix one order for everything on the wire: **big-endian**, highest byte first, called **network byte order**. Port 8080 = 0x1F90 is sent as the bytes 1f 90.',
      'The C library provides four conversions in `<arpa/inet.h>`: `htons` (**h**ost **to** **n**etwork, **s**hort = 16 bits), `htonl` (32 bits, "long" from the days when long was 32 bits), and the reverse `ntohs` and `ntohl`. On a little-endian CPU they swap the bytes; on a big-endian CPU they do nothing. Code that always calls them is correct on both.',
      'The socket API expects network order in its address structures: `addr.sin_port = htons(8080)` and `addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK)`. When reading a port back out, `ntohs(addr.sin_port)` gives the number to print. Single bytes (TTL, protocol, flags) need no conversion; byte order only exists for values of two or more bytes.',
      'The program implements htons and htonl with shifts and shows the bytes in memory before and after. The tell-tale symptom of a missing conversion is a "weird" number: 8080 read in the wrong order is 36895, port 53 becomes 13568, and 192.168.1.10 becomes 10.1.168.192.',
    ],
    terms: [
      { term: 'Network byte order', meaning: 'Big-endian: the most significant byte is sent and stored first. Used by IP, TCP, UDP and most protocols.' },
      { term: 'Host byte order', meaning: 'The CPU\'s own order: little-endian on x86-64.' },
      { term: 'htons / htonl', meaning: 'Convert a 16-bit / 32-bit value from host to network order.' },
      { term: 'ntohs / ntohl', meaning: 'Convert from network to host order (the same swap, named for the direction).' },
      { term: 'bswap', meaning: 'The x86 instruction that reverses the bytes of a register; compilers use it (or a rotate for 16 bits) for these functions.' },
    ],
    lab: { id: 'endian', caption: 'Type 1F90 (port 8080) with size 2, then C0000201 (192.0.2.1) with size 4, and compare the little-endian bytes in memory with the big-endian bytes on the wire.' },
    program: { note: 'my_htons and my_htonl do what glibc\'s htons/htonl do on this little-endian machine. The (uint8_t *) casts let you see the bytes in memory: reading any object through a character-type pointer is allowed in C.', code: `#include <stdio.h>
#include <stdint.h>

// What htons/htonl do on a little-endian CPU: reverse the byte order.
// (On a big-endian CPU they return the value unchanged.)
uint16_t my_htons(uint16_t x) {
    return (uint16_t)((x << 8) | (x >> 8));
}

uint32_t my_htonl(uint32_t x) {
    return (x << 24) | ((x << 8) & 0x00ff0000u) | ((x >> 8) & 0x0000ff00u) | (x >> 24);
}

void dump(const char *label, const uint8_t *p, int n) {
    printf("%-22s", label);
    for (int i = 0; i < n; i++) printf(" %02x", p[i]);
    printf("\\n");
}

int main(void) {
    uint16_t one = 1;
    int little = *(uint8_t *)&one == 1;     // is the low byte stored first?
    printf("this CPU is %s-endian\\n", little ? "little" : "big");

    uint16_t port = 8080;                   // 0x1f90
    uint16_t nport = my_htons(port);
    dump("8080 in memory:", (uint8_t *)&port, 2);
    dump("htons(8080) in memory:", (uint8_t *)&nport, 2);

    uint32_t ip = 0xc0000201;               // 192.0.2.1
    uint32_t nip = my_htonl(ip);
    dump("0xc0000201 in memory:", (uint8_t *)&ip, 4);
    dump("htonl() in memory:", (uint8_t *)&nip, 4);

    // ntohs is the same swap: applying it twice gives the original back
    printf("ntohs(htons(8080)) = %u\\n", my_htons(nport));
    printf("htons(8080) read as a number = %u\\n", nport);
    return 0;
}
` },
    internals: [
      'glibc defines htons and friends as functions and also, when optimizing, as macros/inline code built on `__bswap_16` and `__bswap_32`; gcc turns those into one `rol $8` or `bswap` instruction. Converting is essentially free; forgetting it is expensive.',
      'For other widths and directions glibc also offers `<endian.h>`: `htobe16`, `htobe32`, `htobe64`, `be32toh`, `htole32`, … (also in BSDs; standardized in POSIX.1-2024). There is no standard htonll; use `htobe64` for 64-bit fields.',
      'Parsing from a byte buffer has two correct styles. (1) Build the value from bytes: `p[0] << 8 | p[1]` — no alignment or aliasing questions, works on every CPU. (2) `memcpy(&v, p, 2); v = ntohs(v);` — also portable; compilers turn the memcpy into one load. Casting `*(uint16_t *)p` is not correct C: the pointer may be misaligned (undefined behaviour, and it traps on some CPUs) and it reads a uint8_t array through a uint16_t lvalue, breaking the effective-type (strict aliasing) rule.',
      'The Linux kernel marks network-order values with types such as `__be16` and `__be32`, and its static checker `sparse` warns when one is used as a plain number without `ntohs()`/`be16_to_cpu()`. Module 13 meets these in `struct iphdr` and `skb->protocol`.',
      'Some things are not byte-order dependent: strings, byte arrays like MAC addresses, and the Internet checksum, which gives the same bytes when computed in either order (RFC 1071 calls this byte-order independence), as long as you store it the same way you summed.',
    ],
    experiments: [
      'In the program, print my_htonl(my_htonl(ip)). Why do you get the original value back?',
      'Set port to 0x0101. What does htons do to it, and why is such a value dangerous for testing conversion bugs?',
      'Compute by hand what 192.168.1.10 becomes if its four bytes are read in the wrong order, then check with the program.',
      'In the lab, enter the value 0x0800 (the IPv4 EtherType) as 2 bytes and look at its in-memory bytes on a little-endian CPU.',
    ],
    debug: {
      brief: 'A packet filter should recognise DNS queries (UDP destination port 53) but prints "destination port 13568" and "not DNS". The bytes are correct. Find the missing call.',
      code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>

int main(void) {
    // a UDP header as received: src port 50000, dst port 53 (DNS), length 8, checksum 0
    uint8_t udp[8] = {0xc3, 0x50, 0x00, 0x35, 0x00, 0x08, 0x00, 0x00};

    uint16_t dport;
    memcpy(&dport, udp + 2, sizeof dport);   // copy the two bytes into a uint16_t
    printf("destination port %u\\n", dport);
    if (dport == 53)
        printf("DNS query\\n");
    else
        printf("not DNS\\n");
    return 0;
}
`,
      realOnly: true,
      hint: 'The bytes on the wire are 00 35. In which order does memcpy put them into a uint16_t on x86-64?',
      rootCause: 'memcpy copies the bytes as they are: dport holds the bytes 00 35, which a little-endian CPU reads as 0x3500 = 13568. The value is still in network byte order and was never converted.',
      fix: '`dport = ntohs(dport);` after the memcpy (and `#include <arpa/inet.h>`), or build it from bytes: `udp[2] << 8 | udp[3]`.',
    },
    quiz: [
      { q: 'On x86-64, what is htons(0x1234)?', options: ['0x1234', '0x3412', '0x2143', '0x4321'], answer: 1, explain: 'On a little-endian CPU htons swaps the two bytes.' },
      { q: 'On a big-endian CPU, what does htonl(x) return?', options: ['x unchanged', 'x with its bytes reversed', '0', 'It does not compile'], answer: 0, explain: 'Host order already is network order there, so the conversion is a no-op. Calling it anyway keeps the code portable.' },
      { q: 'Which fields need ntohs/ntohl when you parse an IPv4/UDP header?', options: ['TTL and protocol', 'Total length, ports, UDP length, checksum (the 16- and 32-bit fields)', 'Only the IP addresses', 'None if you use uint8_t'], answer: 1, explain: 'One-byte fields have no byte order. Every multi-byte field is big-endian on the wire. (IP addresses are often kept in network order on purpose, as in struct in_addr.)' },
      { q: 'A program prints port 36895 where 8080 was expected. What happened?', options: ['Integer overflow', 'A byte-order conversion was missing or applied twice', 'The port was negative', 'The kernel chose another port'], answer: 1, explain: '8080 = 0x1F90; with its bytes swapped it is 0x901F = 36895.' },
    ],
    practical: { task: 'Port 443 = 0x01BB. Type, in hex, the two bytes that appear on the wire, first byte first (e.g. "aa bb").', accept: ['01 bb', '01bb', '0x01 0xbb', '01 bb.', '0x01bb'], hint: 'Network order is big-endian.', explain: 'The high byte 0x01 goes first, then 0xBB.' },
  }),

  /* ------------------------------------------------------------------ 8 */
  L({
    id: 'm11-checksum', title: 'Checksums: the Internet checksum and the UDP/TCP pseudo-header', level: 'intermediate',
    summary: 'How the 16-bit one\'s-complement Internet checksum is computed, verified and updated, and what it covers in IPv4, UDP, TCP and ICMP.',
    prerequisites: ['m11-byteorder', 'm11-l4'],
    intro: [
      'Bits can be corrupted in memory, on a bus or in a buggy device. A **checksum** is a small value computed from the data and sent with it; the receiver recomputes it and drops the packet on a mismatch. Ethernet\'s strong CRC protects each link, but a packet is copied through many routers and hosts, so IP, UDP, TCP and ICMP each carry an **Internet checksum** (RFC 1071) of their own.',
      'The algorithm: treat the data as a sequence of big-endian 16-bit words (pad an odd last byte with a zero), add them with **one\'s-complement addition** (whenever the sum carries out of bit 15, add that carry back into bit 0), then invert all bits. The result goes into the checksum field, which counted as zero while summing.',
      'Verification is elegant: the receiver sums **everything including the checksum field**. A correct packet sums to 0xFFFF, so the inverted result is 0. In the program the receiver gets 0x0000 for the intact header and 0xFFFB after one bit flip.',
      'What each checksum covers: the **IPv4** header checksum covers only the 20+ header bytes (routers must recompute it whenever they decrement TTL). **ICMP** covers the ICMP header and data. **UDP and TCP** cover their header and data **plus a 12-byte pseudo-header** of source IP, destination IP, a zero byte, the protocol number and the UDP/TCP length. The pseudo-header is never sent; it makes sure a segment delivered to the wrong address is detected.',
      'The packet builder computes all of these exactly. Step through the IPv4 header word by word, then switch to the UDP checksum and see the pseudo-header bytes join the sum. The example frame\'s checksums (IPv4 0x324a, UDP 0xe565) were confirmed by tcpdump 4.99.4, which reported "[udp sum ok]" for it.',
    ],
    terms: [
      { term: 'Checksum', meaning: 'A small value derived from data, sent along so the receiver can detect corruption.' },
      { term: 'Internet checksum', meaning: 'The 16-bit one\'s-complement of the one\'s-complement sum of 16-bit words (RFC 1071).' },
      { term: 'One\'s-complement addition', meaning: 'Addition where a carry out of the top bit is added back at the bottom ("end-around carry").' },
      { term: 'Pseudo-header', meaning: 'Source IP, destination IP, zero, protocol, length: included in the UDP/TCP checksum but not transmitted.' },
      { term: 'Incremental update', meaning: 'Adjusting a checksum when one field changes, without re-summing everything (RFC 1624).' },
      { term: 'Checksum offload', meaning: 'Letting the network card compute or verify checksums instead of the CPU.' },
    ],
    lab: { id: 'm11-packet', props: { focus: 'checksum' }, caption: 'Step the IPv4 header checksum word by word and watch for carries. Switch to "UDP (with pseudo-header)". Then change the TTL or one IP address byte and see which checksums change: why does changing an IP address change the UDP checksum too?' },
    program: { note: 'The RFC 1071 algorithm in 10 lines; verification on the receiver; a single flipped bit; and the RFC 1624 incremental update a router uses after decrementing TTL, checked against a full recomputation.', code: `#include <stdio.h>
#include <stdint.h>

// RFC 1071 Internet checksum over n bytes (n even here).
uint16_t checksum(const uint8_t *p, int n) {
    uint32_t sum = 0;
    for (int i = 0; i < n; i += 2) {
        sum += (uint32_t)(p[i] << 8 | p[i + 1]);   // add big-endian 16-bit words
    }
    while (sum >> 16) {
        sum = (sum & 0xffff) + (sum >> 16);        // fold the carries back in
    }
    return (uint16_t)~sum;                         // one's complement
}

int main(void) {
    // the IPv4 header of the example packet, checksum field (bytes 10-11) = 0
    uint8_t h[20] = {0x45, 0x00, 0x00, 0x21, 0x1c, 0x46, 0x40, 0x00, 0x40, 0x11,
                     0x00, 0x00, 0xc0, 0x00, 0x02, 0x01, 0xc6, 0x33, 0x64, 0x07};
    uint16_t c = checksum(h, 20);
    printf("sender computes 0x%04x\\n", c);
    h[10] = (uint8_t)(c >> 8);
    h[11] = (uint8_t)c;

    // receiver: checksum over the whole header, including the checksum field
    printf("receiver gets 0x%04x (0 = header is intact)\\n", checksum(h, 20));

    // one bit flipped in transit
    h[15] = h[15] ^ 0x04;
    printf("after a bit error: 0x%04x\\n", checksum(h, 20));
    h[15] = h[15] ^ 0x04;

    // a router decrements TTL and updates the checksum incrementally (RFC 1624):
    // HC' = ~(~HC + ~m + m')  where m is the old 16-bit word and m' the new one
    uint16_t m = (uint16_t)(h[8] << 8 | h[9]);
    h[8] = h[8] - 1;
    uint16_t m2 = (uint16_t)(h[8] << 8 | h[9]);
    uint32_t s = (uint16_t)~c + (uint16_t)~m + m2;
    while (s >> 16) s = (s & 0xffff) + (s >> 16);
    uint16_t c2 = (uint16_t)~s;
    h[10] = 0;
    h[11] = 0;
    printf("TTL %d: incremental 0x%04x, full recompute 0x%04x\\n", h[8], c2, checksum(h, 20));
    return 0;
}
` },
    internals: [
      'Why one\'s complement? The sum is independent of byte order (summing little-endian words and storing the result little-endian gives the same bytes), the order of the words does not matter, and the end-around carry makes every bit position equally important. It is cheap to compute 32 or 64 bits at a time and fold at the end, which is what fast implementations do.',
      'It is a weak check: swapping two 16-bit words, or adding 0x0000 words, does not change it, and some multi-bit errors cancel out. It catches every single-bit error and most random corruption. Stronger integrity comes from the link CRC, from TLS (cryptographic MACs), or from application checks.',
      'UDP over IPv4 may send 0 to mean "no checksum"; a computed result of 0 is therefore transmitted as 0xFFFF (both are zero in one\'s complement). The lab\'s unit tests check this edge case. Over IPv6, UDP checksums are mandatory (RFC 8200), with exceptions for tunnels (RFC 6935).',
      'Most NICs offload checksums. On transmit, Linux leaves the TCP/UDP checksum field holding only the pseudo-header sum and the card finishes it; a capture taken on the sending host (which sees the packet before the card) therefore shows "incorrect" checksums that are fine on the wire. tcpdump warns about exactly this. On receive, the card verifies the sum and tells the kernel (`CHECKSUM_UNNECESSARY`).',
      'Routers decrement TTL on every packet, so they never recompute the whole IPv4 header sum; they apply RFC 1624\'s `HC\' = ~(~HC + ~m + m\')` with the old and new 16-bit word. Switch ASICs do the same in their rewrite stage. Note that TTL 64 → 63 changed the checksum from 0x324a to 0x334a: +0x0100, because TTL is the high byte of its word.',
    ],
    experiments: [
      'In the lab, find a step where a carry is folded back. What would the final checksum be if you ignored that carry?',
      'Change the payload from "hello" to "hellp" (one bit in the last byte). Which checksums change, and by how much?',
      'In the program, flip a bit in byte 14 instead of 15 and look at the receiver\'s result. Can you predict it from the bit you flipped?',
      'Change the incremental update to handle TTL 64 → 1 in one step and compare with the full recomputation.',
    ],
    debug: {
      brief: 'This checksum function returns 0x324c for the example header, but tcpdump and the correct implementation say 0x324a. Every word is added. What is lost?',
      code: `#include <stdio.h>
#include <stdint.h>

uint16_t checksum(const uint8_t *p, int n) {
    uint16_t sum = 0;
    for (int i = 0; i < n; i += 2) {
        sum += (uint16_t)(p[i] << 8 | p[i + 1]);
    }
    return (uint16_t)~sum;
}

int main(void) {
    uint8_t h[20] = {0x45, 0x00, 0x00, 0x21, 0x1c, 0x46, 0x40, 0x00, 0x40, 0x11,
                     0x00, 0x00, 0xc0, 0x00, 0x02, 0x01, 0xc6, 0x33, 0x64, 0x07};
    printf("checksum 0x%04x\\n", checksum(h, 20));
    return 0;
}
`,
      hint: 'How big can the running sum get, and where do carries out of bit 15 go in a uint16_t?',
      rootCause: 'The sum is a uint16_t, so every carry out of bit 15 is silently discarded by the conversion back to 16 bits (unsigned arithmetic wraps; this is defined, just wrong for the algorithm). Over this header two carries occur, so the sum is 2 too small and the inverted result 2 too big: 0x324c instead of 0x324a.',
      fix: 'Accumulate in a uint32_t and fold at the end: `while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16);`, then invert. (Or fold after every addition, as the lab does.)',
    },
    quiz: [
      { q: 'What does a receiver get when it runs the checksum algorithm over an intact IPv4 header, including the checksum field?', options: ['The checksum value', '0xFFFF as the result', '0 as the result (the sum is 0xFFFF)', 'A random value'], answer: 2, explain: 'Data + its one\'s-complement checksum sum to 0xFFFF; inverting gives 0.' },
      { q: 'Which checksum must a router update when it decrements TTL?', options: ['UDP', 'TCP', 'IPv4 header', 'All of them'], answer: 2, explain: 'TTL is only covered by the IPv4 header checksum. The TCP/UDP pseudo-header contains addresses, protocol and length, not TTL.' },
      { q: 'A NAT device rewrites the source IP of a UDP packet. Which checksums must it fix?', options: ['Only the IPv4 header checksum', 'Only the UDP checksum', 'Both, because the source IP is in the pseudo-header', 'None'], answer: 2, explain: 'The address is in the IP header and in the UDP pseudo-header.' },
      { q: 'One\'s-complement add 0xFFFF + 0x0002. What is the 16-bit result?', options: ['0x0001', '0x0002', '0x10001', '0xFFFF'], answer: 1, explain: '0xFFFF + 0x0002 = 0x10001; the carry is added back: 0x0001 + 1 = 0x0002.' },
    ],
    practical: { task: 'One\'s-complement sum of the words 0x8000 and 0x9000: type the 16-bit result in hex.', accept: ['0x1001', '1001'], hint: '0x8000 + 0x9000 = 0x11000. Fold the carry.', explain: '0x1000 + 1 = 0x1001. The checksum would then be ~0x1001 = 0xEFFE.' },
  }),

  /* ------------------------------------------------------------------ 9 */
  L({
    id: 'm11-serialize', title: 'Packet serialization and parsing', level: 'intermediate',
    summary: 'Writing structures to bytes and reading them back safely: fixed wire formats, padding, bounds checks, and why casting a buffer to a struct is fragile.',
    prerequisites: ['m11-byteorder', 'm3-struct'],
    intro: [
      '**Serialization** turns values in memory into a sequence of bytes with an agreed **wire format**; **parsing** (deserialization) turns bytes back into values. Every protocol in this module is such a format: field N starts at byte offset X, is Y bytes long, and is big-endian.',
      'A C `struct` is not a wire format. The compiler may insert **padding** so that each member is aligned (a uint32_t at an offset divisible by 4 on x86-64), and multi-byte members are stored in host byte order. The program\'s `struct msg { uint8_t type; uint32_t seq; uint16_t len; }` is 12 bytes in memory (offsets 0, 4, 8) but the message is 7 bytes on the wire.',
      'The robust method writes and reads **field by field at explicit offsets**: `put_u32(buf + 1, seq)` stores the four bytes big-endian; `get_u32(buf + 1)` reads them back. It does not depend on the compiler, the CPU or alignment, and every access is visible.',
      'Parsing is where security bugs live. Data from the network is **untrusted**: a packet can be shorter than its header claims, a length field can be larger than the buffer, an offset can point outside it. Check the remaining length **before** every read and reject malformed input. Packet parsers in kernels, firewalls and capture tools have had many vulnerabilities from one missing check.',
      'The packet builder lab is a serializer you can watch: each step writes one field into the next bytes, and the table is the parse of those bytes. "As a C array" gives the finished packet as an initializer you can paste into a program.',
    ],
    terms: [
      { term: 'Serialization', meaning: 'Converting in-memory values to a byte sequence in a defined format.' },
      { term: 'Parsing / deserialization', meaning: 'Reading values back out of bytes, checking that the bytes are well formed.' },
      { term: 'Wire format', meaning: 'The exact byte layout of a message as transmitted: offsets, sizes and byte order of each field.' },
      { term: 'Padding', meaning: 'Unused bytes the compiler inserts between or after struct members to satisfy alignment.' },
      { term: 'Alignment', meaning: 'The requirement that a type be stored at an address that is a multiple of some number (4 for uint32_t on x86-64).' },
      { term: 'Packed struct', meaning: 'A struct declared with a compiler extension (gcc: __attribute__((packed))) to remove padding; not standard C.' },
      { term: 'TLV', meaning: 'Type-length-value: a flexible encoding where each item says its type and length (used in LLDP, BGP attributes, sFlow, IPv6 options).' },
    ],
    lab: { id: 'm11-packet', caption: 'Step through the serialization field by field, then open "As a C array". Change the data length and see which length fields (IPv4 total length, UDP length) and checksums change with it.' },
    program: { realOnly: true, note: 'Compiled with gcc and run for real: offsetof shows the padding in struct msg; serialize() writes 7 bytes with explicit offsets; parse() checks the length before reading and refuses a truncated buffer.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdint.h>
#include <stddef.h>
#include <string.h>

// A message header as the program uses it. The compiler may insert padding.
struct msg {
    uint8_t  type;
    uint32_t seq;
    uint16_t len;
};

// Wire format (fixed, big-endian, no padding): type(1) seq(4) len(2) = 7 bytes
#define WIRE_LEN 7

static size_t put_u8(uint8_t *p, uint8_t v)   { p[0] = v; return 1; }
static size_t put_u16(uint8_t *p, uint16_t v) { p[0] = v >> 8; p[1] = v & 0xff; return 2; }
static size_t put_u32(uint8_t *p, uint32_t v) {
    p[0] = v >> 24; p[1] = (v >> 16) & 0xff; p[2] = (v >> 8) & 0xff; p[3] = v & 0xff; return 4;
}
static uint16_t get_u16(const uint8_t *p) { return (uint16_t)(p[0] << 8 | p[1]); }
static uint32_t get_u32(const uint8_t *p) {
    return (uint32_t)p[0] << 24 | (uint32_t)p[1] << 16 | (uint32_t)p[2] << 8 | p[3];
}

// Serialize: write each field at its wire offset, in network byte order.
static size_t serialize(const struct msg *m, uint8_t *buf) {
    size_t off = 0;
    off += put_u8(buf + off, m->type);
    off += put_u32(buf + off, m->seq);
    off += put_u16(buf + off, m->len);
    return off;
}

// Parse: check the length first, then read each field from its offset.
static int parse(const uint8_t *buf, size_t n, struct msg *m) {
    if (n < WIRE_LEN) return -1;                // truncated: refuse, never read past n
    m->type = buf[0];
    m->seq = get_u32(buf + 1);
    m->len = get_u16(buf + 5);
    return 0;
}

int main(void) {
    printf("sizeof(struct msg) = %zu, offsets: type %zu, seq %zu, len %zu\\n", sizeof(struct msg),
           offsetof(struct msg, type), offsetof(struct msg, seq), offsetof(struct msg, len));
    printf("wire format = %d bytes\\n", WIRE_LEN);

    struct msg out = {.type = 2, .seq = 0x01020304, .len = 300};
    uint8_t buf[16];
    size_t n = serialize(&out, buf);
    printf("serialized %zu bytes:", n);
    for (size_t i = 0; i < n; i++) printf(" %02x", buf[i]);
    printf("\\n");

    struct msg in;
    if (parse(buf, n, &in) == 0)
        printf("parsed: type %u, seq 0x%08x, len %u\\n", in.type, (unsigned)in.seq, in.len);
    printf("parse of a 5-byte (truncated) buffer returns %d\\n", parse(buf, 5, &in));
    return 0;
}
` },
    internals: [
      'The output of this program (gcc 13.3 on x86-64, and gcc 12.2 in the sandbox): `sizeof(struct msg) = 12, offsets: type 0, seq 4, len 8`, then `serialized 7 bytes: 02 01 02 03 04 01 2c`. Struct layout is implementation-defined in C; on x86-64 Linux it follows the System V ABI, which gives these offsets.',
      'Protocol headers in system headers (`struct iphdr`, `struct udphdr`, `struct tcphdr` in Linux and glibc) are designed with no padding: fields are ordered so every member is naturally aligned. Overlaying them on a buffer (`struct iphdr *ip = (void *)(buf + 14)`) is common in kernels and fast-path code, which compile with options such as `-fno-strict-aliasing` and know the buffer alignment. In portable application code, copy out with memcpy or read field by field.',
      '`__attribute__((packed))` removes padding but makes members possibly misaligned; gcc then generates byte-wise access on CPUs that need it, and taking the address of a packed member gives a pointer that may not be safe to dereference (gcc warns with -Waddress-of-packed-member). Bit-fields are worse for wire formats: their bit order inside a byte is implementation-defined (lesson m3-bitfields).',
      'A safe parser is a cursor plus a remaining length: each read first checks `remaining >= n`, then advances both. Length fields inside the data are checked against what actually arrived (an IPv4 IHL of 15 means 60 bytes; is 60 ≤ the bytes received?), and against each other (IP total length ≥ header length). Fuzzers such as AFL and libFuzzer feed random bytes to parsers to find missing checks.',
      'Text formats (JSON, HTTP headers) trade compactness for readability; binary formats with schemas (Protocol Buffers, used by gNMI in network management) generate the serialization code. SONiC itself stores configuration as text in Redis but programs the ASIC with binary SAI attribute structures (Module 16).',
    ],
    experiments: [
      'Reorder the members of struct msg to uint32_t seq; uint16_t len; uint8_t type;. Predict sizeof and the offsets, then run.',
      'Add a uint16_t checksum field to the wire format (9 bytes) and to serialize() and parse(). Which offsets change?',
      'Call parse() with n = 7, 6 and 0. Which calls are refused?',
      'In the lab, add a VLAN tag and see every IPv4 field\'s offset move by 4. Why does a parser have to read the EtherType before it knows where IP starts?',
    ],
    debug: {
      brief: 'A receiver "parses" the 7-byte message by copying it over the struct. type is right, but seq comes out as 0x04012c00 and len as 0. The program prints `type 2, seq 0x04012c00, len 0`.',
      code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <arpa/inet.h>

struct msg {
    uint8_t  type;
    uint32_t seq;
    uint16_t len;
};

int main(void) {
    // 7 bytes as they arrive from the network: type 2, seq 0x01020304, len 300
    uint8_t wire[16] = {0x02, 0x01, 0x02, 0x03, 0x04, 0x01, 0x2c};

    struct msg m;
    memcpy(&m, wire, sizeof m);          // "parse" by copying the bytes over the struct
    printf("type %u, seq 0x%08x, len %u\\n", m.type, (unsigned)ntohl(m.seq), ntohs(m.len));
    return 0;
}
`,
      realOnly: true,
      hint: 'Where is seq inside struct msg, and where is it on the wire?',
      rootCause: 'In memory, seq is at offset 4 (after 3 padding bytes) and len at offset 8. On the wire seq starts at byte 1 and len at byte 5. memcpy puts wire bytes 4–7 (04 01 2c 00) into seq and bytes 8–9 (zeros) into len. The ntohl/ntohs calls are right, the offsets are not. With a 7-byte buffer instead of 16, the memcpy of sizeof m = 12 bytes would also read past the end of the data.',
      fix: 'Parse field by field from the wire offsets (`m.seq = get_u32(wire + 1); m.len = get_u16(wire + 5);`) after checking that at least 7 bytes arrived. Never copy a wire message over a struct unless the struct is designed for exactly that layout.',
    },
    quiz: [
      { q: 'On x86-64, what is sizeof(struct { uint8_t a; uint16_t b; uint8_t c; })?', options: ['4', '5', '6', '8'], answer: 2, explain: 'a at 0, one padding byte, b at 2–3, c at 4, then one trailing padding byte so the size is a multiple of the alignment 2: 6.' },
      { q: 'A parser receives 10 bytes and the IPv4 IHL says 15 (60 bytes). What should it do?', options: ['Read 60 bytes anyway', 'Treat the packet as malformed and drop it', 'Assume 20 bytes', 'Use the total length field instead'], answer: 1, explain: 'The header claims more bytes than arrived. Reading them would go past the buffer.' },
      { q: 'Why is writing put_u32(p, v) as four byte stores portable, while *(uint32_t *)p = htonl(v) is not?', options: ['It is faster', 'Byte stores have no alignment or aliasing requirements and fix the byte order explicitly', 'htonl is not standard', 'It is not more portable'], answer: 1, explain: 'p may be misaligned, and the cast accesses a char buffer through a uint32_t lvalue. Byte stores avoid both.' },
    ],
    practical: { task: 'The wire format is type(1) seq(4) len(2). At which byte offset does len start?', accept: ['5'], hint: '1 + 4.', explain: 'type is byte 0, seq bytes 1–4, len bytes 5–6.' },
  }),

  /* ------------------------------------------------------------------ 10 */
  L({
    id: 'm11-vlan', title: 'VLAN tagging (IEEE 802.1Q)', level: 'intermediate',
    summary: 'How a 4-byte tag splits one physical network into many virtual LANs, and how switches add and remove it.',
    prerequisites: ['m11-ethernet', 'm1-bitmask'],
    intro: [
      'A **VLAN** (virtual LAN) splits one switched network into separate broadcast domains: hosts in VLAN 10 and VLAN 20 can share switches and cables, but frames (including broadcasts like ARP) never cross from one VLAN to the other. Traffic between VLANs must go through a router. Companies use VLANs to separate departments, voice phones, guests and management.',
      'The VLAN is carried in an **802.1Q tag**, 4 bytes inserted between the source MAC and the EtherType. The first two bytes are the **TPID** 0x8100, sitting where the EtherType normally is, so a receiver sees "a tag follows". The next two are the **TCI**: 3 bits **PCP** (priority 0–7, for quality of service), 1 bit **DEI** (drop eligible), and 12 bits **VID**, the VLAN ID. Then comes the original EtherType.',
      'VID 0 means "no VLAN, priority only" and VID 4095 is reserved, so 4094 VLANs (1–4094) are usable. The tag makes the maximum frame 1522 bytes instead of 1518.',
      'Switch ports come in two kinds. An **access port** belongs to one VLAN and connects an ordinary host: frames from the host arrive untagged, the switch assigns them the port\'s VLAN, and removes the tag again before sending to the host. A **trunk port** carries many VLANs between switches (or to a server with virtual machines), with each frame tagged. Usually one **native VLAN** on a trunk is sent untagged.',
      'The packet builder starts with the tag switched on: step to the TPID and TCI fields and change VID and PCP. The program inserts and removes a tag in a byte array, the way a switch or the Linux VLAN driver does.',
    ],
    terms: [
      { term: 'VLAN', meaning: 'A virtual LAN: a separate broadcast domain on shared switches.' },
      { term: '802.1Q tag', meaning: 'A 4-byte field (TPID + TCI) inserted after the source MAC.' },
      { term: 'TPID', meaning: 'Tag protocol identifier: 0x8100 for 802.1Q (0x88A8 for the outer tag of 802.1ad QinQ).' },
      { term: 'TCI', meaning: 'Tag control information: PCP (3 bits), DEI (1 bit), VID (12 bits).' },
      { term: 'VID', meaning: 'VLAN identifier, 1–4094 usable.' },
      { term: 'PCP', meaning: 'Priority code point: 802.1p class of service 0–7.' },
      { term: 'Access port / trunk port', meaning: 'A port in one VLAN with untagged frames / a port carrying several VLANs with tagged frames.' },
      { term: 'Native VLAN', meaning: 'The VLAN whose frames cross a trunk untagged.' },
      { term: 'QinQ (802.1ad)', meaning: 'Stacking two tags, e.g. a provider tag outside a customer tag.' },
    ],
    lab: { id: 'm11-packet', props: { vlan: true }, caption: 'The tag is on. Step to the TPID and TCI and decode them. Set VID 4095, PCP 7, DEI 1 and read the TCI in hex. Untick the tag: which bytes disappear, and do any checksums change?' },
    program: { note: 'push_vlan() moves the bytes from offset 12 four places to the right (starting from the end, so nothing is overwritten) and writes TPID and TCI; pop_vlan() moves them back.', code: `#include <stdio.h>
#include <stdint.h>

#define MAX 32

void dump(const char *label, const uint8_t *f, int n) {
    printf("%-9s", label);
    for (int i = 0; i < n; i++) printf(" %02x", f[i]);
    printf("\\n");
}

// Insert an 802.1Q tag after the two MAC addresses (offset 12). Returns the new length.
int push_vlan(uint8_t *f, int n, int pcp, int dei, int vid) {
    for (int i = n - 1; i >= 12; i--) {    // move bytes 12.. right by 4, starting at the end
        f[i + 4] = f[i];
    }
    int tci = (pcp << 13) | (dei << 12) | vid;
    f[12] = 0x81;                          // TPID 0x8100
    f[13] = 0x00;
    f[14] = (uint8_t)(tci >> 8);
    f[15] = (uint8_t)tci;
    return n + 4;
}

// Remove the tag: move everything after it 4 bytes left.
int pop_vlan(uint8_t *f, int n) {
    for (int i = 12; i < n - 4; i++) {
        f[i] = f[i + 4];
    }
    return n - 4;
}

int main(void) {
    // an untagged example frame: dst MAC, src MAC, EtherType 0x0800, first IPv4 bytes
    uint8_t f[MAX] = {0x02, 0, 0, 0, 0, 0x02, 0x02, 0, 0, 0, 0, 0x01, 0x08, 0x00, 0x45, 0x00};
    int n = 16;
    dump("untagged", f, n);
    n = push_vlan(f, n, 5, 0, 100);
    dump("tagged", f, n);
    int tci = f[14] << 8 | f[15];
    printf("TPID 0x%02x%02x  PCP %d  DEI %d  VID %d  inner EtherType 0x%02x%02x\\n",
           f[12], f[13], tci >> 13, (tci >> 12) & 1, tci & 0xfff, f[16], f[17]);
    n = pop_vlan(f, n);
    dump("popped", f, n);
    return 0;
}
` },
    internals: [
      'The IP and UDP checksums do not change when a tag is added or removed: they do not cover the Ethernet header. Only the Ethernet FCS changes, and the NIC recomputes it anyway. That is why tagging is cheap.',
      'A switch keeps its MAC table per VLAN: the same MAC can appear in two VLANs on different ports, and an unknown-unicast or broadcast frame is flooded only to ports that are members of its VLAN. In SONiC, VLAN membership is configured in CONFIG_DB (VLAN and VLAN_MEMBER tables, tagging mode tagged/untagged) and programmed into the ASIC.',
      'Linux creates VLAN sub-interfaces with `ip link add link eth0 name eth0.100 type vlan id 100`. Most NICs insert and strip tags in hardware (VLAN offload), so a capture on the host may show packets without the tag that the wire carried; the tag is in the packet metadata instead (`skb->vlan_tci`).',
      'The PCP bits map to priority queues in switches. In data centres the DSCP field in the IP header is more often used for QoS because it survives routing, whereas the VLAN tag is replaced at every layer-3 hop.',
      'Moving bytes inside one buffer is the classic overlapping-copy problem. Shifting right must copy from the end backwards (or use `memmove`, which handles overlap); `memcpy` with overlapping source and destination is undefined behaviour in C.',
    ],
    experiments: [
      'In the program, change pcp to 7 and vid to 4094. Predict the TCI bytes before running.',
      'Add a second push_vlan() with TPID 0x88a8 to build a QinQ frame. What length is the frame now?',
      'In the lab, set VID 0 and PCP 5. What is such a frame called, and which VLAN does a switch put it in?',
      'Make the payload longer in the program (more bytes after 0x45 0x00) and check that push and pop still restore the original frame.',
    ],
    debug: {
      brief: 'This push_vlan() produces `02 00 00 00 00 02 02 00 00 00 00 01 81 00 00 64 08 00 45 00 08 00 45 00` for a 20-byte frame whose bytes 12–19 were 08 00 45 00 00 21 1c 46. The tag is right, but the IP header after it repeats. Step through the loop.',
      code: `#include <stdio.h>
#include <stdint.h>

int push_vlan(uint8_t *f, int n, int vid) {
    for (int i = 12; i < n; i++) {         // make room for the 4-byte tag
        f[i + 4] = f[i];
    }
    f[12] = 0x81;
    f[13] = 0x00;
    f[14] = (uint8_t)(vid >> 8);
    f[15] = (uint8_t)vid;
    return n + 4;
}

int main(void) {
    uint8_t f[32] = {0x02, 0, 0, 0, 0, 0x02, 0x02, 0, 0, 0, 0, 0x01, 0x08, 0x00, 0x45, 0x00, 0x00, 0x21, 0x1c, 0x46};
    int n = push_vlan(f, 20, 100);
    for (int i = 0; i < n; i++) printf("%02x ", f[i]);
    printf("\\n");
    return 0;
}
`,
      hint: 'When i = 16, has f[16] already been overwritten?',
      rootCause: 'Copying forwards with an overlapping destination 4 bytes ahead: f[16] = f[12] runs before f[16] is read, so when i reaches 16 the loop copies the already-moved 08 into f[20]. The first 4 bytes repeat forever (08 00 45 00 08 00 45 00 …) and the original bytes 16–19 are lost.',
      fix: 'Copy backwards, `for (int i = n - 1; i >= 12; i--) f[i + 4] = f[i];`, or use `memmove(f + 16, f + 12, n - 12);`. Also make sure the buffer has 4 spare bytes.',
    },
    quiz: [
      { q: 'A TCI is 0xA064. What are PCP, DEI and VID?', options: ['PCP 5, DEI 0, VID 100', 'PCP 10, DEI 0, VID 64', 'PCP 2, DEI 1, VID 100', 'PCP 5, DEI 1, VID 64'], answer: 0, explain: '0xA064 = 101 0 000001100100: PCP = 5, DEI = 0, VID = 0x064 = 100.' },
      { q: 'How many VLAN IDs can be assigned to user VLANs?', options: ['4096', '4095', '4094', '1024'], answer: 2, explain: '12 bits = 4096 values; 0 and 4095 are reserved.' },
      { q: 'A host sends an untagged frame into an access port in VLAN 30. What does the switch send out of a trunk port?', options: ['The same untagged frame', 'The frame with an 802.1Q tag, VID 30', 'Nothing: access traffic never goes to trunks', 'The frame with VID 1'], answer: 1, explain: 'The switch classifies it into VLAN 30 and tags it on the trunk (unless 30 is the trunk\'s native VLAN).' },
      { q: 'Does adding a VLAN tag change the IPv4 header checksum?', options: ['Yes', 'No'], answer: 1, explain: 'The tag is part of the Ethernet header, which the IP checksum does not cover. Only the FCS changes.' },
    ],
    practical: { task: 'Type the TCI in hex (4 digits) for PCP 0, DEI 0, VID 200.', accept: ['00c8', '0x00c8', 'c8', '0xc8'], hint: '200 = 0xC8 in the low 12 bits.', explain: '(0 << 13) | (0 << 12) | 200 = 0x00C8.' },
  }),

  /* ------------------------------------------------------------------ 11 */
  L({
    id: 'm11-l2switch', title: 'L2 switching and MAC address tables', level: 'intermediate',
    summary: 'How a learning switch fills its MAC table from source addresses and decides to forward, flood or filter by destination.',
    prerequisites: ['m11-ethernet'],
    intro: [
      'An Ethernet **switch** connects many devices and sends each frame only where it needs to go. It does this without any configuration, by **learning**: whenever a frame arrives on a port, the switch notes "this source MAC is reachable through this port" in its **MAC address table** (also called the FDB, forwarding database).',
      'Then it decides by the **destination** MAC. If the table knows the destination\'s port, the switch **forwards** the frame out of that one port. If not (**unknown unicast**), or if the destination is broadcast, it **floods** the frame out of every port except the one it came in on. If the destination is on the same port the frame arrived on, the switch **filters** it (drops it): it has already reached its segment.',
      'Learning makes flooding temporary. The first frame from A to B is flooded; when B answers, the switch learns B\'s port, and from then on A↔B traffic is forwarded only between their two ports. Entries **age out** if a MAC is not seen for a while (300 s is a common default), so a device that moved or left does not leave a stale entry forever; if a MAC appears on a new port, the entry moves.',
      'Flooding has a dark side: in a network with a **loop** (two paths between the same switches), a broadcast is flooded around the loop forever and multiplied at every switch, a **broadcast storm** that can take the network down in seconds. The **Spanning Tree Protocol** (STP) blocks ports to break loops; data centres instead use routed (layer-3) designs with ECMP.',
      'The lab is a 4-port switch with hosts A, B and C and a hub with D and E on port 4. Build your own frame sequence and watch each learn/forward/flood/filter decision and the MAC table.',
    ],
    terms: [
      { term: 'Switch (bridge)', meaning: 'A layer-2 device that forwards frames between ports by destination MAC address.' },
      { term: 'MAC address table / FDB', meaning: 'The switch\'s table of MAC → port (per VLAN), built by learning.' },
      { term: 'Learning', meaning: 'Recording the source MAC and ingress port of every received frame.' },
      { term: 'Forward / flood / filter', meaning: 'Send out of the one known port / out of all other ports / not at all.' },
      { term: 'Unknown unicast', meaning: 'A unicast frame whose destination MAC is not in the table yet; it is flooded.' },
      { term: 'Aging', meaning: 'Removing a table entry when its MAC has not been seen for the aging time.' },
      { term: 'Broadcast storm', meaning: 'Broadcast frames circulating and multiplying in a layer-2 loop.' },
      { term: 'STP', meaning: 'Spanning Tree Protocol: switches agree to block some ports so the active topology has no loops.' },
    ],
    lab: { id: 'm11-switch', props: { mode: 'mac' }, caption: 'Step the example sequence: flood, learn, forward, then D → E (flooded, since E is unknown) and E → D (filtered: both are on port 4). Clear it and build your own sequence: how many frames does it take until nothing is flooded any more?' },
    program: { note: 'The same algorithm in C with arrays: learn the source, look up the destination, then flood, filter or forward. The output lines match the lab\'s example sequence.', code: `#include <stdio.h>
#include <stdint.h>

#define PORTS 4
#define TABLE 8

// MAC table: the last byte of each example MAC is enough to tell hosts apart here
int mac_addr[TABLE];
int mac_port[TABLE];
int entries = 0;

int find(int mac) {
    for (int i = 0; i < entries; i++) {
        if (mac_addr[i] == mac) return i;
    }
    return -1;
}

void receive(int in_port, int src, int dst) {
    printf("frame %02x -> %02x on port %d: ", src, dst, in_port);
    // 1. learn: the source MAC lives behind the ingress port
    int s = find(src);
    if (s < 0 && entries < TABLE) {
        mac_addr[entries] = src;
        mac_port[entries] = in_port;
        entries++;
    } else if (s >= 0) {
        mac_port[s] = in_port;           // refresh (or move)
    }
    // 2. forward: look up the destination MAC
    int d = dst == 0xff ? -1 : find(dst);
    if (d < 0) {
        printf("flood to");
        for (int p = 1; p <= PORTS; p++) {
            if (p != in_port) printf(" %d", p);
        }
        printf("\\n");
    } else if (mac_port[d] == in_port) {
        printf("filter (destination is on the same port)\\n");
    } else {
        printf("forward to %d\\n", mac_port[d]);
    }
}

int main(void) {
    // example hosts: 0a on port 1, 0b on port 2, 0c on port 3; 0d and 0e behind a hub on port 4
    receive(1, 0x0a, 0x0b);
    receive(2, 0x0b, 0x0a);
    receive(1, 0x0a, 0x0b);
    receive(4, 0x0d, 0x0e);
    receive(4, 0x0e, 0x0d);
    receive(3, 0x0c, 0xff);
    printf("MAC table:\\n");
    for (int i = 0; i < entries; i++) {
        printf("  02:00:00:00:00:%02x  port %d\\n", mac_addr[i], mac_port[i]);
    }
    return 0;
}
` },
    internals: [
      'Real switch ASICs do the learn and the lookup in hardware at line rate, typically with a hash table keyed by (VLAN, MAC) holding tens of thousands to hundreds of thousands of entries. Hardware learning raises an event to the CPU so software (in SONiC, the FDB syncd/orchagent path) can keep a copy; `show mac` lists it.',
      'When the table is full, new MACs cannot be learned and frames to them are flooded. Attackers exploit this with MAC flooding (sending frames from thousands of fake source MACs) to turn a switch into a hub and sniff traffic. Port security limits how many MACs a port may learn.',
      'The Linux kernel contains a software switch, the **bridge**: `ip link add br0 type bridge`, add ports with `ip link set eth1 master br0`, and inspect the FDB with `bridge fdb show`. Its default ageing time is 300 s. Virtual machines and containers are commonly connected this way.',
      'Learning uses only the source address; that is the essential trick. A host that only receives and never sends would stay unknown and all its traffic would be flooded, which is why silent receivers (some multicast or storage hosts) cause unexpected flooding until they send something.',
    ],
    experiments: [
      'In the lab, clear the sequence and send C → broadcast first. Which ports get it, and what does the switch learn?',
      'Send A → D, then D → A, then A → E. Why is the last frame still flooded?',
      'In the program, add receive(3, 0x0a, 0x0b): host A has moved to port 3. What does the table show afterwards?',
      'Reduce TABLE to 3 in the program. What happens to the frames of the hosts that cannot be learned?',
    ],
    debug: {
      brief: 'This switch filters every frame, even A → B where A is on port 1 and B on port 2. Run it and compare with the correct program.',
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
      rootCause: 'It learns the **destination** MAC on the **ingress** port: "B is on port 1". The lookup then finds B on the port the frame came in on and filters it. Every frame is dropped. The correct rule is: learn the source, look up the destination.',
      fix: 'Learn `src` (not `dst`) with in_port, and flood when the destination is not in the table.',
    },
    quiz: [
      { q: 'The table is empty. A (port 1) sends to B. Which ports does the frame go out of on a 4-port switch?', options: ['Port 2 only', 'Ports 2, 3 and 4', 'All ports including 1', 'None'], answer: 1, explain: 'B is unknown, so it is flooded to every port except the ingress port.' },
      { q: 'From which field of a frame does a switch learn?', options: ['Destination MAC', 'Source MAC', 'EtherType', 'Source IP'], answer: 1, explain: 'The source MAC tells the switch where that host is.' },
      { q: 'After A → B and B → A, what happens to the next A → B frame?', options: ['Flooded', 'Forwarded only to B\'s port', 'Filtered', 'Sent to the router'], answer: 1, explain: 'Both MACs have been learned.' },
      { q: 'Why can a loop in a switched network bring it down?', options: ['MAC tables overflow', 'Flooded broadcasts circulate and multiply without a TTL', 'Frames get longer each hop', 'Switches crash on duplicate MACs'], answer: 1, explain: 'Ethernet frames have no TTL, so a broadcast in a loop never dies and is copied at every switch.' },
    ],
    practical: { task: 'A frame arrives on port 2 and its destination MAC is in the table on port 2. Type the switch\'s action: forward, flood or filter.', accept: ['filter', 'drop', 'filtered'], hint: 'Where is the destination relative to where the frame came from?', explain: 'The destination is on the segment the frame came from, so the switch drops it.' },
    revisitedIn: ['m11-vxlan-sflow'],
  }),

  /* ------------------------------------------------------------------ 12 */
  L({
    id: 'm11-lpm', title: 'L3 routing and longest prefix match', level: 'intermediate',
    summary: 'How a router picks the route for a destination: every route that matches, the longest prefix wins.',
    prerequisites: ['m11-ip'],
    intro: [
      'A **router** forwards IP packets between networks. For each packet it looks up the destination address in its **routing table** (forwarding table), a list of **routes**: a prefix such as 10.1.0.0/16 and what to do with matching packets, usually "send to **next hop** 10.0.0.2 via interface eth0", or "deliver directly on eth1" for a connected network.',
      'Several routes can match the same destination: 10.1.2.3 matches 10.1.2.0/24, 10.1.0.0/16, 10.0.0.0/8 and the **default route** 0.0.0.0/0 (which matches everything). The rule is **longest prefix match** (LPM): the matching route with the most prefix bits wins, because it is the most specific. The default route is used only when nothing else matches.',
      'Matching is the same AND you used for subnets: a route prefix/len matches when `(dst & mask(len)) == prefix`. The lab checks every route this way and keeps the longest match so far.',
      'Routes come from three places: **connected** routes for networks the router has an interface in, **static** routes typed by an administrator, and **dynamic** routes learned from routing protocols such as OSPF and BGP (next lesson). After the lookup, the router decrements TTL, fixes the IPv4 checksum, uses ARP to find the next hop\'s MAC, and sends the packet out with a new Ethernet header.',
      'On Linux, `ip route` lists the table and `ip route get 10.1.2.3` performs a lookup and shows the chosen route. In a switch ASIC the same lookup happens in hardware for every packet, in a few hundred nanoseconds.',
    ],
    terms: [
      { term: 'Router', meaning: 'A layer-3 device that forwards packets between networks based on the destination IP.' },
      { term: 'Routing table / FIB', meaning: 'The list of routes used for forwarding (forwarding information base).' },
      { term: 'Route', meaning: 'A prefix plus a next hop and/or outgoing interface.' },
      { term: 'Next hop', meaning: 'The neighbouring router a packet is handed to.' },
      { term: 'Longest prefix match', meaning: 'Choosing, among all matching routes, the one with the longest prefix length.' },
      { term: 'Default route', meaning: '0.0.0.0/0 (::/0 in IPv6): matches every destination, used when nothing more specific does.' },
      { term: 'Connected / static / dynamic route', meaning: 'From an interface\'s own subnet / configured by hand / learned by a routing protocol.' },
      { term: 'ECMP', meaning: 'Equal-cost multi-path: several next hops for one route; flows are spread across them by a hash.' },
    ],
    lab: { id: 'm11-route', props: { mode: 'lpm' }, caption: 'Look up 10.1.2.3, 10.1.9.9, 10.200.0.1 and 203.0.113.5 and step through the table. Then delete the default route and look up 203.0.113.5 again, or add a /32 host route for 10.1.2.3.' },
    program: { note: 'A linear LPM over four routes, the same table as the lab. Real routers use a trie or a TCAM instead of a loop, but must return the same answer.', code: `#include <stdio.h>
#include <stdint.h>

#define ROUTES 4

uint32_t prefix[ROUTES] = {0x00000000, 0x0a000000, 0x0a010000, 0x0a010200};
int plen[ROUTES]        = {0,          8,          16,         24};
const char *nexthop[ROUTES] = {"192.0.2.254 (default)", "10.255.0.1", "10.0.0.2", "eth1 (connected)"};

uint32_t mask(int len) { return len == 0 ? 0 : 0xFFFFFFFFu << (32 - len); }

// Linear longest-prefix match: check every route, keep the longest that matches.
int lookup(uint32_t dst) {
    int best = -1;
    for (int i = 0; i < ROUTES; i++) {
        if ((dst & mask(plen[i])) == prefix[i]) {
            if (best < 0 || plen[i] > plen[best]) best = i;
        }
    }
    return best;
}

void route(int a, int b, int c, int d) {
    uint32_t dst = (uint32_t)a << 24 | (uint32_t)b << 16 | (uint32_t)c << 8 | (uint32_t)d;
    int r = lookup(dst);
    printf("%u.%u.%u.%u -> ", a, b, c, d);
    if (r < 0) printf("no route\\n");
    else printf("/%d via %s\\n", plen[r], nexthop[r]);
}

int main(void) {
    route(10, 1, 2, 3);
    route(10, 1, 9, 9);
    route(10, 200, 0, 1);
    route(203, 0, 113, 5);
    return 0;
}
` },
    internals: [
      'A linear scan costs O(n) per packet, far too slow for a full Internet table (around a million IPv4 routes in 2024 BGP tables). Software routers use tries: a binary trie walks the destination bit by bit, remembering the last node that held a route; compressed variants skip runs of bits. The Linux kernel uses an **LC-trie** (level-compressed trie) for IPv4 (`net/ipv4/fib_trie.c`). Module 7\'s trie lesson (m7-trie) builds the basic structure.',
      'Switch ASICs use **TCAM**, ternary content-addressable memory: every entry stores a value and a mask, and all entries are compared in parallel in one cycle. Entries are sorted so longer prefixes come first; the first hit is the longest match. TCAM is fast but power-hungry and small, so many ASICs use algorithmic LPM in SRAM for the bulk of routes (Module 15).',
      'Route selection before the FIB: if two protocols offer the same prefix, the router prefers the more trusted source (administrative distance in Cisco terms; in Linux, the `metric`/priority and the routing daemon decide). LPM only compares **different** prefix lengths; it never chooses between two routes to the same prefix.',
      'With ECMP, a route has several next hops. Hashing the 5-tuple keeps every packet of one flow on the same path (no reordering) while different flows spread out; data-centre fabrics depend on this, and VXLAN puts a hash in its UDP source port so ECMP works for tunnelled traffic too.',
      'A route whose prefix has host bits set (10.1.2.3/16) is invalid: the kernel rejects `ip route add 10.1.2.3/16 …` with "Invalid prefix for given prefix length". The lab clears the bits and marks the route with *.',
    ],
    experiments: [
      'In the lab, add `10.1.2.3/32 via 10.0.0.9` and look up 10.1.2.3. Which route wins now, and would 10.1.2.4 use it?',
      'Delete the 10.0.0.0/8 line and look up 10.200.0.1. Which route is used?',
      'Reorder the lines in the lab. Does the result change? Why not?',
      'In the program, add a fifth route 10.1.2.128/25 and route 10.1.2.200 and 10.1.2.3.',
    ],
    debug: {
      brief: 'This lookup sends every destination to the default route, even 10.1.2.3, which has a /24 in the table. Find the logic error.',
      code: `#include <stdio.h>
#include <stdint.h>

uint32_t prefix[4] = {0x00000000, 0x0a000000, 0x0a010000, 0x0a010200};
int plen[4] = {0, 8, 16, 24};

uint32_t mask(int len) { return len == 0 ? 0 : 0xFFFFFFFFu << (32 - len); }

int lookup(uint32_t dst) {
    for (int i = 0; i < 4; i++) {
        if ((dst & mask(plen[i])) == prefix[i]) return i;   // found a match
    }
    return -1;
}

int main(void) {
    printf("10.1.2.3 -> /%d\\n", plen[lookup(0x0a010203)]);
    printf("10.1.9.9 -> /%d\\n", plen[lookup(0x0a010909)]);
    return 0;
}
`,
      hint: 'The default route is first in the table. What does the loop do when it finds a match?',
      rootCause: 'It returns the **first** matching route instead of the longest. 0.0.0.0/0 matches every address and is checked first, so it always wins. The result depends on the order of the table, which a correct LPM never does.',
      fix: 'Keep scanning and remember the best match: `if (match && (best < 0 || plen[i] > plen[best])) best = i;`. (Alternatively sort the table by prefix length, longest first, and then the first match is correct; that is how TCAMs are organised.)',
    },
    quiz: [
      { q: 'Routes: 0.0.0.0/0, 172.16.0.0/12, 172.16.4.0/22. Which route does 172.16.5.9 use?', options: ['0.0.0.0/0', '172.16.0.0/12', '172.16.4.0/22', 'None'], answer: 2, explain: '172.16.5.9 is in 172.16.4.0–172.16.7.255, so the /22 matches; it is the longest of the three matches.' },
      { q: 'Same table. Which route does 172.31.0.1 use?', options: ['0.0.0.0/0', '172.16.0.0/12', '172.16.4.0/22', 'None'], answer: 1, explain: '172.16.0.0/12 spans 172.16.0.0–172.31.255.255.' },
      { q: 'A table has no default route and nothing matches. What happens to the packet?', options: ['It is flooded', 'It is dropped and an ICMP destination unreachable may be sent', 'It goes to the first route', 'It is sent back'], answer: 1, explain: 'No route means drop; routers usually send ICMP "network unreachable", local senders get ENETUNREACH.' },
      { q: 'What does a TCAM compare in one step?', options: ['One entry', 'Every entry, in parallel', 'Only /24 entries', 'The MAC address'], answer: 1, explain: 'All entries compare at once; a priority encoder picks the first (longest) hit.' },
    ],
    practical: { task: 'Routes 10.0.0.0/8 and 10.64.0.0/10. Does 10.100.1.1 match the /10? Answer yes or no.', accept: ['yes', 'y'], hint: '/10 keeps the top 2 bits of the second byte. 64 = 01xx xxxx.', explain: '100 = 0110 0100: its top two bits are 01, like 64, so 10.100.1.1 is in 10.64.0.0/10 (10.64.0.0–10.127.255.255).' },
  }),

  /* ------------------------------------------------------------------ 13 */
  L({
    id: 'm11-ospf-bgp', title: 'Routing protocols: OSPF and BGP', level: 'advanced',
    summary: 'How routers fill their tables automatically: OSPF floods the topology and runs Dijkstra; BGP passes paths between networks and picks the best by policy.',
    prerequisites: ['m11-lpm', 'm7-dijkstra'],
    intro: [
      'Typing static routes into hundreds of routers does not scale, and static routes do not react when a link fails. **Routing protocols** let routers tell each other which networks they can reach and recompute routes automatically. Two families matter most: **link-state** protocols inside one organization (OSPF, IS-IS) and the **path-vector** protocol BGP between organizations and, increasingly, inside data centres.',
      '**OSPF** (Open Shortest Path First) routers first become neighbours by exchanging Hello packets on each link. Each router then describes its own links and their **costs** in a **link-state advertisement** (LSA) and floods it to every router in the **area**. Every router ends up with the same map of the network, the **link-state database**, and runs **Dijkstra\'s shortest-path algorithm** with itself as the source. The result is a shortest-path tree; the first hop on each path becomes the next hop in the routing table.',
      'The lab is Module 7\'s Dijkstra visualizer: read the vertices as routers and the weights as OSPF link costs. When a link fails, the routers next to it flood new LSAs and everyone reruns SPF, typically converging in well under a second with tuned timers.',
      '**BGP** (Border Gateway Protocol) connects **autonomous systems** (AS): networks under one administration, each with an AS number. BGP neighbours talk over TCP port 179 and announce prefixes together with **path attributes**, most importantly the **AS_PATH**, the list of ASes the announcement passed through. A router that sees its own AS in a path rejects it, which prevents loops. Each router stores all the paths it receives and selects one **best path** per prefix through a fixed sequence of tie-breakers.',
      'The program runs a simplified best-path selection: highest LOCAL_PREF (local policy), shortest AS_PATH, lowest ORIGIN, lowest MED (only between paths from the same neighbouring AS), eBGP over iBGP, lowest IGP cost to the next hop, lowest router ID. Policy comes first: operators steer traffic mainly with LOCAL_PREF, not with path length.',
    ],
    terms: [
      { term: 'Routing protocol', meaning: 'A protocol routers use to exchange reachability information and build routing tables automatically.' },
      { term: 'OSPF', meaning: 'Open Shortest Path First: a link-state interior protocol using Dijkstra (IP protocol 89).' },
      { term: 'LSA / LSDB', meaning: 'Link-state advertisement: one router\'s description of its links / the database of all LSAs in an area.' },
      { term: 'SPF', meaning: 'Shortest path first: Dijkstra\'s algorithm run over the LSDB.' },
      { term: 'Cost', meaning: 'An OSPF link metric; often reference bandwidth ÷ interface bandwidth.' },
      { term: 'Autonomous system (AS)', meaning: 'A network under one routing policy, identified by an AS number.' },
      { term: 'BGP', meaning: 'Border Gateway Protocol: a path-vector protocol over TCP 179 that exchanges prefixes with path attributes.' },
      { term: 'eBGP / iBGP', meaning: 'BGP between different ASes / between routers of the same AS.' },
      { term: 'AS_PATH, LOCAL_PREF, MED', meaning: 'BGP attributes: ASes traversed / local preference (higher wins, stays inside the AS) / multi-exit discriminator (lower wins, a hint from the neighbour).' },
      { term: 'Convergence', meaning: 'The process (and time) until all routers agree on new routes after a change.' },
    ],
    lab: { id: 'graph', props: { algo: 'dijkstra' }, caption: 'Read the graph as OSPF routers and link costs. Pick a source router and step through SPF: the finalized distances are the route costs, and the first edge of each shortest path is the next hop that router installs.' },
    program: { note: 'A simplified BGP best-path selection over four example paths to 203.0.113.0/24 (AS numbers from the documentation range 64496–64511). Each comparison prints which rule decided it.', code: `#include <stdio.h>

#define PATHS 4

// Candidate BGP paths to the same prefix 203.0.113.0/24 (example values)
const char *peer[PATHS] = {"R1 (AS 64501)", "R2 (AS 64502)", "R3 (AS 64502)", "R4 (iBGP)"};
int neighbor_as[PATHS] = {64501, 64502, 64502, 64503}; // first AS in each AS_PATH
int local_pref[PATHS] = {100, 100, 100, 100};
int as_path_len[PATHS] = {3, 2, 2, 2};
int origin[PATHS] = {0, 0, 0, 0};        // 0 = IGP, 1 = EGP, 2 = incomplete
int med[PATHS] = {0, 50, 20, 0};
int ebgp[PATHS] = {1, 1, 1, 0};          // learned from an external peer?
int igp_cost[PATHS] = {10, 10, 10, 5};   // cost to reach the BGP next hop
int router_id[PATHS] = {1, 2, 3, 4};

// Return 1 if path a is better than path b. Simplified best-path order:
// highest LOCAL_PREF, shortest AS_PATH, lowest ORIGIN, lowest MED (same neighbour AS only),
// eBGP over iBGP, lowest IGP cost to the next hop, lowest router ID.
int better(int a, int b, int verbose) {
    const char *why;
    int r;
    if (local_pref[a] != local_pref[b]) { r = local_pref[a] > local_pref[b]; why = "LOCAL_PREF"; }
    else if (as_path_len[a] != as_path_len[b]) { r = as_path_len[a] < as_path_len[b]; why = "AS_PATH length"; }
    else if (origin[a] != origin[b]) { r = origin[a] < origin[b]; why = "ORIGIN"; }
    else if (neighbor_as[a] == neighbor_as[b] && med[a] != med[b]) { r = med[a] < med[b]; why = "MED"; }
    else if (ebgp[a] != ebgp[b]) { r = ebgp[a]; why = "eBGP over iBGP"; }
    else if (igp_cost[a] != igp_cost[b]) { r = igp_cost[a] < igp_cost[b]; why = "IGP cost"; }
    else { r = router_id[a] < router_id[b]; why = "router ID"; }
    if (verbose) printf("  %s vs %s: %s wins on %s\\n", peer[a], peer[b], r ? peer[a] : peer[b], why);
    return r;
}

int main(void) {
    int best = 0;
    for (int i = 1; i < PATHS; i++) {
        if (better(i, best, 1)) best = i;
    }
    printf("best path: via %s\\n", peer[best]);
    return 0;
}
` },
    internals: [
      'OSPF details: routers on a shared segment elect a designated router to reduce flooding; Hello and dead intervals default to 10 s and 40 s on broadcast links; large networks are split into areas around a backbone area 0, with area border routers summarizing between them. Cost is commonly reference bandwidth ÷ link bandwidth with a 100 Mbit/s reference by default in many implementations, so administrators raise the reference so 10G and 100G links do not all get cost 1.',
      'BGP\'s real decision process is longer than the program\'s, and implementations add steps (for example weight first and a preference for locally originated routes, and further tie-breakers after router ID). MED is compared only between paths from the same neighbouring AS by default, which makes the comparison non-transitive: the best path can depend on the order paths are compared. Implementations offer "deterministic MED" grouping to fix that.',
      'iBGP does not re-advertise routes learned from one iBGP peer to another, to prevent loops inside an AS; so iBGP needs a full mesh or **route reflectors**. Large data centres (RFC 7938) run eBGP on every link instead, one AS per rack or tier, with ECMP over equal paths. SONiC follows this design: its routing stack is **FRR** (bgpd, ospfd, zebra), and fpmsyncd copies the routes zebra selects into the APPL_DB, from where they are programmed into the ASIC (Module 16).',
      'Path-vector vs link-state: an OSPF router knows the whole topology of its area; a BGP router only knows, per prefix, the paths its neighbours chose to tell it, filtered by policy. That is what lets BGP scale to the whole Internet and express business relationships (customers, peers, transit providers), and also why a mistaken announcement can propagate widely (route leaks, prefix hijacks; RPKI validates origins).',
      'Neither protocol forwards packets. They compute routes; the router installs the winners into the FIB, and the LPM of lesson m11-lpm does the per-packet work.',
    ],
    experiments: [
      'In the lab, step Dijkstra from different sources. Is the path from A to D the same as the path from D to A on an undirected graph?',
      'In the program, set local_pref[3] = 200. Which path wins now, and at which step is it decided?',
      'Set med[1] = 10 in the program. Does R2 now beat R3? And what if R1 also had AS_PATH length 2?',
      'Change neighbor_as[2] to 64504 so R2 and R3 come from different ASes. Is MED still compared?',
    ],
    debug: {
      brief: 'A company wants all traffic to leave through ISP-A and sets LOCAL_PREF 200 on its routes (100 on ISP-B). The router still picks ISP-B. Read the comparison order.',
      code: `#include <stdio.h>

const char *peer[2] = {"ISP-A (primary)", "ISP-B (backup)"};
int local_pref[2] = {200, 100};          // policy: prefer ISP-A
int as_path_len[2] = {4, 2};

int better(int a, int b) {
    if (as_path_len[a] != as_path_len[b]) return as_path_len[a] < as_path_len[b];
    if (local_pref[a] != local_pref[b]) return local_pref[a] > local_pref[b];
    return a < b;
}

int main(void) {
    int best = better(1, 0) ? 1 : 0;
    printf("best: %s\\n", peer[best]);
    return 0;
}
`,
      hint: 'Which attribute does the code compare first?',
      rootCause: 'The code compares AS_PATH length before LOCAL_PREF. ISP-B\'s path is shorter (2 vs 4), so it wins before local preference is ever looked at. In BGP, LOCAL_PREF (local policy) is evaluated before AS_PATH length precisely so operators can override path length.',
      fix: 'Compare LOCAL_PREF first, then AS_PATH length: swap the two if statements. ISP-A then wins on LOCAL_PREF.',
    },
    quiz: [
      { q: 'Which algorithm does every OSPF router run over its link-state database?', options: ['Bellman-Ford', 'Dijkstra', 'Kruskal', 'BFS'], answer: 1, explain: 'OSPF = Open Shortest Path First, Dijkstra\'s SPF with the router as the source.' },
      { q: 'A BGP router receives a path whose AS_PATH contains its own AS number. What does it do?', options: ['Prefers it', 'Rejects it (loop)', 'Lowers its LOCAL_PREF', 'Forwards it to iBGP peers only'], answer: 1, explain: 'Seeing its own AS means the announcement has been through this AS already: a loop.' },
      { q: 'Two paths: LOCAL_PREF 100 with AS_PATH length 1, and LOCAL_PREF 150 with AS_PATH length 5. Which wins?', options: ['The first (shorter path)', 'The second (higher LOCAL_PREF)', 'Neither: ECMP', 'It depends on MED'], answer: 1, explain: 'LOCAL_PREF is compared before AS_PATH length.' },
      { q: 'Which transport does BGP use?', options: ['UDP port 179', 'TCP port 179', 'IP protocol 89', 'ICMP'], answer: 1, explain: 'BGP sessions run over TCP port 179; OSPF runs directly over IP (protocol 89).' },
    ],
    practical: { task: 'With a reference bandwidth of 100 Gbit/s, what is the OSPF cost of a 10 Gbit/s link? Type the number.', accept: ['10'], hint: 'cost = reference ÷ link bandwidth.', explain: '100 / 10 = 10. With the old 100 Mbit/s reference, 10G and 100G links would both get cost 1.' },
  }),

  /* ------------------------------------------------------------------ 14 */
  L({
    id: 'm11-vxlan-sflow', title: 'Overlays and monitoring: VXLAN and sFlow', level: 'advanced',
    summary: 'VXLAN carries layer-2 frames across a routed network inside UDP; sFlow samples packets to show what traffic flows through a switch.',
    prerequisites: ['m11-l2switch', 'm11-layers'],
    intro: [
      'Data-centre networks are usually built as a routed IP fabric (the **underlay**): simple, scalable, with ECMP. But tenants and virtual machines often need to share a layer-2 segment across racks, and the 4094 VLAN IDs are too few for a cloud. **VXLAN** (Virtual eXtensible LAN, RFC 7348) solves both by building an **overlay**: Ethernet frames are wrapped in UDP/IP and routed across the underlay.',
      'A **VTEP** (VXLAN tunnel endpoint), in a hypervisor or a top-of-rack switch, takes the tenant\'s frame, prepends an 8-byte **VXLAN header** containing a 24-bit **VNI** (VXLAN network identifier, about 16 million segments), then an outer UDP header (destination port 4789), an outer IPv4 header from its own IP to the remote VTEP\'s IP, and an outer Ethernet header for the next underlay hop. The remote VTEP strips all of it and delivers the original frame.',
      'The added headers cost **50 bytes** (14 + 20 + 8 + 8) with IPv4 and no VLAN tag. A tenant sending full 1500-byte IP packets therefore needs an underlay MTU of at least 1550, or the tenant MTU must drop to 1450. The lab adds the outer headers one by one and checks the MTU.',
      'Monitoring a switch that forwards billions of packets per second cannot mean capturing everything. **sFlow** samples instead: the switch picks on average **1 in N** packets at random, copies the first bytes of each sampled packet (typically 128) with its input/output ports, and sends these samples in UDP datagrams (port 6343) to a **collector**, together with periodic interface counters. Multiplying by N estimates the totals: which hosts, protocols and ports use the bandwidth.',
      'The program builds a VXLAN header for VNI 5000, computes the outer packet size, and runs a 1-in-16 random sampler over 320 packets to show that the estimate is close to, but not exactly, the truth.',
    ],
    terms: [
      { term: 'Underlay / overlay', meaning: 'The physical routed network / the virtual network built on top of it with tunnels.' },
      { term: 'VXLAN', meaning: 'An overlay that carries Ethernet frames in UDP (port 4789), RFC 7348.' },
      { term: 'VTEP', meaning: 'VXLAN tunnel endpoint: the device that encapsulates and decapsulates.' },
      { term: 'VNI', meaning: 'VXLAN network identifier: 24 bits naming the virtual layer-2 segment.' },
      { term: 'EVPN', meaning: 'Ethernet VPN: BGP used as the control plane to tell VTEPs which MACs/IPs are behind which VTEP.' },
      { term: 'sFlow', meaning: 'A sampling-based monitoring protocol: random 1-in-N packet samples plus counters, sent to a collector on UDP 6343.' },
      { term: 'Sampling rate', meaning: 'N in "1 in N": on average one sample per N packets.' },
      { term: 'Collector', meaning: 'The server that receives sFlow datagrams and computes traffic statistics.' },
    ],
    lab: { id: 'm11-encap', props: { mode: 'vxlan' }, caption: 'Step a tenant frame through a VTEP: the VXLAN header with your VNI, outer UDP, outer IPv4 and outer Ethernet. Lower the data size until the outer packet fits a 1500-byte underlay MTU. What is the largest tenant IP packet that fits?' },
    program: { note: 'The 8 VXLAN header bytes for VNI 5000 (0x001388), the size arithmetic, and a model of 1-in-N random sampling with a fixed pseudo-random sequence, so every run gives the same numbers.', code: `#include <stdio.h>
#include <stdint.h>

// VXLAN header (RFC 7348): flags(8) reserved(24) VNI(24) reserved(8)
void vxlan_header(uint8_t *h, uint32_t vni) {
    h[0] = 0x08;                    // I flag: the VNI field is valid
    h[1] = 0; h[2] = 0; h[3] = 0;
    h[4] = (uint8_t)(vni >> 16);
    h[5] = (uint8_t)(vni >> 8);
    h[6] = (uint8_t)vni;
    h[7] = 0;
}

uint32_t rng = 12345;               // a tiny deterministic pseudo-random generator (LCG)
uint32_t next_random(void) {
    rng = rng * 1103515245u + 12345u;
    return (rng >> 16) & 0x7fff;
}

int main(void) {
    uint8_t h[8];
    vxlan_header(h, 5000);
    printf("VXLAN header for VNI 5000:");
    for (int i = 0; i < 8; i++) printf(" %02x", h[i]);
    printf("\\n");
    uint32_t vni = (uint32_t)h[4] << 16 | (uint32_t)h[5] << 8 | h[6];
    printf("decoded VNI %u (24 bits: up to %u networks)\\n", vni, (1u << 24) - 1);
    int inner = 14 + 1500;          // inner Ethernet header + a full 1500-byte IP packet
    printf("outer IP packet: %d + 8 VXLAN + 8 UDP + 20 IPv4 = %d bytes\\n", inner, inner + 36);

    // sFlow-style packet sampling: sample each packet with probability 1/N
    int N = 16, packets = 320, samples = 0;
    for (int i = 0; i < packets; i++) {
        if (next_random() % N == 0) samples++;
    }
    printf("sFlow 1-in-%d: %d samples from %d packets, estimate %d packets\\n", N, samples, packets, samples * N);
    return 0;
}
` },
    internals: [
      'How does a VTEP know which remote VTEP has a MAC? The original VXLAN used **flood and learn**: unknown and broadcast frames are sent to every VTEP of the VNI (by underlay multicast or head-end replication to a list), and VTEPs learn inner source MAC → outer source IP, exactly like a switch learns MAC → port. Modern fabrics use **BGP EVPN** instead: VTEPs announce their local MACs and IPs as BGP routes, which removes most flooding and allows ARP suppression. SONiC supports VXLAN with EVPN through FRR.',
      'The outer UDP source port is a hash of the inner frame\'s headers. Underlay routers doing ECMP hash the outer 5-tuple, so different inner flows take different paths, while one inner flow stays on one path. The UDP checksum is usually 0 over IPv4, which RFC 7348 allows.',
      'On Linux: `ip link add vxlan100 type vxlan id 100 dstport 4789 local 192.0.2.1 remote 198.51.100.7`, then add it to a bridge. If `dstport` is omitted, the Linux kernel uses its historical default 8472 (from before IANA assigned 4789) and iproute2 warns about it, a common interoperability surprise.',
      'sFlow accuracy: with c samples the relative error of an estimate is roughly ±196·√(1/c) percent at 95% confidence (from the sFlow sampling theory). 15 samples gives about ±50%, which is why the program\'s estimate of 240 for 320 packets is not suspicious; thousands of samples give a few percent. Sampling must be random, not every Nth packet, or periodic traffic can be missed or over-counted.',
      'In a switch, sampling is done by the ASIC (it marks every Nth packet on average using a hardware random generator and copies it to the CPU); the agent on the CPU (in SONiC, **hsflowd**) builds sFlow v5 datagrams. NetFlow/IPFIX is the flow-based alternative: the device keeps per-flow counters and exports flow records.',
    ],
    experiments: [
      'In the lab, set the data size so the inner IP packet is exactly 1450 bytes. Does the outer packet fit in 1500?',
      'Set the VNI to 16777215 and then 16777216 in the lab. What happens to the value, and why?',
      'In the program, change N to 8 and then 32 (keep the packet count). How do the sample count and the estimate change?',
      'Compute the overhead if the outer Ethernet header carries a VLAN tag and the underlay is IPv6 (40-byte header).',
    ],
    debug: {
      brief: 'Two VTEPs from different teams cannot talk: one sends VNI 5000, the other receives VNI 8917760. Look at how the VNI bytes are written.',
      code: `#include <stdio.h>
#include <stdint.h>

void vxlan_header(uint8_t *h, uint32_t vni) {
    h[0] = 0x08; h[1] = 0; h[2] = 0; h[3] = 0;
    h[4] = (uint8_t)vni;
    h[5] = (uint8_t)(vni >> 8);
    h[6] = (uint8_t)(vni >> 16);
    h[7] = 0;
}

int main(void) {
    uint8_t h[8];
    vxlan_header(h, 5000);
    uint32_t vni = (uint32_t)h[4] << 16 | (uint32_t)h[5] << 8 | h[6];   // what the receiver reads
    printf("sent VNI 5000, receiver sees VNI %u\\n", vni);
    return 0;
}
`,
      hint: 'Which byte of the VNI should go first on the wire?',
      rootCause: 'The VNI is a 24-bit big-endian field in bytes 4–6. The writer stores the low byte first (88 13 00), so the receiver, which reads it correctly, sees 0x881300 = 8917760. Same bug as a missing htons, just with 3 bytes.',
      fix: '`h[4] = vni >> 16; h[5] = vni >> 8; h[6] = vni;` (each cast to uint8_t). Test against a known-good capture or another implementation, not only against your own decoder.',
    },
    quiz: [
      { q: 'How many bytes does VXLAN over IPv4 add to a frame (no VLAN tags)?', options: ['8', '36', '50', '54'], answer: 2, explain: 'Outer Ethernet 14 + IPv4 20 + UDP 8 + VXLAN 8 = 50 (36 of them inside the outer IP packet).' },
      { q: 'How many different VNIs can VXLAN express?', options: ['4094', '65536', 'About 16 million (2²⁴)', '2³²'], answer: 2, explain: 'The VNI field is 24 bits.' },
      { q: 'An sFlow collector receives 500 samples for a port at sampling rate 1-in-2000. Estimated packets?', options: ['500', '2000', '1 000 000', '4'], answer: 2, explain: '500 × 2000 = 1 000 000 packets (an estimate with a few percent error).' },
      { q: 'Why is the outer UDP source port of VXLAN a hash of the inner headers?', options: ['Security', 'So ECMP in the underlay spreads different inner flows over different paths', 'To carry the VNI', 'It is required for the checksum'], answer: 1, explain: 'Underlay routers only see the outer headers; varying the source port per inner flow gives them entropy to hash on.' },
    ],
    practical: { task: 'The underlay MTU is 1500. What is the largest tenant IP MTU that fits through VXLAN over IPv4 without fragmentation?', accept: ['1450', '1450 bytes'], hint: 'Outer IP packet = inner IP packet + inner Ethernet 14 + VXLAN 8 + UDP 8 + outer IPv4 20.', explain: '1500 − 50 = 1450.' },
  }),

  /* ------------------------------------------------------------------ 15 */
  L({
    id: 'm11-tcpudp', title: 'TCP and UDP client/server programming in C', level: 'intermediate',
    summary: 'A real TCP echo server and client in one program (fork), plus UDP datagrams, on the loopback interface, with the system calls each step makes.',
    prerequisites: ['m11-sockets', 'm11-byteorder'],
    intro: [
      'A TCP server follows a fixed recipe: `socket(AF_INET, SOCK_STREAM, 0)`, fill a `struct sockaddr_in` (family, address, port in network byte order), `bind()`, `listen()`, then loop on `accept()`, which returns a new socket per client. With that socket it calls `recv()`/`send()` (or `read`/`write`) until `recv()` returns 0, meaning the client closed its side, and then `close()`.',
      'A TCP client is shorter: `socket()`, `connect()` to the server\'s address and port (the kernel picks the client\'s port), then `send()`/`recv()` and `close()`. The program runs both: it creates the listening socket, then calls `fork()`. The child process becomes the client and the parent the server, so both ends run on the real kernel in one program, over **loopback** (127.0.0.1, the interface that never leaves the machine).',
      'TCP is a **byte stream**, not a message service. One `send()` of 14 bytes may arrive as one `recv()` of 14, two of 7, or merged with the next send. On loopback with tiny messages it nearly always arrives in one piece, which hides the bug until the code meets a real network. Robust code loops until it has all the bytes it expects, using a length prefix or a delimiter to know where a message ends.',
      'UDP keeps message boundaries: one `sendto()` is one datagram, and one `recvfrom()` returns exactly one datagram (truncated if the buffer is too small). There is no connection, so `sendto()` names the destination each time and `recvfrom()` reports the sender. The last part of the program sends one UDP datagram between two sockets.',
      'Return values matter. Every socket call returns -1 and sets `errno` on failure; `send()` may write fewer bytes than asked; `recv()` returns 0 at end of stream. The program checks the important ones. Open the "System calls" tab after a run to see the real calls of both processes, including the `clone` that implements fork.',
    ],
    terms: [
      { term: 'struct sockaddr_in', meaning: 'An IPv4 socket address: sin_family = AF_INET, sin_port and sin_addr in network byte order.' },
      { term: 'Loopback', meaning: 'The virtual interface lo with 127.0.0.1; traffic to it never leaves the host.' },
      { term: 'INADDR_LOOPBACK / INADDR_ANY', meaning: '127.0.0.1 / 0.0.0.0 ("every local address") as host-order constants for htonl().' },
      { term: 'fork()', meaning: 'Creates a child process that is a copy of the caller; returns 0 in the child and the child\'s pid in the parent.' },
      { term: 'Byte stream', meaning: 'TCP\'s service: an ordered sequence of bytes with no message boundaries.' },
      { term: 'Short read / short write', meaning: 'recv() or send() transferring fewer bytes than requested; the caller must loop.' },
      { term: 'errno / perror', meaning: 'The variable a failed call sets / a function that prints a message for it.' },
    ],
    lab: { id: 'm11-tcp', caption: 'The program\'s TCP exchange, segment by segment: handshake, the client\'s 14 bytes, the echo, and the two FINs. Set data bytes to 14 to match the program and predict the acknowledgment numbers.' },
    program: { realOnly: true, note: 'Runs on the real kernel in the sandbox, loopback only. The step view follows the parent (the server); the child (the client) shows up in the output and in the System calls tab. The ports change on every run.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <netinet/in.h>
#include <arpa/inet.h>

static void die(const char *what) { perror(what); _exit(1); }

int main(void) {
    // ---- TCP server: socket, bind, listen ----
    int ls = socket(AF_INET, SOCK_STREAM, 0);
    if (ls < 0) die("socket");
    struct sockaddr_in addr = {0};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);   // 127.0.0.1, network byte order
    addr.sin_port = htons(0);                         // 0: let the kernel choose a free port
    if (bind(ls, (struct sockaddr *)&addr, sizeof addr) < 0) die("bind");
    if (listen(ls, 8) < 0) die("listen");
    socklen_t alen = sizeof addr;
    getsockname(ls, (struct sockaddr *)&addr, &alen); // which port did we get?
    printf("server: listening on %s:%u\\n", inet_ntoa(addr.sin_addr), ntohs(addr.sin_port));
    fflush(stdout);

    pid_t pid = fork();
    if (pid < 0) die("fork");
    if (pid == 0) {
        // ---- child = TCP client: socket, connect, send, recv ----
        close(ls);
        int c = socket(AF_INET, SOCK_STREAM, 0);
        if (connect(c, (struct sockaddr *)&addr, sizeof addr) < 0) die("connect");
        const char *msg = "hello over TCP";
        send(c, msg, strlen(msg), 0);
        char buf[64];
        ssize_t n = recv(c, buf, sizeof buf - 1, 0);
        if (n < 0) die("recv");
        buf[n] = '\\0';
        printf("client: got back \\"%s\\" (%zd bytes)\\n", buf, n);
        close(c);                                     // sends FIN
        fflush(stdout);                               // _exit does not flush stdio buffers
        _exit(0);
    }
    // ---- parent = TCP server: accept, recv, send back ----
    struct sockaddr_in peer;
    socklen_t plen = sizeof peer;
    int s = accept(ls, (struct sockaddr *)&peer, &plen);
    if (s < 0) die("accept");
    printf("server: connection from %s:%u\\n", inet_ntoa(peer.sin_addr), ntohs(peer.sin_port));
    fflush(stdout);
    char buf[64];
    ssize_t n;
    while ((n = recv(s, buf, sizeof buf, 0)) > 0)    // 0 = the client closed its side
        send(s, buf, (size_t)n, 0);
    close(s);
    close(ls);
    waitpid(pid, NULL, 0);

    // ---- UDP: no connection, every datagram carries its destination ----
    int u1 = socket(AF_INET, SOCK_DGRAM, 0), u2 = socket(AF_INET, SOCK_DGRAM, 0);
    struct sockaddr_in ua = {0};
    ua.sin_family = AF_INET;
    ua.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    bind(u2, (struct sockaddr *)&ua, sizeof ua);      // port 0 again: kernel picks
    socklen_t ulen = sizeof ua;
    getsockname(u2, (struct sockaddr *)&ua, &ulen);
    sendto(u1, "ping", 4, 0, (struct sockaddr *)&ua, sizeof ua);
    struct sockaddr_in from;
    socklen_t flen = sizeof from;
    n = recvfrom(u2, buf, sizeof buf, 0, (struct sockaddr *)&from, &flen);
    printf("udp: %zd bytes \\"%.*s\\" from port %u to port %u\\n", n, (int)n, buf, ntohs(from.sin_port), ntohs(ua.sin_port));
    close(u1);
    close(u2);
    return 0;
}
` },
    internals: [
      'A sandbox run printed: `server: listening on 127.0.0.1:50123`, `server: connection from 127.0.0.1:49656`, `client: got back "hello over TCP" (14 bytes)`, `udp: 4 bytes "ping" from port 33640 to port 54750` (ports vary). Its strace shows the sequence socket, bind (sin_port=htons(0)), listen, getsockname (the chosen port), clone (fork), then in the child socket and connect, and in the parent recvfrom of the 14 bytes (glibc implements recv with the recvfrom system call).',
      'The listening socket is created **before** fork, so the child can connect immediately: the kernel completes the handshake and queues the connection even before the parent reaches accept(). If the order were reversed, the client might try to connect before anything listens and get ECONNREFUSED.',
      'Output buffering bites forked programs. When stdout is a file or pipe, printf output sits in a buffer until exit. `_exit()` skips stdio cleanup, so the child must `fflush(stdout)` first or its line is lost; and a buffer that holds data at fork() time is copied into the child and may be printed twice. The program flushes before forking for that reason.',
      'Real servers handle many clients at once: one process or thread per connection (fork/pthread), or one thread multiplexing many non-blocking sockets with `poll()` or Linux `epoll`. High-performance servers (nginx, Redis) use epoll event loops; Module 12 covers processes and threads in depth.',
      'For IPv6 or dual-stack code, use `struct sockaddr_in6` or, better, `getaddrinfo()`, which turns a host name and service into a list of ready-to-use addresses for either family. `inet_ntoa()` used here is IPv4-only and returns a static buffer; `inet_ntop()` is the modern replacement.',
    ],
    experiments: [
      'Make the client send two messages with two send() calls. Does the server echo them as one recv() or two? (On loopback they usually stay separate if the server is fast, but nothing guarantees either.)',
      'Remove the fflush(stdout) before _exit(0) and run again. Which line disappears, and why?',
      'Make the UDP receiver\'s buffer 2 bytes long. What does recvfrom() return, and what happened to the rest of "ping"?',
      'Connect to a port where nothing listens (e.g. ntohs(addr.sin_port) + 1). Which errno does connect() report?',
    ],
    debug: {
      brief: 'A server listens on port 5000, and the client in the same program connects to "port 5000", but connect() fails with "Connection refused". The System calls tab shows the real destination port.',
      code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <unistd.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>

int main(void) {
    // server: listen on 127.0.0.1 port 5000
    int ls = socket(AF_INET, SOCK_STREAM, 0);
    int one = 1;
    setsockopt(ls, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
    struct sockaddr_in srv = {0};
    srv.sin_family = AF_INET;
    srv.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    srv.sin_port = htons(5000);
    if (bind(ls, (struct sockaddr *)&srv, sizeof srv) < 0 || listen(ls, 8) < 0) {
        perror("server");
        return 1;
    }
    printf("server listening on port 5000\\n");

    // client: connect to 127.0.0.1 port 5000
    int c = socket(AF_INET, SOCK_STREAM, 0);
    struct sockaddr_in dst = {0};
    dst.sin_family = AF_INET;
    dst.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    dst.sin_port = 5000;
    if (connect(c, (struct sockaddr *)&dst, sizeof dst) < 0)
        printf("connect to port 5000: %s\\n", strerror(errno));
    else
        printf("connected\\n");
    close(c);
    close(ls);
    return 0;
}
`,
      realOnly: true,
      hint: 'Compare how srv.sin_port and dst.sin_port are filled in.',
      rootCause: 'The client stores 5000 without htons(). On little-endian x86-64 the bytes in sin_port are 88 13, which the kernel reads in network order as 0x8813 = 34835. strace shows `connect(…, sin_port=htons(34835), …) = -1 ECONNREFUSED`: nothing listens on 34835, so the kernel answers the SYN with RST.',
      fix: '`dst.sin_port = htons(5000);`. Every port and address put into a sockaddr must be in network byte order.',
    },
    quiz: [
      { q: 'What does recv() return on a TCP socket when the peer has closed the connection and all data has been read?', options: ['-1', '0', 'The number of bytes sent in total', 'It blocks forever'], answer: 1, explain: '0 means end of stream (the peer sent FIN). -1 means an error.' },
      { q: 'A client sends 1000 bytes with one send(). The server calls recv(buf, 1000). What is guaranteed?', options: ['It returns exactly 1000', 'It returns between 1 and 1000 bytes (or 0/-1); the rest may come in later calls', 'It returns 1000 or fails', 'It returns the bytes of exactly one send()'], answer: 1, explain: 'TCP is a byte stream; message boundaries are not preserved. Loop until you have what you need.' },
      { q: 'Which call does a UDP server use to learn who sent a datagram?', options: ['accept()', 'recvfrom()', 'getsockname()', 'listen()'], answer: 1, explain: 'recvfrom() fills in the sender\'s address; there is no connection to accept.' },
      { q: 'In the program, why is the listening socket created before fork()?', options: ['fork() closes sockets', 'So the child can connect immediately; the kernel queues the connection until accept()', 'Because children cannot create sockets', 'To save memory'], answer: 1, explain: 'Once listen() has been called, connections are completed by the kernel and wait in the accept queue.' },
    ],
    practical: { task: 'Which function do you call to convert the port 9000 before storing it in sin_port? Type its name.', accept: ['htons', 'htons()'], hint: 'Host to network, 16 bits.', explain: '`addr.sin_port = htons(9000);`' },
  }),

  /* ------------------------------------------------------------------ 16 */
  L({
    id: 'm11-raw', title: 'Raw sockets and AF_PACKET', level: 'advanced',
    summary: 'Sockets below TCP and UDP: raw IP sockets and AF_PACKET give programs whole packets or frames, and need CAP_NET_RAW. See the permission check fail for real.',
    prerequisites: ['m11-tcpudp', 'm11-serialize'],
    intro: [
      'Normal sockets hide the headers: you send data and the kernel builds TCP/UDP, IP and Ethernet headers. Some programs need to see or build headers themselves: `ping` and `traceroute` (ICMP), packet capture (tcpdump), routing daemons (OSPF runs directly over IP), DHCP clients (they talk before they have an IP address), and network testers.',
      'A **raw IP socket**, `socket(AF_INET, SOCK_RAW, protocol)`, sends and receives whole IP packets of one protocol (for example IPPROTO_ICMP). On receive, an IPv4 raw socket gets the IP header plus payload. On send, the kernel normally builds the IP header; with the option `IP_HDRINCL` the program supplies it.',
      'An **AF_PACKET socket** works one layer lower. `socket(AF_PACKET, SOCK_RAW, htons(ETH_P_ALL))` receives every frame on every interface, starting at the Ethernet header, including frames other programs send; `SOCK_DGRAM` instead of SOCK_RAW removes the link-layer header. The address type is `struct sockaddr_ll` (interface index, protocol, MAC). Combined with promiscuous mode, it sees everything the network card receives. libpcap and tcpdump are built on it.',
      'Because they can read other users\' traffic and forge packets with any source address, both kinds require the capability **CAP_NET_RAW** (root has it). Without it, `socket()` fails with **EPERM**. The program asks the kernel for each kind; in the sandbox (an unprivileged user with all capabilities dropped) and on this Ubuntu machine as a normal user, all of them were refused.',
      'There is an unprivileged way to ping: the **ICMP datagram socket** `socket(AF_INET, SOCK_DGRAM, IPPROTO_ICMP)`. The kernel fills in the identifier and checksum and only lets the program send echo requests and receive the matching replies. Linux allows it for the groups listed in `net.ipv4.ping_group_range`. The program tries it too, and if allowed, pings 127.0.0.1.',
    ],
    terms: [
      { term: 'Raw socket (AF_INET, SOCK_RAW)', meaning: 'A socket that sends/receives whole IP packets of one protocol, IP header included on receive.' },
      { term: 'IP_HDRINCL', meaning: 'Socket option: the program writes the IP header itself.' },
      { term: 'AF_PACKET', meaning: 'Linux packet socket: sends/receives link-layer frames on network interfaces.' },
      { term: 'ETH_P_ALL', meaning: 'Protocol value 0x0003 meaning "all EtherTypes" (passed through htons).' },
      { term: 'struct sockaddr_ll', meaning: 'Link-layer address for AF_PACKET: interface index, protocol, hardware address.' },
      { term: 'CAP_NET_RAW', meaning: 'The Linux capability required to open raw and packet sockets.' },
      { term: 'EPERM / EACCES', meaning: 'errno 1 "Operation not permitted" / errno 13 "Permission denied".' },
      { term: 'Promiscuous mode', meaning: 'A NIC setting that accepts all frames, not only those addressed to it.' },
      { term: 'Ping socket', meaning: 'SOCK_DGRAM + IPPROTO_ICMP: unprivileged ICMP echo, allowed by net.ipv4.ping_group_range.' },
    ],
    program: { realOnly: true, note: 'Real system calls. The raw and packet sockets fail with EPERM in the sandbox (no capabilities). Whether the ping socket is allowed depends on net.ipv4.ping_group_range: on this Ubuntu host it was refused (EACCES), in the Docker sandbox it was allowed and the ping to 127.0.0.1 got a real echo reply.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <unistd.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <linux/if_ether.h>   // ETH_P_ALL, ETH_P_IP

// Try to open a socket and report what the kernel answers.
static int try_socket(const char *what, int domain, int type, int protocol) {
    int fd = socket(domain, type, protocol);
    if (fd < 0)
        printf("%-30s -> -1, errno %d (%s)\\n", what, errno, strerror(errno));
    else
        printf("%-30s -> fd %d (allowed)\\n", what, fd);
    return fd;
}

int main(void) {
    printf("uid %d\\n", (int)getuid());
    int fds[4];
    fds[0] = try_socket("AF_INET   SOCK_RAW ICMP", AF_INET, SOCK_RAW, IPPROTO_ICMP);
    fds[1] = try_socket("AF_PACKET SOCK_RAW ETH_P_ALL", AF_PACKET, SOCK_RAW, htons(ETH_P_ALL));
    fds[2] = try_socket("AF_PACKET SOCK_DGRAM ETH_P_IP", AF_PACKET, SOCK_DGRAM, htons(ETH_P_IP));
    for (int i = 0; i < 3; i++)
        if (fds[i] >= 0) close(fds[i]);

    // The unprivileged alternative for ping: an ICMP "datagram" socket.
    // Linux allows it only for groups listed in net.ipv4.ping_group_range.
    int fd = try_socket("AF_INET   SOCK_DGRAM ICMP", AF_INET, SOCK_DGRAM, IPPROTO_ICMP);
    if (fd < 0) {
        printf("no ping socket for this user: nothing more to try\\n");
        return 0;
    }
    unsigned char req[12] = {8, 0, 0, 0, 0, 0, 0, 1, 'p', 'i', 'n', 'g'}; // echo request, seq 1
    struct sockaddr_in to = {0};
    to.sin_family = AF_INET;
    to.sin_addr.s_addr = htonl(INADDR_LOOPBACK);          // 127.0.0.1
    // the kernel fills in the identifier and the checksum for ping sockets
    if (sendto(fd, req, sizeof req, 0, (struct sockaddr *)&to, sizeof to) < 0) {
        printf("sendto: %s\\n", strerror(errno));
        close(fd);
        return 0;
    }
    unsigned char rep[64];
    ssize_t n = recv(fd, rep, sizeof rep, 0);              // no IP header: starts at ICMP
    if (n >= 8)
        printf("reply: %zd bytes, type %d (%s), seq %d, checksum 0x%02x%02x, data \\"%.*s\\"\\n",
               n, rep[0], rep[0] == 0 ? "echo reply" : "other", rep[6] << 8 | rep[7], rep[2], rep[3],
               (int)(n - 8), (const char *)rep + 8);
    close(fd);
    return 0;
}
` },
    internals: [
      'In the sandbox (gcc 12.2, glibc 2.36, user 10001, capabilities dropped) the program printed: `AF_INET   SOCK_RAW ICMP        -> -1, errno 1 (Operation not permitted)`, the same for both AF_PACKET lines, then `AF_INET   SOCK_DGRAM ICMP      -> fd 3 (allowed)` and `reply: 12 bytes, type 0 (echo reply), seq 1, checksum 0xe3be, data "ping"`. The checksum differs between runs because the kernel chooses the identifier. On the Ubuntu 24.04 host (kernel 7.0.0-43-generic) as an ordinary user, the first three also failed with errno 1, and the ping socket failed with `errno 13 (Permission denied)` because `net.ipv4.ping_group_range` there is "1 0" (an empty range). Docker sets a permissive range in its containers.',
      'What a privileged program would do next (not runnable here, it needs CAP_NET_RAW):\n```\nint fd = socket(AF_PACKET, SOCK_RAW, htons(ETH_P_ALL));\nstruct sockaddr_ll sll = {0};\nsll.sll_family = AF_PACKET;\nsll.sll_protocol = htons(ETH_P_ALL);\nsll.sll_ifindex = if_nametoindex("eth0");\nbind(fd, (struct sockaddr *)&sll, sizeof sll);\nstruct packet_mreq mr = {0};          /* optional: promiscuous mode */\nmr.mr_ifindex = sll.sll_ifindex;\nmr.mr_type = PACKET_MR_PROMISC;\nsetsockopt(fd, SOL_PACKET, PACKET_ADD_MEMBERSHIP, &mr, sizeof mr);\nunsigned char frame[2048];\nssize_t n = recvfrom(fd, frame, sizeof frame, 0, NULL, NULL);\n```\nEach recvfrom() returns one frame, starting at the destination MAC (the FCS is normally stripped by the NIC).',
      'Calling recvfrom() once per packet costs a system call and a copy per frame. The packet socket also offers a shared memory ring (`PACKET_RX_RING`, with the TPACKET_V3 block format) that the kernel fills and the program reads without system calls; `tcpdump --version` on this machine reports "libpcap version 1.10.4 (with TPACKET_V3)". A classic BPF filter attached with `SO_ATTACH_FILTER` drops unwanted packets in the kernel before they are copied; that is what tcpdump expressions such as `udp port 53` compile to.',
      'The capability check happens in the kernel\'s socket creation code (for example `packet_create()` checks `ns_capable(net->user_ns, CAP_NET_RAW)`). File capabilities let a program get just this one privilege without being root: `setcap cap_net_raw+ep ./mytool`. Many distributions grant ping this way or rely on the ping socket instead.',
      'A received raw IPv4 packet starts at the IP header, an AF_PACKET SOCK_RAW frame at the Ethernet header, an AF_PACKET SOCK_DGRAM packet at the network header, and a ping socket\'s message at the ICMP header. Getting the starting layer wrong is the most common bug with these sockets (see the debug exercise).',
    ],
    experiments: [
      'Add a try_socket() call for AF_INET6, SOCK_RAW, IPPROTO_ICMPV6. What does it return in the sandbox?',
      'Change the ping payload from "ping" to "hello world" and the receive buffer to 8 bytes. What does recv() return?',
      'Send the echo request to 127.0.0.2. Does it still get a reply? (All of 127.0.0.0/8 is loopback on Linux.)',
      'Print getuid() and look up in the strace output which socket() calls failed. Which errno does strace show for each?',
    ],
    debug: {
      brief: 'A monitoring tool switched from an AF_PACKET socket to an AF_INET raw socket for UDP, and now ignores every packet as "EtherType 0xc000 is not IPv4". The buffer below is exactly what recvfrom() returned (an example packet).',
      code: `#include <stdio.h>
#include <stdint.h>

// What recvfrom() returned on an AF_INET, SOCK_RAW, IPPROTO_UDP socket (example bytes).
uint8_t buf[33] = {0x45, 0, 0, 33, 0x1c, 0x46, 0x40, 0, 64, 17, 0x32, 0x4a,
                   192, 0, 2, 1, 198, 51, 100, 7,
                   0xc3, 0x50, 0x27, 0x0f, 0, 13, 0xe5, 0x65, 'h', 'e', 'l', 'l', 'o'};

int main(void) {
    int type = buf[12] << 8 | buf[13];        // EtherType at offset 12
    if (type != 0x0800) {
        printf("EtherType 0x%04x is not IPv4: ignored\\n", type);
        return 0;
    }
    printf("IPv4 packet\\n");
    return 0;
}
`,
      hint: 'What is the first byte of the buffer? Which header starts with 0x45?',
      rootCause: 'An AF_INET raw socket delivers the packet starting at the **IP header** (0x45 = version 4, IHL 5); there is no Ethernet header. The code still reads an EtherType at offset 12, which is really the first two bytes of the source IP 192.0.2.1 (c0 00).',
      fix: 'Parse from offset 0 as IPv4 (check `buf[0] >> 4 == 4`, then use IHL to find the UDP header), or keep AF_PACKET SOCK_RAW if the Ethernet header is needed. Match the parser to the socket type.',
    },
    quiz: [
      { q: 'What does socket(AF_PACKET, SOCK_RAW, htons(ETH_P_ALL)) return for an unprivileged process without CAP_NET_RAW?', options: ['A working socket that only sees its own traffic', '-1 with errno EPERM', '-1 with errno EINVAL', '0'], answer: 1, explain: 'As the program showed: "Operation not permitted".' },
      { q: 'Where does a frame received on an AF_PACKET, SOCK_RAW socket start?', options: ['At the IP header', 'At the Ethernet header (destination MAC)', 'At the preamble', 'At the TCP header'], answer: 1, explain: 'SOCK_RAW keeps the link-layer header; SOCK_DGRAM removes it.' },
      { q: 'Why does the protocol argument use htons(ETH_P_ALL)?', options: ['It is a port number', 'The protocol is an EtherType and AF_PACKET expects it in network byte order', 'htons is required for all socket() calls', 'It is a bitmask'], answer: 1, explain: 'Packet sockets compare the value with the frame\'s EtherType field, which is big-endian.' },
      { q: 'How can an unprivileged Linux program ping without CAP_NET_RAW?', options: ['It cannot', 'With an ICMP datagram socket, if its group is in net.ipv4.ping_group_range', 'With a UDP socket to port 7', 'With AF_PACKET SOCK_DGRAM'], answer: 1, explain: 'SOCK_DGRAM + IPPROTO_ICMP is the "ping socket"; the kernel restricts it to echo requests.' },
    ],
    practical: { task: 'Which Linux capability does a program need to open a raw or packet socket? Type its name.', accept: ['cap_net_raw', 'net_raw', 'capnetraw'], hint: 'CAP_NET_...', explain: 'CAP_NET_RAW. Root has it; setcap can grant it to a single binary.' },
  }),

  /* ------------------------------------------------------------------ 17 */
  L({
    id: 'm11-pcap', title: 'libpcap and packet capture', level: 'advanced',
    summary: 'How tcpdump and Wireshark capture packets, what libpcap provides, and the pcap file format, written and read back by a real program and checked with tcpdump.',
    prerequisites: ['m11-raw', 'm11-serialize'],
    intro: [
      'Packet capture is how network engineers see what really happens on the wire. **tcpdump** (command line) and **Wireshark** (graphical) are the usual tools; both use **libpcap**, a C library that hides each operating system\'s capture mechanism behind one API. On Linux, libpcap uses AF_PACKET sockets with a memory-mapped ring, so capturing needs CAP_NET_RAW, just like the previous lesson.',
      'A capture program with libpcap: `pcap_create("eth0", errbuf)` and `pcap_activate()` (or the older `pcap_open_live()`), compile a filter expression such as `"udp port 53"` with `pcap_compile()` and install it with `pcap_setfilter()`, then call `pcap_next_ex()` in a loop or `pcap_loop()` with a callback. Each packet comes with a `struct pcap_pkthdr` holding a timestamp, the captured length and the original length. `pcap_dump_open()` and `pcap_dump()` write packets to a file.',
      'On this machine libpcap 1.10.4 is installed as a runtime library (used by tcpdump 4.99.4), but not its development headers: there is no `/usr/include/pcap.h`, because the `libpcap-dev` package is missing. A program that calls libpcap cannot be compiled here (or in the sandbox), and capturing would need CAP_NET_RAW anyway: running `tcpdump -i lo` as a normal user here prints "tcpdump: lo: You don\'t have permission to perform this capture on that device (socket: Operation not permitted)".',
      'What we **can** do is work with the **pcap file format**, which is simple: a 24-byte file header (magic number 0xa1b2c3d4, version 2.4, snapshot length, link type 1 = Ethernet), then for each packet a 16-byte record header (seconds, microseconds, captured length, original length) followed by the packet bytes. The program writes one example UDP frame into a pcap file and reads it back like a capture reader does.',
      'tcpdump can read files without any privilege. Reading the file this program writes with `TZ=UTC tcpdump -vv -nn -e -r /tmp/hello.pcap` (tcpdump 4.99.4) printed: `22:13:20.000000 02:00:00:00:00:01 > 02:00:00:00:00:02, ethertype IPv4 (0x0800), length 47: (tos 0x0, ttl 64, id 7238, offset 0, flags [DF], proto UDP (17), length 33)` and `192.0.2.1.50000 > 198.51.100.7.9999: [udp sum ok] UDP, length 5`. The timestamp 1700000000 is a fixed example value, and "udp sum ok" confirms the program\'s checksums.',
    ],
    terms: [
      { term: 'Packet capture', meaning: 'Recording copies of packets seen by an interface, with timestamps.' },
      { term: 'libpcap', meaning: 'The portable C capture library under tcpdump, Wireshark and many tools.' },
      { term: 'pcap file', meaning: 'The classic capture file format: file header + (record header + packet) per packet.' },
      { term: 'pcapng', meaning: 'The newer, extensible capture format (blocks, multiple interfaces, comments); Wireshark\'s default.' },
      { term: 'Snapshot length (snaplen)', meaning: 'The maximum number of bytes saved per packet; longer packets are truncated.' },
      { term: 'Link type', meaning: 'The header type the packets start with (1 = Ethernet).' },
      { term: 'BPF filter', meaning: 'A small program, compiled from an expression like "tcp port 80", that the kernel runs to keep or drop each packet before copying it.' },
    ],
    program: { realOnly: true, note: 'Writes /tmp/hello.pcap (an example frame with computed checksums) and reads it back: file header, record header, then a minimal decode. The structs are used only for the pcap headers, which are defined in the writer\'s byte order, so on x86-64 they are little-endian on disk.', code: `#define _GNU_SOURCE
#include <stdio.h>
#include <stdint.h>
#include <string.h>

// The classic pcap file format (what tcpdump -w writes):
//   24-byte file header, then for every packet a 16-byte record header + the packet bytes.
// Header fields are in the writer's byte order; the magic number tells the reader which.
struct pcap_file_hdr { uint32_t magic; uint16_t major, minor; int32_t thiszone;
                       uint32_t sigfigs, snaplen, linktype; };
struct pcap_rec_hdr  { uint32_t ts_sec, ts_usec, caplen, len; };

static uint16_t csum(const uint8_t *p, size_t n, uint32_t sum) {
    for (size_t i = 0; i + 1 < n; i += 2) sum += (uint32_t)(p[i] << 8 | p[i + 1]);
    if (n & 1) sum += (uint32_t)p[n - 1] << 8;
    while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16);
    return (uint16_t)~sum;
}
static void put16(uint8_t *p, uint16_t v) { p[0] = v >> 8; p[1] = v & 0xff; }

// Build an example Ethernet/IPv4/UDP frame carrying "hello" (example addresses).
static size_t build(uint8_t *f) {
    const uint8_t hdr[42] = {
        0x02,0,0,0,0,0x02, 0x02,0,0,0,0,0x01, 0x08,0x00,          // Ethernet
        0x45,0, 0,33, 0x1c,0x46, 0x40,0, 64,17, 0,0,              // IPv4 (checksum 0 for now)
        192,0,2,1, 198,51,100,7,
        0xc3,0x50, 0x27,0x0f, 0,13, 0,0 };                       // UDP 50000 -> 9999, len 13
    memcpy(f, hdr, sizeof hdr);
    memcpy(f + 42, "hello", 5);
    put16(f + 24, csum(f + 14, 20, 0));                          // IPv4 header checksum
    uint8_t ph[12] = {192,0,2,1, 198,51,100,7, 0,17, 0,13};      // UDP pseudo-header
    uint32_t pre = 0;
    for (int i = 0; i < 12; i += 2) pre += (uint32_t)(ph[i] << 8 | ph[i + 1]);
    put16(f + 40, csum(f + 34, 13, pre));                        // UDP checksum
    return 47;
}

int main(void) {
    uint8_t frame[64];
    size_t n = build(frame);

    FILE *f = fopen("/tmp/hello.pcap", "wb");
    if (!f) { perror("fopen"); return 1; }
    struct pcap_file_hdr fh = {0xa1b2c3d4, 2, 4, 0, 0, 65535, 1};   // linktype 1 = Ethernet
    struct pcap_rec_hdr rh = {1700000000, 0, (uint32_t)n, (uint32_t)n};
    fwrite(&fh, sizeof fh, 1, f);
    fwrite(&rh, sizeof rh, 1, f);
    fwrite(frame, 1, n, f);
    fclose(f);

    // Read it back the way a capture reader does.
    f = fopen("/tmp/hello.pcap", "rb");
    if (!f) { perror("fopen"); return 1; }
    struct pcap_file_hdr h;
    struct pcap_rec_hdr r;
    uint8_t pkt[2048];
    if (fread(&h, sizeof h, 1, f) != 1) return 1;
    printf("file header: %zu bytes, magic 0x%08x, version %u.%u, snaplen %u, linktype %u\\n",
           sizeof h, (unsigned)h.magic, h.major, h.minor, (unsigned)h.snaplen, (unsigned)h.linktype);
    while (fread(&r, sizeof r, 1, f) == 1) {
        if (r.caplen > sizeof pkt || fread(pkt, 1, r.caplen, f) != r.caplen) {
            printf("corrupt record (caplen %u)\\n", (unsigned)r.caplen);
            break;
        }
        printf("record: time %u.%06u, %u of %u bytes captured\\n",
               (unsigned)r.ts_sec, (unsigned)r.ts_usec, (unsigned)r.caplen, (unsigned)r.len);
        uint16_t type = (uint16_t)(pkt[12] << 8 | pkt[13]);
        const uint8_t *ip = pkt + 14, *udp = ip + (ip[0] & 0x0f) * 4;
        if (type == 0x0800 && ip[9] == 17)
            printf("  IPv4 %u.%u.%u.%u -> %u.%u.%u.%u UDP %u -> %u, %u data bytes\\n",
                   ip[12], ip[13], ip[14], ip[15], ip[16], ip[17], ip[18], ip[19],
                   udp[0] << 8 | udp[1], udp[2] << 8 | udp[3], (udp[4] << 8 | udp[5]) - 8);
    }
    fclose(f);
    return 0;
}
` },
    internals: [
      'The magic number tells the reader the byte order: a reader that sees d4 c3 b2 a1 knows the file was written little-endian; a big-endian writer produces a1 b2 c3 d4. The variant magic 0xa1b23c4d means nanosecond timestamps. Each record\'s caplen ≤ snaplen; len is the original length on the wire, larger when the packet was truncated by the snapshot length.',
      'Capture happens at a specific point in the stack. On receive, AF_PACKET sees the frame after the driver hands it to the kernel (after hardware checksum checks and VLAN stripping); on transmit, it sees the packet before the NIC, which is why outgoing TCP/UDP checksums may look wrong when checksum offload is on. tcpdump\'s timestamps are from the kernel, not from the wire, unless the NIC supports hardware timestamping.',
      'Filters are compiled to classic BPF bytecode: `tcpdump -d "udp port 53"` prints the instructions without any capture privilege (tcpdump 4.99.4 here warns "assuming Ethernet" and the first instruction is `(000) ldh [12]`, a 16-bit load of the EtherType). The kernel runs this filter for each packet so that unwanted packets are never copied to user space; at high packet rates this is what keeps capture usable.',
      'At high speed, capture can drop packets: if the program does not empty the ring fast enough, the kernel discards new packets and counts them; tcpdump prints "N packets dropped by kernel" when it exits. Snapshot length, filters, and writing to fast disks reduce drops. Switches use **mirroring** (SPAN, ERSPAN) to copy a port\'s traffic to a capture host, and sFlow when sampling is enough.',
      'Programs that do link against libpcap are built with `-lpcap` after installing the development package (`libpcap-dev` on Debian/Ubuntu). The API is stable across versions 1.x; `pcap_lib_version()` returns the version string that `tcpdump --version` prints.',
    ],
    experiments: [
      'Change the snaplen in the file header to 32 and the record\'s caplen to 32 (keep len 47). Write only 32 bytes. What does the reader print, and what would tcpdump show as "length"?',
      'Write the same record twice with timestamps one second apart. How does the reader\'s loop handle two records?',
      'Change the magic to 0xa1b23c4d (nanoseconds). What should the reader now print for the fractional part?',
      'Change "hello" to "hellp" without recomputing anything except via build(). Which checksum values change?',
    ],
    debug: {
      brief: 'A hand-written pcap writer produces a file that tcpdump rejects with "tcpdump: pcap_loop: invalid packet capture length 16777216, bigger than snaplen of 65535" (tcpdump 4.99.4 on this machine). Its own reader prints `record: time 2.131584, caplen 16777216, len 4521992`. What is missing?',
      code: `#include <stdio.h>
#include <stdint.h>

struct pcap_file_hdr { uint32_t magic; uint16_t major, minor; int32_t thiszone;
                       uint32_t sigfigs, snaplen, linktype; };
struct pcap_rec_hdr  { uint32_t ts_sec, ts_usec, caplen, len; };

int main(void) {
    // the first 16 bytes of an example Ethernet/IPv4 frame
    uint8_t frame[16] = {0x02,0,0,0,0,0x02, 0x02,0,0,0,0,0x01, 0x08,0x00, 0x45,0x00};

    FILE *f = fopen("/tmp/bad.pcap", "wb");
    if (!f) return 1;
    struct pcap_file_hdr fh = {0xa1b2c3d4, 2, 4, 0, 0, 65535, 1};
    fwrite(&fh, sizeof fh, 1, f);
    fwrite(frame, 1, sizeof frame, f);          // write the packet
    fclose(f);

    f = fopen("/tmp/bad.pcap", "rb");
    if (!f) return 1;
    struct pcap_file_hdr h;
    struct pcap_rec_hdr r = {0};
    if (fread(&h, sizeof h, 1, f) != 1) return 1;
    if (fread(&r, sizeof r, 1, f) == 1)
        printf("record: time %u.%06u, caplen %u, len %u\\n",
               (unsigned)r.ts_sec, (unsigned)r.ts_usec, (unsigned)r.caplen, (unsigned)r.len);
    if (r.caplen > h.snaplen)
        printf("caplen is larger than snaplen %u: the file is corrupt\\n", (unsigned)h.snaplen);
    fclose(f);
    return 0;
}
`,
      realOnly: true,
      hint: 'What should come between the 24-byte file header and the packet bytes?',
      rootCause: 'The writer forgot the 16-byte record header. The reader therefore interprets the first 16 bytes of the frame as a record header: 02 00 00 00 → ts_sec 2, 00 02 02 00 → ts_usec 131584, 00 00 00 01 → caplen 0x01000000 = 16777216 (little-endian), 08 00 45 00 → len 4521992. caplen exceeds snaplen, so every reader declares the file corrupt.',
      fix: 'Write a `struct pcap_rec_hdr` (ts_sec, ts_usec, caplen, len) before each packet\'s bytes, with caplen equal to the number of bytes actually written.',
    },
    quiz: [
      { q: 'How big is the classic pcap file header?', options: ['16 bytes', '24 bytes', '32 bytes', 'Variable'], answer: 1, explain: 'magic 4 + version 2 + 2 + thiszone 4 + sigfigs 4 + snaplen 4 + linktype 4 = 24.' },
      { q: 'A 1514-byte frame is captured with snaplen 128. What are caplen and len in its record header?', options: ['1514 and 1514', '128 and 1514', '128 and 128', '1514 and 128'], answer: 1, explain: 'caplen is what was saved (128), len what the packet really was (1514).' },
      { q: 'Why can tcpdump read a pcap file as a normal user but not capture on lo?', options: ['Files are smaller', 'Capturing needs a packet socket (CAP_NET_RAW); reading a file is ordinary file I/O', 'lo cannot be captured at all', 'tcpdump drops privileges for files'], answer: 1, explain: 'The capture path opens AF_PACKET sockets; -r just reads a file.' },
      { q: 'Where does a BPF capture filter run?', options: ['In tcpdump after copying each packet', 'In the kernel, before the packet is copied to user space', 'On the switch', 'In the NIC firmware always'], answer: 1, explain: 'The compiled filter is attached to the socket and runs in the kernel per packet.' },
    ],
    practical: { task: 'Which link-type number in the pcap file header means Ethernet? Type the number.', accept: ['1'], hint: 'tcpdump prints it as EN10MB.', explain: 'LINKTYPE_ETHERNET = 1 (tcpdump calls it EN10MB for historical reasons).' },
  }),

  /* ------------------------------------------------------------------ 18 */
  L({
    id: 'm11-xdp', title: 'XDP, AF_XDP and DPDK fundamentals', level: 'advanced',
    summary: 'Fast packet processing: run a verified program in the driver before the kernel stack (XDP), hand frames to user space through shared rings (AF_XDP), or bypass the kernel entirely (DPDK).',
    prerequisites: ['m11-raw', 'm11-serialize'],
    intro: [
      'The normal Linux receive path does a lot per packet: allocate an `sk_buff`, parse headers, run netfilter, look up routes and sockets, copy data to the application. That is flexible, but at 10–100 Gbit/s a CPU core has only tens to hundreds of nanoseconds per packet. Three techniques cut the cost by doing less, earlier: **XDP**, **AF_XDP** and **DPDK**.',
      '**XDP** (eXpress Data Path) lets you attach a small **eBPF** program to a network interface. The driver runs it on each received frame **before** allocating an sk_buff, with just a pointer to the frame\'s bytes (`data`) and to its end (`data_end`). The program returns a verdict: `XDP_DROP` (discard immediately), `XDP_PASS` (continue into the normal stack), `XDP_TX` (send back out of the same interface), `XDP_REDIRECT` (to another interface, CPU or an AF_XDP socket) or `XDP_ABORTED` (error). DDoS filters and load balancers drop or forward millions of packets per second per core this way.',
      'Before an eBPF program is loaded, the kernel\'s **verifier** proves it is safe: no unbounded loops, no access outside the frame or its maps. Every packet read must be preceded by a check such as `if (data + 14 > data_end) return XDP_DROP;`, or the program is rejected. Programs keep state in **maps** (arrays, hash tables) shared with user space.',
      '**AF_XDP** is a socket type that receives frames redirected by an XDP program directly into a user-space memory area (the **UMEM**), with four single-producer rings (fill, RX, TX, completion) for handing buffers back and forth: zero copies and few system calls. **DPDK** (Data Plane Development Kit) goes further: the NIC is detached from the kernel driver, and user-space **poll-mode drivers** read its descriptor rings directly from dedicated CPU cores, using hugepages. Kernel features (routing, firewall, tcpdump) no longer see that NIC.',
      'None of these can run in the sandbox: loading XDP programs needs CAP_BPF/CAP_NET_ADMIN and clang\'s BPF target (clang is not installed on this machine), and DPDK needs dedicated NICs and hugepages. The program is a **user-space model** of an XDP filter in plain C: same structure, same verdicts, same bounds checks.',
    ],
    terms: [
      { term: 'eBPF', meaning: 'A verified bytecode the Linux kernel runs safely at hook points (networking, tracing, security).' },
      { term: 'XDP', meaning: 'eXpress Data Path: an eBPF hook in the network driver\'s receive path, before sk_buff allocation.' },
      { term: 'Verdict', meaning: 'The XDP program\'s return value: XDP_ABORTED, XDP_DROP, XDP_PASS, XDP_TX or XDP_REDIRECT.' },
      { term: 'Verifier', meaning: 'The kernel component that checks an eBPF program is safe before loading it.' },
      { term: 'BPF map', meaning: 'A kernel data structure (array, hash, …) shared between eBPF programs and user space.' },
      { term: 'AF_XDP', meaning: 'A socket family that delivers XDP-redirected frames to a user-space UMEM through shared rings.' },
      { term: 'UMEM', meaning: 'The user-space memory region of an AF_XDP socket that holds frame buffers.' },
      { term: 'DPDK', meaning: 'Data Plane Development Kit: user-space libraries and poll-mode drivers that bypass the kernel.' },
      { term: 'Poll-mode driver', meaning: 'A driver that busy-polls the NIC\'s rings instead of waiting for interrupts.' },
    ],
    program: { note: 'A MODEL, not an XDP program: xdp_filter() receives the frame and its length (standing in for data and data_end), checks bounds before every read as the verifier requires, and drops UDP packets to port 9999. counters[] stands in for a BPF array map.', code: `#include <stdio.h>
#include <stdint.h>

// A user-space MODEL of an XDP program. In the kernel, the program gets pointers
// data and data_end to the received frame and returns a verdict for it.
#define XDP_ABORTED 0
#define XDP_DROP    1
#define XDP_PASS    2
#define XDP_TX      3

int counters[4];                  // stands in for a BPF array map of per-verdict counters

int xdp_filter(const uint8_t *data, int data_end) {
    // every access must be bounds-checked first: the BPF verifier insists on it
    if (14 > data_end) return XDP_DROP;                 // shorter than an Ethernet header
    if ((data[12] << 8 | data[13]) != 0x0800) return XDP_PASS;   // not IPv4
    if (14 + 20 > data_end) return XDP_DROP;
    const uint8_t *ip = data + 14;
    int ihl = (ip[0] & 0x0f) * 4;
    if (ihl < 20) return XDP_DROP;                      // malformed header length
    if (ip[9] != 17) return XDP_PASS;                   // not UDP
    if (14 + ihl + 8 > data_end) return XDP_DROP;
    const uint8_t *udp = ip + ihl;
    int dport = udp[2] << 8 | udp[3];
    if (dport == 9999) return XDP_DROP;                 // the "attack" port in this example
    return XDP_PASS;
}

void run(const char *name, const uint8_t *pkt, int len) {
    int v = xdp_filter(pkt, len);
    counters[v]++;
    printf("%-14s %2d bytes -> %s\\n", name, len, v == XDP_DROP ? "XDP_DROP" : v == XDP_PASS ? "XDP_PASS" : "other");
}

int main(void) {
    // example frames: Ethernet + IPv4 + UDP headers (addresses are documentation examples)
    uint8_t udp9999[42] = {2, 0, 0, 0, 0, 2, 2, 0, 0, 0, 0, 1, 0x08, 0x00,
                           0x45, 0, 0, 28, 0, 0, 0x40, 0, 64, 17, 0, 0, 192, 0, 2, 1, 198, 51, 100, 7,
                           0xc3, 0x50, 0x27, 0x0f, 0, 8, 0, 0};
    uint8_t udp53[42] = {2, 0, 0, 0, 0, 2, 2, 0, 0, 0, 0, 1, 0x08, 0x00,
                         0x45, 0, 0, 28, 0, 0, 0x40, 0, 64, 17, 0, 0, 192, 0, 2, 1, 198, 51, 100, 7,
                         0xc3, 0x50, 0x00, 0x35, 0, 8, 0, 0};
    uint8_t arp[14] = {0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 2, 0, 0, 0, 0, 1, 0x08, 0x06};
    run("UDP to 9999", udp9999, 42);
    run("UDP to 53", udp53, 42);
    run("ARP", arp, 14);
    run("truncated UDP", udp9999, 30);
    printf("counters: DROP %d, PASS %d\\n", counters[XDP_DROP], counters[XDP_PASS]);
    return 0;
}
` },
    internals: [
      'What the real program looks like (not runnable here; it would be compiled with `clang -O2 -target bpf -c` and attached with `ip link set dev eth0 xdp obj prog.o sec xdp`):\n```\n#include <linux/bpf.h>\n#include <linux/if_ether.h>\n#include <bpf/bpf_helpers.h>\n\nSEC("xdp")\nint xdp_filter(struct xdp_md *ctx) {\n    void *data = (void *)(long)ctx->data;\n    void *data_end = (void *)(long)ctx->data_end;\n    struct ethhdr *eth = data;\n    if ((void *)(eth + 1) > data_end)\n        return XDP_DROP;\n    /* ... check and parse IPv4 and UDP the same way ... */\n    return XDP_PASS;\n}\n```\nThe verdict values and `struct xdp_md` (fields data, data_end, data_meta, ingress_ifindex, rx_queue_index, egress_ifindex) are from this machine\'s `/usr/include/linux/bpf.h`, where `enum xdp_action` defines XDP_ABORTED = 0, XDP_DROP, XDP_PASS, XDP_TX, XDP_REDIRECT.',
      'What is available on this machine: the UAPI headers `linux/bpf.h` and `linux/if_xdp.h` (which defines the ring options XDP_RX_RING, XDP_TX_RING, XDP_UMEM_FILL_RING and XDP_UMEM_COMPLETION_RING), the runtime libraries libbpf 1.3.0 and libxdp 1.4.2, bpftool, and iproute2 6.1.0 built with libbpf. Not available: the libbpf/libxdp development headers (`bpf/bpf_helpers.h`), clang, and any DPDK installation.',
      'XDP runs in three modes: **native** (in the driver, the fast path; the driver must support it), **generic** (after sk_buff allocation, works on any interface including veth and lo, but slow, useful for testing) and **offloaded** (on some SmartNICs the program runs on the NIC itself). When the verifier rejects a program whose packet access was not bounds-checked, its log explains the bad access (it begins with "invalid access to packet").',
      'AF_XDP flow: user space puts free UMEM frame addresses on the **fill** ring; the driver writes received frames into them and posts descriptors on the **RX** ring; to send, user space posts descriptors on the **TX** ring and gets buffers back on the **completion** ring. These are the same single-producer/single-consumer ring buffers as a NIC\'s descriptor rings (Module 14). In zero-copy mode the NIC DMA writes straight into UMEM.',
      'Trade-offs: XDP keeps the kernel in charge and lets unmatched packets continue normally (XDP_PASS), so it combines well with the standard stack. DPDK gives the most control and throughput but burns dedicated cores at 100% polling and needs its own implementations of everything (ARP, routing, TCP). In a hardware switch such as one running SONiC, the ASIC forwards the data plane; these techniques matter for the CPU path, for software routers, virtual switches (OVS-DPDK, VPP) and DPUs.',
    ],
    experiments: [
      'In the model, also drop ICMP echo requests (IP protocol 1, ICMP type 8). Which new bounds check do you need before reading the ICMP type?',
      'Add an XDP_TX case: for UDP port 7 (echo), swap the MAC addresses in place and return XDP_TX.',
      'Feed a frame whose IHL is 4 (bytes 0x44). Which check catches it, and what would happen without it?',
      'Count per-destination-port drops in a small array, the way a BPF hash map would be used.',
    ],
    debug: {
      brief: 'This filter works on full frames in the model, but the same logic written as a real XDP program is refused by the kernel at load time. Which lines would the verifier object to?',
      code: `#include <stdio.h>
#include <stdint.h>

#define XDP_DROP 1
#define XDP_PASS 2

int xdp_filter(const uint8_t *data, int data_end) {
    if (14 > data_end) return XDP_DROP;
    if ((data[12] << 8 | data[13]) != 0x0800) return XDP_PASS;
    const uint8_t *udp = data + 14 + 20;      // assume a 20-byte IPv4 header
    if (data[14 + 9] == 17 && (udp[2] << 8 | udp[3]) == 9999) return XDP_DROP;
    return XDP_PASS;
}

int main(void) {
    uint8_t full[42] = {2, 0, 0, 0, 0, 2, 2, 0, 0, 0, 0, 1, 0x08, 0x00,
                        0x45, 0, 0, 28, 0, 0, 0x40, 0, 64, 17, 0, 0, 192, 0, 2, 1, 198, 51, 100, 7,
                        0xc3, 0x50, 0x27, 0x0f, 0, 8, 0, 0};
    printf("full frame: %s\\n", xdp_filter(full, 42) == XDP_DROP ? "DROP" : "PASS");
    return 0;
}
`,
      hint: 'For a 14-byte frame (an ARP-sized runt with EtherType 0x0800), which reads go beyond data_end?',
      rootCause: 'After the first check only 14 bytes are known to exist, but the code reads data[14 + 9] (the IP protocol) and udp[2], udp[3] without checking that the IP and UDP headers are inside the frame. The verifier tracks the proven packet range and rejects any read beyond it, so the program never loads. In this C model the same reads on a short buffer would run past the array: undefined behaviour. It also assumes IHL = 5 instead of reading it.',
      fix: 'Before each header, check its end against data_end (`if (14 + 20 > data_end) return XDP_DROP;`, read IHL, check `ihl >= 20` and `14 + ihl + 8 <= data_end`), as xdp_filter() in the lesson program does.',
    },
    quiz: [
      { q: 'Where does a native-mode XDP program run?', options: ['In user space', 'In the NIC driver, before an sk_buff is allocated', 'After the TCP layer', 'Only on the switch ASIC'], answer: 1, explain: 'That early position is why XDP_DROP is so cheap.' },
      { q: 'Which XDP verdict hands the packet to the normal Linux network stack?', options: ['XDP_TX', 'XDP_PASS', 'XDP_REDIRECT', 'XDP_ABORTED'], answer: 1, explain: 'XDP_PASS continues normal processing; XDP_TX bounces it out of the same interface.' },
      { q: 'Why must an XDP program compare pointers with data_end before reading packet bytes?', options: ['For speed', 'The verifier refuses programs that might read outside the packet', 'data_end is the checksum', 'Only for IPv6'], answer: 1, explain: 'Safety is proven at load time; unchecked accesses make the program invalid.' },
      { q: 'What is the main difference between AF_XDP and DPDK?', options: ['AF_XDP is only for TCP', 'AF_XDP keeps the NIC under the kernel driver and receives selected frames via XDP; DPDK takes the NIC away from the kernel with user-space drivers', 'DPDK needs eBPF', 'There is none'], answer: 1, explain: 'With AF_XDP, other traffic can still XDP_PASS into the kernel; with DPDK the kernel no longer sees that NIC.' },
    ],
    practical: { task: 'Type the name of the XDP verdict that discards a packet.', accept: ['xdp_drop', 'drop'], hint: 'XDP_…', explain: 'XDP_DROP (value 1 in enum xdp_action).' },
  }),
];
