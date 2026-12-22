import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 11, status: 'ready' });

// m11-xdp split into 3 one-idea lessons: XDP, AF_XDP, DPDK. None of them can run here or in the sandbox
// (no CAP_BPF/CAP_NET_ADMIN/CAP_NET_RAW, no clang, no DPDK, no hugepages), so every program is a user-space
// MODEL in plain C. Kernel facts were checked in the Linux 7.0.0-43 UAPI headers on the course machine
// (/lib/modules/7.0.0-43-generic/build/include/uapi/linux/bpf.h and if_xdp.h). socket(AF_XDP, SOCK_RAW, 0)
// was tried for real here and in the sandbox: EPERM in both. The rte_eth_rx_burst() prototype was checked
// in the DPDK 26.11 API documentation (doc.dpdk.org/api/rte__ethdev_8h.html).
export const parts: Lesson[] = [
  L({
    id: 'm11-xdp.1', title: 'XDP',
    summary: 'XDP runs a small, verified eBPF program in the network driver on every received frame. The program returns a verdict: drop, pass, send back or redirect.',
    prerequisites: ['m11-raw', 'm11-serialize'],
    intro: [
      'The normal Linux receive path does a lot of work for each packet. It allocates an sk_buff (the kernel\'s packet structure), parses headers, runs the firewall, looks up routes and sockets, and copies data to the application. At 10–100 Gbit/s a CPU core has only tens to hundreds of nanoseconds per packet, so dropping an attack packet after all that work is too late.',
      '**XDP** (eXpress Data Path) is a bouncer at the door. You attach a small **eBPF** program to a network interface, and the driver runs it on each received frame **before** allocating an sk_buff. The program sees only a pointer to the first byte of the frame (`data`) and a pointer just past its last byte (`data_end`). It returns a **verdict**: `XDP_DROP` (discard now), `XDP_PASS` (continue into the normal stack), `XDP_TX` (send back out of the same interface), `XDP_REDIRECT` (to another interface, CPU or socket) or `XDP_ABORTED` (error: drop and record a trace event).',
      'Before the kernel loads an eBPF program, its **verifier** proves the program is safe. One rule matters most here: **read a packet byte only after comparing its position with data_end**, as in `if (data + 14 > data_end) return XDP_DROP;`. A program that reads without such a check is rejected at load time.',
      'The program below is a **model** in plain C of an XDP filter: the same structure, the same verdicts and the same checks. Its counters array stands in for a **BPF map**, a kernel data structure that eBPF programs and user space share.',
    ],
    terms: [
      { term: 'eBPF', meaning: 'Small, verified bytecode that the Linux kernel runs safely at hook points (networking, tracing, security).' },
      { term: 'XDP', meaning: 'eXpress Data Path: an eBPF hook in the network driver\'s receive path, before sk_buff allocation.' },
      { term: 'sk_buff', meaning: 'The kernel structure that carries one packet through the network stack.' },
      { term: 'Verdict', meaning: 'An XDP program\'s return value: XDP_ABORTED, XDP_DROP, XDP_PASS, XDP_TX or XDP_REDIRECT.' },
      { term: 'Verifier', meaning: 'The kernel component that checks an eBPF program is safe before loading it.' },
      { term: 'BPF map', meaning: 'A kernel data structure (array, hash table, …) shared between eBPF programs and user space.' },
    ],
    program: { code: `#include <stdio.h>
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
`, note: 'A MODEL, not an XDP program: xdp_filter() receives the frame and its length (standing in for data and data_end), checks bounds before every read as the verifier requires, and drops UDP packets to port 9999. counters[] stands in for a BPF array map. Watch the truncated frame: it is a UDP-to-9999 frame cut to 30 bytes, and the second bounds check drops it before any IP byte is read. The header checksums in these example frames are left at 0: the filter does not check them.' },
    internals: [
      '**Compile and attach.** What the real program looks like (not runnable here: it would be compiled with `clang -O2 -target bpf -c` and attached with `ip link set dev eth0 xdp obj prog.o sec xdp`, which needs CAP_NET_ADMIN):\n```\n#include <linux/bpf.h>\n#include <linux/if_ether.h>\n#include <bpf/bpf_helpers.h>\n\nSEC("xdp")\nint xdp_filter(struct xdp_md *ctx) {\n    void *data = (void *)(long)ctx->data;\n    void *data_end = (void *)(long)ctx->data_end;\n    struct ethhdr *eth = data;\n    if ((void *)(eth + 1) > data_end)\n        return XDP_DROP;\n    /* ... check and parse IPv4 and UDP the same way ... */\n    return XDP_PASS;\n}\n```\nIn Linux 7.0\'s `include/uapi/linux/bpf.h` (checked on the course machine), `enum xdp_action` is XDP_ABORTED = 0, XDP_DROP = 1, XDP_PASS = 2, XDP_TX = 3, XDP_REDIRECT = 4, and `struct xdp_md` has the fields data, data_end, data_meta, ingress_ifindex, rx_queue_index and egress_ifindex.',
      '**Modes.** XDP runs in three modes. **Native**: inside the driver, the fast path; the driver must support it. **Generic**: after sk_buff allocation; works on any interface, including veth and lo, but slowly; useful for testing. **Offloaded**: some smart NICs run the program on the card itself.',
      '**Verify.** When the verifier rejects a program because a packet read was not bounds-checked, its log explains the bad access. The message begins "invalid access to packet".',
      '**This machine.** clang and the libbpf development headers (`bpf/bpf_helpers.h`) are not installed here, though bpftool and iproute2 6.1.0 (built with libbpf 1.3.0) are. Loading needs CAP_BPF and CAP_NET_ADMIN, which neither this user nor the sandbox has.',
    ],
    experiments: [
      'Example 1: for the 42-byte UDP-to-9999 frame, every check passes: 14 ≤ 42, EtherType 0x0800, 34 ≤ 42, IHL 20, protocol 17, 42 ≤ 42. The destination port bytes 0x27 0x0f are 9999, so the verdict is XDP_DROP.',
      'Example 2: the ARP frame has EtherType 0x0806, so the second line returns XDP_PASS. The filter only cares about IPv4 and lets everything else continue into the normal stack, where the kernel\'s ARP code answers it.',
      'Example 3: the same UDP-to-9999 bytes passed with length 30 fail `14 + 20 > data_end` (34 > 30) and are dropped before the IP header is read. Without that check the filter would read bytes 30–37, outside the frame. In the kernel the verifier refuses such a program; in C it is undefined behaviour.',
      'Change the filter to also drop ICMP echo requests (IP protocol 1, ICMP type 8 in the first ICMP byte). Which bounds check must come before reading the ICMP type?',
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
      hint: 'For a 14-byte frame with EtherType 0x0800, which reads go beyond data_end?',
      rootCause: 'After the first check only 14 bytes are known to exist, but the code reads data[14 + 9] (the IP protocol) and udp[2], udp[3] without checking that the IP and UDP headers are inside the frame. The verifier tracks the proven packet range and rejects any read beyond it, so the program never loads. In this C model the same reads on a short buffer would run past the array: undefined behaviour. It also assumes IHL = 5 instead of reading it.',
      fix: 'Before each header, check its end against data_end (`if (14 + 20 > data_end) return XDP_DROP;`, read IHL, check `ihl >= 20` and `14 + ihl + 8 <= data_end`), as xdp_filter() in the lesson program does.',
    },
    quiz: [
      { q: 'Where does a native-mode XDP program run?', options: ['In the network driver, before an sk_buff is allocated', 'In user space', 'After the TCP layer', 'Only on the switch ASIC'], answer: 0, explain: 'That early position is why XDP_DROP is so cheap.' },
      { q: 'Which XDP verdict hands the packet to the normal Linux network stack?', options: ['XDP_PASS', 'XDP_TX', 'XDP_REDIRECT', 'XDP_ABORTED'], answer: 0, explain: 'XDP_PASS continues normal processing; XDP_TX sends the frame back out of the same interface.' },
      { q: 'Why must an XDP program compare positions with data_end before reading packet bytes?', options: ['The verifier refuses programs that might read outside the packet', 'It makes the program faster', 'data_end holds the checksum', 'Only IPv6 packets need it'], answer: 0, explain: 'Safety is proven at load time; an unchecked access makes the program invalid.' },
      { q: 'In Linux\'s enum xdp_action, what is the value of XDP_PASS?', options: ['2', '0', '1', '3'], answer: 0, explain: 'XDP_ABORTED = 0, XDP_DROP = 1, XDP_PASS = 2, XDP_TX = 3, XDP_REDIRECT = 4.' },
    ],
    practical: { task: 'Type the name of the XDP verdict that discards a packet.', accept: ['xdp_drop', 'drop'], hint: 'XDP_…', explain: 'XDP_DROP (value 1 in enum xdp_action).' },
  }),

  L({
    id: 'm11-xdp.2', title: 'AF_XDP',
    summary: 'An AF_XDP socket receives frames redirected by an XDP program straight into a user-space memory area, the UMEM. Buffers go back and forth through four rings.',
    prerequisites: ['m11-xdp.1'],
    intro: [
      'XDP_REDIRECT can send a frame to an **AF_XDP** socket in user space. The frame does not go through the normal stack. The program and the kernel share a memory area called the **UMEM**, divided into equal **frames** (chunks, often 2048 or 4096 bytes). The driver writes each received packet into one of those frames, and the program reads it there.',
      'Buffers move between the program and the kernel through four **rings**, like conveyor belts. Each has a **producer** (the side that adds entries) and a **consumer** (the side that removes them). The **fill ring** carries free frame addresses from the program to the kernel. The **RX ring** carries received frames (address and length) back to the program. For sending, the program posts frames on the **TX ring**, and the kernel returns them on the **completion ring** once they have been sent.',
      '**Each ring has exactly one producer and one consumer, so no locks are needed**: each side only advances its own producer or **consumer counter**. The program below is a **model** of the receive half: a UMEM of 4 small frames, a fill ring and an RX ring. It lends 2 frames, receives packets, and gives each frame back after reading it.',
    ],
    terms: [
      { term: 'AF_XDP', meaning: 'A socket family that delivers XDP-redirected frames into a user-space UMEM through shared rings.' },
      { term: 'UMEM', meaning: 'The user-space memory region of an AF_XDP socket, divided into equal-sized frames that hold packet data.' },
      { term: 'Fill ring', meaning: 'User space → kernel: addresses of free UMEM frames the driver may receive into.' },
      { term: 'RX ring', meaning: 'Kernel → user space: descriptors (address, length) of received frames.' },
      { term: 'TX ring / completion ring', meaning: 'User space posts frames to send on TX. The kernel returns them on completion once sent.' },
      { term: 'Producer / consumer counter', meaning: 'Free-running counts of entries added and removed. Equal values mean the ring is empty.' },
    ],
    program: { code: `#include <stdio.h>

// MODEL of AF_XDP: a UMEM of 4 frames and two rings of 4 entries. Each ring has
// free-running producer and consumer counters; the slot is counter & 3.
#define FRAME 16
char umem[4 * FRAME];
unsigned fill[4], fill_prod, fill_cons;          // free frame offsets: user -> kernel
unsigned rx_addr[4], rx_len[4], rx_prod, rx_cons; // received frames: kernel -> user

void driver_receive(const char *pkt, unsigned len) {  // what the kernel does
    if (fill_cons == fill_prod) { printf("fill ring empty: %s dropped\\n", pkt); return; }
    unsigned addr = fill[fill_cons++ & 3];
    for (unsigned i = 0; i < len; i++) umem[addr + i] = pkt[i];
    rx_addr[rx_prod & 3] = addr;
    rx_len[rx_prod & 3] = len;
    rx_prod++;
}

int main(void) {
    for (unsigned f = 0; f < 2; f++) fill[fill_prod++ & 3] = f * FRAME;  // lend 2 frames
    driver_receive("ab", 2);
    driver_receive("cde", 3);
    driver_receive("fg", 2);
    while (rx_cons != rx_prod) {                // user space reads the RX ring
        unsigned s = rx_cons++ & 3;
        printf("RX: offset %u, %u bytes, first byte %c\\n", rx_addr[s], rx_len[s], umem[rx_addr[s]]);
        fill[fill_prod++ & 3] = rx_addr[s];       // give the frame back
    }
    driver_receive("hi", 2);
    printf("free frames on fill ring: %u\\n", fill_prod - fill_cons);
    return 0;
}
`, note: 'A MODEL: plain arrays stand in for the UMEM and the shared rings, and driver_receive() plays the kernel. Watch the counters: after two packets fill_cons has caught up with fill_prod, so the third packet finds no free frame and is dropped. Once user space reads the RX ring and returns both frames, "hi" can be received again. The packet bytes never move after the "driver" writes them; only offsets travel through the rings.' },
    internals: [
      '**Set up.** The real interface (Linux 7.0 `include/uapi/linux/if_xdp.h`, checked on the course machine): create `socket(AF_XDP, SOCK_RAW, 0)`, register the UMEM with `setsockopt(fd, SOL_XDP, XDP_UMEM_REG, …)` passing `struct xdp_umem_reg` (addr, len, chunk_size, headroom, flags, tx_metadata_len), set ring sizes with XDP_UMEM_FILL_RING, XDP_UMEM_COMPLETION_RING, XDP_RX_RING and XDP_TX_RING, map each ring into memory with `mmap()` at the offsets XDP_UMEM_PGOFF_FILL_RING, XDP_UMEM_PGOFF_COMPLETION_RING, XDP_PGOFF_RX_RING and XDP_PGOFF_TX_RING, and `bind()` to one queue of one interface with `struct sockaddr_xdp` (sxdp_ifindex, sxdp_queue_id). Fill and completion entries are 64-bit UMEM addresses; RX and TX entries are `struct xdp_desc` { addr, len, options }.',
      '**Index.** Ring sizes must be powers of two, so the slot is found with `counter & (size - 1)` as in the model. The counters simply keep growing (they wrap around at 2^32). Each side writes only its own counter and reads the other\'s, which is why a single-producer, single-consumer ring needs no lock.',
      '**Redirect.** The XDP program chooses which frames go to the socket with `bpf_redirect_map()` into a map of type BPF_MAP_TYPE_XSKMAP. Frames it returns XDP_PASS for still go to the normal stack.',
      '**Copy or zero-copy.** In **copy mode** the kernel copies each frame into the UMEM. In **zero-copy mode** (the driver must support it) the card writes straight into the UMEM frames by DMA. Creating the socket needs CAP_NET_RAW: `socket(AF_XDP, SOCK_RAW, 0)` returned -1 with "Operation not permitted" on this machine as a normal user and in the sandbox.',
    ],
    experiments: [
      'Example 1: at the start fill_prod = 2 and fill_cons = 0, so two frames are lent. "ab" takes offset 0 and "cde" offset 16. fill_cons is now 2, equal to fill_prod, so "fg" is dropped. A real AF_XDP socket drops the same way when the program does not refill the fill ring fast enough.',
      'Example 2: the slot for counter value 5 in a 4-entry ring is `5 & 3` = 1. The counters are never reset. The number of entries waiting in a ring is always `prod - cons`, here `fill_prod - fill_cons`, even after the counters wrap past the ring size.',
      'Example 3: the RX entry for "cde" holds only offset 16 and length 3. Printing umem[16] shows `c`: the bytes are read where the driver wrote them. That is the point of the UMEM: one write by the driver, no copy into a separate receive buffer.',
      'Change the loop to lend all 4 frames instead of 2. Which line disappears from the output, and what does the last line print?',
    ],
    debug: {
      brief: 'An AF_XDP receiver handles the first two packets and then drops everything, although it reads the RX ring after every packet. Run the model.',
      code: `#include <stdio.h>

// MODEL: a UMEM of 2 frames (offsets 0 and 2048). The program lends both on the fill ring.
unsigned fill[2], fill_prod, fill_cons;
unsigned rx[2], rx_prod, rx_cons;

void driver_receive(int pkt) {
    if (fill_cons == fill_prod) { printf("packet %d dropped: fill ring empty\\n", pkt); return; }
    rx[rx_prod++ & 1] = fill[fill_cons++ & 1];
}

int main(void) {
    fill[fill_prod++ & 1] = 0;
    fill[fill_prod++ & 1] = 2048;
    for (int pkt = 1; pkt <= 4; pkt++) {
        driver_receive(pkt);
        while (rx_cons != rx_prod) {
            unsigned addr = rx[rx_cons++ & 1];
            printf("packet %d processed in frame at %u\\n", pkt, addr);
        }
    }
    return 0;
}
`,
      hint: 'Where does a frame go after the program has finished with it?',
      rootCause: 'The program consumes RX entries but never puts the frames back on the fill ring. After two packets the kernel has no free frame left, so every later packet is dropped. The RX ring is empty and the UMEM is idle, but the kernel does not know the frames are free.',
      fix: 'After processing, return the frame: `fill[fill_prod++ & 1] = addr;` inside the while loop. Real programs refill the fill ring in batches as they consume RX.',
    },
    quiz: [
      { q: 'Which ring does user space use to give the kernel free UMEM frames for receiving?', options: ['The fill ring', 'The RX ring', 'The TX ring', 'The completion ring'], answer: 0, explain: 'Fill: user → kernel free frames. RX: kernel → user received frames.' },
      { q: 'What does an RX ring entry contain?', options: ['The UMEM address and length of a received frame', 'A full copy of the packet', 'A pointer to an sk_buff', 'Only the packet length'], answer: 0, explain: 'struct xdp_desc holds addr, len and options; the bytes stay in the UMEM.' },
      { q: 'A ring has producer counter 9 and consumer counter 6. How many entries are waiting?', options: ['3', '9', '6', '15'], answer: 0, explain: 'Waiting entries = prod - cons = 3.' },
      { q: 'Why do AF_XDP rings work without locks?', options: ['Each ring has exactly one producer and one consumer, and each side writes only its own counter', 'The kernel disables interrupts while user space reads', 'Each ring holds only one entry', 'User space must call a system call for every entry'], answer: 0, explain: 'Single-producer, single-consumer rings need no lock.' },
    ],
    practical: { task: 'In a 4-entry ring, which slot does counter value 6 use? Type the number.', accept: ['2'], hint: 'slot = counter & (size - 1)', explain: '6 & 3 = 2.' },
  }),

  L({
    id: 'm11-xdp.3', title: 'DPDK',
    summary: 'DPDK takes a network card away from the kernel. Poll-mode drivers in user space, on dedicated CPU cores, receive packets in bursts into mbufs.',
    prerequisites: ['m11-xdp.2'],
    intro: [
      '**DPDK** (Data Plane Development Kit) goes further than AF_XDP. The network card is unbound from its kernel driver and handed to user space (usually through the vfio-pci driver). A user-space **poll-mode driver** (PMD) then reads the card\'s descriptor rings directly. **The kernel no longer sees that card at all**: no routing, no firewall, no tcpdump on it.',
      'A poll-mode driver does not wait for interrupts. A dedicated CPU core runs a loop that asks the card "anything new?" millions of times a second. The receive call `rte_eth_rx_burst()` never blocks: it returns at once with the number of packets it took from the ring, from 0 up to the number asked for. Taking each **burst** of packets (often 32 at a time) in one call spreads the fixed cost of the call over many packets.',
      'Each packet lives in an **mbuf** (`struct rte_mbuf`): a header with the length and other metadata, plus the packet bytes, taken from a pre-allocated **mempool**. Packet memory comes from a **hugepage** area (2 MB or 1 GB pages on x86-64), so the card\'s DMA and the CPU\'s address translation cover it with few page-table entries. The program is a **model** of the burst-receive loop; DPDK is not installed here and needs dedicated hardware.',
    ],
    terms: [
      { term: 'DPDK', meaning: 'Data Plane Development Kit: user-space libraries and poll-mode drivers that bypass the kernel network stack.' },
      { term: 'Poll-mode driver (PMD)', meaning: 'A user-space driver that busy-polls the card\'s rings instead of waiting for interrupts.' },
      { term: 'Burst', meaning: 'A batch of packets taken from (or given to) the card in one call.' },
      { term: 'mbuf (struct rte_mbuf)', meaning: 'DPDK\'s packet buffer: metadata plus packet data, allocated from a mempool.' },
      { term: 'Mempool', meaning: 'A pre-allocated pool of fixed-size objects (here mbufs), so the fast path never calls malloc.' },
      { term: 'Hugepage', meaning: 'A large memory page (2 MB or 1 GB on x86-64) used to reduce TLB misses and give DMA-friendly memory.' },
    ],
    program: { code: `#include <stdio.h>

// MODEL of a DPDK poll-mode receive loop. rx_burst() stands in for rte_eth_rx_burst():
// it never waits; it returns how many packets (0 to max) it put in pkts[].
#define BURST 4
struct mbuf { int len; };                     // stands in for struct rte_mbuf
struct mbuf pool[BURST];                      // stands in for an mbuf pool
int waiting = 0;                              // packets sitting in the NIC's RX ring
int arrivals[6] = {6, 0, 0, 3, 1, 0};         // new packets before each poll

int rx_burst(struct mbuf **pkts, int max) {
    int n = waiting < max ? waiting : max;
    for (int i = 0; i < n; i++) { pool[i].len = 60 + i; pkts[i] = &pool[i]; }
    waiting -= n;
    return n;
}

int main(void) {
    struct mbuf *pkts[BURST];
    int bytes = 0, empty = 0;
    for (int poll = 0; poll < 6; poll++) {     // a real PMD core loops forever
        waiting += arrivals[poll];
        int n = rx_burst(pkts, BURST);
        if (n == 0) empty++;
        for (int i = 0; i < n; i++) bytes += pkts[i]->len;   // process, then free
        printf("poll %d: received %d\\n", poll, n);
    }
    printf("empty polls: %d, bytes: %d\\n", empty, bytes);
    return 0;
}
`, note: 'A MODEL: rx_burst() plays the poll-mode driver, waiting is the card\'s RX ring, and pool[] stands in for the mempool. Watch poll 0: 6 packets are waiting but only 4 fit in one burst, so 2 are left for poll 1. Polls 2 and 5 find nothing and return 0 at once: a real PMD core spends that time spinning, which is why it shows 100% CPU even when idle.' },
    internals: [
      '**Start.** A DPDK application starts by initialising the **EAL** (Environment Abstraction Layer). It reserves hugepage memory, finds the cards bound to vfio-pci (or a similar user-space driver), and pins one thread per core.',
      '**Spread.** Each core usually owns one receive queue, so cores never share a ring and need no locks. The card spreads flows across queues with RSS (receive-side scaling, a hash of the addresses and ports).',
      '**Receive.** The real receive call, as documented in the DPDK 26.11 API reference (rte_ethdev.h): `uint16_t rte_eth_rx_burst(uint16_t port_id, uint16_t queue_id, struct rte_mbuf **rx_pkts, const uint16_t nb_pkts);` It is a static inline function that stores up to nb_pkts mbuf pointers in rx_pkts and returns how many it stored; it does not report errors. After processing, the application either transmits each mbuf (`rte_eth_tx_burst()`) or frees it (`rte_pktmbuf_free()`), which returns it to its mempool.',
      '**Trade-offs.** XDP keeps the kernel in charge and lets unmatched packets continue normally (XDP_PASS). AF_XDP brings selected frames to user space while the kernel keeps the card. DPDK gives the most control and throughput, but burns dedicated cores at 100% and must bring its own ARP, routing and TCP if it needs them. Software routers and virtual switches (OVS-DPDK, VPP) use it. In a hardware switch such as one running SONiC, the ASIC forwards the data plane and these techniques matter only for the CPU path.',
    ],
    experiments: [
      'Example 1: before poll 0, 6 packets arrive. `n = waiting < max ? waiting : max` gives 4, so the first line is `poll 0: received 4` and 2 packets stay in the ring. Poll 1 receives those 2 although no new packet arrived.',
      'Example 2: change BURST to 8. Poll 0 now receives all 6, poll 1 receives 0, and the empty-poll count becomes 3. Bigger bursts mean fewer calls under load. Under light load most calls are empty polls either way.',
      'Example 3: the byte total is 610: poll 0 gives lengths 60–63 (246), poll 1 gives 60 and 61 (121), poll 3 gives 60–62 (183) and poll 4 gives 60. The model reuses pool[] for every burst. That works only because each burst is processed before the next call: the same reason a real program must free or transmit every mbuf before the pool runs dry.',
    ],
    debug: {
      brief: 'A burst loop sometimes counts impossible byte totals, and under the simulator it reads values that were never written. Find the line that uses the wrong count.',
      code: `#include <stdio.h>

#define BURST 4
struct mbuf { int len; };
struct mbuf pool[BURST];
int waiting = 2;                              // only 2 packets in the ring

int rx_burst(struct mbuf **pkts, int max) {
    int n = waiting < max ? waiting : max;
    for (int i = 0; i < n; i++) { pool[i].len = 60 + i; pkts[i] = &pool[i]; }
    waiting -= n;
    return n;
}

int main(void) {
    struct mbuf *pkts[BURST];
    int bytes = 0;
    rx_burst(pkts, BURST);
    for (int i = 0; i < BURST; i++) bytes += pkts[i]->len;
    printf("bytes: %d\\n", bytes);
    return 0;
}
`,
      hint: 'How many entries of pkts[] did rx_burst() actually fill in?',
      rootCause: 'The return value of rx_burst() is ignored and the loop runs to BURST. Only pkts[0] and pkts[1] were set; pkts[2] and pkts[3] are uninitialized pointers, so dereferencing them is undefined behaviour (garbage totals or a crash). rte_eth_rx_burst() has the same contract: only the first n entries are valid.',
      fix: '`int n = rx_burst(pkts, BURST); for (int i = 0; i < n; i++) bytes += pkts[i]->len;`',
    },
    quiz: [
      { q: 'What does rte_eth_rx_burst() return when no packet is waiting?', options: ['0, immediately', 'It blocks until a packet arrives', '-1 with errno EAGAIN', 'nb_pkts'], answer: 0, explain: 'Poll-mode receive never waits: it returns the number of packets stored, which can be 0.' },
      { q: 'Why does a DPDK receive core show 100% CPU even with no traffic?', options: ['It busy-polls the card instead of sleeping until an interrupt', 'It copies every packet twice', 'Hugepages need constant refreshing', 'The kernel stack still processes every packet'], answer: 0, explain: 'A poll-mode driver spins on the ring; that is the price of its low latency.' },
      { q: 'What is the main difference between AF_XDP and DPDK?', options: ['With AF_XDP the kernel keeps the card and other traffic can still XDP_PASS; with DPDK the kernel no longer sees the card', 'AF_XDP is only for TCP', 'DPDK needs an eBPF program', 'AF_XDP needs hugepages and DPDK does not'], answer: 0, explain: 'DPDK unbinds the card from its kernel driver; AF_XDP works alongside it.' },
      { q: 'Why does DPDK put packet buffers in hugepages?', options: ['Fewer, larger pages mean fewer TLB misses and simple DMA-able memory', 'Hugepages are encrypted', 'The kernel cannot read hugepages', 'Hugepages are faster to allocate with malloc'], answer: 0, explain: 'A 2 MB or 1 GB page covers many packet buffers with one translation entry.' },
    ],
    practical: { task: 'rte_eth_rx_burst() is asked for 32 packets and returns 5. How many entries of rx_pkts may the program use? Type the number.', accept: ['5'], hint: 'Only the entries it stored are valid.', explain: 'Only rx_pkts[0] to rx_pkts[4] were filled in; the rest are untouched.' },
  }),
];
