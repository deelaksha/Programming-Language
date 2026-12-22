import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 11, status: 'ready' });

// m11-raw split into 2 one-idea lessons: the raw IP socket and the AF_PACKET (packet) socket.
// Both need CAP_NET_RAW, which neither the course machine's user nor the sandbox has, so the programs are
// MODELS: they parse the bytes such a socket would return, held in an array. The EPERM results quoted in
// prose come from a real test program run here (gcc 13.3, glibc 2.39, Ubuntu 24.04, Linux 7.0) and in the
// sandbox (gcc 12, glibc 2.36, unprivileged Docker container). Header layouts: RFC 791 (IPv4), RFC 792
// (ICMP), RFC 768 (UDP), RFC 1071 (checksum), IEEE 802.3 (Ethernet); values from linux/if_ether.h.
export const parts: Lesson[] = [
  L({
    id: 'm11-raw.1', title: 'Raw socket',
    summary: 'A raw IP socket gives a program whole IP packets of one protocol, IP header included. It needs CAP_NET_RAW.',
    prerequisites: ['m11-tcpudp', 'm11-serialize'],
    intro: [
      'TCP and UDP sockets hide the headers: you send data, and the kernel builds the TCP or UDP header and the IP header. Some programs must see or build those headers themselves. `ping` and `traceroute` speak ICMP, which has no ports. OSPF runs directly over IP. Network test tools forge unusual packets.',
      'A **raw socket** for IP is created with `socket(AF_INET, SOCK_RAW, protocol)`, for example `IPPROTO_ICMP` (protocol 1). **Every received packet starts at the IPv4 header**, so the program reads the header length (**IHL**) to find where ICMP begins. On send, the kernel still writes the IP header, unless the program sets the socket option **IP_HDRINCL** and supplies it itself.',
      'A raw socket can read other programs\' traffic and send packets with any source address. So Linux allows it only to processes with the capability **CAP_NET_RAW** (root has it). Without it `socket()` returns -1 with errno **EPERM** ("Operation not permitted"). That is what happened on this course machine as a normal user and in the sandbox, so the program here is a **model**: it parses the bytes a raw ICMP socket would return, stored in an array.',
      'For ping alone there is an unprivileged alternative, the **ping socket**, described under the hood below.',
    ],
    terms: [
      { term: 'Raw socket (AF_INET, SOCK_RAW)', meaning: 'A socket that sends and receives whole IP packets of one protocol. Received packets start at the IP header.' },
      { term: 'IP_HDRINCL', meaning: 'Socket option: the program writes the IP header itself, not the kernel.' },
      { term: 'CAP_NET_RAW', meaning: 'The Linux capability required to open raw and packet sockets.' },
      { term: 'EPERM', meaning: 'errno 1, "Operation not permitted": the kernel refused because a privilege is missing.' },
      { term: 'IHL', meaning: 'Internet Header Length: the low 4 bits of the first IPv4 byte, the header length in 32-bit words (5 = 20 bytes).' },
      { term: 'Ping socket', meaning: 'socket(AF_INET, SOCK_DGRAM, IPPROTO_ICMP): unprivileged ICMP echo, allowed for the groups in net.ipv4.ping_group_range.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// MODEL: the bytes one recvfrom() on socket(AF_INET, SOCK_RAW, IPPROTO_ICMP)
// returns for an echo reply. The IPv4 header comes first (example addresses).
uint8_t buf[28] = {0x45, 0, 0, 28, 0, 1, 0, 0, 64, 1, 0x8e, 0xa4,   // IPv4 header
                   198, 51, 100, 7, 192, 0, 2, 1,
                   0, 0, 0xff, 0xfd, 0, 1, 0, 1};                   // ICMP echo reply

int main(void) {
    int version = buf[0] >> 4;
    int ihl = (buf[0] & 0x0f) * 4;              // header length in bytes
    printf("IPv%d header: %d bytes, protocol %d\\n", version, ihl, buf[9]);
    printf("from %d.%d.%d.%d\\n", buf[12], buf[13], buf[14], buf[15]);
    const uint8_t *icmp = buf + ihl;            // ICMP starts after the IP header
    printf("ICMP type %d (%s), id %d, seq %d\\n", icmp[0],
           icmp[0] == 0 ? "echo reply" : "other", icmp[4] << 8 | icmp[5], icmp[6] << 8 | icmp[7]);
    return 0;
}
`, note: 'A MODEL: buf holds what a raw ICMP socket would hand the program (both checksums in it are valid). Watch the program read IHL from the first byte and use it to step over the IP header: icmp points at buf + 20, where type 0 (echo reply), identifier 1 and sequence 1 sit.' },
    internals: [
      '**Copy.** On receive, the kernel gives a copy of every incoming packet whose IP protocol field matches to each matching raw socket. Normal processing continues: the kernel itself still answers pings.',
      '**Layout.** The copy starts at the IPv4 header (RFC 791): version and IHL in byte 0, protocol in byte 9, source address in bytes 12–15, destination in 16–19, then any options, then the payload.',
      '**Permission.** The check is made when the socket is created, not when it is used. A test program run on this machine as a normal user (Linux 7.0, glibc 2.39) and in the sandbox printed `-1 Operation not permitted` for `socket(AF_INET, SOCK_RAW, IPPROTO_ICMP)`. `setcap cap_net_raw+ep ./tool` grants just this capability to one executable file, without making it run as root.',
      '**Ping socket.** The unprivileged alternative for ping is the ICMP datagram socket `socket(AF_INET, SOCK_DGRAM, IPPROTO_ICMP)`. The kernel fills in the identifier and checksum, allows only echo requests, and delivers replies starting at the ICMP header (no IP header). Linux allows it for the group IDs in `net.ipv4.ping_group_range`. On this Ubuntu machine the range is "1 0" (empty), so it failed with EACCES; in the Docker sandbox it was allowed.',
    ],
    experiments: [
      'Example 1: for buf[0] = 0x45, `buf[0] >> 4` is 4 (IPv4) and `(buf[0] & 0x0f) * 4` is 20. So the ICMP message starts at buf + 20, and the program prints `ICMP type 0 (echo reply), id 1, seq 1`.',
      'Example 2: change buf[9] from 1 to 17. The program now prints `protocol 17`. But a raw socket opened with IPPROTO_ICMP would never have received this packet: the kernel only delivers packets whose protocol field matches the socket\'s protocol.',
      'Example 3: the ICMP checksum bytes 0xff 0xfd are correct for the 8-byte message 00 00 ff fd 00 01 00 01. With the checksum field counted as 0, the 16-bit words 0x0000 + 0x0001 + 0x0001 add up to 0x0002, and its one\'s complement is 0xfffd (RFC 1071). On a raw ICMP socket the program must compute this itself before sending; a ping socket lets the kernel do it.',
      'Run this two-line test outside the course as a normal user: `int fd = socket(AF_INET, SOCK_RAW, IPPROTO_ICMP); printf("%d\\n", fd);`. It prints -1, and `perror("socket")` reports "Operation not permitted". Run it with sudo and it returns a file descriptor.',
    ],
    debug: {
      brief: 'A ping tool parses each packet from its raw ICMP socket, but it ignores a valid echo reply and prints `ICMP type 148`. The bytes below are what recvfrom() returned: this packet carries an IP option.',
      code: `#include <stdio.h>
#include <stdint.h>

// What recvfrom() returned on socket(AF_INET, SOCK_RAW, IPPROTO_ICMP) (example bytes).
uint8_t buf[32] = {0x46, 0, 0, 32, 0, 1, 0, 0, 64, 1, 0xf9, 0x9b,
                   198, 51, 100, 7, 192, 0, 2, 1,
                   0x94, 0x04, 0, 0,                  // IP option: Router Alert (RFC 2113)
                   0, 0, 0xff, 0xfd, 0, 1, 0, 1};     // ICMP echo reply

int main(void) {
    const uint8_t *icmp = buf + 20;                   // skip the IPv4 header
    printf("ICMP type %d\\n", icmp[0]);
    if (icmp[0] == 0)
        printf("echo reply\\n");
    else
        printf("not an echo reply: ignored\\n");
    return 0;
}
`,
      hint: 'What is the low half of the first byte, and how many bytes long is this IP header?',
      rootCause: 'The code assumes every IPv4 header is 20 bytes. Here the first byte is 0x46: IHL 6, a 24-byte header with 4 bytes of options. buf + 20 points at the option byte 0x94 (148), not at the ICMP type.',
      fix: 'Compute the header length from the packet: `int ihl = (buf[0] & 0x0f) * 4; const uint8_t *icmp = buf + ihl;` (and check ihl >= 20 and that ihl + 8 fits in the received length).',
    },
    quiz: [
      { q: 'Where does a packet received on socket(AF_INET, SOCK_RAW, IPPROTO_ICMP) start?', options: ['At the IPv4 header', 'At the ICMP header', 'At the Ethernet header', 'At the ICMP data, after the 8-byte header'], answer: 0, explain: 'An IPv4 raw socket delivers the IP header and everything after it; the program finds ICMP using IHL.' },
      { q: 'What does socket(AF_INET, SOCK_RAW, IPPROTO_ICMP) return for a normal user without CAP_NET_RAW on Linux?', options: ['-1 with errno EPERM', 'A socket that can only receive', 'A socket that can only send echo requests', '0'], answer: 0, explain: 'The capability is checked when the socket is created; without it the call fails with "Operation not permitted".' },
      { q: 'The first byte of a received IPv4 packet is 0x47. At which offset does the ICMP header start?', options: ['28', '20', '7', '14'], answer: 0, explain: 'IHL is the low 4 bits, 7, counted in 4-byte words: 7 × 4 = 28 bytes of IP header.' },
      { q: 'What does the socket option IP_HDRINCL change?', options: ['On send, the program supplies the IP header instead of the kernel', 'Received packets no longer include the IP header', 'The socket no longer needs CAP_NET_RAW', 'The kernel computes the ICMP checksum'], answer: 0, explain: 'Without IP_HDRINCL the kernel builds the IP header for outgoing raw packets; with it, the program writes the header itself.' },
    ],
    practical: { task: 'Which Linux capability does a program need to open a raw socket? Type its name.', accept: ['cap_net_raw', 'net_raw'], hint: 'CAP_NET_...', explain: 'CAP_NET_RAW. Root has it; setcap can grant it to a single executable.' },
  }),

  L({
    id: 'm11-raw.2', title: 'Packet socket',
    summary: 'An AF_PACKET socket works at the link layer. With SOCK_RAW each frame starts at the Ethernet header; with SOCK_DGRAM, at the network header.',
    prerequisites: ['m11-raw.1'],
    intro: [
      'A raw IP socket sees packets from the IP header up. An **AF_PACKET** socket (a **packet socket**) works one layer lower: it sends and receives **frames** on network interfaces. `socket(AF_PACKET, SOCK_RAW, htons(ETH_P_ALL))` receives every frame of every EtherType on every interface, including frames other programs send and receive. Packet capture tools such as tcpdump are built on it. To see frames addressed to other hosts as well, the card must be in **promiscuous mode**.',
      '**The socket type decides where each frame starts.** With **SOCK_RAW** the program gets the whole frame from the destination MAC address: 6 bytes destination, 6 bytes source, 2 bytes EtherType (IEEE 802.3), then the IP packet at offset 14. The 4-byte **FCS** at the end is normally already gone. With **SOCK_DGRAM** the kernel removes the link-layer header and the data starts at the network header (the IPv4 header); the link-layer details come in the address instead.',
      'The protocol argument is an **EtherType**: ETH_P_ALL (0x0003) means "all", ETH_P_IP (0x0800) means IPv4. It must be in network byte order, hence `htons()`. The address type is struct sockaddr_ll: interface index, protocol, and hardware (MAC) address.',
      'Like raw sockets, packet sockets need **CAP_NET_RAW**. Without it `socket()` fails with EPERM, so the program is again a model built from an example frame.',
    ],
    terms: [
      { term: 'AF_PACKET (packet socket)', meaning: 'A Linux socket family that sends and receives link-layer frames on network interfaces.' },
      { term: 'ETH_P_ALL', meaning: 'Protocol value 0x0003 for "every EtherType", passed through htons().' },
      { term: 'ETH_P_IP', meaning: 'Protocol value 0x0800, the EtherType of IPv4.' },
      { term: 'struct sockaddr_ll', meaning: 'Link-layer address for AF_PACKET: interface index, protocol, hardware address.' },
      { term: 'Promiscuous mode', meaning: 'A network card setting that accepts all frames, not only those addressed to it.' },
      { term: 'FCS', meaning: 'Frame Check Sequence: the 4-byte CRC at the end of an Ethernet frame, normally removed by the card before the frame reaches the kernel.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// MODEL: one frame as recvfrom() on socket(AF_PACKET, SOCK_RAW, htons(ETH_P_ALL))
// returns it: Ethernet header, IPv4 header, UDP header, "hello" (example values).
uint8_t frame[47] = {0x02, 0, 0, 0, 0, 0x02, 0x02, 0, 0, 0, 0, 0x01, 0x08, 0x00,
                     0x45, 0, 0, 33, 0x1c, 0x46, 0x40, 0, 64, 17, 0x32, 0x4a,
                     192, 0, 2, 1, 198, 51, 100, 7,
                     0xc3, 0x50, 0x27, 0x0f, 0, 13, 0xe5, 0x65, 'h', 'e', 'l', 'l', 'o'};

int main(void) {
    printf("dst %02x:%02x:%02x:%02x:%02x:%02x\\n", frame[0], frame[1], frame[2], frame[3], frame[4], frame[5]);
    printf("src %02x:%02x:%02x:%02x:%02x:%02x\\n", frame[6], frame[7], frame[8], frame[9], frame[10], frame[11]);
    int type = frame[12] << 8 | frame[13];      // EtherType, big-endian
    printf("EtherType 0x%04x%s\\n", type, type == 0x0800 ? " (IPv4)" : "");
    const uint8_t *ip = frame + 14;             // SOCK_DGRAM would start here
    printf("IP protocol %d, first byte 0x%02x\\n", ip[9], ip[0]);
    return 0;
}
`, note: 'A MODEL: frame holds a complete Ethernet/IPv4/UDP frame as a SOCK_RAW packet socket would return it (its IPv4 and UDP checksums are valid). Watch the offsets: MACs at 0 and 6, EtherType at 12, and the IPv4 header at 14. A SOCK_DGRAM packet socket would hand over only the bytes from frame + 14 on.' },
    internals: [
      '**Open and bind.** What a privileged program does (not runnable here, it needs CAP_NET_RAW):\n```\nint fd = socket(AF_PACKET, SOCK_RAW, htons(ETH_P_ALL));\nstruct sockaddr_ll sll = {0};\nsll.sll_family = AF_PACKET;\nsll.sll_protocol = htons(ETH_P_ALL);\nsll.sll_ifindex = if_nametoindex("eth0");\nbind(fd, (struct sockaddr *)&sll, sizeof sll);   /* one interface only */\nunsigned char frame[2048];\nssize_t n = recvfrom(fd, frame, sizeof frame, 0, NULL, NULL);\n```\nEach recvfrom() returns one frame, starting at the destination MAC; the FCS is normally already removed by the card. Without bind() the socket receives from all interfaces.',
      '**Permission.** A test program run here as a normal user (Linux 7.0) and in the sandbox got `-1 Operation not permitted` for both `socket(AF_PACKET, SOCK_RAW, htons(ETH_P_ALL))` and `socket(AF_PACKET, SOCK_DGRAM, htons(ETH_P_IP))`. Running `tcpdump -i lo` as a normal user here fails for the same reason: tcpdump opens a packet socket.',
      '**Speed up.** One recvfrom() per frame costs a system call and a copy per frame. Packet sockets also offer a ring of memory shared between kernel and program (`PACKET_RX_RING`, TPACKET_V3 format) that the program reads without a system call per frame. A classic BPF filter attached with `SO_ATTACH_FILTER` drops unwanted frames in the kernel before they are copied. libpcap uses both; `tcpdump --version` here reports "libpcap version 1.10.4 (with TPACKET_V3)".',
    ],
    experiments: [
      'Example 1: frame[12] = 0x08 and frame[13] = 0x00, so `frame[12] << 8 | frame[13]` is 0x0800 and the program prints `EtherType 0x0800 (IPv4)`. Multi-byte header fields are big-endian, so the first byte is the high byte.',
      'Example 2: the same frame received on a SOCK_DGRAM packet socket would start with 0x45, the first byte of the IPv4 header. It is 14 bytes shorter, and the protocol byte sits at offset 9 instead of 23.',
      'Example 3: change frame[12], frame[13] to 0x08, 0x06. The program prints `EtherType 0x0806` without "(IPv4)": that is ARP. A socket opened with htons(ETH_P_IP) would not receive this frame; one opened with htons(ETH_P_ALL) would.',
      'Example 4: passing ETH_P_ALL without htons() gives 0x0003 in host byte order. On x86-64 that is stored as the bytes 03 00, so it matches EtherType 0x0300 instead of "all". That is why every packet-socket example wraps it in htons().',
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
      rootCause: 'An AF_INET raw socket delivers the packet starting at the IP header (0x45 = version 4, IHL 5); there is no Ethernet header. The code still reads an EtherType at offset 12, which is really the first two bytes of the source IP 192.0.2.1 (c0 00).',
      fix: 'Parse from offset 0 as IPv4 (check `buf[0] >> 4 == 4`, then use IHL to find the UDP header), or keep AF_PACKET SOCK_RAW if the Ethernet header is needed. Match the parser to the socket type.',
    },
    quiz: [
      { q: 'Where does a frame received on socket(AF_PACKET, SOCK_RAW, htons(ETH_P_ALL)) start?', options: ['At the destination MAC address', 'At the IPv4 header', 'At the preamble', 'At the EtherType'], answer: 0, explain: 'SOCK_RAW keeps the whole link-layer header; the destination MAC comes first.' },
      { q: 'What changes if the packet socket is opened with SOCK_DGRAM instead of SOCK_RAW?', options: ['The link-layer header is removed: data starts at the network header', 'Only UDP packets are received', 'The socket no longer needs CAP_NET_RAW', 'The FCS is included'], answer: 0, explain: 'SOCK_DGRAM packet sockets strip the Ethernet header and give the link-layer information in struct sockaddr_ll.' },
      { q: 'Why is the protocol argument written htons(ETH_P_ALL)?', options: ['It is an EtherType, which AF_PACKET expects in network byte order', 'It is a port number', 'Every socket() call needs htons', 'It is a bitmask of interfaces'], answer: 0, explain: 'The value is compared with the frame\'s big-endian EtherType field.' },
      { q: 'In an Ethernet frame received on a SOCK_RAW packet socket, at which offset is the IPv4 protocol field (byte 9 of the IP header)?', options: ['23', '9', '14', '21'], answer: 0, explain: 'The IPv4 header begins after the 14-byte Ethernet header: 14 + 9 = 23.' },
    ],
    practical: { task: 'In a SOCK_RAW packet-socket frame, at which byte offset does the 2-byte EtherType start? Type the number.', accept: ['12'], hint: 'Two 6-byte MAC addresses come first.', explain: '6 bytes destination MAC + 6 bytes source MAC = offset 12.' },
  }),
];
