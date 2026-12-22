import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 11, status: 'ready' });

// m11-layers split into 3 one-idea lessons: encapsulation, the four TCP/IP layers (and decapsulation),
// and the OSI model compared with TCP/IP. All programs build or read packets in byte arrays (simulated).
// Header layouts: Ethernet II (RFC 894), IPv4 (RFC 791), UDP (RFC 768). Addresses from the documentation
// ranges (RFC 5737) and locally administered MACs (02:...).
export const parts: Lesson[] = [
  L({
    id: 'm11-layers.1', title: 'Encapsulation',
    summary: 'On the way out, each layer puts its header in front of the data it was given. It never looks inside that data.',
    prerequisites: ['m1-ethertype'],
    intro: [
      'Sending bytes to a program on another computer takes several separate jobs: reach the right program, find a path across many networks, and cross one cable to the next box. Networking gives each job to its own **layer**. Each layer follows a **protocol**, an agreed format such as UDP or IPv4, and does its job by adding a **header**: a few bytes of control information (addresses, lengths, a type field) in front of the data.',
      'This wrapping is **encapsulation**: envelopes inside envelopes. A program sends 5 bytes. The transport layer (UDP here) puts an 8-byte header in front, holding the port numbers. The network layer puts a 20-byte IPv4 header in front of that, holding the IP addresses. The link layer puts a 14-byte Ethernet header in front of that, holding the MAC addresses. The network card adds a 4-byte checksum at the end.',
      '**Each layer treats what it was given as payload.** It does not look inside; it only adds its own header in front. So the first bytes on the wire belong to the lowest layer (Ethernet), and the program\'s data comes last.',
      'To add headers cheaply, the data is placed at the end of a buffer with **headroom** in front. Each layer steps back into that space and writes its header there. The data never moves.',
    ],
    terms: [
      { term: 'Layer', meaning: 'One part of the network stack that does one job and serves the layer above.' },
      { term: 'Header', meaning: 'Control bytes a layer puts in front of its data: addresses, lengths, type fields.' },
      { term: 'Payload', meaning: 'The data a layer carries for the layer above. The layer does not interpret it.' },
      { term: 'Encapsulation', meaning: 'Adding a header in front of the payload on the way down to the wire.' },
      { term: 'Headroom', meaning: 'Free space kept in front of the data in a buffer, so headers can be added without moving the data.' },
      { term: 'Protocol', meaning: 'An agreed format and set of rules both sides follow, such as UDP or IPv4.' },
    ],
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\n#define BUF 64\nuint8_t buf[BUF];\nint head = BUF;                 // the unit currently runs from buf[head] to the end\n\n// Encapsulate: make room in front of the unit, then write the header there.\nint push(const uint8_t *hdr, int n, const char *name) {\n    head = head - n;\n    for (int i = 0; i < n; i++) buf[head + i] = hdr[i];\n    printf(\"%-8s adds %2d bytes -> unit is %2d bytes\\n\", name, n, BUF - head);\n    return head;\n}\n\nint main(void) {\n    const uint8_t data[5] = {'h', 'e', 'l', 'l', 'o'};\n    const uint8_t udp[8] = {0xc3, 0x50, 0x27, 0x0f, 0, 13, 0, 0};\n    const uint8_t ip[20] = {0x45, 0, 0, 33, 0, 0, 0x40, 0, 64, 17, 0, 0, 192, 0, 2, 1, 198, 51, 100, 7};\n    const uint8_t eth[14] = {2, 0, 0, 0, 0, 2, 2, 0, 0, 0, 0, 1, 0x08, 0x00};\n    int d = push(data, 5, \"app\");\n    int u = push(udp, 8, \"UDP\");\n    int i = push(ip, 20, \"IPv4\");\n    int e = push(eth, 14, \"Ethernet\");\n    printf(\"offsets in the frame: IPv4 %d, UDP %d, data %d\\n\", i - e, u - e, d - e);\n    return 0;\n}\n", note: 'The data is placed at the very end of buf, leaving headroom in front. push() first moves head back by n, then copies the header there, so each header lands just in front of the previous unit and the data never moves. Watch head in the Variables panel: 59, 51, 31, 17. The unit grows 5 -> 13 -> 33 -> 47 bytes, and the last line says where each header starts in the finished frame. (The checksum bytes are simply left at 0 here.)' },
    internals: [
      '**Allocate.** Linux builds outgoing packets the same way. The socket layer allocates a buffer (a `struct sk_buff`) with headroom reserved for the largest expected headers, and copies the data in once.',
      '**Push.** Each layer calls `skb_push()` to move the start pointer back, then writes its header there. The payload bytes never move again.',
      '**Swap.** A layer never looks inside its payload, so layers can be swapped independently. The same IPv4 header can carry UDP or TCP, and IPv4 runs unchanged over Ethernet, Wi-Fi or a VPN tunnel.',
      '**Cost.** Headers cost bytes. The 5-byte message becomes a 13-byte UDP datagram, a 33-byte IPv4 packet and a 47-byte Ethernet frame plus a 4-byte checksum. For tiny messages the headers are most of the traffic. For full-size TCP segments of 1460 data bytes, headers and checksum add about 4%.',
    ],
    experiments: [
      'Example 1: 5 bytes of data over UDP/IPv4/Ethernet. 5 + 8 = 13 bytes (UDP datagram), 13 + 20 = 33 bytes (IPv4 packet), 33 + 14 = 47 bytes (Ethernet frame), plus the 4-byte checksum the card appends. Each unit is the previous one plus one header.',
      'Example 2: 100 bytes over TCP/IPv4/Ethernet, no options. 100 + 20 (TCP header) = 120, + 20 (IPv4) = 140-byte IP packet, + 14 + 4 = 158-byte frame. TCP\'s header is 20 bytes; UDP\'s is only 8.',
      'Example 3: in the program, swap the push(ip, ...) and push(eth, ...) lines. The frame now starts with 0x45, the first IPv4 byte, where a receiver expects a destination MAC address. The order is fixed: the lowest layer\'s header is always outermost.',
      'Change BUF to 40 and run. Where would the Ethernet header have to start? A real stack reserves enough headroom before it builds a packet, because it cannot write in front of buf[0].',
    ],
    debug: {
      brief: 'This push() is meant to put an 8-byte UDP header in front of "hello". The program prints a 13-byte unit, but it starts with eight zeros and "hello" has gone. Step through push().',
      code: "#include <stdio.h>\n#include <stdint.h>\n\nuint8_t buf[32];\nint head = 19, tail = 24;            // \"hello\" sits in buf[19..23]\n\nvoid push(const uint8_t *hdr, int n) {\n    for (int i = 0; i < n; i++) {\n        buf[head + i] = hdr[i];      // copy the header in...\n    }\n    head = head - n;                 // ...then make room for it\n}\n\nint main(void) {\n    const char *msg = \"hello\";\n    for (int i = 0; i < 5; i++) buf[head + i] = (uint8_t)msg[i];\n    uint8_t udp[8] = {0xc3, 0x50, 0x27, 0x0f, 0x00, 0x0d, 0x00, 0x00};\n    push(udp, 8);\n    printf(\"unit: %d bytes:\", tail - head);\n    for (int i = head; i < tail; i++) printf(\" %02x\", buf[i]);\n    printf(\"\\n\");\n    return 0;\n}\n",
      hint: 'Where does the first header byte land, compared with the first byte of "hello"?',
      rootCause: 'The header is copied to buf[head] before head is moved, so it overwrites "hello" (buf[19..23]) and spills 3 more bytes into buf[24..26]. Then head moves back over 8 bytes that were never written, which are zeros. The program prints 00 eight times, then c3 50 27 0f 00: the start of the UDP header, sitting where "hello" was.',
      fix: 'Move head first, then copy: `head = head - n;` above the loop. This is the order skb_push() uses: it returns the new, earlier start and the caller writes the header there.',
    },
    quiz: [
      { q: 'In a UDP/IPv4/Ethernet frame, which header comes first on the wire?', options: ['Ethernet', 'IPv4', 'UDP', 'The application data'], answer: 0, explain: 'Each layer adds its header in front of what it was given, and Ethernet adds last, so its header is outermost.' },
      { q: 'An application sends 100 bytes over UDP and IPv4 (no options). How big is the IPv4 packet?', options: ['128', '120', '108', '142'], answer: 0, explain: '100 + 8 (UDP header) + 20 (IPv4 header) = 128 bytes.' },
      { q: 'What does the IPv4 layer do with the UDP header it is given?', options: ['Treats it as payload and puts the IPv4 header in front', 'Reads the ports to choose a route', 'Removes it and adds its own', 'Copies the IP addresses into it'], answer: 0, explain: 'A layer does not interpret its payload. IPv4 only adds its own 20-byte header.' },
      { q: 'Why does a network stack reserve headroom in front of the data?', options: ['So each layer can add its header without moving the data', 'To leave room for the checksum', 'To pad short frames', 'To align the data to 64 bytes'], answer: 0, explain: 'With space in front, adding a header is just moving the start back and writing there.' },
    ],
    practical: { task: 'A UDP datagram carries 20 bytes of data over IPv4. How many bytes is the IP packet (IPv4 header + UDP header + data)?', accept: ['48', '48 bytes'], hint: 'UDP header 8 bytes, IPv4 header 20 bytes.', explain: '20 + 8 + 20 = 48 bytes. The Ethernet frame adds 14 + 4 more: 66 bytes.' },
  }),

  L({
    id: 'm11-layers.2', title: 'The TCP/IP layers',
    summary: 'The Internet has four layers: link, internet, transport and application. Each header holds one field that names the next layer up.',
    prerequisites: ['m11-layers.1'],
    intro: [
      'The Internet\'s protocols follow the **TCP/IP model**: four layers from the wire up. **Link** moves frames between devices on the same link, by MAC address (Ethernet). **Internet** moves packets across many networks, by IP address (IPv4, IPv6). **Transport** moves data between programs, by **port** number (UDP, TCP). **Application** is the programs\' own messages (DNS, HTTP).',
      'Each layer has its own name for the unit: the application has a **message**, TCP makes a **segment** and UDP a **datagram**, IP a **packet**, and Ethernet a **frame**.',
      'The receiver unwraps from the bottom up: **decapsulation**. Each layer checks its header, removes it, and reads one field to pick the next layer. Ethernet\'s **EtherType** (0x0800 = IPv4) selects IP. The IPv4 **protocol field** (17 = UDP, 6 = TCP) selects the transport. The UDP **destination port** selects the program. **One header, one job, one "what comes next" field.**',
    ],
    terms: [
      { term: 'TCP/IP model', meaning: 'The four layers the Internet uses: link, internet, transport, application.' },
      { term: 'Decapsulation', meaning: 'Check and remove a header on the way up, then hand the payload to the layer it names.' },
      { term: 'Frame, packet, segment, datagram', meaning: 'The unit at the link layer (frame), the internet layer (packet), and the transport layer (TCP segment, UDP datagram).' },
      { term: 'Port', meaning: 'A 16-bit number in the UDP or TCP header that selects one program (socket) on the host.' },
      { term: 'Protocol field', meaning: 'Byte 9 of the IPv4 header: which transport protocol the payload is (17 UDP, 6 TCP, 1 ICMP).' },
    ],
    program: { code: "#include <stdio.h>\n#include <stdint.h>\n\nint main(void) {\n    // one received frame: Ethernet (14) + IPv4 (20) + UDP (8) + \"hi\" (2)\n    const uint8_t f[44] = {2, 0, 0, 0, 0, 2,  2, 0, 0, 0, 0, 1,  0x08, 0x00,\n        0x45, 0, 0, 30, 0, 0, 0x40, 0, 64, 17, 0, 0, 192, 0, 2, 1, 198, 51, 100, 7,\n        0xc3, 0x50, 0x00, 0x35, 0, 10, 0, 0,  'h', 'i'};\n    int off = 0;                                   // where the current header starts\n    int type = f[off + 12] << 8 | f[off + 13];     // link layer: Ethernet\n    printf(\"link:        EtherType 0x%04x -> internet layer (IPv4)\\n\", type);\n    off += 14;\n    int proto = f[off + 9];                        // internet layer: IPv4\n    printf(\"internet:    protocol %d -> transport layer (UDP)\\n\", proto);\n    off += 20;\n    int port = f[off + 2] << 8 | f[off + 3];       // transport layer: UDP\n    printf(\"transport:   destination port %d -> the program bound to it\\n\", port);\n    off += 8;\n    printf(\"application: data \\\"%c%c\\\" at offset %d\\n\", f[off], f[off + 1], off);\n    return 0;\n}\n", note: 'f[] is one received frame, built by hand: Ethernet, IPv4, UDP, then the 2 data bytes "hi". off is where the current header starts. Each layer reads its "what comes next" field at a fixed offset inside its own header (off + 12, off + 9, off + 2), then off moves past that header: 0, 14, 34, 42. Multi-byte fields are big-endian, so the first byte is the high byte.' },
    internals: [
      '**Receive.** Linux does the same walk. The network driver hands the frame up. The EtherType chooses the IPv4 handler (`ip_rcv()` in net/ipv4/ip_input.c), the protocol field chooses UDP (`udp_rcv()`), and the destination port finds the socket whose queue receives the data. Each step only moves a start pointer forward past the header.',
      '**Forward.** Devices along the path look only as deep as their layer needs. A switch reads the Ethernet header. A router removes the Ethernet header, reads the IPv4 header, decrements the TTL (a hop counter) and builds a **new** Ethernet header for the next link. So MAC addresses change at every hop, while IP addresses normally stay the same end to end (NAT is the common exception). A plain router never reads the ports.',
      '**Exceptions.** The TCP/IP layers are described in RFC 1122. Some protocols do not sit neatly in one layer: ARP is used by IP but carried directly inside Ethernet frames (EtherType 0x0806), and TLS encryption sits between TCP and the application.',
    ],
    experiments: [
      'Example 1: bytes 12-13 of a frame are 08 00, so EtherType = 0x0800 and the payload is IPv4. With 86 dd the payload would be IPv6, and the receiver would hand it to the IPv6 code instead.',
      'Example 2: the IPv4 protocol field is byte 9 of the IPv4 header, so byte 14 + 9 = 23 of the frame. In the program f[23] is 17, so UDP comes next. 6 would mean TCP, 1 ICMP.',
      'Example 3: the UDP destination port is bytes 2-3 of the UDP header, so bytes 36-37 of the frame: 00 35 = 53, the port DNS servers listen on. Change f[37] to 0x50 and the port becomes 80.',
    ],
    debug: {
      brief: 'This receiver should print "UDP" for the frame, but it drops it as "unknown protocol 0". The EtherType is read correctly.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\nint main(void) {\n    const uint8_t f[34] = {2, 0, 0, 0, 0, 2,  2, 0, 0, 0, 0, 1,  0x08, 0x00,\n        0x45, 0, 0, 30, 0, 0, 0x40, 0, 64, 17, 0, 0, 192, 0, 2, 1, 198, 51, 100, 7};\n    int type = f[12] << 8 | f[13];\n    printf(\"EtherType 0x%04x\\n\", type);\n    int proto = f[9];                       // IPv4 protocol field\n    if (proto == 17) printf(\"UDP\\n\");\n    else printf(\"unknown protocol %d: dropped\\n\", proto);\n    return 0;\n}\n",
      hint: 'Byte 9 of what? Where does the IPv4 header start in the frame?',
      rootCause: 'The protocol field is byte 9 of the IPv4 header, but the code reads byte 9 of the frame, which is inside the source MAC address (0). The IPv4 header starts after the 14-byte Ethernet header.',
      fix: '`int proto = f[14 + 9];` Better: keep an offset of the current header and add it, as in the lesson program.',
    },
    quiz: [
      { q: 'Which TCP/IP layer uses IP addresses?', options: ['Internet', 'Link', 'Transport', 'Application'], answer: 0, explain: 'The internet layer moves packets across networks by IP address. The link layer uses MAC addresses, the transport layer ports.' },
      { q: 'On the receiver, which field tells the IPv4 layer to hand the payload to UDP?', options: ['The IPv4 protocol field (17)', 'The EtherType', 'The UDP destination port', 'The TTL'], answer: 0, explain: 'EtherType 0x0800 selects IPv4; inside IPv4, protocol 17 selects UDP; the UDP port then selects the program.' },
      { q: 'A UDP datagram crosses three routers. Which fields are normally rewritten at every hop?', options: ['The Ethernet MAC addresses (and the IPv4 TTL and checksum)', 'The UDP ports', 'The source and destination IP addresses', 'Nothing: the frame is forwarded unchanged'], answer: 0, explain: 'Each router removes the frame\'s Ethernet header, decrements the TTL and builds a new Ethernet header for the next link. IP addresses stay the same unless NAT is used; ports are not touched.' },
      { q: 'What is the unit called at the link layer?', options: ['Frame', 'Packet', 'Segment', 'Datagram'], answer: 0, explain: 'Link layer: frame. Internet layer: packet. Transport layer: segment (TCP) or datagram (UDP).' },
    ],
    practical: { task: 'In an Ethernet frame carrying IPv4 with no options, at which byte offset from the start of the frame is the IPv4 protocol field?', accept: ['23', 'byte 23', 'offset 23'], hint: 'The Ethernet header is 14 bytes; the protocol field is byte 9 of the IPv4 header.', explain: '14 + 9 = 23.' },
  }),

  L({
    id: 'm11-layers.3', title: 'The OSI model compared with TCP/IP',
    summary: 'OSI has seven layers, TCP/IP four. The Internet runs on TCP/IP, but engineers name things by the OSI numbers: "layer 2", "layer 3".',
    prerequisites: ['m11-layers.2'],
    intro: [
      'The **OSI model** (Open Systems Interconnection) is an older reference model with seven layers, numbered from the wire up: 1 **Physical** (signals on the cable), 2 **Data link** (frames on one link, MAC addresses), 3 **Network** (packets across networks, IP addresses), 4 **Transport** (data between programs, ports), 5 **Session**, 6 **Presentation**, 7 **Application**.',
      'TCP/IP merges some of these. Its link layer covers OSI 1 and 2: the **physical layer** plus frames. Internet is OSI 3 and transport is OSI 4. Its application layer covers OSI 5, 6 and 7. On the Internet there is no separate session or **presentation layer**: sessions and data formats (encryption, JSON, character encodings) are handled inside the application and its libraries.',
      '**Engineers use the OSI numbers as names.** A "layer-2 switch" forwards frames by MAC address. A "layer-3 switch" or a router forwards packets by IP address: it is a **layer-3 device**, named by the layer it forwards on. A "layer-4 load balancer" chooses a server by port. "L4" always means transport, even though transport is the third TCP/IP layer from the bottom.',
    ],
    terms: [
      { term: 'OSI model', meaning: 'A 7-layer reference model: physical, data link, network, transport, session, presentation, application.' },
      { term: 'Physical layer', meaning: 'OSI layer 1: bits turned into signals on a cable, fibre or radio.' },
      { term: 'Session / presentation layer', meaning: 'OSI layers 5 and 6: managing a conversation, and the format of the data. TCP/IP leaves both to the application.' },
      { term: 'Layer-2 / layer-3 device', meaning: 'A device named by the OSI layer it forwards on: MAC address (switch) or IP address (router).' },
    ],
    program: { code: "#include <stdio.h>\n\nint main(void) {\n    const char *osi[7] = {\"Physical\", \"Data link\", \"Network\", \"Transport\",\n                          \"Session\", \"Presentation\", \"Application\"};\n    const char *tcpip[7] = {\"link\", \"link\", \"internet\", \"transport\",\n                            \"application\", \"application\", \"application\"};\n    const char *unit[7] = {\"bits\", \"frame\", \"packet\", \"segment / datagram\",\n                           \"-\", \"-\", \"message\"};\n    for (int n = 7; n >= 1; n--) {             // OSI layer n is array index n - 1\n        printf(\"L%d %-12s | TCP/IP %-11s | %s\\n\", n, osi[n - 1], tcpip[n - 1], unit[n - 1]);\n    }\n    return 0;\n}\n", note: 'Three parallel arrays hold one row per OSI layer: its name, the TCP/IP layer it belongs to, and the unit at that layer. OSI layer n is stored at index n - 1, because arrays start at 0. The loop runs from 7 down to 1, so the table prints top-down like the usual diagram. Sessions and presentation have no unit of their own.' },
    internals: [
      '**History.** ISO standardized OSI (ISO/IEC 7498-1) as a model for a complete protocol suite. That suite lost to TCP/IP, which was already running, but the layer numbering stayed in everyday use. The TCP/IP layers are described in RFC 1122.',
      '**Hardware.** The physical layer is mostly hardware: the network card\'s PHY chip turns bits into electrical or optical signals and back. Software rarely sees it, except through link state ("cable connected") and error counters.',
      '**Maps, not rules.** TLS (encryption) is often called a presentation-layer job, but it is a library inside the application. Tunnels such as VXLAN put a whole Ethernet frame inside a UDP datagram, so "layer 2" appears twice in one packet.',
    ],
    experiments: [
      'Example 1: a switch forwards frames by destination MAC address. MAC addresses belong to OSI layer 2 (data link), part of the TCP/IP link layer, so it is a "layer-2 switch".',
      'Example 2: a web browser speaks HTTP (OSI layer 7) over TLS encryption, which OSI would call presentation (layer 6). In TCP/IP both sit in the application layer: the browser and its TLS library handle them.',
      'Example 3: a load balancer that picks a server by TCP port works at OSI layer 4, transport. In the program, the row "L4 Transport" maps to the TCP/IP transport layer.',
    ],
    debug: {
      brief: 'This should print the seven OSI layers from L7 down to L1, but it prints nothing useful: with gcc on x86-64 Linux it crashed with a segmentation fault before printing anything. Step it in the simulator.',
      code: "#include <stdio.h>\n\nint main(void) {\n    const char *osi[7] = {\"Physical\", \"Data link\", \"Network\", \"Transport\",\n                          \"Session\", \"Presentation\", \"Application\"};\n    for (int n = 7; n >= 1; n--) {\n        printf(\"L%d %s\\n\", n, osi[n]);\n    }\n    return 0;\n}\n",
      hint: 'Layer 7 is the 7th element of the array. What is its index?',
      rootCause: 'The array has indexes 0..6, but the loop reads osi[n] with n from 7 to 1. osi[7] is past the end of the array: undefined behaviour (here it read a garbage pointer and printf crashed). Every other row is also shifted by one: L6 would print "Application".',
      fix: 'Use `osi[n - 1]`: OSI layer n is stored at index n - 1.',
    },
    quiz: [
      { q: 'Which OSI layers have no separate layer in the TCP/IP model?', options: ['Session and presentation', 'Physical and data link', 'Network and transport', 'Transport and application'], answer: 0, explain: 'TCP/IP leaves sessions and data formats to the application. OSI 1 and 2 are merged into the link layer, but they are still there.' },
      { q: 'A "layer-3 switch" forwards traffic by what?', options: ['IP address', 'MAC address', 'Port number', 'Application message'], answer: 0, explain: 'Layer 3 is the OSI network layer, where IP addresses live.' },
      { q: 'Which OSI layers make up the TCP/IP link layer?', options: ['1 and 2', '2 and 3', '1 only', '2 only'], answer: 0, explain: 'The link layer covers both the physical signals (1) and the frames with MAC addresses (2).' },
      { q: 'What does this print?', code: `const char *osi[7] = {"Physical", "Data link", "Network", "Transport",\n                      "Session", "Presentation", "Application"};\nint n = 3;\nprintf("%s\\n", osi[n]);`, options: ['Transport', 'Network', 'Data link', 'Session'], answer: 0, explain: 'osi[3] is the fourth element, "Transport". OSI layer 3 (Network) is osi[2].' },
    ],
    practical: { task: 'Which OSI layer number does IP belong to?', accept: ['3', 'layer 3', 'l3'], hint: 'IP addresses move packets across networks.', explain: 'IP is the network layer, OSI layer 3: routers are "layer-3" devices.' },
  }),
];
