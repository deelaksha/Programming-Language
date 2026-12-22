import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 11, status: 'ready' });

// m11-vxlan-sflow split into 2 one-idea lessons: VXLAN (build the 8-byte header in a byte array, RFC 7348)
// and sFlow (a simulated 1-in-N sampler with a fixed-seed PRNG, so the output is the same on every run).
export const parts: Lesson[] = [
  L({
    id: 'm11-vxlan-sflow.1', title: 'VXLAN: layer 2 over UDP',
    summary: 'A VTEP wraps a tenant\'s Ethernet frame in an 8-byte VXLAN header with a 24-bit VNI, then UDP to port 4789, IPv4 and Ethernet: 50 bytes more on the wire.',
    prerequisites: ['m11-l2switch', 'm11-layers'],
    intro: [
      'Data-centre networks are usually built as a routed IP network between racks: the **underlay**. But one tenant\'s virtual machines often need to share one layer-2 segment across racks, and 12-bit VLAN IDs give only 4094 segments, too few for a cloud. **VXLAN** (Virtual eXtensible LAN, RFC 7348) builds an **overlay**: Ethernet frames are wrapped in UDP/IP and routed across the underlay, like a parcel inside a shipping crate.',
      'The device that wraps and unwraps is a **VTEP** (VXLAN tunnel endpoint), in a hypervisor or a top-of-rack switch. In front of the tenant\'s frame it puts an 8-byte **VXLAN header**, an outer UDP header (destination port **4789**), an outer IPv4 header from its own IP address to the remote VTEP\'s, and an outer Ethernet header for the next underlay hop. The remote VTEP removes all of it and delivers the original frame.',
      'The VXLAN header has a flags byte whose **I flag** (0x08) says "the VNI is valid", three reserved bytes, the 24-bit **VNI** (VXLAN network identifier: the segment number, most significant byte first), and one more reserved byte. 24 bits give 16 777 216 values, about 16 million segments.',
      '**The added headers cost 50 bytes** with IPv4 and no VLAN tag: outer Ethernet 14, IPv4 20, UDP 8, VXLAN 8. Those bytes must fit inside the underlay\'s **MTU**. The program builds the header for VNI 5000 in a byte array, decodes it again, and does the size arithmetic.',
    ],
    terms: [
      { term: 'Underlay / overlay', meaning: 'The physical routed network / the virtual network built on top of it with tunnels.' },
      { term: 'VXLAN', meaning: 'Virtual eXtensible LAN: an overlay that carries Ethernet frames in UDP to port 4789 (RFC 7348).' },
      { term: 'VTEP', meaning: 'VXLAN tunnel endpoint: the device that adds (encapsulates) and removes (decapsulates) the outer headers.' },
      { term: 'VNI', meaning: 'VXLAN network identifier: 24 bits naming the virtual layer-2 segment.' },
      { term: 'I flag', meaning: 'Bit 0x08 of the VXLAN flags byte. It must be 1 for the VNI to be valid.' },
      { term: 'MTU', meaning: 'Maximum transmission unit: the largest IP packet a link carries without fragmenting it.' },
    ],
    lab: { id: 'm11-encap', props: { mode: 'vxlan' }, caption: 'Step a tenant frame through a VTEP: the VXLAN header with your VNI, outer UDP, outer IPv4 and outer Ethernet. Lower the data size until the outer packet fits a 1500-byte underlay MTU. What is the largest tenant IP packet that fits?' },
    program: { note: 'vxlan_header writes the 8 bytes in wire order. 5000 is 0x001388, so bytes 4–6 are 00 13 88: the most significant byte first, as in every multi-byte network field. The decoder shifts them back together. The last line counts what sits inside the outer IPv4 packet: the tenant\'s IP packet, its inner Ethernet header (14), VXLAN (8), UDP (8) and the outer IPv4 header (20).', code: String.raw`#include <stdio.h>
#include <stdint.h>

// VXLAN header (RFC 7348): flags(8) reserved(24) VNI(24) reserved(8)
void vxlan_header(uint8_t *h, uint32_t vni) {
    h[0] = 0x08;                    // I flag: the VNI field is valid
    h[1] = 0; h[2] = 0; h[3] = 0;
    h[4] = (uint8_t)(vni >> 16);    // VNI, most significant byte first
    h[5] = (uint8_t)(vni >> 8);
    h[6] = (uint8_t)vni;
    h[7] = 0;
}

int main(void) {
    uint8_t h[8];
    vxlan_header(h, 5000);
    printf("VXLAN header for VNI 5000:");
    for (int i = 0; i < 8; i++) printf(" %02x", h[i]);
    printf("\n");
    uint32_t vni = (uint32_t)h[4] << 16 | (uint32_t)h[5] << 8 | h[6];
    printf("I flag: %s, VNI: %u\n", (h[0] & 0x08) ? "set" : "clear", vni);
    int added = 14 + 20 + 8 + 8;    // outer Ethernet + outer IPv4 + UDP + VXLAN
    int outer_ip = 1500 + 14 + 8 + 8 + 20;  // tenant IP packet + inner Ethernet + VXLAN + UDP + IPv4
    printf("added on the wire: %d bytes\n", added);
    printf("1500-byte tenant packet -> %d-byte outer IPv4 packet\n", outer_ip);
    return 0;
}
` },
    internals: [
      '**MTU.** A 1500-byte tenant IP packet becomes a 1550-byte outer IPv4 packet (14 inner Ethernet + 8 VXLAN + 8 UDP + 20 IPv4 added). RFC 7348 says VTEPs must not fragment VXLAN packets. So either the underlay MTU is at least 1550 (data centres often use 9000-byte jumbo frames), or the tenant MTU is lowered to 1450.',
      '**Hash.** The outer UDP **source** port is not fixed: the VTEP computes it from a hash of the inner frame\'s headers. Underlay routers spread traffic over equal-cost paths by hashing the outer addresses and ports, so different inner flows take different paths while one flow stays on one path. Over IPv4 the outer UDP checksum is normally sent as 0, which RFC 7348 allows.',
      '**Learn.** A VTEP must learn which remote VTEP has a given MAC address. Plain VXLAN floods unknown frames to all VTEPs of the VNI and learns inner source MAC → outer source IP, like a switch learning MAC → port. Modern fabrics use **BGP EVPN** instead: VTEPs announce their MACs and IPs as BGP routes.',
      '**Linux.** `ip link add vxlan100 type vxlan id 100 dstport 4789 local 192.0.2.1 remote 198.51.100.7` creates a VTEP. Without `dstport`, the kernel uses its older default port 8472 and iproute2 warns about it.',
    ],
    experiments: [
      'Example 1: VNI 5000 = 0x001388. The header is `08 00 00 00 00 13 88 00`: 08 is the I flag, bytes 4–6 hold the VNI most significant byte first, and the reserved bytes are 0.',
      'Example 2: VNI 16777215 (0xFFFFFF, the largest) gives bytes 4–6 = `ff ff ff`. VNI 16777216 (0x1000000) does not fit: the casts keep only the low 24 bits, so it is written as VNI 0.',
      'Example 3: a 1500-byte tenant IP packet, +14 inner Ethernet +8 VXLAN +8 UDP +20 IPv4, is a 1550-byte outer IP packet. With the 14-byte outer Ethernet header that is 1564 bytes on the wire (without the frame checksum). On a 1500-byte underlay the tenant MTU must be 1500 − 50 = 1450.',
      'Compute the overhead if the outer Ethernet header carries a 4-byte VLAN tag and the underlay is IPv6 (40-byte header).',
    ],
    debug: {
      brief: 'Two VTEPs from different teams cannot talk: one sends VNI 5000, the other receives VNI 8917760. Look at how the VNI bytes are written.',
      code: String.raw`#include <stdio.h>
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
    printf("sent VNI 5000, receiver sees VNI %u\n", vni);
    return 0;
}
`,
      hint: 'Which byte of the VNI should go first on the wire?',
      rootCause: 'The VNI is a 24-bit big-endian field in bytes 4–6. The writer stores the low byte first (88 13 00), so the receiver, which reads it correctly, sees 0x881300 = 8917760. It is the same bug as a missing htons, with 3 bytes instead of 2.',
      fix: 'h[4] = (uint8_t)(vni >> 16); h[5] = (uint8_t)(vni >> 8); h[6] = (uint8_t)vni; Test against a capture from another implementation, not only against your own decoder.',
    },
    quiz: [
      { q: 'How many bytes does VXLAN over IPv4 add to a frame on the wire (no VLAN tags)?', options: ['50', '8', '36', '54'], answer: 0, explain: 'Outer Ethernet 14 + IPv4 20 + UDP 8 + VXLAN 8 = 50. Only the VXLAN header itself is 8.' },
      { q: 'How many different VNIs can VXLAN express?', options: ['About 16 million (2^24)', '4094', '65536 (2^16)', 'About 4 billion (2^32)'], answer: 0, explain: 'The VNI field is 24 bits. 4094 is the usable number of 12-bit VLAN IDs.' },
      { q: 'What does the program print as the header for VNI 4096 (0x001000)?', options: ['08 00 00 00 00 10 00 00', '08 00 00 00 00 00 10 00', '08 00 10 00 00 00 00 00', '00 00 00 00 00 10 00 08'], answer: 0, explain: '0x001000 is written most significant byte first into bytes 4–6: 00 10 00. Byte 0 is the I flag 08; bytes 1–3 and 7 are reserved zeros.' },
      { q: 'Why is the outer UDP source port a hash of the inner headers?', options: ['So underlay routers spread different inner flows over different equal-cost paths', 'To carry the VNI', 'For encryption', 'Because the UDP checksum needs it'], answer: 0, explain: 'Underlay routers only see the outer headers; a source port that varies per inner flow gives their hash something to work with.' },
    ],
    practical: { task: 'The underlay MTU is 1500. What is the largest tenant IP packet that fits through VXLAN over IPv4 without fragmentation? Type the number.', accept: ['1450', '1450 bytes'], hint: 'Outer IP packet = tenant IP packet + inner Ethernet 14 + VXLAN 8 + UDP 8 + outer IPv4 20.', explain: '1500 − 50 = 1450.' },
  }),

  L({
    id: 'm11-vxlan-sflow.2', title: 'sFlow: 1-in-N packet sampling',
    summary: 'sFlow picks on average one packet in N at random. Multiplying the sample counts by N estimates the traffic.',
    prerequisites: ['m11-vxlan-sflow.1'],
    intro: [
      'A switch that forwards millions of packets per second cannot copy every packet to a monitoring server. **sFlow** (version 5 is current) **samples** instead, like an opinion poll. The switch picks on average **1 in N** packets at random, copies the first bytes of each sampled packet (typically 128) with its input and output ports, and sends these samples in UDP datagrams to a **collector**, by default on UDP port 6343.',
      'The collector **estimates** the totals by multiplying. A host seen in 30 samples at a **sampling rate** of 1 in 16 sent about 30 × 16 = 480 packets. The estimate is close to the truth, not exact, and **more samples give a better estimate**.',
      'The sampling must be **random**: each packet has the same 1/N chance. The program models this with a **pseudo-random number generator** (PRNG): a formula that produces numbers that look random but come from a fixed starting value, the **seed**. With the same seed it picks the same packets on every run, so the output is repeatable. Its formula is an **LCG** (linear congruential generator), the example rand() given in the C standard.',
    ],
    terms: [
      { term: 'sFlow', meaning: 'A monitoring protocol based on random 1-in-N packet samples plus interface counters, sent to a collector over UDP (port 6343 by default).' },
      { term: 'Sampling rate', meaning: 'N in "1 in N": on average one sample per N packets.' },
      { term: 'Collector', meaning: 'The server that receives sFlow datagrams and computes traffic estimates.' },
      { term: 'PRNG', meaning: 'Pseudo-random number generator: a formula that produces a repeatable sequence of random-looking numbers.' },
      { term: 'Seed', meaning: 'The PRNG\'s starting value. The same seed gives the same sequence.' },
      { term: 'LCG', meaning: 'Linear congruential generator: a PRNG of the form next = next × a + c (here modulo 2^32).' },
    ],
    program: { note: 'The PRNG is the example rand() given in the C standard: next = next × 1103515245 + 12345 (uint32_t arithmetic wraps modulo 2^32), returning bits 16–30, a number 0–32767. Seed 12345. The traffic is fixed: 320 packets, every 4th one DNS (80) and the rest web (240). A packet is sampled when the random number is divisible by N, a 1-in-8 chance. Compare each estimate with the true count printed beside it.', code: String.raw`#include <stdio.h>
#include <stdint.h>

uint32_t rng = 12345;               // seed: fixed, so every run samples the same packets
uint32_t next_random(void) {        // the example rand() from the C standard (an LCG)
    rng = rng * 1103515245u + 12345u;
    return (rng >> 16) & 0x7fff;    // 0..32767
}

int main(void) {
    int N = 8, packets = 320;
    int sampled_web = 0, sampled_dns = 0;
    for (int i = 0; i < packets; i++) {
        int is_dns = (i % 4 == 0);  // traffic: every 4th packet is DNS, the rest web
        if (next_random() % N == 0) {          // sample with probability 1/N
            if (is_dns) sampled_dns++; else sampled_web++;
        }
    }
    printf("1-in-%d sampling of %d packets\n", N, packets);
    printf("web: %d samples, estimate %d (true 240)\n", sampled_web, sampled_web * N);
    printf("dns: %d samples, estimate %d (true 80)\n", sampled_dns, sampled_dns * N);
    return 0;
}
` },
    internals: [
      '**Error.** How close is an estimate? The sFlow documentation gives a rule of thumb: with c samples, the error is within about ±196 × √(1/c) percent at 95% confidence. The program\'s 11 DNS samples give about ±59% and its 28 web samples about ±37%, so 88 for 80 and 224 for 240 are normal. Thousands of samples bring the error down to a few percent.',
      '**Random, not every Nth.** Traffic is often periodic, and a fixed step can line up with the pattern and see only one kind of packet (the debug exercise shows this).',
      '**Sample.** In a switch, the ASIC picks the packets with a hardware random generator and copies them to the CPU. There an agent (in SONiC, **hsflowd**) builds the sFlow datagrams.',
      '**Count.** Along with packet samples, an sFlow agent sends periodic interface **counter samples** (bytes, packets, errors), which are exact rather than estimated. NetFlow and IPFIX are the flow-based alternative: the device keeps a counter per flow and exports flow records.',
    ],
    experiments: [
      'Example 1: at 1 in 8, 28 web samples estimate 28 × 8 = 224 web packets; the true count is 240. 11 DNS samples estimate 88; the true count is 80.',
      'Example 2: change N to 4 (same seed). Now 61 web and 27 DNS samples are taken, estimating 244 and 108. The web estimate is very close. The DNS one is 35% high, still inside the ±38% expected from 27 samples. More samples narrow the range, but any single estimate can land anywhere in it.',
      'Example 3: change N to 16. Only 10 web and 5 DNS samples remain, estimating 160 and 80. The web estimate is a third too low. The DNS estimate is exactly right, but only by luck: with 5 samples the expected error is about ±88%.',
      'Change the seed from 12345 to another number. The sample counts change, but stay in the same range. Why does the output still stay the same from one run to the next?',
    ],
    debug: {
      brief: 'This sampler takes every 8th packet instead of a random 1 in 8. It reports 320 DNS packets and no web traffic at all, although 240 of the 320 packets are web.',
      code: String.raw`#include <stdio.h>

int main(void) {
    int N = 8, packets = 320;
    int sampled_web = 0, sampled_dns = 0;
    for (int i = 0; i < packets; i++) {
        int is_dns = (i % 4 == 0);  // every 4th packet is DNS, the rest web
        if (i % N == 0) {           // "1 in N": take every Nth packet
            if (is_dns) sampled_dns++; else sampled_web++;
        }
    }
    printf("web: estimate %d (true 240)\n", sampled_web * N);
    printf("dns: estimate %d (true 80)\n", sampled_dns * N);
    return 0;
}
`,
      hint: 'Which packet numbers does i % 8 == 0 select, and which of them are DNS?',
      rootCause: 'Every 8th packet (0, 8, 16, …) is also a multiple of 4, so every sampled packet is DNS. A fixed step lines up with the periodic traffic and sees only one kind of packet. This is why sFlow samples at random.',
      fix: 'Sample at random with probability 1/N, as in the program: if (next_random() % N == 0) ….',
    },
    quiz: [
      { q: 'A collector receives 500 samples for a port sampled at 1 in 2000. About how many packets passed?', options: ['1 000 000', '500', '2000', '4'], answer: 0, explain: '500 × 2000 = 1 000 000. It is an estimate; with 500 samples the error is around ±9%.' },
      { q: 'Why must sFlow sampling be random rather than every Nth packet?', options: ['Periodic traffic can line up with a fixed step, so some kinds of packets are always or never sampled', 'Random sampling takes fewer samples', 'Every Nth packet is not allowed by UDP', 'Random sampling gives exact counts'], answer: 0, explain: 'With every 8th packet and DNS every 4th, the debug program sees only DNS. Random sampling gives every packet the same chance.' },
      { q: 'The program is run twice. What happens to the sample counts?', options: ['They are the same both times: the seed is fixed', 'They differ each run, because the samples are random', 'The second run takes no samples', 'It depends on the time of day'], answer: 0, explain: 'A PRNG with the same seed produces the same sequence, so the same packets are picked every run.' },
      { q: 'On which UDP port does an sFlow collector listen by default?', options: ['6343', '4789', '179', '514'], answer: 0, explain: 'sFlow uses UDP 6343. 4789 is VXLAN, 179 is BGP (TCP), 514 is syslog.' },
    ],
    practical: { task: 'A port is sampled at 1 in 1000, and the collector has 250 samples from one host. About how many packets did that host send? Type the number.', accept: ['250000', '250 000', '250,000'], hint: 'Multiply the samples by N.', explain: '250 × 1000 = 250 000 packets (an estimate, within roughly ±12%).' },
  }),
];
