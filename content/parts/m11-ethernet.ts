import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 11, status: 'ready' });

// m11-ethernet split into 3 one-idea lessons: the frame layout and size limits, MAC addresses, EtherType.
// Facts: Ethernet II framing (RFC 894, IEEE 802.3 size limits), MAC address bits (IEEE 802), EtherType values
// as in <linux/if_ether.h>. All programs are simulated and work on byte arrays.
export const parts: Lesson[] = [
  L({
    id: 'm11-ethernet.1', title: 'The Ethernet frame',
    summary: 'An Ethernet II frame is destination MAC, source MAC, EtherType, a 46-1500-byte payload and a 4-byte FCS. **Every frame is 64 to 1518 bytes.**',
    prerequisites: ['m11-layers', 'm1-ethertype', 'm1-bitmask'],
    intro: [
      '**Ethernet** carries frames between devices on the same link: computers, switches and routers joined by cables. An **Ethernet II frame** is an envelope with a fixed layout. Bytes 0-5 are the **destination MAC address**, bytes 6-11 the **source MAC address**, and bytes 12-13 the **EtherType**, which says what the payload is. Then comes the payload, and last a 4-byte **FCS** (frame check sequence), a checksum the network card computes.',
      'The IEEE 802.3 standard fixes the sizes. **The payload is 46 to 1500 bytes.** 1500 is the usual **MTU** (maximum transmission unit): the biggest payload the link carries. A payload shorter than 46 bytes gets **padding**: zero bytes up to 46. Add the 14-byte header and the 4-byte FCS, and every frame is 64 to 1518 bytes.',
      'On the cable, each frame also has a 7-byte **preamble** and a 1-byte **start frame delimiter** in front (**Preamble / SFD**), and a gap of at least 12 byte times after it. These are not part of the frame. Software never sees them.',
    ],
    terms: [
      { term: 'Ethernet II frame', meaning: 'dst MAC (6) + src MAC (6) + EtherType (2) + payload (46-1500) + FCS (4).' },
      { term: 'FCS', meaning: 'Frame check sequence: a CRC-32 over the frame, added by the sending card and checked by the receiving card.' },
      { term: 'MTU', meaning: 'Maximum transmission unit: the largest payload a link carries, 1500 bytes on standard Ethernet.' },
      { term: 'Padding', meaning: 'Zero bytes added after a short payload so the frame reaches the 64-byte minimum.' },
      { term: 'Preamble / SFD', meaning: 'A 7-byte bit pattern plus a 1-byte start frame delimiter, sent before every frame so the receiver can synchronize.' },
    ],
    program: { code: "#include <stdio.h>\n\n// Ethernet II: dst MAC (6) + src MAC (6) + EtherType (2) + payload (46..1500) + FCS (4)\nint frame_size(int payload) {\n    if (payload > 1500) return -1;              // more than the MTU: it does not fit\n    int pad = payload < 46 ? 46 - payload : 0;  // short payloads are padded up to 46\n    return 14 + payload + pad + 4;\n}\n\nint main(void) {\n    int sizes[5] = {5, 28, 46, 1500, 1501};\n    for (int i = 0; i < 5; i++) {\n        int p = sizes[i];\n        int f = frame_size(p);\n        if (f < 0) printf(\"payload %4d: too big for a 1500-byte MTU\\n\", p);\n        else printf(\"payload %4d: padding %2d, frame %4d bytes\\n\", p, f - 18 - p, f);\n    }\n    return 0;\n}\n", note: 'frame_size() adds the fixed parts (14-byte header, 4-byte FCS) to the payload, plus padding when the payload is under 46 bytes. Small payloads all give the 64-byte minimum; 1500 gives the 1518-byte maximum; 1501 does not fit in one frame. The padding column is the frame size minus 18 fixed bytes minus the payload.' },
    internals: [
      '**Send.** The sending card computes the FCS, a CRC-32 over everything from the destination MAC to the end of the payload, padding included.',
      '**Check.** The receiving card recomputes it. A frame with a bad FCS is dropped and only counted (`ip -s link` shows it under RX errors). The operating system normally never sees the FCS, so capture tools show a full-size frame as 1514 bytes.',
      '**Unpad.** Padding is not part of the payload\'s data. The layer above knows the real length: an IPv4 packet carries its own total length, and IP ignores any bytes after it.',
      '**Why 64 bytes.** Early Ethernet shared one cable between many hosts. A sender had to still be transmitting when a collision from the far end of the longest allowed cable came back: 512 bit times, which is 64 bytes. Switched full-duplex Ethernet has no collisions, but the minimum stayed for compatibility.',
      '**Bigger frames (optional).** An 802.1Q VLAN tag adds 4 bytes, so a tagged frame can be 1522 bytes. **Jumbo frames** (MTUs up to about 9000 bytes) are common in data centres but are not part of the standard, and must be configured on every device along the path.',
    ],
    experiments: [
      'Example 1: a 5-byte payload needs 46 - 5 = 41 bytes of padding. Frame = 14 + 5 + 41 + 4 = 64 bytes, the minimum.',
      'Example 2: an IPv4/UDP datagram with 10 data bytes is a 20 + 8 + 10 = 38-byte payload. It gets 46 - 38 = 8 bytes of padding, and the frame is 64 bytes.',
      'Example 3: a 1500-byte payload gives 14 + 1500 + 4 = 1518 bytes, the maximum. A 1501-byte IP packet does not fit. The sender must use smaller packets, or IPv4 must split it into fragments.',
      'In the program, change the first size from 5 to 45, then to 46. Which one still needs padding, and how much?',
    ],
    debug: {
      brief: 'frame_size() should give 64 bytes for a 5-byte payload, but it prints 82. For 100 bytes it prints the correct 118.',
      code: "#include <stdio.h>\n\n// frame size for a payload, including the 14-byte header and 4-byte FCS\nint frame_size(int payload) {\n    int pad = payload < 64 ? 64 - payload : 0;   // pad short frames to the minimum\n    return 14 + payload + pad + 4;\n}\n\nint main(void) {\n    printf(\"payload 5: frame %d bytes\\n\", frame_size(5));\n    printf(\"payload 100: frame %d bytes\\n\", frame_size(100));\n    return 0;\n}\n",
      hint: 'Does the 64-byte minimum count only the payload, or the whole frame?',
      rootCause: 'The minimum of 64 bytes is for the whole frame, header and FCS included. The code pads the payload itself to 64, then adds 18 more bytes: 14 + 64 + 4 = 82. Large payloads need no padding, so they come out right and hide the bug.',
      fix: 'Pad the payload to 46: `int pad = payload < 46 ? 46 - payload : 0;` (46 = 64 - 14 - 4).',
    },
    quiz: [
      { q: 'What is the smallest Ethernet II frame, counting the header and FCS?', options: ['64 bytes', '46 bytes', '60 bytes', '84 bytes'], answer: 0, explain: '14 + 46 + 4 = 64. (84 also counts the preamble, SFD and gap, which are not part of the frame.)' },
      { q: 'What is the largest untagged frame on a link with the standard 1500-byte MTU, counting the header and FCS?', options: ['1518', '1500', '1514', '1522'], answer: 0, explain: '14 + 1500 + 4 = 1518. With an 802.1Q tag it is 1522; captures usually show 1514 because the card strips the FCS.' },
      { q: 'A frame carries a 20-byte payload. How many bytes of padding are added?', options: ['26', '44', '40', '0'], answer: 0, explain: 'The payload must be at least 46 bytes: 46 - 20 = 26.' },
      { q: 'A frame arrives with a corrupted FCS. What normally happens?', options: ['The card drops it and increments an error counter', 'The card asks the sender to resend it', 'IP repairs it with its own checksum', 'The switch corrects the bad bits'], answer: 0, explain: 'Ethernet has no retransmission. A bad frame is just dropped; a protocol higher up (such as TCP) notices the missing data later.' },
    ],
    practical: { task: 'How many bytes is the Ethernet II frame for a 1000-byte payload, counting the header and FCS?', accept: ['1018', '1018 bytes'], hint: 'No padding is needed above 46 bytes.', explain: '14 + 1000 + 4 = 1018.' },
  }),

  L({
    id: 'm11-ethernet.2', title: 'MAC addresses',
    summary: 'A MAC address is 48 bits. In its first byte, bit 0 marks a multicast address and bit 1 a locally administered one.',
    prerequisites: ['m11-ethernet.1'],
    intro: [
      'A **MAC address** (media access control address) is the 48-bit address of a network interface. It is written as six hex bytes separated by colons: `02:42:ac:11:00:02`. Every frame carries two: the destination (bytes 0-5) and the source (bytes 6-11).',
      'Bit 0 of the first byte (value 0x01) is the **group** bit, and it sorts addresses into **unicast / multicast / broadcast**. **Bit 0 clear = unicast**: one interface. **Bit 0 set = multicast**: every interface that joined that group. The all-ones address `ff:ff:ff:ff:ff:ff` is **broadcast**: every device on the link accepts it.',
      'Bit 1 of the first byte (value 0x02) says who assigned the address. Clear means **universally administered**: burnt in by the manufacturer, and the first three bytes are the vendor\'s **OUI** (organizationally unique identifier, assigned by the IEEE). Set means **locally administered**: chosen by software, as virtual machines and containers do. Each test is one bitwise AND with a mask.',
    ],
    terms: [
      { term: 'MAC address', meaning: 'A 48-bit link-layer address of a network interface, written as six hex bytes.' },
      { term: 'Unicast / multicast / broadcast', meaning: 'For one interface / for every member of a group (bit 0 of byte 0 set) / for every interface on the link (all ones).' },
      { term: 'OUI', meaning: 'The first 3 bytes of a universally administered MAC address: the vendor\'s number, assigned by the IEEE.' },
      { term: 'Locally administered', meaning: 'A MAC address chosen by software. Bit 1 of the first byte is 1.' },
    ],
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\n// Bit 0 of the first byte: group (multicast). Bit 1: locally administered.\nvoid classify(const uint8_t *m) {\n    printf(\"%02x:%02x:%02x:%02x:%02x:%02x  \", m[0], m[1], m[2], m[3], m[4], m[5]);\n    int all_ff = 1;\n    for (int i = 0; i < 6; i++) if (m[i] != 0xff) all_ff = 0;\n    if (all_ff) { printf(\"broadcast\\n\"); return; }\n    printf(\"%s, \", (m[0] & 0x01) ? \"multicast\" : \"unicast\");\n    printf(\"%s\\n\", (m[0] & 0x02) ? \"locally administered\" : \"universal (OUI)\");\n}\n\nint main(void) {\n    const uint8_t macs[4][6] = {\n        {0x00, 0x1b, 0x21, 0x3a, 0x4f, 0x10},   // a vendor-assigned address\n        {0x02, 0x42, 0xac, 0x11, 0x00, 0x02},   // assigned by software\n        {0x01, 0x00, 0x5e, 0x00, 0x00, 0xfb},   // IPv4 multicast group 224.0.0.251\n        {0xff, 0xff, 0xff, 0xff, 0xff, 0xff}};  // everyone on the link\n    for (int i = 0; i < 4; i++) classify(macs[i]);\n    return 0;\n}\n", note: 'classify() prints the address, checks for all ones first (broadcast), then tests two bits of the first byte with &: 0x01 for multicast, 0x02 for locally administered. Only m[0] matters for both tests. 01:00:5e:00:00:fb is the Ethernet address that the IPv4 multicast group 224.0.0.251 maps to.' },
    internals: [
      '**Filter.** The network card filters in hardware. It accepts frames sent to its own MAC address, to broadcast, and to multicast groups it was told to join, and drops the rest before the CPU sees them. **Promiscuous mode** turns this filter off; packet capture tools use it.',
      '**Map.** Multicast IP addresses map to multicast MAC addresses. An IPv4 group becomes 01:00:5e followed by the low 23 bits of the group address (RFC 1112). An IPv6 group becomes 33:33 followed by its low 32 bits (RFC 2464).',
      '**On the wire (optional).** Ethernet sends each byte least significant bit first, so the group bit is the very first address bit on the wire. A source address must never have the group bit set: a frame always comes from one interface.',
    ],
    experiments: [
      'Example 1: 01:00:5e:00:00:fb. 0x01 & 0x01 = 1, so it is multicast. 0x01 & 0x02 = 0, so it is universally administered.',
      'Example 2: 02:42:ac:11:00:02. 0x02 & 0x01 = 0, so unicast. 0x02 & 0x02 = 2 (non-zero), so locally administered. Docker gives containers addresses that start with 02:42.',
      'Example 3: 33:33:00:00:00:01. 0x33 = 0011 0011 has both bit 0 and bit 1 set: multicast and locally administered. This is the MAC address of the IPv6 all-nodes group.',
      'In the program, change the vendor address to start with 0x03. What two properties does it have now, and why could a real interface never send from it?',
    ],
    debug: {
      brief: 'is_multicast() says "no" for 01:00:5e:00:00:fb, which is a multicast address.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\nint is_multicast(const uint8_t *m) {\n    return (m[0] & 0x80) != 0;       // \"the first bit\" of the address\n}\n\nint main(void) {\n    const uint8_t mdns[6] = {0x01, 0x00, 0x5e, 0x00, 0x00, 0xfb};\n    const uint8_t host[6] = {0x02, 0x42, 0xac, 0x11, 0x00, 0x02};\n    printf(\"01:00:5e:00:00:fb multicast? %s\\n\", is_multicast(mdns) ? \"yes\" : \"no\");\n    printf(\"02:42:ac:11:00:02 multicast? %s\\n\", is_multicast(host) ? \"yes\" : \"no\");\n    return 0;\n}\n",
      hint: 'Which bit is "bit 0"? What is 0x01 & 0x80?',
      rootCause: 'The group bit is bit 0, the least significant bit of the first byte (mask 0x01). The code tests 0x80, bit 7, the most significant bit, which is 0 in both addresses. (It is the first bit on the wire, because Ethernet sends each byte low bit first, which is where the confusion comes from.)',
      fix: '`return (m[0] & 0x01) != 0;`',
    },
    quiz: [
      { q: 'What kind of address is 33:33:00:00:00:01?', options: ['Multicast', 'Unicast', 'Broadcast', 'Invalid'], answer: 0, explain: '0x33 = 0011 0011: bit 0 is 1, so it is a group (multicast) address.' },
      { q: 'Which expression is true for a locally administered address m?', options: ['(m[0] & 0x02) != 0', '(m[0] & 0x01) != 0', '(m[5] & 0x02) != 0', '(m[0] & 0x80) != 0'], answer: 0, explain: 'The locally administered bit is bit 1 (value 0x02) of the first byte.' },
      { q: 'Which devices accept a frame sent to ff:ff:ff:ff:ff:ff?', options: ['Every device on the link', 'Only the router', 'Only devices that joined a group', 'None: it is invalid'], answer: 0, explain: 'All ones is the broadcast address: every interface on the link accepts it.' },
      { q: 'In the universally administered address 00:1b:21:3a:4f:10, what are the first three bytes?', options: ['The vendor\'s OUI', 'The network number', 'A checksum', 'The VLAN'], answer: 0, explain: 'In a universally administered MAC address, the first three bytes are the OUI the IEEE assigned to the manufacturer.' },
    ],
    practical: { task: 'Is 02:42:ac:11:00:02 locally administered? Answer yes or no.', accept: ['yes', 'y'], hint: 'Look at bit 1 (value 0x02) of the first byte.', explain: '0x02 has bit 1 set, so it is locally administered (and bit 0 is clear, so unicast).' },
  }),

  L({
    id: 'm11-ethernet.3', title: 'EtherType',
    summary: 'Bytes 12-13 of the frame, read big-endian, name the payload protocol: 0x0800 IPv4, 0x86DD IPv6, 0x0806 ARP, 0x8100 a VLAN tag.',
    prerequisites: ['m11-ethernet.2'],
    intro: [
      'The **EtherType** is the 2-byte field after the source MAC address, bytes 12-13 of the frame. It is a label on the envelope that says what is inside: **0x0800** IPv4, **0x0806** ARP, **0x86DD** IPv6, **0x8100** an 802.1Q **VLAN tag** (the real EtherType then comes 4 bytes later).',
      'It is stored in **network byte order**, which is big-endian: byte 12 is the high byte. So the value is `b[12] << 8 | b[13]`, **whatever the CPU\'s own byte order**. The bytes 08 00 mean 0x0800.',
      'Values of 1500 (0x05DC) and below are not types at all. In old IEEE 802.3 frames the same two bytes are an **802.3 length field**: the payload length. Every EtherType is at least 0x0600 (1536), so one comparison tells the two apart.',
    ],
    terms: [
      { term: 'EtherType', meaning: 'The 16-bit field in bytes 12-13 of an Ethernet II frame that names the payload protocol (always at least 0x0600).' },
      { term: 'Network byte order', meaning: 'Big-endian: the most significant byte is sent and stored first.' },
      { term: '802.3 length field', meaning: 'In old IEEE 802.3 frames, the same two bytes hold the payload length (at most 1500).' },
      { term: 'VLAN tag', meaning: 'A 4-byte 802.1Q tag that starts with 0x8100 and carries a VLAN number. The real EtherType follows it.' },
    ],
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\nconst char *ethertype_name(int t) {\n    if (t <= 1500) return \"a length (IEEE 802.3 frame), not a type\";\n    if (t < 0x0600) return \"invalid\";\n    if (t == 0x0800) return \"IPv4\";\n    if (t == 0x0806) return \"ARP\";\n    if (t == 0x86dd) return \"IPv6\";\n    if (t == 0x8100) return \"802.1Q VLAN tag\";\n    return \"other\";\n}\n\nint main(void) {\n    // bytes 12 and 13 of six frames, as they appear on the wire\n    const uint8_t b[6][2] = {{0x08, 0x00}, {0x08, 0x06}, {0x86, 0xdd},\n                             {0x81, 0x00}, {0x05, 0xdc}, {0x88, 0xcc}};\n    for (int i = 0; i < 6; i++) {\n        int t = b[i][0] << 8 | b[i][1];          // big-endian: first byte is the high byte\n        printf(\"%02x %02x -> 0x%04x %s\\n\", b[i][0], b[i][1], t, ethertype_name(t));\n    }\n    return 0;\n}\n", note: 'Each row of b[][] is the two EtherType bytes of one frame, in wire order. The value is built big-endian: the first byte shifted up 8 bits, OR the second. ethertype_name() checks for a length first (at most 1500), then known types. 0x88cc is LLDP, which this program only reports as "other".' },
    internals: [
      '**Read.** Linux reads this field in `eth_type_trans()` (net/ethernet/eth.c) and stores it in the buffer\'s protocol field.',
      '**Dispatch.** The stack hands the packet to the handler registered for that type, for example the IPv4 code for `ETH_P_IP` (0x0800). The constants ETH_P_IP, ETH_P_ARP, ETH_P_IPV6 and ETH_P_8021Q are defined in <linux/if_ether.h>.',
      '**In C.** Never read the EtherType by casting the buffer to `uint16_t *`. On a little-endian CPU such as x86-64 the bytes come out swapped (08 00 reads as 0x0008), the pointer may be misaligned, and the cast breaks C\'s rules on accessing an object through a different type. Build the value from bytes, as the program does.',
      '**Registry (optional).** EtherType values are assigned by the IEEE Registration Authority. The range 1501-1535 is neither a length nor a type.',
    ],
    experiments: [
      'Example 1: bytes 08 06. 0x08 << 8 | 0x06 = 0x0806: an ARP message.',
      'Example 2: bytes 05 dc. 0x05dc = 1500, which is at most 1500. This is an 802.3 frame, and the field is the payload length, not a type.',
      'Example 3: bytes 81 00. 0x8100 means a VLAN tag follows. Bytes 14-15 hold the tag\'s VLAN information, and the real EtherType is in bytes 16-17.',
      'Add a check for 0x88cc to ethertype_name() so it prints "LLDP". LLDP is the protocol switches use to announce themselves to their neighbours.',
    ],
    debug: {
      brief: 'A tiny frame classifier drops every ARP frame as "unknown EtherType 0x0608". The bytes on the wire are 08 06.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\nint main(void) {\n    uint8_t frame[14] = {0x02, 0, 0, 0, 0, 0x02, 0x02, 0, 0, 0, 0, 0x01, 0x08, 0x06};\n    int type = frame[12] | frame[13] << 8;\n    if (type == 0x0806) printf(\"ARP\\n\");\n    else printf(\"unknown EtherType 0x%04x: dropped\\n\", type);\n    return 0;\n}\n",
      hint: 'Which of the two bytes is the high byte on the wire?',
      rootCause: 'Network byte order is big-endian: byte 12 is the high byte. The code shifts byte 13 up instead and builds 0x0608, the little-endian reading, so no EtherType ever matches.',
      fix: '`int type = frame[12] << 8 | frame[13];` This works on every CPU, whatever its own byte order.',
    },
    quiz: [
      { q: 'Bytes 12-13 of a frame are 00 2e. What does that field mean?', options: ['A payload length of 46 bytes (802.3 frame)', 'EtherType 0x002e', 'A VLAN tag', 'IPv6'], answer: 0, explain: 'Values of 1500 and below are lengths, not types. 0x002e = 46.' },
      { q: 'What does this print?', code: `uint8_t b[2] = {0x86, 0xdd};\nprintf("0x%04x\\n", b[0] << 8 | b[1]);`, options: ['0x86dd', '0xdd86', '0x0086', '0x00dd'], answer: 0, explain: 'b[0] is shifted into the high byte: 0x8600 | 0xdd = 0x86dd, the IPv6 EtherType.' },
      { q: 'Which EtherType says the payload is IPv6?', options: ['0x86DD', '0x0800', '0x0806', '0x8100'], answer: 0, explain: '0x0800 is IPv4, 0x0806 ARP, 0x8100 a VLAN tag.' },
      { q: 'A frame has one 802.1Q VLAN tag. Where is the EtherType of the payload?', options: ['Bytes 16-17', 'Bytes 12-13', 'Bytes 14-15', 'The last two bytes'], answer: 0, explain: 'Bytes 12-13 hold 0x8100, bytes 14-15 the tag information, and the payload\'s EtherType follows in bytes 16-17.' },
    ],
    practical: { task: 'What is the EtherType of ARP, in hex?', accept: ['0x0806', '0806', '0x806', '806'], hint: 'Like IPv4 (0x0800), it starts with 08.', explain: 'ARP is 0x0806: the bytes 08 06 on the wire.' },
  }),
];
