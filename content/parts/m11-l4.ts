import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 11, status: 'ready' });

// m11-l4 split into 3 one-idea lessons: ICMP, TCP, UDP. Every program decodes or builds header bytes held
// in arrays, so all three run in the simulator.
export const parts: Lesson[] = [
  L({
    id: 'm11-l4.1', title: 'ICMP',
    summary: 'ICMP carries messages about IP itself: echo request and reply for ping, destination unreachable, time exceeded.',
    prerequisites: ['m11-ip'],
    intro: [
      'IP delivers packets **best effort**: they can be lost, duplicated or reordered, and IP tells nobody. The IP header\'s **protocol** field says what the packet carries. Three values matter most: **ICMP** (1), **TCP** (6) and **UDP** (17). This lesson is about ICMP.',
      '**ICMP**, the Internet Control Message Protocol (RFC 792), is IP\'s report channel: it carries messages **about** IP. A router that drops a packet because its TTL reached 0 sends back type 11 "**time exceeded**". A host with no program on a UDP port answers type 3 code 3 "port unreachable".',
      '`ping` uses ICMP\'s diagnostic pair. It sends type 8 **echo request** and expects type 0 **echo reply**. The reply copies the request\'s identifier, sequence number and data, so ping can match each reply to its request and time the round trip.',
      '**Every ICMP message starts with type, code and checksum.** The **type** (1 byte) says what kind of message it is, the **code** (1 byte) gives a detail within that type, and a 16-bit checksum follows. The next 4 bytes depend on the type. For echo they hold the identifier and the sequence number.',
    ],
    terms: [
      { term: 'Best effort', meaning: 'IP\'s service: it tries to deliver, but promises nothing about loss, order or duplication.' },
      { term: 'ICMP', meaning: 'Internet Control Message Protocol (IP protocol 1, RFC 792): errors and diagnostics about IP.' },
      { term: 'Type / code', meaning: 'The first two bytes of an ICMP message: the kind of message, and a detail within it (type 3 code 3 = port unreachable).' },
      { term: 'Echo request / reply', meaning: 'ICMP types 8 and 0: what ping sends and what comes back.' },
      { term: 'Time exceeded', meaning: 'ICMP type 11: a router dropped the packet because its TTL reached 0.' },
    ],
    lab: { id: 'm11-packet', props: { proto: 'icmp' }, caption: 'Set type 8 (echo request), then 0 (echo reply), and step through the fields. Watch which bytes change and how the checksum is recomputed on every change.' },
    program: { note: 'Four ICMP messages as their first 8 bytes. Byte 0 is the type and byte 1 the code; for echo messages bytes 4–5 are the identifier and 6–7 the sequence number, read big-endian (high byte first). The request and its reply carry the same id and seq: that is how ping pairs them.', code: String.raw`#include <stdio.h>
#include <stdint.h>

const char *name(int type) {
    if (type == 8) return "echo request";
    if (type == 0) return "echo reply";
    if (type == 3) return "destination unreachable";
    if (type == 11) return "time exceeded";
    return "other";
}

int main(void) {
    // first 8 bytes of four ICMP messages: type, code, checksum (2), then 4 more bytes
    uint8_t m[4][8] = {{8, 0, 0, 0, 0x12, 0x34, 0x00, 0x01},   // ping: id 0x1234, seq 1
                       {0, 0, 0, 0, 0x12, 0x34, 0x00, 0x01},   // its reply: same id and seq
                       {11, 0, 0, 0, 0, 0, 0, 0},              // a router: TTL reached 0
                       {3, 3, 0, 0, 0, 0, 0, 0}};              // a host: port unreachable
    for (int i = 0; i < 4; i++) {
        printf("type %2d code %d: %s", m[i][0], m[i][1], name(m[i][0]));
        if (m[i][0] == 8 || m[i][0] == 0)
            printf(" (id %d, seq %d)", m[i][4] << 8 | m[i][5], m[i][6] << 8 | m[i][7]);
        printf("\n");
    }
    return 0;
}` },
    internals: [
      '**Report.** An ICMP error carries the IP header and at least the first 8 bytes of the packet that caused it. Those 8 bytes include the UDP or TCP ports, so the sender\'s kernel can tell which socket the error belongs to.',
      '**Path MTU.** Path MTU Discovery learns the MTU from type 3 code 4 "fragmentation needed" messages. Firewalls that drop all ICMP break it.',
      '**Trace.** `traceroute` sends probes with TTL 1, 2, 3, … Each router where the TTL runs out sends back "time exceeded" from its own address, so the list of senders is the path. No ICMP error is ever sent about an ICMP error, which stops errors from causing more errors.',
      '**IPv6.** IPv6 has its own version, ICMPv6 (next-header value 58), with different numbers: echo request is 128 and echo reply 129. Sending raw ICMP needs privileges (lesson m11-raw).',
    ],
    experiments: [
      'Example 1: bytes `08 00 xx xx 12 34 00 01` are an echo request: type 8, code 0, identifier 0x1234 = 4660, sequence 1. The reply starts `00 00` and repeats 12 34 00 01.',
      'Example 2: bytes `0b 00 …` are type 11 code 0, a router\'s "TTL exceeded in transit". traceroute collects these.',
      'Example 3: `03 03 …` is type 3 "destination unreachable", code 3 "port unreachable". You sent UDP to a host where no program uses that port. Code 1 would mean "host unreachable", code 4 "fragmentation needed".',
    ],
    debug: {
      brief: 'A small ping tool receives three replies to its three echo requests, but reports "0 received".',
      code: String.raw`#include <stdio.h>
#include <stdint.h>

int main(void) {
    // three ICMP messages that came back to our ping (type, code, then id and seq)
    uint8_t got[3][8] = {{0, 0, 0, 0, 0x12, 0x34, 0, 1},
                         {0, 0, 0, 0, 0x12, 0x34, 0, 2},
                         {0, 0, 0, 0, 0x12, 0x34, 0, 3}};
    int received = 0;
    for (int i = 0; i < 3; i++)
        if (got[i][0] == 8) received++;      // count the echo replies
    printf("3 packets transmitted, %d received\n", received);
    return 0;
}`,
      hint: 'Which type number does an echo reply have, and which one does the code test for?',
      rootCause: 'The code counts messages of type 8, which is the echo **request**. Replies are type 0, so none match. The bytes are correct; the test is wrong.',
      fix: 'if (got[i][0] == 0) received++; (a real tool also checks the identifier and sequence number).',
    },
    quiz: [
      { q: 'What does ping send?', options: ['ICMP type 0, echo reply', 'ICMP type 8, echo request', 'ICMP type 11, time exceeded', 'A TCP SYN'], answer: 1, explain: 'ping sends type 8 echo requests and waits for type 0 echo replies.' },
      { q: 'Which IP protocol number marks an ICMP packet?', options: ['1', '6', '17', '58'], answer: 0, explain: 'ICMP is 1, TCP 6, UDP 17. 58 is ICMPv6.' },
      { q: 'A router drops your packet because its TTL reached 0. What does it send back?', options: ['ICMP type 3 code 3', 'ICMP type 11 (time exceeded)', 'A TCP RST', 'Nothing ever'], answer: 1, explain: 'Type 11 time exceeded. traceroute is built on these messages.' },
      { q: 'You send a UDP datagram to a reachable host where no program uses that port. What usually comes back?', options: ['A TCP RST', 'ICMP type 3 code 3 (port unreachable)', 'ICMP type 0', 'ICMP type 11'], answer: 1, explain: 'UDP has no RST; the host reports it with ICMP destination unreachable, code 3 (unless a firewall suppresses it).' },
    ],
    practical: { task: 'Which ICMP type number does an echo reply have? Type the number.', accept: ['0'], hint: 'The request is 8.', explain: 'Echo reply is type 0 (RFC 792).' },
  }),

  L({
    id: 'm11-l4.2', title: 'TCP',
    summary: 'TCP turns IP\'s packets into a reliable, ordered byte stream. It numbers every byte, acknowledges what arrived, and opens each connection with a three-way handshake.',
    prerequisites: ['m11-l4.1'],
    intro: [
      '**TCP**, the Transmission Control Protocol (IP protocol 6, RFC 9293), gives programs a reliable, ordered **byte stream** over unreliable IP. Lost data is sent again, duplicates are thrown away, and bytes reach the program in order. Each piece TCP sends, header plus data, is a **segment**.',
      'To do that, **TCP numbers bytes, not segments**. The **sequence number** of a segment is the number of its first data byte. The **acknowledgment number** says "I have everything before this byte". A segment with seq 1001 carrying 5 bytes is acknowledged with 1006.',
      'Byte 13 of the header holds the **TCP flags**: SYN (0x02) opens a connection, ACK (0x10) means the ack field is valid, FIN (0x01) means "no more data from me", RST (0x04) aborts, PSH (0x08) asks for prompt delivery. The header is 20 bytes without options. The upper 4 bits of byte 12, the **data offset**, give its length in 4-byte words.',
      'A connection starts with the **three-way handshake**. The client sends SYN with its starting sequence number, the server answers SYN+ACK with its own, and the client sends ACK. A SYN uses one sequence number, so each acknowledgment is one more than the other side\'s starting number.',
    ],
    terms: [
      { term: 'TCP', meaning: 'Transmission Control Protocol (6): connection-oriented, reliable, ordered byte stream.' },
      { term: 'Segment', meaning: 'One TCP header plus the data it carries, sent in one IP packet.' },
      { term: 'Sequence / acknowledgment number', meaning: 'seq = number of the first byte in this segment; ack = next byte expected from the other side.' },
      { term: 'TCP flags', meaning: 'Bits in byte 13: FIN 0x01, SYN 0x02, RST 0x04, PSH 0x08, ACK 0x10, URG 0x20, ECE 0x40, CWR 0x80.' },
      { term: 'Data offset', meaning: 'Upper 4 bits of byte 12: header length in 32-bit words (5 = 20 bytes, up to 15 = 60 bytes with options).' },
      { term: 'Three-way handshake', meaning: 'SYN, SYN+ACK, ACK: how TCP opens a connection and exchanges starting sequence numbers.' },
    ],
    lab: { id: 'm11-packet', props: { proto: 'tcp' }, caption: 'Choose TCP and tick only SYN: byte 13 is 0x02. Add ACK and watch it become 0x12. Step through the fields to find the sequence and acknowledgment numbers and the data offset in byte 12.' },
    program: { note: 'The first 14 header bytes of the three handshake segments. Read the seq and ack columns: the client starts at 1000, the server at 5000, and each ACK names the other side\'s starting number plus one because a SYN uses one sequence number. Byte 12 is 0x50: data offset 5, a 20-byte header.', code: String.raw`#include <stdio.h>
#include <stdint.h>

uint32_t get32(const uint8_t *p) {
    return (uint32_t)p[0] << 24 | (uint32_t)p[1] << 16 | (uint32_t)p[2] << 8 | p[3];
}

void tcp(const char *who, const uint8_t *t) {
    int f = t[13];                                  // the flags byte
    printf("%s seq %u ack %u hdr %d flags", who, get32(t + 4), get32(t + 8), (t[12] >> 4) * 4);
    if (f & 0x02) printf(" SYN");
    if (f & 0x10) printf(" ACK");
    printf("\n");
}

int main(void) {
    // bytes 0-13 of the three handshake segments (ports 50000 <-> 80)
    uint8_t syn[14]    = {0xc3, 0x50, 0, 0x50, 0, 0, 0x03, 0xe8, 0, 0, 0, 0, 0x50, 0x02};
    uint8_t synack[14] = {0, 0x50, 0xc3, 0x50, 0, 0, 0x13, 0x88, 0, 0, 0x03, 0xe9, 0x50, 0x12};
    uint8_t ack[14]    = {0xc3, 0x50, 0, 0x50, 0, 0, 0x03, 0xe9, 0, 0, 0x13, 0x89, 0x50, 0x10};
    tcp("client:", syn);
    tcp("server:", synack);
    tcp("client:", ack);
    return 0;
}` },
    internals: [
      '**Open.** Each side keeps a state, named in RFC 9293. A server waits in LISTEN. A client that sent SYN is in SYN-SENT; a server that answered is in SYN-RECEIVED. After the handshake both are ESTABLISHED.',
      '**Close.** Closing uses a FIN from each side. The side that closes first passes through FIN-WAIT-1, FIN-WAIT-2 and TIME-WAIT; the other through CLOSE-WAIT and LAST-ACK. Like SYN, a FIN uses one sequence number.',
      '**Pace.** The 16-bit **window** field (bytes 14–15) says how many more bytes the receiver can take: **flow control**. TCP also slows down when packets are lost, guessing the network is overloaded: **congestion control**. Lost segments are detected by timeouts or repeated acknowledgments and sent again.',
      '**Options.** Options sit between byte 20 and the header end the data offset gives. They are negotiated in the SYN: MSS (largest segment the side wants, typically 1460 on Ethernet), window scale (lets the window exceed 64 KB), SACK permitted, and timestamps. A Linux SYN usually carries 20 bytes of options, so its header is 40 bytes.',
    ],
    experiments: [
      'Example 1: seq = 5000 and the segment carries 100 bytes, numbered 5000 to 5099. If all arrived, the receiver acknowledges 5100: the next byte it expects.',
      'Example 2: byte 13 = 0x12 = 0x10 + 0x02, so ACK and SYN are set: the server\'s handshake segment. 0x11 would be FIN+ACK, one side closing its direction.',
      'Example 3: byte 12 = 0x80. The upper 4 bits are 8, so the header is 8 × 4 = 32 bytes: 20 fixed plus 12 bytes of options. Data starts at byte 32 of the segment.',
    ],
    debug: {
      brief: 'A packet parser computes the payload of a TCP SYN as 32 bytes, although the SYN carries no data at all. The header has 12 bytes of options. Fix the header-length calculation.',
      code: String.raw`#include <stdio.h>
#include <stdint.h>

int main(void) {
    // a TCP SYN with 12 bytes of options (MSS, SACK permitted, window scale) and no data
    uint8_t t[32] = {0xc3, 0x50, 0x00, 0x50, 0, 0, 0x03, 0xe8, 0, 0, 0, 0, 0x80, 0x02, 0xfa, 0xf0, 0, 0, 0, 0,
                     0x02, 0x04, 0x05, 0xb4, 0x04, 0x02, 0x01, 0x03, 0x03, 0x07, 0x01, 0x01};
    int seg_len = 32;
    int hlen = (t[12] & 0x0f) * 4;
    printf("header %d bytes, payload %d bytes\n", hlen, seg_len - hlen);
    return 0;
}`,
      hint: 'Byte 12 is 0x80. Which 4 bits hold the data offset?',
      rootCause: 'The data offset is in the **upper** 4 bits of byte 12: 0x80 >> 4 = 8 words = 32 bytes. The code takes the lower 4 bits (reserved, 0), computes a 0-byte header and treats the whole header and its options as payload.',
      fix: 'int hlen = (t[12] >> 4) * 4; and reject hlen < 20 or hlen > seg_len as malformed before using it.',
    },
    quiz: [
      { q: 'A TCP segment has seq = 5000 and carries 100 bytes. What ack does the receiver send if it got everything?', options: ['5000', '5099', '5100', '5101'], answer: 2, explain: 'The bytes are numbered 5000–5099; the ack names the next byte expected: 5100.' },
      { q: 'Byte 13 of a TCP header is 0x12. Which flags are set?', options: ['SYN only', 'SYN and ACK', 'ACK and PSH', 'FIN and ACK'], answer: 1, explain: '0x12 = 0x10 (ACK) + 0x02 (SYN): the second segment of the handshake.' },
      { q: 'Handshake: client SYN seq = 700, server SYN+ACK seq = 300. What are seq and ack in the client\'s final ACK?', options: ['seq 700, ack 300', 'seq 701, ack 301', 'seq 701, ack 300', 'seq 300, ack 701'], answer: 1, explain: 'Each SYN uses one sequence number: the client\'s next byte is 701 and it expects 301 next from the server.' },
      { q: 'Byte 12 of a TCP header is 0x60. How long is the header?', options: ['6 bytes', '20 bytes', '24 bytes', '96 bytes'], answer: 2, explain: 'Upper 4 bits = 6 words × 4 = 24 bytes: 20 fixed plus 4 bytes of options.' },
    ],
    practical: { task: 'In hex, what is byte 13 of a TCP segment with only FIN and ACK set? (e.g. 0x12)', accept: ['0x11', '11', '0x11.'], hint: 'FIN = 0x01, ACK = 0x10.', explain: '0x10 + 0x01 = 0x11.' },
  }),

  L({
    id: 'm11-l4.3', title: 'UDP',
    summary: 'UDP adds only ports, a length and a checksum to IP. One send is one datagram: no connection, no retransmission.',
    prerequisites: ['m11-l4.2'],
    intro: [
      '**UDP**, the User Datagram Protocol (IP protocol 17, RFC 768), is the simple alternative to TCP. Its header is 8 bytes: **source port**, **destination port**, **length** and **checksum**, each 16 bits, big-endian.',
      'UDP is a postcard, not a phone call. Each send becomes one **datagram**, delivered whole or not at all. There is no handshake, no acknowledgment, no retransmission and no ordering. A lost datagram goes unnoticed, and two datagrams can arrive in the opposite order.',
      'That suits cases where speed or simplicity matters more than guaranteed delivery, or where the program handles loss itself: DNS queries (port 53), DHCP, voice and video calls, games, VXLAN tunnels, and QUIC, the protocol under HTTP/3.',
      '**The length field counts header plus data**, so it is at least 8. A datagram with 12 bytes of data has length 20.',
    ],
    terms: [
      { term: 'UDP', meaning: 'User Datagram Protocol (17, RFC 768): ports + length + checksum, one datagram per send, no reliability.' },
      { term: 'Datagram', meaning: 'A self-contained message delivered whole or not at all.' },
      { term: 'Length (UDP)', meaning: 'Header plus data, in bytes. At least 8.' },
      { term: 'Checksum (UDP)', meaning: 'Detects corrupted datagrams. Over IPv4 the value 0 means "not computed"; over IPv6 it is required.' },
    ],
    lab: { id: 'm11-packet', props: { proto: 'udp' }, caption: 'Step through the UDP header: four 16-bit fields. Change the payload length and watch the UDP length and the IPv4 total length change together.' },
    program: { note: 'put16 stores a 16-bit value high byte first, the order every header field uses on the wire. The first output line shows the 8 header bytes: c3 50 = 50000, 00 35 = 53, 00 14 = 20 (8 header + 12 data), checksum 0. The second line reads the fields back out of the bytes.', code: String.raw`#include <stdio.h>
#include <stdint.h>

void put16(uint8_t *p, int v) { p[0] = (uint8_t)(v >> 8); p[1] = (uint8_t)v; }

int main(void) {
    uint8_t d[20];                       // 8-byte UDP header + 12 bytes of data
    int data_len = 12;
    put16(d, 50000);                     // source port
    put16(d + 2, 53);                    // destination port: DNS
    put16(d + 4, 8 + data_len);          // length: header + data
    put16(d + 6, 0);                     // checksum (0 = none, IPv4 only)
    for (int i = 0; i < data_len; i++) d[8 + i] = (uint8_t)('a' + i);
    for (int i = 0; i < 8; i++) printf("%02x ", d[i]);
    printf("| %d data bytes\n", data_len);
    printf("UDP %d -> %d, length %d\n", d[0] << 8 | d[1], d[2] << 8 | d[3], d[4] << 8 | d[5]);
    return 0;
}` },
    internals: [
      '**Checksum.** The checksum covers a **pseudo-header** (source and destination IP, protocol, UDP length), the UDP header and the data. Over IPv4 the value 0 means "no checksum"; over IPv6 it is required (RFC 8200). TCP always uses the same pseudo-header scheme. Lesson m11-checksum computes it.',
      '**Size.** The length field is 16 bits, so a datagram is at most 65535 bytes including its header. Over IPv4 an IP packet is also at most 65535 bytes, and the IP header takes 20 of them, so the data is at most 65507 bytes. Large datagrams are split into IP fragments, and losing any fragment loses the whole datagram.',
      '**Choose.** TCP if every byte must arrive in order (web pages, files, SSH, BGP). UDP if late data is useless (voice, games), if a request fits in one datagram (DNS), or if the program builds its own reliability (QUIC).',
    ],
    experiments: [
      'Example 1: header bytes `c3 50 00 35 00 14 00 00`. Source port 0xc350 = 50000, destination 0x0035 = 53 (DNS), length 0x0014 = 20, so 12 bytes of data. Checksum 0: none, allowed over IPv4.',
      'Example 2: the DNS server\'s answer swaps the ports: `00 35 c3 50 …`, from 53 back to 50000. Its length is that of the answer, usually longer than the question.',
      'Example 3: a datagram with no data at all is legal: its length field is 8, just the header.',
    ],
    debug: {
      brief: 'A program builds a UDP datagram with 12 bytes of data, but the receiver says it has only 4 data bytes.',
      code: String.raw`#include <stdio.h>
#include <stdint.h>

void put16(uint8_t *p, int v) { p[0] = (uint8_t)(v >> 8); p[1] = (uint8_t)v; }

int main(void) {
    uint8_t d[20];
    int data_len = 12;
    put16(d, 50000);
    put16(d + 2, 53);
    put16(d + 4, data_len);              // length field
    put16(d + 6, 0);
    for (int i = 0; i < data_len; i++) d[8 + i] = (uint8_t)('a' + i);
    int len = d[4] << 8 | d[5];
    printf("receiver: length %d, so %d data bytes\n", len, len - 8);
    return 0;
}`,
      hint: 'What does the UDP length field count?',
      rootCause: 'The length field is set to the data length, 12. RFC 768 defines it as header plus data, so the receiver subtracts the 8 header bytes and believes only 4 bytes of data are there; the datagram is malformed.',
      fix: 'put16(d + 4, 8 + data_len);',
    },
    quiz: [
      { q: 'How long is a UDP header?', options: ['4 bytes', '8 bytes', '20 bytes', 'Variable'], answer: 1, explain: 'Four 16-bit fields: source port, destination port, length, checksum.' },
      { q: 'A UDP datagram carries 100 bytes of data. What is in its length field?', options: ['100', '108', '120', '128'], answer: 1, explain: 'Length = 8 header bytes + 100 data bytes = 108.' },
      { q: 'A UDP datagram is lost on the way. What does UDP do?', options: ['Sends it again after a timeout', 'Nothing: UDP does not detect or repair loss', 'Sends an RST', 'Closes the connection'], answer: 1, explain: 'UDP has no acknowledgments or retransmission. A program that needs reliability must build it itself.' },
      { q: 'Which of these normally uses UDP?', options: ['An SSH session', 'A DNS query', 'A file download over HTTP/1.1', 'A BGP session'], answer: 1, explain: 'A DNS query and its answer each fit in one datagram. SSH, HTTP/1.1 and BGP run over TCP.' },
    ],
    practical: { task: 'Which IP protocol number does UDP use? Type the number.', accept: ['17'], hint: 'ICMP is 1, TCP is 6.', explain: 'UDP is protocol 17. It is the value in byte 9 of the IPv4 header.' },
  }),
];
