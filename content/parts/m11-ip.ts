import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 11, status: 'ready' });

// m11-ip split into 3 one-idea lessons: IPv4 addresses and the IPv4 header, prefix masks, IPv6 addresses.
// Facts: IPv4 (RFC 791), CIDR (RFC 4632), private ranges (RFC 1918), documentation ranges (RFC 5737, RFC 3849),
// IPv6 (RFC 8200, RFC 4291), IPv6 text form (RFC 5952). The simulator has no inet_pton/inet_ntop, so the
// programs convert addresses by hand with shifts; all are simulated.
export const parts: Lesson[] = [
  L({
    id: 'm11-ip.1', title: 'IPv4 addresses and the IPv4 header',
    summary: 'An IPv4 address is a 32-bit number written as four decimal bytes. The IPv4 header (20 to 60 bytes, RFC 791) carries it, together with the TTL, the protocol and the lengths.',
    prerequisites: ['m11-layers', 'm3-bitwise'],
    intro: [
      'An **IPv4 address** is a 32-bit number. People write it as four decimal bytes separated by dots, the **dotted quad**: 192.0.2.1 is the bytes c0 00 02 01, the number 0xC0000201. In C it fits in a `uint32_t`: shift each byte into place and OR them together.',
      'Every IPv4 packet starts with a header (RFC 791), stored big-endian. Byte 0 holds two 4-bit fields: the **version** (4) in the high half and the **IHL** (internet header length) in the low half. Bytes 2-3 are the **total length** of the packet, header included. Byte 8 is the **TTL**, byte 9 the **protocol** (17 UDP, 6 TCP). Bytes 12-15 are the source address and bytes 16-19 the destination address.',
      '**IHL counts 32-bit words, not bytes.** It is usually 5: 5 × 4 = 20 bytes. It can go up to 15 (60 bytes) when the header carries **options**. So the payload starts at byte IHL × 4, which is not always 20.',
      'Some ranges are special. 10.x.x.x, 172.16.x.x to 172.31.x.x and 192.168.x.x are **private** (RFC 1918): used inside homes and companies, not routed on the Internet. 127.x.x.x is **loopback**: this machine. 192.0.2.x, 198.51.100.x and 203.0.113.x are for **documentation** (RFC 5737), which is why this module uses them in examples.',
    ],
    terms: [
      { term: 'IPv4 address', meaning: 'A 32-bit address of a host interface at the internet layer.' },
      { term: 'Dotted quad', meaning: 'The usual text form: four decimal bytes separated by dots, such as 192.0.2.1.' },
      { term: 'IHL', meaning: 'Internet header length: the low 4 bits of byte 0, the header size in 32-bit words (5 to 15).' },
      { term: 'Total length', meaning: 'Bytes 2-3 of the IPv4 header: header plus payload, in bytes.' },
      { term: 'TTL', meaning: 'Time to live: a hop counter every router decrements. At 0 the packet is dropped, so a loop cannot keep a packet alive forever.' },
      { term: 'Options', meaning: 'Optional extra header fields after the first 20 bytes. They make IHL bigger than 5.' },
    ],
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\nint main(void) {\n    // an IPv4 header as it arrives (RFC 791 layout), followed by a UDP header\n    const uint8_t h[28] = {0x45, 0x00, 0x00, 0x21, 0x00, 0x00, 0x40, 0x00,\n                           64, 17, 0x00, 0x00, 192, 0, 2, 1, 198, 51, 100, 7,\n                           0xc3, 0x50, 0x00, 0x35, 0x00, 0x0d, 0x00, 0x00};\n    int version = h[0] >> 4;                  // high 4 bits\n    int ihl = h[0] & 0x0f;                    // low 4 bits: length in 32-bit words\n    int total = h[2] << 8 | h[3];\n    uint32_t src = (uint32_t)h[12] << 24 | (uint32_t)h[13] << 16 | (uint32_t)h[14] << 8 | h[15];\n    printf(\"version %d, header %d words = %d bytes, total length %d\\n\", version, ihl, ihl * 4, total);\n    printf(\"TTL %d, protocol %d\\n\", h[8], h[9]);\n    printf(\"source %u.%u.%u.%u = 0x%08x\\n\", src >> 24, (src >> 16) & 255, (src >> 8) & 255, src & 255, (unsigned)src);\n    printf(\"destination %d.%d.%d.%d\\n\", h[16], h[17], h[18], h[19]);\n    const uint8_t *udp = h + ihl * 4;         // the payload starts after the header\n    printf(\"payload starts at byte %d: UDP port %d\\n\", ihl * 4, udp[2] << 8 | udp[3]);\n    return 0;\n}\n", note: 'h[] is an IPv4 header followed by the start of a UDP header. h[0] = 0x45 splits into version 4 (h[0] >> 4) and IHL 5 (h[0] & 0x0f). src is built from four bytes with shifts and OR, then printed both as a dotted quad and as one 32-bit hex number. The UDP header is found at h + IHL × 4, not at a fixed 20. (The total length says 33 because 5 data bytes would follow; they are not in the array.)' },
    internals: [
      '**Header.** The other fields: DSCP/ECN (byte 1, priority and congestion marks); identification, flags and fragment offset (bytes 4-7, used when a packet is split into fragments); and a header checksum (bytes 10-11) that covers only the header. Every router decrements the TTL, so it must recompute the checksum too.',
      '**Fragment.** If a packet is bigger than the next link\'s MTU, an IPv4 router may split it into **fragments** that the destination reassembles. If the DF ("don\'t fragment") flag is set, it drops the packet instead and reports the problem with an ICMP message. Modern hosts set DF and find the path MTU instead.',
      '**Store.** Linux keeps an IPv4 address in `struct in_addr` as a 32-bit value in **network byte order**, so 192.0.2.1 is the bytes c0 00 02 01 in memory on every CPU. `inet_pton()` converts text to that form and `inet_ntop()` converts back. This program keeps the address as a plain number (host order) so it can use shifts directly. That is fine as long as you convert at the boundary.',
    ],
    experiments: [
      'Example 1: first byte 0x45 = 0100 0101. The high 4 bits are 4 (IPv4). The low 4 bits are 5: 5 × 4 = 20 bytes of header, no options.',
      'Example 2: first byte 0x46. IHL is 6, so the header is 24 bytes (4 bytes of options) and the payload starts at byte 24.',
      'Example 3: 10.0.0.1 = 0x0a << 24 | 0x00 << 16 | 0x00 << 8 | 0x01 = 0x0a000001. Each byte takes 8 bits, and the first byte takes the highest 8.',
      'In the program, change h[8] to 1. A router that receives this packet decrements the TTL to 0 and drops it instead of forwarding it.',
    ],
    debug: {
      brief: 'This packet carries a 4-byte option (IHL 6). The UDP header behind it has source port 50000 and destination port 53, but the program prints source port 37892 and destination port 0.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\nint main(void) {\n    // IPv4 header with IHL 6: 20 fixed bytes + 4 bytes of options, then UDP\n    const uint8_t h[32] = {0x46, 0, 0, 37, 0, 0, 0x40, 0, 64, 17, 0, 0,\n                           192, 0, 2, 1, 198, 51, 100, 7,  0x94, 0x04, 0, 0,\n                           0xc3, 0x50, 0x00, 0x35, 0x00, 0x0d, 0x00, 0x00};\n    const uint8_t *udp = h + 20;               // skip the IPv4 header\n    printf(\"UDP source port %d, destination port %d\\n\", udp[0] << 8 | udp[1], udp[2] << 8 | udp[3]);\n    return 0;\n}\n",
      hint: 'How long is this IPv4 header? Look at the low 4 bits of h[0].',
      rootCause: 'The code assumes every IPv4 header is 20 bytes. Here IHL is 6, so the header is 24 bytes, and h + 20 points at the option bytes 94 04 00 00 (a router alert option): 0x9404 = 37892 and 0.',
      fix: '`const uint8_t *udp = h + (h[0] & 0x0f) * 4;` Always use IHL × 4 to find the payload.',
    },
    quiz: [
      { q: 'The first byte of an IPv4 header is 0x4f. How long is the header?', options: ['60 bytes', '15 bytes', '20 bytes', '79 bytes'], answer: 0, explain: 'IHL is the low 4 bits, 0xf = 15 words; 15 × 4 = 60 bytes, the maximum.' },
      { q: 'What does this print?', code: `uint32_t a = (uint32_t)192 << 24 | 168u << 16 | 1u << 8 | 1u;\nprintf("0x%08x\\n", (unsigned)a);`, options: ['0xc0a80101', '0x0101a8c0', '0xc0a8011', '0x192168011'], answer: 0, explain: '192 = 0xc0, 168 = 0xa8, 1 = 0x01, 1 = 0x01, from the highest byte down: 0xc0a80101.' },
      { q: 'An IPv4 header has IHL 5 and total length 0x0054. How many payload bytes follow the header?', options: ['64', '84', '79', '54'], answer: 0, explain: '0x0054 = 84 bytes in total, minus the 20-byte header = 64.' },
      { q: 'Which IPv4 header field does every router decrement?', options: ['TTL', 'Protocol', 'Total length', 'IHL'], answer: 0, explain: 'The TTL goes down by one at each router; at 0 the packet is dropped.' },
    ],
    practical: { task: 'The first byte of an IPv4 header is 0x47. How many bytes long is the header?', accept: ['28', '28 bytes'], hint: 'The low 4 bits are the length in 32-bit words.', explain: 'IHL = 7, and 7 × 4 = 28 bytes (8 bytes of options).' },
  }),

  L({
    id: 'm11-ip.2', title: 'Prefix lengths and subnet masks',
    summary: 'A prefix length /n gives a mask of n one-bits. AND with the mask gives the network address, and comparing network parts decides: same subnet, or via the router.',
    prerequisites: ['m11-ip.1'],
    intro: [
      'An IPv4 address is **hierarchical**, like a street and a house number: the first part names the network, the rest the host on that network. The **prefix length (/n)**, written after a slash, says where the split is. In 192.168.10.77/26 the first 26 bits are the **network part** and the last 6 bits the **host part**. Any length is allowed: that is **CIDR**, classless inter-domain routing.',
      'The same split as a 32-bit value is the **subnet mask**: 26 one-bits followed by 6 zero-bits, 255.255.255.192. **AND with the mask keeps the network bits.** Clearing all host bits gives the **network address** (192.168.10.64). Setting all host bits gives the **broadcast address** (192.168.10.127). Together these are the **network / broadcast address** pair. The addresses in between are for hosts: 2⁶ - 2 = 62 of them.',
      'Every host uses this to decide where to send a packet. If `(destination & mask) == (my_address & mask)`, the destination is on the same link and the host sends the frame straight to it. Otherwise it sends the frame to its **default gateway**, a router, which forwards it onward.',
    ],
    terms: [
      { term: 'Prefix length (/n)', meaning: 'How many leading bits of the address are the network part.' },
      { term: 'Subnet mask', meaning: 'The prefix as a 32-bit value: n one-bits, then zero-bits. /24 is 255.255.255.0.' },
      { term: 'Network / broadcast address', meaning: 'The address with all host bits 0 / all host bits 1. Neither is given to a host (except on /31 and /32).' },
      { term: 'CIDR', meaning: 'Classless inter-domain routing (RFC 4632): any prefix length, written address/length.' },
      { term: 'Default gateway', meaning: 'The router a host sends packets to when the destination is not on its own subnet.' },
    ],
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\nvoid print_ip(const char *label, uint32_t a) {\n    printf(\"%-10s %u.%u.%u.%u\\n\", label, a >> 24, (a >> 16) & 255, (a >> 8) & 255, a & 255);\n}\n\nuint32_t make_mask(int len) {\n    if (len == 0) return 0;                   // shifting a 32-bit value by 32 is undefined\n    return 0xFFFFFFFFu << (32 - len);\n}\n\nint main(void) {\n    uint32_t addr = 192u << 24 | 168u << 16 | 10u << 8 | 77u;   // 192.168.10.77\n    int len = 26;\n    uint32_t mask = make_mask(len);\n    uint32_t net = addr & mask;               // keep the network bits\n    uint32_t bcast = net | ~mask;             // set all the host bits\n    print_ip(\"mask\", mask);\n    print_ip(\"network\", net);\n    print_ip(\"broadcast\", bcast);\n    printf(\"usable hosts: %u\\n\", (1u << (32 - len)) - 2);\n    uint32_t other = 192u << 24 | 168u << 16 | 10u << 8 | 130u; // 192.168.10.130\n    printf(\"192.168.10.130: %s\\n\", (other & mask) == net ? \"same subnet\" : \"another subnet, via the router\");\n    return 0;\n}\n", note: 'make_mask() shifts 32 one-bits left by the number of host bits, which leaves len one-bits at the top. One AND gives the network address, one OR with ~mask sets every host bit for the broadcast address. The last line compares network parts: 130 is above 127, the end of this /26, so it is on another subnet.' },
    internals: [
      '**Build the mask.** `0xFFFFFFFFu << (32 - len)` is undefined for len = 0: C17 6.5.7 says shifting by the width of the type or more is undefined behaviour. That is why make_mask() returns 0 for /0 itself. /0 is the **default route**, 0.0.0.0/0: its mask is 0, so every address matches it.',
      '**Edge cases.** Two prefix lengths are special. A /31 (RFC 3021) has two usable addresses and no broadcast address; it is used on point-to-point links between routers. A /32 names exactly one host.',
      '**Wrong mask.** A wrong mask breaks the "same subnet?" decision. A host with a mask that is too short tries to reach remote machines directly, and gets no answer. One with a mask that is too long sends local traffic to the router.',
    ],
    experiments: [
      'Example 1: 10.20.30.40/24. The mask is 255.255.255.0, so the network address is 10.20.30.0 and the broadcast address is 10.20.30.255: 254 hosts.',
      'Example 2: 192.168.10.77/26 (the program). 77 = 0100 1101. Keeping the top 2 bits of the last byte gives 0100 0000 = 64. Network 192.168.10.64, broadcast .127, hosts .65 to .126.',
      'Example 3: /0. 32 - 0 = 32 would be a shift by the whole width of the type, which C leaves undefined, so make_mask() handles it separately. The mask is 0.0.0.0 and every address is on "the same network". That is what a default route means.',
      'In the program, change len to 30 and predict the number of usable hosts before running it (2² - 2).',
    ],
    debug: {
      brief: 'This mask function works for /24 and /8, but for the default route /0 it returns 255.255.255.255 instead of 0.0.0.0 (gcc 13.3 -O0 on x86-64 Ubuntu 24.04 printed that). Step it in the simulator and read the warning.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\n// mask for a prefix length: len one-bits followed by zero-bits\nuint32_t make_mask(int len) {\n    return 0xFFFFFFFFu << (32 - len);\n}\n\nvoid print_ip(const char *label, uint32_t a) {\n    printf(\"%s %u.%u.%u.%u\\n\", label, a >> 24, (a >> 16) & 255, (a >> 8) & 255, a & 255);\n}\n\nint main(void) {\n    int lens[3] = {24, 8, 0};               // /0 is the default route 0.0.0.0/0\n    for (int i = 0; i < 3; i++) {\n        printf(\"/%d:\", lens[i]);\n        print_ip(\" mask\", make_mask(lens[i]));\n    }\n    return 0;\n}\n",
      hint: 'What is 32 - len when len is 0, and what does C say about shifting a 32-bit value by 32?',
      rootCause: 'For len = 0 the shift count is 32, the full width of unsigned int: C17 6.5.7 makes that undefined behaviour, so no result is guaranteed. On x86-64 the shift instruction uses only the low 5 bits of the count (32 & 31 = 0), so the value was shifted by 0 and stayed 0xFFFFFFFF. Built with -fsanitize=undefined, the program reports "shift exponent 32 is too large for 32-bit type \'unsigned int\'".',
      fix: 'Handle len == 0 separately (`if (len == 0) return 0;`), or shift a 64-bit value: `(uint32_t)(0xFFFFFFFFull << (32 - len))`, which is defined for 0 to 32.',
    },
    quiz: [
      { q: 'What is the network address of 172.16.5.1/20?', options: ['172.16.0.0', '172.16.5.0', '172.16.4.0', '172.0.0.0'], answer: 0, explain: '/20 keeps the top 4 bits of the third byte: 5 = 0000 0101 AND 1111 0000 = 0. So 172.16.0.0/20, which spans 172.16.0.0 to 172.16.15.255.' },
      { q: 'How many usable host addresses does a /27 have?', options: ['30', '32', '27', '14'], answer: 0, explain: '32 - 27 = 5 host bits: 2⁵ = 32 addresses, minus the network and broadcast addresses = 30.' },
      { q: 'Host 10.0.0.1/24 sends to 10.0.1.5. Where does it send the frame?', options: ['To its default gateway', 'Directly to 10.0.1.5', 'To the broadcast address', 'Nowhere: it is a private address'], answer: 0, explain: '10.0.1.5 AND 255.255.255.0 = 10.0.1.0, not 10.0.0.0: another subnet, so the router handles it.' },
      { q: 'What does `0xFFFFFFFFu << 32` evaluate to in C17 (unsigned int is 32 bits)?', options: ['It is undefined behaviour: no particular value', '0', '0xFFFFFFFF', '1'], answer: 0, explain: 'Shifting by the width of the type or more is undefined (C17 6.5.7). x86-64 hardware happens to give 0xFFFFFFFF, but nothing is guaranteed.' },
    ],
    practical: { task: 'Write the subnet mask for /22 in dotted decimal.', accept: ['255.255.252.0'], hint: '22 = 8 + 8 + 6: the third byte has 6 one-bits.', explain: '1111 1100 = 252, so 255.255.252.0.' },
  }),

  L({
    id: 'm11-ip.3', title: 'IPv6 addresses',
    summary: 'An IPv6 address is 128 bits. C keeps it as 16 bytes, and text writes it as eight hex groups, shortened by the RFC 5952 rules.',
    prerequisites: ['m11-ip.2'],
    intro: [
      '**IPv6** exists because the 2³² (about 4.3 billion) IPv4 addresses ran out. An **IPv6 address** is 128 bits (RFC 4291). No standard C integer type is that wide, so programs keep it as 16 bytes, the way Linux\'s `struct in6_addr` does.',
      'The text form is eight **groups** of 16 bits in hex, separated by colons: 2001:0db8:0000:0001:0000:0000:0000:0025. **Each group is one 16-bit piece**, written as up to four hex digits.',
      'RFC 5952 fixes one shortest form. Drop leading zeros in each group (0db8 becomes db8, 0000 becomes 0). Replace the longest run of two or more zero groups by **::**, only once; if two runs are equal, the first. Keep a single zero group as 0, and use lower case. The example becomes 2001:db8:0:1::25.',
      'Subnets are almost always **/64**, as in 2001:db8:0:1::25/64: the first 64 bits (8 bytes) name the network, the last 64 bits the interface. **Two addresses are on the same /64 when their first 8 bytes are equal.** The IPv6 header (RFC 8200) is a fixed 40 bytes, has no header checksum, and its EtherType is 0x86DD.',
    ],
    terms: [
      { term: 'IPv6 address', meaning: 'A 128-bit internet-layer address, written as eight 16-bit hex groups.' },
      { term: 'Group', meaning: 'One 16-bit piece of an IPv6 address, written as up to four hex digits.' },
      { term: '::', meaning: 'Stands for one run of zero groups. It may appear only once in an address.' },
      { term: '/64', meaning: 'The usual IPv6 subnet size: the first 64 bits are the network, the last 64 the interface.' },
    ],
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\n// Print 16 address bytes as text, following RFC 5952.\nvoid print6(const uint8_t *a) {\n    int g[8], best = -1, blen = 1;            // longest run of zero groups (needs 2 or more)\n    for (int i = 0; i < 8; i++) g[i] = a[2 * i] << 8 | a[2 * i + 1];\n    for (int i = 0; i < 8; i++) {\n        int n = 0;\n        while (i + n < 8 && g[i + n] == 0) n++;\n        if (n > blen) { best = i; blen = n; }  // \">\" keeps the first of equal runs\n    }\n    for (int i = 0; i < 8; i++) {\n        if (i == best) { printf(\"::\"); i += blen - 1; continue; }\n        if (i > 0 && i != best + blen) printf(\":\");\n        printf(\"%x\", g[i]);                   // lower case, no leading zeros\n    }\n    printf(\"\\n\");\n}\n\nint main(void) {\n    const uint8_t a[4][16] = {\n        {0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0x25},\n        {0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1},\n        {0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1},\n        {0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1}};\n    for (int i = 0; i < 4; i++) print6(a[i]);\n    return 0;\n}\n", note: 'print6() first joins each pair of bytes into a 16-bit group. Then it finds the longest run of zero groups; blen starts at 1, so a run must be 2 or longer to count, and ">" keeps the first of two equal runs. Then it prints the groups with %x (lower case, no leading zeros), writing "::" for the chosen run. The second address has two runs of two zeros: only the first is shortened. The third has a single 0 group, which stays.' },
    internals: [
      '**Header.** The 40-byte IPv6 header holds: version (6), traffic class, flow label, payload length, **next header** (the protocol number, as in IPv4: 17 UDP, 6 TCP), **hop limit** (IPv4\'s TTL), and the 16-byte source and destination addresses. Routers never fragment IPv6 packets. There is no broadcast: multicast replaces it.',
      '**Compare.** Prefix matching works on bytes: a /64 match is `memcmp(a, b, 8) == 0`. Prefixes that are not a multiple of 8 need a mask on the last partial byte, as in the IPv4 lesson.',
      '**Special addresses (optional).** ::1 is loopback. fe80::/10 link-local addresses exist on every IPv6 interface. 2001:db8::/32 is reserved for documentation (RFC 3849). Hosts usually pick the last 64 bits of their address themselves after a router announces the /64 prefix (SLAAC).',
    ],
    experiments: [
      'Example 1: 2001:0db8:0000:0001:0000:0000:0000:0025. Drop leading zeros: 2001:db8:0:1:0:0:0:25. The run of three zero groups becomes ::, giving 2001:db8:0:1::25.',
      'Example 2: 2001:db8:0:0:1:0:0:1 has two runs of two zero groups. RFC 5952 shortens the first: 2001:db8::1:0:0:1. Using :: twice would be ambiguous: a reader could not tell how many zeros each one stands for.',
      'Example 3: 2001:db8:0:1::25 and 2001:db8:0:1::7 share their first 8 bytes (20 01 0d b8 00 00 00 01), so they are on the same /64. 2001:db8:0:2::7 differs in byte 7, so it is on another /64.',
      'Add the all-zero address (16 zero bytes) to the program. What does print6() print? (RFC 5952 writes it as ::.)',
    ],
    debug: {
      brief: 'This print6() prints 2001:db8::1:1:1:1:1 for the address 2001:db8:0:1:1:1:1:1. RFC 5952 says the right text is 2001:db8:0:1:1:1:1:1.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\nvoid print6(const uint8_t *a) {\n    int g[8], best = -1, blen = 0;            // longest run of zero groups\n    for (int i = 0; i < 8; i++) g[i] = a[2 * i] << 8 | a[2 * i + 1];\n    for (int i = 0; i < 8; i++) {\n        int n = 0;\n        while (i + n < 8 && g[i + n] == 0) n++;\n        if (n > blen) { best = i; blen = n; }\n    }\n    for (int i = 0; i < 8; i++) {\n        if (i == best) { printf(\"::\"); i += blen - 1; continue; }\n        if (i > 0 && i != best + blen) printf(\":\");\n        printf(\"%x\", g[i]);\n    }\n    printf(\"\\n\");\n}\n\nint main(void) {\n    const uint8_t a[16] = {0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1};\n    print6(a);\n    return 0;\n}\n",
      hint: 'How long must a run of zero groups be before it may become "::"? Look at the starting value of blen.',
      rootCause: 'blen starts at 0, so a run of just one zero group (n = 1 > 0) is chosen and replaced by "::". RFC 5952 section 4.2.2 says :: must not shorten a single 16-bit 0 field.',
      fix: 'Start with `blen = 1`, so only runs of 2 or more zero groups beat it.',
    },
    quiz: [
      { q: 'What is the RFC 5952 form of 2001:0db8:0000:0000:0000:0000:0000:0001?', options: ['2001:db8::1', '2001:db8:0:0:0:0:0:1', '2001:0db8::0001', '2001:db8::0:1'], answer: 0, explain: 'Leading zeros go, and the longest zero run (six groups) becomes ::.' },
      { q: 'What is the RFC 5952 form of 2001:db8:0:0:1:0:0:1?', options: ['2001:db8::1:0:0:1', '2001:db8:0:0:1::1', '2001:db8::1::1', '2001:DB8::1:0:0:1'], answer: 0, explain: 'The two zero runs are equally long, so the first is shortened. :: may appear only once, and hex digits are lower case.' },
      { q: 'How many bytes does an IPv6 address take?', options: ['16', '8', '32', '128'], answer: 0, explain: '128 bits / 8 = 16 bytes.' },
      { q: 'Which statement about the IPv6 header is true?', options: ['It is a fixed 40 bytes and has no header checksum', 'It has a header checksum like IPv4', 'Its addresses are 64 bits', 'Routers fragment large IPv6 packets'], answer: 0, explain: 'IPv6 dropped the header checksum and fragmentation by routers; addresses are 128 bits.' },
    ],
    practical: { task: 'How many bytes at the start of two IPv6 addresses must be equal for them to be on the same /64?', accept: ['8', '8 bytes', 'eight'], hint: '64 bits, 8 bits per byte.', explain: '64 / 8 = 8 bytes: in C, memcmp(a, b, 8) == 0.' },
  }),
];
