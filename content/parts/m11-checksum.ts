import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 11, status: 'ready' });

// m11-checksum split into 2 one-idea lessons: the RFC 1071 algorithm itself, then the UDP/TCP
// pseudo-header. Both programs are simulated. The example packet (192.0.2.1:50000 -> 198.51.100.7:9999,
// UDP, "hello") is the packet lab's EXAMPLE; tcpdump 4.99.4 reports its IPv4 checksum 0x324a as correct
// and "[udp sum ok]" for 0xe565.
export const parts: Lesson[] = [
  L({
    id: 'm11-checksum.1', title: 'The Internet checksum',
    summary: 'The Internet checksum (RFC 1071) is the inverted one\'s-complement sum of a packet\'s 16-bit words. The receiver checks it by summing everything again.',
    prerequisites: ['m11-byteorder', 'm11-l4'],
    intro: [
      'Bits can be corrupted in memory, on a bus or in a faulty device. A **checksum** is a small value computed from the data and sent with it, like a seal on an envelope. The receiver computes it again and drops the packet if it does not match. IPv4, ICMP, UDP and TCP all use the same one: the **Internet checksum**, defined in RFC 1071.',
      'The algorithm has three steps. (1) Read the data as big-endian 16-bit words. If the length is odd, pad the last byte with a zero byte on the right. (2) Add the words with **one\'s-complement addition**: whenever the sum carries out of bit 15, add that carry back into bit 0. That is the **end-around carry**. (3) Invert all 16 bits. The sender does this with the checksum field set to 0, then stores the result in that field.',
      'In C you add into a 32-bit variable and **fold** at the end: add the bits above bit 15 back into the low 16 bits until nothing is left above bit 15.',
      'The receiver runs the same algorithm over everything, **including** the checksum field. **For an intact packet the sum is 0xFFFF, so the inverted result is 0.** Any other result means the data changed on the way. The IPv4 header checksum covers only the header (20 bytes without options); this lesson computes it for an example header.',
    ],
    terms: [
      { term: 'Checksum', meaning: 'A small value derived from data and sent with it, so the receiver can detect corruption.' },
      { term: 'Internet checksum', meaning: 'The 16-bit one\'s complement of the one\'s-complement sum of the data\'s 16-bit words (RFC 1071).' },
      { term: 'One\'s-complement addition', meaning: 'Addition in which a carry out of the top bit is added back at the bottom.' },
      { term: 'End-around carry', meaning: 'The carry out of bit 15 that one\'s-complement addition adds back into bit 0.' },
      { term: 'Fold', meaning: 'Turning a 32-bit running sum into 16 bits: sum = (sum & 0xffff) + (sum >> 16), repeated until nothing is above bit 15.' },
    ],
    lab: { id: 'm11-packet', props: { focus: 'checksum' }, caption: 'Stay on the IPv4 header checksum and step it word by word. Find a step where a carry is folded back into bit 0. Then change the TTL and see the checksum change.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// RFC 1071 Internet checksum over n bytes
uint16_t checksum(const uint8_t *p, int n) {
    uint32_t sum = 0;
    for (int i = 0; i + 1 < n; i += 2)
        sum += (uint32_t)(p[i] << 8 | p[i + 1]);   // big-endian 16-bit words
    if (n % 2)
        sum += (uint32_t)(p[n - 1] << 8);          // odd last byte: pad with a zero
    while (sum >> 16)
        sum = (sum & 0xffff) + (sum >> 16);        // end-around carry
    return (uint16_t)~sum;
}

int main(void) {
    uint8_t rfc[8] = {0x00, 0x01, 0xf2, 0x03, 0xf4, 0xf5, 0xf6, 0xf7};
    printf("RFC 1071 sample: sum 0x%04x, checksum 0x%04x\\n",
           (uint16_t)~checksum(rfc, 8), checksum(rfc, 8));
    // an IPv4 header with its checksum field (bytes 10-11) set to 0
    uint8_t h[20] = {0x45, 0x00, 0x00, 0x21, 0x1c, 0x46, 0x40, 0x00, 0x40, 0x11,
                     0x00, 0x00, 0xc0, 0x00, 0x02, 0x01, 0xc6, 0x33, 0x64, 0x07};
    uint16_t c = checksum(h, 20);
    h[10] = (uint8_t)(c >> 8);
    h[11] = (uint8_t)c;
    printf("IPv4 header checksum 0x%04x, receiver check 0x%04x\\n", c, checksum(h, 20));
    h[15] ^= 0x04;                                  // one bit flipped in transit
    printf("after a bit error: 0x%04x\\n", checksum(h, 20));
    return 0;
}
`, note: 'First the 8 sample bytes from RFC 1071 section 3: the RFC gives their one\'s-complement sum as 0xddf2, and the program agrees (checksum 0x220d). Then the example IPv4 header: the sender computes 0x324a and stores it in bytes 10-11; the receiver sums the whole header and gets 0x0000; after one flipped bit it gets 0xfffb. Step the loop and watch sum grow past 0xffff before the fold.' },
    internals: [
      '**Sum.** Accumulating in a 32-bit variable and folding once at the end gives the same result as folding after every addition: each carry is worth 1 in bit 0 either way. Fast implementations sum 32 or 64 bits at a time for the same reason and fold at the end.',
      '**Fold and invert.** For this header the 32-bit sum is 0x2cdb3. Folding gives 0xcdb3 + 0x2 = 0xcdb5, and ~0xcdb5 = 0x324a.',
      '**Strengths and limits.** The sum does not depend on byte order: summing the same bytes as little-endian words gives the byte-swapped result, which stored little-endian is the same two bytes. It does not depend on the order of the words either. That makes it cheap, but weak: swapping two 16-bit words, or inserting 0x0000 words, does not change it. It does detect every single-bit error. Ethernet\'s CRC and TLS protect much more strongly.',
      '**Update in place (optional).** Routers decrement TTL in every packet they forward, so they must update the IPv4 header checksum. Instead of summing the header again they use RFC 1624\'s incremental update `HC\' = ~(~HC + ~m + m\')`, where m and m\' are the old and new 16-bit word. TTL is the high byte of its word, so TTL 64 → 63 changes this header\'s checksum from 0x324a to 0x334a.',
    ],
    experiments: [
      'Example 1: one\'s-complement add 0xFFFF + 0x0002. The plain sum is 0x10001. The carry (1) is added back to the low 16 bits (0x0001), giving 0x0002. Ordinary 16-bit addition would give 0x0001.',
      'Example 2: odd length. For the 3 bytes 01 02 03 the words are 0x0102 and 0x0300: the last byte is padded with a zero on the right. The sum is 0x0402, so the checksum is ~0x0402 = 0xfbfd.',
      'Example 3: verification. The program\'s receiver check sums the header with 0x324a in bytes 10-11. The other words sum (with folding) to 0xcdb5, and 0xcdb5 + 0x324a = 0xffff, so ~0xffff = 0x0000: intact.',
      'In the program, flip a bit in byte 14 instead of 15 (`h[14] ^= 0x04;`). Byte 14 is the high byte of its word, so the sum moves by 0x0400 instead of 0x0004. Predict the receiver\'s result, then run.',
    ],
    debug: {
      brief: 'This checksum function returns 0x324c for the example header, but tcpdump and the correct implementation say 0x324a. Every word is added. What is lost?',
      code: `#include <stdio.h>
#include <stdint.h>

uint16_t checksum(const uint8_t *p, int n) {
    uint16_t sum = 0;
    for (int i = 0; i + 1 < n; i += 2) {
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
      hint: 'How big can the running sum get, and where does a carry out of bit 15 go when sum is a uint16_t?',
      rootCause: 'sum is a uint16_t, so every carry out of bit 15 is discarded when the result is stored back (unsigned arithmetic wraps: defined, but wrong for this algorithm). The true sum of this header is 0x2cdb3, which holds two carries. Without them the sum is 0xcdb3 instead of 0xcdb5, and the inverted result is 0x324c instead of 0x324a.',
      fix: 'Accumulate in a uint32_t and fold before inverting: `while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16);`.',
    },
    quiz: [
      { q: 'A receiver runs the checksum algorithm over an intact IPv4 header, including the checksum field. What does it get?', options: ['0 (the sum is 0xFFFF)', 'The checksum value', '0xFFFF', 'The header length'], answer: 0, explain: 'The data plus its one\'s-complement checksum sum to 0xFFFF; inverting gives 0.' },
      { q: 'What is the 16-bit one\'s-complement sum of 0xFFFF and 0x0002?', options: ['0x0002', '0x0001', '0x10001', '0xFFFF'], answer: 0, explain: '0xFFFF + 0x0002 = 0x10001; the carry is added back: 0x0001 + 1 = 0x0002.' },
      { q: 'The data has an odd number of bytes, ending in 0xAB. Which 16-bit word does the last byte make?', options: ['0xAB00', '0x00AB', '0xABAB', 'It is left out'], answer: 0, explain: 'RFC 1071 pads the odd byte with a zero byte on its right, so it is the high byte of the last big-endian word.' },
      { q: 'A router decrements TTL. Which checksum must it update?', options: ['The IPv4 header checksum', 'The UDP checksum', 'The TCP checksum', 'None: TTL is not covered'], answer: 0, explain: 'TTL is in the IPv4 header, and only the IPv4 header checksum covers it.' },
    ],
    practical: { task: 'Give the one\'s-complement sum of the words 0x8000 and 0x9000, as a 16-bit hex value.', accept: ['0x1001', '1001'], hint: '0x8000 + 0x9000 = 0x11000. Fold the carry.', explain: '0x1000 + 1 = 0x1001. The checksum would be ~0x1001 = 0xEFFE.' },
  }),

  L({
    id: 'm11-checksum.2', title: 'The pseudo-header',
    summary: 'UDP and TCP checksums also cover a pseudo-header of source IP, destination IP, protocol and length. The pseudo-header is never sent.',
    prerequisites: ['m11-checksum.1'],
    intro: [
      'The UDP and TCP checksums use the same RFC 1071 algorithm, but over more than their own bytes. In front of the segment the sender places a 12-byte **pseudo-header** (IPv4): source IP (4 bytes), destination IP (4), a zero byte, the **protocol number** (17 for UDP, 6 for TCP) and the UDP or TCP length (2 bytes: header plus data). **It is summed but never sent.** RFC 768 defines it for UDP and RFC 9293 for TCP.',
      'Why? The IP addresses are part of what identifies a connection. If a packet is delivered to the wrong host, its UDP or TCP header and data can still be intact. The receiver builds the pseudo-header from the addresses it actually sees, the sum no longer matches, and the segment is dropped.',
      'So a UDP checksum covers: pseudo-header + UDP header (with its checksum field set to 0) + data, padded to an even length. The **UDP length** (header plus data) appears twice: in the pseudo-header and in the UDP header. The receiver checks it the same way and must get 0.',
      'One special case for UDP over IPv4: a checksum field of **0** means "the sender did not compute a checksum". If the computed checksum really is 0, it is sent as **0xFFFF** instead; in one\'s complement both mean zero. TCP has no such option: its checksum is always required.',
    ],
    terms: [
      { term: 'Pseudo-header', meaning: 'Source IP, destination IP, a zero byte, protocol and UDP/TCP length: covered by the UDP/TCP checksum but not transmitted.' },
      { term: 'UDP length', meaning: 'The UDP header (8 bytes) plus data, in bytes. It appears in the UDP header and in the pseudo-header.' },
      { term: 'Protocol number', meaning: 'The IPv4 header\'s code for the next layer: 6 = TCP, 17 = UDP, 1 = ICMP.' },
    ],
    lab: { id: 'm11-packet', props: { focus: 'checksum' }, caption: 'Switch to "UDP (with pseudo-header)" and step it: the pseudo-header bytes are summed first. Change one byte of the destination IP: why does the UDP checksum change too?' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

uint16_t checksum(const uint8_t *p, int n) {        // RFC 1071, from part 1
    uint32_t sum = 0;
    for (int i = 0; i + 1 < n; i += 2) sum += (uint32_t)(p[i] << 8 | p[i + 1]);
    if (n % 2) sum += (uint32_t)(p[n - 1] << 8);
    while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16);
    return (uint16_t)~sum;
}

int main(void) {
    uint8_t b[25] = {
        0xc0, 0x00, 0x02, 0x01,  0xc6, 0x33, 0x64, 0x07,  // pseudo-header: src IP, dst IP
        0x00, 0x11, 0x00, 0x0d,                           //   zero, protocol 17, UDP length 13
        0xc3, 0x50, 0x27, 0x0f, 0x00, 0x0d, 0x00, 0x00,   // UDP header, checksum field = 0
        'h', 'e', 'l', 'l', 'o'};                         // data (odd length: padded)
    uint16_t c = checksum(b, 25);
    if (c == 0) c = 0xffff;                           // 0 on the wire means "no checksum"
    printf("UDP checksum 0x%04x\\n", c);
    b[18] = (uint8_t)(c >> 8);
    b[19] = (uint8_t)c;
    printf("receiver check 0x%04x\\n", checksum(b, 25));
    b[7] = 0x08;                                      // delivered to 198.51.100.8 instead
    printf("check with the wrong dst IP 0x%04x\\n", checksum(b, 25));
    return 0;
}
`, note: 'b holds the 12 pseudo-header bytes followed by the 13-byte UDP segment: ports 50000 (0xc350) and 9999 (0x270f), length 13, checksum 0, then "hello". The checksum is 0xe565, which tcpdump 4.99.4 reports as "[udp sum ok]" for the real packet. The receiver check gives 0. Then one byte of the destination address changes and the check fails, although the UDP bytes themselves are unchanged.' },
    internals: [
      '**Sum.** The 25 bytes are an odd length, so the last byte (\'o\', 0x6f) is summed as the word 0x6f00. The UDP length (13) appears twice in the sum: once in the pseudo-header and once in the UDP header.',
      '**Coverage.** The IPv4 header checksum covers the IPv4 header only. The UDP/TCP checksum covers pseudo-header, header and data. A NAT device that rewrites an IP address or port must therefore update both. TTL is not in the pseudo-header, so decrementing it changes only the IPv4 header checksum.',
      '**IPv6 (optional).** Over IPv6 the pseudo-header is 40 bytes (two 16-byte addresses, a 32-bit length, three zero bytes and the next-header value), and the UDP checksum is mandatory (RFC 8200 section 8.1).',
      '**Offload (optional).** Many network cards compute these checksums in hardware (checksum offload). A capture taken on the sending host can then show a "wrong" UDP or TCP checksum that is correct on the wire, and tcpdump warns about this.',
    ],
    experiments: [
      'Example 1: the pseudo-header for this packet is c0 00 02 01 | c6 33 64 07 | 00 | 11 | 00 0d: source 192.0.2.1, destination 198.51.100.7, zero, protocol 17, UDP length 13 (8 header bytes + 5 data bytes).',
      'Example 2: the wrong destination. Changing the last address byte from 0x07 to 0x08 adds 1 to the sum. The receiver sums 0xffff + 1 = 0x10000, folds it to 0x0001, and inverts it to 0xfffe instead of 0: the segment is dropped.',
      'Example 3: the zero rule. If the computed UDP checksum were 0x0000, an IPv4 sender transmits 0xffff. A receiver that sees 0x0000 in the field skips the check altogether. For TCP, 0x0000 is just an ordinary checksum value.',
      'In the program, change the data to "hellp": the last byte goes from 0x6f to 0x70, which adds 0x0100 to the padded word. Predict the new UDP checksum, then run.',
    ],
    debug: {
      brief: 'This program builds the pseudo-header from a received IPv4 header and prints UDP checksum 0xe551, but the packet\'s real checksum is 0xe565. Which pseudo-header field is wrong?',
      code: `#include <stdio.h>
#include <stdint.h>

uint16_t checksum(const uint8_t *p, int n) {
    uint32_t sum = 0;
    for (int i = 0; i + 1 < n; i += 2) sum += (uint32_t)(p[i] << 8 | p[i + 1]);
    if (n % 2) sum += (uint32_t)(p[n - 1] << 8);
    while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16);
    return (uint16_t)~sum;
}

int main(void) {
    uint8_t ip[20] = {0x45, 0x00, 0x00, 0x21, 0x1c, 0x46, 0x40, 0x00, 0x40, 0x11,
                      0x32, 0x4a, 0xc0, 0x00, 0x02, 0x01, 0xc6, 0x33, 0x64, 0x07};
    uint8_t b[25] = {0};
    for (int i = 0; i < 8; i++) b[i] = ip[12 + i];   // source and destination IP
    b[9] = ip[9];                                     // protocol
    b[10] = ip[2];                                    // length
    b[11] = ip[3];
    uint8_t udp[13] = {0xc3, 0x50, 0x27, 0x0f, 0x00, 0x0d, 0x00, 0x00, 'h', 'e', 'l', 'l', 'o'};
    for (int i = 0; i < 13; i++) b[12 + i] = udp[i];
    printf("UDP checksum 0x%04x\\n", checksum(b, 25));
    return 0;
}
`,
      hint: 'Bytes 2-3 of the IPv4 header hold 0x0021 = 33. How long is the UDP segment?',
      rootCause: 'The length copied into the pseudo-header is the IPv4 total length (33 = 20-byte IP header + 13-byte UDP segment), not the UDP length (13). The pseudo-header word is 0x0021 instead of 0x000d, 0x14 more, so the inverted result is 0x14 less: 0xe551 instead of 0xe565.',
      fix: 'Use the UDP length: `b[10] = 0x00; b[11] = 13;` (or IP total length minus the IP header length, or copy bytes 4-5 of the UDP header).',
    },
    quiz: [
      { q: 'Which of these is NOT in the IPv4 UDP pseudo-header?', options: ['TTL', 'Source IP address', 'Protocol number', 'UDP length'], answer: 0, explain: 'The pseudo-header is source IP, destination IP, zero, protocol and UDP length. TTL is not included.' },
      { q: 'A NAT device rewrites the source IP of a UDP packet. Which checksums must it fix?', options: ['Both the IPv4 header and the UDP checksum', 'Only the IPv4 header checksum', 'Only the UDP checksum', 'None'], answer: 0, explain: 'The source address is in the IPv4 header and in the UDP pseudo-header.' },
      { q: 'Over IPv4, a sender computes a UDP checksum of 0x0000. What does it put in the field?', options: ['0xFFFF', '0x0000', 'It drops the packet', '0x0001'], answer: 0, explain: '0x0000 in the field means "no checksum", so a computed 0 is sent as 0xFFFF, which is also zero in one\'s complement.' },
      { q: 'A UDP datagram carries 20 bytes of data. What is the length field of its pseudo-header?', options: ['28', '20', '48', '40'], answer: 0, explain: 'The UDP length is the 8-byte UDP header plus the 20 data bytes. The IP header is not counted.' },
    ],
    practical: { task: 'Give the protocol number in hex that the pseudo-header carries for TCP (e.g. 0x11 for UDP).', accept: ['0x06', '0x6', '06', '6'], hint: 'TCP\'s IPv4 protocol number is 6.', explain: 'TCP is protocol 6, so the pseudo-header byte is 0x06; UDP is 17 = 0x11.' },
  }),
];
